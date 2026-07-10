// dronesCert.ts — VxWorks drones-vertical RTOS pipeline + certification posture.
//
// STRICT-HONESTY CONTRACT (read before editing):
//  - There is NO licensed Wind River toolchain and NO certification run in this repo.
//    Nothing here may read as "VxWorks-built", "certified", "qualified", or "airworthy".
//  - Each certification below is described by the REGIME's OWN requirements (what that
//    standard demands), paired with Guardian Posse's HONEST earned posture toward it for the
//    VxWorks drones path, the explicit gap, and WHO owns it. The codec is software:
//    DO-254 (hardware) and CMMC (the operating org) are not Guardian Posse's to satisfy.
//  - `posture` is earned, never asserted: it only rises above "scoped" when a real,
//    re-derivable nexus in THIS repo would be credited by that regime. A precondition
//    is NOT compliance and NOT any Design Assurance Level (DAL) / SIL.
//  - Pipeline `status`: "proven" = re-derivable on the build host today; "scaffolded" =
//    committed templates that need a licensed toolchain to build; "not-started" = ahead.
//  - The drones vertical names VxWorks (Wind River) as the primary commercial avionics
//    RTOS. Guardian Posse has performed NO build, run, or measurement on VxWorks — consistent
//    with the "unproven / feasibility gate open" status in rtosTargets.ts.

export type CertOwner =
  | "atombeam-software" // the codec/source Guardian Posse ships
  | "platform-vendor" // the RTOS vendor's certified configuration (Wind River)
  | "hardware-partner" // airborne electronic hardware supplier
  | "integrator-org"; // the program/operator handling the system + data

export const CERT_OWNER_META: Record<CertOwner, { label: string; blurb: string }> = {
  "atombeam-software": {
    label: "Guardian Posse software",
    blurb: "The portable codec/source Guardian Posse delivers. Guardian Posse can earn evidence here.",
  },
  "platform-vendor": {
    label: "RTOS vendor (Wind River)",
    blurb: "Carried by the VxWorks Cert Edition configuration, not by Guardian Posse.",
  },
  "hardware-partner": {
    label: "Hardware partner",
    blurb: "Airborne electronic hardware design assurance — the hardware supplier's regime.",
  },
  "integrator-org": {
    label: "Integrator / operating org",
    blurb: "The program or operator that fields the system and handles the data.",
  },
};

export type CertPosture =
  | "scoped" // applicability written down; no specific nexus yet
  | "precondition" // a real re-derivable nexus exists that this regime credits — not compliance
  | "partner-owned" // governs a layer Guardian Posse does not own; tracked, not Guardian Posse's to satisfy
  | "not-started"; // nothing toward it yet

export interface CertPostureMeta {
  label: string;
  blurb: string;
  badge: string;
  dot: string;
}

