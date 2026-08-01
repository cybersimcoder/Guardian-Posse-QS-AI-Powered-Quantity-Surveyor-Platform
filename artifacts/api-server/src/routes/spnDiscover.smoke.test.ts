// ─── Smoke guard: SPN mesh enrollment returns a complete 10-receipt chain ─────
//
// WHAT THIS PROVES
// ────────────────
// POST /spn/discover is the enrollment handshake for FAM-SPN (GP-#1633–#1642).
// It must derive and return all 10 receipts in a single response — SPNDI-CR
// through SPNSD-CR — before any node can join the mesh.  A broken HMAC key,
// a missing environment variable, or a silently-undefined intermediate value
// would truncate the chain without throwing.  This suite catches that at the
// HTTP boundary, not at the unit level, so the full handler code path runs.
//
// Three scenarios are covered:
//
//   1. Happy path — all 10 receipt keys are present, each is a 64-char hex
//      string, SPNSD-CR is exactly 64 hex chars, and vgsBinding.transitiveBinding
//      is present (confirms VGSSD-CR dependency field is wired).
//
//   2. vgssdCr provided — when the caller supplies a VGSSD-CR parent, the
//      SPNCW-CR and SPNSD-CR receipts must embed it (parentReceipt ≠ the
//      fallback "VGSSD-CR:not-provided" sentinel).
//
//   3. Missing body fields — a request without meshId+siteId must return 400.
//
//   4. Unauthenticated — a request without a Bearer token must return 401.
//
// MOCKING STRATEGY
// ────────────────
// @workspace/db is mocked: DDL (CREATE TABLE) and DML (INSERT … ON CONFLICT)
// both return empty rows so the handler can complete without a live Postgres
// connection.  The receipt derivation is pure crypto (sha256/hmac via Node
// crypto) and runs unmodified.

import { describe, it, expect, vi, beforeAll, afterAll } from "vitest";
import http from "node:http";
import type { AddressInfo } from "node:net";
import jwt from "jsonwebtoken";

// ── Inject SESSION_SECRET before any module that reads it is loaded ───────────
const TEST_SECRET = "smoke-test-session-secret-spn-720";
process.env.SESSION_SECRET = TEST_SECRET;

// ── @workspace/db mock — DDL + DML stubs ─────────────────────────────────────
// spn.ts only calls db.execute() for CREATE TABLE and INSERT … ON CONFLICT.
// All calls return empty rows so the handler completes the full receipt chain.
vi.mock("@workspace/db", () => ({
  db: {
    execute: vi.fn(async () => ({ rows: [], rowCount: 0 })),
  },
}));

// ── JWT factory — mirrors security.ts signToken() ────────────────────────────
function makeToken(email: string, isAdmin = false): string {
  return jwt.sign({ email, isAdmin }, TEST_SECRET, { expiresIn: "1h" });
}

const VALID_TOKEN = makeToken("mesh-node@guardianposse.com");

// ── Expected receipt keys (GP-#1633–#1642) ───────────────────────────────────
const RECEIPT_KEYS = [
  "SPNDI-CR (GP-#1633)",
  "SPNMR-CR (GP-#1634)",
  "SPNPR-CR (GP-#1635)",
  "SPNCW-CR (GP-#1636)",
  "SPNHB-CR (GP-#1637)",
  "SPNRC-CR (GP-#1638)",
  "SPNFC-CR (GP-#1639)",
  "SPNRL-CR (GP-#1640)",
  "SPNGF-CR (GP-#1641)",
  "SPNSD-CR (GP-#1642)",
] as const;

const HEX64 = /^[0-9a-f]{64}$/;

// ── Express server helpers ────────────────────────────────────────────────────
async function bootServer(): Promise<{ server: http.Server; base: string }> {
  const express = (await import("express")).default;
  const { default: spnRouter } = await import("./spn.js");

  const app = express();
  app.use(express.json());
  app.use("/api/spn", spnRouter);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return { server, base };
}

