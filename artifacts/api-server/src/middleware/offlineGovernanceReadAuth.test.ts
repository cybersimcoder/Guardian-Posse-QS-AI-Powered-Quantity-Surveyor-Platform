import express from "express";
import jwt from "jsonwebtoken";
import type { Server } from "node:http";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// No project database or production identities are used by this HTTP harness.
vi.mock("@workspace/db", () => ({ db: {}, auditLogsTable: {} }));
vi.mock("@workspace/admin-emails", () => ({
  isAdminEmail: (email: string) => email === "cloud-super@example.test",
  isSuperAdminEmail: (email: string) => email === "cloud-super@example.test",
}));

const routes = [
  "/api/spiderclaw/health",
  "/api/spiderclaw/governance/journal/verify",
  "/api/nucleus/codebooks/status",
  "/api/verigate/relay-status",
  "/api/verigate/operational-evidence",
];
const secret = "governance-read-fixture-only-not-a-real-secret";
let auth: typeof import("./offlineNucleusAuth.js");
let security: typeof import("./security.js");
let server: Server;
let base: string;
let passed = 0;
let decorations = 0;
const originalPlatform = Object.getOwnPropertyDescriptor(process, "platform")!;
const originalArch = Object.getOwnPropertyDescriptor(process, "arch")!;

function native(platform = "darwin", arch = "arm64") {
  Object.defineProperty(process, "platform", { ...originalPlatform, value: platform });
  Object.defineProperty(process, "arch", { ...originalArch, value: arch });
}
function token(role = "superAdmin", email = "local-super@example.test") {
  return security.generatePlatformToken("local-read-fixture", email, "Fixture", role);
}
function get(route: string, bearer?: string, extra: Record<string, string> = {}) {
  return fetch(base + route, {
    headers: { ...(bearer ? { authorization: `Bearer ${bearer}` } : {}), ...extra },
  });
}

beforeAll(async () => {
  vi.stubEnv("SESSION_SECRET", secret);
  vi.resetModules();
  security = await import("./security.js");
  auth = await import("./offlineNucleusAuth.js");
  const app = express();
  app.set("trust proxy", 1);
  // Model both actual middleware passes. Decoration must never execute on an
  // admitted offline read, and route-level status authorization must still run.
  for (let layer = 0; layer < 2; layer++) {
    app.use((req, res, next) => {
      if (auth.handleOfflineNucleusAuth(req, res, () => { passed++; next(); })) return;
      decorations++;
      res.status(598).json({ error: "synthetic_cloud_decoration" });
    });
  }
  for (const route of [...routes, ...routes.map(route => "/api-server" + route)]) {
    app.get(route, auth.requireCodebookStatusAccess, (req, res) => {
      res.json({
        syntheticRead: true,
        platformRole: (req as any).platformRole,
        cloudEmailWasAssigned: Object.hasOwn(req, "verifiedEmail"),
      });
    });
  }
  app.post("/api/nucleus/encode", auth.requireNucleusCodecAccess, (req, res) => {
    res.json({ syntheticCodecGate: true, cloudEmailWasAssigned: Object.hasOwn(req, "verifiedEmail") });
  });
  await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  const address = server.address();
  if (!address || typeof address === "string") throw Error("Fixture server unavailable");
  base = `http://127.0.0.1:${address.port}`;
});

beforeEach(() => {
  vi.stubEnv("CLERK_SECRET_KEY", "");
  native();
  passed = 0;
  decorations = 0;
});
afterEach(() => {
  Object.defineProperty(process, "platform", originalPlatform);
  Object.defineProperty(process, "arch", originalArch);
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
  vi.unstubAllEnvs();
});

