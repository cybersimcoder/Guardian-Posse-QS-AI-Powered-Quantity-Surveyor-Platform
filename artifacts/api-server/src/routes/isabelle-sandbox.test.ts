import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { randomBytes, randomUUID } from "node:crypto";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

let server: http.Server, base: string, admin: string, user: string;
const names = ["SESSION_SECRET", "GP_ISABELLE_SANDBOX", "GP_ISABELLE_SANDBOX_DIRECTORY", "NODE_ENV", "REPLIT_DEPLOYMENT"];
const saved = new Map(names.map(n => [n, process.env[n]]));
const directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-isabelle-http-test-"));
beforeAll(async () => {
  // Disposable test signing material, never a user's credential; never printed.
  process.env.SESSION_SECRET = randomBytes(32).toString("hex");
  process.env.NODE_ENV = "test";
  delete process.env.REPLIT_DEPLOYMENT;
  delete process.env.GP_ISABELLE_SANDBOX;
  process.env.GP_ISABELLE_SANDBOX_DIRECTORY = directory;
  const { generateToken } = await import("../middleware/security.js");
  const { default: router } = await import("./isabelle-sandbox.js");
  admin = generateToken("sandbox-admin@example.invalid", true);
  user = generateToken("sandbox-viewer@example.invalid", false);
  const app = express(); app.use(express.json()); app.use("/api/isabelle-sandbox", router);
  server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/isabelle-sandbox`;
});
afterAll(async () => {
  await new Promise<void>((resolve, reject) => server?.close(e => e ? reject(e) : resolve()));
  for (const [name, value] of saved) { if (value === undefined) delete process.env[name]; else process.env[name] = value; }
  fs.rmSync(directory, { recursive: true, force: true });
});
async function request(token?: string, body: object = {}) {
  return fetch(`${base}/jobs/${randomUUID()}/run`, {
    method: "POST", headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
}
describe("existing real session/admin authentication at the default-off HTTP boundary", () => {
  it("rejects anonymous self-asserted approval", async () => {
    expect((await request(undefined, { approved: true, isAdmin: true })).status).toBe(401);
  });
  it("rejects a forged bearer token", async () => {
    expect((await request("not-a-session")).status).toBe(401);
  });
  it("rejects a genuine non-administrator session", async () => {
    expect((await request(user)).status).toBe(403);
  });
  it("uses a genuine admin session but remains disabled by default", async () => {
    expect((await request(admin)).status).toBe(503);
    expect(fs.existsSync(path.join(directory, "broker.sqlite"))).toBe(false);
  });
  it("rejects caller-supplied shell/permit fields before touching the broker", async () => {
    expect((await request(admin, { command: "do-not-execute", permit: "forged" })).status).toBe(400);
    expect(fs.existsSync(path.join(directory, "broker.sqlite"))).toBe(false);
  });
  it("refuses production use even when the sandbox flag is set", async () => {
    process.env.GP_ISABELLE_SANDBOX = "1"; process.env.NODE_ENV = "production";
    try { expect((await request(admin)).status).toBe(503); }
    finally { process.env.NODE_ENV = "test"; delete process.env.GP_ISABELLE_SANDBOX; }
    expect(fs.existsSync(path.join(directory, "broker.sqlite"))).toBe(false);
  });
  it("refuses a deployment marker independently of NODE_ENV", async () => {
    process.env.GP_ISABELLE_SANDBOX = "1"; process.env.REPLIT_DEPLOYMENT = "1";
    try { expect((await request(admin)).status).toBe(503); }
    finally { delete process.env.REPLIT_DEPLOYMENT; delete process.env.GP_ISABELLE_SANDBOX; }
    expect(fs.existsSync(path.join(directory, "broker.sqlite"))).toBe(false);
  });
});
