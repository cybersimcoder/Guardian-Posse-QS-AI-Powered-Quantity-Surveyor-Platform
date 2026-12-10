import { useState } from "react";
import { Shield, Lock, Eye, FileText, AlertTriangle, CheckCircle2, ChevronRight, Download, Globe, Cpu, Database, BookOpen, Scale, Zap, Server, Users, Fingerprint, Radiation, Cookie, CreditCard, XCircle, RefreshCw, Building2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { exportLegalPDF } from "@/lib/export-legal-pdf";
import nucleusPcmNotice from "@/lib/nucleus-pcm-installation-notice.json";

type Tab = "privacy" | "terms" | "cookies" | "acceptable-use" | "dpa" | "regulation" | "payments" | "software-license" | "government-contracts" | "security-policy";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "privacy",              label: "Privacy Policy",      icon: <Lock className="w-3.5 h-3.5" /> },
  { id: "terms",                label: "Terms of Service",    icon: <Scale className="w-3.5 h-3.5" /> },
  { id: "cookies",              label: "Cookies & Storage",   icon: <Cookie className="w-3.5 h-3.5" /> },
  { id: "acceptable-use",       label: "Acceptable Use",      icon: <Shield className="w-3.5 h-3.5" /> },
  { id: "dpa",                  label: "Data Processing",     icon: <Database className="w-3.5 h-3.5" /> },
  { id: "regulation",           label: "Reg Compliance",      icon: <Radiation className="w-3.5 h-3.5" /> },
  { id: "payments",             label: "Payments & Refunds",  icon: <CreditCard className="w-3.5 h-3.5" /> },
  { id: "software-license",     label: "Software License",    icon: <FileText className="w-3.5 h-3.5" /> },
  { id: "government-contracts", label: "Gov Contract",        icon: <Building2 className="w-3.5 h-3.5" /> },
  { id: "security-policy",      label: "Security Policy",     icon: <Shield className="w-3.5 h-3.5" /> },
];

const EFFECTIVE_DATE = "23 November 2026";
const VERSION = "v4.14.0";
const COMPANY = "Guardian Posse, LLC";
const PLATFORM = "guardianposse.com";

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

