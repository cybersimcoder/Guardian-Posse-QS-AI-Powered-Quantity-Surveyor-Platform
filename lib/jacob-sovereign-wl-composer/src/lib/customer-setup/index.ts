/**
 * Customer setup contracts shared by the Composer and the customer runbook.
 *
 * Product identity and commercial descriptions belong to Guardian QS's
 * public/product-catalog.json feed. This module deliberately contains no
 * product list and never turns a commercial offer, operator checkbox, or local
 * configuration value into deployment or cryptographic readiness.
 */

export const CANONICAL_CATALOG_PATH = '/product-catalog.json';
export const CANONICAL_CATALOG_SCHEMA_VERSION = 1 as const;

export type CommercialStatus = 'commercial' | 'enterprise' | 'free' | 'proposed';
export type PricingItem = { label: string; value: string };

/** Normalized offering shape published from Guardian QS Products.tsx. */
export type CanonicalOffering = {
  id: string;
  name: string;
  description: string;
  category: string;
  href: string;
  commercialStatus: CommercialStatus;
  pricing: PricingItem[];
  licenseNotes: string[];
  evidenceBoundary: string[];
};

export type CanonicalCatalog =
  | {
      status: 'available';
      schemaVersion: typeof CANONICAL_CATALOG_SCHEMA_VERSION;
      sourceHash: string;
      offerings: CanonicalOffering[];
    }
  | {
      status: 'unavailable';
      reason: string;
      offerings: [];
    };

export type DeliveryChannel = 'cloud' | 'hub' | 'pi1' | 'pi2' | 'evaluationOnly';
export type DeliveryAvailability = 'available' | 'unavailable' | 'not-qualified' | 'unknown';
export type ReleaseGate = 'accepted' | 'blocked' | 'not-qualified' | 'unknown';

/**
 * A separate API/release-reconciliation projection. It is not published by the
 * commercial catalogue, and must be derived from signed release inventory,
 * platform support, and delivery evidence. sourceCatalogHash binds it to the
 * exact product catalogue snapshot the operator is viewing.
 */
export type DeliveryEvidenceRow = {
  offeringId: string;
  channels: Record<DeliveryChannel, DeliveryAvailability>;
  releaseGate: ReleaseGate;
  evidenceRefs: string[];
};

export type DeliveryEvidenceSnapshot =
  | {
      status: 'available';
      schemaVersion: 1;
      sourceCatalogHash: string;
      source: string;
      updatedAt: string;
      offerings: DeliveryEvidenceRow[];
    }
  | {
      status: 'unavailable';
      reason: string;
      offerings: [];
    };

export type ReconciledOffering = CanonicalOffering & {
  delivery: DeliveryEvidenceRow;
};

export type ReconciledCatalog =
  | {
      status: 'available';
      sourceHash: string;
      deliveryUpdatedAt: string;
      source: string;
      offerings: ReconciledOffering[];
    }
  | {
      status: 'unavailable';
      reason: string;
      offerings: CanonicalOffering[];
    };

const CHANNELS: DeliveryChannel[] = ['cloud', 'hub', 'pi1', 'pi2', 'evaluationOnly'];
const COMMERCIAL_STATUSES: CommercialStatus[] = ['commercial', 'enterprise', 'free', 'proposed'];
const AVAILABILITIES: DeliveryAvailability[] = ['available', 'unavailable', 'not-qualified', 'unknown'];
const RELEASE_GATES: ReleaseGate[] = ['accepted', 'blocked', 'not-qualified', 'unknown'];
const ID_PATTERN = /^[a-z0-9][a-z0-9-]{0,79}$/;
const SHA256_PATTERN = /^(?:sha256:)?[a-f0-9]{64}$/i;
const SAFE_WORKSPACE_SLUG = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
const SAFE_HOSTNAME = /^(?=.{1,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)(?:\.(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?))*$/;
const SAFE_INTERFACE = /^[A-Za-z0-9_.:-]{1,15}$/;
const IPV4_CIDR = /^((?:\d{1,3}\.){3}\d{1,3})\/(\d|[12]\d|3[0-2])$/;
const SAFE_MODEL_REF = /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,100}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}

function nonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && !/[\u0000-\u001f\u007f]/.test(value);
}

