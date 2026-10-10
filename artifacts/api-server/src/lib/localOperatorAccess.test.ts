import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "node:os";
import fs from "node:fs/promises";
import path from "node:path";
import express, { type Request } from "express";
import type { Server } from "node:http";
import type { AddressInfo } from "node:net";
import { localOperatorRuntimeEnabled, isLocalOperatorRequest, loadLocalOperatorIdentity } from "./localOperatorAccess.js";
vi.mock("@workspace/db", () => ({ db: {}, platformUsersTable: {}, platformInvitesTable: {} }));
vi.mock("node:os", async importOriginal => {
  const actual = await importOriginal<typeof import("node:os")>();
  return { ...actual, default: { ...actual.default, platform: () => "darwin", arch: () => "arm64" } };
});

const selected = { GP_AUTH_MODE: "local", GP_LOCAL_OPERATOR_ACCESS: "loopback" };
function request(peer = "127.0.0.1", headers: Record<string, string> = {}) {
  return { socket: { remoteAddress: peer }, ip: peer, headers: {
    host: "localhost:8080", origin: "http://localhost:5173", "x-gp-local-operator": "1", ...headers,
  } } as Request;
}

describe("installation-operator access boundary", () => {
  it("requires explicit native Apple Silicon configuration, not absence of Clerk", () => {
    expect(localOperatorRuntimeEnabled(selected, "darwin", "arm64")).toBe(true);
    for (const env of [{}, { ...selected, GP_AUTH_MODE: "clerk" }, { ...selected, GP_LOCAL_OPERATOR_ACCESS: "disabled" },
      { ...selected, REPL_ID: "hosted" }, { ...selected, REPLIT_DEV_DOMAIN: "example.replit.dev" },
      { ...selected, REPLIT_DEPLOYMENT: "1" }]) {
      expect(localOperatorRuntimeEnabled(env, "darwin", "arm64")).toBe(false);
    }
    expect(localOperatorRuntimeEnabled(selected, "linux", "arm64")).toBe(false);
    expect(localOperatorRuntimeEnabled(selected, "darwin", "x64")).toBe(false);
  });
  it("rejects LAN, proxy headers, DNS rebinding and hostile browser origins", () => {
    expect(isLocalOperatorRequest(request(), true)).toBe(true);
    for (const peer of ["192.168.1.3", "10.0.0.1", "8.8.8.8"]) expect(isLocalOperatorRequest(request(peer), true)).toBe(false);
    for (const headers of [{ host: "evil.example:8080" }, { origin: "https://evil.example" }, { origin: "null" },
      { "x-forwarded-for": "127.0.0.1" }, { forwarded: "for=127.0.0.1" }, { "x-forwarded-host": "localhost" },
      { "x-forwarded-proto": "http" }, { "x-real-ip": "127.0.0.1" }, { "sec-fetch-site": "cross-site" },
      { "x-gp-local-operator": "" }, { origin: "" }]) {
      expect(isLocalOperatorRequest(request("127.0.0.1", headers), true)).toBe(false);
    }
    const withoutOrigin = request(); delete withoutOrigin.headers.origin;
    expect(isLocalOperatorRequest(withoutOrigin, true)).toBe(false);
    expect(isLocalOperatorRequest(withoutOrigin)).toBe(true); // native API caller still needs a signed token
  });
});

