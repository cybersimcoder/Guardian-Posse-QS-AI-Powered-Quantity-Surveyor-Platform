---
name: FAM-GE Governed Evidence Chain
description: VeriGate × Nucleus × GP-RTOS × AI Governer unified into one sensor-to-courtroom chain. Five inventions: VGSC closes pre-capture window, AECC makes verification rigor AI-determined, VRTG proves WHEN verification ran, ACAS auto-generates legal briefs on attacks, NGEV requires 4-of-4 governance layers.
---

# FAM-GE — Governed Evidence Chain

**GP-#689–#693 · PCM-DLXXVI–DLXXX**
**Next free: GP-#694, PCM-DLXXXI**

## Page
- Route: `/governed-evidence-chain`
- Component: `artifacts/atombeam-grid/src/pages/GovernedEvidenceChain.tsx`
- Lib: `artifacts/atombeam-grid/src/lib/nucleusGovernedEvidence.ts`
- Nav: VeriGate → VeriGate Core (last item in that section)

## Inventions

| Abbrev | PCM | GP | Key differentiator |
|--------|-----|----|--------------------|
| VGSC | PCM-DLXXVI    | GP-#689 | Chain starts at RTOS sensor capture task — pre-capture attack window structurally closed |
| AECC | PCM-DLXXVII   | GP-#690 | AI classifies media type BEFORE setting verification thresholds — rigor is AI-determined, not manual |
| VRTG | PCM-DLXXVIII  | GP-#691 | VeriGate verification as GP-RTOS task — proves WHEN (RTOS tick), not just WHAT was verified |
| ACAS | PCM-DLXXIX    | GP-#692 | AI monitors VeriGate chain, auto-generates Nucleus legal brief at detection moment |
| NGEV | PCM-DLXXX     | GP-#693 | 4-of-4 governance layer receipts required — single compromised layer cannot produce valid evidence |

## Key lib exports (nucleusGovernedEvidence.ts)
- `vgscCapture(sensorId, payload, prevTag)` → VgscReceipt — RTOS tick, captureHash, captureDurationUs, vgscTag
- `aeccClassify(payload, vgscHead, prevTag)` → AeccReceipt — mediaClass (5 types), thresholds, confidence, aeccTag
- `vrtgVerify(frameId, payload, thresholds, aeccHead, prevTag)` → VrtgReceipt — task priority, deadline, actualUs, hammingDelta, verificationResult
- `acasSentinel(vrtg, frameHistory, prevTag)` → AcasReceipt — anomalyType, anomalyScore, alertLevel, nucleusBriefHash
- `ngevSeal(evidenceId, {vgsc, aecc, vrtg, acas})` → NgevReceipt — nRequired=4, valid, ngevTag
- `runGovernedEvidenceChain(sensorId, payloadText, frameId)` → GovernedEvidenceResult (full chain)

## Media classes (AECC)
| Class | pHashMaxDelta | gopDepth | chainInterval |
|-------|--------------|---------|---------------|
| courtroom | 4 | 8 | 1 |
| bodycam | 8 | 16 | 2 |
| structural | 6 | 12 | 1 |
| isr | 12 | 24 | 4 |
| surveillance | 16 | 32 | 8 |

## Competitor gap analysis (the trust gaps FAM-GE closes)
- Adobe CAI: upload-time only — no RTOS task, no AI-governed thresholds, no chain anomaly detection
- Axon/TASER BWC: proprietary hash — no CRTA chain, no sensor-to-chain RTOS receipt, no NGEV vault
- EnCase/FTK: post-capture CoC — pre-capture window is an open gap
- AWS/Azure: cloud-managed — cloud dependency at verify time (NGEV needs WebCrypto only)

## Evidence law coverage
- FRE 901/902 — NGEV self-authenticating via WebCrypto (no live GP infra at trial)
- FRE 702 Daubert — AECC receipt proves AI set thresholds BEFORE verification ran
- FRCP Rule 26(f)(3) — NGEV vault ID + period seal is the ESI production record
- FRCP Rule 37 Spoliation — VGSC gap in chain = receipted event, not silent omission
- CJIS §5.4 — VGSC + VRTG + NGEV together satisfy criminal justice audit trail
- NIST SP 800-101 Rev2 — VGSC closes pre-capture window identified as open attack surface

## Strategic differentiators
1. VGSC: the chain starts before ANY human touches the data — at the RTOS capture tick
2. AECC: verification rigor is CONTENT-DRIVEN — the AI's classification is in the evidence record
3. VRTG: timing is PROVEN (RTOS tick receipt), not reconstructed from logs
4. ACAS: attack detection produces court-ready evidence BEFORE human operator is notified
5. NGEV: the 4-of-4 requirement means you'd need to simultaneously compromise VeriGate, RTOS timing, AI classification, AND chain sentinel to produce a fraudulent evidence seal

**Why:** Identified as the "four-way intersection no one has closed" — all prior evidence systems treat integrity, timing, AI governance, and legal chain as separate systems. FAM-GE makes them one unbroken chain from sensor tick to courtroom vault seal.
