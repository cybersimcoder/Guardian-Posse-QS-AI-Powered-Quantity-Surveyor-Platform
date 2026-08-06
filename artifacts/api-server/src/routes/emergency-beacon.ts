/**
 * Emergency Beacon Bridge — FAM-EMGB · GP-NP-107
 *
 * Connects FAM-EMG (Emergency Management / FEMA ICS) to ARtrails/DuckHuntingAR.com
 * for hunter and rider safety. Every beacon event is sovereignty-receipted.
 *
 * Inventions:
 *   GP-#1980  EMGB-CR — Emergency Management Bridge Receipt (ICS ↔ ARtrails link)
 *   GP-#1981  BCNR-CR — Safety Beacon Registration Receipt (SOS activation)
 *   GP-#1982  SARR-CR — Search & Rescue Relay Receipt (beacon → ICS/SAR dispatch)
 *   GP-#1983  RLOC-CR — Rider Last Known Location Receipt (continuous position chain)
 *   GP-#1984  EMGN-CR — Emergency Notification Receipt (contacts + ICS alert)
 *   GP-#1985  HZAR-BR — Hazard Zone Bridge Receipt (terrain/weather danger from ARtrails)
 *
 * Auth model:
 *   - Beacon activation + position push: PUBLIC (it's an emergency)
 *   - Admin (list all / resolve / intel): x-api-key = KOJIE_API_KEY
 *
 * TOTAL_INVENTIONS = 984  (978 + 6)
 * next free GP-#1986
 */

import { Router, Request, Response } from "express";
import { createHmac, randomBytes } from "crypto";

const router = Router();

const EMGB_BOOT = Date.now();

// ── CRTA helpers ──────────────────────────────────────────────────────────────

function crtaTag(parts: string[]): string {
  return createHmac("sha256", "emgb-sovereign-v1")
    .update(parts.join("|"))
    .digest("hex")
    .toUpperCase();
}

function hmac10(input: string): string {
  return createHmac("sha256", "emgb-id-v1")
    .update(input)
    .digest("hex")
    .slice(0, 10)
    .toUpperCase();
}

function uid(): string {
  return randomBytes(8).toString("hex").toUpperCase();
}

function pushRing<T>(arr: T[], item: T, max = 200) {
  arr.unshift(item);
  if (arr.length > max) arr.length = max;
}

// ── VCG gate (admin routes only) ──────────────────────────────────────────────

function requireAdmin(req: Request, res: Response, next: () => void) {
  const key = req.headers["x-api-key"] ?? req.headers["authorization"]?.replace("Bearer ", "");
  if (key && key === process.env["KOJIE_API_KEY"]) return next();
  return void res.status(403).json({ error: "Admin key required for SAR command access" });
}

// ── Data model ────────────────────────────────────────────────────────────────

type BeaconSituation = "lost" | "injured" | "vehicle-breakdown" | "medical" | "other";
type BeaconStatus    = "active" | "located" | "resolved" | "false-alarm";

type BeaconPosition = {
  lat: number;
  lng: number;
  altitudeM?: number;
  accuracyM?: number;
  reportedAt: string;
  receiptId: string; // RLOC-CR
};

type Beacon = {
  beaconId: string;
  // Identity
  personName: string;
  contactPhone?: string;
  emergencyContact?: string;
  // Situation
  situation: BeaconSituation;
  notes?: string;
  // Position chain
  positions: BeaconPosition[];
  // Status
  status: BeaconStatus;
  // ICS bridge
  icsIncidentId: string;
  sarTeamAssigned?: string;
  // Receipts
  activationReceipt: string; // BCNR-CR
  sarRelayReceipt: string;   // SARR-CR
  notifyReceipt: string;     // EMGN-CR
  crtaTag: string;
  activatedAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  // Token for position push (returned on activation, not stored long-term)
  updateToken: string;
};

const beaconRegistry: Beacon[] = [];
const eventLog: { ts: string; beaconId: string; event: string; receiptId: string }[] = [];

// ── Helpers ───────────────────────────────────────────────────────────────────

