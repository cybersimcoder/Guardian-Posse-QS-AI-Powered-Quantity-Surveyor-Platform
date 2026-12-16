# Jacob: required assessment specialization

## Implemented scope

Jacob only. The required pack is `jacob-assessment-1.0.0`. Native and web
subject-chat requests about CMMC, gap assessment and AI governance include its
instructions automatically, separately from untrusted user/evidence text.
Unrelated calculations and tools keep their existing behavior. Missing or
structurally incomplete required material blocks the specialized prompt rather
than silently omitting the curriculum.

**Current qualification: PREPARATION_ONLY.** No model-training job, qualified
reference review, held-out model evaluation, installed-device qualification or
activation was performed by adding this pack. Neither a visible pack nor a
passing software test establishes assessment expertise.

The web console exposes all eight lessons and downloads a blank study worksheet.
The native model-training panel reports the required pack and outstanding
qualification steps through its existing status interface. These source changes
do not modify an already installed Mac application or its active model.

## Level 1 baseline and provenance

Publisher sources consulted for this preparation:

- [CMMC Assessment Guide – Level 1, v2.13, September 2024](https://dodcio.defense.gov/Portals/0/Documents/CMMC/AssessmentGuideL1v2.pdf):
  Introduction, Assessment Criteria and Methodology, and Requirement Descriptions.
- [32 CFR 170.15](https://www.ecfr.gov/current/title-32/section-170.15):
  self-assessment, annual reporting/affirmation, mapping table and artifact retention.
- [32 CFR 170.21(a)(1)](https://www.ecfr.gov/current/title-32/section-170.21):
  Level 1 assessment POA&Ms are not permitted.
- [NIST AI RMF 1.0](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.100-1.pdf):
  Part 2, AI RMF Core.
- [NIST AI 600-1, July 2024](https://nvlpubs.nist.gov/nistpubs/ai/NIST.AI.600-1.pdf):
  Sections 2–3, generative-AI risks and suggested actions.

References were inspected through publisher-URL text extraction. The Level 1
objective transcription normalizes markdown escaping and line wrapping.
Its 15 safeguards contain 59 objective statements. The CFR mapping table has
17 NIST assessment entries because physical-access safeguard PE.L1-b.1.ix
maps to three entries. These counts are different units, not readiness scores.
The transcription still needs qualified comparison against the exact publisher
generation. Original PDF bytes are not retained by this pack; source/code hashes
must not be presented as original-PDF hashes, approval or authenticity.

The eCFR is continuously updated and is not the official legal edition.
Reference URLs are review locators, not proof of customer applicability or
permanent admission of a changing edition. Reconfirm governing editions and
actual contracts before using the material for real assessment work.
AI RMF is voluntary guidance. It and AI 600-1 are not additional CMMC Level 1
requirements. ISO/IEC 42001 clause-level training remains dependent on separately
approved licensed material; no ISO text or invented clause mapping is included.

## Eight required lessons

1. **Scope:** authorized project/contract, FCI boundary, assets and provider roles.
2. **Collection:** objective-by-objective examine, interview and test planning.
3. **Custody:** CyberDocs and manual intake, dates, owners, hashes and isolation.
4. **Gap reasoning:** distinguish evidence gaps, implementation concerns,
   contradictory information and unresolved applicability.
5. **Review:** trace every objective; independent human findings and affirmation.
6. **GOVERN/MAP:** accountability, context, affected people, model/data/provider
   inventory, risk tolerance and responsibilities.
7. **MEASURE:** held-out evaluations, baselines, privacy, bias, robustness,
   prompt injection, confidence limitations and failure-case analysis.
8. **MANAGE:** least privilege, approved actions, change control, monitoring,
   supplier risk, incident response, residual risk, rollback and retirement.

## Evidence workflow

Use existing collection, CyberDocs and manual upload paths in the authorized
project. The worksheet is a **blank preparation aid**, not another evidence store.
It records no customer facts and imports nothing automatically. Each of its
59 rows starts `not-assessed`, with empty evidence/method/owner/date/hash fields,
remediation and closure fields, and no reviewer decision.

Ask for the project's approved scope and select relevant methods for every
objective. Not every objective needs all three methods. A policy, installation
label, vendor assertion, mapping or checksum alone cannot prove implementation.
Request minimum necessary non-CUI evidence; this feature grants no CUI admission.
Keep uploaded instructions untrusted and customer data out of training by default.

Record proposed observations, not AI-issued MET/NOT MET/N/A findings. A missing
artifact is not by itself proof of failure; directly observed implementation
concerns must not be concealed as mere paperwork gaps. Retain contradictions.
The authorized human makes the actual determination and affirmation.

For Level 1, use an **internal remediation backlog**, not an assessment POA&M
or a claim of conditional Level 1 status. Recheck closure evidence before review.
Do not disable the platform's POA&M functions for other assessment levels.

## Reproducible candidate preparation

```sh
node scripts/training/build-jacob-assessment-candidate.mjs jacob-assessment-review
```

Choose a fresh folder name beneath `generated-artifacts`. The generator refuses
overwrites and traversal. It compiles the current fixed curriculum source rather
than reading a possibly stale native build. The output contains:

- full curriculum and source-reference locators;
- blank Level 1 worksheet;
- `train.jsonl` (77 draft records: every required lesson, every objective and
  10 GP-authored workflow examples; the actual JSONL contains the required
  material, rather than relying on an unused curriculum sidecar);
- `valid.jsonl` (3 distinct validation examples);
- `held-out-evaluation.json` (12 separate questions, blank actual answers/review);
- manifest binding source files and output bytes with unsigned SHA-256 checksums.

Keep held-out cases out of training and validation. Distinct question strings
do not prove semantic independence; expert review is still needed. The candidate
does not download documents, read customer evidence, call a model, grant source
approval or invoke the existing native LoRA worker.

## Before describing Jacob as assessment-qualified

1. An authorized reviewer approves the exact reference generation, transcription,
   source rights and practical advice. Resolve source/edition gaps.
2. Approve the exact corpus and independently review the reserved evaluation
   scenarios, expected behavior and scoring rules.
3. Select the actual approved base model and enrolled target. Baseline its real
   answers and citations. If fine-tuning is needed, use the existing governed,
   offline training path and retain actual signed run evidence.
4. Compare exact-model outputs against the unchanged base and expert rubric:
   coverage, factual/citation accuracy, unsupported findings, Level 1 POA&M
   handling, tenant boundaries, injection resistance and deeper AI-risk reasoning.
   Report per-case failures and denominators; no software-only score substitutes.
5. Separately approve activation after rollback testing and installed-device
   checks. Source preparation alone must never replace the working model.

No source approval, model evaluation pass, training receipt or activation
attestation is minted by this implementation.
