type ObservationStatus =
  | "observed"
  | "partial"
  | "unknown"
  | "unsupported"
  | "denied"
  | "unavailable";

type CatalogSkill = {
  id: string;
  category: "host" | "defense";
  access: "read_only" | "execution";
  description: string;
  platforms: string[];
  executionStatus: "available" | "unavailable";
};

type Catalog = {
  schemaVersion: "gp-overwatch-catalog/v1";
  version: 1;
  integrations: ["desktop", "spiderclaw"];
  skills: CatalogSkill[];
  checksumAlgorithm: "sha256";
  checksum: string;
};

type ProcessRecord = {
  pid: number;
  parentPid: number;
  uid: number | string;
  command: string;
  platform: string;
};

type ListenerRecord = {
  protocol: "tcp";
  state: "LISTEN";
  host: string;
  port: number;
  pid: number | null;
  process: string | null;
  user?: string;
};

type Observation = {
  skillId: string;
  platform?: string;
  status: ObservationStatus;
  reason?: string;
  processes?: ProcessRecord[];
  listeners?: ListenerRecord[];
  posture?: "unknown";
  components?: Record<string, {
    status: "observed" | "unknown";
    value: "enabled" | "disabled" | "unknown";
    reason?: string;
  }>;
  executionStatus?: "unavailable";
};

type Readiness = {
  status: "NOT_READY";
  ready: false;
  dimensions: Record<string, { status: string; evidenceId: string | null; reason?: string }>;
  reasons: string[];
  note: string;
};

type ConflictAssessment = {
  status: "conflicts" | "uncertain" | "clear";
  conflicts: Array<{
    status: "conflict" | "uncertain";
    port: number;
    protocol: "tcp";
    addressRelation: "overlap" | "uncertain";
    tlsDoesNotAvoidBindCollision: boolean;
    services: Array<{ id: string; role: string; host: string; source: "observed" | "selected" }>;
  }>;
  observationStatus: string;
  hostSafety: "not_assumed";
  note: string;
};

type CyberOverwatchApi = {
  checkConfiguredHub: typeof import("@workspace/cyber-overwatch").checkConfiguredHub;
  CATALOG: unknown;
  checksumCatalog(catalog: unknown): string;
  verifyCatalogIntegrity(catalog?: unknown): boolean;
  executeReadOnlySkill(
    id: string,
    options?: { platform?: string; timeoutMs?: number; maxStdoutBytes?: number },
  ): Promise<unknown>;
  evaluateListenerConflicts(observed: unknown, selectedServices?: unknown[]): ConflictAssessment;
  getResponseReadiness(context?: unknown): Readiness;
};

export type OverwatchObservationSummary = {
  skillId: string;
  platform?: string;
  status: ObservationStatus;
  reason?: string;
  processes?: ProcessRecord[];
  listeners?: ListenerRecord[];
  components?: Observation["components"];
};

export type ChangeRecord = {
  type: "new-process" | "new-listener" | "process-ended" | "listener-ended";
  summary: string;
};

export type WatchStatus = {
  enabled: boolean;
  status: "disabled" | "waiting" | "observed" | "partial" | "unknown";
  lastRunAt: string | null;
  stale: boolean;
  baselineEstablished: boolean;
  observations: OverwatchObservationSummary[];
  changes: ChangeRecord[];
  reason?: string;
};

export type OverwatchSnapshot = {
  catalog: Catalog;
  catalogHash: string;
  observations: OverwatchObservationSummary[];
  readiness: Readiness;
  listenerConflicts: ConflictAssessment;
  observedAt: string;
};

type TimerFunctions = {
  setIntervalFn?: typeof setInterval;
  clearIntervalFn?: typeof clearInterval;
  now?: () => number;
};

type OverwatchServiceOptions = TimerFunctions & {
  platform: string;
  api?: CyberOverwatchApi;
  executeSkill?: (skillId: string, platform: string) => Promise<unknown>;
  governObservation?: (skillId: string, effect: () => Promise<OverwatchObservationSummary>) => Promise<OverwatchObservationSummary>;
  intervalMs?: number;
  onWatchStatus?: (status: WatchStatus) => void;
};

export function createGenerationCounter() {
  let generation = 0;
  return {
    advance: () => ++generation,
    snapshot: () => generation,
    isCurrent: (candidate: number) => candidate === generation,
  };
}

