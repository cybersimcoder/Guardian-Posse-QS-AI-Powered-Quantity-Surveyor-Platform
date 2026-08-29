import * as crypto from "node:crypto";
import type { CyberPostureDocument } from "./cyberdoc-control-map.js";
import type { OTComplyIntelligenceOutput } from "./otcomply-intelligence.js";

export type PortfolioProofStatus = "generated" | "partial" | "reviewer-required";

export interface CyberDocPortfolioProofPackage {
  schema: "gp-cyberdoc-portfolio-proof/v1";
  packageId: string;
  packageHash: string;
  status: PortfolioProofStatus;
  generatedAt: string;
  source: {
    cyberDocId: string;
    docName: string;
    fingerprint: string;
    cdocReceiptTag: string;
    submittedAt: string;
  };
  posture: {
    frameworks: string[];
    mappedControls: number;
    evidenceFound: number;
    gapsIndicated: number;
    observations: Array<{
      framework: string;
      controlId: string;
      status: "evidence-found" | "gap-indicated";
      confidence: "high" | "medium";
      basis: string;
    }>;
  };
  intelligence: {
    status: "complete" | "unavailable";
    parseId: string | null;
    docHash: string | null;
    sourceId: string | null;
    parserVersion: string | null;
    receipts: Record<string, string>;
    regulatoryCitations: Array<{
      standardId: string;
      clause: string;
      coverage: "full" | "partial" | "gap";
    }>;
    drift: { score: number; alert: boolean; baselineN: number } | null;
    error: string | null;
  };
  portfolioReferences: Array<{
    reference: string;
    status: "counsel-review-candidate" | "technical-portfolio-reference";
    relevance: string;
  }>;
  unresolvedStates: string[];
  reviewerLimitations: string[];
}

