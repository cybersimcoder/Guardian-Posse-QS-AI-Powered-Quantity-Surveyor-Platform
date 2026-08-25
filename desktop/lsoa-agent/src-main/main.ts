/**
 * Guardian Posse LSOA — Local Sovereign Operator Agent.
 *
 * The desktop boundary is intentionally small:
 *   renderer -> contextBridge -> IPC -> local Ollama / local files
 *
 * No terminal executor, Replit credential, or admin key belongs in this
 * application. Guardian Hub calls are only made after an explicit connection
 * action and use the existing unprivileged LSOA session/chat contract.
 */

import {
  app,
  BrowserWindow,
  ipcMain,
  session,
} from "electron";
import crypto from "node:crypto";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";

const APP_VERSION = "0.1.0";
const DEFAULT_OLLAMA_URL = "http://127.0.0.1:11434";
const DEFAULT_MODEL = "llama3.2";
const DEFAULT_HUB_URL = "";
const REQUEST_TIMEOUT_MS = 10_000;
const CHAT_TIMEOUT_MS = 5 * 60 * 1000;
const GENESIS = "LSOA-LOCAL-GENESIS";

type Config = {
  ollamaBaseUrl: string;
  model: string;
  hubUrl: string;
  hubEnabled: boolean;
};

type AgentState = {
  sessionId: string;
  hubConnected: boolean;
  hubUrl: string;
  hubLastError?: string;
};

type OllamaStatus = {
  reachable: boolean;
  model: string;
  models: string[];
  modelAvailable: boolean;
  endpoint: string;
  error?: string;
};

type Receipt = {
  version: "LSOA-LOCAL-RECEIPT-v1";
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
  syncStatus: "local-only" | "synced" | "sync-failed";
  syncError?: string;
};

type ReceiptVerification = {
  valid: boolean;
  totalRecords: number;
  broken: Array<{ seq: number; actionId: string; reason: string }>;
};

let mainWindow: BrowserWindow | null = null;
let receiptWriteQueue: Promise<void> = Promise.resolve();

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
  return {
    ollamaBaseUrl: normalizeOllamaUrl(values.OLLAMA_BASE_URL || DEFAULT_OLLAMA_URL),
    model: values.LSOA_MODEL || values.OLLAMA_MODEL || DEFAULT_MODEL,
    hubUrl: values.GP_HUB_URL || values.GUARDIAN_HUB_URL || DEFAULT_HUB_URL,
    hubEnabled: values.GP_HUB_ENABLED === "true",
  };
}

function normalizeOllamaUrl(value: string): string {
  return value.trim().replace(/\/+$/, "") || DEFAULT_OLLAMA_URL;
}

function isAllowedOllamaUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const loopbackHost = ["127.0.0.1", "::1", "localhost"].includes(parsed.hostname);
    return parsed.protocol === "http:" && loopbackHost;
  } catch {
    return false;
  }
}

function normalizeHubApiUrl(value: string): string {
  const trimmed = value.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const parsed = new URL(trimmed);
  const pathName = parsed.pathname.replace(/\/+$/, "");
  if (!pathName || pathName === "/") parsed.pathname = "/api";
  return parsed.toString().replace(/\/+$/, "");
}

function isAllowedHubUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    const local = parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost";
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
  await fsp.writeFile(file, next.join("\n"), { mode: 0o600 });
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
      };
    }
  } catch {
    // First launch or a deleted state file: create a fresh local session.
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
  await fsp.writeFile(paths().state, `${JSON.stringify(state, null, 2)}\n`, { mode: 0o600 });
}

async function fetchJson(
  url: string,
  init: RequestInit = {},
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<{ response: Response; data: unknown }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { ...init, signal: controller.signal });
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

