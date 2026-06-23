/**
 * RTOS SDK validator — deterministic requirements + regulatory map.
 *
 * STRICT-HONESTY CONTRACT (read before editing):
 *  - Everything here is DETERMINISTIC and static. It is returned on every scan
 *    regardless of whether the advisory AI layer runs, so the downloadable
 *    report is always complete and reproducible.
 *  - The `coverage` on each Statement-of-Work deliverable is an HONEST statement
 *    of what the static scan does for that deliverable: mostly "none" (on-target
 *    work the scan cannot do) or "signal" (early hints only, never proof).
 *    Never raise a coverage to imply the scan satisfies a deliverable.
 *  - The regulations list maps the standards that GOVERN this class of work. It
 *    is NOT a compliance assessment. The scan only flags code patterns several
 *    of these standards restrict; `coversCategories` ties a standard to the scan
 *    categories it relates to. Which standards are binding depends on the target
 *    RTOS and the customer/market, not on this tool.
 *  - Plain-language strings are written at roughly a grade-6 reading level on
 *    purpose. Keep sentences short and words common when editing them.
 */

import type { RtosScanResult } from "./rtosScan.js";

export type Coverage = "none" | "signal" | "partial";

export const COVERAGE_META: Record<
  Coverage,
  { label: string; blurb: string }
> = {
  none: {
    label: "Not covered by this scan",
    blurb: "The scan does nothing for this. It must be done on the real target.",
  },
  signal: {
    label: "Early signal only",
    blurb: "The scan gives early hints. Hints are not proof.",
  },
  partial: {
    label: "Partly addressed",
    blurb: "The scan helps with part of this, but not all of it.",
  },
};

export interface Deliverable {
  id: string;
  /** Formal deliverable name from the Statement of Work. */
  title: string;
  /** Grade-6 plain title. */
  plainTitle: string;
  /** Grade-6 plain explanation of what it means. */
  meaning: string;
  /** Where in the SOW this requirement comes from. */
  sowBasis: string;
  coverage: Coverage;
  /** Honest note on exactly what the scan does / does not do here. */
  coverageNote: string;
  /** Scan categories whose findings count toward this deliverable's signal. */
  relatedCategories: string[];
}

export const REQUIREMENTS_INTRO =
  "These are the deliverables the Statement of Work expects for RTOS-layer work. " +
  "The right column shows, honestly, how much this scan helps with each one. " +
  "Most real proof happens later, on the target hardware. The scan only gives early signals.";

