import { pool } from "@workspace/db";
import { computeScoutResumeFit, type MatchingResume } from "./scoutResumeMatching.js";
import { extractTags } from "./scoutScoring.js";

export type WorkspaceQuery = { query(text: string, values?: unknown[]): Promise<{ rows: any[] }> };
export type PipelineFact = { id: number; stage: string; jobTitle: string | null; lastActivityAt: string };
const VAULT_LIMIT = 1000;
const MATCH_LIMIT = 100;
const strings = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
const object = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
const text = (value: unknown): string | null => typeof value === "string" ? value : null;

export function normalizeMatchingResume(value: unknown): MatchingResume {
  const parsed = object(value);
  return {
    skills: strings(parsed.skills), certifications: strings(parsed.certifications),
    summary: text(parsed.summary), currentTitle: text(parsed.currentTitle), currentCompany: text(parsed.currentCompany),
    totalYears: typeof parsed.totalYears === "number" && Number.isFinite(parsed.totalYears) ? parsed.totalYears : null,
    experience: (Array.isArray(parsed.experience) ? parsed.experience : []).map((value) => {
      const row = object(value);
      return { company: text(row.company), title: text(row.title), bullets: strings(row.bullets) };
    }),
    education: (Array.isArray(parsed.education) ? parsed.education : []).map((value) => {
      const row = object(value);
      return { school: text(row.school), degree: text(row.degree) };
    }),
  };
}

/** Job-specific current facts; never infer a Scout caused a hire or replace another job's status. */
export async function getCandidatePipeline(
  owner: string, contactIds: number[], queryable: WorkspaceQuery = pool,
): Promise<Map<number, PipelineFact[]>> {
  if (!contactIds.length) return new Map();
  const { rows } = await queryable.query(`
    SELECT p.id,p.contact_id,p.stage,p.last_activity_at,j.title AS job_title
    FROM recruiting_pipeline p
    INNER JOIN recruiting_contacts c ON c.id=p.contact_id AND c.owner_email=$1
    LEFT JOIN recruiting_jobs j ON j.id=p.job_id
    WHERE p.owner_email=$1 AND p.contact_id=ANY($2::integer[])
    ORDER BY p.last_activity_at DESC,p.id DESC`, [owner, [...new Set(contactIds)]]);
  const facts = new Map<number, PipelineFact[]>();
  for (const row of rows) {
    const id = Number(row.contact_id);
    const entries = facts.get(id) ?? [];
    entries.push({
      id: Number(row.id), stage: row.stage, jobTitle: row.job_title ?? null,
      lastActivityAt: new Date(row.last_activity_at).toISOString(),
    });
    facts.set(id, entries);
  }
  return facts;
}

export function candidateClosed(facts: PipelineFact[]): boolean {
  // A hired card for one job must not hide an active candidacy for another.
  return facts.length > 0 && facts.every((fact) => ["hired", "rejected"].includes(fact.stage));
}

/** Explicit candidate identity only. Never substitute an operator's personal resume. */
export async function getStoredCandidateResumeFit(
  owner: string, contactId: number, tags: string[], queryable: WorkspaceQuery = pool,
) {
  const { rows } = await queryable.query(`
    SELECT r.id,r.parsed,r.extracted_text FROM recruiting_resumes r
    INNER JOIN recruiting_contacts c ON c.id=r.contact_id AND c.owner_email=$1
    INNER JOIN recruiter_sequences s ON s.id=r.scout_id AND s.created_by=$1
    WHERE r.owner_key=$1 AND r.contact_id=$2 AND r.is_self_apply=FALSE
    ORDER BY r.created_at DESC,r.id DESC LIMIT 100`, [owner, contactId]);
  let best: null | ReturnType<typeof computeScoutResumeFit> & { resumeId: number } = null;
  for (const row of rows) {
    const parsed = normalizeMatchingResume(row.parsed);
    const raw = text(row.extracted_text);
    parsed.summary = [parsed.summary, raw].filter(Boolean).join("\n");
    if (![...parsed.skills, parsed.summary, parsed.currentTitle, ...parsed.certifications,
      ...parsed.experience.flatMap((item) => [item.title, ...(item.bullets ?? [])])].filter(Boolean).join("").trim()) continue;
    const fit = computeScoutResumeFit(parsed, tags, raw);
    if (!best || fit.score > best.score) best = { ...fit, resumeId: Number(row.id) };
  }
  return best;
}

