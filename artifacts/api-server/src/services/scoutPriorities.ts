import { createHash } from "node:crypto";
import { db, pool, recruitingPipelineStageEventsTable } from "@workspace/db";
import { sql } from "drizzle-orm";
import { readApplicationResume } from "./applicationResumeSnapshot.js";
import { computeScoutResumeFit } from "./scoutResumeMatching.js";
import { extractTags } from "./scoutScoring.js";

const BOARD_LIMIT = 500;
const QUERY_LIMIT = 3001;

type ScoutRow = {
  id: number; name: string; role_title: string; brief: string; requirements: string | null;
  tags_json: string[] | null; status: string; created_by: string;
};
type ContactRow = {
  id: number; full_name: string; title: string | null; company_name: string | null;
  location: string | null; linkedin_url: string | null; enrichment_raw: any;
};
type Evidence = {
  kind: "discovery" | "candidate_upload" | "application_snapshot";
  ref: string; basis: string; capturedAt: string; hash?: string; status?: string;
};
type PriorityCandidate = {
  scout: ScoutRow;
  contact: ContactRow;
  sources: Evidence[];
  pipelineStages: string[];
  pipelineFacts: Array<{ id: number; stage: string; lastActivityAt: string }>;
  resume: any | null;
  resumeText: string | null;
  storedProfileScore: number | null;
  fit: null | { score: number; matched: string[]; missing: string[]; basis: string };
  evidenceHash: string;
  custodyHash: string;
  priorityId: string;
  decision: any | null;
  linked: boolean;
  planIds: string[];
};

let ensured = false;
let ensurePromise: Promise<void> | null = null;
const ownerAuthorityLockKey = (owner: string) => `recruiting-scout-priority-owner:${owner}`;

