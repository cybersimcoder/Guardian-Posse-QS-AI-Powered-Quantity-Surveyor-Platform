// ── Smoke guard: /api/crm routes ─────────────────────────────────────────────
//
// CRM router has no router-level auth; routes are public for reads,
// writes may require auth internally per comment in index.ts.
// Test: GET /crm/contacts → 200; GET /crm/pipeline → 200 or similar.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { crmRouter } from "./crm.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/crm", crmRouter);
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

describe("CRM routes — public read endpoints", () => {
  it("GET /crm/contacts → 200", async () => {
    expect((await get("/crm/contacts")).status).toBe(200);
  });

  it("GET /crm/pipeline → 200", async () => {
    expect((await get("/crm/pipeline")).status).toBe(200);
  });

  it("GET /crm/dashboard → 200", async () => {
    expect((await get("/crm/dashboard")).status).toBe(200);
  });
});
