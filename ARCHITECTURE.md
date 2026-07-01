# Architecture & Ecosystem — Guardian Posse / Kojie.Works

> **Guardian Posse, LLC · Verified AI Systems**
> Classification: **Unclassified // Internal** · Document No. **GP-ARCH-001** · Revision **A**
> Issued **2026-06-27** · Status **Living document (prototype platform)**
> Inventor of record across the IP estate: **James Michael Collins** · Assignee: **Guardian Posse, LLC**

This is our answer to the question *"what is this supposed to look like?"* It is the
companion piece to any third-party architecture overview: same rigor, our ecosystem,
our methodology, our patents. It is written in our house voice — **strict honesty as
the posture.** Every capability below is tagged with what it actually is, so the
document is defensible line by line.

---

## 0. How to read this document — the honesty contract

We do not sell adjectives. Every strong claim in this file carries one of four tags,
and the tag is the point:

| Tag | Meaning |
| :-- | :------ |
| **[Built]** | Exists and runs in the codebase today. Described as fact. |
| **[Measured]** | A number obtained on *this* host / *this* harness. We say what was measured and against what — never a host measurement presented as a fielded guarantee. |
| **[Proposed]** | Designed but not built. Labeled as future work. |
| **[Synthetic]** | Figures derived from synthetic / surrogate data. They validate the *pipeline*, not the fielded system. |

When a method has **provable** mathematical properties (bounded, monotone,
severity-gating, conservative), we say "proven" only for *those* properties — and in
the same breath note that empirical/fielded performance is **not** proven when the
data is synthetic.

Anything tunable or pre-fielded carries the standing hedge:
**"may or may not require updates / revision as operational data arrives."**

That contract *is* the brand. The rest of this document is what it produces.

---

## 1. Overview — "Truth Verified"

Guardian Posse / Kojie.Works is a **multi-artifact pnpm monorepo** that ships a family
of regulated-domain products on one shared spine. The spine is a methodology we call
**Truth Verified**: a regulated calculation, a legal claim, a candidate score, or a
telemetry payload is never trusted because a model emitted it — it is trusted because
it has been **math-gated, cryptographically receipted, and made re-derivable** by a
party who did not produce it.

The thesis, in one line:

> **Accomplishments > activity. A result you can re-derive > a result you have to believe.**

Three properties propagate from the spine into every product:

1. **Determinism on the hot path** — the verdict-bearing math is deterministic code,
   not a model. Models *assist* and *draft*; they do not *certify*. **[Built]**
2. **Tamper-evident receipts** — every certified output is the tip of a SHA-256 /
   keyed-MAC receipt chain that binds the inputs, the configuration, the checks, and
   the verdict. Alter any of them and re-derivation fails. **[Built]**
3. **Re-derivability by an independent verifier** — the receipt can be replayed by
   someone other than the producer (an offline verifier, an edge gate, a corpus-bound
   citation check) to confirm the result was actually produced by the declared
   configuration. **[Built, scoped — see §3 and §10]**

Where a product cannot yet meet all three, we say so in its section. That is the
difference between this document and a brochure.

---

## 2. STRICT-HONESTY as the branding methodology

Most platforms brand on *outcomes*. We brand on **provenance of outcomes.** The visual
and technical promise is identical everywhere — same severity palette, same receipt
language, same disclosure articles — so a reader who learns to read one product can
read all of them.

### 2.1 The shared design language

- **Palette (locked, `lib/brand-tokens`)**: verified-teal `#00c8a0` = *computed /
  passed*; gold `#d4a843` = *regulated / premium (ASME / NRC tier)*; violet `#a78bfa`
  = *AI-augmented*; danger `#ef6b6b` = *fail / over-limit*; warn `#ffd43b` =
  *caution / investigation*; on a dark engineering surface (`#080b0d`). **[Built]**
- **Accessibility floor**: WCAG 2.2 AA (4.5:1), AAA (7:1) for primary body copy;
  type scale tuned for older readers (17px body baseline). **[Built]**
- **The disclosure article**: capability is presented as a *formal instrument* —
  masthead, classification line, numbered articles, an honest-disclosure article, and
  an attestation block — not a stack of marketing callouts. Confidence is signaled by
  *inviting scrutiny* (a quiet "Read the Spec" door), not by hype.

### 2.2 The four-state claim grammar

Section 0's tags are not just for this document — they are wired into the products.
Disclosure surfaces carry **Built / Measured / Proposed / Synthetic** seals; patent
markers carry an honest filing stage (§8); the enclave posture page escapes its own
values and prints **skip ≠ pass.** The grammar is the same from the README to the hero.

---

## 3. Platform-level architecture

```
                         ┌─────────────────────────────────────────────┐
   Browser / Edge ─────► │  Web artifacts (per product, path-routed)    │
   device               │  verified-legal-ai · atombeam-grid ·          │
                         │  kojie-talent-scout · autospec · kojie-tools  │
                         │  · guardian-qs                                │
                         └───────────────┬─────────────────────────────┘
                                         │  typed API client (@workspace/api-client-react)
                                         ▼
                         ┌─────────────────────────────────────────────┐
   Verification Core ──► │  api-server (the Verification Oracle)         │
                         │   • two-tier verification (edge + core)       │
                         │   • multi-agent consensus method              │
                         │   • calibration + grounding-gated verdict     │
                         │   • zero-egress enclave + keyed audit chain   │
                         └───────────────┬─────────────────────────────┘
                                         ▼
                  ┌──────────────┬──────────────┬──────────────────────┐
                  │ Postgres     │ Audit hash-  │ Formal proofs (Isabelle/HOL,
                  │ (@workspace/db) chain / WORM │ CryptHOL) — out-of-band assurance
                  └──────────────┴──────────────┴──────────────────────┘
```

