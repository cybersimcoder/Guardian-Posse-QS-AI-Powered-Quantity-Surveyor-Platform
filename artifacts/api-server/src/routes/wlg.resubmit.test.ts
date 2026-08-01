// wlg.resubmit.test.ts — Confirm CO timeline correctness after partner resubmit
//
// Scenario (task #705):
//   A partner submits CO#1 for change_type "patch".
//   A super-admin denies CO#1.
//   The partner submits CO#2 for the same change_type "patch".
//
// Expected behaviour:
//   1. CO#1 submission succeeds → status "pending", new co_number issued.
//   2. Denial of CO#1 succeeds  → CO#1 status becomes "denied".
//   3. CO#2 submission succeeds → a NEW co_number is issued (not a duplicate).
//      The partial unique index (pending|approved) is no longer violated after
//      CO#1 is denied.
//   4. GET /wlg/change-order-status returns BOTH COs as independent rows.
//   5. CO#1's stage_events lead to stage 3 (Reviewed/denied).
//      CO#2's stage_events lead to stage 2 (Under Review / submitted).
//      (Stage resolution is validated against the resolveCurrentStage logic.)
//
// Stubs:
//   - @workspace/db   → mockDbExecute (in-memory sequence)
//   - ../lib/mailer.js → mockSendMail  (fire-and-forget, never awaited)
//   - ../middleware/security.js →
//       requireAuth attaches verifiedEmail from header X-Test-Email.
//       requireSuperAdmin always passes so we can test the deny route.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Hoist spy factories ────────────────────────────────────────────────────────
const { mockDbExecute, mockSendMail } = vi.hoisted(() => {
  const mockDbExecute = vi.fn().mockResolvedValue({ rows: [] });
  const mockSendMail  = vi.fn().mockResolvedValue(true);
  return { mockDbExecute, mockSendMail };
});

// ── Mock @workspace/db ────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => ({
  db: { execute: mockDbExecute },
  sql: Object.assign(
    (strings: TemplateStringsArray, ..._vals: unknown[]) => strings.join("?"),
    { raw: () => "" },
  ),
}));

// ── Mock mailer ───────────────────────────────────────────────────────────────
vi.mock("../lib/mailer.js", () => ({ sendMail: mockSendMail }));

// ── Mock security middleware ───────────────────────────────────────────────────
// requireAuth: reads X-Test-Email header and attaches verifiedEmail.
// requireSuperAdmin: always passes (super-admin operations tested here).
vi.mock("../middleware/security.js", () => ({
  requireAuth: (req: express.Request, _res: express.Response, next: express.NextFunction) => {
    (req as any).verifiedEmail = req.headers["x-test-email"] as string ?? "";
    next();
  },
  requireSuperAdmin: (_req: express.Request, _res: express.Response, next: express.NextFunction) => {
    next();
  },
}));

// ── Import router AFTER mocks ─────────────────────────────────────────────────
import wlgRouter from "./wlg.js";

