import assert from 'node:assert/strict';
import { test } from 'node:test';
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JSDOM } from '../../../../api-server/node_modules/jsdom/lib/api.js';
import PiComplianceIntelligence from './pi-compliance-intelligence';
import {
  CustomerSessionProvider,
  type CustomerSession,
  type PiComplianceIntelligenceResponse,
} from '../../lib/customer-api';

const projection: PiComplianceIntelligenceResponse = {
  contract: 'gp.compliance-intelligence.pi-lifecycle.v1',
  ok: true,
  capturedAt: '2026-04-10T12:10:00.000Z',
  scope: { type: 'signed_in_owner', reference: 'owner:opaque-123', aggregate: false },
  freshnessPolicy: {
    maxAgeSeconds: 86400,
    basedOn: 'latest persisted source record timestamp; not a device heartbeat or inferred execution time',
  },
  catalogBinding: {
    framework: 'CMMC-L2 / NIST-800-171',
    version: 'NIST-SP-800-171-REV2-CMMC-L2',
    controlCount: 110,
    sourceUris: ['https://example.test/canonical-controls.csv'],
    localRegistry: 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS',
    upstreamFreshness: 'not_reverified_by_this_projection',
    lastReverifiedAt: null,
  },
  sources: [
    { sourceClass: 'pi1_governed_commands', status: 'available', observedRecords: 1, totalRecords: 4, truncated: true, freshness: { status: 'stale', ageSeconds: 90000, latestAt: '2026-04-09T11:00:00.000Z' } },
    { sourceClass: 'pi2_campaign_authorizations', status: 'available', observedRecords: 1, totalRecords: 1, truncated: false, freshness: { status: 'fresh', ageSeconds: 100, latestAt: '2026-04-10T12:08:00.000Z' } },
    { sourceClass: 'pi2_command_lifecycle', status: 'available', observedRecords: 1, campaignsRead: 1, ledgerIntegrity: 'verified_or_no_events', freshness: { status: 'fresh', ageSeconds: 90, latestAt: '2026-04-10T12:08:30.000Z' } },
    { sourceClass: 'pi2_signed_passive_evidence', status: 'available', observedRecords: 1, totalRecords: 1, truncated: false, freshness: { status: 'fresh', ageSeconds: 80, latestAt: '2026-04-10T12:08:40.000Z' } },
    { sourceClass: 'spiderclaw_governed_actions', status: 'unsupported_owner_binding', observedRecords: 0, freshness: { status: 'unknown', ageSeconds: null, latestAt: null } },
  ],
  coverage: {
    pi1CommandRecords: { observed: 1, totalKnown: 4, terminalAcknowledgements: 1 },
    pi2OwnerBoundCampaigns: { observed: 1, totalKnown: 1 },
    pi2LifecycleEvents: { observed: 1, historicallySignatureVerifiedTerminalResults: 1, otherTerminalEvents: 0 },
    pi2SignedPassiveEvidence: { observed: 1, totalKnown: 1 },
    spiderclawGovernedActions: { observed: 0, status: 'unsupported_owner_binding' },
    controlMappings: { candidateMappings: 1, approvedMappings: 0, status: 'provisional_not_approved', satisfactionStatus: 'not_assessed' },
  },
  campaigns: [{
    sourceClass: 'pi2_campaign_authorization',
    campaignId: 'campaign-a',
    campaignName: 'Owner campaign',
    mode: 'active',
    status: 'approved',
    authorizationConfirmed: true,
    authorizationActor: 'verified-owner',
    operatorApproved: true,
    authorizationHash: 'policy-hash',
    allowedHostnames: ['customer.example.test'],
    exclusions: [],
    stopConditions: ['stop on impact'],
    approvedTechniques: ['passive-review'],
    windowStart: '2026-04-10T11:00:00.000Z',
    windowEnd: '2026-04-10T13:00:00.000Z',
    stoppedReason: null,
    createdAt: '2026-04-10T10:00:00.000Z',
    updatedAt: '2026-04-10T12:08:00.000Z',
    candidateMappingIds: ['draft-pi2-lifecycle'],
    candidateMappingStatus: 'provisional_not_approved',
  }],
  events: [
    {
      sourceClass: 'pi1_governed_command',
      recordId: 'command-a',
      projectId: '44',
      nodeId: 'pi1-node-a',
      sequence: 4,
      operation: 'diagnostic.run',
      status: 'succeeded',
      requestedBy: 'verified-owner',
      approvalReference: 'GP-PI-APR-1',
      proposalHash: null,
      commandHash: 'a'.repeat(64),
      issuedAt: '2026-04-10T11:00:00.000Z',
      expiresAt: '2026-04-10T12:00:00.000Z',
      deliveredAt: '2026-04-10T11:01:00.000Z',
      acknowledgedAt: '2026-04-10T11:02:00.000Z',
      resultHash: null,
      observedAt: '2026-04-10T11:00:00.000Z',
      storedHashShape: 'valid_sha256_shape_not_cryptographically_reverified',
      terminalEvidence: 'credential_authenticated_node_acknowledgement_not_node_signed',
      evidenceBoundary: 'Credential-authenticated acknowledgement only; not node-signed.',
      candidateMappingIds: ['draft-pi1-authorization'],
      candidateMappingStatus: 'provisional_not_approved',
    },
    {
      sourceClass: 'pi2_command_lifecycle',
      recordId: 'campaign-a:17',
      sequence: '17',
      eventType: 'result',
      campaignId: 'campaign-a',
      policyHash: 'policy-hash',
      requestHash: 'request-hash',
      commandId: 'command-a',
      nodeId: 'pi2-node-a',
      status: 'done',
      reasonCode: 'enrolled_device_signature_verified',
      resultHash: 'result-hash',
      previousHash: 'previous-hash',
      eventHash: 'event-hash',
      observedAt: '2026-04-10T12:08:30.000Z',
      ledgerIntegrity: 'verified_event_hash_chain_window',
      ledgerVerificationScope: 'complete_ledger',
      ledgerVerificationBoundary: 'Owner-bound event from verified ledger.',
      terminalEvent: true,
      historicallySignatureVerifiedTerminalResult: true,
      signatureVerification: 'verified_at_ingress_not_reverified_here',
      signatureReverifiedByProjection: false,
      candidateMappingIds: ['draft-pi2-lifecycle'],
      candidateMappingStatus: 'provisional_not_approved',
      verificationStrength: 'ed25519_result_signature_verified_at_ingress_not_reverified_by_projection',
    },
    {
      sourceClass: 'pi2_signed_passive_evidence',
      recordId: 'evidence-a',
      campaignId: 'campaign-a',
      nodeId: 'pi2-node-a',
      evidenceType: 'finding',
      filename: null,
      sha256: 'b'.repeat(64),
      sizeBytes: 84,
      receiptHash: 'c'.repeat(64),
      captureId: null,
      finding: { kind: 'operator-observation', severity: 'medium', summary: 'Passive finding', observedAt: '2026-04-10T12:08:40.000Z', evidenceSha256: 'b'.repeat(64) },
      issuedAt: '2026-04-10T12:08:40.000Z',
      acceptedAt: '2026-04-10T12:08:40.000Z',
      trust: 'owner_bound_ed25519_signature_verified_at_ingress_not_reverified_here',
      physicalCaptureOriginVerified: false,
      analysis: 'not_performed',
      executionEvidence: false,
      candidateMappingIds: ['draft-pi2-passive'],
      candidateMappingStatus: 'provisional_not_approved',
    },
  ],
  controlMappings: [{
    mappingId: 'draft-pi1-authorization',
    version: '1.0.0',
    sourceClass: 'pi1_governed_command',
    status: 'provisional_not_approved',
    coverageStatus: 'observed_candidate_records',
    observedRecords: 1,
    basis: 'Human review must determine relevance.',
    controls: [
      { framework: 'CMMC-L2', controlId: 'AC.L2-3.1.15', nistControlId: '3.1.15', registryVersion: 'NIST-SP-800-171-REV2-CMMC-L2', registryBinding: 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS' },
      { framework: 'NIST-800-171', controlId: '3.1.15', nistControlId: '3.1.15', registryVersion: 'NIST-SP-800-171-REV2-CMMC-L2', registryBinding: 'CMMC_L2_REV2_CANONICAL_IDENTIFIERS' },
    ],
    humanReview: { required: true, status: 'not_reviewed', reviewerId: null, reviewedAt: null, decision: null },
    satisfactionStatus: 'not_assessed',
    certificationStatus: 'not_claimed',
  }],
  mappingStatus: {
    status: 'provisional_not_approved',
    mappingSetVersion: 'gp.pi-lifecycle-draft-mappings.v1',
    humanReviewRequired: true,
    approvedMappingCount: 0,
    satisfactionStatus: 'not_assessed',
    certificationStatus: 'not_claimed',
    note: 'Draft associations require human review and do not establish control satisfaction or certification.',
  },
  gaps: [
    { sourceClass: 'spiderclaw_governed_actions', code: 'owner_binding_and_approval_receipt_unavailable', detail: 'No owner-bound SpiderClaw records are available.' },
    { sourceClass: 'control_mappings', code: 'draft_mappings_require_human_review', detail: 'All draft mappings await review.' },
    { sourceClass: 'control_catalog', code: 'upstream_catalog_freshness_not_reverified', detail: 'Publisher sources were not re-fetched.' },
  ],
  integrityBoundary: {
    pi1: 'Pi1 acknowledgements are credential-authenticated, not node-signed.',
    pi2: 'Only qualifying verified Ed25519 lifecycle terminal results count as signed.',
    passiveEvidence: 'Receipt signature was verified at ingestion and is not reverified here.',
    mappings: 'Mappings are provisional candidates, not approved or assessed.',
    graph: 'No terminal graph or absent receipt is inferred.',
  },
  limits: { recordsPerAdapter: 100, pi2Campaigns: 20, pi2LifecycleEventsPerCampaign: 100 },
};

const createSession = (userId: string | null, isSignedIn: boolean): CustomerSession => ({
  isLoaded: true,
  isSignedIn,
  needsVerification: false,
  userId,
  getToken: async () => isSignedIn ? 'test-token' : null,
  currentUserId: () => userId,
  openSignIn: () => {},
  openUserProfile: () => {},
  signOut: async () => {},
});

test('owner-scoped compliance panel preserves backend counts, gaps, and provisional mapping boundaries', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousHTMLElement = globalThis.HTMLElement;
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  const { createRoot } = await import('react-dom/client');
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: 0 } } });
  let deny = false;
  let requestedPath = '';
  globalThis.fetch = async (input) => {
    requestedPath = String(input);
    if (!requestedPath.includes('/compliance-intelligence/pi-lifecycle/mine?limit=100')) {
      throw new Error(`Unexpected compliance-intelligence request: ${requestedPath}`);
    }
    if (deny) {
      return new Response(JSON.stringify({ error: 'owner_authorization_required' }), {
        status: 403,
        headers: { 'content-type': 'application/json' },
      });
    }
    return new Response(JSON.stringify(projection), {
      status: 200,
      headers: { 'content-type': 'application/json', 'cache-control': 'private, no-store' },
    });
  };
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  const queryKey = ['pi-compliance-intelligence', 'compliance-owner'];
  try {
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: queryClient },
        createElement(CustomerSessionProvider, { session: createSession('compliance-owner', true) },
          createElement(PiComplianceIntelligence),
        ),
      ));
    });
    for (let attempt = 0; attempt < 50 && !host.textContent?.includes('Reported gaps · 3'); attempt++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.match(requestedPath, /\/compliance-intelligence\/pi-lifecycle\/mine\?limit=100$/);
    assert.match(host.textContent ?? '', /owner-wide, not selected-workspace scoped/i);
    assert.match(host.textContent ?? '', /1 observed \/ 4 known/);
    assert.match(host.textContent ?? '', /SpiderClaw governed actions0 observed/);
    assert.match(host.textContent ?? '', /credential-authenticated, not node-signed/);
    assert.match(host.textContent ?? '', /provisional not approved/);
    assert.match(host.textContent ?? '', /not assessed/);
    assert.match(host.textContent ?? '', /not claimed/);
    assert.match(host.textContent ?? '', /owner_binding_and_approval_receipt_unavailable/);
    assert.match(host.textContent ?? '', /draft_mappings_require_human_review/);
    assert.match(host.textContent ?? '', /upstream_catalog_freshness_not_reverified/);
    assert.ok(queryClient.getQueryData(queryKey));
    assert.doesNotMatch(host.textContent ?? '', /system is compliant|controls are satisfied/i);

    deny = true;
    await act(async () => {
      await queryClient.invalidateQueries({ queryKey, exact: true });
    });
    for (let attempt = 0; attempt < 50 && !host.textContent?.includes('Cached owner-scoped compliance data has been cleared.'); attempt++) {
      await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    }
    assert.match(host.textContent ?? '', /Cached owner-scoped compliance data has been cleared/);
    assert.doesNotMatch(host.textContent ?? '', /draft-pi1-authorization|owner_binding_and_approval_receipt_unavailable/);
    assert.equal(queryClient.getQueryData(queryKey), undefined);
  } finally {
    await act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = previousFetch;
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      HTMLElement: previousHTMLElement,
      IS_REACT_ACT_ENVIRONMENT: previousActEnvironment,
    });
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else delete (globalThis as { navigator?: Navigator }).navigator;
    dom.window.close();
  }
});

