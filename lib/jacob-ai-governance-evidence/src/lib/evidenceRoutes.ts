/**
 * Canonical evidence route metadata. Every evidence-facing page states its
 * purpose, what it reads or collects, where records are retained, the access it
 * needs and a working next action. Metadata is explanation only — it never
 * grants access; the API revalidates ownership on every request.
 */
export type RouteAccess = 'public' | 'signed-in' | 'admin';

export interface EvidenceRouteMeta {
  path: string;
  title: string;
  access: RouteAccess;
  purpose: string;
  reads: string;
  storage: string;
  permission: string;
  next: { label: string; href: string };
  /** Step in the private five-step workflow, if the page belongs to one. */
  step?: WorkflowStepId;
}

export type WorkflowStepId = 'scope' | 'collect' | 'verify' | 'review' | 'export';

export interface WorkflowStep {
  id: WorkflowStepId;
  number: number;
  title: string;
  plain: string;
  href: string;
  action: string;
}

export const WORKFLOW_STEPS: WorkflowStep[] = [
  { id: 'scope', number: 1, title: 'Scope', href: '/dashboard', action: 'Choose project and assessment',
    plain: 'Pick the project you own or were delegated, then the assessment (pilot) boundary the evidence belongs to. Selecting a scope never starts collection.' },
  { id: 'collect', number: 2, title: 'Collect', href: '/evidence-collection-center', action: 'Upload or import evidence',
    plain: 'Upload files, import signed receipts, or run an explicitly authorized collector. Each record keeps its source, owner and SHA-256 digest.' },
  { id: 'verify', number: 3, title: 'Verify', href: '/project-governance', action: 'Re-check digests and provenance',
    plain: 'Re-hash retained bytes against recorded digests and inspect provenance. Collected is not verified.' },
  { id: 'review', number: 4, title: 'Review coverage', href: '/nuclear-compliance', action: 'Qualify and review mappings',
    plain: 'Bind evidence to exact requirements and objectives, then record an independent reviewer decision. Verified is not accepted.' },
  { id: 'export', number: 5, title: 'Export', href: '/nuclear-compliance', action: 'Export scoped package',
    plain: 'Export the selected scope with evidence references, integrity checks, review decisions and explicit gaps. No score is added that the records do not support.' },
];

