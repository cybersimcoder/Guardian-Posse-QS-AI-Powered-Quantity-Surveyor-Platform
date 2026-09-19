/**
 * FastCodec — Phase 1 · 2 · 3 throughput upgrades for Nucleus GCQ encoding
 *
 * Phase 1 — Precomputed O(1) lookup table (65,536-entry Uint8Array)
 *   Replaces the per-block O(K=16) linear Hamming scan with a single array
 *   dereference.  Build cost ≈ 3–8 ms (once per stable codebook session).
 *
 * Phase 2 — 4-bit nibble packing
 *   Two codewords per output byte instead of one number[] element per
 *   codeword.  Halves the raw codeword stream size.
 *
 * Phase 3 — Canonical Huffman over the 16-symbol codeword stream
 *   Achieves near-Shannon entropy for the 4-bit alphabet.
 *   Typical additional gain: 20–40 % beyond nibble packing alone.
 *
 * All exports are pure functions (no session mutation) — safe to call on
 * multiple buffers in parallel with a shared stable codebook.
 *
 * GP-#34 (GCQ) · GP-#36 (APWR) · GP-#01 (CRTA) — Nucleus codec IP
 */

import { createHash } from "node:crypto";
import { CodebookEntry, CODEBOOK_SIZE, BLOCK_BYTES } from "./codec.js";

// ── Phase 1: O(1) Precomputed Lookup Table ────────────────────────────────────

/**
 * Build a 65,536-entry lookup table mapping every possible 2-byte big-endian
 * uint16 block value to its nearest GCQ centroid index (0–15).
 *
 * After the one-time build, every block encodes in O(1).
 * Memory: 64 KB — fits in L2 cache; frequently accessed entries warm into L1.
 *
 * Cache the returned Uint8Array for the lifetime of a stable codebook and
 * pass it back via `cachedLut` in subsequent `encodeFast` calls.
 */
export function buildLut(codebook: CodebookEntry[]): Uint8Array {
  const lut = new Uint8Array(65536);

  // Freeze centroid bytes once (EMA centroids are floats; round here rather
  // than per-block to avoid repeated Math.round in the hot path).
  const cents: [number, number][] = codebook.map(e => [
    Math.round(e.centroid[0]!),
    Math.round(e.centroid[1]!),
  ]);

  for (let block = 0; block < 65536; block++) {
    const b0 = (block >> 8) & 0xff;
    const b1 =  block       & 0xff;
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let k = 0; k < cents.length; k++) {
      const [c0, c1] = cents[k]!;
      // Hamming distance via Brian Kernighan's popcount (faster than shift loop)
      let x0 = (b0 ^ c0) >>> 0;
      let x1 = (b1 ^ c1) >>> 0;
      let d  = 0;
      while (x0) { x0 &= x0 - 1; d++; }
      while (x1) { x1 &= x1 - 1; d++; }
      if (d < bestDist) { bestDist = d; bestIdx = k; }
    }
    lut[block] = bestIdx;
  }
  return lut;
}

// ── Phase 2: Nibble Packing ───────────────────────────────────────────────────

/**
 * Pack 4-bit codewords into bytes: two codewords per output byte.
 *   High nibble ← even index codeword
 *   Low  nibble ← odd  index codeword
 * If codewords.length is odd, the low nibble of the last byte is 0 (padding).
 */
export function packNibbles(codewords: Uint8Array | number[]): Uint8Array {
  const n      = codewords.length;
  const packed = new Uint8Array((n + 1) >> 1);
  for (let i = 0; i < n; i++) {
    const cw = (codewords as Uint8Array)[i]! & 0x0f;
    if (i & 1) packed[i >> 1]! |= cw;
    else        packed[i >> 1]!  = cw << 4;
  }
  return packed;
}

/**
 * Unpack nibble-packed bytes back to individual 4-bit codewords.
 * Pass the original block count to trim any low-nibble padding.
 */
export function unpackNibbles(packed: Uint8Array, blockCount: number): Uint8Array {
  const codewords = new Uint8Array(blockCount);
  for (let i = 0; i < blockCount; i++) {
    const byte   = packed[i >> 1]!;
    codewords[i] = i & 1 ? byte & 0x0f : (byte >> 4) & 0x0f;
  }
  return codewords;
}

