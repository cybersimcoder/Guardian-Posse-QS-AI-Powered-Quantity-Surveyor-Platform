export type Module = {
  id: string;
  name: string;
  product: string;
  description: string;
  category: string;
  status: 'available' | 'coming_soon';
  route: string;
  boundary: string;
  readiness: string;
  enclaveRequired?: boolean;
};

export type Automation = {
  id: string;
  name: string;
  source: string;
  trigger: string;
  outcome: string;
  mode: 'available' | 'planned' | 'dry-run';
  guardrail: string;
  relatedModule?: string;
};

export type ReadinessCheck = {
  id: string;
  label: string;
  state: 'ready' | 'review' | 'blocked';
  detail: string;
};

export type WorkspaceConfig = {
  organizationName: string;
  workspaceSlug: string;
  partnerRegistrySlug: string;
  tagline: string;
  primaryColor: string;
  accentColor: string;
  logoText: string;
  enabledModuleIds: string[];
  enabledAutomationIds: string[];
  automationModes: Record<string, 'available' | 'planned' | 'dry-run'>;
  updatedAt: string;
};

export type TrustServicesCriteria = {
  id: string;
  name: string;
  status: 'self-assessed' | 'review-required' | 'gap-identified';
  description: string;
};

export const SOC2_CRITERIA: TrustServicesCriteria[] = [
  {
    id: 'security',
    name: 'Security',
    status: 'self-assessed',
    description: 'Information and systems are protected against unauthorized access, unauthorized disclosure of information, and damage to systems.'
  },
  {
    id: 'availability',
    name: 'Availability',
    status: 'self-assessed',
    description: 'Information and systems are available for operation and use to meet the entity\'s objectives.'
  },
  {
    id: 'processing-integrity',
    name: 'Processing Integrity',
    status: 'review-required',
    description: 'System processing is complete, valid, accurate, timely, and authorized.'
  },
  {
    id: 'confidentiality',
    name: 'Confidentiality',
    status: 'self-assessed',
    description: 'Information designated as confidential is protected to meet the entity\'s objectives.'
  },
  {
    id: 'privacy',
    name: 'Privacy',
    status: 'review-required',
    description: 'Personal information is collected, used, retained, disclosed, and disposed of to meet the entity\'s objectives.'
  }
];

export const INITIAL_MODULES: Module[] = [
  {
    id: 'guardian-crm',
    name: 'Guardian CRM',
    product: 'Provable Business Development',
    description: 'Cryptographically verified client lifecycle management with immutability guarantees.',
    category: 'Operations',
    status: 'available',
    route: '/guardian-crm/',
    boundary: 'Standard Governance',
    readiness: 'Production Ready'
  },
  {
    id: 'ai-governance',
    name: 'AI Governance Evidence',
    product: 'Evidence Ledger',
    description: 'Immutable tracking of AI decisions and model training provenance.',
    category: 'Compliance',
    status: 'available',
    route: '/ai-governance-evidence/',
    boundary: 'High Assurance',
    readiness: 'Production Ready'
  },
  {
    id: 'cui-enclave',
    name: 'CUI Enclave',
    product: 'Controlled Unclassified Information',
    description: 'Dedicated isolation boundary for processing CUI data.',
    category: 'Security',
    status: 'available',
    route: '/sovereign-wl-composer/customer-access',
    boundary: 'Dedicated mTLS Enclave Required',
    readiness: 'Depends on Dedicated Enclave',
    enclaveRequired: true
  },
  {
    id: 'forward-plan',
    name: 'Forward Plan Engine',
    product: 'Project Controls Intelligence',
    description: 'Advanced forecasting and resource allocation with verifiable constraints.',
    category: 'Operations',
    status: 'available',
    route: '/forward-plan-engine/',
    boundary: 'Standard Governance',
    readiness: 'Production Ready'
  },
  {
    id: 'kojie-tools',
    name: 'Kojie Tools',
    product: 'Nuclear Decommissioning Calculators',
    description: 'Specialized calculators for radiological assessment and decommissioning workflows.',
    category: 'Specialized',
    status: 'available',
    route: '/kojie-tools/',
    boundary: 'Regulated Math Engine',
    readiness: 'Production Ready'
  }
];

