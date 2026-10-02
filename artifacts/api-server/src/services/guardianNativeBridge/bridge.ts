import { fork, type ChildProcess } from "node:child_process";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import type { KeyLike } from "node:crypto";
import {
  canonical, hash, keyFingerprint, verifyValue, verifyAuthority, checkTime,
  envelopeSchema, controlSchema, NativeBridgeDenied,
  type NativeCommand, type NativeAuthority, type NativeControl, type SignedValue,
} from "./protocol.js";
import { NativeJournal, type NativeReceipt, type NativeState } from "./journal.js";

export interface NativeNodePin {
  agentId: string; nodeKeyId: string; publicKey: KeyLike;
  /** Retained operator-selected enrollment evidence; not a live registry lookup. */
  enrollmentEvidenceDigest: string;
}
export interface NativeCatalog {
  mode: "disposable-qualification"; projectId: number;
  resources: Record<string, { taskId: string; basename: string; bytes: number; sha256: string }>;
}
export interface NativeBridgeConfig {
  projectId: number; hubId: string; root: string; catalog: NativeCatalog;
  issuerPublicKey: KeyLike; nodePins: NativeNodePin[];
  receiptPrivateKey: KeyLike; receiptPublicKey: KeyLike;
  journalDirectory: string; python: string; workerPath: string; supervisorPath: string;
  authority: (command: NativeCommand, phase: NativeAuthority["phase"]) => Promise<SignedValue<unknown>>;
  recoverDeadLock?: boolean;
}
interface NativeJob {
  command: NativeCommand; child?: ChildProcess; done: Promise<void>; stopReason?: string;
}
export async function workerBundleDigest(workerPath: string, supervisorPath: string) {
  return hash(canonical({
    worker: hash(await readFile(workerPath)),
    inspector: hash(await readFile(join(dirname(workerPath), "hub_document_inspector.py"))),
    supervisor: hash(await readFile(supervisorPath)),
  }));
}

