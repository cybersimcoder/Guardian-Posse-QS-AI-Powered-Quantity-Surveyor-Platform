---
name: FAM-CK Codec Sovereignty
description: 8 inventions governing the compression algorithm itself — requires owning codec + codebooks; no black-box competitor can replicate.
---

# FAM-CK — Codec Sovereignty

**GP-#657–#664 · PCM-DXLIV–DLI**
**Next free: GP-#665, PCM-DLII**

## Page
- Route: `/codec-sovereignty`
- Component: `artifacts/atombeam-grid/src/pages/CodecSovereignty.tsx`
- Lib: `artifacts/atombeam-grid/src/lib/nucleusCodecSovereignty.ts`
- Nav: AI Governer → ① Platform — Start Here (item 8 of 8)

## Inventions

| Abbrev | PCM | GP | Description |
|--------|-----|-----|-------------|
| CKCRTA | PCM-DXLIV | GP-#657 | Codebook-Keyed CRTA — cbHash in HMAC key material |
| ICAG   | PCM-DXLV  | GP-#658 | In-Codec Attestation Gate — rolling hash inside match loop |
| CDS    | PCM-DXLVI | GP-#659 | Codebook Differential Sovereignty — diff receipt on update |
| SCL    | PCM-DXLVII | GP-#660 | Streaming Codebook Lock — cbHash committed to session root |
| MCSB   | PCM-DXLVIII | GP-#661 | Multi-Codec Sovereignty Bridge — N codec receipts → one bridge |
| CIR    | PCM-DXLIX | GP-#662 | Compression-Invariant Receipt — rawInputHash before compression |
| RCDD   | PCM-DL    | GP-#663 | Real-Time Codebook Drift Detection — per-call hash verify |
| SCE    | PCM-DLI   | GP-#664 | Sovereign Compression Epoch — epoch tied to codebook version |

## Strategic moat
All 8 require owning the codec + knowing codebook state at runtime. Palantir, AWS IoT, MS Azure IoT, Honeywell Forge — all use licensed/managed codecs where codebook state is opaque. They cannot implement any of the 8 inventions.

## Lib exports (nucleusCodecSovereignty.ts)
- `CODEBOOK_V1`, `CODEBOOK_V2` — canonical descriptor strings for demo
- `codebookHash(descriptor)` → SHA-256 hex
- `ckCrtaTag(input, seqNo, prevTag, cbDesc)` → CkCrtaReceipt
- `icagFromText(text)` → IcagReceipt (simulated block stream)
- `icagComputeInner(blocks)` → IcagReceipt (raw blocks)
- `sclCreateSession(cbDesc, sessionId?)` → SclSession
- `sclVerify(activeDesc, session)` → SclVerifyResult
- `cdsDiff(prevDesc, nextDesc)` → CdsDiffReceipt
- `mcsbBridge(rawInput, entries)` → McsbBridgeReceipt
- `cirCreateReceipt(rawInput)` → CirReceipt
- `rcddCheck(activeDesc, expectedHash)` → RcddResult
- `sceEpochSeal(epochId, cbDesc, prevHead)` → SceReceipt

**Why:** Owning NC2-LZ77 (FAM-NL, GP-#637–#640) means the codebook hash is accessible at runtime inside the hot path. This class of inventions is only possible with codec ownership — document it so future sessions don't re-derive why it's unique.
