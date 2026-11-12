import { db, auditLogsTable } from "@workspace/db";
import { inArray, sql } from "drizzle-orm";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { readAllAurReceipts, AUR_SNAPSHOT_MAX_BYTES } from "./auditTrailReceipt.js";
import { configurationFromEnvironment, snapshotDescriptor, verifyAurBundle } from "@workspace/governance-documents/aur-integrity";

/** Administrator-wide snapshot; never actor-filter a global chain and call it complete. */
export async function captureAurVerificationBundle() {
  await ensureAuditEvidenceSchema();
  return db.transaction(async tx => {
    await tx.execute(sql`SET TRANSACTION ISOLATION LEVEL REPEATABLE READ, READ ONLY`);
    await tx.execute(sql`SET LOCAL statement_timeout = '15000ms'`);
    return captureAurVerificationBundleInTransaction(tx);
  });
}
/** Caller must establish its consistent transaction before any reads. Also used by isolated DB qualification. */
export async function captureAurVerificationBundleInTransaction(tx: Parameters<Parameters<typeof db.transaction>[0]>[0]) {
    const deadline = Date.now() + 30000;
    const receipts = await readAllAurReceipts(tx);
    const events: unknown[] = [];
    const ids = [...new Set(receipts.filter(row => /^api-audit:[1-9][0-9]*$/.test(row.resourceId))
      .map(row => Number(row.resourceId.slice(10))))];
    let bytes = Buffer.byteLength(JSON.stringify(receipts));
    for (let offset = 0; offset < ids.length; offset += 500) {
      if (Date.now() > deadline) throw new Error("AUR_SNAPSHOT_TIMEOUT");
      const page = await tx.select({
        id: auditLogsTable.id, userEmail: auditLogsTable.userEmail, method: auditLogsTable.method,
        path: auditLogsTable.path, statusCode: auditLogsTable.statusCode, latencyMs: auditLogsTable.latencyMs,
        metadata: auditLogsTable.metadata,
      }).from(auditLogsTable).where(inArray(auditLogsTable.id, ids.slice(offset, offset + 500)));
      bytes += Buffer.byteLength(JSON.stringify(page));
      if (bytes > AUR_SNAPSHOT_MAX_BYTES) throw new Error("AUR_SNAPSHOT_LIMIT");
      events.push(...page);
    }
    return { schema: "gp.aur.verification-bundle.v1", capturedAt: new Date().toISOString(),
      scope: "installation-wide-admin; includes account identities and source preimages",
      snapshotDigest: snapshotDescriptor(receipts).snapshotDigest,
      capture: { complete: true, totalCount: receipts.length }, receipts, events };
}
export async function verifyStoredAur(expectedSnapshotDigest?: string) {
  const bundle = await captureAurVerificationBundle();
  return verifyAurBundle(bundle, configurationFromEnvironment(process.env), expectedSnapshotDigest);
}