export const SOW_DELIVERABLES: Deliverable[] = [
  {
    id: "sdk-intake",
    title: "SDK / API / testbed assessment",
    plainTitle: "Look at the SDK first",
    meaning:
      "Read the SDK code, its API, and its test setup to see what it needs to run.",
    sowBasis: "Scope of Services — assess the Atombeam SDK / API / testbed package.",
    coverage: "signal",
    coverageNote:
      "This scan reads the source you upload and flags risky patterns. That is a first look only. It does not check the API design, the build system, or the test setup.",
    relatedCategories: [],
  },
  {
    id: "target-build-boundary",
    title: "Define the target RTOS and build boundary",
    plainTitle: "Pick the target and set the limits",
    meaning:
      "Choose which RTOS and chip you are building for, and decide what is inside and outside the port.",
    sowBasis: "Scope of Services — define the target RTOS and build boundary.",
    coverage: "none",
    coverageNote:
      "The scan does not pick a target or set a build boundary. You choose the RTOS and hardware; the tool cannot.",
    relatedCategories: [],
  },
  {
    id: "portable-core",
    title: "Portable C/C++ integration boundary",
    plainTitle: "Make a clean, portable core",
    meaning:
      "Build a core that does not depend on any one operating system, so it can move to the target.",
    sowBasis:
      "Scope of Services — construct a portable C/C++ integration boundary where feasible.",
    coverage: "signal",
    coverageNote:
      "The scan flags code that ties you to a host OS — files, threads, sockets, console output. Fixing those moves you toward a portable core. The scan does not build or prove the boundary.",
    relatedCategories: [
      "filesystem",
      "blocking-io",
      "posix-threads",
      "process-control",
      "networking",
      "heavy-stdlib",
    ],
  },
  {
    id: "proof-harness",
    title: "RTOS proof harness",
    plainTitle: "Build a test rig on the target",
    meaning:
      "Make a small program that runs your core on the RTOS and checks that it works.",
    sowBasis: "Scope of Services — implement an RTOS proof harness.",
    coverage: "none",
    coverageNote:
      "The scan does not build or run anything. The harness runs on the real target; that work is still ahead.",
    relatedCategories: [],
  },
  {
    id: "target-compat",
    title: "Target-compatibility proof",
    plainTitle: "Prove it works on the target",
    meaning:
      "Show, with real results, that the code runs correctly on the chosen RTOS and chip.",
    sowBasis:
      "Purpose — prove target compatibility before any deployment claim is made.",
    coverage: "none",
    coverageNote:
      "A static scan cannot prove compatibility. Only building and running on the target can.",
    relatedCategories: [],
  },
  {
    id: "deterministic",
    title: "Deterministic behavior",
    plainTitle: "Make it behave the same every time",
    meaning:
      "The code should run in a steady, predictable way, with no surprise delays.",
    sowBasis: "Purpose — prove deterministic behavior.",
    coverage: "signal",
    coverageNote:
      "The scan flags patterns that hurt predictability, like heap use and host sleep or timing calls. That is a hint, not proof. Real proof comes from timing on the target.",
    relatedCategories: [
      "dynamic-memory",
      "timing",
      "non-reentrant",
      "cpp-exceptions",
      "floating-point",
    ],
  },
  {
    id: "memory-bounds",
    title: "Memory bounds",
    plainTitle: "Stay inside a memory budget",
    meaning: "Show the code never uses more memory than the target has.",
    sowBasis: "Purpose — prove memory bounds.",
    coverage: "signal",
    coverageNote:
      "The scan flags heap allocation and heavy libraries that grow memory use. It does not measure real memory use; that needs on-target measurement.",
    relatedCategories: ["dynamic-memory", "heavy-stdlib"],
  },
  {
    id: "reproducible-build",
    title: "Reproducible builds",
    plainTitle: "Build it the same way every time",
    meaning: "Anyone can rebuild the exact same software from the same source.",
    sowBasis: "Purpose — prove reproducible builds.",
    coverage: "none",
    coverageNote:
      "The scan does not build the code, so it cannot show the build repeats. This is set up in the build pipeline.",
    relatedCategories: [],
  },
  {
    id: "bit-perfect",
    title: "Bit-perfect behavior",
    plainTitle: "Get the exact same output",
    meaning: "The output on the target must match the trusted output, bit for bit.",
    sowBasis: "Purpose — prove bit-perfect behavior.",
    coverage: "none",
    coverageNote:
      "Matching output must be tested by running the code and comparing results. A scan cannot do this.",
    relatedCategories: [],
  },
  {
    id: "measurements",
    title: "Timing & memory measurements",
    plainTitle: "Measure speed and memory on real hardware",
    meaning:
      "Record how fast the code runs and how much memory it uses on the actual chip.",
    sowBasis:
      "What Atombeam Engineering Gets — timing and memory measurements in the evidence package.",
    coverage: "none",
    coverageNote:
      "These numbers come from running on hardware. The scan produces no measurements.",
    relatedCategories: [],
  },
  {
    id: "evidence-package",
    title: "Acceptance evidence package",
    plainTitle: "Gather all the proof in one place",
    meaning:
      "Collect the build notes, test results, measurements, and known issues so others can check the work.",
    sowBasis:
      "What Atombeam Engineering Gets — a reusable RTOS evidence package with acceptance evidence.",
    coverage: "none",
    coverageNote:
      "The downloadable report from this tool can be one input, but the full evidence package needs the on-target results above.",
    relatedCategories: [],
  },
];

