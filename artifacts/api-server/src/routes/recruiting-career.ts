import { Router, type Request } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { readApplicationResume, retainApplicationResume } from "../services/applicationResumeSnapshot.js";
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
function submittedSnapshot(app: any) {
  const snapshot = readApplicationResume(app?.resume_snapshot);
  if (!snapshot) return null;
  try {
    retainApplicationResume({ candidateEmail: app.candidate_email, candidateName: app.candidate_name },
      snapshot, snapshot.source);
    return snapshot;
  } catch { return null; }
}
// Generated API validators use z.date(); pg's raw-query parser returns
// timestamp strings. Validate Date objects, then let JSON serialize ISO text.
const iso = (value: unknown) => value == null ? null : new Date(value as string);
const applicationView = (a: any) => ({
  id: a.id, jobId: a.job_id, jobTitle: a.job_title, companyName: a.company_name,
  resumeKey: a.resume_key, resumeFilename: a.resume_filename, status: a.status,
  notes: a.notes, appliedAt: iso(a.applied_at), updatedAt: iso(a.updated_at), source: a.source ?? "operator_recorded",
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
      if (row.scout_id === null) { rows.push(row); continue; }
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
  router.get("/recruiting/career/baseline", async (req, res) => {
    const owner = deps.ownerOf(req);
    const visible = await scoutRows(owner);
    const contacts = await db.execute(sql`SELECT id,full_name FROM recruiting_contacts WHERE owner_email = ${owner} ORDER BY id`);
    const candidates = new Set(visible.map(r => r.contact_id));
    const unlinked = await db.execute(sql`SELECT r.id,r.filename,r.scout_id,r.contact_id
      FROM recruiting_resumes r LEFT JOIN recruiting_contacts c ON c.id = r.contact_id
      WHERE r.owner_key = ${owner} AND r.is_self_apply = FALSE
        AND (r.contact_id IS NULL OR c.owner_email IS DISTINCT FROM ${owner}) ORDER BY r.id`);
    const unlinkedResumes: any[] = [];
    for (const r of unlinked.rows as any[]) {
      if (r.scout_id !== null && !await deps.loadScoutForOwner(r.scout_id, owner)) continue;
      unlinkedResumes.push({ resumeKey: `scout:${r.id}`, filename: r.filename,
        reason: r.contact_id === null ? "candidate_link_required" : "candidate_ownership_review_required" });
    }
    const history = await db.execute(sql`SELECT p.id,p.contact_id,p.stage,p.last_activity_at,
      j.title AS job_title,l.resume_key
      FROM recruiting_pipeline p JOIN recruiting_contacts c ON c.id=p.contact_id AND c.owner_email=${owner}
      LEFT JOIN recruiting_jobs j ON j.id=p.job_id
      LEFT JOIN recruiting_resume_history_links l ON l.pipeline_id=p.id AND l.owner_key=${owner}
      WHERE (p.owner_email=${owner} OR p.owner_email IS NULL) ORDER BY p.created_at,p.id`);
    const portal = await db.execute(sql`SELECT id,job_title,status,resume_filename,created_at
      FROM recruiting_job_applications WHERE owner_key=${owner} ORDER BY created_at,id`);
    const received = await db.execute(sql`SELECT a.*,r.id AS retained_resume_id
      FROM recruiting_job_applications a JOIN recruiting_jobs j ON a.source='own' AND a.external_id=j.id::text
      LEFT JOIN recruiting_resumes r ON r.owner_key=${owner} AND r.received_application_id=a.id
      WHERE j.posted_by=${owner} ORDER BY a.created_at,a.id`);
    // Read-through alignment retains original IDs, dates and stages. A linked
    // document is a human association, never retroactive submission proof.
    res.json({ resumeCount: visible.length + unlinkedResumes.length, candidateCount: candidates.size,
      unlinkedResumes,
      contactsWithoutResume: contacts.rows.filter((c: any) => !candidates.has(c.id))
        .map((c: any) => ({ contactId: c.id, name: c.full_name })),
      legacyHistory: history.rows.map((p: any) => ({
        id: p.id, source: "legacy_pipeline", candidateKey: `contact:${p.contact_id}`,
        jobTitle: p.job_title ?? "Job not recorded", status: p.stage,
        resumeKey: visible.some(r => `scout:${r.id}` === p.resume_key && r.contact_id === p.contact_id) ? p.resume_key : null,
        recordedAt: p.last_activity_at == null ? null : new Date(p.last_activity_at).toISOString(),
      })),
      portalApplications: portal.rows.map((p: any) => ({ id: p.id, jobTitle: p.job_title, status: p.status,
        resumeFilename: p.resume_filename, recordedAt: new Date(p.created_at).toISOString() })),
      receivedApplications: received.rows.map((p: any) => ({ id: p.id, jobTitle: p.job_title, status: p.status,
        resumeFilename: p.resume_filename, candidateName: p.candidate_name, candidateEmail: p.candidate_email,
        recordedAt: new Date(p.created_at).toISOString(), canImport: !!submittedSnapshot(p),
        resumeKey: p.retained_resume_id == null ? null : `scout:${p.retained_resume_id}` })),
      note: "Existing source history is preserved. Historical resume links are operator-confirmed associations, not proof of the original submitted version. Outreach stages and portal email statuses do not establish an employer application. Personal portal submissions remain separate from recruiter prospects.",
    });
  });
  router.post("/recruiting/career/received-applications/:id/intake", async (req, res) => {
    const owner = deps.ownerOf(req), id = positive(req.params.id), selectedId = req.body?.contactId;
    if (!id || (selectedId !== undefined && (!Number.isSafeInteger(selectedId) || selectedId < 1))) {
      res.status(400).json({ error: "invalid_intake_input" }); return;
    }
    const result = await db.execute(sql`SELECT a.*,j.id AS job_id
      FROM recruiting_job_applications a JOIN recruiting_jobs j ON a.source='own' AND a.external_id=j.id::text
      WHERE a.id=${id} AND j.posted_by=${owner}`);
    const app: any = result.rows[0], snapshot = readApplicationResume(app?.resume_snapshot);
    if (!app) { res.status(404).json({ error: "received_application_not_found" }); return; }
    if (!snapshot) { res.status(409).json({ error: "submitted_resume_evidence_unavailable" }); return; }
    try {
      // The snapshot hash alone does not establish whose resume it contains.
      retainApplicationResume({ candidateEmail: app.candidate_email, candidateName: app.candidate_name },
        snapshot, snapshot.source);
    } catch { res.status(409).json({ error: "submitted_resume_identity_mismatch" }); return; }
    try {
      const saved = await db.transaction(async tx => {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${`recruiting-resume:${owner}`},0))`);
        const prior = await tx.execute(sql`SELECT r.id,r.contact_id,a.id AS application_id FROM recruiting_resumes r
          LEFT JOIN recruiting_candidate_applications a ON a.owner_key=${owner} AND a.resume_key='scout:' || r.id::text
          WHERE r.owner_key=${owner} AND r.received_application_id=${id}`);
        if (prior.rows.length) {
          const r: any = prior.rows[0];
          if (!r.contact_id) throw new Error("imported_candidate_link_requires_review");
          return { resumeKey: `scout:${r.id}`, contactId: r.contact_id, applicationId: r.application_id ?? null };
        }
        let contact: any;
        const email = parsedBits(snapshot.parsed).email ?? app.candidate_email;
        if (selectedId !== undefined) {
          contact = (await tx.execute(sql`SELECT id,email FROM recruiting_contacts WHERE id=${selectedId} AND owner_email=${owner}`)).rows[0];
          if (!contact) throw new Error("candidate_not_found");
          if (contact.email && email && contact.email.toLowerCase() !== email.toLowerCase()) throw new Error("resume_candidate_email_mismatch");
        } else {
          if (email && (await tx.execute(sql`SELECT id FROM recruiting_contacts
            WHERE owner_email=${owner} AND lower(email)=lower(${email})`)).rows.length) throw new Error("candidate_confirmation_required");
          contact = (await tx.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name,email,source)
            VALUES (${owner},${app.candidate_name ?? parsedBits(snapshot.parsed).name ?? "Submitted candidate"},
              ${email ?? null},'received_application') RETURNING id`)).rows[0];
        }
        const r: any = (await tx.execute(sql`INSERT INTO recruiting_resumes
          (owner_key,scout_id,contact_id,received_application_id,filename,parsed,extracted_text,created_at)
          VALUES (${owner},NULL,${contact.id},${id},${snapshot.filename},${JSON.stringify(snapshot.parsed)}::jsonb,
            ${snapshot.extractedText},${app.created_at}::timestamp) RETURNING id`)).rows[0];
        const key = `scout:${r.id}`;
        const tracked = await tx.execute(sql`INSERT INTO recruiting_candidate_applications
          (owner_key,candidate_key,job_id,job_key,job_title,company_name,resume_key,resume_filename,status,notes,applied_at,source)
          VALUES (${owner},${`contact:${contact.id}`},${app.job_id},${`internal:${app.job_id}`},${app.job_title},
            ${app.company_name},${key},${snapshot.filename},'applied',
            ${`Received platform submission ${id}; original delivery status: ${app.status}. Not employer confirmation.`},
            ${app.created_at}::timestamptz,'portal_submission')
          ON CONFLICT DO NOTHING RETURNING id`);
        if (!tracked.rows.length) throw new Error("job_already_tracked_for_candidate");
        return { resumeKey: key, contactId: contact.id, applicationId: Number(tracked.rows[0].id) };
      });
      res.json(saved);
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      const allowed = ["candidate_not_found", "resume_candidate_email_mismatch", "candidate_confirmation_required",
        "job_already_tracked_for_candidate", "imported_candidate_link_requires_review"];
      if (!allowed.includes(code)) throw error;
      res.status(code === "candidate_not_found" ? 404 : 409).json({ error: code });
    }
  });
  router.post("/recruiting/career/baseline/pipeline/:id/resume", async (req, res) => {
    const owner = deps.ownerOf(req), id = positive(req.params.id);
    const key = typeof req.body?.resumeKey === "string" ? req.body.resumeKey : "";
    const resume = await resolve(owner, key);
    if (!id || !resume || resume.source !== "scout") { res.status(404).json({ error: "history_or_resume_not_found" }); return; }
    const result = await db.execute(sql`INSERT INTO recruiting_resume_history_links(owner_key,pipeline_id,resume_key,candidate_key)
      SELECT ${owner},p.id,${key},${resume.candidateKey}
      FROM recruiting_pipeline p JOIN recruiting_contacts c ON c.id=p.contact_id AND c.owner_email=${owner}
      WHERE p.id=${id} AND p.contact_id=${resume.contact_id} AND (p.owner_email=${owner} OR p.owner_email IS NULL)
      ON CONFLICT (owner_key,pipeline_id) DO NOTHING RETURNING id`);
    if (!result.rows.length) { res.status(409).json({ error: "history_mismatch_or_already_linked" }); return; }
    res.json({ linked: true, resumeKey: key });
  });
  router.post("/recruiting/career/resumes/:key/candidate", async (req, res) => {
    const owner = deps.ownerOf(req), match = /^scout:([1-9]\d*)$/.exec(String(req.params.key));
    const contactId = req.body?.contactId;
    if (!match || !Number.isSafeInteger(Number(match[1])) || !Number.isSafeInteger(contactId) || contactId < 1) {
      res.status(400).json({ error: "invalid_candidate_link" }); return;
    }
    const result = await db.execute(sql`SELECT r.*,c.email AS target_email FROM recruiting_resumes r
      CROSS JOIN recruiting_contacts c WHERE r.id=${Number(match[1])} AND r.owner_key=${owner}
      AND r.is_self_apply=FALSE AND r.contact_id IS NULL AND c.id=${contactId} AND c.owner_email=${owner}`);
    const row: any = result.rows[0];
    if (!row || (row.scout_id !== null && !await deps.loadScoutForOwner(row.scout_id, owner))) {
      res.status(404).json({ error: "unassigned_resume_or_candidate_not_found" }); return;
    }
    if (row.target_email && row.parsed?.email && row.target_email.toLowerCase() !== String(row.parsed.email).toLowerCase()) {
      res.status(409).json({ error: "resume_candidate_email_mismatch" }); return;
    }
    const saved = await db.execute(sql`UPDATE recruiting_resumes SET contact_id=${contactId}
      WHERE id=${row.id} AND owner_key=${owner} AND contact_id IS NULL RETURNING id`);
    if (!saved.rows.length) { res.status(409).json({ error: "resume_already_linked" }); return; }
    res.json({ resumeKey: String(req.params.key), contactId });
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
    const jobId = req.body.jobId === undefined ? null : positive(String(req.body.jobId));
    if (req.body.jobId !== undefined && !jobId) { res.status(400).json({ error: "bad_job_id" }); return; }
    // Visibility is checked independently of top-30 ranking; a saved tracker
    // remains readable when a posting closes, but no hidden posting is admitted.
    let job: any, jobKey: string;
    if (jobId !== null) {
      const result = await db.execute(sql`SELECT id,title,company_name FROM recruiting_jobs WHERE id = ${jobId}
        AND status IN ('open','published') AND (posted_by = ${owner} OR moderation_status = 'approved')`);
      job = result.rows[0];
      if (!job) { res.status(404).json({ error: "job_not_found" }); return; }
      jobKey = `internal:${jobId}`;
    } else {
      const title = typeof req.body.jobTitle === "string" ? req.body.jobTitle.trim() : "";
      const company = typeof req.body.companyName === "string" ? req.body.companyName.trim() : "";
      if (!title || !company) { res.status(400).json({ error: "job_title_and_company_required" }); return; }
      job = { title, company_name: company };
      const reference = (req.body.jobReference ?? "").trim();
      jobKey = `external:${createHash("sha256").update(JSON.stringify([
        company.toLowerCase(), title.toLowerCase(), reference,
      ])).digest("hex")}`;
    }
    // Explicit unknown historical dates must remain unknown. A later stage
    // must not invent a prior application timestamp.
    const appliedAt = input.appliedAt === undefined
      ? (input.status === "applied" ? new Date().toISOString() : null) : input.appliedAt;
    const saved = await db.execute(sql`INSERT INTO recruiting_candidate_applications
      (owner_key,candidate_key,job_id,job_key,job_title,company_name,resume_key,resume_filename,status,notes,applied_at)
      VALUES (${owner},${row.candidateKey},${jobId},${jobKey},${job.title},${job.company_name},${String(req.params.key)},
        ${row.filename},${input.status},${input.notes ?? ""},${appliedAt}::timestamptz)
      ON CONFLICT DO NOTHING RETURNING *`);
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
      applied_at = CASE WHEN ${input.appliedAt !== undefined} THEN ${input.appliedAt ?? null}::timestamptz ELSE applied_at END,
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