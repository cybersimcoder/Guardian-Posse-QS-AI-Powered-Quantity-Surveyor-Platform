/**
 * Convention Trip Tracker — Guardian Posse CRM Bridge
 *
 * Every booth interaction is:
 *   1. SpiderClaw AI Governor scored (interest classification + posture score)
 *   2. Nucleus-encoded (payload hash via SHA-256 — codec-agnostic offline safe)
 *   3. CRTA-chained (each receipt links to the previous via SHA-256 hash chain)
 *
 * Routes:
 *   GET  /api/convention/trips                   — list trips
 *   POST /api/convention/trips                   — create trip
 *   GET  /api/convention/trips/:id               — trip detail + stats
 *   GET  /api/convention/trips/:id/interactions  — interaction log
 *   POST /api/convention/trips/:id/interactions  — log new interaction
 *   GET  /api/convention/trips/:id/chain         — receipt chain
 *   POST /api/convention/bootstrap               — seed/correct ETEBA Oct 2026 metadata (idempotent)
 */

import { Router } from "express";
import { db } from "@workspace/db";
import {
  conventionTrips,
  conventionInteractions,
  conventionContactLinks,
  type NewConventionTrip,
  type NewConventionInteraction,
} from "@workspace/db/schema";
import { eq, desc, count, sql } from "drizzle-orm";
import { createId } from "@paralleldrive/cuid2";
import crypto from "crypto";
import { ETEBA_TRIP, etebaCorrection } from "../services/etebaConference.js";
import { getUserEmail, requireAuth } from "../middleware/security.js";
import { syncConventionContact, resolveConventionContact } from "../services/conventionCrmContact.js";
import { CONVENTION_CONTACT_LINK_DDL } from "../services/conventionContactLinkSchema.js";
import { crmTagsInput } from "../services/crmTags.js";
import { z } from "zod/v4";

const router = Router();

// ── Helpers ──────────────────────────────────────────────────────────────────

