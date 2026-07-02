// ─── Data Normalize — local-model (Ollama/LM Studio) wiring test ─────────────
//
// Same contract-level approach as document-assist.local-model.integration.test.ts
// (see that file for the full rationale), applied to data-normalize.ts — one
// of the 11 routes that had the withoutJsonMode()/extractJsonObject() retry
// pattern added without its own local-model integration test.
//
// This route was chosen as a second representative sample (alongside
// autospec-ai) because it has a materially different failure posture: on an
// unrecoverable AI error it does NOT fail the request — detectColumns()
// swallows the error and returns `{}`, so the endpoint still responds 200
// with `columns_detected: {}` and unconverted rows. That's a distinct code
// path worth its own coverage from routes that return 502/504 on AI failure.
//
// Exercises: resolveOpenAICompatEndpoint(), adaptChatBodyForEndpoint(), the
// JSON-mode-rejection retry, extractJsonObject()'s fenced-JSON recovery, and
// the graceful "AI failed, fall back to {} column map" path — through a real
// HTTP round trip against a tiny mock server speaking the OpenAI-compatible
// /v1/chat/completions contract.

import { describe, it, expect, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import dataNormalizeRouter from "./data-normalize.js";

type MockMode = "ok" | "reject-json-mode" | "fenced-with-preamble" | "always-error";

const CSV = [
  "Sample ID,Location,Nuclide,Result,Units",
  "S-001,Room 101,C-14,850,dpm/100cm2",
  "S-002,Room 102,C-14,1200,dpm/100cm2",
].join("\n");

function startMockLocalModel(mode: MockMode): Promise<{ url: string; close: () => Promise<void>; requestBodies: any[] }> {
  const requestBodies: any[] = [];
  const columnMapPayload = {
    "Sample ID": "sample_id",
    "Location": "location",
    "Nuclide": "nuclide",
    "Result": "result",
    "Units": "units",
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
        ? `Sure, here is the column mapping:\n\n\`\`\`json\n${JSON.stringify(columnMapPayload)}\n\`\`\`\n`
        : JSON.stringify(columnMapPayload);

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

async function withDataNormalizeApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", dataNormalizeRouter);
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

describe("data/normalize against a local OpenAI-compat model server", () => {
  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("detects columns via a well-behaved local server (Ollama happy path)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withDataNormalizeApp(async (base) => {
        const res = await fetch(`${base}/api/data/normalize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csv: CSV }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.success).toBe(true);
        expect(json.columns_detected["Result"]).toBe("result");
        expect(json.summary.converted).toBe(2);
        expect(json.rows[0].result_dpm_100cm2).toBe(850);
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
      await withDataNormalizeApp(async (base) => {
        const res = await fetch(`${base}/api/data/normalize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csv: CSV }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.columns_detected["Result"]).toBe("result");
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
      await withDataNormalizeApp(async (base) => {
        const res = await fetch(`${base}/api/data/normalize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csv: CSV }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.columns_detected["Nuclide"]).toBe("nuclide");
      });
    } finally {
      await mock.close();
    }
  });

  it("degrades gracefully (200 with empty column map) when the local server errors outright", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withDataNormalizeApp(async (base) => {
        const res = await fetch(`${base}/api/data/normalize`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ csv: CSV }),
        });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.success).toBe(true);
        expect(json.columns_detected).toEqual({});
        // Without a detected "result" column, no rows can be converted.
        expect(json.summary.converted).toBe(0);
      });
    } finally {
      await mock.close();
    }
  });
});
