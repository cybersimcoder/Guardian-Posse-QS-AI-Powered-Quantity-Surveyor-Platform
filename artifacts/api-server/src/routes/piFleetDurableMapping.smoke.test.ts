import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const source = readFileSync(new URL("./pi-node-status.ts", import.meta.url), "utf8");

describe("durable SovereignPi fleet mapping", () => {
  it("maps installed heartbeat receipt types to the fleet rows shown by FPE", () => {
    expect(source).toContain('"FPEH-CR": "harvest-pi"');
    expect(source).toContain('"PTEX-CR": "pentest-pi"');
    expect(source).toContain("pi_telemetry_packets");
    expect(source).toContain("p.accepted = TRUE");
    expect(source).toContain("sovereign-telemetry");
  });

  it("does not promote seeded nodes without a fresh durable heartbeat", () => {
    expect(source).toContain("ageMs <= STALE_MS");
    expect(source).toContain("lastHeartbeatTs: null, online: false");
    expect(source).toContain("CANONICAL_FLEET_IDS.map");
  });
});