function sha256(data: string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

/**
 * SpiderClaw AI Governor — local scoring logic.
 * Scores an attendee interaction 0–100 and classifies the lead.
 * No external call required — deterministic from the interaction fields.
 * GP-#1776–#1785 (FAM-PTH Pen Testing Hub) parent pattern.
 */
function spiderclawScore(input: {
  interactionType: string;
  attendeeOrg?: string | null;
  attendeeRole?: string | null;
  interestAreas?: string | null;
  notes?: string | null;
}): { score: number; classification: string } {
  let score = 40; // base

  // Interaction type weight
  const typeWeights: Record<string, number> = {
    demo: 25,
    meeting: 20,
    lead: 15,
    contact: 8,
    keynote: 10,
  };
  score += typeWeights[input.interactionType] ?? 5;

  // Org signals
  const org = (input.attendeeOrg ?? "").toLowerCase();
  if (/doe|department of energy|lab|national laboratory|inl|snl|ornl|pnnl|lanl/.test(org)) score += 15;
  if (/dod|defense|army|navy|airforce|usaf|marines|pentagon|darpa/.test(org)) score += 12;
  if (/nrc|nuclear regulatory|epa|ferc/.test(org)) score += 10;
  if (/utility|grid|iso|pjm|ercot|miso/.test(org)) score += 8;
  if (/contractor|integrator|prime|systems/.test(org)) score += 5;

  // Role signals
  const role = (input.attendeeRole ?? "").toLowerCase();
  if (/ciso|cto|ceo|vp|director|chief/.test(role)) score += 10;
  if (/engineer|architect|analyst|scientist/.test(role)) score += 6;
  if (/manager|lead|senior/.test(role)) score += 4;

  // Interest breadth
  const interests = (input.interestAreas ?? "").split(",").filter(Boolean);
  score += Math.min(interests.length * 3, 12);

  // Notes quality signal
  if ((input.notes ?? "").length > 80) score += 5;

  score = Math.min(100, Math.max(0, score));

  let classification: string;
  if (score >= 80) classification = "hot";
  else if (score >= 62) classification = "warm";
  else if (score >= 45) classification = "cold";
  else if (org.includes("partner") || org.includes("integrator")) classification = "partner";
  else classification = "agency";

  return { score, classification };
}

/**
 * Nucleus-encode: produce a deterministic payload hash.
 * Mirrors what the Nucleus codec would encode — SHA-256 over canonical JSON.
 * Receipt ID is a CUID for traceability.
 */
function nucleusEncode(payload: object): { receiptId: string; payloadHash: string } {
  const canonical = JSON.stringify(payload, Object.keys(payload).sort());
  const payloadHash = sha256(canonical);
  const receiptId = `NUC-${createId().toUpperCase().slice(0, 16)}`;
  return { receiptId, payloadHash };
}

/**
 * Build a CRTA receipt hash linking this record to the previous one.
 * chain = SHA-256(prevHash | id | ts | payloadHash)
 */
function buildCrtaHash(prevHash: string | null, id: string, ts: string, payloadHash: string): string {
  return sha256(`${prevHash ?? "GENESIS"}|${id}|${ts}|${payloadHash}`);
}

// ── Ensure tables exist (graceful degradation if not yet migrated) ────────────
async function tablesExist(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1 FROM convention_trips LIMIT 1`);
    return true;
  } catch {
    return false;
  }
}

async function ensureTables(): Promise<void> {
  await db.execute(sql.raw(CONVENTION_CONTACT_LINK_DDL));
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS convention_trips (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      venue TEXT NOT NULL,
      city TEXT NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      booth_number TEXT,
      description TEXT,
      status TEXT NOT NULL DEFAULT 'upcoming',
      crta_receipt_hash TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
  await db.execute(sql`
    CREATE TABLE IF NOT EXISTS convention_interactions (
      id TEXT PRIMARY KEY,
      trip_id TEXT NOT NULL,
      interaction_type TEXT NOT NULL,
      attendee_name TEXT,
      attendee_org TEXT,
      attendee_role TEXT,
      attendee_email TEXT,
      attendee_phone TEXT,
      interest_areas TEXT,
      demo_page_shown TEXT,
      notes TEXT,
      governor_score INTEGER,
      governor_classification TEXT,
      nucleus_receipt_id TEXT,
      nucleus_payload_hash TEXT,
      crta_receipt_hash TEXT,
      chain_position INTEGER,
      ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);
}

// ── Bootstrap ─────────────────────────────────────────────────────────────────
router.post("/bootstrap", async (req, res) => {
  try {
    await ensureTables();

    const existing = await db
      .select()
      .from(conventionTrips)
      .where(eq(conventionTrips.id, ETEBA_TRIP.id))
      .limit(1);

    if (existing.length === 0) {
      const hash = sha256(`GENESIS|${ETEBA_TRIP.id}|${new Date().toISOString()}`);
      const [trip] = await db.insert(conventionTrips).values({ ...ETEBA_TRIP, crtaReceiptHash: hash }).returning();
      return res.json({ ok: true, seeded: true, trip });
    }
    const correction = etebaCorrection(existing[0]);
    if (Object.keys(correction).length) {
      const [trip] = await db.update(conventionTrips)
        .set({ ...correction, updatedAt: new Date() })
        .where(eq(conventionTrips.id, ETEBA_TRIP.id)).returning();
      return res.json({ ok: true, seeded: false, updated: true, trip });
    }
    return res.json({ ok: true, seeded: false, trip: existing[0] });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── List trips ────────────────────────────────────────────────────────────────
router.get("/trips", async (_req, res) => {
  try {
    await ensureTables();
    const trips = await db.select().from(conventionTrips).orderBy(desc(conventionTrips.startDate));
    return res.json(trips);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Create trip ───────────────────────────────────────────────────────────────
router.post("/trips", async (req, res) => {
  const { name, venue, city, startDate, endDate, boothNumber, description } = req.body;
  if (!name || !venue || !city || !startDate || !endDate) {
    return res.status(400).json({ error: "name, venue, city, startDate, endDate required" });
  }
  try {
    await ensureTables();
    const id = createId();
    const hash = sha256(`GENESIS|${id}|${new Date().toISOString()}`);
    const [trip] = await db
      .insert(conventionTrips)
      .values({ id, name, venue, city, startDate, endDate, boothNumber, description, crtaReceiptHash: hash })
      .returning();
    return res.json(trip);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Trip detail + stats ───────────────────────────────────────────────────────
router.get("/trips/:id", async (req, res) => {
  try {
    await ensureTables();
    const [trip] = await db
      .select()
      .from(conventionTrips)
      .where(eq(conventionTrips.id, req.params.id))
      .limit(1);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    const rows = await db
      .select()
      .from(conventionInteractions)
      .where(eq(conventionInteractions.tripId, req.params.id));

    const stats = {
      total: rows.length,
      demos: rows.filter(r => r.interactionType === "demo").length,
      leads: rows.filter(r => r.interactionType === "lead").length,
      meetings: rows.filter(r => r.interactionType === "meeting").length,
      contacts: rows.filter(r => r.interactionType === "contact").length,
      hot: rows.filter(r => r.governorClassification === "hot").length,
      warm: rows.filter(r => r.governorClassification === "warm").length,
      avgScore: rows.length
        ? Math.round(rows.reduce((a, r) => a + (r.governorScore ?? 0), 0) / rows.length)
        : 0,
      receiptsIssued: rows.filter(r => !!r.crtaReceiptHash).length,
    };

    return res.json({ trip, stats });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Interaction log ───────────────────────────────────────────────────────────
router.get("/interactions/:id/contact", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const interactionId = req.params.id;
  if (typeof interactionId !== "string" || !interactionId || interactionId.length > 200)
    return res.status(400).json({ error: "Invalid convention entry ID." });
  try {
    await ensureTables();
    const [interaction] = await db.select().from(conventionInteractions).where(eq(conventionInteractions.id, interactionId));
    if (!interaction) return res.status(404).json({ error: "Convention entry not found." });
    return res.json(await resolveConventionContact(db, interaction));
  } catch {
    return res.status(503).json({ error: "The shared contact could not be loaded. No link or tags were changed." });
  }
});
router.post("/interactions/:id/contact", requireAuth, async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const interactionId = req.params.id;
  if (typeof interactionId !== "string" || !interactionId || interactionId.length > 200)
    return res.status(400).json({ error: "Invalid convention entry ID." });
  const actor = getUserEmail(req);
  if (!actor) return res.status(401).json({ error: "Sign in before linking a contact." });
  try {
    await ensureTables();
    const result = await db.transaction(async tx => {
      const [interaction] = await tx.select().from(conventionInteractions).where(eq(conventionInteractions.id, interactionId));
      if (!interaction) return null;
      const [trip] = await tx.select().from(conventionTrips).where(eq(conventionTrips.id, interaction.tripId));
      if (!trip) return null;
      await syncConventionContact(tx, interaction, trip.name, actor);
      return resolveConventionContact(tx, interaction);
    });
    if (!result) return res.status(404).json({ error: "Convention entry or trip not found." });
    if (result.status !== "linked") return res.status(409).json({ error: "A unique named contact could not be linked. Review this entry before changing tags.", ...result });
    return res.json(result);
  } catch {
    return res.status(503).json({ error: "The contact link could not be saved. No partial link was committed." });
  }
});
router.get("/trips/:id/interactions", async (req, res) => {
  try {
    await ensureTables();
    const rows = await db
      .select()
      .from(conventionInteractions)
      .where(eq(conventionInteractions.tripId, req.params.id))
      .orderBy(desc(conventionInteractions.ts));
    return res.json(rows);
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

// ── Log interaction (SpiderClaw + Nucleus + CRTA) ─────────────────────────────
router.post("/trips/:id/interactions", requireAuth, async (req, res) => {
  const tripId = req.params.id;
  if (typeof tripId !== "string") return res.status(400).json({ error: "Invalid trip ID" });
  const tagInput = crmTagsInput.optional().safeParse(req.body.tags);
  if (!tagInput.success) return res.status(400).json({ error: "Choose up to 50 nonblank tags, each at most 200 characters." });
  const {
    interactionType = "contact",
    attendeeName,
    attendeeOrg,
    attendeeRole,
    attendeeEmail,
    attendeePhone,
    interestAreas,  // comma-separated string
    demoPageShown,
    notes,
  } = req.body;

  if (attendeePhone != null && (typeof attendeePhone !== "string" || attendeePhone.length > 80))
    return res.status(400).json({ error: "Phone number must be text up to 80 characters." });
  for (const value of [attendeeName, attendeeOrg, attendeeRole, attendeeEmail, interestAreas, notes]) {
    if (value != null && (typeof value !== "string" || value.length > 10000))
      return res.status(400).json({ error: "Attendee fields must be text up to 10,000 characters." });
  }
  const actor = getUserEmail(req);
  if (!actor) return res.status(401).json({ error: "Sign in before saving convention contacts." });

  try {
    await ensureTables();

    const [trip] = await db
      .select()
      .from(conventionTrips)
      .where(eq(conventionTrips.id, tripId))
      .limit(1);
    if (!trip) return res.status(404).json({ error: "Trip not found" });

    // 1. SpiderClaw AI Governor score
    const { score, classification } = spiderclawScore({
      interactionType,
      attendeeOrg,
      attendeeRole,
      interestAreas,
      notes,
    });

    // 2. Nucleus encode
    const nucleusPayload = {
      tripId: req.params.id,
      interactionType,
      attendeeName,
      attendeeOrg,
      attendeeRole,
      interestAreas,
      governorScore: score,
      ts: new Date().toISOString(),
    };
    const { receiptId, payloadHash } = nucleusEncode(nucleusPayload);

    // 3. Chain position + CRTA hash (link to latest interaction)
    const result = await db.transaction(async tx => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${tripId}))`);
    const latest = await tx
      .select()
      .from(conventionInteractions)
      .where(eq(conventionInteractions.tripId, tripId))
      .orderBy(desc(conventionInteractions.chainPosition))
      .limit(1);

    const chainPosition = (latest[0]?.chainPosition ?? 0) + 1;
    const prevHash = latest[0]?.crtaReceiptHash ?? null;
    const id = createId();
    const ts = new Date().toISOString();
    const crtaReceiptHash = buildCrtaHash(prevHash, id, ts, payloadHash);

    // 4. Persist
    const [interaction] = await tx
      .insert(conventionInteractions)
      .values({
        id,
        tripId: req.params.id,
        interactionType,
        attendeeName,
        attendeeOrg,
        attendeeRole,
        attendeeEmail,
        attendeePhone: attendeePhone?.trim() || null,
        interestAreas,
        demoPageShown,
        notes,
        governorScore: score,
        governorClassification: classification,
        nucleusReceiptId: receiptId,
        nucleusPayloadHash: payloadHash,
        crtaReceiptHash,
        chainPosition,
        ts: new Date(ts),
      } as NewConventionInteraction)
      .returning();

    const crmContact = await syncConventionContact(tx, interaction, trip.name, actor, tagInput.data);
    return { interaction, crmContact, chainPosition, crtaReceiptHash, prevHash };
    });
    return res.json({
      ok: true,
      interaction: result.interaction,
      crmContact: result.crmContact,
      governor: { score, classification },
      nucleus: { receiptId, payloadHash },
      chain: { position: result.chainPosition, hash: result.crtaReceiptHash, prevHash: result.prevHash },
    });
  } catch (err: any) {
    if (err instanceof z.ZodError) return res.status(400).json({ error: "The combined contact tags exceed the 50-tag limit. No interaction or contact changes were saved." });
    return res.status(500).json({ error: "The interaction and Contacts update could not be saved. Neither change was committed. Please retry." });
  }
});

router.get("/unlinked-summary", requireAuth, async (_req, res) => {
  try {
    await ensureTables();
    const rows = await db.select({
      id: conventionInteractions.id,
      attendeeName: conventionInteractions.attendeeName,
    }).from(conventionInteractions);
    const links = await db.select({
      interactionId: conventionContactLinks.interactionId,
    }).from(conventionContactLinks);
    const linkedSet = new Set(links.map(l => l.interactionId));
    const named = rows.filter(r => typeof r.attendeeName === "string" && r.attendeeName.trim().length > 0);
    const linkedCount = named.filter(r => linkedSet.has(r.id)).length;
    return res.json({
      totalNamed: named.length,
      linkedCount,
      unlinkedCount: named.length - linkedCount,
    });
  } catch {
    return res.status(500).json({ error: "Unable to read convention contact sync status." });
  }
});

router.post("/sync-all-contacts", requireAuth, async (req, res) => {
  const actor = getUserEmail(req);
  if (!actor) return res.status(401).json({ error: "Sign in before syncing contacts." });
  try {
    await ensureTables();
    const result = await db.transaction(async tx => {
      const trips = await tx.select().from(conventionTrips);
      const summary: Record<string, number> = { created: 0, updated: 0, unchanged: 0, skipped: 0, needs_review: 0 };
      let totalRows = 0;
      for (const trip of trips) {
        const rows = await tx.select().from(conventionInteractions)
          .where(eq(conventionInteractions.tripId, trip.id))
          .orderBy(conventionInteractions.chainPosition)
          .limit(1001);
        if (rows.length > 1000) throw new Error("Batch limit exceeded");
        totalRows += rows.length;
        for (const row of rows) {
          const contact = await syncConventionContact(tx, row, trip.name, actor);
          summary[contact.status]++;
        }
      }
      return { ok: true, tripsProcessed: trips.length, interactionsProcessed: totalRows, summary };
    });
    return res.json(result);
  } catch {
    return res.status(500).json({ error: "Saved convention contacts could not be synced. No partial sync was committed." });
  }
});

router.post("/trips/:id/sync-contacts", requireAuth, async (req, res) => {
  const tripId = req.params.id;
  if (typeof tripId !== "string") return res.status(400).json({ error: "Invalid trip ID" });
  const actor = getUserEmail(req);
  if (!actor) return res.status(401).json({ error: "Sign in before syncing contacts." });
  try {
    const result = await db.transaction(async tx => {
      const [trip] = await tx.select().from(conventionTrips).where(eq(conventionTrips.id, tripId)).limit(1);
      if (!trip) return null;
      const rows = await tx.select().from(conventionInteractions)
        .where(eq(conventionInteractions.tripId, trip.id)).orderBy(conventionInteractions.chainPosition).limit(1001);
      if (rows.length > 1000) throw new Error("Batch limit exceeded");
      const summary: Record<string, number> = { created: 0, updated: 0, unchanged: 0, skipped: 0, needs_review: 0 };
      for (const row of rows) {
        const contact = await syncConventionContact(tx, row, trip.name, actor);
        summary[contact.status]++;
      }
      return { ok: true, summary };
    });
    if (!result) return res.status(404).json({ error: "Trip not found" });
    return res.json(result);
  } catch {
    return res.status(500).json({ error: "Saved contacts could not be synced. No partial sync was committed." });
  }
});

// ── Receipt chain ─────────────────────────────────────────────────────────────
router.get("/trips/:id/chain", async (req, res) => {
  try {
    await ensureTables();
    const rows = await db
      .select()
      .from(conventionInteractions)
      .where(eq(conventionInteractions.tripId, req.params.id))
      .orderBy(conventionInteractions.chainPosition);

    const chain = rows.map(r => ({
      position: r.chainPosition,
      id: r.id,
      interactionType: r.interactionType,
      attendeeName: r.attendeeName,
      attendeeOrg: r.attendeeOrg,
      governorScore: r.governorScore,
      governorClassification: r.governorClassification,
      nucleusReceiptId: r.nucleusReceiptId,
      nucleusPayloadHash: r.nucleusPayloadHash,
      crtaReceiptHash: r.crtaReceiptHash,
      ts: r.ts,
    }));

    return res.json({ tripId: req.params.id, length: chain.length, chain });
  } catch (err: any) {
    return res.status(500).json({ error: err.message });
  }
});

export default router;
