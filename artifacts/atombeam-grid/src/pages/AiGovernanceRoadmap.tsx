/**
 * /ai-governance-roadmap
 * Complete AI Governance Roadmap — L0 through L5
 * Guardian Posse, LLC
 * Supercharge-a-customer spec treatment.
 */
import { Link } from "wouter";
import { Shield, Brain, FileText, AlertTriangle, CheckCircle2, ChevronRight, Cpu, Scale, BookOpen, Lock } from "lucide-react";
import { AIGovAmbient } from "@/components/AIGovAmbient";

function Tag({ t }: { t: "BUILT" | "PROPOSED" | "MEASURED" | "SUBMITTED" }) {
  const s = {
    BUILT:     "border-emerald-500/50 text-emerald-400 bg-emerald-500/5",
    PROPOSED:  "border-sky-500/50 text-sky-400 bg-sky-500/5",
    MEASURED:  "border-primary/50 text-primary bg-primary/5",
    SUBMITTED: "border-amber-500/50 text-amber-400 bg-amber-500/5",
  }[t];
  return <span className={`text-[8px] font-mono font-bold border rounded px-1.5 py-0.5 ${s}`}>{t}</span>;
}

function Article({ n, title, icon, children, tag }: {
  n: string; title: string; icon?: React.ReactNode;
  children: React.ReactNode; tag?: "BUILT" | "PROPOSED" | "MEASURED" | "SUBMITTED"
}) {
  return (
    <article className="border-l-2 border-primary/30 pl-6 mb-14">
      <div className="flex items-center gap-3 mb-2">
        <span className="text-[10px] font-mono text-primary uppercase tracking-widest">{n}</span>
        {tag && <Tag t={tag} />}
      </div>
      <div className="flex items-center gap-2 mb-4">
        {icon && <span className="text-muted-foreground">{icon}</span>}
        <h2 className="font-serif text-xl font-bold">{title}</h2>
      </div>
      {children}
    </article>
  );
}

