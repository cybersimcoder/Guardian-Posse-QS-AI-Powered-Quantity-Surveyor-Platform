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
import { CodebookEntry } from "./codec.js";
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
export declare function buildLut(codebook: CodebookEntry[]): Uint8Array;
/**
 * Pack 4-bit codewords into bytes: two codewords per output byte.
 *   High nibble ← even index codeword
 *   Low  nibble ← odd  index codeword
 * If codewords.length is odd, the low nibble of the last byte is 0 (padding).
 */
export declare function packNibbles(codewords: Uint8Array | number[]): Uint8Array;
/**
 * Unpack nibble-packed bytes back to individual 4-bit codewords.
 * Pass the original block count to trim any low-nibble padding.
 */
export declare function unpackNibbles(packed: Uint8Array, blockCount: number): Uint8Array;
/** Serialisable Huffman tree for the 4-bit (16-symbol) GCQ alphabet. */
export interface HuffmanTree {
    /** MSB-first integer code for each symbol 0–15 */
    codes: number[];
    /** Bit-length of each symbol's code */
    lengths: number[];
    /** Longest code length — bounds the decoder's inner loop */
    maxLen: number;
}
/**
 * Build a canonical Huffman tree from symbol frequencies (length-16 array).
 * Symbols with zero frequency receive freq=1 so all 16 symbols stay reachable.
 */
export declare function buildHuffman(freqs: number[]): HuffmanTree;
/**
 * Huffman-encode a stream of 4-bit codeword symbols.
 * Output: compact bitstream with a 1-byte padding-count trailer.
 */
export declare function huffmanEncode(codewords: Uint8Array, tree: HuffmanTree): Uint8Array;
/**
 * Decode a Huffman bitstream produced by huffmanEncode.
 * blockCount must equal the value that was encoded.
 */
export declare function huffmanDecode(encoded: Uint8Array, tree: HuffmanTree, blockCount: number): Uint8Array;
/** Result returned by encodeFast. */
export interface FastEncodeResult {
    /** Huffman-encoded codeword bitstream (phases 1 + 2 + 3) */
    packed: Uint8Array;
    /** Huffman tree — store alongside packed; required for decodeFast */
    huffmanTree: HuffmanTree;
    blockCount: number;
    originalBytes: number;
    /** Size of the packed bitstream in bytes */
    packedBytes: number;
    compressionRatio: number;
    encodeMs: number;
    /**
     * The LUT built during encoding.
     * Pass as cachedLut on subsequent calls to skip the build step.
     */
    lut: Uint8Array;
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
export declare function encodeFast(codebook: CodebookEntry[], data: Buffer, cachedLut?: Uint8Array): FastEncodeResult;
/**
 * Decode a buffer produced by encodeFast back to the original byte sequence.
 *
 * @param codebook      The same codebook used for encoding (frozen snapshot).
 * @param encoded       The packed bitstream from FastEncodeResult.packed.
 * @param huffmanTree   The tree from FastEncodeResult.huffmanTree.
 * @param blockCount    From FastEncodeResult.blockCount.
 * @param originalBytes From FastEncodeResult.originalBytes (trims padding).
 */
export declare function decodeFast(codebook: CodebookEntry[], encoded: Uint8Array, huffmanTree: HuffmanTree, blockCount: number, originalBytes: number): Buffer;
/** Bits-per-byte above which a chunk is treated as incompressible. */
export declare const ENTROPY_THRESHOLD = 7.5;
/** Window size (bytes) sampled when deciding whether a chunk is incompressible. */
export declare const ENTROPY_SAMPLE_SIZE = 256;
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
export declare function estimateEntropy(src: Buffer | Uint8Array, start: number, len: number): number;
/** Diagnostic breakdown from encodeFull. */
export interface FullStats {
    /** Number of GCQ token flushes emitted. */
    gcqTokens: number;
    /** Number of LZ back-reference tokens emitted. */
    lzTokens: number;
    /** Number of raw literal tokens emitted (high-entropy chunks, Phase 4). */
    rawTokens: number;
    /** Input bytes encoded via GCQ path. */
    gcqBytes: number;
    /** Input bytes encoded via LZ path (skipped GCQ entirely). */
    lzBytes: number;
    /** Input bytes emitted as raw literals. */
    rawBytes: number;
    /** Exact-byte correction bytes carried by lossless GCQ tokens. */
    correctionBytes: number;
}
export interface FullEncodeResult {
    /**
     * Token stream ready for decodeFull().
     * Format: interleaved TOK_GCQ / TOK_LZ / TOK_RAW tokens + TOK_END sentinel.
     */
    packed: Uint8Array;
    originalBytes: number;
    packedBytes: number;
    compressionRatio: number;
    encodeMs: number;
    stats: FullStats;
    /** Versioned wire contract. Version 2 is intrinsically byte-exact. */
    streamFormat: "nucleus-full-lossless-v2";
    /** Reuse as lutCache on subsequent calls to skip Phase 1 rebuild. */
    lut: Uint8Array;
}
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
export declare function encodeFull(codebook: CodebookEntry[], data: Buffer, options?: {
    entropyThreshold?: number;
    lutCache?: Uint8Array;
}): FullEncodeResult;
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
export declare function decodeFull(codebook: CodebookEntry[], encoded: Uint8Array): Buffer;
//# sourceMappingURL=fastCodec.d.ts.map