export async function getScoutVaultCandidates(
  owner: string, scoutId: number, includeClosed = false, queryable: WorkspaceQuery = pool,
) {
  const scoutResult = await queryable.query(
    "SELECT id,name,role_title,brief,requirements,tags_json FROM recruiter_sequences WHERE id=$1 AND created_by=$2",
    [scoutId, owner],
  );
  const scout = scoutResult.rows[0];
  if (!scout) return null;
  const tags = strings(scout.tags_json);
  const scoutTags = tags.length ? tags : extractTags([scout.name, scout.role_title, scout.brief].join("\n"), scout.requirements);
  const { rows } = await queryable.query(`
    SELECT r.id,r.scout_id,r.contact_id,r.filename,r.parsed,r.extracted_text,
      s.name AS source_scout_name,c.full_name
    FROM recruiting_resumes r
    INNER JOIN recruiter_sequences s ON s.id=r.scout_id AND s.created_by=$1
    LEFT JOIN recruiting_contacts c ON c.id=r.contact_id AND c.owner_email=$1
    WHERE r.owner_key=$1 AND r.is_self_apply=FALSE AND (r.contact_id IS NULL OR c.id IS NOT NULL)
    ORDER BY r.created_at DESC,r.id DESC LIMIT $2`, [owner, VAULT_LIMIT + 1]);
  const scannedRows = rows.slice(0, VAULT_LIMIT);
  const facts = await getCandidatePipeline(owner, scannedRows.flatMap((row) => row.contact_id == null ? [] : [Number(row.contact_id)]), queryable);
  const candidates = new Map<string, {
    resumeId: number; scoutId: number; contactId: number | null; candidateName: string;
    filename: string; sourceScoutName: string; skills: string[]; pipeline: PipelineFact[];
    fit: null | { score: number; matched: string[]; missing: string[]; signals: string[] };
  }>();
  for (const row of scannedRows) {
    const parsed = normalizeMatchingResume(row.parsed);
    const raw = text(row.extracted_text);
    // Match full retained text as well as parsed fields, without modifying the stored document.
    parsed.summary = [parsed.summary, raw].filter(Boolean).join("\n");
    const content = [...parsed.skills, parsed.summary ?? "", parsed.currentTitle ?? "", ...parsed.certifications,
      ...parsed.experience.flatMap((item) => [item.title ?? "", ...(item.bullets ?? [])]), raw ?? ""].join("").trim();
    const fit = content && scoutTags.length ? computeScoutResumeFit(parsed, scoutTags, raw) : null;
    const contactId = row.contact_id == null ? null : Number(row.contact_id);
    const candidate = {
      resumeId: Number(row.id), scoutId: Number(row.scout_id), contactId,
      candidateName: row.full_name || text(object(row.parsed).name) || row.filename,
      filename: row.filename, sourceScoutName: row.source_scout_name,
      skills: parsed.skills, pipeline: contactId == null ? [] : facts.get(contactId) ?? [],
      fit: fit ? { score: fit.score, matched: fit.matched, missing: fit.missing, signals: fit.signals } : null,
    };
    // Multiple versions remain stored. Rank one best version per explicitly linked candidate.
    // Unlinked documents are separate: never infer identity from email/name.
    const key = contactId == null ? `resume:${row.id}` : `contact:${contactId}`;
    const previous = candidates.get(key);
    if (!previous || (candidate.fit?.score ?? -1) > (previous.fit?.score ?? -1)) candidates.set(key, candidate);
  }
  const all = [...candidates.values()];
  const excludedClosed = includeClosed ? 0 : all.filter((candidate) => candidateClosed(candidate.pipeline)).length;
  const eligible = all.filter((candidate) => includeClosed || !candidateClosed(candidate.pipeline))
    .sort((a, b) => (b.fit?.score ?? -1) - (a.fit?.score ?? -1) || a.candidateName.localeCompare(b.candidateName));
  return {
    matches: eligible.slice(0, MATCH_LIMIT), scanned: scannedRows.length, eligible: eligible.length,
    returned: Math.min(eligible.length, MATCH_LIMIT), excludedClosed,
    truncated: rows.length > VAULT_LIMIT || eligible.length > MATCH_LIMIT,
    asOf: new Date().toISOString(), scoutName: scout.name as string,
  };
}

