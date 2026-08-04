/**
 * Routes: FAM-AGP — Air-Gapped Pen Testing Family (GP-#1817–#1826)
 *
 * POST /api/agp/agvr        GET /api/agp/agvr/chain   — Air-Gap Verification
 * POST /api/agp/scag        GET /api/agp/scag/chain   — SpiderClaw Air-Gap Scan
 * POST /api/agp/olcv        GET /api/agp/olcv/chain   — Offline CVE Cache
 * POST /api/agp/pxar        GET /api/agp/pxar/chain   — Physical Access Attestation
 * POST /api/agp/oqer        GET /api/agp/oqer/chain   — Offline Evidence Queue
 * POST /api/agp/rmed        GET /api/agp/rmed/chain   — Removable Media Dump
 * POST /api/agp/agca        GET /api/agp/agca/chain   — Air-Gapped CRTA Anchor
 * POST /api/agp/scdc        GET /api/agp/scdc/chain   — SpiderClaw Discovery Chain
 * POST /api/agp/izns        GET /api/agp/izns/chain   — Isolation Zone Sentinel
 * POST /api/agp/agre        GET /api/agp/agre/chain   — Air-Gapped Report Export
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordAgvrReceipt, getAgvrChain,
  recordScagReceipt, getScagChain,
  recordOlcvReceipt, getOlcvChain,
  recordPxarReceipt, getPxarChain,
  recordOqerReceipt, getOqerChain,
  recordRmedReceipt, getRmedChain,
  recordAgcaReceipt, getAgcaChain,
  recordScdcReceipt, getScdcChain,
  recordIznsReceipt, getIznsChain,
  recordAgreReceipt, getAgreChain,
} from "../services/agpReceipts.js";

const router: IRouter = Router();
const lim = (q: unknown) => Math.min(Number(q ?? 50), 200);

// ── AGVR-CR: Air-Gap Verification Receipt ─────────────────────────────────────
const AgvrSchema = z.object({
  nodeId: z.string().min(1).max(128),
  interfaces: z.array(z.string().min(1)).min(1).max(64),
  egressPathCount: z.number().int().min(0),
  probeMethod: z.string().min(1).max(256),
});

router.post("/agvr", requireAdmin, async (req, res) => {
  const p = AgvrSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordAgvrReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `AGVR #${r.agvrSerial}: node=${p.data.nodeId} verdict=${r.isolationVerdict} interfaces=${p.data.interfaces.length} egressPaths=${p.data.egressPathCount}`,
  });
});
router.get("/agvr/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getAgvrChain(lim(req.query["limit"])) });
});

// ── SCAG-CR: SpiderClaw Air-Gap Scan Receipt ──────────────────────────────────
const ScagSchema = z.object({
  sessionId: z.string().min(1).max(128),
  targetScope: z.array(z.string().min(1)).min(1).max(256),
  scanPhase: z.enum(["discovery", "enumeration", "exploitation", "post-exploitation", "cleanup"]),
  findingCount: z.number().int().min(0),
  toolVersionHash: z.string().min(1).max(128),
  linkedAgvrTag: z.string().min(1).max(128),
});

router.post("/scag", requireAdmin, async (req, res) => {
  const p = ScagSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordScagReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SCAG #${r.scagSerial}: session=${p.data.sessionId} phase=${p.data.scanPhase} findings=${p.data.findingCount} scope=${p.data.targetScope.length} hosts`,
  });
});
router.get("/scag/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getScagChain(lim(req.query["limit"])) });
});

// ── OLCV-CR: Offline CVE Cache Receipt ────────────────────────────────────────
const OlcvSchema = z.object({
  cveBundleId: z.string().min(1).max(128),
  cveBundleVersionHash: z.string().min(1).max(128),
  bundleAgeHours: z.number().min(0),
  policyMaxAgeHours: z.number().min(1),
});

router.post("/olcv", requireAdmin, async (req, res) => {
  const p = OlcvSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordOlcvReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `OLCV #${r.olcvSerial}: bundle=${p.data.cveBundleId} age=${p.data.bundleAgeHours}h policy=${p.data.policyMaxAgeHours}h compliance=${r.ageCompliance}`,
  });
});
router.get("/olcv/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getOlcvChain(lim(req.query["limit"])) });
});

// ── PXAR-CR: Physical Access Attestation Receipt ──────────────────────────────
const PxarSchema = z.object({
  testerId: z.string().min(1).max(128),
  facilityId: z.string().min(1).max(128),
  accessCredential: z.string().min(1).max(256),
  accessTimestamp: z.string().min(1).max(64),
  escortStatus: z.enum(["UNESCORTED", "ESCORTED"]),
});

router.post("/pxar", requireAdmin, async (req, res) => {
  const p = PxarSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordPxarReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `PXAR #${r.pxarSerial}: tester=${p.data.testerId} facility=${p.data.facilityId} escort=${p.data.escortStatus} at=${p.data.accessTimestamp}`,
  });
});
router.get("/pxar/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getPxarChain(lim(req.query["limit"])) });
});

// ── OQER-CR: Offline Evidence Queue Receipt ───────────────────────────────────
const OqerSchema = z.object({
  queueId: z.string().min(1).max(128),
  queueHead: z.string().min(1).max(128),
  itemCount: z.number().int().min(0),
  queueSizeBytes: z.number().int().min(0),
  oldestItemTimestamp: z.string().min(1).max(64),
});

router.post("/oqer", requireAdmin, async (req, res) => {
  const p = OqerSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordOqerReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `OQER #${r.oqerSerial}: queue=${p.data.queueId} items=${p.data.itemCount} size=${p.data.queueSizeBytes}B oldest=${p.data.oldestItemTimestamp}`,
  });
});
router.get("/oqer/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getOqerChain(lim(req.query["limit"])) });
});

// ── RMED-CR: Removable Media Evidence Dump Receipt ────────────────────────────
const RmedSchema = z.object({
  mediaSerial: z.string().min(1).max(128),
  dumpHash: z.string().min(1).max(128),
  dumpSizeBytes: z.number().int().min(0),
  mediaType: z.enum(["USB", "SD", "DVD", "TAPE", "OTHER"]),
  authorizedBy: z.string().min(1).max(128),
});

router.post("/rmed", requireAdmin, async (req, res) => {
  const p = RmedSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordRmedReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `RMED #${r.rmedSerial}: media=${p.data.mediaType} size=${p.data.dumpSizeBytes}B dumpHash=${p.data.dumpHash.slice(0,16)}… auth=${p.data.authorizedBy}`,
  });
});
router.get("/rmed/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getRmedChain(lim(req.query["limit"])) });
});

// ── AGCA-CR: Air-Gapped CRTA Anchor Receipt ───────────────────────────────────
const AgcaSchema = z.object({
  chainId: z.string().min(1).max(128),
  chainHead: z.string().min(1).max(128),
  nodeClockISO: z.string().min(1).max(64),
});

router.post("/agca", requireAdmin, async (req, res) => {
  const p = AgcaSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordAgcaReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `AGCA #${r.agcaSerial}: chain=${p.data.chainId} counter=${r.localCounter} relay=false head=${p.data.chainHead.slice(0,16)}…`,
  });
});
router.get("/agca/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getAgcaChain(lim(req.query["limit"])) });
});

// ── SCDC-CR: SpiderClaw Discovery Chain Receipt ───────────────────────────────
const ScdcSchema = z.object({
  sessionId: z.string().min(1).max(128),
  discoveredHost: z.string().min(1).max(256),
  ports: z.array(z.number().int().min(1).max(65535)).min(0).max(65535),
  serviceBanner: z.string().max(2048).default(""),
});

router.post("/scdc", requireAdmin, async (req, res) => {
  const p = ScdcSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordScdcReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SCDC #${r.scdcSerial}: session=${p.data.sessionId} host=${p.data.discoveredHost} ports=[${r.portList}]`,
  });
});
router.get("/scdc/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getScdcChain(lim(req.query["limit"])), count: getScdcChain(lim(req.query["limit"])).length });
});

// ── IZNS-CR: Isolation Zone Network Sentinel Receipt ─────────────────────────
const IznsSchema = z.object({
  sessionId: z.string().min(1).max(128),
  checkpointIndex: z.number().int().min(0),
  egressEventCount: z.number().int().min(0),
  monitoringInterfaces: z.array(z.string().min(1)).min(1).max(64),
});

router.post("/izns", requireAdmin, async (req, res) => {
  const p = IznsSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordIznsReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `IZNS #${r.iznsSerial}: session=${p.data.sessionId} cp=${p.data.checkpointIndex} status=${r.isolationStatus} egressEvents=${p.data.egressEventCount}`,
  });
});
router.get("/izns/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getIznsChain(lim(req.query["limit"])) });
});

// ── AGRE-CR: Air-Gapped Report Export Receipt ─────────────────────────────────
const AgreSchema = z.object({
  sessionId: z.string().min(1).max(128),
  reportHash: z.string().min(1).max(128),
  reportSizeBytes: z.number().int().min(0),
  exportFormat: z.enum(["PDF", "HTML", "JSON", "MARKDOWN", "XML"]),
  signingKeyFingerprint: z.string().min(1).max(128),
});

router.post("/agre", requireAdmin, async (req, res) => {
  const p = AgreSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordAgreReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `AGRE #${r.agreSerial}: session=${p.data.sessionId} format=${p.data.exportFormat} size=${p.data.reportSizeBytes}B hash=${p.data.reportHash.slice(0,16)}…`,
  });
});
router.get("/agre/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getAgreChain(lim(req.query["limit"])) });
});

export default router;
