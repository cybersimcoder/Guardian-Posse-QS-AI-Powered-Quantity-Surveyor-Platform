// ─── Verified Legal AI — HTTP route-layer integration test ───────────────────
//
// legalVerifyEngine.integration.test.ts covers the engine + ledger + contract at
// the SERVICE level. This suite exercises the layer that sits on top of them: the
// Express route handlers in routes/legal-verify.ts — request validation, the JSON
// response *shape* for a run and a replay, and the run→store→replay→diff wiring
// exactly as the public web UI drives it.
//
// What is real vs. stubbed:
//   • Real: the legal-verify router, the deterministic reconciliation/diff layer,
//     and the Replit-managed Postgres ledger (round-tripped over real HTTP).
//   • Stubbed: the Gemini model client and corpus retrieval (no live network),
//     and Clerk auth (getAuth + clerkClient) so the route's auth gates pass
//     without a live Clerk session. The admin email returned is on the real
//     @workspace/admin-emails allowlist so requireClerkAdmin passes for real.
//
// Every row written is namespaced by a unique question marker and deleted in
// afterAll, so the suite is self-cleaning. If DATABASE_URL is absent the whole
// suite skips rather than failing.

import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Shared mock state (hoisted above the vi.mock factories) ──────────────────
// generateContent branches on the system instruction to serve the right pass,
// and the verify pass is driven by a queue so a replay can be made to diverge.
const h = vi.hoisted(() => {
  const verifyResponseQueue: string[] = [];
  const state = {
    draftResponseJson: "",
    draftCalls: 0,
    verifyCalls: 0,
    corpusCalls: 0,
    modelMode: "ok" as "ok" | "throw" | "garbage",
    // "real" round-trips to the Postgres ledger; "fail" simulates a ledger write
    // outage (recordRun returns null) without touching the DB.
    ledgerMode: "real" as "real" | "fail",
    // "real" delegates to the actual ledger; "throw" simulates a transient DB
    // error on listRunsWithBundles (used to assert the audit-pack error surface).
    listRunsMode: "real" as "real" | "throw",
  };
  // Mutable Clerk identity the @clerk/express stub reads from. Tests flip these
  // to exercise the auth gates: null userId → unauthenticated; a non-allowlisted
  // email → signed-in non-admin; an allowlisted email → admin.
  const authState: { userId: string | null; email: string | null; mfaEnabled: boolean } = {
    userId: "test-user-http",
    email: "kojie@kojie.works", // present in lib/admin-emails
    mfaEnabled: true, // Clerk's twoFactorEnabled flag; admin gate now requires this
  };
  let passages: unknown[] = [];

  const generateContent = async (args: any) => {
    // Force the HYBRID curated-fallback path: the route's try/catch falls back
    // when the live model throws or returns output the contract can't parse.
    if (state.modelMode === "throw") throw new Error("test: simulated model outage");
    if (state.modelMode === "garbage") return { text: "not json at all — model returned garbage" };
    const system: string = args?.config?.systemInstruction ?? "";
    if (system.includes("verification engine")) {
      state.verifyCalls++;
      const next = verifyResponseQueue.shift();
      if (!next) throw new Error("test: verify response queue exhausted");
      return { text: next };
    }
    if (system.includes("drafting model")) {
      state.draftCalls++;
      return { text: state.draftResponseJson };
    }
    throw new Error("test: unrecognized system instruction");
  };

  const retrieveCorpus = async () => {
    state.corpusCalls++;
    return passages;
  };

  return {
    verifyResponseQueue,
    state,
    authState,
    setPassages: (p: unknown[]) => { passages = p; },
    generateContent,
    retrieveCorpus,
  };
});

const { verifyResponseQueue, state } = h;

// ── Stub the model client (no live network) ──────────────────────────────────
vi.mock("../lib/geminiClient.js", () => ({
  isGeminiConfigured: () => true,
  getGemini: () => ({ models: { generateContent: h.generateContent } }),
}));

// ── Stub corpus retrieval so grounding works with no SQL and no live calls ───
import type { RetrievedPassage } from "../services/legalCorpus.js";

const FIXTURE_PASSAGES: RetrievedPassage[] = [
  {
    docId: 101,
    title: "California non-compete statute",
    citation: "Cal. Bus. & Prof. Code § 16600",
    authorityType: "statute",
    jurisdiction: "California",
    goodLawStatus: "good",
    sectionRef: "§ 16600(a)",
    heading: "Void contracts",
    body: "Except as provided in this chapter, every contract by which anyone is restrained from engaging in a lawful profession, trade, or business of any kind is to that extent void.",
    rank: 0.9,
  },
  {
    docId: 102,
    title: "Ryan LLC v. FTC",
    citation: "Ryan LLC v. FTC",
    authorityType: "case",
    jurisdiction: "United States (federal)",
    goodLawStatus: "good",
    sectionRef: "No. 3:24-cv-986",
    heading: "Order",
    body: "The court sets aside the FTC Non-Compete Rule on a nationwide basis under the APA.",
    rank: 0.8,
  },
];

