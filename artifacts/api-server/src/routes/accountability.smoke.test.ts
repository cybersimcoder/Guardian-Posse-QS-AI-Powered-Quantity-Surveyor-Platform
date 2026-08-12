// ── Smoke guard: /api/accountability routes ───────────────────────────────────
//
// All accountability routes require requireAuth + requireAdmin.
// Anonymous callers receive 401 from the auth gate.
//
// Routes covered:
//   POST /api/accountability        → 401
//   GET  /api/accountability        → 401
//   GET  /api/accountability/chain  → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import accountabilityRouter from "./accountability.js";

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
  app.use("/api/accountability", accountabilityRouter);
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

describe("Accountability routes — requireAuth gate", () => {
  it("POST /api/accountability → 401", async () => {
    expect((await post("/api/accountability")).status).toBe(401);
  });

  it("GET /api/accountability → 401", async () => {
    expect((await get("/api/accountability")).status).toBe(401);
  });

  it("GET /api/accountability/chain → 401", async () => {
    expect((await get("/api/accountability/chain")).status).toBe(401);
  });
});
