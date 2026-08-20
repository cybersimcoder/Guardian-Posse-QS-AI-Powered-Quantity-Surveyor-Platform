// ── Smoke guard: /kojie routes ────────────────────────────────────────────────
//
// Public endpoints (no auth):
//   GET /kojie/identity → 200
//   GET /kojie/status   → 200
// Auth-required:
//   GET /kojie/pi/script/signed-url → 401

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import kojieHubRouter from "./kojie-hub.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", kojieHubRouter);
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

describe("kojie-hub routes — public and auth gates", () => {
  it("GET /kojie/identity → 200 or 403 (public, may need origin header)", async () => {
    const status = (await get("/kojie/identity")).status;
    expect([200, 403]).toContain(status);
  });

  it("GET /kojie/status → 200", async () => {
    expect((await get("/kojie/status")).status).toBe(200);
  });

  it("GET /kojie/pi/script/signed-url → 401 without auth", async () => {
    expect((await get("/kojie/pi/script/signed-url")).status).toBe(401);
  });

  it("keeps SovereignPi standalone package and manifest gated to a signed-in operator", async () => {
    expect((await get("/kojie/sovereignpi-standalone-bundle")).status).toBe(401);
    expect((await get("/kojie/sovereignpi-standalone-manifest")).status).toBe(401);
  });
});
