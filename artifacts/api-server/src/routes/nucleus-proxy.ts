/**
 * Nucleus Codec Proxy Routes (S-04)
 *
 * Single governed API path for all verticals to reach the Nucleus Codec field servers.
 * Verticals call these routes via getApiBase() — they never need to know the field
 * server ports directly.
 *
 * Routes:
 *   POST /api/nucleus/encode  — forward to Encoder field server (NUCLEUS_ENCODER_URL)
 *   POST /api/nucleus/decode  — forward to Decoder field server (NUCLEUS_DECODER_URL)
 *   GET  /api/nucleus/status  — aggregate health: encoder + decoder + CRTA chain depth
 *
 * Compliance: AC.2.006 (least-privilege path), SC-8 (transmission confidentiality)
 */
import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";

const router = Router();

const ENCODER_URL  = (process.env.NUCLEUS_ENCODER_URL ?? "http://localhost:7340").replace(/\/$/, "");
const DECODER_URL  = (process.env.NUCLEUS_DECODER_URL ?? "http://localhost:7341").replace(/\/$/, "");
const PROXY_TIMEOUT_MS = 10_000;
const HEALTH_TIMEOUT_MS = 3_000;

// ── Helpers ────────────────────────────────────────────────────────────────────

async function proxyPost(
  url: string,
  body: unknown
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
    return {
      status: 503,
      data:   { ok: false, error: `Field server unreachable: ${msg}` },
    };
  }
}

async function fieldHealth(
  url: string
): Promise<{ up: boolean; data: Record<string, unknown> }> {
  try {
    const res = await fetch(`${url}/health`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    const data = await res.json() as Record<string, unknown>;
    return { up: res.ok, data };
  } catch {
    return { up: false, data: {} };
  }
}

async function fieldStatus(
  url: string
): Promise<Record<string, unknown>> {
  try {
    const res = await fetch(`${url}/status`, {
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    return await res.json() as Record<string, unknown>;
  } catch {
    return {};
  }
}

// ── POST /api/nucleus/encode ───────────────────────────────────────────────────

router.post("/api/nucleus/encode", async (req: Request, res: Response) => {
  const reqId = crypto.randomBytes(4).toString("hex");
  const body  = req.body as unknown;

  if (!body || typeof body !== "object" || !("data" in (body as object))) {
    res.status(400).json({ ok: false, error: 'Request body must include a "data" field' });
    return;
  }

  const { status, data } = await proxyPost(`${ENCODER_URL}/encode`, body);
  if (status !== 200) {
    console.warn(`[nucleus-proxy] encode reqId=${reqId} → encoder returned ${status}`);
  }
  res.status(status).json(data);
});

// ── POST /api/nucleus/decode ───────────────────────────────────────────────────

router.post("/api/nucleus/decode", async (req: Request, res: Response) => {
  const reqId = crypto.randomBytes(4).toString("hex");
  const body  = req.body as unknown;

  if (!body || typeof body !== "object") {
    res.status(400).json({ ok: false, error: "Request body must be a JSON object" });
    return;
  }

  const { status, data } = await proxyPost(`${DECODER_URL}/decode`, body);
  if (status !== 200) {
    console.warn(`[nucleus-proxy] decode reqId=${reqId} → decoder returned ${status}`);
  }
  res.status(status).json(data);
});

// ── GET /api/nucleus/status ────────────────────────────────────────────────────

router.get("/api/nucleus/status", async (_req: Request, res: Response) => {
  const [encHealth, decHealth, encStatus] = await Promise.all([
    fieldHealth(ENCODER_URL),
    fieldHealth(DECODER_URL),
    fieldStatus(ENCODER_URL),
  ]);

  const chainDepth: number = (() => {
    // If the API server has an in-memory chain store, we can read its length here.
    // For now return -1 to indicate "not yet implemented at proxy level".
    return -1;
  })();

  res.json({
    ok:          encHealth.up && decHealth.up,
    encoder: {
      url:       ENCODER_URL,
      up:        encHealth.up,
      mode:      encHealth.data.mode ?? "encoder",
      nodeId:    encHealth.data.nodeId,
      ...(encStatus.blocksEncoded !== undefined
        ? { blocksEncoded: encStatus.blocksEncoded, seq: encStatus.seq }
        : {}),
    },
    decoder: {
      url:       DECODER_URL,
      up:        decHealth.up,
      mode:      decHealth.data.mode ?? "decoder",
      nodeId:    decHealth.data.nodeId,
    },
    chainDepth,
    ts:          new Date().toISOString(),
  });
});

export default router;
