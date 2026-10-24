import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { apiErrorResponse } from "../lib/apiErrorResponse.js";

const mocks = vi.hoisted(() => ({
  query: vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }),
  getAuth: vi.fn(() => ({ userId: "verified-subject" })),
  getUser: vi.fn(),
}));
vi.mock("@workspace/db", () => ({ pool: { query: mocks.query } }));
vi.mock("@clerk/express", () => ({
  getAuth: mocks.getAuth, clerkClient: { users: { getUser: mocks.getUser } },
}));
vi.mock("../lib/objectStorage.js", () => ({
  ObjectNotFoundError: class extends Error {},
  ObjectStorageService: class {},
}));
vi.mock("./white-label-registry.js", () => ({ whiteLabelRegistryReady: Promise.resolve() }));
vi.mock("./white-label-launch.js", () => ({ registerWhiteLabelLaunchRoutes: vi.fn() }));
vi.mock("./secure-comms-enrollment.js", () => ({ registerSecureCommsEnrollmentRoutes: vi.fn() }));
vi.mock("./white-label-package.js", () => ({ registerWhiteLabelPackageRoutes: vi.fn() }));
vi.mock("../middleware/security.js", () => ({}));

const { default: router, whiteLabelCustomersReady } = await import("./white-label-customers.js");
let server: Server;
let root: string;
beforeAll(async () => {
  await whiteLabelCustomersReady;
  const app = express();
  app.use(router);
  app.use((error: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const { status, body } = apiErrorResponse(error);
    res.status(status).json(body);
  });
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  root = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
beforeEach(() => {
  mocks.query.mockResolvedValue({ rows: [], rowCount: 0 });
  mocks.getAuth.mockReturnValue({ userId: "verified-subject" });
});

describe("customer identity provider availability", () => {
  it("keeps a provider outage separate from a missing session and recovers on retry", async () => {
    mocks.getUser.mockRejectedValueOnce({ status: 503, message: "private provider details" });
    const failed = await fetch(`${root}/white-label-customers/me`);
    expect(failed.status).toBe(503);
    expect(await failed.json()).toEqual({ error: "backend_temporarily_unavailable" });

    mocks.getUser.mockResolvedValue({
      primaryEmailAddressId: "primary",
      emailAddresses: [{ id: "primary", emailAddress: "owner@example.test", verification: { status: "verified" } }],
    });
    const recovered = await fetch(`${root}/white-label-customers/me`);
    expect(recovered.status).toBe(200);
    expect(await recovered.json()).toMatchObject({ memberships: [] });
  });

  it("still rejects a missing canonical Clerk subject", async () => {
    mocks.getAuth.mockReturnValueOnce({ userId: null } as any);
    const response = await fetch(`${root}/white-label-customers/me`);
    expect(response.status).toBe(401);
  });

  it("still rejects an unverified email", async () => {
    mocks.getUser.mockResolvedValueOnce({
      emailAddresses: [{ emailAddress: "owner@example.test", verification: { status: "unverified" } }],
    });
    const response = await fetch(`${root}/white-label-customers/me`);
    expect(response.status).toBe(401);
  });
});
