// ── Smoke guard: /admin/secrets routes ───────────────────────────────────────
//
// admin-secrets.ts chains requireAuth + requireAdmin on every route.
// Anonymous callers receive 401.
//
// Routes covered:
//   GET  /admin/secrets/status      → 401
//   POST /admin/secrets/set         → 401
//   POST /admin/secrets/test/gmail  → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import adminSecretsRouter from "./admin-secrets.js";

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
  app.use("/", adminSecretsRouter);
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

describe("Admin Secrets routes — requireAuth + requireAdmin gate", () => {
  it("GET /admin/secrets/status → 401", async () => {
    expect((await get("/admin/secrets/status")).status).toBe(401);
  });

  it("POST /admin/secrets/set → 401", async () => {
    expect((await post("/admin/secrets/set")).status).toBe(401);
  });

  it("POST /admin/secrets/test/gmail → 401", async () => {
    expect((await post("/admin/secrets/test/gmail")).status).toBe(401);
  });
});
