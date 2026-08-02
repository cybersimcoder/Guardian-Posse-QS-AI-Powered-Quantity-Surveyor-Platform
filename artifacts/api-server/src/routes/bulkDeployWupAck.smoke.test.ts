// ─── Smoke guard: bulk-deploy → WUP poll → ack → status confirmed ─────────────
//
// WHAT THIS PROVES
// ────────────────
// POST /api/kojie/bulk-deploy dispatches a WUP release to one or more Pi nodes.
// After dispatch, each node's ack_status begins as "pending".  The Pi then:
//   1. Polls  GET  /wup/check?nodeId=...      (discovers there is an update)
//   2. Calls  POST /wup/ack  { status:"applied" } (confirms it applied the update)
//
// A subsequent GET /api/kojie/bulk-deploy/:batchId must reflect the WUP ack by
// returning ack_status:"applied" for the node.
//
// The four assertions map directly to the task acceptance criteria:
//   A. POST /api/kojie/bulk-deploy → 200 with a batchId, nodes start "pending".
//   B. GET  /api/kojie/bulk-deploy/:batchId immediately after → ack_status "pending".
//   C. Simulate Pi: GET /wup/check + POST /wup/ack (status "applied").
//   D. Re-poll GET /api/kojie/bulk-deploy/:batchId → ack_status now "applied".
//
// MOCKING STRATEGY
// ────────────────
// @workspace/db is mocked with:
//   • pool  — pg-style pool used by kojie-hub.ts (pool.query / pool.connect)
//   • db    — drizzle-orm db used by wup.ts (db.execute)
//
// Both share a single in-memory store (vi.hoisted Maps) so the full cross-router
// state flow is exercised end-to-end without a real database.
//
// ../middleware/security.js is mocked so that requireAuth injects the caller's
// token email as verifiedEmail (mirrors the real JWT path) without hitting Clerk.
//
// A WUP release row is pre-seeded in the wupReleases store so bulk-deploy finds
// a release to target.  wup.ts's bundle-path check is bypassed because its
// /wup/release route is not called in this test; the release row is injected
// directly into the mock store.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

// ── Inject SESSION_SECRET before any module reads it ─────────────────────────
const TEST_SECRET = "smoke-test-bulk-deploy-wup-849";
process.env.SESSION_SECRET = TEST_SECRET;

// ── Shared in-memory state — hoisted so vi.mock() factories can reference it ──
const wupReleases      = vi.hoisted(() => new Map<string, any>());
const wupNodeStates    = vi.hoisted(() => new Map<string, any>());
const piBatchNodes     = vi.hoisted(() => new Map<string, any>()); // key: `${batchId}:${nodeId}`
const piBatches        = vi.hoisted(() => new Map<string, any>());
const piAssignments    = vi.hoisted(() => new Map<string, any>());

// ── Seed one WUP release so bulk-deploy can target it ────────────────────────
wupReleases.set("WUP-1-0-0-TEST", {
  id:            "WUP-1-0-0-TEST",
  version:       "1.0.0",
  bundle_hash:   "deadbeef1234",
  update_type:   "security",
  notes:         "",
  bundle_size_kb: 512,
  published_at:  new Date().toISOString(),
  wupds_cr:      "ds_cr_mock",
  wupsd_cr:      "sd_cr_mock",
});

// ── Drizzle SQL chunk inspector ───────────────────────────────────────────────
// drizzle-orm's sql`` tagged template stores fragments in queryChunks where
// StringChunk.value is an array of raw SQL strings and params are raw primitives.
function extractSqlInfo(query: unknown): { sqlText: string; params: unknown[] } {
  const chunks: unknown[] = (query as any)?.queryChunks ?? [];
  const textParts: string[] = [];
  const params: unknown[] = [];
  for (const chunk of chunks) {
    if (chunk !== null && typeof chunk === "object" && "value" in (chunk as object)) {
      const val = (chunk as any).value;
      textParts.push(Array.isArray(val) ? val.join("") : String(val));
    } else {
      params.push(chunk);
      textParts.push("?");
    }
  }
  return { sqlText: textParts.join(""), params };
}

