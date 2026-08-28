import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/security.js";
import {
  runMeza2629Proof,
  type FrameMode,
  type SecurityObservation,
} from "../services/gpMeza2629Proof.js";
import {
  candidateBindingDigest,
  MEZA2629_FILING_INPUTS,
  MEZA2629_HONESTY,
  type EvidenceBundle,
  type Meza2629Docket,
  sha256,
  verifyEvidenceBundle,
  verifyFilingBytes,
} from "../services/gpMeza2629Shared.js";

export const gpMeza2629Router = Router();

const modeSchema = z.enum(["lossless", "lossy"]);
const docketSchema = z.enum(["GP-MEZA-26", "GP-MEZA-27", "GP-MEZA-28", "GP-MEZA-29"]);

type ArchivedRun = {
  runId: string;
  createdAt: string;
  mode: FrameMode;
  resultDigest: string;
  result: ReturnType<typeof runMeza2629Proof>;
  bundles: EvidenceBundle[];
  anchors: Array<{ docket: string; headHash: string; count: number }>;
};

export type VerifiedMeza29Run = {
  runId: string;
  resultDigest: string;
  sourceScope: "synthetic-linac";
  result: ReturnType<typeof runMeza2629Proof>;
  bundle: EvidenceBundle;
  anchor: { headHash: string; count: number };
};

const runs = new Map<string, ArchivedRun>();
const runOrder: string[] = [];
const MAX_RUNS = 128;

function currentFilingVerification() {
  return Object.fromEntries(
    (Object.keys(MEZA2629_FILING_INPUTS) as Meza2629Docket[]).map((docket) => [
      docket,
      verifyFilingBytes(docket),
    ]),
  ) as Record<Meza2629Docket, ReturnType<typeof verifyFilingBytes>>;
}

function archive(result: ReturnType<typeof runMeza2629Proof>) {
  const runId = randomUUID();
  const createdAt = new Date().toISOString();
  const bundles = Object.values(result.stages).map((stage) =>
    structuredClone(stage.bundle),
  );
  const anchors = bundles.map((bundle) => ({
    docket: bundle.docket,
    headHash: bundle.headHash,
    count: bundle.expectedCount,
  }));
  const record: ArchivedRun = {
    runId,
    createdAt,
    mode: result.mode,
    resultDigest: sha256(result),
    result,
    bundles: structuredClone(bundles),
    anchors: structuredClone(anchors),
  };
  runs.set(runId, record);
  runOrder.push(runId);
  while (runOrder.length > MAX_RUNS) {
    const evicted = runOrder.shift();
    if (evicted) runs.delete(evicted);
  }
  return { record, bundles };
}

export function resolveVerifiedMeza29Run(runId: string): VerifiedMeza29Run | null {
  const record = runs.get(runId);
  if (!record) return null;
  const stage = record.result.stages["GP-MEZA-29"];
  const bundle = record.bundles.find((candidate) => candidate.docket === "GP-MEZA-29");
  const anchor = record.anchors.find((candidate) => candidate.docket === "GP-MEZA-29");
  if (!bundle || !anchor) return null;
  if (
    sha256(record.result) !== record.resultDigest ||
    stage.decision !== "ACCEPTED" ||
    stage.receipt?.eventHash !== bundle.headHash ||
    !verifyEvidenceBundle(bundle, anchor).valid ||
    !stage.detail.nodes.some((node) =>
      node.id === "concept:synthetic-linac-frame" &&
      node.type === "concept"
    )
  ) {
    return null;
  }
  return {
    runId: record.runId,
    resultDigest: record.resultDigest,
    sourceScope: "synthetic-linac",
    result: record.result,
    bundle: structuredClone(bundle),
    anchor: structuredClone(anchor),
  };
}

function invalid(res: Parameters<Parameters<typeof gpMeza2629Router.post>[1]>[1], issues: unknown) {
  return res.status(400).json({ error: "invalid_gp_meza_26_29_request", issues });
}

function requireCurrentFilings(
  res: Parameters<Parameters<typeof gpMeza2629Router.post>[1]>[1],
): boolean {
  const filingVerification = currentFilingVerification();
  if (Object.values(filingVerification).every((item) => item.valid)) return true;
  res.status(409).json({ error: "immutable_candidate_source_drift", filingVerification });
  return false;
}

