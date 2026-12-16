declare namespace CyberOverwatch {
  type ObservationStatus =
    | 'observed'
    | 'partial'
    | 'unknown'
    | 'unsupported'
    | 'denied'
    | 'unavailable';

  interface CatalogSkill {
    readonly id: string;
    readonly category: 'host' | 'defense';
    readonly access: 'read_only' | 'execution';
    readonly description: string;
    readonly platforms: readonly string[];
    readonly executionStatus: 'available' | 'unavailable';
  }

  interface Catalog {
    readonly schemaVersion: 'gp-overwatch-catalog/v1';
    readonly version: 1;
    readonly integrations: readonly ['desktop', 'spiderclaw'];
    readonly skills: readonly CatalogSkill[];
    readonly checksumAlgorithm: 'sha256';
    readonly checksum: string;
  }

  interface ReadOnlyCommand {
    readonly file: string;
    readonly args: readonly string[];
  }

  interface RunnerLimits {
    readonly timeoutMs: number;
    readonly maxStdoutBytes: number;
    readonly maxStderrBytes: number;
  }

  interface RunnerResult {
    readonly stdout?: string;
    readonly stderr?: string;
    readonly exitCode?: number | null;
    readonly signal?: string | null;
    readonly timedOut?: boolean;
    readonly stdoutTruncated?: boolean;
    readonly stderrTruncated?: boolean;
    readonly error?: string;
  }

  type Runner = (
    command: ReadOnlyCommand,
    limits: RunnerLimits,
  ) => RunnerResult | Promise<RunnerResult>;

  interface ExecuteOptions {
    /** Defaults to the current Node platform; macOS can also be written as "macos". */
    readonly platform?: string;
    /** Test/platform adapter. Receives only a fixed executable and argv, never a shell string. */
    readonly runner?: Runner;
    /** Clamped to 10 seconds. */
    readonly timeoutMs?: number;
    /** Clamped to 256 KiB. */
    readonly maxStdoutBytes?: number;
  }

  interface ProcessRecord {
    readonly pid: number;
    readonly parentPid: number;
    readonly uid: number | string;
    readonly command: string;
    readonly platform: string;
  }

  interface ListenerRecord {
    readonly protocol: 'tcp';
    readonly state: 'LISTEN';
    readonly host: string;
    readonly port: number;
    readonly pid: number | null;
    readonly process: string | null;
    readonly user?: string;
  }

  interface Observation {
    readonly skillId: string;
    readonly platform?: string;
    readonly status: ObservationStatus;
    readonly reason?: string;
    readonly processes?: readonly ProcessRecord[];
    readonly listeners?: readonly ListenerRecord[];
    readonly posture?: 'unknown';
    readonly components?: Readonly<Record<string, {
      readonly status: 'observed' | 'unknown';
      readonly value: 'enabled' | 'disabled' | 'unknown';
      readonly reason?: string;
    }>>;
    readonly executionStatus?: 'unavailable';
  }

  interface EvidenceRecord {
    readonly status: 'verified' | 'missing' | 'failed' | 'stale' | 'unsupported' | 'unknown';
    readonly evidenceId?: string;
  }

  interface ReadinessContext {
    readonly evidence?: Readonly<Record<string, EvidenceRecord | boolean | undefined>>;
    readonly [key: string]: unknown;
  }

  interface Readiness {
    readonly status: 'NOT_READY';
    readonly ready: false;
    readonly dimensions: Readonly<Record<string, {
      readonly status: string;
      readonly evidenceId: string | null;
      readonly reason?: string;
    }>>;
    readonly reasons: readonly string[];
    readonly note: string;
  }

  interface SelectedService {
    readonly id: string;
    readonly role: string;
    /** Must be an actual configured bind address; no default/assumption is made. */
    readonly host: string;
    /** Must be an actual configured TCP port; no default/assumption is made. */
    readonly port: number;
    readonly tls?: boolean;
  }

  interface ObservedListener {
    readonly protocol: 'tcp';
    readonly state: 'LISTEN';
    readonly host: string;
    readonly port: number;
    readonly pid?: number | null;
    readonly role?: string;
    readonly serviceId?: string;
  }

  interface ListenerConflict {
    readonly status: 'conflict' | 'uncertain';
    readonly port: number;
    readonly protocol: 'tcp';
    readonly addressRelation: 'overlap' | 'uncertain';
    readonly tlsDoesNotAvoidBindCollision: boolean;
    readonly services: readonly {
      readonly id: string;
      readonly role: string;
      readonly host: string;
      readonly source: 'observed' | 'selected';
    }[];
  }

  interface ConflictAssessment {
    readonly status: 'conflicts' | 'uncertain' | 'clear';
    readonly conflicts: readonly ListenerConflict[];
    readonly observationStatus: string;
    readonly hostSafety: 'not_assumed';
    readonly note: string;
  }

  const CATALOG: Catalog;
  type HubSignal = 'not-checked' | 'not-applicable' | 'passed' | 'failed' | 'unknown';
  interface HubHealthObservation {
    status: 'observed' | 'blocked' | 'failed' | 'unknown';
    reason: string;
    checkedAt: string;
    signals: Record<'dns' | 'connection' | 'tls' | 'health', HubSignal>;
    httpStatus?: number;
  }
  function checkConfiguredHub(apiBase: string): Promise<HubHealthObservation>;
  function checksumCatalog(catalog: unknown): string;
  function verifyCatalogIntegrity(catalog?: unknown): boolean;
  function executeReadOnlySkill(id: string, options?: ExecuteOptions): Promise<Observation>;
  function evaluateListenerConflicts(
    observed: Observation | readonly ObservedListener[] | { readonly status?: string; readonly listeners: readonly ObservedListener[] },
    selectedServices?: readonly SelectedService[],
  ): ConflictAssessment;
  function getResponseReadiness(context?: ReadinessContext): Readiness;
}

export = CyberOverwatch;