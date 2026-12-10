/**
 * Guardian Posse LSOA — Local Sovereign Operator Agent.
 *
 * The desktop boundary is intentionally small:
 *   renderer -> contextBridge -> IPC -> local Ollama / local files
 *
 * No terminal executor, Replit credential, or admin key belongs in this
 * application. Guardian Hub calls follow explicit opt-in and use the existing
 * unprivileged LSOA session; chat receipts sync through metadata-only intake.
 */

import {
  app,
  BrowserWindow,
  ipcMain as electronIpcMain,
  session,
  dialog,
  shell,
} from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { NativeConnectors } from "./connectors";
import { isConnectorWindow } from "./connector-window";
import { assertNativeDocument } from "./native-ipc";
import { SpreadsheetWorkspace } from "./spreadsheet";
import { readSpiderClawObservation } from "./spiderclaw-observation";
import { verifyModelApproval, verifyPostTrainingEvaluation, verifyPreparationEvidence, type ApprovedModel } from "./model-approval";
import { v4ChainHash, v5PreSealFields } from "./receipt-chain";
import { makeReceiptRelayEnvelope, queueLocalReceipts, relayQueuedReceipts, SerialReceiptQueue, type ReceiptRelayEnvelope } from "./receipt-sync";
import { cancelTraining, getTrainingStatus, getTrainingGovernanceInput, recoverTrainingWorkingInputs, selectTraining, startTraining, stopTrainingOnExit, type TrainingKind } from "./training";
import { checkConfiguredHub, createGenerationCounter, createOverwatchService, fetchPeerCatalog } from "./overwatch";
import { createNativeSkillGovernance, confirmControl } from "./skill-native";
import { RecruitingClient, runRecruitingTask } from "./recruiting";
import { NucleusIngress } from "./nucleus-ingress";
import { normalizeHubApiUrl, hubRegistrationError } from "./hub-connection";
import { HubAuthority, credentialForHub, credentialsByHub, retainHubCredential } from "./hub-authority";
import { atomicPrivateWrite, readReceiptStore } from "./receipt-store";
import { recoverCompletedChatReceipts, type ChatReceiptProjection } from "./receipt-recovery";
import { buildSubjectMessages, cmmcAnswerWarnings, isCmmcAssessmentContext, retrieveSubjectSources } from "./subject-grounding";
import { modelDisplayName, modelFingerprintSentence } from "./model-display";
import { listLocalModels, checkLocalManifest, normalizeDigest, type InstalledModel, type ModelScope } from "./local-model";

const APP_VERSION = "0.1.0";
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "llama3.1:8b";
const DEFAULT_HUB_URL = "";
const REQUEST_TIMEOUT_MS = 10_000;
const CHAT_TIMEOUT_MS = 5 * 60 * 1000;
const GENESIS = "LSOA-LOCAL-GENESIS";

type Config = {
  ollamaBaseUrl: string;
  model: string;
  approvedModel?: ApprovedModel;
  selectedModel?: ModelScope;
  hubUrl: string;
  hubEnabled: boolean;
  spiderClawNodeCredential?: string;
  spiderClawObservationReadToken?: string;
};

type AgentState = {
  sessionId: string;
  hubConnected: boolean;
  hubUrl: string;
  hubLastError?: string;
  hubLastConfirmedAt?: string;
  relayCredential?: string;
  relayCredentialHubUrl?: string;
  hubCredentials?: Record<string, string>;
};

type OllamaStatus = {
  reachable: boolean;
  model: string;
  models: string[];
  candidates?: InstalledModel[];
  state: "ready" | "runtime-unavailable" | "missing-model" | "identity-unverified" | "identity-mismatch" | "selection-required";
  modelAvailable: boolean;
  modelDigest?: string;
  expectedDigest?: string;
  endpoint: string;
  error?: string;
};

type Receipt = {
  version: "LSOA-LOCAL-RECEIPT-v1" | "LSOA-LOCAL-RECEIPT-v2" | "LSOA-LOCAL-RECEIPT-v3" | "LSOA-LOCAL-RECEIPT-v4" | "LSOA-LOCAL-RECEIPT-v5";
  instructionHash?: string;
  governanceActionHash?: string;
  actionId: string;
  sessionId: string;
  seq: number;
  actionType: "chat";
  timestamp: string;
  instruction: string;
  modelProvider: "ollama";
  modelName: string;
  response: string;
  resultHash: string;
  priorHash: string | null;
  preSealHash: string;
  chainHash: string;
  keyFingerprint: string;
  // syncStatus remains readable for legacy receipt files. New receipts report
  // local proof and remote relay custody as separate facts.
  syncStatus?: "local-only" | "synced" | "sync-failed";
  relayStatus?: "not-queued" | "queued" | "delivered";
  relayEnvelope?: ReceiptRelayEnvelope;
  relayError?: string;
  regulationPackVersion?: string;
  regulationPackHash?: string;
  retrievedSources?: Array<{ sourceId: string; sourceHash: string; citation: string; title: string }>;
  approvedModel?: {
    approvalId: string;
    preparationId: string;
    ollamaDigest: string;
    adapterOutputSha256: string;
    evaluationMetadataSha256: string;
    postTrainingEvaluationSha256: string;
  };
};

type RegulationSource = {
  sourceId: string;
  sourceTitle: string;
  citation: string;
  scope: string;
  versionOrStatus: string;
  sourceUrl?: string;
  // Platform documents are reviewed at build time; the original files are not bundled.
  documentPath?: string;
  documentSha256?: string;
  contentExcerpt: string;
  keywords: string[];
  sourceHash: string;
};

type RegulationPack = {
  packVersion: string;
  packHash: string;
  title: string;
  status: string;
  sources: RegulationSource[];
};

type RetrievedSource = Pick<RegulationSource, "sourceId" | "sourceTitle" | "citation" | "sourceHash" | "sourceUrl" | "contentExcerpt">;

type ReceiptVerification = {
  valid: boolean;
  totalRecords: number;
  broken: Array<{ seq: number; actionId: string; reason: string }>;
};

let mainWindow: BrowserWindow | null = null;
let spiderClawWindow: BrowserWindow | null = null;
let receiptWriteQueue: Promise<void> = Promise.resolve();
const receiptChainQueue = new SerialReceiptQueue();
const skills = createNativeSkillGovernance(() => paths().root);
const connectors = new NativeConnectors(skills.runtime);
const overwatch = createOverwatchService({ platform: process.platform,
  governObservation: async (id, effect) => (await skills.runtime.run(id, { platform: process.platform },
    async () => effect(), { observe: true })).value,
});
const hubConfigGeneration = createGenerationCounter();
const hubAuthority = new HubAuthority();
const hubConnectionQueue = new SerialReceiptQueue();
const stateWriteQueue = new SerialReceiptQueue();
let receiptRecovery = { status: "ready", detail: "", recovered: 0, missing: [] as string[] };
const spreadsheet = new SpreadsheetWorkspace({
  govern: async (id, input, effect, observe = false) => (await skills.runtime.run(
    id, input, ({ signal }) => effect(signal), { observe, forbidRetention: true },
  )).value,
  infer: async (prompt, signal) => {
    if (getTrainingStatus().phase === "running") throw new Error("Spreadsheet model questions are paused during local training.");
    return (await runLocalChat(prompt, await readModelConfig(), signal)).response;
  },
});

function paths() {
  const home = app.getPath("home");
  const root = path.join(home, ".lsoa");
  return {
    root,
    config: path.join(root, "config.env"),
    evidence: path.join(root, "evidence"),
    receipts: path.join(root, "evidence", "local-receipts.jsonl"),
    sealKey: path.join(root, "local-seal.key"),
    state: path.join(root, "state.json"),
  };
}

async function ensureLocalHome(): Promise<void> {
  const p = paths();
  await fsp.mkdir(p.evidence, { recursive: true, mode: 0o700 });
  if (!fs.existsSync(p.config)) {
    await fsp.writeFile(
      p.config,
      [
        "# Guardian Posse LSOA local configuration",
        `OLLAMA_BASE_URL=${DEFAULT_OLLAMA_URL}`,
        `LSOA_MODEL=${DEFAULT_MODEL}`,
        `GP_HUB_URL=${DEFAULT_HUB_URL}`,
        "GP_HUB_ENABLED=false",
        "",
      ].join("\n"),
      { mode: 0o600 },
    );
  }
  try {
    await fsp.chmod(p.config, 0o600);
  } catch {
    // Windows development hosts may not support POSIX modes.
  }
}