function unavailableCatalog(reason: string): CanonicalCatalog {
  return { status: 'unavailable', reason, offerings: [] };
}

/** Fail closed if the published Guardian QS feed is missing or malformed. */
export function adaptCanonicalCatalog(value: unknown): CanonicalCatalog {
  if (!isRecord(value) || value.schemaVersion !== CANONICAL_CATALOG_SCHEMA_VERSION) {
    return unavailableCatalog('The canonical product catalogue feed is missing or uses an unsupported schema.');
  }
  if (typeof value.sourceHash !== 'string' || !SHA256_PATTERN.test(value.sourceHash)) {
    return unavailableCatalog('The canonical product catalogue did not provide a valid source hash.');
  }
  if (!Array.isArray(value.offerings)) {
    return unavailableCatalog('The canonical product catalogue did not provide an offerings array.');
  }

  const offerings: CanonicalOffering[] = [];
  const seen = new Set<string>();
  for (const item of value.offerings) {
    if (!isRecord(item) ||
        typeof item.id !== 'string' || !ID_PATTERN.test(item.id) ||
        !nonEmptyString(item.name) ||
        !nonEmptyString(item.description) ||
        !nonEmptyString(item.category) ||
        !nonEmptyString(item.href) ||
        !item.href.startsWith('/') ||
        !COMMERCIAL_STATUSES.includes(item.commercialStatus as CommercialStatus) ||
        !Array.isArray(item.pricing) ||
        !item.pricing.every((price) =>
          isRecord(price) && nonEmptyString(price.label) && nonEmptyString(price.value)) ||
        !Array.isArray(item.licenseNotes) ||
        !item.licenseNotes.every(nonEmptyString) ||
        !Array.isArray(item.evidenceBoundary) ||
        !item.evidenceBoundary.every(nonEmptyString)) {
      return unavailableCatalog('A canonical offering is malformed; no partial catalogue is shown.');
    }
    if (seen.has(item.id)) {
      return unavailableCatalog(`The canonical catalogue contains a duplicate offering ID: ${item.id}.`);
    }
    seen.add(item.id);
    offerings.push({
      id: item.id,
      name: item.name,
      description: item.description,
      category: item.category,
      href: item.href,
      commercialStatus: item.commercialStatus as CommercialStatus,
      pricing: (item.pricing as PricingItem[]).map(({ label, value }) => ({ label, value })),
      licenseNotes: [...item.licenseNotes as string[]],
      evidenceBoundary: [...item.evidenceBoundary as string[]],
    });
  }

  return {
    status: 'available',
    schemaVersion: CANONICAL_CATALOG_SCHEMA_VERSION,
    sourceHash: value.sourceHash,
    offerings,
  };
}

function unavailableDelivery(reason: string): DeliveryEvidenceSnapshot {
  return { status: 'unavailable', reason, offerings: [] };
}

/** Adapt a release-reconciliation API payload, without trusting display claims. */
export function adaptDeliveryEvidence(value: unknown): DeliveryEvidenceSnapshot {
  if (!isRecord(value) || value.schemaVersion !== 1 ||
      typeof value.sourceCatalogHash !== 'string' ||
      !SHA256_PATTERN.test(value.sourceCatalogHash) ||
      !nonEmptyString(value.source) ||
      !nonEmptyString(value.updatedAt) ||
      !Array.isArray(value.offerings)) {
    return unavailableDelivery('No valid release-delivery reconciliation is available.');
  }
  const offerings: DeliveryEvidenceRow[] = [];
  const seen = new Set<string>();
  for (const item of value.offerings) {
    if (!isRecord(item) || typeof item.offeringId !== 'string' ||
        !ID_PATTERN.test(item.offeringId) || !isRecord(item.channels) ||
        !RELEASE_GATES.includes(item.releaseGate as ReleaseGate) ||
        !Array.isArray(item.evidenceRefs) ||
        !item.evidenceRefs.every(nonEmptyString)) {
      return unavailableDelivery('The release-delivery reconciliation is malformed.');
    }
    if (seen.has(item.offeringId)) {
      return unavailableDelivery(`The release-delivery reconciliation duplicates ${item.offeringId}.`);
    }
    seen.add(item.offeringId);
    const channels = {} as Record<DeliveryChannel, DeliveryAvailability>;
    for (const channel of CHANNELS) {
      if (!AVAILABILITIES.includes(item.channels[channel] as DeliveryAvailability)) {
        return unavailableDelivery(`The release-delivery reconciliation has no valid ${channel} state for ${item.offeringId}.`);
      }
      channels[channel] = item.channels[channel] as DeliveryAvailability;
    }
    offerings.push({
      offeringId: item.offeringId,
      channels,
      releaseGate: item.releaseGate as ReleaseGate,
      evidenceRefs: [...item.evidenceRefs] as string[],
    });
  }
  return {
    status: 'available',
    schemaVersion: 1,
    sourceCatalogHash: value.sourceCatalogHash,
    source: value.source,
    updatedAt: value.updatedAt,
    offerings,
  };
}

