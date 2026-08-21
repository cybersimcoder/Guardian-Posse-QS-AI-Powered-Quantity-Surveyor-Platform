// ─── Smoke guard: POST /api/kojie/pi/recertify edge cases ────────────────────
//
// WHAT THIS PROVES
// ────────────────
// The recertify endpoint enforces three hard requirements before issuing a
// passing ARCSD-CR receipt:
//
//   1. The nodeId must be enrolled in the fleet (wup_node_states or
//      pi_deployment_assignments) — unknown nodes get 404, not a receipt.
//
//   2. Node-specific evidence is REQUIRED for a passing receipt:
//      - ARCPI (cert file on disk) must be present for this node.
//      - ARCEC (telemetry heartbeat within 24 h) must exist for this node.
//      Even when hub-side phases pass, a missing cert file or absent
//      telemetry forces passed: false in the ARCSD-CR receipt.
//
//   3. DB persistence failure returns an explicit 500 with partial: true
//      (not a silent ok: true) so operators know the receipt was not stored.
//
// MOCKING STRATEGY
// ────────────────
// @workspace/db  — pool.query mocked with a minimal in-memory store that
//   simulates enrollment checks, telemetry queries, and a configurable
//   INSERT failure mode.
//
// node:fs  — existsSync / readFileSync mocked so the cert-file check can
//   be toggled per test without touching disk.
//
// ../middleware/security.js  — mocked so requireAuth attaches verifiedEmail
//   after validating the test JWT, without real Clerk validation.
//
// The test server is a minimal Express app that mounts the kojie router
// AND stub arc handlers at /api/arc/* so hub-side phases always return a
// passing score — isolating node-specific phase failures clearly.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

// ── Inject SESSION_SECRET before any module reads it ─────────────────────────
const TEST_SECRET = "smoke-recertify-edge-893";
process.env.SESSION_SECRET = TEST_SECRET;

// ── Shared mutable flags — toggled per test ───────────────────────────────────
const certFileExists  = vi.hoisted(() => ({ value: false }));
const nodeIsEnrolled  = vi.hoisted(() => ({ value: false }));
const telemetryExists = vi.hoisted(() => ({ value: false }));
const dbInsertFails   = vi.hoisted(() => ({ value: false }));

// Cert content — controls all five ARCPI validation fields
const certData = vi.hoisted(() => ({
  value: {
    nodeId:          "",                        // must prefix-match enrolled nodeId
    status:          "CERTIFIED" as string,     // must be exactly "CERTIFIED"
    assuranceScore:  90,                        // must be >= 75
    certifiedAt:     new Date().toISOString(),  // must be within 30 days
    hubVerified:     true as boolean,           // Hub wrote this after HMAC verification
    source:          "local-certifier",
  },
}));

// ── @workspace/db mock ────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => {
  const pool = {
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      const s = sql.replace(/\s+/g, " ").trim();

      // DDL
      if (/CREATE\s+TABLE/i.test(s)) return { rows: [] };

      // Enrollment check (UNION of wup_node_states + pi_deployment_assignments)
      if (/FROM\s+wup_node_states/i.test(s) && /UNION/i.test(s)) {
        if (!nodeIsEnrolled.value) return { rows: [] };
        return { rows: [{ node_id: params?.[0] }] };
      }

      // Telemetry — pi_telemetry_nodes
      if (/FROM\s+pi_telemetry_nodes/i.test(s)) {
        if (!telemetryExists.value) throw new Error("table not found"); // triggers fallback
        return { rows: [{ node_id: params?.[0], last_seen: new Date(), ip_address: "10.0.0.5", agent_version: "1.0.0", arcs_score: 85 }] };
      }

      // Fallback wup_node_states (simple non-UNION read for telemetry fallback)
      if (/FROM\s+wup_node_states/i.test(s)) {
        if (!telemetryExists.value) return { rows: [] };
        return { rows: [{ node_id: params?.[0], last_seen: new Date() }] };
      }

      // Receipt INSERT
      if (/INSERT\s+INTO\s+pi_recert_receipts/i.test(s)) {
        if (dbInsertFails.value) throw new Error("simulated DB insert failure");
        return { rows: [] };
      }

      return { rows: [] };
    }),
    connect: vi.fn(async () => ({
      query:   vi.fn(async () => ({ rows: [] })),
      release: vi.fn(),
    })),
  };

  return { pool, db: { execute: vi.fn(async () => ({ rows: [] })) } };
});

