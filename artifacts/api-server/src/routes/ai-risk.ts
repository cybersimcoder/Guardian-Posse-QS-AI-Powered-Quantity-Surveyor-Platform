import { Router } from "express";
import { pool } from "@workspace/db";
import { isAdmin } from "../middleware/security.js";

const router = Router();

function verifiedEmail(req: any): string | null {
  return (req as any).verifiedEmail ?? null;
}

function inherentRisk(l: number, i: number) { return l * i; }
function residualRisk(rl: number, ri: number) { return rl * ri; }

const STARTER_RISKS = [
  {
    category: "Bias & Discrimination",
    description: "AI model produces outputs that are systematically biased against protected classes, resulting in discriminatory decisions in hiring, credit, or service delivery.",
    businessImpact: "Regulatory fines, reputational damage, litigation under ECOA, Title VII, or EU AI Act Article 9.",
    likelihood: 3, impact: 4,
    existingControls: "Fairness metrics tracked in model card; bias testing suite run at model release.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "AI Ethics Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Model card v1.2; Fairness audit report Q2-2026",
  },
  {
    category: "Hallucination",
    description: "AI system generates factually incorrect, fabricated, or misleading outputs presented as authoritative information.",
    businessImpact: "Incorrect decisions, legal liability, loss of user trust, potential harm in high-stakes use cases (medical, legal, financial).",
    likelihood: 4, impact: 4,
    existingControls: "Human-in-the-loop review for critical outputs; confidence thresholds enforced; retrieval-augmented generation (RAG) in use.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "ML Engineering Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "HITL process SOP-AI-003; RAG pipeline documentation",
  },
  {
    category: "Prompt Injection",
    description: "Malicious actors craft inputs that override or bypass system instructions, causing the AI to perform unauthorized actions or leak sensitive data.",
    businessImpact: "Data exfiltration, unauthorized system access, reputational damage, regulatory violation.",
    likelihood: 3, impact: 5,
    existingControls: "Input sanitization layer; prompt boundary enforcement; red-team exercises conducted quarterly.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 4,
    riskOwner: "CISO / AI Security",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "Red Team Report 2026-Q2; Input Validation SOP-SEC-017",
  },
  {
    category: "Sensitive Data Leakage",
    description: "AI model memorizes, retrieves, or outputs PII, PHI, trade secrets, or other sensitive data from training or context windows.",
    businessImpact: "GDPR/HIPAA fines, breach notification obligations, competitive harm, litigation.",
    likelihood: 3, impact: 5,
    existingControls: "Data minimization at training time; PII scrubbing pipeline; output filtering for known sensitive patterns.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "Data Protection Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "DPIA Report 2026-01; Output Filter Logs",
  },
  {
    category: "Model Drift",
    description: "AI model performance degrades over time as the distribution of real-world data diverges from training data, leading to inaccurate or unreliable outputs.",
    businessImpact: "Degraded service quality, incorrect decisions, undetected failures in production.",
    likelihood: 4, impact: 3,
    existingControls: "Monthly performance monitoring dashboards; drift detection alerts configured; retraining pipeline documented.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "ML Operations Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "MLOps Monitoring Dashboard; Drift Alert Runbook",
  },
  {
    category: "Lack of Explainability",
    description: "AI decisions cannot be explained or justified to affected individuals, regulators, or auditors, creating compliance gaps and undermining trust.",
    businessImpact: "Regulatory non-compliance (EU AI Act Art. 13, GDPR Art. 22), failed audits, inability to contest incorrect decisions.",
    likelihood: 3, impact: 4,
    existingControls: "SHAP/LIME explanations generated for high-stakes decisions; explainability report template in use.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "AI Governance Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "XAI Implementation Guide v2.0; Sample Explanation Reports",
  },
  {
    category: "Unauthorized AI Access",
    description: "Unauthorized users gain access to AI systems, models, APIs, or training data through compromised credentials or misconfigured access controls.",
    businessImpact: "IP theft, model inversion attacks, data breach, regulatory violation.",
    likelihood: 2, impact: 5,
    existingControls: "RBAC enforced on all AI APIs; MFA required; API key rotation policy; access logs monitored.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "CISO",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Access Control Matrix; IAM Policy AI-IAM-001",
  },
  {
    category: "Third-Party AI Risk",
    description: "Third-party AI models, APIs, or data providers introduce risks (reliability, bias, data privacy, IP) outside the organization's direct control.",
    businessImpact: "Service disruption, downstream bias propagation, IP/data liability, vendor lock-in.",
    likelihood: 3, impact: 4,
    existingControls: "Vendor AI risk assessment questionnaire completed at onboarding; contractual data processing agreements; fallback providers identified.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "Procurement / Legal",
    riskTreatment: "Transfer",
    reviewFrequency: "Annually",
    supportingEvidence: "Third-Party AI Risk Questionnaire; DPA Register 2026",
  },
  {
    category: "Regulatory Non-Compliance",
    description: "Organization fails to comply with applicable AI regulations (EU AI Act, NIST AI RMF, ISO 42001, CCPA) due to gaps in governance, documentation, or controls.",
    businessImpact: "Fines up to €35M or 7% of global turnover (EU AI Act); operational restrictions; mandatory remediation.",
    likelihood: 3, impact: 5,
    existingControls: "Regulatory watch process active; quarterly compliance reviews scheduled; AI system inventory maintained.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 4,
    riskOwner: "Chief Compliance Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "AI Regulatory Inventory; Compliance Calendar 2026",
  },
  {
    category: "AI Incident Response",
    description: "Organization lacks a tested AI-specific incident response plan, resulting in slow or ineffective response to AI failures, misuse, or harmful outputs.",
    businessImpact: "Prolonged harm, delayed breach notifications, regulatory penalty, reputational damage.",
    likelihood: 3, impact: 4,
    existingControls: "General IR plan exists; AI-specific annex drafted; tabletop exercise scheduled Q3-2026.",
    controlEffectiveness: "Low",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "CISO / AI Risk Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "IR Plan v3.1 (AI Annex draft); Tabletop Exercise Schedule",
  },

  // ── CMMC Practice Gaps ────────────────────────────────────────────────────────
  {
    category: "CMMC Practice Gap",
    description: "No formal CUI inventory or data-flow diagram exists; CMMC AC.L2-3.1.3 through AC.L2-3.1.17 (14 of 22 Access Control practices) remain blocked pending CUI scope definition.",
    businessImpact: "Prevents CMMC L2 certification; any DoD contract requiring CMMC L2 is inaccessible until resolved; potential contract opportunity loss exceeding $500K annually.",
    likelihood: 4, impact: 5,
    existingControls: "ZTA-SR identity receipts cover authentication scope; Clerk RBAC limits user data access; SCWV-CR monitors runtime config. CUI scope definition is in planning.",
    controlEffectiveness: "Low",
    residualLikelihood: 3, residualImpact: 5,
    riskOwner: "CMMC Compliance Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "CMMC Gap Assessment 2026-Q2; readiness.ts RUNGS L0-L4; CmmcReadiness page AC domain gap",
  },
  {
    category: "CMMC Practice Gap",
    description: "System baseline configuration (CM.L2-3.4.1) exists in code and IaC but has not been formally documented, approved, and linked to an authoritative configuration-change process that satisfies CMMC documentation requirements.",
    businessImpact: "C3PAO assessors may reject runtime evidence as insufficient without a formally approved baseline document; blocks CM domain from reaching Implemented.",
    likelihood: 3, impact: 3,
    existingControls: "SCWV-CR detects drift at runtime; GitHub version control provides a full change history; Replit deployment is the single-source authoritative environment.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "Systems Administrator",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "SCWV-CR drift receipts; GitHub commit log; CMMC CM domain gap analysis",
  },
  {
    category: "CMMC Practice Gap",
    description: "IR.L2-3.6.2 requires a tested incident response capability. The IR plan exists as a draft but has not been exercised in a tabletop simulation covering CMMC-scoped incidents (chain corruption, key material compromise, CUI breach).",
    businessImpact: "C3PAO assessment may rate IR.L2-3.6.2 as NOT MET; slow or incorrect response during an actual incident amplifies damage and liability.",
    likelihood: 3, impact: 4,
    existingControls: "ZeroClaw ZC-GAP-CR routes active gaps to POAM; VeriGate receipt mismatch triggers alerts; AI incident chain (GP-#408) provides evidence packaging for post-incident review.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "CISO / Compliance Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "IR Plan draft v1.1; CMMC Gap Assessment IR section; AI incident chain GP-#408",
  },

  // ── Cryptographic Exposure ────────────────────────────────────────────────────
  {
    category: "Cryptographic Exposure",
    description: "CRTA chain signing keys, VeriGate receipt keys, and audit HMAC keys are stored in software-backed secrets. No HSM-backed key storage is in use; key material is exposed to any process with environment access.",
    businessImpact: "Compromised signing keys allow forged receipts to pass verification — undermining the entire chain-of-trust proposition for customers and auditors.",
    likelihood: 2, impact: 5,
    existingControls: "Replit secrets are isolated per project; keys rotated when personnel change; AUDIT_HMAC_ALG provides algorithm agility; admin OTP gate limits destructive-operation surface.",
    controlEffectiveness: "Medium",
    residualLikelihood: 1, residualImpact: 5,
    riskOwner: "CISO",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Audit keyed integrity design; env-secrets posture review; verifier-hashes surface docs",
  },
  {
    category: "Cryptographic Exposure",
    description: "Current SOC2-CR, CRTA, and audit chain use HMAC-SHA-256. NSA CNSA 2.0 mandates SHA-384 or SHA-512 for new systems handling sensitive data after 2025. Migration of legacy receipts to SHA-384 is not yet scheduled.",
    businessImpact: "DoD and federal customers may require CNSA 2.0 algorithm compliance before contract award; legacy receipts may not satisfy future audit requirements.",
    likelihood: 2, impact: 3,
    existingControls: "AUDIT_HMAC_ALG env var enables SHA-384/512 per-record auto-detection (Hash-Agile CRTA, GP-#60); new receipts can be issued in SHA-384 today.",
    controlEffectiveness: "Medium",
    residualLikelihood: 1, residualImpact: 2,
    riskOwner: "Chief Cryptographer / Engineering Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Hash-Agile CRTA design note; CNSA 2.0 algorithm timeline; audit-integrity.ts AUDIT_HMAC_ALG",
  },

  // ── Insider Threat ────────────────────────────────────────────────────────────
  {
    category: "Insider Threat",
    description: "A small team means two or fewer individuals have simultaneous access to the audit chain write path, Clerk admin console, database admin credentials, and key material. A single compromised or disgruntled insider could corrupt chain integrity before the next epoch.",
    businessImpact: "Chain integrity compromise invalidates all receipts issued during the affected epoch; potential loss of all customer trust and regulatory standing.",
    likelihood: 2, impact: 5,
    existingControls: "Admin OTP gate (per-action email OTP on destructive ops); Clerk MFA enforced on admin roles; all admin actions HMAC-logged; ZTA-SR receipts bind actions to verified identity; MELODY MEAR-CR accountability receipts.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "CEO / CISO",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Admin-action-OTP-gate implementation; ZTA-SR chain; MELODY MEAR-CR accountability receipts",
  },
  {
    category: "Insider Threat",
    description: "Talent Scout resume vault stores candidate PII (name, contact details, skills, location) accessible to all authenticated admin accounts. No data-loss prevention or bulk-export rate limiting is in place.",
    businessImpact: "Mass exfiltration of candidate PII creates GDPR/CCPA breach notification obligations and civil liability; reputational harm to GP as a trusted talent platform.",
    likelihood: 2, impact: 4,
    existingControls: "Clerk authentication gates all access; owner-scoped queries prevent cross-tenant access; query results paginated to limit bulk extraction per request.",
    controlEffectiveness: "Medium",
    residualLikelihood: 1, residualImpact: 3,
    riskOwner: "Privacy Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Resume vault storage model; Talent Scout owner-scoped ILIKE query pattern; Clerk auth gate",
  },

  // ── Configuration Drift ───────────────────────────────────────────────────────
  {
    category: "Configuration Drift",
    description: "Clerk organization settings (MFA policy, session timeout, social OAuth provider config) can be modified via the Clerk dashboard without triggering a SCWV-CR configuration receipt. Drift between documented posture and live Clerk config is not continuously monitored.",
    businessImpact: "An undetected MFA policy weakening or session-timeout extension could go unnoticed until a SOC2 or CMMC audit reveals the gap; assessors may reject undocumented auth-config changes.",
    likelihood: 3, impact: 3,
    existingControls: "SCWV-CR monitors API/server config; Clerk dashboard changes are logged by Clerk internally; MFA state verified per-request in all admin routes via user.twoFactorEnabled.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "Engineering Lead / CISO",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "Clerk MFA admin gate implementation; Clerk audit log exports; SCWV-CR scope documentation",
  },
  {
    category: "Configuration Drift",
    description: "Row-level data isolation is enforced by application logic (owner_email WHERE clauses) rather than PostgreSQL-native RLS policies. A schema migration error or application bug could bypass owner-scoped isolation and expose cross-tenant data.",
    businessImpact: "Cross-tenant data exposure is a critical SOC2 CC6.3 and CMMC MP.L2 violation; a single bug could expose all customer audit data to unauthorized parties.",
    likelihood: 2, impact: 5,
    existingControls: "All queries use parameterized owner_email filtering; server-side Clerk JWT verification before every database query; no user-supplied input reaches table or column names.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "Engineering Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Drizzle schema owner-scoped pattern; CMMC L2 evidence hub query audit; SELECT…FOR UPDATE OTP atomicity",
  },

  // ── Physical / Cloud Infrastructure ──────────────────────────────────────────
  {
    category: "Physical / Cloud Infrastructure",
    description: "Production deployment runs in a single geographic region. A regional provider outage causes complete platform unavailability, potentially breaching SLA commitments to DoD or federal customers requiring 99.9%+ uptime.",
    businessImpact: "SLA breach penalties; contract termination for mission-critical federal deployments; inability to generate or verify receipts during an outage window.",
    likelihood: 2, impact: 4,
    existingControls: "MEBP-CR (GP-#890) seals the BCP/DR posture; cloud provider guarantees 99.9% zone-level SLA; automated health-check restart on process crash; offline verifier CLI provides continuity for receipt verification.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "Engineering Lead / CTO",
    riskTreatment: "Accept",
    reviewFrequency: "Annually",
    supportingEvidence: "MEBP-CR BCP receipt; Replit deployment SLA documentation; offline verifier smoke tests",
  },

  // ── Regulatory Non-Compliance ─────────────────────────────────────────────────
  {
    category: "Regulatory Non-Compliance",
    description: "Offline-deployed instances of the AtomBeam PCM and GP chain tooling run on operator-controlled hardware without continuous chain synchronization. Evidence gaps in offline epochs cannot be detected or remediated remotely, creating potential CMMC audit failures.",
    businessImpact: "CMMC assessor may find evidence gaps in offline deployments that are not visible to GP; contract suspension or loss of CMMC certification for the affected deployment.",
    likelihood: 3, impact: 4,
    existingControls: "OfflineComplianceChain (GP-#621–#628) provides 8 CRTA-bound receipts for offline epochs; offline verifier CLI re-derives proofs without network; audit pack archiving captures per-epoch evidence bundles.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "CMMC Compliance Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "Offline compliance chain page; legalVerifyOfflineVerifier smoke tests; FAM-OCC GP-#621–#628",
  },

  // ── Third-Party AI Risk ───────────────────────────────────────────────────────
  {
    category: "Third-Party AI Risk",
    description: "AI governance routes (Gemini, OpenAI via Replit AI proxy) route prompts through hosted inference endpoints outside GP's CMMC boundary. Any prompt containing CUI would constitute a boundary violation under CMMC SC.L2-3.13.x.",
    businessImpact: "Inadvertent CUI transmission to a non-CMMC-compliant cloud service is a reportable incident; can result in CMMC assessment failure and contract loss.",
    likelihood: 3, impact: 5,
    existingControls: "AI_PROVIDER_DEFAULT=local flag enables offline/local inference; Replit AI proxy abstracts provider; current prompts contain no CUI in scope; ~25 routes use hosted inference that must be reviewed before CUI expansion.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 4,
    riskOwner: "CMMC Compliance Lead / Engineering Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "Local-AI posture note; AI route boundary review; AI_PROVIDER_DEFAULT env var",
  },

  // ── GP Software Installation — Data Center ────────────────────────────────────
  {
    category: "GP Software Installation",
    deploymentContext: "Data Center",
    description: "GP installer scripts (Pi bundle, offline tarball) execute with sudo/root privileges during initial provisioning. If the installer package is tampered in transit or pulled from an unverified mirror, elevated privilege execution could result in full host compromise.",
    businessImpact: "Complete host compromise of a data center node; lateral movement into OT/IT network; chain integrity of all downstream receipts invalidated from that node.",
    likelihood: 2, impact: 5,
    existingControls: "Pi bundle ships with a .sha256 checksum verified before install; WUP release pipeline signs bundles before push; SD card prep script copies both tarball and checksum together.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "Site Infrastructure Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Pi bundle freshness check workflow; WUP signing pipeline; SHA-256 verification in install scripts",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Data Center",
    description: "PCM^RTOS codec processes running on a newly installed data center node consume unexpected CPU and memory at scale before per-environment tuning is complete, causing resource contention with co-resident workloads.",
    businessImpact: "Degraded performance of critical data center services during the GP onboarding window; potential SLA breach; operator distrust leading to removal of GP tooling.",
    likelihood: 3, impact: 3,
    existingControls: "PCM^RTOS is designed for bounded-time tasks with configurable epoch windows; GRPM-CR and PUEC-CR seal PUE per epoch; pre-deployment sizing guide exists.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "Data Center Operations Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "FAM-DCE GP-#1246–#1254 bounded-epoch design; PCM^RTOS WCET task sizing; PUEC-CR epoch receipts",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Data Center",
    description: "CRTA receipt chain data and relay sync traffic from data center nodes egresses to the GP relay infrastructure (GP_RELAY_ID endpoint) over the public internet. This creates a persistent outbound connection that may violate data center network egress policies or expose internal topology to relay operators.",
    businessImpact: "Policy violation leading to GP software removal; if relay traffic is intercepted, an adversary learns data center epoch timing and node identities.",
    likelihood: 3, impact: 3,
    existingControls: "Relay traffic is HMAC-signed per message (SABR-CR receipts); GP relay endpoints use JWT-authenticated sessions; offline mode operates without relay sync when GP_RELAY_ID is unset.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "CISO / Network Security",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "GP relay auto-bootstrap design; SABR-CR per-message receipt; AOSS offline task dump (no relay required)",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Data Center",
    description: "Automated L3 virtual switch configuration during GP network stack setup misconfigures VLAN tagging or routing table entries, unintentionally bridging OT and IT network segments in a data center with strict air-gap requirements.",
    businessImpact: "OT/IT network bridge is a critical NERC CIP-005 and ICS-CERT violation; could allow IT-side threats to reach OT control systems; regulatory finding and contract termination.",
    likelihood: 2, impact: 5,
    existingControls: "GP network configuration is applied via reviewed scripts; SCWV-CR detects runtime config drift; egressGuard enforces destination allowlists; VeriGate L3 testbed validates before deployment.",
    controlEffectiveness: "Medium",
    residualLikelihood: 1, residualImpact: 4,
    riskOwner: "OT/IT Security Architect",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "egressGuard allowlist test; SCWV-CR config drift receipts; NERC CIP-005 boundary documentation",
  },

  // ── GP Software Installation — Business Operations ────────────────────────────
  {
    category: "GP Software Installation",
    deploymentContext: "Business Operations",
    description: "SpiderClaw local AI agent, once installed on business workstations, processes ambient documents and queries to build a local corpus. Without a clear data handling policy, employees may be unaware that business-sensitive documents are indexed locally and potentially surfaced to other authenticated users of the same SpiderClaw instance.",
    businessImpact: "Inadvertent internal data exposure; employee privacy concerns; potential HR or legal action; enterprise procurement blocked pending policy clarification.",
    likelihood: 3, impact: 3,
    existingControls: "SpiderClaw operates on a per-authenticated-user corpus (owner-scoped ILIKE queries); no cross-user data surfacing; owner_email WHERE clauses enforced at every query.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 2,
    riskOwner: "Privacy Officer / AI Ethics Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "SpiderClaw owner-scoped query pattern; Resume vault storage model; GDPR data minimization review",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Business Operations",
    description: "WUP (White Label Update Protocol) pushes software updates to deployed Pi and workstation nodes. If a WUP release is published during active business-hours operations, the automated apply/reboot cycle disrupts ongoing workflows without a maintenance window gate.",
    businessImpact: "Unplanned downtime during business operations; worker productivity loss; reputational harm if the outage affects a client-facing service; potential SLA breach.",
    likelihood: 3, impact: 3,
    existingControls: "WUP apply step is operator-initiated (poll → download → verify → apply → ack); bulk-deploy console requires admin action; no automatic midnight push is configured.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 2,
    riskOwner: "IT Operations Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "WUP FAM-WUP GP-#1683–#1692 design; Fleet Deploy console bulk-deploy flow; WUP ack/apply sequence",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Business Operations",
    description: "Business operations staff interpreting CRTA receipt chains without formal training may make incorrect compliance claims — asserting 'chain verified' when only a receipt was generated (not independently re-derived), or citing a GP patent number as a regulatory citation.",
    businessImpact: "False compliance attestation submitted to a regulator; audit failure when assessor cannot reproduce the claimed chain verification; reputational and legal exposure for the business.",
    likelihood: 3, impact: 4,
    existingControls: "Offline verifier CLI re-derives proofs independently; VeriGate /legal-verify public page explains verification vs. receipt generation; GP maintains chain-of-trust documentation.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "Compliance Training Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "VeriGate offline verifier smoke tests; legal-verify public page; GP chain-of-trust documentation",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Business Operations",
    description: "Integration of GP software with existing business ERP, ticketing, or SCADA systems occurs without a formal data-flow diagram. Business process data (work orders, personnel records, asset states) flows into GP receipt chains without operator awareness of what is being bound.",
    businessImpact: "Unintended PII or business-confidential data bound into immutable receipt chain; GDPR right-to-erasure conflict; audit scope expands unexpectedly; potential contract or regulatory violation.",
    likelihood: 3, impact: 4,
    existingControls: "CRTA receipts bind hashes, not plaintext; DICB-CR document intelligence engine makes data-flow explicit; CUI inventory process (CMMC AC gap) is in planning.",
    controlEffectiveness: "Low",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "Data Protection Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "CRTA hash-binding design; DICB-CR data intelligence; CUI scope definition gap in CMMC register",
  },

  // ── GP Software Installation — Home / SMB Networking ─────────────────────────
  {
    category: "GP Software Installation",
    deploymentContext: "Home & SMB",
    description: "A GP Pi relay installed on a home or SMB network creates a persistent authenticated outbound connection to GP relay infrastructure. Many corporate security policies classify persistent outbound tunnels as prohibited; discovery could result in device seizure or employee disciplinary action.",
    businessImpact: "Employee disciplinary action; removal of GP node from the mesh; reputational harm if the home deployment is associated with a corporate data breach investigation.",
    likelihood: 3, impact: 3,
    existingControls: "GP relay is opt-in (GP_RELAY_ID env var must be set); offline mode available; relay uses standard HTTPS port (443); JWTauthenticated — no open ports inbound.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "Field Deployment Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Annually",
    supportingEvidence: "GP relay auto-bootstrap design; offline AOSS sync (no relay); relay JWT session docs",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Home & SMB",
    description: "Consumer and SMB routers (NAT/PAT, CGNAT, UPnP-disabled firmware) break the L3 routing assumptions required for GP Pi mesh peer-to-peer connectivity. A Pi hub that cannot be reached by mesh peers silently stalls receipt propagation without an operator-visible error.",
    businessImpact: "Silent compliance gaps — receipts that appear locally generated are never propagated to the hub; audit evidence is incomplete; customer believes coverage exists when it does not.",
    likelihood: 4, impact: 3,
    existingControls: "Pi fallback logic: arcs-certifier Pi falls back cleanly when hub is unreachable; Fleet Deploy console surfaces 'offline' node state; AOSS offline task dump preserves receipts locally.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 2,
    riskOwner: "Field Deployment Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Pi mesh fallback design; AOSS-CR offline receipt queue; Fleet Deploy node status monitoring",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Home & SMB",
    description: "GP Pi node installer on a home or SMB network runs as root/sudo and does not de-escalate privileges after installation. The elevated runtime attack surface is larger than necessary; a compromised GP process on a home network node could pivot to other household or office devices.",
    businessImpact: "Compromise of home/office devices via GP process privilege escalation; potential lateral movement to corporate VPN-connected workstations; reputational harm to GP as a 'safe to install' platform.",
    likelihood: 2, impact: 4,
    existingControls: "Pi installer is scoped to a dedicated service account in the documented install procedure; GP-RTOS harness runs bounded tasks; peer-auth warning surfaced when database creation also fails.",
    controlEffectiveness: "Medium",
    residualLikelihood: 1, residualImpact: 3,
    riskOwner: "Product Security Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Quarterly",
    supportingEvidence: "Pi install script review; peer-auth warning test; offline installer test suite",
  },
  {
    category: "GP Software Installation",
    deploymentContext: "Home & SMB",
    description: "A home GP Pi node with SpiderClaw or CBSSD-CR active indexes local network file shares or NAS devices if they are auto-mounted. Without explicit corpus scoping, household or SMB documents (financial records, personal photos, contracts) could be inadvertently indexed.",
    businessImpact: "Inadvertent personal data indexing violates GDPR/CCPA; discovery by a household member or employee triggers breach; if receipts are ever shared, bound hashes reveal document existence.",
    likelihood: 2, impact: 4,
    existingControls: "SpiderClaw corpus is user-scoped and opt-in; CBSSD-CR only processes explicitly presented codebook inputs; no auto-mount scanning is implemented.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 3,
    riskOwner: "Privacy Officer",
    riskTreatment: "Mitigate",
    reviewFrequency: "Annually",
    supportingEvidence: "SpiderClaw owner-scoped design; CBSSD-CR explicit codebook input model; GP privacy documentation",
  },

  // ── Supply Chain Compromise ───────────────────────────────────────────────────
  {
    category: "Supply Chain Compromise",
    description: "The pnpm monorepo depends on hundreds of transitive npm packages. Zero-day or newly-disclosed CVEs in transitive dependencies may not be caught by the dep-audit gate before production deployment.",
    businessImpact: "Exploited supply-chain CVE could compromise the platform integrity, chain receipts, or customer data; CMMC SR.L2-3.17.x may be cited in a finding.",
    likelihood: 3, impact: 4,
    existingControls: "pnpm audit gate runs on every build; SpiderClaw AT-L2 dep-audit surface monitors disclosed CVEs continuously; package-lock integrity verified at install time.",
    controlEffectiveness: "Medium",
    residualLikelihood: 2, residualImpact: 3,
    riskOwner: "Engineering Lead",
    riskTreatment: "Mitigate",
    reviewFrequency: "Monthly",
    supportingEvidence: "Security audit CI workflow; SpiderClaw dep-audit surface; CMMC SR.L2 gap analysis",
  },
  {
    category: "Supply Chain Compromise",
    description: "Clerk (identity), Whop (payments), Twilio (communications), and ElevenLabs (voice) process user identities, payment data, and communications on behalf of GP. A breach at any provider could expose GP user data without GP's direct control.",
    businessImpact: "Provider breach triggers GP breach notification obligations; reputational harm; SOC2 CC9.2 third-party risk finding if vendor management is undocumented.",
    likelihood: 2, impact: 4,
    existingControls: "Each provider maintains SOC2 Type II certification; DPA agreements in place; data minimization enforced — no CUI flows to SaaS providers; MEHR-CR tracks vendor competence.",
    controlEffectiveness: "High",
    residualLikelihood: 1, residualImpact: 3,
    riskOwner: "Privacy Officer / Legal",
    riskTreatment: "Transfer",
    reviewFrequency: "Annually",
    supportingEvidence: "Vendor SOC2 certs on file; DPA register; MELODY MECS-CR cloud-provider certification inheritance seal",
  },
];

