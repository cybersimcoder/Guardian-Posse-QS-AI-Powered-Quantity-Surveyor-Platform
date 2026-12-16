import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express, { type Request, type Response, type NextFunction } from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { readFileSync } from "node:fs";

// These are isolated HTTP routing fixtures, not real authorization credentials.
const fixtures = vi.hoisted(() => ({ query: vi.fn(async () => ({ rows: [], rowCount: 0 })) }));
vi.mock("@workspace/db", () => ({ pool: { query: fixtures.query } }));
vi.mock("../middleware/security.js", () => ({
  getUserEmail: () => "synthetic@example.invalid",
  requireAuth: (req: Request, res: Response, next: NextFunction) => {
    if (!req.headers["x-fixture-actor"]) { res.sendStatus(401); return; }
    next();
  },
  requireAdmin: (req: Request, res: Response, next: NextFunction) => {
    if (req.headers["x-fixture-role"] !== "admin") { res.sendStatus(403); return; }
    next();
  },
}));
vi.mock("../services/sovereignDogfoodingGate.js", () => ({
  DOGFOOD_ROLES: [], advanceLesson: vi.fn(), buildSignedEvidence: vi.fn(),
  canonicalJson: JSON.stringify, ensureDogfoodingSchema: vi.fn(),
  evaluateRelease: vi.fn(), sanitizeLearningRecord: vi.fn(), sha256: vi.fn(),
  verifyInstallerAttestation: vi.fn(), verifySignedReview: vi.fn(), verifyTrainingApproval: vi.fn(),
}));
vi.mock("../lib/sovereignPackage.js", () => ({ resolveSovereignReleaseBinding: vi.fn() }));
vi.mock("../services/fpeTrainingPackBinding.js", () => ({ resolveTrainingPackBinding: vi.fn() }));
import { requireAuth } from "../middleware/security.js";
import { sovereignDogfoodingRouter } from "./sovereign-dogfooding";
import { wlrProtectedRouter } from "./white-label-registry";

let server: http.Server, base: string;
beforeAll(async () => {
  const app = express();
  app.use("/api", requireAuth, sovereignDogfoodingRouter, wlrProtectedRouter);
  app.get("/api/projects", (_req, res) => { res.json([{ id: 7, name: "Synthetic owner project" }]); });
  app.get("/api/admin/settings-sibling", (_req, res) => { res.json({ unrelated: true }); });
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
const owner = { "x-fixture-actor": "owner" };
describe("Jacob owner routes are isolated from adjacent admin guards", () => {
  it("lets verified non-admin owners reach a later project route", async () => {
    const result = await fetch(`${base}/projects`, { headers: owner });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual([{ id: 7, name: "Synthetic owner project" }]);
  });
  it("retains the outer authentication wall", async () => {
    expect((await fetch(`${base}/projects`)).status).toBe(401);
  });
  it.each([
    ["/sovereign-dogfooding/releases", "GET"],
    ["/sovereign-dogfooding/releases", "POST"],
    ["/sovereign-dogfooding/reviewer-keys", "POST"],
    ["/sovereign-dogfooding/releases/test/evidence", "GET"],
    ["/white-label-registry-admin", "GET"],
    ["/white-label-registry/example", "DELETE"],
    ["/white-label-registry", "POST"],
  ])("still denies non-admin access to %s using %s", async (path, method) => {
    expect((await fetch(`${base}${path}`, { method, headers: owner })).status).toBe(403);
  });
  it("preserves administrator access to the existing release listing", async () => {
    const result = await fetch(`${base}/sovereign-dogfooding/releases`,
      { headers: { ...owner, "x-fixture-role": "admin" } });
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual([]);
  });
  it("does not treat similar sibling route names as an admin namespace", async () => {
    expect((await fetch(`${base}/white-label-registry-other`, { headers: owner })).status).toBe(404);
    expect((await fetch(`${base}/sovereign-dogfooding-other`, { headers: owner })).status).toBe(404);
  });
  it.each([
    ["sovereign-dogfooding.ts", 'sovereignDogfoodingRouter.use("/sovereign-dogfooding", requireAuth, requireAdmin)'],
    ["white-label-registry.ts", 'wlrProtectedRouter.use(["/white-label-registry", "/white-label-registry-admin"], requireAdmin)'],
    ["admin-settings.ts", 'router.use("/admin/settings", requireAuth, requireAdmin)'],
    ["admin-otp.ts", 'router.use("/admin/otp", requireAuth, requireAdmin)'],
    ["pi-commissioning.ts", 'router.use("/pi-commissioning", requireAuth, requireAdmin)'],
  ])("keeps the composed admin guard scoped in %s", (file, scopedGuard) => {
    const source = readFileSync(new URL(`./${file}`, import.meta.url), "utf8");
    expect(source).toContain(scopedGuard);
    expect(source).not.toMatch(/^\w+\.use\(\s*requireAuth\s*,\s*requireAdmin\s*\)/m);
    expect(source).not.toMatch(/^\w+\.use\(\s*requireAdmin\s*\)/m);
  });
});
