import { Router } from "express";
import { auditLogsTable, db, pool } from "@workspace/db";
import { createHash, createHmac, createPublicKey, timingSafeEqual, verify as verifySignature } from "crypto";
import { existsSync } from "fs";
import { readFile } from "fs/promises";
import { resolve } from "path";
import { spawn } from "child_process";
import { decrypt, encrypt } from "../lib/dbCrypto.js";
import { buildInstallPlan, canonicalJson, sovereignPackageManifest } from "../lib/sovereignPackage.js";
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
let preparationTableReady: Promise<void> | undefined;
function ensurePreparationTable(): Promise<void> {
  preparationTableReady ??= pool.query(`
    CREATE TABLE IF NOT EXISTS sovereign_model_preparations (
      preparation_id TEXT PRIMARY KEY,
      owner_scope TEXT NOT NULL,
      discipline_id TEXT NOT NULL,
      model_id TEXT NOT NULL,
      mode TEXT NOT NULL,
      training_mode TEXT NOT NULL,
      status TEXT NOT NULL,
      stage TEXT NOT NULL,
      request_json JSONB NOT NULL,
      preflight_json JSONB NOT NULL DEFAULT '{}',
      receipt_json JSONB,
      error TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
    );
    CREATE INDEX IF NOT EXISTS sovereign_model_preparations_owner_idx
      ON sovereign_model_preparations (owner_scope, updated_at DESC);
    CREATE TABLE IF NOT EXISTS sovereign_model_targets (
      target_id TEXT PRIMARY KEY,
      owner_scope TEXT NOT NULL,
      name TEXT NOT NULL,
      public_key_pem TEXT NOT NULL,
      key_fingerprint TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'ACTIVE',
      enrolled_by TEXT NOT NULL,
      enrolled_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      UNIQUE (owner_scope, key_fingerprint)
    );
    CREATE INDEX IF NOT EXISTS sovereign_model_targets_owner_idx
      ON sovereign_model_targets (owner_scope, enrolled_at DESC);
  `).then(() => undefined);
  return preparationTableReady!;
}
function ownerOf(req: import("express").Request): string {
  const owner = (req as any).verifiedEmail;
  if (typeof owner !== "string" || !owner.trim()) throw new Error("Verified owner identity is required");
  return owner;
}
function hasTargetRegistryAdmin(req: import("express").Request): boolean {
  const expected = process.env.ADMIN_KEY;
  const provided = req.get("x-admin-key");
  if (!expected || !provided) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(provided);
  return a.length === b.length && timingSafeEqual(a, b);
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

type PreparationRequest = {
  disciplineId?: unknown;
  modelId?: unknown;
  mode?: unknown;
  trainingMode?: unknown;
  regulationPackIds?: unknown;
  guidanceIds?: unknown;
  target?: { platform?: unknown; architecture?: unknown };
  sourceUrl?: unknown;
  targetId?: unknown;
  modelSha256?: unknown;
  corpusApproval?: { approved?: unknown; approvalId?: unknown; corpusSha256?: unknown; metadataSha256?: unknown };
  evaluation?: { passed?: unknown; reportId?: unknown; score?: unknown; metadataSha256?: unknown };
  receiptPublicKey?: unknown;
};

const SHA256_RE = /^[a-f0-9]{64}$/i;
const RUNTIME_DIGEST_RE = /^sha256:[a-f0-9]{32,}$/i;
const ALLOWED_MODEL_HOSTS = new Set(["registry.ollama.ai", "ollama.com", "huggingface.co"]);

function catalogDiscipline(id: unknown) {
  return sovereignPackageManifest.disciplines?.find(item => item.id === id);
}
function catalogModel(id: unknown) {
  return sovereignPackageManifest.models?.find(item => item.id === id);
}
export function preparationDigest(value: unknown): string {
  return `sha256:${createHash("sha256").update(canonicalJson(value)).digest("hex")}`;
}
function ticketSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is required for model preparation tickets");
  return secret;
}
export function issuePreparationTicket(payload: Record<string, unknown>): string {
  const encoded = Buffer.from(canonicalJson(payload)).toString("base64url");
  const signature = createHmac("sha256", ticketSecret()).update(encoded).digest("base64url");
  return `${encoded}.${signature}`;
}
export function verifyPreparationTicket(token: string, payload: Record<string, unknown>): boolean {
  const [encoded, signature] = token.split(".");
  if (!encoded || !signature) return false;
  const expectedPayload = Buffer.from(canonicalJson(payload)).toString("base64url");
  if (encoded !== expectedPayload) return false;
  const expected = createHmac("sha256", ticketSecret()).update(encoded).digest();
  const actual = Buffer.from(signature, "base64url");
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
export function validSourceUrl(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && ALLOWED_MODEL_HOSTS.has(url.hostname);
  } catch {
    return false;
  }
}
function validateReceiptPublicKey(value: unknown): { pem: string; fingerprint: string } {
  if (typeof value !== "string" || value.length < 40 || value.length > 10_000) {
    throw new Error("receiptPublicKey must be the target's Ed25519 public key in PEM format");
  }
  try {
    const key = createPublicKey(value);
    if (key.asymmetricKeyType !== "ed25519") throw new Error("not Ed25519");
    const der = key.export({ type: "spki", format: "der" });
    return {
      pem: key.export({ type: "spki", format: "pem" }).toString(),
      fingerprint: `sha256:${createHash("sha256").update(der).digest("hex")}`,
    };
  } catch {
    throw new Error("receiptPublicKey must be a valid Ed25519 public key");
  }
}
export function requireRegisteredModelTarget(
  requestedTargetId: unknown,
  ownerScope: string,
  target: { target_id: string; owner_scope: string; public_key_pem: string; key_fingerprint: string; status: string } | null,
) {
  if (
    typeof requestedTargetId !== "string"
    || !target
    || target.target_id !== requestedTargetId
    || target.owner_scope !== ownerScope
    || target.status !== "ACTIVE"
  ) {
    throw new Error("Select an active administrator-enrolled model target");
  }
  return target;
}
export function validatePreparationRequest(body: PreparationRequest) {
  const discipline = catalogDiscipline(body.disciplineId);
  const model = catalogModel(body.modelId);
  if (!discipline) throw new Error("Select a discipline from the approved catalog");
  if (!model || model.allowlisted !== true) throw new Error("Select an allowlisted model from the approved catalog");
  if (body.mode !== "online" && body.mode !== "offline") throw new Error("mode must be online or offline");
  if (body.trainingMode !== "context" && body.trainingMode !== "lora") throw new Error("trainingMode must be context or lora");
  if (!validSourceUrl(body.sourceUrl)) throw new Error("Model source must be HTTPS and on the approved source allowlist");
  if (body.modelSha256 !== undefined && (typeof body.modelSha256 !== "string" || !SHA256_RE.test(body.modelSha256))) {
    throw new Error("modelSha256 must be a 64-character hexadecimal checksum");
  }
  const targetId = typeof body.targetId === "string" && /^smt_[a-z0-9_-]{8,80}$/i.test(body.targetId)
    ? body.targetId
    : null;
  const packIds = Array.isArray(body.regulationPackIds) ? body.regulationPackIds.filter((id): id is string => typeof id === "string") : discipline.regulationPackIds;
  if (!packIds.length || packIds.some(id => !discipline.regulationPackIds.includes(id))) {
    throw new Error("Every selected source pack must belong to the selected discipline");
  }
  const guidanceIds = Array.isArray(body.guidanceIds) ? body.guidanceIds.filter((id): id is string => typeof id === "string") : discipline.guidance.map(item => item.id);
  if (!guidanceIds.length || guidanceIds.some(id => !discipline.guidance.some(item => item.id === id))) {
    throw new Error("Every selected guidance source must belong to the selected discipline");
  }
  const sourcePacks = packIds.map(id => {
    const pack = sovereignPackageManifest.regulationPacks.find(item => item.id === id);
    if (!pack || !("contentSha256" in pack) || !SHA256_RE.test(String(pack.contentSha256))) {
      throw new Error(`Source pack ${id} has no manifest-bound corpus digest and cannot prepare a model`);
    }
    return {
      id: pack.id,
      version: pack.version,
      status: pack.status,
      source: pack.source,
      metadataSha256: pack.metadataSha256,
      contentSha256: pack.contentSha256,
      supersession: pack.supersession,
    };
  });
  const sourceScope = {
    manifestVersion: sovereignPackageManifest.manifestVersion,
    disciplineId: discipline.id,
    guidance: discipline.guidance.filter(item => guidanceIds.includes(item.id)),
    packs: sourcePacks,
    exclusions: discipline.exclusions,
  };
  const receiptKey = validateReceiptPublicKey(body.receiptPublicKey);
  const target = body.target && {
    platform: typeof body.target.platform === "string" ? body.target.platform : "",
    architecture: typeof body.target.architecture === "string" ? body.target.architecture : "",
  };
  if (body.trainingMode === "lora") {
    if (body.mode !== "offline") {
      throw new Error("Actual LoRA runs on the approved local MLX target; use offline preparation with verified local model assets");
    }
    if (target?.platform !== "macos" || target.architecture !== "aarch64") {
      throw new Error("Actual LoRA preparation is gated to Apple Silicon macOS (aarch64) with MLX");
    }
    if (
      body.corpusApproval?.approved !== true
      || typeof body.corpusApproval.approvalId !== "string"
      || !SHA256_RE.test(String(body.corpusApproval.corpusSha256 ?? ""))
      || !SHA256_RE.test(String(body.corpusApproval.metadataSha256 ?? ""))
    ) {
      throw new Error("LoRA requires approved corpus bytes and metadata SHA-256 checksums");
    }
    if (
      body.evaluation?.passed !== true
      || typeof body.evaluation.reportId !== "string"
      || typeof body.evaluation.score !== "number"
      || !SHA256_RE.test(String(body.evaluation.metadataSha256 ?? ""))
    ) {
      throw new Error("LoRA requires passing evaluation metadata before preparation");
    }
  }
  return {
    discipline,
    model,
    mode: body.mode as "online" | "offline",
    trainingMode: body.trainingMode as "context" | "lora",
    regulationPackIds: packIds,
    guidanceIds,
    sourcePacks,
    sourceScope,
    sourceScopeDigest: preparationDigest(sourceScope),
    receiptPublicKey: receiptKey.pem,
    receiptKeyFingerprint: receiptKey.fingerprint,
    targetId,
    target: target ?? { platform: "", architecture: "" },
    sourceUrl: body.sourceUrl || null,
    modelSha256: body.modelSha256 || null,
    corpusApproval: body.corpusApproval ?? null,
    evaluation: body.evaluation ?? null,
  };
}

