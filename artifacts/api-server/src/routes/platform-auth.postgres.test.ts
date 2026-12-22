import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import type { Server } from "node:http";
import os from "node:os";
import path from "node:path";
import express from "express";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

// Never connect to the application's DATABASE_URL or mutate its schema. Each
// run owns a fresh native PostgreSQL cluster with no TCP listener or real data.
const fixture = vi.hoisted(() => {
  if (!process.env.SESSION_SECRET) {
    process.env.SESSION_SECRET = "disposable-platform-auth-pg-test-secret";
  }
  return {
    pool: null as pg.Pool | null,
    db: null as ReturnType<typeof drizzle> | null,
  };
});

vi.mock("@workspace/db", async () => {
  const schema = await import("@workspace/db/schema");
  const db = new Proxy({} as Record<string, unknown>, {
    get(_target, prop: string | symbol) {
      if (!fixture.db) throw new Error("Disposable PostgreSQL db not initialized");
      const value = (fixture.db as unknown as Record<string | symbol, unknown>)[prop];
      return typeof value === "function" ? value.bind(fixture.db) : value;
    },
  });
  const pool = new Proxy({} as Record<string, unknown>, {
    get(_target, prop: string | symbol) {
      if (!fixture.pool) throw new Error("Disposable PostgreSQL pool not initialized");
      const value = (fixture.pool as unknown as Record<string | symbol, unknown>)[prop];
      return typeof value === "function" ? value.bind(fixture.pool) : value;
    },
  });
  return { ...schema, db, pool };
});

import router from "./platform-auth.js";

const PLATFORM_TABLES_DDL = `
  CREATE TABLE platform_users (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL UNIQUE,
    name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL DEFAULT 'operator',
    active boolean NOT NULL DEFAULT true,
    created_at timestamp NOT NULL DEFAULT now(),
    last_login_at timestamp,
    created_by text,
    mfa_enabled boolean NOT NULL DEFAULT false,
    mfa_secret_encrypted text,
    mfa_enrolled_at timestamp,
    mfa_last_used_step bigint,
    mfa_recovery_hashes jsonb NOT NULL DEFAULT '[]'::jsonb,
    mfa_failed_attempts integer NOT NULL DEFAULT 0,
    mfa_locked_until timestamp
  );
  CREATE TABLE platform_invites (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    email text NOT NULL,
    role text NOT NULL DEFAULT 'operator',
    token_hash text NOT NULL UNIQUE,
    created_by text NOT NULL,
    created_at timestamp NOT NULL DEFAULT now(),
    expires_at timestamp NOT NULL,
    used_at timestamp
  );
`;

