# Filing status tracker (single source of truth)

## Current plan: file the full portfolio as non-provisional utility applications (DIY, pro se)

The portfolio now tracks **28 inventions (#01–#28)**. Per the inventor: 10 applications
(#01–#10) were **submitted/filed as provisional** applications on **June 22, 2026**
(application numbers not yet confirmed below). The inventor is now **re-filing #01–#10 as
non-provisional utility applications** under 35 U.S.C. § 111(a), filed *pro se* via USPTO
Patent Center, at micro/small entity rates. **#11–#28 have not been filed at all yet** — they
are in preparation (see the per-row Stage column).

**Filing packets for the non-provisionals live in `applications/NN-*.md`; the DIY guidance
lives in `filing-kit/`.** Each non-provisional for #01–#10 may claim § 119(e) benefit of its
provisional **only if** that provisional was actually filed and its number/date are confirmed,
and **only if filed within 12 months** of the provisional (by ~2027-06-22). #11–#28 have
no provisional and would stand on their own filing dates.

> **Entity-status cost note (see `filing-kit/micro-entity-and-fees.md`):** provisionals do not
> count toward the micro-entity four-application limit, but non-provisionals do — so
> micro-entity rates hold only through roughly the **fifth** non-provisional; #6 onward drop to
> small entity. Confirm against your actual count of prior non-provisionals before filing.

Status below remains **submitted (provisional) — awaiting USPTO filing receipts**. Public
sites display **"Patent application filed 2026-06-22"** until filing receipts are in hand.
When a (provisional or non-provisional) filing receipt arrives, set Stage to `pending`,
record the application number, and update `appNumber` in the relevant
`artifacts/*/src/lib/patent.ts` — at that point the live sites will lawfully display
**"Patent Pending"**.

| # | Invention | Stage | Type | App. No. | Filing date | Attorney |
|---|-----------|-------|------|----------|-------------|----------|
| 01 | CRTA — Codeword Round-Trip Attestation (+Chain Binding addendum) | submitted | provisional | pending assignment | 2026-06-22 | — |
| 02 | VeriGate edge attestation + Trust Score | submitted | provisional | pending assignment | 2026-06-22 | — |
| 03 | Talent Scout — BEM calibrated matching | submitted | provisional | pending assignment | 2026-06-22 | — |
| 04 | Verified Legal AI — replay-identity + verdict | submitted | provisional | pending assignment | 2026-06-22 | — |
| 05 | OPM — Outvoting-Prevention Monitor (runtime formal property assertion) | submitted | provisional | pending assignment | 2026-06-22 | — |
| 06 | Adversarial-Verifier Duality + VTS Sensitivity Analysis | submitted | provisional | pending assignment | 2026-06-22 | — |
| 07 | Legal Citation Round-Trip Attestation (LCRA) — corpus-bound citation chain | submitted | provisional | pending assignment | 2026-06-22 | — |
| 08 | Platt Calibration Formal Bounds — machine-checked monotonicity + conservatism | submitted | provisional | pending assignment | 2026-06-22 | — |
| 09 | Domain-Agnostic Formally Verified AI Confidence Certification — parent lemma + protocol (DARPA-rigor) | submitted | provisional | pending assignment | 2026-06-22 | — |
| 10 | Truth Sequence Cohort Fitness Scoring System — Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A), BEM-gated + recency-weighted reply velocity per unit behavior cost | submitted | provisional | pending assignment | 2026-06-22 | — |
| 11 | Verifiable Compliance Bundle — Merkle commitment over six per-run compliance leaves + selective-disclosure proofs + cross-run transparency chain | preparing | provisional | — | — | — |
| 12 | ARCOS-methodology-aligned Assurance Case — per-run GSN/SACM-aligned claim→argument→evidence graph, theorem/crypto-grounded nodes, fold bound to the #11 bundle root | preparing | provisional | — | — | — |
| 13 | Multi-Agent Answer-Verification Consensus Gate — MAD outlier rejection (before consensus) + weighted CV/2σ band + Fleiss' κ ≥ 0.75 citation agreement + survivor-conditioned ⌈3n/4⌉ quorum coupling numeric-band AND accepted-citation membership | preparing | non-provisional | — | — | — |
| 14 | Safety-Floor Action Gate for active security testing of OT/ICS networks — per-action minimum-safe-level enforced in-band, non-overridable fail-closed sentinel for unclassified assets, passive zone inference, and separation of the decision engine from a signed time-bound override (Guardian Posse Cybersecurity) | preparing | provisional | — | — | — |
| 15 | Record-Replay-Evaluate assurance harness for nondeterministic AI agents — replay-measured determinism score + tri-state replay-evidence gate (n/a vs fail) + claimed-but-unreplayed → forced-0 honesty rule + self-validating reference executor (Guardian Posse Cybersecurity) | preparing | provisional | — | — | — |
| 16 | Self-calibrating trade-entry veto with a counterfactual "shadow book" — white-box analog veto + horizon-resolved shadows of suppressed trades recover the unobservable counterfactual P&L + deterministic hard-bounded, partially-pinned self-calibration (Velocity Capital Growth) | preparing | provisional | — | — | — |
| 17 | Closed-loop self-audit of guard quality — composite 0..1 health from three heterogeneous pillars (veto precision · quorum-coverage×(1−archived) · min(integrity,replay)) with insufficient-data exclusion, feeding the veto-precision pillar back as the veto's own control input (Velocity Capital Growth) | preparing | provisional | — | — | — |
| 18 | Capability-aware multi-source quorum + hysteresis state machine vs. phantom position closes — present-dominant, absence-requires-consensus quorum coupled to a dual count-and-time gate before irreversible force-close (Velocity Capital Growth) | preparing | provisional | — | — | — |
| 19 | Three-dimensional cylindrical ELS visualization — maps a character string onto an interactive cylinder whose circumference equals a selected skip distance so encoded characters align into a vertical column; auto width=skip alignment + multi-result overlay (Code Witness Academy) | preparing | provisional | — | — | — |
| 20 | Full-spectrum skip-distance ELS resonance analysis — vectorized integer-array (outer-sum index matrix) exhaustive bidirectional count across all skips, ranked local-maximum peaks + overlaid predefined significant-skip markers, constants withheld as trade secret (Code Witness Academy) | preparing | provisional | — | — | — |
| 21 | Multi-term ELS convergence-zone detector — per-term bidirectional hit enumeration → every-hit-as-anchor sliding-window co-occurrence → centre-distance (W/4) deduplication → diversity-then-density ranking (Code Witness Academy) | preparing | provisional | — | — | — |
| 22 | Multi-provider cascading AI Biblical-Hebrew transliteration — dictionary→multi-AI→rule-based cascade with a Hebrew consonant-class validation gate between stages, low-temperature reproducibility, guaranteed-valid deterministic fallback (Code Witness Academy) | preparing | provisional | — | — | — |
| 23 | Regulation-aware multimodal outdoor-area image analysis — assembles a regulatory context keyed to named management areas, injects it as a mandatory directive to detect + cross-reference visual regulatory signals, enforces schema-required regulatory-warning fields (Arkansas Ducks & Trails) | preparing | provisional | — | — | — |
| 24 | Provenance-gated multi-agent outdoor-intelligence system — enforced source-verifiability tiers on coordinates, delivery acceptance gate with explicit-failure disclosure (no silent degrade), capability-declaration routing handshake; Ω form shared with #10 (not separately claimed) (Arkansas Ducks & Trails) | preparing | provisional | — | — | — |
| 25 | Offline-first outdoor regulation-intelligence (PWA) — proactively pre-caches per-area regulation packages as high-priority content bundled with per-trail multi-provider tiles, caches prior-session AI predictions, answers natural-language compliance queries from cached context with no connectivity (Arkansas Ducks & Trails) | preparing | provisional | — | — | — |
| 26 | Environmental context-weighted AI outdoor trip planning — fuses five context streams under a defined weighting schema, computes equipment-specific environmental derating, selects a regulation-document set by activity type for mandatory prompt injection (Arkansas Ducks & Trails) | preparing | provisional | — | — | — |
| 27 | Input-bound, protocol-versioned cryptographic receipts for AI-assisted records — binds output + producing model/source + an independent recomputable input digest + a protocol-version token in one portable, uniform receipt envelope; deterministic fallback emits an identically-structured envelope (provenance distinguishable, availability ≠ auditability); inbound recompute-to-trust; entry-time compliance classification that is itself receipted, audited, and consumed as the highest-weighted prioritization factor. Unkeyed SHA-256 → tamper-evident, not tamper-proof (Guardian Posse Talent Scout) | preparing | provisional | — | — | — |
| 28 | Attestation Composition Algebra ("Trust Monoid") — SYNTHESIS of #01–#27: represents heterogeneous checks as content-addressed receipt objects carrying a log-domain accumulator (S,W)=(Σw·ln r, Σw), an ε_hard floor, a weight, and a proof-obligation id; composes them with an associative-commutative-unital operator ⊕ that is a monoid homomorphism, so the composite is order- and fold-shape-independent and offline re-derivable up a Merkle carrier; a single floored receipt provably caps the composite for any number of passing checks (no-laundering, lifts #05/#02), enforced by a runtime monitor; adversarial-verifier duality (#06) preserved under context. Deterministic math alone is §101-ineligible → claim the SYSTEM. First-order arithmetic core of A1–A4 machine-checked in-environment by the Z3 SMT solver (`proofs:smt`, unsat-of-negation); full Isabelle theory sorry-free but FORMALIZED, pending independent kernel confirmation (not kernel-checked here, not yet gated; exp/ln facts assumed background). Integrity/provenance of aggregation, not correctness; unkeyed → tamper-evident, not tamper-proof (Guardian Posse / Kojie.Works VeriGate + Verified Legal AI) | preparing | provisional | — | — | — |

Stage values: `idea` → `disclosure-ready` → `attorney-review` → `submitted` →
`pending` (USPTO receipt confirmed) → `granted` / `abandoned`.

> **#14 and #15 (Guardian Posse Cybersecurity candidates).** Added from a pre-filing
> Tier-1 invention disclosure (gpcybersecurity.com). Both are at stage `preparing` — no
> application has been filed, so public sites display **"Patent application in preparation"**
> for these two until a provisional is actually filed and a receipt is in hand. Disclosure
> source of truth: `inventions/14-*.md`, `inventions/15-*.md`; filing packets:
> `applications/14-*.md`, `applications/15-*.md`. The "Sovereign Constants" constants/equations are
> trade secret and are deliberately excluded from both — do not transcribe or file them.

> **#16, #17, #18 (Velocity Capital Growth candidates).** Added from a pre-filing
> "Self-Governing Trade-Decision Control Loops" invention disclosure. #16 = self-calibrating
> trade-entry veto + counterfactual shadow book; #17 = closed-loop guard-quality self-audit
> (feeds #16); #18 = capability-aware quorum + hysteresis vs. phantom position closes. All
> three are at stage `preparing` — none is filed, so public surfaces show **"Patent
> application in preparation"** until a provisional is filed and a receipt is in hand.
> Disclosure source of truth: `inventions/16-*.md`…`inventions/18-*.md`; filing packets:
> `applications/16-*.md`…`applications/18-*.md`. Per the disclosure's §5 these may be filed as
> one specification (A+B with C as an embodiment); the packets are drafted to stand alone.
> The **bounded-calibration numeric constants** (step sizes, precision band, sample gates,
> horizon, the count/dwell gates) are trade secret and are deliberately excluded — do not
> transcribe concrete values.

> **#19, #20, #21, #22 (Code Witness Academy candidates).** Added from a pre-filing
> "Code Witness Academy — Four Novel ELS Inventions" disclosure (Biblical-Hebrew equidistant
> letter sequence research platform). #19 = 3-D cylindrical ELS visualization; #20 = full-spectrum
> skip-distance resonance analysis; #21 = multi-term convergence-zone detector; #22 = cascading
> multi-provider AI Hebrew transliteration. All four are at stage `preparing` — none is filed, so
> public surfaces show **"Patent application in preparation"** until a provisional is filed and a
> receipt is in hand. The originating disclosure described them as "Patent Pending"; they are
> **not** — we mark them `preparing`. Disclosure source of truth: `inventions/19-*.md`…
> `inventions/22-*.md`; filing packets: `applications/19-*.md`…`applications/22-*.md`. These are
> visualization / detection / generation *instruments*; nothing here asserts that any ELS pattern
> proves intent, authorship, or any theological claim. The **"Sovereign Constants"**
> significant skip-distance values (most relevant to #20) are trade secret and are
> deliberately excluded — describe their role symbolically and never transcribe the values.

> **#23, #24, #25, #26 (Arkansas Ducks & Trails candidates).** Added from a pre-filing
> disclosure covering the outdoor-recreation intelligence platform publicly implemented at
> **arkansastrails.org** ("Powered by Guardian Posse AI"). #23 = regulation-aware multimodal
> outdoor-area image analysis; #24 = provenance-gated multi-agent outdoor-intelligence system;
> #25 = offline-first outdoor regulation-intelligence (PWA); #26 = environmental context-weighted
> AI outdoor trip planning. All four are at stage `preparing` — none is filed, so public surfaces
> show **"Patent application in preparation"** until a provisional is filed and a receipt is in
> hand. **Assignee = Guardian Posse, LLC**; the platform's product/holding branding (e.g.
> "CPWE.AI") is deliberately kept out of the filing-facing text — arkansastrails.org is named only
> as the factual, public implementation. Disclosure source of truth: `inventions/23-*.md`…
> `inventions/26-*.md`; filing packets: `applications/23-*.md`…`applications/26-*.md`. Honesty
> guardrails baked into the packets: the #24 multi-agent **relay is an accountable dispatch/record
> layer — it does not re-derive or algebraically prove coordinates**; the Ω integrity score
> **shares its algebraic form with #10** and is *not* separately claimed (the expression alone is
> abstract under 35 U.S.C. § 101 — only its concrete delivery-gate use is claimed); no fabricated
> accuracy statistics (e.g. "eliminate 96.3%") and no "Sovereign Constant" skip-distance values
> appear anywhere. Outputs are described as **assistive, not legal determinations**, and the
> classical primitives (multimodal inference, schema-constrained decoding, service-worker caching,
> RAG retrieval, weighted scoring) are disclaimed — only the specific applied combinations are
> claimed.

> **#27 (Guardian Posse business-development & talent platform / "Talent Scout" candidate).**
> Added from a pre-filing disclosure covering the publicly-deployed Talent Scout platform.
> #27 = input-bound, protocol-versioned cryptographic receipts for AI-assisted records, with a
> proof-preserving deterministic fallback and entry-time compliance-driven record routing. It is
> at stage `preparing` — no application has been filed, so public surfaces show **"Patent
> application in preparation"** until a provisional is filed and a receipt is in hand. **Assignee
> = Guardian Posse, LLC**; the product/holding branding is deliberately kept out
> of the filing-facing text. Disclosure source of truth: `inventions/27-*.md`; filing packet:
> `applications/27-*.md`. **Load-bearing honesty guardrails baked into the packet:** the receipt
> proves **integrity and binding** (output ↔ model/source ↔ inputs ↔ protocol version), **not
> semantic correctness** of the AI output; the receipts are **unkeyed SHA-256** and therefore
> assume a **trusted receipt store** — they are **tamper-evident, not tamper-proof** (a
> keyed/HMAC or signed variant would strengthen them; HMAC-SHA-256 is used in the platform only
> for opt-out tokens, not for receipts); the **deterministic fallback** emits an
> identically-structured envelope but is a **local computation that does not reproduce or prove
> the remote model's output**. "S144 / Sovereign 144" is the **protocol-version token** and **no
> trade-secret "Sovereign Constant" numeric values** appear. **Overlap caution:** relates to #01
> (CRTA round-trip attestation) and #11 (verifiable compliance bundle) — claims are kept to the
> record-management receipt-layer combination; confirm scope with counsel. The commodity
> primitives (SHA-256, canonical JSON, weighted scoring, rule classification, dedupe, state
> machines, import parsing, graceful degradation) are disclaimed — only the applied combination
> is claimed; § 102(b) public-disclosure date to be confirmed before filing.

> **#28 (Attestation Composition Algebra / "Trust Monoid" — portfolio-synthesis candidate).**
> Added from a pre-filing disclosure that composes and generalizes #01–#27; it does **not** replace
> them. #28 = a deterministic, order-independent composition operator ⊕ over content-addressed
> attestation receipts, folded up a Merkle carrier into a single offline-re-derivable composite trust
> score with a **no-laundering severity floor** (a hard failure cannot be outvoted by passing checks)
> and preserved adversarial-verifier duality. It is at stage `preparing` — no application filed;
> public surfaces show **"Patent application in preparation."** **Assignee = Guardian Posse, LLC.**
> Disclosure source of truth: `inventions/28-*.md`; filing packet: `applications/28-*.md`; Isabelle
> theory: `formal/VeriGate/AttestationAlgebra_Properties.thy` (session `VeriGate_Composition`).
> **Load-bearing honesty guardrails:** (1) the operator and its algebraic properties are
> **deterministic mathematics** and, standing alone, are **§101-ineligible** under Alice/Mayo — the
> claims rest on the **SYSTEM** (receipt objects, Merkle carrier, runtime floor monitor, offline
> verifier), not the formula; (2) the Isabelle theory is **sorry-free by construction but NOT
> kernel-checked** in the authoring environment (Isabelle absent) and **NOT yet in the honesty gate**
> — the **first-order arithmetic core** of A1–A4 (⊕ monoid laws, accumulator-level order/grouping
> independence, no-laundering bound/sign inequalities, duality strict-ordering step) **is
> machine-checked in-environment by the Z3 SMT solver** (`scripts/src/check-smt-proofs.ts`,
> `proofs:smt`, unsat-of-negation; transcendental exp/ln facts assumed background, inductive
> list/tree theorems left to the kernel), so its status is **"arithmetic core machine-checked by SMT
> (Z3); full inductive theory formalized, pending independent Isabelle kernel confirmation,"** never
> unqualified "machine-checked," until a standard Isabelle/HOL install builds `VeriGate_Composition`
> and it is promoted into `scripts/src/check-formal-proofs.ts`; (3) the composite proves **integrity/provenance of the
> aggregation, not correctness** of any constituent output, and where leaves are **unkeyed** it is
> **tamper-evident, not tamper-proof** (keyed/signed variant strengthens it). **Overlap caution:**
> reuses #02/#06 (VTS combiner + duality) as the kernel, lifts #05 (OPM severity gate) to the
> operator, depends on #04/#27 (replay-identity / input-bound receipts) for offline re-derivation —
> keep claims scoped to the composition layer; confirm with counsel. Commodity primitives (SHA-256 /
> Merkle hashing, canonical JSON, log-domain weighted geometric mean, monoid/semiring algebra,
> associative fold) are disclaimed; § 102(b) public-disclosure date to be confirmed before filing.

---

## Public marker sync

Each artifact's `patent.ts` drives the badge label:
- `preparing`  → "Patent application in preparation"   (pre-filing)
- `submitted`  → "Patent application filed {date}"     (submitted; receipt pending) ← **we are here**
- `pending`    → "Patent Pending" (+ App. No. once assigned)  (receipt confirmed)
- `granted`    → "U.S. Patent No. …"

Files to update when receipts arrive:
- AtomBeam VeriGate (#01/#02): `artifacts/atombeam-grid/src/lib/patent.ts`
- Talent Scout (#03): `artifacts/kojie-talent-scout/src/lib/patent.ts`
- Verified Legal AI (#04, #07, #08, #09): `artifacts/verified-legal-ai/src/lib/patent.ts`

---

## Next steps

- [ ] Record USPTO filing receipts and application numbers here as received (2–6 weeks).
- [ ] Set `stage: "pending"` and `appNumber` in each `patent.ts` once receipt is confirmed.
- [ ] File non-provisional applications within 12 months of provisional filing (by 2027-06-22).
- [ ] Confirm PCT strategy with counsel if international coverage is desired.

---

**Inventor:** James Michael Collins  
**Assignee:** Guardian Posse, LLC  
**Conception date:** 2026-06-20  
**Submission date:** 2026-06-22  
**Bar date (§ 102(b)(1)(B) grace period expires):** 2027-06-20
