// ── Smoke guard: /api/loot routes ────────────────────────────────────────────
//
// Auth contract for this router:
//   GET  /list          — intentionally PUBLIC (no auth). Dashboard reads it without a key.
//   POST /ingest        — requireApiKey (Pi2 loot-sync.sh posts here)
//   GET  /pcap/list     — intentionally PUBLIC (no auth). Dashboard reads it without a key.
//   GET  /pcap/download — requireApiKey (accepts x-api-key OR Authorization: Bearer)
//   GET  /:id           — requireApiKey
//
// The full PCAP chain (list + download + path-traversal guard) is covered by
// the companion loot.pcap.smoke.test.ts suite.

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
  await new Promise<void>((res, rej) => server?.close(e => (e ? rej(e) : res())));
});

async function get(p: string): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${p}`)).status };
}
async function post(p: string): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (
      await fetch(`${baseUrl}${p}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
  };
}

describe("loot routes — public endpoints (no API key required)", () => {
  it("GET /list → 200 (public for dashboard)", async () => {
    // /list is intentionally public — no authentication gate.
    const { status } = await get("/list");
    expect(status).toBe(200);
  });

  it("GET /pcap/list → 200 (public for dashboard)", async () => {
    // /pcap/list is intentionally public — no authentication gate.
    const { status } = await get("/pcap/list");
    expect(status).toBe(200);
  });
});

describe("loot routes — requireApiKey gate (401 or 503 without key)", () => {
  it("POST /ingest → 401 or 503 without API key", async () => {
    const { status } = await post("/ingest");
    expect([401, 503]).toContain(status);
  });

  it("GET /pcap/download/test.pcap → 401 or 503 without API key", async () => {
    const { status } = await get("/pcap/download/test.pcap");
    expect([401, 503]).toContain(status);
  });
});
