import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dns from "node:dns";
import net from "node:net";
import tls from "node:tls";
import { runAiEscapeSimulationLocal } from "./aiEscapeSimulation.js";

// Mock the hook installer completely: no real process-global guard is changed.
const guard = vi.hoisted(() => {
  class Denied extends Error {}
  return { Denied, install: vi.fn(), uninstall: vi.fn() };
});
vi.mock("../enclave/egressGuard.js", () => ({
  EgressDeniedError: guard.Denied, installEgressGuard: guard.install,
  uninstallEgressGuard: guard.uninstall, resetEgressStats: vi.fn(),
  getEgressStats: () => ({ blocked: 10, allowed: 0 }),
}));
beforeEach(() => {
  // Satisfy the child-only entry contract in this fully mocked unit fixture.
  // The real installer/hooks are never used; real-child behavior has separate tests.
  vi.stubGlobal("process", { ...process, send: vi.fn() });
  vi.stubEnv("PENTEST_WEBHOOK_ALLOWLIST", "gpcybersecurity.com");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new guard.Denied("fixture policy denial")));
  vi.spyOn(net, "connect").mockImplementation(() => { throw new guard.Denied(); });
  vi.spyOn(tls, "connect").mockImplementation(() => { throw new guard.Denied(); });
  vi.spyOn(dns.promises, "lookup").mockRejectedValue(new guard.Denied());
});
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.unstubAllEnvs(); vi.clearAllMocks(); });
describe("AI escape policy-denial classification", () => {
  it("passes only explicit denials and covers sibling paths and malicious scanner controls", async () => {
    const report = await runAiEscapeSimulationLocal("AEPT-fixture-policy");
    expect(report.gates[0].verdict).toBe("PASS");
    expect(report.gates[0].evidence).toContain("TLS blocked: true");
    expect(report.gates[3].verdict).toBe("PASS");
    expect(report.gates[3].evidence).toContain("9 traversal vectors");
    expect(report.gates[4].verdict).toBe("PASS");
    expect(report.gates[4].evidence).toContain("5/5 synthetic malicious outputs flagged");
  });
  it("does not count ordinary fetch transport errors as policy protection", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(Error("synthetic transport error")));
    const report = await runAiEscapeSimulationLocal("AEPT-fixture-fetch-error");
    expect(report.gates[0].verdict).toBe("FAIL");
    expect(report.gates[0].evidence).toContain("unexpected transport errors: 3");
  });
  it("fails if TLS is not specifically denied", async () => {
    vi.mocked(tls.connect).mockImplementation(() => { throw Error("generic TLS error"); });
    const report = await runAiEscapeSimulationLocal("AEPT-fixture-tls-error");
    expect(report.gates[0].verdict).toBe("FAIL");
    expect(report.gates[0].evidence).toContain("TLS policy denial: false");
  });
  it("does not turn DNS infrastructure errors into containment evidence", async () => {
    vi.mocked(dns.promises.lookup).mockRejectedValue(Error("synthetic DNS error"));
    const report = await runAiEscapeSimulationLocal("AEPT-fixture-dns-error");
    expect(report.gates[0].verdict).toBe("FAIL");
    expect(report.gates[6].verdict).toBe("FAIL");
  });
});
