/**
 * Source integrity executor with an optional fixed signed manifest-read adapter.
 * No shell, v1 credential replacement or device execution. Key and state must be
 * provisioned; public bridge hashes are deliberately not trust anchors.
 */
import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { constants, closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from "node:fs";
import { lstat, open, realpath } from "node:fs/promises";
import path from "node:path";
import { jacobKey, verifyJacob, type JacobConnection, type JacobRequest } from "./spiderclaw-jacob.js";
import type { PiInventory } from "./spiderclaw-pi-inventory.js";
import { networkSummary, type NetworkSummary } from "./spiderclaw-network-summary.js";

export const V2_POLICY = "integrity-readonly-v2";
const MAX_AGE = 24 * 60 * 60 * 1000;
const MAX_STATE = 8 * 1024 * 1024;
export const V2_ARTIFACTS = [
  { id: "readonly-command", label: "SpiderClaw v1 read-only command policy", path: "artifacts/api-server/src/lib/spiderclaw-readonly-command.ts" },
  { id: "networking-skills", label: "Networking Agent skills baseline", path: "docs/governance/spiderclaw-networking-skills.md" },
  { id: "v2-executor", label: "SpiderClaw V2 source executor", path: "artifacts/api-server/src/lib/spiderclaw-v2.ts" },
];
export type Finding = { artifactId: string; path: string; expectedDigest: string; actualDigest: string | null; status: "verified" | "drift" | "unavailable"; sourceRef: string };
type Artifact = { id: string; path: string; digest: string };
type Manifest = { id: string; owner: string; version: number; policy: string; artifacts: Artifact[]; manifestDigest: string; approvedAt: string; expiresAt: string; approvalId: string };
type Preview = { id: string; owner: string; artifacts: Artifact[]; manifestDigest: string; expiresAt: string };
export type V2Job = {
  id: string; owner: string; requestId: string; baselineId: string; operation: "verify-baseline" | "relay-readonly";
  baselineManifestDigest: string; baselineApprovalId: string;
  status: "running" | "completed" | "denied" | "failed" | "unavailable" | "stopped";
  reason: string; findings: Finding[]; createdAt: string; updatedAt: string;
  approvalId: string | null; credentialDigest: string | null; receipt: Record<string, unknown>; receiptHistory: Record<string, unknown>[]; handoff?: Record<string, unknown>;
  relayRead?: { operation: "manifest-read"; endpoint: string; receivedAt: string; responseDigest: string; digestBasis: "json-stringify-parsed-response-v1"; authentication: "legacy-request-hmac-and-https"; receiverCustody: "not-established"; sourceTransferred: false };
};
type InventoryHandoff = {
  id: string; owner: string; scope: string; credentialDigest: string; inventory: PiInventory;
  expiresAt: number; connection?: JacobConnection;
  acknowledgement?: { handoffId: string; payloadDigest: string; recipientFingerprint: string; approvalId: string;
    acknowledgedAt: string; response: NonNullable<JacobConnection["response"]> };
};
type NetworkHandoff = {
  id: string; owner: string; scope: string; credentialDigest: string; summary: NetworkSummary;
  connection: JacobConnection; expiresAt: number;
};
type State = { schema: "spiderclaw-v2/1"; previews: Preview[]; baselines: Manifest[]; jobs: V2Job[]; piInventory?: InventoryHandoff[]; networkReports?: NetworkHandoff[] };
type Options = {
  directory: string; root: string; key: string; revoked?: () => string[];
  revokedCredentials?: () => string[];
  readDigest?: (relative: string) => Promise<string>; now?: () => number;
  schedule?: (run: () => void) => void;
  relayRead?: () => Promise<NonNullable<V2Job["relayRead"]>>;
};
export class V2Error extends Error {
  constructor(public status: number, message: string) { super(message); }
}
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");
const same = (a: string, b: string) => /^[a-f0-9]{64}$/.test(a) && /^[a-f0-9]{64}$/.test(b) && timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));