vi.mock("../services/legalCorpus.js", () => ({
  retrieveCorpus: h.retrieveCorpus,
}));

// ── Ledger: real by default, but recordRun can be forced to "fail" ───────────
// The route persists every run as a best-effort step that "must never break the
// response". We keep all the read paths (getRun/listRuns/replay linkage) real so
// the rest of the suite round-trips Postgres, but allow recordRun to be switched
// to return null (write failure) so we can assert the response still succeeds
// with audit.persisted=false.
vi.mock("../services/legalVerifyLedger.js", async (importActual) => {
  const actual = await importActual<typeof import("../services/legalVerifyLedger.js")>();
  return {
    ...actual,
    recordRun: async (input: Parameters<typeof actual.recordRun>[0]) => {
      if (h.state.ledgerMode === "fail") return null;
      return actual.recordRun(input);
    },
    listRunsWithBundles: async (...args: Parameters<typeof actual.listRunsWithBundles>) => {
      if (h.state.listRunsMode === "throw") throw new Error("test: simulated DB read outage");
      return actual.listRunsWithBundles(...args);
    },
  };
});

// ── Stub Clerk auth so the route's auth gates can be driven per test ─────────
// getAuth()/clerkClient read from the mutable h.authState set in beforeEach (or
// overridden inside a test). Defaults resolve to an email on the real
// @workspace/admin-emails allowlist so requireClerkAdmin passes for real (admin
// gating is exercised, not bypassed). Flipping authState exercises the 401/403
// boundaries without a live Clerk session.
const ADMIN_EMAIL = "kojie@kojie.works"; // present in lib/admin-emails
const NON_ADMIN_EMAIL = "not-an-admin@example.com"; // absent from lib/admin-emails
vi.mock("@clerk/express", () => ({
  getAuth: () =>
    h.authState.userId
      ? { userId: h.authState.userId, sessionClaims: {} }
      : { userId: null, sessionClaims: {} },
  clerkClient: {
    users: {
      getUser: async () => ({
        primaryEmailAddressId: "eid_1",
        emailAddresses: [{ id: "eid_1", emailAddress: h.authState.email }],
        twoFactorEnabled: h.authState.mfaEnabled,
      }),
    },
  },
}));

// ── Imports under test (after the mocks are registered) ──────────────────────
import express from "express";
import legalVerifyRouter from "./legal-verify.js";
import { db } from "@workspace/db";
import { legalVerifyRunsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";

// ── Stubbed model output builders ────────────────────────────────────────────
function draftJson() {
  return JSON.stringify({
    draftThesis: "A nationwide employee non-compete is generally enforceable.",
    naiveAnswer: "Non-competes are enforceable everywhere if they protect a business interest.",
    candidateCitations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "statute", proposition: "non-competes are void" },
    ],
  });
}

function agents() {
  return [
    { id: "citation", name: "Citation Verifier", role: "exists", status: "pass", summary: "ok", findings: ["a"] },
    { id: "good-law", name: "Good-Law Citator", role: "good law", status: "pass", summary: "ok", findings: ["a"] },
    { id: "adversarial", name: "Adversarial Reviewer", role: "opposing", status: "pass", summary: "ok", findings: ["a"] },
    { id: "provenance", name: "Provenance & Confidence", role: "trail", status: "pass", summary: "ok", findings: ["a"] },
  ];
}

function verifyJsonOriginal() {
  return JSON.stringify({
    draftThesis: "A nationwide employee non-compete is generally enforceable.",
    verifiedAnswer: "Enforceability is state-specific; California voids employee non-competes.",
    confidence: 90,
    agents: agents(),
    citations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "statute", treatment: "Good law", pinpoint: "§ 16600(a)" },
      { authority: "Ryan LLC v. FTC", type: "case", treatment: "Good law", pinpoint: "No. 3:24-cv-986" },
    ],
    caveats: ["Depends on the governing state's law."],
    provenance: ["Draft interrogated.", "Citations verified.", "Confidence scored."],
  });
}

// Replay run: same verdict + confidence, but the grounded-citation SET diverges
// (Ryan dropped, replaced by an authority absent from the corpus → ungrounded).
function verifyJsonDivergentGrounding() {
  return JSON.stringify({
    draftThesis: "A nationwide employee non-compete is generally enforceable.",
    verifiedAnswer: "Enforceability is state-specific; California voids employee non-competes.",
    confidence: 90,
    agents: agents(),
    citations: [
      { authority: "Cal. Bus. & Prof. Code § 16600", type: "statute", treatment: "Good law", pinpoint: "§ 16600(a)" },
      { authority: "Totally Made-Up Statute § 999", type: "statute", treatment: "Good law", pinpoint: "§ 999" },
    ],
    caveats: ["Depends on the governing state's law."],
    provenance: ["Draft interrogated.", "Citations verified.", "Confidence scored."],
  });
}

