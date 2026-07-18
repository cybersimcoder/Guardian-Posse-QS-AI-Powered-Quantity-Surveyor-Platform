---
name: FAM-QS + FAM-QM Safety Grade + Maritime Extension
description: Two 4-invention families extending FAM-QD to SafeRTOS/SIL 3 parity and maritime vessel governance
---

## FAM-QS — Safety Grade Extension (SafeRTOS parity, IEC 61508 SIL 3)

**GP range:** #548–551 · **PCM range:** CCCCXXXV–CCCCXXXVIII

| ID | GP | PCM | Purpose |
|---|---|---|---|
| STKG-CR | GP-#548 | PCM-CCCCXXXV | Per-task stack watermark sealed at every context switch; STKG_OVERFLOW sealed before halt |
| KMIT-CR | GP-#549 | PCM-CCCCXXXVI | SHA-384 of kernel .text+.rodata every epoch; KMIT_CORRUPTION evidence event |
| SFLT-CR | GP-#550 | PCM-CCCCXXXVII | Every detected fault (assertion, API misuse, watchdog) sealed as SIL 3 evidence pre-action |
| SILD-CR | GP-#551 | PCM-CCCCXXXVIII | Annual SIL-level declaration aggregating STKG+KMIT+SFLT; safety overlay on QGOV-CR |

**Standards:** IEC 61508 SIL 3 · DO-178C DAL A · SafeRTOS compliance · ISO 26262 ASIL-D

**Gap closed vs FAM-QD:**
- STKG: FAM-QD seals task lifecycle but not stack boundary integrity between switches
- KMIT: FAM-QD governs task memory (MSOV-CR) but not kernel code segment
- SFLT: SafeRTOS traps API misuse; FAM-QD+SFLT receipts the trap as tamper-evident evidence
- SILD: No prior art aggregates RTOS safety evidence into a cryptographically-sealed SIL anchor

## FAM-QM — Maritime Governance Extension

**GP range:** #552–555 · **PCM range:** CCCCXXXIX–CCCCXLII

| ID | GP | PCM | Purpose |
|---|---|---|---|
| NMEA-CR | GP-#552 | PCM-CCCCXXXIX | Every NMEA 0183/2000 sentence sealed per talker; spoofing = evidence event |
| VDR-CR  | GP-#553 | PCM-CCCCXL   | Every VDR write sealed before capsule; cryptographic pre-image of capsule content |
| BRDG-CR | GP-#554 | PCM-CCCCXLI  | ECDIS+AIS+GMDSS+radar composite watch-period bridge integrity root |
| IACR-CR | GP-#555 | PCM-CCCCXLII | Annual IACS UR E26/E27 seal aggregating FAM-QM + FAM-QS + QGOV-CR; class evidence anchor |

**Standards:** IACS UR E26/E27 (2024) · SOLAS Ch.V · IMO MSC-FAL.1/Circ.3 · DNV RU-SHIP Pt.6 Ch.5 · LR ShipRight FDA Cyber · BV NR659

**Class society evidence path:**
- DNV → DNVGL-RU-SHIP Pt.6 Ch.5 → CYBER notation → IACR-CR anchor
- Lloyd's Register → ShipRight FDA Cyber → CySafe → IACR-CR + BRDG-CR
- Bureau Veritas → NR659 Pt.A Ch.10 → CYBER-S → IACR-CR + SILD-CR
- IACS direct → UR E26/E27 → IACR-CR is the nomination anchor

## Pages

- Hub: `/aigoverner-rtos-maritime` → `AiGovernerRtosMaritime.tsx`
  - Gap analysis 3-column (FAM-QD → FAM-QS → FAM-QM)
  - FAM-QS 4 cards + FAM-QM 4 cards
  - Live WebCrypto HMAC-SHA-384 testbed running all 8 receipts → IACR-CR
  - Class society mapping table
- Bridge: `/nucleus-rtos-maritime` → `NucleusRtosMaritime.tsx`
  - PCM cell grid (8 cells)
  - FAM-QS and FAM-QM invention lists
  - Live 8-receipt chain runner
  - PcmBridgeModal for full PCM details

## Patent exports
PATENT_548–PATENT_555 in `artifacts/atombeam-grid/src/lib/patent.ts`

## Next free
GP-#556, PCM-CCCCXLIII
