/**
 * Smoke tests — c2-edge.ts (FAM-C2E Hub-side API)
 * GP-#2020–#2029 (C2 Edge Sovereignty Suite)
 *
 * Uses Node http + fetch (no supertest). All routes require x-api-key;
 * without a key every route returns 401. With a valid key the handler
 * runs against mocked DB and returns 200/201.
 */
import { describe, it, expect, afterAll, vi, beforeAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

// ── Mock heavy dependencies before the router is imported ────────────────────
vi.mock("@workspace/db", () => ({
  db: { execute: vi.fn().mockResolvedValue({ rows: [] }) },
}));
vi.mock("drizzle-orm", () => ({
  sql: new Proxy(
    function sql(strings: TemplateStringsArray, ...values: unknown[]) {
      return { queryChunks: [], strings, values };
    },
    {
      get: (target, prop) =>
        prop in target
          ? (target as Record<PropertyKey, unknown>)[prop]
          : target,
    },
  ),
}));
vi.mock("../middleware/security.js", () => ({
  requireApiKey: (
    req: express.Request,
    res: express.Response,
    next: express.NextFunction,
  ) => {
    const key = req.headers["x-api-key"];
    if (!key || key !== "test-key") {
      return res.status(401).json({ error: "Unauthorized" });
    }
    next();
  },
  requireAuth: (
    _req: express.Request,
    _res: express.Response,
    next: express.NextFunction,
  ) => next(),
  // This legacy suite covers the machine-only surface, not the admin plane.
  requireAdmin: (
    _req: express.Request,
    _res: express.Response,
    next: express.NextFunction,
  ) => next(),
  requireSuperAdmin: (
    _req: express.Request,
    _res: express.Response,
    next: express.NextFunction,
  ) => next(),
}));
// Avoid real filesystem writes from the C2EL log-ingest route
vi.mock("node:fs/promises", () => ({
  default: {
    mkdir:      vi.fn().mockResolvedValue(undefined),
    appendFile: vi.fn().mockResolvedValue(undefined),
  },
}));

// ── Shared server ─────────────────────────────────────────────────────────────
let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  import("./c2-edge.js")
    .then(async (mod) => {
      await mod.c2eTableReady;
      const app = express();
      app.use(express.json());
      app.use("/c2edge", mod.c2EdgeRouter);
      const s = http.createServer(app);
      s.listen(0, "127.0.0.1", () => {
        server = s;
        baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
        resolve();
      });
      s.on("error", reject);
    })
    .catch(reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close((e) => (e ? reject(e) : resolve())),
  );
});