test('signed-out compliance panel does not call the owner endpoint', async () => {
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: 'http://localhost' });
  const previousFetch = globalThis.fetch;
  const previousWindow = globalThis.window;
  const previousDocument = globalThis.document;
  const previousHTMLElement = globalThis.HTMLElement;
  const previousNavigator = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  const previousActEnvironment = globalThis.IS_REACT_ACT_ENVIRONMENT;
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    HTMLElement: dom.window.HTMLElement,
    IS_REACT_ACT_ENVIRONMENT: true,
  });
  Object.defineProperty(globalThis, 'navigator', { configurable: true, value: dom.window.navigator });
  let requests = 0;
  globalThis.fetch = async () => {
    requests++;
    throw new Error('Signed-out session must not fetch owner data.');
  };
  const { createRoot } = await import('react-dom/client');
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const host = document.createElement('div');
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => {
      root.render(createElement(QueryClientProvider, { client: queryClient },
        createElement(CustomerSessionProvider, { session: createSession(null, false) },
          createElement(PiComplianceIntelligence),
        ),
      ));
    });
    assert.match(host.textContent ?? '', /sign in with a verified account/i);
    assert.equal(requests, 0);
  } finally {
    await act(async () => root.unmount());
    queryClient.clear();
    globalThis.fetch = previousFetch;
    Object.assign(globalThis, {
      window: previousWindow,
      document: previousDocument,
      HTMLElement: previousHTMLElement,
      IS_REACT_ACT_ENVIRONMENT: previousActEnvironment,
    });
    if (previousNavigator) Object.defineProperty(globalThis, 'navigator', previousNavigator);
    else delete (globalThis as { navigator?: Navigator }).navigator;
    dom.window.close();
  }
});