// ─── Document Assist — local-model (Ollama/LM Studio) wiring test ────────────
//
// The task this test proves out: "AI_PROVIDER_DEFAULT=local" routes the
// document-assist AI Draft feature to a local OpenAI-compatible model server
// instead of the hosted OpenAI proxy, and the request/response plumbing
// (endpoint resolution, body adaptation, JSON-mode fallback, timeout budget)
// actually works — not just typechecks.
//
// This environment cannot run a real Ollama/LM Studio process (no GPU, and
// pulling a model binary hits the sandbox's disk quota), so instead of a
// real LLM this spins up a tiny real HTTP server that speaks the same
// OpenAI-compatible `/v1/chat/completions` contract and can be told to
// reproduce the two documented local-server quirks:
//   1. reject `response_format: {type:"json_object"}` outright (older
//      llama.cpp-based servers) — the route must retry once without it.
//   2. wrap its JSON answer in a markdown code fence with leading prose
//      (a common local-model habit despite "return ONLY JSON" instructions)
//      — the route must still parse a usable draft.
// This exercises real HTTP calls end-to-end through document-assist.ts,
// resolveOpenAICompatEndpoint(), adaptChatBodyForEndpoint(),
// withoutJsonMode(), and extractJsonObject() — every piece of the local-model
// wiring except the model's own reasoning quality.
//
// Runs in the disposable PostgreSQL harness: authorization and inference
// recording must now succeed before a model draft can be delivered.

