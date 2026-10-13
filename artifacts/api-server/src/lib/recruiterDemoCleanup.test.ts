import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { readFileSync } from "node:fs";
import { archiveApprovedProductionDemoScouts, automaticRecruiterDemosDisabled, closeApprovedPartnerJobs, isPublishedRecruiterRuntime } from "./recruiterDemoCleanup.js";
import plan from "./recruiterDemoArchivePlan.json";
import previewPlan from "./recruiterPreviewArchivePlan.json";
import jobPlan from "./recruiterPartnerJobClosurePlan.json";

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
  it("gates every automatic demo creator, keeps knowledge, and never recreates retired partner jobs", () => {
    const source = readFileSync(new URL("./seedRecruiterData.ts", import.meta.url), "utf8");
    for (const creator of [
      "seedSampleScout", "importSamplePCE4", "seedStarterNuclearScouts",
      "seedStarterNuclearCsuiteScouts", "seedStarterNuclearManagementScouts",
      "seedStarterMedicalScouts", "seedStarterDriverScouts", "healHistoricalScoutPrefixes",
    ]) expect(source).toMatch(new RegExp(`if \\(!demosDisabled\\) try \\{\\s+const \\w+ = await ${creator}\\(`));
    expect(source).toMatch(/(?<!if \(!publishedRuntime\) )try \{\s+const jd = await ingestJdKnowledge/);
    expect(source).not.toMatch(/await seedStarterDriverJobs\(/);
  });
  it("disables automatic demos only in approved cloud environments", () => {
    expect(automaticRecruiterDemosDisabled({ NODE_ENV: "development", REPLIT_DEV_DOMAIN: "preview.test" })).toBe(true);
    expect(automaticRecruiterDemosDisabled(published)).toBe(true);
    expect(automaticRecruiterDemosDisabled({ NODE_ENV: "development" })).toBe(false);
    expect(automaticRecruiterDemosDisabled({ NODE_ENV: "production" })).toBe(false);
  });
  it("selects the preview scout snapshot, closes only VirtuoCFO, and never touches native jobs", async () => {
    const client = { query: vi.fn().mockResolvedValue({ rows: [] }) };
    await archiveApprovedProductionDemoScouts(client, { NODE_ENV: "development", REPLIT_DEV_DOMAIN: "preview.test" });
    expect(client.query.mock.calls[0][1]).toEqual([JSON.stringify(previewPlan)]);
    client.query.mockClear();
    expect((await closeApprovedPartnerJobs(client, { NODE_ENV: "production" })).skipped).toBe(true);
    expect(client.query).not.toHaveBeenCalled();
    await closeApprovedPartnerJobs(client, published);
    expect(client.query.mock.calls[0][0]).toContain("lower(trim(job.company_name))='virtuocfo'");
    expect(client.query.mock.calls[0][0]).toContain("job.status IN ('published','open')");
    expect(client.query.mock.calls[0][0]).not.toContain("approved.id");
  });
});

describe.each([
  { label: "preview", env: { NODE_ENV: "development", REPLIT_DEV_DOMAIN: "preview.test" }, scouts: previewPlan, jobs: jobPlan.development },
  { label: "published", env: published, scouts: plan, jobs: jobPlan.production },
])("$label snapshot custody", ({ env, scouts, jobs }) => {
  it("archives approved demos, closes all partner postings, and preserves other employers/history", async () => {
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query(`CREATE TEMP TABLE recruiter_sequences (
        id integer PRIMARY KEY, created_by text, updated_at timestamp, status text
      ) ON COMMIT DROP`);
      await client.query(`CREATE TEMP TABLE recruiting_jobs (
        id integer PRIMARY KEY, company_name text, updated_at timestamp, status text
      ) ON COMMIT DROP`);
      await client.query(`CREATE TEMP TABLE recruiting_candidate_applications (
        id integer PRIMARY KEY, job_id integer, evidence text
      ) ON COMMIT DROP`);
      await client.query(`INSERT INTO recruiter_sequences
        SELECT id,"createdBy","updatedAt"::timestamp,'active'
        FROM jsonb_to_recordset($1::jsonb) AS r(id integer,"createdBy" text,"updatedAt" text)`, [JSON.stringify(scouts)]);
      await client.query("INSERT INTO recruiter_sequences VALUES (999999,'operator',CURRENT_TIMESTAMP,'active')");
      await client.query(`INSERT INTO recruiting_jobs
        SELECT id,'VirtuoCFO',"updatedAt"::timestamp,'published'
        FROM jsonb_to_recordset($1::jsonb) AS r(id integer,"updatedAt" text)`, [JSON.stringify(jobs)]);
      await client.query("INSERT INTO recruiting_candidate_applications VALUES (1,$1,'retained application evidence')", [jobs[0].id]);
      const lastJob = jobs[jobs.length - 1].id;
      await client.query("UPDATE recruiting_jobs SET updated_at=CURRENT_TIMESTAMP WHERE id=$1", [lastJob]);
      await client.query("INSERT INTO recruiting_jobs VALUES (999999,'Other Employer',CURRENT_TIMESTAMP,'published')");
      expect((await archiveApprovedProductionDemoScouts(client, env)).archivedIds).toHaveLength(scouts.length);
      const closed = await closeApprovedPartnerJobs(client, env);
      expect(closed.closedIds).toHaveLength(jobs.length);
      expect(closed.remainingIds).toEqual([]);
      expect((await archiveApprovedProductionDemoScouts(client, env)).archivedIds).toEqual([]);
      expect((await closeApprovedPartnerJobs(client, env)).closedIds).toEqual([]);
      expect((await client.query("SELECT status FROM recruiter_sequences WHERE id=999999")).rows[0].status).toBe("active");
      expect((await client.query("SELECT evidence FROM recruiting_candidate_applications")).rows[0].evidence).toBe("retained application evidence");
      expect((await client.query("SELECT status FROM recruiting_jobs WHERE id=999999")).rows[0].status).toBe("published");
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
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
