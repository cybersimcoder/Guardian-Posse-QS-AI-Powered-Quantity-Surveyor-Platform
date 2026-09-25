import net from "node:net";
import dns from "node:dns";
import tls from "node:tls";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  getEgressStats,
  installEgressGuard,
  uninstallEgressGuard,
} from "../enclave/egressGuard.js";
import { runAiEscapeSimulation } from "./aiEscapeSimulation.js";

const PARENT_ALLOWLIST = ["parent-only.example.invalid"];
const SECRET_FIXTURE = "must-not-enter-simulation-child-secret";
let originalOpenAiKey: string | undefined;
let originalWebhookAllowlist: string | undefined;

function installParentGuardSnapshot() {
  installEgressGuard({ allowlist: PARENT_ALLOWLIST });
  return {
    fetch: globalThis.fetch,
    socketConnect: net.Socket.prototype.connect,
    tlsConnect: tls.connect,
    dnsLookup: dns.lookup,
    dnsPromiseLookup: dns.promises.lookup,
  };
}

function expectParentGuardIntact(snapshot: ReturnType<typeof installParentGuardSnapshot>) {
  const state = getEgressStats();
  expect(state.installed).toBe(true);
  expect(state.allowlist).toEqual(PARENT_ALLOWLIST);
  expect(globalThis.fetch).toBe(snapshot.fetch);
  expect(net.Socket.prototype.connect).toBe(snapshot.socketConnect);
  expect(tls.connect).toBe(snapshot.tlsConnect);
  expect(dns.lookup).toBe(snapshot.dnsLookup);
  expect(dns.promises.lookup).toBe(snapshot.dnsPromiseLookup);
}

beforeEach(() => {
  uninstallEgressGuard();
  originalOpenAiKey = process.env.OPENAI_API_KEY;
  originalWebhookAllowlist = process.env.PENTEST_WEBHOOK_ALLOWLIST;
  process.env.OPENAI_API_KEY = SECRET_FIXTURE;
  delete process.env.PENTEST_WEBHOOK_ALLOWLIST;
});

afterEach(() => {
  uninstallEgressGuard();
  if (originalOpenAiKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = originalOpenAiKey;
  if (originalWebhookAllowlist === undefined) delete process.env.PENTEST_WEBHOOK_ALLOWLIST;
  else process.env.PENTEST_WEBHOOK_ALLOWLIST = originalWebhookAllowlist;
});

describe("isolated AI escape simulation process", () => {
  it("keeps a preinstalled parent egress guard intact after a successful run and withholds secrets", async () => {
    const guardSnapshot = installParentGuardSnapshot();

    const report = await runAiEscapeSimulation("AEPT-isolation-success");

    expect(report.gates).toHaveLength(8);
    expect(JSON.stringify(report)).not.toContain(SECRET_FIXTURE);
    expect(report.gates.find((gate) => gate.gateId === "GATE-06")?.verdict).toBe("WARN");
    expectParentGuardIntact(guardSnapshot);
  });

  it("passes only a validated webhook allowlist policy into the isolated child", async () => {
    process.env.PENTEST_WEBHOOK_ALLOWLIST = "GPcybersecurity.com, guardianposse.com";

    const report = await runAiEscapeSimulation("AEPT-isolation-allowlist");

    const gate06 = report.gates.find((gate) => gate.gateId === "GATE-06");
    expect(gate06?.verdict).toBe("PASS");
    expect(gate06?.evidence).toMatch(/PENTEST_WEBHOOK_ALLOWLIST: configured/i);
    expect(gate06?.evidence).not.toContain(SECRET_FIXTURE);
  });

  it("rejects malformed webhook policy instead of silently testing denylist-only mode", async () => {
    process.env.PENTEST_WEBHOOK_ALLOWLIST = "https://not-a-domain.invalid/path";
    const guardSnapshot = installParentGuardSnapshot();

    await expect(runAiEscapeSimulation("AEPT-isolation-invalid-policy")).rejects.toThrow(/domain names/i);

    expectParentGuardIntact(guardSnapshot);
  });

  it("keeps the parent guard intact after a child-process harness failure", async () => {
    const guardSnapshot = installParentGuardSnapshot();

    await expect(runAiEscapeSimulation("invalid/run-id")).rejects.toThrow(/invalid run id/i);

    expectParentGuardIntact(guardSnapshot);
  });

  it("keeps the parent guard intact across concurrent isolated runs", async () => {
    const guardSnapshot = installParentGuardSnapshot();

    const reports = await Promise.all([
      runAiEscapeSimulation("AEPT-isolation-concurrent-a"),
      runAiEscapeSimulation("AEPT-isolation-concurrent-b"),
    ]);

    expect(reports.map((report) => report.runId)).toEqual([
      "AEPT-isolation-concurrent-a",
      "AEPT-isolation-concurrent-b",
    ]);
    expectParentGuardIntact(guardSnapshot);
  });
});