// ── Test server helpers ───────────────────────────────────────────────────────
function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use("/api", wlgRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url    : `http://127.0.0.1:${port}`,
        close  : () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

// ── Stage-resolution helper (mirrors SovereignComposer resolveCurrentStage) ────
// Re-implements the same logic locally so the test has no frontend dependency.
type StageEvent = { stage: string; at: string; actor?: string; hash?: string };
type CoRecord   = {
  id: number;
  co_number: string;
  change_type: string;
  change_title: string;
  deployment_id: string;
  status: string;
  stage_events: StageEvent[];
  receipt_hash: string | null;
  reviewer_note: string | null;
  created_at: string;
  reviewed_at: string | null;
};

function resolveStage(co: CoRecord): number {
  const stages = (co.stage_events ?? []).map(e => e.stage);
  if (stages.includes("archived"))                                         return 6;
  if (stages.includes("verified"))                                         return 5;
  if (stages.includes("patch_issued") || co.status === "patch_issued")    return 4;
  if (
    stages.includes("approved") || stages.includes("denied") ||
    co.status === "approved"    || co.status === "denied"
  )                                                                        return 3;
  if (stages.includes("submitted"))                                        return 2;
  return 0;
}

// ── Constants ─────────────────────────────────────────────────────────────────
const PARTNER_EMAIL = "partner@example.com";
const SUPER_EMAIL   = "super@gpcybersecurity.com";
const CHANGE_TYPE   = "patch";
const CO1_ID        = 42;
const CO2_ID        = 43;
const CO1_NUMBER    = "WLG-2026-00001";
const CO2_NUMBER    = "WLG-2026-00002";

// ── Shared DB response builders ───────────────────────────────────────────────
// Each call to db.execute() in wlg.ts is simulated in sequence.

/** DB answers for: POST /wlg/change-order (CO#1 — first submission) */
function dbAnswersForFirstSubmit() {
  return [
    // 1. hasActiveAck: partner has acked the agreement
    { rows: [{ id: 1 }] },
    // 2. nextCoNumber: COUNT query
    { rows: [{ cnt: "0" }] },
    // 3. INSERT wlg_change_orders → returns new row
    { rows: [{ id: CO1_ID, co_number: CO1_NUMBER }] },
  ];
}

/** DB answers for: POST /wlg/change-order-approve (deny CO#1) */
function dbAnswersForDenyCo1() {
  return [
    // 1. SELECT existing CO by id
    {
      rows: [{
        co_number   : CO1_NUMBER,
        partner_email: PARTNER_EMAIL,
        partner_org  : "Acme",
        change_type  : CHANGE_TYPE,
        change_title : "Patch #1",
        deployment_id: "DEPLOY-001",
        status       : "pending",
        stage_events : [{ stage: "submitted", at: "2026-08-01T09:00:00Z", actor: PARTNER_EMAIL }],
      }],
    },
    // 2. UPDATE wlg_change_orders SET status='denied' ...
    { rows: [] },
  ];
}

/** DB answers for: POST /wlg/change-order (CO#2 — resubmission) */
function dbAnswersForSecondSubmit() {
  return [
    // 1. hasActiveAck
    { rows: [{ id: 1 }] },
    // 2. nextCoNumber: COUNT → now 1 existing CO
    { rows: [{ cnt: "1" }] },
    // 3. INSERT → partial unique index is no longer violated (CO#1 is denied),
    //    so a new row is inserted successfully
    { rows: [{ id: CO2_ID, co_number: CO2_NUMBER }] },
  ];
}

/** DB answers for: GET /wlg/change-order-status — both COs returned */
function dbAnswersForStatusList() {
  return [
    {
      rows: [
        // CO#2 first (ORDER BY created_at DESC)
        {
          id           : CO2_ID,
          co_number    : CO2_NUMBER,
          change_type  : CHANGE_TYPE,
          change_title : "Patch #2",
          deployment_id: "DEPLOY-001",
          status       : "pending",
          stage_events : [{ stage: "submitted", at: "2026-08-01T11:00:00Z", actor: PARTNER_EMAIL }],
          receipt_hash : null,
          reviewer_note: null,
          created_at   : "2026-08-01T11:00:00Z",
          reviewed_at  : null,
        },
        // CO#1 second (older)
        {
          id           : CO1_ID,
          co_number    : CO1_NUMBER,
          change_type  : CHANGE_TYPE,
          change_title : "Patch #1",
          deployment_id: "DEPLOY-001",
          status       : "denied",
          stage_events : [
            { stage: "submitted", at: "2026-08-01T09:00:00Z", actor: PARTNER_EMAIL },
            { stage: "denied",    at: "2026-08-01T10:00:00Z" },
          ],
          receipt_hash : null,
          reviewer_note: "Out of scope",
          created_at   : "2026-08-01T09:00:00Z",
          reviewed_at  : "2026-08-01T10:00:00Z",
        },
      ],
    },
  ];
}

// ── Tests ─────────────────────────────────────────────────────────────────────

describe("WLG CO resubmit scenario (task #705)", () => {
  const ORIGINAL_ENV = { ...process.env };
  let serverUrl: string;
  let closeServer: () => Promise<void>;

  beforeEach(async () => {
    vi.clearAllMocks();
    process.env = { ...ORIGINAL_ENV };
    // Bootstrap table-creation calls at module load always return empty rows.
    mockDbExecute.mockResolvedValue({ rows: [] });
    // sendMail is fire-and-forget — must return a Promise so .catch() doesn't throw.
    mockSendMail.mockResolvedValue(true);
    const srv = await startTestServer();
    serverUrl   = srv.url;
    closeServer = srv.close;
  });

  afterEach(async () => {
    await closeServer();
    process.env = { ...ORIGINAL_ENV };
  });

  // ── 1. Submit CO#1 ──────────────────────────────────────────────────────────
  it("1. CO#1 submission returns 200 with a new co_number and pending status", async () => {
    for (const row of dbAnswersForFirstSubmit()) {
      mockDbExecute.mockResolvedValueOnce(row);
    }

    const res  = await fetch(`${serverUrl}/api/wlg/change-order`, {
      method : "POST",
      headers: { "Content-Type": "application/json", "x-test-email": PARTNER_EMAIL },
      body   : JSON.stringify({
        partnerOrg        : "Acme",
        deploymentId      : "DEPLOY-001",
        changeType        : CHANGE_TYPE,
        changeTitle       : "Patch #1",
        description       : "First patch",
        affectedComponents: "api-server",
        priority          : "standard",
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("pending");
    expect(typeof body.coNumber).toBe("string");
    expect(body.coNumber).toBe(CO1_NUMBER);
  });

  // ── 2. Deny CO#1 ───────────────────────────────────────────────────────────
  it("2. Super-admin can deny CO#1 and receives receipt with status='denied'", async () => {
    for (const row of dbAnswersForDenyCo1()) {
      mockDbExecute.mockResolvedValueOnce(row);
    }

    const res = await fetch(`${serverUrl}/api/wlg/change-order-approve`, {
      method : "POST",
      headers: {
        "Content-Type": "application/json",
        "x-test-email": SUPER_EMAIL,
      },
      body: JSON.stringify({ id: CO1_ID, action: "deny", reviewerNote: "Out of scope" }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("denied");
  });

  // ── 3. Submit CO#2 (resubmit for same change_type) ─────────────────────────
  it("3. CO#2 submission for same change_type succeeds after CO#1 is denied", async () => {
    for (const row of dbAnswersForSecondSubmit()) {
      mockDbExecute.mockResolvedValueOnce(row);
    }

    const res  = await fetch(`${serverUrl}/api/wlg/change-order`, {
      method : "POST",
      headers: { "Content-Type": "application/json", "x-test-email": PARTNER_EMAIL },
      body   : JSON.stringify({
        partnerOrg        : "Acme",
        deploymentId      : "DEPLOY-001",
        changeType        : CHANGE_TYPE,   // same change_type as CO#1
        changeTitle       : "Patch #2",
        description       : "Revised patch",
        affectedComponents: "api-server",
        priority          : "standard",
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    expect(body.status).toBe("pending");
    // Must be a distinct CO number from CO#1
    expect(body.coNumber).toBe(CO2_NUMBER);
    expect(body.coNumber).not.toBe(CO1_NUMBER);
  });

  // ── 4. Status list returns both COs independently ──────────────────────────
  it("4. GET /wlg/change-order-status returns both COs as independent rows", async () => {
    for (const row of dbAnswersForStatusList()) {
      mockDbExecute.mockResolvedValueOnce(row);
    }

    const res = await fetch(`${serverUrl}/api/wlg/change-order-status`, {
      headers: { "x-test-email": PARTNER_EMAIL },
    });

    expect(res.status).toBe(200);
    const body = await res.json() as { ok: boolean; orders: CoRecord[] };
    expect(body.ok).toBe(true);
    expect(body.orders).toHaveLength(2);

    const [newerCo, olderCo] = body.orders;
    expect(newerCo.co_number).toBe(CO2_NUMBER);
    expect(olderCo.co_number).toBe(CO1_NUMBER);
  });

  // ── 5. Each CO's stage_events resolve to the correct stage independently ────
  it("5. CO#1 (denied) resolves to stage 3 and CO#2 (submitted) resolves to stage 2", async () => {
    for (const row of dbAnswersForStatusList()) {
      mockDbExecute.mockResolvedValueOnce(row);
    }

    const res = await fetch(`${serverUrl}/api/wlg/change-order-status`, {
      headers: { "x-test-email": PARTNER_EMAIL },
    });

    const body = await res.json() as { ok: boolean; orders: CoRecord[] };
    const [co2, co1] = body.orders; // ordered newest-first

    // CO#1: submitted + denied → stage 3 (Reviewed / Approved-or-Denied panel)
    expect(resolveStage(co1)).toBe(3);

    // CO#2: submitted only → stage 2 (Under Review)
    expect(resolveStage(co2)).toBe(2);
  });

  // ── 6. Stage resolution is unaffected by the sibling CO's events ────────────
  it("6. Mixing CO#1 events into CO#2 would break stage; confirms isolation is load-bearing", () => {
    // This test documents the invariant that the DB/API must preserve:
    // each CO's stage_events must only contain events for that CO.
    const co1Events: StageEvent[] = [
      { stage: "submitted", at: "2026-08-01T09:00:00Z" },
      { stage: "denied",    at: "2026-08-01T10:00:00Z" },
    ];
    const co2Events: StageEvent[] = [
      { stage: "submitted", at: "2026-08-01T11:00:00Z" },
    ];

    const base: Omit<CoRecord, "stage_events"> = {
      id: 2, co_number: CO2_NUMBER, change_type: CHANGE_TYPE,
      change_title: "Patch #2", deployment_id: "DEPLOY-001", status: "pending",
      receipt_hash: null, reviewer_note: null,
      created_at: "2026-08-01T11:00:00Z", reviewed_at: null,
    };
    const cleanCo2: CoRecord    = { ...base, stage_events: co2Events };
    const contamCo2: CoRecord   = { ...base, stage_events: [...co1Events, ...co2Events] };

    // Clean CO#2 → Under Review (2)
    expect(resolveStage(cleanCo2)).toBe(2);
    // Contaminated CO#2 → Reviewed (3) — the wrong answer, proving the bug
    expect(resolveStage(contamCo2)).toBe(3);
  });

  // ── 7. Dedup guard: active CO blocks a concurrent duplicate ────────────────
  it("7. Submitting while a pending CO already exists returns the existing coNumber", async () => {
    mockDbExecute
      // hasActiveAck
      .mockResolvedValueOnce({ rows: [{ id: 1 }] })
      // nextCoNumber
      .mockResolvedValueOnce({ rows: [{ cnt: "1" }] })
      // INSERT ON CONFLICT DO NOTHING → 0 rows (conflict with pending CO)
      .mockResolvedValueOnce({ rows: [] })
      // SELECT existing pending CO
      .mockResolvedValueOnce({ rows: [{ co_number: CO1_NUMBER, status: "pending" }] });

    const res  = await fetch(`${serverUrl}/api/wlg/change-order`, {
      method : "POST",
      headers: { "Content-Type": "application/json", "x-test-email": PARTNER_EMAIL },
      body   : JSON.stringify({ changeType: CHANGE_TYPE }),
    });

    expect(res.status).toBe(200);
    const body = await res.json() as Record<string, unknown>;
    expect(body.ok).toBe(true);
    // Returns the existing pending CO number, not a new one
    expect(body.coNumber).toBe(CO1_NUMBER);
    expect(body.status).toBe("pending");
  });
});
