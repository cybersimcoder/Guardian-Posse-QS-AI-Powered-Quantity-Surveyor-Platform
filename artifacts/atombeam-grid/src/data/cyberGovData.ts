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
  {
    id: "hor",
    innovation: "PCM-XLI · HOR",
    subtitle: "Human Oversight Receipt",
    patentRef: "Patent #61",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 22",
      shortNote: "Oversight decision chain live",
      evidence:
        "PCM-XLI HOR is now live server-side: POST /api/oversight/:runId records a reviewer's approve/reject/escalate decision into a CRTA-chained receipt. HOR-n = HMAC(key, runId ∥ reviewerId ∥ decision ∥ basis ∥ issuedAt ∥ prevHorTag). Oversight decisions are now as tamper-evident as the AI runs they review. Connector: no human has yet submitted a decision through the live chain — first actual review completes the gap.",
      linkPath: "/neurpac-testbed",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 2.1",
      shortNote: "Oversight workflow receipts",
      evidence:
        "HOR provides the machine-readable evidence record for human oversight decisions — a documented, chain-linked audit log of who reviewed what and decided what. GOVERN 2.1 documentation requirement is met; actual role assignments need to be recorded via AAR (PCM-XLIII).",
    },
    iso: {
      status: "connector",
      ref: "§8.5",
      shortNote: "Human review process",
      evidence:
        "ISO 42001 §8.5 requires a documented process for human review of AI outputs. HOR is the technical mechanism: each review decision is chain-linked and immutable. Connector: process document and review SOP still needed alongside the technical chain.",
    },
    cisa: {
      status: "connector",
      ref: "Human Oversight",
      shortNote: "Reviewer attribution chain",
      evidence:
        "CISA AI guidelines require attributable human oversight for high-risk AI outputs. HOR binds reviewerId + decision into a CRTA receipt — reviewer attribution is cryptographic, not just logged. Connector: first actual review submission.",
    },
  },
  {
    id: "mrr",
    innovation: "PCM-XLII · MRR",
    subtitle: "Monitoring Review Receipt",
    patentRef: "Patent #62",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 12",
      shortNote: "Log + monitoring cadence",
      evidence:
        "PCM-XLII MRR is live: POST /api/monitoring-review records a scheduled review of the enclave monitor output into a CRTA-chained receipt, including the chain-head snapshot at review time. The monitoring review receipt chain lives INSIDE the system's evidence chain — self-verifying review cadence. Connector: first actual review needed.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 4.1",
      shortNote: "Monitoring programme receipts",
      evidence:
        "NIST AI RMF MEASURE 4.1 requires ongoing monitoring with documented review cycles. MRR provides the mechanism: each scheduled review is bound into a chain-linked tag with posture summary hash + chain head snapshot. Connector: org must schedule and execute reviews using the live endpoint.",
    },
    iso: {
      status: "connector",
      ref: "§9.1",
      shortNote: "Monitoring review chain",
      evidence:
        "ISO 42001 §9.1 monitoring programme gap now has a technical implementation (MRR receipt chain). The monitoring-review-receipt chain is self-verifying: each MRR-n binds the chain-head snapshot at the time of review, proving the system state the reviewer observed. Connector: first scheduled review submitted through the live endpoint.",
      linkPath: "/security-briefing",
    },
    cisa: {
      status: "connector",
      ref: "Continuous Monitoring",
      shortNote: "Cadence evidence chain",
      evidence:
        "CISA AI guidelines require continuous monitoring with evidence of regular human review. MRR provides tamper-evident cadence evidence: each review receipt binds nextReviewDue, creating a verifiable compliance window. Connector: first review submission.",
    },
  },
  {
    id: "aar",
    innovation: "PCM-XLIII · AAR",
    subtitle: "Accountability Assignment Receipt",
    patentRef: "Patent #63",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 16",
      shortNote: "Operator accountability chain",
      evidence:
        "PCM-XLIII AAR is live: POST /api/accountability assigns an accountability role (risk-owner, vendor-risk-officer, ir-lead, dpo) into a CRTA-chained receipt. AAR-n = HMAC(key, roleId ∥ ownerEmail ∥ effectiveDate ∥ scope ∥ reviewCadence ∥ issuedAt ∥ prevAarTag). Connector: org must formally submit assignments via the live endpoint.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 2.2 / 2.4 / 2.5",
      shortNote: "Named role assignment receipts",
      evidence:
        "GOVERN 2.2 (Risk Owner), 2.4 (Vendor Risk Officer), and 2.5 (IR Lead) role assignment gaps now have a live technical implementation. Each role assignment is bound into an unforgeable, chain-linked receipt — 'who is responsible for X' is a tamper-evident fact, not a document claim. Connector: the principal(s) must submit their formal assignments.",
    },
    iso: {
      status: "connector",
      ref: "§5.3",
      shortNote: "Org roles + responsibilities",
      evidence:
        "ISO 42001 §5.3 requires formally assigned organizational roles and responsibilities for the AI management system. AAR is the mechanism — each role assignment has a receipt, a scope field, and a review cadence, making the assignment verifiable without access to internal systems. Connector: assignments must be recorded.",
    },
    cisa: {
      status: "connector",
      ref: "Accountability",
      shortNote: "Role chain attribution",
      evidence:
        "CISA AI accountability guidance requires named, attributable roles for AI risk governance. AAR converts role assignments into CRTA receipts: role tamper (who holds the role), scope tamper (what they are responsible for), and owner impersonation are all detectable. Connector: first assignment submission.",
    },
  },
  {
    id: "car",
    innovation: "PCM-XLV · CAR",
    subtitle: "Calibration Anchor Receipt",
    patentRef: "Patent #65",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 15",
      shortNote: "Calibrated confidence scores",
      evidence:
        "PCM-XLV CAR is live: POST /api/calibration records the model's Expected Calibration Error + confidence bin summary at deployment time. CAR-n = HMAC(key, modelId ∥ ECE ∥ binsSummaryHash ∥ validUntil ∥ issuedAt ∥ prevCarTag). Every inference citing a confidence score can now be traced to a tamper-evident deployment-time calibration anchor. Art. 15 accuracy/robustness requirement on confidence scores now has a technical mechanism. Connector: first formal calibration anchor needs to be submitted for the live model.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 2.5",
      shortNote: "Calibration evidence chain",
      evidence:
        "NIST AI RMF MEASURE 2.5 requires documented AI performance metrics including confidence calibration. CAR provides a tamper-evident chain of calibration parameters at each deployment — the calibration state the model was certified at is now provably recorded. Connector: org must submit the first CAR for the live Legal AI deployment.",
    },
    iso: {
      status: "connector",
      ref: "§8.2",
      shortNote: "AI system performance anchor",
      evidence:
        "ISO 42001 §8.2 AI system planning requires documented performance objectives. CAR seals the calibration-error budget into a chain-linked receipt, making the 'this model's confidence scores are calibrated' claim verifiable without internal access. Connector: first calibration anchor submission.",
    },
    cisa: {
      status: "connector",
      ref: "AI Measurement",
      shortNote: "Deployment-time calibration seal",
      evidence:
        "CISA AI measurement guidelines require documented AI performance parameters at deployment. CAR provides exactly that: a tamper-evident deployment-time receipt sealing the calibration state, valid until a declared re-calibration date. Connector: first anchor submission.",
    },
  },
  {
    id: "ddr",
    innovation: "PCM-XLVI · DDR",
    subtitle: "Drift Detection Receipt",
    patentRef: "Patent #66",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 12",
      shortNote: "Drift monitoring chain",
      evidence:
        "PCM-XLVI DDR is live: POST /api/drift records a distribution-drift measurement (KL divergence / PSI / JS divergence) as a CRTA-chained receipt. When alertRequired=true, the DDR flags the chain requiring MRR acknowledgment — proving drift was seen and acted on, not silently discarded. Art. 12 logging requirements on AI system monitoring are now technically satisfied. Connector: first drift measurement submission.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 4.1",
      shortNote: "Drift measurement receipts",
      evidence:
        "NIST AI RMF MEASURE 4.1 requires ongoing monitoring of AI system performance. DDR provides a tamper-evident chain of distribution-drift measurements — each measurement sealed with its score, threshold, and alertRequired determination. Connector: org must begin submitting drift measurements from its monitoring pipeline.",
    },
    iso: {
      status: "connector",
      ref: "§9.1",
      shortNote: "Monitoring programme extension",
      evidence:
        "ISO 42001 §9.1 monitoring programme is extended by DDR: periodic drift measurements are now INSIDE the evidence chain, not outside it. DDR-n links drift score + threshold + alertRequired into the chain — a reviewer reading the DDR chain sees the full drift history without system access. Connector: first drift measurement submission.",
    },
    cisa: {
      status: "connector",
      ref: "Continuous Monitoring",
      shortNote: "Drift alert chain",
      evidence:
        "CISA continuous monitoring guidance requires evidence of distribution shift detection. DDR provides tamper-evident drift measurement receipts with chain-linked alert flags. When a drift alert is issued, MRR must acknowledge it — the acknowledgment gap is closed by construction. Connector: first measurement submission.",
    },
  },
  {
    id: "icr",
    innovation: "PCM-XLVII · ICR",
    subtitle: "Incident Closure Receipt",
    patentRef: "Patent #67",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 73",
      shortNote: "Incident lifecycle chain",
      evidence:
        "PCM-XLVII ICR is live: POST /api/incident records each AI incident phase transition (detected → contained → remediated → closed) as a CRTA-chained receipt. ICR-n = HMAC(key, incidentId ∥ phase ∥ actorEmail ∥ severity ∥ issuedAt ∥ prevIcrTag). EU Art. 73 incident reporting requirements now have a tamper-evident technical mechanism. Phase skips and actor impersonation are detectable by construction. Connector: first incident submission.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 2.5",
      shortNote: "IR lifecycle receipts",
      evidence:
        "NIST GOVERN 2.5 requires defined incident response roles and processes. ICR closes the loop: AAR (PCM-XLIII) formally assigns the IR Lead, and ICR records their actual incident response actions in a tamper-evident chain. Together, accountability assignment + lifecycle execution are both covered. Connector: first incident submitted.",
    },
    iso: {
      status: "connector",
      ref: "§10.1",
      shortNote: "Nonconformity + corrective action",
      evidence:
        "ISO 42001 §10.1 requires documented nonconformity and corrective action processes for AI management. ICR is the tamper-evident record of corrective action: each phase (containment, remediation, closure) is chain-linked. Connector: first incident submitted through the live endpoint.",
    },
    cisa: {
      status: "connector",
      ref: "IR Attribution",
      shortNote: "Phase chain with actor attribution",
      evidence:
        "CISA AI incident response guidelines require attributable, documented incident lifecycle records. ICR provides exactly that: each phase transition binds the actor's email into the chain tag — actor impersonation is cryptographically detectable. Connector: first incident submission.",
    },
  },
  {
    id: "ear",
    innovation: "PCM-LXI · EAR",
    subtitle: "Explainability Audit Receipt",
    patentRef: "Patent #81",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 13",
      shortNote: "Explainability audit tamper-evident chain",
      evidence:
        "PCM-LXI EAR is live: POST /api/explainability seals AI explainability evaluation results (explanationMethod, evalDatasetHash, topFeaturesHash, fidelityScore, auditedBy) into a CRTA chain. EAR-n = HMAC(key, modelId ∥ explanationMethod ∥ evalDatasetHash ∥ topFeaturesHash ∥ fidelityScore ∥ auditedBy ∥ issuedAt ∥ prevEarTag). EU Art. 13 transparency: method substitution (SHAP→LIME post-hoc), score inflation, and dataset cherry-picking all produce a divergent chain. Connector: first explainability audit submitted.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 2.9",
      shortNote: "Explainability measurement chain",
      evidence:
        "NIST MEASURE 2.9 requires documented AI explainability evaluation. EAR makes explainability results tamper-evident — 'our explainability audit used this method and got this score' is chain-verifiable. A retroactively substituted method or inflated fidelity score produces a divergent chain. Connector: first explainability audit submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.5",
      shortNote: "AI explainability testing evidence",
      evidence:
        "ISO 42001 §8.5 AI system testing requires documented explainability evaluation. EAR provides exactly that: each explainability audit is sealed at submission, with the method, evaluation dataset, feature set, and fidelity score all chain-bound. Post-hoc method substitution is detectable. Connector: first explainability audit submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Transparency",
      shortNote: "Explainability audit integrity",
      evidence:
        "CISA AI transparency guidelines require honest explainability reporting. EAR binds the topFeaturesHash — selective feature omission or importance reordering changes this hash and produces a divergent chain, making cherry-picked explanations chain-detectable. Connector: first explainability audit submitted.",
    },
  },
  {
    id: "ior",
    innovation: "PCM-LXII · IOR",
    subtitle: "Incident Override Receipt",
    patentRef: "Patent #82",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 14",
      shortNote: "Human oversight tamper-evident chain",
      evidence:
        "PCM-LXII IOR is live: POST /api/override seals human override decisions (aiRecommendation, humanDecision, overrideReason, overriddenBy) into a CRTA chain. IOR-n = HMAC(key, incidentId ∥ aiRecommendation ∥ humanDecision ∥ overrideReason ∥ overriddenBy ∥ issuedAt ∥ prevIorTag). EU Art. 14 human oversight: override erasure (chain gap), auto-approve impersonation, and reason falsification all produce a divergent chain. Connector: first override submitted.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 5.2",
      shortNote: "Human review of AI decisions",
      evidence:
        "NIST GOVERN 5.2 requires documented human review of AI decisions. IOR makes override decisions tamper-evident — 'a human overrode this AI recommendation for this reason' is chain-verifiable. AI auto-approve impersonation (wrong email in overriddenBy) produces a divergent chain. Connector: first override submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.6",
      shortNote: "AI human control evidence",
      evidence:
        "ISO 42001 §8.6 AI system control requires documented human intervention capability. IOR provides exactly that: each human override is sealed at the moment of action, binding the AI recommendation, human decision, reason, and reviewer identity into a chain — retroactive deletion produces a detectable gap. Connector: first override submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Human Control",
      shortNote: "Override attribution integrity",
      evidence:
        "CISA AI human control guidelines require attributable human oversight. IOR binds the overriddenBy email into the chain tag — impersonating a human reviewer or recording an AI auto-approve as a human decision produces a divergent chain. Connector: first override submitted.",
    },
  },
  {
    id: "dcr",
    innovation: "PCM-LXIII · DCR",
    subtitle: "Data Currency Receipt",
    patentRef: "Patent #83",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 10",
      shortNote: "Data freshness tamper-evident chain",
      evidence:
        "PCM-LXIII DCR is live: POST /api/datacurrency seals data freshness assessment at deployment authorization (datasetVintage, stalenessThresholdDays, dataAgeAtDeploymentDays, verdict, approvedBy) into a CRTA chain. DCR-n = HMAC(key, modelId ∥ datasetVintage ∥ stalenessThresholdDays ∥ dataAgeAtDeploymentDays ∥ verdict ∥ approvedBy ∥ issuedAt ∥ prevDcrTag). EU Art. 10: threshold creep and vintage falsification produce a divergent chain. Connector: first data currency assessment submitted.",
    },
    nist: {
      status: "connector",
      ref: "MAP 3.1",
      shortNote: "AI deployment context currency",
      evidence:
        "NIST MAP 3.1 requires AI system risk context documentation including data currency. DCR makes data freshness tamper-evident at the point of deployment authorization — staleness threshold creep (quietly raised to justify a stale deployment) changes the threshold field and produces a divergent chain. Connector: first data currency assessment submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.3",
      shortNote: "AI training data currency evidence",
      evidence:
        "ISO 42001 §8.3 data management requires documented training data quality including currency. DCR provides exactly that: each deployment authorization seals the dataset vintage and applied staleness threshold — retroactive threshold creep is chain-detectable. Connector: first data currency assessment submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Data Quality",
      shortNote: "Dataset staleness integrity",
      evidence:
        "CISA AI data quality guidelines require honest data currency documentation. DCR binds both the vintage and the threshold into the chain — a 'stale-blocked' verdict cannot be retroactively flipped to 'fresh' without producing a divergent chain. Connector: first data currency assessment submitted.",
    },
  },
  {
    id: "pmr",
    innovation: "PCM-LXIV · PMR",
    subtitle: "Post-Market Monitoring Receipt",
    patentRef: "Patent #84",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 72",
      shortNote: "Post-market surveillance chain",
      evidence:
        "PCM-LXIV PMR is live: POST /api/postmarketmonitoring seals monitoring check results (metricName, measuredValue, threshold, verdict, monitoredBy) into a CRTA chain. PMR-n = HMAC(key, modelId ∥ metricName ∥ measuredValue ∥ threshold ∥ verdict ∥ monitoredBy ∥ issuedAt ∥ prevPmrTag). EU Art. 72 post-market surveillance: suppressed failures, threshold creep, and metric substitution all produce a divergent chain. Connector: first monitoring check submitted.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 2.7",
      shortNote: "AI system monitoring chain",
      evidence:
        "NIST MEASURE 2.7 requires documented ongoing AI system monitoring. PMR makes monitoring results tamper-evident — suppressed 'fail' verdicts produce a chain gap, quietly raised thresholds change the threshold field, and post-hoc metric substitution changes the metricName field — all produce divergent chains. Connector: first monitoring check submitted.",
    },
    iso: {
      status: "connector",
      ref: "§9.1",
      shortNote: "AI performance monitoring evidence",
      evidence:
        "ISO 42001 §9.1 performance evaluation requires documented ongoing monitoring. PMR provides exactly that: each monitoring check is sealed at execution time, binding the metric, measured value, threshold, and verdict — retroactive manipulation of any field produces a divergent chain. Connector: first monitoring check submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Monitoring",
      shortNote: "Post-market metric integrity",
      evidence:
        "CISA AI monitoring guidelines require honest post-deployment performance reporting. PMR binds the threshold into the chain — threshold creep after a near-miss (raise the bar so the next check passes) changes the threshold field and produces a divergent PMR tag, making threshold manipulation chain-detectable. Connector: first monitoring check submitted.",
    },
  },
  {
    id: "scr",
    innovation: "PCM-LVII · SCR",
    subtitle: "Supply Chain Receipt",
    patentRef: "Patent #77",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 13",
      shortNote: "Model provenance chain",
      evidence:
        "PCM-LVII SCR is live: POST /api/supplychain seals AI model supply chain provenance (baseModelId, trainingDataSourceHash, fineTunerProvider, sbomHash, certifiedBy) into a CRTA chain at certification. SCR-n = HMAC(key, modelId ∥ baseModelId ∥ trainingDataSourceHash ∥ fineTunerProvider ∥ sbomHash ∥ certifiedBy ∥ issuedAt ∥ prevScrTag). EU Art. 13 transparency: base model swaps, undisclosed fine-tuning providers, and SBOM alterations all produce a divergent chain. Connector: first supply chain receipt submitted.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 6.1",
      shortNote: "AI supply chain trustworthiness",
      evidence:
        "NIST AI RMF GOVERN 6.1 requires AI supply chain transparency. SCR makes supply chain provenance tamper-evident at the point of certification — 'the model in production has the certified supply chain' is chain-verifiable. Undisclosed vendor substitutions and SBOM alterations post-certification produce a divergent chain. Connector: first supply chain receipt submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.4",
      shortNote: "AI supply chain control",
      evidence:
        "ISO 42001 §8.4 AI system operation requires documented supply chain control. SCR closes the gap: each model certification is a chain-linked receipt binding the base model, training data source, and SBOM — 'the model we certified is the model we deployed' is now verifiable. Connector: first supply chain receipt submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Supply Chain",
      shortNote: "SBOM integrity chain",
      evidence:
        "CISA AI supply chain guidelines require SBOM documentation and integrity. SCR binds the SBOM hash into the certification chain — any post-certification SBOM alteration produces a divergent SCR tag, making silent dependency substitution detectable. Connector: first supply chain receipt submitted.",
    },
  },
  {
    id: "tcr",
    innovation: "PCM-LVIII · TCR",
    subtitle: "Training Configuration Receipt",
    patentRef: "Patent #78",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 10",
      shortNote: "Training config tamper-evident chain",
      evidence:
        "PCM-LVIII TCR is live: POST /api/trainingconfig seals training run configuration (datasetHash, hyperparamsHash, frameworkId, computeBudget, certifiedBy) at model certification. TCR-n = HMAC(key, modelId ∥ datasetHash ∥ hyperparamsHash ∥ frameworkId ∥ computeBudget ∥ certifiedBy ∥ issuedAt ∥ prevTcrTag). EU Art. 10: dataset swaps, altered hyperparameters, and framework mismatches all produce a divergent chain. Connector: first training certification submitted.",
    },
    nist: {
      status: "connector",
      ref: "MANAGE 2.2",
      shortNote: "Training run certification",
      evidence:
        "NIST MANAGE 2.2 requires documented AI model training practices. TCR makes training config tamper-evident at certification — 'this is the model trained on this data with these params' is chain-verifiable. Retroactive alteration of the certified dataset or hyperparameters produces a divergent chain. Connector: first training certification submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.3",
      shortNote: "AI training data evidence",
      evidence:
        "ISO 42001 §8.3 data management requires documented training data practices. TCR binds the dataset hash at certification — any post-certification dataset substitution claim produces a divergent chain, making training data honesty tamper-evident. Connector: first training certification submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Model Provenance",
      shortNote: "Training config integrity",
      evidence:
        "CISA AI model provenance guidelines require documented training configurations. TCR provides exactly that: a tamper-evident receipt sealing the full training config at the moment of certification, not reconstructable after the fact. Connector: first training certification submitted.",
    },
  },
  {
    id: "bar",
    innovation: "PCM-LIX · BAR",
    subtitle: "Bias Assessment Receipt",
    patentRef: "Patent #79",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 10",
      shortNote: "Bias evaluation tamper-evident chain",
      evidence:
        "PCM-LIX BAR is live: POST /api/biasassessment seals bias evaluation results (demographicParityDelta, equalizedOddsDelta, evalDatasetHash, metricsHash, assessedBy) into a CRTA chain. BAR-n = HMAC(key, modelId ∥ evalDatasetHash ∥ demographicParityDelta ∥ equalizedOddsDelta ∥ metricsHash ∥ assessedBy ∥ issuedAt ∥ prevBarTag). EU Art. 10 non-discrimination: score inflation and selective metric omission both produce a divergent chain. Connector: first bias assessment submitted.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 2.5",
      shortNote: "Bias measurement chain",
      evidence:
        "NIST MEASURE 2.5 requires documented bias and fairness evaluation. BAR makes bias results tamper-evident — a retroactively lowered demographic parity delta (score inflation) produces a different BAR tag from the certified one. The full metrics hash binds all metrics, not just the favorable ones. Connector: first bias assessment submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.5",
      shortNote: "AI fairness testing evidence",
      evidence:
        "ISO 42001 §8.5 AI system testing requires documented fairness evaluation results. BAR provides a tamper-evident chain: cherry-picked evaluation datasets and selectively omitted unfavorable metrics both alter the hash and produce a divergent chain. Connector: first bias assessment submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Fairness",
      shortNote: "Bias score integrity",
      evidence:
        "CISA AI fairness guidelines require honest bias reporting. BAR binds the full metrics JSON hash — any selective omission of unfavorable bias categories changes the metricsHash and produces a divergent chain, making selective reporting chain-detectable. Connector: first bias assessment submitted.",
    },
  },
  {
    id: "cfr",
    innovation: "PCM-LX · CFR",
    subtitle: "Consent & Fairness Receipt",
    patentRef: "Patent #80",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 10 + GDPR",
      shortNote: "Consent scope tamper-evident chain",
      evidence:
        "PCM-LX CFR is live: POST /api/consentfairness seals data consent records (consentScope, consentBasis, purposeHash, expiryHash, recordedBy) into a CRTA chain. CFR-n = HMAC(key, dataSubjectId ∥ consentScope ∥ consentBasis ∥ purposeHash ∥ expiryHash ∥ recordedBy ∥ issuedAt ∥ prevCfrTag). EU Art. 10 data governance + GDPR Art. 6: retroactive scope expansion ('inference_only' → 'training') and falsified consent bases produce a divergent chain. Connector: first consent record submitted.",
    },
    nist: {
      status: "connector",
      ref: "MAP 1.6",
      shortNote: "Data consent lifecycle chain",
      evidence:
        "NIST MAP 1.6 requires documented AI data practices including consent. CFR makes consent records tamper-evident — 'we have the consent we claim for the scope we claim' is now chain-verifiable. Retroactive scope expansion changes the consentScope field and produces a divergent chain. Connector: first consent record submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.3",
      shortNote: "AI data consent evidence",
      evidence:
        "ISO 42001 §8.3 data management requires documented consent practices. CFR provides exactly that: each consent event is sealed at the moment of recording, with the subject pseudonym, scope, basis, and purpose all chain-bound. Retroactive purpose expansion is detectable. Connector: first consent record submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Data Rights",
      shortNote: "GDPR consent integrity",
      evidence:
        "CISA AI data rights guidelines require honest consent documentation. CFR makes consent basis falsification detectable — changing 'consent' to 'legitimate_interest' retroactively produces a divergent chain. The purposeHash binds the exact stated purpose at the time of recording. Connector: first consent record submitted.",
    },
  },
  {
    id: "aur",
    innovation: "PCM-LIII · AUR",
    subtitle: "Audit Trail Receipt",
    patentRef: "Patent #73",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 17",
      shortNote: "Audit log tamper-evidence chain",
      evidence:
        "PCM-LIII AUR is live: POST /api/audittrail seals each audit event (eventType, actor, resourceId, actionSummaryHash, outcome) into a CRTA chain. AUR-n = HMAC(key, eventType ∥ actor ∥ resourceId ∥ actionSummaryHash ∥ outcome ∥ issuedAt ∥ prevAurTag). EU Art. 17 requires audit trail integrity — AUR makes 'this audit log has not been tampered with' chain-verifiable without depending on the audit store's own integrity. Actor impersonation and record alteration both produce a divergent chain. Connector: first audit event sealed.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 5.2",
      shortNote: "AI system audit integrity",
      evidence:
        "NIST AI RMF GOVERN 5.2 requires integrity of AI accountability records. AUR closes the self-referential gap: the audit chain is independent of the audit store — a compromised store cannot silently erase its own evidence of compromise. Connector: first audit event sealed.",
    },
    iso: {
      status: "connector",
      ref: "§9.1",
      shortNote: "AI monitoring evidence chain",
      evidence:
        "ISO 42001 §9.1 AI system monitoring requires documented, trustworthy audit records. AUR provides exactly that: each audit event is sealed into a CRTA chain at the moment of occurrence, not reconstructed later. Connector: first audit event sealed.",
    },
    cisa: {
      status: "connector",
      ref: "Audit Integrity",
      shortNote: "Tamper-evident audit records",
      evidence:
        "CISA AI audit guidelines require that audit records be tamper-resistant. AUR provides a CRTA chain where any deletion, alteration, or insertion of a sealed record produces a verifiable divergence — without requiring access to the underlying database. Connector: first audit event sealed.",
    },
  },
  {
    id: "pcr",
    innovation: "PCM-LIV · PCR",
    subtitle: "Policy Change Receipt",
    patentRef: "Patent #74",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 9",
      shortNote: "Guardrail change tamper-evident chain",
      evidence:
        "PCM-LIV PCR is live: POST /api/policy seals every AI policy/guardrail config change (policyId, version, changeType, policyConfigHash, changedBy, changeReason) into a CRTA chain. PCR-n = HMAC(key, policyId ∥ policyVersion ∥ changeType ∥ policyConfigHash ∥ changedBy ∥ changeReason ∥ issuedAt ∥ prevPcrTag). EU Art. 9 risk management: silent rollback of safety guardrails (changeType=rollback) and shadow-policy attacks produce distinct, detectable chain entries. Connector: first policy change sealed.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 1.7",
      shortNote: "AI policy change evidence",
      evidence:
        "NIST GOVERN 1.7 requires documented AI policy maintenance. PCR makes every policy change tamper-evident: 'the certified policy is the enforced policy' is now chain-verifiable. Any policy downgrade or unauthorized change produces a new chain entry attributing it to a named actor. Connector: first policy change sealed.",
    },
    iso: {
      status: "connector",
      ref: "§8.6",
      shortNote: "AI policy change control",
      evidence:
        "ISO 42001 §8.6 AI system change control requires documented policy updates. PCR closes the gap: 'the policy was changed from X to Y on date Z by person P' is now a tamper-evident chain-verifiable claim. Connector: first policy change sealed.",
    },
    cisa: {
      status: "connector",
      ref: "Policy Integrity",
      shortNote: "Guardrail rollback detection",
      evidence:
        "CISA AI guardrail integrity requires that safety constraints cannot be silently removed. PCR makes every disable or rollback event chain-verifiable — the changeType field is bound into the HMAC, so a rollback cannot be disguised as an update. Connector: first policy change sealed.",
    },
  },
  {
    id: "fbr",
    innovation: "PCM-LV · FBR",
    subtitle: "Feedback Binding Receipt",
    patentRef: "Patent #75",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 14",
      shortNote: "Human oversight feedback chain",
      evidence:
        "PCM-LV FBR is live: POST /api/feedback seals each feedback submission (runId, feedbackType, rating, feedbackSummaryHash, submittedBy) into a CRTA chain. FBR-n = HMAC(key, runId ∥ feedbackType ∥ rating ∥ feedbackSummaryHash ∥ submittedBy ∥ issuedAt ∥ prevFbrTag). EU Art. 14 human oversight: retroactive rating changes and selective deletion of negative feedback both produce a divergent chain — 'the feedback record has not been curated post-hoc' is chain-verifiable. Connector: first feedback sealed.",
    },
    nist: {
      status: "connector",
      ref: "MANAGE 3.2",
      shortNote: "AI performance feedback integrity",
      evidence:
        "NIST MANAGE 3.2 requires monitoring of AI system performance through feedback loops. FBR makes those feedback loops tamper-evident: rating suppression (changing negative to positive) and feedback detail falsification both produce a divergent chain. Connector: first feedback sealed.",
    },
    iso: {
      status: "connector",
      ref: "§9.2",
      shortNote: "AI feedback record integrity",
      evidence:
        "ISO 42001 §9.2 AI system evaluation requires trustworthy feedback records. FBR provides exactly that: each feedback submission is sealed at the moment of submission, not reconstructable after the fact. Post-hoc curation of the feedback corpus is chain-detectable. Connector: first feedback sealed.",
    },
    cisa: {
      status: "connector",
      ref: "Human Oversight",
      shortNote: "Feedback suppression detection",
      evidence:
        "CISA AI human oversight guidelines require that operator feedback mechanisms cannot be gamed. FBR's chain makes negative feedback suppression detectable — each missing FBR link in a run's feedback history is a verifiable gap. Connector: first feedback sealed.",
    },
  },
  {
    id: "vcr",
    innovation: "PCM-LVI · VCR",
    subtitle: "Vulnerability Correction Receipt",
    patentRef: "Patent #76",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 9",
      shortNote: "Vuln remediation tamper-evident chain",
      evidence:
        "PCM-LVI VCR is live: POST /api/vulncorrection seals each vulnerability remediation event (vulnerabilityId, severity, remediationType, remediationSummaryHash, remediatedBy) into a CRTA chain. VCR-n = HMAC(key, vulnerabilityId ∥ severity ∥ remediationType ∥ remediationSummaryHash ∥ remediatedBy ∥ issuedAt ∥ prevVcrTag). EU Art. 9: severity downgrading, false remediation claims, and wrong-vulnerability attestation all produce a divergent chain. Connector: first remediation event sealed.",
    },
    nist: {
      status: "connector",
      ref: "MANAGE 4.1",
      shortNote: "AI risk treatment evidence",
      evidence:
        "NIST MANAGE 4.1 requires documented AI risk treatment including vulnerability remediation. VCR makes every fix tamper-evident: 'we patched CVE-XXXX on date X by person P' is now chain-verifiable — no retroactive modification of the remediation date, severity, or approach is possible without breaking the chain. Connector: first remediation event sealed.",
    },
    iso: {
      status: "connector",
      ref: "§10.1",
      shortNote: "AI nonconformity correction evidence",
      evidence:
        "ISO 42001 §10.1 AI system nonconformity and corrective action requires documented remediation. VCR provides a tamper-evident chain of every remediation event, attributing each fix to a named actor — 'this vulnerability was corrected by this person at this time' is now a chain-verifiable fact. Connector: first remediation event sealed.",
    },
    cisa: {
      status: "connector",
      ref: "Vulnerability Management",
      shortNote: "Remediation date integrity",
      evidence:
        "CISA AI vulnerability management guidelines require accurate remediation timelines. VCR makes the remediation timestamp chain-bound — the issuedAt value is sealed into the HMAC, so retroactive backdating of a fix produces a verifiable chain divergence. Connector: first remediation event sealed.",
    },
  },
  {
    id: "mdr",
    innovation: "PCM-XLIX · MDR",
    subtitle: "Model Deployment Receipt",
    patentRef: "Patent #69",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 13",
      shortNote: "Certified deployment config sealed",
      evidence:
        "PCM-XLIX MDR is live: POST /api/deployment seals the full model deployment configuration (modelId, modelVersion, endpointUrl, systemPromptHash, temperature, maxTokens, deployedBy) into a CRTA chain at go-live. MDR-n = HMAC(key, modelId ∥ modelVersion ∥ endpointUrl ∥ systemPromptHash ∥ temperature ∥ maxTokens ∥ deployedBy ∥ issuedAt ∥ prevMdrTag). Art. 13 requires transparency about system characteristics — MDR makes 'you are running the certified config' a tamper-evident fact. Connector: first deployment receipt submitted.",
    },
    nist: {
      status: "connector",
      ref: "MANAGE 1.3",
      shortNote: "Deployment config trustworthiness",
      evidence:
        "NIST AI RMF MANAGE 1.3 requires that AI system configurations be tracked and controlled across deployments. MDR provides tamper-evident deployment config receipts — model substitution, prompt swap, and inference parameter drift all produce a divergent chain. Connector: first deployment receipt submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.4",
      shortNote: "AI system change control",
      evidence:
        "ISO 42001 §8.4 AI system operation requires documented change control. MDR closes the gap: each deployment (or re-deployment) is a new chain link proving what config went live. Connector: first deployment receipt submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Config Management",
      shortNote: "Deployment config integrity",
      evidence:
        "CISA AI configuration management requires that deployed AI configurations are documented and verifiable. MDR provides exactly that: a tamper-evident deployment-time receipt sealing all inference parameters including the system prompt hash. Connector: first submission.",
    },
  },
  {
    id: "pir",
    innovation: "PCM-L · PIR",
    subtitle: "Prompt Integrity Receipt",
    patentRef: "Patent #70",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 13",
      shortNote: "Approved prompt hash chain",
      evidence:
        "PCM-L PIR is live: POST /api/prompt seals the approved system prompt's SHA-256 hash into a CRTA chain at the moment of human approval. PIR-n = HMAC(key, promptVersion ∥ promptHash ∥ purpose ∥ approvedBy ∥ issuedAt ∥ prevPirTag). Art. 13 transparency: if the runtime prompt hash diverges from the latest PIR, prompt substitution is detectable — without the system ever seeing the prompt text. Connector: first approved prompt hash submitted.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 1.2",
      shortNote: "AI policy documentation chain",
      evidence:
        "NIST GOVERN 1.2 requires that AI system policies (including system prompts) be documented and version-controlled. PIR makes prompt version control tamper-evident — each approval is a chain-linked receipt attributing the approval to a named actor. Connector: first PIR submitted for the Legal AI system prompt.",
    },
    iso: {
      status: "connector",
      ref: "§8.2",
      shortNote: "Prompt approval evidence",
      evidence:
        "ISO 42001 §8.2 AI system design requires documentation of system constraints including prompt configuration. PIR seals prompt approval into the evidence chain — 'this prompt was approved by X on date Y' is now chain-verifiable. Connector: first submission.",
    },
    cisa: {
      status: "connector",
      ref: "Prompt Security",
      shortNote: "Runtime prompt integrity",
      evidence:
        "CISA AI security guidelines flag prompt injection as a key attack vector. PIR provides a chain-based defense: a verifier can compare the runtime prompt hash against the certified PIR — any substitution is immediately detectable. Connector: first approved prompt hash submitted.",
    },
  },
  {
    id: "drr",
    innovation: "PCM-LI · DRR",
    subtitle: "Data Retention Receipt",
    patentRef: "Patent #71",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 10",
      shortNote: "Data purge tamper-evident chain",
      evidence:
        "PCM-LI DRR is live: POST /api/retention records each data purge event (datasetId, purgeType, recordCount, purgeReason, executedBy) as a CRTA-chained receipt. DRR-n = HMAC(key, datasetId ∥ purgeType ∥ recordCount ∥ purgeReason ∥ executedBy ∥ issuedAt ∥ prevDrrTag). EU Art. 10 data governance + GDPR Art. 5(1)(e) storage limitation: 'we deleted what we said we'd delete' is now chain-verifiable. Backdating and count falsification produce a divergent chain. Connector: first purge event submitted.",
    },
    nist: {
      status: "connector",
      ref: "MAP 1.6",
      shortNote: "Data lifecycle evidence",
      evidence:
        "NIST AI RMF MAP 1.6 requires documented AI training and inference data practices. DRR closes the purge gap: every data deletion event is now tamper-evident, with the executor's email sealed into the chain. Connector: first purge event submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.3",
      shortNote: "Data management receipts",
      evidence:
        "ISO 42001 §8.3 data management requires records of data lifecycle events. DRR provides exactly that: a tamper-evident chain of purge events that a third-party auditor can verify without internal system access. Connector: first purge event submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Data Governance",
      shortNote: "GDPR purge chain",
      evidence:
        "CISA AI data governance guidelines require documented data retention and deletion practices. DRR makes each purge event an attributable, chain-linked, tamper-evident fact. Connector: first purge event submitted.",
    },
  },
  {
    id: "rtr",
    innovation: "PCM-LII · RTR",
    subtitle: "Red Team Receipt",
    patentRef: "Patent #72",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 9",
      shortNote: "Adversarial test results chain",
      evidence:
        "PCM-LII RTR is live: POST /api/redteam seals adversarial test results (testSuiteId, testerEmail, passRate, failureCategoriesSummaryHash, coverageLevel) into a CRTA chain. RTR-n = HMAC(key, testSuiteId ∥ testerEmail ∥ passRate ∥ failureCategoriesSummaryHash ∥ coverageLevel ∥ issuedAt ∥ prevRtrTag). EU Art. 9 risk management: score inflation and failure suppression both produce a divergent chain — adversarial test integrity is tamper-evident. Connector: first red team run submitted.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 4.2",
      shortNote: "Adversarial testing receipts",
      evidence:
        "NIST AI RMF GOVERN 4.2 requires documented adversarial testing of AI systems. RTR closes the gap: each red team exercise produces a chain-linked receipt attributing the results to a named tester. Pass rate inflation and failure category suppression are both detectable by construction. Connector: first RTR submitted.",
    },
    iso: {
      status: "connector",
      ref: "§8.5",
      shortNote: "AI testing evidence chain",
      evidence:
        "ISO 42001 §8.5 AI system testing requires documented test results. RTR provides tamper-evident adversarial test records — the failure category hash binds the full scope of what failed, not just what was reported. Connector: first RTR submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Adversarial Robustness",
      shortNote: "Red team integrity",
      evidence:
        "CISA AI adversarial robustness guidelines require documented red team exercises with honest failure reporting. RTR makes both the pass rate and the failure scope chain-verifiable — neither can be altered post-submission without breaking the receipt. Connector: first RTR submitted.",
    },
  },
  {
    id: "efr",
    innovation: "PCM-XLVIII · EFR",
    subtitle: "Evidence Freshness Receipt",
    patentRef: "Patent #68",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 17",
      shortNote: "Evidence validity window sealed",
      evidence:
        "PCM-XLVIII EFR is live: POST /api/freshness stamps any compliance receipt (HOR, MRR, AAR, CLC, CAR, DDR, ICR) with a sealed validity window and reevaluation trigger. EFR-n = HMAC(key, targetReceiptType ∥ targetReceiptId ∥ targetReceiptTag ∥ validUntil ∥ reevaluationTrigger ∥ issuedAt ∥ prevEfrTag). Closes the stale-receipt problem: Art. 17 requires documentation systems to stay current — EFR makes 'still fresh' a cryptographically provable fact. Connector: first freshness stamp submission.",
    },
    nist: {
      status: "connector",
      ref: "MEASURE 4.2",
      shortNote: "Evidence freshness chain",
      evidence:
        "NIST AI RMF MEASURE 4.2 requires regular review of AI performance documentation to ensure currency. EFR stamps each receipt with a declared validity window — expired receipts are evidence of a gap, not a hidden one. The chain tells the truth about evidence age. Connector: first freshness stamp submission.",
    },
    iso: {
      status: "connector",
      ref: "§9.1",
      shortNote: "Monitoring review cycle window",
      evidence:
        "ISO 42001 §9.1 monitoring programme requires that reviewed evidence remains current. EFR closes the loop: each MRR (monitoring review) receipt can be stamped with a validUntil date and a reevaluationTrigger (model_update, drift_alert, periodic), making the review cycle's validity window a chain-verifiable fact. Connector: first freshness stamp submitted.",
    },
    cisa: {
      status: "connector",
      ref: "Evidence Currency",
      shortNote: "Stale-receipt detection",
      evidence:
        "CISA AI guidelines require that compliance evidence be kept current. EFR provides machine-readable, tamper-evident evidence freshness windows — a verifier can determine whether any compliance receipt is within its declared validity window without system access. Connector: first freshness stamp submitted.",
    },
  },
  {
    id: "clc",
    innovation: "PCM-XLIV · CLC",
    subtitle: "Compliance Lifecycle Chain",
    patentRef: "Patent #64",
    linkPath: "/neurpac-testbed",
    eu: {
      status: "connector",
      ref: "Art. 9 + Art. 22",
      shortNote: "Full lifecycle chain PCEB × HOR",
      evidence:
        "PCM-XLIV CLC composes PCEB (PCM-XXXII, Art. 9 evidence) + HOR (PCM-XLI, Art. 22 oversight) into a single receipt: CLC-n = HMAC(key, runId ∥ bundleRoot ∥ horTag ∥ horSerial ∥ issuedAt ∥ prevClcTag). Proves the reviewer saw the compliance evidence BEFORE making their oversight decision — temporal ordering is cryptographically sealed. Connector: first HOR submission triggers first CLC automatically.",
    },
    nist: {
      status: "connector",
      ref: "GOVERN 1.7",
      shortNote: "Lifecycle accountability chain",
      evidence:
        "GOVERN 1.7 requires documented AI lifecycle accountability. CLC is the first compliance chain spanning automated evidence generation + human oversight review in a single CRTA receipt — the complete chain of custody. Connector: first actual oversight decision generates the first CLC.",
    },
    iso: {
      status: "connector",
      ref: "§8.4 + §8.5",
      shortNote: "Evidence + review composition",
      evidence:
        "ISO 42001 §8.4 (control artifacts) + §8.5 (human review process) are composed into a single CLC receipt, closing the loop between automated control evidence and human review decisions. Connector: first oversight decision generates the first CLC.",
    },
    cisa: {
      status: "connector",
      ref: "Full Lifecycle",
      shortNote: "End-to-end tamper-evident chain",
      evidence:
        "CISA AI lifecycle guidance requires end-to-end tamper-evident accountability. CLC is the first implementation that binds AI decision evidence + human oversight decision into a single chain, making the complete lifecycle tamper-evident. Connector: first oversight decision.",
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
    owner: "To be designated — AAR receipt mechanism live, formal assignment pending",
    pcmBacking: "PCM-XLIII AAR now live: POST /api/accountability with roleId='risk-owner' creates an unforgeable, chain-linked assignment receipt. Technical mechanism ready; org must submit the assignment.",
    status: "partial",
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
    owner: "To be designated — AAR receipt mechanism live, formal assignment pending",
    pcmBacking: "PCM-XLIII AAR live: roleId='vendor-risk-officer' creates a chain-linked receipt binding owner, scope (Gemini/third-party AI), effective date, and review cadence. Technical mechanism ready; org must submit.",
    status: "partial",
  },
  {
    nistRef: "GOVERN 2.5",
    requirement: "AI incident response roles are defined",
    role: "Incident Response Lead",
    owner: "To be designated — AAR receipt mechanism live; IR Playbook (§6) documented",
    pcmBacking: "PCM-XLIII AAR live: roleId='ir-lead' creates a chain-linked assignment receipt. AI-IR-PLAYBOOK-001 (6-phase IR playbook) documented in /security-briefing §6. Technical mechanism + playbook ready; org must submit formal assignment.",
    status: "partial",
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
    id: "iso-cert",
    framework: "ISO/IEC 42001",
    ref: "All §",
    title: "Certification Process",
    description:
      "ISO 42001 certification has not been initiated. All coverage shown is self-assessed against the standard. MRR (PCM-XLII) now provides tamper-evident monitoring review receipts satisfying §9.1; AAR (PCM-XLIII) addresses §5.3 role assignments. The structural self-assessment is now backed by running code across most sections.",
    connector:
      "The compliance bridge page (this page), the OSCAL export, and the four new receipt chains (HOR/MRR/AAR/CLC) are designed to be the primary input to a formal third-party assessment. Certification requires a notified body — not self-assertable.",
  },
];
