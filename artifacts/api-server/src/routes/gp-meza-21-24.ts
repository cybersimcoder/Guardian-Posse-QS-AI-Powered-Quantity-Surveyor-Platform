import { Router } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/security.js";
import { runMeza2124Proof } from "../services/gpMeza2124Proof.js";
import {
  MEZA_EXECUTION_HONESTY,
} from "../services/gpMeza2124Shared.js";
import {
  MEZA21_DECISIONS,
  Meza21PathProvenanceGate,
} from "../services/gpMeza21PathProvenance.js";
import {
  MEZA22_DECISIONS,
  Meza22EgressSelector,
} from "../services/gpMeza22EgressSelector.js";
import {
  MEZA23_DECISIONS,
  Meza23NetworkTwinReconciler,
} from "../services/gpMeza23NetworkTwin.js";
import {
  MEZA24_DECISIONS,
  Meza24TrustBudgetChain,
} from "../services/gpMeza24TrustHandoff.js";

export const gpMeza2124Router = Router();

const digestSchema = z.string().regex(/^[a-f0-9]{64}$/);
const pathHandoffSchema = z.object({
  source: z.literal("GP-MEZA-21"),
  pathId: z.string().min(1).max(128),
  scope: z.string().min(1).max(128),
  decision: z.literal("ACCEPTED"),
  receiptHash: digestSchema,
  observedPathDigest: digestSchema,
  predecessorDigest: digestSchema,
  candidateBindingDigest: digestSchema,
});
const pathSchema = z.object({
  pathId: z.string().min(1).max(128),
  scope: z.string().min(1).max(128),
  declaredPath: z.array(z.string().min(1).max(128)).min(2).max(128),
  observedPath: z.array(z.string().min(1).max(128)).min(2).max(128),
  nodes: z.array(z.object({
    nodeId: z.string().min(1).max(128),
    interfaceId: z.string().min(1).max(128),
    scope: z.string().min(1).max(128),
  })).min(2).max(256),
  policyEdges: z.array(z.object({
    edgeId: z.string().min(1).max(128),
    fromNodeId: z.string().min(1).max(128),
    toNodeId: z.string().min(1).max(128),
    policyId: z.string().min(1).max(128),
    allowed: z.boolean(),
  })).max(512),
  observationWindow: z.object({
    startMs: z.number().finite(),
    endMs: z.number().finite(),
  }),
  observedAtMs: z.number().finite(),
  observationComplete: z.boolean(),
  predecessorDigest: digestSchema,
  candidateBindingDigest: digestSchema,
});
const egressSchema = z.object({
  requestId: z.string().min(1).max(128),
  destination: z.string().min(1).max(256),
  dataClass: z.string().min(1).max(128),
  trustContext: z.string().min(1).max(128),
  maxCost: z.number().finite().nonnegative(),
  allowedDestinations: z.array(z.string().min(1).max(256)).max(256),
  candidates: z.array(z.object({
    routeId: z.string().min(1).max(128),
    destination: z.string().min(1).max(256),
    dataClass: z.string().min(1).max(128),
    trustContext: z.string().min(1).max(128),
    cost: z.number().finite().nonnegative(),
    authorized: z.boolean(),
    available: z.boolean(),
  })).max(256),
  predecessorDigest: digestSchema,
  pathHandoff: pathHandoffSchema,
  requestedAtMs: z.number().finite(),
  validUntilMs: z.number().finite(),
  candidateBindingDigest: digestSchema,
});
const twinSchema = z.object({
  twinId: z.string().min(1).max(128),
  scope: z.string().min(1).max(128),
  alignmentWindow: z.object({
    startMs: z.number().finite(),
    endMs: z.number().finite(),
  }),
  observations: z.array(z.object({
    source: z.enum(["local", "edge", "external"]),
    topologyDigest: z.string().min(1).max(256),
    observedAtMs: z.number().finite(),
    scope: z.string().min(1).max(128),
  })).max(3),
  predecessorDigest: digestSchema,
  pathHandoff: pathHandoffSchema,
  verificationAvailable: z.boolean(),
  candidateBindingDigest: digestSchema,
});
const grantSchema = z.object({
  grantId: z.string().min(1).max(128),
  scope: z.array(z.string().min(1).max(128)).min(1).max(128),
  budget: z.number().finite().nonnegative(),
  expiresAtMs: z.number().finite(),
  predecessorDigest: digestSchema,
  revoked: z.boolean().default(false),
  parentReceiptHash: digestSchema.nullable(),
  parentGrantId: z.string().min(1).max(256).nullable(),
  consumed: z.boolean().default(false),
  candidateBindingDigest: digestSchema,
});
const transferSchema = z.object({
  transferId: z.string().min(1).max(128),
  grantId: z.string().min(1).max(256),
  relayId: z.string().min(1).max(128),
  requestedScope: z.array(z.string().min(1).max(128)).min(1).max(128),
  requestedSpend: z.number().finite().nonnegative(),
  nowMs: z.number().finite(),
  predecessorDigest: digestSchema,
  parentReceiptHash: digestSchema.nullable(),
  relayReady: z.boolean(),
  candidateBindingDigest: digestSchema,
});

