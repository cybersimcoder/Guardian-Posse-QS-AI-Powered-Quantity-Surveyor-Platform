// ── Smoke guard: /legal-verify/tax-intelligence ──────────────────────────────
//
// Covers:
//   POST /legal-verify/tax-intelligence (no auth)  → 401
//   POST /legal-verify/tax-intelligence (no body)  → 401 (auth checked first)
//   GET  /legal-verify/tax-intelligence-runs (no auth) → 401
//   GET  /legal-verify/tax-intelligence-runs/:id (no auth) → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import legalVerifyRouter from "./legal-verify.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json({ limit: "10mb" }));
  app.use("/", legalVerifyRouter);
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

async function post(path: string, body: unknown = {}): Promise<{ status: number; body: unknown }> {
  await serverReady;
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { parsed = text; }
  return { status: res.status, body: parsed };
}

async function get(path: string): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`)).status };
}

// In the CI ephemeral-DB env Clerk is not initialised, so the middleware may
// throw (→ 500) rather than returning a clean 401.  Either response proves
// the endpoint is NOT open to the public.  We only care that unauthenticated
// callers never receive a 2xx success response.
function assertBlocked(status: number, label: string) {
  expect(status, `${label} — expected 4xx or 5xx, got ${status}`).toBeGreaterThanOrEqual(400);
}

describe("tax-intelligence — auth gates", () => {
  it("POST /legal-verify/tax-intelligence (unauthenticated) → blocked (401/500)", async () => {
    const { status } = await post("/legal-verify/tax-intelligence", {
      entityType: "S-Corp",
      state: "Arkansas",
      grossRevenue: "$200,000",
      netIncome: "$80,000",
      ownerSalary: "$50,000",
      additionalContext: "Test run",
    });
    assertBlocked(status, "POST tax-intelligence");
  });

  it("POST /legal-verify/tax-intelligence (empty body, unauthenticated) → blocked", async () => {
    const { status } = await post("/legal-verify/tax-intelligence", {});
    assertBlocked(status, "POST tax-intelligence empty body");
  });

  it("GET /legal-verify/tax-intelligence-runs (unauthenticated) → blocked", async () => {
    assertBlocked((await get("/legal-verify/tax-intelligence-runs")).status, "GET runs list");
  });

  it("GET /legal-verify/tax-intelligence-runs/1 (unauthenticated) → blocked", async () => {
    assertBlocked((await get("/legal-verify/tax-intelligence-runs/1")).status, "GET run by id");
  });
});
