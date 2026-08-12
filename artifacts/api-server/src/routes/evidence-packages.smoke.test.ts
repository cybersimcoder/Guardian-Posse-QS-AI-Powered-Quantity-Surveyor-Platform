// ── Smoke guard: /api/evidence-packages routes ────────────────────────────────
// Public: GET / (list), GET /:domain (download/generate)

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import evidencePackagesRouter from "./evidence-packages.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/evidence-packages", evidencePackagesRouter);
  const s = http.createServer(app);
  s.listen(0, "127.0.0.1", () => { server = s; baseUrl = `http://127.0.0.1:${(s.address() as AddressInfo).port}`; resolve(); });
  s.on("error", reject);
});

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(path: string) { await serverReady; return { status: (await fetch(`${baseUrl}${path}`)).status }; }

describe("evidence-packages routes — public endpoints", () => {
  it("GET /evidence-packages/ → 200 (list)", async () => {
    expect((await get("/evidence-packages/")).status).toBe(200);
  });
  it("GET /evidence-packages/cmmc → non-500 (domain package)", async () => {
    expect((await get("/evidence-packages/cmmc")).status).toBeLessThan(500);
  });
});
