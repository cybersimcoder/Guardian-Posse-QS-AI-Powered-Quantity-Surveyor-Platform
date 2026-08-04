# Non-Provisional Utility Application Packet — #64 Compliance Lifecycle Chain Binding AI Evidence and Human Oversight into a Single Chain of Custody

> Source: `inventions/64-clc-compliance-lifecycle-chain.md`. Honesty rules per `_TEMPLATE.md`.

## Filing checklist
- [ ] PART A specification finalized
- [ ] PART B drawings drafted — `64-clc-compliance-lifecycle-chain-drawings.pdf` (2 sheets)
- [ ] PART C ADS data entered; declaration signed; fees paid; receipt saved

---

## PART A — SPECIFICATION

### Title of the Invention
CROSS-CHAIN COMPOSITION RECEIPT FOR BINDING AI COMPLIANCE EVIDENCE AND HUMAN OVERSIGHT DECISIONS INTO A TAMPER-EVIDENT CHAIN OF CUSTODY

### Cross-Reference to Related Applications
This application depends on co-pending application GP-NP-55 (PCM Compliance Evidence
Binding, PCEB) for the automated evidence chain and GP-NP-61 (Human Oversight Receipt, HOR)
for the human decision chain. Claims the specific composition mechanism and temporal ordering
proof described herein.

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to audit systems for AI compliance, specifically
cryptographic binding of two independent hash-chained streams — automated compliance evidence
and human oversight decisions — into a single chain-of-custody receipt.

**Problem.** AI compliance audit frameworks require proof of two distinct facts: (1) what
the AI system decided, based on what evidence (automated chain), and (2) what a human
reviewer decided after examining that evidence (human oversight chain). These two facts are
currently recorded in separate, unlinked systems. No prior technical mechanism establishes
a tamper-evident record proving temporal ordering: that the human reviewer saw the
AI-generated evidence before making their decision, rather than after the fact. Without this
link, an adversary could substitute a different evidence set retroactively or claim the human
decision was made at a time it was not.

### Brief Summary of the Invention
A Compliance Lifecycle Chain (CLC) receipt seals, in a single HMAC tag, the run identifier,
the root hash of the automated compliance evidence bundle (PCEB chain head), the HMAC tag
of the human oversight decision (HOR tag) and its serial number, the issuance timestamp, and
the preceding CLC tag. The construction proves temporal ordering: the HOR tag was sealed
before the CLC receipt, and the PCEB chain head was the state of the evidence at HOR issuance
time. Altering either the evidence bundle or the human decision causes the CLC tag to diverge.

### Brief Description of the Several Views of the Drawing
**FIG. 1** is a composition diagram: PCEB chain (automated evidence) produces bundleRoot at
time T1 → human reviewer receives bundle at T1 → HOR produced at T2 (T2 ≥ T1) sealing
decision → CLC built at T3 (T3 ≥ T2) sealing both bundleRoot and horTag → single CLC receipt.

**FIG. 2** is a tamper scenario diagram showing two attacks: (a) evidence substitution after
HOR — changes bundleRoot → CLC tag diverges; (b) backdated HOR — horSerial mismatch with
HOR chain ordering → detectable.

### Detailed Description of the Invention

**CLC tag construction.** Given key K:

    CLC-n = HMAC(K, runId ∥ bundleRoot ∥ horTag ∥ horSerial ∥ issuedAt ∥ prevClcTag)

where `runId` is the AI inference run identifier; `bundleRoot` is the SHA-256 root hash of
the PCEB compliance evidence bundle at the time the human reviewer received it; `horTag` is
the HOR-m tag from the HOR chain, sealing the reviewer's decision; `horSerial` is the serial
number m of that HOR receipt; `issuedAt` is the CLC issuance timestamp (which must be ≥ the
HOR issuance timestamp); and `prevClcTag` chains to the preceding CLC receipt.

**Temporal ordering property.** The HOR receipt is produced at time T_HOR. The CLC receipt
is produced at time T_CLC ≥ T_HOR. The CLC binds horTag, which was produced at T_HOR and
seals the reviewer's decision. An auditor who verifies the HOR tag independently confirms the
decision was sealed before the CLC. Because bundleRoot is also sealed in the CLC, the
auditor can verify that the evidence bundle available to the reviewer at T_HOR matched the
bundle sealed in CLC.

**Attack resistance.** (a) Evidence substitution: if the evidence bundle is replaced after
the HOR was issued, the new bundleRoot differs from the one sealed in the CLC, causing CLC
divergence. (b) Backdated HOR: a forged HOR-m' would have a different tag than the genuine
HOR-m, causing the CLC to diverge. (c) CLC fabrication: requires knowledge of K.