// ── Maturity levels ─────────────────────────────────────────────────────────
const LEVELS = [
  {
    level: "L0",
    label: "Unmanaged",
    color: "red",
    tagline: "AI deployed. Governance absent.",
    description: "AI systems are running in production with no documented policies, no access controls specific to AI components, no incident response plan, and no audit trail. The organization may not have a full inventory of which AI systems it operates or what data they were trained on.",
    symptoms: [
      "No AI system inventory or risk classification",
      "No policy governing acceptable AI use or prohibited applications",
      "AI inference results are not logged or are logged in mutable systems",
      "No defined process for AI-related incident detection or response",
      "Training data provenance is unknown or undocumented",
    ],
    regulatoryGap: [
      { framework: "NIST AI RMF", gap: "GOVERN function: no accountability structure, no policies, no risk tolerance defined" },
      { framework: "EU AI Act", gap: "Art. 9 (risk mgmt), Art. 13 (transparency), Art. 17 (quality mgmt) all unmet for high-risk AI" },
      { framework: "DoD AI Principles", gap: "Responsible AI principles (Responsible/Equitable/Traceable/Reliable/Governable) not operationalized" },
      { framework: "CMMC L1", gap: "AC.1.001 access control to AI components — absent" },
    ],
    gpCapabilities: [],
    nextStep: "Build an AI system inventory, define acceptable use policy, and establish a baseline access control structure for all AI components.",
  },
  {
    level: "L1",
    label: "Acknowledged",
    color: "orange",
    tagline: "Policies written. Nothing enforced.",
    description: "The organization has produced AI governance documentation: an acceptable use policy, an AI risk framework, possibly an AI ethics statement. These documents exist in SharePoint or a GRC tool. They are not technically enforced and produce no evidence of compliance. The gap between policy and practice is invisible to the organization and visible to every auditor.",
    symptoms: [
      "AI governance policy exists but has no technical enforcement mechanism",
      "AI system inventory exists as a spreadsheet — not validated against reality",
      "Risk assessments are conducted annually on paper — not continuously",
      "'Approved AI systems' list is advisory, not enforced at deployment",
      "No tamper-evident evidence that policies were followed in any given period",
    ],
    regulatoryGap: [
      { framework: "NIST AI RMF", gap: "MAP function incomplete: risk categorization exists but is not continuously updated; MEASURE function absent" },
      { framework: "EU AI Act", gap: "Art. 9 risk management system: 'implemented and documented' requires ongoing operational evidence, not a one-time document" },
      { framework: "ISO/IEC 42001", gap: "Clause 9.1 (monitoring/measurement): performance evaluation requires evidence of continuous monitoring" },
      { framework: "SOC 2 AI Trust", gap: "CC7 (System Operations): continuous monitoring evidence — a policy document is not evidence of operation" },
    ],
    gpCapabilities: [],
    nextStep: "Close the enforcement gap. Every AI governance control that exists on paper needs a technical mechanism that proves it was applied — with a timestamp that cannot be altered after the fact.",
  },
  {
    level: "L2",
    label: "Controlled",
    color: "yellow",
    tagline: "Operational controls in place. Evidence still mutable.",
    description: "The organization has implemented technical controls: access controls on AI systems, change management for model deployments, incident response procedures, and audit logging. The controls operate. The weakness: every audit record is in a mutable system. A SIEM log, a ServiceNow ticket, a Jira change record — all can be edited after the fact. Auditors and regulators cannot distinguish between contemporaneous evidence and reconstructed evidence.",
    symptoms: [
      "AI system access is controlled via IAM — but provisioning records can be edited",
      "Model deployments go through change management — but approval timestamps are in mutable fields",
      "AI incidents are logged — but the incident record can be updated to shift the discovery timestamp",
      "Training data is documented — but the documentation can be altered retroactively",
      "Audit logs exist but are not cryptographically bound",
    ],
    regulatoryGap: [
      { framework: "NIST AI RMF", gap: "MEASURE function: AI system properties must be measurable and the measurement must be trustworthy — mutable logs are not trustworthy measurements" },
      { framework: "EU AI Act Art. 12", gap: "Logging capability: 'automatically generated logs' must be accurate for the period under review — retro-editable logs are not compliant" },
      { framework: "NIST SP 800-53r5 AU-9", gap: "Protection of audit information: logs must be protected against modification — a SIEM with admin edit access fails this control" },
      { framework: "DFARS 252.204-7012", gap: "72-hour incident reporting: the 'discovery time' in mutable log cannot be proven — DCSA will challenge it" },
    ],
    gpCapabilities: [
      { label: "FAM-IT IAM-CR — Access provisioning receipt", href: "/it-ot-bridge", tag: "BUILT" as const },
      { label: "FAM-CM CHG-CR / CAB-CR — Change authorization chain", href: "/config-mgmt-evidence", tag: "BUILT" as const },
      { label: "FAM-IR INC-CR / CTN-CR / EVD-CR — Incident lifecycle chain", href: "/incident-response-evidence", tag: "BUILT" as const },
      { label: "FAM-AU UPD-CR / VAL-CR — Audit continuity receipts", href: "/autonomous-update", tag: "BUILT" as const },
    ],
    nextStep: "Replace mutable audit records with HMAC-SHA-384 receipts. The receipt is issued at the moment the event occurs — not entered into a system later. Altering a receipt breaks every subsequent tag in the chain.",
  },
  {
    level: "L3",
    label: "Evidence-Based",
    color: "primary",
    tagline: "Tamper-evident receipts across the full AI lifecycle.",
    description: "Every significant AI governance event produces a cryptographically bound receipt: inference decisions, training data snapshots, model deployment authorizations, drift detection events, incident detections, and containment actions. No receipt can be altered without breaking the chain. An auditor verifying the evidence does not need to trust the organization's testimony — the math proves the timeline.",
    symptoms: [
      "AI inference decisions produce HMAC-bound CRTA receipts — auditable at any point",
      "Training data snapshots are committed with content hashes at ingestion",
      "Model deployments require CAB-CR authorization before deployment — post-hoc approval is impossible",
      "Drift detection events produce chained receipts with z-score bindings",
      "Every AI incident detection timestamp is cryptographically committed at detection time",
    ],
    regulatoryGap: [
      { framework: "NIST AI RMF MEASURE", gap: "Substantially closed: AI system properties are measured with tamper-evident evidence. Remaining gap: fielded uncertainty quantification requires operational data" },
      { framework: "EU AI Act Art. 9/12/13", gap: "Risk management, logging, and transparency obligations are substantially met for documented AI components. Gap: full EU AI Act conformity assessment for high-risk AI remains a proposed engagement" },
      { framework: "NIST SP 800-53r5", gap: "AU-9, AC-2, CM-3, IR-5 substantially closed by receipt chains. Remaining gap: cryptographic module validation (FIPS 140-3) for classified systems" },
      { framework: "DoD AI Principles", gap: "Traceable: met. Governable: met. Remaining gaps: Responsible (bias/fairness assessment) and Equitable (disparate impact measurement) require operational data" },
    ],
    gpCapabilities: [
      { label: "AI Inference Governance — CRTA chain on every inference", href: "/ai-governance-chain", tag: "BUILT" as const },
      { label: "AI Governance Evidence — Full evidence family", href: "/ai-governance-evidence", tag: "BUILT" as const },
      { label: "Training Data Provenance — Content hash at ingestion", href: "/training-data-chain", tag: "BUILT" as const },
      { label: "Model Drift Surveillance — z-score drift receipts", href: "/model-drift-chain", tag: "BUILT" as const },
      { label: "AI Incident Reporting — 72-hour clock anchored at detection", href: "/ai-incident-chain", tag: "BUILT" as const },
      { label: "AI Explainability & Contestation — Explanation hash chain", href: "/ai-explainability-chain", tag: "BUILT" as const },
      { label: "AI Procurement Audit — Vendor AI receipt chain", href: "/ai-procurement-chain", tag: "BUILT" as const },
      { label: "Law & Compliance Bridge — SOC II + DFARS + JAG mapping", href: "/law-compliance-bridge", tag: "BUILT" as const },
    ],
    nextStep: "Move from evidence of compliance to proof of system properties. The next level proves — mathematically — that the AI system's cryptographic chain cannot be forged, that the compression/inference algorithm has bounded behavior, and that the governance chain is sound.",
  },
  {
    level: "L4",
    label: "Formally Assured",
    color: "violet",
    tagline: "Mathematical proofs underpin the evidence chain.",
    description: "Core AI system properties are not just claimed — they are machine-checked. Isabelle/HOL formal proofs cover the cryptographic chain's soundness (VTS theorem), the codec's lossless/bounded-loss properties, the HNDL (harvest-now-decrypt-later) resistance, and the M2 corollary. Z3 SMT checks the Trust Monoid arithmetic core. Post-quantum cryptographic primitives (ML-DSA-65, CNSA 2.0) are instrumented with algorithm manifest receipts. The formal proofs are the Daubert foundation for expert testimony and the EU AI Act technical documentation anchor.",
    symptoms: [
      "Core chain properties are machine-checked — not just tested",
      "Post-quantum transition receipts document algorithm migrations with timestamps",
      "Expert witnesses can point to peer-checkable Isabelle/HOL source, not just vendor claims",
      "FIPS 140-3 posture is honestly mapped — gaps are documented and have closure plans",
      "Formal proof gaps (Leap A / Leap B) are explicitly marked sorry — not overclaimed",
    ],
    regulatoryGap: [
      { framework: "NIST AI RMF MEASURE 2.5", gap: "AI system properties characterized: substantially met by formal proofs for the codec chain. Remaining gap: operational uncertainty quantification" },
      { framework: "NSA CNSA 2.0", gap: "PQC transition instrumented with ALG-CR receipts. Gap: production HSM integration (FIPS 140-3 CMVP module) for NSS systems" },
      { framework: "DoD AI Principles — Reliable", gap: "Formally proved reliability properties for the core chain. Remaining: fielded reliability on real operational data" },
      { framework: "EU AI Act Art. 15 (Accuracy)", gap: "Bounded-accuracy properties proved for the codec chain. Gap: third-party conformity assessment for high-risk AI classification" },
    ],
    gpCapabilities: [
      { label: "AI Governance Kernel — Formal proof anchors", href: "/ai-governance-kernel", tag: "BUILT" as const },
      { label: "AI Inference CRTA Bridge — Formal inference provenance", href: "/inference-crta", tag: "BUILT" as const },
      { label: "PQC Algorithm Manifest — CNSA 2.0 transition receipts", href: "/pqc-manifest", tag: "BUILT" as const },
      { label: "PQC Migration Evidence — KRT/EPO/ALG/PQV chain", href: "/pqc-migration-evidence", tag: "BUILT" as const },
      { label: "FIPS 140-3 Readiness — Honest gap map with closure path", href: "/fips-readiness", tag: "BUILT" as const },
      { label: "SBIR Capability — Formal proofs as DoD evidence", href: "/sbir-capability", tag: "BUILT" as const },
    ],
    nextStep: "Close the remaining research frontiers (Leap A/B) and the FIPS 140-3 CMVP module gap. Achieve L5 by connecting the formal evidence chain all the way from training data ingestion through to legal review of AI-generated output.",
  },
  {
    level: "L5",
    label: "End-to-End Provenance",
    color: "emerald",
    tagline: "From training data to legal review — a single verifiable chain.",
    description: "The complete AI governance posture: training data is hash-anchored at ingestion; inference decisions produce CRTA receipts; VeriGate proves media evidence has not been altered; Verified Legal AI answers the legal questions about that evidence with regulatory evidence bundles (ABA, NIST AI RMF, EU AI Act) bound into every run. The chain runs from the moment training data is ingested to the moment a court or regulator reviews an AI-generated output. No link in the chain is mutable. This is the posture Guardian Posse has built.",
    symptoms: [
      "Training data ingestion: content hash committed at arrival",
      "Inference: every AI decision produces a CRTA receipt chained to prior decisions",
      "Media evidence: VeriGate 5-family chain proves video/image unaltered since capture",
      "Legal research: Verified Legal AI bundles ABA + NIST AI RMF + EU AI Act evidence per run",
      "Audit: every compliance event across every layer has a tamper-evident receipt",
      "Formal proofs: core chain properties machine-checked in Isabelle/HOL and Z3 SMT",
      "Post-quantum: CNSA 2.0 migration instrumented with algorithm manifest receipts",
    ],
    regulatoryGap: [
      { framework: "NIST AI RMF", gap: "GOVERN + MAP + MEASURE: substantially met. MANAGE: operational — depends on incident response maturity in deployment" },
      { framework: "EU AI Act", gap: "Technical documentation (Art. 11), logging (Art. 12), transparency (Art. 13), risk management (Art. 9): substantially met for documented components. Third-party conformity assessment: proposed" },
      { framework: "DoD AI Principles", gap: "Responsible/Equitable/Traceable/Reliable/Governable: Traceable + Governable + Reliable substantially met. Responsible/Equitable require operational bias assessment data" },
      { framework: "FIPS 140-3 NSS", gap: "Algorithm and KDF: closed. CMVP module and ATO: open — requires HSM deployment and ISSM review for classified systems" },
    ],
    gpCapabilities: [
      { label: "AI Governance — Full inference chain", href: "/ai-governance-chain", tag: "BUILT" as const },
      { label: "VeriGate Law Enforcement — Video evidence chain", href: "/verigate-law-enforcement", tag: "BUILT" as const },
      { label: "Verified Legal AI — Regulatory evidence per run", href: "/", tag: "BUILT" as const },
      { label: "Law & Compliance Bridge — SOC II + JAG + Attorney mapping", href: "/law-compliance-bridge", tag: "BUILT" as const },
      { label: "NeurPac × Nucleus Operational Evidence — Runtime chain receipts", href: "/neurpac-operational", tag: "BUILT" as const },
      { label: "NeurPac × Nucleus Deployment Evidence — Deployment chain receipts", href: "/neurpac-deployment", tag: "BUILT" as const },
      { label: "VCG Trade Governance — Cross-domain chain bridge", href: "/vcg-integration", tag: "BUILT" as const },
    ],
    nextStep: "This is the destination. Maintain it by running proofs:check and verifier-integrity on every build, keeping the offline verifier drift-locked, and running the legal-verify stability scan on a 24-hour cycle.",
  },
];