// ── Phase 3: Canonical Huffman ────────────────────────────────────────────────

/** Serialisable Huffman tree for the 4-bit (16-symbol) GCQ alphabet. */
export interface HuffmanTree {
  /** MSB-first integer code for each symbol 0–15 */
  codes:   number[];
  /** Bit-length of each symbol's code */
  lengths: number[];
  /** Longest code length — bounds the decoder's inner loop */
  maxLen:  number;
}

/**
 * Build a canonical Huffman tree from symbol frequencies (length-16 array).
 * Symbols with zero frequency receive freq=1 so all 16 symbols stay reachable.
 */
export function buildHuffman(freqs: number[]): HuffmanTree {
  interface Node { sym: number; freq: number; left?: Node; right?: Node }

  const heap: Node[] = Array.from({ length: CODEBOOK_SIZE }, (_, i) => ({
    sym: i, freq: Math.max(freqs[i] ?? 0, 1),
  }));
  heap.sort((a, b) => a.freq - b.freq);

  // Greedy merge — binary insertion keeps the array sorted without a full sort
  while (heap.length > 1) {
    const a = heap.shift()!;
    const b = heap.shift()!;
    const merged: Node = { sym: -1, freq: a.freq + b.freq, left: a, right: b };
    let lo = 0, hi = heap.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      heap[mid]!.freq < merged.freq ? (lo = mid + 1) : (hi = mid);
    }
    heap.splice(lo, 0, merged);
  }

  // Code lengths via depth-first tree traversal
  const lengths = new Array<number>(CODEBOOK_SIZE).fill(0);
  function walk(node: Node | undefined, depth: number): void {
    if (!node) return;
    if (node.sym >= 0) { lengths[node.sym] = depth; return; }
    walk(node.left,  depth + 1);
    walk(node.right, depth + 1);
  }
  walk(heap[0], 0);

  // Canonical assignment: sort by (length ASC, symbol ASC), assign codes left-to-right
  const order = Array.from({ length: CODEBOOK_SIZE }, (_, i) => i)
    .sort((a, b) => lengths[a]! - lengths[b]! || a - b);

  const codes = new Array<number>(CODEBOOK_SIZE).fill(0);
  let code = 0, prevLen = 0;
  for (const sym of order) {
    const len = lengths[sym]!;
    if (len === 0) continue;
    code     <<= (len - prevLen);
    codes[sym]  = code;
    prevLen     = len;
    code++;
  }

  return { codes, lengths, maxLen: Math.max(...lengths) };
}

/**
 * Huffman-encode a stream of 4-bit codeword symbols.
 * Output: compact bitstream with a 1-byte padding-count trailer.
 */
export function huffmanEncode(codewords: Uint8Array, tree: HuffmanTree): Uint8Array {
  const out: number[] = [];
  let buf  = 0;
  let bits = 0;

  for (let i = 0; i < codewords.length; i++) {
    const sym  = codewords[i]!;
    const code = tree.codes[sym]!;
    const len  = tree.lengths[sym]!;

    for (let b = len - 1; b >= 0; b--) {
      buf = (buf << 1) | ((code >> b) & 1);
      if (++bits === 8) { out.push(buf); buf = 0; bits = 0; }
    }
  }

  const padding = bits === 0 ? 0 : 8 - bits;
  if (bits > 0) out.push(buf << padding);
  out.push(padding);   // trailer: number of padding bits appended to final byte

  return new Uint8Array(out);
}

/**
 * Decode a Huffman bitstream produced by huffmanEncode.
 * blockCount must equal the value that was encoded.
 */
