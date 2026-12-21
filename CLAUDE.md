# AI-Powered Lead Management System — Project Guide

Take-home assessment (Mid-Level Software Engineer). 48-hour window. AI tools allowed,
but every line must be explainable in the follow-up interview.

## Scoring rubric (drives every priority decision)
| Area | Marks | Where it lives |
|---|---|---|
| Third-party integration | 25 | `src/server/modules/notifications/` |
| AI integration | 25 | `src/server/modules/analysis/` |
| Business logic & problem-solving | 20 | `src/server/modules/leads/`, `src/server/workflows/` |
| Code quality & technical implementation | 20 | everywhere: types, validation, tests |
| Documentation & explanation | 10 | `README.md`, `docs/DECISIONS.md` |

UI polish is NOT scored. Functionality + sound reasoning is.

## Stack (decided)
- Next.js (App Router) + TypeScript — one repo, API routes + simple UI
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
- Client/server split: browser code in `src/client`, server-only code in `src/server` (entry points `import "server-only"`),
  pure shared code in `src/shared`, routing only in `src/app`. Client never imports server.
- Modular monolith: `app/proxy → workflows → modules → shared`. Use another module only through its
  `index.ts`/`types.ts`; cross-module flows go in `src/server/workflows/`. `test/architecture.test.ts` enforces this.
