import { randomUUID } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { requireApiKey } from "../middleware/security.js";
import {
  Meza53EntropyGate,
  Meza54OwnershipGate,
  Meza55EvidenceGate,
  createMeza56CodebookProof,
  createMeza57CodewordProof,
  createMeza58NucleusProof,
  runMeza5358Proof,
  runMeza56Codebook,
  runMeza57Session,
  runMeza58Nucleus,
} from "../services/gpMeza5358Proof.js";
import {
  MEZA5358_FILING_INPUTS,
  MEZA5358_HONESTY,
  candidateBindingDigest,
  type EvidenceBundle,
  type Meza5358Docket,
  sha256,
  verifyEvidenceBundle,
  verifyFilingBytes,
} from "../services/gpMeza5358Shared.js";

export const gpMeza5358Router = Router();

const digestSchema = z.string().regex(/^[a-f0-9]{64}$/);
const bindingSchema = (docket: Meza5358Docket) =>
  digestSchema.refine((value) => value === candidateBindingDigest(docket), {
    message: `candidate binding does not match ${docket}`,
  });

type ArchivedRun = {
  runId: string;
  docket: Meza5358Docket;
  createdAt: string;
  resultDigest: string;
  bundles: EvidenceBundle[];
  claims: Record<string, string>;
};

const runs = new Map<string, ArchivedRun>();
const runOrder: string[] = [];
const MAX_RUNS = 128;
const liveEntropyGate = new Meza53EntropyGate();

function archive(
  docket: Meza5358Docket,
  result: unknown,
  bundles: EvidenceBundle[],
  claims: Record<string, string> = {},
): ArchivedRun {
  const createdAt = new Date().toISOString();
  const runId = randomUUID();
  const record: ArchivedRun = {
    runId,
    docket,
    createdAt,
    resultDigest: sha256(result),
    bundles: structuredClone(bundles),
    claims: structuredClone(claims),
  };
  runs.set(runId, record);
  runOrder.push(runId);
  while (runOrder.length > MAX_RUNS) {
    const evicted = runOrder.shift();
    if (evicted) runs.delete(evicted);
  }
  return record;
}

function responseFor(
  docket: Meza5358Docket,
  result: unknown,
  bundles: EvidenceBundle[],
  claims: Record<string, string> = {},
) {
  const archived = archive(docket, result, bundles, claims);
  return {
    schema: "gp-meza-53-58-operation/v1",
    docket,
    candidate: MEZA5358_FILING_INPUTS[docket],
    candidateBindingDigest: candidateBindingDigest(docket),
    runId: archived.runId,
    createdAt: archived.createdAt,
    result,
    evidence: {
      resultDigest: archived.resultDigest,
      bundleCount: bundles.length,
      retrievalPath: `/gp-rtos/meza-53-58/evidence/${archived.runId}`,
      verificationPath: "/gp-rtos/meza-53-58/evidence/verify",
      claims,
    },
    executionSurface: "node-host-process",
    stateDurability: "process-lifetime-bounded",
    hardwareRooted: false,
    legalConclusion: false,
    complianceCertification: false,
    honesty: MEZA5358_HONESTY,
  };
}

function requireCurrentFiling(
  docket: Meza5358Docket,
  res: Parameters<Parameters<typeof gpMeza5358Router.post>[1]>[1],
): boolean {
  try {
    const verification = verifyFilingBytes(docket);
    if (verification.valid) return true;
    res.status(409).json({
      error: "immutable_candidate_source_drift",
      docket,
      expectedSha256: verification.expected,
      actualSha256: verification.actual,
    });
    return false;
  } catch {
    res.status(503).json({
      error: "immutable_candidate_source_unavailable",
      docket,
    });
    return false;
  }
}

function invalid(
  res: Parameters<Parameters<typeof gpMeza5358Router.post>[1]>[1],
  issues: unknown,
) {
  return res.status(400).json({ error: "invalid_gp_meza_53_58_request", issues });
}

