import { createHash } from "node:crypto";

const error = code => Object.assign(Error(code), { code });

/** Process/configuration handoff only; never a release or governance verdict. */
export class ApiController {
  constructor(adapter, initial, epoch) {
    this.adapter = adapter;
    this.current = initial;
    this.epoch = epoch;
    this.child = null;
    this.generation = 0;
    this.state = "STARTING";
    this.busy = false;
    this.closing = false;
    this.unverifiedLaunch = false;
  }

  status() {
    const identity = this.child?.identity ?? null;
    const planId = createHash("sha256").update(JSON.stringify({
      epoch: this.epoch, generation: this.generation, identity, current: this.current,
    })).digest("hex");
    return { schema: "gp.api-component.status.v1", state: this.state,
      generation: this.generation, identity, planId, busy: this.busy,
      lastAcceptedLaunch: this.current, activeLaunch: this.child?.launchDescriptor ?? null,
      launchKind: this.current.kind, nativeAcceptance: "NOT_VERIFIED",
      governanceAcceptance: "NOT_VERIFIED" };
  }

  async start(descriptor) {
    if (this.closing) throw error("CONTROLLER_STOPPING");
    await this.adapter.verify(descriptor);
    try {
      this.child = await this.adapter.launch(descriptor);
      this.child.launchDescriptor = descriptor;
    } catch (e) {
      this.unverifiedLaunch = true;
      throw e;
    }
    this.generation++;
    if (!await this.adapter.healthy(this.child) || this.closing) throw error("API_HEALTH_NOT_VERIFIED");
  }

  async initialize() {
    this.busy = true;
    try {
      await this.start(this.current);
      this.state = "READY";
    } catch (e) {
      this.state = "DEGRADED";
      throw e;
    } finally { this.busy = false; }
  }

  async stopChild() {
    if (this.unverifiedLaunch) throw error("API_LAUNCH_IDENTITY_NOT_VERIFIED");
    if (!this.child) return;
    // The adapter must prove the entire owned group is gone, not just observe
    // ChildProcess exit/close. Do not clear ownership when termination fails.
    await this.adapter.stop(this.child);
    this.child = null;
  }

  async operate(request) {
    if (this.closing) throw error("CONTROLLER_STOPPING");
    if (this.busy) throw error("API_OPERATION_IN_PROGRESS");
    if (!["restart", "activate"].includes(request.action)) throw error("UNSUPPORTED_API_ACTION");
    if (request.confirm !== "API_ONLY_INTERRUPTION") throw error("API_INTERRUPTION_CONFIRMATION_REQUIRED");
    if (request.planId !== this.status().planId) throw error("STALE_API_PLAN");
    const candidate = request.action === "restart" ? this.current : request.candidate;
    if (!candidate || (request.action === "activate" && candidate.kind !== "compiled"))
      throw error("COMPILED_API_CANDIDATE_REQUIRED");
    const previous = this.current;
    if (candidate.kind !== previous.kind) throw error("API_LAUNCH_LANE_CHANGE_NOT_QUALIFIED");
    if (request.confirmJobs !== "NO_ACTIVE_WORK_ATTESTED") throw error("NO_ACTIVE_WORK_ATTESTATION_REQUIRED");
    this.busy = true;
    let interrupted = false;
    let intentRecorded = false;
    try {
      await this.adapter.verify(previous);
      await this.adapter.verify(candidate);
      // Failed intent persistence must leave the responding API untouched.
      await this.adapter.record({ action: request.action, phase: "INTENT", generation: this.generation,
        previous, candidate, identity: this.child?.identity ?? null, planId: request.planId });
      intentRecorded = true;
      this.state = "STOPPING_API";
      await this.stopChild();
      interrupted = true;
      this.state = "STARTING_API";
      await this.start(candidate);
      this.current = candidate;
      this.state = "READY";
      await this.adapter.record({ action: request.action, phase: "COMPLETED", generation: this.generation,
        current: this.current, identity: this.child.identity });
      return { outcome: "COMPLETED", ...this.status(), busy: false };
    } catch (e) {
      if (!interrupted) {
        this.state = this.child ? "STOP_OR_PREFLIGHT_FAILED" : "STOPPED";
        if (intentRecorded) {
          try {
            await this.adapter.record({ action: request.action, phase: "FAILED_BEFORE_REPLACEMENT",
              generation: this.generation, identity: this.child?.identity ?? null });
          } catch { throw error("FAILED_OPERATION_TERMINAL_RECORD_NOT_WRITTEN"); }
        }
        throw e;
      }
      // A receipt-write failure after successful activation is not permission
      // to interrupt a healthy API a second time or claim recorded completion.
      if (this.state === "READY") {
        this.state = "READY_EVIDENCE_WRITE_FAILED";
        throw error("TERMINAL_RECORD_FAILED_API_LEFT_RUNNING");
      }
      this.state = "ROLLING_BACK";
      try {
        await this.stopChild();
        await this.start(previous);
        this.current = previous;
        this.state = "READY";
        await this.adapter.record({ action: request.action, phase: "ROLLED_BACK", generation: this.generation,
          current: this.current, identity: this.child.identity });
      } catch {
        this.state = "ROLLBACK_NOT_VERIFIED";
        try {
          await this.adapter.record({ action: request.action, phase: "ROLLBACK_NOT_VERIFIED",
            generation: this.generation, identity: this.child?.identity ?? null });
        } catch { throw error("ROLLBACK_AND_TERMINAL_RECORD_NOT_VERIFIED"); }
        throw error("API_ROLLBACK_NOT_VERIFIED");
      }
      return { outcome: "ROLLED_BACK", reason: e.code ?? "API_START_FAILED", ...this.status(), busy: false };
    } finally { this.busy = false; }
  }

  async shutdown() {
    this.closing = true;
    // Never race shutdown against a handoff or let late health checks launch
    // a rollback after the Hub has asked this component to stop.
    while (this.busy) await new Promise(resolve => setTimeout(resolve, 20));
    this.busy = true;
    try {
      await this.stopChild();
      this.state = "STOPPED";
    } finally { this.busy = false; }
  }
}
