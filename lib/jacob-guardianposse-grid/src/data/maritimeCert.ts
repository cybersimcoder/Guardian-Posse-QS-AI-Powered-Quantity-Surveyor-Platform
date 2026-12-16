// maritimeCert.ts — Maritime edge vertical: RTOS/embedded portability + standards posture.
//
// STRICT-HONESTY CONTRACT (read before editing):
//  - Guardian Posse has performed NO maritime board build, run, or measurement on real
//    shipboard/USV/UUV/tactical-terminal hardware. The feasibility gate is open.
//    Nothing here may read as "type-approved", "RTOS-certified", "accredited", or
//    "safety-certified" for any maritime platform.
//  - A committed embedded-Linux integration harness now exists at
//    native/maritime-linux-harness (real glibc pthread ingest/codec threads over a
//    static ring buffer, round-tripping synthetic AIS frames on the build host).
//    That is a genuine "scaffolded" precondition, not an on-target build. The
//    naval-grade RTOS path (VxWorks or INTEGRITY) remains gated on a licensed
//    toolchain, exactly as in the drones vertical — do not invent a VxWorks/
//    INTEGRITY maritime kit that does not exist in this repo.
//  - Each standard below is described by ITS OWN requirements, paired with Guardian Posse's
//    honest earned posture, the explicit gap, and who owns it. A precondition is real
//    engineering a regime credits — never compliance, type approval, a SIL, or an ATO.
//  - The maritime C4ISR / transport posture (Link 16, SATCOM/NMT/SubHDR, CANES/NIEF,
//    PMW 160) is detailed separately on the home maritime section and is feasibility-
//    and-dependency staged. This page covers only the on-platform portability ladder.
//  - Standards / program names denote alignment targets, not endorsements or in-place
//    integrations.
//
// The posture, owner, and pipeline-status vocabularies are shared with the drones
// vertical (dronesCert.ts) so the two verticals are scored on the same honest scale.

import {
  CERT_POSTURE_META,
  CERT_OWNER_META,
  PIPELINE_STATUS_META,
  type CertPosture,
  type CertOwner,
  type PipelineStatus,
  type PipelineStage,
} from "./dronesCert";

export { CERT_POSTURE_META, CERT_OWNER_META, PIPELINE_STATUS_META };
export type { CertPosture, CertOwner, PipelineStatus, PipelineStage };

export type MaritimeFamilyId =
  | "equipment-approval"
  | "cyber-resilience"
  | "functional-safety"
  | "accreditation";

export const MARITIME_FAMILY_META: Record<MaritimeFamilyId, { label: string }> = {
  "equipment-approval": { label: "Marine equipment & software approval" },
  "cyber-resilience": { label: "Maritime cyber resilience" },
  "functional-safety": { label: "Functional safety" },
  accreditation: { label: "Navy afloat accreditation" },
};

export interface MaritimeFramework {
  id: string;
  short: string;
  full: string;
  authority: string;
  family: MaritimeFamilyId;
  /** What the regime governs (its own scope). */
  governs: string;
  owner: CertOwner;
  posture: CertPosture;
  /** Real, re-derivable nexus in this repo this regime would credit (may be empty). */
  haveToday: string[];
  /** The honest gap — what is required to actually advance. */
  needed: string[];
  note: string;
  /** Optional in-repo cross-link for the existing evidence. */
  href?: string;
}

export const MARITIME_PIPELINE_INTRO =
  "The path from SDK to a maritime-edge deployment, stage by stage. The first two stages " +
  "are the same ones every vertical shares and are re-derivable on the build host today. " +
  "A real embedded-Linux integration harness is now committed and re-derivable on the build " +
  "host as well — the naval-grade RTOS path (VxWorks/INTEGRITY) remains gated on a licensed " +
  "toolchain exactly as in the drones vertical, and the on-target build and accreditation " +
  "evidence stages are honestly still ahead — Guardian Posse has performed no maritime board build, " +
  "run, or measurement.";

