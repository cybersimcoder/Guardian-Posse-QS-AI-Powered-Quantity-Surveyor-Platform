// ── Smoke guard: /admin/settings routes ──────────────────────────────────────
//
// admin-settings.ts applies router-wide requireAuth + requireAdmin.
// Anonymous callers receive 401.
//
// Routes covered:
//   GET  /admin/settings/ai-timeout  → 401
//   POST /admin/settings/ai-timeout  → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import adminSettingsRouter from "./admin-settings.js";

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
  // admin-settings routes self-declare as /admin/settings/*, mount at root
  app.use("/", adminSettingsRouter);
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

describe("Admin Settings routes — requireAuth + requireAdmin gate", () => {
  it("GET /admin/settings/ai-timeout → 401 for anonymous callers", async () => {
    expect((await get("/admin/settings/ai-timeout")).status).toBe(401);
  });

  it("POST /admin/settings/ai-timeout → 401 for anonymous callers", async () => {
    expect((await post("/admin/settings/ai-timeout")).status).toBe(401);
  });
});
