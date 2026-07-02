// ─── Platform Watchdog — local-model (Ollama/LM Studio) wiring test ─────────
//
// Proves "AI_PROVIDER_DEFAULT=local" routes POST /api/projects/:id/watchdog
// to a local OpenAI-compatible model server instead of the hosted OpenAI
// proxy, and that the request/response plumbing (endpoint resolution, body
// adaptation, JSON-mode fallback) actually works end to end.
//
// Distinct failure posture vs. every other local-model suite in this repo:
// watchdog NEVER returns a 502/504 to the caller on an AI failure — every
// failure path (JSON-mode rejection that isn't recoverable, non-2xx AI
// response, unparsable JSON) degrades to a 200 response containing the
// static FALLBACK report merged with the real, DB-derived `moduleHealth`
// array and `source: "fallback"`. This is the "fallback report on AI error"
// posture named in the task brief. Unlike document-assist/nuclear-ai/
// compliance-review, watchdog's DB reads are NOT wrapped in a try/catch —
// the project lookup happens outside any try/catch shielding, so this suite
// requires a real DATABASE_URL and seeds/cleans up its own project row.

import { describe, it, expect, afterEach, beforeAll, afterAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { db } from "@workspace/db";
import { projectsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import watchdogRouter from "./watchdog.js";

const hasDb = !!process.env.DATABASE_URL;
const d = hasDb ? describe : describe.skip;

type MockMode = "ok" | "reject-json-mode" | "fenced-with-preamble" | "always-error" | "unparsable-json";

function startMockLocalModel(mode: MockMode): Promise<{ url: string; close: () => Promise<void>; requestBodies: any[] }> {
  const requestBodies: any[] = [];
  const reportPayload = {
    brief: "Project is progressing normally; no cross-module anomalies detected.",
    crossAlerts: [{ text: "No SCADA/cyber conflicts found.", severity: "medium", modules: ["SCADA Tag Register", "Cybersecurity"] }],
    dataGaps: [{ module: "OEE Dashboard", gap: "No OEE records", impact: "Cannot assess availability trend." }],
    topItems: [{ text: "Add OEE records for the current period.", module: "OEE Dashboard", action: "Log a new OEE entry." }],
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
        ? `Here is the watchdog report:\n\n\`\`\`json\n${JSON.stringify(reportPayload)}\n\`\`\`\n`
        : mode === "unparsable-json"
        ? "The watchdog is unable to produce a structured report right now."
        : JSON.stringify(reportPayload);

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

async function withWatchdogApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", watchdogRouter);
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

d("watchdog against a local OpenAI-compat model server", () => {
  let projectId: number;

  beforeAll(async () => {
    const [row] = await db.insert(projectsTable).values({
      name: "local-model-test: watchdog fixture project",
    }).returning({ id: projectsTable.id });
    projectId = row.id;
  });

  afterAll(async () => {
    if (projectId) await db.delete(projectsTable).where(eq(projectsTable.id, projectId));
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns a live AI report against a well-behaved local server (Ollama happy path)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withWatchdogApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/watchdog`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.source).toBe("ai");
        expect(json.brief).toContain("progressing normally");
        expect(Array.isArray(json.moduleHealth)).toBe(true);
        expect(json.moduleHealth.length).toBeGreaterThan(0);
      });
      expect(mock.requestBodies.length).toBe(1);
      expect(mock.requestBodies[0].model).toBe("llama3.1");
      expect(mock.requestBodies[0].max_tokens).toBe(1200);
    } finally {
      await mock.close();
    }
  });

  it("retries without JSON mode when the local server rejects response_format", async () => {
    const mock = await startMockLocalModel("reject-json-mode");
    setLocalEnv(mock.url);
    try {
      await withWatchdogApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/watchdog`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.source).toBe("ai");
      });
      expect(mock.requestBodies.length).toBe(2);
      expect(mock.requestBodies[0].response_format).toEqual({ type: "json_object" });
      expect(mock.requestBodies[1].response_format).toBeUndefined();
    } finally {
      await mock.close();
    }
  });

  it("degrades to a 200 fallback report (never 502) when the local server errors outright", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withWatchdogApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/watchdog`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.source).toBe("fallback");
        expect(json.brief).toContain("initializing");
        // The fallback report is still merged with real, DB-derived module health.
        expect(Array.isArray(json.moduleHealth)).toBe(true);
        expect(json.moduleHealth.length).toBeGreaterThan(0);
      });
    } finally {
      await mock.close();
    }
  });

  it("degrades to a 200 fallback report when the model's JSON cannot be recovered", async () => {
    const mock = await startMockLocalModel("unparsable-json");
    setLocalEnv(mock.url);
    try {
      await withWatchdogApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/watchdog`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.source).toBe("fallback");
      });
    } finally {
      await mock.close();
    }
  });

  it("returns 404 for a nonexistent project (checked before any AI call)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withWatchdogApp(async (base) => {
        const res = await fetch(`${base}/api/projects/999999999/watchdog`, { method: "POST" });
        expect(res.status).toBe(404);
      });
      expect(mock.requestBodies.length).toBe(0);
    } finally {
      await mock.close();
    }
  });
});
