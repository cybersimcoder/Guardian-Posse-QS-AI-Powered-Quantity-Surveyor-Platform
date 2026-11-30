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
    CREATE TABLE recruiting_jobs(id int, posted_by text, moderation_status text, status text,
      title text DEFAULT 'Synthetic job', description text DEFAULT 'Synthetic job content');
    CREATE TABLE recruiter_sequences(id int, created_by text, status text,
      name text DEFAULT 'Synthetic scout', brief text DEFAULT 'Synthetic scout content');
    CREATE TABLE recruiting_contacts(id int, owner_email text);
    CREATE TABLE recruiter_messages(id int, sequence_id int, contact_id int, status text, sent_at timestamp, approved_by text,
      subject text DEFAULT 'Synthetic message', body_md text DEFAULT 'Synthetic message content');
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
  it("protects every record view and rejects unknown views without querying", async () => {
    for (const field of fields) {
      for (const headers of [{}, { "x-user-email": a }, { "x-recruiting-session": "synthetic-guest" }, { Authorization: "Bearer invalid" }]) {
        const result = await request(undefined, headers, `/${field}`);
        expect(result.status).toBe(401);
        expect(result.headers.get("cache-control")).toBe("private, no-store");
      }
      for (const owner of ["boot-seed-starters", "guest:synthetic", "unverified:synthetic"]) {
        expect((await request(owner, {}, `/${field}`)).status).toBe(401);
      }
    }
    expect((await request(a, {}, "/constructor")).status).toBe(400);
    expect(mocks.execute).not.toHaveBeenCalled();
  });
  it("returns verified true zeros without turning absent aggregates into zeros", async () => {
    const result = await request(a);
    expect(result.status).toBe(200);
    const body = await result.json();
    expect(body.scope).toBe("personal");
    for (const field of fields) expect(body[field]).toBe(0);
    for (const field of fields) {
      const records = await request(a, {}, `/${field}`);
      expect(records.status).toBe(200);
      expect(await records.json()).toMatchObject({ scope: "personal", view: field, total: 0, records: [] });
    }
    mocks.execute.mockResolvedValueOnce({ rows: [] });
    expect((await request(a)).status).toBe(503);
  });
  it("isolates both owners, excludes demos, defines statuses, and preserves approvals and history", async () => {
    await client.query(`
      INSERT INTO recruiting_jobs VALUES
        (1,$1,'pending','draft'),(2,$1,'approved','open'),(3,$1,'approved','closed'),
        (4,$2,'approved','published'),(5,'boot-seed','approved','published'),
        (6,$1,'pending','closed'),(7,$1,'approved','published'),
        (8,$1,'rejected','open'),(9,$1,'approved','draft');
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
      (11,3,1,'draft',NULL,NULL),(12,4,2,'inbound',NULL,NULL),
      (13,2,1,'inbound',NULL,NULL),(14,3,1,'replied',NOW(),'human'),
      (15,1,1,'replied',NULL,'human'),(16,1,1,'failed',NOW(),'human'),
      (17,4,1,'inbound',NULL,NULL),(18,1,2,'sent',NOW(),'human'),
      (19,1,1,'bounced',NOW(),'human'),(20,1,1,'rejected',NULL,NULL)`);
    const tables = ["recruiting_jobs", "recruiter_sequences", "recruiting_contacts", "recruiter_messages"];
    const before = await Promise.all(tables.map(async table => (await client.query(`SELECT * FROM ${table} ORDER BY id`)).rows));
    const result = await request(a.toUpperCase(), { "x-user-email": b }, `?email=${b}&owner=${b}`);
    expect(result.status).toBe(200);
    expect(await result.json()).toMatchObject({
      scope: "personal", pendingModeration: 2, approvedJobs: 2, activeScouts: 1,
      inboxPending: 2, inboxSent: 3, inboxReplies: 2,
    });
    const expectedA = [[6, 1], [7, 2], [1], [11, 1], [14, 4, 3], [13, 5]];
    const expectedB = [[], [4], [4], [], [], [12]];
    for (const [owner, expected] of [[a, expectedA], [b, expectedB]] as const) {
      const counts = await (await request(owner)).json();
      for (const [index, field] of fields.entries()) {
        const records = await request(owner.toUpperCase(), { "x-user-email": owner === a ? b : a }, `/${field}?owner=${owner === a ? b : a}&email=boot-seed`);
        expect(records.status).toBe(200);
        expect(records.headers.get("cache-control")).toBe("private, no-store");
        const body = await records.json();
        expect(body.scope).toBe("personal");
        expect(body.view).toBe(field);
        expect(body.total).toBe(counts[field]);
        expect(body.records).toHaveLength(counts[field]);
        expect(body.records.map((row: { id: number }) => row.id)).toEqual(expected[index]);
        expect(body.records.every((row: { body: string }) => row.body.startsWith("Synthetic"))).toBe(true);
      }
    }
    expect(await (await request(b)).json()).toMatchObject({ approvedJobs: 1, activeScouts: 1, inboxPending: 0, inboxSent: 0, inboxReplies: 1 });
    expect(await Promise.all(tables.map(async table => (await client.query(`SELECT * FROM ${table} ORDER BY id`)).rows))).toEqual(before);
    expect((await request("boot-seed")).status).toBe(401);
  });
  it("returns unavailable on query failures or malformed counts, never fabricated zeros", async () => {
    mocks.execute.mockRejectedValueOnce(Error("synthetic failure"));
    const result = await request(a);
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: "recruiting_funnel_unavailable" });
    mocks.execute.mockResolvedValueOnce({ rows: [{ approvedJobs: -1 }] });
    expect((await request(a)).status).toBe(503);
    mocks.execute.mockRejectedValueOnce(Error("synthetic failure"));
    expect((await request(a, {}, "/inboxPending")).status).toBe(503);
    mocks.execute.mockResolvedValueOnce({ rows: [{ id: 1 }] });
    expect((await request(a, {}, "/inboxPending")).status).toBe(503);
  });
  it("does not silently truncate retained rows or collapse multiple messages to one contact", async () => {
    await client.query(`INSERT INTO recruiter_sequences VALUES (1,$1,'archived');
      `, [a]);
    await client.query("INSERT INTO recruiting_contacts VALUES (1,$1)", [a]);
    await client.query(`INSERT INTO recruiter_messages (id, sequence_id, contact_id, status)
      SELECT n, 1, 1, 'draft' FROM generate_series(1, 125) n`);
    const counts = await (await request(a)).json();
    const records = await (await request(a, {}, "/inboxPending")).json();
    expect(counts.inboxPending).toBe(125);
    expect(records.total).toBe(counts.inboxPending);
    expect(records.records).toHaveLength(125);
  });
});