// ── Framework alignment ─────────────────────────────────────────────────────
const FRAMEWORKS = [
  {
    name: "NIST AI RMF",
    ref: "NIST AI 100-1 (2023)",
    functions: [
      { fn: "GOVERN", l: "L1", desc: "Accountability, policies, risk tolerance, organizational roles" },
      { fn: "MAP", l: "L2", desc: "AI system categorization, risk identification, context setting" },
      { fn: "MEASURE", l: "L3", desc: "Quantitative assessment of AI system properties — requires tamper-evident evidence" },
      { fn: "MANAGE", l: "L3–L4", desc: "Implement controls, respond to incidents, allocate resources to identified risks" },
    ],
  },
  {
    name: "EU AI Act",
    ref: "Regulation (EU) 2024/1689",
    functions: [
      { fn: "Art. 9 — Risk Management System", l: "L2", desc: "Ongoing operational evidence required — not a one-time document" },
      { fn: "Art. 11 — Technical Documentation", l: "L3", desc: "Training data, architecture, performance — must be current and verifiable" },
      { fn: "Art. 12 — Record-Keeping", l: "L3", desc: "Automatically generated logs must be accurate — tamper-evident binding required" },
      { fn: "Art. 13 — Transparency", l: "L3", desc: "Inference decisions must be explainable and logged with integrity" },
      { fn: "Art. 15 — Accuracy/Robustness", l: "L4", desc: "Formally proved bounded properties for core AI system behavior" },
    ],
  },
  {
    name: "DoD AI Principles",
    ref: "DoD AI Principles (2019) + AI Adoption Strategy (2022)",
    functions: [
      { fn: "Responsible", l: "L2", desc: "Humans are accountable for AI outcomes — requires access controls and audit trails" },
      { fn: "Equitable", l: "L3", desc: "Bias/fairness assessment with tamper-evident measurement records" },
      { fn: "Traceable", l: "L3", desc: "AI systems are auditable — CRTA chain on every inference decision" },
      { fn: "Reliable", l: "L4", desc: "AI system performance within specifications — formally proved bounded properties" },
      { fn: "Governable", l: "L3", desc: "AI systems can be deactivated — deactivation events produce chained receipts" },
    ],
  },
  {
    name: "ISO/IEC 42001",
    ref: "ISO/IEC 42001:2023 — AI Management Systems",
    functions: [
      { fn: "Clause 6 — Planning", l: "L1", desc: "AI risk and opportunity identification, policy objectives" },
      { fn: "Clause 8 — Operation", l: "L2", desc: "Operational planning, change management, supplier management" },
      { fn: "Clause 9 — Performance Evaluation", l: "L3", desc: "Monitoring, measurement, internal audit — requires tamper-evident evidence" },
      { fn: "Clause 10 — Improvement", l: "L3", desc: "Corrective action with documented evidence — receipt-chained incident response" },
    ],
  },
];