// ── node:fs mock — per-node arcsd-cr cert presence controlled per test ────────
// The recertify ARCPI check reads arcsd-cr-<nodeId>.json (Hub-HMAC-verified cert).
// certFileExists controls existence; certData controls all validation fields.
vi.mock("node:fs", async () => {
  const real = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...real,
    existsSync: (p: unknown) => {
      if (typeof p === "string" && p.includes("arcsd-cr-")) return certFileExists.value;
      return real.existsSync(p as string);
    },
    readFileSync: (p: unknown, enc?: unknown) => {
      if (typeof p === "string" && p.includes("arcsd-cr-")) {
        if (!certFileExists.value) throw Object.assign(new Error("ENOENT"), { code: "ENOENT" });
        return JSON.stringify(certData.value);
      }
      return real.readFileSync(p as string, enc as BufferEncoding);
    },
    mkdirSync: (p: unknown, _opts?: unknown) => { /* no-op in tests */ },
    writeFileSync: (p: unknown, _data: unknown) => { /* no-op in tests */ },
  };
});

// ── ../middleware/security.js mock ────────────────────────────────────────────
vi.mock("../middleware/security.js", () => {
  const jwtMod = require("jsonwebtoken");
  return {
    requireAuth: (req: any, res: any, next: any) => {
      const header = (req.headers.authorization ?? "") as string;
      const token  = header.startsWith("Bearer ") ? header.slice(7) : "";
      if (!token) { res.status(401).json({ error: "Unauthorized" }); return; }
      try {
        const payload = jwtMod.verify(token, TEST_SECRET) as { email: string };
        req.verifiedEmail = payload.email;
        next();
      } catch {
        res.status(401).json({ error: "Unauthorized" });
      }
    },
    requireSuperAdmin:   (_req: any, _res: any, next: any) => next(),
    requireAdmin:        (_req: any, _res: any, next: any) => next(),
    requireKojie:        (_req: any, _res: any, next: any) => next(),
    requireActionToken:  (_action: string) => (_req: any, _res: any, next: any) => next(),
    optionalAuth:        (_req: any, _res: any, next: any) => next(),
    isAdmin:             () => false,
    generateToken:       (email: string) => jwtMod.sign({ email }, TEST_SECRET, { expiresIn: "1h" }),
    verifyToken:         (token: string) => {
      try { return jwtMod.verify(token, TEST_SECRET); } catch { return null; }
    },
  };
});

// ── JWT factory ───────────────────────────────────────────────────────────────
const KOJIE_EMAIL = "kojie@kojie.works";

function makeToken(email: string = KOJIE_EMAIL) {
  return jwt.sign({ email }, TEST_SECRET, { expiresIn: "1h" });
}

// ── Minimal Express server ────────────────────────────────────────────────────
// Mounts the kojie router + stub arc handlers (hub-side phases call /api/arc/*).
// The stub always returns a passing score so node-specific phase failures are
// the only thing determining whether the receipt is passed or not.
let server: http.Server;
let base: string;

beforeAll(async () => {
  const express = (await import("express")).default;
  const { default: kojieRouter } = await import("./kojie-hub.js");

  const app = express();
  app.use(express.json());

  // ── Stub hub-side ARCS phase endpoints ─────────────────────────────────────
  // All arc checks return a high passing score so the ONLY gate is node evidence.
  app.get("/api/arc/:phase",  (_req, res) => res.json({ ok: true, score: 95, result: "pass" }));
  app.post("/api/arc/:phase", (_req, res) => res.json({ ok: true, score: 95, result: "pass" }));

  app.use("/api", kojieRouter);

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  base = `http://127.0.0.1:${port}`;
  // Tell the recertify handler where the arc stubs live so its hub-phase
  // fetch calls (`http://localhost:${PORT}/api/arc/...`) hit this server.
  process.env.PORT = String(port);
});

afterAll(() => new Promise<void>((res, rej) => server.close((e) => (e ? rej(e) : res()))));

// ── Helper: POST /api/kojie/pi/recertify?nodeId=... ──────────────────────────
async function recertify(nodeId: string) {
  return fetch(`${base}/api/kojie/pi/recertify?nodeId=${encodeURIComponent(nodeId)}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${makeToken()}`,
      "Content-Type": "application/json",
    },
  });
}

// ═══════════════════════════════════════════════════════════════════════════════
// Test suite
// ═══════════════════════════════════════════════════════════════════════════════

