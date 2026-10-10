import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { getScoutCandidateTracking, getScoutVaultCandidates } from "./scoutVaultIntelligence.js";

describe("Scout vault PostgreSQL readback", () => {
  it("re-scores stored candidate documents and reads current job-specific stage facts, without cross-owner records", async () => {
    const client = await pool.connect();
    const owner = `scout-test-${randomUUID()}@example.invalid`;
    const other = `scout-test-${randomUUID()}@example.invalid`;
    try {
      await client.query("BEGIN");
      const scout = (await client.query(`
        INSERT INTO recruiter_sequences(name,role_title,brief,created_by,tags_json,status)
        VALUES ('Fixture Scout','Engineer','Find radiation protection engineers',$1,'["radiation"]','paused') RETURNING id`, [owner])).rows[0].id;
      const foreignScout = (await client.query(`
        INSERT INTO recruiter_sequences(name,role_title,brief,created_by,tags_json)
        VALUES ('Foreign fixture Scout','Engineer','Find radiation protection engineers',$1,'["radiation"]') RETURNING id`, [other])).rows[0].id;
      const contact = (await client.query("INSERT INTO recruiting_contacts(full_name,owner_email) VALUES ('Fixture Candidate',$1) RETURNING id", [owner])).rows[0].id;
      const foreignContact = (await client.query("INSERT INTO recruiting_contacts(full_name,owner_email) VALUES ('Foreign Fixture Candidate',$1) RETURNING id", [other])).rows[0].id;
      for (const [scoutId, contactId, self] of [[scout, contact, false], [foreignScout, foreignContact, false], [scout, contact, true]] as const) {
        await client.query(`
          INSERT INTO recruiting_resumes(owner_key,scout_id,contact_id,filename,parsed,is_self_apply)
          VALUES ($1,$2,$3,'fixture.txt','{"skills":["radiation"]}',$4)`, [owner, scoutId, contactId, self]);
      }
      const card = (await client.query(`
        INSERT INTO recruiting_pipeline(contact_id,stage,owner_email) VALUES ($1,'hired',$2) RETURNING id`, [contact, owner])).rows[0].id;
      const board = await getScoutCandidateTracking(owner, client);
      expect(board.tracking).toEqual([{ scoutId: scout, candidateCount: 1, resumeCount: 1, untracked: 0, stages: { hired: 1 } }]);
      expect(await getScoutVaultCandidates(owner, foreignScout, false, client)).toBeNull();
      expect(await getScoutVaultCandidates(owner, scout, false, client)).toMatchObject({ scanned: 1, eligible: 0, excludedClosed: 1 });
      expect((await getScoutVaultCandidates(owner, scout, true, client))?.matches[0]).toMatchObject({ contactId: contact, fit: { score: 100 }, pipeline: [{ stage: "hired" }] });
      await client.query("UPDATE recruiting_pipeline SET stage='interview' WHERE id=$1", [card]);
      expect((await getScoutVaultCandidates(owner, scout, false, client))?.matches[0]).toMatchObject({ pipeline: [{ stage: "interview" }] });
      expect((await getScoutCandidateTracking(owner, client)).tracking[0].stages).toEqual({ interview: 1 });
    } finally {
      await client.query("ROLLBACK");
      client.release();
    }
  });
});