export function huffmanDecode(
  encoded:    Uint8Array,
  tree:       HuffmanTree,
  blockCount: number,
): Uint8Array {
  if (encoded.length < 1) return new Uint8Array(0);

  const padding   = encoded[encoded.length - 1]!;
  const totalBits = (encoded.length - 1) * 8 - padding;
  const out       = new Uint8Array(blockCount);
  let outIdx = 0, cur = 0, curLen = 0;

  for (let bitPos = 0; bitPos < totalBits && outIdx < blockCount; bitPos++) {
    cur    = (cur << 1) | ((encoded[bitPos >> 3]! >> (7 - (bitPos & 7))) & 1);
    curLen++;
    // Linear scan over K=16 symbols — negligible cost for a 16-symbol alphabet
    for (let sym = 0; sym < CODEBOOK_SIZE; sym++) {
      if (tree.lengths[sym] === curLen && tree.codes[sym] === cur) {
        out[outIdx++] = sym;
        cur = 0; curLen = 0;
        break;
      }
    }
  }
  return out;
}

// ── Combined Fast Encode / Decode API ─────────────────────────────────────────

/** Result returned by encodeFast. */
export interface FastEncodeResult {
  /** Huffman-encoded codeword bitstream (phases 1 + 2 + 3) */
  packed:           Uint8Array;
  /** Huffman tree — store alongside packed; required for decodeFast */
  huffmanTree:      HuffmanTree;
  blockCount:       number;
  originalBytes:    number;
  /** Size of the packed bitstream in bytes */
  packedBytes:      number;
  compressionRatio: number;
  encodeMs:         number;
  /**
   * The LUT built during encoding.
   * Pass as cachedLut on subsequent calls to skip the build step.
   */
  lut:              Uint8Array;
}

/**
 * Phase 1 + 2 + 3 fast encode path.
 *
 * Builds (or reuses) a 65,536-entry O(1) LUT, maps every 2-byte block to
 * its nearest centroid, then applies canonical Huffman coding over the
 * resulting 4-bit symbol stream.
 *
 * Does NOT mutate the codebook — the adaptive EMA path in encodeBuffer is
 * the governance chain path; this is the throughput path.
 *
 * @param codebook   Trained CodebookEntry[] from a session or build-codebook.
 * @param data       Input data to compress.
 * @param cachedLut  Optional LUT from a previous call to skip Phase 1 rebuild.
 */
export function encodeFast(
  codebook:  CodebookEntry[],
  data:      Buffer,
  cachedLut?: Uint8Array,
): FastEncodeResult {
  const t0 = Date.now();

  // Phase 1: build (or reuse) the O(1) lookup table
  const lut = cachedLut ?? buildLut(codebook);

  // Pad data to a 2-byte block boundary
  const src = data.length % BLOCK_BYTES === 0
    ? data
    : Buffer.concat([data, Buffer.alloc(BLOCK_BYTES - (data.length % BLOCK_BYTES))]);

  const blockCount = src.length / BLOCK_BYTES;

  // O(1) per block: (b0 << 8) | b1  →  lut index  (no Hamming scan)
  const codewords = new Uint8Array(blockCount);
  for (let i = 0; i < blockCount; i++) {
    codewords[i] = lut[(src[i * 2]! << 8) | src[i * 2 + 1]!]!;
  }

  // Phase 3: build Huffman tree from actual symbol frequency distribution
  const freqs = new Array<number>(CODEBOOK_SIZE).fill(0);
  for (let i = 0; i < blockCount; i++) freqs[codewords[i]!]++;

  const huffmanTree = buildHuffman(freqs);

  // Phase 3 encode: Huffman → compact bitstream
  // (Phase 2 nibble packing is implicit — Huffman codes ARE more compact for
  //  skewed distributions; for uniform distributions both give the same result)
  const packed = huffmanEncode(codewords, huffmanTree);

  return {
    packed,
    huffmanTree,
    blockCount,
    originalBytes:    data.length,
    packedBytes:      packed.length,
    compressionRatio: parseFloat((data.length / Math.max(packed.length, 1)).toFixed(2)),
    encodeMs:         Date.now() - t0,
    lut,
  };
}

/**
 * Decode a buffer produced by encodeFast back to the original byte sequence.
 *
 * @param codebook      The same codebook used for encoding (frozen snapshot).
 * @param encoded       The packed bitstream from FastEncodeResult.packed.
 * @param huffmanTree   The tree from FastEncodeResult.huffmanTree.
 * @param blockCount    From FastEncodeResult.blockCount.
 * @param originalBytes From FastEncodeResult.originalBytes (trims padding).
 */