describe("POST /api/kojie/pi/recertify — edge cases", () => {

  it("E0 — returns 400 when nodeId is absent", async () => {
    const res = await fetch(`${base}/api/kojie/pi/recertify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${makeToken()}` },
    });
    expect(res.status).toBe(400);
    const body = await res.json() as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/nodeId/i);
  });

  it("E1 — returns 404 when nodeId is not enrolled in fleet tables", async () => {
    nodeIsEnrolled.value  = false;
    certFileExists.value  = false;
    telemetryExists.value = false;

    const res = await recertify("unknown-node-xyz");
    expect(res.status).toBe(404);
    const body = await res.json() as { ok: boolean; error: string };
    expect(body.ok).toBe(false);
    expect(body.error).toMatch(/not enrolled/i);
  });

  it("E2 — issues non-passing receipt when cert file is absent (even when hub phases pass)", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = false; // ARCPI fails
    telemetryExists.value = true;  // ARCEC passes

    const res = await recertify("pi-node-no-cert");
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; receipt: any };
    expect(body.ok).toBe(true);

    const { receipt } = body;
    expect(receipt.passed, "missing cert file must block passing status").toBe(false);
    expect(receipt.nodeEvidenceOk).toBe(false);

    const arcpi = receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi).toBeDefined();
    expect(arcpi.ok).toBe(false);
  });

  it("E3 — issues non-passing receipt when node has no telemetry heartbeat", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;  // ARCPI passes (cert valid + matching nodeId)
    telemetryExists.value = false; // ARCEC fails
    certData.value = {
      nodeId: "pi-node-no-telemetry-20260821",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-no-telemetry");
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; receipt: any };
    expect(body.ok).toBe(true);

    const { receipt } = body;
    expect(receipt.passed, "missing telemetry must block passing status").toBe(false);
    expect(receipt.nodeEvidenceOk).toBe(false);

    const arcec = receipt.phases.find((p: any) => p.phase === "ARCEC");
    expect(arcec).toBeDefined();
    expect(arcec.ok).toBe(false);
  });

  it("E4 — issues non-passing receipt when both cert file and telemetry are absent", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = false;
    telemetryExists.value = false;

    const res = await recertify("pi-node-bare");
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; receipt: any };
    expect(body.ok).toBe(true);

    const { receipt } = body;
    expect(receipt.passed).toBe(false);
    expect(receipt.nodeEvidenceOk).toBe(false);
    const nodeFailures = receipt.phases.filter((p: any) => p.scope === "node" && !p.ok);
    expect(nodeFailures).toHaveLength(2);
  });

  it("E5 — issues a passing receipt when cert file and telemetry are both present", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    certData.value = {
      nodeId: "pi-node-healthy-20260821",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-healthy");
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; persisted: boolean; receipt: any };
    expect(body.ok).toBe(true);
    expect(body.persisted).toBe(true);

    const { receipt } = body;
    expect(receipt.nodeEvidenceOk).toBe(true);
    expect(receipt.passed).toBe(true);
    expect(receipt.nodeId).toBe("pi-node-healthy");
    expect(receipt.type).toBe("ARCSD-CR");
    expect(typeof receipt.tag).toBe("string");
    expect(receipt.score).toBeGreaterThanOrEqual(75);
  });

  it("E7 — forged POST to /arc/node-cert cannot produce a passing recertification receipt", async () => {
    // Security regression: an unauthenticated attacker POSTs to /arc/node-cert with a high
    // score for an enrolled node. The recertify endpoint must NOT use that data for ARCPI.
    // It reads node-cert.json (only writable by the local certifier), not arcsd-cr-*.json.
    nodeIsEnrolled.value  = true;
    certFileExists.value  = false; // node-cert.json absent — local certifier has NOT run
    telemetryExists.value = true;  // telemetry is fine

    // Attacker uploads a forged high-score cert via the public POST endpoint
    await fetch(`${base}/api/arc/node-cert`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ node: "pi-node-healthy", score: 100, status: "CERTIFIED", certifiedAt: new Date().toISOString() }),
    });

    // Recertify must still report passed:false because node-cert.json is absent
    const res = await recertify("pi-node-healthy");
    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; receipt: any };
    const { receipt } = body;
    expect(receipt.passed, "forged POST must not produce a passing receipt").toBe(false);
    const arcpi = receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi?.ok, "ARCPI must fail when node-cert.json is absent").toBe(false);
    // Crucially: the forged score (100) must NOT appear as the ARCPI score
    expect(arcpi?.score).toBe(0);
  });

  it("E6 — returns 500 with partial:true when DB INSERT fails after phases complete", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    dbInsertFails.value   = true;
    certData.value = {
      nodeId: "pi-node-db-fail-20260821",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-db-fail");
    expect(res.status).toBe(500);
    const body = await res.json() as { ok: boolean; partial: boolean; error: string; receipt: any };
    expect(body.ok).toBe(false);
    expect(body.partial).toBe(true);
    expect(body.error).toMatch(/receipt storage failed/i);
    // Receipt must still be in the body so operators can recover it manually
    expect(body.receipt).toBeDefined();
    expect(body.receipt.nodeId).toBe("pi-node-db-fail");

    dbInsertFails.value = false;
  });

  it("E8 — ARCPI fails when node-cert.json nodeId does not match the enrolled nodeId", async () => {
    // Security: a Hub certified as "other-hub" cannot satisfy ARCPI for an enrolled
    // node with a different identity.  nodeId mismatch must block a passing receipt.
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    certData.value = {
      nodeId: "other-hub-20260821",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-idmismatch");
    const body = await res.json() as { ok: boolean; receipt: any };
    const arcpi = body.receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi?.ok, "nodeId mismatch must fail ARCPI").toBe(false);
    expect(arcpi?.result, "result must mention mismatch").toMatch(/mismatch/i);
    expect(body.receipt.passed, "mismatch must block passing receipt").toBe(false);
  });

  it("E9 — ARCPI fails when cert status is CERTIFIED_WITH_WARNINGS (not exactly CERTIFIED)", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    certData.value = {
      nodeId: "pi-node-warnings-20260821",
      status: "CERTIFIED_WITH_WARNINGS",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-warnings");
    const body = await res.json() as { ok: boolean; receipt: any };
    const arcpi = body.receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi?.ok, "warning status must fail ARCPI").toBe(false);
    expect(arcpi?.result).toMatch(/status-rejected/i);
    expect(body.receipt.passed).toBe(false);
  });

  it("E10 — ARCPI fails when cert score is below the 75-point threshold", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    certData.value = {
      nodeId: "pi-node-lowscore-20260821",
      status: "CERTIFIED",
      assuranceScore: 60,
      certifiedAt: new Date().toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-lowscore");
    const body = await res.json() as { ok: boolean; receipt: any };
    const arcpi = body.receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi?.ok, "score below threshold must fail ARCPI").toBe(false);
    expect(arcpi?.result).toMatch(/score-below-threshold/i);
    expect(body.receipt.passed).toBe(false);
  });

  it("E12 — ARCPI fails when cert file exists but hubVerified is missing or false (unverified upload)", async () => {
    // Security: a cert written without Hub HMAC verification (e.g. manually placed
    // or uploaded before the HMAC gate was added) must not satisfy ARCPI.
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    certData.value = {
      nodeId: "pi-node-unverified-20260821",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: new Date().toISOString(),
      hubVerified: false as boolean,  // explicitly false — not Hub-verified
      source: "local-certifier",
    };

    const res = await recertify("pi-node-unverified");
    const body = await res.json() as { ok: boolean; receipt: any };
    const arcpi = body.receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi?.ok, "unverified cert must fail ARCPI").toBe(false);
    expect(arcpi?.result).toMatch(/hub-not-verified/i);
    expect(body.receipt.passed).toBe(false);
  });

  it("E11 — ARCPI fails when node-cert.json is older than 30 days", async () => {
    nodeIsEnrolled.value  = true;
    certFileExists.value  = true;
    telemetryExists.value = true;
    const staleDate = new Date();
    staleDate.setDate(staleDate.getDate() - 31); // 31 days ago
    certData.value = {
      nodeId: "pi-node-stale-20260721",
      status: "CERTIFIED",
      assuranceScore: 90,
      certifiedAt: staleDate.toISOString(),
      hubVerified: true,
      source: "local-certifier",
    };

    const res = await recertify("pi-node-stale");
    const body = await res.json() as { ok: boolean; receipt: any };
    const arcpi = body.receipt.phases.find((p: any) => p.phase === "ARCPI");
    expect(arcpi?.ok, "stale cert must fail ARCPI").toBe(false);
    expect(arcpi?.result).toMatch(/stale/i);
    expect(body.receipt.passed).toBe(false);
  });

});
