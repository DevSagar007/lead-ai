# Lead AI — AI-Powered Lead Management

A small lead management system: capture leads, move them through a sales pipeline, let **Claude**
classify each lead as **Hot / Warm / Cold** with a summary and a recommended next action, and
post Hot leads to a **Slack** channel so sales can react immediately.

- **Lead management:** create, list (search, filter, paginate), view, edit, delete; status pipeline `NEW → CONTACTED → QUALIFIED → CLOSED`
- **AI integration:** Claude analyses every new or edited lead and returns validated JSON
- **Third-party integration:** Slack Web API notifications for Hot leads, with retries, logging and idempotency
- **Security:** validation everywhere, optional login, CSRF and rate-limit guards, no secrets in the repo

---

## Tech stack

| Layer | Choice | Why |
|---|---|---|
| API | **Node.js + Express 5** + **TypeScript** | Separate backend process; modular monolith (routes → controller → service → repository) |
| Frontend | **Next.js 16** (App Router) | Pages only; `/api/*` is proxied to the Express API, so the browser stays same-origin |
| Database | **SQLite** via **Prisma 6** | Zero-setup for reviewers; switch to Postgres by changing the provider and `DATABASE_URL` |
| Validation | **Zod** | One schema per boundary: request bodies, AI output, Slack responses |
| AI | **Anthropic Claude** (`@anthropic-ai/sdk`, `claude-opus-5-5`) | Structured outputs return schema-constrained JSON |
| Integration | **Slack Web API** (`chat.postMessage`) | Real auth and real failure modes to handle |
| UI | **shadcn/ui** (Base UI primitives) + **Tailwind CSS v4** + lucide icons | Accessible components (sidebar, table, select, cards) with a collapsible sidebar app shell |
| Tests | **Vitest** | Unit tests plus integration tests on an isolated SQLite file |

---

## Quick start

Requirements: **Node.js 22.9+** (for `--env-file-if-exists`) and npm.

```bash
git clone https://github.com/DevSagar007/lead-ai.git
cd lead-ai
cp .env.example .env          # then fill in the keys you have (all optional except DATABASE_URL)
npm install                   # also runs `prisma generate`
npm run db:migrate            # creates prisma/dev.db with the schema
npm run db:seed               # optional: 3 demo leads (analysed if ANTHROPIC_API_KEY is set)
npm run dev                   # API on http://localhost:4000 + frontend on http://localhost:3000
```

Open **http://localhost:3000**. `npm run dev` starts both processes (with `concurrently`); they can also
run separately:

| Command | What it runs |
|---|---|
| `npm run dev` | both, in watch mode |
| `npm run dev:api` | Express API only (`tsx watch src/server/server.ts`) on `API_PORT` (4000) |
| `npm run dev:web` | Next.js only (needs the API running at `API_BASE_URL`) |
| `npm run build` | `build:api` (esbuild → `dist/server.cjs`) then `build:web` (`next build`) |
| `npm start` | both production servers (`start:api` = `node dist/server.cjs`, `start:web` = `next start`) |
| `npm run db:migrate` / `db:deploy` / `db:seed` | Prisma migrate (dev) / apply migrations (prod) / demo data |

**API base URL:** `http://localhost:4000/api` directly, or `http://localhost:3000/api` through the frontend
(the same API, proxied). Health check: `GET /api/health`.

Run the checks:

```bash
npm test              # 131 tests (uses a separate prisma/test.db, never your dev data)
npm run lint
npm run build
npm run check:bundle  # after build: fails if Prisma, AI/Slack code or secret names reach the browser bundle
```

**The app runs without any API keys.** Without `ANTHROPIC_API_KEY`, leads are saved and analysis
is marked *failed (AI not configured)*; without Slack credentials, notifications are skipped.

---

## Environment variables