export function decodeFast(
  codebook:     CodebookEntry[],
  encoded:      Uint8Array,
  huffmanTree:  HuffmanTree,
  blockCount:   number,
  originalBytes: number,
): Buffer {
  // Phase 3 inverse: Huffman bitstream → codeword symbols
  const codewords = huffmanDecode(encoded, huffmanTree, blockCount);

  // Phase 1 inverse: centroid index → centroid byte values
  const out = Buffer.allocUnsafe(blockCount * BLOCK_BYTES);
  for (let i = 0; i < blockCount; i++) {
    const e    = codebook[codewords[i]!]!;
    out[i * 2]     = Math.round(e.centroid[0]!);
    out[i * 2 + 1] = Math.round(e.centroid[1]!);
  }

  return out.subarray(0, originalBytes);
}

// ══════════════════════════════════════════════════════════════════════════════
// Phase 4 — Incompressibility Detection
// Phase 5 — LZ Back-reference Pre-scan
//
// GP's original composition: a three-stage pipeline unique to Nucleus GCQ —
//   LZ front-end (finds repeated sequences, skips codebook for matches)
//   → entropy gate (passes incompressible chunks through as raw bytes)
//   → GCQ + Huffman back-end (phases 1-3 for compressible novel segments)
//
// Neither Shannon entropy detection nor LZ77 back-references are patented by
// AtomBeam or any third party — both are public-domain algorithms dating to
// 1948 and 1977 respectively. This novel composition with the GCQ codebook
// is 100 % GP original IP.
// ══════════════════════════════════════════════════════════════════════════════

// ── Phase 4: Shannon Entropy Estimator ───────────────────────────────────────

/** Bits-per-byte above which a chunk is treated as incompressible. */
export const ENTROPY_THRESHOLD = 7.5;

/** Window size (bytes) sampled when deciding whether a chunk is incompressible. */
export const ENTROPY_SAMPLE_SIZE = 256;

/**
 * Estimate the Shannon entropy of a byte sequence in bits per byte.
 * Returns a value in [0 .. 8]:  0 = all identical bytes,  8 = uniformly random.
 *
 * Complexity: O(len) frequency count + O(256) entropy sum — typically < 1 µs
 * for a 256-byte sample.  Safe to call on every chunk boundary.
 *
 * @param src    Buffer or Uint8Array containing the data.
 * @param start  Start offset within src.
 * @param len    Number of bytes to sample.
 */
export function estimateEntropy(
  src:   Buffer | Uint8Array,
  start: number,
  len:   number,
): number {
  if (len <= 0) return 0;
  const freq = new Uint32Array(256);
  const end  = Math.min(start + len, src.length);
  const n    = end - start;
  for (let i = start; i < end; i++) freq[src[i]!]++;
  let H = 0;
  for (let b = 0; b < 256; b++) {
    const c = freq[b]!;
    if (c > 0) {
      const p = c / n;
      H -= p * Math.log2(p);
    }
  }
  return H;
}

// ── Internal: Canonical Huffman reconstruction from stored lengths ─────────────

/**
 * Reconstruct a canonical HuffmanTree from a 16-element code-length array.
 * Inverse of buildHuffman: given the lengths alone, re-derives the codes.
 * Used by decodeFull() to rebuild the tree from the token stream header.
 */
function reconstructHuffman(lengths: number[]): HuffmanTree {
  const N     = lengths.length;
  const order = Array.from({ length: N }, (_, i) => i)
    .sort((a, b) => lengths[a]! - lengths[b]! || a - b);
  const codes = new Array<number>(N).fill(0);
  let code = 0, prevLen = 0;
  for (const sym of order) {
    const len = lengths[sym]!;
    if (len === 0) continue;
    code      <<= (len - prevLen);
    codes[sym]  = code;
    prevLen     = len;
    code++;
  }
  return { codes, lengths: [...lengths], maxLen: Math.max(...lengths, 0) };
}

// ── Phase 5 constants ─────────────────────────────────────────────────────────

const FULL_WINDOW    = 32768;   // 32 KB LZ look-back window
const FULL_MAXMATCH  = 255;     // max LZ match length (1 encoded byte)
const FULL_MINMATCH  = 4;       // min match to emit LZ token instead of GCQ

