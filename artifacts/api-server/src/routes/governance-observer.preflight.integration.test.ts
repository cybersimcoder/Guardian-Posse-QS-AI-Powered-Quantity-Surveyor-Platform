import { createHash, generateKeyPairSync, randomUUID } from "node:crypto";
import express from "express";
import type { Server } from "node:http";
import { pool } from "@workspace/db";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { assertGovernorTestDatabase } from "../../scripts/guardian-governor-test-isolation.js";
import { CheckObserverBindingPreflightResponse } from "@workspace/api-zod";

vi.mock("@clerk/express", () => ({
  getAuth: (req: any) => ({ userId: req?.clerkUserId ?? null }), clerkClient: {},
}));
vi.mock("../middleware/security.js", () => ({
  requirePlatformAuth: (_req: any, _res: any, next: () => void) => next(),
  verifyToken: (token: string) => token === "fixture-legacy" ? { email: "fixture@example.test", isAdmin: true } : null,
  verifyPlatformToken: (token: string) => token === "fixture-platform" ? { userId: "fixture-local" } : null,
}));
import observerRouter from "./governance-observer.js";
import { ensurePiTelemetryTables } from "./pi-telemetry.js";
import { governanceBindingPreflight } from "../services/governanceBindingPreflight.js";

describe.skipIf(process.env.EPHEMERAL_DATABASE_TESTS !== "1")("live metadata preflight (disposable PostgreSQL)", () => {
  const suffix = randomUUID(), subject = `fixture-preflight-${suffix}`, owner = `clerk:${subject}`;
  const node = `fixture-source-${suffix}`, legacy = `fixture-legacy-${suffix}`, other = `fixture-other-${suffix}`;
  const pair = generateKeyPairSync("ed25519");
  const pem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
  const pin = createHash("sha256").update(pair.publicKey.export({ type: "spki", format: "der" })).digest("hex");
  const keys = [node, legacy, other, `${node}-duplicate`, `${node}-revoked`, `${node}-invalid`, `${node}-rsa`, `${node}-crlf`];
  let isolated = false, server: Server | undefined, base: string;
  async function insert(key: string, source: string, own: string | null, publicKey = pem, status = "active", algorithm = "Ed25519") {
    await pool.query(
      `INSERT INTO pi_telemetry_node_keys(key_id,node_id,public_key_pem,status,public_node_id,public_key_id,owner_id,algorithm)
       VALUES($1,$2,$3,$4,$5,$1,$6,$7)`,
      [key, source, publicKey, status, own ? source : null, own, algorithm]);
  }
  async function post(input: unknown = { sourceNodeId: node, expectedSpkiSha256: pin }, headers: Record<string, string> = { "x-fixture-owner": subject }) {
    return fetch(`${base}/governance-observer/binding-preflight`, {
      method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(input),
    });
  }
  async function snapshot() {
    const rows = await pool.query(
      "SELECT row_to_json(k)::text AS bytes FROM pi_telemetry_node_keys k WHERE key_id=ANY($1) ORDER BY key_id", [keys]);
    return rows.rows;
  }
  beforeAll(async () => {
    await assertGovernorTestDatabase(pool);
    isolated = true;
    vi.stubEnv("GP_AUTH_MODE", "clerk");
    vi.stubEnv("PI_TELEMETRY_SCOPE_MODE", "");
    await ensurePiTelemetryTables();
    await insert(node, node, owner);
    await insert(legacy, legacy, null);
    await insert(other, other, `clerk:fixture-other-${suffix}`);
    await insert(`${node}-revoked`, `${node}-revoked`, owner, pem, "revoked");
    await insert(`${node}-invalid`, `${node}-invalid`, owner, "fixture-malformed-public-key");
    await insert(`${node}-rsa`, `${node}-rsa`, owner, pem, "active", "RSA");
    await insert(`${node}-crlf`, `${node}-crlf`, owner, pem.replaceAll("\n", "\r\n"));
    const app = express().use(express.json()).use((req, _res, next) => {
      (req as any).clerkUserId = req.headers["x-fixture-owner"]; next();
    }).use(observerRouter);
    await new Promise<void>(resolve => { server = app.listen(0, "127.0.0.1", resolve); });
    const address = server!.address();
    if (!address || typeof address === "string") throw Error("fixture server unavailable");
    base = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    if (server) await new Promise<void>((resolve, reject) => server!.close(error => error ? reject(error) : resolve()));
    if (isolated) await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=ANY($1)", [keys]);
    vi.unstubAllEnvs();
  });

  it("returns a validated, unsigned blocked assessment without changing registry rows", async () => {
    const before = await snapshot();
    const response = await post();
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("vary")).toContain("Authorization");
    const wire = await response.json();
    expect(typeof wire.checkedAt).toBe("string");
    const body = CheckObserverBindingPreflightResponse.parse({ ...wire, checkedAt: new Date(wire.checkedAt) });
    expect(body).toMatchObject({
      sourceState: "OWNER_SCOPED_METADATA_MATCH", admission: "BLOCKED",
      operationalStatus: "NOT_QUALIFIED", mutationsPerformed: false, underlyingReceiptVerification: "NOT_PERFORMED",
    });
    expect(body.checks.find(c => c.id === "prospective-binding-protocol")?.status).toBe("NOT_IMPLEMENTED");
    const text = JSON.stringify(body);
    for (const omitted of [pem, owner, '"signature"', "fixture-malformed-public-key", '"payload"', '"token"']) {
      expect(text).not.toContain(omitted);
    }
    expect(await snapshot()).toEqual(before);
  });
  it.each(["ownerless", "foreign", "missing", "revoked"])("does not disclose %s source existence", async kind => {
    const sourceNodeId = { ownerless: legacy, foreign: other, missing: "fixture-missing", revoked: `${node}-revoked` }[kind]!;
    const response = await post({ sourceNodeId, expectedSpkiSha256: pin });
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.sourceState).toBe("NOT_OWNED_OR_UNAVAILABLE");
    expect(body.admission).toBe("BLOCKED");
    expect(body.checks.find((c: any) => c.id === "owner-scoped-key-metadata").status).toBe("NOT_CONFIRMED");
  });
  it("isolates the same public source label between cloud owners", async () => {
    const response = await post(undefined, { "x-fixture-owner": `fixture-other-${suffix}` });
    expect((await response.json()).sourceState).toBe("NOT_OWNED_OR_UNAVAILABLE");
  });
  it.each(["", "fixture-platform", "fixture-legacy", "vgs_fixture", "bad"])("rejects unsupported session %s", async token => {
    const response = await post(undefined, token ? { Authorization: `Bearer ${token}` } : {});
    expect([401, 403]).toContain(response.status);
  });
  it.each([
    { sourceNodeId: node, expectedSpkiSha256: pin, ownerId: owner },
    { sourceNodeId: node, expectedSpkiSha256: pin, publicKeyPem: pem },
    { sourceNodeId: node, expectedSpkiSha256: pin, enableCapture: true },
    { sourceNodeId: "https://fixture.test", expectedSpkiSha256: pin },
    { sourceNodeId: node, expectedSpkiSha256: "A".repeat(64) },
    { sourceNodeId: node, expectedSpkiSha256: "f".repeat(65) },
    { sourceNodeId: node }, {},
  ])("rejects extra authority, payload and invalid input %#", async input => {
    expect((await post(input)).status).toBe(400);
  });
  it("compares DER fingerprints rather than PEM encodings", async () => {
    const response = await post({ sourceNodeId: `${node}-crlf`, expectedSpkiSha256: pin });
    expect((await response.json()).sourceState).toBe("OWNER_SCOPED_METADATA_MATCH");
    const mismatch = await post({ sourceNodeId: node, expectedSpkiSha256: "f".repeat(64) });
    expect((await mismatch.json()).sourceState).toBe("PIN_MISMATCH");
  });
  it.each(["invalid", "rsa"])("fails closed on %s key metadata", async kind => {
    const response = await post({ sourceNodeId: `${node}-${kind}`, expectedSpkiSha256: pin });
    expect((await response.json()).sourceState).toBe("INVALID_KEY_METADATA");
  });
  it("refuses ambiguous active keys", async () => {
    await insert(`${node}-duplicate`, node, owner);
    try {
      const response = await post();
      expect((await response.json()).sourceState).toBe("AMBIGUOUS_ACTIVE_KEYS");
    } finally { await pool.query("DELETE FROM pi_telemetry_node_keys WHERE key_id=$1", [`${node}-duplicate`]); }
  });
  it("reports unavailable storage as 503, never source absence or a successful preflight", async () => {
    const connect = vi.spyOn(pool, "connect").mockRejectedValueOnce(new Error("fixture-private-database-details"));
    try {
      const response = await post();
      expect(response.status).toBe(503);
      expect(await response.json()).toEqual({ error: "observer_evidence_store_unavailable" });
    } finally { connect.mockRestore(); }
  });
  it("enforces PostgreSQL transaction_read_only and releases session settings", async () => {
    const client = await pool.connect();
    let observedReadOnly = false;
    try {
      await governanceBindingPreflight({
        query: pool.query.bind(pool),
        connect: async () => ({
          query: async (sql: string, values?: unknown[]) => {
            const result = await client.query(sql, values);
            if (sql.startsWith("BEGIN")) {
              const check = await client.query("SHOW transaction_read_only");
              observedReadOnly = check.rows[0].transaction_read_only === "on";
            }
            return result;
          },
          release: () => undefined,
        }),
      }, owner, { sourceNodeId: node, expectedSpkiSha256: pin });
      expect(observedReadOnly).toBe(true);
      expect((await client.query("SHOW transaction_read_only")).rows[0].transaction_read_only).toBe("off");
    } finally { client.release(); }
  });
});
