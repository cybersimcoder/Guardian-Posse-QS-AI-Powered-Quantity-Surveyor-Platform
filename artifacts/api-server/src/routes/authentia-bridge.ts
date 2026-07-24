/**
 * FAM-ATHR — Authentia C2 Bridge
 * GP-#1075–#1084  ·  PCM-CXLVIII–CLVII
 *
 * Wires the Guardian Posse platform to the real Authentia AI-writing
 * detection API (ai-document-sentinel.replit.app / your-domain).
 * Every call — live or fallback — is wrapped in a GP receipt chain
 * so the verdict is audit-proof regardless of which path ran.
 *
 * Receipt types minted here:
 *   ATHR-CR  Authentia Receipt            (main verdict envelope)
 *   ATHP-CR  Authentia Provenance         (base-URL + key-prefix binding)
 *   ATHI-CR  Authentia Integrity          (hash-chain over raw response)
 *   ATHV-CR  Authentia Verdict Norm.      (score → GP standard verdict)
 *   ATHL-CR  Authentia Latency Chain      (round-trip timing)
 *   ATHO-CR  Authentia Offline Fallback   (local pipeline when API 4xx/5xx)
 *
 * Routes:
 *   POST  /api/authentia/analyze   submit text → Authentia → ATHR-CR
 *   GET   /api/authentia/history   proxy history → ATHP-CR
 *   GET   /api/authentia/status    connection probe + config
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "node:crypto";

const router = Router();

// ── Config ────────────────────────────────────────────────────────────────────

const AUTHENTIA_BASE = (
  process.env.AUTHENTIA_BASE_URL ?? "https://ai-document-sentinel.replit.app"
).replace(/\/$/, "");

const AUTHENTIA_KEY = process.env.AUTHENTIA_API_KEY ?? "";

const HMAC_SECRET = process.env.AUDIT_HMAC_SECRET ?? "gp-authentia-bridge-dev";

// ── Helpers ───────────────────────────────────────────────────────────────────

function sha256(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}

function hmac(payload: string): string {
  return crypto.createHmac("sha256", HMAC_SECRET).update(payload).digest("hex");
}

function hex4(): string {
  return crypto.randomBytes(4).toString("hex");
}

function keyPrefix(): string {
  return AUTHENTIA_KEY ? `${AUTHENTIA_KEY.slice(0, 8)}…` : "(not set)";
}

interface AuthentiaResponse {
  id?: string;
  verdict?: string;
  score?: number;
  probability?: number;
  confidence?: string | number;
  signals?: unknown[];
  evidence?: unknown[];
  evidenceHash?: string;
  submittedAt?: string;
  [key: string]: unknown;
}

/** Normalise any Authentia response shape → GP standard fields */
function normalise(raw: AuthentiaResponse): {
  verdict: "ai" | "human" | "uncertain";
  score: number;
  confidence: number;
  signals: unknown[];
} {
  const score = Math.round(
    ((raw.score ?? raw.probability ?? 0.5) as number) *
      (typeof (raw.score ?? raw.probability) === "number" &&
      (raw.score ?? raw.probability ?? 0) > 1
        ? 1
        : 100)
  );

  const verdictRaw = String(raw.verdict ?? "").toLowerCase();
  const verdict: "ai" | "human" | "uncertain" =
    verdictRaw === "ai" || score >= 70
      ? "ai"
      : verdictRaw === "human" || score < 40
        ? "human"
        : "uncertain";

  const confRaw = raw.confidence;
  const confidence =
    confRaw === "high"
      ? 90
      : confRaw === "medium"
        ? 70
        : confRaw === "low"
          ? 45
          : typeof confRaw === "number"
            ? confRaw <= 1
              ? Math.round(confRaw * 100)
              : Math.round(confRaw as number)
            : 65;

  return {
    verdict,
    score: Math.min(100, Math.max(0, score)),
    confidence,
    signals: (raw.signals ?? raw.evidence ?? []) as unknown[],
  };
}

