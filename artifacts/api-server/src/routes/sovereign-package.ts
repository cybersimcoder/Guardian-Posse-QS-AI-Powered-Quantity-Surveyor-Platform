import { Router } from "express";
import { auditLogsTable, db, pool } from "@workspace/db";
import { decrypt, encrypt } from "../lib/dbCrypto.js";
import { buildInstallPlan, sovereignPackageManifest } from "../lib/sovereignPackage.js";
import { requireAuth } from "../middleware/security.js";

const PROVIDER_ENDPOINTS = {
  openai: { baseUrl: "https://api.openai.com/v1", probePath: "/models", headers: (key: string) => ({ Authorization: `Bearer ${key}` }) },
  anthropic: { baseUrl: "https://api.anthropic.com/v1", probePath: "/models", headers: (key: string) => ({ "x-api-key": key, "anthropic-version": "2023-06-01" }) },
  gemini: { baseUrl: "https://generativelanguage.googleapis.com/v1beta", probePath: "/models", headers: (key: string) => ({ "x-goog-api-key": key }) },
  openrouter: { baseUrl: "https://openrouter.ai/api/v1", probePath: "/models", headers: (key: string) => ({ Authorization: `Bearer ${key}` }) },
} as const;
export const PROVIDERS = new Set(Object.keys(PROVIDER_ENDPOINTS));
const MODEL_RE = /^[A-Za-z0-9._:/-]{1,160}$/;

export const sovereignPackageRouter = Router();
sovereignPackageRouter.use(requireAuth);

