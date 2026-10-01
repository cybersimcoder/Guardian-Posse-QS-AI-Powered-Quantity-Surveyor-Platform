// Public catalog metadata; generation and snapshot detail are owner-authenticated.

import { describe, it, expect, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

process.env.SESSION_SECRET ??= "evidence-package-route-smoke-secret";
const { generateToken } = await import("../middleware/security.js");
const { default: evidencePackagesRouter } = await import("./evidence-packages.js");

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

const ownerToken = generateToken("owner@example.test", false);

afterAll(async () => {
  await serverReady.catch(() => {});
  await new Promise<void>((res, rej) => server?.close(e => e ? rej(e) : res()));
});

async function get(path: string, headers?: HeadersInit) {
  await serverReady;
  const response = await fetch(`${baseUrl}${path}`, { headers });
  return { status: response.status, body: await response.text() };
}

describe("evidence-packages routes — metadata public, evidence authenticated", () => {
  it("GET /evidence-packages/ → 200 (list)", async () => {
    expect((await get("/evidence-packages/")).status).toBe(200);
  });
  it("rejects anonymous and header-claim package detail without returning evidence", async () => {
    const anonymous = await get("/evidence-packages/cmmc-l2?preview=1");
    const claimed = await get("/evidence-packages/cmmc-l2?preview=1", { "X-User-Email": "owner@example.test" });
    expect(anonymous.status).toBe(401);
    expect(claimed.status).toBe(401);
    expect(anonymous.body).not.toContain("observations");
    expect(claimed.body).not.toContain("observations");
  });
  it("rejects unauthenticated exact-snapshot verification and retired exports", async () => {
    expect((await get("/evidence-packages/snapshots/4a983c24-eceb-4d19-9d6d-a83d79580270/verify")).status).toBe(401);
    expect((await get("/evidence-packages/cmmc-l2/poam")).status).toBe(401);
  });
  it("retires every legacy POA&M and HTML export explicitly for signed-in owners", async () => {
    const headers = { Authorization: `Bearer ${ownerToken}` };
    const poam = await get("/evidence-packages/cmmc-l2/poam", headers);
    const collection = await get("/evidence-packages/cmmc-l2/evidence-collection", headers);
    const html = await get("/evidence-packages/cmmc-l2?format=html", headers);
    expect(poam.status).toBe(410);
    expect(collection.status).toBe(410);
    expect(html.status).toBe(410);
    expect(poam.body).toContain("static_poam_export_retired");
    expect(collection.body).toContain("static_evidence_collection_retired");
    expect(html.body).toContain("static_report_retired");
    expect(html.body).not.toContain("<html");
  });
});