export const EVIDENCE_ROUTES: EvidenceRouteMeta[] = [
  { path: '/evidence', title: 'Evidence orientation', access: 'public',
    purpose: 'Explain the confidential workflow and supported collection methods before sign-in.',
    reads: 'Nothing private. Static explanations and labeled illustrative samples only.',
    storage: 'No records are created on this page.',
    permission: 'None. Private counts, filenames and tenant names are never shown here.',
    next: { label: 'Open private workspace', href: '/evidence/workspace' } },
  { path: '/evidence/workspace', title: 'Private evidence workspace', access: 'signed-in',
    purpose: 'Run the five-step path for one authorized project: scope, collect, verify, review coverage, export.',
    reads: 'Your authorized projects (/api/projects) and retained artifacts for the selected project (/api/cmmc-hub/evidence/artifacts).',
    storage: 'Private evidence object storage and the CMMC evidence registry, bound to the owning account and project.',
    permission: 'Signed-in session. The server checks project ownership or delegation on every list and count.',
    next: { label: 'Choose a scope', href: '/dashboard' } },
  { path: '/dashboard', title: 'Projects and assessment scope', access: 'signed-in', step: 'scope',
    purpose: 'Select an authorized project and assessment, create an assessment boundary, and inspect project sources.',
    reads: 'Authorized projects, assessment boundaries and evidence posture (/api/otcomply/intelligence/posture).',
    storage: 'Scope preference is kept in this browser per signed-in account; it is a preference, never authorization.',
    permission: 'Signed-in session; project ownership or delegation for evidence views.',
    next: { label: 'Collect evidence', href: '/evidence-collection-center' } },
  { path: '/evidence-collection-center', title: 'Collection directory', access: 'signed-in', step: 'collect',
    purpose: 'Upload documents, import signed receipts and reach supported collectors.',
    reads: 'Your retained documents and receipts once signed in.',
    storage: 'Private evidence object storage with SHA-256 digest, owner and project binding.',
    permission: 'Page is public for orientation; intake, listing and download require sign-in.',
    next: { label: 'Verify digests', href: '/project-governance' } },
  { path: '/collect', title: 'Cybersecurity sources', access: 'signed-in', step: 'collect',
    purpose: 'Inspect artifacts collected from identified cybersecurity sources for one project.',
    reads: 'Scoped cybersecurity source records for the selected project.',
    storage: 'Project-bound evidence records.',
    permission: 'Signed-in session with project access.',
    next: { label: 'Verify digests', href: '/project-governance' } },
  { path: '/project-governance', title: 'Verify and provenance', access: 'signed-in', step: 'verify',
    purpose: 'Re-check stored bytes against recorded digests and review provenance chains.',
    reads: 'Project files, digests and provenance records.',
    storage: 'Unchanged. Verification reads retained bytes; it does not modify evidence.',
    permission: 'Signed-in session with project access.',
    next: { label: 'Review coverage', href: '/nuclear-compliance' } },
  { path: '/nuclear-compliance', title: 'Qualification and review', access: 'signed-in', step: 'review',
    purpose: 'Bind evidence to exact requirements, propose mappings and record independent reviewer decisions.',
    reads: 'Assessment boundaries, evidence proposals and reviewer decisions.',
    storage: 'Compliance foundation records tied to the project and assessment.',
    permission: 'Signed-in session; reviewers cannot accept their own proposals.',
    next: { label: 'Export package', href: '/nuclear-compliance' } },
  { path: '/evidence-hub', title: 'Framework catalogue exports', access: 'signed-in',
    purpose: 'Download framework reference workbooks and catalogue mapping status.',
    reads: 'Static framework catalogues and their mapping status. Not your collected evidence.',
    storage: 'Generated on request; nothing is retained.',
    permission: 'Signed-in session; some catalogues require an administrator.',
    next: { label: 'Open private workspace', href: '/evidence/workspace' } },
  { path: '/platform-readiness', title: 'Platform readiness guidance', access: 'public',
    purpose: 'Explain what evidence the platform operator must supply for a named deployment boundary, separate from customer records.',
    reads: 'Static guidance derived from the maintained CMMC Level 2 practice catalogue.',
    storage: 'No records are created on this page.',
    permission: 'None. No customer evidence is shown.',
    next: { label: 'Open private workspace', href: '/evidence/workspace' } },
  { path: '/cmmc-l2', title: 'CMMC collection workspace', access: 'signed-in', step: 'collect',
    purpose: 'Gather practice-specific artifacts without turning collection status into a compliance determination.',
    reads: 'Maintained Level 2 practice catalogue; your artifacts once signed in.',
    storage: 'CMMC evidence registry in private object storage.',
    permission: 'Catalogue is public; artifacts require sign-in and ownership.',
    next: { label: 'Review coverage', href: '/nuclear-compliance' } },
  { path: '/cmmc-monitor', title: 'CMMC monitor', access: 'public',
    purpose: 'Compatibility destination for Guardian QS posture links.',
    reads: 'Catalogue mapping status; scoped data only after sign-in.',
    storage: 'No records are created on this page.',
    permission: 'Scoped data requires sign-in.',
    next: { label: 'Open private workspace', href: '/evidence/workspace' } },
  { path: '/packages', title: 'Evidence packages', access: 'public',
    purpose: 'Describe the canonical evidence package format linked from Guardian QS.',
    reads: 'Static package descriptions.',
    storage: 'No records are created on this page.',
    permission: 'None.',
    next: { label: 'Export from workspace', href: '/evidence/workspace' } },
];