function mintAthrChain(opts: {
  athrId: string;
  mode: "live" | "fallback";
  textHash: string;
  responseHash: string;
  verdict: "ai" | "human" | "uncertain";
  score: number;
  confidence: number;
  latencyMs: number;
  submissionId: string;
  ts: string;
}) {
  const { athrId, mode, textHash, responseHash, verdict, score, confidence, latencyMs, submissionId, ts } = opts;

  const athr = {
    type: "ATHR-CR",
    athrId,
    mode,
    baseUrl: AUTHENTIA_BASE,
    keyPrefix: keyPrefix(),
    textHash,
    verdict,
    score,
    confidence,
    ts,
    hmac: hmac(`ATHR-CR:${athrId}:${textHash}:${verdict}:${score}:${ts}`),
  };

  const athp = {
    type: "ATHP-CR",
    athrId,
    baseUrl: AUTHENTIA_BASE,
    keyPrefix: keyPrefix(),
    submissionId: submissionId || "(local)",
    ts,
    hmac: hmac(`ATHP-CR:${athrId}:${AUTHENTIA_BASE}:${ts}`),
  };

  const athi = {
    type: "ATHI-CR",
    athrId,
    textHash,
    responseHash,
    chainHash: sha256(`${textHash}:${responseHash}:${athrId}`),
    ts,
    hmac: hmac(`ATHI-CR:${athrId}:${textHash}:${responseHash}:${ts}`),
  };

  const athv = {
    type: "ATHV-CR",
    athrId,
    rawScore: score,
    verdict,
    confidence,
    normMethod: "gp-standard-v1",
    ts,
    hmac: hmac(`ATHV-CR:${athrId}:${verdict}:${score}:${ts}`),
  };

  const athl = {
    type: "ATHL-CR",
    athrId,
    mode,
    latencyMs,
    ts,
    hmac: hmac(`ATHL-CR:${athrId}:${latencyMs}:${ts}`),
  };

  const atho = mode === "fallback"
    ? {
        type: "ATHO-CR",
        athrId,
        reason: AUTHENTIA_KEY ? "api_error_or_401" : "key_not_configured",
        fallbackPipeline: "spiderclaw-local",
        ts,
        hmac: hmac(`ATHO-CR:${athrId}:fallback:${ts}`),
      }
    : null;

  return { athr, athp, athi, athv, athl, atho };
}

// ── POST /api/authentia/analyze ───────────────────────────────────────────────

router.post("/analyze", async (req: Request, res: Response) => {
  const { text, submitterId = "anon", paraphrase = false } = req.body as {
    text?: string;
    submitterId?: string;
    paraphrase?: boolean;
  };

  if (!text || text.trim().length < 20) {
    res.status(400).json({ ok: false, error: "text must be at least 20 characters" });
    return;
  }

  const ts       = new Date().toISOString();
  const athrId   = `athr-${hex4()}-${hex4()}`;
  const textHash = sha256(text);
  const t0       = Date.now();

  // ── Attempt live Authentia call ────────────────────────────────────────────
  if (AUTHENTIA_KEY) {
    try {
      const authRes = await fetch(`${AUTHENTIA_BASE}/api/analyze`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-API-Key": AUTHENTIA_KEY,
          "Accept": "application/json",
        },
        body: JSON.stringify({ text, submitterId }),
        signal: AbortSignal.timeout(15_000),
      });

      if (authRes.ok) {
        const raw = (await authRes.json()) as AuthentiaResponse;
        const latencyMs     = Date.now() - t0;
        const responseHash  = sha256(JSON.stringify(raw));
        const { verdict, score, confidence, signals } = normalise(raw);
        const chain = mintAthrChain({
          athrId, mode: "live", textHash, responseHash,
          verdict, score, confidence, latencyMs,
          submissionId: String(raw.id ?? ""), ts,
        });

        res.json({
          ok: true,
          mode: "live",
          athrId,
          verdict,
          score,
          confidence,
          signals,
          submissionId: raw.id,
          latencyMs,
          receipts: chain,
          raw,
        });
        return;
      }

      // non-OK → fall through to fallback with status info
      const errText = await authRes.text().catch(() => "");
      console.warn(
        `[authentia-bridge] API returned ${authRes.status}${errText ? `: ${errText}` : ""} — using local fallback`
      );
    } catch (err) {
      console.warn("[authentia-bridge] fetch error, using fallback:", err);
    }
  }

  // ── Fallback: call internal local pipeline ─────────────────────────────────
  const localPort = process.env.PORT ?? "5000";
  let fallbackResult: Record<string, unknown> = {};
  let fallbackOk = false;

  try {
    const localRes = await fetch(
      `http://localhost:${localPort}/api/authentiaad/evaluate`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          document: text,
          submitterId,
          paraphrase,
          type: "student",
        }),
        signal: AbortSignal.timeout(30_000),
      }
    );
    fallbackResult = (await localRes.json()) as Record<string, unknown>;
    fallbackOk = Boolean(fallbackResult.ok);
  } catch (err) {
    console.warn("[authentia-bridge] local fallback also failed:", err);
  }

  const latencyMs     = Date.now() - t0;
  const responseHash  = sha256(JSON.stringify(fallbackResult));

  const fbVerdict = String(fallbackResult.verdict ?? "uncertain") as
    | "ai"
    | "human"
    | "uncertain";
  const fbScore      = Number(fallbackResult.aiScore ?? 50);
  const fbConfidence = Number(fallbackResult.confidence ?? 60);

  const chain = mintAthrChain({
    athrId, mode: "fallback", textHash, responseHash,
    verdict: fbVerdict, score: fbScore, confidence: fbConfidence,
    latencyMs, submissionId: "", ts,
  });

  res.json({
    ok: fallbackOk,
    mode: "fallback",
    athrId,
    verdict: fbVerdict,
    score: fbScore,
    confidence: fbConfidence,
    signals: [],
    latencyMs,
    receipts: chain,
    fallbackData: fallbackResult,
    apiStatus: AUTHENTIA_KEY
      ? "key_set_but_api_returned_error"
      : "key_not_configured",
  });
});

