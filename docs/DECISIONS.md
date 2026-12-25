# Technical decisions

Short ADR-style notes: Decision · Alternatives · Why · Tradeoff.

## 1. Next.js full-stack in one repo
- **Alternatives:** Express API + React SPA; FastAPI + React
- **Why:** one install/run command for reviewers; API routes and UI share Zod types
- **Tradeoff:** backend coupled to Next runtime; would split if the API had other clients

## 2. SQLite via Prisma (Postgres-ready)
- **Alternatives:** Postgres from day one, MongoDB
- **Why:** zero-setup local run; Prisma lets us switch provider + `DATABASE_URL` later
- **Tradeoff:** no concurrent writers at scale; enums emulated in SQLite

## 3. AI fields stored on the Lead row
- **Alternatives:** separate `LeadAnalysis` table with history
- **Why:** analysis is 1:1 with the current lead state; simpler queries/sorting by category
- **Tradeoff:** re-analysis overwrites history (raw JSON kept in `aiRaw` for audit)

## 4. Enrichment never blocks lead creation
- Lead is saved first; AI analysis and Slack notification are best-effort, with status
  (`analysisStatus`, `IntegrationLog`) recorded so failures are visible and retryable.

## 5. AI: Claude with structured outputs + a second check
- **Alternatives:** free-text prompt + `JSON.parse`; tool-use for JSON
- **Why:** `messages.parse` with a Zod output format constrains the reply to our JSON schema.
  We still re-validate with stricter limits (`LeadAnalysisSchema`: lengths, 0–1 confidence),
  because the API schema can't express every business rule and model output is untrusted input.
- **Tradeoff:** two schemas to keep in sync (`AiOutputSchema` for the API, `LeadAnalysisSchema` for us).

## 6. AI model and effort
- `claude-opus-5-5` (configurable via `ANTHROPIC_MODEL`) at `effort: "low"` — classification is a
  simple task, so low effort keeps latency and cost down without changing the model.
- Server-side refusal fallbacks are on: if the model declines, the API retries on a fallback model
  in the same call; a final refusal is stored as a FAILED analysis.

## 7. Background analysis with `after()`, not a queue
- **Alternatives:** analyse inline before responding; a job queue (BullMQ/Redis) + worker
- **Why:** `after()` returns the 201 immediately and runs analysis once the response is sent —
  no extra infrastructure for a take-home. The detail page polls until the result lands.
- **Tradeoff:** if the server restarts mid-analysis the job is lost (lead stays PENDING; the
  Re-analyze button recovers it). At scale, a durable queue with retries would replace this.

## 8. Retries come from the SDK
- The Anthropic SDK already retries connection errors, 408/409/429 and 5xx with backoff and
  honours `retry-after` (we set `maxRetries: 2`, `timeout: 30s`). A hand-written loop on top would
  multiply retries. Errors are mapped from typed SDK classes to user-safe messages.

## 9. Stale-result guard
- The result is written with `updateMany({ where: { id, message } })`. If the lead's message was
  edited (or the lead deleted) while the AI call was running, the old result is dropped instead of
  overwriting the newer state.

## 10. Prompt injection and data minimisation
- Lead text is wrapped in `<lead>` tags and the system prompt says it is data, not instructions;
  tags inside customer text are neutralised so it can't close the delimiter. This reduces but
  cannot fully eliminate injection risk — which is why output is schema-validated and the AI only
  ever writes a category/summary, never takes actions.
- Only name, email domain, company and message are sent. Phone and the email local part are not.

## 11. Third-party integration: Slack Web API (`chat.postMessage`)
- **Alternatives:** Slack incoming webhook; HubSpot CRM sync; email via Resend
- **Why:** a real business action (sales hears about HOT leads instantly), real Bearer-token auth,
  and real failure modes: invalid/revoked tokens, a bot not in the channel, 429 rate limits, and
  Slack's habit of returning HTTP 200 with `{ ok: false, error }`. A webhook would hide most of that.
- **Tradeoff:** needs a Slack app + bot token; the app degrades gracefully without one.

## 12. Retry policy (hand-written here, unlike the AI SDK)
| Case | Action |
|---|---|
| 429 | wait `Retry-After` (capped at 30s), retry |
| 5xx, network error, 5s timeout | backoff 500ms → 1s, max 3 attempts |
| `ok:false` + transient code (`internal_error`, `ratelimited`…) | backoff, retry |
| `ok:false` + config code (`invalid_auth`, `channel_not_found`…) | stop: retrying can't fix it |
| unparseable 2xx body | stop: a repost could duplicate the message |

