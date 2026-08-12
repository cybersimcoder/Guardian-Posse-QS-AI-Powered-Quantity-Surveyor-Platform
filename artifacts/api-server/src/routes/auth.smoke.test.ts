// ── Smoke guard: /api/auth routes ────────────────────────────────────────────
// POST /auth/signup — public (creates lead/trial). Empty body → 400.
// GET  /auth/trial-status — public. Returns status JSON.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import authRouter from "./auth.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", authRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(p: string) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`)).status }; }
async function post(p: string, body: object = {}) { await serverReady; return { status: (await fetch(`${baseUrl}${p}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })).status }; }

describe("auth routes — public endpoints", () => {
  it("GET /auth/trial-status → non-500", async () => {
    expect((await get("/auth/trial-status")).status).toBeLessThan(500);
  });

  it("POST /auth/signup with empty body → non-500 (validation gate)", async () => {
    const status = (await post("/auth/signup", {})).status;
    expect(status).toBeLessThan(500);
  });
});
