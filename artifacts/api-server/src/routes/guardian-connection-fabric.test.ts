import { describe, expect, it } from "vitest";
import { deriveGuardianFabricStatus } from "./guardian-connection-fabric.js";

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