async function getOllamaStatus(config?: Config): Promise<OllamaStatus> {
  const resolvedConfig = config ?? await readConfig();
  const endpoint = normalizeOllamaUrl(resolvedConfig.ollamaBaseUrl);
  if (!isAllowedOllamaUrl(endpoint)) {
    return {
      reachable: false,
      model: resolvedConfig.model,
      models: [],
      modelAvailable: false,
      endpoint,
      error: "LSOA only connects to Ollama on localhost or loopback HTTP. Update ~/.lsoa/config.env.",
    };
  }
  try {
    const { response, data } = await fetchJson(
      `${endpoint}/api/tags`,
      { headers: { Accept: "application/json" } },
      REQUEST_TIMEOUT_MS,
    );
    if (!response.ok) {
      return {
        reachable: false,
        model: resolvedConfig.model,
        models: [],
        modelAvailable: false,
        endpoint,
        error: `Ollama returned HTTP ${response.status}`,
      };
    }
    const models = Array.isArray((data as { models?: unknown }).models)
      ? ((data as { models: Array<{ name?: unknown }> }).models)
          .map((model) => (typeof model.name === "string" ? model.name : ""))
          .filter(Boolean)
      : [];
    return {
      reachable: true,
      model: resolvedConfig.model,
      models,
      modelAvailable: models.some((name) => (
        name === resolvedConfig.model || name.startsWith(`${resolvedConfig.model}:`)
      )),
      endpoint,
    };
  } catch (error) {
    return {
      reachable: false,
      model: resolvedConfig.model,
      models: [],
      modelAvailable: false,
      endpoint,
      error: error instanceof Error && error.name === "AbortError"
        ? "Ollama did not respond before the timeout"
        : "Ollama is not reachable on this machine",
    };
  }
}

