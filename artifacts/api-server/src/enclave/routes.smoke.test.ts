import { describe, it, expect, vi } from "vitest";
import express from "express";

vi.mock("../middleware/security.js", () => ({
  auditMiddleware: vi.fn((_req: any, _res: any, next: any) => next()),
}));
vi.mock("../routes/health.js", () => ({ default: express.Router() }));
vi.mock("../routes/verigate.js", () => ({ default: express.Router() }));
vi.mock("../routes/audit.js",    () => ({ default: express.Router() }));

describe("enclave routes — module integrity", () => {
  it("buildEnclaveRouter exports a callable and returns an Express IRouter", async () => {
    const mod = await import("./routes.js");
    expect(typeof mod.buildEnclaveRouter).toBe("function");
    const router = mod.buildEnclaveRouter();
    expect(typeof router).toBe("function"); // Express Router IS a function
  });
});
