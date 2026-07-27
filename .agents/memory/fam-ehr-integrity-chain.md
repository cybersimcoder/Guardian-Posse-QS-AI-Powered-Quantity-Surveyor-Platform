---
name: FAM-EHR Electronic Health Record Integrity Chain
description: GP-#1338–#1343; EHR note integrity receipts binding notes to sensor chain heads; /ehr-chain in guardian-qs Clinical Intelligence sidebar section.
---

# FAM-EHR Electronic Health Record Integrity Chain

**Why:** EHR notes are the legal record of every clinical event but were never bound to the sensor receipts (CIED/CGM/BCI/PSY/SFX) that produced the clinical findings. FAM-EHR makes the note itself the attestation foundation.

## GP numbers
- GP-#1338 EHRNC-CR — Note Creation Receipt (note_body_hash + author_npi_hash + sensor_coverage_score + prevEhrncTag)
- GP-#1339 EHRSC-CR — Structured Data Consistency Receipt (ICD-10/RxNorm vs attested sensor sources)
- GP-#1340 EHRCO-CR — Co-Signature Attestation Receipt (note_hash_at_cosign_time proves no post-sign edits)
- GP-#1341 EHRAM-CR — Amendment Audit Receipt (chains back to original EHRNC-CR; litigation_hold_active gate)
- GP-#1342 EHRTX-CR — Care Transition Receipt (episode Merkle root over all receipt chain heads)
- GP-#1343 EHRSD-CR — Sovereignty Declaration (patient-portable tri-signed root)

**Next free GP:** #1344

## Location
- Page: `artifacts/guardian-qs/src/pages/EhrChain.tsx`
- Route: `/ehr-chain` in `App.tsx`
- Sidebar: "Clinical Intelligence" section in `Sidebar.tsx` (color: orange)

## Color palette
Teal (`#14b8a6`) primary — distinct from FAM-SFX orange.

## How to apply
When building the next chain in the medical device / clinical hierarchy, start from GP-#1344 and add to the Clinical Intelligence sidebar group.
