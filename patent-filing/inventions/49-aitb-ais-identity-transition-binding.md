# Invention Disclosure #49 — AIS Identity-Transition Binding (AITB): Cryptographically Binding Vessel Identity Metadata Carried Alongside, Not Inside, a Codeword

> Source-of-truth disclosure. Filing packet in `applications/49-aitb-ais-identity-transition-binding.md`.
> Honesty rules: claim the specific (mmsi, navStatus) binding rule for AIS-carrying streams, not
> maritime tracking or identity binding in the abstract, and not that the current harness parses
> real AIS fields today.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in `lib/verigate-contract/src/aisIdentityTransitionBinding.ts`
- Status: preparing (not yet filed)

## Field
CRTA-family (Invention #01) chain-tag extension for maritime Automatic Identification System
(AIS) frame streams, sibling to Rotor CRTA (#37).

## The problem — identity metadata carried alongside, not inside, the codeword
An AIS frame reports a vessel's identity (MMSI — a 9-digit Maritime Mobile Service Identity) and
navigational status (e.g. "under way," "at anchor," "not under command") alongside its
position/kinematic payload. Standard CRTA binds the encoded `bits` of that payload codeword. If
the codec is invariant to identity metadata carried in an adjacent header field rather than
inside the coded bits — the same class of gap Rotor CRTA (#37) closed for rotation-invariant
codecs and quaternion state — an attacker who substitutes the MMSI or navigational status on a
frame while leaving the coded payload bytes unchanged (attributing one vessel's kinematics to
another) is invisible to standard CRTA: `bits` has not changed, so the HMAC still verifies.

## The construction
### Identity-state binding rule (same pattern as Rotor CRTA)
    tau_n = HMAC(key, {mmsi, navStatus, payloadHash, sequence[, prevTag]})

Explicit binding of `(mmsi, navStatus)` as canonical fields — independent of the payload's own
byte encoding — detects any identity substitution regardless of whether the codec itself is
identity-invariant.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**AITB.1 (identity-state binding):** for fixed `(payloadHash, sequence, prevTag, key)`,
`(mmsi, navStatus) != (mmsi', navStatus')` implies different tags — follows from HMAC
collision-resistance, the same reduction as RotorCRTA.1.

**AITB.2 (gap closure):** standard CRTA does not bind `(mmsi, navStatus)`; AITB does. Under
standard CRTA the identity-substitution attack succeeds against a payload-invariant codec; under
AITB it requires forging `HMAC(key, .)`, computationally infeasible.

**AITB.3 (null-identity sentinel guard):** `mmsi = 0` is not a valid AIS MMSI (real MMSIs are
9-digit, non-zero) and is reserved as a sentinel; a live chain must not use it, so a caller who
forgets to populate `mmsi` cannot silently produce a chain that "verifies" against an unpopulated
identity field.

## Embodiments
- **Navigational-status transitions.** The same tag rule detects a navStatus-only substitution
  (e.g. reporting "moored" for a vessel actually "under way using engine") even when the MMSI is
  unchanged, since AITB.1 covers the pair jointly.
- **Chain composition.** `prevTag` links successive AITB tags exactly as in Rotor CRTA and
  standard CRTA, so an identity substitution is independently visible as a chain break as well as
  a same-tag mismatch.
- **Reserved-sentinel enforcement.** Construction and verification both reject the MMSI-0
  sentinel outright, so a caller integration bug (forgetting to populate a real MMSI) fails loudly
  rather than silently producing a technically-valid but semantically-empty chain.

## What is claimed
(1) A tagging scheme that binds a vessel identity field and a navigational status field —
carried outside the encoded payload bits — into an authentication tag alongside a payload content
hash and sequence number. (2) Use of a reserved sentinel identity value to guard against an
unpopulated identity field being silently accepted into a live chain. (3) AITB.1/2/3 formal
properties (proved). Not claimed: maritime vessel tracking, AIS message parsing, or identity
binding in the abstract — only this specific (mmsi, navStatus) binding rule composing with
CRTA #01's chain-tag construction.

## Honesty / scope note
AITB.1/2/3 proved in `formal/LeapB/AisIdentityTransitionBinding_Properties.thy` (Isabelle/HOL, no
sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check` (see
`formal-proofs-honesty-gate` convention), pending kernel confirmation. Live in
`lib/verigate-contract/src/aisIdentityTransitionBinding.ts`. This is a proposed cryptographic
extension applicable to AIS-carrying streams through the maritime ingest/codec hand-off; the
current `native/maritime-linux-harness` build does not yet parse or emit MMSI/navStatus fields
(its frames are synthetic port-traffic stand-ins), so AITB is not yet wired into that harness.
Security reduces to HMAC-SHA256 pseudorandomness, the same base as CRTA #01 and Rotor CRTA #37.
This module is browser-safe (no node:crypto).