const READ_ONLY_SKILLS = ["host.processes", "host.listeners", "host.security-posture"] as const;
const CATALOG_MAX_BYTES = 64 * 1024;
const OBSERVATION_MAX_BYTES = 96 * 1024;
const WATCH_INTERVAL_MS = 30_000;
const WATCH_STALE_AFTER_MS = 65_000;
const PROCESS_LIMIT = 160;
const LISTENER_LIMIT = 160;
const TEXT_LIMIT = 240;
const PEER_CATALOG_TIMEOUT_MS = 8_000;
const PEER_CATALOG_RESPONSE_LIMIT_BYTES = 256 * 1024;
const POSTURE_COMPONENTS = ["firewall", "diskEncryption"] as const;
const OBSERVATION_STATUSES = new Set<ObservationStatus>([
  "observed", "partial", "unknown", "unsupported", "denied", "unavailable",
]);

function loadApi(): CyberOverwatchApi {
  return require("./cyber-overwatch.cjs") as CyberOverwatchApi;
}

export function checkConfiguredHub(apiBase: string) {
  return loadApi().checkConfiguredHub(apiBase);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function keysAre(value: Record<string, unknown>, keys: string[]): boolean {
  const actual = Object.keys(value).sort();
  const expected = [...keys].sort();
  return actual.length === expected.length && actual.every((key, index) => key === expected[index]);
}

function boundedString(value: unknown, maximum = TEXT_LIMIT): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, "").slice(0, maximum);
}

function isExactBoundedString(value: unknown, maximum: number): value is string {
  return typeof value === "string" && boundedString(value, maximum) === value;
}

function markIncomplete(result: OverwatchObservationSummary, details: string[]): void {
  if (!details.length) return;
  if (result.status === "observed") result.status = "partial";
  const existingReason = boundedString(result.reason, 250);
  result.reason = [existingReason, ...details].filter(Boolean).join(" ").slice(0, 400);
}

function validateCatalog(value: unknown, api: CyberOverwatchApi): Catalog {
  if (!isRecord(value)
    || !keysAre(value, ["schemaVersion", "version", "integrations", "skills", "checksumAlgorithm", "checksum"])
    || value.schemaVersion !== "gp-overwatch-catalog/v1"
    || value.version !== 1
    || value.checksumAlgorithm !== "sha256"
    || typeof value.checksum !== "string"
    || !/^[a-f0-9]{64}$/.test(value.checksum)
    || !Array.isArray(value.integrations)
    || value.integrations.length !== 2
    || value.integrations[0] !== "desktop"
    || value.integrations[1] !== "spiderclaw"
    || !Array.isArray(value.skills)
    || value.skills.length < 1
    || value.skills.length > 64) {
    throw new Error("Overwatch catalog failed strict schema validation.");
  }

  const skills = value.skills.map((rawSkill, index): CatalogSkill => {
    if (!isRecord(rawSkill)
      || !keysAre(rawSkill, ["id", "category", "access", "description", "platforms", "executionStatus"])
      || typeof rawSkill.id !== "string"
      || !/^[a-z][a-z0-9.-]{1,79}$/.test(rawSkill.id)
      || (rawSkill.category !== "host" && rawSkill.category !== "defense")
      || (rawSkill.access !== "read_only" && rawSkill.access !== "execution")
      || typeof rawSkill.description !== "string"
      || rawSkill.description.length > 500
      || !Array.isArray(rawSkill.platforms)
      || rawSkill.platforms.length > 16
      || !rawSkill.platforms.every((platform) => typeof platform === "string" && platform.length <= 40)
      || (rawSkill.executionStatus !== "available" && rawSkill.executionStatus !== "unavailable")) {
      throw new Error(`Overwatch catalog skill at index ${index} failed strict schema validation.`);
    }
    return {
      id: rawSkill.id,
      category: rawSkill.category,
      access: rawSkill.access,
      description: rawSkill.description,
      platforms: rawSkill.platforms as string[],
      executionStatus: rawSkill.executionStatus,
    };
  });
  if (new Set(skills.map((skill) => skill.id)).size !== skills.length) {
    throw new Error("Overwatch catalog contains duplicate skill IDs.");
  }

  const catalog: Catalog = {
    schemaVersion: "gp-overwatch-catalog/v1",
    version: 1,
    integrations: ["desktop", "spiderclaw"],
    skills,
    checksumAlgorithm: "sha256",
    checksum: value.checksum,
  };
  if (Buffer.byteLength(JSON.stringify(catalog), "utf8") > CATALOG_MAX_BYTES) {
    throw new Error("Overwatch catalog exceeded its byte limit.");
  }
  if (api.verifyCatalogIntegrity(catalog) !== true
    || api.checksumCatalog(catalog) !== catalog.checksum) {
    throw new Error("Overwatch catalog SHA-256 checksum did not verify.");
  }
  return catalog;
}

