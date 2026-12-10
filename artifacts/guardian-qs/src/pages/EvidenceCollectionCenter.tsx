import { EvidenceIntakeActions } from "@workspace/jacob-shell";
/**
 * Evidence Collection Center — /evidence-collection-center
 *
 * The single authoritative hub for all Guardian Posse evidence collection:
 *
 *   Tab 1 · Control Registry       — every control → exact evidence artifact
 *   Tab 2 · Automation Paths       — all 14 automated collection pipelines
 *   Tab 3 · Process Map            — "say/do" registry (policy ↔ code)
 *   Tab 4 · Configuration Mgmt     — CM baseline + guardian-qs ↔ gpcybersecurity.com link
 *   Tab 5 · cATO & Certifications  — continuous ATO + all certification paths
 *
 * Principle: every claim is falsifiable. Every control maps to one exact artifact.
 * Every process has both a written procedure and an automated artifact proving
 * we do what we wrote.
 */

import { useState, useMemo } from "react";
import { useLocation, Link } from "wouter";
import { NetworkNucleusEvidencePanel } from "@/components/NetworkNucleusEvidencePanel";
import SiteMeta from "@/components/SiteMeta";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Badge } from "@/components/ui/badge";
import {
  Shield, Activity, FileText, Settings, CheckCircle2, AlertCircle,
  XCircle, MinusCircle, Search, ChevronDown, ChevronUp, ExternalLink,
  Download, Zap, Clock, RefreshCw, Network, Server, Lock, Scale,
  ArrowRight, BookOpen, Cpu, Eye, Globe, Database,
  FileCheck2, ClipboardList, Link2, CheckCheck, CircleDot,
} from "lucide-react";
import {
  CMMC_L2_PRACTICES,
  DOMAIN_ORDER,
  DOMAIN_NAMES,
  type CmmcPractice,
  type PracticeStatus,
} from "@/lib/cmmcL2Practices";
import {
  AUTOMATION_PATHS,
  type AutomationPath,
  type AutomationStatus,
} from "@/lib/evidenceAutomationPaths";
import {
  PROCESS_REGISTRY,
  type ProcessRecord,
  type ProcessStatus,
} from "@/lib/evidenceProcessRegistry";

// ── Cross-framework control registry (non-CMMC) ───────────────────────────────
type CrossFramework = "FedRAMP" | "NERC CIP" | "NRC" | "SOC 2" | "NIST AI RMF";
type EvidenceStatus = "Automated" | "Semi-Auto" | "Manual" | "Gap";

interface CrossControl {
  id: string;
  framework: CrossFramework;
  family: string;
  name: string;
  requirement: string;
  evidenceArtifact: string;
  automationPath: string | null;
  collectionFrequency: string;
  status: EvidenceStatus;
  receiptTag: string | null;
}

