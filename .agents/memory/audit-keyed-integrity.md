---
name: Audit keyed authenticated-origin (AU-3.3)
description: Design + honesty rules for the compliance audit HMAC integrity envelope
---

# Compliance audit authenticated origin (HMAC)

The compliance audit trail binds each record to a server-held key (HMAC-SHA256)
so after-the-fact alteration of a signed record fails verification.

**Design rule — bind the envelope identity into the MAC.** The tag must cover the
security-significant fields PLUS the envelope's own identity (keyId, per-record
nonce, signedAt). If those envelope fields are excluded from the MAC, an attacker
with store-write access can flip `alg`/`keyId` (or swap nonce) and still verify
"authentic." The verifier must also validate the envelope (alg === expected,
mac matches `^[0-9a-f]{64}$`, nonce/signedAt present) BEFORE recomputing.
**Why:** code review caught both holes (envelope-field tamper + missing
structural validation) in round 1.

**Honesty rules (STRICT-HONESTY):**
- It detects *content alteration* only. It does NOT provide replay/re-ordering
  protection — a copied genuine row still verifies. Claiming replay protection
  needs a hash-chained sequence over the DB rows (not built). Never claim it.
- Dormant-until-configured: reads key from env, NO demo key shipped; unsigned
  records carry an explicit `keyed:false`/`alg:"none"` marker so absence of
  authentication is on the record, not silently implied.
- It is node:crypto HMAC, NOT FIPS-140 validated → "evidences/supports" AU-3.3,
  does not satisfy it for a CUI enclave.

**Robustness rule:** compute the signature INSIDE the audit-write try/catch — a
canonicalization/serialization throw (BigInt, circular ref) must be absorbed by
the loud-but-non-breaking handler, never break the user's action.

**How to apply:** any future audit/ledger integrity work, or any readiness-map
claim about audit authenticity, must respect these scope limits and the
dormant-until-keyed posture.
