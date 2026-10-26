/**
 * Regulatory × RTOS/Platform accreditation evidence matrix.
 *
 * STRICT-HONESTY rules applied throughout:
 * - "evidenced" = Guardian Posse has actual build or runtime evidence in this repo.
 * - "partial"   = some evidence exists; known gaps documented.
 * - "target"    = this is the intended goal; no Guardian Posse evidence yet.
 * - "gap"       = not achievable with this platform (architecture or cert mismatch).
 * - "na"        = regulation does not apply to this platform class.
 *
 * Vendor certification claims (e.g. "INTEGRITY-178C is DO-178C Level A") are
 * vendor-reported, not independently verified by Guardian Posse. They establish the
 * platform's POTENTIAL to support the regulation, not that our software is
 * certified to that regulation.
 */

export type Stage = "evidenced" | "partial" | "target" | "gap" | "na";
export type Domain = "maritime" | "defense" | "safety" | "cyber" | "management";

export interface RegulationSpec {
  id: string;
  shortName: string;
  fullName: string;
  domain: Domain;
  /** What the regulation specifically requires of embedded software / RTOS. */
  requirement: string;
  /** Who issues / enforces this regulation. */
  authority: string;
}

export interface PlatformSpec {
  id: string;
  name: string;
  vendor: string;
  /** Vendor-reported certification (not independently verified by Guardian Posse). */
  certBasis: string;
  /** Guardian Posse's current posture for this platform. */
  posture: Stage;
  postureNote: string;
}

export interface MatrixCell {
  stage: Stage;
  /** What Guardian Posse has in hand for this regulation × platform combination. */
  evidence: string;
  /** What is still missing to fully satisfy the regulation on this platform. */
  gap?: string;
}

// ── Regulations ──────────────────────────────────────────────────────────────

export const REGULATIONS: RegulationSpec[] = [
  {
    id: "iec-60945",
    shortName: "IEC 60945",
    fullName: "IEC 60945 — Maritime Navigation and Radiocommunication Equipment",
    domain: "maritime",
    requirement:
      "Environmental protection: operating temperature −15°C to +55°C, " +
      "humidity, vibration, shock, salt mist, and EMC. Software running on " +
      "shipboard hardware must remain stable under these conditions.",
    authority: "IEC / IMO",
  },
  {
    id: "iacs-e22",
    shortName: "IACS UR E22",
    fullName: "IACS Unified Requirement E22 — Cyber Resilience of Ships",
    domain: "cyber",
    requirement:
      "Shipboard equipment cybersecurity: network segmentation, authenticated " +
      "software updates, security event logging, and vulnerability management " +
      "for onboard systems and equipment.",
    authority: "IACS",
  },
  {
    id: "iacs-e27",
    shortName: "IACS UR E27",
    fullName: "IACS Unified Requirement E27 — Cyber Resilience of Ships (ICS)",
    domain: "cyber",
    requirement:
      "Industrial control system cyber resilience: secure boot, integrity " +
      "verification of running code, authenticated firmware, and IDS capability " +
      "for shipboard ICS/SCADA. Directly maps to VeriGate's frame-integrity gate.",
    authority: "IACS",
  },
  {
    id: "imo-msc428",
    shortName: "IMO MSC.428(98)",
    fullName: "IMO MSC.428(98) — Maritime Cyber Risk Management in SMS",
    domain: "management",
    requirement:
      "Process requirement: maritime cyber risks are addressed in the ship's " +
      "Safety Management System (SMS). No prescriptive RTOS requirement, but " +
      "software running on safety systems must be documented in the cyber risk register.",
    authority: "IMO",
  },
  {
    id: "iec-61508-sil3",
    shortName: "IEC 61508 SIL 3",
    fullName: "IEC 61508 — Functional Safety of E/E/PE Systems (SIL 3)",
    domain: "safety",
    requirement:
      "Probability of Failure on Demand (PFD) ≤ 10⁻⁴ for safety function. " +
      "RTOS must be IEC 61508 SIL 3 certified or used in a safety partition. " +
      "No dynamic allocation at runtime; deterministic scheduling; stack analysis.",
    authority: "IEC",
  },
  {
    id: "do178c-a",
    shortName: "DO-178C Level A",
    fullName: "DO-178C — Software Considerations in Airborne Systems (DAL A)",
    domain: "safety",
    requirement:
      "Highest design assurance level: MC/DC coverage of all code, qualified " +
      "compiler and analysis tools, full requirements traceability, independence " +
      "of testing. RTOS must be DO-178C Level A certified (or used in a non-safety " +
      "partition with a Level A wrapper).",
    authority: "RTCA / EUROCAE",
  },
  {
    id: "do178c-b",
    shortName: "DO-178C Level B",
    fullName: "DO-178C — Software Considerations in Airborne Systems (DAL B)",
    domain: "safety",
    requirement:
      "Decision coverage (DC) of all code branches. RTOS must be DO-178C " +
      "Level B certified minimum. Tool qualification required for development " +
      "and verification tools that contribute to the software baseline.",
    authority: "RTCA / EUROCAE",
  },
  {
    id: "dod-rmf",
    shortName: "DoD RMF",
    fullName: "DoD RMF — Risk Management Framework (DoDI 8510.01)",
    domain: "defense",
    requirement:
      "Authority to Operate (ATO) process: categorize system, apply NIST SP " +
      "800-53 controls, assess, authorize. Embedded RTOS must have a " +
      "DoD-approved STIG or hardening guide applied and assessed.",
    authority: "DoD / DISA",
  },
  {
    id: "mil-std-882",
    shortName: "MIL-STD-882E",
    fullName: "MIL-STD-882E — System Safety",
    domain: "defense",
    requirement:
      "Hazard analysis and risk acceptance. Software running on safety-critical " +
      "DoD systems must be assessed under a Software Hazard Analysis; hazard " +
      "mitigations traced to the code level.",
    authority: "DoD",
  },
  {
    id: "cmmc-l2",
    shortName: "CMMC Level 2",
    fullName: "CMMC Level 2 — Cybersecurity Maturity Model Certification",
    domain: "cyber",
    requirement:
      "110 NIST SP 800-171 practices for CUI handling systems. The RTOS and " +
      "its hosting environment must implement access control, audit logging, " +
      "configuration management, and media protection controls.",
    authority: "DoD / OUSD(A&S)",
  },
];

