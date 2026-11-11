/**
 * Nucleus Codec — Guardian Posse's own adaptive compression codec.
 *
 * Built entirely from Guardian Posse inventions:
 *   GCQ   (GP-#34) — Geometric Centroid Quantization codebook construction
 *   APWR  (GP-#36) — Wear-leveled codeword assignment (write rotation)
 *   PCM-I          — Wear Oracle: hot/cold entry tracking
 *   PCM-II (KWW)   — Phase-coherence forgetting gate on temporal admission
 *   CRTA  (GP-#01) — Keyed round-trip attestation tag on every compressed block
 *
 * No Nucleus SDK dependency. Runs entirely in the browser (pure-JS HMAC).
 * "bits" here are real: each 2-byte input block is assigned a 4-bit codeword
 * (one of K=16 GCQ centroid indices).
 *
 * HONEST SCOPE:
 *   This is a demo-grade implementation of the Nucleus codec design.
 *   Centroid updates use exponential moving average (GCQ-lite).
 *   APWR uses a distance-penalty model (not full physical PCM wear simulation).
 *   KWW gate is applied to the block Hamming weight vs. a phase-coherent threshold.
 *   CRTA tags are real HMAC-SHA256 over a canonical JSON tuple (pure-JS, keyed).
 */

import { hmacSha256hex, sha256hex } from "@workspace/verigate-contract";

// ── Constants ─────────────────────────────────────────────────────────────────

export const NUCLEUS_K               = 16;     // codebook size (4-bit codewords)
export const NUCLEUS_BLOCK_BYTES     = 2;      // bytes per block (bigram)
export const NUCLEUS_CODEBOOK_ID     = "nucleus-gcq-v1";
export const NUCLEUS_DEMO_KEY_HEX    =         // 32-byte demo key (not secret in demo)
  "4e75636c6575734b657947756172646961506f737365303031323334353637383930";

const GCQ_ALPHA      = 0.80;   // centroid EMA sticky factor (0=instant, 1=frozen)
const KWW_TAU_MS     = 700;    // KWW time constant (ms)
const KWW_BETA       = 0.75;   // KWW stretch exponent
const APWR_SCALE     = 4.0;    // penalty multiplier for worn centroids
const WEAR_MIN_USES  = 5;      // minimum uses to be "worn"
const WEAR_FACTOR    = 2.0;    // must exceed this × average to be worn

// ── Types ─────────────────────────────────────────────────────────────────────

export interface NucleusEntry {
  idx:          number;
  centroid:     number[];   // NUCLEUS_BLOCK_BYTES byte values (float for EMA)
  uses:         number;
  worn:         boolean;
}

export interface NucleusBlock {
  seq:            number;
  hexIn:          string;   // 2-byte input block as hex (4 chars)
  codeword:       number;   // 0-15 (4 bits)
  centroidHex:    string;
  distanceBits:   number;   // Hamming distance to assigned centroid
  apwrRotated:    boolean;  // APWR rerouted away from worn centroid
  forgetGate:     number;   // KWW f(Δt) — temporal phase coherence
  normAdmitted:   boolean;  // temporal norm gate passed
  normThreshold:  number;   // KWW-derived threshold
  hammingNorm:    number;   // Hamming weight of input block
  prevTag:        string;
  crtaTag:        string;
  codebookVersion: string;
  ms:             number;   // encode latency
}

