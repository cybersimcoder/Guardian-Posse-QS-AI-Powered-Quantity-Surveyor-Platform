---
name: PSAB-CR Platform Sovereignty Alignment Bridge
description: GP-#1748 — live relay sync CRM (kojie.works) ↔ gpcybersecurity.com; alignment matrix; CybDoc push; relay header mismatch documented.
---

# PSAB-CR — Platform Sovereignty Alignment Bridge

**GP#:** GP-#1748  
**Filed:** 2026-08-01  
**Next free:** GP-#1749  
**Page:** `/platform-alignment` in Guardian CRM

## Relay Header Mismatch (critical)
gpcybersecurity.com's relay auth expects **discrete headers**:
- `X-GP-Timestamp: <unix_seconds>`
- `X-GP-Signature: <hmac_hex>`

But the `gpHmac()` helper in `relay.ts` sends a single `Authorization: HMAC-SHA256 ts=…,sig=…` header. Until gpcybersecurity.com accepts the combined header (or `proxyGp` is updated to send discrete headers), all 5 relay endpoints return 401. The CRM page surfaces this error message verbatim so the user sees the exact requirement.

**Why:** gpcybersecurity.com and kojie.works evolved HMAC signing conventions independently; they need to converge on one standard.

**How to apply:** To fix, update `gpHmac()` return type and `proxyGp()` to send both `X-GP-Timestamp` and `X-GP-Signature` as separate headers, or confirm gpcybersecurity.com will accept the combined `Authorization` header.

## 5 Relay Endpoints
- `GET /api/relay/gp/manifest` — platform CI registry + proof surface hash
- `GET /api/relay/gp/governance` — CM Plan sync (primary CM bridge channel)
- `GET /api/relay/gp/ot-intelligence` — OT posture for CMMC SC coverage
- `GET /api/relay/gp/pcm-telemetry` — NeurPac/PCM^RTOS telemetry receipts
- `GET /api/relay/gp/portfolio` — gpcybersecurity.com project portfolio

## Alignment Matrix (6 areas)
Proof Surface · CMMC Compliance · CM Plan/ECO · Secure Comms · Doc Intelligence · Sales Intelligence

## CybDoc Push
`POST /api/cyberdoc/push-gpcyber` — seals CRM doc queue and delivers to gpcybersecurity.com relay; already plumbed in cyberdoc.ts; surfaced in the CRM page.