function parseEnv(content: string): Record<string, string> {
  const result: Record<string, string> = {};
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const assignment = line.startsWith("export ") ? line.slice(7) : line;
    const index = assignment.indexOf("=");
    if (index <= 0) continue;
    const key = assignment.slice(0, index).trim();
    let value = assignment.slice(index + 1).trim();
    if (
      value.length >= 2 &&
      ((value.startsWith("\"") && value.endsWith("\"")) ||
        (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

async function readConfig(): Promise<Config> {
  await ensureLocalHome();
  const values = parseEnv(await fsp.readFile(paths().config, "utf8"));
  const manifestPath = values.LSOA_APPROVED_MODEL_MANIFEST;
  const trustKeyPath = values.LSOA_MODEL_TRUST_KEY_FILE;
  const receiptPath = values.LSOA_PREPARATION_RECEIPT;
  const evaluationPath = values.LSOA_EVALUATION_METADATA;
  const postTrainingPath = values.LSOA_POSTTRAIN_EVALUATION;
  const targetKeyPath = values.LSOA_PREPARATION_TARGET_KEY_FILE;
  if ([manifestPath, trustKeyPath, receiptPath, evaluationPath, postTrainingPath, targetKeyPath].some(Boolean)
    && ![manifestPath, trustKeyPath, receiptPath, evaluationPath, postTrainingPath, targetKeyPath].every(Boolean)) {
    throw new Error("Approved models require a signed approval, target receipt, pre- and post-training evaluations, and separately provisioned trust keys");
  }
  let approvedModel: ApprovedModel | undefined;
  if (manifestPath && trustKeyPath) {
    // A configured approval must never silently fall back to the ordinary base model.
    approvedModel = verifyModelApproval(
      JSON.parse(await fsp.readFile(manifestPath, "utf8")) as unknown,
      await fsp.readFile(trustKeyPath, "utf8"),
    );
    verifyPreparationEvidence(
      approvedModel,
      await fsp.readFile(receiptPath!, undefined),
      await fsp.readFile(evaluationPath!, undefined),
      await fsp.readFile(targetKeyPath!, "utf8"),
    );
    verifyPostTrainingEvaluation(approvedModel, await fsp.readFile(postTrainingPath!));
  }
  return {
    ollamaBaseUrl: normalizeOllamaUrl(values.OLLAMA_BASE_URL || DEFAULT_OLLAMA_URL),
    model: approvedModel?.modelName ?? values.LSOA_MODEL ?? values.OLLAMA_MODEL ?? DEFAULT_MODEL,
    approvedModel,
    hubUrl: values.GP_HUB_URL || values.GUARDIAN_HUB_URL || DEFAULT_HUB_URL,
    hubEnabled: values.GP_HUB_ENABLED === "true",
    spiderClawNodeCredential: values.SPIDERCLAW_NODE_CREDENTIAL,
    spiderClawObservationReadToken: values.SPIDERCLAW_OBSERVATION_READ_TOKEN,
  };
}

function normalizeOllamaUrl(value: string): string {
  return value.trim().replace(/\/+$/, "") || DEFAULT_OLLAMA_URL;
}

function isAllowedOllamaUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const loopbackHost = ["127.0.0.1", "[::1]", "localhost"].includes(parsed.hostname);
    return parsed.protocol === "http:" && loopbackHost && !parsed.username && !parsed.password &&
      parsed.pathname === "/" && !parsed.search && !parsed.hash;
  } catch {
    return false;
  }
}

async function readModelConfig(): Promise<Config> {
  const config = await readConfig();
  if (config.approvedModel) return config;
  const selectedModel = await skills.runtime.selectedLocalModel();
  return selectedModel ? { ...config, model: selectedModel.model.name, selectedModel } : config;
}

function isAllowedHubUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const local = ["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname);
    return parsed.protocol === "https:" || (parsed.protocol === "http:" && local);
  } catch {
    return false;
  }
}

async function writeConfigValue(key: string, value: string): Promise<void> {
  await ensureLocalHome();
  const file = paths().config;
  const original = await fsp.readFile(file, "utf8");
  const lines = original.split(/\r?\n/);
  let replaced = false;
  const next = lines.map((line) => {
    const match = line.match(new RegExp(`^(\\s*(?:export\\s+)?${key})\\s*=`));
    if (!match) return line;
    replaced = true;
    return `${key}=${value}`;
  });
  if (!replaced) next.push(`${key}=${value}`);
  await atomicPrivateWrite(file, next.join("\n"));
}

async function readState(): Promise<AgentState> {
  await ensureLocalHome();
  try {
    const stored = JSON.parse(await fsp.readFile(paths().state, "utf8")) as Partial<AgentState>;
    if (typeof stored.sessionId === "string" && stored.sessionId.length >= 10) {
      return {
        sessionId: stored.sessionId,
        hubConnected: stored.hubConnected === true,
        hubUrl: typeof stored.hubUrl === "string" ? stored.hubUrl : "",
        hubLastError: typeof stored.hubLastError === "string" ? stored.hubLastError : undefined,
        hubLastConfirmedAt: typeof stored.hubLastConfirmedAt === "string" ? stored.hubLastConfirmedAt : undefined,
        relayCredential: typeof stored.relayCredential === "string"
          && /^[A-Za-z0-9_-]{43}$/.test(stored.relayCredential) ? stored.relayCredential : undefined,
        relayCredentialHubUrl: typeof stored.relayCredentialHubUrl === "string" ? stored.relayCredentialHubUrl : undefined,
        hubCredentials: credentialsByHub(stored as AgentState),
      };
    }
    throw new Error("Local session state is invalid; preserve it for operator recovery.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    // Only an actually absent state file is a new local session.
  }
  const state: AgentState = {
    sessionId: crypto.randomUUID(),
    hubConnected: false,
    hubUrl: "",
  };
  await writeState(state);
  return state;
}

async function writeState(state: AgentState): Promise<void> {
  await atomicPrivateWrite(paths().state, `${JSON.stringify(state, null, 2)}\n`);
  try {
    await fsp.chmod(paths().state, 0o600);
  } catch {
    // Windows may not support POSIX permissions; state remains in the user home.
  }
}

async function updateState(change: (state: AgentState) => AgentState): Promise<AgentState> {
  return stateWriteQueue.run(async () => {
    const next = change(await readState());
    await writeState(next);
    return next;
  });
}

async function fetchJson(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<{ response: Response; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: init.signal ? AbortSignal.any([init.signal, controller.signal]) : controller.signal });
    const text = await response.text();
    let data: unknown = {};
    try {
      data = text ? JSON.parse(text) : {};
    } catch {
      data = { raw: text.slice(0, 500) };
    }
    return { response, data };
  } finally {
    clearTimeout(timer);
  }
}

async function getOllamaStatus(config?: Config, signal?: AbortSignal): Promise<OllamaStatus> {
  const resolvedConfig = config ?? await readModelConfig();
  const endpoint = normalizeOllamaUrl(resolvedConfig.ollamaBaseUrl);
  const base = { model: resolvedConfig.model, endpoint, models: [] as string[], modelAvailable: false };
  if (!isAllowedOllamaUrl(endpoint)) {
    return {
      ...base, state: "runtime-unavailable", reachable: false,
      error: "LSOA only connects to Ollama on localhost or loopback HTTP. Update ~/.lsoa/config.env.",
    };
  }
  const request = (url: string, init: RequestInit) => fetchJson(url, { ...init, signal });
  try {
    const catalog = await listLocalModels(endpoint, request);
    const exact = catalog.candidates.find(model => model.name === resolvedConfig.model);
    const selected = resolvedConfig.selectedModel;
    const expectedDigest = selected?.model.digest ?? normalizeDigest(resolvedConfig.approvedModel?.ollamaDigest);
    const discovered = { ...base, reachable: true, models: catalog.names, expectedDigest,
      candidates: resolvedConfig.approvedModel ? [] : catalog.candidates, modelDigest: exact?.digest };
    const remedy = resolvedConfig.approvedModel ? "Restore the exact signed-approved model." : "Review and approve the exact installed model again.";
    if ((selected && selected.endpoint !== endpoint) || (expectedDigest && exact && exact.digest !== expectedDigest)) {
      return { ...discovered, state: "identity-mismatch", error: `Ollama endpoint or digest changed. ${remedy}` };
    }
    const listed = catalog.names.includes(resolvedConfig.model);
    const defaultListed = !resolvedConfig.model.includes(":") && catalog.names.includes(`${resolvedConfig.model}:latest`);
    if (!listed && (expectedDigest || !defaultListed)) {
      return { ...discovered, state: "missing-model", error: `Model ${resolvedConfig.model} is missing. Choose another installed model or install a local model in Ollama and refresh.` };
    }
    if (!expectedDigest && catalog.candidates.length) {
      return { ...discovered, state: "selection-required", error: "Choose an installed model and approve its exact SHA-256 before using local inference." };
    }
    if (!exact || !expectedDigest) return { ...discovered, state: "identity-unverified", error: `No unique SHA-256 was reported. ${remedy}` };
    try {
      await checkLocalManifest({ provider: "ollama", endpoint, model: exact }, request);
    } catch (error) {
      return { ...discovered, state: "identity-unverified", error: error instanceof Error ? error.message : "Local manifest unavailable." };
    }
    return { ...discovered, state: "ready", modelAvailable: true };
  } catch (error) {
    return {
      ...base, state: "runtime-unavailable", reachable: false,
      error: error instanceof Error && error.name === "AbortError"
        ? "Ollama did not respond before the timeout. Start or restart Ollama, then refresh."
        : "Ollama is not reachable on this machine or its catalog is invalid. Start or restart Ollama, then refresh.",
    };
  }
}

function requireModelScope(status: OllamaStatus): ModelScope {
  if (!status.modelAvailable || !status.modelDigest) throw new Error(status.error ?? "Verify a local model first.");
  return { provider: "ollama", endpoint: status.endpoint, model: { name: status.model, digest: status.modelDigest } };
}

function sameModel(a: ModelScope | undefined, b: ModelScope) {
  return a?.endpoint === b.endpoint && a.model.name === b.model.name && a.model.digest === b.model.digest;
}

async function selectLocalModel(name: unknown, expectedDigest: unknown) {
  const config = await readConfig();
  if (config.approvedModel) throw new Error("A signed model approval is configured. This picker cannot override it.");
  const endpoint = config.ollamaBaseUrl;
  if (!isAllowedOllamaUrl(endpoint)) throw new Error("Configure a loopback HTTP Ollama origin first.");
  const readCandidate = async () => {
    const catalog = await listLocalModels(endpoint, fetchJson);
    const model = catalog.candidates.find(row => row.name === name && row.digest === expectedDigest);
    if (!model) throw new Error("Model missing or digest changed. Refresh and review the exact installed model.");
    const scope = { provider: "ollama" as const, endpoint, model };
    await checkLocalManifest(scope, fetchJson);
    return scope;
  };
  const scope = await readCandidate();
  return skills.runtime.selectLocalModel(scope, async () => {
    await readCandidate();
    const current = await readConfig();
    if (current.approvedModel || endpoint !== current.ollamaBaseUrl) throw new Error("Model configuration changed during approval. Refresh and try again.");
  });
}

function regulationPackPath(): string {
  // The copy step places this alongside compiled main code in both dev and asar builds.
  return path.join(__dirname, "regulations", "regulation-pack.json");
}

function canonicalSourceForHash(source: RegulationSource): Omit<RegulationSource, "sourceHash"> {
  const { sourceHash: _hash, ...unsigned } = source;
  return unsigned;
}

function validateRegulationPack(pack: RegulationPack): RegulationPack {
  if (!pack.packVersion || !pack.packHash || !Array.isArray(pack.sources) || pack.sources.length === 0) {
    throw new Error("The bundled regulation pack is incomplete.");
  }
  for (const source of pack.sources) {
    if (!source.sourceId || !source.sourceHash || digest(JSON.stringify(canonicalSourceForHash(source))) !== source.sourceHash) {
      throw new Error(`The bundled regulation source '${source.sourceId || "unknown"}' failed integrity verification.`);
    }
  }
  const { packHash: _hash, ...unsigned } = pack;
  if (digest(JSON.stringify(unsigned)) !== pack.packHash) {
    throw new Error("The bundled regulation pack failed integrity verification.");
  }
  return pack;
}

