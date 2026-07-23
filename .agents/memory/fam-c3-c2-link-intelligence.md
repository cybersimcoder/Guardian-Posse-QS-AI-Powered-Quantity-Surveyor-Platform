---
name: FAM-C3 AI-Governed C2 Link Intelligence
description: AI Governer reads live C2 link conditions (SNR, BW, latency, mission tier) and adapts the compression layer before the first packet. Jamming, disconnects, and anomalous ratios are governance events. 8 inventions.
---

# FAM-C3 — AI-Governed C2 Link Intelligence

**GP-#673–#680 · PCM-DLX–DLXVII**
**Next free: GP-#681, PCM-DLXVIII** (now used by FAM-OP)

## Page
- Route: `/c2-link-intelligence`
- Component: `artifacts/atombeam-grid/src/pages/C2LinkIntelligence.tsx`
- Lib: `artifacts/atombeam-grid/src/lib/nucleusC2LinkIntelligence.ts`
- Nav: AI Governer → ① Platform — Start Here (item 11, after AI-Governed Compression)

## Inventions

| Abbrev | PCM | GP | Description |
|--------|-----|-----|-------------|
| LACG | PCM-DLX    | GP-#673 | Link-Adaptive Compression Governance — SNR+BW+latency drive window/chain before each epoch |
| JAMR | PCM-DLXI   | GP-#674 | Jamming-Resistant Compression Receipt — SNR drop >6dB triggers receipted emergency strategy |
| MTCG | PCM-DLXII  | GP-#675 | Mission-Tier Compression Governance — FLASH/IMMEDIATE/PRIORITY/ROUTINE drive codec params |
| LBCE | PCM-DLXIII | GP-#676 | Link Budget Compression Epoch — allocated/payload/receipt bits + efficiency index per epoch |
| CLAS | PCM-DLXIV  | GP-#677 | C2 Link Attestation Seal — per-transmission: link state + codec params + payload digest |
| DLTG | PCM-DLXV   | GP-#678 | Disconnected Link Transition Governance — handoff sovereignty seal at connected→disconnected |
| CAMA | PCM-DLXVI  | GP-#679 | Compression Anomaly Mission Alert — ratio drop >25% = possible adversarial injection, receipted |
| C3SD | PCM-DLXVII | GP-#680 | C2 Link Intelligence Sovereignty Declaration — all 7 heads into one per-period artifact |

## Key lib exports (nucleusC2LinkIntelligence.ts)
- `assessLinkHealth(link)` → LinkHealth (excellent/good/degraded/critical)
- `selectC2Params(link, tier)` → C2CodecParams (windowKB, chainDepth, strategy, maxLatencyMs)
- `lacgReceipt(link, tier, params, prevTag)` → LacgReceipt
- `jamrReceipt(prevSnr, currSnr, ber, emergencyParams, prevTag)` → JamrReceipt
- `mtcgReceipt(tier, params, prevTag)` → MtcgReceipt
- `lbceReceipt(epochId, allocatedBits, payloadBytes, compressedBytes, prevTag)` → LbceReceipt
- `clasAttestation(txId, seqNo, link, params, payload, prevTag)` → ClasReceipt
- `dltgHandoff(lastHead, epochId, reason)` → DltgReceipt
- `camaAlert(expectedRatio, actualRatio, prevTag)` → CamaReceipt
- `c3sdDeclaration(epochId, heads)` → C3sdReceipt
- `runC2Epoch(snrDb, bandwidthKbps, latencyMs, tier, payloadText, epochId)` → C2EpochResult

## Mission tier → codec params
| Tier | Window | Depth | Max Latency | Strategy |
|------|--------|-------|-------------|----------|
| FLASH | 4KB | 2 | 2ms | speed-max |
| IMMEDIATE | 8KB | 4 | 10ms | speed-first |
| PRIORITY | 16KB | 12 | 50ms | balanced |
| ROUTINE | 64KB | 32 | 500ms | ratio-max |

## Strategic differentiators
- JAMR: jamming is a CRTA-receipted governance event — legally admissible evidence of RF interference
- CAMA: compression-layer intrusion detection (adversarial payload injection = unexpected ratio drop)
- DLTG: the connected→disconnected TRANSITION is its own sovereignty seal
- No competitor has link-state visibility at the codec layer (all use managed/licensed codecs)

**Why:** The five logical connections driving this family: (1) C2 link IS a compression problem, (2) mission tier must drive params not just scheduling, (3) connected→disconnected handoff is a governance gap, (4) anomalous ratio is a security signal, (5) CAMA closes compression-layer intrusion detection.