async function runLocalChat(instruction: string, config: Config): Promise<string> {
  const cleanInstruction = instruction.trim();
  if (!cleanInstruction) throw new Error("Enter an instruction before sending.");
  const status = await getOllamaStatus(config);
  if (!status.reachable) throw new Error(status.error || "Ollama is not reachable.");
  if (!status.modelAvailable) {
    throw new Error(
      `The configured model ${config.model} is not available. Run "ollama pull ${config.model}" and try again.`,
    );
  }

  const { response, data } = await fetchJson(
    `${status.endpoint}/api/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        model: config.model,
        messages: [{ role: "user", content: cleanInstruction }],
        stream: false,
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
  return content;
}

async function getSealKey(): Promise<Buffer> {
  await ensureLocalHome();
  const p = paths().sealKey;
  try {
    const key = await fsp.readFile(p);
    if (key.length >= 32) return key;
  } catch {
    // Generate below.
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

async function readReceipts(): Promise<Receipt[]> {
  await ensureLocalHome();
  try {
    const text = await fsp.readFile(paths().receipts, "utf8");
    return text
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line) as Receipt);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw new Error("The local evidence file could not be read.");
  }
}

async function appendReceipt(receipt: Receipt): Promise<void> {
  receiptWriteQueue = receiptWriteQueue.then(async () => {
    await ensureLocalHome();
    await fsp.appendFile(paths().receipts, `${JSON.stringify(receipt)}\n`, { mode: 0o600 });
  });
  await receiptWriteQueue;
}

async function createReceipt(
  instruction: string,
  response: string,
  config: Config,
  state: AgentState,
): Promise<Receipt> {
  const key = await getSealKey();
  const existing = await readReceipts();
  const prior = existing.at(-1);
  const timestamp = new Date().toISOString();
  const actionId = crypto.randomUUID();
  const seq = (prior?.seq ?? 0) + 1;
  const preSealHash = hmac(key, [actionId, state.sessionId, "chat", instruction, timestamp]);
  const chainHash = hmac(key, [preSealHash, prior?.chainHash ?? GENESIS]);
  const receipt: Receipt = {
    version: "LSOA-LOCAL-RECEIPT-v1",
    actionId,
    sessionId: state.sessionId,
    seq,
    actionType: "chat",
    timestamp,
    instruction,
    modelProvider: "ollama",
    modelName: config.model,
    response,
    resultHash: digest(response),
    priorHash: prior?.chainHash ?? null,
    preSealHash,
    chainHash,
    keyFingerprint: digest(key),
    syncStatus: "local-only",
  };
  await appendReceipt(receipt);
  return receipt;
}

async function verifyReceipts(): Promise<ReceiptVerification> {
  const records = await readReceipts();
  const key = await getSealKey();
  const fingerprint = digest(key);
  const broken: ReceiptVerification["broken"] = [];
  let priorHash: string | null = null;
  let expectedSeq = 1;
  for (const record of records) {
    const expectedPre = hmac(key, [
      record.actionId,
      record.sessionId,
      record.actionType,
      record.instruction,
      record.timestamp,
    ]);
    const expectedChain = hmac(key, [expectedPre, priorHash ?? GENESIS]);
    const reason = record.keyFingerprint !== fingerprint
      ? "seal key fingerprint mismatch"
      : record.seq !== expectedSeq
        ? "sequence gap"
        : record.priorHash !== priorHash
          ? "prior hash mismatch"
          : record.preSealHash !== expectedPre
            ? "pre-seal hash mismatch"
            : record.chainHash !== expectedChain
              ? "chain hash mismatch"
              : record.resultHash !== digest(record.response)
                ? "result hash mismatch"
                : null;
    if (reason) broken.push({ seq: record.seq, actionId: record.actionId, reason });
    priorHash = record.chainHash;
    expectedSeq += 1;
  }
  return { valid: broken.length === 0, totalRecords: records.length, broken };
}

async function syncReceipt(receipt: Receipt, config: Config, state: AgentState): Promise<void> {
  if (!state.hubConnected || !state.hubUrl) return;
  const { response, data } = await fetchJson(
    `${state.hubUrl}/lsoa/chat`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-lsoa-session-id": state.sessionId,
      },
      body: JSON.stringify({
        instruction: receipt.instruction,
        localResponse: receipt.response,
        modelName: receipt.modelName,
        modelProvider: receipt.modelProvider,
      }),
    },
    CHAT_TIMEOUT_MS,
  );
  if (!response.ok) {
    const detail = typeof (data as { error?: unknown }).error === "string"
      ? (data as { error: string }).error
      : `HTTP ${response.status}`;
    throw new Error(`Hub sync failed: ${detail}`);
  }
}

async function localChat(instruction: string) {
  const config = await readConfig();
  const state = await readState();
  const response = await runLocalChat(instruction, config);
  const receipt = await createReceipt(instruction.trim(), response, config, state);
  let syncStatus: Receipt["syncStatus"] = "local-only";
  let syncError: string | undefined;
  if (state.hubConnected) {
    try {
      await syncReceipt(receipt, config, state);
      syncStatus = "synced";
    } catch (error) {
      syncStatus = "sync-failed";
      syncError = error instanceof Error ? error.message : "Hub sync failed";
    }
    receipt.syncStatus = syncStatus;
    receipt.syncError = syncError;
    const records = await readReceipts();
    records[records.length - 1] = receipt;
    await fsp.writeFile(
      paths().receipts,
      records.map((record) => JSON.stringify(record)).join("\n") + (records.length ? "\n" : ""),
      { mode: 0o600 },
    );
  }
  return { response, receipt, syncStatus, syncError };
}

async function publicConfig() {
  const config = await readConfig();
  const state = await readState();
  const p = paths();
  return {
    configPath: p.config,
    evidencePath: p.evidence,
    ollamaBaseUrl: config.ollamaBaseUrl,
    model: config.model,
    hubUrl: config.hubUrl,
    hubEnabled: config.hubEnabled,
    hubConnected: state.hubConnected,
    sessionIdHint: `${state.sessionId.slice(0, 8)}…`,
    platform: process.arch === "arm64" ? "macOS Apple Silicon" : process.platform,
  };
}

async function publicStatus() {
  const config = await readConfig();
  const state = await readState();
  const ollama = await getOllamaStatus(config);
  const evidence = await readReceipts();
  const verification = await verifyReceipts();
  return {
    ollama,
    evidenceCount: evidence.length,
    evidenceValid: verification.valid,
    hubConnected: state.hubConnected,
    hubUrl: state.hubUrl,
    localOnly: !state.hubConnected,
  };
}

async function connectHub() {
  const config = await readConfig();
  const hubUrl = normalizeHubApiUrl(config.hubUrl);
  if (!hubUrl || !isAllowedHubUrl(hubUrl)) {
    throw new Error("Enter an HTTPS Guardian Hub URL before connecting.");
  }
  const state = await readState();
  const status = await getOllamaStatus(config);
  const { response, data } = await fetchJson(`${hubUrl}/lsoa/session`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      sessionId: state.sessionId,
      agentVersion: APP_VERSION,
      modelProvider: "ollama",
      modelName: config.model,
      modelEndpoint: config.ollamaBaseUrl,
      cloudFallbackEnabled: false,
      os: "macos",
    }),
  });
  if (!response.ok) {
    const detail = typeof (data as { error?: unknown }).error === "string"
      ? (data as { error: string }).error
      : `HTTP ${response.status}`;
    throw new Error(`Guardian Hub registration failed: ${detail}`);
  }
  const next: AgentState = {
    ...state,
    hubConnected: true,
    hubUrl,
    hubLastError: undefined,
  };
  await writeState(next);
  await writeConfigValue("GP_HUB_URL", hubUrl);
  await writeConfigValue("GP_HUB_ENABLED", "true");
  return {
    ok: true,
    hubUrl,
    modelAvailable: status.modelAvailable,
    sessionIdHint: `${state.sessionId.slice(0, 8)}…`,
  };
}

async function disconnectHub() {
  const state = await readState();
  if (state.hubConnected && state.hubUrl) {
    try {
      await fetchJson(`${state.hubUrl}/lsoa/session/${encodeURIComponent(state.sessionId)}`, {
        method: "GET",
        headers: { Accept: "application/json" },
      });
    } catch {
      // Disconnect is local-first; a failed informational check must not block it.
    }
  }
  await writeState({ ...state, hubConnected: false, hubUrl: "", hubLastError: undefined });
  await writeConfigValue("GP_HUB_ENABLED", "false");
  return { ok: true, hubConnected: false };
}

function installIpcHandlers(): void {
  ipcMain.handle("app:info", () => ({
    name: "Guardian Posse LSOA",
    version: APP_VERSION,
    platform: process.platform,
    arch: process.arch,
    nativeBinary: true,
  }));
  ipcMain.handle("agent:status", () => publicStatus());
  ipcMain.handle("agent:config", () => publicConfig());
  ipcMain.handle("agent:chat", (_event, instruction: unknown) => {
    if (typeof instruction !== "string") throw new Error("Instruction must be text.");
    return localChat(instruction);
  });
  ipcMain.handle("agent:evidence", () => readReceipts());
  ipcMain.handle("agent:evidence:verify", () => verifyReceipts());
  ipcMain.handle("agent:evidence:export", async () => {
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
      },
      verification,
      evidence: records,
    };
  });
  ipcMain.handle("agent:hub:config", async (_event, payload: unknown) => {
    const value = payload as { hubUrl?: unknown; enabled?: unknown };
    const hubUrl = typeof value?.hubUrl === "string" ? value.hubUrl.trim() : "";
    const enabled = value?.enabled === true;
    if (hubUrl && !isAllowedHubUrl(normalizeHubApiUrl(hubUrl))) {
      throw new Error("Hub URL must use HTTPS, or HTTP on localhost for development.");
    }
    await writeConfigValue("GP_HUB_URL", hubUrl ? normalizeHubApiUrl(hubUrl) : "");
    await writeConfigValue("GP_HUB_ENABLED", enabled ? "true" : "false");
    return publicConfig();
  });
  ipcMain.handle("agent:hub:connect", () => connectHub());
  ipcMain.handle("agent:hub:disconnect", () => disconnectHub());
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
  mainWindow.webContents.on("will-navigate", (event, url) => {
    if (!url.startsWith("file:")) event.preventDefault();
  });
  await mainWindow.loadFile(path.join(__dirname, "renderer", "index.html"));
  if (process.env.LSOA_DEV === "1") mainWindow.webContents.openDevTools({ mode: "detach" });
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
  app.whenReady().then(async () => {
    await ensureLocalHome();
    hardenRenderer();
    installIpcHandlers();
    await createWindow();
    app.on("activate", async () => {
      if (BrowserWindow.getAllWindows().length === 0) await createWindow();
    });
  });
  app.on("window-all-closed", () => {
    if (process.platform !== "darwin") app.quit();
  });
}