export async function ensureScoutPriorityTables(): Promise<void> {
  if (ensured) return;
  if (ensurePromise) return ensurePromise;
  ensurePromise = (async () => {
    const statements = [
      `CREATE TABLE IF NOT EXISTS recruiting_scout_priorities (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(), owner_email TEXT NOT NULL,
        scout_id INTEGER NOT NULL, contact_id INTEGER NOT NULL, evidence_hash TEXT NOT NULL,
        custody_hash TEXT NOT NULL, sources_json JSONB NOT NULL DEFAULT '[]'::jsonb,
        decision TEXT, decision_actor TEXT, decision_at TIMESTAMPTZ,
        decision_evidence_hash TEXT, decision_custody_hash TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT recruiting_scout_priorities_owner_scout_contact_uq UNIQUE(owner_email, scout_id, contact_id))`,
      `CREATE INDEX IF NOT EXISTS recruiting_scout_priorities_owner_idx ON recruiting_scout_priorities(owner_email)`,
      `ALTER TABLE recruiting_scout_priorities ADD COLUMN IF NOT EXISTS custody_hash TEXT`,
      `ALTER TABLE recruiting_scout_priorities ADD COLUMN IF NOT EXISTS decision_custody_hash TEXT`,
      `UPDATE recruiting_scout_priorities SET custody_hash=evidence_hash WHERE custody_hash IS NULL`,
      `ALTER TABLE recruiting_scout_priorities ALTER COLUMN custody_hash SET NOT NULL`,
      `CREATE TABLE IF NOT EXISTS recruiting_candidate_plans (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(), owner_email TEXT NOT NULL,
        priority_id UUID NOT NULL REFERENCES recruiting_scout_priorities(id) ON DELETE CASCADE,
        scout_id INTEGER NOT NULL, contact_id INTEGER NOT NULL, generation INTEGER NOT NULL,
        revision INTEGER NOT NULL DEFAULT 1, version INTEGER NOT NULL DEFAULT 1,
        status TEXT NOT NULL DEFAULT 'proposed', rationale TEXT NOT NULL, plan_json JSONB NOT NULL,
        prompt_version TEXT NOT NULL, evidence_hash TEXT NOT NULL, custody_hash TEXT NOT NULL,
        provider TEXT NOT NULL, model TEXT NOT NULL,
        decision TEXT, decision_actor TEXT, decision_at TIMESTAMPTZ, decision_revision INTEGER,
        decision_version INTEGER,
        decision_evidence_hash TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now())`,
      `ALTER TABLE recruiting_candidate_plans ADD COLUMN IF NOT EXISTS generation INTEGER`,
      `ALTER TABLE recruiting_candidate_plans ADD COLUMN IF NOT EXISTS revision INTEGER`,
      `ALTER TABLE recruiting_candidate_plans ADD COLUMN IF NOT EXISTS custody_hash TEXT`,
      `ALTER TABLE recruiting_candidate_plans ADD COLUMN IF NOT EXISTS decision_revision INTEGER`,
      `UPDATE recruiting_candidate_plans SET
         generation=COALESCE(generation,version,1),
         revision=COALESCE(revision,version,1),
         custody_hash=COALESCE(custody_hash,evidence_hash),
         decision_revision=COALESCE(decision_revision,decision_version)
       WHERE generation IS NULL OR revision IS NULL OR custody_hash IS NULL`,
      `ALTER TABLE recruiting_candidate_plans ALTER COLUMN generation SET NOT NULL`,
      `ALTER TABLE recruiting_candidate_plans ALTER COLUMN revision SET NOT NULL`,
      `ALTER TABLE recruiting_candidate_plans ALTER COLUMN custody_hash SET NOT NULL`,
      `CREATE INDEX IF NOT EXISTS recruiting_candidate_plans_owner_candidate_idx ON recruiting_candidate_plans(owner_email, contact_id, scout_id)`,
      `CREATE INDEX IF NOT EXISTS recruiting_candidate_plans_priority_idx ON recruiting_candidate_plans(priority_id)`,
      `DROP INDEX IF EXISTS recruiting_candidate_plans_priority_version_uq`,
      `CREATE UNIQUE INDEX IF NOT EXISTS recruiting_candidate_plans_priority_generation_uq
        ON recruiting_candidate_plans(owner_email,priority_id,generation)`,
      `CREATE TABLE IF NOT EXISTS recruiting_pipeline_stage_events (
        id BIGSERIAL PRIMARY KEY, owner_email TEXT NOT NULL, contact_id INTEGER NOT NULL,
        pipeline_id INTEGER NOT NULL, from_stage TEXT, to_stage TEXT NOT NULL, actor TEXT NOT NULL,
        occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(), source_ref TEXT)`,
      `CREATE INDEX IF NOT EXISTS recruiting_pipeline_stage_events_owner_contact_time_idx
        ON recruiting_pipeline_stage_events(owner_email, contact_id, occurred_at)`,
      `CREATE OR REPLACE FUNCTION recruiting_scout_priority_lock_owner(p_owner_email TEXT)
       RETURNS VOID LANGUAGE plpgsql AS $lock$
       BEGIN
         IF p_owner_email IS NULL THEN RETURN; END IF;
         PERFORM pg_advisory_xact_lock(hashtextextended(
           'recruiting-scout-priority-owner:' || p_owner_email, 0
         ));
       END;
       $lock$`,
      `CREATE OR REPLACE FUNCTION recruiting_scout_priority_lock_owner_pair(p_old_owner TEXT, p_new_owner TEXT)
       RETURNS VOID LANGUAGE plpgsql AS $pair$
       BEGIN
         IF p_old_owner IS NULL THEN
           PERFORM recruiting_scout_priority_lock_owner(p_new_owner);
         ELSIF p_new_owner IS NULL OR p_old_owner = p_new_owner THEN
           PERFORM recruiting_scout_priority_lock_owner(p_old_owner);
         ELSIF p_old_owner < p_new_owner THEN
           PERFORM recruiting_scout_priority_lock_owner(p_old_owner);
           PERFORM recruiting_scout_priority_lock_owner(p_new_owner);
         ELSE
           PERFORM recruiting_scout_priority_lock_owner(p_new_owner);
           PERFORM recruiting_scout_priority_lock_owner(p_old_owner);
         END IF;
       END;
       $pair$`,
      `CREATE OR REPLACE FUNCTION recruiting_scout_priority_source_write_lock()
       RETURNS TRIGGER LANGUAGE plpgsql AS $trigger$
       DECLARE
         old_owner TEXT;
         new_owner TEXT;
       BEGIN
         IF TG_TABLE_NAME = 'recruiter_messages' THEN
           IF TG_OP <> 'INSERT' THEN
             SELECT created_by INTO old_owner FROM recruiter_sequences WHERE id=OLD.sequence_id;
           END IF;
           IF TG_OP <> 'DELETE' THEN
             SELECT created_by INTO new_owner FROM recruiter_sequences WHERE id=NEW.sequence_id;
           END IF;
         ELSIF TG_TABLE_NAME = 'recruiting_resumes' THEN
           IF TG_OP <> 'INSERT' THEN
             old_owner := OLD.owner_key;
           END IF;
           IF TG_OP <> 'DELETE' THEN
             new_owner := NEW.owner_key;
           END IF;
         ELSIF TG_TABLE_NAME = 'recruiting_pipeline' THEN
           IF TG_OP <> 'INSERT' THEN
             old_owner := OLD.owner_email;
           END IF;
           IF TG_OP <> 'DELETE' THEN
             new_owner := NEW.owner_email;
           END IF;
         ELSIF TG_TABLE_NAME = 'recruiting_contacts' THEN
           IF TG_OP <> 'INSERT' THEN
             old_owner := OLD.owner_email;
           END IF;
           IF TG_OP <> 'DELETE' THEN
             new_owner := NEW.owner_email;
           END IF;
         ELSIF TG_TABLE_NAME = 'recruiter_sequences' THEN
           IF TG_OP <> 'INSERT' THEN
             old_owner := OLD.created_by;
           END IF;
           IF TG_OP <> 'DELETE' THEN
             new_owner := NEW.created_by;
           END IF;
         ELSIF TG_TABLE_NAME = 'recruiter_agent_runs' THEN
           IF TG_OP <> 'INSERT' THEN
             SELECT created_by INTO old_owner FROM recruiter_sequences WHERE id=OLD.sequence_id;
           END IF;
           IF TG_OP <> 'DELETE' THEN
             SELECT created_by INTO new_owner FROM recruiter_sequences WHERE id=NEW.sequence_id;
           END IF;
         END IF;
         PERFORM recruiting_scout_priority_lock_owner_pair(old_owner, new_owner);
         IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
         RETURN NEW;
       END;
       $trigger$`,
      `DO $triggers$
       BEGIN
         IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='recruiter_messages'::regclass AND tgname='recruiter_messages_scout_priority_lock') THEN
           CREATE TRIGGER recruiter_messages_scout_priority_lock
             BEFORE INSERT OR UPDATE OR DELETE ON recruiter_messages
             FOR EACH ROW EXECUTE FUNCTION recruiting_scout_priority_source_write_lock();
         END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='recruiting_resumes'::regclass AND tgname='recruiting_resumes_scout_priority_lock') THEN
           CREATE TRIGGER recruiting_resumes_scout_priority_lock
             BEFORE INSERT OR UPDATE OR DELETE ON recruiting_resumes
             FOR EACH ROW EXECUTE FUNCTION recruiting_scout_priority_source_write_lock();
         END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='recruiting_pipeline'::regclass AND tgname='recruiting_pipeline_scout_priority_lock') THEN
           CREATE TRIGGER recruiting_pipeline_scout_priority_lock
             BEFORE INSERT OR UPDATE OR DELETE ON recruiting_pipeline
             FOR EACH ROW EXECUTE FUNCTION recruiting_scout_priority_source_write_lock();
         END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='recruiting_contacts'::regclass AND tgname='recruiting_contacts_scout_priority_lock') THEN
           CREATE TRIGGER recruiting_contacts_scout_priority_lock
             BEFORE INSERT OR UPDATE OR DELETE ON recruiting_contacts
             FOR EACH ROW EXECUTE FUNCTION recruiting_scout_priority_source_write_lock();
         END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='recruiter_sequences'::regclass AND tgname='recruiter_sequences_scout_priority_lock') THEN
           CREATE TRIGGER recruiter_sequences_scout_priority_lock
             BEFORE INSERT OR UPDATE OR DELETE ON recruiter_sequences
             FOR EACH ROW EXECUTE FUNCTION recruiting_scout_priority_source_write_lock();
         END IF;
         IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgrelid='recruiter_agent_runs'::regclass AND tgname='recruiter_agent_runs_scout_priority_lock') THEN
           CREATE TRIGGER recruiter_agent_runs_scout_priority_lock
             BEFORE INSERT OR UPDATE OR DELETE ON recruiter_agent_runs
             FOR EACH ROW EXECUTE FUNCTION recruiting_scout_priority_source_write_lock();
         END IF;
       END;
       $triggers$`,
    ];
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        for (const statement of statements) await pool.query(statement);
        ensured = true;
        return;
      } catch (error) {
        lastError = error;
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
      }
    }
    throw lastError instanceof Error ? lastError : new Error("scout_priority_schema_unavailable");
  })();
  try { await ensurePromise; } finally { ensurePromise = null; }
}

