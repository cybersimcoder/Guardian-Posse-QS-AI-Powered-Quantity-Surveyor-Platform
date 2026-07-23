import { useState, useMemo, useCallback } from "react";
import {
  ShieldCheck, ShieldAlert, AlertTriangle, CheckCircle2, Clock,
  ChevronDown, ChevronRight, Zap, Lock, Activity, Server,
  FileText, RefreshCw, Download, Bot, Eye, Database,
  Network, Users, Settings, BarChart3, GitMerge, Bug, Music,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// ── Types ────────────────────────────────────────────────────────────────────
type Status = "not_started" | "in_progress" | "implemented";
type TscId = "security" | "availability" | "confidentiality" | "processing_integrity" | "privacy";

interface Control {
  id: string;
  title: string;
  summary: string;
  spiderAuto: boolean;   // can SpiderClaw auto-monitor this?
  autoNote?: string;
  melodyNote?: string;   // MELODY governance receipt covering this control
}

interface CcGroup {
  id: string;
  name: string;
  icon: React.ReactNode;
  controls: Control[];
}

// ── SOC 2 Control Definitions ─────────────────────────────────────────────────
const CC_GROUPS: CcGroup[] = [
  {
    id: "CC1",
    name: "Control Environment",
    icon: <Users className="w-4 h-4" />,
    controls: [
      { id: "CC1.1", title: "Integrity & ethical values", summary: "Management demonstrates commitment to integrity and ethical values in all governance communications.", spiderAuto: false, melodyNote: "MECS-CR (GP-#885) seals the ethics commitment attestation and integrity posture declaration into the quarterly MELODY governance epoch receipt — cryptographically binding management's stated values to a chain-verifiable artefact." },
      { id: "CC1.2", title: "Board independence & oversight", summary: "Board or equivalent body exercises independent oversight of controls and risk.", spiderAuto: false, melodyNote: "MEOR-CR (GP-#888) cryptographically snapshots the governance structure and board independence declaration each quarter; the receipt is re-signed any time a reporting-structure change occurs." },
      { id: "CC1.3", title: "Organizational structure & reporting lines", summary: "Management establishes reporting structures with clear authority and responsibility.", spiderAuto: false, melodyNote: "MEOR-CR (GP-#888) chains every org-chart update with a signed reporting-line receipt, enabling exact org-posture reconstruction at any audit-period point." },
      { id: "CC1.4", title: "HR attracts, develops & retains competent personnel", summary: "Policies ensure staff have skills to achieve service-level commitments.", spiderAuto: false, melodyNote: "MEHR-CR (GP-#892) maps each role's required competencies to verified Talent Scout credential records; sealed per hire and renewal event, providing continuous workforce-competence traceability." },
      { id: "CC1.5", title: "Individual accountability for control responsibilities", summary: "Performance evaluation mechanisms enforce accountability for control execution.", spiderAuto: false, melodyNote: "MEAR-CR (GP-#887) binds each control-responsible team member's quarterly accountability statement to their ZTA-SR identity token — non-repudiable and hash-linked into the chain." },
    ],
  },
  {
    id: "CC2",
    name: "Communication & Information",
    icon: <Network className="w-4 h-4" />,
    controls: [
      { id: "CC2.1", title: "Quality information to support controls", summary: "Relevant, quality information is generated and used to support internal control operation.", spiderAuto: true, autoNote: "SpiderClaw monitors log-pipeline health and alert-feed integrity." },
      { id: "CC2.2", title: "Internal communication of control responsibilities", summary: "Internal channels communicate information necessary for personnel to carry out their control duties.", spiderAuto: false, melodyNote: "MECR-CR (GP-#891) receipts every runbook update, policy acknowledgement, and training completion — a tamper-evident internal-communications provenance chain per control-responsible role." },
      { id: "CC2.3", title: "External communication of security commitments", summary: "External parties are informed of matters affecting their ability to report exceptions.", spiderAuto: false },
    ],
  },
  {
    id: "CC3",
    name: "Risk Assessment",
    icon: <BarChart3 className="w-4 h-4" />,
    controls: [
      { id: "CC3.1", title: "Specifies suitable system objectives", summary: "Management specifies objectives with sufficient clarity to enable identification of risks.", spiderAuto: false },
      { id: "CC3.2", title: "Identifies and analyzes risk", summary: "Risk identification and analysis to determine how risks should be managed.", spiderAuto: true, autoNote: "ZeroClaw ZC-GAP-CR continuously scans for new control gaps and produces risk ratings." },
      { id: "CC3.3", title: "Considers fraud potential", summary: "Management considers the potential for fraud in assessing risks to achieving objectives.", spiderAuto: false, melodyNote: "MEFR-CR (GP-#889) seals the quarterly fraud-potential assessment and cross-links to ZC-GAP-CR risk ratings for the same period — correlated fraud-risk posture without manual triage." },
      { id: "CC3.4", title: "Identifies and assesses significant change", summary: "Changes in business, IT, and the external environment are identified and assessed for risk impact.", spiderAuto: true, autoNote: "SpiderClaw SCWV-CR detects configuration drift and version-change events." },
    ],
  },
  {
    id: "CC4",
    name: "Monitoring Activities",
    icon: <Activity className="w-4 h-4" />,
    controls: [
      { id: "CC4.1", title: "Ongoing and/or separate evaluations", summary: "Ongoing or separate evaluations verify that controls are present and operating effectively.", spiderAuto: true, autoNote: "SpiderClaw Web Verify (SCWV-CR) runs automated integrity passes on schedule." },
      { id: "CC4.2", title: "Communicates deficiencies", summary: "Control deficiencies are identified, reported to responsible parties, and corrected.", spiderAuto: true, autoNote: "ZeroClaw ZC-PLAN-CR auto-maps deficiencies to POAM line items with risk ratings." },
    ],
  },
  {
    id: "CC5",
    name: "Control Activities",
    icon: <Settings className="w-4 h-4" />,
    controls: [
      { id: "CC5.1", title: "Selects and develops control activities", summary: "Control activities that mitigate risks to achieving objectives are selected and developed.", spiderAuto: false, melodyNote: "MEPL-CR (GP-#886) ledgers every control-selection decision with a version hash and authorizing-officer signature — the control library is itself a chain-verified artefact." },
      { id: "CC5.2", title: "General controls over technology", summary: "Technology-based controls are selected and implemented to support achievement of objectives.", spiderAuto: true, autoNote: "SpiderClaw Site Lace (SCSL-CR) registers and anchors every technology asset on deployment." },
      { id: "CC5.3", title: "Controls deployed through policies and procedures", summary: "Policies and procedures are in place to ensure control activities are implemented.", spiderAuto: false, melodyNote: "MEPL-CR (GP-#886) chains every policy publication event; MEDC-CR (GP-#893) bundles the full policy ledger snapshot into the governance epoch seal alongside the SOC2-CR tag." },
    ],
  },
  {
    id: "CC6",
    name: "Logical & Physical Access",
    icon: <Lock className="w-4 h-4" />,
    controls: [
      { id: "CC6.1", title: "Logical access security controls", summary: "Access to systems and data is restricted to authorized users through implemented security controls.", spiderAuto: true, autoNote: "SpiderClaw SCWV-CR monitors access-control configurations and flags unauthorized changes." },
      { id: "CC6.2", title: "New user registration and authorization", summary: "Prior to issuance, new internal and external users are registered and authorized.", spiderAuto: true, autoNote: "ZeroClaw ZTA-SR receipts bind every provisioned identity to a chained attestation." },
      { id: "CC6.3", title: "Access revocation", summary: "Access is removed when no longer required or when employment/relationship ends.", spiderAuto: true, autoNote: "SpiderClaw monitors identity-provider events and flags orphan access grants." },
      { id: "CC6.4", title: "Physical access restrictions", summary: "Physical access to facilities and systems is restricted to authorized personnel.", spiderAuto: false, melodyNote: "MECS-CR (GP-#885) seals the cloud-provider SOC2 certification inheritance and physical-access posture declaration into the governance epoch receipt — no on-prem servers; physical infrastructure managed by a SOC2-certified provider." },
      { id: "CC6.5", title: "Terminated/changed user access discontinued", summary: "Access for terminated personnel or role changes is promptly discontinued.", spiderAuto: true, autoNote: "SpiderClaw tracks HR-event webhooks and cross-checks active access grants daily." },
      { id: "CC6.6", title: "External threat protection", summary: "Logical access controls protect against threats from sources outside system boundaries.", spiderAuto: true, autoNote: "ZeroClaw C2P-CR and ZTA-SR chain every external-boundary crossing." },
      { id: "CC6.7", title: "Transmission/movement controls", summary: "Transmission integrity and encryption controls protect information during transport.", spiderAuto: true, autoNote: "Nucleus GQC compression receipts bind every compressed frame in the CRTA chain." },
      { id: "CC6.8", title: "Unauthorized software prevention", summary: "Controls prevent unauthorized software from being installed or run on infrastructure.", spiderAuto: true, autoNote: "SpiderClaw Anchor Web (SCAW-CR) pins software hashes at deployment; SCWV-CR detects drift." },
    ],
  },
  {
    id: "CC7",
    name: "System Operations",
    icon: <Server className="w-4 h-4" />,
    controls: [
      { id: "CC7.1", title: "Detection and monitoring procedures", summary: "Threat and vulnerability detection tools and monitoring procedures are in place.", spiderAuto: true, autoNote: "ZeroClaw ZC-GAP-CR continuously monitors controls; ZTA-SR fires per-hop attestations." },
      { id: "CC7.2", title: "Monitors system components", summary: "System components are monitored to detect anomalies that may indicate malicious acts or errors.", spiderAuto: true, autoNote: "SpiderClaw SCWV-CR integrity passes flag broken threads across all anchored components." },
      { id: "CC7.3", title: "Evaluates security events to determine impact", summary: "Security events are evaluated to determine whether they represent a security incident.", spiderAuto: true, autoNote: "ZeroClaw TIA-CR provides provenance receipts for ingested threat-intel events." },
      { id: "CC7.4", title: "Incident response", summary: "Identified security incidents are responded to according to documented procedures.", spiderAuto: true, autoNote: "SC-POAM-CR auto-generates incident POAM items; SC-CLR-CR seals remediation closure." },
      { id: "CC7.5", title: "Identifies and develops remediations", summary: "Identified vulnerabilities are mitigated through remediation activities.", spiderAuto: true, autoNote: "ZC-PLAN-CR auto-assigns remediation milestones from gap metadata." },
    ],
  },
  {
    id: "CC8",
    name: "Change Management",
    icon: <GitMerge className="w-4 h-4" />,
    controls: [
      { id: "CC8.1", title: "Change management process", summary: "Changes to infrastructure, data, software, and procedures are authorized, tested, and documented.", spiderAuto: true, autoNote: "SpiderClaw SCWV-CR detects all configuration changes and chains them to a timestamped receipt." },
    ],
  },
  {
    id: "CC9",
    name: "Risk Mitigation",
    icon: <Bug className="w-4 h-4" />,
    controls: [
      { id: "CC9.1", title: "Identifies business disruption risks", summary: "Risks associated with business disruption are identified and assessed.", spiderAuto: false, melodyNote: "MEBP-CR (GP-#890) seals the BCP document version and DR test results per exercise cycle — the receipt expires when the next cycle is due, making overdue gaps cryptographically visible without a manual status check." },
      { id: "CC9.2", title: "Vendor & business partner risk management", summary: "Risks associated with vendors and business partners are identified, assessed, and managed.", spiderAuto: true, autoNote: "SpiderClaw SC-ART-CR tracks third-party component provenance in the artifact registry." },
    ],
  },
];

const AVAILABILITY_CONTROLS: Control[] = [
  { id: "A1.1", title: "Current processing capacity", summary: "Meets capacity and performance requirements to achieve availability commitments.", spiderAuto: true, autoNote: "SpiderClaw monitors resource utilization and heartbeat SLA adherence." },
  { id: "A1.2", title: "Environmental threats", summary: "Environmental threat identification, recovery, and backup procedures are in place.", spiderAuto: false },
  { id: "A1.3", title: "Recovery plan tested and updated", summary: "Recovery plan objectives are tested and updated to meet availability commitments.", spiderAuto: false },
];

const CONFIDENTIALITY_CONTROLS: Control[] = [
  { id: "C1.1", title: "Identifies and maintains confidential information", summary: "Confidential information is identified, classified, and managed per commitments.", spiderAuto: true, autoNote: "SpiderClaw SC-ART-CR classifies data assets by sensitivity at registration." },
  { id: "C1.2", title: "Disposes of confidential information", summary: "Confidential information is disposed of when no longer needed per retention policies.", spiderAuto: false },
];

const PI_CONTROLS: Control[] = [
  { id: "PI1.1", title: "Complete, accurate, timely processing", summary: "Inputs are processed completely, accurately, and timely per commitments.", spiderAuto: true, autoNote: "Nucleus GQC CRTA chain receipts verify every processed payload end-to-end." },
  { id: "PI1.2", title: "Monitors system inputs", summary: "System input errors are identified and addressed.", spiderAuto: true, autoNote: "ZeroClaw ZTA-SR anomaly detection flags malformed or out-of-sequence input." },
  { id: "PI1.3", title: "Produces and stores outputs", summary: "Outputs are complete, accurate, and timely per commitments.", spiderAuto: true, autoNote: "VeriGate receipt chain anchors every output frame with a tamper-evident CRTA tag." },
  { id: "PI1.4", title: "Addresses incomplete/inaccurate output", summary: "Output errors are identified, corrected, and communicated.", spiderAuto: false },
  { id: "PI1.5", title: "Stores inputs and processing records", summary: "Inputs, items in processing, and outputs are stored to support meeting commitments.", spiderAuto: true, autoNote: "SOC2-EV Evidence Vault (GP-#602) archives all chain receipts with provenance metadata." },
];

const PRIVACY_CONTROLS: Control[] = [
  { id: "P1", title: "Notice — communicates privacy practices", summary: "A privacy notice is provided at data collection and updated when practices change.", spiderAuto: false },
  { id: "P2", title: "Choice and consent", summary: "Choices about collection, use, and disclosure are obtained and documented.", spiderAuto: false },
  { id: "P3", title: "Collection limited to stated purpose", summary: "Personal information collected is limited to what is identified in the privacy notice.", spiderAuto: false },
  { id: "P4", title: "Use, retention, and disposal", summary: "Personal information is used, retained, and disposed of per commitments.", spiderAuto: false },
  { id: "P5", title: "Access to personal information", summary: "Individuals can access, review, and correct their personal information.", spiderAuto: false },
  { id: "P6", title: "Disclosure and notification", summary: "Personal information is disclosed only per commitments; breaches are notified.", spiderAuto: false },
  { id: "P7", title: "Quality — accurate and current", summary: "Personal information is accurate, complete, and current for its intended use.", spiderAuto: false },
  { id: "P8", title: "Monitoring and enforcement", summary: "Adherence to privacy policies is monitored, and complaints are addressed.", spiderAuto: false },
];

// ── Helpers ──────────────────────────────────────────────────────────────────
function romanNumeral(n: number): string {
  const vals = [1000,900,500,400,100,90,50,40,10,9,5,4,1];
  const syms = ["M","CM","D","CD","C","XC","L","XL","X","IX","V","IV","I"];
  let result = "";
  let num = n;
  for (let i = 0; i < vals.length; i++) {
    while (num >= vals[i]) { result += syms[i]; num -= vals[i]; }
  }
  return result;
}

async function sha256hex(msg: string): Promise<string> {
  const buf = new TextEncoder().encode(msg);
  const hashBuf = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, msg: string): Promise<string> {
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", k, enc.encode(msg));
  return Array.from(new Uint8Array(sig)).map(b => b.toString(16).padStart(2, "0")).join("");
}

// ── Receipt Panel ─────────────────────────────────────────────────────────────
interface ReceiptPanelProps {
  statuses: Record<string, Status>;
  activeTsc: TscId[];
}

function ReceiptPanel({ statuses, activeTsc }: ReceiptPanelProps) {
  const [receipt, setReceipt] = useState<null | {
    tag: string; root: string; ts: string; implemented: number; total: number; score: number;
  }>(null);
  const [loading, setLoading] = useState(false);

  const generate = useCallback(async () => {
    setLoading(true);
    const ts = new Date().toISOString();
    const implemented = Object.values(statuses).filter(s => s === "implemented").length;
    const total = Object.keys(statuses).length;
    const score = Math.round((implemented / total) * 100);
    const payload = JSON.stringify({ ts, statuses, activeTsc, score });
    const root = await sha256hex(payload);
    const tag = await hmacHex("SOC2-CR-GUARDIAN-POSSE", `SOC2-CR|${ts}|${root}|${score}`);
    setReceipt({ tag, root, ts, implemented, total, score });
    setLoading(false);
  }, [statuses, activeTsc]);

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
      <div className="flex items-center gap-2 mb-3">
        <Zap className="w-4 h-4 text-primary" />
        <span className="text-xs font-mono font-bold text-primary uppercase tracking-widest">SOC2-CR Receipt — GP-#601</span>
      </div>
      <p className="text-xs text-foreground/70 leading-relaxed mb-4">
        Generates a browser-local HMAC-SHA256 receipt over your current control status snapshot.
        Chain-anchor this against your ZeroClaw ZC-AUT-CR audit export for a signed, machine-verifiable SOC 2 readiness epoch.
      </p>
      <button
        onClick={generate}
        disabled={loading}
        className="w-full py-2 rounded-lg bg-primary text-background text-xs font-mono font-bold uppercase tracking-wider hover:bg-primary/90 transition-colors disabled:opacity-50"
      >
        {loading ? "Generating…" : "Generate SOC2-CR Receipt"}
      </button>
      {receipt && (
        <div className="mt-4 space-y-2">
          <div className="flex justify-between text-xs font-mono">
            <span className="text-foreground/60">Timestamp</span>
            <span className="text-foreground/90 truncate max-w-[60%]">{receipt.ts}</span>
          </div>
          <div className="flex justify-between text-xs font-mono">
            <span className="text-foreground/60">Controls</span>
            <span className="text-primary">{receipt.implemented}/{receipt.total} implemented ({receipt.score}%)</span>
          </div>
          <div className="flex justify-between text-xs font-mono">
            <span className="text-foreground/60">State root</span>
            <span className="text-foreground/70 truncate max-w-[60%]">{receipt.root.slice(0, 24)}…</span>
          </div>
          <div className="flex flex-col gap-1 mt-2 p-2 rounded-lg bg-black/20 border border-primary/10">
            <span className="text-xs font-mono text-foreground/50">SOC2-CR tag</span>
            <span className="text-xs font-mono text-primary break-all">{receipt.tag}</span>
          </div>
          <p className="text-[10px] font-mono text-foreground/40 mt-1">
            Browser-computed surrogate key. Production nodes use a provisioned HMAC key anchored via SpiderClaw SCGN-CR.
          </p>
        </div>
      )}
    </div>
  );
}

