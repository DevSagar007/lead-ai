---
name: integration
description: Build or change the third-party integration (Slack notifications for Hot leads) — auth, retries, timeouts, error handling, logging. Use for anything in backend/src/modules/notifications or backend/src/integrations/slack. Worth 25 marks.
---

# Third-party integration — Slack

## Why Slack (put this in DECISIONS.md)
Real business value (sales team is alerted instantly on Hot leads), free, real Bearer-token
auth, and real failure modes to handle (invalid token, rate limit 429, `ok:false` with 200 status).

Alternatives you can mention: HubSpot CRM sync, email via Resend, email verification API.

## Setup
1. api.slack.com/apps → Create app → Bot token scope `chat:write`
2. Install to workspace → copy `xoxb-…` into `backend/.env` as `SLACK_BOT_TOKEN`
3. Invite bot to channel, copy channel id → `SLACK_CHANNEL_ID`

## Client design (`backend/src/integrations/slack/slack.client.ts`)
```ts
interface NotifyResult { success: boolean; statusCode?: number; error?: string; attempts: number }
async function notifyHotLead(lead): Promise<NotifyResult>
```
- Token from env only, sent as `Authorization: Bearer`. Never log it.
- `fetch` with `AbortController` timeout (~5s).
- Slack quirk: HTTP 200 can still be `{ ok: false, error: "channel_not_found" }` — check `ok`!
- Retry policy:
  | Case | Action |
  |---|---|
  | 429 | wait `Retry-After` seconds, retry (max 3) |
  | 5xx / network / timeout | exponential backoff 500ms, 1s, 2s |
  | `invalid_auth`, `not_authed`, `channel_not_found`, 4xx | no retry, log as config error |
- Validate Slack response with `validateSlackResponse`.
- Not configured (no token) → return `{ success:false, error:"NOT_CONFIGURED" }`, skip quietly. App must run without Slack.
- Every attempt result → `IntegrationLog` row. Show it on lead detail page ("Slack: sent ✓ / failed: invalid_auth").
- Idempotency: don't notify the same lead twice (check for a successful log first) — e.g. on re-analyze.

## Data handling
Message contains name, company, category, AI summary, link to lead. Omit phone/email in Slack (minimize PII spread) — explain in README.

## Tests (mock fetch)
success · ok:false · 429 then success · timeout · missing token · invalid_auth no retry
