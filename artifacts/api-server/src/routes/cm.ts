import { Router } from "express";
import crypto from "crypto";
import { db } from "@workspace/db";
import {
  cmConfigItemsTable, cmRevisionsTable, cmBaselinesTable,
  cmRepositoriesTable, cmCommitsTable, cmBranchesTable, cmTagsTable,
  changeLogTable, projectsTable, auditLogsTable, baselinesTable,
} from "@workspace/db/schema";
import { eq, and, or, asc, desc, inArray, like, sql } from "drizzle-orm";
import { requireAuth } from "../middleware/security.js";
import { CmOperationError, runCmMutation } from "../lib/cm-governance.js";
import type { AuditTransaction } from "../lib/audit-chain.js";
import { GOVERNANCE_STREAM } from "../lib/governance-action.js";
import { beginCmAttempt, authorizeCmAttempt, replyCmAttempt } from "../lib/cm-attempt.js";
import { hasCmProjectAccess } from "../lib/cm-access.js";

const router = Router();

const sha256 = (s: string) => crypto.createHash("sha256").update(s).digest("hex");
const userOf = (req: any): string => (req.verifiedEmail as string) ?? "anonymous";

/**
 * CM mutations are a governed live-tool source.  Deliberately only canonical,
 * bounded identifiers and hashes cross this seam: customer configuration
 * material, commit messages, addresses, and request bodies never do.
 */
async function authorizeCmMutation(req: any, res: any, projectId: number): Promise<string | null> {
  if (!Number.isSafeInteger(projectId) || projectId < 1) {
    await replyCmAttempt(req, res, 400, { error: "invalid_project_id" });
    return null;
  }
  const [project] = await db.select({ ownerEmail: projectsTable.ownerEmail })
    .from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  if (!project) {
    await replyCmAttempt(req, res, 404, { error: "project_not_found" });
    return null;
  }
  const actor = (req.verifiedEmail as string).trim().toLowerCase();
  if (!(await hasCmProjectAccess(req, project.ownerEmail, db))) {
    await replyCmAttempt(req, res, 403, { error: "project_access_denied" });
    return null;
  }
  authorizeCmAttempt(res, projectId);
  return actor;
}

export const cmGovernanceTestSeam = {
  authorizeCmMutation,
};

// CM records include configuration payloads, revision messages, repository
// trees, baseline notes, and audit detail.  Gate the whole project-scoped CM
// surface, rather than relying on individual read handlers to remember a
// scope check.  The actor and tenant are derived exclusively from requireAuth
// and the authoritative project row, never client headers/body fields.
router.use("/projects/:projectId/cm", requireAuth, async (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  try {
    if (!(await beginCmAttempt(req, res))) return;
    const actor = await authorizeCmMutation(req, res, Number(req.params.projectId));
    if (!actor) return;
    res.locals.cmProjectScope = { projectId: Number(req.params.projectId), actor };
    next();
  } catch {
    await replyCmAttempt(req, res, 500, { error: "project_scope_unavailable" });
  }
});

// ── Project-scope guards (defends against cross-project IDOR) ────────────────
async function ownsCi(projectId: number, ciId: number): Promise<boolean> {
  const [c] = await db.select({ id: cmConfigItemsTable.id }).from(cmConfigItemsTable)
    .where(and(eq(cmConfigItemsTable.id, ciId), eq(cmConfigItemsTable.projectId, projectId))).limit(1);
  return !!c;
}
async function ownsRepo(projectId: number, id: number): Promise<boolean> {
  const [c] = await db.select({ id: cmRepositoriesTable.id }).from(cmRepositoriesTable)
    .where(and(eq(cmRepositoriesTable.id, id), eq(cmRepositoriesTable.projectId, projectId))).limit(1);
  return !!c;
}
const denyScope = (res: any) => res.status(404).json({ error: "not_found_in_project" });

// ── Sweep 30 — Circular-logic wiring ─────────────────────────────────────────
// Three loops formerly open:
//   (a) Change-authority loop: changeRequestId accepted on revs/baselines/
//       commits but never validated; records export listed CRs without their
//       CM impact. Now: validateChangeRequest enforces same-project + approved;
//       a new /cm/change-requests/:crId/impact endpoint reverses the lookup.
//   (b) Status-accounting loop: cm.ts wrote no qs_audit_logs entries. Now:
//       every CM mutation emits a `cm.<event>` audit event with metadata.
//   (c) EVM ↔ CMII loop: qs_baselines (cost/schedule, BAC) and qs_cm_baselines
//       (configuration) were disconnected. Now: product/operational CMII
//       baselines auto-snapshot the latest active EVM baseline as
//       `evmBridge` metadata, closing the cost-schedule ↔ configuration loop
//       referenced by changeLogTable.rebaselineApprovalId.

async function validateChangeRequest(
  projectId: number,
  crId: number | null | undefined,
  database: Pick<AuditTransaction, "select"> = db,
): Promise<{ ok: true; row: any } | { ok: false; error: string }> {
  if (crId === null || crId === undefined) return { ok: true, row: null };
  const id = Number(crId);
  if (!Number.isFinite(id) || id <= 0) {
    return { ok: false, error: "invalid_change_request_id" };
  }
  const [cr] = await database.select().from(changeLogTable)
    .where(and(eq(changeLogTable.id, id), eq(changeLogTable.projectId, projectId))).limit(1).for("share");
  if (!cr) return { ok: false, error: "change_request_not_found_in_project" };
  if (cr.status !== "approved") return { ok: false, error: "change_request_not_approved" };
  return { ok: true, row: cr };
}

async function audit(
  req: any,
  eventType: string,
  metadata: Record<string, unknown>,
  statusCode = 200,
): Promise<void> {
  const ip = ((req.headers?.["x-forwarded-for"] as string) ?? "")
    .split(",")[0].trim() || req.socket?.remoteAddress || null;
  await db.insert(auditLogsTable).values({
    eventType: `cm.${eventType}`,
    userEmail: userOf(req),
    ipAddress: ip,
    userAgent: (req.headers?.["user-agent"] as string) ?? null,
    method: req.method ?? "POST",
    path: req.originalUrl ?? null,
    statusCode,
    latencyMs: 0,
    metadata,
  }).catch(() => { /* never let audit failure abort a CM mutation */ });
}

// Sweep 30 follow-up: map Postgres constraint violations to clean 4xx
// responses. Drizzle wraps the pg error in `err.cause`, so check both layers.
//   23505 = unique_violation         → 409 Conflict
//   23514 = check_violation          → 400 Bad Request (out-of-vocab enum)
//   23503 = foreign_key_violation    → 400 Bad Request (dangling FK)
function pgConstraintError(err: any): { status: number; body: any } | null {
  if (err instanceof CmOperationError) return { status: err.status, body: err.body };
  const code = err?.code ?? err?.cause?.code;
  const constraint = err?.constraint ?? err?.cause?.constraint ?? "";
  const rawDetail = err?.detail ?? err?.cause?.detail ?? "";
  const text = `${err?.message ?? ""}|${err?.cause?.message ?? ""}|${rawDetail}|${constraint}`;
  // Sweep 30.1 architect MEDIUM: redact "Failing row contains (..." which
  // leaks raw column values and internal IDs back to the client.
  const detail = /^Failing row contains/i.test(rawDetail) ? "" : rawDetail;
  if (code === "23505" || /duplicate key/.test(text)) {
    if (/qs_cm_config_items_project_ci_number_uniq/.test(text)) {
      return { status: 409, body: { error: "ci_number_already_exists_in_project" } };
    }
    if (/qs_cm_baselines_project_type_approved_uniq/.test(text)) {
      return { status: 409, body: { error: "another_approved_baseline_of_this_type_exists" } };
    }
    return { status: 409, body: { error: "unique_constraint_violation", constraint } };
  }
  if (code === "23514" || /violates check constraint/.test(text)) {
    return { status: 400, body: { error: "invalid_enum_value", constraint } };
  }
  if (code === "23503" || code === "23001" || /violates foreign key/.test(text)) {
    return { status: 400, body: { error: "foreign_key_violation", constraint } };
  }
  return null;
}

