import crypto from "node:crypto";

export const INSTALLATION_READINESS_SCHEMA = "guardian-posse.installation-readiness.v1";

export const INSTALLATION_READINESS_DOMAINS = [
  "api",
  "postgresql",
  "nucleusEncoder",
  "nucleusDecoder",
  "ollama",
  "model",
  "govRnd",
  "auditStorage",
  "webSurfaces",
] as const;

type InstallationReadinessBaseDomain = typeof INSTALLATION_READINESS_DOMAINS[number];
export type InstallationReadinessDomain = InstallationReadinessBaseDomain | "nativeSecurity";
export interface InstallationReadinessCheck {
  ready: boolean;
  required: boolean;
  detail: string;
  version?: string;
  endpoint?: string;
}

type ReadinessInput = Partial<Record<InstallationReadinessDomain, boolean | Partial<InstallationReadinessCheck>>>;
interface DependencyInput {
  name: string;
  required?: boolean;
  present: boolean;
  version?: string;
  detail?: string;
}

export interface InstallationReadinessConfig {
  readiness?: ReadinessInput;
  dependencies?: DependencyInput[];
  releaseVersion?: string;
  bundleDigest?: string;
  targetArchitecture?: string;
  componentVersions?: Record<string, string>;
  startedAt?: string;
  issuedAt?: string;
  completedAt?: string;
  installer?: string;
}

function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left < right ? -1 : left > right ? 1 : 0)
        .map(([key, child]) => [key, stable(child)]),
    );
  }
  return value;
}

export function canonicalInstallationReadinessPayload(receipt: Record<string, unknown>): string {
  const { receiptHash: _receiptHash, ...payload } = receipt;
  return JSON.stringify(stable(payload));
}

export function digestInstallationReadiness(receipt: Record<string, unknown>): string {
  return crypto.createHash("sha256").update(canonicalInstallationReadinessPayload(receipt)).digest("hex");
}

function normalizeCheck(
  domain: InstallationReadinessDomain,
  input: boolean | Partial<InstallationReadinessCheck> | undefined,
): InstallationReadinessCheck {
  const fallback = domain === "webSurfaces"
    ? "No web-surface result was supplied."
    : `No ${domain} result was supplied.`;
  if (typeof input === "boolean") return { ready: input, required: true, detail: fallback };
  return {
    ready: input?.ready === true,
    required: input?.required !== false,
    detail: typeof input?.detail === "string" ? input.detail : fallback,
    ...(typeof input?.version === "string" ? { version: input.version } : {}),
    ...(typeof input?.endpoint === "string" ? { endpoint: input.endpoint } : {}),
  };
}

/** Builds the portable receipt shared with the offline installation verifier. */
export function buildInstallationReadinessReceipt(
  config: InstallationReadinessConfig,
  predecessorHash: string | null = null,
): Record<string, unknown> {
  const readiness = Object.fromEntries(
    INSTALLATION_READINESS_DOMAINS.map((domain) => [domain, normalizeCheck(domain, config.readiness?.[domain])]),
  ) as Record<InstallationReadinessBaseDomain, InstallationReadinessCheck> & Partial<Record<"nativeSecurity", InstallationReadinessCheck>>;
  const allInOne = config.componentVersions?.deploymentProfile === "all-in-one";
  if (allInOne || config.readiness?.nativeSecurity !== undefined) {
    readiness.nativeSecurity = normalizeCheck("nativeSecurity", config.readiness?.nativeSecurity);
    if (allInOne) readiness.nativeSecurity.required = true;
  }
  const dependencies = (config.dependencies ?? []).map((dependency) => ({
    name: String(dependency.name),
    required: dependency.required !== false,
    present: dependency.present === true,
    ...(dependency.version ? { version: String(dependency.version) } : {}),
    ...(dependency.detail ? { detail: String(dependency.detail) } : {}),
  }));
  const requiredChecks = Object.values(readiness).filter((check) => check.required);
  const dependenciesReady = dependencies.filter((dependency) => dependency.required).every((dependency) => dependency.present);
  const ready = requiredChecks.length > 0 && requiredChecks.every((check) => check.ready) && dependenciesReady;
  const issuedAt = config.issuedAt ?? new Date().toISOString();
  const receipt: Record<string, unknown> = {
    schema: INSTALLATION_READINESS_SCHEMA,
    receiptType: "installation-readiness",
    status: ready ? "READY" : "NOT_READY",
    selfAssessment: {
      classification: ready ? "local-self-assessment-ready" : "local-self-assessment-not-ready",
      statement: ready
        ? "READY means every required local check passed at receipt time; it is not an independent certification."
        : "NOT_READY means installation configuration or one or more required runtime checks is incomplete; do not treat this installation as operational.",
      independentCertification: false,
    },
    integrity: {
      algorithm: "sha256",
      authenticity: "not-authenticated",
      statement: "receiptHash detects accidental or unrecomputed changes only; it is not a signature or proof of issuer identity.",
    },
    release: {
      version: config.releaseVersion ?? "unknown",
      bundleDigest: config.bundleDigest ?? "unavailable",
      targetArchitecture: config.targetArchitecture ?? process.arch,
    },
    targetArchitecture: config.targetArchitecture ?? process.arch,
    componentVersions: stable(config.componentVersions ?? {}),
    dependencies,
    readiness,
    readinessSummary: {
      readyChecks: Object.values(readiness).filter((check) => check.ready).length,
      requiredChecks: requiredChecks.length,
      dependenciesReady,
    },
    timestamps: {
      startedAt: config.startedAt ?? issuedAt,
      issuedAt,
      completedAt: config.completedAt ?? issuedAt,
    },
    predecessorHash,
    installer: config.installer ?? "unknown",
    receiptHash: "",
  };
  receipt.receiptHash = digestInstallationReadiness(receipt);
  return receipt;
}