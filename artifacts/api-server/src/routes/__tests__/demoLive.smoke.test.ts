/**
 * demo-live route — module integrity smoke test
 * Verifies: default export is a callable Router, key routes are registered.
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

let demoLiveRouter: any;
beforeAll(async () => {
  const mod = await import("../demo-live.js");
  demoLiveRouter = mod.default;
});

describe("demo-live route — module integrity", () => {
  it("exports a callable Router", () => {
    expect(typeof demoLiveRouter).toBe("function");
  });

  it("registers the /demo-live/start route", () => {
    const paths = (demoLiveRouter.stack ?? []).map((l: any) => l.route?.path ?? null);
    expect(paths).toContain("/demo-live/start");
  });

  it("registers the /demo-live/stats route", () => {
    const paths = (demoLiveRouter.stack ?? []).map((l: any) => l.route?.path ?? null);
    expect(paths).toContain("/demo-live/stats");
  });
});
