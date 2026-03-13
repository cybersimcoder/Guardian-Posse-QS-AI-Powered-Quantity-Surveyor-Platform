import { useState } from "react";
import { Shield, Lock, Eye, FileText, AlertTriangle, CheckCircle2, ChevronRight, Download, Globe, Cpu, Database, BookOpen, Scale, Zap, Server, Users, Fingerprint, Radiation } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exportLegalPDF } from "@/lib/export-legal-pdf";

type Tab = "privacy" | "terms" | "acceptable-use" | "dpa";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "privacy", label: "Privacy Policy", icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "terms", label: "Terms of Service", icon: <Scale className="w-3.5 h-3.5" /> },
  { id: "acceptable-use", label: "Acceptable Use", icon: <Shield className="w-3.5 h-3.5" /> },
  { id: "dpa", label: "Data Processing", icon: <Database className="w-3.5 h-3.5" /> },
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
        <P><Highlight>Kojie AI</Highlight>, powered by Guardian Posse, is operated by <Highlight>Guardian Posse LLC</Highlight>, an AI-native nuclear decommissioning intelligence platform. This deployment serves the KUMC Smith-East Lab decommissioning project under contract with <Highlight>Collins Federal Services</Highlight> (Consultant — Robert Collins).</P>
        <P>Our data controller contact is available at <Highlight>legal@kojie.ai</Highlight>. This platform operates under the laws of the <Highlight>State of Kansas</Highlight>, applicable federal regulations including <Highlight>10 CFR Part 20</Highlight> (NRC Standards for Protection Against Radiation), and the <Highlight>Kansas Department of Health and Environment (KDHE) K.A.R. 28-35</Highlight> radiation protection regulations.</P>
        <P>Where federal NRC regulations and state KDHE regulations conflict, the more stringent standard applies to radiation data handling.</P>
      </SectionBlock>

      <SectionBlock title="2. Data We Collect" icon={<Database className="w-4 h-4" />}>
        <P>We collect the following categories of information within the Kojie AI platform for the KUMC Smith-East Lab project:</P>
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
        <P>Site photos and survey records are <Highlight>retained on Kojie AI infrastructure for 10 years</Highlight> from project completion per NRC decommissioning record requirements (10 CFR 50.75(g)) and K.A.R. 28-35 state obligations. KUMC may request earlier deletion of non-regulatory records at any time.</P>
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
        <P>To exercise any right, email <Highlight>legal@kojie.ai</Highlight> or contact your Collins Federal Services project representative.</P>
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
        <P>Our data contact can be reached at <Highlight>legal@kojie.ai</Highlight>. For KUMC or Collins Federal Services specific inquiries, contact your designated project representative. We aim to respond to all inquiries within 5 business days.</P>
        <P>Regulatory data inquiries related to NRC license termination or KDHE decommissioning approvals for Smith-East Lab should be directed to <Highlight>Collins Federal Services</Highlight> (Robert Collins) as the licensed Radiation Protection Consultant of record. Kojie AI provides data management tools — it does not hold regulatory authority.</P>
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
        <KeyPoint type="yellow">KUMC retains full ownership of all Smith-East Lab project data, survey records, and decommissioning documentation. Kojie AI does not claim any intellectual property rights over project data.</KeyPoint>
        <KeyPoint type="orange">All MARSSIM radiation survey data (C-14 and H-3 isotopes) must be independently reviewed and certified by Robert Collins / Collins Federal Services before submission to KDHE under K.A.R. 28-35 or to the NRC under 10 CFR 20.1402.</KeyPoint>
      </div>

      <SectionBlock title="1. Acceptance of Terms" icon={<FileText className="w-4 h-4" />}>
        <P>By accessing or using Kojie AI ("the Platform"), you agree to be bound by these Terms of Service ("Terms"). Use of the Platform is restricted to personnel authorised under the Collins Federal Services / KUMC decommissioning contract for Smith-East Lab.</P>
        <P>These Terms are governed by the laws of the <Highlight>State of Kansas</Highlight>, without regard to conflict of law principles. Any dispute arising from use of this Platform shall be subject to the exclusive jurisdiction of the courts of <Highlight>Wyandotte County, Kansas</Highlight>, consistent with the governing law provision of the Collins Federal Services KUMC contract.</P>
      </SectionBlock>

      <SectionBlock title="2. Platform Description & Limitations" icon={<Cpu className="w-4 h-4" />}>
        <P>Kojie AI is an AI-assisted quantity surveying and nuclear decommissioning management platform. For the KUMC Smith-East Lab project, the Platform:</P>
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
          <p className="text-xs text-muted-foreground leading-relaxed">Kojie AI outputs — including MARSSIM statistical evaluations, Wilcoxon Rank Sum results, survey unit pass/fail determinations, and BOQ quantity assessments — are <span className="text-foreground font-medium">decision-support tools only</span>. They are not certified regulatory submissions. <span className="text-foreground font-medium">Robert Collins / Collins Federal Services</span>, as the licensed Radiation Protection Surveyor and Quantity Surveyor of record, must independently review and certify all data before submission to KDHE under K.A.R. 28-35 or NRC license termination proceedings under 10 CFR 20.1402.</p>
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
        <P><Highlight>KUMC / Project Data:</Highlight> The University of Kansas Medical Center retains all intellectual property rights in Smith-East Lab survey data, decommissioning records, site photos, and project documentation. Collins Federal Services retains rights to its survey methodologies and technical interpretations. Kojie AI has a limited licence to process this data solely to provide platform services under the decommissioning contract.</P>
        <P><Highlight>Kojie AI Platform:</Highlight> The Kojie AI software, 4-Agent Consensus Engine, MARSSIM management tools, Sovereign 144 verification system, and platform architecture are proprietary to Guardian Posse LLC. Authorised users may not reverse-engineer, copy, or redistribute any part of the platform.</P>
        <P><Highlight>Regulatory Submissions:</Highlight> Final MARSSIM survey reports and decommissioning documentation submitted to KDHE or NRC remain the sole responsibility and intellectual property of Collins Federal Services as the licensed submitting entity.</P>
      </SectionBlock>

      <SectionBlock title="5. Contract & Payment Context" icon={<Scale className="w-4 h-4" />}>
        <P>Kojie AI is deployed under the Collins Federal Services / KUMC decommissioning contract. The 5-tranche KUMC payment schedule governs progress claim milestones tracked on this platform:</P>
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
        <KeyPoint type="green">Use Kojie AI exclusively for the KUMC Smith-East Lab nuclear decommissioning project — MARSSIM radiation surveys, quantity surveying, progress documentation, and regulatory reporting for C-14 and H-3 isotopes.</KeyPoint>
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
            { cat: "Regulatory Violations", items: ["Submitting Kojie AI MARSSIM outputs directly to KDHE or NRC without Collins Federal Services review and certification", "Using the platform to generate MARSSIM reports for facilities other than Smith-East Lab at 3901 Rainbow Blvd, Kansas City, KS", "Bypassing the required RPS independent review step before regulatory submission"] },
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
          <p className="text-sm text-muted-foreground leading-relaxed">MARSSIM radiation survey data generated on this platform must be reviewed and certified by <Highlight>Robert Collins / Collins Federal Services</Highlight> as the licensed Radiation Protection Surveyor of record before submission to <Highlight>KDHE under K.A.R. 28-35</Highlight> or to the <Highlight>NRC under 10 CFR 20.1402</Highlight> for license termination. Kojie AI provides data management, statistical tools, and AI-assisted interpretation — it does not constitute a regulatory survey.</p>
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
        <KeyPoint type="blue">This DPA governs how Kojie AI (Guardian Posse LLC) processes Smith-East Lab decommissioning data on behalf of Collins Federal Services as data processor, and on behalf of KUMC as the ultimate data owner and regulatory licensee.</KeyPoint>
        <KeyPoint type="green">We operate a zero-trust data architecture — Smith-East Lab project data is logically isolated and access is restricted to personnel authorised under the KUMC decommissioning contract.</KeyPoint>
      </div>

      <SectionBlock title="Data Controller / Processor Relationship" icon={<Users className="w-4 h-4" />}>
        <P>For the KUMC Smith-East Lab decommissioning project:</P>
        <Ul items={[
          "KUMC (University of Kansas Medical Center) is the ultimate Data Owner and NRC licensee — KUMC determines the regulatory purpose of all decommissioning data",
          "Collins Federal Services is the Data Controller (Consultant) — Collins determines how survey and QS data is collected and submitted for regulatory purposes",
          "Guardian Posse LLC (Kojie AI) is the Data Processor — we process Smith-East Lab data on behalf of Collins Federal Services per contractual instructions",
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
        <P>We engage the following sub-processors to deliver the Kojie AI platform for the KUMC Smith-East Lab project. All sub-processors are US-based and subject to written data processing agreements:</P>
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

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────
export default function Legal() {
  const [activeTab, setActiveTab] = useState<Tab>("privacy");

  const tabContent: Record<Tab, React.ReactNode> = {
    privacy: <PrivacyPolicy />,
    terms: <TermsOfService />,
    "acceptable-use": <AcceptableUse />,
    dpa: <DataProcessingAgreement />,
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
                <p className="text-xs font-mono text-muted-foreground">Kojie AI · Powered by Guardian Posse · KUMC Smith-East Lab</p>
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
          Questions about these policies? Contact <span className="text-primary">legal@kojie.ai</span> or reach Collins Federal Services at your project contact.
        </p>
        <p className="text-[10px] font-mono text-muted-foreground/50">
          Kojie AI · Powered by Guardian Posse · {VERSION} · {EFFECTIVE_DATE} · KUMC Smith-East Lab Decommissioning Project
        </p>
      </div>
    </div>
  );
}
