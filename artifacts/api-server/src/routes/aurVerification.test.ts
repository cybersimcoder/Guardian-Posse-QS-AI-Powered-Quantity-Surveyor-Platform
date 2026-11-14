import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
const mocks = vi.hoisted(() => {
  process.env.SESSION_SECRET = "public-fixture-session-secret-for-aur-route-tests-only";
  return { verify: vi.fn(), bundle: vi.fn() };
});
vi.mock("../services/aurVerification.js", () => ({
  verifyStoredAur: mocks.verify, captureAurVerificationBundle: mocks.bundle,
}));
import router from "./audittrail.js";
import { generateToken } from "../middleware/security.js";
import { keyConfiguration, verifyAurBundle } from "@workspace/governance-documents/aur-integrity";
let server: Server, origin: string;
const empty = { schema: "gp.aur.verification-bundle.v1", capturedAt: "2026-11-12T12:00:00Z",
  snapshotDigest: "a".repeat(64), scope: "installation-wide-admin", capture: { complete: true, totalCount: 0 }, receipts: [], events: [] };
beforeAll(async () => {
  const app = express(); app.use("/api/audittrail", router);
  server = await new Promise(resolve => { const listener = app.listen(0, "127.0.0.1", () => resolve(listener)); });
  const address = server.address(); origin = `http://127.0.0.1:${typeof address === "object" && address ? address.port : 0}`;
});
afterAll(() => new Promise<void>(resolve => server.close(() => resolve())));
beforeEach(() => { mocks.verify.mockReset(); mocks.bundle.mockReset();
  mocks.verify.mockResolvedValue(verifyAurBundle(empty, keyConfiguration())); mocks.bundle.mockResolvedValue(empty); });
const admin = () => ({ Authorization: `Bearer ${generateToken("aur-admin@example.invalid", true)}` });
describe("AUR verification uses real session/admin guards", () => {
  it("rejects unauthenticated, forged email and non-admin callers before reading the chain", async () => {
    for (const headers of [{}, { "X-User-Email": "aur-admin@example.invalid" },
      { Authorization: `Bearer ${generateToken("ordinary@example.invalid", false)}` }]) {
      const response = await fetch(`${origin}/api/audittrail/verify`, { headers });
      expect([401, 403]).toContain(response.status);
    }
    expect(mocks.verify).not.toHaveBeenCalled();
  });
  it("verifies for authenticated administrators without exporting secrets or caching evidence", async () => {
    const response = await fetch(`${origin}/api/audittrail/verify`, { headers: admin() });
    expect(response.status).toBe(200); expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ verdict: "empty", completeForPinnedSnapshot: false });
  });
  it("rejects invalid and unexpected query fields", async () => {
    for (const query of ["expectedSnapshotDigest=wrong", "key=forbidden", `expectedSnapshotDigest=${"a".repeat(64)}&other=value`])
      expect((await fetch(`${origin}/api/audittrail/verify?${query}`, { headers: admin() })).status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
  it("passes a valid non-secret pin and refuses partial operational failures", async () => {
    expect((await fetch(`${origin}/api/audittrail/verify?expectedSnapshotDigest=${"a".repeat(64)}`, { headers: admin() })).status).toBe(200);
    expect(mocks.verify).toHaveBeenCalledWith("a".repeat(64));
    mocks.verify.mockRejectedValue(new Error("fixture-private-detail-must-not-leak"));
    const failed = await fetch(`${origin}/api/audittrail/verify`, { headers: admin() });
    expect(failed.status).toBe(503); expect(await failed.text()).not.toContain("fixture-private-detail");
  });
  it("gates full exports separately and marks them as private attachments", async () => {
    expect((await fetch(`${origin}/api/audittrail/verification-bundle`)).status).toBe(401);
    expect(mocks.bundle).not.toHaveBeenCalled();
    const response = await fetch(`${origin}/api/audittrail/verification-bundle`, { headers: admin() });
    expect(response.status).toBe(200); expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toMatchObject({ capture: { complete: true } });
  });
});
