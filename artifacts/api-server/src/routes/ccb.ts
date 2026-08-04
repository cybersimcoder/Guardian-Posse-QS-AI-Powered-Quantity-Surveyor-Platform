/**
 * Routes: FAM-CCB — Compliance Chain Bridge Family (GP-#1807–#1816)
 *
 * POST /api/ccb/rtir        GET /api/ccb/rtir/chain   — Real-Time Inference Receipt
 * POST /api/ccb/vpcr        GET /api/ccb/vpcr/chain   — Version-Pinned Compliance
 * POST /api/ccb/cxcb        GET /api/ccb/cxcb/chain   — Cross-Chain Composition Bridge
 * POST /api/ccb/dcpr        GET /api/ccb/dcpr/chain   — Delegated Compliance Proof
 * POST /api/ccb/pcbr        GET /api/ccb/pcbr/chain   — Predicate Composition Bridge
 * POST /api/ccb/xfcr        GET /api/ccb/xfcr/chain   — Cross-Framework Compliance
 * POST /api/ccb/mkrr        GET /api/ccb/mkrr/chain   — Monotonic Key Rotation
 * POST /api/ccb/tier        GET /api/ccb/tier/chain   — Tiered Anchor Checkpoint
 * POST /api/ccb/mcrt        GET /api/ccb/mcrt/chain   — Multi-Core RTOS Task
 * POST /api/ccb/isra        GET /api/ccb/isra/chain   — Interrupt Service Routine Attest
 */

import { Router, type IRouter } from "express";
import { z } from "zod/v4";
import { requireAdmin } from "../middleware/security.js";
import {
  recordRtirReceipt, getRtirChain,
  recordVpcrReceipt, getVpcrChain,
  recordCxcbReceipt, getCxcbChain,
  recordDcprReceipt, getDcprChain,
  recordPcbrReceipt, getPcbrChain,
  recordXfcrReceipt, getXfcrChain,
  recordMkrrReceipt, getMkrrChain,
  recordTierReceipt, getTierChain,
  recordMcrtReceipt, getMcrtChain,
  recordIsraReceipt, getIsraChain,
} from "../services/ccbReceipts.js";

const router: IRouter = Router();
const lim = (q: unknown) => Math.min(Number(q ?? 50), 200);

// ── RTIR-CR: Real-Time Inference Receipt ──────────────────────────────────────
const RtirSchema = z.object({
  modelId: z.string().min(1).max(256),
  modelVersionHash: z.string().min(1).max(128),
  inputHash: z.string().min(1).max(128),
  outputClass: z.string().min(1).max(256),
  confidenceHash: z.string().min(1).max(128),
});

router.post("/rtir", requireAdmin, async (req, res) => {
  const p = RtirSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordRtirReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `RTIR sealed: model=${p.data.modelId} inference #${r.rtirSerial}` });
});
router.get("/rtir/chain", requireAdmin, async (req, res) => {
  const chain = getRtirChain(lim(req.query["limit"]));
  return res.json({ chain, count: chain.length });
});

// ── VPCR-CR: Version-Pinned Compliance Receipt ────────────────────────────────
const VpcrSchema = z.object({
  targetType: z.string().min(1).max(64),
  targetId: z.string().min(1).max(256),
  targetTag: z.string().min(1).max(128),
  modelId: z.string().min(1).max(256),
  modelVersionHash: z.string().min(1).max(128),
});

router.post("/vpcr", requireAdmin, async (req, res) => {
  const p = VpcrSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordVpcrReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `VPCR sealed: ${p.data.targetType}/${p.data.targetId} pinned to model ${p.data.modelId} v#${r.vpcrSerial}` });
});
router.get("/vpcr/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getVpcrChain(lim(req.query["limit"])) });
});

// ── CXCB-CR: Cross-Chain Composition Bridge ───────────────────────────────────
const CxcbSchema = z.object({
  chainAId: z.string().min(1).max(128),
  chainAHead: z.string().min(1).max(128),
  chainBId: z.string().min(1).max(128),
  chainBHead: z.string().min(1).max(128),
  compositionRule: z.string().min(1).max(512),
});

router.post("/cxcb", requireAdmin, async (req, res) => {
  const p = CxcbSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordCxcbReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `CXCB bridge #${r.cxcbSerial}: ${p.data.chainAId} + ${p.data.chainBId} → ${r.bridgeHash.slice(0,16)}…` });
});
router.get("/cxcb/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getCxcbChain(lim(req.query["limit"])) });
});

// ── DCPR-CR: Delegated Compliance Proof Receipt ───────────────────────────────
const DcprSchema = z.object({
  principalId: z.string().min(1).max(256),
  delegateId: z.string().min(1).max(256),
  delegationScope: z.string().min(1).max(1024),
  delegationExpiry: z.string().min(1).max(64),
  delegateChainHead: z.string().min(1).max(128),
});

