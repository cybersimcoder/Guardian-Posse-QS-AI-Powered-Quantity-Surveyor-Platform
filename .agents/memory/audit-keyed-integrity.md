---
name: Audit keyed authenticated-origin (AU-3.3)
description: Design + honesty rules for the compliance audit HMAC integrity envelope
---

# Compliance audit authenticated origin (HMAC)

The compliance audit trail binds each record to a server-held key (HMAC)
so after-the-fact alteration of a signed record fails verification.

**Design rule — bind the envelope identity into the MAC.** The tag must cover the
security-significant fields PLUS the envelope's own identity (keyId, per-record
nonce, signedAt). If those envelope fields are excluded from the MAC, an attacker
with store-write access can flip `alg`/`keyId` (or swap nonce) and still verify
"authentic." The verifier must also validate the envelope (recognized algorithm,
matching versioned MAC format, nonce/signedAt present) BEFORE recomputing.
**Why:** code review caught both holes (envelope-field tamper + missing
structural validation) in round 1.

**Honesty rules (STRICT-HONESTY):**
- The base envelope detects *content alteration* only. A copied genuine row
  still verifies. Replay/re-ordering claims require separate sequence and
  custody verification; never infer them from one valid MAC.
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

## Key authority — local rotation + optional cloud HSM

Signing/verifying is behind a pluggable `AUDIT_KEY_AUTHORITY` seam
(`local` default; managed HSM authorities explicitly selected), not baked
directly into the HMAC helper.

- **Local rotation:** a verify-only key ring (`AUDIT_SIGNING_KEY_RING`, JSON
  array of retired `{keyId,key}`) lets `AUDIT_SIGNING_KEY`/`_KEY_ID` rotate
  without stranding historical records — signing always uses only the current
  key; the ring is verify-only. Rotation procedure: move the outgoing pair
  into the ring, then set new current key/id.
- **Managed HSM paths:** provider support or configuration is not qualification.
  Require live per-call evidence and the exact deployed module/deployment
  boundary before making a validated-cryptography claim. Keep provider selection
  explicit rather than assuming an available adapter is the active authority.
- **Why a pluggable seam, not a hard swap:** AWS KMS means network egress on
  every audit write — a real trade against the enclave's zero-egress
  air-gapped default. It must be an explicit opt-in per deployment, never
  auto-selected, and a failed/unconfigured KMS call must fail closed
  (unsigned, reason attached) — never silently fall back to local, since that
  would silently downgrade the record's security posture.
- Local rotation alone does NOT satisfy the "FIPS-140-validated crypto" chip
  (atombeam-grid readiness `fips-crypto`) — it stays "missing" until a
  validated module is the *deployed default*, not just an available option.

## Qualification must preserve historical custody

Do not repair an unsigned audit prefix by deleting it, switching accounts,
reenrolling devices or silently declaring a replacement stream authoritative.
Separate event-chain, audit-receipt and device-signature qualification; success
in one family cannot approve another.

**Why:** The assessment preparation exposed a temptation to equate newly keyed
records with authenticated historical continuity. That would hide the original
collection gap and confuse installation identity with accountable human action.

**How to apply:** Preserve originals and record the unsigned interval. Any new
epoch or key-history migration needs explicit reviewed boundaries and a suitable
verifier before qualification. Missing support stays BLOCKED rather than being
worked around by changing identity.

## Pin the exported snapshot, not a moving live head

Use the exact retained verification bundle when checking an independently
custodied snapshot digest. Treat a mismatch against a later live database as a
snapshot difference, not automatic proof of tampering.

**Why:** Verification/export requests are themselves auditable, and ordinary
concurrent operations can append receipts after a snapshot was captured.
Matching the old digest to the changing live head would reject legitimate
growth and encourage weakening the completeness gate.

**How to apply:** Keep the bundle and separately protected digest associated.
Distinguish whole-history authentication from an explicitly approved signed
suffix; neither the database's current head nor a checksum stored beside it
establishes independent custody.

For passive monitoring, preserve the protected historical prefix and compare
legitimate append growth against it. Acknowledgement, a baseline switch or an
unavailable comparison cannot resolve an earlier integrity fault.

**Why:** Treating an absent issue code in a failed observation as recovery would
hide an unresolved fault precisely when verification became unavailable.

**How to apply:** Resolve observed faults only after a successful continuity
comparison against the same protected baseline. Keep configured pins separate
from mutable database indexes; private off-database storage alone is not
independent administration.

## Secret configuration diagnostics

Never include parser exception text from private signing-key configuration in
logs or verification responses.

**Why:** JSON parser diagnostics can embed source snippets, turning an invalid
key-ring value into a secret disclosure.

**How to apply:** Emit static failure codes/messages; retain configuration
status and non-secret key IDs separately from the private values.

## Jacob non-CUI authority decision

Use the existing app-held HMAC authority for Jacob's non-CUI governance rollout.
This choice authenticates new records only; it does not authorize CUI, establish
FIPS validation, or replace native Mac/Windows application signing.

**Why:** The operator explicitly selected “Non-CUI HMAC” over a hardware-backed
audit authority.

**How to apply:** Provision keys through the approved secure configuration flow,
preserve all historical unsigned records, and verify fresh records before
claiming authentication. Keep preview, production and installed-desktop
authority scopes explicit; do not distribute a cloud key in desktop/Pi packages.
Any later move to a managed authority requires its own configuration and
qualification rather than a silent fallback or upgrade.

Different environment-specific key labels do not prove independent key material.
Secret-presence checks can include project-shared values, so existence in both
preview and production is not evidence of separately provisioned authorities.

**Why:** Secure project provisioning made an audit secret visible to both
environment checks even though their public signing labels were different.

**How to apply:** Establish production key provenance separately and verify the
actual deployed runtime before claiming isolation or production readiness.
Do not infer published-process configuration from editor secret availability.
