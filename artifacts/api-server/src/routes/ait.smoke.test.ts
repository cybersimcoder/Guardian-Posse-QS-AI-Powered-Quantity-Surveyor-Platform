// ── Smoke guard: /api/ait AI Transparency routes ─────────────────────────────
//
// All ait routes are public (no auth middleware applied).
// Guards that each GET endpoint returns 200.
//
// Routes covered (all public GETs):
//   GET /ait/model-card
//   GET /ait/explainability
//   GET /ait/impact-assessment
//   GET /ait/risk-map
//   GET /ait/eu-ai-act
//   GET /ait/fairness-gate
//   GET /ait/chain-declaration

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import aitRouter from "./ait.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  // ait routes self-declare with /ait/* prefix, mount router at root
  app.use("/", aitRouter);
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

const PUBLIC_ENDPOINTS = [
  "/ait/model-card",
  "/ait/explainability",
  "/ait/impact-assessment",
  "/ait/risk-map",
  "/ait/eu-ai-act",
  "/ait/fairness-gate",
  "/ait/chain-declaration",
] as const;

describe("AIT public GET endpoints — all return 200", () => {
  for (const endpoint of PUBLIC_ENDPOINTS) {
    it(`GET ${endpoint} returns 200`, async () => {
      expect((await get(endpoint)).status).toBe(200);
    });
  }
});
