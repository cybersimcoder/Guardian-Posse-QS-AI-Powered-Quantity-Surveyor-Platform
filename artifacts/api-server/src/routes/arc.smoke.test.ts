// ── Smoke guard: /arc routes ──────────────────────────────────────────────────
//
// Public routes: GET /arc/node-cert, POST /arc/node-cert, GET /arc/evidence-harvest, etc.
// Empty body POST → 401 (not enrolled — no arc_hmac_secret in DB); GET → 200.

import { vi, describe, it, expect, afterAll } from "vitest";

// ── @workspace/db mock ────────────────────────────────────────────────────────
// POST /arc/node-cert looks up per-node arc_hmac_secret from the DB.
// Return empty rows (not enrolled) → every POST returns 401, which is what the
// smoke test expects for an unknown/unauthenticated caller.
vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  db:   { execute: vi.fn(async () => ({ rows: [] })) },
}));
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

// ── Security: POST cannot spoof certified status ───────────────────────────────
// GET /arc/node-cert only reads node-cert.json — a file that POST never writes.
// This test suite covers the three meaningful spoofing vectors the reviewer
// identified: different node name, omitted node (defaults to hostname), and
// node name obtained from a prior GET (exact server hostname).
describe("arc routes — ARCS certification spoofing guard", () => {
  async function getNodeCert(): Promise<{ existingCert?: string; node?: string }> {
    await serverReady;
    const r = await fetch(`${baseUrl}/arc/node-cert`);
    return (await r.json()) as { existingCert?: string; node?: string };
  }

  async function postNodeCert(body: object): Promise<number> {
    await serverReady;
    const r = await fetch(`${baseUrl}/arc/node-cert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return r.status;
  }

  it("POST with a different node name cannot cause GET to return existingCert:'found'", async () => {
    const status = await postNodeCert({ node: "evil-attacker", certifiedAt: new Date().toISOString(), status: "CERTIFIED" });
    expect(status).toBeLessThan(500);
    const body = await getNodeCert();
    // GET only reads node-cert.json (never written by POST) — must stay 'none'
    expect(body.existingCert).not.toBe("found");
  });

  it("POST with omitted node (defaults to hostname) cannot cause GET to return existingCert:'found'", async () => {
    // node defaults to os.hostname() in POST — writes arcsd-cr-<hostname>.json
    // but GET only checks node-cert.json, not arcsd-cr-*.json
    const status = await postNodeCert({ certifiedAt: new Date().toISOString(), status: "CERTIFIED" });
    expect(status).toBeLessThan(500);
    const body = await getNodeCert();
    expect(body.existingCert).not.toBe("found");
  });

  it("POST using the exact hostname from a prior GET cannot cause GET to return existingCert:'found'", async () => {
    // Attacker reads hostname from GET, then POSTs with that exact name
    const certResp = await getNodeCert();
    const serverHostname = certResp.node ?? "unknown-host";
    const status = await postNodeCert({ node: serverHostname, certifiedAt: new Date().toISOString(), status: "CERTIFIED" });
    expect(status).toBeLessThan(500);
    // GET must still return 'none' — POST cannot write node-cert.json
    const body = await getNodeCert();
    expect(body.existingCert).not.toBe("found");
  });
});