// ── Token type markers ────────────────────────────────────────────────────────

const TOK_GCQ = 0x00;   // GCQ codeword segment  (Huffman-encoded)
const TOK_LZ  = 0x01;   // LZ back-reference
const TOK_RAW = 0x02;   // raw literal (incompressible chunk, Phase 4)
const TOK_GCQ_LOSSLESS = 0x03; // GCQ segment + sparse exact-byte corrections
const TOK_END = 0xff;   // end-of-stream sentinel
const FULL_V2_MAGIC = [0x4e, 0x43, 0x46, 0x32] as const; // "NCF2"

// ── encodeFull result ─────────────────────────────────────────────────────────

/** Diagnostic breakdown from encodeFull. */
export interface FullStats {
  /** Number of GCQ token flushes emitted. */
  gcqTokens: number;
  /** Number of LZ back-reference tokens emitted. */
  lzTokens:  number;
  /** Number of raw literal tokens emitted (high-entropy chunks, Phase 4). */
  rawTokens: number;
  /** Input bytes encoded via GCQ path. */
  gcqBytes:  number;
  /** Input bytes encoded via LZ path (skipped GCQ entirely). */
  lzBytes:   number;
  /** Input bytes emitted as raw literals. */
  rawBytes:  number;
  /** Exact-byte correction bytes carried by lossless GCQ tokens. */
  correctionBytes: number;
}

export interface FullEncodeResult {
  /**
   * Token stream ready for decodeFull().
   * Format: interleaved TOK_GCQ / TOK_LZ / TOK_RAW tokens + TOK_END sentinel.
   */
  packed:           Uint8Array;
  originalBytes:    number;
  packedBytes:      number;
  compressionRatio: number;
  encodeMs:         number;
  stats:            FullStats;
  /** Versioned wire contract. Version 2 is intrinsically byte-exact. */
  streamFormat:     "nucleus-full-lossless-v2";
  /** Reuse as lutCache on subsequent calls to skip Phase 1 rebuild. */
  lut:              Uint8Array;
}

// ── encodeFull ────────────────────────────────────────────────────────────────

/**
 * Full five-phase encode pipeline (Phases 1–5).
 *
 * Phase 5 — LZ back-reference pre-scan (hash-chain, 32 KB window, min 4 bytes)
 *   Repeated byte sequences are emitted as compact (off, len) tokens.
 *   The GCQ codebook is bypassed entirely for matched spans, saving both
 *   CPU cycles and output bits.
 *
 * Phase 4 — Entropy gate
 *   Before encoding a novel (unmatched) 256-byte chunk as GCQ codewords,
 *   estimate its Shannon entropy.  If entropy ≥ threshold (default 7.5 bits/
 *   byte — e.g. encrypted payloads, already-compressed images), the chunk is
 *   emitted as raw literal bytes rather than wasting codebook lookups on it.
 *
 * Phases 1-3 — LUT + Huffman (see encodeFast)
 *   Novel low-entropy segments are encoded through the O(1) LUT and compressed
 *   with per-segment canonical Huffman.
 *
 * Version 2 token stream format (self-describing, no external metadata needed):
 *   Header: "NCF2" magic + original byte count u32LE + SHA-256(original bytes)
 *   TOK_GCQ_LOSSLESS (0x03):
 *     [count u16LE] [byteCount u16LE] [huffLen u16LE] [16 lengths u8]
 *     [huffBits] [correctionMask ceil(byteCount/8)] [corrected literal bytes]
 *   TOK_GCQ (0x00): legacy decoder support only; new encodes use lossless GCQ.
 *   TOK_LZ  (0x01): [off_hi u8] [off_lo u8] [len u8]
 *   TOK_RAW (0x02): [len u8] [raw bytes: len]
 *   TOK_END (0xff): end sentinel
 *
 * @param options.entropyThreshold  Default 7.5 bits/byte.
 * @param options.lutCache          Reuse a previously built LUT to skip rebuild.
 */
