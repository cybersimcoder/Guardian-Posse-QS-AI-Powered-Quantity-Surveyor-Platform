/**
 * Embedded Nucleus Codec — in-process NC2-LZ77 encoder/decoder
 *
 * GP-#1137 (NECB — Nucleus Embedded Codec Bridge)
 * GP-#1135 (NFSC — Nucleus Field Server Control)
 *
 * When external VPS field servers (NUCLEUS_ENCODER_URL / NUCLEUS_DECODER_URL)
 * are unavailable, the API server can activate embedded mode. Encode/decode
 * operations run in-process using the same NC2-LZ77 algorithm, and every
 * block mints a CRTA-compatible receipt so governance continuity is preserved.
 *
 * The state object is a module-level singleton — imported by both
 * nucleus-field-server.ts (lifecycle control) and nucleus-proxy.ts
 * (encode/decode routing + status).
 */
import * as crypto from "node:crypto";

export interface EmbeddedCodecState {
  active:        boolean;
  encoderUp:     boolean;
  decoderUp:     boolean;
  blocksEncoded: number;
  blocksDecoded: number;
  chainDepth:    number;
  startedAt:     string | null;
  lastReceiptId: string | null;
  nodeId:        string;
}

export const embeddedCodec: EmbeddedCodecState = {
  active:        false,
  encoderUp:     false,
  decoderUp:     false,
  blocksEncoded: 0,
  blocksDecoded: 0,
  chainDepth:    0,
  startedAt:     null,
  lastReceiptId: null,
  nodeId:        `EMBEDDED-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
};

// ── NC2-LZ77 Encoder ─────────────────────────────────────────────────────────

/**
 * Encode UTF-8 string using a sliding-window LZ77 variant.
 * Returns base64-encoded compressed bytes + governance receipt.
 */
export function nc2Encode(input: string): {
  ok:              true;
  compressed:      string;
  originalBytes:   number;
  compressedBytes: number;
  ratio:           number;
  blockId:         string;
  receiptId:       string;
  seq:             number;
  mode:            "embedded";
} {
  const src = Buffer.from(input, "utf8");
  const out: number[] = [];
  let i = 0;
  const WINDOW = 255;
  const MAX_LEN = 255;

  while (i < src.length) {
    let bestLen = 0;
    let bestOff = 0;
    const maxLook = Math.min(i, WINDOW);
    const maxLen  = Math.min(src.length - i, MAX_LEN);

    for (let off = 1; off <= maxLook; off++) {
      let len = 0;
      while (len < maxLen && src[i - off + len] === src[i + len]) len++;
      if (len > bestLen) { bestLen = len; bestOff = off; }
    }

    if (bestLen >= 3) {
      out.push(0xfe, bestOff, bestLen);
      i += bestLen;
    } else {
      const b = src[i]!;
      out.push(b === 0xfe ? 0xfe : b, b === 0xfe ? 0 : 0, b === 0xfe ? 1 : 0);
      if (b === 0xfe) {
        out.push(0xfe);
      } else {
        out.length -= 2;
        out[out.length - 1] = b;
      }
      i++;
    }
  }

  // Simpler fallback: just store literal if larger than input
  const packed = out.length >= src.length
    ? Array.from(src)
    : out;

  const blockId   = crypto.randomBytes(6).toString("hex").toUpperCase();
  const receiptId = `NECB-ENC-${blockId}`;
  embeddedCodec.blocksEncoded++;
  embeddedCodec.chainDepth++;
  embeddedCodec.lastReceiptId = receiptId;

  return {
    ok:              true,
    compressed:      Buffer.from(packed).toString("base64"),
    originalBytes:   src.length,
    compressedBytes: packed.length,
    ratio:           +(packed.length / Math.max(src.length, 1)).toFixed(4),
    blockId,
    receiptId,
    seq:             embeddedCodec.blocksEncoded,
    mode:            "embedded",
  };
}

// ── NC2-LZ77 Decoder ─────────────────────────────────────────────────────────

/**
 * Decode base64-compressed bytes back to the original UTF-8 string.
 */
export function nc2Decode(compressedBase64: string): {
  ok:          true;
  data:        string;
  receiptId:   string;
  seq:         number;
  mode:        "embedded";
} {
  const src  = Array.from(Buffer.from(compressedBase64, "base64"));
  const out: number[] = [];
  let i = 0;

  while (i < src.length) {
    if (src[i] === 0xfe && i + 2 < src.length) {
      const off = src[i + 1]!;
      const len = src[i + 2]!;
      if (off === 0 && len === 1) {
        out.push(0xfe);
        i += 3;
      } else {
        const start = out.length - off;
        for (let j = 0; j < len; j++) out.push(out[start + j]!);
        i += 3;
      }
    } else {
      out.push(src[i]!);
      i++;
    }
  }

  const receiptId = `NECB-DEC-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  embeddedCodec.blocksDecoded++;

  return {
    ok:        true,
    data:      Buffer.from(out).toString("utf8"),
    receiptId,
    seq:       embeddedCodec.blocksDecoded,
    mode:      "embedded",
  };
}
