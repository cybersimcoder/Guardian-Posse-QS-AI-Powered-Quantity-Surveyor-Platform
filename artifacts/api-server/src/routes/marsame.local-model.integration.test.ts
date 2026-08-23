// ─── MARSAME AI — local-model (resolveOpenAICompatEndpoint) wiring test ────────
//
// Verifies that POST /marsame/ask routes to a local Ollama endpoint when
// AI_PROVIDER_DEFAULT=local and that it returns a graceful fallback answer
// (not a 500) when no AI is configured at all.
//
// Pattern mirrors lead-on-pipe-ai.local-model.integration.test.ts.

import { describe, it, expect, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

// marsame router has no per-route auth — auth is applied at mount time.
// We mount it directly to bypass it in test.
import marsameRouter from "./marsame.js";

const ORIGINAL_ENV = { ...process.env };

afterEach(() => {
  process.env = { ...ORIGINAL_ENV };
});

// ─── Mock local model server ──────────────────────────────────────────────────

type MockMode = "ok" | "always-error";

function startMockLocalModel(mode: MockMode): Promise<{
  url: string;
  requestCount: () => number;
  lastRequestBody: () => unknown;
  close: () => Promise<void>;
}> {
  let calls = 0;
  let lastBody: unknown = null;

  const server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      calls++;
      try { lastBody = JSON.parse(raw); } catch { lastBody = raw; }

      if (mode === "always-error") {
        res.writeHead(500, { "Content-Type": "text/plain" });
        res.end("model unavailable");
        return;
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
        choices: [{ message: { content: "MARSSIM WRS scan MDC is calculated per NUREG-1575 §5.5.3 using the 95th percentile background plus 1.645σ." } }],
      }));
    });
  });

  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}/v1`,
        requestCount: () => calls,
        lastRequestBody: () => lastBody,
        close: () => new Promise((r) => server.close(() => r())),
      });
    });
  });
}

// ─── App factory ─────────────────────────────────────────────────────────────

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use("/api", marsameRouter);
  return app;
}

async function withApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const server = http.createServer(makeApp());
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const { port } = server.address() as AddressInfo;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

// ─── Env helpers ─────────────────────────────────────────────────────────────

function setLocalEnv(baseUrl: string) {
  process.env.AI_PROVIDER_DEFAULT             = "local";
  process.env.AI_LOCAL_BASE_URL               = baseUrl;
  process.env.AI_LOCAL_API_KEY                = "ollama";
  process.env.AI_LOCAL_MODEL                  = "llama3.2:3b";
  delete process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  delete process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
}

function clearAllAiEnv() {
  delete process.env.AI_PROVIDER_DEFAULT;
  delete process.env.AI_LOCAL_BASE_URL;
  delete process.env.AI_LOCAL_API_KEY;
  delete process.env.AI_LOCAL_MODEL;
  delete process.env.AI_INTEGRATIONS_OPENAI_API_KEY;
  delete process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
}

// ─── Tests ───────────────────────────────────────────────────────────────────

describe("MARSAME /ask — resolveOpenAICompatEndpoint offline routing", () => {

  it("routes to local Ollama endpoint when AI_PROVIDER_DEFAULT=local (happy path, no cloud keys)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withApp(async (base) => {
        const res = await fetch(`${base}/api/marsame/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: "How is the MARSSIM scan MDC calculated?" }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as { answer: string; model: string };
        expect(json.answer).toContain("MARSSIM");
        // model field should reflect the local model, not gpt-4o
        expect(json.model).not.toBe("gpt-4o");
      });
      // Exactly one call to local model (no cloud bleed-through)
      expect(mock.requestCount()).toBe(1);
    } finally {
      await mock.close();
    }
  });

  it("request body sent to local model includes the user question", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withApp(async (base) => {
        await fetch(`${base}/api/marsame/ask`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ question: "What are NUREG-1575 Supplement 1 Class 1 equipment survey requirements?" }),
        });
      });
      const body = mock.lastRequestBody() as { messages?: Array<{ role: string; content: string }> };
      const userMsg = body?.messages?.find((m) => m.role === "user");
      expect(userMsg?.content).toContain("NUREG-1575");
    } finally {
      await mock.close();
    }
  });

  it("returns fallback answer (not 500) when no AI is configured", async () => {
    clearAllAiEnv();
    await withApp(async (base) => {
      const res = await fetch(`${base}/api/marsame/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "What is the NRC RG 1.86 beta-gamma release limit?" }),
      });
      // Should not 5xx — route returns a deterministic fallback answer
      expect(res.status).toBe(200);
      const json = await res.json() as { answer: string; model: string };
      expect(json.model).toBe("fallback");
      expect(typeof json.answer).toBe("string");
      expect(json.answer.length).toBeGreaterThan(10);
    });
  });

  it("returns 400 when question is missing", async () => {
    clearAllAiEnv();
    await withApp(async (base) => {
      const res = await fetch(`${base}/api/marsame/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(res.status).toBe(400);
    });
  });
});
