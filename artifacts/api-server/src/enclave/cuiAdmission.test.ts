import { afterEach, describe, expect, it, vi } from "vitest";
import { requireQualifiedCuiAdmission } from "./cuiAdmission.js";
import type { Request, Response } from "express";
afterEach(() => vi.unstubAllEnvs());
describe("CUI admission before parsing", () => {
  it.each(["POST", "GET", "DELETE"])("denies unqualified %s without calling body handling", method => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("CUI_TEST_ENCLAVE", "true");
    const json = vi.fn(), next = vi.fn(), status = vi.fn(() => ({ json }));
    requireQualifiedCuiAdmission({ method, path: "/documents" } as Request, { status } as unknown as Response, next);
    expect(next).not.toHaveBeenCalled();
    expect(status).toHaveBeenCalledWith(423);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ cuiTransferAllowed: false }));
  });
  it("allows only status to reach guarded process/mTLS observation, never custody records", () => {
    vi.stubEnv("NODE_ENV", "production");
    const next = vi.fn();
    requireQualifiedCuiAdmission({ method: "GET", path: "/status" } as Request, {} as Response, next);
    expect(next).toHaveBeenCalledOnce();
  });
});
