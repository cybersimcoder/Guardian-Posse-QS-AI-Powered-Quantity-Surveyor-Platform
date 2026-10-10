import { beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", () => ({ pool: { query: vi.fn() } }));
import {
  candidateClosed, getCandidatePipeline, getScoutCandidateTracking, getScoutVaultCandidates,
  getStoredCandidateResumeFit, normalizeMatchingResume,
} from "./scoutVaultIntelligence.js";

const owner = "operator@scout-test.invalid";
const scout = { id: 11, name: "Protection team", role_title: "Engineer", tags_json: ["radiation"], brief: "Find radiation engineers", requirements: null };
const document = (id: number, contactId: number | null, skills: string[] = ["radiation"]) => ({
  id, scout_id: 12, contact_id: contactId, filename: `resume-${id}.txt`,
  parsed: { name: "Candidate", skills }, extracted_text: null, source_scout_name: "Other owned Scout", full_name: "Candidate",
});
const fact = (stage: string, id = 1) => ({ id, contact_id: 7, stage, job_title: `Job ${id}`, last_activity_at: "2026-10-08T12:00:00Z" });
const query = vi.fn();
const queryable = { query };
beforeEach(() => query.mockReset());

describe("Live candidate vault intelligence", () => {
  it("normalizes damaged or incomplete parsed documents safely", () => {
    expect(normalizeMatchingResume(null)).toMatchObject({ skills: [], experience: [], education: [], certifications: [] });
    expect(normalizeMatchingResume({ skills: [1, "radiation"], experience: [null], totalYears: NaN })).toMatchObject({ skills: ["radiation"], totalYears: null });
  });
  it("denies another operator's Scout without reading candidate data", async () => {
    query.mockResolvedValueOnce({ rows: [] });
    expect(await getScoutVaultCandidates(owner, 99, false, queryable)).toBeNull();
    expect(query).toHaveBeenCalledTimes(1);
    expect(query.mock.calls[0][1]).toEqual([99, owner]);
    expect(query.mock.calls[0][0]).toContain("created_by=$2");
  });
  it("searches all owned candidate uploads, not just the selected Scout, and deduplicates linked versions", async () => {
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: [
      document(3, 7, []), document(2, 7), document(1, null),
    ] }).mockResolvedValueOnce({ rows: [fact("interview")] });
    const result = await getScoutVaultCandidates(owner, 11, false, queryable);
    expect(result).toMatchObject({ scanned: 3, eligible: 2, returned: 2, truncated: false });
    expect(result?.matches.find((match) => match.contactId === 7)).toMatchObject({ resumeId: 2, fit: { score: 100 }, pipeline: [{ stage: "interview", jobTitle: "Job 1" }] });
    expect(result?.matches.find((match) => match.contactId == null)?.pipeline).toEqual([]);
    const sourceSql = query.mock.calls[1][0];
    expect(sourceSql).toContain("s.created_by=$1");
    expect(sourceSql).toContain("c.owner_email=$1");
    expect(sourceSql).toContain("r.owner_key=$1");
    expect(sourceSql).toContain("r.is_self_apply=FALSE");
    expect(sourceSql).not.toContain("r.scout_id=$");
  });
  it("excludes closed-only candidates by default but never hides an active different job", async () => {
    const facts = [{ id: 1, stage: "hired", jobTitle: "Previous job", lastActivityAt: "2026-10-08T12:00:00Z" }];
    expect(candidateClosed(facts)).toBe(true);
    expect(candidateClosed([...facts, { ...facts[0], id: 2, stage: "interview" }])).toBe(false);
    expect(candidateClosed([])).toBe(false);
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: [document(1, 7)] }).mockResolvedValueOnce({ rows: [fact("hired")] });
    expect(await getScoutVaultCandidates(owner, 11, false, queryable)).toMatchObject({ excludedClosed: 1, returned: 0 });
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: [document(1, 7)] }).mockResolvedValueOnce({ rows: [fact("hired")] });
    expect(await getScoutVaultCandidates(owner, 11, true, queryable)).toMatchObject({ excludedClosed: 0, returned: 1 });
  });
  it("uses retained raw text and refreshed data without changing source documents", async () => {
    const row = { ...document(1, 7, []), extracted_text: "Radiation protection instrumentation technician" };
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: [row] }).mockResolvedValueOnce({ rows: [] });
    expect((await getScoutVaultCandidates(owner, 11, false, queryable))?.matches[0].fit?.matched).toEqual(["radiation"]);
    expect(row.parsed).toEqual({ name: "Candidate", skills: [] });
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: [document(1, 7, ["sales"])] }).mockResolvedValueOnce({ rows: [] });
    expect((await getScoutVaultCandidates(owner, 11, false, queryable))?.matches[0].fit?.score).toBe(0);
  });
  it("labels unavailable fit honestly, without hiding the stored resume", async () => {
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: [document(1, null, [])] });
    expect((await getScoutVaultCandidates(owner, 11, false, queryable))?.matches[0].fit).toBeNull();
  });
  it("bounds scans and output with an explicit truncation signal", async () => {
    query.mockResolvedValueOnce({ rows: [scout] }).mockResolvedValueOnce({ rows: Array.from({ length: 1001 }, (_, i) => document(i + 1, null)) });
    expect(await getScoutVaultCandidates(owner, 11, false, queryable)).toMatchObject({ scanned: 1000, eligible: 1000, returned: 100, truncated: true });
    expect(query.mock.calls[1][1]).toEqual([owner, 1001]);
  });
  it("binds pipeline context to both contact and pipeline ownership", async () => {
    query.mockResolvedValueOnce({ rows: [fact("hired")] });
    expect((await getCandidatePipeline(owner, [7, 7], queryable)).get(7)?.[0]).toMatchObject({ stage: "hired" });
    expect(query.mock.calls[0][0]).toContain("c.owner_email=$1");
    expect(query.mock.calls[0][0]).toContain("p.owner_email=$1");
    expect(query.mock.calls[0][1]).toEqual([owner, [7]]);
  });
  it("retrieves only explicitly linked owned candidate resumes for repeat scraped discoveries", async () => {
    query.mockResolvedValueOnce({ rows: [document(2, 7, []), document(1, 7)] });
    expect(await getStoredCandidateResumeFit(owner, 7, ["radiation"], queryable)).toMatchObject({ score: 100, resumeId: 1 });
    expect(query.mock.calls[0][0]).toContain("r.contact_id=$2");
    expect(query.mock.calls[0][0]).toContain("r.is_self_apply=FALSE");
    expect(query.mock.calls[0][0]).not.toContain("recruiting_user_resumes");
  });
  it("returns empty and archived Scouts with zero counts and explicit live stages", async () => {
    query.mockResolvedValueOnce({ rows: [{ scout_id: 11, candidate_count: 0, resume_count: 0, untracked: 0, stages: {} }] });
    expect(await getScoutCandidateTracking(owner, queryable)).toMatchObject({
      tracking: [{ scoutId: 11, candidateCount: 0, resumeCount: 0, untracked: 0, stages: {} }],
    });
    expect(query.mock.calls[0][0]).toContain("ar.sequence_id=m.sequence_id");
    expect(query.mock.calls[0][0]).toContain("count(DISTINCT l.contact_id)");
    expect(query.mock.calls[0][0]).not.toContain("s.status='active'");
  });
});
