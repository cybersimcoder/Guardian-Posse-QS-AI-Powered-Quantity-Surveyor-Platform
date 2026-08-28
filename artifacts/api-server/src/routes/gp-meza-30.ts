import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/security.js";
import { resolveVerifiedMeza29Run } from "./gp-meza-26-29.js";
import {
  candidateBindingDigest30,
  MEZA30_FILING_INPUTS,
  MEZA30_HONESTY,
  createMeza30EvidenceLog,
  verifyFilingBytes30,
} from "../services/gpMeza30Shared.js";
import {
  MEZA30_DECISIONS,
  runMeza30Proof,
  type Meza30ProofResult,
} from "../services/gpMeza30Proof.js";
import { sha256, verifyEvidenceBundle, type EvidenceBundle } from "../services/gpMeza2629Shared.js";

export const gpMeza30Router = Router();

const digestSchema = z.string().regex(/^[a-f0-9]{64}$/);
const uuidSchema = z.string().uuid();
const confidenceSchema = z.object({
  level: z.number().finite().min(0).max(1),
  basis: z.string().trim().min(1).max(256),
  windowStartMs: z.number().finite().optional(),
  windowEndMs: z.number().finite().optional(),
}).strict();
const pathSchema = z.object({
  pathId: z.string().trim().min(1).max(128),
  scope: z.string().trim().min(1).max(128),
  nodeIds: z.array(z.string().trim().min(1).max(128)).min(3).max(32),
  edgeIds: z.array(z.string().trim().min(1).max(256)).min(2).max(32),
}).strict();
const proofSchema = z.object({
  upstreamRunId: uuidSchema,
  paths: z.array(pathSchema).max(64).optional(),
  confidenceContext: confidenceSchema,
}).strict();

type ArchivedMeza30Run = {
  runId: string;
  createdAt: string;
  resultDigest: string;
  result: Meza30ProofResult;
  bundle: EvidenceBundle;
  anchor: { headHash: string; count: number };
};

const runs = new Map<string, ArchivedMeza30Run>();
const runOrder: string[] = [];
const MAX_RUNS = 128;
const meza30EvidenceLog = createMeza30EvidenceLog();

function currentFilingVerification() {
  return verifyFilingBytes30();
}

function invalid(res: Parameters<Parameters<typeof gpMeza30Router.post>[1]>[1], issues: unknown) {
  return res.status(400).json({ error: "invalid_gp_meza_30_request", issues });
}

function archive(result: Meza30ProofResult): ArchivedMeza30Run {
  const runId = randomUUID();
  const record: ArchivedMeza30Run = {
    runId,
    createdAt: new Date().toISOString(),
    resultDigest: sha256(result),
    result,
    bundle: structuredClone(result.bundle),
    anchor: {
      headHash: result.bundle.headHash,
      count: result.bundle.expectedCount,
    },
  };
  runs.set(runId, record);
  runOrder.push(runId);
  while (runOrder.length > MAX_RUNS) {
    const evicted = runOrder.shift();
    if (evicted) runs.delete(evicted);
  }
  return record;
}

function responseFor(record: ArchivedMeza30Run) {
  return {
    schema: "gp-meza-30-operation/v1",
    runId: record.runId,
    createdAt: record.createdAt,
    decisions: MEZA30_DECISIONS,
    result: record.result,
    filingInputs: MEZA30_FILING_INPUTS,
    filingVerification: currentFilingVerification(),
    candidateBindingDigest: candidateBindingDigest30(),
    upstream: {
      runId: record.result.detail.upstreamRunId,
      resultDigest: record.result.detail.upstreamResultDigest,
      receiptHash: record.result.receipt?.artifactDigests.upstream ?? null,
    },
    evidence: {
      resultDigest: record.resultDigest,
      retrievalPath: `/gp-rtos/meza-30/evidence/${record.runId}`,
      verificationPath: "/gp-rtos/meza-30/evidence/verify",
    },
    executionSurface: "node-host-process",
    stateDurability: "process-lifetime-bounded",
    hardwareRooted: false,
    legalConclusion: false,
    complianceCertification: false,
    honesty: MEZA30_HONESTY,
  };
}

gpMeza30Router.get("/gp-rtos/meza-30/filing", requireApiKey, (_req, res) => {
  return res.json({
    docket: MEZA30_FILING_INPUTS.docket,
    filing: MEZA30_FILING_INPUTS,
    candidateBindingDigest: candidateBindingDigest30(),
    verification: currentFilingVerification(),
    immutable: true,
  });
});

gpMeza30Router.post("/gp-rtos/meza-30/proof", requireApiKey, (req, res) => {
  const parsed = proofSchema.safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error.issues);
  const filingVerification = currentFilingVerification();
  if (!filingVerification.valid) {
    return res.status(409).json({
      error: "immutable_candidate_source_drift",
      filingVerification,
    });
  }
  const upstream = resolveVerifiedMeza29Run(parsed.data.upstreamRunId);
  if (!upstream) {
    return res.status(409).json({
      error: "verified_accepted_meza_29_run_required",
      upstreamRunId: parsed.data.upstreamRunId,
    });
  }
  try {
    const record = archive(runMeza30Proof({
      upstream,
      paths: parsed.data.paths,
      confidenceContext: parsed.data.confidenceContext,
      evidenceLog: meza30EvidenceLog,
    }));
    return res.json(responseFor(record));
  } catch (error) {
    return res.status(409).json({
      error: error instanceof Error ? error.message : "MEZA-30 proof rejected",
    });
  }
});

gpMeza30Router.get("/gp-rtos/meza-30/evidence/:runId", requireApiKey, (req, res) => {
  const runId = Array.isArray(req.params.runId) ? req.params.runId[0] : req.params.runId;
  const record = runs.get(runId);
  if (!record) return res.status(404).json({ error: "evidence_run_not_found_or_evicted" });
  const verification = verifyEvidenceBundle(record.bundle, record.anchor);
  return res.json({
    schema: "gp-meza-30-evidence-export/v1",
    runId: record.runId,
    createdAt: record.createdAt,
    resultDigest: record.resultDigest,
    result: record.result,
    bundle: record.bundle,
    verification,
    complete: verification.valid,
    portableAfterRestart: false,
    honesty: MEZA30_HONESTY,
  });
});

gpMeza30Router.post("/gp-rtos/meza-30/evidence/verify", requireApiKey, (req, res) => {
  const parsed = z.object({ runId: uuidSchema }).strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error.issues);
  const record = runs.get(parsed.data.runId);
  if (!record) return res.status(404).json({ error: "evidence_run_not_found_or_evicted" });
  const verification = verifyEvidenceBundle(record.bundle, record.anchor);
  return res.json({
    schema: "gp-meza-30-evidence-verification/v1",
    runId: record.runId,
    complete: verification.valid,
    verification,
    honesty: MEZA30_HONESTY,
  });
});

export default gpMeza30Router;