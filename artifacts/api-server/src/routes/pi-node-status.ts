import { Router, type Request, type Response } from "express";
import fs from "fs";
import path from "path";
import { pool } from "@workspace/db";

const router = Router();

// ─── Fleet registry (in-memory, seeded with the 7 SovereignPi node types) ────
export interface PiFleetNode {
  id: string;
  name: string;
  tier: string;
  firmwareVersion: string | null;
  lastHeartbeatTs: string | null;
  online: boolean;
  reportedNodeId?: string | null;
  receiptType?: string | null;
  source?: "volatile" | "sovereign-telemetry";
}

const STALE_MS = 150_000; // 150 s allows the 60 s PenTest heartbeat normal delivery jitter

const SOVEREIGN_RECEIPT_FLEET_IDS: Record<string, string> = {
  "FPEH-CR": "harvest-pi",
  "GHUB-CR": "hub-pi",
  "MNTX-CR": "mint-pi",
  "PTEX-CR": "pentest-pi",
  "PCMS-CR": "pcmsignal-pi",
  "PQPI-CR": "postquantum-pi",
  "CCPI-CR": "cmmc-pi",
};
const CANONICAL_FLEET_IDS = [
  "harvest-pi",
  "hub-pi",
  "mint-pi",
  "pentest-pi",
  "pcmsignal-pi",
  "postquantum-pi",
  "cmmc-pi",
] as const;

