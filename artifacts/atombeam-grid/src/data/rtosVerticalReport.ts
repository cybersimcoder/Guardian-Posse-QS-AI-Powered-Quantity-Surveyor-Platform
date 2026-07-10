// rtosVerticalReport.ts — vertical-to-RTOS recommendation report for the
// consolidated "RTOS Compliance" page.
//
// STRICT-HONESTY CONTRACT (read before editing):
//  - This file does NOT introduce new Guardian Posse status claims. `atomBeamStatus`
//    values referenced here MUST match the corresponding entry in rtosTargets.ts
//    at all times — this is a re-projection (by vertical) of that single source
//    of truth, not a second ledger. If rtosTargets.ts changes a status, this
//    file's `note` fields must be re-checked for drift.
//  - `regulations` are the regime the VERTICAL/TARGET carries — never a claim
//    Guardian Posse has cleared them. `patents` cite this portfolio's own inventions
//    that provide the evidence/attestation mechanism relevant to that regime
//    (e.g. CRTA underlies every attestation; PCEB is the evidence-binding
//    primitive; the RoE gate is DoD-specific).
//  - `dockerPosture` / `sdkPosture` describe integration surface, never
//    on-target execution or certification.
//  - Verified against rtosTargets.ts and the native/*-harness READMEs on 2026-07-09.

export type VerticalId = "maritime" | "dod-federal" | "freertos-commercial";

export interface VerticalRegulation {
  code: string;
  authority: string;
  governs: string;
}

export interface VerticalPatentRef {
  num: number;
  title: string;
  relevance: string;
}

export interface VerticalTargetRec {
  /** id into RTOS_TARGETS */
  targetId: string;
  rank: number;
  rationale: string;
}

export interface VerticalReport {
  id: VerticalId;
  order: number;
  label: string;
  tagline: string;
  summary: string;
  recommended: VerticalTargetRec[];
  regulations: VerticalRegulation[];
  patents: VerticalPatentRef[];
  dockerPosture: string;
  sdkPosture: string;
  honestGap: string;
}

