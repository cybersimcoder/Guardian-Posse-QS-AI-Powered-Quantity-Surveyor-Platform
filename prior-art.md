# Prior Art Disclosure — Verified AI Systems Composite Verification Pipeline

**Inventor:** Kojie Collins
**Assignee:** Guardian Posse, LLC · Kansas City, KS
**Conception date:** on or before 2026-05-28 (this document)
**Reduction to practice:** ongoing in this repository; first deployed instance at https://kojie.works
**Document purpose:** Public defensive disclosure. Establishes prior art so that no third party may later obtain a patent on the system described below. Guardian Posse, LLC retains all rights to file its own patent applications claiming priority to this date.

---

## Field of the Invention

A system and method for producing cryptographically-receipted, regulatory-grade verified outputs from large language models (LLMs), targeted at engineering, compliance, and regulated-industry workflows where AI hallucinations carry legal, safety, or financial consequence.

## Background — what is known in the art

The following components are pre-existing public knowledge and are NOT claimed:

- **Modified Z-score outlier rejection**, |Mᵢ| > 3.5 threshold — Iglewicz, B. & Hoaglin, D.C. (1993), *How to Detect and Handle Outliers*, ASQC Quality Press.
- **Fleiss' kappa inter-rater agreement** — Fleiss, J.L. (1971), *Measuring nominal scale agreement among many raters*, Psych. Bulletin 76(5).
- **Landis & Koch interpretation bands** for kappa — Landis, J.R. & Koch, G.G. (1977), *The measurement of observer agreement for categorical data*, Biometrics 33(1).
- **SHA-256 cryptographic hash function** — NIST FIPS 180-4 (2015).
- **Hash-chained records** (Merkle / linked-hash structures) — Merkle, R. (1979); blockchain literature 2008-present.
- **Multi-LLM ensembling / "LLM as a judge"** — broadly published 2023-2026.
- **Configuration Management discipline** — EIA-649C; CMII Institute (Vince Guess, 13 Principles); ASME NQA-1 Req.3.
- **Regulatory frameworks cited**: 10 CFR 50.59, 10 CFR 73.54, 10 CFR 20, 10 CFR 173.431/.435, NUREG-1575 (MARSSIM), NIST CSF 2.0, IEC 62443-3-3, NIST AI RMF, NIST SP 800-52, NIST SP 800-92, DOE O 413.3B, EIA-748-D.

## What is novel and disclosed here

The novel contribution is the **specific composite pipeline** that takes a user query in a regulated engineering domain and produces a verified, cryptographically-receipted, citation-bound output. The pipeline:

### Step 1 — Sanitized prompt construction
Apply prompt-injection defenses (pattern-matching against known injection signatures, structural normalization, audit logging of detected attempts) before any LLM dispatch.

### Step 2 — Independent multi-LLM dispatch
Submit the sanitized prompt to **n ≥ 3 (typically n = 4) independent LLMs from different vendors** running on different hardware and trained on different corpora, with no shared inference state. Current canonical set: xAI Grok Vision, OpenAI GPT-4o Vision, Google Gemini 2.5 Flash Vision, Anthropic Claude Sonnet Vision.

### Step 3 — Numerical consensus gate
For each numerical field in the responses, compute weighted mean μ and standard deviation σ. **Gate: coefficient of variation CV = σ/μ ≤ 1.0%**. Failing the gate halts the pipeline and returns an explicit `consensus_failure` outcome — never a silent fallback to the loudest agent.

### Step 4 — Outlier rejection gate
Compute Modified Z-score for each agent's response: Mᵢ = 0.6745 × (xᵢ − x̃) / MAD. **Gate: |Mᵢ| > 3.5 ⇒ reject that agent's vote**. Re-run Step 3 on the surviving votes.

### Step 5 — Citation agreement gate
For categorical / citation-bearing fields (e.g. "which regulation governs this answer"), compute **Fleiss' kappa across all n agents**. **Gate: κ ≥ 0.75** (Landis-Koch "substantial agreement"). Failing the gate halts the pipeline and returns `citation_disagreement`.

### Step 6 — Vote quorum gate
**Gate: surviving agreeing votes ≥ ⌈3n/4⌉**. For n = 4, this means ≥ 3 surviving agents must converge.