gpMeza5358Router.get(
  "/gp-rtos/meza-53-58/proof",
  requireApiKey,
  (_req, res) => {
    const filingVerification = Object.fromEntries(
      (Object.keys(MEZA5358_FILING_INPUTS) as Meza5358Docket[])
        .map((docket) => [docket, verifyFilingBytes(docket)]),
    );
    if (!Object.values(filingVerification).every((item) => item.valid)) {
      return res.status(409).json({
        error: "immutable_candidate_source_drift",
        filingVerification,
      });
    }
    return res.json({
      ...runMeza5358Proof(),
      filingInputs: MEZA5358_FILING_INPUTS,
      filingVerification,
      executionSurface: "node-host-process",
      stateDurability: "process-lifetime-bounded",
      hardwareRooted: false,
      legalConclusion: false,
      complianceCertification: false,
      honesty: MEZA5358_HONESTY,
    });
  },
);

gpMeza5358Router.post("/gp-rtos/meza-53/evaluate", requireApiKey, (req, res) => {
  const parsed = z.object({
    sampleDigest: digestSchema,
    derivationDigest: digestSchema.optional(),
    entropyBits: z.number().finite().nonnegative(),
    floorBits: z.number().finite().nonnegative(),
    priorFloorBits: z.number().finite().nonnegative().optional(),
    candidateBindingDigest: bindingSchema("GP-MEZA-53"),
  }).strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error.issues);
  if (!requireCurrentFiling("GP-MEZA-53", res)) return;
  const result = liveEntropyGate.evaluate({
    ...parsed.data,
    binding: parsed.data.candidateBindingDigest,
  });
  return res.json(responseFor(
    "GP-MEZA-53",
    result,
    [liveEntropyGate.log.bundle()],
  ));
});

gpMeza5358Router.post("/gp-rtos/meza-54/partition", requireApiKey, (req, res) => {
  const parsed = z.object({
    modifications: z.array(z.object({
      tileId: z.string().min(1).max(128),
      ownerIds: z.array(z.string().min(1).max(128)).max(256),
    }).strict()).min(1).max(256),
    candidateBindingDigest: bindingSchema("GP-MEZA-54"),
  }).strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error.issues);
  if (!requireCurrentFiling("GP-MEZA-54", res)) return;
  const gate = new Meza54OwnershipGate();
  const result = gate.partition(
    parsed.data.modifications,
    parsed.data.candidateBindingDigest,
  );
  return res.json(responseFor("GP-MEZA-54", result, [gate.log.bundle()]));
});

gpMeza5358Router.post("/gp-rtos/meza-55/bind", requireApiKey, (req, res) => {
  const parsed = z.object({
    claimDigest: digestSchema,
    evidenceDigest: digestSchema.optional(),
    relevance: z.enum([
      "requirement-governing",
      "evidence-demonstrating",
      "process-gated",
    ]),
    candidateBindingDigest: bindingSchema("GP-MEZA-55"),
  }).strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error.issues);
  if (!requireCurrentFiling("GP-MEZA-55", res)) return;
  const gate = new Meza55EvidenceGate();
  const result = gate.evaluate({
    ...parsed.data,
    authorized: true,
    binding: parsed.data.candidateBindingDigest,
  });
  return res.json(responseFor(
    "GP-MEZA-55",
    { ...result, receiptChainVerification: gate.verifyReceipts() },
    [gate.attempts.bundle(), gate.log.bundle()],
  ));
});