const livePathGate = new Meza21PathProvenanceGate();
const liveEgressSelector = new Meza22EgressSelector(
  (handoff) => livePathGate.verifyHandoff(handoff),
);
const liveTwinReconciler = new Meza23NetworkTwinReconciler(
  () => Date.now(),
  256,
  (handoff) => livePathGate.verifyHandoff(handoff),
);
const liveTrustChain = new Meza24TrustBudgetChain();

function invalid(res: Parameters<Parameters<typeof gpMeza2124Router.post>[1]>[1], docket: string, issues: unknown) {
  return res.status(400).json({ error: `Invalid ${docket} request`, issues });
}

gpMeza2124Router.get("/gp-rtos/meza-21-24/proof", (_req, res) => {
  return res.json(runMeza2124Proof());
});

gpMeza2124Router.post("/gp-rtos/meza-21/path", requireApiKey, (req, res) => {
  const parsed = pathSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-21", parsed.error.issues);
  return res.json({
    docket: "GP-MEZA-21",
    decisions: MEZA21_DECISIONS,
    result: livePathGate.evaluate(parsed.data),
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

gpMeza2124Router.post("/gp-rtos/meza-22/select", requireApiKey, (req, res) => {
  const parsed = egressSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-22", parsed.error.issues);
  return res.json({
    docket: "GP-MEZA-22",
    decisions: MEZA22_DECISIONS,
    result: liveEgressSelector.select(parsed.data),
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

gpMeza2124Router.post("/gp-rtos/meza-23/reconcile", requireApiKey, (req, res) => {
  const parsed = twinSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-23", parsed.error.issues);
  return res.json({
    docket: "GP-MEZA-23",
    decisions: MEZA23_DECISIONS,
    result: liveTwinReconciler.reconcile(parsed.data),
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

gpMeza2124Router.post("/gp-rtos/meza-24/issue", requireApiKey, (req, res) => {
  const parsed = grantSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-24 grant", parsed.error.issues);
  try {
    liveTrustChain.issue(parsed.data);
  } catch (error) {
    return res.status(409).json({
      error: error instanceof Error ? error.message : "GP-MEZA-24 grant rejected",
    });
  }
  return res.status(201).json({
    docket: "GP-MEZA-24",
    issued: true,
    grantId: parsed.data.grantId,
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

gpMeza2124Router.post("/gp-rtos/meza-24/transfer", requireApiKey, (req, res) => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-24 transfer", parsed.error.issues);
  return res.json({
    docket: "GP-MEZA-24",
    decisions: MEZA24_DECISIONS,
    result: liveTrustChain.transfer(parsed.data),
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

gpMeza2124Router.post("/gp-rtos/meza-24/revoke", requireApiKey, (req, res) => {
  const parsed = z.object({ grantId: z.string().min(1).max(256) }).safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-24 revocation", parsed.error.issues);
  const revoked = liveTrustChain.revoke(parsed.data.grantId);
  return res.status(revoked ? 200 : 404).json({
    docket: "GP-MEZA-24",
    grantId: parsed.data.grantId,
    revoked,
  });
});

gpMeza2124Router.post("/gp-rtos/meza-24/close", requireApiKey, (req, res) => {
  const parsed = z.object({
    grantId: z.string().min(1).max(256),
    finalReceiptHash: digestSchema.nullable(),
  }).safeParse(req.body);
  if (!parsed.success) return invalid(res, "GP-MEZA-24 closure", parsed.error.issues);
  return res.json({
    docket: "GP-MEZA-24",
    decision: liveTrustChain.close(parsed.data.grantId, parsed.data.finalReceiptHash),
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

gpMeza2124Router.get("/gp-rtos/meza-24/chain/:grantId", requireApiKey, (req, res) => {
  const grantId = Array.isArray(req.params.grantId)
    ? req.params.grantId[0]
    : req.params.grantId;
  const chain = liveTrustChain.getChain(grantId);
  if (!chain) return res.status(404).json({ error: "GP-MEZA-24 grant not found" });
  return res.json({
    docket: "GP-MEZA-24",
    chain,
    honesty: MEZA_EXECUTION_HONESTY,
  });
});

export default gpMeza2124Router;