let regulationPackCache: RegulationPack | undefined;
async function loadRegulationPack(): Promise<RegulationPack> {
  if (regulationPackCache) return regulationPackCache;
  try {
    regulationPackCache = validateRegulationPack(
      JSON.parse(await fsp.readFile(regulationPackPath(), "utf8")) as RegulationPack,
    );
    return regulationPackCache;
  } catch (error) {
    const reason = error instanceof Error ? error.message : "could not be read";
    throw new Error(`Local regulation grounding is unavailable: ${reason}`);
  }
}

function retrieveRegulations(instruction: string, pack: RegulationPack, limit = 4): RetrievedSource[] {
  return retrieveSubjectSources(instruction, pack, limit)
    .map((source) => ({
      sourceId: source.sourceId,
      sourceTitle: source.sourceTitle,
      citation: source.citation,
      sourceHash: source.sourceHash,
      sourceUrl: source.sourceUrl,
      contentExcerpt: source.contentExcerpt,
    }));
}

async function runLocalChat(instruction: string, config: Config, signal?: AbortSignal, json = false, approvedScope?: ModelScope): Promise<{ response: string; pack: RegulationPack; sources: RetrievedSource[] }> {
  const cleanInstruction = instruction.trim();
  if (!cleanInstruction) throw new Error("Enter an instruction before sending.");
  const pack = await loadRegulationPack();
  const sources = retrieveRegulations(cleanInstruction, pack);
  const check = async () => {
    signal?.throwIfAborted();
    const current = await readModelConfig();
    const scope = requireModelScope(await getOllamaStatus(current, signal));
    if (current.model !== config.model || current.ollamaBaseUrl !== config.ollamaBaseUrl ||
      current.approvedModel?.approvalId !== config.approvedModel?.approvalId ||
      (config.selectedModel && !sameModel(config.selectedModel, scope)) ||
      (config.approvedModel && normalizeDigest(config.approvedModel.ollamaDigest) !== scope.model.digest)) {
      throw new Error("Selected model identity changed; refresh and verify the selection before sending again.");
    }
    signal?.throwIfAborted();
    return scope;
  };
  const scope = await check();
  if (approvedScope && !sameModel(approvedScope, scope)) throw new Error("The authorized model identity changed; inference was not sent.");

  const { response, data } = await fetchJson(
    `${scope.endpoint}/api/chat`,
    {
      method: "POST",
      // Never follow a loopback redirect to a non-local destination.
      redirect: "error",
      ...(signal ? { signal } : {}),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: scope.model.name,
        messages: buildSubjectMessages(cleanInstruction, pack, pack.sources.filter(s => sources.some(r => r.sourceId === s.sourceId))),
        options: { temperature: 0.2 },
        stream: false,
        ...(json ? { format: "json" } : {}),
      }),
    },
    CHAT_TIMEOUT_MS,
  );
  if (!response.ok) {
    const detail = typeof (data as { error?: unknown }).error === "string"
      ? (data as { error: string }).error
      : `HTTP ${response.status}`;
    throw new Error(`Ollama chat failed: ${detail}`);
  }
  const content = (data as { message?: { content?: unknown } }).message?.content;
  if (typeof content !== "string" || !content.trim()) {
    throw new Error("Ollama returned an empty response.");
  }
  if ((data as { model?: unknown }).model !== scope.model.name || !sameModel(await check(), scope)) {
    throw new Error("Ollama reported a different model identity during chat; response discarded.");
  }
  if (!json && isCmmcAssessmentContext(cleanInstruction, sources.map(source => source.sourceId))
    && cmmcAnswerWarnings(content).length) {
    return {
      response: [
        "Jacob withheld the model’s answer because it triggered a CMMC answer-safety check.",
        "Ask for the published requirement, assessment objectives, or examples of evidence to gather. Jacob cannot claim assessor credentials or issue findings.",
        ...(sources.length ? ["Review the retrieved references directly:", ...sources.map(s => `- ${s.citation} [${s.sourceId}]`)]
          : ["No matching reference was retrieved. Provide a CMMC requirement ID or a specific publication and clause."]),
      ].join("\n"),
      pack,
      sources,
    };
  }
  return { response: content, pack, sources };
}

