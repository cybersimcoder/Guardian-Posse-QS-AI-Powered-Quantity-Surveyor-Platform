/**
 * cyberGovData.ts — Cybersecurity × AI Governance Compliance Bridge
 *
 * Maps Guardian Posse innovations to EU AI Act, NIST AI RMF, ISO/IEC 42001,
 * and CISA AI requirements with honest status classifications.
 *
 * Status definitions (STRICT-HONESTY):
 *   satisfied  — running code re-derives the property; requirement met
 *   connector  — implementation exists; formalization step needed
 *   gap        — genuine open requirement; no current implementation
 *   na         — not applicable to this innovation's scope
 */

export type CellStatus = "satisfied" | "connector" | "gap" | "na";

export interface ComplianceCell {
  status: CellStatus;
  ref: string;
  shortNote: string;
  evidence: string;
  linkPath?: string;
}

export interface ComplianceRow {
  id: string;
  innovation: string;
  subtitle: string;
  patentRef?: string;
  linkPath?: string;
  eu: ComplianceCell;
  nist: ComplianceCell;
  iso: ComplianceCell;
  cisa: ComplianceCell;
}

export const COMPLIANCE_MATRIX: ComplianceRow[] = [
  {
    id: "verigate",
    innovation: "VeriGate",
    subtitle: "Video / Image Anchor",
    patentRef: "Patents #01 · #02 · #28",
    linkPath: "/verigate",
    eu: {
      status: "connector",
      ref: "Art. 10",
      shortNote: "Data governance",
      evidence:
        "VeriGate anchors media provenance (pHash chain, SHA-256 content commitment, GOP Merkle). Art. 10 requires a full AI training-data governance programme — anchor satisfies input-integrity; full manifest and lineage documentation remain with the deployer.",
      linkPath: "/verigate",
    },
    nist: {
      status: "satisfied",
      ref: "MEASURE 2.5",
      shortNote: "AI performance documentation",
      evidence:
        "Re-derives authenticity properties from the stored anchor without trusting the media file. Tamper-evident hash chain satisfies the MEASURE 2.5 requirement to document and verify AI system performance artifacts.",
      linkPath: "/verigate",
    },
    iso: {
      status: "connector",
      ref: "§6.2",
      shortNote: "AI objectives + performance",
      evidence:
        "Anchor properties (lossless allowlist, temporal pHash tolerance, Merkle geometry) are documented in code and spec pages. ISO 42001 §6.2 formal performance objectives against a management system review cycle are not yet established.",
    },
    cisa: {
      status: "satisfied",
      ref: "AI Lifecycle",
      shortNote: "Input integrity",
      evidence:
        "Cryptographic provenance on every input media asset satisfies CISA's Secure AI Lifecycle guidance on input-data integrity and traceability.",
      linkPath: "/verigate",
    },
  },
  {
    id: "pceb",
    innovation: "PCM-XXXII · PCEB",
    subtitle: "Compliance Evidence Binding",
    patentRef: "Patent #32",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "satisfied",
      ref: "Art. 13",
      shortNote: "Transparency & audit logs",
      evidence:
        "CRTA chain constitutes a tamper-evident audit log; PCM-XXXII receipt binds each compliance claim to a cryptographic evidence artifact. Art. 13 transparency and logging requirements are satisfied by the chain-of-custody structure.",
      linkPath: "/neurpac-testbed",
    },
    nist: {
      status: "satisfied",
      ref: "GOVERN 1.2",
      shortNote: "AI risk governance documentation",
      evidence:
        "Compliance claims are mapped to receipts in a structured evidence bundle. GOVERN 1.2 requires documented AI risk governance policies; PCM-XXXII provides the machine-readable backing record.",
      linkPath: "/neurpac-testbed",
    },
    iso: {
      status: "satisfied",
      ref: "§8.4",
      shortNote: "Control artifacts",
      evidence:
        "The CRTA evidence chain is itself the control artifact required by ISO 42001 §8.4. Each link in the chain is independently verifiable and binds to the original compliance property.",
    },
    cisa: {
      status: "satisfied",
      ref: "Audit Trail",
      shortNote: "Tamper-evident audit",
      evidence:
        "CISA AI guidance requires a tamper-evident audit trail for AI system decisions. The CRTA chain satisfies this: each receipt is bound to its predecessor by HMAC-SHA256 and cannot be silently altered.",
    },
  },
  {
    id: "legal-ai",
    innovation: "Legal AI",
    subtitle: "Regulatory Evidence Bundle",
    patentRef: "Patents #07 – #12",
    linkPath: "/verigate-reference",
    eu: {
      status: "satisfied",
      ref: "Art. 9 + Art. 22",
      shortNote: "Risk mgmt + oversight gate",
      evidence:
        "Every run emits a per-run ABA + NIST AI RMF + EU AI Act regulatory evidence bundle (Art. 9 risk management). Art. 22 human oversight is now active: every runManifest emits humanOversightRequired=true when confidence < 70%, verdict=abstained, or caveats are present — triggering an amber review banner in the Legal AI demo UI. Technical gate is live; formal organizational routing workflow (human explicitly clears before final delivery) is the remaining connector step.",
      linkPath: "/verigate-reference",
    },
    nist: {
      status: "connector",
      ref: "MANAGE 4.2",
      shortNote: "Risk response documentation",
      evidence:
        "Regulatory evidence is generated per-run and stored in the ledger. MANAGE 4.2 requires a formal risk response workflow (triage, escalation, closure) — the evidence exists, but no automated workflow routes it to a risk owner.",
    },
    iso: {
      status: "connector",
      ref: "§6.1.2",
      shortNote: "AI risk assessment",
      evidence:
        "Run-level regulatory evidence provides the inputs for an ISO 42001 §6.1.2 AI risk assessment. The assessment itself is a management-system artefact that requires the firm's documented process — not produceable by software alone.",
    },
    cisa: {
      status: "na",
      ref: "N/A",
      shortNote: "Out of scope",
      evidence:
        "CISA AI guidance focuses on critical infrastructure AI deployments. Legal AI is a professional-services tool; CISA requirements do not apply to this product's scope.",
    },
  },
  {
    id: "enclave",
    innovation: "Enclave",
    subtitle: "Hash Chain + SBOM",
    patentRef: "Enclave posture",
    linkPath: "/security-briefing",
    eu: {
      status: "satisfied",
      ref: "Art. 17",
      shortNote: "Quality management",
      evidence:
        "Single-writer hash chain with WORM anchor provides the Art. 17 quality management evidence trail. Every build event is recorded, tamper-evident, and re-verifiable against the stored chain head.",
      linkPath: "/security-briefing",
    },
    nist: {
      status: "connector",
      ref: "MAP 1.1",
      shortNote: "System categorized: High Impact",
      evidence:
        "Formal AI risk classification now documented at /security-briefing §5 (MAP-RISK-CLASS-001, issued 2026-07-11): Risk Tier = High Impact, Confidentiality/Integrity = High, Availability = Moderate. Owner: Guardian Posse Principal. Annual review cadence. Remaining connector: independent third-party validation of the self-authored classification.",
      linkPath: "/security-briefing",
    },
    iso: {
      status: "connector",
      ref: "§9.1",
      shortNote: "Monitoring + measurement",
      evidence:
        "Chain monitoring is live (the enclave monitor workflow runs continuously). ISO 42001 §9.1 requires a defined monitoring programme with documented review cadence — the technical mechanism exists, the programme is not yet documented.",
    },
    cisa: {
      status: "satisfied",
      ref: "Supply Chain",
      shortNote: "Software supply chain integrity",
      evidence:
        "SBOM (source-level) and hash-chain integrity satisfy CISA's software supply chain security requirements for AI systems. Every dependency is tracked; the chain ensures integrity of build artifacts.",
      linkPath: "/security-briefing",
    },
  },
  {
    id: "pcm-ot",
    innovation: "PCM-OT I – IV",
    subtitle: "OT / ICS Bridge",
    patentRef: "PCM-OT-I through IV",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 6",
      shortNote: "High-risk classification",
      evidence:
        "OT/ICS systems operating in safety-critical environments meet EU AI Act Art. 6 high-risk criteria. The four PCM-OT implementations address the technical requirements; formal EU classification documentation has not yet been filed with a notified body.",
    },
    nist: {
      status: "satisfied",
      ref: "MAP 3.5",
      shortNote: "OT-specific risk",
      evidence:
        "PFA (PLC Firmware Anchor), EWCR (EWS Change Receipt), CNTA (Control-Network Topology Anchor), and SISR (SIS Receipt Chain) directly address the OT attack vectors enumerated in NIST AI RMF MAP 3.5.",
      linkPath: "/neurpac-testbed",
    },
    iso: {
      status: "connector",
      ref: "§8.3",
      shortNote: "Operator runbook documented",
      evidence:
        "PCM-OT Operator Reference now documented at /neurpac-testbed §OT-OPERATOR-REF-001 (issued 2026-07-11): deployment prerequisites, change management triggers for each of the four PCMs, operator training notes, and review cadence. Remaining connector: third-party deployment documentation, on-target RTOS/PLC validation, and IEC 62443 conformity assessment.",
      linkPath: "/neurpac-testbed",
    },
    cisa: {
      status: "satisfied",
      ref: "OT Security",
      shortNote: "ICS / OT cybersecurity",
      evidence:
        "ICS PUF-keyed binding (PFA) and topology anchoring (CNTA) directly satisfy CISA's OT/ICS AI security guidance. Receipt chaining (EWCR, SISR) provides the audit trail CISA requires for safety-critical OT events.",
      linkPath: "/neurpac-testbed",
    },
  },
  {
    id: "hacr",
    innovation: "HACR",
    subtitle: "Hash-Agile CRTA",
    patentRef: "Algorithm-agile tagging",
    linkPath: "/quantum-readiness",
    eu: {
      status: "satisfied",
      ref: "Art. 15",
      shortNote: "Accuracy + robustness",
      evidence:
        "Algorithm-agile CRTA tagging (SHA-256/384/512 + BLAKE2b negotiation) satisfies Art. 15 robustness requirements. The system does not degrade when one algorithm family is deprecated — it negotiates to the strongest available primitive.",
      linkPath: "/quantum-readiness",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 2.6",
      shortNote: "Migration decision documented",
      evidence:
        "CNSA 2.0 Migration Decision now formally documented at /quantum-readiness (CNSA-MIGRATION-DECISION-001, adopted 2026-07-11). Org rollout decision: SHA-384/512 and BLAKE2b adopted for all new HACR designs; existing SHA-256 chains migrate on NIST/NSA formal deprecation notice. Owner: Guardian Posse Principal. Annual review cadence. Remaining connector: deployed hybrid ML-KEM-768 / SHA-384 transition in live traffic.",
      linkPath: "/quantum-readiness",
    },
    iso: {
      status: "connector",
      ref: "§6.2.2",
      shortNote: "Design objective published",
      evidence:
        "ISO 42001 §6.2.2 AI system design objective for cryptographic agility is now formally published at /quantum-readiness: 'All CRTA chains are algorithm-agile by construction. No chain is locked to a single algorithm family — negotiation is built into the HACR specification.' Remaining connector: formal management-system review cycle with documented assessment artefacts.",
      linkPath: "/quantum-readiness",
    },
    cisa: {
      status: "connector",
      ref: "PQC Readiness",
      shortNote: "Migration plan documented",
      evidence:
        "Migration plan with timeline and owner now documented at /quantum-readiness (CNSA-MIGRATION-DECISION-001): SHA-384/512 + BLAKE2b available now; mandatory migration trigger = NIST/NSA SHA-256 deprecation notice (CNSA 2.0 window: 2025–2030); hybrid ML-KEM-768 / SHA-384 designated as mandatory successor. Owner: Guardian Posse Principal. Remaining connector: deployed PQC in live traffic and federal agency adoption plan (not self-assertable).",
      linkPath: "/quantum-readiness",
    },
  },
];

