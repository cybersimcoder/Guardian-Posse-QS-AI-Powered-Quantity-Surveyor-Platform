/**
 * COMPLIANCE EVENT LOGGER
 * ─────────────────────────────────────────────────────────────────────────────
 * Writes a structured, citation-bearing record into `qs_audit_logs` for every
 * safety- or quality-significant action taken in the platform. Reuses the
 * existing audit table rather than creating a parallel schema — that keeps
 * one chronological log per project and one ETL surface for downstream tools.
 *
 * Two guarantees this module enforces:
 *   1. Every event is tagged with one or more regulation IDs that exist in
 *      `REGULATIONS` (verified at compile time via the `RegulationId` type
 *      and at runtime via `getRegulation`).
 *   2. The event row is written BEFORE the response is returned to the
 *      caller — if the audit insert fails, we still complete the user action
 *      but emit a CRITICAL log line so an operator can backfill. We never
 *      silently drop a compliance record.
 *
 * Event-type taxonomy (the leading "compliance:" prefix is what the audit
 * trail UI filters on):
 *   compliance:wo.create            – new work order
 *   compliance:wo.complete          – work order closed out
 *   compliance:wo.loto_acknowledged – LOTO-required WO created/approved
 *   compliance:pm.generate          – WO auto-generated from PM template
 *   compliance:part.issue           – part issued from inventory to a WO
 *   compliance:part.receive         – part received into inventory
 *   compliance:part.delete_forced   – part record destroyed despite stock/history
 *   compliance:part.adjust          – inventory hand-adjustment (off-cycle)
 */

import type { Request } from "express";
import {
  db,
  auditLogsTable,
  COMPLIANCE_BUNDLES,
  getRegulation,
  type ComplianceBundleKey,
  type RegulationId,
} from "@workspace/db";
import { getUserEmail } from "../middleware/security.js";
import { signAuditRecord } from "./audit-integrity.js";
import { auditPqcRequired } from "./auditPqcOverlay.js";

export type ComplianceEventType =
  | "compliance:wo.create"
  | "compliance:wo.complete"
  | "compliance:wo.loto_acknowledged"
  | "compliance:pm.generate"
  | "compliance:part.issue"
  | "compliance:part.receive"
  | "compliance:part.delete_forced"
  | "compliance:part.adjust"
  | "compliance:config.change";

export interface ComplianceEvent {
  /** What happened. */
  type: ComplianceEventType;
  /** Project this event belongs to — required so the trail is per-project. */
  projectId: number;
  /** Entity kind affected (work_order, pm_schedule, part, inventory, …). */
  entityKind: string;
  /** PK of the affected row — lets the UI link back to it. */
  entityId: number | string;
  /** Short human description for log readers. */
  summary: string;
  /**
   * Pre-defined regulation bundles that apply (preferred — keeps citations
   * consistent across call sites). Plus any additional one-off citations.
   */
  bundles?: ComplianceBundleKey[];
  extraRegulations?: RegulationId[];
  /** Free-form structured payload — e.g. {qty: 5, location: "MAIN"}. */
  detail?: Record<string, unknown>;
  /** The originating HTTP request, for IP/UA capture. Optional for system events. */
  req?: Request;
  /** Override user email (e.g. for system jobs). Falls back to req auth. */
  performedBy?: string | null;
}

/**
 * Resolve the union of regulation IDs across all bundles + extras, dedup'd
 * and validated against the registry. Unknown IDs are dropped with a warning
 * so a typo in extraRegulations cannot poison the log.
 */
function resolveRegulations(ev: ComplianceEvent): RegulationId[] {
  const ids = new Set<RegulationId>();
  for (const b of ev.bundles ?? []) {
    for (const id of COMPLIANCE_BUNDLES[b]) ids.add(id);
  }
  for (const id of ev.extraRegulations ?? []) ids.add(id);
  // Validate every id resolves; drop unknown with a CRITICAL warning.
  const valid: RegulationId[] = [];
  for (const id of ids) {
    if (getRegulation(id)) {
      valid.push(id);
    } else {
      console.error(`[compliance-log] CRITICAL: unknown regulation id "${id}" — dropping from event ${ev.type}`);
    }
  }
  return valid;
}

/**
 * Write the event. Returns the id of the audit row, or null on failure.
 * Failure does NOT throw — the caller should already have committed the
 * user-facing action; the most we can do is log loudly and let an operator
 * reconstruct from app logs if needed.
 */
export async function logComplianceEvent(ev: ComplianceEvent): Promise<number | null> {
  const regulationIds = resolveRegulations(ev);
  if (regulationIds.length === 0) {
    console.error(`[compliance-log] CRITICAL: event ${ev.type} for project=${ev.projectId} entity=${ev.entityKind}#${ev.entityId} cited NO regulations — refusing to write a meaningless record`);
    return null;
  }

  const userEmail =
    ev.performedBy !== undefined
      ? ev.performedBy
      : ev.req
        ? (getUserEmail(ev.req) ?? null)
        : null;

  const ip = ev.req
    ? ((ev.req.headers["x-forwarded-for"] as string) ?? "")
        .split(",")[0]
        .trim() || ev.req.socket?.remoteAddress || null
    : null;
  const ua = ev.req ? ((ev.req.headers["user-agent"] as string) ?? null) : null;

  const baseMetadata: Record<string, unknown> = {
    projectId: ev.projectId,
    entityKind: ev.entityKind,
    entityId: ev.entityId,
    summary: ev.summary,
    regulations: regulationIds,
    bundles: ev.bundles ?? [],
    detail: ev.detail ?? {},
    schemaVersion: 1,
  };

  try {
    // Authenticated origin (AU-3.3 / 3.3.8): bind the record to a server-held
    // key so after-the-fact alteration of a compliance record fails
    // verification. Dormant until AUDIT_SIGNING_KEY is provisioned out of band;
    // the envelope records the unsigned state explicitly rather than implying
    // authenticity. Kept inside the try so a serialization fault can never
    // escape and break the user's action over a log write.
    const integrity = await signAuditRecord({
      eventType: ev.type,
      userEmail,
      ipAddress: ip,
      method: ev.req?.method ?? null,
      path: ev.req?.path ?? null,
      statusCode: 200,
      metadata: baseMetadata,
    });

    const [row] = await db
      .insert(auditLogsTable)
      .values({
        eventType: ev.type,
        userEmail,
        ipAddress: ip,
        userAgent: ua,
        method: ev.req?.method ?? null,
        path: ev.req?.path ?? null,
        statusCode: 200,
        latencyMs: 0,
        metadata: { ...baseMetadata, integrity } as Record<string, unknown>,
      })
      .returning({ id: auditLogsTable.id });
    return row?.id ?? null;
  } catch (err: any) {
    // Loud failure — but never break the user's action over a log write.
    console.error(
      `[compliance-log] CRITICAL: failed to write event ${ev.type} for project=${ev.projectId} entity=${ev.entityKind}#${ev.entityId} — ${err?.message}`,
      { regulations: regulationIds, detail: ev.detail }
    );
    if (auditPqcRequired()) throw err;
    return null;
  }
}
