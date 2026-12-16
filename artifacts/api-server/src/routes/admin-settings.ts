// ─────────────────────────────────────────────────────────────────────────────
//  Admin-facing platform settings — currently just the local-model wait time.
//
//  Every AI route reads its local-model timeout budget through
//  `resolveLocalTimeoutMs()` in `lib/localAiConfig.ts`, which previously only
//  had one knob: the `AI_LOCAL_TIMEOUT_MS` env var (requires editing server
//  config + a restart). This route lets an admin view/update that value from
//  the in-app settings screen instead — stored in `platform_settings` under a
//  sentinel "global" owner (not a real user email), read fresh (via a short
//  TTL cache) by every route on the next request, no restart required.
// ─────────────────────────────────────────────────────────────────────────────

import { Router, type IRouter } from "express";
import { db, platformSettingsTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import { requireAuth, requireAdmin, requireActionToken } from "../middleware/security.js";
import {
  GLOBAL_SETTINGS_OWNER,
  AI_LOCAL_TIMEOUT_SETTING_KEY,
  refreshLocalTimeoutOverrideNow,
} from "../lib/localAiConfig.js";

const router: IRouter = Router();

router.use("/admin/settings", requireAuth, requireAdmin);

const MIN_TIMEOUT_MS = 1_000;
const MAX_TIMEOUT_MS = 30 * 60_000; // 30 minutes — generous ceiling for slow local hardware

// GET /api/admin/settings/ai-timeout — current effective value + where it came from
router.get("/admin/settings/ai-timeout", async (_req, res) => {
  try {
    const dbValue = await refreshLocalTimeoutOverrideNow();
    const envValue = Number(process.env.AI_LOCAL_TIMEOUT_MS);
    const envDefault = Number.isFinite(envValue) && envValue > 0 ? envValue : null;
    return res.json({
      valueMs: dbValue,
      source: dbValue !== null ? "admin" : envDefault !== null ? "env" : "route_default",
      envDefaultMs: envDefault,
    });
  } catch (err) {
    console.error("[admin-settings] Failed to read ai-timeout setting:", err);
    return res.status(500).json({ error: "Failed to read setting" });
  }
});

// POST /api/admin/settings/ai-timeout — set or clear the override
// Requires: session JWT (requireAuth + requireAdmin) AND a short-lived
// action token (requireActionToken) issued via /api/admin/otp/action-verify.
// This second factor protects the write against stolen session JWTs.
// body: { valueMs: number | null }  (null / omitted clears the override,
// falling back to AI_LOCAL_TIMEOUT_MS / each route's own default)
router.post("/admin/settings/ai-timeout", requireActionToken("update_ai_timeout"), async (req, res) => {
  const { valueMs } = req.body as { valueMs?: number | null };

  if (valueMs !== null && valueMs !== undefined) {
    if (typeof valueMs !== "number" || !Number.isFinite(valueMs)) {
      return res.status(400).json({ error: "valueMs must be a finite number or null" });
    }
    if (valueMs < MIN_TIMEOUT_MS || valueMs > MAX_TIMEOUT_MS) {
      return res.status(400).json({
        error: `valueMs must be between ${MIN_TIMEOUT_MS} and ${MAX_TIMEOUT_MS}`,
      });
    }
  }

  try {
    const existing = await db
      .select({ id: platformSettingsTable.id })
      .from(platformSettingsTable)
      .where(and(
        eq(platformSettingsTable.userEmail, GLOBAL_SETTINGS_OWNER),
        eq(platformSettingsTable.key, AI_LOCAL_TIMEOUT_SETTING_KEY),
      ))
      .limit(1);

    const stored = valueMs === null || valueMs === undefined ? null : String(Math.round(valueMs));

    if (existing.length > 0) {
      await db
        .update(platformSettingsTable)
        .set({ value: stored, updatedAt: new Date() })
        .where(and(
          eq(platformSettingsTable.userEmail, GLOBAL_SETTINGS_OWNER),
          eq(platformSettingsTable.key, AI_LOCAL_TIMEOUT_SETTING_KEY),
        ));
    } else {
      await db.insert(platformSettingsTable).values({
        userEmail: GLOBAL_SETTINGS_OWNER,
        key: AI_LOCAL_TIMEOUT_SETTING_KEY,
        value: stored,
      });
    }

    const dbValue = await refreshLocalTimeoutOverrideNow();
    return res.json({ ok: true, valueMs: dbValue });
  } catch (err) {
    console.error("[admin-settings] Failed to save ai-timeout setting:", err);
    return res.status(500).json({ error: "Failed to save setting" });
  }
});

export default router;
