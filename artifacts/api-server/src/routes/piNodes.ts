/**
 * Pi Node Registry — /api/pi
 *
 * First-boot registration, heartbeat, and fleet listing for SovereignPi nodes.
 *
 * Routes:
 *   POST /pi/register          — first-boot registration
 *   PUT  /pi/nodes/:nodeId/heartbeat  — update last_seen + IP
 *   GET  /pi/nodes             — list all registered nodes (admin)
 *   GET  /pi/nodes/:nodeId     — single node detail
 */

import { Router, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { fpePiNodes } from "@workspace/db/schema";
import { eq } from "drizzle-orm";
import crypto from "crypto";
import { recordPiFleetHeartbeat } from "./pi-node-status.js";

const router = Router();

function mintCrta(payload: object): string {
  const h = crypto.createHash("sha256").update(JSON.stringify(payload)).digest("hex").slice(0, 12).toUpperCase();
  return `PIREG-CR-${h}`;
}

// ── POST /pi/register — first-boot registration ────────────────────────────────
router.post("/pi/register", async (req: Request, res: Response) => {
  try {
    const { nodeId, hostname, tier, osVersion, arcsId, installedPackIds } = req.body as {
      nodeId?: string;
      hostname?: string;
      tier?: string;
      osVersion?: string;
      arcsId?: string;
      installedPackIds?: string[];
    };

    if (!nodeId) return res.status(400).json({ ok: false, error: "nodeId is required" });

    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
      ?? req.socket.remoteAddress
      ?? null;

    const receipt = mintCrta({ nodeId, hostname, tier, registeredAt: new Date().toISOString() });

    // Upsert: if node already registered, update last seen
    const existing = await db.select().from(fpePiNodes).where(eq(fpePiNodes.nodeId, nodeId)).limit(1);

    if (existing.length > 0) {
      await db.update(fpePiNodes).set({
        lastSeenAt: new Date(),
        ipAddress: ip,
        osVersion: osVersion ?? existing[0].osVersion,
        installedPackIds: installedPackIds ?? existing[0].installedPackIds,
      }).where(eq(fpePiNodes.nodeId, nodeId));
      recordPiFleetHeartbeat({
        id: nodeId,
        name: hostname ?? existing[0].hostname ?? nodeId,
        tier: tier ?? existing[0].tier ?? "home",
        firmwareVersion: osVersion ?? existing[0].osVersion,
      });
      return res.json({
        ok: true,
        nodeId,
        registered: false,
        message: "Node already registered — last_seen updated",
        receipt,
      });
    }

    await db.insert(fpePiNodes).values({
      nodeId,
      hostname: hostname ?? null,
      tier: tier ?? "home",
      installedPackIds: installedPackIds ?? [],
      arcsId: arcsId ?? null,
      firstBootAt: new Date(),
      lastSeenAt: new Date(),
      ipAddress: ip,
      osVersion: osVersion ?? null,
      crtaReceipt: receipt,
    });
    recordPiFleetHeartbeat({
      id: nodeId,
      name: hostname ?? nodeId,
      tier: tier ?? "home",
      firmwareVersion: osVersion,
    });

    res.json({
      ok: true,
      nodeId,
      registered: true,
      receipt,
      message: `Node ${nodeId} registered successfully`,
    });
  } catch (err) {
    console.error("[pi-nodes] register error:", err);
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── PUT /pi/nodes/:nodeId/heartbeat ───────────────────────────────────────────
router.put("/pi/nodes/:nodeId/heartbeat", async (req: Request, res: Response) => {
  const nodeId = String(req.params.nodeId);
  const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
    ?? req.socket.remoteAddress ?? null;
  try {
    await db.update(fpePiNodes).set({ lastSeenAt: new Date(), ipAddress: ip })
      .where(eq(fpePiNodes.nodeId, nodeId));
    recordPiFleetHeartbeat({ id: nodeId });
    res.json({ ok: true, nodeId, ts: new Date().toISOString() });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── GET /pi/nodes — fleet listing ─────────────────────────────────────────────
router.get("/pi/nodes", async (_req: Request, res: Response) => {
  try {
    const nodes = await db.select().from(fpePiNodes).orderBy(fpePiNodes.lastSeenAt);
    res.json({ ok: true, nodes, count: nodes.length });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

// ── GET /pi/nodes/:nodeId ─────────────────────────────────────────────────────
router.get("/pi/nodes/:nodeId", async (req: Request, res: Response) => {
  const nodeId = String(req.params.nodeId);
  try {
    const [node] = await db.select().from(fpePiNodes).where(eq(fpePiNodes.nodeId, nodeId)).limit(1);
    if (!node) return res.status(404).json({ ok: false, error: "Node not found" });
    res.json({ ok: true, node });
  } catch (err) {
    res.status(500).json({ ok: false, error: String(err) });
  }
});

export default router;