export const MARITIME_PIPELINE: PipelineStage[] = [
  {
    n: 1,
    title: "SDK portability signal scan",
    status: "proven",
    body: "The deterministic validator reads SDK source and flags patterns that break on an RTOS or constrained embedded target (heap, files, host threads, blocking I/O), plus an advisory remediation plan. A signal, never a proof.",
    evidence: { label: "Open the SDK validator", href: "rtos-sdk" },
  },
  {
    n: 2,
    title: "Portable C/C++ core (freestanding boundary)",
    status: "proven",
    body: "The harness compiles the OS-independent core strict-freestanding, proves it links no heap/OS/libc symbols via an allowlist scan, and runs correctness + determinism checks — all on the build host. This boundary is shared by every vertical, maritime included.",
    evidence: { label: "See the machine-checked gate", href: "rtos" },
  },
  {
    n: 3,
    title: "Maritime RTOS / embedded-edge integration layer",
    status: "scaffolded",
    body: "A committed embedded-Linux integration harness now exists at native/maritime-linux-harness: an ingest thread standing in for the shipboard AIS/NMEA-0183 receiver hands synthetic AIS position-report frames to a codec thread over a static, no-allocation ring buffer, using real glibc pthread APIs — not a stub kernel, since embedded Linux is not a closed toolchain. It compiles and round-trips correctly on the build host today. The naval-grade RTOS path (VxWorks or INTEGRITY) that a certified shipboard combat-system or avionics-adjacent deployment would instead require remains gated on a licensed toolchain, exactly as in the drones vertical — no VxWorks/INTEGRITY build for maritime has been started.",
    evidence: { label: "native/maritime-linux-harness", href: "rtos" },
  },
  {
    n: 4,
    title: "On-target build & conformance on the maritime platform",
    status: "not-started",
    body: "Build with the platform toolchain against the chosen RTOS/Linux configuration on the actual shipboard board/BSP, replace the synthetic AIS ingest with the real AIS/NMEA-0183 receiver driver, then exercise the codec from the platform scheduler under a conformance harness with WCET and footprint measurement. The feasibility gate is open; no maritime board build has been performed.",
  },
  {
    n: 5,
    title: "Type-approval & Navy afloat accreditation evidence",
    status: "not-started",
    body: "Assemble what each regime requires: classification-society type approval (IEC 60945 environmental/EMC, IACS UR E22 software quality), cyber-resilience evidence (IACS UR E27, IMO MSC.428(98)), and a DoD RMF / ATO package for an afloat baseline (e.g., CANES via NIWC Atlantic NIEF). All proceed under separate written validation with the relevant owner.",
  },
];

export const MARITIME_CERT_INTRO =
  "The maritime vertical targets shipboard, unmanned-maritime, and tactical-terminal embedded " +
  "nodes. Each standard below is described by ITS OWN requirements, paired with Guardian Posse's honest " +
  "earned posture, the explicit gap, and who owns it. Many maritime regimes govern the physical " +
  "equipment or the operating organization — not the codec software — so they are honestly tracked " +
  "as partner-owned. A precondition is real engineering a regime credits; it is never type approval, " +
  "a safety level, or an accreditation.";

