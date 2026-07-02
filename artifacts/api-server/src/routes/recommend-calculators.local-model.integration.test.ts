// ─── Recommend Calculators — local-model (Ollama/LM Studio) wiring test ─────
//
// Proves "AI_PROVIDER_DEFAULT=local" routes POST
// /api/projects/:id/recommend-calculators to a local OpenAI-compatible
// model server instead of the hosted OpenAI proxy, and that the
// request/response plumbing (endpoint resolution, body adaptation,
// JSON-mode fallback) actually works end to end.
//
// Distinct failure posture: like watchdog.ts, every AI failure path here
// degrades to a 200 response (never 502/504) — but the fallback here is a
// *computed* nuclearFallback(isNuclear, bac) list rather than a single
// static object, and a successful AI response is post-processed by the
// route itself (preFill values are merged with server-known preFillHints
// and recommendations are de-duplicated by slug) — behavior worth locking
// in independently of the AI wiring. recommend-calculators does NOT use
// fetchWithTimeout(); it builds its own AbortSignal.timeout() call, so a
// non-2xx local-server response and a JSON-mode rejection are the failure
// modes exercised here (a real timeout test would require the full 120s
// production budget, as with nuclear-ai). Its project/BOQ/risk lookups
// happen outside any try/catch, so this suite requires a real DATABASE_URL
// and seeds/cleans up its own project + BOQ row.

import { describe, it, expect, afterEach, beforeAll, afterAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { db } from "@workspace/db";
import { projectsTable, boqItemsTable } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import recommendCalculatorsRouter from "./recommend-calculators.js";

const hasDb = !!process.env.DATABASE_URL;
const d = hasDb ? describe : describe.skip;

type MockMode = "ok" | "reject-json-mode" | "duplicate-slugs" | "always-error";

function startMockLocalModel(mode: MockMode): Promise<{ url: string; close: () => Promise<void>; requestBodies: any[] }> {
  const requestBodies: any[] = [];
  const recsPayload = {
    recommendations: [
      { slug: "dcgl-calculator", label: "DCGL Calculator", reason: "Nuclear survey unit clearance.", confidence: "high", preFill: {} },
      { slug: "evm-calculator", label: "EVM Calculator", reason: "Track cost performance against BAC.", confidence: "high", preFill: { extra: "1" } },
    ],
  };
  const dupPayload = {
    recommendations: [
      { slug: "dcgl-calculator", label: "DCGL Calculator", reason: "First mention.", confidence: "high", preFill: {} },
      { slug: "dcgl-calculator", label: "DCGL Calculator (dup)", reason: "Duplicate slug, should be dropped.", confidence: "medium", preFill: {} },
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

      const payload = mode === "duplicate-slugs" ? dupPayload : recsPayload;
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(payload) } }] }));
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

async function withRecommendApp<T>(fn: (base: string) => Promise<T>): Promise<T> {
  const app = express();
  app.use(express.json());
  app.use("/api", recommendCalculatorsRouter);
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

d("recommend-calculators against a local OpenAI-compat model server", () => {
  let projectId: number;

  beforeAll(async () => {
    const [row] = await db.insert(projectsTable).values({
      name: "local-model-test: NRC nuclear decommissioning fixture project",
    }).returning({ id: projectsTable.id });
    projectId = row.id;
    await db.insert(boqItemsTable).values({
      projectId,
      description: "Radiological survey unit characterization",
      unit: "LS",
      plannedQuantity: 1,
      unitRate: 100000,
    });
  });

  afterAll(async () => {
    if (projectId) {
      await db.delete(boqItemsTable).where(eq(boqItemsTable.projectId, projectId));
      await db.delete(projectsTable).where(eq(projectsTable.id, projectId));
    }
  });

  afterEach(() => {
    process.env = { ...ORIGINAL_ENV };
  });

  it("returns live AI recommendations, merging server-known preFill hints, against a well-behaved local server", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withRecommendApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/recommend-calculators`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.source).toBe("ai");
        expect(json.recommendations.length).toBe(2);
        const evm = json.recommendations.find((r: any) => r.slug === "evm-calculator");
        // preFillHints (bac, computed server-side from BOQ) must be merged in
        // alongside the AI's own preFill value.
        expect(evm.preFill.bac).toBe("100000");
        expect(evm.preFill.extra).toBe("1");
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
      await withRecommendApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/recommend-calculators`, { method: "POST" });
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

  it("de-duplicates recommendations by slug, keeping only the first occurrence", async () => {
    const mock = await startMockLocalModel("duplicate-slugs");
    setLocalEnv(mock.url);
    try {
      await withRecommendApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/recommend-calculators`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.recommendations.length).toBe(1);
        expect(json.recommendations[0].reason).toBe("First mention.");
      });
    } finally {
      await mock.close();
    }
  });

  it("degrades to a 200 nuclear-aware fallback list (never 502) when the local server errors outright", async () => {
    const mock = await startMockLocalModel("always-error");
    setLocalEnv(mock.url);
    try {
      await withRecommendApp(async (base) => {
        const res = await fetch(`${base}/api/projects/${projectId}/recommend-calculators`, { method: "POST" });
        expect(res.status).toBe(200);
        const json = await res.json() as any;
        expect(json.source).toBe("fallback");
        // The fixture project's BOQ description contains "Radiological" so the
        // isNuclear heuristic should include nuclear-specific fallback tools.
        const slugs = json.recommendations.map((r: any) => r.slug);
        expect(slugs).toContain("dcgl-calculator");
      });
    } finally {
      await mock.close();
    }
  });

  it("returns 404 for a nonexistent project (checked before any AI call)", async () => {
    const mock = await startMockLocalModel("ok");
    setLocalEnv(mock.url);
    try {
      await withRecommendApp(async (base) => {
        const res = await fetch(`${base}/api/projects/999999999/recommend-calculators`, { method: "POST" });
        expect(res.status).toBe(404);
      });
      expect(mock.requestBodies.length).toBe(0);
    } finally {
      await mock.close();
    }
  });
});