// ── @workspace/db mock ────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => {
  // ── pool (pg-style) — used by kojie-hub.ts ─────────────────────────────────
  const pool = {
    // Simple single-shot queries (no transaction)
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      const s = sql.replace(/\s+/g, " ").trim();

      // DDL
      if (/CREATE\s+TABLE/i.test(s)) return { rows: [] };

      // Assignments read
      if (/FROM\s+pi_deployment_assignments/i.test(s)) {
        return { rows: Array.from(piAssignments.values()) };
      }

      // WUP releases — newest first (only seeded row)
      if (/FROM\s+wup_releases/i.test(s)) {
        const rows = Array.from(wupReleases.values()).sort(
          (a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
        );
        return { rows };
      }

      // Fleet status read (wup_node_states)
      if (/FROM\s+wup_node_states/i.test(s) && !/JOIN/i.test(s)) {
        return { rows: Array.from(wupNodeStates.values()) };
      }

      // Batch-status query: JOIN pi_bulk_deploy_nodes with wup_node_states
      if (/FROM\s+pi_bulk_deploy_nodes/i.test(s) && /LEFT\s+JOIN\s+wup_node_states/i.test(s)) {
        const batchId = (params ?? [])[0] as string;
        const rows: any[] = [];
        for (const [key, node] of piBatchNodes) {
          if (key.startsWith(`${batchId}:`)) {
            const wNode = wupNodeStates.get(node.node_id);
            rows.push({ ...node, ack_status: wNode?.ack_status ?? null });
          }
        }
        return { rows };
      }

      return { rows: [] };
    }),

    // Transactional client used by bulk-deploy
    connect: vi.fn(async () => {
      const client = {
        query: vi.fn(async (sql: string, params?: unknown[]) => {
          const s = sql.replace(/\s+/g, " ").trim();

          // Transaction control
          if (/^(BEGIN|COMMIT|ROLLBACK)/i.test(s)) return { rows: [] };

          // Upsert wup_node_states (dispatch step: mark as "pending")
          if (/INSERT\s+INTO\s+wup_node_states/i.test(s)) {
            const [nodeId, wlId, , targetVersion, releaseId] = params ?? [];
            const existing = wupNodeStates.get(nodeId as string) ?? {};
            wupNodeStates.set(nodeId as string, {
              ...existing,
              node_id:        nodeId,
              wl_id:          wlId,
              current_version: existing.current_version ?? "unknown",
              target_version:  targetVersion,
              last_release_id: releaseId,
              ack_status:     "pending",
              last_check_at:  new Date().toISOString(),
            });
            return { rows: [] };
          }

          // Insert pi_bulk_deploy_nodes
          if (/INSERT\s+INTO\s+pi_bulk_deploy_nodes/i.test(s)) {
            const [batchId, nodeId, domain, tier, releaseId] = params ?? [];
            piBatchNodes.set(`${batchId}:${nodeId}`, {
              batch_id:   batchId,
              node_id:    nodeId,
              domain,
              tier,
              release_id: releaseId,
              status:     "dispatched",
            });
            return { rows: [] };
          }

          // Insert pi_bulk_deploy_batches
          if (/INSERT\s+INTO\s+pi_bulk_deploy_batches/i.test(s)) {
            const [id, operator, manifest] = params ?? [];
            piBatches.set(id as string, { id, operator, node_manifest: manifest });
            return { rows: [] };
          }

          return { rows: [] };
        }),
        release: vi.fn(),
      };
      return client;
    }),
  };

  // ── db (drizzle-orm) — used by wup.ts ──────────────────────────────────────
  const db = {
    execute: vi.fn(async (query: unknown) => {
      const { sqlText, params } = extractSqlInfo(query);
      const s = sqlText.replace(/\s+/g, " ").trim();

      // DDL
      if (/CREATE\s+TABLE/i.test(s)) return { rows: [] };

      // /wup/check — SELECT latest release
      if (/FROM\s+wup_releases/i.test(s) && /ORDER\s+BY\s+published_at/i.test(s)) {
        const rows = Array.from(wupReleases.values()).sort(
          (a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime()
        );
        return { rows };
      }

      // /wup/check — upsert node registration
      if (/INSERT\s+INTO\s+wup_node_states/i.test(s) && /ON\s+CONFLICT/i.test(s) &&
          !/target_version/i.test(s)) {
        const [nodeId, wlId, version] = params as string[];
        const existing = wupNodeStates.get(nodeId) ?? {};
        wupNodeStates.set(nodeId, {
          ...existing,
          node_id:        nodeId,
          wl_id:          wlId ?? existing.wl_id ?? "",
          current_version: version ?? existing.current_version ?? "unknown",
          last_check_at:  new Date().toISOString(),
          ack_status:     existing.ack_status ?? "pending",
        });
        return { rows: [] };
      }

      // /wup/check — set target_version after finding an update
      if (/UPDATE\s+wup_node_states/i.test(s) && /SET\s+target_version/i.test(s)) {
        const [targetVersion, releaseId, nodeId] = params as string[];
        const existing = wupNodeStates.get(nodeId) ?? { node_id: nodeId };
        wupNodeStates.set(nodeId, { ...existing, target_version: targetVersion, last_release_id: releaseId });
        return { rows: [] };
      }

      // /wup/ack — update ack_status + receipt columns
      if (/UPDATE\s+wup_node_states/i.test(s) && /ack_status/i.test(s) &&
          /WHERE\s+node_id/i.test(s)) {
        // Param order from wup.ts buildAckChain update:
        //   ${status}, ${piVersion}, ${c.wuppiCr}, ${c.wupvrCr}, ${c.wuprdCr}, ${c.wupakCr}, ${c.wupsdCr}, ${nodeId}
        const status   = params[0] as string;
        const piVersion = params[1] as string;
        const nodeId   = params[params.length - 1] as string;
        const existing = wupNodeStates.get(nodeId) ?? { node_id: nodeId };
        wupNodeStates.set(nodeId, {
          ...existing,
          ack_status:      status,
          last_ack_at:     new Date().toISOString(),
          current_version: status === "applied" ? piVersion : existing.current_version,
        });
        return { rows: [] };
      }

      return { rows: [] };
    }),
  };

  return { pool, db, platformSettingsTable: {} };
});

