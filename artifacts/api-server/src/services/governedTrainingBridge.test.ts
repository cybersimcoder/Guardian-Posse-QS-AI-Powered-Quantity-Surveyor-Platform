import { describe, expect, it, vi } from "vitest";
// The bridge's real validation and append logic are exercised below with an
// in-memory query boundary; no database or HTTP route is involved.
vi.mock("@workspace/db", () => ({ pool: { query: vi.fn().mockResolvedValue({ rows: [] }) } }));
import { pool } from "@workspace/db";
import { approvalReceipt, candidateIdFor, datasetManifest, domainHash, emitGovernedTrainingEvent, evidenceHash, type UsageEvidence } from "./governedTrainingBridge.js";

const hash = (letter: string) => letter.repeat(64);
const evidence: UsageEvidence = {
  evidenceId: "evidence-1", submittedBy: "operator@example.test", toolId: "calculator/v1",
  runHash: hash("a"), inputHash: hash("b"), outputHash: hash("c"), contextHash: null,
  occurredAt: "2025-01-01T00:00:00.000Z", evidenceHash: "",
};
evidence.evidenceHash = evidenceHash(evidence);

describe("governed training bridge custody", () => {
  it("creates deterministic hash-only candidate and manifest records", () => {
    const candidateId = candidateIdFor(evidence.evidenceHash);
    const one = datasetManifest(candidateId, evidence);
    const two = datasetManifest(candidateId, evidence);
    expect(one.manifestSha256).toBe(two.manifestSha256);
    expect(one.manifest.status).toBe("approved-for-training");
    expect(JSON.stringify(one.manifest)).not.toContain("trained");
    expect(JSON.stringify(one.manifest)).not.toContain("prompt");
  });

  it("binds approval receipt to the exact manifest without claiming training", () => {
    const candidateId = candidateIdFor(evidence.evidenceHash);
    const manifest = datasetManifest(candidateId, evidence);
    const receipt = approvalReceipt({
      receiptId: "r1", candidateId, manifestId: "m1", manifestSha256: manifest.manifestSha256,
      approvedBy: "admin@example.test", approvedAt: "2025-01-01T00:00:00.000Z",
    });
    expect(receipt.receipt.status).toBe("approved-for-training");
    expect(receipt.receipt.statement).toMatch(/not training/i);
    expect(receipt.receiptSha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("uses domain-separated hashes, including internal idempotency identities", () => {
    expect(domainHash("governed-training/actor/v1", "same")).not.toBe(domainHash("governed-training/tenant/v1", "same"));
    expect(domainHash("governed-training/idempotency/v1", "retry-key")).toMatch(SHA256);
  });

  it("refuses non-digest idempotency keys before any ledger write", async () => {
    await expect(emitGovernedTrainingEvent({
      eventClass: "usage.completed", tenantId: "tenant", actorId: "actor", idempotencyKey: "a raw retry key",
      toolId: "test-tool", toolVersion: "v1", runHash: hash("a"), inputHash: hash("b"),
    })).rejects.toThrow("Invalid governed training event");
  });

  it("accepts a domain-separated digest idempotency key through the real bridge append path", async () => {
    // Test setup resets mocks between cases; restore the bootstrap query's
    // resolved shape before entering the bridge's real validation path.
    vi.mocked(pool.query).mockResolvedValue({ rows: [] });
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [] }) // idempotency lookup
      .mockResolvedValueOnce({ rows: [] }) // advisory lock
      .mockResolvedValueOnce({ rows: [] }) // chain tip
      .mockResolvedValueOnce({ rows: [] }); // append
    const idempotencyKey = domainHash("verified-legal-ai/governed-idempotency/v1", "verification/run_123");
    await expect(emitGovernedTrainingEvent({
      eventClass: "usage.completed", tenantId: "tenant", actorId: "actor", idempotencyKey,
      toolId: "verified-legal-ai", toolVersion: "1.0.0", runHash: hash("a"), inputHash: hash("b"),
      outcome: "success",
    }, { query })).resolves.toMatchObject({ eventHash: expect.stringMatching(SHA256) });
    expect(query.mock.calls.some(([sql]) => String(sql).includes("INSERT INTO governed_training_event_ledger"))).toBe(true);
  });
});

const SHA256 = /^[a-f0-9]{64}$/;