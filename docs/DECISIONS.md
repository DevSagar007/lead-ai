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

<!-- Add: AI provider choice, Slack choice, sync vs queue, Zod everywhere -->