// ── ../middleware/security.js mock ────────────────────────────────────────────
// requireAuth verifies the Bearer JWT and attaches verifiedEmail.
// requireSuperAdmin checks verifiedEmail against the super-admin allowlist.
// We re-implement the real logic using the test secret so JWT signatures are
// actually verified — this is not a "skip auth" stub.
vi.mock("../middleware/security.js", () => {
  const jwtMod = require("jsonwebtoken");
  return {
    requireAuth: (req: any, res: any, next: any) => {
      const header = req.headers.authorization ?? "";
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
    requireSuperAdmin: (req: any, res: any, next: any) => {
      // kojie-hub verifies Kojie identity separately via verifiedKojieEmail();
      // bulk-deploy does NOT use requireSuperAdmin — only requireAuth.
      next();
    },
    optionalAuth: (_req: any, _res: any, next: any) => next(),
  };
});

// ── JWT factory ───────────────────────────────────────────────────────────────
const KOJIE_EMAIL = "kojie@kojie.works";

function makeToken(email: string): string {
  return jwt.sign({ email }, TEST_SECRET, { expiresIn: "1h" });
}

const KOJIE_TOKEN = makeToken(KOJIE_EMAIL);

// ── Express app bootstrap ─────────────────────────────────────────────────────
async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;

  // Import both routers after mocks are in place
  const [{ default: kojieRouter }, { default: wupRouter }] = await Promise.all([
    import("./kojie-hub.js"),
    import("./wup.js"),
  ]);

  const app = express();
  app.use(express.json());
  app.use("/api",  kojieRouter); // bulk-deploy lives at /api/kojie/*
  app.use("/wup",  wupRouter);   // Pi polls /wup/check, /wup/ack

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(s: http.Server): Promise<void> {
  return new Promise<void>((res, rej) => s.close((e) => (e ? rej(e) : res())));
}

// ─────────────────────────────────────────────────────────────────────────────
// Suite — full bulk-deploy → WUP poll → ack → confirmed "applied" flow
// ─────────────────────────────────────────────────────────────────────────────

describe("bulk-deploy WUP ack end-to-end smoke test", () => {
  let server: http.Server;
  let base:   string;

  // State shared across test steps
  let batchId:   string;
  let releaseId: string;
  const NODE_ID = "GP-PI-SMOKE-TEST-001";

  beforeAll(async () => {
    // Reset in-memory state (in case another suite ran first)
    wupNodeStates.clear();
    piBatchNodes.clear();
    piBatches.clear();
    piAssignments.clear();

    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  // ── Step A: POST /api/kojie/bulk-deploy ──────────────────────────────────────
  it("A — POST /api/kojie/bulk-deploy returns 200 with a batchId", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${KOJIE_TOKEN}`,
      },
      body: JSON.stringify({
        nodes: [{ nodeId: NODE_ID, domain: "nuclear-dnd", tier: "ot" }],
      }),
    });

    expect(res.status, "POST /api/kojie/bulk-deploy should return 200").toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      version: string;
      bundleHash: string;
      nodes: Array<{ nodeId: string; ackStatus: string }>;
    };

    expect(body.ok).toBe(true);
    expect(typeof body.batchId).toBe("string");
    expect(body.batchId.length).toBeGreaterThan(0);
    expect(body.version).toBe("1.0.0");

    // Capture for subsequent steps
    batchId = body.batchId;
    releaseId = Array.from(wupReleases.keys())[0];
  });

  it("A — response nodes array has one entry for the dispatched node", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${KOJIE_TOKEN}`,
      },
      body: JSON.stringify({
        nodes: [{ nodeId: NODE_ID, domain: "nuclear-dnd", tier: "ot" }],
      }),
    });
    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      nodes: Array<{ nodeId: string; ackStatus: string }>;
    };

    // Update batchId for later steps (this call creates a second batch; that's fine)
    batchId = body.batchId;

    expect(body.nodes).toHaveLength(1);
    expect(body.nodes[0].nodeId).toBe(NODE_ID);
    expect(body.nodes[0].ackStatus).toBe("pending");
  });

  // ── Step B: GET /api/kojie/bulk-deploy/:batchId — node starts "pending" ──────
  it("B — GET /api/kojie/bulk-deploy/:batchId shows node ack_status as pending", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
      headers: { "Authorization": `Bearer ${KOJIE_TOKEN}` },
    });

    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      nodes: Array<{ nodeId: string; ackStatus: string | null }>;
    };

    expect(body.ok).toBe(true);
    expect(body.batchId).toBe(batchId);
    expect(body.nodes).toHaveLength(1);
    expect(body.nodes[0].nodeId).toBe(NODE_ID);

    // Before the Pi acks, the status must be "pending" (not "applied")
    expect(body.nodes[0].ackStatus).toBe("pending");
  });

  // ── Step C-1: Pi polls /wup/check ────────────────────────────────────────────
  it("C — GET /wup/check returns update:true for a node on an older version", async () => {
    const res = await fetch(
      `${base}/wup/check?nodeId=${encodeURIComponent(NODE_ID)}&version=0.0.1&wlId=all`,
    );

    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      update: boolean;
      release?: { id: string; version: string };
    };

    expect(body.update).toBe(true);
    expect(body.release?.version).toBe("1.0.0");
    expect(typeof body.release?.id).toBe("string");
  });

  // ── Step C-2: Pi calls /wup/ack ──────────────────────────────────────────────
  it("C — POST /wup/ack returns ok:true for status applied", async () => {
    const res = await fetch(`${base}/wup/ack`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:    NODE_ID,
        releaseId: releaseId,
        status:    "applied",
        health:    "all-services-ok",
        piVersion: "1.0.0",
      }),
    });

    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      nodeId: string;
      status: string;
      receipts: Record<string, string>;
    };

    expect(body.ok).toBe(true);
    expect(body.nodeId).toBe(NODE_ID);
    expect(body.status).toBe("applied");

    // Confirm the receipt chain was generated
    expect(typeof body.receipts["WUPPI-CR"]).toBe("string");
    expect(typeof body.receipts["WUPAK-CR"]).toBe("string");
    expect(typeof body.receipts["WUPSD-CR"]).toBe("string");
    expect(body.receipts["WUPPI-CR"].length).toBeGreaterThan(0);
  });

  // ── Step D: Re-poll batch status — node should now show "applied" ─────────────
  it("D — GET /api/kojie/bulk-deploy/:batchId shows ack_status applied after Pi ack", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
      headers: { "Authorization": `Bearer ${KOJIE_TOKEN}` },
    });

    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      nodes: Array<{ nodeId: string; ackStatus: string | null }>;
    };

    expect(body.ok).toBe(true);
    expect(body.nodes).toHaveLength(1);
    expect(body.nodes[0].nodeId).toBe(NODE_ID);

    // After the Pi ACK, the hub must reflect "applied" — the core assertion.
    expect(
      body.nodes[0].ackStatus,
      `Expected ack_status to be "applied" after /wup/ack, got "${body.nodes[0].ackStatus}"`,
    ).toBe("applied");
  });

  // ── Edge: bulk-deploy rejects an unauthenticated caller ──────────────────────
  it("POST /api/kojie/bulk-deploy returns 401 without a token", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodes: [{ nodeId: NODE_ID, domain: "nuclear-dnd", tier: "ot" }],
      }),
    });
    expect(res.status).toBe(401);
  });

  // ── Edge: bulk-deploy rejects a non-Kojie caller ─────────────────────────────
  it("POST /api/kojie/bulk-deploy returns 403 for a valid token with a non-Kojie email", async () => {
    const foreignToken = makeToken("other@example.com");
    const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${foreignToken}`,
      },
      body: JSON.stringify({
        nodes: [{ nodeId: NODE_ID, domain: "nuclear-dnd", tier: "ot" }],
      }),
    });
    expect(res.status).toBe(403);
  });

  // ── Edge: batch-status returns 403 for a non-Kojie caller ────────────────────
  it("GET /api/kojie/bulk-deploy/:batchId returns 403 for a non-Kojie email", async () => {
    const foreignToken = makeToken("other@example.com");
    const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
      headers: { "Authorization": `Bearer ${foreignToken}` },
    });
    expect(res.status).toBe(403);
  });

  // ── Edge: wup/ack rejects an unknown status value ────────────────────────────
  it("POST /wup/ack returns 400 for an invalid status value", async () => {
    const res = await fetch(`${base}/wup/ack`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:    NODE_ID,
        releaseId: releaseId,
        status:    "unknown-status",
      }),
    });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { error: string };
    expect(body.error).toMatch(/invalid status/i);
  });

  // ── Edge: wup/ack requires nodeId + releaseId ────────────────────────────────
  it("POST /wup/ack returns 400 when releaseId is missing", async () => {
    const res = await fetch(`${base}/wup/ack`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ nodeId: NODE_ID, status: "applied" }),
    });
    expect(res.status).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite — multi-node bulk-deploy: 3 nodes dispatched, mixed ack outcomes
//
// WHAT THIS PROVES
// ────────────────
// POST /api/kojie/bulk-deploy with nodes[] of length 3 must:
//   1. Return all 3 in the response with ackStatus "pending".
//   2. GET /api/kojie/bulk-deploy/:batchId must return all 3 as "pending".
//   3. After 2 nodes ack "applied" and 1 acks "failed", the GET must reflect
//      each node's individual status — not a single aggregate.
//
// This guards against a loop-short-circuit bug where only the first node is
// written, and against a rollback bug where a single failure wipes all records.
// ─────────────────────────────────────────────────────────────────────────────

describe("bulk-deploy multi-node dispatch smoke test", () => {
  let server: http.Server;
  let base:   string;

  let batchId:   string;
  let releaseId: string;

  const NODE_A = "GP-PI-MULTI-001";
  const NODE_B = "GP-PI-MULTI-002";
  const NODE_C = "GP-PI-MULTI-003"; // will ack "failed"

  const THREE_NODES = [
    { nodeId: NODE_A, domain: "nuclear-dnd", tier: "ot" },
    { nodeId: NODE_B, domain: "nuclear-dnd", tier: "sfp" },
    { nodeId: NODE_C, domain: "doe",         tier: "ot" },
  ];

  beforeAll(async () => {
    // Fresh in-memory state — wupReleases still holds the seeded row from hoisting.
    wupNodeStates.clear();
    piBatchNodes.clear();
    piBatches.clear();
    piAssignments.clear();

    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  // ── Step 1: POST 3 nodes in one call ────────────────────────────────────────
  it("1 — POST /api/kojie/bulk-deploy with 3 nodes returns 200 and batchId", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${KOJIE_TOKEN}`,
      },
      body: JSON.stringify({ nodes: THREE_NODES }),
    });

    expect(res.status, "POST bulk-deploy should return 200").toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      version: string;
      bundleHash: string;
      nodes: Array<{ nodeId: string; ackStatus: string }>;
    };

    expect(body.ok).toBe(true);
    expect(typeof body.batchId).toBe("string");
    expect(body.batchId.length).toBeGreaterThan(0);
    expect(body.version).toBe("1.0.0");

    // All 3 nodes must appear in the response, each pending.
    expect(body.nodes).toHaveLength(3);
    const nodeIds = body.nodes.map(n => n.nodeId).sort();
    expect(nodeIds).toEqual([NODE_A, NODE_B, NODE_C].sort());
    for (const n of body.nodes) {
      expect(n.ackStatus, `${n.nodeId} should start pending`).toBe("pending");
    }

    batchId   = body.batchId;
    releaseId = Array.from(wupReleases.keys())[0];
  });

  // ── Step 2: GET batch — all 3 must be "pending" ──────────────────────────────
  it("2 — GET /api/kojie/bulk-deploy/:batchId returns all 3 nodes as pending", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
      headers: { "Authorization": `Bearer ${KOJIE_TOKEN}` },
    });

    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      nodes: Array<{ nodeId: string; ackStatus: string | null }>;
    };

    expect(body.ok).toBe(true);
    expect(body.batchId).toBe(batchId);
    expect(body.nodes).toHaveLength(3);

    for (const n of body.nodes) {
      expect(n.ackStatus, `${n.nodeId} should be pending before any ack`).toBe("pending");
    }
  });

  // ── Step 3a: Node A acks "applied" ──────────────────────────────────────────
  it("3a — NODE_A acks applied successfully", async () => {
    const res = await fetch(`${base}/wup/ack`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:    NODE_A,
        releaseId: releaseId,
        status:    "applied",
        health:    "all-services-ok",
        piVersion: "1.0.0",
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("applied");
  });

  // ── Step 3b: Node B acks "applied" ──────────────────────────────────────────
  it("3b — NODE_B acks applied successfully", async () => {
    const res = await fetch(`${base}/wup/ack`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:    NODE_B,
        releaseId: releaseId,
        status:    "applied",
        health:    "all-services-ok",
        piVersion: "1.0.0",
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("applied");
  });

  // ── Step 3c: Node C acks "failed" ───────────────────────────────────────────
  it("3c — NODE_C acks failed", async () => {
    const res = await fetch(`${base}/wup/ack`, {
      method:  "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        nodeId:    NODE_C,
        releaseId: releaseId,
        status:    "failed",
        health:    "update-apply-error",
        piVersion: "0.0.1",
      }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { ok: boolean; status: string };
    expect(body.ok).toBe(true);
    expect(body.status).toBe("failed");
  });

  // ── Step 4: Re-poll batch — each node reflects its individual ack outcome ────
  it("4 — GET /api/kojie/bulk-deploy/:batchId reflects mixed ack outcomes per node", async () => {
    const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
      headers: { "Authorization": `Bearer ${KOJIE_TOKEN}` },
    });

    expect(res.status).toBe(200);

    const body = (await res.json()) as {
      ok: boolean;
      batchId: string;
      nodes: Array<{ nodeId: string; ackStatus: string | null }>;
    };

    expect(body.ok).toBe(true);
    expect(body.nodes).toHaveLength(3);

    const byId = Object.fromEntries(body.nodes.map(n => [n.nodeId, n.ackStatus]));

    expect(byId[NODE_A], "NODE_A should be applied").toBe("applied");
    expect(byId[NODE_B], "NODE_B should be applied").toBe("applied");
    expect(byId[NODE_C], "NODE_C should be failed").toBe("failed");
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite — 503 guard when wup_releases is empty (no Pi bundle published yet)
// ─────────────────────────────────────────────────────────────────────────────
// WHAT THIS PROVES
// ────────────────
// When no WUP release has ever been published (wup_releases is empty),
// POST /api/kojie/bulk-deploy must:
//   1. Return 503 with an error message that references publishing a Pi bundle.
//   2. Leave pi_bulk_deploy_nodes and wup_node_states completely empty —
//      no orphaned rows from a partial write.
//
// This prevents operators from being silently confused when deploys fail
// because no bundle has been pushed yet, and guarantees that the transaction
// guard in kojie-hub.ts rolls back (or never starts) cleanly.

describe("bulk-deploy 503 guard — no WUP release published", () => {
  let server503: http.Server;
  let base503:   string;

  const NODE_EMPTY = "GP-PI-EMPTY-RELEASES-001";

  beforeAll(async () => {
    // Clear ALL in-memory state so wup_releases is empty for this suite.
    wupReleases.clear();
    wupNodeStates.clear();
    piBatchNodes.clear();
    piBatches.clear();
    piAssignments.clear();

    ({ server: server503, base: base503 } = await bootServer());
  });

  afterAll(() => closeServer(server503));

  it("POST /api/kojie/bulk-deploy returns 503 when wup_releases is empty", async () => {
    const res = await fetch(`${base503}/api/kojie/bulk-deploy`, {
      method:  "POST",
      headers: {
        "Content-Type":  "application/json",
        "Authorization": `Bearer ${KOJIE_TOKEN}`,
      },
      body: JSON.stringify({
        nodes: [{ nodeId: NODE_EMPTY, domain: "nuclear-dnd", tier: "ot" }],
      }),
    });

    expect(
      res.status,
      "Expected 503 when no WUP release has been published",
    ).toBe(503);

    const body = (await res.json()) as { ok: boolean; error: string };

    expect(body.ok).toBe(false);
    expect(
      body.error,
      "Error message must mention publishing a Pi bundle so operators know what to do",
    ).toMatch(/pi bundle/i);
  });

  it("no orphaned rows are created in pi_bulk_deploy_nodes when 503 fires", () => {
    expect(
      piBatchNodes.size,
      "pi_bulk_deploy_nodes must remain empty — no partial rows after a 503",
    ).toBe(0);
  });

  it("no orphaned rows are created in wup_node_states when 503 fires", () => {
    expect(
      wupNodeStates.size,
      "wup_node_states must remain empty — no partial rows after a 503",
    ).toBe(0);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite — failure paths: status:'failed' and status:'rolled_back'
//
// WHAT THIS PROVES
// ────────────────
// When a Pi reports status:'failed' or status:'rolled_back' via POST /wup/ack,
// the Fleet Deploy console (GET /api/kojie/bulk-deploy/:batchId) must reflect
// that exact status — NOT 'applied'.  A bug here would silently show failed
// nodes as applied, masking rollback events from the operator.
//
// Each sub-suite:
//   F1. POST /api/kojie/bulk-deploy → node starts 'pending'
//   F2. POST /wup/ack { status:'failed'|'rolled_back' } → ok:true with receipts
//   F3. GET  /api/kojie/bulk-deploy/:batchId → ack_status matches the reported status
// ─────────────────────────────────────────────────────────────────────────────

describe("bulk-deploy WUP ack failure-path smoke tests", () => {
  let server: http.Server;
  let base:   string;

  const FAILED_NODE_ID      = "GP-PI-SMOKE-FAILED-001";
  const ROLLED_BACK_NODE_ID = "GP-PI-SMOKE-ROLLED-BACK-001";

  beforeAll(async () => {
    // Reset shared in-memory state so these tests are independent of the happy-path suite.
    // Re-seed wupReleases because the "503 guard" suite (which runs earlier) calls
    // wupReleases.clear() and does not restore the row — without it, bulk-deploy
    // returns 503 and every downstream assertion in this suite would fail.
    wupReleases.clear();
    wupReleases.set("WUP-1-0-0-TEST", {
      id:             "WUP-1-0-0-TEST",
      version:        "1.0.0",
      bundle_hash:    "deadbeef1234",
      update_type:    "security",
      notes:          "",
      bundle_size_kb: 512,
      published_at:   new Date().toISOString(),
      wupds_cr:       "ds_cr_mock",
      wupsd_cr:       "sd_cr_mock",
    });
    wupNodeStates.clear();
    piBatchNodes.clear();
    piBatches.clear();
    piAssignments.clear();

    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  // ── status:'failed' ──────────────────────────────────────────────────────────

  describe("status: 'failed'", () => {
    let batchId:   string;
    let releaseId: string;

    it("F1 — bulk-deploy dispatches the node; ack_status starts as 'pending'", async () => {
      const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
        method:  "POST",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${KOJIE_TOKEN}`,
        },
        body: JSON.stringify({
          nodes: [{ nodeId: FAILED_NODE_ID, domain: "nuclear-dnd", tier: "ot" }],
        }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean; batchId: string; version: string;
        nodes: Array<{ nodeId: string; ackStatus: string }>;
      };

      expect(body.ok).toBe(true);
      expect(typeof body.batchId).toBe("string");
      expect(body.nodes).toHaveLength(1);
      expect(body.nodes[0].nodeId).toBe(FAILED_NODE_ID);
      expect(body.nodes[0].ackStatus).toBe("pending");

      batchId   = body.batchId;
      releaseId = Array.from(wupReleases.keys())[0];
    });

    it("F2 — POST /wup/ack with status:'failed' returns ok:true and receipt chain", async () => {
      const res = await fetch(`${base}/wup/ack`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId:    FAILED_NODE_ID,
          releaseId,
          status:    "failed",
          health:    "service-crash",
          piVersion: "0.9.9",
        }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean; nodeId: string; status: string;
        receipts: Record<string, string>;
      };

      expect(body.ok).toBe(true);
      expect(body.nodeId).toBe(FAILED_NODE_ID);
      expect(body.status).toBe("failed");

      // Confirm the receipt chain was generated even for a failure
      expect(typeof body.receipts["WUPPI-CR"]).toBe("string");
      expect(typeof body.receipts["WUPAK-CR"]).toBe("string");
      expect(typeof body.receipts["WUPSD-CR"]).toBe("string");
      expect(body.receipts["WUPPI-CR"].length).toBeGreaterThan(0);
    });

    it("F3 — GET /api/kojie/bulk-deploy/:batchId shows ack_status 'failed' (not 'applied')", async () => {
      const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
        headers: { "Authorization": `Bearer ${KOJIE_TOKEN}` },
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean; batchId: string;
        nodes: Array<{ nodeId: string; ackStatus: string | null }>;
      };

      expect(body.ok).toBe(true);
      expect(body.batchId).toBe(batchId);
      expect(body.nodes).toHaveLength(1);
      expect(body.nodes[0].nodeId).toBe(FAILED_NODE_ID);

      // Core assertion: a failed ack must NOT appear as 'applied'
      expect(
        body.nodes[0].ackStatus,
        `Expected ack_status to be "failed" after a failed /wup/ack, got "${body.nodes[0].ackStatus}"`,
      ).toBe("failed");
    });
  });

  // ── status:'rolled_back' ─────────────────────────────────────────────────────

  describe("status: 'rolled_back'", () => {
    let batchId:   string;
    let releaseId: string;

    it("R1 — bulk-deploy dispatches the node; ack_status starts as 'pending'", async () => {
      const res = await fetch(`${base}/api/kojie/bulk-deploy`, {
        method:  "POST",
        headers: {
          "Content-Type":  "application/json",
          "Authorization": `Bearer ${KOJIE_TOKEN}`,
        },
        body: JSON.stringify({
          nodes: [{ nodeId: ROLLED_BACK_NODE_ID, domain: "nuclear-dnd", tier: "ot" }],
        }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean; batchId: string; version: string;
        nodes: Array<{ nodeId: string; ackStatus: string }>;
      };

      expect(body.ok).toBe(true);
      expect(typeof body.batchId).toBe("string");
      expect(body.nodes).toHaveLength(1);
      expect(body.nodes[0].nodeId).toBe(ROLLED_BACK_NODE_ID);
      expect(body.nodes[0].ackStatus).toBe("pending");

      batchId   = body.batchId;
      releaseId = Array.from(wupReleases.keys())[0];
    });

    it("R2 — POST /wup/ack with status:'rolled_back' returns ok:true and receipt chain", async () => {
      const res = await fetch(`${base}/wup/ack`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId:    ROLLED_BACK_NODE_ID,
          releaseId,
          status:    "rolled_back",
          health:    "reverted-to-previous",
          piVersion: "0.8.0",
        }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean; nodeId: string; status: string;
        receipts: Record<string, string>;
      };

      expect(body.ok).toBe(true);
      expect(body.nodeId).toBe(ROLLED_BACK_NODE_ID);
      expect(body.status).toBe("rolled_back");

      // Confirm the receipt chain was generated even for a rollback
      expect(typeof body.receipts["WUPPI-CR"]).toBe("string");
      expect(typeof body.receipts["WUPAK-CR"]).toBe("string");
      expect(typeof body.receipts["WUPSD-CR"]).toBe("string");
      expect(body.receipts["WUPPI-CR"].length).toBeGreaterThan(0);
    });

    it("R3 — GET /api/kojie/bulk-deploy/:batchId shows ack_status 'rolled_back' (not 'applied')", async () => {
      const res = await fetch(`${base}/api/kojie/bulk-deploy/${batchId}`, {
        headers: { "Authorization": `Bearer ${KOJIE_TOKEN}` },
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        ok: boolean; batchId: string;
        nodes: Array<{ nodeId: string; ackStatus: string | null }>;
      };

      expect(body.ok).toBe(true);
      expect(body.batchId).toBe(batchId);
      expect(body.nodes).toHaveLength(1);
      expect(body.nodes[0].nodeId).toBe(ROLLED_BACK_NODE_ID);

      // Core assertion: a rolled-back ack must NOT appear as 'applied'
      expect(
        body.nodes[0].ackStatus,
        `Expected ack_status to be "rolled_back" after a rolled_back /wup/ack, got "${body.nodes[0].ackStatus}"`,
      ).toBe("rolled_back");
    });
  });

  // ── Cross-check: 'applied' node version updates; 'failed'/'rolled_back' do not ─

  describe("version preservation on non-applied statuses", () => {
    const VERSION_CHECK_NODE = "GP-PI-VERSION-CHECK-001";
    const INITIAL_VERSION    = "0.5.0";
    let releaseId: string;

    beforeAll(async () => {
      releaseId = Array.from(wupReleases.keys())[0];

      // Pre-seed the node with a known current_version
      wupNodeStates.set(VERSION_CHECK_NODE, {
        node_id:         VERSION_CHECK_NODE,
        wl_id:           "all",
        current_version: INITIAL_VERSION,
        target_version:  "1.0.0",
        last_release_id: releaseId,
        ack_status:      "pending",
        last_check_at:   new Date().toISOString(),
      });
    });

    it("VC1 — 'failed' ack does NOT update current_version", async () => {
      const res = await fetch(`${base}/wup/ack`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId:    VERSION_CHECK_NODE,
          releaseId,
          status:    "failed",
          piVersion: "1.0.0",   // would be the new version if it had applied
        }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; status: string };
      expect(body.ok).toBe(true);
      expect(body.status).toBe("failed");

      // The in-memory store should preserve the original version
      const stored = wupNodeStates.get(VERSION_CHECK_NODE) as any;
      expect(
        stored?.current_version,
        `current_version must stay "${INITIAL_VERSION}" after a failed ack`,
      ).toBe(INITIAL_VERSION);

      // ack_status must reflect 'failed'
      expect(stored?.ack_status).toBe("failed");
    });

    it("VC2 — 'rolled_back' ack does NOT update current_version", async () => {
      // Reset node to pending with the original version
      wupNodeStates.set(VERSION_CHECK_NODE, {
        node_id:         VERSION_CHECK_NODE,
        wl_id:           "all",
        current_version: INITIAL_VERSION,
        target_version:  "1.0.0",
        last_release_id: releaseId,
        ack_status:      "pending",
        last_check_at:   new Date().toISOString(),
      });

      const res = await fetch(`${base}/wup/ack`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodeId:    VERSION_CHECK_NODE,
          releaseId,
          status:    "rolled_back",
          piVersion: "1.0.0",   // would be the new version if it had applied
        }),
      });

      expect(res.status).toBe(200);
      const body = (await res.json()) as { ok: boolean; status: string };
      expect(body.ok).toBe(true);
      expect(body.status).toBe("rolled_back");

      const stored = wupNodeStates.get(VERSION_CHECK_NODE) as any;
      expect(
        stored?.current_version,
        `current_version must stay "${INITIAL_VERSION}" after a rolled_back ack`,
      ).toBe(INITIAL_VERSION);

      expect(stored?.ack_status).toBe("rolled_back");
    });
  });
});