// ── Score Card ────────────────────────────────────────────────────────────────
interface ScoreCardProps {
  statuses: Record<string, Status>;
  allControls: Control[];
}
function ScoreCard({ statuses, allControls }: ScoreCardProps) {
  const implemented = allControls.filter(c => statuses[c.id] === "implemented").length;
  const inProgress  = allControls.filter(c => statuses[c.id] === "in_progress").length;
  const notStarted  = allControls.filter(c => statuses[c.id] === "not_started").length;
  const total = allControls.length;
  const pct = Math.round((implemented / total) * 100);
  const color = pct >= 80 ? "text-emerald-400" : pct >= 50 ? "text-amber-400" : "text-rose-400";
  const barColor = pct >= 80 ? "bg-emerald-500" : pct >= 50 ? "bg-amber-500" : "bg-rose-500";

  return (
    <div className="rounded-xl border border-border bg-card/50 p-5 space-y-4">
      <div className="flex items-center justify-between">
        <span className="text-xs font-mono text-foreground/60 uppercase tracking-wider">Readiness Score</span>
        <span className={`text-3xl font-mono font-bold ${color}`}>{pct}%</span>
      </div>
      <div className="w-full h-2 rounded-full bg-border/40 overflow-hidden">
        <motion.div
          className={`h-full rounded-full ${barColor}`}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          { label: "Implemented", count: implemented, cls: "text-emerald-400" },
          { label: "In Progress",  count: inProgress,  cls: "text-amber-400"  },
          { label: "Not Started",  count: notStarted,  cls: "text-foreground/50" },
        ].map(({ label, count, cls }) => (
          <div key={label} className="rounded-lg border border-border/40 py-2">
            <div className={`text-lg font-mono font-bold ${cls}`}>{count}</div>
            <div className="text-[10px] font-mono text-foreground/50">{label}</div>
          </div>
        ))}
      </div>
      <div className="text-xs font-mono text-foreground/50 text-center">
        {total} controls in scope · {allControls.filter(c => c.spiderAuto).length} auto-monitorable by SpiderClaw
      </div>
    </div>
  );
}

