// ── Smoke guard: /api/loot routes ────────────────────────────────────────────
// requireApiKey on every route. Without key → 401.

import { describe, it, expect, afterAll } from "vitest";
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
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(p: string) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`)).status }; }
async function post(p: string) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status }; }

describe("loot routes — requireApiKey gate", () => {
  it("GET /list → 401/403 without API key", async () => {
    const status = (await get("/list")).status;
    expect([401, 403]).toContain(status);
  });
  it("POST /ingest → 401/403 without API key", async () => {
    const status = (await post("/ingest")).status;
    expect([401, 403]).toContain(status);
  });
});
