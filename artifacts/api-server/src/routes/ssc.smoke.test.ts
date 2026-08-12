// ── Smoke guard: /api/ssc routes ─────────────────────────────────────────────
//
// Routes:
//   POST /ssc/bundle-access-request   — public → 400 (missing fields)
//   GET  /ssc/bundle-access-check     — requireAuth → 401
//   GET  /ssc/bundle-access-requests  — requireAuth + requireAdmin → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import sscRouter from "./ssc.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", sscRouter);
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

describe("SSC routes — auth and validation gates", () => {
  it("POST /ssc/bundle-access-request with empty body → 400 (validation)", async () => {
    const status = (await post("/ssc/bundle-access-request", {})).status;
    expect(status).toBe(400);
  });

  it("GET /ssc/bundle-access-check → 401 without auth", async () => {
    expect((await get("/ssc/bundle-access-check")).status).toBe(401);
  });

  it("GET /ssc/bundle-access-requests → 401 without auth", async () => {
    expect((await get("/ssc/bundle-access-requests")).status).toBe(401);
  });
});
