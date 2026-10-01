import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { ensureScoutPriorityTables } from "../../services/scoutPriorities.js";

const HAS_DB = Boolean(process.env.DATABASE_URL);
const mockChat = vi.fn();
let base = "";
let server: http.Server;
let generateToken: (email: string, isAdmin: boolean) => string;

const aiResult = (messages: any[]) => {
  const input = JSON.parse(messages[1].content);
  const scoutRef = input.evidenceRefs.find((ref: string) => ref.startsWith("scout:"));
  return {
    json: {
      rationale: "Validate current role and fit evidence before taking further action.",
      milestones: [1, 2, 3].map((number) => ({
        what: `Review evidence ${number}`,
        why: "Confirm current role alignment.",
        evidenceRefs: [scoutRef],
        ownerAction: "Recruiter reviews the supplied facts.",
      })),
    },
    provider: "integration-test",
    model: "real-postgres",
    content: "{}",
  };
};

beforeAll(async () => {
  if (!HAS_DB) return;
  process.env.SESSION_SECRET ||= "scout-plans-postgres-integration-secret";
  await ensureScoutPriorityTables();
  vi.doMock("../../lib/aiClient.js", () => ({ chat: mockChat }));
  const [{ default: router }, security] = await Promise.all([
    import("../recruiting-scout-priorities.js"),
    import("../../middleware/security.js"),
  ]);
  generateToken = security.generateToken;
  const app = express();
  app.use(express.json());
  app.use("/api", router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 30_000);

beforeEach(() => {
  mockChat.mockReset().mockImplementation(async (messages: any[]) => aiResult(messages));
});

afterAll(async () => {
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});

async function seedOwnedSource() {
  const owner = `scout-plan-it-${randomUUID()}@example.test`;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const contactResult = await client.query(`INSERT INTO recruiting_contacts
      (full_name,title,company_name,location,owner_email,enrichment_raw)
      VALUES($1,$2,$3,$4,$5,'{}'::jsonb) RETURNING id`,
    ["Integration Candidate", "Engineer", "Integration Co", "Remote", owner]);
    const contactId = Number(contactResult.rows[0].id);
    const scoutResult = await client.query(`INSERT INTO recruiter_sequences
      (name,role_title,brief,requirements,tags_json,status,created_by)
      VALUES($1,$2,$3,$4,$5::jsonb,'active',$6) RETURNING id`,
    [`Integration Scout ${owner}`, "Systems Engineer", "Owned integration fixture", "systems engineering",
      JSON.stringify(["systems engineering"]), owner]);
    const scoutId = Number(scoutResult.rows[0].id);
    const runResult = await client.query(`INSERT INTO recruiter_agent_runs(sequence_id,status,triggered_by)
      VALUES($1,'completed',$2) RETURNING id`, [scoutId, owner]);
    await client.query(`INSERT INTO recruiter_messages
      (sequence_id,contact_id,run_id,channel,subject,body_md,status,candidate_score)
      VALUES($1,$2,$3,'email','Fixture','Fixture source','rejected',75)`,
    [scoutId, contactId, Number(runResult.rows[0].id)]);
    await client.query("COMMIT");
    return { owner, scoutId, contactId, runId: Number(runResult.rows[0].id) };
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

async function cleanupOwner(owner: string) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("DELETE FROM recruiting_candidate_plans WHERE owner_email=$1", [owner]);
    await client.query("DELETE FROM recruiting_scout_priorities WHERE owner_email=$1", [owner]);
    await client.query("DELETE FROM recruiting_pipeline_stage_events WHERE owner_email=$1", [owner]);
    await client.query("DELETE FROM recruiting_pipeline WHERE owner_email=$1", [owner]);
    await client.query("DELETE FROM recruiter_sequences WHERE created_by=$1", [owner]);
    await client.query("DELETE FROM recruiting_contacts WHERE owner_email=$1", [owner]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

function headers(owner: string) {
  return { Authorization: `Bearer ${generateToken(owner, false)}` };
}
function candidateUrl(contactId: number) {
  return `${base}/api/recruiting/agent/candidates/${encodeURIComponent(`contact:${contactId}`)}/scout-plans`;
}
async function getPriority(owner: string, contactId: number, scoutId: number) {
  const response = await fetch(`${base}/api/recruiting/agent/scout-priorities`, { headers: headers(owner) });
  expect(response.status).toBe(200);
  const board = await response.json();
  return board.scouts.find((scout: any) => scout.id === scoutId)
    .priorities.find((priority: any) => priority.candidate.contactId === contactId);
}
async function pursue(owner: string, priority: any) {
  const response = await fetch(`${base}/api/recruiting/agent/scout-priorities/${priority.priorityId}/decision`, {
    method: "POST", headers: { ...headers(owner), "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "pursue", evidenceHash: priority.evidenceHash }),
  });
  expect(response.status).toBe(200);
}
async function generatePlan(owner: string, contactId: number, scoutId: number, priority: any) {
  return fetch(candidateUrl(contactId), {
    method: "POST", headers: { ...headers(owner), "Content-Type": "application/json" },
    body: JSON.stringify({ scoutId, priorityId: priority.priorityId, evidenceHash: priority.evidenceHash }),
  });
}

describe.skipIf(!HAS_DB)("scout forward plan concurrent writes (real PostgreSQL)", () => {
  it("allocates distinct immutable generations under concurrent generation commits", async () => {
    const fixture = await seedOwnedSource();
    try {
      const priority = await getPriority(fixture.owner, fixture.contactId, fixture.scoutId);
      await pursue(fixture.owner, priority);
      const [firstResponse, secondResponse] = await Promise.all([
        generatePlan(fixture.owner, fixture.contactId, fixture.scoutId, priority),
        generatePlan(fixture.owner, fixture.contactId, fixture.scoutId, priority),
      ]);
      const first = await firstResponse.json();
      const second = await secondResponse.json();
      expect([firstResponse.status, secondResponse.status]).toEqual([201, 201]);
      expect([first.plan.generation, second.plan.generation].sort()).toEqual([1, 2]);
      expect([first.plan.revision, second.plan.revision]).toEqual([1, 1]);
      const rows = await pool.query(`SELECT generation,revision FROM recruiting_candidate_plans
        WHERE owner_email=$1 AND priority_id=$2 ORDER BY generation`, [fixture.owner, priority.priorityId]);
      expect(rows.rows).toEqual([{ generation: 1, revision: 1 }, { generation: 2, revision: 1 }]);
    } finally {
      await cleanupOwner(fixture.owner);
    }
  }, 30_000);

  it("allows only one concurrent approval or milestone edit at a given revision", async () => {
    const fixture = await seedOwnedSource();
    try {
      const priority = await getPriority(fixture.owner, fixture.contactId, fixture.scoutId);
      await pursue(fixture.owner, priority);
      const created = await generatePlan(fixture.owner, fixture.contactId, fixture.scoutId, priority);
      expect(created.status).toBe(201);
      const { plan } = await created.json();
      const milestoneId = plan.milestones[0].id;
      const [approval, edit] = await Promise.all([
        fetch(`${base}/api/recruiting/agent/scout-plans/${plan.id}/decision`, {
          method: "POST", headers: { ...headers(fixture.owner), "Content-Type": "application/json" },
          body: JSON.stringify({
            decision: "approved", generation: plan.generation, revision: plan.revision,
            evidenceHash: plan.evidenceHash,
          }),
        }),
        fetch(`${base}/api/recruiting/agent/scout-plans/${plan.id}/milestones/${milestoneId}`, {
          method: "PATCH", headers: { ...headers(fixture.owner), "Content-Type": "application/json" },
          body: JSON.stringify({
            generation: plan.generation, revision: plan.revision, state: "accepted",
          }),
        }),
      ]);
      expect([approval.status, edit.status].sort()).toEqual([200, 409]);
      const current = await pool.query(`SELECT generation,revision,status FROM recruiting_candidate_plans WHERE id=$1`, [plan.id]);
      expect(current.rows[0]).toMatchObject({ generation: 1, revision: 2 });
    } finally {
      await cleanupOwner(fixture.owner);
    }
  }, 30_000);

  it.each(["discovery", "resume", "pipeline"] as const)(
    "revalidates a provider-pending generation after a new PostgreSQL %s insert commits",
    async (sourceKind) => {
    const fixture = await seedOwnedSource();
    try {
      const priority = await getPriority(fixture.owner, fixture.contactId, fixture.scoutId);
      await pursue(fixture.owner, priority);
      let providerEntered!: () => void;
      let releaseProvider!: (value: any) => void;
      const entered = new Promise<void>((resolve) => { providerEntered = resolve; });
      const providerResult = new Promise<any>((resolve) => { releaseProvider = resolve; });
      let promptMessages: any[] = [];
      mockChat.mockImplementationOnce(async (messages: any[]) => {
        promptMessages = messages;
        providerEntered();
        return providerResult;
      });
      const generationResponse = fetch(candidateUrl(fixture.contactId), {
        method: "POST",
        headers: { ...headers(fixture.owner), "Content-Type": "application/json" },
        body: JSON.stringify({
          scoutId: fixture.scoutId, priorityId: priority.priorityId, evidenceHash: priority.evidenceHash,
        }),
      });
      await entered;

      if (sourceKind === "discovery") {
        await pool.query(`INSERT INTO recruiter_messages
          (sequence_id,contact_id,run_id,channel,subject,body_md,status,candidate_score)
          VALUES($1,$2,$3,'email','Concurrent new source','Additional discovery','rejected',75)`,
        [fixture.scoutId, fixture.contactId, fixture.runId]);
      } else if (sourceKind === "resume") {
        await pool.query(`INSERT INTO recruiting_resumes
          (owner_key,scout_id,contact_id,filename,mime_type,extracted_text,parsed,is_self_apply)
          VALUES($1,$2,$3,'concurrent-resume.pdf','application/pdf',$4,$5::jsonb,FALSE)`,
        [fixture.owner, fixture.scoutId, fixture.contactId,
          "A substantive resume describing systems engineering delivery and operational experience.",
          JSON.stringify({ skills: ["systems engineering"], summary: "Systems engineer" })]);
      } else {
        await pool.query(`INSERT INTO recruiting_pipeline(contact_id,stage,owner_email,last_activity_at)
          VALUES($1,'contacted',$2,NOW())`, [fixture.contactId, fixture.owner]);
      }
      releaseProvider(aiResult(promptMessages));
      const response = await generationResponse;
      expect(response.status).toBe(409);
      expect(await response.json()).toEqual({ error: "evidence_stale" });
      const savedPlans = await pool.query(`SELECT id FROM recruiting_candidate_plans WHERE owner_email=$1`, [fixture.owner]);
      expect(savedPlans.rows).toHaveLength(0);
    } finally {
      await cleanupOwner(fixture.owner);
    }
  }, 30_000);

  it("invalidates only the older generation after a new source and newer generation are committed", async () => {
    const fixture = await seedOwnedSource();
    try {
      const firstPriority = await getPriority(fixture.owner, fixture.contactId, fixture.scoutId);
      await pursue(fixture.owner, firstPriority);
      const firstResponse = await generatePlan(fixture.owner, fixture.contactId, fixture.scoutId, firstPriority);
      expect(firstResponse.status).toBe(201);
      const firstPlan = (await firstResponse.json()).plan;

      await pool.query(`INSERT INTO recruiter_messages
        (sequence_id,contact_id,run_id,channel,subject,body_md,status,candidate_score)
        VALUES($1,$2,$3,'email','New generation source','Updated discovery','rejected',80)`,
      [fixture.scoutId, fixture.contactId, fixture.runId]);
      const refreshedPriority = await getPriority(fixture.owner, fixture.contactId, fixture.scoutId);
      await pursue(fixture.owner, refreshedPriority);
      const secondResponse = await generatePlan(fixture.owner, fixture.contactId, fixture.scoutId, refreshedPriority);
      expect(secondResponse.status).toBe(201);
      const secondPlan = (await secondResponse.json()).plan;

      const plansResponse = await fetch(`${candidateUrl(fixture.contactId)}?scoutId=${fixture.scoutId}`, {
        headers: headers(fixture.owner),
      });
      expect(plansResponse.status).toBe(200);
      const listed = await plansResponse.json();
      expect(listed.plans.find((plan: any) => plan.id === firstPlan.id))
        .toMatchObject({ generation: 1, status: "stale", revision: 2, version: 2, decision: null });
      expect(listed.plans.find((plan: any) => plan.id === secondPlan.id))
        .toMatchObject({ generation: 2, status: "proposed", revision: 1, version: 1, decision: null });
    } finally {
      await cleanupOwner(fixture.owner);
    }
  }, 30_000);
});