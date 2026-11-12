// ─── Smoke guard: PQC Enclave API — uninitialized state + full init flow ───────
//
// WHAT & WHY (Task #837)
// ─────────────────────
// The /projects/:id/enclave/* family is purely in-DB: no Clerk, no file I/O,
// no external services (SIEM is optional). That makes it cheap to cover with a
// real Express server and a stateful in-memory pool mock.
//
// This suite confirms two things:
//
//   1. STATUS — uninitialized project
//      GET /api/projects/42/enclave/status returns 200 with initialized:false,
//      all null key fields, and the regulatory array. The UI "no keys" empty
//      state depends on exactly this shape.
//
//   2. FULL FLOW — init → seal → photo-anchor → siem-push
//      Each step returns 200 with ok:true and a correctly-typed receipt, and the
//      status endpoint reflects the new state after each step. This guards the
//      sequential button flow on the frontend.
//
// Stubs used:
//   @workspace/db          → stateful in-memory pool (no real PostgreSQL)
//   ../middleware/security.js → requireAuth passes, attaches a test email
//   ../lib/pqcCrypto.js    → real module (it is pure JS with no native deps);
//                             we import it as-is so the ML-KEM-768 / ML-DSA-65
//                             round-trip actually runs.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── In-memory DB state ────────────────────────────────────────────────────────
// We use a simple flat store keyed by project_id. Each call to pool.query()
// dispatches on the first keyword of the trimmed SQL string.

interface KeyRow {
  id: number;
  project_id: number;
  key_id: string;
  kem_pub_hex: string;
  sig_pub_hex: string;
  fingerprint: string;
  sealed: boolean;
  seal_receipt: unknown;
  policy: Record<string, unknown>;
  created_at: string;
  rotated_at: string | null;
}

interface AssetRow {
  id: number;
  project_id: number;
  asset_type: string;
  asset_ref: string;
  receipt_type: string;
  receipt: unknown;
  ip_class: string;
  anchored_at: string;
}

interface EventRow {
  id: number;
  project_id: number;
  event_type: string;
  actor: string | null;
  detail: unknown;
  sig_hex: string | null;
  siem_pushed: boolean;
  created_at: string;
}

// Shared in-memory stores (reset between test suites via vi.hoisted)
const { mkStore } = vi.hoisted(() => {
  let _nextId = 1;
  const mkStore = () => ({
    keys:   [] as KeyRow[],
    assets: [] as AssetRow[],
    events: [] as EventRow[],
    nextId: () => _nextId++,
  });
  return { mkStore };
});

let store = mkStore();