function responseFor(result: ReturnType<typeof runMeza2629Proof>) {
  const { record } = archive(result);
  const filingVerification = currentFilingVerification();
  return {
    schema: "gp-meza-26-29-operation/v1",
    runId: record.runId,
    createdAt: record.createdAt,
    mode: result.mode,
    result,
    filingInputs: MEZA2629_FILING_INPUTS,
    filingVerification,
    candidateBindings: Object.fromEntries(
      (Object.keys(MEZA2629_FILING_INPUTS) as Meza2629Docket[]).map((docket) => [
        docket,
        candidateBindingDigest(docket),
      ]),
    ),
    evidence: {
      resultDigest: record.resultDigest,
      retrievalPath: `/gp-rtos/meza-26-29/evidence/${record.runId}`,
      verificationPath: "/gp-rtos/meza-26-29/evidence/verify",
    },
    executionSurface: "node-host-process",
    stateDurability: "process-lifetime-bounded",
    hardwareRooted: false,
    legalConclusion: false,
    complianceCertification: false,
    honesty: MEZA2629_HONESTY,
  };
}

gpMeza2629Router.get(
  "/gp-rtos/meza-26-29/proof",
  requireApiKey,
  (_req, res) => {
    if (!requireCurrentFilings(res)) return;
    return res.json({
      ...runMeza2629Proof(),
      filingInputs: MEZA2629_FILING_INPUTS,
      filingVerification: currentFilingVerification(),
      candidateBindings: Object.fromEntries(
        (Object.keys(MEZA2629_FILING_INPUTS) as Meza2629Docket[]).map((docket) => [
          docket,
          candidateBindingDigest(docket),
        ]),
      ),
      executionSurface: "node-host-process",
      stateDurability: "process-lifetime-bounded",
      hardwareRooted: false,
      legalConclusion: false,
      complianceCertification: false,
      honesty: MEZA2629_HONESTY,
    });
  },
);

gpMeza2629Router.post(
  "/gp-rtos/meza-26-29/proof",
  requireApiKey,
  (req, res) => {
    const parsed = z.object({
      seed: z.string().trim().min(1).max(128).optional(),
      mode: modeSchema.default("lossless"),
      frameCount: z.number().int().min(4).max(64).default(24),
      gapIndexes: z.array(z.number().int().min(0).max(63)).max(16).optional(),
      maxWorkItems: z.number().int().min(0).max(64).optional(),
      maxMemoryBytes: z.number().int().min(1).max(1024 * 1024).optional(),
    }).strict().safeParse(req.body);
    if (!parsed.success) return invalid(res, parsed.error.issues);
    if (!requireCurrentFilings(res)) return;
    const result = runMeza2629Proof(parsed.data);
    return res.json(responseFor(result));
  },
);

gpMeza2629Router.get(
  "/gp-rtos/meza-26-29/evidence/:runId",
  requireApiKey,
  (req, res) => {
    const runId = Array.isArray(req.params.runId) ? req.params.runId[0] : req.params.runId;
    const record = runs.get(runId);
    if (!record) return res.status(404).json({ error: "evidence_run_not_found_or_evicted" });
    const verification = record.bundles.map((bundle, index) =>
      verifyEvidenceBundle(bundle, record.anchors[index]),
    );
    return res.json({
      schema: "gp-meza-26-29-evidence-export/v1",
      runId: record.runId,
      createdAt: record.createdAt,
      mode: record.mode,
      resultDigest: record.resultDigest,
      result: record.result,
      bundles: record.bundles,
      verification,
      complete: verification.every((item) => item.valid),
      portableAfterRestart: false,
      honesty: MEZA2629_HONESTY,
    });
  },
);

gpMeza2629Router.post(
  "/gp-rtos/meza-26-29/evidence/verify",
  requireApiKey,
  (req, res) => {
    const parsed = z.object({ runId: z.string().uuid() }).strict().safeParse(req.body);
    if (!parsed.success) return invalid(res, parsed.error.issues);
    const record = runs.get(parsed.data.runId);
    if (!record) return res.status(404).json({ error: "evidence_run_not_found_or_evicted" });
    const verification = record.bundles.map((bundle, index) => ({
      docket: bundle.docket,
      ...verifyEvidenceBundle(bundle, record.anchors[index]),
    }));
    return res.json({
      schema: "gp-meza-26-29-evidence-verification/v1",
      runId: record.runId,
      complete: verification.every((item) => item.valid),
      verification,
      honesty: MEZA2629_HONESTY,
    });
  },
);

gpMeza2629Router.get(
  "/gp-rtos/meza-26-29/filings/:docket",
  requireApiKey,
  (req, res) => {
    const docket = req.params.docket as Meza2629Docket;
    if (!docketSchema.safeParse(docket).success) {
      return res.status(404).json({ error: "unknown_meza_26_29_docket" });
    }
    return res.json({
      docket,
      filing: MEZA2629_FILING_INPUTS[docket],
      candidateBindingDigest: candidateBindingDigest(docket),
      verification: verifyFilingBytes(docket),
      immutable: true,
    });
  },
);