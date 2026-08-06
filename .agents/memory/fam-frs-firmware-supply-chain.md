---
name: FAM-FRS Firmware & Supply Chain Attestation
description: 10-receipt firmware + SBOM + supply chain chain; GP-#1904–#1913; GP-NP-99; EO 14028 / NIST SP 800-193
---

# FAM-FRS — Firmware & Supply Chain Attestation

**GP-#1904–#1913 · PATENT_1840–PATENT_1849 · GP-NP-99 · § 119(e)**

**Next free GP-#: 1914 (consumed by FAM-RCV)**

## 10 Receipts

| Abbrev | GP-# | Title |
|--------|------|-------|
| FRSH-CR | #1904 | Firmware Hash — SHA-256 at flash time; any modification detectable |
| FRSB-CR | #1905 | SBOM — SPDX/CycloneDX hash chained to FRSH-CR |
| FRSV-CR | #1906 | Vulnerability Scan — CVEs mapped to SBOM components via SDRS |
| FRSU-CR | #1907 | Update Chain — prev+new+delta+rollback hashes per firmware update |
| FRSW-CR | #1908 | WCET Witness — post-update real-time bounds re-validation |
| FRSC-CR | #1909 | Chain of Custody — manufacture to field, serial number bound |
| FRSA-CR | #1910 | Attestation Bundle — FRSH+FRSB+FRSV in one due-diligence package |
| FRSP-CR | #1911 | Provenance Proof — zero unknown binaries; component origins sealed |
| FRSR-CR | #1912 | Rollback — authorised firmware rollback, restored hash must match |
| FRSD-CR | #1913 | Disposition — end-of-life secure erase / destruction / archive |

## Design Notes

- FRSV-CR pulls CVEs from the FAM-SDR SDRS signature store (cross-family dependency)
- FRSU-CR is triggered by the FAM-LAG LGSP-CR hub push
- FRSW-CR is the IEC 61508 SIL patch-approval proof (WCET after patching)
- FRSA-CR is the supply-chain due-diligence one-stop receipt (bundles 3 others)
- FRSD-CR satisfies NRC 10 CFR 50 Appendix B + NIST SP 800-88 Rev. 1

## UI

- Route: `/firmware-supply-chain`
- Page: `artifacts/atombeam-grid/src/pages/FirmwareSupplyChain.tsx`

**Why:** SovereignPi fleet is only as trustworthy as its firmware supply chain. FAM-FRS proves every byte's origin from manufacture to disposal — without it, ZTA is protecting an unverified binary.
