// ── Smoke guard: /api/ai-risk-register routes ────────────────────────────────
//
// All ai-risk routes require a verified authenticated email (req.verifiedEmail);
// callers without auth receive 401.
//
// Routes covered:
//   GET  /api/ai-risk-register          → 401 without auth
//   POST /api/ai-risk-register          → 401 without auth
//   POST /api/ai-risk-register/seed     → 401 without auth

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import aiRiskRouter from "./ai-risk.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  // ai-risk routes self-register as /api/ai-risk-register/*, mount at root
  app.use("/", aiRiskRouter);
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

async function get(path: string): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`);
  return { status: res.status };
}

async function post(path: string, body: AnyJson = {}): Promise<{ status: number }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status };
}

describe("AI Risk Register routes — auth gate", () => {
  it("GET /api/ai-risk-register → 401 without auth", async () => {
    const { status } = await get("/api/ai-risk-register");
    expect(status).toBe(401);
  });

  it("POST /api/ai-risk-register → 401 without auth", async () => {
    const { status } = await post("/api/ai-risk-register", { title: "Test risk" });
    expect(status).toBe(401);
  });

  it("POST /api/ai-risk-register/seed → 401 without auth", async () => {
    const { status } = await post("/api/ai-risk-register/seed");
    expect(status).toBe(401);
  });
});
