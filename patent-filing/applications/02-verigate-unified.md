# Non-Provisional Utility Application — GP-NP-02 (Unified VeriGate System)
# DUAL-GATE EDGE ATTESTATION SYSTEM WITH KEYED CODEBOOK ROUND-TRIP AUTHENTICATION, STRUCTURAL AND SEMANTIC VERIFICATION TIERS, SEVERITY-DOMINATED TRUST SCORE, AND CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT

> **Attorney/Agent:** Pro se (inventor). **Docket:** GP-NP-02.
> **USPTO filing route:** Patent Center EFS (https://patentcenter.uspto.gov).
> Structured per 37 CFR 1.51, 1.52, 1.71–1.77. File PART A as the specification;
> PART B drawings as `02-verigate-unified-drawings.pdf`; PART C as PTO/AIA/14;
> oath/declaration (PTO/AIA/01) separately. PARTS D–E are prosecution support — do NOT file them.
>
> **Consolidation note.** This application supersedes the separate filings designated
> GP-NP-02 (edge attestation + VTS), GP-NP-05 (OPM runtime monitor), and GP-NP-06
> (adversarial-verifier duality). It also incorporates the Gate A / Gate B dual-gate
> architecture from the FAM-VG2 implementation. GP-NP-01 (keyed round-trip attestation,
> the CRTA primitive) remains a separate standalone application; the CRTA check is cited
> here as an incorporated sub-feature (Claim 5). Honesty rules per `_TEMPLATE.md`.
> This packet is filing-preparation assistance, not legal advice.

---

## FILING CHECKLIST

- [ ] Utility Patent Application Transmittal (PTO/AIA/15)
- [ ] Application Data Sheet (PTO/AIA/14) — data in PART C below
- [ ] Specification + claims + abstract — this PART A (PDF or DOCX)
- [ ] Drawings — `02-verigate-unified-drawings.pdf` (6 sheets; 37 CFR 1.84 compliant)
- [ ] Inventor's Oath or Declaration — PTO/AIA/01 (title must match PART A exactly)
- [ ] Micro-Entity Certification — PTO/SB/15A
- [ ] Fee payment; receipt saved; STATUS.md updated
- [ ] Abstract ≤ 150 words (verify below)
- [ ] Antecedent basis check passed
- [ ] IDS (PTO/SB/08) prepared; file within 3 months of filing date

---

## PART A — SPECIFICATION

### TITLE OF THE INVENTION

DUAL-GATE EDGE ATTESTATION SYSTEM WITH KEYED CODEBOOK ROUND-TRIP AUTHENTICATION,
STRUCTURAL AND SEMANTIC VERIFICATION TIERS, SEVERITY-DOMINATED TRUST SCORE, AND
CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT

---

### CROSS-REFERENCE TO RELATED APPLICATIONS

This application claims the benefit of U.S. Provisional Application No. 63/XXX,XXX, filed
June 22, 2026, the entire disclosure of which is incorporated herein by reference. This
application is related to the concurrently or previously filed application directed to keyed
round-trip attestation of a codebook-decoded payload binding decoder codebook identity to
consumed codeword bits (Attorney Docket GP-NP-01), the entire disclosure of which is
incorporated herein by reference. The keyed codeword round-trip check described in GP-NP-01
is recited in the dependent claims of this application as one of the structural checks of the
first gate tier.

---

### STATEMENT REGARDING FEDERALLY SPONSORED RESEARCH OR DEVELOPMENT

Not applicable.

---

### BACKGROUND OF THE INVENTION

**Field of the Invention.** The present invention relates to real-time integrity verification
of decoded telemetry payloads at the network edge, and more particularly to a dual-gate
architecture that separates structural integrity verification from semantic coherence
verification, combines heterogeneous evidence into a severity-dominated trust score,
authenticates the codebook identity used at decode time, and emits a content-addressable
attestation receipt whose runtime formal-compliance status is itself digested.

**Problem 1 — Codebook-substitution fault invisible to payload-level checks.** In
codebook-based compaction, an encoder maps an input payload to a compact codeword sequence
against a shared codebook identified by an identifier and version. The codeword bits travel
over a constrained link to a receiver, which decodes them against the codebook it holds.
When a receiver's codebook has drifted from the encoder's version — through a partial firmware
update, a silent rollback, or a deliberate substitution — the same codeword bits decode to a
structurally valid but incorrect payload: one that satisfies schema constraints, value-range
bounds, and non-keyed checksums, yet represents the wrong physical reading. Payload-level
integrity checks, authenticated encryption of the payload, and message authentication codes
over decoded bytes all fail to detect this fault because none bind the specific codebook
identity actually used at decode time to the exact codeword bits consumed.

**Problem 2 — No architecture separates structural from semantic verification.** A
verification pipeline that evaluates both structural properties (schema conformance, field
types, value ranges, codebook identity, self-checksum) and semantic properties (statistical
plausibility over a sliding window, temporal-gap coherence, Merkle-windowed history
integrity) collapses these distinct evidence types into a single pass. A structural fault —
for example, a codebook-version mismatch — is indistinguishable at the verdict layer from a
semantic anomaly — for example, an out-of-distribution value on an otherwise valid decode.
The resulting verdict conflates two orthogonal failure modes, complicating diagnosis and
permitting a structural fault to be masked by a high semantic score or vice versa.

**Problem 3 — Evidence fusion that either masks critical failures or discards continuous
margins.** Averaging the check outcomes lets a single critical structural failure be
numerically diluted by many passing checks, producing a dangerously high aggregate score.
Requiring every check to pass (logical AND) discards the useful continuous pass-comfort
margin that continuous checks attach — collapsing "barely within the bound" and "comfortably
within the bound" to the same verdict and providing no graduated confidence. Neither
architecture records, in a tamper-evident form, whether the running computation stayed within
its own formally stated bounds, nor exposes which failing check is the adversary's optimal
attack target and the system's highest-value repair.

There is accordingly a need for a dual-gate edge verifier that (a) separates a structural
gate from a semantic gate, producing a five-state combined verdict, (b) fuses heterogeneous
evidence via a severity-dominated trust score in which a single critical failure bounds the
result by construction rather than by post-hoc override, (c) authenticates the codebook
identity used at decode time via a keyed codeword round-trip check, (d) asserts a
machine-proved formal property at each individual computation and records the outcome in a
content-addressable receipt, and (e) ranks failing checks by a machine-checked duality
result that identifies the adversary's optimal attack target as the verifier's highest-value
repair.

---

### BRIEF SUMMARY OF THE INVENTION

A dual-gate edge attestation system verifies a decoded telemetry payload in two parallel
gate tiers. A first (structural) gate — Gate A — executes seven per-domain structural checks
over a decoded-payload envelope: a codebook identity check, a schema check, a numeric
value-range check that attaches a continuous margin, a decoded-size drift check, a
self-checksum corruption check, a cross-field consistency check, and a keyed codeword
round-trip check that authenticates the binding between the codebook identity and version
actually used at decode time and the specific codeword bits consumed. A second (semantic)
gate — Gate B — executes six statistical-coherence checks over the same envelope: a
statistical Z-score engine that detects per-field outliers against a rolling window, a
temporal coherence check that detects anomalous inter-arrival gaps, a sliding Merkle window
root that commits the last N frames to a hash chain, a universal data intake normalizer, a
cross-field ratio stability check, and a spike-detection check. Each gate produces its own
binary pass/fail verdict; the system derives a five-state combined verdict from their
cross-product: VERIFIED (both pass), STRUCTURAL-FAULT (Gate A fails, Gate B passes),
SEMANTIC-ANOMALY (Gate A passes, Gate B fails), CONTESTED (Gate A passes but Gate B flags a
statistical inconsistency indicating possible structural forgery), and REJECTED (Gate A
hard-fails regardless of Gate B).

Within each gate, each check result is mapped to a reliability value in a bounded interval
bounded below by a small hard-failure floor: a failed critical check maps to the hard floor,
a failed cautionary check maps to a higher soft floor, a passing continuous check maps in
proportion to its pass-comfort margin, and a passing binary check maps to the identity
reliability one; a non-finite reliability collapses fail-closed to the hard floor. The
reliabilities are combined, weighted by check family, as a weighted geometric mean in the
log domain, producing a bounded trust score. Because the combiner is multiplicative in the
log domain, a single hard-failed check bounds the trust score by construction — no post-hoc
override is needed.

A runtime assertion module evaluates, immediately after each computation, a machine-proved
theorem stating that a single hard failure of weight w bounds the score by the hard floor
raised to the power w divided by total weight. A per-assertion outcome is written into a
formal-assertions field of a per-computation attestation receipt alongside a list of
proved-property identifiers. A per-check sensitivity table is also computed: for each failing
check, a counterfactual lift factor quantifies how much the score would recover if that check
were repaired, backed by machine-checked theorems establishing that the adversary's optimal
attack target, the verifier's highest-value repair, and the maximum-weight failing check
coincide. The receipt body — including the dual-gate verdict, trust score, all check
results, the formal assertions, the sensitivity table, and an input hash — is canonically
serialized and reduced to a SHA-256 content digest, producing a content-addressable,
tamper-evident attestation record.

A deferred core tier receives the receipt and, when the payload is supplied, re-derives the
ground-truth verdict by independently re-running both gate tiers over the payload rather than
trusting the receipt's self-reported checks; when no payload is supplied the core tier fails
closed.

---

### BRIEF DESCRIPTION OF THE SEVERAL VIEWS OF THE DRAWING

**FIG. 1** is a system overview block diagram showing the dual-gate edge attestation system:
a decoded-payload envelope routing simultaneously into Gate A (structural) and Gate B
(semantic), each gate producing a gate-level pass/fail; the five-state combined-verdict
derivation; the reliability mapping and weighted log-domain trust-score combiner; the runtime
assertion module and formal proof store; the per-check sensitivity table module; the
attestation receipt assembled from all fields and reduced to a SHA-256 content digest; and
the deferred core tier that re-derives the verdict independently.

**FIG. 2** is a flowchart of the Gate A structural verification method, showing intake of the
decoded-payload envelope; execution of the seven structural checks in order (codebook,
schema, range, drift, corruption, consistency, and keyed codeword round-trip); reliability
mapping with hard-floor, soft-floor, continuous-margin, and fail-closed-collapse rules; the
weighted log-domain combiner; verdict derivation from worst check severity; and emission of
the Gate A receipt.

**FIG. 3** is a flowchart of the Gate B semantic verification method, showing the rolling
statistical Z-score engine over numeric fields; temporal coherence gap detection; sliding
Merkle window root computation; universal intake normalization for JSON and CSV payloads;
cross-field ratio stability; spike detection; and derivation of the Gate B semantic verdict
with the CONTESTED state for Gate A structural pass combined with Gate B statistical
inconsistency.

**FIG. 4** is a diagram of the keyed codeword round-trip check: an encoder computing a keyed
authentication tag over a canonical serialization of the codebook identifier, codebook
version, codeword bits, and block sequence number; the tag transmitted with the codeword
block over a communication link; the verifier recomputing the tag from its own codebook
identity and the bits it consumed and accepting only when the tags match; and the
codebook-substitution fault model in which a drifted codebook version causes a tag mismatch
and rejection of a structurally valid but incorrect decode.

**FIG. 5** is a graph illustrating the reliability mapping and intrinsic severity gating: the
hard-failure floor, soft-failure floor, continuous-margin reliability line, binary identity
at one, and the fail-closed collapse of a non-finite reliability; and a severity-gating
inset showing that a single hard-failed check of weight wⱼ bounds the trust score at or
below the hard floor raised to the power wⱼ divided by total weight, regardless of all
other passing checks.

**FIG. 6** is a structure diagram of the attestation receipt, showing all receipt fields —
receiptId, contractVersion, inputHash, gateAVerdict, gateBVerdict, combinedVerdict,
checksRun, trustScore, confidence, latencyMicros, issuedAt — the formal-property fields
(provedProperties, formalAssertions, checkSensitivity), and the SHA-256 content digest
appended over the canonical body, with a label that the digest is tamper-evident and
content-addressable but not tamper-proof.

---

### DETAILED DESCRIPTION OF THE PREFERRED EMBODIMENTS

The following describes embodiments in sufficient detail to enable a person of ordinary skill
to make and use the invention and discloses the best mode contemplated. An exemplary
implementation resides in the packages `verigate-contract` (shared wire schemas, canonical
serialization, and keyed codeword tag), `verigate-edge` (Gate A structural checks, the
trust-score combiner, the runtime assertion module, and the sensitivity table), and
`verigate-gate-b` (Gate B semantic checks and the sliding Merkle window), with a core service
(`verigateCore`) implementing the deferred deep-check tier.

---

**I. Definitions and Constants**

The following symbols are used throughout:

- `ε_hard` (`epsHard`): reliability assigned to a failed critical (hard) check; default `1e-4`.
- `ε_soft` (`epsSoft`): reliability assigned to a failed cautionary (soft) check; default
  `0.5`; satisfies `ε_hard ≪ ε_soft`.
- `ρ_floor` (`rhoFloor`): reliability floor for a passing continuous check at zero margin;
  `ρ_floor ∈ (0, 1]`; default `0.85`.
- `m`: continuous pass-comfort margin in `[0, 1]` (1 = comfortably inside the bound, 0 = at
  the boundary).
- `rᵢ`: reliability of check `i`, in `[ε_hard, 1]`.
- `wᵢ`: per-family weight of check `i`; a configured `defaultWeight` (default `1.0`) is used
  for unspecified families.
- `W = Σ wᵢ`: total weight over all checks.
- `T`: bounded trust score in `[ε_hard, 1]`; `confidence = round(100·T)`, an integer in
  `[0, 100]`.

---

**II. Payload Envelope (FIG. 1, FIG. 2)**

A decoded telemetry payload is presented to both gate tiers as an envelope comprising: a
payload identifier; a codebook reference (identifier, version, source node); a schema
identifier; a decode timestamp; decoded fields as a record; optionally a decoded size in
bytes; and optionally a keyed codeword round-trip attestation (key identifier, consumed
codeword bits, monotonic sequence number, encoder keyed tag, and optionally the preceding
block's tag for chain binding).

---

**III. Gate A — Structural Verification (FIG. 2)**

Gate A executes seven structural checks over the envelope and a local configuration, as pure
synchronous functions (no network, no machine-learning model on the hot path). Each returns a
check identifier, a pass/fail outcome, a severity ∈ {`info`, `soft`, `hard`}, an optional
detail string, and an optional continuous margin:

1. *Codebook check* — verifies the codebook identifier exists in the locally provisioned
   registry (unknown identifier ⇒ hard fail) and the version is in the accepted set (wrong
   version ⇒ soft fail); otherwise passes.

2. *Schema check* — verifies the schema identifier is known (unknown ⇒ hard), all required
   fields are present (missing ⇒ hard), and each present field has the declared type (type
   mismatch ⇒ hard); otherwise passes.

3. *Range check* — for each numeric field with declared bounds, fails (at configured
   severity, default hard) when the value is outside the window, NaN, or non-finite; passes
   with a continuous margin `m = 1 − |value − center| / half_width` clamped to `[0, 1]`.

4. *Drift check* — when the schema declares a decoded-size window and a size is supplied,
   fails soft when outside the window; passes with a margin by the same center/half-width
   formula.

5. *Corruption check* — when the payload carries a self-checksum field, recomputes a SHA-256
   over the canonicalized decoded fields with the checksum field omitted and fails hard on
   mismatch; an absent checksum is informational.

6. *Consistency check* — evaluates declarative cross-field rules; a rule fires (at the
   rule's configured severity) when its antecedent holds but its consequent does not —
   catching impossible field combinations that the per-field range check accepts individually.

7. *Keyed codeword round-trip check (CRTA)* — recomputes a keyed message authentication code
   over a canonical serialization of the codebook identifier, codebook version, consumed
   codeword bits, and block sequence number, using a shared secret provisioned out of band,
   and compares to the encoder's received tag. An absent attestation is informational; an
   unknown key identifier is a soft caveat; a tag mismatch is a hard failure indicating a
   drifted, substituted, or tampered codebook that may nonetheless decode to a structurally
   valid payload. When the envelope includes a preceding-block tag, the recomputed tag is
   chain-bound (computed over the five-field tuple including the preceding tag) and reported
   as a chain check distinct from the base round-trip check.

The keyed construction of Check 7 is the subject matter of the related application
(GP-NP-01) and is incorporated here as the check that authenticates the encoder-side
codebook identity under a shared secret.

---

**IV. Gate B — Semantic Verification (FIG. 3)**

Gate B executes six statistical-coherence checks over the same decoded-payload envelope,
maintaining per-field rolling state across successive frames:

1. *Statistical Z-score engine* — for each numeric field, maintains a rolling 8-frame mean
   and standard deviation; computes a Z-score and issues WARN at `Z_SOFT = 2.5` and hard
   FAIL at `Z_HARD = 6.0`; returns INCONCLUSIVE when fewer than 3 frames of history are
   available.

2. *Temporal coherence check* — auto-detects a timestamp field by key-name scan; computes
   rolling 8-gap mean and standard deviation; issues WARN at a 3σ gap deviation; detects
   uniform intervals (standard deviation ≈ 0) and passes without a Z-score.

3. *Sliding Merkle window root* — maintains a sliding 5-frame window; for each new frame,
   computes the SHA-256 Merkle root of the window and records it as Gate B Layer 3 in the
   receipt; a partial window (fewer than 5 frames) is treated as a partial-window Merkle
   using the available frames.

4. *Universal data intake normalizer* — accepts JSON array intake with sorted-key SHA-256
   normalization and CSV intake with per-cell auto-type detection (numeric vs. string),
   producing a canonical internal representation for the other Gate B checks.

5. *Cross-field ratio stability check* — computes rolling ratios between pairs of declared
   numeric fields and flags a hard fail when a ratio deviates more than 60% from its rolling
   mean.

6. *Spike detection check* — flags a hard fail when a numeric field value exceeds 10 times
   its rolling mean, indicating a sensor fault, injection, or overflow.

---

**V. Five-State Combined Verdict**

After both gate tiers complete, the system derives a five-state combined verdict from their
cross-product:

| Gate A | Gate B | Combined Verdict |
|--------|--------|-----------------|
| PASS   | PASS   | VERIFIED         |
| FAIL (hard) | any | REJECTED        |
| FAIL (soft) | PASS | STRUCTURAL-FAULT |
| PASS   | FAIL   | SEMANTIC-ANOMALY |
| PASS (structural) | FAIL (statistical inconsistency inconsistent with a structural pass) | CONTESTED |

The CONTESTED state is the novel diagnostic: Gate A finds no structural evidence of
manipulation, yet Gate B's statistical coherence checks flag a pattern that is inconsistent
with an unmodified payload, suggesting a structural forgery that happened to satisfy all
structural predicates. This five-state verdict separates fault modes that a single-gate
architecture conflates.

---

**VI. Reliability Mapping and Weighted Combiner (FIG. 5)**

Within each gate, each check result is mapped to a reliability rᵢ:
- failed hard check → `ε_hard`;
- failed soft check → `ε_soft`;
- passing check with continuous margin m → `ρ_floor + (1 − ρ_floor)·m`;
- passing binary check with no margin → `1`;
- non-finite reliability → clamped fail-closed to `ε_hard`.

The reliabilities are combined as a weighted geometric mean in the log domain:

```
T = exp( Σ wᵢ · ln rᵢ  /  Σ wᵢ )      ∈ [ε_hard, 1]
confidence = round(100 · T)
```

Because `ln rᵢ ≤ 0` for every `rᵢ ≤ 1`, a single hard-failed check j bounds the whole score
by construction:

```
T ≤ ε_hard ^ ( wⱼ / Σ wᵢ )
```

A single hard failure therefore dominates the score without any post-hoc override.

*The weighted geometric mean / log-evidence combiner is a classical form and is expressly
NOT claimed as new. The claimed matter is the specific dual-gate architecture, the particular
per-domain check suite, the five-state verdict, the fail-closed reliability collapse, the
keyed codeword round-trip check as one fused structural input, and the formal-property fields
of the content-addressable receipt.*

**Default weights (best mode):** codebook = 2.5, schema = 2.5, range = 2.5, corruption = 2.5,
codeword = 2.5, drift = 0.8, consistency = 1.5; Gate B Z-score = 2.0, temporal = 1.5,
merkle = 2.0, ratio = 1.5, spike = 2.0; defaultWeight = 1.0; `ρ_floor = 0.85`,
`ε_hard = 1e-4`, `ε_soft = 0.5`.

---

**VII. Keyed Codeword Round-Trip Check — Tag Computation (FIG. 4)**

For Gate A Check 7, the encoder computes a keyed authentication tag for each codeword block:

```
tag = MAC(key, Canonical({ codebookId, codebookVersion, bits, sequence }))        (1)
```

where `MAC` is HMAC-SHA256 (RFC 2104 / FIPS 198-1) in the best mode; `Canonical(·)` is
canonical JSON with sorted keys and no insignificant whitespace; `bits` is a hex or base-64
representation of the codeword bit sequence; `sequence` is a per-stream monotonically
increasing non-negative integer; and `key` is a per-link 256-bit shared secret provisioned
out of band. The verifier recomputes:

```
tag_v = MAC(key, Canonical({ codebookId_v, codebookVersion_v, bits_consumed, sequence }))  (2)
```

using the codebook identity it actually applied and the bits it consumed, and accepts only
when `tag == tag_v` (constant-time comparison). A drifted codebook version causes
`codebookVersion_v ≠ codebookVersion`, so `tag_v ≠ tag` and the block is rejected before
the structurally valid but incorrect decoded value is used. In the chained-tag embodiment,
the five-field tuple `{ codebookId, codebookVersion, bits, sequence, prevTag }` is used,
binding consecutive blocks so insertion, deletion, or replay is detectable.

---

**VIII. Runtime Formal-Property Assertion (OPM)**

Immediately after the combiner returns integer confidence `C`, a runtime assertion module
(OPM) evaluates, for each hard-failed check `j ∈ H` (where `H` is the set of checks with
`severity == "hard"` and `passed == false`):

```
B_j = round( 100 · ε_hard ^ ( wⱼ / Σ wᵢ ) )
assert:  C ≤ B_j + 1
```

The `+1` is a conservative, symmetric IEEE-754 double-precision rounding tolerance: both
`C = round(100·T)` and `B_j = round(100·B_real)` are independently rounded; a one-unit
allowance absorbs the worst-case opposite-direction rounding without admitting a false alarm
on a correct implementation. A genuine divergence produces a gap `C − B_j > 1`,
unattributable to rounding, and is classified as a security event distinct from an ordinary
business-logic verification failure.

Each assertion result carries: the theorem identifier (`"VTS_Properties.vts_severity_gate"`),
a formal-spec version, the triggering check identifier, the integer proved bound `B_j`,
the observed confidence `C`, a boolean outcome, and a detail string. The theorem is proved
in Isabelle/HOL (`formal/VeriGate/VTS_Properties.thy`), sorry-free, under the explicit
hypotheses that all weights are positive and all reliabilities lie in `[ε_hard, 1]`.

---

**IX. Per-Check Sensitivity Table and Adversarial-Verifier Duality**

A sensitivity table is computed in the same pass as the combiner for all checks:

*Failing check — counterfactual lift:*
```
ε = (severity == "soft") ? ε_soft : ε_hard
liftFactor = ε ^ ( − wⱼ / W )
recoveredConfidence ≈ min( 100, round( confidence × liftFactor ) )
```

*Passing check — confidence gradient:*
```
∂confidence/∂m ≈ 100 · T · (wᵢ/W) · (1 − ρ_floor) / rᵢ
```

Three machine-checked theorems (`vts_lift_factor`, `vts_adversarial_optimal`,
`vts_dual_symmetry`) establish that (i) the lift factor is the exact multiplicative gain from
repairing a failing check, (ii) an adversary able to fail exactly one check minimizes the
trust score by failing the maximum-weight check, and (iii) the lift from repairing the
maximum-weight failing check exceeds the lift from repairing any lower-weight failing check.
Consequently the adversary's optimal attack target, the verifier's highest-value repair, and
the maximum-weight failing check all coincide. The table is sorted failing-first by
descending lift factor and is embedded in the receipt as a digest-covered field.

---

**X. Attestation Receipt (FIG. 6)**

The edge verifier assembles an unsigned receipt body comprising: a receipt identifier; a
contract version; an input hash (SHA-256 over the canonicalized payload envelope); the
Gate A verdict; the Gate B verdict; the combined five-state verdict; the array of per-check
results from both gates; the trust score; the integer confidence; the measured hot-path
latency in microseconds with a configured budget and a within-budget flag; an issuance
timestamp; and formal-property fields — (i) a list of proved-property identifiers applying
unconditionally to every trust-score computation, (ii) the array of runtime assertion results
(OPM), and (iii) the per-check sensitivity table. A SHA-256 content digest is computed over
a canonical serialization of this body and appended, yielding a content-addressable
attestation receipt.

The receipt digest is a non-keyed SHA-256 and is tamper-EVIDENT and content-addressable but
NOT tamper-PROOF: it detects accidental corruption and is reproducible, but is forgeable by
any party that can rewrite the body and recompute the digest. The core tier's integrity
guarantee therefore comes from re-deriving the verdict from the payload, not from trusting
the digest.

---

**XI. Deferred Core Tier**

The core tier operates off the hot path on sampled, flagged, or rejected payloads. When the
payload is supplied, the core independently re-runs both gate tiers over the payload, deriving
the ground-truth combined verdict without relying on the uplinked receipt's self-reported
checks. When no payload is supplied, the core fails closed to REJECTED. A forged receipt —
one flipped to VERIFIED with faked checks — is caught by the independent re-derivation.

---

**XII. Worked Example (Best Mode)**

A decoded AMI telemetry envelope passes Gate A's schema and range checks (margins 0.9 and
0.7) but fails the keyed codeword round-trip check (hard) because a drifted codebook version
produced a structurally valid but wrong decode. Gate B, operating on the same envelope,
also detects a statistical Z-score anomaly in the primary numeric field (Z = 3.1, above
`Z_SOFT = 2.5`), returning Gate B = FAIL. The combined verdict is REJECTED (Gate A hard
fail). The OPM monitor asserts the proved severity-gating bound for the codeword check and
records the passing assertion in the receipt. The sensitivity table ranks the codeword check
as the highest-priority repair target, consistent with `vts_adversarial_optimal`. A
SHA-256 digest is computed over the complete receipt body and appended; the receipt
identifies the structural failure, the semantic anomaly, the formal assertion, and the
priority table in one tamper-evident record.

---

**XIII. Scope and Limitations (Honest Disclosure)**

The weighted geometric mean / log-evidence combiner is classical and is NOT claimed. The
per-check margins are designed heuristics calibrated on synthetic data; the reliability
floors and weights are configured constants, not learned. The receipt digest is non-keyed
SHA-256 — tamper-evident, content-addressable, and forgeable; per-node public-key signing for
authenticity is future work. The keyed CRTA check requires encoder cooperation and a
shared secret; in a prototype the codeword bits may be synthetic and a demonstration key
may be co-located with encoder and verifier. The machine-checked properties hold only under
their stated hypotheses (positive weights, reliabilities in `[ε_hard, 1]`, `0 < ε_hard ≤ 1`);
they establish mathematical bounds on the real-valued combiner, not floating-point guarantees
beyond the +1 tolerance. The fast-path budget is a measured target on the running host, not
a hard-real-time fielded guarantee. The CONTESTED state is a diagnostic signal, not a proof
of forgery. The core tier's re-derivation agents are deterministic heuristics, not
machine-learning-grounded.

---

### CLAIMS

What is claimed is:

1. A method for attesting a decoded telemetry payload at a dual-gate edge verifier, the
   method comprising:
   executing, over a decoded-payload envelope comprising a codebook reference, decoded
   fields, and a schema identifier, a first gate comprising a plurality of structural checks
   including a codebook identity check, a schema check, a numeric value-range check
   attaching a continuous margin, a self-checksum corruption check, a decoded-size drift
   check, and a cross-field consistency check, each structural check producing an outcome,
   a severity, and, for a continuous check, a continuous margin;
   executing, over the same decoded-payload envelope, a second gate comprising a plurality
   of semantic coherence checks including a rolling statistical Z-score check that detects
   per-field outliers against a rolling window, a temporal coherence check that detects
   anomalous inter-arrival gaps, and a sliding Merkle window root check that commits a
   sliding window of recent frames to a hash chain;
   deriving a five-state combined verdict from a cross-product of a first-gate verdict and a
   second-gate verdict, wherein at least one state is a CONTESTED state indicating a
   structural-gate pass combined with a semantic inconsistency;
   mapping each structural check to a reliability value within a bounded interval having a
   lower hard floor, wherein a failed critical check maps to the lower hard floor, a failed
   cautionary check maps to an intermediate floor, a passing continuous check maps between a
   reliability floor and one in proportion to the continuous margin, a passing binary check
   maps to one, and a non-finite reliability collapses to the lower hard floor;
   combining the reliability values, weighted by check family, into a bounded trust score
   such that a single failed critical check bounds the trust score by construction;
   deriving a first-gate verdict from a worst structural-check severity; and
   emitting an attestation receipt comprising the five-state combined verdict, the trust
   score, the structural check outcomes, the semantic check outcomes, a content hash of the
   decoded-payload envelope, a formal-property field, and a content digest computed over a
   canonical serialization of a body of the attestation receipt.

2. The method of claim 1, wherein the combining computes the bounded trust score as the
   exponential of a weighted sum of natural logarithms of the reliability values divided by
   a total weight, and computes an integer confidence as a rounding of one hundred times the
   bounded trust score.

3. The method of claim 2, further comprising: after the combining, and for each structural
   check that failed at the critical severity and has a positive weight, computing an integer
   bound equal to a rounding of one hundred times the lower hard floor raised to a power
   equal to the weight of that failed check divided by the total weight; asserting that the
   integer confidence does not exceed the integer bound plus a single-unit rounding tolerance;
   recording, for each such failed check, a structured assertion result comprising an
   identifier of a machine-checked theorem, the integer bound, the integer confidence, and a
   boolean outcome, into the formal-property field of the attestation receipt; and classifying
   an assertion in which the integer confidence exceeds the integer bound plus the tolerance
   as a security event distinct from an ordinary verification failure.

4. The method of claim 1, further comprising computing, for each failed structural check, a
   counterfactual lift factor equal to a per-check epsilon reliability floor raised to a
   negative of a weight share of that failed check, and an estimated recovered confidence;
   computing, for each passing structural check, a gradient quantity expressing a change in
   the integer confidence per unit change of that check's continuous margin; assembling a
   per-check sensitivity table from the lift factors and gradient quantities, the table ranking
   failing checks in descending order of lift factor such that a maximum-weight failing check,
   which under machine-checked theorems is both an adversary's optimal attack target and a
   highest-value repair, appears first; and including the per-check sensitivity table in the
   attestation receipt covered by the content digest.

5. The method of claim 1, wherein the plurality of structural checks further includes a keyed
   codeword round-trip check that recomputes a keyed message authentication code over a
   canonical serialization of a codebook identifier, a codebook version, consumed codeword
   bits, and a block sequence number using a shared secret, and compares the recomputed tag
   to a received tag, wherein a tag mismatch is a critical failure detecting a drifted or
   substituted codebook that produces a structurally valid but incorrect decoded payload, and
   wherein the keyed codeword round-trip check is one weighted input among the plurality of
   structural checks combined into the trust score.

6. The method of claim 5, wherein the keyed codeword round-trip check, when a preceding-block
   tag is present in the decoded-payload envelope, recomputes the keyed message authentication
   code over a five-field tuple further comprising the preceding-block tag, forming a chain
   check that detects insertion, deletion, or replay of codeword blocks.

7. The method of claim 1, wherein the five-state combined verdict further distinguishes a
   STRUCTURAL-FAULT state when the first gate fails at a non-critical severity while the
   second gate passes, a SEMANTIC-ANOMALY state when the first gate passes while the second
   gate fails, and a REJECTED state when the first gate hard-fails regardless of the second
   gate, in addition to a VERIFIED state when both gates pass and the CONTESTED state.

8. The method of claim 1, wherein the CONTESTED state is derived when the first gate's
   structural checks each return a pass but the second gate's statistical coherence checks
   detect a pattern inconsistent with the structural pass, indicating a possible structural
   forgery that satisfies structural predicates.

9. The method of claim 1, wherein the sliding Merkle window root check maintains a sliding
   window of a fixed number of frames, computes a SHA-256 Merkle root of the window at each
   new frame using a partial-window Merkle during a window build phase, and includes the
   Merkle root as a layer of the second-gate receipt.

10. The method of claim 1, wherein the rolling statistical Z-score check maintains, for each
    numeric field, a rolling mean and standard deviation over a fixed number of past frames;
    issues a cautionary failure when a Z-score of a current field value exceeds a soft
    threshold; issues a critical failure when the Z-score exceeds a hard threshold; and
    returns an inconclusive result when fewer than a minimum number of frames of history are
    available.

11. The method of claim 1, wherein the temporal coherence check auto-detects a timestamp
    field by scanning the decoded field keys against a set of candidate names; computes a
    rolling mean and standard deviation of inter-frame time gaps; issues a cautionary failure
    when a current gap's Z-score exceeds a threshold; and returns a pass without a Z-score
    when the standard deviation is approximately zero indicating uniform intervals.

12. The method of claim 1, wherein the content digest is a non-keyed SHA-256 hash over the
    canonical serialization of the body of the attestation receipt, the digest being
    tamper-evident and content-addressable but not authentication.

13. The method of claim 1, further comprising, in a deferred core tier operating off a hot
    path of the dual-gate edge verifier: receiving the attestation receipt and, when the
    decoded-payload envelope is supplied, independently re-executing both the structural
    checks and the semantic coherence checks over the decoded-payload envelope to derive a
    ground-truth combined verdict without relying on the check outcomes reported in the
    attestation receipt; and failing closed to a rejected verdict when no decoded-payload
    envelope is supplied.

14. The method of claim 1, wherein the formal-property field comprises a list of
    machine-checked proved-property identifiers applying unconditionally to every trust-score
    computation, the list being included within the body over which the content digest is
    computed.

15. The method of claim 1, wherein the decoded-payload envelope further comprises a schema
    identifier naming a protocol structure for the decoded fields, and wherein the schema
    check verifies that the schema identifier is known, all required fields are present, and
    each present field has a declared type, each violation at a critical severity.

16. The method of claim 1, wherein a non-positive or non-finite per-family weight is replaced
    by a unit weight prior to the combining, such that the trust score is always well-defined.

17. The method of claim 1, wherein the cross-field consistency check evaluates a declarative
    rule that fires at a configured severity when an antecedent predicate over a first decoded
    field holds while a consequent predicate over a second decoded field does not, the failing
    combination being one that the value-range check accepts for each field individually.

18. The method of claim 1, wherein the attestation receipt further comprises a measured
    hot-path latency in microseconds, a configured latency budget, and a within-budget flag
    indicating whether the measured latency is within the budget.

19. A system for attesting a decoded telemetry payload, the system comprising one or more
    processors and memory storing instructions that, when executed, cause the system to
    perform the method of claim 1.

20. The system of claim 19, wherein the instructions further cause the system to assert, for
    each structural check failed at the critical severity, that an integer confidence derived
    from the trust score does not exceed a machine-proved severity-gating bound, and to record
    a result of the assertion in the formal-property field of the attestation receipt.

21. The system of claim 19, further comprising a deferred core tier that re-derives the
    five-state combined verdict by independently re-executing both gate tiers over the
    decoded-payload envelope and that does not rely on the check outcomes reported in the
    attestation receipt for the re-derived verdict.

22. A non-transitory computer-readable medium storing instructions that, when executed by one
    or more processors, cause the one or more processors to perform the method of claim 1.

23. The non-transitory computer-readable medium of claim 22, wherein the instructions further
    cause the one or more processors to compute the bounded trust score as the exponential of
    a weighted sum of natural logarithms of reliability values divided by a total weight, to
    derive an integer confidence therefrom, to assert that the integer confidence does not
    exceed a machine-proved severity-gating bound for each structural check failed at the
    critical severity plus a single-unit rounding tolerance, and to record each assertion
    outcome in the formal-property field of the attestation receipt.

---

### ABSTRACT OF THE DISCLOSURE

A dual-gate edge attestation system verifies a decoded telemetry payload. A structural gate
executes seven checks — codebook identity, schema, numeric range, size drift, corruption,
cross-field consistency, and a keyed codeword round-trip check that authenticates the
codebook identity used at decode time. A semantic gate executes six statistical-coherence
checks — rolling Z-score, temporal coherence, sliding Merkle window, universal intake,
ratio stability, and spike detection. A five-state combined verdict is derived from their
cross-product, including a CONTESTED state for a structural pass combined with a semantic
inconsistency indicating possible forgery. Reliability values are combined as a weighted
geometric mean so a single hard failure bounds the trust score by construction. A runtime
monitor asserts a machine-proved severity-gating theorem after each computation; a
sensitivity table ranks failing checks by a machine-checked duality result. The trust score,
dual-gate verdicts, check results, formal assertions, and sensitivity table are assembled into
a content-addressable attestation receipt reduced to a SHA-256 content digest.

*(Abstract: 149 words)*

---

## PART B — DRAWINGS (6 sheets; file as `02-verigate-unified-drawings.pdf`)

- **FIG. 1** System overview: decoded-payload envelope → [Gate A structural checks | Gate B
  semantic checks] → five-state combined verdict → reliability mapping → weighted log-domain
  combiner → runtime assertion module (formal proof store) + sensitivity table module →
  attestation receipt (dual-gate verdicts + trust score + formal-property fields + SHA-256
  content digest) → deferred core tier.
- **FIG. 2** Flowchart of the Gate A structural verification: intake envelope → seven checks
  in order (codebook, schema, range, drift, corruption, consistency, CRTA) → reliability
  mapping → combine → derive Gate A verdict.
- **FIG. 3** Flowchart of Gate B semantic verification: intake envelope → rolling Z-score
  engine → temporal coherence → sliding Merkle window root → universal intake normalizer →
  ratio stability → spike detection → derive Gate B verdict with CONTESTED state.
- **FIG. 4** Keyed codeword round-trip check (CRTA): encoder (codebook v7, codeword B, tag =
  HMAC(key, {id,v7,B,n})) → communication link → verifier (drifted codebook v6,
  recomputed tag ≠ received tag → REJECT); codebook-substitution fault model.
- **FIG. 5** Reliability mapping chart and severity-gating inset: hard floor `ε_hard`, soft
  floor `ε_soft`, continuous-margin line `ρ_floor + (1−ρ_floor)·m`, binary identity at 1,
  fail-closed collapse; inset: T bounded at `ε_hard^(wⱼ/Σw)` under one hard fail.
- **FIG. 6** Attestation receipt structure: receiptId, contractVersion, inputHash,
  gateAVerdict, gateBVerdict, combinedVerdict, checksRun, trustScore, confidence,
  latencyMicros, issuedAt, formal-property fields (provedProperties, formalAssertions,
  checkSensitivity) → SHA-256 content digest (tamper-evident, non-keyed, not authentication).

Total drawing sheets: **6**. Suggested figure for publication: **FIG. 1**.

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA

- **Title:** DUAL-GATE EDGE ATTESTATION SYSTEM WITH KEYED CODEBOOK ROUND-TRIP AUTHENTICATION,
  STRUCTURAL AND SEMANTIC VERIFICATION TIERS, SEVERITY-DOMINATED TRUST SCORE, AND
  CONTENT-ADDRESSABLE FORMAL-PROPERTY RECEIPT
- **Inventor:** James Michael Collins — 3509 E 4th St, Russellville, AR 72802, USA
- **Applicant:** inventor (or Guardian Posse, LLC if assignment executed)
- **Attorney docket no.:** GP-NP-02
- **Domestic benefit:** Provisional 63/XXX,XXX filed 2026-06-22; related to GP-NP-01
  (keyed codeword round-trip attestation)
- **Drawing sheets:** 6 · **Suggested figure for publication:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — DO NOT file)*

**§101 eligibility — LOW-to-MODERATE risk.** The independent claims recite a concrete
dual-gate verification machine: specific structural and semantic check suites, the five-state
cross-product verdict with a CONTESTED state, a specific reliability/severity/margin mapping
with fail-closed collapse, intrinsic severity gating from the multiplicative log-domain
combiner, the keyed codeword round-trip check fused into the structural gate, a runtime
formal-property assertion embedded in a content-addressable receipt with a SHA-256 content
digest, and an independent re-deriving core tier. The mathematical combiner is acknowledged
as classical and is NOT claimed; the eligible invention is this specific applied combination
and its concrete technical effects: separation of structural from semantic fault modes in a
single verifier output, critical-failure dominance by construction without a post-hoc
override, cryptographic authentication of the codebook identity used at decode time as one
fused evidence input, an attested runtime record that the live computation stayed within its
formally proved bounds, and detection of a forged receipt by independent re-derivation.

**Why non-obvious (KSR-proof).** Prior evidence-fusion art combines known check types but
(a) does not separate structural integrity from semantic coherence into independent gate tiers
producing a five-state combined verdict with a CONTESTED state for possible forgery, (b) does
not fold a keyed codebook-identity authentication check into the fused evidence in the same
log-domain combiner, (c) does not obtain critical-failure dominance from the multiplicative
form by construction (eliminating the override-divergence risk), (d) does not assert a
machine-proved severity-gating theorem at each individual computation and record the outcome
in a digested receipt, and (e) does not embed a machine-checked duality result that makes one
weight configuration simultaneously the threat model and the repair-priority specification.
Each of (a)–(e) is a specific non-predictable element the separate prior art leaves open.
Remote-attestation art signs platform measurements but does not produce a five-state
cross-gate verdict, a severity-dominated trust score, or an attested formal-compliance field.

**Consolidation overlap caution.** Claims 3 and 4 cover OPM and adversarial duality
(originally GP-NP-05 and GP-NP-06). If the USPTO objects to double-patenting or the
applicant wishes to retain GP-NP-05 / GP-NP-06 as standalone applications, Claims 3 and 4
can be omitted from this application and prosecuted separately. Confirm strategy with counsel.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with ppubs.uspto.gov search)

- Krawczyk, Bellare, Canetti — IETF RFC 2104 (HMAC), Feb 1997.
- NIST FIPS 198-1 (HMAC), July 2008.
- NIST FIPS 180-4 (SHA-256), Aug 2015.
- Literature on weighted geometric mean / log-opinion-pool evidence fusion (search and add).
- Literature on Dempster–Shafer and Bayesian sensor fusion (search and add).
- Literature on statistical process control / Z-score anomaly detection (search and add).
- Literature on Merkle trees and content-addressed data structures (search and add).
- Remote-attestation specifications: TPM 2.0, DICE/RIOT, IEEE 802.1AR (search and add).
- Applicant's related application GP-NP-01 (keyed round-trip attestation).
- Applicant's own public disclosures at the AtomBeam VeriGate page and Guardian Posse
  monorepo (first publicly disclosed 2026-06-20; 35 U.S.C. §102(b)(1)(A) grace period
  applies; capture dated PDF/screenshot on filing day and list in IDS).
