import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

const mocks = vi.hoisted(() => ({ query: vi.fn(), chat: vi.fn(), connect: vi.fn() }));

const owner = "evidence-owner@example.com";
const sourceState = {
  resumePresent: true,
  pipelineStage: "new",
  lastActivityAt: "2026-09-01T11:00:00.000Z",
  scoutActive: true,
  discoveryPresent: true,
  contactOwned: true,
  discoveryStatus: "rejected",
  timelineStages: null as any[] | null,
  timelineMessages: [] as any[],
  timelineScouts: [] as any[],
};
const priorityId = "f8f7fb88-4c5a-4a0e-a9c1-41ea1a7c77f0";
const scout = {
  id: 1, name: "Decommissioning Engineer", role_title: "Decommissioning Engineer",
  brief: "scout role", requirements: "engineering systems", tags_json: ["engineering"],
  status: "active", created_by: owner,
};
const discovery = {
  source_id: 701, scout_id: 1, contact_id: 10, candidate_score: 72, status: "rejected",
  created_at: "2026-09-01T08:00:00.000Z", owned_contact_id: 10,
  full_name: "Private Candidate", title: "Engineer", company_name: "Acme",
  location: "Remote", linkedin_url: null, enrichment_raw: {},
};
const candidateUpload = {
  source_id: 702, scout_id: 1, contact_id: 10,
  parsed: { fullName: "Private Candidate", email: "candidate@example.com", skills: ["engineering"], summary: "Candidate summary", experience: [], education: [], certifications: [], totalYears: null },
  extracted_text: "Private Candidate candidate@example.com confidential resume body",
  fit_score: 90, fit_breakdown: { matched: ["engineering"], missing: [] },
  created_at: "2026-09-01T09:00:00.000Z", owned_contact_id: 10,
  full_name: "Private Candidate", title: "Engineer", company_name: "Acme",
  location: "Remote", linkedin_url: null, enrichment_raw: {},
};

let base: string;
let server: http.Server;
let token: string;
let pool: any;
let chat: any;
const priorities = new Map<string, any>();
const plans: any[] = [];

beforeAll(async () => {
  process.env.SESSION_SECRET ||= "focused-recruiting-scout-priorities-evidence-secret";
  vi.doMock("@workspace/db", () => ({
    pool: { query: mocks.query, connect: mocks.connect }, db: { execute: vi.fn() },
  }));
  vi.doMock("../../lib/aiClient.js", () => ({ chat: mocks.chat }));
  const [{ default: router }, security, database, aiClient] = await Promise.all([
    import("../recruiting-scout-priorities.js"),
    import("../../middleware/security.js"),
    import("@workspace/db"),
    import("../../lib/aiClient.js"),
  ]);
  pool = database.pool;
  chat = aiClient.chat;
  token = security.generateToken(owner, false);
  const app = express();
  app.use(express.json());
  app.use("/api", router);
  server = app.listen(0, "127.0.0.1");
  await new Promise<void>((resolve) => server.once("listening", () => resolve()));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
}, 30_000);

afterAll(async () => {
  vi.useRealTimers();
  if (server) await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
});
afterEach(() => vi.useRealTimers());

