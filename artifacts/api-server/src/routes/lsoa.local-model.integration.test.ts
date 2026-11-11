// ─── LSOA — local-model protocol & resolveOpenAICompatEndpoint wiring test ─────
//
// Verifies three things:
//
//   1. LOCAL AGENT PROTOCOL: POST /lsoa/chat with a `localResponse` in the body
//      (the primary offline use case — the desktop agent runs local AI and
//      provides the response to the API for CRTA sealing) returns 200.
//
//   2. CLOUD FALLBACK GATE: When cloud_fallback_enabled=false and no localResponse
//      is provided, the API returns 422 (not 500, not a silent cloud escape).
//
//   3. RESOLVER UNIT: resolveOpenAICompatEndpoint() routes to Ollama when
//      AI_PROVIDER_DEFAULT=local — no cloud key required.
//
// DB, auth, and lsoa-seal are mocked so no real database or Clerk JWT is needed.
//
// NOTE: vi.mock factories are hoisted and run in an isolated scope where test-file
// variables are NOT accessible. Use vi.fn() (no impl) in the factory and set up
// mockImplementation in beforeEach, which runs in the normal test scope.

import { describe, it, expect, afterEach, vi, beforeEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
import { resolveOpenAICompatEndpoint } from "../lib/localAiConfig.js";

// ─── Mock declarations — factories use vi.fn() only (no variable references) ──

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn() },
  db: {},
}));