// ── Minimal STORE-zip reader (no external dependency) ─────────────────────────
// The audit-pack archive is written with STORE (uncompressed) entries. Walking
// local file headers from offset 0 is sufficient to read it back — identical to
// the helper in the smoke test suite.
function readStoreZip(buf: Buffer): Map<string, Buffer> {
  const out = new Map<string, Buffer>();
  let off = 0;
  while (off + 4 <= buf.length && buf.readUInt32LE(off) === 0x04034b50) {
    const method = buf.readUInt16LE(off + 8);
    const compSize = buf.readUInt32LE(off + 18);
    const nameLen = buf.readUInt16LE(off + 26);
    const extraLen = buf.readUInt16LE(off + 28);
    const nameStart = off + 30;
    const dataStart = nameStart + nameLen + extraLen;
    const name = buf.subarray(nameStart, nameStart + nameLen).toString("utf8");
    if (method !== 0) throw new Error(`zip entry "${name}" is not STORE-method`);
    out.set(name, buf.subarray(dataStart, dataStart + compSize));
    off = dataStart + compSize;
  }
  return out;
}

// ── Tiny real-HTTP harness around the router (no supertest dependency) ────────
function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", legalVerifyRouter);
  return app;
}

// Typed JSON read — fetch().json() is `unknown`; tests assert on `any` shapes.
async function readJson(res: Response): Promise<any> {
  return res.json();
}

async function withServer<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const server = http.createServer(makeApp());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// ── Suite ────────────────────────────────────────────────────────────────────
const HAS_DB = Boolean(process.env.DATABASE_URL);
const MARKER = `__http_integ_test_${Date.now()}__`;
const createdRunIds: string[] = [];

