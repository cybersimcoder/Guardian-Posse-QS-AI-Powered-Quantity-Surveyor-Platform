import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import {
  canonicalGeospatialSignatureInput, geospatialChainHash, geospatialSha256, geospatialSignature,
  idempotencyOutcome, isFreshGeospatialTimestamp, machineClientAllows, nativeSourceProjection,
  nonceOutcome, publicServiceClient,
  decodeCodecInput, roundTripHashesMatch,
  GEOSPATIAL_CONTRACT_EXAMPLES, GEOSPATIAL_CONTRACT_SCHEMAS, GEOSPATIAL_FORBIDDEN_METADATA_FIELDS, GEOSPATIAL_SCHEMA_VERSION,
} from "./geospatial-governance-policy.js";
import { canonicalInput as cliCanonicalInput, sign as cliSign } from "../../scripts/geospatial-governance-client.mjs";

describe("geospatial governance policy", () => {
  const token = "gpg_secret_returned_once";
  const timestamp = "2025-01-01T00:00:00.000Z";
  const nonce = "a-unique-nonce-1234";
  const body = Buffer.from('{"eventId":"00000000-0000-4000-8000-000000000001"}');
  const hash = geospatialSha256(body);

  it("uses the documented canonical HMAC input and exact body bytes", () => {
    expect(canonicalGeospatialSignatureInput("POST", "/api/geospatial-governance/events", timestamp, nonce, hash))
      .toBe(`POST\n/api/geospatial-governance/events\n${timestamp}\n${nonce}\n${hash}`);
    const signature = geospatialSignature(token, "POST", "/api/geospatial-governance/events", timestamp, nonce, hash);
    expect(signature).toMatch(/^[a-f0-9]{64}$/);
    expect(signature).not.toBe(geospatialSignature(token, "POST", "/api/geospatial-governance/events", timestamp, nonce, geospatialSha256(Buffer.from(body.toString() + " "))));
    expect(hash).not.toBe(geospatialSha256(Buffer.from('{"eventId": "00000000-0000-4000-8000-000000000001"}')));
  });

  it("rejects stale timestamps and nonce replays by policy", () => {
    const now = Date.parse(timestamp);
    expect(isFreshGeospatialTimestamp(timestamp, now)).toBe(true);
    expect(isFreshGeospatialTimestamp(timestamp, now + 300_001)).toBe(false);
    expect(nonceOutcome(true)).toBe("accepted");
    expect(nonceOutcome(false)).toBe("replayed");
  });

  it("enforces write scope and tenant/project isolation", () => {
    const client = { tenant_id: "tenant-a", allowed_project_ids: ["project-a"], scopes: ["governance:write"] };
    expect(machineClientAllows(client, "governance:write", "tenant-a", "project-a")).toBe(true);
    expect(machineClientAllows({ ...client, scopes: [] }, "governance:write", "tenant-a", "project-a")).toBe(false);
    expect(machineClientAllows(client, "governance:write", "tenant-b", "project-a")).toBe(false);
    expect(machineClientAllows(client, "governance:write", "tenant-a", "project-b")).toBe(false);
  });

  it("makes same event payload a replay and changed content a conflict", () => {
    expect(idempotencyOutcome(null, hash)).toBe("create");
    expect(idempotencyOutcome(hash, hash)).toBe("replay");
    expect(idempotencyOutcome(hash, geospatialSha256("changed"))).toBe("conflict");
  });

  it("binds each deterministic chain hash to its predecessor", () => {
    const first = geospatialChainHash("event-1", hash, null);
    const second = geospatialChainHash("event-2", hash, first);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    expect(second).not.toBe(first);
    expect(geospatialChainHash("event-2", hash, null)).not.toBe(second);
  });

  it("never projects a plaintext token or persisted token hash in normal client responses", () => {
    const response = publicServiceClient({ clientId: "id", keyId: "key", token, tokenSha256: geospatialSha256(token), token_sha256: geospatialSha256(token) });
    expect(response).toEqual({ clientId: "id", keyId: "key" });
    expect(JSON.stringify(response)).not.toContain(token);
    expect(JSON.stringify(response)).not.toContain(geospatialSha256(token));
  });

  it("keeps connected native sources null-scored without an operator catalog denominator", () => {
    expect(nativeSourceProjection("cmmc-l1-hub", 0, 0, 93, new Date(timestamp))).toMatchObject({ status: "CONNECTED_NO_EVIDENCE", score: null });
    expect(nativeSourceProjection("cmmc-l1-hub", 1, 0, 93, new Date(timestamp))).toMatchObject({ status: "CONNECTED_WITH_EVIDENCE", score: null });
  });

  it("accepts valid utf8/base64 codec input and fails closed on tampered output", () => {
    const utf8 = decodeCodecInput("utf8", "codec ✓");
    const base64 = decodeCodecInput("base64", Buffer.from("codec ✓", "utf8").toString("base64"));
    expect(utf8?.equals(base64!)).toBe(true);
    expect(decodeCodecInput("base64", "not base64!")).toBeNull();
    expect(roundTripHashesMatch(utf8!, Buffer.from("tampered"))).toBe(false);
  });

  it("declares immutable codec receipt persistence and reuses machine authorization", () => {
    const route = fs.readFileSync(path.resolve(import.meta.dirname, "../routes/geospatial-governance.ts"), "utf8");
    const schema = fs.readFileSync(path.resolve(import.meta.dirname, "../../../../lib/db/src/schema/geospatial-governance.ts"), "utf8");
    expect(route).toContain('post("/geospatial-governance/codec/round-trip", machineAuth');
    expect(route).toContain("geospatial_governance_codec_receipts");
    expect(schema).toContain("geospatialGovernanceCodecReceiptsTable");
    expect(schema).toContain("requestUnique");
  });

  it("mounts the public contract before the broad protected auth wall", () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, "../routes/index.ts"), "utf8");
    expect(source.indexOf("router.use(geospatialGovernancePublicRouter)")).toBeLessThan(source.indexOf("protectedRouter.use(requireAuth)"));
  });

  it("keeps CLI canonical signing exactly aligned and does not accept or print credentials", () => {
    const apiCanonical = canonicalGeospatialSignatureInput("POST", "/api/geospatial-governance/events", timestamp, nonce, hash);
    expect(cliCanonicalInput("POST", "/api/geospatial-governance/events", timestamp, nonce, hash)).toBe(apiCanonical);
    expect(cliSign(token, "POST", "/api/geospatial-governance/events", timestamp, nonce, hash))
      .toBe(geospatialSignature(token, "POST", "/api/geospatial-governance/events", timestamp, nonce, hash));
    const cli = fs.readFileSync(path.resolve(import.meta.dirname, "../../scripts/geospatial-governance-client.mjs"), "utf8");
    expect(cli).not.toMatch(/argv(?:\[[^\]]+\]|\.\w+)*.*(?:token|key)/i);
    expect(cli).not.toMatch(/console\.(?:log|error).*signature/i);
    expect(cli).not.toMatch(/console\.(?:log|error).*token/i);
  });

  it("publishes eight stable draft-2020-12 schema documents with validating examples and no credentials", () => {
    expect(Object.keys(GEOSPATIAL_CONTRACT_SCHEMAS)).toHaveLength(8);
    for (const schema of Object.values(GEOSPATIAL_CONTRACT_SCHEMAS)) {
      expect(schema.$schema).toBe(GEOSPATIAL_SCHEMA_VERSION);
      expect(schema.$id).toMatch(/^https:\/\/api\.guardianposse\.com\/schemas\//);
      expect(JSON.stringify(schema)).not.toMatch(/token|secret|admin/i);
    }
    for (const [name, example] of Object.entries(GEOSPATIAL_CONTRACT_EXAMPLES)) {
      const schema = GEOSPATIAL_CONTRACT_SCHEMAS[name as keyof typeof GEOSPATIAL_CONTRACT_SCHEMAS];
      expect(schema.required.every((field) => field in example)).toBe(true);
    }
    expect(GEOSPATIAL_CONTRACT_SCHEMAS.eventInput.additionalProperties).toBe(false);
    expect(GEOSPATIAL_CONTRACT_SCHEMAS.eventInput.required).toEqual(expect.arrayContaining(["eventId", "eventType", "tenantId", "projectId", "occurredAt", "idempotencyKey"]));
    expect(GEOSPATIAL_CONTRACT_SCHEMAS.eventInput.properties.eventType).toMatchObject({ enum: expect.arrayContaining(["processing", "defect"]) });
    expect(GEOSPATIAL_FORBIDDEN_METADATA_FIELDS).toEqual(expect.arrayContaining(["geometry", "coordinates", "imagery", "binary"]));
  });
});