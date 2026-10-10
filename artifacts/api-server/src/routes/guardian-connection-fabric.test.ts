import { describe, expect, it, vi } from "vitest";
import express from "express";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
vi.mock("../services/guardianFabricBootstrap.js", () => ({
  ensureGuardianFabricReady: vi.fn().mockRejectedValue(new Error("Synthetic store unavailable")),
}));
import router, { deriveGuardianFabricStatus } from "./guardian-connection-fabric.js";
import { ensureGuardianFabricReady } from "../services/guardianFabricBootstrap.js";

const now = new Date("2026-02-01T12:00:00.000Z");
const digest = "a".repeat(64);
const key = { active: true, revokedAt: null, expiresAt: new Date("2026-03-01T00:00:00.000Z"), keyId: "partner-key-1", fingerprint: digest };
const pinnedConnection = (overrides: Record<string, unknown> = {}) => ({
  state: "ENROLLED",
  manifestDigest: digest,
  pinnedManifestDigest: digest,
  pinnedKeyFingerprint: digest,
  keyId: key.keyId,
  discoveryError: null,
  lastAckAt: null,
  lastSignedExchangeAt: null,
  ...overrides,
});

describe("Guardian Fabric derived connection status", () => {
  it("keeps discovery, enrolment, pending, unknown, stale, and connected facts distinct", () => {
    expect(deriveGuardianFabricStatus({ connection: { state: "DISCOVERED" }, pendingCount: 0, unknownCount: 0, now }).state).toBe("DISCOVERED");
    expect(deriveGuardianFabricStatus({ connection: { manifestDigest: digest }, key, pendingCount: 0, unknownCount: 0, now }).state).toBe("ENROLLED");
    expect(deriveGuardianFabricStatus({ connection: pinnedConnection(), key, pendingCount: 1, unknownCount: 0, now }).state).toBe("ENROLLED");
    expect(deriveGuardianFabricStatus({ connection: pinnedConnection(), key, pendingCount: 0, unknownCount: 1, now }).state).toBe("DEGRADED");
    expect(deriveGuardianFabricStatus({ connection: pinnedConnection({ lastAckAt: new Date(now.getTime() - 24 * 60 * 60_000 - 1) }), key, pendingCount: 0, unknownCount: 0, now }).state).toBe("STALE");
    expect(deriveGuardianFabricStatus({ connection: pinnedConnection({ lastAckAt: now }), key, pendingCount: 0, unknownCount: 0, now }).state).toBe("CONNECTED");
  });

  it("never treats ACK_PENDING as a connected exchange", () => {
    const result = deriveGuardianFabricStatus({
      connection: pinnedConnection({ lastAckAt: now }),
      key,
      pendingCount: 1,
      unknownCount: 0,
      now,
    });
    expect(result).toMatchObject({ state: "ENROLLED", nextOperatorAction: "await or poll the signed acknowledgement" });
  });

  it("prioritizes revoked keys and incompatible discovery contracts", () => {
    expect(deriveGuardianFabricStatus({
      connection: pinnedConnection(),
      key: { ...key, revokedAt: now, active: false },
      pendingCount: 0,
      unknownCount: 0,
      now,
    }).state).toBe("REVOKED");
    expect(deriveGuardianFabricStatus({
      connection: pinnedConnection({ state: "INCOMPATIBLE", discoveryError: "HTTP 404" }),
      key,
      pendingCount: 0,
      unknownCount: 0,
      now,
    }).state).toBe("INCOMPATIBLE");
  });
});

describe("Guardian Fabric readiness scope", () => {
  it("fails closed on its own routes without blocking a later Forward Plans route", async () => {
    vi.mocked(ensureGuardianFabricReady).mockRejectedValue(new Error("Synthetic store unavailable"));
    const app = express();
    app.use(router);
    app.get("/fpe/baseline-studio/baselines", (_req, res) => res.json({ reachedForwardPlans: true }));
    const server = createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
    try {
      const own = await fetch(`${base}/guardian-fabric/v1/manifest`);
      expect(own.status).toBe(503);
      expect(await own.json()).toEqual({ error: "guardian_fabric_store_unavailable" });
      const fpe = await fetch(`${base}/fpe/baseline-studio/baselines`);
      expect(fpe.status).toBe(200);
      expect(await fpe.json()).toEqual({ reachedForwardPlans: true });
    } finally {
      server.closeAllConnections();
      await new Promise<void>((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
    }
  });
});