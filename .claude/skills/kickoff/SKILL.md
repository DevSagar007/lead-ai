---
name: kickoff
description: Start or resume the AI lead management assessment. Use at the beginning of each work session to see the phase plan, the current phase, and the definition of done.
---

# Kickoff — 48-hour delivery plan

Work phase by phase. Do not start a phase until the previous one runs end-to-end.
A working thin slice beats a half-built big system.

## Phase 0 — Setup (≈2h)
1. `npx create-next-app@latest lead-ai --ts --app --eslint --src-dir`
2. Install: `prisma @prisma/client zod @anthropic-ai/sdk` and dev `vitest`
3. `git init`, `.gitignore` includes `.env`, `*.db`
4. Create `.env.example`: `DATABASE_URL`, `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL`, `SLACK_BOT_TOKEN`, `SLACK_CHANNEL_ID`
5. Folder layout:
   ```
   src/
     app/                 # UI pages + api/ route handlers (thin)
     server/
       db.ts              # Prisma client singleton
       validation/        # Zod schemas
       services/          # business logic (leadService, analysisService)
       ai/                # AI client, prompt, output schema
       integrations/      # slack client, http helpers
       errors.ts          # AppError + error → HTTP mapping
   prisma/schema.prisma
   docs/DECISIONS.md
   ```
6. First commit.

## Phase 1 — Lead CRUD (≈6h) → run `/lead-crud`
Done when: create/list/view/update/delete + status change work from UI and curl.

## Phase 2 — AI analysis (≈8h) → run `/ai-scoring`
Done when: new lead gets Hot/Warm/Cold + summary + next action stored as JSON; AI failure leaves lead saved with `analysisStatus = FAILED` and a Re-analyze button works.

## Phase 3 — Third-party integration (≈6h) → run `/integration`
Done when: Hot lead posts to Slack; bad token / network error / 429 are handled and logged in `IntegrationLog`; lead is never lost.

## Phase 4 — Hardening (≈4h) → run `/security-check`
Tests for validation, AI output parsing, integration error paths.

## Phase 5 — Docs & submission (≈4h) → run `/docs-and-interview`

Leave the remaining time as buffer. Deploy (Vercel + hosted Postgres, or just clear local run steps).

## Definition of done (submission checklist)
- [ ] Repo public/accessible, no secrets in history (`git log -p | grep -i key`)
- [ ] `npm install && npx prisma migrate dev && npm run dev` works from a clean clone
- [ ] README: setup, env vars, architecture, decisions, AI tools used, known limitations
- [ ] Works without Slack token (integration disabled gracefully) — reviewer may not have one
- [ ] Demo video or live link (optional, strong plus)