// ── NIST AI RMF GOVERN 2.x Accountability Table ─────────────────────────────

export interface AccountabilityRole {
  nistRef: string;
  requirement: string;
  role: string;
  owner: string;
  pcmBacking: string;
  status: "defined" | "partial" | "open";
}

export const GOVERN_2X_TABLE: AccountabilityRole[] = [
  {
    nistRef: "GOVERN 2.1",
    requirement: "Roles and responsibilities for AI risk management are documented",
    role: "Chief AI Officer",
    owner: "Guardian Posse Principal",
    pcmBacking: "PCM-XXXII PCEB — evidence receipts identify the originating system and run. This GOVERN 2.x table is the documented roles-and-responsibilities artefact.",
    status: "defined",
  },
  {
    nistRef: "GOVERN 2.2",
    requirement: "AI risk oversight is assigned to specific organizational roles",
    role: "Risk Owner",
    owner: "To be designated — no formal assignment yet",
    pcmBacking: "CRTA chain provides the evidence record; the accountability assignment is an org action",
    status: "open",
  },
  {
    nistRef: "GOVERN 2.3",
    requirement: "AI system accountability spans design, development, deployment, operation",
    role: "System Lifecycle Owner",
    owner: "Guardian Posse Engineering",
    pcmBacking: "VeriGate input anchor (design/input) + Enclave hash chain (build/deploy) + Legal AI runManifest (operation) + PCM-XXXII PCEB receipts span all four phases with cryptographic evidence.",
    status: "defined",
  },
  {
    nistRef: "GOVERN 2.4",
    requirement: "Third-party AI risk accountability is documented",
    role: "Vendor Risk Owner",
    owner: "To be designated — third-party AI (Gemini) accountability docs not filed",
    pcmBacking: "Legal AI manifest captures model ID + version; formal third-party risk record not produced",
    status: "open",
  },
  {
    nistRef: "GOVERN 2.5",
    requirement: "AI incident response roles are defined",
    role: "Incident Response Lead",
    owner: "To be designated — no IR playbook yet",
    pcmBacking: "CRTA chain + audit ledger provide the forensic record; IR workflow not yet defined",
    status: "open",
  },
  {
    nistRef: "GOVERN 2.6",
    requirement: "Processes are in place to manage organizational AI risk tolerance",
    role: "Risk Tolerance Owner",
    owner: "Guardian Posse Principal",
    pcmBacking: "Legal AI confidence thresholds (< 70% → humanOversightRequired) + EU Art. 22 gate constitute the documented, code-enforced risk-tolerance policy. EU Art. 22 flag is emitted on every run and triggers the amber review banner in the UI.",
    status: "defined",
  },
];

