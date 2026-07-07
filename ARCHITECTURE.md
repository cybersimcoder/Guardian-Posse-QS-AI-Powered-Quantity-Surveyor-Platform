# Architecture & Ecosystem — Guardian Posse™ Verified AI Systems

> **Guardian Posse™ · Verified AI Systems · Kojie.Works**
> Classification: **Unclassified // Internal** · Document No. **GP-ARCH-001** · Revision **B**
> Issued **2026-06-27** · Revised **2026-07-07** · Status **Living document (prototype platform)**
> Inventor of record across the IP estate: **James Michael Collins** · Assignee: **Guardian Posse, LLC**

This is our answer to *"what is this supposed to look like?"* It is the companion piece to any
third-party architecture overview: same rigor, our ecosystem, our methodology, our patents.
It is written in our house voice — **strict honesty as the posture.** Every capability below
is tagged with what it actually is, so the document is defensible line by line.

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

## 1. Overview — Guardian Posse™ "Truth Verified"

**Guardian Posse™ Verified AI Systems** (Guardian Posse, LLC / Kojie.Works) is a
**multi-artifact pnpm monorepo** that ships a family of regulated-domain products on one
shared spine. The Guardian Posse™ brand stands for a single, non-negotiable commitment:

> **A result you can re-derive > a result you have to believe.**

The spine is a methodology we call **Truth Verified**: a regulated calculation, a legal
claim, a candidate score, or a telemetry payload is never trusted because a model emitted
it — it is trusted because it has been **math-gated, cryptographically receipted, and made
re-derivable** by a party who did not produce it.

Three properties propagate from the spine into every Guardian Posse™ product:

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

## 2. STRICT-HONESTY as the Guardian Posse™ branding methodology

Most platforms brand on *outcomes*. Guardian Posse™ brands on **provenance of outcomes.**
The visual and technical promise is identical everywhere — same severity palette, same
receipt language, same disclosure articles — so a reader who learns to read one product can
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
                         ┌────────────────────────────────────────────────────┐
   Browser / Edge ─────► │  Guardian Posse™ Web Artifacts (path-routed)        │
   device               │  verified-legal-ai · atombeam-grid (NeurPac C2) ·   │
                         │  kojie-talent-scout · autospec · kojie-tools ·      │
                         │  guardian-qs                                         │
                         └──────────────────────┬─────────────────────────────┘
                                                │  typed API client (@workspace/api-client-react)
                                                ▼
                         ┌────────────────────────────────────────────────────┐
   Verification Core ──► │  api-server (the Guardian Posse™ Verification Oracle)│
                         │   • VeriGate two-tier edge + core verification      │
                         │   • PCM composition gate (PCM-I → PCM-XIV)          │
                         │   • NeurPac C2 session + CRTA chain                 │
                         │   • multi-agent consensus method                    │
                         │   • calibration + grounding-gated verdict           │
                         │   • zero-egress enclave + keyed audit chain         │
                         └──────────────────────┬─────────────────────────────┘
                                                ▼
              ┌──────────────┬──────────────┬──────────────────────────────────┐
              │ Postgres     │ Audit hash-  │ Formal proofs (Isabelle/HOL,      │
              │ (@workspace/ │ chain / WORM │ CryptHOL) — out-of-band assurance │
              │  db)         │              │ + Z3 SMT in-environment checks    │
              └──────────────┴──────────────┴──────────────────────────────────┘
