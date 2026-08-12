// ── Smoke guard: /api/admin/analytics routes ──────────────────────────────────
//
// The analytics route uses an internal x-admin-key check (not Clerk/session auth).
// Missing or wrong key → 403.
//
// Routes covered:
//   GET /admin/analytics/summary  → 403 without x-admin-key
//   GET /admin/analytics/summary  → 403 with a wrong key

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import analyticsRouter from "./analytics.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", analyticsRouter);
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

describe("GET /admin/analytics/summary — x-admin-key gate", () => {
  it("returns 403 without x-admin-key header", async () => {
    const { status } = await get("/admin/analytics/summary");
    expect(status).toBe(403);
  });

  it("returns 403 with a wrong x-admin-key", async () => {
    const { status } = await get("/admin/analytics/summary", {
      "x-admin-key": "definitely-wrong-key",
    });
    expect(status).toBe(403);
  });
});