type Queryable = { query: (text: string, values?: any[]) => Promise<any> };

const SCOUT_PLAN_SYSTEM_PROMPT = "You create a cautious recruiter forward plan. Use only the supplied role requirements, fit facts, and current stage facts. Do not identify, contact, evaluate protected traits, or invent candidate history. Return JSON only with rationale and 3-6 milestones; milestone dates are not requested. Each milestone must state what, why, evidenceRefs chosen only from the supplied evidence references, and ownerAction. Do not send outreach or claim an action has occurred.";

function stripObviousPii(text: string): string {
  return text
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, "[redacted]")
    .replace(/(?:\+?\d[\d(). -]{7,}\d)/g, "[redacted]")
    .replace(/\bhttps?:\/\/\S+/gi, "[redacted]")
    .replace(/\s+/g, " ").trim().slice(0, 3000);
}

export function buildScoutPlanRequest(row: Pick<PriorityCandidate, "scout" | "sources" | "pipelineStages" | "fit">) {
  const matched = row.fit?.matched ?? [];
  const missing = row.fit?.missing ?? [];
  const requirements = stripObviousPii([
    ...(Array.isArray(row.scout.tags_json) ? row.scout.tags_json : []),
    typeof row.scout.requirements === "string" ? row.scout.requirements : "",
  ].filter(Boolean).join("\n"));
  const evidenceRefs = [...new Set([
    `scout:${row.scout.id}`, ...row.sources.map((source) => source.ref),
    ...matched.map((item) => `fit:matched:${item}`),
    ...missing.map((item) => `fit:missing:${item}`),
    ...row.pipelineStages.map((stage) => `pipeline:stage:${stage}`),
  ])].sort();
  const input = {
    role: stripObviousPii(row.scout.role_title),
    requirements,
    fitBasis: row.fit?.basis ?? "profile_only",
    fitScore: row.fit?.score ?? null,
    matched,
    missing,
    currentPipelineStages: [...row.pipelineStages],
    evidenceRefs,
  };
  const messages = [
    { role: "system" as const, content: SCOUT_PLAN_SYSTEM_PROMPT },
    { role: "user" as const, content: JSON.stringify(input) },
  ];
  return { input, messages, evidenceHash: evidenceDigest(messages), allowedEvidence: new Set(evidenceRefs) };
}

/**
 * Persist an automated monotonic pipeline transition and its timeline event
 * together. Contact ownership is re-read at write time; caller-provided owner
 * strings are only used as the event actor, never as the ownership authority.
 */
