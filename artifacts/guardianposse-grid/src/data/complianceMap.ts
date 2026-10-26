/**
 * Deterministic compliance map for the "Ask Kojie about compliance" terminal.
 *
 * This is a FIXED, hand-curated lookup — no LLM, no inference, no network. It
 * answers one honest question: "Which standards govern <sector>, and where does
 * Guardian Posse's posture sit relative to them?"
 *
 * The standards taxonomy is BRIDGED FROM the Kojie Talent Scout recruiting
 * ontology (src/ontology in @workspace/kojie-talent-scout): the same disciplines
 * the AI scout is calibrated on (embedded-rtos, ics-cybersecurity,
 * instrumentation-controls) carry the standards listed here. Bridge links are
 * root-relative to the sibling Talent Scout artifact.
 *
 * Honesty contract (this is the Guardian Posse page — claims stay precise):
 *   - "governs"    → the standard governs systems in this sector; the customer's
 *                    system must comply. Compaction is a component inside it.
 *   - "evidenced"  → Guardian Posse / VeriGate's OWN posture produces supporting
 *                    evidence (a self-assessed map or a built mechanism), never
 *                    a certification.
 *   - "gated"      → applies only to certified / flight-critical / safety paths
 *                    that Guardian Posse explicitly does NOT claim without separate
 *                    written validation per deployment.
 */

export type Relevance = "governs" | "evidenced" | "gated";

export interface Bridge {
  /** Visible label, e.g. "Talent Scout · ICS Cybersecurity". */
  label: string;
  /** Root-relative href (plain <a>, not wouter Link — crosses artifacts). */
  href: string;
}

export interface Standard {
  /** Stable key, unique within a sector. */
  id: string;
  /** Short standard name, e.g. "DO-178C". */
  name: string;
  /** Full citation, e.g. "RTCA DO-178C". */
  citation: string;
  /** One line: what the standard governs. */
  scope: string;
  /** Guardian Posse's honest relation to it. */
  posture: string;
  relevance: Relevance;
  /** Optional bridge to the Talent Scout ontology or a live product. */
  bridge?: Bridge;
}

/** A live product/capability that supplies evidence — explicitly NOT a standard. */
export interface Evidence {
  label: string;
  detail: string;
  bridge: Bridge;
}

export interface Sector {
  id: string;
  label: string;
  /** Plain-language framing of who this is for. */
  blurb: string;
  /** Sector-level honesty caution, mirrored from the vertical positioning. */
  caution: string;
  standards: Standard[];
  /** Optional product-level evidence bridge, rendered separately from standards. */
  evidence?: Evidence;
}

const TS = (id: string, label: string): Bridge => ({
  label: `Talent Scout · ${label}`,
  href: `/talent-scout/jobs?discipline=${id}`,
});

export const RELEVANCE_META: Record<
  Relevance,
  { label: string; badge: string; dot: string }
> = {
  evidenced: {
    label: "Guardian Posse posture evidences",
    badge: "border-primary/40 bg-primary/10 text-primary",
    dot: "bg-primary",
  },
  governs: {
    label: "Governs this sector",
    badge: "border-sky-500/40 bg-sky-500/10 text-sky-300",
    dot: "bg-sky-400",
  },
  gated: {
    label: "Separate validation required",
    badge: "border-amber-500/40 bg-amber-500/10 text-amber-300",
    dot: "bg-amber-400",
  },
};