function P({ children, className }: { children: React.ReactNode; className?: string }) {
  return <p className={`leading-7 ${className ?? ""}`}>{children}</p>;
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

function NucleusPcmNotice({ kind }: { kind: "privacy" | "terms" }) {
  return (
    <SectionBlock title="Nucleus / PCM Sovereign Installation Supplement" icon={<Server className="w-4 h-4" />}>
      <P>Notice version: {nucleusPcmNotice.version}. {nucleusPcmNotice.reviewStatus}</P>
      {nucleusPcmNotice[kind].map(text => <P key={text}>{text}</P>)}
    </SectionBlock>
  );
}

// ── PRIVACY POLICY ─────────────────────────────────────────────────────────
function PrivacyPolicy() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Zap className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Plain English Summary</p>
        </div>
        <KeyPoint type="green">Site investigation photos, radiation survey data, and OT/ICS configuration management data are processed by AI agents solely to support quantity surveying, nuclear decommissioning progress documentation, and cybersecurity posture management for the Client's licensed facility. We never sell your data or use it to train AI models.</KeyPoint>
        <KeyPoint type="green">Sovereign 144 hashes are one-way cryptographic fingerprints — they verify data integrity but cannot reconstruct your original data.</KeyPoint>
        <KeyPoint type="blue">AI analysis runs across four genuinely different model families (Grok Vision, GPT-5, Gemini 2.5 Flash, Claude Sonnet) via enterprise agreements — no training on your data. A Guardian Posse relay connects this platform to gpcybersecurity.com for task orchestration; measurement results submitted to that relay are governed by the same data handling standards described here.</KeyPoint>
        <KeyPoint type="yellow">Radiation survey measurements and financial BOQ data are encrypted at rest (AES-256) and in transit (TLS 1.3). Retention is 10 years minimum per NRC decommissioning record requirements and applicable state law.</KeyPoint>
        <KeyPoint type="orange">Access to each project environment is restricted exclusively to personnel authorised by the Client and the Consultant of record. No cross-project data access is possible.</KeyPoint>
      </div>

      <SectionBlock title="1. Who We Are" icon={<Users className="w-4 h-4" />}>
        <P><Highlight>{PLATFORM}</Highlight> is an AI-native engineering intelligence platform operated by <Highlight>{COMPANY}</Highlight>. The platform delivers two integrated services: (1) the <Highlight>Guardian QS</Highlight> nuclear decommissioning project management suite — deployed on behalf of each <Highlight>Client organization</Highlight> (the NRC or Agreement State licensee) and managed by a designated <Highlight>Consultant of record</Highlight> (the licensed Radiation Protection Surveyor or Quantity Surveyor contracted to the Client); and (2) <Highlight>Kojie Tools</Highlight>, a publicly accessible library of 263 free engineering calculators spanning nuclear decommissioning, electrical, mechanical, computer, civil, data center, construction management, project controls, oil &amp; gas, software engineering, industrial engineering, and SCADA/controls disciplines across 19 engineering domains.</P>
        <P>Our data controller contact is available at <Highlight>kojie@guardianposse.com</Highlight>. This platform operates under the laws of the <Highlight>State of Arkansas</Highlight>, applicable federal regulations including <Highlight>10 CFR Part 20</Highlight> (NRC Standards for Protection Against Radiation), and the radiation protection regulations of the relevant Agreement State. Where federal NRC regulations and state regulations conflict, the more stringent standard applies to radiation data handling. Nuclear project retention obligations do not automatically apply to free calculator inputs or every host telemetry measurement. This Privacy Policy covers the Guardian QS project environment and the Sovereign Nucleus / PCM processing described in the supplement below; collection and applicable obligations depend on the deployment and workflow.</P>
        <P>Each Guardian QS Client engagement is governed by a separate Service Agreement that defines project scope, applicable isotopes, DCGL values, and regulatory jurisdiction. Nothing in this Privacy Policy modifies or supersedes those project-specific obligations.</P>
      </SectionBlock>
      <NucleusPcmNotice kind="privacy" />

      <SectionBlock title="Private Access and Hosting" icon={<Shield className="w-4 h-4" />}>
        <P>Where private network or VPN access is enabled, access administration may involve account or device identifiers, network addresses, connection events, and security audit records. These records support access control, troubleshooting, and incident investigation. The deployment-specific notice or agreement identifies the operator and applicable providers, what records they receive, and their retention and deletion arrangements.</P>
        <P>Data handled by a customer-managed local installation is distinct from data sent to a hosted service. Check the deployment-specific notice before enabling a hosted connection or relay. A private connection does not establish where all connected services process or retain data.</P>
      </SectionBlock>

      <SectionBlock title="2. Data We Collect" icon={<Database className="w-4 h-4" />}>
        <P>We collect the following categories of information within the platform on behalf of each Client project. All data is stored in a logically isolated per-project tenant environment:</P>
        <div className="grid grid-cols-1 gap-3 not-prose">
          {[
            { label: "Site Investigation Photos", detail: "High-resolution site photographs uploaded from the Client facility for AI quantity surveying, MARSSIM documentation, and decommissioning progress evidence. Photos are stored in Google Cloud Storage (GCS) — US-region encrypted buckets operated by Google LLC under SOC 2 Type II and ISO 27001 certifications — via time-limited HTTPS presigned URLs. Uploads go directly from the user's device to GCS; the platform server never handles raw photo bytes in transit. Upon registration, photos are automatically processed by a server-side Smart Compression engine (Sharp / libvips): images are normalized to progressive JPEG at 90% quality, auto-rotated to correct orientation, and stripped of EXIF camera metadata — however GPS coordinates and capture datetime are preserved in the platform database for site intelligence purposes. Full image resolution is maintained throughout to ensure AI vision OCR quality is unaffected. Each photo object is access-controlled by project-level ACL policies; no cross-project photo access is possible. Photos are tagged by building, wing, floor, and survey unit. EXIF metadata extracted at upload (GPS, capture date) is stored in the platform database and treated as project site data.", sensitive: false },
            { label: "Radiation Survey Data", detail: "MARSSIM measurements for the isotopes specified in the Client's project scope (e.g. C-14, H-3, Cs-137). Includes survey unit classifications (Class 1/2/3), Wilcoxon Rank Sum and Sign Test results, and hot-zone records. Treated as sensitive nuclear materials data under 10 CFR Part 20 and applicable Agreement State regulations.", sensitive: true },
            { label: "Bill of Quantities (BOQ) & Progress Claims", detail: "Project financial data including unit rates, approved quantities, milestone values, and completion percentages under the Client contract. Treated as sensitive contract data accessible only to authorised project personnel.", sensitive: true },
            { label: "Project & Survey Unit Metadata", detail: "Survey unit IDs, floor and room designations, surface material classifications, scan team assignments, and radiological assessment records for the Client facility.", sensitive: false },
            { label: "AI Interaction Logs", detail: "Queries submitted to the 4-Agent Consensus Engine (SecuritySentinel/Grok, AiOracle/GPT-5, DataWizard/Gemini, ComplianceChief/Claude), agent responses, consensus calculations, confidence scores, and Sovereign 144 verification hashes. Retained for audit trail purposes per NRC decommissioning record requirements.", sensitive: false },
            { label: "Account & Usage Data", detail: "Authorised user name, work email, role, organization, and session metadata (browser type, IP address anonymised after 90 days, pages visited, feature usage). Used for platform security, access control, and improvement only.", sensitive: false },
            { label: "Project Site Address (EPA Facility Search)", detail: "When a Guardian QS user clicks the 'EPA Facility Search' button in the New Project modal, the address or ZIP code they have typed is transmitted to two external US government services: (1) the US Census Bureau Geocoder (geocoding.geo.census.gov) to resolve the address to a geographic coordinate, and (2) the EPA ECHO system (echo.epa.gov) to retrieve nearby regulated facility records. No personal identity information accompanies this lookup — only the location (address / ZIP) is transmitted. The facility results returned are displayed in the modal for the user's convenience and are not stored on platform servers unless the user proceeds to save the project. This lookup is initiated solely by the user clicking the EPA button and does not occur automatically.", sensitive: false },
            { label: "Project Schedules (Primavera P6 XER, CSV, XLSX)", detail: "Schedule files up to 50 MB are accepted by the Schedule Intelligence module. The platform parses the XER tables (PROJECT, TASK, TASKPRED, WBS, RSRC) and persists per-activity records — task codes, names, planned/actual start and finish dates, durations, float, percent complete, WBS path, and any resource assignment labels present in the file. The original parsed text is retained alongside a structured snapshot row. Snapshots may be 'global' (uploader-only access) or attached to a specific project (project access rules apply). Schedule files frequently contain personnel resource names, contractor company names, and facility-specific activity descriptions — uploaders are responsible for ensuring they have authority to share this content with the platform and its AI sub-processors. Schedules can be promoted into a new project (creating a qs_projects row whose owner is the authenticated uploader); no other personal data is derived from the file in that flow.", sensitive: true },
            { label: "Compliance Posture Repository — CRTA-Anchored Documents", detail: "When the Compliance Posture Repository feature is used, the platform stores: the document identifier and source system (SpiderClaw, OTComply, or Manual), a SHA-256 content hash of the compliance document, a VeriGate CRTA cryptographic receipt (HMAC-SHA256 chain anchoring the hash to a tamper-evident sequence), and Engineering Change Order (ECO) records including the requestor description, approver identity, and approval/rejection timestamp. The raw document body is not stored by the server — only the content hash and associated CRTA receipt chain are persisted. CRTA receipts are immutable once written; any modification requires a formal ECO workflow with admin approval. Receipt data may be synced to gpcybersecurity.com via the MARKETING_API_KEY credential (same Guardian Posse, LLC legal entity) as disclosed in the GP Relay section of the DPA tab.", sensitive: false },
            { label: "On-Premises Pi Network Scan Data — Device Discovery", detail: "When the SpiderClaw Offline Business Ops module is deployed on a Raspberry Pi, the Pi agent reads the OS ARP table (/proc/net/arp) to discover devices on the local network segment. For each device found, the following is recorded in the local database on the Pi: IP address, MAC address (if present), and inferred network interface. The Pi also performs passive TCP SYN port probes on eight known-risk ports (Telnet/23, FTP/21, HTTP/80, HTTP-alt/8080, SMB/445, RDP/3389, VNC/5900, SNMP/161) — no data payload is sent beyond the SYN; the probe only tests reachability. Resulting security findings (device IP, MAC, port, severity, recommendation) are stored locally on the Pi. No raw packet capture or deep-packet inspection is performed. This data is never transmitted off the Pi unless an administrator explicitly uses the GP Sync or Zapier outbound features. The operator deploying a Pi is responsible for ensuring they own or have explicit written authorization to perform passive network discovery on that network segment — see Acceptable Use §4 and Terms §3.", sensitive: true },
            { label: "Offline Business Ops — Task Queue & Workflow Logs", detail: "The Offline Business Ops module stores locally: task title, type (ai_local, zapier, mcp, network_scan, etc.), execution status, priority, source, and the result payload. Workflow definitions (name, trigger type, step configuration) and Zapier webhook registry entries (name, event type, fire count — not payload contents) are also stored. Task payloads submitted to the local Ollama AI agent never leave the Pi. Payloads sent via Zapier outbound webhooks are transmitted to the operator-configured third-party webhook URL as disclosed below.", sensitive: false },
            { label: "GP Sovereign Desktop Agent (LSOA) — Local Operator Telemetry", detail: "When the Local Sovereign Operator Agent (LSOA) desktop agent is deployed, the following is collected and processed exclusively on the operator's local hardware: natural-language operator commands and LSOA action plans; CRTA-sealed action receipts (action type, timestamp, Merkle root, seal tag — no payload contents); Local Action Guard (LAG) approval queue entries including intent classification and risk score (0–100); inside-LAN Pi discovery data as described above; and Ollama inference logs (prompt token count, model used, latency — no raw prompt text). Action receipts are transmitted to the platform audit ledger only when the operator explicitly enables relay sync via the LSOA settings panel. LSOA inference runs entirely offline on the operator's hardware using Ollama — no query text is transmitted to Guardian Posse or any AI provider unless the operator manually enables the hosted-AI fallback mode. The operator deploying LSOA accepts full responsibility for the scope of access configured (file system paths, MCP-connected services, network interfaces, M365/Zapier integration scopes).", sensitive: true },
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
            { name: "SecuritySentinel", model: "xAI Grok-2 Vision", role: "Image integrity & chain of custody verification" },
            { name: "AiOracle", model: "OpenAI GPT-5 Vision", role: "Object identification & predictive estimation" },
            { name: "DataWizard", model: "Google Gemini 2.5 Flash Vision", role: "Statistical analysis & BOQ correlation (Gemini native API)" },
            { name: "ComplianceChief", model: "Anthropic Claude Sonnet Vision", role: "MARSSIM standards validation & precise measurement (Claude native API)" },
          ].map(agent => (
            <div key={agent.name} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground">{agent.name}</p>
              <p className="text-[10px] font-mono text-primary mb-1">{agent.model}</p>
              <p className="text-[10px] text-muted-foreground">{agent.role}</p>
            </div>
          ))}
        </div>
        <P>Each vision model provider processes data under <Highlight>enterprise API agreements that prohibit training on customer data</Highlight>. Data is transmitted over TLS 1.3, processed in-memory, and not stored by the model provider. Sub-processor agreements include explicit data processing addenda available to the Client and Consultant on request.</P>
        <P>Site photos and survey records are <Highlight>retained on platform infrastructure for 10 years</Highlight> from project completion per NRC decommissioning record requirements (10 CFR 50.75(g)) and applicable state obligations. The Client may request earlier deletion of non-regulatory records at any time.</P>

        <div className="bg-background/50 border border-border rounded-lg p-3 mt-2">
          <p className="text-xs font-bold text-foreground mb-1.5">Text-mode LLM use (Schedule Q&amp;A, Site Intelligence Brief, document chat)</p>
          <p className="text-xs text-muted-foreground leading-relaxed">In addition to vision analysis, the Platform uses the same enterprise LLM providers (xAI Grok, OpenAI GPT-5, Google Gemini, Anthropic Claude) in <Highlight>text mode</Highlight> to answer natural-language questions about uploaded schedules (Primavera P6 XER), the Site Intelligence Brief, and other parsed documents. When a user asks a schedule question, the Platform sends a deterministic, structured context block — project header, summary statistics, schedule diff stats, and the activity rows most relevant to the question (task code, name, dates, float, status) — together with the user's question to the selected provider. The provider returns a text answer that is shown to the user and is <Highlight>not retained in the AI Interaction Log beyond the request</Highlight> unless the user explicitly saves it. The same no-training enterprise contracts apply.</p>
        </div>

        <div className="bg-background/50 border border-border rounded-lg p-3 mt-2">
          <p className="text-xs font-bold text-foreground mb-1.5">VeriGate verification gate &amp; statistical gating</p>
          <p className="text-xs text-muted-foreground leading-relaxed">Consensus outputs pass through <Highlight>VeriGate</Highlight>, a two-tier verification gate, before any value is cited. An edge tier renders a fast, deterministic verdict; a deferred core tier independently re-derives the verdict from the source payload, fails closed on any mismatch, and never trusts a receipt's self-reported result. Agent outputs must additionally clear four statistical gates — Coefficient of Variation (CV), Modified Z-score, Fleiss' Kappa (κ), and Quorum — and any failure is recorded as UNVERIFIED in the AI Interaction Log rather than published. These verification mechanisms process derived numeric and categorical results only; they introduce no new collection or transmission of personal data beyond what is described in this Policy.</p>
        </div>
      </SectionBlock>

      <SectionBlock title="4. Sovereign 144 Verification" icon={<Fingerprint className="w-4 h-4" />}>
        <P>The Sovereign 144 system produces a <Highlight>SHA-256 cryptographic hash</Highlight> of every verified measurement result. This hash is:</P>
        <Ul items={[
          "One-directional: the hash cannot be used to reconstruct your original data",
          "Tamper-evident: any change to the underlying measurement data produces a completely different hash",
          "Stored in our audit database for regulatory record-keeping per NRC and applicable state decommissioning requirements",
          "Included in exported PDF progress claims and MARSSIM reports for independent third-party verification",
        ]} />
        <P>The hash itself is <Highlight>not personal data</Highlight> — it contains no identifiable information and cannot be used to identify individuals.</P>
      </SectionBlock>

      <SectionBlock title="5. Your Rights (Data Access)" icon={<Scale className="w-4 h-4" />}>
        <P>The Client and the Consultant of record, as authorised parties to the platform, have the following rights over project data:</P>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { right: "Full Export", desc: "Request a complete export of all project data including survey records, BOQ, progress claims, and AI analysis logs in JSON or PDF format." },
            { right: "Record Correction", desc: "Request correction of any inaccurate project, survey, or financial data maintained on the platform." },
            { right: "Project Termination", desc: "Upon contract completion or termination, receive all project data in machine-readable format. Note: NRC/state regulatory records are retained for 10 years regardless." },
            { right: "AI Decision Review", desc: "Request human review of any 4-Agent Consensus result used in a contractual context (e.g. a progress claim valuation or MARSSIM statistical determination)." },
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
        <P>To exercise any right, email <Highlight>kojie@guardianposse.com</Highlight> or contact your Consultant of record's project representative.</P>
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
                { type: "Site Investigation Photos", period: "10 years post-project", basis: "10 CFR 50.75(g) — NRC decommissioning records" },
                { type: "MARSSIM Survey Data", period: "10 years minimum", basis: "NRC / Agreement State regulatory obligation" },
                { type: "Schedule Snapshots (XER / CSV / XLSX)", period: "Project lifetime + 24 months (deletable by uploader at any time)", basis: "Contractual necessity — programme intelligence & baseline diff" },
                { type: "Progress Claims & BOQ", period: "7 years", basis: "Arkansas contract law / IRS records (or applicable jurisdiction)" },
                { type: "Sovereign 144 Hashes", period: "Indefinite (audit trail)", basis: "NRC decommissioning audit requirements" },
                { type: "AI Consensus Logs", period: "10 years", basis: "NRC decommissioning record requirements" },
                { type: "Account & Access Data", period: "Project lifetime + 24 months", basis: "Contractual necessity / security audit" },
                { type: "Anonymised Usage Data", period: "Indefinite", basis: "Legitimate interest — platform improvement" },
                { type: "Compliance Posture Repository — CRTA Receipts & ECO Records", period: "Indefinite (immutable audit chain)", basis: "Contractual necessity — compliance evidence integrity; tamper-evident chain cannot be truncated without breaking chain continuity" },
                { type: "Pi Network Scan Findings (device IP/MAC, open ports)", period: "Project lifetime + 24 months (deletable by admin)", basis: "Operational security necessity — network posture record; personal data component (MAC address) deletable on request" },
                { type: "Offline Task Queue & Workflow Run Logs", period: "90 days rolling (auto-purged)", basis: "Operational necessity — task audit trail; no regulatory retention requirement" },
                { type: "LSOA Action Receipts (CRTA-sealed, relay-synced)", period: "Indefinite (immutable audit chain)", basis: "Contractual necessity — CRTA receipt chain cannot be truncated; governs operator accountability for autonomous agent actions" },
                { type: "LSOA LAG Approval Queue Entries", period: "Project lifetime + 24 months (deletable by admin)", basis: "Operational security — human-in-the-loop governance audit; personal data component (approver identity) deletable on request" },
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
        <P>Our data contact can be reached at <Highlight>kojie@guardianposse.com</Highlight>. For project-specific inquiries, contact your designated Consultant of record. We aim to respond to all inquiries within 5 business days.</P>
        <P>Regulatory data inquiries related to NRC license termination or Agreement State decommissioning approvals should be directed to the <Highlight>Consultant of record</Highlight> as the licensed submitting entity. Kojie provides data management tools — it does not hold regulatory authority.</P>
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
        <KeyPoint type="green">AI-generated measurements and MARSSIM statistical outputs are advisory decision-support tools. The Consultant of record (the licensed Radiation Protection Surveyor) bears responsibility for final regulatory determination and submission to the applicable Agreement State and NRC.</KeyPoint>
        <KeyPoint type="blue">Sovereign 144 verification provides cryptographic integrity proof for audit trail purposes — it is not a substitute for regulatory certification by a licensed RPS or Quantity Surveyor.</KeyPoint>
        <KeyPoint type="yellow">The Client retains full ownership of all project data, survey records, and decommissioning documentation. {COMPANY} does not claim any intellectual property rights over project data.</KeyPoint>
        <KeyPoint type="orange">All MARSSIM radiation survey data must be independently reviewed and certified by the Consultant of record before submission to the applicable Agreement State or to the NRC under 10 CFR 20.1402.</KeyPoint>
        <KeyPoint type="blue">Live economic and regulatory data displayed in Kojie Tools (EIA electricity rates, BLS CPI/PPI, US Treasury yields, EPA RadNet ambient gamma) is sourced from US government public APIs and is provided for reference only. This data may lag real-world conditions by up to 60 days and should not be used as the sole basis for any financial or engineering decision.</KeyPoint>
      </div>

      <SectionBlock title="1. Acceptance of Terms" icon={<FileText className="w-4 h-4" />}>
        <P>By accessing or using {PLATFORM} ("the Platform"), you agree to be bound by these Terms of Service ("Terms"). The Platform encompasses two service tiers: (a) the <Highlight>Guardian QS</Highlight> nuclear decommissioning project management suite, access to which is restricted to personnel authorised under the applicable Client / Consultant service agreement for the specified decommissioning project; and (b) <Highlight>Kojie Tools</Highlight>, 263 free engineering calculators across 19 engineering domains accessible without registration, covering nuclear decommissioning, electrical, mechanical, computer, civil, data center, construction management, project controls, oil &amp; gas, software engineering, industrial engineering, and SCADA/controls disciplines. These Terms apply to both tiers. Regulatory obligations described in §2 apply exclusively to Guardian QS project data and do not apply to use of the free Kojie Tools calculators.</P>
        <P>These Terms are governed by the laws of the <Highlight>State of Arkansas</Highlight>, without regard to conflict of law principles. Any dispute arising from use of this Platform shall be subject to the exclusive jurisdiction of the courts of <Highlight>Pulaski County, Arkansas</Highlight>.</P>
      </SectionBlock>
      <NucleusPcmNotice kind="terms" />

      <SectionBlock title="Private Access and Restricted Data" icon={<Shield className="w-4 h-4" />}>
        <P>Use private access only for the accounts, devices, and workspaces your organization authorizes. Report lost access or suspected misuse to your administrator so access can be suspended or revoked. A working VPN connection is not permission to upload restricted government data.</P>
        <P>Do not transfer Controlled Unclassified Information (CUI) or other restricted government data unless the applicable written agreement explicitly permits that data type and identifies the approved service boundary and handling requirements. Use of a cloud provider or private network does not itself establish FedRAMP authorization for this platform or its connected services.</P>
      </SectionBlock>

      <SectionBlock title="2. Platform Description & Limitations" icon={<Cpu className="w-4 h-4" />}>
        <P>{PLATFORM} is an AI-assisted quantity surveying, nuclear decommissioning management, and OT/ICS cybersecurity assurance platform. For each Client project, the Platform:</P>
        <Ul items={[
          "Analyses site investigation photographs using 4-Agent Consensus AI (SecuritySentinel, AiOracle, DataWizard, ComplianceChief) for progress documentation",
          "Manages MARSSIM radiation survey data for the isotopes specified in the Client's project scope across the licensed facility",
          "Applies NRC MARSSIM methodology (NUREG-1575) and NUREG-1757 for decommissioning survey design and statistical evaluation",
          "Tracks survey units with Class 1/2/3 designations and enforces project-specific DCGL_W thresholds",
          "Ingests Primavera P6 XER (and CSV / XLSX) schedules up to 50 MB, produces baseline-vs-current diffs, and answers natural-language schedule questions via the Schedule Intelligence module; schedule snapshots may be promoted into new projects with metadata pre-filled from the XER header",
          "Generates progress claims against the Client contract across agreed payment milestones",
          "Produces Sovereign 144 cryptographic verification hashes for decommissioning audit trail integrity",
          "Operates the PCM^RTOS governance engine (890+ filed patent-pending inventions across 100+ patent families) providing cryptographically receipted configuration management for OT/ICS and nuclear D&D environments — covering PLC firmware integrity, control network topology anchoring, Safety Instrumented System receipts, autonomous drone command governance, frequency sovereignty, sovereign mesh comms, satellite C2, post-quantum messaging, and AI agent governance chains — mapped to ISA/IEC 62443, IEC 61511, NERC CIP-005/010/013, 10 CFR 73.54, CMMC L2, and NIST AI RMF",
          "Provides nuclear I&C cybersecurity posture documentation mapped to 10 CFR 73.54, 10 CFR 50 Appendix B (Criteria V, XVI, XVII), NRC Regulatory Guide 5.71, and NUREG-0800 BTP 7-14",
          "Deploys the GP Sovereign Desktop Agent (LSOA) — a local-first AI operator for OT/ICS and regulated environments; the LSOA runs Ollama-based inference on the operator's own hardware, gates every action through the Local Action Guard (LAG) human-approval queue, and submits CRTA-sealed action receipts to the platform audit ledger only when the operator explicitly enables relay sync",
        ]} />
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4 space-y-2">
          <p className="text-xs font-bold text-orange-400 flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Critical Regulatory Limitation — Guardian QS</p>
          <p className="text-xs text-muted-foreground leading-relaxed">Kojie outputs — including MARSSIM statistical evaluations, Wilcoxon Rank Sum results, survey unit pass/fail determinations, and BOQ quantity assessments — are <span className="text-foreground font-medium">decision-support tools only</span>. They are not certified regulatory submissions. <span className="text-foreground font-medium">The Consultant of record</span>, as the licensed Radiation Protection Surveyor and Quantity Surveyor, must independently review and certify all data before submission to the applicable Agreement State or NRC license termination proceedings under 10 CFR 20.1402.</p>
        </div>
        <div className="bg-blue-500/5 border border-blue-500/20 rounded-lg p-4 space-y-2">
          <p className="text-xs font-bold text-blue-400 flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Kojie Tools — Free Calculator Disclaimer (All Disciplines)</p>
          <p className="text-xs text-muted-foreground leading-relaxed">The Kojie Tools free calculators — spanning nuclear, electrical, mechanical, civil, data center, project controls, oil &amp; gas, and medical physics disciplines — are provided for educational and reference purposes only. They are not a substitute for engineering licensure, professional judgment, or site-specific analysis by a qualified engineer or licensed health physicist. <span className="text-foreground font-medium">Medical physics calculators</span> (Source Geometry, Dose Rate &amp; Stay Time, and radioactive decay tools) covering 10 CFR 35-regulated isotopes (I-131, Ir-192, I-125, Pd-103, F-18) are pre-calculation reference aids only — they are not certified clinical treatment planning systems, patient release determination instruments, or medical device software. All medical physics outputs must be verified by a qualified medical physicist or licensed authorised user before clinical application. No patient-identifiable information is collected or processed by Kojie Tools. For HIPAA-regulated environments, do not enter any protected health information (PHI) into any Kojie Tools calculator field.</p>
        </div>
      </SectionBlock>

      <SectionBlock title="3. User Responsibilities" icon={<Users className="w-4 h-4" />}>
        <P>Authorised platform users (Consultant staff and designated Client personnel) are responsible for:</P>
        <Ul items={[
          "Ensuring all radiation measurements are made by qualified personnel using calibrated instrumentation approved under the applicable Agreement State regulations",
          "Using LSC (liquid scintillation counting) as the exclusive measurement method for H-3 — H-3 is NOT scannable and direct scan data for H-3 must not be entered",
          "Verifying MARSSIM survey results and DCGL compliance before any regulatory submission",
          "Independently certifying AI-generated quantity assessments before submitting progress claims to the Client",
          "Maintaining the security of platform credentials — access is limited to personnel with a documented need-to-know for the specific project",
          "Ensuring site photographs comply with Client facility biosafety and radiation safety protocols",
          "Notifying {COMPANY} immediately of any security breach or unauthorised access",
          "Ensuring that any Raspberry Pi running SpiderClaw Offline Business Ops is deployed only on networks that the operator owns or for which the operator holds explicit written authorization from the network owner — passive network scanning, even without sending data payloads, constitutes network activity that may be regulated or prohibited without authorization",
          "Ensuring that Zapier webhook URLs registered in the Offline Business Ops module do not transmit regulated data categories (MARSSIM radiation survey records, personally identifiable information, HIPAA-regulated health data, or classified information) unless the Zapier automation is separately reviewed and authorized for those data types",
          "Reviewing and approving all network security findings and agentic task queue items before execution — the platform surfaces these in the Approvals tab and requires explicit human approval before any network-touching action is taken; approvals constitute the operator's authorization for those actions",
          "Understanding that agentic tasks executed by a local Ollama model on a Pi are not reviewed, moderated, or audited by {COMPANY} — the operator accepts full responsibility for the outputs of locally-running AI agents",
          "Ensuring that the GP Sovereign Desktop Agent (LSOA) is deployed only in environments the operator controls — the agent has access to local network interfaces, file system paths, and MCP-connected services as configured by the operator, and the operator is solely responsible for the scope of that access",
          "Not configuring the LSOA to process, transmit, or act on classified information, protected health information (PHI), or export-controlled technical data (EAR/ITAR) without the appropriate clearances, data handling agreements, and agency waivers in place",
          "Reviewing all LSOA action plan proposals in the Local Action Guard (LAG) approval queue before execution — actions approved without review constitute the operator's authorization, and {COMPANY} bears no liability for the downstream effects of those actions",
        ]} />
      </SectionBlock>

      <SectionBlock title="4. Intellectual Property" icon={<Shield className="w-4 h-4" />}>
        <P><Highlight>Client Project Data:</Highlight> The Client retains all intellectual property rights in facility survey data, decommissioning records, site photos, and project documentation. The Consultant retains rights to its survey methodologies and technical interpretations. {COMPANY} has a limited licence to process this data solely to provide platform services under the applicable service agreement.</P>
        <P><Highlight>Platform Software:</Highlight> The {PLATFORM} software, 4-Agent Consensus Engine, MARSSIM management tools, Sovereign 144 verification system, and platform architecture are proprietary to {COMPANY}. Authorised users may not reverse-engineer, copy, or redistribute any part of the platform.</P>
        <P><Highlight>Regulatory Submissions:</Highlight> Final MARSSIM survey reports and decommissioning documentation submitted to the Agreement State or NRC remain the sole responsibility and intellectual property of the Consultant of record as the licensed submitting entity.</P>
      </SectionBlock>

      <SectionBlock title="5. Payment & Subscription" icon={<Scale className="w-4 h-4" />}>
        <P>Platform access is billed via Stripe on the subscription plan selected at registration. Project-specific payment milestones tracked on the platform (e.g. BOQ progress claims) are governed by the separate Client / Consultant service contract and are independent of platform subscription fees.</P>
        <Ul items={[
          "Subscription fees are charged in USD on a monthly or annual basis as selected",
          "All payments are processed securely via Stripe — payment card data is never stored on platform infrastructure",
          "Subscriptions may be cancelled at any time via the billing portal; access continues to the end of the paid period",
          "Project data exports are available for 180 days after cancellation; regulatory records are retained for 10 years per NRC requirements",
          "{COMPANY} reserves the right to update pricing with 30 days' notice to active subscribers",
        ]} />
      </SectionBlock>

      <SectionBlock title="6. Liability & Indemnity" icon={<AlertTriangle className="w-4 h-4" />}>
        <div className="bg-card border border-border/50 rounded-lg p-4 space-y-3">
          <P>To the maximum extent permitted by Arkansas law, {COMPANY}'s liability for any claim arising from use of the Platform is limited to the <Highlight>platform fees paid in the 12 months preceding the claim</Highlight>.</P>
          <P>We exclude liability for:</P>
          <Ul items={[
            "Errors in AI-assisted quantity assessments submitted as progress claims without independent Consultant certification",
            "Agreement State or NRC regulatory non-compliance arising from unreviewed or uncertified MARSSIM outputs",
            "Incorrect H-3 measurements resulting from non-LSC scan methods contrary to platform warnings",
            "Regulatory penalty or license termination delays caused by data entry errors or misclassified survey units",
            "Loss of data due to circumstances beyond our reasonable control",
            "Third-party AI model provider outages affecting 4-Agent Consensus analysis",
            "Indirect, consequential, or punitive damages of any kind under Arkansas law",
            "Any legal, regulatory, or civil liability arising from network scanning performed on a network the operator did not own or did not have explicit written authorization to scan — the operator's decision to deploy a Pi on a network constitutes a representation that such authorization exists",
            "Actions taken by a locally-running Ollama agent on a Pi, including any task output, automation result, or downstream effect of an AI decision made in offline mode without platform oversight",
            "Actions, outputs, or downstream effects of the GP Sovereign Desktop Agent (LSOA) operating in autonomous mode — the platform provides CRTA-governance receipts and LAG human-approval gates; bypassing those gates by suppressing or bulk-approving the approval queue without individual review is the operator's sole responsibility",
            "Any civil, regulatory, or legal liability arising from LSOA access to file system paths, MCP-connected services, or network interfaces configured by the operator — the operator's configuration of LSOA access scope constitutes acceptance of responsibility for all actions taken within that scope",
            "Zapier payload contents or downstream effects of Zapier automations triggered by the Offline Business Ops module — the operator is solely responsible for their Zapier workflow design, the data it processes, and any third-party terms implicated by that data",
          ]} />
          <P>The Consultant agrees to <Highlight>indemnify and hold harmless</Highlight> {COMPANY} from claims arising from regulatory submissions made using Platform data that has not been independently verified and certified by a licensed RPS per the applicable Agreement State regulations.</P>
        </div>
      </SectionBlock>

      <SectionBlock title="7. Project Completion & Termination" icon={<Server className="w-4 h-4" />}>
        <P>Upon project completion (Agreement State / NRC license termination approval) or earlier contract termination:</P>
        <Ul items={[
          "The Client and Consultant may export all project data in JSON/PDF format within 180 days of completion",
          "Regulatory records (MARSSIM data, survey reports, isotope measurements) are retained for 10 years per NRC 10 CFR 50.75(g)",
          "After the export window, non-regulatory data is purged from active systems",
          "Sovereign 144 audit hashes remain in the immutable audit ledger as required for decommissioning records",
          "Final MARSSIM status survey reports and survey unit records are archived and available for any future NRC compliance audit",
        ]} />
      </SectionBlock>
    </div>
  );
}

