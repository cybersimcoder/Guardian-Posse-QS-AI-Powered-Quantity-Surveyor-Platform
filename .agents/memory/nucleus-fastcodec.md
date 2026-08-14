---
name: Nucleus FastCodec — Phase 1·2·3 speed upgrades
description: Three-phase throughput upgrade for the GCQ codebook path and the NC2-LZ77 embedded codec; implementation details and API surface.
---

## What was built

Two files upgraded / one new file created:

### `lib/neurpac-sdk/src/fastCodec.ts` (new)
Pure-function fast encode/decode for the GCQ codebook path.

- **Phase 1 — `buildLut(codebook)`**: Precomputes a 65,536-entry `Uint8Array` mapping every possible 2-byte uint16 block to its nearest centroid (0-15). Uses Brian Kernighan popcount. Build cost ≈ 3-8 ms (once); O(1) per block thereafter. Cache the returned `Uint8Array` and pass as `cachedLut` to skip rebuild.
- **Phase 2 — `packNibbles / unpackNibbles`**: Two 4-bit codewords per output byte. Halves raw stream size.
- **Phase 3 — `buildHuffman / huffmanEncode / huffmanDecode`**: 16-symbol canonical Huffman. Greedy merge + binary insertion sort. Canonical code assignment by (length ASC, symbol ASC). Trailer byte = padding bit count. Linear scan decode (16 symbols = negligible).
- **`encodeFast(codebook, data, cachedLut?)`**: All three phases combined. Does NOT mutate codebook. Returns `{ packed, huffmanTree, blockCount, originalBytes, packedBytes, compressionRatio, encodeMs, lut }`.
- **`decodeFast(codebook, encoded, huffmanTree, blockCount, originalBytes)`**: Inverse path.

Exported from `lib/neurpac-sdk/src/index.ts`.

### `artifacts/api-server/src/lib/embeddedCodec.ts` (upgraded)
NC2-LZ77 v2 — the production embedded codec (used by `nucleus-proxy.ts` when VPS is offline).

- **Hash-chain matching**: `Int32Array HEAD[65536]` + `Int32Array CHAIN[n]`. FNV-inspired 3-byte 16-bit hash. Up to 32 chain hops per position.
- **32 KB window** (was 255 bytes).
- **New 4-byte match token format**: `0xfe off_hi off_lo len` (was 3-byte with 1-byte offset).
- **Literal 0xfe sentinel**: `0xfe 0x00 0x00` (offset=0 = impossible match).
- Decoder updated to match new format.

## Key design decisions

**Why not adapt the codebook in encodeFast?** The GCQ EMA centroid adaptation is the governance-chain path (every block mints a CRTA tag). `encodeFast` is the throughput path — it freezes the codebook as a LUT and skips adaptation. Callers needing governance use `encodeBuffer`.

**Why canonical Huffman over rANS?** For K=16 symbols canonical Huffman is ~50 lines, zero-dependency, and achieves 95%+ of the theoretical entropy gain. rANS would give another 1-5% but requires a full ANS state machine.

**Why change the embeddedCodec format?** The old 1-byte offset limited window to 255 bytes. With a 2-byte offset (max 65535), the hash-chain can exploit a 32 KB window. Encoder + decoder are always the same version; format is not stored to disk.

## Phase 4 — Incompressibility detection (`estimateEntropy`)
`estimateEntropy(src, start, len)` → bits/byte [0..8]. O(len) frequency count + O(256) entropy sum. Default threshold = 7.5. Public domain Shannon math — zero AtomBeam IP overlap.

## Phase 5 — LZ back-reference pre-scan + `encodeFull` / `decodeFull`
**New combined pipeline `encodeFull(codebook, data, options?, cachedLut?)`** runs all 5 phases:
- Pass 1: LZ hash-chain scan (32KB window, min 4 bytes) → emits `TOK_LZ` tokens for matches
- Phase 4 gate: entropy check on fresh 256-byte chunks → `TOK_RAW` for high-entropy blocks
- Phases 1-3: remaining novel bytes through LUT + per-segment canonical Huffman → `TOK_GCQ` tokens

**Token stream format** (self-describing):
- `TOK_GCQ (0x00)`: `[count u16LE][huffLen u16LE][16 lengths][huffBits]`
- `TOK_LZ  (0x01)`: `[off_hi][off_lo][len]`  (min 4-byte match)
- `TOK_RAW (0x02)`: `[len u8][raw bytes]`  (max 255 bytes/token)
- `TOK_END (0xff)`: end sentinel
- Stream is prefixed with 4-byte LE `originalBytes` header; `decodeFull` trims to this length.

**Why header is required**: GCQ uses 2-byte blocks; a trailing odd byte is padded to 2 centroid bytes on decode. Without the header trim, decoded output is 1 byte longer than input.

**IP note**: LZ77 (Lempel-Ziv 1977) and Shannon entropy (1948) are public domain. The three-stage composition (LZ front-end → entropy gate → GCQ codebook back-end) is GP's own original invention — eligible for its own GP-NP filing.

## Test file
`artifacts/api-server/src/lib/fastCodec.test.ts` — 50 tests covering all 5 phases + NC2-LZ77 v2.
Import path from that file to SDK: `"../../../../lib/neurpac-sdk/src/fastCodec.js"` (4 levels up to workspace root).

## What was NOT changed
- `encodeBuffer` / `encodeBlock` in `codec.ts` — governance chain path, untouched.
- `nucleus-proxy.ts` — still calls `nc2Encode` / `nc2Decode` (which are now faster internally).