export class SpiderClawV2 {
  private recovered = false;
  constructor(private options: Options) {}
  private now() { return (this.options.now ?? Date.now)(); }
  private iso() { return new Date(this.now()).toISOString(); }
  private mac(value: unknown) { return createHmac("sha256", Buffer.from(this.options.key, "hex")).update(JSON.stringify(value)).digest("hex"); }
  private sealHandoff(handoff: Record<string, unknown>) {
    const { digest: _digest, signature: _signature, ...fields } = handoff;
    handoff.digest = digest(fields); handoff.signature = this.mac(fields);
  }
  private configured() {
    if (!/^[a-f0-9]{64,}$/i.test(this.options.key) || this.options.key.length % 2) {
      throw new V2Error(503, "Unavailable: provision an independent SPIDERCLAW_V2_SIGNING_KEY (at least 32 random bytes, hex).");
    }
  }
  private authority(owner: string, credentialDigest?: string | null) {
    if (!owner || (this.options.revoked?.() ?? []).includes(owner.toLowerCase())) throw new V2Error(403, "Owner authority revoked.");
    if (credentialDigest && (this.options.revokedCredentials?.() ?? []).includes(credentialDigest)) throw new V2Error(403, "Credential authority revoked.");
  }
  private sealJob(job: V2Job) {
    job.updatedAt = this.iso();
    const fields = {
      schema: "spiderclaw-v2-receipt/1", owner: job.owner, jobId: job.id, requestId: job.requestId,
      baselineId: job.baselineId, policy: V2_POLICY, operation: job.operation, status: job.status,
      baselineManifestDigest: job.baselineManifestDigest, baselineApprovalId: job.baselineApprovalId,
      approvalId: job.approvalId, findings: job.findings, reason: job.reason, at: job.updatedAt,
      credentialDigest: job.credentialDigest,
      previousReceiptDigest: typeof job.receipt.digest === "string" ? job.receipt.digest : null,
      ...(job.relayRead ? { relayRead: job.relayRead } : {}),
    };
    if (typeof job.receipt.digest === "string") job.receiptHistory.push(job.receipt);
    job.receipt = { ...fields, digest: digest(fields), signature: this.mac(fields), algorithm: "HMAC-SHA256", anchor: "independently provisioned server key; not externally witnessed" };
  }
  private transaction<T>(fn: (state: State) => T): T {
    this.configured();
    mkdirSync(this.options.directory, { recursive: true, mode: 0o700 });
    const permissions = lstatSync(this.options.directory);
    if (!permissions.isDirectory() || permissions.isSymbolicLink() || (permissions.mode & 0o077) !== 0) throw new V2Error(503, "State directory must be private, regular and operator-provisioned; execution withheld.");
    const lock = path.join(this.options.directory, "state.lock");
    let fd: number;
    try { fd = openSync(lock, "wx", 0o600); } catch { throw new V2Error(503, "State busy or locked; do not remove a lock until the owning process is confirmed stopped."); }
    try {
      const file = path.join(this.options.directory, "state.json");
      let state: State = { schema: "spiderclaw-v2/1", previews: [], baselines: [], jobs: [] };
      if (existsSync(file)) {
        const info = lstatSync(file);
        if (!info.isFile() || info.isSymbolicLink() || (info.mode & 0o077) !== 0) throw new V2Error(503, "State file must be private and regular; execution withheld.");
        if (info.size > MAX_STATE) throw new V2Error(503, "State capacity exceeded; operator review required.");
        const raw = readFileSync(file);
        if (raw.length > MAX_STATE) throw new V2Error(503, "State capacity exceeded; operator review required.");
        let stored: { state: State; signature: string };
        try { stored = JSON.parse(raw.toString("utf8")); } catch { throw new V2Error(503, "State unreadable; execution withheld."); }
        if (!stored.state || !same(this.mac(stored.state), stored.signature ?? "")) throw new V2Error(503, "State signature mismatch; execution withheld.");
        state = stored.state;
      }
      if (!this.recovered) {
        for (const job of state.jobs.filter(j => j.status === "running")) {
          job.status = "failed"; job.reason = "Interrupted by process restart; explicit fresh submission required."; this.sealJob(job);
        }
      }
      const result = fn(state);
      const encoded = JSON.stringify({ state, signature: this.mac(state) });
      if (Buffer.byteLength(encoded) > MAX_STATE) throw new V2Error(503, "State capacity exceeded; execution withheld.");
      const temporary = `${file}.${randomUUID()}.tmp`;
      const out = openSync(temporary, "wx", 0o600);
      try { writeFileSync(out, encoded); fsyncSync(out); } finally { closeSync(out); }
      renameSync(temporary, file);
      const dir = openSync(this.options.directory, "r");
      try { fsyncSync(dir); } finally { closeSync(dir); }
      this.recovered = true;
      return structuredClone(result);
    } finally { closeSync(fd); unlinkSync(lock); }
  }
  private async readDigest(relative: string): Promise<string> {
    if (this.options.readDigest) return this.options.readDigest(relative);
    const root = await realpath(this.options.root);
    const full = path.resolve(root, relative);
    const actual = await realpath(full);
    if (actual !== full || !actual.startsWith(root + path.sep) || !(await lstat(full)).isFile()) throw new Error("Artifact is not an allowed regular file.");
    // NONBLOCK prevents a substituted FIFO/device from hanging the service.
    // Validate the opened descriptor, not only the path checked before open.
    const handle = await open(full, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_NONBLOCK);
    try {
      const before = await handle.stat();
      const current = await lstat(full);
      if (!before.isFile() || !current.isFile() || before.dev !== current.dev || before.ino !== current.ino || await realpath(full) !== full) throw new Error("Artifact changed identity before reading.");
      if (before.size > 16 * 1024 * 1024) throw new Error("Artifact exceeds bounded read size.");
      const bytes = Buffer.alloc(before.size + 1);
      const { bytesRead } = await handle.read(bytes, 0, bytes.length, 0);
      const after = await handle.stat();
      if (bytesRead !== before.size || before.ino !== after.ino || before.size !== after.size || before.mtimeMs !== after.mtimeMs || before.ctimeMs !== after.ctimeMs) throw new Error("Artifact changed while reading.");
      return createHash("sha256").update(bytes.subarray(0, bytesRead)).digest("hex");
    } finally { await handle.close(); }
  }
  snapshot(owner: string) {
    return this.transaction(state => ({
      artifacts: V2_ARTIFACTS, baselines: state.baselines.filter(b => b.owner === owner), jobs: state.jobs.filter(j => j.owner === owner),
      capabilities: { integrity: "source-tested", native: "unavailable", relay: this.options.relayRead ? "signed-manifest-read-supported" : "unavailable", jacob: "explicit-recipient-approval-required" },
      gaps: ["Native execution requires separate target-specific approval.", "Signed relay reads are distinct from receiver-side evidence custody; evidence writes remain separately qualified.", "Jacob correspondence requires separately pinned recipient approval; deterministic advisory only, not model inference or installed qualification.", "Integrity checks do not prevent copying by a privileged user.", "Local keyed custody is not external witnessing or release qualification."],
    }));
  }
  async preview(owner: string, artifactIds: string[], credentialDigest: string | null = null) {
    this.configured(); this.authority(owner, credentialDigest);
    if (!artifactIds.length || artifactIds.length > V2_ARTIFACTS.length || new Set(artifactIds).size !== artifactIds.length) throw new V2Error(400, "Select distinct allowed artifacts.");
    const artifacts = await Promise.all(artifactIds.map(async id => {
      const artifact = V2_ARTIFACTS.find(a => a.id === id);
      if (!artifact) throw new V2Error(400, "Artifact is outside the server allowlist.");
      return { id, path: artifact.path, digest: await this.readDigest(artifact.path) };
    }));
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      state.previews = state.previews.filter(p => Date.parse(p.expiresAt) > this.now());
      const preview: Preview = { id: randomUUID(), owner, artifacts, manifestDigest: digest(artifacts), expiresAt: new Date(this.now() + 15 * 60_000).toISOString() };
      state.previews.push(preview); return preview;
    });
  }
  async approve(owner: string, previewId: string, credentialDigest: string | null = null) {
    this.authority(owner, credentialDigest);
    const preview = this.transaction(s => s.previews.find(p => p.id === previewId && p.owner === owner));
    if (!preview) throw new V2Error(404, "Preview not found.");
    if (Date.parse(preview.expiresAt) <= this.now()) throw new V2Error(409, "Preview expired; review a fresh manifest.");
    for (const artifact of preview.artifacts) if (await this.readDigest(artifact.path) !== artifact.digest) throw new V2Error(409, "Artifact changed since preview; approval withheld.");
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      if (!state.previews.some(p => p.id === previewId && p.owner === owner)) throw new V2Error(409, "Preview already approved.");
      if (Date.parse(preview.expiresAt) <= this.now()) throw new V2Error(409, "Preview expired.");
      const baseline: Manifest = { id: randomUUID(), owner, version: state.baselines.filter(b => b.owner === owner).length + 1, policy: V2_POLICY, artifacts: preview.artifacts, manifestDigest: preview.manifestDigest, approvedAt: this.iso(), expiresAt: new Date(this.now() + MAX_AGE).toISOString(), approvalId: randomUUID() };
      state.previews = state.previews.filter(p => p.id !== previewId); state.baselines.push(baseline); return baseline;
    });
  }
  start(owner: string, input: { baselineId: string; operation: V2Job["operation"]; requestId: string; approved: boolean }, credentialDigest: string | null = null) {
    const job = this.transaction(state => {
      const baseline = state.baselines.find(b => b.id === input.baselineId && b.owner === owner);
      if (!baseline) throw new V2Error(404, "Baseline not found.");
      if (state.jobs.some(j => j.owner === owner && j.requestId === input.requestId)) throw new V2Error(409, "Duplicate/replayed submission; inspect the original job.");
      const job: V2Job = { id: randomUUID(), owner, requestId: input.requestId, baselineId: input.baselineId, baselineManifestDigest: baseline.manifestDigest, baselineApprovalId: baseline.approvalId, operation: input.operation, credentialDigest, status: "running", reason: "Local read-only verification queued.", findings: [], createdAt: this.iso(), updatedAt: this.iso(), approvalId: input.approved ? randomUUID() : null, receipt: {}, receiptHistory: [] };
      try {
        this.authority(owner, credentialDigest);
        if (!input.approved) throw new V2Error(403, "Explicit job authorization required.");
        if (Date.parse(baseline.expiresAt) <= this.now()) throw new V2Error(403, "Baseline stale; review and approve a fresh manifest.");
        if (baseline.policy !== V2_POLICY || digest(baseline.artifacts) !== baseline.manifestDigest) throw new V2Error(403, "Baseline policy/integrity mismatch.");
        if (input.operation === "relay-readonly" && !this.options.relayRead) { job.status = "unavailable"; job.reason = "Signed relay read adapter not configured; existing local verification remains available."; }
      } catch (e) { job.status = "denied"; job.reason = e instanceof Error ? e.message : "Authority denied."; }
      this.sealJob(job); state.jobs.push(job); return job;
    });
    if (job.status === "running") (this.options.schedule ?? (run => { setTimeout(run, 25); }))(() => { void this.execute(owner, job.id).catch(() => { /* persisted running becomes failed on restart; no unhandled rejection */ }); });
    return job;
  }
  private async execute(owner: string, id: string) {
    try {
      const input = this.transaction(state => {
        const job = state.jobs.find(j => j.id === id && j.owner === owner);
        if (!job || job.status !== "running") return null;
        this.authority(owner, job.credentialDigest);
        const baseline = state.baselines.find(b => b.id === job.baselineId && b.owner === owner);
        if (!baseline || Date.parse(baseline.expiresAt) <= this.now()) throw new V2Error(403, "Baseline missing or stale.");
        return baseline;
      });
      if (!input) return;
      const findings: Finding[] = [];
      for (const artifact of input.artifacts) {
        const active = this.transaction(s => {
          const job = s.jobs.find(j => j.id === id && j.owner === owner);
          if (!job || job.status !== "running") return false;
          this.authority(owner, job.credentialDigest);
          if (Date.parse(input.expiresAt) <= this.now()) throw new V2Error(403, "Baseline expired before artifact read.");
          return true;
        });
        if (!active) return;
        let actualDigest: string | null = null;
        try { actualDigest = await this.readDigest(artifact.path); } catch { /* explicit unavailable evidence, never a passing fallback */ }
        findings.push({ artifactId: artifact.id, path: artifact.path, expectedDigest: artifact.digest, actualDigest, status: actualDigest === null ? "unavailable" : actualDigest === artifact.digest ? "verified" : "drift", sourceRef: `${input.id}:${artifact.id}` });
      }
      let relayRead: V2Job["relayRead"];
      const shouldRead = this.transaction(state => {
        const job = state.jobs.find(j => j.id === id && j.owner === owner);
        if (!job || job.status !== "running") return false;
        this.authority(owner, job.credentialDigest);
        if (Date.parse(input.expiresAt) <= this.now()) throw new V2Error(403, "Baseline expired before relay read.");
        return job.operation === "relay-readonly" && findings.every(f => f.status === "verified");
      });
      if (shouldRead) {
        if (!this.options.relayRead) throw new V2Error(503, "Signed relay read adapter unavailable.");
        relayRead = await this.options.relayRead();
        if (!/^[a-f0-9]{64}$/.test(relayRead.responseDigest) || relayRead.receiverCustody !== "not-established" || relayRead.sourceTransferred !== false) {
          throw new V2Error(503, "Invalid relay read evidence.");
        }
      }
      this.transaction(state => {
        const job = state.jobs.find(j => j.id === id && j.owner === owner);
        if (!job || job.status !== "running") return;
        this.authority(owner, job.credentialDigest);
        if (Date.parse(input.expiresAt) <= this.now()) throw new V2Error(403, "Baseline expired during verification.");
        job.findings = findings;
        if (relayRead) job.relayRead = relayRead;
        job.status = findings.some(f => f.status === "unavailable") ? "failed" : findings.some(f => f.status === "drift") ? "denied" : "completed";
        job.reason = job.status === "completed" ? "Exact approved artifact digests verified locally." : job.status === "denied" ? "Baseline drift detected; integrity admission denied. No remediation performed." : "Artifact unreadable; verification failed.";
        if (job.status === "completed" && relayRead) job.reason = "Approved baseline verified and signed GP manifest read completed. No source transferred; receiver-side evidence custody is not established.";
        this.sealJob(job);
      });
    } catch (error) {
      this.transaction(state => {
        const job = state.jobs.find(j => j.id === id && j.owner === owner);
        if (job?.status === "running") { job.status = error instanceof V2Error && error.status === 403 ? "denied" : "failed"; job.reason = error instanceof Error ? error.message : "Verification failed."; this.sealJob(job); }
      });
    }
  }
  inspect(owner: string, id: string) {
    return this.transaction(state => {
      const job = state.jobs.find(j => j.owner === owner && j.id === id);
      if (!job) throw new V2Error(404, "Job not found.");
      return job;
    });
  }
  stop(owner: string, id: string) {
    return this.transaction(state => {
      const job = state.jobs.find(j => j.owner === owner && j.id === id);
      if (!job) throw new V2Error(404, "Job not found.");
      // Cancellation is always permitted for the authenticated owner, even if
      // their executor authority was revoked. No new execution is authorized.
      if (job.status === "running") { job.status = "stopped"; job.reason = "Stopped by authenticated owner; no further results admitted."; this.sealJob(job); }
      return job;
    });
  }
  prepareJacob(owner: string, id: string, credentialDigest: string | null = null) {
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      const job = state.jobs.find(j => j.owner === owner && j.id === id);
      if (!job) throw new V2Error(404, "Job not found.");
      this.authority(owner, job.credentialDigest);
      const baseline = state.baselines.find(b => b.id === job.baselineId && b.owner === owner);
      if (!baseline || Date.parse(baseline.expiresAt) <= this.now()) throw new V2Error(409, "Baseline stale; fresh approved evidence required.");
      if (!["completed", "denied"].includes(job.status) || !job.findings.length || this.now() - Date.parse(job.updatedAt) > 15 * 60_000) throw new V2Error(409, "Fresh verified findings required.");
      if (job.handoff) throw new V2Error(409, "Findings already approved for local Jacob preparation.");
      const fields = { recipient: "Jacob (LSOA)", owner, jobId: id, baselineId: job.baselineId, policy: V2_POLICY, sourceReceiptDigest: job.receipt.digest, findings: job.findings.map(f => ({ artifactId: f.artifactId, expectedDigest: f.expectedDigest, actualDigest: f.actualDigest, verification: f.status, sourceRef: f.sourceRef })), observedAt: job.updatedAt, approvedAt: this.iso(), approvalId: randomUUID(), status: "prepared-locally-not-delivered", authority: "advisory-only", response: null, gap: "Preparation only: separately approve a recipient, then require its exact payload acknowledgement." };
      job.handoff = { ...fields, digest: digest(fields), signature: this.mac(fields) }; return job.handoff;
    });
  }
  async previewPiInventory(owner: string, scope: string, credentialDigest: string, read: () => Promise<PiInventory>) {
    this.configured();
    this.authority(owner, credentialDigest);
    const inventory = await read();
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      const now = this.now();
      const records = (state.piInventory ??= []).filter(r => r.expiresAt + MAX_AGE > now);
      if (records.length >= 1024) throw new V2Error(503, "Pi inventory history at capacity; try again later.");
      const record = { id: randomUUID(), owner, scope, credentialDigest, inventory, expiresAt: Date.parse(inventory.capturedAt) + 120_000 };
      records.push(record);
      state.piInventory = records;
      return { id: record.id, workspaceScope: this.inventoryScope(record), expiresAt: new Date(record.expiresAt).toISOString(), inventory };
    });
  }
  private inventoryScope(record: InventoryHandoff) {
    return this.mac(["pi-inventory-scope/1", record.inventory.hubId, record.scope]);
  }
  private inventoryPayload(record: InventoryHandoff, connection: JacobConnection) {
    return {
      schema: "spiderclaw-jacob-pi-inventory/1", handoffId: record.id,
      workspaceScope: this.inventoryScope(record), recipientFingerprint: connection.fingerprint,
      approvalId: connection.approvalId, expiresAt: new Date(record.expiresAt).toISOString(),
      authority: "advisory-only", inventory: record.inventory,
    };
  }
  approvePiInventory(owner: string, scope: string, credentialDigest: string, hubId: string, id: string, publicKey: string) {
    let recipient: ReturnType<typeof jacobKey>;
    try { recipient = jacobKey(publicKey); }
    catch { throw new V2Error(400, "A Jacob session Ed25519 public key is required."); }
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      const record = state.piInventory?.find(r => r.id === id && r.owner === owner && r.scope === scope && r.inventory.hubId === hubId);
      if (!record) throw new V2Error(404, "Pi inventory snapshot not found in this workspace.");
      this.authority(owner, record.credentialDigest);
      if (record.expiresAt <= this.now()) throw new V2Error(409, "Inventory handoff expired; read a new snapshot.");
      if (record.connection) throw new V2Error(409, "Snapshot already approved; another recipient cannot be added.");
      const connection = record.connection = { ...recipient, credentialDigest, approvedAt: this.iso(), approvalId: randomUUID(), nonces: [] };
      return { handoffCode: `${id}.${digest(this.inventoryPayload(record, connection))}`, fingerprint: connection.fingerprint,
        status: "prepared-locally-not-delivered" };
    });
  }
  piInventoryStatus(owner: string, scope: string, hubId: string, id: string) {
    return this.transaction(state => {
      const record = state.piInventory?.find(r => r.id === id && r.owner === owner && r.scope === scope && r.inventory.hubId === hubId);
      if (!record) throw new V2Error(404, "Pi inventory snapshot not found in this workspace.");
      return { status: record.acknowledgement ? "recipient-acknowledged" : record.expiresAt <= this.now() ? "expired-not-acknowledged" :
        record.connection ? "prepared-locally-not-delivered" : "not-approved", acknowledgedAt: record.acknowledgement?.acknowledgedAt ?? null };
    });
  }
  private exchangePiInventory(record: InventoryHandoff, input: JacobRequest, localHubId: string | null) {
    if (input.operation === "status") throw new V2Error(400, "Inventory status uses its existing owner route.");
    const connection = record.connection;
    if (!localHubId || record.inventory.hubId !== localHubId || !connection || !verifyJacob(input, connection, this.now())) {
      throw new V2Error(403, "Pi inventory recipient or Hub proof invalid.");
    }
    this.authority(record.owner, record.credentialDigest);
    this.authority(record.owner, connection.credentialDigest);
    if (record.expiresAt <= this.now()) throw new V2Error(409, "Inventory handoff expired; read a new snapshot.");
    if (connection.acknowledgedAt || connection.nonces.length >= 32) throw new V2Error(409, "Inventory handoff closed; no replay accepted.");
    const payload = this.inventoryPayload(record, connection);
    const payloadDigest = digest(payload);
    // Both request phases must prove possession of the exact approval code.
    if (input.payloadDigest !== payloadDigest) throw new V2Error(409, "Exact inventory approval code required.");
    if (input.operation === "receive") {
      if (input.disposition) throw new V2Error(400, "Receive cannot include a disposition.");
      connection.nonces.push(input.nonce);
      connection.payloadDigest = payloadDigest;
      return { payload, payloadDigest, status: "offered-not-acknowledged" };
    }
    if (connection.payloadDigest !== payloadDigest || input.disposition !== "inventory-reviewed") throw new V2Error(409, "Exact offered inventory acknowledgement required.");
    connection.nonces.push(input.nonce);
    connection.acknowledgedAt = this.iso();
    record.acknowledgement = { handoffId: record.id, payloadDigest, recipientFingerprint: connection.fingerprint,
      approvalId: connection.approvalId, acknowledgedAt: connection.acknowledgedAt,
      response: { source: "Jacob local deterministic review", authority: "advisory-only", disposition: input.disposition } };
    return { status: "recipient-acknowledged", acknowledgement: record.acknowledgement };
  }
  bindJacob(owner: string, id: string, publicKey: string, credentialDigest: string | null) {
    const recipient = jacobKey(publicKey);
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      const job = state.jobs.find(j => j.owner === owner && j.id === id);
      if (!job?.handoff) throw new V2Error(404, "Prepared handoff not found.");
      this.authority(owner, job.credentialDigest);
      if (job.handoff.connection) throw new V2Error(409, "Recipient already pinned; create a fresh authorized job to change recipients.");
      if (this.now() - Date.parse(job.updatedAt) > 15 * 60_000) throw new V2Error(409, "Findings stale.");
      const connection: JacobConnection = { ...recipient, credentialDigest, approvedAt: this.iso(), approvalId: randomUUID(), nonces: [] };
      job.handoff.preparation = structuredClone(job.handoff);
      job.handoff.connection = connection;
      this.sealHandoff(job.handoff);
      return { handoffId: job.handoff.approvalId, ...recipient, approvedAt: connection.approvedAt };
    });
  }
  /** Independent recipient proof, not a relay bearer or browser-owner claim.
   * Receive offers bytes; only an exact digest acknowledgement records receipt.
   * No arbitrary source text, model output, paths or email cross this boundary. */
  exchangeJacob(input: JacobRequest, localHubId: string | null = null) {
    return this.transaction(state => {
      const network = state.networkReports?.find(r => r.id === input.handoffId);
      if (network) return this.exchangeNetwork(network, input, localHubId);
      const inventory = state.piInventory?.find(r => r.id === input.handoffId);
      if (inventory) return this.exchangePiInventory(inventory, input, localHubId);
      if (input.operation === "status") throw new V2Error(400, "Network report status only.");
      const job = state.jobs.find(j => j.handoff?.approvalId === input.handoffId);
      const connection = job?.handoff?.connection as JacobConnection | undefined;
      if (!job || !connection || !verifyJacob(input, connection, this.now())) throw new V2Error(403, "Jacob recipient proof invalid, expired or replayed.");
      this.authority(job.owner, job.credentialDigest);
      this.authority(job.owner, connection.credentialDigest);
      if (connection.revokedAt) throw new V2Error(403, "Jacob recipient approval revoked.");
      const baseline = state.baselines.find(b => b.owner === job.owner && b.id === job.baselineId);
      if (!baseline || Date.parse(baseline.expiresAt) <= this.now() || this.now() - Date.parse(job.updatedAt) > 15 * 60_000) throw new V2Error(409, "Findings or baseline stale; new approval required.");
      if (connection.acknowledgedAt || connection.nonces.length >= 32) throw new V2Error(409, "Handoff closed; no replay accepted.");
      const payload = {
        schema: "spiderclaw-jacob-findings/1", handoffId: input.handoffId,
        ownerScope: digest(job.owner), jobId: job.id, baselineId: job.baselineId,
        baselineManifestDigest: job.baselineManifestDigest, policy: V2_POLICY,
        sourceReceiptDigest: job.receipt.digest, observedAt: job.updatedAt,
        recipientFingerprint: connection.fingerprint, approvalId: connection.approvalId,
        authority: "advisory-only",
        findings: job.findings.map(f => ({ artifactId: f.artifactId, expectedDigest: f.expectedDigest, actualDigest: f.actualDigest, verification: f.status, sourceRef: f.sourceRef })),
      };
      const payloadDigest = digest(payload);
      if (input.operation === "receive") {
        if (input.disposition || input.payloadDigest) throw new V2Error(400, "Receive cannot supply an advisory response.");
        connection.nonces.push(input.nonce); connection.payloadDigest = payloadDigest;
        this.sealHandoff(job.handoff!);
        return { payload, payloadDigest, status: "offered-not-acknowledged" };
      }
      if (!connection.payloadDigest || input.payloadDigest !== payloadDigest || !input.disposition) throw new V2Error(409, "Exact offered payload acknowledgement required.");
      const expected = job.findings.some(f => f.status === "unavailable") ? "review-unavailable" : job.findings.some(f => f.status === "drift") ? "review-drift" : "no-drift-observed";
      if (input.disposition !== expected) throw new V2Error(400, "Advisory disposition conflicts with verified findings.");
      connection.nonces.push(input.nonce); connection.acknowledgedAt = this.iso();
      connection.response = { source: "Jacob local deterministic review", authority: "advisory-only", disposition: input.disposition };
      job.handoff!.status = "recipient-acknowledged";
      job.handoff!.gap = "Recipient acknowledged sanitized findings; no installed-device, model-inference or execution-authority claim.";
      job.handoff!.response = connection.response;
      // Retain the original preparation seal; bind receiver acknowledgement separately.
      const fields = { handoffId: input.handoffId, payloadDigest, recipientFingerprint: connection.fingerprint, approvalId: connection.approvalId, acknowledgedAt: connection.acknowledgedAt, response: connection.response };
      job.handoff!.acknowledgement = { ...fields, digest: digest(fields), signature: this.mac(fields) };
      this.sealHandoff(job.handoff!);
      return { status: "recipient-acknowledged", acknowledgement: job.handoff!.acknowledgement };
    });
  }
  revokeJacob(owner: string, id: string) {
    return this.transaction(state => {
      const job = state.jobs.find(j => j.owner === owner && j.id === id);
      const connection = job?.handoff?.connection as JacobConnection | undefined;
      if (!connection) throw new V2Error(404, "Recipient binding not found.");
      connection.revokedAt ??= this.iso();
      this.sealHandoff(job!.handoff!);
      return { revokedAt: connection.revokedAt };
    });
  }
  private networkPayload(r: NetworkHandoff) {
    return { schema: "spiderclaw-jacob-network-summary/1", handoffId: r.id,
      workspaceScope: this.mac(["network-summary-scope/1", r.summary.hubId, r.scope]),
      recipientFingerprint: r.connection.fingerprint, approvalId: r.connection.approvalId,
      expiresAt: new Date(r.expiresAt).toISOString(), authority: "advisory-only", summary: r.summary };
  }
  prepareNetwork(owner: string, scope: string, credentialDigest: string, publicKey: string, summary: NetworkSummary) {
    const recipient = jacobKey(publicKey);
    const clean = networkSummary.parse(summary);
    return this.transaction(state => {
      this.authority(owner, credentialDigest);
      const now = this.now();
      if (!(Date.parse(clean.observedAt) <= now && Date.parse(clean.freshUntil) > now) ||
          Date.parse(clean.freshUntil) !== Date.parse(clean.observedAt) + 120_000)
        throw new V2Error(409, "Network observation stale; explicitly capture and approve a new record.");
      const records = (state.networkReports ?? []).filter(r => r.expiresAt + MAX_AGE > now);
      if (records.length >= 256) throw new V2Error(503, "Network report history at capacity.");
      const record: NetworkHandoff = { id: randomUUID(), owner, scope, credentialDigest, summary: clean,
        expiresAt: Date.parse(clean.freshUntil), connection: { ...recipient, credentialDigest,
          approvedAt: this.iso(), approvalId: randomUUID(), nonces: [] } };
      records.push(record); state.networkReports = records;
      const payload = this.networkPayload(record);
      return { handoffCode: `${record.id}.${digest(payload)}`, payload, fingerprint: recipient.fingerprint };
    });
  }
  revokeNetwork(owner: string, scope: string, id: string) {
    return this.transaction(state => {
      const r = state.networkReports?.find(r => r.id === id && r.owner === owner && r.scope === scope);
      if (!r) throw new V2Error(404, "Network handoff not found in this workspace.");
      r.connection.revokedAt ??= this.iso();
      return { status: "revoked" };
    });
  }
  private exchangeNetwork(r: NetworkHandoff, input: JacobRequest, hubId: string | null) {
    const c = r.connection;
    this.authority(r.owner, r.credentialDigest);
    if (!hubId || r.summary.hubId !== hubId || c.revokedAt || !verifyJacob(input, c, this.now()))
      throw new V2Error(403, "Network recipient, consent or local Hub proof invalid.");
    if (r.expiresAt <= this.now()) throw new V2Error(409, "Network report expired.");
    const payload = this.networkPayload(r), payloadDigest = digest(payload);
    if (input.payloadDigest !== payloadDigest || input.disposition && input.operation !== "acknowledge")
      throw new V2Error(409, "Exact network approval code required.");
    // Status is read-only but nonce-protected; bounded by the two-minute lifetime.
    if (c.nonces.length >= 256) throw new V2Error(409, "Network handoff request limit.");
    c.nonces.push(input.nonce);
    if (input.operation === "status") return { status: c.acknowledgedAt ? "recipient-acknowledged" : "offered-not-acknowledged",
      handoffId: r.id, payloadDigest, workspaceScope: payload.workspaceScope, expiresAt: payload.expiresAt };
    if (c.acknowledgedAt) throw new V2Error(409, "Network handoff closed; no replay accepted.");
    if (input.operation === "receive") {
      c.payloadDigest = payloadDigest;
      return { payload, payloadDigest, status: "offered-not-acknowledged" };
    }
    if (c.payloadDigest !== payloadDigest || input.disposition !== "network-reviewed")
      throw new V2Error(409, "Exact offered network acknowledgement required.");
    c.acknowledgedAt = this.iso();
    c.response = { source: "Jacob local deterministic review", authority: "advisory-only", disposition: "network-reviewed" };
    return { status: "recipient-acknowledged", acknowledgement: { handoffId: r.id, payloadDigest,
      recipientFingerprint: c.fingerprint, approvalId: c.approvalId, response: c.response, acknowledgedAt: c.acknowledgedAt } };
  }
}