function closeServer(server: http.Server): Promise<void> {
  return new Promise<void>((resolve, reject) =>
    server.close((err) => (err ? reject(err) : resolve())),
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Suite 1 — Happy path: all 10 receipts present and well-formed
// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/spn/discover — happy path: complete 10-receipt chain", () => {
  let server: http.Server;
  let base: string;
  let body: Record<string, unknown>;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-alpha", siteId: "site-001" }),
    });
    body = (await res.json()) as Record<string, unknown>;
  });

  afterAll(() => closeServer(server));

  it("returns HTTP 200", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-alpha", siteId: "site-002" }),
    });
    expect(res.status).toBe(200);
  });

  it("body carries ok:true", () => {
    expect(body.ok).toBe(true);
  });

  it("body contains a receipts object", () => {
    expect(typeof body.receipts).toBe("object");
    expect(body.receipts).not.toBeNull();
  });

  it("receipts object contains all 10 keys (SPNDI-CR through SPNSD-CR)", () => {
    const receipts = body.receipts as Record<string, unknown>;
    for (const key of RECEIPT_KEYS) {
      expect(receipts, `missing receipt: ${key}`).toHaveProperty(key);
    }
    expect(Object.keys(receipts)).toHaveLength(10);
  });

  it("every receipt value is a 64-character lowercase hex string", () => {
    const receipts = body.receipts as Record<string, unknown>;
    for (const key of RECEIPT_KEYS) {
      const value = receipts[key];
      expect(
        typeof value === "string" && HEX64.test(value),
        `${key} = "${value}" is not a 64-char hex string`,
      ).toBe(true);
    }
  });

  it("SPNSD-CR (GP-#1642) is exactly a 64-char hex string (SHA-256 output)", () => {
    const receipts = body.receipts as Record<string, string>;
    const spnsdCr = receipts["SPNSD-CR (GP-#1642)"];
    expect(typeof spnsdCr).toBe("string");
    expect(spnsdCr).toHaveLength(64);
    expect(HEX64.test(spnsdCr)).toBe(true);
  });

  it("vgsBinding.transitiveBinding is present (confirms VGSSD-CR dependency field)", () => {
    const vgs = body.vgsBinding as Record<string, unknown> | undefined;
    expect(vgs).toBeDefined();
    expect(typeof vgs!.transitiveBinding).toBe("string");
    expect((vgs!.transitiveBinding as string).length).toBeGreaterThan(0);
  });

  it("meshNodeId is present in the response", () => {
    expect(typeof body.meshNodeId).toBe("string");
    expect((body.meshNodeId as string).length).toBeGreaterThan(0);
  });

  it("chainId is the first 16 chars of SPNSD-CR", () => {
    const receipts = body.receipts as Record<string, string>;
    const spnsdCr = receipts["SPNSD-CR (GP-#1642)"];
    expect(body.chainId).toBe(spnsdCr.slice(0, 16));
  });

  it("all 10 receipts are distinct (no two derive to the same hash)", () => {
    const receipts = body.receipts as Record<string, string>;
    const values = RECEIPT_KEYS.map((k) => receipts[k]);
    const unique = new Set(values);
    expect(unique.size).toBe(10);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 2 — VGSSD-CR parent binding: codeword receipts embed the supplied hash
// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/spn/discover — VGSSD-CR parent binding", () => {
  let server: http.Server;
  let base: string;
  const VGSSD_CR = "a".repeat(64);

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns HTTP 200 when vgssdCr is provided", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-beta", siteId: "site-010", vgssdCr: VGSSD_CR }),
    });
    expect(res.status).toBe(200);
  });

  it("vgsBinding.parentReceipt reflects the supplied vgssdCr", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-beta", siteId: "site-011", vgssdCr: VGSSD_CR }),
    });
    const json = (await res.json()) as { vgsBinding: { parentReceipt: string } };
    expect(json.vgsBinding.parentReceipt).toBe(VGSSD_CR);
  });

  it("without vgssdCr the parentReceipt falls back to the sentinel", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-beta", siteId: "site-012" }),
    });
    const json = (await res.json()) as { vgsBinding: { parentReceipt: string } };
    expect(json.vgsBinding.parentReceipt).toBe("VGSSD-CR:not-provided");
  });

  it("SPNSD-CR differs between a bound and an unbound enrollment (parent receipt is embedded)", async () => {
    const [resBound, resUnbound] = await Promise.all([
      fetch(`${base}/api/spn/discover`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${VALID_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ meshId: "mesh-gamma", siteId: "site-020", vgssdCr: VGSSD_CR }),
      }),
      fetch(`${base}/api/spn/discover`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${VALID_TOKEN}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ meshId: "mesh-gamma", siteId: "site-021" }),
      }),
    ]);

    const [jBound, jUnbound] = await Promise.all([
      resBound.json() as Promise<{ receipts: Record<string, string> }>,
      resUnbound.json() as Promise<{ receipts: Record<string, string> }>,
    ]);

    const spnsdBound   = jBound.receipts["SPNSD-CR (GP-#1642)"];
    const spnsdUnbound = jUnbound.receipts["SPNSD-CR (GP-#1642)"];

    // Both must be valid 64-char hex strings
    expect(HEX64.test(spnsdBound)).toBe(true);
    expect(HEX64.test(spnsdUnbound)).toBe(true);

    // And they must differ — the parent receipt is baked into the chain root
    expect(spnsdBound).not.toBe(spnsdUnbound);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 3 — Missing body fields return 400
// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/spn/discover — missing body fields return 400", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 400 when both meshId and siteId are absent", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const json = (await res.json()) as { error: string };
    expect(json.error).toMatch(/meshId.*siteId|required/i);
  });

  it("returns 400 when only meshId is provided", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-only" }),
    });
    expect(res.status).toBe(400);
  });

  it("returns 400 when only siteId is provided", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${VALID_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ siteId: "site-only" }),
    });
    expect(res.status).toBe(400);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// Suite 4 — Unauthenticated requests are rejected
// ─────────────────────────────────────────────────────────────────────────────

describe("POST /api/spn/discover — unauthenticated requests are rejected", () => {
  let server: http.Server;
  let base: string;

  beforeAll(async () => {
    ({ server, base } = await bootServer());
  });

  afterAll(() => closeServer(server));

  it("returns 401 when no Authorization header is sent", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ meshId: "mesh-alpha", siteId: "site-noauth" }),
    });
    expect(res.status).toBe(401);
  });

  it("returns 401 when an invalid token is sent", async () => {
    const res = await fetch(`${base}/api/spn/discover`, {
      method: "POST",
      headers: {
        Authorization: "Bearer this-is-not-a-valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ meshId: "mesh-alpha", siteId: "site-badtoken" }),
    });
    expect(res.status).toBe(401);
  });
});
