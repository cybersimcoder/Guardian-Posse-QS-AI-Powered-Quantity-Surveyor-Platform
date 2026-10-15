import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { generateKeyPairSync, randomUUID, sign } from "node:crypto";
import { createMacOwnerRouter } from "./mac-owner-auth.js";
import { macOwnerProtocol as protocol } from "../lib/macOwnerAccess.js";

const keys = generateKeyPairSync("ed25519");
const publicKey = keys.publicKey.export({ type: "spki", format: "pem" }).toString();
const targetOrigin = "http://127.0.0.1:5173";
const pin = { schema: 1, installationId: randomUUID(), ownerUserId: randomUUID(),
  ownerUid: 501, publicKey, keyId: protocol.keyId(publicKey), allowedOrigins: [targetOrigin] };
let server: Server, base: string, clock: number;
let user: any;
let enabled: boolean;
const issue = vi.fn(() => "fixture-owner-session");
const owner = vi.fn(async () => user);
const verifySession = vi.fn((token: string) => token === "verified-owner"
  ? { userId: pin.ownerUserId, email: "local-owner@example.test", name: "Existing owner", role: "admin", macOwner: true }
  : null);
beforeEach(async () => {
  clock = Date.now(); enabled = true; issue.mockClear(); owner.mockClear();
  user = { id: pin.ownerUserId, email: "local-owner@example.test", name: "Existing owner", active: true, role: "admin" };
  const app = express();
  app.use(express.json());
  app.use((_req, res, next) => { res.setHeader("Cache-Control", "private, no-store"); next(); });
  app.use(createMacOwnerRouter({ enabled: () => enabled, pin: () => pin, now: () => clock, owner, issue, verifySession }));
  app.get("/unrelated-private-read", (_req, res) => res.json({ ok: true }));
  server = await new Promise<Server>(resolve => { const s = app.listen(0, "127.0.0.1", () => resolve(s)); });
  const address = server.address() as { port: number };
  base = `http://127.0.0.1:${address.port}/platform/mac-owner`;
});
it("preserves unrelated private route caching headers outside the owner namespace", async () => {
  const response = await fetch(new URL("/unrelated-private-read", base));
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("private, no-store");
});
afterEach(async () => { await new Promise<void>(resolve => server.close(() => resolve())); });
const post = async (route: string, body: any, headers: Record<string, string> = {}) => {
  const r = await fetch(`${base}/${route}`, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
async function proof() {
  const { body } = await post("challenge", { targetOrigin });
  const c = body.challenge;
  const signed = { id: c.id, signature: sign(null, protocol.message(c), keys.privateKey).toString("base64url") };
  return { c, signed };
}
async function handoff() {
  const { signed } = await proof();
  return (await post("prove", signed)).body.code;
}
const browser = { Origin: targetOrigin, "X-GP-Local-Operator": "1" };

describe("device-bound native owner unlock", () => {
  it("renews a verified current owner without changing identity", async () => {
    const r = await post("renew", {}, { Authorization: "Bearer verified-owner" });
    expect(r.status).toBe(200);
    expect(r.body.token).toBe("fixture-owner-session");
    expect(issue).toHaveBeenCalledWith(user, pin);
  });
  it("transfers a verified owner using a new single-use browser grant", async () => {
    const r = await post("transfer", { targetOrigin }, { Authorization: "Bearer verified-owner" });
    expect(r.status).toBe(200);
    expect(r.body).not.toHaveProperty("token");
    expect((await post("claim", { code: r.body.code }, browser)).status).toBe(200);
    expect((await post("claim", { code: r.body.code }, browser)).status).toBe(403);
  });
  it.each(["role", "email", "name"])("refuses renewal and transfer after the account's %s changes", async field => {
    user[field] = field === "role" ? "superAdmin" : "changed";
    for (const route of ["renew", "transfer"]) {
      expect((await post(route, { targetOrigin }, { Authorization: "Bearer verified-owner" })).status).toBe(403);
    }
    expect(issue).not.toHaveBeenCalled();
  });
  it("preserves the exact existing identity and role without account creation or mutation", async () => {
    const r = await post("claim", { code: await handoff() }, browser);
    expect(r.status).toBe(200);
    expect(r.body.user).toEqual({ id: user.id, email: user.email, name: user.name, role: "admin", identityKind: "authenticated-local-owner" });
    expect(issue).toHaveBeenCalledWith(user, pin);
  });
  it("consumes proof exactly once, including concurrent requests", async () => {
    const { signed } = await proof();
    const results = await Promise.all([post("prove", signed), post("prove", signed)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 403]);
  });
  it("consumes browser handoff exactly once", async () => {
    const code = await handoff();
    const results = await Promise.all([post("claim", { code }, browser), post("claim", { code }, browser)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 403]);
    expect(issue).toHaveBeenCalledTimes(1);
  });
  it("rejects tampered signatures and burns the nonce", async () => {
    const { signed } = await proof();
    expect((await post("prove", { ...signed, signature: "A".repeat(86) })).status).toBe(403);
    expect((await post("prove", signed)).status).toBe(403);
  });
  it("rejects expired challenge and handoff", async () => {
    const { signed } = await proof(); clock += 30_001;
    expect((await post("prove", signed)).status).toBe(403);
    const code = await handoff(); clock += 60_001;
    expect((await post("claim", { code }, browser)).status).toBe(403);
  });
  it.each([
    { Origin: "https://attacker.example" },
    { "X-Forwarded-For": "127.0.0.1" },
    { "Sec-Fetch-Site": "cross-site" },
  ])("rejects forwarded or foreign requests: %j", async headers => {
    expect((await post("challenge", { targetOrigin }, headers)).status).toBe(403);
    expect(issue).not.toHaveBeenCalled();
  });
  it("refuses non-enrolled application origins and cloud runtime", async () => {
    expect((await post("challenge", { targetOrigin: "http://127.0.0.1:9999" })).status).toBe(403);
    enabled = false;
    expect((await post("challenge", { targetOrigin })).status).toBe(403);
  });
  it("binds browser claim to its enrolled origin and burns mismatched grants", async () => {
    const code = await handoff();
    expect((await post("claim", { code }, { ...browser, Origin: "http://127.0.0.1:9999" })).status).toBe(403);
    expect((await post("claim", { code }, browser)).status).toBe(403);
  });
  it.each(["operator", "viewer", "inactive", "missing"])("refuses changed account authority: %s", async change => {
    const code = await handoff();
    if (change === "missing") user = undefined;
    else if (change === "inactive") user.active = false;
    else user.role = change;
    expect((await post("claim", { code }, browser)).status).toBe(403);
    expect(issue).not.toHaveBeenCalled();
  });
  it("does not grant browser authority from an unsigned direct request", async () => {
    expect((await post("claim", { code: "A".repeat(43) }, browser)).status).toBe(403);
    expect((await post("transfer", { targetOrigin })).status).toBe(403);
    expect((await post("renew", {})).status).toBe(403);
  });
});
