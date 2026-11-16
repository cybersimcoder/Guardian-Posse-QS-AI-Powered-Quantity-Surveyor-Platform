import { describe, expect, it } from "vitest";
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve, join } from "node:path";
import { approvalDecision, executionReplayDecision, staleExecutionDecision, governorLockOrder } from "./guardian-governor.js";

const root = resolve(process.cwd());
const verifier = resolve(root, "scripts/verify-guardian-governor-offline.mjs");
const valid = resolve(root, "fixtures/guardian-governor-valid-v1.json");
const tampered = resolve(root, "fixtures/guardian-governor-tampered-v1.json");

describe("Guardian Governor offline evidence contract", () => {
  it("accepts the fixed genesis-chain fixture", () => {
    expect(() => execFileSync(process.execPath, [verifier, valid])).not.toThrow();
  });
  it("rejects a tampered chain head", () => {
    expect(() => execFileSync(process.execPath, [verifier, tampered])).toThrow();
  });
  it("rejects tampered proposal payload, approval binding, terminal linkage, and policy digest", () => {
    const dir = mkdtempSync(join(tmpdir(), "governor-"));
    const base = { exportFormat: "guardian-governor-v1", projectId: 1, agents: [], tools: [], policies: [{ projectId: 1, version: 1, digest: "a".repeat(64) }], proposals: [], approvals: [], receipts: [], chainHead: "0".repeat(64) };
    const run = (doc: any) => { const p = join(dir, `${Math.random()}.json`); writeFileSync(p, JSON.stringify(doc)); expect(() => execFileSync(process.execPath, [verifier, p])).toThrow(); };
    run({ ...base, proposals: [{ projectId: 1, proposalId: "p", payload: { x: 1 }, payloadHash: "b".repeat(64), state: "pending", policyVersion: 1, policyDigest: "a".repeat(64) }] });
    run({ ...base, proposals: [{ projectId: 1, proposalId: "p", payload: null, payloadHash: "74234e98afe7498fbf3f80c2f7b8a4f4e6c4a9f8f7c0f5d5d8b6c8a3a8d2b1c0", state: "pending", policyVersion: 1, policyDigest: "a".repeat(64), agentId: "a", toolId: "t", action: "x" }], approvals: [{ projectId: 1, proposalId: "p", agentId: "wrong", toolId: "t", action: "x", payloadHash: "74234e98afe7498fbf3f80c2f7b8a4f4e6c4a9f8f7c0f5d5d8b6c8a3a8d2b1c0", policyVersion: 1, policyDigest: "a".repeat(64) }] });
    run({ ...base, proposals: [{ projectId: 1, proposalId: "p", payload: null, payloadHash: "74234e98afe7498fbf3f80c2f7b8a4f4e6c4a9f8f7c0f5d5d8b6c8a3a8d2b1c0", state: "executed", policyVersion: 1, policyDigest: "changed", executionReceiptId: 9, executionReceiptHash: "c".repeat(64) }] });
  });
  it("terminalizes expired approvals, preserves replay state, and recovers stale execution", () => {
    expect(approvalDecision(new Date(0), new Date(1)).state).toBe("expired");
    expect(executionReplayDecision("executed")).toMatchObject({ preserveState: true, reasonCode: "replay_terminal" });
    expect(staleExecutionDecision("executing", new Date(0), new Date(15 * 60_000))).toMatchObject({ state: "unknown", reasonCode: "stale_execution_unresolved" });
  });
  it("acquires the project lock before proposal lock/checks", () => {
    expect(governorLockOrder(7, "p")).toEqual(["project:7", "proposal:p"]);
  });
});