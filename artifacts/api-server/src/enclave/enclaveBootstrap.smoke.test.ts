import { describe, it, expect, vi } from "vitest";

vi.mock("./egressGuard.js", () => ({
  installEgressGuard:   vi.fn(),
  setEgressDenialSink:  vi.fn(),
  getEgressStats:       vi.fn(() => ({ denied: 0, allowed: 0 })),
}));
vi.mock("./config.js", () => ({
  isEnclaveOffline:  vi.fn(() => false),   // called as a function at module level
  enclaveAllowlist:  vi.fn(() => []),
  enclaveInfo:       vi.fn(() => ({ offline: false, allowlist: [], node: "test" })),
}));
vi.mock("./securityEvents.js", () => ({
  recordSecurityEvent: vi.fn().mockResolvedValue(undefined),
  securityStream:      vi.fn(() => "test-stream"),
}));
vi.mock("../lib/cryptoAttest.js", () => ({
  assertCryptoPolicy: vi.fn(),
  cryptoAttestation:  vi.fn(() => ({
    fipsModeRequested: false,
    fipsModeActive: false,
    cmvpValidated: false,
    opensslVersion: "OpenSSL 3.0.0",
  })),
}));

describe("enclave enclaveBootstrap — module integrity", () => {
  it("loads bootstrap module without import-time crash (offline=false path)", async () => {
    const mod = await import("./enclaveBootstrap.js");
    // Bootstrap is a side-effect-only module; it should load cleanly.
    expect(typeof mod).toBe("object");
  });
});
