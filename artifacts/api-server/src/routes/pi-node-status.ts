import { Router, type Request, type Response } from "express";
import fs from "fs";
import path from "path";

const router = Router();

// ─── File paths read from the Pi (all paths are local to the Pi's filesystem) ──
const HW_PROFILE_PATH      = "/tmp/gp-hw-profile.json";
const CODEBOOK_PROFILE_PATH_CANDIDATES = [
  "/opt/spiderclaw/.nucleus/codebook-profile.json",
  "/opt/guardian-posse/.nucleus/codebook-profile.json",
  ".nucleus/codebook-profile.json",
];
const STATE_DIR            = "/var/gp/state";
const RECEIPTS_DIR         = "/var/gp/receipts";

// ─── Helpers ──────────────────────────────────────────────────────────────────
function readJsonFile(filePath: string): Record<string, unknown> | null {
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    return JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return null;
  }
}

function readTextFile(filePath: string): string | null {
  try {
    return fs.readFileSync(filePath, "utf8").trim();
  } catch {
    return null;
  }
}

/** Find the newest SDEP-CR receipt in /var/gp/receipts/ */
function findLatestSdepReceipt(): Record<string, unknown> | null {
  try {
    if (!fs.existsSync(RECEIPTS_DIR)) return null;
    const files = fs.readdirSync(RECEIPTS_DIR)
      .filter(f => f.startsWith("sdep-cr-") && f.endsWith(".json"))
      .sort()
      .reverse();
    if (files.length === 0) return null;
    return readJsonFile(path.join(RECEIPTS_DIR, files[0]));
  } catch {
    return null;
  }
}

function findCodebookProfile(): Record<string, unknown> | null {
  for (const candidate of CODEBOOK_PROFILE_PATH_CANDIDATES) {
    const data = readJsonFile(candidate);
    if (data) return data;
  }
  return null;
}

/** Count devices listed in the latest SDEP-CR receipt, falling back to 0. */
function extractNetworkDeviceCount(sdepReceipt: Record<string, unknown> | null): number {
  if (!sdepReceipt) return 0;
  const count = (sdepReceipt as Record<string, unknown>)["networkDeviceCount"];
  if (typeof count === "number") return count;
  const devices = (sdepReceipt as Record<string, unknown>)["devices"];
  if (Array.isArray(devices)) return devices.length;
  return 0;
}

// ─── GET /api/pi-node/status ──────────────────────────────────────────────────
/**
 * Returns the current hardware profile, codebook version, patch status, and
 * latest deployment receipt for this Pi node — without requiring SSH access.
 *
 * All data is read from well-known local paths written by:
 *   - hw-profile.sh       → /tmp/gp-hw-profile.json
 *   - codebook-adapt.sh   → .nucleus/codebook-profile.json  (CBAD-CR)
 *   - patch-manager.sh    → /var/gp/state/current-version + last-patch-ts + last-patch-status
 *   - sc-pi-deploy scripts → /var/gp/receipts/sdep-cr-*.json
 *
 * When a source file is absent (fresh Pi, or a step not yet run) the
 * corresponding field is null and `dataQuality` reflects the gap.
 */
router.get("/pi-node/status", (_req: Request, res: Response) => {
  // 1. Hardware profile
  const hwProfile = readJsonFile(HW_PROFILE_PATH);
  const derived   = (hwProfile?.["derived"] as Record<string, unknown>) ?? null;
  const memory    = (hwProfile?.["memory"]  as Record<string, unknown>) ?? null;
  const crypto    = (hwProfile?.["crypto"]  as Record<string, unknown>) ?? null;

  const hwTier          = (derived?.["hwTier"]          as string  | undefined) ?? null;
  const totalRamMb      = (memory?.["totalMb"]           as number  | undefined) ?? null;
  const boardModel      = (hwProfile?.["piModel"]        as string  | undefined) ?? null;
  const cryptoOffload   = (crypto?.["offload"]           as boolean | undefined) ?? null;
  const hwGeneratedAt   = (hwProfile?.["generatedAt"]    as string  | undefined) ?? null;

  // 2. Codebook profile (CBAD-CR)
  const cbadProfile     = findCodebookProfile();
  const codebookHash    = (cbadProfile?.["codebookHash"]  as string  | undefined) ?? null;
  const codebookTier    = (cbadProfile?.["hwTier"]        as string  | undefined) ?? null;
  const codebookAdaptedAt = (cbadProfile?.["adaptedAt"]   as string  | undefined) ?? null;

  // 3. Patch state
  const currentVersion  = readTextFile(path.join(STATE_DIR, "current-version"));
  const lastPatchTs     = readTextFile(path.join(STATE_DIR, "last-patch-ts"));
  const lastPatchStatus = readTextFile(path.join(STATE_DIR, "last-patch-status"));

  // 4. Latest SDEP-CR deployment receipt
  const sdepReceipt       = findLatestSdepReceipt();
  const networkDeviceCount = extractNetworkDeviceCount(sdepReceipt);

  // 5. Patch recency badge: green = within 24h, amber = 1–7 days, red = >7 days, unknown = no data
  let patchRecencyStatus: "green" | "amber" | "red" | "unknown" = "unknown";
  if (lastPatchTs) {
    try {
      const patchDate = new Date(lastPatchTs);
      const ageMs     = Date.now() - patchDate.getTime();
      const ageDays   = ageMs / (1000 * 60 * 60 * 24);
      if (ageDays <= 1) {
        patchRecencyStatus = "green";
      } else if (ageDays <= 7) {
        patchRecencyStatus = "amber";
      } else {
        patchRecencyStatus = "red";
      }
    } catch {
      patchRecencyStatus = "unknown";
    }
  }

  // 6. Data quality summary
  const dataQuality = {
    hwProfile:       hwProfile !== null,
    codebookProfile: cbadProfile !== null,
    patchState:      currentVersion !== null,
    sdepReceipt:     sdepReceipt !== null,
  };

  res.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    hardware: {
      tier:          hwTier,
      totalRamMb,
      boardModel,
      cryptoOffload,
      profiledAt:    hwGeneratedAt,
    },
    codebook: {
      tier:      codebookTier,
      hash:      codebookHash,
      adaptedAt: codebookAdaptedAt,
    },
    patch: {
      currentVersion,
      lastPatchTs,
      lastPatchStatus,
      recencyStatus: patchRecencyStatus,
    },
    network: {
      deviceCount: networkDeviceCount,
    },
    latestDeployReceipt: sdepReceipt,
    dataQuality,
  });
});

export default router;
