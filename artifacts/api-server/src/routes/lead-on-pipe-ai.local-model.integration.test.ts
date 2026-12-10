// ─── Lead-on-Pipe AI — local-model (chatWithFallback offline) wiring test ─────
//
// Verifies that chatWithFallback() honors AI_PROVIDER_DEFAULT=local: when the
// global override is set to "local", both the primary ("grok-fast") and the
// fallback ("openai") attempts are routed to the local OpenAI-compatible
// endpoint instead of cloud providers — so the route works with NO cloud API
// keys in the environment.
//
// Three scenarios:
//  1. Happy path — local server responds correctly → 200 with review JSON.
//  2. Primary-fails-fallback-also-local — local server errors on first attempt
//     then succeeds on second → 200 (both go to local, not to cloud).
//  3. Both attempts fail → 500 (no cloud bleed-through when keys absent).

import { describe, it, expect, afterEach, beforeAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { governorTestPreflight, assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
import { inferenceRequestContext } from "../lib/inferenceRequestContext.js";

let leadOnPipeRouter: (typeof import("./lead-on-pipe-ai.js"))["default"];
let security: typeof import("../middleware/security.js");
beforeAll(async () => {
  await governorTestPreflight();
  const database = await import("@workspace/db");
  await assertGovernorTestDatabase(database.pool);
  security = await import("../middleware/security.js");
  ({ default: leadOnPipeRouter } = await import("./lead-on-pipe-ai.js"));
});
const authHeaders = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${security.generateToken("synthetic-lead-on-pipe@example.test", false)}`,
});

const REVIEW_PAYLOAD = {
  summary: "Load path is adequate for sustained + seismic with 18 % margin at worst hanger.",
  findings: [
    {
      severity: "warning",
      title: "Thin edge-distance on anchor",
      body: "150 mm edge distance triggers ICC-ES ESR-3814 §4.3 reduction to 0.75×; re-check tension under Fp.",
    },
  ],
  nextSteps: [
    "Verify concrete anchor edge-distance reduction per ICC-ES ESR-3814 §4.3.",
    "Confirm lead density matches MarShield data sheet (±15% variance can shift hanger load).",
  ],
};

type MockMode = "ok" | "fail-once-then-ok" | "always-error";

function startMockLocalModel(mode: MockMode): Promise<{
  url: string;
  requestCount: () => number;
  close: () => Promise<void>;
}> {
  let calls = 0;
  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (chunk) => (raw += chunk));
    req.on("end", () => {
      calls++;

      if (mode === "always-error") {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("internal model error");
        return;
      }

      if (mode === "fail-once-then-ok" && calls === 1) {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("transient local error");
        return;
      }

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        choices: [{ message: { content: JSON.stringify(REVIEW_PAYLOAD) } }],
      }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}/v1`,
        requestCount: () => calls,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

async function withLeadApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  // Match app.ts's per-request custody and the protected API auth wall.
  app.use(inferenceRequestContext);
  app.use(security.requireAuth);
  app.use("/api", leadOnPipeRouter);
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
  process.env.AI_LOCAL_BASE_URL   = baseUrl;
  process.env.AI_LOCAL_API_KEY    = "ollama";
  process.env.AI_LOCAL_MODEL      = "llama3.1";
  // Explicitly unset cloud keys — proves no cloud bleed-through
  delete process.env.OPENAI_API_KEY;
  delete process.env.XAI_API_KEY;
  delete process.env.OPENROUTER_API_KEY;
}

const REQUEST_BODY = {
  mode: "pipe",
  inputs: { nominalDiameter: 3, scheduleNo: 40, fillLbPerFt: 12.4, hangSpanFt: 10 },
  results: { sustainedStressRatio: 0.71, perHangerLbf: 342, rodSizingMarginPct: 18, deflectionInches: 0.31 },
};

describe("lead-on-pipe-ai — chatWithFallback local-model offline mode", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("routes chatWithFallback to local server when AI_PROVIDER_DEFAULT=local (happy path, no cloud keys)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withLeadApp(async (base) => {
        const res = await fetch(`${base}/api/lead-on-pipe-ai`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(REQUEST_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.summary).toContain("adequate");
        expect(json.findings[0].severity).toBe("warning");
        expect(json.provider).toBe("local");
      });
      // Exactly one request hit the local server (primary succeeded)
      expect(mock.requestCount()).toBe(1);
    } finally {
      await mock.close();
    }
  });

  it("falls back to local (not cloud) when primary local attempt fails, then succeeds on retry", async () => {
    const mock = await startMockLocalModel("fail-once-then-ok");
    setLocalEnv(mock.url);
    try {
      await withLeadApp(async (base) => {
        const res = await fetch(`${base}/api/lead-on-pipe-ai`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(REQUEST_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.summary).toContain("adequate");
        expect(json.provider).toBe("local");
      });
      // Two requests: primary failed, fallback (also local) succeeded
      expect(mock.requestCount()).toBe(2);
    } finally {
      await mock.close();
    }
  });

  it("returns an error (not a cloud leak) when both local attempts fail and no cloud keys present", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withLeadApp(async (base) => {
        const res = await fetch(`${base}/api/lead-on-pipe-ai`, {
          method: "POST",
          headers: authHeaders(),
          body: JSON.stringify(REQUEST_BODY),
        });
        // Both attempts hit local and fail → error, not a cloud fallback
        expect(res.status).toBeGreaterThanOrEqual(500);
        expect(res.status).toBeLessThan(600);
      });
      // Exactly two local requests made (primary + fallback), no cloud escape
      expect(mock.requestCount()).toBe(2);
    } finally {
      await mock.close();
    }
  });
});