router.post("/dcpr", requireAdmin, async (req, res) => {
  const p = DcprSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordDcprReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `DCPR sealed: ${p.data.principalId} ← ${p.data.delegateId} expires ${p.data.delegationExpiry}` });
});
router.get("/dcpr/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getDcprChain(lim(req.query["limit"])) });
});

// ── PCBR-CR: Predicate Composition Bridge ─────────────────────────────────────
const PcbrSchema = z.object({
  frameworkIds: z.array(z.string().min(1)).min(1).max(20),
  verdictSummary: z.record(z.string(), z.enum(["SAT", "UNSAT"])),
  compositeScore: z.number().min(0).max(100),
});

router.post("/pcbr", requireAdmin, async (req, res) => {
  const p = PcbrSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordPcbrReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `PCBR #${r.pcbrSerial}: ${r.compositeVerdict} across ${p.data.frameworkIds.join("+")} score=${p.data.compositeScore}` });
});
router.get("/pcbr/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getPcbrChain(lim(req.query["limit"])) });
});

// ── XFCR-CR: Cross-Framework Compliance Receipt ───────────────────────────────
const XfcrSchema = z.object({
  sourceChainId: z.string().min(1).max(128),
  sourceChainHead: z.string().min(1).max(128),
  frameworkIds: z.array(z.string().min(1)).min(1).max(20),
});

router.post("/xfcr", requireAdmin, async (req, res) => {
  const p = XfcrSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordXfcrReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `XFCR #${r.xfcrSerial}: chain ${p.data.sourceChainId} mapped to [${p.data.frameworkIds.join(",")}]` });
});
router.get("/xfcr/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getXfcrChain(lim(req.query["limit"])) });
});

// ── MKRR-CR: Monotonic Key Rotation Receipt ───────────────────────────────────
const MkrrSchema = z.object({
  keyId: z.string().min(1).max(128),
  oldKeyFingerprint: z.string().min(1).max(128),
  newKeyFingerprint: z.string().min(1).max(128),
  rotationEpoch: z.number().int().min(0),
  rotationReason: z.string().min(1).max(512),
});

router.post("/mkrr", requireAdmin, async (req, res) => {
  const p = MkrrSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordMkrrReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `MKRR #${r.mkrrSerial}: key ${p.data.keyId} rotated epoch=${p.data.rotationEpoch}` });
});
router.get("/mkrr/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getMkrrChain(lim(req.query["limit"])) });
});

// ── TIER-CR: Tiered Anchor Checkpoint Receipt ─────────────────────────────────
const TierSchema = z.object({
  anchorIds: z.array(z.string().min(1)).min(1).max(128),
  intervalStart: z.string().min(1).max(64),
  intervalEnd: z.string().min(1).max(64),
  tierDepth: z.number().int().min(0).max(32),
});

router.post("/tier", requireAdmin, async (req, res) => {
  const p = TierSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordTierReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `TIER #${r.tierSerial}: ${p.data.anchorIds.length} anchors depth=${p.data.tierDepth} root=${r.tierMerkleRoot.slice(0,16)}…` });
});
router.get("/tier/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getTierChain(lim(req.query["limit"])) });
});

// ── MCRT-CR: Multi-Core RTOS Task Coordination Receipt ────────────────────────
const McrtSchema = z.object({
  taskId: z.string().min(1).max(128),
  coreId: z.number().int().min(0).max(255),
  affinityMask: z.string().min(1).max(64),
  migrationCount: z.number().int().min(0),
  coordinationTag: z.string().min(1).max(128),
});

router.post("/mcrt", requireAdmin, async (req, res) => {
  const p = McrtSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordMcrtReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `MCRT #${r.mcrtSerial}: task ${p.data.taskId} core=${p.data.coreId} migrations=${p.data.migrationCount}` });
});
router.get("/mcrt/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getMcrtChain(lim(req.query["limit"])) });
});

// ── ISRA-CR: Interrupt Service Routine Attestation Receipt ────────────────────
const IsraSchema = z.object({
  isrVectorId: z.string().min(1).max(128),
  triggerSource: z.string().min(1).max(256),
  nestingDepth: z.number().int().min(0).max(32),
  preemptedTaskId: z.string().min(1).max(128),
  latencyUs: z.number().min(0),
});

router.post("/isra", requireAdmin, async (req, res) => {
  const p = IsraSchema.safeParse(req.body);
  if (!p.success) return res.status(400).json({ error: "Invalid", issues: p.error.issues });
  const r = recordIsraReceipt(p.data);
  return res.status(201).json({ receipt: r, message: `ISRA #${r.israSerial}: ISR ${p.data.isrVectorId} depth=${p.data.nestingDepth} preempted=${p.data.preemptedTaskId} latency=${p.data.latencyUs}µs` });
});
router.get("/isra/chain", requireAdmin, async (req, res) => {
  return res.json({ chain: getIsraChain(lim(req.query["limit"])) });
});

export default router;
