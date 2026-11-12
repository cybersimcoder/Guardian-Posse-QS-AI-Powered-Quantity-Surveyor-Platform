import { describe, expect, it, vi } from "vitest";
import { EventEmitter } from "node:events";
import { webcrypto } from "node:crypto";
import { verifyRtosRun } from "../../../guardian-qs/public/rtos-telemetry-verifier.mjs";

const state = vi.hoisted(() => ({ timeout: false, stops: 0 }));
vi.mock("node:worker_threads", () => ({
  Worker: class extends EventEmitter {
    constructor() {
      super();
      if (!state.timeout) queueMicrotask(() => this.emit("error", Error("test worker failure")));
    }
    async terminate() { state.stops++; return 1; }
  },
}));
import { runRtosTelemetryExecution } from "./rtosTelemetryExecution.js";

describe("honest worker terminal evidence", () => {
  it("signs a failed execution without inventing a digest or successful task", async () => {
    const run = await runRtosTelemetryExecution();
    const p = JSON.parse(run.receipts[0].payloadJson);
    expect(p.decision).toBe("failed");
    expect(p.outputSha256).toBeNull(); expect(p.iterations).toBe(0);
    expect(state.stops).toBe(1);
    expect((await verifyRtosRun(run, undefined, webcrypto.subtle)).ok).toBe(true);
  });
  it("terminates a nonresponding worker and retains a signed timeout outcome", async () => {
    state.timeout = true;
    const run = await runRtosTelemetryExecution();
    const p = JSON.parse(run.receipts[0].payloadJson);
    expect(p.decision).toBe("timeout"); expect(p.failure).toBe("worker_timeout");
    expect(p.outputSha256).toBeNull(); expect(state.stops).toBe(2);
    expect((await verifyRtosRun(run, undefined, webcrypto.subtle)).ok).toBe(true);
  });
});
