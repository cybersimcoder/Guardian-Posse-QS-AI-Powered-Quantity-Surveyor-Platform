import { Router } from "express";
import { db, auditLogsTable } from "@workspace/db";

const router = Router();

router.post("/calc-events", async (req, res) => {
  try {
    const {
      tool,
      isotope,
      pass,
      ratio,
      result,
      category,
    } = req.body ?? {};

    if (!tool) return res.status(400).json({ error: "missing_tool" });

    await db.insert(auditLogsTable).values({
      eventType: "calc_result",
      userAgent: req.headers["user-agent"] ?? null,
      ipAddress: (req.headers["x-forwarded-for"] as string)?.split(",")[0]?.trim() ?? req.socket.remoteAddress ?? null,
      method: "POST",
      path: `/calc-events/${tool}`,
      statusCode: 200,
      metadata: { tool, isotope, pass, ratio, result, category },
    });

    res.json({ ok: true });
  } catch (err: any) {
    console.error("[CalcEvents]", err?.message);
    res.json({ ok: false });
  }
});

export default router;