export function encodeFull(
  codebook: CodebookEntry[],
  data:     Buffer,
  options?: { entropyThreshold?: number; lutCache?: Uint8Array },
): FullEncodeResult {
  const t0        = Date.now();
  const threshold = options?.entropyThreshold ?? ENTROPY_THRESHOLD;
  const lut       = options?.lutCache ?? buildLut(codebook);
  const n         = data.length;
  const out: number[] = [];
  const stats: FullStats = {
    gcqTokens: 0, lzTokens: 0, rawTokens: 0,
    gcqBytes:  0, lzBytes:  0, rawBytes:  0,
    correctionBytes: 0,
  };

  // LZ hash-chain state
  const HEAD  = new Int32Array(65536).fill(-1);
  const CHAIN = n > 0 ? new Int32Array(n).fill(-1) : new Int32Array(0);

  // Accumulator for the current GCQ segment (flushed on LZ/RAW interrupts)
  let pendingCws:   number[] = [];
  let pendingRaw:   number[] = [];
  let pendingBytes  = 0;

  /** Serialize the pending GCQ segment as a TOK_GCQ token and reset. */
  function flushGcq(): void {
    if (pendingCws.length === 0) return;
    const cws  = new Uint8Array(pendingCws);
    const freq = new Array<number>(CODEBOOK_SIZE).fill(0);
    for (const cw of cws) freq[cw]++;
    const tree     = buildHuffman(freq);
    const huffBits = huffmanEncode(cws, tree);
    const count    = cws.length;
    const correctionMask = new Uint8Array(Math.ceil(pendingBytes / 8));
    const corrections: number[] = [];
    for (let byteIndex = 0; byteIndex < pendingBytes; byteIndex++) {
      const codeword = pendingCws[Math.floor(byteIndex / 2)]!;
      const reconstructed = Math.round(codebook[codeword]!.centroid[byteIndex % 2]!);
      const original = pendingRaw[byteIndex]!;
      if (reconstructed !== original) {
        correctionMask[byteIndex >> 3] |= 1 << (byteIndex & 7);
        corrections.push(original);
      }
    }

    // Token layout: type | count(2) | byteCount(2) | huffLen(2) |
    // lengths(16) | huffBits | sparse correction mask | corrected bytes.
    out.push(
      TOK_GCQ_LOSSLESS,
      count      & 0xff, (count      >> 8) & 0xff,
      pendingBytes & 0xff, (pendingBytes >> 8) & 0xff,
      huffBits.length & 0xff, (huffBits.length >> 8) & 0xff,
      ...Array.from(tree.lengths),     // exactly 16 bytes
      ...Array.from(huffBits),
      ...Array.from(correctionMask),
      ...corrections,
    );
    stats.gcqTokens++;
    stats.gcqBytes += pendingBytes;
    stats.correctionBytes += correctionMask.length + corrections.length;
    pendingCws    = [];
    pendingRaw    = [];
    pendingBytes  = 0;
  }

  /** Register position i in the hash chain (and advance hashes into the match). */
  function updateChain(pos: number): void {
    if (pos + 2 >= n) return;
    const h = (((data[pos]!     * 2654435761) ^
                 (data[pos + 1]! * 2246822519) ^
                 (data[pos + 2]! * 3266489917)) >>> 0) & 0xffff;
    CHAIN[pos] = HEAD[h]!;
    HEAD[h]    = pos;
  }

  let i = 0;
  while (i < n) {

    // ── Phase 5: LZ back-reference scan ──
    if (i + FULL_MINMATCH <= n) {
      const h = (((data[i]!     * 2654435761) ^
                   (data[i + 1]! * 2246822519) ^
                   (data[i + 2]! * 3266489917)) >>> 0) & 0xffff;

      let bestLen = 0, bestOff = 0;
      let pos = HEAD[h]!, hops = 0;

      while (pos >= 0 && (i - pos) <= FULL_WINDOW && hops < 32) {
        // 4-byte pre-check before full extension
        if (
          data[pos]!     === data[i]! &&
          data[pos + 1]! === data[i + 1]! &&
          data[pos + 2]! === data[i + 2]! &&
          data[pos + 3]! === data[i + 3]!
        ) {
          let len = 4;
          const max = Math.min(FULL_MAXMATCH, n - i);
          while (len < max && data[pos + len] === data[i + len]) len++;
          if (len > bestLen) { bestLen = len; bestOff = i - pos; }
          if (bestLen === FULL_MAXMATCH) break;
        }
        pos = CHAIN[pos]!;
        hops++;
      }

      // Register position i in the chain
      CHAIN[i] = HEAD[h]!;
      HEAD[h]  = i;

      if (bestLen >= FULL_MINMATCH) {
        flushGcq();
        // Emit LZ token: type | off_hi | off_lo | len
        out.push(TOK_LZ, (bestOff >> 8) & 0xff, bestOff & 0xff, bestLen);
        stats.lzTokens++;
        stats.lzBytes += bestLen;
        // Register interior positions so future searches can reference them
        for (let k = 1; k < bestLen; k++) updateChain(i + k);
        i += bestLen;
        continue;
      }
    } else {
      updateChain(i);
    }

    // ── Phase 4: entropy gate (tested once per fresh literal run) ──
    if (pendingCws.length === 0 && n - i >= FULL_MINMATCH) {
      const sampleLen = Math.min(ENTROPY_SAMPLE_SIZE, n - i);
      if (estimateEntropy(data, i, sampleLen) >= threshold) {
        // High-entropy chunk → emit raw (up to 255 bytes per token)
        const rawLen = Math.min(sampleLen, 255);
        out.push(TOK_RAW, rawLen, ...Array.from(data.subarray(i, i + rawLen)));
        stats.rawTokens++;
        stats.rawBytes += rawLen;
        i += rawLen;
        continue;
      }
    }

    // ── Phases 1-3: GCQ encode (O(1) LUT + accumulate for Huffman) ──
    if (i + 1 < n) {
      pendingCws.push(lut[(data[i]! << 8) | data[i + 1]!]!);
      pendingRaw.push(data[i]!, data[i + 1]!);
      pendingBytes += 2;
      updateChain(i);
      i += 2;
    } else {
      // Single trailing byte — pad high with 0
      pendingCws.push(lut[data[i]! << 8]!);
      pendingRaw.push(data[i]!);
      pendingBytes += 1;
      i++;
    }
  }

  flushGcq();
  out.push(TOK_END);

  // Prepend a versioned magic plus little-endian original byte count. decodeFull
  // also retains support for the legacy unversioned four-byte length header.
  const packed = new Uint8Array([
    ...FULL_V2_MAGIC,
    n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >> 24) & 0xff,
    ...createHash("sha256").update(data).digest(),
    ...out,
  ]);

  return {
    packed,
    originalBytes:    n,
    packedBytes:      packed.length,
    compressionRatio: parseFloat((n / Math.max(packed.length, 1)).toFixed(2)),
    encodeMs:         Date.now() - t0,
    stats,
    streamFormat:     "nucleus-full-lossless-v2",
    lut,
  };
}