function sha256hex(value: string): string {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function buildCyberDocPortfolioProof(input: {
  docId: string;
  docName: string;
  fingerprint: string;
  submittedAt: string;
  chainTag: string;
  postureDocument: CyberPostureDocument;
  intelligence: OTComplyIntelligenceOutput | null;
  intelligenceError?: string | null;
}): CyberDocPortfolioProofPackage {
  const packageId = `gp-proof-${sha256hex(`${input.docId}:${input.fingerprint}`).slice(0, 20)}`;
  // Bind package generation to the immutable submission event so reconstructing
  // the same evidence graph produces the same package hash.
  const generatedAt = input.submittedAt;
  const intelligenceReceipts = input.intelligence
    ? Object.fromEntries(
        Object.entries(input.intelligence.receipts).map(([name, receipt]) => [name, receipt.tag]),
      )
    : {};
  const unavailableReceipts = Object.values(intelligenceReceipts).some(tag => tag === "unavailable");
  const unresolvedStates = [
    ...(input.intelligence ? [] : ["OTComply intelligence unavailable; reviewer must assess the source independently."]),
    ...(unavailableReceipts ? ["One or more OTComply receipt references are unavailable."] : []),
    ...(input.postureDocument.coverage.gapsIndicated > 0
      ? [`${input.postureDocument.coverage.gapsIndicated} control mapping(s) indicate potential gaps requiring review.`]
      : []),
  ];

  const unsigned = {
    schema: "gp-cyberdoc-portfolio-proof/v1" as const,
    packageId,
    status: (!input.intelligence || unavailableReceipts
      ? "partial"
      : input.postureDocument.coverage.gapsIndicated > 0
        ? "reviewer-required"
        : "generated") as PortfolioProofStatus,
    generatedAt,
    source: {
      cyberDocId: input.docId,
      docName: input.docName,
      fingerprint: input.fingerprint,
      cdocReceiptTag: input.chainTag,
      submittedAt: input.submittedAt,
    },
    posture: {
      frameworks: input.postureDocument.frameworks,
      mappedControls: input.postureDocument.coverage.mappedControls,
      evidenceFound: input.postureDocument.coverage.evidenceFound,
      gapsIndicated: input.postureDocument.coverage.gapsIndicated,
      observations: input.postureDocument.controlMappings.map(mapping => ({
        framework: mapping.framework,
        controlId: mapping.controlId,
        status: mapping.status,
        confidence: mapping.confidence,
        basis: mapping.basis,
      })),
    },
    intelligence: {
      status: input.intelligence ? "complete" as const : "unavailable" as const,
      parseId: input.intelligence?.parseId ?? null,
      docHash: input.intelligence?.docHash ?? null,
      sourceId: input.intelligence?.sourceId ?? null,
      parserVersion: input.intelligence?.parserVersion ?? null,
      receipts: intelligenceReceipts,
      regulatoryCitations: input.intelligence?.citations ?? [],
      drift: input.intelligence
        ? {
            score: input.intelligence.receipts["OTDD-CR"].driftScore,
            alert: input.intelligence.receipts["OTDD-CR"].alert,
            baselineN: input.intelligence.receipts["OTDD-CR"].baselineN,
          }
        : null,
      error: input.intelligenceError ?? null,
    },
    portfolioReferences: [
      {
        reference: "Letter I — Cybersecurity and AI Governance Bridge",
        status: "counsel-review-candidate" as const,
        relevance: "Operational evidence flow from source fingerprint through governed intelligence receipts and reviewer package.",
      },
      {
        reference: "GP-MEZA technical portfolio",
        status: "technical-portfolio-reference" as const,
        relevance: "Immutable technical materials describing bounded capture, integrity, recovery, outcome-graph, and causal-ledger mechanisms.",
      },
    ],
    unresolvedStates,
    reviewerLimitations: [
      "This package reports evidence observations and pipeline receipts; it is not a compliance certification or legal opinion.",
      "Control mappings, regulatory citations, and AI governance vectors require qualified human review against the complete source and current framework publications.",
      "Portfolio references do not establish patentability, inventorship, ownership, priority, freedom to operate, filing status, or claim coverage.",
      "Letter I is a counsel-review portfolio candidate, not an application or filing.",
    ],
  };
  return {
    ...unsigned,
    packageHash: sha256hex(JSON.stringify(unsigned)),
  };
}

export function projectCyberDocRelayMetadata(record: {
  docId: string;
  docName: string;
  fingerprint: string;
  compressedPayload: string;
  chainTag: string;
  prevTag: string | null;
  submittedAt: string;
  analysis: {
    riskScore: number;
    aiGeneratedFlag: boolean;
    threatClassification: string[];
    complianceGaps: string[];
  } | null;
  postureDocument: CyberPostureDocument | null;
  intelligence: OTComplyIntelligenceOutput | null;
  proofPackage: CyberDocPortfolioProofPackage | null;
}) {
  return {
    docId: record.docId,
    fingerprint: record.fingerprint,
    compressedPayload: record.compressedPayload,
    chainTag: record.chainTag,
    prevTag: record.prevTag,
    riskScore: record.analysis?.riskScore ?? null,
    aiFlag: record.analysis?.aiGeneratedFlag ?? null,
    posture: record.postureDocument ? {
      frameworks: record.postureDocument.frameworks,
      mappedControls: record.postureDocument.coverage.mappedControls,
      evidenceFound: record.postureDocument.coverage.evidenceFound,
      gapsIndicated: record.postureDocument.coverage.gapsIndicated,
    } : null,
    intelligence: record.intelligence ? {
      parseId: record.intelligence.parseId,
      docHash: record.intelligence.docHash,
      receipts: Object.fromEntries(
        Object.entries(record.intelligence.receipts).map(([name, receipt]) => [name, receipt.tag]),
      ),
    } : null,
    proofPackage: record.proofPackage ? {
      packageId: record.proofPackage.packageId,
      packageHash: record.proofPackage.packageHash,
      status: record.proofPackage.status,
    } : null,
    submittedAt: record.submittedAt,
  };
}