import crypto from "node:crypto";
import express from "express";
import http from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const { query } = vi.hoisted(() => ({ query: vi.fn() }));
vi.mock("@workspace/db", () => ({ pool: {
  query,
  connect: async () => ({
    query: async (sql: string, ...args: unknown[]) =>
      /^(BEGIN|COMMIT|ROLLBACK|SET LOCAL|SELECT pg_advisory_xact_lock)/.test(sql)
        ? { rows: [] } : query(sql, ...args),
    release: () => {},
  }),
} }));
vi.mock("@clerk/express", () => ({
  getAuth: vi.fn((req: any) => ({ userId: req?.clerkUserId ?? null })),
  clerkClient: { users: { getUser: vi.fn() } },
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: vi.fn((_req: any, _res: any, next: () => void) => next()),
  verifyPlatformToken: vi.fn(() => null),
  verifyToken: vi.fn(() => null),
}));

import piTelemetryRouter from "./pi-telemetry.js";
import { receiptHash, receiptSigningPayload } from "../services/pi-telemetry-evidence.js";

describe("GET /api/telemetry/receipts/:id/proof", () => {
  const app = express();
  app.use((req, _res, next) => {
    const owner = req.header("x-test-owner");
    if (owner) (req as any).clerkUserId = owner;
    (req as any).log = { error: vi.fn() };
    next();
  });
  app.use("/api", piTelemetryRouter);
  const server = http.createServer(app);
  let baseUrl = "";

  beforeAll(async () => {
    await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => new Promise<void>((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve());
  }));
  beforeEach(() => query.mockReset());

  it("binds the independently verified receipt to its signed public node ID and its owner", async () => {
    const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519");
    const issuedAt = new Date().toISOString();
    const unsignedReceipt = {
      formatVersion: 1,
      nodeId: "public-pi-node-01",
      keyId: "public-key-01",
      algorithm: "Ed25519",
      epochSeq: 7,
      issuedAt,
      payload: { health: "ok", temperatureC: 42 },
      prevReceiptHash: "GENESIS",
    };
    const canonicalPayload = receiptSigningPayload(unsignedReceipt);
    const signature = crypto.sign(null, Buffer.from(canonicalPayload, "utf8"), privateKey).toString("base64");
    const expectedReceiptHash = receiptHash(canonicalPayload);
    const proofRow = {
      id: 41,
      node_id: "public-pi-node-01",
      epoch_seq: "7",
      payload: unsignedReceipt.payload,
      receipt_version: 1,
      key_id: "public-key-01",
      issued_at: issuedAt,
      prev_receipt_hash: "GENESIS",
      signature,
      receipt_hash: expectedReceiptHash,
      crypto_status: "verified",
      verified_at: issuedAt,
      public_key_pem: publicKey.export({ type: "spki", format: "pem" }).toString(),
    };
    query.mockImplementation(async (sql: unknown, values?: unknown[]) => {
      if (typeof sql !== "string") return { rows: [] };
      if (sql.includes("WHERE p.id = $1 AND p.owner_id = $2")) {
        expect(sql).toContain("COALESCE(k.public_node_id, p.node_id) AS node_id");
        expect(sql).toContain("k.owner_id = p.owner_id");
        expect(values?.[0]).toBe(41);
        return { rows: values?.[1] === "clerk:alice" ? [proofRow] : [] };
      }
      return { rows: [] };
    });

    const otherOwnerResponse = await fetch(`${baseUrl}/api/telemetry/receipts/41/proof`, {
      headers: { "x-test-owner": "bob" },
    });
    expect(otherOwnerResponse.status).toBe(404);
    expect(await otherOwnerResponse.json()).toEqual({ error: "receipt_not_found" });

    const ownerResponse = await fetch(`${baseUrl}/api/telemetry/receipts/41/proof`, {
      headers: { "x-test-owner": "alice" },
    });
    expect(ownerResponse.status).toBe(200);
    const body = await ownerResponse.json();
    expect(body.receipt).toMatchObject({
      nodeId: "public-pi-node-01",
      keyId: "public-key-01",
      epochSeq: 7,
      signature,
    });
    expect(body.verification).toMatchObject({
      status: "verified",
      recomputedReceiptHash: expectedReceiptHash,
      verifiedAt: issuedAt,
    });
    expect(body.canonicalPayload).toBe(canonicalPayload);
    expect(query.mock.calls.filter(([sql]) => String(sql).includes("WHERE p.id = $1 AND p.owner_id = $2"))
      .map(([, values]) => values)).toEqual([[41, "clerk:bob"], [41, "clerk:alice"]]);
    expect(query.mock.calls.every(([sql]) => typeof sql === "string")).toBe(true);
  });
});