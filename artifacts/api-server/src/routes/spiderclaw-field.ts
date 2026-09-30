/**
 * SpiderClaw Field Status API
 *
 * Reports local SpiderClaw prerequisites, not deployment activation:
 *   - Ollama / local-model health
 *   - Key provisioning status
 *   - System hardware snapshot
 *   - Prerequisite phase (what is detected locally)
 *
 * This endpoint is intentionally unauthenticated so the field dashboard
 * can poll it before Clerk is even configured. Sensitive data is never
 * returned — only pass/fail signals and non-identifying hardware info.
 */
import { Router, type Request, type Response } from "express";
import * as fs from "node:fs";
import * as os from "node:os";
import { fetchWithTimeout } from "../lib/aiUtils.js";

const router = Router();

const LOCAL_BASE = (process.env.AI_LOCAL_BASE_URL ?? "http://localhost:11434/v1").replace(/\/$/, "");
const KEYS_DIR   = process.env.SPIDERCLAW_KEYS_DIR ?? "/etc/spiderclaw/keys";

async function checkOllama(): Promise<{ ok: boolean; model: string | null; latencyMs: number | null }> {
  const model = process.env.AI_LOCAL_MODEL ?? "llama3.2:3b";
  const start = Date.now();
  try {
    // Ollama exposes /api/tags; OpenAI-compat servers expose /models
    const tagsUrl = LOCAL_BASE.replace("/v1", "") + "/api/tags";
    const r = await fetchWithTimeout(tagsUrl, { method: "GET" }, 4000);
    if (r.ok) {
      const body = (await r.json()) as { models?: { name: string }[] };
      const pulled = body.models?.some((m) => m.name.startsWith(model.split(":")[0])) ?? false;
      return { ok: pulled, model: pulled ? model : null, latencyMs: Date.now() - start };
    }
    return { ok: false, model: null, latencyMs: null };
  } catch {
    return { ok: false, model: null, latencyMs: null };
  }
}

function checkKeys(): { provisioned: boolean; genesisExists: boolean; pubkeyPath: string | null } {
  const privPath = `${KEYS_DIR}/spiderclaw.key.pem`;
  const pubPath  = `${KEYS_DIR}/spiderclaw.pub.pem`;
  const genesis  = `${KEYS_DIR}/genesis.json`;
  const provisioned = fs.existsSync(privPath) && fs.existsSync(pubPath);
  return {
    provisioned,
    genesisExists: fs.existsSync(genesis),
    pubkeyPath: provisioned ? pubPath : null,
  };
}

function hardwareInfo(): {
  arch: string; platform: string; cpus: number;
  totalMemMb: number; freeMemMb: number; uptimeSec: number;
  isPi: boolean;
} {
  const totalMemMb = Math.round(os.totalmem() / 1024 / 1024);
  const freeMemMb  = Math.round(os.freemem()  / 1024 / 1024);
  const cpuModel   = os.cpus()[0]?.model ?? "";
  const isPi = cpuModel.toLowerCase().includes("bcm") ||
               cpuModel.toLowerCase().includes("arm") ||
               os.arch() === "arm64";
  return {
    arch:       os.arch(),
    platform:   os.platform(),
    cpus:       os.cpus().length,
    totalMemMb,
    freeMemMb,
    uptimeSec:  Math.round(os.uptime()),
    isPi,
  };
}

export function derivePhase(ollamaOk: boolean, keysOk: boolean): {
  phase: number; label: string; description: string;
} {
  if (!keysOk && !ollamaOk) return { phase: 1, label: "prerequisites-missing", description: "Local model and signing keys not detected" };
  if (!keysOk)              return { phase: 2, label: "keys-not-detected", description: "Local model detected; signing keys not detected" };
  if (!ollamaOk)            return { phase: 3, label: "model-not-detected", description: "Signing keys detected; local model not detected" };
  return                           { phase: 4, label: "prerequisites-detected", description: "Local model and signing keys detected; activation and enforcement not verified" };
}

router.get("/field/status", async (_req: Request, res: Response) => {
  const [ollama, hw] = await Promise.all([checkOllama(), Promise.resolve(hardwareInfo())]);
  const keys  = checkKeys();
  const phase = derivePhase(ollama.ok, keys.provisioned);

  res.json({
    ok:      phase.phase === 4,
    scope:   "local-prerequisites-only",
    phase:   phase.phase,
    label:   phase.label,
    description: phase.description,
    model:   { ok: ollama.ok, name: ollama.model, latencyMs: ollama.latencyMs },
    keys:    { provisioned: keys.provisioned, genesisExists: keys.genesisExists },
    hardware: hw,
    provider: process.env.AI_PROVIDER_DEFAULT ?? "openai",
    ts:      new Date().toISOString(),
  });
});

export default router;
