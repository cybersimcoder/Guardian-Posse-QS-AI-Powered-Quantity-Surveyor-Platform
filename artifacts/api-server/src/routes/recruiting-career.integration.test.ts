import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import { randomUUID, createHash } from "node:crypto";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createCareerRouter } from "./recruiting-career.js";
import { ensureCareerTables, savePersonalResume, careerKpis, validateApplicationInput, clearPersonalPrimary } from "../services/recruitingCareer.js";
import { ObjectStorageService } from "../lib/objectStorage.js";

describe("career KPI and input contracts", () => {
  it("does not count a shortlist as an application or portal intent as employer submission", () => {
    expect(careerKpis([{ status: "shortlisted" }, { status: "applied" }, { status: "interview" }, { status: "offer" }], 7))
      .toEqual({ trackedJobs: 4, applied: 3, interviews: 2, offers: 1, portalSubmissions: 7 });
  });
  it("rejects invalid states, future dates and oversized notes", () => {
    for (const body of [{ status: "sent" }, { status: "applied", notes: "x".repeat(4001) },
      { status: "applied", appliedAt: "2099-01-01T00:00:00Z" }])
      expect(() => validateApplicationInput(body)).toThrow();
    expect(validateApplicationInput({ status: "shortlisted" }).notes).toBeUndefined();
  });
});