gpMeza5358Router.post("/gp-rtos/meza-56/sift", requireApiKey, (req, res) => {
  const parsed = z.object({
    corpusBase64: z.string().min(1).max(350_000),
    domainId: z.string().min(1).max(128),
    minimumEntropyBits: z.number().finite().nonnegative().max(8).default(0),
    candidateBindingDigest: bindingSchema("GP-MEZA-56"),
  }).strict().safeParse(req.body);
  if (!parsed.success) return invalid(res, parsed.error.issues);
  if (!requireCurrentFiling("GP-MEZA-56", res)) return;
  const corpus = Buffer.from(parsed.data.corpusBase64, "base64");
  if (
    corpus.length === 0 ||
    corpus.length > 256 * 1024 ||
    corpus.toString("base64").replace(/=+$/, "") !==
      parsed.data.corpusBase64.replace(/=+$/, "")
  ) {
    return invalid(res, [{ message: "corpusBase64 must be canonical base64 up to 256 KiB" }]);
  }
  const chain = createMeza56CodebookProof();
  const result = runMeza56Codebook(chain, {
    binding: parsed.data.candidateBindingDigest,
    corpus,
    domainId: parsed.data.domainId,
    minimumEntropyBits: parsed.data.minimumEntropyBits,
  });
  corpus.fill(0);
  const claims: Record<string, string> = result.decision === "ACCEPTED" && result.receipt
    ? {
        cbssdReceiptHash: result.receipt.eventHash,
        codebookDigest: result.receipt.artifactDigests.codebook,
      }
    : {};
  return res.json(responseFor(
    "GP-MEZA-56",
    result,
    [chain.log.bundle()],
    claims,
  ));
});

gpMeza5358Router.post(
  "/gp-rtos/meza-57/encrypt-session",
  requireApiKey,
  (req, res) => {
    const parsed = z.object({
      meza56RunId: z.string().uuid(),
      symbolId: z.string().min(1).max(128),
      bitLength: z.number().int().min(0).max(64),
      stratum: z.string().min(1).max(64),
      position: z.number().int().nonnegative(),
      plaintextBase64: z.string().min(1).max(350_000),
      expectedCoverage: z.number().int().positive().max(65_536).default(1),
      continuity: z.boolean().default(true),
      volumePass: z.boolean().default(true),
      candidateBindingDigest: bindingSchema("GP-MEZA-57"),
    }).strict().safeParse(req.body);
    if (!parsed.success) return invalid(res, parsed.error.issues);
    if (!requireCurrentFiling("GP-MEZA-57", res)) return;
    const upstream = runs.get(parsed.data.meza56RunId);
    if (
      !upstream ||
      upstream.docket !== "GP-MEZA-56" ||
      !upstream.claims.cbssdReceiptHash ||
      !upstream.claims.codebookDigest
    ) {
      return res.status(409).json({ error: "verified_meza_56_run_required" });
    }
    const plaintext = Buffer.from(parsed.data.plaintextBase64, "base64");
    if (plaintext.length === 0 || plaintext.length > 256 * 1024) {
      return invalid(res, [{ message: "plaintextBase64 must decode to 1–262144 bytes" }]);
    }
    const chain = createMeza57CodewordProof();
    const result = runMeza57Session(chain, {
      ...parsed.data,
      binding: parsed.data.candidateBindingDigest,
      cbssdReceiptHash: upstream.claims.cbssdReceiptHash,
      codebookDigest: upstream.claims.codebookDigest,
      upstreamVerified: true,
      plaintext,
    });
    plaintext.fill(0);
    const claims: Record<string, string> = result.decision === "ACCEPTED" && result.receipt
      ? {
          cbssdReceiptHash: upstream.claims.cbssdReceiptHash,
          cwesdReceiptHash: result.receipt.eventHash,
          codebookDigest: upstream.claims.codebookDigest,
        }
      : {};
    return res.json(responseFor(
      "GP-MEZA-57",
      result,
      [chain.log.bundle()],
      claims,
    ));
  },
);

