/** Real development DB/private storage, unique disposable owner, no customer inputs. */
import { randomUUID } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import { pool } from "@workspace/db";
import { ObjectStorageService } from "../lib/objectStorage.js";
import { auditClockState, retainAuditClock, ensureAuditClockTable } from "./auditClockEvidence.js";
import { createAuditArchive, readOwnedAuditArchive } from "./auditEvidenceArchives.js";
import { auditOwnerScope } from "./auditEvidenceSources.js";
import { listOwnerAuditActivity, listOwnerAuditChains, listOwnerAuditReceipts, verifyOwnerAuditChain } from "./auditEvidenceLive.js";
const enabled = process.env.GP_RUN_AUDIT_LIVE_TEST === "1" && process.env.REPLIT_DEPLOYMENT !== "1";
let owner: string;
describe.runIf(enabled)("real retained clock/log/chain evidence qualification", () => {
  beforeEach(async () => {
    owner = `audit-live-qa-${randomUUID()}@example.invalid`;
    await ensureAuditClockTable();
  });
  afterEach(async () => {
    const archived = await pool.query("SELECT object_path FROM gp_audit_evidence_archives WHERE owner_email=$1", [owner]);
    for (const row of archived.rows) await (await new ObjectStorageService().getObjectEntityFile(row.object_path)).delete({ ignoreNotFound: true });
    await pool.query("DELETE FROM gp_audit_evidence_archives WHERE owner_email=$1", [owner]);
    await pool.query("DELETE FROM gp_audit_clock_observations WHERE owner_email=$1", [owner]);
    await pool.query("DELETE FROM qs_audit_logs WHERE user_email=$1", [owner]);
  });
  afterAll(async () => { if (enabled) await pool.end(); });
  it("retains a real daemon observation, reopens it, links the audit stream and includes it in the exact private archive", async () => {
    const clock = await retainAuditClock(owner);
    expect(clock.observation.scope).toBe("api-host"); expect(clock.observation.signatureVerified).toBe(false);
    expect((await auditClockState(owner)).latestRetained?.digest).toBe(clock.digest);
    expect((await auditClockState("other@example.invalid")).latestRetained).toBeNull();
    const saved = await createAuditArchive(owner);
    const reopened = JSON.parse((await readOwnedAuditArchive(owner, saved.id)).bytes.toString("utf8"));
    expect(reopened.sources.find((s: { id: string }) => s.id === "clock-observations").records[0]).toMatchObject({
      id: clock.id, digest: clock.digest, observation: { scope: "api-host", signatureVerified: false },
    });
    const events = await listOwnerAuditActivity(owner);
    if (clock.auditEventRecorded) {
      expect(events.events.some(e => e.eventType === "clock_observation_retained")).toBe(true);
      expect((await listOwnerAuditChains(owner)).chains.some(s => s.stream === `audit-evidence:${auditOwnerScope(owner)}`)).toBe(true);
      const verified = await verifyOwnerAuditChain(owner, `audit-evidence:${auditOwnerScope(owner)}`);
      expect(["verified", "not-verifiable"]).toContain(verified.verdict);
      expect(verified.valid).toBe(verified.verdict === "verified");
    }
    expect(events.events.every(e => !("metadata" in e) && !("ipAddress" in e))).toBe(true);
    expect((await listOwnerAuditActivity("other@example.invalid")).events).toEqual([]);
    const aur = await pool.query("SELECT to_regclass('audit_trail_receipts') AS source");
    if (aur.rows[0].source) expect((await listOwnerAuditReceipts(owner)).receipts).toEqual([]);
    else await expect(listOwnerAuditReceipts(owner)).rejects.toMatchObject({ status: 503, message: expect.stringContaining("not installed") });
    await expect(verifyOwnerAuditChain("other@example.invalid", `audit-evidence:${auditOwnerScope(owner)}`)).rejects.toMatchObject({ status: 404 });
  }, 90_000);
});
