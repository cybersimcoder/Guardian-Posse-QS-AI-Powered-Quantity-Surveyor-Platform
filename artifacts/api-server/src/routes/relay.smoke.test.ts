// ── Smoke guard: relay routes ─────────────────────────────────────────────────
//
// Public endpoints: GET /relay/status, GET /relay/identity
// Admin endpoints: require auth.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import relayRouter from "./relay.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", relayRouter);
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

describe("relay routes — public status endpoints", () => {
  it("GET /relay/status → 200", async () => {
    expect((await get("/relay/status")).status).toBe(200);
  });

  it("GET /relay/identity → 200", async () => {
    expect((await get("/relay/identity")).status).toBe(200);
  });
});
