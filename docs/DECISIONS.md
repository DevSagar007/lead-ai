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

## 5. AI: Claude with structured outputs + a second Zod check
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