export const COMPLIANCE_MAP: Sector[] = [
  {
    id: "grid",
    label: "Grid Energy",
    blurb: "AMI, DERMS, SCADA, and substation telemetry on the utility network.",
    caution:
      "Compaction sits on telemetry transport paths, not inside protection or safety-instrumented functions. No SIL or conformance claim about your IEDs without separate written validation.",
    standards: [
      {
        id: "iec-61850",
        name: "IEC 61850",
        citation: "IEC 61850",
        scope: "Substation automation communications — GOOSE / MMS / sampled values.",
        posture:
          "Nucleus compacts the structured GOOSE/MMS payload in transit; it does not alter the IEC 61850 conformance of your IEDs or the headend.",
        relevance: "governs",
        bridge: TS("instrumentation-controls", "Instrumentation & Controls"),
      },
      {
        id: "nerc-cip",
        name: "NERC CIP",
        citation: "NERC CIP",
        scope: "Critical-infrastructure protection for the North American bulk electric system.",
        posture:
          "Applies to your BES cyber systems. VeriGate's tamper-evident, hash-chained audit trail can supply supporting evidence — not certification.",
        relevance: "governs",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "iec-62443",
        name: "IEC 62443",
        citation: "IEC 62443 (ISA/IEC)",
        scope: "Security for industrial automation & control systems (IACS).",
        posture:
          "Governs the OT zone the compaction SDK is deployed into; the default-deny egress posture of the verification core is defense-in-depth toward it.",
        relevance: "governs",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "10cfr7354",
        name: "10 CFR 73.54",
        citation: "10 CFR 73.54",
        scope: "Cyber security for U.S. nuclear power reactors (NRC).",
        posture:
          "Applies only to nuclear-facility grid assets. Compaction is telemetry-path only and makes no reactor-protection claim.",
        relevance: "governs",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "iec-61508",
        name: "IEC 61508 / 61511",
        citation: "IEC 61508 / IEC 61511 (ISA-84)",
        scope: "Functional safety / safety-instrumented systems (SIS).",
        posture:
          "Compaction is never placed inside the safety-instrumented function. No SIL rating is claimed without a separate, deployment-specific safety case.",
        relevance: "gated",
        bridge: TS("instrumentation-controls", "Instrumentation & Controls"),
      },
    ],
  },
  {
    id: "defense_maritime",
    label: "Defense Maritime",
    blurb: "Shipboard telemetry, maritime ISR, and secure operational messaging.",
    caution:
      "Not represented as flight-critical, deterministic, RTOS-certified, or safety-certified without separate written validation per deployment. Secure messaging is command-adjacent — never inside a certified tactical data link.",
    standards: [
      {
        id: "cmmc-l2",
        name: "CMMC 2.0 Level 2",
        citation: "CMMC 2.0 L2 · NIST SP 800-171 rev.2",
        scope: "Protection of Controlled Unclassified Information (CUI) in the defense industrial base.",
        posture:
          "A self-assessed control-family readiness map exists (above). Certification is organizational and assessor-driven (C3PAO), not something software confers.",
        relevance: "evidenced",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "nist-800-53",
        name: "NIST 800-53",
        citation: "NIST SP 800-53 rev.5",
        scope: "Security & privacy controls for federal information systems.",
        posture:
          "Governs the federal system the SDK is embedded in. VeriGate's audit (AU) and system-integrity (SI) mechanisms supply supporting evidence only.",
        relevance: "governs",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "do-178c",
        name: "DO-178C",
        citation: "RTCA DO-178C",
        scope: "Software considerations in airborne systems & equipment certification.",
        posture:
          "Governs flight-critical software. Nucleus is positioned for non-flight-critical telemetry and operational messaging — no DO-178C design-assurance claim without separate written validation.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
      {
        id: "link-16",
        name: "Link-16 / MIL-STD-6016",
        citation: "Link-16 · MIL-STD-6016",
        scope: "Tactical data link message standard and terminal interoperability.",
        posture:
          "Tactical-data-link terminal work is recognized in the Talent Scout ontology, but Guardian Posse is not a certified Link-16 terminal. Secure operational messaging stays command-adjacent, never inside the TDL.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
      {
        id: "fips-140-3",
        name: "FIPS 140-3",
        citation: "FIPS 140-3",
        scope: "Security requirements for cryptographic modules handling sensitive data.",
        posture:
          "VeriGate's keyed codeword attestation (CRTA) uses HMAC-SHA256 but NOT a FIPS-validated module — an explicit, stated gap. CUI crypto requires validated modules with out-of-band keys.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
      {
        id: "common-criteria",
        name: "Common Criteria",
        citation: "ISO/IEC 15408 (EAL)",
        scope: "Security functional & assurance evaluation for high-assurance platforms.",
        posture:
          "High-assurance RTOS targets carry CC evaluations (e.g. QNX at EAL 4+, INTEGRITY separation kernel at EAL 6+). Guardian Posse holds no CC evaluation — it is a platform gate, not a product claim.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
    ],
  },
  {
    id: "drone_uas",
    label: "Drone / UAS",
    blurb: "Fleet, mission-health, and command-adjacent telemetry for autonomous systems.",
    caution:
      "No claims of flight-critical, deterministic, or onboard-avionics use without a separate rider, benchmark plan, and Guardian Posse written validation. Compaction runs on companion compute — never inside the flight-control loop.",
    standards: [
      {
        id: "do-178c-254",
        name: "DO-178C / DO-254",
        citation: "RTCA DO-178C / DO-254",
        scope: "Design assurance for airborne software and electronic hardware.",
        posture:
          "Governs onboard avionics. Guardian Posse operates on operational telemetry off the flight-control path; no airworthiness assurance level is claimed.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
      {
        id: "arinc-653",
        name: "ARINC 653",
        citation: "ARINC 653",
        scope: "Avionics application software partitioning for integrated modular avionics.",
        posture:
          "Applies to partitioned avionics platforms. The compaction SDK is not represented as an ARINC 653-hosted partition without separate validation.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
      {
        id: "face",
        name: "FACE Technical Standard",
        citation: "The Open Group FACE",
        scope: "Portable, reusable avionics software components (Future Airborne Capability Environment).",
        posture:
          "Governs FACE-conformant avionics software on certified paths (e.g. LynxOS-178 / INTEGRITY-178). Guardian Posse claims no FACE conformance — it is a certification gate, not a current capability.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
      {
        id: "cmmc-l2-uas",
        name: "CMMC 2.0 Level 2",
        citation: "CMMC 2.0 L2 · NIST SP 800-171 rev.2",
        scope: "CUI protection for defense-adjacent UAS programs.",
        posture:
          "The same self-assessed readiness map applies; certification remains organizational.",
        relevance: "evidenced",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "part-107",
        name: "14 CFR Part 107",
        citation: "14 CFR Part 107 (FAA)",
        scope: "Operational rules for small unmanned aircraft systems.",
        posture:
          "An operator-level rule for flying the aircraft; outside the data-transport layer Guardian Posse touches.",
        relevance: "governs",
      },
    ],
  },
  {
    id: "logistics_iot",
    label: "Logistics IoT",
    blurb: "Robotics, conveyor/sortation, and satellite-constrained operational telemetry.",
    caution:
      "No ROI, power, or performance claims without benchmark validation. 'RTOS-ready' positioning requires concurrence and written validation per deployment — it is not a certification.",
    standards: [
      {
        id: "cmmc-l2-log",
        name: "NIST 800-171 / CMMC L2",
        citation: "NIST SP 800-171 rev.2 · CMMC 2.0 L2",
        scope: "CUI protection for public-sector and defense-logistics programs.",
        posture:
          "Self-assessed readiness map applies (e.g. AWS Public Sector paths); certification is organizational.",
        relevance: "evidenced",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "fedramp",
        name: "FedRAMP",
        citation: "FedRAMP",
        scope: "Standardized security authorization for cloud services used by U.S. federal agencies.",
        posture:
          "Applies to the cloud you deploy into. Guardian Posse is not FedRAMP-authorized and makes no such claim.",
        relevance: "governs",
      },
      {
        id: "iec-62443-log",
        name: "IEC 62443",
        citation: "IEC 62443 (ISA/IEC)",
        scope: "Security for industrial automation & control systems, including warehouse robotics.",
        posture:
          "Governs the robotics OT zone; the verification core's default-deny egress is defense-in-depth toward it.",
        relevance: "governs",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "posix-pse52",
        name: "POSIX PSE52",
        citation: "IEEE Std 1003.13 (POSIX real-time profiles)",
        scope: "Real-time application portability across embedded RTOS targets (Zephyr / FreeRTOS / VxWorks / QNX).",
        posture:
          "Per the RTOS SDK engineering note (2026-06-04), feasibility stays UNPROVEN until an RTOS gate clears — target RTOS/BSP/ABI, bounded latency, and a blocking/ISR contract. A wrapper does not prove timing, memory, packaging, or ABI. 'RTOS-ready' is a conversion strategy, not a certified guarantee.",
        relevance: "gated",
        bridge: TS("embedded-rtos", "Embedded / RTOS"),
      },
    ],
  },
  // ── Cloud & Information Security ─────────────────────────────────────────
  // ISO/IEC 27002:2022 (published Feb 2022) completely replaces the 2013 edition.
  // Structural change: 14 domains / 114 controls → 4 themes / 93 controls.
  // 11 new controls added, most relevant to cloud: Control 5.23 (cloud services),
  // 5.7 (threat intelligence), 5.30 (ICT continuity), 8.12 (DLP), 8.28 (secure coding).
  // SOC 2 TSC is mapped against 27002 control areas in most modern audits.
  {
    id: "cloud_infosec",
    label: "Cloud & Information Security",
    blurb:
      "SaaS platforms, cloud-hosted services, and information security management. ISO/IEC 27002:2022 is the foundational code of practice; SOC 2 Type II is the audit mechanism.",
    caution:
      "Guardian Posse does not hold ISO 27001 certification or a SOC 2 Type II report. What exists is a self-assessed control posture map. Certification and audit reports are organizational obligations that require a licensed auditor (SOC 2) or accredited certification body (27001). No claim here confers those credentials.",
    standards: [
      {
        id: "iso-iec-27001-2022",
        name: "ISO/IEC 27001:2022",
        citation: "ISO/IEC 27001:2022 — ISMS Requirements",
        scope:
          "Defines requirements for establishing, maintaining, and continually improving an Information Security Management System. Annex A (93 controls) now aligns 1:1 with ISO/IEC 27002:2022.",
        posture:
          "No ISO 27001 certification held. VeriGate's hash-chained audit log, HMAC-keyed integrity, enclave egress guard, and CRTA attestation receipts are evidence artefacts that map to several Annex A control areas — particularly A.5 (Organizational), A.8.15–8.16 (Logging/Monitoring), and A.8.28 (Secure coding). The gap list is explicit: no formal Statement of Applicability, no external certification body engaged.",
        relevance: "evidenced",
      },
      {
        id: "iso-iec-27002-2022",
        name: "ISO/IEC 27002:2022",
        citation: "ISO/IEC 27002:2022 — Information Security Controls",
        scope:
          "Code of practice (updated Feb 2022): 14 domains / 114 controls condensed to 4 themes / 93 controls. Themes: Organizational (37), People (8), Physical (14), Technological (34). Used as the underlying control framework for ISO 27001 Annex A and widely mapped against SOC 2 Trust Services Criteria.",
        posture:
          "2022 edition tracked — this is the authoritative version; the 2013 edition is superseded. Key new controls relevant to the platform: §5.23 Cloud services (information security requirements for cloud acquisition and exit), §5.7 Threat intelligence (feed analysis informing risk treatment), §5.30 ICT continuity, §8.12 Data leakage prevention, §8.28 Secure coding. The VeriGate enclave and CRTA chain produce audit artefacts consistent with the Organizational and Technological theme controls.",
        relevance: "evidenced",
      },
      {
        id: "iso-27002-5-23",
        name: "27002:2022 §5.23 — Cloud Services",
        citation: "ISO/IEC 27002:2022 Control 5.23",
        scope:
          "NEW in 2022 (no 2013 equivalent) — organizations must define information security policies for the acquisition, use, management, and exit from cloud services, including shared-responsibility boundaries and data-residency controls.",
        posture:
          "Directly applicable to the Guardian Posse SaaS platform and all partner cloud integrations. Current shared-responsibility posture: cryptographic keys are user-controlled (out-of-band, never Replit env vars per signed commitment); data at rest is scoped per-tenant by Clerk user ID; egress is mediated by egressGuard.ts with allowlist enforcement. Cloud exit procedures and data-residency documentation are gaps — not yet formally documented.",
        relevance: "evidenced",
      },
      {
        id: "soc2-type-ii",
        name: "SOC 2 Type II",
        citation: "AICPA SOC 2 — Trust Services Criteria (2017 + 2022 points of focus)",
        scope:
          "Audit framework assessing a service organization's controls relevant to Security (CC1–CC9), Availability (A1), Processing Integrity (PI1), Confidentiality (C1), and Privacy (P1–P8). The 2022 points of focus align closely with ISO/IEC 27002:2022 control areas.",
        posture:
          "No SOC 2 report held. Guardian Posse's audit chain (VeriGate CRTA, keyed HMAC audit log, Clerk-gated access controls, enclave egress guard) produces evidence artefacts relevant to CC6 (Logical Access), CC7 (System Operations / monitoring), CC8 (Change Management / VeriGate receipts), and A1 (Availability / ICT continuity). Achieving a Type II report requires engagement of a licensed CPA firm — organizational step, not a software feature.",
        relevance: "evidenced",
        bridge: { label: "AI Governance Evidence", href: "/ai-governance-evidence/" },
      },
      {
        id: "csa-ccm",
        name: "CSA Cloud Controls Matrix",
        citation: "Cloud Security Alliance CCM v4.0",
        scope:
          "Cloud-specific control framework (197 control specifications across 17 domains) harmonized with ISO 27001/27002, NIST CSF, SOC 2, FedRAMP, GDPR, and others. Widely used for cloud vendor risk assessment.",
        posture:
          "Not formally assessed against CCM v4. The overlap between CCM and ISO 27002:2022 means posture artefacts from the ISMS mapping apply here indirectly — particularly IAM (CC6-mapped), logging (LOG domain), and encryption (EKM domain).",
        relevance: "governs",
      },
      {
        id: "nist-csf-20",
        name: "NIST CSF 2.0",
        citation: "NIST Cybersecurity Framework 2.0 (Feb 2024)",
        scope:
          "Five functions (GOVERN, IDENTIFY, PROTECT, DETECT, RESPOND, RECOVER) providing a structured approach to managing cybersecurity risk. Added GOVERN function in 2.0; aligns with ISO 27001 Clause 5 (Leadership) and Clause 6 (Planning).",
        posture:
          "GOVERN: enclave posture model + sovereign recovery procedures address organizational cybersecurity governance. IDENTIFY: compliance mesh (CMO family) maps assets to control obligations. PROTECT: VeriGate CRTA + egressGuard + keyed audit HMAC. DETECT: AI-escape pentest harness (8 gates). RESPOND/RECOVER: sovereign recovery family (RCV) with RCVB/RCVR/RCVT procedures. Self-assessed — no external CSF readiness assessment conducted.",
        relevance: "evidenced",
        bridge: TS("ics-cybersecurity", "ICS Cybersecurity"),
      },
      {
        id: "gdpr-art32-cloud",
        name: "GDPR Art. 32 (Security of processing)",
        citation: "EU GDPR Art. 32 + Art. 46 (cross-border transfers)",
        scope:
          "Requires appropriate technical and organisational measures for processing security; applies to any cloud platform handling EU personal data.",
        posture:
          "Query hashes (not raw content) stored in audit trail. Clerk user IDs scope all tenant data. No raw PII stored at rest by the platform. GDPR Art. 46 transfer mechanism (Standard Contractual Clauses) responsibility lies with the hosting provider (Replit) and is outside Guardian Posse's direct control — explicit gap.",
        relevance: "governs",
      },
    ],
    evidence: {
      label: "AI Governance Evidence — per-run ISO/SOC 2 control artefacts",
      detail:
        "The AI Governance Evidence artifact produces per-run audit packages mapping to ISO/IEC 27002:2022 Technological controls (§8.15 logging, §8.16 monitoring, §8.28 secure coding, §8.34 information system audit) and SOC 2 CC7 (System Operations). Each artefact is CRTA-receipted and HMAC-keyed — the same chain a SOC 2 auditor would examine for CC7 evidence.",
      bridge: { label: "Open AI Governance Evidence", href: "/ai-governance-evidence/" },
    },
  },
  {
    id: "legal_infra",
    label: "Legal AI & Law Firm Tools",
    blurb:
      "AI-assisted legal research, citation verification, and workflow automation for litigators and in-house counsel.",
    caution:
      "This system answers general questions of law. It is not legal advice and not a substitute for a licensed attorney. No claims about legal outcomes or attorney-client privilege attach to these outputs.",
    standards: [
      {
        id: "aba-1-1",
        name: "ABA Rule 1.1 (Competence)",
        citation: "ABA Model Rule 1.1",
        scope:
          "Technology competence: lawyers must understand the benefits and risks of AI tools used in practice (Comment 8).",
        posture:
          "Engine methodology is publicly documented — model, prompt versions, Platt calibration parameters, and the threshold contract are all committed and auditable. The attorney's duty to understand the tool is not delegable to software, but the method is transparent.",
        relevance: "governs",
        bridge: { label: "Open Verified Legal AI", href: "/verified-legal-ai/" },
      },
      {
        id: "aba-1-6",
        name: "ABA Rule 1.6 (Confidentiality)",
        citation: "ABA Model Rule 1.6",
        scope: "Duty to protect client information sent to third-party AI tools.",
        posture:
          "No query content is retained beyond a hashed audit record. Client-identifying information must not be included without the firm's own data-handling agreement with the model provider. For firms running a local model, DCRA (Invention #58) redacts likely PII/CUI in-browser before anything is sent, and the redacted prompt is sent directly to the firm's own configured endpoint rather than through any Guardian Posse/Guardian Posse server.",
        relevance: "evidenced",
        bridge: { label: "Open On-Prem Document Pipeline", href: "/guardianposse-grid/lwqp-checkpoint" },
      },
      {
        id: "cui-nist-800-171",
        name: "NIST SP 800-171 (CUI handling)",
        citation: "NIST SP 800-171 Rev. 2/3 — Protecting CUI",
        scope: "Controls for identifying and limiting exposure of Controlled Unclassified Information in nonfederal systems.",
        posture:
          "The on-prem document pipeline's DCRA layer (Invention #58) runs a real, regex-pattern PII/CUI scan — including explicit [CUI] markers — before any text leaves redaction, and binds the flag count into a chain tag so a firm can prove the scan ran. This is a real first-pass control, not a certified DLP product and not itself an 800-171 assessment; it will miss anything that doesn't match a listed pattern.",
        relevance: "gated",
        bridge: { label: "Open On-Prem Document Pipeline", href: "/guardianposse-grid/lwqp-checkpoint" },
      },
      {
        id: "aba-3-3",
        name: "ABA Rule 3.3 (Candor)",
        citation: "ABA Model Rule 3.3 — Candor toward tribunal",
        scope: "Duty not to make false statements of law or cite non-existent authority.",
        posture:
          "Each run corpus-grounds citations with HMAC-bound LCRA tags (Invention #07). Grounded citations are verified; ungrounded are flagged. Good-law status is independently checked. This is the strongest technical control against hallucinated citation.",
        relevance: "evidenced",
        bridge: { label: "Open Verified Legal AI → Demo", href: "/verified-legal-ai/demo" },
      },
      {
        id: "aba-5-3",
        name: "ABA Rule 5.3 (Supervise AI)",
        citation: "ABA Model Rule 5.3 — Supervising nonlawyer assistants",
        scope: "Attorney must supervise AI output before relying on it in any matter.",
        posture:
          "Every run produces a signed audit record (run ID, input hash, output hash) enabling full retrospective review. The system labels all output as demonstration-only and does not auto-file or transmit. Supervision remains the attorney's obligation.",
        relevance: "governs",
      },
      {
        id: "aba-fo-512",
        name: "ABA FO 512 (2024) — GenAI",
        citation: "ABA Formal Opinion 512 (May 2024)",
        scope:
          "Competence, supervision, confidentiality, and disclosure obligations when using generative AI.",
        posture:
          "Every run is pinned to a deterministic config by inputHash — the attorney can produce a complete process description. Curated and live runs are distinguished in the audit record. The disclosure obligation (to clients and tribunals) is the firm's, not the software's.",
        relevance: "evidenced",
        bridge: { label: "Open Verified Legal AI → Demo", href: "/verified-legal-ai/demo" },
      },
      {
        id: "nist-ai-rmf",
        name: "NIST AI RMF 1.0",
        citation: "NIST AI Risk Management Framework 1.0 (Jan 2023)",
        scope:
          "GOVERN, MAP, MEASURE, MANAGE functions for responsible AI deployment.",
        posture:
          "Every run produces regulatory evidence annotations for all four NIST AI RMF functions, computed from the actual run output. MAP: jurisdiction explicit, abstain verdict maps uncertainty. MEASURE: Platt-calibrated confidence with formally proved bounds (Invention #08). MANAGE: conservative reconciliation layer, formally proved (CAL3, no sorry). GOVERN: organizational policy obligation remains with the firm.",
        relevance: "evidenced",
        bridge: { label: "Open Verified Legal AI → Demo", href: "/verified-legal-ai/demo" },
      },
      {
        id: "eu-ai-act",
        name: "EU AI Act (2024/1689)",
        citation: "Regulation (EU) 2024/1689 — Art. 13 (Transparency), Art. 14 (Human oversight)",
        scope: "High-risk AI transparency and human oversight requirements.",
        posture:
          "Every run includes machine-readable audit record (run ID, hashes, agent verdicts, LCRA chain). Output is labeled demonstration-only; no auto-filing. Attorney review is architecturally required before any use in a matter.",
        relevance: "governs",
      },
      {
        id: "soc2",
        name: "SOC 2 Type II",
        citation: "AICPA SOC 2 Type II (TSC 2017, 2022 points of focus)",
        scope:
          "Trust-services criteria (Security CC1–CC9, Availability A1, PI, Confidentiality, Privacy) for service organizations. Modern SOC 2 audits map CC controls against ISO/IEC 27002:2022 — particularly CC6↔§5.15 (access), CC7↔§8.16 (monitoring), CC8↔§8.32 (change mgmt), A1↔§5.30 (ICT continuity).",
        posture:
          "Governs the hosting infrastructure — a SOC 2 report is the operator's obligation, not a software attribute. VeriGate's audit chain (HMAC-keyed logs, CRTA receipts, enclave egress guard) produces evidence artefacts that a Type II auditor would examine for CC7 (System Operations) and CC8 (Change Management). See the Cloud & Information Security sector for the full ISO 27002:2022 control mapping.",
        relevance: "governs",
      },
      {
        id: "gdpr",
        name: "GDPR",
        citation: "EU GDPR",
        scope: "Personal-data protection and lawful cross-border data transfer.",
        posture:
          "Client-identifying data must not be included in queries without appropriate legal basis. The system handles query hashes, not raw PII, in its audit trail.",
        relevance: "governs",
      },
    ],
    evidence: {
      label: "Verified Legal AI — live product with per-run regulatory evidence",
      detail:
        "Every run of Verified Legal AI produces a machine-readable regulatory evidence bundle: ABA Rules 1.1, 1.6, 3.3, 5.3, FO-512 + NIST AI RMF GOVERN/MAP/MEASURE/MANAGE — each annotated with the specific run artifact that evidences it. The LCRA citation chain, Platt-calibrated confidence, and deterministic audit record are the sellable artifacts.",
      bridge: { label: "Open Verified Legal AI", href: "/verified-legal-ai/" },
    },
  },
];

export function getSector(id: string): Sector {
  return COMPLIANCE_MAP.find((s) => s.id === id) ?? COMPLIANCE_MAP[0];
}