export function routeMeta(path: string): EvidenceRouteMeta | undefined {
  return EVIDENCE_ROUTES.find(r => r.path === path);
}

export type CollectionSupport = 'supported' | 'manual' | 'unavailable';

export interface CollectionMethod {
  id: string;
  name: string;
  support: CollectionSupport;
  source: string;
  how: string;
  href?: string;
}

/** Explicit methods. "Unavailable" entries name the precise gap and the manual alternative. */
export const COLLECTION_METHODS: CollectionMethod[] = [
  { id: 'upload', name: 'Document and screenshot upload', support: 'supported', source: 'Files you select in this browser',
    how: 'Presigned upload into private storage, then finalized with a SHA-256 digest and project binding.', href: '/evidence-collection-center' },
  { id: 'receipt', name: 'Signed receipt import', support: 'supported', source: 'Signed receipts from Guardian tools you operate',
    how: 'Native signed-receipt intake verifies the signature before retaining the bytes.', href: '/evidence-collection-center' },
  { id: 'host', name: 'Project host collector', support: 'supported', source: 'The host you explicitly authorize for this project',
    how: 'Runs only on request from the project view; selecting a project never runs it.', href: '/dashboard' },
  { id: 'practice', name: 'Practice-specific artifacts', support: 'supported', source: 'CMMC Level 2 practice workspace',
    how: 'Attach artifacts to a practice; mappings remain suggestions until reviewed.', href: '/cmmc-l2' },
  { id: 'interview', name: 'Interview and observation notes', support: 'manual', source: 'Assessor or reviewer notes',
    how: 'Upload signed notes as documents; record method (examine, interview, test) in the description.', href: '/evidence-collection-center' },
  { id: 'physical', name: 'Physical protection evidence', support: 'manual', source: 'Facility records, visitor logs, photos',
    how: 'No automated source. Upload records manually; physical inspection remains pending until performed.', href: '/evidence-collection-center' },
  { id: 'cloud', name: 'Cloud provider configuration export', support: 'unavailable', source: 'Provider consoles and APIs',
    how: 'No connector is installed. Export provider reports yourself and upload them as documents.' },
  { id: 'network', name: 'Active network scanning', support: 'unavailable', source: 'Customer networks',
    how: 'Out of scope. Upload scanner reports produced under your own authorization.' },
];

export interface ReadinessArea {
  id: string;
  area: string;
  families: string[];
  artifacts: string;
  method: string;
  responsibility: 'Platform operator' | 'Customer' | 'Shared';
  freshness: string;
}

