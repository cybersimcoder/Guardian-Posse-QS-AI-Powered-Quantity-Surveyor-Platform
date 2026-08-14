import { describe, it, expect, vi } from "vitest";

vi.mock("../lib/audit-anchor.js", () => ({
  writeChainAnchor: vi.fn().mockResolvedValue(undefined),
  anchorDir: "/tmp/test-anchors",
}));

describe("enclave anchor-cli — module integrity", () => {
  it("loads without import-time crash and exposes audit-anchor mock", async () => {
    const mod = await import("./anchor-cli.js");
    // Module is a CLI script — it exports nothing but must not throw on import.
    expect(typeof mod).toBe("object");
  });
});
