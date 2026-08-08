// ─── Smoke guard: GET /api/recruiting/partner-bfs/featured  (task #814) ──────
//
// Brown Federal Services is a featured recruiting partner whose data is
// manually curated (no Paycom feed).  This guard confirms:
//
//   1. The endpoint exists and returns 200 with the expected envelope shape.
//   2. The partner object carries the canonical BFS constants.
//   3. The jobs array is returned (empty on a fresh ephemeral DB).
//   4. POST /jobs and DELETE /jobs/:id gate on auth (401 for anon callers).
//
// Strategy: spin up the real router against the ephemeral test DB that the
// test harness already provisions.  No DB mocking — the fresh DB has zero
// BFS rows, so jobs=[] and count=0 are the expected results.

import { describe, it, expect } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

// Import the router after the test DB has been initialised by the harness.
// The harness sets DATABASE_URL before tests run; @workspace/db picks it up.
import partnerBfsRouter from "./partner-bfs.js";

let server: http.Server;
let baseUrl: string;

// Server is started once before all tests in this file.
const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/api", partnerBfsRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    const addr = s.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
    resolve();
  });
  s.on("error", reject);
});

// Close the server after all tests.
import { afterAll } from "vitest";
afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close((e) => (e ? reject(e) : resolve()))
  );
});

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

async function get(path: string): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status, body: (await res.json()) as AnyJson };
}
async function post(path: string, body = {}): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as AnyJson };
}
async function del(path: string): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, { method: "DELETE" });
  return { status: res.status, body: (await res.json()) as AnyJson };
}

describe("GET /api/recruiting/partner-bfs/featured", () => {
  it("returns 200 with the expected response envelope", async () => {
    const { status, body } = await get("/api/recruiting/partner-bfs/featured");
    expect(status).toBe(200);
    expect(body).toHaveProperty("partner");
    expect(body).toHaveProperty("jobs");
    expect(body).toHaveProperty("count");
    expect(Array.isArray(body.jobs)).toBe(true);
    expect(typeof body.count).toBe("number");
  });

  it("partner object carries canonical BFS constants", async () => {
    const { body } = await get("/api/recruiting/partner-bfs/featured");
    const p = body.partner as {
      companyName: string; source: string; boardToken: string;
      careersUrl: string; website: string; tagline: string; description: string;
    };
    expect(p.companyName).toBe("Brown Federal Services");
    expect(p.source).toBe("partner-bfs");
    expect(p.boardToken).toBe("brownfederalservices");
    expect(p.careersUrl).toMatch(/paycomonline\.net/);
    expect(p.website).toMatch(/brownfederalservices\.com/);
    expect(p.tagline.length).toBeGreaterThan(0);
  });

  it("jobs array is empty on a fresh DB (no BFS rows seeded)", async () => {
    const { body } = await get("/api/recruiting/partner-bfs/featured");
    expect(body.jobs).toHaveLength(0);
    expect(body.count).toBe(0);
  });
});

describe("POST /api/recruiting/partner-bfs/jobs (admin gate)", () => {
  it("returns 401 for anonymous callers", async () => {
    const { status } = await post("/api/recruiting/partner-bfs/jobs", {
      externalId: "BFS-SMOKE-001",
      title: "Test Role",
      applyUrl: "https://example.com/apply",
    });
    expect(status).toBe(401);
  });
});

describe("DELETE /api/recruiting/partner-bfs/jobs/:externalId (admin gate)", () => {
  it("returns 401 for anonymous callers", async () => {
    const { status } = await del("/api/recruiting/partner-bfs/jobs/BFS-SMOKE-001");
    expect(status).toBe(401);
  });
});
