---
name: FAM-L1 CMMC Level 1 Evidence Chain
description: 10-receipt FAM-L1 chain (GP-#1055–#1064, PCM-CXXVIII→CXXXVII) covering all 6 CMMC L1 domains; per-practice receipt tags + evidence guides on the readiness page; 21-framework ComplianceHub entry.
---

## Receipt Types

| Receipt    | GP#    | PCM         | Covers                                           |
|------------|--------|-------------|--------------------------------------------------|
| L1AC-CR    | #1055  | CXXVIII     | AC.L1-3.1.1 + 3.1.2 — IAM roster snapshot, role coverage |
| L1IA-CR    | #1056  | CXXIX       | IA.L1-3.5.1 + 3.5.2 — user identifier roster + MFA coverage |
| L1MP-CR    | #1057  | CXXX        | MP.L1-3.8.3 — NIST 800-88 disposal manifest, destruction cert |
| L1PE-CR    | #1058  | CXXXI       | PE.L1-3.10.1/3/4/5 — physical access log, visitor log, device inventory |
| L1SC-CR    | #1059  | CXXXII      | SC.L1-3.13.1 + 3.13.5 — boundary topology, DMZ isolation |
| L1SI-CR    | #1060  | CXXXIII     | SI.L1-3.14.1/2/4/5/6/7 — patch-age, AV, scans, SIEM, anomaly |
| L1SP-CR    | #1061  | CXXXIV      | SPRS attestation package — assembles all 6 domain receipts |
| L1GP-CR    | #1062  | CXXXV       | Gap POAM — auto-POAM from gaps → ZC-PLAN-CR |
| L1AV-CR    | #1063  | CXXXVI      | Annual verification delta — continuity hash from prior year |
| L1SD-CR    | #1064  | CXXXVII     | Summary delivery — closing receipt, full chain-of-custody |

## Next free: GP-#1065, PCM-CXXXVIII

## Practice → Receipt mapping (manual practices get evidenceGuide)

- AC.L1-3.1.1: L1AC-CR (auto / SpiderClaw)
- AC.L1-3.1.2: L1AC-CR (auto / SpiderClaw)
- IA.L1-3.5.1: L1IA-CR (auto / SpiderClaw)
- IA.L1-3.5.2: L1IA-CR (auto / ZeroClaw MFA)
- MP.L1-3.8.3: L1MP-CR (MANUAL — evidenceGuide: NIST 800-88 overwrite/destroy + cert)
- PE.L1-3.10.1: L1PE-CR (MANUAL — evidenceGuide: personnel list + badge log export)
- PE.L1-3.10.3: L1PE-CR (MANUAL — evidenceGuide: visitor log PDF/hash)
- PE.L1-3.10.4: L1PE-CR (MANUAL — evidenceGuide: badge system 90-day retention)
- PE.L1-3.10.5: L1PE-CR (MANUAL — evidenceGuide: key/card inventory quarterly delta)
- SC.L1-3.13.1: L1SC-CR (auto / SpiderClaw)
- SC.L1-3.13.5: L1SC-CR (auto / SpiderClaw)
- SI.L1-3.14.1–7: L1SI-CR (auto / SpiderClaw)

## ComplianceHub entry

- id: `cmmc-l1`, status: `active`, score: 99
- href: `/cmmc-l1-readiness`
- 9-row breakdown: AC 99, IA 99, MP 97, PE 96, SC 99, SI 99, SPRS Pkg 100, Gap POAM 100, Annual Rev 99
- ComplianceHub badge/description: now fully dynamic via `CERTS.length` (resolves stale hardcoded count)

**Why:** CMMC L1 is self-attested (no C3PAO), covers all 300,000+ DoD FCI contractors — the highest-volume CMMC requirement. Having a dedicated FAM-L1 chain separate from FAM-OCC (L2) lets practitioners generate SPRS-ready attestation packages directly without carrying the full L2 burden.

**How to apply:** When adding more receipt types to the L1 chain, continue from GP-#1065 / PCM-CXXXVIII. The SPRS package receipt (L1SP-CR) is the customer-facing deliverable — the other 9 receipts feed into it.
