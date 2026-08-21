/**
 * ARCS certification path — integration tests.
 *
 * Tests BOTH the legitimate cert path (node-cert.json written by the local
 * certifier exists) AND the three spoofing vectors (unauthenticated POST to
 * /arc/node-cert cannot cause GET to return existingCert:"found").
 *
 * Uses vi.mock("node:fs") — hoisted before arc.ts is imported — so the tests
 * control fs state without needing /var/lib/gp-arc on disk or ARC_CERT_DIR
 * overrides.
 */
import { vi, describe, it, expect, beforeAll, afterAll, beforeEach, afterEach } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";

// ── @workspace/db mock ────────────────────────────────────────────────────────
// POST /arc/node-cert now looks up the per-node arc_hmac_secret from the DB.
// Return empty rows for all nodes so every POST gets 401 ("not enrolled"),
// which is exactly what the spoofing-guard and HMAC-gate tests expect.
vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn(async () => ({ rows: [] })) },
  db:   { execute: vi.fn(async () => ({ rows: [] })) },
}));

// ── fs mock (must be declared before any import that transitively uses node:fs)
vi.mock("node:fs", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:fs")>();
  return {
    ...actual,
    existsSync:    vi.fn(() => false),
    readFileSync:  vi.fn(() => { throw Object.assign(new Error("ENOENT"), { code: "ENOENT" }); }),
    writeFileSync: vi.fn(),
    mkdirSync:     vi.fn(),
  };
});

// Import after mock is registered
import * as fsMod from "node:fs";
import arcRouter from "./arc.js";

// ── Shared test server ─────────────────────────────────────────────────────────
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

async function nodeCertGet(): Promise<{ status: number; body: Record<string, unknown> }> {
  await serverReady;
  const r = await fetch(`${baseUrl}/arc/node-cert`);
  return { status: r.status, body: (await r.json()) as Record<string, unknown> };
}

