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
});
