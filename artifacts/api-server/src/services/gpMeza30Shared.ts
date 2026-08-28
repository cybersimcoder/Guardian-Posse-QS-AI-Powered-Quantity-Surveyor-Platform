import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  MEZA2629_GENESIS,
  ProcessEvidenceLog,
  sha256,
  type EvidenceBundle,
  type EvidenceEvent,
} from "./gpMeza2629Shared.js";
import type { GraphEdge, GraphNode, OutcomeDetail } from "./gpMeza2629Proof.js";

export const MEZA30_HONESTY =
  "Technical, bounded, process-local synthetic graph evidence only; not proof of real-world causation, security, certification, legal conclusion, compliance conclusion, or patentability determination." as const;

export const MEZA30_GENESIS = MEZA2629_GENESIS;

export const MEZA30_FILING_INPUTS = {
  docket: "GP-MEZA-30",
  applicationSourcePath: "patent-filing/applications/gp-meza-30-causal-outcome-ledger.md",
  applicationSha256: "f8ee8dd8297551b6eff698fe1985c1183d6e4fb004171b5ec5e86e13192014e9",
  drawingSourcePath: "patent-filing/drawings/specs/gp-meza-30-causal-outcome-ledger.mjs",
  drawingSha256: "17b0f97f2298cdcf07f3c07fc73e628c1756f79891882fa950f2d1a66a646b61",
  mechanismRevision: "evidence-to-outcome-causal-path-ledger/v1",
} as const;

export type Meza30Docket = typeof MEZA30_FILING_INPUTS.docket;

export const candidateBindingDigest30 = (): string =>
  sha256({ ...MEZA30_FILING_INPUTS });

export function verifyFilingBytes30(
  workspaceRoot = resolve(process.cwd(), "../.."),
): {
  valid: boolean;
  application: { expected: string; actual: string; valid: boolean };
  drawing: { expected: string; actual: string; valid: boolean };
} {
  const application = createHash("sha256")
    .update(readFileSync(resolve(workspaceRoot, MEZA30_FILING_INPUTS.applicationSourcePath)))
    .digest("hex");
  const drawing = createHash("sha256")
    .update(readFileSync(resolve(workspaceRoot, MEZA30_FILING_INPUTS.drawingSourcePath)))
    .digest("hex");
  return {
    valid:
      application === MEZA30_FILING_INPUTS.applicationSha256 &&
      drawing === MEZA30_FILING_INPUTS.drawingSha256,
    application: {
      expected: MEZA30_FILING_INPUTS.applicationSha256,
      actual: application,
      valid: application === MEZA30_FILING_INPUTS.applicationSha256,
    },
    drawing: {
      expected: MEZA30_FILING_INPUTS.drawingSha256,
      actual: drawing,
      valid: drawing === MEZA30_FILING_INPUTS.drawingSha256,
    },
  };
}

export type VerifiedMeza29Upstream = {
  runId: string;
  resultDigest: string;
  sourceScope: "synthetic-linac";
  result: {
    schema: "gp-meza-26-29-proof/v1";
    stages: {
      "GP-MEZA-29": {
        decision: "ACCEPTED" | string;
        receipt: EvidenceEvent | null;
        detail: OutcomeDetail;
      };
    };
  };
  bundle: EvidenceBundle;
  anchor: { headHash: string; count: number };
};

export function createMeza30EvidenceLog(clock = Date.now): ProcessEvidenceLog {
  return new ProcessEvidenceLog(
    "GP-MEZA-30",
    clock,
    256,
    "gp-meza-30-evidence/v1",
  );
}

export type Meza30Graph = {
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
};