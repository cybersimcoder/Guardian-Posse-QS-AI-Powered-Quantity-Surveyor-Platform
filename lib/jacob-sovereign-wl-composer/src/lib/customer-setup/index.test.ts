import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
  adaptCanonicalCatalog,
  adaptDeliveryEvidence,
  buildMacHubInstallerArgs,
  buildSetupChecklist,
  DEFAULT_SUPPORTED_INSTALLATION_PROFILE,
  deriveSetupStatus,
  parseSetupProgress,
  reconcileCanonicalCatalog,
  SPIDERCLAW_REQUIRED_CONNECTIONS,
  SUPPORTED_INSTALLATION_PROFILES,
  serializeSetupProgress,
  validateCustomerSetupConfig,
  type CanonicalOffering,
  type CustomerSetupConfig,
  type DeliveryEvidenceRow,
} from './index.ts';

const productSourcePath = new URL('../../../../guardian-qs/src/pages/Products.tsx', import.meta.url);
const generatedFeedPath = new URL('../../../../../artifacts/guardian-qs/public/product-catalog.json', import.meta.url);
const productSource = readFileSync(productSourcePath, 'utf8');
const sourceProductIds = [...productSource.matchAll(/^\s+id: "([a-z0-9-]+)",$/gm)].map((match) => match[1]);

function offering(id: string): CanonicalOffering {
  return {
    id,
    name: `Source offering ${id}`,
    description: `Description for ${id}`,
    category: 'Source category',
    href: `/products/${id}`,
    commercialStatus: 'commercial',
    pricing: [{ label: 'Pricing', value: 'See canonical catalogue' }],
    licenseNotes: ['Refer to current product terms.'],
    evidenceBoundary: ['Product-specific evidence boundaries apply.'],
  };
}

function canonicalFixture(ids = ['guardian-qs']) {
  return adaptCanonicalCatalog({
    schemaVersion: 1,
    sourceHash: 'a'.repeat(64),
    offerings: ids.map(offering),
  });
}

const validConfig: CustomerSetupConfig = {
  organizationName: 'Example Customer',
  workspaceSlug: 'example-customer',
  selectedOfferingIds: ['guardian-qs'],
  targets: { cloud: false, macHub: true, sovereignPi1: true, pentestPi2: true, spiderclawPi: false },
  hub: {
    port: 8080,
    modelRef: 'llama3.2:8b',
    networkInterface: 'en0',
    networkSubnet: '192.168.10.0/24',
    advertiseHost: 'hub.example.internal',
  },
};

