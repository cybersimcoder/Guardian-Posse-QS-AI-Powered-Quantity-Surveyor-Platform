import { describe, expect, it, vi } from "vitest";
vi.mock("../lib/guardianPosseRelay.js", () => ({
  relayState: { relayId: null }, isRelayTransportConnected: () => false,
}));
import { qualifyEngineeringReceiver } from "./gpEngineeringReceiverQualification.js";
import type { GpReadResult } from "./gpRelayReadClient.js";
const now = Date.parse("2026-10-23T12:00:00Z");
const context = { transportConnected: true, pinnedRelayId: "fixture-relay", liveRelayId: "fixture-relay",
  evidenceBindingMatches: true, tenantId: "fixture-tenant" };
const descriptor = {
  contractVersion: "gp-engineering-evidence/v1", origin: "https://gpcybersecurity.com",
  intakePath: "/api/relay/engineering-evidence/v1", authentication: "hmac-sha256-body-v1",
  replayProtection: "durable-nonce", dataPolicy: "hash-only",
  custody: "retained-receipt-and-idempotent-readback", relayId: "fixture-relay",
  tenantId: "fixture-tenant", projectIds: [7], enabled: true,
};
const response = (engineeringEvidenceReceiver: unknown = descriptor, generatedAt = new Date(now).toISOString()): GpReadResult => ({
  ok: true, status: 200, body: { contractVersion: "gp-readonly-v2", service: "security-capabilities",
    tenantId: "fixture-tenant", generatedAt, readOnly: true, data: { engineeringEvidenceReceiver } },
});
const run = (result = response(), ctx = context) => qualifyEngineeringReceiver(7, {
  now, context: ctx, read: async () => result,
});
describe("GP engineering receiver qualification", () => {
  it("never turns even a complete signed descriptor into custody or action authority", async () => {
    const report = await run();
    expect(report).toMatchObject({ state: "CONTRACT_CONFIRMED_AWAITING_CUSTODY", qualified: false,
      evidenceShared: false, decisionAdmission: "NOT_AUTHORIZED" });
    expect(report.checks.find(check => check.id === "custody")?.status).toBe("NOT_RUN");
  });
  it("preserves the protocol-upgrade blocker without pretending to send evidence", async () => {
    const report = await run({ ok: false, status: 503, body: { error: "gp_relay_receiver_upgrade_required",
      origin: "configuration", endpoint: "security-capabilities", readOnly: true } });
    expect(report.state).toBe("BLOCKED");
    expect(report.checks.find(check => check.id === "capabilities")?.detail).toBe("gp_relay_receiver_upgrade_required (HTTP 503)");
    expect(report.checks.find(check => check.id === "contract")?.status).toBe("NOT_RUN");
  });
  it.each([
    { ...descriptor, origin: "https://attacker.example" },
    { ...descriptor, intakePath: "/different/path" },
    { ...descriptor, authentication: "shared-api-key" },
    { ...descriptor, dataPolicy: "raw-snapshots" },
    { ...descriptor, privateKey: "PRIVATE-FIXTURE-DO-NOT-RETAIN" },
    null,
  ])("rejects an altered or unadvertised contract without echoing its contents", async candidate => {
    const report = await run(response(candidate));
    expect(report.state).toBe("BLOCKED");
    expect(JSON.stringify(report)).not.toContain("PRIVATE-FIXTURE-DO-NOT-RETAIN");
  });
  it("does not borrow another relay, tenant, project grant or credential channel", async () => {
    for (const candidate of [
      { ...descriptor, projectIds: [8] }, { ...descriptor, relayId: "another-relay" },
      { ...descriptor, tenantId: "another-tenant" },
    ]) expect((await run(response(candidate))).state).toBe("BLOCKED");
    expect((await run(response(), { ...context, evidenceBindingMatches: false })).state).toBe("BLOCKED");
    expect((await run(response(), { ...context, liveRelayId: "replacement" })).state).toBe("BLOCKED");
    expect((await run(response(), { ...context, transportConnected: false })).state).toBe("BLOCKED");
  });
  it("rejects stale, future, invalid and legacy envelopes", async () => {
    for (const date of [new Date(now - 300_001).toISOString(), new Date(now + 60_001).toISOString(), "invalid"]) {
      expect((await run(response(descriptor, date))).state).toBe("BLOCKED");
    }
    expect((await run({ ok: true, status: 200, body: { online: true } })).state).toBe("BLOCKED");
  });
  it("retains an explicit unavailable result on read exceptions", async () => {
    const report = await qualifyEngineeringReceiver(7, { context, now, read: async () => { throw new Error("private failure"); } });
    expect(report.state).toBe("BLOCKED");
    expect(JSON.stringify(report)).not.toContain("private failure");
  });
});