// ── Helpers ──────────────────────────────────────────────────────────────────
async function req(
  method: string,
  path: string,
  withKey = false,
  body?: object,
): Promise<{ status: number }> {
  await serverReady;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (withKey) headers["x-api-key"] = "test-key";
  const res = await fetch(`${baseUrl}/c2edge${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  return { status: res.status };
}

/** Like req() but also returns the parsed JSON body */
async function reqJson(
  method: string,
  path: string,
  withKey = false,
  body?: object,
): Promise<{ status: number; body: Record<string, unknown> }> {
  await serverReady;
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };
  if (withKey) headers["x-api-key"] = "test-key";
  const res = await fetch(`${baseUrl}/c2edge${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  let parsed: Record<string, unknown> = {};
  try { parsed = (await res.json()) as Record<string, unknown>; } catch { /* ignore */ }
  return { status: res.status, body: parsed };
}

// ── Tests — 401 without key (all routes) ──────────────────────────────────────
describe("c2-edge smoke tests (GP-#2020–#2029)", () => {
  describe("unauthenticated → 401 on every route", () => {
    // GP-#2020 C2EA-CR
    it("GET /nodes → 401 without key", async () => {
      expect((await req("GET", "/nodes")).status).toBe(401);
    });
    it("POST /nodes/register → 401 without key", async () => {
      expect((await req("POST", "/nodes/register")).status).toBe(401);
    });

    // GP-#2021 C2EH-CR heartbeat
    it("POST /heartbeat → 401 without key", async () => {
      expect((await req("POST", "/heartbeat")).status).toBe(401);
    });
    it("GET /heartbeat/status → 401 without key", async () => {
      expect((await req("GET", "/heartbeat/status")).status).toBe(401);
    });

    // GP-#2022 C2ED-CR hub-absence
    it("GET /hub-absence/status → 401 without key", async () => {
      expect((await req("GET", "/hub-absence/status")).status).toBe(401);
    });
    it("POST /hub-absence/arm → 401 without key", async () => {
      expect((await req("POST", "/hub-absence/arm")).status).toBe(401);
    });

    // GP-#2023 C2ER-CR delegation
    it("GET /delegation/grants → 401 without key", async () => {
      expect((await req("GET", "/delegation/grants")).status).toBe(401);
    });
    it("POST /delegation/request → 401 without key", async () => {
      expect((await req("POST", "/delegation/request")).status).toBe(401);
    });

    // GP-#2024 C2EI-CR resume attestation
    it("GET /resume/attestations → 401 without key", async () => {
      expect((await req("GET", "/resume/attestations")).status).toBe(401);
    });
    it("POST /resume/attest → 401 without key", async () => {
      expect((await req("POST", "/resume/attest")).status).toBe(401);
    });

    // GP-#2025 C2EL-CR log flush
    it("GET /logs/pending → 401 without key", async () => {
      expect((await req("GET", "/logs/pending")).status).toBe(401);
    });
    it("POST /logs/flush → 401 without key", async () => {
      expect((await req("POST", "/logs/flush")).status).toBe(401);
    });

    // GP-#2026 C2EK-CR key grant
    it("GET /keys/grants → 401 without key", async () => {
      expect((await req("GET", "/keys/grants")).status).toBe(401);
    });
    it("POST /keys/refresh → 401 without key", async () => {
      expect((await req("POST", "/keys/refresh")).status).toBe(401);
    });

    // GP-#2027 C2EN-CR fleet poll
    it("GET /fleet/health → 401 without key", async () => {
      expect((await req("GET", "/fleet/health")).status).toBe(401);
    });
    it("POST /fleet/poll → 401 without key", async () => {
      expect((await req("POST", "/fleet/poll")).status).toBe(401);
    });

    // GP-#2028 C2EF-CR WireGuard session
    it("GET /wireguard/sessions → 401 without key", async () => {
      expect((await req("GET", "/wireguard/sessions")).status).toBe(401);
    });
    it("POST /wireguard/record → 401 without key", async () => {
      expect((await req("POST", "/wireguard/record")).status).toBe(401);
    });

    // GP-#2029 C2EV-CR VeriGate anchor
    it("GET /verigate/anchors → 401 without key", async () => {
      expect((await req("GET", "/verigate/anchors")).status).toBe(401);
    });
    it("POST /verigate/submit → 401 without key", async () => {
      expect((await req("POST", "/verigate/submit")).status).toBe(401);
    });

    // C2EL-CR addition — Pi-to-Edge log ingestion
    it("POST /log-ingest → 401 without key", async () => {
      expect((await req("POST", "/log-ingest")).status).toBe(401);
    });

    // C2EI-CR addition — Edge inference relay
    it("POST /inference/relay → 401 without key", async () => {
      expect((await req("POST", "/inference/relay")).status).toBe(401);
    });
  });

  describe("authenticated → 2xx on representative routes", () => {
    // POST /register — C2EA-CR (GP-#2020)
    it("POST /register with key → 200", async () => {
      const { status } = await req("POST", "/register", true, {
        nodeId: "mac-mini-smoke-01",
        role: "C2_EDGE",
      });
      expect(status).toBe(200);
    });
    // POST /heartbeat — C2EH-CR (GP-#2021)
    it("POST /heartbeat with key → 200 or 201", async () => {
      const { status } = await req("POST", "/heartbeat", true, {
        nodeId: "mac-mini-smoke-01",
      });
      expect([200, 201]).toContain(status);
    });
    // POST /request-delegation — C2ED-CR (GP-#2022)
    it("POST /request-delegation with key → 200", async () => {
      const { status } = await req("POST", "/request-delegation", true, {
        nodeId: "mac-mini-smoke-01",
        scope: "log-relay",
      });
      expect(status).toBe(200);
    });

    // C2EL-CR addition — /log-ingest
    it("POST /log-ingest with key + nodeId → 200", async () => {
      const { status } = await req("POST", "/log-ingest", true, {
        nodeId: "pi-smoke-01",
        events: [{ src: "gp-api-server", msg: "heartbeat ok" }],
        ts: new Date().toISOString(),
      });
      expect(status).toBe(200);
    });
    it("POST /log-ingest with key, no nodeId → 400", async () => {
      const { status } = await req("POST", "/log-ingest", true, {
        events: [{ src: "gp-api-server", msg: "heartbeat ok" }],
      });
      expect(status).toBe(400);
    });
    it("POST /log-ingest with key, empty events array → 200", async () => {
      const { status } = await req("POST", "/log-ingest", true, {
        nodeId: "pi-smoke-01",
        events: [],
      });
      expect(status).toBe(200);
    });

    // C2EI-CR addition — /inference/relay (validation only; no Ollama in test env)
    it("POST /inference/relay with key, no nodeId → 400", async () => {
      const { status } = await req("POST", "/inference/relay", true, {
        model: "llama3.2",
        prompt: "hello",
      });
      expect(status).toBe(400);
    });
    it("POST /inference/relay with key, no prompt or messages → 400", async () => {
      const { status } = await req("POST", "/inference/relay", true, {
        nodeId: "pi-smoke-01",
        model: "llama3.2",
      });
      expect(status).toBe(400);
    });
  });

  // ── Task 2: C2EL-CR end-to-end log flush chain ────────────────────────────
  //
  // Regulatory mapping:
  //   NIST SP 800-53  AU-9  (Protection of Audit Information)
  //   NIST SP 800-53  AU-2  (Event Logging)
  //   IEC 62443-3-3   SR 6.1 (Audit Log Accessibility)
  //   CMMC L2         AU.L2-3.3.2 (User Actions Traceable)
  //
  // Two-hop chain: Pi → /log-ingest (Edge buffer) → /log-relay/flush (Hub store)
  describe("C2EL-CR end-to-end — Pi ingest → Edge flush (NIST AU-9/AU-2, IEC 62443 SR 6.1, CMMC AU.L2-3.3.2)", () => {
    it("Pi log-ingest reports buffered:N, then log-relay/flush accepts N events — full audit chain passes", async () => {
      const events = [
        { src: "gp-api-server",  msg: "service-start",   level: "info" },
        { src: "gp-api-server",  msg: "heartbeat-sent",  level: "info" },
        { src: "gp-fleet-check", msg: "all-nodes-ok",    level: "info" },
      ];
      const nodeId  = "pi-e2e-chain-01";
      const edgeId  = "mac-mini-e2e-01";
      const ts      = new Date().toISOString();

      // Step 1 — Pi pushes raw log events to Edge buffer (C2EL-CR)
      const ingest = await reqJson("POST", "/log-ingest", true, { nodeId, events, ts });
      expect(ingest.status).toBe(200);
      expect(ingest.body.ok).toBe(true);
      expect(ingest.body.buffered).toBe(3);
      expect(ingest.body.nodeId).toBe(nodeId);

      // Step 2 — Edge daemon flushes buffered log count to Hub (C2EL-CR flush)
      const flush = await reqJson("POST", "/log-relay/flush", true, {
        nodeId:     edgeId,
        eventCount: events.length,
        events,
        ts,
      });
      expect(flush.status).toBe(200);
      expect(flush.body.ok).toBe(true);
      expect(flush.body.accepted).toBe(3);
      // Hub returns an ISO timestamp confirming receipt
      expect(typeof flush.body.ts).toBe("string");
    });

    it("log-ingest with empty events array still returns ok:true buffered:0 (no-op is non-fatal — NIST AU-9 non-breaking)", async () => {
      const r = await reqJson("POST", "/log-ingest", true, {
        nodeId: "pi-e2e-empty-01",
        events: [],
        ts:     new Date().toISOString(),
      });
      expect(r.status).toBe(200);
      expect(r.body.ok).toBe(true);
      expect(r.body.buffered).toBe(0);
    });

    it("log-relay/flush without nodeId → 400 (IEC 62443 SR 6.1 — every log record must identify its origin)", async () => {
      const r = await reqJson("POST", "/log-relay/flush", true, {
        eventCount: 5,
      });
      expect(r.status).toBe(400);
      expect(typeof r.body.error).toBe("string");
    });
  });

  // ── Task 3: C2EI-CR inference relay — Ollama unreachable → 502 ────────────
  //
  // Regulatory mapping:
  //   NIST SP 800-53  SI-10  (Information Input Validation)
  //   NIST SP 800-53  SC-5   (Denial-of-Service Protection — clear fail, no hang)
  //   IEC 62443-3-3   SR 7.7 (Control System Management)
  //   CMMC L2         IA.L2-3.5.1 (Authenticator Management)
  //
  // The route must return 502 {error:"ollama_unreachable"} — never hang, never
  // silently swallow the failure — so Pi clients can surface a clear error.
  describe("C2EI-CR inference/relay — Ollama unreachable → 502 (NIST SI-10/SC-5, IEC 62443 SR 7.7)", () => {
    let _realFetch: typeof globalThis.fetch;

    beforeAll(() => {
      _realFetch = globalThis.fetch;
      // Intercept only Ollama-bound requests (port 11434 or GP_OLLAMA_URL pattern)
      // so the test-server fetch calls still work normally.
      vi.stubGlobal("fetch", async (
        input: string | URL | Request,
        init?: RequestInit,
      ): Promise<Response> => {
        const urlStr =
          typeof input === "string"     ? input
          : input instanceof URL        ? input.href
          : (input as Request).url;
        if (urlStr.includes("11434") || urlStr.includes("ollama")) {
          // Simulate ECONNREFUSED — exactly what the daemon sees when Ollama is down
          const err = Object.assign(new Error("connect ECONNREFUSED 127.0.0.1:11434"), {
            code: "ECONNREFUSED",
          });
          throw err;
        }
        return _realFetch(input, init);
      });
    });

    afterAll(() => {
      vi.unstubAllGlobals();
    });

    it("POST /inference/relay with valid body + Ollama down → 502 error:ollama_unreachable", async () => {
      const r = await reqJson("POST", "/inference/relay", true, {
        nodeId: "pi-ollama-down-01",
        model:  "llama3.2",
        prompt: "What is the CMMC L2 IR domain requirement?",
      });
      expect(r.status).toBe(502);
      expect(r.body.error).toBe("ollama_unreachable");
      // detail field surfaces the raw error message to the Pi client
      expect(typeof r.body.detail).toBe("string");
    });

    it("POST /inference/relay with messages[] + Ollama down → 502 (chat endpoint also fails clean)", async () => {
      const r = await reqJson("POST", "/inference/relay", true, {
        nodeId:   "pi-ollama-down-02",
        model:    "llama3.2",
        messages: [{ role: "user", content: "Is NERC CIP-007 about network security?" }],
      });
      expect(r.status).toBe(502);
      expect(r.body.error).toBe("ollama_unreachable");
    });

    it("authentication gate still fires before Ollama is attempted — 401 without key", async () => {
      // Should 401 before any fetch to Ollama is attempted
      const r = await reqJson("POST", "/inference/relay", false, {
        nodeId: "pi-no-auth",
        model:  "llama3.2",
        prompt: "hello",
      });
      expect(r.status).toBe(401);
    });
  });
});
