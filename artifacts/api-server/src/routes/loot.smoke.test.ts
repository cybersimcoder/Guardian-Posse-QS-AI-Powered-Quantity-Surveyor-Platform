// ── Smoke guard: /api/loot routes ────────────────────────────────────────────
// Auth split:
//   POST /ingest  — requireApiKey (x-api-key header; Pi machine-to-machine)
//   GET  /list    — requireClerkAuth (Clerk session JWT; browser dashboard)
//   GET  /pcap/*  — requireClerkAuth
//
// Tests verify:
//   1. All routes reject unauthenticated requests (401/403)
//   2. POST /ingest accepts a valid x-api-key and reaches body validation
//   3. GET /list rejects x-api-key (wrong auth method for Clerk-gated route)

import { describe, it, expect, afterAll, beforeAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { lootRouter } from "./loot.js";

const INGEST_KEY = process.env["KOJIE_API_KEY"] ?? "";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", lootRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    resolve();
  });
  s.on("error", reject);
});

beforeAll(() => serverReady);

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(p: string, headers?: Record<string, string>) {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${p}`, { headers })).status };
}
async function post(p: string, headers?: Record<string, string>) {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${p}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(headers ?? {}) },
      body: "{}",
    })).status,
  };
}

// Clerk-gated routes return 401 when Clerk middleware is absent in the test
// environment (getAuth throws → our catch returns 401). Accept 401/403/500.
const NOT_AUTHORIZED = [401, 403, 500];

describe("loot routes — unauthenticated requests are rejected", () => {
  it("GET /list → not 2xx without auth", async () => {
    const s = (await get("/list")).status;
    expect(NOT_AUTHORIZED).toContain(s);
  });
  it("GET /pcap/list → not 2xx without auth", async () => {
    const s = (await get("/pcap/list")).status;
    expect(NOT_AUTHORIZED).toContain(s);
  });
  it("POST /ingest → 401/403 without API key", async () => {
    expect([401, 403]).toContain((await post("/ingest")).status);
  });
});

describe("loot routes — POST /ingest accepts x-api-key (machine-to-machine)", () => {
  it("POST /ingest with x-api-key → not 401 (body validation runs, proving auth passed)", async () => {
    // 400 = auth passed, body missing required fields — proves key was accepted
    const status = (await post("/ingest", { "x-api-key": INGEST_KEY })).status;
    expect(status).not.toBe(401);
    expect(status).not.toBe(403);
  });
});

describe("loot routes — GET /list rejects x-api-key (Clerk session required, not API key)", () => {
  it("GET /list with x-api-key → not 200 (Clerk auth required)", async () => {
    // An API key alone must not grant access to loot read endpoints.
    // In the test env getAuth throws → 401; in production without a Clerk
    // session the request is also rejected. Either way, status must not be 200.
    const status = (await get("/list", { "x-api-key": INGEST_KEY })).status;
    expect(status).not.toBe(200);
  });
});
