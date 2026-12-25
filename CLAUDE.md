# AI-Powered Lead Management System — Project Guide

Take-home assessment (Mid-Level Software Engineer). 48-hour window. AI tools allowed,
but every line must be explainable in the follow-up interview.

## Scoring rubric (drives every priority decision)
| Area | Marks | Where it lives |
|---|---|---|
| Third-party integration | 25 | `backend/src/modules/notifications/`, `backend/src/integrations/slack/` |
| AI integration | 25 | `backend/src/modules/analysis/`, `backend/src/integrations/anthropic/` |
| Business logic & problem-solving | 20 | `backend/src/modules/leads/`, `backend/src/workflows/` |
| Code quality & technical implementation | 20 | everywhere: types, validation, tests |
| Documentation & explanation | 10 | `README.md`, `docs/DECISIONS.md` |

UI polish is NOT scored. Functionality + sound reasoning is.

## Stack (decided)
- Two separate apps: `backend/` (Node.js + Express 5 API, port 4000) and `frontend/` (Next.js App Router, port 3000, calls the API at `NEXT_PUBLIC_API_URL`)
- Prisma ORM + SQLite (dev, zero-setup for reviewers); Postgres-ready via `DATABASE_URL`
- Plain TypeScript validation (`backend/src/shared/validation/validate.ts`) for every input boundary (HTTP body and query, env, AI output, third-party responses). No Zod
- AI: Anthropic Claude API (`@anthropic-ai/sdk`), structured JSON output
- Integration: Slack Web API (`chat.postMessage`, Bearer bot token) — notify on Hot leads
- Vitest for unit tests

## Skills in this repo
- `/kickoff` — 48h plan, phase order, definition of done
- `/lead-crud` — schema, REST API, validation, status rules
- `/ai-scoring` — Hot/Warm/Cold analysis, prompt, schema, fallbacks
- `/integration` — Slack integration, auth, retries, error handling
- `/security-check` — secrets, PII, input safety checklist
- `/docs-and-interview` — README template, DECISIONS.md, interview prep

## Rules
- Never commit `.env`. Keep each app's `.env.example` up to date. Secrets go in `backend/.env` only.
- AI or integration failure must NEVER fail lead creation. Lead saves first; enrichment is best-effort and recorded.
- Validate everything crossing a boundary with the helpers in `shared/validation`. Never trust AI output shape.
- Small commits with clear messages — reviewers read history.
- `backend/` and `frontend/` never import each other and share no code; the frontend uses HTTP only. An API contract
  change also needs `frontend/src/types/lead.ts`. Read `frontend/AGENTS.md` before changing Next.js code.
- Modular monolith API: `server.ts → app.ts → workflows → modules → integrations → shared/config`. Inside a module:
  routes → controller → service → repository (only repositories use Prisma). Use another module only through its
  `index.ts`/`<name>.types.ts`; cross-module flows go in `backend/src/workflows/` and are injected by `app.ts`.
  `test/architecture.test.ts` in each app enforces this. Run npm commands inside the app's folder.