### 3.1 Monorepo structure **[Built]**

A `pnpm` workspace. Shared logic lives in `lib/` and is consumed by products in
`artifacts/`. Notable shared packages:

- `lib/brand-tokens` — the locked palette, type scale, and accessibility tokens (§2.1).
- `lib/api-spec` / `lib/api-zod` / `lib/api-client-react` — one OpenAPI contract,
  Zod-validated, codegen'd into a typed React client. The wire shape is single-sourced.
- `lib/verifier-signing` — the **canonical signed bytes** for verifier receipts live
  here as a pure module (no crypto primitive); server and browser each layer their own
  verify primitive over the *same* builder, so the two sides cannot drift.
- `lib/verigate-contract` / `lib/verigate-edge` — the edge verification gate contract
  and its deterministic edge implementation.
- `lib/db` — the Postgres schema and access layer.

Each web artifact is **path-routed** (e.g. `/talent-scout`, `/legal`, `/autospec`) and
binds to an assigned `PORT`. The user picks a product from the preview dropdown; the
proxy routes by path. New work belongs in an existing artifact only when it is the same
product; otherwise it is a new artifact.

### 3.2 The Verification Core — `api-server` **[Built]**

The api-server is the **Verification Oracle**: the common backend that hosts the
verification engine, the consensus method, calibration, and audit persistence. It boots
**listen-first** (bind the port in a tiny bootstrap before evaluating the heavy module
graph) so the platform's autoscale health checks see a live port during slow init —
a hard-won deployment invariant, not an accident.

### 3.3 Two-tier verification **[Built]**