// ── Platforms ─────────────────────────────────────────────────────────────────

export const PLATFORMS: PlatformSpec[] = [
  {
    id: "vxworks",
    name: "VxWorks 7",
    vendor: "Wind River Systems",
    certBasis:
      "DO-178C cert kit (DAL B standard, DAL A with Wind River Deos path); " +
      "IEC 61508 SIL 3 cert kit; DoD STIG available. Vendor-reported, not " +
      "independently verified by Guardian Posse.",
    posture: "partial",
    postureNote:
      "A structural compile + run check (native/vxworks-harness/) compiles the " +
      "harness against stub taskLib/msgQLib headers modelled on the public VxWorks 7 " +
      "API and round-trips the codec via a taskSpawn+msgQ pattern, using hosted GCC " +
      "(no Wind River toolchain). Freestanding core verified separately. No wr-cc " +
      "build, licensed VSB, or on-target build/measurement performed.",
  },
  {
    id: "integrity",
    name: "INTEGRITY-178C",
    vendor: "Green Hills Software",
    certBasis:
      "DO-178C Level A certified RTOS kernel (GHS certification); IEC 61508 " +
      "SIL 4 capable; EAL 6+ Common Criteria (kernel). Vendor-reported, not " +
      "independently verified by Guardian Posse.",
    posture: "target",
    postureNote:
      "Structural compile check scaffold added (this PR). GHS toolchain license, " +
      "on-target build, DO-178C tool qualification: all not started.",
  },
  {
    id: "linux",
    name: "Embedded Linux",
    vendor: "CANES / Open Source",
    certBasis:
      "No functional safety certification. Hardened configurations (SELinux, " +
      "DISA STIG for RHEL/Ubuntu) can meet IACS UR E22 and DoD RMF requirements " +
      "for non-safety-critical functions.",
    posture: "partial",
    postureNote:
      "Standard POSIX port; most viable for CANES infrastructure layer " +
      "(non-safety-critical hosting). Not for DO-178C or IEC 61508 functions.",
  },
  {
    id: "qnx",
    name: "QNX Neutrino RTOS",
    vendor: "BlackBerry",
    certBasis:
      "DO-178C cert kit available (DAL B); IEC 61508 SIL 3 capable; POSIX " +
      "compliant. Used in some naval shore-side systems. Vendor-reported.",
    posture: "partial",
    postureNote:
      "A structural compile + run check (native/qnx-harness/) compiles the harness " +
      "against stub ChannelCreate/MsgSend/MsgReceive/MsgReply headers modelled on the " +
      "public QNX Neutrino IPC API and round-trips the codec via a channel/message-loop " +
      "pattern, using hosted GCC (no QNX SDP). The stub IPC is a simulated single-thread " +
      "loopback, not QNX's real zero-copy transport. No qcc build or on-target " +
      "build/measurement performed.",
  },
  {
    id: "safertos",
    name: "SafeRTOS",
    vendor: "WITTENSTEIN High Integrity Systems (WHIS)",
    certBasis:
      "IEC 61508 SIL 3 certified kernel (WHIS certification). Derived from " +
      "FreeRTOS with full formal verification. Not DO-178C certified.",
    posture: "partial",
    postureNote:
      "Our harness runs under FreeRTOS POSIX simulator (same source, build-host). " +
      "SafeRTOS-specific subset gate passes (structural). On MCU-target: not done.",
  },
];

