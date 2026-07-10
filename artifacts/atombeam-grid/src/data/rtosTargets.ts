// rtosTargets.ts — honest RTOS-target compliance posture for the Edge Verification Gate.
//
// STRICT-HONESTY CONTRACT (read before editing):
//  - The harness proves a PORTABILITY BOUNDARY (OS-independent C++ core) + codec
//    correctness on the build host. It does NOT run on, and does NOT certify for, any
//    RTOS below. The cert regimes listed are each TARGET's OWN posture (what that RTOS
//    carries or pursues), NOT Guardian Posse's. They are reproduced as the gate criteria a
//    deployment would have to clear — never as a claim Guardian Posse has cleared them.
//  - `targetCert` describes the RTOS product's certification posture (verified via the
//    vendors' public material; standards posture re-verified 2026-06-07).
//  - `atomBeamStatus` is Guardian Posse's HONEST position toward that target today:
//    boundary < precondition < unproven < conditional. Nothing here is "ready",
//    "certified", or "qualified" for any vertical absent separate written validation.
//  - Override Rule: a named customer's required RTOS overrides this shortlist; the
//    shortlist is a default starting set, not an exhaustive or fixed commitment.

export type AtomBeamStatus = "boundary" | "precondition" | "unproven" | "conditional";

export type TargetCertStatus =
  | "certified" // the RTOS product ships safety/security-certified configurations
  | "pursuing" // actively working toward certification, not yet certified
  | "qualifiable" // no vendor cert, but a documented qualification/heritage path
  | "uncertified"; // no safety/security certification posture

export type TargetTier =
  | "portability-boundary" // the OS-independent core the harness actually proves
  | "open-rtos-proof" // open RTOSes used to demonstrate the portability proof
  | "commercial-primary" // primary commercial safety RTOS targets
  | "high-assurance-conditional" // only when a customer's assurance level demands it
  | "optional-posix"; // optional POSIX/heritage RTOSes by request

export interface StatusMeta {
  label: string;
  blurb: string;
  badge: string;
  dot: string;
}

