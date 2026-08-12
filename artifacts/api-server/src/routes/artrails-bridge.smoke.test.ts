// ── Smoke guard: /artrails routes ────────────────────────────────────────────
//
// artrails-bridge.ts has mixed auth:
//   Public (no auth): /artrails/intelligence, /artrails/status, /artrails/receipts,
//                     /artrails/pq-status, /artrails/ai-govern-log, /artrails/brand-manifest
//   API-key gated (x-api-key = KOJIE_API_KEY): /artrails/telemetry, /artrails/vcg-gate,
//                                              /artrails/spiderclaw, /artrails/ai-govern

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import artailsBridgeRouter from "./artrails-bridge.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  // Router declares /artrails/* paths, mount at root
  app.use("/", artailsBridgeRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => {
    server = s;
    baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`;
    resolve();
  });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((resolve, reject) =>
    server?.close(e => (e ? reject(e) : resolve())),
  );
});

async function get(path: string, headers: Record<string, string> = {}): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  return { status: res.status };
}
async function post(path: string, headers: Record<string, string> = {}): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: "{}",
  });
  return { status: res.status };
}

describe("ARTrails public GET endpoints — return 200", () => {
  it("GET /artrails/intelligence → 200", async () => {
    expect((await get("/artrails/intelligence")).status).toBe(200);
  });

  it("GET /artrails/status → 200", async () => {
    expect((await get("/artrails/status")).status).toBe(200);
  });

  it("GET /artrails/receipts → 200", async () => {
    expect((await get("/artrails/receipts")).status).toBe(200);
  });

  it("GET /artrails/pq-status → 200", async () => {
    expect((await get("/artrails/pq-status")).status).toBe(200);
  });

  it("GET /artrails/brand-manifest → 200", async () => {
    expect((await get("/artrails/brand-manifest")).status).toBe(200);
  });
});

describe("ARTrails API-key gated endpoints — 401/403 without key", () => {
  it("POST /artrails/telemetry → 401 without x-api-key", async () => {
    expect((await post("/artrails/telemetry")).status).toBe(401);
  });

  it("POST /artrails/vcg-gate → 401 without x-api-key", async () => {
    expect((await post("/artrails/vcg-gate")).status).toBe(401);
  });
});