describe("platform-auth invite lookup and replacement against disposable PostgreSQL", () => {
  let root = "";
  let started = false;
  let server: Server | undefined;
  let base = "";

  const port = 55439;
  const adminPassword = "DisposableAdminPassword123!";
  const inviteePassword = "DisposableInviteePassword123!";
  const childEnv = { PATH: process.env.PATH, HOME: os.tmpdir(), LC_ALL: "C.UTF-8" };

  const runPg = (command: string, args: string[]) =>
    execFileSync(command, args, { env: childEnv, stdio: "pipe", timeout: 30000 });

  async function post(action: string, body: unknown, bearer?: string) {
    return fetch(`${base}/platform/${action}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  beforeAll(async () => {
    root = mkdtempSync(path.join(os.tmpdir(), "platform-auth-pg-"));
    mkdirSync(path.join(root, "socket"), { mode: 0o700 });
    runPg("initdb", ["-D", path.join(root, "data"), "--auth=trust", "--username=postgres"]);
    runPg("pg_ctl", [
      "-D", path.join(root, "data"),
      "-l", path.join(root, "server.log"),
      "-o", `-p ${port} -k ${path.join(root, "socket")} -c listen_addresses=''`,
      "-w", "-t", "20", "start",
    ]);
    started = true;

    const pool = new pg.Pool({
      host: path.join(root, "socket"),
      port,
      user: "postgres",
      database: "postgres",
      password: "",
      max: 10,
      connectionTimeoutMillis: 3000,
    });
    fixture.pool = pool;
    fixture.db = drizzle(pool);
    await pool.query(PLATFORM_TABLES_DDL);

    const app = express();
    app.use(express.json());
    app.use(router);
    server = app.listen(0, "127.0.0.1");
    await new Promise<void>(resolve => server!.once("listening", resolve));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  }, 60000);

  afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve, reject) =>
        server!.close(error => (error ? reject(error) : resolve())),
      );
    }
    await fixture.pool?.end();
    fixture.pool = null;
    fixture.db = null;
    if (started) {
      runPg("pg_ctl", ["-D", path.join(root, "data"), "-m", "immediate", "-w", "stop"]);
    }
    if (root) rmSync(root, { recursive: true, force: true });
  });

  beforeEach(async () => {
    await fixture.pool!.query("TRUNCATE platform_invites, platform_users");
  });

  it("lists only unused unexpired pendingInvites, replaces only unused invites for the same email, and accepts only the replacement token", async () => {
    const setupRes = await post("setup", {
      email: "admin@example.test",
      name: "Disposable Admin",
      password: adminPassword,
    });
    expect(setupRes.status).toBe(200);
    const setupBody = await setupRes.json();
    const adminToken = setupBody.token as string;
    expect(adminToken).toBeTruthy();

    // Seed a historical used invite for the target email and an expired unused invite
    // for another email directly in PostgreSQL.
    const { rows: [usedRow] } = await fixture.pool!.query<{ id: string }>(
      `INSERT INTO platform_invites (email, role, token_hash, created_by, created_at, expires_at, used_at)
       VALUES ($1, 'operator', $2, 'admin@example.test', now() - interval '1 day', now() + interval '1 day', now() - interval '1 hour')
       RETURNING id`,
      ["invitee@example.test", "used-historical-token-hash"],
    );
    const { rows: [expiredRow] } = await fixture.pool!.query<{ id: string }>(
      `INSERT INTO platform_invites (email, role, token_hash, created_by, created_at, expires_at, used_at)
       VALUES ($1, 'viewer', $2, 'admin@example.test', now() - interval '10 days', now() - interval '1 minute', NULL)
       RETURNING id`,
      ["expired@example.test", "expired-unused-token-hash"],
    );

    const firstInviteRes = await post(
      "invite",
      { email: "invitee@example.test", role: "operator" },
      adminToken,
    );
    expect(firstInviteRes.status).toBe(200);
    const firstInviteBody = await firstInviteRes.json();
    expect(firstInviteBody.inviteToken).toBeTruthy();

    const otherInviteRes = await post(
      "invite",
      { email: "other@example.test", role: "viewer" },
      adminToken,
    );
    expect(otherInviteRes.status).toBe(200);

    // GET /platform/users should return only unused, unexpired invites.
    const listBeforeRes = await fetch(`${base}/platform/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listBeforeRes.status).toBe(200);
    const listBeforeBody = await listBeforeRes.json();
    expect(listBeforeBody.pendingInvites.map((inv: any) => inv.email).sort()).toEqual([
      "invitee@example.test",
      "other@example.test",
    ]);
    expect(listBeforeBody.pendingInvites.every((inv: any) => inv.usedAt === null)).toBe(true);

    const firstStoredId = listBeforeBody.pendingInvites.find(
      (inv: any) => inv.email === "invitee@example.test",
    ).id as string;
    expect(firstStoredId).not.toBe(usedRow.id);

    // Re-inviting the same email (different casing) deletes earlier unused invites
    // for that email while keeping its historical used invite and other emails' invites.
    const replacementRes = await post(
      "invite",
      { email: "Invitee@Example.Test", role: "admin" },
      adminToken,
    );
    expect(replacementRes.status).toBe(200);
    const replacementBody = await replacementRes.json();
    expect(replacementBody.inviteToken).toBeTruthy();
    expect(replacementBody.inviteToken).not.toBe(firstInviteBody.inviteToken);

    const listAfterRes = await fetch(`${base}/platform/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listAfterRes.status).toBe(200);
    const listAfterBody = await listAfterRes.json();
    const inviteePending = listAfterBody.pendingInvites.filter(
      (inv: any) => inv.email === "invitee@example.test",
    );
    expect(inviteePending).toHaveLength(1);
    expect(inviteePending[0].id).not.toBe(firstStoredId);
    expect(inviteePending[0].role).toBe("admin");
    expect(
      listAfterBody.pendingInvites.some((inv: any) => inv.email === "other@example.test"),
    ).toBe(true);

    // Inspect PostgreSQL rows directly to confirm deletion vs preservation.
    const { rows: dbInvitesAfterReplace } = await fixture.pool!.query<{
      id: string;
      email: string;
      role: string;
      used_at: Date | null;
    }>("SELECT id, email, role, used_at FROM platform_invites");

    expect(dbInvitesAfterReplace.some(row => row.id === firstStoredId)).toBe(false);
    expect(dbInvitesAfterReplace.some(row => row.id === usedRow.id && row.used_at !== null)).toBe(true);
    expect(dbInvitesAfterReplace.some(row => row.id === expiredRow.id)).toBe(true);
    expect(dbInvitesAfterReplace.filter(row => row.email === "invitee@example.test")).toHaveLength(2);

    // Accepting the replaced (earlier) token must fail and create no user.
    const oldAcceptRes = await post("accept-invite", {
      token: firstInviteBody.inviteToken,
      name: "Invitee",
      password: inviteePassword,
    });
    expect(oldAcceptRes.status).toBe(400);
    expect((await oldAcceptRes.json()).error).toBe("invite_invalid_or_expired");

    const { rows: usersAfterOldAccept } = await fixture.pool!.query<{ email: string }>(
      "SELECT email FROM platform_users WHERE email = $1",
      ["invitee@example.test"],
    );
    expect(usersAfterOldAccept).toHaveLength(0);

    // Accepting the replacement token must succeed, create the user, and mark the invite used.
    const newAcceptRes = await post("accept-invite", {
      token: replacementBody.inviteToken,
      name: "Invitee",
      password: inviteePassword,
    });
    expect(newAcceptRes.status).toBe(200);
    const newAcceptBody = await newAcceptRes.json();
    expect(newAcceptBody.ok).toBe(true);
    expect(newAcceptBody.token).toBeTruthy();
    expect(newAcceptBody.user).toMatchObject({
      email: "invitee@example.test",
      name: "Invitee",
      role: "admin",
    });

    // Re-accepting the replacement token must fail as already used.
    const replayAcceptRes = await post("accept-invite", {
      token: replacementBody.inviteToken,
      name: "Invitee",
      password: inviteePassword,
    });
    expect(replayAcceptRes.status).toBe(409);
    expect((await replayAcceptRes.json()).error).toBe("invite_already_used");

    // GET /platform/users now includes the new user and omits the consumed invite.
    const listFinalRes = await fetch(`${base}/platform/users`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(listFinalRes.status).toBe(200);
    const listFinalBody = await listFinalRes.json();
    expect(listFinalBody.users.map((u: any) => u.email).sort()).toEqual([
      "admin@example.test",
      "invitee@example.test",
    ]);
    expect(listFinalBody.pendingInvites.map((inv: any) => inv.email)).toEqual([
      "other@example.test",
    ]);

    // Both the historical used invite and the newly consumed replacement invite exist with used_at set.
    const { rows: finalInviteeRows } = await fixture.pool!.query<{
      id: string;
      used_at: Date | null;
    }>(
      "SELECT id, used_at FROM platform_invites WHERE email = $1",
      ["invitee@example.test"],
    );
    expect(finalInviteeRows).toHaveLength(2);
    expect(finalInviteeRows.every(row => row.used_at instanceof Date)).toBe(true);
  });
});