export const VERTICAL_REPORTS: VerticalReport[] = [
  {
    id: "maritime",
    order: 0,
    label: "Maritime",
    tagline: "Shipboard, unmanned-maritime, and tactical-terminal embedded nodes",
    summary:
      "Embedded Linux is the only maritime-relevant target with a real, running pthread " +
      "integration proof today (native/maritime-linux-harness — real glibc pthreads on the " +
      "build host, not stub headers). VxWorks and INTEGRITY-178 remain the naval-grade path " +
      "for combatant-system nodes that require a certified kernel, but Guardian Posse has performed " +
      "no maritime-specific build, run, or measurement against either — they are carried here " +
      "as the next tier, not a current recommendation.",
    recommended: [
      {
        targetId: "vxworks",
        rank: 1,
        rationale:
          "Structural compile + run precondition exists (native/vxworks-harness). This is the " +
          "naval/combatant-system default for programs that require a certified commercial RTOS " +
          "(e.g. CANES / NIEF-class nodes); no maritime-specific integration has been built yet.",
      },
      {
        targetId: "integrity-178",
        rank: 2,
        rationale:
          "Conditional — only in scope when a customer's assurance level (e.g. a DAL A / EAL 6+ " +
          "combatant-system boundary) requires a separation kernel. Not a default deliverable.",
      },
    ],
    regulations: [
      {
        code: "IACS UR E22",
        authority: "International Association of Classification Societies",
        governs: "Software quality assurance for onboard computer-based systems.",
      },
      {
        code: "IACS UR E27 / IMO MSC.428(98)",
        authority: "IACS / IMO",
        governs: "Cyber-resilience of shipboard OT/IT systems.",
      },
      {
        code: "IEC 61508",
        authority: "IEC",
        governs: "Functional safety integrity level (SIL) assignment for safety-relevant onboard functions.",
      },
      {
        code: "DoD RMF (DoDI 8510.01)",
        authority: "DoD CIO",
        governs: "Authority to Operate (ATO) accreditation for any Navy/USMC network-attached node.",
      },
    ],
    patents: [
      {
        num: 1,
        title: "Codeword Round-Trip Attestation (CRTA)",
        relevance:
          "The tamper-evidence primitive any maritime deployment's evidence chain would rest on — proves the codec's round-trip integrity, not the platform's certification.",
      },
      {
        num: 55,
        title: "PCM Compliance Evidence Binding (PCEB)",
        relevance:
          "Classifies and hash-chains a compliance-evidence claim against a named standard/control (e.g. IACS UR E27) so an 'evidenced' claim always carries a real artifact — rejects unsupported claims before any receipt is emitted.",
      },
    ],
    dockerPosture:
      "Embedded Linux is the only maritime target where Docker is a realistic deployment " +
      "surface (VxWorks/INTEGRITY-178 ship as bare RTOS images, not container hosts). The " +
      "Raspberry Pi + Docker pattern already demonstrated on /verigate-integration §4 " +
      "(volume-mounted .cb codebook files, CRTA_KEY as a Docker secret) is the template a " +
      "shipboard Linux gateway/edge-compute node would reuse — not yet built against a real " +
      "shipboard board or BSP.",
    sdkPosture:
      "The SDK → RTOS Compatibility Validator (/rtos-sdk) accepts a maritime integrator's SDK " +
      "source today and flags portability blockers against the same target list (embedded Linux, " +
      "VxWorks, INTEGRITY-178); it is a static, advisory signal — not a shipboard qualification.",
    honestGap:
      "No IACS type approval, no IMO MSC.428(98) cyber-resilience assessment, and no DoD RMF " +
      "package has been initiated for any maritime deployment. No timing (WCET) or footprint " +
      "measurement exists on maritime-representative hardware. See MaritimeCertPosture below " +
      "(§6 of the full RTOS specification at /rtos) for the itemized pipeline.",
  },
  {
    id: "dod-federal",
    order: 1,
    label: "DoD / Federal",
    tagline: "Avionics, ground-vehicle, and C2 nodes under DoD or federal-contract obligations",
    summary:
      "VxWorks Cert Edition is the primary commercial target — Wind River carries the broadest " +
      "certified-configuration footprint (DO-178C, IEC 61508, IEC 62304, ISO 26262) and Guardian Posse " +
      "has a structural compile+run precondition against it. QNX OS for Safety is the primary " +
      "commercial alternate. INTEGRITY-178 tuMP and LynxOS-178 (DO-178C DAL A, Common Criteria " +
      "EAL 6+, FACE Technical Standard) are reserved for the highest-assurance separation-kernel " +
      "tier and pursued only when a named program requires it.",
    recommended: [
      {
        targetId: "vxworks",
        rank: 1,
        rationale:
          "Widest DoD/federal certified-configuration footprint (DO-178C, IEC 61508, IEC 62304, " +
          "ISO 26262). Structural precondition proven; no wr-cc build or on-target run performed.",
      },
      {
        targetId: "qnx",
        rank: 2,
        rationale:
          "Commercial primary alternate (ISO 26262 ASIL D, IEC 61508 SIL 3, IEC 62304 Class C). " +
          "Structural precondition proven with a simulated-loopback IPC stub, not QNX's real transport.",
      },
      {
        targetId: "integrity-178",
        rank: 3,
        rationale:
          "DO-178C DAL A + Common Criteria EAL 6+ separation kernel — conditional, on-demand only, " +
          "for programs whose assurance level requires it. No build or run performed.",
      },
      {
        targetId: "lynxos-178",
        rank: 4,
        rationale:
          "DO-178C DAL A avionics alternate to INTEGRITY-178, same conditional posture. No build " +
          "or run performed.",
      },
    ],
    regulations: [
      {
        code: "DO-178C (+ DO-330/331/356A)",
        authority: "RTCA",
        governs: "Software Design Assurance Level (DAL) certification for airborne systems.",
      },
      {
        code: "FACE Technical Standard",
        authority: "The Open Group (Future Airborne Capability Environment)",
        governs: "Portable software component conformance for DoD avionics.",
      },
      {
        code: "Common Criteria (ISO/IEC 15408)",
        authority: "NIAP / Common Criteria consortium",
        governs: "EAL evaluation of separation-kernel and high-assurance platforms.",
      },
      {
        code: "DoD 3000.09",
        authority: "Office of the Secretary of Defense",
        governs: "Autonomy in weapon systems — rules-of-engagement (RoE) review before employment.",
      },
      {
        code: "CMMC 2.0 / NIST SP 800-171",
        authority: "DoD CIO",
        governs: "Controlled Unclassified Information (CUI) safeguarding for any DIB contractor system.",
      },
      {
        code: "DFARS 252.204-7012 / -7019 / -7020 / -7021",
        authority: "DFARS",
        governs: "Safeguarding covered defense information and CMMC assessment/reporting obligations.",
      },
    ],
    patents: [
      {
        num: 1,
        title: "Codeword Round-Trip Attestation (CRTA)",
        relevance:
          "Attestation primitive underlying every DoD/federal evidence chain in this portfolio — proves codec round-trip integrity per frame.",
      },
      {
        num: 32,
        title: "Rules-of-Engagement (RoE) Compliance Gate",
        relevance:
          "Runs DoD 3000.09 / LOAC rule checks after each CRTA verification; a BLOCK-tier rule overrides the verdict to REJECTED. Preparing — not yet filed.",
      },
      {
        num: 55,
        title: "PCM Compliance Evidence Binding (PCEB)",
        relevance:
          "Binds a compliance-evidence claim to a named regulation/control (e.g. a DFARS clause or DO-178C objective) and only emits a receipt for a valid, artifact-backed claim.",
      },
      {
        num: 37,
        title: "Rotor CRTA",
        relevance:
          "Extends CRTA to bind geometric/orientation state into the attestation chain — relevant to any DoD program with humanoid or gimbaled sensorimotor telemetry.",
      },
    ],
    dockerPosture:
      "Docker applies to the build/CI toolchain and to any Linux-based ground-station or gateway " +
      "component (per the /verigate-integration §4 Raspberry Pi + Docker pattern) — it is not a " +
      "deployment surface on VxWorks, QNX, INTEGRITY-178, or LynxOS-178 themselves, which ship as " +
      "native RTOS images, not container hosts.",
    sdkPosture:
      "The SDK → RTOS Compatibility Validator (/rtos-sdk) scans a program's SDK against all four " +
      "DoD/federal targets and includes a VeriGate Connect panel for provisioning per-device keys " +
      "ahead of a build — an advisory static signal, never a substitute for DO-178C tool " +
      "qualification or a C3PAO/CMMC assessment.",
    honestGap:
      "No wr-cc, qcc, or Green Hills/Lynx toolchain build has been performed on any target. No " +
      "DAL, EAL, or CMMC certification has been sought. The RoE Compliance Gate (#32) is a live " +
      "demo mechanism (/neurpac-c2), not a fielded weapon-system safety interlock. See §5 of the " +
      "full RTOS specification (/rtos) for the itemized VxWorks pipeline.",
  },
  {
    id: "freertos-commercial",
    order: 2,
    label: "FreeRTOS — commercial & MCU-class",
    tagline: "Commercial edge sensors, industrial/IoT telemetry, and non-flight-critical field devices",
    summary:
      "FreeRTOS (MIT-licensed, AWS-stewarded) is the broadest MCU-portability target and the " +
      "only one with a functioning, real-scheduler runtime demonstrator today: a telemetry " +
      "encode→queue→decode pipeline builds and runs under the actual FreeRTOS kernel via its " +
      "GCC/POSIX simulator port, and a SafeRTOS-safe API subset of that same integration is " +
      "additionally proven to compile AND run under static-only allocation (no heap, no task " +
      "deletion, no dynamic queue/timer creation) — a portability precondition for a future " +
      "SafeRTOS-certified port, not SafeRTOS itself.",
    recommended: [
      {
        targetId: "freertos",
        rank: 1,
        rationale:
          "Base FreeRTOS is uncertified but the broadest commercial MCU target; use for general " +
          "telemetry, industrial IoT, and non-safety field devices where no SIL/DAL claim is needed.",
      },
    ],
    regulations: [
      {
        code: "SafeRTOS variant — IEC 61508 SIL 3 / IEC 62304 / ISO 26262",
        authority: "WITTENSTEIN high integrity systems",
        governs:
          "Pre-certified safety configurations of the separate, licensed SafeRTOS product — NOT " +
          "base FreeRTOS, and not something this repo can build against or certify.",
      },
      {
        code: "MISRA C",
        authority: "MISRA Consortium",
        governs: "Coding-standard compliance the FreeRTOS kernel itself claims.",
      },
    ],
    patents: [
      {
        num: 1,
        title: "Codeword Round-Trip Attestation (CRTA)",
        relevance:
          "Same attestation primitive used across every target; on FreeRTOS it runs live inside the telemetry demonstrator's encode→queue→decode loop.",
      },
      {
        num: 55,
        title: "PCM Compliance Evidence Binding (PCEB)",
        relevance:
          "Would bind a future SafeRTOS-subset conformance claim to IEC 61508/62304 controls once a licensed SafeRTOS build exists — not yet exercised for FreeRTOS in this repo.",
      },
    ],
    dockerPosture:
      "The FreeRTOS POSIX/GCC simulator build and the SafeRTOS-subset conformance/run gate both " +
      "execute as ordinary Linux host binaries (native/atombeam-codec-harness/freertos), so they " +
      "run unmodified inside the same Docker build/CI image used elsewhere in this repo. On real " +
      "MCU hardware, FreeRTOS itself is not a container host — Docker's role there is limited to " +
      "the cross-compilation toolchain, not the deployed target.",
    sdkPosture:
      "The SDK → RTOS Compatibility Validator (/rtos-sdk) flags FreeRTOS-specific portability " +
      "blockers (e.g. dynamic allocation calls that would violate the SafeRTOS-safe subset) before " +
      "a customer commits to a port — an advisory static + example-fixture signal.",
    honestGap:
      "No MCU hardware run, WCET measurement, or footprint characterization has been performed. " +
      "The SafeRTOS product itself is licensed and has never been built against in this repo — " +
      "the 'SafeRTOS-subset' gates prove an API-subset precondition, not SafeRTOS conformance. " +
      "See §2 of the full RTOS specification (/rtos) for the live gate report.",
  },
];

export function sortedVerticals(): VerticalReport[] {
  return [...VERTICAL_REPORTS].sort((a, b) => a.order - b.order);
}
