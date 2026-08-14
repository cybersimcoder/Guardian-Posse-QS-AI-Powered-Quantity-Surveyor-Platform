import { describe, it, expect, vi } from "vitest";
import express from "express";

vi.mock("./enclaveBootstrap.js", () => ({}));
vi.mock("./routes.js", () => ({
  buildEnclaveRouter: vi.fn(() => express.Router()),
}));
vi.mock("./egressGuard.js", () => ({
  installEgressGuard:  vi.fn(),
  setEgressDenialSink: vi.fn(),
  getEgressStats:      vi.fn(() => ({ denied: 0, allowed: 0 })),
}));
vi.mock("./config.js", () => ({
  isEnclaveOffline: vi.fn(() => false),
  enclaveAllowlist: vi.fn(() => []),
  enclaveInfo:      vi.fn(() => ({ offline: false, allowlist: [], node: "test" })),
}));
vi.mock("./monitor.js", () => ({
  runMonitor: vi.fn(),
}));
vi.mock("./posture.js", () => ({
  renderPostureHtml: vi.fn(() => "<html>posture</html>"),
}));

describe("enclave server — module integrity", () => {
  it("loads the enclave server module and exports an express app", async () => {
    const mod = await import("./server.js");
    expect(mod.default).toBeDefined();
  });
});
