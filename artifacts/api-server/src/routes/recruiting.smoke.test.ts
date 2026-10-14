// ── Smoke guard: /api/recruiting routes ──────────────────────────────────────
// optionalAuth — anonymous guest sessions allowed.
// GET /recruiting/jobs → 200 (public/guest)
// GET /recruiting/nav-stats → 200 (public/guest)

import { describe, it, expect, afterAll } from "vitest";
import { readFileSync } from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import recruitingRouter from "./recruiting.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", recruitingRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(path: string, session?: string) {
  await serverReady;
  const response = await fetch(`${baseUrl}${path}`, {
    headers: session ? { "X-Recruiting-Session": session } : undefined,
  });
  return { status: response.status, body: await response.json().catch(() => null) };
}

describe("recruiting routes — guest-accessible endpoints", () => {
  it("GET /recruiting/jobs → non-500", async () => { expect((await get("/recruiting/jobs")).status).toBeLessThan(500); });
  it("GET /recruiting/nav-stats → non-500", async () => { expect((await get("/recruiting/nav-stats")).status).toBeLessThan(500); });
  it("GET /recruiting/operational-readiness rejects an anonymous caller", async () => {
    expect((await get("/recruiting/operational-readiness")).status).toBe(401);
  });
});

describe("recruiter candidate resume upload isolation", () => {
  it("keeps per-scout candidate uploads out of the account holder's primary resume slot", () => {
    const source = readFileSync(new URL("./recruiting.ts", import.meta.url), "utf8");
    const start = source.indexOf('router.post(["/recruiting/scouts/:id/resume", "/recruiting/resumes"]');
    const end = source.indexOf('router.get("/recruiting/scouts/:scoutId/resumes/:resumeId/job-matches"', start);
    expect(start).toBeGreaterThanOrEqual(0);
    expect(end).toBeGreaterThan(start);
    expect(source.slice(start, end)).not.toContain("recruitingUserResumesTable");
  });
});

describe("Resume Vault job-match authorization and source validation", () => {
  const base = "/recruiting/vault/resume";
  const session = "vault-test-session";

  it("rejects anonymous access before loading any vault record", async () => {
    expect((await get(`${base}/scout/1/job-matches`)).status).toBe(401);
  });

  it("requires owner authentication for application evidence mutations", async () => {
    await serverReady;
    for (const method of ["POST", "DELETE"]) {
      const response = await fetch(`${baseUrl}${base}/application/1/document`, {
        method, headers: { "Content-Type": "application/json" },
        ...(method === "POST" ? { body: JSON.stringify({ source: "primary", resumeId: "me", consent: true }) } : {}),
      });
      expect(response.status).toBe(401);
    }
  });

  it("requires explicit retention permission before loading a candidate document", async () => {
    await serverReady;
    const response = await fetch(`${baseUrl}${base}/application/1/document`, {
      method: "POST", headers: { "Content-Type": "application/json", "X-Recruiting-Session": session },
      body: JSON.stringify({ source: "primary", resumeId: "me" }),
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "resume_retention_permission_required" });
  });

  it("accepts only known source names and source-specific ID formats", async () => {
    expect((await get(`${base}/other/1/job-matches`, session)).body).toEqual({ error: "bad_source" });
    expect((await get(`${base}/scout/1abc/job-matches`, session)).body).toEqual({ error: "bad_id" });
    expect((await get(`${base}/application/0/job-matches`, session)).body).toEqual({ error: "bad_id" });
    expect((await get(`${base}/primary/1/job-matches`, session)).body).toEqual({ error: "bad_id" });
  });
});
