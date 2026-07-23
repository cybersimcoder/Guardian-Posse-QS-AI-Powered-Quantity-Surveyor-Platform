---
name: FAM-AG AI-Governed Compression
description: AI Governer + GP-RTOS close the loop with NC2-LZ77 — every codec parameter change is a CRTA-receipted governance event. 8 inventions.
---

# FAM-AG — AI-Governed Compression

**GP-#665–#672 · PCM-DLII–DLIX**
**Next free: GP-#673, PCM-DLX**

## Page
- Route: `/ai-governed-compression`
- Component: `artifacts/atombeam-grid/src/pages/AiGovernerCodec.tsx`
- Lib: `artifacts/atombeam-grid/src/lib/nucleusAiCodec.ts`
- Nav: AI Governer → ① Platform — Start Here (item 9, after Codec Sovereignty)

## Import pattern (atombeam-grid)
- Header: `import { Header } from "@/components/Header";` (named export, NOT default)
- PageMeta: `import { PageMeta } from "@/components/PageMeta";` (named export)
- NO Footer component in atombeam-grid — do not import it

## Inventions

| Abbrev | PCM | GP | Description |
|--------|-----|-----|-------------|
| AGCP | PCM-DLII   | GP-#665 | AI-Governed Compression Parameters — entropy-class dispatch, parameter selection as governance event |
| RTCA | PCM-DLIII  | GP-#666 | Real-Time Codec Acceleration — GP-RTOS priority assignment receipted before task enqueue |
| AICB | PCM-DLIV   | GP-#667 | AI Codebook Builder — domain-specific hash pre-seeds, CDS-CR receipted update |
| AGSS | PCM-DLVII  | GP-#668 | AI-Governed Sliding Window Sizing — 8KB–64KB, MPU region co-resize |
| PPAC | PCM-DLVI   | GP-#669 | Predictive Payload Adaptive Compression — 64-byte look-ahead, pre-compression strategy receipt |
| ATCE | PCM-DLVII  | GP-#670 | Adaptive Throughput Compression Epoch — SLA-driven chain-depth adjustment, ATCE_MISS events |
| CGFB | PCM-DLVIII | GP-#671 | Codec Governance Feedback Loop — AI update signal = CRTA receipts, not raw counters |
| AGSD | PCM-DLIX   | GP-#672 | AI-Governed Sovereignty Declaration — 7-slot composition, QGOV-CR extension root |

## Lib exports (nucleusAiCodec.ts)
- `analyzePayload(bytes)` → EntropyAnalysis (entropyScore, payloadClass: low/medium/high)
- `selectParams(analysis)` → CompressParams (windowKB, chainDepth, minMatch, hashBits)
- `compressWithParams(bytes, params)` → CompressResult (ratio, savingPct, durationMs, throughputMbps)
- `PARAMS_STATIC` — static baseline parameters (32KB, depth 16, minMatch 3)
- `agcpReceipt(seqNo, analysis, params, prevTag)` → AgcpReceipt
- `rtcaReceipt(bytes, urgencyClass)` → RtcaReceipt (priority 1–4)
- `ppacReceipt(bytes, prevTag)` → PpacReceipt (64-byte prediction)
- `cgfbFeedback(epochId, outcomes, prevTag)` → CgfbReceipt
- `agsdDeclaration(epochId, heads)` → AgsdReceipt
- `aicbBuildReceipt(domainId, samples, prevCbHash)` → AicbReceipt
- `runAiGovernerEpoch(text, epochId?)` → EpochResult (full analysis+receipts+comparison)

## Strategic moat
All 8 require: AI inference at runtime + codec parameter access + RTOS task visibility.
Palantir, AWS IoT, Azure IoT use black-box managed codecs — no parameter visibility, no pre-compression strategy gate, no receipted priority assignment. Cannot replicate any of the 8 inventions.

## Chain position
AGSD-CR extends Quadradisic Governer (FAM-QD / GP-#544–#547) QGOV-CR root.
ATCE epoch markers link to FAM-CK CKCRTA receipts (GP-#657–#664).

**Why:** The feedback loop using CRTA receipts as AI input (CGFB) is the most defensible claim — no competitor's AI uses governance receipts as its learning signal; they all use raw performance counters. Document this so future sessions maintain the framing.
