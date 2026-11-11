import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
const f = vi.hoisted(() => ({
  query: vi.fn(), registry: vi.fn(), acceptance: vi.fn(),
  relay: { lastCheckin: null as Date | null }, connected: vi.fn(),
  transaction: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ pool: { query: f.query } }));
vi.mock("./pcm4CodebookAuthority.js", () => ({ withPcm4Authority: f.transaction }));
vi.mock("./pcm4CodebookRegistry.js", () => ({ pcm4CodebookRegistry: { status: f.registry } }));
vi.mock("./pcm4CodebookAcceptance.js", () => ({ pcm4CodebookAcceptanceRegistry: { status: f.acceptance } }));
vi.mock("../lib/guardianPosseRelay.js", () => ({ relayState: f.relay, isRelayTransportConnected: f.connected }));
import { catalogRuntimeReadiness } from "./catalogRuntimeReadiness.js";
import { GetCatalogRuntimeReadinessResponse } from "@workspace/api-zod";

beforeEach(() => {
  vi.useFakeTimers(); vi.setSystemTime(new Date("2026-10-13T02:00:00Z"));
  f.transaction.mockReset().mockImplementation((_name: string, operation: () => unknown) => operation());
  f.registry.mockReset().mockResolvedValue({ readiness: { codebookMode: "active_evaluation" },
    activeCodebook: { artifactDigest: "fixture-artifact" }, codebooks: [] });
  f.acceptance.mockReset().mockResolvedValue({ promotionEligible: true, records: [] });
  f.connected.mockReset().mockReturnValue(true);
  f.relay.lastCheckin = new Date(Date.now() - 1000);
  f.query.mockReset().mockImplementation(async ({ text }: { text: string }) =>
    text.includes("sovereign_package_runs") ? { rows: [] } : { rows: [{ count: 2 }] });
});
afterEach(() => vi.useRealTimers());
describe("authorized catalogue runtime evidence projection", () => {
  it("keeps current lifecycle, historical acknowledgements, transport and production acceptance separate", async () => {
    const status = await catalogRuntimeReadiness("owner@example.test", "clerk");
    expect(GetCatalogRuntimeReadinessResponse.parse(status)).toMatchObject({
      ownerEmail: "owner@example.test", authorityAvailable: true, acceptanceState: "eligible",
      transportConnected: true, verigateEvidenceState: "historical_acknowledgements",
      installedRuntimeState: "not_reported", productionAccepted: false,
    });
    expect(Date.parse(status.expiresAt) - Date.parse(status.observedAt)).toBe(60_000);
  });
  it("isolates owner histories and never joins a platform identity to cloud history by email", async () => {
    await catalogRuntimeReadiness("alice@example.test", "clerk");
    await catalogRuntimeReadiness("bob@example.test", "clerk");
    await catalogRuntimeReadiness("alice@example.test", "platform", "native-operator");
    const calls = f.query.mock.calls.map(([query]) => query).filter(q => q.text.includes("sovereign_package_runs"));
    expect(calls.map(q => q.values)).toEqual([["alice@example.test"], ["bob@example.test"], ["platform:native-operator"]]);
    expect(calls.every(q => q.text.includes("owner_scope=$1"))).toBe(true);
  });
  it("marks revoked current Codebooks revoked even if other historical acceptance exists", async () => {
    f.registry.mockResolvedValue({ readiness: { codebookMode: "revoked" }, activeCodebook: null,
      codebooks: [{ artifactDigest: "revoked-artifact" }] });
    const status = await catalogRuntimeReadiness("owner@example.test", "clerk");
    expect(f.acceptance).toHaveBeenCalledWith("revoked-artifact");
    expect(status.acceptanceState).toBe("revoked");
    expect(status.productionAccepted).toBe(false);
  });
  it("fails sources independently instead of hiding core evidence or inventing positive states", async () => {
    f.registry.mockRejectedValue(new Error("authority unavailable"));
    f.query.mockImplementation(async ({ text }: { text: string }) => {
      if (text.includes("sovereign_package_runs")) throw new Error("missing installation table");
      return { rows: [{ count: 2 }] };
    });
    const status = await catalogRuntimeReadiness("owner@example.test", "clerk");
    expect(status.authorityAvailable).toBe(false);
    expect(status.acceptanceState).toBe("unavailable");
    expect(status.installedRuntimeState).toBe("unavailable");
    expect(status.receiptBoundAcknowledgements).toBe(2);
    expect(status.sourceGaps.length).toBeGreaterThan(2);
  });
  it("does not retain positive lifecycle claims when the transaction fails during commit", async () => {
    f.transaction.mockImplementation(async (_name: string, operation: () => unknown) => {
      await operation(); throw new Error("fixture commit failure");
    });
    const status = await catalogRuntimeReadiness("owner@example.test", "clerk");
    expect(status).toMatchObject({ authorityAvailable: false, codebookMode: "unavailable", acceptanceState: "unavailable" });
    expect(status.receiptBoundAcknowledgements).toBe(2);
  });
  it("expires transport and distinguishes fresh recorded installs from stale history", async () => {
    f.relay.lastCheckin = new Date(Date.now() - 100_000);
    f.query.mockImplementation(async ({ text }: { text: string }) => text.includes("sovereign_package_runs")
      ? { rows: [{ updated_at: new Date(Date.now() - 400_000), state: "failed",
        receipt_json: { schema: "gp.sovereign-package-execution.receipt.v1" } }] }
      : { rows: [{ count: 0 }] });
    const stale = await catalogRuntimeReadiness("owner@example.test", "clerk");
    expect(stale.transportConnected).toBe(false);
    expect(stale.installedRuntimeState).toBe("stale");
    expect(stale.sourceGaps.join(" ")).toContain("Recorded installation outcome: failed");
    f.query.mockImplementation(async ({ text }: { text: string }) => text.includes("sovereign_package_runs")
      ? { rows: [{ updated_at: new Date(), state: "succeeded",
        receipt_json: { schema: "gp.sovereign-package-execution.receipt.v1" } }] }
      : { rows: [{ count: 0 }] });
    expect((await catalogRuntimeReadiness("owner@example.test", "clerk")).installedRuntimeState).toBe("historical_receipt");
  });
  it("rejects future or unrelated installation observations without making other sources disappear", async () => {
    f.query.mockImplementation(async ({ text }: { text: string }) => text.includes("sovereign_package_runs")
      ? { rows: [{ updated_at: new Date(Date.now() + 1000), receipt_json: { schema: "unrelated" } }] }
      : { rows: [{ count: 2 }] });
    const status = await catalogRuntimeReadiness("owner@example.test", "clerk");
    expect(status.installedRuntimeState).toBe("unavailable");
    expect(status.receiptBoundAcknowledgements).toBe(2);
  });
});