export type RegFamilyId =
  | "language"
  | "coding"
  | "functional-safety"
  | "security"
  | "portability";

export interface RegFamily {
  id: RegFamilyId;
  label: string;
  blurb: string;
}

export const REG_FAMILIES: RegFamily[] = [
  {
    id: "language",
    label: "Language standards",
    blurb: "What the C and C++ languages themselves define, including the freestanding (no-OS) subset.",
  },
  {
    id: "coding",
    label: "Safety-critical coding standards",
    blurb: "Rules for how to write C and C++ safely. Several restrict the patterns this scan flags.",
  },
  {
    id: "functional-safety",
    label: "Functional-safety & domain certification",
    blurb: "Whether the software may ship in a regulated product. Which one applies depends on the market.",
  },
  {
    id: "security",
    label: "Security & cybersecurity",
    blurb: "Standards for keeping the device and its data safe, mostly when it talks to a network.",
  },
  {
    id: "portability",
    label: "Portability & interface standards",
    blurb: "Standards that help code move between systems by agreeing on common interfaces.",
  },
];

export interface Regulation {
  id: string;
  short: string;
  full: string;
  family: RegFamilyId;
  /** Plain note on when this standard matters. */
  appliesTo: string;
  /** Scan categories this standard relates to. */
  coversCategories: string[];
  note: string;
}

export const REGULATIONS_INTRO =
  "These are the standards that govern this kind of work. Which ones are required depends on your " +
  "target RTOS and your market or customer. This tool does not check compliance with any of them. " +
  "It only flags code patterns that several of these standards restrict. The \u201ctouches\u201d count shows " +
  "how many flagged patterns relate to each standard.";