/**
 * Join the marketing catalogue and separately verified delivery inventory.
 * Missing feed, hash drift, or incomplete rows yield unavailable rather than
 * inheriting any "commercial", "free", or UI readiness label.
 */
export function reconcileCanonicalCatalog(
  catalog: CanonicalCatalog,
  delivery: DeliveryEvidenceSnapshot,
): ReconciledCatalog {
  if (catalog.status !== 'available') {
    return { status: 'unavailable', reason: catalog.reason, offerings: [] };
  }
  if (delivery.status !== 'available') {
    return { status: 'unavailable', reason: delivery.reason, offerings: catalog.offerings };
  }
  if (delivery.sourceCatalogHash.toLowerCase().replace(/^sha256:/, '') !==
      catalog.sourceHash.toLowerCase().replace(/^sha256:/, '')) {
    return {
      status: 'unavailable',
      reason: 'The delivery evidence was reconciled against a different canonical catalogue revision.',
      offerings: catalog.offerings,
    };
  }

  const rows = new Map(delivery.offerings.map((row) => [row.offeringId, row]));
  const missing = catalog.offerings.find((offering) => !rows.has(offering.id));
  if (missing) {
    return {
      status: 'unavailable',
      reason: `Release-delivery evidence is missing for ${missing.id}.`,
      offerings: catalog.offerings,
    };
  }
  return {
    status: 'available',
    sourceHash: catalog.sourceHash,
    deliveryUpdatedAt: delivery.updatedAt,
    source: delivery.source,
    offerings: catalog.offerings.map((offering) => ({
      ...offering,
      delivery: rows.get(offering.id)!,
    })),
  };
}

export type DeploymentTargets = {
  cloud: boolean;
  macHub: boolean;
  sovereignPi1: boolean;
  pentestPi2: boolean;
  spiderclawPi: boolean;
};

export const SPIDERCLAW_REQUIRED_CONNECTIONS = [
  'SpiderClaw',
  'Governance',
  'Compliance Intelligence',
] as const;

/**
 * Supported Composer setup baseline. These are required installation settings,
 * not evidence that a target has received or activated the component.
 */
export const SUPPORTED_INSTALLATION_PROFILES = [{
  id: 'sovereign-wl-default',
  name: 'Sovereign WL supported default',
  requiredComponents: [{
    id: 'spiderclaw',
    required: true,
    enabledByDefault: true,
    supervision: {
      required: true,
      enabledByDefault: true,
      policy: 'always-on',
      startAtBoot: true,
      restartOnFailure: true,
    },
    healthCheck: {
      required: true,
      enabledByDefault: true,
      hubFieldStatusProbe: {
        path: '/api/spiderclaw/field/status',
        expectedStatus: 200,
        authRequired: false,
      },
      targetBoundAgentHealthConfigurationRequired: true,
      targetBoundAgentEvidenceRequired: true,
    },
  }],
  roleRequirements: {
    macHub: {
      label: 'Mac Hub + Nucleus',
      spiderclawEvidence: 'integrated-hub-field-status-only',
    },
    sovereignPi1: {
      label: 'Sovereign Pi 1',
      localRoleAgentRequired: true,
      requiredConnections: SPIDERCLAW_REQUIRED_CONNECTIONS,
    },
    pentestPi2: {
      label: 'Pen Testing Pi 2',
      localRoleAgentRequired: true,
      requiredConnections: SPIDERCLAW_REQUIRED_CONNECTIONS,
    },
    spiderclawPi: {
      label: 'Dedicated SpiderClaw Pi',
      platform: 'linux',
      architecture: 'aarch64',
      additionalIndependentDevice: true,
      dedicatedCollectorAgentRequired: true,
    },
    macMiniC2: {
      label: 'Mac mini C2 Edge',
      independentRole: true,
      modeledAsComposerTarget: false,
    },
  },
}] as const;