test('catalogue adapter follows every source product ID and preserves source links/licensing', () => {
  assert.match(productSource, /export const PRODUCTS: Product\[\] = \[/);
  assert.ok(sourceProductIds.length > 0, 'source catalogue should contain literal product offering rows');
  assert.equal(new Set(sourceProductIds).size, sourceProductIds.length);

  const adapted = adaptCanonicalCatalog({
    schemaVersion: 1,
    sourceHash: 'b'.repeat(64),
    offerings: sourceProductIds.map((id) => ({
      ...offering(id),
      href: `/canonical/${id}`,
      licenseNotes: [`Source license note for ${id}`],
      evidenceBoundary: [`Source boundary for ${id}`],
    })),
  });
  assert.equal(adapted.status, 'available');
  if (adapted.status !== 'available') return;
  assert.deepEqual(adapted.offerings.map((item) => item.id), sourceProductIds);
  assert.equal(adapted.offerings[0].href, '/canonical/guardian-qs');
  assert.deepEqual(adapted.offerings[0].licenseNotes, ['Source license note for guardian-qs']);
  assert.doesNotMatch(readFileSync(new URL('./index.ts', import.meta.url), 'utf8'), /INITIAL_MODULES|guardian-crm.*ai-governance/);
});

test('real public feed contract preserves pricing labels/values and source arrays', () => {
  // This cross-artifact read is deliberately test-only; production code consumes
  // the published /product-catalog.json endpoint through its adapter.
  const feed = JSON.parse(readFileSync(generatedFeedPath, 'utf8'));
  const adapted = adaptCanonicalCatalog(feed);
  assert.equal(adapted.status, 'available');
  if (adapted.status !== 'available') return;
  assert.equal(adapted.offerings.length, sourceProductIds.length);
  assert.deepEqual(adapted.offerings.map(({ id }) => id), sourceProductIds);
  for (const item of adapted.offerings) {
    const sourceRow = feed.offerings.find((row: { id: string }) => row.id === item.id);
    assert.equal(item.href, sourceRow.href);
    assert.deepEqual(item.pricing, sourceRow.pricing);
    assert.deepEqual(item.licenseNotes, sourceRow.licenseNotes);
    assert.deepEqual(item.evidenceBoundary, sourceRow.evidenceBoundary);
  }
  const priced = adapted.offerings.find((item) => item.pricing.length > 0);
  assert.ok(priced);
  assert.ok(priced.pricing.every((price) =>
    typeof price.label === 'string' && typeof price.value === 'string'));
});

test('empty catalogues are valid and malformed pricing entries fail closed', () => {
  const empty = adaptCanonicalCatalog({
    schemaVersion: 1,
    sourceHash: 'd'.repeat(64),
    offerings: [],
  });
  assert.equal(empty.status, 'available');
  if (empty.status === 'available') assert.deepEqual(empty.offerings, []);

  const malformed = adaptCanonicalCatalog({
    schemaVersion: 1,
    sourceHash: 'e'.repeat(64),
    offerings: [{
      ...offering('fixture-product'),
      pricing: [{ label: 'Pricing', value: 49 }],
    }],
  });
  assert.equal(malformed.status, 'unavailable');
  if (malformed.status === 'unavailable') assert.match(malformed.reason, /malformed/i);

  const malformedBoundary = adaptCanonicalCatalog({
    schemaVersion: 1,
    sourceHash: 'f'.repeat(64),
    offerings: [{
      ...offering('fixture-product'),
      evidenceBoundary: ['valid', 42],
    }],
  });
  assert.equal(malformedBoundary.status, 'unavailable');
});

test('commercial status does not become release or delivery readiness; absent inventory is explicit', () => {
  const catalog = canonicalFixture();
  assert.equal(catalog.status, 'available');
  if (catalog.status !== 'available') return;
  const absent = adaptDeliveryEvidence(undefined);
  assert.equal(absent.status, 'unavailable');
  const reconciled = reconcileCanonicalCatalog(catalog, absent);
  assert.equal(reconciled.status, 'unavailable');
  assert.equal(reconciled.offerings[0].commercialStatus, 'commercial');
  assert.equal(Object.hasOwn(reconciled.offerings[0], 'delivery'), false);
  assert.match(reconciled.reason, /reconciliation/i);
});

test('delivery reconciliation is source-hash bound and requires every canonical offering', () => {
  const catalog = canonicalFixture(['guardian-qs', 'verigate']);
  assert.equal(catalog.status, 'available');
  if (catalog.status !== 'available') return;
  const row: DeliveryEvidenceRow = {
    offeringId: 'guardian-qs',
    channels: { cloud: 'available', hub: 'unknown', pi1: 'unavailable', pi2: 'unavailable', evaluationOnly: 'unknown' },
    releaseGate: 'accepted',
    evidenceRefs: ['release-registry://guardian-qs/current'],
  };
  const matching = adaptDeliveryEvidence({
    schemaVersion: 1,
    sourceCatalogHash: catalog.sourceHash,
    source: 'release registry',
    updatedAt: '2026-01-01T00:00:00.000Z',
    offerings: [row],
  });
  assert.equal(reconcileCanonicalCatalog(catalog, matching).status, 'unavailable', 'partial offering inventory must not be shown as complete');

  const stale = adaptDeliveryEvidence({
    schemaVersion: 1,
    sourceCatalogHash: 'c'.repeat(64),
    source: 'release registry',
    updatedAt: '2026-01-01T00:00:00.000Z',
    offerings: [row, { ...row, offeringId: 'verigate' }],
  });
  const staleResult = reconcileCanonicalCatalog(catalog, stale);
  assert.equal(staleResult.status, 'unavailable');
  assert.match(staleResult.reason, /different canonical catalogue/i);
});

test('validated config produces argument arrays and blocks injection before installer use', () => {
  const result = validateCustomerSetupConfig(validConfig);
  assert.equal(result.valid, true);
  if (!result.valid) return;
  assert.deepEqual(buildMacHubInstallerArgs(result.config), [
    '--port', '8080', '--model', 'llama3.2:8b',
    '--network-interface', 'en0', '--network-subnet', '192.168.10.0/24',
    '--advertise-host', 'hub.example.internal',
  ]);
  assert.equal(buildSetupChecklist(result.config).some((step) => step.target === 'pentestPi2'), true);
  const hubStatus = buildSetupChecklist(result.config).find((step) => step.id === 'mac-hub-spiderclaw-status');
  assert.equal(hubStatus?.target, 'macHub');
  assert.deepEqual(hubStatus?.dependsOn, ['mac-hub']);
  const selectedRoleSteps = buildSetupChecklist(result.config);
  assert.ok(selectedRoleSteps.some((step) => step.id === 'sovereign-pi1-connections'));
  assert.ok(selectedRoleSteps.some((step) => step.id === 'pentest-pi2-connections'));
  assert.equal(result.config.targets.spiderclawPi, false, 'Pi 1 and Pi 2 role connections remain required without selecting the dedicated collector Pi');

  const injected = validateCustomerSetupConfig({
    ...validConfig,
    hub: { ...validConfig.hub, advertiseHost: 'hub.local; touch /tmp/injected' },
  });
  assert.equal(injected.valid, false);
  if (!injected.valid) assert.match(injected.errors.join(' '), /Advertise host/);
  assert.throws(() => buildMacHubInstallerArgs({
    ...validConfig,
    targets: { ...validConfig.targets, macHub: false },
  }), /not selected/);
});

test('supported setup profile keeps SpiderClaw required, default-on, supervised, and health checked', () => {
  assert.equal(SUPPORTED_INSTALLATION_PROFILES.length, 1);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.requiredComponents[0].id, 'spiderclaw');
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.requiredComponents[0].required, true);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.requiredComponents[0].enabledByDefault, true);
  assert.deepEqual(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.requiredComponents[0].supervision, {
    required: true,
    enabledByDefault: true,
    policy: 'always-on',
    startAtBoot: true,
    restartOnFailure: true,
  });
  assert.deepEqual(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.requiredComponents[0].healthCheck, {
    required: true,
    enabledByDefault: true,
    hubFieldStatusProbe: {
      path: '/api/spiderclaw/field/status',
      expectedStatus: 200,
      authRequired: false,
    },
    targetBoundAgentHealthConfigurationRequired: true,
    targetBoundAgentEvidenceRequired: true,
  });
  assert.deepEqual(SPIDERCLAW_REQUIRED_CONNECTIONS, ['SpiderClaw', 'Governance', 'Compliance Intelligence']);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.sovereignPi1.localRoleAgentRequired, true);
  assert.deepEqual(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.sovereignPi1.requiredConnections, SPIDERCLAW_REQUIRED_CONNECTIONS);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.pentestPi2.localRoleAgentRequired, true);
  assert.deepEqual(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.pentestPi2.requiredConnections, SPIDERCLAW_REQUIRED_CONNECTIONS);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.macHub.spiderclawEvidence, 'integrated-hub-field-status-only');
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.spiderclawPi.architecture, 'aarch64');
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.spiderclawPi.additionalIndependentDevice, true);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.spiderclawPi.dedicatedCollectorAgentRequired, true);
  assert.equal(DEFAULT_SUPPORTED_INSTALLATION_PROFILE.roleRequirements.macMiniC2.modeledAsComposerTarget, false);
});