describe.skipIf(!HAS_DB)("legal-verify route layer (HTTP)", () => {
  beforeEach(() => {
    state.draftResponseJson = draftJson();
    state.draftCalls = 0;
    state.verifyCalls = 0;
    state.corpusCalls = 0;
    state.modelMode = "ok";
    state.ledgerMode = "real";
    state.listRunsMode = "real";
    h.setPassages(FIXTURE_PASSAGES);
    verifyResponseQueue.length = 0;
    // Reset to a signed-in allowlisted admin with MFA enrolled so the happy-path
    // tests pass; the auth-boundary suite overrides this per test.
    h.authState.userId = "test-user-http";
    h.authState.email = ADMIN_EMAIL;
    h.authState.mfaEnabled = true;
  });

  afterAll(async () => {
    for (const runId of createdRunIds) {
      try {
        await db.delete(legalVerifyRunsTable).where(eq(legalVerifyRunsTable.runId, runId));
      } catch {
        // best-effort cleanup
      }
    }
  });

  it("GET /scenarios returns the seed questions (no auth required)", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/legal-verify/scenarios`);
      expect(res.status).toBe(200);
      const body = await readJson(res);
      expect(Array.isArray(body.scenarios)).toBe(true);
      expect(body.scenarios.length).toBeGreaterThan(0);
      for (const s of body.scenarios) {
        expect(typeof s.label).toBe("string");
        expect(typeof s.jurisdiction).toBe("string");
      }
    });
  });

  it("GET /contract returns the gate-math contract (no auth required)", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/legal-verify/contract`);
      expect(res.status).toBe(200);
      const body = await readJson(res);
      expect(typeof body.thresholdContractText).toBe("string");
      expect(body.thresholdContractText.length).toBeGreaterThan(0);
      const s = body.summary;
      expect(typeof s.engineVersion).toBe("string");
      expect(typeof s.thresholds.abstainBelow).toBe("number");
      expect(typeof s.thresholds.caveatBelow).toBe("number");
      expect(typeof s.caps.onAgentFail).toBe("number");
      expect(typeof s.replayTolerance).toBe("number");
      expect(Array.isArray(s.requiredAgents)).toBe(true);
      expect(s.requiredAgents.length).toBe(4);
      expect(Array.isArray(s.stages)).toBe(true);
      expect(s.stages.length).toBeGreaterThan(0);
      for (const stage of s.stages) {
        expect(typeof stage.id).toBe("string");
        expect(typeof stage.title).toBe("string");
        expect(typeof stage.intent).toBe("string");
        expect(typeof stage.rule).toBe("string");
      }
      expect(Array.isArray(s.withheld)).toBe(true);
      expect(s.withheld.length).toBeGreaterThan(0);
    });
  });

  it("POST /legal-verify rejects a too-short question with 400", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "hi" }),
      });
      expect(res.status).toBe(400);
      const body = await readJson(res);
      expect(typeof body.error).toBe("string");
    });
  });

  it("POST /legal-verify rejects a too-long question (>1000 chars) with 400", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question: "a".repeat(1001) }),
      });
      expect(res.status).toBe(400);
      const body = await readJson(res);
      expect(typeof body.error).toBe("string");
    });
  });

  it("POST /legal-verify falls back to a curated result when the model throws", async () => {
    state.modelMode = "throw";

    await withServer(async (base) => {
      const question = `${MARKER} Is a nationwide employee non-compete enforceable?`;
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      expect(res.status).toBe(200);
      const body = await readJson(res);

      // HYBRID fallback path — curated, not live model.
      expect(body.source).toBe("curated");
      expect(typeof body.verdict).toBe("string");
      expect(typeof body.verifiedAnswer).toBe("string");
      expect(Array.isArray(body.agents)).toBe(true);
      expect(body.agents).toHaveLength(4);
      expect(Array.isArray(body.citations)).toBe(true);
      expect(typeof body.confidence).toBe("number");

      // Curated runs are auditable too: a curated manifest is persisted.
      expect(body.audit).toBeTruthy();
      expect(typeof body.audit.runId).toBe("string");
      expect(body.audit.persisted).toBe(true);
      expect(typeof body.audit.engineVersion).toBe("string");
      expect(typeof body.audit.inputHash).toBe("string");
      expect(typeof body.audit.outputHash).toBe("string");
      expect(body.audit.thresholds).toBeTruthy();

      createdRunIds.push(body.audit.runId);
    });
  });

  it("POST /legal-verify falls back to a curated result when the model returns malformed output", async () => {
    state.modelMode = "garbage";

    await withServer(async (base) => {
      const question = `${MARKER} Can an at-will employee challenge their termination?`;
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      expect(res.status).toBe(200);
      const body = await readJson(res);

      expect(body.source).toBe("curated");
      expect(body.agents).toHaveLength(4);
      expect(body.audit).toBeTruthy();
      expect(body.audit.persisted).toBe(true);
      expect(typeof body.audit.runId).toBe("string");

      createdRunIds.push(body.audit.runId);
    });
  });

  it("POST /legal-verify runs the pipeline and returns a well-formed result + audit", async () => {
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    await withServer(async (base) => {
      const question = `${MARKER} Is a nationwide employee non-compete enforceable?`;
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      expect(res.status).toBe(200);
      const body = await readJson(res);

      // Top-level VerificationResult shape the web UI renders.
      expect(body.source).toBe("ai");
      expect(body.verdict).toBe("verified");
      expect(typeof body.verifiedAnswer).toBe("string");
      expect(Array.isArray(body.agents)).toBe(true);
      expect(body.agents).toHaveLength(4);
      expect(Array.isArray(body.citations)).toBe(true);
      expect(typeof body.confidence).toBe("number");

      // Audit block the UI uses to drive the ledger / replay affordances.
      expect(body.audit).toBeTruthy();
      expect(typeof body.audit.runId).toBe("string");
      expect(body.audit.persisted).toBe(true);
      expect(typeof body.audit.engineVersion).toBe("string");
      expect(typeof body.audit.inputHash).toBe("string");
      expect(typeof body.audit.outputHash).toBe("string");
      expect(body.audit.groundedCitationCount).toBe(2);
      expect(body.audit.thresholds).toBeTruthy();

      createdRunIds.push(body.audit.runId);
    });
  });

  it("POST /legal-verify (ai path) still returns 200 with audit.persisted=false when the ledger write fails", async () => {
    state.ledgerMode = "fail"; // recordRun returns null — best-effort write fails
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    await withServer(async (base) => {
      const question = `${MARKER} Ledger down non-compete?`;
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      // The response must NOT degrade just because the ledger couldn't be written.
      expect(res.status).toBe(200);
      const body = await readJson(res);

      // Full, well-formed VerificationResult from the live-model path.
      expect(body.source).toBe("ai");
      expect(body.verdict).toBe("verified");
      expect(typeof body.verifiedAnswer).toBe("string");
      expect(Array.isArray(body.agents)).toBe(true);
      expect(body.agents).toHaveLength(4);
      expect(Array.isArray(body.citations)).toBe(true);
      expect(typeof body.confidence).toBe("number");

      // Audit block is present and honestly reports the run was NOT persisted.
      expect(body.audit).toBeTruthy();
      expect(body.audit.persisted).toBe(false);
      expect(typeof body.audit.runId).toBe("string"); // manifest still has a runId
      expect(typeof body.audit.engineVersion).toBe("string");
      expect(typeof body.audit.inputHash).toBe("string");
      expect(typeof body.audit.outputHash).toBe("string");
      expect(body.audit.thresholds).toBeTruthy();

      // Nothing was written, so there is nothing to clean up. Prove it: the
      // ledger has no row for this runId.
      const oneRes = await fetch(`${base}/api/legal-verify/runs/${body.audit.runId}`);
      expect(oneRes.status).toBe(404);
    });
  });

  it("POST /legal-verify (curated path) still returns 200 with audit.persisted=false when the ledger write fails", async () => {
    state.ledgerMode = "fail"; // recordRun returns null
    state.modelMode = "throw"; // force the HYBRID curated fallback

    await withServer(async (base) => {
      const question = `${MARKER} Ledger down at-will termination?`;
      const res = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      expect(res.status).toBe(200);
      const body = await readJson(res);

      // Curated fallback result is intact.
      expect(body.source).toBe("curated");
      expect(typeof body.verdict).toBe("string");
      expect(typeof body.verifiedAnswer).toBe("string");
      expect(body.agents).toHaveLength(4);
      expect(Array.isArray(body.citations)).toBe(true);
      expect(typeof body.confidence).toBe("number");

      // Audit honestly reports the curated run was NOT persisted.
      expect(body.audit).toBeTruthy();
      expect(body.audit.persisted).toBe(false);
      expect(typeof body.audit.runId).toBe("string");
      expect(typeof body.audit.inputHash).toBe("string");

      const oneRes = await fetch(`${base}/api/legal-verify/runs/${body.audit.runId}`);
      expect(oneRes.status).toBe(404);
    });
  });

  it("GET /runs lists the ledger and GET /runs/:id returns the stored manifest", async () => {
    // Seed one run via the engine path so the ledger has a known row.
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    await withServer(async (base) => {
      const question = `${MARKER} Ledger listing non-compete?`;
      const runRes = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "California" }),
      });
      const runBody = await readJson(runRes);
      const runId: string = runBody.audit.runId;
      createdRunIds.push(runId);

      // List (admin-gated) — shape check.
      const listRes = await fetch(`${base}/api/legal-verify/runs?limit=50`);
      expect(listRes.status).toBe(200);
      const listBody = await readJson(listRes);
      expect(Array.isArray(listBody.runs)).toBe(true);
      expect(typeof listBody.engineVersion).toBe("string");
      expect(listBody.runs.some((r: any) => r.runId === runId)).toBe(true);

      // Fetch single (admin-gated) — shape check.
      const oneRes = await fetch(`${base}/api/legal-verify/runs/${runId}`);
      expect(oneRes.status).toBe(200);
      const oneBody = await readJson(oneRes);
      expect(oneBody.run).toBeTruthy();
      expect(oneBody.run.runId).toBe(runId);
      expect(oneBody.run.source).toBe("ai");
      expect(oneBody.run.verdict).toBe("verified");
    });
  });

  it("POST /replay/:id returns a STABLE diff when the grounded set reproduces", async () => {
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    await withServer(async (base) => {
      const question = `${MARKER} Replay stable via HTTP non-compete?`;
      const runRes = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      const runId: string = (await readJson(runRes)).audit.runId;
      createdRunIds.push(runId);

      // Replay returns the SAME grounded set → stable.
      verifyResponseQueue.length = 0;
      verifyResponseQueue.push(verifyJsonOriginal());

      const replayRes = await fetch(`${base}/api/legal-verify/replay/${runId}`, { method: "POST" });
      expect(replayRes.status).toBe(200);
      const body = await readJson(replayRes);

      expect(body.stable).toBe(true);
      expect(body.explanation).toBeTruthy();
      expect(Array.isArray(body.explanation.fields)).toBe(true);
      // Diff block the UI's stability comparison renders.
      expect(body.diff.verdictMatch).toBe(true);
      expect(body.diff.groundedCitationSetMatch).toBe(true);
      // original / replay summary columns.
      expect(body.original.runId).toBe(runId);
      expect(body.replay.verdict).toBe("verified");
      expect(body.replay.audit).toBeTruthy();
      if (body.replay.runId) createdRunIds.push(body.replay.runId);
    });
  });

  it("POST /replay/:id returns an UNSTABLE diff when the grounded set diverges", async () => {
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    await withServer(async (base) => {
      const question = `${MARKER} Replay unstable via HTTP non-compete?`;
      const runRes = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      const runId: string = (await readJson(runRes)).audit.runId;
      createdRunIds.push(runId);

      // Replay drops Ryan and adds an ungrounded statute → set diverges.
      verifyResponseQueue.length = 0;
      verifyResponseQueue.push(verifyJsonDivergentGrounding());

      const replayRes = await fetch(`${base}/api/legal-verify/replay/${runId}`, { method: "POST" });
      expect(replayRes.status).toBe(200);
      const body = await readJson(replayRes);

      expect(body.stable).toBe(false);
      expect(body.diff.verdictMatch).toBe(true); // verdict held…
      expect(body.diff.groundedCitationSetMatch).toBe(false); // …but the set diverged
      expect(body.original.groundedCitationCount).toBe(2);
      expect(body.replay.groundedCitationCount).toBe(1);
      if (body.replay.runId) createdRunIds.push(body.replay.runId);
    });
  });

  it("POST /replay/:id still returns 200 with a well-formed diff when the replay's ledger write fails", async () => {
    // Seed a real original run first (ledger healthy), so there is something to
    // replay against.
    verifyResponseQueue.length = 0;
    verifyResponseQueue.push(verifyJsonOriginal());

    await withServer(async (base) => {
      const question = `${MARKER} Replay ledger-down via HTTP non-compete?`;
      const runRes = await fetch(`${base}/api/legal-verify`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
      });
      const runId: string = (await readJson(runRes)).audit.runId;
      createdRunIds.push(runId);

      // Replay reproduces the same grounded set (would be STABLE), but the
      // ledger write for the replay run now fails (recordRun returns null).
      verifyResponseQueue.length = 0;
      verifyResponseQueue.push(verifyJsonOriginal());
      state.ledgerMode = "fail"; // best-effort replay persistence fails

      const replayRes = await fetch(`${base}/api/legal-verify/replay/${runId}`, { method: "POST" });
      // The replay response must NOT degrade just because the replay run could
      // not be persisted — this is the same resilience guarantee as the run path.
      expect(replayRes.status).toBe(200);
      const body = await readJson(replayRes);

      // Stability diff is fully computed from the in-memory replay manifest, so
      // it is well-formed even though nothing was written.
      expect(body.stable).toBe(true);
      expect(body.explanation).toBeTruthy();
      expect(Array.isArray(body.explanation.fields)).toBe(true);
      expect(body.diff.verdictMatch).toBe(true);
      expect(body.diff.groundedCitationSetMatch).toBe(true);

      // Original summary still references the persisted original run.
      expect(body.original.runId).toBe(runId);
      expect(body.replay.verdict).toBe("verified");

      // The replay summary honestly reports it was NOT persisted: a runId is
      // still present (the unwritten manifest's id), but persisted is false and
      // the nested audit agrees.
      expect(body.replay.persisted).toBe(false);
      expect(typeof body.replay.runId).toBe("string");
      expect(body.replay.audit).toBeTruthy();
      expect(body.replay.audit.persisted).toBe(false);

      // Nothing was written for the replay, so the ledger has no row for it.
      const oneRes = await fetch(`${base}/api/legal-verify/runs/${body.replay.runId}`);
      expect(oneRes.status).toBe(404);
    });
  });

  it("POST /replay/:id returns 404 for an unknown run id", async () => {
    await withServer(async (base) => {
      const res = await fetch(`${base}/api/legal-verify/replay/does-not-exist`, { method: "POST" });
      expect(res.status).toBe(404);
      const body = await readJson(res);
      expect(typeof body.error).toBe("string");
    });
  });

  // ── Admin auth boundary ──────────────────────────────────────────────────
  // The ledger listing, single-run fetch, and replay routes are all gated by
  // requireClerkAdmin (signed-in AND email on the @workspace/admin-emails
  // allowlist). These tests vary the stubbed Clerk identity to assert the gate
  // rejects the unauthenticated (401) and signed-in non-admin (403) cases and
  // admits an allowlisted admin — so a regression that loosens the gate and
  // exposes stored legal runs fails loudly here.
  describe("admin auth boundary", () => {
    it("GET /runs returns 401 when unauthenticated", async () => {
      h.authState.userId = null;
      h.authState.email = null;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs`);
        expect(res.status).toBe(401);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
      });
    });

    it("GET /runs returns 403 for a signed-in non-admin", async () => {
      h.authState.userId = "test-user-non-admin";
      h.authState.email = NON_ADMIN_EMAIL;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs`);
        expect(res.status).toBe(403);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
      });
    });

    it("GET /runs succeeds for an allowlisted admin", async () => {
      // beforeEach already set an allowlisted admin identity.
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs?limit=1`);
        expect(res.status).toBe(200);
        const body = await readJson(res);
        expect(Array.isArray(body.runs)).toBe(true);
      });
    });

    // mfa-evidence (readiness.ts): the admin gate also requires Clerk's own
    // twoFactorEnabled flag, checked live on every request — not just an
    // allowlisted email. An allowlisted admin who has NOT enrolled MFA (TOTP or
    // backup codes) must still be rejected with a distinguishable 403.
    it("GET /runs returns 403 with code=mfa_required for an allowlisted admin without MFA enrolled", async () => {
      h.authState.mfaEnabled = false;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs`);
        expect(res.status).toBe(403);
        const body = await readJson(res);
        expect(body.code).toBe("mfa_required");
        expect(typeof body.error).toBe("string");
      });
    });

    it("GET /runs/:id returns 401 when unauthenticated", async () => {
      h.authState.userId = null;
      h.authState.email = null;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs/does-not-exist`);
        expect(res.status).toBe(401);
      });
    });

    it("GET /runs/:id returns 403 for a signed-in non-admin", async () => {
      h.authState.userId = "test-user-non-admin";
      h.authState.email = NON_ADMIN_EMAIL;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs/does-not-exist`);
        expect(res.status).toBe(403);
      });
    });

    it("GET /runs/:id passes the gate for an allowlisted admin (404 for unknown id)", async () => {
      // 404 (not 401/403) proves the admin gate was cleared before the lookup.
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/runs/does-not-exist`);
        expect(res.status).toBe(404);
      });
    });

    it("POST /replay/:id returns 401 when unauthenticated", async () => {
      h.authState.userId = null;
      h.authState.email = null;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/replay/does-not-exist`, { method: "POST" });
        expect(res.status).toBe(401);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
      });
    });

    it("POST /replay/:id returns 403 for a signed-in non-admin", async () => {
      h.authState.userId = "test-user-non-admin";
      h.authState.email = NON_ADMIN_EMAIL;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/replay/does-not-exist`, { method: "POST" });
        expect(res.status).toBe(403);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
      });
    });

    it("POST /replay/:id passes the gate for an allowlisted admin (404 for unknown id)", async () => {
      // 404 (not 401/403) proves the admin gate was cleared before the lookup.
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/replay/does-not-exist`, { method: "POST" });
        expect(res.status).toBe(404);
      });
    });
  });

  // ── GET /audit-pack — auth gate and envelope ─────────────────────────────
  // The audit-pack download endpoint must reject unauthenticated callers (401)
  // and signed-in non-admins (403), and for an allowlisted admin it must return
  // a valid .zip whose embedded compliance-audit-pack.json has the documented
  // envelope shape (format, formatVersion, scheme with all four commitment
  // fields) and whose runs are ordered genesis→head (consecutive
  // runs[i].bundle.prevRoot === runs[i-1].bundle.root).
  describe("GET /audit-pack", () => {
    it("returns 401 when unauthenticated", async () => {
      h.authState.userId = null;
      h.authState.email = null;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/audit-pack`);
        expect(res.status).toBe(401);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
      });
    });

    it("returns 403 for a signed-in non-admin", async () => {
      h.authState.userId = "test-user-non-admin";
      h.authState.email = NON_ADMIN_EMAIL;
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/audit-pack`);
        expect(res.status).toBe(403);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
      });
    });

    it("returns 200 zip with correct envelope and chain contiguity for allowlisted admin", async () => {
      // Seed two runs within this test so the pack has at least two entries with
      // bundles. Each POST /legal-verify call pops one item from verifyResponseQueue.
      verifyResponseQueue.push(verifyJsonOriginal(), verifyJsonOriginal());

      await withServer(async (base) => {
        // Seed 2 runs. The beforeEach model state (mode "ok", draftResponseJson set)
        // is already in place; each POST consumes one verify-queue entry.
        const seedQuestions = [
          `${MARKER} audit-pack: Is a nationwide non-compete enforceable? (seed-0)`,
          `${MARKER} audit-pack: Can an at-will employee sue for wrongful discharge? (seed-1)`,
        ];
        for (const question of seedQuestions) {
          const r = await fetch(`${base}/api/legal-verify`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ question, jurisdiction: "United States (federal + state)" }),
          });
          expect(r.status).toBe(200);
          const b = await readJson(r);
          // Track for afterAll cleanup.
          if (b.audit?.runId) createdRunIds.push(b.audit.runId);
        }

        // ── Fetch the audit pack as an admin ──────────────────────────────
        const res = await fetch(`${base}/api/legal-verify/audit-pack`);
        expect(res.status).toBe(200);
        expect(res.headers.get("content-type")).toMatch(/application\/zip/);

        // X-Audit-Pack-Run-Count must be a non-negative integer and match the
        // actual run count embedded in the JSON (the two sources must agree).
        const runCountHeader = Number(res.headers.get("x-audit-pack-run-count"));
        expect(Number.isFinite(runCountHeader)).toBe(true);
        expect(runCountHeader).toBeGreaterThanOrEqual(2);

        // ── Parse the archive and extract the pack JSON ───────────────────
        const buf = Buffer.from(await res.arrayBuffer());
        // A valid STORE-method zip starts with a local file header magic.
        expect(buf.readUInt32LE(0)).toBe(0x04034b50);
        const entries = readStoreZip(buf);
        expect(entries.has("compliance-audit-pack.json")).toBe(true);

        const pack = JSON.parse(entries.get("compliance-audit-pack.json")!.toString("utf8"));

        // ── Envelope shape ────────────────────────────────────────────────
        expect(pack.format).toBe("verified-legal-ai/compliance-audit-pack");
        expect(pack.formatVersion).toBe("1");
        expect(typeof pack.exportedAt).toBe("string");
        expect(typeof pack.engineVersion).toBe("string");
        expect(typeof pack.runCount).toBe("number");
        expect(Array.isArray(pack.runs)).toBe(true);
        // The header and the embedded count must agree.
        expect(pack.runCount).toBe(pack.runs.length);
        expect(pack.runCount).toBe(runCountHeader);
        expect(pack.runCount).toBeGreaterThanOrEqual(2);

        // ── Commitment scheme block ───────────────────────────────────────
        const { scheme } = pack;
        expect(scheme).toBeTruthy();
        expect(typeof scheme.leafPrefix).toBe("string");
        expect(scheme.leafPrefix.length).toBeGreaterThan(0);
        expect(typeof scheme.nodePrefix).toBe("string");
        expect(scheme.nodePrefix.length).toBeGreaterThan(0);
        expect(typeof scheme.chainPrefix).toBe("string");
        expect(scheme.chainPrefix.length).toBeGreaterThan(0);
        // The genesis sentinel must be present so the verifier never hardcodes it.
        expect(typeof scheme.genesis).toBe("string");
        expect(scheme.genesis.length).toBeGreaterThan(0);

        // ── Per-run bundle structure ──────────────────────────────────────
        for (const run of pack.runs) {
          expect(typeof run.runId).toBe("string");
          expect(typeof run.source).toBe("string");
          expect(run.bundle).toBeTruthy();
          expect(typeof run.bundle.root).toBe("string");
          expect(run.bundle.root).toHaveLength(64); // sha256 hex
          // prevRoot is either null (genesis) or a 64-hex sha256.
          expect(run.bundle.prevRoot === null || (typeof run.bundle.prevRoot === "string" && run.bundle.prevRoot.length === 64)).toBe(true);
          expect(Array.isArray(run.bundle.leaves)).toBe(true);
          expect(run.bundle.leaves.length).toBeGreaterThan(0);
        }

        // ── Chain contiguity: genesis→head (oldest-first) order ──────────
        // For every consecutive pair, the later run's prevRoot must equal the
        // earlier run's root. This confirms the pack was NOT reordered and no
        // runs were silently inserted or removed between what was exported.
        const { runs } = pack;
        for (let i = 1; i < runs.length; i++) {
          expect(runs[i].bundle.prevRoot).toBe(runs[i - 1].bundle.root);
        }
      });
    });

    // ── Size-cap tests ────────────────────────────────────────────────────────
    // These guard against regressions that silently ignore or raise the cap —
    // an oversized pack could be too large for auditors to download reliably.

    it("honours limit=1: pack contains at most 1 run", async () => {
      // Seed one run so the DB has at least one bundled entry to pull.
      verifyResponseQueue.push(verifyJsonOriginal());
      await withServer(async (base) => {
        const seed = await fetch(`${base}/api/legal-verify`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            question: `${MARKER} audit-pack limit=1 cap test`,
            jurisdiction: "United States (federal + state)",
          }),
        });
        expect(seed.status).toBe(200);
        const seedBody = await readJson(seed);
        if (seedBody.audit?.runId) createdRunIds.push(seedBody.audit.runId);

        // Fetch with limit=1 — even if the DB has many rows, the pack must
        // contain exactly 1 run (the cap is enforced end-to-end).
        const res = await fetch(`${base}/api/legal-verify/audit-pack?limit=1`);
        expect(res.status).toBe(200);

        const buf = Buffer.from(await res.arrayBuffer());
        const entries = readStoreZip(buf);
        const pack = JSON.parse(entries.get("compliance-audit-pack.json")!.toString("utf8"));

        expect(Array.isArray(pack.runs)).toBe(true);
        expect(pack.runs.length).toBeGreaterThanOrEqual(1);
        expect(pack.runs.length).toBeLessThanOrEqual(1);
        // The header must agree with the embedded count.
        expect(Number(res.headers.get("x-audit-pack-run-count"))).toBe(pack.runs.length);
      });
    });

    it("clamps a negative limit to ≥1: pack is non-empty when runs exist", async () => {
      // Seed one run so there is at least one bundled entry to pull.
      verifyResponseQueue.push(verifyJsonOriginal());
      await withServer(async (base) => {
        const seed = await fetch(`${base}/api/legal-verify`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            question: `${MARKER} audit-pack negative-limit clamp test`,
            jurisdiction: "United States (federal + state)",
          }),
        });
        expect(seed.status).toBe(200);
        const seedBody = await readJson(seed);
        if (seedBody.audit?.runId) createdRunIds.push(seedBody.audit.runId);

        // limit=-5: parseInt returns -5 (truthy, bypasses the || 100 fallback),
        // so listRunsWithBundles receives -5 and its Math.max(1, …) floor clamps
        // it to 1. The pack must never be empty when bundled runs exist.
        const res = await fetch(`${base}/api/legal-verify/audit-pack?limit=-5`);
        expect(res.status).toBe(200);

        const buf = Buffer.from(await res.arrayBuffer());
        const entries = readStoreZip(buf);
        const pack = JSON.parse(entries.get("compliance-audit-pack.json")!.toString("utf8"));

        expect(Array.isArray(pack.runs)).toBe(true);
        // Minimum floor of 1 was applied — the endpoint did not return 0 runs.
        expect(pack.runs.length).toBeGreaterThanOrEqual(1);
        // With limit clamped to 1, the pack is also bounded above.
        expect(pack.runs.length).toBeLessThanOrEqual(1);
        expect(Number(res.headers.get("x-audit-pack-run-count"))).toBe(pack.runs.length);
      });
    });

    it("returns 500 with a JSON error field when the DB read throws", async () => {
      // Simulate a transient DB outage on listRunsWithBundles. The route's
      // catch block must serialise the failure as JSON (not a raw 500 HTML
      // page) so callers can inspect the error surface programmatically.
      state.listRunsMode = "throw";
      await withServer(async (base) => {
        const res = await fetch(`${base}/api/legal-verify/audit-pack`);
        expect(res.status).toBe(500);
        const body = await readJson(res);
        expect(typeof body.error).toBe("string");
        expect(body.error.length).toBeGreaterThan(0);
      });
    });
  });
});