export const DEFAULT_SUPPORTED_INSTALLATION_PROFILE = SUPPORTED_INSTALLATION_PROFILES[0];

export type CustomerSetupConfig = {
  organizationName: string;
  workspaceSlug: string;
  selectedOfferingIds: string[];
  targets: DeploymentTargets;
  hub: {
    port: number;
    modelRef: string;
    networkInterface?: string;
    networkSubnet?: string;
    advertiseHost?: string;
  };
};

export type ConfigValidation =
  | { valid: true; config: CustomerSetupConfig; errors: [] }
  | { valid: false; errors: string[] };

function validIpv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

/** Validate user-controlled deployment inputs before producing installer args. */
export function validateCustomerSetupConfig(input: unknown): ConfigValidation {
  const errors: string[] = [];
  if (!isRecord(input)) return { valid: false, errors: ['Setup configuration must be an object.'] };
  if (!nonEmptyString(input.organizationName) || input.organizationName.trim().length > 120) {
    errors.push('Organization name must be 1–120 characters and contain no control characters.');
  }
  if (typeof input.workspaceSlug !== 'string' || !SAFE_WORKSPACE_SLUG.test(input.workspaceSlug)) {
    errors.push('Workspace slug must be lowercase letters, digits, or single hyphens and start/end with a letter or digit.');
  }
  if (!Array.isArray(input.selectedOfferingIds) ||
      !input.selectedOfferingIds.every((id) => typeof id === 'string' && ID_PATTERN.test(id)) ||
      new Set(input.selectedOfferingIds).size !== input.selectedOfferingIds.length) {
    errors.push('Selected offerings must be unique canonical offering IDs.');
  }

  const targets = isRecord(input.targets) ? input.targets : {};
  for (const key of ['cloud', 'macHub', 'sovereignPi1', 'pentestPi2', 'spiderclawPi'] as const) {
    if (typeof targets[key] !== 'boolean') errors.push(`Deployment target ${key} must be explicitly true or false.`);
  }
  if (targets.pentestPi2 === true && targets.sovereignPi1 !== true) {
    errors.push('Pen Testing Pi 2 selection requires its intended Sovereign Pi 1 partner.');
  }

  const hub = isRecord(input.hub) ? input.hub : {};
  if (!Number.isInteger(hub.port) || Number(hub.port) < 1 || Number(hub.port) > 65535) {
    errors.push('Hub port must be an integer from 1 through 65535.');
  }
  if (typeof hub.modelRef !== 'string' || !SAFE_MODEL_REF.test(hub.modelRef)) {
    errors.push('Hub model reference contains unsupported characters.');
  }
  if (hub.networkInterface !== undefined &&
      (typeof hub.networkInterface !== 'string' || !SAFE_INTERFACE.test(hub.networkInterface))) {
    errors.push('Network interface must contain only letters, digits, dot, underscore, colon, or hyphen (maximum 15 characters).');
  }
  if (hub.networkSubnet !== undefined) {
    if (typeof hub.networkSubnet !== 'string') {
      errors.push('Network subnet must be IPv4 CIDR.');
    } else {
      const subnet = IPV4_CIDR.exec(hub.networkSubnet);
      if (!subnet || !validIpv4(subnet[1])) errors.push('Network subnet must be a valid IPv4 CIDR.');
    }
  }
  if (hub.advertiseHost !== undefined &&
      (typeof hub.advertiseHost !== 'string' || !SAFE_HOSTNAME.test(hub.advertiseHost))) {
    errors.push('Advertise host must be a DNS hostname without a URL, credentials, or shell syntax.');
  }
  if (errors.length) return { valid: false, errors };

  return {
    valid: true,
    errors: [],
    config: {
      organizationName: (input.organizationName as string).trim(),
      workspaceSlug: input.workspaceSlug as string,
      selectedOfferingIds: [...input.selectedOfferingIds as string[]],
      targets: {
        cloud: targets.cloud as boolean,
        macHub: targets.macHub as boolean,
        sovereignPi1: targets.sovereignPi1 as boolean,
        pentestPi2: targets.pentestPi2 as boolean,
        spiderclawPi: targets.spiderclawPi as boolean,
      },
      hub: {
        port: hub.port as number,
        modelRef: hub.modelRef as string,
        ...(typeof hub.networkInterface === 'string' ? { networkInterface: hub.networkInterface } : {}),
        ...(typeof hub.networkSubnet === 'string' ? { networkSubnet: hub.networkSubnet } : {}),
        ...(typeof hub.advertiseHost === 'string' ? { advertiseHost: hub.advertiseHost } : {}),
      },
    },
  };
}

