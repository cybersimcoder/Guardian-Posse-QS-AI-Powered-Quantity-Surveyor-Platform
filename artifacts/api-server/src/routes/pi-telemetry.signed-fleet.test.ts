import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { signedFleetHealthFacts, signedFleetStatus } from "./pi-telemetry.js";

const routeDir = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(routeDir, "../../../../");

describe("signed Pi fleet contract", () => {
  it("derives the latest node entry from active Ed25519 keys and same-key accepted verified receipts", () => {
    const source = fs.readFileSync(path.join(routeDir, "pi-telemetry.ts"), "utf8");
    const query = source.match(/async function sendSignedFleet[\s\S]*?\n\}/);
    expect(query).not.toBeNull();
    expect(query?.[0]).toContain('res.setHeader("Cache-Control", "private, no-store")');
    expect(query?.[0]).toContain("DISTINCT ON (k.node_id)");
    expect(query?.[0]).toContain("k.status = 'active' AND k.algorithm = 'Ed25519'");
    expect(query?.[0]).toContain("node_id = k.node_id");
    expect(query?.[0]).toContain("key_id = k.key_id");
    expect(query?.[0]).toContain("owner_id IS NOT DISTINCT FROM k.owner_id");
    expect(query?.[0]).toContain("ORDER BY k.node_id, p.received_at DESC NULLS LAST");
    expect(query?.[0]).toContain("accepted = TRUE");
    expect(query?.[0]).toContain("crypto_status = 'verified'");
    expect(query?.[0]).toContain("typeof payload.role === \"string\"");
    expect(query?.[0]).toContain("signedFleetHealthFacts(row.payload)");
    expect(query?.[0]).not.toContain("payload: row.payload");
    expect(query?.[0]).not.toContain("pi_telemetry_nodes");
    expect(query?.[0]).not.toContain("crypto_status = 'legacy'");
  });

  it("requires the admin gate and returns only bounded allowlisted health facts", () => {
    const source = fs.readFileSync(path.join(routeDir, "pi-telemetry.ts"), "utf8");
    const route = source.match(/router\.get\("\/telemetry\/signed-fleet"[\s\S]*?\n\}\);/);
    expect(route?.[0]).toContain("requirePiGlobalOperatorAdmin");
    expect(source).toContain('router.get("/telemetry/signed-fleet/mine", requirePiTelemetryOwner');
    expect(source).toContain('router.get("/telemetry/signed-fleet/global", requirePiGlobalOperatorAdmin');
    expect(signedFleetHealthFacts({
      health: { temperatureC: 45, secret: "not allowed", hostname: "node-a" },
      role: "sovereign",
      label: "Pi node",
      uptime: 120,
      memoryPercent: 80,
      diskPercent: 101,
      privateKey: "must not escape",
      veryLong: "x".repeat(500),
    })).toEqual({
      health: { temperatureC: 45, hostname: "node-a" },
      role: "sovereign",
      label: "Pi node",
      uptime: 120,
      memoryPercent: 80,
    });
    expect(signedFleetHealthFacts({ hostname: "x".repeat(500) }).hostname).toHaveLength(120);
    expect(signedFleetHealthFacts({ temperatureC: Number.POSITIVE_INFINITY })).toEqual({});
  });

  it("requires both recent server receipt and recent signed issue times for online status", () => {
    const capturedAt = new Date("2025-01-01T00:10:00.000Z");
    expect(signedFleetStatus("2025-01-01T00:07:30.000Z", capturedAt)).toBe("online");
    expect(signedFleetStatus("2025-01-01T00:07:29.999Z", capturedAt)).toBe("stale");
    expect(signedFleetStatus("2025-01-01T00:10:00.001Z", capturedAt)).toBe("stale");
    expect(signedFleetStatus(
      "2025-01-01T00:09:59.000Z",
      capturedAt,
      "2024-12-31T23:00:00.000Z",
    )).toBe("stale");
    expect(signedFleetStatus(
      "2025-01-01T00:09:59.000Z",
      capturedAt,
      "2025-01-01T00:07:29.999Z",
    )).toBe("stale");
    expect(signedFleetStatus("not-a-time", capturedAt)).toBe("stale");
    expect(signedFleetStatus(null, capturedAt)).toBe("enrolled");
  });

  it("uses signed issue time when reporting local signed-fleet status", () => {
    const source = fs.readFileSync(path.join(repoRoot, "scripts/offline/pi-fleet-local-report.sh"), "utf8");
    expect(source).toContain("p.issued_at");
    expect(source).toContain("p.issued_at >= NOW() - INTERVAL '150 seconds'");
    const route = fs.readFileSync(path.join(routeDir, "pi-telemetry.ts"), "utf8");
    expect(route).toContain('"/telemetry/hub-local/signed-fleet/mine"');
    expect(route).toContain("process.platform !== \"darwin\"");
    expect(route).toContain("local_hub_database_required");
    expect(route).toContain("GP_LOCAL_HUB_ID");
    expect(route).toContain("k.owner_id = $1");
  });
});
