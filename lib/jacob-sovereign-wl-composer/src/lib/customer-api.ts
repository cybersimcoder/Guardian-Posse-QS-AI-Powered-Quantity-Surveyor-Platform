import { createContext, createElement, useContext, useRef, useCallback, type ReactNode } from 'react';
import type { WorkspaceTelemetry } from './white-label-telemetry';
import { useAuth, useClerk, useUser } from '@clerk/react';
import type { WorkspacePackageManifest, SpiderclawWorkspaceSettings, CustomerDeploymentConfig, CustomerDeploymentView, CustomerNucleusMeasurement } from '@workspace/api-client-react';
import { workspaceTerminology } from './workspace-copy';
import type { CommsAction, CommsView, GetCustomerCommunicationsProjects200 } from '@workspace/api-client-react';
import type { CompressionMode, CompressionJob, CompressionIndex } from '@workspace/api-client-react';
export type { CompressionMode, CompressionJob } from '@workspace/api-client-react';

export type Membership = { slug: string; name?: string; role: string; status: string };
export type CustomerMe = { memberships: Membership[]; canProvision: boolean };
export type Profile = { email: string; role: string; status: string; lastSeen: string | null; passwordGuidance: { provider: string; changePassword: string } };
export type Member = { id: number; email: string; role: string; status: string; last_seen: string | null; created_at: string };
export type ApiKey = { id: number; key_prefix: string; scope: string; created_by: string; created_at: string; last_used_at: string | null; revoked_at: string | null };
export type AuditEvent = { id: number; actor: string; action: string; target: string | null; details: Record<string, unknown>; createdAt: string };
export type Workspace = { slug: string; name: string; tagline: string; primaryColor: string; secondaryColor: string; backgroundColor: string; status: 'active' | 'onboarding'; role: string; licensedModules: string[] };
export type WorkspaceBranding = { name: string; tagline: string; primaryColor: string; secondaryColor: string; backgroundColor: string };
export type GovernanceRecord = { id: string | number; action: string; target?: string | null; details?: unknown; createdAt: string };
export type WorkspaceDetail = { workspace: Workspace; governance: GovernanceRecord[]; limitations: string[]; currentConfigurationDigest?: string; launchApprovalMatchesCurrentConfiguration?: boolean; deployment?: CustomerDeploymentView; appStore?: AppStoreBrandDetails | null };
export type AppStoreBrandDetails = { appId: string; hostedUrl: string; assistantName: string };
export type AppStoreBrand = { id: string; productName: string; companyName: string; assistantName: string; appId: string; hostedUrl: string; accentColor: string };
export type AppStoreDetailsSaved = { appStore: AppStoreBrandDetails; workspace: Workspace; receipt: { id: string | number; action: string; createdAt: string }; currentConfigurationDigest: string };
export type AppStoreBrandExport = { brand: AppStoreBrand; fileName: string; brandSha256: string; approvalDigest: string; receipt: { id: string | number; action: string; createdAt: string }; limitations: string[] };
export type LaunchResult = { workspace: Workspace; launchUrl: string; receipt: { id: string | number; action: string; createdAt: string; details?: unknown } };

export type InstallationReceiptFeed = {
  format: 'gp.white-label-installation-receipt-feed/v1';
  workspace: { slug: string; name: string };
  generatedAt: string;
  freshnessSeconds: number;
  feedStatus: 'available' | 'mapping-required';
  mappingRequirement: string | null;
  targets: Array<{
    mappingId: string;
    nodeId: string;
    role: string;
    platform: string;
    architecture: string;
    productId: string;
    catalogue: { id: string; packageId: string; version: string; digest: string };
    catalogueTargetSupport: 'supported' | 'unsupported';
    catalogueBindingStatus: 'current' | 'drifted';
    release: {
      releaseId: string;
      componentId: string;
      version: string;
      artifactDigest: string;
      manifestDigest: string;
      qualification: { status: string; reasons: string[] };
    };
    issuer: { keyId: string; fingerprint: string; enrollmentStatus: string };
    mappingStatus: 'active' | 'unsupported';
    mappingStatusReasons: string[];
    mappingAuthority: string;
    nativeReadiness: { status: 'NOT_RELEASE_READY'; reason: string };
  }>;
  receipts: Array<{
    receiptId: string;
    target: { mappingId: string; nodeId: string; role: string; platform: string; architecture: string; productId: string } | null;
    sequence: number;
    issuedAt: string;
    installedAt: string;
    receivedAt: string;
    receiptHash: string;
    signature: { status: string; keyId: string; currentKeyStatus: string };
    freshness: { status: 'fresh' | 'stale'; ageSeconds: number };
    status: 'unqualified' | 'stale' | 'unsupported';
    sourceReferences: string[];
    installedArtifactDigests: string[];
    claimedResult: string;
    releaseQualification: { status: string; reasons: string[] };
    nativeReadiness: { status: 'NOT_RELEASE_READY'; reason: string };
  }>;
  limitations: string[];
};
export type InstallationTargetOptions = {
  workspace: { slug: string; name: string };
  targets: Array<{ nodeId: string; keyId: string; role: string; productId: string }>;
  releases: Array<{
    releaseId: string;
    componentId: string | null;
    componentVersion: string | null;
    bindingStatus: 'current' | 'unsupported';
    qualificationStatus: string;
    qualificationReasons: string[];
    mappingEligible: boolean;
  }>;
  choices: Array<{
    cataloguePackageId: string;
    releaseId: string;
    componentId: string;
    componentVersion: string;
    platform: string;
    architecture: string;
    catalogueTargetSupport: 'supported' | 'unsupported';
    qualificationStatus: string;
    qualificationReasons: string[];
  }>;
  choicesTruncated: boolean;
  releasesTruncated: boolean;
  source: string;
};

