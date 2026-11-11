// ── Smoke guard: /verigate routes ────────────────────────────────────────────
//
// Anonymous requests cannot read owner-scoped runs:
//   POST /verigate/deep-check  → 400 (missing required body) or 200
//   GET  /verigate/runs        → 401
//   GET  /verigate/runs/:id    → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import verigateRouter from "./verigate.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", verigateRouter);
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

describe("verigate routes — anonymous access boundary", () => {
  it("GET /verigate/runs denies anonymous access", async () => {
    expect((await get("/verigate/runs")).status).toBe(401);
  });

  it("POST /verigate/deep-check with empty body → non-500", async () => {
    const status = (await post("/verigate/deep-check", {})).status;
    expect(status).toBeLessThan(500);
  });

  it("GET /verigate/runs/nonexistent denies anonymous access before lookup", async () => {
    const status = (await get("/verigate/runs/nonexistent")).status;
    expect(status).toBe(401);
  });
});
