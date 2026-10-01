import { afterEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const mocks = vi.hoisted(() => ({
  query: vi.fn(),
  release: vi.fn(),
  connect: vi.fn(),
  getClerkUser: vi.fn(),
}));

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => req.clerkAuth ?? {},
  clerkClient: { users: { getUser: mocks.getClerkUser } },
}));
vi.mock("@workspace/db", () => ({
  pool: { connect: mocks.connect },
}));
vi.mock("../services/whopClient.js", () => ({
  whopFetch: vi.fn(),
}));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false,
}));
vi.mock("../services/clerkEmailIdentity.js", () => ({
  resolveClerkEmailIdentity: () => ({ isAdmin: false }),
}));
vi.mock("../middleware/security.js", () => ({
  optionalAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

import whopRouter from "./whop.js";

describe("Whop access route Clerk session", () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it("resolves a signed-in Clerk session and checks trial usage against its verified subject", async () => {
    mocks.getClerkUser.mockResolvedValue({ id: "user_talent_scout" });
    mocks.query
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [{ usage_count: 2 }] });
    mocks.connect.mockResolvedValue({ query: mocks.query, release: mocks.release });

    const app = express();
    app.use((req, _res, next) => {
      if (req.headers.cookie === "talent-scout-session=verified") {
        (req as any).clerkAuth = { sessionClaims: { userId: "user_talent_scout" } };
      }
      next();
    });
    app.use("/api/whop", whopRouter);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/whop/access?productKey=talent-scout`;

    try {
      const result = await fetch(url, { headers: { Cookie: "talent-scout-session=verified" } });
      expect(result.status).toBe(200);
      expect(await result.json()).toMatchObject({
        hasAccess: true,
        isSubscribed: false,
        trialUsesRemaining: 3,
      });
      expect(mocks.getClerkUser).toHaveBeenCalledWith("user_talent_scout");
      expect(mocks.query.mock.calls[0][1]).toEqual(["user_talent_scout"]);
      expect(mocks.query.mock.calls[1][1]).toEqual(["user_talent_scout", "talent-scout"]);
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });

  it("keeps unauthenticated requests denied rather than treating them as trial access", async () => {
    const app = express();
    app.use("/api/whop", whopRouter);
    const server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/whop/access?productKey=talent-scout`;

    try {
      const result = await fetch(url);
      expect(result.status).toBe(401);
      expect(await result.json()).toEqual({ error: "auth_required" });
      expect(mocks.connect).not.toHaveBeenCalled();
    } finally {
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    }
  });
});