async function getSealKey(): Promise<Buffer> {
  await ensureLocalHome();
  const p = paths().sealKey;
  try {
    const key = await fsp.readFile(p);
    if (key.length >= 32) return key;
    throw new Error("Existing legacy seal key is invalid; preserve it and recover custody before proceeding.");
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  const key = crypto.randomBytes(32);
  await fsp.writeFile(p, key, { mode: 0o600 });
  try {
    await fsp.chmod(p, 0o600);
  } catch {
    // Windows development hosts may not support POSIX modes.
  }
  return key;
}

function digest(content: string | Buffer): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

function hmac(key: Buffer, parts: unknown[]): string {
  return crypto.createHmac("sha256", key).update(JSON.stringify(parts)).digest("hex");
}

function isReceipt(value: unknown): value is Receipt {
  const record = value as Partial<Receipt> | null;
  const hash = (value: unknown) => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
  return !!record && ["LSOA-LOCAL-RECEIPT-v1", "LSOA-LOCAL-RECEIPT-v2", "LSOA-LOCAL-RECEIPT-v3",
    "LSOA-LOCAL-RECEIPT-v4", "LSOA-LOCAL-RECEIPT-v5"].includes(record.version ?? "") &&
    Number.isSafeInteger(record.seq) && record.seq! > 0 &&
    ["actionId", "sessionId", "timestamp", "instruction", "response", "modelName"].every(key =>
      typeof (record as Record<string, unknown>)[key] === "string") &&
    Number.isFinite(Date.parse(record.timestamp!)) && record.actionType === "chat" && record.modelProvider === "ollama" &&
    [record.preSealHash, record.chainHash, record.resultHash, record.keyFingerprint].every(hash) &&
    (record.priorHash === null || hash(record.priorHash));
}

async function readReceipts(): Promise<Receipt[]> {
  await ensureLocalHome();
  const view = await readReceiptStore<Receipt>(paths().receipts, isReceipt);
  if (view.issue) throw new Error(view.issue);
  return view.records;
}

async function appendReceipt(receipt: Receipt): Promise<void> {
  receiptWriteQueue = receiptWriteQueue.catch(() => {}).then(async () => {
    await ensureLocalHome();
    const latest = await readReceipts();
    await atomicPrivateWrite(paths().receipts, [...latest, receipt].map(record => JSON.stringify(record)).join("\n") + "\n");
  });
  await receiptWriteQueue;
}

async function createReceipt(
  projection: ChatReceiptProjection,
  governed: { actionId: string; chainHash: string; timestamp: string },
): Promise<Receipt> {
  return receiptChainQueue.run(async () => {
  const key = await getSealKey();
  const existing = await readReceipts();
  const alreadyStored = existing.find(record => record.actionId === governed.actionId);
  if (alreadyStored) {
    if (alreadyStored.governanceActionHash !== governed.chainHash ||
      alreadyStored.instructionHash !== projection.instructionHash || alreadyStored.resultHash !== projection.resultHash) {
      throw new Error("Stored receipt conflicts with the authenticated completion.");
    }
    return alreadyStored;
  }
  const config = await readConfig();
  const prior = existing.at(-1);
  const timestamp = governed.timestamp;
  const actionId = governed.actionId;
  const seq = (prior?.seq ?? 0) + 1;
  const { retrievedSources, approvedModel, resultHash } = projection;
  const safeInstruction = `Consent-bound input; sha256:${projection.instructionHash}`;
  const safeResponse = `Recorded AI output; sha256:${resultHash}. Use governed replay verification for retained bytes.`;
  const v5Fields = { actionId, sessionId: projection.sessionId, actionType: "chat", instruction: safeInstruction,
    response: safeResponse, timestamp, instructionHash: projection.instructionHash, governanceActionHash: governed.chainHash,
    regulationPackVersion: projection.regulationPackVersion, regulationPackHash: projection.regulationPackHash, retrievedSources, approvedModel };
  const preSealHash = hmac(key, v5PreSealFields(v5Fields));
  const chainHash = v4ChainHash(key, preSealHash, resultHash, projection.modelName, prior?.chainHash ?? GENESIS);
  const receipt: Receipt = {
    version: "LSOA-LOCAL-RECEIPT-v5",
    actionId,
    sessionId: projection.sessionId,
    seq,
    actionType: "chat",
    timestamp,
    instruction: safeInstruction,
    modelProvider: "ollama",
    modelName: projection.modelName,
    response: safeResponse,
    resultHash,
    priorHash: prior?.chainHash ?? null,
    preSealHash,
    chainHash,
    keyFingerprint: digest(key),
    relayStatus: config.hubEnabled ? "queued" : "not-queued",
    regulationPackVersion: projection.regulationPackVersion,
    regulationPackHash: projection.regulationPackHash,
    retrievedSources,
    approvedModel,
    instructionHash: projection.instructionHash, governanceActionHash: governed.chainHash,
  };
  if (config.hubEnabled) receipt.relayEnvelope = makeReceiptRelayEnvelope(receipt);
  await appendReceipt(receipt);
  return receipt;
  });
}

async function verifyReceipts(): Promise<ReceiptVerification> {
  return receiptChainQueue.run(async () => {
  const view = await readReceiptStore<Receipt>(paths().receipts, isReceipt);
  const records = view.records;
  if (view.issue) return { valid: false, totalRecords: records.length,
    broken: [{ seq: records.length + 1, actionId: "", reason: view.issue }] };
  const key = await getSealKey();
  const fingerprint = digest(key);
  const broken: ReceiptVerification["broken"] = [];
  let priorHash: string | null = null;
  let expectedSeq = 1;
  for (const record of records) {
    const legacyFields = [
      record.actionId,
      record.sessionId,
      record.actionType,
      record.instruction,
      record.timestamp,
    ];
    const expectedPre = record.version === "LSOA-LOCAL-RECEIPT-v5" ? hmac(key, v5PreSealFields(record))
      : record.version === "LSOA-LOCAL-RECEIPT-v4" || record.version === "LSOA-LOCAL-RECEIPT-v3"
      ? hmac(key, [
        ...legacyFields,
        record.regulationPackVersion,
        record.regulationPackHash,
        (record.retrievedSources ?? []).map((source) => [source.sourceId, source.sourceHash]),
        record.approvedModel ?? null,
      ])
      : record.version === "LSOA-LOCAL-RECEIPT-v2"
      ? hmac(key, [
        ...legacyFields,
        record.regulationPackVersion,
        record.regulationPackHash,
        (record.retrievedSources ?? []).map((source) => [source.sourceId, source.sourceHash]),
      ])
      : hmac(key, legacyFields);
    const expectedChain = record.version === "LSOA-LOCAL-RECEIPT-v4" || record.version === "LSOA-LOCAL-RECEIPT-v5"
      ? v4ChainHash(key, expectedPre, record.resultHash, record.modelName, priorHash ?? GENESIS)
      : hmac(key, [expectedPre, priorHash ?? GENESIS]);
    const governedBinding = record.version !== "LSOA-LOCAL-RECEIPT-v5" || (
      typeof record.instructionHash === "string" && typeof record.governanceActionHash === "string" &&
      await skills.runtime.verifyActionBinding(record.actionId, record.governanceActionHash, record.instructionHash, record.resultHash));
    const reason = !governedBinding ? "governed action binding mismatch"
      : record.keyFingerprint !== fingerprint
      ? "seal key fingerprint mismatch"
      : record.seq !== expectedSeq
        ? "sequence gap"
        : record.priorHash !== priorHash
          ? "prior hash mismatch"
          : record.preSealHash !== expectedPre
            ? "pre-seal hash mismatch"
            : record.chainHash !== expectedChain
              ? "chain hash mismatch"
              : record.version !== "LSOA-LOCAL-RECEIPT-v5" && record.resultHash !== digest(record.response)
                ? "result hash mismatch"
                : null;
    if (reason) broken.push({ seq: record.seq, actionId: record.actionId, reason });
    priorHash = record.chainHash;
    expectedSeq += 1;
  }
  return { valid: broken.length === 0, totalRecords: records.length, broken };
  });
}

const recoveryQueue = new SerialReceiptQueue();
async function reconcileChatReceipts(): Promise<void> {
  return recoveryQueue.run(async () => {
    try {
      const verification = await verifyReceipts();
      if (!verification.valid) throw new Error(verification.broken[0]?.reason || "Receipt chain needs review.");
      const completed = await skills.runtime.completedChatReceipts();
      const result = await recoverCompletedChatReceipts(completed,
        new Set((await readReceipts()).map(record => record.actionId)),
        async chat => { await createReceipt(chat.projection, chat); });
      receiptRecovery = { status: result.missing.length ? "needs-review" : "ready",
        detail: result.missing.length
          ? "Historical completed actions lack receipt recovery metadata. Original evidence is preserved; chat and relay are paused for operator review."
          : result.recovered || receiptRecovery.recovered
            ? "Receipts recovered from verified completions without rerunning inference." : "",
        recovered: receiptRecovery.recovered + result.recovered, missing: result.missing };
    } catch (error) {
      receiptRecovery = { ...receiptRecovery, status: "needs-review",
        detail: error instanceof Error ? error.message : "Local receipt recovery requires operator review." };
    }
  });
}

async function persistReceipts(records: Receipt[]): Promise<void> {
  receiptWriteQueue = receiptWriteQueue.catch(() => {}).then(async () => {
    await ensureLocalHome();
    const file = paths().receipts;
    // Merge relay metadata into the latest durable file instead of replacing
    // it with a stale snapshot that could omit receipts appended concurrently.
    const latest = await readReceipts();
    const updates = new Map(records.map((record) => [record.actionId, record]));
    const merged = latest.map((record) => {
      const update = updates.get(record.actionId);
      if (!update) return record;
      return {
        ...record,
        relayStatus: update.relayStatus,
        relayEnvelope: record.relayEnvelope ?? update.relayEnvelope,
        relayError: update.relayError,
      };
    });
    await atomicPrivateWrite(file, merged.map((record) => JSON.stringify(record)).join("\n") + (merged.length ? "\n" : ""));
  });
  await receiptWriteQueue;
}

let receiptRelayRunning = false;
async function retryQueuedReceipts(): Promise<void> {
  if (receiptRelayRunning || getTrainingStatus().phase === "running") return;
  receiptRelayRunning = true;
  const authority = hubAuthority.capture();
  try {
    const config = await readConfig();
    const state = await readState();
    const hubUrl = normalizeHubApiUrl(config.hubUrl);
    const relayCredential = credentialForHub(state, hubUrl);
    if (!config.hubEnabled || !hubFresh(state) || state.hubUrl !== hubUrl || !relayCredential) return;
    authority.assertCurrent();
    await reconcileChatReceipts();
    if (receiptRecovery.status !== "ready") return;
    const verification = await verifyReceipts();
    if (!verification.valid) throw new Error("Local receipt chain verification failed; relay stopped.");
    const records = await readReceipts();
    if (queueLocalReceipts(records)) await persistReceipts(records);
    await relayQueuedReceipts(records, async (envelope) => (await skills.runtime.run("receipt.relay",
      { hubUrlHash: digest(state.hubUrl!), envelope }, async ({ signal }) => {
      authority.assertCurrent();
      const current = await readConfig();
      if (!current.hubEnabled || normalizeHubApiUrl(current.hubUrl) !== hubUrl) {
        throw new Error("Hub connection settings changed; relay stopped.");
      }
      authority.assertCurrent();
      const { response, data } = await fetchJson(
        `${state.hubUrl}/lsoa/receipt-intake`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-lsoa-session-id": envelope.sessionId,
            Authorization: `Bearer ${relayCredential}`,
          },
          body: JSON.stringify(envelope),
          signal: AbortSignal.any([signal, authority.signal]),
          redirect: "error",
        },
        REQUEST_TIMEOUT_MS,
      );
      if (!response.ok) throw new Error(`Hub receipt intake denied (${response.status})`);
      const ack = data as { accepted?: unknown; actionId?: unknown; sessionId?: unknown; chainHash?: unknown };
      return {
        accepted: ack.accepted === true,
        actionId: typeof ack.actionId === "string" ? ack.actionId : "",
        sessionId: typeof ack.sessionId === "string" ? ack.sessionId : "",
        chainHash: typeof ack.chainHash === "string" ? ack.chainHash : "",
      };
    }, { configuredMetadata: true, forbidRetention: true })).value, persistReceipts, authority);
  } finally {
    receiptRelayRunning = false;
  }
}

async function localChat(instruction: string, original?: { sourceActionId: string; modelScope?: ModelScope; approvedModel: string | null }) {
  if (getTrainingStatus().phase === "running") throw new Error("Local chat is paused while the model-training job runs.");
  const config = await readModelConfig();
  const modelScope = requireModelScope(await getOllamaStatus(config));
  if (original && (!sameModel(original.modelScope, modelScope) || original.approvedModel !== (config.approvedModel?.approvalId ?? null))) {
    throw new Error("The original model fingerprint is missing or changed; recorded verification does not authorize new inference.");
  }
  const state = await readState();
  await reconcileChatReceipts();
  if (receiptRecovery.status !== "ready") throw new Error(receiptRecovery.detail);
  if (!(await verifyReceipts()).valid) throw new Error("Legacy receipt chain is invalid; recover evidence before new inference.");
  const approved = config.approvedModel;
  const chatReceipt = { sessionId: state.sessionId, modelName: config.model,
    ...(approved ? { approvedModel: {
      approvalId: approved.approvalId, preparationId: approved.preparationId, ollamaDigest: approved.ollamaDigest,
      adapterOutputSha256: approved.adapterOutputSha256, evaluationMetadataSha256: approved.evaluationMetadataSha256,
      postTrainingEvaluationSha256: approved.postTrainingEvaluationSha256,
    } } : {}) };
  const action = await skills.runtime.run("local.chat", { instruction: instruction.trim(), model: config.model,
    modelScope, approvedModel: config.approvedModel?.approvalId ?? null, ...(original ? { replayOf: original.sourceActionId } : {}) },
    async ({ signal }) => runLocalChat(instruction, config, signal, false, modelScope), { chatReceipt });
  const chat = action.value;
  const projection = action.event.meta?.receiptProjection as ChatReceiptProjection;
  const receipt = await createReceipt(projection, action.event);
  if (config.hubEnabled && getTrainingStatus().phase !== "running") void retryQueuedReceipts().catch(() => {});
  return {
    response: chat.response,
    modelScope,
    governorActionId: action.event.actionId,
    receipt,
    relayStatus: receipt.relayStatus ?? "not-queued",
    relayError: receipt.relayError,
    regulationPack: { version: chat.pack.packVersion, hash: chat.pack.packHash, status: chat.pack.status },
    retrievedSources: chat.sources,
  };
}

async function publicConfig() {
  const config = await readModelConfig();
  const state = await readState();
  const p = paths();
  const pack = await loadRegulationPack();
  return {
    configPath: p.config,
    evidencePath: p.evidence,
    ollamaBaseUrl: config.ollamaBaseUrl,
    model: config.model,
    modelDisplayName: modelDisplayName(config.model),
    approvedModel: config.approvedModel
      ? { approvalId: config.approvedModel.approvalId, preparationId: config.approvedModel.preparationId }
      : null,
    hubUrl: config.hubUrl,
    hubEnabled: config.hubEnabled,
    hubConnected: config.hubEnabled && hubFresh(state),
    sessionIdHint: `${state.sessionId.slice(0, 8)}…`,
    platform: process.platform === "darwin" && process.arch === "arm64" ? "macOS Apple Silicon" : process.platform,
    regulationPackVersion: pack.packVersion,
    regulationPackHash: pack.packHash,
  };
}

async function publicStatus() {
  const config = await readModelConfig();
  const state = await readState();
  const ollama = await getOllamaStatus(config);
  await reconcileChatReceipts();
  const evidence = (await readReceiptStore<Receipt>(paths().receipts, isReceipt)).records;
  const verification = await verifyReceipts();
  const pack = await loadRegulationPack();
  return {
    ollama: { ...ollama, modelFingerprintSentence: modelFingerprintSentence(ollama.modelDigest) },
    evidenceCount: evidence.length,
    evidenceValid: verification.valid,
    receiptRecovery,
    hubConnected: config.hubEnabled && hubFresh(state),
    hubUrl: state.hubUrl,
    hubLastError: state.hubLastError,
    hubLastConfirmedAt: state.hubLastConfirmedAt,
    localOnly: !config.hubEnabled || !hubFresh(state),
    regulationPack: { version: pack.packVersion, hash: pack.packHash, sourceCount: pack.sources.length },
  };
}