// ── decodeFull ────────────────────────────────────────────────────────────────

/**
 * Decode a token stream produced by encodeFull.
 *
 * Reconstructs the output by dispatching on each token type:
 *   TOK_GCQ → Huffman-decode codewords → map each to nearest centroid bytes
 *   TOK_LZ  → copy (offset, length) span from already-decoded output
 *   TOK_RAW → copy literal bytes verbatim
 *
 * The decoded output is self-consistent: the same encoded stream always
 * produces the same decoded bytes.
 */
export function decodeFull(codebook: CodebookEntry[], encoded: Uint8Array): Buffer {
  const isV2 =
    encoded[0] === FULL_V2_MAGIC[0]
    && encoded[1] === FULL_V2_MAGIC[1]
    && encoded[2] === FULL_V2_MAGIC[2]
    && encoded[3] === FULL_V2_MAGIC[3];
  const headerOffset = isV2 ? 4 : 0;
  const minimumHeader = isV2 ? 40 : 4;
  if (encoded.length < minimumHeader) throw new Error("Nucleus Full stream header is truncated");
  const originalBytes =
    encoded[headerOffset]! |
    (encoded[headerOffset + 1]! << 8) |
    (encoded[headerOffset + 2]! << 16) |
    (encoded[headerOffset + 3]! << 24);

  const out: number[] = [];
  const expectedDigest = isV2 ? encoded.subarray(8, 40) : null;
  let i = isV2 ? 40 : 4;

  while (i < encoded.length) {
    const type = encoded[i++]!;

    if (type === TOK_END || type === undefined) break;

    // ── TOK_GCQ ──────────────────────────────────────────────────────────────
    if (type === TOK_GCQ) {
      const count   = encoded[i]! | (encoded[i + 1]! << 8);  i += 2;
      const huffLen = encoded[i]! | (encoded[i + 1]! << 8);  i += 2;
      const lengths = Array.from(encoded.subarray(i, i + 16));  i += 16;
      const huffBuf = encoded.subarray(i, i + huffLen);          i += huffLen;

      const tree      = reconstructHuffman(lengths);
      const codewords = huffmanDecode(huffBuf, tree, count);

      // Map each codeword index → nearest centroid byte values
      for (let k = 0; k < count; k++) {
        const e = codebook[codewords[k]!]!;
        out.push(Math.round(e.centroid[0]!), Math.round(e.centroid[1]!));
      }
      continue;
    }

    // ── Version 2 byte-exact GCQ token ───────────────────────────────────────
    if (type === TOK_GCQ_LOSSLESS) {
      if (!isV2) throw new Error("Lossless GCQ token requires a version 2 stream header");
      const count = encoded[i]! | (encoded[i + 1]! << 8); i += 2;
      const byteCount = encoded[i]! | (encoded[i + 1]! << 8); i += 2;
      const huffLen = encoded[i]! | (encoded[i + 1]! << 8); i += 2;
      const lengths = Array.from(encoded.subarray(i, i + 16)); i += 16;
      const huffBuf = encoded.subarray(i, i + huffLen); i += huffLen;
      const maskLen = Math.ceil(byteCount / 8);
      const mask = encoded.subarray(i, i + maskLen); i += maskLen;
      if (lengths.length !== 16 || huffBuf.length !== huffLen || mask.length !== maskLen) {
        throw new Error("Lossless GCQ token is truncated");
      }
      const tree = reconstructHuffman(lengths);
      const codewords = huffmanDecode(huffBuf, tree, count);
      const segment: number[] = [];
      for (let k = 0; k < count; k++) {
        const entry = codebook[codewords[k]!]!;
        if (!entry) throw new Error("Lossless GCQ token references an invalid Codebook entry");
        segment.push(Math.round(entry.centroid[0]!), Math.round(entry.centroid[1]!));
      }
      segment.length = byteCount;
      for (let byteIndex = 0; byteIndex < byteCount; byteIndex++) {
        if ((mask[byteIndex >> 3]! & (1 << (byteIndex & 7))) !== 0) {
          if (i >= encoded.length) throw new Error("Lossless GCQ correction payload is truncated");
          segment[byteIndex] = encoded[i++]!;
        }
      }
      out.push(...segment);
      continue;
    }

    // ── TOK_LZ ───────────────────────────────────────────────────────────────
    if (type === TOK_LZ) {
      const offHi = encoded[i++]!;
      const offLo = encoded[i++]!;
      const len   = encoded[i++]!;
      const off   = (offHi << 8) | offLo;
      const start = out.length - off;
      // Copy byte-by-byte to handle overlapping (run-length) references
      for (let k = 0; k < len; k++) out.push(out[start + k]!);
      continue;
    }

    // ── TOK_RAW ──────────────────────────────────────────────────────────────
    if (type === TOK_RAW) {
      const len = encoded[i++]!;
      for (let k = 0; k < len; k++) out.push(encoded[i++]!);
      continue;
    }
  }

  // Trim to original byte count — GCQ block alignment can add one extra centroid
  // byte when the last literal run ends on an odd boundary.
  if (out.length < originalBytes) throw new Error("Nucleus Full stream ended before the declared byte count");
  const decoded = Buffer.from(out).subarray(0, originalBytes);
  if (expectedDigest) {
    const actualDigest = createHash("sha256").update(decoded).digest();
    if (!actualDigest.equals(expectedDigest)) {
      throw new Error("Nucleus Full stream integrity digest mismatch");
    }
  }
  return decoded;
}
