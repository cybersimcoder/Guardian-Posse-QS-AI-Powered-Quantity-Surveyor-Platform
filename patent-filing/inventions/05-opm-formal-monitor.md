# Invention Disclosure #05
## Outvoting-Prevention Monitor (OPM): Runtime Assertion of Machine-Checked Formal Properties in Deterministic Telemetry Verification

**Status:** disclosure-ready  
**Inventors:** James Michael Collins  
**Conception date:** 2026-06-20  
**Assignee:** Guardian Posse, LLC  
**Public disclosure log:** 2026-06-20 — method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. One-year bar date under 35 U.S.C. § 102(b)(1)(B) begins 2026-06-20. Confirm with counsel before any subsequent publication.

---

## 1. Problem Statement

Deterministic evidence-combination algorithms used in real-time telemetry verification (such as the VeriGate Trust Score combiner) can be formally specified and machine-checked in theorem provers (here, Isabelle/HOL). However, the formal proof and the runtime implementation are traditionally two separate artifacts: the proof sits in a `.thy` file, the implementation in TypeScript or C. There is no mechanism that:

1. Carries the formal guarantee into the runtime data stream; and
2. Detects, at production time, when the runtime computation has diverged from its formal specification.

If numerical divergence, a poisoned input, or a subtle implementation bug causes the runtime to produce a result that violates a machine-proved invariant, the current art has no way to detect or record this at the computation site.

---

## 2. The Novel Method

### 2.1 Background: the outvoting-prevention theorem

The VeriGate Trust Score (VTS) combiner computes the weighted geometric mean of per-check reliabilities:

    T = exp( Σ w_i · ln(r_i) / Σ w_i )   ∈ [ε_hard, 1]

The **P3 severity-gating theorem** (proved in `formal/VeriGate/VTS_Properties.thy`, theorem `vts_severity_gate`) states:

> For any hard-failed check j (r_j = ε_hard) and any other checks with
> r_i ∈ [ε_hard, 1]:
>
>     T ≤ ε_hard ^ (w_j / Σ w_i)
>
> A single hard failure bounds T regardless of how many other checks pass
> at maximum confidence. No outvoting is possible.

This property is **machine-checked in Isabelle/HOL with no `sorry`** — it is a theorem, not an assertion.

### 2.2 The novel construction: runtime assertion of a machine-proved theorem

The OPM is a module (`lib/verigate-edge/src/opm.ts`) that runs immediately after every VTS computation and:

1. Identifies every hard-failed check j in the check list.
2. Computes the formally proved bound: `B_j = round(100 · ε_hard ^ (w_j / Σ w_i))`.
3. **Asserts** that the integer confidence C satisfies `C ≤ B_j + 1` (the +1 is a conservative tolerance for IEEE-754 double rounding on both sides).
4. Returns a structured `FormalAssertionResult` for each hard-failed check.

**If any assertion fails:**
- The gap `C - B_j > 1` means the runtime produced a confidence strictly greater than the machine-proved upper bound.
- This is **not a business-logic error** (where confidence is merely higher than expected). It is a *divergence from a machine-checked proof* — a security event indicating numerical instability, a tampered computation pipeline, or an implementation that no longer matches the formally verified specification.

### 2.3 Cryptographic receipt integration

The assertion results are included in the `formalAssertions` field of every `AttestationReceipt`, alongside `provedProperties` (the list of Isabelle theorem IDs that apply unconditionally). The receipt is then SHA-256-digested (`digest` field), so the formal compliance status is part of the cryptographically attested, content-addressable record.

This creates a **proof-annotated attestation receipt**: a receipt that carries not just the verdict but machine-readable provenance of which formal guarantees backed the computation and whether runtime assertions of those guarantees passed.

### 2.4 Propagation via the compliance manifest

`formal/compliance-manifest.json` maps DARPA metric IDs → Isabelle theorem IDs → runtime check families → receipt field names, creating a machine-readable bridge between the formal specification and the runtime intelligence layer. Any tool consuming a receipt can resolve `provedProperties[i]` back to the specific `.thy` file, theorem name, and proof status (sorry-free or not).

---

## 3. Exact Source Files