export const REGULATIONS: Regulation[] = [
  // Language standards
  {
    id: "iso-c",
    short: "ISO/IEC 9899 (C)",
    full: "ISO/IEC 9899 — the C language standard, including freestanding conformance.",
    family: "language",
    appliesTo: "Any C code. \u201cFreestanding\u201d is the subset that works with no operating system.",
    coversCategories: ["heavy-stdlib"],
    note: "Your portable core should compile in freestanding mode.",
  },
  {
    id: "iso-cpp",
    short: "ISO/IEC 14882 (C++)",
    full: "ISO/IEC 14882 — the C++ language standard (C++17).",
    family: "language",
    appliesTo: "Any C++ code. Freestanding C++ limits which library features you can use.",
    coversCategories: ["cpp-exceptions", "cpp-rtti", "heavy-stdlib"],
    note: "Freestanding C++ often turns off exceptions and RTTI.",
  },
  // Safety-critical coding standards
  {
    id: "misra-c",
    short: "MISRA C:2012",
    full: "MISRA C:2012 (with Amendments) — coding rules for safety-related C.",
    family: "coding",
    appliesTo: "A common requirement for safety and embedded C across many industries.",
    coversCategories: ["dynamic-memory", "non-reentrant", "floating-point", "heavy-stdlib"],
    note: "Restricts dynamic memory and non-reentrant library calls, among others.",
  },
  {
    id: "misra-cpp",
    short: "MISRA C++ / AUTOSAR C++14",
    full: "MISRA C++:2008 and AUTOSAR C++14 (merged into MISRA C++:2023) — safety rules for C++.",
    family: "coding",
    appliesTo: "Safety-related C++ code.",
    coversCategories: ["cpp-exceptions", "cpp-rtti", "dynamic-memory"],
    note: "Limits exceptions, RTTI, and dynamic memory in safety code.",
  },
  {
    id: "cert-c",
    short: "SEI CERT C / C++",
    full: "SEI CERT C and C++ Coding Standards — secure coding rules.",
    family: "coding",
    appliesTo: "Code where security and robustness matter.",
    coversCategories: ["non-reentrant", "dynamic-memory"],
    note: "Flags unsafe library use and memory handling.",
  },
  // Functional-safety & domain certification
  {
    id: "iec-61508",
    short: "IEC 61508",
    full: "IEC 61508 — functional safety for industrial electronic systems (SIL 1\u20134).",
    family: "functional-safety",
    appliesTo: "Industrial and general safety products.",
    coversCategories: ["dynamic-memory", "timing", "floating-point"],
    note: "Higher safety levels often forbid dynamic memory after start-up and require timing proof.",
  },
  {
    id: "iso-26262",
    short: "ISO 26262",
    full: "ISO 26262 — functional safety for road vehicles (ASIL A\u2013D).",
    family: "functional-safety",
    appliesTo: "Automotive products.",
    coversCategories: ["dynamic-memory", "timing"],
    note: "Automotive safety levels drive coding and timing rules.",
  },
  {
    id: "iec-62304",
    short: "IEC 62304",
    full: "IEC 62304 — medical device software life cycle.",
    family: "functional-safety",
    appliesTo: "Medical device software.",
    coversCategories: [],
    note: "Sets process and evidence rules for medical software.",
  },
  {
    id: "do-178c",
    short: "DO-178C",
    full: "RTCA DO-178C (with DO-330/331/332) — airborne software (DAL A\u2013E).",
    family: "functional-safety",
    appliesTo: "Avionics and aircraft software.",
    coversCategories: ["dynamic-memory", "cpp-exceptions", "floating-point", "timing"],
    note: "Strict rules; many constructs are limited or must be justified.",
  },
  {
    id: "do-278a",
    short: "DO-278A",
    full: "RTCA DO-278A — ground and air-traffic software assurance.",
    family: "functional-safety",
    appliesTo: "Air-traffic and ground systems.",
    coversCategories: [],
    note: "The ground-system counterpart to DO-178C.",
  },
  {
    id: "do-254",
    short: "DO-254",
    full: "RTCA DO-254 — design assurance for airborne electronic hardware (FPGA/ASIC/boards).",
    family: "functional-safety",
    appliesTo: "Airborne electronic HARDWARE, not software. Applies only if the codec is realized in custom hardware.",
    coversCategories: [],
    note: "Governs the hardware, not this source. A software scan says nothing about hardware design assurance; this is the hardware partner's regime.",
  },
  {
    id: "en-50128",
    short: "EN 50128 / 50657",
    full: "EN 50128 and EN 50657 — railway control and protection software.",
    family: "functional-safety",
    appliesTo: "Rail systems.",
    coversCategories: ["dynamic-memory", "timing"],
    note: "Railway safety software rules.",
  },
  // Security & cybersecurity
  {
    id: "iso-21434",
    short: "ISO/SAE 21434",
    full: "ISO/SAE 21434 — road vehicle cybersecurity engineering.",
    family: "security",
    appliesTo: "Automotive cybersecurity.",
    coversCategories: ["networking"],
    note: "Applies when the device talks to a network.",
  },
  {
    id: "common-criteria",
    short: "Common Criteria",
    full: "ISO/IEC 15408 (Common Criteria) — security evaluation (EAL).",
    family: "security",
    appliesTo: "High-security products that need independent evaluation.",
    coversCategories: [],
    note: "Used by high-assurance separation kernels.",
  },
  {
    id: "do-326a",
    short: "DO-326A / DO-356A",
    full: "RTCA DO-326A (airworthiness security process) and DO-356A (security methods) — aircraft cybersecurity.",
    family: "security",
    appliesTo: "Airborne systems that must show cybersecurity airworthiness — including UAV/drone avionics.",
    coversCategories: ["networking"],
    note: "Requires a security risk assessment and security verification. The scan only hints at network-facing code; it is not a security case.",
  },
  // Portability & interface standards
  {
    id: "posix",
    short: "POSIX (IEEE 1003)",
    full: "IEEE 1003.1 and 1003.13 (POSIX PSE) — the portable operating-system interface.",
    family: "portability",
    appliesTo: "Code that uses OS services; helps it move between systems.",
    coversCategories: ["filesystem", "blocking-io", "posix-threads", "process-control", "networking"],
    note: "RTOSes expose only a subset; full POSIX is rarely available.",
  },
  {
    id: "face",
    short: "FACE Technical Standard",
    full: "The Open Group FACE Technical Standard — avionics software portability.",
    family: "portability",
    appliesTo: "Defense and avionics software that must be reusable across systems.",
    coversCategories: ["posix-threads", "filesystem"],
    note: "Defines portable interface segments for avionics.",
  },
];

