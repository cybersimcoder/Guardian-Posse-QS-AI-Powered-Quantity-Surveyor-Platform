// ─── AutoSpec AI — local-model (Ollama/LM Studio) wiring test ─────────────────
//
// Same contract-level approach as document-assist.local-model.integration.test.ts
// (see that file for the full rationale), applied to autospec-ai.ts — one of
// the 11 routes that had the withoutJsonMode()/extractJsonObject() retry
// pattern added without its own local-model integration test. This route was
// chosen as a representative sample because it has no DB dependency at all,
// so it isolates the local-model wiring cleanly.
//
// Exercises: resolveOpenAICompatEndpoint(), adaptChatBodyForEndpoint(),
// the JSON-mode-rejection retry, and extractJsonObject()'s fenced-JSON
// recovery — through a real HTTP round trip against a tiny mock server that
// speaks the OpenAI-compatible /v1/chat/completions contract.

import { describe, it, expect, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import autospecAiRouter from "./autospec-ai.js";

type MockMode = "ok" | "reject-json-mode" | "fenced-with-preamble" | "always-error";

function startMockLocalModel(mode: MockMode): Promise<{ url: string; close: () => Promise<void>; requestBodies: any[] }> {
  const requestBodies: any[] = [];
  const findingsPayload = {
    summary: "VFD sizing looks adequate with margin on continuous duty.",
    findings: [
      { severity: "info", title: "Adequate VFD headroom", body: "125% FLA sizing per NEMA MG-1 leaves margin for inrush.", relatedTool: "/harmonic-thd" },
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

      if (mode === "reject-json-mode" && parsedBody.response_format) {
        res.writeHead(400, { "Content-Type": "text/plain" });
        res.end('{"error":"response_format is not supported by this server"}');
        return;
      }

      const contentString = mode === "fenced-with-preamble"
        ? `Here you go:\n\n\`\`\`json\n${JSON.stringify(findingsPayload)}\n\`\`\`\n`
        : JSON.stringify(findingsPayload);

      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({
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

async function withAutospecAiApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", autospecAiRouter);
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

const REQUEST_BODY = {
  calculator: "vfd-sizer",
  inputs: { motorHp: 50, flaAmps: 62 },
  outputs: { vfdRatedAmps: 77, sizingMarginPct: 24 },
};

describe("autospec-ai against a local OpenAI-compat model server", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns findings against a well-behaved local server (Ollama happy path)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withAutospecAiApp(async (base) => {
        const res = await fetch(`${base}/api/autospec-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(REQUEST_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.summary).toContain("VFD");
        expect(json.findings[0].title).toBe("Adequate VFD headroom");
      });
      expect(mock.requestBodies.length).toBe(1);
      expect(mock.requestBodies[0].model).toBe("llama3.1");
    } finally {
      await mock.close();
    }
  });

  it("retries without JSON mode when the local server rejects response_format", async () => {
    const mock = await startMockLocalModel("reject-json-mode");
    setLocalEnv(mock.url);
    try {
      await withAutospecAiApp(async (base) => {
        const res = await fetch(`${base}/api/autospec-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(REQUEST_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.findings[0].title).toBe("Adequate VFD headroom");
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
      await withAutospecAiApp(async (base) => {
        const res = await fetch(`${base}/api/autospec-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(REQUEST_BODY),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.findings[0].title).toBe("Adequate VFD headroom");
      });
    } finally {
      await mock.close();
    }
  });

  it("returns a clean 502 (not a hang or crash) when the local server errors outright", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withAutospecAiApp(async (base) => {
        const res = await fetch(`${base}/api/autospec-ai`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(REQUEST_BODY),
        });
        expect(res.status).toBe(502);
      });
    } finally {
      await mock.close();
    }
  });
});
