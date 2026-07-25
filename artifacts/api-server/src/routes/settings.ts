import { Router } from "express";
import { db, platformSettingsTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { getUserEmail } from "../middleware/security.js";

const router = Router();

const SENSITIVE_KEYS = ["hexagon_api_key", "procore_token"];

function maskValue(key: string, value: string | null): string | null {
  if (!value) return null;
  if (SENSITIVE_KEYS.includes(key)) return "••••••••" + value.slice(-4);
  return value;
}

async function upsertSetting(userEmail: string, key: string, value: string | null) {
  const existing = await db
    .select({ id: platformSettingsTable.id })
    .from(platformSettingsTable)
    .where(and(
      eq(platformSettingsTable.userEmail, userEmail),
      eq(platformSettingsTable.key, key),
    ))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(platformSettingsTable)
      .set({ value: value ?? null, updatedAt: new Date() })
      .where(and(
        eq(platformSettingsTable.userEmail, userEmail),
        eq(platformSettingsTable.key, key),
      ));
  } else {
    await db.insert(platformSettingsTable).values({ userEmail, key, value: value ?? null });
  }
}

// GET /api/settings — returns all settings for the user (sensitive values masked)
// Accepts either Authorization: Bearer <token> (verified) or x-user-email header (legacy).
router.get("/settings", async (req, res) => {
  const raw = getUserEmail(req);
  const userEmail = raw?.startsWith("unverified:") ? raw.slice(11) : raw ?? "";
  if (!userEmail || !userEmail.includes("@")) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  try {
    const rows = await db
      .select()
      .from(platformSettingsTable)
      .where(eq(platformSettingsTable.userEmail, userEmail));

    const settings: Record<string, string | null> = {};
    rows.forEach(r => { settings[r.key] = maskValue(r.key, r.value); });
    return res.json(settings);
  } catch (err) {
    console.error("Settings fetch error:", err);
    return res.status(500).json({ error: "Failed to fetch settings" });
  }
});

// POST /api/settings — upsert a single key/value
router.post("/settings", async (req, res) => {
  const raw = getUserEmail(req);
  const userEmail = raw?.startsWith("unverified:") ? raw.slice(11) : raw ?? "";
  if (!userEmail || !userEmail.includes("@")) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  const { key, value } = req.body as { key?: string; value?: string | null };
  if (!key || typeof key !== "string") {
    return res.status(400).json({ error: "key is required" });
  }
  try {
    await upsertSetting(userEmail, key, value ?? null);
    return res.json({ ok: true, key, masked: maskValue(key, value ?? null) });
  } catch (err) {
    console.error("Settings save error:", err);
    return res.status(500).json({ error: "Failed to save setting" });
  }
});

// POST /api/settings/batch — save multiple key/value pairs at once
router.post("/settings/batch", async (req, res) => {
  const raw = getUserEmail(req);
  const userEmail = raw?.startsWith("unverified:") ? raw.slice(11) : raw ?? "";
  if (!userEmail || !userEmail.includes("@")) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  const entries = req.body as { key: string; value: string | null }[];
  if (!Array.isArray(entries)) {
    return res.status(400).json({ error: "body must be an array of { key, value }" });
  }
  try {
    await Promise.all(entries.map(e => upsertSetting(userEmail, e.key, e.value ?? null)));
    return res.json({ ok: true, saved: entries.length });
  } catch (err) {
    console.error("Settings batch save error:", err);
    return res.status(500).json({ error: "Failed to save settings" });
  }
});

export default router;