// ── Pool mock ─────────────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => ({
  pool: {
    query: vi.fn(async (sql: string, params?: unknown[]) => {
      const s = sql.trim().toUpperCase();

      // DDL — always a no-op
      if (s.startsWith("CREATE TABLE") || s.startsWith("CREATE INDEX")) {
        return { rows: [] };
      }

      // ── pqe_project_keys ─────────────────────────────────────────────────
      if (s.includes("FROM PQE_PROJECT_KEYS")) {
        const pid = Number(params?.[0]);
        const rows = store.keys.filter(k => k.project_id === pid);
        return { rows };
      }

      if (s.startsWith("INSERT INTO PQE_PROJECT_KEYS")) {
        const [pid, keyId, kemPub, sigPub, fp] = params as [number, string, string, string, string];
        store.keys.push({
          id: store.nextId(), project_id: pid, key_id: keyId,
          kem_pub_hex: kemPub, sig_pub_hex: sigPub, fingerprint: fp,
          sealed: false, seal_receipt: null, policy: {},
          created_at: new Date().toISOString(), rotated_at: null,
        });
        return { rows: [] };
      }

      if (s.startsWith("UPDATE PQE_PROJECT_KEYS SET SEALED")) {
        const [receipt, pid] = params as [string, number];
        const k = store.keys.find(k => k.project_id === pid);
        if (k) { k.sealed = true; k.seal_receipt = JSON.parse(receipt); }
        return { rows: [] };
      }

      if (s.startsWith("UPDATE PQE_PROJECT_KEYS SET POLICY")) {
        const [policy, pid] = params as [string, number];
        const k = store.keys.find(k => k.project_id === pid);
        if (k) { k.policy = JSON.parse(policy); }
        return { rows: [] };
      }

      // ── pqe_sealed_assets ────────────────────────────────────────────────
      if (s.includes("FROM PQE_SEALED_ASSETS") && s.includes("GROUP BY")) {
        // asset summary aggregation
        const pid = Number(params?.[0]);
        const relevant = store.assets.filter(a => a.project_id === pid);
        // group by asset_type, ip_class
        const groups: Record<string, number> = {};
        for (const a of relevant) {
          const key = `${a.asset_type}|${a.ip_class}`;
          groups[key] = (groups[key] ?? 0) + 1;
        }
        const rows = Object.entries(groups).map(([k, cnt]) => {
          const [asset_type, ip_class] = k.split("|");
          return { asset_type, ip_class, cnt: String(cnt) };
        });
        return { rows };
      }

      if (s.includes("FROM PQE_SEALED_ASSETS") && s.includes("ORDER BY ANCHORED_AT DESC LIMIT 1")) {
        // prevAnchor query in photo-anchor
        const pid = Number(params?.[0]);
        const batches = store.assets
          .filter(a => a.project_id === pid && a.asset_type === "photo-batch")
          .sort((a, b) => b.anchored_at.localeCompare(a.anchored_at));
        return { rows: batches.slice(0, 1) };
      }

      if (s.includes("FROM PQE_SEALED_ASSETS") && s.includes("ORDER BY ANCHORED_AT DESC LIMIT 50")) {
        // audit endpoint full list
        const pid = Number(params?.[0]);
        return { rows: store.assets.filter(a => a.project_id === pid) };
      }

      if (s.startsWith("INSERT INTO PQE_SEALED_ASSETS")) {
        // Three different call shapes exist in the router; discriminate by the
        // hardcoded literals embedded in the SQL:
        //
        //   photo-anchor: VALUES($1,'photo-batch',$2,'PQPP-CR',$3,'CONTROLLED')
        //     → params = [pid, assetRef, receipt_json]
        //
        //   c2-dispatch:  VALUES($1,'c2-dispatch',$2,'PQC2-CR',$3,'CONTROLLED')
        //     → params = [pid, assetRef, receipt_json]
        //
        //   classify:     VALUES($1,$2,$3,'IPGR-CR',$4,$5)
        //     → params = [pid, assetType, assetRef, receipt_json, ipClass]
        let pid: number, assetType: string, assetRef: string,
            receiptType: string, receipt: string, ipClass: string;

        if (s.includes("'PHOTO-BATCH'")) {
          [pid, assetRef, receipt] = params as [number, string, string];
          assetType = "photo-batch"; receiptType = "PQPP-CR"; ipClass = "CONTROLLED";
        } else if (s.includes("'C2-DISPATCH'")) {
          [pid, assetRef, receipt] = params as [number, string, string];
          assetType = "c2-dispatch"; receiptType = "PQC2-CR"; ipClass = "CONTROLLED";
        } else {
          // classify: all six values are parameters ($1–$5 with hardcoded 'IPGR-CR')
          [pid, assetType, assetRef, receipt, ipClass] = params as [number, string, string, string, string];
          receiptType = "IPGR-CR";
        }

        store.assets.push({
          id: store.nextId(), project_id: pid, asset_type: assetType,
          asset_ref: assetRef, receipt_type: receiptType,
          receipt: JSON.parse(receipt), ip_class: ipClass,
          anchored_at: new Date().toISOString(),
        });
        return { rows: [] };
      }

      // ── pqe_audit_events ─────────────────────────────────────────────────
      if (s.startsWith("INSERT INTO PQE_AUDIT_EVENTS")) {
        const [pid, eventType, actor, detail, sigHex] =
          params as [number, string, string | null, string, string | null];
        store.events.push({
          id: store.nextId(), project_id: pid, event_type: eventType,
          actor, detail: JSON.parse(detail), sig_hex: sigHex,
          siem_pushed: false, created_at: new Date().toISOString(),
        });
        return { rows: [] };
      }

      if (s.includes("FROM PQE_AUDIT_EVENTS") && s.includes("ORDER BY CREATED_AT DESC LIMIT 20")) {
        const pid = Number(params?.[0]);
        const rows = store.events
          .filter(e => e.project_id === pid)
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .slice(0, 20);
        return { rows };
      }

      if (s.includes("FROM PQE_AUDIT_EVENTS") && s.includes("ORDER BY CREATED_AT DESC LIMIT 100")) {
        const pid = Number(params?.[0]);
        return { rows: store.events.filter(e => e.project_id === pid) };
      }

      if (s.includes("FROM PQE_AUDIT_EVENTS") && s.includes("SIEM_PUSHED=FALSE")) {
        const pid = Number(params?.[0]);
        const rows = store.events
          .filter(e => e.project_id === pid && !e.siem_pushed)
          .sort((a, b) => a.created_at.localeCompare(b.created_at))
          .slice(0, 50);
        return { rows };
      }

      if (s.startsWith("UPDATE PQE_AUDIT_EVENTS SET SIEM_PUSHED=TRUE")) {
        const ids = params?.[0] as number[];
        const idSet = new Set(ids);
        for (const e of store.events) {
          if (idSet.has(e.id)) e.siem_pushed = true;
        }
        return { rows: [] };
      }

      // ── qs_photos (optional — may not exist) ─────────────────────────────
      if (s.includes("FROM QS_PHOTOS") && s.includes("COUNT(*)")) {
        return { rows: [{ total: 0, cnt: 0 }] };
      }
      if (s.includes("FROM QS_PHOTOS") && s.includes("ORDER BY ID DESC")) {
        return { rows: [] };
      }

      // ── qs_measurements ───────────────────────────────────────────────────
      if (s.includes("FROM QS_MEASUREMENTS") && s.includes("COUNT(*)")) {
        return { rows: [{ cnt: 0 }] };
      }

      // Fallback — should not be hit in this suite
      console.warn("[pool mock] unhandled SQL:", sql.slice(0, 80));
      return { rows: [] };
    }),
  },
}));

