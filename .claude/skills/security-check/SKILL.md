---
name: security-check
description: Run the security and hardening checklist before submission — secrets, PII, validation, error leakage. Use in Phase 4 or before any push.
---

# Security & hardening checklist

Go through each item, fix or note it in README "Known limitations".

## Secrets
- [ ] `.env` in `.gitignore`; `.env.example` has placeholders only
- [ ] `git log -p --all | grep -iE "sk-ant|xoxb|api_key"` returns nothing
- [ ] Keys read only server-side (no `NEXT_PUBLIC_` prefix on secrets)
- [ ] Env validated at startup (`backend/src/config/env.ts`) — clear error if required var missing

## Input & output
- [ ] All API bodies validated with `unknownKeys: "reject"`
- [ ] Length limits on every string (protects DB and AI cost)
- [ ] React escapes output by default — no `dangerouslySetInnerHTML`
- [ ] Prisma parameterized queries (no raw SQL with string concat)
- [ ] AI prompt-injection delimiting in place (see `/ai-scoring`)

## Errors & logging
- [ ] 500 responses return generic message; stack only in server logs
- [ ] Logs never contain tokens or full lead PII (log lead id instead)

## PII
- [ ] Only needed fields sent to AI and Slack (data minimization)
- [ ] Mention: no auth on the app is a known limitation; production would add login + roles

## Nice-to-have (mention if not done)
- Rate limiting on POST /api/leads
- Basic auth / NextAuth for the dashboard
- Encryption at rest for production DB
