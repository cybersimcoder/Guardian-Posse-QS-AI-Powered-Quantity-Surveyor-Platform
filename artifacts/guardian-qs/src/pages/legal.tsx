import { useState } from "react";
import { Shield, Lock, Eye, FileText, AlertTriangle, CheckCircle2, ChevronRight, Download, Globe, Cpu, Database, BookOpen, Scale, Zap, Server, Users, Fingerprint, Radiation } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exportLegalPDF } from "@/lib/export-legal-pdf";

type Tab = "privacy" | "terms" | "acceptable-use" | "dpa" | "regulation";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "privacy", label: "Privacy Policy", icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "terms", label: "Terms of Service", icon: <Scale className="w-3.5 h-3.5" /> },
  { id: "acceptable-use", label: "Acceptable Use", icon: <Shield className="w-3.5 h-3.5" /> },
  { id: "dpa", label: "Data Processing", icon: <Database className="w-3.5 h-3.5" /> },
  { id: "regulation", label: "Reg Compliance", icon: <Radiation className="w-3.5 h-3.5" /> },
];

const EFFECTIVE_DATE = "12 March 2026";
const VERSION = "v3.2.0";

interface Section {
  id: string;
  title: string;
  icon: React.ReactNode;
  content: React.ReactNode;
}

function KeyPoint({ type, children }: { type: "green" | "yellow" | "orange" | "blue"; children: React.ReactNode }) {
  const styles = {
    green: "bg-primary/5 border-primary/20 text-primary",
    yellow: "bg-yellow-500/5 border-yellow-500/20 text-yellow-400",
    orange: "bg-orange-500/5 border-orange-500/20 text-orange-400",
    blue: "bg-cyan-500/5 border-cyan-500/20 text-cyan-400",
  };
  const icons = { green: <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />, yellow: <Eye className="w-4 h-4 shrink-0 mt-0.5" />, orange: <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />, blue: <Zap className="w-4 h-4 shrink-0 mt-0.5" /> };
  return (
    <div className={`flex items-start gap-3 rounded-lg border p-3 text-sm ${styles[type]}`}>
      {icons[type]}
      <span className="leading-relaxed opacity-90">{children}</span>
    </div>
  );
}

function SectionBlock({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3 border-b border-border/40 pb-3">
        <div className="w-7 h-7 rounded-lg bg-primary/10 flex items-center justify-center text-primary">{icon}</div>
        <h2 className="text-base font-bold text-foreground font-display tracking-wide">{title}</h2>
      </div>
      <div className="text-sm text-muted-foreground leading-relaxed space-y-3">{children}</div>
    </div>
  );
}

function P({ children }: { children: React.ReactNode }) {
  return <p className="leading-7">{children}</p>;
}

