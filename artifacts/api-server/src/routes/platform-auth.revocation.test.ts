import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { selectMock, updateSetMock, updateWhereMock } = vi.hoisted(() => ({
  selectMock: vi.fn(),
  updateSetMock: vi.fn(),
  updateWhereMock: vi.fn(),
}));

vi.mock("@workspace/db", () => ({
  db: {
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => selectMock(),
        }),
      }),
    }),
    update: () => ({
      set: (vals: unknown) => {
        updateSetMock(vals);
        return { where: (w: unknown) => updateWhereMock(w) };
      },
    }),
  },
  platformUsersTable: {
    id: "id",
    email: "email",
    name: "name",
    role: "role",
    active: "active",
    passwordHash: "passwordHash",
  },
  platformInvitesTable: { id: "id" },
}));

describe("platform-auth offline admin password reset and session revocation", () => {
  let server: http.Server;
  let baseUrl: string;
  let generatePlatformToken: (id: string, email: string, name: string, role: string) => string;
  let verifyPlatformToken: (token: string) => unknown;

  beforeAll(async () => {
    vi.stubEnv("SESSION_SECRET", "platform-auth-revocation-test-secret");
    vi.resetModules();
    const security = await import("../middleware/security.js");
    generatePlatformToken = security.generatePlatformToken;
    verifyPlatformToken = security.verifyPlatformToken;
    const { default: router } = await import("./platform-auth.js");
    const app = express();
    app.use(express.json());
    app.use("/api", router);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("Server did not bind");
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())));
    vi.unstubAllEnvs();
  });

  beforeEach(() => {
    selectMock.mockReset();
    updateSetMock.mockReset();
    updateWhereMock.mockReset().mockResolvedValue(undefined);
  });

  it("revokes active JWTs immediately when an admin deactivates a user", async () => {
    const adminToken = generatePlatformToken("admin-1", "admin@hub.local", "Admin", "admin");
    const targetToken = generatePlatformToken("user-1", "op@hub.local", "Operator", "operator");

    expect(verifyPlatformToken(targetToken)).not.toBeNull();

    selectMock.mockResolvedValueOnce([{
      id: "user-1",
      email: "op@hub.local",
      name: "Operator",
      role: "operator",
      active: true,
    }]);

    const res = await fetch(`${baseUrl}/api/platform/users/user-1`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ active: false }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sessionsRevoked: true });
    expect(verifyPlatformToken(targetToken)).toBeNull();
  });

  it("allows an offline admin to reset a user password and revokes prior sessions immediately", async () => {
    const adminToken = generatePlatformToken("admin-1", "admin@hub.local", "Admin", "admin");
    const priorUserToken = generatePlatformToken("user-2", "op2@hub.local", "Operator Two", "operator");

    expect(verifyPlatformToken(priorUserToken)).not.toBeNull();

    selectMock.mockResolvedValueOnce([{
      id: "user-2",
      email: "op2@hub.local",
      name: "Operator Two",
      role: "operator",
      active: true,
    }]);

    const res = await fetch(`${baseUrl}/api/platform/users/user-2/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ newPassword: "NewStrongPassword99" }),
    });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, sessionsRevoked: true });
    expect(updateSetMock).toHaveBeenCalledTimes(1);
    const setArg = updateSetMock.mock.calls[0][0] as { passwordHash?: string };
    expect(typeof setArg.passwordHash).toBe("string");
    expect(setArg.passwordHash).toContain(":");

    // Prior token is immediately rejected; a newly issued token works
    expect(verifyPlatformToken(priorUserToken)).toBeNull();
    const freshToken = generatePlatformToken("user-2", "op2@hub.local", "Operator Two", "operator");
    expect(verifyPlatformToken(freshToken)).not.toBeNull();
  });

  it("blocks a regular admin from resetting a superAdmin password", async () => {
    const adminToken = generatePlatformToken("admin-1", "admin@hub.local", "Admin", "admin");
    selectMock.mockResolvedValueOnce([{
      id: "super-1",
      email: "super@hub.local",
      name: "Super",
      role: "superAdmin",
      active: true,
    }]);

    const res = await fetch(`${baseUrl}/api/platform/users/super-1/reset-password`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ newPassword: "NewStrongPassword99" }),
    });

    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "cannot_modify_super_admin" });
  });
});