export const INITIAL_AUTOMATIONS: Automation[] = [
  {
    id: 'compliance-trigger',
    name: 'Compliance Trigger Engine',
    source: 'Event Bus',
    trigger: 'Policy Violation Detected',
    outcome: 'Halt deployment & log evidence',
    mode: 'available',
    guardrail: 'Requires M of N signatures to override',
    relatedModule: 'ai-governance'
  },
  {
    id: 'sovereign-gate',
    name: 'Sovereign Control Gate',
    source: 'CI/CD Pipeline',
    trigger: 'Release Request',
    outcome: 'Verify artifact signatures',
    mode: 'available',
    guardrail: 'Strict cryptographic validation',
  },
  {
    id: 'evidence-relay',
    name: 'Evidence Relay',
    source: 'Application Logs',
    trigger: 'Critical Action Completed',
    outcome: 'Write to immutable ledger',
    mode: 'available',
    guardrail: 'Retry indefinitely on failure',
    relatedModule: 'ai-governance'
  },
  {
    id: 'remediation-dispatcher',
    name: 'Remediation Dispatcher',
    source: 'Security Scanner',
    trigger: 'Vulnerability Found',
    outcome: 'Assign task in CRM',
    mode: 'planned',
    guardrail: 'Approval required for automated fixes',
    relatedModule: 'guardian-crm'
  },
  {
    id: 'reconciliation',
    name: 'State Reconciliation',
    source: 'Nightly Cron',
    trigger: 'Data Drift Detected',
    outcome: 'Sync external systems',
    mode: 'available',
    guardrail: 'Maximum delta threshold',
  },
  {
    id: 'audit-replay',
    name: 'Audit and Replay',
    source: 'Admin Request',
    trigger: 'Incident Investigation',
    outcome: 'Reconstruct state at timestamp',
    mode: 'available',
    guardrail: 'View-only projection',
  },
  {
    id: 'gmail-notifications',
    name: 'Gmail Notifications',
    source: 'System Alerts',
    trigger: 'Alert Threshold Exceeded',
    outcome: 'Dispatch email',
    mode: 'available',
    guardrail: 'Rate limited to 10/min',
  },
  {
    id: 'twilio-notifications',
    name: 'Twilio Notifications',
    source: 'Critical Incidents',
    trigger: 'Severity 1 Alert',
    outcome: 'Dispatch SMS',
    mode: 'available',
    guardrail: 'Requires explicit opt-in',
  },
  {
    id: 'zapier-relay',
    name: 'Zapier Relay Planning',
    source: 'External Webhook',
    trigger: 'Third-party Event',
    outcome: 'Forward structured payload',
    mode: 'dry-run',
    guardrail: 'No outbound production mutations',
  }
];

export const INITIAL_READINESS: ReadinessCheck[] = [
  {
    id: 'rc-crypto',
    label: 'Cryptographic Key Material Provisioned',
    state: 'ready',
    detail: 'Hardware Security Modules responding successfully.'
  },
  {
    id: 'rc-dns',
    label: 'Workspace DNS Resolution',
    state: 'ready',
    detail: 'Custom domain records verified.'
  },
  {
    id: 'rc-cui',
    label: 'Dedicated CUI Enclave Availability',
    state: 'review',
    detail: 'Awaiting final hardware attestation for isolated tenancy.'
  },
  {
    id: 'rc-brand',
    label: 'Brand Assets Configured',
    state: 'ready',
    detail: 'Primary colors and logo text are set.'
  },
  {
    id: 'rc-dryrun',
    label: 'Dry-Run Automations Active',
    state: 'review',
    detail: 'Some automations are configured as dry-run and will not execute mutations.'
  }
];

export const DEFAULT_WORKSPACE_CONFIG: WorkspaceConfig = {
  organizationName: 'Guardian Posse',
  workspaceSlug: 'bfs-ai-compliance',
  partnerRegistrySlug: 'brown-federal-services',
  tagline: 'BFS AI · Compliance Posture',
  primaryColor: '#0f172a',
  accentColor: '#d97706',
  logoText: 'GP',
  enabledModuleIds: ['guardian-crm', 'ai-governance'],
  enabledAutomationIds: ['compliance-trigger', 'evidence-relay', 'zapier-relay'],
  automationModes: {
    'zapier-relay': 'dry-run',
    'remediation-dispatcher': 'planned'
  },
  updatedAt: new Date().toISOString(),
};
