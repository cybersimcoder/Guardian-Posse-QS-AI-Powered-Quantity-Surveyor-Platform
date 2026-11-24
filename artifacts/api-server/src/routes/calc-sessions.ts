import { Router } from "express";
import { db, auditLogsTable } from "@workspace/db";
import { calcSessionsTable, projectsTable } from "@workspace/db/schema";
import { eq, desc, and } from "drizzle-orm";
import { getUserEmail, isAdmin, requireAuth } from "../middleware/security.js";
import { canonical, domainHash, emitGovernedTrainingEvent, sha256, type NumericBucket } from "../services/governedTrainingBridge.js";

const router = Router();

// ── In-memory rate limiter (10 saves per IP per 5 min) ───────────────────────
const RATE_WINDOW_MS = 5 * 60 * 1000;
const RATE_LIMIT = 10;
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const TOOL_RE = /^[a-z0-9][a-z0-9_-]{0,79}$/i;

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

function sizeBucket(value: unknown): NumericBucket {
  const size = value && typeof value === "object"
    ? (Array.isArray(value) ? value.length : Object.keys(value as Record<string, unknown>).length)
    : 0;
  if (size === 0) return "zero";
  if (size === 1) return "one";
  if (size <= 10) return "two-to-ten";
  if (size <= 100) return "eleven-to-one-hundred";
  return "over-one-hundred";
}

/** Hash-only representation of a persisted calculator run; no user content leaves this boundary. */
export function governedCalculationHashes(sessionId: number, projectId: number, tool: string, inputs: unknown, outputs: unknown) {
  return {
    runHash: domainHash("governed-training/calculation-run/v1", `calc-session:${sessionId}`),
    inputHash: sha256(canonical(inputs ?? {})),
    outputHash: sha256(canonical(outputs ?? {})),
    contextHash: domainHash("governed-training/calculation-context/v1", `guardian-qs:${projectId}:${tool}`),
    correlationHash: domainHash("governed-training/calculation-project/v1", String(projectId)),
    inputSizeBucket: sizeBucket(inputs),
    outputSizeBucket: sizeBucket(outputs),
  };
}

export function governedCalculationIdempotencyKey(sessionId: number): string {
  return domainHash("governed-training/calc-session-idempotency/v1", String(sessionId));
}

async function recordEmissionFailure(): Promise<void> {
  try {
    await db.insert(auditLogsTable).values({
      eventType: "governed_training_emission_failed",
      method: "POST",
      path: "/calc-sessions",
      statusCode: 503,
      // Deliberately fixed, bounded fields: no actor, IP, calculator input,
      // output, project name, or other customer content is copied to this audit.
      metadata: { component: "calc-session", disposition: "ledger-unavailable" },
    });
  } catch {
    // A database outage can prevent both the ledger and its audit record. Do
    // not roll back a successful saved calculation; retain a safe server log.
    console.error("[CalcSessions] governed training emission failed; audit write unavailable");
  }
}

async function requireProjectAccess(projectId: number, email: string): Promise<boolean> {
  const [project] = await db.select({
    ownerEmail: projectsTable.ownerEmail,
  }).from(projectsTable).where(eq(projectsTable.id, projectId)).limit(1);
  return !!project && (isAdmin(email) || project.ownerEmail === email);
}

// Cleanup stale buckets periodically
import { backgroundInterval } from "../lib/applicationLifecycle.js";
backgroundInterval(() => {
  const now = Date.now();
  for (const [k, b] of rateBuckets.entries()) {
    if (now > b.resetAt) rateBuckets.delete(k);
  }
}, RATE_WINDOW_MS);

// POST /calc-sessions — save a calculator result linked to a project
router.post("/calc-sessions", requireAuth, async (req, res) => {
  try {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket.remoteAddress ?? "unknown";
    if (!checkRateLimit(ip)) {
      return res.status(429).json({ error: "rate_limit_exceeded", message: "Too many saves — try again in a few minutes." });
    }

    const {
      projectId,
      tool,
      toolLabel,
      sessionLabel,
      inputs,
      outputs,
    } = req.body ?? {};

    if (typeof tool !== "string" || !TOOL_RE.test(tool)) return res.status(400).json({ error: "invalid_tool" });
    if (!projectId) return res.status(400).json({ error: "missing_projectId" });
    const verifiedEmail = (req as any).verifiedEmail as string;
    if (!await requireProjectAccess(Number(projectId), verifiedEmail)) {
      return res.status(403).json({ error: "forbidden" });
    }

    const hash = `S144-CS-${Date.now().toString(16).toUpperCase()}`;

    const [row] = await db
      .insert(calcSessionsTable)
      .values({
        projectId:     Number(projectId),
        userEmail:     verifiedEmail,
        tool,
        toolLabel:     toolLabel ?? null,
        sessionLabel:  sessionLabel ?? null,
        inputs:        inputs ?? {},
        outputs:       outputs ?? {},
        sovereignHash: hash,
      })
      .returning();

    // The database insert is the durable action boundary. Emit only after it
    // succeeds and only from authenticated server-side execution.
    let governedTraining = "recorded";
    try {
      const hashes = governedCalculationHashes(row.id, Number(projectId), tool, inputs, outputs);
      await emitGovernedTrainingEvent({
        eventClass: "usage.completed",
        tenantId: `guardian-qs-project:${projectId}`,
        actorId: verifiedEmail,
        idempotencyKey: governedCalculationIdempotencyKey(row.id),
        toolId: `kojie-tools/${tool}`,
        toolVersion: "v1",
        ...hashes,
        outcome: "success",
      });
    } catch {
      governedTraining = "unavailable";
      await recordEmissionFailure();
    }

    res.json({ ok: true, id: row.id, sovereignHash: hash, governedTraining });
  } catch (err: any) {
    console.error("[CalcSessions POST]", err?.message);
    res.status(500).json({ error: "internal_error" });
  }
});

// GET /calc-sessions?projectId=xxx — list saved calcs for a project
router.get("/calc-sessions", requireAuth, async (req, res) => {
  try {
    const { projectId } = req.query;

    if (!projectId) return res.status(400).json({ error: "missing_projectId" });
    const verifiedEmail = (req as any).verifiedEmail as string;
    if (!await requireProjectAccess(Number(projectId), verifiedEmail)) return res.status(403).json({ error: "forbidden" });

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
router.delete("/calc-sessions/:id", requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (isNaN(id)) return res.status(400).json({ error: "invalid_id" });

    const { projectId } = req.query;
    if (!projectId) return res.status(400).json({ error: "missing_projectId" });
    const verifiedEmail = (req as any).verifiedEmail as string;
    if (!await requireProjectAccess(Number(projectId), verifiedEmail)) return res.status(403).json({ error: "forbidden" });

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
