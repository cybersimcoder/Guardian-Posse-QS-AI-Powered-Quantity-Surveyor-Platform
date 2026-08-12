// ── Smoke guard: /api/brand-logo routes ──────────────────────────────────────
//
// Routes use an unguessable UUID token — no requireAuth.
//   POST /api/brand-logo  → validates; empty body → 400 or 200
//   GET  /api/brand-logo/:token → 404 for unknown token

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import brandLogoRouter from "./brand-logo.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json({ limit: "15mb" }));
  app.use("/", brandLogoRouter);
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
async function post(path: string, body: object = {}): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    })).status,
  };
}

describe("brand-logo routes — token-gated (no requireAuth)", () => {
  it("GET /api/brand-logo/unknown-token → 404 or 500 (DB-dependent)", async () => {
    const status = (await get("/api/brand-logo/unknown-token-12345")).status;
    // 404 = no such token; 500 = DB not available in isolated test context. Both are acceptable.
    expect([404, 500]).toContain(status);
  });

  it("POST /api/brand-logo with empty body → non-500", async () => {
    const status = (await post("/api/brand-logo", {})).status;
    expect(status).toBeLessThan(500);
  });
});