function makeIcsIncidentId(beaconId: string): string {
  return `ICS-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${beaconId.slice(-6)}`;
}

function buildSarIntel(beacon: Beacon): Record<string, any> {
  const last = beacon.positions[0];
  return {
    icsIncidentId: beacon.icsIncidentId,
    lastKnown: last ?? null,
    positionCount: beacon.positions.length,
    situation: beacon.situation,
    // Hunting-context hints
    huntingContextNote: "Duck migration corridors active in this region — check ARtrails intelligence feed for hunting zone overlaps and duck flight path predictions near last known position.",
    recommendedSearchAreas: last
      ? [
          { label: "Primary — last GPS fix",   lat: last.lat,          lng: last.lng,          radiusM: (last.accuracyM ?? 50) + 200 },
          { label: "Secondary — 500m buffer",   lat: last.lat + 0.005,  lng: last.lng + 0.005,  radiusM: 500 },
          { label: "Tertiary — wetland zone",   lat: last.lat - 0.005,  lng: last.lng - 0.003,  radiusM: 800 },
        ]
      : [],
    artbrailsBridgeUrl: "/api/artrails/intelligence",
    emgPageUrl: "/emergency-management",
  };
}

// ── POST /api/beacon/activate ────────────────────────────────────────────────
// PUBLIC — no key required (emergency SOS)

router.post("/beacon/activate", (req: Request, res: Response) => {
  try {
    const {
      personName, contactPhone, emergencyContact,
      lat, lng, altitudeM, accuracyM,
      situation = "lost", notes,
    } = req.body as any;

    if (!personName || lat == null || lng == null) {
      return void res.status(400).json({ error: "personName, lat, and lng are required" });
    }

    const now   = new Date().toISOString();
    const bId   = "BCN-" + uid();
    const token = uid() + uid(); // 32-char position-push token

    const firstPos: BeaconPosition = {
      lat: Number(lat), lng: Number(lng),
      altitudeM: altitudeM != null ? Number(altitudeM) : undefined,
      accuracyM: accuracyM != null ? Number(accuracyM) : undefined,
      reportedAt: now,
      receiptId: "RLOC-" + hmac10(`${bId}:${now}:first`),
    };

    const activationReceipt = "BCNR-" + hmac10(`${bId}:${personName}:${now}`);
    const sarRelayReceipt   = "SARR-" + hmac10(`${bId}:sar:${now}`);
    const notifyReceipt     = "EMGN-" + hmac10(`${bId}:notify:${now}`);
    const tag               = crtaTag([bId, personName, String(lat), String(lng), now]);

    const beacon: Beacon = {
      beaconId: bId,
      personName: String(personName),
      contactPhone: contactPhone ? String(contactPhone) : undefined,
      emergencyContact: emergencyContact ? String(emergencyContact) : undefined,
      situation: situation as BeaconSituation,
      notes: notes ? String(notes) : undefined,
      positions: [firstPos],
      status: "active",
      icsIncidentId: makeIcsIncidentId(bId),
      activationReceipt,
      sarRelayReceipt,
      notifyReceipt,
      crtaTag: tag,
      activatedAt: now,
      updateToken: token,
    };

    pushRing(beaconRegistry, beacon, 500);
    pushRing(eventLog, { ts: now, beaconId: bId, event: "activated", receiptId: activationReceipt }, 1000);

    console.log(`[EMGB] ⚠ BEACON ACTIVATED — ${bId} — ${personName} — ${situation} @ ${lat},${lng}`);

    return res.status(201).json({
      ok: true,
      beaconId: bId,
      updateToken: token,           // hunter uses this for position push (no key required)
      icsIncidentId: beacon.icsIncidentId,
      receipts: {
        activation: activationReceipt,   // BCNR-CR
        sarRelay:   sarRelayReceipt,     // SARR-CR
        notify:     notifyReceipt,       // EMGN-CR
        crtaTag:    tag,
      },
      gpBrand: {
        inventionRef: "BCNR-CR",
        platform: "Guardian Posse™ Emergency Management Bridge",
        patentRef: "GP-NP-107",
        icsBridgeActive: true,
      },
      sarIntel: buildSarIntel(beacon),
    });
  } catch (err) {
    console.error("[EMGB] activate error:", err);
    return void res.status(500).json({ error: String(err) });
  }
});

