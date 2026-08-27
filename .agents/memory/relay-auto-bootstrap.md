---
name: Relay auto-bootstrap + Zapier push
description: How relay credentials are persisted to .env.offline and how the Zapier inbound endpoint activates the relay from gpcybersecurity.com side.
---

## What was built

**`lib/guardianPosseRelay.ts`**
- `persistRelayCredentials(relayId, secret)` — writes `GP_RELAY_ID` + `GP_RELAY_JWT_SECRET`
  to `.env.offline` using `setEnvFileLine()`, which replicates the shell `set_env_var()` logic
  (replace existing `KEY=` line or append). Called automatically after every successful
  `register()` or `fleetProvision()`.
- `forceProvision()` (exported) — calls `fleetProvision()`, persists, restarts heartbeat.
- `activateWithCredentials(relayId, jwtSecret)` (exported) — loads external creds, persists, starts heartbeat.

**`routes/relay.ts`**
- `POST /api/relay/admin/provision` — `requireAuth + requireAdmin`; calls `forceProvision()`.
- `POST /api/relay/zapier/activate` — `Authorization: Bearer <CROSS_PLATFORM_SSO_SECRET>`;
  accepts `{ relay_id, jwt_secret }` from gpcybersecurity.com Zapier zap; activates + persists.
  Optional `X-GP-Sig` HMAC header for extra verification.

**`guardian-qs/src/pages/settings.tsx`**
- Auto-Connect button in Kojie Core card → calls `/api/relay/admin/provision`.
- Hive Mind Team panel explains shared-relay team routing for 12 members.
- Zapier Hook instructions panel shows exact URL/header/body to configure.

## Why

Relay credentials (relay_id + jwt_secret) previously lived only in memory.
Every restart silently dropped into dormant mode unless GP_RELAY_ID + GP_RELAY_JWT_SECRET
were pre-set in env. Now first-provision auto-writes them to .env.offline, so the
relay is always hot on restart without any manual copy step.

## How to apply

- The default Fleet API host is `gpcybersecurity.com`. `guardianposse.com` is
  a canonical marketing host and returns an HTML redirect for relay paths; a
  relay check-in must never use it as the fallback endpoint.
- On first deploy: click "Auto-Connect" in Settings → Kojie Core, OR set up the
  Zapier zap on gpcybersecurity.com to POST credentials to `/api/relay/zapier/activate`.
- Subsequent restarts: relay reads GP_RELAY_ID + GP_RELAY_JWT_SECRET from .env.offline
  (already on lines 199-206 of guardianPosseRelay.ts — skip-registration fast path).
- Stale relay credentials (401 `Invalid token`): pull the existing relay set from
  `/local-agent/api/relay/fleet-sync`, prefer the current relay when usable, otherwise
  select the newest ready relay, persist its returned JWT, and retry check-in once.
- A 409 from fleet provisioning means the instance already has the allowed relay count;
  synchronize existing credentials instead of repeatedly provisioning more relays.

**Why:** The Fleet API intentionally rejects duplicate provisioning after the instance
reaches its relay limit. Treating a stale JWT as a first-provision event creates conflicts
and leaves the relay offline even though recoverable credentials already exist.

**How to apply:** Use fleet provisioning only when fleet sync has no usable credential.
Never log synchronized JWTs or other returned credential values.

## Security notes

- The Zapier endpoint uses `Bearer <CROSS_PLATFORM_SSO_SECRET>` — same secret already
  used in `register()` Bearer auth. Safe over HTTPS. Never log the secret.
- Bearer auth is practical for Zapier (no HMAC timestamp to compute). Optional `X-GP-Sig`
  HMAC check is available if gpcybersecurity.com can send it.