function preparationResponse(row: any) {
  return {
    id: row.preparation_id,
    disciplineId: row.discipline_id,
    modelId: row.model_id,
    mode: row.mode,
    trainingMode: row.training_mode,
    status: row.status,
    stage: row.stage,
    request: row.request_json,
    preflight: row.preflight_json ?? {},
    receipt: row.receipt_json ?? null,
    command: row.request_json?.command ?? null,
    error: row.error ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

sovereignPackageRouter.get("/model-targets", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query(
      `SELECT target_id, name, key_fingerprint, status, enrolled_at
       FROM sovereign_model_targets
       WHERE owner_scope=$1 AND status='ACTIVE'
       ORDER BY enrolled_at DESC`,
      [ownerOf(req)],
    );
    return res.json({ targets: rows.map(row => ({
      id: row.target_id,
      name: row.name,
      keyFingerprint: row.key_fingerprint,
      status: row.status,
      enrolledAt: row.enrolled_at,
    })) });
  } catch {
    return res.status(503).json({ error: "Model target registry is unavailable" });
  }
});

sovereignPackageRouter.post("/model-targets", async (req, res) => {
  if (!hasTargetRegistryAdmin(req)) return res.status(403).json({ error: "Administrator authorization is required to enroll a model target" });
  try {
    await ensurePreparationTable();
    const key = validateReceiptPublicKey(req.body?.publicKey);
    const name = typeof req.body?.name === "string" && req.body.name.trim().length >= 2
      ? req.body.name.trim().slice(0, 120)
      : "Approved model target";
    const id = `smt_${createHash("sha256").update(`${ownerOf(req)}:${key.fingerprint}`).digest("hex").slice(0, 24)}`;
    const { rows } = await pool.query(
      `INSERT INTO sovereign_model_targets
       (target_id, owner_scope, name, public_key_pem, key_fingerprint, status, enrolled_by)
       VALUES ($1,$2,$3,$4,$5,'ACTIVE',$2)
       ON CONFLICT (owner_scope, key_fingerprint)
       DO UPDATE SET name=EXCLUDED.name, status='ACTIVE'
       RETURNING target_id, name, key_fingerprint, status, enrolled_at`,
      [id, ownerOf(req), name, key.pem, key.fingerprint],
    );
    return res.status(201).json({
      target: {
        id: rows[0].target_id,
        name: rows[0].name,
        keyFingerprint: rows[0].key_fingerprint,
        status: rows[0].status,
        enrolledAt: rows[0].enrolled_at,
      },
    });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Target enrollment failed" });
  }
});