export interface PathStep {
  n: number;
  title: string;
  detail: string;
}

export interface PathForward {
  note: string;
  summary: string;
  steps: PathStep[];
  bottomLine: string;
  bySeverity: { severity: "blocker" | "concern" | "note"; plain: string }[];
}

export const PATH_FORWARD: PathForward = {
  note: "Written in plain language (about a grade-6 reading level).",
  summary:
    "This tool reads your code and warns you about things that often break when software moves to a real-time system (RTOS). It does not prove your code works on the target. Here is the plan to get to real proof.",
  steps: [
    {
      n: 1,
      title: "Fix the red items first",
      detail:
        "Red items, called blockers, will not work on the target as-is \u2014 like opening files, starting other programs, or using PC-only threads. Change them or take them out of the portable core.",
    },
    {
      n: 2,
      title: "Check the yellow items",
      detail:
        "Yellow items, called concerns, may work, but only with the right setup. Look at each one and decide how to handle it for your target.",
    },
    {
      n: 3,
      title: "Build with the target's compiler",
      detail:
        "Compile the code with the tools for your real chip and RTOS. If it does not build, it cannot run. This is the first real test.",
    },
    {
      n: 4,
      title: "Run the target's test suite",
      detail:
        "Run the RTOS test suite (for example, Zephyr's ztest and twister, or a CMSIS-RTOS2 check). Make sure the code does the right thing on the target, not just on a PC.",
    },
    {
      n: 5,
      title: "Measure on real hardware",
      detail:
        "Run on the real chip and write down how fast it is and how much memory it uses. Check that it stays inside the target's limits.",
    },
    {
      n: 6,
      title: "Save the proof",
      detail:
        "Keep the build notes, test results, and measurements together in one package. This is the evidence others will check.",
    },
  ],
  bottomLine:
    "Until steps 3 to 6 are done on the real target, no one can say the code is RTOS-ready. This scan is the start of the path, not the finish.",
  bySeverity: [
    { severity: "blocker", plain: "Must fix. This will not work on the target as-is." },
    { severity: "concern", plain: "Check carefully. May work only with the right setup." },
    { severity: "note", plain: "Be aware. Usually fine, but worth a look on small or strict targets." },
  ],
};

export interface ScoredDeliverable extends Deliverable {
  flagged: number;
}

export interface ScoredRegulation extends Regulation {
  flagged: number;
}

export interface RequirementsReport {
  deliverables: ScoredDeliverable[];
  regulations: ScoredRegulation[];
}

/**
 * Join the deterministic requirement + regulation maps to a scan's per-category
 * finding counts. Pure function — same scan in, same report out.
 */
export function buildRequirementsReport(scan: RtosScanResult): RequirementsReport {
  const byCat = scan.byCategory ?? {};
  const sum = (cats: string[]) =>
    cats.reduce((acc, c) => acc + (byCat[c] ?? 0), 0);

  return {
    deliverables: SOW_DELIVERABLES.map((d) => ({
      ...d,
      flagged: sum(d.relatedCategories),
    })),
    regulations: REGULATIONS.map((r) => ({
      ...r,
      flagged: sum(r.coversCategories),
    })),
  };
}