export async function upsertPipelineStageWithEvent(input: {
  contactId: number;
  stage: string;
  actor: string;
  sourceRef: string;
  onlyIfMissing?: boolean;
}) {
  await ensureScoutPriorityTables();
  return db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(
      hashtextextended(${"recruiting_pipeline:" + input.contactId}, 0)
    )`);
    const contactResult = await tx.execute(sql`
      SELECT owner_email FROM recruiting_contacts WHERE id=${input.contactId} LIMIT 1
    `);
    const owner = contactResult.rows[0]?.owner_email;
    if (typeof owner !== "string" || !owner) return null;
    const existingResult = await tx.execute(sql`
      SELECT id,stage,owner_email FROM recruiting_pipeline
      WHERE contact_id=${input.contactId} FOR UPDATE
    `);
    const existing = existingResult.rows[0];
    if (existing?.owner_email && existing.owner_email !== owner) return null;
    if (input.onlyIfMissing && existing) return existing;

    const upsertedResult = await tx.execute(sql`
      INSERT INTO recruiting_pipeline (contact_id,stage,owner_email,last_activity_at)
      VALUES (${input.contactId},${input.stage},${owner},NOW())
      ON CONFLICT (contact_id) DO UPDATE SET
        stage=CASE
          WHEN (CASE recruiting_pipeline.stage
            WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 WHEN 'replied' THEN 2
            WHEN 'qualified' THEN 3 WHEN 'interview' THEN 4 WHEN 'offer' THEN 5
            WHEN 'hired' THEN 6 WHEN 'rejected' THEN 7 ELSE -1
          END) < (CASE EXCLUDED.stage
            WHEN 'new' THEN 0 WHEN 'contacted' THEN 1 WHEN 'replied' THEN 2
            WHEN 'qualified' THEN 3 WHEN 'interview' THEN 4 WHEN 'offer' THEN 5
            WHEN 'hired' THEN 6 WHEN 'rejected' THEN 7 ELSE -1
          END) THEN EXCLUDED.stage
          ELSE recruiting_pipeline.stage
        END,
        owner_email=COALESCE(recruiting_pipeline.owner_email,EXCLUDED.owner_email),
        last_activity_at=NOW()
      RETURNING id,stage,owner_email
    `);
    const updated = upsertedResult.rows[0];
    if (!updated) return null;
    if ((existing?.stage ?? null) !== updated.stage) {
      await tx.insert(recruitingPipelineStageEventsTable).values({
        ownerEmail: owner,
        contactId: input.contactId,
        pipelineId: Number(updated.id),
        fromStage: existing?.stage == null ? null : String(existing.stage),
        toStage: String(updated.stage),
        actor: input.actor || "system",
        sourceRef: input.sourceRef,
      });
    }
    return updated;
  });
}

function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value as object).sort().map((key) =>
      `${JSON.stringify(key)}:${stableJson((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}
export function evidenceDigest(value: unknown): string {
  return createHash("sha256").update(stableJson(value)).digest("hex");
}

export function normalizeCandidateIdentity(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/\s+/g, " ") : "";
}

export function applicationSnapshotIsValid(application: {
  owner_key: string; candidate_email: string | null; candidate_name: string | null; resume_snapshot: unknown;
}, owner: string) {
  if (application.owner_key !== owner) return null;
  const snapshot = readApplicationResume(application.resume_snapshot);
  if (!snapshot) return null;
  if (application.candidate_email) {
    if (normalizeCandidateIdentity(application.candidate_email) !== normalizeCandidateIdentity(snapshot.parsed.email)) return null;
  } else if (!normalizeCandidateIdentity(application.candidate_name)
    || normalizeCandidateIdentity(application.candidate_name) !== normalizeCandidateIdentity(snapshot.parsed.fullName)) return null;
  return snapshot;
}

function parsedResumeFit(parsed: any, tags: string[], text: string | null) {
  const normalized = {
    skills: Array.isArray(parsed?.skills) ? parsed.skills.filter((v: unknown) => typeof v === "string") : [],
    summary: typeof parsed?.summary === "string" && parsed.summary.trim()
      ? parsed.summary : (text && text.trim().length >= 80 ? text : null),
    currentTitle: typeof parsed?.currentTitle === "string" ? parsed.currentTitle : null,
    currentCompany: typeof parsed?.currentCompany === "string" ? parsed.currentCompany : null,
    experience: Array.isArray(parsed?.experience) ? parsed.experience : [],
    education: Array.isArray(parsed?.education) ? parsed.education : [],
    certifications: Array.isArray(parsed?.certifications) ? parsed.certifications.filter((v: unknown) => typeof v === "string") : [],
    totalYears: typeof parsed?.totalYears === "number" ? parsed.totalYears : null,
  };
  return computeScoutResumeFit(normalized, tags, text);
}

export function hasUsableResumeContent(parsed: unknown, text: unknown): boolean {
  if (typeof text === "string" && text.trim().length >= 80
    && /[a-z]{3}/i.test(text)) return true;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return false;
  const data = parsed as Record<string, unknown>;
  const hasString = (value: unknown) => typeof value === "string" && value.trim().length >= 3;
  if (Array.isArray(data.skills) && data.skills.some(hasString)) return true;
  if (hasString(data.summary) || hasString(data.currentTitle) || hasString(data.currentCompany)) return true;
  if (Array.isArray(data.certifications) && data.certifications.some(hasString)) return true;
  if (Array.isArray(data.experience) && data.experience.some((item) => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return hasString(record.title) || hasString(record.company)
      || (Array.isArray(record.bullets) && record.bullets.some(hasString));
  })) return true;
  if (Array.isArray(data.education) && data.education.some((item) => {
    if (!item || typeof item !== "object") return false;
    const record = item as Record<string, unknown>;
    return hasString(record.school) || hasString(record.degree);
  })) return true;
  return typeof data.totalYears === "number" && Number.isFinite(data.totalYears) && data.totalYears > 0;
}

/**
 * Current, owned evidence for the scout board. Every SQL join independently
 * enforces contact ownership and scout ownership (including the run edge).
 * Application snapshots are included only after their immutable digest and
 * candidate identity are verified.
 */
export async function getScoutPriorityBoard(
  owner: string, queryable: Queryable = pool,
) {
  await ensureScoutPriorityTables();
  if (queryable === pool) {
    // Hold the owner authority read lock across every source read and priority
    // upsert. Database triggers take the conflicting owner write lock for
    // source mutations, including inserts where no row exists to row-lock.
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      await client.query(
        "SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))",
        [ownerAuthorityLockKey(owner)],
      );
      const board = await getScoutPriorityBoard(owner, client);
      await client.query("COMMIT");
      return board;
    } catch (error) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original error */ }
      throw error;
    } finally {
      client.release();
    }
  }
  const scoutsResult = await queryable.query(
    `SELECT id,name,role_title,brief,requirements,tags_json,status,created_by
       FROM recruiter_sequences WHERE created_by=$1 AND status='active'
       ORDER BY id DESC LIMIT $2`, [owner, QUERY_LIMIT],
  );
  const scouts = scoutsResult.rows.slice(0, QUERY_LIMIT - 1);

  const sourceQueries = [
    () => queryable.query(`SELECT m.id AS source_id,m.sequence_id AS scout_id,m.contact_id,m.candidate_score,
        m.status,m.created_at,c.id AS owned_contact_id,c.full_name,c.title,c.company_name,c.location,c.linkedin_url,c.enrichment_raw
      FROM recruiter_messages m
      INNER JOIN recruiter_agent_runs r ON r.id=m.run_id AND r.sequence_id=m.sequence_id
      INNER JOIN recruiter_sequences s ON s.id=m.sequence_id AND s.created_by=$1 AND s.status='active'
      INNER JOIN recruiting_contacts c ON c.id=m.contact_id AND c.owner_email=$1
      WHERE m.run_id IS NOT NULL ORDER BY m.created_at DESC,m.id DESC LIMIT $2`, [owner, QUERY_LIMIT]),
    () => queryable.query(`SELECT r.id AS source_id,r.scout_id,r.contact_id,r.parsed,r.extracted_text,r.fit_score,
        r.fit_breakdown,r.created_at,c.id AS owned_contact_id,c.full_name,c.title,c.company_name,c.location,c.linkedin_url,c.enrichment_raw
      FROM recruiting_resumes r
      INNER JOIN recruiter_sequences s ON s.id=r.scout_id AND s.created_by=$1 AND s.status='active'
      INNER JOIN recruiting_contacts c ON c.id=r.contact_id AND c.owner_email=$1
      WHERE r.owner_key=$1 AND r.is_self_apply=FALSE
      ORDER BY r.created_at DESC,r.id DESC LIMIT $2`, [owner, QUERY_LIMIT]),
    () => queryable.query(`SELECT id,owner_key,source,job_title,company_name,candidate_email,candidate_name,
        resume_snapshot,created_at FROM recruiting_job_applications
      WHERE owner_key=$1
      ORDER BY created_at DESC,id DESC LIMIT $2`, [owner, QUERY_LIMIT]),
    () => queryable.query(`SELECT id,scout_id,parsed,extracted_text,created_at FROM recruiting_resumes
      WHERE owner_key=$1 AND is_self_apply=TRUE ORDER BY created_at DESC,id DESC LIMIT $2`,
    [owner, QUERY_LIMIT]),
    () => queryable.query(`SELECT filename,parsed,extracted_text,updated_at FROM recruiting_user_resumes
      WHERE owner_key=$1 LIMIT 1`, [owner]),
  ];
  const sourceResults: any[] = [];
  for (const query of sourceQueries) sourceResults.push(await query());
  const [discoveryResult, uploadResult, appResult, selfApplyResumeResult, primaryResumeResult] = sourceResults;
  let truncated = scoutsResult.rows.length >= QUERY_LIMIT
    || discoveryResult.rows.length >= QUERY_LIMIT || uploadResult.rows.length >= QUERY_LIMIT
    || appResult.rows.length >= QUERY_LIMIT || selfApplyResumeResult.rows.length >= QUERY_LIMIT;
  type PriorityGroup = {
    scout: ScoutRow; contact: ContactRow; sources: Evidence[]; resumes: Array<{ parsed: any; text: string | null; createdAt: string }>;
    profileScores: number[];
  };
  const grouped = new Map<string, PriorityGroup>();
  const add = (scoutId: number, contact: ContactRow, evidence: Evidence, resume?: { parsed: any; text: string | null }, profileScore?: number | null) => {
    const scout = scouts.find((row) => row.id === scoutId);
    if (!scout || !contact || !Number.isSafeInteger(Number(contact.id))) return;
    const key = `${scoutId}:${contact.id}`;
    const group: PriorityGroup = grouped.get(key) ?? { scout, contact, sources: [], resumes: [], profileScores: [] };
    group.sources.push(evidence);
    if (resume) group.resumes.push({ ...resume, createdAt: evidence.capturedAt });
    if (typeof profileScore === "number" && Number.isFinite(profileScore)) group.profileScores.push(profileScore);
    grouped.set(key, group);
  };
  for (const row of discoveryResult.rows) {
    add(Number(row.scout_id), {
      id: Number(row.owned_contact_id), full_name: row.full_name, title: row.title, company_name: row.company_name,
      location: row.location, linkedin_url: row.linkedin_url, enrichment_raw: row.enrichment_raw,
    }, {
      kind: "discovery", ref: `message:${row.source_id}`, basis: "sourced_profile",
      capturedAt: new Date(row.created_at).toISOString(), status: String(row.status),
    }, undefined, row.candidate_score == null ? null : Number(row.candidate_score));
  }
  for (const row of uploadResult.rows) {
    add(Number(row.scout_id), {
      id: Number(row.owned_contact_id), full_name: row.full_name, title: row.title, company_name: row.company_name,
      location: row.location, linkedin_url: row.linkedin_url, enrichment_raw: row.enrichment_raw,
    }, {
      kind: "candidate_upload", ref: `resume:${row.source_id}`, basis: "candidate_upload", capturedAt: new Date(row.created_at).toISOString(),
      hash: evidenceDigest({ parsed: row.parsed, extractedText: row.extracted_text, fitScore: row.fit_score, fitBreakdown: row.fit_breakdown }),
    }, { parsed: row.parsed, text: row.extracted_text });
  }

  const applicationCandidates: any[] = [];
  const snapshotCoverage = { checked: 0, available: 0, missing: 0, invalid: 0, unusable: 0, linked: 0, unlinked: 0, excluded: 0 };
  for (const application of appResult.rows) {
    snapshotCoverage.checked++;
    snapshotCoverage.excluded++;
    const applicationBase = {
      candidateKey: `application:${application.id}`, applicationId: Number(application.id),
      candidateName: application.candidate_name, jobTitle: application.job_title, companyName: application.company_name,
      origin: "candidate_self_application", excludedFromProspects: true,
      exclusionReason: "candidate_self_application_not_recruiter_prospect",
      linked: false, contactId: null, scoutId: null,
    };
    if (application.resume_snapshot == null) {
      snapshotCoverage.missing++;
      applicationCandidates.push({
        ...applicationBase, source: null, resumeState: "missing", linkReason: "missing_retained_snapshot",
      });
      continue;
    }
    const snapshot = applicationSnapshotIsValid(application, owner);
    if (!snapshot) {
      snapshotCoverage.invalid++;
      applicationCandidates.push({
        ...applicationBase, source: null, resumeState: "invalid", linkReason: "invalid_retained_snapshot",
      });
      continue;
    }
    const usable = hasUsableResumeContent(snapshot.parsed, snapshot.extractedText);
    if (usable) snapshotCoverage.available++;
    else snapshotCoverage.unusable++;
    const evidence = {
      kind: "application_snapshot" as const, ref: `application:${application.id}`, basis: "retained_application_snapshot",
      capturedAt: new Date(application.created_at).toISOString(), hash: snapshot.sha256,
    };
    snapshotCoverage.unlinked++;
    applicationCandidates.push({
      ...applicationBase, source: evidence, resumeState: usable ? "available" : "unusable",
      linkReason: usable ? "candidate_self_application_not_recruiter_prospect" : "unusable_retained_snapshot",
    });
  }
  const excludedSelfApplications = selfApplyResumeResult.rows.map((row: any) => ({
    candidateKey: `self-application:${Number(row.id)}`,
    applicationId: Number(row.id), scoutId: Number(row.scout_id),
    origin: "scout_self_application", excludedFromProspects: true,
    exclusionReason: "candidate_self_application_not_recruiter_prospect",
    resumeState: hasUsableResumeContent(row.parsed, row.extracted_text) ? "available" : "unusable",
    createdAt: new Date(row.created_at).toISOString(),
  }));
  const primaryResume = primaryResumeResult.rows[0];
  const excludedPrimaryResume = primaryResume ? {
    candidateKey: "primary-resume",
    origin: "primary_personal_resume", excludedFromProspects: true,
    exclusionReason: "personal_resume_not_recruiter_prospect",
    resumeState: hasUsableResumeContent(primaryResume.parsed, primaryResume.extracted_text) ? "available" : "unusable",
    updatedAt: new Date(primaryResume.updated_at).toISOString(),
  } : { candidateKey: "primary-resume", origin: "primary_personal_resume", excludedFromProspects: true, resumeState: "missing" };

  const groupedContactIds = [...new Set([...grouped.values()].map((group) => Number(group.contact.id)))];
  const pipelineResult = groupedContactIds.length
    ? await queryable.query(`SELECT p.id,p.contact_id,p.stage,p.last_activity_at FROM recruiting_pipeline p
        INNER JOIN recruiting_contacts c ON c.id=p.contact_id AND c.owner_email=$1
        WHERE p.owner_email=$1 AND p.contact_id=ANY($2::int[])
        ORDER BY p.contact_id,p.last_activity_at DESC,p.id DESC LIMIT $3`,
      [owner, groupedContactIds, QUERY_LIMIT])
    : { rows: [] as any[], rowCount: 0 };
  const pipelineStagesByContact = new Map<number, string[]>();
  const pipelineFactsByContact = new Map<number, Array<{ id: number; stage: string; lastActivityAt: string }>>();
  truncated ||= pipelineResult.rows.length >= QUERY_LIMIT;
  for (const row of pipelineResult.rows) {
    const id = Number(row.contact_id);
    const stages = pipelineStagesByContact.get(id) ?? [];
    if (!stages.includes(String(row.stage))) stages.push(String(row.stage));
    pipelineStagesByContact.set(id, stages);
    const facts = pipelineFactsByContact.get(id) ?? [];
    facts.push({
      id: Number(row.id), stage: String(row.stage),
      lastActivityAt: new Date(row.last_activity_at).toISOString(),
    });
    pipelineFactsByContact.set(id, facts);
  }

  const rows: PriorityCandidate[] = [];
  for (const group of grouped.values()) {
    const storedTags = Array.isArray(group.scout.tags_json) ? group.scout.tags_json : [];
    const tagsSeen = new Set<string>();
    const tags: string[] = [];
    for (const tag of [...storedTags, ...extractTags([group.scout.name, group.scout.role_title].join("\n"), null)]) {
      const normalized = String(tag ?? "").toLowerCase().trim();
      if (normalized && !tagsSeen.has(normalized)) { tagsSeen.add(normalized); tags.push(normalized); }
    }
    group.sources.sort((a, b) => a.kind.localeCompare(b.kind) || a.ref.localeCompare(b.ref));
    group.resumes.sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
    const bestResume = group.resumes.find((resume) => hasUsableResumeContent(resume.parsed, resume.text));
    const fit = bestResume
      ? (() => {
          const score = parsedResumeFit(bestResume.parsed, tags, bestResume.text);
          return { score: score.score, matched: score.matched, missing: score.missing, basis: group.sources.find((source) =>
            source.kind === "candidate_upload" && source.capturedAt === bestResume.createdAt)?.basis === "candidate_upload"
            ? "candidate_upload" : "retained_application_snapshot" };
        })()
      : group.profileScores.length > 0
        ? { score: Math.max(...group.profileScores), matched: [], missing: [], basis: "stored_sourced_profile_score" }
        : null;
    const pipelineStages = pipelineStagesByContact.get(group.contact.id) ?? [];
    const pipelineFacts = pipelineFactsByContact.get(group.contact.id) ?? [];
    const custodyHash = evidenceDigest({
      owner,
      scout: group.scout,
      contact: { id: group.contact.id, name: group.contact.full_name, title: group.contact.title, company: group.contact.company_name, location: group.contact.location, profile: group.contact.linkedin_url, enrichment: group.contact.enrichment_raw },
      sources: group.sources, pipeline: pipelineFacts, fit,
    });
    const baseRow = { scout: group.scout, sources: group.sources, pipelineStages, fit };
    const { evidenceHash } = buildScoutPlanRequest(baseRow);
    const persisted = await queryable.query(`INSERT INTO recruiting_scout_priorities(owner_email,scout_id,contact_id,evidence_hash,custody_hash,sources_json)
      VALUES($1,$2,$3,$4,$5,$6::jsonb)
      ON CONFLICT(owner_email,scout_id,contact_id) DO UPDATE SET evidence_hash=EXCLUDED.evidence_hash,
        custody_hash=EXCLUDED.custody_hash,sources_json=EXCLUDED.sources_json,
        decision=CASE WHEN recruiting_scout_priorities.evidence_hash<>EXCLUDED.evidence_hash
          OR recruiting_scout_priorities.custody_hash<>EXCLUDED.custody_hash THEN NULL ELSE recruiting_scout_priorities.decision END,
        decision_actor=CASE WHEN recruiting_scout_priorities.evidence_hash<>EXCLUDED.evidence_hash
          OR recruiting_scout_priorities.custody_hash<>EXCLUDED.custody_hash THEN NULL ELSE recruiting_scout_priorities.decision_actor END,
        decision_at=CASE WHEN recruiting_scout_priorities.evidence_hash<>EXCLUDED.evidence_hash
          OR recruiting_scout_priorities.custody_hash<>EXCLUDED.custody_hash THEN NULL ELSE recruiting_scout_priorities.decision_at END,
        decision_evidence_hash=CASE WHEN recruiting_scout_priorities.evidence_hash<>EXCLUDED.evidence_hash
          OR recruiting_scout_priorities.custody_hash<>EXCLUDED.custody_hash THEN NULL ELSE recruiting_scout_priorities.decision_evidence_hash END,
        decision_custody_hash=CASE WHEN recruiting_scout_priorities.evidence_hash<>EXCLUDED.evidence_hash
          OR recruiting_scout_priorities.custody_hash<>EXCLUDED.custody_hash THEN NULL ELSE recruiting_scout_priorities.decision_custody_hash END,
        updated_at=now()
      RETURNING id,evidence_hash,custody_hash,decision,decision_actor,decision_at,decision_evidence_hash,decision_custody_hash`, [
      owner, group.scout.id, group.contact.id, evidenceHash, custodyHash, JSON.stringify(group.sources),
    ]);
    const priority = persisted.rows[0];
    const plans = await queryable.query(
      `SELECT id FROM recruiting_candidate_plans WHERE owner_email=$1 AND scout_id=$2 AND contact_id=$3 ORDER BY created_at DESC LIMIT 20`,
      [owner, group.scout.id, group.contact.id],
    );
    rows.push({
      scout: group.scout, contact: group.contact, sources: group.sources,
      pipelineStages, pipelineFacts, resume: bestResume?.parsed ?? null,
      resumeText: bestResume?.text ?? null, storedProfileScore: group.profileScores.length ? Math.max(...group.profileScores) : null,
      fit, evidenceHash, custodyHash, priorityId: priority.id,
      decision: priority.decision && priority.decision_evidence_hash === evidenceHash
        && priority.decision_custody_hash === custodyHash ? {
        decision: priority.decision, actor: priority.decision_actor, decidedAt: priority.decision_at,
        evidenceHash: priority.decision_evidence_hash,
      } : null,
      linked: true, planIds: plans.rows.map((plan) => plan.id),
    });
  }
  rows.sort((a, b) => {
    const scoreA = a.fit?.score ?? -1, scoreB = b.fit?.score ?? -1;
    return scoreB - scoreA || a.contact.full_name.localeCompare(b.contact.full_name);
  });
  const limited = rows.slice(0, BOARD_LIMIT);
  const byScout = scouts.map((scout) => ({
    id: Number(scout.id), name: scout.name, roleTitle: scout.role_title,
    priorities: limited.filter((row) => row.scout.id === scout.id).map((row) => ({
      priorityId: row.priorityId,
      candidateKey: `contact:${row.contact.id}`,
      scout: { id: Number(row.scout.id), name: row.scout.name, roleTitle: row.scout.role_title },
      candidate: {
        contactId: row.contact.id, fullName: row.contact.full_name, title: row.contact.title,
        companyName: row.contact.company_name, location: row.contact.location, profileUrl: row.contact.linkedin_url,
      },
      sources: row.sources,
      resumeState: row.resume ? "available"
        : row.sources.some((source) => source.kind === "candidate_upload" || source.kind === "application_snapshot")
          ? "unusable" : "profile_only",
      fit: row.fit, evidenceHash: row.evidenceHash, decision: row.decision, linked: row.linked, planIds: row.planIds,
    })),
  }));
  const evidenceHash = evidenceDigest(limited.map((row) => [row.priorityId, row.evidenceHash]));
  return {
    scouts: byScout, applications: applicationCandidates.slice(0, 200),
    excludedApplications: [...applicationCandidates, ...excludedSelfApplications].slice(0, 200),
    primaryResume: excludedPrimaryResume,
    coverage: {
      scouts: scouts.length,
      findings: discoveryResult.rows.length + uploadResult.rows.length,
      priorities: limited.length, retainedApplications: snapshotCoverage,
      excludedSelfApplications: {
        candidateJobApplications: appResult.rows.length,
        scoutApplications: selfApplyResumeResult.rows.length,
        primaryResume: excludedPrimaryResume.resumeState,
      },
    },
    truncated: truncated || rows.length > BOARD_LIMIT
      || applicationCandidates.length + excludedSelfApplications.length > 200,
    evidenceHash,
    sourceBasis: ["owned_run_discovery", "owned_candidate_upload", "verified_retained_application_snapshot"],
    _rows: limited,
  };
}

