---
name: Platform Auth System
description: Local offline account system for customer-owned Hub deployments — works without Clerk or internet.
---

## What it is
Local account/identity system that runs alongside Clerk. Designed for offline, air-gapped, and customer-owned Hub deployments where customers can't have accounts on the GP Clerk tenant.

## DB tables
- `platform_users` — email, name, password_hash (scrypt: salt:hash), role, active, created_by
- `platform_invites` — email, role, token_hash (sha256), created_by, expires_at, used_at

## JWT
- Payload: `{ sub: userId, email, name, role, source: "platform" }`
- Signed with `SESSION_SECRET` (same as other tokens)
- Distinguished by `source: "platform"` field — `verifyPlatformToken()` rejects tokens without it
- 7-day expiry

## Roles (least → most)
viewer → operator → admin → superAdmin

## Routes (all mounted at /api/platform/*)
- `GET  /setup-status`   — public; returns `{ setupComplete, deploymentName }`
- `POST /setup`          — public; creates first superAdmin; 409 if any user exists
- `POST /login`          — public; bcrypt-equivalent (scrypt) verify → JWT
- `POST /accept-invite`  — public; validates invite token, creates account → JWT
- `GET  /me`             — requirePlatformAuth
- `POST /change-password` — requirePlatformAuth
- `GET  /users`          — requirePlatformAdmin (lists users + pending invites)
- `POST /invite`         — requirePlatformAdmin (returns plaintext token for sharing)
- `PATCH /users/:id`     — requirePlatformAdmin
- `DELETE /invites/:id`  — requirePlatformAdmin

## Clerk bypass (app.ts)
`PLATFORM_PUBLIC_RE` and `PLATFORM_AUTH_RE` regexes bypass BOTH Clerk middleware passes. These are defined just before `LOOT_PUBLIC_RE`.

## Frontend pages (atombeam-grid)
- `/platform-setup`   — first-boot wizard (PUBLIC_PATHS)
- `/platform-login`   — sign-in (PUBLIC_PATHS)
- `/accept-invite`    — invite acceptance (PUBLIC_PATHS)
- `/user-management`  — admin panel (PUBLIC_PATHS, auth checked client-side via /me)
All four are in PUBLIC_PATHS so Clerk gate never blocks them.

## Install script
`install.sh` now auto-generates `SESSION_SECRET` and `KOJIE_API_KEY` via `openssl rand -hex 32` on first run. Each customer deployment gets unique keys — never reuses GP master keys.

**Why:** Customer Hub deployments ship with Clerk credentials set to the GP tenant; customers can't create their own Clerk accounts. This system gives them full self-service identity management offline.

**How to apply:** Any new auth-required route that must work for offline/platform users needs to use `requirePlatformAuth` instead of (or in addition to) `requireAuth`. The two systems are independent.

Offline Hub operator pages must validate platform sessions independently of the hosted Clerk session. A shared signing secret does not make a platform JWT a legacy admin JWT; admin actions must select the token's verified source and enforce the corresponding role, while hosted Clerk admins retain their own allowlist check.

**Why:** A signed-in hosted browser was rejected by legacy-only Pi ticket endpoints, while an offline platform token could pass a generic signature check but not the correct admin check. Treating these as interchangeable either blocks the legitimate operator or risks weakening authorization.

**How to apply:** For cross-mode operator routes, distinguish verified platform tokens from Clerk and legacy tokens before authorizing. For explicitly offline/platform Mac Hub deployments, a web page served on a separate port must reach the local API and use the locally validated platform session; never depend on internet access or Clerk for offline operation. Do not impose that offline model on an existing SSO installation: the operator identified the working Hub's historical login as Clerk/SSO. See the source/state migration boundary before diagnosing empty local account tables or proposing identity enrollment.

## Customer delivery
See `docs/customer-delivery.md` for full handoff runbook including pre-delivery checklist, first-boot instructions, Pi provisioning with per-deployment KOJIE_API_KEY, and key rotation procedure.
