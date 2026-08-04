/**
 * pi-upgrades-status.ts
 *
 * Lightweight catalog status store for the GP Pi Upgrades page.
 *
 * GET  /api/pi-upgrades/node-status   — public; returns current status per node ID
 * PUT  /api/pi-upgrades/node-status   — admin-key gated; overwrites status overrides
 *
 * Persistence: a small JSON file in <workspace-root>/data/pi-node-status-overrides.json.
 * If the file is absent or unreadable, the endpoint returns the built-in defaults so
 * the frontend fallback never needs to reach the server to know the defaults.
 *
 * Valid status values: "available" | "preview" | "coming-soon"
 */

import { Router, type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const router = Router();

// ── Locate the workspace root reliably regardless of CWD ─────────────────────
const __dirname = path.dirname(fileURLToPath(import.meta.url));
// src/routes → src → artifacts/api-server → artifacts → workspace root
const WORKSPACE_ROOT = path.resolve(__dirname, "..", "..", "..", "..");
const OVERRIDES_FILE = path.join(WORKSPACE_ROOT, "data", "pi-node-status-overrides.json");

type StatusValue = "available" | "preview" | "coming-soon";
const VALID_STATUSES: StatusValue[] = ["available", "preview", "coming-soon"];

// Built-in defaults — mirror the hardcoded values in PiUpgrades.tsx so the
// GET endpoint is always useful even before any admin PUT has been issued.
const DEFAULTS: Record<string, StatusValue> = {
  harvest: "preview",
  hub:     "preview",
  mint:    "available",
  pentest: "preview",
  signal:  "coming-soon",
};

// Known catalog node IDs — shared by GET (implicit via DEFAULTS keys) and PUT
// (explicit rejection of anything not in this set).
const KNOWN_NODE_IDS = new Set(Object.keys(DEFAULTS));

// ── Helpers ───────────────────────────────────────────────────────────────────

function loadOverrides(): Record<string, StatusValue> {
  try {
    const raw = fs.readFileSync(OVERRIDES_FILE, "utf8");
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    // Validate each value; drop unknown node IDs and bad values
    const safe: Record<string, StatusValue> = {};
    let dropped = false;
    for (const [id, val] of Object.entries(parsed)) {
      if (KNOWN_NODE_IDS.has(id) && VALID_STATUSES.includes(val as StatusValue)) {
        safe[id] = val as StatusValue;
      } else {
        dropped = true;
      }
    }
    // Write the cleaned data back so subsequent reads are already clean
    if (dropped) {
      saveOverrides(safe);
    }
    return safe;
  } catch {
    return {};
  }
}

function saveOverrides(overrides: Record<string, StatusValue>): void {
  try {
    fs.mkdirSync(path.dirname(OVERRIDES_FILE), { recursive: true });
    fs.writeFileSync(OVERRIDES_FILE, JSON.stringify(overrides, null, 2) + "\n", "utf8");
  } catch (err) {
    console.error("[pi-upgrades-status] Failed to persist overrides:", err);
  }
}

function mergedStatuses(): Record<string, StatusValue> {
  return { ...DEFAULTS, ...loadOverrides() };
}

// ── GET /api/pi-upgrades/node-status ─────────────────────────────────────────
router.get("/pi-upgrades/node-status", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    statuses: mergedStatuses(),
    generatedAt: new Date().toISOString(),
  });
});

// ── PUT /api/pi-upgrades/node-status ─────────────────────────────────────────
// Requires the ADMIN_KEY header (X-Admin-Key) or query param admin_key.
router.put("/pi-upgrades/node-status", (req: Request, res: Response) => {
  // Admin-key gate
  const adminKey = process.env.ADMIN_KEY;
  const provided = req.headers["x-admin-key"] ?? req.query["admin_key"];
  if (!adminKey || provided !== adminKey) {
    res.status(403).json({ ok: false, error: "Forbidden — admin key required" });
    return;
  }

  const body = req.body as Record<string, unknown>;
  if (!body || typeof body !== "object") {
    res.status(400).json({ ok: false, error: "Body must be a JSON object" });
    return;
  }

  // Reject unknown node IDs before touching the store
  const unknownIds = Object.keys(body).filter((id) => !KNOWN_NODE_IDS.has(id));
  if (unknownIds.length > 0) {
    res.status(400).json({
      ok: false,
      error: `Unknown node ID(s): ${unknownIds.join(", ")}. Known IDs are: ${[...KNOWN_NODE_IDS].join(", ")}`,
    });
    return;
  }

  // Validate each supplied entry
  const updates: Record<string, StatusValue> = {};
  const errors: string[] = [];
  for (const [id, val] of Object.entries(body)) {
    if (!VALID_STATUSES.includes(val as StatusValue)) {
      errors.push(`Invalid status '${val}' for node '${id}'. Must be one of: ${VALID_STATUSES.join(", ")}`);
    } else {
      updates[id] = val as StatusValue;
    }
  }
  if (errors.length > 0) {
    res.status(400).json({ ok: false, errors });
    return;
  }

  // Merge with existing overrides and persist
  const existing = loadOverrides();
  const merged = { ...existing, ...updates };
  saveOverrides(merged);

  res.json({
    ok: true,
    statuses: { ...DEFAULTS, ...merged },
    updatedAt: new Date().toISOString(),
  });
});

export default router;
