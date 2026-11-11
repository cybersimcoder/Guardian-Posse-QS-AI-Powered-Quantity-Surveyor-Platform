import { webcrypto } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import {
  approvalBlockers, canonicalRequest, digestRequest, recordDecision, rehearsalReport,
  requests, sandboxEnabled, SCENARIO_START,
} from "./model";

beforeAll(() => { Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true }); });
const hash = "a".repeat(64);
function decisionInput(overrides = {}) {
  return { request: requests[0], choice: "approve" as const, reason: "Reviewed synthetic outbox evidence.",
    reviewedDigest: hash, currentDigest: hash, scenarioAt: SCENARIO_START, decisions: [], ...overrides };
}
describe("sandbox gate", () => {
  it.each([[true, "1", true], [true, undefined, false], [true, "true", false], [false, "1", false], [false, undefined, false]])(
    "DEV %s / flag %s => %s", (dev, flag, enabled) => expect(sandboxEnabled(dev as boolean, flag as string | undefined)).toBe(enabled));
});
describe("review bindings and truth scope", () => {
  it("uses unique synthetic requests and explicit missing-evidence cases", () => {
    expect(new Set(requests.map(r => r.id)).size).toBe(4);
    expect(requests.every(r => r.source === "fixture")).toBe(true);
    expect(approvalBlockers(requests[0], SCENARIO_START)).toEqual([]);
    expect(approvalBlockers(requests[1], SCENARIO_START)).toContain("Required evidence is missing");
    expect(approvalBlockers(requests[2], SCENARIO_START)).toContain("No validated kernel result");
  });
  it.each(["approve", "reject", "request-evidence"] as const)("records %s without execution authority", choice => {
    expect(recordDecision(decisionInput({ choice }))).toMatchObject({
      source: "fixture", authority: "none", executionAuthorized: false, choice,
      reviewer: "fixture-reviewer-not-authenticated",
    });
  });
  it("requires a reason and enforces the bound", () => {
    for (const reason of ["", "short", " ".repeat(30), "x".repeat(501)])
      expect(() => recordDecision(decisionInput({ reason }))).toThrow(/10–500/);
  });
  it("rejects changed, missing or malformed request digests", () => {
    for (const reviewedDigest of ["", "not-a-hash", "b".repeat(64)])
      expect(() => recordDecision(decisionInput({ reviewedDigest }))).toThrow(/changed|unavailable/);
  });
  it("rejects duplicate decisions", () => {
    const first = recordDecision(decisionInput());
    expect(() => recordDecision(decisionInput({ decisions: [first] }))).toThrow(/already/);
  });
  it("blocks missing evidence, stale and invalid clocks", () => {
    for (const request of requests.slice(1))
      expect(() => recordDecision(decisionInput({ request }))).toThrow(/blocked/);
    expect(() => recordDecision(decisionInput({ scenarioAt: requests[0].expiresAt }))).toThrow(/blocked/);
    expect(() => recordDecision(decisionInput({ scenarioAt: "invalid" }))).toThrow(/clock/);
  });
  it("allows requesting evidence or rejection even when approval is blocked", () => {
    for (const choice of ["request-evidence", "reject"])
      expect(recordDecision(decisionInput({ request: requests[1], choice })).executionAuthorized).toBe(false);
  });
  it("rejects unsupported source and decisions", () => {
    expect(() => recordDecision(decisionInput({ request: { ...requests[0], source: "live" } }))).toThrow(/synthetic/);
    expect(() => recordDecision(decisionInput({ choice: "execute" }))).toThrow(/Unsupported/);
  });
  it("binds all request metadata and evidence in a deterministic digest", async () => {
    expect(await digestRequest(requests[0])).toMatch(/^[a-f0-9]{64}$/);
    const original = await digestRequest(requests[0]);
    expect(await digestRequest(JSON.parse(canonicalRequest(requests[0])))).toBe(original);
    for (const changed of [
      { ...requests[0], target: "different target" }, { ...requests[0], policy: "other-policy" },
      { ...requests[0], expiresAt: "2026-11-01T00:00:00Z" }, { ...requests[0], evidence: [] },
    ]) expect(await digestRequest(changed)).not.toBe(original);
  });
  it("exports a non-authoritative, explicitly synthetic report", () => {
    const report = rehearsalReport([recordDecision(decisionInput())], SCENARIO_START);
    expect(report).toMatchObject({
      schema: "gp.lsoa.oversight-rehearsal.v1", executionAuthorized: false,
      kernelChecked: false, nativeHardwareVerified: false, authority: "none",
      persistence: "memory-only-reset-on-reload",
    });
    expect(JSON.stringify(report)).not.toContain("Bearer");
  });
});