async function connectHub() {
  const authority = hubAuthority.capture();
  return hubConnectionQueue.run(() => connectHubOnce(authority));
}

async function connectHubOnce(authority: ReturnType<HubAuthority["capture"]>) {
  authority.assertCurrent();
  if (getTrainingStatus().phase === "running") throw new Error("Hub session refresh is paused during model training.");
  const config = await readModelConfig();
  if (!config.hubEnabled) throw new Error("Enable Hub connection explicitly before registering");
  const hubUrl = normalizeHubApiUrl(config.hubUrl);
  if (!hubUrl || !isAllowedHubUrl(hubUrl)) {
    throw new Error("Enter an HTTPS Guardian Hub URL before connecting.");
  }
  const state = await readState();
  const status = await getOllamaStatus(config, authority.signal);
  authority.assertCurrent();
  const { response, data } = await fetchJson(`${hubUrl}/lsoa/session`, {
    method: "POST",
    signal: authority.signal,
    redirect: "error",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: state.sessionId,
      agentVersion: APP_VERSION,
      modelProvider: "ollama",
      modelName: config.model,
      modelEndpoint: config.ollamaBaseUrl,
      cloudFallbackEnabled: false,
      os: process.platform,
    }),
  });
  if (!response.ok) {
    throw new Error(hubRegistrationError(response.status, data, hubUrl));
  }
  const sessionReply = data as {
    ok?: unknown;
    session?: { session_id?: unknown };
    relayCredential?: unknown;
  };
  if (sessionReply.ok !== true || sessionReply.session?.session_id !== state.sessionId) {
    throw new Error("Guardian Hub did not confirm this agent's session");
  }
  let relayCredential = credentialForHub(state, hubUrl);
  if (sessionReply.relayCredential !== undefined) {
    if (typeof sessionReply.relayCredential !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(sessionReply.relayCredential)) {
      throw new Error("Guardian Hub returned an invalid receipt relay credential");
    }
    if (relayCredential && relayCredential !== sessionReply.relayCredential) {
      throw new Error("Guardian Hub receipt credential does not match the locally stored credential");
    }
    relayCredential = sessionReply.relayCredential;
  }
  if (!relayCredential) {
    throw new Error("No stored receipt relay credential is available; Hub receipt relay is fail-closed");
  }
  if (sessionReply.relayCredential !== undefined) {
    // Save a first-issued token immediately so a settings change racing the
    // connection cannot consume the one-time response without persisting it.
    await updateState(latest => retainHubCredential(latest, hubUrl, relayCredential!));
  }
  const current = await readConfig();
  if (!current.hubEnabled || normalizeHubApiUrl(current.hubUrl) !== hubUrl) {
    throw new Error("Hub connection settings changed while registration was pending");
  }
  authority.assertCurrent();
  await updateState(latest => {
    authority.assertCurrent();
    return {
    ...latest,
    hubConnected: true,
    hubUrl,
    hubLastError: undefined,
    hubLastConfirmedAt: new Date().toISOString(),
    relayCredential,
    relayCredentialHubUrl: hubUrl,
    hubCredentials: { ...credentialsByHub(latest), [hubUrl]: relayCredential! },
  }; });
  authority.assertCurrent();
  void retryQueuedReceipts().catch(() => {});
  return {
    ok: true,
    hubUrl,
    modelAvailable: status.modelAvailable,
    sessionIdHint: `${state.sessionId.slice(0, 8)}…`,
  };
}

function hubFresh(state: AgentState): boolean {
  const confirmedAt = state.hubLastConfirmedAt ? Date.parse(state.hubLastConfirmedAt) : NaN;
  return state.hubConnected && Number.isFinite(confirmedAt)
    && Date.now() - confirmedAt >= 0 && Date.now() - confirmedAt < 90_000;
}

async function disconnectHub() {
  hubConfigGeneration.advance();
  hubAuthority.revoke();
  spiderClawWindow?.close();
  await writeConfigValue("GP_HUB_ENABLED", "false");
  await updateState(state => ({ ...state, hubCredentials: credentialsByHub(state),
    hubConnected: false, hubUrl: "", hubLastError: undefined, hubLastConfirmedAt: undefined }));
  overwatch.clearBaseline("Guardian Hub disconnected; local watch continues only if explicitly enabled and uses a fresh baseline.");
  return { ok: true, hubConnected: false };
}

let hubRefreshRunning = false;
async function refreshHubConnection(): Promise<void> {
  if (hubRefreshRunning || getTrainingStatus().phase === "running") return;
  hubRefreshRunning = true;
  const generation = hubConfigGeneration.snapshot();
  try {
    const config = await readConfig();
    if (!config.hubEnabled) return;
    await skills.runtime.run("agent.heartbeat", { hubUrlHash: digest(config.hubUrl ?? "") },
      async () => { const state = await connectHub(); return state; },
      { configuredMetadata: true, forbidRetention: true });
  } catch (error) {
    if (!hubConfigGeneration.isCurrent(generation)) return;
    await updateState(state => hubConfigGeneration.isCurrent(generation) ? ({
      ...state,
      hubConnected: false,
      hubLastConfirmedAt: undefined,
      hubLastError: error instanceof Error ? error.message : "Hub registration failed",
    }) : state);
  } finally {
    hubRefreshRunning = false;
  }
}

async function pairSpiderClawReader(disconnect: boolean) {
  const config = await readConfig();
  if (!config.hubEnabled) return { kind: "hub-not-connected" } as const;
  let url: URL;
  try { url = new URL(normalizeHubApiUrl(config.hubUrl)); } catch { return { kind: "hub-not-connected" } as const; }
  if (url.protocol !== "http:" || !["127.0.0.1", "[::1]"].includes(url.hostname) || url.pathname !== "/api") {
    return { kind: "hub-not-local" } as const;
  }
  url.pathname = "/api/spiderclaw/overwatch/observer/pair";
  const headers: Record<string, string> = { "X-SpiderClaw-Pairing": "jacob" };
  if (disconnect) {
    if (!config.spiderClawObservationReadToken) return { kind: "disconnected" } as const;
    headers.Authorization = `Bearer ${config.spiderClawObservationReadToken}`;
  }
  try {
    const response = await fetch(url, { method: disconnect ? "DELETE" : "POST", headers, redirect: "error", signal: AbortSignal.timeout(5000) });
    if (disconnect) {
      if (response.status === 204 || response.status === 401) {
        await writeConfigValue("SPIDERCLAW_OBSERVATION_READ_TOKEN", "");
        return { kind: "disconnected" } as const;
      }
      return { kind: "unavailable" } as const;
    }
    if (response.status === 409) return { kind: "already-paired" } as const;
    if (response.status === 503 || response.status === 404) return { kind: "hub-not-ready" } as const;
    if (response.status !== 201) return { kind: "unavailable" } as const;
    const body = await response.json() as { credential?: unknown; credentialType?: unknown };
    if (typeof body.credential !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.credential)
      || body.credentialType !== "observation-reader") return { kind: "unavailable" } as const;
    await writeConfigValue("SPIDERCLAW_OBSERVATION_READ_TOKEN", body.credential);
    return { kind: "connected" } as const;
  } catch {
    return { kind: "unavailable" } as const;
  }
}

const PI_SIGNIN_PARTITION = "persist:jacob-hub-signin";
let piSignInWindow: BrowserWindow | null = null;

function piSession() { return session.fromPartition(PI_SIGNIN_PARTITION); }

async function openPiSignIn() {
  const endpoint = await piHubEndpoint("telemetry/nodes");
  if (!endpoint) return { kind: "hub-not-connected" } as const;
  if (endpoint.url.protocol !== "https:") return { kind: "not-needed" } as const;
  if (piSignInWindow && !piSignInWindow.isDestroyed()) {
    piSignInWindow.focus();
    return { kind: "opened", host: endpoint.host } as const;
  }
  const window = new BrowserWindow({
    parent: mainWindow ?? undefined, title: `Sign in · ${endpoint.host}`, backgroundColor: "#0b0d10",
    width: 520, height: 720, show: false,
    webPreferences: { partition: PI_SIGNIN_PARTITION, contextIsolation: true, nodeIntegration: false,
      sandbox: true, webviewTag: false, allowRunningInsecureContent: false },
  });
  piSignInWindow = window;
  const httpsOnly = (url: string) => { try { return new URL(url).protocol === "https:"; } catch { return false; } };
  window.webContents.setWindowOpenHandler(({ url }) => ({ action: httpsOnly(url) ? "allow" : "deny" }));
  window.webContents.on("will-navigate", (event, url) => { if (!httpsOnly(url)) event.preventDefault(); });
  window.on("closed", () => { piSignInWindow = null; });
  try {
    await window.loadURL(`https://${endpoint.host}/`);
    if (!window.isDestroyed()) window.show();
  } catch {
    if (!window.isDestroyed()) window.destroy();
    return { kind: "unavailable", host: endpoint.host } as const;
  }
  return { kind: "opened", host: endpoint.host } as const;
}

async function signOutPis() {
  piSignInWindow?.close();
  await piSession().clearStorageData();
  return { kind: "signed-out" } as const;
}

async function piHubEndpoint(path: string): Promise<{ url: URL; host: string; local: boolean } | null> {
  const config = await readConfig();
  if (!config.hubEnabled) return null;
  let base: URL;
  try { base = new URL(normalizeHubApiUrl(config.hubUrl)); } catch { return null; }
  if (base.pathname !== "/api") return null;
  const url = new URL(base);
  url.pathname = `/api/${path}`;
  return { url, host: base.host, local: ["127.0.0.1", "[::1]", "localhost"].includes(base.hostname) };
}

