---
name: Admin action OTP gate
description: Per-action email OTP second factor for destructive admin operations, layered on top of the existing session JWT admin gate.
---

# Admin Action OTP Gate

## What it is
A second-factor email OTP layer applied to **specific destructive admin operations** AFTER the admin is already authenticated (JWT session in place). Distinct from the sign-in OTP (which gates JWT issuance in `auth.ts`).

**Why:** Stolen session JWT gives full admin access. The action OTP ensures that even with a stolen JWT, the attacker cannot execute destructive writes without also controlling the admin's email inbox at that moment.

## How to apply
- Backend: `POST /api/admin/otp/action-request` + `POST /api/admin/otp/action-verify` in `artifacts/api-server/src/routes/admin-otp.ts`
- Middleware: `requireActionToken(actionName)` in `artifacts/api-server/src/middleware/security.ts`
- Frontend: `useAdminActionGate()` hook in `artifacts/guardian-qs/src/components/AdminActionGate.tsx`
- Currently wired onto: `POST /api/admin/settings/ai-timeout` (via `requireActionToken("update_ai_timeout")`)

## Key details
- OTP stored in existing `auth_otp` table under key `_adm_:${email}` (separate namespace from sign-in OTPs which use plain `email`)
- TTL: 5 minutes (tighter than sign-in OTP's 15 min)
- Rate limit: 60s between sends (shared constant `RATE_LIMIT_S`)
- Max attempts: 5 before code burned
- Action token JWT: `{ sub: email, action, purpose: "admin_action_otp" }`, 5 min TTL, signed with `SESSION_SECRET`
- Token binding: email + action name must match session's `verifiedEmail` — prevents cross-session reuse

## Adding a new protected action
1. Add the action name to `ACTION_LABELS` in `admin-otp.ts`
2. Add `requireActionToken("your_action_name")` to the route (after `requireAuth + requireAdmin`)
3. Frontend: call `gate("your_action_name", (token) => doAction(token))` and pass token as `X-Admin-Action-Token` header

## Atomicity
OTP consume uses raw SQL `SELECT ... FOR UPDATE` inside a `db.transaction()` to prevent race conditions under autoscale (same pattern as sign-in OTP; see otp-durable-store-atomicity.md).
