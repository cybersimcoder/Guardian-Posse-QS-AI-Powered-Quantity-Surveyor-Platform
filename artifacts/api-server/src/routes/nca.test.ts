// nca.test.ts — fail-closed tests for POST /nca/attest-session
//
// Covers:
//   1. Missing cbssd_cr  → 400 with clear error message
//   2. Missing cwesd_cr  → 400 with clear error message
//   3. Tampered cwesd_cr → different NCASD-CR (K_nca changes; all other inputs identical)
//   4. Tampered cbssd_cr → different NCASD-CR (cbssd_cr woven into chain; all other inputs identical)
//   5. Control: identical inputs with fixed entropy yield identical NCASD-CR
//
// Entropy is fully controlled so tamper-causality is proven, not just non-deterministic
// uniqueness.  randomBytes is mocked to return a fixed buffer; Date.now is spied to a
// fixed timestamp.

import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import express from "express";
import http from "node:http";
import type { AddressInfo } from "node:net";

// ── Hoist mock factories ───────────────────────────────────────────────────────
const { mockDbExecute } = vi.hoisted(() => {
  const mockDbExecute = vi.fn().mockResolvedValue({ rows: [] });
  return { mockDbExecute };
});

// ── Mock @workspace/db ────────────────────────────────────────────────────────
vi.mock("@workspace/db", () => ({
  db: { execute: mockDbExecute },
  sql: Object.assign(
    (strings: TemplateStringsArray, ..._vals: unknown[]) => strings.join("?"),
    { raw: () => "" }
  ),
}));

// ── Partially mock 'crypto': keep real createHmac/createHash, fix randomBytes ─
// vi.mock with importOriginal preserves the real implementations of every export
// except the ones we override, so the HMAC/SHA-256 chain is still authentic.
vi.mock("crypto", async (importOriginal) => {
  const real = await importOriginal<typeof import("crypto")>();
  return {
    ...real,
    // Fixed 16-byte buffer → always produces the same nonce_nca hex string
    randomBytes: vi.fn((_size: number) => Buffer.alloc(16, 0xab)),
  };
});

// ── Import router AFTER mocks ─────────────────────────────────────────────────
import ncaRouter from "./nca.js";

// ── Test server helpers ───────────────────────────────────────────────────────
function startTestServer(): Promise<{ url: string; close: () => Promise<void> }> {
  const app = express();
  app.use(express.json());
  app.use("/", ncaRouter);
  const server = http.createServer(app);
  return new Promise((resolve) => {
    server.listen(0, () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise((res) => server.close(() => res())),
      });
    });
  });
}

type JsonBody = Record<string, unknown>;

async function post(
  url: string,
  body: unknown,
): Promise<{ status: number; body: JsonBody }> {
  const res = await fetch(`${url}/nca/attest-session`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: (await res.json()) as JsonBody };
}

// ── Shared constants ──────────────────────────────────────────────────────────
const FIXED_CBSSD = "cbssd-cr-aaaa1111bbbb2222";
const FIXED_CWESD = "cwesd-cr-cccc3333dddd4444";
const FIXED_SESSION = "test-session-fixed-001";

// All entropy-variable fields are pinned so only the field under test differs.
const BASE_PAYLOAD = {
  cbssd_cr: FIXED_CBSSD,
  cwesd_cr: FIXED_CWESD,
  session_id: FIXED_SESSION,
  encoder_version: "nucleus-encoder-v1",
  decoder_version: "nucleus-decoder-v1",
  raw_bytes: 1_000_000,
  encoded_bytes: 120_000,
  encode_latency_us: 2100,
  decode_latency_us: 1800,
  throughput_bps: 4_700_000,
};

