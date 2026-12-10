import { Router } from "express";
import { db, auditLogsTable } from "@workspace/db";

const router = Router();

const TOOL_RE = /^[a-z0-9][a-z0-9\-_]{0,79}$/i;
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_WINDOW_MS = 10 * 60 * 1000;
const RATE_MAX = 60;

// Purge stale rate-limit buckets every window to prevent unbounded memory growth
import { backgroundInterval } from "../lib/applicationLifecycle.js";
backgroundInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of rateLimitMap.entries()) {
    if (now > entry.resetAt) rateLimitMap.delete(ip);
  }
}, RATE_WINDOW_MS).unref();

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);
  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_MAX) return false;
  entry.count++;
  return true;
}

router.post("/calc-events", async (req, res) => {
  try {
    const ip = (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim()
      ?? req.socket.remoteAddress
      ?? "unknown";

    if (!checkRateLimit(ip)) {
      return res.status(429).json({ error: "rate_limited" });
    }

    const {
      tool,
      isotope,
      pass,
      ratio,
      result,
      category,
    } = req.body ?? {};

    const toolStr = String(tool ?? "").trim();
    if (!toolStr || !TOOL_RE.test(toolStr)) {
      return res.status(400).json({ error: "invalid_tool" });
    }

    await db.insert(auditLogsTable).values({
      eventType: "calc_result",
      userAgent: req.headers["user-agent"] ?? null,
      ipAddress: ip,
      method: "POST",
      path: `/calc-events/${toolStr}`,
      statusCode: 200,
      metadata: {
        tool: toolStr,
        isotope: isotope ? String(isotope).slice(0, 50) : undefined,
        pass,
        ratio: ratio ? String(ratio).slice(0, 100) : undefined,
        result: result ? String(result).slice(0, 200) : undefined,
        category: category ? String(category).slice(0, 80) : undefined,
      },
    });

    res.json({ ok: true });
  } catch (err: any) {
    console.error("[CalcEvents]", err?.message);
    res.json({ ok: false });
  }
});

export default router;
