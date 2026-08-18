/**
 * grcCodec.ts — FAM-GRC GP Route Codec Middleware
 * GP-#2370–#2372 · Patent Pending GRC-CR · Filed 2026-08-15
 *
 * Transparent Nucleus compress+CRTA-seal at the Express middleware layer.
 * Routes see clean JSON — codec is invisible to handlers.
 *
 * Inbound  (X-GP-GRC: compressed): verify seal → nc2Decode → set req.body
 * Outbound (Accept-Encoding: gp-grc): nc2Encode → CRTA-seal → set response headers
 */

import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import { nc2Encode, nc2Decode } from "../lib/embeddedCodec.js";

// ── CRTA seal helpers ────────────────────────────────────────────────────────
const SEAL_SECRET = process.env.SESSION_SECRET ?? "gp-grc-dev-seal";

export function grcSeal(compressedB64: string): string {
  return crypto
    .createHmac("sha256", SEAL_SECRET)
    .update(compressedB64)
    .digest("hex")
    .slice(0, 32);
}

export function grcVerify(compressedB64: string, sealTag: string): boolean {
  const expected = grcSeal(compressedB64);
  try {
    return crypto.timingSafeEqual(Buffer.from(expected, "hex"), Buffer.from(sealTag, "hex"));
  } catch {
    return false;
  }
}

// ── Compression Posture Score (CPS) ─────────────────────────────────────────
export function cpsScore(originalBytes: number, compressedBytes: number): number {
  if (originalBytes === 0) return 0;
  const ratio = compressedBytes / originalBytes;
  // CPS 100 = 90% compression, CPS 0 = codec inflated
  return Math.max(0, Math.min(100, Math.round((1 - ratio) * 111)));
}

// ── Encode helper (used by relay + response middleware) ──────────────────────
export function grcEncode(jsonData: unknown): {
  compressed: string;
  sealTag: string;
  originalBytes: number;
  compressedBytes: number;
  cps: number;
  receiptId: string;
} {
  const str = typeof jsonData === "string" ? jsonData : JSON.stringify(jsonData);
  const result = nc2Encode(str);
  const sealTag = grcSeal(result.compressed);
  return {
    compressed:    result.compressed,
    sealTag,
    originalBytes: result.originalBytes,
    compressedBytes: result.compressedBytes,
    cps: cpsScore(result.originalBytes, result.compressedBytes),
    receiptId: result.receiptId,
  };
}

// ── Decode helper ────────────────────────────────────────────────────────────
export function grcDecode(compressed: string, sealTag: string): {
  ok: boolean;
  data: unknown;
  error?: string;
  receiptId?: string;
} {
  if (!grcVerify(compressed, sealTag)) {
    return { ok: false, data: undefined, error: "GRC-CR: seal verification failed — payload may be tampered" };
  }
  try {
    const result = nc2Decode(compressed);
    const data = JSON.parse(result.data);
    return { ok: true, data, receiptId: result.receiptId };
  } catch (err) {
    return { ok: false, data: undefined, error: `GRC-CR: decode failed — ${String(err)}` };
  }
}

// ── Inbound decode middleware ────────────────────────────────────────────────
// Mounts on specific routes that expect compressed inbound payloads.
// Header: X-GP-GRC: <sealTag>  +  body is base64 compressed string
export function grcDecodeMiddleware(req: Request, res: Response, next: NextFunction): void {
  const sealTag = req.headers["x-gp-grc"] as string | undefined;
  if (!sealTag) { next(); return; }

  let raw = "";
  req.on("data", (chunk: Buffer) => { raw += chunk.toString(); });
  req.on("end", () => {
    // Raw body may arrive as JSON { compressed: "..." } or plain base64
    let compressed = raw.trim();
    try {
      const parsed = JSON.parse(raw) as { compressed?: string };
      if (parsed.compressed) compressed = parsed.compressed;
    } catch { /* treat as raw base64 */ }

    const result = grcDecode(compressed, sealTag);
    if (!result.ok) {
      res.status(400).json({ ok: false, error: result.error, patent: "FAM-GRC GP-#2370" });
      return;
    }
    req.body = result.data;
    (req as Request & { grcReceiptId?: string }).grcReceiptId = result.receiptId;
    next();
  });
  req.on("error", (err) => {
    res.status(400).json({ ok: false, error: `GRC body read error: ${String(err)}` });
  });
}

// ── Outbound compress wrapper ────────────────────────────────────────────────
// Call this in a route handler to return a compressed + sealed response.
export function grcRespond(
  res: Response,
  data: unknown,
  statusCode = 200
): void {
  try {
    const encoded = grcEncode(data);
    res.status(statusCode).json({
      ok: true,
      compressed: encoded.compressed,
      sealTag:    encoded.sealTag,
      receiptId:  encoded.receiptId,
      cps:        encoded.cps,
      originalBytes:   encoded.originalBytes,
      compressedBytes: encoded.compressedBytes,
      patent: "FAM-GRC GP-#2370 GRC-CR",
    });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
}