test('required SpiderClaw cannot be removed through normal setup selection and dedicated ARM64 target is independent', () => {
  const noTargets = validateCustomerSetupConfig({
    ...validConfig,
    targets: { cloud: false, macHub: false, sovereignPi1: false, pentestPi2: false, spiderclawPi: false },
    requiredComponents: { spiderclaw: false },
  });
  assert.equal(noTargets.valid, true);
  if (!noTargets.valid) return;
  assert.equal('requiredComponents' in noTargets.config, false);
  assert.ok(buildSetupChecklist(noTargets.config).some((step) => step.id === 'spiderclaw-baseline'));

  const dedicatedOnly = validateCustomerSetupConfig({
    ...validConfig,
    targets: { cloud: false, macHub: false, sovereignPi1: false, pentestPi2: false, spiderclawPi: true },
  });
  assert.equal(dedicatedOnly.valid, true);
  if (!dedicatedOnly.valid) return;
  const steps = buildSetupChecklist(dedicatedOnly.config);
  const dedicatedStep = steps.find((step) => step.id === 'spiderclaw-pi');
  assert.equal(dedicatedStep?.target, 'spiderclawPi');
  assert.deepEqual(dedicatedStep?.dependsOn, ['network']);
  assert.equal(steps.some((step) => step.id === 'sovereign-pi1'), false);
  assert.equal(steps.some((step) => step.id === 'pentest-pi2'), false);
  assert.equal(steps.some((step) => step.id === 'mac-hub'), false);
});

