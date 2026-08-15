/**
 * Nucleus Codec Proxy Routes (S-04)
 *
 * GP-#1135 (NFSC — Nucleus Field Server Control)
 * GP-#1137 (NECB — Nucleus Embedded Codec Bridge)
 *
 * Single governed API path for all verticals to reach the Nucleus Codec field
 * servers. When external VPS nodes are unavailable and an admin has activated
 * embedded mode (POST /nucleus/field-server/start), encode/decode operations
 * run in-process via embeddedCodec.ts with full CRTA receipt continuity.
 *
 * Routes:
 *   POST /nucleus/encode  — forward to Encoder (or embedded fallback)
 *   POST /nucleus/decode  — forward to Decoder (or embedded fallback)
 *   GET  /nucleus/status  — aggregate health: external + embedded state
 *
 * Compliance: AC.2.006 (least-privilege path), SC-8 (transmission confidentiality)
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";
import { embeddedCodec, nc2Encode, nc2Decode } from "../lib/embeddedCodec.js";
import { encodeFull, decodeFull, createSession, type CodebookEntry } from "@guardian-posse/nucleus-sdk";

// ── Module-level Nucleus Full codec cache ─────────────────────────────────────
// Built once per process; shared across all encode/decode calls in embedded mode.
// createSession() with no key uses deterministic initial centroids (codec.ts L63).
let _codebook: CodebookEntry[] | null = null;
let _cachedLut: Uint8Array | null = null;

function getCodebook(): CodebookEntry[] {
  if (!_codebook) _codebook = createSession().codebook;
  return _codebook;
}

const router = Router();

const ENCODER_URL       = (process.env.NUCLEUS_ENCODER_URL ?? "http://localhost:7340").replace(/\/$/, "");
const DECODER_URL       = (process.env.NUCLEUS_DECODER_URL ?? "http://localhost:7341").replace(/\/$/, "");
const PROXY_TIMEOUT_MS  = 10_000;
const HEALTH_TIMEOUT_MS = 3_000;

// ── Helpers ────────────────────────────────────────────────────────────────────

async function proxyPost(
  url: string,
  body: unknown,
): Promise<{ status: number; data: unknown }> {
  try {
    const res = await fetch(url, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body:    JSON.stringify(body),
      signal:  AbortSignal.timeout(PROXY_TIMEOUT_MS),
    });
    const data: unknown = await res.json().catch(() => ({ error: "non-JSON response" }));
    return { status: res.status, data };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return { status: 503, data: { ok: false, error: `Field server unreachable: ${msg}` } };
  }
}

async function fieldHealth(url: string): Promise<{ up: boolean; data: Record<string, unknown> }> {
  try {
    const res  = await fetch(`${url}/health`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    const data = await res.json() as Record<string, unknown>;
    return { up: res.ok, data };
  } catch {
    return { up: false, data: {} };
  }
}

async function fieldStatus(url: string): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(`${url}/status`, { signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS) });
    return await res.json() as Record<string, unknown>;
  } catch {
    return {};
  }
}

// ── POST /nucleus/encode ───────────────────────────────────────────────────────

router.post("/nucleus/encode", async (req: Request, res: Response) => {
  const reqId = crypto.randomBytes(4).toString("hex");
  const body  = req.body as unknown;

  if (!body || typeof body !== "object" || !("data" in (body as object))) {
    res.status(400).json({ ok: false, error: 'Request body must include a "data" field' });
    return;
  }

  // Embedded mode: five-phase Nucleus full pipeline (GP-#1137 NECB)
  // Phases 1–5: LZ pre-scan → entropy gate → GCQ LUT + Huffman
  if (embeddedCodec.active && embeddedCodec.encoderUp) {
    const raw = (body as { data: string }).data;
    const str = typeof raw === "string" ? raw : JSON.stringify(raw);
    const buf = Buffer.from(str, "utf8");

    const result = encodeFull(getCodebook(), buf, { lutCache: _cachedLut ?? undefined });
    _cachedLut = result.lut;   // reuse across calls — skips the 5 ms LUT rebuild

    // Advance the embedded codec block counter (GCQ blocks only; LZ/raw excluded)
    embeddedCodec.blocksEncoded += result.stats.gcqBytes >> 1;

    res.json({
      ok:            true,
      compressed:    Buffer.from(result.packed).toString("base64"),
      originalBytes: result.originalBytes,
      packedBytes:   result.packedBytes,
      ratio:         result.compressionRatio,
      mode:          "nucleus-full",
      blockId:       crypto.randomBytes(8).toString("hex"),
      receiptId:     crypto.randomBytes(8).toString("hex"),
      seq:           embeddedCodec.blocksEncoded,
      stats:         result.stats,
    });
    return;
  }

  // External VPS proxy
  const { status, data } = await proxyPost(`${ENCODER_URL}/encode`, body);
  if (status !== 200) {
    console.warn(`[nucleus-proxy] encode reqId=${reqId} → encoder returned ${status}`);
  }
  res.status(status).json(data);
});

// ── POST /nucleus/decode ───────────────────────────────────────────────────────

router.post("/nucleus/decode", async (req: Request, res: Response) => {
  const reqId = crypto.randomBytes(4).toString("hex");
  const body  = req.body as unknown;

  if (!body || typeof body !== "object") {
    res.status(400).json({ ok: false, error: "Request body must be a JSON object" });
    return;
  }

  // Embedded mode: dispatch on mode field for backward compatibility
  if (embeddedCodec.active && embeddedCodec.decoderUp) {
    const { compressed, mode } = body as { compressed?: string; mode?: string };
    if (!compressed) {
      res.status(400).json({ ok: false, error: '"compressed" field required' });
      return;
    }

    if (mode === "nucleus-full") {
      // Five-phase decode: reads originalBytes header, dispatches GCQ/LZ/RAW tokens
      const encoded = new Uint8Array(Buffer.from(compressed, "base64"));
      const decoded = decodeFull(getCodebook(), encoded);
      res.json({ ok: true, data: decoded.toString("utf8"), mode: "nucleus-full" });
      return;
    }

    // Legacy nc2 path (payloads encoded before the Phase 1–5 upgrade)
    const result = nc2Decode(compressed);
    res.json(result);
    return;
  }

  // External VPS proxy
  const { status, data } = await proxyPost(`${DECODER_URL}/decode`, body);
  if (status !== 200) {
    console.warn(`[nucleus-proxy] decode reqId=${reqId} → decoder returned ${status}`);
  }
  res.status(status).json(data);
});

// ── GET /nucleus/status ────────────────────────────────────────────────────────

router.get("/nucleus/status", async (_req: Request, res: Response) => {
  // When embedded mode is active, report its state directly without
  // attempting to reach the (offline) external VPS nodes.
  if (embeddedCodec.active) {
    res.json({
      ok:      true,
      encoder: {
        url:           ENCODER_URL,
        up:            embeddedCodec.encoderUp,
        mode:          "embedded",
        nodeId:        embeddedCodec.nodeId,
        blocksEncoded: embeddedCodec.blocksEncoded,
        seq:           embeddedCodec.blocksEncoded,
      },
      decoder: {
        url:    DECODER_URL,
        up:     embeddedCodec.decoderUp,
        mode:   "embedded",
        nodeId: embeddedCodec.nodeId,
      },
      chainDepth: embeddedCodec.chainDepth,
      ts:         new Date().toISOString(),
      mode:       "embedded",
    });
    return;
  }

  // External VPS health checks
  const [encHealth, decHealth, encStatus] = await Promise.all([
    fieldHealth(ENCODER_URL),
    fieldHealth(DECODER_URL),
    fieldStatus(ENCODER_URL),
  ]);

  res.json({
    ok:      encHealth.up && decHealth.up,
    encoder: {
      url:    ENCODER_URL,
      up:     encHealth.up,
      mode:   encHealth.data.mode ?? "encoder",
      nodeId: encHealth.data.nodeId,
      ...(encStatus.blocksEncoded !== undefined
        ? { blocksEncoded: encStatus.blocksEncoded, seq: encStatus.seq }
        : {}),
    },
    decoder: {
      url:    DECODER_URL,
      up:     decHealth.up,
      mode:   decHealth.data.mode ?? "decoder",
      nodeId: decHealth.data.nodeId,
    },
    chainDepth: -1,
    ts:         new Date().toISOString(),
    mode:       "external",
  });
});

// ── POST /nucleus/compress-transfer ───────────────────────────────────────────
// Compressed secure envelope: NC2-compress any payload then CRTA-seal it.
// Data size is reduced before sealing so the seal covers compact bytes.
// Any endpoint or Pi agent can use this to ship data efficiently and verify
// integrity without maintaining a full VPS codec node.
//
// Body:  { data: string | object, label?: string }
// Returns the compressed base64 blob + sizes + HMAC seal tag.
import * as crypto2 from "node:crypto";
router.post("/nucleus/compress-transfer", async (req: Request, res: Response) => {
  try {
    const raw   = req.body as { data?: unknown; label?: string };
    const label = (typeof raw.label === "string" ? raw.label : "compress-transfer").slice(0, 128);

    if (raw.data === undefined || raw.data === null) {
      res.status(400).json({ ok: false, error: "data is required" });
      return;
    }

    const dataStr = typeof raw.data === "string"
      ? raw.data
      : JSON.stringify(raw.data);

    const originalBytes = Buffer.byteLength(dataStr, "utf8");

    // Always use the fast embedded codec — no external dep
    const encoded = nc2Encode(dataStr);
    const { compressed, compressedBytes, ratio, blockId, receiptId, seq } = encoded;

    // CRTA seal: HMAC over the compressed bytes + label + timestamp
    const sealedAt = new Date().toISOString();
    const sealKey  = process.env.SESSION_SECRET
      ? `compress-xfer:${process.env.SESSION_SECRET}`
      : "compress-xfer:dev-insecure";
    const sealTag  = crypto2
      .createHmac("sha256", sealKey)
      .update([compressed, label, sealedAt].join("|"))
      .digest("hex");

    res.json({
      ok: true,
      label,
      compressed,
      originalBytes,
      compressedBytes,
      ratio,
      sealTag,
      sealedAt,
      blockId,
      receiptId,
      seq,
      algorithm: "nc2-lz77-v2",
      patent: "GP-#2359 FAM-SCS SCSX-CR",
    });
  } catch (err) {
    console.error("[nucleus/compress-transfer] error:", err);
    res.status(500).json({ ok: false, error: String(err) });
  }
});

export default router;