function installDatabase() {
  priorities.clear();
  plans.splice(0, plans.length);
  const queryHandler = async (text: any, values: any[] = []) => {
    const query = String(text);
    if (/^(CREATE|ALTER|DROP|DO\b|UPDATE recruiting_scout_priorities SET custody_hash|UPDATE recruiting_candidate_plans SET\s+generation=)/i.test(query)) return { rows: [], rowCount: 0 } as any;
    if (/^(BEGIN|COMMIT|ROLLBACK)/i.test(query) || query.includes("pg_advisory_xact_lock_shared")) return { rows: [], rowCount: 0 } as any;
    if (query.includes("FROM recruiter_sequences WHERE created_by=$1 AND status='active'")) return { rows: sourceState.scoutActive ? [scout] : [], rowCount: sourceState.scoutActive ? 1 : 0 } as any;
    if (query.includes("m.status IN ('sent','replied','inbound')")) return { rows: sourceState.timelineMessages, rowCount: sourceState.timelineMessages.length } as any;
    if (query.includes("SELECT DISTINCT s.id,s.name,s.role_title")) return { rows: sourceState.timelineScouts, rowCount: sourceState.timelineScouts.length } as any;
    if (query.includes("FROM recruiter_messages m")) return {
      rows: sourceState.discoveryPresent && sourceState.contactOwned
        ? [{ ...discovery, status: sourceState.discoveryStatus }] : [],
      rowCount: sourceState.discoveryPresent && sourceState.contactOwned ? 1 : 0,
    } as any;
    if (query.includes("FROM recruiting_resumes") && query.includes("is_self_apply=TRUE")) return { rows: [], rowCount: 0 } as any;
    if (query.includes("FROM recruiting_resumes")) return { rows: sourceState.resumePresent && sourceState.contactOwned ? [candidateUpload] : [], rowCount: sourceState.resumePresent && sourceState.contactOwned ? 1 : 0 } as any;
    if (query.includes("FROM recruiting_job_applications")) return { rows: [], rowCount: 0 } as any;
    if (query.includes("FROM recruiting_user_resumes")) return { rows: [], rowCount: 0 } as any;
    if (query.includes("FROM recruiting_contacts WHERE id=$1 AND owner_email=$2")) return {
      rows: values[0] === 11
        ? [{ id: 11 }]
        : sourceState.contactOwned ? [{ id: 10 }] : [],
      rowCount: values[0] === 11 || sourceState.contactOwned ? 1 : 0,
    } as any;
    if (query.includes("FROM recruiting_pipeline_stage_events e")) {
      const rows = sourceState.timelineStages !== null
        ? sourceState.timelineStages
        : values[1] === 11 ? [{
          id: 1, from_stage: null, to_stage: "new", actor: owner,
          occurred_at: "2026-09-01T10:00:00.000Z", source_ref: "pipeline:33",
        }] : [];
      return { rows, rowCount: rows.length } as any;
    }
    if (query.includes("SELECT p.id,p.stage,p.last_activity_at")) return {
      rows: values[1] === 11 ? [{
        id: 33, stage: "new", last_activity_at: "2026-09-01T10:00:00.000Z",
      }] : [],
      rowCount: values[1] === 11 ? 1 : 0,
    } as any;
    if (query.includes("FROM recruiting_contacts WHERE owner_email=$1")) return {
      rows: [{ id: 10, full_name: "Private Candidate", title: "Engineer", company_name: "Acme", location: "Remote", linkedin_url: null, enrichment_raw: {}, email: "candidate@example.com" }],
      rowCount: 1,
    } as any;
    if (query.includes("SELECT p.id,p.contact_id,p.stage,p.last_activity_at")) return {
      rows: sourceState.contactOwned ? [{ id: 3, contact_id: 10, stage: sourceState.pipelineStage, last_activity_at: sourceState.lastActivityAt }] : [],
      rowCount: sourceState.contactOwned ? 1 : 0,
    } as any;
    if (query.includes("INSERT INTO recruiting_scout_priorities")) {
      const key = `${values[0]}:${values[1]}:${values[2]}`;
      const previous = priorities.get(key) ?? { id: priorityId, decision: null, decision_actor: null, decision_at: null, decision_evidence_hash: null, decision_custody_hash: null };
      const changed = previous.evidence_hash !== undefined
        && (previous.evidence_hash !== values[3] || previous.custody_hash !== values[4]);
      const saved = {
        ...previous, id: priorityId, evidence_hash: values[3], custody_hash: values[4], sources_json: JSON.parse(values[5]),
        ...(changed ? { decision: null, decision_actor: null, decision_at: null, decision_evidence_hash: null, decision_custody_hash: null } : {}),
      };
      priorities.set(key, saved);
      return { rows: [saved], rowCount: 1 } as any;
    }
    if (query.includes("FROM recruiting_candidate_plans WHERE owner_email=$1 AND scout_id=$2")) {
      return { rows: plans.filter((plan) => plan.owner_email === values[0] && plan.scout_id === values[1] && plan.contact_id === values[2]).slice(0, 20).map((plan) => ({ id: plan.id })), rowCount: plans.length } as any;
    }
    if (query.includes("FROM recruiting_candidate_plans WHERE owner_email=$1 AND priority_id=$2")) {
      return { rows: [{ max_generation: Math.max(0, ...plans.filter((plan) => plan.owner_email === values[0] && plan.priority_id === values[1]).map((plan) => plan.generation)) }], rowCount: 1 } as any;
    }
    if (query.includes("WHERE owner_email=$1 AND contact_id=$2 AND scout_id=$3")) {
      const owned = plans.filter((plan) => plan.owner_email === values[0] && plan.contact_id === values[1] && plan.scout_id === values[2]).sort((a, b) => b.created_at.localeCompare(a.created_at));
      return { rows: owned, rowCount: owned.length } as any;
    }
    if (query.includes("SELECT DISTINCT p.stage")) return { rows: [{ stage: sourceState.pipelineStage }], rowCount: 1 } as any;
    if (query.includes("INSERT INTO recruiting_candidate_plans")) {
      const saved = {
        id: `plan-${plans.length + 1}`, owner_email: values[0], priority_id: values[1],
        scout_id: values[2], contact_id: values[3], generation: values[4], revision: 1, version: 1, status: "proposed",
        rationale: values[5], plan_json: JSON.parse(values[6]), evidence_hash: values[7], custody_hash: values[8],
        prompt_version: "scout-forward-plan-v1", provider: values[9], model: values[10],
        decision: null, decision_actor: null, decision_at: null, decision_revision: null,
        created_at: new Date().toISOString(), updated_at: new Date().toISOString(),
      };
      plans.push(saved);
      return { rows: [saved], rowCount: 1 } as any;
    }
    if (query.includes("FROM recruiting_scout_priorities WHERE id=$1 AND owner_email=$2 FOR UPDATE")) {
      const saved = priorities.get(`${values[1]}:1:10`);
      return { rows: saved ? [saved] : [], rowCount: saved ? 1 : 0 } as any;
    }
    if (query.includes("UPDATE recruiting_scout_priorities")) {
      const key = `${values[1]}:1:10`;
      const saved = priorities.get(key);
      if (!saved || saved.evidence_hash !== values[2] || saved.custody_hash !== values[3]) return { rows: [], rowCount: 0 } as any;
      Object.assign(saved, {
        decision: values[0], decision_actor: values[1], decision_at: new Date(),
        decision_evidence_hash: values[2], decision_custody_hash: values[3],
      });
      return { rows: [saved], rowCount: 1 } as any;
    }
    if (query.includes("SELECT * FROM recruiting_candidate_plans") && query.includes("WHERE id=$1 AND owner_email=$2")) {
      const plan = plans.find((item) => item.id === values[0] && item.owner_email === values[1]);
      return { rows: plan ? [plan] : [], rowCount: plan ? 1 : 0 } as any;
    }
    if (query.includes("UPDATE recruiting_candidate_plans SET status=$1")) {
      const plan = plans.find((item) => item.id === values[3] && item.owner_email === values[1] && item.generation === values[4] && item.revision === values[5]);
      if (!plan) return { rows: [], rowCount: 0 } as any;
      Object.assign(plan, {
        status: values[0], decision: values[0], decision_actor: values[1], decision_at: new Date(),
        revision: plan.revision + 1, version: plan.version + 1,
        decision_revision: plan.revision + 1, decision_version: plan.version + 1,
        decision_evidence_hash: values[2], updated_at: new Date(),
      });
      return { rows: [plan], rowCount: 1 } as any;
    }
    if (query.includes("UPDATE recruiting_candidate_plans") && query.includes("status='stale'")) {
      const plan = plans.find((item) => item.id === values[0] && item.owner_email === values[1]);
      if (!plan) return { rows: [], rowCount: 0 } as any;
      Object.assign(plan, {
        status: "stale", decision: null, decision_actor: null, decision_at: null,
        decision_revision: null, decision_version: null, decision_evidence_hash: null,
        revision: plan.revision + 1, version: plan.version + 1,
        updated_at: new Date(),
      });
      return { rows: [plan], rowCount: 1 } as any;
    }
    if (query.includes("SELECT s.id FROM recruiter_sequences s")) return { rows: [{ id: 1 }], rowCount: 1 } as any;
    if (query.includes("SELECT priority_id FROM recruiting_candidate_plans")) {
      const plan = plans.find((item) => item.id === values[0] && item.owner_email === values[1]);
      return { rows: plan ? [{ priority_id: plan.priority_id }] : [], rowCount: plan ? 1 : 0 } as any;
    }
    if (query.includes("SELECT id FROM recruiting_scout_priorities") && query.includes("contact_id=$2 AND scout_id=$3")) {
      return { rows: [{ id: priorityId }], rowCount: 1 } as any;
    }
    throw new Error(`Unexpected evidence regression query: ${query}`);
  };
  vi.mocked(pool.query).mockImplementation(queryHandler);
  vi.mocked(mocks.query).mockImplementation(queryHandler);
  vi.mocked(mocks.connect).mockImplementation(async () => ({
    query: async (text: any, values: any[] = []) => {
      return queryHandler(text, values);
    },
    release: vi.fn(),
  }) as any);
}

