import { Router } from "express";
import { db } from "@workspace/db";
import {
  partsCatalogTable,
  partsInventoryTable,
  partsTransactionsTable,
} from "@workspace/db/schema";
import { eq, and, desc, sql } from "drizzle-orm";
import { logComplianceEvent } from "../lib/compliance-log.js";
import type { ComplianceBundleKey } from "@workspace/db";

// ─────────────────────────────────────────────────────────────────────────────
// Parts — catalog (master), inventory (per-location stock), and an
// append-only transaction log. All stock-changing endpoints run in a
// transaction with a conditional UPDATE so concurrent writes cannot drive
// on_hand negative or allow phantom availability.
// ─────────────────────────────────────────────────────────────────────────────

const router = Router();

const VALID_TX = ["receive", "issue", "return", "adjust", "count"];
const VALID_QA = ["CGI", "QL1", "QL2", "QL3", "commercial"];
function bad(res: any, msg: string) { return res.status(400).json({ error: msg }); }

// Strict parsers — reject ambiguous input rather than silently coercing.
function parseStrictBool(v: unknown): { ok: true; value: boolean } | { error: string } {
  if (typeof v === "boolean") return { ok: true, value: v };
  return { error: "must be true or false" };
}
function parseStrictNumber(v: unknown, opts: { min?: number; max?: number; allowNull?: boolean } = {}): { ok: true; value: number | null } | { error: string } {
  if (v === null || v === undefined || v === "") {
    if (opts.allowNull) return { ok: true, value: null };
    return { error: "required number" };
  }
  const n = typeof v === "number" ? v : (typeof v === "string" && v.trim() !== "" ? Number(v) : NaN);
  if (!Number.isFinite(n)) return { error: "must be a finite number" };
  if (opts.min !== undefined && n < opts.min) return { error: `must be >= ${opts.min}` };
  if (opts.max !== undefined && n > opts.max) return { error: `must be <= ${opts.max}` };
  return { ok: true, value: n };
}

