import type { PiLifecycleType } from "./pentestPiLifecycle.js";

export interface PiLifecycleDraftControlReference {
  framework: "CMMC-L2" | "NIST-800-171";
  controlId: string;
  nistControlId: string;
  registryVersion: "NIST-SP-800-171-REV2-CMMC-L2";
  registryBinding: "CMMC_L2_REV2_CANONICAL_IDENTIFIERS";
}
export interface PiLifecycleDraftMapping {
  mappingId: string;
  version: "1.0.0";
  sourceClass: string;
  status: "provisional_not_approved";
  coverageStatus: "observed_candidate_records" | "source_gap_no_observed_records";
  observedRecords: number;
  basis: string;
  controls: PiLifecycleDraftControlReference[];
  humanReview: {
    required: true;
    status: "not_reviewed";
    reviewerId: null;
    reviewedAt: null;
    decision: null;
  };
  satisfactionStatus: "not_assessed";
  certificationStatus: "not_claimed";
}

export interface PiComplianceIntelligenceFreshness {
  status: "fresh" | "stale" | "unknown";
  ageSeconds: number | null;
  latestAt: string | null;
}

export interface PiComplianceIntelligenceSource {
  sourceClass: string;
  status: string;
  observedRecords: number;
  totalRecords?: number;
  truncated?: boolean;
  campaignsRead?: number;
  ledgerIntegrity?: string;
  freshness: PiComplianceIntelligenceFreshness;
}

export interface PiComplianceIntelligenceCampaign {
  sourceClass: "pi2_campaign_authorization";
  campaignId: string;
  campaignName: string;
  mode: string;
  status: string;
  authorizationConfirmed: boolean;
  authorizationActor: string;
  operatorApproved: boolean;
  authorizationHash: string;
  allowedHostnames: string[];
  exclusions: string[];
  stopConditions: string[];
  approvedTechniques: string[];
  windowStart: string | null;
  windowEnd: string | null;
  stoppedReason: string | null;
  createdAt: string | null;
  updatedAt: string | null;
  candidateMappingIds: string[];
  candidateMappingStatus: "provisional_not_approved";
  lifecycleVerification?: {
    valid: boolean;
    verificationScope: "complete_ledger" | "bounded_tail";
    verifiedThrough: string | null;
    hasMore: boolean;
    returnedCount: number;
  };
}

export interface Pi1GovernedCommandEvent {
  sourceClass: "pi1_governed_command";
  recordId: string;
  projectId: string;
  nodeId: string;
  sequence: number;
  operation: string;
  status: string;
  requestedBy: string;
  approvalReference: string;
  proposalHash: string | null;
  commandHash: string;
  issuedAt: string | null;
  expiresAt: string | null;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  resultHash: string | null;
  observedAt: string | null;
  storedHashShape: "valid_sha256_shape_not_cryptographically_reverified" | "missing_or_invalid_sha256_shape";
  terminalEvidence:
    | "credential_authenticated_node_acknowledgement_not_node_signed"
    | "accepted_nonterminal"
    | "terminal_acknowledgement_not_observed";
  evidenceBoundary: string;
  candidateMappingIds: string[];
  candidateMappingStatus: "provisional_not_approved";
}

export interface Pi2CommandLifecycleEvent {
  sourceClass: "pi2_command_lifecycle";
  recordId: string;
  sequence: string;
  eventType: PiLifecycleType;
  campaignId: string;
  policyHash: string | null;
  requestHash: string;
  commandId: string | null;
  nodeId: string | null;
  status: string | null;
  reasonCode: string | null;
  resultHash: string | null;
  previousHash: string;
  eventHash: string;
  observedAt: string | null;
  ledgerIntegrity: "verified_event_hash_chain_window" | "invalid_event_hash_chain";
  ledgerVerificationScope: "complete_ledger" | "bounded_tail";
  ledgerVerificationBoundary: string;
  terminalEvent: boolean;
  historicallySignatureVerifiedTerminalResult: boolean;
  signatureVerification: "verified_at_ingress_not_reverified_here" | "not_observed";
  signatureReverifiedByProjection: false;
  candidateMappingIds: string[];
  candidateMappingStatus: "provisional_not_approved";
  verificationStrength:
    | "ed25519_result_signature_verified_at_ingress_not_reverified_by_projection"
    | "bearer_reported_unverified"
    | "ed25519_signature_verified_at_ingress_nonterminal_not_reverified_by_projection"
    | "hub_recorded_lifecycle_event";
}