/** Return argv (not shell text); caller must still pass each arg separately. */
export function buildMacHubInstallerArgs(config: CustomerSetupConfig): string[] {
  const validation = validateCustomerSetupConfig(config);
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  if (!validation.config.targets.macHub) throw new Error('Mac Hub is not selected in deployment targets.');
  const args = ['--port', String(validation.config.hub.port), '--model', validation.config.hub.modelRef];
  if (validation.config.hub.networkInterface) args.push('--network-interface', validation.config.hub.networkInterface);
  if (validation.config.hub.networkSubnet) args.push('--network-subnet', validation.config.hub.networkSubnet);
  if (validation.config.hub.advertiseHost) args.push('--advertise-host', validation.config.hub.advertiseHost);
  return args;
}

export type SetupStep = {
  id: string;
  title: string;
  kind: 'operator' | 'installation' | 'validation' | 'continuity' | 'support';
  dependsOn: string[];
  target?: keyof DeploymentTargets;
  offeringId?: string;
};

/**
 * Build an ordered customer checklist from explicit selections. Checklist
 * completion is operator attestation only; it never changes live readiness.
 */
export function buildSetupChecklist(config: CustomerSetupConfig): SetupStep[] {
  const validation = validateCustomerSetupConfig(config);
  if (!validation.valid) throw new Error(validation.errors.join(' '));
  const { selectedOfferingIds, targets } = validation.config;
  const steps: SetupStep[] = [
    { id: 'scope', title: 'Confirm scope and approved delivery targets', kind: 'operator', dependsOn: [] },
    { id: 'account', title: 'Set up named organization and operator accounts', kind: 'operator', dependsOn: ['scope'] },
    { id: 'license', title: 'Confirm product licensing and terms for selected offerings', kind: 'operator', dependsOn: ['account'] },
    { id: 'branding', title: 'Apply approved organization branding and workspace identity', kind: 'operator', dependsOn: ['account', 'license'] },
    { id: 'network', title: 'Approve LAN, DNS, firewall, and outbound-network plan', kind: 'operator', dependsOn: ['scope'] },
    { id: 'selection', title: 'Select only canonical offerings and confirm delivery limits', kind: 'operator', dependsOn: ['license', 'network'] },
    {
      id: 'spiderclaw-baseline',
      title: 'Keep required SpiderClaw enabled by default with always-on supervision and health checks',
      kind: 'installation',
      dependsOn: ['selection'],
    },
  ];
  let previous = 'spiderclaw-baseline';

  if (targets.cloud) {
    steps.push({
      id: 'cloud',
      title: 'Configure selected Cloud offerings and their organization-owned accounts',
      kind: 'installation',
      dependsOn: [previous],
      target: 'cloud',
    });
    previous = 'cloud';
  }
  if (targets.macHub) {
    steps.push({
      id: 'mac-hub',
      title: 'Install the Apple Silicon Mac Hub + Nucleus from accepted signed release media',
      kind: 'installation',
      dependsOn: [previous],
      target: 'macHub',
    });
    steps.push({
      id: 'mac-hub-spiderclaw-status',
      title: 'Review integrated Hub SpiderClaw field status; do not count it as a dedicated agent receipt',
      kind: 'validation',
      dependsOn: ['mac-hub'],
      target: 'macHub',
    });
    previous = 'mac-hub-spiderclaw-status';
  }
  if (targets.sovereignPi1) {
    steps.push({
      id: 'sovereign-pi1',
      title: 'Install the Sovereign Pi 1 role and its required local SpiderClaw agent from verified ARM64 media',
      kind: 'installation',
      dependsOn: [previous],
      target: 'sovereignPi1',
    });
    steps.push({
      id: 'sovereign-pi1-connections',
      title: `Configure the Sovereign Pi 1 connection to ${SPIDERCLAW_REQUIRED_CONNECTIONS.join(', ')}`,
      kind: 'installation',
      dependsOn: ['sovereign-pi1'],
      target: 'sovereignPi1',
    });
    previous = 'sovereign-pi1-connections';
  }
  if (targets.pentestPi2) {
    steps.push({
      id: 'pentest-pi2',
      title: 'Enroll and install the separately authorized Pen Testing Pi 2 role with its required local SpiderClaw agent',
      kind: 'installation',
      dependsOn: [previous, 'sovereign-pi1'],
      target: 'pentestPi2',
    });
    steps.push({
      id: 'pentest-pi2-connections',
      title: `Configure the Pen Testing Pi 2 connection to ${SPIDERCLAW_REQUIRED_CONNECTIONS.join(', ')}`,
      kind: 'installation',
      dependsOn: ['pentest-pi2'],
      target: 'pentestPi2',
    });
    previous = 'pentest-pi2-connections';
  }
  if (targets.spiderclawPi) {
    steps.push({
      id: 'spiderclaw-pi',
      title: 'Plan the additional, independent ARM64 SpiderClaw collector Pi',
      kind: 'installation',
      dependsOn: ['network'],
      target: 'spiderclawPi',
    });
  }
  for (const offeringId of selectedOfferingIds) {
    const id = `offering-${offeringId}`;
    steps.push({
      id,
      title: `Review activation boundary for ${offeringId}`,
      kind: 'installation',
      dependsOn: [previous],
      offeringId,
    });
    previous = id;
  }
  steps.push(
    { id: 'restart-update', title: 'Rehearse restart, update, backup, and rollback procedure', kind: 'continuity', dependsOn: [previous] },
    { id: 'readiness', title: 'Verify signed release, live probes, and readiness receipt separately', kind: 'validation', dependsOn: ['restart-update'] },
    { id: 'handover', title: 'Record support contacts and workspace handover', kind: 'support', dependsOn: ['readiness'] },
  );
  return steps;
}

