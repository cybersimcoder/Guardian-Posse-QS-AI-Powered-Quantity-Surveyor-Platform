/**
 * Embedded Nucleus Codec — in-process NC2-LZ77 v2 encoder/decoder
 *
 * GP-#1137 (NECB — Nucleus Embedded Codec Bridge)
 * GP-#1135 (NFSC — Nucleus Field Server Control)
 *
 * When external VPS field servers are unavailable, the API server activates
 * embedded mode.  Every block mints a CRTA-compatible receipt so governance
 * continuity is preserved.
 *
 * v2 algorithm improvements vs. the original NC2-LZ77:
 *   • Hash-chain matching — O(hops) per position instead of O(WINDOW) brute-force
 *   • 32 KB sliding window (was 255 bytes) — captures longer repeated patterns
 *   • 2-byte offset encoding (was 1-byte) — supports the larger window
 *   • Match token: 0xfe off_hi off_lo len  (4 bytes, offset ≥ 1)
 *   • Literal 0xfe sentinel: 0xfe 0x00 0x00  (3 bytes, offset = 0 = impossible match)
 *   • All other bytes emitted as single literals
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

// ── NC2-LZ77 v2 Encoder ───────────────────────────────────────────────────────

const WINDOW_SIZE = 32768;   // 32 KB sliding window
const MAX_MATCH   = 255;     // max match length (fits in 1 byte)
const MIN_MATCH   = 3;       // minimum length to emit a back-reference

/**
 * Encode UTF-8 string using hash-chain LZ77 with a 32 KB window.
 * Returns base64-encoded compressed bytes + governance receipt.
 */
export function nc2Encode(input: string | Buffer, options: { observe?: boolean } = {}): {
  ok:              true;
  compressed:      string;
  originalBytes:   number;
  compressedBytes: number;
  ratio:           number;
  blockId:         string;
  receiptId:       string;
  seq:             number;
  mode:            "embedded";
  strategy:        "packed" | "raw-passthrough";
} {
  const src = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  const n   = src.length;
  const out: number[] = [];

  if (n > 0) {
    // Hash table: 16-bit hash → most-recent position (Int32Array for signed -1 sentinel)
    const HEAD  = new Int32Array(65536).fill(-1);
    // Chain: position → previous position with the same hash
    const CHAIN = new Int32Array(n).fill(-1);

    let i = 0;
    while (i < n) {
      // Tail too short for a 3-byte hash — emit as literals
      if (i + MIN_MATCH - 1 >= n) {
        const b = src[i]!;
        if (b === 0xfe) out.push(0xfe, 0x00, 0x00);
        else             out.push(b);
        i++;
        continue;
      }

      // FNV-inspired 16-bit hash over 3 bytes for good distribution
      const h = (((src[i]! * 2654435761) ^
                   (src[i + 1]! * 2246822519) ^
                   (src[i + 2]! * 3266489917)) >>> 0) & 0xffff;

      // Walk the hash chain to find the best match in the window
      let bestLen = 0;
      let bestOff = 0;
      let pos     = HEAD[h]!;
      let hops    = 0;

      while (pos >= 0 && (i - pos) <= WINDOW_SIZE && hops < 32) {
        // Quick 3-byte pre-check before extending
        if (
          src[pos]!     === src[i]! &&
          src[pos + 1]! === src[i + 1]! &&
          src[pos + 2]! === src[i + 2]!
        ) {
          let len = 3;
          const maxLen = Math.min(MAX_MATCH, n - i);
          while (len < maxLen && src[pos + len] === src[i + len]) len++;
          if (len > bestLen) {
            bestLen = len;
            bestOff = i - pos;
            if (bestLen === MAX_MATCH) break;   // can't improve further
          }
        }
        pos = CHAIN[pos]!;
        hops++;
      }

      // Register current position in hash chain
      CHAIN[i] = HEAD[h]!;
      HEAD[h]  = i;

      if (bestLen >= MIN_MATCH) {
        // Emit match token: 0xfe off_hi off_lo len  (4 bytes)
        out.push(0xfe, (bestOff >> 8) & 0xff, bestOff & 0xff, bestLen);

        // Update hash chain for interior positions of the matched span
        // so future searches can reference them
        for (let k = 1; k < bestLen; k++) {
          if (i + k + 2 < n) {
            const hk = (((src[i + k]! * 2654435761) ^
                          (src[i + k + 1]! * 2246822519) ^
                          (src[i + k + 2]! * 3266489917)) >>> 0) & 0xffff;
            CHAIN[i + k] = HEAD[hk]!;
            HEAD[hk]     = i + k;
          }
        }
        i += bestLen;
      } else {
        // Emit literal
        const b = src[i]!;
        if (b === 0xfe) out.push(0xfe, 0x00, 0x00);
        else             out.push(b);
        i++;
      }
    }
  }

  // Fall back to uncompressed if compression expanded the data
  const usedRawPassthrough = out.length >= n;
  const packed = usedRawPassthrough ? Array.from(src) : out;

  const blockId   = crypto.randomBytes(6).toString("hex").toUpperCase();
  const receiptId = `NECB-ENC-${blockId}`;
  if (options.observe !== false) {
    embeddedCodec.blocksEncoded++;
    embeddedCodec.chainDepth++;
    embeddedCodec.lastReceiptId = receiptId;
  }

  return {
    ok:              true,
    compressed:      Buffer.from(packed).toString("base64"),
    originalBytes:   n,
    compressedBytes: packed.length,
    ratio:           +(packed.length / Math.max(n, 1)).toFixed(4),
    blockId,
    receiptId,
    seq:             embeddedCodec.blocksEncoded,
    mode:            "embedded",
    strategy:        usedRawPassthrough ? "raw-passthrough" : "packed",
  };
}