export interface NucleusState {
  entries:      NucleusEntry[];
  blocks:       NucleusBlock[];
  prevTag:      string;
  sessionId:    string;
  lastEncodeMs: number;
  seq:          number;
  evoCount:     number;     // centroid updates
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function strToHex(s: string): string {
  return Array.from(new TextEncoder().encode(s), b => b.toString(16).padStart(2, "0")).join("");
}

function hammingWeight(bytes: number[]): number {
  let n = 0;
  for (const b of bytes) {
    let v = b & 0xff;
    v = v - ((v >> 1) & 0x55);
    v = (v & 0x33) + ((v >> 2) & 0x33);
    n += (v + (v >> 4)) & 0x0f;
  }
  return n;
}

function xorDist(a: number[], b: number[]): number {
  return hammingWeight(a.map((v, i) => v ^ (b[i] ?? 0)));
}

function kww(dtMs: number): number {
  if (dtMs <= 0) return 1;
  return Math.exp(-Math.pow(dtMs / KWW_TAU_MS, KWW_BETA));
}

function canonical(obj: Record<string, unknown>): string {
  const sorted: Record<string, unknown> = {};
  for (const k of Object.keys(obj).sort()) sorted[k] = obj[k];
  return JSON.stringify(sorted);
}

function centroidHex(entry: NucleusEntry): string {
  return entry.centroid.map(v => Math.round(v).toString(16).padStart(2, "0")).join("");
}

// ── Codec class ───────────────────────────────────────────────────────────────

export class NucleusCodec {
  state: NucleusState;

  constructor() {
    this.state = this._init();
  }

  private _init(): NucleusState {
    const sessionId = sha256hex(
      strToHex(`nucleus-${Date.now()}-${Math.random()}`)
    ).slice(0, 16);

    const entries: NucleusEntry[] = Array.from({ length: NUCLEUS_K }, (_, i) => ({
      idx:      i,
      centroid: Array(NUCLEUS_BLOCK_BYTES).fill(i * (256 / NUCLEUS_K)),
      uses:     0,
      worn:     false,
    }));

    return {
      entries,
      blocks:       [],
      prevTag:      "genesis",
      sessionId,
      lastEncodeMs: 0,
      seq:          0,
      evoCount:     0,
    };
  }

  reset(): void {
    this.state = this._init();
  }

  /** Current codebook version = SHA-256 of all concatenated centroid bytes. */
  codebookVersion(): string {
    const flat = this.state.entries.flatMap(e => e.centroid.map(v => Math.round(v)));
    return sha256hex(strToHex(flat.join(","))).slice(0, 16);
  }

