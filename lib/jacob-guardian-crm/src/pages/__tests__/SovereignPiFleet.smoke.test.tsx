/**
 * Module-integrity smoke test — guardian-crm SovereignPiFleet
 * Page uses fetch/useEffect/Clerk — module-integrity-only to avoid live calls.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

describe("guardian-crm SovereignPiFleet — module integrity", () => {
  it("exports a default component without import-time crash", async () => {
    const mod = await import("../SovereignPiFleet");
    expect(typeof mod.default).toBe("function");
  });

  it("separates owner-bound signed receipts from legacy shared-bearer beacons", () => {
    const source = readFileSync(resolve(process.cwd(), "src/pages/SovereignPiFleet.tsx"), "utf8");
    expect(source).toContain("SovereignPi Operational Presence");
    expect(source).toContain("legacy shared-bearer heartbeats");
    expect(source).toContain("not node-signed identity or attestation evidence");
    expect(source).toContain("/api/telemetry/signed-fleet/mine");
    expect(source).toContain("lastReceivedAt");
    expect(source).toContain("lastIssuedAt");
    expect(source).toContain("Retry signed receipts");
    expect(source).toContain("Stale receipt / freshness gap");
  });
});
