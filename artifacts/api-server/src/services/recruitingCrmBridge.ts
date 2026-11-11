import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { ensureCareerTables } from "./recruitingCareer.js";
import { appendCrmAuditLogInTransaction } from "./crmAuditLog.js";
import { CANDIDATE_CAPTURE_DDL, CAPTURE_TABLES } from "./recruitingCrmCapture.js";

export const BRIDGE_DDL = [
  `CREATE TABLE IF NOT EXISTS crm_candidate_bridges (
    id SERIAL PRIMARY KEY,source_owner_email TEXT NOT NULL,source_contact_id INTEGER NOT NULL,
    crm_contact_id INTEGER NOT NULL REFERENCES crm_contacts(id),
    lifecycle_stage TEXT NOT NULL DEFAULT 'active',next_follow_up_at TIMESTAMPTZ,
    shared_by TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT crm_candidate_bridge_stage_check CHECK
      (lifecycle_stage IN ('active','placed','on_assignment','available','alumni','archived')))`,
  `CREATE UNIQUE INDEX IF NOT EXISTS crm_candidate_bridge_source_unique
    ON crm_candidate_bridges(source_owner_email,source_contact_id)`,
  `CREATE UNIQUE INDEX IF NOT EXISTS crm_candidate_bridge_contact_unique ON crm_candidate_bridges(crm_contact_id)`,
  `CREATE TABLE IF NOT EXISTS crm_candidate_events (
    id SERIAL PRIMARY KEY,bridge_id INTEGER NOT NULL REFERENCES crm_candidate_bridges(id),
    kind TEXT NOT NULL,title TEXT NOT NULL,notes TEXT,occurred_at TIMESTAMPTZ,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),source_type TEXT NOT NULL,source_id TEXT,
    source_version TEXT,actor_email TEXT,details JSONB NOT NULL DEFAULT '{}')`,
  `CREATE UNIQUE INDEX IF NOT EXISTS crm_candidate_event_source_unique
    ON crm_candidate_events(bridge_id,source_type,source_id,source_version)`,
  `CREATE INDEX IF NOT EXISTS crm_candidate_event_history_index ON crm_candidate_events(bridge_id,id)`,
];
let schemaReady: Promise<void> | undefined;
export async function ensureCandidateBridgeTables() {
  if (!schemaReady) schemaReady = (async () => {
    await ensureCareerTables();
    await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended('candidate-bridge-schema',0))`);
      for (const ddl of BRIDGE_DDL) await tx.execute(sql.raw(ddl));
      await tx.execute(sql.raw(CANDIDATE_CAPTURE_DDL));
      for (const table of CAPTURE_TABLES) {
        await tx.execute(sql.raw(`DROP TRIGGER IF EXISTS gp_candidate_capture ON ${table}`));
        await tx.execute(sql.raw(`CREATE TRIGGER gp_candidate_capture AFTER INSERT OR UPDATE OR DELETE
          ON ${table} FOR EACH ROW EXECUTE FUNCTION gp_candidate_source_trigger()`));
      }
    });
  })().catch(error => { schemaReady = undefined; throw error; });
  await schemaReady;
}

export class CandidateBridgeError extends Error {
  constructor(public statusCode: number, message: string) { super(message); }
}
export function isSyntheticCandidateSource(source: unknown): boolean {
  return typeof source === "string" && /(^|[_:-])(demo|sample|test|seed|synthetic|fixture)([_:-]|$)/i.test(source);
}
const date = (v: unknown): Date | null => v == null ? null : new Date(v as string);
export function candidateView(row: any) {
  return {
    id: row.id, sourceContactId: row.source_contact_id, crmContactId: row.crm_contact_id,
    candidateName: [row.first_name,row.last_name].filter(Boolean).join(" "),
    email: row.email, phone: row.phone, company: row.company, title: row.title,
    lifecycleStage: row.lifecycle_stage, nextFollowUpAt: date(row.next_follow_up_at),
    createdAt: date(row.created_at), updatedAt: date(row.updated_at), sourceAvailable: row.source_available,
  };
}
const projection = sql`SELECT b.*,c.first_name,c.last_name,c.email,c.phone,c.company,c.title,
  EXISTS (SELECT 1 FROM recruiting_contacts r
    WHERE r.id=b.source_contact_id AND r.owner_email=b.source_owner_email) AS source_available
  FROM crm_candidate_bridges b JOIN crm_contacts c ON c.id=b.crm_contact_id`;
async function candidateIn(tx: any, id: number) {
  const result = await tx.execute(sql`${projection} WHERE b.id=${id}`);
  return result.rows[0] ? candidateView(result.rows[0]) : null;
}

export async function bridgeRecruitingCandidate(owner: string, input: {
  contactId: number; crmContactId?: number; confirmedLive: boolean; shareHistory: boolean;
}) {
  if (input.confirmedLive !== true || input.shareHistory !== true) {
    throw new CandidateBridgeError(400,"Confirm a real candidate and shared CRM history before bridging.");
  }
  await ensureCandidateBridgeTables();
  return db.transaction(async tx => {
    // Rare, explicit enrollment: serialize source writers during the baseline
    // snapshot and trigger handoff. No update can fall between those two states.
    await tx.execute(sql.raw(`LOCK TABLE recruiting_contacts,recruiting_candidate_applications,
      recruiting_pipeline,recruiting_resumes,recruiter_messages,recruiting_notes,crm_contacts IN SHARE ROW EXCLUSIVE MODE`));
    const sourceResult = await tx.execute(sql`SELECT * FROM recruiting_contacts
      WHERE id=${input.contactId} AND owner_email=${owner} FOR UPDATE`);
    const source: any = sourceResult.rows[0];
    if (!source) throw new CandidateBridgeError(404,"Candidate not found in your recruiting workspace.");
    if (isSyntheticCandidateSource(source.source)) {
      throw new CandidateBridgeError(400,"Demo, sample, test and seeded contacts cannot enter the live CRM bridge.");
    }
    const existing = await tx.execute(sql`SELECT id,crm_contact_id FROM crm_candidate_bridges
      WHERE source_owner_email=${owner} AND source_contact_id=${input.contactId}`);
    const previous: any = existing.rows[0];
    if (previous) {
      if (input.crmContactId && input.crmContactId !== previous.crm_contact_id) {
        throw new CandidateBridgeError(409,"This candidate already has a different stable CRM relationship.");
      }
      return (await candidateIn(tx,previous.id))!;
    }
    let crmId = input.crmContactId;
    if (crmId) {
      const selected = await tx.execute(sql`SELECT id FROM crm_contacts WHERE id=${crmId}`);
      if (!selected.rows[0]) throw new CandidateBridgeError(404,"Selected CRM contact not found.");
      const linked = await tx.execute(sql`SELECT id FROM crm_candidate_bridges WHERE crm_contact_id=${crmId}`);
      if (linked.rows[0]) throw new CandidateBridgeError(409,"That CRM contact already has a candidate bridge. Review its identity before merging.");
    } else {
      const matches = await tx.execute(sql`SELECT id FROM crm_contacts WHERE
        (${source.email ?? null}::text IS NOT NULL AND lower(trim(email))=lower(trim(${source.email ?? null}::text)))
        OR lower(trim(first_name || ' ' || last_name))=lower(trim(${source.full_name})) ORDER BY id LIMIT 10`);
      if (matches.rows.length) {
        throw new CandidateBridgeError(409,`Possible existing CRM contact(s): ${matches.rows.map((r: any) => r.id).join(", ")}. Review and explicitly select the same person; no automatic email/name merge was made.`);
      }
      const name = String(source.full_name ?? "").trim();
      if (!name) throw new CandidateBridgeError(400,"A named real candidate is required.");
      const bits = name.split(/\s+/);
      const created = await tx.execute(sql`INSERT INTO crm_contacts
        (first_name,last_name,email,phone,company,title,tags)
        VALUES (${source.first_name || bits[0]},${source.last_name || bits.slice(1).join(" ")},
          ${source.email},${source.phone},${source.company_name},${source.title},'["talent-candidate"]'::jsonb) RETURNING id`);
      crmId = Number(created.rows[0].id);
    }
    const inserted = await tx.execute(sql`INSERT INTO crm_candidate_bridges
      (source_owner_email,source_contact_id,crm_contact_id,shared_by)
      VALUES (${owner},${input.contactId},${crmId},${owner}) RETURNING id`);
    const id = Number(inserted.rows[0].id);
    await tx.execute(sql`INSERT INTO crm_candidate_events
      (bridge_id,kind,title,occurred_at,source_type,actor_email,details)
      VALUES (${id},'bridge_created','Operator confirmed live candidate and shared CRM history',NOW(),'crm',${owner},
        ${JSON.stringify({ sourceContactId: input.contactId, crmContactId: crmId, confirmedLive: true, shareHistory: true })}::jsonb)`);
    // Existing facts are baseline observations, not reconstructed stage transitions.
    await tx.execute(sql`SELECT gp_capture_candidate_record('recruiting_contacts',to_jsonb(c),'BASELINE')
      FROM recruiting_contacts c WHERE c.id=${input.contactId} AND c.owner_email=${owner}`);
    await tx.execute(sql`SELECT gp_capture_candidate_record('recruiting_notes',to_jsonb(n),'BASELINE')
      FROM recruiting_notes n WHERE n.parent_type='contact' AND n.parent_id=${input.contactId} AND n.author_email=${owner}`);
    await tx.execute(sql`SELECT gp_capture_candidate_record('recruiting_resumes',to_jsonb(r),'BASELINE')
      FROM recruiting_resumes r WHERE r.owner_key=${owner} AND r.contact_id=${input.contactId} AND r.is_self_apply=FALSE`);
    await tx.execute(sql`SELECT gp_capture_candidate_record('recruiting_candidate_applications',to_jsonb(a),'BASELINE')
      FROM recruiting_candidate_applications a WHERE a.owner_key=${owner} AND a.candidate_key=${"contact:" + input.contactId}`);
    await tx.execute(sql`SELECT gp_capture_candidate_record('recruiting_pipeline',to_jsonb(p),'BASELINE')
      FROM recruiting_pipeline p WHERE p.owner_email=${owner} AND p.contact_id=${input.contactId}`);
    await tx.execute(sql`SELECT gp_capture_candidate_record('recruiter_messages',to_jsonb(m),'BASELINE')
      FROM recruiter_messages m JOIN recruiter_sequences s ON s.id=m.sequence_id
      WHERE s.created_by=${owner} AND m.contact_id=${input.contactId}`);
    await appendCrmAuditLogInTransaction(tx,"CANDIDATE_BRIDGED","candidate",id,
      { sourceContactId: input.contactId, crmContactId: crmId, confirmedLive: true, sharedHistory: true },owner);
    return (await candidateIn(tx,id))!;
  });
}

export async function listCrmCandidateRelationships(limit = 50, beforeId?: number) {
  await ensureCandidateBridgeTables();
  const result = await db.execute(sql`${projection}
    ${beforeId ? sql`WHERE b.id < ${beforeId}` : sql``} ORDER BY b.id DESC LIMIT ${limit + 1}`);
  return { candidates: result.rows.slice(0,limit).map(candidateView), hasMore: result.rows.length > limit, asOf: new Date() };
}

export async function findOwnedCandidateCrmLink(owner: string, contactId: number) {
  await ensureCandidateBridgeTables();
  const result = await db.execute(sql`${projection}
    WHERE b.source_owner_email=${owner} AND b.source_contact_id=${contactId}`);
  return result.rows[0] ? candidateView(result.rows[0]) : null;
}

export async function getCrmCandidateRelationship(id: number, beforeEventId?: number) {
  await ensureCandidateBridgeTables();
  const candidate = await candidateIn(db,id);
  if (!candidate) throw new CandidateBridgeError(404,"Candidate relationship not found.");
  const result = await db.execute(sql`SELECT * FROM crm_candidate_events WHERE bridge_id=${id}
    ${beforeEventId ? sql`AND id < ${beforeEventId}` : sql``} ORDER BY id DESC LIMIT 101`);
  return {
    candidate,
    events: result.rows.slice(0,100).map((r: any) => ({
      id: r.id, kind: r.kind, title: r.title, notes: r.notes, occurredAt: date(r.occurred_at),
      recordedAt: date(r.recorded_at), sourceType: r.source_type, sourceId: r.source_id,
      actorEmail: r.actor_email, details: r.details,
    })),
    hasMore: result.rows.length > 100,
    limitations: [
      "Shared CRM history is operational evidence, not a signed governance receipt or employer confirmation.",
      "Baseline facts do not reconstruct earlier stage changes. Source timestamps and capture timestamps are distinct.",
      "Resume files, extracted text, parsed resumes, and private mail bodies are not copied or unlocked by this bridge.",
      "Later source updates are retained transactionally after bridging; drafts never count as completed outreach.",
      "Relationship stages and follow-up dates are human-recorded, independent of job-specific hiring stages.",
      "CRM details stay independently editable. Talent Scout profile changes are retained as history, not silently applied to CRM fields.",
    ],
  };
}

export async function updateCrmCandidateRelationship(id: number, actor: string, input: {
  notes: string; lifecycleStage?: string; nextFollowUpAt?: Date | null;
}) {
  await ensureCandidateBridgeTables();
  return db.transaction(async tx => {
    const locked = await tx.execute(sql`SELECT * FROM crm_candidate_bridges WHERE id=${id} FOR UPDATE`);
    const previous: any = locked.rows[0];
    if (!previous) throw new CandidateBridgeError(404,"Candidate relationship not found.");
    const stage = input.lifecycleStage ?? previous.lifecycle_stage;
    const followUp = input.nextFollowUpAt === undefined ? previous.next_follow_up_at : input.nextFollowUpAt;
    await tx.execute(sql`UPDATE crm_candidate_bridges SET lifecycle_stage=${stage},
      next_follow_up_at=${followUp},updated_at=NOW() WHERE id=${id}`);
    const details = {
      previousStage: previous.lifecycle_stage, lifecycleStage: stage,
      previousFollowUpAt: date(previous.next_follow_up_at), nextFollowUpAt: date(followUp),
      provenance: "operator_recorded",
    };
    await tx.execute(sql`INSERT INTO crm_candidate_events
      (bridge_id,kind,title,notes,occurred_at,source_type,actor_email,details)
      VALUES (${id},'relationship_update','Relationship update recorded',${input.notes},NOW(),'crm',${actor},
        ${JSON.stringify(details)}::jsonb)`);
    await appendCrmAuditLogInTransaction(tx,"CANDIDATE_RELATIONSHIP_UPDATED","candidate",id,details,actor);
    return (await candidateIn(tx,id))!;
  });
}
