---
name: FAM-LSOA Production API
description: Live backend surface for the LSOA Desktop Agent — routes, DB schema, seal engine, and known gotchas.
---

## LSOA Production API — What's Live

**Files:**
- `artifacts/api-server/src/routes/lsoa.ts` — ~1315 lines; all routes
- `artifacts/api-server/src/routes/lsoa-seal.ts` — seal engine (pure functions, no DB)
- `artifacts/api-server/src/routes/lsoa-controls.ts` — CMMC/NIST lookup tables

**Route registration rule:** Inside the router (mounted at `/api` and `/api-server/api`), LSOA routes use `/lsoa/*` NOT `/api/lsoa/*`. The dual app mounts handle both external prefixes automatically. Registering with `/api/lsoa/*` inside the router causes 401-not-found passthrough.

## DB Tables (bootstrapped at startup)

- `lsoa_early_access` — signup form submissions
- `lsoa_sessions` — model config, relay state, cloud fallback flag, tenant_id
- `lsoa_audit_chain` — pre-execution sealed records with CMMC/NIST arrays
- `lsoa_white_label_configs` — per-tenant branding + policy flags

**seal_ts TEXT column** — added to `lsoa_audit_chain` to store the exact ISO-8601 string used in the HMAC. Must be used in verify (`row.seal_ts`) NOT `new Date(row.created_at).toISOString()`. Postgres TIMESTAMP round-trips break the HMAC match. Migration: `ALTER TABLE lsoa_audit_chain ADD COLUMN IF NOT EXISTS seal_ts TEXT NOT NULL DEFAULT ''`.

## Endpoints (all public — mounted before protectedRouter)

| Method | Path | Notes |
|--------|------|-------|
| GET | /api/lsoa/models | probes Ollama :11434, LM Studio :1234, GPT4All :4891 |
| POST | /api/lsoa/session | creates session row |
| GET | /api/lsoa/session/:id | fetch session |
| POST | /api/lsoa/chat | AI chat with seal; cloud_fallback gated |
| POST | /api/lsoa/action/seal | pre-execution seal; returns actionId, chainHash |
| POST | /api/lsoa/action/complete | appends result + CMMC/NIST controls |
| GET | /api/lsoa/audit-chain | list actions for session |
| GET | /api/lsoa/audit-chain/verify | re-derive HMACs; valid: true if all match |
| GET | /api/lsoa/audit-chain/export | JSONL export |
| GET | /api/lsoa/compliance/cmmc | controls covered by session actions |
| GET | /api/lsoa/compliance/nist | NIST SP 800-53 coverage |
| GET | /api/lsoa/compliance/export | compliance report JSON |
| POST | /api/lsoa/relay/connect | connect to GP relay |
| POST | /api/lsoa/relay/disconnect | disconnect relay |
| GET | /api/lsoa/relay/status | relay connection state |
| GET/PUT | /api/lsoa/white-label/:tid | tenant config |
| POST/GET | /api/lsoa/early-access | signup form (launchEmail-only variant accepted) |

## Auth pattern

All LSOA routes are public. Session routes use `x-lsoa-session-id` header. White-label PUT requires `x-admin-key`.

## Seal engine

```
preSealHash = HMAC-SHA256(key=lsoa-seal:{SESSION_SECRET},
                          data=[actionId, sessionId, actionType, instruction, timestamp].join("|"))
chainHash   = HMAC-SHA256(key=..., data=[preSealHash, priorChainHash ?? "LSOA-GENESIS"].join("|"))
```

Key is `lsoa-seal:${SESSION_SECRET}` (dev fallback: `lsoa-seal:dev-insecure-key`).

## CMMC/NIST mapping

14 action types in `lsoa-controls.ts`. Each maps to specific CMMC 2.0 L2 practices and NIST SP 800-53 Rev 5 controls. Applied automatically on `action/complete`. Example: `file_read` → `['AC.L2-3.1.3', 'AU.L2-3.3.1', 'AU.L2-3.3.2', 'MP.L2-3.8.2']`.

**Why:** Audit chain verifies correctly only when seal_ts (TEXT) is stored and replayed. Timestamp stored as TIMESTAMPTZ and re-serialized via `new Date().toISOString()` differs by microsecond rounding and breaks the HMAC.
