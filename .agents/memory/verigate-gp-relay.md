---
name: VeriGate → Guardian Posse evidence relay
description: Posture and security constraints for the kojie.works → gpcybersecurity.com receipt relay
---

# VeriGate evidence relay (kojie.works api-server → Guardian Posse)

Receipts are produced CLIENT-SIDE in the browser (atombeam-grid Verigate page) via
`@workspace/verigate-edge`. The server only sees them when the browser POSTs them.
The durable side: `POST /verigate/receipts` validates, verifies digest, persists to
`verigate_receipts`, and relays via `submitEvidence()`.

**Dormant-until-configured is the intended posture.** `submitEvidence()` returns
`local-only` (no egress) unless a live GP session exists (`registered && relayId &&
relayApiKey`), which only happens when `CROSS_PLATFORM_SSO_SECRET` is set AND GP's
Fleet API answers (it currently 403s "fleet api not configured"). The proposed GP
ingest endpoint is `gpcybersecurity.com/local-agent/api/relay/evidence` — NOT yet
confirmed by GP. Honesty rule: /cmmc may say "relay wired but dormant", never "live".

## Rule: public browser-posted ingest that triggers authenticated egress needs a header-independent global rate cap
**Why:** `/verigate/receipts` is public (the browser holds no secret, so it can't be
API-key gated, and `requireParentOrigin` only allows gpcybersecurity.com — it would
403 the browser). A per-IP cap keyed on `x-forwarded-for` is spoofable: a direct
client rotates forged XFF values to bypass it, re-opening egress amplification once
the relay is live. **How to apply:** keep BOTH a per-IP window AND a global
window-count backstop that depends on no request header. The global cap bounds
worst-case outbound volume regardless of spoofing.

## Rule: digest verification is corruption detection, not authenticity
The receipt `digest` is a NON-KEYED SHA-256 over the canonicalized body
(`digestReceipt` in `@workspace/verigate-contract`). Server-side recompute+compare
catches corruption/accidental tampering, NOT forgery (anyone can recompute it).
Forgery resistance comes from GP re-deriving the verdict from the payload — never
from trusting the relayed receipt.

## Rule: "registered"/"live" must require BOTH relay_id and api_key
A GP register 200 with a missing credential is not a usable session. Setting
`registered=true` on bare `res.ok` lets `/relay-status` falsely claim "live" while
the evidence path is actually local-only. Derive live = `!!(relayId && relayApiKey)`.