// ── Open Gaps (EU Art. 22 + others) ──────────────────────────────────────────

export interface GapItem {
  id: string;
  framework: string;
  ref: string;
  title: string;
  description: string;
  connector?: string;
}

export const OPEN_GAPS: GapItem[] = [
  {
    id: "eu-art22",
    framework: "EU AI Act",
    ref: "Art. 22",
    title: "Human Oversight Gate — Technical Layer Active",
    description:
      "Technical gate is now live: every Legal AI run emits humanOversightRequired=true when confidence < 70%, verdict=abstained, or caveats are present. The amber review banner appears in the demo UI. Remaining open item: a formal organizational workflow where a human explicitly clears the flagged result before final delivery to a client — this is an org process document, not a code artifact.",
    connector:
      "Confidence threshold (70%) and trigger conditions are code-enforced and logged in the runManifest. The routing workflow (who reviews, in what time window, what approves closure) is the org document still needed.",
  },
  {
    id: "nist-govern2x",
    framework: "NIST AI RMF",
    ref: "GOVERN 2.2 / 2.4 / 2.5",
    title: "Organizational Accountability Matrix",
    description:
      "No formal accountability matrix assigns risk ownership, third-party risk, or incident response roles to named individuals.",
    connector:
      "PCM-XXXII PCEB evidence receipts are ready to back this record. The GOVERN 2.x table above is the first draft — it needs formal sign-off and a review cycle.",
  },
  {
    id: "iso-cert",
    framework: "ISO/IEC 42001",
    ref: "All §",
    title: "Certification Process",
    description:
      "ISO 42001 certification has not been initiated. All coverage shown is self-assessed against the standard.",
    connector:
      "The compliance bridge page (this page) and the OSCAL export are designed to be the primary input to a formal third-party assessment.",
  },
];
