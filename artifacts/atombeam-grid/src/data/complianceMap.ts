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
        citation: "AICPA SOC 2 Type II",
        scope: "Trust-services criteria for service organizations.",
        posture:
          "Governs the hosting infrastructure. A SOC 2 report is the operator's, not a software attribute.",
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
