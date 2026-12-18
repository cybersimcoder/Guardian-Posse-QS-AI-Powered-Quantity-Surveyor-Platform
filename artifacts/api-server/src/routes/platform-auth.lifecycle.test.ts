import express from "express";
import type { Server } from "node:http";
import { PgDialect } from "drizzle-orm/pg-core";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Deliberately isolated in-memory store: no real Hub identities or workspace
// database records are read, changed, seeded, or deleted.
const store = vi.hoisted(() => ({
  users: [] as Record<string, any>[],
  invites: [] as Record<string, any>[],
  sessions: [] as Record<string, any>[],
  sequence: 0,
  serial: Promise.resolve() as Promise<unknown>,
  locks: 0,
  reads: 0,
  transactions: 0,
  lastInviteWhereSql: [] as string[],
  lastInviteUpdateWhereSql: [] as string[],
  ops: [] as Array<{ op: string; inTx: boolean }>,
}));

const COLUMN_TO_PROP: Record<string, string> = {
  id: "id",
  email: "email",
  name: "name",
  password_hash: "passwordHash",
  role: "role",
  active: "active",
  created_at: "createdAt",
  last_login_at: "lastLoginAt",
  created_by: "createdBy",
  token_hash: "tokenHash",
  expires_at: "expiresAt",
  used_at: "usedAt",
};

function matchesPgCondition(row: Record<string, any>, condition: any): boolean {
  if (!condition) return true;
  const dialect = new PgDialect();
  const { sql: querySql, params } = dialect.sqlToQuery(condition);
  const stripParens = (s: string) => {
    let trimmed = s.trim();
    while (trimmed.startsWith("(") && trimmed.endsWith(")")) {
      trimmed = trimmed.slice(1, -1).trim();
    }
    return trimmed;
  };
  const clauses = stripParens(querySql).split(/\s+and\s+/i);
  return clauses.every(raw => {
    const clause = stripParens(raw);
    const isNullMatch = clause.match(/"([^"]+)"\s+is\s+null$/i);
    if (isNullMatch) {
      const prop = COLUMN_TO_PROP[isNullMatch[1]] ?? isNullMatch[1];
      return row[prop] === null || row[prop] === undefined;
    }
    const eqMatch = clause.match(/"([^"]+)"\s*=\s*\$(\d+)$/);
    if (eqMatch) {
      const prop = COLUMN_TO_PROP[eqMatch[1]] ?? eqMatch[1];
      const expected = params[Number(eqMatch[2]) - 1];
      // PostgreSQL NULL semantics: column = NULL evaluates to NULL (falsy), never true.
      if (row[prop] === null || row[prop] === undefined || expected === null || expected === undefined) {
        return false;
      }
      return row[prop] === expected;
    }
    const gtMatch = clause.match(/"([^"]+)"\s*>\s*\$(\d+)$/);
    if (gtMatch) {
      const prop = COLUMN_TO_PROP[gtMatch[1]] ?? gtMatch[1];
      const expected = params[Number(gtMatch[2]) - 1];
      if (row[prop] === null || row[prop] === undefined || expected === null || expected === undefined) {
        return false;
      }
      const toComparable = (v: unknown) =>
        v instanceof Date ? v.getTime() : typeof v === "string" && !Number.isNaN(Date.parse(v)) ? Date.parse(v) : v;
      const leftVal = toComparable(row[prop]);
      const rightVal = toComparable(expected);
      return (leftVal as any) > (rightVal as any);
    }
    throw new Error(`Unsupported SQL predicate in synthetic test store: ${clause}`);
  });
}