test('checklist is dependency ordered and contains only explicitly selected targets and offerings', () => {
  const config: CustomerSetupConfig = {
    ...validConfig,
    selectedOfferingIds: ['verigate'],
    targets: { cloud: false, macHub: false, sovereignPi1: true, pentestPi2: false, spiderclawPi: false },
  };
  const steps = buildSetupChecklist(config);
  const index = (id: string) => steps.findIndex((step) => step.id === id);
  assert.ok(index('scope') < index('account'));
  assert.ok(index('account') < index('license'));
  assert.ok(index('selection') < index('sovereign-pi1'));
  assert.ok(index('sovereign-pi1') < index('offering-verigate'));
  assert.ok(index('offering-verigate') < index('restart-update'));
  assert.equal(steps.some((step) => step.id === 'pentest-pi2'), false);
  assert.equal(steps.some((step) => step.id === 'pentest-pi2-connections'), false);
  assert.equal(steps.some((step) => step.id === 'mac-hub'), false);
  assert.equal(steps.some((step) => step.id === 'spiderclaw-pi'), false);
  assert.ok(steps.some((step) => step.id === 'sovereign-pi1-connections'));
  assert.equal(steps.some((step) => step.id === 'offering-guardian-qs'), false);
  assert.deepEqual(steps.find((step) => step.id === 'pentest-pi2'), undefined);
});

test('operator attestations do not establish readiness and missing release/preconditions block', () => {
  const steps = buildSetupChecklist(validConfig);
  const allAttested = Object.fromEntries(steps.map((step) => [step.id, true]));
  const absent = deriveSetupStatus({
    steps,
    attestations: allAttested,
    releaseAccepted: false,
    preconditionsPassed: false,
    requiredEvidenceIds: ['mac-release', 'hub-live'],
    evidence: [],
  });
  assert.equal(absent.operatorProgress.completeByOperator, true);
  assert.equal(absent.readiness.status, 'blocked');
  assert.match(absent.readiness.reasons.join(' '), /release media is missing/i);

  const unsigned = deriveSetupStatus({
    steps,
    attestations: allAttested,
    releaseAccepted: true,
    preconditionsPassed: true,
    requiredEvidenceIds: ['receipt'],
    evidence: [{ requirementId: 'receipt', result: 'passed', kind: 'unsigned-receipt', verified: true }],
  });
  assert.equal(unsigned.operatorProgress.completeByOperator, true);
  assert.equal(unsigned.readiness.status, 'pending');
  assert.equal(unsigned.readiness.verifiedEvidenceIds.length, 0);

  const noRequirements = deriveSetupStatus({
    steps,
    attestations: allAttested,
    releaseAccepted: true,
    preconditionsPassed: true,
    requiredEvidenceIds: [],
    evidence: [],
  });
  assert.equal(noRequirements.readiness.status, 'pending');

  const ready = deriveSetupStatus({
    steps,
    attestations: {},
    releaseAccepted: true,
    preconditionsPassed: true,
    requiredEvidenceIds: ['mac-release', 'hub-live'],
    evidence: [
      { requirementId: 'mac-release', result: 'passed', kind: 'signed-release', verified: true },
      { requirementId: 'hub-live', result: 'passed', kind: 'live-cryptographic', verified: true },
    ],
  });
  assert.equal(ready.operatorProgress.completeByOperator, false);
  assert.equal(ready.readiness.status, 'ready');
});

test('local progress persists only checklist fields and rejects tokens, secrets, or unknown export fields', () => {
  const text = serializeSetupProgress({
    schemaVersion: 1,
    selectedOfferingIds: ['guardian-qs'],
    attestations: { scope: true, account: false },
    updatedAt: '2026-01-01T00:00:00.000Z',
  });
  const parsed = parseSetupProgress(text);
  assert.deepEqual(parsed?.selectedOfferingIds, ['guardian-qs']);
  assert.deepEqual(parsed?.attestations, { scope: true, account: false });
  assert.equal(/token|secret|password|api.?key|bearer/i.test(text), false);
  assert.equal(parseSetupProgress('{"schemaVersion":1,"selectedOfferingIds":[],"attestations":{"apiToken":true},"updatedAt":"now"}'), null);
  assert.equal(parseSetupProgress('{"schemaVersion":1,"selectedOfferingIds":[],"attestations":{},"updatedAt":"now","credential":"x"}'), null);
  assert.throws(() => serializeSetupProgress({
    schemaVersion: 1,
    selectedOfferingIds: [],
    attestations: {},
    updatedAt: 'now',
    accessToken: 'must-not-export',
  } as never), /credentials/i);
});