export interface Pi2SignedPassiveEvidenceEvent {
  sourceClass: "pi2_signed_passive_evidence";
  recordId: string;
  campaignId: string;
  nodeId: string;
  evidenceType: string;
  filename: string | null;
  sha256: string;
  sizeBytes: number;
  receiptHash: string;
  captureId: string | null;
  finding: {
    kind: unknown;
    severity: unknown;
    summary: unknown;
    observedAt: unknown;
    evidenceSha256: unknown;
  } | null;
  issuedAt: string | null;
  acceptedAt: string | null;
  trust: "owner_bound_ed25519_signature_verified_at_ingress_not_reverified_here";
  physicalCaptureOriginVerified: false;
  analysis: "not_performed";
  executionEvidence: false;
  candidateMappingIds: string[];
  candidateMappingStatus: "provisional_not_approved";
}

export type PiComplianceIntelligenceEvent =
  | Pi1GovernedCommandEvent
  | Pi2CommandLifecycleEvent
  | Pi2SignedPassiveEvidenceEvent;

export interface PiComplianceIntelligenceGap {
  sourceClass: string;
  code: string;
  detail: string;
  recordId?: string;
  campaignId?: string;
  mappingId?: string;
}

export interface PiComplianceIntelligenceResponse {
  contract: "gp.compliance-intelligence.pi-lifecycle.v1";
  ok: true;
  capturedAt: string;
  scope: { type: "signed_in_owner"; reference: string; aggregate: false };
  freshnessPolicy: { maxAgeSeconds: number; basedOn: string };
  catalogBinding: {
    framework: "CMMC-L2 / NIST-800-171";
    version: "NIST-SP-800-171-REV2-CMMC-L2";
    controlCount: number;
    sourceUris: string[];
    localRegistry: "CMMC_L2_REV2_CANONICAL_IDENTIFIERS";
    upstreamFreshness: "not_reverified_by_this_projection";
    lastReverifiedAt: null;
  };
  sources: PiComplianceIntelligenceSource[];
  coverage: {
    pi1CommandRecords: { observed: number; totalKnown: number; terminalAcknowledgements: number };
    pi2OwnerBoundCampaigns: { observed: number; totalKnown: number };
    pi2LifecycleEvents: {
      observed: number;
      historicallySignatureVerifiedTerminalResults: number;
      otherTerminalEvents: number;
    };
    pi2SignedPassiveEvidence: { observed: number; totalKnown: number };
    spiderclawGovernedActions: { observed: 0; status: "unsupported_owner_binding" };
    controlMappings: {
      candidateMappings: number;
      approvedMappings: 0;
      status: "provisional_not_approved";
      satisfactionStatus: "not_assessed";
    };
  };
  campaigns: PiComplianceIntelligenceCampaign[];
  events: PiComplianceIntelligenceEvent[];
  controlMappings: PiLifecycleDraftMapping[];
  mappingStatus: {
    status: "provisional_not_approved";
    mappingSetVersion: string;
    humanReviewRequired: true;
    approvedMappingCount: 0;
    satisfactionStatus: "not_assessed";
    certificationStatus: "not_claimed";
    note: string;
  };
  gaps: PiComplianceIntelligenceGap[];
  integrityBoundary: {
    pi1: string;
    pi2: string;
    passiveEvidence: string;
    mappings: string;
    graph: string;
  };
  limits: {
    recordsPerAdapter: number;
    pi2Campaigns: number;
    pi2LifecycleEventsPerCampaign: number;
  };
}