| File | Role |
|---|---|
| `lib/verigate-edge/src/opm.ts` | OPM implementation — `runOpm()` + `standardProvedProperties()` |
| `lib/verigate-edge/src/verifier.ts` | Integration — calls `runOpm()` after `computeVts()`, wires results into receipt |
| `lib/verigate-contract/src/schemas.ts` | `FormalAssertionResult` type, `provedProperties` + `formalAssertions` on receipt |
| `formal/VeriGate/VTS_Properties.thy` | The Isabelle/HOL proof of `vts_severity_gate` that the OPM asserts |
| `formal/compliance-manifest.json` | Machine-readable propagation manifest |

---

## 4. What Is and Is NOT Claimed as Novel

### Claimed as novel:
1. **The specific method** of asserting a machine-checked theorem at each runtime evidence-combination computation in a real-time telemetry verification system.
2. **The receipt integration**: including the formal assertion result in a cryptographically digested attestation receipt, making formal compliance an attested, auditable, replayable claim.
3. **The propagation architecture**: the compliance manifest that maps formal theorem IDs to runtime check families and receipt field names, enabling downstream consumers of receipts to trace provenance back to machine-checked proofs.
4. **The security-event semantics**: treating an OPM assertion failure (runtime diverges from proved bound) as a distinct security event category, separately recordable and auditable, rather than an ordinary business-logic failure.

### NOT claimed as novel:
- The VTS formula itself (classical weighted geometric mean / log-evidence combiner; documented in code as "we do NOT claim to have invented it").
- The P3 severity-gating property (follows from the convexity of log; the contribution is the machine-checked proof and its runtime assertion, not the underlying math).
- Isabelle/HOL or CryptHOL as tools.
- General runtime assertion frameworks (e.g., Design by Contract, Frama-C E-ACSL annotations). The novelty is the specific combination: machine-proved theorem + real-time telemetry hot path + cryptographic receipt integration.

---

## 5. Candidate Claims (for attorney to refine)

**Claim 1 (method):** A method for detecting computational divergence from a formally verified specification in a real-time evidence-combination system, comprising: (a) providing a machine-checked formal proof of a bound property on an evidence combiner; (b) after each execution of the evidence combiner, computing the formally proved bound for each failed high-severity input; (c) asserting that the combiner's output does not exceed the proved bound; and (d) recording the assertion result in a cryptographically attested output record associated with the computation.

**Claim 2 (system):** A system for real-time telemetry verification comprising: an evidence combiner that applies a weighted geometric mean to per-check reliability scores to produce a trust score; a formal specification module that stores a machine-checked proof of an upper bound on the trust score conditioned on high-severity failures; a runtime assertion module that evaluates the formally proved bound after each trust-score computation and detects divergence; and an attestation receipt generator that includes the assertion result in a cryptographically digested receipt.

**Claim 3 (propagation):** The method of Claim 1, further comprising a machine-readable compliance manifest mapping formal proof identifiers to runtime check families and receipt field names, such that downstream consumers of the attested record can resolve each formal property reference to its proof file and proof status.

**Claim 4 (security event):** The method of Claim 1, wherein a detected divergence is classified as a security event distinct from a business-logic verification failure, and is separately logged, alerted, and auditable independently of the telemetry verdict.

---

## 6. Prior Art (engineer's read — attorney must verify)

- **Design by Contract (Eiffel, 1986):** runtime assertion of programmer-written pre/postconditions. Distinguished by: those assertions are hand-written; OPM asserts a machine-checked formal proof.
- **Frama-C E-ACSL / SPARK:** generates runtime monitors from formal annotations. Distinguished by: those tools operate at compile/analysis time on C/Ada source; OPM operates at runtime in a TypeScript hot path with results included in a live attestation receipt.
- **CertProg / proof-carrying code:** carries proof certificates with executables. Distinguished by: those proofs travel with executables, not with per-computation runtime data records; there is no analogous "per-computation, receipt-attested" assertion model.
- **TLA+/model-checking runtime monitors:** state-machine monitors derived from TLA+ specs. Distinguished by: TLA+ monitors check temporal properties across steps; OPM checks a pointwise arithmetic bound on a single computation output.

No prior art known to the inventors that asserts a machine-proved theorem at each individual runtime computation of a real-time evidence combiner AND records the assertion result in a cryptographically attested per-computation receipt.

---

## 7. Public Disclosure Log

| Date | Venue | What was disclosed |
|---|---|---|
| TODO | | |

*Fill before filing. Any public description of the method (blog post, live demo, marketing page that exposes the specific OPM construction) starts the 12-month U.S. bar date and may immediately forfeit foreign rights.*
