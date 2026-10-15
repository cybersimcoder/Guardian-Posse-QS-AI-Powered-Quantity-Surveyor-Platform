import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Request, Response, NextFunction } from "express";

vi.mock("./security.js", () => ({
  requireAuth: vi.fn(), requireSuperAdmin: vi.fn(), requirePlatformSuperAdmin: vi.fn(),
  verifyPlatformToken: vi.fn(),
  requirePlatformAuth: (req: Request, res: Response, next: NextFunction) => {
    const role = req.headers.authorization?.replace("Bearer ", "");
    if (!["admin", "superAdmin", "viewer", "operator", "installation"].includes(role || "")) {
      res.status(401).json({ error: "platform_auth_required" }); return;
    }
    Object.assign(req, { platformRole: role, localOperator: role === "installation" });
    next();
  },
  requirePlatformAdmin: (req: Request, res: Response, next: NextFunction) =>
    ["admin", "superAdmin"].includes((req as any).platformRole)
      ? next() : res.status(403).json({ error: "platform_admin_required" }),
  isVerifiedLocalOperatorRequest: (req: Request) => (req as any).localOperator === true,
}));
import { handleOfflineNucleusAuth, isOfflineNucleusEnrollmentPath, requireLocalNucleusEnrollmentAccess } from "./offlineNucleusAuth.js";

const platform = Object.getOwnPropertyDescriptor(process, "platform")!;
const arch = Object.getOwnPropertyDescriptor(process, "arch")!;
beforeEach(() => {
  vi.stubEnv("GP_AUTH_MODE", "local");
  Object.defineProperty(process, "platform", { ...platform, value: "darwin" });
  Object.defineProperty(process, "arch", { ...arch, value: "arm64" });
});
afterEach(() => {
  Object.defineProperty(process, "platform", platform);
  Object.defineProperty(process, "arch", arch);
  vi.unstubAllEnvs();
});
function fixture(role?: string, change: Record<string, unknown> = {}) {
  const req = { method: "POST", originalUrl: "/api/nucleus/field/enroll-local", ip: "127.0.0.1",
    socket: { remoteAddress: "127.0.0.1" }, headers: role ? { authorization: `Bearer ${role}` } : {}, ...change } as Request;
  const res = { status: vi.fn().mockReturnThis(), json: vi.fn().mockReturnThis(), setHeader: vi.fn() } as unknown as Response;
  return { req, res, next: vi.fn() };
}
describe("native offline existing-key enrollment authority", () => {
  it.each(["admin", "superAdmin"])("admits the verified local %s without cloud promotion", role => {
    const { req, res, next } = fixture(role);
    requireLocalNucleusEnrollmentAccess(req, res, next);
    expect(next).toHaveBeenCalledOnce(); expect(res.status).not.toHaveBeenCalled();
    expect((req as any).verifiedEmail).toBeUndefined();
    expect((req as any).verifiedIsAdmin).toBeUndefined();
  });
  it.each([[undefined, 401], ["viewer", 403], ["operator", 403], ["installation", 403], ["forged", 401]])(
    "denies %s independently from installation capture", (role, status) => {
      const { req, res, next } = fixture(role as string | undefined);
      requireLocalNucleusEnrollmentAccess(req, res, next);
      expect(res.status).toHaveBeenCalledWith(status); expect(next).not.toHaveBeenCalled();
    });
  it.each([
    { socket: { remoteAddress: "192.0.2.4" } }, { ip: "192.0.2.4" },
  ])("rejects either non-loopback address", change => {
    const { req, res, next } = fixture("admin", change);
    requireLocalNucleusEnrollmentAccess(req, res, next);
    expect(res.status).toHaveBeenCalledWith(404); expect(next).not.toHaveBeenCalled();
  });
  it("rejects mixed cookie authority", () => {
    const { req, res, next } = fixture("admin", { headers: { authorization: "Bearer admin", cookie: "different-session" } });
    requireLocalNucleusEnrollmentAccess(req, res, next);
    expect(res.status).toHaveBeenCalledWith(401); expect(next).not.toHaveBeenCalled();
  });
  it.each(["cloud", "x64", "missing-keys"])("cannot infer local authority from %s", condition => {
    if (condition === "cloud") Object.defineProperty(process, "platform", { ...platform, value: "linux" });
    if (condition === "x64") Object.defineProperty(process, "arch", { ...arch, value: "x64" });
    if (condition === "missing-keys") { vi.stubEnv("GP_AUTH_MODE", ""); vi.stubEnv("CLERK_SECRET_KEY", ""); }
    const { req, res, next } = fixture("admin");
    requireLocalNucleusEnrollmentAccess(req, res, next);
    expect(res.status).toHaveBeenCalledWith(404); expect(next).not.toHaveBeenCalled();
  });
  it.each(["/api", "/api-server/api"])("handles the exact %s route at both decoration passes", prefix => {
    const { req, res, next } = fixture("admin", { originalUrl: `${prefix}/nucleus/field/enroll-local` });
    expect(handleOfflineNucleusAuth(req, res, next)).toBe(true);
    expect(handleOfflineNucleusAuth(req, res, next)).toBe(true);
    expect(next).toHaveBeenCalledTimes(2);
    for (const path of ["enroll", "enroll-mine", "rotate", "revoke", "enroll-local/extra"])
      expect(isOfflineNucleusEnrollmentPath("POST", `${prefix}/nucleus/field/${path}`)).toBe(false);
    expect(isOfflineNucleusEnrollmentPath("GET", req.originalUrl)).toBe(false);
  });
});
