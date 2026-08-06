---
name: FAM-ZTA Zero Trust Architecture Suite
description: 10-receipt "never trust, always verify" enforcement; GP-#1894–#1903; GP-NP-98; ML-DSA-65 identity via PQPI node
---

# FAM-ZTA — Zero Trust Architecture Suite

**GP-#1894–#1903 · PATENT_1830–PATENT_1839 · GP-NP-98 · § 119(e)**

**Next free GP-#: 1904 (consumed by FAM-FRS)**

## 10 Receipts

| Abbrev | GP-# | Title |
|--------|------|-------|
| ZTDR-CR | #1894 | Device Readiness Receipt — posture score before any access grant |
| ZTIA-CR | #1895 | Identity Assertion — ML-DSA-65 from PQPI node, session epoch |
| ZTPA-CR | #1896 | Policy Assertion — policy version sealed at time of grant |
| ZTMG-CR | #1897 | Microsegment Grant — per-session subnet/port/protocol scope |
| ZTCV-CR | #1898 | Continuous Validation — heartbeat re-attestation during session |
| ZTAG-CR | #1899 | Access Grant — links ZTDR+ZTIA+ZTPA+ZTMG into one grant |
| ZTEV-CR | #1900 | Event Validator — seals every event against ZTAG-CR scope |
| ZTRL-CR | #1901 | Revocation Log — seals revocations; absence also detectable |
| ZTAT-CR | #1902 | Attestation Transfer — session migration without trust laundering |
| ZTAH-CR | #1903 | Architecture Head — fleet-wide ZTA posture snapshot for auditors |

## Design Notes

- Builds on FAM-SDR: ZTDR-CR inputs SDRB behavioral verdict
- Builds on SovereignPi PQPI node: ZTIA-CR uses ML-DSA-65 (FIPS 204)
- ZTMG-CR is linked to SDRQ-CR — quarantine automatically voids the grant
- ZTRL-CR + LGNR-CR (FAM-LAG): absence of revocation in log is sealed too
- ZTAT-CR prevents trust laundering between nodes on session migration

## UI

- Route: `/zero-trust-architecture`
- Page: `artifacts/atombeam-grid/src/pages/ZeroTrustArchitecture.tsx`

**Why:** ZTA closes the access-control gap left after detection (FAM-SDR). You can detect and respond, but without ZTA there is no sealed proof that access was properly gated in the first place.
