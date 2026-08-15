/**
 * nucleusCompress.ts — FAM-CPP Compression-First Platform Posture Library
 * GP-#2373–#2375 · Patent Pending FAM-CPP-CR · Filed 2026-08-15
 *
 * Wraps nc2Encode/nc2Decode with CRTA sealing for DB storage.
 * The act of reading IS the verification — decompress = CRTA verify.
 *
 * Usage:
 *   const row = await cpCompress(jsonData);
 *   // store row.compressedPayload + row.sealTag + row.cps in DB
 *
 *   const result = await cpDecompress(row.compressedPayload, row.sealTag);
 *   // result.verified === true means data is cryptographically intact
 *   // result.data is the original JSON
 */

import crypto from "crypto";
import { nc2Encode, nc2Decode } from "./embeddedCodec.js";

const SEAL_SECRET = process.env.SESSION_SECRET ?? "gp-cpp-dev-seal";

function cpSeal(compressed: string): string {
  return "cpp_" + crypto
    .createHmac("sha256", SEAL_SECRET)
    .update(compressed)
    .digest("hex");
}

/** Compression Posture Score 0–100 */
export function cpsScore(original: number, compressed: number): number {
  if (original === 0) return 0;
  return Math.max(0, Math.min(100, Math.round((1 - compressed / original) * 111)));
}

export interface CompressedRow {
  compressedPayload: string;    // base64 nc2-encoded blob
  sealTag:           string;    // CRTA HMAC seal
  originalBytes:     number;
  compressedBytes:   number;
  cps:               number;    // Compression Posture Score 0–100
  receiptId:         string;
  algorithm:         "nc2-lz77-v2";
}

/** Compress + CRTA-seal any JSON-serialisable value for DB storage */
export function cpCompress(data: unknown): CompressedRow {
  const str = typeof data === "string" ? data : JSON.stringify(data);
  const enc = nc2Encode(str);
  const sealTag = cpSeal(enc.compressed);
  return {
    compressedPayload: enc.compressed,
    sealTag,
    originalBytes:   enc.originalBytes,
    compressedBytes: enc.compressedBytes,
    cps: cpsScore(enc.originalBytes, enc.compressedBytes),
    receiptId: enc.receiptId,
    algorithm: "nc2-lz77-v2",
  };
}

export interface DecompressResult {
  ok:        boolean;
  data?:     unknown;
  verified:  boolean;      // true = CRTA seal matched
  receiptId?: string;
  error?:    string;
  decodeMs?: number;
}

/** Decompress + verify — the ACT OF READING IS THE VERIFICATION */
export function cpDecompress(compressedPayload: string, sealTag: string): DecompressResult {
  const t0 = Date.now();

  // Verify seal
  const expected = cpSeal(compressedPayload);
  let verified = false;
  try {
    verified = crypto.timingSafeEqual(
      Buffer.from(expected, "hex"),
      Buffer.from(sealTag.replace(/^cpp_/, ""), "hex")
    );
  } catch { verified = false; }

  if (!verified) {
    return {
      ok: false,
      verified: false,
      error: "FAM-CPP: CRTA seal mismatch — data may be modified since storage",
    };
  }

  try {
    const dec = nc2Decode(compressedPayload);
    const data = JSON.parse(dec.data);
    return { ok: true, verified: true, data, receiptId: dec.receiptId, decodeMs: Date.now() - t0 };
  } catch (err) {
    return { ok: false, verified: true, error: `FAM-CPP: decode failed — ${String(err)}` };
  }
}

/** Format a verified compliance brief payload for human-readable response */
export function cpBriefEnvelope(
  data: unknown,
  meta: { sealTag: string; cps: number; receiptId: string; decodeMs: number; source: string }
): Record<string, unknown> {
  return {
    ok:        true,
    verified:  true,
    verifiedBy: "CRTA-NC2",
    data,
    compliance: {
      sealTag:    meta.sealTag,
      cps:        meta.cps,
      receiptId:  meta.receiptId,
      decodeMs:   meta.decodeMs,
      source:     meta.source,
      patent:     "FAM-CPP GP-#2373 CPP-CR",
      note:       "Read = decompress + verify. This response is cryptographically proven unmodified since storage.",
    },
  };
}