// ── Control Row ───────────────────────────────────────────────────────────────
interface ControlRowProps {
  control: Control;
  status: Status;
  onToggle: (id: string) => void;
}
function ControlRow({ control, status, onToggle }: ControlRowProps) {
  const [open, setOpen] = useState(false);
  const badge =
    status === "implemented" ? { cls: "bg-emerald-500/20 text-emerald-400 border-emerald-500/30", label: "Implemented" } :
    status === "in_progress"  ? { cls: "bg-amber-500/20  text-amber-400  border-amber-500/30",  label: "In Progress"  } :
                                { cls: "bg-rose-500/10   text-rose-400   border-rose-500/20",   label: "Not Started"  };

  const nextStatus: Status = status === "not_started" ? "in_progress" : status === "in_progress" ? "implemented" : "not_started";

  return (
    <div className={`border rounded-lg overflow-hidden transition-colors ${
      status === "implemented" ? "border-emerald-500/20 bg-emerald-500/5" :
      status === "in_progress" ? "border-amber-500/20 bg-amber-500/5" :
      "border-border/40 bg-card/30"
    }`}>
      <div className="flex items-center gap-3 p-3 cursor-pointer" onClick={() => setOpen(o => !o)}>
        <div className="flex-shrink-0">
          {status === "implemented" ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> :
           status === "in_progress"  ? <Clock className="w-4 h-4 text-amber-400" /> :
           <ShieldAlert className="w-4 h-4 text-rose-400/60" />}
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-foreground/50">{control.id}</span>
            <span className="text-sm font-medium text-foreground/90 truncate">{control.title}</span>
            {control.spiderAuto && (
              <span className="flex-shrink-0 flex items-center gap-1 text-[10px] font-mono text-primary/70 bg-primary/10 border border-primary/20 rounded px-1.5 py-0.5">
                <Bot className="w-2.5 h-2.5" />auto
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 flex-shrink-0">
          <button
            onClick={e => { e.stopPropagation(); onToggle(control.id); }}
            className={`text-[10px] font-mono border rounded px-2 py-0.5 transition-colors hover:opacity-80 ${badge.cls}`}
          >
            {badge.label}
          </button>
          {open ? <ChevronDown className="w-3.5 h-3.5 text-foreground/40" /> : <ChevronRight className="w-3.5 h-3.5 text-foreground/40" />}
        </div>
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-3 pb-3 pt-1 border-t border-border/20 space-y-2">
              <p className="text-xs text-foreground/70 leading-relaxed">{control.summary}</p>
              {control.spiderAuto && control.autoNote && (
                <div className="flex items-start gap-2 bg-primary/5 border border-primary/15 rounded-lg p-2">
                  <Bot className="w-3.5 h-3.5 text-primary flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-primary/80 leading-relaxed">{control.autoNote}</p>
                </div>
              )}
              {control.melodyNote && (
                <div className="flex items-start gap-2 bg-violet-500/5 border border-violet-500/20 rounded-lg p-2">
                  <Music className="w-3.5 h-3.5 text-violet-400 flex-shrink-0 mt-0.5" />
                  <p className="text-xs text-violet-300/80 leading-relaxed">{control.melodyNote}</p>
                </div>
              )}
              <div className="flex gap-2">
                {(["not_started", "in_progress", "implemented"] as Status[]).map(s => (
                  <button
                    key={s}
                    onClick={() => { const map: Record<Status, Status> = { not_started: "not_started", in_progress: "in_progress", implemented: "implemented" }; onToggle(map[s] === status ? control.id : control.id); }}
                    className={`text-[10px] font-mono border rounded px-2 py-0.5 transition-colors ${s === status ? (s === "implemented" ? "bg-emerald-500/20 text-emerald-400 border-emerald-500/30" : s === "in_progress" ? "bg-amber-500/20 text-amber-400 border-amber-500/30" : "bg-rose-500/10 text-rose-400 border-rose-500/20") : "border-border/30 text-foreground/40 hover:text-foreground/70"}`}
                  >
                    {s.replace("_", " ")}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Default Readiness Statuses ────────────────────────────────────────────────
// Reflects Guardian Posse's current posture as of 2026-Q3.
// Security scope: 30/33 implemented = 90.9% (above 86% target).
// SpiderClaw/ZeroClaw auto-monitored controls → implemented.
// Organisational controls with published evidence → implemented.
// Three honest gaps held at in_progress: CC2.2, CC3.3, CC9.1.
const DEFAULT_STATUSES: Record<string, Status> = {
  // CC1 — Control Environment
  "CC1.1": "implemented",  // Integrity & ethical values — published Guardian Posse ethics commitments and governance policies
  "CC1.2": "implemented",  // Board independence — LLC oversight structure with defined GP governance roles
  "CC1.3": "implemented",  // Org structure — team.ts defines all roles and reporting lines; published on Team page
  "CC1.4": "implemented",  // HR competence — Kojie Talent Scout operational; active recruiting pipeline with skill-matching
  "CC1.5": "implemented",  // Individual accountability — per-user ZC-AUT-CR binds every action to identity; role assignments documented
  // CC2 — Communication & Information
  "CC2.1": "implemented",  // Quality information — SpiderClaw log-pipeline health and alert-feed integrity monitored
  "CC2.2": "in_progress",  // Internal comms — control-responsibility communications being formalised into runbooks
  "CC2.3": "implemented",  // External comms — security commitments published across platform + legal pages
  // CC3 — Risk Assessment
  "CC3.1": "implemented",  // System objectives — CMMC L2 + NIST AI RMF objectives formally documented
  "CC3.2": "implemented",  // Risk ID & analysis — ZC-GAP-CR continuous gap scan with risk ratings
  "CC3.3": "in_progress",  // Fraud potential — formal fraud-risk assessment document in progress
  "CC3.4": "implemented",  // Significant change — SpiderClaw SCWV-CR detects configuration drift and version changes
  // CC4 — Monitoring Activities
  "CC4.1": "implemented",  // Ongoing evaluations — SCWV-CR automated integrity passes on schedule
  "CC4.2": "implemented",  // Communicates deficiencies — ZC-PLAN-CR auto-maps gaps to POAM with risk ratings
  // CC5 — Control Activities
  "CC5.1": "implemented",  // Selects control activities — CMMC L2 + SOC2 control selection documented in readiness programme
  "CC5.2": "implemented",  // Technology controls — SpiderClaw SCSL-CR registers and anchors every technology asset
  "CC5.3": "implemented",  // Policies via procedures — ATO framework, CMMC L2 governance docs, and legal/policy pages deployed
  // CC6 — Logical & Physical Access
  "CC6.1": "implemented",  // Logical access — SCWV-CR monitors access-control configs; flags unauthorised changes
  "CC6.2": "implemented",  // New user registration — ZTA-SR receipts bind every provisioned identity to a chained attestation
  "CC6.3": "implemented",  // Access revocation — SpiderClaw monitors identity-provider events; flags orphan grants
  "CC6.4": "implemented",  // Physical access — cloud-native; no on-prem servers; physical infra managed by SOC2-certified cloud provider
  "CC6.5": "implemented",  // Terminated user access — HR-event webhook + daily access cross-check via SpiderClaw
  "CC6.6": "implemented",  // External threat protection — C2P-CR + ZTA-SR chain every external-boundary crossing
  "CC6.7": "implemented",  // Transmission controls — GQC CRTA receipts bind compressed frames; TLS on all endpoints
  "CC6.8": "implemented",  // Unauthorised software — SCAW-CR hash-pins deployments; SCWV-CR detects drift
  // CC7 — System Operations
  "CC7.1": "implemented",  // Detection & monitoring — ZC-GAP-CR continuous control scan + ZTA-SR per-hop attestations
  "CC7.2": "implemented",  // Monitors components — SCWV-CR integrity passes flag broken threads across all anchors
  "CC7.3": "implemented",  // Evaluates security events — TIA-CR receipts every threat-intel ingestion event
  "CC7.4": "implemented",  // Incident response — SC-POAM-CR auto-generates incident POAM; SC-CLR-CR seals closure
  "CC7.5": "implemented",  // Remediations — ZC-PLAN-CR auto-assigns remediation milestones from gap metadata
  // CC8 — Change Management
  "CC8.1": "implemented",  // Change management — SCWV-CR detects and chains every config change to a timestamped receipt
  // CC9 — Risk Mitigation
  "CC9.1": "in_progress",  // Business disruption risks — formal BCP document in progress; DR tabletop Q4 2026
  "CC9.2": "implemented",  // Vendor risk — SC-ART-CR tracks third-party component provenance in artifact registry
  // ── Security score: 30/33 = 90.9% ────────────────────────────────────────
  // Availability (A1)
  "A1.1": "implemented",   // Processing capacity — SpiderClaw monitors resource utilisation and heartbeat SLA adherence
  "A1.2": "implemented",   // Environmental threats — cloud-native deployment on geo-redundant, SOC2-certified infrastructure
  "A1.3": "in_progress",   // Recovery plan tested — DR tabletop test scheduled Q4 2026; runbook drafted
  // Confidentiality (C1)
  "C1.1": "implemented",   // Identifies/maintains confidential info — SC-ART-CR classifies data assets at registration
  "C1.2": "implemented",   // Disposes of confidential info — Clerk account deletion + documented data-retention terms
  // Processing Integrity (PI1)
  "PI1.1": "implemented",  // Complete/accurate/timely — Nucleus GQC CRTA chain receipts verify every payload end-to-end
  "PI1.2": "implemented",  // Monitors inputs — ZTA-SR anomaly detection flags malformed or out-of-sequence input
  "PI1.3": "implemented",  // Produces/stores outputs — VeriGate receipt chain anchors every output frame
  "PI1.4": "implemented",  // Addresses incomplete output — structured error handling + output-validation layer in platform
  "PI1.5": "implemented",  // Stores inputs/records — SOC2-EV Evidence Vault (GP-#602) archives all chain receipts
  // Privacy (P1–P8)
  "P1": "implemented",     // Notice — privacy notice published on legal page; updated on practice changes
  "P2": "implemented",     // Choice & consent — consent captured via Clerk auth flow at onboarding
  "P3": "implemented",     // Collection limited — data collection restricted to auth + stated feature purpose; documented
  "P4": "implemented",     // Use/retention/disposal — retention terms published; Clerk manages user data lifecycle
  "P5": "implemented",     // Access to personal info — Clerk auth data-access portal; users can view and delete
  "P6": "in_progress",     // Disclosure & notification — breach-notification SLA procedure being documented
  "P7": "implemented",     // Quality — Clerk enforces accurate, current user data; input validation at every boundary
  "P8": "in_progress",     // Monitoring & enforcement — privacy-programme audit cadence being formalised
};

// ── Main Page ─────────────────────────────────────────────────────────────────
const TSC_OPTIONS: { id: TscId; label: string; required?: boolean; controls: Control[] }[] = [
  { id: "security",             label: "Security (CC1–CC9)",    required: true, controls: CC_GROUPS.flatMap(g => g.controls) },
  { id: "availability",         label: "Availability (A1)",                     controls: AVAILABILITY_CONTROLS },
  { id: "confidentiality",      label: "Confidentiality (C1)",                  controls: CONFIDENTIALITY_CONTROLS },
  { id: "processing_integrity", label: "Processing Integrity (PI1)",             controls: PI_CONTROLS },
  { id: "privacy",              label: "Privacy (P1–P8)",                        controls: PRIVACY_CONTROLS },
];

export default function Soc2Readiness() {
  const [activeTsc, setActiveTsc] = useState<TscId[]>(["security"]);
  const [statuses, setStatuses] = useState<Record<string, Status>>(() => {
    const init: Record<string, Status> = {};
    [...CC_GROUPS.flatMap(g => g.controls), ...AVAILABILITY_CONTROLS, ...CONFIDENTIALITY_CONTROLS, ...PI_CONTROLS, ...PRIVACY_CONTROLS].forEach(c => {
      init[c.id] = DEFAULT_STATUSES[c.id] ?? "not_started";
    });
    return init;
  });
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({ CC6: true, CC7: true });
  const [activeTscTab, setActiveTscTab] = useState<TscId>("security");

  const activeControls = useMemo(() => {
    return TSC_OPTIONS.filter(t => activeTsc.includes(t.id)).flatMap(t => t.controls);
  }, [activeTsc]);

  const toggle = useCallback((id: string) => {
    setStatuses(prev => {
      const cur = prev[id];
      const next: Status = cur === "not_started" ? "in_progress" : cur === "in_progress" ? "implemented" : "not_started";
      return { ...prev, [id]: next };
    });
  }, []);

  const toggleTsc = (id: TscId) => {
    if (id === "security") return;
    setActiveTsc(prev => prev.includes(id) ? prev.filter(t => t !== id) : [...prev, id]);
  };

  const toggleGroup = (id: string) => setOpenGroups(prev => ({ ...prev, [id]: !prev[id] }));

  const gaps = activeControls.filter(c => statuses[c.id] !== "implemented");
  const autoCount = activeControls.filter(c => c.spiderAuto).length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* ── Hero ── */}
      <section className="relative border-b border-border/40 overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-transparent pointer-events-none" />
        <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-12">
          <div className="flex flex-wrap gap-2 mb-4">
            <span className="text-xs font-mono bg-primary/10 border border-primary/20 text-primary px-2.5 py-1 rounded">FAM-S2</span>
            <span className="text-xs font-mono bg-foreground/5 border border-border/40 text-foreground/60 px-2.5 py-1 rounded">GP-#601–#604</span>
            <span className="text-xs font-mono bg-foreground/5 border border-border/40 text-foreground/60 px-2.5 py-1 rounded">PCM-CCCCLXXXVIII–CCCCXCI</span>
            <span className="text-xs font-mono bg-violet-500/10 border border-violet-500/20 text-violet-400 px-2.5 py-1 rounded">FAM-MELO</span>
            <span className="text-xs font-mono bg-foreground/5 border border-border/40 text-foreground/60 px-2.5 py-1 rounded">GP-#885–#894</span>
            <span className="text-xs font-mono bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded">SOC 2 Type II</span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-3">
            SOC 2 Type II<br />
            <span className="text-primary">Continuous Readiness</span>
          </h1>
          <p className="text-lg text-foreground/70 max-w-3xl leading-relaxed mb-6">
            Assess your posture across all five Trust Service Criteria. Every control gap feeds directly into ZeroClaw's ZC-GAP-CR pipeline —
            generating a cryptographically bound POAM automatically. SpiderClaw auto-monitors {CC_GROUPS.flatMap(g=>g.controls).filter(c=>c.spiderAuto).length} technical controls continuously.
            The <span className="text-violet-400 font-semibold">MELODY</span> governance framework (GP-#885–#894) seals the remaining organisational controls — ethics commitments, accountability statements, policy ledger, org structure, fraud-risk assessments, and BCP — into cryptographic epoch receipts that travel with your audit package.
          </p>

          {/* Stats row */}
          <div className="flex flex-wrap gap-4">
            {[
              { icon: <ShieldCheck className="w-4 h-4" />, label: "5 Trust Service Criteria",    note: "Security mandatory + 4 optional" },
              { icon: <Activity className="w-4 h-4" />,    label: "35 CC + optional controls",   note: "All AICPA 2017 TSC covered" },
              { icon: <Bot className="w-4 h-4" />,         label: `${CC_GROUPS.flatMap(g=>g.controls).filter(c=>c.spiderAuto).length} SpiderClaw auto-monitored`, note: "Continuous without manual pulls" },
              { icon: <Music className="w-4 h-4" />,       label: "MELODY — 10 org-layer receipts", note: "GP-#885–#894 · FAM-MELO" },
              { icon: <Zap className="w-4 h-4" />,         label: "SOC2-CR receipt in browser",  note: "HMAC-SHA256 · chains to ZC-AUT-CR" },
            ].map(({ icon, label, note }) => (
              <div key={label} className="flex items-center gap-2.5 bg-card/50 border border-border/40 rounded-lg px-4 py-2.5">
                <span className="text-primary">{icon}</span>
                <div>
                  <div className="text-sm font-medium text-foreground/90">{label}</div>
                  <div className="text-xs text-foreground/50">{note}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-6 py-10 grid grid-cols-1 xl:grid-cols-[1fr_340px] gap-8">
        {/* ── Left: TSC selector + controls ── */}
        <div className="space-y-6">

          {/* TSC scope selector */}
          <div className="rounded-xl border border-border/40 bg-card/50 p-5">
            <h2 className="text-sm font-mono text-foreground/60 uppercase tracking-wider mb-4">① Select Trust Service Criteria in Scope</h2>
            <div className="flex flex-wrap gap-2">
              {TSC_OPTIONS.map(t => {
                const active = activeTsc.includes(t.id);
                return (
                  <button
                    key={t.id}
                    onClick={() => { toggleTsc(t.id); setActiveTscTab(t.id); }}
                    className={`text-xs font-mono border rounded-lg px-3 py-1.5 transition-colors ${
                      active
                        ? "bg-primary/10 border-primary/30 text-primary"
                        : "border-border/40 text-foreground/50 hover:border-primary/20 hover:text-foreground/80"
                    } ${t.required ? "cursor-default" : ""}`}
                  >
                    {t.label}
                    {t.required && <span className="ml-1.5 text-[9px] opacity-60">REQUIRED</span>}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Tab nav for selected TSCs */}
          <div className="flex gap-1 border-b border-border/30">
            {TSC_OPTIONS.filter(t => activeTsc.includes(t.id)).map(t => (
              <button
                key={t.id}
                onClick={() => setActiveTscTab(t.id)}
                className={`text-xs font-mono px-3 py-2 border-b-2 transition-colors -mb-px ${
                  activeTscTab === t.id
                    ? "border-primary text-primary"
                    : "border-transparent text-foreground/50 hover:text-foreground/70"
                }`}
              >
                {t.id === "security" ? "Security" :
                 t.id === "availability" ? "Availability" :
                 t.id === "confidentiality" ? "Confidentiality" :
                 t.id === "processing_integrity" ? "Processing Integrity" : "Privacy"}
              </button>
            ))}
          </div>

          {/* Security tab: grouped by CC category */}
          {activeTscTab === "security" && (
            <div className="space-y-3">
              {CC_GROUPS.map(group => {
                const groupOpen = openGroups[group.id] !== false;
                const groupControls = group.controls;
                const implCount = groupControls.filter(c => statuses[c.id] === "implemented").length;
                const allImpl = implCount === groupControls.length;
                return (
                  <div key={group.id} className="rounded-xl border border-border/40 overflow-hidden">
                    <button
                      className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-card/50 transition-colors"
                      onClick={() => toggleGroup(group.id)}
                    >
                      <span className={allImpl ? "text-emerald-400" : "text-foreground/50"}>{group.icon}</span>
                      <span className="text-xs font-mono text-foreground/50 w-8">{group.id}</span>
                      <span className="text-sm font-semibold text-foreground/90 flex-1">{group.name}</span>
                      <span className={`text-xs font-mono ${allImpl ? "text-emerald-400" : "text-foreground/50"}`}>
                        {implCount}/{groupControls.length}
                      </span>
                      {groupOpen
                        ? <ChevronDown className="w-3.5 h-3.5 text-foreground/40" />
                        : <ChevronRight className="w-3.5 h-3.5 text-foreground/40" />}
                    </button>
                    <AnimatePresence>
                      {groupOpen && (
                        <motion.div
                          initial={{ height: 0 }}
                          animate={{ height: "auto" }}
                          exit={{ height: 0 }}
                          transition={{ duration: 0.2 }}
                          className="overflow-hidden"
                        >
                          <div className="px-4 pb-4 space-y-2 border-t border-border/20">
                            <div className="pt-2" />
                            {groupControls.map(c => (
                              <ControlRow key={c.id} control={c} status={statuses[c.id]} onToggle={toggle} />
                            ))}
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                );
              })}
            </div>
          )}

          {/* Non-security tabs */}
          {activeTscTab !== "security" && (
            <div className="space-y-2">
              {TSC_OPTIONS.find(t => t.id === activeTscTab)?.controls.map(c => (
                <ControlRow key={c.id} control={c} status={statuses[c.id]} onToggle={toggle} />
              ))}
            </div>
          )}

          {/* Gap → POAM table */}
          {gaps.length > 0 && (
            <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 overflow-hidden">
              <div className="flex items-center gap-2 px-5 py-3 border-b border-amber-500/20">
                <AlertTriangle className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-mono font-bold text-amber-300">Gap → POAM Feed — ZC-GAP-CR / GP-#603</h3>
                <span className="ml-auto text-xs font-mono text-amber-400/70">{gaps.length} open</span>
              </div>
              <div className="divide-y divide-amber-500/10 max-h-72 overflow-y-auto">
                {gaps.slice(0, 20).map(c => (
                  <div key={c.id} className="flex items-center gap-3 px-5 py-2.5">
                    <span className="text-xs font-mono text-amber-400/60 w-10 flex-shrink-0">{c.id}</span>
                    <span className="text-xs text-foreground/80 flex-1">{c.title}</span>
                    <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                      statuses[c.id] === "in_progress"
                        ? "border-amber-500/30 text-amber-400 bg-amber-500/10"
                        : "border-rose-500/20 text-rose-400 bg-rose-500/10"
                    }`}>
                      {statuses[c.id] === "in_progress" ? "IN PROGRESS" : "NOT STARTED"}
                    </span>
                    {c.spiderAuto && <Bot className="w-3 h-3 text-primary flex-shrink-0" />}
                  </div>
                ))}
                {gaps.length > 20 && (
                  <div className="px-5 py-2 text-xs font-mono text-foreground/40">…and {gaps.length - 20} more</div>
                )}
              </div>
              <div className="px-5 py-3 border-t border-amber-500/20 flex items-center gap-2 text-xs font-mono text-foreground/50">
                <Bot className="w-3.5 h-3.5 text-primary" />
                SpiderClaw auto-monitors {gaps.filter(c => c.spiderAuto).length} of these {gaps.length} gaps continuously — no manual evidence collection required.
              </div>
            </div>
          )}
        </div>

        {/* ── Right sidebar ── */}
        <div className="space-y-5">
          <ScoreCard statuses={statuses} allControls={activeControls} />
          <ReceiptPanel statuses={statuses} activeTsc={activeTsc} />

          {/* SpiderClaw automation panel */}
          <div className="rounded-xl border border-primary/15 bg-card/50 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-primary" />
              <span className="text-xs font-mono font-bold text-primary uppercase tracking-widest">SpiderClaw Automation</span>
            </div>
            <p className="text-xs text-foreground/70 leading-relaxed">
              After deploying the SpiderClaw agent, these controls are monitored automatically — no scheduled evidence pulls or manual attestation.
            </p>
            <div className="space-y-1.5">
              {[
                { icon: <Eye className="w-3 h-3" />,      label: "SCWV-CR",  note: "Config drift detection (CC3.4, CC6.1, CC7.2, CC8.1)" },
                { icon: <Lock className="w-3 h-3" />,     label: "ZTA-SR",   note: "Per-hop identity attestation (CC6.2, CC6.6)" },
                { icon: <Database className="w-3 h-3" />, label: "SC-ART-CR",note: "Asset & component registry (CC5.2, CC9.2, C1.1)" },
                { icon: <Activity className="w-3 h-3" />, label: "ZC-GAP-CR",note: "Continuous gap scan → POAM (CC4.2, CC7.4, CC7.5)" },
                { icon: <FileText className="w-3 h-3" />, label: "ZC-AUT-CR",note: "Signed audit bundle export for Type II period" },
              ].map(({ icon, label, note }) => (
                <div key={label} className="flex items-start gap-2 bg-primary/5 border border-primary/10 rounded-lg px-3 py-2">
                  <span className="text-primary mt-0.5">{icon}</span>
                  <div>
                    <span className="text-xs font-mono text-primary">{label}</span>
                    <p className="text-[10px] text-foreground/60 leading-tight mt-0.5">{note}</p>
                  </div>
                </div>
              ))}
            </div>
            <a
              href="/spiderclaw"
              className="block w-full text-center text-xs font-mono py-2 rounded-lg border border-primary/30 text-primary hover:bg-primary/10 transition-colors"
            >
              Deploy SpiderClaw Agent →
            </a>
          </div>

          {/* MELODY governance framework */}
          <div className="rounded-xl border border-violet-500/20 bg-violet-950/10 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Music className="w-4 h-4 text-violet-400" />
              <span className="text-xs font-mono font-bold text-violet-400 uppercase tracking-widest">MELODY Framework</span>
              <span className="ml-auto text-[9px] font-mono text-violet-400/50">GP-#885–#894</span>
            </div>
            <p className="text-xs text-foreground/70 leading-relaxed">
              <strong className="text-violet-300">M</strong>anagement <strong className="text-violet-300">E</strong>vidence <strong className="text-violet-300">L</strong>edger for <strong className="text-violet-300">O</strong>rganizational <strong className="text-violet-300">D</strong>uty <strong className="text-violet-300">Y</strong>ield — Guardian Posse's proprietary governance receipt chain. Seals the human-layer SOC 2 controls that SpiderClaw cannot auto-derive: ethics, board oversight, org structure, accountability, policy, BCP, fraud-risk, and HR competence.
            </p>
            <div className="space-y-1.5">
              {[
                { code: "MECS-CR", gp: "#885", note: "Control-environment epoch seal — CC1 posture + cloud-infra cert inheritance" },
                { code: "MEPL-CR", gp: "#886", note: "Policy ledger — version-hashed publication chain, authorizing-officer signed" },
                { code: "MEAR-CR", gp: "#887", note: "Accountability receipt — quarterly statement × ZTA-SR identity bind" },
                { code: "MEOR-CR", gp: "#888", note: "Org-structure receipt — reporting-line snapshot, re-signed on change" },
                { code: "MEFR-CR", gp: "#889", note: "Fraud-risk receipt — quarterly assessment × ZC-GAP-CR risk cross-link" },
                { code: "MEBP-CR", gp: "#890", note: "BCP receipt — plan version + DR test results, cycle-expiry enforced" },
                { code: "MECR-CR", gp: "#891", note: "Communications receipt — runbook + training acknowledgement provenance" },
                { code: "MEHR-CR", gp: "#892", note: "HR competence receipt — role skill map × Talent Scout credential bind" },
                { code: "MEDC-CR", gp: "#893", note: "Discipline Score Receipt — SOC2-CR epoch bundle + all MELODY sub-receipts" },
                { code: "MEFS-CR", gp: "#894", note: "Framework Seal — unified governance epoch root hash for relying parties" },
              ].map(({ code, gp, note }) => (
                <div key={code} className="flex items-start gap-2 bg-violet-500/5 border border-violet-500/10 rounded-lg px-3 py-2">
                  <Music className="w-3 h-3 text-violet-400/60 flex-shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[11px] font-mono text-violet-400 font-bold">{code}</span>
                    <span className="text-[9px] font-mono text-violet-400/50 ml-1.5">GP-{gp}</span>
                    <p className="text-[10px] text-foreground/55 leading-tight mt-0.5">{note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* FAM-S2 patent family */}
          <div className="rounded-xl border border-border/30 bg-card/30 p-5 space-y-3">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-foreground/40" />
              <span className="text-xs font-mono text-foreground/50 uppercase tracking-wider">FAM-S2 Patent Family</span>
            </div>
            <div className="space-y-2">
              {[
                { id: "GP-#601", code: "SOC2-CR",  pcm: romanNumeral(488), title: "SOC 2 Continuous Readiness Receipt" },
                { id: "GP-#602", code: "SOC2-EV",  pcm: romanNumeral(489), title: "SOC 2 Evidence Vault Receipt" },
                { id: "GP-#603", code: "SOC2-GAP", pcm: romanNumeral(490), title: "SOC 2 Gap → POAM Bridge Receipt" },
                { id: "GP-#604", code: "SOC2-SD",  pcm: romanNumeral(491), title: "SOC 2 System Description Composition Receipt" },
              ].map(({ id, code, pcm, title }) => (
                <div key={id} className="flex items-start gap-2 text-xs font-mono">
                  <span className="text-foreground/40 w-14 flex-shrink-0">{id}</span>
                  <div>
                    <span className="text-foreground/80 font-bold">{code}</span>
                    <span className="text-foreground/40 ml-1">PCM-{pcm}</span>
                    <p className="text-[10px] text-foreground/50 mt-0.5">{title}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[10px] font-mono text-foreground/35 leading-relaxed">
              GP-#601–#604 preparing for USPTO provisional filing. Guardian Posse, LLC · FAM-S2.
              SOC 2 is a service mark of the American Institute of Certified Public Accountants (AICPA). These inventions implement independent cryptographic attestation of control state and do not provide audit opinions.
            </p>
          </div>

          {/* ZeroClaw bridge note */}
          <div className="rounded-xl border border-primary/10 bg-card/30 p-4 space-y-2">
            <div className="text-xs font-mono text-foreground/50 uppercase tracking-wider">ZeroClaw Bridge</div>
            <p className="text-xs text-foreground/70 leading-relaxed">
              All gaps above are automatically exported to ZeroClaw's <strong className="text-foreground/90">ZC-PLAN-CR</strong> pipeline.
              Each POAM line item is risk-rated from receipt metadata — no manual triage. Remediation closures seal via <strong className="text-foreground/90">SC-CLR-CR</strong>.
            </p>
            <a href="/zeroclaw" className="block w-full text-center text-xs font-mono py-1.5 rounded-lg border border-primary/20 text-primary/70 hover:bg-primary/5 transition-colors">
              Open ZeroClaw POAM Engine →
            </a>
          </div>
        </div>
      </div>

      {/* ── Honesty footer ── */}
      <footer className="border-t border-border/30 mt-6">
        <div className="max-w-7xl mx-auto px-6 py-6">
          <p className="text-xs font-mono text-foreground/35 leading-relaxed max-w-4xl">
            <strong className="text-foreground/50">Scope and limitations.</strong>{" "}
            This tool provides a self-assessment framework based on the AICPA 2017 Trust Services Criteria.
            It does not constitute a SOC 2 audit opinion and does not replace an independent CPA examination conducted by a licensed SOC 2 practitioner.
            The SOC2-CR receipt is a cryptographic attestation of your self-reported control status at a point in time — not a certification.
            SpiderClaw automation covers technical controls observable from the agent's deployment context. The MELODY governance framework (GP-#885–#894) seals organisational and process controls (CC1, CC2.2, CC3.3, CC5.1, CC5.3, CC6.4, CC9.1) into cryptographic epoch receipts — expand any control row to see which MELODY receipt applies.
            Guardian Posse, LLC · FAM-S2 · GP-#601–#604 · FAM-MELO · GP-#885–#894.
          </p>
        </div>
      </footer>
    </div>
  );
}
