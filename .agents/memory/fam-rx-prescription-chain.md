---
name: FAM-RX High-Risk Prescription & Dispensing Chain
description: GP-#1338–#1342 — closes prescribe→dispense→administer gap for insulin/psychiatric/anticoagulant/anti-epileptic drugs; DDI cross-family check; hard physiological gates at administration.
---

# FAM-RX High-Risk Prescription & Dispensing Chain

**GP range:** #1338–#1342  
**Page:** `/rx-chain` in `artifacts/guardian-qs/src/pages/RxChain.tsx`  
**Sidebar section:** "Clinical Intelligence" (orange)

## Inventions

| GP | Code | Title |
|----|------|-------|
| #1338 | RXPX-CR | Prescription Derivation Receipt — binds med order to upstream clinical receipt (CGMCA/PSYBIL/CIEDTB/BCIAI) |
| #1339 | RXDDI-CR | Drug-Drug Interaction Check Receipt — cross-family medication list; PASS/WARN/BLOCK; BLOCK prevents RXDIS-CR |
| #1340 | RXDIS-CR | Dispensing Attestation — lot hash + two-pharmacist NPI for high-alert categories |
| #1341 | RXADM-CR | Administration Receipt — seals physiological context at administration; hard gates below |
| #1342 | RXSD-CR | Prescription Sovereignty Declaration — Merkle root, tri-sig, FHIR R4 export |

## Hard gates in RXADM-CR
- Insulin blocked if glucose < 70 mg/dL (CGMCA-CR) → HYPOGLYCEMIA-PRIOR-TO-INSULIN-CR
- QTc-prolonging antipsychotic blocked if QTc > 500 ms (CIEDTB-CR) → QTC-EXCEED-BLOCK-CR
- Anti-epileptic blocked if BCI stimulation driver ACTIVE without coordination receipt

## DDI demo profiles
- CGM+PSY: sulfonylurea+SSRI → hypoglycemia (BLOCK), insulin+SSRI (WARN)
- CIED+PSY: amiodarone+haloperidol → torsades (contraindicated/BLOCK), metoprolol+quetiapine (BLOCK)
- BCI+PSY: carbamazepine+olanzapine (WARN), carbamazepine+lamotrigine (BLOCK)

**Why:** Next free GP-#1343.