### Step 7 — sha256-chained receipt emission
For every passing answer, emit a JSON receipt containing:
```
{
  "query_received":    sha256(query || timestamp_in),
  "prompt_construction": sha256(sanitized_prompt || prompt_version || parent="query_received"),
  "agent_votes":       sha256(JSON(agent_responses) || parent="prompt_construction"),
  "verified_output":   sha256(consensus_value || citations || gates_passed || parent="agent_votes")
}
```
Each block contains its `parent` hash, creating a tamper-evident chain. Receipts are persisted to durable storage and surfaced in the UI at `/audit-trail`.

### Step 8 — Named regulatory citation per gate
Each gate result is annotated with the citing regulation(s) that justify its inclusion in the audit chain (e.g. CV gate → NIST AI RMF MEASURE 2.5; outlier gate → Iglewicz 1993; κ gate → Fleiss 1971 + Landis-Koch 1977; sha256 chain → NIST FIPS 180-4 + EIA-649C; quorum gate → NQA-1 Req.3 independent verification principle; full chain admissibility → 10 CFR 50.59 design-basis defensibility).

### Step 9 — Self-application ("eat your own dogfood")
The system maintains its own CMII configuration baseline (project, software repositories, spec CIs, approved baselines) using the same vault that customers use. A public `/trust` page surfaces the live self-baseline + framework-applied-to-self scores (NIST CSF 2.0 tier, IEC 62443 SL, NIST AI RMF GOVERN/MAP/MEASURE/MANAGE, 10 CFR 73.54 CDA self-screen).

### Step 10 — No silent fallback
Any gate failure produces an explicit, named failure mode. The system never returns a "best guess" when a gate fails. This is a deliberate design choice for regulatory defensibility and distinguishes the system from common LLM products.

## Specific implementation evidence

Public deployed implementation: **https://kojie.works**
- `/math-verification` — documents Steps 3-6 with worked DCGL example
- `/audit-trail` — documents Step 7 with live hash-chain receipts
- `/trust` — documents Step 9 with live self-baseline
- `/about` — documents inventor + thesis
- Per-page `VerificationBar` strip — pulsing teal `VERIFIED AI · 4× agent consensus · CV ≤ 1.0% · Fleiss' κ ≥ 0.75 · sha256 receipted`

Public source-of-record commits (this repository), each timestamped and hash-anchored:
- Sweep 28 (CMII Vault) — establishes self-CM substrate
- Sweep 29 (Platform Self-CM) — Project #3 with `FBL-PLATFORM-SWEEP28` + `PBL-PLATFORM-SWEEP28` baselines
- Sweep 30 (CMII Circular-Logic Wiring) — change-authority + audit + EVM↔CMII bridges
- Sweep 30.1 (DB-level integrity + audit-trail UI)
- Checkpoint commit `3adf513b…` dated 2026-05-28

## Brand marks (assertion of common-law use, basis for forthcoming USPTO filings)

The following marks are in commercial use by Guardian Posse, LLC as of the date of this document. Trademark applications (ITU basis) to be filed with USPTO:

- **Verified AI Systems™** (Class 042 — SaaS / Class 009 — software)
- **Worthy Lattice™**
- **sovereign144™**
- **Truth Algorithm™**
- **Guardian QS™**

## Publication evidence

- **Source commit:** `a3940410fa8f9da9e62c8a097390a96974913296`
- **Commit date:** 2026-05-28T20:38:53Z
- **Canonical URL:** https://kojie.works/kojie-tools/legal/prior-art
- **Mirror artifact:** `/prior-art.md` (this repository, root)
- **Publisher:** Guardian Posse, LLC

## Intended legal effect of this disclosure

Publication of this document is intended to constitute a **dated public disclosure** available as prior art under **35 U.S.C. § 102(a)(1)**. To the extent a later-filed third-party patent application claims any element of the composite pipeline of Steps 1-10 above, this disclosure may be cited as anticipating or rendering obvious those claims, subject to ordinary patentability analysis (full-claim-element anticipation under § 102 and obviousness under § 103).

Guardian Posse, LLC, as the originator of this disclosure, preserves the **one-year inventor-disclosure grace period** of **35 U.S.C. § 102(b)(1)(A)**. Any provisional or non-provisional patent application filed by Guardian Posse, LLC within twelve (12) months of the publication date will claim priority to the filing date of that application, not to this publication.

Nothing herein constitutes legal advice; readers should consult qualified patent counsel.

---

_End of disclosure._