const CROSS_CONTROLS: CrossControl[] = [
  // ── FedRAMP ──────────────────────────────────────────────────────────────
  { id:"AC-2",  framework:"FedRAMP", family:"AC", name:"Account Management",         requirement:"Manage information system accounts including establishing, activating, modifying, reviewing, disabling, and removing accounts.", evidenceArtifact:"Clerk user list + audit log actor fields; requireAuth middleware source", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-AUTH-{ts}" },
  { id:"AC-17", framework:"FedRAMP", family:"AC", name:"Remote Access",              requirement:"Establish and document usage restrictions and implementation/configuration requirements for each type of remote access.", evidenceArtifact:"TLS certificate chain; requireAuth on all remote endpoints; relay mTLS config", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"AU-2",  framework:"FedRAMP", family:"AU", name:"Event Logging",              requirement:"Identify the types of events that the system is capable of logging in support of the audit function.", evidenceArtifact:"CRTA audit chain — every protected route writes a log entry with event type, actor, timestamp", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-{eventType}-{ts}" },
  { id:"AU-6",  framework:"FedRAMP", family:"AU", name:"Audit Record Review",        requirement:"Review and analyze system audit records for indications of inappropriate or unusual activity.", evidenceArtifact:"GET /api/admin/audit — paginated log review; OTComply drift receipt (OTDD-CR) for anomaly detection", automationPath:"otcomply-posture", collectionFrequency:"Weekly", status:"Semi-Auto", receiptTag:"OTDD-CR-{scanId}" },
  { id:"AU-9",  framework:"FedRAMP", family:"AU", name:"Protection of Audit Info",   requirement:"Protect audit information and audit tools from unauthorized access, modification, and deletion.", evidenceArtifact:"HMAC-SHA256 per entry (audit-integrity.ts); key ring held server-side; verify endpoint re-derives tag", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-HMAC-{ts}" },
  { id:"AU-10", framework:"FedRAMP", family:"AU", name:"Non-Repudiation",            requirement:"Protect against an individual falsely denying having performed a particular action.", evidenceArtifact:"CRTA receipt with SHA-256 content hash and actor email; re-derivable by any party with the public chain head", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-NONREPUD-{ts}" },
  { id:"CA-2",  framework:"FedRAMP", family:"CA", name:"Control Assessments",        requirement:"Assess the controls in the information system and its environment of operation.", evidenceArtifact:"SpiderClaw posture report; VeriGate gate-A/B verdicts; pen test scorecard (PTSC-CR)", automationPath:"sc-cmmc-monitor", collectionFrequency:"Monthly", status:"Automated", receiptTag:"SCMC-DRIFT-{ts}" },
  { id:"CA-7",  framework:"FedRAMP", family:"CA", name:"Continuous Monitoring",      requirement:"Develop a continuous monitoring strategy and implement a continuous monitoring program.", evidenceArtifact:"ATOM-CR from cATO chain; enclave posture monitor; OTComply drift receipt; evidence collection bridge (EVC-CR)", automationPath:"cato-package", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ATOM-CR-{cycle}" },
  { id:"CA-8",  framework:"FedRAMP", family:"CA", name:"Penetration Testing",        requirement:"Employ an independent penetration agent or penetration team to conduct penetration testing on the system.", evidenceArtifact:"8-gate AI escape simulation scorecard; PTSC-CR / PTFN-CR / PTRM-CR receipts", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"CM-2",  framework:"FedRAMP", family:"CM", name:"Baseline Configuration",     requirement:"Develop, document, and maintain a current baseline configuration of the information system.", evidenceArtifact:"CM Vault baseline snapshot; SBOM from pnpm lockfile; ARCS Pi node inventory", automationPath:"arcs-pi-cert", collectionFrequency:"On-Change", status:"Automated", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"CM-3",  framework:"FedRAMP", family:"CM", name:"Configuration Change Control", requirement:"Determine the types of changes that are configuration-controlled and require security impact analysis.", evidenceArtifact:"CM Vault change-request record with security-impact field and CISO approval chain", automationPath:null, collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:null },
  { id:"CM-8",  framework:"FedRAMP", family:"CM", name:"System Component Inventory", requirement:"Develop and document an inventory of system components.", evidenceArtifact:"CM Vault CI registry; SBOM; ARCS node inventory; DCSA installed-software snapshot (DCSAI-CR)", automationPath:"dcsa-desktop-agent", collectionFrequency:"Continuous", status:"Automated", receiptTag:"DCSAI-CR-{deviceId}" },
  { id:"RA-5",  framework:"FedRAMP", family:"RA", name:"Vulnerability Monitoring",   requirement:"Monitor and scan for vulnerabilities in organizational information systems and hosted applications.", evidenceArtifact:"KEV catalog ingest (daily); pnpm audit gate (per commit); SAST scan output; POA&M auto-feed", automationPath:"kev-ingest", collectionFrequency:"Daily", status:"Automated", receiptTag:"KEV-CTRL-{cveId}" },
  { id:"SC-7",  framework:"FedRAMP", family:"SC", name:"Boundary Protection",        requirement:"Monitor and control communications at the external boundary of the information system.", evidenceArtifact:"egressGuard.ts default-deny; 9/9 egress guard tests pass in CI; enclave posture egress-posture check", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"SC-28", framework:"FedRAMP", family:"SC", name:"Protection of Info at Rest",  requirement:"Implement cryptographic mechanisms to prevent unauthorized disclosure and modification of information at rest.", evidenceArtifact:"PostgreSQL encrypted at rest (Replit infrastructure); Nucleus codec encrypts telemetry streams; PCM^RTOS receipt", automationPath:"nucleus-codec-attest", collectionFrequency:"Continuous", status:"Automated", receiptTag:"PCM-RTOS-{streamId}" },
  { id:"SI-2",  framework:"FedRAMP", family:"SI", name:"Flaw Remediation",           requirement:"Identify, report, and correct information system flaws; install security-relevant software updates.", evidenceArtifact:"KEV POA&M auto-draft for in-scope CVEs; pnpm audit gate; ATOM-CR tracks remediation cycles", automationPath:"kev-ingest", collectionFrequency:"Daily", status:"Automated", receiptTag:"KEV-CTRL-{cveId}" },
  { id:"SI-4",  framework:"FedRAMP", family:"SI", name:"System Monitoring",          requirement:"Monitor the information system to detect attacks and indicators of potential attacks.", evidenceArtifact:"OTComply drift receipt (OTDD-CR); KEV scorecard alerts; enclave posture monitor; command log", automationPath:"otcomply-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"OTAG-CR-{scanId}" },
  { id:"SI-7",  framework:"FedRAMP", family:"SI", name:"Software, Firmware, & Info Integrity", requirement:"Employ integrity verification tools to detect unauthorized changes to software, firmware, and information.", evidenceArtifact:"VeriGate 7-layer structural check; SBOM hash comparison; CM Vault revision hash chain; PCM^RTOS codebook hash", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Automated", receiptTag:"VTS-CR-{documentHash}" },

  // ── NERC CIP ─────────────────────────────────────────────────────────────
  { id:"CIP-002-5 R1",  framework:"NERC CIP", family:"BES Cyber", name:"BES Cyber System Categorization",      requirement:"Each Responsible Entity shall implement a process to identify and categorize BES Cyber Systems.", evidenceArtifact:"OTComply system categorization record; Pi node inventory from ARCS; CM Vault CI registry with BES classification field", automationPath:"arcs-pi-cert", collectionFrequency:"Annually", status:"Semi-Auto", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"CIP-004-7 R1",  framework:"NERC CIP", family:"Personnel", name:"Security Awareness Training",         requirement:"Each Responsible Entity shall have one or more documented cybersecurity awareness programs.", evidenceArtifact:"Training completion record (manual); SpiderClaw CMMC coach content verification", automationPath:null, collectionFrequency:"Annually", status:"Manual", receiptTag:null },
  { id:"CIP-005-7 R1",  framework:"NERC CIP", family:"EACMS",    name:"Electronic Security Perimeter",        requirement:"Each Responsible Entity shall implement one or more documented Electronic Security Perimeters (ESPs).", evidenceArtifact:"Egress guard posture (default-deny); enclave posture report; relay mTLS boundary", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"CIP-007-6 R1",  framework:"NERC CIP", family:"Systems",  name:"Ports and Services",                  requirement:"Where technically feasible, enable only those logical network accessible ports and services required for normal and emergency operations.", evidenceArtifact:"egress guard allowlist (only required hosts); API server listening on port 8080 only; no unnecessary services", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"CIP-007-6 R2",  framework:"NERC CIP", family:"Systems",  name:"Security Patch Management",           requirement:"Manage the security of applicable BES Cyber System software and devices within the Electronic Security Perimeter.", evidenceArtifact:"pnpm audit gate (per commit); KEV CVE-to-control map; POA&M auto-draft for in-scope CVEs", automationPath:"kev-ingest", collectionFrequency:"Daily", status:"Automated", receiptTag:"KEV-CTRL-{cveId}" },
  { id:"CIP-010-4 R1",  framework:"NERC CIP", family:"Config",   name:"Configuration Change Management",     requirement:"Develop, document, and implement a Configuration Management process.", evidenceArtifact:"CM Vault: baseline → change-request → security-impact → CISO approval → revision commit", automationPath:"arcs-pi-cert", collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"CIP-010-4 R2",  framework:"NERC CIP", family:"Config",   name:"Configuration Monitoring",            requirement:"Monitor at least once every 35 days for changes to the baseline configuration.", evidenceArtifact:"OTComply drift receipt (OTDD-CR) — daily ICS posture scan; DCSA agent continuous config snapshot", automationPath:"otcomply-posture", collectionFrequency:"Daily", status:"Automated", receiptTag:"OTDD-CR-{scanId}" },
  { id:"CIP-011-3 R1",  framework:"NERC CIP", family:"Info Prot", name:"Information Protection",             requirement:"Implement and document one or more information protection program(s) to protect BES Cyber System Information (BCSI).", evidenceArtifact:"Nucleus codec encryption on all telemetry streams (PCM^RTOS receipt); TLS in transit; CRTA audit chain on all data access events", automationPath:"nucleus-codec-attest", collectionFrequency:"Continuous", status:"Automated", receiptTag:"PCM-RTOS-{streamId}" },
  { id:"CIP-013-2 R1",  framework:"NERC CIP", family:"Supply Chain", name:"Supply Chain Risk Management",    requirement:"Develop one or more documented plans that include processes for identifying and assessing cybersecurity risks in the supply chain of industrial control system hardware, software, and services.", evidenceArtifact:"pnpm audit gate; VeriGate Trade governance chain (VTG receipts); SBOM with third-party dependency hash cross-reference", automationPath:"kev-ingest", collectionFrequency:"Monthly", status:"Semi-Auto", receiptTag:null },

  // ── NRC 10 CFR 73.54 ─────────────────────────────────────────────────────
  { id:"73.54(b)(1)", framework:"NRC", family:"Cyber Program",  name:"Establish & Maintain Cybersecurity Program", requirement:"Establish, implement, and maintain a cybersecurity program to protect digital I&C systems and networks.", evidenceArtifact:"OTComply posture dashboard (95.5% CMMC L2); cATO 9-receipt chain; evidence package (nuclear-nrc domain)", automationPath:"cato-package", collectionFrequency:"Monthly", status:"Automated", receiptTag:"ATOM-CR-{cycle}" },
  { id:"73.54(b)(2)", framework:"NRC", family:"CDA Protection", name:"Protect Critical Digital Assets",            requirement:"Protect CDAs and their associated communication systems and networks from cyberattack.", evidenceArtifact:"Egress guard (default-deny); Nucleus codec encryption; ARCS Pi node certification; VeriGate gate on all AI outputs touching CDAs", automationPath:"arcs-pi-cert", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ARCS-CR-{nodeId}" },
  { id:"73.54(b)(3)", framework:"NRC", family:"Defense-in-Depth", name:"Defense-in-Depth Cybersecurity",           requirement:"Implement defense-in-depth measures to protect CDAs.", evidenceArtifact:"4-layer defense: requireAuth → requireAdmin → requireActionToken → OTP; egress guard; PQ encryption; CRTA audit chain", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"73.54(b)(4)", framework:"NRC", family:"Risk Mgmt",     name:"Assess and Manage Cyber Risk",               requirement:"Establish and maintain a process to assess and manage the risks to CDAs.", evidenceArtifact:"AI Risk Register; KEV ingest for exploitable CVEs; pen test scorecard (PTSC-CR); POA&M auto-feed", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"73.54(c)(1)", framework:"NRC", family:"Access Control", name:"Limit Access to CDAs",                       requirement:"Implement controls to limit physical and logical access to CDAs.", evidenceArtifact:"requireAuth + requireAdmin + requireActionToken; ARCS node access control receipts; DCSA agent monitors for unauthorized access", automationPath:"dcsa-desktop-agent", collectionFrequency:"Continuous", status:"Automated", receiptTag:"DCSAI-CR-{deviceId}" },
  { id:"73.54(d)",    framework:"NRC", family:"Incident Resp", name:"Incident Response Plan",                      requirement:"Establish and maintain a cyber attack response plan.", evidenceArtifact:"Incident response plan (manual document); OTComply drift receipt triggers alert; command log surfaces all security events", automationPath:"otcomply-posture", collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:"OTDD-CR-{scanId}" },

  // ── SOC 2 ─────────────────────────────────────────────────────────────────
  { id:"CC1.1", framework:"SOC 2", family:"CC1 Control Env", name:"Demonstrates Commitment to Integrity & Ethics", requirement:"The entity demonstrates a commitment to integrity and ethical values.", evidenceArtifact:"Gov^rnd Agent Chain (GGAD-CR through GGAP-CR); CTF Alignment attestation; STRICT-HONESTY policy in legal.tsx", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"GGAD-CR-{cycleId}" },
  { id:"CC3.1", framework:"SOC 2", family:"CC3 Risk Assess", name:"Specifies Objectives",                         requirement:"The entity specifies objectives with sufficient clarity to enable identification and assessment of risks.", evidenceArtifact:"OTComply posture objectives; CMMC L2 95.5% target; AI Risk Register objectives", automationPath:"otcomply-posture", collectionFrequency:"Monthly", status:"Automated", receiptTag:"OTAG-CR-{scanId}" },
  { id:"CC4.1", framework:"SOC 2", family:"CC4 Monitoring", name:"Conducts Ongoing Evaluations",                   requirement:"The entity selects, develops, and performs ongoing evaluations to ascertain controls are present and functioning.", evidenceArtifact:"SpiderClaw continuous monitor; enclave posture monitor; OTComply drift receipt; cATO ATOM-CR", automationPath:"sc-cmmc-monitor", collectionFrequency:"Continuous", status:"Automated", receiptTag:"SCMC-DRIFT-{ts}" },
  { id:"CC6.1", framework:"SOC 2", family:"CC6 Logical Access", name:"Logical Access Security",                   requirement:"The entity implements logical access security software, infrastructure, and architectures over protected information assets.", evidenceArtifact:"requireAuth middleware; Clerk tenant MFA; requireActionToken OTP; CRTA audit chain on all access events", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-AUTH-{ts}" },
  { id:"CC6.6", framework:"SOC 2", family:"CC6 Logical Access", name:"Restricts Logical Access to Boundary",      requirement:"The entity implements controls to prevent or detect and act upon the introduction of unauthorized or malicious software.", evidenceArtifact:"Egress guard default-deny; pnpm audit gate; SAST scan; SBOM freshness check; no unauthorized outbound connections", automationPath:"enclave-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"ENCLAVE-POSTURE-{ts}" },
  { id:"CC7.1", framework:"SOC 2", family:"CC7 Operations",  name:"Detects and Monitors System Anomalies",        requirement:"To meet its objectives, the entity uses detection and monitoring procedures to identify changes to configurations or unusual activity.", evidenceArtifact:"OTComply drift receipt (OTDD-CR); KEV scorecard alerts; enclave posture monitor; command log", automationPath:"otcomply-posture", collectionFrequency:"Continuous", status:"Automated", receiptTag:"OTDD-CR-{scanId}" },
  { id:"CC7.2", framework:"SOC 2", family:"CC7 Operations",  name:"Monitors System Components for Anomalies",     requirement:"The entity monitors system components and the operation of controls to detect anomalies.", evidenceArtifact:"CRTA audit chain (every event logged); OTComply drift; enclave egress-guard events; DCSA agent config delta", automationPath:"crta-audit-chain", collectionFrequency:"Continuous", status:"Automated", receiptTag:"CRTA-{eventType}-{ts}" },
  { id:"CC8.1", framework:"SOC 2", family:"CC8 Change Mgmt", name:"Authorizes, Designs, and Implements Changes",  requirement:"The entity authorizes, designs, develops or acquires, configures, documents, tests, approves, and implements changes.", evidenceArtifact:"CM Vault change-request with CISO approval; VeriGate gate on AI-generated change proposals; requireActionToken on CR approval", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Semi-Auto", receiptTag:"VTS-CR-{documentHash}" },
  { id:"CC9.1", framework:"SOC 2", family:"CC9 Risk Mitig", name:"Identifies, Selects, and Develops Mitigations",  requirement:"The entity identifies, selects, and develops risk mitigation activities for risks arising from potential business disruptions.", evidenceArtifact:"Evidence relay push (ERBP-CR); cATO evidence package; VeriGate Trade chain; SBOM supply-chain review", automationPath:"evidence-relay-push", collectionFrequency:"Monthly", status:"Automated", receiptTag:"ERBP-CR-{pushId}" },

  // ── NIST AI RMF ───────────────────────────────────────────────────────────
  { id:"GOVERN-1",   framework:"NIST AI RMF", family:"Govern",  name:"Policies & Accountability for AI Risk",     requirement:"Policies, processes, procedures, and practices across the organization related to the mapping, measuring, and managing of AI risks are in place.", evidenceArtifact:"VeriGate AI governance layer; Gov^rnd agent chain (GGAD-CR → GGAP-CR); AI risk register; CTF alignment receipts", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Automated", receiptTag:"VTS-CR-{documentHash}" },
  { id:"GOVERN-6",   framework:"NIST AI RMF", family:"Govern",  name:"AI Policies Apply to Third-Party AI",       requirement:"Policies and procedures are in place to address AI risk for third-party entities.", evidenceArtifact:"VeriGate gate on all third-party AI outputs; pen test scorecard gate (PTSC-CR); supply chain risk (VTG chain)", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"MEASURE-1",  framework:"NIST AI RMF", family:"Measure", name:"AI Risk Identification",                    requirement:"AI risk measurement approaches are identified and suggested.", evidenceArtifact:"VeriGate Trust Score (VTS); Authentia RDNS-CR score; NIST AI RMF score export; AI risk register severity ratings", automationPath:"verigate-ai-gate", collectionFrequency:"Per-Event", status:"Automated", receiptTag:"VTS-CR-{documentHash}" },
  { id:"MEASURE-2.5",framework:"NIST AI RMF", family:"Measure", name:"AI Output Monitoring & Feedback",           requirement:"The AI system is regularly tested to evaluate performance and identify risks.", evidenceArtifact:"10-gate AI pen test scorecard; Authentia detection calibration (Youden threshold); ensemble weight grid search", automationPath:"pentest-bridge", collectionFrequency:"Monthly", status:"Automated", receiptTag:"PTSC-CR-{runId}" },
  { id:"MANAGE-2",   framework:"NIST AI RMF", family:"Manage",  name:"Mechanisms for AI Risk Treatment",          requirement:"Mechanisms are in place to address and manage AI risks.", evidenceArtifact:"VeriGate Gate-A/B as mandatory pre-output gate; cATO monitoring (ATOM-CR); GOA governance chain; AI risk register mitigations", automationPath:"cato-package", collectionFrequency:"Monthly", status:"Automated", receiptTag:"ATOM-CR-{cycle}" },
];

// ── Helper components ─────────────────────────────────────────────────────────

const STATUS_CFG: Record<string, { label: string; cls: string; Icon: React.FC<{className?:string}> }> = {
  MET:        { label:"MET",       cls:"border-emerald-500/40 bg-emerald-500/10 text-emerald-300", Icon:CheckCircle2 },
  PARTIAL:    { label:"PARTIAL",   cls:"border-amber-500/40 bg-amber-500/10 text-amber-300",      Icon:AlertCircle  },
  NOT_MET:    { label:"NOT MET",   cls:"border-red-500/40 bg-red-500/10 text-red-300",             Icon:XCircle      },
  NA:         { label:"N/A",       cls:"border-zinc-500/40 bg-zinc-500/10 text-zinc-400",          Icon:MinusCircle  },
  INHERITED:  { label:"INHERITED", cls:"border-sky-500/40 bg-sky-500/10 text-sky-300",            Icon:Shield       },
  Automated:  { label:"Automated", cls:"border-green-500/40 bg-green-500/10 text-green-300",      Icon:Zap          },
  "Semi-Auto":{ label:"Semi-Auto", cls:"border-cyan-500/40 bg-cyan-500/10 text-cyan-300",         Icon:RefreshCw    },
  Manual:     { label:"Manual",    cls:"border-amber-500/40 bg-amber-500/10 text-amber-300",      Icon:BookOpen     },
  Gap:        { label:"Gap",       cls:"border-red-500/40 bg-red-500/10 text-red-300",             Icon:XCircle      },
};

function StatusBadge({ status }: { status: string }) {
  const cfg = STATUS_CFG[status] ?? STATUS_CFG["Manual"];
  const Icon = cfg.Icon;
  return (
    <Badge variant="outline" className={`gap-1 text-[10px] font-semibold ${cfg.cls}`}>
      <Icon className="w-3 h-3" />{cfg.label}
    </Badge>
  );
}

function FreqBadge({ freq }: { freq: string }) {
  const color = freq === "Continuous" ? "text-green-400 border-green-500/30 bg-green-500/5"
              : freq === "Daily"       ? "text-cyan-400 border-cyan-500/30 bg-cyan-500/5"
              : freq === "Per-Event"   ? "text-violet-400 border-violet-500/30 bg-violet-500/5"
              : freq === "Monthly"     ? "text-amber-400 border-amber-500/30 bg-amber-500/5"
              : "text-muted-foreground/80 border-border bg-white/2";
  return <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${color}`}>{freq}</span>;
}

function SectionHead({ icon: Icon, label, count }: { icon: React.FC<{className?:string}>; label: string; count?: number }) {
  return (
    <div className="flex items-center gap-2 mb-4">
      <Icon className="w-4 h-4 text-muted-foreground" />
      <h2 className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/80">{label}</h2>
      {count !== undefined && (
        <span className="ml-auto text-[10px] font-mono text-muted-foreground/60">{count} records</span>
      )}
    </div>
  );
}

function WorkflowTab() {
  return (
    <div className="space-y-6">
      <SectionHead icon={Activity} label="Evidence Workflow" />
      <div className="relative">
        {/* Background connector line */}
        <div className="absolute top-1/2 left-0 w-full h-[2px] bg-gradient-to-r from-cyan-500/20 via-cyan-500/20 to-violet-500/20 -translate-y-1/2 hidden lg:block" />

        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 relative z-10">

          {/* Step 1: Projects */}
          <div className="bg-card border border-border rounded-xl p-5 hover:border-cyan-500/40 transition-colors group relative shadow-xl">
            <div className="w-10 h-10 rounded-full bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center mb-4 text-cyan-400 group-hover:scale-110 transition-transform">
              <Database className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-2">1. Projects</h3>
            <p className="text-xs text-muted-foreground leading-relaxed mb-4">
              Define the scope, baselines, and assessment objectives for your current engagement.
            </p>
            <Link href="/program" className="inline-flex items-center gap-1.5 text-[10px] font-mono text-cyan-400 hover:text-cyan-300">
              Open Projects <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {/* Step 2: Controls */}
          <div className="bg-card border border-border rounded-xl p-5 hover:border-sky-500/40 transition-colors group relative shadow-xl">
            <div className="w-10 h-10 rounded-full bg-sky-500/10 border border-sky-500/30 flex items-center justify-center mb-4 text-sky-400 group-hover:scale-110 transition-transform">
              <Shield className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-2">2. Controls</h3>
            <p className="text-xs text-muted-foreground leading-relaxed mb-4">
              Select a framework requirement and inspect the evidence artifact the registry expects.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono text-sky-400">
              Registry available below
            </div>
          </div>

          {/* Step 3: CyberDoc / Evidence */}
          <div className="bg-card border border-border rounded-xl p-5 hover:border-blue-500/40 transition-colors group relative shadow-xl">
            <div className="w-10 h-10 rounded-full bg-blue-500/10 border border-blue-500/30 flex items-center justify-center mb-4 text-blue-400 group-hover:scale-110 transition-transform">
              <FileText className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-2">3. CyberDoc</h3>
            <p className="text-xs text-muted-foreground leading-relaxed mb-4">
              Submit policies and reports. CyberDoc returns fingerprint-bound candidate control mappings for review.
            </p>
            <Link href="/cyber-doc-upload" className="inline-flex items-center gap-1.5 text-[10px] font-mono text-blue-400 hover:text-blue-300">
              Upload Evidence <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

          {/* Step 4: Review / Receipt */}
          <div className="bg-card border border-border rounded-xl p-5 hover:border-indigo-500/40 transition-colors group relative shadow-xl">
            <div className="w-10 h-10 rounded-full bg-indigo-500/10 border border-indigo-500/30 flex items-center justify-center mb-4 text-indigo-400 group-hover:scale-110 transition-transform">
              <CheckCheck className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-2">4. Review</h3>
            <p className="text-xs text-muted-foreground leading-relaxed mb-4">
              A reviewer accepts or rejects the signal. Retained CyberDoc results include a tamper-evident receipt.
            </p>
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono text-indigo-400">
              Human decision required
            </div>
          </div>

          {/* Step 5: Package Flow */}
          <div className="bg-card border border-border rounded-xl p-5 hover:border-violet-500/40 transition-colors group relative shadow-xl">
            <div className="w-10 h-10 rounded-full bg-violet-500/10 border border-violet-500/30 flex items-center justify-center mb-4 text-violet-400 group-hover:scale-110 transition-transform">
              <Download className="w-5 h-5" />
            </div>
            <h3 className="text-sm font-semibold text-foreground mb-2">5. Package Flow</h3>
            <p className="text-xs text-muted-foreground leading-relaxed mb-4">
              Assemble reviewed artifacts and receipts into a package for authorization or audit preparation.
            </p>
            <Link href="/evidence-packages" className="inline-flex items-center gap-1.5 text-[10px] font-mono text-violet-400 hover:text-violet-300">
              View Packages <ArrowRight className="w-3 h-3" />
            </Link>
          </div>

        </div>
      </div>

      <div className="rounded-xl border border-border/60 bg-card/50 p-6 mt-8">
        <h3 className="text-sm font-semibold text-foreground mb-4">Collection Center Topology</h3>
        <p className="text-xs text-foreground/80 leading-relaxed max-w-4xl">
          The Evidence Collection Center connects operational inputs to structured compliance requirements.
          Guardian Posse combines telemetry pipelines, bounded document analysis, and reviewable process records so each asserted
          control state can point to retained evidence and its stated limitations.
          Begin in the workflow above, or drill into specific registries and configurations using the specialized tabs.
        </p>
      </div>
    </div>
  );
}

// ── Tab 1: Control Registry ───────────────────────────────────────────────────
function RegistryTab() {
  const [framework, setFramework] = useState<"ALL"|"CMMC"|"FedRAMP"|"NERC CIP"|"NRC"|"SOC 2"|"NIST AI RMF">("ALL");
  const [query, setQuery]         = useState("");
  const [expanded, setExpanded]   = useState<string | null>(null);

  const cmmcRows = useMemo(() => CMMC_L2_PRACTICES.map((p): {
    id:string; framework:string; family:string; name:string; requirement:string;
    evidenceArtifact:string; status:string; frequency:string; automationPath:string|null; receiptTag:string|null;
    extra:{ gap?:string; customerGuidance:string; evidenceMethods:string[] };
  } => ({
    id: p.id, framework:"CMMC", family: `${p.domain} — ${p.domainName}`,
    name: `${p.ref} ${p.domainName}`, requirement: p.requirement,
    evidenceArtifact: p.evidenceArtifact ?? p.platformEvidence,
    status: p.status, frequency: p.status === "MET" ? "Continuous" : "Manual",
    automationPath: p.status === "MET" ? "crta-audit-chain" : null,
    receiptTag: p.evidenceArtifact?.startsWith("GET") ? "CRTA-{ts}" : null,
    extra: { gap: p.gap, customerGuidance: p.customerGuidance, evidenceMethods: p.evidenceMethods },
  })), []);

  const crossRows = useMemo(() => CROSS_CONTROLS.map(c => ({
    id: c.id, framework: c.framework, family: `${c.family}`,
    name: `${c.id} ${c.name}`, requirement: c.requirement,
    evidenceArtifact: c.evidenceArtifact,
    status: c.status, frequency: c.collectionFrequency,
    automationPath: c.automationPath, receiptTag: c.receiptTag,
    extra: { gap: undefined, customerGuidance: c.evidenceArtifact, evidenceMethods: [] },
  })), []);

  const allRows = useMemo(() => [...cmmcRows, ...crossRows], [cmmcRows, crossRows]);

  const filtered = useMemo(() => {
    const q = query.toLowerCase();
    return allRows.filter(r =>
      (framework === "ALL" || r.framework === framework) &&
      (!q || r.id.toLowerCase().includes(q) || r.name.toLowerCase().includes(q) ||
             r.requirement.toLowerCase().includes(q) || r.evidenceArtifact.toLowerCase().includes(q))
    );
  }, [allRows, framework, query]);

  const frameworks: typeof framework[] = ["ALL","CMMC","FedRAMP","NERC CIP","NRC","SOC 2","NIST AI RMF"];

  return (
    <div className="space-y-4">
      <SectionHead icon={Database} label="Control → Evidence Map" count={filtered.length} />

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/60" />
          <input
            value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Search control ID, requirement, or artifact…"
            className="w-full bg-card/50 border border-border rounded-lg pl-8 pr-3 py-1.5 text-xs text-foreground placeholder-white/25 focus:outline-none focus:border-white/25"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {frameworks.map(f => (
            <button key={f} onClick={() => setFramework(f)}
              className={`text-[10px] font-mono px-2.5 py-1 rounded border transition-colors ${
                framework === f
                  ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300"
                  : "border-border text-muted-foreground/80 hover:border-white/20"
              }`}>{f}</button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-border/60 overflow-x-auto custom-scrollbar">
        <div className="min-w-[760px]">
        <div className="grid grid-cols-[120px_1fr_1fr_100px_90px] gap-0 text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider px-3 py-2 border-b border-border/40 bg-card/50">
          <span>Control ID</span><span>Requirement</span><span>Evidence Artifact</span>
          <span>Frequency</span><span>Status</span>
        </div>
        <div className="divide-y divide-white/4">
          {filtered.slice(0, 200).map(r => {
            const isOpen = expanded === r.id;
            return (
              <div key={r.id}>
                <button
                  onClick={() => setExpanded(isOpen ? null : r.id)}
                  className="w-full grid grid-cols-[120px_1fr_1fr_100px_90px] gap-0 px-3 py-2.5 text-left hover:bg-white/5 transition-colors"
                >
                  <div>
                    <div className="text-[10px] font-mono text-cyan-300/80">{r.id}</div>
                    <div className="text-[9px] text-muted-foreground/60">{r.framework}</div>
                  </div>
                  <div className="pr-3">
                    <div className="text-[10px] text-foreground/90 line-clamp-2 leading-relaxed">{r.requirement}</div>
                  </div>
                  <div className="pr-3">
                    <div className="text-[10px] text-muted-foreground line-clamp-2 font-mono leading-relaxed">{r.evidenceArtifact}</div>
                  </div>
                  <div><FreqBadge freq={r.frequency} /></div>
                  <div className="flex items-start gap-1">
                    <StatusBadge status={r.status} />
                    {isOpen ? <ChevronUp className="w-3 h-3 text-muted-foreground/60 mt-0.5" /> : <ChevronDown className="w-3 h-3 text-muted-foreground/60 mt-0.5" />}
                  </div>
                </button>
                {isOpen && (
                  <div className="px-4 pb-4 pt-1 bg-card/50 space-y-2 border-t border-border/30">
                    {r.extra.gap && (
                      <div className="flex gap-2 rounded border border-amber-500/20 bg-amber-500/5 p-2">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                        <div>
                          <div className="text-[10px] font-semibold text-amber-300 mb-0.5">Gap / POA&M</div>
                          <div className="text-[10px] text-foreground/55 leading-relaxed">{r.extra.gap}</div>
                        </div>
                      </div>
                    )}
                    <div>
                      <div className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-1">Exact Evidence Artifact</div>
                      <code className="text-[10px] text-emerald-300/80 font-mono leading-relaxed block">{r.evidenceArtifact}</code>
                    </div>
                    {r.receiptTag && (
                      <div className="flex items-center gap-2 text-[10px]">
                        <span className="text-muted-foreground/60">Receipt Tag:</span>
                        <code className="text-violet-300/80 font-mono">{r.receiptTag}</code>
                      </div>
                    )}
                    {r.extra.customerGuidance && (
                      <div>
                        <div className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-1">Customer Guidance</div>
                        <div className="text-[10px] text-muted-foreground leading-relaxed">{r.extra.customerGuidance}</div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        </div>
      </div>
      {filtered.length > 200 && (
        <p className="text-[10px] text-muted-foreground/60 text-center font-mono">
          Showing 200 of {filtered.length}. Narrow your search to see more.
        </p>
      )}
    </div>
  );
}

// ── Tab 2: Automation Paths ───────────────────────────────────────────────────
function AutomationTab() {
  const [expanded, setExpanded] = useState<string | null>(null);

  const statusColor: Record<AutomationStatus, string> = {
    Active:     "border-green-500/30 bg-green-500/5 text-green-400",
    Configured: "border-cyan-500/30 bg-cyan-500/5 text-cyan-400",
    Pending:    "border-amber-500/30 bg-amber-500/5 text-amber-400",
    Partial:    "border-orange-500/30 bg-orange-500/5 text-orange-400",
  };

  return (
    <div className="space-y-4">
      <SectionHead icon={Zap} label="Automated Collection Pipelines" count={AUTOMATION_PATHS.length} />
      <div className="grid grid-cols-1 gap-3">
        {AUTOMATION_PATHS.map(p => {
          const isOpen = expanded === p.id;
          const totalControls = p.controls.reduce((s, c) => s + c.ids.length, 0);
          return (
            <div key={p.id} className="rounded-xl border border-border/60 bg-card/30">
              <button onClick={() => setExpanded(isOpen ? null : p.id)}
                className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-white/5 transition-colors">
                <Zap className="w-4 h-4 text-cyan-400 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-semibold text-foreground/90">{p.name}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColor[p.status]}`}>{p.status}</span>
                    <FreqBadge freq={p.frequency} />
                  </div>
                  <div className="text-[10px] text-muted-foreground/80 mt-0.5 font-mono">{p.gpChain}</div>
                  <div className="text-xs text-foreground/55 mt-1 leading-relaxed line-clamp-2">{p.description}</div>
                </div>
                <div className="flex-shrink-0 text-right">
                  <div className="text-[10px] font-mono text-muted-foreground/60">{totalControls} controls</div>
                  {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground/60 ml-auto mt-1" /> : <ChevronDown className="w-4 h-4 text-muted-foreground/60 ml-auto mt-1" />}
                </div>
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-border/40 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <div className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">Controls Satisfied</div>
                      {p.controls.map(c => (
                        <div key={c.framework} className="mb-1.5">
                          <div className="text-[10px] font-semibold text-foreground/80">{c.framework}</div>
                          <div className="flex flex-wrap gap-1 mt-0.5">
                            {c.ids.map(id => (
                              <code key={id} className="text-[9px] font-mono px-1 py-0.5 rounded bg-white/5 text-cyan-300/70">{id}</code>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                    <div>
                      <div className="text-[9px] font-mono text-muted-foreground/60 uppercase tracking-wider mb-2">Output Artifacts</div>
                      <ul className="space-y-1">
                        {p.outputArtifacts.map(a => (
                          <li key={a} className="flex items-start gap-1.5 text-[10px] text-foreground/55">
                            <CheckCircle2 className="w-3 h-3 text-cyan-400/50 flex-shrink-0 mt-0.5" />{a}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-3 text-[10px] pt-2 border-t border-border/30">
                    <div><span className="text-muted-foreground/60">Endpoint: </span><code className="text-violet-300/80 font-mono">{p.endpoint}</code></div>
                    <div><span className="text-muted-foreground/60">Receipt: </span><code className="text-cyan-300/80 font-mono">{p.receiptTagPattern}</code></div>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Tab 3: Process Map ────────────────────────────────────────────────────────
function ProcessMapTab() {
  const [domainFilter, setDomainFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState<ProcessStatus | "ALL">("ALL");
  const [expanded, setExpanded] = useState<string | null>(null);

  const domains = useMemo(() => {
    const seen = new Set<string>();
    PROCESS_REGISTRY.forEach(p => seen.add(p.domain));
    return ["ALL", ...Array.from(seen).sort()];
  }, []);

  const statuses: (ProcessStatus | "ALL")[] = ["ALL", "Active", "Partial", "Needs-Review", "Gap"];

  const filtered = useMemo(() =>
    PROCESS_REGISTRY.filter(p =>
      (domainFilter === "ALL" || p.domain === domainFilter) &&
      (statusFilter === "ALL" || p.status === statusFilter)
    ), [domainFilter, statusFilter]);

  const statusColor: Record<ProcessStatus, string> = {
    Active:        "border-green-500/30 text-green-400 bg-green-500/5",
    Partial:       "border-amber-500/30 text-amber-400 bg-amber-500/5",
    "Needs-Review":"border-orange-500/30 text-orange-400 bg-orange-500/5",
    Gap:           "border-red-500/30 text-red-400 bg-red-500/5",
  };

  return (
    <div className="space-y-4">
      <SectionHead icon={ClipboardList} label="Say / Do Process Registry" count={filtered.length} />

      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-3 text-xs text-foreground/55 leading-relaxed">
        <span className="font-semibold text-cyan-300">Principle:</span> "Say what you do, do what you say." Every process has a written procedure (<span className="italic">Says</span>) and an automated or documented artifact proving we execute it (<span className="italic">Does</span>). The <span className="italic">Evidence</span> column is the tamper-evident proof that the two match.
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {domains.map(d => (
          <button key={d} onClick={() => setDomainFilter(d)}
            className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
              domainFilter === d ? "border-violet-500/50 bg-violet-500/10 text-violet-300" : "border-border text-muted-foreground/80 hover:border-white/20"
            }`}>{d}</button>
        ))}
        <span className="border-l border-border mx-1" />
        {statuses.map(s => (
          <button key={s} onClick={() => setStatusFilter(s)}
            className={`text-[10px] font-mono px-2 py-1 rounded border transition-colors ${
              statusFilter === s ? "border-cyan-500/50 bg-cyan-500/10 text-cyan-300" : "border-border text-muted-foreground/80 hover:border-white/20"
            }`}>{s}</button>
        ))}
      </div>

      {/* Process rows */}
      <div className="space-y-2">
        {filtered.map(p => {
          const isOpen = expanded === p.id;
          return (
            <div key={p.id} className="rounded-xl border border-border/60 bg-black/10">
              <button onClick={() => setExpanded(isOpen ? null : p.id)}
                className="w-full px-4 py-3 flex items-start gap-3 text-left hover:bg-white/5 transition-colors">
                <FileCheck2 className="w-4 h-4 text-muted-foreground/60 flex-shrink-0 mt-0.5" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <code className="text-[10px] font-mono text-muted-foreground">{p.id}</code>
                    <span className="text-sm font-semibold text-foreground/85">{p.name}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${statusColor[p.status]}`}>{p.status}</span>
                    {p.automated && <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-green-500/30 text-green-400 bg-green-500/5">Automated</span>}
                    <FreqBadge freq={p.frequency} />
                  </div>
                  <div className="flex flex-wrap gap-1 mt-1">
                    {p.controls.slice(0,4).map(c => (
                      <code key={c} className="text-[9px] font-mono px-1 py-0.5 rounded bg-white/5 text-cyan-300/60">{c}</code>
                    ))}
                    {p.controls.length > 4 && <span className="text-[9px] text-muted-foreground/60">+{p.controls.length - 4} more</span>}
                  </div>
                </div>
                {isOpen ? <ChevronUp className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground/60 flex-shrink-0" />}
              </button>
              {isOpen && (
                <div className="px-4 pb-4 pt-2 border-t border-border/40 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 p-3">
                      <div className="text-[9px] font-mono text-violet-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <BookOpen className="w-3 h-3" /> Says (Policy / Procedure)
                      </div>
                      <div className="text-[10px] text-foreground/65 leading-relaxed">{p.says}</div>
                    </div>
                    <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3">
                      <div className="text-[9px] font-mono text-cyan-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <Cpu className="w-3 h-3" /> Does (Code / Automation)
                      </div>
                      <div className="text-[10px] text-foreground/65 leading-relaxed">{p.does}</div>
                    </div>
                    <div className="rounded-lg border border-cyan-500/20 bg-cyan-500/5 p-3">
                      <div className="text-[9px] font-mono text-cyan-400 uppercase tracking-wider mb-1.5 flex items-center gap-1">
                        <CheckCheck className="w-3 h-3" /> Evidence (Proof They Match)
                      </div>
                      <div className="text-[10px] text-emerald-300/80 font-mono leading-relaxed">{p.evidence}</div>
                    </div>
                  </div>
                  {p.gap && (
                    <div className="flex gap-2 rounded border border-amber-500/20 bg-amber-500/5 p-2">
                      <AlertCircle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                      <div className="text-[10px] text-foreground/55 leading-relaxed"><span className="font-semibold text-amber-300">Gap: </span>{p.gap}</div>
                    </div>
                  )}
                  <div className="flex items-center gap-2 text-[10px] text-muted-foreground/60">
                    <Clock className="w-3 h-3" /> {p.frequency}
                    <span className="mx-1">·</span>
                    <span>Owner: {p.owner}</span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Tab 4: Configuration Management ──────────────────────────────────────────
function ConfigMgmtTab() {
  const [, navigate] = useLocation();

  const cmControls = [
    { id:"CM.L2-3.4.1", name:"Baseline Configuration",      status:"MET",     artifact:"CM Vault baseline snapshot; SBOM; ARCS Pi node inventory" },
    { id:"CM.L2-3.4.2", name:"Security Config Enforcement", status:"MET",     artifact:"DCSA agent enforces config baseline continuously; DCSAI-CR receipt" },
    { id:"CM.L2-3.4.3", name:"Change Control",              status:"PARTIAL",  artifact:"CM Vault CR workflow with CISO approval chain" },
    { id:"CM.L2-3.4.4", name:"Security Impact Analysis",    status:"PARTIAL",  artifact:"CR form security-impact field; VeriGate gate on AI-generated analyses" },
    { id:"CM.L2-3.4.5", name:"Least-Privilege Access",      status:"MET",     artifact:"requireAuth → requireAdmin → requireActionToken stack" },
    { id:"CM.L2-3.4.6", name:"Nonessential Functions",      status:"MET",     artifact:"Egress guard allowlist (only required hosts); no unnecessary services" },
    { id:"CM.L2-3.4.7", name:"Deny by Exception",           status:"MET",     artifact:"Default-deny outbound (egressGuard.ts); allowlist is the exception" },
    { id:"CM.L2-3.4.8", name:"User-Installed Software",     status:"PARTIAL",  artifact:"DCSA agent monitors installed-software inventory delta" },
    { id:"CM.L2-3.4.9", name:"Third-Party Components",      status:"MET",     artifact:"pnpm audit gate on every commit; SBOM; supply chain VTG chain" },
  ];

  const linkItems = [
    { role:"guardian-qs", direction:"→ feeds →", partner:"gpcybersecurity.com", what:"KEV catalog — daily ingest of threat intel curated by gpcybersecurity.com team", control:"RA-5, SI-2, CM-8" },
    { role:"guardian-qs", direction:"→ feeds →", partner:"gpcybersecurity.com", what:"Evidence relay push (ERBP-CR) — compliance evidence delivered to GP relay for cross-platform audit", control:"CA-2, CA-7, AU-10" },
    { role:"guardian-qs", direction:"← receives ←", partner:"gpcybersecurity.com", what:"OTComply posture data — ICS/SCADA threat assessment generated by gpcybersecurity.com feeds the posture dashboard", control:"CM.L2-3.4.2, SI-4, CIP-010-4" },
    { role:"guardian-qs", direction:"← receives ←", partner:"gpcybersecurity.com", what:"Pen test results — 8-gate AI escape simulation run by GPCybersecurity team; PTSC-CR imported into evidence chain", control:"CA-8, RA-5, NIST AI RMF MEASURE-2.5" },
    { role:"Both",        direction:"⟺ shared ⟺", partner:"Both platforms",       what:"CRTA receipts — chain tags are cross-verifiable; guardian-qs generates compliance receipts; gpcybersecurity.com generates threat receipts; auditor can verify either independently", control:"AU-10, CA-2" },
    { role:"Both",        direction:"⟺ shared ⟺", partner:"Both platforms",       what:"GP Relay (mTLS) — the physical integration channel; relay_id registered on gpcybersecurity.com; guardian-qs authenticates via GP_RELAY_JWT_SECRET", control:"AC-17, SC-7, CM.L2-3.4.9" },
  ];

  return (
    <div className="space-y-6">
      <SectionHead icon={Settings} label="Configuration Management — CM Domain Coverage" />

      {/* CM control grid */}
      <div className="grid grid-cols-1 gap-2">
        {cmControls.map(c => (
          <div key={c.id} className="flex items-start gap-3 rounded-lg border border-border/40 bg-black/10 px-3 py-2.5">
            <StatusBadge status={c.status} />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <code className="text-[10px] font-mono text-cyan-300/80">{c.id}</code>
                <span className="text-[10px] font-semibold text-foreground/80">{c.name}</span>
              </div>
              <div className="text-[10px] text-muted-foreground/80 font-mono mt-0.5 leading-relaxed">{c.artifact}</div>
            </div>
          </div>
        ))}
      </div>

      {/* gpcybersecurity.com link */}
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-5 space-y-4">
        <div className="flex items-center gap-2.5">
          <Link2 className="w-4 h-4 text-amber-400" />
          <h3 className="text-sm font-semibold text-amber-300">Configuration Management Link: guardian-qs ↔ gpcybersecurity.com</h3>
        </div>
        <p className="text-xs text-foreground/55 leading-relaxed">
          <span className="font-semibold text-foreground/80">guardian-qs</span> owns the compliance evidence layer — it records, chains, and packages control artifacts.
          <span className="font-semibold text-foreground/80"> gpcybersecurity.com</span> owns the threat operations layer — it generates threat intel, runs pen tests, and manages the security baseline.
          Configuration Management is the integration point: both platforms agree on what's installed, what changed, and what the threat landscape looks like. Together they close CM without either platform duplicating the other's function.
        </p>

        <div className="space-y-2">
          {linkItems.map((l, i) => (
            <div key={i} className="grid grid-cols-[90px_60px_1fr_auto] gap-2 items-start rounded border border-border/40 bg-card/30 px-3 py-2">
              <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${
                l.role === "guardian-qs" ? "text-cyan-400 bg-cyan-500/10 border border-cyan-500/20"
                : l.role === "Both" ? "text-violet-400 bg-violet-500/10 border border-violet-500/20"
                : "text-amber-400 bg-amber-500/10 border border-amber-500/20"
              }`}>{l.role}</span>
              <span className="text-[10px] font-mono text-muted-foreground/60 text-center mt-0.5">{l.direction}</span>
              <div>
                <div className="text-[10px] text-foreground/90 leading-relaxed">{l.what}</div>
              </div>
              <div className="text-[9px] font-mono text-foreground/25 text-right">{l.control}</div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-2 pt-2 border-t border-amber-500/10">
          <button onClick={() => navigate("/settings")}
            className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors">
            <Server className="w-3 h-3" /> Relay Settings
          </button>
          <button onClick={() => navigate("/kev-catalog")}
            className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors">
            <Shield className="w-3 h-3" /> KEV Catalog
          </button>
          <button onClick={() => navigate("/spiderclaw-cmmc-l2")}
            className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-amber-500/30 text-amber-400 hover:bg-amber-500/10 transition-colors">
            <Activity className="w-3 h-3" /> SpiderClaw Monitor
          </button>
        </div>
      </div>

      {/* CM vault link */}
      <div className="rounded-xl border border-border/60 bg-card/30 p-4 flex items-center gap-4">
        <Database className="w-8 h-8 text-foreground/20 flex-shrink-0" />
        <div className="flex-1">
          <div className="text-sm font-semibold text-foreground/80 mb-0.5">CM Vault — Full CMII-Aligned Configuration Management</div>
          <div className="text-xs text-foreground/45 leading-relaxed">
            The CM Vault implements a full configuration management system aligned to CMII (13 Principles), EIA-649C, ASME NQA-1 Req.3, and MIL-HDBK-61B. It manages baselines, revisions, change requests, branches, tags, and commits — exactly the CM process the DoD expects to see on any CMMC L2 assessment.
          </div>
        </div>
        <button onClick={() => navigate("/projects/1/cm-vault")}
          className="flex-shrink-0 flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-muted-foreground hover:border-white/25 hover:text-foreground/90 transition-colors">
          Open CM Vault <ArrowRight className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

// ── Tab 5: cATO & Certifications ──────────────────────────────────────────────
function CatoTab() {
  const [, navigate] = useLocation();

  const catoChain = [
    { tag:"ATOA-CR", name:"Assessment Package",       desc:"Full security assessment package meeting CA-2 requirements", status:"Active" },
    { tag:"ATOM-CR", name:"Continuous Monitoring",    desc:"NIST SP 800-137 ConMon plan — feeds on each assessment cycle", status:"Active" },
    { tag:"ATOR-CR", name:"Assessment Report",        desc:"POA&M auto-generated from findings; CA-6 reporting", status:"Active" },
    { tag:"ATOF-CR", name:"Findings Receipt",         desc:"Individual finding records with severity and remediation owner", status:"Active" },
    { tag:"ATOP-CR", name:"Planning Receipt",         desc:"Security authorization planning aligned to RMF Prepare step", status:"Active" },
    { tag:"ATOS-CR", name:"Authorization Scope",      desc:"CA-6 auth scope — what's in and out of scope, documented and signed", status:"Active" },
    { tag:"ATOV-CR", name:"Validation Receipt",       desc:"Assessment methodology validation — assessor independence documented", status:"Active" },
    { tag:"ATOC-CR", name:"Continuous Mon. Receipt",  desc:"Per-cycle continuous monitoring receipt feeding the living ATO", status:"Active" },
    { tag:"ATOI-CR", name:"Independence Receipt",     desc:"CA-8 penetration test independence — GPCybersecurity as external pen tester", status:"Active" },
  ];

  const certPaths = [
    { label:"CMMC Level 2",       score:"89%",  detail:"98/110 practices MET · SPRS –3 · C3PAO-ready package", path:"/cmmc-evidence",              color:"text-violet-400 border-violet-500/30" },
    { label:"FedRAMP Moderate",   score:"94%",  detail:"AC/AU/CA/CM/SC/SI/RA families · pre-authorization prep · cATO CA-2 wired", path:"/evidence-packages",         color:"text-sky-400 border-sky-500/30" },
    { label:"NERC CIP",           score:"90%",  detail:"CIP-002 through CIP-014 · OT/ICS posture · Pi mesh compliance", path:"/evidence-packages",         color:"text-amber-400 border-amber-500/30" },
    { label:"NRC 73.54",          score:"87%",  detail:"Cybersecurity plan · CDA protection · defense-in-depth", path:"/evidence-packages",         color:"text-orange-400 border-orange-500/30" },
    { label:"SOC 2",              score:"88%",  detail:"CC1/CC3/CC4/CC6/CC7/CC8/CC9 · VeriGate + CRTA as core evidence", path:"/evidence-packages",         color:"text-rose-400 border-rose-500/30" },
    { label:"NIST AI RMF",        score:"98%",  detail:"Govern/Measure/Manage/Map — VeriGate + Legal AI + pen test coverage", path:"/evidence-relay",            color:"text-cyan-400 border-cyan-500/30" },
    { label:"ARCS Pi Cert",       score:"100%", detail:"Per-node self-certification · hub aggregate · DARPA ARCOS-inspired", path:"/arc-certification",         color:"text-cyan-400 border-cyan-500/30" },
  ];

  return (
    <div className="space-y-6">
      <SectionHead icon={FileCheck2} label="Continuous ATO — 9-Receipt Chain" />

      {/* cATO receipts */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        {catoChain.map((r, i) => (
          <div key={r.tag} className="rounded-lg border border-border/60 bg-card/30 p-3">
            <div className="flex items-start justify-between gap-2 mb-1.5">
              <code className="text-[10px] font-mono text-cyan-300/80">{r.tag}</code>
              <span className="text-[9px] font-mono text-green-400 border border-green-500/30 bg-green-500/5 px-1 rounded">Active</span>
            </div>
            <div className="text-[11px] font-semibold text-foreground/80 mb-0.5">{r.name}</div>
            <div className="text-[10px] text-muted-foreground/80 leading-relaxed">{r.desc}</div>
          </div>
        ))}
      </div>

      {/* How cATO never expires */}
      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
        <div className="flex items-center gap-2 mb-2">
          <RefreshCw className="w-4 h-4 text-cyan-400" />
          <span className="text-sm font-semibold text-cyan-300">Why This Authorization Never Expires</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-[11px] text-foreground/55 leading-relaxed">
          <div><span className="font-semibold text-foreground/90">Continuous Assessment (ATOM-CR)</span> — SpiderClaw runs posture checks on every code deployment. Any drift fires a new assessment cycle.</div>
          <div><span className="font-semibold text-foreground/90">Living POA&M (ATOR-CR)</span> — KEV ingest auto-creates POA&M items for new CVEs. Gap closure triggers a new ATOR-CR.</div>
          <div><span className="font-semibold text-foreground/90">Rolling Pen Test (ATOI-CR)</span> — GPCybersecurity runs the 8-gate AI escape simulation monthly. Each run produces a new ATOI-CR refreshing the independence attestation.</div>
        </div>
      </div>

      {/* Certification paths */}
      <SectionHead icon={Globe} label="All Certification Automation Paths" count={certPaths.length} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
        {certPaths.map(c => (
          <button key={c.label} onClick={() => navigate(c.path)}
            className={`rounded-xl border ${c.color.split(" ")[1]} bg-card/30 p-4 text-left hover:bg-white/5 transition-colors group`}>
            <div className="flex items-start justify-between gap-1 mb-2">
              <div className={`text-sm font-semibold ${c.color.split(" ")[0]}`}>{c.label}</div>
              <div className={`text-xl font-bold font-mono ${c.color.split(" ")[0]}`}>{c.score}</div>
            </div>
            <div className="text-[10px] text-muted-foreground/80 leading-relaxed">{c.detail}</div>
            <div className={`flex items-center gap-1 mt-3 text-[10px] font-mono ${c.color.split(" ")[0]} opacity-0 group-hover:opacity-100 transition-opacity`}>
              View evidence <ArrowRight className="w-3 h-3" />
            </div>
          </button>
        ))}
      </div>

      {/* Quick actions */}
      <div className="flex flex-wrap gap-2 pt-2">
        <button onClick={() => navigate("/evidence-packages")}
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-muted-foreground hover:border-white/25 hover:text-foreground/90 transition-colors">
          <Download className="w-3 h-3" /> Download Packages
        </button>
        <button onClick={() => navigate("/evidence-relay")}
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-muted-foreground hover:border-white/25 hover:text-foreground/90 transition-colors">
          <ExternalLink className="w-3 h-3" /> Evidence Relay
        </button>
        <button onClick={() => { window.location.href = "/ai-governance-evidence/cmmc-monitor"; }}
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-muted-foreground hover:border-white/25 hover:text-foreground/90 transition-colors">
          <Activity className="w-3 h-3" /> CMMC Monitor
        </button>
        <button onClick={() => navigate("/spiderclaw-compliance-portal")}
          className="flex items-center gap-1.5 text-[10px] font-mono px-3 py-1.5 rounded border border-white/15 text-muted-foreground hover:border-white/25 hover:text-foreground/90 transition-colors">
          <Shield className="w-3 h-3" /> Compliance Portal
        </button>
      </div>
    </div>
  );
}

// ── Summary stats ─────────────────────────────────────────────────────────────
function SummaryStats() {
  const cmmc  = CMMC_L2_PRACTICES;
  const metCount  = cmmc.filter(p => p.status === "MET").length;
  const autoCount = AUTOMATION_PATHS.filter(p => p.status === "Active").length;
  const procCount = PROCESS_REGISTRY.length;
  const crossCount = CROSS_CONTROLS.length;
  const totalControls = cmmc.length + crossCount;
  const autoProcs = PROCESS_REGISTRY.filter(p => p.automated).length;

  return (
    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
      {[
        { label:"Controls Mapped",    value:`${totalControls}`,          color:"text-cyan-400"   },
        { label:"CMMC Practices MET", value:`${metCount}/110`,           color:"text-cyan-400"},
        { label:"Automation Pipelines",value:`${autoCount} active`,       color:"text-violet-400" },
        { label:"Processes Documented",value:`${procCount}`,              color:"text-amber-400"  },
        { label:"Automated Processes", value:`${autoProcs}/${procCount}`, color:"text-green-400"  },
        { label:"Frameworks Covered",  value:"7",                         color:"text-sky-400"    },
      ].map(s => (
        <div key={s.label} className="rounded-lg border border-border/60 bg-card/50 px-3 py-2.5 text-center">
          <div className={`text-lg font-bold font-mono ${s.color}`}>{s.value}</div>
          <div className="text-[9px] text-muted-foreground/60 uppercase tracking-wider mt-0.5">{s.label}</div>
        </div>
      ))}
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function EvidenceCollectionCenter() {
  return (
    <>
      <SiteMeta
        title="Evidence Collection Center — Guardian Posse™"
        description="The authoritative hub for all evidence collection — exact control-to-artifact mapping, 14 automated collection pipelines, say/do process registry, CM linkage, and continuous ATO."
      />
      <div className="min-h-screen bg-card text-foreground">
        <div className="max-w-7xl mx-auto px-4 py-8 space-y-6">

          <EvidenceIntakeActions />
          {/* Header */}
          <header className="space-y-2">
            <a href="/ai-governance-evidence/evidence-collection-center"
              className="inline-flex items-center gap-2 rounded border border-cyan-500/30 px-3 py-2 text-sm text-cyan-300"
              data-testid="cmmc-documentation-owner-link">
              <FileText className="h-4 w-4" /> CMMC documentation and saved evidence packages
            </a>
            <div className="flex items-center gap-3">
              <FileCheck2 className="w-5 h-5 text-cyan-400" />
              <h1 className="text-2xl font-cormorant font-semibold tracking-wide">Evidence Collection Center</h1>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded border border-cyan-500/30 text-cyan-400 bg-cyan-500/5">Second to None</span>
            </div>
            <p className="text-[10px] font-mono text-cyan-400/60 uppercase tracking-widest">
              Guardian Posse™ · Every control → one exact artifact · 14 automated pipelines · Say/Do verified
            </p>
            <p className="text-sm text-foreground/45 max-w-3xl leading-relaxed">
              Every claim is falsifiable. Every control maps to one exact evidence artifact. Every process has both a written procedure and an automated proof that we execute it. The CRTA chain seals every artifact with a tamper-evident receipt an auditor can independently verify.
            </p>
          </header>

          <NetworkNucleusEvidencePanel mode="evidence" />

          <SummaryStats />

          <Tabs defaultValue="workflow">
            <TabsList className="bg-muted/30 border border-border/60 flex flex-wrap h-auto gap-1 p-1">
              <TabsTrigger value="workflow"   className="text-[11px] data-[state=active]:bg-white/10"><Activity className="w-3 h-3 mr-1.5" />Evidence Flow</TabsTrigger>
              <TabsTrigger value="registry"   className="text-[11px] data-[state=active]:bg-white/10"><Database className="w-3 h-3 mr-1.5" />Control Registry</TabsTrigger>
              <TabsTrigger value="automation" className="text-[11px] data-[state=active]:bg-white/10"><Zap className="w-3 h-3 mr-1.5" />Automation Paths</TabsTrigger>
              <TabsTrigger value="process"    className="text-[11px] data-[state=active]:bg-white/10"><ClipboardList className="w-3 h-3 mr-1.5" />Process Map</TabsTrigger>
              <TabsTrigger value="cm"         className="text-[11px] data-[state=active]:bg-white/10"><Settings className="w-3 h-3 mr-1.5" />Config Mgmt</TabsTrigger>
              <TabsTrigger value="cato"       className="text-[11px] data-[state=active]:bg-white/10"><FileCheck2 className="w-3 h-3 mr-1.5" />cATO & Certs</TabsTrigger>
            </TabsList>

            <div className="mt-4">
              <TabsContent value="workflow">   <WorkflowTab />   </TabsContent>
              <TabsContent value="registry">   <RegistryTab />   </TabsContent>
              <TabsContent value="automation"> <AutomationTab /> </TabsContent>
              <TabsContent value="process">    <ProcessMapTab /></TabsContent>
              <TabsContent value="cm">         <ConfigMgmtTab /></TabsContent>
              <TabsContent value="cato">       <CatoTab />       </TabsContent>
            </div>
          </Tabs>

        </div>
      </div>
    </>
  );
}