// ── Implementation path ─────────────────────────────────────────────────────
const IMPLEMENTATION_STEPS = [
  { phase: "Week 1–2", title: "Inventory & Classify", detail: "Document every AI system in operation: what it does, what data it uses, who has access, what decisions it affects. Classify each by EU AI Act risk tier and NIST AI RMF impact. This is the MAP foundation.", level: "L0→L1" },
  { phase: "Week 3–4", title: "Policy & Accountability", detail: "Assign an AI system owner for each classified system. Define acceptable use, prohibited use, and escalation paths. Publish. This is the GOVERN foundation — without ownership, nothing else holds.", level: "L1" },
  { phase: "Month 2", title: "Operational Controls", detail: "Implement IAM controls for AI component access, change management for model deployments (no deployment without a CAB record), and a defined incident response procedure. These are L2 controls — they produce mutable evidence, but they enforce the policy.", level: "L1→L2" },
  { phase: "Month 3", title: "Receipt Infrastructure", detail: "Deploy the PCM receipt engine alongside your existing controls. Issue IAM-CR on every access provisioning event, CHG-CR on every model deployment authorization, INC-CR on every incident detection. Run in parallel with existing systems for 30 days. Compare the evidence quality.", level: "L2→L3" },
  { phase: "Month 4–5", title: "AI-Specific Evidence Chain", detail: "Wire inference CRTA receipts into your AI inference pipeline. Deploy training data content hashing at ingestion. Activate drift surveillance receipts. Issue explainability receipts for high-risk AI decisions. This is full L3.", level: "L3" },
  { phase: "Month 6", title: "Formal Assurance Layer", detail: "Run the formal proof suite (proofs:check) against your deployment. Map your AI system properties to the Isabelle/HOL theorem set. Instrument PQC transition with algorithm manifest receipts. This is L4 — mathematical proof underpins the evidence chain.", level: "L3→L4" },
  { phase: "Ongoing", title: "Legal & Regulatory Integration", detail: "Connect VeriGate to any media evidence pipeline. Wire Verified Legal AI into your legal review workflow. Run SOC II audit evidence exports from the receipt chain. Maintain: proofs:check on every build, verifier-integrity daily, legal-verify stability scan on 24h cycle.", level: "L4→L5" },
];