**Chain-of-custody property.** The sequence of CLC receipts for an AI deployment forms a
tamper-evident ledger of compliance decisions, each binding both the automated evidence state
and the human oversight state at the time of each compliance event.

**Best mode.** CLC issued as a closing receipt after each compliance review cycle. CLC chain
externally checkpointed via AHAC (GP-NP-45). Keys in environment variables, not database.

**Scope limit.** CLC does not verify the correctness of the automated evidence or the
quality of the human decision. It proves that the two records were linked at the stated time.

### Claims

**Claim 1.** A computer-implemented system for producing a tamper-evident compliance
chain-of-custody receipt, comprising: a receipt construction module configured to compute a
message authentication code tag over a concatenation comprising a run identifier, a root
hash of an automated compliance evidence bundle, a human oversight decision receipt tag, a
serial number of the human oversight receipt, an issuance timestamp, and a preceding chain
tag; and a store configured to persist each receipt, such that substitution of the evidence
bundle or the human decision causes the computed tag to diverge from the stored tag.

**Claim 2.** The system of claim 1, wherein the human oversight decision receipt tag is
produced by a Human Oversight Receipt system that seals, in a prior step, the reviewer
decision and its basis into a separate hash-chained receipt, and the compliance chain-of-
custody receipt binds that prior tag, establishing a temporal ordering between the automated
evidence and the human decision.

**Claim 3.** The system of claim 1, wherein the root hash of the automated compliance
evidence bundle is the chain head of a compliance evidence binding receipt system that seals
AI inference outputs, such that substitution of the AI outputs changes the root hash and
causes the compliance chain-of-custody tag to diverge.

**Claim 4.** A method for producing a tamper-evident record establishing that a human
reviewer decision was made in response to a specific automated AI compliance evidence bundle,
comprising: obtaining the root hash of the evidence bundle presented to the reviewer;
obtaining the tamper-evident receipt tag of the reviewer's decision; computing a message
authentication code over those two values together with a run identifier, timestamp, and
preceding chain tag; and persisting the tag as an append-only receipt.

### Abstract of the Disclosure
A Compliance Lifecycle Chain (CLC) receipt cryptographically binds, in a single HMAC tag,
an automated AI compliance evidence bundle root hash and a human oversight decision receipt
tag. The construction establishes a tamper-evident chain-of-custody record proving that the
human reviewer's decision was made in response to the specific evidence bundle — not a
different or later-substituted bundle. Altering either the evidence or the decision causes
the CLC tag to diverge, detectable by recomputation. The CLC addresses audit requirements
for AI governance frameworks that mandate a verifiable link between automated evidence
generation and human oversight.

---

## PART B — DRAWINGS
**FIG. 1** (Sheet 1): CLC composition diagram (PCEB → HOR → CLC).
**FIG. 2** (Sheet 2): Tamper-scenario diagram (evidence substitution + backdated HOR).
Total: 2 sheets. Suggested publication figure: FIG. 1.

---

## PART C — ADS DATA
- **Title:** CROSS-CHAIN COMPOSITION RECEIPT FOR BINDING AI COMPLIANCE EVIDENCE AND HUMAN OVERSIGHT DECISIONS INTO A TAMPER-EVIDENT CHAIN OF CUSTODY
- **Docket:** GP-NP-64 · **Inventor:** James Michael Collins · **Entity:** Micro entity
- **Domestic benefit:** Not applicable
- **Drawing sheets:** 2 · **Suggested figure:** FIG. 1

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD *(prosecution support — do not file)*
- **§101:** Practical application — produces a specific chain-of-custody data structure
  solving the evidence-substitution and backdating problems; not an abstract idea.
- **§103:** No prior art known binding two independent CRTA-style chains into a single
  composition receipt with temporal ordering proof. Each chain individually exists; the
  specific cross-chain composition with bundleRoot + horTag + horSerial is novel.
- **KSR:** The combination of cross-chain binding + temporal ordering + divergence on either
  chain alteration is a non-obvious technical effect not achievable by combining the two
  individual chain systems without this specific receipt.

---

## PART E — IDS REFERENCES
- EU Regulation 2024/1689 (EU AI Act) Art. 9, 17, 22 — NPL
- NIST AI RMF 1.0 GOVERN 5.2, MANAGE 2.4 — NPL
- ISO/IEC 42001:2023 §9.1 — NPL
- GP prior disclosures: GP-NP-01, GP-NP-28, GP-NP-55, GP-NP-61 — NPL