vi.mock("../middleware/security.js", () => ({
  requireAuth:        (_req: unknown, _res: unknown, next: () => void) => next(),
  requireAdmin:       (_req: unknown, _res: unknown, next: () => void) => next(),
  verifyToken:        (_req: unknown, _res: unknown, next: () => void) => next(),
  requireActionToken: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("@clerk/express", () => ({
  getAuth:         () => ({ userId: "test-user", sessionId: "clerk-sess" }),
  requireAuth:     (_req: unknown, _res: unknown, next: () => void) => next(),
  clerkMiddleware: () => (_req: unknown, _res: unknown, next: () => void) => next(),
}));

vi.mock("../lib/mailer.js", () => ({ sendMail: vi.fn() }));

vi.mock("./lsoa-seal.js", async () => {
  const crypto = await import("node:crypto");
  return {
    buildPreSeal: () => ({ preSealHash: "a".repeat(64), chainHash: "b".repeat(64) }),
    verifyLink: () => true,
    sha256: (s: string) => crypto.createHash("sha256").update(s).digest("hex"),
  };
});

// ─── Import router AFTER mock declarations ────────────────────────────────────

import { pool } from "@workspace/db";
import lsoaRouter from "./lsoa.js";

// ─── Shared test state (accessible in beforeEach scope) ───────────────────────

type SessionRow = {
  session_id: string;
  cloud_fallback_enabled: boolean;
  model_name: string;
  model_provider: string;
  model_endpoint: string;
};

function makeSession(overrides: Partial<SessionRow> = {}): SessionRow {
  return {
    session_id: "test-sess-001",
    cloud_fallback_enabled: true,
    model_name: "local",
    model_provider: "local",
    model_endpoint: "http://127.0.0.1:11434",
    ...overrides,
  };
}

function setupPoolMock(sessionRow: SessionRow) {
  vi.mocked(pool.query).mockImplementation((sql: unknown) => {
    const q = (typeof sql === "string" ? sql : "").trim().toUpperCase();

    // SELECT from lsoa_sessions → return the session row
    if (q.includes("LSOA_SESSIONS") && q.startsWith("SELECT")) {
      return Promise.resolve({ rows: [sessionRow], rowCount: 1 }) as never;
    }
    // getLastChainHash: SELECT from lsoa_audit_chain ORDER BY
    if (q.includes("LSOA_AUDIT_CHAIN") && q.includes("ORDER BY")) {
      return Promise.resolve({ rows: [{ chain_hash: "aabbcc", chain_seq: 0 }], rowCount: 1 }) as never;
    }
    // All other queries (CREATE TABLE, INSERT, UPDATE, ALTER)
    return Promise.resolve({ rows: [], rowCount: 1 }) as never;
  });
}

const ORIGINAL_ENV = { ...process.env };
let governedRuntimeTempDir = "";

beforeEach(() => {
  // Default: session with cloud_fallback_enabled: true
  setupPoolMock(makeSession());
  governedRuntimeTempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lsoa-governed-runtime-"));
  process.env.GOVERNED_NUCLEUS_STATE_DIR = path.join(governedRuntimeTempDir, "state");
  process.env.GOVERNED_NUCLEUS_ANCHOR_DIR = path.join(governedRuntimeTempDir, "anchor");
  process.env.NUCLEUS_CODEBOOK_PATH = path.join(governedRuntimeTempDir, "codebook.json");
  delete process.env.GOVERNED_NUCLEUS_RTOS_RECORD;
});

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
  fs.rmSync(governedRuntimeTempDir, { recursive: true, force: true });
  vi.clearAllMocks();
});

// ─── App factory ─────────────────────────────────────────────────────────────

async function withApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", lsoaRouter);
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// ─── Test 1: Local agent protocol (localResponse provided) ───────────────────
//
// The primary LSOA offline use case: the desktop agent runs its local model
// and sends the result to the API for CRTA-sealed audit recording.

describe("LSOA /lsoa/chat — local agent protocol (localResponse provided)", () => {

  it("returns 200 and a sealed audit record when the agent provides localResponse", async () => {
    await withApp(async (base) => {
      const res = await fetch(`${base}/api/lsoa/chat`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lsoa-session-id": "test-sess-001",
        },
        body: JSON.stringify({
          instruction: "Run ALARA dose budget for survey unit SU-7",
          // Desktop agent ran its local model and provides the response for sealing
          localResponse: "ALARA analysis complete. Estimated dose: 45 mrem. Recommend 4 h shift limit per NUREG-1575 §5.5.3.",
          modelName: "llama3.2:3b",
          modelProvider: "local",
        }),
      });

      const json = await res.json() as {
        ok?: boolean;
        response?: string;
        error?: string;
        audit?: { chainHash: string; chainSeq: number; preSealHash: string; sealedAt: string };
      };
      if (res.status !== 200) console.error("[TEST] Non-200 body:", json);

      expect(res.status).toBe(200);
      expect(json.ok).toBe(true);
      expect(json.response).toContain("ALARA analysis");
      // Sealed evidence fields
      expect(typeof json.audit?.chainHash).toBe("string");
      expect(json.audit?.chainHash.length).toBeGreaterThan(0);
      expect(json.audit?.preSealHash).toBe("a".repeat(64));
    });
  });

  it("returns 400 when instruction is missing", async () => {
    await withApp(async (base) => {
      const res = await fetch(`${base}/api/lsoa/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-lsoa-session-id": "test-sess-001" },
        body: JSON.stringify({ localResponse: "some response" }),
      });
      expect(res.status).toBe(400);
    });
  });

  it("returns 400 when x-lsoa-session-id header is missing", async () => {
    await withApp(async (base) => {
      const res = await fetch(`${base}/api/lsoa/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: "run scan", localResponse: "result" }),
      });
      expect(res.status).toBe(400);
    });
  });
});

// ─── Test 2: Cloud fallback gate (offline safety boundary) ───────────────────

