# Technical decisions

What was chosen, why, and what it costs.

## 1. Two apps: Express API and Next.js frontend
- **Alternatives:** Next.js full stack (the first version), one shared package
- **Why:** each app installs, tests and deploys alone, and server code or secrets can't reach the browser.
- **Tradeoff:** two processes to run. The apps share no code, so an API change is made in both.

## 2. Modular monolith
- **Alternatives:** folders by technical layer, microservices
- **Why:** each feature (`leads`, `analysis`, `notifications`) can be read, tested and changed on its own, in one process.
- **Cross-module work** (analyse, then notify if HOT) is in `workflows/` and injected by `app.ts`, so modules have no cycles.
- **Tradeoff:** the boundaries are a convention; `test/architecture.test.ts` checks the imports to enforce them.

## 3. SQLite via Prisma
- **Alternatives:** Postgres, MongoDB
- **Why:** no setup for reviewers; Prisma can switch to Postgres later.
- **Tradeoff:** one writer at a time.

## 4. AI fields on the Lead row
- **Alternatives:** a separate analysis table with history
- **Why:** one current analysis per lead; simple queries and sorting.
- **Tradeoff:** a new analysis overwrites the old one.

## 5. The lead is saved first, analysis runs after the response
- **Alternatives:** analyse before responding, a job queue (BullMQ + Redis)
- **Why:** a slow or failing AI or Slack call never delays or loses a lead, and no extra infrastructure is needed.
  Failures are stored and can be retried from the lead page.
- **Tradeoff:** work is in memory. Shutdown waits up to 10 s, but a crash loses it and the lead stays PENDING until
  Re-analyze. Production would use a queue.

## 6. Claude with structured outputs, then our own check
- **Alternatives:** free-text prompt + `JSON.parse`, tool use
- **Why:** the JSON schema fixes the shape; `validateLeadAnalysis` then checks types, lengths and ranges, because
  model output is untrusted and the schema can't express every limit.
- **Settings:** `effort: "low"` (a simple classification), 30 s timeout, fallback model if Claude refuses.
- **Retries** come from the SDK (2, with backoff). Our own loop on top would multiply them.

## 7. Outdated AI results are dropped
- The result is saved only if the lead's message is still the one that was analysed. An edit or delete during the
  call can't be overwritten by an old answer.

## 8. Prompt injection and data minimisation
- Lead text is wrapped in `<lead>` tags, declared as data, and can't close the tag.
- This lowers the risk but can't remove it, so the AI can only fill in the analysis fields. The one follow-up is the
  Slack message for a HOT lead.
- Phone and the email's local part are not sent to Claude; phone and email are not sent to Slack.

## 9. Slack Web API for the integration
- **Alternatives:** incoming webhook, HubSpot, email
- **Why:** sales hears about a HOT lead at once, with real token auth and real failure cases to handle.
- **Retries:** 429 waits for `Retry-After` (max 30 s); 5xx, network errors and timeouts back off, 3 attempts in total.
  Configuration errors such as `invalid_auth` are not retried, nor is an unreadable reply: the message may already be posted.
- **At most once:** a lead with a successful log entry is not posted again. Two simultaneous first sends could still race.
- **Escaping:** `&`, `<` and `>` are escaped, so a lead can't mention `@channel` or plant a fake link.

## 10. Validation in plain TypeScript
- **Alternatives:** Zod (used at first)
- **Why:** one small file, `backend/src/shared/validation/validate.ts`, covers requests, env, Claude and Slack, with one
  dependency fewer and code that can be explained line by line.
- **Tradeoff:** types are written by hand and the email pattern is ours to maintain.

## 11. Security
| Threat | Defence |
|---|---|
| Reading customer data | Optional login (`DASHBOARD_USER` / `DASHBOARD_PASSWORD`), constant-time compare |
| CSRF | Origin check on every write, JSON-only bodies |
| Flooding, AI and Slack cost | Per IP: 20 creates/min, 10 AI or Slack actions/min |
| Huge payloads | 16 KB body limit, field length limits |
| Mass assignment | Unknown fields are refused |
| Injection | Prisma queries only; React escapes output |
| Leaks | Secrets only in `backend/.env`, never logged; unknown errors return a generic 500 |

- **Basic login instead of accounts:** one switch for reviewers. A real product needs users and roles.
- **Login cookie:** browsers don't send a Basic login to another origin, so the API issues a signed, HttpOnly cookie (12 h).
  Changing the password revokes it.
- **Client IP:** `X-Forwarded-For` can be faked, so it is ignored unless `TRUST_PROXY` is set.

## 12. shadcn/ui and Tailwind
- **Why:** accessible components without writing them by hand; the code is copied in, and unused parts were removed.
- **Tradeoff:** more dependencies than plain CSS.
