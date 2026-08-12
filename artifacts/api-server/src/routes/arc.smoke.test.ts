// ── Smoke guard: /arc routes ──────────────────────────────────────────────────
//
// Public routes: GET /arc/node-cert, POST /arc/node-cert, GET /arc/evidence-harvest, etc.
// Empty body POST → 400 validation; GET → 200.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import arcRouter from "./arc.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", arcRouter);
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

describe("arc routes — public endpoints", () => {
  it("GET /arc/node-cert → non-500", async () => {
    expect((await get("/arc/node-cert")).status).toBeLessThan(500);
  });

  it("POST /arc/node-cert with empty body → non-500", async () => {
    const status = (await post("/arc/node-cert", {})).status;
    expect(status).toBeLessThan(500);
  });

  it("GET /arc/evidence-harvest → non-500", async () => {
    expect((await get("/arc/evidence-harvest")).status).toBeLessThan(500);
  });
});
