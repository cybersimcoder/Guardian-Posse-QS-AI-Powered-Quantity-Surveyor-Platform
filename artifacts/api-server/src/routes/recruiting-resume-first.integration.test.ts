import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { randomUUID, createHash } from "node:crypto";
import PDFDocument from "pdfkit";
import { Document, Packer, Paragraph } from "docx";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { ObjectStorageService } from "../lib/objectStorage.js";
import recruitingRouter from "./recruiting.js";
import { retainApplicationResume } from "../services/applicationResumeSnapshot.js";
import * as resumeReadiness from "../services/resumeStorageReadiness.js";

vi.mock("../lib/webSearch.js", async () => ({
  ...await vi.importActual("../lib/webSearch.js"),
  webSearchCapabilities: () => ({ geminiGrounded: false }),
}));

// Real HTTP routes, PostgreSQL and PDF/DOCX extraction. Only external LLM
// calls and the object-store adapter are isolated; never use live resumes.
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("resume-first intake and historical alignment", () => {
  const session = randomUUID(), foreignSession = randomUUID();
  const owner = `guest:${session}`, foreign = `guest:${foreignSession}`;
  const stored = new Map<string, Buffer>();
  let server: http.Server, base: string;
  let firstId: number, contactId: number, pipelineId: number;
  const text = (email = "resume-fixture@example.test") =>
    `Synthetic Candidate\n${email}\nNuclear safety engineer with ten years of project controls experience.\n` +
    "Experience includes engineering, scheduling, safety reviews and technical documentation.\n";
  async function call(path: string, method = "GET", body?: unknown, actor = session) {
    const r = await fetch(`${base}/recruiting${path}`, {
      method, headers: { "Content-Type": "application/json", "X-Recruiting-Session": actor },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: r.status, body: await r.json() };
  }
  const upload = (filename: string, bytes: Buffer, candidate?: number, actor = session) =>
    call("/resumes", "POST", { filename, content: bytes.toString("base64"), contactId: candidate }, actor);
  beforeEach(() => {
    vi.spyOn(ObjectStorageService.prototype, "storeCandidateResumeObject")
      .mockImplementation(async (path, bytes) => { stored.set(path, Buffer.from(bytes)); });
    vi.spyOn(ObjectStorageService.prototype, "readCandidateResumeObject")
      .mockImplementation(async path => { const bytes = stored.get(path); if (!bytes) throw new Error("fixture_missing"); return bytes; });
  });
  beforeAll(async () => {
    const app = express(); app.use(express.json({ limit: "50mb" })); app.use(recruitingRouter);
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    await db.execute(sql`DELETE FROM recruiting_resume_history_links WHERE owner_key IN (${owner},${foreign})`);
    await db.execute(sql`DELETE FROM recruiting_candidate_applications WHERE owner_key IN (${owner},${foreign})`);
    await db.execute(sql`DELETE FROM recruiting_pipeline WHERE owner_email IN (${owner},${foreign})`);
    await db.execute(sql`DELETE FROM recruiting_resumes WHERE owner_key IN (${owner},${foreign})`);
    await db.execute(sql`DELETE FROM recruiting_contacts WHERE owner_email IN (${owner},${foreign})`);
    await db.execute(sql`DELETE FROM recruiting_job_applications WHERE owner_key IN (${owner},${foreign})`);
    await db.execute(sql`DELETE FROM recruiting_jobs WHERE posted_by IN (${owner},${foreign})`);
    vi.restoreAllMocks();
  });
  it("uploads without a scout, retains exact original bytes and does not score or draft outreach", async () => {
    const before = await db.execute(sql`SELECT COUNT(*)::integer AS n FROM recruiter_sequences WHERE created_by=${owner}`);
    const result = await upload("first.txt", Buffer.from(text()));
    expect(result.status).toBe(200);
    firstId = result.body.resume.id; contactId = result.body.contactId;
    expect(result.body.resume).toMatchObject({ scoutId: null, contactId, fitScore: null, outboundDraft: null });
    const row = (await db.execute(sql`SELECT * FROM recruiting_resumes WHERE id=${firstId}`)).rows[0] as any;
    expect(row.object_sha256).toBe(createHash("sha256").update(text()).digest("hex"));
    expect(stored.get(row.object_path)?.toString()).toBe(text());
    expect((await db.execute(sql`SELECT COUNT(*)::integer AS n FROM recruiter_sequences WHERE created_by=${owner}`)).rows[0].n).toBe(before.rows[0].n);
  });
  it("requires candidate confirmation for an existing email, then retains separate versions", async () => {
    const revised = Buffer.from(text() + "\nUpdated resume version with additional safety review experience.");
    expect((await upload("second.txt", revised)).body.error).toBe("candidate_confirmation_required");
    expect((await upload("second.txt", revised, contactId)).status).toBe(200);
    const overview = await call("/career");
    expect(overview.body.candidates).toHaveLength(1);
    expect(overview.body.candidates[0].resumes).toHaveLength(2);
    expect((await upload("wrong.txt", Buffer.from(text("different@example.test")), contactId)).status).toBe(409);
    expect((await upload("foreign.txt", Buffer.from(text()), contactId, foreignSession)).status).toBe(404);
  });
  it("parses real PDF and DOCX fixtures while a bad file does not affect saved versions", async () => {
    const pdf = await new Promise<Buffer>(resolve => {
      const doc = new PDFDocument(); const chunks: Buffer[] = [];
      doc.on("data", c => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks)));
      doc.font("Helvetica").fontSize(12).text(text()); doc.end();
    });
    const word = await Packer.toBuffer(new Document({
      sections: [{ children: text().split("\n").map(t => new Paragraph(t)) }],
    }));
    expect(await upload("fixture.pdf", pdf, contactId)).toMatchObject({ status: 200 });
    expect((await upload("fixture.docx", word, contactId)).status).toBe(200);
    expect((await upload("bad.pdf", Buffer.from("not a PDF"), contactId)).status).toBe(422);
    const overview = await call("/career");
    expect(overview.body.candidates[0].resumes).toHaveLength(4);
    const download = await fetch(`${base}/recruiting/career/resumes/scout:${firstId}/original`,
      { headers: { "X-Recruiting-Session": session } });
    expect(download.status).toBe(200);
    expect(await download.text()).toBe(text());
    expect((await call(`/career/resumes/scout:${firstId}`, "GET", undefined, foreignSession)).status).toBe(404);
  });
  it("rejects broken history storage before parsing or retaining any file", async () => {
    const guard = vi.spyOn(resumeReadiness, "resumeStorageReady").mockResolvedValueOnce(false);
    const priorObjects = stored.size;
    try {
      // Invalid PDF would fail extraction if processing were attempted.
      const r = await upload("blocked.pdf", Buffer.from("Not a PDF; readiness must stop before extraction."));
      expect(r.status).toBe(503);
      expect(r.body.error).toBe("candidate_history_unavailable");
      expect(r.body.detail).toContain("No file was parsed or saved");
      expect(stored.size).toBe(priorObjects);
    } finally { guard.mockRestore(); }
  });
  it("records previously applied external jobs against exact versions without double-counting candidates", async () => {
    const body = { jobTitle: "Safety Engineer", companyName: "Historical Company", jobReference: "requisition-1",
      status: "applied", appliedAt: "2020-04-06T12:00:00Z", notes: "Operator supplied historical application" };
    const created = await call(`/career/resumes/scout:${firstId}/applications`, "POST", body);
    expect(created.status).toBe(201);
    expect(created.body.application).toMatchObject({ jobId: null, resumeKey: `scout:${firstId}`, status: "applied" });
    expect(created.body.application.appliedAt).toBe("2020-04-06T12:00:00.000Z");
    const overview = await call("/career");
    const secondKey = overview.body.candidates[0].resumes.find((r: any) => r.id !== firstId).key;
    expect((await call(`/career/resumes/${secondKey}/applications`, "POST", body)).status).toBe(409);
    const id = created.body.application.id;
    expect((await call(`/career/applications/${id}`, "PATCH", { status: "interview" }, foreignSession)).status).toBe(404);
    expect((await call(`/career/applications/${id}`, "PATCH", { status: "interview" })).status).toBe(200);
    const detail = await call(`/career/resumes/${secondKey}`);
    expect(detail.body.applications[0].resumeKey).toBe(`scout:${firstId}`);
    expect(detail.body.kpis.applied).toBe(1);
    expect((await call(`/career/applications/${id}`, "DELETE")).status).toBe(200);
  });
  it("preserves an explicitly unknown application date through later pipeline stages", async () => {
    const created = await call(`/career/resumes/scout:${firstId}/applications`, "POST",
      { jobTitle: "Unknown-date role", companyName: "Historical Company", status: "applied", appliedAt: null });
    expect(created.status).toBe(201);
    expect(created.body.application.appliedAt).toBeNull();
    const edited = await call(`/career/applications/${created.body.application.id}`, "PATCH", { status: "interview" });
    expect(edited.status).toBe(200);
    expect(edited.body.application.appliedAt).toBeNull();
    expect((await call(`/career/applications/${created.body.application.id}`, "DELETE")).status).toBe(200);
  });
  it("preserves legacy pipeline facts and only links them after explicit candidate-bound confirmation", async () => {
    pipelineId = Number((await db.execute(sql`INSERT INTO recruiting_pipeline(contact_id,owner_email,stage,last_activity_at,created_at)
      VALUES (${contactId},${owner},'qualified','2019-03-01','2019-02-01') RETURNING id`)).rows[0].id);
    const before = (await db.execute(sql`SELECT * FROM recruiting_pipeline WHERE id=${pipelineId}`)).rows[0];
    let baseline = await call("/career/baseline");
    expect(baseline.body.legacyHistory[0]).toMatchObject({ id: pipelineId, status: "qualified", resumeKey: null });
    expect(baseline.body.note).toContain("not proof");
    expect((await call(`/career/baseline/pipeline/${pipelineId}/resume`, "POST", { resumeKey: `scout:${firstId}` }, foreignSession)).status).toBe(404);
    expect((await call(`/career/baseline/pipeline/${pipelineId}/resume`, "POST", { resumeKey: `scout:${firstId}` })).status).toBe(200);
    expect((await call(`/career/baseline/pipeline/${pipelineId}/resume`, "POST", { resumeKey: `scout:${firstId}` })).status).toBe(409);
    baseline = await call("/career/baseline");
    expect(baseline.body.legacyHistory[0].resumeKey).toBe(`scout:${firstId}`);
    expect((await db.execute(sql`SELECT * FROM recruiting_pipeline WHERE id=${pipelineId}`)).rows[0]).toEqual(before);
    expect((await call("/career")).body.candidates[0].kpis.applied).toBe(0);
  });
  it("flags unassigned legacy documents and contacts; explicit links preserve document dates", async () => {
    const legacy = (await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,scout_id,filename,parsed,created_at)
      VALUES (${owner},NULL,'legacy.txt',${JSON.stringify({ email: "resume-fixture@example.test" })}::jsonb,'2018-01-01') RETURNING id,created_at`)).rows[0];
    const key = `scout:${legacy.id}`;
    expect((await call("/career/baseline")).body.unlinkedResumes.some((r: any) => r.resumeKey === key)).toBe(true);
    expect((await call(`/career/resumes/${key}/candidate`, "POST", { contactId }, foreignSession)).status).toBe(404);
    expect((await call(`/career/resumes/${key}/candidate`, "POST", { contactId })).status).toBe(200);
    expect((await db.execute(sql`SELECT created_at FROM recruiting_resumes WHERE id=${legacy.id}`)).rows[0].created_at).toBe(legacy.created_at);
    expect((await call(`/career/resumes/${key}/candidate`, "POST", { contactId })).status).toBe(404);
    const orphan = await db.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name) VALUES (${owner},'Historical contact without document') RETURNING id`);
    expect((await call("/career/baseline")).body.contactsWithoutResume.some((c: any) => c.contactId === orphan.rows[0].id)).toBe(true);
  });
  it("serializes concurrent first uploads so one email does not create two candidates", async () => {
    const results = await Promise.all([upload("concurrent-1.txt", Buffer.from(text("parallel@example.test"))),
      upload("concurrent-2.txt", Buffer.from(text("parallel@example.test")))]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    expect((await db.execute(sql`SELECT COUNT(*)::integer AS n FROM recruiting_contacts
      WHERE owner_email=${owner} AND email='parallel@example.test'`)).rows[0].n).toBe(1);
  });
  it("intakes a received applicant only for the posting owner and keeps the exact submitted version and date", async () => {
    const jobId = Number((await db.execute(sql`INSERT INTO recruiting_jobs(title,status,posted_by)
      VALUES ('Historical received job','closed',${owner}) RETURNING id`)).rows[0].id);
    const snapshot = retainApplicationResume({ candidateEmail: "resume-fixture@example.test", candidateName: "Synthetic Candidate" },
      { filename: "original-submission.txt", parsed: { fullName: "Synthetic Candidate", email: "resume-fixture@example.test", skills: [] },
        extractedText: text() }, { type: "primary", id: "me" });
    const received = (await db.execute(sql`INSERT INTO recruiting_job_applications
      (owner_key,source,external_id,job_title,apply_url,resume_filename,resume_snapshot,candidate_email,candidate_name,status,created_at)
      VALUES (${foreign},'own',${String(jobId)},'Historical received job','https://example.test/job',
        'original-submission.txt',${JSON.stringify(snapshot)}::jsonb,'resume-fixture@example.test','Synthetic Candidate','emailed','2021-07-08')
      RETURNING *`)).rows[0];
    expect((await call("/career/baseline")).body.receivedApplications.find((a: any) => a.id === received.id).canImport).toBe(true);
    const path = `/career/received-applications/${received.id}/intake`;
    expect((await call(path, "POST", {}, foreignSession)).status).toBe(404);
    expect((await call(path, "POST", {})).body.error).toBe("candidate_confirmation_required");
    const intake = await call(path, "POST", { contactId });
    expect(intake.status).toBe(200);
    expect((await call(path, "POST", { contactId })).body).toEqual(intake.body);
    const detail = await call(`/career/resumes/${intake.body.resumeKey}`);
    expect(detail.body.resume.originalAvailable).toBe(false);
    expect(detail.body.applications.find((a: any) => a.id === intake.body.applicationId)).toMatchObject({
      source: "portal_submission", resumeKey: intake.body.resumeKey, resumeFilename: "original-submission.txt",
      appliedAt: "2021-07-08T00:00:00.000Z",
    });
    expect((await db.execute(sql`SELECT * FROM recruiting_job_applications WHERE id=${received.id}`)).rows[0]).toEqual(received);
  });
  it("keeps received applications with missing or corrupt resume evidence flagged rather than substituting a primary", async () => {
    const jobId = Number((await db.execute(sql`INSERT INTO recruiting_jobs(title,status,posted_by)
      VALUES ('Legacy no-document job','closed',${owner}) RETURNING id`)).rows[0].id);
    const id = Number((await db.execute(sql`INSERT INTO recruiting_job_applications
      (owner_key,source,external_id,job_title,apply_url,resume_filename,status)
      VALUES (${foreign},'own',${String(jobId)},'Legacy no-document job','https://example.test/job','missing.pdf','queued')
      RETURNING id`)).rows[0].id);
    expect((await call("/career/baseline")).body.receivedApplications.find((a: any) => a.id === id).canImport).toBe(false);
    expect((await call(`/career/received-applications/${id}/intake`, "POST", {})).body.error).toBe("submitted_resume_evidence_unavailable");
    await db.execute(sql`UPDATE recruiting_job_applications SET resume_snapshot='{"sha256":"invalid"}'::jsonb WHERE id=${id}`);
    expect((await call(`/career/received-applications/${id}/intake`, "POST", {})).status).toBe(409);
  });
  it("rejects identical renamed bytes before extraction, without changing the candidate", async () => {
    const before = stored.size;
    const duplicate = await upload("renamed.pdf", Buffer.from(text()), contactId);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe("duplicate_resume");
    expect(stored.size).toBe(before);
  });
  it("serializes simultaneous duplicate uploads and keeps owners isolated", async () => {
    const bytes = Buffer.from(text("concurrent-fixture@example.test"));
    const results = await Promise.all([upload("parallel-a.txt", bytes), upload("parallel-b.txt", bytes)]);
    expect(results.map(r => r.status).sort()).toEqual([200, 409]);
    expect((await upload("foreign.txt", bytes, undefined, foreignSession)).status).toBe(200);
  });
  it("personal uploads refuse duplicates before storing another original or version", async () => {
    const body = { filename: "personal.txt", content: Buffer.from(text("personal-fixture@example.test")).toString("base64") };
    expect((await call("/me/resume", "POST", body)).status).toBe(200);
    const count = stored.size;
    const duplicate = await call("/me/resume", "POST", { ...body, filename: "renamed.txt" });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error).toBe("duplicate_resume");
    expect(stored.size).toBe(count);
  });
});
