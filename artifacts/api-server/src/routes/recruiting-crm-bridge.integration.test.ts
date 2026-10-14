import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express from "express";
import http from "node:http";
import { db, pool } from "@workspace/db";
import { sql } from "drizzle-orm";
import { generateToken } from "../middleware/security.js";
import { recruitingCrmBridgeRouter } from "./recruiting-crm-bridge.js";
import { ensureCandidateBridgeTables, isSyntheticCandidateSource } from "../services/recruitingCrmBridge.js";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";

describe("candidate source classification", () => {
  it("blocks explicit fixture provenance, not ordinary provider or manual sources", () => {
    for (const source of ["demo","boot-seed:legacy","sample_csv","TEST","synthetic","fixture"]) {
      expect(isSyntheticCandidateSource(source)).toBe(true);
    }
    for (const source of ["manual","resume","apollo","hunter",null]) expect(isSyntheticCandidateSource(source)).toBe(false);
  });
});

// The flag alone is not authority to write: enforce the dedicated local cluster
// and database. Fixtures must NEVER be inserted into the project or production DB.
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("shared candidate CRM persistence and HTTP", () => {
  const owner = "crm-bridge-owner@example.test", other = "crm-bridge-other@example.test";
  let server: http.Server, base: string, contact: number, scout: number, seededScout: number;
  let pipeline: number, application: number, resume: number, bridge: number, crmContact: number;
  const confirmed = { confirmedLive: true, shareHistory: true };
  async function request(path: string, method = "GET", body?: unknown, actor: string | null = owner, admin = true, headers = {}) {
    const response = await fetch(base + path, {
      method, headers: { "Content-Type":"application/json",...headers,
        ...(actor ? { Authorization: `Bearer ${generateToken(actor,admin)}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: response.status, body: await response.json() };
  }
  const history = () => request(`/crm/candidates/${bridge}`);
  const eventCount = async () => Number((await db.execute(sql`SELECT count(*) AS n FROM crm_candidate_events WHERE bridge_id=${bridge}`)).rows[0].n);
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    if (process.env.SESSION_SECRET !== "ephemeral-test-session-secret-not-for-production")
      throw new Error("CRM integration requires the disposable runner's test-only session secret.");
    await ensureCandidateBridgeTables();
    scout = Number((await db.execute(sql`INSERT INTO recruiter_sequences(name,role_title,brief,created_by)
      VALUES ('Disposable real-source fixture','Engineer','Test-only fixture',${owner}) RETURNING id`)).rows[0].id);
    seededScout = Number((await db.execute(sql`INSERT INTO recruiter_sequences(name,role_title,brief,created_by)
      VALUES ('Disposable seed fixture','Engineer','Test-only fixture','boot-seed:test') RETURNING id`)).rows[0].id);
    contact = Number((await db.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name,email,source)
      VALUES (${owner},'Disposable Candidate','candidate-bridge@example.test','manual') RETURNING id`)).rows[0].id);
    resume = Number((await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,contact_id,scout_id,filename,parsed,extracted_text)
      VALUES (${owner},${contact},${scout},'first.txt','{"skills":["private parsed skill"]}','private resume text') RETURNING id`)).rows[0].id);
    await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,contact_id,scout_id,filename)
      VALUES (${owner},${contact},${scout},'second.txt'),(${owner},${contact},${seededScout},'seed.txt'),
        (${other},${contact},${scout},'other-owner.txt')`);
    await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,contact_id,scout_id,filename,is_self_apply)
      VALUES (${owner},${contact},${scout},'personal.txt',TRUE)`);
    pipeline = Number((await db.execute(sql`INSERT INTO recruiting_pipeline(contact_id,stage,owner_email)
      VALUES (${contact},'interview',${owner}) RETURNING id`)).rows[0].id);
    application = Number((await db.execute(sql`INSERT INTO recruiting_candidate_applications
      (owner_key,candidate_key,job_key,job_title,resume_key,resume_filename,status)
      VALUES (${owner},${"contact:"+contact},'test-job','Engineer',${"scout:"+resume},'first.txt','applied') RETURNING id`)).rows[0].id);
    await db.execute(sql`INSERT INTO recruiter_messages(sequence_id,contact_id,subject,body_md,status,sent_at)
      VALUES (${scout},${contact},'Recorded outbound','private mail body','sent',NOW()),
        (${scout},${contact},'Not sent','draft private mail body','draft',NULL),
        (${seededScout},${contact},'Seed mail','seed private body','sent',NOW())`);
    const app = express(); app.use(express.json()); app.use(recruitingCrmBridgeRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0,"127.0.0.1",resolve));
    base = `http://127.0.0.1:${(server.address() as { port:number }).port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve,reject) => server.close(error => error ? reject(error) : resolve()));
    await pool.end();
  });

  it("rejects anonymous, header-forged and non-admin recruiting access", async () => {
    expect((await request("/crm/candidates","GET",undefined,null)).status).toBe(401);
    expect((await request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed },null,true,{ "X-User-Email":owner })).status).toBe(401);
    expect((await request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed },other,false)).status).toBe(403);
    expect((await request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed },other)).status).toBe(404);
    expect((await request("/recruiter/crm-candidates","POST",{ contactId:contact,confirmedLive:true,shareHistory:false })).status).toBe(400);
    expect((await request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed,ownerEmail:owner })).status).toBe(400);
  });
  it("creates one explicit stable relationship and bounded metadata baseline", async () => {
    const first = await request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed });
    expect(first.status).toBe(200);
    bridge = first.body.id; crmContact = first.body.crmContactId;
    const repeat = await request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed });
    expect(repeat.body.id).toBe(bridge); expect(repeat.body.crmContactId).toBe(crmContact);
    expect((await request(`/recruiter/crm-candidates/${contact}`)).body.candidate.id).toBe(bridge);
    expect((await request(`/recruiter/crm-candidates/${contact}`,"GET",undefined,other)).body.candidate).toBeNull();
    const result = await history();
    expect(result.status).toBe(200);
    expect(result.body.events.filter((e: any) => e.kind==="source_baseline")).toHaveLength(6);
    expect(result.body.events.filter((e: any) => e.sourceType==="recruiting_resumes").map((e: any) => e.details.filename).sort()).toEqual(["first.txt","second.txt"]);
    const text = JSON.stringify(result.body);
    for (const forbidden of ["private resume text","private parsed skill","private mail body","seed.txt","personal.txt","other-owner.txt","Not sent","Seed mail"]) expect(text).not.toContain(forbidden);
    expect(await eventCount()).toBe(7);
    const retries = await Promise.all(Array.from({ length:3 }, () =>
      request("/recruiter/crm-candidates","POST",{ contactId:contact,...confirmed })));
    expect(retries.map(result => result.body.id)).toEqual([bridge,bridge,bridge]);
    expect(await eventCount()).toBe(7);
  });
  it("shares CRM reads but never expands the underlying recruiting ownership", async () => {
    const result = await request(`/crm/candidates/${bridge}`,"GET",undefined,other,false);
    expect(result.status).toBe(200); expect(result.body.candidate.id).toBe(bridge);
    expect((await request(`/recruiter/crm-candidates/${contact}`,"GET",undefined,other,false)).status).toBe(403);
    expect((await request("/crm/candidates?limit=0")).status).toBe(400);
    expect((await request("/crm/candidates/not-an-id")).status).toBe(400);
  });
  it("preserves one pipeline per contact even across different owners", async () => {
    await expect(db.execute(sql`INSERT INTO recruiting_pipeline(contact_id,stage,owner_email)
      VALUES (${contact},'offer',${other})`)).rejects.toMatchObject({
        cause: { code: "23505", constraint: "recruiting_pipeline_contact_unique" },
      });
    expect((await db.execute(sql`SELECT id FROM recruiting_pipeline WHERE contact_id=${contact}`)).rows)
      .toEqual([{ id: pipeline }]);
  });
  it("captures later stages, applications and versions in the source transaction, not AI drafts", async () => {
    const before = await eventCount();
    await db.execute(sql`UPDATE recruiting_pipeline SET stage='hired',last_activity_at=NOW() WHERE id=${pipeline}`);
    await db.execute(sql`UPDATE recruiting_candidate_applications SET status='hired',updated_at=NOW() WHERE id=${application}`);
    await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,contact_id,scout_id,filename)
      VALUES (${owner},${contact},NULL,'third.txt')`);
    expect(await eventCount()).toBe(before+3);
    await db.execute(sql`UPDATE recruiting_resumes SET parsed='{"skills":["changed private skill"]}',
      extracted_text='changed private text',outbound_draft='{"email":"not sent"}' WHERE id=${resume}`);
    expect(await eventCount()).toBe(before+3);
    const result = await history();
    const updated = result.body.events.find((e: any) => e.sourceType==="recruiting_candidate_applications" && e.kind==="source_update");
    expect(updated.details.status).toBe("hired");
    expect(updated.details.resumeKey).toBe("scout:"+resume);
    expect(result.body.candidate.lifecycleStage).toBe("active"); // One hired job never closes the whole relationship.
  });
  it("retains shared human updates, clears follow-ups, and leaves job stages alone", async () => {
    const updated = await request(`/crm/candidates/${bridge}`,"PATCH",{
      notes:"Assignment confirmed by operator; evidence remains operator-recorded.",lifecycleStage:"on_assignment",nextFollowUpAt:"2026-11-01T15:00:00.000Z",
    },other,false);
    expect(updated.status).toBe(200); expect(updated.body.nextFollowUpAt).toBe("2026-11-01T15:00:00.000Z");
    expect((await history()).body.candidate.lifecycleStage).toBe("on_assignment");
    const cleared = await request(`/crm/candidates/${bridge}`,"PATCH",{ notes:"Follow-up completed.",nextFollowUpAt:null });
    expect(cleared.body.nextFollowUpAt).toBeNull();
    expect((await history()).body.events.some((e: any) => e.actorEmail===other && e.kind==="relationship_update")).toBe(true);
    expect((await db.execute(sql`SELECT stage FROM recruiting_pipeline WHERE id=${pipeline}`)).rows[0].stage).toBe("hired");
    for (const bad of [{notes:" "},{notes:"x",lifecycleStage:"closed_won"},{notes:"x",nextFollowUpAt:"not-a-date"},{notes:"x",nextFollowUpAt:1}]) {
      expect((await request(`/crm/candidates/${bridge}`,"PATCH",bad)).status).toBe(400);
    }
  });
  it("keeps CRM edits current and does not copy another owner's later source data", async () => {
    await db.execute(sql`UPDATE crm_contacts SET title='Current CRM title',updated_at=NOW() WHERE id=${crmContact}`);
    expect((await history()).body.candidate.title).toBe("Current CRM title");
    const count = await eventCount();
    await expect(db.transaction(async tx => {
      await tx.execute(sql`UPDATE recruiting_pipeline SET stage='rejected',owner_email=${other},last_activity_at=NOW()
        WHERE id=${pipeline}`);
      const events = await tx.execute(sql`SELECT count(*) AS n FROM crm_candidate_events WHERE bridge_id=${bridge}`);
      expect(Number(events.rows[0].n)).toBe(count);
      throw new Error("Disposable foreign-owner rollback");
    })).rejects.toThrow("Disposable foreign-owner rollback");
    expect(await eventCount()).toBe(count);
    await db.execute(sql`UPDATE recruiting_contacts SET owner_email=${other} WHERE id=${contact}`);
    await db.execute(sql`UPDATE recruiting_candidate_applications SET status='withdrawn',updated_at=NOW() WHERE id=${application}`);
    expect(await eventCount()).toBe(count);
    expect((await history()).body.candidate.sourceAvailable).toBe(false);
    await db.execute(sql`UPDATE recruiting_contacts SET owner_email=${owner} WHERE id=${contact}`);
  });
  it("retains source notes and profile edits without overwriting CRM or losing source rollback", async () => {
    const count = await eventCount();
    await db.execute(sql`INSERT INTO recruiting_notes(parent_type,parent_id,body,author_email)
      VALUES ('contact',${contact},'Candidate requested an assignment follow-up.',${owner})`);
    await db.execute(sql`UPDATE recruiting_contacts SET title='New Talent profile title',updated_at=NOW() WHERE id=${contact}`);
    expect(await eventCount()).toBe(count+2);
    const result = await history();
    expect(result.body.events.some((e: any) => e.notes==="Candidate requested an assignment follow-up.")).toBe(true);
    expect(result.body.candidate.title).toBe("Current CRM title");
    await expect(db.transaction(async tx => {
      await tx.execute(sql`UPDATE recruiting_pipeline SET stage='rejected',last_activity_at=NOW() WHERE id=${pipeline}`);
      throw new Error("Disposable source rollback");
    })).rejects.toThrow("Disposable source rollback");
    expect(await eventCount()).toBe(count+2);
    expect((await db.execute(sql`SELECT stage FROM recruiting_pipeline WHERE id=${pipeline}`)).rows[0].stage).toBe("hired");
  });
  it("requires explicit existing-person selection and blocks seeded sources", async () => {
    const duplicate = Number((await db.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name,email,source)
      VALUES (${owner},'Disposable Candidate','candidate-bridge@example.test','manual') RETURNING id`)).rows[0].id);
    expect((await request("/recruiter/crm-candidates","POST",{contactId:duplicate,...confirmed})).status).toBe(409);
    expect((await request("/recruiter/crm-candidates","POST",{contactId:duplicate,crmContactId:crmContact,...confirmed})).status).toBe(409);
    await db.execute(sql`UPDATE recruiting_contacts SET source='boot-seed:demo' WHERE id=${duplicate}`);
    expect((await request("/recruiter/crm-candidates","POST",{contactId:duplicate,...confirmed})).status).toBe(400);
    const selected = Number((await db.execute(sql`INSERT INTO crm_contacts(first_name,last_name,email)
      VALUES ('Explicit','Person','explicit@example.test') RETURNING id`)).rows[0].id);
    const explicit = Number((await db.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name,email,source)
      VALUES (${owner},'Explicit Person','explicit@example.test','manual') RETURNING id`)).rows[0].id);
    const linked = await request("/recruiter/crm-candidates","POST",{contactId:explicit,crmContactId:selected,...confirmed});
    expect(linked.status).toBe(200); expect(linked.body.crmContactId).toBe(selected);
  });
  it("rolls back relationship changes and events when audit persistence fails", async () => {
    const before = await history(), count = await eventCount();
    await db.execute(sql.raw(`ALTER TABLE crm_audit_log ADD CONSTRAINT test_reject_candidate_update
      CHECK (action <> 'CANDIDATE_RELATIONSHIP_UPDATED') NOT VALID`));
    try {
      expect((await request(`/crm/candidates/${bridge}`,"PATCH",{notes:"Must roll back",lifecycleStage:"archived"})).status).toBe(503);
      expect((await history()).body.candidate).toEqual(before.body.candidate);
      expect(await eventCount()).toBe(count);
    } finally { await db.execute(sql.raw("ALTER TABLE crm_audit_log DROP CONSTRAINT test_reject_candidate_update")); }
  });
  it("rolls back first enrollment, new contact and source baselines when its audit fails", async () => {
    const fresh = Number((await db.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name,email,source)
      VALUES (${owner},'Rollback Person','rollback-person@example.test','manual') RETURNING id`)).rows[0].id);
    await db.execute(sql.raw(`ALTER TABLE crm_audit_log ADD CONSTRAINT test_reject_candidate_bridge
      CHECK (action <> 'CANDIDATE_BRIDGED') NOT VALID`));
    try {
      expect((await request("/recruiter/crm-candidates","POST",{contactId:fresh,...confirmed})).status).toBe(503);
      expect((await request(`/recruiter/crm-candidates/${fresh}`)).body.candidate).toBeNull();
      expect((await db.execute(sql`SELECT id FROM crm_contacts WHERE email='rollback-person@example.test'`)).rows).toHaveLength(0);
    } finally { await db.execute(sql.raw("ALTER TABLE crm_audit_log DROP CONSTRAINT test_reject_candidate_bridge")); }
  });
  it("never silently truncates lifelong history and preserves it on source removal", async () => {
    await db.execute(sql`INSERT INTO crm_candidate_events(bridge_id,kind,title,source_type,details)
      SELECT ${bridge},'relationship_update','Disposable pagination fixture','crm','{}'::jsonb FROM generate_series(1,105)`);
    const newest = await history();
    expect(newest.body.events).toHaveLength(100); expect(newest.body.hasMore).toBe(true);
    const older = await request(`/crm/candidates/${bridge}?beforeEventId=${newest.body.events.at(-1).id}`);
    expect(older.body.events.length).toBeGreaterThan(5); expect(older.body.hasMore).toBe(false);
    expect(older.body.events.some((e: any) => e.kind==="bridge_created")).toBe(true);
    await expect(db.execute(sql`DELETE FROM crm_contacts WHERE id=${crmContact}`)).rejects.toThrow();
    const retained = await eventCount();
    await db.execute(sql`DELETE FROM recruiting_pipeline WHERE contact_id=${contact}`);
    await db.execute(sql`DELETE FROM recruiting_contacts WHERE id=${contact}`);
    const final = await history();
    expect(final.status).toBe(200); expect(final.body.candidate.sourceAvailable).toBe(false);
    expect(await eventCount()).toBeGreaterThanOrEqual(retained);
  });
});