1. **Edge fast-path** — a deterministic gate (VeriGate / CRTA, inventions #01–#02)
   runs on the device or in the browser and emits a sub-second verdict and a
   content-addressable receipt. No central authority required for the fast verdict.
2. **Core deep-check** — the api-server re-derives the result from the source payload,
   runs the multi-agent consensus method (§3.4), applies calibration and the
   grounding-gated verdict (inventions #04, #08), and writes the audit receipt.

### 3.4 Multi-agent consensus — method vs. formalization

The core can route a question to **independent frontier models** and combine their
answers through a deterministic gate that (a) rejects outliers via a MAD-based modified
Z-score, (b) requires numeric consensus (coefficient of variation), (c) requires
*categorical citation agreement* (Fleiss' κ), and (d) requires a supermajority quorum
satisfying both the numeric band **and** accepted-citation membership.

- The consensus **mechanism and the gate math** are **[Built]**.
- The full **Consensus Gate** as a single claimed construction is **invention #13**,
  whose application is currently **in preparation** (§8). We describe the method as
  built and the patent as preparing — not the other way around.

### 3.5 Zero-egress enclave + keyed audit chain **[Built, honest scope]**

- The audit log is a **hash-chain**: each record binds the prior record's MAC, so the
  stream is *tamper-evident* — but it is **single-writer** (the enclave process is the
  only writer) and an anchor is only as sound as the store it is anchored to (WORM).
  We say *tamper-evident*, never *tamper-proof*.
- The keyed-HMAC integrity tier is **dormant until keyed** (it activates only when the
  signing key is supplied) and is **non-FIPS**. Verification uses the *same* key the
  record was written under.
- The ingest freshness window is a **staleness bound, not an anti-replay guarantee.**
- **skip ≠ pass.** A skipped check is reported as skipped, never silently as a pass.

### 3.6 Formal proofs — out-of-band assurance **[Built, with a labeled frontier]**

Mathematical properties of the trust score and the confidence pipeline are proved in
**Isabelle/HOL (with CryptHOL)**: boundedness, monotonicity, conservatism, and the
severity-gating theorem (a single hard failure bounds the score regardless of other
passes). Honest scope:

- The **core theorems are proved** and asserted at runtime via the OPM monitor
  (invention #05).
- A small number of **`sorry` placeholders mark the research frontier** ("Leap A / B")
  — these are explicitly *not* proved and are labeled as such.
- Isabelle is **not in the deploy image** (size limit); the committed `proofs:check`
  gate therefore runs a **loud, source-audit-only PASS** by default and fails closed if
  asked to assert proofs it cannot run. We never imply the live deploy re-runs the prover.

---

## 4. The "Truth Verified" methodology, in depth — *how we do it*

This is the part the team should be able to recite. Four moves, applied per domain:

1. **Math-gate the verdict.** The decision is a deterministic function of the inputs
   (a calculator coded from a standard; an edge integrity check; a calibration cap).
   A model never *is* the verdict.
2. **Calibrate confidence, conservatively.** Raw model confidence is capped by audit
   findings (findings can only *lower* it) and then mapped through an offline-fit
   sigmoidal (Platt) transform proven monotone, bounded in [0,1], and conservative
   (inventions #08, #09).
3. **Gate the verdict on grounding.** A verdict is withheld or downgraded when
   citations are unresolved or disfavored; the run is labeled (e.g. "general question
   of law") rather than overstated (invention #04).
4. **Receipt everything, then re-derive.** The run is hashed against its *effective*
   configuration (prompts, temperatures, model IDs — not module defaults) into a
   content-addressable receipt, chained for transparency, and replayable offline.
   Citations are bound to retrieval-time corpus-passage hashes so "citation drift" is
   detectable (invention #07).

What this honestly is and is not:

- It **is** a system that catches *corruption, drift, mis-citation, and overconfidence*
  cryptographically and deterministically.
- It is **not** a claim that the underlying model is always right. We verify
  *provenance, consistency, grounding, and calibrated confidence* — not ground truth.
- The Guardian-Posse "relay / multi-agent" narrative is **framing**; only the VeriGate
  edge gate and the legal verification gate actually **re-derive**. We never claim the
  relay re-derives.

---

## 5. The platforms (products)

Each product is the same spine pointed at a regulated domain. Status tags apply to the
*verification claim*, not to the existence of the UI (the UIs are all Built).

### 5.1 Verified Legal AI — `/legal`
- **Purpose:** Zero-trust legal analysis with grounded, re-derivable runs.
- **Value proposition:** An answer you can *replay* — same question + same effective
  configuration ⇒ same receipt — with confidence that is calibrated, capped by audit
  findings, and gated on citation grounding.
- **Target user:** attorneys, legal ops, compliance officers.
- **Truth Verified:** replay-identity receipts (#04), corpus-bound citation
  round-trip attestation (#07), Platt calibration with proved bounds (#08, #09), and a
  public **verifier-hashes** surface + offline verifier so a skeptic can check the
  checker. **[Built]** Honest scope: the engine answers *general* questions of law;
  map-to-specifics is authored and labeled; ungrounded citations are flagged; the
  verdict reflects *flags*, not raw confidence.

### 5.2 AtomBeam × Energration — Compact the Grid — `/` (atombeam-grid)
- **Purpose:** Edge verification (VeriGate / CRTA) applied to grid/telemetry
  compaction — a partner-facing specification.
- **Value proposition:** Modernize backhaul without trusting the device blindly:
  decoded payloads carry a keyed round-trip attestation and a weighted-reliability
  trust score with a content-addressable, formal-property receipt.
- **Target user:** utilities, UAS/drone ops, embedded engineers.
- **Truth Verified:** CRTA (#01) and the VeriGate two-tier trust score (#02) are
  **Guardian Posse IP**. **[Built]**
- **Honesty boundary (important):** AtomBeam is a **separate company**; their
  *compaction* patent estate is **theirs**, not ours, and is presented as AtomBeam's
  public record. This document's patent portfolio (§8) is **only** Guardian Posse's.

### 5.3 Kojie Talent Scout — `/talent-scout`
- **Purpose:** Discipline-calibrated technical recruiting with an auditable match.
- **Value proposition:** A match score you can defend — a six-cell behavioral-evidence
  rubric (BEM) with a *non-inferable* cell reserved for human interview, dual-granularity
  feedback learning, and an integrated adverse-impact gate that runs *before* a score is
  emitted.
- **Target user:** recruiters, engineering managers.
- **Truth Verified:** BEM calibrated matching (#03) and the Truth-Sequence cohort
  fitness metric Ω (#10). **[Built]** Honest scope: Ω's formula is *proven* to have its
  stated form (size-normalized, recency-weighted, behavior-cost reciprocal); the formula
  alone does not clear 35 U.S.C. §101 — the patent is on the *system*.
- The public **Job Board** (`/jobs`) is open; browsing requires no sign-in. Only
  enrichment ("Find people") gates on sign-in to protect credits.

### 5.4 AutoSpec — Automation Engineering Calculators — `/autospec`
- **Purpose:** Deterministic specification of VFDs, process safety (LOPA), and
  instrumentation.
- **Value proposition:** Regulated numbers coded directly from the standards
  (IEC 61511, IEEE 519, …) — models assist, but never *generate* the regulated value.
- **Target user:** I&C engineers, automation leads. **[Built]**

### 5.5 Kojie AI — Nuclear Decommissioning Tools — `/kojie-tools`
- **Purpose:** A large library of validated engineering calculators across many
  disciplines (nuclear, electrical, HVAC, project controls, …).
- **Value proposition:** Free, validated, **math-gated** outputs (CV, Z-score,
  Fleiss' κ, …) stamped with SHA-256 receipts — a reproducible audit trail per
  calculation.
- **Target user:** field engineers, project controls. **[Built]**

### 5.6 Guardian Posse QS — `/` (guardian-qs)
- **Purpose:** Nuclear D&D and MARSSIM survey management — "audit-ready by construction."
- **Value proposition:** MARSSIM-native gates, AI-vision consensus for field photos, and
  FSS reports tied to a Merkle-rooted evidence bundle.
- **Target user:** decommissioning managers, RP technicians, NRC-facing reviewers.
  **[Built]**

### 5.7 API Server — the Verification Core — (api-server)
- The shared backend described in §3.2–§3.6. Not a product surface; the spine that
  makes the products' verification claims true. **[Built]**

---

## 6. Technology stack

- **Languages / runtime:** TypeScript / Node.js across server and web.
- **Web:** React + Vite per artifact; wouter routing under a per-artifact base path;
  framer-motion; a locked design-token system (`lib/brand-tokens`).
- **API contract:** OpenAPI → Zod → typed React client (single-sourced wire shape).
- **Data:** PostgreSQL (`@workspace/db`); audit hash-chain with WORM anchoring.
- **Crypto:** SHA-256 content addressing; keyed-HMAC integrity tier (dormant until
  keyed; non-FIPS); a shared canonical signing-bytes module for verifier receipts.
- **Formal methods:** Isabelle/HOL + CryptHOL (out-of-band; not in the deploy image).
- **AI:** frontier models via the Replit AI integrations proxy (OpenAI / Anthropic /
  Gemini / OpenRouter) for *assistive* drafting and the consensus method — never on the
  verdict hot path.
- **Build / deploy:** pnpm workspace; path-routed artifacts; listen-first autoscale
  deploys with explicit health paths.

---

## 7. Validation & assurance pipeline **[Built]**

The repository is protected by named checks that run as workflows / CI gates, including:
`test` (api-server CI), `enclave-egress`, `enclave-typecheck`, `enclave-monitor`,
`offline-verifier`, `verifier-integrity`, `proofs` (source-audit gate), and
`security` (dependency audit). The dependency-audit baseline is treated as **tracked
debt, not a safety claim**; the proofs gate is **fail-closed**; the enclave egress test
asserts the zero-egress boundary. These gates are how "Truth Verified" stays true as
the code changes.

---

## 8. Patent portfolio — Guardian Posse, LLC

**Inventor:** James Michael Collins · **Assignee:** Guardian Posse, LLC ·
**Conception:** 2026-06-20 · **Submission:** 2026-06-22 ·
**§102(b) bar date:** 2027-06-20.

### 8.1 Honest filing status — read this first

We display only what the record supports. The stage ladder is
`preparing → submitted → pending → granted`:

- **submitted** ⇒ public label **"Patent application filed 2026-06-22"** — provisional
  filed, **awaiting the USPTO filing receipt.**
- **pending** ⇒ label **"Patent Pending"** — shown **only after** a filing receipt is
  in hand and the application number is recorded.
- We are currently at **submitted** for #01–#10 and **preparing** for #11–#28.
  We do **not** display "Patent Pending" yet, and we do **not** claim any grant.

Plan of record: prosecute the portfolio as **non-provisional utility applications**
(35 U.S.C. §111(a), *pro se* via USPTO Patent Center). For **#01–#10**, the
non-provisional may claim §119(e) benefit of its provisional **only if** filed within
12 months of that provisional (by ~2027-06-22). **#11–#28 have no provisional** and
stand on their own filing dates; **#13** is tracked as a non-provisional in preparation,
the rest (#11–#12, #14–#28) as provisionals in preparation. This is the *intended path* —
it may or may not require revision as filing proceeds.

### 8.2 The inventions

| # | Title (short) | Stage | Type | Filing date |
| :- | :------------ | :---- | :--- | :---------- |
| 01 | CRTA — Codeword Round-Trip Attestation (+ chain-binding addendum) | submitted | provisional | 2026-06-22 |
| 02 | VeriGate edge attestation + weighted-reliability Trust Score | submitted | provisional | 2026-06-22 |
| 03 | Talent Scout — BEM discipline-calibrated matching | submitted | provisional | 2026-06-22 |
| 04 | Verified Legal AI — replay-identity + grounding-gated verdict | submitted | provisional | 2026-06-22 |
| 05 | OPM — runtime severity-gating theorem assertion | submitted | provisional | 2026-06-22 |
| 06 | Adversarial-verifier duality + VTS sensitivity table | submitted | provisional | 2026-06-22 |
| 07 | LCRA — corpus-bound legal citation round-trip attestation | submitted | provisional | 2026-06-22 |
| 08 | Platt calibration formal bounds (monotonicity + conservatism) | submitted | provisional | 2026-06-22 |
| 09 | Domain-agnostic formally-verified AI confidence certification | submitted | provisional | 2026-06-22 |
| 10 | Truth Sequence cohort fitness scoring (Ω) | submitted | provisional | 2026-06-22 |
| 11 | Verifiable Compliance Bundle (Merkle + selective disclosure) | preparing | provisional | — |
| 12 | ARCOS-aligned Assurance Case (GSN/SACM, bound to #11 root) | preparing | provisional | — |
| 13 | Multi-Agent Answer-Verification Consensus Gate | preparing | non-provisional | — |
| 14 | Safety-Floor Action Gate for active OT/ICS security testing (Guardian Posse Cybersecurity) | preparing | provisional | — |
| 15 | Record-Replay-Evaluate assurance harness for nondeterministic AI agents (Guardian Posse Cybersecurity) | preparing | provisional | — |
| 16 | Self-calibrating trade-entry veto + counterfactual shadow book (Velocity Capital Growth) | preparing | provisional | — |
| 17 | Closed-loop self-audit of trade-guard quality (Velocity Capital Growth) | preparing | provisional | — |
| 18 | Capability-aware quorum + hysteresis vs. phantom position closes (Velocity Capital Growth) | preparing | provisional | — |
| 19 | Three-dimensional cylindrical ELS visualization (Code Witness Academy) | preparing | provisional | — |
| 20 | Full-spectrum skip-distance ELS resonance analysis (Code Witness Academy) | preparing | provisional | — |
| 21 | Multi-term ELS convergence-zone detector (Code Witness Academy) | preparing | provisional | — |
| 22 | Multi-provider cascading AI Biblical-Hebrew transliteration (Code Witness Academy) | preparing | provisional | — |
| 23 | Regulation-aware multimodal outdoor-area image analysis (Arkansas Ducks & Trails) | preparing | provisional | — |
| 24 | Provenance-gated multi-agent outdoor-intelligence system (Arkansas Ducks & Trails) | preparing | provisional | — |
| 25 | Offline-first outdoor regulation-intelligence, PWA (Arkansas Ducks & Trails) | preparing | provisional | — |
| 26 | Environmental context-weighted AI outdoor trip planning (Arkansas Ducks & Trails) | preparing | provisional | — |
| 27 | Input-bound, protocol-versioned cryptographic receipts for AI-assisted records (Guardian Posse Talent Scout) | preparing | provisional | — |
| 28 | Attestation Composition Algebra / "Trust Monoid" — order-independent composition of content-addressed attestation receipts into a re-derivable composite trust score with a no-laundering severity floor (synthesis of #01–#27; Guardian Posse / Kojie.Works) | preparing | provisional | — |

### 8.3 Detail per invention

**#01 — Keyed Round-Trip Attestation (CRTA).** *Field:* integrity/authentication for
codebook-decoded payloads (telemetry compaction). *Problem:* codebook drift — a decoder
using the wrong codebook version yields a structurally valid but wrong payload that
passes ordinary checksums. *Claimed:* an encoder computes a keyed MAC over a canonical
serialization of {codebook ID, version, codeword bits, sequence number}; a verifier
recomputes the tag from the codebook it *actually used* and the bits it *actually
consumed*, rejecting on mismatch.

**#02 — VeriGate Edge.** *Field:* real-time integrity verification of decoded data at
edge devices. *Problem:* edge devices must attest integrity without a central authority
and must weight checks by severity. *Claimed:* a two-tier system runs per-domain
integrity checks, maps each to a reliability value in [0,1] by outcome and severity,
computes a weighted-reliability **Trust Score**, and emits a content-addressable receipt
bound to formal-property proofs.

**#03 — Talent Scout BEM.** *Field:* auditable candidate–role matching. *Problem:*
opaque "match scores" hide specific deficiencies and can harbor latent bias. *Claimed:*
reduce a candidate to keyword tags classified into a six-cell rubric (including a
**non-inferable** cell reserved for human interview); nudge weights from
dual-granularity operator feedback; run an **adverse-impact gate** before emitting a
score.

**#04 — Verified Legal Replay.** *Field:* reproducibility of non-deterministic AI runs.
*Problem:* you cannot tell whether a result came from a specific configuration, or
whether its confidence is trustworthy. *Claimed:* a reproducible run identity by hashing
{question, jurisdiction, *effective* configuration (prompts, temperatures, model IDs)};
a verdict gated on grounding with confidence deterministically **capped** by unresolved
stages or disfavored citations.

**#05 — Severity-Gating Theorem (OPM).** *Field:* runtime assurance for evidence
combiners. *Problem:* a deployed combiner might under-penalize a high-severity failure,
and proving this at runtime without performance loss is hard. *Claimed:* a runtime
monitor asserts the combiner's output never exceeds a bound **independently proved** by a
machine-checked theorem (one hard failure bounds the score regardless of other passes);
the receipt attests the proved severity-gating.

**#06 — Adversarial-Verifier Duality + VTS Sensitivity.** *Field:* telemetry/evidence
verification. *Problem:* operators cannot tell which failing check most depressed a
score, or how much repair is needed to recover. *Claimed:* a per-check **sensitivity
table** computed during scoring — gradients for passing checks, counterfactual "lift
factors" for failing ones — bound to machine-checked theorems about the impact of
repairing specific failures.

**#07 — Legal Citation Round-Trip (LCRA).** *Field:* integrity for automated legal
analysis. *Problem:* citation drift/tampering — a citation looks valid but no longer
matches the corpus or the query that produced it. *Claimed:* a compact keyed tag per
citation binding {run-query hash, corpus document ID, retrieval-time passage-body hash}
into an **ordered chain**; a verifier recomputes the chain to detect corpus changes or
query mismatch.

**#08 — Platt Calibration Formal Bounds.** *Field:* confidence estimation for AI
verification engines. *Problem:* raw AI confidence is poorly calibrated and may not
respond predictably to audit findings. *Claimed:* a multi-pass pipeline that applies
rule-based caps (findings can only lower confidence) then a sigmoidal (Platt) transform
fit offline — with **machine-checked** monotonicity, boundedness, and conservatism.

**#09 — Verified AI Confidence Certification.** *Field:* formal assurance of AI
confidence pipelines (DARPA-rigor). *Problem:* confidence outputs are asserted, not
proved. *Claimed:* a **domain-agnostic protocol** binding a confidence pipeline to a
machine-checked **parent-theorem library** proving the composition of caps and
calibration stays in [0,1], is monotone, and is strictly conservative — issued as a
formally-verified confidence **certificate**.

**#10 — Truth Sequence Cohort Fitness.** *Field:* evaluation of recruiter outreach
campaigns. *Problem:* quantifying the *worthiness* of outreach sequences across cohorts
of different sizes and timeframes. *Claimed:* a size-normalized fitness score
**Ω = (1/N)·Σ(Φ_W·R·Ψ_B·δ_A)** over an outreach ledger — worthy-evidence cell fraction,
exponential recency decay, behavior-cost reciprocal, and a binary reply indicator.

**#11 — Verifiable Compliance Bundle.** *Field:* integrity + selective disclosure for
verification runs. *Problem:* sharing proof of a run can leak privileged data or be
reordered/tampered. *Claimed:* commit six fixed run artifacts under a **domain-separated**
hash-tree root with **selective disclosure** of non-privileged leaves via Merkle
inclusion proofs, plus a per-run transparency chain. *Honest scope:* Merkle trees and
hash chains are **classical** and are not claimed — the invention is the **combination**
(fixed six-leaf compliance schema, selective disclosure of exactly the non-privileged
leaves, per-run chain); the construction is **single-writer, tamper-EVIDENT, not
tamper-proof**. The Isabelle theory (`formal/LegalVerify/Compliance_Bundle_Properties.thy`)
is **sorry-free** and was **machine-checked in Isabelle/HOL 2025** while Isabelle was installed
(Isabelle was later removed to keep the deploy image under 8 GiB, so the kernel check is not
re-runnable here, but the source is re-verifiable); its **structural core** (CB1 binding, CB2
selective-disclosure soundness, CB3 chain edit/reorder/genesis detection) is additionally
**machine-checked in-environment by the Z3 SMT solver** (`scripts/src/check-smt-bundle.ts`,
`proofs:smt`, unsat-of-negation under the same collision-resistance injectivity axioms, each
obligation also shown falsifiable without them), so its status is **"structural core
machine-checked in Isabelle/HOL (sorry-free) and corroborated in-environment by SMT (Z3), under
the collision-resistance idealization,"** which proves structural binding, not SHA-256 hardness.

**#12 — ARCOS Assurance Case.** *Field:* machine-readable assurance arguments. *Problem:*
arguments authored apart from evidence can be silently edited or transplanted onto more
favorable runs. *Claimed:* a per-run assurance-case **graph** with each node typed
`proved / attested / self-asserted`, reduced to a case-root digest by a fold
**cryptographically seeded from the #11 bundle root** (so the argument cannot be moved
off its evidence).

**#13 — Multi-Agent Consensus Gate.** *Field:* verification of machine-generated answers.
*Problem:* confident outliers distort consensus, and agents can agree on a number while
citing different/wrong authorities. *Claimed:* a deterministic gate that (1) rejects
outliers via MAD-based modified Z-score, (2) requires numeric consensus (CV), (3)
requires categorical citation agreement (Fleiss' κ), and (4) requires a survivor-
conditioned supermajority quorum satisfying **both** the numeric band and accepted-
citation membership.

**#14 — Safety-Floor Action Gate (Guardian Posse Cybersecurity).** *Field:* active
security testing of operational-technology / industrial-control (OT/ICS) networks.
*Problem:* an automated test action can damage live plant if it runs against a fragile or
unclassified asset. *Claimed:* a per-action minimum-safe-level enforced **in-band**, a
**non-overridable fail-closed sentinel** for unclassified assets, passive zone inference,
and separation of the decision engine from a **signed, time-bound** override.

**#15 — Record-Replay-Evaluate Harness (Guardian Posse Cybersecurity).** *Field:*
assurance for nondeterministic AI agents. *Problem:* you cannot trust a determinism claim
you cannot reproduce. *Claimed:* a **replay-measured** determinism score, a **tri-state**
replay-evidence gate (distinguishing *n/a* from *fail*), a **claimed-but-unreplayed →
forced-0** honesty rule, and a self-validating reference executor.

**#16 — Self-Calibrating Trade-Entry Veto (Velocity Capital Growth).** *Field:* governance
of automated trade entries. *Problem:* a veto that blocks setups that would have won
silently destroys return, and that error is normally unobservable. *Claimed:* a white-box
analog veto that, on each suppression, records a **counterfactual shadow** re-priced after
a horizon to recover the would-be P&L, and a **deterministic, hard-bounded,
partially-pinned** self-calibration of the veto's own thresholds from the resulting
precision. *Honest scope:* fail-open; precision is evidence not proof; bounded-calibration
constants are **trade secret** (excluded from the filing).

**#17 — Closed-Loop Guard-Quality Self-Audit (Velocity Capital Growth).** *Field:*
observability of trade-decision guards. *Problem:* systems report trade P&L but not the
quality of their own guards, and such metrics rarely feed back. *Claimed:* a composite
0..1 health score over three heterogeneous pillars (veto precision; quorum-coverage ×
(1 − archived ratio); min(chain-integrity, replay-reproduction)) with an
**insufficient-data exclusion** rule, **feeding the veto-precision pillar back** as #16's
calibration input — guard quality as both observable and actuator.

**#18 — Capability-Aware Quorum + Hysteresis (Velocity Capital Growth).** *Field:*
reconciliation of trading positions against broker state. *Problem:* a single absent
snapshot (transient API gap) can force-close a live position and realize a phantom P&L.
*Claimed:* a **present-dominant, capability-aware** multi-source quorum (absence requires
consensus; membership varies with broker capability) coupled to a **dual count-and-time**
hysteresis gate before the irreversible force-close.

**#19 — 3-D Cylindrical ELS Visualization (Code Witness Academy).** *Field:* visualization
of equidistant letter sequences (ELS) in a character corpus. *Problem:* 2-D grids obscure
the periodic structure of an ELS at a given skip. *Claimed:* map a character string onto an
interactive **cylinder whose circumference equals a selected skip distance**, so that when
width = skip the encoded characters align into a **vertical column**; with auto-set width,
a real-time alignment indicator, and multi-result overlay. *Honest scope:* a visualization
instrument — it asserts nothing about intent, authorship, or any theological claim.

**#20 — Full-Spectrum Skip-Distance Resonance Analysis (Code Witness Academy).** *Field:*
quantitative ELS frequency analysis. *Problem:* per-skip ELS counting across a wide range is
slow under interpreted position loops. *Claimed:* a **vectorized integer-array** method
(outer-sum index matrix) that exhaustively counts a term and its reverse across **all integer
skips** in a range, then detects **ranked local-maximum peaks** and overlays **predefined
significant skip-distance markers**. *Honest scope:* the predefined significant skip values
(the "Sovereign Constants") are **trade secret** and are excluded from the filing — their role
is shown symbolically only; the method claims no theological significance.

**#21 — Multi-Term ELS Convergence-Zone Detector (Code Witness Academy).** *Field:* detection
of regions where multiple ELS terms co-occur. *Problem:* finding where several terms cluster,
without missing a zone or double-counting overlaps. *Claimed:* per-term bidirectional hit
enumeration → an **every-hit-as-anchor sliding window** that records zones meeting a distinct-
term threshold → **centre-distance (W/4) deduplication** → **diversity-then-density** ranking
with a density metric. *Honest scope:* a co-occurrence detector; statistical, not theological.

**#22 — Cascading Multi-Provider AI Hebrew Transliteration (Code Witness Academy).** *Field:*
converting English terms into Biblical-Hebrew consonant strings for ELS search. *Problem:*
single-source transliteration is brittle and can emit non-Hebrew output. *Claimed:* a
**dictionary → multi-AI-provider → rule-based** cascade with a **Hebrew consonant-class
validation gate between stages**, low-temperature reproducibility, and a deterministic
**guaranteed-valid** fallback. *Honest scope:* the novelty is the gated cascade, not the
individual AI calls or the phoneme map.

**#23 — Regulation-Aware Multimodal Outdoor-Area Image Analysis (Arkansas Ducks & Trails).**
*Field:* AI analysis of outdoor-environment photographs. *Problem:* condition-only analyzers
know nothing about whether a user may lawfully be present (season, vehicle type, restricted
zone). *Claimed:* assemble a regulatory context **keyed to named management areas** (motorized
restrictions tied to active-season dates, OHV designation, closures, permits), inject it as a
**mandatory** directive that makes the model **detect and cross-reference visual regulatory
signals** (boundary markers, OHV blazes, closure signage, permit kiosks), and emit regulatory
warnings as **schema-required** fields alongside condition scores, hazards, and a confidence.
*Honest scope:* an **assistive assessment, not a legal determination**; multimodal inference and
schema-constrained decoding are prior art — only the applied combination is claimed.

**#24 — Provenance-Gated Multi-Agent Outdoor-Intelligence System (Arkansas Ducks & Trails).**
*Field:* governing AI location/regulatory outputs. *Problem:* confident fabrication of
coordinates is unsafe and voting agents can agree on a wrong answer. *Claimed:* enforce a fixed
set of **source-verifiability tiers** on every coordinate (refuse to deliver an unsourced one),
a **delivery acceptance gate** that **explicitly discloses failure instead of silently
degrading**, and a **capability-declaration handshake** that routes a query only to agents
declaring the required verification modules. *Honest scope:* the multi-agent **relay is an
accountable dispatch/record layer — it does not re-derive or algebraically prove coordinates**;
a VERIFIED coordinate is only as strong as its bound authoritative source. The Ω integrity score
**shares its algebraic form with #10** and is *not* separately claimed (abstract alone under
§101 — only the concrete delivery-gate use is). No fabricated accuracy statistics; no Sovereign-
Constant values.

**#25 — Offline-First Outdoor Regulation-Intelligence, PWA (Arkansas Ducks & Trails).** *Field:*
mobile software for connectivity-degraded outdoor use. *Problem:* recreationists need accurate
regulation guidance exactly where there is no signal; existing apps cache at most map tiles.
*Claimed:* a service-worker tiered cache that treats **per-area regulation packages as
high-priority, proactively pre-fetched** content bundled with per-trail multi-zoom, multi-provider
tile packages; a dual localStorage/IndexedDB store that also caches **prior-session AI
predictions**; and an **offline regulation-reasoning path** that answers natural-language
compliance questions from the cached regulatory context with no network call. *Honest scope:*
offline answers are only as current as the last pre-fetch and run no new server-grade inference;
service-worker caching is prior art — only the applied combination is claimed.

**#26 — Environmental Context-Weighted AI Outdoor Trip Planning (Arkansas Ducks & Trails).**
*Field:* AI trip planning for outdoor recreation. *Problem:* generic planners ignore the
**compound** effect of environment on equipment, safety, and regulatory windows. *Claimed:* fuse
**five context streams** (temporal, spatial, social, equipment, environmental) under a **defined
weighting schema** that adjusts the recommendation set before delivery; compute
**equipment-specific environmental derating** (conditions → computed performance degradation →
adjusted distance/difficulty); and **map an activity tag to a regulation domain** whose document
set is injected as a **mandatory** prompt section. *Honest scope:* weighting percentages and
derating are design parameters of one implementation; recommendations are advisory; weighted
scoring and RAG are prior art — only the applied combination is claimed.

**#27 — Input-Bound, Protocol-Versioned Cryptographic Receipts for AI-Assisted Records (Guardian
Posse Talent Scout).** *Field:* provenance + tamper-evidence for AI-assisted decisions in a
record-management (CRM/ATS) system. *Problem:* an AI output that drives a business decision
normally carries no durable proof of **which model** produced **what output** from **which
inputs**, hard-fails or silently substitutes when the AI service is down, and enters the system
through ungoverned paths that bypass dedupe/classification/audit. *Claimed:* a **portable receipt
envelope** binding output + producing model/source + an **independent recomputable input digest**
+ a **protocol-version token** in one object, applied as a **uniform cross-cutting layer** so a
party holding the inputs can recompute and verify the output was produced from them, by that
model, under that protocol version, unaltered; a **deterministic fallback** that emits an
**identically-structured** envelope (source/model field distinguishing provenance) so availability
never breaks auditability; **inbound recompute-to-trust** of externally-asserted events; and a
single **governed entry path** that dedupes/merges, computes a compliance-fit score **at entry**,
**receipts that classification**, writes audit rows, gates stage transitions, and consumes the
compliance-fit score as the **highest-weighted** prioritization factor. *Honest scope:* the
receipt proves **integrity and binding, not semantic correctness**; the receipts are **unkeyed
SHA-256** and assume a **trusted store** — **tamper-evident, not tamper-proof** (a keyed/HMAC or
signed variant strengthens it; HMAC is used only for opt-out tokens); the fallback is a **local
computation** that does **not** reproduce or prove the remote model's output; "S144" is a
protocol-version token with no trade-secret constants; relates to #01 (round-trip attestation) and
#11 (compliance bundle) — only the record-management receipt-layer combination is claimed, and the
commodity primitives (SHA-256, canonical JSON, weighted scoring, rule classification, dedupe,
state machines) are prior art.

**#28 — Attestation Composition Algebra / "Trust Monoid" (Guardian Posse / Kojie.Works — synthesis
of #01–#27).** *Field:* composing many independent attestation receipts, produced across
heterogeneous subsystems and machines, into one portable, independently-recomputable composite trust
score. *Problem:* ad-hoc combiners (averaging, min/max, rule tables) make the result depend on the
**order** checks arrive in or the **shape** of the aggregation tree, cannot be **recomputed offline**
from the leaves, let a hard failure be **outvoted** ("laundered") by piling on passing checks, and do
not preserve the adversarial-verifier structure once a score is embedded in a larger composite.
*Claimed (the SYSTEM):* each check is a **content-addressed receipt object** carrying a reliability
value, a formal `ε_hard` floor, a weight, a Merkle-leaf hash, and a proof-obligation id, reduced to a
log-domain **accumulator** `(S,W)=(Σ w·ln r, Σ w)` and composed by an **associative, commutative,
unital operator ⊕** that is a **monoid homomorphism**, so the composite is **order- and
fold-shape-independent** and **offline re-derivable** up a **content-addressed Merkle carrier**; a
single floored receipt provably **caps** the composite for any number of passing checks
(**no-laundering**, lifting #05/#02), enforced by a **runtime monitor**; and the **adversarial-verifier
duality** (#06) is **preserved under any passing context**. *Honest scope:* the operator and its
algebraic properties are **deterministic mathematics** and, standing alone, are **§101-ineligible**
under Alice/Mayo — the claims rest on the **system** (receipt objects, Merkle carrier, runtime floor
monitor, offline verifier), not the formula; the accompanying Isabelle theory
(`formal/VeriGate/AttestationAlgebra_Properties.thy`, session `VeriGate_Composition`) is
**sorry-free by construction but NOT kernel-checked** in this environment and **NOT yet in the
honesty gate** — its **first-order arithmetic core** (⊕ monoid laws, accumulator-level
order/grouping independence, no-laundering bound/sign inequalities, duality strict-ordering step) is
**machine-checked in-environment by the Z3 SMT solver** (`scripts/src/check-smt-proofs.ts`,
`proofs:smt`, unsat-of-negation; transcendental exp/ln facts assumed background, inductive
list/tree theorems left to the kernel), so its status is **"arithmetic core machine-checked by SMT
(Z3); full inductive theory formalized, pending independent Isabelle kernel confirmation,"** never
unqualified "machine-checked"; the composite proves **integrity/provenance of the aggregation, not correctness**
of any constituent output, and where leaves are **unkeyed** it is **tamper-evident, not
tamper-proof**; this is a **synthesis** that reuses #02/#06 as its kernel, lifts #05, and depends on
#04/#27 — claims are scoped to the composition layer, and the commodity primitives (SHA-256 / Merkle
hashing, canonical JSON, log-domain weighted geometric mean, monoid/semiring algebra, associative
fold) are prior art.

> **Honest §101 note (applies broadly):** several inventions include a formula or
> metric. A *formula alone* generally does not clear the Alice/Mayo abstract-idea bar —
> the patent posture rests on the **system / apparatus** that computes, gates, attests,
> and receipts, not on the equation in isolation. Drafting reflects that.

---

## 9. Honest disclosure & attestation

This document is a statement of **current capability**, not of fielded performance.

- The products' UIs and the verification spine are **Built** and run today.
- Mathematical properties cited as "proven" are proven **for those properties** in
  Isabelle/HOL; **`sorry`-marked frontier items are not proved** and are labeled.
- Any performance figure derived from synthetic data validates the **pipeline**, not the
  fielded system, and is tagged **[Synthetic]** where it appears in product surfaces.
- The audit chain is **tamper-evident, not tamper-proof**; the keyed-HMAC tier is
  **non-FIPS** and **dormant until keyed**; freshness windows bound **staleness**, not
  replay; **skip ≠ pass.**
- Patents #01–#10 are **filed provisionals awaiting USPTO receipts** — *not* "Patent
  Pending" until a receipt is in hand; #11–#28 are **in preparation**. AtomBeam's
  separate patent estate is **not** part of this portfolio.
- Anything tunable or pre-fielded **may or may not require updates / revision as
  operational data arrives.**

*Guardian Posse, LLC · Verified AI Systems · Kojie family · × Energration ·
Document GP-ARCH-001 Rev A · 2026.*
