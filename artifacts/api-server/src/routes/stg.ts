/**
 * Routes: FAM-STG — STIG Compliance Chain Family (GP-#1827–#1836)
 *
 * POST /api/stg/stgb   GET /api/stg/stgb/chain  — STIG Baseline (image build-time)
 * POST /api/stg/stgo   GET /api/stg/stgo/chain  — STIG Offline Testbed
 * POST /api/stg/stgf   GET /api/stg/stgf/chain  — STIG Finding (per-control)
 * POST /api/stg/stga   GET /api/stg/stga/chain  — STIG Attestation Roll-Up
 * POST /api/stg/stgu   GET /api/stg/stgu/chain  — STIG Update (hub→Pi)
 * POST /api/stg/wlsg   GET /api/stg/wlsg/chain  — White-Label STIG Publisher
 * POST /api/stg/pdiu   GET /api/stg/pdiu/chain  — Production Image STIG Update
 * POST /api/stg/cvsu   GET /api/stg/cvsu/chain  — CVE+STIG Synchronized Update
 * POST /api/stg/cvsg   GET /api/stg/cvsg/chain  — CVE-to-STIG Cross-Reference
 * POST /api/stg/stgv   GET /api/stg/stgv/chain  — STIG Verification (top head)
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordStgbReceipt, getStgbChain,
  recordStgoReceipt, getStgoChain,
  recordStgfReceipt, getStgfChain,
  recordStgaReceipt, getStgaChain,
  recordStguReceipt, getStguChain,
  recordWlsgReceipt, getWlsgChain,
  recordPdiuReceipt, getPdiuChain,
  recordCvsuReceipt, getCvsuChain,
  recordCvsgReceipt, getCvsgChain,
  recordStgvReceipt, getStgvChain,
} from "../services/stgReceipts.js";

const router: IRouter = Router();
const lim = (q: unknown) => Math.min(Number(q ?? 50), 200);

// ── STGB-CR: STIG Baseline ─────────────────────────────────────────────────────
router.post("/stgb", requireAdmin, async (req, res) => {
  const p = z.object({
    imageId: z.string().min(1).max(128),
    imageHash: z.string().min(1).max(128),
    stigBundleId: z.string().min(1).max(128),
    stigBundleVersionHash: z.string().min(1).max(128),
    stigBundleDate: z.string().min(1).max(64),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordStgbReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `STGB #${r.stgbSerial}: image=${p.data.imageId} bundle=${p.data.stigBundleId} date=${p.data.stigBundleDate}`,
  });
});
router.get("/stgb/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getStgbChain(lim(req.query["limit"])) }));

// ── STGO-CR: STIG Offline Testbed ─────────────────────────────────────────────
router.post("/stgo", requireAdmin, async (req, res) => {
  const p = z.object({
    sessionId: z.string().min(1).max(128),
    targetScope: z.array(z.string().min(1)).min(1).max(128),
    stigBundleVersionHash: z.string().min(1).max(128),
    scanPhase: z.enum(["initial", "remediation-check", "final", "delta"]),
    controlsTested: z.number().int().min(0),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordStgoReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `STGO #${r.stgoSerial}: session=${p.data.sessionId} phase=${p.data.scanPhase} controls=${p.data.controlsTested} scope=${p.data.targetScope.length}`,
  });
});
router.get("/stgo/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getStgoChain(lim(req.query["limit"])) }));

// ── STGF-CR: STIG Finding ──────────────────────────────────────────────────────
const SEVERITY = ["CAT_I", "CAT_II", "CAT_III"] as const;
const STATUS   = ["PASS", "FAIL", "NOT_APPLICABLE", "NOT_REVIEWED"] as const;

router.post("/stgf", requireAdmin, async (req, res) => {
  const p = z.object({
    sessionId: z.string().min(1).max(128),
    stigControlId: z.string().min(1).max(64),
    severity: z.enum(SEVERITY),
    status: z.enum(STATUS),
    remediationNote: z.string().max(2048).default(""),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordStgfReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `STGF #${r.stgfSerial}: control=${p.data.stigControlId} severity=${p.data.severity} status=${p.data.status}`,
  });
});
router.get("/stgf/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getStgfChain(lim(req.query["limit"])) }));

// ── STGA-CR: STIG Attestation Roll-Up ─────────────────────────────────────────
router.post("/stga", requireAdmin, async (req, res) => {
  const p = z.object({
    sessionId: z.string().min(1).max(128),
    stigBundleVersionHash: z.string().min(1).max(128),
    passCount: z.number().int().min(0),
    failCount: z.number().int().min(0),
    naCount: z.number().int().min(0),
    nrCount: z.number().int().min(0),
    cat1FailCount: z.number().int().min(0),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordStgaReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `STGA #${r.stgaSerial}: session=${p.data.sessionId} posture=${r.overallPosture} pass=${p.data.passCount} fail=${p.data.failCount} cat1Fails=${p.data.cat1FailCount}`,
  });
});
router.get("/stga/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getStgaChain(lim(req.query["limit"])) }));

// ── STGU-CR: STIG Update (hub→Pi) ─────────────────────────────────────────────
router.post("/stgu", requireAdmin, async (req, res) => {
  const p = z.object({
    targetNodeId: z.string().min(1).max(128),
    oldBundleVersionHash: z.string().min(1).max(128),
    newBundleVersionHash: z.string().min(1).max(128),
    updateSizeBytes: z.number().int().min(0),
    publisherFingerprint: z.string().min(1).max(128),
    applyStatus: z.enum(["APPLIED", "VERIFIED_PENDING", "REJECTED"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordStguReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `STGU #${r.stguSerial}: node=${p.data.targetNodeId} status=${p.data.applyStatus} size=${p.data.updateSizeBytes}B`,
  });
});
router.get("/stgu/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getStguChain(lim(req.query["limit"])) }));

// ── WLSG-CR: White-Label STIG Publisher ───────────────────────────────────────
router.post("/wlsg", requireAdmin, async (req, res) => {
  const p = z.object({
    operatorId: z.string().min(1).max(128),
    baseBundleVersionHash: z.string().min(1).max(128),
    overlayId: z.string().min(1).max(128),
    overlayHash: z.string().min(1).max(128),
    controlsAdded: z.number().int().min(0),
    controlsModified: z.number().int().min(0),
    controlsExcluded: z.number().int().min(0),
    operatorSignatureFingerprint: z.string().min(1).max(128),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordWlsgReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `WLSG #${r.wlsgSerial}: operator=${p.data.operatorId} overlay=${p.data.overlayId} +${p.data.controlsAdded}~${p.data.controlsModified}-${p.data.controlsExcluded} controls`,
  });
});
router.get("/wlsg/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getWlsgChain(lim(req.query["limit"])) }));

// ── PDIU-CR: Production Image STIG Update ─────────────────────────────────────
router.post("/pdiu", requireAdmin, async (req, res) => {
  const p = z.object({
    nodeId: z.string().min(1).max(128),
    oldImageHash: z.string().min(1).max(128),
    newImageHash: z.string().min(1).max(128),
    stigDiffHash: z.string().min(1).max(128),
    updateChannel: z.string().min(1).max(128),
    applyStatus: z.enum(["APPLIED", "PENDING_REBOOT", "FAILED", "ROLLED_BACK"]),
    rollbackAvailable: z.boolean(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordPdiuReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `PDIU #${r.pdiuSerial}: node=${p.data.nodeId} status=${p.data.applyStatus} channel=${p.data.updateChannel} rollback=${p.data.rollbackAvailable}`,
  });
});
router.get("/pdiu/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getPdiuChain(lim(req.query["limit"])) }));

// ── CVSU-CR: CVE+STIG Synchronized Update ─────────────────────────────────────
router.post("/cvsu", requireAdmin, async (req, res) => {
  const p = z.object({
    nodeId: z.string().min(1).max(128),
    oldCveHash: z.string().min(1).max(128),
    newCveHash: z.string().min(1).max(128),
    oldStigHash: z.string().min(1).max(128),
    newStigHash: z.string().min(1).max(128),
    cveApplied: z.boolean(),
    stigApplied: z.boolean(),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordCvsuReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `CVSU #${r.cvsuSerial}: node=${p.data.nodeId} sync=${r.syncStatus} joint=${r.jointUpdateHash.slice(0,16)}…`,
  });
});
router.get("/cvsu/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getCvsuChain(lim(req.query["limit"])) }));

// ── CVSG-CR: CVE-to-STIG Cross-Reference ──────────────────────────────────────
router.post("/cvsg", requireAdmin, async (req, res) => {
  const p = z.object({
    cveId: z.string().min(1).max(64),
    cveBundleVersionHash: z.string().min(1).max(128),
    stigControlIds: z.array(z.string().min(1)).min(0).max(64),
    stigBundleVersionHash: z.string().min(1).max(128),
    coverageStatus: z.enum(["COVERED", "PARTIAL", "UNMAPPED"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordCvsgReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `CVSG #${r.cvsgSerial}: ${p.data.cveId} coverage=${p.data.coverageStatus} controls=[${p.data.stigControlIds.join(",")}]`,
  });
});
router.get("/cvsg/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getCvsgChain(lim(req.query["limit"])) }));

// ── STGV-CR: STIG Verification (top-level governance head) ────────────────────
router.post("/stgv", requireAdmin, async (req, res) => {
  const p = z.object({
    nodeId: z.string().min(1).max(128),
    stgaTag: z.string().min(1).max(128),
    cvsuTag: z.string().min(1).max(128),
    stigBundleVersionHash: z.string().min(1).max(128),
    scanDurationMs: z.number().int().min(0),
    verificationVerdict: z.enum(["VERIFIED_COMPLIANT", "VERIFIED_NON_COMPLIANT", "SCAN_INCOMPLETE"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordStgvReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `STGV #${r.stgvSerial}: node=${p.data.nodeId} verdict=${p.data.verificationVerdict} duration=${p.data.scanDurationMs}ms`,
  });
});
router.get("/stgv/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getStgvChain(lim(req.query["limit"])) }));

export default router;