// ── NC2-LZ77 v2 Decoder ───────────────────────────────────────────────────────

/**
 * Decode base64-compressed bytes produced by nc2Encode back to the original
 * UTF-8 string.
 *
 * Token format (v2):
 *   0xfe  0x00  0x00          → literal 0xfe byte (offset = 0 sentinel)
 *   0xfe  off_hi  off_lo  len → back-reference: copy len bytes from (pos - offset)
 *   <any other byte>           → literal byte
 */
export function nc2Decode(compressedBase64: string): {
  ok:          true;
  data:        string;
  receiptId:   string;
  seq:         number;
  mode:        "embedded";
} {
  const src = Buffer.from(compressedBase64, "base64");
  const out: number[] = [];
  let i = 0;

  while (i < src.length) {
    if (src[i] === 0xfe) {
      // Need at least 2 more bytes to read the offset
      if (i + 2 >= src.length) { out.push(0xfe); i++; continue; }

      const offHi = src[i + 1]!;
      const offLo = src[i + 2]!;
      const off   = (offHi << 8) | offLo;

      if (off === 0) {
        // Sentinel: literal 0xfe byte
        out.push(0xfe);
        i += 3;
      } else {
        // Back-reference: need 1 more byte for length
        if (i + 3 >= src.length) { out.push(0xfe); i++; continue; }
        const len   = src[i + 3]!;
        const start = out.length - off;
        for (let j = 0; j < len; j++) {
          // Copy byte by byte to handle overlapping (run-length) references
          out.push(out[start + j]!);
        }
        i += 4;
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

/**
 * Strict NC2 decoder for governed local operations.
 *
 * The legacy decoder above remains permissive for compatibility with older
 * field payloads. New governed work must reject malformed or resource-heavy
 * input instead of attempting a best-effort decode.
 */
export function nc2DecodeStrict(
  compressedBase64: string,
  options: { maxOutputBytes?: number } = {},
): { data: string; outputBytes: number } {
  const bytes = nc2DecodeBytesStrict(compressedBase64, options);
  const data = bytes.toString("utf8");
  if (!Buffer.from(data, "utf8").equals(bytes)) {
    throw new Error("NC2 output is not valid UTF-8");
  }
  return { data, outputBytes: bytes.length };
}

export function nc2DecodeBytesStrict(
  compressedBase64: string,
  options: { maxOutputBytes?: number } = {},
): Buffer {
  const maxOutputBytes = options.maxOutputBytes ?? 256 * 1024;
  if (
    typeof compressedBase64 !== "string"
    || compressedBase64.length % 4 !== 0
    || !/^[A-Za-z0-9+/]*={0,2}$/.test(compressedBase64)
  ) {
    throw new Error("Invalid NC2 base64 payload");
  }
  if (compressedBase64.length === 0) {
    return Buffer.alloc(0);
  }

  const src = Buffer.from(compressedBase64, "base64");
  if (src.toString("base64") !== compressedBase64) {
    throw new Error("Non-canonical NC2 base64 payload");
  }

  const out: number[] = [];
  let i = 0;
  while (i < src.length) {
    if (src[i] !== 0xfe) {
      out.push(src[i]!);
      i++;
    } else {
      if (i + 2 >= src.length) {
        throw new Error("Truncated NC2 token");
      }

      const offset = (src[i + 1]! << 8) | src[i + 2]!;
      if (offset === 0) {
        out.push(0xfe);
        i += 3;
      } else {
        if (i + 3 >= src.length) {
          throw new Error("Truncated NC2 back-reference");
        }
        const length = src[i + 3]!;
        if (length < MIN_MATCH || offset > WINDOW_SIZE || offset > out.length) {
          throw new Error("Invalid NC2 back-reference");
        }
        for (let j = 0; j < length; j++) {
          out.push(out[out.length - offset]!);
          if (out.length > maxOutputBytes) {
            throw new Error("NC2 output exceeds the approved limit");
          }
        }
        i += 4;
      }
    }

    if (out.length > maxOutputBytes) {
      throw new Error("NC2 output exceeds the approved limit");
    }
  }

  return Buffer.from(out);
}