async function readPiRoster() {
  const endpoint = await piHubEndpoint("telemetry/nodes");
  if (!endpoint) return { kind: "hub-not-connected" } as const;
  try {
    const response = await piSession().fetch(endpoint.url.toString(), { redirect: "error", signal: AbortSignal.timeout(6000) });
    if (response.status === 401 || response.status === 403) {
      return { kind: "sign-in-needed", host: endpoint.host, local: endpoint.local } as const;
    }
    if (!response.ok) return { kind: "unavailable", host: endpoint.host, local: endpoint.local } as const;
    const body = await response.json() as { nodes?: unknown };
    if (!Array.isArray(body.nodes)) return { kind: "unavailable", host: endpoint.host, local: endpoint.local } as const;
    const now = Date.now();
    const pis = body.nodes.flatMap((row: unknown) => {
      const node = row as Record<string, unknown>;
      if (typeof node?.node_id !== "string" || node.role === "hub") return [];
      const lastSeen = typeof node.last_seen === "string" && Number.isFinite(Date.parse(node.last_seen))
        ? Date.parse(node.last_seen) : null;
      const status = lastSeen === null ? "waiting"
        : node.status === "online" && now - lastSeen <= 150_000 ? "reporting" : "offline";
      const label = typeof node.label === "string" && node.label.trim() ? node.label.trim().slice(0, 80) : node.node_id;
      return [{ nodeId: node.node_id.slice(0, 128), label, status, lastSeenAt: lastSeen }];
    });
    return { kind: "ok", host: endpoint.host, local: endpoint.local, pis } as const;
  } catch {
    return { kind: "unavailable", host: endpoint.host, local: endpoint.local } as const;
  }
}

async function createPiSetupCode() {
  const endpoint = await piHubEndpoint("telemetry/pi2/bootstrap-tokens");
  if (!endpoint) return { kind: "hub-not-connected" } as const;
  const nodeId = `pi-${crypto.randomBytes(4).toString("hex")}`;
  try {
    const response = await piSession().fetch(endpoint.url.toString(), {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(8000),
      headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nodeId }),
    });
    if (response.status === 401 || response.status === 403) {
      return { kind: "sign-in-needed", host: endpoint.host, local: endpoint.local } as const;
    }
    if (response.status !== 201) return { kind: "unavailable", host: endpoint.host, local: endpoint.local } as const;
    const body = await response.json() as { enrollmentToken?: unknown; expiresAt?: unknown; nodeId?: unknown };
    if (typeof body.enrollmentToken !== "string" || !/^[A-Za-z0-9._-]{40,400}$/.test(body.enrollmentToken)
      || body.nodeId !== nodeId || typeof body.expiresAt !== "string" || !Number.isFinite(Date.parse(body.expiresAt))) {
      return { kind: "unavailable", host: endpoint.host, local: endpoint.local } as const;
    }
    return { kind: "ready", nodeId, code: body.enrollmentToken, expiresAt: Date.parse(body.expiresAt),
      host: endpoint.host, local: endpoint.local } as const;
  } catch {
    return { kind: "unavailable", host: endpoint.host, local: endpoint.local } as const;
  }
}

