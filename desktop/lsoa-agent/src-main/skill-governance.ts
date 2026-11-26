import crypto from "node:crypto";
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";
import { isLocalTag, normalizeDigest, type ModelScope } from "./local-model";
import { projectChatReceipt, type ChatReceiptContext, type ChatReceiptProjection, type CompletedChat } from "./receipt-recovery";

export const LOCAL_MODEL_ACTION = "model.select-local";
export const APPROVAL_WINDOW_MS = 120_000;
export type ApprovalRequest = { inputHash: string; byteCount: number; actionId: string; scope?: ModelScope; connectorReview?: string };

const CONNECTOR_SKILLS = ["connector.configure", "connector.zapier.send", "connector.mcp.discover", "connector.mcp.read"];

export const sha256 = (value: string | Buffer) => crypto.createHash("sha256").update(value).digest("hex");
export function canonical(value: unknown): string {
  if (value === null || typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number" && Number.isFinite(value)) return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical((value as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  throw new Error("Only bounded JSON evidence is accepted.");
}

export const SKILLS = [
  { id: "host.processes", risk: "read-only", replayMode: "recorded-observation" },
  { id: "host.listeners", risk: "read-only", replayMode: "recorded-observation" },
  { id: "host.security-posture", risk: "read-only", replayMode: "recorded-observation" },
  { id: "local.chat", risk: "local-inference", replayMode: "recorded-ai-output" },
  { id: LOCAL_MODEL_ACTION, risk: "configuration", replayMode: "verify-only" },
  { id: "spreadsheet.load", risk: "source-custody", replayMode: "verify-only" },
  { id: "spreadsheet.question", risk: "local-inference", replayMode: "verify-only" },
  { id: "spreadsheet.watch", risk: "configuration", replayMode: "verify-only" },
  { id: "spreadsheet.observe", risk: "read-only", replayMode: "recorded-observation" },
  { id: "recruiting.read", risk: "source-custody", replayMode: "verify-only" },
  { id: "recruiting.execute", risk: "approved-execution", replayMode: "verify-only" },
  { id: "nucleus.stage", risk: "source-custody", replayMode: "verify-only" },
  { id: "nucleus.execute", risk: "approved-execution", replayMode: "verify-only" },
  { id: "model.training", risk: "approved-execution", replayMode: "verify-only" },
  { id: "automation.dry-run", risk: "local-planning", replayMode: "verify-only" },
  { id: "agent.configuration", risk: "configuration", replayMode: "verify-only" },
  { id: "agent.connection", risk: "connection", replayMode: "verify-only" },
  { id: "agent.enrollment", risk: "credential-bound", replayMode: "verify-only" },
  { id: "evidence.export", risk: "local-export", replayMode: "verify-only" },
  { id: "training.select", risk: "local-selection", replayMode: "verify-only" },
  { id: "navigation.open", risk: "navigation", replayMode: "verify-only" },
  { id: "receipt.relay", risk: "metadata-relay", replayMode: "verify-only" },
  { id: "agent.heartbeat", risk: "metadata-relay", replayMode: "verify-only" },
  ...CONNECTOR_SKILLS.map(id => ({ id, risk: "approved-connector", replayMode: "verify-only" })),
].map(skill => ({ ...skill, version: 1, hash: sha256(canonical({ ...skill, version: 1 })) }));

type Event = {
  schema: "lsoa-skill-action-v1"; seq: number; actionId: string; skillId: string;
  skillHash: string; runtimeHash: string; phase: "admitted" | "completed" | "failed" | "interrupted" | "denied" | "control";
  timestamp: string; inputHash: string; resultHash?: string; retained: boolean;
  expiresAt?: string; priorHash: string | null; chainHash: string;
  meta?: Record<string, unknown>;
};
type Options = {
  root: string; key: () => Promise<Buffer>; runtimeHash: () => Promise<string>;
  authorize: (skillId: string, request?: ApprovalRequest) => Promise<"retain" | "hash-only" | "deny">;
  now?: () => number;
};
const MAX_VALUE = 2 * 1024 * 1024, MAX_LEDGER = 32 * 1024 * 1024;
const DAY = 24 * 60 * 60 * 1000;
function bytes(value: unknown) {
  const serialized = canonical(JSON.parse(JSON.stringify(value ?? null)));
  if (Buffer.byteLength(serialized) > MAX_VALUE) throw new Error("Evidence exceeds the bounded local custody limit.");
  return serialized;
}
function actionId(value: string) {
  if (!/^[a-f0-9-]{36}$/.test(value)) throw new Error("Invalid action ID.");
  return value;
}
export function encryptLocal(value: unknown, key: Buffer, purpose: string) {
  if (key.length !== 32) throw new Error("Protected AES-256 key required.");
  const encryptionKey = crypto.createHmac("sha256", key).update("lsoa-local-encryption-key-v1").digest();
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey, iv);
  cipher.setAAD(Buffer.from(purpose));
  const ciphertext = Buffer.concat([cipher.update(bytes(value)), cipher.final()]);
  return { purpose, iv: iv.toString("base64"), tag: cipher.getAuthTag().toString("base64"), ciphertext: ciphertext.toString("base64") };
}
export function decryptLocal(raw: unknown, key: Buffer, purpose: string): any {
  const e = raw as ReturnType<typeof encryptLocal>;
  if (!e || e.purpose !== purpose || typeof e.iv !== "string" || typeof e.tag !== "string" ||
      typeof e.ciphertext !== "string" || e.ciphertext.length > MAX_VALUE * 2) throw new Error("Invalid encrypted custody envelope.");
  const iv = Buffer.from(e.iv, "base64"), tag = Buffer.from(e.tag, "base64");
  if (iv.length !== 12 || tag.length !== 16 || iv.toString("base64") !== e.iv || tag.toString("base64") !== e.tag) {
    throw new Error("Invalid AES-GCM IV or full authentication tag.");
  }
  const encryptionKey = crypto.createHmac("sha256", key).update("lsoa-local-encryption-key-v1").digest();
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey, iv);
  decipher.setAAD(Buffer.from(purpose)); decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(e.ciphertext, "base64")), decipher.final()]).toString("utf8"));
}
async function privateRead(file: string, max = MAX_LEDGER) {
  const handle = await fs.open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = await handle.stat();
    if (!stat.isFile() || stat.size > max || (process.platform !== "win32" && (stat.mode & 0o077))) throw new Error("Evidence must be a bounded private regular file.");
    return await handle.readFile("utf8");
  } finally { await handle.close(); }
}
async function durable(file: string, value: unknown, exclusive = false) {
  const handle = await fs.open(file, constants.O_WRONLY | constants.O_CREAT | constants.O_NOFOLLOW |
    (exclusive ? constants.O_EXCL : constants.O_TRUNC), 0o600);
  try { await handle.writeFile(JSON.stringify(value) + "\n"); await handle.sync(); } finally { await handle.close(); }
}
async function syncDirectory(directory: string) {
  if (process.platform === "win32") return; // Windows crash durability requires separate native qualification.
  const handle = await fs.open(directory, constants.O_RDONLY);
  try { await handle.sync(); } finally { await handle.close(); }
}

