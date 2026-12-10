import { db, apiOperationJournalTable as journal } from "@workspace/db";
import { and, asc, eq, isNull, isNotNull, sql } from "drizzle-orm";
import { ensureAuditEvidenceSchema } from "./auditEvidenceSchema.js";
import { recordApiOperationInTransaction, type ApiOperationObservation } from "./apiOperationEvidence.js";
import { observeAuditDelivery } from "./auditCollectionHealth.js";
import { logger } from "../lib/logger.js";
import { apiAuditJournalEnabled } from "./auditCaptureConfig.js";
import { auditFailureDiagnostics } from "./auditFailureDiagnostics.js";

let recoveryTimer: ReturnType<typeof setInterval> | undefined;
let recoveryRunning = false;
/** Re-deliver retained observations only. Never retry the action that produced them. */
export async function recoverPendingApiAuditRecords() {
  if (recoveryRunning || !apiAuditJournalEnabled()) return;
  recoveryRunning = true;
  try {
    await ensureAuditEvidenceSchema();
    const result = await replayApiOperations(25);
    if (result.delivered > 0) logger.info(result, "Recovered pending activity log records");
    if (result.failed > 0) logger.warn(result, "Activity log delivery will retry");
    return result;
  } catch (error) {
    logger.warn({ phase: "recovery", ...auditFailureDiagnostics(error) },
      "Activity log recovery will retry when storage is available");
  } finally {
    recoveryRunning = false;
  }
}
function startAuditRecordRecovery() {
  if (recoveryTimer || process.env.NODE_ENV === "test") return;
  const initial = setTimeout(() => { void recoverPendingApiAuditRecords(); }, 1_000);
  initial.unref();
  recoveryTimer = setInterval(() => { void recoverPendingApiAuditRecords(); }, 30_000);
  recoveryTimer.unref();
}

export type ApiOperationStart = Pick<ApiOperationObservation,
  "requestId" | "method" | "path" | "ipAddress" | "userAgent" | "startedAt">;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function bounded<T>(run: (tx: Transaction) => Promise<T>): Promise<T> {
  return db.transaction(async tx => {
    await tx.execute(sql`SET LOCAL statement_timeout = '2000ms'`);
    await tx.execute(sql`SET LOCAL lock_timeout = '1000ms'`);
    return run(tx);
  });
}
export async function beginApiOperation(input: ApiOperationStart) {
  startAuditRecordRecovery();
  await ensureAuditEvidenceSchema();
  await bounded(async tx => {
    const { requestId, method, ipAddress, userAgent, startedAt } = input;
    await tx.insert(journal).values({ requestId, method, ipAddress, userAgent, startedAt,
      path: input.path.split("?")[0]!.split("#")[0]! }).onConflictDoNothing();
  });
}
export async function retainApiOperation(input: ApiOperationObservation) {
  await ensureAuditEvidenceSchema();
  const { userEmail, terminalAt, completion, statusCode, latencyMs, actor } = input;
  await bounded(async tx => {
    await tx.insert(journal).values({ ...input, path: input.path.split("?")[0]!.split("#")[0]! }).onConflictDoUpdate({
      target: journal.requestId, set: { userEmail, terminalAt, completion, statusCode, latencyMs, actor },
      setWhere: isNull(journal.terminalAt),
    });
  });
}
export async function deliverApiOperation(requestId: string): Promise<boolean> {
  const result = await observeAuditDelivery(requestId, async () => {
    await ensureAuditEvidenceSchema();
    return bounded(async tx => {
      const [row] = await tx.select().from(journal).where(and(eq(journal.requestId, requestId),
        isNull(journal.deliveredAt), isNotNull(journal.terminalAt))).for("update", { skipLocked: true });
      if (!row) return null;
      if (!row.terminalAt || row.latencyMs === null ||
        (row.completion !== "completed" && row.completion !== "interrupted")) throw new Error("API_JOURNAL_INVALID_TERMINAL");
      const observation = await recordApiOperationInTransaction(tx, {
        ...row, terminalAt: row.terminalAt, latencyMs: row.latencyMs, completion: row.completion,
      });
      await tx.update(journal).set({ deliveredAt: new Date(), auditEventId: observation.id }).where(eq(journal.requestId, requestId));
      return observation;
    });
  });
  return result !== null;
}
export async function readApiOperationJournalHealth() {
  const rows = await db.transaction(async tx => {
    await tx.execute(sql`SET LOCAL statement_timeout = '2000ms'`);
    await tx.execute(sql`SET LOCAL lock_timeout = '1000ms'`);
    return tx.select({ startedAt: journal.startedAt, terminalAt: journal.terminalAt }).from(journal)
      .where(isNull(journal.deliveredAt)).orderBy(asc(journal.startedAt), asc(journal.requestId)).limit(101);
  }, { accessMode: "read only", isolationLevel: "repeatable read" });
  const sample = rows.slice(0, 100);
  return { state: "observed" as const, observedAt: new Date().toISOString(),
    terminalPending: sample.filter(row => row.terminalAt !== null).length,
    unfinished: sample.filter(row => row.terminalAt === null).length, limited: rows.length > 100,
    oldestStartedAt: sample[0]?.startedAt.toISOString() ?? null };
}
export async function replayApiOperations(limit = 25) {
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) throw new Error("API_JOURNAL_INVALID_LIMIT");
  const pending = await bounded(tx => tx.select({ requestId: journal.requestId }).from(journal)
    .where(and(isNull(journal.deliveredAt), isNotNull(journal.terminalAt)))
    .orderBy(asc(journal.startedAt), asc(journal.requestId)).limit(limit));
  let delivered = 0, skipped = 0, failed = 0;
  for (const row of pending) {
    try {
      if (await deliverApiOperation(row.requestId)) delivered++;
      else skipped++;
    } catch { failed++; }
  }
  const unfinished = await bounded(tx => tx.select({ count: sql<string>`count(*)::text` }).from(journal)
    .where(isNull(journal.terminalAt)));
  return { selected: pending.length, delivered, skipped, failed, unfinished: Number(unfinished[0]!.count),
    limitation: "Unfinished admissions have unknown outcomes and are not replayed as completed or interrupted." };
}
