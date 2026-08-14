/**
 * hak5-rtos route — module integrity smoke test
 * Verifies: named export hak5RtosRouter is a callable Router.
 */
import { describe, it, expect, vi, beforeAll } from "vitest";

vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
  sql: Object.assign(
    (s: TemplateStringsArray, ...v: unknown[]) => ({ s, v }),
    { raw: (s: string) => ({ raw: s }) }
  ),
}));
vi.mock("../../middleware/security.js", () => ({
  requireAdmin: (_: unknown, __: unknown, next: () => void) => next(),
  requireAuth:  (_: unknown, __: unknown, next: () => void) => next(),
}));

let hak5RtosRouter: any;
beforeAll(async () => {
  const mod = await import("../hak5-rtos.js");
  hak5RtosRouter = mod.hak5RtosRouter ?? mod.default;
});

describe("hak5-rtos route — module integrity", () => {
  it("exports a callable Router (hak5RtosRouter)", () => {
    expect(typeof hak5RtosRouter).toBe("function");
  });

  it("has route handlers registered", () => {
    const stack = hak5RtosRouter?.stack ?? [];
    expect(stack.length).toBeGreaterThan(0);
  });
});