// ── Catalog ─────────────────────────────────────────────────────────────────
router.get("/projects/:projectId/parts", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return bad(res, "invalid projectId");
    const rows = await db.select({
      id: partsCatalogTable.id, projectId: partsCatalogTable.projectId,
      partNumber: partsCatalogTable.partNumber, description: partsCatalogTable.description,
      manufacturer: partsCatalogTable.manufacturer, mfrPartNumber: partsCatalogTable.mfrPartNumber,
      category: partsCatalogTable.category, unitOfMeasure: partsCatalogTable.unitOfMeasure,
      unitCost: partsCatalogTable.unitCost, leadTimeDays: partsCatalogTable.leadTimeDays,
      safetyRelated: partsCatalogTable.safetyRelated, qaLevel: partsCatalogTable.qaLevel,
      hazmat: partsCatalogTable.hazmat, notes: partsCatalogTable.notes,
      createdAt: partsCatalogTable.createdAt,
      // Aggregate on-hand across locations for the list view.
      totalOnHand: sql<number>`coalesce((select sum(${partsInventoryTable.onHand}) from ${partsInventoryTable} where ${partsInventoryTable.partId} = ${partsCatalogTable.id}), 0)`,
      reorderPoint: sql<number | null>`(select max(${partsInventoryTable.reorderPoint}) from ${partsInventoryTable} where ${partsInventoryTable.partId} = ${partsCatalogTable.id})`,
    }).from(partsCatalogTable)
      .where(eq(partsCatalogTable.projectId, projectId))
      .orderBy(desc(partsCatalogTable.createdAt));
    res.json(rows);
  } catch (err: any) {
    console.error("[Parts GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/projects/:projectId/parts", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    if (!Number.isFinite(projectId)) return bad(res, "invalid projectId");
    const b = req.body ?? {};
    if (!b.partNumber || typeof b.partNumber !== "string") return bad(res, "partNumber required");
    if (b.qaLevel && !VALID_QA.includes(b.qaLevel)) return bad(res, "invalid qaLevel");
    const cost = parseStrictNumber(b.unitCost, { min: 0, allowNull: true });
    if ("error" in cost) return bad(res, `unitCost ${cost.error}`);
    const lead = parseStrictNumber(b.leadTimeDays, { min: 0, allowNull: true });
    if ("error" in lead) return bad(res, `leadTimeDays ${lead.error}`);
    let safetyRelated = false, hazmat = false;
    if (b.safetyRelated !== undefined) {
      const r = parseStrictBool(b.safetyRelated);
      if ("error" in r) return bad(res, `safetyRelated ${r.error}`);
      safetyRelated = r.value;
    }
    if (b.hazmat !== undefined) {
      const r = parseStrictBool(b.hazmat);
      if ("error" in r) return bad(res, `hazmat ${r.error}`);
      hazmat = r.value;
    }
    const [row] = await db.insert(partsCatalogTable).values({
      projectId,
      partNumber: b.partNumber,
      description: b.description ?? "",
      manufacturer: b.manufacturer ?? "",
      mfrPartNumber: b.mfrPartNumber ?? "",
      category: b.category ?? "general",
      unitOfMeasure: b.unitOfMeasure ?? "EA",
      unitCost: cost.value,
      leadTimeDays: lead.value,
      safetyRelated,
      qaLevel: b.qaLevel ?? "commercial",
      hazmat,
      notes: b.notes ?? "",
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Parts POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

/**
 * Update a part. Most fields are descriptive (description, manufacturer,
 * lead-time, unit cost) and need no special handling. Three fields are
 * SAFETY-SIGNIFICANT — `safetyRelated`, `qaLevel`, and `hazmat` — because
 * flipping any of them silently re-classifies the part for procurement and
 * maintenance. A change here is configuration-management territory under
 * 10 CFR 50.59 / NQA-1 R3 / DOE O 413.3B and MUST be logged with the
 * before→after values so an auditor can defend the re-classification.
 */
router.patch("/projects/:projectId/parts/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const b = req.body ?? {};
    if (b.qaLevel !== undefined && !VALID_QA.includes(b.qaLevel)) return bad(res, "invalid qaLevel");

    const [before] = await db.select().from(partsCatalogTable)
      .where(and(eq(partsCatalogTable.id, id), eq(partsCatalogTable.projectId, projectId))).limit(1);
    if (!before) return res.status(404).json({ error: "not_found" });

    const patch: Record<string, any> = {};
    for (const k of ["partNumber","description","manufacturer","mfrPartNumber","category","unitOfMeasure","notes"]) {
      if (k in b) patch[k] = b[k];
    }
    if ("unitCost" in b) {
      const r = parseStrictNumber(b.unitCost, { min: 0, allowNull: true });
      if ("error" in r) return bad(res, `unitCost ${r.error}`);
      patch.unitCost = r.value;
    }
    if ("leadTimeDays" in b) {
      const r = parseStrictNumber(b.leadTimeDays, { min: 0, allowNull: true });
      if ("error" in r) return bad(res, `leadTimeDays ${r.error}`);
      patch.leadTimeDays = r.value;
    }
    if ("safetyRelated" in b) {
      const r = parseStrictBool(b.safetyRelated);
      if ("error" in r) return bad(res, `safetyRelated ${r.error}`);
      patch.safetyRelated = r.value;
    }
    if ("hazmat" in b) {
      const r = parseStrictBool(b.hazmat);
      if ("error" in r) return bad(res, `hazmat ${r.error}`);
      patch.hazmat = r.value;
    }
    if ("qaLevel" in b) patch.qaLevel = b.qaLevel;

    // Strict string-field validation: bad payloads should surface as honest
    // 400s, not DB-driven 500s. partNumber must be non-empty if provided.
    for (const k of ["partNumber","description","manufacturer","mfrPartNumber","category","unitOfMeasure","notes"]) {
      if (k in patch && typeof patch[k] !== "string") return bad(res, `${k} must be a string`);
    }
    if ("partNumber" in patch && (patch.partNumber as string).trim() === "") return bad(res, "partNumber cannot be empty");

    if (Object.keys(patch).length === 0) return res.json({ ok: true, row: before });

    const [row] = await db.update(partsCatalogTable).set(patch)
      .where(and(eq(partsCatalogTable.id, id), eq(partsCatalogTable.projectId, projectId)))
      .returning();
    // TOCTOU guard — the row could have been deleted between the pre-image
    // read and the update; refuse to log a config-change event against a
    // ghost record.
    if (!row) return res.status(404).json({ error: "not_found" });

    // Configuration-significant change detection. We compare ONLY the three
    // safety-classification fields against the prior values; cosmetic edits
    // (description, manufacturer, etc.) don't pull a 50.59-class citation.
    const changes: Record<string, { from: unknown; to: unknown }> = {};
    if ("safetyRelated" in patch && patch.safetyRelated !== before.safetyRelated) {
      changes.safetyRelated = { from: before.safetyRelated, to: patch.safetyRelated };
    }
    if ("qaLevel" in patch && patch.qaLevel !== before.qaLevel) {
      changes.qaLevel = { from: before.qaLevel, to: patch.qaLevel };
    }
    if ("hazmat" in patch && patch.hazmat !== before.hazmat) {
      changes.hazmat = { from: before.hazmat, to: patch.hazmat };
    }
    if (Object.keys(changes).length > 0) {
      await logComplianceEvent({
        type: "compliance:config.change",
        projectId,
        entityKind: "part",
        entityId: id,
        summary: `Part ${row.partNumber} re-classified: ${Object.entries(changes).map(([k,v]) => `${k} ${JSON.stringify(v.from)}→${JSON.stringify(v.to)}`).join(", ")}`,
        bundles: ["CONFIG_CHANGE"],
        detail: {
          partNumber: row.partNumber,
          changes,
        },
        req,
      });
    }

    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Parts PATCH]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

/**
 * Delete a part from the catalog. REFUSES if any inventory row holds non-zero
 * stock — destroying accountable stock and its transaction history with a
 * single click is unsafe under ASME NQA-1 / 10 CFR 50 Appendix B records
 * controls. Operator must zero-out (count → 0 with documented reason) before
 * deletion. ?force=true bypasses the check; we record it in the response so
 * the caller knows it was a forced delete.
 */
router.delete("/projects/:projectId/parts/:id", async (req, res) => {
  try {
    const projectId = Number(req.params.projectId);
    const id = Number(req.params.id);
    if (!Number.isFinite(projectId) || !Number.isFinite(id)) return bad(res, "invalid id");
    const force = req.query.force === "true";

    const [stock] = await db.select({
      total: sql<number>`coalesce(sum(${partsInventoryTable.onHand}), 0)`,
      txCount: sql<number>`(select count(*) from ${partsTransactionsTable} where ${partsTransactionsTable.partId} = ${id})::int`,
    }).from(partsInventoryTable).where(eq(partsInventoryTable.partId, id));

    if (!force && Number(stock?.total ?? 0) !== 0) {
      return res.status(409).json({
        error: "has_stock",
        detail: `Part has ${stock.total} on hand across locations. Zero out via count transactions, or call again with ?force=true to delete anyway.`,
        onHand: Number(stock.total),
      });
    }
    if (!force && Number(stock?.txCount ?? 0) > 0) {
      return res.status(409).json({
        error: "has_history",
        detail: `Part has ${stock.txCount} transaction(s) in its audit trail. Call again with ?force=true to delete anyway (this destroys the history).`,
        txCount: Number(stock.txCount),
      });
    }

    // Capture identity BEFORE delete so the audit record carries the
    // human-meaningful part number even after the row is gone.
    const [meta] = await db.select({
      partNumber: partsCatalogTable.partNumber,
      safetyRelated: partsCatalogTable.safetyRelated,
      qaLevel: partsCatalogTable.qaLevel,
    }).from(partsCatalogTable)
      .where(and(eq(partsCatalogTable.id, id), eq(partsCatalogTable.projectId, projectId))).limit(1);
    if (!meta) return res.status(404).json({ error: "not_found" });

    const result = await db.delete(partsCatalogTable)
      .where(and(eq(partsCatalogTable.id, id), eq(partsCatalogTable.projectId, projectId)))
      .returning({ id: partsCatalogTable.id });
    if (result.length === 0) return res.status(404).json({ error: "not_found" });

    // Records-destruction event — even when forced, we preserve the fact of
    // destruction in the audit log. Required by NQA-1 R17 / 10 CFR 50 App B
    // Crit XVII / ISO 9001 §7.5: a record can be destroyed but the
    // destruction itself remains discoverable.
    if (force) {
      await logComplianceEvent({
        type: "compliance:part.delete_forced",
        projectId,
        entityKind: "part",
        entityId: id,
        summary: `Forced delete of part ${meta.partNumber} (had ${stock.total} on hand, ${stock.txCount} historical tx) — audit trail destroyed`,
        bundles: ["RECORDS_DESTROYED"],
        detail: {
          partNumber: meta.partNumber,
          safetyRelated: meta.safetyRelated,
          qaLevel: meta.qaLevel,
          onHandAtDeletion: Number(stock?.total ?? 0),
          txCountAtDeletion: Number(stock?.txCount ?? 0),
        },
        req,
      });
    }

    res.json({ ok: true, forced: force });
  } catch (err: any) {
    console.error("[Parts DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Inventory ───────────────────────────────────────────────────────────────
router.get("/parts/:partId/inventory", async (req, res) => {
  try {
    const partId = Number(req.params.partId);
    if (!Number.isFinite(partId)) return bad(res, "invalid partId");
    const rows = await db.select().from(partsInventoryTable)
      .where(eq(partsInventoryTable.partId, partId));
    res.json(rows);
  } catch (err: any) {
    console.error("[Inventory GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.post("/parts/:partId/inventory", async (req, res) => {
  try {
    const partId = Number(req.params.partId);
    if (!Number.isFinite(partId)) return bad(res, "invalid partId");
    const b = req.body ?? {};
    if (!b.location || typeof b.location !== "string") return bad(res, "location required");
    // Strict numeric validation — onHand cannot start negative.
    const onHand = b.onHand !== undefined ? parseStrictNumber(b.onHand, { min: 0 }) : { ok: true as const, value: 0 };
    if ("error" in onHand) return bad(res, `onHand ${onHand.error}`);
    const minLevel = parseStrictNumber(b.minLevel, { min: 0, allowNull: true });
    if ("error" in minLevel) return bad(res, `minLevel ${minLevel.error}`);
    const maxLevel = parseStrictNumber(b.maxLevel, { min: 0, allowNull: true });
    if ("error" in maxLevel) return bad(res, `maxLevel ${maxLevel.error}`);
    const reorderPoint = parseStrictNumber(b.reorderPoint, { min: 0, allowNull: true });
    if ("error" in reorderPoint) return bad(res, `reorderPoint ${reorderPoint.error}`);
    const [row] = await db.insert(partsInventoryTable).values({
      partId,
      location: b.location,
      binLocation: b.binLocation ?? "",
      onHand: onHand.value ?? 0,
      minLevel: minLevel.value,
      maxLevel: maxLevel.value,
      reorderPoint: reorderPoint.value,
    }).returning();
    res.json({ ok: true, row });
  } catch (err: any) {
    console.error("[Inventory POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// ── Transactions — atomic stock movement ────────────────────────────────────
/**
 * Post a stock transaction. Runs in a single tx:
 *   - receive / return / positive adjust → on_hand += quantity (always allowed)
 *   - issue / negative adjust → on_hand -= quantity, conditional UPDATE that
 *     fails (409) if there isn't enough stock — never silently goes negative
 *   - count → resets on_hand to the supplied quantity (snapshot)
 * Quantity field on the request is always the absolute amount; the sign is
 * derived from txType. Stored signed in qs_parts_transactions for honesty.
 */
router.post("/parts/:partId/transactions", async (req, res) => {
  try {
    const partId = Number(req.params.partId);
    if (!Number.isFinite(partId)) return bad(res, "invalid partId");
    const b = req.body ?? {};
    const txType = String(b.txType ?? "");
    const inventoryId = Number(b.inventoryId);
    const qty = Number(b.quantity);
    const performedBy = String(b.performedBy ?? "");
    if (!VALID_TX.includes(txType)) return bad(res, `txType must be one of ${VALID_TX.join("|")}`);
    if (!Number.isFinite(inventoryId)) return bad(res, "inventoryId required");
    if (!Number.isFinite(qty) || qty < 0) return bad(res, "quantity must be >= 0");
    if (!performedBy) return bad(res, "performedBy required");

    const result = await db.transaction(async (tx) => {
      const [inv] = await tx.select().from(partsInventoryTable).where(eq(partsInventoryTable.id, inventoryId)).limit(1);
      if (!inv) return { kind: "no_inventory" as const };
      if (inv.partId !== partId) return { kind: "wrong_part" as const };

      let signed = 0;
      let newOnHand: number | null = null;
      if (txType === "receive" || txType === "return") {
        signed = qty;
        const [u] = await tx.update(partsInventoryTable)
          .set({ onHand: sql`${partsInventoryTable.onHand} + ${qty}`, updatedAt: new Date() })
          .where(eq(partsInventoryTable.id, inventoryId))
          .returning({ onHand: partsInventoryTable.onHand });
        newOnHand = Number(u.onHand);
      } else if (txType === "issue") {
        signed = -qty;
        const u = await tx.update(partsInventoryTable)
          .set({ onHand: sql`${partsInventoryTable.onHand} - ${qty}`, updatedAt: new Date() })
          .where(and(eq(partsInventoryTable.id, inventoryId), sql`${partsInventoryTable.onHand} >= ${qty}`))
          .returning({ onHand: partsInventoryTable.onHand });
        if (u.length === 0) return { kind: "insufficient" as const, onHand: inv.onHand };
        newOnHand = Number(u[0].onHand);
      } else if (txType === "adjust") {
        // Adjust uses a signed body.delta if present, otherwise qty as positive.
        const delta = b.delta != null ? Number(b.delta) : qty;
        if (!Number.isFinite(delta)) return { kind: "bad_delta" as const };
        signed = delta;
        if (delta < 0) {
          const u = await tx.update(partsInventoryTable)
            .set({ onHand: sql`${partsInventoryTable.onHand} + ${delta}`, updatedAt: new Date() })
            .where(and(eq(partsInventoryTable.id, inventoryId), sql`${partsInventoryTable.onHand} + ${delta} >= 0`))
            .returning({ onHand: partsInventoryTable.onHand });
          if (u.length === 0) return { kind: "insufficient" as const, onHand: inv.onHand };
          newOnHand = Number(u[0].onHand);
        } else {
          const [u] = await tx.update(partsInventoryTable)
            .set({ onHand: sql`${partsInventoryTable.onHand} + ${delta}`, updatedAt: new Date() })
            .where(eq(partsInventoryTable.id, inventoryId))
            .returning({ onHand: partsInventoryTable.onHand });
          newOnHand = Number(u.onHand);
        }
      } else if (txType === "count") {
        // Snapshot. Signed value = newCount - oldOnHand for audit.
        signed = qty - Number(inv.onHand);
        const todayStr = new Date().toISOString().slice(0, 10);
        const [u] = await tx.update(partsInventoryTable)
          .set({ onHand: qty, lastCountDate: todayStr, updatedAt: new Date() })
          .where(eq(partsInventoryTable.id, inventoryId))
          .returning({ onHand: partsInventoryTable.onHand });
        newOnHand = Number(u.onHand);
      }

      const [txRow] = await tx.insert(partsTransactionsTable).values({
        partId, inventoryId, txType, quantity: signed,
        performedBy, notes: b.notes ?? "",
        woId: b.woId != null ? Number(b.woId) : null,
      }).returning();

      return { kind: "ok" as const, tx: txRow, onHandAfter: newOnHand };
    });

    if (result.kind === "no_inventory") return res.status(404).json({ error: "inventory_not_found" });
    if (result.kind === "wrong_part") return res.status(400).json({ error: "inventory_part_mismatch" });
    if (result.kind === "bad_delta") return bad(res, "delta must be a finite number");
    if (result.kind === "insufficient") return res.status(409).json({ error: "insufficient_stock", onHand: result.onHand });

    // Compliance trail — every stock movement on a SAFETY-RELATED, QL-graded,
    // or HAZMAT part is independently auditable. Procurement/material control
    // is governed by 10 CFR 50 App B Crit VII + NQA-1 R7 + 10 CFR 21 (defects)
    // for nuclear-safety parts; HazCom (29 CFR 1910.1200) and DOT shipping
    // papers (49 CFR 172) cover hazmat. Off-cycle adjustments are logged
    // for every part class — the audit trail must explain inventory drift.
    try {
      const [meta] = await db
        .select({
          projectId: partsCatalogTable.projectId,
          partNumber: partsCatalogTable.partNumber,
          safetyRelated: partsCatalogTable.safetyRelated,
          qaLevel: partsCatalogTable.qaLevel,
          hazmat: partsCatalogTable.hazmat,
        })
        .from(partsCatalogTable).where(eq(partsCatalogTable.id, partId)).limit(1);

      const isControlled = meta && (meta.safetyRelated || (meta.qaLevel && meta.qaLevel !== "commercial"));
      const isHazmat = meta?.hazmat === true;
      const shouldLog =
        txType === "adjust" ||
        ((txType === "issue" || txType === "receive" || txType === "return") && (isControlled || isHazmat));

      if (meta && shouldLog) {
        const bundles: ComplianceBundleKey[] = [];
        if (isControlled) bundles.push("PART_SAFETY_RELATED");
        if (isHazmat) bundles.push("PART_HAZMAT");
        // Adjustments without a controlled/hazmat flag still need a citation:
        // the inventory ledger itself is a quality record (NQA-1 R17), and
        // the drift may signal a corrective-action condition (NQA-1 R16).
        if (bundles.length === 0) bundles.push("INVENTORY_LEDGER");

        const eventType =
          txType === "issue" ? "compliance:part.issue"
          : txType === "receive" || txType === "return" ? "compliance:part.receive"
          : "compliance:part.adjust";

        await logComplianceEvent({
          type: eventType as any,
          projectId: meta.projectId,
          entityKind: "part",
          entityId: partId,
          summary: `${txType.toUpperCase()} ${Math.abs(result.tx.quantity)} of ${meta.partNumber}${isControlled ? ` (safety-related${meta.qaLevel !== "commercial" ? `/${meta.qaLevel}` : ""})` : ""}${isHazmat ? " [HAZMAT]" : ""}`,
          bundles,
          performedBy,
          detail: {
            partNumber: meta.partNumber,
            txType,
            quantity: result.tx.quantity,
            onHandAfter: result.onHandAfter,
            inventoryId,
            woId: result.tx.woId ?? null,
            safetyRelated: meta.safetyRelated,
            qaLevel: meta.qaLevel,
            hazmat: meta.hazmat,
            notes: b.notes ?? "",
          },
          req,
        });
      }
    } catch (logErr: any) {
      console.error("[Parts TX compliance-log]", logErr?.message);
    }

    res.json({ ok: true, tx: result.tx, onHandAfter: result.onHandAfter });
  } catch (err: any) {
    console.error("[Parts TX]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

router.get("/parts/:partId/transactions", async (req, res) => {
  try {
    const partId = Number(req.params.partId);
    if (!Number.isFinite(partId)) return bad(res, "invalid partId");
    const rows = await db.select().from(partsTransactionsTable)
      .where(eq(partsTransactionsTable.partId, partId))
      .orderBy(desc(partsTransactionsTable.performedAt))
      .limit(200);
    res.json(rows);
  } catch (err: any) {
    console.error("[Parts TX GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
