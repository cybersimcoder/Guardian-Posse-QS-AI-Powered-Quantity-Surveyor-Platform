import manifest from "../data/mint-layer3-release-support-manifest.json";

export type MintLayer3DecisionCode =
  | "SUPPORTED_CANDIDATE"
  | "REJECTED_PLATFORM"
  | "REJECTED_HARDWARE"
  | "REJECTED_NETWORK_MODE"
  | "REJECTED_USE"
  | "REJECTED_RELEASE"
  | "NOT_SELLABLE";

export interface MintLayer3SupportInput {
  hardware: string;
  ramGb: number;
  storageGb: number;
  storageClass: string;
  powerProfile: string;
  operatingSystem: string;
  architecture: string;
  networkMode: string;
  use?: string;
  releaseState?: string;
  signatureStatus?: string;
  digest?: string;
  heartbeat?: boolean;
  receipt?: boolean;
}

export interface MintLayer3SupportDecision {
  supportedCandidate: boolean;
  customerReady: false;
  sellable: false;
  code: MintLayer3DecisionCode;
  reasons: string[];
  manifestVersion: string;
}

export type MintLayer3QualificationStatus = "BLOCKED" | "QUALIFIED";
export interface MintLayer3Evidence {
  type: string;
  valid: boolean;
  status: "verified" | "invalid" | "pending";
  observedAt: string;
  expiresAt?: string;
  sha256: string;
  issuer: string;
  reviewer: string;
  durationDays?: number;
}
export interface MintLayer3GateResult {
  id: string;
  status: "blocked" | "pending" | "satisfied";
  requiredEvidenceTypes: string[];
  missingEvidenceTypes: string[];
  invalidEvidenceTypes: string[];
  expiredEvidenceTypes: string[];
}
export interface MintLayer3QualificationResult {
  status: MintLayer3QualificationStatus;
  qualified: boolean;
  gates: MintLayer3GateResult[];
  missingGateIds: string[];
  invalidGateIds: string[];
  expiredGateIds: string[];
  reason: string;
  manifestVersion: string;
}

const normalized = (value: string | undefined) => (value ?? "").trim().toLowerCase();

export function evaluateMintLayer3Support(input: MintLayer3SupportInput): MintLayer3SupportDecision {
  const hardware = normalized(input.hardware);
  const os = normalized(input.operatingSystem);
  const arch = normalized(input.architecture);
  const network = normalized(input.networkMode);
  const use = normalized(input.use);
  const reasons: string[] = [];

  if (["windows", "macos"].includes(os) || arch === "x86_64") {
    return rejected("REJECTED_PLATFORM", "Windows, macOS, and Linux x86_64 are explicitly rejected.");
  }
  if (hardware !== manifest.candidate.hardware) {
    return rejected("REJECTED_HARDWARE", "Only Raspberry Pi 5 is an initial candidate; Pi 4 and Pi Zero are rejected.");
  }
  if (
    !Number.isFinite(input.ramGb) ||
    !Number.isFinite(input.storageGb) ||
    input.ramGb < manifest.candidate.minimumRamGb ||
    input.storageGb < manifest.candidate.minimumStorageGb ||
    normalized(input.storageClass) !== manifest.candidate.storageClass ||
    normalized(input.powerProfile) !== manifest.candidate.powerProfile
  ) {
    return rejected(
      "REJECTED_HARDWARE",
      "The pilot candidate requires at least 8 GB RAM, 64 GB A2 microSD storage, and the official 27 W USB-C power supply.",
    );
  }
  if (os !== "linux" || arch !== "aarch64") {
    return rejected("REJECTED_PLATFORM", "The candidate target is Linux aarch64 only.");
  }
  if (network === "wifi-only" || network === "wifi-only-production") {
    return rejected("REJECTED_NETWORK_MODE", "Production support cannot be Wi-Fi-only; Ethernet-first is required.");
  }
  if (["ot", "industrial", "ot-industrial", "production"].includes(use)) {
    return rejected("REJECTED_USE", "OT/industrial and production use are outside this pilot boundary.");
  }
  if (input.releaseState || input.signatureStatus || input.digest !== undefined) {
    if (["source-preview", "unsigned-developer-build"].includes(normalized(input.releaseState)) ||
        normalized(input.signatureStatus) === "unsigned" ||
        normalized(input.signatureStatus) === "missing" ||
        !input.digest ||
        !/^[a-f0-9]{64}$/i.test(input.digest)) {
      return rejected("REJECTED_RELEASE", "Source previews, unsigned builds, and missing or invalid signatures/digests are rejected.");
    }
  }
  if (input.heartbeat === true || input.receipt === true) {
    reasons.push("Heartbeat and receipts alone never establish readiness.");
  }
  reasons.push("Candidate only: pilot, not customer-ready, not qualified, and not sellable.");
  return {
    supportedCandidate: true,
    customerReady: false,
    sellable: false,
    code: "NOT_SELLABLE",
    reasons,
    manifestVersion: manifest.manifestVersion,
  };
}