const LEVEL_COLORS: Record<string, string> = {
  red: "border-red-500/50 bg-red-500/5 text-red-400",
  orange: "border-orange-500/50 bg-orange-500/5 text-orange-400",
  yellow: "border-yellow-500/30 bg-yellow-500/5 text-yellow-400",
  primary: "border-primary/30 bg-primary/5 text-primary",
  violet: "border-violet-500/50 bg-violet-500/5 text-violet-400",
  emerald: "border-emerald-500/50 bg-emerald-500/5 text-emerald-400",
};

export default function AiGovernanceRoadmap() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10">
        <div className="pcm-header-bg" aria-hidden="true" />
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-muted-foreground">COMPLETE AI GOVERNANCE ROADMAP · GUARDIAN POSSE, LLC</span>
          <div className="flex items-center gap-4">
            <Link href="/ai-governance-kernel" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Governance Kernel →</Link>
            <Link href="/ai-governance-evidence" className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground hover:text-primary transition-colors">Evidence Stack →</Link>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-4xl">

        {/* Masthead */}
        <div className="border border-border/60 p-6 mb-14">
          <div className="text-[9px] font-mono uppercase tracking-[0.25em] text-muted-foreground mb-1">Guardian Posse, LLC · AI Governance Division</div>
          <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground mb-3">Unclassified · For AI Compliance Officers / GRC Teams / Legal Counsel</div>
          <h1 className="font-serif text-3xl font-bold mb-1">Complete AI Governance Roadmap</h1>
          <p className="text-muted-foreground text-sm font-serif italic mb-4">
            A Six-Level Maturity Model — From Unmanaged AI to End-to-End Provenance
          </p>
          <div className="flex flex-wrap gap-6 text-[9px] font-mono text-muted-foreground border-t border-border/40 pt-3">
            <span>DOC: GP-AI-ROAD-001</span><span>REV: A</span><span>ISSUED: 2026</span>
            <span className="text-emerald-400 font-bold">STATUS: BUILT — THIS IS THE POSTURE GUARDIAN POSSE HAS ACHIEVED</span>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground mt-3 leading-relaxed">
            This roadmap maps the full AI governance maturity journey against NIST AI RMF, EU AI Act, DoD AI Principles, and ISO/IEC 42001. Every capability listed is tagged Built (runs today) or Proposed (design-complete, pending deployment engagement). Regulatory gap assessments are current as of 2026 and may require revision as standards evolve. Nothing in this document constitutes legal advice.
          </p>
        </div>

        {/* Maturity ladder overview */}
        <div className="mb-14">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">Maturity Ladder — Where Are You Today?</div>
          <div className="space-y-1">
            {LEVELS.map((l, i) => {
              const colorClass = LEVEL_COLORS[l.color];
              const border = colorClass.split(" ")[0];
              const bg = colorClass.split(" ")[1];
              const text = colorClass.split(" ")[2];
              return (
                <div key={l.level} className={`border ${border} ${bg} rounded p-4 flex items-start gap-4`}>
                  <div className={`text-xl font-mono font-black ${text} shrink-0 w-8`}>{l.level}</div>
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-1">
                      <span className={`text-[11px] font-mono font-bold ${text}`}>{l.label}</span>
                      <span className="text-[10px] font-mono text-muted-foreground italic">{l.tagline}</span>
                    </div>
                    {l.gpCapabilities.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-1">
                        {l.gpCapabilities.slice(0, 3).map(c => (
                          <Link key={c.href} href={c.href} className="text-[8px] font-mono border border-border/40 text-muted-foreground hover:text-primary hover:border-primary/40 rounded px-1.5 py-0.5 transition-colors">{c.label.split("—")[0].trim()} →</Link>
                        ))}
                        {l.gpCapabilities.length > 3 && <span className="text-[8px] font-mono text-muted-foreground">+{l.gpCapabilities.length - 3} more</span>}
                      </div>
                    )}
                  </div>
                  {i === 5 && <span className="text-[8px] font-mono border border-emerald-500/40 text-emerald-400 rounded px-1.5 py-0.5 shrink-0">GP POSTURE</span>}
                </div>
              );
            })}
          </div>
        </div>

        {/* Detailed level sections */}
        <Article n="§1" title="Maturity Level Detail — L0 through L5" icon={<Brain className="w-5 h-5" />}>
          <div className="space-y-8">
            {LEVELS.map(l => {
              const colorClass = LEVEL_COLORS[l.color];
              const border = colorClass.split(" ")[0];
              const bg = colorClass.split(" ")[1];
              const text = colorClass.split(" ")[2];
              return (
                <div key={l.level} className={`border ${border} rounded overflow-hidden`}>
                  {/* Level header */}
                  <div className={`px-5 py-3 ${bg} border-b ${border} flex items-center justify-between`}>
                    <div className="flex items-center gap-3">
                      <span className={`text-xl font-mono font-black ${text}`}>{l.level}</span>
                      <span className={`text-[13px] font-mono font-bold ${text}`}>{l.label}</span>
                      <span className="text-[10px] font-mono text-muted-foreground italic">{l.tagline}</span>
                    </div>
                    {l.level === "L5" && <span className="text-[8px] font-mono border border-emerald-500/40 text-emerald-400 rounded px-1.5 py-0.5">GP CURRENT POSTURE</span>}
                  </div>

                  <div className="p-5 space-y-5">
                    {/* Description */}
                    <p className="text-sm text-muted-foreground leading-relaxed">{l.description}</p>

                    {/* Symptoms */}
                    <div>
                      <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-2">
                        {l.level <= "L2" ? "Diagnostic indicators (you are here if…)" : "What this level looks like in practice"}
                      </div>
                      <div className="space-y-1">
                        {l.symptoms.map(s => (
                          <div key={s} className="text-[10px] font-mono text-muted-foreground flex items-start gap-2">
                            <span className={`${text} shrink-0 mt-0.5`}>{l.level <= "L2" ? "⚠" : "✓"}</span>{s}
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Regulatory gap */}
                    <div>
                      <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Regulatory gap at this level</div>
                      <div className="space-y-1.5">
                        {l.regulatoryGap.map(g => (
                          <div key={g.framework} className="flex gap-2 text-[10px] font-mono">
                            <span className={`${text} shrink-0 min-w-[140px]`}>{g.framework}</span>
                            <span className="text-muted-foreground">{g.gap}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* GP capabilities */}
                    {l.gpCapabilities.length > 0 && (
                      <div>
                        <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mb-2">Guardian Posse capabilities at this level</div>
                        <div className="flex flex-wrap gap-1.5">
                          {l.gpCapabilities.map(c => (
                            <Link key={c.href} href={c.href} className="text-[9px] font-mono border border-emerald-500/50 text-emerald-400/80 hover:border-emerald-500/60 hover:text-emerald-300 rounded px-2 py-1 transition-colors">
                              {c.label} →
                            </Link>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Next step */}
                    {l.level !== "L5" && (
                      <div className={`border-l-2 ${border} pl-4`}>
                        <div className="text-[8px] font-mono uppercase tracking-widest text-muted-foreground mb-1">To advance to the next level</div>
                        <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{l.nextStep}</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Article>

        {/* Framework alignment */}
        <Article n="§2" title="Framework Alignment — When Each Standard Kicks In" icon={<Scale className="w-5 h-5" />} tag="BUILT">
          <p className="text-[10px] font-mono text-muted-foreground mb-6 leading-relaxed">
            The maturity levels map cleanly to the functional requirements of each major AI governance framework. Use this table to identify which framework obligations you are meeting at each level — and which you are not.
          </p>
          <div className="space-y-6">
            {FRAMEWORKS.map(fw => (
              <div key={fw.name} className="border border-border/60 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-border/60 bg-primary/5">
                  <div className="text-[11px] font-mono font-bold text-primary">{fw.name}</div>
                  <div className="text-[8px] font-mono text-muted-foreground">{fw.ref}</div>
                </div>
                <div className="divide-y divide-border/40">
                  {fw.functions.map(f => (
                    <div key={f.fn} className="px-4 py-2.5 flex items-start gap-4">
                      <div className="shrink-0 w-44">
                        <div className="text-[9px] font-mono font-bold text-foreground">{f.fn}</div>
                        <span className="text-[8px] font-mono border border-primary/30 text-primary rounded px-1 py-0.5">{f.l}</span>
                      </div>
                      <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{f.desc}</p>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* GP end-to-end stack */}
        <Article n="§3" title="The Guardian Posse End-to-End Stack" icon={<Shield className="w-5 h-5" />} tag="BUILT">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            This is the complete AI governance architecture Guardian Posse has built. Every layer is wired to the next. No link in the chain is mutable. The chain runs from training data ingestion to legal review of AI-generated output.
          </p>
          <div className="space-y-1">
            {[
              { layer: "Training Data", label: "Content hash committed at ingestion — FAM-SC SBM-CR", href: "/supply-chain-evidence", level: "L3" },
              { layer: "Deployment Authorization", label: "CAB-CR pre-authorizes every model deployment — FAM-CM", href: "/config-mgmt-evidence", level: "L3" },
              { layer: "Inference", label: "CRTA receipt on every AI inference decision — AI Governance Chain", href: "/ai-governance-chain", level: "L3" },
              { layer: "Drift Surveillance", label: "z-score drift detection with HMAC-bound receipts — Model Drift Chain", href: "/model-drift-chain", level: "L3" },
              { layer: "Explainability", label: "Explanation hash chained to inference receipt — AI Explainability Chain", href: "/ai-explainability-chain", level: "L3" },
              { layer: "Incident Response", label: "INC-CR at detection, CTN-CR at containment, RCA-CR at root cause — FAM-IR", href: "/incident-response-evidence", level: "L3" },
              { layer: "Procurement Audit", label: "Vendor AI receipt chain — AI Procurement Audit", href: "/ai-procurement-chain", level: "L3" },
              { layer: "Media Evidence", label: "VeriGate 5-family chain proves video/image unaltered — GP-#01/#02/#28", href: "/verigate-law-enforcement", level: "L3" },
              { layer: "Formal Proofs", label: "Isabelle/HOL: VTS/lossless/HNDL/M2 · Z3 SMT: Trust Monoid arithmetic — AI Governance Kernel", href: "/ai-governance-kernel", level: "L4" },
              { layer: "Post-Quantum", label: "ML-DSA-65 structural proxy + ALG-CR algorithm manifest receipts — PQC Migration", href: "/pqc-migration-evidence", level: "L4" },
              { layer: "Legal Research", label: "Verified Legal AI: ABA + NIST AI RMF + EU AI Act bundle per run", href: "/law-compliance-bridge", level: "L5" },
            ].map((l, i, arr) => (
              <div key={l.layer} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className={`w-6 h-6 rounded-full flex items-center justify-center text-[8px] font-mono font-bold shrink-0
                    ${l.level === "L3" ? "bg-primary/20 text-primary" : l.level === "L4" ? "bg-violet-500/20 text-violet-400" : "bg-emerald-500/20 text-emerald-400"}`}>
                    {l.level}
                  </div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className="flex-1 border border-border/60 rounded p-3 mb-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[9px] font-mono font-bold text-foreground">{l.layer}</span>
                    <Link href={l.href} className="text-[8px] font-mono text-primary hover:underline shrink-0">view →</Link>
                  </div>
                  <p className="text-[9px] font-mono text-muted-foreground mt-0.5">{l.label}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* Implementation path */}
        <Article n="§4" title="Implementation Path — Week-by-Week" icon={<FileText className="w-5 h-5" />} tag="PROPOSED">
          <p className="text-sm text-muted-foreground leading-relaxed mb-6">
            Most organizations can move from L0 to L3 in six months with focused effort. L4 and L5 require additional investment in formal methods and legal integration. The path below assumes a team with one dedicated AI governance lead and access to the engineering team that operates the AI systems.
          </p>
          <div className="space-y-1">
            {IMPLEMENTATION_STEPS.map((s, i, arr) => (
              <div key={s.phase} className="flex gap-3 items-stretch">
                <div className="flex flex-col items-center w-6 shrink-0">
                  <div className="w-6 h-6 rounded-full flex items-center justify-center text-[7px] font-mono font-bold bg-primary/10 text-primary shrink-0">{i + 1}</div>
                  {i < arr.length - 1 && <div className="w-px flex-1 bg-border/40 my-0.5" />}
                </div>
                <div className="flex-1 border border-border/60 rounded p-3 mb-0.5">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <div>
                      <span className="text-[10px] font-mono font-bold text-foreground">{s.title}</span>
                      <span className="text-[8px] font-mono text-muted-foreground ml-2">{s.phase}</span>
                    </div>
                    <span className="text-[8px] font-mono border border-primary/30 text-primary rounded px-1.5 py-0.5 shrink-0">{s.level}</span>
                  </div>
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{s.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* Where most orgs fail */}
        <Article n="§5" title="Where Most Organizations Stall — and Why" icon={<AlertTriangle className="w-5 h-5" />}>
          <div className="space-y-3">
            {[
              {
                trap: "The L1 Plateau — Policy without enforcement",
                desc: "Organizations spend months writing AI governance policies, ethics statements, and acceptable use frameworks. Then they stop. The documentation is real; the governance is not. Auditors find this immediately: 'Show me the evidence that your policies were followed in the last six months.' A policy document is not evidence.",
                fix: "The fix is not more policy — it is one technical control that produces tamper-evident evidence. Start with IAM-CR on AI system access. One receipt per access grant. That is the first step from L1 to L2.",
              },
              {
                trap: "The L2 Trap — Mutable logs that feel like evidence",
                desc: "Organizations implement SIEM logging, ITSM change records, and incident ticketing for their AI systems. These feel like governance. The problem: every record can be edited by an admin. When an incident occurs and the organization needs to prove 'we detected this on Tuesday, not Friday,' a mutable log cannot prove it. Regulators and opposing counsel know this.",
                fix: "The fix is a HMAC-SHA-384 receipt issued at the moment of the event. INC-CR at incident detection. CHG-CR at change request submission. CAB-CR at change approval — before deployment. The timestamp is inside the HMAC input. It cannot be moved.",
              },
              {
                trap: "The AI-specific gap — Generic GRC tools applied to AI systems",
                desc: "Most GRC tools were designed for IT systems, not AI systems. They capture whether a control exists — not whether the AI inference pipeline is actually operating within approved parameters, whether training data was sourced from approved datasets, or whether model drift has exceeded the approved threshold. These are AI-specific governance events that generic GRC tools do not address.",
                fix: "FAM-AI evidence families: inference CRTA, training data provenance, drift surveillance receipts. Each is specific to AI governance events — not retrofitted from IT GRC.",
              },
              {
                trap: "The provenance gap — 'What training data was used?'",
                desc: "EU AI Act Article 10 (training data) and NIST AI RMF MAP 1.5 (data provenance) both require knowing what data was used to train the system. Most organizations cannot answer this question with proof — only testimony. 'We believe it was trained on X.' A regulator or opposing counsel can ask: 'Prove it.' Without a content hash committed at ingestion, there is no proof.",
                fix: "Hash the training data at ingestion. Commit the hash in a FAM-SC SBM-CR receipt chained to the model deployment record. The data provenance question now has a mathematical answer.",
              },
            ].map(t => (
              <div key={t.trap} className="border border-orange-500/40 bg-orange-500/5 rounded overflow-hidden">
                <div className="px-4 py-2.5 border-b border-orange-500/40">
                  <div className="text-[10px] font-mono font-bold text-orange-400">{t.trap}</div>
                </div>
                <div className="p-4 space-y-2">
                  <p className="text-[10px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                  <div className="border-l-2 border-emerald-500/50 pl-3">
                    <p className="text-[10px] font-mono text-emerald-400/80 leading-relaxed">{t.fix}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* CTA */}
        <div className="border border-primary/40 bg-primary/5 p-6 mb-10">
          <div className="font-serif text-lg font-bold mb-2">Start with a governance gap assessment</div>
          <p className="text-[10px] font-mono text-muted-foreground mb-5">We map your current AI systems against the L0–L5 maturity model, identify your specific regulatory gaps (NIST AI RMF / EU AI Act / DoD AI Principles), and scope a 90-day path from where you are to L3. No commitment required for the assessment.</p>
          <div className="flex flex-wrap gap-3">
            <a href="mailto:kojie@kojie.works" className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors shadow-[0_0_20px_rgba(212,255,0,0.15)] hover:shadow-[0_0_35px_rgba(212,255,0,0.25)]">Request Gap Assessment</a>
            <Link href="/ai-governance-chain" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Live Governance Demo →</Link>
            <Link href="/ai-governance-kernel" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Formal Proof Kernel →</Link>
            <Link href="/law-compliance-bridge" className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">Law & Compliance Bridge →</Link>
          </div>
        </div>

        {/* Attestation */}
        <div className="border-t border-border/40 pt-6 text-[9px] font-mono text-muted-foreground space-y-1">
          <div>Guardian Posse, LLC · GP-AI-ROAD-001 Rev A · 2026</div>
          <div>All Guardian Posse capabilities tagged BUILT run today and can be demonstrated live. Implementation path timelines are estimates — actual progress depends on team capacity, existing infrastructure, and organizational complexity.</div>
          <div>Regulatory gap assessments reflect NIST AI 100-1 (2023), EU Regulation 2024/1689, DoD AI Principles (2019/2022), and ISO/IEC 42001:2023 as of July 2026. Standards evolve — verify current requirements with qualified counsel.</div>
          <div>Nothing in this document constitutes legal advice. Patent applications GP-#226–#265 and VeriGate GP-#01/#02/#28: submitted stage — not granted.</div>
        </div>
      </div>
    </div>
  );
}
