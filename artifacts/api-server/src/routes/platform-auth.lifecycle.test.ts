import express from "express";
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Deliberately isolated in-memory single-account store: no real Hub identities
// or workspace database records are read, changed, seeded, or deleted.
const store = vi.hoisted(() => ({
  users: [] as Record<string, any>[], sequence: 0,
  serial: Promise.resolve() as Promise<unknown>, locks: 0,
}));
vi.mock("@workspace/db", () => {
  const table = { id: "id", email: "email", name: "name", role: "role", active: "active",
    createdAt: "createdAt", lastLoginAt: "lastLoginAt" };
  const db: any = {
    select(fields?: any) {
      const query: any = { from: () => query, where: () => query, limit: () => query,
        then: (resolve: any) => Promise.resolve(fields?.n ? [{ n: store.users.length }] : store.users).then(resolve) };
      return query;
    },
    insert() { return { values(values: any) { return { returning: async () => {
      const user = { ...values, id: `synthetic-${++store.sequence}`, createdAt: new Date(), lastLoginAt: null };
      store.users.push(user); return [user];
    } }; } }; },
    update() { return { set(values: any) { return { where: async () => {
      for (const user of store.users) Object.assign(user, values);
    } }; } }; },
    execute: vi.fn(async () => { store.locks++; }),
    transaction(fn: any) {
      const pending = store.serial.then(() => fn(db));
      store.serial = pending.catch(() => {});
      return pending;
    },
  };
  return { db, platformUsersTable: table, platformInvitesTable: {} };
});
vi.mock("./mac-owner-auth.js", () => ({ createMacOwnerRouter: () => express.Router() }));
vi.mock("../middleware/security.js", () => {
  function authenticated(req: any, res: any, next: any) {
    const auth = req.headers.authorization;
    if (auth === "Bearer synthetic-installation") {
      req.localOperator = true; req.platformUserId = "synthetic-installation";
    } else if (auth === "Bearer synthetic-human") {
      req.platformUserId = store.users[0]?.id;
    } else return res.status(401).json({ error: "unauthorized" });
    next();
  }
  return {
    generatePlatformToken: () => "synthetic-human", generateLocalOperatorToken: () => "synthetic-installation",
    requirePlatformAuth: authenticated, requirePlatformAdmin: authenticated, requirePlatformSuperAdmin: authenticated,
  };
});
import router from "./platform-auth.js";

let server: Server, base = "";
const password = "SyntheticOldPassword123!";
const nextPassword = "SyntheticNewPassword123!";
async function post(action: string, body: unknown, bearer?: string) {
  return fetch(`${base}/platform/${action}`, { method: "POST",
    headers: { "Content-Type": "application/json", ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body) });
}
beforeAll(async () => {
  const app = express(); app.use(express.json()); app.use(router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>(resolve => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });
beforeEach(() => { store.users = []; store.sequence = 0; store.locks = 0; store.serial = Promise.resolve(); });

describe("local human account HTTP lifecycle (synthetic isolated store)", () => {
  it("sets up, reads back the actual superAdmin, logs in and changes only the own password", async () => {
    const created = await post("setup", { email: "human@example.test", name: "Synthetic human", password });
    expect(created.status).toBe(200);
    expect(store.locks).toBe(1);
    const me = await fetch(`${base}/platform/me`, { headers: { Authorization: "Bearer synthetic-human" } });
    expect((await me.json()).user.role).toBe("superAdmin");
    expect((await post("login", { email: "human@example.test", password })).status).toBe(200);
    const changed = await post("change-password", { currentPassword: password, newPassword: nextPassword }, "synthetic-human");
    expect(changed.status).toBe(200);
    expect(changed.headers.get("cache-control")).toContain("no-store");
    expect((await post("login", { email: "human@example.test", password })).status).toBe(401);
    expect((await post("login", { email: "human@example.test", password: nextPassword })).status).toBe(200);
    expect(store.users).toHaveLength(1);
    expect(store.users[0].role).toBe("superAdmin");
  });
  it("serializes two first-account attempts and preserves the first identity", async () => {
    const replies = await Promise.all([1, 2].map(i => post("setup", {
      email: `human-${i}@example.test`, name: "Synthetic human", password,
    })));
    expect(replies.map(response => response.status).sort()).toEqual([200, 409]);
    expect(store.users).toHaveLength(1);
    expect(store.locks).toBeGreaterThanOrEqual(1);
    expect((await post("setup", { email: "third@example.test", name: "Third", password })).status).toBe(409);
  });
  it("refuses installation-operator password changes without creating a user", async () => {
    expect((await post("change-password", { currentPassword: password, newPassword: nextPassword },
      "synthetic-installation")).status).toBe(403);
    expect(store.users).toHaveLength(0);
  });
  it("refuses a wrong current password and an inactive human without changing the hash", async () => {
    await post("setup", { email: "human@example.test", name: "Synthetic human", password });
    const hash = store.users[0].passwordHash;
    expect((await post("change-password", { currentPassword: "incorrect", newPassword: nextPassword },
      "synthetic-human")).status).toBe(401);
    store.users[0].active = false;
    expect((await post("change-password", { currentPassword: password, newPassword: nextPassword },
      "synthetic-human")).status).toBe(401);
    expect(store.users[0].passwordHash).toBe(hash);
  });
});
