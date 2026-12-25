---
name: lead-crud
description: Build or change the lead data model, REST API, validation and status rules. Use for anything touching the Lead table, /api/leads routes, or lead status.
---

# Lead CRUD

## Data model
`backend/prisma/schema.prisma`. AI fields live on `Lead`: one current analysis per lead (see DECISIONS.md).

## API
| Method | Path | Notes |
|---|---|---|
| POST | /api/leads | validate → save → trigger analysis (async-safe) → 201 |
| GET | /api/leads | `?status=&category=&q=&page=` filtering + pagination |
| GET | /api/leads/:id | 404 if missing |
| PATCH | /api/leads/:id | partial update; re-analyze if `message` changed |
| DELETE | /api/leads/:id | 204 |
| POST | /api/leads/:id/analyze | manual re-run of AI |

Controllers stay thin: parse → call service → map result. Logic lives in `backend/src/modules/leads/lead.service.ts`.

## Validation (`lead.validation.ts`, helpers in `backend/src/shared/validation/validate.ts`)
- name 1–100, trimmed; email valid + lowercased; phone optional, E.164-ish regex; company ≤100; message 1–2000
- `parseLeadUpdate`: same fields as `parseLeadCreate`, all optional, plus `status`
- Reject unknown fields (`unknownKeys: "reject"`)

## Business rules (these earn "business logic" marks)
- Status transitions: NEW→CONTACTED→QUALIFIED→CLOSED; allow →CLOSED from any; block going backwards from CLOSED (return 409). Put it in one `canTransition(from, to)` function with tests.
- Duplicate email → 409 with clear message (not a 500 from Prisma P2002).
- Sort list: HOT first, then newest.

## Error format (consistent everywhere)
```json
{ "error": { "code": "VALIDATION_ERROR", "message": "...", "details": [...] } }
```
Map: validation→400, NotFound→404, Conflict→409, unknown→500 (log it, don't leak stack).

## UI (keep simple)
- `/` list table with status + category badges and filters
- `/leads/new` form, `/leads/[id]` detail with AI panel, status dropdown, Re-analyze button