export type PiComplianceIntelligenceFreshness = {
  status: 'fresh' | 'stale' | 'unknown';
  ageSeconds: number | null;
  latestAt: string | null;
};
export type PiComplianceIntelligenceSource = {
  sourceClass: string;
  status: string;
  observedRecords: number;
  totalRecords?: number;
  truncated?: boolean;
  campaignsRead?: number;
  ledgerIntegrity?: string;
  freshness: PiComplianceIntelligenceFreshness;
};
export type PiLifecycleDraftControlReference = {
  framework: 'CMMC-L2' | 'NIST-800-171';
  controlId: string;
  nistControlId: string;
  registryVersion: 'NIST-SP-800-171-REV2-CMMC-L2';
  registryBinding: 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS';
};
export type PiLifecycleDraftMapping = {
  mappingId: string;
  version: '1.0.0';
  sourceClass: string;
  status: 'provisional_not_approved';
  coverageStatus: 'observed_candidate_records' | 'source_gap_no_observed_records';
  observedRecords: number;
  basis: string;
  controls: PiLifecycleDraftControlReference[];
  humanReview: {
    required: true;
    status: 'not_reviewed';
    reviewerId: null;
    reviewedAt: null;
    decision: null;
  };
  satisfactionStatus: 'not_assessed';
  certificationStatus: 'not_claimed';
};
export type PiComplianceIntelligenceCampaign = {
  sourceClass: 'pi2_campaign_authorization';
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
  candidateMappingStatus: 'provisional_not_approved';
  lifecycleVerification?: {
    valid: boolean;
    verificationScope: 'complete_ledger' | 'bounded_tail';
    verifiedThrough: string | null;
    hasMore: boolean;
    returnedCount: number;
  };
};
export type PiComplianceIntelligenceEvent =
  | {
      sourceClass: 'pi1_governed_command';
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
      storedHashShape: 'valid_sha256_shape_not_cryptographically_reverified' | 'missing_or_invalid_sha256_shape';
      terminalEvidence:
        | 'credential_authenticated_node_acknowledgement_not_node_signed'
        | 'accepted_nonterminal'
        | 'terminal_acknowledgement_not_observed';
      evidenceBoundary: string;
      candidateMappingIds: string[];
      candidateMappingStatus: 'provisional_not_approved';
    }
  | {
      sourceClass: 'pi2_command_lifecycle';
      recordId: string;
      sequence: string;
      eventType: 'admitted' | 'denied' | 'queued' | 'result' | 'failure' | 'stop';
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
      ledgerIntegrity: 'verified_event_hash_chain_window' | 'invalid_event_hash_chain';
      ledgerVerificationScope: 'complete_ledger' | 'bounded_tail';
      ledgerVerificationBoundary: string;
      terminalEvent: boolean;
      historicallySignatureVerifiedTerminalResult: boolean;
      signatureVerification: 'verified_at_ingress_not_reverified_here' | 'not_observed';
      signatureReverifiedByProjection: false;
      candidateMappingIds: string[];
      candidateMappingStatus: 'provisional_not_approved';
      verificationStrength:
        | 'ed25519_result_signature_verified_at_ingress_not_reverified_by_projection'
        | 'bearer_reported_unverified'
        | 'ed25519_signature_verified_at_ingress_nonterminal_not_reverified_by_projection'
        | 'hub_recorded_lifecycle_event';
    }
  | {
      sourceClass: 'pi2_signed_passive_evidence';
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
      trust: 'owner_bound_ed25519_signature_verified_at_ingress_not_reverified_here';
      physicalCaptureOriginVerified: false;
      analysis: 'not_performed';
      executionEvidence: false;
      candidateMappingIds: string[];
      candidateMappingStatus: 'provisional_not_approved';
    };