| Variable | Required | Description |
|---|---|---|
| `DATABASE_URL` | yes | SQLite file, e.g. `file:./dev.db` (or a Postgres URL after switching the provider) |
| `ANTHROPIC_API_KEY` | for AI | Claude API key from the Anthropic Console |
| `ANTHROPIC_MODEL` | no | Defaults to `claude-opus-5-5` |
| `SLACK_BOT_TOKEN` | for Slack | Bot token (`xoxb-…`) with the `chat:write` scope |
| `SLACK_CHANNEL_ID` | for Slack | Channel to post to (the bot must be invited to it) |
| `API_PORT` | no | Port of the Express API. Default `4000` (not `PORT`, which tools often set for the frontend) |
| `APP_BASE_URL` | no | The frontend's URL: "Open lead" links in Slack, and the browser origin the API accepts writes from. Default `http://localhost:3000` |
| `API_BASE_URL` | no | Where the frontend finds the API (rewrite target and server-side fetches). Default `http://localhost:4000`. Read at build and start |
| `DASHBOARD_USER` / `DASHBOARD_PASSWORD` | no | Set both to require a login for the whole app (recommended for any deployment). Both processes read them |

Both processes load `.env` (the API via `--env-file-if-exists`, Next.js by itself). Secrets are used only by the
API, never prefixed `NEXT_PUBLIC_`, never logged, and `.env` is git-ignored.

### Slack setup (optional)
1. Create an app at <https://api.slack.com/apps> → **OAuth & Permissions** → add the bot scope `chat:write`.
2. Install it to your workspace and copy the **Bot User OAuth Token** (`xoxb-…`) into `SLACK_BOT_TOKEN`.
3. In Slack, invite the bot to a channel (`/invite @your-app`) and copy the channel ID into `SLACK_CHANNEL_ID`.

---

## Architecture

Two processes in one repository:

| Process | Code | Port | Does |
|---|---|---|---|
| **API** — Node.js + Express | `src/server/` | `4000` (`API_PORT`) | all business logic, database, AI and Slack, validation, security |
| **Frontend** — Next.js | `src/app/`, `src/client/`, `src/proxy.ts` | `3000` | pages and UI only; no API routes, no database access |

