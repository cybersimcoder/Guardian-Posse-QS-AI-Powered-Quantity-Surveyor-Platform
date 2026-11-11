import { afterEach, describe, expect, it, vi } from "vitest";
import { requireSpiderclawLocalRuntime } from "./spiderclawLocalRuntime.js";
afterEach(() => vi.unstubAllEnvs());
describe("SpiderClaw execution host gate", () => {
  it("refuses cloud execution even when the caller supplies a local-looking header", () => {
    vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "");
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() }; const next = vi.fn();
    requireSpiderclawLocalRuntime({ headers: { "x-local": "1" } } as any, res as any, next);
    expect(res.status).toHaveBeenCalledWith(503); expect(next).not.toHaveBeenCalled();
  });
  it("requires explicit installed-host configuration", () => {
    vi.stubEnv("SPIDERCLAW_LOCAL_COMMANDS", "1");
    const next = vi.fn(); requireSpiderclawLocalRuntime({} as any, {} as any, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
