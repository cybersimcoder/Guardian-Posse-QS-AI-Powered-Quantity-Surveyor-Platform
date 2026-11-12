import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { calculateRadiologicalDemo, createRadiologicalEvidenceRun, readRadiologicalEvidenceRun, listRadiologicalEvidenceRuns } from "./radiologicalEvidence.js";
import { recordCompletedApiOperation } from "./apiOperationEvidence.js";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { CreateRadiologicalEvidenceRunResponse } from "@workspace/api-zod";
import { captureAuditSources } from "./auditEvidenceSources.js";
const input = { grossCounts: 2400, backgroundCounts: 400, sampleMinutes: 10, backgroundMinutes: 10, efficiency: .25, areaCm2: 100 };
describe("radiological demonstration arithmetic", () => {
  it("normalizes count durations, applies efficiency and converts dpm to Bq", () => {
    const o = calculateRadiologicalDemo(input);
    expect(o.netCpm).toBe(200); expect(o.activityDpm).toBe(800); expect(o.activityBq).toBeCloseTo(13.333333333);
    expect(o.normalizedDpm100cm2).toBe(800);
  });
  it("retains negative net estimates and does not conflate different counting periods", () => {
    expect(calculateRadiologicalDemo({ ...input, backgroundMinutes: 1 }).netCpm).toBe(-160);
    expect(calculateRadiologicalDemo({ ...input, areaCm2: 50 }).normalizedDpm100cm2).toBe(1600);
  });
});
// This qualification deliberately tampers with/deletes disposable receipts.
// Never do that in a shared globally signed AUR stream: even test-owner rows
// can be the predecessor of a real actor's receipt.
const enabled = process.env.GP_RUN_AUDIT_LIVE_TEST === "1" && process.env.REPLIT_DEPLOYMENT !== "1"
  && !process.env.COMPLIANCE_RECEIPT_KEY;
const actor = `rad-evidence-qa-${randomUUID()}@example.invalid`;
describe.runIf(enabled)("real PostgreSQL radiological evidence and operation collection", () => {
  afterAll(async () => {
    await pool.query("DELETE FROM gp_radiological_evidence_runs WHERE owner_email=$1", [actor]);
    await pool.query("DELETE FROM audit_trail_receipts WHERE actor=$1", [actor]);
    await pool.query("DELETE FROM qs_audit_logs WHERE user_email=$1", [actor]);
    await pool.end();
  });
  it("installs missing tables idempotently and persists five linked calculation steps plus actual log/receipt references", async () => {
    await ensureAuditEvidenceSchema(); await ensureAuditEvidenceSchema();
    const run = await createRadiologicalEvidenceRun(actor, input);
    expect(CreateRadiologicalEvidenceRunResponse.parse(run).id).toBe(run.id);
    expect(run.verification).toMatchObject({ valid: true, count: 5, signatureVerified: false });
    expect(run.output.activityDpm).toBe(800);
    expect(run.steps).toHaveLength(5);
    expect((await readRadiologicalEvidenceRun(actor, run.id)).digest).toBe(run.digest);
    expect((await listRadiologicalEvidenceRuns(actor)).runs[0].id).toBe(run.id);
    await expect(readRadiologicalEvidenceRun("other@example.invalid", run.id)).rejects.toMatchObject({ status: 404 });
    const logs = await pool.query("SELECT count(*)::integer AS n FROM qs_audit_logs WHERE user_email=$1 AND event_type LIKE 'radiological_demo_%'", [actor]);
    expect(logs.rows[0].n).toBe(5);
    // Alter only disposable qualification evidence, and demand a failed readback check.
    await pool.query("UPDATE audit_trail_receipts SET action_summary_hash=$1 WHERE id=$2 AND actor=$3", ["f".repeat(64), run.steps[0].receiptId, actor]);
    expect((await readRadiologicalEvidenceRun(actor, run.id)).verification.valid).toBe(false);
  }, 60_000);
  it("collects a completed API request and matching receipt without retaining query contents", async () => {
    await recordCompletedApiOperation({ userEmail: actor, ipAddress: null, userAgent: null, method: "GET",
      path: "/api/audit-evidence/activity?secret=must-not-be-retained", statusCode: 200, latencyMs: 12 });
    const logs = await pool.query("SELECT id,path,metadata FROM qs_audit_logs WHERE user_email=$1 AND event_type='api_request'", [actor]);
    expect(logs.rows).toHaveLength(1); expect(logs.rows[0].path).toBe("/api/audit-evidence/activity");
    expect(logs.rows[0].metadata).toMatchObject({ collection: "api-response-completed", bodyCollected: false });
    expect(JSON.stringify(logs.rows)).not.toContain("must-not-be-retained");
    const receipt = await pool.query("SELECT id FROM audit_trail_receipts WHERE actor=$1 AND resource_id=$2", [actor, `api-audit:${logs.rows[0].id}`]);
    expect(receipt.rows).toHaveLength(1);
    const sources = await captureAuditSources(actor);
    expect(sources.every(source => source.status === "available")).toBe(true);
    expect(sources.find(source => source.id === "runtime-logs")?.count).toBe(1);
    expect(sources.find(source => source.id === "aur-receipts")?.count).toBe(6);
    expect(sources.find(source => source.id === "radiological-demo")?.count).toBe(1);
  }, 60_000);
});
