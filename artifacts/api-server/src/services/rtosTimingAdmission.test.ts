import { describe, expect, it } from "vitest";
import { sign } from "node:crypto";
import { timingFixture } from "./__fixtures__/rtosTiming.js";
import {
  timingPreimage, timingApprovalDigest, publicKeyId, validateTimingApproval,
  verifyTimingSubmission, publicTimingEvent, type SignedTimingApproval,
} from "./rtosTimingAdmission.js";

describe("RTOS signed timing admission, never hardware qualification", () => {
  it("accepts the Mac producer's exact signed JSON contract without timestamp coercion", async () => {
    const modulePath = new URL("../../../../scripts/offline/gp-rtos-timing-contract.mjs", import.meta.url).href;
    const producer = await import(modulePath);
    const f = timingFixture();
    const submission = producer.signMeasurement(f.approval, f.node.privateKey, {
      runId: f.measurement.runId, observedAt: f.measurement.observedAt,
      durationMs: 2.75, outcome: "completed",
    });
    expect(producer.approvalDigest(f.approval)).toBe(timingApprovalDigest(f.approval));
    expect(verifyTimingSubmission(JSON.parse(JSON.stringify(submission)), f.approval).measurement)
      .toEqual(submission.measurement);
    for (const outcome of ["failed", "timeout"]) {
      const report = producer.signMeasurement(f.approval, f.node.privateKey, {
        runId: f.measurement.runId, observedAt: f.measurement.observedAt, durationMs: 200, outcome,
      });
      expect(verifyTimingSubmission(report, f.approval).measurement.outcome).toBe(outcome);
    }
  });
  it("accepts actual JSON ISO timestamps without mutating the signed preimage", () => {
    const f = timingFixture();
    expect(validateTimingApproval(f.approval, f.authorityPem, publicKeyId(f.authorityPem))).toEqual(f.approval);
    expect(verifyTimingSubmission(JSON.parse(JSON.stringify(f.submit())), f.approval).measurement).toEqual(f.measurement);
  });
  it("requires a separately pinned authority and rejects node self-approval", () => {
    const f = timingFixture();
    expect(() => validateTimingApproval(f.approval, f.authorityPem, "0".repeat(64))).toThrow();
    expect(() => publicKeyId(f.authority.privateKey.export({ type: "pkcs8", format: "pem" }).toString())).toThrow();
    const self = f.approve({ ...f.body, nodePublicKey: f.authorityPem });
    expect(() => validateTimingApproval(self, f.authorityPem, publicKeyId(f.authorityPem))).toThrow();
  });
  it("rejects signature tampering and cross-domain signing", () => {
    const f = timingFixture(), submission = f.submit();
    expect(() => verifyTimingSubmission({ ...submission, measurement: { ...f.measurement, durationMs: 1 } }, f.approval)).toThrow();
    expect(() => verifyTimingSubmission({ ...submission, signature: sign(null,
      timingPreimage("approval", f.measurement), f.node.privateKey).toString("base64") }, f.approval)).toThrow();
  });
  it("rejects correctly signed ownership, release, policy, scope and budget mismatches", () => {
    const f = timingFixture();
    for (const change of [
      { ownerId: "other_owner" }, { workspaceId: "other_workspace" }, { projectId: "other_project" },
      { binarySha256: "c".repeat(64) }, { policySha256: "c".repeat(64) },
      { approvalSha256: "c".repeat(64) }, { deadlineMs: 99 }, { scope: "target_native" as const },
      { environment: "sandbox" as const }, { sourceId: "other_source" },
    ]) {
      const m = { ...f.measurement, ...change };
      expect(() => verifyTimingSubmission(f.submit(m as typeof f.measurement), f.approval)).toThrow();
    }
  });
  it("rejects stale/future measurements, revoked/expired approvals and overposting", () => {
    const f = timingFixture();
    for (const at of [f.now - 301000, f.now + 60000]) {
      expect(() => verifyTimingSubmission(f.submit({ ...f.measurement, observedAt: new Date(at).toISOString() }), f.approval, f.now)).toThrow();
    }
    const revoked = f.approve({ ...f.body, enabled: false });
    expect(() => verifyTimingSubmission(f.submit({ ...f.measurement, approvalSha256: timingApprovalDigest(revoked) }), revoked)).toThrow();
    expect(() => validateTimingApproval(f.approve({ ...f.body, expiresAt: new Date(f.now - 1).toISOString() }),
      f.authorityPem, publicKeyId(f.authorityPem), f.now)).toThrow();
    expect(() => verifyTimingSubmission({ ...f.submit(), payload: "PRIVATE" }, f.approval)).toThrow();
  });
  it("never reports failed or timed-out executions as budget passes", () => {
    const f = timingFixture();
    expect(publicTimingEvent(f.submit()).decision).toContain("WITHIN_DECLARED_BUDGET");
    expect(publicTimingEvent(f.submit({ ...f.measurement, durationMs: 101 })).decision).toContain("DEADLINE_MISSED");
    expect(publicTimingEvent(f.submit({ ...f.measurement, outcome: "failed" })).decision).toContain("FAILED");
    expect(publicTimingEvent(f.submit({ ...f.measurement, outcome: "timeout" })).decision).toContain("TIMEOUT");
  });
  it("publishes no owner, source, workspace, key, raw signature or receipt digest", () => {
    const f = timingFixture(), event = publicTimingEvent(f.submit()), text = JSON.stringify(event);
    for (const value of [f.body.ownerId, f.body.sourceId, f.body.workspaceId, f.body.projectId,
      f.body.binarySha256, f.body.policySha256, f.approval.signature, f.body.nodePublicKey]) expect(text).not.toContain(value);
    expect(event.occurredAt).toBe(f.measurement.observedAt);
    expect(event.assurance).toContain("target-reported");
    expect(event.assurance).toContain("not hardware-clock attestation");
  });
});