// ── Security middleware mock ───────────────────────────────────────────────────
vi.mock("../middleware/security.js", () => ({
  requireAuth: (
    req: express.Request,
    _res: express.Response,
    next: express.NextFunction,
  ) => {
    (req as any).userEmail = "smoke-test@guardian-posse.test";
    next();
  },
}));

// ── Test server ───────────────────────────────────────────────────────────────
let server: http.Server;
let base: string;

beforeAll(async () => {
  // Reset store for a clean run
  store = mkStore();

  const app = express();
  app.use(express.json());

  // The router is mounted at root in production via routes/index.ts;
  // mount at /api here to mirror that prefix in all test requests.
  const { default: pqeRouter } = await import("./pqe-enclave.js");
  app.use("/api", pqeRouter);

  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(
  () => new Promise<void>((res, rej) => server.close((e) => (e ? rej(e) : res()))),
);

// ─────────────────────────────────────────────────────────────────────────────

const PROJECT_ID = 42;
const url = (path: string) => `${base}/api/projects/${PROJECT_ID}${path}`;

// Convenience: POST with JSON body
async function post(path: string, body: Record<string, unknown> = {}) {
  return fetch(url(path), {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

// ─────────────────────────────────────────────────────────────────────────────

describe("PQC Enclave — uninitialized project (no keys)", () => {
  it("GET /enclave/status returns 200 with initialized:false", async () => {
    const res = await fetch(url("/enclave/status"));
    expect(res.status).toBe(200);

    const body: any = await res.json();
    expect(body.projectId).toBe(PROJECT_ID);
    expect(body.initialized).toBe(false);
    expect(body.sealed).toBe(false);
    expect(body.keyId).toBeNull();
    expect(body.fingerprint).toBeNull();
    expect(body.sealReceipt).toBeNull();
  });

  it("status includes both algorithm labels even when uninitialized", async () => {
    const res = await fetch(url("/enclave/status"));
    const body: any = await res.json();
    // These come from the pqcCrypto constants, not the DB row
    expect(typeof body.kemAlg).toBe("string");
    expect(typeof body.sigAlg).toBe("string");
    expect(body.kemAlg.length).toBeGreaterThan(0);
  });

  it("status includes 10 regulatory citations", async () => {
    const res = await fetch(url("/enclave/status"));
    const body: any = await res.json();
    expect(Array.isArray(body.regulations)).toBe(true);
    expect(body.regulations.length).toBe(10);
    expect(body.assurance).toMatchObject({
      scope: "metadata-only", receiptAuthentication: "HMAC-SHA384",
      pqcSignatureVerified: false, assetEncryptionVerified: false,
      commandDispatchVerified: false, operationalReady: false, cnsa2Conformant: false,
    });
    const ids = body.regulations.map((r: { id: string }) => r.id);
    expect(ids).toContain("FIPS-203");
    expect(ids).toContain("FIPS-204");
    expect(ids).toContain("CNSA-2.0");
    expect(ids).toContain("10CFR73.54");
  });

  it("status includes empty assetSummary and recentEvents arrays", async () => {
    const res = await fetch(url("/enclave/status"));
    const body: any = await res.json();
    expect(Array.isArray(body.assetSummary)).toBe(true);
    expect(Array.isArray(body.recentEvents)).toBe(true);
    expect(body.assetSummary).toHaveLength(0);
    expect(body.recentEvents).toHaveLength(0);
  });

  it("seal before init returns 409", async () => {
    const res = await post("/enclave/seal");
    expect(res.status).toBe(409);
    const body: any = await res.json();
    expect(body.error).toMatch(/initialize keys first/i);
  });

  it("photo-anchor before init returns 409", async () => {
    const res = await post("/enclave/photo-anchor");
    expect(res.status).toBe(409);
    const body: any = await res.json();
    expect(body.error).toMatch(/not initialized/i);
  });

  it("siem-push before init returns 409", async () => {
    const res = await post("/enclave/siem-push");
    expect(res.status).toBe(409);
    const body: any = await res.json();
    expect(body.error).toMatch(/not initialized/i);
  });
});

// ─────────────────────────────────────────────────────────────────────────────

describe("PQC Enclave — full INIT → SEAL → PHOTO-ANCHOR → SIEM-PUSH flow", () => {
  let initReceipt: Record<string, unknown>;
  let sealReceipt: Record<string, unknown>;
  let photoReceipt: Record<string, unknown>;
  let siemReceipt: Record<string, unknown>;

  it("INIT KEYS — returns 200, ok:true, and a PQKM-CR receipt", async () => {
    const res = await post("/enclave/keys/init");
    expect(res.status).toBe(200);

    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.keyId).toBe("string");
    expect(body.keyId).toMatch(/^PQE-42-/);
    expect(typeof body.fingerprint).toBe("string");
    expect(body.manifestSigValid).toBe(true);
    expect(body.receipt.assurance).toMatchObject({
      scope: "metadata-only", pqcSignatureVerified: false, operationalReady: false,
    });

    initReceipt = body.receipt;
    expect(initReceipt.type).toBe("PQKM-CR");
    expect(initReceipt.gpInvention).toBe("GP-#1757");
    expect(typeof initReceipt.receiptId).toBe("string");
    expect(typeof initReceipt.hmac).toBe("string");
    expect((initReceipt.hmac as string).length).toBeGreaterThan(0);
  });

  it("status after INIT shows initialized:true, sealed:false", async () => {
    const res = await fetch(url("/enclave/status"));
    const body: any = await res.json();
    expect(body.initialized).toBe(true);
    expect(body.sealed).toBe(false);
    expect(typeof body.keyId).toBe("string");
    expect(typeof body.fingerprint).toBe("string");
  });

  it("INIT KEYS a second time returns 409 (idempotency guard)", async () => {
    const res = await post("/enclave/keys/init");
    expect(res.status).toBe(409);
    const body: any = await res.json();
    expect(body.error).toMatch(/already initialized/i);
  });

  it("SEAL ENCLAVE — returns 200, ok:true, and a PQCE-CR receipt", async () => {
    const res = await post("/enclave/seal");
    expect(res.status).toBe(200);

    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.manifestHash).toBe("string");
    expect(body.manifestHash.length).toBe(96); // SHA-384 hex

    sealReceipt = body.receipt;
    expect(sealReceipt.type).toBe("PQCE-CR");
    expect(sealReceipt.gpInvention).toBe("GP-#1756");
    expect(typeof sealReceipt.hmac).toBe("string");
  });

  it("status after SEAL shows sealed:true and carries sealReceipt", async () => {
    const res = await fetch(url("/enclave/status"));
    const body: any = await res.json();
    expect(body.sealed).toBe(true);
    expect(body.sealReceipt).not.toBeNull();
    expect((body.sealReceipt as any).type).toBe("PQCE-CR");
  });

  it("PHOTO-ANCHOR — returns 200, ok:true, and a PQPP-CR receipt", async () => {
    const res = await post("/enclave/photo-anchor");
    expect(res.status).toBe(200);

    const body: any = await res.json();
    expect(body.ok).toBe(true);
    expect(typeof body.chainRoot).toBe("string");
    expect(body.chainRoot.length).toBe(96); // SHA-384 hex
    // No photos in DB mock → photoCount is 0; genesis chain still valid
    expect(body.photoCount).toBe(0);

    photoReceipt = body.receipt;
    expect(photoReceipt.type).toBe("PQPP-CR");
    expect(photoReceipt.gpInvention).toBe("GP-#1758");
  });

  it("PHOTO-ANCHOR second time chains off the first chainRoot (not genesis)", async () => {
    const firstAnchor: any = await post("/enclave/photo-anchor").then(r => r.json());
    const secondAnchor: any = await post("/enclave/photo-anchor").then(r => r.json());

    // The second anchor's prevChainRoot should match the first anchor's chainRoot
    expect(secondAnchor.receipt.prevChainRoot).toBe(firstAnchor.receipt.chainRoot);
    // And the two roots must differ
    expect(secondAnchor.chainRoot).not.toBe(firstAnchor.chainRoot);
  });

  it("SIEM-PUSH — returns 200, ok:true, and a PQSI-CR receipt", async () => {
    const res = await post("/enclave/siem-push");
    expect(res.status).toBe(200);

    const body: any = await res.json();
    expect(body.ok).toBe(true);
    // SIEM_WEBHOOK_URL is not set in test env — events stay queued
    expect(body.pushed).toBe(0);
    expect(typeof body.queued).toBe("number");

    siemReceipt = body.receipt;
    expect(siemReceipt.type).toBe("PQSI-CR");
    expect(siemReceipt.gpInvention).toBe("GP-#1761");
    expect((siemReceipt as any).siemConfigured).toBe(false);
  });

  it("audit endpoint returns events for all steps performed", async () => {
    const res = await fetch(url("/enclave/audit"));
    expect(res.status).toBe(200);

    const body: any = await res.json();
    const eventTypes = (body.events as Array<{ event_type: string }>)
      .map(e => e.event_type);

    expect(eventTypes).toContain("pqe.key.init");
    expect(eventTypes).toContain("pqe.enclave.sealed");
    expect(eventTypes).toContain("pqe.photo.anchored");
    expect(eventTypes).toContain("pqe.siem.push");
  });

  it("audit endpoint returns sealed assets (photo-batch rows)", async () => {
    const res = await fetch(url("/enclave/audit"));
    const body: any = await res.json();
    const photoBatches = (body.assets as Array<{ asset_type: string }>)
      .filter(a => a.asset_type === "photo-batch");
    expect(photoBatches.length).toBeGreaterThanOrEqual(1);
  });

  it("status assetSummary reflects photo-batch assets created", async () => {
    const res = await fetch(url("/enclave/status"));
    const body: any = await res.json();
    const photoBatchRow = (body.assetSummary as Array<{ asset_type: string; cnt: string }>)
      .find(r => r.asset_type === "photo-batch");
    expect(photoBatchRow).toBeDefined();
    expect(Number(photoBatchRow!.cnt)).toBeGreaterThanOrEqual(1);
  });

  it("all receipts carry distinct receiptIds", () => {
    const ids = [initReceipt, sealReceipt, photoReceipt, siemReceipt]
      .map(r => r.receiptId as string);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("all receipts carry a non-empty HMAC", () => {
    for (const r of [initReceipt, sealReceipt, photoReceipt, siemReceipt]) {
      expect(typeof r.hmac).toBe("string");
      expect((r.hmac as string).length).toBeGreaterThan(0);
    }
  });
});
