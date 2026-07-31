/**
 * Evidence Automation Paths
 *
 * Every automated evidence-collection pipeline in the Guardian Posse platform.
 * Each path defines:
 *   - Which controls it satisfies (by control ID across frameworks)
 *   - What it outputs (the artifact)
 *   - How frequently it runs
 *   - Which GP patent chain invented it
 *
 * These are the pipelines that give the platform its "second to none" posture:
 * most compliance tools require a human to collect evidence manually.
 * Every path here runs without human intervention.
 */

export type CollectionFrequency = "Continuous" | "Daily" | "Weekly" | "Monthly" | "On-Demand" | "Per-Event";
export type AutomationStatus    = "Active" | "Configured" | "Pending" | "Partial";

export interface AutomationPath {
  id:          string;
  name:        string;
  description: string;
  gpChain:     string;          // GP patent family reference
  frequency:   CollectionFrequency;
  status:      AutomationStatus;
  /** Control IDs this path satisfies (abbreviated for display) */
  controls: {
    framework: string;
    ids: string[];
  }[];
  /** What the path outputs as evidence */
  outputArtifacts: string[];
  /** API endpoint or system entry point */
  endpoint: string;
  /** CRTA receipt tag pattern */
  receiptTagPattern: string;
}

export const AUTOMATION_PATHS: AutomationPath[] = [
  {
    id: "sc-cmmc-monitor",
    name: "SpiderClaw Continuous CMMC Monitor",
    description: "Continuous drift-detection across all 110 CMMC L2 practices. Runs posture checks against the live platform, compares to the last known-good baseline, and fires a CRTA receipt on any change. Gap analysis feeds the POA&M automatically.",
    gpChain: "FAM-SC2 / FAM-GOA · GP-#1085–#1124",
    frequency: "Continuous",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["AC.*", "AU.*", "CM.*", "IA.*", "IR.*", "SC.*", "SI.*"] },
      { framework: "FedRAMP", ids: ["CA-7", "SI-4", "AU-6"] },
    ],
    outputArtifacts: [
      "CMMC gap report JSON (per-domain, per-practice)",
      "SPRS score delta event",
      "POA&M milestone updates",
      "CRTA drift receipt",
    ],
    endpoint: "GET /api/spiderclaw/cmmc-l2/posture",
    receiptTagPattern: "SCMC-DRIFT-{ts}",
  },
  {
    id: "verigate-ai-gate",
    name: "VeriGate AI Content Verification Gate",
    description: "7-layer structural + 6-layer semantic verification on every AI-generated document, report, or regulatory filing. Every verdict produces a signed receipt. Satisfies controls requiring AI governance and document integrity.",
    gpChain: "FAM-VG2 · GP-#1272–#1279",
    frequency: "Per-Event",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CA.L2-3.12.1", "SI.L2-3.14.1", "AU.L2-3.3.1"] },
      { framework: "FedRAMP", ids: ["SI-7", "CA-2", "AU-10"] },
      { framework: "NIST AI RMF", ids: ["GOVERN-1", "MANAGE-2", "MEASURE-1"] },
      { framework: "SOC 2", ids: ["CC7.1", "CC7.2", "CC9.1"] },
    ],
    outputArtifacts: [
      "VeriGate Gate-A structural verdict (7/7 checks)",
      "VeriGate Gate-B semantic verdict (6/6 checks)",
      "Signed chain receipt with SHA-256 content hash",
      "VTS-CR (VeriGate Trust Score receipt)",
    ],
    endpoint: "POST /api/verigate/verify",
    receiptTagPattern: "VTS-CR-{documentHash}",
  },
  {
    id: "otcomply-posture",
    name: "OTComply ICS/SCADA Posture Scan",
    description: "Automated CMMC L2 95.5% posture scan covering ICS/SCADA environments. Ingests OTComply records, parses them against the 110-control registry, generates regulatory citation graphs, and outputs a cross-document drift-detection receipt.",
    gpChain: "FAM-OIC · GP-#1438–#1447",
    frequency: "Daily",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CM.L2-3.4.1", "CM.L2-3.4.2", "SI.L2-3.14.6", "SI.L2-3.14.7"] },
      { framework: "NERC CIP", ids: ["CIP-007-6 R1", "CIP-007-6 R2", "CIP-010-4 R1", "CIP-010-4 R2"] },
      { framework: "NRC", ids: ["10 CFR 73.54(b)(3)", "10 CFR 73.54(b)(4)"] },
    ],
    outputArtifacts: [
      "OTComply posture score (0–100)",
      "Regulatory citation graph (OTCG-CR)",
      "Cross-document drift receipt (OTDD-CR)",
      "AI governance compliance map (OTAG-CR)",
    ],
    endpoint: "GET /api/otcomply/posture",
    receiptTagPattern: "OTAG-CR-{scanId}",
  },
  {
    id: "arcs-pi-cert",
    name: "ARCS Pi Mesh Node Certification",
    description: "DARPA ARCOS-inspired automated certification of every Raspberry Pi node in the mesh. Each node self-certifies, the hub aggregates posture receipts, and the ARCS suite produces a mesh-wide certification artifact. Evidence for infrastructure integrity controls.",
    gpChain: "FAM-ARC · GP-#1493–#1502",
    frequency: "Per-Event",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CM.L2-3.4.1", "CM.L2-3.4.2", "IA.L2-3.5.1", "SC.L2-3.13.1"] },
      { framework: "NERC CIP", ids: ["CIP-010-4 R1.1", "CIP-007-6 R2.1"] },
      { framework: "NRC", ids: ["10 CFR 73.54(b)(2)", "10 CFR 73.54(b)(3)"] },
      { framework: "FedRAMP", ids: ["CM-8", "CM-2", "SA-10"] },
    ],
    outputArtifacts: [
      "Per-node ARCS certification receipt",
      "Hub-level mesh posture aggregate",
      "Node inventory with content hash per firmware version",
      "ARCS-CR signed by hub key",
    ],
    endpoint: "POST /api/arcs/certify",
    receiptTagPattern: "ARCS-CR-{nodeId}",
  },
  {
    id: "crta-audit-chain",
    name: "CRTA HMAC Audit Chain",
    description: "Every platform action produces a CRTA (Cryptographic Receipt and Tamper-evident Audit) record, HMAC-signed with a rotating key ring. The chain is single-writer, append-only, and independently verifiable. Satisfies all AU (Audit & Accountability) controls and AU-10 non-repudiation.",
    gpChain: "VeriGate CRTA · Hash-Agile HACR · PCM-XL",
    frequency: "Continuous",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["AU.L2-3.3.1", "AU.L2-3.3.2", "AU.L2-3.3.3", "AU.L2-3.3.4", "AU.L2-3.3.5", "AU.L2-3.3.6", "AU.L2-3.3.7", "AU.L2-3.3.8", "AU.L2-3.3.9"] },
      { framework: "FedRAMP", ids: ["AU-2", "AU-3", "AU-6", "AU-9", "AU-10", "AU-12"] },
      { framework: "SOC 2", ids: ["CC7.1", "CC7.2"] },
    ],
    outputArtifacts: [
      "Per-event CRTA receipt (SHA-256 + HMAC-SHA256)",
      "Chain head exported to external anchor",
      "Audit log export (admin only)",
      "Tamper-verification endpoint (GET /api/admin/audit/:id/verify)",
    ],
    endpoint: "GET /api/enclave/posture → audit-chain section",
    receiptTagPattern: "CRTA-{eventType}-{ts}",
  },
  {
    id: "evidence-relay-push",
    name: "Evidence Relay Push (FAM-ERB)",
    description: "Bundles evidence collections into sealed packs and relays them to the GP relay for cross-platform audit. Each push is HMAC-attested, TTL-governed, and revocable. Supports multi-recipient delivery logging. Evidence for cross-platform CA and ATO controls.",
    gpChain: "FAM-ERB · GP-#1463–#1472",
    frequency: "On-Demand",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CA.L2-3.12.1", "CA.L2-3.12.2", "CA.L2-3.12.3", "CA.L2-3.12.4"] },
      { framework: "FedRAMP", ids: ["CA-2", "CA-7", "AU-10"] },
      { framework: "SOC 2", ids: ["CC4.1", "CC9.1"] },
    ],
    outputArtifacts: [
      "Sealed evidence pack with SHA-256 bundle hash",
      "ERBP-CR relay attestation receipt",
      "Delivery log with per-recipient timestamps",
      "Revocation receipt (if applicable)",
    ],
    endpoint: "POST /api/otcomply/push-bundle",
    receiptTagPattern: "ERBP-CR-{pushId}",
  },
  {
    id: "cato-package",
    name: "Continuous ATO Evidence Package (FAM-ATO)",
    description: "9-receipt continuous ATO chain: Assessment (ATOA), Monitoring (ATOM), Reporting (ATOR), Findings (ATOF), Planning (ATOP), Scope (ATOS), Validation (ATOV), Continuous-monitoring (ATOC), Independence (ATOI). Aligned to DoD cATO Memo 2022 and NIST SP 800-137. The authorization package never expires — it refreshes on each assessment cycle.",
    gpChain: "FAM-ATO · GP-#995–#1004  +  FAM-C2X · GP-#1045–#1054",
    frequency: "Monthly",
    status: "Active",
    controls: [
      { framework: "FedRAMP", ids: ["CA-2", "CA-6", "CA-7", "CA-8"] },
      { framework: "CMMC L2", ids: ["CA.L2-3.12.1", "CA.L2-3.12.2", "CA.L2-3.12.3", "CA.L2-3.12.4"] },
      { framework: "NIST RMF", ids: ["Assess", "Authorize", "Monitor"] },
    ],
    outputArtifacts: [
      "ATOA-CR: Assessment package receipt",
      "ATOM-CR: Continuous monitoring receipt",
      "ATOR-CR: Reporting receipt (POA&M auto-feed)",
      "ATOF-CR: Findings receipt",
      "ATOP-CR: Planning receipt",
      "ATOS-CR: Authorization scope receipt",
      "ATOV-CR: Validation receipt",
      "ATOC-CR: Continuous monitoring receipt",
      "ATOI-CR: Independence receipt",
    ],
    endpoint: "GET /api/evidence-packages/ato-continuous",
    receiptTagPattern: "ATO{X}-CR-{cycle}",
  },
  {
    id: "pentest-bridge",
    name: "GPCybersecurity Pen Test Bridge (FAM-PT)",
    description: "Automated penetration testing pipeline bridging gpcybersecurity.com threat intel into the evidence chain. 8-gate AI escape simulation covers: prompt injection, SSRF, LLM exfiltration, tool misuse, context poisoning, supply chain, governance bypass, and model confabulation. HMAC-verified webhook on inbound results.",
    gpChain: "FAM-PT · GP-#1025–#1034  +  FAM-AIPT · GP-#1035–#1044",
    frequency: "Monthly",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CA.L2-3.12.1", "RA.L2-3.11.2", "SI.L2-3.14.6"] },
      { framework: "FedRAMP", ids: ["CA-8", "RA-5", "SI-3"] },
      { framework: "NIST AI RMF", ids: ["MEASURE-2.5", "MANAGE-3", "GOVERN-6"] },
    ],
    outputArtifacts: [
      "10-gate AI pen test scorecard",
      "NIST AI RMF score delta (96→98%)",
      "FedRAMP / CISA CPG / CIS Controls score deltas",
      "PTSC-CR / PTFN-CR / PTRM-CR chain receipts",
    ],
    endpoint: "POST /api/ai-escape-pentest/run (admin)",
    receiptTagPattern: "PTSC-CR-{runId}",
  },
  {
    id: "kev-ingest",
    name: "CISA KEV Catalog Daily Ingest",
    description: "Daily ingest of the CISA Known Exploited Vulnerabilities catalog. Each KEV is mapped to CMMC controls, generates a control scorecard permalink, and triggers a POA&M draft for unpatched vulnerabilities. Feeds SI-2 (Flaw Remediation) evidence automatically.",
    gpChain: "FAM-KEV · GP-#1125–#1134",
    frequency: "Daily",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["SI.L2-3.14.1", "SI.L2-3.14.4", "RA.L2-3.11.3"] },
      { framework: "FedRAMP", ids: ["SI-2", "RA-5", "CM-8"] },
      { framework: "NERC CIP", ids: ["CIP-007-6 R2", "CIP-007-6 R3"] },
    ],
    outputArtifacts: [
      "KEV control map (CVE → CMMC/FedRAMP control)",
      "Scorecard permalink per CVE",
      "POA&M draft for in-scope unpatched CVEs",
      "Nuclear-specific KEV feed (OT/ICS filter)",
    ],
    endpoint: "GET /api/kev/catalog",
    receiptTagPattern: "KEV-CTRL-{cveId}",
  },
  {
    id: "evc-bridge",
    name: "Evidence Collection Bridge (FAM-EVC)",
    description: "Offline-capable evidence collection queue. Captures evidence events when the platform is air-gapped, stores them in an encrypted local queue, and flushes to the relay when connectivity is restored. Satisfies continuous-monitoring controls even in disconnected environments.",
    gpChain: "FAM-EVC · GP-#1448–#1462",
    frequency: "Continuous",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CA.L2-3.12.3", "AU.L2-3.3.1", "AU.L2-3.3.2"] },
      { framework: "FedRAMP", ids: ["CA-7", "AU-2", "AU-12"] },
    ],
    outputArtifacts: [
      "Offline evidence queue (encrypted local store)",
      "Flush receipt on reconnection",
      "EVC-CR collection receipt per event",
      "Queue depth telemetry",
    ],
    endpoint: "lib/evcBridge.ts — flushBridgeQueue()",
    receiptTagPattern: "EVC-CR-{eventId}",
  },
  {
    id: "dcsa-desktop-agent",
    name: "DCSA Desktop Cybersecurity Sovereign Agent",
    description: "Cross-platform (Linux systemd / macOS launchd / Windows Task Scheduler) background agent that monitors endpoint security posture, collects configuration evidence, and ships signed receipts to the evidence relay. Covers device-level CM and SI controls without requiring cloud connectivity.",
    gpChain: "FAM-DCSA · GP-#1428–#1437",
    frequency: "Continuous",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["CM.L2-3.4.1", "CM.L2-3.4.2", "SI.L2-3.14.2", "SI.L2-3.14.4", "SI.L2-3.14.6"] },
      { framework: "FedRAMP", ids: ["CM-2", "CM-7", "SI-3", "SI-4"] },
    ],
    outputArtifacts: [
      "Endpoint configuration snapshot (SHA-256 hash)",
      "DCSAI-CR / DCSAOF-CR receipts",
      "Installed-software inventory delta",
      "Malware scan completion record",
    ],
    endpoint: "scripts: install-linux-dcsa.sh / install-mac-dcsa.sh / install-windows-dcsa.ps1",
    receiptTagPattern: "DCSAI-CR-{deviceId}",
  },
  {
    id: "enclave-posture",
    name: "Enclave Posture Monitor",
    description: "Continuous runtime enclave checks: egress-guard posture (default-deny outbound), HMAC crypto posture (key-ring rotation), SBOM freshness (≤30d), audit-chain head anchoring. All checks run on startup and on every CI/CD deployment. Output is a machine-readable JSON posture report.",
    gpChain: "VeriGate Enclave · CRTA / HACR",
    frequency: "Continuous",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["SC.L2-3.13.6", "SC.L2-3.13.7", "AU.L2-3.3.1", "CM.L2-3.4.1"] },
      { framework: "FedRAMP", ids: ["SC-7", "AU-9", "CM-8", "SA-22"] },
      { framework: "SOC 2", ids: ["CC6.6", "CC7.1", "CC8.1"] },
    ],
    outputArtifacts: [
      "Enclave posture JSON (egress / crypto / sbom / audit-chain / anchor)",
      "SBOM (Software Bill of Materials)",
      "Key-ring rotation log",
      "Anchor export to external store",
    ],
    endpoint: "GET /api/enclave/posture",
    receiptTagPattern: "ENCLAVE-POSTURE-{ts}",
  },
  {
    id: "legal-ai-regulatory",
    name: "Legal AI Regulatory Evidence Bundle",
    description: "Every Verified Legal AI session produces a per-run regulatory evidence bundle: ABA formal opinion citations, NIST AI RMF sub-category mapping, EU AI Act article map, and a SHA-256 Merkle root anchoring the input/output pair. Satisfies AI governance and legal accountability controls.",
    gpChain: "Verified Legal AI · LCRA-CR chain",
    frequency: "Per-Event",
    status: "Active",
    controls: [
      { framework: "NIST AI RMF", ids: ["GOVERN-1", "GOVERN-6", "MEASURE-1", "MEASURE-2.5"] },
      { framework: "FedRAMP", ids: ["AU-10", "SA-11"] },
      { framework: "SOC 2", ids: ["CC9.1", "CC7.1"] },
    ],
    outputArtifacts: [
      "ABA opinion citation set",
      "NIST AI RMF subcategory map",
      "EU AI Act article map",
      "Merkle root (inputHash + responseHash)",
      "LCRA-CR chain receipt",
    ],
    endpoint: "POST /api/legal-verify/run",
    receiptTagPattern: "LCRA-CR-{runId}",
  },
  {
    id: "nucleus-codec-attest",
    name: "Nucleus Codec PCM^RTOS Integrity Attestation",
    description: "The Nucleus codec (encoder port 7340 / decoder port 7341) produces PCM^RTOS integrity receipts for every compressed data stream. The codebook is SHA-256 hashed on startup. SMT/Z3 machine-checks the arithmetic core. Satisfies integrity controls for OT/ICS data-at-rest and data-in-transit.",
    gpChain: "FAM-NCCS · GP-#1135–#1140  +  PCM^RTOS formal proof",
    frequency: "Per-Event",
    status: "Active",
    controls: [
      { framework: "CMMC L2", ids: ["SC.L2-3.13.8", "SI.L2-3.14.1", "SC.L2-3.13.10"] },
      { framework: "NERC CIP", ids: ["CIP-011-3 R1", "CIP-011-3 R2"] },
      { framework: "NRC", ids: ["10 CFR 73.54(b)(2)"] },
    ],
    outputArtifacts: [
      "Codebook SHA-256 fingerprint",
      "PCM^RTOS compression receipt per stream",
      "Codec start/stop audit log",
      "SMT machine-check attestation (Z3 proof on arithmetic core)",
    ],
    endpoint: "GET /api/nucleus/status",
    receiptTagPattern: "PCM-RTOS-{streamId}",
  },
];
