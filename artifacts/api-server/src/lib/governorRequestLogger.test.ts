import { describe, expect, it, vi } from "vitest";
import { ensureGovernorRequestLogger } from "./governorRequestLogger.js";

describe("Governor standalone request logger", () => {
  it("keeps dependency failures observable without exposing query parameters", () => {
    const write = vi.spyOn(process.stderr, "write").mockReturnValue(true);
    try {
      const req: any = {}; const next = vi.fn();
      ensureGovernorRequestLogger(req, {} as any, next);
      const cause = Object.assign(new Error("private SQL parameters"), { code: "42703" });
      req.log.error(new Error("private proposal payload", { cause }), "guardian proposal listing failed");
      const logged = JSON.parse(String(write.mock.calls[0][0]));
      expect(logged.code).toBe("42703");
      expect(JSON.stringify(logged)).not.toContain("private");
      expect(next).toHaveBeenCalledOnce();
    } finally { write.mockRestore(); }
  });
  it("preserves a host's real request logger", () => {
    const log = { error: vi.fn() }; const req: any = { log };
    ensureGovernorRequestLogger(req, {} as any, vi.fn());
    expect(req.log).toBe(log);
  });
});