function auth() { return { Authorization: `Bearer ${token}` }; }
async function tickClock() {
  vi.setSystemTime(new Date(Date.now() + 60_000));
}
const validPlanResponse = {
  json: {
    rationale: "Validate the documented engineering overlap before further action.",
    milestones: [1, 2, 3].map((number) => ({
      what: `Review fit evidence ${number}`, why: "Confirm role alignment.",
      evidenceRefs: ["scout:1"], ownerAction: "Recruiter reviews the supplied evidence.",
    })),
  },
  provider: "openai", model: "gpt-6.1-sol", content: "{}",
};
async function startPendingGeneration() {
  const board = await (await fetch(`${base}/api/recruiting/agent/scout-priorities`, { headers: auth() })).json();
  const evidenceHash = board.scouts[0].priorities[0].evidenceHash;
  const pursue = await fetch(`${base}/api/recruiting/agent/scout-priorities/${priorityId}/decision`, {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ decision: "pursue", evidenceHash }),
  });
  expect(pursue.status).toBe(200);
  let entered!: () => void;
  let release!: (value: any) => void;
  const providerEntered = new Promise<void>((resolve) => { entered = resolve; });
  const providerResult = new Promise<any>((resolve) => { release = resolve; });
  vi.mocked(chat).mockImplementationOnce(async () => {
    entered();
    return providerResult as any;
  });
  const response = fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/scout-plans`, {
    method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
    body: JSON.stringify({ scoutId: 1, priorityId, evidenceHash }),
  }).then(async (result) => ({ result, body: await result.json() }));
  await providerEntered;
  return { evidenceHash, response, release: () => release(validPlanResponse as any) };
}

describe("scout priority source-evidence route regression", () => {
  beforeEach(() => {
    sourceState.resumePresent = true;
    sourceState.pipelineStage = "new";
    sourceState.lastActivityAt = "2026-09-01T11:00:00.000Z";
    sourceState.scoutActive = true;
    sourceState.discoveryPresent = true;
    sourceState.contactOwned = true;
    sourceState.discoveryStatus = "rejected";
    sourceState.timelineStages = null;
    sourceState.timelineMessages = [];
    sourceState.timelineScouts = [];
    vi.mocked(chat).mockReset().mockResolvedValue({
      json: {
        rationale: "Validate the documented engineering overlap before further action.",
        milestones: [1, 2, 3].map((number) => ({
          what: `Review fit evidence ${number}`, why: "Confirm role alignment.",
          evidenceRefs: ["scout:1"], ownerAction: "Recruiter reviews the supplied evidence.",
        })),
      },
      provider: "openai", model: "gpt-6.1-sol", content: "{}",
    } as any);
    installDatabase();
  });

  it("keeps hashes stable across time, approves a generated version, and invalidates on resume removal or pipeline-source change", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-09-01T12:00:00.000Z"));
    const getUrl = `${base}/api/recruiting/agent/scout-priorities`;
    const initialResponse = await fetch(getUrl, { headers: auth() });
    expect(initialResponse.status).toBe(200);
    const initialBoard = await initialResponse.json();
    const initialPriority = initialBoard.scouts[0].priorities[0];
    expect(initialPriority.resumeState).toBe("available");
    const initialHash = initialPriority.evidenceHash;

    const prematureGenerate = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/scout-plans`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ scoutId: 1, priorityId, evidenceHash: initialHash }),
    });
    expect(prematureGenerate.status).toBe(409);
    expect(await prematureGenerate.json()).toEqual({ error: "explicit_current_pursue_required" });
    expect(chat).not.toHaveBeenCalled();

    await tickClock();
    const laterResponse = await fetch(getUrl, { headers: auth() });
    const laterBoard = await laterResponse.json();
    expect(laterBoard.scouts[0].priorities[0].evidenceHash).toBe(initialHash);

    await tickClock();
    const pursueResponse = await fetch(`${base}/api/recruiting/agent/scout-priorities/${priorityId}/decision`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "pursue", evidenceHash: initialHash }),
    });
    expect(pursueResponse.status).toBe(200);
    expect((await pursueResponse.json()).priority.decision).toMatchObject({ decision: "pursue", evidenceHash: initialHash });

    await tickClock();
    const generateResponse = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/scout-plans`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ scoutId: 1, priorityId, evidenceHash: initialHash }),
    });
    expect(generateResponse.status).toBe(201);
    const generated = (await generateResponse.json()).plan;
    expect(generated).toMatchObject({ generation: 1, revision: 1, version: 1 });
    expect(generated.provider).toBe("openai");
    expect(generated.milestones.every((milestone: any) => milestone.evidenceRefs.every((ref: string) => ref === "scout:1"))).toBe(true);

    await tickClock();
    const approveResponse = await fetch(`${base}/api/recruiting/agent/scout-plans/${generated.id}/decision`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approved", generation: generated.generation, revision: generated.revision, evidenceHash: initialHash }),
    });
    expect(approveResponse.status).toBe(200);
    expect((await approveResponse.json()).plan.decision).toMatchObject({
      decision: "approved", evidenceHash: initialHash, generation: 1, revision: 2,
    });

    sourceState.resumePresent = false;
    await tickClock();
    const deletedResumeBoard = await (await fetch(getUrl, { headers: auth() })).json();
    const deletedResumeHash = deletedResumeBoard.scouts[0].priorities[0].evidenceHash;
    expect(deletedResumeHash).not.toBe(initialHash);
    expect(deletedResumeBoard.scouts[0].priorities[0].resumeState).toBe("profile_only");

    await tickClock();
    const stalePlanResponse = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/scout-plans?scoutId=1`, { headers: auth() });
    expect(stalePlanResponse.status).toBe(200);
    const stalePlans = await stalePlanResponse.json();
    expect(stalePlans.plans[0]).toMatchObject({ status: "stale", decision: null });

    sourceState.resumePresent = true;
    await tickClock();
    const restoredBoard = await (await fetch(getUrl, { headers: auth() })).json();
    const restoredHash = restoredBoard.scouts[0].priorities[0].evidenceHash;
    expect(restoredHash).toBe(initialHash);
    await tickClock();
    const refreshedPursue = await fetch(`${base}/api/recruiting/agent/scout-priorities/${priorityId}/decision`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "pursue", evidenceHash: restoredHash }),
    });
    expect(refreshedPursue.status).toBe(200);
    await tickClock();
    const nextPlanResponse = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/scout-plans`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ scoutId: 1, priorityId, evidenceHash: restoredHash }),
    });
    expect(nextPlanResponse.status).toBe(201);
    const nextPlan = (await nextPlanResponse.json()).plan;
    expect(nextPlan).toMatchObject({ generation: 2, revision: 1, version: 1 });

    sourceState.pipelineStage = "interview";
    sourceState.lastActivityAt = "2026-09-02T12:00:00.000Z";
    await tickClock();
    const pipelineChangedApproval = await fetch(`${base}/api/recruiting/agent/scout-plans/${nextPlan.id}/decision`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "approved", generation: nextPlan.generation, revision: nextPlan.revision, evidenceHash: restoredHash }),
    });
    expect(pipelineChangedApproval.status).toBe(409);
    expect(await pipelineChangedApproval.json()).toMatchObject({ error: "plan_stale", plan: { status: "stale" } });

    const aiPrompt = JSON.stringify(vi.mocked(chat).mock.calls[0][0]);
    expect(aiPrompt).not.toContain("candidate@example.com");
    expect(aiPrompt).not.toContain("Private Candidate");
    expect(aiPrompt).not.toContain("confidential resume body");

    const manualTimelineResponse = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:11")}/timeline`, {
      headers: auth(),
    });
    expect(manualTimelineResponse.status).toBe(200);
    expect(await manualTimelineResponse.json()).toMatchObject({
      asOf: expect.any(String), hasLinkedScout: false, linkedScouts: [],
      currentPipeline: { id: 33, stage: "new", lastActivityAt: "2026-09-01T10:00:00.000Z" },
      events: [expect.objectContaining({ id: "stage:1", kind: "stage", from: null, to: "new", actor: owner })],
    });
  });

  it.each([
    ["source deletion", () => { sourceState.resumePresent = false; }],
    ["source dismissal/status change", () => { sourceState.discoveryStatus = "dismissed"; }],
    ["scout disablement", () => { sourceState.scoutActive = false; }],
    ["contact ownership transfer", () => { sourceState.contactOwned = false; }],
  ] as const)("does not commit a plan after %s while the provider is pending", async (_name, mutateSource) => {
    const pending = await startPendingGeneration();
    mutateSource();
    pending.release();
    const { result, body } = await pending.response;
    expect(result.status).toBe(409);
    expect(body.error).toBe("evidence_stale");
    expect(plans).toHaveLength(0);
  });

  it("does not commit a provider response after a concurrent priority dismissal", async () => {
    const pending = await startPendingGeneration();
    const dismissed = await fetch(`${base}/api/recruiting/agent/scout-priorities/${priorityId}/decision`, {
      method: "POST", headers: { ...auth(), "Content-Type": "application/json" },
      body: JSON.stringify({ decision: "dismiss", evidenceHash: pending.evidenceHash }),
    });
    expect(dismissed.status).toBe(200);
    pending.release();
    const { result, body } = await pending.response;
    expect(result.status).toBe(409);
    expect(body.error).toBe("explicit_current_pursue_required");
    expect(plans).toHaveLength(0);
  });

  it("retains sent and replied message facts plus links to inactive scouts", async () => {
    sourceState.timelineMessages = [
      { id: 501, status: "sent", subject: "Initial outreach", sent_at: "2026-09-01T08:00:00.000Z", created_at: "2026-09-01T07:59:00.000Z" },
      { id: 502, status: "replied", subject: "Candidate reply", sent_at: "2026-09-01T09:00:00.000Z", created_at: "2026-09-01T08:59:00.000Z" },
      { id: 503, status: "inbound", subject: "New inbound", sent_at: null, created_at: "2026-09-01T10:00:00.000Z" },
    ];
    sourceState.timelineScouts = [{ id: 1, name: "Archived Scout", role_title: "Engineer" }];
    const response = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/timeline`, {
      headers: auth(),
    });
    expect(response.status).toBe(200);
    const timeline = await response.json();
    expect(timeline.events).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: "message-sent:501", kind: "message_sent", to: "sent" }),
      expect.objectContaining({ id: "message-sent:502", kind: "message_sent", to: "sent" }),
      expect.objectContaining({ id: "message-reply:503", kind: "message_reply", to: "reply_observed" }),
    ]));
    expect(timeline.linkedScouts).toEqual([{ id: 1, name: "Archived Scout", roleTitle: "Engineer" }]);
    expect(timeline.hasLinkedScout).toBe(true);
  });

  it("reports truncation when the merged timeline exceeds its cap although both source queries are under the cap", async () => {
    sourceState.timelineStages = Array.from({ length: 260 }, (_, index) => ({
      id: index + 1, from_stage: index ? "new" : null, to_stage: "interview", actor: owner,
      occurred_at: new Date(Date.UTC(2026, 0, 1, 0, index)).toISOString(), source_ref: `pipeline:${index + 1}`,
    }));
    sourceState.timelineMessages = Array.from({ length: 250 }, (_, index) => ({
      id: index + 1, status: "sent", subject: `Outreach ${index + 1}`,
      sent_at: new Date(Date.UTC(2026, 0, 2, 0, index)).toISOString(),
      created_at: new Date(Date.UTC(2026, 0, 1, 23, index)).toISOString(),
    }));
    const response = await fetch(`${base}/api/recruiting/agent/candidates/${encodeURIComponent("contact:10")}/timeline`, {
      headers: auth(),
    });
    expect(response.status).toBe(200);
    const timeline = await response.json();
    expect(timeline.events).toHaveLength(500);
    expect(timeline.truncated).toBe(true);
  });
});