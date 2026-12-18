import type { NativeResults } from "@/hooks/use-native-bridge-results";
import type { NucleusStatus } from "@/hooks/use-nucleus-codebooks";

export interface RepresentativeLsoaSnapshot {
  sessionId: string;
  auditChain: {
    sessionId: string;
    total: number;
    actions: Array<{
      action_id: string;
      chain_seq: number;
      action_type: string;
      instruction: string;
      status: string;
      cmmc_controls: string[];
      nist_controls: string[];
      result_summary: string;
      created_at: string;
      executed_at: string;
    }>;
  };
  verify: {
    valid: boolean;
    totalRecords: number;
    brokenLinks: Array<{ seq: number; actionId: string; reason?: string }>;
  };
  cmmc: {
    sessionId: string;
    practicesCovered: number;
    totalEvidenceRecords: number;
    practices: Array<{ control: string; label: string; evidenceCount: number; actionIds: string[] }>;
  };
  nistControlsCovered: number;
  relay: { connected: boolean; endpoint: string; sessionId: string };
  models: Array<{ name: string; url: string; reachable: boolean }>;
  compressionRuntime: {
    ready: boolean;
    manifest: {
      codec: { id: string; version: string; fingerprint: string };
      codebook: { status: string; sha256: string | null; governanceOnly: boolean };
      rtosValidation: { status: string; mode: string; onTarget: boolean };
    };
    eventIntegrity: { valid: boolean; count: number; head: string | null };
  };
  compressionRuns: Array<{
    runId: string;
    stage: string;
    verified: boolean;
    eventCount: number;
    updatedAt: string;
  }>;
}

const minsAgo = (m: number) => new Date(Date.now() - m * 60_000).toISOString();

export function buildRepresentativeNativeResults(): NativeResults {
  const capturedAt = new Date().toISOString();
  return {
    schema: "gp.rtos.hub.live-results.v1",
    identityDomain: "platform",
    capturedAt,
    status: "available",
    productionReady: false,
    reason: null,
    bridges: [
      {
        projectId: 101,
        nodeId: "preview-mac-hub-01",
        state: "available",
        reason: null,
        capturedAt,
        totalJobs: 3,
        truncated: false,
        jobs: [
          {
            jobId: "preview-job-nc2-01",
            action: "nc2.roundtrip",
            phase: "completed",
            timestamp: minsAgo(3),
            inputSha256: "a4d92b7f11e3084c90b6d1e2f4a80c5591b7e0d34a1f628c0e9b3d7a51c4e820",
            inputBytes: 48200,
            encodedBytes: 19412,
            encodedSha256: "7f01c8e2a55d34019f6b8e2c771a0d4f92e3b1c80a5d6e7f1234567890abcdef",
            ticketHash: "9f2a88c4e1b0773d5a214b6c8e0f1a3b5c7d9e1f2a4b6c8d0e2f4a6b8c0d2e4f",
            receiptHash: "4c8e12f9a3d06b57e8123c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d",
            signatureVerified: true,
            processTerminationVerified: true,
            reason: null,
          },
          {
            jobId: "preview-job-nc2-02",
            action: "nc2.roundtrip",
            phase: "completed",
            timestamp: minsAgo(14),
            inputSha256: "c18b3f204e6790a1d2c3b4a5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f70819",
            inputBytes: 16384,
            encodedBytes: 7102,
            encodedSha256: "3e5f7a9b1c2d4e6f8a0b2c4d6e8f0a1b3c5d7e9f1a2b3c4d5e6f7a8b9c0d1e2f",
            ticketHash: "3b71d0e9c2a4418f6e024a6c8e0f1a3b5c7d9e1f2a4b6c8d0e2f4a6b8c0d2e4f",
            receiptHash: "8a1f04d7c2b93e61a4053c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d",
            signatureVerified: false,
            processTerminationVerified: true,
            reason: "Detached Ed25519 signature not yet verified against pinned key",
          },
          {
            jobId: "preview-job-nc2-03",
            action: "nc2.roundtrip",
            phase: "accepted",
            timestamp: minsAgo(1),
            inputSha256: "e91a2b3c4d5e6f708192a3b4c5d6e7f8091a2b3c4d5e6f708192a3b4c5d6e7f8",
            inputBytes: 32768,
            encodedBytes: null,
            encodedSha256: null,
            ticketHash: "tkt_6d04f8a1b9c23e57d119",
            receiptHash: null,
            signatureVerified: true,
            processTerminationVerified: null,
            reason: null,
          },
        ],
      },
      {
        projectId: 102,
        nodeId: "preview-pi1-sovereign",
        state: "available",
        reason: null,
        capturedAt,
        totalJobs: 2,
        truncated: false,
        jobs: [
          {
            jobId: "preview-job-pi1-01",
            action: "nc2.roundtrip",
            phase: "expired",
            timestamp: minsAgo(29),
            inputSha256: "55a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f",
            inputBytes: 8192,
            encodedBytes: null,
            encodedSha256: null,
            ticketHash: "tkt_1a92c4e6f8b02d4e6f8a",
            receiptHash: null,
            signatureVerified: true,
            processTerminationVerified: null,
            reason: "Approval lease expired before edge execution completed",
          },
          {
            jobId: "preview-job-pi1-02",
            action: "nc2.roundtrip",
            phase: "interrupted",
            timestamp: minsAgo(45),
            inputSha256: "88f7e6d5c4b3a291807f6e5d4c3b2a1908f7e6d5c4b3a291807f6e5d4c3b2a19",
            inputBytes: 24576,
            encodedBytes: null,
            encodedSha256: null,
            ticketHash: "tkt_7c3e9a1b5d7f2a4c6e8b",
            receiptHash: null,
            signatureVerified: true,
            processTerminationVerified: false,
            reason: "Worker process exited without verified stop receipt",
          },
        ],
      },
    ],
  };
}