## 13. Idempotency and audit log
- Every real attempt writes an `IntegrationLog` row (success, Slack error code, HTTP status,
  attempts), shown on the lead page with a Retry button.
- A lead is posted at most once: before sending we check for a successful log row, so re-analysis
  or a double click never pings the channel twice. (Two concurrent first sends could still race;
  a unique "sent" marker or a queue would close that gap in production.)

## 14. Data handling in Slack
- Customer text is escaped (`&`, `<`, `>`) because Slack mrkdwn turns `<!channel>` or `<url|text>`
  into mentions and links — otherwise a lead could ping everyone or plant a fake link.
- The message carries name, company, category, AI summary, next action and a link back to the app.
  Email and phone stay in the app (data minimisation).

## 15. Security layers (Phase 4)
| Threat | Defence | Where |
|---|---|---|
| Anyone reading customer PII | Optional HTTP Basic login for the whole app (`DASHBOARD_USER`/`DASHBOARD_PASSWORD`), constant-time compare | `src/proxy.ts` |
| CSRF (a malicious site posting with the user's browser) | Same-origin check on POST/PATCH/DELETE + JSON-only bodies (HTML forms can't send `application/json`) | `proxy.ts`, `shared/http.ts` |
| Flooding / running up AI and Slack costs | Per-IP rate limits: 20 creates/min, 10 analyse-or-notify/min, `429` + `Retry-After` | `proxy.ts` |
| Huge payloads | 16 KB body cap (header and real size) → `413`; field length limits in Zod | `shared/http.ts`, `leads/validation.ts` |
| Mass assignment | `.strict()` schemas: clients can't set status/category/AI fields on create | `validation/lead.ts` |
| XSS | React escapes output; no `dangerouslySetInnerHTML`; `nosniff` | UI, `next.config.ts` |
| Clickjacking | `X-Frame-Options: DENY` | `next.config.ts` |
| SQL injection | Prisma parameterised queries only; no raw SQL | services |
| Secret leakage | Keys only in server env (no `NEXT_PUBLIC_`), never logged, `.env` git-ignored, env validated at startup | `shared/env.ts` |
| Error leakage | Unknown errors → generic 500, details only in server logs (lead ids, not PII) | `shared/errors.ts` |

- **Why Basic auth instead of NextAuth:** one reviewer-friendly switch, no user table or OAuth app
  to set up. A real product would use proper accounts, sessions and roles.
- **Rate limiter is in-memory:** correct for one instance; several instances need a shared store
  (Redis). `X-Forwarded-For` is only trustworthy behind a proxy that sets it.

## 16. Prisma CLI moved to devDependencies
- `npm audit` reports high-severity advisories in `deepmerge-ts`/`effect`, pulled in by Prisma's
  CLI config loader (`@prisma/config`), which runs at migrate/build time, not while serving requests.
  The fix is Prisma 7, a breaking upgrade, so it's left as a known limitation.

## 17. Modular monolith (feature modules)
- **Decision:** split `src/server` into `shared/`, `modules/{leads,analysis,notifications}/` and `workflows/`.
  Each module has `index.ts` (public API), `types.ts`, `validation.ts` and `service.ts`.
- **Why:** the old layout grouped by technical layer (`services/`, `ai/`, `integrations/`), so one feature
  was spread over four folders. By feature, each folder can be read, tested and changed on its own, and
  could be pulled out into a service later.
- **Cross-module flow:** "analyse, then notify Slack if HOT" used to live inside the analysis service, which
  made analysis depend on notifications. It now lives in `workflows/lead-enrichment.ts`, so the module graph
  is `analysis → leads` and nothing else.
- **Routes stay in `src/app/api`:** Next.js maps URLs from that folder, so moving them would change the URLs.
  They only parse, validate and call a module or workflow.
- **Shared database, separate ownership:** all modules use one Prisma client, but each writes only its own
  columns/tables (see the module table in the README). Splitting the `Lead` table was not worth a migration.
- **Enforced by a test, not a lint plugin:** `test/architecture.test.ts` reads imports and fails on a wrong
  dependency direction, a deep import into another module, DB code in a client component, or DB access in a
  route handler. No new dependency was needed.
