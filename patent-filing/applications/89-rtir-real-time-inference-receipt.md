# Non-Provisional Utility Application Packet — #89 Real-Time AI Model Inference Receipt for Per-Inference Accountability Chain

> Source: `inventions/89-rtir-real-time-inference-receipt.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `89-rtir-real-time-inference-receipt-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR PER-INFERENCE ACCOUNTABILITY BINDING IN ARTIFICIAL INTELLIGENCE MODEL DEPLOYMENTS

### Cross-Reference to Related Applications
This application relates to co-pending applications GP-NP-01 (CRTA chain binding),
GP-NP-55 (PCM Compliance Evidence Binding), GP-NP-63 (AAR — Accountability Assignment
Receipt), and GP-NP-64 (CLC — Compliance Lifecycle Chain). Claims the specific per-
inference receipt construction, model version hash binding, and inference-level chain
described herein, which are not claimed in those applications.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to accountability systems for artificial intelligence
model deployments, specifically a cryptographic receipt produced for each individual
inference operation, sealing the model identity, model version, input characteristics, and
output classification into a tamper-evident chain.

**Problem.** AI governance frameworks including EU AI Act Article 13(1)(f) and NIST AI RMF
GOVERN 1.2 require that AI system deployments maintain records sufficient to support
accountability for individual outcomes. Current AI logging practice records inference
requests at the application layer — outside the model serving layer — leaving a gap: the
log record does not prove that the model version that produced the logged output is the model
version that was certified. A model version substitution attack (replacing model V2.1 with
model V1.8 after certification, while logging continues under V2.1) produces application-
layer logs that are indistinguishable from authentic V2.1 logs. No prior system provides a
per-inference cryptographic receipt that binds a hash of the model version to the output
record in a tamper-evident chain.

### Brief Summary of the Invention
A Real-Time Inference Receipt (RTIR) system produces a cryptographic receipt for each
AI model inference operation. The receipt seals the model identifier, a hash of the model
version artifact, a hash of the inference input, the output class or category, a hash of
the confidence distribution, the issuance timestamp, and the preceding RTIR chain tag. The
sealed `modelVersionHash` proves that the model version at inference time was the version
committed to in the receipt — a different model version produces a different hash, causing
the receipt to seal a different version, detectable by comparison to the certified version
hash.

### Brief Description of the Several Views of the Drawing

**FIG. 1** is a data-flow diagram: AI model inference request → RTIR builder receives
modelId, modelVersionHash (SHA-256 of model artifact), inputHash, outputClass,
confidenceHash → computes RTIR-n = HMAC(K, fields) → receipt appended to RTIR chain.

**FIG. 2** is a model-substitution detection diagram: certified model V2.1 has
`modelVersionHash` = H2; substituted model V1.8 has `modelVersionHash` = H1; RTIR receipt
produced under V1.8 seals H1; comparison to certified H2 detects substitution.

### Detailed Description of the Invention

**RTIR tag construction.** Given HMAC key K:

    RTIR-n = HMAC(K, modelId ∥ modelVersionHash ∥ inputHash
                      ∥ outputClass ∥ confidenceHash ∥ issuedAt ∥ prevRtirTag)

where `modelId` identifies the AI model deployment; `modelVersionHash` is the SHA-256
hash of the model artifact (weights file, ONNX graph, or equivalent) computed at load
time; `inputHash` is the SHA-256 hash of the inference input at the model serving layer;
`outputClass` is the discrete output class or category of the inference result;
`confidenceHash` is the SHA-256 hash of the confidence distribution or probability vector;
`issuedAt` is the inference timestamp at the model serving layer; and `prevRtirTag` chains
to the preceding receipt.

**RTIR.1 — Model version binding.** `modelVersionHash` is computed from the model artifact
at load time and sealed into every inference receipt. A substituted model artifact produces
a different hash, sealing a different `modelVersionHash` into subsequent RTIR receipts,
detectable by comparison to the certified model version hash.

**RTIR.2 — Input binding.** `inputHash` seals the input at the model serving layer.
Modification of the input between the application layer and the model serving layer (a
prompt injection or input manipulation attack) changes `inputHash`, diverging the receipt
from any application-layer log record.

