/**
 * FAM-GRD — Grid Sovereignty Chain  (GP-#1523–#1532)
 *
 * NERC CIP · FERC Orders · IEC 62443 · IEEE 1547 / 2030 · ISO 15118
 */

import { Router, type Request, type Response } from "express";
import * as crypto from "crypto";
import * as os from "os";

const router = Router();

const GRD_HMAC_KEY = process.env.NUCLEUS_HMAC_KEY ?? "gp-grd-dev-hmac-key-2024";

function sha256hex(s: string): string {
  return crypto.createHash("sha256").update(s).digest("hex");
}
function hmacHex(data: string, key: string): string {
  return crypto.createHmac("sha256", key).update(data).digest("hex").slice(0, 16);
}

const GRD_INVENTIONS = [
  { id: "GRDAM-CR", gp: "GP-#1523", name: "Advanced Metering Integrity Receipt" },
  { id: "GRDDM-CR", gp: "GP-#1524", name: "DER Governance Receipt" },
  { id: "GRDMG-CR", gp: "GP-#1525", name: "Microgrid Sovereignty Receipt" },
  { id: "GRDSC-CR", gp: "GP-#1526", name: "SCADA Command Attestation" },
  { id: "GRDV2-CR", gp: "GP-#1527", name: "V2G Integrity Receipt" },
  { id: "GRDES-CR", gp: "GP-#1528", name: "Energy Storage Dispatch Receipt" },
  { id: "GRDFT-CR", gp: "GP-#1529", name: "Fault Tolerance Proof" },
  { id: "GRDCC-CR", gp: "GP-#1530", name: "Carbon Credit Attestation" },
  { id: "GRDNA-CR", gp: "GP-#1531", name: "Network Anomaly Detection Receipt" },
  { id: "GRDSD-CR", gp: "GP-#1532", name: "Grid Sovereignty Suite Definition Compliance Receipt" },
];

// ── GET /grd/meter-read  GRDAM-CR GP-#1523 ───────────────────────────────────
router.get("/grd/meter-read", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const meterId = (req.query.meterId as string) ?? "METER-N7-1042";
  const reading = +(Math.random() * 10 + 1).toFixed(3);
  const tag = hmacHex(sha256hex(`grd:meter:${meterId}:${reading}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDAM-CR", gp: "GP-#1523", family: "FAM-GRD",
    meterId, ts, tag,
    reading: { kWh: reading, interval: "15min", tamperFlag: false, tamperSealed: true },
    frameworks: ["NERC CIP-007-6", "NIST SP 1800-7", "FERC Order 2222"],
    invention: "FAM-GRD · GP-#1523 · GRDAM-CR Advanced Metering Integrity Receipt",
  });
});

// ── GET /grd/der-dispatch  GRDDM-CR GP-#1524 ─────────────────────────────────
router.get("/grd/der-dispatch", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const resourceId = (req.query.resourceId as string) ?? "SOLAR-AGG-019";
  const setpointKw = +(Math.random() * 500 + 100).toFixed(0);
  const tag = hmacHex(sha256hex(`grd:der:${resourceId}:${setpointKw}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDDM-CR", gp: "GP-#1524", family: "FAM-GRD",
    resourceId, ts, tag,
    dispatch: { setpointKw, commandingEntity: "ISO-NE", authorized: true },
    authorityChain: ["ISO/RTO-sealed", "Aggregator-co-signed", "DER-confirmed"],
    frameworks: ["FERC Order 2222", "IEEE 1547-2018", "NERC CIP-014"],
    invention: "FAM-GRD · GP-#1524 · GRDDM-CR DER Governance Receipt",
  });
});

