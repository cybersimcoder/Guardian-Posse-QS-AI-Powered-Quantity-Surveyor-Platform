import express from "express";
import type { Server } from "node:http";
import fs from "node:fs";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isOfflineIdentityMode, skipOfflineClerkDecoration } from "./offlineIdentityMode.js";

vi.mock("@workspace/db", () => ({ db: {}, auditLogsTable: {} }));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: () => false, isSuperAdminEmail: () => false,
}));
vi.mock("@clerk/express", () => ({
  getAuth: vi.fn(() => { throw Error("Clerk must not run offline"); }),
  clerkClient: { users: { getUser: vi.fn(() => { throw Error("Cloud lookup forbidden offline"); }) } },
}));

let security: typeof import("../middleware/security.js");
let server: Server;
let base: string;
let decorations = 0;

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", "offline-identity-test-only-session-signing-material");
  security = await import("../middleware/security.js");
  const { requirePiOperatorAdmin } = await import("../middleware/piOperatorAdmin.js");
  const { clerkProxyMiddleware } = await import("../middlewares/clerkProxyMiddleware.js");
  vi.stubEnv("GP_AUTH_MODE", "local");
  vi.stubEnv("NODE_ENV", "production");
  vi.stubEnv("CLERK_SECRET_KEY", "synthetic-unused-configuration");
  const app = express();
  app.use("/api/__clerk", clerkProxyMiddleware());
  for (let pass = 0; pass < 2; pass++) {
    app.use((req, res, next) => {
      if (skipOfflineClerkDecoration(req, res, next)) return;
      decorations++;
      res.status(598).json({ error: "synthetic_hosted_decoration" });
    });
  }
  for (const prefix of ["/api", "/api-server/api"]) {
    app.get(prefix + "/telemetry/nodes", requirePiOperatorAdmin, (req, res) => {
      res.json({ fixtureOnly: true, source: "platform", role: (req as any).platformRole });
    });
    app.get(prefix + "/lsoa/status", security.requireAuth, (_req, res) => {
      res.json({ fixtureOnly: true });
    });
  }
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Fixture listener missing");
  base = `http://127.0.0.1:${address.port}`;
});

afterEach(() => { decorations = 0; vi.stubEnv("GP_AUTH_MODE", "local"); });
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  vi.unstubAllEnvs();
});

function get(path: string, token?: string, headers: Record<string, string> = {}) {
  return fetch(base + path, { headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) } });
}

describe("offline identity independent of Clerk", () => {
  it.each(["", "synthetic-unused-configuration"])("admits a local Pi admin through both passes with Clerk setting %s", async key => {
    vi.stubEnv("GP_AUTH_MODE", "local");
    vi.stubEnv("CLERK_SECRET_KEY", key);
    const token = security.generatePlatformToken("fixture-local-admin", "fixture@example.test", "Fixture", "admin");
    for (const prefix of ["/api", "/api-server/api"]) {
      const response = await get(prefix + "/telemetry/nodes", token);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ source: "platform", role: "admin" });
    }
    expect(decorations).toBe(0);
    const { getAuth, clerkClient } = await import("@clerk/express");
    expect(getAuth).not.toHaveBeenCalled();
    expect(clerkClient.users.getUser).not.toHaveBeenCalled();
  });

  it("retains anonymous, invalid-token and viewer denials", async () => {
    const viewer = security.generatePlatformToken("fixture-viewer", "viewer@example.test", "Viewer", "viewer");
    expect((await get("/api/telemetry/nodes")).status).toBe(401);
    expect((await get("/api/telemetry/nodes", "forged")).status).toBe(401);
    expect((await get("/api/telemetry/nodes", viewer)).status).toBe(403);
    expect(decorations).toBe(0);
  });

  it("retains the existing LSOA session gate without cloud decoration", async () => {
    expect((await get("/api/lsoa/status")).status).toBe(401);
    expect((await get("/api/lsoa/status", "forged")).status).toBe(401);
    const token = security.generateToken("legacy-local@example.test", false);
    expect((await get("/api/lsoa/status", token)).status).toBe(200);
    expect(decorations).toBe(0);
  });

  it("disables the cloud proxy offline even with old cloud configuration", async () => {
    const response = await get("/api/__clerk/v1/client");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "cloud_identity_disabled_offline" });
  });

  it.each(["clerk", "", "auto"])("does not change hosted behavior for mode %s", async mode => {
    vi.stubEnv("GP_AUTH_MODE", mode);
    expect(isOfflineIdentityMode()).toBe(false);
    expect((await get("/api/telemetry/nodes", undefined, { "x-gp-auth-mode": "local" })).status).toBe(598);
    expect(decorations).toBe(1);
  });

  it("wires the offline guard into both real middleware passes", () => {
    const app = fs.readFileSync(new URL("../app.ts", import.meta.url), "utf8");
    expect(app.match(/if \(skipOfflineClerkDecoration\(req, res, next\)\) return;/g)).toHaveLength(2);
  });
});