async function nodeCertPost(payload: object): Promise<number> {
  await serverReady;
  const r = await fetch(`${baseUrl}/arc/node-cert`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return r.status;
}

// ── Legitimate cert path ───────────────────────────────────────────────────────
// certify-pi-node.sh writes /var/lib/gp-arc/node-cert.json locally.
// GET /arc/node-cert reads ONLY this file (never arcsd-cr-*.json written by POST).
describe("arc — legitimate certification path", () => {
  beforeEach(() => {
    vi.mocked(fsMod.existsSync).mockReset();
    vi.mocked(fsMod.readFileSync).mockReset();
    vi.mocked(fsMod.writeFileSync).mockReset();
    vi.mocked(fsMod.mkdirSync).mockReset();
  });

  it("GET returns existingCert:'found' and certIssuedAt when node-cert.json exists", async () => {
    const certData = { certifiedAt: "2026-08-21T00:00:00Z", status: "CERTIFIED", nodeId: "hub-20260821" };
    vi.mocked(fsMod.existsSync).mockReturnValue(true);
    vi.mocked(fsMod.readFileSync).mockReturnValue(JSON.stringify(certData));

    const { status, body } = await nodeCertGet();
    expect(status).toBe(200);
    expect(body.existingCert).toBe("found");
    expect(body.certIssuedAt).toBe("2026-08-21T00:00:00Z");
  });

  it("GET returns existingCert:'none' when node-cert.json is absent", async () => {
    vi.mocked(fsMod.existsSync).mockReturnValue(false);

    const { status, body } = await nodeCertGet();
    expect(status).toBe(200);
    expect(body.existingCert).toBe("none");
    expect(body.certIssuedAt).toBeNull();
  });
});

// ── Enrollment gate ────────────────────────────────────────────────────────────
// POST /arc/node-cert requires the uploading Pi to be enrolled in the Hub DB
// with a per-node arc_hmac_secret.  The DB mock above returns empty rows (not
// enrolled) so every POST receives 401 and no cert file is written.
describe("arc — POST /arc/node-cert enrollment gate", () => {
  beforeEach(() => {
    vi.mocked(fsMod.existsSync).mockReturnValue(false);
    vi.mocked(fsMod.readFileSync).mockImplementation(() => {
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    });
    vi.mocked(fsMod.writeFileSync).mockReset();
    vi.mocked(fsMod.mkdirSync).mockReset();
  });

  it("POST without hmacSig returns 401 (not enrolled) and does not write cert file", async () => {
    const status = await nodeCertPost({
      node: "sovereign-pi-1",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      // hmacSig intentionally omitted
    });
    expect(status).toBe(401);
    expect(vi.mocked(fsMod.writeFileSync)).not.toHaveBeenCalled();
  });

  it("POST with any hmacSig returns 401 (not enrolled) and does not write cert file", async () => {
    const status = await nodeCertPost({
      node: "sovereign-pi-1",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hmacSig: "deadbeef00000000000000000000000000000000000000000000000000000000",
    });
    expect(status).toBe(401);
    expect(vi.mocked(fsMod.writeFileSync)).not.toHaveBeenCalled();
  });
});

// ── Misconfiguration guard ─────────────────────────────────────────────────────
// If ARC_SIGNING_SECRET === SESSION_SECRET the server must fail-closed (500)
// rather than risk restoring the Pi→platform credential escalation path.
describe("arc — POST /arc/node-cert ARC=SESSION misconfiguration guard", () => {
  it("returns 500 when ARC_SIGNING_SECRET equals SESSION_SECRET", async () => {
    const savedArc  = process.env.ARC_SIGNING_SECRET;
    const savedSess = process.env.SESSION_SECRET;
    const sharedKey = "shared-secret-misconfigured-deploy-regression";
    process.env.ARC_SIGNING_SECRET = sharedKey;
    process.env.SESSION_SECRET     = sharedKey;
    try {
      const status = await nodeCertPost({
        node:          "test-pi-node",
        status:        "CERTIFIED",
        assuranceScore: 90,
        certifiedAt:   new Date().toISOString(),
        hmacSig:       "a".repeat(64),
      });
      expect(status, "equal ARC and session secrets must return 500 (fail-closed)").toBe(500);
    } finally {
      if (savedArc  !== undefined) process.env.ARC_SIGNING_SECRET = savedArc;
      else delete process.env.ARC_SIGNING_SECRET;
      if (savedSess !== undefined) process.env.SESSION_SECRET = savedSess;
      else delete process.env.SESSION_SECRET;
    }
  });
});

// ── Certification spoofing guard ───────────────────────────────────────────────
// POST /arc/node-cert writes arcsd-cr-<node>.json (not node-cert.json).
// GET must never return existingCert:"found" purely from a POST upload.
// Without valid HMAC, POST returns 401 and writes nothing.
describe("arc — ARCS certification spoofing guard", () => {
  beforeEach(() => {
    // All tests in this block run with no cert file present
    vi.mocked(fsMod.existsSync).mockReturnValue(false);
    vi.mocked(fsMod.readFileSync).mockImplementation(() => {
      throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
    });
    vi.mocked(fsMod.writeFileSync).mockReset();
    vi.mocked(fsMod.mkdirSync).mockReset();
  });

  it("POST with a different node name cannot cause GET to return existingCert:'found'", async () => {
    // POST rejected with 401 (no valid HMAC) — no file written
    const postStatus = await nodeCertPost({ node: "evil-attacker", certifiedAt: new Date().toISOString(), status: "CERTIFIED" });
    expect(postStatus).toBe(401);
    const { body } = await nodeCertGet();
    expect(body.existingCert).not.toBe("found");
  });

  it("POST with omitted node (defaults to server hostname) cannot cause GET to return existingCert:'found'", async () => {
    const postStatus = await nodeCertPost({ certifiedAt: new Date().toISOString(), status: "CERTIFIED" });
    expect(postStatus).toBe(401);
    const { body } = await nodeCertGet();
    expect(body.existingCert).not.toBe("found");
  });

  it("POST using the exact hostname from a prior GET cannot cause GET to return existingCert:'found'", async () => {
    const getResp = await nodeCertGet();
    const serverNode = String(getResp.body.node ?? "unknown");
    const postStatus = await nodeCertPost({ node: serverNode, certifiedAt: new Date().toISOString(), status: "CERTIFIED" });
    expect(postStatus).toBe(401);
    const { body } = await nodeCertGet();
    expect(body.existingCert).not.toBe("found");
  });
});