export const CERT_POSTURE_META: Record<CertPosture, CertPostureMeta> = {
  precondition: {
    label: "Precondition met",
    blurb:
      "A real, re-derivable nexus exists in this repo that this regime would credit. It is NOT compliance, a DAL, or a SIL.",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  scoped: {
    label: "Scoped only",
    blurb: "Applicability is written down. No specific build or evidence toward it yet.",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  "partner-owned": {
    label: "Partner-owned",
    blurb: "Governs a layer Guardian Posse does not own (hardware or the operating org). Tracked for completeness.",
    badge: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
    dot: "bg-zinc-400",
  },
  "not-started": {
    label: "Not started",
    blurb: "Nothing toward it yet.",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
};

export type CertFamilyId =
  | "software-assurance"
  | "cybersecurity"
  | "hardware-assurance"
  | "functional-safety"
  | "defense";

export const CERT_FAMILY_META: Record<CertFamilyId, { label: string }> = {
  "software-assurance": { label: "Airborne software assurance" },
  cybersecurity: { label: "Airworthiness cybersecurity" },
  "hardware-assurance": { label: "Airborne hardware assurance" },
  "functional-safety": { label: "Functional safety" },
  defense: { label: "Defense / CUI handling" },
};

export interface CertFramework {
  id: string;
  short: string;
  full: string;
  authority: string;
  family: CertFamilyId;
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

export const CERT_INTRO =
  "The drones vertical targets VxWorks (Wind River) — the primary commercial avionics RTOS. " +
  "Each certification below is described by ITS OWN requirements, paired with Guardian Posse's honest " +
  "earned posture, the explicit gap, and who owns it. A precondition is real engineering that a " +
  "regime credits; it is never compliance, a Design Assurance Level, or a safety level.";

export const CERT_FRAMEWORKS: CertFramework[] = [
  {
    id: "do-178c",
    short: "DO-178C (+DO-330/331)",
    full: "RTCA DO-178C airborne software, with DO-330 tool qualification and DO-331 model-based supplements (DAL A–E).",
    authority: "RTCA / EASA ED-12C",
    family: "software-assurance",
    governs:
      "The full software life cycle of airborne software: planning, requirements, design, code, verification, and configuration/quality assurance — by Design Assurance Level.",
    owner: "atombeam-software",
    posture: "precondition",
    haveToday: [
      "Freestanding portable core: no heap, no OS/libc dependency (allowlist symbol + header proof).",
      "Deterministic round-trip + known-answer correctness gate, re-derivable on the build host.",
      "Reproducible machine-checked gate report (make gate).",
    ],
    needed: [
      "A target DAL assignment (A–E) for the drone application.",
      "Requirements → design → code → test traceability data.",
      "DO-330-qualified verification tools; structural coverage (MC/DC for DAL A).",
      "On-target verification under the VxWorks toolchain; DER/ODA involvement.",
    ],
    note: "The host gate proves portability + correctness — a precondition some low-level objectives credit. It is NOT DO-178C compliance and asserts no DAL.",
    href: "rtos",
  },
  {
    id: "do-326a",
    short: "DO-326A / DO-356A",
    full: "RTCA DO-326A airworthiness security process and DO-356A security methods.",
    authority: "RTCA / EASA ED-202A / ED-203A",
    family: "cybersecurity",
    governs:
      "Cybersecurity airworthiness: a security risk assessment for the airborne system and the verification of its security measures.",
    owner: "atombeam-software",
    posture: "precondition",
    haveToday: [
      "Default-deny egress guard, test-proven, exposed at /api/enclave/status.",
      "Hash-chained tamper-evident audit log that re-verifies its own chain offline.",
      "CRTA keyed codeword↔codebook binding (HMAC-SHA256) — demonstration key, non-FIPS.",
      "Deterministic VeriGate integrity gate (verified / caveated / rejected).",
    ],
    needed: [
      "An airworthiness security risk assessment (DO-326A) accepted by the integrator.",
      "Security verification per DO-356A against that assessment.",
      "FIPS-validated crypto with real out-of-band key custody (replaces the demo HMAC).",
    ],
    note: "Genuine integrity/egress nexus exists, but on synthetic data with a demo key. It is a precondition, not a security case or an airworthiness security finding.",
    href: "verigate",
  },
  {
    id: "do-254",
    short: "DO-254",
    full: "RTCA DO-254 design assurance for airborne electronic hardware (FPGA/ASIC/boards).",
    authority: "RTCA / EASA ED-80",
    family: "hardware-assurance",
    governs:
      "The design assurance of custom airborne ELECTRONIC HARDWARE — not software.",
    owner: "hardware-partner",
    posture: "partner-owned",
    haveToday: [],
    needed: [
      "Applies only if the codec is realized in custom airborne hardware (FPGA/ASIC).",
      "Owned by the airborne-hardware supplier; tracked here for completeness.",
    ],
    note: "Guardian Posse ships software that runs on the host CPU/RTOS, not custom airborne hardware. DO-254 governs the hardware, so it is honestly outside the software deliverable.",
  },
  {
    id: "iec-61508",
    short: "IEC 61508",
    full: "IEC 61508 functional safety for electrical/electronic systems (SIL 1–4).",
    authority: "IEC (TÜV-assessed)",
    family: "functional-safety",
    governs:
      "Functional safety of E/E/PE systems by Safety Integrity Level. VxWorks Cert Edition carries pre-certified configurations.",
    owner: "atombeam-software",
    posture: "precondition",
    haveToday: [
      "Freestanding no-heap core aligned with safety coding rules (no exceptions/RTTI).",
      "Determinism gate + bounded-output proof on the build host.",
    ],
    needed: [
      "A SIL assignment and systematic-capability evidence.",
      "No-dynamic-memory-after-init proof on the target; WCET/timing on hardware.",
      "Assessor (e.g., TÜV) involvement.",
    ],
    note: "The coding-rule alignment + determinism is a precondition. No SIL is claimed or earned.",
    href: "rtos",
  },
  {
    id: "cmmc-800171",
    short: "CMMC 2.0 L2 / NIST 800-171",
    full: "CMMC 2.0 Level 2 over the 110 NIST SP 800-171 practices (CUI protection).",
    authority: "US DoD / NIST",
    family: "defense",
    governs:
      "Protection of Controlled Unclassified Information across the organization that handles the defense program.",
    owner: "integrator-org",
    posture: "precondition",
    haveToday: [
      "Self-assessed control-family readiness map across all 110 practices.",
      "Machine-readable OSCAL component-definition export.",
      "Egress guard, hash-chained audit, and a dependency-advisory CI gate.",
    ],
    needed: [
      "Org-adopted SSP + POA&M (drafts exist; not adopted).",
      "FIPS-validated crypto and evidenced MFA for privileged access.",
      "Independent C3PAO assessment — the only path to a Validated rung.",
    ],
    note: "A genuine self-assessed readiness posture, owned by the operating org. It is not an assessment and earns no CMMC certification.",
    href: "cmmc",
  },
];

export type PipelineStatus = "proven" | "scaffolded" | "not-started";

export const PIPELINE_STATUS_META: Record<
  PipelineStatus,
  { label: string; badge: string; dot: string }
> = {
  proven: {
    label: "Proven on build host",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  scaffolded: {
    label: "Scaffolded — needs licensed toolchain",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  "not-started": {
    label: "Not started",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
};

export interface PipelineStage {
  n: number;
  title: string;
  status: PipelineStatus;
  body: string;
  /** Optional in-repo cross-link (root-relative href joined with BASE at call site). */
  evidence?: { label: string; href: string };
}

export const PIPELINE_INTRO =
  "The path from SDK to a VxWorks drone deployment, stage by stage. The first two stages " +
  "are re-derivable on the build host today; the VxWorks build is committed as templates that " +
  "need a licensed Wind River toolchain; everything on the target is honestly still ahead.";

export const PIPELINE: PipelineStage[] = [
  {
    n: 1,
    title: "SDK portability signal scan",
    status: "proven",
    body: "The deterministic validator reads SDK source and flags patterns that break on an RTOS (heap, files, host threads, blocking I/O), plus an advisory remediation plan. A signal, never a proof.",
    evidence: { label: "Open the SDK validator", href: "rtos-sdk" },
  },
  {
    n: 2,
    title: "Portable C/C++ core (freestanding boundary)",
    status: "proven",
    body: "The harness compiles the OS-independent core strict-freestanding, proves it links no heap/OS/libc symbols via an allowlist scan, and runs correctness + determinism checks — all on the build host.",
    evidence: { label: "See the machine-checked gate", href: "rtos" },
  },
  {
    n: 3,
    title: "VxWorks build profile + SDK integration kit",
    status: "scaffolded",
    body: "Committed templates at native/atombeam-codec-harness/vxworks: a Downloadable Kernel Module (DKM) Makefile, a Real-Time Process (RTP) Makefile, and a thin VxWorks integration header. They reference the freestanding core but require Wind River Workbench / a VxWorks Source Build (VSB) to compile on-target — not built here.",
  },
  {
    n: 4,
    title: "On-target build & conformance on VxWorks",
    status: "not-started",
    body: "Build with the VxWorks toolchain (wr-cc) against a VxWorks Cert Edition configuration, then exercise the codec from the RTOS scheduler under a conformance harness. The feasibility gate is open; no VxWorks build has been performed.",
  },
  {
    n: 5,
    title: "Timing & footprint on representative drone avionics hardware",
    status: "not-started",
    body: "Measure worst-case timing and memory footprint on representative UAV avionics hardware. Required before any determinism, timing, or DAL claim — none is made.",
  },
  {
    n: 6,
    title: "Per-framework certification evidence package",
    status: "not-started",
    body: "Assemble the evidence each regime requires: DO-178C life-cycle data, IEC 61508 SIL evidence, DO-326A/356A security case — with DO-254 owned by the hardware partner and CMMC by the operating org.",
  },
];

// FLIGHT_CRITICAL_TIER — a stated TARGET tier above today's command-adjacent drones
// scope, with the ONE precondition that is actually met today. This is an honest
// upgrade path, not a current offering: the drones vertical ships operational /
// command-adjacent telemetry now; a flight-critical DO-178C + SafeRTOS deployment is
// where it aims. The only thing earned so far is the SafeRTOS-subset portability
// precondition proven (statically) by the codec harness gate.
export interface FlightCriticalTier {
  label: string;
  status: string;
  targetRegimes: string;
  todayScope: string;
  metPrecondition: string;
  gaps: string[];
  boundary: string;
  /** In-repo evidence for the met precondition (root-relative href). */
  evidenceHref: string;
  evidenceLabel: string;
}

export const FLIGHT_CRITICAL_TIER: FlightCriticalTier = {
  label: "Flight-critical tier (DO-178C + SafeRTOS)",
  status: "Target — one precondition met",
  targetRegimes:
    "A flight-critical deployment on a pre-certified SafeRTOS kernel under DO-178C airborne-software objectives.",
  todayScope:
    "The drones vertical ships operational, fleet-health, and command-ADJACENT telemetry today — never inside the flight-control loop.",
  metPrecondition:
    "The codec + edge-gate RTOS integration is proven — statically, and enforced by the compiler — to stay inside the SafeRTOS-safe API subset: static-only allocation, no task deletion, no dynamic task/queue/timer creation, and bounded resources. That is a genuine portability precondition a SafeRTOS / DO-178C port must satisfy.",
  gaps: [
    "This is NOT SafeRTOS. SafeRTOS (WITTENSTEIN) is a licensed, pre-certified kernel; it cannot be built against or certified in this repo.",
    "NOT on-target execution — the functional pipeline runs only on the FreeRTOS POSIX simulator, which uses the kernel heap and is outside the subset by design.",
    "NOT a WCET, timing, or footprint proof, and NOT any DAL assignment.",
    "NOT certification — DO-178C life-cycle data, structural coverage, and DER/ODA involvement all remain ahead.",
  ],
  boundary:
    "A met portability precondition is the floor, not the building. Nothing here is airworthy, SafeRTOS-built, timing-guaranteed, or DO-178C-certified; the flight-critical tier proceeds only under separate written validation.",
  evidenceHref: "rtos",
  evidenceLabel: "See the SafeRTOS-subset conformance gate",
};

export const DRONES_BOUNDARY =
  "Guardian Posse has performed no VxWorks build, run, or measurement (feasibility gate open). " +
  "Nothing here is airworthy, RTOS-certified, or safety-certified for any vertical. The VxWorks " +
  "integration kit is a template set; on-target build, certification, DO-254 hardware assurance, " +
  "and CMMC organizational adoption proceed under separate written validation with the relevant owner.";

export function pipelineCounts(): Record<PipelineStatus, number> {
  const counts: Record<PipelineStatus, number> = {
    proven: 0,
    scaffolded: 0,
    "not-started": 0,
  };
  for (const s of PIPELINE) counts[s.status] += 1;
  return counts;
}

export function frameworksByFamily(): { family: CertFamilyId; items: CertFramework[] }[] {
  const order = Object.keys(CERT_FAMILY_META) as CertFamilyId[];
  return order
    .map((family) => ({
      family,
      items: CERT_FRAMEWORKS.filter((f) => f.family === family),
    }))
    .filter((g) => g.items.length > 0);
}
