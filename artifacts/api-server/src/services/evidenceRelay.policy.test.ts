import { beforeEach, describe, expect, it, vi } from "vitest";
const fixture = vi.hoisted(() => ({ writes: new Map<string, string>(),
  relay: { relayId: "fixture-relay", registered: true, evidencePushed: 7, evidenceFailed: 2 } }));
vi.mock("../lib/guardianPosseRelay.js", () => ({ relayState: fixture.relay }));
vi.mock("node:fs", () => ({
  mkdirSync: vi.fn(),
  readFileSync: vi.fn((path: string) => fixture.writes.get(path) ?? "[]"),
  writeFileSync: vi.fn((path: string, value: string) => fixture.writes.set(path, value)),
}));
import { pushEvidenceBundle, readPushes } from "./evidenceRelay.js";

beforeEach(() => { fixture.writes.clear(); vi.restoreAllMocks(); });
describe("unqualified legacy bundle transport", () => {
  it("retains a local reference but never transmits private snapshots or counts receiver custody", async () => {
    const network = vi.spyOn(globalThis, "fetch");
    const result = await pushEvidenceBundle({ bundleId: "fixture", bundleHash: "a".repeat(64),
      captureCount: 1, postureScore: 30, snapshot: { raw: "PRIVATE-FIXTURE-NOT-TO-SEND" } });
    expect(result).toMatchObject({ ok: false, deliveryState: "LOCAL_ONLY", error: "bundle_receiver_contract_not_qualified" });
    expect(network).not.toHaveBeenCalled();
    expect(fixture.relay.evidencePushed).toBe(7);
    expect(fixture.relay.evidenceFailed).toBe(2);
    expect(readPushes()).toHaveLength(1);
    expect(JSON.stringify([...fixture.writes.values()])).not.toContain("PRIVATE-FIXTURE-NOT-TO-SEND");
  });
});