export type OperatorAttestations = Record<string, boolean>;
export type ReadinessEvidenceKind = 'signed-release' | 'live-cryptographic' | 'unsigned-receipt' | 'operator-attestation';
export type ReadinessEvidence = {
  requirementId: string;
  result: 'passed' | 'failed';
  kind: ReadinessEvidenceKind;
  verified: boolean;
};

export type SetupStatus = {
  operatorProgress: { complete: number; total: number; completeByOperator: boolean };
  readiness: {
    status: 'ready' | 'pending' | 'blocked';
    reasons: string[];
    verifiedEvidenceIds: string[];
  };
};

/**
 * Readiness requires an accepted release, passing preconditions, and verified
 * signed-release/live-cryptographic evidence for every required check.
 */
export function deriveSetupStatus(input: {
  steps: SetupStep[];
  attestations: OperatorAttestations;
  releaseAccepted: boolean;
  preconditionsPassed: boolean;
  requiredEvidenceIds: string[];
  evidence: ReadinessEvidence[];
}): SetupStatus {
  const attested = input.steps.filter((step) => input.attestations[step.id] === true).length;
  const reasons: string[] = [];
  if (!input.releaseAccepted) reasons.push('Accepted signed release media is missing.');
  if (!input.preconditionsPassed) reasons.push('One or more deployment preconditions are not satisfied.');
  const evidenceById = new Map(input.evidence.map((row) => [row.requirementId, row]));
  const verifiedEvidenceIds: string[] = [];
  let pending = false;
  let blocked = !input.releaseAccepted || !input.preconditionsPassed;
  let verifiedRelease = false;
  let verifiedLiveReadiness = false;
  if (!input.requiredEvidenceIds.length) {
    pending = true;
    reasons.push('No signed-release or live-readiness evidence requirements were supplied.');
  }
  for (const id of input.requiredEvidenceIds) {
    const evidence = evidenceById.get(id);
    if (!evidence) {
      pending = true;
      reasons.push(`Required live evidence is missing: ${id}.`);
    } else if (evidence.result !== 'passed') {
      blocked = true;
      reasons.push(`Required live evidence did not pass: ${id}.`);
    } else if (!evidence.verified ||
      (evidence.kind !== 'signed-release' && evidence.kind !== 'live-cryptographic')) {
      pending = true;
      reasons.push(`Evidence is not cryptographically verified: ${id}.`);
    } else {
      verifiedEvidenceIds.push(id);
      if (evidence.kind === 'signed-release') verifiedRelease = true;
      if (evidence.kind === 'live-cryptographic') verifiedLiveReadiness = true;
    }
  }
  if (input.requiredEvidenceIds.length && !verifiedRelease) {
    pending = true;
    reasons.push('Verified signed-release evidence is missing.');
  }
  if (input.requiredEvidenceIds.length && !verifiedLiveReadiness) {
    pending = true;
    reasons.push('Verified live cryptographic readiness evidence is missing.');
  }
  const status = blocked ? 'blocked' : pending ? 'pending' : 'ready';
  return {
    operatorProgress: {
      complete: attested,
      total: input.steps.length,
      completeByOperator: input.steps.length > 0 && attested === input.steps.length,
    },
    readiness: {
      status,
      reasons,
      verifiedEvidenceIds,
    },
  };
}

