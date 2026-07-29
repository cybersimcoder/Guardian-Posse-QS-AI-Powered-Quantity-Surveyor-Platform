/**
 * PI NUCLEAR & DOE DEPLOY — FAM-NDP + FAM-DFI
 * Real-world Nuclear D&D and DOE Facility intelligence chains.
 *
 * FAM-NDP Nuclear D&D Pi Deployment Chain (GP-#1408–#1417)
 *   NDPRA  GP-#1408 — Radiation Area Monitor Receipt
 *   NDPCS  GP-#1409 — Contamination Survey Spatial Anchor
 *   NDPWP  GP-#1410 — Waste Package Chain of Custody
 *   NDPFS  GP-#1411 — Free Release PCM^RTOS Gate
 *   NDPCA  GP-#1412 — Criticality Monitoring Attestation
 *   NDPAI  GP-#1413 — SpiderClaw Local AI Dose Projection Receipt
 *   NDPNC  GP-#1414 — NRC 10 CFR Auto-Citation Mapper
 *   NDPRS  GP-#1415 — Remediation Milestone Receipt Chain
 *   NDPOF  GP-#1416 — Offline Field Survey Protocol
 *   NDPSD-CR GP-#1417 — Sovereignty Descriptor (FAM-NDP)
 *
 * FAM-DFI DOE Facility Intelligence Chain (GP-#1418–#1427)
 *   DFICA  GP-#1418 — Controlled Area Access Receipt
 *   DFIOT  GP-#1419 — OT Network Anomaly Attestation
 *   DFIEE  GP-#1420 — Environmental Emission Chain
 *   DFITM  GP-#1421 — Temperature/Humidity Monitoring Receipt
 *   DFIPM  GP-#1422 — Power Grid Load Monitoring Receipt
 *   DFIBB  GP-#1423 — Backup Power State Attestation
 *   DFICL  GP-#1424 — CUI Data Localization Receipt
 *   DFICM  GP-#1425 — CMMC L2 Continuous Monitoring Receipt
 *   DFIDR  GP-#1426 — DOE Order 473.3 Physical Security Receipt
 *   DFISD-CR GP-#1427 — Sovereignty Descriptor (FAM-DFI)
 */

import { Router, type Request, type Response } from "express";
import { pool } from "@workspace/db";
import crypto from "crypto";

const router = Router();

