import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import type { CybersecurityResponseRecord, CybersecurityResponseTransition } from "@workspace/api-zod";
import { transitionResponse, currentPublicResponse, publicResponse, attachPublicResponses,
  RESPONSE_ASSURANCE } from "./cybersecurityResponses.js";
import type { PublicationSql } from "./publicationSql.js";

const owner = "owner@example.test", reviewer = "reviewer@example.test";
const at = (seconds: number) => new Date(Date.UTC(2026, 10, 9, 12, 0, seconds));
function fixture(): CybersecurityResponseRecord {
  return { id: randomUUID(), observationId: randomUUID(), ownerEmail: owner, reviewerEmail: reviewer,
    action: "access_revoked", state: "unverified", proposedAt: at(0).toISOString(), assurance: RESPONSE_ASSURANCE };
}
function approved() { return transitionResponse(fixture(), reviewer, { action: "approve_action", attestation: true }, at(1)); }
function recorded() { return transitionResponse(approved(), owner, {
  action: "record_evidence", actionAt: at(2).toISOString(), evidenceId: randomUUID(), evidenceSha256: "a".repeat(64),
  validUntil: at(50).toISOString(),
}, at(3)); }
function verified() { return transitionResponse(recorded(), reviewer, {
  action: "verify_mitigated", mitigationAt: at(4).toISOString(), attestation: true,
}, at(5)); }

describe("cybersecurity response lifecycle and metadata boundary", () => {
  it("starts explicitly unverified, with no inferred action or mitigation timestamp", () => {
    expect(publicResponse(fixture())).toMatchObject({ state: "unverified" });
    expect(publicResponse(fixture()).mitigationAt).toBeUndefined();
  });
  it("requires approved action, owner-recorded evidence and distinct authenticated human review", () => {
    const r = verified();
    expect(r).toMatchObject({ state: "verified_mitigated", actionAt: at(2).toISOString(),
      evidenceRecordedAt: at(3).toISOString(), reviewedAt: at(5).toISOString(), mitigationAt: at(4).toISOString() });
    expect(currentPublicResponse(publicResponse(r), at(6)).state).toBe("verified_mitigated");
    expect(() => transitionResponse(fixture(), owner, { action: "approve_action", attestation: true }, at(1))).toThrow("reviewer");
    expect(() => transitionResponse(fixture(), "stranger@example.test", { action: "revoke" })).toThrow("not found");
    expect(() => transitionResponse(recorded(), owner, { action: "verify_mitigated", attestation: true })).toThrow("reviewer");
    expect(() => transitionResponse(approved(), reviewer, { action: "record_evidence" })).toThrow("owner");
    expect(() => transitionResponse(fixture(), owner, { action: "record_evidence" })).toThrow("approval");
  });
  it("retains independently verified negative findings without implying mitigation", () => {
    const r = transitionResponse(recorded(), reviewer, { action: "verify_not_mitigated", attestation: true }, at(5));
    expect(r.state).toBe("verified_not_mitigated");
    expect(r.mitigationAt).toBeUndefined();
  });
  it("rejects missing attestation, missing evidence, stale evidence and invalid actual times", () => {
    expect(() => transitionResponse(fixture(), reviewer, { action: "approve_action" }, at(1))).toThrow("attestation");
    expect(() => transitionResponse(recorded(), reviewer, { action: "verify_mitigated" }, at(5))).toThrow("review");
    expect(() => transitionResponse(recorded(), reviewer, { action: "verify_not_mitigated", attestation: true }, at(51))).toThrow("Fresh");
    for (const time of [at(0).toISOString(), at(9).toISOString(), "2026-02-31T00:00:00.000Z", "garbage"]) {
      expect(() => transitionResponse(approved(), owner, { action: "record_evidence", actionAt: time,
        evidenceId: randomUUID(), evidenceSha256: "a".repeat(64), validUntil: at(50).toISOString() }, at(3))).toThrow();
    }
    for (const input of [
      { action: "record_evidence", actionAt: at(2).toISOString(), validUntil: at(50).toISOString() },
      { action: "verify_mitigated", mitigationAt: at(0).toISOString(), attestation: true },
      { action: "verify_mitigated", mitigationAt: at(9).toISOString(), attestation: true },
    ] as CybersecurityResponseTransition[]) {
      expect(() => transitionResponse(input.action === "record_evidence" ? approved() : recorded(),
        input.action === "record_evidence" ? owner : reviewer, input, at(5))).toThrow();
    }
  });
  it.each(["rejected", "revoked"] as const)("never promotes %s evidence or allows re-approval", state => {
    const r = transitionResponse(recorded(), reviewer, { action: state === "rejected" ? "reject" : "revoke", attestation: true }, at(5));
    expect(currentPublicResponse(publicResponse(r), at(6))).toMatchObject({ state });
    expect(publicResponse(r).mitigationAt).toBeUndefined();
    expect(() => transitionResponse(r, reviewer, { action: "approve_action", attestation: true })).toThrow("terminal");
  });
  it("withdraws verified mitigation on revocation or freshness expiry", () => {
    const r = verified();
    const revoked = transitionResponse(r, owner, { action: "revoke" }, at(6));
    expect(publicResponse(revoked)).toMatchObject({ state: "revoked" });
    expect(publicResponse(revoked).mitigationAt).toBeUndefined();
    const stale = currentPublicResponse(publicResponse(r), at(51));
    expect(stale.state).toBe("stale");
    expect(stale.mitigationAt).toBeUndefined();
  });
  it("fails closed on absent or inconsistent evidence fields even in a publication row", () => {
    const publicRow = publicResponse(verified());
    for (const key of ["evidenceId", "approvedAt", "actionAt", "evidenceRecordedAt", "reviewedAt", "validUntil", "mitigationAt"] as const) {
      const r = { ...publicRow }; delete r[key];
      expect(currentPublicResponse(r, at(6)).state).toBe("unverified");
    }
    expect(currentPublicResponse({ ...publicRow, reviewedAt: at(1).toISOString() }, at(6)).state).toBe("unverified");
  });
  it("publishes only allowlisted approved metadata, never actors, private evidence digests or extra content", () => {
    const r = { ...verified(), networkAddress: "192.168.1.20", ledger: "tenant secret" };
    const serialized = JSON.stringify(publicResponse(r));
    expect(serialized).not.toMatch(/owner@|reviewer@|192\.168|tenant secret|evidenceSha256/);
    expect(serialized).toContain(r.evidenceId);
    expect(serialized).toContain("not publicly verified");
  });
  it("links only approved cybersecurity projections; absent/revoked rows do not inherit embedded claims", async () => {
    const r = verified();
    const observation = { id: r.observationId, kind: "cybersecurity" as const, occurredAt: at(0).toISOString(),
      label: "Boundary", policy: "HTTP", decision: "HTTP 403", receipt: "Observation", assurance: "Not closure",
      response: publicResponse(r) };
    const pool = { query: async () => ({ rows: [], rowCount: 0 }) } as unknown as PublicationSql;
    expect((await attachPublicResponses(pool, "sandbox", [observation], at(6)))[0].response).toBeUndefined();
    const revoked = publicResponse(transitionResponse(r, owner, { action: "revoke" }, at(6)));
    pool.query = (async () => ({ rows: [{ observation_id: r.observationId, metadata: revoked }], rowCount: 1 })) as PublicationSql["query"];
    expect((await attachPublicResponses(pool, "sandbox", [observation], at(7)))[0].response?.state).toBe("revoked");
    expect((await attachPublicResponses(pool, "sandbox", [{ ...observation, kind: "governance" }], at(7)))[0].response).toBeUndefined();
  });
});
