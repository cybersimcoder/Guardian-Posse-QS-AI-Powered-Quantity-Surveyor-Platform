import { Router } from "express";
import { db } from "@workspace/db";
import { calcSessionsTable } from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";

const router = Router();

// ── In-memory rate limiter (10 saves per IP per 5 min) ───────────────────────
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT = 10;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const bucket = rateBuckets.get(ip);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (bucket.count >= RATE_LIMIT) return false;
  bucket.count++;
  return true;
}

// Cleanup stale buckets periodically
setInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (now > b.resetAt) rateBuckets.delete(k);
  }
}, RATE_WINDOW_MS);

// POST /calc-sessions — save a calculator result linked to a project
router.post("/calc-sessions", async (req, res) => {
  try {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket.remoteAddress ?? "unknown";
    if (!checkRateLimit(ip)) {
      return res.status(429).json({ error: "rate_limit_exceeded", message: "Too many saves — try again in a few minutes." });
    }

    const {
      projectId,
      userEmail,
      tool,
      toolLabel,
      sessionLabel,
      inputs,
      outputs,
    } = req.body ?? {};

    if (!tool) return res.status(400).json({ error: "missing_tool" });
    if (!projectId) return res.status(400).json({ error: "missing_projectId" });

    const hash = `S144-CS-${Date.now().toString(16).toUpperCase()}`;

    const [row] = await db
      .insert(calcSessionsTable)
      .values({
        projectId:     Number(projectId),
        userEmail:     userEmail ?? null,
        tool,
        toolLabel:     toolLabel ?? null,
        sessionLabel:  sessionLabel ?? null,
        inputs:        inputs ?? {},
        outputs:       outputs ?? {},
        sovereignHash: hash,
      })
      .returning();

    res.json({ ok: true, id: row.id, sovereignHash: hash });
  } catch (err: any) {
    console.error("[CalcSessions POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// GET /calc-sessions?projectId=xxx — list saved calcs for a project
router.get("/calc-sessions", async (req, res) => {
  try {
    const { projectId } = req.query;

    if (!projectId) return res.status(400).json({ error: "missing_projectId" });

    const rows = await db
      .select()
      .from(calcSessionsTable)
      .where(eq(calcSessionsTable.projectId, Number(projectId)))
      .orderBy(desc(calcSessionsTable.createdAt))
      .limit(50);

    res.json(rows);
  } catch (err: any) {
    console.error("[CalcSessions GET]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// DELETE /calc-sessions/:id?projectId=xxx — remove a saved calc (ownership required)
router.delete("/calc-sessions/:id", async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "invalid_id" });

    const { projectId } = req.query;
    if (!projectId) return res.status(400).json({ error: "missing_projectId" });

    const [existing] = await db
      .select({ id: calcSessionsTable.id, projectId: calcSessionsTable.projectId })
      .from(calcSessionsTable)
      .where(eq(calcSessionsTable.id, id))
      .limit(1);

    if (!existing) return res.status(404).json({ error: "not_found" });
    if (existing.projectId !== Number(projectId)) return res.status(403).json({ error: "forbidden" });

    await db.delete(calcSessionsTable).where(
      and(eq(calcSessionsTable.id, id), eq(calcSessionsTable.projectId, Number(projectId)))
    );
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[CalcSessions DELETE]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

export default router;