async function enrollSpiderClaw(payload: unknown) {
  if (getTrainingStatus().phase === "running") throw new Error("Hub enrollment is paused during model training.");
  const value = payload as { ticket?: unknown; nodeId?: unknown };
  const ticket = typeof value?.ticket === "string" ? value.ticket.trim() : "";
  const nodeId = typeof value?.nodeId === "string" ? value.nodeId.trim() : "";
  if (!/^[A-Za-z0-9_-]{32,256}$/.test(ticket)) {
    throw new Error("A valid single-use SpiderClaw pairing ticket is required.");
  }
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{2,127}$/.test(nodeId)) {
    throw new Error("A valid SpiderClaw node ID is required.");
  }

  const config = await readConfig();
  const hubUrl = normalizeHubApiUrl(config.hubUrl);
  if (!hubUrl || !isAllowedHubUrl(hubUrl)) {
    throw new Error("Enter an HTTPS Guardian Hub URL before enrolling SpiderClaw.");
  }
  if (!config.hubEnabled) {
    throw new Error("Enable the Guardian Hub connection before enrolling SpiderClaw.");
  }

  // The ticket exists only in this invocation: it is never written to state,
  // configuration, receipts, or an error. The Hub consumes it atomically.
  const { response, data } = await fetchJson(
    `${hubUrl}/lsoa/spiderclaw/pairing/enroll`,
    {
      method: "POST",
      redirect: "error",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${ticket}`,
      },
      body: JSON.stringify({ nodeId }),
    },
  );
  if (!response.ok) {
    const detail = typeof (data as { error?: unknown }).error === "string"
      ? (data as { error: string }).error
      : `HTTP ${response.status}`;
    throw new Error(`SpiderClaw enrollment failed: ${detail}`);
  }
  const enrolled = data as {
    nodeId?: unknown;
    sessionId?: unknown;
    credential?: unknown;
    credentialType?: unknown;
    readiness?: { status?: unknown; detail?: unknown };
  };
  if (
    enrolled.nodeId !== nodeId
    || typeof enrolled.sessionId !== "string"
    || typeof enrolled.credential !== "string"
    || !/^[A-Za-z0-9_-]{32,256}$/.test(enrolled.credential)
    || enrolled.credentialType !== "node-specific-bearer"
    || enrolled.readiness?.status !== "NOT_READY"
  ) {
    throw new Error("SpiderClaw enrollment returned an invalid response.");
  }

  await writeConfigValue("SPIDERCLAW_NODE_CREDENTIAL", enrolled.credential);
  return {
    ok: true,
    nodeId,
    sessionIdHint: `${enrolled.sessionId.slice(0, 8)}…`,
    credentialStored: true,
    readiness: {
      status: "NOT_READY",
      detail: typeof enrolled.readiness.detail === "string"
        ? enrolled.readiness.detail
        : "Enrollment does not establish live SpiderClaw readiness.",
    },
  };
}

function installIpcHandlers(): void {
  const connectorPage = pathToFileURL(path.join(__dirname, "renderer", "index.html")).href;
  const dashboardPage = pathToFileURL(path.join(__dirname, "renderer", "spiderclaw-dashboard.html")).href;
  // One registration boundary covers governed handlers, bypass/read handlers
  // and the narrowly scoped secondary dashboard alike.
  const ipcMain = {
    handle(channel: string, handler: Parameters<typeof electronIpcMain.handle>[1]) {
      electronIpcMain.handle(channel, (event, ...args) => {
        assertNativeDocument(channel, event, mainWindow?.webContents, connectorPage,
          spiderClawWindow?.webContents, dashboardPage);
        return handler(event, ...args);
      });
    },
  };
  const connectorHandle = (action: string, handler: (...args: unknown[]) => unknown) => {
    ipcMain.handle(`agent:connector:${action}`, (event, ...args: unknown[]) => {
      if (!isConnectorWindow(event.sender, event.senderFrame, mainWindow?.webContents, connectorPage)) {
        throw new Error("Connector controls require the native app's main window.");
      }
      return handler(...args);
    });
  };
  connectorHandle("status", () => connectors.status());
  connectorHandle("configure", (kind, url, tool, args) => connectors.configure(kind, url, tool, args));
  connectorHandle("dry-run", () => connectors.dryRun());
  connectorHandle("send", id => connectors.send(id));
  connectorHandle("discover", () => connectors.discover());
  connectorHandle("read", id => connectors.read(id));
  connectorHandle("disconnect", async kind => {
    if (kind !== "mcp" && kind !== "zapier") throw new Error("Unknown connector.");
    await confirmControl(`Disconnect ${kind === "mcp" ? "MCP" : "Zapier"} on this machine?`);
    return connectors.disconnect(kind);
  });
  const ipc = { handle: (channel: string, handler: Parameters<typeof ipcMain.handle>[1]) =>
    ipcMain.handle(channel, skills.govern(channel, handler)) };
  ipcMain.handle("agent:skills:status", () => skills.runtime.status());
  ipcMain.handle("agent:skills:verify", () => skills.runtime.verify());
  ipcMain.handle("agent:model:select-local", (_event, name: unknown, digest: unknown) => selectLocalModel(name, digest));
  ipcMain.handle("agent:model:verify-selection", (_event, id: unknown) => {
    if (typeof id !== "string") throw new Error("Model selection action ID required.");
    return skills.runtime.verifyLocalModelSelection(id);
  });
  ipcMain.handle("agent:automation:slack-dry-run", async (_event, ...args: unknown[]) => {
    if (args.length !== 0) throw new Error("The Slack dry run uses a fixed template and does not accept a destination or payload.");
    const plan = { service: "Slack", workflow: "Zapier", action: "Send channel message", mode: "dry-run" } as const;
    const { event } = await skills.runtime.run("automation.dry-run", plan,
      async () => ({ validated: true, externalRequestSent: false, workflowCreated: false }), { forbidRetention: true });
    if (event.phase !== "completed") throw new Error("A completed dry-run receipt could not be confirmed.");
    return { actionId: event.actionId, chainHash: event.chainHash, recordedAt: event.timestamp };
  });
  ipcMain.handle("agent:skills:paused", async (_event, paused: unknown) => {
    if (typeof paused !== "boolean") throw new Error("Pause must be boolean.");
    await confirmControl(paused ? "Pause all governed actions and request active jobs to stop?" : "Resume governed action admission?");
    if (paused) { skills.runtime.stopActive(); cancelTraining(); overwatch.stopWatch(); spreadsheet.stopWatch(); }
    const result = await skills.runtime.setPaused(paused);
    return result;
  });
  ipcMain.handle("agent:skills:enabled", async (_event, id: unknown, enabled: unknown) => {
    if (typeof id !== "string" || typeof enabled !== "boolean") throw new Error("Exact skill ID and boolean required.");
    await confirmControl(`${enabled ? "Enable" : "Revoke"} skill ${id}?`);
    const result = await skills.runtime.setSkillEnabled(id, enabled);
    if (!enabled && id === "model.training") cancelTraining();
    if (!enabled && id.startsWith("spreadsheet.")) spreadsheet.stopWatch();
    return result;
  });
  ipcMain.handle("agent:skills:replay", (_event, id: unknown) => {
    if (typeof id !== "string") throw new Error("Action ID required.");
    return skills.runtime.verifyReplay(id);
  });
  ipcMain.handle("agent:skills:repeat-chat", async (_event, id: unknown) => {
    if (typeof id !== "string") throw new Error("Action ID required.");
    const original = await skills.runtime.replayChatRequest(id);
    return localChat(original.instruction, original);
  });
  ipcMain.handle("agent:skills:delete", async (_event, id: unknown) => {
    if (typeof id !== "string") throw new Error("Action ID required.");
    await confirmControl("Delete retained inputs/results and revoke their replay eligibility? Ledger hashes remain; secure physical erasure is not claimed.");
    return skills.runtime.deleteReplay(id);
  });
  ipcMain.handle("agent:skills:training-draft", (_event, ids: unknown) => {
    if (!Array.isArray(ids) || !ids.every(id => typeof id === "string")) throw new Error("Explicit action selection required.");
    return skills.exportDraft(ids);
  });
  const ingress = new NucleusIngress(path.join(paths().root, "nucleus-ingress"));
  ipc.handle("agent:nucleus:status", (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("Ingress status accepts no request data.");
    return ingress.status();
  });
  ipc.handle("agent:nucleus:configure", (_event, payload: unknown) => ingress.configure(payload));
  ipc.handle("agent:nucleus:connect", (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("Local registration accepts no request data.");
    return ingress.connect();
  });
  ipc.handle("agent:nucleus:point-text", (_event, text: unknown) => ingress.pointText(text));
  ipc.handle("agent:nucleus:point-file", async (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("File ingress uses the native picker, not a caller-supplied path.");
    const picked = await dialog.showOpenDialog({
      title: "Approve one local UTF-8 source for Nucleus (no automatic upload)",
      properties: ["openFile"],
    });
    if (picked.canceled || picked.filePaths.length !== 1) return { cancelled: true };
    return ingress.pointFile(picked.filePaths[0]!, async (text, stage) =>
      (await skills.runtime.run("nucleus.stage", { text, sourceKind: "file" }, async () => stage())).value);
  });
  ipc.handle("agent:nucleus:run", (_event, sourceId: unknown) => ingress.run(sourceId));
  ipc.handle("agent:nucleus:view", async (_event, view: unknown) => {
    await shell.openExternal(await ingress.viewUrl(view));
    return { opened: true, receiverAccepted: false };
  });
  ipc.handle("training:select", (_event, kind: unknown) => {
    if (typeof kind !== "string") throw new Error("Training input kind is required");
    return selectTraining(kind as TrainingKind);
  });
  ipc.handle("training:status", () => getTrainingStatus());
  ipc.handle("training:start", () => startTraining(async (preparationId, planTicket) => {
    if (hubRefreshRunning) throw new Error("Hub status refresh is in progress. Retry training in a moment.");
    const config = await readConfig();
    const hubUrl = normalizeHubApiUrl(config.hubUrl);
    if (!config.hubEnabled || !hubUrl || !isAllowedHubUrl(hubUrl)) {
      throw new Error("Connect to your HTTPS Guardian Hub to authenticate this training plan before starting.");
    }
    const response = await fetch(`${hubUrl}/lsoa/model-preparation/verify-ticket`, {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ preparationId, planTicket }),
    });
    const result = response.ok ? await response.json() as { verified?: boolean; preparationId?: string } : null;
    if (!response.ok || result?.verified !== true || result.preparationId !== preparationId) {
      throw new Error("Guardian Hub did not authenticate a READY_TO_EXECUTE offline LoRA plan. No training was started.");
    }
    const latest = await readConfig();
    if (!latest.hubEnabled || normalizeHubApiUrl(latest.hubUrl) !== hubUrl) {
      throw new Error("Guardian Hub settings changed during plan verification.");
    }
  }, async (effect) => {
    const request = getTrainingGovernanceInput();
    await skills.runtime.run("model.training", request, async ({ signal }) => {
      if (getTrainingGovernanceInput().planSha256 !== request.planSha256) throw new Error("Approved training request changed before execution.");
      const stop = () => cancelTraining();
      signal.addEventListener("abort", stop, { once: true });
      try {
        await effect();
        const result = getTrainingStatus();
        if (result.phase !== "completed") throw new Error("Training did not complete.");
        if (!result.receiptPath) throw new Error("Completed training has no target receipt.");
        return { ...result, targetReceiptSha256: digest(await fsp.readFile(result.receiptPath)) };
      } finally { signal.removeEventListener("abort", stop); }
    }, { forbidRetention: true });
  }, { validate: raw => skills.runtime.validateTrainingDraft(raw), workRoot: path.join(paths().root, "training-corpus-work") }));
  ipc.handle("training:cancel", async () => {
    const result = cancelTraining();
    await skills.runtime.stopSkill("model.training");
    return result;
  });
  ipc.handle("app:info", () => ({
    name: "Guardian Posse LSOA",
    version: APP_VERSION,
    platform: process.platform,
    arch: process.arch,
    nativeBinary: true,
  }));
  ipc.handle("agent:status", () => publicStatus());
  ipc.handle("agent:config", () => publicConfig());
  ipc.handle("agent:chat", (_event, instruction: unknown) => {
    if (typeof instruction !== "string") throw new Error("Instruction must be text.");
    return localChat(instruction);
  });
  ipc.handle("agent:spreadsheet:status", () => spreadsheet.status());
  ipc.handle("agent:spreadsheet:clear", () => spreadsheet.clear());
  ipc.handle("agent:spreadsheet:select", async () => {
    const result = await dialog.showOpenDialog({
      title: "Choose a local, read-only company spreadsheet",
      properties: ["openFile"],
      filters: [{ name: "Excel workbook or CSV (no macros)", extensions: ["xlsx", "csv"] }],
    });
    if (result.canceled || !result.filePaths[0]) return spreadsheet.status();
    return spreadsheet.select(result.filePaths[0]);
  });
  ipc.handle("agent:spreadsheet:watch", (_event, enabled: unknown) => spreadsheet.setWatch(enabled));
  ipc.handle("agent:spreadsheet:ask", (_event, input: unknown) => spreadsheet.ask(input));
  ipc.handle("agent:recruiting:list", async (_event, apiBase: unknown) => {
    if (process.platform !== "darwin") throw new Error("Offline recruiting is supported on the Mac Hub.");
    const client = new RecruitingClient(apiBase);
    await client.connect();
    return (await skills.runtime.run("recruiting.read", { apiBase: client.base },
      async () => client.list(), { forbidRetention: true })).value;
  });
  ipc.handle("agent:recruiting:run", async (_event, apiBase: unknown, id: unknown) => {
    if (process.platform !== "darwin") throw new Error("Offline recruiting is supported on the Mac Hub.");
    if (getTrainingStatus().phase === "running") throw new Error("Recruiting is paused during model training.");
    const client = new RecruitingClient(apiBase);
    await client.connect();
    const config = await readModelConfig();
    return runRecruitingTask(client, id, async (prompt, signal) => {
      const output = await runLocalChat(prompt, config, signal, true);
      return { response: output.response, model: config.model };
    }, async (task, effect) => (await skills.runtime.run("recruiting.execute", task,
      async ({ signal }) => effect(signal), { forbidRetention: true })).value);
  });
  ipc.handle("agent:evidence", async () => (await readReceiptStore<Receipt>(paths().receipts, isReceipt)).records);
  ipc.handle("agent:evidence:verify", () => verifyReceipts());
  ipc.handle("agent:evidence:export", async () => {
    await reconcileChatReceipts();
    const config = await publicConfig();
    const records = await readReceipts();
    const verification = await verifyReceipts();
    return {
      exportedAt: new Date().toISOString(),
      exportFormat: "LSOA-LOCAL-EVIDENCE-v1",
      trustBoundary: "Local filesystem; hash-linked and tamper-evident, not a remote WORM store.",
      config: {
        configPath: config.configPath,
        evidencePath: config.evidencePath,
        model: config.model,
        ollamaBaseUrl: config.ollamaBaseUrl,
        hubConnected: config.hubConnected,
        regulationPackVersion: config.regulationPackVersion,
        regulationPackHash: config.regulationPackHash,
      },
      verification,
      receiptRecovery,
      evidence: records,
    };
  });
  ipc.handle("agent:hub:config", async (_event, payload: unknown) => {
    const value = payload as { hubUrl?: unknown; enabled?: unknown };
    const hubUrl = typeof value?.hubUrl === "string" ? value.hubUrl.trim() : "";
    const enabled = value?.enabled === true;
    if (hubUrl && !isAllowedHubUrl(normalizeHubApiUrl(hubUrl))) {
      throw new Error("Hub URL must use HTTPS, or HTTP on localhost for development.");
    }
    hubConfigGeneration.advance();
    hubAuthority.revoke();
    spiderClawWindow?.close();
    await writeConfigValue("GP_HUB_URL", hubUrl ? normalizeHubApiUrl(hubUrl) : "");
    await writeConfigValue("GP_HUB_ENABLED", enabled ? "true" : "false");
    await updateState(state => ({ ...state, hubCredentials: credentialsByHub(state),
      hubConnected: false, hubUrl: "", hubLastConfirmedAt: undefined }));
    overwatch.clearBaseline("Guardian Hub settings changed; local watch will establish a new baseline on a later complete sample.");
    return publicConfig();
  });
  ipc.handle("agent:hub:connect", () => connectHub());
  ipc.handle("agent:hub:disconnect", () => disconnectHub());
  ipc.handle("agent:spiderclaw:pair-reader", (event, ...args: unknown[]) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob\u2019s main window can connect SpiderClaw.");
    }
    return pairSpiderClawReader(false);
  });
  ipc.handle("agent:spiderclaw:unpair-reader", (event, ...args: unknown[]) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob\u2019s main window can disconnect SpiderClaw.");
    }
    return pairSpiderClawReader(true);
  });
  ipc.handle("agent:pis:roster", (event, ...args: unknown[]) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob\u2019s main window can read the Pi list.");
    }
    return readPiRoster();
  });
  ipc.handle("agent:pis:sign-in", (event, ...args: unknown[]) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob\u2019s main window can open Hub sign-in.");
    }
    return openPiSignIn();
  });
  ipc.handle("agent:pis:sign-out", (event, ...args: unknown[]) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob\u2019s main window can sign out of the Hub.");
    }
    return signOutPis();
  });
  ipc.handle("agent:pis:setup-code", (event, ...args: unknown[]) => {
    if (event.sender !== mainWindow?.webContents || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob\u2019s main window can create a Pi setup code.");
    }
    return createPiSetupCode();
  });
  ipc.handle("agent:deps:setup", async () => {
    const packagedScript = path.join(process.resourcesPath, "scripts", "setup-local-dependencies.sh");
    const devScript = path.resolve(__dirname, "..", "scripts", "setup-local-dependencies.sh");
    const scriptPath = fs.existsSync(packagedScript) ? packagedScript : devScript;
    if (!fs.existsSync(scriptPath)) {
      throw new Error("Bundled dependency setup script was not found.");
    }
    const confirmed = await dialog.showMessageBox({
      type: "question",
      title: "Jacob · Install Ollama & default model",
      message: "Open Terminal to check/install Ollama and download the default local model (qwen2.5:7b)?",
      detail: `Script: ${scriptPath}\n\nThis runs locally in Terminal so you can see every step. It checks for Ollama, starts the local loopback service (127.0.0.1:11434), and pulls qwen2.5:7b if no model is installed. No cloud API keys or telemetry are added.`,
      buttons: ["Cancel", "Open setup in Terminal"],
      defaultId: 0,
      cancelId: 0,
    });
    if (confirmed.response !== 1) return { launched: false, scriptPath };
    if (process.platform === "darwin") {
      await ensureLocalHome();
      const launcher = path.join(paths().root, "run-setup-deps.command");
      const escaped = scriptPath.replace(/'/g, "'\\''");
      await fsp.writeFile(launcher, `#!/usr/bin/env bash\nbash '${escaped}'\n`, { mode: 0o700 });
      await fsp.chmod(launcher, 0o700);
      await shell.openPath(launcher);
      return { launched: true, scriptPath, platform: "darwin" };
    }
    return { launched: false, scriptPath, command: `bash "${scriptPath}"`, platform: process.platform };
  });
  ipc.handle("agent:skill-key:reseal", async () => {
    const res = await skills.resealProtectedKey();
    const state = await readState();
    await writeState({ ...state, hubLastError: undefined });
    return res;
  });
  ipc.handle("agent:spiderclaw:enroll", (_event, payload: unknown) => enrollSpiderClaw(payload));
  ipc.handle("agent:overwatch:catalog", (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("Overwatch catalog does not accept request data.");
    return overwatch.getCatalog();
  });
  ipc.handle("agent:overwatch:skill", (_event, skillId: unknown) => {
    if (skillId !== "host.processes" && skillId !== "host.listeners" && skillId !== "host.security-posture") {
      throw new Error("Only an exact, shared host read-only skill ID is accepted.");
    }
    return overwatch.executeReadOnlySkill(skillId);
  });
  ipc.handle("agent:overwatch:scan", (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("A local read-only scan does not accept request data.");
    return overwatch.scanLocal();
  });
  ipc.handle("agent:overwatch:watch:status", (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("Overwatch watch status does not accept request data.");
    return overwatch.getWatchStatus();
  });
  ipc.handle("agent:overwatch:watch:set", (_event, enabled: unknown) => {
    if (enabled !== true && enabled !== false) throw new Error("Passive watch requires an explicit boolean enable or disable action.");
    return enabled ? overwatch.startWatch() : overwatch.stopWatch();
  });
  let hubCheckInProgress = false;
  ipc.handle("agent:overwatch:hub-health", async (_event, ...args: unknown[]) => {
    if (args.length) throw new Error("The Hub check does not accept request data.");
    if (hubCheckInProgress) throw new Error("A Hub check is already running.");
    hubCheckInProgress = true;
    try {
      const generation = hubConfigGeneration.snapshot();
      const config = await readConfig();
      if (!config.hubEnabled) throw new Error("Enable Hub access before checking the configured Hub.");
      const base = normalizeHubApiUrl(config.hubUrl);
      const result = await checkConfiguredHub(base);
      const latest = await readConfig();
      if (!hubConfigGeneration.isCurrent(generation)
        || !latest.hubEnabled || normalizeHubApiUrl(latest.hubUrl) !== base) {
        throw new Error("Hub settings changed during the check.");
      }
      return result;
    } finally {
      hubCheckInProgress = false;
    }
  });
  ipcMain.handle("agent:overwatch:spiderclaw-open", async (event, ...args: unknown[]) => {
    const parent = mainWindow;
    if (!parent || event.sender !== parent.webContents || event.senderFrame !== parent.webContents.mainFrame || args.length) {
      throw new Error("Only Jacob’s main window can open the SpiderClaw dashboard.");
    }
    await openSpiderClawDashboard(parent);
  });
  let spiderClawReadInProgress = false;
  const readLatest = skills.govern("agent:overwatch:spiderclaw-latest", async (event) => {
    if (event.sender.isDestroyed()) throw new Error("The requesting window was closed.");
    if (spiderClawReadInProgress) throw new Error("A SpiderClaw read is already running.");
    spiderClawReadInProgress = true;
    try {
      const generation = hubConfigGeneration.snapshot();
      const config = await readConfig();
      if (!config.hubEnabled) return { kind: "not-configured" };
      const base = normalizeHubApiUrl(config.hubUrl);
      const result = await readSpiderClawObservation(base, config.spiderClawObservationReadToken);
      const latest = await readConfig();
      if (!hubConfigGeneration.isCurrent(generation) || !latest.hubEnabled
        || normalizeHubApiUrl(latest.hubUrl) !== base
        || latest.spiderClawObservationReadToken !== config.spiderClawObservationReadToken) {
        throw new Error("SpiderClaw settings changed during the read.");
      }
      return result;
    } finally {
      spiderClawReadInProgress = false;
    }
  });
  ipcMain.handle("agent:overwatch:spiderclaw-latest", (event, ...args: unknown[]) => {
    if ((event.sender !== mainWindow?.webContents && event.sender !== spiderClawWindow?.webContents)
      || event.senderFrame !== event.sender.mainFrame || args.length) {
      throw new Error("Only Jacob and the SpiderClaw dashboard can read the latest observation.");
    }
    return readLatest(event);
  });
  ipc.handle("agent:overwatch:peer-refresh", async (_event, payload: unknown) => {
    if (payload !== undefined) throw new Error("Peer catalog refresh does not accept URL or request data.");
    const capturedHubConfigGeneration = hubConfigGeneration.snapshot();
    const config = await readConfig();
    if (!config.hubEnabled) {
      throw new Error("Enable the existing Guardian Hub opt-in before requesting peer catalog parity.");
    }
    const hubApiBase = normalizeHubApiUrl(config.hubUrl);
    if (!hubApiBase || !isAllowedHubUrl(hubApiBase)) {
      throw new Error("Peer catalog refresh requires the configured, allowed Guardian Hub API URL.");
    }
    const result = await fetchPeerCatalog(
      hubApiBase,
      (peerCatalog) => overwatch.comparePeerCatalog(peerCatalog),
    );
    const latest = await readConfig();
    if (!hubConfigGeneration.isCurrent(capturedHubConfigGeneration)
      || !latest.hubEnabled || normalizeHubApiUrl(latest.hubUrl) !== hubApiBase) {
      throw new Error("Guardian Hub settings changed during peer catalog refresh.");
    }
    return result;
  });
}