sovereignPackageRouter.get("/model-catalog", (_req, res) => {
  return res.json({
    manifestVersion: sovereignPackageManifest.manifestVersion,
    disciplines: sovereignPackageManifest.disciplines ?? [],
    models: sovereignPackageManifest.models ?? [],
    sourcePolicy: {
      online: "Only the selected catalog model and HTTPS allowlisted registries may be used.",
      offline: "No network access is permitted. Import a receipt proving the exact local artifact SHA-256.",
      excluded: "Arbitrary URLs, unlisted models, and unverified bytes are rejected.",
    },
  });
});

sovereignPackageRouter.get("/preparations", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query(
      `SELECT * FROM sovereign_model_preparations WHERE owner_scope=$1 ORDER BY updated_at DESC LIMIT 50`,
      [ownerOf(req)],
    );
    return res.json({ preparations: rows.map(preparationResponse) });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

sovereignPackageRouter.post("/preparations", async (req, res) => {
  try {
    await ensurePreparationTable();
    const owner = ownerOf(req);
    const targetId = typeof req.body?.targetId === "string" ? req.body.targetId : "";
    const targetResult = await pool.query(
      `SELECT target_id, public_key_pem, key_fingerprint
       FROM sovereign_model_targets
       WHERE target_id=$1 AND owner_scope=$2 AND status='ACTIVE'`,
      [targetId, owner],
    );
    let registeredTarget;
    try {
      registeredTarget = requireRegisteredModelTarget(targetId, owner, targetResult.rows[0] ?? null);
    } catch (error: any) {
      return res.status(400).json({ error: error.message });
    }
    const validated = validatePreparationRequest({
      ...(req.body ?? {}),
      targetId: registeredTarget.target_id,
      receiptPublicKey: registeredTarget.public_key_pem,
    });
    const id = cryptoRandomId();
    const ticketPayload = {
      preparationId: id,
      disciplineId: validated.discipline.id,
      modelId: validated.model.id,
      mode: validated.mode,
      trainingMode: validated.trainingMode,
      sourceScopeDigest: validated.sourceScopeDigest,
      expectedModelSha256: validated.modelSha256,
      receiptKeyFingerprint: validated.receiptKeyFingerprint,
      targetId: validated.targetId,
      corpusSha256: validated.corpusApproval?.corpusSha256 ?? null,
      corpusMetadataSha256: validated.corpusApproval?.metadataSha256 ?? null,
      evaluationMetadataSha256: validated.evaluation?.metadataSha256 ?? null,
    };
    const planTicket = issuePreparationTicket(ticketPayload);
    const command = buildPreparationCommand(id, validated, planTicket);
    const request = {
      disciplineId: validated.discipline.id,
      modelId: validated.model.id,
      mode: validated.mode,
      trainingMode: validated.trainingMode,
      regulationPackIds: validated.regulationPackIds,
      guidanceIds: validated.guidanceIds,
      target: validated.target,
      targetId: validated.targetId,
      sourceUrl: validated.sourceUrl,
      modelSha256: validated.modelSha256,
      corpusApproval: validated.corpusApproval,
      evaluation: validated.evaluation,
      sourcePacks: validated.sourcePacks,
      sourceScope: validated.sourceScope,
      sourceScopeDigest: validated.sourceScopeDigest,
      planTicket,
      ticketPayload,
      receiptPublicKey: validated.receiptPublicKey,
      receiptKeyFingerprint: validated.receiptKeyFingerprint,
      command,
    };
    const receipt: Record<string, any> = {
      schema: "gp.sovereign-model-preparation.receipt.v1",
      preparationId: id,
      state: "PLANNED",
      disciplineId: validated.discipline.id,
      modelId: validated.model.id,
      mode: validated.mode,
      trainingMode: validated.trainingMode,
      sourcePackIds: validated.regulationPackIds,
      sourceScope: validated.sourceScope,
      sourceScopeDigest: validated.sourceScopeDigest,
      planTicket,
      receiptKeyFingerprint: validated.receiptKeyFingerprint,
      integrity: { status: "pending", scope: validated.mode === "offline" ? "file-sha256" : "ollama-runtime-manifest-digest" },
      gates: {
        hardware: "pending",
        storage: "pending",
        runtime: "pending",
        networkMode: "pending",
        corpusApproval: validated.trainingMode === "lora" ? "passed" : "not-required",
        evaluation: validated.trainingMode === "lora" ? "passed" : "not-required",
      },
      receiptDigest: null,
    };
    receipt.receiptDigest = preparationDigest(receipt);
    const { rows } = await pool.query(
      `INSERT INTO sovereign_model_preparations
       (preparation_id, owner_scope, discipline_id, model_id, mode, training_mode, status, stage, request_json, receipt_json)
       VALUES ($1,$2,$3,$4,$5,$6,'PLANNED','preflight',$7,$8) RETURNING *`,
      [id, owner, validated.discipline.id, validated.model.id, validated.mode, validated.trainingMode, JSON.stringify(request), JSON.stringify(receipt)],
    );
    return res.status(201).json({ preparation: preparationResponse(rows[0]), command });
  } catch (error) {
    return res.status(400).json({ error: error instanceof Error ? error.message : "Invalid model preparation request" });
  }
});

function cryptoRandomId(): string {
  return `smp_${Date.now().toString(36)}_${createHash("sha256").update(`${Date.now()}_${Math.random()}`).digest("hex").slice(0, 18)}`;
}
export function buildPreparationCommand(id: string, value: ReturnType<typeof validatePreparationRequest>, planTicket?: string): string {
  const packs = value.regulationPackIds.map(pack => ` --regulation-pack ${shellQuote(pack)}`).join("");
  const guidance = value.guidanceIds.map(id => ` --guidance-id ${shellQuote(id)}`).join("");
  const ticket = planTicket ? ` --plan-ticket ${shellQuote(planTicket)}` : "";
  const lora = value.trainingMode === "lora"
    ? ` --lora-data /path/to/approved-lora-dataset --approved-corpus-metadata /path/to/corpus-approval.json --evaluation-metadata /path/to/passing-evaluation.json --expected-corpus-sha256 ${shellQuote(String(value.corpusApproval?.corpusSha256))} --corpus-metadata-sha256 ${shellQuote(String(value.corpusApproval?.metadataSha256))} --evaluation-metadata-sha256 ${shellQuote(String(value.evaluation?.metadataSha256))}`
    : "";
  const base = `bash scripts/offline/prepare-discipline-model.sh --preparation-id ${shellQuote(id)} --discipline ${shellQuote(value.discipline.id)} --model-id ${shellQuote(value.model.id)} --model ${shellQuote(value.model.modelRef)} --mode ${value.mode} --training-mode ${value.trainingMode}${packs}${guidance}${ticket} --receipt-signing-key /path/to/target-ed25519-private-key.pem${lora}`;
  const localAsset = value.mode === "offline"
    ? ` --model-path /path/to/verified/model-or-mlx-directory --model-sha256 ${value.modelSha256 ? shellQuote(value.modelSha256) : "<sha256>"}`
    : "";
  return `${base}${localAsset} --output ./preparation-receipt.json`;
}
function shellQuote(value: string): string {
  return `'${value.replaceAll("'", "'\\''")}'`;
}

type ReceiptExpected = {
  preparation_id: string;
  discipline_id: string;
  model_id: string;
  mode: "online" | "offline";
  training_mode: "context" | "lora";
  status: string;
  request_json: {
    regulationPackIds?: string[];
    modelSha256?: string | null;
    sourceScopeDigest?: string;
    sourcePacks?: Array<{ id: string; contentSha256: string }>;
    planTicket?: string;
    ticketPayload?: Record<string, unknown>;
    receiptPublicKey?: string;
    receiptKeyFingerprint?: string;
    targetId?: string;
    corpusApproval?: { corpusSha256?: string; metadataSha256?: string };
    evaluation?: { metadataSha256?: string };
  };
  preflight_json?: { passed?: boolean };
};

export function validateImportedPreparationReceipt(row: ReceiptExpected, receipt: any) {
  if (!receipt || receipt.preparationId !== row.preparation_id || receipt.disciplineId !== row.discipline_id || receipt.modelId !== row.model_id) {
    throw new Error("Receipt identity does not match this preparation");
  }
  if (
    typeof row.request_json.planTicket !== "string"
    || receipt.planTicket !== row.request_json.planTicket
    || !row.request_json.ticketPayload
    || !verifyPreparationTicket(row.request_json.planTicket, row.request_json.ticketPayload)
  ) {
    throw new Error("Receipt is not bound to the server-issued preparation ticket");
  }
  if (receipt.targetId !== row.request_json.targetId) {
    throw new Error("Receipt target identity does not match the administrator-enrolled target");
  }
  if (
    receipt.receiptSignature?.algorithm !== "Ed25519"
    || receipt.receiptSignature?.keyFingerprint !== row.request_json.receiptKeyFingerprint
    || typeof receipt.receiptSignature?.signature !== "string"
    || typeof row.request_json.receiptPublicKey !== "string"
  ) {
    throw new Error("Receipt is missing the registered target Ed25519 signature");
  }
  const expectedState = row.training_mode === "lora" ? "TRAINED" : "CUSTOMIZED";
  if (receipt.state !== expectedState) throw new Error(`Receipt state must be ${expectedState}; training modes cannot silently fall back`);
  if (row.preflight_json?.passed !== true && row.status !== "RUNNING") throw new Error("A passing preflight record is required before importing execution evidence");
  const expectedScope = row.mode === "offline" ? "file-sha256" : "ollama-runtime-manifest-digest";
  if (receipt.integrity?.status !== "verified" || receipt.integrity?.scope !== expectedScope) {
    throw new Error(`Receipt must prove verified integrity with scope ${expectedScope}`);
  }
  const digest = receipt.modelSha256 ?? receipt.runtimeDigest;
  if (row.mode === "offline" ? !SHA256_RE.test(String(digest)) : !RUNTIME_DIGEST_RE.test(String(digest))) {
    throw new Error("Receipt is missing a valid model integrity value");
  }
  if (row.mode === "offline" && row.request_json.modelSha256 && String(digest).toLowerCase() !== row.request_json.modelSha256.toLowerCase()) {
    throw new Error("Receipt model checksum does not match the planned air-gapped artifact");
  }
  const expectedPacks = [...new Set(row.request_json.regulationPackIds ?? [])].sort();
  const receiptPacks = Array.isArray(receipt.sourcePackIds) ? [...new Set(receipt.sourcePackIds)].sort() : [];
  if (
    JSON.stringify(receiptPacks) !== JSON.stringify(expectedPacks)
    || receipt.sourceScopeDigest !== row.request_json.sourceScopeDigest
    || canonicalJson(receipt.sourcePackContentHashes ?? {}) !== canonicalJson(Object.fromEntries((row.request_json.sourcePacks ?? []).map(pack => [pack.id, pack.contentSha256])))
  ) {
    throw new Error("Receipt source scope does not match the approved preparation plan");
  }
  if (
    row.training_mode === "lora"
    && (
      receipt.trainingCorpusSha256 !== row.request_json.corpusApproval?.corpusSha256
      || receipt.corpusMetadataSha256 !== row.request_json.corpusApproval?.metadataSha256
      || receipt.evaluationMetadataSha256 !== row.request_json.evaluation?.metadataSha256
      || !SHA256_RE.test(String(receipt.adapterOutputSha256 ?? ""))
    )
  ) {
    throw new Error("LoRA receipt is not bound to the approved corpus, evaluation, and adapter-output hashes");
  }
  const expectedReceiptDigest = preparationDigest({ ...receipt, receiptDigest: null, receiptSignature: null });
  if (receipt.receiptDigest !== expectedReceiptDigest) throw new Error("Receipt digest is invalid");
  const signedPayload = Buffer.from(canonicalJson({ ...receipt, receiptSignature: null }));
  const signature = Buffer.from(receipt.receiptSignature.signature, "base64");
  if (!verifySignature(null, signedPayload, row.request_json.receiptPublicKey, signature)) {
    throw new Error("Receipt target signature is invalid");
  }
  return receipt;
}

export function canActivatePreparation(status: string, receipt: any): boolean {
  if ((status !== "CUSTOMIZED" && status !== "TRAINED") || receipt?.integrity?.status !== "verified") return false;
  return status !== "TRAINED" || SHA256_RE.test(String(receipt?.adapterOutputSha256 ?? ""));
}

export function canRollbackPreparation(status: string): boolean {
  return status === "ACTIVE";
}

sovereignPackageRouter.post("/preparations/:id/preflight", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query<any>("SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2", [req.params.id, ownerOf(req)]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Preparation not found" });
    if (row.status === "ACTIVE" || row.status === "ROLLED_BACK") return res.status(409).json({ error: "Preparation is no longer in a preflight state" });
    const input = req.body ?? {};
    const required = ["hardware", "storage", "runtime", "networkMode"];
    const gates = Object.fromEntries(required.map(key => [key, input[key] === true ? "passed" : "failed"]));
    gates.corpusApproval = row.training_mode === "lora" ? (row.request_json.corpusApproval?.approved === true ? "passed" : "failed") : "not-required";
    gates.evaluation = row.training_mode === "lora" ? (row.request_json.evaluation?.passed === true ? "passed" : "failed") : "not-required";
    const passed = Object.values(gates).every(value => value === "passed" || value === "not-required");
    const status = passed ? "READY_TO_EXECUTE" : "PREFLIGHT_FAILED";
    const preflight = { ...input, checkedAt: new Date().toISOString(), gates, passed };
    const updated = await pool.query(
      "UPDATE sovereign_model_preparations SET status=$1, stage='acquisition', preflight_json=$2, updated_at=now() WHERE preparation_id=$3 AND owner_scope=$4 AND status = ANY($5::text[]) RETURNING preparation_id",
      [status, JSON.stringify(preflight), row.preparation_id, ownerOf(req), ["PLANNED", "PREFLIGHT_FAILED", "READY_TO_EXECUTE", "FAILED"]],
    );
    if (!updated.rowCount) return res.status(409).json({ error: "Preparation state changed; reload before running preflight again" });
    return res.json({ status, preflight });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

sovereignPackageRouter.post("/preparations/:id/execute", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query<any>("SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2", [req.params.id, ownerOf(req)]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Preparation not found" });
    if (row.status !== "READY_TO_EXECUTE" && row.status !== "FAILED") return res.status(409).json({ error: "Run preflight successfully before execution" });
    if (row.mode === "offline") return res.status(409).json({ error: "Offline preparation must run on the air-gapped target; import its receipt here" });
    const signingKeyFile = process.env.SOVEREIGN_RECEIPT_SIGNING_KEY_FILE;
    if (!signingKeyFile || !existsSync(signingKeyFile)) return res.status(503).json({ error: "This host has no target receipt signing key; run the generated command on the configured target" });
    const scriptCandidates = [resolve(process.cwd(), "scripts/offline/prepare-discipline-model.sh"), resolve(process.cwd(), "../../scripts/offline/prepare-discipline-model.sh")];
    const script = scriptCandidates.find(existsSync);
    if (!script) return res.status(503).json({ error: "Preparation script is not available on this server" });
    const outPath = `/tmp/${row.preparation_id}-receipt.json`;
    const request = row.request_json;
    const args = [script, "--preparation-id", row.preparation_id, "--discipline", request.disciplineId, "--model-id", request.modelId, "--model", catalogModel(request.modelId)?.modelRef ?? "", "--mode", "online", "--training-mode", row.training_mode, "--plan-ticket", request.planTicket, "--receipt-signing-key", signingKeyFile, "--output", outPath, ...request.regulationPackIds.flatMap((pack: string) => ["--regulation-pack", pack]), ...request.guidanceIds.flatMap((id: string) => ["--guidance-id", id])];
    const claimed = await pool.query(
      "UPDATE sovereign_model_preparations SET status='RUNNING', stage='acquisition', error=NULL, updated_at=now() WHERE preparation_id=$1 AND owner_scope=$2 AND status = ANY($3::text[]) RETURNING preparation_id",
      [row.preparation_id, ownerOf(req), ["READY_TO_EXECUTE", "FAILED"]],
    );
    if (!claimed.rowCount) return res.status(409).json({ error: "Preparation is already running or its state changed; reload before retrying" });
    const child = spawn("bash", args, { stdio: ["ignore", "ignore", "pipe"] });
    let stderr = "";
    child.stderr.on("data", chunk => { stderr = `${stderr}${String(chunk)}`.slice(-4000); });
    child.on("close", async (code) => {
      try {
        if (code === 0) {
          const imported = JSON.parse(await readFile(outPath, "utf8"));
          const receipt = validateImportedPreparationReceipt(row, imported);
          await pool.query("UPDATE sovereign_model_preparations SET status=$1, stage='complete', receipt_json=$2, error=NULL, updated_at=now() WHERE preparation_id=$3 AND owner_scope=$4 AND status='RUNNING'", [receipt.state === "TRAINED" ? "TRAINED" : "CUSTOMIZED", JSON.stringify(receipt), row.preparation_id, ownerOf(req)]);
        } else {
          await pool.query("UPDATE sovereign_model_preparations SET status='FAILED', stage='execution', error=$1, updated_at=now() WHERE preparation_id=$2 AND owner_scope=$3 AND status='RUNNING'", [stderr || `Preparation exited with code ${code}`, row.preparation_id, ownerOf(req)]);
        }
      } catch (error) {
        await pool.query("UPDATE sovereign_model_preparations SET status='FAILED', stage='receipt', error=$1, updated_at=now() WHERE preparation_id=$2 AND owner_scope=$3 AND status='RUNNING'", [error instanceof Error ? error.message : "Receipt could not be persisted", row.preparation_id, ownerOf(req)]);
      }
    });
    return res.status(202).json({ preparationId: row.preparation_id, status: "RUNNING", message: "Preparation started; poll the durable preparation record for progress." });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

sovereignPackageRouter.post("/preparations/:id/receipt", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query<any>("SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2", [req.params.id, ownerOf(req)]);
    const row = rows[0];
    const receipt = req.body?.receipt;
    if (!row) return res.status(404).json({ error: "Preparation not found" });
    let storedReceipt;
    try {
      storedReceipt = validateImportedPreparationReceipt(row, receipt);
    } catch (error) {
      return res.status(400).json({ error: error instanceof Error ? error.message : "Receipt validation failed" });
    }
    const imported = await pool.query(
      "UPDATE sovereign_model_preparations SET status=$1, stage='complete', receipt_json=$2, error=NULL, updated_at=now() WHERE preparation_id=$3 AND owner_scope=$4 AND status = ANY($5::text[]) RETURNING preparation_id",
      [receipt.state, JSON.stringify(storedReceipt), row.preparation_id, ownerOf(req), ["READY_TO_EXECUTE", "RUNNING", "FAILED"]],
    );
    if (!imported.rowCount) return res.status(409).json({ error: "Receipt was already imported or preparation state changed" });
    return res.status(201).json({ preparation: { ...preparationResponse({ ...row, status: receipt.state, stage: "complete", receipt_json: storedReceipt }), receipt: storedReceipt } });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

sovereignPackageRouter.get("/preparations/:id", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query<any>("SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2", [req.params.id, ownerOf(req)]);
    return rows[0] ? res.json({ preparation: preparationResponse(rows[0]) }) : res.status(404).json({ error: "Preparation not found" });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

sovereignPackageRouter.post("/preparations/:id/activate", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query<any>("SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2", [req.params.id, ownerOf(req)]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Preparation not found" });
    if (!canActivatePreparation(row.status, row.receipt_json)) return res.status(409).json({ error: "Only a verified customized or trained receipt can be activated" });
    const receipt = { ...row.receipt_json, activation: { state: "ACTIVE", scope: "guardian-qs-control-plane-record", activatedAt: new Date().toISOString(), operatorNote: typeof req.body?.operatorNote === "string" ? req.body.operatorNote.slice(0, 500) : null } };
    receipt.receiptDigest = preparationDigest({ ...receipt, receiptDigest: null });
    const activated = await pool.query(
      "UPDATE sovereign_model_preparations SET status='ACTIVE', stage='activation', receipt_json=$1, updated_at=now() WHERE preparation_id=$2 AND owner_scope=$3 AND status = ANY($4::text[]) RETURNING preparation_id",
      [JSON.stringify(receipt), row.preparation_id, ownerOf(req), ["CUSTOMIZED", "TRAINED"]],
    );
    if (!activated.rowCount) return res.status(409).json({ error: "Preparation was already activated or its state changed" });
    return res.json({ status: "ACTIVE", receipt });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

sovereignPackageRouter.post("/preparations/:id/rollback", async (req, res) => {
  try {
    await ensurePreparationTable();
    const { rows } = await pool.query<any>("SELECT * FROM sovereign_model_preparations WHERE preparation_id=$1 AND owner_scope=$2", [req.params.id, ownerOf(req)]);
    const row = rows[0];
    if (!row) return res.status(404).json({ error: "Preparation not found" });
    if (!canRollbackPreparation(row.status)) return res.status(409).json({ error: "Only an active preparation can be rolled back" });
    const receipt = { ...row.receipt_json, rollback: { state: "ROLLED_BACK", rolledBackAt: new Date().toISOString(), operatorNote: typeof req.body?.operatorNote === "string" ? req.body.operatorNote.slice(0, 500) : null } };
    receipt.receiptDigest = preparationDigest({ ...receipt, receiptDigest: null });
    const rolledBack = await pool.query(
      "UPDATE sovereign_model_preparations SET status='ROLLED_BACK', stage='rollback', receipt_json=$1, updated_at=now() WHERE preparation_id=$2 AND owner_scope=$3 AND status='ACTIVE' RETURNING preparation_id",
      [JSON.stringify(receipt), row.preparation_id, ownerOf(req)],
    );
    if (!rolledBack.rowCount) return res.status(409).json({ error: "Preparation was already rolled back or its state changed" });
    return res.json({ status: "ROLLED_BACK", receipt, message: "Rollback is recorded. Remove the active adapter/model on the target using the printed rollback command." });
  } catch {
    return res.status(503).json({ error: "Model preparation storage is unavailable" });
  }
});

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