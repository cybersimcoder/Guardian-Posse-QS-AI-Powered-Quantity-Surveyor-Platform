import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { createHash, randomBytes } from "node:crypto";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("@workspace/db", async () => ({
  ...await vi.importActual<typeof import("@workspace/db/schema")>("@workspace/db/schema"),
  db: { transaction: () => { throw Error("global transactions forbidden"); } },
  pool: { query: () => { throw Error("global SQL forbidden"); } },
}));
import { auditLogsTable, guardianGovernorReceiptsTable } from "@workspace/db";
import { PgDialect } from "drizzle-orm/pg-core";
import { appendHostedGovernorReceipt, verifyHostedGovernorReceipt } from "./hosted-governor-evidence.js";
import { signAuditRecord, verifyAuditRecord } from "./audit-integrity.js";
import { sigGenerateKeyPair, toHex } from "./pqcCrypto.js";
import { canonicalBinding, CODEC_BINDING_SCHEMA, loadCodecArtifactBinding } from "../hosted/codec-artifact-binding.js";
const sha = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const input = {
  projectId: 7, proposalId: "unit-proposal", agentId: "unit-agent", toolId: "hash.sha256", action: "hash",
  payloadHash: sha("payload fixture"), policyDigest: sha("policy fixture"), policyVersion: 1,
  eventType: "proposal.create", outcome: "requested", actor: "owner@example.test",
  detail: { leaseId: "unit-lease", leaseExpiresAt: new Date(Date.now() + 60_000).toISOString(), approvalRequired: true },
};
const expected = {
  projectId: input.projectId, proposalId: input.proposalId, agentId: input.agentId, toolId: input.toolId,
  action: input.action, payloadHash: input.payloadHash, policyDigest: input.policyDigest,
  policyVersion: 1, eventType: input.eventType, leaseId: "unit-lease",
  leaseExpiresAt: input.detail.leaseExpiresAt, approvalRequired: true,
};
let directory: string, binding: ReturnType<typeof loadCodecArtifactBinding>;
const environmentNames = ["AUDIT_SIGNING_KEY", "AUDIT_REQUIRE_PQC", "AUDIT_HMAC_ALG",
  "AUDIT_SIGNING_KEY_ID", "AUDIT_SIGNING_KEY_RING", "AUDIT_PQC_SECRET_KEY", "AUDIT_PQC_PUBLIC_KEY",
  "AUDIT_VERIFY_KEY_REGISTRY", "AUDIT_VERIFY_KEY_REGISTRY_SHA256",
  "EPHEMERAL_DATABASE_TESTS", "GOVERNANCE_TEST_SIGNING_KEY", "AUDIT_KEY_AUTHORITY"];
let inheritedEnvironment: Map<string, string | undefined>;
const fixtureKey = randomBytes(48).toString("hex");
beforeAll(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "gp-evidence-fixture-"));
  fs.writeFileSync(path.join(directory, "governor.mjs"), "inert fixture; never evaluated\n");
  const identities = { source: sha("synthetic source"), settings: sha("synthetic settings") };
  const manifest = canonicalBinding({
    schema: CODEC_BINDING_SCHEMA, generator: "gp-governor-build-v2", nodeMajor: 22,
    codecSourceSha256: identities.source, buildSettingsDigest: identities.settings,
    bundleSha256: sha(fs.readFileSync(path.join(directory, "governor.mjs"))),
    files: [{ path: "governor.mjs", sha256: sha(fs.readFileSync(path.join(directory, "governor.mjs"))) }],
  }) + "\n";
  fs.writeFileSync(path.join(directory, "codec-binding.json"), manifest);
  binding = loadCodecArtifactBinding(pathToFileURL(path.join(directory, "governor.mjs")), sha(manifest), identities);
});
beforeEach(() => {
  inheritedEnvironment = new Map(environmentNames.map(key => [key, process.env[key]]));
  for (const key of environmentNames) vi.stubEnv(key, key === "AUDIT_SIGNING_KEY" ? fixtureKey : undefined);
});
afterEach(() => {
  vi.unstubAllEnvs();
  // Boolean assertion only: never print inherited signing-key material.
  expect(environmentNames.every(key => process.env[key] === inheritedEnvironment.get(key))).toBe(true);
});
afterAll(() => {
  fs.rmSync(directory, { recursive: true, force: true });
});
/** Scripted returned rows only. This is not PostgreSQL, row-lock, concurrency,
 * sequence durability, permission, migration or physical-custody evidence. */
