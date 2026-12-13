import { afterAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { readFileSync } from "node:fs";
import os from "node:os";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

const previousSecret = process.env.SESSION_SECRET;
const secret = "command-center-route-test-secret-only";
process.env.SESSION_SECRET = secret;

vi.mock("@workspace/db", () => ({ db: {}, pool: { query: vi.fn() }, auditLogsTable: {}, platformUsersTable: {} }));
vi.mock("@workspace/admin-emails", () => ({ isAdminEmail: () => false, isSuperAdminEmail: () => false }));

const { createCommandCenterRouter } = await import("./command-center.js");
const { localOperatorUser } = await import("../lib/localOperatorAccess.js");
const { generateClerkExchangeToken, generateLocalOperatorToken, generatePlatformToken, generateActionToken } = await import("../middleware/security.js");

afterAll(() => {
  if (previousSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = previousSecret;
});

const feed = { generatedAt: "2026-12-05T00:00:00.000Z", entries: [], sources: [], routineCount24h: 0, limitation: "Read-only." };

async function call(token: string | null, accounts: Record<string, { active: boolean; email: string } | Error>) {
  const buildFeed = vi.fn(async (_email: string) => feed);
  const lookupPlatformAccount = vi.fn(async (id: string) => {
    const a = accounts[id];
    if (a instanceof Error) throw a;
    return a ?? null;
  });
  const app = express();
  app.use(createCommandCenterRouter({ buildFeed, lookupPlatformAccount }));
  const server = http.createServer(app);
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  try {
    const { port } = server.address() as AddressInfo;
    const res = await fetch(`http://127.0.0.1:${port}/command-center/activity`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    return { status: res.status, body: await res.json() as any, buildFeed, cache: res.headers.get("cache-control") };
  } finally {
    await new Promise<void>(r => server.close(() => r()));
  }
}

describe("GET /command-center/activity identity", () => {
  it("rejects requests with no session", async () => {
    const r = await call(null, {});
    expect(r.status).toBe(401);
    expect(r.buildFeed).not.toHaveBeenCalled();
  });

  it("rejects forged, wrong-secret and admin-action tokens", async () => {
    const forged = jwt.sign({ email: "a@example.com", isAdmin: false }, "not-the-secret");
    expect((await call(forged, {})).status).toBe(401);
    expect((await call(generateActionToken("a@example.com", "delete"), {})).status).toBe(401);
  });

  it("serves a hosted Grid user whose Clerk session was exchanged for an API session", async () => {
    const r = await call(generateClerkExchangeToken("Owner@Example.com", false, "user_abc123"), {});
    expect(r.status).toBe(200);
    expect(r.buildFeed).toHaveBeenCalledWith("owner@example.com");
    expect(r.cache).toBe("private, no-store");
  });

  it("serves an ordinary active local-account user, scoped to that account's email", async () => {
    const token = generatePlatformToken("u-1", "local@example.com", "Local", "operator");
    const r = await call(token, { "u-1": { active: true, email: "local@example.com" } });
    expect(r.status).toBe(200);
    expect(r.buildFeed).toHaveBeenCalledWith("local@example.com");
  });

  it("serves a verified loopback local-operator Hub device token without requiring a platform_users row", async () => {
    const prevEnv = {
      GP_AUTH_MODE: process.env.GP_AUTH_MODE,
      GP_LOCAL_OPERATOR_ACCESS: process.env.GP_LOCAL_OPERATOR_ACCESS,
      REPL_ID: process.env.REPL_ID,
      REPLIT_DEV_DOMAIN: process.env.REPLIT_DEV_DOMAIN,
      REPLIT_DEPLOYMENT: process.env.REPLIT_DEPLOYMENT,
    };
    const platSpy = vi.spyOn(os, "platform").mockReturnValue("darwin");
    const archSpy = vi.spyOn(os, "arch").mockReturnValue("arm64");
    process.env.GP_AUTH_MODE = "local";
    process.env.GP_LOCAL_OPERATOR_ACCESS = "loopback";
    delete process.env.REPL_ID;
    delete process.env.REPLIT_DEV_DOMAIN;
    delete process.env.REPLIT_DEPLOYMENT;
    try {
      const user = localOperatorUser("ebd796a9-0972-4934-92bd-9147023692b0");
      const token = generateLocalOperatorToken(user);
      const r = await call(token, {});
      expect(r.status).toBe(200);
      expect(r.buildFeed).toHaveBeenCalledWith(user.email);
    } finally {
      platSpy.mockRestore();
      archSpy.mockRestore();
      for (const [k, v] of Object.entries(prevEnv)) {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      }
    }
  });

  it("refuses a disabled local account or one whose email changed after sign-in", async () => {
    const token = generatePlatformToken("u-2", "old@example.com", "Local", "operator");
    const disabled = await call(token, { "u-2": { active: false, email: "old@example.com" } });
    expect(disabled.status).toBe(403);
    const changed = await call(token, { "u-2": { active: true, email: "new@example.com" } });
    expect(changed.status).toBe(403);
    expect(changed.body.error).toBe("platform_account_changed");
    const removed = await call(token, {});
    expect(removed.status).toBe(403);
    expect(disabled.buildFeed).not.toHaveBeenCalled();
  });

  it("fails closed when the local account cannot be checked", async () => {
    const token = generatePlatformToken("u-3", "x@example.com", "Local", "operator");
    const r = await call(token, { "u-3": new Error("db down") });
    expect(r.status).toBe(503);
    expect(r.buildFeed).not.toHaveBeenCalled();
  });
});

describe("command center mount order", () => {
  it("is mounted before the legacy bearer wall and not inside it", () => {
    const src = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
    const mount = src.indexOf("router.use(commandCenterRouter);");
    const wall = src.indexOf("protectedRouter.use(requireAuth);");
    expect(mount).toBeGreaterThan(-1);
    expect(wall).toBeGreaterThan(mount);
    expect(src).not.toContain("protectedRouter.use(commandCenterRouter)");
  });
});