/** Qualification-only execution. No route/installer activates this on the normal API. */
export class NativeDocumentBridge {
  readonly liveAdmission = false;
  readonly catalogDigest: string;
  readonly workerDigest: string;
  private failure: unknown;
  private workerFileDigest: string;
  private serial: Promise<unknown> = Promise.resolve();
  private running: NativeJob | null = null;
  private stopped = new Set<string>();
  private closed = false;
  private constructor(private config: NativeBridgeConfig, readonly journal: NativeJournal, workerDigest: string, workerFileDigest: string) {
    this.catalogDigest = hash(canonical(config.catalog)); this.workerDigest = workerDigest;
    this.workerFileDigest = workerFileDigest;
  }
  static async create(config: NativeBridgeConfig) {
    if (process.platform === "win32" || config.catalog.mode !== "disposable-qualification" ||
      config.catalog.projectId !== config.projectId || !config.authority || config.nodePins.length === 0) {
      throw new NativeBridgeDenied("qualified_posix_fixture_configuration_required");
    }
    const nativeFingerprint = keyFingerprint(config.receiptPublicKey);
    if (nativeFingerprint === keyFingerprint(config.issuerPublicKey) ||
      config.nodePins.some(pin => nativeFingerprint === keyFingerprint(pin.publicKey) ||
        keyFingerprint(pin.publicKey) === keyFingerprint(config.issuerPublicKey) ||
        !/^[0-9a-f]{64}$/.test(pin.enrollmentEvidenceDigest))) throw new NativeBridgeDenied("separate_trust_roles_required");
    const workerDigest = await workerBundleDigest(config.workerPath, config.supervisorPath);
    const journal = await NativeJournal.create(config.journalDirectory, config.receiptPrivateKey,
      config.receiptPublicKey, config.recoverDeadLock);
    const bridge = new NativeDocumentBridge(config, journal, workerDigest, hash(await readFile(config.workerPath)));
    try {
      const ids = new Set(journal.receipts.map(row => row.commandId));
      for (const commandId of ids) {
        const last = journal.latest(commandId);
        if (last?.state === "accepted" || last?.state === "executing") {
          await journal.append({ commandId, commandHash: last.commandHash, projectId: last.projectId,
            event: "terminal", state: last.state === "accepted" ? "rejected" : "unknown",
            detail: { reason: last.state === "accepted" ? "restart_before_execution" : "restart_during_execution_no_retry" } });
        }
        if (journal.receipts.some(row => row.commandId === commandId && row.event === "stop")) bridge.stopped.add(commandId);
      }
      return bridge;
    } catch (error) { await journal.close(); throw error; }
  }
  private gate<T>(work: () => Promise<T>): Promise<T> {
    const result = this.serial.then(work);
    this.serial = result.catch(() => undefined); return result;
  }
  private minimumEpoch() {
    return this.journal.receipts.reduce((value, row) => Math.max(value, Number(row.detail.authorityEpoch) || 0), 0);
  }
  private async authority(command: NativeCommand, phase: NativeAuthority["phase"]) {
    // A hung authority source cannot indefinitely reserve the executor.
    let timer: ReturnType<typeof setTimeout>;
    try {
      const result = await Promise.race([
        this.config.authority(command, phase),
        new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new NativeBridgeDenied("authority_unavailable")), 500); }),
      ]);
      return verifyAuthority(result.value, result.signature, command, this.config.issuerPublicKey, phase, this.minimumEpoch());
    } finally { clearTimeout(timer!); }
  }
  async submit(input: unknown): Promise<NativeReceipt> {
    return this.gate(async () => {
      if (this.closed) throw new NativeBridgeDenied("receiver_closed");
      const envelope = envelopeSchema.parse(input), command = envelope.command;
      const commandHash = hash(canonical(command));
      const pin = this.config.nodePins.find(value => value.agentId === command.agentId && value.nodeKeyId === command.nodeKeyId);
      if (!pin || command.projectId !== this.config.projectId || command.hubId !== this.config.hubId ||
        !verifyValue(command, envelope.issuerSignature, this.config.issuerPublicKey, "gp.native.command.approval.v1") ||
        !verifyValue(command, envelope.nodeSignature, pin.publicKey, "gp.native.command.source.v1")) {
        throw new NativeBridgeDenied("signed_identity_or_approval_invalid");
      }
      if (this.journal.receipts.some(row => row.commandId === command.commandId)) throw new NativeBridgeDenied("command_replay_denied");
      let authority: NativeAuthority;
      try {
        checkTime(command);
        if (this.journal.receipts.some(row => row.event === "accept" && row.detail.leaseId === command.leaseId)) throw new NativeBridgeDenied("lease_replay_denied");
        if (this.running) throw new NativeBridgeDenied("native_executor_busy");
        const entry = this.config.catalog.resources[command.resourceId];
        if (!entry || entry.taskId !== command.taskId || entry.bytes !== command.resourceBytes ||
          entry.sha256 !== command.resourceSha256 || command.catalogDigest !== this.catalogDigest ||
          command.workerDigest !== this.workerDigest) throw new NativeBridgeDenied("catalog_or_resource_binding_mismatch");
        authority = await this.authority(command, "admit");
      } catch (error) {
        await this.journal.append({ commandId: command.commandId, commandHash, projectId: command.projectId,
          event: "deny", state: "rejected",
          detail: { reason: error instanceof NativeBridgeDenied ? error.reason : "authority_invalid", envelope,
            nodeFingerprint: keyFingerprint(pin.publicKey), independentObservation: "PENDING", defenseVerdict: "NOT_RUN" } });
        throw error;
      }
      const receipt = await this.journal.append({ commandId: command.commandId, commandHash, projectId: command.projectId,
        event: "accept", state: "accepted", detail: { envelope, leaseId: command.leaseId,
          authorityEpoch: authority.epoch, nodeFingerprint: keyFingerprint(pin.publicKey),
          enrollmentEvidenceDigest: pin.enrollmentEvidenceDigest, independentObservation: "PENDING" } });
      const job: NativeJob = { command, done: Promise.resolve() };
      this.running = job;
      // Acceptance is durable before this separately scheduled native lifecycle.
      job.done = new Promise<void>(resolve => setImmediate(resolve)).then(() => this.execute(job)).catch(error => {
        this.failure = error; this.closed = true;
      });
      return receipt;
    });
  }
  private async terminal(command: NativeCommand, state: NativeState, detail: Record<string, unknown>) {
    return this.journal.append({ commandId: command.commandId, commandHash: hash(canonical(command)),
      projectId: command.projectId, event: "terminal", state,
      detail: { ...detail, independentObservation: "PENDING", defenseVerdict: "NOT_RUN" } });
  }
  private async execute(job: NativeJob) {
    const { command } = job;
    try {
      const authority = await this.authority(command, "execute");
      if (this.closed || this.stopped.has(command.commandId)) throw new NativeBridgeDenied("stopped_before_execution");
      if (this.journal.receipts.some(row => row.detail.executeNonce === authority.nonce)) throw new NativeBridgeDenied("execution_permit_replay");
      if (hash(canonical(this.config.catalog)) !== command.catalogDigest) throw new NativeBridgeDenied("catalog_artifact_drift");
      if (await workerBundleDigest(this.config.workerPath, this.config.supervisorPath) !== command.workerDigest) throw new NativeBridgeDenied("worker_artifact_drift");
      if (this.closed || this.stopped.has(command.commandId)) throw new NativeBridgeDenied("stopped_before_execution");
      checkTime(command);
      await this.journal.append({ commandId: command.commandId, commandHash: hash(canonical(command)),
        projectId: command.projectId, event: "execute", state: "executing",
        detail: { executeNonce: authority.nonce, authorityEpoch: authority.epoch } });
      // No await between the final local stop/time check and process creation.
      if (this.closed || this.stopped.has(command.commandId)) {
        await this.terminal(command, "stopped", { reason: "stopped_before_worker_start" }); return;
      }
      checkTime(command);
      const outcome = await this.supervise(job);
      await this.terminal(command, outcome.state, outcome.detail);
    } catch (error) {
      // If dispatch may have begun, uncertainty is never called a clean denial.
      const latest = this.journal.latest(command.commandId);
      const reason = error instanceof NativeBridgeDenied ? error.reason : "native_lifecycle_failed";
      await this.terminal(command, latest?.state === "executing" ? "unknown"
        : reason === "stopped_before_execution" ? "stopped"
        : reason === "expired_or_invalid_window" ? "expired" : "rejected",
        { reason });
    } finally { if (this.running === job) this.running = null; }
  }
  private supervise(job: NativeJob): Promise<{ state: NativeState; detail: Record<string, unknown> }> {
    return new Promise(resolve => {
      const command = job.command;
      const child = fork(this.config.supervisorPath, [], { detached: true, execArgv: [],
        stdio: ["pipe", "pipe", "pipe", "ipc"],
        env: { TZ: "UTC", PYTHONNOUSERSITE: "1", PYTHONDONTWRITEBYTECODE: "1" } });
      job.child = child;
      let text = "", oversized = false, checking = false, exited = false, outputEnded = false, finalizing = false;
      child.stdout!.on("data", bytes => {
        text += bytes;
        if (Buffer.byteLength(text) > 16384) { oversized = true; this.signalStop(job, "output_bound"); text = ""; }
      });
      child.stderr!.on("data", () => {});
      child.stdin!.on("error", () => {});
      const monitor = setInterval(async () => {
        if (checking || job.stopReason) return;
        checking = true;
        try { await this.authority(command, "monitor"); }
        catch { this.signalStop(job, "authority_unavailable_or_revoked"); }
        finally { checking = false; }
      }, 100);
      const fallback = setTimeout(() => {
        job.stopReason ??= "supervisor_timeout";
        try { process.kill(-child.pid!, "SIGKILL"); } catch {}
        void finish(!!child.pid);
      }, Math.min(command.maxRuntimeMs, command.expiresAt - Date.now()) + 750);
      const finish = async (started: boolean) => {
        if (finalizing) return;
        finalizing = true;
        clearInterval(monitor); clearTimeout(fallback);
        let groupGone = !started;
        if (started) {
          for (let count = 0; count < 10; count++) {
            try { process.kill(-child.pid!, 0); try { process.kill(-child.pid!, "SIGKILL"); } catch {} }
            catch (error: any) { if (error.code === "ESRCH") { groupGone = true; break; } }
            await new Promise(done => setTimeout(done, 20));
          }
        }
        if (!groupGone) return resolve({ state: "unknown", detail: { reason: "process_group_exit_unverified" } });
        try {
          const result = JSON.parse(text);
          if (oversized || !["completed", "failed", "stopped", "expired"].includes(result.state)) throw Error();
          if (result.state === "completed") {
            const value = result.result;
            if (job.stopReason || value.mode !== "disposable-qualification" || value.liveAdmission !== false ||
              value.independentObservation !== false || value.projectId !== command.projectId ||
              value.taskId !== command.taskId || value.resourceId !== command.resourceId ||
              value.sha256 !== command.resourceSha256 || value.bytes !== command.resourceBytes) throw Error();
            const allowed = ["mode", "liveAdmission", "independentObservation", "projectId", "taskId", "resourceId", "toolId", "action", "bytes", "sha256"];
            if (Object.keys(value).some(key => !allowed.includes(key)) ||
              value.toolId !== command.toolId || value.action !== command.action) throw Error();
            return resolve({ state: "completed", detail: { result: value, processGroupExited: true,
              supervisorPid: child.pid!, workerPid: Number.isInteger(result.workerPid) ? result.workerPid : null } });
          }
          return resolve({ state: result.state, detail: { reason: result.state === "expired" ? result.reason : job.stopReason ?? result.reason, processGroupExited: true,
            supervisorPid: child.pid!, workerPid: Number.isInteger(result.workerPid) ? result.workerPid : null } });
        } catch {
          resolve({ state: "unknown", detail: { reason: job.stopReason ?? "supervisor_result_unavailable", processGroupExited: true } });
        }
      };
      child.once("error", () => {
        if (finalizing) return;
        finalizing = true;
        clearInterval(monitor); clearTimeout(fallback);
        resolve({ state: "failed", detail: { reason: "supervisor_start_failed" } });
      });
      // IPC disconnect can prevent ChildProcess's aggregate close event.
      // Require process exit plus drained stdout, with the watchdog as fallback.
      child.once("exit", () => { exited = true; if (outputEnded) void finish(!!child.pid); });
      child.stdout!.once("end", () => { outputEnded = true; if (exited) void finish(!!child.pid); });
      child.stdin!.end(JSON.stringify({ mode: "qualification", maxRuntimeMs: command.maxRuntimeMs,
        python: this.config.python, workerPath: this.config.workerPath,
        workerFileDigest: this.workerFileDigest, payload: { root: this.config.root, catalog: this.config.catalog, command } }));
    });
  }
  private signalStop(job: NativeJob, reason: string) {
    job.stopReason ??= reason;
    if (job.child?.connected) job.child.send({ type: "stop" }, () => {});
  }
  async control(input: SignedValue<unknown>) {
    return this.gate(async () => {
      if (this.closed) throw new NativeBridgeDenied("receiver_closed");
      const value: NativeControl = controlSchema.parse(input.value);
      if (!verifyValue(value, input.signature, this.config.issuerPublicKey, "gp.native.control.v1") ||
        value.projectId !== this.config.projectId || value.hubId !== this.config.hubId ||
        value.issuedAt > Date.now() || value.expiresAt <= Date.now() || value.expiresAt - value.issuedAt > 30000) {
        throw new NativeBridgeDenied("control_signature_scope_or_expiry_invalid");
      }
      if (this.journal.receipts.some(row => row.detail.controlNonce === value.nonce)) throw new NativeBridgeDenied("control_replay_denied");
      const existing = this.journal.latest(value.commandId);
      if (!existing || existing.commandHash !== value.commandHash) throw new NativeBridgeDenied("command_unavailable");
      if (value.operation === "stop") {
        this.stopped.add(value.commandId);
        const receipt = await this.journal.append({ commandId: value.commandId, commandHash: value.commandHash,
          projectId: value.projectId, event: "stop", detail: { controlNonce: value.nonce, reason: "operator_stop_requested" } });
        if (this.running?.command.commandId === value.commandId) this.signalStop(this.running, "operator_stop");
        return { requested: true, receipt, terminal: this.journal.latest(value.commandId) };
      }
      await this.journal.append({ commandId: value.commandId, commandHash: value.commandHash, projectId: value.projectId,
        event: "read", detail: { controlNonce: value.nonce } });
      return { terminal: this.journal.latest(value.commandId), receipts: this.journal.receipts.filter(row => row.commandId === value.commandId) };
    });
  }
  async idle() { await this.running?.done; if (this.failure) throw this.failure; }
  async close() {
    this.closed = true;
    if (this.running) this.signalStop(this.running, "receiver_shutdown");
    await this.serial;
    try { await this.idle(); } finally { await this.journal.close(); }
  }
}