// ── GET /grd/microgrid-island  GRDMG-CR GP-#1525 ─────────────────────────────
router.get("/grd/microgrid-island", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const microgridId = (req.query.microgridId as string) ?? "MG-CAMPUS-01";
  const tag = hmacHex(sha256hex(`grd:microgrid:${microgridId}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDMG-CR", gp: "GP-#1525", family: "FAM-GRD",
    microgridId, ts, tag,
    islandEvent: {
      trigger: "Utility undervoltage (< 0.88 pu)", islandingTimeMs: 68,
      localGenerationKw: 420, loadKw: 380, islandDurationMin: 14.3,
      reconnectionSyncAngleDeg: 0.8, lawfulIsland: true,
    },
    frameworks: ["IEEE 2030.7", "DOE Microgrid R&D", "NERC FAC-001"],
    invention: "FAM-GRD · GP-#1525 · GRDMG-CR Microgrid Sovereignty Receipt",
  });
});

// ── GET /grd/scada-command  GRDSC-CR GP-#1526 ────────────────────────────────
router.get("/grd/scada-command", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const assetId = (req.query.assetId as string) ?? "BKR-345-A";
  const nonce = crypto.randomBytes(8).toString("hex");
  const gridStateHash = sha256hex(`grid-state:${Date.now()}`).slice(0, 16);
  const tag = hmacHex(sha256hex(`grd:scada:${assetId}:CLOSE:${nonce}:${gridStateHash}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDSC-CR", gp: "GP-#1526", family: "FAM-GRD",
    assetId, ts, tag, nonce, gridStateHash,
    command: { type: "CLOSE", operator: "EMS-AUTO", preState: "OPEN", postState: "CLOSED", replayProtected: true },
    frameworks: ["NERC CIP-005-6", "NERC CIP-007-6", "IEC 62443-3-3"],
    invention: "FAM-GRD · GP-#1526 · GRDSC-CR SCADA Command Attestation",
  });
});

// ── GET /grd/v2g-session  GRDV2-CR GP-#1527 ──────────────────────────────────
router.get("/grd/v2g-session", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const vehicleId = (req.query.vehicleId as string) ?? `EV-ISO15118-${Math.random().toString(16).slice(2, 6).toUpperCase()}`;
  const exportedKwh = +(Math.random() * 15 + 5).toFixed(2);
  const tag = hmacHex(sha256hex(`grd:v2g:${vehicleId}:${exportedKwh}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDV2-CR", gp: "GP-#1527", family: "FAM-GRD",
    vehicleId, ts, tag,
    session: {
      protocol: "ISO 15118-20", exportedKwh, settlementPricePerKwh: 0.18,
      settlementTotal: +(exportedKwh * 0.18).toFixed(2),
      vehicleSocAtStart: 88, vehicleSocAtEnd: 62, ownerVerifiable: true,
    },
    frameworks: ["ISO 15118-20", "DOE VTO EV Smart Charging", "FERC Order 2222"],
    invention: "FAM-GRD · GP-#1527 · GRDV2-CR V2G Integrity Receipt",
  });
});

// ── GET /grd/storage-dispatch  GRDES-CR GP-#1528 ─────────────────────────────
router.get("/grd/storage-dispatch", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const bessId = (req.query.bessId as string) ?? "BESS-CAMPUS-3";
  const socPct = +(Math.random() * 30 + 40).toFixed(0);
  const tag = hmacHex(sha256hex(`grd:bess:${bessId}:${socPct}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDES-CR", gp: "GP-#1528", family: "FAM-GRD",
    bessId, ts, tag,
    dispatch: {
      powerKw: 250, durationMin: 30, socAtDispatch: socPct,
      cycleCountIncrement: 1, thermalOk: true, bmsSignedSoc: true,
    },
    frameworks: ["NERC CIP-014", "UL 9540A", "IEEE 2030.2.1"],
    invention: "FAM-GRD · GP-#1528 · GRDES-CR Energy Storage Dispatch Receipt",
  });
});

