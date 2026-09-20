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