  /**
   * Encode a 2-byte block with GCQ + APWR + KWW + CRTA.
   * Returns the compressed block descriptor.
   */
  encode(blockBytes: number[]): NucleusBlock {
    const t0 = performance.now();
    const { state } = this;

    // ── KWW phase-coherence gate ─────────────────────────────────────────────
    const dtMs = state.lastEncodeMs === 0 ? 700 : Date.now() - state.lastEncodeMs;
    const fg = kww(dtMs);
    // Max Hamming weight for BLOCK_BYTES bytes = BLOCK_BYTES×8
    const maxHW = NUCLEUS_BLOCK_BYTES * 8;
    const normThreshold = maxHW * fg * 1.5; // generous gate (1.5× factor)
    const hw = hammingWeight(blockBytes);
    const normAdmitted = hw <= normThreshold;

    // ── GCQ + APWR: find best centroid ───────────────────────────────────────
    const totalUses  = state.entries.reduce((s, e) => s + e.uses, 0);
    const avgUse     = totalUses / NUCLEUS_K;

    let bestIdx  = 0;
    let bestScore = Infinity;
    let firstChoiceIdx = 0;
    let firstChoiceScore = Infinity;

    for (const entry of state.entries) {
      const rawDist = xorDist(blockBytes, entry.centroid.map(Math.round));

      // PCM-I wear oracle
      const worn = entry.uses >= WEAR_MIN_USES && entry.uses > avgUse * WEAR_FACTOR;

      // APWR penalty: add fractional wear-distance penalty to worn centroids
      const apwrPenalty = worn
        ? (entry.uses / (avgUse + 1)) * APWR_SCALE
        : 0;

      const score = rawDist + apwrPenalty;

      if (rawDist < firstChoiceScore) {
        firstChoiceScore = rawDist;
        firstChoiceIdx   = entry.idx;
      }
      if (score < bestScore) {
        bestScore = score;
        bestIdx   = entry.idx;
      }
    }

    const apwrRotated = bestIdx !== firstChoiceIdx;

    // ── GCQ centroid update (online EMA) ────────────────────────────────────
    const chosen = state.entries[bestIdx]!;
    chosen.centroid = chosen.centroid.map(
      (cv, i) => GCQ_ALPHA * cv + (1 - GCQ_ALPHA) * (blockBytes[i] ?? 0)
    );
    chosen.uses++;

    // Update worn flags for all entries
    const newTotal = state.entries.reduce((s, e) => s + e.uses, 0);
    const newAvg   = newTotal / NUCLEUS_K;
    for (const e of state.entries) {
      e.worn = e.uses >= WEAR_MIN_USES && e.uses > newAvg * WEAR_FACTOR;
    }

    if (apwrRotated) state.evoCount++;

    // ── CRTA tag ─────────────────────────────────────────────────────────────
    const codeword    = bestIdx;
    const bits        = codeword.toString(16).padStart(2, "0");
    const cbVer       = this.codebookVersion();
    const tagMaterial = canonical({
      codebookId:      NUCLEUS_CODEBOOK_ID,
      codebookVersion: cbVer,
      bits,
      seq:    state.seq,
      prevTag: state.prevTag,
    });
    const crtaTag = hmacSha256hex(NUCLEUS_DEMO_KEY_HEX, strToHex(tagMaterial));

    const block: NucleusBlock = {
      seq:             state.seq,
      hexIn:           blockBytes.map(b => b.toString(16).padStart(2, "0")).join(""),
      codeword,
      centroidHex:     centroidHex(chosen),
      distanceBits:    xorDist(blockBytes, chosen.centroid.map(Math.round)),
      apwrRotated,
      forgetGate:      fg,
      normAdmitted,
      normThreshold,
      hammingNorm:     hw,
      prevTag:         state.prevTag,
      crtaTag,
      codebookVersion: cbVer,
      ms:              performance.now() - t0,
    };

    state.blocks.push(block);
    state.prevTag      = crtaTag;
    state.lastEncodeMs = Date.now();
    state.seq++;

    return block;
  }

  /**
   * Compress a UTF-8 string into a sequence of Nucleus blocks.
   * Returns the blocks and the compressed hex string (4 bits per block).
   */
  compressText(text: string): { blocks: NucleusBlock[]; compressedHex: string } {
    const bytes = Array.from(new TextEncoder().encode(text));
    // Pad to even length
    if (bytes.length % NUCLEUS_BLOCK_BYTES !== 0) bytes.push(0);

    const blocks: NucleusBlock[] = [];
    for (let i = 0; i < bytes.length; i += NUCLEUS_BLOCK_BYTES) {
      const chunk = bytes.slice(i, i + NUCLEUS_BLOCK_BYTES);
      blocks.push(this.encode(chunk));
    }

    // Pack 4-bit codewords into hex bytes (2 codewords per byte)
    const nibbles: number[] = blocks.map(b => b.codeword);
    const packed: string[] = [];
    for (let i = 0; i < nibbles.length; i += 2) {
      const hi = nibbles[i] ?? 0;
      const lo = nibbles[i + 1] ?? 0;
      packed.push(((hi << 4) | lo).toString(16).padStart(2, "0"));
    }

    return { blocks, compressedHex: packed.join("") };
  }

  get compressionRatio(): number {
    const { blocks } = this.state;
    if (blocks.length === 0) return 0;
    const originalBits    = blocks.length * NUCLEUS_BLOCK_BYTES * 8;
    const compressedBits  = blocks.length * 4; // 4 bits per codeword
    return originalBits / compressedBits;
  }

  get admitRate(): number {
    const { blocks } = this.state;
    if (blocks.length === 0) return 0;
    return blocks.filter(b => b.normAdmitted).length / blocks.length;
  }
}