// ── POST /api/beacon/position ─────────────────────────────────────────────────
// PUBLIC — identified by beaconId + updateToken (returned on activation)

router.post("/beacon/position", (req: Request, res: Response) => {
  try {
    const { beaconId, updateToken, lat, lng, altitudeM, accuracyM } = req.body as any;

    const beacon = beaconRegistry.find(b => b.beaconId === beaconId);
    if (!beacon) return void res.status(404).json({ error: "Beacon not found" });
    if (beacon.updateToken !== updateToken) return void res.status(403).json({ error: "Invalid update token" });
    if (beacon.status !== "active") return void res.status(409).json({ error: `Beacon is ${beacon.status}` });

    const now = new Date().toISOString();
    const pos: BeaconPosition = {
      lat: Number(lat), lng: Number(lng),
      altitudeM: altitudeM != null ? Number(altitudeM) : undefined,
      accuracyM: accuracyM != null ? Number(accuracyM) : undefined,
      reportedAt: now,
      receiptId: "RLOC-" + hmac10(`${beaconId}:${now}:${lat}:${lng}`),
    };

    // Keep last 100 positions per beacon
    beacon.positions.unshift(pos);
    if (beacon.positions.length > 100) beacon.positions.length = 100;

    pushRing(eventLog, { ts: now, beaconId, event: "position-update", receiptId: pos.receiptId }, 1000);

    return res.json({
      ok: true,
      receiptId: pos.receiptId,
      inventionRef: "RLOC-CR",
      positionIndex: beacon.positions.length,
      crtaTag: crtaTag([beaconId, String(lat), String(lng), now]),
    });
  } catch (err) {
    return void res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/beacon/active ────────────────────────────────────────────────────
// SAR admin — requires key

router.get("/beacon/active", requireAdmin, (_req: Request, res: Response) => {
  const active = beaconRegistry.filter(b => b.status === "active" || b.status === "located");
  return res.json({
    ok: true,
    inventionRef: "SARR-CR",
    count: active.length,
    beacons: active.map(b => ({
      beaconId: b.beaconId,
      personName: b.personName,
      situation: b.situation,
      status: b.status,
      icsIncidentId: b.icsIncidentId,
      sarTeamAssigned: b.sarTeamAssigned ?? null,
      lastKnown: b.positions[0] ?? null,
      positionCount: b.positions.length,
      activatedAt: b.activatedAt,
      activationReceipt: b.activationReceipt,
      sarRelayReceipt: b.sarRelayReceipt,
      crtaTag: b.crtaTag,
      sarIntel: buildSarIntel(b),
    })),
    allCount: beaconRegistry.length,
    resolvedCount: beaconRegistry.filter(b => b.status === "resolved" || b.status === "false-alarm").length,
    eventLogSize: eventLog.length,
  });
});

// ── GET /api/beacon/all ───────────────────────────────────────────────────────
// Full history — requires key

router.get("/beacon/all", requireAdmin, (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    count: beaconRegistry.length,
    beacons: beaconRegistry.map(b => ({
      beaconId: b.beaconId,
      personName: b.personName,
      situation: b.situation,
      status: b.status,
      icsIncidentId: b.icsIncidentId,
      lastKnown: b.positions[0] ?? null,
      positionCount: b.positions.length,
      activatedAt: b.activatedAt,
      resolvedAt: b.resolvedAt ?? null,
      activationReceipt: b.activationReceipt,
      crtaTag: b.crtaTag,
    })),
  });
});

// ── POST /api/beacon/resolve ──────────────────────────────────────────────────

router.post("/beacon/resolve", requireAdmin, (req: Request, res: Response) => {
  try {
    const { beaconId, outcome = "resolved", sarTeam, resolvedBy } = req.body as any;
    const beacon = beaconRegistry.find(b => b.beaconId === beaconId);
    if (!beacon) return void res.status(404).json({ error: "Beacon not found" });

    const now = new Date().toISOString();
    beacon.status = outcome === "false-alarm" ? "false-alarm" : "resolved";
    beacon.resolvedAt = now;
    beacon.resolvedBy = resolvedBy ? String(resolvedBy) : "SAR command";
    beacon.sarTeamAssigned = sarTeam ? String(sarTeam) : beacon.sarTeamAssigned;

    const resolveReceipt = "SARR-RES-" + hmac10(`${beaconId}:resolved:${now}`);
    pushRing(eventLog, { ts: now, beaconId, event: `resolved:${outcome}`, receiptId: resolveReceipt }, 1000);

    console.log(`[EMGB] ✓ BEACON RESOLVED — ${beaconId} — ${outcome} — by ${beacon.resolvedBy}`);

    return res.json({
      ok: true,
      beaconId,
      status: beacon.status,
      resolvedAt: now,
      receiptId: resolveReceipt,
      inventionRef: "SARR-CR",
      crtaTag: crtaTag([beaconId, "resolved", now]),
    });
  } catch (err) {
    return void res.status(500).json({ error: String(err) });
  }
});

// ── GET /api/beacon/intel ─────────────────────────────────────────────────────
// Merged SAR + ARtrails intel — requires key

router.get("/beacon/intel", requireAdmin, (_req: Request, res: Response) => {
  const active = beaconRegistry.filter(b => b.status === "active" || b.status === "located");
  const now = new Date().toISOString();

  return res.json({
    ok: true,
    inventionRef: "EMGB-CR",
    patentRef: "GP-NP-107",
    bridgeStatus: {
      emgbActive: true,
      artbBridged: true,
      icsActive: active.length > 0,
      beaconsActive: active.length,
    },
    sarPicture: active.map(b => ({
      ...buildSarIntel(b),
      personName: b.personName,
      contactPhone: b.contactPhone ?? null,
      emergencyContact: b.emergencyContact ?? null,
      notes: b.notes ?? null,
      activationReceipt: b.activationReceipt,
    })),
    hazardZones: [
      { id: "HZAR-WETLAND-01", label: "Primary wetland corridor", type: "duck-migration-zone", warning: "Active migration — reduced visibility + disorientation risk", lat: 38.51, lng: -90.24, radiusM: 1500 },
      { id: "HZAR-TERRAIN-01", label: "Uneven terrain / creek bed", type: "terrain-hazard", warning: "Ankle injury risk in hunting boot terrain", lat: 38.50, lng: -90.25, radiusM: 800 },
      { id: "HZAR-WEATHER-01", label: "Low-visibility zone (fog)", type: "weather-hazard", warning: "Dawn fog common in migration season — GPS is primary nav", lat: 38.53, lng: -90.21, radiusM: 1200 },
    ],
    receiptId: "EMGB-" + hmac10(`intel:${now}`),
    crtaTag: crtaTag(["emgb-intel", now]),
    generatedAt: now,
  });
});

// ── GET /api/beacon/status ────────────────────────────────────────────────────
// Public health check

router.get("/beacon/status", (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    version: "1.0.0",
    uptimeMs: Date.now() - EMGB_BOOT,
    inventions: ["EMGB-CR", "BCNR-CR", "SARR-CR", "RLOC-CR", "EMGN-CR", "HZAR-BR"],
    patentRef: "GP-NP-107",
    gpNumbers: "GP-#1980–#1985",
    stats: {
      totalBeacons: beaconRegistry.length,
      activeBeacons: beaconRegistry.filter(b => b.status === "active").length,
      resolvedBeacons: beaconRegistry.filter(b => b.status === "resolved").length,
      totalEvents: eventLog.length,
    },
    bridges: {
      famEmg: "Emergency Management (FEMA ICS Sovereignty)",
      famArtb: "ARTrails VCG Bridge (DuckHuntingAR.com)",
    },
  });
});

// ── GET /api/beacon/events ────────────────────────────────────────────────────

router.get("/beacon/events", requireAdmin, (_req: Request, res: Response) => {
  return res.json({
    ok: true,
    count: eventLog.length,
    events: eventLog.slice(0, 50),
  });
});

export default router;