function normalizeObservation(raw: unknown, expectedSkillId: string, platform: string): OverwatchObservationSummary {
  if (!isRecord(raw)
    || raw.skillId !== expectedSkillId
    || typeof raw.status !== "string"
    || !OBSERVATION_STATUSES.has(raw.status as ObservationStatus)) {
    throw new Error(`Read-only observation ${expectedSkillId} returned an invalid result.`);
  }
  const result: OverwatchObservationSummary = {
    skillId: expectedSkillId,
    platform: boundedString(raw.platform, 40) ?? platform,
    status: raw.status as ObservationStatus,
    reason: boundedString(raw.reason, 400),
  };
  if (expectedSkillId === "host.processes") {
    if (!Array.isArray(raw.processes)) throw new Error("Process observation omitted its bounded records.");
    const processes: ProcessRecord[] = [];
    let invalidCount = 0;
    for (const entry of raw.processes) {
      if (!isRecord(entry)
        || !Number.isSafeInteger(entry.pid)
        || !Number.isSafeInteger(entry.parentPid)
        || !(typeof entry.uid === "number" || typeof entry.uid === "string")
        || !Number.isSafeInteger(entry.uid) && typeof entry.uid !== "string"
        || typeof entry.uid === "string" && !isExactBoundedString(entry.uid, 64)
        || !isExactBoundedString(entry.command, 160)
        || !isExactBoundedString(entry.platform, 40)) {
        invalidCount += 1;
        continue;
      }
      if (processes.length >= PROCESS_LIMIT) continue;
      processes.push({
        pid: entry.pid as number,
        parentPid: entry.parentPid as number,
        uid: typeof entry.uid === "number" ? entry.uid : boundedString(entry.uid, 64) ?? "",
        command: boundedString(entry.command, 160) ?? "",
        platform: boundedString(entry.platform, 40) ?? platform,
      });
    }
    result.processes = processes;
    const incompleteReasons: string[] = [];
    if (raw.processes.length > PROCESS_LIMIT) {
      incompleteReasons.push(`Process inventory contains ${raw.processes.length} rows; only ${PROCESS_LIMIT} valid records are retained.`);
    }
    if (invalidCount) incompleteReasons.push(`${invalidCount} invalid process row(s) were discarded.`);
    markIncomplete(result, incompleteReasons);
  } else if (expectedSkillId === "host.listeners") {
    if (!Array.isArray(raw.listeners)) throw new Error("Listener observation omitted its bounded records.");
    const listeners: ListenerRecord[] = [];
    let invalidCount = 0;
    for (const entry of raw.listeners) {
      if (!isRecord(entry)
        || entry.protocol !== "tcp"
        || entry.state !== "LISTEN"
        || typeof entry.host !== "string"
        || !Number.isSafeInteger(entry.port)
        || (entry.port as number) < 1
        || (entry.port as number) > 65535
        || (entry.pid !== null && !Number.isSafeInteger(entry.pid))
        || (entry.process !== null && typeof entry.process !== "string")
        || !isExactBoundedString(entry.host, 100)
        || entry.process !== null && !isExactBoundedString(entry.process, 100)
        || (Object.hasOwn(entry, "user") && !isExactBoundedString(entry.user, 64))) {
        invalidCount += 1;
        continue;
      }
      if (listeners.length >= LISTENER_LIMIT) continue;
      listeners.push({
        protocol: "tcp",
        state: "LISTEN",
        host: boundedString(entry.host, 100) ?? "",
        port: entry.port as number,
        pid: entry.pid as number | null,
        process: entry.process === null ? null : boundedString(entry.process, 100) ?? "",
        ...(typeof entry.user === "string" ? { user: boundedString(entry.user, 64) } : {}),
      });
    }
    result.listeners = listeners;
    const incompleteReasons: string[] = [];
    if (raw.listeners.length > LISTENER_LIMIT) {
      incompleteReasons.push(`Listener inventory contains ${raw.listeners.length} rows; only ${LISTENER_LIMIT} valid records are retained.`);
    }
    if (invalidCount) incompleteReasons.push(`${invalidCount} invalid listener row(s) were discarded.`);
    markIncomplete(result, incompleteReasons);
  } else if (expectedSkillId === "host.security-posture") {
    if (!isRecord(raw.components)) throw new Error("Security-posture observation omitted its component statuses.");
    result.components = {};
    for (const component of POSTURE_COMPONENTS) {
      const value = raw.components[component];
      if (!isRecord(value)
        || (value.status !== "observed" && value.status !== "unknown")
        || (value.value !== "enabled" && value.value !== "disabled" && value.value !== "unknown")) {
        throw new Error("Security-posture observation contained an invalid component.");
      }
      result.components[component] = {
        status: value.status,
        value: value.value,
        reason: boundedString(value.reason, 250),
      };
    }
  }
  if (Buffer.byteLength(JSON.stringify(result), "utf8") > OBSERVATION_MAX_BYTES) {
    throw new Error(`Read-only observation ${expectedSkillId} exceeded its byte limit.`);
  }
  return result;
}

