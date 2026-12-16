/**
 * NERC CIP-002 BES Cyber Asset Classifier
 *
 * Regulatory basis:
 *   NERC CIP-002-5.1a  — BES Cyber System Categorization
 *   NERC CIP-003 through CIP-014 — applicable standards per impact category
 *   NERC CIP-002 Attachment 1    — High / Medium Impact BES Cyber System criteria
 *   NERC CIP-005 through CIP-013 — required controls by category
 *   10 CFR 73.54 cross-reference — nuclear BES assets subject to both CIP and NRC cyber
 *
 * Classification Logic (CIP-002-5.1a Attachment 1):
 *   HIGH: ≥1500 MW generation; RC/BA control center; critical transmission substations;
 *         nuclear BES Cyber Systems inside protected area (Criterion 1.6)
 *   MEDIUM: 750 MW–1499 MW total; IROL systems; critical loads; BA/TOP/GOP control centers
 *   LOW: All other BES Cyber Systems not meeting High or Medium criteria
 *
 * Required Standards per Category:
 *   High:   CIP-003 004 005 006 007 008 009 010 011 013 014
 *   Medium: CIP-003 004 005 006 007 008 009 010 011 013
 *   Low:    CIP-003 only (§4 requirements)
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import {
  Shield, ShieldAlert, ShieldCheck, AlertTriangle, CheckCircle2,
  ChevronDown, ChevronUp, Copy, Info, Zap, Server
} from "lucide-react";

const BASE = import.meta.env.BASE_URL as string;

// ── CIP-002-5.1a Attachment 1 Criteria ───────────────────────────────────────
const HIGH_CRITERIA = [
  {
    id: "H1",
    cite: "CIP-002-5.1a Att.1 §1.1",
    text: "Does this BES Cyber System reside at, or operate for, a generation resource(s) where the aggregate net real power capability of the plant/facility is ≥ 1,500 MW in a single Interconnection?",
    detail: "Applies to baseload nuclear, hydro, thermal, and combined-cycle plants. Capacity includes gross nameplate minus station service load.",
  },
  {
    id: "H2",
    cite: "CIP-002-5.1a Att.1 §1.2",
    text: "Is this the only generation resource(s) providing black-start capability for a Reliability Coordinator (RC) transmission plan, or does it operate as an Automatic Generation Control (AGC) tie-line system for ≥ 1,500 MW?",
    detail: "Black-start units designated in RC or TOP operating plan; loss would prevent area restoration.",
  },
  {
    id: "H3",
    cite: "CIP-002-5.1a Att.1 §1.3",
    text: "Does this system operate at a Reliability Coordinator (RC) or Backup Reliability Coordinator facility, or a Control Center that provides monitoring/control of systems meeting High criteria?",
    detail: "RC control centers are inherently High. Backup RCs may qualify. BA/TOP/GOP control centers qualify if they control High-impact systems.",
  },
  {
    id: "H4",
    cite: "CIP-002-5.1a Att.1 §1.4",
    text: "Does this system operate at a Transmission Operator (TOP) or Generator Operator (GOP) Control Center that provides Operational Planning Analysis or Real-time Assessment for an IROL (Interconnection Reliability Operating Limit)?",
    detail: "Any system whose loss would prevent the operator from monitoring or controlling the IROL.",
  },
  {
    id: "H5",
    cite: "CIP-002-5.1a Att.1 §1.5 + NRC 10 CFR 73.54",
    text: "Is this a BES Cyber System inside the nuclear plant protected area OR a digital system performing safety, security, or EP functions at an NRC-licensed nuclear facility connected to the BES?",
    detail: "Nuclear BES Cyber Systems subject to BOTH NERC CIP and NRC 10 CFR 73.54. This is the highest-risk intersection. Classify High and apply both CIP-002 and NRC RG 5.71 controls.",
  },
  {
    id: "H6",
    cite: "CIP-002-5.1a Att.1 §1.6",
    text: "Is this system at a transmission substation that operates at 500 kV or higher, OR at a substation that is the sole source of power to a nuclear plant and operates at ≥ 200 kV?",
    detail: "Critical 500 kV buses and dedicated nuclear supply substations receive High classification.",
  },
];

const MEDIUM_CRITERIA = [
  {
    id: "M1",
    cite: "CIP-002-5.1a Att.1 §2.1",
    text: "Does this system operate at generation resource(s) with aggregate net real power 750 MW ≤ capacity < 1,500 MW in a single Interconnection?",
    detail: "Generation units between 750 MW and the High threshold. Includes mid-size combined cycle, large hydro, and multi-unit nuclear if total < 1,500 MW.",
  },
  {
    id: "M2",
    cite: "CIP-002-5.1a Att.1 §2.3",
    text: "Does this system operate at a Balancing Authority (BA), Transmission Operator (TOP), or Generator Operator (GOP) Control Center that is not already High Impact but monitors/controls Medium-impact BES assets?",
    detail: "BA/TOP/GOP control centers not meeting High criteria, but that dispatch or monitor significant BES assets, are classified Medium.",
  },
  {
    id: "M3",
    cite: "CIP-002-5.1a Att.1 §2.4",
    text: "Is this system at a transmission substation that is operated at 200 kV or higher and connects two or more transmission lines, OR a transmission substation below 200 kV that is designated in an IROL mitigation plan?",
    detail: "High-voltage substations supporting inter-area power transfer and IROL mitigation paths.",
  },
  {
    id: "M4",
    cite: "CIP-002-5.1a Att.1 §2.5",
    text: "Does this system perform automatic switching for a Special Protection System (SPS) or Remedial Action Scheme (RAS) that, if operated incorrectly, could cause a Cascading event or adversely affect IROL?",
    detail: "RAS/SPS logic controllers, relay coordination systems, and automatic switching schemes for stability.",
  },
  {
    id: "M5",
    cite: "CIP-002-5.1a Att.1 §2.6",
    text: "Is this system at a Scheduling Coordinator (SC) Control Center, or does it provide Energy Management System (EMS) / SCADA functionality for BES assets that do not qualify for High?",
    detail: "EMS/SCADA systems providing wide-area visibility and control for non-High BES assets.",
  },
  {
    id: "M6",
    cite: "CIP-002-5.1a Att.1 §2.9",
    text: "Does this system reside at a reactive resource (capacitor bank, reactor, SVC, STATCOM, synchronous condenser) with gross nameplate capacity ≥ 1,000 MVAR connected to the BES?",
    detail: "Large reactive compensation assets critical to voltage stability.",
  },
];

// ── Required CIP standards by impact level ───────────────────────────────────
const CIP_REQUIREMENTS: Record<string, { std: string; title: string; summary: string; highOnly?: boolean }[]> = {
  HIGH: [
    { std: "CIP-003-8",  title: "Security Management Controls",       summary: "Senior Manager approval; security policies covering all CIP standards; low-impact protections." },
    { std: "CIP-004-7",  title: "Personnel & Training",               summary: "Background checks; role-based training; access management; 15-month training cycle." },
    { std: "CIP-005-7",  title: "Electronic Security Perimeters",     summary: "Define ESP; ingress/egress monitoring; interactive remote access (MFA required for ERC)." },
    { std: "CIP-006-6",  title: "Physical Security",                  summary: "Physical Security Plans; PACS controls; visitor logging; 6-wall protection for High-impact CCA." },
    { std: "CIP-007-6",  title: "Systems Security Management",        summary: "Ports & services; patch management (35-day window); malware prevention; security event monitoring." },
    { std: "CIP-008-6",  title: "Incident Reporting & Response",      summary: "Cyber security incident response plan; NERC E-ISAC reporting within 1 hour for impacting events." },
    { std: "CIP-009-6",  title: "Recovery Plans",                     summary: "BES Cyber System recovery plans; backup and restore procedures; annual exercise requirement." },
    { std: "CIP-010-4",  title: "Config Management & Vuln Assessments", summary: "Authorized baseline; 35-day patch management; quarterly active/passive vulnerability assessments.", highOnly: false },
    { std: "CIP-011-3",  title: "Information Protection",             summary: "BES Cyber System Information (BCSI) classification, handling, storage, and disposal procedures." },
    { std: "CIP-013-2",  title: "Supply Chain Risk Management",       summary: "Procurement policies for software/hardware integrity and authenticity; vendor notification process." },
    { std: "CIP-014-3",  title: "Physical Security (Transmission)",   summary: "Transmission station/substation risk assessment and physical security plan. HIGH only.", highOnly: true },
  ],
  MEDIUM: [
    { std: "CIP-003-8",  title: "Security Management Controls",       summary: "Senior Manager approval; security policies; low-impact protections." },
    { std: "CIP-004-7",  title: "Personnel & Training",               summary: "Background checks; 15-month training cycle; access revocation within 24 hours of termination." },
    { std: "CIP-005-7",  title: "Electronic Security Perimeters",     summary: "Define ESP; ingress/egress monitoring; MFA for interactive remote access." },
    { std: "CIP-006-6",  title: "Physical Security",                  summary: "Physical access controls; visitor escort; 6-wall protection for Medium-impact CCAs." },
    { std: "CIP-007-6",  title: "Systems Security Management",        summary: "Ports; patches (35 days); malware prevention; security event logging." },
    { std: "CIP-008-6",  title: "Incident Reporting & Response",      summary: "Incident response plan; 1-hour NERC E-ISAC reporting for impacting events." },
    { std: "CIP-009-6",  title: "Recovery Plans",                     summary: "Recovery plan; annual exercise." },
    { std: "CIP-010-4",  title: "Config Management & Vuln Assessments", summary: "Baseline configuration management; 35-day patches; annual vulnerability assessment." },
    { std: "CIP-011-3",  title: "Information Protection",             summary: "BCSI classification and handling." },
    { std: "CIP-013-2",  title: "Supply Chain Risk Management",       summary: "Vendor risk controls for software and hardware procurement." },
  ],
  LOW: [
    { std: "CIP-003-8 §4", title: "Security Management Controls (Low)", summary: "Cyber security awareness; physical security controls; electronic access controls; transient device management; declare and protect BCS Information." },
  ],
};

type Answer = "yes" | "no" | null;

export default function NercCipClassifier() {
  const [highAnswers, setHighAnswers] = useState<Record<string, Answer>>({});
  const [medAnswers, setMedAnswers] = useState<Record<string, Answer>>({});
  const [assetName, setAssetName] = useState("");
  const [assetType, setAssetType] = useState("");
  const [voltageKv, setVoltageKv] = useState("");
  const [capacityMw, setCapacityMw] = useState("");
  const [showMedium, setShowMedium] = useState(false);
  const [copied, setCopied] = useState(false);

  const highYes = Object.values(highAnswers).some(v => v === "yes");
  const medYes  = Object.values(medAnswers).some(v => v === "yes");
  const highAllAnswered = HIGH_CRITERIA.every(c => highAnswers[c.id]);
  const medAllAnswered  = MEDIUM_CRITERIA.every(c => medAnswers[c.id]);

  const classification = useMemo((): "HIGH" | "MEDIUM" | "LOW" | null => {
    if (!highAllAnswered) return null;
    if (highYes) return "HIGH";
    if (!medAllAnswered) return null;
    if (medYes) return "MEDIUM";
    return "LOW";
  }, [highAllAnswered, medAllAnswered, highYes, medYes]);

  function setHigh(id: string, val: Answer) {
    setHighAnswers(prev => ({ ...prev, [id]: val }));
    if (!showMedium && val === "no") {
      const remaining = HIGH_CRITERIA.filter(c => c.id !== id && !highAnswers[c.id]);
      if (remaining.length === 0 && !highYes) setShowMedium(true);
    }
  }

  function setMed(id: string, val: Answer) {
    setMedAnswers(prev => ({ ...prev, [id]: val }));
  }

  const colorsForClass: Record<string, { border: string; bg: string; text: string; badge: string }> = {
    HIGH:   { border: "border-red-500/50",    bg: "bg-red-500/10",    text: "text-red-400",    badge: "bg-red-500/20 text-red-300" },
    MEDIUM: { border: "border-yellow-500/50", bg: "bg-yellow-500/10", text: "text-yellow-400", badge: "bg-yellow-500/20 text-yellow-300" },
    LOW:    { border: "border-emerald-500/50",bg: "bg-emerald-500/10",text: "text-emerald-400",badge: "bg-emerald-500/20 text-emerald-300" },
  };

  function buildCitation() {
    const cls = classification ?? "UNDETERMINED";
    const triggeredHigh = HIGH_CRITERIA.filter(c => highAnswers[c.id] === "yes").map(c => c.id).join(", ");
    const triggeredMed  = MEDIUM_CRITERIA.filter(c => medAnswers[c.id] === "yes").map(c => c.id).join(", ");
    const stds = CIP_REQUIREMENTS[cls]?.map(r => r.std).join(" | ") ?? "";
    return `NERC CIP-002-5.1a BES Cyber System Classification — ${new Date().toISOString().slice(0,10)}
Asset: ${assetName || "Unnamed"} | Type: ${assetType || "N/A"} | ${capacityMw ? capacityMw + " MW" : ""} ${voltageKv ? voltageKv + " kV" : ""}
Impact Classification: ${cls}
Triggered High Criteria: ${triggeredHigh || "None"}
Triggered Medium Criteria: ${triggeredMed || "None"}
Applicable Standards: ${stds}
Authority: NERC CIP-002-5.1a Attachment 1 | Effective 2024
Nuclear Cross-Reference: 10 CFR 73.54 / NRC RG 5.71 (if applicable)
Generated by Kojie Tools — kojie.works`;
  }

  function copyResult() {
    navigator.clipboard.writeText(buildCitation()).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
    trackCalcUse("nerc-cip-classifier");
  }

  const highAnsweredCount = Object.values(highAnswers).filter(Boolean).length;
  const medAnsweredCount  = Object.values(medAnswers).filter(Boolean).length;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="NERC CIP-002 BES Cyber Asset Classifier — High/Medium/Low Impact"
        description="NERC CIP-002-5.1a Attachment 1 questionnaire: classify BES Cyber Systems as High, Medium, or Low impact. Outputs applicable CIP-003 through CIP-014 standard requirements matrix."
        canonical={`${PLATFORM_URL}${BASE}nerc-cip-classifier`}
      />
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[13px] font-mono text-muted-foreground uppercase tracking-widest">
            <Shield className="w-3.5 h-3.5 text-red-400" />
            NERC CIP-002-5.1a · ATTACHMENT 1 · CYBERSECURITY
          </div>
          <h1 className="text-2xl font-display font-bold">NERC CIP-002 BES Cyber Asset Classifier</h1>
          <p className="text-sm text-muted-foreground font-mono leading-relaxed">
            Classify BES Cyber Systems as <span className="text-red-400 font-bold">High</span>, <span className="text-yellow-400 font-bold">Medium</span>, or <span className="text-emerald-400 font-bold">Low</span> impact per CIP-002-5.1a Attachment 1.
            Outputs applicable CIP-003 through CIP-014 requirement matrix and audit-ready citation.
          </p>
        </div>

        {/* Asset Info */}
        <div className="rounded-xl border border-border/50 bg-card p-4 space-y-3">
          <p className="text-xs font-bold font-mono text-muted-foreground uppercase tracking-widest">Asset Information</p>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Asset / System Name</label>
              <input className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="e.g. Reactor Protection System DCS" value={assetName} onChange={e => setAssetName(e.target.value)} />
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Asset Type</label>
              <select className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" value={assetType} onChange={e => setAssetType(e.target.value)}>
                <option value="">Select type…</option>
                <option>Nuclear BES Cyber System</option>
                <option>Generation Control System</option>
                <option>Transmission Substation SCADA</option>
                <option>Control Center EMS/SCADA</option>
                <option>Balancing Authority System</option>
                <option>Reliability Coordinator System</option>
                <option>RAS / SPS Controller</option>
                <option>Reactive Compensation Control</option>
                <option>Corporate IT / Business System</option>
              </select>
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Generation Capacity (MW, if applicable)</label>
              <input type="number" className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="e.g. 1200" value={capacityMw} onChange={e => setCapacityMw(e.target.value)} />
            </div>
            <div>
              <label className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest block mb-1">Substation Voltage (kV, if applicable)</label>
              <input type="number" className="w-full bg-background border border-border/50 rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/50" placeholder="e.g. 345" value={voltageKv} onChange={e => setVoltageKv(e.target.value)} />
            </div>
          </div>
        </div>

        {/* High Impact Criteria */}
        <div className="rounded-xl border border-red-500/30 bg-red-500/5 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold font-mono text-red-400 uppercase tracking-widest">Step 1 — High Impact Screening</p>
              <p className="text-[13px] text-muted-foreground font-mono">CIP-002-5.1a Attachment 1 §1 — Answer all 6 questions</p>
            </div>
            <span className="text-[13px] font-mono text-muted-foreground">{highAnsweredCount}/6 answered</span>
          </div>
          <div className="space-y-3">
            {HIGH_CRITERIA.map(c => (
              <div key={c.id} className={`rounded-lg border p-3 space-y-2 transition-colors ${highAnswers[c.id] === "yes" ? "border-red-500/50 bg-red-500/10" : highAnswers[c.id] === "no" ? "border-border/30 bg-background/50 opacity-60" : "border-border/50 bg-card"}`}>
                <div className="flex items-start gap-2">
                  <span className="text-[13px] font-mono text-red-400/70 shrink-0 mt-0.5">{c.id}</span>
                  <p className="text-xs font-mono text-foreground leading-relaxed flex-1">{c.text}</p>
                </div>
                <p className="text-[13px] text-muted-foreground/60 font-mono ml-5">{c.detail}</p>
                <div className="flex items-center gap-2 ml-5">
                  <button onClick={() => setHigh(c.id, "yes")} className={`px-3 py-1 rounded text-[13px] font-mono font-bold transition-colors ${highAnswers[c.id] === "yes" ? "bg-red-500 text-white" : "bg-red-500/10 text-red-400 hover:bg-red-500/20"}`}>YES</button>
                  <button onClick={() => setHigh(c.id, "no")} className={`px-3 py-1 rounded text-[13px] font-mono font-bold transition-colors ${highAnswers[c.id] === "no" ? "bg-muted text-muted-foreground" : "bg-muted/30 text-muted-foreground hover:bg-muted/50"}`}>NO</button>
                  <span className="text-[13px] font-mono text-muted-foreground/50 ml-1">{c.cite}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Medium Impact Criteria — only shown if all High = No */}
        {(highAllAnswered && !highYes) && (
          <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/5 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-bold font-mono text-yellow-400 uppercase tracking-widest">Step 2 — Medium Impact Screening</p>
                <p className="text-[13px] text-muted-foreground font-mono">CIP-002-5.1a Attachment 1 §2 — No High criteria met; screen for Medium</p>
              </div>
              <span className="text-[13px] font-mono text-muted-foreground">{medAnsweredCount}/6 answered</span>
            </div>
            <div className="space-y-3">
              {MEDIUM_CRITERIA.map(c => (
                <div key={c.id} className={`rounded-lg border p-3 space-y-2 transition-colors ${medAnswers[c.id] === "yes" ? "border-yellow-500/50 bg-yellow-500/10" : medAnswers[c.id] === "no" ? "border-border/30 bg-background/50 opacity-60" : "border-border/50 bg-card"}`}>
                  <div className="flex items-start gap-2">
                    <span className="text-[13px] font-mono text-yellow-400/70 shrink-0 mt-0.5">{c.id}</span>
                    <p className="text-xs font-mono text-foreground leading-relaxed flex-1">{c.text}</p>
                  </div>
                  <p className="text-[13px] text-muted-foreground/60 font-mono ml-5">{c.detail}</p>
                  <div className="flex items-center gap-2 ml-5">
                    <button onClick={() => setMed(c.id, "yes")} className={`px-3 py-1 rounded text-[13px] font-mono font-bold transition-colors ${medAnswers[c.id] === "yes" ? "bg-yellow-500 text-black" : "bg-yellow-500/10 text-yellow-400 hover:bg-yellow-500/20"}`}>YES</button>
                    <button onClick={() => setMed(c.id, "no")} className={`px-3 py-1 rounded text-[13px] font-mono font-bold transition-colors ${medAnswers[c.id] === "no" ? "bg-muted text-muted-foreground" : "bg-muted/30 text-muted-foreground hover:bg-muted/50"}`}>NO</button>
                    <span className="text-[13px] font-mono text-muted-foreground/50 ml-1">{c.cite}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Result */}
        {classification && (() => {
          const C = colorsForClass[classification];
          const reqs = CIP_REQUIREMENTS[classification];
          const triggeredCriteria = [
            ...HIGH_CRITERIA.filter(c => highAnswers[c.id] === "yes"),
            ...MEDIUM_CRITERIA.filter(c => medAnswers[c.id] === "yes"),
          ];
          return (
            <div className={`rounded-xl border ${C.border} ${C.bg} p-5 space-y-4`}>
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground">NERC CIP-002-5.1a Classification Result</p>
                  <div className="flex items-center gap-3">
                    {classification === "HIGH" && <ShieldAlert className={`w-8 h-8 ${C.text}`} />}
                    {classification === "MEDIUM" && <Shield className={`w-8 h-8 ${C.text}`} />}
                    {classification === "LOW" && <ShieldCheck className={`w-8 h-8 ${C.text}`} />}
                    <div>
                      <p className={`text-3xl font-bold font-display ${C.text}`}>{classification} IMPACT</p>
                      <p className="text-xs font-mono text-muted-foreground">BES Cyber System — CIP-002-5.1a Attachment 1</p>
                    </div>
                  </div>
                </div>
                <button onClick={copyResult} className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-mono font-bold transition-colors ${C.badge}`}>
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? "Copied!" : "Copy Citation"}
                </button>
              </div>

              {triggeredCriteria.length > 0 && (
                <div>
                  <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2">Triggered Criteria</p>
                  <div className="space-y-1">
                    {triggeredCriteria.map(c => (
                      <div key={c.id} className="flex items-start gap-2 text-[13px] font-mono text-muted-foreground">
                        <span className={`shrink-0 font-bold ${C.text}`}>{c.id}</span>
                        <span>{c.cite}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Required Standards */}
              <div>
                <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-2">Required CIP Standards — {reqs.length} applicable</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {reqs.map(r => (
                    <div key={r.std} className={`rounded-lg border border-border/30 bg-background/60 p-2.5 space-y-1 ${r.highOnly ? "border-red-500/30" : ""}`}>
                      <div className="flex items-center justify-between">
                        <span className={`text-[13px] font-bold font-mono ${C.text}`}>{r.std}</span>
                        {r.highOnly && <span className="text-[13px] font-mono text-red-400/70 bg-red-500/10 px-1 rounded">HIGH ONLY</span>}
                      </div>
                      <p className="text-[13px] font-mono text-foreground font-bold">{r.title}</p>
                      <p className="text-[13px] text-muted-foreground/70 leading-snug">{r.summary}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Nuclear cross-reference alert */}
              {(highAnswers["H5"] === "yes" || assetType === "Nuclear BES Cyber System") && (
                <div className="rounded-lg border border-orange-500/40 bg-orange-500/10 p-3 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <div className="text-xs font-mono space-y-1">
                    <p className="font-bold text-orange-400">Dual-Authority: NERC CIP + NRC 10 CFR 73.54</p>
                    <p className="text-muted-foreground">Nuclear BES Cyber Systems inside the protected area are subject to BOTH NERC CIP-002 High Impact requirements AND NRC 10 CFR 73.54 Cyber Security Plan requirements. Apply CIP-003 through CIP-013 AND NRC RG 5.71 / NEI 08-09 Rev 6 controls simultaneously. The more stringent requirement governs each control domain.</p>
                    <a href={`${BASE}nuclear-cyber-screener`} className="text-orange-400 underline text-[13px]">→ Run 10 CFR 73.54 CDA Screener</a>
                  </div>
                </div>
              )}

              {/* Low Impact note */}
              {classification === "LOW" && (
                <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-xs font-mono text-muted-foreground">
                  <p className="font-bold text-emerald-400 mb-1">Low Impact — CIP-003-8 §4 Only</p>
                  <p>Low Impact BES Cyber Systems require only CIP-003-8 §4 protections: (1) cyber security awareness training at least annually, (2) physical security controls, (3) electronic access controls (no interactive remote access without documented approval), (4) transient cyber asset management, and (5) declaration and protection of BCSI.</p>
                </div>
              )}
            </div>
          );
        })()}

        <CalcLeadCapture hasResult={true} source="nerc-cip-classifier" />

        {/* Cross-links */}
        <div className="rounded-xl border border-border/30 bg-card/50 p-4">
          <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-3">Pair with:</p>
          <div className="flex flex-wrap gap-2">
            {[
              { href: `${BASE}nuclear-cyber-screener`, label: "10 CFR 73.54 CDA Screener" },
              { href: `${BASE}nist-csf-assessment`, label: "NIST CSF 2.0 Assessor" },
              { href: `${BASE}iec62443-sl-assessor`, label: "IEC 62443 SL Assessor" },
              { href: `${BASE}nist-800-171`, label: "NIST SP 800-171 Tracker" },
              { href: `${PLATFORM_URL}/guardian-qs/reg-assist`, label: "Guardian QS Reg-Assist AI" },
            ].map(l => (
              <a key={l.href} href={l.href} className="px-2 py-1 rounded bg-muted/30 text-[13px] font-mono text-muted-foreground hover:text-foreground hover:bg-muted/60 transition-colors">
                {l.label} →
              </a>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