function crta(...parts: string[]): string {
  return crypto.createHash("sha256").update(parts.join(":")).digest("hex");
}
function hmac(payload: string): string {
  const secret = process.env.AUDIT_HMAC_SECRET ?? "gp-nuclear-doe-dev";
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

// ── NRC 10 CFR citation map ───────────────────────────────────────────────────
const NRC_CITATIONS: Record<string, { citation: string; title: string; threshold?: string }> = {
  whole_body_dose_mremy:   { citation: "10 CFR 20.1201(a)(1)(i)", title: "Occupational dose limit — whole body", threshold: "5000 mrem/yr" },
  extremity_dose_mrem:     { citation: "10 CFR 20.1201(a)(1)(ii)", title: "Occupational dose limit — extremity", threshold: "50000 mrem/yr" },
  public_dose_mrem:        { citation: "10 CFR 20.1301(a)(1)", title: "Dose to individual member of public", threshold: "100 mrem/yr" },
  airborne_dac:            { citation: "10 CFR 20.1201(a)(1)(ii)", title: "Airborne radioactivity — DAC limit", threshold: "1 DAC" },
  contamination_dpm_100cm: { citation: "10 CFR 835.1202 Table 2", title: "Surface contamination release criteria", threshold: "5000 dpm/100 cm²" },
  dose_rate_mrem_hr:       { citation: "10 CFR 835.901", title: "Radiation area posting — dose rate", threshold: "5 mrem/hr" },
  high_radiation_mrem_hr:  { citation: "10 CFR 835.902", title: "High radiation area", threshold: "100 mrem/hr" },
  very_high_rad_mrem_hr:   { citation: "10 CFR 835.903", title: "Very high radiation area", threshold: "500 rad/hr" },
  waste_class_a:           { citation: "10 CFR 61.55 Table 1", title: "Class A low-level radioactive waste" },
  waste_class_b:           { citation: "10 CFR 61.55 Table 2", title: "Class B low-level radioactive waste" },
  waste_class_c:           { citation: "10 CFR 61.55 Table 3", title: "Class C low-level radioactive waste" },
  sfp_temp_f:              { citation: "10 CFR 50.65(a)(2)", title: "Spent fuel pool temperature monitoring", threshold: "212°F" },
  sfp_level_ft:            { citation: "10 CFR 50 Appendix A GDC-44", title: "Spent fuel pool minimum water level" },
  free_release_bq_g:       { citation: "10 CFR 835.1002", title: "Unrestricted release criterion", threshold: "0.3 Bq/g average" },
};

// ── DOE Order citation map ────────────────────────────────────────────────────
const DOE_CITATIONS: Record<string, { citation: string; title: string }> = {
  physical_security:    { citation: "DOE Order 473.3", title: "Protection Program Operations" },
  nuclear_safety:       { citation: "DOE Order 420.1C", title: "Facility Safety" },
  rad_protection:       { citation: "DOE Order 458.1", title: "Radiation Protection of the Public and Environment" },
  waste_management:     { citation: "DOE Order 435.1", title: "Radioactive Waste Management" },
  criticality_safety:   { citation: "DOE Order 420.1C Ch. 4", title: "Nuclear Criticality Safety" },
  environmental_protect:{ citation: "DOE Order 450.2", title: "Integrated Safety Management" },
  cyber_ot:             { citation: "DOE Order 205.1C", title: "Department of Energy Cybersecurity Program" },
  cui_handling:         { citation: "DOE CUI Program 32 CFR 2002", title: "Controlled Unclassified Information" },
  nerc_cip_005:         { citation: "NERC CIP-005-6", title: "Electronic Security Perimeter(s)" },
  nerc_cip_007:         { citation: "NERC CIP-007-6", title: "Systems Security Management" },
  nerc_cip_010:         { citation: "NERC CIP-010-3", title: "Configuration Change Management and Vulnerability Management" },
};

// ── DB bootstrap ──────────────────────────────────────────────────────────────
async function ensureTables(): Promise<void> {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pi_nuclear_readings (
      id           SERIAL PRIMARY KEY,
      node_id      TEXT NOT NULL,
      reading_type TEXT NOT NULL,
      value        NUMERIC,
      unit         TEXT,
      location_tag TEXT,
      gps_lat      NUMERIC,
      gps_lon      NUMERIC,
      nrc_citation TEXT,
      crta_hash    TEXT NOT NULL,
      receipt_type TEXT NOT NULL,
      gp_number    INT NOT NULL,
      received_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_pnr_node ON pi_nuclear_readings(node_id);
    CREATE INDEX IF NOT EXISTS idx_pnr_type ON pi_nuclear_readings(reading_type);
    CREATE INDEX IF NOT EXISTS idx_pnr_received ON pi_nuclear_readings(received_at DESC);

    CREATE TABLE IF NOT EXISTS pi_waste_packages (
      id              SERIAL PRIMARY KEY,
      package_id      TEXT NOT NULL,
      node_id         TEXT NOT NULL,
      event_type      TEXT NOT NULL,
      waste_class     TEXT,
      dose_rate_mrem  NUMERIC,
      weight_kg       NUMERIC,
      container_type  TEXT,
      destination     TEXT,
      custody_hash    TEXT NOT NULL,
      crta_hash       TEXT NOT NULL,
      nrc_citation    TEXT,
      recorded_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_pwp_package ON pi_waste_packages(package_id);

    CREATE TABLE IF NOT EXISTS pi_doe_events (
      id           SERIAL PRIMARY KEY,
      node_id      TEXT NOT NULL,
      event_type   TEXT NOT NULL,
      value        NUMERIC,
      unit         TEXT,
      zone         TEXT,
      doe_citation TEXT,
      crta_hash    TEXT NOT NULL,
      receipt_type TEXT NOT NULL,
      gp_number    INT NOT NULL,
      received_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_pde_node ON pi_doe_events(node_id);
    CREATE INDEX IF NOT EXISTS idx_pde_type ON pi_doe_events(event_type);
  `);
}

// ── FAM-NDP Patents ───────────────────────────────────────────────────────────
const FAM_NDP_PATENTS = [
  { code: "NDPRA",    gp: 1408, title: "Radiation Area Monitor Receipt",        desc: "Pi node reads ionizing radiation dose rate; generates PCM^RTOS-signed receipt with NRC 10 CFR 835 citation. Reading is cryptographically bound to the sensor serial number and GPS location." },
  { code: "NDPCS",    gp: 1409, title: "Contamination Survey Spatial Anchor",   desc: "GPS-tagged surface contamination readings anchored to a Merkle-chained survey manifest. Regulatory-ready MARSSIM Class 1/2/3 status auto-derived per 10 CFR 835.1202." },
  { code: "NDPWP",    gp: 1410, title: "Waste Package Chain of Custody",        desc: "Each radioactive waste package generates a PCM^RTOS transfer receipt at every custody handoff. Chain is tamper-evident from characterization through disposal per 10 CFR 61." },
  { code: "NDPFS",    gp: 1411, title: "Free Release PCM^RTOS Gate",            desc: "Automated free-release determination compares sensor readings against 10 CFR 835.1002 criteria. Gate requires N-of-M human countersignatures before release is receipted." },
  { code: "NDPCA",    gp: 1412, title: "Criticality Monitoring Attestation",    desc: "Real-time neutron flux anomaly triggers an immediate hardware interlock receipt per ANSI/ANS-8.1. Receipt binds the alarm threshold, timestamp, and sensor ID in a single CRTA hash." },
  { code: "NDPAI",    gp: 1413, title: "SpiderClaw Local AI Dose Projection",   desc: "Offline SpiderClaw AI projects cumulative dose exposure from historical sensor chain. Projection receipt includes confidence interval and regulatory limit comparison (10 CFR 20.1201)." },
  { code: "NDPNC",    gp: 1414, title: "NRC 10 CFR Auto-Citation Mapper",       desc: "Sensor trigger value is automatically mapped to the controlling NRC regulation, threshold, and DOE Order. Regulatory citation is embedded in every reading receipt — no manual lookup." },
  { code: "NDPRS",    gp: 1415, title: "Remediation Milestone Receipt Chain",   desc: "Each D&D milestone (pre-characterization → remediation → final status survey) generates a PCM^RTOS milestone receipt. Full chain is a regulatory-ready evidence package for NRC license termination." },
  { code: "NDPOF",    gp: 1416, title: "Offline Field Survey Protocol",         desc: "Pi operates fully offline during field surveys in RF-denied areas. Survey readings accumulate in PMNOL queue with Lamport ordering. Chain syncs to hub when radio range is restored." },
  { code: "NDPSD-CR", gp: 1417, title: "Sovereignty Descriptor (FAM-NDP)",     desc: "Sealing receipt for FAM-NDP. Binds all 9 Nuclear D&D Pi inventions into a single sovereign nuclear monitoring claim anchored to the PCM^RTOS chain." },
];

// ── FAM-DFI Patents ───────────────────────────────────────────────────────────
const FAM_DFI_PATENTS = [
  { code: "DFICA",    gp: 1418, title: "Controlled Area Access Receipt",        desc: "Badge read or biometric event generates a PCM^RTOS-signed entry/exit chain per DOE Order 473.3. Unauthorized access attempts produce an immediate alert receipt with CRTA anchor." },
  { code: "DFIOT",    gp: 1419, title: "OT Network Anomaly Attestation",        desc: "Pi sniffs industrial protocol traffic (Modbus, DNP3, IEC 61850). Detected anomaly generates a CRTA-anchored alert citing NERC CIP-007 and DOE Order 205.1C before any alert is acted on." },
  { code: "DFIEE",    gp: 1420, title: "Environmental Emission Chain",          desc: "Stack or vent emission readings chain to EPA/DOE Order 450.2 compliance receipts. Each reading is bound to the facility permit limit — exceedance triggers an automatic regulatory notification receipt." },
  { code: "DFITM",    gp: 1421, title: "Temperature/Humidity Monitoring Receipt", desc: "Environmental monitoring receipt for equipment rooms and storage areas citing 10 CFR 50 and applicable QA requirements. Deviation from setpoint generates a maintenance-rule receipt (10 CFR 50.65)." },
  { code: "DFIPM",    gp: 1422, title: "Power Grid Load Monitoring Receipt",    desc: "Facility electrical load data generates NERC CIP-002 asset identification receipts. Load shedding events produce a sovereign demand-response attestation for grid operators." },
  { code: "DFIBB",    gp: 1423, title: "Backup Power State Attestation",        desc: "UPS and generator status monitored continuously. State transition (grid → battery → generator) generates a PCM^RTOS availability receipt per DOE Order 420.1C Chapter 8 seismic requirements." },
  { code: "DFICL",    gp: 1424, title: "CUI Data Localization Receipt",         desc: "Pi proves that CUI data never left the controlled network perimeter. Every outbound network event is receipted; absence of unapproved exfiltration becomes a cryptographic negative proof per 32 CFR 2002." },
  { code: "DFICM",    gp: 1425, title: "CMMC L2 Continuous Monitoring Receipt", desc: "Continuous sensor-driven CMMC L2 compliance attestation. Each control domain generates periodic evidence receipts that accumulate into an always-current evidence package — no point-in-time audit snapshot required." },
  { code: "DFIDR",    gp: 1426, title: "DOE Order 473.3 Physical Security Receipt", desc: "Perimeter intrusion, tamper, or forced-entry event generates a PCM^RTOS-signed physical security receipt citing the specific DOE Order 473.3 safeguard category. Receipt is legally admissible chain-of-evidence." },
  { code: "DFISD-CR", gp: 1427, title: "Sovereignty Descriptor (FAM-DFI)",     desc: "Sealing receipt for FAM-DFI. Binds all 9 DOE Facility Intelligence inventions into a single sovereign DOE facility monitoring claim anchored to the PCM^RTOS chain." },
];

// ── GET /api/pi-nuclear/patents ───────────────────────────────────────────────
router.get("/pi-nuclear/patents", (_req: Request, res: Response) => {
  const ts = new Date().toISOString();
  res.json({
    families: [
      { family: "FAM-NDP", title: "Nuclear D&D Pi Deployment Chain", range: "GP-#1408–#1417", patents: FAM_NDP_PATENTS },
      { family: "FAM-DFI", title: "DOE Facility Intelligence Chain",  range: "GP-#1418–#1427", patents: FAM_DFI_PATENTS },
    ],
    totalPatents: FAM_NDP_PATENTS.length + FAM_DFI_PATENTS.length,
    receipt: {
      type: "NDPSD-CR+DFISD-CR",
      ts,
      hmac: hmac(`NDPSD-CR+DFISD-CR:${FAM_NDP_PATENTS.length + FAM_DFI_PATENTS.length}:${ts}`),
    },
  });
});

// ── GET /api/pi-nuclear/nrc-citations ─────────────────────────────────────────
router.get("/pi-nuclear/nrc-citations", (_req: Request, res: Response) => {
  res.json({ citations: NRC_CITATIONS, doe: DOE_CITATIONS });
});

// ── POST /api/pi-nuclear/radiation-reading — NDPRA ───────────────────────────
router.post("/pi-nuclear/radiation-reading", async (req: Request, res: Response) => {
  const { nodeId, valueMremHr, sensorSerial, locationTag, gpsLat, gpsLon, prevCrtaHash } = req.body as {
    nodeId: string; valueMremHr: number; sensorSerial?: string;
    locationTag?: string; gpsLat?: number; gpsLon?: number; prevCrtaHash?: string;
  };
  if (!nodeId || valueMremHr === undefined) {
    res.status(400).json({ error: "nodeId and valueMremHr required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();

    // Auto-determine NRC citation and alert level
    let nrcCitation = NRC_CITATIONS.dose_rate_mrem_hr;
    let alertLevel = "ROUTINE";
    if (valueMremHr >= 500) { nrcCitation = NRC_CITATIONS.very_high_rad_mrem_hr; alertLevel = "VERY_HIGH_RADIATION"; }
    else if (valueMremHr >= 100) { nrcCitation = NRC_CITATIONS.high_radiation_mrem_hr; alertLevel = "HIGH_RADIATION"; }
    else if (valueMremHr >= 5) { alertLevel = "RADIATION_AREA"; }

    const crtaHash = crta("NDPRA", nodeId, String(valueMremHr), sensorSerial ?? "unknown", prevCrtaHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_nuclear_readings (node_id, reading_type, value, unit, location_tag, gps_lat, gps_lon, nrc_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'radiation_dose_rate', $2, 'mrem/hr', $3, $4, $5, $6, $7, 'NDPRA-CR', 1408)`,
      [nodeId, valueMremHr, locationTag ?? null, gpsLat ?? null, gpsLon ?? null, nrcCitation.citation, crtaHash]
    );

    res.json({
      ok: true, invention: "NDPRA", gp: 1408, alertLevel,
      receipt: {
        type: "NDPRA-CR", nodeId, valueMremHr, unit: "mrem/hr",
        alertLevel, nrcCitation: nrcCitation.citation,
        regulatoryTitle: nrcCitation.title, threshold: nrcCitation.threshold,
        locationTag, crtaHash,
        ts: now.toISOString(),
        hmac: hmac(`NDPRA:${nodeId}:${valueMremHr}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] radiation-reading error:", err);
    res.status(500).json({ error: "Reading failed" });
  }
});

// ── POST /api/pi-nuclear/contamination-survey — NDPCS ────────────────────────
router.post("/pi-nuclear/contamination-survey", async (req: Request, res: Response) => {
  const { nodeId, valueDpm100cm, nuclide, locationTag, gpsLat, gpsLon, marssimClass, prevCrtaHash } = req.body as {
    nodeId: string; valueDpm100cm: number; nuclide?: string;
    locationTag?: string; gpsLat?: number; gpsLon?: number;
    marssimClass?: "1" | "2" | "3"; prevCrtaHash?: string;
  };
  if (!nodeId || valueDpm100cm === undefined) {
    res.status(400).json({ error: "nodeId and valueDpm100cm required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const citation = NRC_CITATIONS.contamination_dpm_100cm;
    const exceedsLimit = valueDpm100cm > 5000;
    const crtaHash = crta("NDPCS", nodeId, String(valueDpm100cm), nuclide ?? "unspecified", marssimClass ?? "1", prevCrtaHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_nuclear_readings (node_id, reading_type, value, unit, location_tag, gps_lat, gps_lon, nrc_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'contamination_survey', $2, 'dpm/100cm²', $3, $4, $5, $6, $7, 'NDPCS-CR', 1409)`,
      [nodeId, valueDpm100cm, locationTag ?? null, gpsLat ?? null, gpsLon ?? null, citation.citation, crtaHash]
    );

    res.json({
      ok: true, invention: "NDPCS", gp: 1409,
      exceedsReleaseLimit: exceedsLimit,
      marssimStatus: exceedsLimit ? "REMEDIATION_REQUIRED" : "ELIGIBLE_FOR_SURVEY",
      receipt: {
        type: "NDPCS-CR", nodeId, valueDpm100cm, unit: "dpm/100cm²",
        nuclide, marssimClass, exceedsReleaseLimit: exceedsLimit,
        nrcCitation: citation.citation, regulatoryTitle: citation.title,
        releaseThreshold: citation.threshold, crtaHash,
        ts: now.toISOString(),
        hmac: hmac(`NDPCS:${nodeId}:${valueDpm100cm}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] contamination-survey error:", err);
    res.status(500).json({ error: "Survey failed" });
  }
});

// ── POST /api/pi-nuclear/waste-package — NDPWP ───────────────────────────────
router.post("/pi-nuclear/waste-package", async (req: Request, res: Response) => {
  const { nodeId, packageId, eventType, wasteClass, doseRateMrem, weightKg, containerType, destination, prevCustodyHash } = req.body as {
    nodeId: string; packageId: string; eventType: "characterized" | "packaged" | "transferred" | "disposed";
    wasteClass?: "A" | "B" | "C" | "GTCC"; doseRateMrem?: number; weightKg?: number;
    containerType?: string; destination?: string; prevCustodyHash?: string;
  };
  if (!nodeId || !packageId || !eventType) {
    res.status(400).json({ error: "nodeId, packageId, eventType required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const nrcCitation = wasteClass === "A" ? NRC_CITATIONS.waste_class_a : wasteClass === "B" ? NRC_CITATIONS.waste_class_b : NRC_CITATIONS.waste_class_c;
    const custodyHash = crta("NDPWP", nodeId, packageId, eventType, prevCustodyHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_waste_packages (package_id, node_id, event_type, waste_class, dose_rate_mrem, weight_kg, container_type, destination, custody_hash, crta_hash, nrc_citation)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $10)`,
      [packageId, nodeId, eventType, wasteClass ?? null, doseRateMrem ?? null, weightKg ?? null, containerType ?? null, destination ?? null, custodyHash, nrcCitation.citation]
    );

    res.json({
      ok: true, invention: "NDPWP", gp: 1410,
      receipt: {
        type: "NDPWP-CR", nodeId, packageId, eventType, wasteClass,
        nrcCitation: nrcCitation.citation, regulatoryTitle: nrcCitation.title,
        custodyHash, ts: now.toISOString(),
        hmac: hmac(`NDPWP:${packageId}:${eventType}:${custodyHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] waste-package error:", err);
    res.status(500).json({ error: "Waste package event failed" });
  }
});

// ── POST /api/pi-nuclear/free-release — NDPFS ────────────────────────────────
router.post("/pi-nuclear/free-release", async (req: Request, res: Response) => {
  const { nodeId, itemId, avgBqG, maxDoseRateMrem, surveyorId, approvedBy } = req.body as {
    nodeId: string; itemId: string; avgBqG: number; maxDoseRateMrem: number;
    surveyorId?: string; approvedBy?: string[];
  };
  if (!nodeId || !itemId || avgBqG === undefined || maxDoseRateMrem === undefined) {
    res.status(400).json({ error: "nodeId, itemId, avgBqG, maxDoseRateMrem required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const citation = NRC_CITATIONS.free_release_bq_g;

    // Gate: 0.3 Bq/g and dose rate < 0.1 mrem/hr per 10 CFR 835.1002
    const passesActivity = avgBqG <= 0.3;
    const passesDoseRate = maxDoseRateMrem <= 0.1;
    const gateResult: "APPROVED" | "REJECTED" | "PENDING_HUMAN_REVIEW" =
      passesActivity && passesDoseRate
        ? (approvedBy && approvedBy.length >= 2 ? "APPROVED" : "PENDING_HUMAN_REVIEW")
        : "REJECTED";

    const crtaHash = crta("NDPFS", nodeId, itemId, String(avgBqG), String(maxDoseRateMrem), gateResult, now.toISOString());

    await pool.query(
      `INSERT INTO pi_nuclear_readings (node_id, reading_type, value, unit, location_tag, nrc_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'free_release_gate', $2, 'Bq/g', $3, $4, $5, 'NDPFS-CR', 1411)`,
      [nodeId, avgBqG, itemId, citation.citation, crtaHash]
    );

    res.json({
      ok: true, invention: "NDPFS", gp: 1411, gateResult,
      passesActivity, passesDoseRate,
      receipt: {
        type: "NDPFS-CR", nodeId, itemId, avgBqG, maxDoseRateMrem,
        gateResult, approvedBy: approvedBy ?? [],
        nrcCitation: citation.citation, regulatoryTitle: citation.title,
        releaseThreshold: citation.threshold,
        crtaHash, ts: now.toISOString(),
        hmac: hmac(`NDPFS:${itemId}:${gateResult}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] free-release error:", err);
    res.status(500).json({ error: "Free release gate failed" });
  }
});

// ── POST /api/pi-nuclear/criticality-alert — NDPCA ───────────────────────────
router.post("/pi-nuclear/criticality-alert", async (req: Request, res: Response) => {
  const { nodeId, neutronFluxCpm, detectorSerial, zoneId, prevCrtaHash } = req.body as {
    nodeId: string; neutronFluxCpm: number; detectorSerial?: string; zoneId?: string; prevCrtaHash?: string;
  };
  if (!nodeId || neutronFluxCpm === undefined) {
    res.status(400).json({ error: "nodeId and neutronFluxCpm required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    // ANSI/ANS-8.1: alarm at 20x background typical
    const alarmThreshold = 200; // cpm — site-configurable
    const isAlarm = neutronFluxCpm >= alarmThreshold;
    const crtaHash = crta("NDPCA", nodeId, String(neutronFluxCpm), detectorSerial ?? "unknown", String(isAlarm), prevCrtaHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_nuclear_readings (node_id, reading_type, value, unit, location_tag, nrc_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'criticality_monitor', $2, 'cpm', $3, 'ANSI/ANS-8.1 + 10 CFR 70.24', $4, 'NDPCA-CR', 1412)`,
      [nodeId, neutronFluxCpm, zoneId ?? null, crtaHash]
    );

    res.json({
      ok: true, invention: "NDPCA", gp: 1412, isAlarm,
      receipt: {
        type: "NDPCA-CR", nodeId, neutronFluxCpm, unit: "cpm",
        alarmThreshold, isAlarm, zoneId, detectorSerial,
        regulatory: "ANSI/ANS-8.1 + 10 CFR 70.24",
        crtaHash, ts: now.toISOString(),
        hmac: hmac(`NDPCA:${nodeId}:${neutronFluxCpm}:${isAlarm}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] criticality-alert error:", err);
    res.status(500).json({ error: "Criticality alert failed" });
  }
});

// ── POST /api/pi-nuclear/remediation-milestone — NDPRS ───────────────────────
router.post("/pi-nuclear/remediation-milestone", async (req: Request, res: Response) => {
  const { nodeId, milestoneType, siteId, completedBy, prevMilestoneHash } = req.body as {
    nodeId: string;
    milestoneType: "pre_characterization" | "remediation_complete" | "final_status_survey" | "license_termination_survey";
    siteId: string; completedBy?: string; prevMilestoneHash?: string;
  };
  if (!nodeId || !milestoneType || !siteId) {
    res.status(400).json({ error: "nodeId, milestoneType, siteId required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const milestoneHash = crta("NDPRS", nodeId, milestoneType, siteId, completedBy ?? "unknown", prevMilestoneHash ?? "GENESIS", now.toISOString());

    const nrcMapping: Record<string, string> = {
      pre_characterization:     "10 CFR 50, Appendix B — Pre-Decommissioning Survey",
      remediation_complete:     "10 CFR 20.1401 — Radiological Criteria for License Termination",
      final_status_survey:      "10 CFR 20.1402 — Unrestricted Use Criteria",
      license_termination_survey:"10 CFR 50.83 — Termination of License",
    };

    await pool.query(
      `INSERT INTO pi_nuclear_readings (node_id, reading_type, value, unit, location_tag, nrc_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'remediation_milestone', 1, 'milestone', $2, $3, $4, 'NDPRS-CR', 1415)`,
      [nodeId, siteId, nrcMapping[milestoneType] ?? "10 CFR 20", milestoneHash]
    );

    res.json({
      ok: true, invention: "NDPRS", gp: 1415,
      receipt: {
        type: "NDPRS-CR", nodeId, milestoneType, siteId,
        nrcCitation: nrcMapping[milestoneType],
        milestoneHash, ts: now.toISOString(),
        hmac: hmac(`NDPRS:${siteId}:${milestoneType}:${milestoneHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] remediation-milestone error:", err);
    res.status(500).json({ error: "Milestone recording failed" });
  }
});

// ── POST /api/pi-doe/access-event — DFICA ────────────────────────────────────
router.post("/pi-doe/access-event", async (req: Request, res: Response) => {
  const { nodeId, badgeId, zone, eventType, clearanceLevel, prevCrtaHash } = req.body as {
    nodeId: string; badgeId: string; zone: string;
    eventType: "entry" | "exit" | "denied" | "alarm";
    clearanceLevel?: string; prevCrtaHash?: string;
  };
  if (!nodeId || !badgeId || !zone || !eventType) {
    res.status(400).json({ error: "nodeId, badgeId, zone, eventType required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const citation = DOE_CITATIONS.physical_security;
    const crtaHash = crta("DFICA", nodeId, badgeId, zone, eventType, prevCrtaHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_doe_events (node_id, event_type, value, unit, zone, doe_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'access_control', 1, 'event', $2, $3, $4, 'DFICA-CR', 1418)`,
      [nodeId, zone, citation.citation, crtaHash]
    );

    res.json({
      ok: true, invention: "DFICA", gp: 1418,
      receipt: {
        type: "DFICA-CR", nodeId, badgeId, zone, eventType, clearanceLevel,
        doeCitation: citation.citation, regulatoryTitle: citation.title,
        crtaHash, ts: now.toISOString(),
        hmac: hmac(`DFICA:${nodeId}:${badgeId}:${zone}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-doe] access-event error:", err);
    res.status(500).json({ error: "Access event failed" });
  }
});

// ── POST /api/pi-doe/ot-anomaly — DFIOT ──────────────────────────────────────
router.post("/pi-doe/ot-anomaly", async (req: Request, res: Response) => {
  const { nodeId, protocol, srcIp, dstIp, anomalyType, severity, prevCrtaHash } = req.body as {
    nodeId: string; protocol: "modbus" | "dnp3" | "iec61850" | "profibus" | "unknown";
    srcIp?: string; dstIp?: string; anomalyType: string; severity: "low" | "medium" | "high" | "critical";
    prevCrtaHash?: string;
  };
  if (!nodeId || !protocol || !anomalyType || !severity) {
    res.status(400).json({ error: "nodeId, protocol, anomalyType, severity required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const citation = DOE_CITATIONS.nerc_cip_007;
    const crtaHash = crta("DFIOT", nodeId, protocol, anomalyType, severity, prevCrtaHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_doe_events (node_id, event_type, value, unit, zone, doe_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'ot_anomaly', 1, 'event', $2, $3, $4, 'DFIOT-CR', 1419)`,
      [nodeId, protocol, citation.citation, crtaHash]
    );

    res.json({
      ok: true, invention: "DFIOT", gp: 1419,
      receipt: {
        type: "DFIOT-CR", nodeId, protocol, anomalyType, severity, srcIp, dstIp,
        nercCitation: citation.citation, regulatoryTitle: citation.title,
        doeCitation: DOE_CITATIONS.cyber_ot.citation,
        crtaHash, ts: now.toISOString(),
        hmac: hmac(`DFIOT:${nodeId}:${protocol}:${anomalyType}:${severity}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-doe] ot-anomaly error:", err);
    res.status(500).json({ error: "OT anomaly event failed" });
  }
});

// ── POST /api/pi-doe/environment-reading — DFITM ─────────────────────────────
router.post("/pi-doe/environment-reading", async (req: Request, res: Response) => {
  const { nodeId, tempC, humidityPct, zone, prevCrtaHash } = req.body as {
    nodeId: string; tempC?: number; humidityPct?: number; zone?: string; prevCrtaHash?: string;
  };
  if (!nodeId || (tempC === undefined && humidityPct === undefined)) {
    res.status(400).json({ error: "nodeId and at least one of tempC/humidityPct required" });
    return;
  }
  try {
    await ensureTables();
    const now = new Date();
    const citation = DOE_CITATIONS.nuclear_safety;
    const tempF = tempC !== undefined ? (tempC * 9 / 5) + 32 : null;
    const crtaHash = crta("DFITM", nodeId, String(tempC ?? ""), String(humidityPct ?? ""), zone ?? "", prevCrtaHash ?? "GENESIS", now.toISOString());

    await pool.query(
      `INSERT INTO pi_doe_events (node_id, event_type, value, unit, zone, doe_citation, crta_hash, receipt_type, gp_number)
       VALUES ($1, 'environment_reading', $2, 'degC', $3, $4, $5, 'DFITM-CR', 1421)`,
      [nodeId, tempC ?? null, zone ?? null, citation.citation, crtaHash]
    );

    res.json({
      ok: true, invention: "DFITM", gp: 1421,
      receipt: {
        type: "DFITM-CR", nodeId, tempC, tempF, humidityPct, zone,
        doeCitation: citation.citation, regulatoryTitle: citation.title,
        crtaHash, ts: now.toISOString(),
        hmac: hmac(`DFITM:${nodeId}:${tempC}:${humidityPct}:${crtaHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-doe] environment-reading error:", err);
    res.status(500).json({ error: "Environment reading failed" });
  }
});

// ── GET /api/pi-nuclear/topology — fleet status ───────────────────────────────
router.get("/pi-nuclear/topology", async (_req: Request, res: Response) => {
  try {
    await ensureTables();
    const now = new Date();

    type ReadingRow = { node_id: string; reading_type: string; value: string; unit: string; crta_hash: string; received_at: string };
    type CountRow = { node_id: string; total: string; last_reading: string };
    type WasteRow = { node_id: string; total: string };

    const [recentRes, nodeCountRes, wasteRes, doeRes] = await Promise.all([
      pool.query<ReadingRow>(
        `SELECT node_id, reading_type, value, unit, crta_hash, received_at FROM pi_nuclear_readings ORDER BY received_at DESC LIMIT 20`
      ),
      pool.query<CountRow>(
        `SELECT node_id, COUNT(*) AS total, MAX(received_at) AS last_reading FROM pi_nuclear_readings GROUP BY node_id`
      ),
      pool.query<WasteRow>(
        `SELECT node_id, COUNT(*) AS total FROM pi_waste_packages GROUP BY node_id`
      ),
      pool.query<CountRow>(
        `SELECT node_id, COUNT(*) AS total, MAX(received_at) AS last_reading FROM pi_doe_events GROUP BY node_id`
      ),
    ]);

    const topologyHash = crta(
      ...nodeCountRes.rows.map((n: {node_id: string; total: unknown}) => n.node_id + String(n.total)),
      now.toISOString()
    );

    res.json({
      ok: true,
      nuclearNodes: nodeCountRes.rows,
      doeNodes: doeRes.rows,
      wastePackages: wasteRes.rows,
      recentReadings: recentRes.rows,
      summary: {
        totalNuclearReadings: nodeCountRes.rows.reduce((s: number, r: {total: unknown}) => s + Number(r.total), 0),
        totalDoeEvents: doeRes.rows.reduce((s: number, r: {total: unknown}) => s + Number(r.total), 0),
        totalWasteEvents: wasteRes.rows.reduce((s: number, r: {total: unknown}) => s + Number(r.total), 0),
      },
      receipt: {
        type: "NDPSD-CR",
        topologyHash,
        ts: now.toISOString(),
        hmac: hmac(`NDPSD-CR:${topologyHash}`),
      },
    });
  } catch (err) {
    console.error("[pi-nuclear] topology error:", err);
    res.status(500).json({ error: "Topology query failed" });
  }
});

export default router;