import { describe, it, expect, afterEach, beforeAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { createHash } from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { governorTestPreflight, assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
let db: (typeof import("@workspace/db"))["db"];
let auditLogsTable: (typeof import("@workspace/db"))["auditLogsTable"];
let documentAssistRouter: (typeof import("./document-assist.js"))["default"];
let generateToken: (typeof import("../middleware/security.js"))["generateToken"];
beforeAll(async () => {
  await governorTestPreflight();
  const database = await import("@workspace/db");
  await assertGovernorTestDatabase(database.pool);
  ({ db, auditLogsTable } = database);
  ({ generateToken } = await import("../middleware/security.js"));
  ({ default: documentAssistRouter } = await import("./document-assist.js"));
});
const authHeaders = () => ({
  "Content-Type": "application/json", Authorization: `Bearer ${generateToken("synthetic-document@example.test", false)}`,
});

type MockMode = "ok" | "reject-json-mode" | "fenced-with-preamble" | "always-error" | "missing-draft-field" | "never-respond";

function startMockLocalModel(mode: MockMode): Promise<{ url: string; close: () => Promise<void>; requestBodies: any[] }> {
  const requestBodies: any[] = [];
  const draftPayload = {
    draft: "The licensee will perform Phase 1 pre-decommissioning activities in accordance with 10 CFR 50.82(a)(4)(i).",
    confidence: "medium",
    dataUsed: ["Facility name"],
    missingData: ["shutdown date"],
    inferenceEvidence: { mathematicalVerification: "VERIFIED", auditPersistence: "RECORDED" },
  };

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      let parsedBody: any = {};
      try { parsedBody = JSON.parse(raw || "{}"); } catch { /* ignore */ }
      requestBodies.push(parsedBody);

      if (mode === "always-error") {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("internal model error");
        return;
      }

      if (mode === "never-respond") {
        // Deliberately never call res.end() — simulates a genuinely slow
        // local model that hasn't finished generating within the timeout
        // budget. The client-side AbortController in fetchWithTimeout is
        // what ends this, not the mock server.
        return;
      }

      if (mode === "reject-json-mode" && parsedBody.response_format) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end('{"error":"response_format is not supported by this server"}');
        return;
      }

      const contentString = mode === "fenced-with-preamble"
        ? `Sure, here is the draft you asked for:\n\n\`\`\`json\n${JSON.stringify(draftPayload)}\n\`\`\`\n`
        : mode === "missing-draft-field"
        ? JSON.stringify({ confidence: "medium" })
        : JSON.stringify(draftPayload);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        model: "reported-local-model",
        choices: [{ message: { content: contentString } }],
      }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}/v1`,
        requestBodies,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

async function withDocumentAssistApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  // resolveOpenAICompatEndpoint() reads process.env at request time (not at
  // import time), so the router can be reused across tests as long as the
  // env vars are set before each request is made.
  const app = express();
  app.use(express.json());
  app.use("/api", documentAssistRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

const ORIGINAL_ENV = { ...process.env };

function setLocalEnv(baseUrl: string) {
  process.env.AI_PROVIDER_DEFAULT = "local";
  process.env.AI_LOCAL_BASE_URL = baseUrl;
  process.env.AI_LOCAL_API_KEY = "ollama";
  process.env.AI_LOCAL_MODEL = "llama3.1";
}

describe("document-assist against a local OpenAI-compat model server", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("drafts successfully against a well-behaved local server (Ollama happy path)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withDocumentAssistApp(async (base) => {
        const res = await fetch(`${base}/api/document-assist`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            documentType: "psdar",
            sectionId: "phase1Activities",
            fieldLabel: "Phase 1 Activities",
          }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.draft).toContain("10 CFR 50.82");
        expect(json.confidence).toBe("medium");
        expect(json.inferenceEvidence).toMatchObject({
          configuredProvider: "local", modelIdentity: "UNMEASURED",
          modelLabelAgreement: "DIFFERENT", mathematicalVerification: "NOT_PERFORMED",
          authority: "ADVISORY_DRAFT_ONLY",
        });
        expect(json.inferenceEvidence.attempts[0].requestSha256).toBe(
          createHash("sha256").update(JSON.stringify(mock.requestBodies[0])).digest("hex"));
        expect(json.inferenceEvidence.draftSha256).toBe(
          createHash("sha256").update(json.draft).digest("hex"));
        expect(["RECORDED", "UNAVAILABLE", "OUTCOME_UNKNOWN"]).toContain(json.inferenceEvidence.auditPersistence);
        if (process.env.EPHEMERAL_DATABASE_TESTS === "1") {
          expect(json.inferenceEvidence.auditPersistence).toBe("RECORDED");
          const [saved] = await db.select({ metadata: auditLogsTable.metadata }).from(auditLogsTable)
            .where(eq(auditLogsTable.eventType, "ai_document_draft"))
            .orderBy(desc(auditLogsTable.id)).limit(1);
          const observation = (saved?.metadata as Record<string, any>)?.inferenceObservation;
          expect(observation?.observationSha256).toBe(json.inferenceEvidence.observationSha256);
          expect(observation?.attempts[0].requestSha256).toBe(json.inferenceEvidence.attempts[0].requestSha256);
          expect(JSON.stringify(observation)).not.toContain(json.draft);
        }
      });
      // Confirm the request actually left for the LOCAL endpoint, not a hosted one.
      expect(mock.requestBodies.length).toBe(1);
      expect(mock.requestBodies[0].model).toBe("llama3.1");
      // adaptChatBodyForEndpoint must have rewritten the token-limit field.
      expect(mock.requestBodies[0].max_tokens).toBe(1200);
      expect(mock.requestBodies[0].max_completion_tokens).toBeUndefined();
    } finally {
      await mock.close();
    }
  });

  it("retries without JSON mode when the local server rejects response_format", async () => {
    const mock = await startMockLocalModel("reject-json-mode");
    setLocalEnv(mock.url);
    try {
      await withDocumentAssistApp(async (base) => {
        const res = await fetch(`${base}/api/document-assist`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            documentType: "psdar",
            sectionId: "phase1Activities",
            fieldLabel: "Phase 1 Activities",
          }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.draft).toContain("10 CFR 50.82");
        expect(json.inferenceEvidence.attempts.map((a: { jsonModeRequested: boolean }) => a.jsonModeRequested))
          .toEqual([true, false]);
      });
      // First call included response_format and was rejected; second call
      // (the retry) must have dropped it.
      expect(mock.requestBodies.length).toBe(2);
      expect(mock.requestBodies[0].response_format).toEqual({ type: "json_object" });
      expect(mock.requestBodies[1].response_format).toBeUndefined();
    } finally {
      await mock.close();
    }
  });

  it("recovers JSON wrapped in a markdown fence with preamble text", async () => {
    const mock = await startMockLocalModel("fenced-with-preamble");
    setLocalEnv(mock.url);
    try {
      await withDocumentAssistApp(async (base) => {
        const res = await fetch(`${base}/api/document-assist`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            documentType: "psdar",
            sectionId: "phase1Activities",
            fieldLabel: "Phase 1 Activities",
          }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.draft).toContain("10 CFR 50.82");
        expect(json.confidence).toBe("medium");
        expect(json.dataUsed).toEqual(["Facility name"]);
      });
    } finally {
      await mock.close();
    }
  });

  it("returns a clean 502 when the model's JSON is missing the required draft field", async () => {
    const mock = await startMockLocalModel("missing-draft-field");
    setLocalEnv(mock.url);
    try {
      await withDocumentAssistApp(async (base) => {
        const res = await fetch(`${base}/api/document-assist`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            documentType: "psdar",
            sectionId: "phase1Activities",
            fieldLabel: "Phase 1 Activities",
          }),
        });
        expect(res.status).toBe(502);
      });
    } finally {
      await mock.close();
    }
  });

  it("returns a 504 with a local-model-speed explanation when the local server never responds", async () => {
    // This test intentionally waits for AI_LOCAL_TIMEOUT_MS (200 ms) + server + app startup.
    const mock = await startMockLocalModel("never-respond");
    setLocalEnv(mock.url);
    // AI_LOCAL_TIMEOUT_MS lets this test exercise the real 504 timeout path
    // (the production default is 120s, far too slow for a test) without
    // faking fetchWithTimeout.
    process.env.AI_LOCAL_TIMEOUT_MS = "200";
    try {
      await withDocumentAssistApp(async (base) => {
        const res = await fetch(`${base}/api/document-assist`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            documentType: "psdar",
            sectionId: "phase1Activities",
            fieldLabel: "Phase 1 Activities",
          }),
        });
        expect(res.status).toBe(504);
        const json = await res.json() as any;
        expect(json.localModel).toBe(true);
        expect(json.error.toLowerCase()).toContain("local model");
      });
    } finally {
      await mock.close();
    }
  }, 60_000);

  it("returns a clean 502 (not a hang or crash) when the local server errors outright", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withDocumentAssistApp(async (base) => {
        const res = await fetch(`${base}/api/document-assist`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify({
            documentType: "psdar",
            sectionId: "phase1Activities",
            fieldLabel: "Phase 1 Activities",
          }),
        });
        expect(res.status).toBe(502);
      });
    } finally {
      await mock.close();
    }
  });
});
