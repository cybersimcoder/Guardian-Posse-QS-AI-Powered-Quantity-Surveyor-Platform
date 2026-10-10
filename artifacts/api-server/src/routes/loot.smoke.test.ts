// ── Smoke guard: /api/loot routes ────────────────────────────────────────────
//
// Auth contract for this router:
//   POST /ingest        — requireApiKey      (Pi2 loot-sync.sh, machine-to-machine)
//   POST /pcap/upload   — requireApiKey      (Pi2 loot-sync.sh, machine-to-machine)
//   GET  /list          — requireClerkAuth   (browser dashboard)
//   GET  /pcap/list     — verified global operator only
//   GET  /pcap/download — requireApiKeyOrClerk (Pi nodes + browser LootViewer)
//   GET  /:id           — requireClerkAuth   (browser dashboard)
//
// In this test environment Clerk middleware is not installed, so requireClerkAuth
// catches the getAuth() call and returns 401. requireApiKey returns 401 when
// the x-api-key header is absent. /pcap/list is intentionally public — it only
// returns filenames, sizes, sha256Partial fingerprints, and timestamps; no file
// contents are ever exposed.

import { describe, it, expect, afterAll, beforeAll, vi } from "vitest";
vi.hoisted(() => vi.stubEnv("KOJIE_API_KEY", "synthetic-loot-smoke-ingest-fixture"));
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { lootRouter } from "./loot.js";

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
async function post(p: string, body = "{}"): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (
      await fetch(`${baseUrl}${p}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
      })
    ).status,
  };
}

describe("loot routes — auth gates enforced", () => {
  it("POST /ingest → 401 without x-api-key", async () => {
    const { status } = await post("/ingest");
    expect(status).toBe(401);
  });

  it("GET /list → 401 without Clerk session", async () => {
    const { status } = await get("/list");
    expect(status).toBe(401);
  });

  it("GET /pcap/list → 401 without a verified global operator", async () => {
    const { status } = await get("/pcap/list");
    // /pcap/list is intentionally public: only exposes filenames, sizes, and
    // sha256Partial fingerprints — no file contents. See loot.pcap.smoke.test.ts
    // for the full authorized chain tests.
    expect(status).toBe(401);
  });

  it("GET /pcap/download/test.pcap → 401 without x-api-key", async () => {
    const { status } = await get("/pcap/download/test.pcap");
    expect([401, 503]).toContain(status);
  });

  it("GET /:id → 401 without Clerk session", async () => {
    const { status } = await get("/LOOT-0000000000-SMOKE");
    expect(status).toBe(401);
  });
});
