/**
 * Routes: FAM-RMF — SSP / SAR / RMF Bridge Family (GP-#1837–#1846)
 *
 * POST /api/rmf/sspc   GET /api/rmf/sspc/chain  — SSP Control Implementation
 * POST /api/rmf/sspv   GET /api/rmf/sspv/chain  — SSP Version
 * POST /api/rmf/sapc   GET /api/rmf/sapc/chain  — SAP Control Assessment (pre-seal)
 * POST /api/rmf/sarv   GET /api/rmf/sarv/chain  — SAR Finding (per-control)
 * POST /api/rmf/sara   GET /api/rmf/sara/chain  — SAR Aggregate Roll-Up
 * POST /api/rmf/poam   GET /api/rmf/poam/chain  — POA&M Item
 * POST /api/rmf/atoa   GET /api/rmf/atoa/chain  — ATO Authorization
 * POST /api/rmf/cmrp   GET /api/rmf/cmrp/chain  — Continuous Monitoring Report
 * POST /api/rmf/inhr   GET /api/rmf/inhr/chain  — Control Inheritance Agreement
 * POST /api/rmf/rmfh   GET /api/rmf/rmfh/chain  — RMF Head (governance anchor)
 *
 * All routes require admin auth (requireAdmin middleware).
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordSspcReceipt, getSspcChain,
  recordSspvReceipt, getSspvChain,
  recordSapcReceipt, getSapcChain,
  recordSarvReceipt, getSarvChain,
  recordSaraReceipt, getSaraChain,
  recordPoamReceipt, getPoamChain,
  recordAtoaReceipt, getAtoaChain,
  recordCmrpReceipt, getCmrpChain,
  recordInhrReceipt, getInhrChain,
  recordRmfhReceipt, getRmfhChain,
} from "../services/rmfReceipts.js";

const router: IRouter = Router();
const lim = (q: unknown) => Math.min(Number(q ?? 50), 200);

// ── SSPC-CR: SSP Control Implementation ───────────────────────────────────────
router.post("/sspc", requireAdmin, async (req, res) => {
  const p = z.object({
    systemId: z.string().min(1).max(128),
    controlId: z.string().min(1).max(64),
    implementationStatus: z.enum(["IMPLEMENTED", "PARTIALLY_IMPLEMENTED", "PLANNED", "ALTERNATIVE", "NOT_APPLICABLE"]),
    controlNarrative: z.string().max(16384),
    responsibleRole: z.string().min(1).max(256),
    inheritanceStatus: z.enum(["IMPLEMENTED", "INHERITED", "SHARED"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordSspcReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SSPC #${r.sspcSerial}: system=${p.data.systemId} control=${p.data.controlId} status=${p.data.implementationStatus} inheritance=${p.data.inheritanceStatus}`,
  });
});
router.get("/sspc/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getSspcChain(lim(req.query["limit"])) }));

// ── SSPV-CR: SSP Version ────────────────────────────────────────────────────
router.post("/sspv", requireAdmin, async (req, res) => {
  const p = z.object({
    systemId: z.string().min(1).max(128),
    systemName: z.string().min(1).max(256),
    systemCategorization: z.enum(["LOW", "MODERATE", "HIGH"]),
    controlBaselineId: z.enum(["LOW", "MODERATE", "HIGH", "LI_SAAS", "TAILORED"]),
    totalControlsImplemented: z.number().int().min(0),
    sspVersionContent: z.string().min(1),
    authorizedBy: z.string().min(1).max(256),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordSspvReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SSPV #${r.sspvSerial}: system=${p.data.systemId} cat=${p.data.systemCategorization} baseline=${p.data.controlBaselineId} controls=${p.data.totalControlsImplemented}`,
  });
});
router.get("/sspv/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getSspvChain(lim(req.query["limit"])) }));

// ── SAPC-CR: SAP Control Assessment (pre-assessment seal) ─────────────────────
router.post("/sapc", requireAdmin, async (req, res) => {
  const p = z.object({
    assessmentId: z.string().min(1).max(128),
    systemId: z.string().min(1).max(128),
    controlId: z.string().min(1).max(64),
    assessmentMethod: z.string().min(1).max(4096),
    assessmentObjects: z.array(z.string().min(1)).min(1).max(64),
    assessorFingerprint: z.string().min(1).max(128),
    plannedDate: z.string().min(1).max(64),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordSapcReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SAPC #${r.sapcSerial}: assessment=${p.data.assessmentId} control=${p.data.controlId} planned=${p.data.plannedDate}`,
  });
});
router.get("/sapc/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getSapcChain(lim(req.query["limit"])) }));

// ── SARV-CR: SAR Finding (per-control) ────────────────────────────────────────
router.post("/sarv", requireAdmin, async (req, res) => {
  const p = z.object({
    assessmentId: z.string().min(1).max(128),
    systemId: z.string().min(1).max(128),
    controlId: z.string().min(1).max(64),
    sapcTag: z.string().min(1).max(128),
    findingType: z.enum(["SATISFIED", "OTHER_THAN_SATISFIED", "NOT_APPLICABLE"]),
    findingNarrative: z.string().max(16384),
    evidenceItems: z.array(z.string().min(1)).min(0).max(128),
    riskLevel: z.enum(["LOW", "MODERATE", "HIGH", "CRITICAL"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordSarvReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SARV #${r.sarvSerial}: control=${p.data.controlId} finding=${p.data.findingType} risk=${p.data.riskLevel}`,
  });
});
router.get("/sarv/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getSarvChain(lim(req.query["limit"])) }));

// ── SARA-CR: SAR Aggregate Roll-Up ────────────────────────────────────────────
router.post("/sara", requireAdmin, async (req, res) => {
  const p = z.object({
    assessmentId: z.string().min(1).max(128),
    systemId: z.string().min(1).max(128),
    satisfiedCount: z.number().int().min(0),
    otherThanSatisfiedCount: z.number().int().min(0),
    criticalCount: z.number().int().min(0),
    highCount: z.number().int().min(0),
    riskAcceptable: z.boolean(),
    assessorFingerprint: z.string().min(1).max(128),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordSaraReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `SARA #${r.saraSerial}: assessment=${p.data.assessmentId} verdict=${r.overallVerdict} satisfied=${p.data.satisfiedCount} other=${p.data.otherThanSatisfiedCount} critical=${p.data.criticalCount}`,
  });
});
router.get("/sara/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getSaraChain(lim(req.query["limit"])) }));

// ── POAM-CR: POA&M Item ────────────────────────────────────────────────────────
router.post("/poam", requireAdmin, async (req, res) => {
  const p = z.object({
    poamId: z.string().min(1).max(128),
    systemId: z.string().min(1).max(128),
    controlId: z.string().min(1).max(64),
    weaknessDescription: z.string().max(8192),
    scheduledCompletionDate: z.string().min(1).max(64),
    remediationStatus: z.enum(["OPEN", "IN_PROGRESS", "CLOSED", "RISK_ACCEPTED", "DELAYED"]),
    milestoneNotes: z.string().max(4096).default(""),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordPoamReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `POAM #${r.poamSerial}: id=${p.data.poamId} control=${p.data.controlId} status=${p.data.remediationStatus} due=${p.data.scheduledCompletionDate}`,
  });
});
router.get("/poam/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getPoamChain(lim(req.query["limit"])) }));

// ── ATOA-CR: ATO Authorization ─────────────────────────────────────────────────
router.post("/atoa", requireAdmin, async (req, res) => {
  const p = z.object({
    systemId: z.string().min(1).max(128),
    authorizationDecision: z.enum(["AUTHORIZE", "DENY", "AUTHORIZE_WITH_CONDITIONS"]),
    authorizingOfficial: z.string().min(1).max(256),
    conditions: z.string().max(8192).default(""),
    authorizationDate: z.string().min(1).max(64),
    authorizationTerminationDate: z.string().min(1).max(64),
    saraTag: z.string().min(1).max(128),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordAtoaReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `ATOA #${r.atoaSerial}: system=${p.data.systemId} decision=${p.data.authorizationDecision} expires=${p.data.authorizationTerminationDate}`,
  });
});
router.get("/atoa/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getAtoaChain(lim(req.query["limit"])) }));

// ── CMRP-CR: Continuous Monitoring Report ─────────────────────────────────────
router.post("/cmrp", requireAdmin, async (req, res) => {
  const p = z.object({
    systemId: z.string().min(1).max(128),
    monitoringFrequency: z.string().min(1).max(64),
    controlsMonitored: z.number().int().min(0),
    controlsWithFindings: z.number().int().min(0),
    openPoamCount: z.number().int().min(0),
    overallStatus: z.enum(["ACCEPTABLE", "UNACCEPTABLE"]),
    nextReviewDate: z.string().min(1).max(64),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordCmrpReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `CMRP #${r.cmrpSerial}: system=${p.data.systemId} status=${p.data.overallStatus} monitored=${p.data.controlsMonitored} openPoam=${p.data.openPoamCount} next=${p.data.nextReviewDate}`,
  });
});
router.get("/cmrp/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getCmrpChain(lim(req.query["limit"])) }));

// ── INHR-CR: Control Inheritance Agreement ─────────────────────────────────────
router.post("/inhr", requireAdmin, async (req, res) => {
  const p = z.object({
    inheritingSystemId: z.string().min(1).max(128),
    providingSystemId: z.string().min(1).max(128),
    inheritedControlIds: z.array(z.string().min(1)).min(1).max(256),
    leveragedAtoId: z.string().min(1).max(128),
    inheritanceAgreementContent: z.string().min(1),
    agreementStatus: z.enum(["ACTIVE", "EXPIRED", "TERMINATED", "PENDING"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordInhrReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `INHR #${r.inhrSerial}: ${p.data.inheritingSystemId} inherits ${p.data.inheritedControlIds.length} controls from ${p.data.providingSystemId} status=${p.data.agreementStatus}`,
  });
});
router.get("/inhr/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getInhrChain(lim(req.query["limit"])) }));

// ── RMFH-CR: RMF Head (top-level governance anchor) ───────────────────────────
router.post("/rmfh", requireAdmin, async (req, res) => {
  const p = z.object({
    systemId: z.string().min(1).max(128),
    sspvTag: z.string().min(1).max(128),
    saraTag: z.string().min(1).max(128),
    atoaTag: z.string().min(1).max(128),
    openPoamCount: z.number().int().min(0),
    acceptablePoamThreshold: z.number().int().min(0),
    monitoringStatus: z.enum(["CURRENT", "OVERDUE", "NOT_STARTED"]),
    authorizationStatus: z.enum(["AUTHORIZED", "DENIED", "CONDITIONAL", "EXPIRED", "PENDING"]),
  }).safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordRmfhReceipt(p.data);
  return res.status(201).json({
    receipt: r,
    message: `RMFH #${r.rmfhSerial}: system=${p.data.systemId} auth=${p.data.authorizationStatus} monitoring=${p.data.monitoringStatus} openPoam=${p.data.openPoamCount}/${p.data.acceptablePoamThreshold}`,
  });
});
router.get("/rmfh/chain", requireAdmin, async (req, res) =>
  res.json({ chain: getRmfhChain(lim(req.query["limit"])) }));

export default router;
