// hns.ts — FAM-HNS Home Network Sovereignty Suite (GP-#1613–#1622)
//
// Bridges FAM-VSF (Sovereign Site Composer) + FAM-MNT (MINT Networking) across
// the full OSI stack with an IDMZ for home network cybersecurity governance.
//
// Endpoints:
//   POST /hns/deploy              — record home network configuration; issues HNSVB-CR + HNSZN-CR
//   GET  /hns/posture/:homeId     — current governance posture with all receipt hashes
//   POST /hns/grandma-lockdown    — emergency lockdown; issues HNSGM-CR + notifies guardian
//   GET  /hns/deployments         — super admin: list all home deployments

import { CLOUD_PILOT_BUILD } from "../lib/cloudPilotBootPolicy.js";
import { Router, type NextFunction, type Request, type Response } from "express";
import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "crypto";
import { clerkClient } from "@clerk/express";
import { getCloudSession as getAuth } from "../lib/cloudSession.js";
import { requireAuth, requireSuperAdmin } from "../middleware/security.js";
import { sendMail } from "../lib/mailer.js";
import { isSuperAdminEmail } from "@workspace/admin-emails";

const router = Router();

// ── Bootstrap: HNS base tables ───────────────────────────────────────────────
let hnsTablesReady: Promise<void> | undefined;
function ensureHnsTables(): Promise<void> {
  hnsTablesReady ??= (async () => {
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS hns_deployments (
        id                  SERIAL PRIMARY KEY,
        home_id             TEXT NOT NULL UNIQUE,
        owner_email         TEXT NOT NULL DEFAULT '',
        guardian_email      TEXT NOT NULL DEFAULT '',
        grandma_device_mac  TEXT NOT NULL DEFAULT '',
        vsf_site_hash       TEXT NOT NULL DEFAULT '',
        mnt_topology_hash   TEXT NOT NULL DEFAULT '',
        idmz_config         JSONB NOT NULL DEFAULT '{}',
        hnsvb_receipt       TEXT,
        hnszn_receipt       TEXT,
        hnsgm_receipt       TEXT,
        hnsgf_receipt       TEXT,
        posture             TEXT NOT NULL DEFAULT 'green',
        lockdown_active     BOOLEAN NOT NULL DEFAULT false,
        deployed_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await db.execute(sql`
      CREATE TABLE IF NOT EXISTS hns_events (
        id          SERIAL PRIMARY KEY,
        home_id     TEXT NOT NULL,
        event_type  TEXT NOT NULL,
        layer       TEXT,
        receipt     TEXT,
        detail      TEXT NOT NULL DEFAULT '',
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    console.log("[DB] tables ready: hns_deployments, hns_events");
  })().catch((e: unknown) => {
    hnsTablesReady = undefined;
    throw e;
  });
  return hnsTablesReady;
}

if (!CLOUD_PILOT_BUILD) void ensureHnsTables().catch((e: unknown) => {
  console.error("[DB] hns setup failed:", e);
});

/**
 * HNS identity bridge: trust only a Clerk session verified by clerkMiddleware
 * and resolved against Clerk's user record, or the existing signed platform
 * session accepted by requireAuth. In particular, never use email headers or
 * unverified Clerk session claims as owner identity.
 */
async function requireHnsIdentity(req: Request, res: Response, next: NextFunction): Promise<void> {
  let clerkUserId: string | null = null;
  try {
    const auth = getAuth(req);
    const claimUserId = auth.sessionClaims?.userId;
    clerkUserId = auth.userId || (typeof claimUserId === "string" ? claimUserId : null);
  } catch {
    // Requests without Clerk middleware/session may still have a platform JWT.
  }

  if (!clerkUserId) {
    requireAuth(req, res, next);
    return;
  }

  try {
    const user = await clerkClient.users.getUser(clerkUserId);
    const primary = user.emailAddresses.find((address) => address.id === user.primaryEmailAddressId);
    const verifiedEmail = primary?.verification?.status === "verified"
      ? primary.emailAddress.trim().toLowerCase()
      : "";
    if (!verifiedEmail) {
      res.status(401).json({ error: "A verified primary email is required." });
      return;
    }
    (req as any).verifiedEmail = verifiedEmail;
    (req as any).clerkUserId = clerkUserId;
    next();
  } catch {
    res.status(401).json({ error: "Unable to verify the signed-in account." });
  }
}

const wifiSecurityValues = [
  "unknown",
  "wpa2-personal",
  "wpa3-personal",
  "wpa2-enterprise",
  "wpa3-enterprise",
] as const;
const guestIsolationValues = ["unknown", "configured", "not-configured"] as const;

type OfficePlanProfile = {
  homeId: string;
  targetUsers: number;
  routerModel: string;
  apModel: string;
  accessPointCount: number | null;
  estimatedClientsPerAp: number | null;
  dhcpPoolSize: number | null;
  wifiSecurity: (typeof wifiSecurityValues)[number];
  guestIsolation: (typeof guestIsolationValues)[number];
};

type OfficePlanDbRow = {
  home_id: string;
  target_users: number;
  router_model: string;
  ap_model: string;
  access_point_count: number | null;
  estimated_clients_per_ap: number | null;
  dhcp_pool_size: number | null;
  wifi_security: OfficePlanProfile["wifiSecurity"];
  guest_isolation: OfficePlanProfile["guestIsolation"];
};

let officePlanTableReady: Promise<void> | undefined;
function ensureOfficePlanTable(): Promise<void> {
  officePlanTableReady ??= ensureHnsTables().then(() => db.execute(sql`
    CREATE TABLE IF NOT EXISTS hns_office_plan_profiles (
      home_id                   TEXT PRIMARY KEY REFERENCES hns_deployments(home_id) ON DELETE CASCADE,
      target_users              INTEGER NOT NULL DEFAULT 50 CHECK (target_users BETWEEN 1 AND 2147483647),
      router_model              TEXT NOT NULL CHECK (char_length(router_model) <= 120),
      ap_model                  TEXT NOT NULL CHECK (char_length(ap_model) <= 120),
      access_point_count        INTEGER CHECK (access_point_count BETWEEN 0 AND 100),
      estimated_clients_per_ap INTEGER CHECK (estimated_clients_per_ap BETWEEN 1 AND 500),
      dhcp_pool_size            INTEGER CHECK (dhcp_pool_size BETWEEN 1 AND 10000),
      wifi_security             TEXT NOT NULL CHECK (wifi_security IN ('unknown', 'wpa2-personal', 'wpa3-personal', 'wpa2-enterprise', 'wpa3-enterprise')),
      guest_isolation           TEXT NOT NULL CHECK (guest_isolation IN ('unknown', 'configured', 'not-configured')),
      updated_at                TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)).then(() => undefined).catch((e: unknown) => {
    officePlanTableReady = undefined;
    throw e;
  });
  return officePlanTableReady;
}

let officePiTableReady: Promise<void> | undefined;
function ensureOfficePiTable(): Promise<void> {
  officePiTableReady ??= ensureHnsTables().then(() => db.execute(sql`
    CREATE TABLE IF NOT EXISTS hns_office_pi_links (
      home_id TEXT PRIMARY KEY REFERENCES hns_deployments(home_id) ON DELETE CASCADE,
      node_id TEXT NOT NULL CHECK (char_length(node_id) BETWEEN 2 AND 128),
      linked_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )
  `)).then(() => undefined).catch((e: unknown) => {
    officePiTableReady = undefined;
    throw e;
  });
  return officePiTableReady;
}

function officePlanResponse(row: OfficePlanDbRow): OfficePlanProfile {
  return {
    homeId: row.home_id,
    targetUsers: row.target_users,
    routerModel: row.router_model,
    apModel: row.ap_model,
    accessPointCount: row.access_point_count,
    estimatedClientsPerAp: row.estimated_clients_per_ap,
    dhcpPoolSize: row.dhcp_pool_size,
    wifiSecurity: row.wifi_security,
    guestIsolation: row.guest_isolation,
  };
}

function parseOfficePlanBody(body: unknown): Omit<OfficePlanProfile, "homeId"> | null {
  if (body === null || typeof body !== "object" || Array.isArray(body)) return null;
  const input = body as Record<string, unknown>;
  const allowedKeys = new Set([
    "targetUsers", "routerModel", "apModel", "accessPointCount",
    "estimatedClientsPerAp", "dhcpPoolSize", "wifiSecurity", "guestIsolation",
  ]);
  if (Object.keys(input).some((key) => !allowedKeys.has(key))) return null;

  const targetUsers = input.targetUsers === undefined ? 50 : input.targetUsers;
  const isIntegerInRange = (value: unknown, min: number, max: number): value is number =>
    typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
  const nullableIntegerInRange = (value: unknown, min: number, max: number): value is number | null =>
    value === null || isIntegerInRange(value, min, max);

  if (!isIntegerInRange(targetUsers, 1, 2147483647)) return null;
  if (typeof input.routerModel !== "string" || input.routerModel.length > 120) return null;
  if (typeof input.apModel !== "string" || input.apModel.length > 120) return null;
  if (!Object.hasOwn(input, "accessPointCount") || !nullableIntegerInRange(input.accessPointCount, 0, 100)) return null;
  if (!Object.hasOwn(input, "estimatedClientsPerAp") || !nullableIntegerInRange(input.estimatedClientsPerAp, 1, 500)) return null;
  if (!Object.hasOwn(input, "dhcpPoolSize") || !nullableIntegerInRange(input.dhcpPoolSize, 1, 10000)) return null;
  if (!wifiSecurityValues.includes(input.wifiSecurity as (typeof wifiSecurityValues)[number])) return null;
  if (!guestIsolationValues.includes(input.guestIsolation as (typeof guestIsolationValues)[number])) return null;

  return {
    targetUsers,
    routerModel: input.routerModel,
    apModel: input.apModel,
    accessPointCount: input.accessPointCount,
    estimatedClientsPerAp: input.estimatedClientsPerAp,
    dhcpPoolSize: input.dhcpPoolSize,
    wifiSecurity: input.wifiSecurity as OfficePlanProfile["wifiSecurity"],
    guestIsolation: input.guestIsolation as OfficePlanProfile["guestIsolation"],
  };
}

async function getOfficePlanOwner(homeId: string, email: string): Promise<"missing" | "denied" | "owner"> {
  const deployment = await db.execute(sql`
    SELECT owner_email FROM hns_deployments WHERE home_id = ${homeId} LIMIT 1
  `);
  if (deployment.rows.length === 0) return "missing";
  const ownerEmail = ((deployment.rows[0] as { owner_email?: string | null }).owner_email ?? "").toLowerCase().trim();
  return email.length > 0 && ownerEmail === email ? "owner" : "denied";
}

async function officePiOwner(req: Request, res: Response): Promise<string | null> {
  await ensureHnsTables();
  const raw = req.params.homeId;
  const homeId = Array.isArray(raw) ? raw[0] : raw;
  const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
  const ownership = await getOfficePlanOwner(homeId, email);
  if (ownership !== "owner") {
    res.status(ownership === "missing" ? 404 : 403).json({
      ok: false, error: ownership === "missing" ? "Home ID not found" : "Access denied — not the home owner",
    });
    return null;
  }
  return homeId;
}

// An operator link alone is not location evidence. Only a receipt signed by an
// active sovereign key AND carrying this exact Home ID confirms office reporting.
async function officePiStatus(homeId: string) {
  await ensureOfficePiTable();
  const linked = await db.execute(sql`SELECT node_id FROM hns_office_pi_links WHERE home_id = ${homeId} LIMIT 1`);
  const nodeId = (linked.rows[0] as { node_id: string } | undefined)?.node_id;
  if (!nodeId) return null;
  const evidence = await db.execute(sql`
    SELECT p.received_at, p.verified_at, p.receipt_hash
    FROM pi_telemetry_node_keys k
    JOIN LATERAL (
      SELECT received_at, verified_at, receipt_hash
      FROM pi_telemetry_packets
      WHERE node_id = k.node_id AND key_id = k.key_id
        AND accepted = TRUE AND crypto_status = 'verified'
        AND payload->>'role' = 'sovereign' AND payload->>'homeId' = ${homeId}
      ORDER BY received_at DESC, id DESC LIMIT 1
    ) p ON TRUE
    WHERE k.node_id = ${nodeId} AND k.status = 'active' AND k.algorithm = 'Ed25519'
    ORDER BY p.received_at DESC LIMIT 1
  `);
  const receipt = evidence.rows[0] as { received_at: string | Date; verified_at: string | Date; receipt_hash: string } | undefined;
  const now = new Date();
  const receivedAt = receipt ? new Date(receipt.received_at).getTime() : NaN;
  const verifiedAt = receipt ? new Date(receipt.verified_at).getTime() : NaN;
  const reporting = Number.isFinite(receivedAt) && Number.isFinite(verifiedAt)
    && receivedAt <= now.getTime() && verifiedAt <= now.getTime()
    && now.getTime() - Math.min(receivedAt, verifiedAt) <= 150_000;
  return {
    nodeId,
    status: !receipt ? "unconfirmed" : reporting ? "reporting" : "stale",
    lastVerifiedAt: receipt ? new Date(receipt.verified_at).toISOString() : null,
    receiptHash: receipt?.receipt_hash ?? null,
    capturedAt: now.toISOString(),
    freshnessSeconds: 150,
  };
}

async function officePiCandidates(homeId: string): Promise<string[]> {
  const result = await db.execute(sql`
    SELECT DISTINCT k.node_id
    FROM pi_telemetry_node_keys k
    JOIN pi_telemetry_packets p ON p.node_id = k.node_id AND p.key_id = k.key_id
    WHERE k.status = 'active' AND k.algorithm = 'Ed25519'
      AND p.accepted = TRUE AND p.crypto_status = 'verified'
      AND p.payload->>'role' = 'sovereign' AND p.payload->>'homeId' = ${homeId}
    ORDER BY k.node_id LIMIT 50
  `);
  return result.rows.map(row => (row as { node_id: string }).node_id);
}

router.get("/hns/office/:homeId/pi", requireHnsIdentity, async (req: Request, res: Response): Promise<void> => {
  try {
    const homeId = await officePiOwner(req, res);
    if (!homeId) return;
    const [pi, candidates] = await Promise.all([officePiStatus(homeId), officePiCandidates(homeId)]);
    res.json({ ok: true, pi, candidates });
  } catch (e) {
    req.log?.error({ err: e }, "office Pi status failed");
    res.status(500).json({ ok: false, error: "Office Pi status unavailable" });
  }
});

router.get("/hns/office-homes", requireHnsIdentity, async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureHnsTables();
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    if (!email) {
      res.status(401).json({ ok: false, error: "Verified account required" });
      return;
    }
    const result = await db.execute(sql`
      SELECT home_id FROM hns_deployments
      WHERE lower(owner_email) = ${email}
      ORDER BY updated_at DESC LIMIT 100
    `);
    res.json({ ok: true, homeIds: result.rows.map(row => (row as { home_id: string }).home_id) });
  } catch (e) {
    req.log?.error({ err: e }, "office Home ID list failed");
    res.status(500).json({ ok: false, error: "Home ID list unavailable" });
  }
});

router.put("/hns/office/:homeId/pi", requireHnsIdentity, async (req: Request, res: Response): Promise<void> => {
  try {
    const homeId = await officePiOwner(req, res);
    if (!homeId) return;
    const nodeId = req.body?.nodeId;
    if (!req.body || Object.keys(req.body).length !== 1 || typeof nodeId !== "string"
      || !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId)) {
      res.status(400).json({ ok: false, error: "A valid signed node ID is required" });
      return;
    }
    await ensureOfficePiTable();
    await db.execute(sql`
      INSERT INTO hns_office_pi_links (home_id, node_id, linked_at)
      VALUES (${homeId}, ${nodeId}, now())
      ON CONFLICT (home_id) DO UPDATE SET node_id = EXCLUDED.node_id, linked_at = now()
    `);
    res.json({ ok: true, pi: await officePiStatus(homeId) });
  } catch (e) {
    req.log?.error({ err: e }, "office Pi link failed");
    res.status(500).json({ ok: false, error: "Office Pi link unavailable" });
  }
});