const fleetRegistry = new Map<string, PiFleetNode>([
  ["hub-pi",        { id: "hub-pi",        name: "GP-HUB-Pi Pro",      tier: "turbo",    firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
  ["harvest-pi",    { id: "harvest-pi",    name: "FPE-HARVEST-Pi",     tier: "standard", firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
  ["mint-pi",       { id: "mint-pi",       name: "MINT-Pi Industrial", tier: "standard", firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
  ["pentest-pi",    { id: "pentest-pi",    name: "PenTest-Pi Elite",   tier: "turbo",    firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
  ["pcmsignal-pi",  { id: "pcmsignal-pi",  name: "PCM-SIGNAL-Pi",      tier: "standard", firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
  ["postquantum-pi",{ id: "postquantum-pi",name: "PostQuantum-Pi",     tier: "turbo",    firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
  ["cmmc-pi",       { id: "cmmc-pi",       name: "CMMC-Pi",            tier: "standard", firmwareVersion: null, lastHeartbeatTs: null, online: false, source: "volatile" }],
]);

export interface PiFleetHeartbeat {
  id: string;
  name?: string;
  tier?: string;
  firmwareVersion?: string | null;
}

/**
 * Updates the volatile live-fleet view used by the FPE dashboard.
 *
 * The durable first-boot registry is maintained by piNodes.ts. Keeping this
 * adapter here makes both registration paths visible in the live dashboard
 * without forcing field Pi installers to know about two different registries.
 */
export function recordPiFleetHeartbeat({
  id,
  name,
  tier,
  firmwareVersion,
}: PiFleetHeartbeat): PiFleetNode {
  const existing = fleetRegistry.get(id);
  const updated: PiFleetNode = {
    id,
    name: name ?? existing?.name ?? id,
    tier: tier ?? existing?.tier ?? "unknown",
    firmwareVersion: firmwareVersion ?? existing?.firmwareVersion ?? null,
    lastHeartbeatTs: new Date().toISOString(),
    online: true,
  };
  fleetRegistry.set(id, updated);
  return updated;
}

/** Mark nodes stale that haven't heartbeated within STALE_MS. */
function refreshOnlineStatus(): void {
  const now = Date.now();
  for (const node of fleetRegistry.values()) {
    if (node.lastHeartbeatTs !== null) {
      node.online = now - new Date(node.lastHeartbeatTs).getTime() <= STALE_MS;
    }
  }
}

// ─── POST /api/pi-node/heartbeat ─────────────────────────────────────────────
router.post("/heartbeat", (req: Request, res: Response) => {
  const { id, name, tier, firmware_version } = req.body as {
    id?: string;
    name?: string;
    tier?: string;
    firmware_version?: string;
  };

  if (!id || typeof id !== "string") {
    res.status(400).json({ ok: false, error: "id is required" });
    return;
  }

  const updated = recordPiFleetHeartbeat({
    id,
    name,
    tier,
    firmwareVersion: firmware_version,
  });

  res.json({ ok: true, node: updated });
});

// ─── GET /api/pi-node/fleet ───────────────────────────────────────────────────
router.get("/fleet", async (_req: Request, res: Response) => {
  refreshOnlineStatus();
  const nodes = new Map(Array.from(fleetRegistry.entries()).map(([id, node]) => [id, { ...node }]));

  try {
    type DurableFleetRow = {
      node_id: string;
      receipt_type: string;
      received_at: string;
      payload: Record<string, unknown>;
    };
    const receiptTypes = Object.keys(SOVEREIGN_RECEIPT_FLEET_IDS);
    const { rows } = await pool.query<DurableFleetRow>(
      `SELECT DISTINCT ON (p.payload->>'receiptType')
         p.node_id,
         p.payload->>'receiptType' AS receipt_type,
         p.received_at,
         p.payload
        FROM pi_telemetry_packets p
        JOIN pi_telemetry_node_keys k
          ON k.key_id = p.key_id
         AND k.node_id = p.node_id
         AND k.status = 'active'
         AND k.algorithm = 'Ed25519'
        WHERE p.accepted = TRUE
          AND p.crypto_status = 'verified'
          AND p.verified = TRUE
         AND p.payload->>'receiptType' = ANY($1::text[])
       ORDER BY p.payload->>'receiptType', p.received_at DESC`,
      [receiptTypes],
    );
    const now = Date.now();
    for (const row of rows) {
      const fleetId = SOVEREIGN_RECEIPT_FLEET_IDS[row.receipt_type];
      const existing = nodes.get(fleetId);
      if (!fleetId || !existing) continue;
      const ageMs = now - new Date(row.received_at).getTime();
      const firmware = row.payload.firmwareVersion ?? row.payload.version ?? row.payload.firmware_version;
      nodes.set(fleetId, {
        ...existing,
        firmwareVersion: typeof firmware === "string" ? firmware : existing.firmwareVersion,
        lastHeartbeatTs: row.received_at,
        online: Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= STALE_MS,
        reportedNodeId: row.node_id,
        receiptType: row.receipt_type,
        source: "sovereign-telemetry",
      });
    }
  } catch (error) {
    // Keep the seeded/volatile view available during database bootstrap. It must
    // never be promoted to online unless a heartbeat was actually observed.
    console.warn("[pi-node-status] durable SovereignPi fleet query unavailable:", error);
  }

  res.json({
    ok: true,
    generatedAt: new Date().toISOString(),
    nodes: CANONICAL_FLEET_IDS.map((id) => nodes.get(id)).filter((node): node is PiFleetNode => Boolean(node)),
  });
});

// ─── GET /api/pi-node/connect-command ────────────────────────────────────────
// Returns a personalised one-line install command for demo / setup flows.
// Domain is derived from the incoming request so it works correctly in both
// dev (REPLIT_DEV_DOMAIN) and production (the real deployment host).
router.get("/connect-command", (req: Request, res: Response) => {
  const relayId = process.env.GP_RELAY_ID ?? null;

  // Prefer the forwarded host header (set by Replit's proxy in production),
  // then the raw Host header, then fall back to the dev-domain env var.
  const forwardedHost  = req.headers["x-forwarded-host"] as string | undefined;
  const rawHost        = req.headers["host"] as string | undefined;
  const devDomain      = process.env.REPLIT_DEV_DOMAIN;
  const hostCandidate  = forwardedHost || rawHost || (devDomain ? `${devDomain}` : null);

  const proto  = (req.headers["x-forwarded-proto"] as string | undefined) ?? "https";
  const domain = hostCandidate
    ? `${proto}://${hostCandidate}`
    : `http://localhost:${process.env.PORT ?? "8080"}`;

  const flags = [
    `--tier harvest`,
    relayId ? `--relay-id ${relayId}` : null,
  ].filter(Boolean).join(" ");

  const command = `curl -fsSL "${domain}/api/pi-enclave/install-script" | bash -s -- ${flags}`;

  res.json({ ok: true, command, domain, relayId });
});

// ─── POST /api/pi-node/demo-heartbeat ────────────────────────────────────────
// Demo-only: instantly marks the FPE-HARVEST-Pi as online without a real Pi.
router.post("/demo-heartbeat", (_req: Request, res: Response) => {
  const node = recordPiFleetHeartbeat({
    id:              "harvest-pi",
    name:            "FPE-HARVEST-Pi",
    tier:            "standard",
    firmwareVersion: "gp-2026.08.demo",
  });
  res.json({ ok: true, node, demo: true });
});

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
 *
 * NOTE: This router is mounted at /pi-node in routes/index.ts, so route paths
 * here are relative to that prefix (e.g. "/status" → GET /api/pi-node/status).
 */
router.get("/status", (_req: Request, res: Response) => {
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
