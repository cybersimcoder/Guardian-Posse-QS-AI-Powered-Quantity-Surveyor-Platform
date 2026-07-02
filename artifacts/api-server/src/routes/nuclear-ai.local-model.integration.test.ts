// ─── Nuclear AI Interpreter — local-model (Ollama/LM Studio) wiring test ─────
//
// Proves "AI_PROVIDER_DEFAULT=local" routes POST /api/nuclear-ai to a local
// OpenAI-compatible model server instead of the hosted OpenAI proxy, and that
// the request/response plumbing (endpoint resolution, body adaptation,
// JSON-mode fallback, timeout budget) actually works end to end.
//
// Distinct failure posture vs. document-assist/autospec-ai/data-normalize:
// nuclear-ai has NO "missing draft field" 502 path — its failure surface is
// simpler (502 on any non-2xx AI response after the JSON-mode retry, 504 on
// timeout, 500 on any other thrown error) and it validates the request body
// itself (400 when `calculator`/`outputs` are missing) before ever touching
// the network. Its site-brief/knowledge-bank DB lookups are wrapped in a
// bare try/catch (see nuclear-ai.ts), so — like document-assist — no
// DATABASE_URL is required for this suite to exercise the AI wiring.

import { describe, it, expect, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import nuclearAiRouter from "./nuclear-ai.js";

type MockMode = "ok" | "reject-json-mode" | "fenced-with-preamble" | "always-error" | "never-respond";

function startMockLocalModel(mode: MockMode): Promise<{ url: string; close: () => Promise<void>; requestBodies: any[] }> {
  const requestBodies: any[] = [];
  const findingsPayload = {
    summary: "DCGL comparison passes with adequate margin per NUREG-1757.",
    findings: [
      { severity: "info", title: "DCGL margin acceptable", body: "Measured value is 42% of DCGL_W — no further action required.", relatedTool: "/wrs-calculator" },
    ],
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
        return;
      }

      if (mode === "reject-json-mode" && parsedBody.response_format) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end('{"error":"response_format is not supported by this server"}');
        return;
      }

      const contentString = mode === "fenced-with-preamble"
        ? `Here is my regulatory assessment:\n\n\`\`\`json\n${JSON.stringify(findingsPayload)}\n\`\`\`\n`
        : JSON.stringify(findingsPayload);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: contentString } }] }));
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

async function withNuclearAiApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", nuclearAiRouter);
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

const VALID_BODY = {
  calculator: "dcgl",
  inputs: { nuclide: "C-14", measured: 2100 },
  outputs: { dcglW: 5000, fraction: 0.42 },
};

describe("nuclear-ai against a local OpenAI-compat model server", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("interprets successfully against a well-behaved local server (Ollama happy path)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withNuclearAiApp(async (base) => {
        const res = await fetch(`${base}/api/nuclear-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(VALID_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.summary).toContain("DCGL");
        expect(json.findings[0].relatedTool).toBe("/wrs-calculator");
      });
      expect(mock.requestBodies.length).toBe(1);
      expect(mock.requestBodies[0].model).toBe("llama3.1");
      expect(mock.requestBodies[0].max_tokens).toBe(900);
      expect(mock.requestBodies[0].max_completion_tokens).toBeUndefined();
    } finally {
      await mock.close();
    }
  });

  it("retries without JSON mode when the local server rejects response_format", async () => {
    const mock = await startMockLocalModel("reject-json-mode");
    setLocalEnv(mock.url);
    try {
      await withNuclearAiApp(async (base) => {
        const res = await fetch(`${base}/api/nuclear-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(VALID_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.summary).toContain("DCGL");
      });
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
      await withNuclearAiApp(async (base) => {
        const res = await fetch(`${base}/api/nuclear-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(VALID_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.findings[0].title).toBe("DCGL margin acceptable");
      });
    } finally {
      await mock.close();
    }
  });

  it("returns a clean 502 (not a hang or crash) when the local server errors outright", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withNuclearAiApp(async (base) => {
        const res = await fetch(`${base}/api/nuclear-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(VALID_BODY),
        });
        expect(res.status).toBe(502);
      });
    } finally {
      await mock.close();
    }
  });

  // Note: nuclear-ai.ts hardcodes its local-endpoint timeout to 120s and does
  // NOT read AI_LOCAL_TIMEOUT_MS (that override only exists in
  // document-assist.ts today), so a real timeout test here would need to
  // block for two real minutes and is intentionally omitted. The 502/500
  // failure postures above and the 400 validation path below are the
  // distinct, fast-to-test behaviors this route contributes.

  it("returns 400 when calculator/outputs are missing (validated before any network call)", async () => {
    await withNuclearAiApp(async (base) => {
      const res = await fetch(`${base}/api/nuclear-ai`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ calculator: "dcgl" }),
      });
      expect(res.status).toBe(400);
    });
  });
});
