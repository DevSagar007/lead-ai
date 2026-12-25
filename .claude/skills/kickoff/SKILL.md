---
name: kickoff
description: Start or resume the AI lead management assessment. Use at the beginning of each work session to see the phase plan, the current phase, and the definition of done.
---

# Kickoff — 48-hour delivery plan

Work phase by phase. Do not start a phase until the previous one runs end-to-end.
A working thin slice beats a half-built big system.

## Phase 0 — Setup
Done: `backend/` (Express, Prisma) and `frontend/` (Next.js). Layout and commands are in the README.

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
- [ ] README quick start works for both apps from a clean clone
- [ ] README: setup, env vars, architecture, decisions, AI tools used, known limitations
- [ ] Works without Slack token (integration disabled gracefully) — reviewer may not have one
- [ ] Demo video or live link (optional, strong plus)