/** Platform readiness areas. Family codes refer to the maintained Level 2 catalogue. */
export const READINESS_AREAS: ReadinessArea[] = [
  { id: 'identity', area: 'Identity and access', families: ['AC', 'IA'], responsibility: 'Shared',
    artifacts: 'Account inventory, role assignments, MFA configuration, access review records.',
    method: 'Examine configuration; interview administrators; test a denied cross-owner read.', freshness: 'Quarterly review' },
  { id: 'isolation', area: 'Tenant isolation', families: ['AC', 'SC'], responsibility: 'Platform operator',
    artifacts: 'Authorization design, ownership checks on list/count/detail/download, isolation test results.',
    method: 'Test with isolated fixture accounts; examine authorization code review.', freshness: 'Every release' },
  { id: 'crypto', area: 'Cryptography and key custody', families: ['SC'], responsibility: 'Shared',
    artifacts: 'Key inventory, custody procedure, FIPS-validated module evidence where claimed.',
    method: 'Examine certificates and module references; interview key custodians.', freshness: 'Annual and on rotation' },
  { id: 'audit', area: 'Audit integrity and retention', families: ['AU'], responsibility: 'Platform operator',
    artifacts: 'Audit log configuration, tamper-evidence chain checks, approved retention schedule.',
    method: 'Test chain verification; examine retention settings against the approved schedule.', freshness: 'Monthly' },
  { id: 'time', area: 'Time synchronization', families: ['AU'], responsibility: 'Platform operator',
    artifacts: 'Authoritative time source configuration and drift monitoring.',
    method: 'Examine configuration; test timestamp agreement.', freshness: 'Quarterly' },
  { id: 'backup', area: 'Backup and recovery', families: ['MP', 'SC'], responsibility: 'Shared',
    artifacts: 'Backup schedule, restore test records, recovery objectives.',
    method: 'Examine restore test evidence; interview operators.', freshness: 'Per restore test' },
  { id: 'incident', area: 'Incident handling', families: ['IR'], responsibility: 'Shared',
    artifacts: 'Incident response plan, exercise records, reporting contacts.',
    method: 'Examine plan; interview responders; review exercise results.', freshness: 'Annual exercise' },
  { id: 'change', area: 'Secure development and change control', families: ['CM', 'SI'], responsibility: 'Platform operator',
    artifacts: 'Baseline configurations, change approvals, code review records.',
    method: 'Examine change records against deployed versions.', freshness: 'Every release' },
  { id: 'vuln', area: 'Vulnerability management', families: ['RA', 'SI'], responsibility: 'Shared',
    artifacts: 'Scan reports, remediation tracking, dependency advisories.',
    method: 'Examine reports; test that critical findings have dated remediation.', freshness: 'Monthly' },
  { id: 'hosting', area: 'Hosting and provider responsibilities', families: ['PE', 'SC'], responsibility: 'Shared',
    artifacts: 'Provider authorization letters, customer responsibility matrix, deployment boundary diagram.',
    method: 'Examine provider documentation for the named boundary only.', freshness: 'On provider change' },
  { id: 'people', area: 'Personnel, awareness and remaining domains', families: ['AT', 'PS', 'MA', 'CA'], responsibility: 'Customer',
    artifacts: 'Training records, screening records, maintenance logs, assessment plans.',
    method: 'Examine records; interview personnel.', freshness: 'Annual' },
];

/** Count presentation that never invents zero. */
export type CountState =
  | { kind: 'signed-out' }
  | { kind: 'no-scope' }
  | { kind: 'loading' }
  | { kind: 'denied' }
  | { kind: 'unavailable'; message: string }
  | { kind: 'value'; value: number };

export function countState(opts: {
  signedIn: boolean; scoped: boolean; isLoading: boolean; error: unknown; value: number | undefined;
}): CountState {
  if (!opts.signedIn) return { kind: 'signed-out' };
  if (!opts.scoped) return { kind: 'no-scope' };
  if (opts.isLoading) return { kind: 'loading' };
  if (opts.error) {
    const message = opts.error instanceof Error ? opts.error.message : 'Unavailable';
    if (/403|forbidden|access|denied/i.test(message)) return { kind: 'denied' };
    return { kind: 'unavailable', message };
  }
  if (typeof opts.value !== 'number' || !Number.isFinite(opts.value)) return { kind: 'unavailable', message: 'The service did not report this count.' };
  return { kind: 'value', value: opts.value };
}

export function countLabel(state: CountState): string {
  switch (state.kind) {
    case 'signed-out': return 'Sign in';
    case 'no-scope': return 'No scope';
    case 'loading': return 'Loading';
    case 'denied': return 'No access';
    case 'unavailable': return 'Unavailable';
    case 'value': return state.value.toLocaleString();
  }
}

/** Hub /status results: distinguish auth, denial and failure instead of masking them. */
export type HubStatusResult<T> =
  | { kind: 'ok'; data: T }
  | { kind: 'signed-out' }
  | { kind: 'denied' }
  | { kind: 'error'; message: string };

export function classifyHubStatus<T>(status: number, data?: T): HubStatusResult<T> {
  if (status === 401) return { kind: 'signed-out' };
  if (status === 403) return { kind: 'denied' };
  if (status >= 200 && status < 300 && data) return { kind: 'ok', data };
  return { kind: 'error', message: `Status request failed (HTTP ${status})` };
}