export function buildRepresentativeNucleusStatus(): NucleusStatus {
  const activeDigest = "d8f21a9c4e7b0351f6a82d4c9e1b7a3f5d0c8e2a4b6d8f0a2c4e6a8b0d2f4e6a";
  const candidateDigest = "9a3c5e7f1b2d4a6c8e0f1a3b5c7d9e1f2a4b6c8d0e2f4a6b8c0d2e4f6a8b0c2d";
  return {
    schema: "pcm4-nucleus-status-v2",
    product: {
      name: "Nucleus Edge Appliance (Representative Preview)",
      productionProfile: "NC2 Lossless Baseline",
      codebookProfile: "Codebook Full v2 (Evaluation)",
    },
    readiness: {
      productionLossless: "available",
      codebookMode: "active_evaluation",
      productionPromotionAllowed: false,
      reason: "Representative preview only — production promotion requires offline authority keys and independent live attestation.",
    },
    trust: {
      signatureAlgorithm: "Ed25519",
      trustedPublicKeyConfigured: true,
      trustedSignerFingerprint: "preview-ed25519-signer-7b4e91c0",
      signedPayloadContract: "pcm4-codebook-v2-canonical-json",
    },
    activeCodebook: {
      artifactDigest: activeDigest,
      codebookId: "pcm4-rp17-telemetry-v2",
      algorithm: "nucleus-codebook-full-v2",
      state: "active_evaluation",
      trainingMode: "approved-local-corpus",
      sourceDigest: "4b8e2d1a9c7f3056e8a1b4c7d0e3f6a9b2c5d8e1f4a7b0c3d6e9f2a5b8c1d4e7",
      sourceManifestDigest: "2a4c6e8f0b1d3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f3a",
      sourceFileCount: 18,
      sourceBytes: 1_428_480,
      approvalId: "APR-PREVIEW-2026-041",
      signerFingerprint: "preview-ed25519-signer-7b4e91c0",
      createdAt: minsAgo(180),
      createdBy: "operator@guardianposse.com",
      approvedAt: minsAgo(150),
      approvedBy: "superadmin@guardianposse.com",
      activatedAt: minsAgo(120),
      activatedBy: "superadmin@guardianposse.com",
      productionAt: null,
      productionBy: null,
      retiredAt: null,
      revokedAt: null,
      revokedBy: null,
      revocationReason: null,
    },
    codebooks: [
      {
        artifactDigest: activeDigest,
        codebookId: "pcm4-rp17-telemetry-v2",
        algorithm: "nucleus-codebook-full-v2",
        state: "active_evaluation",
        trainingMode: "approved-local-corpus",
        sourceDigest: "4b8e2d1a9c7f3056e8a1b4c7d0e3f6a9b2c5d8e1f4a7b0c3d6e9f2a5b8c1d4e7",
        sourceManifestDigest: "2a4c6e8f0b1d3e5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f3a",
        sourceFileCount: 18,
        sourceBytes: 1_428_480,
        approvalId: "APR-PREVIEW-2026-041",
        signerFingerprint: "preview-ed25519-signer-7b4e91c0",
        createdAt: minsAgo(180),
        createdBy: "operator@guardianposse.com",
        approvedAt: minsAgo(150),
        approvedBy: "superadmin@guardianposse.com",
        activatedAt: minsAgo(120),
        activatedBy: "superadmin@guardianposse.com",
        productionAt: null,
        productionBy: null,
        retiredAt: null,
        revokedAt: null,
        revokedBy: null,
        revocationReason: null,
      },
      {
        artifactDigest: candidateDigest,
        codebookId: "pcm4-icam-airmon-v2",
        algorithm: "nucleus-codebook-full-v2",
        state: "candidate",
        trainingMode: "synthetic-baseline",
        sourceDigest: "7e9a1c3e5b7d9f1a3c5e7b9d1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a",
        sourceManifestDigest: null,
        sourceFileCount: 13,
        sourceBytes: 612_352,
        approvalId: null,
        signerFingerprint: "preview-ed25519-signer-7b4e91c0",
        createdAt: minsAgo(40),
        createdBy: "operator@guardianposse.com",
        approvedAt: null,
        approvedBy: null,
        activatedAt: null,
        activatedBy: null,
        productionAt: null,
        productionBy: null,
        retiredAt: null,
        revokedAt: null,
        revokedBy: null,
        revocationReason: null,
      },
    ],
    policy: {
      codebooksAreEncryptionKeys: false,
      aiCanAuthorizeLifecycleChanges: false,
      activationRequiresNamedSuperAdmin: true,
      codebookModeIsProductionCertified: false,
    },
    acceptance: {
      trustedReviewerConfigured: true,
      trustedReviewerFingerprint: "preview-ed25519-reviewer-3e8a14d2",
      signedPayloadContract: "pcm4-codebook-acceptance-v1-canonical-json",
      promotionEligible: false,
      records: [
        {
          schema: "pcm4-codebook-acceptance-v1",
          acceptanceDigest: "6c8e0a2b4d6f8a0c2e4b6d8f0a2c4e6b8d0f2a4c6e8b0d2f4a6c8e0b2d4f6a8c",
          artifactDigest: activeDigest,
          workloadId: "representative-telemetry-v1",
          workloadManifestDigest: "1f3a5c7e9b1d3f5a7c9e1b3d5f7a9c1e3b5d7f9a1c3e5b7d9f1a3c5e7b9d1f3a",
          codecContract: "nucleus-full-v2-exact-byte",
          cases: [
            {
              caseId: "rp17-dose-frame",
              inputDigest: "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
              decodedDigest: "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90",
              inputBytes: 12_288,
              packedBytes: 4_812,
              exact: true,
            },
            {
              caseId: "icam-04-weekly-log",
              inputDigest: "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
              decodedDigest: "b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a1",
              inputBytes: 28_672,
              packedBytes: 10_944,
              exact: true,
            },
          ],
          passed: true,
          runAt: minsAgo(90),
          runBy: "operator@guardianposse.com",
          attestedAt: null,
          attestedBy: null,
          attestationSignerFingerprint: null,
          revokedAt: null,
          revokedBy: null,
          revocationReason: null,
        },
      ],
    },
  };
}

