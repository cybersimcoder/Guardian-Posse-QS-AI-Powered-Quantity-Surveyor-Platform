import express from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ verify: vi.fn() }));
vi.mock("../middleware/security.js", () => ({
  requireAdmin: (_req: unknown, _res: unknown, next: () => void) => next(),
  getUserEmail: () => "fixture",
}));
vi.mock("../services/pqcComplianceBundle.js", () => ({
  recordPqcComplianceBundle: vi.fn(), getPqcbChain: vi.fn(async () => []),
  loadAndVerifyPqcbChain: vi.fn(async () => ({ valid: false, reason: "empty fixture" })),
  verifyPqcbReceipt: vi.fn(), generatePqcbKeypair: vi.fn(),
}));
vi.mock("../services/pqcComplianceBundleAnchor.js", () => ({
  verifyPqcbAnchor: mocks.verify, writePqcbAnchor: vi.fn(),
}));
import router from "./pqccompliancebundle.js";
const app = express().use(express.json()).use("/pqcb", router);
let server: Server;
let origin: string;
beforeAll(async () => {
  await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
});
async function get(path: string) {
  const response = await fetch(`${origin}${path}`);
  return { status: response.status, body: await response.json() };
}
beforeEach(() => {
  mocks.verify.mockReset().mockImplementation(async (_dir, policy) => ({
    status: "intact",
    freshness: { status: policy.maxAgeMs === undefined ? "policy-unconfigured" : "stale", satisfiesPolicy: false },
  }));
});

describe.each(["/chain", "/chain/anchor"])("anchor-age query on %s", endpoint => {
  it("keeps missing policy explicit in the HTTP response", async () => {
    const response = await get(`/pqcb${endpoint}`);
    expect(response.status).toBe(200);
    const body = endpoint === "/chain" ? response.body.anchor : response.body;
    expect(body.freshness).toMatchObject({ status: "policy-unconfigured", satisfiesPolicy: false });
  });
  it("passes the selected policy to verification in milliseconds", async () => {
    const response = await get(`/pqcb${endpoint}?maxAnchorAgeSeconds=3600`);
    expect(response.status).toBe(200);
    expect(mocks.verify).toHaveBeenCalledWith(undefined, { maxAgeMs: 3_600_000 });
    const body = endpoint === "/chain" ? response.body.anchor : response.body;
    expect(body.freshness.status).toBe("stale");
  });
  it.each(["0", "-1", "1.5", "bad", "31536001"])("rejects invalid age policy %s before reading the anchor", async value => {
    const response = await get(`/pqcb${endpoint}?maxAnchorAgeSeconds=${value}`);
    expect(response.status).toBe(400);
    expect(mocks.verify).not.toHaveBeenCalled();
  });
});