// Only a disposable cluster may execute writes. Never touch customer records.
describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("career storage and HTTP integration", () => {
  const owner = `career-${randomUUID()}@example.test`, other = `career-${randomUUID()}@example.test`;
  let server: http.Server, base: string, scoutId: number, contactId: number, jobId: number;
  let resumes: number[], primaryIds: number[];
  const originalBytes = Buffer.from("Synthetic private original resume bytes");
  const parsed = { fullName: "Synthetic Candidate", email: "synthetic-candidate@example.test", skills: ["nuclear"] };
  async function request(path: string, method = "GET", body?: any, actor: string | null = owner) {
    const res = await fetch(`${base}/recruiting/career${path}`, {
      method, headers: { "Content-Type": "application/json", ...(actor ? { "X-Test-Actor": actor } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
  }
  beforeAll(async () => {
    await ensureCareerTables();
    scoutId = Number((await db.execute(sql`INSERT INTO recruiter_sequences(name,role_title,brief,created_by)
      VALUES ('Career synthetic scout','Nuclear engineer','Synthetic test',${owner}) RETURNING id`)).rows[0].id);
    contactId = Number((await db.execute(sql`INSERT INTO recruiting_contacts(owner_email,full_name,email)
      VALUES (${owner},'Synthetic Candidate','synthetic-candidate@example.test') RETURNING id`)).rows[0].id);
    jobId = Number((await db.execute(sql`INSERT INTO recruiting_jobs(title,status,posted_by,company_name)
      VALUES ('Nuclear engineer','open',${owner},'Synthetic company') RETURNING id`)).rows[0].id);
    resumes = [];
    for (const [filename, skills] of [["first.txt", ["nuclear"]], ["second.txt", ["nuclear", "safety"]]] as const) {
      const r = await db.execute(sql`INSERT INTO recruiting_resumes(owner_key,scout_id,contact_id,filename,parsed,extracted_text)
        VALUES (${owner},${scoutId},${contactId},${filename},${JSON.stringify({ ...parsed, skills })}::jsonb,'Synthetic text') RETURNING id`);
      resumes.push(Number(r.rows[0].id));
    }
    primaryIds = [];
    for (const filename of ["personal-first.txt", "personal-second.txt"]) {
      primaryIds.push(await savePersonalResume(owner, {
        filename, mimeType: "text/plain", sizeBytes: 100, extractedText: "Synthetic personal text", parsed,
      }, { objectPath: `/objects/candidate-resumes/${randomUUID()}`,
        objectSha256: createHash("sha256").update(filename === "personal-first.txt" ? originalBytes : Buffer.concat([originalBytes, Buffer.from(" revised")])).digest("hex") }));
    }
    const app = express(); app.use(express.json());
    app.use((req, _res, next) => { (req as any).testActor = req.header("X-Test-Actor"); next(); });
    app.use(createCareerRouter({
      ownerOf: req => (req as any).testActor ?? "",
      loadScoutForOwner: async (id, actor) => actor === owner && id === scoutId ? { id } : null,
      scoreScout: (_scout, resume: any) => resume.skills.length * 20,
      scoreJobs: async (_actor, resume: any) => ({
        scannedJobs: 1, truncated: false, matches: [{ jobId, title: "Nuclear engineer",
          score: resume.parsed.skills.length * 20, matched: resume.parsed.skills, missing: [],
          companyName: "Synthetic company", location: null, applyUrl: null, visibility: "owned", status: "open" }],
      }),
    }));
    server = http.createServer(app);
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    base = `http://127.0.0.1:${(server.address() as any).port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server.close(e => e ? reject(e) : resolve()));
    await db.execute(sql`DELETE FROM recruiting_candidate_applications WHERE owner_key IN (${owner},${other})`);
    await db.execute(sql`DELETE FROM recruiting_personal_resume_versions WHERE owner_key IN (${owner},${other})`);
    await db.execute(sql`DELETE FROM recruiting_user_resumes WHERE owner_key IN (${owner},${other})`);
    await db.execute(sql`DELETE FROM recruiting_resumes WHERE owner_key = ${owner}`);
    await db.execute(sql`DELETE FROM recruiting_contacts WHERE owner_email = ${owner}`);
    await db.execute(sql`DELETE FROM recruiting_jobs WHERE posted_by = ${owner}`);
    await db.execute(sql`DELETE FROM recruiter_sequences WHERE created_by = ${owner}`);
  });
  it("retains both recruiter resumes and scores each separately while personal versions stay separate", async () => {
    const result = await request(`?scoutId=${scoutId}`);
    expect(result.status).toBe(200);
    expect(result.body.candidates).toHaveLength(1);
    expect(result.body.candidates[0].resumes).toHaveLength(2);
    expect(result.body.candidates[0].resumes.map((r: any) => r.fitScore).sort()).toEqual([20, 40]);
    expect(result.body.personalResumes).toHaveLength(2);
    expect(result.body.personalResumes.filter((r: any) => r.primary)).toHaveLength(1);
    expect(result.body.personalResumes[0].filename).toBe("personal-second.txt");
    const detail = await request(`/resumes/scout:${resumes[0]}`);
    expect(detail.body.matches[0].score).toBe(20);
    expect(detail.body.versions).toHaveLength(2);
  });
  it("links tracking to an exact resume and deduplicates candidate jobs across versions", async () => {
    const create = await request(`/resumes/scout:${resumes[0]}/applications`, "POST",
      { jobId, status: "applied", notes: "Operator recorded", appliedAt: "2026-01-01T12:00:00Z" });
    expect(create.status).toBe(201);
    expect(create.body.application.resumeKey).toBe(`scout:${resumes[0]}`);
    const duplicate = await request(`/resumes/scout:${resumes[1]}/applications`, "POST", { jobId, status: "applied" });
    expect(duplicate.status).toBe(409);
    const id = create.body.application.id;
    expect((await request(`/applications/${id}`, "PATCH", { status: "interview" }, other)).status).toBe(404);
    const edited = await request(`/applications/${id}`, "PATCH", { status: "interview" });
    expect(edited.body.application.notes).toBe("Operator recorded");
    expect(edited.body.application.appliedAt).toBe("2026-01-01T12:00:00.000Z");
    const detail = await request(`/resumes/scout:${resumes[1]}`);
    expect(detail.body.kpis).toEqual({ trackedJobs: 1, applied: 1, interviews: 1, offers: 0, portalSubmissions: 0 });
    expect(detail.body.matches[0].application.resumeFilename).toBe("first.txt");
    expect((await request(`/applications/${id}`, "DELETE", undefined, other)).status).toBe(404);
    expect((await request(`/applications/${id}`, "DELETE")).status).toBe(200);
    expect((await request(`/resumes/scout:${resumes[0]}`)).body.kpis.applied).toBe(0);
  });
  it("changes the selected primary without removing either saved version", async () => {
    expect((await request(`/resumes/personal:${primaryIds[0]}/primary`, "POST", {})).status).toBe(200);
    const result = await request("");
    expect(result.body.personalResumes).toHaveLength(2);
    expect(result.body.personalResumes.find((r: any) => r.primary).filename).toBe("personal-first.txt");
    const primary = await db.execute(sql`SELECT filename FROM recruiting_user_resumes WHERE owner_key = ${owner}`);
    expect(primary.rows[0].filename).toBe("personal-first.txt");
  });
  it("rejects anonymous, cross-owner and hidden scout reads", async () => {
    expect((await request("", "GET", undefined, null)).status).toBe(401);
    expect((await request(`/resumes/scout:${resumes[0]}`, "GET", undefined, other)).status).toBe(404);
    expect((await request(`/resumes/personal:${primaryIds[0]}`, "GET", undefined, other)).status).toBe(404);
    expect((await request(`?scoutId=${scoutId}`, "GET", undefined, other)).status).toBe(404);
    expect((await request(`/resumes/scout:${resumes[0]}/original`)).status).toBe(404);
  });
  it("verifies original bytes and ownership before returning a private attachment", async () => {
    const spy = vi.spyOn(ObjectStorageService.prototype, "readCandidateResumeObject").mockResolvedValue(originalBytes);
    try {
      const path = `/recruiting/career/resumes/personal:${primaryIds[0]}/original`;
      const foreign = await fetch(`${base}${path}`, { headers: { "X-Test-Actor": other } });
      expect(foreign.status).toBe(404); expect(spy).not.toHaveBeenCalled();
      const own = await fetch(`${base}${path}`, { headers: { "X-Test-Actor": owner } });
      expect(own.status).toBe(200); expect(own.headers.get("cache-control")).toBe("private, no-store");
      expect(own.headers.get("content-disposition")).toContain("personal-first.txt");
      expect(Buffer.from(await own.arrayBuffer())).toEqual(originalBytes);
      spy.mockResolvedValue(Buffer.from("Changed"));
      expect((await fetch(`${base}${path}`, { headers: { "X-Test-Actor": owner } })).status).toBe(409);
    } finally { spy.mockRestore(); }
  });
  it("clears the primary selection without falsely marking a saved version active", async () => {
    await clearPersonalPrimary(owner);
    const overview = await request("");
    expect(overview.body.personalResumes).toHaveLength(2);
    expect(overview.body.personalResumes.filter((r: any) => r.primary)).toHaveLength(0);
    expect((await db.execute(sql`SELECT COUNT(*)::integer AS count FROM recruiting_user_resumes WHERE owner_key=${owner}`)).rows[0].count).toBe(0);
  });
});