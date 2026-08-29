import { describe, expect, it } from "vitest";
import type { CyberPostureDocument } from "./cyberdoc-control-map.js";
import type { OTComplyIntelligenceOutput } from "./otcomply-intelligence.js";
import {
  buildCyberDocPortfolioProof,
  projectCyberDocRelayMetadata,
} from "./cyberdoc-portfolio-proof.js";

const posture: CyberPostureDocument = {
  documentType: "Cybersecurity Posture Document",
  version: "1.0",
  generatedAt: "2026-08-28T00:00:00.000Z",
  sourceDocument: {
    docId: "cdoc-test",
    docName: "Synthetic OT policy",
    fingerprint: "a".repeat(64),
  },
  frameworks: ["IEC 62443", "NIST SP 800-82"],
  controlMappings: [{
    framework: "IEC 62443",
    controlId: "SR-1.1",
    title: "Human user identification and authentication",
    status: "evidence-found",
    confidence: "high",
    evidence: "SECRET SOURCE EXCERPT",
    basis: "Detected explicit access-control language.",
  }],
  coverage: {
    mappedControls: 1,
    evidenceFound: 1,
    gapsIndicated: 0,
    frameworksCovered: 1,
  },
  limitations: ["Reviewer validation required."],
};

const intelligence: OTComplyIntelligenceOutput = {
  ok: true,
  reused: false,
  parseId: "otpi-test",
  docHash: "a".repeat(64),
  sourceId: "cdoc-test",
  docType: "Policy",
  riskScore: 20,
  summary: "Synthetic summary",
  gaps: [],
  findings: [],
  recommendations: [],
  citations: [{ standardId: "IEC 62443", clause: "SR-1.1", coverage: "full" }],
  parseMs: 4,
  parserVersion: "OTPI-v1.0",
  receipts: {
    "OTPI-CR": { tag: "otpi-tag", prev: "genesis", invention: "test", desc: "test" },
    "OTAG-CR": { tag: "otag-tag", vectors: [], overall: 80, invention: "test", desc: "test" },
    "OTRG-CR": { tag: "otrg-tag", edgesAdded: 1, invention: "test", desc: "test" },
    "OTDD-CR": {
      tag: "otdd-tag",
      driftScore: 0,
      alert: false,
      delta: {},
      baselineN: 1,
      invention: "test",
      desc: "test",
    },
  },
};

describe("CyberDoc portfolio proof package", () => {
  it("binds CyberDoc and OTComply identities while preserving counsel-review labels", () => {
    const proof = buildCyberDocPortfolioProof({
      docId: "cdoc-test",
      docName: "Synthetic OT policy",
      fingerprint: "a".repeat(64),
      submittedAt: "2026-08-28T00:00:00.000Z",
      chainTag: "cdoc-chain",
      postureDocument: posture,
      intelligence,
    });

    expect(proof.source.fingerprint).toBe(intelligence.docHash);
    expect(proof.intelligence.parseId).toBe("otpi-test");
    expect(proof.intelligence.receipts).toEqual({
      "OTPI-CR": "otpi-tag",
      "OTAG-CR": "otag-tag",
      "OTRG-CR": "otrg-tag",
      "OTDD-CR": "otdd-tag",
    });
    expect(proof.portfolioReferences).toContainEqual(expect.objectContaining({
      reference: expect.stringContaining("Letter I"),
      status: "counsel-review-candidate",
    }));
    expect(proof.reviewerLimitations.join(" ")).toContain("not an application or filing");
  });

  it("marks an unavailable intelligence stage as partial without invalidating CyberDoc", () => {
    const proof = buildCyberDocPortfolioProof({
      docId: "cdoc-test",
      docName: "Synthetic OT policy",
      fingerprint: "a".repeat(64),
      submittedAt: "2026-08-28T00:00:00.000Z",
      chainTag: "cdoc-chain",
      postureDocument: posture,
      intelligence: null,
      intelligenceError: "model unavailable",
    });

    expect(proof.status).toBe("partial");
    expect(proof.source.cdocReceiptTag).toBe("cdoc-chain");
    expect(proof.intelligence.status).toBe("unavailable");
    expect(proof.unresolvedStates).toContainEqual(expect.stringContaining("OTComply intelligence unavailable"));
  });

  it("projects metadata for relay without source excerpts or analysis summaries", () => {
    const proof = buildCyberDocPortfolioProof({
      docId: "cdoc-test",
      docName: "Synthetic OT policy",
      fingerprint: "a".repeat(64),
      submittedAt: "2026-08-28T00:00:00.000Z",
      chainTag: "cdoc-chain",
      postureDocument: posture,
      intelligence,
    });
    const relay = projectCyberDocRelayMetadata({
      docId: "cdoc-test",
      docName: "Synthetic OT policy",
      fingerprint: "a".repeat(64),
      compressedPayload: "compressed",
      chainTag: "cdoc-chain",
      prevTag: null,
      submittedAt: "2026-08-28T00:00:00.000Z",
      analysis: {
        riskScore: 20,
        aiGeneratedFlag: false,
        threatClassification: ["SECRET THREAT CLASS"],
        complianceGaps: ["SECRET GAP STRING"],
      },
      postureDocument: posture,
      intelligence,
      proofPackage: proof,
    });
    const serialized = JSON.stringify(relay);

    expect(serialized).not.toContain("SECRET SOURCE EXCERPT");
    expect(serialized).not.toContain("Synthetic summary");
    expect(serialized).not.toContain("Synthetic OT policy");
    expect(serialized).not.toContain("SECRET THREAT CLASS");
    expect(serialized).not.toContain("SECRET GAP STRING");
    expect(serialized).not.toContain("SR-1.1");
    expect(serialized).not.toContain("\"evidence\"");
    expect(serialized).toContain("otpi-test");
    expect(serialized).toContain(proof.packageHash);
  });

  it("reconstructs the same package identity and hash for the same evidence", () => {
    const input = {
      docId: "cdoc-test",
      docName: "Synthetic OT policy",
      fingerprint: "a".repeat(64),
      submittedAt: "2026-08-28T00:00:00.000Z",
      chainTag: "cdoc-chain",
      postureDocument: posture,
      intelligence,
    };
    expect(buildCyberDocPortfolioProof(input)).toEqual(buildCyberDocPortfolioProof(input));
  });
});