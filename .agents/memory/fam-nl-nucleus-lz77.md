---
name: FAM-NL Nucleus LZ77 Native Codec
description: Real LZ77 compressor + CRTA governance receipts in pure TypeScript. Codec-agnostic wrapper. GP-#637–#640.
---

# FAM-NL — Nucleus LZ77 Native Codec

## Patent range
GP-#637–#640 · PCM-DXXIV–DXXVII · stage: "preparing"
Next free: GP-#641, PCM-DXXVIII

## Inventions
| ID | GP | PCM | Title |
|----|----|-----|-------|
| NLEN-CR | GP-#637 | PCM-DXXIV | Nucleus LZ77 Encode Receipt |
| NLDE-CR | GP-#638 | PCM-DXXV  | Nucleus LZ77 Decode Receipt |
| NLAG-CR | GP-#639 | PCM-DXXVI | Nucleus LZ77 Agnostic Governance Wrapper |
| NLSD-CR | GP-#640 | PCM-DXXVII | Nucleus Codec Sovereignty Declaration |

## Key files
- `artifacts/atombeam-grid/src/lib/nucleusLz77.ts` — the codec library (NC2 format, pure TS)
- `artifacts/atombeam-grid/src/pages/NucleusNativeCodec.tsx` — demo page at /nucleus-native-codec

## Algorithm
- **Format**: NC2 (magic bytes 4e 43 32 = 'NC2') — NOT the existing NC1/GCQ codec
- **Window**: 32KB (fits in uint16 offset field)
- **Min match**: 3 bytes, **Max match**: 258 bytes
- **Match finding**: hash-chain depth-16 traversal using `mhash()` (multiplicative hash over 3 bytes)
- **Token blocks**: flag byte (8 bits) + up to 8 tokens; literal=1 byte, match=2-byte offset+1-byte length-3
- **Real compression**: 50–65% on text, ~0% on random binary (correct — entropy-limited)
- **No external deps**: pure TypeScript + `crypto.subtle` (WebCrypto) — runs in browser + Node.js

## Public API
```typescript
// Encode
nucleusLz77Encode(data: Uint8Array, prevTag?, key?) → {compressed, receipt}
nucleusLz77EncodeText(text, prevTag?, key?) → {compressed, receipt}

// Decode + chain verify
nucleusLz77Decode(compressed, encodeReceipt, key?) → {decompressed, receipt, valid}
nucleusLz77DecodeText(compressed, encodeReceipt, key?) → {text, receipt, valid}

// Codec-agnostic wrapper (NeurPac plug-in seam)
nucleusGovernCodec(data, {name, encode, decode}, prevTag?, key?) → {compressed, receipt}

// Sovereignty declaration
nucleusSovereigntyDeclaration(deploymentId, prevTag?, key?) → receipt
```

## Receipt structure (NucleusLz77Receipt)
Fields: id, algo, version:'2.0', direction, inputHash, outputHash, originalSize, compressedSize, ratio, blockCount, timestamp, prevTag, tag (HMAC)

## Chain integrity rule
- NLEN-CR encode receipt: `inputHash = SHA-256(raw input)`, `outputHash = SHA-256(compressed)`
- NLDE-CR decode verification: `SHA-256(decompressed) === encodeReceipt.inputHash` — mismatch = tamper
- Decode receipt prevTag = encode receipt tag (2-hop chain)

## Codec-agnostic wrapper
`nucleusGovernCodec()` accepts `{name, encode, decode}` — the NeurPac integration seam.
When AtomBeam NeurPac is licensed, it plugs in here with zero governance code changes.
Receipt `algo` field becomes `GOVERNED:<codec.name>` (e.g., `GOVERNED:AtomBeam NeurPac`).

## Sovereignty pairing
NLSD-CR (GP-#640) + GRSD-CR (GP-#632, FAM-GR) = full stack sovereignty declaration:
- GRSD-CR = RTOS governance sovereignty
- NLSD-CR = codec governance sovereignty
- Together: complete air-gap governance stack, no external dependency

## Distinction from existing GCQ codec
- `nucleusCodec.ts` (NC1/GCQ) = quantization-based, fixed 4:1 ratio, codebook centroids, structured data
- `nucleusLz77.ts` (NC2/LZ77) = general-purpose, variable ratio, entropy-based, any byte stream
- Both are Guardian Posse IP; both use CRTA receipts; different use cases
- AtomBeam ownership boundary: NeurPac codec = AtomBeam; NC1+NC2 governance wrapper = Guardian Posse

**Why:**
User needed a real codec that works in deployed product without AtomBeam's NeurPac SDK.
NC2-LZ77 closes the standalone gap. When NeurPac is integrated later, NLAG-CR is the seam.

**How to apply:**
Never co-attribute NC2-LZ77 to AtomBeam. NC2 is Guardian Posse's own IP.
NLAG-CR's codec identity field (`algo: GOVERNED:X`) is auditor-visible — NeurPac swap is chain-detectable.
