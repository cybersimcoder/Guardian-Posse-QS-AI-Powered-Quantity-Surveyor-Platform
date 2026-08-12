// ── Smoke guard: /wup routes ──────────────────────────────────────────────────
//
// Public: GET /wup/check, GET /wup/download/:id
// Auth:   POST /wup/release → requireAuth + requireSuperAdmin → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import wupRouter from "./wup.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/wup", wupRouter);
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

describe("wup routes — public and auth gates", () => {
  it("GET /wup/check → non-500 (public)", async () => {
    expect((await get("/wup/check")).status).toBeLessThan(500);
  });

  it("POST /wup/release → 401 without auth (superAdmin required)", async () => {
    expect((await post("/wup/release", {})).status).toBe(401);
  });
});