- **Unchanged:** endpoints, request/response shapes, status codes, database schema and migrations.
  `test/api.test.ts` was written against the old code first and passes unchanged after the move.

## 18. Client / server / shared folders
- **Decision:** `src/client` (browser), `src/server` (server-only), `src/shared` (pure, both), and
  `src/app` only for routing (pages, layout, route handlers).
- **Why:** the risk in a Next.js app is a client component importing a server file and pulling Prisma,
  the AI SDK or a secret into the browser. Separate folders make the side obvious from the path, and the
  rule "client never imports server" is easy to check.
- **`src/shared` exists** because the status rules are used on both sides: the server enforces them and
  the status dropdown shows only valid moves. They are pure functions with no imports.
- **Three layers of protection:** `import "server-only"` on server entry points (Next.js fails the build
  if a client file reaches one; checked by temporarily adding such an import), `test/architecture.test.ts`
  (import rules), and `npm run check:bundle` (scans `.next/static` after a build for Prisma, Anthropic,
  Slack and secret names).
- **`"use client"` only where needed:** LeadForm, LeadActions, AnalysisPanel, IntegrationPanel. `Badge`
  has no state, so it renders on the server too. Hooks and `lib/api.ts` are only imported from client
  components, so they need no directive.
- **Seed script:** the seed imports the AI client, which is now `server-only`, so it runs with
  `tsx --conditions=react-server` (the same condition Next.js uses on the server).
- **Behaviour unchanged:** browser fetch logic moved into `useApiAction`/`lib/api.ts` with the same
  messages and refresh rules; API routes untouched.

## 19. UI: shadcn/ui + Tailwind, sidebar app shell
- **Decision:** the UI uses shadcn/ui components (Base UI primitives) with Tailwind CSS v4, in a sidebar
  layout: collapsible sidebar (Leads / Views), header with "New lead", dashboard stat cards, a table with
  filters, and cards on the lead page.
- **Why:** accessible, consistent components without writing them by hand; the code is copied into
  `src/client/components/ui/` (not a runtime dependency), so it can be read and changed.
- **Boundaries kept:** shadcn files live under `src/client/`; the architecture test treats `components/ui/`
  as vendored code for the `"use client"` rules. Pages stay server components; only interactive parts
  (sidebar, filters, form, panels) are client components. `check:bundle` still finds no server code in the browser.
- **Cache Components:** the sidebar reads `usePathname()` to highlight the current page. On `/leads/[id]`
  the path is unknown at build time, so only the nav list is wrapped in `<Suspense>` (fallback: same links,
  nothing highlighted) and the rest of the layout is still prerendered.
- **Small fix to generated code:** `use-mobile.ts` was rewritten with `useSyncExternalStore` (the generated
  version calls setState inside an effect, which the React lint rule rejects).
- **Trade-off:** more dependencies (Tailwind, Base UI) than plain CSS. UI is not scored, so behaviour,
  messages and API calls were kept exactly the same.

## 20. Backend moved from Next.js API routes to a separate Express API
- **Decision:** the backend is a Node.js + Express 5 process (`src/server/`, port 4000); Next.js only renders
  pages. Next.js rewrites `/api/*` to Express, and server-rendered pages call the API over HTTP.
  This supersedes decision 1 (Next.js full stack) for the backend; decisions 17–18 still hold, adapted below.
- **Why:** the backend can be run, scaled and tested on its own, with a conventional
  routes → controller → service → repository layout per module.
- **Same behaviour:** endpoint paths, methods, status codes, request/response bodies and the error shape are
  unchanged; the HTTP contract tests were ported to the Express app with the same expectations.
  Additions only: `GET /api/leads/stats` and `GET /api/notifications/status` (the pages used to read these
  straight from the database), `GET /api/health`, and a JSON 404 for unknown routes.
- **Security moved, not dropped:** the old `proxy.ts` checks are Express middleware in the same order
  (headers → login → same-origin → rate limits), plus the JSON body reader (415 / 413 / 400) on write routes.
  The frontend keeps a login check for pages. CSRF: Next.js proxies with a different Host, so the API allows
  writes from its own host *or* the configured frontend origin (`APP_BASE_URL`); unknown origins get 403.