function store() {
  const rows = new Map<any, any[]>([[guardianGovernorReceiptsTable, []], [auditLogsTable, []]]);
  const statements: string[] = [];
  let catalog = true, wrongCatalog = false, missingReadback = false;
  const dialect = new PgDialect();
  const tx: any = {
    execute: async (statement: any) => {
      const text = dialect.sqlToQuery(statement).sql; statements.push(text);
      return text.includes("FROM pg_index") ? { rows: catalog ? [{
        expression: wrongCatalog ? "metadata -> 'governance' ->> 'requestid'" : "metadata -> 'governance' ->> 'requestId'",
        predicate: "metadata -> 'chain' ->> 'stream' = 'agent-actions' AND metadata -> 'governance' ->> 'requestId' IS NOT NULL",
      }] : [] } : [];
    },
    select: () => ({ from: (table: any) => {
      let values = [...(rows.get(table) ?? [])];
      const query: any = { then: (resolve: any, reject: any) => Promise.resolve(values).then(resolve, reject) };
      query.where = (expression: any) => {
        if (table === auditLogsTable) {
          const compiled = dialect.sqlToQuery(expression);
          const id = compiled.params.find((p: any) => typeof p === "string" && p.startsWith("guardian-hosted:v1:"));
          values = values.filter(row => !id || row.metadata?.governance?.requestId === id);
          if (missingReadback && id) values = [];
        }
        return query;
      };
      query.limit = (n: number) => { values = values.slice(0, n); return query; };
      query.orderBy = () => { values.sort((a, b) => (b.sequence ?? b.id) - (a.sequence ?? a.id)); return query; };
      return query;
    } }),
    insert: (table: any) => ({ values: (value: any) => ({ returning: async () => {
      const row = { id: (rows.get(table)?.length ?? 0) + 1, ...value };
      rows.set(table, [...(rows.get(table) ?? []), row]); return [row];
    } }) }),
  };
  return {
    tx, rows, statements,
    catalogAbsent: () => { catalog = false; }, catalogWrong: () => { wrongCatalog = true; },
    hideReadback: () => { missingReadback = true; },
  };
}
describe("hosted strict evidence (real ephemeral software HMAC, scripted SQL)", () => {
  it("writes primary + independently checked keyed projection through only the caller transaction", async () => {
    const f = store(), result = await appendHostedGovernorReceipt(f.tx, input, binding);
    expect(result.hostedProjectionRowId).toBe(1);
    expect(f.rows.get(guardianGovernorReceiptsTable)).toHaveLength(1);
    expect(f.rows.get(auditLogsTable)).toHaveLength(1);
    expect((await verifyHostedGovernorReceipt(f.tx, binding, expected)).actor).toBe(input.actor);
    expect(f.statements.some(s => /\b(create|alter|drop|truncate)\b/i.test(s))).toBe(false);
  });
  it.each(["absent", "wrong expression"])("blocks an %s catalog prerequisite without DDL", async variant => {
    const f = store();
    if (variant === "absent") f.catalogAbsent(); else f.catalogWrong();
    await expect(appendHostedGovernorReceipt(f.tx, input, binding)).rejects.toThrow(/EVIDENCE_UNAVAILABLE/);
    expect(f.rows.get(guardianGovernorReceiptsTable)).toHaveLength(0);
    expect(f.rows.get(auditLogsTable)).toHaveLength(0);
    expect(f.statements.every(s => !/\b(create|alter|drop)\b/i.test(s))).toBe(true);
  });
  it.each(["missing key", "signing exception", "unsigned", "wrong MAC", "unknown algorithm", "contradictory algorithm", "unknown key", "missing PQC"])(
    "rejects %s instead of treating a row id as evidence", async variant => {
      const f = store();
      const crypto = { sign: signAuditRecord, verify: verifyAuditRecord };
      if (variant === "missing key") delete process.env.AUDIT_SIGNING_KEY;
      if (variant === "signing exception") crypto.sign = async () => { throw Error("fixture signing unavailable"); };
      if (variant === "unsigned") crypto.sign = async () => ({ alg: "none", keyId: "", keyed: false, mac: null });
      if (variant === "missing PQC") process.env.AUDIT_REQUIRE_PQC = "1";
      if (["wrong MAC", "unknown algorithm", "contradictory algorithm", "unknown key", "missing PQC"].includes(variant)) {
        crypto.sign = async (record, key, options) => {
          // Deliberately skip PQC signing in this negative synthetic boundary;
          // do not load PQC keys or claim a hybrid cryptographic result.
          const pqc = process.env.AUDIT_REQUIRE_PQC; delete process.env.AUDIT_REQUIRE_PQC;
          let envelope;
          try { envelope = await signAuditRecord(record, key, options); }
          finally { if (pqc) process.env.AUDIT_REQUIRE_PQC = pqc; }
          if (variant === "wrong MAC") envelope.mac = envelope.mac!.slice(0, -1) + (envelope.mac!.endsWith("0") ? "1" : "0");
          if (variant === "unknown algorithm") envelope.alg = "unknown" as any;
          if (variant === "contradictory algorithm") envelope.alg = "HMAC-SHA256";
          if (variant === "unknown key") envelope.keyId = "unavailable-fixture-key";
          return envelope;
        };
      }
      await expect(appendHostedGovernorReceipt(f.tx, input, binding, crypto)).rejects.toThrow();
      expect(f.rows.get(auditLogsTable)).toHaveLength(0);
    });
  it("requires readback authentication rather than returning a successful insertion id", async () => {
    const f = store(); f.hideReadback();
    await expect(appendHostedGovernorReceipt(f.tx, input, binding)).rejects.toThrow(/EVIDENCE_UNAVAILABLE/);
  });
  it.each(["revoked", "outside-window"])("rejects a mathematically valid but %s optional PQC projection", async variant => {
    const pair = sigGenerateKeyPair(), publicKey = toHex(pair.publicKey), fingerprint = sha(Buffer.from(pair.publicKey));
    vi.stubEnv("AUDIT_PQC_SECRET_KEY", toHex(pair.secretKey));
    vi.stubEnv("AUDIT_PQC_PUBLIC_KEY", publicKey);
    const f = store();
    await appendHostedGovernorReceipt(f.tx, input, binding);
    const row = f.rows.get(auditLogsTable)![0], integrity = row.metadata.integrity;
    const issued = Date.parse(integrity.signedAt);
    const validFrom = new Date(issued - 180_000).toISOString(), validUntil = new Date(issued + 180_000).toISOString();
    const raw = JSON.stringify({ schema: "gp.audit-verify-key-registry.v1", keys: [
      { keyId: integrity.keyId, authority: "local", algorithms: [integrity.alg], status: "active", validFrom, validUntil },
      { keyId: integrity.pqc.keyId, authority: "pqc", algorithms: ["ML-DSA-65"], status: variant === "revoked" ? "revoked" : "retired",
        validFrom, validUntil: variant === "outside-window" ? new Date(issued - 120_000).toISOString() : validUntil, publicKey, fingerprint },
    ] });
    vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY", raw);
    vi.stubEnv("AUDIT_VERIFY_KEY_REGISTRY_SHA256", sha(raw));
    const verification = await verifyAuditRecord(row, integrity);
    expect(verification.valid).toBe(true);
    expect(verification.pqc?.valid).toBe(true);
    expect(verification.trust?.pqc?.trusted).toBe(false);
    await expect(verifyHostedGovernorReceipt(f.tx, binding, expected)).rejects.toThrow(/EVIDENCE_UNAVAILABLE/);
  });
  it.each(["EPHEMERAL_DATABASE_TESTS", "GOVERNANCE_TEST_SIGNING_KEY", "AUDIT_KEY_AUTHORITY"])(
    "does not adopt the %s test/provider selector", async key => {
      const f = store(); process.env[key] = key === "AUDIT_KEY_AUTHORITY" ? "aws-kms" : "1";
      await expect(appendHostedGovernorReceipt(f.tx, input, binding)).rejects.toThrow(/EVIDENCE_UNAVAILABLE/);
      expect(f.statements).toHaveLength(0);
    });
  it.each(["projectId", "proposalId", "agentId", "toolId", "action", "payloadHash", "policyDigest",
    "policyVersion", "eventType", "leaseId", "approvalRequired", "receiptId"])(
    "rejects cross-record mismatch %s even if the scripted store returns a row", async field => {
      const f = store(); await appendHostedGovernorReceipt(f.tx, input, binding);
      const mismatch: any = { ...expected, receiptId: 1 };
      mismatch[field] = typeof mismatch[field] === "number" ? 99 :
        typeof mismatch[field] === "boolean" ? false : "mismatch";
      await expect(verifyHostedGovernorReceipt(f.tx, binding, mismatch)).rejects.toThrow();
    });
  it.each(["primary bytes", "projection bytes", "unsigned projection", "duplicate projection", "missing projection"])(
    "rejects %s without adopting or repairing it", async variant => {
      const f = store(); await appendHostedGovernorReceipt(f.tx, input, binding);
      const audits = f.rows.get(auditLogsTable)!, primary = f.rows.get(guardianGovernorReceiptsTable)![0];
      if (variant === "primary bytes") primary.actor = "changed@example.test";
      if (variant === "projection bytes") audits[0].metadata.governance.context.hostedGovernor.policyVersion = 99;
      if (variant === "unsigned projection") audits[0].metadata.integrity.keyed = false;
      if (variant === "duplicate projection") audits.push(structuredClone(audits[0]));
      if (variant === "missing projection") f.rows.set(auditLogsTable, []);
      await expect(verifyHostedGovernorReceipt(f.tx, binding, expected)).rejects.toThrow();
    });
  it("does not backfill a legacy primary head with missing artifact evidence", async () => {
    const f = store(); await appendHostedGovernorReceipt(f.tx, input, binding);
    delete f.rows.get(guardianGovernorReceiptsTable)![0].detail.hostedArtifact;
    const count = f.rows.get(auditLogsTable)!.length;
    await expect(appendHostedGovernorReceipt(f.tx, input, binding)).rejects.toThrow();
    expect(f.rows.get(auditLogsTable)).toHaveLength(count);
  });
});