The browser only ever talks to the frontend's origin: Next.js **rewrites `/api/*` to the Express API**
(`next.config.ts`), so the UI's fetch URLs did not change and no CORS is needed. Server-rendered pages
call the API over HTTP too (`src/app/_lib/backend.ts`, forwarding the visitor's login header).
`src/shared/` holds pure code both sides use (statuses, transition rules, response types, the Basic-auth check).

```mermaid
flowchart LR
  B[Browser] -->|pages| N[Next.js :3000<br/>proxy.ts: page login]
  B -->|/api/* rewritten| E
  N -->|server-side fetch| E[Express API :4000]
  E --> MW[middleware<br/>headers · login · CSRF · rate limits]
  MW --> L[leads module]
  MW --> AN[analysis module]
  MW --> NO[notifications module]
  AN -.runAnalysis.-> W[workflows<br/>lead-enrichment]
  L -.onLeadContentChanged.-> W
  W --> AN
  W --> NO
  AN --> L
  AN --> AI[integrations/anthropic] --> C[(Claude API)]
  NO --> SI[integrations/slack] --> S[(Slack)]
  L & AN & NO --> R[(SQLite via Prisma)]
```

The API is a **modular monolith**: one deployable process, split into feature modules with their own
routes, controller, service, repository and types, and one-way dependencies.

```
src/
  server/                                Express API (separate Node.js process)
    server.ts                            bootstrap: listen on API_PORT, graceful shutdown
    app.ts                               createApp(): middleware pipeline + module routers (no listen → testable)
    config/env.ts                        environment, validated with Zod at startup
    shared/
      db/prisma.ts  db/prisma-errors.ts  Prisma client, unique/not-found error checks
      errors/app-error.ts                AppError + the { error: { code, message, details } } mapping
      middleware/                        security-headers, basic-auth, same-origin, rate-limit, json-body, error-handler
      utils/                             rate-limiter, request (client IP, origin check), background-tasks
    integrations/
      anthropic/anthropic.client.ts      SDK client, timeouts/retries, error → safe message
      slack/slack.client.ts              chat.postMessage with retries, backoff, Retry-After, escaping
    modules/
      leads/          lead.routes · lead.controller · lead.service · lead.repository · lead.validation · lead.types · index
      analysis/       analysis.routes · .controller · .service · .repository · .validation · .types · .prompt · .analyzer · index
      notifications/  notification.routes · .controller · .service · .repository · .types · .message · index
    workflows/
      lead-enrichment.ts                 analyse a lead, then notify if HOT (the only cross-module flow)
  app/                                   Next.js pages (server components) + layout
    _lib/backend.ts                      server-side fetch to the API (server-only)
  client/                                browser code ("use client" only on interactive components)
    components/ui/                       shadcn/ui components (generated by the shadcn CLI, see components.json)
    components/                          app-sidebar, lead-badges
    features/                            LeadForm, LeadActions, LeadFilters, AnalysisPanel, IntegrationPanel
    hooks/  lib/api.ts                   useApiAction, useRefreshWhile; typed fetch to /api
  shared/
    leads/types.ts  rules.ts  api-types.ts   statuses, categories, canTransition, categoryRank, response shapes
    security/basic-auth.ts               constant-time Basic-auth check (used by both processes)
  proxy.ts                               Next.js: login for pages (the API checks its own)
prisma/                                  schema, migrations, seed
test/                                    unit, DB-backed, HTTP (real Express on a random port) and architecture tests
scripts/check-client-bundle.mjs          post-build scan of the browser bundle
```

**Inside a module:** `routes` only declare endpoints → `controller` handles HTTP (parse, validate, status code)
→ `service` holds business rules → `repository` is the only place that queries Prisma.

| Module | Owns | Endpoints | Public API (`index.ts`) | Depends on |
|---|---|---|---|---|
| `leads` | Lead contact fields, `status` pipeline | `/api/leads`, `/api/leads/stats`, `/api/leads/:id` | `createLeadRouter`, `getLead`, `listLeads`, …, schemas, `categoryRank` | shared |
| `analysis` | AI columns on `Lead`, prompt, output schema | `POST /api/leads/:id/analyze` | `createAnalysisRouter`, `analyzeLead`, `LeadAnalysisSchema` | leads, Anthropic integration |
| `notifications` | `IntegrationLog`, the Slack message | `POST /api/leads/:id/notify`, `GET /api/notifications/status` | `createNotificationRouter`, `notifyHotLead`, `notifyHotLeadSafely` | Slack integration |

Cross-module work is **injected, not imported**: the leads router gets an `onLeadContentChanged` hook and
the analysis router a `runAnalysis` function; `app.ts` wires both to `workflows/lead-enrichment.ts`.
So modules never depend on workflows and there are no cycles.

**Boundary rules** (enforced by `test/architecture.test.ts`):
- `server.ts → app.ts → workflows → modules → integrations → shared/config`; the module graph is acyclic.
- Other code uses a module only through `index.ts` or `<name>.types.ts`.
- Routes import only their controller and middleware; controllers never touch repositories or Prisma;
  services and repositories never import Express; only repositories use the Prisma client.
- The Anthropic SDK and the Slack URL appear only in `integrations/`.
- The frontend (`app/`, `client/`, `proxy.ts`) never imports `src/server`, Express, Prisma, the AI SDK or Node modules;
  the API never imports Next.js or frontend code; `src/shared` imports nothing outside itself.
- `src/app` holds only pages, layouts and `_lib/`; `"use client"` only in `src/client` where needed.

**Request flow for a new lead:** browser `POST /api/leads` → Next.js rewrite → Express: security headers →
login → same-origin check → rate limit → JSON body (16 KB) → Zod validation → lead saved →
**201 returned** → enrichment runs after the response (`BackgroundTasks`) → Claude result stored →
if HOT, Slack notified → the detail page polls and shows the result.

### Database

| Table | Purpose |
|---|---|
| `Lead` | contact fields, `status`, AI result (`category`, `aiSummary`, `aiNextAction`, raw JSON in `aiRaw`), `analysisStatus` + `analysisError`, `categoryRank` for "hottest first" sorting |
| `IntegrationLog` | one row per Slack attempt: success, Slack error code, HTTP status, attempts |

Unique email per lead (duplicates return `409`). Indexes on status, category and (rank, createdAt).

### Business rules
- **Status pipeline:** forward moves only (skipping allowed), any status → `CLOSED`, `CLOSED` is final. Invalid moves return `409`; the UI only offers valid ones.
- **AI never blocks a lead:** the lead is saved first; analysis failures are stored and retryable.
- **Edits re-trigger analysis:** changing the message resets the analysis and runs it again; a result for an outdated message is discarded.
- **Hottest first:** list is sorted by category (HOT → WARM → COLD → unscored), then newest.

---

## AI implementation

`src/server/modules/analysis/` · `src/server/integrations/anthropic/` · `src/server/workflows/lead-enrichment.ts`

1. **Input:** name, email *domain*, company and message, wrapped in `<lead>` tags. Phone and the email local part are never sent (data minimisation).
2. **Call:** `client.beta.messages.parse()` with a Zod **structured output** format, `effort: "low"` (it's a classification task), 30 s timeout, SDK retries (2) for 429/5xx/network errors, and server-side refusal fallbacks.
3. **Output contract** (validated twice: by the API's JSON schema, then by our stricter Zod schema):

```json
{
  "category": "HOT",
  "summary": "COO of Northwind needs a CRM for 40 sales reps this quarter.",
  "nextAction": "Call within 24 hours to book a demo and send pricing.",
  "reasoning": "Approved budget, go-live date, decision-maker, explicit demo request.",
  "confidence": 0.93
}
```

4. **Scoring rubric** (in the system prompt): HOT = clear buying intent with concrete signals (budget, timeline, volume, demo/pricing request, decision-maker); WARM = interest but vague; COLD = no intent (job seekers, vendors, spam, empty).
5. **Failure handling:** missing key, auth error, unknown model, rate limit, timeout, connection error, refusal, truncated output and invalid fields each map to a clear message stored on the lead. The **Re-analyze** button retries.
6. **Prompt injection:** customer text is delimited and declared as data; tags inside it are neutralised. Output is schema-validated and the AI can only write a category and text, never trigger actions.

---

## Third-party integration (Slack)

`src/server/modules/notifications/` · `src/server/integrations/slack/`

- **When:** after a lead is analysed as **HOT** (and on manual *Send now / Retry*).
- **Auth:** bot token as `Authorization: Bearer`, server-side only.
- **Error handling:**

| Case | Behaviour |
|---|---|
| Not configured | skipped, app works normally |
| HTTP 200 with `ok: false` (Slack's error style) | treated as failure, Slack error code stored |
| `invalid_auth`, `channel_not_found`, `not_in_channel`… | no retry (configuration problem) |
| 429 | wait `Retry-After` (capped at 30 s), retry |
| 5xx, network error, 5 s timeout | exponential backoff (0.5 s, 1 s), max 3 attempts |
| Unparseable response | no retry (a repost could duplicate the message) |

- **Idempotency:** a lead is posted at most once; re-analysis or double clicks don't re-post.
- **Audit:** every attempt is stored in `IntegrationLog` and shown on the lead page.
- **Data handling:** customer text is escaped so it can't trigger `@channel` or fake links; email and phone are not sent.

---

## API reference

Base URL: `http://localhost:4000` (Express) or `http://localhost:3000` (same API through the frontend).
All responses are JSON. Errors always look like `{ "error": { "code", "message", "details?" } }`.

| Method | Path | Description |
|---|---|---|
| `GET` | `/api/leads?q=&status=&category=&page=&pageSize=` | List leads (HOT first), with search, filters and pagination |
| `POST` | `/api/leads` | Create a lead → `201`; AI analysis starts in the background |
| `GET` | `/api/leads/:id` | Lead with its latest Slack attempts |
| `PATCH` | `/api/leads/:id` | Partial update (fields and/or `status`) |
| `DELETE` | `/api/leads/:id` | Delete → `204` |
| `POST` | `/api/leads/:id/analyze` | Run AI analysis now and return `{ outcome, lead }` |
| `POST` | `/api/leads/:id/notify` | Send/retry the Slack notification for a HOT lead |
| `GET` | `/api/leads/stats` | Counts for the dashboard: `{ total, hot, warm, cold, unscored }` (added with the Express move) |
| `GET` | `/api/notifications/status` | `{ slack: { configured } }` for the lead page (added with the Express move) |
| `GET` | `/api/health` | `{ status: "ok" }`, no login needed |

Status codes: `400` validation · `401` login required · `403` cross-origin · `404` not found ·
`409` duplicate email / invalid status change · `413` body over 16 KB · `415` not JSON · `429` rate limited · `404` unknown route.

```bash
curl -X POST http://localhost:4000/api/leads \
  -H "Content-Type: application/json" \
  -d '{"name":"Jane Doe","email":"jane@acme.example","company":"Acme","message":"We need 50 seats next month, budget approved. Can we book a demo?"}'
```

---

## Security

Validation on every input (strict Zod schemas, length limits, no mass assignment) · optional login
for the whole app · same-origin check for writes (CSRF) · JSON-only bodies with a 16 KB cap · per-IP
rate limits on creation and on AI/Slack actions · security headers · generic 500s without stack
traces · secrets only in server env. These were Next.js proxy checks; they are now Express middleware
in the same order (`src/server/app.ts`), and the frontend keeps its own login for pages. Details and trade-offs: [docs/DECISIONS.md](docs/DECISIONS.md#15-security-layers-phase-4).

---

## Key decisions

Short write-ups with alternatives and trade-offs are in **[docs/DECISIONS.md](docs/DECISIONS.md)**, including:
Express API + Next.js frontend · SQLite/Prisma · after-response tasks vs a job queue · structured outputs plus a
second validation · SDK-managed retries for the AI vs hand-written retries for Slack · stale-result guard ·
prompt-injection handling · Slack vs other integrations · security layers.

---

## Testing

131 tests (`npm test`):
- **Validation & business rules:** schemas, status transitions, ranking
- **AI:** success, malformed/oversized output, refusal, truncation, auth/rate-limit/timeout errors, prompt delimiting (Claude SDK mocked)
- **Slack:** Bearer auth, `ok:false`, Retry-After, backoff, timeouts, no-retry cases, escaping (fetch mocked)
- **Integration (real SQLite test DB):** analysis is stored or failure recorded, stale results dropped, Slack idempotency and retry logging
- **Security (unit):** Basic auth, origin check, rate limiter, client IP, background tasks
- **Security (HTTP):** login, CSRF, rate limits, security headers and safe 500s as Express middleware
- **HTTP contract:** every endpoint called on the real Express app (random port): status codes, response shapes, error bodies, background scheduling
- **Architecture:** frontend/API split, module boundaries, routes → controller → service → repository, dependency direction (fails if a new import breaks them)

---

## AI tools used

- **Claude Code (Anthropic, Claude Opus 5.5)** in the Claude desktop app was used throughout:
  breaking the assignment into phases, scaffolding the project, writing code, tests and documentation,
  and running the checks (tests, lint, build, and live `curl`/browser checks of each endpoint and failure path).
- Each phase was done as a separate commit, so the history shows how the project was built.
  Commits co-written with Claude carry a `Co-Authored-By` line.
- The Anthropic SDK usage (structured outputs, error classes, retries) was checked against the
  official SDK documentation rather than written from memory.

> **TODO (author):** describe in your own words what you reviewed, changed or decided yourself.

---

## Known limitations & next steps

- **Background work isn't durable:** analysis runs in memory after the response (`BackgroundTasks`). On SIGINT/SIGTERM the API waits up to 10 s for it; a crash or hard kill loses it and the lead stays *pending* (Re-analyze recovers it). No queue was added on purpose; production: a job queue (e.g. BullMQ) with retries.
- **Single-instance rate limiting:** in-memory; multiple instances need Redis. Client IP from `X-Forwarded-For` is only trustworthy behind a trusted proxy.
- **Basic auth only:** no user accounts or roles. Production: real auth (e.g. Auth.js) with per-user access and an audit trail.
- **Slack race:** two simultaneous *first* sends for the same lead could both post; a unique "sent" marker or a queue would close it.
- **Two processes to run and deploy:** the frontend must reach the API at `API_BASE_URL`; the rewrite adds one local hop per API call.
- **Missing lead page returns HTTP 200:** the not-found UI renders correctly, but because the page streams, the status code is already sent.
- **`npm audit`:** high-severity advisories in Prisma's CLI config loader (build/migrate time only); fixed in Prisma 7, a breaking upgrade.
- **SQLite:** fine for a demo; use Postgres for concurrent writers. No encryption at rest for PII.
- **AI quality** is checked by tests on behaviour, not accuracy. Next step: a labelled set of leads to measure agreement with human judgement.
