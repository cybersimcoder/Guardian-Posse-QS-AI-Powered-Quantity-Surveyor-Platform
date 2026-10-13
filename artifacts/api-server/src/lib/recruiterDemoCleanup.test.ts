import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { readFileSync } from "node:fs";
import { archiveApprovedProductionDemoScouts, isPublishedRecruiterRuntime } from "./recruiterDemoCleanup.js";
import plan from "./recruiterDemoArchivePlan.json";

const published = { NODE_ENV: "production", REPLIT_DEPLOYMENT: "1" };

describe("production demo cleanup scope", () => {
  it("requires both the published-runtime marker and production mode", () => {
    expect(isPublishedRecruiterRuntime(published)).toBe(true);
    for (const env of [
      {}, { NODE_ENV: "development", REPLIT_DEPLOYMENT: "1" },
      { NODE_ENV: "test", REPLIT_DEPLOYMENT: "1" }, { NODE_ENV: "production" },
      { NODE_ENV: "production", REPLIT_DEPLOYMENT: "0" },
    ]) expect(isPublishedRecruiterRuntime(env)).toBe(false);
  });
  it("never issues a data mutation for preview or native production", async () => {
    const client = { query: vi.fn() };
    expect(await archiveApprovedProductionDemoScouts(client, { NODE_ENV: "development" }))
      .toEqual({ skipped: true, archivedIds: [], remainingIds: [] });
    expect(await archiveApprovedProductionDemoScouts(client, { NODE_ENV: "production" }))
      .toEqual({ skipped: true, archivedIds: [], remainingIds: [] });
    expect(client.query).not.toHaveBeenCalled();
  });
  it("keeps the approved snapshot bounded to reviewed seeded scouts", () => {
    expect(plan).toHaveLength(53);
    expect(new Set(plan.map(row => row.id)).size).toBe(53);
    expect(plan.every(row => row.createdBy.startsWith("boot-seed"))).toBe(true);
    expect(plan.some(row => row.id === 1 || row.id === 32)).toBe(false);
  });
  it("gates every automatic demo creator without gating knowledge or real partner jobs", () => {
    const source = readFileSync(new URL("./seedRecruiterData.ts", import.meta.url), "utf8");
    for (const creator of [
      "seedSampleScout", "importSamplePCE4", "seedStarterNuclearScouts",
      "seedStarterNuclearCsuiteScouts", "seedStarterNuclearManagementScouts",
      "seedStarterMedicalScouts", "seedStarterDriverScouts", "healHistoricalScoutPrefixes",
    ]) expect(source).toMatch(new RegExp(`if \\(!publishedRuntime\\) try \\{\\s+const \\w+ = await ${creator}\\(`));
    expect(source).toMatch(/(?<!if \(!publishedRuntime\) )try \{\s+const jd = await ingestJdKnowledge/);
    expect(source).toMatch(/(?<!if \(!publishedRuntime\) )try \{\s+const dj = await seedStarterDriverJobs/);
  });
});

describe("actual PostgreSQL archival and custody (transaction-local fixtures only)", () => {
  let client: Awaited<ReturnType<typeof pool.connect>>;
  beforeAll(async () => {
    client = await pool.connect();
    await client.query("BEGIN");
    // Temporary tables shadow the real tables only on this connection.
    await client.query(`CREATE TEMP TABLE recruiter_sequences (
      id integer PRIMARY KEY, created_by text, updated_at timestamp, status text
    ) ON COMMIT DROP`);
    await client.query(`CREATE TEMP TABLE recruiter_messages (
      id integer, sequence_id integer, content text
    ) ON COMMIT DROP`);
    await client.query(`CREATE TEMP TABLE recruiting_resumes (
      id integer, scout_id integer, content text
    ) ON COMMIT DROP`);
    await client.query(`INSERT INTO recruiter_sequences
      SELECT id, "createdBy", "updatedAt"::timestamp, 'active'
      FROM jsonb_to_recordset($1::jsonb)
      AS reviewed(id integer, "createdBy" text, "updatedAt" text)`, [JSON.stringify(plan)]);
    await client.query(`INSERT INTO recruiter_sequences VALUES
      (1, 'operator', CURRENT_TIMESTAMP, 'active'),
      (999999, 'boot-seed-starters', CURRENT_TIMESTAMP, 'active')`);
    await client.query(`INSERT INTO recruiter_messages
      SELECT n, 4, 'fixture message' FROM generate_series(1,37) AS n`);
    await client.query(`INSERT INTO recruiting_resumes
      VALUES (1,4,'fixture retained resume')`);
  });
  afterAll(async () => {
    if (client) { try { await client.query("ROLLBACK"); } finally { client.release(); } }
  });
  it("archives only unchanged approved rows and preserves linked data", async () => {
    await client.query("UPDATE recruiter_sequences SET updated_at = CURRENT_TIMESTAMP WHERE id=5");
    await client.query("UPDATE recruiter_sequences SET created_by = 'operator' WHERE id=6");
    const result = await archiveApprovedProductionDemoScouts(client, published);
    expect(result.archivedIds).toHaveLength(51);
    expect(result.remainingIds).toEqual([5, 6]);
    expect((await client.query("SELECT status FROM recruiter_sequences WHERE id=1")).rows[0].status).toBe("active");
    expect((await client.query("SELECT status FROM recruiter_sequences WHERE id=999999")).rows[0].status).toBe("active");
    expect((await client.query("SELECT count(*)::integer AS n FROM recruiter_messages")).rows[0].n).toBe(37);
    expect((await client.query("SELECT content FROM recruiting_resumes")).rows[0].content).toBe("fixture retained resume");
  });
  it("is idempotent and does not override subsequent restoration", async () => {
    expect((await archiveApprovedProductionDemoScouts(client, published)).archivedIds).toEqual([]);
    await client.query("UPDATE recruiter_sequences SET status='active',updated_at=CURRENT_TIMESTAMP WHERE id=4");
    const result = await archiveApprovedProductionDemoScouts(client, published);
    expect(result.archivedIds).toEqual([]);
    expect(result.remainingIds).toEqual([4, 5, 6]);
  });
});