function Ul({ items }: { items: string[] }) {
  return (
    <ul className="space-y-2 ml-2">
      {items.map((item, i) => (
        <li key={i} className="flex items-start gap-2">
          <ChevronRight className="w-3 h-3 mt-1 text-primary shrink-0" />
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function Highlight({ children }: { children: React.ReactNode }) {
  return <span className="text-foreground font-medium">{children}</span>;
}

// ── PRIVACY POLICY ─────────────────────────────────────────────────────────
function PrivacyPolicy() {
  return (
    <div className="space-y-10">
      {/* TL;DR */}
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Plain English Summary</p>
        </div>
        <KeyPoint type="green">Site investigation photos from Smith-East Lab (SEL) are processed by AI agents solely to support quantity surveying and decommissioning progress documentation. We never sell your photos or measurements.</KeyPoint>
        <KeyPoint type="green">Sovereign 144 hashes are one-way cryptographic fingerprints — they verify data integrity but cannot reconstruct your original data.</KeyPoint>
        <KeyPoint type="blue">AI analysis runs on compute infrastructure within the United States. Vision model providers (Google, OpenAI, Anthropic, xAI) process data under enterprise agreements — no training on your data.</KeyPoint>
        <KeyPoint type="yellow">MARSSIM radiation survey measurements (C-14 and H-3 isotopes) and BOQ financial data are encrypted at rest (AES-256) and in transit (TLS 1.3). Retention is 10 years per NRC decommissioning record requirements and Kansas law.</KeyPoint>
        <KeyPoint type="orange">This platform is operated on behalf of Collins Federal Services for the University of Kansas Medical Center (KUMC) decommissioning contract at Smith-East Lab, 3901 Rainbow Blvd, Kansas City, KS 66160. Access is restricted to authorised project personnel only.</KeyPoint>
      </div>

      <SectionBlock title="1. Who We Are" icon={<Users className="w-4 h-4" />}>
        <P><Highlight>Kojie</Highlight>, powered by Guardian Posse, is operated by <Highlight>Guardian Posse LLC</Highlight>, an AI-native nuclear decommissioning intelligence platform. This deployment serves the KUMC Smith-East Lab decommissioning project under contract with <Highlight>Collins Federal Services</Highlight> (Consultant — Robert Collins).</P>
        <P>Our data controller contact is available at <Highlight>kojie@kojie.works</Highlight>. This platform operates under the laws of the <Highlight>State of Kansas</Highlight>, applicable federal regulations including <Highlight>10 CFR Part 20</Highlight> (NRC Standards for Protection Against Radiation), and the <Highlight>Kansas Department of Health and Environment (KDHE) K.A.R. 28-35</Highlight> radiation protection regulations.</P>
        <P>Where federal NRC regulations and state KDHE regulations conflict, the more stringent standard applies to radiation data handling.</P>
      </SectionBlock>

      <SectionBlock title="2. Data We Collect" icon={<Database className="w-4 h-4" />}>
        <P>We collect the following categories of information within the Kojie platform for the KUMC Smith-East Lab project:</P>
        <div className="grid grid-cols-1 gap-3 not-prose">
          {[
            { label: "Site Investigation Photos", detail: "Images uploaded from Smith-East Lab (32,600 sqft, 4-level facility) for AI quantity surveying and decommissioning progress documentation. Photos are tagged by survey unit (SEL-prefix), floor level, and room number. Associated EXIF metadata is extracted and stored.", sensitive: false },
            { label: "Radiation Survey Data (C-14 & H-3)", detail: "MARSSIM measurements exclusively for Carbon-14 (DCGL_W = 5,000 dpm/100cm²) and Tritium/H-3 (DCGL_W = 15,000 dpm/100cm², LSC method only — not scannable). Includes survey unit classifications (Class 1/2/3), Wilcoxon Rank Sum results, and hot-room records for Room 3017 (Floor 3) and Room 2007 (Floor 2). Treated as sensitive nuclear materials data under 10 CFR Part 20 and K.A.R. 28-35.", sensitive: true },
            { label: "Bill of Quantities (BOQ) & Progress Claims", detail: "Project financial data for the $326,000 lump-sum KUMC contract including 5-tranche milestone values (T1–T5), unit rates, approved quantities, and completion percentages. Treated as sensitive contract data.", sensitive: true },
            { label: "Project & Survey Unit Metadata", detail: "Survey unit IDs (SEL- prefix), floor/room designations, surface material classifications, scan team assignments, and radiological assessment records for Smith-East Lab.", sensitive: false },
            { label: "AI Interaction Logs", detail: "Queries submitted to the 4-Agent Consensus Engine (SecuritySentinel/Grok, AiOracle/GPT-4o, DataWizard/Gemini, ComplianceChief/Claude), agent responses, consensus calculations, confidence scores, and Sovereign 144 verification hashes. Retained for audit trail purposes per NRC decommissioning record requirements.", sensitive: false },
            { label: "Device & Usage Data", detail: "Browser type, IP address (anonymised after 90 days), pages visited, feature usage patterns. Used for platform security and improvement only.", sensitive: false },
          ].map(({ label, detail, sensitive }) => (
            <div key={label} className="bg-background/50 rounded-lg border border-border p-3">
              <div className="flex items-center gap-2 mb-1.5">
                <span className="text-xs font-bold text-foreground">{label}</span>
                {sensitive && <Badge className="text-[9px] bg-orange-500/10 text-orange-400 border-orange-500/20">Sensitive</Badge>}
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="3. AI Analysis Processing" icon={<Cpu className="w-4 h-4" />}>
        <P>Site photos and survey data are processed through the <Highlight>4-Agent Consensus Engine</Highlight> — each submission is independently analysed by four AI models to reach statistical consensus:</P>
        <div className="grid grid-cols-2 gap-2 not-prose">
          {[
            { name: "SecuritySentinel", model: "xAI Grok Vision", role: "Image integrity & chain of custody verification" },
            { name: "AiOracle", model: "OpenAI GPT-4o Vision", role: "Object identification & predictive estimation" },
            { name: "DataWizard", model: "Google Gemini 2.5 Flash", role: "Statistical analysis & consensus calculation" },
            { name: "ComplianceChief", model: "Anthropic Claude 3.5", role: "MARSSIM standards validation & precise measurement" },
          ].map(agent => (
            <div key={agent.name} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground">{agent.name}</p>
              <p className="text-[10px] font-mono text-primary mb-1">{agent.model}</p>
              <p className="text-[10px] text-muted-foreground">{agent.role}</p>
            </div>
          ))}
        </div>
        <P>Each vision model provider processes data under <Highlight>enterprise API agreements that prohibit training on customer data</Highlight>. Data is transmitted over TLS 1.3, processed in-memory, and not stored by the model provider. All sub-processor agreements include explicit data processing addenda available to KUMC and Collins Federal Services on request.</P>
        <P>Site photos and survey records are <Highlight>retained on Kojie infrastructure for 10 years</Highlight> from project completion per NRC decommissioning record requirements (10 CFR 50.75(g)) and K.A.R. 28-35 state obligations. KUMC may request earlier deletion of non-regulatory records at any time.</P>
      </SectionBlock>

      <SectionBlock title="4. Sovereign 144 Verification" icon={<Fingerprint className="w-4 h-4" />}>
        <P>The Sovereign 144 system produces a <Highlight>SHA-256 cryptographic hash</Highlight> of every verified measurement result. This hash is:</P>
        <Ul items={[
          "One-directional: the hash cannot be used to reconstruct your original data",
          "Tamper-evident: any change to the underlying measurement data produces a completely different hash",
          "Stored in our audit database for regulatory record-keeping per NRC and KDHE decommissioning requirements",
          "Included in exported PDF progress claims and MARSSIM reports for independent third-party verification",
        ]} />
        <P>The hash itself is <Highlight>not personal data</Highlight> — it contains no identifiable information and cannot be used to identify individuals.</P>
      </SectionBlock>

      <SectionBlock title="5. Your Rights (Data Access)" icon={<Scale className="w-4 h-4" />}>
        <P>KUMC and Collins Federal Services, as authorised parties to this platform, have the following rights over project data:</P>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { right: "Full Export", desc: "Request a complete export of all project data including survey records, BOQ, progress claims, and AI analysis logs in JSON or PDF format." },
            { right: "Record Correction", desc: "Request correction of any inaccurate project, survey, or financial data maintained on the platform." },
            { right: "Project Termination", desc: "Upon contract completion or termination, receive all project data in machine-readable format. Note: NRC/KDHE regulatory records are retained for 10 years regardless." },
            { right: "AI Decision Review", desc: "Request human review of any 4-Agent Consensus result used in a contractual context (e.g., a progress claim valuation or MARSSIM statistical determination)." },
            { right: "Audit Trail Access", desc: "Access the complete Sovereign 144 audit trail for all verified measurements, including agent reasoning logs and consensus timestamps." },
          ].map(({ right, desc }) => (
            <div key={right} className="flex gap-3 bg-background/50 border border-border rounded-lg p-3">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-foreground">{right}</p>
                <p className="text-xs text-muted-foreground mt-0.5">{desc}</p>
              </div>
            </div>
          ))}
        </div>
        <P>To exercise any right, email <Highlight>kojie@kojie.works</Highlight> or contact your Collins Federal Services project representative.</P>
      </SectionBlock>

      <SectionBlock title="6. Retention Schedule" icon={<Server className="w-4 h-4" />}>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Data Type</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Retention Period</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">Legal Basis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { type: "Site Investigation Photos (SEL)", period: "10 years post-project", basis: "10 CFR 50.75(g) — NRC decommissioning records" },
                { type: "MARSSIM Survey Data (C-14, H-3)", period: "10 years minimum", basis: "NRC / KDHE K.A.R. 28-35 regulatory obligation" },
                { type: "Progress Claims & BOQ ($326K contract)", period: "7 years", basis: "Kansas contract law / IRS records" },
                { type: "Sovereign 144 Hashes", period: "Indefinite (audit trail)", basis: "NRC decommissioning audit requirements" },
                { type: "AI Consensus Logs", period: "10 years", basis: "NRC decommissioning record requirements" },
                { type: "Account & Access Data", period: "Project lifetime + 24 months", basis: "Contractual necessity / security audit" },
                { type: "Anonymised Usage Data", period: "Indefinite", basis: "Legitimate interest — platform improvement" },
              ].map(row => (
                <tr key={row.type}>
                  <td className="py-2 pr-4 text-foreground font-medium">{row.type}</td>
                  <td className="py-2 pr-4 text-primary font-mono">{row.period}</td>
                  <td className="py-2 text-muted-foreground">{row.basis}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBlock>

      <SectionBlock title="7. Contact & Regulatory Inquiries" icon={<BookOpen className="w-4 h-4" />}>
        <P>Our data contact can be reached at <Highlight>kojie@kojie.works</Highlight>. For KUMC or Collins Federal Services specific inquiries, contact your designated project representative. We aim to respond to all inquiries within 5 business days.</P>
        <P>Regulatory data inquiries related to NRC license termination or KDHE decommissioning approvals for Smith-East Lab should be directed to <Highlight>Collins Federal Services</Highlight> (Robert Collins) as the licensed Radiation Protection Consultant of record. Kojie provides data management tools — it does not hold regulatory authority.</P>
      </SectionBlock>
    </div>
  );
}

// ── TERMS OF SERVICE ───────────────────────────────────────────────────────
function TermsOfService() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Key Terms</p>
        </div>
        <KeyPoint type="green">AI-generated measurements and MARSSIM statistical outputs are advisory decision-support tools. Collins Federal Services (Robert Collins) as the licensed Radiation Protection Surveyor of record bears responsibility for final regulatory determination and submission to KDHE and NRC.</KeyPoint>
        <KeyPoint type="blue">Sovereign 144 verification provides cryptographic integrity proof for audit trail purposes — it is not a substitute for regulatory certification by a licensed RPS or Quantity Surveyor.</KeyPoint>
        <KeyPoint type="yellow">KUMC retains full ownership of all Smith-East Lab project data, survey records, and decommissioning documentation. Kojie does not claim any intellectual property rights over project data.</KeyPoint>
        <KeyPoint type="orange">All MARSSIM radiation survey data (C-14 and H-3 isotopes) must be independently reviewed and certified by Robert Collins / Collins Federal Services before submission to KDHE under K.A.R. 28-35 or to the NRC under 10 CFR 20.1402.</KeyPoint>
      </div>

      <SectionBlock title="1. Acceptance of Terms" icon={<FileText className="w-4 h-4" />}>
        <P>By accessing or using Kojie ("the Platform"), you agree to be bound by these Terms of Service ("Terms"). Use of the Platform is restricted to personnel authorised under the Collins Federal Services / KUMC decommissioning contract for Smith-East Lab.</P>
        <P>These Terms are governed by the laws of the <Highlight>State of Kansas</Highlight>, without regard to conflict of law principles. Any dispute arising from use of this Platform shall be subject to the exclusive jurisdiction of the courts of <Highlight>Wyandotte County, Kansas</Highlight>, consistent with the governing law provision of the Collins Federal Services KUMC contract.</P>
      </SectionBlock>

      <SectionBlock title="2. Platform Description & Limitations" icon={<Cpu className="w-4 h-4" />}>
        <P>Kojie is an AI-assisted quantity surveying and nuclear decommissioning management platform. For the KUMC Smith-East Lab project, the Platform:</P>
        <Ul items={[
          "Analyses site investigation photographs using 4-Agent Consensus AI (SecuritySentinel, AiOracle, DataWizard, ComplianceChief) for progress documentation",
          "Manages MARSSIM radiation survey data for C-14 and H-3 isotopes across 4 floors / 32,600 sqft of Smith-East Lab",
          "Applies NRC MARSSIM methodology (NUREG-1575) and NUREG-1757 for C-14 decommissioning survey design and statistical evaluation",
          "Tracks survey units (SEL- prefix) with Class 1/2/3 designations and enforces DCGL_W thresholds (C-14: 5,000 dpm/100cm²; H-3: 15,000 dpm/100cm² via LSC only)",
          "Generates progress claims against the $326,000 lump-sum contract across 5 payment tranches (T1–T5)",
          "Produces Sovereign 144 cryptographic verification hashes for decommissioning audit trail integrity",
        ]} />
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4 space-y-2">
          <p className="text-xs font-bold text-orange-400 flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Critical Regulatory Limitation</p>
          <p className="text-xs text-muted-foreground leading-relaxed">Kojie outputs — including MARSSIM statistical evaluations, Wilcoxon Rank Sum results, survey unit pass/fail determinations, and BOQ quantity assessments — are <span className="text-foreground font-medium">decision-support tools only</span>. They are not certified regulatory submissions. <span className="text-foreground font-medium">Robert Collins / Collins Federal Services</span>, as the licensed Radiation Protection Surveyor and Quantity Surveyor of record, must independently review and certify all data before submission to KDHE under K.A.R. 28-35 or NRC license termination proceedings under 10 CFR 20.1402.</p>
        </div>
      </SectionBlock>

      <SectionBlock title="3. Project-Specific Responsibilities" icon={<Users className="w-4 h-4" />}>
        <P>Authorised platform users (Collins Federal Services staff and designated KUMC personnel) are responsible for:</P>
        <Ul items={[
          "Ensuring all radiation measurements entered are made by qualified personnel using calibrated instrumentation approved under KDHE K.A.R. 28-35",
          "Using LSC (liquid scintillation counting) as the exclusive measurement method for H-3 — H-3 is NOT scannable and direct scan data for H-3 must not be entered",
          "Verifying MARSSIM survey results and DCGL compliance before any regulatory submission to KDHE or NRC",
          "Independently certifying AI-generated quantity assessments before submitting progress claims to KUMC under the $326,000 contract",
          "Maintaining the security of platform credentials — access is limited to personnel with a need-to-know for KUMC Smith-East Lab decommissioning data",
          "Ensuring site photographs comply with KUMC biosafety and radiation safety protocols for Smith-East Lab",
          "Notifying Guardian Posse immediately of any security breach or unauthorised access",
        ]} />
      </SectionBlock>

      <SectionBlock title="4. Intellectual Property" icon={<Shield className="w-4 h-4" />}>
        <P><Highlight>KUMC / Project Data:</Highlight> The University of Kansas Medical Center retains all intellectual property rights in Smith-East Lab survey data, decommissioning records, site photos, and project documentation. Collins Federal Services retains rights to its survey methodologies and technical interpretations. Kojie has a limited licence to process this data solely to provide platform services under the decommissioning contract.</P>
        <P><Highlight>Kojie Platform:</Highlight> The Kojie software, 4-Agent Consensus Engine, MARSSIM management tools, Sovereign 144 verification system, and platform architecture are proprietary to Guardian Posse LLC. Authorised users may not reverse-engineer, copy, or redistribute any part of the platform.</P>
        <P><Highlight>Regulatory Submissions:</Highlight> Final MARSSIM survey reports and decommissioning documentation submitted to KDHE or NRC remain the sole responsibility and intellectual property of Collins Federal Services as the licensed submitting entity.</P>
      </SectionBlock>

      <SectionBlock title="5. Contract & Payment Context" icon={<Scale className="w-4 h-4" />}>
        <P>Kojie is deployed under the Collins Federal Services / KUMC decommissioning contract. The 5-tranche KUMC payment schedule governs progress claim milestones tracked on this platform:</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase">Tranche</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase">Amount</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase">%</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase">Milestone</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { t: "T1", amt: "$48,900", pct: "15%", mil: "Mobilisation & historical assessment complete" },
                { t: "T2", amt: "$81,500", pct: "25%", mil: "Class 1 survey units (Rm 3017, Rm 2007) remediated" },
                { t: "T3", amt: "$97,800", pct: "30%", mil: "All-floor scanning & LSC sampling complete" },
                { t: "T4", amt: "$65,200", pct: "20%", mil: "MARSSIM final status survey & statistical eval" },
                { t: "T5", amt: "$32,600", pct: "10%", mil: "KDHE/NRC license termination approval" },
              ].map(row => (
                <tr key={row.t}>
                  <td className="py-2 pr-4 text-primary font-mono font-bold">{row.t}</td>
                  <td className="py-2 pr-4 text-foreground font-medium">{row.amt}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{row.pct}</td>
                  <td className="py-2 text-muted-foreground">{row.mil}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>All amounts are in USD. Payment terms are governed by the Kansas contract between Collins Federal Services and KUMC. Progress claims generated on this platform must be certified by Collins Federal Services before submission to KUMC for payment.</P>
      </SectionBlock>

      <SectionBlock title="6. Liability & Indemnity" icon={<AlertTriangle className="w-4 h-4" />}>
        <div className="bg-card border border-border/50 rounded-lg p-4 space-y-3">
          <P>To the maximum extent permitted by Kansas law, Guardian Posse's liability for any claim arising from use of the Platform is limited to the <Highlight>platform fees paid in the 12 months preceding the claim</Highlight>.</P>
          <P>We exclude liability for:</P>
          <Ul items={[
            "Errors in AI-assisted quantity assessments submitted to KUMC as progress claims without independent Collins Federal Services certification",
            "KDHE or NRC regulatory non-compliance arising from unreviewed or uncertified MARSSIM outputs",
            "Incorrect H-3 measurements resulting from non-LSC scan methods contrary to platform warnings",
            "Regulatory penalty or license termination delays caused by data entry errors or misclassified survey units",
            "Loss of data due to circumstances beyond our reasonable control",
            "Third-party AI model provider outages affecting 4-Agent Consensus analysis",
            "Indirect, consequential, or punitive damages of any kind under Kansas law",
          ]} />
          <P>Collins Federal Services agrees to <Highlight>indemnify and hold harmless</Highlight> Guardian Posse LLC from claims arising from regulatory submissions made using Platform data that has not been independently verified and certified by a licensed RPS per K.A.R. 28-35.</P>
        </div>
      </SectionBlock>

      <SectionBlock title="7. Project Completion & Termination" icon={<Server className="w-4 h-4" />}>
        <P>Upon project completion (KDHE/NRC license termination approval — Tranche T5) or earlier contract termination:</P>
        <Ul items={[
          "KUMC and Collins Federal Services may export all project data in JSON/PDF format within 180 days of completion",
          "Regulatory records (MARSSIM data, survey reports, C-14/H-3 measurements) are retained for 10 years per NRC 10 CFR 50.75(g)",
          "After the export window, non-regulatory data is purged from active systems",
          "Sovereign 144 audit hashes remain in the immutable audit ledger as required for decommissioning records",
          "Final MARSSIM status survey reports and survey unit records are archived and available for any future NRC compliance audit",
        ]} />
      </SectionBlock>
    </div>
  );
}

// ── ACCEPTABLE USE ─────────────────────────────────────────────────────────
function AcceptableUse() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">Acceptable Use Policy</p>
        </div>
        <KeyPoint type="green">Use Kojie exclusively for the KUMC Smith-East Lab nuclear decommissioning project — MARSSIM radiation surveys, quantity surveying, progress documentation, and regulatory reporting for C-14 and H-3 isotopes.</KeyPoint>
        <KeyPoint type="orange">Do not use this platform for any other facility, isotope, or project not covered by the Collins Federal Services / KUMC decommissioning contract.</KeyPoint>
      </div>

      <SectionBlock title="Permitted Uses" icon={<CheckCircle2 className="w-4 h-4" />}>
        <Ul items={[
          "Uploading genuine Smith-East Lab site photographs and survey documentation for AI quantity surveying analysis",
          "Managing MARSSIM radiation surveys for C-14 and H-3 isotopes across all 4 floors (32,600 sqft) of Smith-East Lab",
          "Recording LSC (liquid scintillation counting) measurements for H-3 — the only valid measurement method for H-3",
          "Recording direct scan / smear survey results for C-14 in applicable Class 1 and Class 2 survey units",
          "Generating progress claims against the $326,000 Collins Federal Services / KUMC contract (5-tranche schedule)",
          "Using the 4-Agent Consensus Engine for independent review of survey unit pass/fail determinations",
          "Sharing project data with authorised KUMC personnel, Collins Federal Services staff, KDHE inspectors, and NRC reviewers under appropriate data sharing agreements",
          "Producing MARSSIM Final Status Survey reports and DCGL compliance documentation for regulatory submission by Collins Federal Services",
        ]} />
      </SectionBlock>

      <SectionBlock title="Prohibited Uses" icon={<AlertTriangle className="w-4 h-4" />}>
        <P>The following uses are strictly prohibited and may result in immediate account suspension and notification to KUMC and Collins Federal Services:</P>
        <div className="space-y-2">
          {[
            { cat: "Isotope & Method Violations", items: ["Entering H-3 direct scan data as if it were LSC — H-3 is NOT scannable; all H-3 data must be LSC measurements only", "Entering survey data for isotopes other than C-14 or H-3 — this platform's DCGLs and statistical tools are calibrated for these two isotopes only", "Applying C-14 DCGL_W (5,000 dpm/100cm²) to H-3 measurements or vice versa"] },
            { cat: "Fraudulent Claims", items: ["Uploading photos or documentation of work not yet completed to generate false progress claims against KUMC", "Manipulating AI inputs to inflate quantity measurements or claim values", "Submitting Sovereign 144-verified results for survey units not yet properly surveyed and cleared"] },
            { cat: "Regulatory Violations", items: ["Submitting Kojie MARSSIM outputs directly to KDHE or NRC without Collins Federal Services review and certification", "Using the platform to generate MARSSIM reports for facilities other than Smith-East Lab at 3901 Rainbow Blvd, Kansas City, KS", "Bypassing the required RPS independent review step before regulatory submission"] },
            { cat: "Platform Abuse", items: ["Attempting to probe, reverse-engineer, or extract the underlying AI models or Sovereign 144 algorithms", "Providing access to personnel not authorised under the KUMC decommissioning contract", "Using the Platform to generate false radiological data or circumvent KDHE/NRC oversight"] },
            { cat: "Security Violations", items: ["Attempting to access project data beyond your authorised role or survey unit assignments", "Submitting malicious files to exploit the AI analysis pipeline", "Sharing login credentials with unauthorised parties"] },
          ].map(({ cat, items }) => (
            <div key={cat} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground mb-2 flex items-center gap-2"><AlertTriangle className="w-3 h-3 text-orange-400" />{cat}</p>
              <Ul items={items} />
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="Radiation Survey Regulatory Obligations" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4">
          <p className="text-xs font-bold text-orange-400 mb-2">KDHE / NRC Compliance Requirement — Smith-East Lab</p>
          <p className="text-sm text-muted-foreground leading-relaxed">MARSSIM radiation survey data generated on this platform must be reviewed and certified by <Highlight>Robert Collins / Collins Federal Services</Highlight> as the licensed Radiation Protection Surveyor of record before submission to <Highlight>KDHE under K.A.R. 28-35</Highlight> or to the <Highlight>NRC under 10 CFR 20.1402</Highlight> for license termination. Kojie provides data management, statistical tools, and AI-assisted interpretation — it does not constitute a regulatory survey.</p>
        </div>
        <P>Use of the MARSSIM module implies acceptance that:</P>
        <Ul items={[
          "All C-14 radiation measurements are made by qualified personnel using calibrated instruments approved under KDHE K.A.R. 28-35",
          "All H-3 measurements use LSC (liquid scintillation counting) exclusively — H-3 cannot be detected by direct scan methods and scan-based H-3 data is physically meaningless",
          "Survey designs for Smith-East Lab comply with NUREG-1575 (MARSSIM) and NUREG-1757 Vol. 2 (C-14 decommissioning guidance)",
          "Statistical results (Wilcoxon Rank Sum test, elevated measurement comparison / EMC) are independently verified by Collins Federal Services before regulatory use",
          "Hot-room designations for Room 3017 (Floor 3, 2018 contamination event) and Room 2007 (Floor 2, 2007 contamination event) reflect current KDHE-approved Class 1 survey unit classifications",
          "DCGL_W values (C-14: 5,000 dpm/100cm²; H-3: 15,000 dpm/100cm²) represent NRC-approved unrestricted release criteria for this facility and may not be substituted without NRC/KDHE approval",
        ]} />
      </SectionBlock>
    </div>
  );
}

// ── DATA PROCESSING AGREEMENT ──────────────────────────────────────────────
function DataProcessingAgreement() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Database className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">Data Processing Agreement (DPA) — KUMC / Collins Federal Services</p>
        </div>
        <KeyPoint type="blue">This DPA governs how Kojie (Guardian Posse LLC) processes Smith-East Lab decommissioning data on behalf of Collins Federal Services as data processor, and on behalf of KUMC as the ultimate data owner and regulatory licensee.</KeyPoint>
        <KeyPoint type="green">We operate a zero-trust data architecture — Smith-East Lab project data is logically isolated and access is restricted to personnel authorised under the KUMC decommissioning contract.</KeyPoint>
      </div>

      <SectionBlock title="Data Controller / Processor Relationship" icon={<Users className="w-4 h-4" />}>
        <P>For the KUMC Smith-East Lab decommissioning project:</P>
        <Ul items={[
          "KUMC (University of Kansas Medical Center) is the ultimate Data Owner and NRC licensee — KUMC determines the regulatory purpose of all decommissioning data",
          "Collins Federal Services is the Data Controller (Consultant) — Collins determines how survey and QS data is collected and submitted for regulatory purposes",
          "Guardian Posse LLC (Kojie) is the Data Processor — we process Smith-East Lab data on behalf of Collins Federal Services per contractual instructions",
          "Vision AI providers (Google, OpenAI, Anthropic, xAI) are Sub-processors — subject to written Sub-processing Agreements prohibiting training on customer data",
        ]} />
      </SectionBlock>

      <SectionBlock title="Technical & Organisational Security Measures" icon={<Lock className="w-4 h-4" />}>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { measure: "Encryption at Rest", detail: "AES-256 encryption for all stored photos, MARSSIM survey data (C-14 / H-3 measurements), BOQ records, and AI analysis results. Encryption keys managed via a FIPS 140-2 Level 3 compliant HSM." },
            { measure: "Encryption in Transit", detail: "TLS 1.3 minimum for all API communications. HSTS enforced on all web endpoints. All data transmitted to AI sub-processors uses point-to-point encrypted API calls." },
            { measure: "Access Control", detail: "Role-based access control (RBAC) limited to personnel authorised under the Collins Federal Services / KUMC decommissioning contract. Multi-factor authentication required. All access events logged to immutable audit trail." },
            { measure: "Data Isolation", detail: "Smith-East Lab project data is stored in an isolated tenant environment. PostgreSQL Row Level Security (RLS) prevents any cross-project data access. Object storage is project-specific." },
            { measure: "Nuclear Data Handling", detail: "MARSSIM radiation survey data (C-14 / H-3) is classified as sensitive nuclear materials information. Access to raw measurement data, hot-room records, and DCGL exceedance reports is logged and auditable." },
            { measure: "Incident Response", detail: "Security incidents are reported to Collins Federal Services and KUMC within 24 hours. Security incident logs are maintained for the full 10-year project retention period. Automated anomaly detection via the SecuritySentinel (Grok) agent." },
          ].map(({ measure, detail }) => (
            <div key={measure} className="bg-background/50 border border-border rounded-lg p-3 flex gap-3">
              <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
              <div>
                <p className="text-xs font-bold text-foreground">{measure}</p>
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">{detail}</p>
              </div>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="AI Sub-processors" icon={<Globe className="w-4 h-4" />}>
        <P>We engage the following sub-processors to deliver the Kojie platform for the KUMC Smith-East Lab project. All sub-processors are US-based and subject to written data processing agreements:</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Sub-Processor</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Role in Platform</th>
                <th className="text-left py-2 text-muted-foreground font-mono">Data Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { name: "Google Cloud Platform", purpose: "Infrastructure hosting, object storage, key management", location: "US (Kansas/Iowa)" },
                { name: "Google Gemini 2.5 Flash", purpose: "DataWizard — statistical analysis & consensus calculation", location: "US (no training)" },
                { name: "OpenAI GPT-4o", purpose: "AiOracle — photo analysis & predictive estimation", location: "US (no training)" },
                { name: "Anthropic Claude 3.5", purpose: "ComplianceChief — MARSSIM standards validation", location: "US (no training)" },
                { name: "xAI Grok", purpose: "SecuritySentinel — image integrity & chain of custody", location: "US (no training)" },
                { name: "Neon PostgreSQL", purpose: "Relational database for project, survey & claims data", location: "US (us-east-1)" },
              ].map(row => (
                <tr key={row.name}>
                  <td className="py-2 pr-4 text-foreground font-medium">{row.name}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{row.purpose}</td>
                  <td className="py-2 text-primary font-mono text-[10px]">{row.location}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>Collins Federal Services and KUMC will be notified 30 days before any sub-processor changes. Sub-processor agreements are available on request to authorised project personnel.</P>
      </SectionBlock>

      <SectionBlock title="Regulatory Data Commitments" icon={<FileText className="w-4 h-4" />}>
        <div className="space-y-3">
          {[
            { title: "NRC 10 CFR 20.1402 Compliance", body: "MARSSIM final status survey data managed on this platform is structured to support the unrestricted release criteria under 10 CFR 20.1402. All C-14 and H-3 survey unit records, DCGL comparisons, and Wilcoxon Rank Sum results are retained in audit-ready format for NRC license termination review." },
            { title: "KDHE K.A.R. 28-35 Alignment", body: "Kansas Department of Health and Environment radiation protection regulations govern the Smith-East Lab decommissioning. All survey unit records, measurement logs, and decommissioning documentation are maintained in accordance with K.A.R. 28-35 state regulatory requirements." },
            { title: "NUREG-1575 / NUREG-1757 Methodology", body: "MARSSIM statistical evaluations (Wilcoxon Rank Sum, Sign test, elevated measurement comparison) follow NUREG-1575 (MARSSIM, Rev. 1) and NUREG-1757 Vol. 2 (C-14 decommissioning guidance). H-3 measurements follow LSC-only protocols per applicable MARSSIM guidance for non-scannable isotopes." },
          ].map(({ title, body }) => (
            <div key={title} className="bg-background/50 border border-border rounded-lg p-4">
              <p className="text-xs font-bold text-foreground mb-1.5">{title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
      </SectionBlock>
    </div>
  );
}

// ── COMPLIANCE BADGES ──────────────────────────────────────────────────────
const BADGES = [
  { label: "KDHE Compliant", sub: "K.A.R. 28-35 Kansas Radiation" },
  { label: "NRC 10 CFR 20.1402", sub: "Unrestricted Release Criteria" },
  { label: "MARSSIM Aligned", sub: "NUREG-1575 / NUREG-1757" },
  { label: "AES-256 Encrypted", sub: "At rest & in transit" },
  { label: "SOC 2 Type II", sub: "In assessment" },
  { label: "Sovereign 144 Verified", sub: "SHA-256 Audit Trail" },
];

// ── REGULATORY COMPLIANCE DASHBOARD ─────────────────────────────────────────
type RegStatus = "covered" | "partial" | "gap";

interface RegItem {
  reg: string;
  title: string;
  requirement: string;
  platform: string;
  status: RegStatus;
  category: string;
}

const REG_MATRIX: RegItem[] = [
  // ── NRC 10 CFR 20 ──────────────────────────────────────────────────────────
  {
    reg: "10 CFR 20.1402",
    title: "Unrestricted Release Criterion",
    requirement: "≤ 25 mrem/yr TEDE to the average member of the critical group.",
    platform: "DCGL Calculator shows measured activity vs. DCGL_W, % of dose limit, and residual mrem/yr dose projection via NUREG-1757 residential scenario DCF.",
    status: "covered",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.1403",
    title: "Restricted Use Release",
    requirement: "≤ 100 mrem/yr with institutional controls. Must include financial assurance.",
    platform: "Pathway referenced in DCGL methodology notes. No restricted-release tool or institutional control tracker.",
    status: "partial",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.1501",
    title: "Surveys Required",
    requirement: "Licensee must make surveys necessary to comply with 10 CFR 20. All occupied areas must be surveyed.",
    platform: "MARSSIM module records direct scans, smear surveys, and hot zone entries with room-level survey unit assignment.",
    status: "covered",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.1502",
    title: "Individual Monitoring — Conditions Requiring",
    requirement: "Monitor occupational dose for workers in areas where dose exceeds 10% of limits or DAC levels.",
    platform: "No individual dose monitoring or TLD tracking module. Worker dose records not collected.",
    status: "gap",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.1201",
    title: "Occupational Dose Limits",
    requirement: "TEDE ≤ 5 rem/yr · TEDE for skin ≤ 50 rem/yr · Extremity ≤ 50 rem/yr.",
    platform: "No ALARA dose tracking or occupational dose limit monitor. Planned enhancement.",
    status: "gap",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.2001",
    title: "General Requirements — Records",
    requirement: "Licensee shall maintain records required by 10 CFR 20.",
    platform: "All survey data (scans, smears, hot zones) stored in PostgreSQL with timestamp and surveyor attribution. Export to PDF and report generation available.",
    status: "covered",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.2003",
    title: "Records of Survey Results",
    requirement: "Retain survey records for 3 years after survey date.",
    platform: "Survey records persisted in database. Retention enforcement (auto-archive at 3 years, deletion schedule) not yet implemented.",
    status: "partial",
    category: "10 CFR 20",
  },
  {
    reg: "10 CFR 20.2104",
    title: "Records of Prior Occupational Dose",
    requirement: "Maintain records of occupational radiation dose for all monitored workers; provide annual dose statements.",
    platform: "No worker dose record module. Not applicable if no monitoring badges are assigned via the platform.",
    status: "gap",
    category: "10 CFR 20",
  },
  // ── 10 CFR 30 ──────────────────────────────────────────────────────────────
  {
    reg: "10 CFR 30.35(g)",
    title: "Financial Assurance for Decommissioning",
    requirement: "Licensees must provide financial assurance (bond, prepayment, etc.) for decommissioning costs.",
    platform: "No financial assurance tracking module. NUREG-1757 Vol. 3 cost estimate not integrated.",
    status: "gap",
    category: "10 CFR 30",
  },
  {
    reg: "10 CFR 30.36",
    title: "License Termination Requirements",
    requirement: "Notify NRC within 60 days of deciding to decommission. Submit PSDAR or decommissioning plan. Submit FSS report.",
    platform: "Survey Plan tab provides decommissioning timeline and cost estimates. Formal PSDAR/notification checklist and NRC submission tracker not yet built.",
    status: "partial",
    category: "10 CFR 30",
  },
  // ── NUREG-1757 ─────────────────────────────────────────────────────────────
  {
    reg: "NUREG-1757 Vol. 1 §4.2",
    title: "Decommissioning Site Assessment Report (DSAR)",
    requirement: "DSAR must be submitted before decommissioning activities begin. Includes site description, radionuclides, dose model, DCGL derivation.",
    platform: "No DSAR document generator. Site facts (KUMC, C-14/H-3, DCGLs) are embedded in MARSSIM module context. Full DSAR auto-draft not available.",
    status: "gap",
    category: "NUREG-1757",
  },
  {
    reg: "NUREG-1757 Vol. 1 §4.3",
    title: "Chain of Custody Records",
    requirement: "All samples from restricted zones must have documented chain of custody from collection to lab analysis.",
    platform: "Instrument serial number and surveyor name recorded per scan/smear entry. Formal chain-of-custody form and signature workflow not implemented.",
    status: "partial",
    category: "NUREG-1757",
  },
  {
    reg: "NUREG-1757 Vol. 2 §3.4",
    title: "H-3 (Tritium) — LSC Only",
    requirement: "H-3 cannot be detected by direct scanning. All H-3 measurements must use LSC of wipe samples.",
    platform: "H-3 LSC-only requirement is enforced in DCGL Calculator (non-LSC methods flagged invalid for H-3). MARSSIM smear entry distinguishes LSC vs. scan instruments. H-3 warning displayed throughout.",
    status: "covered",
    category: "NUREG-1757",
  },
  {
    reg: "NUREG-1757 Vol. 2 §4.2",
    title: "Beta Scan Methods (C-14)",
    requirement: "Direct scan speed ≤ 0.05 m/s in Class 1. Grid-centred 1-min static frisk per 3 m² position. 100% surface coverage required.",
    platform: "Scan speed ≤ 0.05 m/s displayed as requirement in MARSSIM scan entry. Scan coverage per room tracked. Area covered per scan recorded.",
    status: "covered",
    category: "NUREG-1757",
  },
  {
    reg: "NUREG-1757 Vol. 2 §5.1",
    title: "Instrument Calibration Records",
    requirement: "All survey instruments must be calibrated at intervals not exceeding 12 months. Cal records maintained.",
    platform: "Calibration date stored per scan/smear entry. No instrument registry or automatic expiry alert for overdue calibration.",
    status: "partial",
    category: "NUREG-1757",
  },
  // ── NUREG-1575 (MARSSIM) ───────────────────────────────────────────────────
  {
    reg: "MARSSIM Ch. 4",
    title: "Site Classification (Class 1 / 2 / 3)",
    requirement: "All areas must be classified Class 1, 2, or 3 before FSS based on historical use records and screening surveys.",
    platform: "Auto-classify engine assigns Class 1/2/3 based on room name, adjacency to hot zones, and room type. Minimum sample requirements shown per class. K.A.R. 28-35-282 referenced.",
    status: "covered",
    category: "MARSSIM",
  },
  {
    reg: "MARSSIM Ch. 5 §5.5.2",
    title: "100% Scan Coverage — Class 1",
    requirement: "Class 1 structures require 100% scanning of all surfaces (floor, walls, ceiling). No surface may be omitted.",
    platform: "Scan entries include surface type and area covered. 100% coverage requirement is displayed in room classification notes and regulation map. Not automatically verified against floor plan sqft.",
    status: "partial",
    category: "MARSSIM",
  },
  {
    reg: "MARSSIM Ch. 5 Table 5.3",
    title: "Minimum Sample Sizes",
    requirement: "Class 1: n ≥ 7 wipe samples · Class 2: n ≥ 5 · Class 3: n ≥ 4. Determined by DQO process.",
    platform: "Minimum wipe and scan sample counts are embedded in auto-classify output (minWipes, minSamples per class). Counts are shown in room data cards. Enforcement against actual data not yet automated.",
    status: "partial",
    category: "MARSSIM",
  },
  {
    reg: "MARSSIM Ch. 8",
    title: "Data Quality Assessment (DQA)",
    requirement: "DQA must confirm that survey data meet the Data Quality Objectives set during planning. Includes completeness, representativeness, comparability checks.",
    platform: "No formal DQA module. Survey completeness (sample counts per survey unit) is tracked in overview. Full DQA checklist with comparability and representativeness evaluation not implemented.",
    status: "gap",
    category: "MARSSIM",
  },
  {
    reg: "MARSSIM Ch. 9 — WRS Test",
    title: "Wilcoxon Rank Sum Test (Class 1)",
    requirement: "WRS test at α = 0.05, β = 0.10 required for Class 1 FSS clearance. Requires background reference measurements.",
    platform: "WRS test calculator live on Kojie public tools. Computes W_s, W_critical, Z-score, and p-value with automatic PASS/FAIL at α = 0.05.",
    status: "covered",
    category: "MARSSIM",
  },
  {
    reg: "MARSSIM Ch. 9 — Sign Test",
    title: "Sign Test (Class 2 & 3)",
    requirement: "Sign Test required for Class 2 and Class 3 FSS clearance. Tests whether survey unit median < DCGL_W.",
    platform: "Sign Test calculator now live on Kojie public tools. Computes S⁻, Z-score, p-value with PASS/FAIL at α = 0.05. EMC violations auto-detected per NUREG-1757 Vol. 2 §4.5.",
    status: "covered",
    category: "MARSSIM",
  },
  {
    reg: "MARSSIM Ch. 9 — EMC",
    title: "Elevated Measurement Comparison",
    requirement: "Any measurement ≥ DCGL_EMC (= 3 × DCGL_W) requires individual investigation and NCR, independent of the WRS or Sign Test result.",
    platform: "DCGL_EMC exceedances flagged in hot zone entries and Sign Test calculator. Formal NCR workflow module not yet integrated into MARSSIM data flow.",
    status: "partial",
    category: "MARSSIM",
  },
  // ── Kansas Agreement State ─────────────────────────────────────────────────
  {
    reg: "K.A.R. 28-35-214",
    title: "Kansas Decommissioning Requirements",
    requirement: "KDHE adopts NRC 10 CFR Part 30.35/30.36 decommissioning requirements. Notify KDHE as well as NRC.",
    platform: "Kansas Agreement State status documented throughout platform. Regulation map in MARSSIM explicitly cites K.A.R. 28-35 series. KDHE submission address included in regulatory guidance.",
    status: "covered",
    category: "Kansas / KDHE",
  },
  {
    reg: "K.A.R. 28-35-282",
    title: "Kansas Survey Requirements",
    requirement: "Survey plans must document classification basis for all areas. Corridors connecting Class 1 areas require explicit classification justification.",
    platform: "Auto-classify engine cites K.A.R. 28-35-282 in corridor classification notes. Classification basis (historical use, adjacency, drain connection) documented per survey unit.",
    status: "covered",
    category: "Kansas / KDHE",
  },
];

const STATUS_CONFIG: Record<RegStatus, { label: string; color: string; icon: React.ReactNode; rowBg: string }> = {
  covered: { label: "Covered", color: "text-primary border-primary/30 bg-primary/10", icon: <CheckCircle2 className="w-3 h-3" />, rowBg: "bg-primary/3" },
  partial: { label: "Partial", color: "text-orange-400 border-orange-400/30 bg-orange-400/10", icon: <AlertTriangle className="w-3 h-3" />, rowBg: "" },
  gap: { label: "Gap", color: "text-red-400 border-red-400/30 bg-red-400/10", icon: <AlertTriangle className="w-3 h-3" />, rowBg: "bg-red-500/3" },
};

function RegulatoryCompliance() {
  const [filterCat, setFilterCat] = useState("All");
  const [filterStatus, setFilterStatus] = useState<RegStatus | "All">("All");

  const categories = ["All", "10 CFR 20", "10 CFR 30", "NUREG-1757", "MARSSIM", "Kansas / KDHE"];
  const covered = REG_MATRIX.filter(r => r.status === "covered").length;
  const partial  = REG_MATRIX.filter(r => r.status === "partial").length;
  const gap      = REG_MATRIX.filter(r => r.status === "gap").length;
  const total    = REG_MATRIX.length;

  const filtered = REG_MATRIX.filter(r =>
    (filterCat === "All" || r.category === filterCat) &&
    (filterStatus === "All" || r.status === filterStatus)
  );

  const pct = Math.round((covered / total) * 100);

  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h2 className="text-base font-bold text-foreground font-display">Regulatory Compliance Matrix</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          Mapping of all applicable regulations — NRC 10 CFR 20, 10 CFR 30, NUREG-1757, MARSSIM (NUREG-1575), and Kansas KDHE K.A.R. 28-35 — to specific platform features. Updated as new modules are deployed.
        </p>
      </div>

      {/* Summary scorecards */}
      <div className="grid grid-cols-4 gap-3">
        {[
          { label: "Total Regulations", value: total, color: "text-foreground", bg: "bg-card" },
          { label: "Fully Covered", value: covered, color: "text-primary", bg: "bg-primary/5 border-primary/20" },
          { label: "Partial Coverage", value: partial, color: "text-orange-400", bg: "bg-orange-400/5 border-orange-400/20" },
          { label: "Gaps Identified", value: gap, color: "text-red-400", bg: "bg-red-500/5 border-red-500/20" },
        ].map(s => (
          <div key={s.label} className={`rounded-xl border p-4 text-center ${s.bg}`}>
            <p className={`text-2xl font-display font-bold ${s.color}`}>{s.value}</p>
            <p className="text-[10px] text-muted-foreground mt-1">{s.label}</p>
          </div>
        ))}
      </div>

      {/* Overall progress bar */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs">
          <span className="text-muted-foreground font-mono">Platform Regulatory Coverage</span>
          <span className="font-bold text-primary font-mono">{pct}% fully covered</span>
        </div>
        <div className="w-full h-3 rounded-full bg-background/60 overflow-hidden flex">
          <div className="h-full bg-primary transition-all" style={{ width: `${(covered / total) * 100}%` }} />
          <div className="h-full bg-orange-500/70 transition-all" style={{ width: `${(partial / total) * 100}%` }} />
          <div className="h-full bg-red-500/40 transition-all" style={{ width: `${(gap / total) * 100}%` }} />
        </div>
        <div className="flex gap-4 text-[10px] text-muted-foreground">
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary inline-block" />Covered</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-orange-500/70 inline-block" />Partial</span>
          <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-red-500/40 inline-block" />Gap</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        <div className="flex flex-wrap gap-1">
          {categories.map(c => (
            <button
              key={c}
              onClick={() => setFilterCat(c)}
              className={`px-3 py-1 rounded-full text-[10px] font-mono border transition-all ${filterCat === c ? "bg-primary/10 border-primary/30 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {c}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap gap-1 ml-auto">
          {(["All", "covered", "partial", "gap"] as const).map(s => (
            <button
              key={s}
              onClick={() => setFilterStatus(s)}
              className={`px-3 py-1 rounded-full text-[10px] font-mono border transition-all capitalize ${filterStatus === s ? "bg-card border-primary/30 text-primary" : "border-border text-muted-foreground hover:text-foreground"}`}
            >
              {s === "All" ? "All Status" : STATUS_CONFIG[s as RegStatus].label}
            </button>
          ))}
        </div>
      </div>

      {/* Regulation cards */}
      <div className="space-y-2">
        {filtered.map(item => {
          const cfg = STATUS_CONFIG[item.status];
          return (
            <div key={item.reg} className={`rounded-xl border border-border p-4 space-y-2 ${cfg.rowBg}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[10px] font-mono text-muted-foreground bg-muted/30 px-2 py-0.5 rounded">{item.reg}</span>
                      <span className="text-xs font-bold text-foreground">{item.title}</span>
                    </div>
                    <p className="text-[10px] text-muted-foreground mt-1 leading-relaxed">
                      <span className="text-orange-400 font-mono">Required: </span>{item.requirement}
                    </p>
                  </div>
                </div>
                <span className={`shrink-0 flex items-center gap-1 text-[10px] font-bold px-2.5 py-1 rounded-full border ${cfg.color}`}>
                  {cfg.icon}{cfg.label}
                </span>
              </div>
              <div className="text-[10px] text-muted-foreground leading-relaxed pt-1.5 border-t border-border/30">
                <span className="text-primary font-mono">Platform: </span>{item.platform}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer note */}
      <div className="p-4 rounded-xl bg-card border border-border text-[10px] text-muted-foreground leading-relaxed">
        <span className="font-bold text-foreground">Disclaimer: </span>
        This compliance matrix is a planning and awareness tool only. It does not constitute legal advice or regulatory approval. All regulatory compliance determinations for the KUMC Smith-East Lab decommissioning project must be confirmed with KDHE Bureau of Air and Radiation and the NRC Region IV office. Collins Federal Services retains responsibility for all regulatory submissions.
      </div>
    </div>
  );
}

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────
export default function Legal() {
  const [activeTab, setActiveTab] = useState<Tab>("privacy");

  const tabContent: Record<Tab, React.ReactNode> = {
    privacy: <PrivacyPolicy />,
    terms: <TermsOfService />,
    "acceptable-use": <AcceptableUse />,
    dpa: <DataProcessingAgreement />,
    regulation: <RegulatoryCompliance />,
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500 pb-16">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card p-8">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-cyan-500/5" />
        <div className="relative flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div>
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Scale className="w-5 h-5 text-primary" />
              </div>
              <div>
                <h1 className="text-2xl font-display font-bold text-foreground tracking-wide">Legal & Compliance</h1>
                <p className="text-xs font-mono text-muted-foreground">Kojie · Powered by Guardian Posse · KUMC Smith-East Lab</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground max-w-lg leading-relaxed">
              Policies governing the AI-powered nuclear decommissioning platform for Collins Federal Services / KUMC. Covers radiation data handling (C-14 & H-3), Kansas law compliance, KDHE K.A.R. 28-35, and NRC 10 CFR 20.1402 obligations.
            </p>
          </div>
          <div className="flex flex-col gap-2 shrink-0">
            <div className="text-right">
              <Badge variant="outline" className="font-mono text-xs border-primary/30 text-primary">{VERSION}</Badge>
            </div>
            <p className="text-xs text-muted-foreground text-right">Effective: {EFFECTIVE_DATE}</p>
            <Button
              variant="outline"
              size="sm"
              className="text-xs text-foreground border-border hover:border-primary/50"
              onClick={() => exportLegalPDF(activeTab)}
            >
              <Download className="w-3 h-3 mr-1.5" /> Export PDF
            </Button>
          </div>
        </div>

        {/* Compliance badges */}
        <div className="relative mt-6 flex flex-wrap gap-2">
          {BADGES.map(b => (
            <div key={b.label} className="flex items-center gap-1.5 bg-background/60 border border-border rounded-full px-3 py-1">
              <CheckCircle2 className="w-3 h-3 text-primary" />
              <div>
                <span className="text-[10px] font-bold text-foreground">{b.label}</span>
                <span className="text-[9px] text-muted-foreground ml-1">· {b.sub}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Tab navigation */}
      <div className="flex flex-wrap gap-2">
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 border ${
              activeTab === tab.id
                ? "bg-primary/10 text-primary border-primary/30 shadow-[0_0_12px_rgba(0,255,200,0.08)]"
                : "bg-card text-muted-foreground border-border hover:border-primary/20 hover:text-foreground"
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="bg-card border border-border rounded-2xl p-6 md:p-8">
        {tabContent[activeTab]}
      </div>

      {/* Footer */}
      <div className="text-center space-y-2">
        <p className="text-xs text-muted-foreground">
          Questions about these policies? Contact <span className="text-primary">kojie@kojie.works</span> or reach Collins Federal Services at your project contact.
        </p>
        <p className="text-[10px] font-mono text-muted-foreground/50">
          Kojie · Powered by Guardian Posse · {VERSION} · {EFFECTIVE_DATE} · KUMC Smith-East Lab Decommissioning Project
        </p>
      </div>
    </div>
  );
}
