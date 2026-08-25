# Signed Relay Callback Contract

All external relay callbacks and the project-measurement pull endpoint use the
same fail-closed service-authentication envelope. This replaces the legacy
anonymous QS callback paths and the static Bearer credential accepted by the
Zapier relay-activation endpoint.

## Required headers

```text
X-Relay-Key-Id: gp-platform-2026-q3
X-Relay-Timestamp: <unix seconds>
X-Relay-Nonce: <16–128 URL-safe random characters>
X-Relay-Signature: <lowercase HMAC-SHA256 hex>
Content-Type: application/json
```

The signature input is exactly:

```text
<UPPERCASE METHOD>\n
<exact request path, including its query string>\n
<sha256 hex of exact raw request bytes>\n
<timestamp>\n
<nonce>\n
<key id>
```

For example, the full path is `/api/qs/agent-result`, not the router-relative
`/qs/agent-result`. A GET uses the SHA-256 of an empty body and signs the
complete query string as received.

The server accepts timestamps within five minutes, uses a durable single-use
nonce record, and rejects replayed, stale, malformed, unknown-key, or invalid
signatures before any callback code runs. Callback JSON is capped at 256 KB.

## Scope binding

`POST /api/qs/agent-result` and `POST /api/qs/reanalyze` must include numeric
`project_id` and `tenant_id`. The tenant is the Guardian QS project's normalized
`owner_email` until a separate tenant model exists. The server derives the
project through the submitted job/photo or measurement, then rejects a scope
mismatch. A job can produce one result only; a new valid nonce cannot create a
second measurement after that job is complete.

`GET /api/qs/measurements` requires signed `project_id` and `tenant_id` query
parameters and returns a deliberately redacted measurement shape. It never
returns raw agent breakdowns or internal analysis details.

`POST /api/relay/zapier/activate` is also signed and only permits the configured
`gpcybersecurity` service identity. It no longer accepts the prior static
Bearer token.

## Key rotation and deployment migration

Configure `RELAY_CALLBACK_KEY_RING` on the receiving Hub as JSON:

```json
[
  {"id":"gp-platform-2026-q3","secret":"<new secret>","service":"gpcybersecurity","allowedTenants":["owner@example.com"]},
  {"id":"gp-platform-2026-q2","secret":"<retiring secret>","service":"gpcybersecurity","allowedTenants":["owner@example.com"]}
]
```

1. Add the new key alongside the retiring key on the Hub.
2. Update the upstream callback sender to sign with the new key ID and this
   exact envelope. It must supply the job/measurement's expected project and
   owner scope.
3. Verify accepted callback audit records reference the new key ID.
4. Remove the retiring key only after the sender migration window closes.

Existing deployments without an explicit ring may use the named
`GP_RELAY_JWT_SECRET` compatibility key ID `gp-relay-jwt-v1` temporarily.
Its tenant allowlist must be set separately through
`RELAY_CALLBACK_ALLOWED_TENANTS`. When neither is configured, all signed
callback routes return 503 rather than falling back to anonymous or Bearer
access. A key that has no `allowedTenants` or `allowedProjectIds` cannot read or
change project data.

Before deployment, run `pnpm --filter @workspace/db run push` with the schema
migration role. The tracked `relay_callback_nonces` Drizzle schema entry creates
the durable nonce ledger and expiry index. The callback path deliberately
performs DML only and fails closed if that pre-provisioned ledger is unavailable,
so its runtime database role can be limited to DML permissions.

## Public endpoint change

`GET /api/relay/health` is the only anonymous relay endpoint and returns only
`{"ok":true}`. Detailed status, identity, and upstream proxy data now require a
signed-in Guardian QS session. Update unauthenticated monitoring to use the
liveness endpoint rather than querying operational relay state.