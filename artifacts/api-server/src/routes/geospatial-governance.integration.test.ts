import { afterAll, beforeAll, describe, expect, it } from "vitest";
import express, { type Request } from "express";
import http from "node:http";
import { createHash, randomUUID } from "node:crypto";
import { pool } from "@workspace/db";
import { geospatialGovernanceProtectedRouter, geospatialGovernancePublicRouter } from "./geospatial-governance.js";
import { geospatialSignature } from "../lib/geospatial-governance-policy.js";
import { generateToken } from "../middleware/security.js";

const enabled = process.env.EPHEMERAL_DATABASE_TESTS === "1" && Boolean(process.env.DATABASE_URL);
const suite = enabled ? describe : describe.skip;
const token = "gpg_integration_test_token_not_logged";
const keyId = "gpk_integration_test_key";
const clientId = "00000000-0000-4000-8000-000000000001";
const tenantId = "tenant-integration";
const projectId = "project-integration";
const crmProjectId = 900001;
const crmOwnerEmail = "crm-key-owner@example.test";
const sha = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
let server: http.Server;
let baseUrl = "";
let publishedContract: any;

function body(overrides: Record<string, unknown> = {}) {
  return Buffer.from(JSON.stringify({
    eventId: "00000000-0000-4000-8000-000000000010", eventType: "processing",
    tenantId, projectId, occurredAt: "2025-01-01T00:00:00.000Z", idempotencyKey: "integration-event",
    subjectIdentifiers: ["asset-1"], ...overrides,
  }));
}
async function signed(route: string, bytes: Buffer, options: { nonce?: string; timestamp?: string; bodyHash?: string; signature?: string } = {}) {
  const timestamp = options.timestamp ?? new Date().toISOString();
  const nonce = options.nonce ?? `nonce-${randomUUID()}`;
  const bodyHash = options.bodyHash ?? sha(bytes);
  const signature = options.signature ?? geospatialSignature(token, "POST", route, timestamp, nonce, bodyHash);
  return fetch(`${baseUrl}${route}`, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", "X-GP-Key-Id": keyId, "X-GP-Timestamp": timestamp, "X-GP-Nonce": nonce, "X-GP-Content-SHA256": bodyHash, "X-GP-Signature-256": signature }, body: bytes });
}

suite("governed geospatial handoff (ephemeral PostgreSQL)", () => {
  beforeAll(async () => {
    await pool.query("DELETE FROM geospatial_governance_used_nonces");
    await pool.query("DELETE FROM geospatial_governance_deliveries");
    await pool.query("DELETE FROM geospatial_governance_codec_receipts");
    await pool.query("DELETE FROM geospatial_governance_receipts");
    await pool.query("DELETE FROM geospatial_governance_events");
    await pool.query("DELETE FROM geospatial_governance_service_clients");
    await pool.query("DELETE FROM qs_projects WHERE id=$1", [crmProjectId]);
    await pool.query("INSERT INTO qs_projects (id,name,owner_email) VALUES ($1,$2,$3)", [crmProjectId, "Acme Customer", crmOwnerEmail]);
    await pool.query("INSERT INTO geospatial_governance_service_clients (client_id,name,tenant_id,token_sha256,key_id,allowed_project_ids,scopes,expires_at) VALUES ($1,$2,$3,$4,$5,$6,$7,NOW()+interval '1 hour')", [clientId, "integration", tenantId, sha(token), keyId, JSON.stringify([projectId]), JSON.stringify(["governance:write", "governance:read", "codecs:request"])]);
    const app = express();
    app.use("/api/crm", express.json());
    app.use("/api/geospatial-governance", express.json({ limit: "256kb", verify: (req, _res, raw) => { (req as Request & { geospatialRawBody?: Buffer }).geospatialRawBody = Buffer.from(raw); } }));
    app.use("/api", geospatialGovernancePublicRouter);
    app.use("/api", geospatialGovernanceProtectedRouter);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address(); if (!address || typeof address === "string") throw new Error("test server did not bind");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    await pool.query("DELETE FROM geospatial_governance_used_nonces WHERE key_id=$1", [keyId]);
    await pool.query("DELETE FROM geospatial_governance_deliveries WHERE client_id=$1", [clientId]);
    await pool.query("DELETE FROM geospatial_governance_codec_receipts WHERE client_id=$1", [clientId]);
    await pool.query("DELETE FROM geospatial_governance_receipts WHERE tenant_id=$1", [tenantId]);
    await pool.query("DELETE FROM geospatial_governance_events WHERE client_id=$1", [clientId]);
    await pool.query("DELETE FROM geospatial_governance_service_clients WHERE client_id=$1", [clientId]);
    await pool.query("DELETE FROM geospatial_governance_service_clients WHERE tenant_id=$1", [`crm-project:${crmProjectId}`]);
    await pool.query("DELETE FROM qs_projects WHERE id=$1", [crmProjectId]);
  });

  it("exposes the public contract without credentials", async () => {
    const response = await fetch(`${baseUrl}/api/geospatial-governance/contract`);
    expect(response.status).toBe(200);
    publishedContract = await response.json();
    expect(publishedContract.signing.algorithm).toBe("HMAC-SHA256 keyed by token");
    expect(Object.keys(publishedContract.schemas)).toHaveLength(8);
    expect(publishedContract.endpointPaths).toMatchObject({ events: "/api/geospatial-governance/events", eventById: "/api/geospatial-governance/events/{eventId}", codecRoundTrip: "/api/geospatial-governance/codec/round-trip", deliveries: "/api/geospatial-governance/deliveries" });
    expect(publishedContract.forbiddenMetadataFields).toEqual(expect.arrayContaining(["geometry", "coordinates", "imagery", "binary"]));
  });

  it("lets a CRM project owner issue, list, rotate, and revoke only project-bound keys", async () => {
    const authorization = `Bearer ${generateToken(crmOwnerEmail, false)}`;
    const endpoint = `${baseUrl}/api/crm/projects/${crmProjectId}/contract-keys`;
    const created = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: authorization, "Content-Type": "application/json" },
      body: JSON.stringify({ name: "Acme Field Pi", scopes: ["governance:write", "governance:read"], expiresAt: new Date(Date.now() + 86_400_000).toISOString() }),
    });
    expect(created.status).toBe(201);
    const issued = await created.json();
    expect(issued).toMatchObject({ name: "Acme Field Pi", tenantId: `crm-project:${crmProjectId}`, allowedProjectIds: [`crm-project:${crmProjectId}`], status: "ACTIVE" });
    expect(issued.token).toMatch(/^gpg_/);

    const listed = await fetch(endpoint, { headers: { Authorization: authorization } });
    expect(listed.status).toBe(200);
    const workspace = await listed.json();
    expect(workspace).toMatchObject({ customerName: "Acme Customer", projectId: crmProjectId, tenantId: `crm-project:${crmProjectId}` });
    expect(workspace.clients).toHaveLength(1);
    expect(workspace.clients[0]).not.toHaveProperty("token");
    expect(workspace.clients[0]).not.toHaveProperty("tokenSha256");

    const rotated = await fetch(`${endpoint}/${issued.clientId}/rotate`, { method: "POST", headers: { Authorization: authorization } });
    expect(rotated.status).toBe(200);
    const replacement = await rotated.json();
    expect(replacement.token).toMatch(/^gpg_/);
    expect(replacement.clientId).not.toBe(issued.clientId);

    const revoked = await fetch(`${endpoint}/${replacement.clientId}/revoke`, { method: "POST", headers: { Authorization: authorization } });
    expect(revoked.status).toBe(200);
    expect((await revoked.json()).status).toBe("REVOKED");

    const otherUser = await fetch(endpoint, { headers: { Authorization: `Bearer ${generateToken("other@example.test", false)}` } });
    expect(otherUser.status).toBe(404);
  });

  it("persists signed events, replays identical bytes, and rejects conflicts/replays", async () => {
    const bytes = body();
    const created = await signed("/api/geospatial-governance/events", bytes);
    expect(created.status).toBe(201);
    const createdBody = await created.json();
    expect(publishedContract.schemas.receipt.required.every((key: string) => key in createdBody)).toBe(true);
    expect(Number((await pool.query("SELECT count(*) FROM geospatial_governance_events")).rows[0].count)).toBe(1);
    expect(Number((await pool.query("SELECT count(*) FROM geospatial_governance_receipts")).rows[0].count)).toBe(1);
    const replay = await signed("/api/geospatial-governance/events", bytes);
    expect(replay.status).toBe(200); expect((await replay.json()).replayed).toBe(true);
    expect((await signed("/api/geospatial-governance/events", body({ marking: "changed" }))).status).toBe(409);
    const reused = `nonce-${randomUUID()}`;
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000011" }), { nonce: reused })).status).toBe(201);
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000012" }), { nonce: reused })).status).toBe(409);
  });

  it("rejects signed-request and client policy failures", async () => {
    const bytes = body({ eventId: "00000000-0000-4000-8000-000000000020" });
    expect((await signed("/api/geospatial-governance/events", bytes, { bodyHash: sha("wrong") })).status).toBe(401);
    expect((await signed("/api/geospatial-governance/events", bytes, { signature: "0".repeat(64) })).status).toBe(401);
    expect((await signed("/api/geospatial-governance/events", bytes, { timestamp: "2000-01-01T00:00:00.000Z" })).status).toBe(401);
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000021", tenantId: "other" }))).status).toBe(403);
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000022", projectId: "other" }))).status).toBe(403);
    await pool.query("UPDATE geospatial_governance_service_clients SET scopes='[]'::jsonb WHERE client_id=$1", [clientId]);
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000024" }))).status).toBe(403);
    await pool.query("UPDATE geospatial_governance_service_clients SET scopes=$2 WHERE client_id=$1", [clientId, JSON.stringify(["governance:write", "governance:read", "codecs:request"])]);
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000023", geometry: {} }))).status).toBe(400);
  });

  it("persists one governed SpiderClaw delivery and replays an exact retry", async () => {
    const receipt = (await pool.query<any>("SELECT receipt_id,event_id,hash FROM geospatial_governance_receipts WHERE event_id=$1", ["00000000-0000-4000-8000-000000000010"])).rows[0];
    const delivery = Buffer.from(JSON.stringify({ eventId: receipt.event_id, receiptId: receipt.receipt_id, receiptHash: receipt.hash, idempotencyKey: "integration-spiderclaw-delivery", evidenceReferences: ["evidence-integration"] }));
    const accepted = await signed("/api/geospatial-governance/deliveries", delivery);
    expect(accepted.status).toBe(202);
    const acceptedBody = await accepted.json();
    expect(acceptedBody).toMatchObject({ status: "ACCEPTED", replayed: false, receiptId: receipt.receipt_id });
    expect(Number((await pool.query("SELECT count(*) FROM geospatial_governance_deliveries")).rows[0].count)).toBe(1);
    const actions = Number((await pool.query("SELECT count(*) FROM qs_audit_logs WHERE metadata -> 'governance' ->> 'actionType'='governed_metadata_delivery'")).rows[0].count);
    expect((await signed("/api/geospatial-governance/deliveries", delivery)).status).toBe(200);
    expect(Number((await pool.query("SELECT count(*) FROM geospatial_governance_deliveries")).rows[0].count)).toBe(1);
    expect(Number((await pool.query("SELECT count(*) FROM qs_audit_logs WHERE metadata -> 'governance' ->> 'actionType'='governed_metadata_delivery'")).rows[0].count)).toBe(actions);
    expect((await signed("/api/geospatial-governance/deliveries", Buffer.from(JSON.stringify({ eventId: receipt.event_id, receiptId: receipt.receipt_id, receiptHash: "0".repeat(64), idempotencyKey: "other-delivery" })))).status).toBe(409);
    const row = (await pool.query<any>("SELECT * FROM geospatial_governance_deliveries")).rows[0];
    expect(JSON.stringify(row)).not.toMatch(/payload|geometry|imagery|point.?cloud|compressedPayload/i);
  });

  it("runs codec integrity, persists one receipt, then denies revoked clients", async () => {
    const codec = Buffer.from(JSON.stringify({ tenantId, projectId, requestId: "00000000-0000-4000-8000-000000000030", encoding: "utf8", data: "codec integration" }));
    const response = await signed("/api/geospatial-governance/codec/round-trip", codec);
    expect(response.status).toBe(201); const result = await response.json();
    expect(result.roundTripEqual).toBe(true);
    expect(result).not.toHaveProperty("compressedPayload");
    expect(publishedContract.schemas.codecRoundTripResult.required.every((key: string) => key in result)).toBe(true);
    expect(Number((await pool.query("SELECT count(*) FROM geospatial_governance_codec_receipts")).rows[0].count)).toBe(1);
    expect(JSON.stringify((await pool.query("SELECT metadata FROM geospatial_governance_codec_receipts")).rows[0].metadata)).not.toMatch(/compressedPayload|payload|geometry|imagery|point.?cloud/i);
    await pool.query("UPDATE geospatial_governance_service_clients SET revoked_at=NOW() WHERE client_id=$1", [clientId]);
    expect((await signed("/api/geospatial-governance/events", body({ eventId: "00000000-0000-4000-8000-000000000040" }))).status).toBe(401);
  });
});