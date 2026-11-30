import { describe, expect, it, vi } from "vitest";

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn().mockResolvedValue({ rows: [] }) },
}));
vi.mock("../middleware/security.js", () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import {
  CANONICAL_FLEET_ROLES,
  COMMISSIONING_STATES,
  csvReport,
  deriveCommissioningState,
  jsonReport,
} from "./pi-commissioning.js";

const packet = (receivedAt = new Date().toISOString(), payload: Record<string, unknown> = {}) => ({
  id: 12,
  reportedNodeId: "reported-node-do-not-promote",
  receivedAt,
  receiptType: "FPEH-CR",
  payload,
});

describe("SovereignPi commissioning contract", () => {
  it("keeps exactly the seven existing canonical fleet IDs and installer targets", () => {
    expect(CANONICAL_FLEET_ROLES).toHaveLength(7);
    expect(CANONICAL_FLEET_ROLES.map((role) => role.role)).toEqual([
      "harvest-pi", "hub-pi", "mint-pi", "pentest-pi",
      "pcmsignal-pi", "postquantum-pi", "cmmc-pi",
    ]);
    expect(CANONICAL_FLEET_ROLES.map((role) => role.installerTarget)).toEqual([
      "fpe-harvest-pi", "gp-hub-pi", "mint-pi", "pentest-pi-elite",
      "pcm-signal-pi", "postquantum-pi", "cmmc-pi",
    ]);
    expect(COMMISSIONING_STATES).toEqual([
      "NOT_COMMISSIONED", "INSTALLER_ISSUED", "TELEMETRY_ACCEPTED",
      "LIVE", "STALE", "ACTION_REQUIRED",
    ]);
  });

  it("derives the complete transition set from installer and accepted packet evidence", () => {
    const now = Date.now();
    expect(deriveCommissioningState({
      state: "NOT_COMMISSIONED", installer_issued_at: null,
      first_telemetry_at: null, last_receipt_id: null,
    }, null, now)).toBe("NOT_COMMISSIONED");
    expect(deriveCommissioningState({
      state: "NOT_COMMISSIONED", installer_issued_at: new Date().toISOString(),
      first_telemetry_at: null, last_receipt_id: null,
    }, null, now)).toBe("INSTALLER_ISSUED");
    expect(deriveCommissioningState({
      state: "INSTALLER_ISSUED", installer_issued_at: new Date().toISOString(),
      first_telemetry_at: null, last_receipt_id: null,
    }, packet(new Date(now).toISOString()), now)).toBe("TELEMETRY_ACCEPTED");
    expect(deriveCommissioningState({
      state: "TELEMETRY_ACCEPTED", installer_issued_at: null,
      first_telemetry_at: new Date(now - 1_000).toISOString(), last_receipt_id: 11,
    }, packet(new Date(now).toISOString()), now)).toBe("LIVE");
    expect(deriveCommissioningState({
      state: "LIVE", installer_issued_at: null,
      first_telemetry_at: new Date(now - 200_000).toISOString(), last_receipt_id: 11,
    }, packet(new Date(now - 200_000).toISOString()), now)).toBe("STALE");
    expect(deriveCommissioningState({
      state: "LIVE", installer_issued_at: null,
      first_telemetry_at: new Date(now - 1_000).toISOString(), last_receipt_id: 11,
    }, packet(new Date(now).toISOString(), { actionRequired: true }), now)).toBe("ACTION_REQUIRED");
  });

  it("keeps reports stable and free of packet payloads or installer secrets", () => {
    const roles = CANONICAL_FLEET_ROLES.map((role) => ({
      role: role.role,
      name: role.name,
      installerTarget: role.installerTarget,
      state: "NOT_COMMISSIONED" as const,
      installerIssuedAt: null,
      firstTelemetryAt: null,
      lastTelemetryAt: null,
      reportedNodeId: null,
      receiptType: role.receiptType,
      telemetryAccepted: false,
    }));
    const report = jsonReport(roles, []);
    expect(JSON.stringify(report)).toBe(JSON.stringify(jsonReport(roles, [])));
    expect(report).not.toHaveProperty("payload");
    expect(csvReport(roles)).toContain("role,name,installerTarget,state");
    expect(csvReport(roles)).toBe(csvReport(roles));
  });

  it("uses unique durable keys for idempotent events and never imports HCC command authority", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(
      new URL("./pi-commissioning.ts", import.meta.url), "utf8",
    ));
    expect(source).toMatch(/event_key\s+TEXT NOT NULL UNIQUE/);
    expect(source).toContain("ON CONFLICT (event_key) DO NOTHING");
    expect(source).toContain("ON CONFLICT (alert_key) DO NOTHING");
    expect(source).not.toContain('from "./hcc.js"');
  });

  it("puts every commissioning endpoint behind authenticated admin middleware", async () => {
    const source = await import("node:fs/promises").then((fs) => fs.readFile(
      new URL("./pi-commissioning.ts", import.meta.url), "utf8",
    ));
    const guard = /router\.use\("\/pi-commissioning",\s*requireAuth,\s*requireAdmin\)/.exec(source);
    expect(guard).not.toBeNull();
    const endpoints = [...source.matchAll(/router\.(?:get|post|put|patch|delete)\(\s*["']([^"']+)["']/g)];
    expect(endpoints.length).toBeGreaterThan(0);
    for (const endpoint of endpoints) {
      expect(endpoint[1]).toMatch(/^\/pi-commissioning(?:\/|$)/);
      expect(guard?.index).toBeLessThan(endpoint.index);
    }
    expect(source).toContain('router.get("/pi-commissioning/report"');
    expect(source).toContain('router.post("/pi-commissioning/health-sweep"');
  });
});