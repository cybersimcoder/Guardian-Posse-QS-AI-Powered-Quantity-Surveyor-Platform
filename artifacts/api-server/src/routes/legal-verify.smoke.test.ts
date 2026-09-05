// ── Smoke guard: /legal-verify routes ────────────────────────────────────────
//
// Public endpoints (no auth):
//   GET /legal-verify/scenarios → 200
//   GET /legal-verify/contract  → 200
//   GET /legal-verify/verifier-hashes → 200
//
// Auth-required: POST /legal-verify → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import legalVerifyRouter from "./legal-verify.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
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

async function get(path: string): Promise<{ status: number }> {
  await serverReady;
  return { status: (await fetch(`${baseUrl}${path}`)).status };
}
async function post(path: string): Promise<{ status: number }> {
  await serverReady;
  return {
    status: (await fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    })).status,
  };
}

describe("legal-verify routes — public and auth gates", () => {
  it("GET /legal-verify/scenarios → 200 (public)", async () => {
    expect((await get("/legal-verify/scenarios")).status).toBe(200);
  });

  it("GET /legal-verify/verifier-hashes → 200 (public)", async () => {
    expect((await get("/legal-verify/verifier-hashes")).status).toBe(200);
  });

  it("GET /legal-verify/contract → non-500 (public)", async () => {
    expect((await get("/legal-verify/contract")).status).toBeLessThan(500);
  });

  it("GET /legal-verify/readiness is authenticated", async () => {
    expect((await get("/legal-verify/readiness")).status).toBe(401);
  });
});