describe("LSOA /lsoa/chat — cloud fallback gate (offline safety boundary)", () => {

  it("returns 422 when cloud_fallback_enabled=false and no localResponse is provided", async () => {
    // Override pool mock for this test: session has cloud_fallback_enabled: false
    setupPoolMock(makeSession({ cloud_fallback_enabled: false }));

    await withApp(async (base) => {
      const res = await fetch(`${base}/api/lsoa/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-lsoa-session-id": "test-sess-001" },
        // No localResponse — agent did not provide a result
        body: JSON.stringify({ instruction: "run nuclear dose calculation" }),
      });

      const json = await res.json() as { error: string; hint?: string };
      if (res.status !== 422) console.error("[TEST] Expected 422, body:", json);
      expect(res.status).toBe(422);
      // Error must reference cloud fallback being disabled — not a generic 500
      expect(json.error).toContain("cloud fallback is disabled");
      expect(typeof json.hint).toBe("string");
    });
  });
});

// ─── Test 3: Governed local compression ──────────────────────────────────────
// Compression may only run against the local Hub, under the active approved
// codebook fingerprint, with cloud fallback disabled for the LSOA session.

describe("LSOA /lsoa/compression — governed local-only codec workflow", () => {
  it("binds the actual native controller to authenticated Hub compression and rejects approval replay", async () => {
    let sessionId = "", credentialHash = "";
    const claims = new Set<string>();
    vi.mocked(pool.query).mockImplementation((sql: unknown, values?: unknown[]) => {
      const q = String(sql).trim().toUpperCase();
      if (q.startsWith("INSERT INTO LSOA_SESSIONS")) sessionId = String(values?.[0]);
      if (q.startsWith("INSERT INTO LSOA_SESSION_RELAY_CREDENTIALS")) {
        credentialHash = String(values?.[1]);
        return Promise.resolve({ rows: [{ session_id: sessionId }], rowCount: 1 }) as never;
      }
      if (q.includes("C.CREDENTIAL_HASH")) {
        const match = values?.[0] === sessionId && values?.[1] === credentialHash;
        return Promise.resolve({ rows: match ? [{ session_id: sessionId }] : [], rowCount: match ? 1 : 0 }) as never;
      }
      if (q.startsWith("SELECT") && q.includes("LSOA_SESSIONS"))
        return Promise.resolve({ rows: [makeSession({ session_id: sessionId, cloud_fallback_enabled: false })], rowCount: 1 }) as never;
      if (q.includes("LSOA_AUDIT_CHAIN") && q.includes("ORDER BY"))
        return Promise.resolve({ rows: [], rowCount: 0 }) as never;
      if (q.startsWith("INSERT INTO LSOA_AUDIT_CHAIN")) {
        const id = String(values?.[2]);
        if (claims.has(id)) return Promise.reject(Object.assign(new Error("duplicate"), { code: "23505" })) as never;
        claims.add(id);
      }
      return Promise.resolve({ rows: [], rowCount: 1 }) as never;
    });
    await withApp(async base => {
      const require = createRequire(import.meta.url);
      const { NucleusIngress } = require("../../../../desktop/lsoa-agent/dist/nucleus-ingress.js");
      const requests: Array<{ url: string; init?: RequestInit }> = [];
      const ingress = new NucleusIngress(path.join(governedRuntimeTempDir, "native"), async (url: string, init: RequestInit) => {
        requests.push({ url, init }); return fetch(url, init);
      });
      await ingress.configure({ localHubUrl: `${base}/api`, guiUrl: `${base}/` });
      await ingress.connect();
      const data = "Inside-governance explicit source. ".repeat(100);
      const source = await ingress.pointText(data);
      const completed = await ingress.run(source.sourceId);
      expect(completed.phase).toBe("completed");
      expect(completed.hubReceipt).toMatchObject({ actionId: source.sourceId, roundTripVerified: true, receiverAccepted: false, productionReady: false });
      expect(source.sourceHash).toBe(crypto.createHash("sha256").update(data).digest("hex"));
      const submitted = requests.find(request => request.url.endsWith("/encode"))!;
      const replay = await fetch(submitted.url, submitted.init);
      expect(replay.status).toBe(409);
      const invalidHeaders = new Headers(submitted.init?.headers);
      invalidHeaders.set("Authorization", `Bearer ${"z".repeat(43)}`);
      const invalidCredential = await fetch(submitted.url, { ...submitted.init, headers: invalidHeaders });
      expect(invalidCredential.status).toBe(401);
      const absentCredential = await fetch(submitted.url, { ...submitted.init,
        headers: { "Content-Type": "application/json", "x-lsoa-session-id": sessionId } });
      expect(absentCredential.status).toBe(401);
      const altered = JSON.parse(String(submitted.init?.body));
      altered.data += " altered";
      const substitution = await fetch(submitted.url, { ...submitted.init, body: JSON.stringify(altered) });
      expect(substitution.status).toBe(400);
      const stored = await ingress.status();
      expect(stored.journal.records).toHaveLength(2);
      expect(JSON.stringify(stored.journal)).not.toContain(data);
      const sealInsert = vi.mocked(pool.query).mock.calls.find(call => String(call[0]).trim().startsWith("INSERT INTO lsoa_audit_chain"))!;
      expect((sealInsert[1] as unknown[])[3]).toContain(source.sourceHash);
      expect(JSON.stringify(sealInsert[1])).not.toContain(data);
    });
  });

  it("issues a policy and seals a verified lossless compression run", async () => {
    setupPoolMock(makeSession({ cloud_fallback_enabled: false }));

    await withApp(async (base) => {
      const policyRes = await fetch(`${base}/api/lsoa/compression/policy`);
      const policyJson = await policyRes.json() as {
        ok: boolean;
        policy: { localOnly: boolean; cloudFallback: boolean; approvedMode: string; codec: { fingerprint: string } };
      };
      expect(policyRes.status).toBe(200);
      expect(policyJson.policy.localOnly).toBe(true);
      expect(policyJson.policy.cloudFallback).toBe(false);
      expect(policyJson.policy.approvedMode).toBe("lossless");

      const encodeRes = await fetch(`${base}/api/lsoa/compression/encode`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-lsoa-session-id": "test-sess-001",
        },
        body: JSON.stringify({
          data: "Telemetry frame: reactor coolant pump nominal; pressure=1420 psi. ".repeat(20),
          sourceLabel: "pump telemetry",
          mode: "lossless",
          codecFingerprint: policyJson.policy.codec.fingerprint,
        }),
      });
      const encoded = await encodeRes.json() as {
        ok?: boolean;
        compressed?: string;
        runId?: string;
        roundTripVerified?: boolean;
        policy?: { codec: { fingerprint: string } };
        audit?: { chainHash: string; sourceHash: string; compressedHash: string };
      };

      expect(encodeRes.status).toBe(200);
      expect(encoded.ok).toBe(true);
      expect(encoded.compressed?.length).toBeGreaterThan(0);
      expect(encoded.roundTripVerified).toBe(true);
      expect(encoded.policy?.codec.fingerprint).toBe(policyJson.policy.codec.fingerprint);
      expect(encoded.audit?.chainHash).toBe("b".repeat(64));
      expect(encoded.audit?.sourceHash).toBeTruthy();
      expect(encoded.audit?.compressedHash).toBeTruthy();

      const statusRes = await fetch(`${base}/api/lsoa/compression/status`, {
        headers: { "x-lsoa-session-id": "test-sess-001" },
      });
      const status = await statusRes.json() as {
        ok: boolean;
        runtime: { ready: boolean; eventIntegrity: { valid: boolean; count: number } };
      };
      expect(statusRes.status).toBe(200);
      expect(status.runtime.ready).toBe(true);
      expect(status.runtime.eventIntegrity.valid).toBe(true);

      const runsRes = await fetch(`${base}/api/lsoa/compression/runs`, {
        headers: { "x-lsoa-session-id": "test-sess-001" },
      });
      const runs = await runsRes.json() as {
        eventIntegrity: boolean;
        runs: { runId: string; stage: string; eventCount: number; verified: boolean }[];
      };
      const run = runs.runs.find(candidate => candidate.runId === encoded.runId);
      expect(runs.eventIntegrity).toBe(true);
      expect(run).toMatchObject({ stage: "epoch_sealed", verified: true });
      expect(run?.eventCount).toBeGreaterThanOrEqual(8);

      const replayRes = await fetch(`${base}/api/lsoa/compression/runs/${encoded.runId}`, {
        headers: { "x-lsoa-session-id": "test-sess-001" },
      });
      const replay = await replayRes.json() as { eventIntegrity: boolean; events: { stage: string }[] };
      expect(replay.eventIntegrity).toBe(true);
      expect(replay.events.map(event => event.stage)).toContain("verify_passed");
    });
  });

  it("rejects compression when the LSOA session permits cloud fallback", async () => {
    setupPoolMock(makeSession({ cloud_fallback_enabled: true }));

    await withApp(async (base) => {
      const policy = await (await fetch(`${base}/api/lsoa/compression/policy`)).json() as {
        policy: { codec: { fingerprint: string } };
      };
      const res = await fetch(`${base}/api/lsoa/compression/encode`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-lsoa-session-id": "test-sess-001" },
        body: JSON.stringify({
          data: "local source data",
          mode: "lossless",
          codecFingerprint: policy.policy.codec.fingerprint,
        }),
      });
      const json = await res.json() as { error: string };
      expect(res.status).toBe(422);
      expect(json.error).toContain("local-only compression policy");
    });
  });

  it("rejects a stale or substituted codec fingerprint before encoding", async () => {
    setupPoolMock(makeSession({ cloud_fallback_enabled: false }));

    await withApp(async (base) => {
      const res = await fetch(`${base}/api/lsoa/compression/encode`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-lsoa-session-id": "test-sess-001" },
        body: JSON.stringify({
          data: "local source data",
          mode: "lossless",
          codecFingerprint: "stale-or-substituted-codec",
        }),
      });
      expect(res.status).toBe(409);
    });
  });
});

// ─── Test 3: Resolver unit tests ─────────────────────────────────────────────
// Verifies resolveOpenAICompatEndpoint() — the shared resolver used by the
// LSOA cloud-proxy path — routes correctly in local mode.

describe("resolveOpenAICompatEndpoint — local-model routing for LSOA cloud-proxy path", () => {

  it("returns local Ollama endpoint when AI_PROVIDER_DEFAULT=local (no cloud keys)", () => {
    process.env.AI_PROVIDER_DEFAULT = "local";
    process.env.AI_LOCAL_BASE_URL   = "http://127.0.0.1:11434/v1";
    process.env.AI_LOCAL_API_KEY    = "ollama";
    process.env.AI_LOCAL_MODEL      = "llama3.2:3b";
    delete process.env.AI_INTEGRATIONS_OPENAI_API_KEY;

    const ep = resolveOpenAICompatEndpoint();
    expect(ep.isLocal).toBe(true);
    expect(ep.baseUrl).toBe("http://127.0.0.1:11434/v1");
    expect(ep.apiKey).toBe("ollama");
    expect(ep.model).toBe("llama3.2:3b");
    // Must NOT point at any cloud API
    expect(ep.baseUrl).not.toContain("openai.com");
    expect(ep.baseUrl).not.toContain("anthropic.com");
  });

  it("passes the cloud-proxy guard when AI_PROVIDER_DEFAULT=local (no cloud key needed)", () => {
    process.env.AI_PROVIDER_DEFAULT = "local";
    process.env.AI_LOCAL_BASE_URL   = "http://127.0.0.1:11434/v1";
    delete process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
    delete process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;

    const ep = resolveOpenAICompatEndpoint();
    // Guard pattern in lsoa.ts: if (!ep.isLocal && !ep.apiKey) → block call
    // When isLocal=true, the guard passes regardless of apiKey
    expect(ep.isLocal).toBe(true);
    expect(ep.apiKey ?? "").not.toContain("sk-");
  });

  it("routes to hosted endpoint when AI_PROVIDER_DEFAULT is unset", () => {
    delete process.env.AI_PROVIDER_DEFAULT;
    delete process.env.AI_LOCAL_BASE_URL;
    process.env.AI_INTEGRATIONS_OPENAI_API_KEY  = "sk-test";
    process.env.AI_INTEGRATIONS_OPENAI_BASE_URL = "https://api.openai.com/v1";

    const ep = resolveOpenAICompatEndpoint();
    expect(ep.isLocal).toBe(false);
    expect(ep.baseUrl).toContain("openai.com");
  });
});