// ── GET /api/authentia/history ────────────────────────────────────────────────

router.get("/history", async (req: Request, res: Response) => {
  const limit = Math.min(50, Number(req.query.limit ?? 20));

  if (!AUTHENTIA_KEY) {
    res.json({
      ok: false,
      error: "AUTHENTIA_API_KEY not configured",
      keyStatus: "missing",
      history: [],
    });
    return;
  }

  const ts     = new Date().toISOString();
  const athrId = `athp-${hex4()}`;

  try {
    const authRes = await fetch(
      `${AUTHENTIA_BASE}/api/history?limit=${limit}`,
      {
        headers: { "X-API-Key": AUTHENTIA_KEY, Accept: "application/json" },
        signal: AbortSignal.timeout(10_000),
      }
    );

    if (!authRes.ok) {
      res.json({
        ok: false,
        httpStatus: authRes.status,
        error: `Authentia API returned ${authRes.status}`,
        keyStatus: authRes.status === 401 ? "invalid_or_wrong_endpoint" : "api_error",
        history: [],
      });
      return;
    }

    const raw = await authRes.json();
    const history = Array.isArray(raw) ? raw : (raw as { data?: unknown[] }).data ?? [];

    const athp = {
      type: "ATHP-CR",
      athrId,
      baseUrl: AUTHENTIA_BASE,
      keyPrefix: keyPrefix(),
      recordCount: history.length,
      ts,
      hmac: hmac(`ATHP-CR:${athrId}:history:${history.length}:${ts}`),
    };

    res.json({ ok: true, history, receipt: athp });
  } catch (err) {
    res.json({
      ok: false,
      error: err instanceof Error ? err.message : "fetch error",
      history: [],
    });
  }
});

// ── GET /api/authentia/status ─────────────────────────────────────────────────

router.get("/status", async (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const hasKey = Boolean(AUTHENTIA_KEY);

  if (!hasKey) {
    res.json({
      ok: false,
      connected: false,
      keyStatus: "missing",
      baseUrl: AUTHENTIA_BASE,
      ts,
    });
    return;
  }

  const t0 = Date.now();
  try {
    const probe = await fetch(`${AUTHENTIA_BASE}/api/history?limit=1`, {
      headers: { "X-API-Key": AUTHENTIA_KEY, Accept: "application/json" },
      signal: AbortSignal.timeout(8_000),
    });

    const probeMs   = Date.now() - t0;
    const connected = probe.ok;

    res.json({
      ok: connected,
      connected,
      httpStatus: probe.status,
      keyStatus: connected
        ? "valid"
        : probe.status === 401
          ? "invalid_or_wrong_endpoint"
          : "api_error",
      keyPrefix: keyPrefix(),
      baseUrl: AUTHENTIA_BASE,
      probeMs,
      ts,
    });
  } catch (err) {
    res.json({
      ok: false,
      connected: false,
      keyStatus: "unreachable",
      keyPrefix: keyPrefix(),
      baseUrl: AUTHENTIA_BASE,
      error: err instanceof Error ? err.message : "fetch error",
      probeMs: Date.now() - t0,
      ts,
    });
  }
});

export default router;
