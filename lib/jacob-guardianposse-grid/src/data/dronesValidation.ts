// dronesValidation.ts — the repeatable SDK-validation method + a context-aware
// path forward with honest projections.
//
// STRICT-HONESTY CONTRACT (read before editing):
//  - This is a METHODOLOGY, not an accredited or regulator-issued standard. It
//    describes how validation evidence is SUPPOSED to be produced so the process
//    is duplicatable across any SDK — it does not confer compliance.
//  - Each method step is grounded in a real regime objective, but satisfying a
//    step is engineering evidence, never a certification, a DAL, or a SIL.
//  - Projections are PROJECTIONS, not commitments or schedules. A likelihood
//    reflects engineering confidence given what is already re-derivable IN THIS
//    REPO — never the likelihood of a certification verdict, which is owned by an
//    assessor and is out of scope here.
//  - Never predict a "pass" of any certification. Project only posture MOVEMENT
//    (e.g. host-precondition → on-target evidence) and the artifact it yields,
//    with the gating blocker named.

import { PIPELINE, pipelineCounts, type PipelineStatus } from "./dronesCert";

/* ------------------------------------------------------------------ *
 * 1. The method — a duplicatable, regime-grounded validation protocol
 * ------------------------------------------------------------------ */

export interface MethodStep {
  /** Stable key, e.g. "M1". */
  k: string;
  /** What you do. */
  name: string;
  /** The regime objective(s) this step serves — the "by the regs" grounding. */
  basis: string;
  /** The reviewable artifact the step is required to emit. */
  produces: string;
  /** The objective, ideally machine-checkable, pass condition. */
  gate: string;
  /** Why the step is duplicatable to any SDK, not bespoke to this one. */
  reusable: string;
}

export const METHOD_INTRO =
  "A validation result is only as trustworthy as the process that produced it. This is that " +
  "process, written down so any SDK can be run through it the same way and produce the same " +
  "kind of evidence — each step grounded in a real certification objective. It sets a standard " +
  "for how the work is supposed to be done; it is a method, not an accredited standard, and " +
  "clearing a step is engineering evidence, never compliance.";

export const METHOD: MethodStep[] = [
  {
    k: "M1",
    name: "Establish the portability boundary",
    basis:
      "DO-178C robustness & IEC 61508 architectural constraint objectives favour code with no heap and no hidden host dependencies.",
    produces: "A machine-checked boundary report: strict-freestanding compile + allowlist symbol/header scan.",
    gate: "Strict-freestanding compile is clean and the binary links zero disallowed OS/libc symbols or headers.",
    reusable: "Point the same allowlist scanner and freestanding flags at any SDK's core — the boundary is defined by the allowlist, not by this codec.",
  },
  {
    k: "M2",
    name: "Prove correctness and determinism",
    basis:
      "DO-178C verification objectives and reproducibility: identical inputs must yield identical, correct outputs.",
    produces: "A known-answer + round-trip correctness gate and a repeated-run determinism check.",
    gate: "Known-answer vectors match and repeated runs are bit-for-bit identical.",
    reusable: "Supply the SDK's own test vectors; the harness shape is unchanged.",
  },
  {
    k: "M3",
    name: "Pin a reproducible build",
    basis:
      "DO-178C configuration management and DO-330 tool control: the result must be regenerable, not a one-off.",
    produces: "A reproducible build manifest — fixed flags, pinned toolchain, regenerable report that fails loudly on a missing tool.",
    gate: "Same inputs reproduce the same report; a skipped check never reads as a pass.",
    reusable: "The same recipe wraps any SDK; only the source under test changes.",
  },
  {
    k: "M4",
    name: "Cross the target toolchain boundary",
    basis:
      "Portability evidence and FACE-style interface discipline: the boundary must hold against the target's own libc and ABI.",
    produces: "A target-toolchain build log (e.g. the RTOS SDK's compiler over the same freestanding core).",
    gate: "Clean build under the target toolchain with the portability boundary intact.",
    reusable: "Swap in any target toolchain; the boundary proof from M1 is what carries over.",
  },
  {
    k: "M5",
    name: "Validate on-target conformance",
    basis:
      "DO-178C target-based verification — the level of evidence CMSIS-RTOS2 validation and ztest/twister produce.",
    produces: "An on-target conformance log: the core exercised from the RTOS scheduler under a conformance harness.",
    gate: "All correctness vectors pass while running inside a target image, driven by the scheduler.",
    reusable: "Re-run per RTOS; the vector set and pass criteria are shared.",
  },
  {
    k: "M6",
    name: "Characterize timing and footprint",
    basis:
      "IEC 61508 WCET and DO-178C timing objectives: determinism and timing claims require measurement on hardware.",
    produces: "A worst-case timing and memory-footprint dataset on representative hardware.",
    gate: "Measured worst-case path and footprint are bounded within the declared budget.",
    reusable: "Repeat per board; the measurement protocol is identical.",
  },
];

