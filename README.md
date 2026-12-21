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
| App | **Next.js 16** (App Router) + **TypeScript** | API routes and UI in one repo; one command to run |
| Database | **SQLite** via **Prisma 6** | Zero-setup for reviewers; switch to Postgres by changing the provider and `DATABASE_URL` |
| Validation | **Zod** | One schema per boundary: request bodies, AI output, Slack responses |
| AI | **Anthropic Claude** (`@anthropic-ai/sdk`, `claude-opus-5-5`) | Structured outputs return schema-constrained JSON |
| Integration | **Slack Web API** (`chat.postMessage`) | Real auth and real failure modes to handle |
| UI | **shadcn/ui** (Base UI primitives) + **Tailwind CSS v4** + lucide icons | Accessible components (sidebar, table, select, cards) with a collapsible sidebar app shell |
| Tests | **Vitest** | Unit tests plus integration tests on an isolated SQLite file |

---

## Quick start

Requirements: **Node.js 20+** and npm.

```bash
git clone https://github.com/DevSagar007/lead-ai.git
cd lead-ai
cp .env.example .env          # then fill in the keys you have (all optional except DATABASE_URL)
npm install                   # also runs `prisma generate`
npx prisma migrate dev        # creates prisma/dev.db with the schema
npm run db:seed               # optional: 3 demo leads (analysed if ANTHROPIC_API_KEY is set)
npm run dev                   # http://localhost:3000
```

Run the checks:

```bash
npm test              # 108 tests (uses a separate prisma/test.db, never your dev data)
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
| `APP_BASE_URL` | no | Used for "Open lead" links in Slack. Default `http://localhost:3000` |
| `DASHBOARD_USER` / `DASHBOARD_PASSWORD` | no | Set both to require a login for the whole app (recommended for any deployment) |

Secrets are read only on the server, never prefixed `NEXT_PUBLIC_`, never logged, and `.env` is git-ignored.

### Slack setup (optional)
1. Create an app at <https://api.slack.com/apps> → **OAuth & Permissions** → add the bot scope `chat:write`.
2. Install it to your workspace and copy the **Bot User OAuth Token** (`xoxb-…`) into `SLACK_BOT_TOKEN`.
3. In Slack, invite the bot to a channel (`/invite @your-app`) and copy the channel ID into `SLACK_CHANNEL_ID`.

---

## Architecture

Code is split by **where it runs**, and the backend is a **modular monolith** (one deployable app,
split into feature modules with explicit public APIs and one-way dependencies).

| Folder | Runs in | Holds |
|---|---|---|
| `src/app/` | both (framework) | routing only: pages that compose UI with server data, layout, API route handlers |
| `src/client/` | browser | UI components, hooks, client state and interaction, the browser-side API caller |
| `src/server/` | server only | business logic, database, AI and Slack clients, validation, server utilities |
| `src/shared/` | both | pure lead domain code (statuses, categories, transition rules): no React, DB or secrets |

The browser bundle never gets Prisma, the Anthropic SDK, the Slack client or secrets:
server entry points `import "server-only"` (the build fails if a client file imports them),
`test/architecture.test.ts` checks the imports, and `npm run check:bundle` scans the built browser files.

```mermaid
flowchart LR
  UI[Pages + client components] -->|fetch JSON| API[Route handlers<br/>src/app/api]
  P[proxy.ts<br/>login · CSRF · rate limit] --> API
  API --> L[leads]
  API --> W[workflows<br/>lead-enrichment]
  API --> N[notifications]
  W --> A[analysis]
  W --> N
  A --> L
  L & A & N --> SH[shared<br/>db · env · errors · http · security]
  A -->|Claude API| AI[(Anthropic)]
  N -->|Web API| SL[(Slack)]
  SH --> DB[(SQLite via Prisma)]
```

```
src/
  proxy.ts                          login, same-origin check, rate limits (runs before every request)
  app/                              pages + thin route handlers (parse → validate → module call → response)
  client/                           browser code ("use client" only on interactive components)
    components/ui/                  shadcn/ui components (generated by the shadcn CLI, see components.json)
    components/app-sidebar.tsx      sidebar navigation (collapsible, highlights the current page)
    components/lead-badges.tsx      category/status badges, presentational, usable from server pages too
    features/leads/                 LeadForm, LeadActions (status, edit, delete), LeadFilters (search + filters)
    features/analysis/              AnalysisPanel (polls until AI analysis lands, Re-analyze)
    features/notifications/         IntegrationPanel (Slack log, Send/Retry)
    hooks/                          useApiAction (busy/error for API buttons), useRefreshWhile (polling)
    lib/api.ts                      typed fetch to our own JSON API
  shared/
    leads/types.ts  leads/rules.ts  statuses, categories, canTransition, categoryRank
  server/                           every entry point imports "server-only"
    shared/                         cross-cutting code, no feature knowledge
      db.ts  env.ts  errors.ts  http.ts  security/guards.ts
    modules/
      leads/                        lead CRUD + status pipeline
        index.ts  validation.ts  service.ts          (types + rules come from src/shared/leads)
      analysis/                     Claude analysis → category, summary, next action
        index.ts  types.ts  validation.ts  prompt.ts  ai-client.ts  service.ts
      notifications/                Slack notification for HOT leads + IntegrationLog
        index.ts  types.ts  service.ts  slack-client.ts
    workflows/
      lead-enrichment.ts            analyse a lead, then notify if HOT (the only cross-module flow)
prisma/                             schema, migrations, seed
test/                               unit, DB-backed integration, HTTP contract and architecture tests
scripts/check-client-bundle.mjs     post-build scan of the browser bundle
```

