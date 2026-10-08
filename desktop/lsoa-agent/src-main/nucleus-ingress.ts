import crypto from "node:crypto";
import fs from "node:fs/promises";
import { constants } from "node:fs";
import path from "node:path";

export const MAX_INGRESS_BYTES = 256 * 1024;
const TTL = 5 * 60_000;
const hash = (value: string | Buffer) => crypto.createHash("sha256").update(value).digest("hex");
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const digest = /^[a-f0-9]{64}$/;
type Source = { sourceId: string; sourceKind: "text" | "file"; sourceHash: string; inputBytes: number; expiresAt: number };
type State = { schema: 1; localHubUrl: string; guiUrl: string; sessionId: string; credential?: string };
type Phase = "accepted" | "completed" | "failed_before_dispatch" | "unknown_after_dispatch";
type Observation = {
  schema: "lsoa.nucleus.ingress-observation.v1"; phase: Phase; sourceId: string; sourceKind: string;
  sourceHash: string; inputBytes: number; endpointHash: string; timestamp: string;
  previousHash: string | null; hubReceipt?: Record<string, string | number | boolean>; chainHash: string;
};
export function localIngressUrl(value: unknown, api: boolean): string {
  if (typeof value !== "string") throw new Error("Enter a local loopback URL.");
  const url = new URL(value);
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    || url.username || url.password || url.search || url.hash)
    throw new Error("Nucleus ingress uses HTTP loopback only. Cloud and LAN payload forwarding are unavailable.");
  if (api && !["", "/", "/api", "/api/"].includes(url.pathname))
    throw new Error("The local Hub API path must be /api.");
  if (!api && !/^\/(?:[A-Za-z0-9_-]+\/)*$/.test(url.pathname))
    throw new Error("Invalid local GUI base path.");
  url.pathname = api ? "/api" : url.pathname;
  return api ? url.toString().replace(/\/$/, "") : url.toString();
}
export class NucleusIngress {
  private staged: { source: Source; data: string } | null = null;
  private busy = false;
  private confirmedHub: string | null = null;
  private expiryTimer: NodeJS.Timeout | undefined;
  constructor(private home: string, private request: typeof fetch = fetch, private now: () => number = Date.now) {}
  private async exclusive<T>(work: () => Promise<T>): Promise<T> {
    if (this.busy) throw new Error("An ingress operation is already running.");
    this.busy = true;
    try { return await work(); } finally { this.busy = false; }
  }
  private async state(): Promise<State> {
    await fs.mkdir(this.home, { recursive: true, mode: 0o700 });
    if (process.platform !== "win32") await fs.chmod(this.home, 0o700);
    try {
      const value = JSON.parse(await fs.readFile(path.join(this.home, "config.json"), "utf8")) as State;
      if (value.schema !== 1 || !uuid.test(value.sessionId)
        || (value.credential !== undefined && !/^[A-Za-z0-9_-]{43}$/.test(value.credential)))
        throw new Error("Invalid private ingress configuration.");
      return { ...value, localHubUrl: localIngressUrl(value.localHubUrl, true), guiUrl: localIngressUrl(value.guiUrl, false) };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
      const value: State = { schema: 1, localHubUrl: "http://127.0.0.1:8080/api",
        guiUrl: "http://127.0.0.1:5173/", sessionId: crypto.randomUUID() };
      await this.save(value); return value;
    }
  }
  private async save(value: State) {
    const temporary = path.join(this.home, `config-${crypto.randomUUID()}.tmp`);
    await fs.writeFile(temporary, JSON.stringify(value), { mode: 0o600, flag: "wx" });
    await fs.rename(temporary, path.join(this.home, "config.json"));
  }
  private async unchanged(expected: State) {
    const current = await this.state();
    if (current.localHubUrl !== expected.localHubUrl || current.sessionId !== expected.sessionId || current.credential !== expected.credential)
      throw new Error("Local Hub configuration changed; do not treat this operation as current.");
  }
  async configure(value: unknown) {
    return this.exclusive(async () => {
      const input = value as { localHubUrl?: unknown; guiUrl?: unknown };
      if (!input || Object.keys(input).some(key => !["localHubUrl", "guiUrl"].includes(key)))
        throw new Error("Only the local API and GUI addresses can be configured.");
      const old = await this.state();
      const localHubUrl = localIngressUrl(input.localHubUrl, true);
      const guiUrl = localIngressUrl(input.guiUrl, false);
      this.staged = null;
      this.confirmedHub = null;
      await this.save(localHubUrl === old.localHubUrl ? { ...old, guiUrl }
        : { schema: 1, localHubUrl, guiUrl, sessionId: crypto.randomUUID() });
      return this.status();
    });
  }
  private async json(url: string, init: RequestInit = {}) {
    const response = await this.request(url, { ...init, redirect: "error", signal: AbortSignal.timeout(30_000) });
    if (!response.body) throw new Error("Local Hub returned no response body.");
    const reader = response.body.getReader(), chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const item = await reader.read();
        if (item.done) break;
        total += item.value.byteLength;
        if (total > 1024 * 1024) {
          await reader.cancel();
          throw new Error("Local Hub response exceeds the ingress limit.");
        }
        chunks.push(item.value);
      }
    } finally { reader.releaseLock(); }
    let value;
    try { value = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
    catch { throw new Error("Local Hub returned invalid JSON."); }
    if (!response.ok) throw new Error(`Local Hub rejected the request (HTTP ${response.status}).`);
    return value;
  }
  async connect() {
    return this.exclusive(async () => {
      const state = await this.state();
      const reply = await this.json(`${state.localHubUrl}/lsoa/session`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessionId: state.sessionId, agentVersion: "lsoa-nucleus-ingress-v1",
          modelProvider: "none", modelName: "not-used-by-data-ingress",
          modelEndpoint: "http://127.0.0.1:11434", cloudFallbackEnabled: false, os: process.platform }),
      });
      await this.unchanged(state);
      if (reply.ok !== true || reply.session?.session_id !== state.sessionId)
        throw new Error("Local Hub did not bind the dedicated ingress session.");
      const credential = reply.relayCredential ?? state.credential;
      if (typeof credential !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(credential)
        || (state.credential && state.credential !== credential))
        throw new Error("No matching opaque local session credential. Restore the private state; do not substitute an agent ID.");
      await this.save({ ...state, credential });
      this.confirmedHub = state.localHubUrl;
      return this.status();
    });
  }
  private stage(data: string, sourceKind: Source["sourceKind"]) {
    const bytes = Buffer.from(data, "utf8");
    if (!bytes.length || bytes.length > MAX_INGRESS_BYTES || bytes.toString("utf8") !== data)
      throw new Error("Approve non-empty, valid UTF-8 data up to 256 KiB.");
    const source: Source = { sourceId: crypto.randomUUID(), sourceKind, sourceHash: hash(bytes),
      inputBytes: bytes.length, expiresAt: this.now() + TTL };
    if (this.expiryTimer) clearTimeout(this.expiryTimer);
    this.staged = { source, data };
    this.expiryTimer = setTimeout(() => {
      if (this.staged?.source.sourceId === source.sourceId) this.staged = null;
    }, TTL);
    this.expiryTimer.unref();
    return source;
  }
  async pointText(value: unknown) {
    return this.exclusive(async () => {
      if (typeof value !== "string") throw new Error("Text ingress requires explicit text.");
      return this.stage(value, "text");
    });
  }
  /** Only main's native picker may supply a path; never expose this argument through IPC. */
  async pointFile(file: string, govern?: (text: string, stage: () => Promise<unknown>) => Promise<unknown>) {
    return this.exclusive(async () => {
      const selectedStat = await fs.lstat(file);
      if (selectedStat.isSymbolicLink()) throw new Error("Symlink ingress is not supported.");
      if (!selectedStat.isFile() || selectedStat.size > MAX_INGRESS_BYTES)
        throw new Error("Select one regular UTF-8 file up to 256 KiB.");
      const handle = await fs.open(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
      try {
        const stat = await handle.stat();
        if (!stat.isFile() || stat.size > MAX_INGRESS_BYTES) throw new Error("Select one regular UTF-8 file up to 256 KiB.");
        const bytes = Buffer.alloc(MAX_INGRESS_BYTES + 1);
        const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
        const selected = bytes.subarray(0, bytesRead), text = selected.toString("utf8");
        if (!Buffer.from(text, "utf8").equals(selected)) throw new Error("Binary or invalid UTF-8 data is not supported.");
        return govern ? govern(text, async () => this.stage(text, "file")) : this.stage(text, "file");
      } finally { await handle.close(); }
    });
  }
  private async journal(): Promise<{ verified: boolean; records: Observation[] }> {
    try {
      const file = path.join(this.home, "observations.jsonl");
      if ((await fs.stat(file)).size > 8 * 1024 * 1024) throw new Error("Ingress observation journal exceeds its review limit.");
      const text = await fs.readFile(file, "utf8");
      const rows = text.trim() ? text.trim().split("\n").map(line => JSON.parse(line) as Observation) : [];
      let previous: string | null = null;
      for (const row of rows) {
        const { chainHash, ...preimage } = row;
        const allowed = ["schema", "phase", "sourceId", "sourceKind", "sourceHash", "inputBytes",
          "endpointHash", "timestamp", "previousHash", "hubReceipt", "chainHash"];
        if (row.schema !== "lsoa.nucleus.ingress-observation.v1" || row.previousHash !== previous
          || Object.keys(row).some(key => !allowed.includes(key))
          || !uuid.test(row.sourceId) || !digest.test(row.sourceHash)
          || !["accepted", "completed", "failed_before_dispatch", "unknown_after_dispatch"].includes(row.phase)
          || !["text", "file"].includes(row.sourceKind)
          || !Number.isInteger(row.inputBytes) || row.inputBytes < 1 || row.inputBytes > MAX_INGRESS_BYTES
          || !digest.test(row.endpointHash) || !Number.isFinite(Date.parse(row.timestamp))
          || !digest.test(chainHash) || hash(JSON.stringify(preimage)) !== chainHash)
          throw new Error("Ingress metadata journal is corrupt; preserve it for review.");
        if (row.hubReceipt) {
          const receiptKeys = ["actionId", "chainHash", "compressedHash", "runId", "originalBytes",
            "packedBytes", "roundTripVerified", "receiverAccepted", "productionReady", "gpRtosEvidenceScope"];
          if (Object.keys(row.hubReceipt).some(key => !receiptKeys.includes(key))
            || row.phase !== "completed" || row.hubReceipt.receiverAccepted !== false
            || row.hubReceipt.productionReady !== false || row.hubReceipt.roundTripVerified !== true
            || row.hubReceipt.actionId !== row.sourceId || !uuid.test(String(row.hubReceipt.runId))
            || !digest.test(String(row.hubReceipt.chainHash)) || !digest.test(String(row.hubReceipt.compressedHash))
            || row.hubReceipt.originalBytes !== row.inputBytes || !Number.isInteger(row.hubReceipt.packedBytes)
            || Number(row.hubReceipt.packedBytes) < 8 || Number(row.hubReceipt.packedBytes) > row.inputBytes * 2 + 64
            || row.hubReceipt.gpRtosEvidenceScope !== "Hub-declared proof/harness; not native real-time hardware acceptance")
            throw new Error("Ingress observation contains unsupported authority or retained fields.");
        }
        previous = chainHash;
      }
      return { verified: true, records: rows };
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { verified: true, records: [] };
      throw error;
    }
  }
  private async observe(source: Source, state: State, phase: Phase, hubReceipt?: Observation["hubReceipt"]) {
    const journal = await this.journal();
    const preimage = { schema: "lsoa.nucleus.ingress-observation.v1" as const, phase,
      sourceId: source.sourceId, sourceKind: source.sourceKind, sourceHash: source.sourceHash,
      inputBytes: source.inputBytes, endpointHash: hash(state.localHubUrl), timestamp: new Date(this.now()).toISOString(),
      previousHash: journal.records.at(-1)?.chainHash ?? null, ...(hubReceipt ? { hubReceipt } : {}) };
    const record = { ...preimage, chainHash: hash(JSON.stringify(preimage)) };
    const handle = await fs.open(path.join(this.home, "observations.jsonl"), "a", 0o600);
    try { await handle.writeFile(JSON.stringify(record) + "\n"); await handle.sync(); }
    finally { await handle.close(); }
    return record;
  }
  async status() {
    const state = await this.state();
    if (this.staged && this.now() >= this.staged.source.expiresAt) this.staged = null;
    const journal = await this.journal();
    return { config: { localHubUrl: state.localHubUrl, guiUrl: state.guiUrl },
      connected: !!state.credential && this.confirmedHub === state.localHubUrl, registered: !!state.credential,
      connectionEvidence: "explicit registration in this process; not continuous health or enrolled-node identity",
      staged: this.staged?.source ?? null,
      journal: { verified: journal.verified, records: journal.records.slice(-8), totalRecords: journal.records.length,
        verificationScope: "local metadata hash linkage only; not signature or receiver verification" },
      receiverAccepted: false, productionReady: false };
  }
  async viewUrl(view: unknown) {
    const paths: Record<string, string> = { pcm: "pcm4-stack", governance: "hub-governance",
      verigate: "verigate-admission", gp_rtos: "gp-rtos-ai" };
    if (typeof view !== "string" || !Object.hasOwn(paths, view)) throw new Error("Unknown governed source view.");
    const state = await this.state();
    return `${state.guiUrl}${paths[view]}`;
  }
  async run(sourceId: unknown) {
    return this.exclusive(async () => {
      const staged = this.staged;
      if (!staged || sourceId !== staged.source.sourceId || this.now() >= staged.source.expiresAt) {
        this.staged = null; throw new Error("Point and approve a fresh source before dispatch.");
      }
      const state = await this.state();
      if (!state.credential) throw new Error("Register the dedicated local ingress session first.");
      let dispatched = false;
      await this.observe(staged.source, state, "accepted");
      this.staged = null; // one attempt only; network ambiguity never triggers an automatic replay
      try {
        const policyReply = await this.json(`${state.localHubUrl}/lsoa/compression/policy`);
        const policy = policyReply.policy;
        if (policyReply.ok !== true || policy?.runtime?.ready !== true || typeof policy.codec?.fingerprint !== "string")
          throw new Error("The independently approved local compression policy is unavailable.");
        await this.unchanged(state);
        dispatched = true;
        const result = await this.json(`${state.localHubUrl}/lsoa/compression/encode`, {
          method: "POST", headers: { "Content-Type": "application/json", "x-lsoa-session-id": state.sessionId,
            Authorization: `Bearer ${state.credential}` },
          body: JSON.stringify({ data: staged.data, sourceLabel: `native-approved-${staged.source.sourceKind}`,
            mode: "lossless", codecFingerprint: policy.codec.fingerprint,
            nativeIngress: { schema: "lsoa.native-ingress.v1", ...staged.source } }),
        });
        await this.unchanged(state);
        const binding = result.nativeIngress, audit = result.audit;
        if (result.ok !== true || result.roundTripVerified !== true
          || binding?.sessionAuthority !== "opaque-session-token" || binding.sourceId !== staged.source.sourceId
          || binding.sourceHash !== staged.source.sourceHash || binding.inputBytes !== staged.source.inputBytes
          || audit?.sourceHash !== staged.source.sourceHash || audit.actionId !== staged.source.sourceId
          || !digest.test(audit.chainHash ?? "") || !digest.test(audit.compressedHash ?? "")
          || result.originalBytes !== staged.source.inputBytes || !Number.isInteger(result.packedBytes) || result.packedBytes < 8
          || result.packedBytes > staged.source.inputBytes * 2 + 64 || typeof result.runId !== "string"
          || !uuid.test(result.runId) || result.format !== "nucleus-embedded-nc2"
          || typeof result.compressed !== "string" || hash(result.compressed) !== audit.compressedHash)
          throw new Error("Local Hub result does not bind the exact approved source and authenticated session.");
        return await this.observe(staged.source, state, "completed", {
          actionId: audit.actionId, chainHash: audit.chainHash, compressedHash: audit.compressedHash,
          runId: result.runId, originalBytes: result.originalBytes, packedBytes: result.packedBytes,
          roundTripVerified: true, receiverAccepted: false, productionReady: false,
          gpRtosEvidenceScope: "Hub-declared proof/harness; not native real-time hardware acceptance",
        });
      } catch (error) {
        await this.observe(staged.source, state, dispatched ? "unknown_after_dispatch" : "failed_before_dispatch");
        throw error;
      }
    });
  }
}
