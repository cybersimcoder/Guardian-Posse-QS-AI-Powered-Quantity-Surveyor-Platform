// ── Smoke guard: /api/compliance routes ──────────────────────────────────────
//
// Routes (no per-route auth, public):
//   GET /api/regulations         → 200
//   GET /api/projects/:id/compliance-events   → 200 or 404
//   GET /api/projects/:id/compliance-events.csv → 200 or 404

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import complianceRouter from "./compliance.js";

let server: http.Server;
let baseUrl: string;

const serverReady = new Promise<void>((resolve, reject) => {
  const app = express();
  app.use(express.json());
  app.use("/", complianceRouter);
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

describe("compliance routes — public endpoints", () => {
  it("GET /regulations → 200 (public)", async () => {
    expect((await get("/regulations")).status).toBe(200);
  });

  it("GET /projects/nonexistent/compliance-events → non-500", async () => {
    const status = (await get("/projects/nonexistent/compliance-events")).status;
    expect(status).toBeLessThan(500);
  });
});
