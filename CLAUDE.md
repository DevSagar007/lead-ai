# AI-Powered Lead Management System — Project Guide

Take-home assessment (Mid-Level Software Engineer). 48-hour window. AI tools allowed,
but every line must be explainable in the follow-up interview.

## Scoring rubric (drives every priority decision)
| Area | Marks | Where it lives |
|---|---|---|
| Third-party integration | 25 | `src/server/modules/notifications/`, `src/server/integrations/slack/` |
| AI integration | 25 | `src/server/modules/analysis/`, `src/server/integrations/anthropic/` |
| Business logic & problem-solving | 20 | `src/server/modules/leads/`, `src/server/workflows/` |
| Code quality & technical implementation | 20 | everywhere: types, validation, tests |
| Documentation & explanation | 10 | `README.md`, `docs/DECISIONS.md` |

UI polish is NOT scored. Functionality + sound reasoning is.

## Stack (decided)
- Node.js + Express 5 API (`src/server`, port 4000) + Next.js (App Router) frontend (port 3000); `/api/*` is rewritten to Express
- Prisma ORM + SQLite (dev, zero-setup for reviewers); Postgres-ready via `DATABASE_URL`
- Zod for every input boundary (HTTP body, AI output, third-party responses)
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
- Never commit `.env`. Keep `.env.example` up to date with every variable.
- AI or integration failure must NEVER fail lead creation. Lead saves first; enrichment is best-effort and recorded.
- Validate everything crossing a boundary with Zod. Never trust AI output shape.
- Small commits with clear messages — reviewers read history.
- Two processes: the Express API (`src/server`) and the Next.js frontend (`src/app`, `src/client`). The frontend
  reaches the API over HTTP only, never by import. Pure shared code lives in `src/shared`.
- Modular monolith API: `server.ts → app.ts → workflows → modules → integrations → shared/config`. Inside a module:
  routes → controller → service → repository (only repositories use Prisma). Use another module only through its
  `index.ts`/`<name>.types.ts`; cross-module flows go in `src/server/workflows/` and are injected by `app.ts`.
  `test/architecture.test.ts` enforces this.
