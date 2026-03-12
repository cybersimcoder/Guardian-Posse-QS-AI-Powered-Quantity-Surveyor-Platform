import { useState, useEffect, useRef } from "react";
import { Shield, Lock, Eye, FileText, AlertTriangle, CheckCircle2, ChevronRight, Download, Globe, Cpu, Database, BookOpen, Scale, Zap, Server, Users, Fingerprint } from "lucide-react";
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
const VERSION = "v3.1.0";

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
        <KeyPoint type="green">Your construction site photos are processed by AI agents solely to count and measure installed quantities. We never sell your photos or measurements.</KeyPoint>
        <KeyPoint type="green">Sovereign 144 hashes are one-way cryptographic fingerprints — they verify data integrity but cannot reconstruct your original data.</KeyPoint>
        <KeyPoint type="blue">AI vision analysis runs on compute infrastructure within your selected region. Vision model providers (Google, OpenAI, Anthropic, xAI) process images under their enterprise data agreements — no training on your data.</KeyPoint>
        <KeyPoint type="yellow">MARSSIM radiation survey measurements and BOQ financial data are encrypted at rest (AES-256) and in transit (TLS 1.3). Retention is 7 years for regulatory compliance.</KeyPoint>
        <KeyPoint type="orange">If you are using this platform under a construction contract, your principal contractor may have access to your project's measurement records per your project agreement.</KeyPoint>
      </div>

      <SectionBlock title="1. Who We Are" icon={<Users className="w-4 h-4" />}>
        <P>Guardian Posse QS is operated by <Highlight>Guardian Posse Pty Ltd</Highlight> (ABN pending registration), an AI-native construction intelligence company. Our registered address and data controller contact is available at <Highlight>guardianposse.com/contact</Highlight>.</P>
        <P>We operate under the <Highlight>Australian Privacy Principles (APPs)</Highlight> under the Privacy Act 1988 (Cth), the EU General Data Protection Regulation (GDPR) for European users, and the California Consumer Privacy Act (CCPA) for California residents. Where these frameworks conflict, the stricter standard applies to your data.</P>
      </SectionBlock>

      <SectionBlock title="2. Data We Collect" icon={<Database className="w-4 h-4" />}>
        <P>We collect the following categories of information when you use Guardian Posse QS:</P>
        <div className="grid grid-cols-1 gap-3 not-prose">
          {[
            { label: "Construction Photos", detail: "Images uploaded for AI quantity surveying analysis, including 360° panoramas, progress photos, and annotated site images. Associated EXIF metadata (GPS coordinates, timestamp, device model) is extracted and stored.", sensitive: false },
            { label: "Radiation Survey Data", detail: "MARSSIM measurements, survey unit classifications, Wilcoxon Rank Sum statistical results, DCGL values, and regulatory framework selections. Treated as sensitive environmental data under applicable regulations.", sensitive: true },
            { label: "Bill of Quantities (BOQ)", detail: "Project financial data including unit rates, planned quantities, approved quantities, completion percentages, and progress claim values.", sensitive: true },
            { label: "Account & Project Metadata", detail: "Project names, addresses, client names, site descriptions, user roles, and login activity logs.", sensitive: false },
            { label: "AI Interaction Logs", detail: "Questions asked to the agent focus group, agent responses, consensus calculations, confidence scores, and Sovereign 144 verification hashes. Retained for audit trail purposes.", sensitive: false },
            { label: "Device & Usage Data", detail: "Browser type, IP address (anonymised after 90 days), pages visited, feature usage patterns. Used for platform improvement only.", sensitive: false },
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

      <SectionBlock title="3. Vision AI Processing" icon={<Cpu className="w-4 h-4" />}>
        <P>Construction photos are processed through our <Highlight>4-Agent Consensus Engine</Highlight> — each image is independently analysed by four AI vision models to reach statistical consensus on measured quantities:</P>
        <div className="grid grid-cols-2 gap-2 not-prose">
          {[
            { name: "SecuritySentinel", model: "xAI Grok Vision", role: "Image integrity & chain of custody verification" },
            { name: "AiOracle", model: "OpenAI GPT-4o Vision", role: "Object identification & predictive estimation" },
            { name: "DataWizard", model: "Google Gemini 2.5 Flash", role: "Statistical analysis & consensus calculation" },
            { name: "ComplianceChief", model: "Anthropic Claude 3.5", role: "Standards validation & precise counting" },
          ].map(agent => (
            <div key={agent.name} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground">{agent.name}</p>
              <p className="text-[10px] font-mono text-primary mb-1">{agent.model}</p>
              <p className="text-[10px] text-muted-foreground">{agent.role}</p>
            </div>
          ))}
        </div>
        <P>Each vision model provider processes images under <Highlight>enterprise API agreements that prohibit training on customer data</Highlight>. Images are transmitted over TLS 1.3, processed in-memory, and not stored by the model provider. Our Enterprise agreements with Google, OpenAI, Anthropic, and xAI include explicit data processing addenda available on request.</P>
        <P>Images are <Highlight>retained on Guardian Posse's infrastructure</Highlight> for the period specified in your plan (default: 36 months) to support re-analysis, audit trails, and dispute resolution. You may request earlier deletion at any time.</P>
      </SectionBlock>

      <SectionBlock title="4. Sovereign 144 Verification" icon={<Fingerprint className="w-4 h-4" />}>
        <P>The Sovereign 144 system produces a <Highlight>SHA-256 cryptographic hash</Highlight> of every verified measurement result. This hash is:</P>
        <Ul items={[
          "One-directional: the hash cannot be used to reconstruct your original data",
          "Tamper-evident: any change to the underlying measurement data produces a completely different hash",
          "Stored in our audit database and optionally on-chain (Ethereum mainnet) for immutable verification",
          "Included in exported PDF progress claims for independent third-party verification",
        ]} />
        <P>The hash itself is <Highlight>not personal data</Highlight> — it contains no identifiable information and cannot be used to identify individuals.</P>
      </SectionBlock>

      <SectionBlock title="5. Your Rights" icon={<Scale className="w-4 h-4" />}>
        <P>Depending on your jurisdiction, you have the following rights over your data:</P>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { right: "Access", desc: "Request a full export of all data we hold about you and your projects (JSON or PDF format, delivered within 30 days)." },
            { right: "Correction", desc: "Request correction of any inaccurate personal or project data." },
            { right: "Deletion ('Right to be Forgotten')", desc: "Request deletion of your account and associated data. Note: Sovereign 144 hashes and financial records may be retained for the 7-year regulatory period." },
            { right: "Portability", desc: "Receive your project data in machine-readable format (JSON/CSV) for transfer to another platform." },
            { right: "Objection to Automated Decisions", desc: "Request human review of any AI consensus result that has been used in a contractual context (e.g., a progress claim)." },
            { right: "Withdraw Consent", desc: "Withdraw consent for any processing based on consent at any time, without affecting prior lawful processing." },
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
        <P>To exercise any right, email <Highlight>privacy@guardianposse.com</Highlight> or use the Settings → Data & Privacy panel in the application.</P>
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
                { type: "Construction Photos", period: "36 months (configurable)", basis: "Contractual necessity" },
                { type: "MARSSIM Survey Data", period: "7 years minimum", basis: "Regulatory obligation (NRC/EPA/DOE)" },
                { type: "Progress Claims & BOQ", period: "7 years", basis: "Tax & contract law" },
                { type: "Sovereign 144 Hashes", period: "Indefinite (audit trail)", basis: "Contractual necessity" },
                { type: "AI Analysis Logs", period: "36 months", basis: "Legitimate interest" },
                { type: "Account Data", period: "Account lifetime + 12 months", basis: "Contractual necessity" },
                { type: "Anonymised Usage Data", period: "Indefinite", basis: "Legitimate interest" },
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

      <SectionBlock title="7. Contact & Complaints" icon={<BookOpen className="w-4 h-4" />}>
        <P>Our <Highlight>Data Protection Officer (DPO)</Highlight> can be reached at <Highlight>privacy@guardianposse.com</Highlight>. We aim to respond to all privacy inquiries within 5 business days.</P>
        <P>If you believe we have not adequately addressed a privacy concern, you have the right to lodge a complaint with your national data protection authority — in Australia, the <Highlight>Office of the Australian Information Commissioner (OAIC)</Highlight> at oaic.gov.au.</P>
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
        <KeyPoint type="green">AI-generated measurements are advisory. You are responsible for verifying quantities before submitting progress claims. Guardian Posse QS assists — it does not replace — a licensed Quantity Surveyor for contractual certification.</KeyPoint>
        <KeyPoint type="blue">Sovereign 144 verification provides cryptographic integrity proof, not legal certification. For court-admissible QS reports, engage a certified QS professional.</KeyPoint>
        <KeyPoint type="yellow">You retain full ownership of your construction photos, BOQ data, and measurement records. We don't claim any intellectual property rights over your project data.</KeyPoint>
        <KeyPoint type="orange">MARSSIM radiation survey data must be independently reviewed by a qualified Radiation Protection Surveyor before regulatory submission to NRC, EPA, DOE, or DoD.</KeyPoint>
      </div>

      <SectionBlock title="1. Acceptance of Terms" icon={<FileText className="w-4 h-4" />}>
        <P>By creating an account or using Guardian Posse QS ("the Platform"), you agree to be bound by these Terms of Service ("Terms"). If you are using the Platform on behalf of an organisation, you represent that you have authority to bind that organisation to these Terms.</P>
        <P>These Terms are governed by the laws of <Highlight>New South Wales, Australia</Highlight>, without regard to conflict of law principles. Any dispute shall be resolved through binding arbitration in Sydney, NSW, unless you are an EU consumer, in which case EU consumer protection laws apply.</P>
      </SectionBlock>

      <SectionBlock title="2. Platform Description & Limitations" icon={<Cpu className="w-4 h-4" />}>
        <P>Guardian Posse QS is an AI-assisted quantity surveying tool. The Platform:</P>
        <Ul items={[
          "Analyses construction photographs using multi-model AI vision with 4-agent consensus",
          "Generates measurement estimates, BOQ comparisons, and progress claim suggestions",
          "Manages MARSSIM radiation survey data per EPA/NRC/DOE/DoD frameworks",
          "Produces Sovereign 144 cryptographic verification hashes for data integrity",
        ]} />
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4 space-y-2">
          <p className="text-xs font-bold text-orange-400 flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Important Limitation</p>
          <p className="text-xs text-muted-foreground leading-relaxed">AI measurements are <span className="text-foreground font-medium">estimates based on photographic evidence</span>. They are subject to photo quality, lighting conditions, obscured items, and AI model limitations. Guardian Posse QS outputs should be treated as a <span className="text-foreground font-medium">decision-support tool</span>, not as a substitute for on-site physical measurement by a qualified professional where contractual accuracy is required.</p>
        </div>
      </SectionBlock>

      <SectionBlock title="3. Your Responsibilities" icon={<Users className="w-4 h-4" />}>
        <P>As a Platform user, you are responsible for:</P>
        <Ul items={[
          "Ensuring you have the right to upload construction photos (site owner permission, photographer rights, privacy obligations to workers pictured)",
          "Verifying AI-generated quantities before submitting progress claims to principals or certifiers",
          "Obtaining independent qualified review of MARSSIM results before regulatory submission",
          "Maintaining the security of your account credentials",
          "Ensuring your use complies with all applicable construction contracts, workplace laws, and site safety regulations",
          "Notifying us immediately of any security breach or unauthorised account access",
        ]} />
      </SectionBlock>

      <SectionBlock title="4. Intellectual Property" icon={<Shield className="w-4 h-4" />}>
        <P><Highlight>Your Data:</Highlight> You retain all intellectual property rights in your construction photos, BOQ data, project records, and measurement results. You grant Guardian Posse a limited licence to process this data solely to provide the Platform services.</P>
        <P><Highlight>Our Platform:</Highlight> The Guardian Posse QS software, AI models, consensus algorithms, Sovereign 144 system, branding, and platform architecture are proprietary to Guardian Posse Pty Ltd. You may not reverse-engineer, copy, or resell any part of the Platform.</P>
        <P><Highlight>Feedback:</Highlight> If you provide feedback, suggestions, or feature requests, you grant us a royalty-free licence to implement those ideas in the Platform without obligation of compensation.</P>
      </SectionBlock>

      <SectionBlock title="5. Payment & Plans" icon={<Scale className="w-4 h-4" />}>
        <P>Guardian Posse QS is available on subscription plans billed monthly or annually. All prices are in AUD and exclude GST unless stated otherwise. By subscribing:</P>
        <Ul items={[
          "Fees are charged at the start of each billing cycle",
          "Annual plans receive a 20% discount and are non-refundable after 30 days",
          "Monthly plans may be cancelled at any time; access continues to the end of the paid period",
          "Overage charges for storage or AI analysis beyond plan limits are billed monthly in arrears",
          "All pricing changes are communicated with 30 days' notice",
        ]} />
      </SectionBlock>

      <SectionBlock title="6. Liability & Indemnity" icon={<AlertTriangle className="w-4 h-4" />}>
        <div className="bg-card border border-border/50 rounded-lg p-4 space-y-3">
          <P>To the maximum extent permitted by law, Guardian Posse's liability for any claim arising from use of the Platform is limited to the <Highlight>fees paid in the 12 months preceding the claim</Highlight>.</P>
          <P>We exclude liability for:</P>
          <Ul items={[
            "Errors in AI measurement estimates submitted in progress claims without independent verification",
            "Regulatory non-compliance arising from unreviewed MARSSIM survey outputs",
            "Loss of data due to circumstances beyond our reasonable control",
            "Third-party AI model provider outages affecting consensus analysis",
            "Indirect, consequential, or punitive damages of any kind",
          ]} />
          <P>You agree to <Highlight>indemnify and hold harmless</Highlight> Guardian Posse from claims arising from your use of the Platform in breach of these Terms or applicable law.</P>
        </div>
      </SectionBlock>

      <SectionBlock title="7. Termination" icon={<Server className="w-4 h-4" />}>
        <P>Either party may terminate these Terms at any time. Upon termination:</P>
        <Ul items={[
          "Your access to the Platform ceases at the end of your current billing period",
          "You may export your project data in JSON/CSV format within 90 days of termination",
          "After 90 days, data is deleted from active systems (regulatory retention periods apply)",
          "Sovereign 144 audit hashes in the immutable ledger cannot be deleted",
          "Accrued payment obligations survive termination",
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
        <KeyPoint type="green">Use Guardian Posse QS for legitimate construction quantity surveying, MARSSIM radiation surveys, and project documentation.</KeyPoint>
        <KeyPoint type="orange">Do not attempt to extract, reverse-engineer, or abuse the AI models, consensus algorithms, or Sovereign 144 system.</KeyPoint>
      </div>

      <SectionBlock title="Permitted Uses" icon={<CheckCircle2 className="w-4 h-4" />}>
        <Ul items={[
          "Uploading genuine construction site photographs for AI quantity surveying analysis",
          "Managing MARSSIM radiation surveys per applicable regulatory frameworks (EPA, NRC, DOE, DoD)",
          "Generating progress claims and BOQ reports for legitimate construction contracts",
          "Using the 4-Agent Consensus Engine for independent measurement verification",
          "Sharing project data with authorised project team members, clients, and certifiers",
          "Integrating with Hexagon Multivista, Procore, OpenSpace, and other authorised platforms via official API",
        ]} />
      </SectionBlock>

      <SectionBlock title="Prohibited Uses" icon={<AlertTriangle className="w-4 h-4" />}>
        <P>The following uses are strictly prohibited and may result in immediate account termination:</P>
        <div className="space-y-2">
          {[
            { cat: "Fraudulent Claims", items: ["Uploading photos of work not yet completed to generate false progress claims", "Manipulating AI inputs to inflate measurement results", "Submitting Sovereign 144-verified results for work known to be incomplete"] },
            { cat: "Privacy Violations", items: ["Uploading photos containing personally identifiable images of workers without consent", "Uploading photos from sites where you do not have permission to photograph", "Using the platform to surveil workers without their knowledge"] },
            { cat: "Platform Abuse", items: ["Attempting to probe, reverse-engineer, or extract the underlying AI models", "Automated bulk requests beyond plan limits without a Data Pipeline agreement", "Using the Platform to generate false regulatory MARSSIM submissions", "Reselling or sublicensing access to the Platform"] },
            { cat: "Security Violations", items: ["Attempting to access other users' project data", "Submitting malicious image files to exploit the AI vision pipeline", "Circumventing authentication or access controls"] },
          ].map(({ cat, items }) => (
            <div key={cat} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground mb-2 flex items-center gap-2"><AlertTriangle className="w-3 h-3 text-orange-400" />{cat}</p>
              <Ul items={items} />
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="Radiation Survey Obligations" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4">
          <p className="text-xs font-bold text-orange-400 mb-2">Regulatory Compliance Requirement</p>
          <p className="text-sm text-muted-foreground leading-relaxed">MARSSIM radiation survey data generated on this platform must be reviewed and certified by a <Highlight>qualified Radiation Protection Surveyor (RPS)</Highlight> before submission to the NRC, EPA, DOE, or DoD. Guardian Posse QS provides data management and statistical tools — it does not constitute a regulatory survey.</p>
        </div>
        <P>Use of the MARSSIM module implies acceptance that:</P>
        <Ul items={[
          "All radiation measurements are entered by qualified personnel using calibrated instruments",
          "Survey designs comply with applicable regulatory guidance (NUREG/CR-5849, EPA 402-R-20-001, DOE-STD-1098)",
          "Statistical results (Wilcoxon Rank Sum, EMC) are independently verified before regulatory use",
          "Any DCGLs entered reflect current approved values for the specific radionuclide and site",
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
          <p className="text-xs font-mono text-primary uppercase tracking-wider">Data Processing Agreement (DPA)</p>
        </div>
        <KeyPoint type="blue">This DPA applies to all users subject to GDPR, Australian Privacy Act, or CCPA. It defines how Guardian Posse processes personal data on your behalf as a data processor.</KeyPoint>
        <KeyPoint type="green">We operate a zero-trust data architecture — each tenant's data is logically isolated. No data is shared between organisations without explicit permission.</KeyPoint>
      </div>

      <SectionBlock title="Data Controller / Processor Relationship" icon={<Users className="w-4 h-4" />}>
        <P>When you use Guardian Posse QS:</P>
        <Ul items={[
          "You are the Data Controller — you determine the purpose and means of processing your project data",
          "Guardian Posse is the Data Processor — we process data on your behalf per your instructions",
          "Vision AI providers (Google, OpenAI, Anthropic, xAI) are Sub-processors — subject to written Sub-processing Agreements",
          "Guardian Posse is also a Data Controller for account data and platform usage analytics",
        ]} />
      </SectionBlock>

      <SectionBlock title="Technical & Organisational Measures (TOMs)" icon={<Lock className="w-4 h-4" />}>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { measure: "Encryption at Rest", detail: "AES-256 encryption for all stored photos, MARSSIM data, BOQ records, and measurement results. Encryption keys managed via Google Cloud KMS with FIPS 140-2 Level 3 HSM." },
            { measure: "Encryption in Transit", detail: "TLS 1.3 minimum for all API communications. Certificate pinning on mobile clients. HSTS enforced on all web endpoints." },
            { measure: "Access Control", detail: "Role-based access control (RBAC) per project. Multi-factor authentication enforced for admin accounts. All access events logged to immutable audit trail." },
            { measure: "Data Isolation", detail: "Tenant isolation via PostgreSQL Row Level Security (RLS). Object storage buckets are per-tenant. Cross-tenant data access is architecturally impossible." },
            { measure: "AI Pipeline Security", detail: "Images are transmitted to vision model providers via point-to-point encrypted API calls. No image caching occurs at sub-processor level. All sub-processors are contractually prohibited from training on customer data." },
            { measure: "Incident Response", detail: "72-hour breach notification to Data Controllers per GDPR Article 33. Security incident log maintained for 3 years. Automated anomaly detection via Security Sentinel agent." },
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

      <SectionBlock title="Sub-processors" icon={<Globe className="w-4 h-4" />}>
        <P>We engage the following sub-processors to deliver the Platform:</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Sub-Processor</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Purpose</th>
                <th className="text-left py-2 text-muted-foreground font-mono">Data Location</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { name: "Google Cloud Platform", purpose: "Infrastructure, object storage, Cloud KMS", location: "Australia / US" },
                { name: "Google Gemini 2.5 Flash", purpose: "DataWizard AI vision analysis", location: "US (no training)" },
                { name: "OpenAI", purpose: "AiOracle GPT-4o vision analysis", location: "US (no training)" },
                { name: "Anthropic", purpose: "ComplianceChief Claude vision analysis", location: "US (no training)" },
                { name: "xAI", purpose: "SecuritySentinel Grok vision analysis", location: "US (no training)" },
                { name: "Neon / Supabase", purpose: "PostgreSQL database hosting", location: "Australia / US" },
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
        <P>We will notify you 30 days before adding new sub-processors. You may object to new sub-processors; if we cannot accommodate your objection, you may terminate the agreement with a pro-rated refund.</P>
      </SectionBlock>
    </div>
  );
}

// ── COMPLIANCE BADGES ──────────────────────────────────────────────────────
const BADGES = [
  { label: "APP Compliant", sub: "Australian Privacy Act 1988" },
  { label: "GDPR Article 28", sub: "EU Data Processing" },
  { label: "CCPA Ready", sub: "California Consumers" },
  { label: "AES-256 Encrypted", sub: "At rest & in transit" },
  { label: "SOC 2 Type II", sub: "In assessment" },
  { label: "MARSSIM Aligned", sub: "EPA/NRC/DOE/DoD" },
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
                <p className="text-xs font-mono text-muted-foreground">Guardian Posse QS Platform</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground max-w-lg leading-relaxed">
              Transparent, plain-English policies designed for construction professionals. AI-specific clauses cover vision analysis, multi-agent consensus, and radiation survey data handling.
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
          Questions about these policies? Contact <span className="text-primary">legal@guardianposse.com</span>
        </p>
        <p className="text-[10px] font-mono text-muted-foreground/50">
          Guardian Posse QS {VERSION} · {EFFECTIVE_DATE} · These policies are updated periodically. Continued use constitutes acceptance.
        </p>
      </div>
    </div>
  );
}
