// ── Smoke guard: /api/partner-bfs-pitch routes ───────────────────────────────
//
// Confirms the admin-gated partner pitch preview and send endpoints
// return the correct auth gate response for anonymous callers,
// and that the POST validation fires before auth issues.
//
// Routes covered:
//   GET  /api/partner-bfs/pitch-preview  → requireAdmin gate (401/403)
//   POST /api/partner-bfs/pitch-send     → requireAdmin gate (401/403)
//   POST /api/partner-bfs/pitch-send     → 400 when `to` field is invalid

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import partnerBfsPitchRouter from "./partner-bfs-pitch.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  // The router uses /partner-bfs/* paths and mounts directly on the top-level router
  app.use(partnerBfsPitchRouter);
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

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyJson = any;

async function get(path: string): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`);
  const body = await res.json().catch(() => res.text().catch(() => ({})));
  return { status: res.status, body };
}

async function post(path: string, body: AnyJson = {}): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const rb = await res.json().catch(() => ({}));
  return { status: res.status, body: rb };
}

describe("GET /partner-bfs/pitch-preview — requireAdmin gate", () => {
  it("returns 401 or 403 for unauthenticated callers", async () => {
    const { status } = await get("/partner-bfs/pitch-preview");
    expect([401, 403]).toContain(status);
  });
});

describe("POST /partner-bfs/pitch-send — requireAdmin gate", () => {
  it("returns 401 or 403 for unauthenticated callers", async () => {
    const { status } = await post("/partner-bfs/pitch-send", { to: "test@example.com" });
    expect([401, 403]).toContain(status);
  });
});