describe("exact offline governance read authority", () => {
  it.each(["", "synthetic-configured-marker"])("denies anonymous native reads without Clerk decoration with secret %s", async key => {
    vi.stubEnv("CLERK_SECRET_KEY", key);
    vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
    for (const route of routes) {
      const response = await get(route);
      expect(response.status).toBe(401);
      expect(await response.json()).toMatchObject({ error: "platform_auth_required" });
    }
    expect(decorations).toBe(0);
  });

  it("admits verified native super-admin read independently of partial Clerk configuration", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
    const response = await get(routes[2]!, token());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ syntheticRead: true, cloudEmailWasAssigned: false });
    expect(decorations).toBe(0);
  });

  it.each(routes.slice(3))("keeps %s on verified native authority with partial Clerk keys", async route => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    vi.stubEnv("CLERK_PUBLISHABLE_KEY", "");
    for (const url of [route, "/api-server" + route]) {
      const response = await get(url, token());
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        platformRole: "superAdmin", cloudEmailWasAssigned: false, syntheticRead: true,
      });
      expect((await get(url, token("admin", "cloud-super@example.test"))).status).toBe(403);
      expect((await get(url, token(), { cookie: "__session=synthetic" })).status).toBe(598);
      expect((await get(url, token(), { "x-forwarded-for": "192.168.1.20" })).status).toBe(598);
    }
    expect(passed).toBe(4);
  });

  it("does not elevate native viewer, mix cookies or accept forged platform tokens with Clerk configured", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    expect((await get(routes[2]!, token("viewer", "cloud-super@example.test"))).status).toBe(403);
    expect((await get(routes[2]!, token(), { cookie: "__session=synthetic" })).status).toBe(598);
    const forged = jwt.sign({ source: "platform", role: "superAdmin" }, "wrong-fixture-secret");
    expect((await get(routes[2]!, forged)).status).toBe(598);
    expect(passed).toBe(0);
  });

  it.each([["linux", "arm64"], ["darwin", "x64"]])("keeps configured Clerk path outside native %s/%s", async (platform, arch) => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    native(platform, arch);
    expect((await get(routes[2]!, token())).status).toBe(598);
    expect(passed).toBe(0);
  });

  it("keeps forwarded non-loopback clients on hosted auth with Clerk configured", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    expect((await get(routes[2]!, token(), { "x-forwarded-for": "192.168.1.20" })).status).toBe(598);
    expect(passed).toBe(0);
  });

  it("preserves the local codec gate at both passes and encode route with Clerk configured", async () => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    const response = await fetch(base + "/api/nucleus/encode", {
      method: "POST", headers: { authorization: `Bearer ${token("operator")}` },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ syntheticCodecGate: true, cloudEmailWasAssigned: false });
    expect(passed).toBe(2);
    expect(decorations).toBe(0);
  });
  it.each(routes)("admits a signed local super-admin through both passes for %s", async route => {
    for (const url of [route, "/api-server" + route, route + "?read=1"]) {
      const response = await get(url, token());
      expect(response.status).toBe(200);
      expect(response.headers.get("cache-control")).toBe("private, no-store");
      expect(await response.json()).toMatchObject({
        platformRole: "superAdmin", cloudEmailWasAssigned: false, syntheticRead: true,
      });
    }
    expect(passed).toBe(6);
    expect(decorations).toBe(0);
  });

  it.each(routes)("rejects missing, forged, expired and wrong-provider identity for %s", async route => {
    const claims = { sub: "fixture", email: "local@example.test", role: "superAdmin", source: "platform" };
    const invalid = [
      undefined, "forged", jwt.sign(claims, "different-fixture-key"),
      jwt.sign(claims, secret, { expiresIn: -1 }),
      jwt.sign({ ...claims, source: "clerk" }, secret),
      security.generateToken("cloud-super@example.test", true),
    ];
    for (const bearer of invalid) {
      const response = await get(route, bearer, { "x-user-email": "cloud-super@example.test" });
      expect(response.status).toBe(401);
    }
    expect(passed).toBe(0);
    expect(decorations).toBe(0);
  });

  it.each(["viewer", "operator", "admin"])("never elevates local %s by email", async role => {
    const response = await get(routes[2]!, token(role, "cloud-super@example.test"));
    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: "platform_super_admin_required" });
  });

  it("rejects cookie mixing and forwarded remote clients", async () => {
    expect((await get(routes[2]!, token(), { cookie: "__session=synthetic" })).status).toBe(401);
    expect((await get(routes[2]!, token(), { "x-forwarded-for": "192.168.1.20" })).status).toBe(404);
    expect(passed).toBe(0);
  });

  it.each([["linux", "arm64"], ["darwin", "x64"]])("fails closed outside native %s/%s", async (platform, arch) => {
    native(platform, arch);
    expect((await get(routes[2]!, token())).status).toBe(404);
    expect(decorations).toBe(0);
  });

  it("requires both loopback addresses, not a forged forwarded client", () => {
    expect(auth.isNativeGovernanceReadHost("darwin", "arm64", "192.168.1.20", "127.0.0.1")).toBe(false);
    expect(auth.isNativeGovernanceReadHost("darwin", "arm64", "127.0.0.1", "192.168.1.20")).toBe(false);
    for (const address of ["127.0.0.1", "::1", "::ffff:127.0.0.1"])
      expect(auth.isNativeGovernanceReadHost("darwin", "arm64", address, address)).toBe(true);
  });

  it.each([
    ["POST", "/api/nucleus/codebooks/status"],
    ["POST", "/api/nucleus/codebooks/candidates"],
    ["POST", "/api/nucleus/codebooks/digest/activate"],
    ["GET", "/api/nucleus/codebooks/status/private"],
    ["GET", "/api/nucleus/codebooks/status/"],
    ["GET", "/api/spiderclaw/governance/journal/export"],
    ["POST", "/api/spiderclaw/governance/journal/verify"],
    ["GET", "/api/spiderclaw/agent/command/history"],
    ["POST", "/api/spiderclaw/agent/command/execute"],
    ["GET", "/api/spiderclaw/%68ealth"],
    ["GET", "/api/spiderclaw//health"],
    ["POST", "/api/verigate/relay-status"],
    ["POST", "/api/verigate/operational-evidence"],
    ["GET", "/api/verigate/relay-status/"],
    ["GET", "/api/verigate/operational-evidence/private"],
    ["GET", "/api/verigate/%72elay-status"],
    ["GET", "/api/verigate//relay-status"],
    ["GET", "/api/verigate/receipts"],
    ["GET", "/api/verigate/runs"],
    ["POST", "/api/verigate/receipts"],
    ["POST", "/api/verigate/deep-check"],
  ])("does not grant a native exception to %s %s", (method, url) => {
    expect(auth.isOfflineGovernanceReadPath(method, url)).toBe(false);
  });

  it("preserves hosted decoration and hosted route authorization", () => {
    vi.stubEnv("CLERK_SECRET_KEY", "synthetic-configured-marker");
    const req = {
      method: "GET", originalUrl: routes[2], headers: {
        authorization: `Bearer ${security.generateToken("cloud-super@example.test", true)}`,
      },
    } as any;
    const next = vi.fn();
    expect(auth.handleOfflineNucleusAuth(req, {} as any, next)).toBe(false);
    auth.requireCodebookStatusAccess(req, {} as any, next);
    expect(next).toHaveBeenCalledOnce();
    expect(req.verifiedEmail).toBe("cloud-super@example.test");
    const localReq = { ...req, headers: { authorization: `Bearer ${token()}` } };
    const res = { status: vi.fn().mockReturnThis(), json: vi.fn() };
    auth.requireCodebookStatusAccess(localReq, res as any, vi.fn());
    expect(res.status).toHaveBeenCalledWith(401);
  });
});