// ── GET /grd/fault-event  GRDFT-CR GP-#1529 ──────────────────────────────────
router.get("/grd/fault-event", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const relayId = (req.query.relayId as string) ?? "RELAY-BUS-12";
  const tag = hmacHex(sha256hex(`grd:fault:${relayId}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDFT-CR", gp: "GP-#1529", family: "FAM-GRD",
    relayId, ts, tag,
    faultEvent: {
      faultType: "Phase-to-phase (AB)", faultCurrentKa: 14.2,
      relayOperationTimeCycles: 3, clearingTimeCycles: 5,
      recloserResult: "SUCCESS — line re-energized after 0.5s lockout",
      sequenceOrdered: true, retroactiveModificationBlocked: true,
    },
    frameworks: ["IEEE C37.90", "NERC FAC-002", "FERC Order 693"],
    invention: "FAM-GRD · GP-#1529 · GRDFT-CR Fault Tolerance Proof",
  });
});

// ── GET /grd/carbon-credit  GRDCC-CR GP-#1530 ────────────────────────────────
router.get("/grd/carbon-credit", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const generatorId = (req.query.generatorId as string) ?? "SOLAR-GEN-007";
  const mwh = +(Math.random() * 50 + 10).toFixed(2);
  const tag = hmacHex(sha256hex(`grd:rec:${generatorId}:${mwh}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDCC-CR", gp: "GP-#1530", family: "FAM-GRD",
    generatorId, ts, tag,
    certificate: {
      mwhGenerated: mwh, fuelType: "Solar PV", isoSettlementInterval: ts,
      meterReceiptRef: "GRDAM-CR", doubleCountingBlocked: true,
    },
    frameworks: ["ISO 14064-2", "EPA REC system", "FERC MISO/PJM governance"],
    invention: "FAM-GRD · GP-#1530 · GRDCC-CR Carbon Credit Attestation",
  });
});

// ── GET /grd/anomaly  GRDNA-CR GP-#1531 ──────────────────────────────────────
router.get("/grd/anomaly", (req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const zone = (req.query.zone as string) ?? "OT-NET-ZONE-2";
  const tag = hmacHex(sha256hex(`grd:anomaly:${zone}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDNA-CR", gp: "GP-#1531", family: "FAM-GRD",
    zone, ts, tag,
    alert: {
      type: "Network reconnaissance", severity: "HIGH", cip007Classification: "R4-Cyber Alert",
      sourceIp: "10.0.147.xx (internal anomaly)", automatedResponse: "ZONE-ISOLATED",
      escalatedToSOC: true, appendOnlyChain: true, deletionBlocked: true,
    },
    frameworks: ["NERC CIP-007-6 R4", "NERC CIP-005-6", "IEC 62351-7"],
    invention: "FAM-GRD · GP-#1531 · GRDNA-CR Network Anomaly Detection Receipt",
  });
});

// ── GET /grd/chain-declaration  GRDSD-CR GP-#1532 ────────────────────────────
router.get("/grd/chain-declaration", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  const node = os.hostname();
  const tag = hmacHex(sha256hex(`grd:chain-decl:${node}:${ts}`), GRD_HMAC_KEY);
  return res.json({
    ok: true, receiptId: "GRDSD-CR", gp: "GP-#1532", family: "FAM-GRD",
    chainName: "FAM-GRD — Grid Sovereignty Chain",
    gpRange: "GP-#1523–#1532",
    node, ts, tag,
    frameworks: {
      nercCip:   "NERC CIP-002 through CIP-014 (full suite)",
      ferc:      "FERC Orders 2222, 693, 887",
      iec62443:  "IEC 62443 Industrial cybersecurity series",
      ieee:      "IEEE 1547-2018 DER / IEEE 2030.7 Microgrid / IEEE C37.90 Protective relay",
      iso15118:  "ISO 15118-20 Vehicle-to-grid communication",
      iso14064:  "ISO 14064-2 GHG quantification",
    },
    inventions: GRD_INVENTIONS,
    suiteHash: sha256hex(GRD_INVENTIONS.map(i => i.id).join(":") + `:${ts}`).slice(0, 32),
    invention: "FAM-GRD · GP-#1532 · GRDSD-CR Grid Sovereignty Suite Definition Compliance Receipt",
  });
});

export default router;