export const MARITIME_FRAMEWORKS: MaritimeFramework[] = [
  {
    id: "iec-60945",
    short: "IEC 60945",
    full: "IEC 60945 — Maritime navigation and radiocommunication equipment and systems: general requirements, methods of testing and required test results.",
    authority: "IEC",
    family: "equipment-approval",
    governs:
      "The environmental, EMC, and durability requirements for shipborne navigation/radiocommunication EQUIPMENT — the physical unit, not application software.",
    owner: "hardware-partner",
    posture: "partner-owned",
    haveToday: [],
    needed: [
      "Applies to the shipboard equipment/enclosure the codec would run inside.",
      "Environmental & EMC type testing performed by the equipment maker.",
    ],
    note: "Guardian Posse ships software that runs on the host CPU/RTOS, not marine equipment. IEC 60945 governs the equipment, so it is honestly outside the software deliverable — tracked for completeness.",
  },
  {
    id: "iacs-e22",
    short: "IACS UR E22",
    full: "IACS Unified Requirement E22 — On board use and application of computer based systems (software quality assurance for shipboard systems).",
    authority: "IACS (classification societies)",
    family: "equipment-approval",
    governs:
      "The quality, integrity, and lifecycle of computer-based systems used on board, by system category.",
    owner: "gp-nucleus-pcm",
    posture: "precondition",
    haveToday: [
      "Freestanding portable core: no heap, no OS/libc dependency (allowlist symbol + header proof).",
      "Deterministic round-trip + known-answer correctness gate, re-derivable on the build host.",
      "Reproducible machine-checked gate report (make gate).",
      "A real embedded-Linux ingest/codec integration harness (native/maritime-linux-harness), re-derivable on the build host.",
    ],
    needed: [
      "A shipboard system-category assignment for the codec's role.",
      "Integration into a host computer-based system reviewed by a classification society.",
      "On-target verification under the chosen maritime platform toolchain.",
    ],
    note: "The host gate proves portability + correctness — a software-quality precondition E22 would credit. It is NOT type approval and asserts no system category.",
    href: "rtos",
  },
  {
    id: "iacs-e27",
    short: "IACS UR E27",
    full: "IACS Unified Requirement E27 — Cyber resilience of on-board systems and equipment.",
    authority: "IACS (classification societies)",
    family: "cyber-resilience",
    governs:
      "The cyber resilience of on-board SYSTEMS AND EQUIPMENT: secure configuration, integrity, and recoverability of computer-based systems. (The ship-level companion, UR E26, is a separate scope.)",
    owner: "gp-nucleus-pcm",
    posture: "precondition",
    haveToday: [
      "Default-deny egress guard, test-proven, exposed at /api/enclave/status.",
      "Hash-chained tamper-evident audit log that re-verifies its own chain offline.",
      "Deterministic VeriGate integrity gate (verified / caveated / rejected).",
    ],
    needed: [
      "Integration into a shipboard system assessed by a classification society.",
      "FIPS-validated crypto with real out-of-band key custody (replaces the demo HMAC).",
      "Secure-configuration and recoverability evidence at the system level.",
    ],
    note: "A genuine integrity/egress nexus exists for the equipment scope, but on synthetic data with a demo key — a precondition, not a cyber-resilience type approval or finding. IACS UR E26 (ship-level cyber resilience) is the operator/integrator's scope and is NOT represented here.",
    href: "verigate-pi-testbed",
  },
  {
    id: "imo-msc-428",
    short: "IMO MSC.428(98)",
    full: "IMO Resolution MSC.428(98) — Maritime cyber risk management in safety management systems.",
    authority: "IMO",
    family: "cyber-resilience",
    governs:
      "The ship operator's obligation to address cyber risk within the vessel's Safety Management System (SMS) under the ISM Code.",
    owner: "integrator-org",
    posture: "partner-owned",
    haveToday: [],
    needed: [
      "Adoption of the codec's cyber posture into the operator's SMS.",
      "Owned by the ship operator / fleet, not by Guardian Posse.",
    ],
    note: "MSC.428(98) governs the operating organization's safety management system. It is the operator's to satisfy; tracked here for completeness.",
  },
  {
    id: "iec-61508-marine",
    short: "IEC 61508",
    full: "IEC 61508 — Functional safety of electrical/electronic/programmable electronic safety-related systems (SIL 1–4), where a shipboard control function is safety-related.",
    authority: "IEC (TÜV-assessed)",
    family: "functional-safety",
    governs:
      "Functional safety of E/E/PE systems by Safety Integrity Level, where the maritime function is safety-related.",
    owner: "gp-nucleus-pcm",
    posture: "precondition",
    haveToday: [
      "Freestanding no-heap core aligned with safety coding rules (no exceptions/RTTI).",
      "Determinism gate + bounded-output proof on the build host.",
      "A real embedded-Linux integration harness with a static, no-allocation ring buffer (native/maritime-linux-harness).",
    ],
    needed: [
      "A SIL assignment and systematic-capability evidence (only if the function is safety-related).",
      "No-dynamic-memory-after-init proof on the target; WCET/timing on hardware.",
      "Assessor (e.g., TÜV) involvement.",
    ],
    note: "The coding-rule alignment + determinism is a precondition where IEC 61508 applies. No SIL is claimed or earned.",
    href: "rtos",
  },
  {
    id: "rmf-ato-afloat",
    short: "DoD RMF / ATO (afloat)",
    full: "DoD Risk Management Framework (DoDI 8510.01) authorization-to-operate for a Navy afloat baseline (e.g., CANES via NIWC Atlantic NIEF).",
    authority: "US DoN / DoD / NIST",
    family: "accreditation",
    governs:
      "The security authorization of an information system fielded on a Navy afloat network baseline before it may operate.",
    owner: "integrator-org",
    posture: "precondition",
    haveToday: [
      "Self-assessed control-family readiness map and machine-readable OSCAL export.",
      "Egress guard, hash-chained audit, and a dependency-advisory CI gate.",
    ],
    needed: [
      "An ATO package (SSP + POA&M) adopted by the sponsoring program.",
      "FIPS-validated crypto and evidenced MFA for privileged access.",
      "NIEF lab integration, PMW 160 sponsorship, and an authorizing official — the only path to an ATO.",
    ],
    note: "A genuine self-assessed readiness posture, owned by the program. It is not an assessment and earns no authorization. The CANES/NIEF route is detailed in the maritime C4ISR section.",
    href: "cmmc",
  },
];

export const MARITIME_BOUNDARY =
  "Guardian Posse has performed no maritime board build, run, or measurement (feasibility gate open). " +
  "A committed embedded-Linux integration harness now exists and is re-derivable on the build " +
  "host; the naval-grade RTOS path (VxWorks/INTEGRITY) remains gated on a licensed toolchain, " +
  "exactly as in the drones vertical — no VxWorks/INTEGRITY build for maritime has been started. " +
  "Nothing here is type-approved, RTOS-certified, accredited, or safety-certified. Standards and " +
  "program names denote alignment targets, not endorsements or in-place integrations. On-target " +
  "board build, classification-society type approval, IMO/operator SMS adoption, and Navy " +
  "accreditation proceed under separate written validation with the relevant owner.";

export function maritimePipelineCounts(): Record<PipelineStatus, number> {
  const counts: Record<PipelineStatus, number> = {
    proven: 0,
    scaffolded: 0,
    "not-started": 0,
  };
  for (const s of MARITIME_PIPELINE) counts[s.status] += 1;
  return counts;
}

export function maritimeFrameworksByFamily(): {
  family: MaritimeFamilyId;
  items: MaritimeFramework[];
}[] {
  const order = Object.keys(MARITIME_FAMILY_META) as MaritimeFamilyId[];
  return order
    .map((family) => ({
      family,
      items: MARITIME_FRAMEWORKS.filter((f) => f.family === family),
    }))
    .filter((g) => g.items.length > 0);
}