let tableReady: Promise<void> | undefined;
function ensureProviderTable(): Promise<void> {
  tableReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS sovereign_ai_provider_configs (
      owner_scope TEXT NOT NULL,
      provider TEXT NOT NULL,
      encrypted_api_key TEXT NOT NULL,
      settings JSONB NOT NULL DEFAULT '{}',
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (owner_scope, provider)
    );
    ALTER TABLE sovereign_ai_provider_configs ADD COLUMN IF NOT EXISTS last_tested TIMESTAMPTZ;
    ALTER TABLE sovereign_ai_provider_configs ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'untested';
  `).then(() => undefined);
  return tableReady!;
}
function ownerOf(req: import("express").Request): string {
  const owner = (req as any).verifiedEmail;
  if (typeof owner !== "string" || !owner.trim()) throw new Error("Verified owner identity is required");
  return owner;
}
export function maskApiKey(key: string): string {
  return `••••••••${key.slice(-4)}`;
}
export function validProvider(provider: string): provider is keyof typeof PROVIDER_ENDPOINTS {
  return PROVIDERS.has(provider);
}
function endpointFor(provider: keyof typeof PROVIDER_ENDPOINTS, baseUrl?: unknown) {
  const fixed = PROVIDER_ENDPOINTS[provider];
  if (baseUrl !== undefined && baseUrl !== fixed.baseUrl) throw new Error("baseUrl must match the provider's fixed endpoint");
  return fixed;
}
function defaultModel(provider: string): string {
  return sovereignPackageManifest.providers.find(item => item.id === provider)?.defaultModel ?? "";
}

async function auditProviderChange(
  req: import("express").Request,
  eventType: string,
  provider: string,
  outcome: string,
): Promise<void> {
  await db.insert(auditLogsTable).values({
    eventType: `sovereign_package.provider.${eventType}`,
    userEmail: ownerOf(req),
    ipAddress: req.ip ?? null,
    userAgent: req.get("user-agent") ?? null,
    method: req.method,
    path: req.originalUrl,
    statusCode: outcome === "ok" ? 200 : 400,
    latencyMs: 0,
    metadata: { provider, outcome },
  }).catch(() => { /* Never block a provider operation on audit persistence. */ });
}

sovereignPackageRouter.get("/manifest", (_req, res) => res.json(sovereignPackageManifest));
const createPlan = (req: import("express").Request, res: import("express").Response) => {
  try {
    return res.json(buildInstallPlan(req.body ?? {}));
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Invalid install plan request" });
  }
};
sovereignPackageRouter.post("/plans", createPlan);
sovereignPackageRouter.post("/plan", createPlan);

sovereignPackageRouter.get("/providers", async (req, res) => {
  try {
    await ensureProviderTable();
    const owner = ownerOf(req);
    const { rows } = await pool.query<{ provider: string; encrypted_api_key: string; settings: { model?: string; baseUrl?: string }; last_tested: string | null; status: string }>(
      "SELECT provider, encrypted_api_key, settings, last_tested, status FROM sovereign_ai_provider_configs WHERE owner_scope=$1",
      [owner],
    );
    const byProvider = new Map<string, typeof rows[number]>(rows.map(row => [row.provider, row]));
    return res.json({ providers: sovereignPackageManifest.providers.map(item => {
      const row = byProvider.get(item.id);
      if (!row) return { id: item.id, isConfigured: false, model: item.defaultModel, status: "untested" };
      const status = row.status === "healthy" || row.status === "ok"
        ? "ok"
        : row.status === "failed" || row.status === "unreachable" || row.status === "error"
          ? "error"
          : "untested";
      return {
        id: item.id, isConfigured: true, model: row.settings?.model ?? item.defaultModel,
        baseUrl: row.settings?.baseUrl ?? PROVIDER_ENDPOINTS[item.id as keyof typeof PROVIDER_ENDPOINTS].baseUrl,
        maskedKey: maskApiKey(decrypt(row.encrypted_api_key)), lastTested: row.last_tested, status,
      };
    }) });
  } catch {
    return res.status(503).json({ error: "Provider configuration storage is unavailable" });
  }
});

sovereignPackageRouter.put("/providers/:provider", async (req, res) => {
  const provider = req.params.provider;
  const apiKey = req.body?.apiKey;
  const model = req.body?.model;
  if (!validProvider(provider)) return res.status(400).json({ error: "Unsupported AI provider" });
  if (typeof model !== "string" || !MODEL_RE.test(model)) return res.status(400).json({ error: "model must be 1-160 permitted characters" });
  if (apiKey !== undefined && (typeof apiKey !== "string" || apiKey.length > 4096)) return res.status(400).json({ error: "apiKey must be a string no longer than 4096 characters" });
  // A blank field means "leave the stored secret unchanged", which lets a
  // settings form update model metadata without ever receiving the key back.
  const replacementKey = typeof apiKey === "string" && apiKey.trim() ? apiKey.trim() : undefined;
  let endpoint: typeof PROVIDER_ENDPOINTS[keyof typeof PROVIDER_ENDPOINTS];
  try {
    endpoint = endpointFor(provider, req.body?.baseUrl);
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Invalid baseUrl" });
  }
  try {
    await ensureProviderTable();
    const owner = ownerOf(req);
    const existing = await pool.query<{ encrypted_api_key: string }>(
      "SELECT encrypted_api_key FROM sovereign_ai_provider_configs WHERE owner_scope=$1 AND provider=$2",
      [owner, provider],
    );
    if (!existing.rows[0] && replacementKey === undefined) return res.status(400).json({ error: "apiKey is required for initial provider configuration" });
    const encryptedKey = replacementKey === undefined ? existing.rows[0].encrypted_api_key : encrypt(replacementKey);
    await pool.query(
       `INSERT INTO sovereign_ai_provider_configs (owner_scope, provider, encrypted_api_key, settings, status)
        VALUES ($1,$2,$3,$4,'untested') ON CONFLICT (owner_scope, provider)
        DO UPDATE SET encrypted_api_key=EXCLUDED.encrypted_api_key, settings=EXCLUDED.settings, status='untested', updated_at=now()`,
      [owner, provider, encryptedKey, JSON.stringify({ model, baseUrl: endpoint.baseUrl })],
    );
    await auditProviderChange(req, existing.rows[0] ? "updated" : "created", provider, "ok");
    return res.status(existing.rows[0] ? 200 : 201).json({ id: provider, isConfigured: true, model, baseUrl: endpoint.baseUrl, maskedKey: maskApiKey(replacementKey === undefined ? decrypt(encryptedKey) : replacementKey), status: "untested" });
  } catch {
    return res.status(503).json({ error: "Provider configuration storage is unavailable" });
  }
});

sovereignPackageRouter.delete("/providers/:provider", async (req, res) => {
  if (!validProvider(req.params.provider)) return res.status(400).json({ error: "Unsupported AI provider" });
  try {
    await ensureProviderTable();
    await pool.query("DELETE FROM sovereign_ai_provider_configs WHERE owner_scope=$1 AND provider=$2", [ownerOf(req), req.params.provider]);
    await auditProviderChange(req, "revoked", req.params.provider, "ok");
    return res.status(204).end();
  } catch {
    return res.status(503).json({ error: "Provider configuration storage is unavailable" });
  }
});

sovereignPackageRouter.post("/providers/:provider/test", async (req, res) => {
  const provider = req.params.provider;
  if (!validProvider(provider)) return res.status(400).json({ error: "Unsupported AI provider" });
  try {
    await ensureProviderTable();
    const owner = ownerOf(req);
    const { rows } = await pool.query<{ encrypted_api_key: string }>(
      "SELECT encrypted_api_key FROM sovereign_ai_provider_configs WHERE owner_scope=$1 AND provider=$2", [owner, provider],
    );
    if (!rows[0]) return res.status(404).json({ error: "Provider is not configured" });
    const endpoint = PROVIDER_ENDPOINTS[provider];
    const response = await fetch(`${endpoint.baseUrl}${endpoint.probePath}`, {
      headers: endpoint.headers(decrypt(rows[0].encrypted_api_key)), signal: AbortSignal.timeout(8_000),
    });
    const success = response.ok;
    await pool.query("UPDATE sovereign_ai_provider_configs SET last_tested=now(), status=$1 WHERE owner_scope=$2 AND provider=$3", [success ? "ok" : "error", owner, provider]);
    await auditProviderChange(req, "tested", provider, success ? "ok" : "failed");
    return res.json({ id: provider, success, reachable: true, statusCode: response.status });
  } catch {
    // A failed request is still an explicit failed test result, never an implied success.
    try {
      await pool.query("UPDATE sovereign_ai_provider_configs SET last_tested=now(), status='error' WHERE owner_scope=$1 AND provider=$2", [ownerOf(req), provider]);
      await auditProviderChange(req, "tested", provider, "unreachable");
    } catch { /* Preserve the connectivity result even when status persistence is unavailable. */ }
    return res.json({ id: provider, success: false, reachable: false });
  }
});

export { defaultModel };