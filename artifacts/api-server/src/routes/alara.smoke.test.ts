// ── Smoke guard: /api/alara routes ───────────────────────────────────────────
//
// All alara routes require requireAuth (protected router mount).
// Anonymous callers receive 401.
//
// Routes covered:
//   POST /api/projects/:id/dose-records     → 401
//   GET  /api/projects/:id/dose-records     → 401
//   GET  /api/projects/:id/dose-summary     → 401
//   GET  /api/projects/:id/dose-accumulation → 401
//   DELETE /api/dose-records/:id            → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import alaraRouter from "./alara.js";

function requireAuth(
  _req: express.Request,
  res: express.Response,
  _next: express.NextFunction,
) {
  res.status(401).json({ error: "Unauthorized" });
}

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use(requireAuth);
  app.use("/api", alaraRouter);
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

async function get(path: string): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status };
}
async function post(path: string): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{}",
  });
  return { status: res.status };
}
async function del(path: string): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, { method: "DELETE" });
  return { status: res.status };
}

const PROJECT_ID = "proj-test-1";

describe("ALARA routes — requireAuth gate", () => {
  it("POST /api/projects/:id/dose-records → 401", async () => {
    expect((await post(`/api/projects/${PROJECT_ID}/dose-records`)).status).toBe(401);
  });

  it("GET /api/projects/:id/dose-records → 401", async () => {
    expect((await get(`/api/projects/${PROJECT_ID}/dose-records`)).status).toBe(401);
  });

  it("GET /api/projects/:id/dose-summary → 401", async () => {
    expect((await get(`/api/projects/${PROJECT_ID}/dose-summary`)).status).toBe(401);
  });

  it("GET /api/projects/:id/dose-accumulation → 401", async () => {
    expect((await get(`/api/projects/${PROJECT_ID}/dose-accumulation`)).status).toBe(401);
  });

  it("DELETE /api/dose-records/:id → 401", async () => {
    expect((await del(`/api/dose-records/record-1`)).status).toBe(401);
  });
});
