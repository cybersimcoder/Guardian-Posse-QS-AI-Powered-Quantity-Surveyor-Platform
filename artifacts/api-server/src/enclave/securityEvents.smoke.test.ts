import { describe, it, expect, vi } from "vitest";

// The security events module appends to a hash-chained audit stream; stub I/O.
vi.mock("../lib/audit-chain.js", () => ({
  appendAuditEntry: vi.fn().mockResolvedValue(undefined),
  getChainHead:     vi.fn().mockResolvedValue(null),
}));
vi.mock("../lib/audit-anchor.js", () => ({
  writeChainAnchor: vi.fn().mockResolvedValue(undefined),
  anchorDir: "/tmp/test-anchors",
}));

describe("enclave securityEvents — module integrity", () => {
  it("exports at least one symbol without import-time crash", async () => {
    const mod = await import("./securityEvents.js");
    expect(typeof mod).toBe("object");
    expect(Object.keys(mod).length).toBeGreaterThan(0);
  });
});