/** Single native instance; keyed local journal, not an externally anchored signature. */
export class SkillGovernance {
  private queue: Promise<unknown> = Promise.resolve();
  private custodyQueue: Promise<unknown> = Promise.resolve();
  private active = new Map<string, { skillId: string; controller: AbortController }>();
  private currentRuntime: string | undefined;
  private now: () => number;
  constructor(private options: Options) { this.now = options.now ?? Date.now; }
  private custody<T>(operation: () => Promise<T>): Promise<T> {
    const work = this.custodyQueue.then(operation);
    this.custodyQueue = work.then(() => undefined, () => undefined);
    return work;
  }
  private file(name: string) { return path.join(this.options.root, name); }
  private async initialize() {
    await fs.mkdir(this.options.root, { recursive: true, mode: 0o700 });
    const stat = await fs.lstat(this.options.root);
    if (!stat.isDirectory() || stat.isSymbolicLink()) throw new Error("Governance custody directory must not be a symlink.");
    await fs.chmod(this.options.root, 0o700);
  }
  private mac(value: unknown, key: Buffer) {
    return crypto.createHmac("sha256", key).update("lsoa-skill-action-v1\0" + canonical(value)).digest("hex");
  }
  private async records(): Promise<Event[]> {
    await this.initialize();
    let rows: Event[] = [];
    try { rows = (await privateRead(this.file("ledger.jsonl"))).trim().split("\n").filter(Boolean).map(v => JSON.parse(v)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    const key = await this.options.key();
    let prior: string | null = null;
    rows.forEach((row, i) => {
      const { chainHash, ...body } = row;
      if (row.schema !== "lsoa-skill-action-v1" || row.seq !== i + 1 || row.priorHash !== prior ||
        this.mac(body, key) !== chainHash) throw new Error("Governed action ledger integrity failed. No action may execute.");
      prior = chainHash;
    });
    try {
      const head = JSON.parse(await privateRead(this.file("head.json"), 2048));
      if (this.mac({ seq: head.seq, chainHash: head.chainHash }, key) !== head.mac ||
        head.seq > rows.length || (head.seq && rows[head.seq - 1]?.chainHash !== head.chainHash)) {
        throw new Error("Governed action ledger rollback or head corruption.");
      }
    } catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    return rows;
  }
  private async append(value: Omit<Event, "schema" | "seq" | "timestamp" | "priorHash" | "chainHash">,
    decide?: (rows: Event[], timestamp: number) => Partial<Pick<Event, "phase" | "meta" | "resultHash">>) {
    const task = this.queue.then(async () => {
      const rows = await this.records(), key = await this.options.key();
      const timestamp = this.now();
      const body = { schema: "lsoa-skill-action-v1" as const, ...value, ...decide?.(rows, timestamp), seq: rows.length + 1,
        timestamp: new Date(timestamp).toISOString(), priorHash: rows.at(-1)?.chainHash ?? null };
      const row = { ...body, chainHash: this.mac(body, key) };
      const handle = await fs.open(this.file("ledger.jsonl"), constants.O_WRONLY | constants.O_CREAT | constants.O_APPEND | constants.O_NOFOLLOW, 0o600);
      try {
        if ((await handle.stat()).size + Buffer.byteLength(JSON.stringify(row)) > MAX_LEDGER) throw new Error("Ledger is full; preserve/export it before an approved archival procedure.");
        await handle.writeFile(JSON.stringify(row) + "\n"); await handle.sync();
      } finally { await handle.close(); }
      const head = { seq: row.seq, chainHash: row.chainHash };
      await durable(this.file("head.next"), { ...head, mac: this.mac(head, key) });
      await fs.rename(this.file("head.next"), this.file("head.json"));
      await syncDirectory(this.options.root);
      return row;
    });
    this.queue = task.then(() => undefined, () => undefined);
    return task;
  }
  private policy(rows: Event[]) {
    let paused = false;
    const disabled = new Set<string>(), deleted = new Set<string>();
    for (const r of rows) if (r.phase === "control") {
      if (r.meta?.control === "paused") paused = r.meta.value === true;
      if (r.meta?.control === "skill") {
        if (r.meta.enabled === false) disabled.add(String(r.meta.skillId)); else disabled.delete(String(r.meta.skillId));
      }
      if (r.meta?.control === "deleted") deleted.add(r.actionId);
    }
    return { paused, disabled, deleted };
  }
  async status() {
    await this.purgeExpired();
    const rows = await this.records(), policy = this.policy(rows);
    return { paused: policy.paused, skills: SKILLS.map(s => ({ ...s, enabled: !policy.disabled.has(s.id) })),
      active: [...this.active].map(([id, job]) => ({ actionId: id, skillId: job.skillId })),
      events: rows.slice(-100).map(row => ({ ...row, custodyAvailable: row.retained && !policy.deleted.has(row.actionId) &&
        !!row.expiresAt && this.now() < Date.parse(row.expiresAt) })), capabilities: { trainingExecution: "mac-arm64-approved-plan", replay: "verify-recorded-only", chatReplay: "newly-authorized-local-inference", encryptedRetention: "explicit-native-consent" } };
  }
  private async purgeExpired() {
    const rows = await this.records(), policy = this.policy(rows);
    for (const row of rows) if (row.phase === "admitted" && row.retained && row.expiresAt &&
      this.now() >= Date.parse(row.expiresAt) && !policy.deleted.has(row.actionId) && !this.active.has(row.actionId)) {
      await this.deleteReplay(row.actionId);
      policy.deleted.add(row.actionId);
    }
  }
  async verify() {
    const rows = await this.records();
    const finished = new Set(rows.filter(r => ["completed", "failed", "interrupted", "denied"].includes(r.phase)).map(r => r.actionId));
    return { valid: true, eventCount: rows.length,
      pending: rows.filter(r => r.phase === "admitted" && !finished.has(r.actionId)).map(r => ({ actionId: r.actionId, skillId: r.skillId,
        state: this.active.has(r.actionId) ? "running" : "interrupted-or-uncommitted", automaticRetry: false })) };
  }
  async verifyActionBinding(id: string, chainHash: string, instructionHash: string, responseHash: string) {
    actionId(id);
    const rows = await this.records();
    const admitted = rows.find(r => r.actionId === id && r.phase === "admitted" && r.skillId === "local.chat");
    const completed = rows.find(r => r.actionId === id && r.phase === "completed" && r.chainHash === chainHash);
    return !!admitted && !!completed && admitted.meta?.instructionHash === instructionHash && completed.meta?.responseHash === responseHash;
  }
  async completedChatReceipts(): Promise<CompletedChat[]> {
    // records() verifies the entire keyed chain and its separately stored head.
    // Do not use the UI's last-100-event projection for restart recovery.
    const rows = await this.records();
    return rows.filter(row => row.skillId === "local.chat" && row.phase === "completed").map(row => {
      const projection = row.meta?.receiptProjection as ChatReceiptProjection | undefined;
      const admission = rows.find(entry => entry.actionId === row.actionId && entry.phase === "admitted");
      if (projection && (projection.instructionHash !== admission?.meta?.instructionHash ||
        projection.resultHash !== row.meta?.responseHash)) throw new Error("Receipt recovery binding failed.");
      return { actionId: row.actionId, chainHash: row.chainHash, timestamp: row.timestamp, projection };
    });
  }
  async setPaused(paused: boolean) {
    if (typeof paused !== "boolean") throw new Error("Pause must be boolean.");
    await this.control("paused", { value: paused });
    if (paused) this.stopActive();
    return this.status();
  }
  stopActive() { for (const job of this.active.values()) job.controller.abort(new Error("Governed stop/revocation requested.")); }
  async stopSkill(id: string) {
    if (!SKILLS.some(s => s.id === id)) throw new Error("Known skill required for stop.");
    for (const job of this.active.values()) if (job.skillId === id) job.controller.abort();
    return this.control("stop", { skillId: id, effectsUndone: false });
  }
  async recordConnectorDisconnect(kind: "zapier" | "mcp") {
    return this.control("connector-disconnected-locally", { kind, effectsUndone: false });
  }
  async setSkillEnabled(id: string, enabled: boolean) {
    if (!SKILLS.some(s => s.id === id) || typeof enabled !== "boolean") throw new Error("Exact known skill and boolean required.");
    await this.control("skill", { skillId: id, enabled });
    if (!enabled) for (const job of this.active.values()) if (job.skillId === id) job.controller.abort();
    return this.status();
  }
  private async control(control: string, meta: Record<string, unknown>, id: string = crypto.randomUUID()) {
    return this.append({ actionId: id, skillId: "governance.control", skillHash: sha256("governance.control/v1"),
      runtimeHash: await this.options.runtimeHash(), phase: "control", inputHash: sha256(canonical(meta)), retained: false, meta: { control, ...meta } });
  }
  async selectedLocalModel(): Promise<ModelScope | undefined> {
    await this.queue;
    const event = (await this.records()).reverse().find(row => row.skillId === LOCAL_MODEL_ACTION && row.phase === "completed");
    return event?.meta?.scope as ModelScope | undefined;
  }
  /**
   * A successful terminal record IS the configuration effect. Approval is scoped in
   * main, never exposed as a token, and cannot be resumed/redeemed after restart.
   */
  async selectLocalModel(input: ModelScope, recheck: () => Promise<void>) {
    const { endpoint, model, provider } = input;
    if (provider !== "ollama" || !isLocalTag(model.name) || normalizeDigest(model.digest) !== model.digest) {
      throw new Error("An exact local Ollama model and digest are required.");
    }
    const scope = { provider, endpoint, model: { name: model.name, digest: model.digest } };
    const skill = SKILLS.find(s => s.id === LOCAL_MODEL_ACTION)!;
    const common = { actionId: crypto.randomUUID(), skillId: skill.id, skillHash: skill.hash,
      runtimeHash: await this.options.runtimeHash(), inputHash: sha256(canonical(scope)), retained: false };
    const rows = await this.records();
    const revision = (history: Event[]) => history.filter(row => row.phase === "control" &&
      (row.meta?.control === "paused" || row.meta?.skillId === skill.id)).at(-1)?.seq ?? 0;
    const selectionRevision = (history: Event[]) => history.filter(row => row.phase === "completed" && row.skillId === skill.id).at(-1)?.seq ?? 0;
    const priorSelection = selectionRevision(rows);
    const expiresAt = this.now() + APPROVAL_WINDOW_MS;
    const meta = { scope, policyVersion: skill.version, policyRevision: revision(rows),
      actor: "installation-operator", authority: "native-explicit-consent", approvalExpiresAt: new Date(expiresAt).toISOString() };
    const allowed = (history: Event[]) => {
      const policy = this.policy(history);
      return !policy.paused && !policy.disabled.has(skill.id) && revision(history) === meta.policyRevision;
    };
    const deny = async (reason: string) => {
      await this.append({ ...common, phase: "denied", meta: { ...meta, reason } });
      throw new Error(`Model selection denied: ${reason}. No selection changed.`);
    };
    if (!allowed(rows)) return deny("governor paused or skill revoked");
    const decision = await this.options.authorize(skill.id, { inputHash: common.inputHash,
      byteCount: Buffer.byteLength(canonical(scope)), actionId: common.actionId, scope: JSON.parse(canonical(scope)) })
      .catch(() => "deny" as const);
    if (decision !== "hash-only") return deny("native approval not granted");
    const guard = (history: Event[], timestamp: number) => timestamp >= expiresAt ? "approval expired"
      : !allowed(history) ? "policy changed or skill revoked"
      : selectionRevision(history) !== priorSelection ? "another model selection completed" : undefined;
    const admission = await this.append({ ...common, phase: "admitted", meta }, (history, timestamp) => {
      const reason = guard(history, timestamp);
      return reason ? { phase: "denied", meta: { ...meta, reason } } : {};
    });
    if (admission.phase === "denied") throw new Error(`Model selection denied: ${admission.meta?.reason}.`);
    const controller = new AbortController();
    this.active.set(common.actionId, { skillId: skill.id, controller });
    try {
      try {
        await recheck();
        if (await this.options.runtimeHash() !== common.runtimeHash) throw new Error("Native artifact changed.");
      } catch (error) {
        await this.append({ ...common, phase: "failed", meta: { ...meta, reason: "model-or-runtime-recheck-failed" } });
        throw error;
      }
      const terminal = await this.append({ ...common, phase: "completed", meta }, (history, timestamp) => {
        const reason = controller.signal.aborted ? "stopped before selection" : guard(history, timestamp);
        return reason ? { phase: "denied", meta: { ...meta, reason } } : { resultHash: common.inputHash };
      });
      if (terminal.phase === "denied") throw new Error(`Model selection denied: ${terminal.meta?.reason}.`);
      return terminal;
    } finally {
      this.active.delete(common.actionId);
    }
  }
  async verifyLocalModelSelection(id: string) {
    actionId(id);
    const rows = (await this.records()).filter(row => row.actionId === id && row.skillId === LOCAL_MODEL_ACTION);
    const last = rows.at(-1);
    if (!last || !["completed", "failed", "denied"].includes(last.phase) || !last.meta?.scope ||
      sha256(canonical(last.meta.scope)) !== last.inputHash ||
      (last.phase === "completed" && (rows.length !== 2 || rows[0].phase !== "admitted" ||
        rows[0].inputHash !== last.inputHash || rows[0].skillHash !== last.skillHash ||
        rows[0].runtimeHash !== last.runtimeHash || canonical(rows[0].meta) !== canonical(last.meta) ||
        Date.parse(last.timestamp) >= Date.parse(String(last.meta.approvalExpiresAt)) ||
        last.resultHash !== last.inputHash))) throw new Error("No verifiable terminal model selection receipt.");
    return { verified: true, event: last, mode: "verify-recorded-only" };
  }
  async run<T>(id: string, input: unknown, effect: (context: { actionId: string; signal: AbortSignal; assertAuthority: () => void }) => Promise<T>,
     options: { observe?: boolean; forbidRetention?: boolean; configuredMetadata?: boolean;
       chatReceipt?: ChatReceiptContext;
       connector?: { review: string; current: () => boolean; outcome?: (value: T) => Record<string, unknown> } } = {}): Promise<{ value: T; event: Event }> {
    const skill = SKILLS.find(s => s.id === id);
    if (!skill || id === LOCAL_MODEL_ACTION) throw new Error("Unregistered skill cannot execute through this path.");
    if (options.chatReceipt && id !== "local.chat") throw new Error("Receipt recovery context is restricted to local chat.");
    if (CONNECTOR_SKILLS.includes(id) !== !!options.connector) throw new Error("Exact native connector review is required.");
    if (options.observe && skill.risk !== "read-only") throw new Error("Standing observation authority is read-only.");
    if (options.configuredMetadata && !["receipt.relay", "agent.heartbeat"].includes(id)) throw new Error("Configured metadata authority cannot run other skills.");
    const serialized = bytes(input), frozen = JSON.parse(serialized), jobId = crypto.randomUUID();
    const inputHash = sha256(serialized), runtimeHash = await this.options.runtimeHash();
    if (this.currentRuntime && this.currentRuntime !== runtimeHash) throw new Error("Loaded native runtime changed; restart and qualify the exact artifact.");
    this.currentRuntime = runtimeHash;
    const chatMeta = id === "local.chat" && frozen.modelScope ? { modelScope: frozen.modelScope,
      actor: "installation-operator", policyVersion: skill.version, advisory: true } : {};
    const common = { actionId: jobId, skillId: id, skillHash: skill.hash, runtimeHash, inputHash };
    const revision = (history: Event[]) => history.filter(r => r.phase === "control" &&
      (r.meta?.control === "paused" || r.meta?.skillId === id)).at(-1)?.seq ?? 0;
    const initial = await this.records(), policyRevision = revision(initial);
    const current = (rows: Event[]) => !options.connector ||
      (revision(rows) === policyRevision && options.connector.current());
    let policy = this.policy(initial);
    if (policy.paused || policy.disabled.has(id)) {
      await this.append({ ...common, phase: "denied", retained: false, meta: { ...chatMeta, reason: "paused-or-revoked" } });
      throw new Error(`Action denied: agent paused or skill revoked.${options.connector ? ` Local receipt: ${jobId}` : ""}`);
    }
    const admittedAt = this.now();
    const approval = options.observe || options.configuredMetadata ? "hash-only" : await this.options.authorize(id,
      { inputHash, byteCount: Buffer.byteLength(serialized), actionId: jobId,
        ...(options.connector ? { connectorReview: options.connector.review } : {}),
        ...(id === "local.chat" && frozen.modelScope ? { scope: frozen.modelScope as ModelScope } : {}) });
    // Authority is rechecked after the native consent dialog, never inferred from renderer data.
    const afterApproval = await this.records();
    policy = this.policy(afterApproval);
    if (approval === "deny" || this.now() - admittedAt >= APPROVAL_WINDOW_MS || policy.paused || policy.disabled.has(id) || !current(afterApproval)) {
      await this.append({ ...common, phase: "denied", retained: false, meta: { ...chatMeta, reason: "approval-denied-expired-or-revoked" } });
      throw new Error(options.connector ? `Connector approval was denied, expired, revoked or changed. Local receipt: ${jobId}`
        : "Action authorization was denied, expired or revoked.");
    }
    if (await this.options.runtimeHash() !== runtimeHash) throw new Error("Native artifact changed during approval.");
    const retained = approval === "retain" && !options.forbidRetention && !options.configuredMetadata && !options.connector;
    const expiresAt = new Date(this.now() + DAY).toISOString();
    const controller = new AbortController();
    const exclusive = (skillId: string) => !["read-only", "metadata-relay"].includes(SKILLS.find(s => s.id === skillId)!.risk);
    if (exclusive(id) && [...this.active.values()].some(j => exclusive(j.skillId))) {
      await this.append({ ...common, phase: "denied", retained: false, meta: { reason: "another-effect-is-active" } });
      throw new Error("Another governed effect is active; no automatic retry is permitted.");
    }
    this.active.set(jobId, { skillId: id, controller });
    let terminalWritten = false;
    let effectStarted = false;
    try {
      if (retained) {
        await durable(this.file(`${jobId}.vault.json`), encryptLocal({ actionId: jobId, skillId: id, input: frozen, inputHash, expiresAt },
          await this.options.key(), `lsoa-replay-v1:${jobId}`), true);
        await syncDirectory(this.options.root);
      }
      await this.append({ ...common, phase: "admitted", retained, ...(retained ? { expiresAt } : {}),
         meta: { ...chatMeta, authority: options.observe ? "bounded-standing-read-only" : options.configuredMetadata ? "existing-opted-in-metadata-connection" : "native-explicit-consent", identity: "installation-operator",
          replay: skill.replayMode, retentionMs: retained ? DAY : 0,
          ...(id === "local.chat" && typeof frozen.instruction === "string" ? { instructionHash: sha256(frozen.instruction) } : {}) } });
      const latestRows = await this.records(), latest = this.policy(latestRows);
      if (latest.paused || latest.disabled.has(id) || controller.signal.aborted || !current(latestRows) ||
        (!options.observe && !options.configuredMetadata && this.now() - admittedAt >= APPROVAL_WINDOW_MS)) throw new Error("Authority expired or revoked before effect.");
      effectStarted = true;
      const value = await effect({ actionId: jobId, signal: controller.signal, assertAuthority: () => {
        if (controller.signal.aborted || (options.connector &&
          (!options.connector.current() || this.now() - admittedAt >= APPROVAL_WINDOW_MS))) {
          throw new Error("Connector approval expired, changed or was revoked.");
        }
      } });
      const resultHash = sha256(bytes(value));
      const receiptProjection = options.chatReceipt
        ? projectChatReceipt(options.chatReceipt, frozen.instruction, value as Parameters<typeof projectChatReceipt>[2])
        : undefined;
      let custodyAvailable = retained;
      if (retained) {
        await this.custody(async () => {
        custodyAvailable = !this.policy(await this.records()).deleted.has(jobId) && this.now() < Date.parse(expiresAt);
        if (!custodyAvailable) return;
        await durable(this.file(`${jobId}.vault.next`), encryptLocal({ actionId: jobId, skillId: id, input: frozen, inputHash,
          result: JSON.parse(bytes(value)), resultHash, expiresAt }, await this.options.key(), `lsoa-replay-v1:${jobId}`));
        await fs.rename(this.file(`${jobId}.vault.next`), this.file(`${jobId}.vault.json`));
        await syncDirectory(this.options.root);
        });
      }
      const event = await this.append({ ...common, phase: controller.signal.aborted ? "interrupted" : "completed", resultHash, retained: custodyAvailable,
         ...(custodyAvailable ? { expiresAt } : {}), meta: { ...chatMeta, effectsMayHaveOccurred: controller.signal.aborted,
           ...(receiptProjection ? { receiptProjection } : {}),
           ...(options.connector?.outcome ? { connectorOutcome: options.connector.outcome(value) } : {}),
          ...(id === "local.chat" && typeof (value as any)?.response === "string" ? { responseHash: sha256((value as any).response) } : {}) } });
      terminalWritten = true;
      if (controller.signal.aborted) throw new Error("Stopped action settled; inspect evidence before any retry.");
      return { value, event };
    } catch (error) {
      // Error messages may contain prompts, source paths, credentials or model output.
      if (!terminalWritten) await this.append({ ...common, phase: controller.signal.aborted ? "interrupted" : "failed", retained,
         ...(retained ? { expiresAt } : {}), meta: { ...chatMeta, errorHash: sha256(String(error)), effectsMayHaveOccurred: effectStarted } });
      throw error;
    } finally { this.active.delete(jobId); }
  }
  private async retained(id: string) {
    actionId(id);
    const rows = await this.records(), policy = this.policy(rows);
    const admission = rows.find(r => r.actionId === id && r.phase === "admitted");
    if (!admission?.retained || policy.deleted.has(id) || !admission.expiresAt || this.now() >= Date.parse(admission.expiresAt)) {
      throw new Error("Replay custody is absent, deleted or expired.");
    }
    const value = decryptLocal(JSON.parse(await privateRead(this.file(`${id}.vault.json`), MAX_VALUE * 2)),
      await this.options.key(), `lsoa-replay-v1:${id}`);
    if (value.actionId !== id || value.skillId !== admission.skillId || value.expiresAt !== admission.expiresAt ||
      sha256(bytes(value.input)) !== admission.inputHash || value.inputHash !== admission.inputHash) throw new Error("Replay input binding failed.");
    return { value, rows, admission };
  }
  async verifyReplay(id: string) {
    const { value, rows, admission } = await this.retained(id);
    const end = rows.filter(r => r.actionId === id && ["completed", "failed", "interrupted"].includes(r.phase)).at(-1);
    if (end?.resultHash && (sha256(bytes(value.result)) !== end.resultHash || value.resultHash !== end.resultHash)) throw new Error("Replay result binding failed.");
    return { verified: true, retained: true, inputHash: admission.inputHash, resultHash: end?.resultHash, mode: "verify-recorded-only",
      reason: "Verified retained bytes and local journal, without rerunning inference, host observations or side effects." };
  }
  async replayChatRequest(id: string) {
    const { value, admission, rows } = await this.retained(id);
    await this.verifyReplay(id);
    if (admission.skillId !== "local.chat" || rows.filter(r => r.actionId === id && r.phase !== "control").at(-1)?.phase !== "completed" ||
      typeof value.input?.instruction !== "string") throw new Error("Only completed retained local inference may be repeated.");
    if (admission.runtimeHash !== await this.options.runtimeHash()) throw new Error("Original native artifact changed; replay cannot silently substitute a different runtime.");
    return { instruction: value.input.instruction as string, model: value.input.model as string, modelScope: value.input.modelScope as ModelScope | undefined,
      approvedModel: value.input.approvedModel as string | null, sourceActionId: id };
  }
  async deleteReplay(id: string) {
    return this.custody(async () => {
    actionId(id);
    if (!(await this.records()).some(row => row.actionId === id && row.phase === "admitted" && row.retained)) throw new Error("No retained action exists for deletion.");
    await this.control("deleted", { deletion: "requested", secureEraseProven: false }, id);
    try { await fs.unlink(this.file(`${id}.vault.json`)); }
    catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    return { deleted: true, secureEraseProven: false };
    });
  }
  async trainingDraft(ids: string[], record = true) {
    if (!Array.isArray(ids) || ids.length < 4 || ids.length > 200 || new Set(ids).size !== ids.length) throw new Error("Select 4–200 distinct retained chat actions for a held-out training draft.");
    const samples: Array<{ messages: Array<{ role: string; content: string }> }> = [], provenance = [];
    for (const id of ids) {
      const { value, rows, admission } = await this.retained(id);
      await this.verifyReplay(id);
      const terminal = rows.filter(r => r.actionId === id && r.phase !== "control").at(-1);
      if (admission.skillId !== "local.chat" || terminal?.phase !== "completed" ||
        typeof value.input?.instruction !== "string" || typeof value.result?.response !== "string") throw new Error("Only successful retained local chat examples qualify as draft candidates.");
      samples.push({ messages: [{ role: "user", content: value.input.instruction }, { role: "assistant", content: value.result.response }] });
      provenance.push({ actionId: id, inputHash: admission.inputHash, resultHash: terminal.resultHash, chainHash: terminal.chainHash });
    }
    const split = Math.max(1, Math.floor(samples.length / 5));
    const train = samples.slice(split).map(s => canonical(s)).join("\n") + "\n";
    const valid = samples.slice(0, split).map(s => canonical(s)).join("\n") + "\n";
    const corpusSha256 = crypto.createHash("sha256").update(`train.jsonl\0${Buffer.byteLength(train)}\0`).update(train)
      .update(`valid.jsonl\0${Buffer.byteLength(valid)}\0`).update(valid).digest("hex");
    const id = crypto.randomUUID(), expiresAt = new Date(this.now() + DAY).toISOString();
    const envelope = encryptLocal({ schema: "lsoa-encrypted-training-draft-v1", draft: true, trained: false, ownerApprovedForTraining: false,
      train, valid, provenance, corpusSha256, expiresAt }, await this.options.key(), "lsoa-training-draft-v1");
    if (record) await this.control("training-draft", { draftId: id, corpusSha256, exampleCount: samples.length, draft: true, trained: false });
    return { id, envelope, corpusSha256, exampleCount: samples.length, expiresAt };
  }
  async validateTrainingDraft(raw: unknown) {
    const value = decryptLocal(raw, await this.options.key(), "lsoa-training-draft-v1");
    if (value.schema !== "lsoa-encrypted-training-draft-v1" || value.draft !== true || value.trained !== false ||
      !Array.isArray(value.provenance) || value.provenance.length < 4 || value.provenance.length > 200 ||
      typeof value.train !== "string" || typeof value.valid !== "string" ||
      !Number.isFinite(Date.parse(value.expiresAt)) || this.now() >= Date.parse(value.expiresAt)) throw new Error("Training draft is invalid or expired.");
    const current = await this.trainingDraft(value.provenance.map((p: any) => p.actionId), false);
    const regenerated = decryptLocal(current.envelope, await this.options.key(), "lsoa-training-draft-v1");
    if (value.train !== regenerated.train || value.valid !== regenerated.valid ||
      value.corpusSha256 !== regenerated.corpusSha256 || canonical(value.provenance) !== canonical(regenerated.provenance)) {
      throw new Error("Training draft bytes/provenance no longer match retained approved inputs.");
    }
    return { train: value.train as string, valid: value.valid as string, corpusSha256: value.corpusSha256 as string };
  }
}