// ── Tests ─────────────────────────────────────────────────────────────────────
describe("POST /nca/attest-session — fail-closed gate", () => {
  let serverUrl: string;
  let closeServer: () => Promise<void>;
  let dateNowSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    mockDbExecute.mockResolvedValue({ rows: [] });
    // Pin Date.now() so ncaak_cr is deterministic across all tests.
    dateNowSpy = vi.spyOn(Date, "now").mockReturnValue(1_700_000_000_000);
    const srv = await startTestServer();
    serverUrl = srv.url;
    closeServer = srv.close;
  });

  afterEach(async () => {
    dateNowSpy.mockRestore();
    await closeServer();
  });

  // ── 1. Missing cbssd_cr ───────────────────────────────────────────────────
  it("returns 400 when cbssd_cr is missing", async () => {
    const { status, body } = await post(serverUrl, { cwesd_cr: FIXED_CWESD });
    expect(status).toBe(400);
    expect(body.ok).toBe(false);
    expect(typeof body.error).toBe("string");
    expect((body.error as string).toLowerCase()).toMatch(/cbssd_cr/);
  });

  // ── 2. Missing cwesd_cr ───────────────────────────────────────────────────
  it("returns 400 when cwesd_cr is missing", async () => {
    const { status, body } = await post(serverUrl, { cbssd_cr: FIXED_CBSSD });
    expect(status).toBe(400);
    expect(body.ok).toBe(false);
    expect(typeof body.error).toBe("string");
    expect((body.error as string).toLowerCase()).toMatch(/cwesd_cr/);
  });

  // ── 3. Control: identical inputs yield identical NCASD-CR ─────────────────
  // Proves that the entropy-pinning strategy is actually working.
  it("produces the same NCASD-CR for identical inputs (entropy pinned)", async () => {
    const { body: bodyA } = await post(serverUrl, BASE_PAYLOAD);
    const { body: bodyB } = await post(serverUrl, BASE_PAYLOAD);

    const rcA = bodyA.receipts as Record<string, string>;
    const rcB = bodyB.receipts as Record<string, string>;

    expect(rcA.NCASD_CR).toBeDefined();
    expect(rcA.NCASD_CR).toBe(rcB.NCASD_CR);
  });

  // ── 4. Tampered cwesd_cr → different NCASD-CR ────────────────────────────
  // session_id, cbssd_cr, and all other fields are held constant.
  // Only cwesd_cr changes, so any NCASD-CR difference is caused solely by it.
  it("produces a different NCASD-CR when cwesd_cr is tampered (all other inputs identical)", async () => {
    const { body: bodyBaseline } = await post(serverUrl, BASE_PAYLOAD);
    const { body: bodyTampered } = await post(serverUrl, {
      ...BASE_PAYLOAD,
      cwesd_cr: FIXED_CWESD + "-tampered",
    });

    const rcBaseline = bodyBaseline.receipts as Record<string, string>;
    const rcTampered = bodyTampered.receipts as Record<string, string>;

    expect(rcBaseline.NCASD_CR).toBeDefined();
    expect(rcTampered.NCASD_CR).toBeDefined();
    expect(rcBaseline.NCASD_CR).not.toBe(rcTampered.NCASD_CR);
  });

  // ── 5. Tampered cbssd_cr → different NCASD-CR ────────────────────────────
  // session_id, cwesd_cr, and all other fields are held constant.
  // Only cbssd_cr changes.
  it("produces a different NCASD-CR when cbssd_cr is tampered (all other inputs identical)", async () => {
    const { body: bodyBaseline } = await post(serverUrl, BASE_PAYLOAD);
    const { body: bodyTampered } = await post(serverUrl, {
      ...BASE_PAYLOAD,
      cbssd_cr: FIXED_CBSSD + "-tampered",
    });

    const rcBaseline = bodyBaseline.receipts as Record<string, string>;
    const rcTampered = bodyTampered.receipts as Record<string, string>;

    expect(rcBaseline.NCASD_CR).toBeDefined();
    expect(rcTampered.NCASD_CR).toBeDefined();
    expect(rcBaseline.NCASD_CR).not.toBe(rcTampered.NCASD_CR);
  });
});
