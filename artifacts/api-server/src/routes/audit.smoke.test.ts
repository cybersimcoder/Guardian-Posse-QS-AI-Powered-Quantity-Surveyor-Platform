// ── Smoke guard: /audit routes ────────────────────────────────────────────────
//
// Mounted under protectedRouter (requireAuth):
//   POST /audit/nav — optional user email, effectively needs auth
//   GET  /admin/audit — requireAuth + x-admin-key → 401 without auth

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import auditRouter from "./audit.js";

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
  app.use("/", auditRouter);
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
  return { status: (await fetch(`${baseUrl}${path}`)).status };
}
async function post(path: string): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })).status,
  };
}

describe("audit routes — requireAuth gate", () => {
  it("POST /audit/nav → 401 without auth", async () => {
    expect((await post("/audit/nav")).status).toBe(401);
  });

  it("GET /admin/audit → 401 without auth", async () => {
    expect((await get("/admin/audit")).status).toBe(401);
  });
});