export type PiComplianceIntelligenceGap = {
  sourceClass: string;
  code: string;
  detail: string;
  recordId?: string;
  campaignId?: string;
  mappingId?: string;
};
export type PiComplianceIntelligenceResponse = {
  contract: 'gp.compliance-intelligence.pi-lifecycle.v1';
  ok: true;
  capturedAt: string;
  scope: { type: 'signed_in_owner'; reference: string; aggregate: false };
  freshnessPolicy: { maxAgeSeconds: number; basedOn: string };
  catalogBinding: {
    framework: 'CMMC-L2 / NIST-800-171';
    version: 'NIST-SP-800-171-REV2-CMMC-L2';
    controlCount: number;
    sourceUris: string[];
    localRegistry: 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS';
    upstreamFreshness: 'not_reverified_by_this_projection';
    lastReverifiedAt: null;
  };
  sources: PiComplianceIntelligenceSource[];
  coverage: {
    pi1CommandRecords: { observed: number; totalKnown: number; terminalAcknowledgements: number };
    pi2OwnerBoundCampaigns: { observed: number; totalKnown: number };
    pi2LifecycleEvents: { observed: number; historicallySignatureVerifiedTerminalResults: number; otherTerminalEvents: number };
    pi2SignedPassiveEvidence: { observed: number; totalKnown: number };
    spiderclawGovernedActions: { observed: 0; status: 'unsupported_owner_binding' };
    controlMappings: {
      candidateMappings: number;
      approvedMappings: 0;
      status: 'provisional_not_approved';
      satisfactionStatus: 'not_assessed';
    };
  };
  campaigns: PiComplianceIntelligenceCampaign[];
  events: PiComplianceIntelligenceEvent[];
  controlMappings: PiLifecycleDraftMapping[];
  mappingStatus: {
    status: 'provisional_not_approved';
    mappingSetVersion: string;
    humanReviewRequired: true;
    approvedMappingCount: 0;
    satisfactionStatus: 'not_assessed';
    certificationStatus: 'not_claimed';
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
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string');
}

function isPiComplianceEvent(value: unknown): value is PiComplianceIntelligenceEvent {
  if (!isRecord(value) || typeof value.recordId !== 'string' || !Array.isArray(value.candidateMappingIds) ||
      !value.candidateMappingIds.every((id) => typeof id === 'string') ||
      value.candidateMappingStatus !== 'provisional_not_approved') return false;
  if (value.sourceClass === 'pi1_governed_command') {
    return typeof value.projectId === 'string' && typeof value.nodeId === 'string' && isCount(value.sequence) &&
      typeof value.operation === 'string' && typeof value.status === 'string' &&
      typeof value.requestedBy === 'string' && typeof value.approvalReference === 'string' &&
      (value.proposalHash === null || typeof value.proposalHash === 'string') &&
      typeof value.commandHash === 'string' &&
      (value.issuedAt === null || typeof value.issuedAt === 'string') &&
      (value.expiresAt === null || typeof value.expiresAt === 'string') &&
      (value.deliveredAt === null || typeof value.deliveredAt === 'string') &&
      (value.acknowledgedAt === null || typeof value.acknowledgedAt === 'string') &&
      (value.resultHash === null || typeof value.resultHash === 'string') &&
      ['valid_sha256_shape_not_cryptographically_reverified', 'missing_or_invalid_sha256_shape'].includes(String(value.storedHashShape)) &&
      (value.observedAt === null || typeof value.observedAt === 'string') &&
      ['credential_authenticated_node_acknowledgement_not_node_signed', 'accepted_nonterminal', 'terminal_acknowledgement_not_observed'].includes(String(value.terminalEvidence)) &&
      typeof value.evidenceBoundary === 'string';
  }
  if (value.sourceClass === 'pi2_command_lifecycle') {
    return typeof value.sequence === 'string' && typeof value.campaignId === 'string' &&
      (value.policyHash === null || typeof value.policyHash === 'string') &&
      typeof value.requestHash === 'string' &&
      (value.commandId === null || typeof value.commandId === 'string') &&
      (value.nodeId === null || typeof value.nodeId === 'string') &&
      ['admitted', 'denied', 'queued', 'result', 'failure', 'stop'].includes(String(value.eventType)) &&
      (value.status === null || typeof value.status === 'string') &&
      (value.reasonCode === null || typeof value.reasonCode === 'string') &&
      (value.resultHash === null || typeof value.resultHash === 'string') &&
      typeof value.previousHash === 'string' && typeof value.eventHash === 'string' &&
      (value.observedAt === null || typeof value.observedAt === 'string') &&
      ['verified_event_hash_chain_window', 'invalid_event_hash_chain'].includes(String(value.ledgerIntegrity)) &&
      ['complete_ledger', 'bounded_tail'].includes(String(value.ledgerVerificationScope)) &&
      typeof value.ledgerVerificationBoundary === 'string' &&
      typeof value.terminalEvent === 'boolean' && typeof value.historicallySignatureVerifiedTerminalResult === 'boolean' &&
      ['verified_at_ingress_not_reverified_here', 'not_observed'].includes(String(value.signatureVerification)) &&
      value.signatureReverifiedByProjection === false &&
      ['ed25519_result_signature_verified_at_ingress_not_reverified_by_projection', 'bearer_reported_unverified', 'ed25519_signature_verified_at_ingress_nonterminal_not_reverified_by_projection', 'hub_recorded_lifecycle_event'].includes(String(value.verificationStrength));
  }
  if (value.sourceClass === 'pi2_signed_passive_evidence') {
    return typeof value.campaignId === 'string' && typeof value.nodeId === 'string' &&
      typeof value.evidenceType === 'string' &&
      (value.filename === null || typeof value.filename === 'string') &&
      typeof value.sha256 === 'string' && isCount(value.sizeBytes) &&
      typeof value.receiptHash === 'string' &&
      (value.captureId === null || typeof value.captureId === 'string') &&
      (value.finding === null || isRecord(value.finding)) &&
      (value.issuedAt === null || typeof value.issuedAt === 'string') &&
      (value.acceptedAt === null || typeof value.acceptedAt === 'string') &&
      value.trust === 'owner_bound_ed25519_signature_verified_at_ingress_not_reverified_here' &&
      value.physicalCaptureOriginVerified === false && value.analysis === 'not_performed' &&
      value.executionEvidence === false;
  }
  return false;
}

export class CustomerApiError extends Error {
  constructor(public status: number, message: string, public reasons: string[] = []) { super(message.replaceAll('_', ' ')); }
}

function adaptPiComplianceIntelligence(value: unknown): PiComplianceIntelligenceResponse {
  const invalid = () => new CustomerApiError(502, 'The compliance-intelligence service returned an unsupported response shape.');
  if (!isRecord(value) || value.contract !== 'gp.compliance-intelligence.pi-lifecycle.v1' ||
      value.ok !== true || typeof value.capturedAt !== 'string' ||
      !isRecord(value.scope) || value.scope.type !== 'signed_in_owner' ||
      value.scope.aggregate !== false || typeof value.scope.reference !== 'string' ||
      !isRecord(value.freshnessPolicy) || !isCount(value.freshnessPolicy.maxAgeSeconds) ||
      typeof value.freshnessPolicy.basedOn !== 'string' ||
      !isRecord(value.catalogBinding) ||
      value.catalogBinding.framework !== 'CMMC-L2 / NIST-800-171' ||
      value.catalogBinding.version !== 'NIST-SP-800-171-REV2-CMMC-L2' ||
      !isCount(value.catalogBinding.controlCount) ||
      !isStringArray(value.catalogBinding.sourceUris) ||
      !value.catalogBinding.sourceUris.every((uri) => uri.startsWith('https://')) ||
      value.catalogBinding.localRegistry !== 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS' ||
      value.catalogBinding.upstreamFreshness !== 'not_reverified_by_this_projection' ||
      value.catalogBinding.lastReverifiedAt !== null ||
      !Array.isArray(value.sources) ||
      !value.sources.every((source) => isRecord(source) &&
        typeof source.sourceClass === 'string' && typeof source.status === 'string' &&
        isCount(source.observedRecords) &&
        (source.totalRecords === undefined || isCount(source.totalRecords)) &&
        (source.truncated === undefined || typeof source.truncated === 'boolean') &&
        (source.campaignsRead === undefined || isCount(source.campaignsRead)) &&
        (source.ledgerIntegrity === undefined || typeof source.ledgerIntegrity === 'string') &&
        isRecord(source.freshness) &&
        ['fresh', 'stale', 'unknown'].includes(String(source.freshness.status)) &&
        (source.freshness.ageSeconds === null || isCount(source.freshness.ageSeconds)) &&
        (source.freshness.latestAt === null || typeof source.freshness.latestAt === 'string')) ||
      !isRecord(value.coverage) ||
      !isRecord(value.coverage.pi1CommandRecords) ||
      !isCount(value.coverage.pi1CommandRecords.observed) ||
      !isCount(value.coverage.pi1CommandRecords.totalKnown) ||
      !isCount(value.coverage.pi1CommandRecords.terminalAcknowledgements) ||
      !isRecord(value.coverage.pi2OwnerBoundCampaigns) ||
      !isCount(value.coverage.pi2OwnerBoundCampaigns.observed) ||
      !isCount(value.coverage.pi2OwnerBoundCampaigns.totalKnown) ||
      !isRecord(value.coverage.pi2LifecycleEvents) ||
      !isCount(value.coverage.pi2LifecycleEvents.observed) ||
      !isCount(value.coverage.pi2LifecycleEvents.historicallySignatureVerifiedTerminalResults) ||
      !isCount(value.coverage.pi2LifecycleEvents.otherTerminalEvents) ||
      !isRecord(value.coverage.pi2SignedPassiveEvidence) ||
      !isCount(value.coverage.pi2SignedPassiveEvidence.observed) ||
      !isCount(value.coverage.pi2SignedPassiveEvidence.totalKnown) ||
      !isRecord(value.coverage.spiderclawGovernedActions) ||
      value.coverage.spiderclawGovernedActions.observed !== 0 ||
      value.coverage.spiderclawGovernedActions.status !== 'unsupported_owner_binding' ||
      !isRecord(value.coverage.controlMappings) ||
      !isCount(value.coverage.controlMappings.candidateMappings) ||
      value.coverage.controlMappings.approvedMappings !== 0 ||
      value.coverage.controlMappings.status !== 'provisional_not_approved' ||
      value.coverage.controlMappings.satisfactionStatus !== 'not_assessed' ||
      !Array.isArray(value.campaigns) ||
      !value.campaigns.every((campaign) => isRecord(campaign) &&
        campaign.sourceClass === 'pi2_campaign_authorization' &&
        typeof campaign.campaignId === 'string' && typeof campaign.campaignName === 'string' &&
        isStringArray(campaign.candidateMappingIds) &&
        campaign.candidateMappingStatus === 'provisional_not_approved') ||
      !Array.isArray(value.events) ||
      !value.events.every(isPiComplianceEvent) ||
      !Array.isArray(value.controlMappings) ||
      !value.controlMappings.every((mapping) => isRecord(mapping) &&
        typeof mapping.mappingId === 'string' && typeof mapping.sourceClass === 'string' &&
        mapping.status === 'provisional_not_approved' &&
        ['observed_candidate_records', 'source_gap_no_observed_records'].includes(String(mapping.coverageStatus)) &&
        isCount(mapping.observedRecords) && typeof mapping.basis === 'string' &&
        Array.isArray(mapping.controls) && mapping.controls.every((control) => isRecord(control) &&
          ['CMMC-L2', 'NIST-800-171'].includes(String(control.framework)) &&
          typeof control.controlId === 'string' && typeof control.nistControlId === 'string' &&
          control.registryVersion === 'NIST-SP-800-171-REV2-CMMC-L2' &&
          control.registryBinding === 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS') &&
        isRecord(mapping.humanReview) &&
        mapping.humanReview.required === true && mapping.humanReview.status === 'not_reviewed' &&
        mapping.humanReview.reviewerId === null && mapping.humanReview.reviewedAt === null &&
        mapping.humanReview.decision === null &&
        mapping.satisfactionStatus === 'not_assessed' && mapping.certificationStatus === 'not_claimed') ||
      !isRecord(value.mappingStatus) ||
      value.mappingStatus.status !== 'provisional_not_approved' ||
      typeof value.mappingStatus.mappingSetVersion !== 'string' ||
      value.mappingStatus.humanReviewRequired !== true ||
      value.mappingStatus.approvedMappingCount !== 0 ||
      value.mappingStatus.satisfactionStatus !== 'not_assessed' ||
      value.mappingStatus.certificationStatus !== 'not_claimed' ||
      typeof value.mappingStatus.note !== 'string' ||
      !Array.isArray(value.gaps) ||
      !value.gaps.every((gap) => isRecord(gap) &&
        typeof gap.sourceClass === 'string' && typeof gap.code === 'string' && typeof gap.detail === 'string') ||
      !isRecord(value.integrityBoundary) ||
      !['pi1', 'pi2', 'passiveEvidence', 'mappings', 'graph'].every((key) =>
        typeof (value.integrityBoundary as Record<string, unknown>)[key] === 'string') ||
      !isRecord(value.limits) ||
      !isCount(value.limits.recordsPerAdapter) || !isCount(value.limits.pi2Campaigns) ||
      !isCount(value.limits.pi2LifecycleEventsPerCampaign)) {
    throw invalid();
  }
  return value as unknown as PiComplianceIntelligenceResponse;
}

export type CustomerSession = {
  isLoaded: boolean;
  isSignedIn: boolean;
  needsVerification: boolean;
  userId: string | null;
  getToken: () => Promise<string | null>;
  currentUserId: () => string | null;
  openSignIn: () => void;
  openUserProfile: () => void;
  signOut: () => Promise<void>;
  /** True when no hosted identity is configured; sign-in cannot be offered. */
  identityUnavailable?: boolean;
};
const noSession: CustomerSession = {
  isLoaded: true, isSignedIn: false, needsVerification: false, userId: null,
  getToken: async () => null, currentUserId: () => null,
  openSignIn: () => {}, openUserProfile: () => {}, signOut: async () => {},
  identityUnavailable: true,
};
const Context = createContext<CustomerSession>(noSession);
export function useCustomerSession() { return useContext(Context); }
export function CustomerSessionProvider({ session, children }: { session: CustomerSession; children: ReactNode }) {
  return createElement(Context.Provider, { value: session }, children);
}

// Mounted only beneath a configured ClerkProvider. Without a publishable key,
// the default context refuses all customer requests; Pi Fleet is independent.
export function CustomerClerkBridge({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const clerk = useClerk();
  const { user, isLoaded: userLoaded } = useUser();
  const verifiedEmail = user?.primaryEmailAddress?.verification?.status === 'verified';
  const live = useRef({ userId: auth.userId ?? null, getToken: auth.getToken });
  live.current = { userId: auth.userId ?? null, getToken: auth.getToken };
  const getToken = useCallback(() => live.current.getToken(), []);
  const currentUserId = useCallback(() => live.current.userId, []);
  const openSignIn = useCallback(() => { clerk.openSignIn(); }, [clerk]);
  const openUserProfile = useCallback(() => { clerk.openUserProfile(); }, [clerk]);
  const signOut = useCallback(async () => { await clerk.signOut(); }, [clerk]);
  return createElement(Context.Provider, { value: {
    isLoaded: auth.isLoaded && userLoaded, isSignedIn: !!auth.isSignedIn && verifiedEmail,
    needsVerification: !!auth.isSignedIn && !verifiedEmail, userId: auth.userId ?? null,
    getToken, currentUserId, openSignIn, openUserProfile, signOut,
  } }, children);
}

// The managed API artifact and installed Hub both serve /api. The artifact
// directory name is not a URL prefix; /api-server/api is not a routed service.
const root = () => '/api';
const endpoint = (slug: string, suffix = '') => `/white-label-customers/${encodeURIComponent(slug)}${suffix}`;

function compressionApi(base: (slug: string) => string, request: (path: string, init?: RequestInit, blob?: boolean) => Promise<any>) {
  const job = (slug: string, id: string) => `${base(slug)}/${encodeURIComponent(id)}`;
  return {
    getCompression: (slug: string): Promise<CompressionIndex> => request(base(slug)),
    submitCompression: (slug: string, file: File, mode: CompressionMode, crf: number | undefined, requestId: string): Promise<CompressionJob> => {
      const body = new FormData();
      body.set('file', file); body.set('mode', mode); body.set('requestId', requestId); body.set('custodyConfirmed', 'true');
      if (crf !== undefined) body.set('crf', String(crf));
      return request(base(slug), { method: 'POST', body });
    },
    cancelCompression: (slug: string, id: string): Promise<CompressionJob> => request(`${job(slug, id)}/cancel`, { method: 'POST' }),
    deleteCompression: (slug: string, id: string): Promise<CompressionJob> => request(job(slug, id), { method: 'DELETE' }),
    downloadCompression: (slug: string, id: string, kind: 'output' | 'restored' | 'receipt' | 'decoder'): Promise<Blob> =>
      request(`${job(slug, id)}/download/${kind}`, {}, true),
  };
}
export type CompressionApi = ReturnType<typeof compressionApi>;
export function createLocalCompressionApi(getToken: () => Promise<string>): CompressionApi {
  return compressionApi(() => '/nucleus/local-compression', async (path, init, blob) => {
    const token = await getToken();
    const response = await fetch(`${root()}${path}`, { ...init, headers: { Authorization: `Bearer ${token}` }, credentials: 'omit', cache: 'no-store' });
    const value = response.ok && blob ? await response.blob() : await response.json();
    if (localStorage.getItem('platform_token') !== token) throw new CustomerApiError(401, 'Local operator changed. Open the console again.');
    if (!response.ok) throw new CustomerApiError(response.status, value.error ?? `HTTP ${response.status}`);
    return value;
  });
}

export function createCustomerApi(session: Pick<CustomerSession, 'userId' | 'getToken' | 'currentUserId'>) {
  async function request(path: string, init: RequestInit = {}, blob = false): Promise<any> {
    const owner = session.userId;
    if (!owner || owner !== session.currentUserId()) throw new CustomerApiError(401, 'Sign in with a verified Clerk account.');
    const token = await session.getToken();
    if (!token || owner !== session.currentUserId()) throw new CustomerApiError(401, 'Clerk session changed. Sign in again.');
    const headers = new Headers(init.headers);
    headers.set('Authorization', `Bearer ${token}`);
    if (!blob) headers.set('Accept', 'application/json');
    if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    const response = await fetch(`${root()}${path}`, { ...init, headers, credentials: 'include', cache: 'no-store' });
    if (owner !== session.currentUserId()) throw new CustomerApiError(401, 'Clerk account changed. Refresh this workspace.');
    if (!response.ok) {
      const body = await response.json().catch(() => ({}));
      if (response.status >= 500) {
        throw new CustomerApiError(response.status,
          'The workspace service is temporarily unavailable. Your account has not been rejected. Wait a few seconds, then retry; do not reset your password.');
      }
      const reasons = Array.isArray(body?.reasons) ? body.reasons.filter((r: unknown): r is string => typeof r === 'string') : [];
      throw new CustomerApiError(response.status, typeof body?.error === 'string' && body.error ? workspaceTerminology(body.error) : `HTTP ${response.status}`, reasons);
    }
    const value = blob ? await response.blob() : await response.json();
    if (owner !== session.currentUserId()) throw new CustomerApiError(401, 'Clerk account changed. Refresh this workspace.');
    return value;
  }
  return {
    ...compressionApi(slug => endpoint(slug, '/compression'), request),
    saveDeploymentProfile: (slug: string, data: CustomerDeploymentConfig): Promise<CustomerDeploymentView> =>
      request(endpoint(slug, '/deployment-profile'), { method: 'PATCH', body: JSON.stringify(data) }),
    verifyNucleusPayload: (slug: string, text: string): Promise<CustomerNucleusMeasurement> =>
      request(endpoint(slug, '/deployment-profile/nucleus'), { method: 'POST', body: JSON.stringify({ text }) }),
    communicationsProjects: (slug: string): Promise<GetCustomerCommunicationsProjects200> =>
      request(endpoint(slug, '/communications')),
    bindCommunicationsProject: (slug: string, projectId: number): Promise<{ bound: boolean }> =>
      request(endpoint(slug, '/communications'), { method: 'POST', body: JSON.stringify({ projectId, nonCuiConfirmed: true }) }),
    communications: (slug: string, projectId: number): Promise<CommsView> =>
      request(endpoint(slug, `/communications/${projectId}`)),
    communicationsAction: (slug: string, projectId: number, data: CommsAction): Promise<CommsView> =>
      request(endpoint(slug, `/communications/${projectId}`), { method: 'POST', body: JSON.stringify(data) }),
    me: (): Promise<CustomerMe> => request('/white-label-customers/me'),
    signedFleet: (signal?: AbortSignal): Promise<unknown> =>
      request('/telemetry/signed-fleet/mine', { signal }),
    provision: (data: { slug: string; name: string; superUserEmail: string }): Promise<{ customer: { slug: string; name: string; status: string }; initialSuperuser: { email: string; role: string; status: string } }> =>
      request('/white-label-customers', { method: 'POST', body: JSON.stringify(data) }),
    profile: (slug: string): Promise<Profile> => request(endpoint(slug, '/me')),
    packageManifest: (slug: string): Promise<WorkspacePackageManifest> => request(endpoint(slug, '/package-manifest')),
    configureSpiderclaw: (slug: string, settings: SpiderclawWorkspaceSettings): Promise<WorkspacePackageManifest> =>
      request(endpoint(slug, '/spiderclaw-settings'), { method: 'POST', body: JSON.stringify(settings) }),
    users: (slug: string): Promise<{ users: Member[] }> => request(endpoint(slug, '/users')),
    invite: (slug: string, email: string, role: string): Promise<{ user: Member; passwordGuidance: string }> =>
      request(endpoint(slug, '/users'), { method: 'POST', body: JSON.stringify({ email, role }) }),
    setUserStatus: (slug: string, id: number, status: 'active' | 'disabled'): Promise<{ user: Member }> =>
      request(endpoint(slug, `/users/${id}`), { method: 'PATCH', body: JSON.stringify({ status }) }),
    keys: (slug: string): Promise<{ keys: ApiKey[] }> => request(endpoint(slug, '/api-keys')),
    createKey: (slug: string): Promise<{ apiKey: string; displayedOnce: boolean; key: ApiKey; scope: string[] }> =>
      request(endpoint(slug, '/api-keys'), { method: 'POST' }),
    revokeKey: (slug: string, id: number): Promise<{ revoked: boolean }> =>
      request(endpoint(slug, `/api-keys/${id}`), { method: 'DELETE' }),
    audit: (slug: string, beforeId?: number): Promise<{ events: AuditEvent[]; nextBeforeId: number | null }> =>
      request(endpoint(slug, `/audit${beforeId ? `?beforeId=${beforeId}` : ''}`)),
    addGovernanceNote: (slug: string, note: string): Promise<{ receipt: GovernanceRecord }> =>
      request(endpoint(slug, '/governance-notes'), { method: 'POST', body: JSON.stringify({ note }) }),
    installationReceipts: (slug: string): Promise<InstallationReceiptFeed> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-receipts`),
    installationTargetOptions: (slug: string): Promise<InstallationTargetOptions> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-target-options`),
    piComplianceIntelligence: (limit = 100): Promise<PiComplianceIntelligenceResponse> => {
      if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        throw new CustomerApiError(400, 'limit must be an integer between 1 and 100.');
      }
      return request(`/compliance-intelligence/pi-lifecycle/mine?limit=${limit}`)
        .then(adaptPiComplianceIntelligence);
    },
    mapInstallationTarget: (slug: string, target: {
      nodeId: string;
      keyId: string;
      platform: string;
      architecture: string;
      cataloguePackageId: string;
      componentId: string;
      componentVersion: string;
      releaseId: string;
    }): Promise<{ target: Record<string, unknown> }> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-targets`, {
        method: 'POST',
        body: JSON.stringify(target),
      }),
    submitInstallationReceipt: (slug: string, receipt: unknown): Promise<{
      accepted: boolean;
      idempotent: boolean;
      receiptId: string;
      receiptHash: string;
      signatureStatus: string;
      freshness: string;
    }> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/installation-receipts`, {
        method: 'POST',
        body: JSON.stringify(receipt),
      }),
    createWorkspace: (data: { slug: string } & WorkspaceBranding): Promise<{ workspace: Workspace }> =>
      request('/white-label-customers/self-service', { method: 'POST', body: JSON.stringify(data) }),
    workspace: (slug: string): Promise<WorkspaceDetail> => request(endpoint(slug, '/workspace')),
    updateWorkspace: (slug: string, data: Partial<WorkspaceBranding>): Promise<{ workspace: Workspace }> =>
      request(endpoint(slug, '/workspace'), { method: 'PATCH', body: JSON.stringify(data) }),
    launchWorkspace: (slug: string, data: { confirmLaunch: true; configurationDigest?: string }): Promise<LaunchResult> =>
      request(endpoint(slug, '/launch'), { method: 'POST', body: JSON.stringify(data) }),
    saveAppStoreDetails: (slug: string, data: AppStoreBrandDetails): Promise<AppStoreDetailsSaved> =>
      request(endpoint(slug, '/app-store-details'), { method: 'PUT', body: JSON.stringify(data) }),
    // Export takes no values: the server uses only the saved, approved App Store details.
    exportAppStoreBrand: (slug: string): Promise<AppStoreBrandExport> =>
      request(endpoint(slug, '/app-store-brand'), { method: 'POST', body: '{}' }),
    telemetry: (slug: string): Promise<WorkspaceTelemetry> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/telemetry`),
    telemetryProof: (slug: string, eventId: string): Promise<unknown> =>
      request(`/white-label-workspaces/${encodeURIComponent(slug)}/telemetry/events/${encodeURIComponent(eventId)}/proof`),
    logo: (slug: string): Promise<Blob> => request(endpoint(slug, '/logo'), {}, true),
    uploadLogo: (slug: string, file: File): Promise<{ uploaded: boolean }> => {
      const form = new FormData();
      form.append('logo', file);
      return request(endpoint(slug, '/logo'), { method: 'PUT', body: form });
    },
  };
}

export function validateLogo(file: File): string | null {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) return 'Choose a PNG, JPEG, or WebP image.';
  if (file.size > 2 * 1024 * 1024) return 'Logo must be 2 MiB or smaller.';
  return null;
}
