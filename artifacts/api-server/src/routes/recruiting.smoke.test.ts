// ── Smoke guard: /api/recruiting routes ──────────────────────────────────────
// optionalAuth — anonymous guest sessions allowed.
// GET /recruiting/jobs → 200 (public/guest)
// GET /recruiting/nav-stats → 200 (public/guest)

import { describe, it, expect, afterAll } from "vitest";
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

async function get(path: string) { await serverReady; return { status: (await fetch(`${baseUrl}${path}`)).status }; }

describe("recruiting routes — guest-accessible endpoints", () => {
  it("GET /recruiting/jobs → non-500", async () => { expect((await get("/recruiting/jobs")).status).toBeLessThan(500); });
  it("GET /recruiting/nav-stats → non-500", async () => { expect((await get("/recruiting/nav-stats")).status).toBeLessThan(500); });
  it("GET /recruiting/operational-readiness rejects an anonymous caller", async () => {
    expect((await get("/recruiting/operational-readiness")).status).toBe(401);
  });
});
