---
name: FAM-LCC Linac Communications Chain
description: 8 GP patents (GP-#1171–#1178) governing linac beam control, dosimetry, interlock, sync frame, field shape, QA, multi-modal session, and SD-CR chains.
---

## Family: FAM-LCC — Linac Communications Chain

**GP range:** GP-#1171–#1178  
**Filed / status:** stage: "preparing" — submitted 2026-07-25  
**Co-developed with:** Brown Federal Services  
**Next free after this family:** GP-#1179

## Inventions

| GP# | Code | Title |
|-----|------|-------|
| GP-#1171 | LCBC | Linac Beam Control Chain |
| GP-#1172 | LCDI | Dosimetry Integrity Chain |
| GP-#1173 | LCIL | Interlock Loop Sovereignty |
| GP-#1174 | LCSF | Linac-to-Imager Sync Frame |
| GP-#1175 | LCPF | Photon Field Governance (MLC) |
| GP-#1176 | LCQV | Linac QA Verification Chain |
| GP-#1177 | LCMT | Multi-Modal Treatment Session Chain |
| GP-#1178 | LCSD-CR | Service Declaration — dual ML-DSA-65 co-sig |

## What it closes
No existing system binds beam control commands, dosimetry pulses, interlock transitions, imaging-sync frames, and field-shape commands into a single cryptographic session receipt. FAM-LCC introduces CRTA-anchored chains across all five telemetry streams → single Merkle-rooted session root (LCMT) → LCSD-CR dual co-signature for ACR/AAPM/NRC audit without system access.

## Where it lives
- Patents: `artifacts/atombeam-grid/src/lib/patent.ts` — appended after PATENT_1170
- UI panel: `artifacts/atombeam-grid/src/pages/LinacOpticalLab.tsx` — §7 section (was §7 cross-links, now §8)

**Why:** Linac treatment sessions produce 5 independent telemetry streams with no unified receipt — a direct gap under IEC 60601-2-1, AAPM TG-275, 21 CFR Part 820, and NRC 10 CFR 35. FAM-LCC closes each stream independently and unifies them in LCMT.