// ── GP-specific installation risks (data center, biz ops, home/SMB networking) ─
const GP_INSTALL_RISKS = STARTER_RISKS.filter(r => r.category === "GP Software Installation");

// ── GET /api/ai-risk-register ─────────────────────────────────────────────────
router.get("/api/ai-risk-register", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  try {
    const { rows } = await pool.query<any>(
      `SELECT * FROM ai_risk_register WHERE owner_email = $1 ORDER BY created_at ASC`,
      [email],
    );
    const enriched = rows.map((r: any) => ({
      ...r,
      inherentRisk: inherentRisk(r.likelihood, r.impact),
      residualRisk: residualRisk(r.residual_likelihood, r.residual_impact),
    }));
    res.json(enriched);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/ai-risk-register/seed ──────────────────────────────────────────
router.post("/api/ai-risk-register/seed", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  try {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM ai_risk_register WHERE owner_email = $1 LIMIT 1`,
      [email],
    );
    if ((rowCount ?? 0) > 0) {
      return res.status(409).json({ error: "Register already has entries. Clear it first or add risks individually." });
    }
    let seq = 1;
    for (const r of STARTER_RISKS) {
      const riskId = `AIR-${String(seq).padStart(3, "0")}`;
      await pool.query(
        `INSERT INTO ai_risk_register
          (risk_id, category, description, business_impact, likelihood, impact,
           existing_controls, control_effectiveness, residual_likelihood, residual_impact,
           risk_owner, risk_treatment, review_frequency, supporting_evidence,
           deployment_context, status, owner_email)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'Open',$16)`,
        [riskId, r.category, r.description, r.businessImpact, r.likelihood, r.impact,
          r.existingControls, r.controlEffectiveness, r.residualLikelihood, r.residualImpact,
          r.riskOwner, r.riskTreatment, r.reviewFrequency, r.supportingEvidence,
          (r as any).deploymentContext ?? null, email],
      );
      seq++;
    }
    res.json({ seeded: STARTER_RISKS.length });
  } catch (err: any) {
    // Postgres error 42703 = undefined_column. deployment_context was added in a
    // later migration; older deployments without the ALTER TABLE will hit this.
    if (err.code === "42703" && err.message?.includes("deployment_context")) {
      return res.status(500).json({
        error:
          "The ai_risk_register table is missing the deployment_context column. " +
          "Run the startup migration (restart the API server) to add it automatically, " +
          "or execute: ALTER TABLE ai_risk_register ADD COLUMN IF NOT EXISTS deployment_context TEXT",
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/ai-risk-register/seed-gp ───────────────────────────────────────
// Appends GP-specific installation risks (data center, biz ops, home/SMB).
// Safe to call even when the register already has entries — skips if any
// "GP Software Installation" category row already exists for this owner.
router.post("/api/ai-risk-register/seed-gp", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  try {
    const { rowCount } = await pool.query(
      `SELECT 1 FROM ai_risk_register WHERE owner_email = $1 AND category = 'GP Software Installation' LIMIT 1`,
      [email],
    );
    if ((rowCount ?? 0) > 0) {
      return res.status(409).json({ error: "GP installation risks already loaded. Edit or remove them individually." });
    }
    // Determine next sequence number
    const { rows: lastRow } = await pool.query<{ risk_id: string }>(
      `SELECT risk_id FROM ai_risk_register WHERE owner_email = $1 ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    let seq = 1;
    if (lastRow.length > 0) {
      const n = parseInt(lastRow[0].risk_id.replace(/[^0-9]/g, ""), 10);
      if (!isNaN(n)) seq = n + 1;
    }
    for (const r of GP_INSTALL_RISKS) {
      const riskId = `AIR-${String(seq).padStart(3, "0")}`;
      await pool.query(
        `INSERT INTO ai_risk_register
          (risk_id, category, description, business_impact, likelihood, impact,
           existing_controls, control_effectiveness, residual_likelihood, residual_impact,
           risk_owner, risk_treatment, review_frequency, supporting_evidence,
           deployment_context, status, owner_email)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,'Open',$16)`,
        [riskId, r.category, r.description, r.businessImpact, r.likelihood, r.impact,
          r.existingControls, r.controlEffectiveness, r.residualLikelihood, r.residualImpact,
          r.riskOwner, r.riskTreatment, r.reviewFrequency, r.supportingEvidence,
          (r as any).deploymentContext ?? null, email],
      );
      seq++;
    }
    res.json({ seeded: GP_INSTALL_RISKS.length });
  } catch (err: any) {
    // Postgres error 42703 = undefined_column. deployment_context was added in a
    // later migration; older deployments without the ALTER TABLE will hit this.
    if (err.code === "42703" && err.message?.includes("deployment_context")) {
      return res.status(500).json({
        error:
          "The ai_risk_register table is missing the deployment_context column. " +
          "Run the startup migration (restart the API server) to add it automatically, " +
          "or execute: ALTER TABLE ai_risk_register ADD COLUMN IF NOT EXISTS deployment_context TEXT",
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/ai-risk-register ────────────────────────────────────────────────
router.post("/api/ai-risk-register", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  const b = req.body as any;
  try {
    const { rows: existing } = await pool.query<{ risk_id: string }>(
      `SELECT risk_id FROM ai_risk_register WHERE owner_email = $1 ORDER BY created_at DESC LIMIT 1`,
      [email],
    );
    let nextSeq = 1;
    if (existing.length > 0) {
      const last = existing[0].risk_id;
      const n = parseInt(last.replace(/[^0-9]/g, ""), 10);
      if (!isNaN(n)) nextSeq = n + 1;
    }
    const riskId = b.riskId || `AIR-${String(nextSeq).padStart(3, "0")}`;
    const { rows } = await pool.query<any>(
      `INSERT INTO ai_risk_register
        (risk_id, category, description, business_impact, likelihood, impact,
         existing_controls, control_effectiveness, residual_likelihood, residual_impact,
         risk_owner, risk_treatment, review_frequency, supporting_evidence,
         deployment_context, status, last_reviewed_at, owner_email)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       RETURNING *`,
      [riskId, b.category, b.description, b.businessImpact ?? null,
        b.likelihood ?? 3, b.impact ?? 3,
        b.existingControls ?? null, b.controlEffectiveness ?? "Medium",
        b.residualLikelihood ?? 2, b.residualImpact ?? 2,
        b.riskOwner ?? null, b.riskTreatment ?? "Mitigate",
        b.reviewFrequency ?? "Quarterly", b.supportingEvidence ?? null,
        b.deploymentContext ?? null,
        b.status ?? "Open", b.lastReviewedAt ?? null, email],
    );
    const r = rows[0];
    res.status(201).json({ ...r, inherentRisk: inherentRisk(r.likelihood, r.impact), residualRisk: residualRisk(r.residual_likelihood, r.residual_impact) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── PUT /api/ai-risk-register/:id ────────────────────────────────────────────
router.put("/api/ai-risk-register/:id", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id, 10);
  const b = req.body as any;
  try {
    const { rows } = await pool.query<any>(
      `UPDATE ai_risk_register SET
        category = $1, description = $2, business_impact = $3,
        likelihood = $4, impact = $5, existing_controls = $6,
        control_effectiveness = $7, residual_likelihood = $8, residual_impact = $9,
        risk_owner = $10, risk_treatment = $11, review_frequency = $12,
        supporting_evidence = $13, deployment_context = $14,
        status = $15, last_reviewed_at = $16,
        updated_at = NOW()
       WHERE id = $17 AND owner_email = $18
       RETURNING *`,
      [b.category, b.description, b.businessImpact ?? null,
        b.likelihood, b.impact, b.existingControls ?? null,
        b.controlEffectiveness, b.residualLikelihood, b.residualImpact,
        b.riskOwner ?? null, b.riskTreatment, b.reviewFrequency,
        b.supportingEvidence ?? null, b.deploymentContext ?? null,
        b.status, b.lastReviewedAt ?? null,
        id, email],
    );
    if (!rows[0]) return res.status(404).json({ error: "Not found" });
    const r = rows[0];
    res.json({ ...r, inherentRisk: inherentRisk(r.likelihood, r.impact), residualRisk: residualRisk(r.residual_likelihood, r.residual_impact) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/ai-risk-register/:id ─────────────────────────────────────────
router.delete("/api/ai-risk-register/:id", async (req, res) => {
  const email = verifiedEmail(req);
  if (!email) return res.status(401).json({ error: "Unauthorized" });
  const id = parseInt(req.params.id, 10);
  try {
    await pool.query(`DELETE FROM ai_risk_register WHERE id = $1 AND owner_email = $2`, [id, email]);
    res.json({ ok: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