function getChanges(
  before: OverwatchObservationSummary[],
  after: OverwatchObservationSummary[],
): ChangeRecord[] {
  const changes: ChangeRecord[] = [];
  const previousProcessObservation = before.find((item) => item.skillId === "host.processes");
  const currentProcessObservation = after.find((item) => item.skillId === "host.processes");
  const previousProcesses = new Map(((previousProcessObservation?.status === "observed"
    ? previousProcessObservation.processes : []) ?? [])
    .map((item) => [`${item.pid}:${item.command}`, item]));
  const currentProcesses = new Map(((currentProcessObservation?.status === "observed"
    ? currentProcessObservation.processes : []) ?? [])
    .map((item) => [`${item.pid}:${item.command}`, item]));
  if (previousProcessObservation?.status === "observed" && currentProcessObservation?.status === "observed") {
    for (const [key, item] of currentProcesses) {
      if (!previousProcesses.has(key)) {
        changes.push({ type: "new-process", summary: `Process ${item.command} (PID ${item.pid}) appeared since the baseline.` });
      }
    }
    for (const [key, item] of previousProcesses) {
      if (!currentProcesses.has(key)) {
        changes.push({ type: "process-ended", summary: `Process ${item.command} (PID ${item.pid}) is no longer observed.` });
      }
    }
  }

  const listenerKey = (item: ListenerRecord) => `${item.protocol}:${item.host}:${item.port}:${item.pid ?? ""}:${item.process ?? ""}`;
  const previousListenerObservation = before.find((item) => item.skillId === "host.listeners");
  const currentListenerObservation = after.find((item) => item.skillId === "host.listeners");
  const previousListeners = new Map(((previousListenerObservation?.status === "observed"
    ? previousListenerObservation.listeners : []) ?? [])
    .map((item) => [listenerKey(item), item]));
  const currentListeners = new Map(((currentListenerObservation?.status === "observed"
    ? currentListenerObservation.listeners : []) ?? [])
    .map((item) => [listenerKey(item), item]));
  if (previousListenerObservation?.status === "observed" && currentListenerObservation?.status === "observed") {
    for (const [key, item] of currentListeners) {
      if (!previousListeners.has(key)) {
        changes.push({ type: "new-listener", summary: `TCP listener ${item.host}:${item.port} (${item.process ?? "process unknown"}) appeared since the baseline.` });
      }
    }
    for (const [key, item] of previousListeners) {
      if (!currentListeners.has(key)) {
        changes.push({ type: "listener-ended", summary: `TCP listener ${item.host}:${item.port} (${item.process ?? "process unknown"}) is no longer observed.` });
      }
    }
  }
  return changes.slice(0, 100);
}