gpMeza5358Router.post(
  "/gp-rtos/meza-58/attest-session",
  requireApiKey,
  (req, res) => {
    const parsed = z.object({
      meza56RunId: z.string().uuid(),
      meza57RunId: z.string().uuid(),
      inputBase64: z.string().min(1).max(350_000),
      telemetryDigest: digestSchema,
      telemetryKind: z.enum(["host-measured", "synthetic"]),
      compatibleVersions: z.boolean(),
      rotationDigest: digestSchema,
      candidateBindingDigest: bindingSchema("GP-MEZA-58"),
    }).strict().safeParse(req.body);
    if (!parsed.success) return invalid(res, parsed.error.issues);
    if (!requireCurrentFiling("GP-MEZA-58", res)) return;
    const codebookRun = runs.get(parsed.data.meza56RunId);
    const codewordRun = runs.get(parsed.data.meza57RunId);
    if (
      !codebookRun ||
      !codewordRun ||
      codebookRun.docket !== "GP-MEZA-56" ||
      codewordRun.docket !== "GP-MEZA-57" ||
      !codebookRun.claims.cbssdReceiptHash ||
      !codewordRun.claims.cwesdReceiptHash ||
      codewordRun.claims.cbssdReceiptHash !==
        codebookRun.claims.cbssdReceiptHash
    ) {
      return res.status(409).json({
        error: "matching_verified_meza_56_and_57_runs_required",
      });
    }
    const bytes = Buffer.from(parsed.data.inputBase64, "base64");
    if (bytes.length === 0 || bytes.length > 256 * 1024) {
      return invalid(res, [{ message: "inputBase64 must decode to 1–262144 bytes" }]);
    }
    const chain = createMeza58NucleusProof();
    const result = runMeza58Nucleus(chain, {
      ...parsed.data,
      binding: parsed.data.candidateBindingDigest,
      cbssdReceiptHash: codebookRun.claims.cbssdReceiptHash,
      cwesdReceiptHash: codewordRun.claims.cwesdReceiptHash,
      upstreamVerified: true,
      bytes,
    });
    bytes.fill(0);
    const claims: Record<string, string> = result.decision === "ACCEPTED" && result.receipt
      ? {
          cbssdReceiptHash: codebookRun.claims.cbssdReceiptHash,
          cwesdReceiptHash: codewordRun.claims.cwesdReceiptHash,
          ncasdReceiptHash: result.receipt.eventHash,
        }
      : {};
    return res.json(responseFor(
      "GP-MEZA-58",
      result,
      [chain.log.bundle()],
      claims,
    ));
  },
);

gpMeza5358Router.get(
  "/gp-rtos/meza-53-58/evidence/:runId",
  requireApiKey,
  (req, res) => {
    const runId = Array.isArray(req.params.runId)
      ? req.params.runId[0]
      : req.params.runId;
    const record = runs.get(runId);
    if (!record) {
      return res.status(404).json({ error: "evidence_run_not_found_or_evicted" });
    }
    const verification = record.bundles.map((bundle) =>
      verifyEvidenceBundle(bundle, {
        headHash: bundle.headHash,
        count: bundle.expectedCount,
      })
    );
    return res.json({
      schema: "gp-meza-53-58-evidence-export/v1",
      ...record,
      verification,
      complete: verification.every((item) => item.valid),
      portableAfterRestart: false,
      honesty: MEZA5358_HONESTY,
    });
  },
);

gpMeza5358Router.post(
  "/gp-rtos/meza-53-58/evidence/verify",
  requireApiKey,
  (req, res) => {
    const parsed = z.object({ runId: z.string().uuid() }).strict().safeParse(req.body);
    if (!parsed.success) return invalid(res, parsed.error.issues);
    const record = runs.get(parsed.data.runId);
    if (!record) {
      return res.status(404).json({ error: "evidence_run_not_found_or_evicted" });
    }
    const bundles = record.bundles.map((bundle) => ({
      docket: bundle.docket,
      ...verifyEvidenceBundle(bundle, {
        headHash: bundle.headHash,
        count: bundle.expectedCount,
      }),
    }));
    return res.json({
      runId: record.runId,
      docket: record.docket,
      resultDigest: record.resultDigest,
      valid: bundles.every((item) => item.valid),
      bundles,
      scope: "bounded same-process authenticated evidence verification",
      portableAfterRestart: false,
      honesty: MEZA5358_HONESTY,
    });
  },
);

export default gpMeza5358Router;