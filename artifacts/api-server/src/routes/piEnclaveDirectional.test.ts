// ─── piEnclaveDirectional.test.ts ────────────────────────────────────────────
//
// WHAT THIS PROVES
// ────────────────
// isEnclave() enforces a strict directional trust pair, not just subnet
// membership.  The check requires EXACTLY:
//
//   remote === 10.0.0.1 (Pi initiates)
//   local  === 10.0.0.2 (Hub receives on crossover interface)
//
// and denies:
//   • Reversed direction (Hub→Pi: remote=10.0.0.2 / local=10.0.0.1)
//   • Pi remote but WiFi local (remote=10.0.0.1 / local=192.168.1.1)
//   • LAN peer with correct local (remote=192.168.1.5 / local=10.0.0.2)
//   • Self-connection (remote=10.0.0.1 / local=10.0.0.1)
//
// Loopback (127.0.0.1) is accepted in NODE_ENV=test (ENCLAVE_ALLOW_LOOPBACK).
//
// MOCKING STRATEGY
// ────────────────
// @workspace/db mocked to satisfy the import-time tableReadyPromise.
// _testIsEnclave is a thin re-export of the module-private isEnclave() fn.
// Request objects are plain objects with the relevant socket fields.
//
// No Express server is required — the function is tested as a pure unit.

import { describe, it, expect, vi } from "vitest";

// ── @workspace/db mock ───────────────────────────────────────────────────────
vi.mock("@workspace/db", () => {
  const pool = {
    query:   vi.fn(async () => ({ rows: [] })),
    connect: vi.fn(async () => ({
      query:   vi.fn(async () => ({ rows: [] })),
      release: vi.fn(),
    })),
  };
  return {
    pool,
    db: { execute: vi.fn(async () => ({ rows: [] })) },
  };
});

// ── ../middleware/security.js mock ────────────────────────────────────────────
vi.mock("../middleware/security.js", () => ({
  requireAuth:        (_req: any, _res: any, next: any) => next(),
  requireSuperAdmin:  (_req: any, _res: any, next: any) => next(),
  requireAdmin:       (_req: any, _res: any, next: any) => next(),
  requireKojie:       (_req: any, _res: any, next: any) => next(),
  requireActionToken: (_action: string) => (_req: any, _res: any, next: any) => next(),
  optionalAuth:       (_req: any, _res: any, next: any) => next(),
  isAdmin:            () => false,
  generateToken:      () => "",
  verifyToken:        () => null,
}));

// SESSION_SECRET must be set before pi-enclave module loads
process.env.SESSION_SECRET = "directional-enclave-test-9914";

import { _testIsEnclave as isEnclave } from "./pi-enclave.js";

// ── Request factory ───────────────────────────────────────────────────────────
// Only the fields that getClientIp / getLocalIp read are needed.
function mockReq(remoteAddress: string, localAddress: string): any {
  return { socket: { remoteAddress, localAddress } };
}

// ═══════════════════════════════════════════════════════════════════════════════
// Test suite
// ═══════════════════════════════════════════════════════════════════════════════

describe("isEnclave — strict directional trust pair", () => {

  it("D0 — ACCEPT: Pi(10.0.0.1) remote → Hub(10.0.0.2) local (correct crossover direction)", () => {
    expect(isEnclave(mockReq("10.0.0.1", "10.0.0.2"))).toBe(true);
  });

  it("D1 — DENY: reversed Hub(10.0.0.2) remote → Pi(10.0.0.1) local", () => {
    expect(isEnclave(mockReq("10.0.0.2", "10.0.0.1")),
      "reversed direction must be denied").toBe(false);
  });

  it("D2 — DENY: Pi remote (10.0.0.1) but Hub listening on WiFi local (192.168.1.1), not crossover interface", () => {
    expect(isEnclave(mockReq("10.0.0.1", "192.168.1.1")),
      "WiFi/LAN local interface must be denied even when remote matches Pi IP").toBe(false);
  });

  it("D3 — DENY: LAN peer (192.168.1.5) remote but correct Hub local (10.0.0.2)", () => {
    expect(isEnclave(mockReq("192.168.1.5", "10.0.0.2")),
      "non-Pi remote must be denied even when local matches Hub IP").toBe(false);
  });

  it("D4 — DENY: same-IP self-connection (10.0.0.1 → 10.0.0.1) is impossible on crossover wire", () => {
    expect(isEnclave(mockReq("10.0.0.1", "10.0.0.1")),
      "same IP on both ends must be denied").toBe(false);
  });

  it("D5 — ACCEPT: loopback (127.0.0.1 → 127.0.0.1) is allowed in NODE_ENV=test for local dev", () => {
    // ENCLAVE_ALLOW_LOOPBACK is enabled by default when NODE_ENV=test.
    expect(isEnclave(mockReq("127.0.0.1", "127.0.0.1")),
      "loopback must be accepted in test mode").toBe(true);
  });

  it("D6 — DENY: non-enclave subnet (10.10.10.1 → 10.10.10.2) is rejected even on /30", () => {
    expect(isEnclave(mockReq("10.10.10.1", "10.10.10.2")),
      "non-crossover subnet must be denied").toBe(false);
  });

});
