import { Router, type IRouter } from "express";
import { hubIntelligenceMode } from "../services/hubIntelligencePolicy.js";
import { createConnection } from "net";

/**
 * Hub deep-health endpoint — `/api/hub/health`
 *
 * Unlike the fast-path `/healthz` (liveness only), this endpoint actively
 * probes every service a Pi node depends on before starting a mission:
 *   • PostgreSQL  — TCP connect + SELECT 1 via the runtime DATABASE_URL
 *   • Ollama      — HTTP GET /api/tags (local AI inference)
 *   • Nucleus Encoder — TCP connect port 7340
 *   • Nucleus Decoder — TCP connect port 7341
 *   • Guardian QS UI  — TCP connect port 5175
 *
 * Response shape:
 * {
 *   status: "ok" | "degraded" | "error",
 *   services: {
 *     postgres:         { status, latency_ms },
 *     ollama:           { status, latency_ms },
 *     nucleus_encoder:  { status, latency_ms },
 *     nucleus_decoder:  { status, latency_ms },
 *     guardian_qs:      { status, latency_ms },
 *   },
 *   uptime_s: number,
 *   timestamp: string,
 * }
 *
 * HTTP status: 200 when all services are ok or degraded (Pi can decide),
 *              503 when the hub itself cannot reach critical services.
 *
 * Intended consumer: pi-preflight-check.sh, hub-watchdog.sh, monitoring.
 */

const router: IRouter = Router();

const PROBE_TIMEOUT_MS = 3_000;

// ── TCP probe ─────────────────────────────────────────────────────────────────
function tcpProbe(host: string, port: number): Promise<number> {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const socket = createConnection({ host, port });
    const timer = setTimeout(() => {
      socket.destroy();
      reject(new Error("timeout"));
    }, PROBE_TIMEOUT_MS);
    socket.once("connect", () => {
      clearTimeout(timer);
      socket.destroy();
      resolve(Date.now() - t0);
    });
    socket.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

// ── PostgreSQL probe via DATABASE_URL ─────────────────────────────────────────
async function probePostgres(): Promise<{ status: string; latency_ms: number }> {
  const url = process.env["DATABASE_URL"] ?? "";
  if (!url) return { status: "unconfigured", latency_ms: -1 };
  try {
    // Lazy import — pg is a large module; only load it on this route.
    const { default: pg } = await import("pg") as { default: typeof import("pg") };
    const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: PROBE_TIMEOUT_MS });
    const t0 = Date.now();
    await pool.query("SELECT 1 AS ping");
    const latency = Date.now() - t0;
    await pool.end();
    return { status: "ok", latency_ms: latency };
  } catch {
    return { status: "error", latency_ms: -1 };
  }
}

// ── Ollama probe ──────────────────────────────────────────────────────────────
async function probeOllama(): Promise<{ status: string; latency_ms: number }> {
  const base = process.env["OLLAMA_BASE_URL"] ?? "http://localhost:11434";
  const url = `${base.replace(/\/v1\/?$/, "")}/api/tags`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  const t0 = Date.now();
  try {
    const r = await fetch(url, { signal: controller.signal });
    clearTimeout(timer);
    return { status: r.ok ? "ok" : "error", latency_ms: Date.now() - t0 };
  } catch {
    clearTimeout(timer);
    return { status: "error", latency_ms: -1 };
  }
}

// ── TCP service probes ────────────────────────────────────────────────────────
async function probeTcp(
  host: string,
  port: number,
): Promise<{ status: string; latency_ms: number }> {
  try {
    const ms = await tcpProbe(host, port);
    return { status: "ok", latency_ms: ms };
  } catch {
    return { status: "error", latency_ms: -1 };
  }
}

// ── Route ─────────────────────────────────────────────────────────────────────
router.get("/hub/health", async (_req, res) => {
  const encPort = Number(process.env["NUCLEUS_ENCODER_PORT"] ?? 7340);
  const decPort = Number(process.env["NUCLEUS_DECODER_PORT"] ?? 7341);
  const gqsPort = Number(process.env["GQS_PORT"] ?? 5175);

  // Run all probes in parallel — max total wall-clock ≈ PROBE_TIMEOUT_MS.
  const [postgres, ollama, nucleus_encoder, nucleus_decoder, guardian_qs] =
    await Promise.all([
      probePostgres(),
      probeOllama(),
      probeTcp("127.0.0.1", encPort),
      probeTcp("127.0.0.1", decPort),
      probeTcp("127.0.0.1", gqsPort),
    ]);

  const services = { postgres, ollama, nucleus_encoder, nucleus_decoder, guardian_qs };

  // Critical services (hub cannot function without them)
  const critical = [postgres, nucleus_encoder, nucleus_decoder];
  const anyCriticalError = critical.some((s) => s.status === "error");
  // Optional services (Pi can degrade gracefully without them)
  const allOk = Object.values(services).every((s) => s.status === "ok");

  const status = anyCriticalError ? "error" : allOk ? "ok" : "degraded";

  res.status(anyCriticalError ? 503 : 200).json({
    status,
    services,
    uptime_s: Math.floor(process.uptime()),
    timestamp: new Date().toISOString(),
    deployment: {
      profile: process.env.GP_HUB_PROFILE === "all-in-one" && process.env.NODE_ROLE === "hub"
        ? "all-in-one" : "standard",
      scope: "configuration-not-acceptance",
      piRequired: false,
      offlineOperation: "local-runtime-designed-for-offline-not-acceptance",
      intelligenceMode: hubIntelligenceMode(),
      remoteIntelligenceAuthority: "advisory-only",
      alwaysOn: process.env.GP_HUB_PROFILE === "all-in-one" && process.env.NODE_ROLE === "hub"
        ? "requested-native-verification-required" : "not-requested-by-profile",
      correctiveChanges: "exact-target-human-approval-required",
    },
    runtime: {
      platform: process.platform,
      arch: process.arch,
      scope: "api-host",
      hostIdentityVerified: false,
      controlEffectsVerified: false,
    },
  });
});

export default router;