- **Modules stay independent:** cross-module work is injected by `app.ts` (`onLeadContentChanged`,
  `runAnalysis`), so no module imports the workflow; Anthropic and Slack clients moved to `integrations/`.
- **Background work:** `after()` was Next.js-only. `BackgroundTasks` runs enrichment after the response is sent
  and lets a graceful shutdown wait up to 10 s. Still in memory, not a queue: a crash loses running analyses
  (lead stays PENDING, Re-analyze recovers it). No queue was added because the project had none.
- **`server-only` removed from the API:** it throws outside Next.js. Its job (keep server code out of the
  browser) is now done by the process split itself, the architecture test and `check:bundle`.
  The pages' API client (`src/app/_lib/backend.ts`) still uses it.
- **Port variable `API_PORT`, not `PORT`:** tools that start the frontend often set `PORT`; sharing it put
  both processes on 3000 during testing.
- **Build:** esbuild bundles `src/server` into `dist/server.cjs` (resolves the `@/` alias; packages stay external).
- **Trade-off:** two processes to run and deploy, and one extra local hop for each browser API call.
- **No schema or migration changes.**

## 21. Two separate apps: `backend/` and `frontend/`
- **Decision:** the single package with `src/server`, `src/client` and `src/shared` became two packages with their own
  dependencies, env file, tests and build. The browser calls the API directly (`NEXT_PUBLIC_API_URL`) instead of
  through a Next.js rewrite. Paths in decisions 1–20 refer to the layout of their time.
- **Why:** each app can be installed, tested and deployed alone, and server code or secrets cannot reach the
  frontend because they are not in its package.
- **No shared package:** the only shared code was types, one status rule and the Basic-auth check. The frontend keeps
  its own types and a display-only copy of the rule; the API stays the authority (409). A shared package would
  tie the builds together again. Cost: a contract change is made in two places.
- **Login:** the browser does not send Basic credentials to another origin, and shows no login prompt for a CORS
  request, so with the login on every edit would have failed with 401. The frontend now asks the backend to check the
  login for each page and passes on a signed, HttpOnly, SameSite=Strict cookie. It is stateless (expiry + HMAC keyed by
  the login), so changing the password revokes it, and it can't renew itself.
  Rejected: password in the frontend's env (a secret there), passing it to browser code (readable by any script).
- **Backend down:** the page login check lets the request through. The frontend holds no lead data, so only the
  error page or an empty form can be seen.
- **CORS is not CSRF protection:** a cross-site POST without a body needs no preflight, so the Origin check on writes stays.
- **Client IP:** requests used to arrive through Next.js, so `X-Forwarded-For` was read. Clients now connect directly and
  could fake it to escape rate limits, so it is ignored unless `TRUST_PROXY` says how many proxies there are.
- **No schema, migration, endpoint or response changes**; `GET /api/auth/check` is the only addition.

## 22. Zod replaced by plain TypeScript validation
- **Decision:** request bodies, query strings, environment variables, Claude's output and Slack responses are checked
  by one small dependency-free file, `backend/src/shared/validation/validate.ts`. This supersedes the Zod parts of
  decisions 1, 5 and 15.
- **How it works:** a `Field` checks one value and returns it cleaned or one error message; `validateObject` runs
  a field per key and collects all problems. Only listed keys reach the result; request bodies also refuse unknown keys.
- **Same behaviour:** the old and new validators were run on about 17,600 generated inputs. Accept/reject, cleaned values,
  the fields reported and the JSON schema sent to Claude were identical.
- **Two small differences in `details`:** each field now reports one problem. Zod sometimes added a second for the same
  field (an array sent as `name` gave a type error *and* "Name is required"), and a PATCH with only unknown keys no longer
  adds "No fields to update" next to "Unrecognized key". Status, code and message are unchanged.
- **Claude's output:** the SDK's Zod helper validated the reply's shape; its JSON-schema helper only parses it, so
  `validateLeadAnalysis` now does the whole check. A wrong shape is stored as "The AI returned invalid fields: …"
  instead of "Unexpected error during AI analysis".
- **Trade-off:** types are written by hand next to the rules (the compiler checks they match), and the email pattern is
  ours to maintain. In exchange: one dependency fewer and code that can be explained line by line.
- **Frontend:** never used Zod itself, but its lockfile still lists it because `shadcn` and `eslint-config-next` depend on it.
