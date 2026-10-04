/**
 * FAM-FSO Fleet Sovereign Operations — module integrity smoke test
 * GP-#2040–#2049 · GP-NP-115
 */
import { describe, it, expect, vi } from "vitest";

// Invoke only the computation handler with synthetic fixtures. This is not
// live authentication, cryptographic qualification or equipment acceptance.
async function evaluate(path: string, body: object) {
  const { fleetOpsRouter } = await import("./fleet-ops.js");
  let output: Record<string, unknown> = {};
  const res = {
    json: vi.fn((value: Record<string, unknown>) => { output = value; return res; }),
    status: vi.fn(() => res),
  };
  fleetOpsRouter.stack[0].handle({}, res, () => {});
  const route = fleetOpsRouter.stack.find(layer => layer.route?.path === path);
  route.route.stack.at(-1).handle({ body }, res, () => {});
  return output;
}

describe("fleet-ops route — module integrity", () => {
  it("exports a callable (Router)", async () => {
    const mod = await import("./fleet-ops.js");
    expect(typeof mod.fleetOpsRouter).toBe("function");
    expect(mod.fleetOpsRouter.stack).toBeDefined();
    // Confirm all 10 FAM-FSO paths are registered
    const paths: string[] = mod.fleetOpsRouter.stack
      .map((layer: { route?: { path?: string } }) => layer.route?.path)
      .filter(Boolean);
    const expected = [
      "/status",
      "/health-attest",
      "/delta-deploy",
      "/mission-broadcast",
      "/compliance-quorum",
      "/rollback",
      "/pq-key-rotate",
      "/firmware-attest",
      "/governance-gate",
      "/egress-control",
      "/quantum-seal",
    ];
    for (const p of expected) {
      expect(paths).toContain(p);
    }
  });
  it("a blocked fixture gate remains synthetic and never grants production readiness", async () => {
    const result = await evaluate("/governance-gate", {
      gateId: "fixture-gate", policyVersion: "v2.4.1",
      nodeCheckins: [{ nodeId: "fixture-node", policyHash: "gp-policy:v2.4.1" }],
    });
    expect(result.ok).toBe(true);
    expect(result.gatePass).toBe(false);
    expect(result.deviatingCount).toBe(1);
    expect(result.evidenceScope).toBe("synthetic-in-memory-simulation");
    expect(result.hardwareVerified).toBe(false);
    expect(result.effectVerified).toBe(false);
    expect(result.productionReady).toBe(false);
  });
  it("a supplied egress deny decision is not verified firewall enforcement", async () => {
    const result = await evaluate("/egress-control", {
      policyId: "fixture-policy", allowedDestinations: ["fixture.internal"],
      nodeEgressRequests: [{ nodeId: "fixture-node", destination: "other.internal" }],
    });
    expect(result.blockedCount).toBe(1);
    expect(result.effectVerified).toBe(false);
  });
  it("the snapshot algorithm identifies the hash-only simulation honestly", async () => {
    const result = await evaluate("/quantum-seal", { sealId: "fixture-seal", includeNodes: ["fixture-node"] });
    expect(result.algorithm).toBe("SHA-384 simulation tag (not ML-KEM-768)");
    expect(result.mlKemExecuted).toBe(false);
    expect(result.productionReady).toBe(false);
  });
});