export function buildRepresentativeLsoaSnapshot(): RepresentativeLsoaSnapshot {
  const sessionId = "preview-representative-session";
  return {
    sessionId,
    auditChain: {
      sessionId,
      total: 5,
      actions: [
        {
          action_id: "prev-act-005",
          chain_seq: 5,
          action_type: "verigate_seal",
          instruction: "Seal NC2 round-trip receipt and anchor hash to CRTA chain",
          status: "completed",
          cmmc_controls: ["AU.L2-3.3.1", "AU.L2-3.3.8"],
          nist_controls: ["AU-3", "AU-9"],
          result_summary: "SHA-256 chain verified · 5/5 records linked",
          created_at: minsAgo(2),
          executed_at: minsAgo(2),
        },
        {
          action_id: "prev-act-004",
          chain_seq: 4,
          action_type: "nucleus_compress",
          instruction: "Compress weekly iCAM-04 telemetry frame via NC2 lossless profile",
          status: "completed",
          cmmc_controls: ["SC.L2-3.13.8", "SI.L2-3.14.6"],
          nist_controls: ["SC-8", "SI-7"],
          result_summary: "28,672 B → 10,944 B (2.62×) · byte-exact round-trip",
          created_at: minsAgo(7),
          executed_at: minsAgo(7),
        },
        {
          action_id: "prev-act-003",
          chain_seq: 3,
          action_type: "cmmc_evidence_export",
          instruction: "Generate CMMC 2.0 Level 2 control mapping bundle for audit pack",
          status: "completed",
          cmmc_controls: ["CA.L2-3.12.1", "CM.L2-3.4.1"],
          nist_controls: ["CA-2", "CM-2"],
          result_summary: "12 practices mapped with hash-bound action IDs",
          created_at: minsAgo(15),
          executed_at: minsAgo(15),
        },
        {
          action_id: "prev-act-002",
          chain_seq: 2,
          action_type: "pi_fleet_heartbeat",
          instruction: "Verify signed Ed25519 governance heartbeat from Sovereign Pi 1",
          status: "completed",
          cmmc_controls: ["IA.L2-3.5.1", "IA.L2-3.5.2"],
          nist_controls: ["IA-2", "IA-3"],
          result_summary: "Signature verified · lease current",
          created_at: minsAgo(23),
          executed_at: minsAgo(23),
        },
        {
          action_id: "prev-act-001",
          chain_seq: 1,
          action_type: "session_attest",
          instruction: "Initialize governed local operator session and pin policy digest",
          status: "completed",
          cmmc_controls: ["AC.L2-3.1.1", "AC.L2-3.1.2"],
          nist_controls: ["AC-2", "AC-3"],
          result_summary: "Policy root pinned · fail-closed mode active",
          created_at: minsAgo(34),
          executed_at: minsAgo(34),
        },
      ],
    },
    verify: {
      valid: true,
      totalRecords: 5,
      brokenLinks: [],
    },
    cmmc: {
      sessionId,
      practicesCovered: 12,
      totalEvidenceRecords: 5,
      practices: [
        { control: "AC.L2-3.1.1", label: "Authorized Access Control", evidenceCount: 1, actionIds: ["prev-act-001"] },
        { control: "AC.L2-3.1.2", label: "Transaction & Function Control", evidenceCount: 1, actionIds: ["prev-act-001"] },
        { control: "AU.L2-3.3.1", label: "System Auditing", evidenceCount: 2, actionIds: ["prev-act-005"] },
        { control: "AU.L2-3.3.8", label: "Audit Protection", evidenceCount: 1, actionIds: ["prev-act-005"] },
        { control: "CA.L2-3.12.1", label: "Security Assessments", evidenceCount: 1, actionIds: ["prev-act-003"] },
        { control: "CM.L2-3.4.1", label: "System Baselining", evidenceCount: 1, actionIds: ["prev-act-003"] },
        { control: "IA.L2-3.5.1", label: "Identification", evidenceCount: 1, actionIds: ["prev-act-002"] },
        { control: "IA.L2-3.5.2", label: "Authentication", evidenceCount: 1, actionIds: ["prev-act-002"] },
        { control: "SC.L2-3.13.8", label: "Data in Transit", evidenceCount: 1, actionIds: ["prev-act-004"] },
        { control: "SI.L2-3.14.6", label: "Monitor Communications", evidenceCount: 1, actionIds: ["prev-act-004"] },
      ],
    },
    nistControlsCovered: 14,
    relay: {
      connected: true,
      endpoint: "https://hub.preview.local/api/lsoa/relay",
      sessionId,
    },
    models: [
      { name: "Ollama · llama3.1:8b (local)", url: "http://127.0.0.1:11434", reachable: true },
      { name: "MLX Server · qwen2.5-coder (local)", url: "http://127.0.0.1:8088", reachable: true },
    ],
    compressionRuntime: {
      ready: true,
      manifest: {
        codec: { id: "nucleus-nc2", version: "2.4.0", fingerprint: "nc2-fp-7b91e4c0a2d8" },
        codebook: { status: "active_evaluation", sha256: "d8f21a9c4e7b0351", governanceOnly: true },
        rtosValidation: { status: "recorded-simulator-port", mode: "posix-proof", onTarget: false },
      },
      eventIntegrity: { valid: true, count: 5, head: "sha256:7f01c8e2a55d" },
    },
    compressionRuns: [
      { runId: "preview-run-003", stage: "verified_lossless", verified: true, eventCount: 5, updatedAt: minsAgo(7) },
      { runId: "preview-run-002", stage: "verified_lossless", verified: true, eventCount: 4, updatedAt: minsAgo(26) },
      { runId: "preview-run-001", stage: "verified_lossless", verified: true, eventCount: 3, updatedAt: minsAgo(52) },
    ],
  };
}