export async function getScoutCandidateTracking(owner: string, queryable: WorkspaceQuery = pool) {
  const { rows } = await queryable.query(`
    WITH linked AS (
      SELECT m.sequence_id AS scout_id,m.contact_id FROM recruiter_messages m
      INNER JOIN recruiter_agent_runs ar ON ar.id=m.run_id AND ar.sequence_id=m.sequence_id
      INNER JOIN recruiter_sequences s ON s.id=m.sequence_id AND s.created_by=$1
      INNER JOIN recruiting_contacts c ON c.id=m.contact_id AND c.owner_email=$1
      WHERE m.run_id IS NOT NULL
      UNION
      SELECT r.scout_id,r.contact_id FROM recruiting_resumes r
      INNER JOIN recruiter_sequences s ON s.id=r.scout_id AND s.created_by=$1
      INNER JOIN recruiting_contacts c ON c.id=r.contact_id AND c.owner_email=$1
      WHERE r.owner_key=$1 AND r.is_self_apply=FALSE
    ), candidate_counts AS (
      SELECT scout_id,count(*)::integer AS count,
        count(*) FILTER (WHERE NOT EXISTS (
          SELECT 1 FROM recruiting_pipeline p WHERE p.contact_id=linked.contact_id AND p.owner_email=$1
        ))::integer AS untracked FROM linked GROUP BY scout_id
    ), stage_counts AS (
      SELECT scout_id,stage,count(DISTINCT l.contact_id)::integer AS count
      FROM linked l INNER JOIN recruiting_pipeline p ON p.contact_id=l.contact_id AND p.owner_email=$1
      GROUP BY scout_id,stage
    ), stages AS (
      SELECT scout_id,jsonb_object_agg(stage,count) AS stages FROM stage_counts GROUP BY scout_id
    ), resumes AS (
      SELECT r.scout_id,count(*)::integer AS count FROM recruiting_resumes r
      LEFT JOIN recruiting_contacts c ON c.id=r.contact_id AND c.owner_email=$1
      WHERE r.owner_key=$1 AND r.is_self_apply=FALSE AND (r.contact_id IS NULL OR c.id IS NOT NULL)
      GROUP BY r.scout_id
    )
    SELECT s.id AS scout_id,COALESCE(cc.count,0) AS candidate_count,COALESCE(cc.untracked,0) AS untracked,
      COALESCE(st.stages,'{}'::jsonb) AS stages,COALESCE(r.count,0) AS resume_count
    FROM recruiter_sequences s
    LEFT JOIN candidate_counts cc ON cc.scout_id=s.id LEFT JOIN stages st ON st.scout_id=s.id
    LEFT JOIN resumes r ON r.scout_id=s.id WHERE s.created_by=$1 ORDER BY s.updated_at DESC`, [owner]);
  return {
    tracking: rows.map((row) => ({
      scoutId: Number(row.scout_id), candidateCount: Number(row.candidate_count), resumeCount: Number(row.resume_count),
      untracked: Number(row.untracked), stages: row.stages as Record<string, number>,
    })),
    asOf: new Date().toISOString(),
  };
}
