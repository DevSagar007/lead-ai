---
name: docs-and-interview
description: Write the README, DECISIONS.md and AI-usage notes for submission, and prepare for the follow-up technical interview. Use in the final phase.
---

# Docs & interview prep

## README.md sections (in this order)
1. **Overview** — 3 lines: what it does, screenshot/GIF
2. **Tech stack** — with one-line "why" each
3. **Quick start**
   ```bash
   git clone … && cd lead-ai
   cp .env.example .env      # fill keys
   npm install
   npx prisma migrate dev && npx prisma db seed
   npm run dev               # http://localhost:3000
   npm test
   ```
4. **Environment variables** — table: name, required?, description, example
5. **Architecture** — small diagram (route → service → db / ai / integration)
6. **AI implementation** — flow, output schema, rubric, retries, fallback, prompt-injection handling
7. **Third-party integration** — Slack: why, auth, error handling table, idempotency
8. **API reference** — endpoints table + one curl example
9. **Key decisions & tradeoffs** — link to `docs/DECISIONS.md`
10. **AI tools used** — honest: which tool (Claude Code, etc.), what for (scaffolding, tests, review), what you changed/verified yourself
11. **Known limitations & next steps** — no auth, sync analysis (would use a queue), SQLite, etc.

## docs/DECISIONS.md — short ADR style
For each: Decision · Alternatives · Why · Tradeoff. Cover: stack, SQLite vs Postgres,
AI fields on Lead table, sync vs queue for analysis, Slack vs other integrations, own validation helpers instead of Zod.

## Interview prep — be able to answer
- Walk me through what happens when a lead is created (trace the code)
- What if the AI returns invalid JSON? What if Slack is down?
- Why not retry on 401? How does Retry-After work?
- How would you scale this to 10k leads/day? (queue + worker, batching, caching, idempotency keys)
- How do you stop prompt injection? Limits of your approach?
- How would you test AI output quality? (fixed eval set of labeled leads, measure agreement)
- Which parts did AI write, and what did you change after review?

Before submitting: read every file once yourself, top to bottom. If you can't explain a line, simplify it.
