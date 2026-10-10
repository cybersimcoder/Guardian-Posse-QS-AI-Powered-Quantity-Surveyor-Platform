import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import { pool } from "@workspace/db";

const text = z.string().trim().max(4000);
export const recruitingKind = z.enum(["resume", "match", "outreach"]);
export const recruitingInput = z.object({
  kind: recruitingKind,
  label: z.string().trim().min(1).max(160),
  resumeText: z.string().trim().min(1).max(60000),
  jobText: z.string().trim().max(30000).default(""),
}).strict().superRefine((input, ctx) => {
  if (input.kind !== "resume" && !input.jobText)
    ctx.addIssue({ code: "custom", path: ["jobText"], message: "Role information is required." });
});
const results = {
  resume: z.object({
    firstName: text, lastName: text, email: z.union([z.literal(""), z.string().email().max(320)]),
    phone: text, title: text, skills: z.array(text.min(1)).max(80), summary: text,
  }).strict(),
  match: z.object({
    matchedSkills: z.array(text.min(1)).max(80), missingSkills: z.array(text.min(1)).max(80),
    assessment: text,
  }).strict(),
  outreach: z.object({ subject: text.min(1), body: z.string().trim().min(1).max(12000) }).strict(),
};
export function parseRecruitingResult(kind: keyof typeof results, value: unknown) {
  return results[kind].parse(value);
}
export type RecruitingInput = z.infer<typeof recruitingInput>;
const digest = (value: unknown) => createHash("sha256").update(JSON.stringify(value)).digest("hex");

let initialized: Promise<void> | undefined;
async function ensureStore() {
  if (!initialized) initialized = (async () => {
    // Called only behind the native installation-operator gate. Never create
    // this local-personal-data surface on the hosted service at import time.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("SELECT pg_advisory_xact_lock(hashtext('gp-offline-recruiting-schema'))");
      await client.query(`CREATE TABLE IF NOT EXISTS gp_offline_recruiting (
        id UUID PRIMARY KEY, owner TEXT NOT NULL, label TEXT NOT NULL, kind TEXT NOT NULL,
        input JSONB NOT NULL, result JSONB, status TEXT NOT NULL,
        lease UUID, lease_until TIMESTAMPTZ, model TEXT, error TEXT,
        events JSONB NOT NULL DEFAULT '[]', created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
      )`);
      await client.query("COMMIT");
    } catch (error) { await client.query("ROLLBACK"); throw error; }
    finally { client.release(); }
  })().catch(error => { initialized = undefined; throw error; });
  await initialized;
}
export const JOB_FIELDS = `id, label, kind, input, result, status, model, error, events,
  created_at AS "createdAt", updated_at AS "updatedAt"`;
const event = (type: string, value: unknown = null) =>
  JSON.stringify([{ type, at: new Date().toISOString(), digest: digest(value) }]);

export async function createRecruitingJob(owner: string, input: RecruitingInput) {
  await ensureStore();
  const r = await pool.query(`INSERT INTO gp_offline_recruiting
    (id, owner, label, kind, input, status, events) VALUES ($1,$2,$3,$4,$5,'queued',$6)
    RETURNING ${JOB_FIELDS}`, [randomUUID(), owner, input.label, input.kind, input, event("queued", input)]);
  return r.rows[0];
}
export async function listRecruitingJobs(owner: string) {
  await ensureStore();
  // Do not silently retry a model task after a crash. Preserve an interrupted
  // terminal outcome and require a new explicitly queued task.
  await pool.query(`UPDATE gp_offline_recruiting SET status='failed', error='Agent lease expired; execution outcome unknown.',
    lease=NULL, lease_until=NULL, updated_at=now(), events=events || $2::jsonb
    WHERE owner=$1 AND status='running' AND lease_until <= now()`,
    [owner, event("interrupted")]);
  const r = await pool.query(`SELECT ${JOB_FIELDS} FROM gp_offline_recruiting
    WHERE owner=$1 ORDER BY created_at DESC LIMIT 100`, [owner]);
  return r.rows;
}
export async function claimRecruitingJob(owner: string, id: string) {
  await ensureStore();
  const lease = randomUUID();
  const r = await pool.query(`UPDATE gp_offline_recruiting SET status='running',
    lease=$3, lease_until=now()+interval '10 minutes', updated_at=now(), events=events || $4::jsonb
    WHERE id=$1 AND owner=$2 AND status='queued'
    RETURNING ${JOB_FIELDS}, lease, lease_until AS "leaseUntil"`, [id, owner, lease, event("claimed")]);
  return r.rows[0] ?? null;
}
export async function finishRecruitingJob(owner: string, id: string, lease: string,
  payload: { result?: unknown; model?: string; error?: string }) {
  await ensureStore();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(`SELECT kind FROM gp_offline_recruiting WHERE id=$1 AND owner=$2
      AND status='running' AND lease=$3 AND lease_until > now() FOR UPDATE`, [id, owner, lease]);
    if (!existing.rows[0]) { await client.query("ROLLBACK"); return null; }
    const kind = recruitingKind.parse(existing.rows[0].kind);
    const result = payload.error ? null : parseRecruitingResult(kind, payload.result);
    const status = payload.error ? "failed" : "needs_review";
    const r = await client.query(`UPDATE gp_offline_recruiting SET status=$4, result=$5, model=$6, error=$7,
      lease=NULL, lease_until=NULL, updated_at=now(), events=events || $8::jsonb
      WHERE id=$1 AND owner=$2 AND lease=$3 RETURNING ${JOB_FIELDS}`,
      [id, owner, lease, status, result, payload.model ?? null, payload.error ?? null, event(status, result)]);
    await client.query("COMMIT");
    return r.rows[0];
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function reviewRecruitingJob(owner: string, id: string, payload: { result: unknown; reviewed: true }) {
  await ensureStore();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const r = await client.query(`SELECT kind FROM gp_offline_recruiting
      WHERE id=$1 AND owner=$2 AND status='needs_review' FOR UPDATE`, [id, owner]);
    if (!r.rows[0]) { await client.query("ROLLBACK"); return null; }
    const result = parseRecruitingResult(recruitingKind.parse(r.rows[0].kind), payload.result);
    const saved = await client.query(`UPDATE gp_offline_recruiting SET status='approved', result=$3,
      updated_at=now(), events=events || $4::jsonb WHERE id=$1 AND owner=$2 RETURNING ${JOB_FIELDS}`,
      [id, owner, result, event("installation_operator_review", result)]);
    await client.query("COMMIT");
    return saved.rows[0];
  } catch (error) { await client.query("ROLLBACK"); throw error; }
  finally { client.release(); }
}
export async function cancelRecruitingJob(owner: string, id: string) {
  await ensureStore();
  const r = await pool.query(`UPDATE gp_offline_recruiting SET status='cancelled', lease=NULL,
    lease_until=NULL, updated_at=now(), events=events || $3::jsonb
    WHERE id=$1 AND owner=$2 AND status IN ('queued','running','needs_review')
    RETURNING ${JOB_FIELDS}`, [id, owner, event("cancelled")]);
  return r.rows[0] ?? null;
}