describe("simulated native HTTP session lifecycle (not physical acceptance)", () => {
  let root: string, server: Server, base: string;
  let security: typeof import("../middleware/security.js");
  beforeAll(async () => {
    vi.stubEnv("SESSION_SECRET", "synthetic-local-operator-test-key-not-a-real-secret");
    for (const key of ["REPL_ID", "REPLIT_DEV_DOMAIN", "REPLIT_DEPLOYMENT"]) vi.stubEnv(key, "");
    for (const [key, value] of Object.entries(selected)) vi.stubEnv(key, value);
    root = await fs.mkdtemp(path.join(os.tmpdir(), "gp-local-operator-test-"));
    vi.stubEnv("GP_LOCAL_OPERATOR_STATE_DIR", path.join(root, "identity"));
    vi.resetModules();
    security = await import("../middleware/security.js");
    const app = express();
    app.use(express.json());
    app.use(security.guardLocalOperatorToken);
    app.use("/api", (await import("../routes/platform-auth.js")).default);
    app.get("/operator", security.requireAuth, (req, res) => res.json({ owner: (req as any).verifiedEmail, admin: (req as any).verifiedIsAdmin }));
    app.get("/platform", security.requirePlatformAuth, (req, res) => res.json({ role: (req as any).platformRole, device: (req as any).localOperator }));
    app.post("/admin", security.requireAuth, security.requireAdmin, (_req, res) => res.json({ unexpected: true }));
    app.post("/super-admin", security.requirePlatformAuth, security.requirePlatformSuperAdmin, (_req, res) => res.json({ unexpected: true }));
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>(resolve => server.close(() => resolve()));
    if (root) await fs.rm(root, { recursive: true, force: true });
    vi.restoreAllMocks(); vi.unstubAllEnvs();
  });
  it("keeps stable private installation state and never creates/adopts a human account", async () => {
    const first = await loadLocalOperatorIdentity(), second = await loadLocalOperatorIdentity();
    expect(first).toEqual(second);
    expect(first).toMatchObject({ role: "operator", identityKind: "installation-local-operator" });
    expect(first.email).toMatch(/^hub-device-.*@local.invalid$/);
    expect((await fs.stat(path.join(root, "identity/identity.json"))).mode & 0o077).toBe(0);
  });
  it("bootstraps and verifies automatically without setup/login or client identity claims", async () => {
    const headers = { Origin: "http://localhost:5173", "X-GP-Local-Operator": "1", "Content-Type": "application/json" };
    const issued = await fetch(`${base}/api/platform/local-operator`, { method: "POST", headers });
    expect(issued.status).toBe(200);
    expect(issued.headers.get("cache-control")).toContain("no-store");
    const grant = await issued.json();
    const verified = await fetch(`${base}/api/platform/me`, { headers: { Authorization: `Bearer ${grant.token}` } });
    expect(verified.status).toBe(200);
    expect((await verified.json()).user).toEqual(grant.user);
    expect((await fetch(`${base}/api/platform/local-operator`, { method: "POST" })).status).toBe(403);
    expect((await fetch(`${base}/api/platform/local-operator`, { method: "POST", headers,
      body: JSON.stringify({ email: "some-human@example.test", role: "superAdmin" }) })).status).toBe(400);
    vi.stubEnv("GP_LOCAL_OPERATOR_ACCESS", "disabled");
    expect((await fetch(`${base}/api/platform/local-operator`, { method: "POST", headers })).status).toBe(404);
    vi.stubEnv("GP_LOCAL_OPERATOR_ACCESS", "loopback");
  });
  it("opens ordinary APIs but never administrator or super-administrator authority", async () => {
    const token = security.generateLocalOperatorToken(await loadLocalOperatorIdentity());
    const headers = { Authorization: `Bearer ${token}` };
    expect(security.verifyToken(token)).toMatchObject({ isAdmin: false });
    expect(security.verifyPlatformToken(token)).toMatchObject({ role: "operator", localOperator: true });
    expect((await fetch(`${base}/operator`, { headers })).status).toBe(200);
    expect(await (await fetch(`${base}/platform`, { headers })).json()).toEqual({ role: "operator", device: true });
    expect((await fetch(`${base}/admin`, { method: "POST", headers })).status).toBe(403);
    expect((await fetch(`${base}/super-admin`, { method: "POST", headers })).status).toBe(403);
  });
  it("denies token replay through forwarding, hostile origins or a hosted runtime", async () => {
    const token = security.generateLocalOperatorToken(await loadLocalOperatorIdentity());
    for (const extra of [{ "x-forwarded-for": "10.0.0.4" }, { Origin: "https://evil.example" }]) {
      expect((await fetch(`${base}/operator`, { headers: { Authorization: `Bearer ${token}`, ...extra } })).status).toBe(403);
    }
    vi.stubEnv("REPL_ID", "hosted-test");
    expect(security.verifyToken(token)).toBeNull();
    expect((await fetch(`${base}/operator`, { headers: { Authorization: `Bearer ${token}` } })).status).toBe(403);
    vi.stubEnv("REPL_ID", "");
  });
  it("fails closed on modified, expired, escalated and action-purpose tokens", async () => {
    const user = await loadLocalOperatorIdentity();
    expect(() => security.generateLocalOperatorToken({ ...user, role: "superAdmin" })).toThrow();
    const token = security.generateLocalOperatorToken(user);
    expect(security.verifyToken(token.slice(0, -8) + "invalid!")).toBeNull();
    expect(security.verifyToken(security.generateActionToken(user.email, "delete"))).toBeNull();
    const jwt = (await import("jsonwebtoken")).default;
    const old = jwt.sign({ sub: user.id, email: user.email, name: user.name, role: user.role, source: "platform",
      localOperator: true, isAdmin: false, identityKind: user.identityKind, scope: "hub-computer-only" },
      "synthetic-local-operator-test-key-not-a-real-secret", { expiresIn: -1 });
    expect(security.verifyToken(old)).toBeNull();
    expect((await fetch(`${base}/operator`, { headers: { Authorization: `Bearer ${old}` } })).status).toBe(401);
  });
});