```

### 3.1 Monorepo structure **[Built]**

A `pnpm` workspace. Shared logic lives in `lib/` and is consumed by products in
`artifacts/`. Notable shared packages:

- `lib/brand-tokens` — the locked Guardian Posse™ palette, type scale, and accessibility tokens (§2.1).
- `lib/api-spec` / `lib/api-zod` / `lib/api-client-react` — one OpenAPI contract,
  Zod-validated, codegen'd into a typed React client. The wire shape is single-sourced.
- `lib/verifier-signing` — the **canonical signed bytes** for verifier receipts live
  here as a pure module (no crypto primitive); server and browser each layer their own
  verify primitive over the *same* builder, so the two sides cannot drift.
- `lib/verigate-contract` / `lib/verigate-edge` — the VeriGate edge verification gate
  contract and its deterministic edge implementation, including the PCM composition
  primitives (`codewordTag`, `sha256hex`, `hmacSha256hex`).
- `lib/db` — the Postgres schema and access layer.

Each web artifact is **path-routed** (e.g. `/talent-scout`, `/legal`, `/autospec`) and
binds to an assigned `PORT`. New work belongs in an existing artifact only when it is the
same product; otherwise it is a new artifact.

### 3.2 The Verification Oracle — `api-server` **[Built]**

The api-server is the **Guardian Posse™ Verification Oracle**: the common backend that
hosts the VeriGate verification engine, the PCM gate, the NeurPac C2 session manager,
the consensus method, calibration, and audit persistence. It boots **listen-first**
(bind the port in a tiny bootstrap before evaluating the heavy module graph) so the
platform's autoscale health checks see a live port during slow init — a hard-won
deployment invariant, not an accident.

### 3.3 VeriGate two-tier verification **[Built]**

1. **Edge fast-path** — a deterministic gate runs on the device or in the browser and
   emits a sub-second verdict and a content-addressable CRTA receipt (#01–#02). No
   central authority required for the fast verdict.
2. **Core deep-check** — the Verification Oracle re-derives the result from the source
   payload, runs the multi-agent consensus method (§3.4), applies calibration and the
   grounding-gated verdict (inventions #04, #08), and writes the audit receipt.

### 3.4 Multi-agent consensus — method vs. formalization

The core routes a question to **independent frontier models** and combines answers through
a deterministic gate that (a) rejects outliers via a MAD-based modified Z-score, (b)
requires numeric consensus (coefficient of variation), (c) requires *categorical citation
agreement* (Fleiss' κ), and (d) requires a supermajority quorum satisfying both the
numeric band **and** accepted-citation membership.

- The consensus **mechanism and the gate math** are **[Built]**.
- The full **Consensus Gate** as a claimed construction is **invention #13**, whose
  application is currently **in preparation** (§8). We describe the method as built and
  the patent as preparing — not the other way around.
- The Guardian Posse™ relay / "multi-agent" narrative is **framing**; only the VeriGate
  edge gate and the legal verification gate actually **re-derive**. We never claim the
  relay re-derives.

### 3.5 Zero-egress enclave + keyed audit chain **[Built, honest scope]**

- The audit log is a **hash-chain**: each record binds the prior record's MAC, so the
  stream is *tamper-evident* — but it is **single-writer** (the enclave process only)
  and an anchor is only as sound as the store it is anchored to (WORM).
  We say *tamper-evident*, never *tamper-proof*.
- The keyed-HMAC integrity tier is **dormant until keyed** (activates only when the
  signing key is supplied) and is **non-FIPS**.
- The ingest freshness window is a **staleness bound, not an anti-replay guarantee.**
- **skip ≠ pass.** A skipped check is reported as skipped, never silently as a pass.

### 3.6 Formal proofs — out-of-band assurance **[Built, with a labeled frontier]**

Mathematical properties of the trust score and the confidence pipeline are proved in
**Isabelle/HOL (with CryptHOL)**: boundedness, monotonicity, conservatism, and the
severity-gating theorem. The PCM composition properties (§3.7) add fourteen additional
machine-checked gate properties. Honest scope:

- The **core theorems are proved** and asserted at runtime via the OPM monitor (#05).
- The **PCM composition theorems** are proved in Isabelle as named lemmas per
  PCM-IX through PCM-XIV (see §3.7 and the NeurPac sessions).
- A small number of **`sorry` placeholders mark the research frontier** ("Leap A / B")
  — explicitly *not* proved and labeled as such.
- Isabelle is **not in the deploy image** (size limit); the committed `proofs:check`
  gate runs a **loud, source-audit-only PASS** by default and fails closed if asked to
  assert proofs it cannot run.
- The **first-order arithmetic core** of the Trust Monoid (#28) and the Verifiable
  Compliance Bundle (#11) are additionally **machine-checked in-environment by Z3 SMT**
  (`proofs:smt`), each obligation shown falsifiable without the axioms.

### 3.7 VeriGate PCM Composition Layer **[Built]**

VeriGate's CRTA chain is implemented on top of a **fourteen-innovation Phase-Change
Memory (PCM) composition stack**. Each PCM innovation is a named, Isabelle-proved
property of the codec-gate interaction. They are organized in three tiers:

**Tier 1 — Primitive innovations (PCM-I through PCM-VIII):**

| ID | Name | Tagline |
| :- | :--- | :------ |
| PCM-I | Wear Oracle | Phase-change cell fatigue tracking; preemptive pattern clone before failure |
| PCM-II | Phase Coherence | KWW stretched-exponential forget gate (`f = exp(−(Δt/τ)^β)`) |
| PCM-III | Dual-Port Isolation | Silicon-enforced R⊥W; eliminates read-disturb failure mode |
| PCM-IV | PUF Key | Fabrication-variance CRTA seed; non-extractable via any software interface |
| PCM-V | Evolution Engine | Residual-triggered per-pattern centroid update (trigger when ‖res‖/N > 0.35) |
| PCM-VI | Norm Binding | Hamming weight bound into CRTA tag; closes the cross-block replay gap |
| PCM-VII | Analog Codec | MLC resistance interpolation; 32-level quantization per cell |
| PCM-VIII | Geodesic Tiles | Voronoi partition on S³ quaternion sphere for kinematic telemetry |

**Tier 2 — Proved two-primitive compositions (PCM-IX through PCM-XII):**

| ID | Name | Composition | Isabelle lemma |
| :- | :--- | :---------- | :------------- |
| PCM-IX | Wear-Gated Evolution | I × V | `pcm_ix_wear_gate` — wear excludes patterns from centroid election |
| PCM-X | Temporal Norm Gate | II × VI | `pcm_x_threshold_antitone` — idle time tightens norm admission budget |
| PCM-XI | PUF-Keyed Evolution | IV × V | `pcm_xi_evo_chain_sequential` — codebook evolution events non-repudiable under device PUF key |
| PCM-XII | Wear-Coherent Phase Gate | I × II | `pcm_xii_gate_tightens` — wear narrows the KWW coherence window for stressed cells |

**Tier 3 — NeurPac C2 innovations (PCM-XIII and PCM-XIV):**

| ID | Name | Description |
| :- | :--- | :---------- |
| PCM-XIII | Adversarial NORM Drift Detection | Rolling 20-frame NORM slope; alert when slope > 0.5 NORM/frame; detects adversarial pattern injection before a threshold-crossing event |
| PCM-XIV | Biometric-Bound PUF Evolution | Browser IKI capture → consistency gate (≥10 keystrokes, κ ≥ 0.5) → `deriveBiometricPUFKey = HMAC(biomHash, basePUFKey)`; embeds operator identity into CRTA material without transmitting raw biometrics |

The entire PCM-I through PCM-XIV stack runs **browser-side** (pure TypeScript via
`lib/verigate-contract`) and **server-side** (api-server NeurPac C2 route). The live
CRTA ticker on the NeurPac How-It-Works page demonstrates real browser-side PCM composition
cycling through all fourteen innovations in real time. **[Built]**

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

---

## 5. The Guardian Posse™ platforms (products)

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
- **Purpose:** VeriGate / CRTA applied to grid/telemetry compaction — a partner-facing
  specification — now incorporating the full NeurPac PCM stack (see §5.8).
- **Value proposition:** Modernize backhaul without trusting the device blindly:
  decoded payloads carry a keyed round-trip attestation and a weighted-reliability
  Trust Score with a content-addressable, formal-property receipt. The same artifact
  hosts the live NeurPac C2 demo for DARPA program review.
- **Target user:** utilities, UAS/drone ops, embedded engineers.
- **Truth Verified:** CRTA (#01) and the VeriGate two-tier trust score (#02) are
  **Guardian Posse™ IP**. PCM compositions (#29–#33 via PCM-XIII/XIV) extend the
  attestation to operator-biometric binding and adversarial drift detection. **[Built]**
- **Honesty boundary:** AtomBeam is a **separate company**; their *compaction* patent
  estate is **theirs**, not ours. This document's portfolio (§8) is **only** Guardian
  Posse, LLC.

### 5.3 Kojie Talent Scout — `/talent-scout`
- **Purpose:** Discipline-calibrated technical recruiting with an auditable match.
- **Value proposition:** A match score you can defend — a six-cell behavioral-evidence
  rubric (BEM) with a *non-inferable* cell reserved for human interview, dual-granularity
  feedback learning, and an integrated adverse-impact gate that runs *before* a score is
  emitted.
- **Target user:** recruiters, engineering managers.
- **Truth Verified:** BEM calibrated matching (#03) and the Truth-Sequence cohort
  fitness metric Ω (#10). **[Built]** Honest scope: Ω's formula is *proven* to have its
  stated form; the formula alone does not clear 35 U.S.C. §101 — the patent is on the *system*.
- The public **Job Board** (`/jobs`) is open; browsing requires no sign-in.

### 5.4 AutoSpec — Automation Engineering Calculators — `/autospec`
- **Purpose:** Deterministic specification of VFDs, process safety (LOPA), and
  instrumentation.
- **Value proposition:** Regulated numbers coded directly from the standards
  (IEC 61511, IEEE 519, …) — models assist, but never *generate* the regulated value.
- **Target user:** I&C engineers, automation leads. **[Built]**

### 5.5 Kojie AI — Nuclear Decommissioning Tools — `/kojie-tools`
- **Purpose:** A large library of validated engineering calculators (nuclear, electrical,
  HVAC, project controls, and more).
- **Value proposition:** Free, validated, **math-gated** outputs stamped with SHA-256
  receipts — a reproducible audit trail per calculation.
- **Target user:** field engineers, project controls. **[Built]**

### 5.6 Guardian Posse QS — `/` (guardian-qs)
- **Purpose:** Nuclear D&D and MARSSIM survey management — "audit-ready by construction."
- **Value proposition:** MARSSIM-native gates, AI-vision consensus for field photos, and
  FSS reports tied to a Merkle-rooted evidence bundle.
- **Target user:** decommissioning managers, RP technicians, NRC-facing reviewers.
  **[Built]**

### 5.7 API Server — the Verification Oracle — (api-server)
- The shared backend described in §3.2–§3.7. Not a product surface; the spine that
  makes the products' verification claims true. **[Built]**

### 5.8 NeurPac C2 — DARPA Swarm C2 Demo — `/atombeam-grid/neurpac-c2` **[Built]**
- **Purpose:** A live demonstration platform built for DARPA HR001125S0013 program review,
  showing the full PCM-I through PCM-XIV VeriGate stack in a command-and-control context.
- **Value proposition:** Every encode/decode cycle produces a CRTA-receipted, PCM-annotated
  frame with a named innovation tag, session epoch binding, and a KWW phase gate that
  enforces realistic inter-frame timing. The demo is air-gap capable — the offline C2
  verifier bundle (`/verify-c2-bundle.html`) re-derives receipts in a standalone HTML file
  with no network dependency.
- **Target user:** DARPA program managers, C2 systems engineers, security evaluators.
- **Key capabilities (all Built):**
  - **Session epoch binding** — each session gets a CRTA-chained epoch tag; frames
    outside the session are cryptographically rejected.
  - **KWW phase gate** — inter-frame timing enforced by the PCM-II stretched-exponential
    gate; too-fast or too-slow frames return `REJECTED`.
  - **PCM-XIII NORM drift detection** — rolling 20-frame NORM slope; adversarial pattern
    injection triggers an alert before any threshold-crossing event.
  - **PCM-XIV biometric PUF binding** — operator inter-keystroke interval (IKI) captured
    in the browser, consistency-gated, and folded into the PUF key derivation; raw
    biometrics never transmitted.
  - **Cross-node CRTA consensus** (invention #31) — Merkle root over N node CRTA tags;
    M-of-N quorum required before a swarm command is approved.
  - **Rules-of-Engagement auto-compliance** (invention #32) — three deterministic ROE
    rules (threat threshold, altitude floor, link-rate floor); a BLOCK is non-overrideable
    by evidence weight.
  - **Leap A online seeding** (invention #33) — 20-frame qualifying threshold seeds
    top-K=10 codebook patterns from live operational data, not synthetic.
  - **Offline C2 verifier bundle** — standalone HTML/JS, no server dependency; re-derives
    session CRTA receipts and PCM gate decisions from a downloaded session export.
- **Honest scope:** The demo runs on surrogate telemetry (non-classified). The biometric
  PUF key is derived from browser IKI, not from silicon fabrication variance — the
  silicon variant is the DARPA target hardware. The KWW gate proves temporal consistency,
  not physical liveness.

---

## 6. Technology stack

- **Languages / runtime:** TypeScript / Node.js across server and web.
- **Web:** React + Vite per artifact; wouter routing under a per-artifact base path;
  framer-motion; a locked Guardian Posse™ design-token system (`lib/brand-tokens`).
- **API contract:** OpenAPI → Zod → typed React client (single-sourced wire shape).
- **Data:** PostgreSQL (`@workspace/db`); audit hash-chain with WORM anchoring.
- **Crypto:** SHA-256 content addressing; keyed-HMAC integrity tier (dormant until
  keyed; non-FIPS); a shared canonical signing-bytes module for verifier receipts; PCM
  composition primitives in `lib/verigate-contract` (pure TypeScript, runs browser and
  server).
- **Formal methods:** Isabelle/HOL + CryptHOL (out-of-band; not in the deploy image);
  Z3 SMT (WebAssembly, in-environment) for arithmetic-core machine-checks (`proofs:smt`).
- **AI:** frontier models via the Replit AI integrations proxy (OpenAI / Anthropic /
  Gemini / OpenRouter) for *assistive* drafting and the consensus method — never on the
  verdict hot path.
- **Build / deploy:** pnpm workspace; path-routed artifacts; listen-first autoscale
  deploys with explicit health paths.

---

## 7. Validation & assurance pipeline **[Built]**

The repository is protected by named checks that run as workflows / CI gates:
`test` (api-server CI — 578 tests), `enclave-egress`, `enclave-typecheck`,
`enclave-monitor`, `offline-verifier` (112 tests across 6 suites), `verifier-integrity`
(36 tests), `proofs` (source-audit gate, sorry-free check), `proofs-smt` (Z3
arithmetic-core machine-checks for #11 and #28), and `security` (dependency audit).

The dependency-audit baseline is treated as **tracked debt, not a safety claim**; the
proofs gate is **fail-closed**; the enclave egress test asserts the zero-egress boundary.
These gates are how "Truth Verified" stays true as the code changes.

---

## 8. Patent portfolio — Guardian Posse, LLC

**Inventor:** James Michael Collins · **Assignee:** Guardian Posse, LLC ·
**Conception:** 2026-06-20 · **§102(b) bar date:** 2027-06-20.

### 8.1 Honest filing status — read this first

We display only what the record supports. The stage ladder is
`preparing → submitted → pending → granted`:

- **submitted** ⇒ public label **"Patent application filed 2026-06-22"** — provisional
  filed, **awaiting the USPTO filing receipt.**
- **pending** ⇒ label **"Patent Pending"** — shown **only after** a filing receipt is
  in hand and the application number is recorded.
- We are currently at **submitted** for #01–#10 and **preparing** for #11–#33.
  We do **not** display "Patent Pending" yet, and we do **not** claim any grant.

Plan of record: prosecute as **non-provisional utility applications**
(35 U.S.C. §111(a), *pro se* via USPTO Patent Center). For **#01–#10**, the
non-provisional may claim §119(e) benefit of its provisional **only if** filed within
12 months of that provisional (by ~2027-06-22). **#11–#33 have no provisional** and
stand on their own filing dates; **#13** is tracked as a non-provisional in preparation,
the rest (#11–#12, #14–#33) as provisionals in preparation. This is the *intended path* —
it may or may not require revision as filing proceeds.

### 8.2 The 33 inventions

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
| 28 | Attestation Composition Algebra / "Trust Monoid" — order-independent composition of content-addressed attestation receipts (synthesis of #01–#27; Guardian Posse / Kojie.Works) | preparing | provisional | — |
| 29 | PCM-XIV Biometric-Bound PUF Evolution — operator IKI-derived biometric hash gated into CRTA PUF key derivation (NeurPac C2 / VeriGate) | preparing | provisional | — |
| 30 | PCM-XIII Adversarial NORM Drift Detection — rolling Hamming-weight slope adversarial-injection alert (NeurPac C2 / VeriGate) | preparing | provisional | — |
| 31 | Cross-Node CRTA Consensus for Swarm C2 — Merkle root over N node CRTA tags, M-of-N quorum (NeurPac C2) | preparing | provisional | — |
| 32 | Rules-of-Engagement Auto-Compliance Gate — deterministic, non-overrideable ROE enforcement over a trust-scored C2 verdict (NeurPac C2) | preparing | provisional | — |
| 33 | Leap A Online Codebook Seeding — operational-data-seeded codebook initialization gate with mission-readiness flag (NeurPac C2) | preparing | provisional | — |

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
tamper-proof**. Its **structural core** (CB1 binding, CB2 selective-disclosure soundness,
CB3 chain edit/reorder/genesis detection) is **machine-checked in-environment by Z3 SMT**
(`proofs:smt`, unsat-of-negation, each obligation also shown falsifiable without the
axioms).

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
security testing of OT/ICS networks. *Problem:* an automated test action can damage live
plant if it runs against a fragile or unclassified asset. *Claimed:* a per-action
minimum-safe-level enforced **in-band**, a **non-overridable fail-closed sentinel** for
unclassified assets, passive zone inference, and separation of the decision engine from a
**signed, time-bound** override.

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
quality of their own guards. *Claimed:* a composite 0..1 health score over three
heterogeneous pillars (veto precision; quorum-coverage × (1 − archived ratio);
min(chain-integrity, replay-reproduction)) with an **insufficient-data exclusion** rule,
**feeding the veto-precision pillar back** as #16's calibration input.

**#18 — Capability-Aware Quorum + Hysteresis (Velocity Capital Growth).** *Field:*
reconciliation of trading positions against broker state. *Problem:* a single absent
snapshot can force-close a live position. *Claimed:* a **present-dominant, capability-aware**
multi-source quorum coupled to a **dual count-and-time** hysteresis gate before the
irreversible force-close.

**#19 — 3-D Cylindrical ELS Visualization (Code Witness Academy).** *Field:* visualization
of equidistant letter sequences. *Problem:* 2-D grids obscure the periodic structure of
an ELS at a given skip. *Claimed:* map a character string onto an interactive **cylinder
whose circumference equals a selected skip distance**. *Honest scope:* a visualization
instrument — asserts nothing about intent, authorship, or any theological claim.

**#20 — Full-Spectrum Skip-Distance Resonance Analysis (Code Witness Academy).** *Field:*
quantitative ELS frequency analysis. *Claimed:* a **vectorized integer-array** method
(outer-sum index matrix) that exhaustively counts a term and its reverse across **all
integer skips** in a range, detecting ranked local-maximum peaks and overlaying predefined
significant skip-distance markers. *Honest scope:* predefined significant skip values are
**trade secret**; the method claims no theological significance.

**#21 — Multi-Term ELS Convergence-Zone Detector (Code Witness Academy).** *Field:*
detection of regions where multiple ELS terms co-occur. *Claimed:* per-term bidirectional
hit enumeration → **every-hit-as-anchor sliding window** → **centre-distance (W/4)
deduplication** → **diversity-then-density** ranking. *Honest scope:* statistical, not
theological.

**#22 — Cascading Multi-Provider AI Hebrew Transliteration (Code Witness Academy).**
*Field:* converting English terms into Biblical-Hebrew consonant strings. *Claimed:* a
**dictionary → multi-AI-provider → rule-based** cascade with a **Hebrew consonant-class
validation gate between stages**, low-temperature reproducibility, and a deterministic
**guaranteed-valid** fallback. *Honest scope:* the novelty is the gated cascade, not the
individual AI calls.

**#23 — Regulation-Aware Multimodal Outdoor-Area Image Analysis (Arkansas Ducks & Trails).**
*Claimed:* assemble a regulatory context keyed to named management areas, inject it as a
**mandatory** directive that makes the model **detect and cross-reference visual regulatory
signals**, and emit regulatory warnings as **schema-required** fields. *Honest scope:*
assistive assessment, not a legal determination.

**#24 — Provenance-Gated Multi-Agent Outdoor-Intelligence System (Arkansas Ducks & Trails).**
*Claimed:* enforce **source-verifiability tiers** on every coordinate; a **delivery
acceptance gate** that **explicitly discloses failure** instead of silently degrading; a
**capability-declaration handshake** routing a query only to agents declaring required
verification modules. *Honest scope:* the relay is an accountable dispatch/record layer
— it does not re-derive or algebraically prove coordinates.

**#25 — Offline-First Outdoor Regulation-Intelligence, PWA (Arkansas Ducks & Trails).**
*Claimed:* a service-worker tiered cache treating **per-area regulation packages as
high-priority, proactively pre-fetched** content; dual localStorage/IndexedDB store also
caching **prior-session AI predictions**; an **offline regulation-reasoning path** with
no network call. *Honest scope:* offline answers are only as current as the last
pre-fetch.

**#26 — Environmental Context-Weighted AI Outdoor Trip Planning (Arkansas Ducks & Trails).**
*Claimed:* fuse **five context streams** under a **defined weighting schema** that adjusts
the recommendation set; compute **equipment-specific environmental derating**; and **map
an activity tag to a regulation domain** whose document set is injected as a mandatory
prompt section. *Honest scope:* recommendations are advisory.

**#27 — Input-Bound, Protocol-Versioned Cryptographic Receipts for AI-Assisted Records
(Guardian Posse Talent Scout).** *Claimed:* a **portable receipt envelope** binding output
+ producing model/source + an **independent recomputable input digest** + a
**protocol-version token**; a **deterministic fallback** emitting an identically-structured
envelope; **inbound recompute-to-trust** of externally-asserted events; and a single
**governed entry path** that dedupes/merges, computes a compliance-fit score **at entry**,
**receipts that classification**, and gates stage transitions. *Honest scope:* proves
integrity and binding, not semantic correctness; tamper-evident, not tamper-proof.

**#28 — Attestation Composition Algebra / "Trust Monoid" (Guardian Posse / Kojie.Works —
synthesis of #01–#27).** *Field:* composing many independent attestation receipts into one
portable, independently-recomputable composite trust score. *Claimed (the SYSTEM):* each
check is a **content-addressed receipt object** reduced to a log-domain **accumulator**
`(S,W)=(Σ w·ln r, Σ w)` composed by an **associative, commutative, unital operator ⊕**
that is a **monoid homomorphism** (order- and fold-shape-independent); a single floored
receipt provably **caps** the composite for any number of passing checks
(**no-laundering**); and the **adversarial-verifier duality** (#06) is **preserved under
any passing context**. *Honest scope:* the operator and its algebraic properties are
§101-ineligible standing alone — the claims rest on the **system**. Its first-order
arithmetic core is **machine-checked in-environment by Z3 SMT** (`proofs:smt`);
transcendental exp/ln facts assumed; inductive list/tree theorems left to the Isabelle
kernel.

**#29 — PCM-XIV Biometric-Bound PUF Evolution (NeurPac C2 / VeriGate).** *Field:*
operator-identity binding in C2 attestation chains. *Problem:* a stolen or cloned device
key cannot be distinguished from the legitimate operator at the CRTA level, because
fabrication-variance PUF keys do not bind *who* is operating the device — only *which
device* is present. *Claimed:* capture operator inter-keystroke interval (IKI) in the
browser; apply a **biometric consistency gate** (requires ≥10 keystrokes and
inter-sample consistency κ ≥ 0.5); derive a session-local key
`k_bio = HMAC(biometricHash, basePUFKey)`; embed this key as the CRTA material for the
session — the attestation chain then binds operator typing identity into every CRTA tag.
Raw biometric data is **never transmitted**; only the derived hash participates in key
derivation. *Honest scope:* the biometric key is derived from IKI, a **behavioral**
signal, not a physiological one; the gate proves consistency, not liveness; silicon PUF
variant (device fabrication variance) is the target hardware — the browser implementation
is the software surrogate for DARPA demo purposes.

**#30 — PCM-XIII Adversarial NORM Drift Detection (NeurPac C2 / VeriGate).** *Field:*
detection of adversarial pattern injection in compressed telemetry streams. *Problem:*
a single-frame Hamming-weight threshold cannot detect a slowly ramping adversarial
injection — an attacker who incrementally shifts the norm distribution can stay below
any per-frame alert level indefinitely. *Claimed:* maintain a **rolling 20-frame window**
of Hamming weight norms; compute a **linear slope** over the window using a least-squares
estimator; emit an alert when slope exceeds **0.5 NORM/frame** — detecting the ramp
profile before any individual frame crosses a threshold. *Honest scope:* the threshold
(0.5 NORM/frame) and window size (20) are design parameters of this implementation;
the invention is the **temporal-slope signal and its gate**, not specific threshold values.

**#31 — Cross-Node CRTA Consensus for Swarm C2.** *Field:* multi-node command
authentication in unmanned swarm C2. *Problem:* a single-node CRTA receipt can be spoofed
if one swarm node is compromised; there is no mechanism to require that a command was
independently verified by a quorum of physically separate nodes with distinct keys.
*Claimed:* each participating node independently produces a CRTA tag for a received command
payload; a coordinator receives N node tags, computes a **Merkle root** over the ordered
set, and approves the command only when M of N tags are present and each individually
passes its own CRTA gate — a **quorum-authenticated Merkle receipt** that cannot be forged
without compromising M nodes. *Honest scope:* the Merkle structure and M-of-N quorum are
classical primitives; the novelty is the **per-node CRTA pre-authentication before
aggregation**, closing the "one compromised node approves for all" gap.

**#32 — Rules-of-Engagement Auto-Compliance Gate (NeurPac C2).** *Field:* deterministic
kill-chain compliance in AI-assisted C2 systems. *Problem:* a trust score derived from
behavioral evidence can, in principle, be high enough to authorize an action that violates
a standing rule of engagement — the evidence combiner has no concept of non-negotiable
constraints. *Claimed:* three deterministic ROE rules — ROE-1 (threat score > 0.80),
ROE-2 (altitude < 500 m), ROE-3 (link rate < 6 Hz) — evaluated as a separate,
non-outvoteable gate; a BLOCK verdict from any rule **overrides the trust-scored verdict
to REJECTED**, regardless of evidence weight; the ROE check runs *before* the trust score
is considered by downstream logic. *Honest scope:* the three rules and thresholds are
implementation parameters for this demonstration; the invention is the **non-overrideable
pre-emption architecture** (ROE check as a separate fail-closed gate that precedes the
evidence combiner), not the specific rule values.

**#33 — Leap A Online Codebook Seeding (NeurPac C2).** *Field:* operational initialization
of learning codebooks from live C2 telemetry. *Problem:* codebook pre-training on
synthetic data produces a codebook that may not reflect the actual operational distribution
of the deployed mission — and there is no mechanism to continuously verify that the
codebook has been seeded from *actual* operational frames before mission-critical operation
begins. *Claimed:* a **seeding gate** that monitors an accumulator of qualifying
operational frames; asserts a mission-readiness flag **only after** the accumulator reaches
a threshold (SEED_THRESHOLD = 20 frames); returns the top-K = 10 most-frequent patterns as
candidate seed entries via `missionSeedStatus()`; and **refuses to assert readiness** on
synthetic or surrogate data — the readiness flag is a cryptographically-gated claim that
the codebook has been initialized from live operational experience. *Honest scope:* the
threshold and top-K values are implementation parameters; the **research frontier item
"Leap A"** (online codebook learning from operational data) is the broader research
program; this invention is the **seeding gate** — the mechanism that provides the
mission-readiness precondition — not the full Leap A learning algorithm.

> **Honest §101 note (applies broadly):** several inventions include a formula or
> metric. A *formula alone* generally does not clear the Alice/Mayo abstract-idea bar —
> the patent posture rests on the **system / apparatus** that computes, gates, attests,
> and receipts, not on the equation in isolation. Drafting reflects that.

---

## 9. Honest disclosure & attestation

This document is a statement of **current capability**, not of fielded performance.

- The products' UIs and the verification spine are **Built** and run today.
- The **VeriGate PCM-I through PCM-XIV stack** runs live in both the browser and the
  api-server; the NeurPac C2 demo platform exercises all fourteen innovations in real
  time with CRTA-receipted frames.
- Mathematical properties cited as "proven" are proven **for those properties** in
  Isabelle/HOL; **`sorry`-marked frontier items (Leap A/B) are not proved** and are labeled.
- Any performance figure derived from synthetic data validates the **pipeline**, not the
  fielded system, and is tagged **[Synthetic]** where it appears.
- The NeurPac C2 demo runs on **surrogate telemetry** (non-classified); the biometric PUF
  uses browser IKI as the software surrogate for silicon fabrication variance.
- The audit chain is **tamper-evident, not tamper-proof**; the keyed-HMAC tier is
  **non-FIPS** and **dormant until keyed**; freshness windows bound **staleness**, not
  replay; **skip ≠ pass.**
- Patents #01–#10 are **filed provisionals awaiting USPTO receipts** — *not* "Patent
  Pending" until a receipt is in hand; #11–#33 are **in preparation**. AtomBeam's
  separate patent estate is **not** part of this portfolio.
- Anything tunable or pre-fielded **may or may not require updates / revision as
  operational data arrives.**

*Guardian Posse™, LLC · Verified AI Systems · Kojie family · × Energration ·
NeurPac C2 DARPA Demo · Document GP-ARCH-001 Rev B · 2026-07-07.*
