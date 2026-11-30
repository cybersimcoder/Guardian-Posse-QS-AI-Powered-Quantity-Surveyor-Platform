import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import type { Server } from "node:http";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { PgDialect } from "drizzle-orm/pg-core";

const mocks = vi.hoisted(() => ({ execute: vi.fn() }));
vi.mock("@workspace/db", async importOriginal => ({
  ...await importOriginal<object>(), db: { execute: mocks.execute },
}));
import router from "./recruiting-personal-funnel.js";
import { generateToken } from "../middleware/security.js";

let server: Server, base: string, client: pg.Client, dir: string;
const a = "funnel-a@example.invalid", b = "funnel-b@example.invalid";
const fields = ["pendingModeration", "approvedJobs", "activeScouts", "inboxPending", "inboxSent", "inboxReplies"];
beforeAll(async () => {
  // Dedicated disposable PostgreSQL: no recruiting data or shared DB writes.
  dir = mkdtempSync(join(tmpdir(), "personal-funnel-"));
  execFileSync("initdb", ["-D", join(dir, "data"), "-A", "trust", "--no-locale"], { stdio: "ignore" });
  execFileSync("pg_ctl", ["-D", join(dir, "data"), "-l", join(dir, "server.log"), "-o", `-k ${dir} -h ''`, "-w", "start"], { stdio: "ignore" });
  client = new pg.Client({ host: dir, database: "postgres", user: process.env.USER || "runner" });
  await client.connect();
  await client.query(`
    CREATE TABLE recruiting_jobs(id int, posted_by text, moderation_status text, status text);
    CREATE TABLE recruiter_sequences(id int, created_by text, status text);
    CREATE TABLE recruiting_contacts(id int, owner_email text);
    CREATE TABLE recruiter_messages(id int, sequence_id int, contact_id int, status text, sent_at timestamp, approved_by text);
  `);
  const app = express();
  app.use(router);
  await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
  base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
}, 30_000);
afterAll(async () => {
  if (server) await new Promise<void>(resolve => server.close(() => resolve()));
  if (client) await client.end();
  if (dir) {
    try { execFileSync("pg_ctl", ["-D", join(dir, "data"), "-m", "immediate", "-w", "stop"], { stdio: "ignore" }); }
    finally { rmSync(dir, { recursive: true, force: true }); }
  }
});
beforeEach(async () => {
  mocks.execute.mockReset().mockImplementation(query => {
    const compiled = new PgDialect().sqlToQuery(query);
    return client.query(compiled.sql, compiled.params);
  });
  await client.query("TRUNCATE recruiting_jobs, recruiter_sequences, recruiting_contacts, recruiter_messages");
});
function request(owner?: string, headers: Record<string, string> = {}, query = "") {
  return fetch(`${base}/recruiting/my-funnel${query}`, {
    headers: { ...(owner ? { Authorization: `Bearer ${generateToken(owner, false)}` } : {}), ...headers },
  });
}
describe("verified personal funnel", () => {
  it("denies guests, claimed emails, guest workspace IDs and invalid tokens before reading", async () => {
    for (const headers of [{}, { "x-user-email": a }, { "x-recruiting-session": "synthetic-guest" }, { Authorization: "Bearer invalid" }]) {
      const result = await request(undefined, headers);
      expect(result.status).toBe(401);
      expect(result.headers.get("cache-control")).toBe("private, no-store");
    }
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("returns verified true zeros without turning absent aggregates into zeros", async () => {
    const result = await request(a);
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body.scope).toBe("personal");
    for (const field of fields) expect(body[field]).toBe(0);
    mocks.execute.mockResolvedValueOnce({ rows: [] });
    expect((await request(a)).status).toBe(503);
  });
  it("isolates both owners, excludes demos, defines statuses, and preserves approvals and history", async () => {
    await client.query(`
      INSERT INTO recruiting_jobs VALUES
        (1,$1,'pending','draft'),(2,$1,'approved','open'),(3,$1,'approved','closed'),
        (4,$2,'approved','published'),(5,'boot-seed','approved','published');
      INSERT INTO recruiter_sequences VALUES
        (1,$1,'active'),(2,$1,'paused'),(3,$1,'archived'),(4,$2,'active'),(5,'boot-seed-starters','active');
      INSERT INTO recruiting_contacts VALUES (1,$1),(2,$2),(3,'boot-seed');
    `.replaceAll("$1", "'funnel-a@example.invalid'").replaceAll("$2", "'funnel-b@example.invalid'"));
    await client.query(`INSERT INTO recruiter_messages VALUES
      (1,1,1,'draft',NULL,NULL),(2,1,1,'approved',NULL,'human'),
      (3,1,1,'sent',NOW(),'human'),(4,1,1,'replied',NOW(),'human'),
      (5,1,1,'inbound',NULL,NULL),(6,1,1,'sent',NULL,NULL),
      (7,1,2,'draft',NULL,NULL),(8,4,1,'draft',NULL,NULL),
      (9,5,1,'draft',NULL,NULL),(10,1,3,'draft',NULL,NULL),
      (11,3,1,'draft',NULL,NULL),(12,4,2,'inbound',NULL,NULL)`);
    const before = (await client.query("SELECT * FROM recruiter_messages ORDER BY id")).rows;
    const result = await request(a.toUpperCase(), { "x-user-email": b }, `?email=${b}&owner=${b}`);
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      scope: "personal", pendingModeration: 1, approvedJobs: 1, activeScouts: 1,
      inboxPending: 2, inboxSent: 2, inboxReplies: 1,
    });
    expect(await (await request(b)).json()).toMatchObject({ approvedJobs: 1, activeScouts: 1, inboxPending: 0, inboxSent: 0, inboxReplies: 1 });
    expect((await client.query("SELECT * FROM recruiter_messages ORDER BY id")).rows).toEqual(before);
    expect((await request("boot-seed")).status).toBe(401);
  });
  it("returns unavailable on query failures or malformed counts, never fabricated zeros", async () => {
    mocks.execute.mockRejectedValueOnce(Error("synthetic failure"));
    const result = await request(a);
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: "recruiting_funnel_unavailable" });
    mocks.execute.mockResolvedValueOnce({ rows: [{ approvedJobs: -1 }] });
    expect((await request(a)).status).toBe(503);
  });
});