vi.mock("@workspace/db", async () => {
  const { PgDialect: Dialect, pgTable: mkTable, text: colText, timestamp: colTimestamp, boolean: colBool, uuid: colUuid } =
    await import("drizzle-orm/pg-core");
  const platformUsersTable = mkTable("platform_users", {
    id: colUuid("id").primaryKey().defaultRandom(),
    email: colText("email").notNull().unique(),
    name: colText("name").notNull(),
    passwordHash: colText("password_hash").notNull(),
    role: colText("role").notNull().default("operator"),
    active: colBool("active").notNull().default(true),
    createdAt: colTimestamp("created_at").defaultNow().notNull(),
    lastLoginAt: colTimestamp("last_login_at"),
    createdBy: colText("created_by"),
  });
  const platformInvitesTable = mkTable("platform_invites", {
    id: colUuid("id").primaryKey().defaultRandom(),
    email: colText("email").notNull(),
    role: colText("role").notNull().default("operator"),
    tokenHash: colText("token_hash").notNull().unique(),
    createdBy: colText("created_by").notNull(),
    createdAt: colTimestamp("created_at").defaultNow().notNull(),
    expiresAt: colTimestamp("expires_at").notNull(),
    usedAt: colTimestamp("used_at"),
  });
  const userSessionsTable = mkTable("user_sessions", {
    id: colUuid("id").primaryKey().defaultRandom(),
    email: colText("email").notNull(),
    name: colText("name"),
    eventType: colText("event_type").notNull(),
    success: colBool("success").notNull().default(true),
    isAdmin: colBool("is_admin").notNull().default(false),
    hasSubscription: colBool("has_subscription").notNull().default(false),
    ipAddress: colText("ip_address"),
    userAgent: colText("user_agent"),
    referrer: colText("referrer"),
    utmSource: colText("utm_source"),
    utmMedium: colText("utm_medium"),
    utmCampaign: colText("utm_campaign"),
    createdAt: colTimestamp("created_at").defaultNow().notNull(),
  });
  const rowsFor = (table: any) =>
    table === platformInvitesTable ? store.invites : table === userSessionsTable ? store.sessions : store.users;
  const tableTag = (table: any) =>
    table === platformInvitesTable ? "invite" : table === userSessionsTable ? "session" : "user";
  const dialect = new Dialect();
  const makeClient = (inTx: boolean): any => {
    const client: any = {
      select(fields?: any) {
        store.reads++;
        let targetTable: any = platformUsersTable;
        let whereClause: any = null;
        let limitCount: number | null = null;
        const query: any = {
          from(table: any) { targetTable = table; return query; },
          where(condition: any) {
            whereClause = condition;
            if (targetTable === platformInvitesTable && condition) {
              store.lastInviteWhereSql.push(dialect.sqlToQuery(condition).sql);
            }
            return query;
          },
          orderBy() { return query; },
          limit(n: number) { limitCount = n; return query; },
          then(resolve: any, reject?: any) {
            return Promise.resolve().then(() => {
              const source = rowsFor(targetTable);
              if (fields?.n) return [{ n: source.length }];
              let result = whereClause ? source.filter(row => matchesPgCondition(row, whereClause)) : [...source];
              if (limitCount !== null) result = result.slice(0, limitCount);
              return result;
            }).then(resolve, reject);
          },
        };
        return query;
      },
      insert(table: any) {
        return {
          values(values: any) {
            const run = async () => {
              await Promise.resolve();
              store.ops.push({ op: `${tableTag(table)}:insert`, inTx });
              const isInvite = table === platformInvitesTable;
              const row = isInvite
                ? { usedAt: null, ...values, id: `synthetic-invite-${++store.sequence}`, createdAt: new Date() }
                : { ...values, id: `synthetic-${++store.sequence}`, createdAt: new Date(), lastLoginAt: null };
              rowsFor(table).push(row);
              return [row];
            };
            let exec: Promise<any[]> | null = null;
            const executeOnce = () => (exec ??= run());
            const result: any = {
              returning: () => executeOnce(),
              then: (resolve: any, reject?: any) => executeOnce().then(resolve, reject),
              catch: (reject: any) => executeOnce().catch(reject),
            };
            return result;
          },
        };
      },
      update(table: any) {
        return {
          set(values: any) {
            return {
              where(condition: any) {
                const run = async () => {
                  await Promise.resolve();
                  store.ops.push({ op: `${tableTag(table)}:update`, inTx });
                  if (table === platformInvitesTable && condition) {
                    const sqlText = dialect.sqlToQuery(condition).sql;
                    store.lastInviteWhereSql.push(sqlText);
                    store.lastInviteUpdateWhereSql.push(sqlText);
                  }
                  const updated: Record<string, any>[] = [];
                  for (const row of rowsFor(table)) {
                    if (matchesPgCondition(row, condition)) {
                      Object.assign(row, values);
                      updated.push(row);
                    }
                  }
                  return updated;
                };
                let exec: Promise<any[]> | null = null;
                const executeOnce = () => (exec ??= run());
                const result: any = {
                  returning: () => executeOnce(),
                  then: (resolve: any, reject?: any) => executeOnce().then(resolve, reject),
                  catch: (reject: any) => executeOnce().catch(reject),
                };
                return result;
              },
            };
          },
        };
      },
      delete(table: any) {
        return {
          where: async (condition: any) => {
            await Promise.resolve();
            store.ops.push({ op: `${tableTag(table)}:delete`, inTx });
            if (table === platformInvitesTable && condition) {
              store.lastInviteWhereSql.push(dialect.sqlToQuery(condition).sql);
            }
            const rows = rowsFor(table);
            const kept = rows.filter(row => !matchesPgCondition(row, condition));
            rows.splice(0, rows.length, ...kept);
          },
        };
      },
      execute: vi.fn(async () => { store.locks++; }),
      transaction(fn: any) {
        store.transactions++;
        const pending = store.serial.then(() => fn(makeClient(true)));
        store.serial = pending.catch(() => {});
        return pending;
      },
    };
    return client;
  };
  const db = makeClient(false);
  return { db, platformUsersTable, platformInvitesTable, userSessionsTable };
});
vi.mock("./mac-owner-auth.js", () => ({ createMacOwnerRouter: () => express.Router() }));
vi.mock("../middleware/security.js", () => {
  function authenticated(req: any, res: any, next: any) {
    const auth = req.headers.authorization;
    if (auth === "Bearer synthetic-installation") {
      req.localOperator = true; req.platformUserId = "synthetic-installation";
    } else if (auth === "Bearer synthetic-human") {
      req.platformUserId = store.users[0]?.id;
      req.platformRole = store.users[0]?.role;
      req.platformEmail = store.users[0]?.email;
    } else return res.status(401).json({ error: "unauthorized" });
    next();
  }
  return {
    generatePlatformToken: () => "synthetic-human", generateLocalOperatorToken: () => "synthetic-installation",
    revokePlatformUserSessions: vi.fn(),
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
beforeEach(() => {
  store.users = [];
  store.invites = [];
  store.sessions = [];
  store.sequence = 0;
  store.locks = 0;
  store.reads = 0;
  store.transactions = 0;
  store.lastInviteWhereSql = [];
  store.lastInviteUpdateWhereSql = [];
  store.ops = [];
  store.serial = Promise.resolve();
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

describe("local human account HTTP lifecycle (synthetic isolated store)", () => {
  it.each(["local", "hosted", ""])("cloud setup denies before any DB access in auth mode %s", async mode => {
    vi.stubGlobal("__GP_CLOUD_FIRST_ADMIN_DENIED__", true);
    vi.stubEnv("GP_AUTH_MODE", mode);
    const response = await post("setup", {
      email: "unapproved@example.test", name: "Unapproved", password,
      cloudFirstAdminDenied: false, approved: true,
    }, "synthetic-installation");
    expect(response.status).toBe(403);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect((await response.json()).error).toBe("cloud_first_admin_enrollment_closed");
    expect(store.reads).toBe(0);
    expect(store.locks).toBe(0);
    expect(store.users).toHaveLength(0);
  });
  it("cloud denial survives an emptied user table and does not expose existing identities", async () => {
    vi.stubGlobal("__GP_CLOUD_FIRST_ADMIN_DENIED__", true);
    store.users.push({ id: "preserved", active: false, role: "superAdmin" });
    expect((await post("setup", {})).status).toBe(403);
    expect(store.users).toHaveLength(1);
    store.users = [];
    expect((await post("setup", {})).status).toBe(403);
    expect(store.reads).toBe(0);
    expect(store.users).toHaveLength(0);
  });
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
  it("lists pending invites with IS NULL semantics and deletes earlier unused invites on replacement", async () => {
    const setup = await post("setup", { email: "human@example.test", name: "Synthetic human", password });
    expect(setup.status).toBe(200);

    store.invites.push(
      {
        id: "synthetic-invite-used",
        email: "invitee@example.test",
        role: "operator",
        tokenHash: "used-token-hash",
        createdBy: "human@example.test",
        createdAt: new Date(Date.now() - 86_400_000),
        expiresAt: new Date(Date.now() + 86_400_000),
        usedAt: new Date(Date.now() - 3_600_000),
      },
      {
        id: "synthetic-invite-expired",
        email: "expired@example.test",
        role: "viewer",
        tokenHash: "expired-token-hash",
        createdBy: "human@example.test",
        createdAt: new Date(Date.now() - 10 * 86_400_000),
        expiresAt: new Date(Date.now() - 60_000),
        usedAt: null,
      },
    );

    const firstInviteRes = await post("invite", { email: "invitee@example.test", role: "operator" }, "synthetic-human");
    expect(firstInviteRes.status).toBe(200);
    const firstInviteBody = await firstInviteRes.json();
    expect(firstInviteBody.inviteToken).toBeTruthy();

    const otherInviteRes = await post("invite", { email: "other@example.test", role: "viewer" }, "synthetic-human");
    expect(otherInviteRes.status).toBe(200);

    const listBefore = await fetch(`${base}/platform/users`, {
      headers: { Authorization: "Bearer synthetic-human" },
    });
    expect(listBefore.status).toBe(200);
    const listBeforeBody = await listBefore.json();
    expect(listBeforeBody.pendingInvites.map((inv: any) => inv.email).sort()).toEqual([
      "invitee@example.test",
      "other@example.test",
    ]);

    const firstStoredId = listBeforeBody.pendingInvites.find((inv: any) => inv.email === "invitee@example.test").id;

    const replacementRes = await post("invite", { email: "invitee@example.test", role: "admin" }, "synthetic-human");
    expect(replacementRes.status).toBe(200);
    const replacementBody = await replacementRes.json();
    expect(replacementBody.inviteToken).toBeTruthy();
    expect(replacementBody.inviteToken).not.toBe(firstInviteBody.inviteToken);

    const listAfter = await fetch(`${base}/platform/users`, {
      headers: { Authorization: "Bearer synthetic-human" },
    });
    expect(listAfter.status).toBe(200);
    const listAfterBody = await listAfter.json();
    const inviteePending = listAfterBody.pendingInvites.filter((inv: any) => inv.email === "invitee@example.test");
    expect(inviteePending).toHaveLength(1);
    expect(inviteePending[0].id).not.toBe(firstStoredId);
    expect(inviteePending[0].role).toBe("admin");
    expect(listAfterBody.pendingInvites.some((inv: any) => inv.email === "other@example.test")).toBe(true);
    expect(store.invites.some(inv => inv.id === "synthetic-invite-used")).toBe(true);

    const oldAccept = await post("accept-invite", {
      token: firstInviteBody.inviteToken,
      name: "Invitee",
      password: nextPassword,
    });
    expect(oldAccept.status).toBe(400);
    expect((await oldAccept.json()).error).toBe("invite_invalid_or_expired");

    const newAccept = await post("accept-invite", {
      token: replacementBody.inviteToken,
      name: "Invitee",
      password: nextPassword,
    });
    expect(newAccept.status).toBe(200);

    expect(store.lastInviteWhereSql.some(s => /"used_at"\s+is\s+null/i.test(s))).toBe(true);
    expect(store.lastInviteWhereSql.some(s => /"used_at"\s*=/i.test(s))).toBe(false);
  });

  it("serializes simultaneous invite replacements in a transaction without leaving duplicate active invites", async () => {
    const setup = await post("setup", { email: "human@example.test", name: "Synthetic human", password });
    expect(setup.status).toBe(200);

    store.ops = [];
    store.locks = 0;
    store.transactions = 0;

    const replies = await Promise.all([
      post("invite", { email: "race-invitee@example.test", role: "operator" }, "synthetic-human"),
      post("invite", { email: "race-invitee@example.test", role: "admin" }, "synthetic-human"),
    ]);

    expect(replies.map(r => r.status)).toEqual([200, 200]);
    const bodies = await Promise.all(replies.map(r => r.json()));
    expect(bodies[0].inviteToken).toBeTruthy();
    expect(bodies[1].inviteToken).toBeTruthy();
    expect(bodies[0].inviteToken).not.toBe(bodies[1].inviteToken);

    expect(store.transactions).toBe(2);
    expect(store.locks).toBe(2);
    expect(store.ops.filter(o => o.op.startsWith("invite:")).every(o => o.inTx)).toBe(true);

    const activeForEmail = store.invites.filter(inv => inv.email === "race-invitee@example.test" && inv.usedAt === null);
    expect(activeForEmail).toHaveLength(1);

    // Exactly one of the two tokens should remain valid; the superseded one must be rejected.
    const acceptReplies = await Promise.all(
      bodies.map(b => post("accept-invite", {
        token: b.inviteToken,
        name: "Race Invitee",
        password: nextPassword,
      }))
    );
    expect(acceptReplies.map(r => r.status).sort()).toEqual([200, 400]);
    expect(store.users.filter(u => u.email === "race-invitee@example.test")).toHaveLength(1);
  });

  it("atomically claims an unused invite in a transaction during simultaneous accept-invite requests", async () => {
    const setup = await post("setup", { email: "human@example.test", name: "Synthetic human", password });
    expect(setup.status).toBe(200);

    const inviteRes = await post("invite", { email: "concurrent-accept@example.test", role: "operator" }, "synthetic-human");
    expect(inviteRes.status).toBe(200);
    const { inviteToken } = await inviteRes.json();

    store.ops = [];
    store.transactions = 0;
    store.lastInviteUpdateWhereSql = [];

    const replies = await Promise.all([
      post("accept-invite", { token: inviteToken, name: "First Accepter", password: nextPassword }),
      post("accept-invite", { token: inviteToken, name: "Second Accepter", password: nextPassword }),
    ]);

    const statuses = replies.map(r => r.status).sort();
    expect(statuses).toEqual([200, 409]);

    const payloads = await Promise.all(replies.map(r => r.json()));
    const rejected = payloads.find(p => p.error);
    expect(rejected?.error).toBe("invite_already_used");

    expect(store.users.filter(u => u.email === "concurrent-accept@example.test")).toHaveLength(1);
    expect(store.invites.filter(inv => inv.email === "concurrent-accept@example.test" && inv.usedAt !== null)).toHaveLength(1);

    // Verify atomic claim ran inside a transaction with WHERE id = ... AND used_at IS NULL before user insert
    expect(store.transactions).toBeGreaterThanOrEqual(1);
    const claimIdx = store.ops.findIndex(o => o.op === "invite:update" && o.inTx);
    const userInsertIdx = store.ops.findIndex(o => o.op === "user:insert" && o.inTx);
    expect(claimIdx).toBeGreaterThanOrEqual(0);
    expect(userInsertIdx).toBeGreaterThan(claimIdx);
    expect(
      store.lastInviteUpdateWhereSql.some(
        sqlText => /"id"\s*=\s*\$\d+/i.test(sqlText) && /"used_at"\s+is\s+null/i.test(sqlText),
      ),
    ).toBe(true);
  });
});