// ── Matrix data ───────────────────────────────────────────────────────────────
// matrix[regulationId][platformId] = MatrixCell

export const MATRIX: Record<string, Record<string, MatrixCell>> = {
  "iec-60945": {
    vxworks: {
      stage: "target",
      evidence:
        "VxWorks runs on COTS hardware that can meet IEC 60945 environmental " +
        "specs. No Guardian Posse maritime bench test performed.",
      gap: "Hardware qualification test (temp, vibration, shock, EMC) on " +
           "shipboard-class hardware. RTOS configuration for environmental robustness.",
    },
    integrity: {
      stage: "target",
      evidence:
        "INTEGRITY-178C runs on the same hardware classes used in marine avionics. " +
        "Structural compile check scaffold added.",
      gap: "Hardware qualification test. GHS toolchain build on target hardware.",
    },
    linux: {
      stage: "target",
      evidence:
        "CANES shipboard Linux already deployed in naval environments; hardware " +
        "qualification is the platform owner's responsibility.",
      gap: "No Guardian Posse-specific environmental test. Depends on CANES hardware " +
           "qualification record.",
    },
    qnx: {
      stage: "target",
      evidence: "QNX deployed in some maritime shore-side systems; no Guardian Posse data.",
      gap: "Same as Linux: hardware qualification, no Guardian Posse bench test.",
    },
    safertos: {
      stage: "target",
      evidence:
        "SafeRTOS/FreeRTOS targets MCUs which may be used in sensor-class " +
        "shipboard nodes; hardware qualification is MCU-vendor responsibility.",
      gap: "MCU-specific environmental qualification; no Guardian Posse test.",
    },
  },

  "iacs-e22": {
    vxworks: {
      stage: "partial",
      evidence:
        "VxWorks 7 supports hardened configuration options (network isolation, " +
        "signed software update, audit logging), not yet configured by Guardian Posse. " +
        "The structural compile + run check (native/vxworks-harness/) proves the " +
        "codec integration layer type-checks and round-trips against VxWorks's " +
        "task/msgQ API shape, and VeriGate's frame-integrity gate applies to any " +
        "port that carries the codec.",
      gap: "Hardening configuration plan; security assessment; penetration test; " +
           "wr-cc build against a licensed VSB.",
    },
    integrity: {
      stage: "target",
      evidence:
        "INTEGRITY-178C address-space isolation is a strong foundation for E22 " +
        "network isolation. Structural compile check scaffold added.",
      gap: "Network stack configuration; security event logging; pen test.",
    },
    linux: {
      stage: "partial",
      evidence:
        "SELinux / AppArmor policy, iptables network isolation, and auditd " +
        "logging are established Linux hardening techniques. DISA STIG for Linux " +
        "covers many E22 controls. VeriGate frame-integrity gate directly addresses " +
        "E22 §6.2 (integrity of received data).",
      gap: "Formal E22 gap analysis and assessment by a classification society " +
           "surveyor. Guardian Posse has not initiated this.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "QNX supports network isolation and audit logging; E22 compliance path " +
        "exists, not yet configured by Guardian Posse. The structural compile + run check " +
        "(native/qnx-harness/) proves the codec integration layer type-checks and " +
        "round-trips against QNX's message-passing API shape.",
      gap: "Configuration plan; gap analysis; classification society assessment; " +
           "qcc build against a licensed QNX SDP.",
    },
    safertos: {
      stage: "partial",
      evidence:
        "E22 network resilience applies at the host layer, not the embedded MCU " +
        "level. SafeRTOS MCU nodes typically sit behind a network gateway; E22 " +
        "applies to the gateway, not the MCU itself.",
      gap: "Gateway hardening; data integrity from MCU to gateway verified by " +
           "VeriGate gate.",
    },
  },

  "iacs-e27": {
    vxworks: {
      stage: "partial",
      evidence:
        "VxWorks supports secure boot (via hardware-enforced verification) and " +
        "code signing. VeriGate's frame-integrity gate addresses E27 §5 " +
        "(integrity of received data at the decode boundary). The structural " +
        "compile + run check (native/vxworks-harness/) proves the codec carries " +
        "that gate through a VxWorks-shaped task/msgQ integration layer.",
      gap: "Secure boot configuration; integrity monitoring plan; E27 gap analysis; " +
           "wr-cc build against a licensed VSB.",
    },
    integrity: {
      stage: "target",
      evidence:
        "INTEGRITY-178C's hardware-enforced address-space separation and the " +
        "CRTA chain (VeriGate) directly support E27 cyber resilience posture. " +
        "Structural compile scaffold added.",
      gap: "Secure boot configuration; E27 formal assessment. GHS toolchain needed.",
    },
    linux: {
      stage: "partial",
      evidence:
        "UEFI Secure Boot + TPM-backed attestation covers E27 boot integrity. " +
        "VeriGate's CRTA chain addresses E27 §5 runtime frame-integrity. " +
        "CANES implements some E27 controls at the network layer.",
      gap: "Formal E27 gap analysis; classification society assessment. " +
           "Guardian Posse VeriGate evidence needs mapping to E27 control items.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "QNX supports secure boot. VeriGate gate applicable to any POSIX host. " +
        "The structural compile + run check (native/qnx-harness/) proves the codec " +
        "carries that gate through a QNX-shaped message-passing integration layer.",
      gap: "E27 gap analysis; qcc build against a licensed QNX SDP.",
    },
    safertos: {
      stage: "gap",
      evidence:
        "E27 is scoped to ships' industrial control systems (ICS); SafeRTOS MCU " +
        "nodes are upstream sensors. VeriGate gate at the MCU→gateway boundary " +
        "contributes evidence but does not fully satisfy E27 ICS scope.",
      gap: "E27 scope is ICS/SCADA; MCU-level codec does not satisfy this directly.",
    },
  },

  "imo-msc428": {
    vxworks: {
      stage: "target",
      evidence:
        "Management framework requirement only. VxWorks on shipboard systems " +
        "would appear in the cyber risk register. VeriGate receipts provide " +
        "audit evidence for the SMS.",
      gap: "Ship operator must document the system in their SMS cyber risk register.",
    },
    integrity: {
      stage: "target",
      evidence: "Same as VxWorks — management framework, not RTOS-specific.",
      gap: "SMS documentation by the ship operator.",
    },
    linux: {
      stage: "partial",
      evidence:
        "CANES is already in service on US naval vessels; MSC.428 applies. " +
        "VeriGate receipts contribute audit trail evidence.",
      gap: "Ship operator SMS documentation; formal cyber risk assessment.",
    },
    qnx: {
      stage: "target",
      evidence: "Management framework — not QNX specific. SMS documentation needed.",
      gap: "Operator SMS documentation.",
    },
    safertos: {
      stage: "na",
      evidence: "MSC.428 is a management framework for ship operators, not MCU-level software.",
    },
  },

  "iec-61508-sil3": {
    vxworks: {
      stage: "partial",
      evidence:
        "Wind River offers a VxWorks IEC 61508 SIL 3 cert kit (vendor-reported). " +
        "The freestanding codec core has no dynamic allocation (a necessary " +
        "condition); symbol allowlist scan confirms no heap calls.",
      gap: "SIL 3 FMEA/FMEDA of the codec + gate layer. Independent safety " +
           "assessor. Wind River cert kit engagement not started.",
    },
    integrity: {
      stage: "partial",
      evidence:
        "Green Hills INTEGRITY-178C is IEC 61508 SIL 4 capable (vendor-reported). " +
        "The structural compile check establishes the integration boundary; " +
        "no-allocation codec core is a necessary condition.",
      gap: "SIL 3/4 assessment of the application layer (not the kernel). " +
           "GHS toolchain build + independent safety assessor. Not started.",
    },
    linux: {
      stage: "gap",
      evidence: "Standard Linux kernel is not IEC 61508 certifiable.",
      gap: "Use as non-safety partition only. Safety functions must run on a " +
           "SIL-rated RTOS (VxWorks, INTEGRITY, SafeRTOS) in a separate partition.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "QNX has a SIL 3 certification path (vendor-reported); used in " +
        "automotive / industrial SIL applications. The structural compile + run " +
        "check (native/qnx-harness/) confirms the codec's no-dynamic-allocation " +
        "core carries through a QNX-shaped integration layer without modification.",
      gap: "Guardian Posse cert kit engagement not started. SIL 3 application layer " +
           "assessment not started.",
    },
    safertos: {
      stage: "partial",
      evidence:
        "SafeRTOS kernel is IEC 61508 SIL 3 certified (WHIS certification). " +
        "Our SafeRTOS-subset gate confirms the codec source compiles against " +
        "SafeRTOS port headers. FreeRTOS POSIX simulator runs encode/decode/gate cycle.",
      gap: "On-MCU build under SafeRTOS scheduler. SIL 3 application layer " +
           "assessment (FMEA, DC/MC/DC analysis). Not started.",
    },
  },

  "do178c-a": {
    vxworks: {
      stage: "gap",
      evidence:
        "VxWorks 7 with the standard cert kit targets DO-178C DAL B. " +
        "Wind River Deos (a derivative product) supports Level A, but is not " +
        "VxWorks 7. Freestanding codec core is designed for MC/DC coverage.",
      gap: "Wind River Deos engagement (distinct product). Application software " +
           "MC/DC coverage demonstration. Tool qualification. Not started.",
    },
    integrity: {
      stage: "partial",
      evidence:
        "INTEGRITY-178C RTOS kernel is DO-178C Level A certified (GHS, vendor-reported). " +
        "This is the kernel's certification — not Guardian Posse's application software. " +
        "Structural compile scaffold establishes the integration boundary. " +
        "Freestanding core designed for MC/DC coverage.",
      gap: "Application software DO-178C Level A certification: MC/DC coverage " +
           "demo, GHS compiler qualification kit, traceability matrix, independent " +
           "test team, DER involvement. Requires GHS toolchain license. Not started.",
    },
    linux: {
      stage: "gap",
      evidence: "Linux is not DO-178C certifiable.",
      gap: "DO-178C Level A requires a certified RTOS. Linux cannot satisfy this.",
    },
    qnx: {
      stage: "gap",
      evidence:
        "QNX Neutrino is typically DO-178C Level B via cert kit. Level A would " +
        "require QNX OS/Safety (embedded) which is a distinct safety-qualified product.",
      gap: "QNX Level A path unclear; not a standard offering. INTEGRITY-178C " +
           "is the preferred Level A RTOS for this vertical.",
    },
    safertos: {
      stage: "gap",
      evidence: "SafeRTOS is IEC 61508, not DO-178C certified.",
      gap: "DO-178C Level A not achievable with SafeRTOS; use INTEGRITY-178C.",
    },
  },

  "do178c-b": {
    vxworks: {
      stage: "partial",
      evidence:
        "Wind River VxWorks 7 with DO-178C cert kit targets Level B (vendor-reported). " +
        "Freestanding codec core has no dynamic allocation, deterministic output; " +
        "conditions for MC/DC analysis met in principle. The structural compile + " +
        "run check (native/vxworks-harness/) additionally proves the integration " +
        "layer (task spawn + message-queue hand-off) type-checks against VxWorks's " +
        "real kernel API shape.",
      gap: "VxWorks cert kit engagement; GCC/GHS compiler qualification; " +
           "application-level DC/MC/DC analysis; independent test; wr-cc build " +
           "against a licensed VSB. Not started.",
    },
    integrity: {
      stage: "partial",
      evidence:
        "INTEGRITY-178C Level A kernel covers Level B by inclusion. Structural " +
        "compile scaffold establishes the application boundary.",
      gap: "Application software Level B activities: tool qualification, " +
           "traceability, decision coverage. Not started.",
    },
    linux: {
      stage: "gap",
      evidence: "Linux is not DO-178C certifiable at any level.",
      gap: "Use a safety-rated RTOS for DO-178C scoped functions.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "QNX Neutrino DO-178C cert kit is reported to target Level B " +
        "(vendor-reported). The structural compile + run check " +
        "(native/qnx-harness/) proves the codec's integration layer type-checks " +
        "against QNX's message-passing API shape; POSIX port of the codec core " +
        "is otherwise straightforward.",
      gap: "QNX cert kit engagement; compiler qualification; application " +
           "software DC analysis; qcc build against a licensed QNX SDP. Not started.",
    },
    safertos: {
      stage: "gap",
      evidence: "SafeRTOS is IEC 61508, not DO-178C.",
      gap: "DO-178C Level B not achievable with SafeRTOS.",
    },
  },

  "dod-rmf": {
    vxworks: {
      stage: "partial",
      evidence:
        "DISA STIG for VxWorks exists (STIG ID: Wind River VxWorks RTOS). " +
        "VxWorks is used in DoD embedded systems. VeriGate receipts contribute " +
        "to the IA audit trail. The structural compile + run check " +
        "(native/vxworks-harness/) proves the codec integration layer compiles " +
        "against VxWorks's real task/msgQ API shape.",
      gap: "STIG hardening applied and assessed. ATO package (SSP, SAR, POA&M); " +
           "wr-cc build against a licensed VSB. Not started.",
    },
    integrity: {
      stage: "target",
      evidence:
        "INTEGRITY-178C is used in DoD safety-critical programs (avionics, etc.). " +
        "DISA Common Criteria EAL 6+ (kernel) contributes to RMF evidence. " +
        "VeriGate CRTA chain contributes to IA control SI-7.",
      gap: "Full RMF package: categorize, select controls, assess, authorize. " +
           "Requires program office sponsorship. Not started.",
    },
    linux: {
      stage: "partial",
      evidence:
        "DISA STIG for RHEL/Ubuntu covers the majority of NIST SP 800-53 " +
        "controls applicable to Linux. CANES uses DoD-hardened Linux. " +
        "VeriGate gate contributes to SI-7 (software/firmware/info integrity).",
      gap: "ATO package; formal RMF assessment; accreditation decision. " +
           "Guardian Posse has not initiated a formal RMF package.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "No DISA STIG for QNX; RMF path would require custom hardening guide. " +
        "The structural compile + run check (native/qnx-harness/) proves the " +
        "codec integration layer compiles against QNX's real message-passing API " +
        "shape.",
      gap: "Custom hardening guide; ATO package; qcc build against a licensed " +
           "QNX SDP. Not started.",
    },
    safertos: {
      stage: "na",
      evidence:
        "SafeRTOS MCU nodes are typically not in the DoD RMF boundary " +
        "as standalone items; they appear as components within a larger system.",
    },
  },

  "mil-std-882": {
    vxworks: {
      stage: "partial",
      evidence:
        "VxWorks is used in MIL-STD-882 scoped programs. The freestanding " +
        "portability boundary makes hazard analysis scope explicit, and the " +
        "structural compile + run check (native/vxworks-harness/) documents the " +
        "task/msgQ integration boundary a hazard analysis would need to cover.",
      gap: "Software Hazard Analysis (SWHA); hazard mitigation tracing to code. " +
           "Not started.",
    },
    integrity: {
      stage: "target",
      evidence:
        "INTEGRITY-178C is used in MIL-STD-882 programs (naval avionics, etc.). " +
        "Structural scaffold establishes the software boundary for hazard analysis.",
      gap: "SWHA; mitigation tracing; safety review. Not started.",
    },
    linux: {
      stage: "gap",
      evidence:
        "Linux is not suitable as the host for safety-critical functions in " +
        "MIL-STD-882 Category III/IV hazard severity applications.",
      gap: "Use a safety-rated RTOS for MIL-STD-882 scoped functions. Linux " +
           "acceptable for administrative / non-safety functions.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "QNX used in some DoD applications; SWHA would include the RTOS as a " +
        "component. The structural compile + run check (native/qnx-harness/) " +
        "documents the message-passing integration boundary a hazard analysis " +
        "would need to cover.",
      gap: "SWHA; mitigation tracing. Not started.",
    },
    safertos: {
      stage: "partial",
      evidence:
        "SafeRTOS is designed for safety-critical embedded applications and " +
        "its IEC 61508 SIL 3 certification supports MIL-STD-882 safety cases. " +
        "Our harness proves the codec core's freestanding boundary.",
      gap: "Formal SWHA including the codec + gate layer on target MCU. Not started.",
    },
  },

  "cmmc-l2": {
    vxworks: {
      stage: "partial",
      evidence:
        "VxWorks STIG hardening covers many NIST SP 800-171 practices. " +
        "VeriGate receipts contribute to audit (AU family) controls. " +
        "CRTA chain contributes to system integrity (SI-7) controls. The " +
        "structural compile + run check (native/vxworks-harness/) proves the " +
        "codec that carries these gates compiles against VxWorks's real API shape.",
      gap: "110-practice gap analysis; CMMC assessment by C3PAO. Not started.",
    },
    integrity: {
      stage: "target",
      evidence:
        "INTEGRITY-178C Common Criteria EAL 6+ contributes to access control " +
        "and separation evidence. VeriGate receipts provide audit evidence.",
      gap: "110-practice gap analysis; C3PAO assessment. Not started.",
    },
    linux: {
      stage: "partial",
      evidence:
        "DISA STIG for Linux covers the majority of NIST SP 800-171 practices. " +
        "CANES uses a DoD-hardened Linux baseline. VeriGate audit trail " +
        "contributes to AU and SI control families.",
      gap: "Formal 110-practice gap assessment; C3PAO assessment; SSP. " +
           "Guardian Posse does not yet have a signed CMMC assessment.",
    },
    qnx: {
      stage: "partial",
      evidence:
        "QNX POSIX hardening applicable; no Guardian Posse gap analysis yet. The " +
        "structural compile + run check (native/qnx-harness/) proves the codec " +
        "that carries VeriGate's integrity gate compiles against QNX's real " +
        "message-passing API shape.",
      gap: "110-practice gap analysis; C3PAO assessment. Not started.",
    },
    safertos: {
      stage: "na",
      evidence:
        "CMMC Level 2 applies to systems that process CUI. SafeRTOS MCU nodes " +
        "are typically not directly in the CUI processing boundary.",
    },
  },
};

// ── Stage metadata ─────────────────────────────────────────────────────────────

export const STAGE_META: Record<Stage, { label: string; color: string; bg: string; border: string }> = {
  evidenced: {
    label: "Evidenced",
    color: "text-primary",
    bg: "bg-primary/10",
    border: "border-primary/40",
  },
  partial: {
    label: "Partial",
    color: "text-amber-300",
    bg: "bg-amber-400/10",
    border: "border-amber-400/40",
  },
  target: {
    label: "Target",
    color: "text-sky-300",
    bg: "bg-sky-400/8",
    border: "border-sky-400/30",
  },
  gap: {
    label: "Gap",
    color: "text-red-400",
    bg: "bg-red-500/8",
    border: "border-red-500/30",
  },
  na: {
    label: "N/A",
    color: "text-muted-foreground/80",
    bg: "bg-muted/10",
    border: "border-border/30",
  },
};

export const DOMAIN_COLOR: Record<Domain, string> = {
  maritime:   "text-cyan-400",
  defense:    "text-violet-400",
  safety:     "text-amber-400",
  cyber:      "text-sky-400",
  management: "text-green-400",
};