export type LocalSetupProgress = {
  schemaVersion: 1;
  selectedOfferingIds: string[];
  attestations: OperatorAttestations;
  updatedAt: string;
};

const SECRET_KEY_PATTERN = /(token|secret|password|credential|api.?key|private.?key|bearer|authorization)/i;

function containsSecretLikeKey(value: unknown): boolean {
  if (Array.isArray(value)) return value.some(containsSecretLikeKey);
  if (!isRecord(value)) return false;
  return Object.entries(value).some(([key, entry]) => SECRET_KEY_PATTERN.test(key) || containsSecretLikeKey(entry));
}

function isIsoTimestamp(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const parsed = new Date(value);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString() === value;
}

/** Serialize only local checklist fields; never persist credentials/evidence blobs. */
export function serializeSetupProgress(progress: LocalSetupProgress): string {
  if (containsSecretLikeKey(progress)) throw new Error('Checklist progress cannot contain credentials or secret-like fields.');
  if (progress.schemaVersion !== 1 ||
      !Array.isArray(progress.selectedOfferingIds) ||
      !progress.selectedOfferingIds.every((id) => typeof id === 'string' && ID_PATTERN.test(id)) ||
      !isRecord(progress.attestations) ||
      !Object.values(progress.attestations).every((checked) => typeof checked === 'boolean') ||
      !isIsoTimestamp(progress.updatedAt) ||
      Object.keys(progress).some((key) => !['schemaVersion', 'selectedOfferingIds', 'attestations', 'updatedAt'].includes(key))) {
    throw new Error('Checklist progress has an invalid or unsupported shape.');
  }
  return JSON.stringify({
    schemaVersion: 1,
    selectedOfferingIds: [...progress.selectedOfferingIds],
    attestations: { ...progress.attestations },
    updatedAt: progress.updatedAt,
  });
}

/** Parse local progress fail-closed; malformed or credential-bearing values are discarded. */
export function parseSetupProgress(serialized: string): LocalSetupProgress | null {
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!isRecord(parsed) || containsSecretLikeKey(parsed) ||
        Object.keys(parsed).some((key) => !['schemaVersion', 'selectedOfferingIds', 'attestations', 'updatedAt'].includes(key)) ||
        parsed.schemaVersion !== 1 ||
        !Array.isArray(parsed.selectedOfferingIds) ||
        !parsed.selectedOfferingIds.every((id) => typeof id === 'string' && ID_PATTERN.test(id)) ||
        !isRecord(parsed.attestations) ||
        !Object.values(parsed.attestations).every((checked) => typeof checked === 'boolean') ||
        !isIsoTimestamp(parsed.updatedAt)) return null;
    return {
      schemaVersion: 1,
      selectedOfferingIds: [...parsed.selectedOfferingIds] as string[],
      attestations: { ...parsed.attestations } as OperatorAttestations,
      updatedAt: parsed.updatedAt,
    };
  } catch {
    return null;
  }
}