**RTIR.3 — Output binding.** `outputClass` and `confidenceHash` seal the inference output
at the serving layer. Post-hoc modification of the inference result changes these fields,
causing the RTIR tag to diverge from the stored value.

**RTIR.4 — Chain completeness.** Every inference in the chain is linked by `prevRtirTag`.
A gap in the inference chain (a request processed without producing a receipt) is detectable
if the chain is externally anchored via AHAC (GP-NP-45) — a missing receipt causes a gap
in the anchor count.

**Best mode.** RTIR receipt produced synchronously at the model serving layer before the
inference response is returned. `modelVersionHash` computed once at model load time and
cached. Chain externally anchored every N inferences.

**Scope limit.** RTIR proves that an inference with the stated model version hash, input
hash, and output class was sealed at the stated time. It does not independently verify
the correctness or fairness of the inference output.

### Claims

**Claim 1.** A computer-implemented system for per-inference accountability binding in an
artificial intelligence deployment, comprising: a model version hash module configured to
compute a cryptographic hash of an AI model artifact at model load time; and a receipt
construction module configured to compute, for each inference operation, a message
authentication code tag over a concatenation comprising a model identifier, the model
version hash, a hash of the inference input, an output class, a hash of the confidence
distribution, an issuance timestamp, and a preceding receipt tag.

**Claim 2.** The system of claim 1, wherein a substitution of a different AI model artifact
after certification is detectable by comparing the model version hash sealed in receipts
produced after substitution to the model version hash sealed in the certified receipt, such
that a different model artifact produces a different hash and seals a different value.

**Claim 3.** The system of claim 1, wherein the inference input hash is computed at the
model serving layer, such that modification of the inference input between the application
layer and the model serving layer changes the sealed input hash.

**Claim 4.** The system of claim 1, wherein the preceding receipt tag chains all inference
receipts in order, such that a gap in the inference chain is detectable by external anchor
comparison.

**Claim 5.** A method for producing a tamper-evident per-inference accountability record
for an AI model, comprising: computing a hash of the model artifact at model load time;
for each inference, computing hashes of the inference input and confidence distribution;
computing a message authentication code over the model identifier, model version hash,
input hash, output class, confidence hash, timestamp, and preceding chain tag; and
persisting the tag as an append-only receipt.

### Abstract of the Disclosure
A Real-Time Inference Receipt (RTIR) system produces a cryptographic receipt for each AI
model inference operation, sealing the model identifier, model version hash, input hash,
output class, confidence hash, and a chain-linking tag. Model version substitution is
detectable by comparing the sealed model version hash to the certified version hash —
a substituted model artifact produces a different hash. Input manipulation is detectable
from input hash divergence. The system provides per-inference accountability at the model
serving layer, addressing the gap between application-layer audit logs and the certified
model version that actually executed the inference.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): RTIR construction data-flow (model load → receipt chain).
**FIG. 2** (Sheet 2): Model-substitution detection (certified H2 vs. substituted H1).
Total: 2 sheets. Suggested publication figure: FIG. 2.

---

## PART C — ADS DATA
- **Title:** CRYPTOGRAPHIC RECEIPT CHAIN SYSTEM FOR PER-INFERENCE ACCOUNTABILITY BINDING IN ARTIFICIAL INTELLIGENCE MODEL DEPLOYMENTS
- **Docket:** GP-NP-89 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific per-inference data structure
  addressing the model substitution attack and prompt injection traceability; not abstract.
- **§103:** AI inference logging exists. HMAC chains exist. The novel combination:
  `modelVersionHash` (from model artifact, not from a config string) bound into every
  inference receipt + chain-link producing substitution detectability is not in prior AI
  logging literature.
- **KSR:** modelVersionHash as a cryptographic commitment to the actual model artifact +
  per-inference HMAC chain + input hash at serving layer + confidence hash binding is a
  non-obvious combination producing a non-predictable accountability capability.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 13(1)(f) (information on training data) — NPL
- NIST AI RMF 1.0 GOVERN 1.2 — NPL
- NIST AI 100-1 (AI Risk Management Framework) §5.1 — NPL
- GP prior disclosures: GP-NP-01, GP-NP-45, GP-NP-55, GP-NP-63, GP-NP-64 — NPL