function hardenRenderer(): void {
  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    try {
      const url = new URL(details.url);
      const allowed = url.protocol === "file:" || url.protocol === "data:" || url.protocol === "blob:";
      callback({ cancel: !allowed });
    } catch {
      callback({ cancel: true });
    }
  });
}

async function openSpiderClawDashboard(parent: BrowserWindow): Promise<void> {
  if (spiderClawWindow) {
    if (spiderClawWindow.isMinimized()) spiderClawWindow.restore();
    spiderClawWindow.focus();
    return;
  }
  const window = new BrowserWindow({
    parent, title: "SpiderClaw · Guardian Posse", backgroundColor: "#08100f",
    width: 1040, height: 760, minWidth: 410, minHeight: 540, show: false,
    webPreferences: {
      preload: path.join(__dirname, "spiderclaw-dashboard-preload.js"),
      contextIsolation: true, nodeIntegration: false, sandbox: true,
      webviewTag: false, allowRunningInsecureContent: false,
    },
  });
  spiderClawWindow = window;
  window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  window.webContents.on("will-navigate", (event) => event.preventDefault());
  window.on("closed", () => { spiderClawWindow = null; });
  try {
    await window.loadFile(path.join(__dirname, "renderer", "spiderclaw-dashboard.html"));
    if (!window.isDestroyed()) window.show();
  } catch (error) {
    if (!window.isDestroyed()) window.destroy();
    throw error;
  }
}

async function createWindow(): Promise<void> {
  mainWindow = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 980,
    minHeight: 680,
    backgroundColor: "#08100f",
    title: "Guardian Posse LSOA",
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
    },
  });
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  // Hash tabs stay in the same document; every cross-document navigation is
  // denied, including other local files that would inherit the preload.
  mainWindow.webContents.on("will-navigate", (event) => event.preventDefault());
  mainWindow.webContents.on("will-redirect", (event) => event.preventDefault());
  await mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
  if (process.env.LSOA_DEV === "1") mainWindow.webContents.openDevTools({ mode: "detach" });
  mainWindow.on("closed", () => {
    connectors.stop();
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  dialog.showErrorBox("Jacob is already open", "Another Jacob session holds this account's lock. Quit it from the menu bar or Dock, then reopen. If none is open, the lock is left over from a crash; restart this computer or sign out and in, then try again.");
  app.quit();
} else {
  let quittingAfterTraining = false;
  app.on("before-quit", (event) => {
    hubAuthority.revoke();
    connectors.stop();
    overwatch.stopWatch();
    spreadsheet.clear();
    if (quittingAfterTraining || getTrainingStatus().phase !== "running") return;
    event.preventDefault();
    quittingAfterTraining = true;
    void stopTrainingOnExit().finally(() => app.quit());
  });
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(async () => {
    await ensureLocalHome();
    await recoverTrainingWorkingInputs(path.join(paths().root, "training-corpus-work"));
    // A persisted flag is historical; it is not evidence of a live connection.
    const state = await readState();
    await writeState({ ...state, hubConnected: false, hubLastConfirmedAt: undefined });
    await reconcileChatReceipts();
    hardenRenderer();
    installIpcHandlers();
    await createWindow();
    void refreshHubConnection();
    const hubHeartbeat = setInterval(() => { void refreshHubConnection(); }, 60_000);
    hubHeartbeat.unref();
    app.on("activate", async () => {
      if (BrowserWindow.getAllWindows().length === 0) await createWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}