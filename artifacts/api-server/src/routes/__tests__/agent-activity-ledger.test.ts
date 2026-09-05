import { describe, expect, it, vi } from "vitest";
import { generateKeyPairSync } from "node:crypto";

vi.mock("@workspace/db", () => ({
  pool: { query: vi.fn().mockResolvedValue({ rows: [] }) },
}));
vi.mock("../../middleware/security.js", () => ({
  requireAuth: (_req: unknown, _res: unknown, next: () => void) => next(),
}));

const ledger = await import("../agent-activity-ledger.js");
const base = {
  eventId: "00000000-0000-4000-8000-000000000001", runId: "00000000-0000-4000-8000-000000000002",
  actionId: "00000000-0000-4000-8000-000000000003", occurredAt: "2025-01-01T00:00:00.000Z",
  tenantId: "project:1", projectId: 1, sourceId: "source-a", vendor: "vendor", product: "product",
  actionType: "RUN_STARTED", observability: "GATEWAY_OBSERVED", streamSequence: 1,
};

describe("agent activity ledger protocol primitives", () => {
  it("canonicalizes object keys deterministically", () => {
    expect(ledger.canonicalJson({ z: [2, { b: 1, a: null }], a: true }))
      .toBe('{"a":true,"z":[2,{"a":null,"b":1}]}');
  });
  it("rejects raw prompt/output fields rather than retaining content", () => {
    expect(ledger.activityEventSchema.safeParse({ ...base, prompt: "do not store this" }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, output: "do not store this" }).success).toBe(false);
  });
  it("rejects prose smuggled through typed references and metadata", () => {
    expect(ledger.activityEventSchema.safeParse({ ...base, targetRef: "here is the customer document text" }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, purpose: "summarize customer document" }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, policyMetadata: { note: "raw prompt goes here" } }).success).toBe(false);
  });
  it("rejects high-capacity text and accepts only typed references/codes", () => {
    const blob = "QmFzZTY0VXJsUGF5bG9hZFRoYXRDYW5Db250YWluQVBvbXB0VGhhdFNob3VsZE5vdEJlU3RvcmVk";
    expect(ledger.activityEventSchema.safeParse({ ...base, documentRef: `document:${blob}` }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, targetRef: "target:-----BEGIN-PUBLIC-KEY" }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, errorCode: "the provider said no" }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, coverageLimitations: ["free form explanation"] }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, purpose: "CASE_REVIEW", status: "SUCCESS", errorCode: "UPSTREAM_TIMEOUT", targetRef: "target:case_42", toolRef: "tool:search-v2", apiRef: "api:catalog.v1", documentRef: "document:sha256:" + "a".repeat(64), policyMetadata: { policyId: "retention-policy", reasonCode: "ALLOW_BY_RULE" }, coverageLimitations: ["GATEWAY_ONLY"] }).success).toBe(true);
  });
  it("requires commitments, opaque metadata, and an allowed action enum", () => {
    expect(ledger.activityEventSchema.safeParse(base).success).toBe(true);
    expect(ledger.activityEventSchema.safeParse({ ...base, actionType: "SHELL_EXEC" }).success).toBe(false);
  });
  it("rejects PEM/base64 chunks in every identity and metadata string family", () => {
    const chunk = "QmFzZTY0VXJsUGF5bG9hZFRoYXRDYW5Db250YWlu";
    for (const field of ["sourceId", "initiatingUserId", "initiatingAgentId", "vendor", "product", "provider", "model", "modelVersion"] as const) {
      expect(ledger.activityEventSchema.safeParse({ ...base, [field]: chunk }).success).toBe(false);
    }
    expect(ledger.activityEventSchema.safeParse({ ...base, policyMetadata: { policyId: chunk } }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, policyMetadata: { reasonCode: "AAAAAAAAAAAAAAAAAAAAAAAA" } }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, approvalMetadata: { approverId: chunk } }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, vendor: "-----BEGIN PUBLIC KEY-----" }).success).toBe(false);
    const enrollment = { sourceId: "source-a", vendor: "vendor", product: "product", ingestionMode: "GATEWAY", keyId: "key-a", publicKeyPem: "-----BEGIN PUBLIC KEY-----\n12345678901234567890\n-----END PUBLIC KEY-----" };
    expect(ledger.sourceEnrollmentSchema.safeParse({ ...enrollment, sourceId: chunk }).success).toBe(false);
    expect(ledger.sourceEnrollmentSchema.safeParse({ ...enrollment, vendor: chunk }).success).toBe(false);
    expect(ledger.sourceEnrollmentSchema.safeParse({ ...enrollment, product: chunk }).success).toBe(false);
    expect(ledger.sourceEnrollmentSchema.safeParse({ ...enrollment, keyId: chunk }).success).toBe(false);
    expect(ledger.sourceEnrollmentSchema.safeParse(enrollment).success).toBe(true);
  });
  it("allows UUIDs, compact codes, and exact typed references", () => {
    expect(ledger.activityEventSchema.safeParse({
      ...base, correlationId: "00000000-0000-4000-8000-000000000004", initiatingUserId: "user:42",
      initiatingAgentId: "agent/alpha", provider: "provider-1", model: "model.v2", modelVersion: "v2.1",
      approvalId: "00000000-0000-4000-8000-000000000005",
      approvalMetadata: { approvalId: "00000000-0000-4000-8000-000000000006", approverId: "approver-1", method: "HUMAN", authorityRef: "target:case_42" },
      policyMetadata: { policyId: "policy-1", policyVersion: "v1", ruleId: "rule-2", reasonCode: "ALLOW" },
      targetRef: "target:case_42", toolRef: "tool:search-v2", apiRef: "api:catalog.v1",
    }).success).toBe(true);
  });
  it("rejects unknown or chunked metadata fields", () => {
    expect(ledger.activityEventSchema.safeParse({ ...base, policyMetadata: { unexpected: "ALLOW" } }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, approvalMetadata: { method: "HUMAN", note: "no" } }).success).toBe(false);
    expect(ledger.activityEventSchema.safeParse({ ...base, policyMetadata: { policyId: "a", policyVersion: "b", ruleId: "c", reasonCode: "D", extra: "E" } }).success).toBe(false);
  });
  it("uses the exclusive next UTC midnight for a date-only to boundary", () => {
    expect(ledger.projectFilterDateBoundary("2025-01-01", "to")).toEqual({ operator: "<", value: "2025-01-02T00:00:00.000Z" });
    expect(ledger.projectFilterDateBoundary("2025-01-01T23:59:59.000Z", "to")).toEqual({ operator: "<=", value: "2025-01-01T23:59:59.000Z" });
    const values: unknown[] = [];
    expect(ledger.projectFilters({ params: { projectId: "1" }, query: { to: "2025-01-01" } } as any, values))
      .toBe("tenant_id=$1 AND project_id=$2 AND occurred_at < $3");
    expect(values).toEqual(["project:1", 1, "2025-01-02T00:00:00.000Z"]);
  });
  it("maps revoke rows to the public camelCase DTO", () => {
    expect(ledger.revokeSourceKeyDto({ source_id: "source-a", key_id: "key-a", revoked_at: "2025-01-01T00:00:00.000Z" }))
      .toEqual({ sourceId: "source-a", keyId: "key-a", revokedAt: "2025-01-01T00:00:00.000Z" });
  });
  it("preserves required and not-instrumented coverage statuses without observations", () => {
    expect(ledger.coverageStatus("SCOPE_REQUIRED", false)).toBe("SCOPE_REQUIRED");
    expect(ledger.coverageStatus("NOT_INSTRUMENTED", false)).toBe("NOT_INSTRUMENTED");
    expect(ledger.coverageStatus("PARTIAL", false)).toBe("NOT_OBSERVED");
    expect(ledger.coverageStatus("INSTRUMENTED", false)).toBe("NOT_OBSERVED");
    expect(ledger.coverageStatus("PARTIAL", true)).toBe("PARTIAL");
  });
  it("canonicalizes only Ed25519 PUBLIC KEY armor before storage", () => {
    const { publicKey, privateKey } = generateKeyPairSync("ed25519");
    const supplied = publicKey.export({ type: "spki", format: "pem" }).toString().replace(/\n/g, "\r\n");
    const canonical = publicKey.export({ type: "spki", format: "pem" }).toString();
    const parsed = ledger.canonicalEd25519PublicKey(supplied);
    expect(parsed.canonicalPublicKeyPem).toBe(canonical);
    expect(parsed.fingerprint).toMatch(/^[a-f0-9]{64}$/);
    expect(() => ledger.canonicalEd25519PublicKey(privateKey.export({ type: "pkcs8", format: "pem" }).toString())).toThrow();
    expect(() => ledger.canonicalEd25519PublicKey(canonical.replaceAll("PUBLIC KEY", "CERTIFICATE"))).toThrow();
  });
  it("derives canonical project scope and rejects cross-tenant bindings", () => {
    expect(ledger.canonicalProjectScope(42)).toEqual({ tenantId: "project:42", projectId: 42 });
    expect(ledger.signedEventHasCanonicalTenant({ tenantId: "project:1", projectId: 1, event: { tenantId: "project:1", projectId: 1 } })).toBe(true);
    expect(ledger.signedEventHasCanonicalTenant({ tenantId: "other", projectId: 1, event: { tenantId: "other", projectId: 1 } })).toBe(false);
    expect(ledger.signedEventHasCanonicalTenant({ tenantId: "project:1", projectId: 1, event: { tenantId: "project:2", projectId: 1 } })).toBe(false);
    expect(ledger.sourceEnrollmentSchema.safeParse({ tenantId: "other", sourceId: "source-a", vendor: "vendor", product: "product", ingestionMode: "GATEWAY", keyId: "key-a", publicKeyPem: "x".repeat(40) }).success).toBe(false);
    const internal = {
      ...Object.fromEntries(Object.entries(base).filter(([key]) =>
        key !== "tenantId" && key !== "streamSequence")),
      sourceId: "internal",
      observability: "INTERNAL_OBSERVED",
    };
    expect(ledger.internalEventSchema.safeParse(internal).success).toBe(true);
    expect(ledger.internalEventSchema.safeParse(base).success).toBe(false);
  });
});