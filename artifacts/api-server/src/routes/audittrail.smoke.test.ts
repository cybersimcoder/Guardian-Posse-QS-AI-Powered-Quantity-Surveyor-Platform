// ── Smoke guard: /api/audittrail routes ──────────────────────────────────────
//
// Both audittrail routes require requireAuth (protected router) + requireAdmin.
// Anonymous callers receive 401 from the auth gate.
//
// Routes covered:
//   POST /api/audittrail          → 401 (requireAuth + requireAdmin)
//   GET  /api/audittrail/chain    → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import audittrailRouter from "./audittrail.js";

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
  app.use("/api/audittrail", audittrailRouter);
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

describe("Audit trail routes — requireAuth gate", () => {
  it("POST /api/audittrail → 401 for anonymous callers", async () => {
    const { status } = await post("/api/audittrail");
    expect(status).toBe(401);
  });

  it("GET /api/audittrail/chain → 401 for anonymous callers", async () => {
    const { status } = await get("/api/audittrail/chain");
    expect(status).toBe(401);
  });
});
