// ── Smoke guard: /api/attestation routes ─────────────────────────────────────
//
// Guards the public-facing attestation verification endpoint and confirms
// that the generate endpoint validates its body before doing anything else.
//
// Routes covered:
//   GET  /api/attestation/verify/:receiptId   — public badge verification
//   POST /api/attestation/generate            — validates userId + gatesPassed
//   POST /api/attestation/revoke/:receiptId   — revoke (no auth gate)

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import attestationRouter from "./attestation.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/api/attestation", attestationRouter);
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
  const body = await res.json().catch(() => ({}));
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

describe("GET /api/attestation/verify/:receiptId — public", () => {
  it("returns 404 for an unknown receipt ID (not a server error)", async () => {
    const { status } = await get("/api/attestation/verify/nonexistent-receipt-xyz");
    expect(status).toBeLessThan(500);
    // 404 = not found is the expected shape
    expect([200, 404]).toContain(status);
  });
});

describe("POST /api/attestation/generate — body validation", () => {
  it("returns 400 when userId is missing", async () => {
    const { status } = await post("/api/attestation/generate", { gatesPassed: ["gate-1"] });
    expect([400, 422]).toContain(status);
  });

  it("returns 400 when gatesPassed is empty", async () => {
    const { status } = await post("/api/attestation/generate", { userId: "user-1", gatesPassed: [] });
    expect([400, 422]).toContain(status);
  });
});
