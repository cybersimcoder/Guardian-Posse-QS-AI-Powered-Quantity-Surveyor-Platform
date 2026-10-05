import { Router, type Request } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { ensureCareerTables, ensurePersonalHistory, careerKpis, validateApplicationInput } from "../services/recruitingCareer.js";
import {
  GetRecruitingCareerOverviewResponse, GetRecruitingCareerResumeResponse,
  RecordRecruitingCareerApplicationBody, RecordRecruitingCareerApplicationResponse,
  UpdateRecruitingCareerApplicationBody, UpdateRecruitingCareerApplicationResponse,
} from "@workspace/api-zod";

type CareerDeps = {
  ownerOf: (req: Request) => string;
  loadScoutForOwner: (id: number, owner: string) => Promise<any>;
  scoreJobs: (owner: string, resume: { parsed: unknown; extractedText: string | null }) => Promise<any>;
  scoreScout: (scout: any, parsed: unknown, text: string | null) => number;
};
const positive = (v: unknown) => typeof v === "string" && /^[1-9]\d*$/.test(v) && Number.isSafeInteger(Number(v)) ? Number(v) : null;
const parsedBits = (parsed: any) => ({
  name: typeof parsed?.fullName === "string" ? parsed.fullName : null,
  email: typeof parsed?.email === "string" ? parsed.email : null,
  skills: Array.isArray(parsed?.skills) ? parsed.skills.filter((s: unknown) => typeof s === "string") : [],
});
// Generated API validators use z.date(); pg's raw-query parser returns
// timestamp strings. Validate Date objects, then let JSON serialize ISO text.
const iso = (value: unknown) => value == null ? null : new Date(value as string);
const applicationView = (a: any) => ({
  id: a.id, jobId: a.job_id, jobTitle: a.job_title, companyName: a.company_name,
  resumeKey: a.resume_key, resumeFilename: a.resume_filename, status: a.status,
  notes: a.notes, appliedAt: iso(a.applied_at), updatedAt: iso(a.updated_at), source: "operator_recorded",
});
export function createCareerRouter(deps: CareerDeps) {
  const router = Router();
  async function scoutRows(owner: string) {
    const result = await db.execute(sql`SELECT r.*, c.full_name AS candidate_name, c.email AS candidate_email
      FROM recruiting_resumes r JOIN recruiting_contacts c ON c.id = r.contact_id AND c.owner_email = ${owner}
      WHERE r.owner_key = ${owner} AND r.is_self_apply = FALSE ORDER BY r.created_at DESC, r.id DESC`);
    // A retained document's owner is not authority to enter another org's scout.
    const visibility = new Map<number, any>();
    const rows: any[] = [];
    for (const row of result.rows as any[]) {
      if (!visibility.has(row.scout_id)) visibility.set(row.scout_id, await deps.loadScoutForOwner(row.scout_id, owner));
      if (visibility.get(row.scout_id)) rows.push(row);
    }
    return rows;
  }
  async function resolve(owner: string, key: string) {
    const match = /^(scout|personal):([1-9]\d*)$/.exec(key);
    if (!match || !Number.isSafeInteger(Number(match[2]))) return null;
    if (match[1] === "scout") {
      const row = (await scoutRows(owner)).find(r => r.id === Number(match[2]));
      return row ? { ...row, source: "scout", candidateKey: `contact:${row.contact_id}` } : null;
    }
    await ensurePersonalHistory(owner);
    const result = await db.execute(sql`SELECT * FROM recruiting_personal_resume_versions WHERE id = ${Number(match[2])} AND owner_key = ${owner}`);
    return result.rows[0] ? { ...result.rows[0], source: "personal", candidateKey: "self" } : null;
  }
  async function view(row: any, owner: string, targetScout?: any) {
    const bits = parsedBits(row.parsed);
    const scout = targetScout ?? (row.scout_id ? await deps.loadScoutForOwner(row.scout_id, owner) : null);
    return { key: `${row.source}:${row.id}`, source: row.source, id: row.id,
      scoutId: row.scout_id ?? null, contactId: row.contact_id ?? null, filename: row.filename,
      skills: bits.skills, fitScore: scout ? deps.scoreScout(scout, row.parsed, row.extracted_text) : null,
      createdAt: iso(row.created_at), primary: row.is_primary ?? false, originalAvailable: !!row.object_path };
  }
  async function applications(owner: string, candidateKey: string) {
    const result = await db.execute(sql`SELECT * FROM recruiting_candidate_applications
      WHERE owner_key = ${owner} AND candidate_key = ${candidateKey} ORDER BY updated_at DESC, id DESC`);
    return result.rows.map(applicationView);
  }
  async function portalCount(owner: string, candidateKey: string) {
    if (candidateKey !== "self") return 0;
    const result = await db.execute(sql`SELECT COUNT(*)::integer AS count FROM recruiting_job_applications WHERE owner_key = ${owner}`);
    return Number(result.rows[0].count);
  }
  router.use("/recruiting/career", async (req, res, next) => {
    if (!deps.ownerOf(req)) { res.status(401).json({ error: "auth_required" }); return; }
    try { await ensureCareerTables(); next(); }
    catch { res.status(503).json({ error: "career_storage_unavailable" }); }
  });
  router.get("/recruiting/career", async (req, res) => {
    const owner = deps.ownerOf(req);
    const scoutId = req.query.scoutId === undefined ? null : positive(req.query.scoutId);
    if (req.query.scoutId !== undefined && !scoutId) { res.status(400).json({ error: "bad_scout_id" }); return; }
    const scout = scoutId ? await deps.loadScoutForOwner(scoutId, owner) : null;
    if (scoutId && !scout) { res.status(404).json({ error: "scout_not_found" }); return; }
    const rows = await scoutRows(owner);
    const contactIds = scoutId ? new Set(rows.filter(r => r.scout_id === scoutId).map(r => r.contact_id)) : null;
    const groups = new Map<string, any>();
    for (const row of rows) {
      if (contactIds && !contactIds.has(row.contact_id)) continue;
      const candidateKey = `contact:${row.contact_id}`;
      if (!groups.has(candidateKey)) groups.set(candidateKey, {
        candidateKey, contactId: row.contact_id, name: row.candidate_name, email: row.candidate_email, resumes: [],
      });
      groups.get(candidateKey).resumes.push(await view({ ...row, source: "scout" }, owner, scout));
    }
    for (const group of groups.values()) group.kpis = careerKpis(await applications(owner, group.candidateKey));
    await ensurePersonalHistory(owner);
    const personal = await db.execute(sql`SELECT * FROM recruiting_personal_resume_versions WHERE owner_key = ${owner} ORDER BY created_at DESC,id DESC`);
    res.json(GetRecruitingCareerOverviewResponse.parse({ candidates: [...groups.values()],
      personalResumes: await Promise.all(personal.rows.map(row => view({ ...row, source: "personal" }, owner))) }));
  });
  router.get("/recruiting/career/resumes/:key", async (req, res) => {
    const owner = deps.ownerOf(req), row = await resolve(owner, String(req.params.key));
    if (!row) { res.status(404).json({ error: "resume_not_found" }); return; }
    const versions = row.source === "scout" ? (await scoutRows(owner)).filter(r => r.contact_id === row.contact_id)
      : (await db.execute(sql`SELECT * FROM recruiting_personal_resume_versions WHERE owner_key = ${owner} ORDER BY created_at DESC,id DESC`)).rows;
    const apps = await applications(owner, row.candidateKey);
    const jobs = await deps.scoreJobs(owner, { parsed: row.parsed, extractedText: row.extracted_text });
    const bits = parsedBits(row.parsed);
    res.json(GetRecruitingCareerResumeResponse.parse({ resume: await view(row, owner), candidateKey: row.candidateKey,
      candidateName: row.candidate_name ?? bits.name ?? "Your resume",
      versions: await Promise.all(versions.map(r => view({ ...r, source: row.source }, owner))),
      ...jobs, matches: jobs.matches.map((job: any) => ({ ...job, application: apps.find(a => a.jobId === job.jobId) ?? null })),
      applications: apps, kpis: careerKpis(apps, await portalCount(owner, row.candidateKey)) }));
  });
  router.post("/recruiting/career/resumes/:key/applications", async (req, res) => {
    const owner = deps.ownerOf(req), row = await resolve(owner, String(req.params.key));
    if (!row) { res.status(404).json({ error: "resume_not_found" }); return; }
    let input;
    try { input = validateApplicationInput(req.body); } catch (e: any) { res.status(400).json({ error: e.message }); return; }
    if (!RecordRecruitingCareerApplicationBody.safeParse({ ...req.body,
      appliedAt: input.appliedAt ? new Date(input.appliedAt) : input.appliedAt }).success) {
      res.status(400).json({ error: "invalid_application_input" }); return;
    }
    const jobId = positive(String(req.body.jobId));
    if (!jobId) { res.status(400).json({ error: "bad_job_id" }); return; }
    // Visibility is checked independently of top-30 ranking; a saved tracker
    // remains readable when a posting closes, but no hidden posting is admitted.
    const result = await db.execute(sql`SELECT id,title,company_name FROM recruiting_jobs WHERE id = ${jobId}
      AND status IN ('open','published') AND (posted_by = ${owner} OR moderation_status = 'approved')`);
    const job = result.rows[0];
    if (!job) { res.status(404).json({ error: "job_not_found" }); return; }
    const appliedAt = input.appliedAt ?? (input.status === "shortlisted" ? null : new Date().toISOString());
    const saved = await db.execute(sql`INSERT INTO recruiting_candidate_applications
      (owner_key,candidate_key,job_id,job_title,company_name,resume_key,resume_filename,status,notes,applied_at)
      VALUES (${owner},${row.candidateKey},${jobId},${job.title},${job.company_name},${String(req.params.key)},
        ${row.filename},${input.status},${input.notes ?? ""},${appliedAt}::timestamptz)
      ON CONFLICT (owner_key,candidate_key,job_id) DO NOTHING RETURNING *`);
    if (!saved.rows.length) { res.status(409).json({ error: "job_already_tracked_for_candidate" }); return; }
    res.status(201).json(RecordRecruitingCareerApplicationResponse.parse({ application: applicationView(saved.rows[0]) }));
  });
  router.patch("/recruiting/career/applications/:id", async (req, res) => {
    const id = positive(req.params.id), owner = deps.ownerOf(req);
    if (!id) { res.status(400).json({ error: "bad_application_id" }); return; }
    let input;
    try { input = validateApplicationInput(req.body); } catch (e: any) { res.status(400).json({ error: e.message }); return; }
    if (!UpdateRecruitingCareerApplicationBody.safeParse({ ...req.body,
      appliedAt: input.appliedAt ? new Date(input.appliedAt) : input.appliedAt }).success) {
      res.status(400).json({ error: "invalid_application_input" }); return;
    }
    const result = await db.execute(sql`UPDATE recruiting_candidate_applications SET status = ${input.status},
      notes = CASE WHEN ${input.notes !== undefined} THEN ${input.notes ?? ""} ELSE notes END,
      applied_at = CASE WHEN ${input.appliedAt !== undefined} THEN ${input.appliedAt ?? null}::timestamptz
        WHEN ${input.status} <> 'shortlisted' THEN COALESCE(applied_at, NOW()) ELSE applied_at END,
      updated_at = NOW() WHERE id = ${id} AND owner_key = ${owner} RETURNING *`);
    if (!result.rows.length) { res.status(404).json({ error: "application_not_found" }); return; }
    res.json(UpdateRecruitingCareerApplicationResponse.parse({ application: applicationView(result.rows[0]) }));
  });
  router.delete("/recruiting/career/applications/:id", async (req, res) => {
    const id = positive(req.params.id);
    if (!id) { res.status(400).json({ error: "bad_application_id" }); return; }
    const result = await db.execute(sql`DELETE FROM recruiting_candidate_applications WHERE id = ${id} AND owner_key = ${deps.ownerOf(req)} RETURNING id`);
    if (!result.rows.length) { res.status(404).json({ error: "application_not_found" }); return; }
    res.json({ deleted: true });
  });
  router.post("/recruiting/career/resumes/:key/primary", async (req, res) => {
    const owner = deps.ownerOf(req), row = await resolve(owner, String(req.params.key));
    if (!row || row.source !== "personal") { res.status(404).json({ error: "personal_resume_not_found" }); return; }
    await db.transaction(async tx => {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-personal:${owner}`},0))`);
      await tx.execute(sql`UPDATE recruiting_personal_resume_versions SET is_primary = FALSE WHERE owner_key = ${owner}`);
      await tx.execute(sql`UPDATE recruiting_personal_resume_versions SET is_primary = TRUE WHERE id = ${row.id} AND owner_key = ${owner}`);
      await tx.execute(sql`UPDATE recruiting_user_resumes SET filename = ${row.filename}, mime_type = ${row.mime_type},
        size_bytes = ${row.size_bytes}, extracted_text = ${row.extracted_text}, parsed = ${JSON.stringify(row.parsed)}::jsonb,
        updated_at = NOW() WHERE owner_key = ${owner}`);
    });
    res.json({ primary: true, resumeKey: String(req.params.key) });
  });
  router.get("/recruiting/career/resumes/:key/original", async (req, res) => {
    const row = await resolve(deps.ownerOf(req), String(req.params.key));
    if (!row?.object_path || !row.object_sha256) { res.status(404).json({ error: "original_not_retained" }); return; }
    const bytes = await new ObjectStorageService().readCandidateResumeObject(row.object_path);
    if (createHash("sha256").update(bytes).digest("hex") !== row.object_sha256) {
      res.status(409).json({ error: "resume_integrity_mismatch" }); return;
    }
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("Content-Type", "application/octet-stream");
    res.setHeader("Content-Disposition", `attachment; filename*=UTF-8''${encodeURIComponent(row.filename)}`);
    res.send(bytes);
  });
  router.use("/recruiting/career", (error: unknown, req: Request, res: any, _next: any) => {
    req.log?.error({ errorType: error instanceof Error ? error.name : "unknown" }, "Career request failed");
    res.status(500).json({ error: "career_request_failed" });
  });
  return router;
}