// ── COOKIES & LOCAL STORAGE ────────────────────────────────────────────────
function CookiePolicy() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Cookie className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — What we store in your browser</p>
        </div>
        <KeyPoint type="green">{PLATFORM} sets <Highlight>one strictly-necessary first-party cookie</Highlight> for UI state (sidebar open/closed). Authentication is held in <Highlight>browser localStorage</Highlight>, not in a session cookie.</KeyPoint>
        <KeyPoint type="yellow">The public marketing landing page (and only that page) loads the <Highlight>Meta (Facebook) Pixel</Highlight> for conversion measurement. The Pixel sets first-party cookies on <code>guardianposse.com</code> (<code>_fbp</code>, <code>_fbc</code>) and additional cookies on <code>facebook.com</code> (<code>fr</code>, others), and may report pageview and paywall events. You can opt out via your browser's tracking-protection settings, an ad blocker, or the controls at <code>facebook.com/adpreferences</code>. We use no Google Analytics, Hotjar, Mixpanel, Segment, LinkedIn Insight, or TikTok Pixel.</KeyPoint>
        <KeyPoint type="blue">We use browser <Highlight>localStorage</Highlight> and <Highlight>sessionStorage</Highlight> for in-app preferences, calculator hand-offs, and your authentication token. These keys stay on your device — they are not transmitted as cookies and are not shared with any third party.</KeyPoint>
      </div>

      <SectionBlock title="1. Cookies We Set" icon={<Cookie className="w-4 h-4" />}>
        <P>The Platform itself sets a single first-party cookie. It is <Highlight>strictly necessary</Highlight> for the user interface to remember a layout preference between page loads and does not require consent under the ePrivacy Directive or equivalent state laws.</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Cookie Name</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Set By</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Purpose</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Duration</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">Category</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              <tr>
                <td className="py-2 pr-4 text-foreground font-mono text-[11px]">sidebar_state</td>
                <td className="py-2 pr-4 text-muted-foreground font-mono text-[10px]">guardianposse.com (first-party)</td>
                <td className="py-2 pr-4 text-muted-foreground">Remembers whether the left navigation sidebar is open or collapsed.</td>
                <td className="py-2 pr-4 text-primary font-mono">7 days</td>
                <td className="py-2 text-emerald-400 font-mono">Strictly necessary</td>
              </tr>
            </tbody>
          </table>
        </div>
        <P>The Platform does not set any other cookies. It does not embed Google Tag Manager, Google Analytics, Hotjar, Segment, Mixpanel, LinkedIn Insight, or TikTok Pixel.</P>
      </SectionBlock>

      <SectionBlock title="2. Meta (Facebook) Pixel — Marketing Landing Page Only" icon={<Eye className="w-4 h-4" />}>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-3 mb-3">
          <p className="text-xs text-foreground leading-relaxed"><Highlight>Disclosure:</Highlight> the marketing landing page at <code>guardianposse.com/</code> loads the Meta Pixel (ID <code>877133066350332</code>) from <code>connect.facebook.net</code>. The Pixel fires a <code>PageView</code> on load and additional <code>track</code> events when a visitor interacts with the paywall (e.g. starts checkout). Once you are signed in and using the app, no new Pixel events are fired beyond any further marketing-surface pageviews.</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Cookie</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Domain</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Purpose</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">Duration</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              <tr>
                <td className="py-2 pr-4 text-foreground font-mono text-[11px]">_fbp</td>
                <td className="py-2 pr-4 text-muted-foreground font-mono text-[10px]">.guardianposse.com</td>
                <td className="py-2 pr-4 text-muted-foreground">Meta Pixel browser identifier — measures ad-driven landing-page visits and paywall conversions.</td>
                <td className="py-2 text-primary font-mono">90 days</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 text-foreground font-mono text-[11px]">_fbc</td>
                <td className="py-2 pr-4 text-muted-foreground font-mono text-[10px]">.guardianposse.com</td>
                <td className="py-2 pr-4 text-muted-foreground">Click identifier — set when the visit originated from a Meta ad click (via <code>fbclid</code> URL parameter).</td>
                <td className="py-2 text-primary font-mono">90 days</td>
              </tr>
              <tr>
                <td className="py-2 pr-4 text-foreground font-mono text-[11px]">fr, sb, datr, others</td>
                <td className="py-2 pr-4 text-muted-foreground font-mono text-[10px]">.facebook.com</td>
                <td className="py-2 pr-4 text-muted-foreground">Set by Meta directly when the Pixel script is loaded. Governed entirely by Meta's data policy.</td>
                <td className="py-2 text-primary font-mono">Varies (Meta)</td>
              </tr>
            </tbody>
          </table>
        </div>
        <P><Highlight>Opt-out options:</Highlight></P>
        <Ul items={[
          "Use any tracking-protection mode in Firefox / Brave / Safari, or any standard ad-blocker — the Pixel script will fail to load and no Pixel cookies will be set.",
          "Configure your Meta ad preferences at facebook.com/adpreferences — opt out of off-Facebook activity sharing with advertisers.",
          "Send the Global Privacy Control (GPC) signal from your browser; we treat GPC as a do-not-share signal for the Pixel surface (see §5).",
          "Use the Platform via the authenticated app surfaces — the marketing landing page is the only Pixel-instrumented surface.",
        ]} />
        <P>Meta is acting as an independent data controller for Pixel data. Meta's own cookie disclosures are at <code>facebook.com/policies/cookies/</code> and its data policy at <code>facebook.com/privacy/policy/</code>.</P>
      </SectionBlock>

      <SectionBlock title="3. Browser Storage (localStorage / sessionStorage)" icon={<Database className="w-4 h-4" />}>
        <P>The Platform stores authentication, in-app preferences, and inter-tool calculator hand-offs in your browser's <Highlight>localStorage</Highlight> and <Highlight>sessionStorage</Highlight>. These keys never travel as cookies, are scoped to the <Highlight>guardianposse.com</Highlight> origin, and are deleted when you clear site data.</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Key</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono uppercase tracking-wider">Surface</th>
                <th className="text-left py-2 text-muted-foreground font-mono uppercase tracking-wider">What it stores</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { k: "kojie_user_email", area: "localStorage", desc: "Authenticated user's work email. Sent as the X-User-Email request header on every API call to identify the session." },
                { k: "kojie_session_token", area: "localStorage", desc: "Bearer token issued at sign-in. Sent as the Authorization: Bearer … header. Cleared on sign-out; can also be cleared manually via browser site-data controls (you will be signed out)." },
                { k: "kojie_lang", area: "localStorage", desc: "Selected interface language for the i18n layer (defaults to en)." },
                { k: "gqs_theme", area: "localStorage", desc: "Theme preference (dark / light) set by the ThemeProvider." },
                { k: "kojie_knowledge_bank", area: "localStorage", desc: "User's local 'Knowledge Bank' — files and notes added to the in-app document library and read across pages (Documents, Calendar, Dashboard, New Project modal)." },
                { k: "kojie_agent_config", area: "localStorage", desc: "Per-user enable/disable state for each of the four consensus agents (SecuritySentinel, AiOracle, DataWizard, ComplianceChief), set in Settings." },
                { k: "kojie_community_identity", area: "localStorage", desc: "Display name + handle the user chose for the in-app Community page. Local only — there is no community account system." },
                { k: "kojie_bridge_*", area: "localStorage", desc: "Read-only inter-tool bridges from the Kojie Tools calculator suite (e.g. kojie_bridge_cfr_part11, _evm, _compliance, _arc_flash, _mtbf, _dose_rate, _hotspot, _air_sample, _alara, _waste_manifest, _hanger_schedule). Each is the last result handed off by the corresponding free calculator; cleared with one click from the relevant bridge panel." },
                { k: "gqs-dce-prefill", area: "localStorage", desc: "Last cost-estimate inputs from the Decommissioning Cost Estimator, prefilled into the Funding Plan page." },
                { k: "gqs-risk-emv-*", area: "localStorage", desc: "Per-project Expected Monetary Value handoff from the Risk Register to the Funding Plan (portfolio rollup). Project-scoped key suffix." },
                { k: "gqs-dfp-coverage", area: "localStorage", desc: "Decommissioning Funding Plan coverage ratio summary, surfaced on the Program Dashboard." },
                { k: "gqs-bd-pipeline, gqs-bd-analytics", area: "localStorage", desc: "Business-development pipeline and analytics snapshot used by the Leads and Program Dashboard pages." },
                { k: "gqs-lookahead-*", area: "localStorage", desc: "Per-project 6-week look-ahead schedule cached for the LookAhead panel. Project-scoped key suffix." },
                { k: "gqs_demo_mode", area: "sessionStorage", desc: "Tab-scoped flag set when the visitor enters demo mode via ?demo=1, so SPA navigation keeps demo mode active without re-adding the param." },
                { k: "guardian_dismiss_kojie_alara_bridge", area: "sessionStorage", desc: "Tab-scoped flag — remembers that the user dismissed the ALARA bridge notice on the project page for this tab session." },
              ].map(row => (
                <tr key={row.k}>
                  <td className="py-2 pr-4 text-foreground font-mono text-[11px]">{row.k}</td>
                  <td className="py-2 pr-4 text-primary font-mono text-[10px]">{row.area}</td>
                  <td className="py-2 text-muted-foreground">{row.desc}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P>Clearing these keys (via your browser's site-data controls or in private/incognito mode) will sign you out and reset the corresponding UI preferences, but will not affect any project, survey, schedule, or claim data — those records live on the Platform's servers under your authenticated account.</P>
      </SectionBlock>

      <SectionBlock title="4. Authentication Storage Note" icon={<Server className="w-4 h-4" />}>
        <P>Authentication is currently held in browser <Highlight>localStorage</Highlight> as the <code>kojie_user_email</code> and <code>kojie_session_token</code> entries described above. We do not set an HTTP-only session cookie. This makes it trivial for the user to fully sign out by clearing site data, and means the session is never transmitted as a Cookie header.</P>
        <P>You should be aware that localStorage-held bearer tokens are <Highlight>readable by any script that runs on the page</Highlight>; we mitigate this with strict third-party-script discipline (only the Meta Pixel on the public landing page, no other third-party scripts on the authenticated app surfaces) and by binding tokens to the issuing user account. The token is sent over TLS 1.3 to platform-controlled infrastructure only.</P>
      </SectionBlock>

      <SectionBlock title="5. Do Not Track & Global Privacy Control" icon={<Shield className="w-4 h-4" />}>
        <P>The Platform performs no behavioural advertising, no cross-site profile-building, and no sale of personal data, so DNT / GPC signals have nothing to suppress on the Platform itself.</P>
        <P>For the Meta Pixel on the marketing landing page: when a browser sends the Global Privacy Control (<Highlight>GPC</Highlight>) header, we treat that as an opt-out signal for the Pixel surface. We will continue to honour this for Pixel calls going forward and recommend tracking-protection / ad-blocker tools as the most reliable opt-out.</P>
      </SectionBlock>

      <SectionBlock title="6. Sub-processor Cookies & Hosted Embeds" icon={<Globe className="w-4 h-4" />}>
        <P>Beyond the Meta Pixel disclosed above, we do not embed third-party iframes, widgets, fonts, or scripts that set cookies on Platform pages:</P>
        <Ul items={[
          "No Google Fonts loader (fonts are self-hosted or system fonts).",
          "No embedded YouTube / Vimeo / Loom players that set cookies.",
          "No social-media share widgets (Twitter, Facebook share button, LinkedIn) on any Platform page.",
          "Stripe Checkout, when invoked for subscription payment, runs on Stripe-hosted pages and is governed by Stripe's own cookie policy at stripe.com/cookies-policy.",
          "External US government APIs (EPA ECHO, US Census Geocoder, BLS, EIA, US Treasury, NY Fed) are called server-to-server from our backend — your browser does not contact them directly and they receive no cookies from your browser.",
        ]} />
      </SectionBlock>

      <SectionBlock title="7. Changes & Contact" icon={<BookOpen className="w-4 h-4" />}>
        <P>If we introduce any new cookie, browser-storage key, or third-party script, this page will be updated and the document version (top right) will be bumped before that change ships. Questions about cookies or browser storage on the Platform: <Highlight>kojie@guardianposse.com</Highlight>.</P>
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
        <KeyPoint type="green">Use {PLATFORM} exclusively for authorised nuclear decommissioning projects — MARSSIM radiation surveys, quantity surveying, progress documentation, and regulatory reporting for the isotopes specified in your Client's project scope.</KeyPoint>
        <KeyPoint type="orange">Do not use this platform for any facility, isotope, or project not covered by your active Client / Consultant service agreement. Each project is isolated and access-controlled independently.</KeyPoint>
      </div>

      <SectionBlock title="Permitted Uses" icon={<CheckCircle2 className="w-4 h-4" />}>
        <Ul items={[
          "Uploading genuine site photographs and survey documentation from the authorised Client facility for AI quantity surveying analysis",
          "Managing MARSSIM radiation surveys for isotopes specified in the project scope (C-14, H-3, Cs-137, or others as agreed) across the Client facility",
          "Recording LSC (liquid scintillation counting) measurements for H-3 — the only valid measurement method for H-3 under NUREG-1757",
          "Recording direct scan and smear survey results for applicable isotopes in Class 1, Class 2, and Class 3 survey units per MARSSIM methodology",
          "Generating progress claims against the Client contract in accordance with agreed milestones and BOQ unit rates",
          "Using the 4-Agent Consensus Engine for independent review of survey unit pass/fail determinations",
          "Sharing project data with authorised Client personnel, Consultant staff, applicable Agreement State inspectors, and NRC reviewers under appropriate data sharing agreements",
          "Producing MARSSIM Final Status Survey reports and DCGL compliance documentation for regulatory submission by the Consultant of record",
        ]} />
      </SectionBlock>

      <SectionBlock title="Prohibited Uses" icon={<AlertTriangle className="w-4 h-4" />}>
        <P>The following uses are strictly prohibited and may result in immediate account suspension and notification to the Client and Consultant of record:</P>
        <div className="space-y-2">
          {[
            { cat: "Isotope & Method Violations", items: [
              "Entering H-3 direct scan data as if it were LSC — H-3 is NOT scannable; all H-3 data must be LSC measurements only",
              "Entering survey data for isotopes outside the project scope without explicit Consultant authorisation and updated DCGL configuration",
              "Applying the wrong DCGL_W to a measurement (e.g. using C-14 thresholds to evaluate H-3 data)",
            ]},
            { cat: "Fraudulent Claims", items: [
              "Uploading photos or documentation of work not yet completed to generate false progress claims against the Client",
              "Manipulating AI inputs to inflate quantity measurements or claim values",
              "Submitting Sovereign 144-verified results for survey units not yet properly surveyed and cleared",
            ]},
            { cat: "Regulatory Violations", items: [
              "Submitting Kojie MARSSIM outputs directly to the Agreement State or NRC without Consultant review and certification",
              "Using the platform to generate MARSSIM reports for facilities not covered by an active service agreement",
              "Bypassing the required Consultant independent review step before regulatory submission",
            ]},
            { cat: "Platform Abuse", items: [
              "Attempting to probe, reverse-engineer, or extract the underlying AI models or Sovereign 144 algorithms",
              "Providing access to personnel not authorised under the applicable Client decommissioning contract",
              "Using the Platform to generate false radiological data or circumvent Agreement State / NRC oversight",
            ]},
            { cat: "Security Violations", items: [
              "Attempting to access project data beyond your authorised role or survey unit assignments",
              "Submitting malicious files to exploit the AI analysis pipeline",
              "Sharing login credentials with unauthorised parties",
            ]},
          ].map(({ cat, items }) => (
            <div key={cat} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground mb-2 flex items-center gap-2"><AlertTriangle className="w-3 h-3 text-orange-400" />{cat}</p>
              <Ul items={items} />
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="On-Premises Pi Deployment & Network Scanning" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-lg p-4 mb-3">
          <p className="text-xs font-bold text-cyan-400 mb-2 flex items-center gap-2"><AlertTriangle className="w-3.5 h-3.5" /> Network Authorization Requirement</p>
          <p className="text-xs text-muted-foreground leading-relaxed">The SpiderClaw Offline Business Ops Pi agent performs passive network discovery (ARP table read + TCP SYN port probes) on the local network segment it is connected to. This is a network activity. <Highlight>You must own the network or hold explicit written authorization from the network owner before deploying a Pi.</Highlight> Scanning a network without authorization may violate the Computer Fraud and Abuse Act (18 U.S.C. § 1030), state computer crime statutes, or contractual network-use agreements. Guardian Posse, LLC assumes no liability for unauthorized network scanning.</p>
        </div>
        <P>Permitted Pi and network scanning uses:</P>
        <Ul items={[
          "Deploying a Pi on a network you own (home, office, lab, or data center under your management)",
          "Deploying a Pi on a client network where a written service agreement or penetration testing authorization letter explicitly covers passive network discovery",
          "Using network scan findings solely for security improvement purposes on the authorized network",
          "Registering Zapier webhooks for internal business automation events (task completion, daily briefing, compliance notifications) that do not transmit regulated or sensitive data categories",
          "Invoking GP MCP tools for legitimate business automation tasks within the scope of your Guardian Posse platform agreement",
        ]} />
        <P>Prohibited Pi and network scanning uses:</P>
        <Ul items={[
          "Deploying a Pi on any network you do not own and do not have written authorization to scan — this includes employer networks, client networks, cloud provider networks, and ISP infrastructure without explicit written permission",
          "Using network scan findings to plan or execute unauthorized network access, lateral movement, or exploitation",
          "Transmitting MARSSIM radiation survey records, HIPAA-regulated health data, classified information, or other regulated data categories through Zapier outbound webhooks unless that Zapier automation is separately reviewed and authorized for those data types",
          "Configuring MCP tool invocations to include personal data, credentials, or regulated content in the tool argument payload",
          "Using the offline AI agent (local Ollama) to generate content that would be prohibited under the Platform Abuse or Fraud categories of this Acceptable Use Policy",
        ]} />
      </SectionBlock>

      <SectionBlock title="Radiation Survey Regulatory Obligations" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4">
          <p className="text-xs font-bold text-orange-400 mb-2">Agreement State / NRC Compliance Requirement</p>
          <p className="text-sm text-muted-foreground leading-relaxed">MARSSIM radiation survey data generated on this platform must be reviewed and certified by the <Highlight>Consultant of record</Highlight> as the licensed Radiation Protection Surveyor before submission to the applicable <Highlight>Agreement State radiation control authority</Highlight> or to the <Highlight>NRC under 10 CFR 20.1402</Highlight> for license termination. Kojie provides data management, statistical tools, and AI-assisted interpretation — it does not constitute a regulatory survey.</p>
        </div>
        <P>Use of the MARSSIM module implies acceptance that:</P>
        <Ul items={[
          "All radiation measurements are made by qualified personnel using calibrated instruments approved under applicable Agreement State regulations",
          "All H-3 measurements use LSC (liquid scintillation counting) exclusively — H-3 cannot be detected by direct scan methods and scan-based H-3 data is physically meaningless",
          "Survey designs comply with NUREG-1575 (MARSSIM Rev. 1) and applicable NUREG-1757 volume guidance for the project isotopes",
          "Statistical results (Wilcoxon Rank Sum test, Sign Test, elevated measurement comparison / EMC) are independently verified by the Consultant of record before regulatory use",
          "DCGL_W values represent NRC-approved or Agreement State-approved unrestricted release criteria for the specific facility and isotopes, and may not be changed without regulator approval",
          "Hot-zone and Class 1 area designations reflect current regulator-approved classifications",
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
          <p className="text-xs font-mono text-primary uppercase tracking-wider">Data Processing Agreement (DPA) — Platform-Level</p>
        </div>
        <KeyPoint type="blue">This DPA governs how {PLATFORM} ({COMPANY}) processes decommissioning data on behalf of the Consultant as data processor, and on behalf of the Client as the ultimate data owner and regulatory licensee.</KeyPoint>
        <KeyPoint type="green">We operate a zero-trust, multi-tenant architecture — each Client project is logically isolated and access is restricted to personnel authorised under that project's service agreement. No cross-project data access is architecturally possible.</KeyPoint>
      </div>

      <SectionBlock title="Data Controller / Processor Relationship" icon={<Users className="w-4 h-4" />}>
        <P>For each {PLATFORM} project deployment:</P>
        <Ul items={[
          "The Client organization is the ultimate Data Owner and NRC / Agreement State licensee — the Client determines the regulatory purpose of all decommissioning data",
          "The Consultant of record is the Data Controller — the Consultant determines how survey and QS data is collected and submitted for regulatory purposes",
          `${COMPANY} (${PLATFORM}) is the Data Processor — we process project data on behalf of the Consultant per contractual instructions`,
          "Vision AI providers (Google, OpenAI, Anthropic, xAI) are Sub-processors — subject to written Sub-processing Agreements prohibiting training on customer data",
        ]} />
      </SectionBlock>

      <SectionBlock title="Technical & Organizational Security Measures" icon={<Lock className="w-4 h-4" />}>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { measure: "Encryption at Rest", detail: "AES-256 encryption for all stored photos, MARSSIM survey data, BOQ records, and AI analysis results. Encryption keys managed via a FIPS 140-2 Level 3 compliant HSM." },
            { measure: "Encryption in Transit", detail: "TLS 1.3 minimum for all API communications. HSTS enforced on all web endpoints. All data transmitted to AI sub-processors uses point-to-point encrypted API calls." },
            { measure: "Access Control", detail: "Role-based access control (RBAC) limited to personnel authorised under the applicable Client / Consultant service agreement. Multi-factor authentication required. All access events logged to an immutable audit trail." },
            { measure: "Data Isolation", detail: "Each Client project is stored in an isolated tenant environment. PostgreSQL Row Level Security (RLS) prevents any cross-project data access. Object storage is project-specific with dedicated access credentials." },
            { measure: "Nuclear Data Handling", detail: "MARSSIM radiation survey data is classified as sensitive nuclear materials information. Access to raw measurement data, hot-zone records, and DCGL exceedance reports is logged and auditable per NRC requirements." },
            { measure: "Incident Response", detail: "Security incidents are reported to the Consultant and Client within 24 hours. Security incident logs are maintained for the full 10-year project retention period. Automated anomaly detection via the SecuritySentinel (Grok) agent." },
            { measure: "Guardian Posse Relay Authentication", detail: "The relay connection to gpcybersecurity.com authenticates via a CROSS_PLATFORM_SSO_SECRET shared token. In the absence of this token the relay operates in local-only mode with no data transmitted to the platform. All relay traffic is encrypted with TLS 1.3. The relay heartbeat transmits no personal or project data — only operational metrics." },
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
        <P>We engage the following sub-processors to deliver the {PLATFORM} platform. All sub-processors are US-based and subject to written data processing agreements:</P>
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
                { name: "Google Cloud Platform / GCS", purpose: "Infrastructure hosting, object storage (photos), key management", location: "US (no cross-border)" },
                { name: "Google Gemini 2.5 Flash Vision", purpose: "DataWizard — statistical vision analysis & BOQ correlation via Gemini native API", location: "US (no training)" },
                { name: "OpenAI GPT-5 Vision", purpose: "AiOracle — photo quantity analysis & intent parsing for NL questions", location: "US (no training)" },
                { name: "Anthropic Claude Sonnet Vision", purpose: "ComplianceChief — MARSSIM regulatory validation via Claude native Messages API", location: "US (no training)" },
                { name: "xAI Grok-2 Vision", purpose: "SecuritySentinel — image integrity & chain of custody", location: "US (no training)" },
                { name: "Guardian Posse (gpcybersecurity.com)", purpose: "Local Agent Relay — task dispatch, orchestration, and Sovereign 144 verification hub. Receives consensus measurement results when relay tasks are dispatched by the Agent Guild. No raw photo data is transmitted — only derived measurement results, confidence scores, and sovereign hashes.", location: "US (Guardian Posse, LLC — same legal entity)" },
                { name: "Neon PostgreSQL", purpose: "Relational database for project, survey, claims & platform settings data", location: "US (us-east-1)" },
                { name: "Stripe", purpose: "Payment processing & subscription management", location: "US (PCI DSS Level 1)" },
                { name: "US Bureau of Labor Statistics (BLS)", purpose: "Public API — CPI (Consumer Price Index) and PPI (Producer Price Index) data displayed in Labor Rate Calculator and Data Center TCO. No user data transmitted; only public economic series requested.", location: "US Government (bls.gov)" },
                { name: "US Treasury FiscalData", purpose: "Public API — 10-year Constant Maturity Treasury (CMT) yield rate displayed in economic indicator banners. No user data transmitted.", location: "US Government (fiscaldata.treasury.gov)" },
                { name: "NY Federal Reserve", purpose: "Public API — Effective Federal Funds Rate (EFFR) displayed in economic indicator banners. No user data transmitted.", location: "US Government (newyorkfed.org)" },
                { name: "EPA RadNet / NCRP-160", purpose: "Public data — Ambient gamma background dose rates by US state, displayed in ALARA Estimator and Air Sample Calculator as radiation baseline reference. No user data transmitted; only state code requested.", location: "US Government (EPA RadNet)" },
                { name: "EPA ECHO (Environmental Compliance History Online)", purpose: "Public API — Regulated facility lookup for the Guardian QS New Project modal. When the user clicks 'EPA Facility Search', their entered address or ZIP code is transmitted to retrieve nearby EPA-regulated facilities. See Privacy Policy §2 for full disclosure.", location: "US Government (echo.epa.gov)" },
                { name: "US Census Bureau Geocoder", purpose: "Public API — Address-to-coordinate geocoding used to resolve user-entered project addresses before querying EPA ECHO. The address entered by the user is transmitted. Used only when 'EPA Facility Search' is triggered. No personal data stored.", location: "US Government (census.gov)" },
                { name: "US Energy Information Administration (EIA)", purpose: "Public API (key required) — Commercial and industrial electricity rates by US state, displayed in Data Center TCO Calculator. No user data transmitted; only state and sector code requested.", location: "US Government (eia.gov)" },
                { name: "Greenhouse / Lever / Workable / SmartRecruiters / Ashby / BambooHR", purpose: "Public job-board APIs polled by Kojie Talent Scout on operator request. Only the operator-configured board token (slug/subdomain) is sent; no recruiter or candidate PII is transmitted. Postings are stored to display on the operator's board.", location: "Respective board operators (US/EU)" },
                { name: "Workday (myworkdayjobs.com CXS)", purpose: "Public Workday careers API polled by Kojie Talent Scout. For Cloudflare-fronted tenants the platform performs a priming HTTPS GET on the public careers page to obtain a bot-management cookie, then replays it on the listing POST. No recruiter or candidate PII is transmitted.", location: "Respective Workday tenants (US)" },
                { name: "USAJobs.gov (Search API)", purpose: "Federal job-board API polled by Kojie Talent Scout. Per federal API terms, the operator-configured contact email (USAJOBS_USER_AGENT_EMAIL) is transmitted as the User-Agent header to identify the API consumer. No candidate or recruiter PII is transmitted; only the configured search keyword and the identifying header.", location: "US Government (usajobs.gov)" },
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
        <P>The Consultant and Client will be notified 30 days before any sub-processor changes. Sub-processor agreements are available on request to authorised project personnel.</P>
      </SectionBlock>

      <SectionBlock title="Guardian Posse Relay — Data Flow Disclosure" icon={<Server className="w-4 h-4" />}>
        <P>The {PLATFORM} server operates a <Highlight>Local Agent Relay</Highlight> that connects to the Guardian Posse platform at <Highlight>gpcybersecurity.com</Highlight> (operated by {COMPANY} — the same legal entity). The relay enables task dispatch from the Agent Guild and Sovereign 144 mathematical verification. The following data flows are active when the relay is enabled:</P>
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Direction</th>
                <th className="text-left py-2 pr-4 text-muted-foreground font-mono">Data Transmitted</th>
                <th className="text-left py-2 text-muted-foreground font-mono">Personal / Sensitive?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { dir: "guardianposse.com → gpcybersecurity.com", data: "Relay registration: relay name, platform type, capabilities list, version, home domain. No personal or project data.", personal: "No" },
                { dir: "guardianposse.com → gpcybersecurity.com (30-second heartbeat)", data: "Relay status (online), active job count, queue depth, system metrics (CPU%, memory MB, uptime seconds). No personal or project data.", personal: "No" },
                { dir: "guardianposse.com → gpcybersecurity.com (task results)", data: "When tasks are dispatched by the Agent Guild: dispatch ID, measurement type, consensus value, agent results (model name, value, confidence, reasoning text), agreement level, Sovereign 144 hash, and photo file reference paths. Reasoning text may reference physical characteristics of items visible in a project photo.", personal: "Sensitive (project measurement data)" },
                { dir: "gpcybersecurity.com → guardianposse.com (task dispatch)", data: "Vision analysis tasks: photo URL (internal platform URL), target item description, measurement category, is-panorama flag.", personal: "Sensitive (photo reference)" },
                { dir: "Pi (offline-ops) → gpcybersecurity.com (compliance repo sync)", data: "When the GP Sync button is used in the Compliance Posture Repository: compliance document identifier, content hash, CRTA receipt JSON (serial, root, tag, prevTag, issuedAt), and framework label. No raw document body transmitted. Authenticated via MARKETING_API_KEY Bearer token. Same legal entity (Guardian Posse, LLC).", personal: "No" },
                { dir: "Pi (offline-ops) → gpcybersecurity.com/api/mcp (MCP tool invocations)", data: "When the Pi is online and an MCP-type workflow step executes: tool name, argument payload (operator-defined), and a timestamp. The payload content is defined by the operator's workflow configuration — operators must not include personal data in MCP tool arguments unless disclosed. Authenticated via MARKETING_API_KEY Bearer token. Same legal entity (Guardian Posse, LLC).", personal: "Operator-defined" },
                { dir: "Pi (offline-ops) → operator-configured Zapier webhook URL", data: "When a Zapier outbound trigger fires: JSON event object containing event type, timestamp, GP source identifier, and the task/workflow result payload. The payload content is defined by the operator's workflow configuration and the data produced by the triggering task. No GP platform personal data is included in the Zapier payload by default; operators are responsible for payload content if they configure custom data in workflow steps.", personal: "Operator-defined" },
              ].map(row => (
                <tr key={row.dir}>
                  <td className="py-2 pr-4 text-foreground font-medium font-mono text-[10px]">{row.dir}</td>
                  <td className="py-2 pr-4 text-muted-foreground">{row.data}</td>
                  <td className={`py-2 font-mono text-[10px] ${row.personal === "No" ? "text-emerald-400" : "text-orange-400"}`}>{row.personal}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-lg p-3">
          <p className="text-xs font-bold text-cyan-400 mb-1.5">Same Legal Entity</p>
          <p className="text-xs text-muted-foreground leading-relaxed">Both <Highlight>guardianposse.com</Highlight> and <Highlight>gpcybersecurity.com</Highlight> are operated by <Highlight>{COMPANY}</Highlight>. Measurement results transmitted to the Guardian Posse relay remain within the same corporate data environment and are subject to identical security, retention, and access control standards. No measurement data is disclosed to any third party through the relay protocol.</p>
        </div>
        <P>The relay operates in <Highlight>local-only mode</Highlight> by default (no data transmitted) until the CROSS_PLATFORM_SSO_SECRET environment variable is configured. The relay's current registration status is visible in the platform Settings page under Kojie Core.</P>
      </SectionBlock>

      <SectionBlock title="Regulatory Data Commitments" icon={<FileText className="w-4 h-4" />}>
        <div className="space-y-3">
          {[
            { title: "NRC 10 CFR 20.1402 Compliance", body: "MARSSIM final status survey data managed on this platform is structured to support the unrestricted release criteria under 10 CFR 20.1402. All survey unit records, DCGL comparisons, and Wilcoxon Rank Sum results are retained in audit-ready format for NRC license termination review." },
            { title: "Agreement State Alignment", body: "Where a project is conducted under an NRC Agreement State, platform data structures and retention schedules align with the applicable Agreement State radiation protection regulations. The Consultant of record is responsible for identifying the governing Agreement State authority for each project." },
            { title: "NUREG-1575 / NUREG-1757 Methodology", body: "MARSSIM statistical evaluations (Wilcoxon Rank Sum, Sign Test, elevated measurement comparison) follow NUREG-1575 (MARSSIM, Rev. 1) and the applicable volumes of NUREG-1757. H-3 measurements follow LSC-only protocols per applicable MARSSIM guidance for non-scannable isotopes." },
            { title: "10-Year Regulatory Retention", body: "All radiation survey records, AI consensus logs, Sovereign 144 audit hashes, and decommissioning documentation are retained for a minimum of 10 years from project completion per NRC 10 CFR 50.75(g). Retention schedules for state-regulated records may differ and are specified in the project service agreement." },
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
  { label: "Agreement State Ready", sub: "NRC & State reg aligned" },
  { label: "NRC 10 CFR 20.1402", sub: "Unrestricted Release Criteria" },
  { label: "MARSSIM Aligned", sub: "NUREG-1575 / NUREG-1757" },
  { label: "AES-256 Encrypted", sub: "At rest & in transit" },
  { label: "SOC 2 Type II", sub: "In assessment" },
  { label: "Sovereign 144 Verified", sub: "SHA-256 Audit Trail" },
  { label: "CMMC L2 — 96%", sub: "110 practices mapped" },
  { label: "NIST AI RMF — 98%", sub: "GOVERN 1.1 · MAP 2.2" },
  { label: "PCM^RTOS Chain — 99%", sub: "845+ patent-pending inventions" },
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
    platform: "ALARA Monitor governance agent (FAM-QPCM GP-#1142) provides real-time dose budget tracking against NRC RG 8.10 investigation levels, collective dose variance monitoring, and quarterly threshold flagging. Individual TLD / annual dose statement generation not yet implemented.",
    status: "partial",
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
    platform: "PSDAR Builder module (Guardian QS) generates structured Preliminary Site Decommissioning Analysis Reports including timeline, cost estimate, and 50.82 certification chain cross-references. NRC Filing Agent (FAM-QPCM GP-#1145) automates cross-referencing of 10 CFR 50 appendix items and receipts each document submission. Formal NRC electronic submission integration not yet implemented.",
    status: "partial",
    category: "10 CFR 30",
  },
  // ── NUREG-1757 ─────────────────────────────────────────────────────────────
  {
    reg: "NUREG-1757 Vol. 1 §4.2",
    title: "Decommissioning Site Assessment Report (DSAR)",
    requirement: "DSAR must be submitted before decommissioning activities begin. Includes site description, radionuclides, dose model, DCGL derivation.",
    platform: "No DSAR document generator. Site facts (Client facility, project isotopes, DCGLs) are embedded in MARSSIM module context. Full DSAR auto-draft not available.",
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
    platform: "Auto-classify engine assigns Class 1/2/3 based on room name, adjacency to hot zones, and room type. Minimum sample requirements shown per class.",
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
  // ── 10 CFR 35 — Medical Use of Byproduct Material ───────────────────────────
  {
    reg: "10 CFR 35.12",
    title: "Application for Medical Use License",
    requirement: "Authorised user (physician), Radiation Safety Officer, and facility registration required for medical use of byproduct material.",
    platform: "Kojie Tools Source Geometry Calculator includes 10 CFR 35-relevant isotopes (I-131, I-125, Pd-103, Ir-192, F-18, Ga-68, Lu-177) with medical category labels and beta-only emitter safety warnings. No license management module.",
    status: "partial",
    category: "10 CFR 35",
  },
  {
    reg: "10 CFR 35.75",
    title: "Patient Release Criteria",
    requirement: "May release patient if dose to any other individual from the released patient is ≤ 500 mrem (5 mSv).",
    platform: "Source Geometry Calculator computes external dose rate for I-131 therapy doses at distance. Provides reference calculation for patient release distance assessment. Not a certified release determination.",
    status: "partial",
    category: "10 CFR 35",
  },
  {
    reg: "10 CFR 35.315 / 35.432",
    title: "Safety Procedures — Brachytherapy",
    requirement: "Written directives, source inventory, activity verification, and dose rate surveys required for brachytherapy procedures (HDR Ir-192, seed I-125/Pd-103).",
    platform: "Source Geometry Calculator computes pre-procedure point and line source dose rates for HDR Ir-192, I-125, and Pd-103 seed configurations. Not a clinical treatment planning system; outputs are pre-calculation reference only.",
    status: "partial",
    category: "10 CFR 35",
  },
  {
    reg: "10 CFR 35.610",
    title: "Safety Procedures — Therapeutic HDR",
    requirement: "Emergency procedures, source-change survey, and post-implant room survey required after HDR Ir-192 procedures.",
    platform: "Dose Rate & Stay Time calculator supports Ir-192 for post-procedure room clearance stay-time calculations per 10 CFR 835.603 posting logic. Not a clinical HDR interlock system.",
    status: "partial",
    category: "10 CFR 35",
  },
  {
    reg: "10 CFR 35.900",
    title: "Possession of Radioactive Material — Records",
    requirement: "Maintain complete source inventory records for all byproduct material authorised under the medical use license.",
    platform: "No medical source inventory module. Kojie Tools calculators are reference tools only. Source inventory tracking planned for future Guardian QS Medical Physics module.",
    status: "gap",
    category: "10 CFR 35",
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

  const categories = ["All", "10 CFR 20", "10 CFR 30", "10 CFR 35", "NUREG-1757", "MARSSIM", "Kansas / KDHE"];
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
          Mapping of all applicable regulations — NRC 10 CFR 20, 10 CFR 30, 10 CFR 35 (Medical Use), NUREG-1757, MARSSIM (NUREG-1575), and Kansas KDHE K.A.R. 28-35 — to specific platform features. Kojie Tools calculators covering medical isotopes (I-131, Ir-192, I-125, F-18) are reference tools only; they are not certified clinical treatment planning or patient release determination systems. Updated as new modules are deployed.
        </p>
      </div>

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

      <div className="p-4 rounded-xl bg-card border border-border text-[10px] text-muted-foreground leading-relaxed">
        <span className="font-bold text-foreground">Disclaimer: </span>
        This compliance matrix is a planning and awareness tool only. It does not constitute legal advice or regulatory approval. All regulatory compliance determinations must be confirmed with the applicable NRC Agreement State authority and the NRC Regional office. The Consultant of record retains responsibility for all regulatory submissions.
      </div>
    </div>
  );
}

// ── SOFTWARE LICENSE AGREEMENT ───────────────────────────────────────────────
const EFFECTIVE_SLA_DATE = "4 August 2026";

const SLA_PROHIBITIONS = [
  {
    severity: "absolute",
    title: "No sale, resale, or commercial transfer",
    body: "You shall not sell, resell, rent, lease, lend, license, sublicense, or otherwise transfer any right in the Licensed Software or any portion thereof to any third party. Access to the Licensed Software — in whole or in part — may not be provided in exchange for money, services, or any other form of consideration without a separate written White-Label Partner Agreement executed with Guardian Posse, LLC.",
  },
  {
    severity: "absolute",
    title: "No reverse engineering or decompilation",
    body: "You shall not reverse engineer, decompile, disassemble, translate, or attempt to derive the source code, underlying algorithms, cryptographic architecture, HMAC key structures, or receipt chain logic of the Licensed Software, except solely to the extent expressly permitted by applicable law notwithstanding this restriction — and in no such case may derived knowledge be used to build a competing product or disclosed to any third party.",
  },
  {
    severity: "absolute",
    title: "No misappropriation of trade secrets",
    body: "The Licensed Software, its source code, cryptographic key architecture, receipt chain design, compression codec parameters, RTOS governance logic, compliance mapping schemas, and all technical documentation constitute trade secrets of Guardian Posse, LLC protected under the Defend Trade Secrets Act (18 U.S.C. § 1836 et seq.) and applicable state law. You shall not acquire, disclose, use, or misappropriate these trade secrets by improper means. Misappropriation may subject you to injunctive relief and monetary damages including exemplary damages and attorney's fees under 18 U.S.C. § 1836(b)(3).",
  },
  {
    severity: "absolute",
    title: "No circumvention of technical protection measures",
    body: "You shall not circumvent, disable, bypass, remove, or defeat any digital rights management system, access control, encryption mechanism, HMAC chain, tamper-evidence layer, license key enforcement, or other technical protection measure embedded in or associated with the Licensed Software. Circumvention may constitute a separate violation of the Digital Millennium Copyright Act (17 U.S.C. § 1201) in addition to breach of this Agreement.",
  },
  {
    severity: "absolute",
    title: "No creation of competing or derivative products",
    body: "You shall not use the Licensed Software, any Confidential Information obtained through your access to the Licensed Software, or any knowledge derived from reverse engineering or analysis of the Licensed Software to design, develop, build, market, distribute, or operate any product or service that competes directly with the Licensed Software or any component thereof — including compliance evidence chain platforms, cryptographic governance receipt systems, RTOS AI governance engines, offline compliance monitoring agents, or compressed telemetry transport systems.",
  },
  {
    severity: "absolute",
    title: "No removal of IP notices",
    body: "You shall not remove, obscure, alter, or destroy any copyright notice, patent notice (including notices referencing Guardian Posse's 845+ filed patent-pending inventions, GP-#1 through GP-#1846, across 100+ patent families), trademark notice, trade secret legend, or other proprietary marking embedded in or displayed by the Licensed Software — including notices within compiled binaries, configuration files, evidence chain output headers, and generated compliance archive metadata.",
  },
  {
    severity: "absolute",
    title: "No unauthorized export",
    body: "You shall not export, re-export, transfer, or provide access to the Licensed Software or any technical data derived from it in violation of the U.S. Export Administration Regulations (EAR, 15 C.F.R. Parts 730–774), the International Traffic in Arms Regulations (ITAR, 22 C.F.R. Parts 120–130), or any sanction program administered by the U.S. Office of Foreign Assets Control (OFAC). You are solely responsible for determining your export classification and obtaining any required export authorization.",
  },
  {
    severity: "restricted",
    title: "No false claims of IP ownership",
    body: "You shall not represent to any third party — including regulators, auditors, investors, customers, or the public — that you own, invented, or developed the Licensed Software or any component thereof, including the PCM^RTOS governance engine, Nucleus codec, VeriGate evidence chain, SpiderClaw compliance agent, AIGoverner™ RTOS engine, FAM-DAC autonomous drone command suite, or any of the 845+ filed inventions (GP-#1 through GP-#1846) in the Guardian Posse, LLC IP portfolio. Attribution to Guardian Posse, LLC is required wherever technical origin is material.",
  },
  {
    severity: "restricted",
    title: "No unauthorized trademark use",
    body: "Guardian Posse™, SpiderClaw™, AIGoverner™, SpiderClaw™, VeriGate™, Nucleus, PCM^RTOS, and Kojie.works are trademarks and service marks of Guardian Posse, LLC. You shall not use these marks in any external communication, press release, investor material, regulatory submission, domain name, or product name without prior written authorization. Descriptive reference to Guardian Posse products in accurate technical context (e.g., 'we use Guardian Posse SpiderClaw for compliance monitoring') does not require authorization.",
  },
  {
    severity: "restricted",
    title: "No use to train competing AI models",
    body: "You shall not use any output of the Licensed Software — including compliance evidence bundles, receipt chain outputs, CRTA receipts, scan results, or audit logs — as training data, fine-tuning data, or evaluation data for any machine learning model intended to replicate or compete with the Guardian Posse platform's capabilities. This restriction applies regardless of whether the output has been modified, anonymized, or aggregated.",
  },
];

function SoftwareLicenseAgreement() {
  const [openSection, setOpenSection] = useState<string | null>("definitions");
  const toggle = (id: string) => setOpenSection(o => (o === id ? null : id));

  const Accordion = ({
    id, title, icon: Icon, children,
  }: { id: string; title: string; icon: React.ElementType; children: React.ReactNode }) => {
    const open = openSection === id;
    return (
      <div className="rounded-2xl border border-border bg-card/40 overflow-hidden">
        <button
          onClick={() => toggle(id)}
          className="w-full flex items-center justify-between gap-4 px-6 py-5 text-left hover:bg-card/60 transition-colors"
        >
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
              <Icon className="w-4 h-4 text-primary" />
            </div>
            <span className="font-display font-bold text-base">{title}</span>
          </div>
          <ChevronRight className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${open ? "rotate-90" : ""}`} />
        </button>
        {open && (
          <div className="px-6 pb-6 border-t border-border/40 pt-5 space-y-4 text-sm text-muted-foreground leading-relaxed">
            {children}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">

      {/* Header notice */}
      <div className="rounded-xl border border-primary/20 bg-primary/5 px-5 py-4 space-y-2">
        <div className="flex items-center gap-2 text-primary text-xs font-mono uppercase tracking-wider">
          <FileText className="w-4 h-4" /> Software License Agreement · Guardian Posse, LLC
        </div>
        <p className="text-sm text-muted-foreground leading-relaxed">
          This Software License Agreement ("SLA") governs all access to and use of the Licensed Software by any individual, entity, or automated system. By accessing, installing, deploying, or using any component of the Licensed Software, you agree to be bound by this SLA. If you do not agree, you must immediately cease all use and delete all copies.
        </p>
        <p className="text-[11px] text-muted-foreground/60 font-mono">Effective: {EFFECTIVE_SLA_DATE} · Guardian Posse, LLC · State of Arkansas</p>
      </div>

      {/* TL;DR */}
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-3">
          <Zap className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Plain English Summary</p>
        </div>
        <KeyPoint type="green">You may use the Licensed Software only for the purpose it was licensed to you. A platform subscription lets you use the platform. A white-label license lets you deploy it under your brand. Nothing more.</KeyPoint>
        <KeyPoint type="orange">You may never sell, resell, sublicense, or transfer the software to anyone — for money or otherwise — without a signed White-Label Partner Agreement.</KeyPoint>
        <KeyPoint type="orange">You may never reverse-engineer, decompile, or attempt to extract the source code, algorithms, or cryptographic architecture.</KeyPoint>
        <KeyPoint type="orange">You may never misappropriate or disclose our trade secrets. The receipt chain design, codec parameters, and RTOS logic are federally protected trade secrets.</KeyPoint>
        <KeyPoint type="blue">845+ filed patent-pending inventions (GP-#1 through GP-#1846) protect this platform across 94 non-provisional applications and 100+ patent families. Infringement, misappropriation, and circumvention each carry independent legal consequences.</KeyPoint>
      </div>

      <div className="space-y-3">

        {/* § 1 Definitions */}
        <Accordion id="definitions" title="§ 1. Definitions" icon={BookOpen}>
          <p>The following terms have the meanings set out below throughout this Agreement.</p>
          <div className="space-y-3 not-prose">
            {[
              { term: "Licensed Software",      def: "The Guardian Posse™ platform and all its components — including the Guardian QS nuclear decommissioning suite, SpiderClaw™ offline compliance agent, Nucleus codec, AIGoverner™ RTOS SDK, VeriGate™ evidence chain libraries, PCM^RTOS governance engine, SpiderClaw™ cybersecurity chain, and all associated APIs, documentation, tooling, firmware, and updates made available by Guardian Posse, LLC under any subscription, deployment license, or partner agreement." },
              { term: "Licensee / You",          def: "The individual or legal entity accessing or using the Licensed Software, including any platform subscriber, white-label partner, API integrator, end client of a white-label partner, or any third party granted access through a Guardian Posse-authorized channel." },
              { term: "Confidential Information", def: "Any non-public technical, business, or operational information of Guardian Posse, LLC, including source code, cryptographic key architecture, receipt chain design, codec parameters, compliance mapping schemas, RTOS governance logic, pricing, roadmap, security vulnerability disclosures, and any information marked as confidential or that a reasonable person would understand to be confidential given its nature and the circumstances of disclosure." },
              { term: "Trade Secret",             def: "Any Confidential Information that (a) derives independent economic value from not being generally known or readily ascertainable through proper means and (b) is subject to reasonable measures by Guardian Posse, LLC to maintain its secrecy — as defined under the Defend Trade Secrets Act (18 U.S.C. § 1839) and applicable state law." },
              { term: "Chain Receipt",            def: "Any HMAC-signed, tamper-evident output record generated by the Licensed Software — including CRTA receipts, scan receipts, AGPP bundles, compliance evidence archives, and any derivative of these outputs." },
              { term: "IP",                       def: "All intellectual property rights, including patents (including the 845+ filed patent-pending inventions, GP-#1 through GP-#1846, across 100+ patent families and 94 non-provisional applications in the Guardian Posse, LLC portfolio), copyrights, trade secrets, trademarks, service marks, moral rights, and all other proprietary rights, whether registered or unregistered, in any jurisdiction." },
              { term: "Permitted Purpose",        def: "The specific use case authorized by the license tier held by the Licensee: (a) platform subscribers — internal use of the Guardian QS suite for nuclear decommissioning project management; (b) white-label partners — deployment under the partner's brand per the White-Label Partner Agreement; (c) API integrators — programmatic access as authorized by a written API agreement. Any use outside the Permitted Purpose is a material breach." },
            ].map(d => (
              <div key={d.term} className="rounded-xl border border-border bg-background/50 px-4 py-3">
                <div className="text-[11px] font-mono uppercase tracking-widest text-primary mb-1">{d.term}</div>
                <p className="text-sm text-muted-foreground leading-relaxed">{d.def}</p>
              </div>
            ))}
          </div>
        </Accordion>

        {/* § 2 License Grant */}
        <Accordion id="grant" title="§ 2. License Grant" icon={CheckCircle2}>
          <p>Subject to full compliance with this Agreement and payment of applicable fees, Guardian Posse, LLC grants you a <strong className="text-foreground">limited, personal, non-exclusive, non-transferable, non-sublicensable, revocable license</strong> to access and use the Licensed Software solely for your Permitted Purpose during the license term.</p>
          <p>This license grant confers <strong className="text-foreground">no ownership interest</strong> of any kind in the Licensed Software, its underlying technology, its outputs, or any IP embedded in it. All rights not expressly granted are reserved by Guardian Posse, LLC.</p>
          <p>The license is conditioned on your continuous compliance with every provision of this Agreement. Any breach — including any Absolute Prohibition in § 3 — immediately voids this license grant without notice or cure period.</p>
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 px-4 py-3 not-prose">
            <p className="text-sm text-emerald-300/80"><strong className="text-emerald-300">What the license covers:</strong> Use the software as designed for your tier. That's it. Everything else requires a separate written agreement.</p>
          </div>
        </Accordion>

        {/* § 3 Absolute Prohibitions */}
        <Accordion id="prohibitions" title="§ 3. What You May Never Do" icon={XCircle}>
          <p>The following restrictions apply absolutely and without exception to all Licensees regardless of tier, unless expressly superseded by a separate written agreement signed by an authorized officer of Guardian Posse, LLC. Violation of any Absolute Prohibition constitutes a material breach, immediately voids the License Grant, and may give rise to injunctive relief, statutory damages, and criminal prosecution where applicable.</p>
          <div className="space-y-3 not-prose mt-4">
            {SLA_PROHIBITIONS.map((r) => {
              const isAbs = r.severity === "absolute";
              return (
                <div
                  key={r.title}
                  className={`rounded-xl border px-4 py-4 ${isAbs ? "border-red-500/30 bg-red-500/5" : "border-amber-500/25 bg-amber-500/5"}`}
                >
                  <div className="flex items-start gap-3">
                    {isAbs
                      ? <XCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                      : <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
                    <div>
                      <div className="flex items-center gap-2 flex-wrap mb-1.5">
                        <span className={`text-[9px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded border ${isAbs ? "border-red-500/30 text-red-400 bg-red-500/8" : "border-amber-500/30 text-amber-400 bg-amber-500/8"}`}>
                          {isAbs ? "Absolute Prohibition" : "Restricted"}
                        </span>
                        <span className="font-semibold text-sm text-foreground">{r.title}</span>
                      </div>
                      <p className="text-sm text-muted-foreground leading-relaxed">{r.body}</p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </Accordion>

        {/* § 4 IP Ownership */}
        <Accordion id="ip" title="§ 4. Intellectual Property Ownership" icon={Shield}>
          <p><strong className="text-foreground">Guardian Posse, LLC owns everything.</strong> The Licensed Software and all components, derivatives, modifications, enhancements, and outputs — including the PCM^RTOS governance engine, Nucleus codec, VeriGate evidence chain, SpiderClaw compliance agent, AIGoverner™ RTOS governance engine, SpiderClaw™ cybersecurity chain, FAM-DAC autonomous drone command suite, FAM-CTF character alignment chain, FAM-STG STIG compliance chain, FAM-RMF SSP/SAR bridge, FAM-AGP air-gapped pen testing suite, and all 845+ filed patent-pending inventions across 100+ patent families — are the exclusive property of Guardian Posse, LLC and its affiliated inventors. This Agreement does not transfer any ownership interest, however denominated.</p>
          <p><strong className="text-foreground">Patent portfolio.</strong> The platform is protected by 845+ filed patent-pending inventions (GP-#1 through GP-#1846, as of 4 August 2026, and growing) filed by Guardian Posse, LLC with the United States Patent and Trademark Office under 35 U.S.C. § 111 (utility patent applications) and 94 non-provisional patent applications (GP-NP-1 through GP-NP-94) with claims to priority under 35 U.S.C. § 119(e) where applicable. Any use, manufacture, sale, offer for sale, or importation of any claimed invention without authorization constitutes patent infringement subject to damages under 35 U.S.C. § 284 — including treble damages for willful infringement.</p>
          <p><strong className="text-foreground">Copyright.</strong> The Licensed Software, including all source code, object code, documentation, APIs, and generated outputs, is protected by copyright under the U.S. Copyright Act (17 U.S.C. § 101 et seq.) and applicable international treaties. Unauthorized copying, distribution, or creation of derivative works constitutes copyright infringement.</p>
          <p><strong className="text-foreground">Feedback.</strong> If you provide suggestions, ideas, or feedback about the Licensed Software, you assign to Guardian Posse, LLC all right, title, and interest in that feedback, without compensation. Guardian Posse, LLC may use feedback for any purpose without restriction or attribution.</p>
        </Accordion>

        {/* § 5 Trade Secrets */}
        <Accordion id="trade-secrets" title="§ 5. Trade Secrets & Confidentiality" icon={Lock}>
          <p><strong className="text-foreground">Trade secret protections.</strong> The following elements of the Licensed Software constitute Trade Secrets of Guardian Posse, LLC, each deriving independent economic value from their non-disclosure:</p>
          <div className="space-y-2 not-prose">
            {[
              "PCM receipt chain cryptographic architecture and HMAC key derivation logic",
              "Nucleus codec compression parameters, window sizing, and entropy coding schemes",
              "AIGoverner™ RTOS policy slot evaluation logic and kill-switch decision tree",
              "VeriGate temporal video and image evidence chain verification algorithms",
              "SpiderClaw scan detection rules, CMMC practice mapping schemas, and evidence formatting logic",
              "SpiderClaw cybersecurity chain graph traversal and Rule-of-Engagement binding logic",
              "Compliance scoring weights, control-mapping schemas, and gap-analysis heuristics",
              "API authentication architecture, rate-limit configurations, and session management logic",
              "Pricing models, customer lists, and go-to-market strategies",
            ].map(item => (
              <div key={item} className="flex items-start gap-2.5 rounded-lg border border-border bg-background/50 px-3 py-2.5">
                <Lock className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                <span className="text-sm text-muted-foreground">{item}</span>
              </div>
            ))}
          </div>
          <p className="mt-4"><strong className="text-foreground">Confidentiality obligations.</strong> You shall: (a) hold all Confidential Information in strict confidence using at least the same degree of care you use for your own most sensitive confidential information, but never less than reasonable care; (b) not disclose Confidential Information to any third party without prior written consent; (c) use Confidential Information solely for your Permitted Purpose; and (d) promptly notify Guardian Posse, LLC in writing upon discovering any unauthorized disclosure or use.</p>
          <p><strong className="text-foreground">Duration.</strong> Confidentiality obligations survive termination of this Agreement indefinitely for information constituting a Trade Secret, and for five (5) years from the date of disclosure for other Confidential Information.</p>
          <p><strong className="text-foreground">Compelled disclosure.</strong> If you are required by law, regulation, or court order to disclose Confidential Information, you shall (to the extent legally permissible): (a) provide Guardian Posse, LLC with prompt prior written notice; (b) cooperate with any protective order or equivalent protection Guardian Posse, LLC seeks; and (c) disclose only the minimum information legally required.</p>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/6 px-4 py-3 not-prose">
            <p className="text-sm text-amber-200/80">
              <strong className="text-amber-300">Federal trade secret protection:</strong> Misappropriation of Guardian Posse trade secrets may constitute a federal crime under 18 U.S.C. § 1832 (Economic Espionage Act), punishable by up to 10 years imprisonment and fines up to $5,000,000 for organizational offenders.
            </p>
          </div>
        </Accordion>

        {/* § 6 API & Integration */}
        <Accordion id="api" title="§ 6. API & Integration Use" icon={Server}>
          <p><strong className="text-foreground">API access scope.</strong> If you are granted API access to any Guardian Posse service, that access is limited to the endpoints, rate limits, data scopes, and integration use cases expressly authorized in writing. API credentials are personal and non-transferable; you may not share, publish, or distribute API keys or access tokens.</p>
          <p><strong className="text-foreground">Prohibited API uses.</strong> You may not: (a) use the API to scrape, bulk-export, or systematically extract data for storage in a competing system; (b) use API access to probe, map, or reverse-engineer the underlying platform architecture; (c) use the API to generate training data for any AI or ML system; (d) exceed documented rate limits or implement automated request patterns designed to circumvent them; or (e) use the API to submit requests on behalf of any unauthorized third party.</p>
          <p><strong className="text-foreground">Monitoring.</strong> Guardian Posse, LLC reserves the right to monitor API usage patterns for abuse, security anomalies, and compliance with this Agreement. Unusual patterns may result in rate-limit enforcement, credential suspension, or termination without notice.</p>
        </Accordion>

        {/* § 7 Security */}
        <Accordion id="security" title="§ 7. Security & Integrity Obligations" icon={Fingerprint}>
          <p><strong className="text-foreground">Your security obligations.</strong> You are responsible for: (a) maintaining the confidentiality of your login credentials, API keys, and license keys; (b) implementing reasonable access controls to prevent unauthorized access to the Licensed Software through your account; (c) promptly reporting any security vulnerability, unauthorized access, or suspected breach to <strong className="text-foreground">kojie@guardianposse.com</strong>; and (d) ensuring that any personnel, contractors, or agents you permit to use the Licensed Software are bound by obligations no less protective than this Agreement.</p>
          <p><strong className="text-foreground">No vulnerability research without authorization.</strong> You may not conduct penetration testing, vulnerability scanning, or security research against any Guardian Posse infrastructure, API, or service without prior written authorization. Authorized security research findings must be reported exclusively through the responsible disclosure channel at <strong className="text-foreground">kojie@guardianposse.com</strong> and may not be publicly disclosed without written consent.</p>
          <p><strong className="text-foreground">Chain receipt integrity.</strong> You shall not alter, forge, backdate, or misrepresent any Chain Receipt generated by the Licensed Software in any regulatory submission, audit package, investor communication, or legal proceeding. Falsification of compliance evidence may constitute fraud under applicable federal and state law independently of any breach of this Agreement.</p>
        </Accordion>

        {/* § 8 Term & Termination */}
        <Accordion id="termination" title="§ 8. Term & Termination" icon={AlertTriangle}>
          <p><strong className="text-foreground">Term.</strong> This Agreement is effective from the date you first access the Licensed Software and continues until terminated as described below or until your license period expires.</p>
          <p><strong className="text-foreground">Termination by Guardian Posse, LLC.</strong> Guardian Posse, LLC may terminate this Agreement and your license immediately upon written notice if: (a) you breach any Absolute Prohibition in § 3; (b) you become insolvent, make an assignment for the benefit of creditors, or become subject to bankruptcy proceedings; or (c) your account is determined to be fraudulent or used for unauthorized purposes. For any other material breach, Guardian Posse, LLC will provide written notice and a ten (10) day cure period before terminating.</p>
          <p><strong className="text-foreground">Effect of termination.</strong> Upon termination: (a) all license grants immediately cease; (b) you must immediately delete all copies of the Licensed Software, API credentials, and any cached outputs in your control; (c) confidentiality and IP obligations survive; and (d) Guardian Posse, LLC may pursue all available legal remedies for pre-termination breaches.</p>
          <p><strong className="text-foreground">Survival.</strong> §§ 4, 5, 7 (chain receipt integrity), 9, 10, and 11 survive any termination or expiration of this Agreement.</p>
        </Accordion>

        {/* § 9 Warranty Disclaimer */}
        <Accordion id="warranty" title="§ 9. Warranty Disclaimer" icon={Eye}>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/6 px-4 py-4 not-prose">
            <p className="text-sm text-amber-200/80 leading-relaxed uppercase tracking-wide font-mono text-xs">
              THE LICENSED SOFTWARE IS PROVIDED "AS IS" AND "AS AVAILABLE" WITHOUT WARRANTY OF ANY KIND. GUARDIAN POSSE, LLC EXPRESSLY DISCLAIMS ALL WARRANTIES, WHETHER EXPRESS, IMPLIED, STATUTORY, OR OTHERWISE, INCLUDING ANY IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, TITLE, AND NON-INFRINGEMENT. GUARDIAN POSSE, LLC DOES NOT WARRANT THAT THE LICENSED SOFTWARE WILL BE UNINTERRUPTED, ERROR-FREE, OR FREE OF SECURITY VULNERABILITIES, OR THAT ANY DEFECTS WILL BE CORRECTED.
            </p>
          </div>
          <p>The Licensed Software is a technical compliance tool. Nothing in the Licensed Software constitutes legal advice, regulatory approval, certification, or assurance of compliance. All regulatory determinations must be confirmed with the applicable regulatory authority. Guardian Posse, LLC expressly disclaims any warranty that use of the Licensed Software will result in regulatory approval, audit clearance, or contract award.</p>
        </Accordion>

        {/* § 10 Limitation of Liability */}
        <Accordion id="liability" title="§ 10. Limitation of Liability" icon={Scale}>
          <div className="rounded-xl border border-border bg-background/50 px-4 py-4 not-prose mb-4">
            <p className="text-sm text-muted-foreground leading-relaxed uppercase tracking-wide font-mono text-xs">
              TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, IN NO EVENT SHALL GUARDIAN POSSE, LLC BE LIABLE FOR ANY INDIRECT, INCIDENTAL, SPECIAL, CONSEQUENTIAL, PUNITIVE, OR EXEMPLARY DAMAGES — INCLUDING LOSS OF PROFITS, LOSS OF DATA, LOSS OF GOODWILL, OR BUSINESS INTERRUPTION — ARISING FROM OR RELATED TO THIS AGREEMENT OR YOUR USE OF THE LICENSED SOFTWARE, EVEN IF GUARDIAN POSSE, LLC HAS BEEN ADVISED OF THE POSSIBILITY OF SUCH DAMAGES.
            </p>
          </div>
          <p><strong className="text-foreground">Aggregate liability cap.</strong> Guardian Posse, LLC's total aggregate liability to you for all claims arising under this Agreement, regardless of the form of action or theory of recovery, shall not exceed the greater of: (a) the total amount you paid to Guardian Posse, LLC in the twelve (12) months immediately preceding the claim; or (b) one hundred dollars ($100). This cap does not apply to claims arising from misappropriation of trade secrets, infringement of IP rights, or fraud.</p>
        </Accordion>

        {/* § 11 General */}
        <Accordion id="general" title="§ 11. Governing Law & General Provisions" icon={Globe}>
          <p><strong className="text-foreground">Governing law.</strong> This Agreement is governed by the laws of the State of Arkansas without regard to its conflict-of-law provisions. Any dispute not resolved by negotiation shall be submitted to binding arbitration under JAMS rules in Little Rock, Arkansas, except that Guardian Posse, LLC may seek injunctive relief in any court of competent jurisdiction to prevent irreparable harm — particularly to protect trade secrets or IP rights — without posting bond.</p>
          <p><strong className="text-foreground">Injunctive relief.</strong> You acknowledge that breach of §§ 3 (prohibitions), 4 (IP), or 5 (trade secrets) would cause Guardian Posse, LLC irreparable harm for which monetary damages are an inadequate remedy. Guardian Posse, LLC is therefore entitled to seek immediate injunctive relief in addition to all other legal remedies upon any such breach or threatened breach, without proof of actual damages and without the requirement to post bond.</p>
          <p><strong className="text-foreground">Entire agreement.</strong> This Agreement, together with any executed Partner Agreement, Subscription Agreement, or API Agreement, constitutes the entire agreement between the parties regarding the Licensed Software and supersedes all prior representations, understandings, and agreements. In the event of conflict, the more specific agreement (e.g., a White-Label Partner Agreement) controls over this general SLA for the matters it specifically addresses.</p>
          <p><strong className="text-foreground">Severability.</strong> If any provision of this Agreement is found unenforceable, it shall be modified to the minimum extent necessary to make it enforceable, and the remaining provisions shall continue in full force.</p>
          <p><strong className="text-foreground">No waiver.</strong> Failure by Guardian Posse, LLC to enforce any provision of this Agreement shall not constitute a waiver of that provision or any other provision. All waivers must be in writing and signed by an authorized officer of Guardian Posse, LLC.</p>
          <p><strong className="text-foreground">Updates.</strong> Guardian Posse, LLC may update this Agreement at any time by publishing the revised version at guardianposse.com/legal?tab=software-license. Material changes affecting existing license holders will be communicated by email at least 14 days before taking effect. Continued use of the Licensed Software after the effective date constitutes acceptance.</p>
          <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 not-prose">
            <p className="text-xs text-primary/80">Questions about this Agreement: <span className="font-mono font-bold text-primary">kojie@guardianposse.com</span></p>
          </div>
        </Accordion>

      </div>
    </div>
  );
}

// ── PAYMENTS & REFUNDS ──────────────────────────────────────────────────────
const EFFECTIVE_PAYMENTS_DATE = "4 August 2026";

function PaymentsAndRefunds() {
  return (
    <div className="space-y-10">

      {/* TL;DR */}
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <CreditCard className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — Plain English Summary</p>
        </div>
        <KeyPoint type="green">Payments are processed securely by Stripe. Your card details never touch Guardian Posse servers.</KeyPoint>
        <KeyPoint type="blue">Pilot ($4,500) and Professional ($9,500) deposits initiate the Partner Agreement process. A countersigned Partner Agreement is delivered within 2 business days of payment clearing.</KeyPoint>
        <KeyPoint type="yellow">Deposits are non-refundable once the Partner Agreement is countersigned and delivered, except in the limited circumstances described in § 3 below.</KeyPoint>
        <KeyPoint type="orange">Enterprise deployments are invoiced separately under a custom Statement of Work. This policy does not govern those arrangements.</KeyPoint>
      </div>

      {/* § 1 Payment Processing */}
      <SectionBlock title="§ 1. Payment Processing" icon={<CreditCard className="w-4 h-4" />}>
        <P><Highlight>Payment processor.</Highlight> All card payments are processed by Stripe, Inc. (San Francisco, CA). Guardian Posse, LLC does not store, transmit, or have access to full card numbers, CVV codes, or bank account details at any point. Stripe's processing is governed by Stripe's own Privacy Policy and Terms of Service, available at stripe.com.</P>
        <P><Highlight>Accepted payment methods.</Highlight> Visa, Mastercard, American Express, and Discover credit and debit cards are accepted for Pilot and Professional deployment deposits. ACH / wire transfer is available for Enterprise engagements by prior written arrangement. Cryptocurrency payments are not accepted.</P>
        <P><Highlight>Currency.</Highlight> All prices are listed and charged in United States Dollars (USD). International cardholders are responsible for any foreign transaction fees, currency conversion fees, or bank charges imposed by their card issuer. Guardian Posse, LLC has no control over and will not reimburse those third-party fees.</P>
        <P><Highlight>Receipts.</Highlight> Stripe emails a payment receipt to the address provided at checkout within minutes of a successful transaction. Guardian Posse, LLC will also email a separate deposit confirmation and a copy of the unsigned Partner Agreement within one (1) business day of receiving confirmation from Stripe that payment has cleared.</P>
        <P><Highlight>Sales tax.</Highlight> Guardian Posse, LLC is currently not registered to collect sales tax in any U.S. jurisdiction. Clients are solely responsible for determining and remitting any applicable state or local sales or use taxes on software licenses in their jurisdiction.</P>
      </SectionBlock>

      {/* § 2 Deposit & License Terms */}
      <SectionBlock title="§ 2. Deposit & License Terms" icon={<Building2 className="w-4 h-4" />}>
        <P>The following table summarizes what each deposit tier covers. Specific terms are confirmed in the Partner Agreement countersigned by Guardian Posse, LLC.</P>
        <div className="overflow-x-auto not-prose mt-2">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Tier</th>
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Deposit</th>
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">License Window</th>
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Sites</th>
                <th className="text-left py-2 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Agreement Delivery</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { tier: "Pilot Deployment",        deposit: "$4,500 USD", window: "6 months from agreement date", sites: "Up to 3",   delivery: "2 business days" },
                { tier: "Professional Deployment", deposit: "$9,500 USD", window: "12 months from agreement date", sites: "Up to 15",  delivery: "2 business days" },
                { tier: "Enterprise Deployment",   deposit: "Per SOW",    window: "Per SOW",                       sites: "Unlimited", delivery: "Per negotiation" },
              ].map(row => (
                <tr key={row.tier}>
                  <td className="py-2.5 pr-4 font-semibold text-foreground">{row.tier}</td>
                  <td className="py-2.5 pr-4 text-primary font-mono font-bold">{row.deposit}</td>
                  <td className="py-2.5 pr-4 text-muted-foreground">{row.window}</td>
                  <td className="py-2.5 pr-4 text-muted-foreground">{row.sites}</td>
                  <td className="py-2.5 text-muted-foreground">{row.delivery}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <P><Highlight>Deposit application.</Highlight> Deposits paid under this policy are applied in full toward the first-year license fees described in the Partner Agreement. No additional license fee is invoiced for the initial license window. Renewal pricing is set forth in the Partner Agreement.</P>
        <P><Highlight>Services commencement.</Highlight> Guardian Posse, LLC will begin onboarding the partner and preparing deployment materials upon (a) Stripe confirming payment has cleared, and (b) the partner returning a countersigned copy of the Partner Agreement. Guardian Posse, LLC will not withhold the agreement unreasonably; countersigning takes place within 2 business days of payment clearing.</P>
        <P><Highlight>No automatic renewal.</Highlight> Licenses do not auto-renew. Guardian Posse, LLC will provide a renewal notice no fewer than 30 days before the license window expires. Renewal pricing may differ from the initial deposit and will be confirmed in writing before any charge is made.</P>
      </SectionBlock>

      {/* § 3 Refund Policy */}
      <SectionBlock title="§ 3. Refund Policy" icon={<RefreshCw className="w-4 h-4" />}>

        <div className="rounded-xl border border-amber-500/30 bg-amber-500/6 px-4 py-4 mb-6 not-prose">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-200/80 leading-relaxed">
              <strong className="text-amber-300">Deposits are non-refundable</strong> once the Partner Agreement has been countersigned and delivered by Guardian Posse, LLC.
              Requests submitted before countersigning are fully refunded without penalty.
              Limited post-agreement refund grounds are listed below.
            </p>
          </div>
        </div>

        <P><Highlight>3.1 Full refund — agreement not yet countersigned.</Highlight> If Guardian Posse, LLC has not yet countersigned and delivered the Partner Agreement, and the partner submits a written refund request to <Highlight>kojie@guardianposse.com</Highlight> within 5 business days of the payment date, a full refund will be issued to the original payment method within 10 business days. Stripe processing fees (typically 2.9% + $0.30) are non-recoverable by Guardian Posse, LLC and will be deducted from the refunded amount.</P>

        <P><Highlight>3.2 Full refund — Guardian Posse material breach.</Highlight> If Guardian Posse, LLC fails to deliver a countersigned Partner Agreement within 5 business days of payment clearing (absent extraordinary circumstances communicated in writing), the partner is entitled to a full refund on request, including the Stripe processing fee. Guardian Posse, LLC will contact the partner to resolve any delivery delay before a refund is processed.</P>

        <P><Highlight>3.3 Partial refund — unused license period.</Highlight> If, after the Partner Agreement is countersigned, the partner terminates the engagement in writing and has not yet received SpiderClaw agent credentials, an AIGoverner™ SDK license key, or any deployment support, Guardian Posse, LLC will at its discretion consider a partial refund equal to a pro-rata portion of the unused license period, less a $500 administrative fee. This is a discretionary accommodation, not a contractual right, and must be requested within 30 days of the original payment date.</P>

        <P><Highlight>3.4 No refund after deployment.</Highlight> No refund is available once the partner has received (a) SpiderClaw agent installation credentials, (b) an AIGoverner™ RTOS SDK license key, or (c) any deployment engineering services or onboarding call, regardless of whether the partner subsequently uses those materials.</P>

        <P><Highlight>3.5 How to request a refund.</Highlight> Email <Highlight>kojie@guardianposse.com</Highlight> with the subject line "Refund Request — [Your Company Name]". Include the Stripe receipt number, the payment date, and the reason for the request. Guardian Posse, LLC will acknowledge all refund requests within 2 business days.</P>

        <P><Highlight>3.6 Chargebacks.</Highlight> Initiating a payment dispute or chargeback through your card issuer without first contacting Guardian Posse, LLC as described in § 3.5 constitutes a material breach of the Partner Agreement and may result in suspension of all services and termination of the license. Guardian Posse, LLC reserves the right to contest any chargeback in which the policy conditions above have not been satisfied.</P>

        {/* Refund matrix */}
        <div className="rounded-xl border border-border bg-background/50 overflow-hidden not-prose mt-4">
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 px-4 py-2 border-b border-border/40">Refund eligibility at a glance</div>
          {[
            { scenario: "Request before countersigning, within 5 business days",  outcome: "Full refund (minus Stripe fee)",  type: "green" },
            { scenario: "GP fails to deliver agreement within 5 business days",   outcome: "Full refund including Stripe fee", type: "green" },
            { scenario: "After countersigning, no deployment materials received",  outcome: "Discretionary partial refund",     type: "yellow" },
            { scenario: "After SpiderClaw creds / SDK key / onboarding received", outcome: "No refund",                        type: "red" },
            { scenario: "Chargeback without contacting us first",                 outcome: "License suspended, contested",     type: "red" },
          ].map(({ scenario, outcome, type }) => (
            <div key={scenario} className="flex items-start gap-3 px-4 py-3 border-b border-border/30 last:border-0">
              {type === "green"  && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0 mt-0.5" />}
              {type === "yellow" && <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />}
              {type === "red"    && <XCircle className="w-3.5 h-3.5 text-red-500 shrink-0 mt-0.5" />}
              <div className="flex-1 min-w-0">
                <span className="text-xs text-muted-foreground">{scenario}</span>
              </div>
              <span className={`text-xs font-semibold shrink-0 ml-4 ${type === "green" ? "text-emerald-400" : type === "yellow" ? "text-amber-400" : "text-red-400"}`}>{outcome}</span>
            </div>
          ))}
        </div>
      </SectionBlock>

      {/* § 4 Pricing & Changes */}
      <SectionBlock title="§ 4. Pricing & Future Changes" icon={<Eye className="w-4 h-4" />}>
        <P><Highlight>Current pricing.</Highlight> The Pilot Deployment deposit is $4,500 USD and the Professional Deployment deposit is $9,500 USD as of the effective date of this policy. Prices are subject to change at any time without prior notice for new purchases. Price changes do not affect deposits already paid or Partner Agreements already countersigned.</P>
        <P><Highlight>Promotional pricing.</Highlight> Guardian Posse, LLC may from time to time offer promotional rates or discounted access to specific partners. Promotional terms are valid only for the transaction to which they apply and do not create an obligation to offer the same terms in future renewals.</P>
        <P><Highlight>No price matching.</Highlight> Guardian Posse, LLC does not offer price-matching against competitors or prior promotional rates.</P>
      </SectionBlock>

      {/* § 5 Stripe Data */}
      <SectionBlock title="§ 5. Stripe Data Handling" icon={<Lock className="w-4 h-4" />}>
        <P><Highlight>What Stripe collects at checkout.</Highlight> When you initiate checkout, Stripe collects your email address, card number, expiry date, CVV, billing ZIP/postal code, and IP address. Guardian Posse, LLC receives from Stripe: your email address, the last 4 digits of the card used, the card brand, the charge amount, a transaction ID, and whether the charge succeeded or failed. Guardian Posse, LLC does not receive and never stores your full card number, CVV, or bank account credentials.</P>
        <P><Highlight>Stripe's privacy policy.</Highlight> Stripe's collection and use of your payment data is governed by Stripe's Privacy Policy (stripe.com/privacy). By completing checkout you are also agreeing to Stripe's terms. For questions about data Stripe holds about you, contact Stripe directly at stripe.com/privacy.</P>
        <P><Highlight>What Guardian Posse stores.</Highlight> Guardian Posse, LLC stores: the email address provided at checkout, the Stripe payment intent ID, the charge amount, the timestamp, and the selected tier. This record is used for partner agreement delivery, refund processing, and audit purposes. It is retained for 7 years in compliance with record-keeping requirements applicable to commercial contracts under Arkansas law.</P>
      </SectionBlock>

      {/* § 6 Disputes */}
      <SectionBlock title="§ 6. Billing Disputes & Contact" icon={<Scale className="w-4 h-4" />}>
        <P><Highlight>Billing dispute process.</Highlight> If you believe you have been charged in error, contact <Highlight>kojie@guardianposse.com</Highlight> within 30 days of the charge date. Include the Stripe receipt number and a description of the dispute. Guardian Posse, LLC will investigate and respond within 5 business days. Most billing errors are resolved without the need for a card dispute.</P>
        <P><Highlight>Governing law.</Highlight> This Payment Policy, and any dispute arising from a transaction with Guardian Posse, LLC, is governed by the laws of the <Highlight>State of Arkansas</Highlight>, without regard to its conflict-of-law provisions. Any unresolved dispute shall be submitted to binding arbitration under JAMS rules, with proceedings conducted in Little Rock, Arkansas, except that either party may seek injunctive or other equitable relief in any court of competent jurisdiction.</P>
        <P><Highlight>Policy updates.</Highlight> Guardian Posse, LLC may update this Payment Policy at any time. The effective date above will be updated when changes are made. Material changes affecting existing Partner Agreements will be communicated by email to the address on file at least 14 days before taking effect. Continued use of the platform following notice constitutes acceptance of the updated terms.</P>
        <div className="rounded-xl border border-primary/20 bg-primary/5 px-4 py-3 not-prose mt-4">
          <p className="text-xs text-primary/80 leading-relaxed">
            <span className="font-bold text-primary">Payment & billing questions:</span>{" "}
            Email <span className="font-mono font-bold text-primary">kojie@guardianposse.com</span> — include your Stripe receipt number.
            Response within 2 business days. This policy is effective as of {EFFECTIVE_PAYMENTS_DATE}.
          </p>
        </div>
      </SectionBlock>

    </div>
  );
}

// ── GOVERNMENT CONTRACTS ────────────────────────────────────────────────────
function GovernmentContracts() {
  return (
    <div className="space-y-10">

      {/* TL;DR */}
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Building2 className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">Federal Acquisition Regulation — Warranty & Representations</p>
        </div>
        <KeyPoint type="green"><Highlight>Guardian Posse, LLC</Highlight> makes the following express warranties and representations to any U.S. Federal Government prime contractor, subcontractor, or contracting officer who acquires the Licensed Software or related services under a Federal contract. These warranties are in addition to, and do not limit, any obligations in the Software License Agreement or applicable contract terms.</KeyPoint>
        <KeyPoint type="blue"><Highlight>Scope.</Highlight> This section applies when Guardian Posse, LLC is acting as a contractor or subcontractor in performance of a Federal contract or when the Licensed Software is delivered to or accessed by a Federal agency. For commercial transactions with private-sector customers only, these FAR representations are provided as informational posture disclosures.</KeyPoint>
        <KeyPoint type="yellow"><Highlight>Effective date of representations:</Highlight> 4 August 2026. Guardian Posse, LLC will update these representations when any material fact changes.</KeyPoint>
        <KeyPoint type="orange"><Highlight>Not a flow-down waiver.</Highlight> These representations apply to Guardian Posse, LLC directly. Flow-down obligations to subcontractors are specified in § 7 below. Licensees who are prime contractors must independently satisfy their own FAR clause obligations and may not represent that Guardian Posse's compliance satisfies their prime-contract requirements without a separate written subcontract incorporating these obligations.</KeyPoint>
      </div>

      {/* FAR 52.204-21 */}
      <SectionBlock title="§ 1. FAR 52.204-21 — Basic CUI Safeguarding (Level 1 Baseline)" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-background/50 border border-border rounded-lg p-3 mb-3">
          <p className="text-[10px] font-mono text-muted-foreground/70 mb-1">Federal Acquisition Regulation · 52.204-21 · Basic Safeguarding of Covered Contractor Information Systems</p>
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Regulatory requirement:</Highlight> Contractors must apply 15 basic safeguarding requirements from NIST SP 800-171 Rev. 2 Appendix E to any covered contractor information system (CCIS) that processes, stores, or transmits Federal Contract Information (FCI).</p>
        </div>
        <P><Highlight>Warranty.</Highlight> Guardian Posse, LLC warrants that any covered contractor information system used in performance of a Federal contract applies the following basic safeguarding controls, organized by NIST SP 800-171 domain:</P>
        <div className="overflow-x-auto not-prose mt-2">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Control Domain</th>
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Practice IDs</th>
                <th className="text-left py-2 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Platform Implementation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { domain: "Access Control (AC)", ids: "AC.1.001 · AC.1.002", impl: "Role-based access control with per-project ACLs. No FCI accessible to unauthorized users. Admin gate with email OTP on destructive operations." },
                { domain: "Awareness & Training (AT)", ids: "AT.2.056", impl: "Acceptable Use Policy disclosed at account creation. Users must accept terms before accessing project environments containing FCI." },
                { domain: "Configuration Management (CM)", ids: "CM.2.061 · CM.2.062", impl: "Baseline server configurations maintained in version-controlled infrastructure. System component inventory via SpiderClaw agent. Unauthorized software flagged." },
                { domain: "Identification & Authentication (IA)", ids: "IA.1.076 · IA.1.077", impl: "Multi-factor authentication via Clerk (TOTP). Unique user identifiers enforced; no shared accounts. Session tokens bound to issuing identity." },
                { domain: "Incident Response (IR)", ids: "IR.2.092 · IR.2.093", impl: "Security incident response procedures documented in SECURITY-BRIEF.md. Breach notification within 72 hours to contracting officer. Incident log retained." },
                { domain: "Maintenance (MA)", ids: "MA.2.111 · MA.2.112", impl: "System maintenance performed by Guardian Posse, LLC personnel only. Remote maintenance sessions logged and reviewed. No external maintenance access without authorization." },
                { domain: "Media Protection (MP)", ids: "MP.1.118", impl: "Project data stored in encrypted-at-rest PostgreSQL (AES-256). Exports and backups are encrypted. No FCI on removable media without authorization." },
                { domain: "Physical Protection (PE)", ids: "PE.1.131 · PE.1.132", impl: "Infrastructure hosted on Replit (SOC 2 Type II in assessment). Physical access to server facilities controlled by Replit's data center controls." },
                { domain: "Risk Assessment (RA)", ids: "RA.3.147", impl: "Periodic vulnerability scanning via SpiderClaw Pen Testing Hub (FAM-PTH). STIG compliance chain (FAM-STG) validates system hardening before contract deployment." },
                { domain: "System & Comms Protection (SC)", ids: "SC.1.175 · SC.3.177", impl: "TLS 1.3 enforced on all in-transit data. Network segmentation via per-project tenant isolation. CUI labeled and separated from non-CUI processing environments." },
                { domain: "System & Info Integrity (SI)", ids: "SI.1.210 · SI.1.211", impl: "Malware protection via host-level controls. Security alerts monitored. Patches applied on rolling 30-day cycle for critical CVEs (FAM-AGP offline CVE sync)." },
              ].map(row => (
                <tr key={row.domain}>
                  <td className="py-2.5 pr-4 font-semibold text-foreground text-[11px]">{row.domain}</td>
                  <td className="py-2.5 pr-4 text-primary font-mono text-[10px]">{row.ids}</td>
                  <td className="py-2.5 text-muted-foreground text-[11px]">{row.impl}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 mt-3">
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>FCI handling commitment:</Highlight> Guardian Posse, LLC will not process, store, or transmit Federal Contract Information outside authorized covered contractor information systems. Any cloud sub-processor handling FCI will be disclosed to the contracting officer and will be subject to equivalent safeguarding obligations. Current sub-processors handling FCI under active Federal contracts will be listed in the applicable contract's DPA amendment.</p>
        </div>
      </SectionBlock>

      {/* FAR 52.204-24 */}
      <SectionBlock title="§ 2. FAR 52.204-24 — Section 889 Telecommunications Representation" icon={<Shield className="w-4 h-4" />}>
        <div className="bg-background/50 border border-border rounded-lg p-3 mb-3">
          <p className="text-[10px] font-mono text-muted-foreground/70 mb-1">Federal Acquisition Regulation · 52.204-24 · Representation Regarding Certain Telecommunications and Video Surveillance Services or Equipment</p>
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Regulatory requirement:</Highlight> Contractors must represent whether they do or do not provide or use covered telecommunications equipment or services as defined in Section 889 of the FY2019 National Defense Authorization Act (Pub. L. 115-232).</p>
        </div>
        <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-4">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-xs font-bold text-emerald-300 mb-1.5">Affirmative Representation — Section 889(a)(1)(A) and (a)(1)(B)</p>
              <p className="text-sm text-muted-foreground leading-relaxed">
                Guardian Posse, LLC <Highlight>does not</Highlight> provide covered telecommunications equipment or services as part of its offered products or services, and <Highlight>does not</Highlight> use covered telecommunications equipment or services in the performance of any contract, subcontract, or other contractual instrument.
              </p>
            </div>
          </div>
        </div>
        <P><Highlight>Covered entities (Section 889 definition).</Highlight> The following entities and their subsidiaries or affiliates are covered under this representation:</P>
        <Ul items={[
          "Huawei Technologies Company (and affiliates including HiSilicon Technologies)",
          "ZTE Corporation",
          "Hytera Communications Corporation",
          "Hangzhou Hikvision Digital Technology Company",
          "Dahua Technology Company",
          "Any subsidiary, affiliate, or successor of the above, as updated by the Federal Acquisition Regulatory Council",
        ]} />
        <P><Highlight>Basis for representation.</Highlight> Guardian Posse, LLC has reviewed its hardware infrastructure, cloud service provider stack, network equipment, video surveillance systems (if any), and telecommunications services. No covered equipment or services from the entities listed above are in use in any system used to perform Federal contract work. The platform's production infrastructure runs on Replit (US-based), with telecommunications services through US-based carriers not affiliated with covered entities.</P>
        <P><Highlight>Ongoing obligation.</Highlight> Guardian Posse, LLC will immediately notify the contracting officer if it learns that covered telecommunications equipment or services are introduced into the performance environment. This representation is updated with each new offer, renewal, or contract modification.</P>
      </SectionBlock>

      {/* FAR 52.215-2 */}
      <SectionBlock title="§ 3. FAR 52.215-2 — Audit and Records — Cost Proposals" icon={<FileText className="w-4 h-4" />}>
        <div className="bg-background/50 border border-border rounded-lg p-3 mb-3">
          <p className="text-[10px] font-mono text-muted-foreground/70 mb-1">Federal Acquisition Regulation · 52.215-2 · Audit and Records — Negotiation</p>
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Regulatory requirement:</Highlight> Contractors must maintain books, records, documents, and other evidence sufficient to reflect properly all costs claimed, and make those records available to the Comptroller General, the Inspector General, and authorized representatives for examination, audit, and reproduction.</p>
        </div>
        <P><Highlight>Warranty.</Highlight> Guardian Posse, LLC warrants the following with respect to any cost-type, time-and-materials, or labor-hour Federal contract or subcontract, or to any contract requiring submission of cost or pricing data under 10 U.S.C. § 3702 or 41 U.S.C. § 3502:</P>
        <div className="grid grid-cols-1 gap-3 not-prose mt-2">
          {[
            { title: "Accounting System Adequacy", body: "Guardian Posse, LLC maintains an accounting system capable of accumulating and reporting costs on individual contracts, distinguishing direct from indirect costs, and segregating allowable from unallowable costs consistent with FAR Part 31 Cost Principles and GAAP." },
            { title: "Record Retention", body: "All books, records, documents, and other evidence related to contract cost proposals and performance are retained for a minimum of three (3) years after final payment on the contract, or such longer period as may be required by the contracting officer. Records subject to an ongoing audit, litigation, or claim are retained until final resolution plus three (3) years." },
            { title: "Audit Access", body: "Upon reasonable advance written notice, Guardian Posse, LLC will make available to the Comptroller General of the United States, the Inspector General of any agency with audit jurisdiction, and their authorized representatives: all books, records, documents, and supporting data related to contract proposals and performance, including labor timesheets, purchase orders, subcontractor invoices, and cost allocation records." },
            { title: "Cost or Pricing Data", body: "When required under the Truth in Negotiations Act (TINA, 10 U.S.C. § 3702), Guardian Posse, LLC will certify that cost or pricing data submitted in support of a contract negotiation is accurate, complete, and current as of the date of agreement on price. Any defective pricing discovered after contract award will be reported promptly to the contracting officer." },
            { title: "Subcontractor Flow-Down", body: "Guardian Posse, LLC will include the substance of FAR 52.215-2 in all cost-type or T&M subcontracts exceeding the simplified acquisition threshold, and will ensure subcontractor cost records are available to the same government representatives with the same notice and access rights." },
          ].map(({ title, body }) => (
            <div key={title} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground mb-1.5">{title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
        <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-lg p-3 mt-3">
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Note on commercial item contracting.</Highlight> Guardian Posse, LLC's platform products are commercial items as defined in FAR 2.101. For fixed-price commercial item contracts (FAR Part 12), FAR 52.215-2 does not apply and no cost or pricing data certification is required. This warranty applies exclusively to cost-type, T&M, or non-commercial contract vehicles where FAR 52.215-2 is incorporated by the contracting officer.</p>
        </div>
      </SectionBlock>

      {/* FAR 52.222-54 */}
      <SectionBlock title="§ 4. FAR 52.222-54 — Employment Eligibility Verification (E-Verify)" icon={<Users className="w-4 h-4" />}>
        <div className="bg-background/50 border border-border rounded-lg p-3 mb-3">
          <p className="text-[10px] font-mono text-muted-foreground/70 mb-1">Federal Acquisition Regulation · 52.222-54 · Employment Eligibility Verification</p>
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Regulatory requirement:</Highlight> Contractors performing on contracts exceeding the simplified acquisition threshold and 120 days must enroll in E-Verify and verify employment eligibility of all employees assigned to the contract, including new hires throughout performance.</p>
        </div>
        <P><Highlight>Warranty.</Highlight> Guardian Posse, LLC warrants the following with respect to any Federal contract for which FAR 52.222-54 is incorporated by the contracting officer:</P>
        <div className="grid grid-cols-1 gap-3 not-prose mt-2">
          {[
            { title: "E-Verify Enrollment", body: "Guardian Posse, LLC is enrolled as an employer participant in the E-Verify program operated jointly by the U.S. Department of Homeland Security (DHS) and the Social Security Administration (SSA). Enrollment is maintained in active status throughout the period of any Federal contract to which this clause applies." },
            { title: "Verification of New Hires", body: "All new employees hired after the award of a Federal contract subject to FAR 52.222-54 are processed through E-Verify within three (3) business days of their first day of employment. Guardian Posse, LLC does not knowingly employ unauthorized aliens in performance of Federal contracts." },
            { title: "Verification of Assigned Employees", body: "All current employees assigned to work directly on a Federal contract subject to FAR 52.222-54 are processed through E-Verify within 90 days of contract award (or within 30 days of assignment for employees assigned after award). Guardian Posse, LLC maintains E-Verify case verification records for the duration of the contract plus three (3) years." },
            { title: "Non-Discrimination", body: "Guardian Posse, LLC conducts E-Verify verification in a non-discriminatory manner, verifying all new hires regardless of national origin, citizenship status, or perceived immigration status, consistent with the Immigrant and Employee Rights Section (IER) guidance and 8 U.S.C. § 1324b." },
            { title: "Subcontractor Flow-Down", body: "Guardian Posse, LLC will include the E-Verify requirement in all subcontracts for work subject to FAR 52.222-54, requiring each subcontractor to enroll in E-Verify and verify its own employees assigned to the contract. Subcontractor compliance will be monitored and reported to the contracting officer upon request." },
          ].map(({ title, body }) => (
            <div key={title} className="bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-foreground mb-1.5">{title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-3 mt-3">
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Applicability threshold.</Highlight> FAR 52.222-54 applies to contracts exceeding the Simplified Acquisition Threshold ($250,000 as of the date of this policy) with a period of performance exceeding 120 days. It does not apply to contracts solely for COTS items, services performed outside the United States, or contracts for which the agency head has granted a waiver. Guardian Posse, LLC will confirm applicability with the contracting officer during contract formation.</p>
        </div>
      </SectionBlock>

      {/* FAR 52.227-14 */}
      <SectionBlock title="§ 5. FAR 52.227-14 — Government Data Rights — Commercial Software Carve-Out" icon={<Lock className="w-4 h-4" />}>
        <div className="bg-background/50 border border-border rounded-lg p-3 mb-3">
          <p className="text-[10px] font-mono text-muted-foreground/70 mb-1">Federal Acquisition Regulation · 52.227-14 · Rights in Data — General · Alternates I–V</p>
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Regulatory requirement:</Highlight> Establishes the government's rights in data (including software) produced or delivered under a Federal contract. Commercial computer software developed at private expense is subject to a restricted rights carve-out under FAR 52.227-14(c)(1)(ii) and DFARS 252.227-7014, limiting the government to use, execution, and display rights only.</p>
        </div>
        <P><Highlight>Commercial software designation.</Highlight> Guardian Posse, LLC hereby warrants and represents that all software products and platforms — including but not limited to: Guardian QS, SpiderClaw™, VeriGate™, Nucleus PCM codec, AIGoverner™ RTOS SDK, PCM^RTOS governance engine, and all associated APIs, tooling, firmware, and documentation — constitute <Highlight>commercial computer software</Highlight> and <Highlight>commercial computer software documentation</Highlight> as those terms are defined in:</P>
        <Ul items={[
          "FAR 2.101 — definition of 'commercial item' (software customarily used by the general public or non-governmental entities, sold in the commercial marketplace, or offered for sale or license to the general public)",
          "DFARS 252.227-7014 — rights in noncommercial technical data and noncommercial computer software (confirming commercial software receives separate, limited treatment)",
          "48 C.F.R. § 27.405-3 — restricted rights in computer software developed at private expense",
        ]} />
        <div className="grid grid-cols-1 gap-3 not-prose mt-3">
          {[
            {
              title: "Basis: Developed Entirely at Private Expense",
              body: "The Licensed Software was developed entirely at the private expense of Guardian Posse, LLC and its affiliated inventors. No Federal funding, contract, grant, cooperative agreement, or other government instrument contributed to the development of any portion of the core platform software. All 845+ patent-pending inventions (GP-#1 through GP-#1846) were conceived and reduced to practice by Guardian Posse, LLC using exclusively private resources."
            },
            {
              title: "Government's License — Limited Rights",
              body: "In the absence of a specific expanded license grant in the applicable contract, the Federal Government receives only the minimum rights under FAR 52.227-14(c)(1)(ii): the right to use, execute, reproduce (for backup and archival purposes only), display, and disclose the software solely for government purposes within the government, and to have or authorize others to do so for government purposes only. The government receives no right to modify, distribute, sublicense, create derivative works, or use the software for non-government purposes."
            },
            {
              title: "Restricted Rights Legend (FAR 52.227-14(g)(3))",
              body: "All Licensed Software delivered to the Federal Government will be marked with the following restricted rights legend: 'RESTRICTED RIGHTS — Use, duplication, or disclosure by the Government is subject to restrictions as set forth in subparagraph (c)(1)(ii) of the Rights in Technical Data and Computer Software clause at DFARS 252.227-7013, and FAR 52.227-14(c)(1)(ii). Contractor/manufacturer: Guardian Posse, LLC, Pulaski County, Arkansas.'"
            },
            {
              title: "No Waiver of IP Rights",
              body: "Delivery of Licensed Software to the Federal Government under any contract, task order, or blanket purchase agreement does not constitute a waiver of Guardian Posse's trade secrets, copyrights, or patent rights. The government's restricted use license does not preclude Guardian Posse from enforcing its full IP portfolio against any third party, including government contractors who exceed the scope of the restricted use license."
            },
            {
              title: "DFARS Alternate — DOD Contracts",
              body: "For contracts with the Department of Defense, the equivalent protection is provided under DFARS 252.227-7014 (Rights in Noncommercial Computer Software and Noncommercial Computer Software Documentation). Guardian Posse's software qualifies as commercial computer software under both FAR and DFARS standards, and the government receives the same limited license as described above. Guardian Posse will assert the commercial software carve-out in all DOD contracts by including the appropriate assertion in its technical data and software rights schedule under DFARS 252.227-7017."
            },
          ].map(({ title, body }) => (
            <div key={title} className="bg-background/50 border border-border rounded-lg p-4">
              <p className="text-xs font-bold text-foreground mb-1.5">{title}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{body}</p>
            </div>
          ))}
        </div>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-3 mt-3">
          <p className="text-xs text-muted-foreground leading-relaxed"><Highlight>Contractor assertion.</Highlight> Consistent with DFARS 252.227-7017, Guardian Posse, LLC asserts that all technical data and software in its portfolio is either: (a) commercial computer software developed at private expense (restricted rights apply); or (b) proprietary trade secret data (no rights granted to government beyond the minimum). No item in the Guardian Posse IP portfolio is subject to unlimited rights or government purpose rights absent a specific written expansion agreement.</p>
        </div>
      </SectionBlock>

      {/* Flow-Down */}
      <SectionBlock title="§ 6. Additional FAR Obligations" icon={<Globe className="w-4 h-4" />}>
        <P>In addition to the five clauses above, Guardian Posse, LLC acknowledges the following FAR/DFARS obligations applicable to Federal contracting activity:</P>
        <div className="overflow-x-auto not-prose mt-2">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="border-b border-border">
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Clause</th>
                <th className="text-left py-2 pr-4 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Title</th>
                <th className="text-left py-2 font-mono text-muted-foreground/60 uppercase tracking-wider font-normal">Posture</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/40">
              {[
                { clause: "FAR 52.203-13", title: "Contractor Code of Business Ethics and Conduct", posture: "Maintained. Ethics hotline: kojie@guardianposse.com. Disclosure obligations acknowledged." },
                { clause: "FAR 52.204-9", title: "Personal Identity Verification of Contractor Personnel", posture: "Compliant. PIV/CAC credential verification supported for personnel requiring physical or logical access to Federal facilities." },
                { clause: "FAR 52.204-25", title: "Prohibition on Contracting for Certain Telecommunications", posture: "Compliant. Covered by § 2 (FAR 52.204-24) representation above. No covered equipment in use." },
                { clause: "FAR 52.212-4(u)", title: "Contract Terms — Commercial Items (Cyber)", posture: "Acknowledged. Incident reporting to US-CERT within 8 hours of discovery of a reportable cyber incident affecting Federal data." },
                { clause: "DFARS 252.204-7012", title: "Safeguarding Covered Defense Information", posture: "Covered. NIST SP 800-171 controls applied. Cloud services identified as covered IT. Cyber incident reporting procedures active." },
                { clause: "DFARS 252.239-7010", title: "Cloud Computing Services", posture: "Where applicable, the agreement must identify the approved cloud service, permitted government data, location and handling requirements, and supporting evidence. This page does not establish FedRAMP authorization or approval to handle CUI." },
              ].map(row => (
                <tr key={row.clause}>
                  <td className="py-2.5 pr-4 text-primary font-mono text-[10px]">{row.clause}</td>
                  <td className="py-2.5 pr-4 font-semibold text-foreground text-[11px]">{row.title}</td>
                  <td className="py-2.5 text-muted-foreground text-[11px]">{row.posture}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionBlock>

      {/* Flow-Down + Contact */}
      <SectionBlock title="§ 7. Flow-Down Obligations & Contact" icon={<Server className="w-4 h-4" />}>
        <P><Highlight>Flow-down to subcontractors.</Highlight> When Guardian Posse, LLC acts as a prime contractor on a Federal contract, it will include the applicable FAR clause equivalents in all subcontracts at every tier where those clauses are required to flow down under the prime contract. Guardian Posse, LLC will monitor subcontractor compliance and report violations to the contracting officer promptly.</P>
        <P><Highlight>When Guardian Posse, LLC is a subcontractor.</Highlight> If the Licensed Software is incorporated into a prime contractor's offering to the Federal Government, the prime contractor must ensure: (a) the Licensed Software is identified in the Technical Data and Computer Software Rights assertion schedule; (b) the FAR 52.227-14 restricted rights legend is included in all deliverables; and (c) no modification of Guardian Posse's commercial software terms is made without a separate written agreement.</P>
        <P><Highlight>Certification of representations.</Highlight> The representations in this section are made by an authorized representative of Guardian Posse, LLC and are incorporated by reference into any applicable Federal contract vehicle. For contract-specific certifications, execute representations, or contracting officer inquiries, contact:</P>
        <div className="bg-primary/5 border border-primary/20 rounded-lg p-4 not-prose">
          <div className="grid grid-cols-1 gap-2">
            {[
              { label: "Primary contract contact", val: "kojie@guardianposse.com" },
              { label: "Legal entity", val: "Guardian Posse, LLC · Pulaski County, Arkansas" },
              { label: "CAGE Code / DUNS", val: "Available upon request to verified contracting officers" },
              { label: "SAM.gov registration", val: "Maintained active for duration of any Federal contract period" },
              { label: "Small business status", val: "VOSB — confirm current VA verification status at SBA.gov / SAM.gov" },
            ].map(({ label, val }) => (
              <div key={label} className="flex gap-2 items-start text-xs">
                <span className="text-muted-foreground/70 font-mono min-w-[180px] shrink-0">{label}:</span>
                <span className="text-foreground font-medium">{val}</span>
              </div>
            ))}
          </div>
        </div>
        <P><Highlight>Policy update commitment.</Highlight> Guardian Posse, LLC will review and update these FAR representations at least annually or upon any material change to its systems, personnel practices, or supply chain. The current effective date is noted at the top of this section. Contracting officers may request a current representations certificate by email.</P>
      </SectionBlock>

    </div>
  );
}

// ── SECURITY POLICY ────────────────────────────────────────────────────────
function SecurityPolicy() {
  return (
    <div className="space-y-10">
      <div className="bg-card border border-border rounded-xl p-5 space-y-3">
        <div className="flex items-center gap-2 mb-4">
          <Shield className="w-4 h-4 text-primary" />
          <p className="text-xs font-mono text-primary uppercase tracking-wider">TL;DR — How We Handle Security</p>
        </div>
        <KeyPoint type="green">GP platform infrastructure, SDKs, and agents are covered by this policy. Report vulnerabilities to <strong className="text-foreground">kojie@guardianposse.com</strong> — we respond within 72 hours and commit to no legal action against good-faith researchers.</KeyPoint>
        <KeyPoint type="blue">The Nucleus^RTOS SDK, LSOA desktop agent, Pi installer scripts, and all GP-authored packages are in scope. Third-party dependencies (Ollama, PostgreSQL, OS libraries) are out of scope — report those to the upstream vendor.</KeyPoint>
        <KeyPoint type="yellow">We follow a 90-day coordinated disclosure timeline: patch within 45 days for critical findings, public advisory after patch is available, CVE requested for CVSS ≥ 7.0 findings.</KeyPoint>
        <KeyPoint type="orange">No automated scanning, fuzzing, or load testing against production infrastructure without prior written authorization. The AI Escape Pentest suite is the only self-service security testing interface available to authorized PENTEST_API_KEY holders.</KeyPoint>
      </div>

      <SectionBlock title="1. Scope" icon={<Globe className="w-4 h-4" />}>
        <P><Highlight>In scope — please report:</Highlight></P>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { item: "Guardian Posse platform API (guardianposse.com, gpcybersecurity.com)", detail: "Authentication bypass, authorization flaws, injection attacks, SSRF, insecure direct object references, unprotected admin endpoints" },
            { item: "Nucleus^RTOS SDK (@guardian-posse/nucleus-rtos-sdk)", detail: "Supply chain integrity, malicious dependency, CRTA receipt forgery, key provisioning bypass, API key exposure in client bundles" },
            { item: "GP Sovereign Desktop Agent (LSOA) — installer and runtime", detail: "Privilege escalation on install, arbitrary code execution via MCP connection, LAG approval queue bypass, relay credential exposure, CRTA seal forgery" },
            { item: "Pi installer scripts (install-pi.sh, install-windows.ps1, sc-pi-deploy.ts)", detail: "Command injection in shell scripts, insecure download without signature check, .env.offline credential leakage to process table, peer-auth misconfiguration exposure" },
            { item: "VeriGate CRTA receipt chain (legal-verify API, verifier-hashes surface)", detail: "Receipt replay attacks, hash collision exploitation, signer key exposure, chain truncation without detection" },
            { item: "GP Relay (relay JWT, relay heartbeat, Zapier webhook ingress)", detail: "JWT forgery, relay credential exfiltration, unauthenticated webhook ingestion, SSRF via outbound webhook targeting" },
          ].map(({ item, detail }) => (
            <div key={item} className="bg-background/50 rounded-lg border border-border p-3">
              <p className="text-xs font-bold text-foreground mb-1">{item}</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
        <P className="mt-4"><Highlight>Out of scope:</Highlight></P>
        <Ul items={[
          "Third-party dependencies (Ollama, PostgreSQL, Node.js runtime, OS kernel) — report to the upstream vendor",
          "Social engineering or phishing attacks against GP personnel",
          "Physical attacks against customer-operated Pi hardware",
          "Findings already publicly disclosed or filed against an upstream dependency",
          "Theoretical vulnerabilities without a working proof of concept",
          "Rate-limit or availability findings against public endpoints without prior authorization",
        ]} />
      </SectionBlock>

      <SectionBlock title="2. Responsible Disclosure Process" icon={<BookOpen className="w-4 h-4" />}>
        <div className="grid grid-cols-1 gap-3 not-prose">
          {[
            { step: "1 — Email report", detail: "Send a plaintext email to kojie@guardianposse.com with subject line: [SECURITY] <brief title>. Include: affected component, reproduction steps, impact assessment, your recommended severity (CVSS if known), and any supporting logs or screenshots. Do not attach executable files." },
            { step: "2 — Acknowledgement (72 hours)", detail: "GP will acknowledge receipt within 72 hours. If you do not receive acknowledgement within that window, send a follow-up. We will not dismiss legitimate reports." },
            { step: "3 — Triage & remediation", detail: "Critical (CVSS ≥ 9.0): patch target 14 days. High (CVSS 7.0–8.9): patch target 30 days. Medium/Low: patch target 45 days. We will keep you informed of progress. If we need more than 45 days we will notify you with a new target date and explanation." },
            { step: "4 — Coordinated disclosure", detail: "After a patch is available, we will coordinate public disclosure timing with you. Default timeline: 90 days from initial report. We request you not publicly disclose the finding before the patch is released, unless we fail to remediate within the agreed timeline." },
            { step: "5 — CVE & advisory", detail: "For CVSS ≥ 7.0 findings, GP will request a CVE identifier and publish a public security advisory within 7 days of patch release. You will be credited by name or handle per your preference." },
          ].map(({ step, detail }) => (
            <div key={step} className="flex gap-3 bg-background/50 border border-border rounded-lg p-3">
              <p className="text-xs font-bold text-primary shrink-0 font-mono min-w-[180px]">{step}</p>
              <p className="text-xs text-muted-foreground leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="3. Safe Harbor" icon={<CheckCircle2 className="w-4 h-4" />}>
        <div className="bg-green-500/5 border border-green-500/20 rounded-lg p-4 space-y-2">
          <p className="text-xs font-bold text-green-400">Good-Faith Research Protection</p>
          <p className="text-xs text-muted-foreground leading-relaxed">Guardian Posse, LLC will not pursue civil or criminal action against security researchers who discover and report vulnerabilities in good faith under this policy, provided that the researcher: (1) does not access, exfiltrate, modify, or destroy any data beyond what is minimally necessary to demonstrate the vulnerability; (2) does not exploit the vulnerability for personal gain or to harm any GP customer; (3) does not disrupt platform availability or degrade service for other users; (4) reports the finding promptly per §2 rather than selling or disclosing it to third parties; and (5) complies with all applicable laws in the jurisdiction from which they conduct research.</p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-2">This policy applies only to research conducted against GP-operated infrastructure and GP-authored software. Researchers are solely responsible for complying with the terms of any third-party services used in their research environment.</p>
        </div>
      </SectionBlock>

      <SectionBlock title="4. SDK & Agent Security Architecture" icon={<Cpu className="w-4 h-4" />}>
        <div className="grid grid-cols-1 gap-2 not-prose">
          {[
            { control: "CRTA Receipt Integrity", detail: "Every SDK action produces a CRTA-sealed receipt (HMAC-SHA256 chained). Receipts are tamper-evident — any modification produces a chain break detectable by VeriGate. Receipt forgery is cryptographically infeasible without the SDK's HMAC key." },
            { control: "API Key Scoping", detail: "SDK keys are scoped: VPS(IN) keys can only read receipts for that installation; VPS(CO) keys are compliance-scope read-only; admin keys for rotateKey() require explicit admin grant and are time-limited. Keys never appear in client-side bundles." },
            { control: "LAG Human-in-the-Loop Gate (LSOA)", detail: "Every LSOA autonomous action proposal goes through the Local Action Guard — a local risk scorer (0–100) and approval queue. Actions with risk ≥ 30 require explicit human approval before execution. Bulk approval is logged as a security event." },
            { control: "ML-KEM-768 Post-Quantum Relay Envelope", detail: "Relay communications between LSOA and the GP platform are wrapped in an ML-KEM-768 key encapsulation envelope for quantum-resistant confidentiality. Transport layer: TLS 1.3 minimum." },
            { control: "Pi Bundle Signature Verification", detail: "Pi bundle downloads include a SHA-256 manifest. The installer verifies the manifest before decompression — tampered bundles are rejected before any file is written to disk." },
            { control: "Offline-First Isolation", detail: "LSOA and Pi agents operate fully offline by default. Relay sync, Zapier outbound, and hosted-AI fallback are all opt-in. Network-off mode produces no external traffic from the agent." },
          ].map(({ control, detail }) => (
            <div key={control} className="bg-background/50 rounded-lg border border-border p-3">
              <p className="text-xs font-bold text-foreground mb-1">{control}</p>
              <p className="text-[10px] text-muted-foreground leading-relaxed">{detail}</p>
            </div>
          ))}
        </div>
      </SectionBlock>

      <SectionBlock title="5. Security Contact" icon={<Scale className="w-4 h-4" />}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 not-prose">
          {[
            { label: "Security email", val: "kojie@guardianposse.com" },
            { label: "Subject line format", val: "[SECURITY] <brief title>" },
            { label: "PGP key", val: "Available on request — email to request fingerprint" },
            { label: "Response SLA", val: "72 hours acknowledgement; 14–45 days remediation depending on severity" },
            { label: "Bug bounty", val: "No paid bounty program at this time. Researcher credit in advisory and private acknowledgement on resolution." },
            { label: "Legal basis", val: "Safe harbor per §3 above. Good-faith researchers acting within this policy will not face legal action." },
          ].map(({ label, val }) => (
            <div key={label} className="bg-background/50 rounded-lg border border-border p-3">
              <p className="text-[10px] font-mono text-muted-foreground/70 uppercase tracking-wider mb-0.5">{label}</p>
              <p className="text-xs font-medium text-foreground">{val}</p>
            </div>
          ))}
        </div>
        <div className="bg-orange-500/5 border border-orange-500/20 rounded-lg p-4 mt-4">
          <p className="text-xs font-bold text-orange-400 mb-1">Critical Findings — Escalate Immediately</p>
          <p className="text-xs text-muted-foreground leading-relaxed">If you believe you have found a vulnerability that allows forgery of a CRTA compliance receipt, bypass of LAG approval gating, or exfiltration of API keys from a deployed agent — treat this as Critical severity and email immediately. Do not file a public GitHub issue or share details in any public forum before coordinating with us.</p>
        </div>
      </SectionBlock>
    </div>
  );
}

// ── MAIN COMPONENT ─────────────────────────────────────────────────────────
export default function Legal() {
  const [activeTab, setActiveTab] = useState<Tab>(() => {
    const p = new URLSearchParams(window.location.search).get("tab");
    const valid: Tab[] = ["privacy", "terms", "cookies", "acceptable-use", "dpa", "regulation", "payments", "software-license", "government-contracts", "security-policy"];
    return (valid.includes(p as Tab) ? p : "privacy") as Tab;
  });

  const tabContent: Record<Tab, React.ReactNode> = {
    privacy: <PrivacyPolicy />,
    terms: <TermsOfService />,
    cookies: <CookiePolicy />,
    "acceptable-use": <AcceptableUse />,
    dpa: <DataProcessingAgreement />,
    regulation: <RegulatoryCompliance />,
    payments: <PaymentsAndRefunds />,
    "software-license": <SoftwareLicenseAgreement />,
    "government-contracts": <GovernmentContracts />,
    "security-policy": <SecurityPolicy />,
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in duration-500 pb-16">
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
                <p className="text-xs font-mono text-muted-foreground">{PLATFORM} · {COMPANY}</p>
              </div>
            </div>
            <p className="text-sm text-muted-foreground max-w-lg leading-relaxed">
              Platform-level policies governing the Guardian Posse™ AI-native governance platform — covering nuclear decommissioning project management (Guardian QS), PCM^RTOS critical infrastructure governance (845+ patent-pending inventions, GP-#1 through GP-#1846), autonomous drone command (FAM-DAC), STIG compliance chain (FAM-STG), SSP/SAR RMF bridge (FAM-RMF), air-gapped pen testing (FAM-AGP), sovereign comms, and quantum-resistant cybersecurity chains. Includes radiation data handling, NRC / Agreement State compliance, MARSSIM methodology, CMMC L2, NIST AI RMF, FAR/DFARS government contract representations, and data processing obligations for all Client deployments.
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

      <div className="bg-card border border-border rounded-2xl p-6 md:p-8">
        <div id="legal-policy-content" data-legal-tab={activeTab}>
          {tabContent[activeTab]}
        </div>
      </div>

      <div className="text-center space-y-2">
        <p className="text-xs text-muted-foreground">
          Questions about these policies? Contact <span className="text-primary">kojie@guardianposse.com</span>
        </p>
        <p className="text-[10px] font-mono text-muted-foreground/50">
          {PLATFORM} · {COMPANY} · {VERSION} · Effective {EFFECTIVE_DATE}
        </p>
      </div>
    </div>
  );
}