/* ------------------------------------------------------------------ *
 * 2. Context-aware path forward — projections from the current state
 * ------------------------------------------------------------------ */

export type Likelihood = "well-founded" | "plausible" | "contingent";

export interface LikelihoodMeta {
  label: string;
  blurb: string;
  badge: string;
  dot: string;
}

export const LIKELIHOOD_META: Record<Likelihood, LikelihoodMeta> = {
  "well-founded": {
    label: "Well-founded",
    blurb:
      "The engineering precondition is already re-derivable in this repo, so the step is high-confidence as engineering — still not a certification verdict.",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  plausible: {
    label: "Plausible",
    blurb:
      "Reasonable given current context but unproven; depends on resources Guardian Posse can obtain (e.g. a licensed toolchain).",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  contingent: {
    label: "Contingent",
    blurb:
      "Depends on owners, assessors, or hardware Guardian Posse does not control; cannot be projected with confidence from here.",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
};

export interface Projection {
  /** The method step this move advances. */
  step: string;
  /** The concrete next instruction. */
  action: string;
  /** The posture/stage movement projected — never a certification pass. */
  movesTo: string;
  /** The artifact the action is projected to yield. */
  evidence: string;
  likelihood: Likelihood;
  /** WHY this projection holds, grounded in current in-repo context. */
  rationale: string;
  /** What gates or could change it. */
  blockers: string[];
}

export const PATH_INTRO =
  "Given what is already proven in this repo, here is the projected path forward — the next " +
  "actions, the evidence each is expected to yield, and an honest read on how confident that " +
  "projection is. Confidence is about the engineering step under current context, not about any " +
  "certification verdict, which an assessor owns.";

export const PROJECTIONS: Projection[] = [
  {
    step: "M4",
    action:
      "Compile the freestanding core under a licensed Wind River VSB with wr-cc, using the committed DKM/RTP build profiles.",
    movesTo: "Stage 3 (scaffolded) → on-target build evidence on VxWorks.",
    evidence: "A VxWorks-toolchain build log over the unchanged freestanding core.",
    likelihood: "well-founded",
    rationale:
      "The freestanding boundary is already proven on the build host (M1–M3 cleared), so compiling under wr-cc is projected to surface only toolchain-flag and ABI deltas — not algorithmic or dependency changes.",
    blockers: ["A licensed Wind River Workbench / VxWorks Source Build (none in this repo)."],
  },
  {
    step: "M5",
    action:
      "Load the built module into a VxWorks Cert Edition image and exercise the codec from the RTOS scheduler under a conformance harness.",
    movesTo: "On-target conformance evidence; closes the open feasibility gate.",
    evidence: "An on-target conformance log mirroring the host correctness vectors.",
    likelihood: "plausible",
    rationale:
      "The same known-answer vectors already pass on the host; running them on target is expected to reproduce them, but scheduler interaction and image configuration are unproven until run.",
    blockers: ["A configured VxWorks target image", "Scheduler-integration shim validation"],
  },
  {
    step: "M6",
    action:
      "Measure worst-case path timing and memory footprint on representative UAV avionics hardware.",
    movesTo: "A timing/footprint dataset — the precondition for any determinism or timing claim.",
    evidence: "Worst-case timing and footprint measurements on hardware.",
    likelihood: "contingent",
    rationale:
      "Determinism holds logically on the host, but worst-case timing is a property of the hardware and toolchain, which cannot be projected without the board in hand.",
    blockers: ["Representative avionics hardware", "A timing-measurement harness"],
  },
  {
    step: "M6+",
    action:
      "Assemble each regime's evidence package (DO-178C life-cycle data, IEC 61508 SIL evidence, DO-326A/356A security case) and engage the owners.",
    movesTo: "Per-framework evidence ready for assessment — not an assessment outcome.",
    evidence: "Regime-specific evidence packages with named owners.",
    likelihood: "contingent",
    rationale:
      "Producing the data is in scope; acceptance is owned by a DER/ODA, a safety assessor, the hardware partner (DO-254), and the operating org (CMMC) — none of which Guardian Posse controls.",
    blockers: ["DAL/SIL assignment", "Assessor / C3PAO engagement", "Hardware-partner and operating-org adoption"],
  },
];

/* ------------------------------------------------------------------ *
 * 3. Current context — derived, so the path stays honest to the data
 * ------------------------------------------------------------------ */

export interface ValidationContext {
  counts: Record<PipelineStatus, number>;
  total: number;
  /** Plain-language read of where things stand right now. */
  summary: string;
}

export function currentContext(): ValidationContext {
  const counts = pipelineCounts();
  const total = PIPELINE.length;
  const summary =
    `${counts.proven} of ${total} stages are re-derivable on the build host today, ` +
    `${counts.scaffolded} is committed as a template awaiting a licensed toolchain, and ` +
    `${counts["not-started"]} remain honestly ahead on the target.`;
  return { counts, total, summary };
}