function rejected(code: Exclude<MintLayer3DecisionCode, "SUPPORTED_CANDIDATE" | "NOT_SELLABLE">, reason: string): MintLayer3SupportDecision {
  return {
    supportedCandidate: false,
    customerReady: false,
    sellable: false,
    code,
    reasons: [reason, "Fail-closed: current lifecycle is pilot and not customer-ready or sellable."],
    manifestVersion: manifest.manifestVersion,
  };
}

export function getMintLayer3SupportManifest(): typeof manifest {
  return manifest;
}

/**
 * Pure, fail-closed qualification evaluator. Evidence is deliberately
 * structured rather than accepting labels: a heartbeat, receipt, or
 * self-asserted status can never satisfy a gate.
 */
export function evaluateMintLayer3Qualification(
  evidence: Record<string, MintLayer3Evidence[]> = {},
  now = new Date(),
): MintLayer3QualificationResult {
  const gates: MintLayer3GateResult[] = manifest.qualificationGates.map((gate) => {
    const supplied = evidence[gate.id] ?? [];
    const freshnessDays = /less than (\d+) days?/.exec(gate.freshnessRule)?.[1];
    const requiresIndependentReview = [
      "independent-security-review",
      "limited-customer-90-day-pilot",
      "independent-final-approval",
    ].includes(gate.id);
    const matching = (type: string) => supplied.filter((item) => item.type === type);
    const structurallyValid = (item: MintLayer3Evidence) => {
      const observed = new Date(item.observedAt).getTime();
      if (
        item.valid !== true ||
        item.status !== "verified" ||
        !Number.isFinite(observed) ||
        !/^[a-f0-9]{64}$/i.test(item.sha256) ||
        !item.issuer?.trim() ||
        !item.reviewer?.trim()
      ) return false;
      if (requiresIndependentReview && normalized(item.issuer) === normalized(item.reviewer)) return false;
      if (gate.id === "internal-30-day-pilot" && (item.durationDays ?? 0) < 30) return false;
      if (gate.id === "limited-customer-90-day-pilot" && (item.durationDays ?? 0) < 90) return false;
      return true;
    };
    const missing = gate.requiredEvidenceTypes.filter((type) => matching(type).length === 0);
    const invalid = gate.requiredEvidenceTypes.filter(
      (type) => matching(type).length > 0 && !matching(type).some(structurallyValid),
    );
    const expired = gate.requiredEvidenceTypes.filter((type) =>
      matching(type).filter(structurallyValid).some((item) => {
        if (item.expiresAt) {
          const expiry = new Date(item.expiresAt).getTime();
          return !Number.isFinite(expiry) || expiry <= now.getTime();
        }
        if (item.observedAt) {
          const observed = new Date(item.observedAt).getTime();
          const maxAgeDays = freshnessDays ? Number(freshnessDays) : 365;
          return !Number.isFinite(observed) || now.getTime() - observed > maxAgeDays * 86400000;
        }
        return false;
      }),
    );
    const status = missing.length || invalid.length || expired.length ? "blocked" : "satisfied";
    return { id: gate.id, status, requiredEvidenceTypes: gate.requiredEvidenceTypes, missingEvidenceTypes: missing, invalidEvidenceTypes: invalid, expiredEvidenceTypes: expired };
  });
  const missingGateIds = gates.filter((gate) => gate.missingEvidenceTypes.length > 0).map((gate) => gate.id);
  const invalidGateIds = gates.filter((gate) => gate.invalidEvidenceTypes.length > 0).map((gate) => gate.id);
  const expiredGateIds = gates.filter((gate) => gate.expiredEvidenceTypes.length > 0).map((gate) => gate.id);
  const qualified = gates.every((gate) => gate.status === "satisfied");
  return {
    status: qualified ? "QUALIFIED" : "BLOCKED",
    qualified,
    gates,
    missingGateIds,
    invalidGateIds,
    expiredGateIds,
    reason: qualified ? "All required qualification gates have valid evidence." : "Fail-closed: one or more required qualification gates are incomplete, invalid, or expired.",
    manifestVersion: manifest.manifestVersion,
  };
}