export function flattenPriorities(board: Awaited<ReturnType<typeof getScoutPriorityBoard>>) {
  return board._rows;
}

/**
 * Re-read owned evidence and expose the current candidate while the caller
 * performs its CAS/write in the same transaction. Acquire the owner lock before
 * any source snapshot: writers use the matching exclusive trigger lock, so
 * inserts into previously-empty source sets serialize with these writes too.
 * READ COMMITTED ensures source reads after waiting observe the writer commit.
 */
export async function withScoutPrioritySourceAuthority<T>(
  owner: string,
  priorityId: string,
  work: (client: Queryable, row: PriorityCandidate | null) => Promise<T>,
): Promise<T> {
  await ensureScoutPriorityTables();
  for (let attempt = 0; attempt < 3; attempt++) {
    const client = await pool.connect();
    try {
      await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
      await client.query(
        "SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))",
        [ownerAuthorityLockKey(owner)],
      );
      const board = await getScoutPriorityBoard(owner, client);
      const row = flattenPriorities(board).find((candidate) => candidate.priorityId === priorityId) ?? null;
      const result = await work(client, row);
      await client.query("COMMIT");
      return result;
    } catch (error: any) {
      try { await client.query("ROLLBACK"); } catch { /* preserve original error */ }
      if ((error?.code === "40001" || error?.code === "40P01") && attempt < 2) continue;
      throw error;
    } finally {
      client.release();
    }
  }
  throw new Error("scout_priority_transaction_conflict");
}