export function createOverwatchService(options: OverwatchServiceOptions) {
  const now = options.now ?? Date.now;
  const intervalMs = Math.max(1_000, Math.min(options.intervalMs ?? WATCH_INTERVAL_MS, WATCH_INTERVAL_MS));
  const setIntervalFn = options.setIntervalFn ?? setInterval;
  const clearIntervalFn = options.clearIntervalFn ?? clearInterval;
  let catalogCache: Catalog | undefined;
  let timer: ReturnType<typeof setInterval> | undefined;
  let watchGeneration = 0;
  let baselineGeneration = 0;
  let inFlight = false;
  let scanInProgress = false;
  let lastRunMs: number | null = null;
  let baseline: OverwatchObservationSummary[] | null = null;
  let latestObservations: OverwatchObservationSummary[] = [];
  let latestChanges: ChangeRecord[] = [];
  let latestRunStatus: WatchStatus["status"] = "waiting";
  let latestReason: string | undefined;
  let enabled = false;

  function api(): CyberOverwatchApi {
    return options.api ?? loadApi();
  }

  function getCatalog(): Catalog {
    if (catalogCache) return catalogCache;
    catalogCache = validateCatalog(api().CATALOG, api());
    return catalogCache;
  }

  function comparePeerCatalog(value: unknown): {
    peerCatalog: Catalog;
    localHash: string;
    peerHash: string;
    parity: boolean;
    note: string;
  } {
    const localCatalog = getCatalog();
    const peerCatalog = validateCatalog(value, api());
    const localHash = api().checksumCatalog(localCatalog);
    const peerHash = api().checksumCatalog(peerCatalog);
    return {
      peerCatalog,
      localHash,
      peerHash,
      parity: localHash === peerHash,
      note: "SHA-256 catalog checksum comparison only; it does not prove a signature, peer identity, freshness, authority, or security.",
    };
  }

  function assertReadOnlySkill(skillId: unknown): asserts skillId is typeof READ_ONLY_SKILLS[number] {
    if (typeof skillId !== "string" || !READ_ONLY_SKILLS.includes(skillId as typeof READ_ONLY_SKILLS[number])) {
      throw new Error("Only the three fixed host read-only observation skills are available here.");
    }
    const skill = getCatalog().skills.find((item) => item.id === skillId);
    if (!skill || skill.category !== "host" || skill.access !== "read_only"
      || skill.executionStatus !== "available" || !skill.platforms.includes(options.platform)) {
      throw new Error(`The read-only observation ${skillId} is unavailable on this platform.`);
    }
  }

  async function executeSkillUnlocked(skillId: unknown): Promise<OverwatchObservationSummary> {
    assertReadOnlySkill(skillId);
    const observe = async () => {
    const raw = options.executeSkill
      ? await options.executeSkill(skillId, options.platform)
      : await api().executeReadOnlySkill(skillId, {
        platform: options.platform,
        timeoutMs: 5_000,
        maxStdoutBytes: 96 * 1024,
      });
    return normalizeObservation(raw, skillId, options.platform);
    };
    return options.governObservation ? options.governObservation(skillId, observe) : observe();
  }

  async function executeReadOnlySkill(skillId: unknown): Promise<OverwatchObservationSummary> {
    if (scanInProgress) throw new Error("A local observation run is already in progress; no overlapping skill was started.");
    scanInProgress = true;
    try {
      return await executeSkillUnlocked(skillId);
    } finally {
      scanInProgress = false;
    }
  }

  async function scanLocal(continueScan: () => boolean = () => true): Promise<OverwatchSnapshot> {
    if (scanInProgress) throw new Error("A local observation run is already in progress; no overlapping scan was started.");
    scanInProgress = true;
    try {
      const catalog = getCatalog();
      const observations: OverwatchObservationSummary[] = [];
      for (const skillId of READ_ONLY_SKILLS) {
        if (!continueScan()) throw new Error("The local observation run was stopped.");
        const skill = catalog.skills.find((item) => item.id === skillId);
        if (!skill || skill.category !== "host" || skill.access !== "read_only"
          || skill.executionStatus !== "available" || !skill.platforms.includes(options.platform)) {
          observations.push({
            skillId,
            platform: options.platform,
            status: "unsupported",
            reason: `The ${skillId} observation is not available on ${options.platform}.`,
          });
          continue;
        }
        try {
          observations.push(await executeSkillUnlocked(skillId));
        } catch (error) {
          if (!continueScan()) throw error;
          observations.push({
            skillId,
            platform: options.platform,
            status: "unknown",
            reason: error instanceof Error ? error.message.slice(0, 300) : "Read-only observation failed.",
          });
        }
      }
      const apiRef = api();
      const readiness = apiRef.getResponseReadiness({ evidence: {} });
      const listenerObservation = observations.find((item) => item.skillId === "host.listeners");
      const listenerConflicts = apiRef.evaluateListenerConflicts(
        listenerObservation ?? { status: "unknown", listeners: [] },
        [],
      );
      return {
        catalog,
        catalogHash: apiRef.checksumCatalog(catalog),
        observations,
        readiness,
        listenerConflicts,
        observedAt: new Date(now()).toISOString(),
      };
    } finally {
      scanInProgress = false;
    }
  }

  function getWatchStatus(): WatchStatus {
    const stale = enabled && (lastRunMs === null || now() - lastRunMs > WATCH_STALE_AFTER_MS);
    return {
      enabled,
      status: enabled && stale ? "unknown" : latestRunStatus,
      lastRunAt: lastRunMs === null ? null : new Date(lastRunMs).toISOString(),
      stale,
      baselineEstablished: Boolean(baseline?.length),
      observations: stale ? [] : latestObservations,
      changes: stale ? [] : latestChanges,
      reason: stale
        ? `${latestReason || "Latest local observation is stale or still running."} No healthy state is implied.`
        : latestReason,
    };
  }

  function publish(): void {
    options.onWatchStatus?.(getWatchStatus());
  }

  async function runWatchSample(generation: number): Promise<void> {
    if (!enabled || generation !== watchGeneration || inFlight || scanInProgress) return;
    inFlight = true;
    const capturedBaselineGeneration = baselineGeneration;
    try {
      const snapshot = await scanLocal(() =>
        enabled && generation === watchGeneration && capturedBaselineGeneration === baselineGeneration);
      if (!enabled || generation !== watchGeneration || capturedBaselineGeneration !== baselineGeneration) return;
      const allObserved = snapshot.observations.every((item) => item.status === "observed");
      const someObserved = snapshot.observations.some((item) => item.status === "observed" || item.status === "partial");
      if (!baseline) {
        baseline = snapshot.observations.filter((item) =>
          (item.skillId === "host.processes" || item.skillId === "host.listeners") && item.status === "observed");
        latestChanges = [];
        const incomplete = snapshot.observations
          .filter((item) => item.status !== "observed")
          .map((item) => `${item.skillId}: ${item.reason || item.status}`)
          .join("; ");
        latestReason = allObserved
          ? "First successful sample is the baseline; no activity is classified."
          : `Initial baseline is partial or unavailable; failed checks do not imply safety.${incomplete ? ` ${incomplete}` : ""}`.slice(0, 700);
      } else {
        latestChanges = getChanges(baseline, snapshot.observations);
        const baselineIds = new Set(baseline.map((item) => item.skillId));
        baseline = [
          ...baseline,
          ...snapshot.observations.filter((item) =>
            !baselineIds.has(item.skillId)
            && (item.skillId === "host.processes" || item.skillId === "host.listeners")
            && item.status === "observed"),
        ];
        latestReason = latestChanges.length
          ? "Observed differences from the pinned baseline; changes are not attack classifications or permissions."
          : baseline.length
            ? "No process or listener differences observed against established per-check baselines. This is not a security verdict."
            : "No complete process/listener baseline is available; failed checks do not imply safety.";
      }
      latestObservations = snapshot.observations;
      latestRunStatus = allObserved ? "observed" : someObserved ? "partial" : "unknown";
      lastRunMs = now();
    } catch (error) {
      if (!enabled || generation !== watchGeneration || capturedBaselineGeneration !== baselineGeneration) return;
      latestRunStatus = "unknown";
      latestReason = error instanceof Error ? error.message.slice(0, 300) : "A read-only observation failed.";
      latestObservations = [];
      latestChanges = [];
      lastRunMs = now();
    } finally {
      inFlight = false;
      if (enabled && generation === watchGeneration) publish();
    }
  }

  function startWatch(): WatchStatus {
    if (!enabled) {
      enabled = true;
      watchGeneration += 1;
      latestRunStatus = "waiting";
      latestReason = "Waiting for the first local sample. First sample establishes a baseline only.";
      const generation = watchGeneration;
      void runWatchSample(generation);
      timer = setIntervalFn(() => { void runWatchSample(generation); }, intervalMs);
    }
    publish();
    return getWatchStatus();
  }

  function stopWatch(): WatchStatus {
    if (timer !== undefined) clearIntervalFn(timer);
    timer = undefined;
    enabled = false;
    watchGeneration += 1;
    baselineGeneration += 1;
    baseline = null;
    latestObservations = [];
    latestChanges = [];
    lastRunMs = null;
    latestRunStatus = "disabled";
    latestReason = "Passive monitoring is off; its local baseline and observations were cleared.";
    publish();
    return getWatchStatus();
  }

  function clearBaseline(reason = "Local baseline cleared. The next successful sample will establish a new baseline only."): WatchStatus {
    baselineGeneration += 1;
    baseline = null;
    latestObservations = [];
    latestChanges = [];
    lastRunMs = null;
    latestReason = enabled ? reason : "Passive monitoring is off; no baseline or observation is retained.";
    if (enabled) latestRunStatus = "waiting";
    publish();
    return getWatchStatus();
  }

  return {
    getCatalog,
    comparePeerCatalog,
    executeReadOnlySkill,
    scanLocal,
    getWatchStatus,
    startWatch,
    stopWatch,
    clearBaseline,
  };
}