export const ATOMBEAM_STATUS_META: Record<AtomBeamStatus, StatusMeta> = {
  boundary: {
    label: "Boundary — proven",
    blurb:
      "The OS-independent boundary the harness actually proves (freestanding, no heap, no OS dependency).",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  precondition: {
    label: "Precondition met",
    blurb:
      "Portability precondition is demonstrated against this class; integration onto the target is not yet performed.",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  unproven: {
    label: "Unproven — feasibility gate open",
    blurb:
      "A named primary target. No build, run, or measurement on it yet; the feasibility gate is not cleared.",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
  conditional: {
    label: "Conditional — on demand only",
    blurb:
      "Pursued only when a customer's assurance level requires it, under separate written validation. Not in scope by default.",
    badge: "border-zinc-500/40 bg-zinc-500/10 text-zinc-300",
    dot: "bg-zinc-400",
  },
};

export const TARGET_CERT_META: Record<TargetCertStatus, { label: string; badge: string }> = {
  certified: {
    label: "Vendor-certified configurations",
    badge: "border-primary/40 bg-primary/5 text-primary/90",
  },
  pursuing: {
    label: "Certification in progress",
    badge: "border-amber-500/40 bg-amber-500/5 text-amber-300/90",
  },
  qualifiable: {
    label: "Qualification / heritage path",
    badge: "border-sky-500/40 bg-sky-500/5 text-sky-300/90",
  },
  uncertified: {
    label: "No safety certification",
    badge: "border-zinc-600/40 bg-zinc-600/5 text-zinc-300/90",
  },
};

export const TIER_META: Record<TargetTier, { label: string; order: number }> = {
  "portability-boundary": { label: "Portability boundary (proven)", order: 0 },
  "open-rtos-proof": { label: "Open-RTOS portability proof", order: 1 },
  "commercial-primary": { label: "Primary commercial targets", order: 2 },
  "high-assurance-conditional": { label: "High-assurance (conditional)", order: 3 },
  "optional-posix": { label: "Optional POSIX / heritage", order: 4 },
};

export interface RtosTarget {
  id: string;
  name: string;
  vendor: string;
  tier: TargetTier;
  license: string;
  /** The target RTOS's OWN certification posture — not Guardian Posse's. */
  targetCert: TargetCertStatus;
  /** Citable standards / cert regimes that THIS target carries or pursues. */
  standards: string[];
  /** Guardian Posse's honest position toward this target today. */
  atomBeamStatus: AtomBeamStatus;
  /** One honest line on why this status — what is proven vs. not. */
  note: string;
}

/**
 * Standards posture re-verified against vendor public material on 2026-06-07.
 * Each `standards` entry is the TARGET's claim, reproduced as gate criteria.
 */
export const RTOS_TARGETS: RtosTarget[] = [
  {
    id: "portable-core",
    name: "Portable C/C++ core (freestanding)",
    vendor: "Guardian Posse reference codec",
    tier: "portability-boundary",
    license: "Reference harness (this repo)",
    targetCert: "uncertified",
    standards: [
      "ISO/IEC 9899 (C) / ISO/IEC 14882 (C++17)",
      "Freestanding conformance (no hosted libc)",
      "MISRA-aligned: no heap, no exceptions, no RTTI",
    ],
    atomBeamStatus: "boundary",
    note: "This is the boundary the gate actually proves: the core compiles freestanding-strict, links no heap/OS/libc symbols, is deterministic, and respects its output bound.",
  },
  {
    id: "zephyr",
    name: "Zephyr RTOS",
    vendor: "Linux Foundation / Zephyr Project",
    tier: "open-rtos-proof",
    license: "Apache-2.0",
    targetCert: "pursuing",
    standards: [
      "Pursuing IEC 61508 SIL 3 (Zephyr Safety; not yet certified)",
      "POSIX subset (IEEE 1003.13 PSE)",
      "Long-term-support (LTS) release line",
    ],
    atomBeamStatus: "precondition",
    note: "Open target for the first on-device portability proof. Zephyr is pursuing — not holding — IEC 61508; our gate does not yet build or run the core under Zephyr.",
  },
  {
    id: "freertos",
    name: "FreeRTOS",
    vendor: "Amazon Web Services",
    tier: "open-rtos-proof",
    license: "MIT",
    targetCert: "qualifiable",
    standards: [
      "MISRA C compliance (kernel)",
      "SafeRTOS variant pre-certified: IEC 61508 SIL 3, IEC 62304, ISO 26262",
      "Broad MCU portability",
    ],
    atomBeamStatus: "precondition",
    note: "Open target for MCU-class portability, and the one target with a runnable layer today: a telemetry encode→queue→decode demonstrator builds and runs under the real FreeRTOS scheduler via its GCC/POSIX (Linux) simulator port on the build host — real tasks, a real queue, the edge gate + codec in the loop. That is a portability + functional proof only: NOT execution on MCU hardware, NOT a WCET/footprint proof, NOT certification. Base FreeRTOS is not safety-certified; the separate SafeRTOS product is.",
  },
  {
    id: "vxworks",
    name: "VxWorks",
    vendor: "Wind River",
    tier: "commercial-primary",
    license: "Commercial",
    targetCert: "certified",
    standards: [
      "VxWorks Cert Edition",
      "DO-178C, IEC 61508, IEC 62304, ISO 26262",
    ],
    atomBeamStatus: "precondition",
    note: "Primary commercial avionics/industrial target. The cert regimes are VxWorks's. Guardian Posse now has a structural compile + run check (native/vxworks-harness/, GCC + stub taskLib/msgQLib headers, no Wind River toolchain) proving the integration layer type-checks and the codec round-trips under a VxWorks-shaped task/msgQ model — a precondition, not a wr-cc build, on-target run, or certification.",
  },
  {
    id: "qnx",
    name: "QNX Neutrino",
    vendor: "BlackBerry QNX",
    tier: "commercial-primary",
    license: "Commercial",
    targetCert: "certified",
    standards: [
      "QNX OS for Safety: ISO 26262 ASIL D, IEC 61508 SIL 3",
      "IEC 62304 Class C, ISO/SAE 21434 (TÜV-assessed)",
      "POSIX (PSE52)",
    ],
    atomBeamStatus: "precondition",
    note: "Primary commercial POSIX alternate (automotive/medical). Certifications are QNX's product posture. Guardian Posse now has a structural compile + run check (native/qnx-harness/, GCC + stub Neutrino ChannelCreate/MsgSend/MsgReceive/MsgReply headers, no QNX SDP) proving the integration layer type-checks and the codec round-trips under a QNX-shaped message-passing model — a precondition, not a qcc build, on-target run, or certification. The stub IPC is a simulated loopback, not QNX's real zero-copy transport.",
  },
  {
    id: "integrity-178",
    name: "INTEGRITY-178 tuMP",
    vendor: "Green Hills Software",
    tier: "high-assurance-conditional",
    license: "Commercial",
    targetCert: "certified",
    standards: [
      "DO-178C DAL A",
      "Common Criteria EAL 6+ (high-robustness)",
      "FACE Technical Standard",
    ],
    atomBeamStatus: "conditional",
    note: "High-assurance separation-kernel target. In scope only when a customer's assurance level requires it, under separate written validation — not a default deliverable.",
  },
  {
    id: "lynxos-178",
    name: "LynxOS-178",
    vendor: "Lynx Software Technologies",
    tier: "high-assurance-conditional",
    license: "Commercial",
    targetCert: "certified",
    standards: ["DO-178C DAL A", "POSIX conformance", "FACE Technical Standard"],
    atomBeamStatus: "conditional",
    note: "High-assurance avionics alternate. Same conditional posture as INTEGRITY-178: pursued on demand, gated by separate written validation per deployment.",
  },
  {
    id: "nuttx",
    name: "Apache NuttX",
    vendor: "Apache Software Foundation",
    tier: "optional-posix",
    license: "Apache-2.0",
    targetCert: "uncertified",
    standards: ["POSIX / ANSI compliance (IEEE 1003.1 subset)", "Small-footprint MCU/MPU"],
    atomBeamStatus: "precondition",
    note: "Optional POSIX target by request. No safety certification posture; useful as an additional open portability proof, not as a certified platform.",
  },
  {
    id: "rtems",
    name: "RTEMS",
    vendor: "RTEMS Project / OAR",
    tier: "optional-posix",
    license: "BSD-style (modified GPL w/ linking exception)",
    targetCert: "qualifiable",
    standards: [
      "POSIX / BSD sockets",
      "Spaceflight heritage (NASA/ESA missions)",
      "FACE + DO-178 qualification path (project-supported)",
    ],
    atomBeamStatus: "precondition",
    note: "Optional space/heritage target by request. Strong flight heritage and a qualification path, but no turnkey vendor certificate; not yet exercised by our gate.",
  },
];

export const OVERRIDE_RULE =
  "Override Rule — a named customer's required RTOS supersedes this shortlist. " +
  "The targets above are a default starting set chosen for portability proof and " +
  "regulatory relevance, not an exhaustive or fixed commitment. If your program " +
  "mandates a specific platform, that platform becomes the gate target and this list " +
  "adjusts accordingly.";

export function targetsByTier(): { tier: TargetTier; targets: RtosTarget[] }[] {
  const tiers = (Object.keys(TIER_META) as TargetTier[]).sort(
    (a, b) => TIER_META[a].order - TIER_META[b].order,
  );
  return tiers
    .map((tier) => ({ tier, targets: RTOS_TARGETS.filter((t) => t.tier === tier) }))
    .filter((g) => g.targets.length > 0);
}