| Module | Owns | Public API (`index.ts`) | Depends on |
|---|---|---|---|
| `leads` | Lead contact fields, `status` pipeline | `createLead`, `listLeads`, `getLead`, `updateLead`, `deleteLead`, schemas, `canTransition`, `categoryRank` | shared |
| `analysis` | AI columns on `Lead` (`category`, `ai*`, `analysis*`), Claude client | `analyzeLead`, `LeadAnalysisSchema` | leads, shared |
| `notifications` | `IntegrationLog` table, Slack client | `notifyHotLead`, `notifyHotLeadSafely`, `slackConfigured` | shared |

**Boundary rules** (enforced by `test/architecture.test.ts`):
- Dependencies point one way: `app/proxy → workflows → modules → shared`. The module graph is acyclic.
- Other code uses a module only through its `index.ts` or `types.ts`; inside a module, files use relative imports.
- `src/client` never imports `src/server`, `src/app`, `server-only`, Prisma, the AI SDK or Node modules.
- `src/shared` imports nothing outside itself; `src/server` never imports `src/client` or `src/app`.
- `"use client"` appears only in `src/client`, only on components that use state, effects, the router or event handlers.
- Server entry points (`index.ts`, services, DB, env, AI and Slack clients, HTTP helpers) import `server-only`.
- `src/app` contains only routing files (`page`, `layout`, `route`, …).
- Route handlers never touch the database directly.

**Request flow for a new lead:** `POST /api/leads` → proxy checks → Zod validation → lead saved →
**201 returned immediately** → Claude analysis runs in the background (`after()`) → result stored
on the lead → if HOT, Slack is notified → the detail page polls and shows the result.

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

`src/server/modules/analysis/` · `src/server/workflows/lead-enrichment.ts`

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

`src/server/modules/notifications/`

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

Status codes: `400` validation · `401` login required · `403` cross-origin · `404` not found ·
`409` duplicate email / invalid status change · `413` body over 16 KB · `415` not JSON · `429` rate limited.

```bash
curl -X POST http://localhost:3000/api/leads \
  -H "Content-Type: application/json" \
  -d '{"name":"Jane Doe","email":"jane@acme.example","company":"Acme","message":"We need 50 seats next month, budget approved. Can we book a demo?"}'
```

---

## Security

Validation on every input (strict Zod schemas, length limits, no mass assignment) · optional login
for the whole app · same-origin check for writes (CSRF) · JSON-only bodies with a 16 KB cap · per-IP
rate limits on creation and on AI/Slack actions · security headers · generic 500s without stack
traces · secrets only in server env. Details and trade-offs: [docs/DECISIONS.md](docs/DECISIONS.md#15-security-layers-phase-4).

---

## Key decisions

Short write-ups with alternatives and trade-offs are in **[docs/DECISIONS.md](docs/DECISIONS.md)**, including:
Next.js full-stack vs separate API · SQLite/Prisma · `after()` vs a job queue · structured outputs plus a
second validation · SDK-managed retries for the AI vs hand-written retries for Slack · stale-result guard ·
prompt-injection handling · Slack vs other integrations · security layers.

---

## Testing

108 tests (`npm test`):
- **Validation & business rules:** schemas, status transitions, ranking
- **AI:** success, malformed/oversized output, refusal, truncation, auth/rate-limit/timeout errors, prompt delimiting (Claude SDK mocked)
- **Slack:** Bearer auth, `ok:false`, Retry-After, backoff, timeouts, no-retry cases, escaping (fetch mocked)
- **Integration (real SQLite test DB):** analysis is stored or failure recorded, stale results dropped, Slack idempotency and retry logging
- **Security:** Basic auth, origin check, rate limiter, body size and content-type
- **HTTP contract:** every endpoint called through its real route handler: status codes, response shapes, error bodies
- **Architecture:** client/server/shared split, module boundaries and dependency direction (fails if a new import breaks them)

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

- **Background work isn't durable:** analysis runs via `after()`. If the server restarts mid-analysis the lead stays *pending* (Re-analyze recovers it). Production: a job queue (e.g. BullMQ) with retries.
- **Single-instance rate limiting:** in-memory; multiple instances need Redis. Client IP from `X-Forwarded-For` is only trustworthy behind a trusted proxy.
- **Basic auth only:** no user accounts or roles. Production: real auth (e.g. Auth.js) with per-user access and an audit trail.
- **Slack race:** two simultaneous *first* sends for the same lead could both post; a unique "sent" marker or a queue would close it.
- **Missing lead page returns HTTP 200:** the not-found UI renders correctly, but because the page streams, the status code is already sent.
- **`npm audit`:** high-severity advisories in Prisma's CLI config loader (build/migrate time only); fixed in Prisma 7, a breaking upgrade.
- **SQLite:** fine for a demo; use Postgres for concurrent writers. No encryption at rest for PII.
- **AI quality** is checked by tests on behaviour, not accuracy. Next step: a labelled set of leads to measure agreement with human judgement.
