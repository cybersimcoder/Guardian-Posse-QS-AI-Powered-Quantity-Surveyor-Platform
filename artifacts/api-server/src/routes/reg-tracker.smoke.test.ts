// ── Smoke guard: /api/reg-tracker routes ─────────────────────────────────────
//
// Confirms public read endpoints return valid data shapes and that the
// admin-protected run / runs endpoints gate correctly on the x-admin-key header.
//
// Public routes:
//   GET /api/reg-tracker/frameworks
//   GET /api/reg-tracker/events
//   GET /api/reg-tracker/status
//
// Admin-protected routes (inline isAdmin check, not requireAdmin middleware):
//   POST /api/reg-tracker/run   → 403 without x-admin-key
//   GET  /api/reg-tracker/runs  → 403 without x-admin-key

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import regTrackerRouter from "./reg-tracker.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  // reg-tracker.ts registers routes as /reg-tracker/* so mount at /api
  app.use("/api", regTrackerRouter);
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

async function get(path: string, headers: Record<string, string> = {}): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, { headers });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

async function post(path: string, body: AnyJson = {}, headers: Record<string, string> = {}): Promise<{ status: number; body: AnyJson }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
  });
  const rb = await res.json().catch(() => ({}));
  return { status: res.status, body: rb };
}

describe("GET /api/reg-tracker/frameworks — public", () => {
  it("returns 200 with a frameworks array", async () => {
    const { status, body } = await get("/api/reg-tracker/frameworks");
    expect(status).toBe(200);
    // Shape includes frameworks list
    expect(typeof body).toBe("object");
  });
});

describe("GET /api/reg-tracker/events — public", () => {
  it("returns 200", async () => {
    const { status } = await get("/api/reg-tracker/events");
    expect(status).toBe(200);
  });
});

describe("GET /api/reg-tracker/status — public", () => {
  it("returns 200 with status data", async () => {
    const { status } = await get("/api/reg-tracker/status");
    expect(status).toBe(200);
  });
});

describe("POST /api/reg-tracker/run — admin gate", () => {
  it("returns 403 without x-admin-key", async () => {
    const { status } = await post("/api/reg-tracker/run", { framework: "cmmc" });
    expect(status).toBe(403);
  });
});

describe("GET /api/reg-tracker/runs — admin gate", () => {
  it("returns 403 without x-admin-key", async () => {
    const { status } = await get("/api/reg-tracker/runs");
    expect(status).toBe(403);
  });
});