router.delete("/hns/office/:homeId/pi", requireHnsIdentity, async (req: Request, res: Response): Promise<void> => {
  try {
    const homeId = await officePiOwner(req, res);
    if (!homeId) return;
    await ensureOfficePiTable();
    await db.execute(sql`DELETE FROM hns_office_pi_links WHERE home_id = ${homeId}`);
    res.json({ ok: true, pi: null });
  } catch (e) {
    req.log?.error({ err: e }, "office Pi unlink failed");
    res.status(500).json({ ok: false, error: "Office Pi unlink unavailable" });
  }
});

// ── Small-office Wi-Fi PLAN profile ──────────────────────────────────────────
// These are owner-entered planning records, not measured telemetry or enforced
// router settings. The estimated client density is explicitly an operator estimate.
router.get("/hns/office/:homeId", requireHnsIdentity, async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureHnsTables();
    const rawHomeId = req.params.homeId;
    const homeId = Array.isArray(rawHomeId) ? rawHomeId[0] : rawHomeId;
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const ownership = await getOfficePlanOwner(homeId, verifiedEmail);
    if (ownership === "missing") {
      res.status(404).json({ ok: false, error: "Home ID not found" });
      return;
    }
    if (ownership !== "owner") {
      res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
      return;
    }

    await ensureOfficePlanTable();
    const result = await db.execute(sql`
      SELECT home_id, target_users, router_model, ap_model, access_point_count,
             estimated_clients_per_ap, dhcp_pool_size, wifi_security, guest_isolation
      FROM hns_office_plan_profiles WHERE home_id = ${homeId} LIMIT 1
    `);
    const row = result.rows[0] as OfficePlanDbRow | undefined;
    res.json({ ok: true, office: row ? officePlanResponse(row) : null });
  } catch (e) {
    console.error("[hns] office profile read:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

router.put("/hns/office/:homeId", requireHnsIdentity, async (req: Request, res: Response): Promise<void> => {
  try {
    await ensureHnsTables();
    const rawHomeId = req.params.homeId;
    const homeId = Array.isArray(rawHomeId) ? rawHomeId[0] : rawHomeId;
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const ownership = await getOfficePlanOwner(homeId, verifiedEmail);
    if (ownership === "missing") {
      res.status(404).json({ ok: false, error: "Home ID not found" });
      return;
    }
    if (ownership !== "owner") {
      res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
      return;
    }

    const profile = parseOfficePlanBody(req.body);
    if (!profile) {
      res.status(400).json({ ok: false, error: "Invalid office PLAN profile" });
      return;
    }

    await ensureOfficePlanTable();
    const result = await db.execute(sql`
      INSERT INTO hns_office_plan_profiles
        (home_id, target_users, router_model, ap_model, access_point_count,
         estimated_clients_per_ap, dhcp_pool_size, wifi_security, guest_isolation, updated_at)
      VALUES (${homeId}, ${profile.targetUsers}, ${profile.routerModel}, ${profile.apModel},
              ${profile.accessPointCount}, ${profile.estimatedClientsPerAp}, ${profile.dhcpPoolSize},
              ${profile.wifiSecurity}, ${profile.guestIsolation}, now())
      ON CONFLICT (home_id) DO UPDATE SET
        target_users = EXCLUDED.target_users,
        router_model = EXCLUDED.router_model,
        ap_model = EXCLUDED.ap_model,
        access_point_count = EXCLUDED.access_point_count,
        estimated_clients_per_ap = EXCLUDED.estimated_clients_per_ap,
        dhcp_pool_size = EXCLUDED.dhcp_pool_size,
        wifi_security = EXCLUDED.wifi_security,
        guest_isolation = EXCLUDED.guest_isolation,
        updated_at = now()
      RETURNING home_id, target_users, router_model, ap_model, access_point_count,
                estimated_clients_per_ap, dhcp_pool_size, wifi_security, guest_isolation
    `);
    res.json({ ok: true, office: officePlanResponse(result.rows[0] as OfficePlanDbRow) });
  } catch (e) {
    console.error("[hns] office profile write:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /hns/deploy ─────────────────────────────────────────────────────────
// Issue HNSVB-CR (VSF-MNT bridge) + HNSZN-CR (IDMZ zone) receipts.
// Authenticated users may register a new homeId. Ownership is bound to the
// verified identity at creation; existing ownerless records are never claimed.
router.post("/hns/deploy", requireHnsIdentity, async (req: Request, res: Response) => {
  try {
    await ensureHnsTables();
    const email = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const {
      homeId, guardianEmail, grandmaDeviceMac,
      vsfSiteHash, mintTopologyHash,
      idmzConfig,
    } = req.body as {
      homeId?: string; guardianEmail?: string; grandmaDeviceMac?: string;
      vsfSiteHash?: string; mintTopologyHash?: string;
      idmzConfig?: Record<string, unknown>;
    };

    if (!homeId?.trim()) {
      res.status(400).json({ ok: false, error: "homeId required" });
      return;
    }

    const ts = Date.now();
    const hid = homeId.trim();

    // Ownership check for re-deploys: if this home_id already exists, only the
    // original owner or a super admin may update it.
    const existing = await db.execute(sql`
      SELECT owner_email FROM hns_deployments WHERE home_id = ${hid} LIMIT 1
    `);
    if (existing.rows.length > 0) {
      const owner = ((existing.rows[0] as { owner_email?: string | null }).owner_email ?? "").toLowerCase().trim();
      if (owner !== email && !isSuperAdminEmail(email)) {
        res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
        return;
      }
    }

    // HNSVB-CR — VSF × MNT bridge receipt
    // Binds: VSF site hash + MNT topology hash + home ID + timestamp
    const hnsvbReceipt = createHash("sha256")
      .update(`HNSVB-CR|${hid}|${vsfSiteHash ?? ""}|${mintTopologyHash ?? ""}|${ts}`)
      .digest("hex");

    // HNSZN-CR — IDMZ zone placement receipt
    // Binds: HNSVB-CR + IDMZ config hash + zone topology
    const idmzStr = JSON.stringify(idmzConfig ?? { vlans: ["iot","personal","trusted"], fwCount: 2 });
    const idmzConfigHash = createHash("sha256").update(idmzStr).digest("hex");
    const hnsznReceipt = createHash("sha256")
      .update(`HNSZN-CR|${hid}|${hnsvbReceipt}|${idmzConfigHash}|${ts}`)
      .digest("hex");

    // HNSGM-CR — Grandma Mode receipt (issued at deploy time; refreshed on lockdown)
    const hnsgmReceipt = createHash("sha256")
      .update(`HNSGM-CR|${hid}|${(grandmaDeviceMac ?? "").toUpperCase()}|${(guardianEmail ?? "").toLowerCase()}|${ts}`)
      .digest("hex");

    // HNSGF-CR — Governance fusion (partial; full fusion after all 8 heads are sealed)
    const hnsgfReceipt = createHash("sha256")
      .update(`HNSGF-CR|PARTIAL|${hid}|${hnsvbReceipt}|${hnsznReceipt}|${hnsgmReceipt}|${ts}`)
      .digest("hex");

    await db.execute(sql`
      INSERT INTO hns_deployments
        (home_id, owner_email, guardian_email, grandma_device_mac,
         vsf_site_hash, mnt_topology_hash, idmz_config,
         hnsvb_receipt, hnszn_receipt, hnsgm_receipt, hnsgf_receipt,
         posture, deployed_at, updated_at)
      VALUES (
        ${hid}, ${email},
        ${(guardianEmail ?? "").toLowerCase().trim()},
        ${(grandmaDeviceMac ?? "").toUpperCase().trim()},
        ${vsfSiteHash ?? ""}, ${mintTopologyHash ?? ""},
        ${idmzStr}::jsonb,
        ${hnsvbReceipt}, ${hnsznReceipt}, ${hnsgmReceipt}, ${hnsgfReceipt},
        'green', now(), now()
      )
      ON CONFLICT (home_id) DO UPDATE SET
        guardian_email     = EXCLUDED.guardian_email,
        grandma_device_mac = EXCLUDED.grandma_device_mac,
        vsf_site_hash      = EXCLUDED.vsf_site_hash,
        mnt_topology_hash  = EXCLUDED.mnt_topology_hash,
        idmz_config        = EXCLUDED.idmz_config,
        hnsvb_receipt      = EXCLUDED.hnsvb_receipt,
        hnszn_receipt      = EXCLUDED.hnszn_receipt,
        hnsgm_receipt      = EXCLUDED.hnsgm_receipt,
        hnsgf_receipt      = EXCLUDED.hnsgf_receipt,
        updated_at         = now()
    `);

    // Record deploy event
    await db.execute(sql`
      INSERT INTO hns_events (home_id, event_type, layer, receipt, detail)
      VALUES (${hid}, 'deployed', 'L1-L7+IDMZ', ${hnsvbReceipt},
              ${"Deployment record created; IDMZ configuration recorded; Grandma Mode receipt issued"})
    `);

    // Notify guardian
    const gEmail = (guardianEmail ?? "").toLowerCase().trim();
    if (gEmail) {
      sendMail({
        to: gEmail,
        subject: `[GP-HNS] Home Network Plan Recorded — ${hid}`,
        text: [
          `A Guardian Posse Home Network deployment record was created for Home ID: ${hid}`,
          ``,
          `HNSVB-CR Bridge:  ${hnsvbReceipt}`,
          `HNSZN-CR IDMZ:    ${hnsznReceipt}`,
          `HNSGM-CR Grandma: ${hnsgmReceipt}`,
          ``,
          `The receipt records supplied deployment and IDMZ configuration data; this API does not apply router, VLAN, or firewall settings.`,
          `Any VLAN details in the recorded configuration are configuration records, not confirmation of active network segmentation.`,
          ``,
          `You are listed as the designated guardian for this home network record.`,
        ].join("\n"),
      }).catch(() => {});
    }

    res.json({
      ok: true,
      homeId: hid,
      hnsvbReceipt,
      hnsznReceipt,
      hnsgmReceipt,
      hnsgfReceipt,
      posture: "green",
    });
  } catch (e) {
    console.error("[hns] deploy:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /hns/posture/:homeId ──────────────────────────────────────────────────
router.get("/hns/posture/:homeId", requireHnsIdentity, async (req: Request, res: Response) => {
  try {
    await ensureHnsTables();
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const { homeId } = req.params as { homeId: string };
    const row = await db.execute(sql`
      SELECT * FROM hns_deployments WHERE home_id = ${homeId} LIMIT 1
    `);
    if (row.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Home ID not found" });
      return;
    }

    // Ownership check: only the owner or a super admin may read posture + events
    const dep = row.rows[0] as { owner_email: string };
    if (dep.owner_email !== verifiedEmail && !isSuperAdminEmail(verifiedEmail)) {
      res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
      return;
    }

    const events = await db.execute(sql`
      SELECT event_type, layer, receipt, detail, created_at
      FROM hns_events WHERE home_id = ${homeId}
      ORDER BY created_at DESC LIMIT 20
    `);

    res.json({ ok: true, posture: row.rows[0], events: events.rows });
  } catch (e) {
    console.error("[hns] posture:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── POST /hns/grandma-lockdown ────────────────────────────────────────────────
// Emergency lockdown — records a lockdown request and issues HNSGM-CR.
// Only the home owner or a super admin may trigger lockdown.
router.post("/hns/grandma-lockdown", requireHnsIdentity, async (req: Request, res: Response) => {
  try {
    await ensureHnsTables();
    const verifiedEmail = ((req as any).verifiedEmail as string | undefined ?? "").toLowerCase().trim();
    const { homeId } = req.body as { homeId?: string };
    if (!homeId?.trim()) {
      res.status(400).json({ ok: false, error: "homeId required" });
      return;
    }

    const existing = await db.execute(sql`
      SELECT home_id, owner_email, guardian_email, grandma_device_mac, hnsvb_receipt
      FROM hns_deployments WHERE home_id = ${homeId.trim()} LIMIT 1
    `);
    if (existing.rows.length === 0) {
      res.status(404).json({ ok: false, error: "Home ID not found" });
      return;
    }
    const dep = existing.rows[0] as {
      home_id: string; owner_email: string; guardian_email: string;
      grandma_device_mac: string; hnsvb_receipt: string;
    };

    // Ownership check: only the home owner or a super admin may trigger lockdown
    if (dep.owner_email !== verifiedEmail && !isSuperAdminEmail(verifiedEmail)) {
      res.status(403).json({ ok: false, error: "Access denied — not the home owner" });
      return;
    }

    const ts = Date.now();
    const lockdownReceipt = createHash("sha256")
      .update(`HNSGM-CR|LOCKDOWN|${dep.home_id}|${dep.hnsvb_receipt}|${ts}`)
      .digest("hex");

    await db.execute(sql`
      UPDATE hns_deployments
      SET lockdown_active = true,
          posture = 'red',
          hnsgm_receipt = ${lockdownReceipt},
          updated_at = now()
      WHERE home_id = ${dep.home_id}
    `);

    await db.execute(sql`
      INSERT INTO hns_events (home_id, event_type, layer, receipt, detail)
      VALUES (${dep.home_id}, 'lockdown', 'ALL', ${lockdownReceipt},
              ${"Lockdown request recorded; guardian notification attempted; no router changes applied by this API"})
    `);

    // Notify guardian immediately
    if (dep.guardian_email) {
      sendMail({
        to: dep.guardian_email,
        subject: `🔴 [GP-HNS] LOCKDOWN REQUEST RECORDED — ${dep.home_id}`,
        text: [
          `A lockdown request was recorded for Home ID: ${dep.home_id}`,
          ``,
          `This API recorded the request but does not apply firewall or router changes. Check the router separately to confirm its state.`,
          ``,
          `HNSGM-CR Lockdown Receipt: ${lockdownReceipt}`,
          `Timestamp: ${new Date(ts).toISOString()}`,
          ``,
          `This record does not change router settings; use the router's own controls if network access needs to be changed.`,
        ].join("\n"),
        html: `<div style="background:#1a0000;padding:2em;border:2px solid #f43f5e;border-radius:8px">
          <h2 style="color:#f43f5e">🔴 Lockdown Request Recorded</h2>
          <p style="color:#fca5a5">Home ID: <strong>${dep.home_id}</strong></p>
          <p style="color:#fca5a5">The request was recorded by this API; no firewall or router changes were applied. Check the router separately to confirm its state.</p>
          <p style="color:#fca5a5;font-family:monospace;font-size:0.8em">HNSGM-CR: ${lockdownReceipt}</p>
        </div>`,
      }).catch(() => {});
    }

    res.json({ ok: true, lockdownReceipt, posture: "red" });
  } catch (e) {
    console.error("[hns] lockdown:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

// ── GET /hns/deployments ─────────────────────────────────────────────────────
router.get("/hns/deployments", requireAuth, requireSuperAdmin, async (_req: Request, res: Response) => {
  try {
    const rows = await db.execute(sql`
      SELECT id, home_id, owner_email, guardian_email, posture,
             lockdown_active, hnsvb_receipt, hnsgf_receipt, deployed_at, updated_at
      FROM hns_deployments ORDER BY deployed_at DESC LIMIT 200
    `);
    res.json({ ok: true, deployments: rows.rows });
  } catch (e) {
    console.error("[hns] deployments:", e);
    res.status(500).json({ ok: false, error: "Internal error" });
  }
});

export default router;