async function latestActiveEvmBaseline(projectId: number, database: Pick<AuditTransaction, "select"> = db) {
  const [b] = await database.select().from(baselinesTable)
    .where(and(eq(baselinesTable.projectId, projectId), eq(baselinesTable.status, "active")))
    .orderBy(desc(baselinesTable.id)).limit(1);
  return b ?? null;
}

function nextRevLabel(prev: string | null | undefined, scheme: "alpha" | "numeric" | "semver" = "alpha"): string {
  if (!prev || prev === "-") return scheme === "alpha" ? "A" : scheme === "semver" ? "1.0.0" : "1";
  if (scheme === "numeric") return String((parseInt(prev, 10) || 0) + 1);
  if (scheme === "semver") {
    const m = prev.match(/^(\d+)\.(\d+)\.(\d+)$/);
    if (!m) return prev + ".1";
    return `${m[1]}.${m[2]}.${parseInt(m[3], 10) + 1}`;
  }
  // alpha A..Z then AA, AB...
  const last = prev[prev.length - 1];
  if (last < "Z") return prev.slice(0, -1) + String.fromCharCode(last.charCodeAt(0) + 1);
  return prev + "A";
}

// ── Configuration Items ──────────────────────────────────────────────────────
router.get("/projects/:projectId/cm/config-items", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(cmConfigItemsTable)
      .where(eq(cmConfigItemsTable.projectId, projectId))
      .orderBy(asc(cmConfigItemsTable.ciNumber));
    res.json(rows);
  } catch (err: any) {
    console.error("[CM CIs GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/config-items", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const { ciNumber, ciType, title, description, classification, authorityLevel, ownerEmail, tags } = req.body;
    if (!ciNumber || !ciType || !title) {
      return replyCmAttempt(req, res, 400, { error: "ciNumber, ciType, title required" });
    }
    const row = await runCmMutation(req, res, projectId, "cm.config-item.create", async tx => {
      const [created] = await tx.insert(cmConfigItemsTable).values({
        projectId, ciNumber, ciType, title,
        description: description ?? "",
        classification: classification ?? "non-safety",
        authorityLevel: authorityLevel ?? "project",
        ownerEmail: ownerEmail ?? userOf(req),
        tags: tags ?? [],
      }).returning();
      return { value: created, artifactId: created.id, status: "created" };
    });
    await audit(req, "ci.created", { projectId, ciId: row.id, ciNumber, ciType, classification: row.classification });
    await replyCmAttempt(req, res, 200, { ok: true, row });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM CI POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.patch("/projects/:projectId/cm/config-items/:id", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const id = Number(req.params.id);
    const allowed = ["title", "description", "classification", "authorityLevel", "status", "ownerEmail", "tags"] as const;
    const update: any = {};
    for (const k of allowed) if (req.body[k] !== undefined) update[k] = req.body[k];
    const row = await runCmMutation(req, res, projectId, "cm.config-item.update", async tx => {
      const [updated] = await tx.update(cmConfigItemsTable).set(update)
        .where(and(eq(cmConfigItemsTable.id, id), eq(cmConfigItemsTable.projectId, projectId))).returning();
      if (!updated) throw new CmOperationError(404, { error: "not_found_in_project" });
      return { value: updated, artifactId: updated.id, status: "updated", itemCount: Object.keys(update).length };
    });
    await audit(req, "ci.updated", { projectId, ciId: id, fields: Object.keys(update) });
    await replyCmAttempt(req, res, 200, { ok: true, row });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM CI PATCH]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.delete("/projects/:projectId/cm/config-items/:id", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const id = Number(req.params.id);
    await runCmMutation(req, res, projectId, "cm.config-item.delete", async tx => {
      const [current] = await tx.select({ id: cmConfigItemsTable.id }).from(cmConfigItemsTable)
        .where(and(eq(cmConfigItemsTable.id, id), eq(cmConfigItemsTable.projectId, projectId))).limit(1).for("update");
      if (!current) throw new CmOperationError(404, { error: "not_found_in_project" });
      const [history] = await tx.select({ id: cmRevisionsTable.id }).from(cmRevisionsTable)
        .where(eq(cmRevisionsTable.ciId, id)).limit(1);
      const [baseline] = await tx.select({ id: cmBaselinesTable.id }).from(cmBaselinesTable)
        .where(and(eq(cmBaselinesTable.projectId, projectId),
          sql`${cmBaselinesTable.snapshot} @> ${JSON.stringify([{ ciId: id }])}::jsonb`)).limit(1);
      if (history || baseline) throw new CmOperationError(409, { error: "cm_history_retained_delete_refused" });
      const [deleted] = await tx.delete(cmConfigItemsTable)
        .where(and(eq(cmConfigItemsTable.id, id), eq(cmConfigItemsTable.projectId, projectId))).returning({ id: cmConfigItemsTable.id });
      if (!deleted) throw new CmOperationError(404, { error: "not_found_in_project" });
      return { value: { id }, artifactId: id, status: "deleted" };
    });
    await audit(req, "ci.deleted", { projectId, ciId: id });
    await replyCmAttempt(req, res, 200, { ok: true });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM CI DELETE]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

// ── Revisions (immutable, hash-chained) ─────────────────────────────────────
router.get("/projects/:projectId/cm/config-items/:id/revisions", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!(await ownsCi(projectId, id))) return denyScope(res);
    const rows = await db.select().from(cmRevisionsTable)
      .where(eq(cmRevisionsTable.ciId, id))
      .orderBy(desc(cmRevisionsTable.id));
    res.json(rows);
  } catch (err: any) {
    console.error("[CM REV GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/config-items/:id/revisions", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const ciId = Number(req.params.id);
    const { message, payload, changeRequestId, scheme, approve, authorName } = req.body;

    const [ci] = await db.select().from(cmConfigItemsTable)
      .where(and(eq(cmConfigItemsTable.id, ciId), eq(cmConfigItemsTable.projectId, projectId))).limit(1);

    // Sweep 30: enforce change-authority — every revision must reference an
    // approved CR scoped to this project, OR be unattributed. No dangling /
    // cross-project / pending CR references allowed.
    const crCheck = await validateChangeRequest(projectId, changeRequestId);
    if (!crCheck.ok) return replyCmAttempt(req, res, 400, { error: crCheck.error });

    // Use a transaction so prior-rev supersede + CI pointer move are atomic with
    // the new revision insert. Critically, draft revisions DO NOT supersede the
    // currently released revision — CMII Principle 6 requires the prior baseline
    // remain in force until the successor is approved.
    const result = await runCmMutation(req, res, projectId, "cm.revision.create", async tx => {
      const currentCr = await validateChangeRequest(projectId, changeRequestId, tx);
      if (!currentCr.ok) throw new CmOperationError(400, { error: currentCr.error });
      const [currentCi] = await tx.select().from(cmConfigItemsTable)
        .where(and(eq(cmConfigItemsTable.id, ciId), eq(cmConfigItemsTable.projectId, projectId))).limit(1).for("update");
      if (!currentCi) throw new CmOperationError(404, { error: "not_found_in_project" });
      const [latest] = await tx.select().from(cmRevisionsTable)
        .where(eq(cmRevisionsTable.ciId, ciId)).orderBy(desc(cmRevisionsTable.id)).limit(1);

      const revScheme: "alpha" | "numeric" | "semver" =
        scheme === "numeric" || scheme === "semver" ? scheme : "alpha";
      const nextLabel = nextRevLabel(latest?.revLabel ?? currentCi.currentRevLabel, revScheme);
      const author = userOf(req);
      const payloadJson = JSON.stringify(payload ?? {});
      const ts = Date.now();
      // Bind parent hash into this revision's hash so the chain is cryptographically linked.
      const parentHash = latest?.contentHash ?? "";
      const contentHash = sha256(`${ciId}|${nextLabel}|${parentHash}|${author}|${message ?? ""}|${payloadJson}|${ts}`);

      const [rev] = await tx.insert(cmRevisionsTable).values({
        ciId,
        revLabel: nextLabel,
        contentHash,
        parentRevId: latest?.id ?? null,
        message: message ?? "",
        authorEmail: author,
        authorName: authorName ?? author.split("@")[0],
        payload: payload ?? {},
        changeRequestId: changeRequestId ?? null,
        status: approve ? "released" : "draft",
        approvedBy: approve ? author : null,
        approvedAt: approve ? new Date() : null,
      }).returning();

      // Only supersede prior released revision when this new one is itself released.
      if (approve && currentCi.currentRevId) {
        await tx.update(cmRevisionsTable)
          .set({ status: "superseded" })
          .where(and(eq(cmRevisionsTable.id, currentCi.currentRevId), eq(cmRevisionsTable.ciId, ciId)));
      }

      // CI's "current" pointer only advances on release; drafts leave the released
      // pointer in place so users still see the authoritative revision.
      if (approve) {
        await tx.update(cmConfigItemsTable).set({
          currentRevId: rev.id,
          currentRevLabel: nextLabel,
          status: "released",
        }).where(eq(cmConfigItemsTable.id, ciId));
      } else {
        await tx.update(cmConfigItemsTable).set({ status: "in-review" })
          .where(eq(cmConfigItemsTable.id, ciId));
      }

      return { value: rev, artifactId: rev.id, status: approve ? "released" : "draft" };
    });

    await audit(req, approve ? "revision.released" : "revision.drafted", {
      projectId, ciId, ciNumber: ci?.ciNumber ?? null, revId: result.id, revLabel: result.revLabel,
      contentHash: result.contentHash, changeRequestId: changeRequestId ?? null,
      changeRequestRef: crCheck.row?.changeRef ?? null,
    });
    await replyCmAttempt(req, res, 200, { ok: true, revision: result });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM REV POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

// ── Baselines ────────────────────────────────────────────────────────────────
router.get("/projects/:projectId/cm/baselines", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(cmBaselinesTable)
      .where(eq(cmBaselinesTable.projectId, projectId))
      .orderBy(desc(cmBaselinesTable.id));
    res.json(rows);
  } catch (err: any) {
    console.error("[CM BL GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/baselines", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const {
      baselineRef, name, description, baselineType, changeRequestId, notes,
      includeAllReleased, snapshot: providedSnapshot,
    } = req.body;
    if (!baselineRef || !name) return replyCmAttempt(req, res, 400, { error: "baselineRef, name required" });

    // Sweep 30 (a): change-authority validation
    const crCheck = await validateChangeRequest(projectId, changeRequestId);
    if (!crCheck.ok) return replyCmAttempt(req, res, 400, { error: crCheck.error });
    const row = await runCmMutation(req, res, projectId, "cm.baseline.create", async tx => {
      const currentCr = await validateChangeRequest(projectId, changeRequestId, tx);
      if (!currentCr.ok) throw new CmOperationError(400, { error: currentCr.error });
      let snapshot: any[] = [];
      if (providedSnapshot !== undefined && !Array.isArray(providedSnapshot)) {
        throw new CmOperationError(400, { error: "invalid_baseline_snapshot" });
      }
      if (Array.isArray(providedSnapshot) && providedSnapshot.length) {
        const seen = new Set<number>();
        for (const entry of providedSnapshot) {
          if (!entry || !Number.isSafeInteger(entry.ciId) || !Number.isSafeInteger(entry.revId) || seen.has(entry.ciId)) {
            throw new CmOperationError(400, { error: "invalid_baseline_snapshot" });
          }
          const [ci] = await tx.select().from(cmConfigItemsTable)
            .where(and(eq(cmConfigItemsTable.projectId, projectId), eq(cmConfigItemsTable.id, entry.ciId))).limit(1);
          const [rev] = await tx.select().from(cmRevisionsTable)
            .where(and(eq(cmRevisionsTable.ciId, entry.ciId), eq(cmRevisionsTable.id, entry.revId))).limit(1);
          if (!ci || !rev || !rev.approvedAt || !["released", "superseded"].includes(rev.status) || rev.contentHash !== entry.contentHash) {
            throw new CmOperationError(400, { error: "baseline_revision_not_released_in_project" });
          }
          seen.add(ci.id);
          snapshot.push({ ciId: ci.id, ciNumber: ci.ciNumber, ciTitle: ci.title,
            revId: rev.id, revLabel: rev.revLabel, contentHash: rev.contentHash });
        }
      } else if (includeAllReleased !== false) {
        const cis = await tx.select().from(cmConfigItemsTable)
          .where(and(eq(cmConfigItemsTable.projectId, projectId), sql`${cmConfigItemsTable.currentRevId} IS NOT NULL`));
        for (const ci of cis) {
          if (!ci.currentRevId) continue;
          const [r] = await tx.select().from(cmRevisionsTable)
            .where(and(eq(cmRevisionsTable.id, ci.currentRevId), eq(cmRevisionsTable.ciId, ci.id),
              eq(cmRevisionsTable.status, "released"))).limit(1);
          if (!r) throw new CmOperationError(409, { error: "current_revision_requires_review" });
          if (r) snapshot.push({
            ciId: ci.id, ciNumber: ci.ciNumber, ciTitle: ci.title,
            revId: r.id, revLabel: r.revLabel, contentHash: r.contentHash,
          });
        }
      }

      // Sweep 30 (c): EVM ↔ CMII bridge — for product/operational baselines,
      // automatically capture the active EVM cost-schedule baseline (BAC + lock
      // state) into the snapshot as `evmBridge`, so the configuration baseline
      // and the cost-schedule baseline are auditably co-released.
      const blType = baselineType ?? "functional";
      if ((blType === "product" || blType === "operational")) {
        const evm = await latestActiveEvmBaseline(projectId, tx);
        if (evm) {
          snapshot = [
            ...snapshot,
            {
              kind: "evmBridge",
              evmBaselineId: evm.id,
              evmCode: evm.code,
              evmName: evm.name,
              snapshotBac: evm.snapshotBac,
              evmStatus: evm.status,
              lockedAt: evm.lockedAt,
              lockedBy: evm.lockedBy,
              note: "Cost-schedule baseline pinned at CMII baseline freeze (Sweep 30 EVM↔CMII bridge).",
            },
          ];
        }
      }

      const [created] = await tx.insert(cmBaselinesTable).values({
        projectId, baselineRef, name,
        description: description ?? "",
        baselineType: blType,
        changeRequestId: changeRequestId ?? null,
        snapshot,
        createdBy: userOf(req),
        notes: notes ?? "",
      }).returning();
      return { value: created, artifactId: created.id, status: "created", itemCount: snapshot.filter((s: any) => s.ciId).length };
    });
    const snapshot = row.snapshot as any[];
    const blType = row.baselineType;
    await audit(req, "baseline.created", {
      projectId, baselineId: row.id, baselineRef, baselineType: blType,
      itemCount: snapshot.filter((s: any) => s.ciId).length,
      hasEvmBridge: snapshot.some((s: any) => s.kind === "evmBridge"),
      changeRequestId: changeRequestId ?? null,
      changeRequestRef: crCheck.row?.changeRef ?? null,
    });
    await replyCmAttempt(req, res, 200, { ok: true, row });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM BL POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/baselines/:id/approve", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const now = new Date();

    // Atomic: scope-check, supersede prior approved-of-type, then approve target.
    // Wrapped in a transaction with explicit scoping so concurrent approvals
    // cannot leave multiple "approved" baselines of the same type.
    const result = await runCmMutation(req, res, projectId, "cm.baseline.approve", async tx => {
      const [target] = await tx.select().from(cmBaselinesTable)
        .where(and(eq(cmBaselinesTable.id, id), eq(cmBaselinesTable.projectId, projectId))).limit(1);
      if (!target) throw new CmOperationError(404, { error: "not_found_in_project" });

      // Step 1: supersede any currently-approved baseline of this type
      // (excluding the target so a re-approval is a no-op).
      await tx.update(cmBaselinesTable).set({ status: "superseded" })
        .where(and(
          eq(cmBaselinesTable.projectId, projectId),
          eq(cmBaselinesTable.baselineType, target.baselineType),
          eq(cmBaselinesTable.status, "approved"),
        ));

      // Step 2: approve the target.
      const [row] = await tx.update(cmBaselinesTable).set({
        status: "approved",
        approvedBy: userOf(req),
        approvedAt: now,
        releasedAt: now,
      }).where(and(eq(cmBaselinesTable.id, id), eq(cmBaselinesTable.projectId, projectId))).returning();
      return { value: row, artifactId: row.id, status: "approved" };
    });

    await audit(req, "baseline.approved", {
      projectId, baselineId: result.id, baselineRef: result.baselineRef,
      baselineType: result.baselineType,
    });
    await replyCmAttempt(req, res, 200, { ok: true, row: result });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM BL APPROVE]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.get("/projects/:projectId/cm/baselines/:idA/diff/:idB", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const a = Number(req.params.idA), b = Number(req.params.idB);
    const [bA] = await db.select().from(cmBaselinesTable)
      .where(and(eq(cmBaselinesTable.id, a), eq(cmBaselinesTable.projectId, projectId))).limit(1);
    const [bB] = await db.select().from(cmBaselinesTable)
      .where(and(eq(cmBaselinesTable.id, b), eq(cmBaselinesTable.projectId, projectId))).limit(1);
    if (!bA || !bB) return denyScope(res);

    const sA: any[] = (bA.snapshot as any) ?? [];
    const sB: any[] = (bB.snapshot as any) ?? [];
    const mapA = new Map(sA.filter(x => Number.isSafeInteger(x?.ciId)).map((x: any) => [x.ciId, x]));
    const mapB = new Map(sB.filter(x => Number.isSafeInteger(x?.ciId)).map((x: any) => [x.ciId, x]));
    const added: any[] = [], removed: any[] = [], changed: any[] = [], unchanged: any[] = [];
    for (const [ciId, eB] of mapB) {
      const eA = mapA.get(ciId);
      if (!eA) added.push(eB);
      else if (eA.contentHash !== eB.contentHash) changed.push({ before: eA, after: eB });
      else unchanged.push(eB);
    }
    for (const [ciId, eA] of mapA) if (!mapB.has(ciId)) removed.push(eA);

    const before = sA.filter(x => x?.kind === "evmBridge");
    const after = sB.filter(x => x?.kind === "evmBridge");
    res.json({ a: bA, b: bB, added, removed, changed, unchanged,
      evmBridge: { before, after, changed: JSON.stringify(before) !== JSON.stringify(after) } });
  } catch (err: any) {
    console.error("[CM BL DIFF]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Sweep 30: Change Authority impact (reverse lookup CR → CM) ───────────────
// Returns every CM artifact (revision, baseline, commit) that cites this CR.
// Closes the change-authority loop: PCO/CCN approval can be traced into the
// configuration record without manual cross-referencing.
router.get("/projects/:projectId/cm/change-requests/:crId/impact", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const crId = Number(req.params.crId);
    const [cr] = await db.select().from(changeLogTable)
      .where(and(eq(changeLogTable.id, crId), eq(changeLogTable.projectId, projectId))).limit(1);
    if (!cr) return res.status(404).json({ error: "change_request_not_found_in_project" });

    // Revisions referencing this CR (need to scope via CI → project)
    const projectCis = await db.select({ id: cmConfigItemsTable.id, ciNumber: cmConfigItemsTable.ciNumber, title: cmConfigItemsTable.title })
      .from(cmConfigItemsTable).where(eq(cmConfigItemsTable.projectId, projectId));
    const ciIds = projectCis.map(c => c.id);
    const ciMap = new Map(projectCis.map(c => [c.id, c]));
    const revs = ciIds.length
      ? await db.select().from(cmRevisionsTable)
          .where(and(eq(cmRevisionsTable.changeRequestId, crId), inArray(cmRevisionsTable.ciId, ciIds)))
          .orderBy(desc(cmRevisionsTable.id))
      : [];

    const baselines = await db.select().from(cmBaselinesTable)
      .where(and(eq(cmBaselinesTable.projectId, projectId), eq(cmBaselinesTable.changeRequestId, crId)))
      .orderBy(desc(cmBaselinesTable.id));

    const projectRepos = await db.select({ id: cmRepositoriesTable.id, name: cmRepositoriesTable.name })
      .from(cmRepositoriesTable).where(eq(cmRepositoriesTable.projectId, projectId));
    const repoIds = projectRepos.map(r => r.id);
    const repoMap = new Map(projectRepos.map(r => [r.id, r]));
    const commits = repoIds.length
      ? await db.select().from(cmCommitsTable)
          .where(and(eq(cmCommitsTable.changeRequestId, crId), inArray(cmCommitsTable.repositoryId, repoIds)))
          .orderBy(desc(cmCommitsTable.id))
      : [];

    res.json({
      changeRequest: cr,
      impact: {
        revisions: revs.map(r => ({ ...r, ci: ciMap.get(r.ciId) ?? null })),
        baselines,
        commits: commits.map(c => ({ ...c, repo: repoMap.get(c.repositoryId) ?? null })),
      },
      counts: { revisions: revs.length, baselines: baselines.length, commits: commits.length },
    });
  } catch (err: any) {
    console.error("[CM CR IMPACT]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Sweep 30: CM audit-trail readback ────────────────────────────────────────
// Surfaces all `cm.*` events for this project from qs_audit_logs, so the
// status-accounting timeline (CMII Principle 7) is visible without giving
// the UI the global ADMIN_KEY needed by /admin/audit.
function cmAuditScope(projectId: number) {
  return or(and(like(auditLogsTable.eventType, "cm.%"),
    sql`${auditLogsTable.metadata}->>'projectId' = ${String(projectId)}`),
  and(sql`${auditLogsTable.metadata}->'chain'->>'stream' = ${GOVERNANCE_STREAM}`,
    sql`${auditLogsTable.metadata}->'governance'->>'agent' = 'site-command-center.cm'`,
    sql`${auditLogsTable.metadata}->'governance'->'context'->>'projectId' = ${String(projectId)}`));
}

router.get("/projects/:projectId/cm/audit", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const requested = Number(req.query.limit ?? 100);
    if (!Number.isSafeInteger(requested) || requested < 1) return res.status(400).json({ error: "invalid_audit_limit" });
    const limit = Math.min(requested, 500);
    const rows = await db.select().from(auditLogsTable)
      .where(cmAuditScope(projectId))
      .orderBy(desc(auditLogsTable.createdAt), desc(auditLogsTable.id))
      .limit(limit);
    res.json(rows);
  } catch (err: any) {
    console.error("[CM AUDIT GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Software Repositories ────────────────────────────────────────────────────
router.get("/projects/:projectId/cm/repositories", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const rows = await db.select().from(cmRepositoriesTable)
      .where(eq(cmRepositoriesTable.projectId, projectId))
      .orderBy(asc(cmRepositoriesTable.name));
    res.json(rows);
  } catch (err: any) {
    console.error("[CM REPO GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/repositories", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const { name, kind, description, defaultBranch } = req.body;
    if (!name) return replyCmAttempt(req, res, 400, { error: "name required" });
    const branch = defaultBranch ?? "main";
    const repo = await runCmMutation(req, res, projectId, "cm.repository.create", async tx => {
      const [created] = await tx.insert(cmRepositoriesTable).values({
        projectId, name,
        kind: kind ?? "software",
        description: description ?? "",
        defaultBranch: branch,
        createdBy: userOf(req),
      }).returning();
      await tx.insert(cmBranchesTable).values({
        repositoryId: created.id, name: branch, headHash: null,
        isProtected: true, createdBy: userOf(req),
      });
      return { value: created, artifactId: created.id, status: "created" };
    });
    await audit(req, "repo.created", { projectId, repoId: repo.id, name: repo.name, kind: repo.kind, defaultBranch: branch });
    await replyCmAttempt(req, res, 200, { ok: true, row: repo });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM REPO POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.delete("/projects/:projectId/cm/repositories/:id", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const id = Number(req.params.id);
    await runCmMutation(req, res, projectId, "cm.repository.delete", async tx => {
      const [current] = await tx.select({ id: cmRepositoriesTable.id }).from(cmRepositoriesTable)
        .where(and(eq(cmRepositoriesTable.id, id), eq(cmRepositoriesTable.projectId, projectId))).limit(1).for("update");
      if (!current) throw new CmOperationError(404, { error: "not_found_in_project" });
      const [commit] = await tx.select({ id: cmCommitsTable.id }).from(cmCommitsTable)
        .where(eq(cmCommitsTable.repositoryId, id)).limit(1);
      const [tag] = await tx.select({ id: cmTagsTable.id }).from(cmTagsTable)
        .where(eq(cmTagsTable.repositoryId, id)).limit(1);
      if (commit || tag) throw new CmOperationError(409, { error: "cm_history_retained_delete_refused" });
      const [deleted] = await tx.delete(cmRepositoriesTable)
        .where(and(eq(cmRepositoriesTable.id, id), eq(cmRepositoriesTable.projectId, projectId))).returning({ id: cmRepositoriesTable.id });
      if (!deleted) throw new CmOperationError(404, { error: "not_found_in_project" });
      return { value: { id }, artifactId: id, status: "deleted" };
    });
    await audit(req, "repo.deleted", { projectId, repoId: id });
    await replyCmAttempt(req, res, 200, { ok: true });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM REPO DELETE]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.get("/projects/:projectId/cm/repositories/:id/log", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const repoId = Number(req.params.id);
    if (!(await ownsRepo(projectId, repoId))) return denyScope(res);
    const branch = req.query.branch as string | undefined;
    const wh = branch
      ? and(eq(cmCommitsTable.repositoryId, repoId), eq(cmCommitsTable.branchName, branch))
      : eq(cmCommitsTable.repositoryId, repoId);
    const commits = await db.select().from(cmCommitsTable).where(wh).orderBy(desc(cmCommitsTable.id));
    res.json(commits);
  } catch (err: any) {
    console.error("[CM LOG]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/projects/:projectId/cm/repositories/:id/branches", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const repoId = Number(req.params.id);
    if (!(await ownsRepo(projectId, repoId))) return denyScope(res);
    const rows = await db.select().from(cmBranchesTable)
      .where(eq(cmBranchesTable.repositoryId, repoId))
      .orderBy(asc(cmBranchesTable.name));
    res.json(rows);
  } catch (err: any) {
    console.error("[CM BR GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/projects/:projectId/cm/repositories/:id/tags", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const repoId = Number(req.params.id);
    if (!(await ownsRepo(projectId, repoId))) return denyScope(res);
    const rows = await db.select().from(cmTagsTable)
      .where(eq(cmTagsTable.repositoryId, repoId))
      .orderBy(desc(cmTagsTable.id));
    res.json(rows);
  } catch (err: any) {
    console.error("[CM TAG GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/repositories/:id/commits", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const repoId = Number(req.params.id);
    const { branch, message, treeJson, parentHashes, changeRequestId, signedOffBy, authorName } = req.body;
    if (!message) return replyCmAttempt(req, res, 400, { error: "message required" });
    const [repo] = await db.select().from(cmRepositoriesTable)
      .where(and(eq(cmRepositoriesTable.id, repoId), eq(cmRepositoriesTable.projectId, projectId))).limit(1);
    const branchName = branch ?? repo?.defaultBranch ?? "main";

    // Sweep 30 (a): change-authority validation on commits
    const crCheck = await validateChangeRequest(projectId, changeRequestId);
    if (!crCheck.ok) return replyCmAttempt(req, res, 400, { error: crCheck.error });
    const c = await runCmMutation(req, res, projectId, "cm.repository.commit", async tx => {
      const currentCr = await validateChangeRequest(projectId, changeRequestId, tx);
      if (!currentCr.ok) throw new CmOperationError(400, { error: currentCr.error });
      const [currentRepo] = await tx.select().from(cmRepositoriesTable)
        .where(and(eq(cmRepositoriesTable.id, repoId), eq(cmRepositoriesTable.projectId, projectId))).limit(1).for("update");
      if (!currentRepo) throw new CmOperationError(404, { error: "not_found_in_project" });
      const [br] = await tx.select().from(cmBranchesTable)
        .where(and(eq(cmBranchesTable.repositoryId, repoId), eq(cmBranchesTable.name, branchName))).limit(1);
      const parents: string[] = Array.isArray(parentHashes)
        ? parentHashes
        : (br?.headHash ? [br.headHash] : []);
      if (parentHashes !== undefined && !Array.isArray(parentHashes)) {
        throw new CmOperationError(400, { error: "invalid_commit_parents" });
      }
      for (const hash of parents) {
        if (typeof hash !== "string") throw new CmOperationError(400, { error: "invalid_commit_parents" });
        const [parent] = await tx.select({ id: cmCommitsTable.id }).from(cmCommitsTable)
          .where(and(eq(cmCommitsTable.repositoryId, repoId), eq(cmCommitsTable.commitHash, hash))).limit(1);
        if (!parent) throw new CmOperationError(400, { error: "commit_parent_not_in_repository" });
      }

      const author = userOf(req);
      const treeStr = JSON.stringify(treeJson ?? {});
      const ts = Date.now();
      const commitHash = sha256(`${repoId}|${parents.join(",")}|${treeStr}|${message}|${author}|${ts}`).slice(0, 40);

      const [created] = await tx.insert(cmCommitsTable).values({
        repositoryId: repoId,
        commitHash,
        parentHashes: parents,
        branchName,
        message,
        authorEmail: author,
        authorName: authorName ?? author.split("@")[0],
        treeJson: treeJson ?? {},
        changeRequestId: changeRequestId ?? null,
        signedOffBy: signedOffBy ?? null,
      }).returning();

      if (br) {
        await tx.update(cmBranchesTable).set({ headHash: commitHash }).where(eq(cmBranchesTable.id, br.id));
      } else {
        await tx.insert(cmBranchesTable).values({
          repositoryId: repoId, name: branchName, headHash: commitHash,
          isProtected: false, createdBy: author,
        });
      }
      if (branchName === currentRepo.defaultBranch) {
        await tx.update(cmRepositoriesTable).set({ headHash: commitHash }).where(eq(cmRepositoriesTable.id, repoId));
      }
      return { value: created, artifactId: created.id, status: "committed", itemCount: parents.length };
    });

    await audit(req, "commit.created", {
      projectId, repoId, repoName: repo?.name ?? null, branch: branchName,
      commitHash: c.commitHash, parentHashes: c.parentHashes,
      changeRequestId: changeRequestId ?? null,
      changeRequestRef: crCheck.row?.changeRef ?? null,
      signedOffBy: signedOffBy ?? null,
    });
    await replyCmAttempt(req, res, 200, { ok: true, commit: c });
  } catch (err: any) {
    const ce = pgConstraintError(err);
    if (ce) return replyCmAttempt(req, res, ce.status, ce.body);
    console.error("[CM COMMIT POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/repositories/:id/branches", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const repoId = Number(req.params.id);
    const { name, fromBranch } = req.body;
    if (!name) return replyCmAttempt(req, res, 400, { error: "name required" });
    const b = await runCmMutation(req, res, projectId, "cm.repository.branch", async tx => {
      const [currentRepo] = await tx.select({ id: cmRepositoriesTable.id }).from(cmRepositoriesTable)
        .where(and(eq(cmRepositoriesTable.id, repoId), eq(cmRepositoriesTable.projectId, projectId))).limit(1).for("share");
      if (!currentRepo) throw new CmOperationError(404, { error: "not_found_in_project" });
      let head: string | null = null;
      if (fromBranch) {
        const [src] = await tx.select().from(cmBranchesTable)
          .where(and(eq(cmBranchesTable.repositoryId, repoId), eq(cmBranchesTable.name, fromBranch))).limit(1);
        if (!src) throw new CmOperationError(400, { error: "source_branch_not_found" });
        head = src.headHash;
      }
      const [created] = await tx.insert(cmBranchesTable).values({
        repositoryId: repoId, name, headHash: head,
        isProtected: false, createdBy: userOf(req),
      }).returning();
      return { value: created, artifactId: created.id, status: "created" };
    });
    await audit(req, "branch.created", { projectId, repoId, branch: name, fromBranch: fromBranch ?? null });
    await replyCmAttempt(req, res, 200, { ok: true, branch: b });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM BR POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

router.post("/projects/:projectId/cm/repositories/:id/tags", requireAuth, async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!(await authorizeCmMutation(req, res, projectId))) return;
    const repoId = Number(req.params.id);
    const { name, commitHash, message, baselineId } = req.body;
    if (!name || !commitHash) return replyCmAttempt(req, res, 400, { error: "name, commitHash required" });
    const t = await runCmMutation(req, res, projectId, "cm.repository.tag", async tx => {
      const [currentRepo] = await tx.select({ id: cmRepositoriesTable.id }).from(cmRepositoriesTable)
        .where(and(eq(cmRepositoriesTable.id, repoId), eq(cmRepositoriesTable.projectId, projectId))).limit(1).for("share");
      if (!currentRepo) throw new CmOperationError(404, { error: "not_found_in_project" });
      const [commit] = await tx.select({ id: cmCommitsTable.id }).from(cmCommitsTable)
        .where(and(eq(cmCommitsTable.repositoryId, repoId), eq(cmCommitsTable.commitHash, commitHash))).limit(1);
      if (!commit) throw new CmOperationError(400, { error: "tag_commit_not_in_repository" });
      if (baselineId != null) {
        if (!Number.isSafeInteger(baselineId)) throw new CmOperationError(400, { error: "invalid_baseline_id" });
        const [baseline] = await tx.select({ id: cmBaselinesTable.id }).from(cmBaselinesTable)
          .where(and(eq(cmBaselinesTable.projectId, projectId), eq(cmBaselinesTable.id, baselineId))).limit(1);
        if (!baseline) throw new CmOperationError(400, { error: "tag_baseline_not_in_project" });
      }
      const [created] = await tx.insert(cmTagsTable).values({
        repositoryId: repoId, name, commitHash,
        message: message ?? "",
        baselineId: baselineId ?? null,
        taggedBy: userOf(req),
      }).returning();
      return { value: created, artifactId: created.id, status: "created" };
    });
    await audit(req, "tag.created", { projectId, repoId, tag: name, commitHash, baselineId: baselineId ?? null });
    await replyCmAttempt(req, res, 200, { ok: true, tag: t });
  } catch (err: any) {
    const c = pgConstraintError(err);
    if (c) return replyCmAttempt(req, res, c.status, c.body);
    console.error("[CM TAG POST]", err?.message);
    await replyCmAttempt(req, res, 500, { error: "internal_error" });
  }
});

// ── Records Management Plan Export ───────────────────────────────────────────
// Generates a Markdown report covering CMII Principles 1, 2, 4, 6, 7 evidence
// suitable for inclusion in the project's physical Records Management Plan.
router.get("/projects/:projectId/cm/records-export", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const actor = req as typeof req & { verifiedEmail?: string; verifiedIsAdmin?: boolean };
    const { proj, cis, baselines, repos, changes, allRevs, allCommits, branches, tags, evidence } = await db.transaction(async tx => {
      await tx.execute(sql`SET LOCAL statement_timeout = '5s'`);
      await tx.execute(sql`SET LOCAL lock_timeout = '1s'`);
      const [proj] = await tx.select().from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
      if (!proj) throw new CmOperationError(404, { error: "project_not_found" });
      if (actor.verifiedIsAdmin !== true && proj.ownerEmail !== actor.verifiedEmail) {
        throw new CmOperationError(403, { error: "project_access_denied" });
      }
      const cis = await tx.select().from(cmConfigItemsTable).where(eq(cmConfigItemsTable.projectId, projectId)).orderBy(asc(cmConfigItemsTable.ciNumber));
      const baselines = await tx.select().from(cmBaselinesTable).where(eq(cmBaselinesTable.projectId, projectId)).orderBy(asc(cmBaselinesTable.id));
      const repos = await tx.select().from(cmRepositoriesTable).where(eq(cmRepositoriesTable.projectId, projectId)).orderBy(asc(cmRepositoriesTable.id));
      const changes = await tx.select().from(changeLogTable).where(eq(changeLogTable.projectId, projectId)).orderBy(asc(changeLogTable.id));
      const ciIds = cis.map(c => c.id), repoIds = repos.map(r => r.id);
      const allRevs = ciIds.length ? await tx.select().from(cmRevisionsTable).where(inArray(cmRevisionsTable.ciId, ciIds)).orderBy(asc(cmRevisionsTable.ciId), asc(cmRevisionsTable.id)) : [];
      const allCommits = repoIds.length ? await tx.select().from(cmCommitsTable).where(inArray(cmCommitsTable.repositoryId, repoIds)).orderBy(asc(cmCommitsTable.repositoryId), asc(cmCommitsTable.id)) : [];
      const branches = repoIds.length ? await tx.select().from(cmBranchesTable).where(inArray(cmBranchesTable.repositoryId, repoIds)).orderBy(asc(cmBranchesTable.id)) : [];
      const tags = repoIds.length ? await tx.select().from(cmTagsTable).where(inArray(cmTagsTable.repositoryId, repoIds)).orderBy(asc(cmTagsTable.id)) : [];
      const evidence = await tx.select().from(auditLogsTable).where(cmAuditScope(projectId)).orderBy(asc(auditLogsTable.id));
      return { proj, cis, baselines, repos, changes, allRevs, allCommits, branches, tags, evidence };
    }, { isolationLevel: "repeatable read", accessMode: "read only" });
    const ciIds = cis.map(c => c.id);
    const revsByCi = new Map<number, any[]>();
    for (const r of allRevs) {
      if (!ciIds.includes(r.ciId)) continue;
      const list = revsByCi.get(r.ciId) ?? [];
      list.push(r);
      revsByCi.set(r.ciId, list);
    }

    const repoIds = repos.map(r => r.id);
    const commitsByRepo = new Map<number, any[]>();
    for (const c of allCommits) {
      if (!repoIds.includes(c.repositoryId)) continue;
      const list = commitsByRepo.get(c.repositoryId) ?? [];
      list.push(c);
      commitsByRepo.set(c.repositoryId, list);
    }

    const now = new Date().toISOString();
    const esc = (s: any) => String(s ?? "").replace(/\|/g, "\\|").replace(/\n/g, " ");

    let md = `# Records Management Plan Export\n\n`;
    md += `**Project**: ${esc(proj.name)}\n`;
    md += `**Generated**: ${now}\n`;
    md += `**Scope**: Configuration-status report from one read-only repeatable-read database snapshot. Not an adopted records-management policy, complete content backup, signature verification or CMII compliance determination.\n`;
    md += `**Policy gaps**: Retention schedule, designated records custodian, legal holds, disposition approval, independent archive and restore acceptance require separate approved controls. No record destruction is authorized by this report.\n`;
    md += `**References**: EIA-649C, ASME NQA-1 Req.3, 10 CFR 50.59, DOE O 413.3B\n\n---\n\n`;

    md += `## 1 · Configuration Identification (CMII Principle 1)\n\n`;
    if (cis.length === 0) {
      md += `_No configuration items defined._\n\n`;
    } else {
      md += `| CI Number | Type | Title | Class | Status | Cur. Rev | Owner |\n|---|---|---|---|---|---|---|\n`;
      for (const ci of cis) {
        md += `| ${esc(ci.ciNumber)} | ${esc(ci.ciType)} | ${esc(ci.title)} | ${esc(ci.classification)} | ${esc(ci.status)} | ${esc(ci.currentRevLabel)} | ${esc(ci.ownerEmail)} |\n`;
      }
    }

    md += `\n## 2 · Status Accounting — Revision History (CMII Principles 4 & 7)\n\n`;
    for (const ci of cis) {
      const revs = revsByCi.get(ci.id) ?? [];
      md += `### ${ci.ciNumber} — ${ci.title}\n\n`;
      if (!revs.length) { md += `_No revisions on file._\n\n`; continue; }
      md += `| Rev | Date | Author | Status | CR # | Hash (16) | Message |\n|---|---|---|---|---|---|---|\n`;
      for (const r of revs) {
        const date = (r.createdAt as any)?.toISOString?.()?.slice(0, 10) ?? "—";
        md += `| ${esc(r.revLabel)} | ${date} | ${esc(r.authorEmail)} | ${esc(r.status)} | ${r.changeRequestId ?? "—"} | \`${(r.contentHash ?? "").slice(0, 16)}\` | ${esc(r.message)} |\n`;
      }
      md += `\n`;
    }

    md += `## 3 · Baselines (CMII Principle 6 — Releases)\n\n`;
    if (!baselines.length) {
      md += `_No baselines._\n\n`;
    } else {
      md += `| Baseline | Type | Status | Items | Approved By | Approved On |\n|---|---|---|---|---|---|\n`;
      for (const b of baselines) {
        const snap: any[] = (b.snapshot as any) ?? [];
        const date = b.approvedAt ? (b.approvedAt as any).toISOString().slice(0, 10) : "—";
        md += `| **${esc(b.baselineRef)}** ${esc(b.name)} | ${esc(b.baselineType)} | ${esc(b.status)} | ${snap.length} | ${esc(b.approvedBy)} | ${date} |\n`;
      }
    }

    md += `\n## 4 · Software Configuration Management (CMII Principles 1, 4, 7 — applied to code)\n\n`;
    if (!repos.length) {
      md += `_No software repositories._\n\n`;
    } else {
      for (const repo of repos) {
        md += `### Repository: \`${repo.name}\` (${repo.kind})\n\n`;
        md += `${repo.description ? esc(repo.description) : "_No description._"}\n\n`;
        md += `**Default branch**: \`${repo.defaultBranch}\` · **HEAD**: \`${(repo.headHash ?? "(empty)").slice(0, 12)}\`\n\n`;
        md += `#### Branches\n\n| Branch | Head | Protected flag (not an approval) |\n|---|---|---|\n`;
        for (const b of branches.filter(b => b.repositoryId === repo.id)) md += `| ${esc(b.name)} | ${esc(b.headHash ?? "(empty)")} | ${b.isProtected} |\n`;
        md += `\n#### Tags\n\n| Tag | Commit | Linked baseline ID (not an approval) |\n|---|---|---|\n`;
        for (const t of tags.filter(t => t.repositoryId === repo.id)) md += `| ${esc(t.name)} | ${esc(t.commitHash)} | ${t.baselineId ?? "—"} |\n`;
        md += `\n`;
        const log = [...(commitsByRepo.get(repo.id) ?? [])].reverse();
        if (!log.length) { md += `_No commits._\n\n`; continue; }
        md += `| Hash | Branch | Author | Date | CR # | Signed-off | Message |\n|---|---|---|---|---|---|---|\n`;
        for (const c of log) {
          const date = (c.createdAt as any)?.toISOString?.()?.slice(0, 10) ?? "—";
          md += `| \`${(c.commitHash ?? "").slice(0, 12)}\` | ${esc(c.branchName)} | ${esc(c.authorEmail)} | ${date} | ${c.changeRequestId ?? "—"} | ${esc(c.signedOffBy)} | ${esc(c.message).slice(0, 80)} |\n`;
        }
        md += `\n`;
      }
    }

    md += `## 5 · Change Authority — Linked Change Requests (CMII Principle 2)\n\n`;
    if (!changes.length) {
      md += `_No change requests._\n\n`;
    } else {
      // Sweep 30: build a CR → CM impact map (reverse index) so each CR shows
      // exactly which revisions, baselines, and commits it actually drove.
      const revImpact = new Map<number, any[]>();
      const blImpact  = new Map<number, any[]>();
      const ciByIdMap = new Map(cis.map(c => [c.id, c]));
      for (const r of allRevs) {
        if (r.changeRequestId == null) continue;
        const list = revImpact.get(r.changeRequestId) ?? [];
        const ci = ciByIdMap.get(r.ciId);
        list.push({ rev: r, ci });
        revImpact.set(r.changeRequestId, list);
      }
      for (const b of baselines) {
        if (b.changeRequestId == null) continue;
        const list = blImpact.get(b.changeRequestId) ?? [];
        list.push(b);
        blImpact.set(b.changeRequestId, list);
      }
      const cmImpact = new Map<number, any[]>();
      const repoById = new Map(repos.map(r => [r.id, r]));
      for (const c of allCommits) {
        if (c.changeRequestId == null) continue;
        const list = cmImpact.get(c.changeRequestId) ?? [];
        list.push({ commit: c, repo: repoById.get(c.repositoryId) });
        cmImpact.set(c.changeRequestId, list);
      }

      md += `| CR # | Title | Status | DBI | Lic | Safety | 50.59 | Revs | BLs | Commits |\n|---|---|---|---|---|---|---|---|---|---|\n`;
      for (const c of changes) {
        const rImp = revImpact.get(c.id) ?? [];
        const bImp = blImpact.get(c.id) ?? [];
        const cImp = cmImpact.get(c.id) ?? [];
        md += `| ${esc(c.changeRef)} | ${esc(c.title)} | ${esc(c.status)} | ${esc((c as any).designBasisImpact)} | ${esc((c as any).licensingImpact)} | ${esc((c as any).safetyClassification)} | ${esc((c as any).screeningStatus)} | ${rImp.length} | ${bImp.length} | ${cImp.length} |\n`;
      }

      md += `\n#### CR → CM Impact Detail\n\n`;
      for (const c of changes) {
        const rImp = revImpact.get(c.id) ?? [];
        const bImp = blImpact.get(c.id) ?? [];
        const cImp = cmImpact.get(c.id) ?? [];
        if (!rImp.length && !bImp.length && !cImp.length) continue;
        md += `**${esc(c.changeRef)} — ${esc(c.title)}**\n`;
        for (const { rev, ci } of rImp) {
          md += `- Revision: ${esc(ci?.ciNumber ?? `#${rev.ciId}`)} rev ${esc(rev.revLabel)} (${esc(rev.status)}) · hash \`${(rev.contentHash ?? "").slice(0, 16)}\`\n`;
        }
        for (const b of bImp) {
          md += `- Baseline: **${esc(b.baselineRef)}** (${esc(b.baselineType)}, ${esc(b.status)})\n`;
        }
        for (const { commit, repo } of cImp) {
          md += `- Commit: \`${(commit.commitHash ?? "").slice(0, 12)}\` on ${esc(repo?.name ?? `repo#${commit.repositoryId}`)}/${esc(commit.branchName)}\n`;
        }
        md += `\n`;
      }
    }

    // Sweep 30: EVM ↔ CMII bridge section — surfaces the cost-schedule
    // baselines pinned into product/operational CMII baselines.
    const evmBridges = baselines.flatMap(b => {
      const snap: any[] = (b.snapshot as any) ?? [];
      return snap.filter(s => s?.kind === "evmBridge").map(s => ({ b, s }));
    });
    md += `## 6 · EVM ↔ CMII Bridge (Cost-Schedule ↔ Configuration)\n\n`;
    if (!evmBridges.length) {
      md += `_No CMII baseline currently pins an EVM cost-schedule baseline._\n\n`;
    } else {
      md += `| CMII Baseline | Type | Status | EVM Code | EVM Name | BAC | EVM Status | Locked At |\n|---|---|---|---|---|---|---|---|\n`;
      for (const { b, s } of evmBridges) {
        const lockedAt = s.lockedAt ? String(s.lockedAt).slice(0, 10) : "—";
        const bac = s.snapshotBac != null ? `$${Number(s.snapshotBac).toLocaleString()}` : "—";
        md += `| **${esc(b.baselineRef)}** | ${esc(b.baselineType)} | ${esc(b.status)} | ${esc(s.evmCode)} | ${esc(s.evmName)} | ${bac} | ${esc(s.evmStatus)} | ${lockedAt} |\n`;
      }
    }

    md += `\n## 7 · Retained CM Audit Records\n\nPrimary transaction receipts, separate attempt receipts and secondary best-effort events are distinct records, not distinct actions. Attempt outcomes distinguish denial, acknowledged rollback, committed or unconfirmed business outcomes. Unmatched starts remain unknown; unverified project references are not included here. Signatures are not verified by this export. Missing capture is not proof of no activity.\n\n`;
    md += `| Record ID | Source | Event / phase | Outcome | Timestamp |\n|---|---|---|---|---|\n`;
    for (const event of evidence) {
      const g = (event.metadata as any)?.governance;
      const attempt = (event.metadata as any)?.cmAttempt;
      md += `| ${event.id} | ${g ? "primary receipt" : attempt ? "attempt receipt" : "secondary event"} | ${esc(g ? `${g.actionType}/${g.phase}` : event.eventType)} | ${esc(g?.outcome ?? attempt?.outcome ?? "not independently confirmed")} | ${event.createdAt.toISOString()} |\n`;
    }
    md += `\n---\n\n_End of Configuration Records Report. Total CIs: ${cis.length} · Baselines: ${baselines.length} · Repositories: ${repos.length} · Change Requests: ${changes.length} · EVM Bridges: ${evmBridges.length} · Audit records: ${evidence.length}._\n`;

    if (req.query.format === "json") {
      res.json({
        markdown: md,
        counts: { cis: cis.length, baselines: baselines.length, repos: repos.length, changes: changes.length },
      });
    } else {
      const safeName = proj.name.replace(/\W+/g, "-");
      res.setHeader("Content-Type", "text/markdown; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="records-mgmt-plan-${safeName}-${now.slice(0, 10)}.md"`);
      res.send(md);
    }
  } catch (err: any) {
    if (err instanceof CmOperationError) return res.status(err.status).json(err.body);
    console.warn("[CM RECORDS EXPORT] Snapshot unavailable; no partial report sent.");
    res.status(503).json({ error: "cm_records_snapshot_unavailable" });
  }
});

export default router;
