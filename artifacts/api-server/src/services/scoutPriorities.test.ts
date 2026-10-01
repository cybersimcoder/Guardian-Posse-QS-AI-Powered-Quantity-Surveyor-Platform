import { beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@workspace/db";
import { retainApplicationResume } from "./applicationResumeSnapshot.js";
import {
  applicationSnapshotIsValid, getScoutPriorityBoard, hasUsableResumeContent,
} from "./scoutPriorities.js";

vi.mock("@workspace/db", () => ({ pool: { query: vi.fn(), connect: vi.fn() } }));

const owner = "owner-a@example.com";
const scout = (id: number) => ({
  id, name: `Scout ${id}`, role_title: "Decommissioning Engineer", brief: "role",
  requirements: "decommissioning", tags_json: ["decommissioning"], status: "active", created_by: owner,
});
const contact = (id: number, name = "Candidate") => ({
  owned_contact_id: id, full_name: name, title: "Engineer", company_name: "Acme",
  location: "Remote", linkedin_url: "https://www.linkedin.com/in/candidate", enrichment_raw: {},
});
const discovery = (scoutId: number, contactId: number, score: number | null, status = "draft") => ({
  source_id: scoutId * 100 + contactId, scout_id: scoutId, contact_id: contactId,
  candidate_score: score, status, created_at: "2026-09-01T12:00:00.000Z", ...contact(contactId),
});
const upload = (scoutId: number, contactId: number) => ({
  source_id: scoutId * 1000 + contactId, scout_id: scoutId, contact_id: contactId,
  parsed: { skills: ["decommissioning"], summary: null, experience: [], education: [], certifications: [], totalYears: null },
  extracted_text: "Resume evidence describes decommissioning engineering.",
  fit_score: 100, fit_breakdown: { matched: ["decommissioning"], missing: [] },
  created_at: "2026-09-02T12:00:00.000Z", ...contact(contactId),
});

type Fixtures = {
  scouts?: any[]; discoveries?: any[]; uploads?: any[]; applications?: any[];
  selfApplications?: any[]; primaryResume?: any[]; contacts?: any[]; pipeline?: any[];
};

function installDb(fixtures: Fixtures) {
  const queries: Array<{ text: string; values: any[] }> = [];
  (pool.query as any).mockImplementation(async (text: string, values: any[] = []) => {
    if (text === undefined) return { rows: [], rowCount: 0 };
    const query = String((text as any)?.text ?? text);
    queries.push({ text: query, values });
    if (/^(CREATE|ALTER|DROP|DO\b|UPDATE recruiting_scout_priorities SET custody_hash|UPDATE recruiting_candidate_plans SET\s+generation=)/i.test(query)) return { rows: [], rowCount: 0 };
    if (/^(BEGIN|COMMIT|ROLLBACK)/i.test(query) || query.includes("pg_advisory_xact_lock_shared")) return { rows: [], rowCount: 0 };
    if (query.includes("FROM recruiter_sequences WHERE created_by")) return { rows: fixtures.scouts ?? [], rowCount: fixtures.scouts?.length ?? 0 };
    if (query.includes("FROM recruiter_messages m")) return { rows: fixtures.discoveries ?? [], rowCount: fixtures.discoveries?.length ?? 0 };
    if (query.includes("FROM recruiting_resumes") && query.includes("is_self_apply=TRUE")) return { rows: fixtures.selfApplications ?? [], rowCount: fixtures.selfApplications?.length ?? 0 };
    if (query.includes("FROM recruiting_resumes")) return { rows: fixtures.uploads ?? [], rowCount: fixtures.uploads?.length ?? 0 };
    if (query.includes("FROM recruiting_job_applications")) return { rows: fixtures.applications ?? [], rowCount: fixtures.applications?.length ?? 0 };
    if (query.includes("FROM recruiting_user_resumes")) return { rows: fixtures.primaryResume ?? [], rowCount: fixtures.primaryResume?.length ?? 0 };
    if (query.includes("FROM recruiting_contacts WHERE owner_email")) return { rows: fixtures.contacts ?? [], rowCount: fixtures.contacts?.length ?? 0 };
    if (query.includes("FROM recruiting_pipeline p")) return { rows: fixtures.pipeline ?? [], rowCount: fixtures.pipeline?.length ?? 0 };
    if (query.includes("INSERT INTO recruiting_scout_priorities")) {
      return { rows: [{ id: `priority-${values[1]}-${values[2]}`, evidence_hash: values[3], custody_hash: values[4], decision: null }], rowCount: 1 };
    }
    if (query.includes("FROM recruiting_candidate_plans")) return { rows: [], rowCount: 0 };
    throw new Error(`Unexpected query in focused test: ${query}; input=${JSON.stringify(text)}`);
  });
  (pool.connect as any).mockImplementation(async () => ({
    query: async (text: string, values: any[] = []) => (pool.query as any)(text, values),
    release: vi.fn(),
  }));
  return queries;
}

describe("scout priorities evidence custody", () => {
  beforeEach(() => (pool.query as any).mockReset());

  it("requires authenticated-owner filters on both message-run-scout and contact edges", async () => {
    const queries = installDb({ scouts: [scout(1)], discoveries: [discovery(1, 10, 61)], contacts: [] });
    const result = await getScoutPriorityBoard(owner);
    expect(result.scouts[0].priorities).toHaveLength(1);
    const discoverySql = queries.find((query) => query.text.includes("FROM recruiter_messages m"))!;
    expect(discoverySql.text).toContain("INNER JOIN recruiter_agent_runs r ON r.id=m.run_id AND r.sequence_id=m.sequence_id");
    expect(discoverySql.text).toContain("recruiter_sequences s ON s.id=m.sequence_id AND s.created_by=$1");
    expect(discoverySql.text).toContain("recruiting_contacts c ON c.id=m.contact_id AND c.owner_email=$1");
    const indexOf = (pattern: RegExp) => queries.findIndex((query) => pattern.test(query.text));
    expect(indexOf(/^BEGIN ISOLATION LEVEL READ COMMITTED/)).toBeLessThan(indexOf(/pg_advisory_xact_lock_shared/));
    expect(indexOf(/pg_advisory_xact_lock_shared/)).toBeLessThan(indexOf(/FROM recruiter_sequences WHERE created_by/));
    expect(indexOf(/INSERT INTO recruiting_scout_priorities/)).toBeLessThan(indexOf(/^COMMIT/));
    expect(discoverySql.values[0]).toBe(owner);
    expect(result.scouts[0].priorities[0].candidate.fullName).toBe("Candidate");
  });

  it("includes ingestion-gate rejected findings as profile discovery without mislabeling them as human disposition", async () => {
    installDb({ scouts: [scout(1)], discoveries: [discovery(1, 10, 73, "rejected")] });
    const result = await getScoutPriorityBoard(owner);
    const priority = result.scouts[0].priorities[0];
    expect(priority.sources).toContainEqual(expect.objectContaining({ kind: "discovery", basis: "sourced_profile", status: "rejected" }));
    expect(priority.resumeState).toBe("profile_only");
    expect(priority.fit).toEqual({
      score: 73, matched: [], missing: [], basis: "stored_sourced_profile_score",
    });
    expect(priority.decision).toBeNull();
  });

  it("keeps fit null without a resume or an actual stored sourced-profile score", async () => {
    installDb({ scouts: [scout(1)], discoveries: [discovery(1, 11, null)] });
    const result = await getScoutPriorityBoard(owner);
    expect(result.scouts[0].priorities[0].resumeState).toBe("profile_only");
    expect(result.scouts[0].priorities[0].fit).toBeNull();
  });

  it("deduplicates by owner/contact/scout, merges a later candidate upload, and preserves same candidate across scouts", async () => {
    const queries = installDb({
      scouts: [scout(1), scout(2)],
      discoveries: [discovery(1, 10, 30), discovery(2, 10, 50)],
      uploads: [upload(1, 10)],
    });
    const result = await getScoutPriorityBoard(owner);
    const first = result.scouts.find((item) => item.id === 1)!.priorities[0];
    const second = result.scouts.find((item) => item.id === 2)!.priorities[0];
    expect(first.sources.map((source: any) => source.kind).sort()).toEqual(["candidate_upload", "discovery"]);
    expect(first.fit).toMatchObject({ score: 67, basis: "candidate_upload" });
    expect(first.resumeState).toBe("available");
    expect(second.candidate.contactId).toBe(first.candidate.contactId);
    expect(second.priorityId).not.toBe(first.priorityId);
    const uploadSql = queries.find((query) => query.text.includes("FROM recruiting_resumes r"))!;
    expect(uploadSql.text).toContain("r.is_self_apply=FALSE");
    expect(uploadSql.text).toContain("s.created_by=$1");
    expect(uploadSql.text).toContain("c.owner_email=$1");
  });

  it("verifies retained snapshot digest, candidate identity and owner and never substitutes an application with no retained snapshot", () => {
    const application = { candidateEmail: "candidate@example.com", candidateName: "Candidate" };
    const snapshot = retainApplicationResume(application, {
      filename: "candidate.pdf", parsed: { fullName: "Candidate", email: "candidate@example.com", skills: [] },
      extractedText: "Candidate resume text",
    }, { type: "primary", id: "me" });
    const row = { owner_key: owner, candidate_email: application.candidateEmail, candidate_name: application.candidateName, resume_snapshot: snapshot };
    expect(applicationSnapshotIsValid(row, owner)?.sha256).toBe(snapshot.sha256);
    expect(applicationSnapshotIsValid(row, "other@example.com")).toBeNull();
    expect(applicationSnapshotIsValid({ ...row, resume_snapshot: { ...snapshot, sha256: "0".repeat(64) } }, owner)).toBeNull();
    expect(applicationSnapshotIsValid({ ...row, candidate_email: "different@example.com" }, owner)).toBeNull();
    expect(applicationSnapshotIsValid({ ...row, resume_snapshot: null }, owner)).toBeNull();
  });

  it("surfaces missing and invalid retained-snapshot vault gaps as unscored applications and coverage", async () => {
    const valid = retainApplicationResume({ candidateEmail: "candidate@example.com", candidateName: "Candidate" }, {
      filename: "candidate.pdf", parsed: { fullName: "Candidate", email: "candidate@example.com", skills: [] }, extractedText: "resume",
    }, { type: "primary", id: "me" });
    installDb({
      scouts: [scout(1)],
      applications: [
        { id: 41, owner_key: owner, job_title: "Engineer", company_name: "Acme", candidate_email: null, candidate_name: "Missing", resume_snapshot: null, created_at: "2026-09-01T00:00:00Z" },
        { id: 42, owner_key: owner, job_title: "Engineer", company_name: "Acme", candidate_email: "candidate@example.com", candidate_name: "Candidate", resume_snapshot: { ...valid, sha256: "f".repeat(64) }, created_at: "2026-09-02T00:00:00Z" },
      ],
    });
    const result = await getScoutPriorityBoard(owner);
    expect(result.applications.map((application: any) => application.resumeState)).toEqual(["missing", "invalid"]);
    expect(result.applications.every((application: any) => application.source === null)).toBe(true);
    expect(result.coverage.retainedApplications).toEqual({
      checked: 2, available: 0, missing: 1, invalid: 1, unusable: 0, linked: 0, unlinked: 0, excluded: 2,
    });
    expect(result.scouts[0].priorities).toHaveLength(0);
  });

  it("keeps self-applications visible but out of recruiter prospect priorities", async () => {
    const app = {
      id: 42, owner_key: owner, job_title: "Decommissioning Engineer", company_name: "Acme",
      candidate_email: "candidate@example.com", candidate_name: "Candidate",
      resume_snapshot: retainApplicationResume({ candidateEmail: "candidate@example.com", candidateName: "Candidate" }, {
        filename: "candidate.pdf", parsed: { fullName: "Candidate", email: "candidate@example.com", skills: ["decommissioning"] }, extractedText: "Candidate's retained resume content is sufficiently long and usable for recruitment fit scoring.",
      }, { type: "primary", id: "me" }),
      created_at: "2026-09-03T12:00:00.000Z",
    };
    installDb({ scouts: [scout(1)], applications: [app], discoveries: [discovery(1, 10, 78)] });
    const result = await getScoutPriorityBoard(owner);
    expect(result.applications).toEqual([expect.objectContaining({
      candidateKey: "application:42", linked: false, contactId: null, scoutId: null,
      origin: "candidate_self_application", excludedFromProspects: true,
      exclusionReason: "candidate_self_application_not_recruiter_prospect",
    })]);
    expect(result.applications[0].resumeState).toBe("available");
    expect(result.scouts[0].priorities[0].sources).not.toContainEqual(expect.objectContaining({ kind: "application_snapshot" }));
    expect(result.scouts[0].priorities[0].candidate.contactId).toBe(10);
  });

  it("requires substantive resume text or structured work/skill content, not merely a parsed object", () => {
    expect(hasUsableResumeContent({}, null)).toBe(false);
    expect(hasUsableResumeContent({ fullName: "Candidate", email: "person@example.com" }, "resume")).toBe(false);
    expect(hasUsableResumeContent({ skills: ["systems engineering"] }, null)).toBe(true);
    expect(hasUsableResumeContent({}, "A substantive extracted resume contains extensive details about engineering responsibilities and skills.".repeat(2))).toBe(true);
  });

  it("keeps current evidence hashes stable across clock advancement but invalidates on resume deletion and pipeline changes", async () => {
    const base: Fixtures = {
      scouts: [scout(1)],
      discoveries: [discovery(1, 10, 30)],
      uploads: [upload(1, 10)],
      pipeline: [{ id: 4, contact_id: 10, stage: "new", last_activity_at: "2026-09-01T13:00:00.000Z" }],
    };
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      vi.setSystemTime(new Date("2026-09-01T14:00:00.000Z"));
      installDb(base);
      const first = await getScoutPriorityBoard(owner);
      vi.setSystemTime(new Date("2027-09-01T14:00:00.000Z"));
      installDb(base);
      const later = await getScoutPriorityBoard(owner);
      expect(later.evidenceHash).toBe(first.evidenceHash);

      installDb({ ...base, uploads: [] });
      const resumeRemoved = await getScoutPriorityBoard(owner);
      expect(resumeRemoved.evidenceHash).not.toBe(first.evidenceHash);

      installDb({
        ...base,
        pipeline: [{ ...base.pipeline?.[0], stage: "interview" }],
      });
      const pipelineChanged = await getScoutPriorityBoard(owner);
      expect(pipelineChanged.evidenceHash).not.toBe(first.evidenceHash);
    } finally {
      vi.useRealTimers();
    }
  });
});