# Invention Disclosure — Verified Legal AI: Replay-Identity & Grounded Verdict Contract

## 1. Title
Reproducible AI-answer verification binding a run's identity to its effective
configuration, with a grounded-citation verdict derivation and calibrated
confidence.

## 2. Status
Stage: disclosure-ready. (Mirror `STATUS.md`.)

## 3. Inventor(s) & assignee
- Inventor(s): James Michael Collins
- Conception date: 2026-06-20
- Assignee: Guardian Posse, LLC (confirm assignment)

## 4. Field of the invention
Verification, reproducibility, and confidence calibration of large-language-model
answers in a regulated domain (legal Q&A).

## 5. Background / problem
LLM answers are non-deterministic and hard to audit. Two needs are unmet by raw
LLM output: (1) a **reproducible identity** for a given run so the same question
under the same effective configuration can be recognized and replayed — robust to
later changes in global defaults; and (2) a **defensible verdict** that does not
simply trust a model's self-reported confidence but reflects whether cited
authority is real, good law, and grounded in retrieved passages.

## 6. Summary of the invention
A run is identified by a **content hash over the effective configuration actually
used** — the question, jurisdiction, engine/model id, the specific prompt
versions, and the effective sampling temperatures — so the identity is pinned to
the run's real settings, not to module defaults that may drift. The model's raw
confidence is **recalibrated** against a golden set via Platt scaling, and is
**capped** when an agent fails or "bad law" is cited. A **verdict**
(verified / caveated / abstained) is then derived from the calibrated confidence
together with agent pass/fail status and grounded-citation / bad-law signals —
not from confidence alone.

## 7. Detailed description (the actual method)

**(a) Replay-identity input hash** — `services/legalVerifyEngine.ts`,
`computeInputHash`:
```
inputHash = SHA-256( Canonical({
   question, jurisdiction,
   engineVersion, modelId,
   draftPromptVersion, verifyPromptVersion,
   draftTemperature, verifyTemperature
}) )
```
Crucially the hash includes the **effective** prompt versions and temperatures
used for that run, so it reflects the actual configuration and is immune to later
changes in global defaults. (See memory note: replay identity must be pinned to a
run's stored effective config, never module defaults.)

**(b) Confidence calibration** — `services/legalVerifyCalibration.ts`
(`calibrateConfidence`) using Platt scaling from `services/plattCalibration.ts`
(`plattPredict`): `p = σ(A·x + B)`, with a numerically-stable sigmoid. Applied
only when the fit is trustworthy (`MIN_SAMPLES = 20`, `MIN_POSITIVES = 3`).
Output: calibrated value + basis string (source, n, positives).

**(c) Verdict contract** — `services/legalVerifyContract.ts`:
- Confidence caps (pre-derivation, `applyConfidenceCaps`): agent failure caps at
  84; cited "bad law" caps at 80.
- Bad-law detection: regex
  `/overrul|reversed|vacat|set aside|superseded|inoperative|repealed|abrogat|depublish/i`.
- Grounding: a citation is "grounded" when its normalized authority matches a
  retrieved passage's title/citation.
- Verdict derivation (`deriveVerdict`):
  - confidence < 50 → `abstained`
  - confidence < 85, OR any agent status ≠ pass, OR any bad-law citation → `caveated`
  - else (≥ 85 AND all agents pass AND no bad law) → `verified`

## 8. Example embodiment
A user asks a jurisdiction-specific question. The engine drafts + verifies, cites
a case the verifier flags as "reversed" → bad-law cap applies (≤ 80) and the
bad-law signal forces `caveated` even though the model reported 95% confidence.
The run's `inputHash` (bound to the exact prompt versions and temperatures used)
lets the identical run be recognized/replayed later regardless of subsequent
default changes.

## 9. Candidate claims (DRAFT — for attorney to refine)
**Independent (method):** A method for verifying a generated answer, comprising:
generating an answer and citations using a configuration; computing a
reproducible identifier for the run as a content hash over a canonical
serialization of the question, jurisdiction, and the **effective** configuration
actually used, including prompt versions and sampling temperatures; recalibrating
a raw confidence to a calibrated confidence using a fitted logistic transform
applied only when the fit satisfies minimum-sample thresholds; capping the
confidence upon detection of an unresolved verification agent or a cited
authority matching a disfavored-treatment pattern; and deriving a verdict from
the calibrated, capped confidence together with verification-agent status and a
grounding determination between cited authorities and retrieved passages.

**Dependent:** wherein the identifier excludes module-default values not used by
the run; wherein the logistic transform is Platt scaling with the stated minimum
samples/positives; wherein the disfavored-treatment pattern includes overruled /
reversed / vacated / superseded / repealed; wherein grounding requires a
normalized match between a citation's authority and a retrieved passage.

## 10. Novelty — what is believed new
Binding a generated-answer run's **identity to its stored effective configuration
(prompt versions + temperatures)** for deterministic replay recognition, combined
with a verdict that is gated by agent status, bad-law treatment, and
citation-grounding rather than by self-reported confidence — and with confidence
calibration applied only above trust thresholds.

## 11. Known / suspected prior art to discuss with counsel
Platt scaling (Platt 1999) — known and NOT claimed alone; content-addressed
hashing / memoization; RAG citation grounding / attribution; LLM
self-consistency / verifier-model patterns; prompt/version pinning. Attorney to
assess the specific effective-config-bound identity + grounded verdict combination.

## 12. Enablement & best mode
Fully enabled by the cited source. Best mode: SHA-256 over canonical JSON of the
listed effective fields; Platt calibration gated at n≥20, positives≥3; caps 84
(agent fail) / 80 (bad law); verdict thresholds 50 / 85.

## 13. Drawings needed
- Flow: draft → verify agents → citation grounding/bad-law → caps → calibration →
  verdict.
- Diagram of the input-hash field set (effective config vs. defaults).

## 14. Public disclosure log (bar-date critical)

| Date | Event | What was disclosed | Disclosed by |
|---|---|---|---|
| 2026-06-20 | Method described in this disclosure document, committed to the Guardian Posse / Energration monorepo and deployed to the public Replit environment. The Verified Legal AI site (`/verified-legal-ai`) describes the verification/verdict approach. | Replay-identity inputHash construction, 4-agent dual-pass verification, grounded-verdict contract | James Michael Collins |

**Bar date notice:** The one-year grace period under 35 U.S.C. § 102(b)(1)(B) begins **2026-06-20**. A U.S. non-provisional application must be filed by **2027-06-20** to preserve domestic rights. Consult counsel immediately for PCT/international coverage.

## 15. Honest scope limits
Platt scaling is prior art and is not claimed alone. The engine answers general
questions of law; mapping to specifics is authored, not derived. The audit
hash-chain / keyed-HMAC / external-anchor subsystem (`lib/audit-*`) is largely
standard tamper-evidence (certificate-transparency-like) and is documented
separately; it is not claimed here as novel on its own, though counsel may
consider its binding to the verification run.
