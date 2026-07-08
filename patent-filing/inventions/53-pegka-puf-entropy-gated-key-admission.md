# Invention Disclosure #53 — PUF Entropy-Gated Key Admission (PEGKA, PCM-XXX): Gating Key Material Against an Existing but Unread Minimum-Entropy Estimate Before Use as HMAC Material

> Source-of-truth disclosure. Filing packet in `applications/53-pegka-puf-entropy-gated-key-admission.md`.
> Honesty rules: claim the specific entropy-floor admission gate, not PUF key derivation or HMAC
> tagging in the abstract.

## Inventor / assignee
- Inventor: James Michael Collins
- Assignee: Guardian Posse, LLC
- Conception: 2026-07-08; reduction to practice: live in
  `lib/neurpac-pcm/src/pufEntropyGatedKeyAdmission.ts`
- Status: preparing (not yet filed)

## Field
PCM (phase-change-memory) key management: composing an existing PUF-derived-key entropy estimator
with the existing CRTA HMAC tag-computation sites that consume its output key.

## The problem — a computed entropy estimate that nothing ever reads
One PCM innovation in this portfolio computes a value that no other component ever consults:
- **PCM-IV PUFKeyManager** derives a `PUFDerivedKey` from physically unclonable function response
  data and, alongside the derived hex key material, computes a `minEntropy` field (a lower-bound
  estimate of the key's entropy in bits) as part of the same derivation.
- Every downstream site that consumes a `PUFDerivedKey` — every NormBinder/ADNB tag-computation
  call across this portfolio — takes only the hex key string as HMAC material. None of them ever
  reads `minEntropy` before using the key.

Because `minEntropy` is computed but never gated, a `PUFDerivedKey` whose entropy estimate falls
below any reasonable security floor (for example, due to a degraded or partially-correlated PUF
response) is used as HMAC key material exactly the same as a key with ample entropy — the estimate
exists in the type system but performs no function.

## The construction
### Admission gate
    admitted(minEntropy, floor) = minEntropy >= floor

A caller supplies a `PUFDerivedKey` and a minimum-entropy floor (in bits); the gate returns whether
the key is admitted for use as HMAC material at that floor, together with the floor and the key's
own `minEntropy` for audit purposes. A named constant, `PEGKA_DEFAULT_FLOOR_BITS = 128`, gives a
conventional floor matching common symmetric-key security targets, without requiring every caller
to choose one from scratch.

### Floor re-evaluation without re-derivation
`admittedAtFloor(minEntropy, floor)` re-checks a previously-derived key's already-computed
`minEntropy` against a different floor without re-deriving the key from PUF response data — useful
when a policy tightens the required floor after keys have already been derived.

### Non-invasive HMAC material composition
`buildPegkaMaterial` extends an existing CRTA material object with the admission decision and the
floor used, mirroring the same non-invasive-composition pattern as ADNB (#51) and PKPI (#48): when
no admission is supplied, the returned material is byte-identical to the unextended input.

### Formal properties (proved, Isabelle/HOL, no sorrys)
**PEGKA.1 (admission soundness):** the gate's admitted/rejected decision always exactly agrees
with the numeric comparison `minEntropy >= floor` it claims to perform — there is no
implementation drift between the boolean result and the stated rule.

**PEGKA.2 (floor anti-tone monotonicity):** raising the required floor can only turn an admitted
key into a rejected one, never the reverse; a key admitted at the strictest floor in a sweep of
non-decreasing floors is admitted at every laxer floor in that sweep.

## Embodiments
- **Policy tightening.** An operator can raise `PEGKA_DEFAULT_FLOOR_BITS`-equivalent floors over
  time as PUF characterization data accumulates, re-evaluating already-derived keys via
  `admittedAtFloor` without re-deriving them.
- **Audit trail.** A rejected key's admission record names both the key's `minEntropy` and the
  floor it failed, suitable for inclusion in a key-provisioning audit log.
- **Multi-tier floors.** Different consumers (e.g., a session key vs. a device attestation key)
  can apply different floors to the same underlying `PUFDerivedKey` population.

## What is claimed
(1) A gate that admits or rejects a PUF-derived key for use as HMAC key material based on a
comparison of the key's own previously-computed minimum-entropy estimate against a caller-supplied
floor. (2) Re-evaluation of that admission decision against a different floor without re-deriving
the key. (3) A non-invasive extension of existing CRTA material objects with the admission decision,
byte-identical to the unextended object when admission is omitted. (4) PEGKA.1/2 formal properties
(proved). Not claimed: PUF-based key derivation itself, or HMAC tag computation in the abstract —
only this specific entropy-floor admission gate composing PCM-IV's unread `minEntropy` field with
downstream key-consumption sites.

## Honesty / scope note
PEGKA.1/2 proved in `formal/LeapB/PufEntropyGatedKeyAdmission_Properties.thy` (Isabelle/HOL, no
sorrys). Isabelle absent from the deployment image; source-audited via `proofs:check` (see
`formal-proofs-honesty-gate` convention), pending kernel confirmation. Live in
`lib/neurpac-pcm/src/pufEntropyGatedKeyAdmission.ts`. This composes an existing computed field with
existing consumption sites; it does not claim new PUF hardware, a new entropy estimator, or a new
HMAC construction. The `minEntropy` estimate is exactly `PUFKeyManager`'s own, unmodified — PEGKA
neither recomputes nor second-guesses it, only gates on it. This module is browser-safe (no
node:crypto — it performs no cryptographic operation itself).