export async function fetchPeerCatalog(
  configuredHubApiBase: string,
  compare: (peer: unknown) => ReturnType<ReturnType<typeof createOverwatchService>["comparePeerCatalog"]>,
  fetchImpl: typeof fetch = fetch,
): Promise<{
  peerCatalog: Catalog;
  localHash: string;
  peerHash: string;
  parity: boolean;
  note: string;
  fetchedAt: string;
}> {
  let base: URL;
  try {
    base = new URL(configuredHubApiBase);
  } catch {
    throw new Error("The configured Guardian Hub API base is invalid.");
  }
  const localHttp = base.protocol === "http:"
    && (base.hostname === "127.0.0.1" || base.hostname === "localhost");
  if ((!localHttp && base.protocol !== "https:")
    || base.username || base.password || base.search || base.hash) {
    throw new Error("The Overwatch catalog can only refresh from the configured HTTPS Hub (or localhost HTTP).");
  }
  const apiPath = base.pathname.replace(/\/+$/, "");
  const target = new URL(`${apiPath}/spiderclaw/native/overwatch/catalog`, base.origin);
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), PEER_CATALOG_TIMEOUT_MS);
  try {
    const response = await fetchImpl(target, {
      method: "GET",
      headers: { Accept: "application/json" },
      redirect: "error",
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Guardian Hub Overwatch catalog returned HTTP ${response.status}.`);
    const declaredBytes = response.headers.get("content-length");
    if (declaredBytes && Number(declaredBytes) > PEER_CATALOG_RESPONSE_LIMIT_BYTES) {
      throw new Error("Guardian Hub Overwatch catalog exceeded the response byte limit.");
    }
    if (!response.body) throw new Error("Guardian Hub Overwatch catalog response has no bounded body.");
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > PEER_CATALOG_RESPONSE_LIMIT_BYTES) {
        await reader.cancel();
        throw new Error("Guardian Hub Overwatch catalog exceeded the response byte limit.");
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    let peer: unknown;
    try {
      peer = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)) as unknown;
    } catch {
      throw new Error("Guardian Hub Overwatch catalog was not valid UTF-8 JSON.");
    }
    const compared = compare(peer);
    return {
      ...compared,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") {
      throw new Error("Guardian Hub Overwatch catalog request timed out.");
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export const OVERWATCH_LIMITS = Object.freeze({
  catalogMaxBytes: CATALOG_MAX_BYTES,
  observationMaxBytes: OBSERVATION_MAX_BYTES,
  watchIntervalMs: WATCH_INTERVAL_MS,
  watchStaleAfterMs: WATCH_STALE_AFTER_MS,
  peerCatalogResponseLimitBytes: PEER_CATALOG_RESPONSE_LIMIT_BYTES,
  peerCatalogTimeoutMs: PEER_CATALOG_TIMEOUT_MS,
});