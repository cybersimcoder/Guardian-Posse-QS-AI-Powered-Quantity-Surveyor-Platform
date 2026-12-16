/**
 * /ot-compliance-l2 — OT Compliance · Level 2 Supervisory Network
 * Purdue Model zone analysis, firewall boundary review,
 * segmentation checklist, CNTA live receipt, and GQS bridge.
 */

import { useState } from "react";
import { Link } from "wouter";
import {
  Shield, ShieldAlert, ShieldCheck, ShieldX, Network, AlertTriangle,
  CheckCircle2, XCircle, ChevronDown, ChevronRight, ExternalLink,
  GitMerge, Lock, Database, Layers, Activity, Info, Filter,
} from "lucide-react";
import {
  PURDUE_ZONES, FIREWALL_BOUNDARIES, SEGMENTATION_CHECKLIST,
  GQS_BRIDGE_TOOLS, issueCntaReceipt,
  type FirewallRule, type SegmentationItem,
} from "@/lib/otComplianceL2";

// ─── Helpers ───────────────────────────────────────────────────────────────

const POSTURE_STYLE: Record<string, { border: string; text: string; bg: string; label: string }> = {
  "ALLOW":                { border: "border-primary/40",    text: "text-primary",     bg: "bg-primary/10",    label: "ALLOW" },
  "ALLOW-UNIDIRECTIONAL": { border: "border-primary/40",    text: "text-primary",     bg: "bg-primary/10",    label: "ALLOW ↕ UNIDIRECTIONAL" },
  "RESTRICT":             { border: "border-yellow-500/40", text: "text-yellow-400",  bg: "bg-yellow-500/10", label: "RESTRICT" },
  "DENY":                 { border: "border-red-500/40",    text: "text-red-400",     bg: "bg-red-500/10",    label: "DENY" },
};

const RISK_STYLE: Record<string, { text: string; dot: string }> = {
  critical: { text: "text-red-400",    dot: "bg-red-400" },
  high:     { text: "text-orange-400", dot: "bg-orange-400" },
  medium:   { text: "text-yellow-400", dot: "bg-yellow-400" },
  low:      { text: "text-primary",    dot: "bg-primary" },
};

const CAT_LABELS: Record<SegmentationItem["category"], string> = {
  architecture: "Architecture",
  access:       "Access Control",
  monitoring:   "Monitoring",
  patching:     "Patching",
  protocol:     "Protocol",
};

// ─── Purdue Model visual ───────────────────────────────────────────────────

function PurdueModel() {
  const [hovered, setHovered] = useState<number | null>(null);

  return (
    <div className="space-y-1">
      {/* L4 → L3 boundary label */}
      {[...PURDUE_ZONES].reverse().map((zone, i, arr) => (
        <div key={zone.level}>
          {/* Firewall separator between L3 and L2 */}
          {zone.level === 2 && (
            <div className="flex items-center gap-3 my-1.5">
              <div className="flex-1 border-t border-dashed border-primary/40" />
              <div className="flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest text-primary bg-primary/10 border border-primary/30 rounded px-2 py-0.5">
                <Shield className="w-3 h-3" /> Firewall 2 — DMZ boundary
              </div>
              <div className="flex-1 border-t border-dashed border-primary/40" />
            </div>
          )}
          {zone.level === 1 && (
            <div className="flex items-center gap-3 my-1.5">
              <div className="flex-1 border-t border-dashed border-violet-500/40" />
              <div className="flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-widest text-violet-400 bg-violet-500/10 border border-violet-500/30 rounded px-2 py-0.5">
                <Shield className="w-3 h-3" /> Firewall 1 — control network boundary
              </div>
              <div className="flex-1 border-t border-dashed border-violet-500/40" />
            </div>
          )}

          <button
            onMouseEnter={() => setHovered(zone.level)}
            onMouseLeave={() => setHovered(null)}
            className={`w-full text-left border rounded p-3 transition-all ${zone.border} ${zone.bg} ${hovered === zone.level ? "ring-1 ring-primary/30" : ""} ${zone.highlight ? "ring-1 ring-primary/50" : ""}`}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  {zone.highlight && <div className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />}
                  <span className={`text-xs font-mono uppercase tracking-widest font-bold ${zone.color}`}>{zone.label}</span>
                </div>
                <p className="text-[13px] text-muted-foreground">{zone.sublabel}</p>
              </div>
              <div className="shrink-0 text-right">
                <div className="flex flex-wrap gap-1 justify-end">
                  {zone.protocols.slice(0, 3).map(p => (
                    <span key={p} className="text-[13px] font-mono border border-border/40 rounded px-1.5 py-0.5 text-muted-foreground">
                      {p}
                    </span>
                  ))}
                </div>
              </div>
            </div>
            {hovered === zone.level && (
              <div className="mt-2 flex flex-wrap gap-1.5 border-t border-border/30 pt-2">
                {zone.examples.map(e => (
                  <span key={e} className="text-[13px] font-mono text-muted-foreground bg-background/60 border border-border/30 rounded px-1.5 py-0.5">{e}</span>
                ))}
              </div>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

// ─── Firewall rule table ────────────────────────────────────────────────────

function RuleRow({ rule }: { rule: FirewallRule }) {
  const [open, setOpen] = useState(false);
  const p = POSTURE_STYLE[rule.posture];
  const r = RISK_STYLE[rule.risk];

  return (
    <div className="border-b border-border/40 last:border-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 py-2.5 px-3 hover:bg-primary/5 transition-colors text-left"
      >
        <span className="w-32 shrink-0 text-xs font-mono text-foreground truncate">{rule.protocol}</span>
        <span className="w-20 shrink-0 text-[13px] font-mono text-muted-foreground">{rule.port}</span>
        <span className="w-28 shrink-0 text-[13px] font-mono text-muted-foreground">{rule.direction}</span>
        <span className={`flex-1 text-[13px] font-mono px-2 py-0.5 rounded border ${p.border} ${p.text} ${p.bg}`}>
          {p.label}
        </span>
        <span className="w-20 shrink-0 flex items-center gap-1.5 text-[13px] font-mono">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${r.dot}`} />
          <span className={r.text}>{rule.risk}</span>
        </span>
        {open ? <ChevronDown className="w-3 h-3 text-muted-foreground shrink-0" /> : <ChevronRight className="w-3 h-3 text-muted-foreground shrink-0" />}
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          <p className="text-[13px] text-foreground leading-relaxed pl-32">{rule.rationale}</p>
          <div className="pl-32 text-[13px] font-mono text-primary">{rule.standard}</div>
        </div>
      )}
    </div>
  );
}

function FirewallPanel({ boundary }: { boundary: typeof FIREWALL_BOUNDARIES[0] }) {
  const [open, setOpen] = useState(false);
  const critical = boundary.rules.filter(r => r.risk === "critical").length;
  const high = boundary.rules.filter(r => r.risk === "high").length;

  return (
    <div className="border border-border/60 rounded-lg overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-primary/5 transition-colors"
      >
        <div className="flex items-center gap-4">
          <Shield className="w-4 h-4 text-primary shrink-0" />
          <div>
            <div className="text-sm font-mono uppercase tracking-widest font-bold text-foreground">{boundary.label}</div>
            <div className="text-[13px] text-muted-foreground mt-0.5">{boundary.sublabel}</div>
          </div>
        </div>
        <div className="flex items-center gap-3">
          {critical > 0 && (
            <span className="text-[13px] font-mono border border-red-500/40 text-red-400 bg-red-500/10 rounded px-2 py-0.5">
              {critical} critical
            </span>
          )}
          {high > 0 && (
            <span className="text-[13px] font-mono border border-orange-500/40 text-orange-400 bg-orange-500/10 rounded px-2 py-0.5">
              {high} high
            </span>
          )}
          <span className="text-[13px] font-mono text-muted-foreground">{boundary.rules.length} rules</span>
          {open ? <ChevronDown className="w-4 h-4 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {open && (
        <div className="border-t border-border/60">
          <div className="px-5 py-3 bg-primary/5 border-b border-border/40">
            <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
              <span className="text-primary font-bold">Design pattern: </span>{boundary.designPattern}
            </p>
          </div>

          {/* Column headers */}
          <div className="flex items-center gap-3 px-3 py-2 border-b border-border/40 bg-background/40">
            {["Protocol", "Port", "Direction", "Posture", "Risk"].map((h, i) => (
              <span key={h} className={`text-[13px] font-mono uppercase tracking-widest text-muted-foreground ${
                i === 0 ? "w-32 shrink-0" : i === 1 ? "w-20 shrink-0" : i === 2 ? "w-28 shrink-0" : i === 3 ? "flex-1" : "w-20 shrink-0"
              }`}>{h}</span>
            ))}
            <span className="w-4 shrink-0" />
          </div>

          <div>
            {boundary.rules.map(r => <RuleRow key={r.protocol + r.port} rule={r} />)}
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Segmentation checklist ────────────────────────────────────────────────

function ChecklistItem({ item }: { item: SegmentationItem }) {
  const [open, setOpen] = useState(false);
  const [checked, setChecked] = useState<boolean | null>(null);
  const r = RISK_STYLE[item.risk];

  return (
    <div className={`border rounded-lg overflow-hidden transition-all ${
      checked === true ? "border-primary/40" : checked === false ? "border-red-500/30" : "border-border/50"
    }`}>
      <div className="flex items-start gap-3 px-4 py-3">
        {/* Check toggle */}
        <div className="flex gap-1.5 pt-0.5 shrink-0">
          <button
            onClick={() => setChecked(true)}
            className={`p-0.5 rounded transition-colors ${checked === true ? "text-primary" : "text-muted-foreground/40 hover:text-primary/60"}`}
          >
            <CheckCircle2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setChecked(false)}
            className={`p-0.5 rounded transition-colors ${checked === false ? "text-red-400" : "text-muted-foreground/40 hover:text-red-400/60"}`}
          >
            <XCircle className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 min-w-0">
          <button
            onClick={() => setOpen(o => !o)}
            className="w-full text-left flex items-start justify-between gap-3"
          >
            <div>
              <div className="flex items-center gap-3 mb-1 flex-wrap">
                <span className="text-[13px] font-mono text-primary font-bold">{item.id}</span>
                <span className="text-[13px] font-mono text-muted-foreground border border-border/40 rounded px-1.5 py-0.5">{item.control}</span>
                <span className="text-[13px] font-mono text-muted-foreground">{item.standard}</span>
                <span className={`flex items-center gap-1 text-[13px] font-mono ${r.text}`}>
                  <span className={`w-1.5 h-1.5 rounded-full ${r.dot}`} />{item.risk}
                </span>
              </div>
              <p className="text-sm font-medium text-foreground">{item.title}</p>
            </div>
            {open ? <ChevronDown className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" /> : <ChevronRight className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />}
          </button>

          {open && (
            <div className="mt-3 space-y-3">
              <p className="text-xs text-muted-foreground leading-relaxed">{item.description}</p>
              <div>
                <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Verification steps</p>
                <ul className="space-y-1">
                  {item.verificationSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                      <span className="text-primary font-mono shrink-0">{i + 1}.</span>
                      {step}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── CNTA live receipt ─────────────────────────────────────────────────────

interface CntaResult {
  tag: string;
  topologyHash: string;
  status: "INTACT" | "CHANGED" | "BREACH";
  issuedAt: string;
  durationMs: number;
}

function CntaDemo() {
  const [result, setResult] = useState<CntaResult | null>(null);
  const [running, setRunning] = useState(false);
  const [scenario, setScenario] = useState<"intact" | "changed" | "breach">("intact");

  const run = async () => {
    if (running) return;
    setRunning(true);
    const t0 = performance.now();
    const enc = new TextEncoder();
    const key = "cnta-demo-key-l2";

    const zoneMap = JSON.stringify({
      L2_SCADA: "10.2.0.0/24",
      L2_HMI: "10.2.1.0/24",
      L2_EWS: "10.2.2.0/24",
      DMZ: "10.3.0.0/24",
      L1_CONTROL: "10.1.0.0/24",
    });

    const topologyData = scenario === "intact"
      ? "fw1:rules=8,fw2:rules=8,sw:vlans=5,subnets:5 — baseline snapshot"
      : scenario === "changed"
      ? "fw1:rules=8,fw2:rules=9,sw:vlans=5,subnets:5 — FW2 rule added out-of-band"
      : "fw1:rules=8,fw2:rules=8,sw:vlans=6,sw:trunk=UNTAGGED-L1-L2 — VLAN trunk misconfiguration";

    const buf = await crypto.subtle.digest("SHA-256", enc.encode(topologyData));
    const topologyHash = Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("").slice(0, 16);

    const status: "INTACT" | "CHANGED" | "BREACH" =
      scenario === "intact" ? "INTACT" : scenario === "changed" ? "CHANGED" : "BREACH";

    const receipt = await issueCntaReceipt(key, {
      networkId: "OT-SITE-ALPHA-L2",
      topologyHash,
      zoneMap,
      segmentationStatus: status,
      prevCntaTag: "0000000000000000",
    });

    setResult({ tag: receipt.cntaTag, topologyHash, status, issuedAt: receipt.issuedAt, durationMs: Math.round(performance.now() - t0) });
    setRunning(false);
  };

  const scenarioStyles = {
    intact:  { label: "Baseline intact",       color: "text-primary border-primary/40",      desc: "Topology matches committed baseline" },
    changed: { label: "Out-of-band change",    color: "text-yellow-400 border-yellow-500/40", desc: "FW2 rule added outside change control" },
    breach:  { label: "VLAN breach",           color: "text-red-400 border-red-500/40",       desc: "VLAN trunk exposes L1/L2 to same segment" },
  };

  return (
    <div className="border border-border/60 rounded-lg p-5 bg-background/40">
      <div className="flex items-center gap-2 mb-4">
        <GitMerge className="w-4 h-4 text-primary" />
        <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">PCM-OT-III · CNTA · Control Network Topology Anchor</span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed mb-4">
        Live browser receipt using <strong className="text-foreground">PCM-OT-III</strong> (GP-patent pending). 
        The CNTA seals the current topology hash + zone map into a WebCrypto HMAC chain. 
        Any change to the control network topology produces a different hash — tamper-evident at the tick of change.
      </p>

      {/* Scenario selector */}
      <div className="grid grid-cols-3 gap-2 mb-4">
        {(Object.entries(scenarioStyles) as [typeof scenario, typeof scenarioStyles[typeof scenario]][]).map(([k, s]) => (
          <button
            key={k}
            onClick={() => { setScenario(k); setResult(null); }}
            className={`border rounded px-3 py-2 text-left transition-all ${scenario === k ? s.color + " bg-primary/5" : "border-border/40 text-muted-foreground hover:border-border"}`}
          >
            <div className="text-[13px] font-mono uppercase tracking-widest font-bold">{s.label}</div>
            <div className="text-[13px] font-mono text-muted-foreground mt-0.5 leading-snug">{s.desc}</div>
          </button>
        ))}
      </div>

      <button
        onClick={run}
        disabled={running}
        className="w-full border border-primary text-primary font-mono uppercase tracking-widest text-xs px-4 py-2.5 rounded hover:bg-primary/10 transition-colors disabled:opacity-50 mb-4"
      >
        {running ? "Issuing CNTA receipt…" : "▶ Issue Topology Receipt"}
      </button>

      {result && (
        <div className={`rounded p-3 border ${
          result.status === "INTACT" ? "border-primary/30 bg-primary/5" :
          result.status === "CHANGED" ? "border-yellow-500/30 bg-yellow-500/5" :
          "border-red-500/30 bg-red-500/5"
        }`}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-[13px] font-mono">
            <span className="text-muted-foreground">Status:</span>
            <span className={result.status === "INTACT" ? "text-primary" : result.status === "CHANGED" ? "text-yellow-400" : "text-red-400"}>
              {result.status}
            </span>
            <span className="text-muted-foreground">Network ID:</span>
            <span className="text-foreground">OT-SITE-ALPHA-L2</span>
            <span className="text-muted-foreground">Topology hash:</span>
            <span className="text-foreground">{result.topologyHash}…</span>
            <span className="text-muted-foreground">CNTA tag:</span>
            <span className="text-primary font-bold">{result.tag}…</span>
            <span className="text-muted-foreground">Issued:</span>
            <span className="text-foreground">{result.issuedAt.slice(0, 19).replace("T", " ")} UTC</span>
            <span className="text-muted-foreground">Duration:</span>
            <span className="text-foreground">{result.durationMs}ms</span>
          </div>
          {result.status !== "INTACT" && (
            <div className={`mt-3 text-[13px] font-mono flex items-start gap-1.5 ${result.status === "CHANGED" ? "text-yellow-400" : "text-red-400"}`}>
              <AlertTriangle className="w-3 h-3 mt-0.5 shrink-0" />
              {result.status === "CHANGED"
                ? "Topology change detected — chain diverges from baseline. Requires change-control review (NERC CIP-010-4 R1)."
                : "VLAN breach detected — L1/L2 segment boundary violated. Immediate incident response required (NERC CIP-008-6)."}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ─── GQS bridge panel ──────────────────────────────────────────────────────

const ICON_MAP: Record<string, React.ElementType> = {
  "shield-alert": ShieldAlert,
  "shield-check": ShieldCheck,
  "database":     Database,
  "network":      Network,
  "lock":         Lock,
  "layers":       Layers,
};

function GqsBridgeCard({ tool }: { tool: typeof GQS_BRIDGE_TOOLS[0] }) {
  const Icon = ICON_MAP[tool.icon] ?? Activity;
  return (
    <a
      href={tool.gqsPath}
      target="_blank"
      rel="noopener noreferrer"
      className="group border border-border/50 rounded-lg p-4 hover:border-primary/50 hover:bg-primary/5 transition-all block"
    >
      <div className="flex items-start gap-3">
        <Icon className="w-4 h-4 text-primary mt-0.5 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-mono uppercase tracking-widest text-foreground font-bold group-hover:text-primary transition-colors truncate">{tool.name}</span>
            <ExternalLink className="w-3 h-3 text-muted-foreground shrink-0" />
          </div>
          <p className="text-xs text-muted-foreground mt-1">{tool.desc}</p>
          <p className="text-[13px] font-mono text-primary/70 mt-2 leading-relaxed">{tool.relevance}</p>
        </div>
      </div>
    </a>
  );
}

// ─── Main stats bar ────────────────────────────────────────────────────────

function StatsBar() {
  const totalRules = FIREWALL_BOUNDARIES.reduce((n, b) => n + b.rules.length, 0);
  const criticalRules = FIREWALL_BOUNDARIES.reduce((n, b) => n + b.rules.filter(r => r.risk === "critical").length, 0);
  const checklistItems = SEGMENTATION_CHECKLIST.length;
  const criticalItems = SEGMENTATION_CHECKLIST.filter(i => i.risk === "critical").length;

  const stats = [
    { label: "Purdue zones mapped",    value: "5",              sub: "L0 – L4",            color: "text-foreground" },
    { label: "Firewall boundaries",    value: "2",              sub: "L1↔L2 · L2↔DMZ",    color: "text-foreground" },
    { label: "Boundary rules",         value: String(totalRules), sub: `${criticalRules} critical DENY`, color: "text-foreground" },
    { label: "Checklist items",        value: String(checklistItems), sub: `${criticalItems} critical`, color: "text-foreground" },
    { label: "Standards covered",      value: "3",              sub: "IEC 62443 · NERC CIP · NIST 800-82", color: "text-foreground" },
    { label: "GQS tools bridged",      value: "6",              sub: "cybersecurity tools", color: "text-primary" },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-px border border-border/40 rounded-lg overflow-hidden mb-12">
      {stats.map(s => (
        <div key={s.label} className="bg-background/60 px-4 py-3">
          <div className={`text-2xl font-bold font-mono mb-1 ${s.color}`}>{s.value}</div>
          <div className="text-[13px] font-mono uppercase tracking-widest text-muted-foreground leading-tight">{s.label}</div>
          <div className="text-[13px] font-mono text-muted-foreground/60 mt-0.5">{s.sub}</div>
        </div>
      ))}
    </div>
  );
}

// ─── Page ──────────────────────────────────────────────────────────────────

export default function OtComplianceL2() {
  const [activeCategory, setActiveCategory] = useState<SegmentationItem["category"] | "all">("all");

  const filteredChecklist = activeCategory === "all"
    ? SEGMENTATION_CHECKLIST
    : SEGMENTATION_CHECKLIST.filter(i => i.category === activeCategory);

  const categories: Array<SegmentationItem["category"] | "all"> = ["all", "architecture", "access", "monitoring", "protocol", "patching"];

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header bar */}
      <div className="border-b border-border/60 bg-background/80 backdrop-blur-sm sticky top-20 z-10 pcm-panel-bg">
        <div className="container mx-auto px-6 py-3 flex items-center justify-between">
          <span className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
            OT COMPLIANCE · LEVEL 2 SUPERVISORY NETWORK · GUARDIAN POSSE, LLC
          </span>
          <a href="/guardian-qs"
            className="text-[13px] font-mono uppercase tracking-widest text-primary hover:text-primary/80 transition-colors flex items-center gap-1">
            Guardian Posse QS <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      <div className="container mx-auto px-6 py-16 max-w-6xl">

        {/* Hero */}
        <div className="mb-12">
          <div className="flex items-center gap-3 mb-4">
            <Shield className="w-6 h-6 text-primary" />
            <span className="text-[13px] font-mono uppercase tracking-[0.25em] text-muted-foreground">
              ISA/IEC 62443 · NERC CIP · NIST SP 800-82 Rev 3
            </span>
          </div>
          <h1 className="text-4xl md:text-5xl font-bold tracking-tight leading-tight mb-4">
            OT Compliance<br />
            <span className="text-primary">Level 2 Network</span>
          </h1>
          <p className="text-lg text-muted-foreground max-w-2xl leading-relaxed">
            Firewall and network segmentation review for the supervisory control layer —
            the zone most frequently targeted in OT attacks because it bridges process
            control and the enterprise network.
          </p>
          <div className="mt-6 max-w-3xl border border-amber-500/40 bg-amber-500/10 rounded-lg p-4">
            <div className="flex items-center gap-2 text-amber-300 font-mono text-xs font-bold uppercase tracking-[0.18em]">
              <AlertTriangle className="w-4 h-4" />
              Proposed deployment boundary
            </div>
            <p className="mt-2 text-sm text-foreground leading-relaxed">
              Managed service hosting, SCADA/historian REST API connectivity, the customer portal,
              and HSM integration are proposed—not running in your environment. The first customer
              engagement will drive implementation, integration, and acceptance.
            </p>
          </div>
        </div>

        {/* Stats bar */}
        <StatsBar />

        {/* Two-column main layout */}
        <div className="grid lg:grid-cols-2 gap-10 mb-14">

          {/* Purdue Model */}
          <section>
            <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">
              Purdue Model — zone map
              <span className="ml-3 text-primary">▶ Level 2 highlighted</span>
            </p>
            <PurdueModel />
            <div className="mt-3 text-[13px] font-mono text-muted-foreground leading-relaxed border border-primary/20 bg-primary/5 rounded p-3">
              <Info className="w-3 h-3 inline-block mr-1 -mt-0.5 text-primary" />
              Level 2 is the most critical zone boundary: it receives process data from L1 PLCs via OT protocols
              and must pass only pre-defined data flows to L3 through a hardened DMZ.
              Hover a zone to see asset examples.
            </div>
          </section>

          {/* CNTA receipt */}
          <section className="flex flex-col gap-5">
            <div>
              <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-4">
                PCM-OT-III · Live Topology Receipt
              </p>
              <CntaDemo />
            </div>
            <div className="border border-border/40 rounded-lg p-4 bg-background/40">
              <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">Why topology anchoring matters</p>
              <ul className="space-y-2 text-xs text-muted-foreground">
                {[
                  "TRITON/TRISIS (2017): attacker reached the SIS from the EWS via an uncontrolled L2 path — no topology change was receipted.",
                  "Colonial Pipeline (2021): pivot from IT→OT was possible because the L3/L2 boundary was not fully enforced.",
                  "NERC CIP-010-4 R1 requires baseline configuration documentation — CNTA makes it tamper-evident and chain-linked.",
                ].map((note, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <span className="text-primary font-mono shrink-0">{i + 1}.</span>{note}
                  </li>
                ))}
              </ul>
            </div>
          </section>
        </div>

        {/* Firewall boundary review */}
        <section className="mb-14">
          <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground mb-2">
            Firewall boundary review
          </p>
          <p className="text-xs text-muted-foreground mb-5 leading-relaxed">
            Click a boundary to expand all protocol rules. Click any rule row for rationale and standard mapping.
            Each DENY rule represents a known attack vector that must be closed at the L2 zone boundary.
          </p>
          <div className="space-y-3">
            {FIREWALL_BOUNDARIES.map(b => <FirewallPanel key={b.id} boundary={b} />)}
          </div>
        </section>

        {/* Segmentation checklist */}
        <section className="mb-14">
          <div className="flex items-center justify-between mb-4 flex-wrap gap-3">
            <div>
              <p className="text-[13px] font-mono uppercase tracking-[0.2em] text-muted-foreground">
                Level 2 segmentation checklist
              </p>
              <p className="text-xs text-muted-foreground mt-1">Click ✓ or ✗ on each item to track your posture</p>
            </div>
            <div className="flex items-center gap-1 flex-wrap">
              <Filter className="w-3 h-3 text-muted-foreground" />
              {categories.map(c => (
                <button
                  key={c}
                  onClick={() => setActiveCategory(c)}
                  className={`text-[13px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border transition-colors ${
                    activeCategory === c
                      ? "border-primary/60 text-primary bg-primary/10"
                      : "border-border/40 text-muted-foreground hover:border-border"
                  }`}
                >
                  {c === "all" ? "All" : (CAT_LABELS as Record<string, string>)[c]}
                </button>
              ))}
            </div>
          </div>
          <div className="space-y-2">
            {filteredChecklist.map(item => <ChecklistItem key={item.id} item={item} />)}
          </div>
        </section>

        {/* GQS bridge */}
        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-3 mb-2">
              <a href="/guardian-qs" className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Guardian Posse QS <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[13px] font-mono text-muted-foreground">— Cybersecurity Tools Bridge</span>
            </div>
            <p className="text-xs text-muted-foreground mb-6 leading-relaxed max-w-2xl">
              These Guardian Posse QS tools are directly relevant to Level 2 OT compliance work.
              Open any tool in a new tab — your project's findings can be scored, tracked, and cross-referenced
              without leaving the Guardian Posse ecosystem.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {GQS_BRIDGE_TOOLS.map(tool => <GqsBridgeCard key={tool.name} tool={tool} />)}
            </div>
            <div className="mt-4 p-4 border border-border/40 rounded-lg bg-background/40">
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                <span className="text-foreground font-bold">Project-level cybersecurity findings</span> — Log OT security findings against the ISA/IEC 62443 and NIST 800-82 control frameworks
                directly in your Guardian Posse QS project.{" "}
                <a href="/guardian-qs" className="text-primary hover:underline">
                  Open Guardian Posse QS →
                </a>
              </p>
            </div>
          </div>
        </section>

        {/* Kojie-Tools Engineering Bridge */}
        <section className="mb-14">
          <div className="border-t border-border/40 pt-8">
            <div className="flex items-center gap-3 mb-2">
              <a href="/kojie-tools/pcm-evidence-connector" className="inline-flex items-center gap-1.5 text-[13px] font-mono uppercase tracking-[0.2em] text-primary hover:text-primary/80 transition-colors">
                Kojie-Tools Engineering Calculators <ExternalLink className="w-3 h-3" />
              </a>
              <span className="text-[13px] font-mono text-muted-foreground">— Parameters that feed the PCM chain</span>
            </div>
            <p className="text-xs text-muted-foreground mb-5 leading-relaxed max-w-2xl">
              The CNTA topology anchor receipt seals the L2 baseline you establish with these tools.
              Run the calculations first — the IEC 62443 SL, tag bandwidth utilization, and SIL level
              become the approved parameter set that the CNTA receipt chains.
            </p>
            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { label: "IEC 62443 SL Assessor",    href: "/kojie-tools/iec62443-sl-assessor",   receipt: "CNTA",   desc: "Zone/conduit Target SL vs Achieved SL · weakest-link assessment feeds L2 segmentation requirement" },
                { label: "SCADA Tag Register",        href: "/kojie-tools/scada-tag-register",     receipt: "CNTA",   desc: "I/O address · protocol · engineering range · instruments crossing each L2 firewall" },
                { label: "SCADA Tag Bandwidth",       href: "/kojie-tools/scada-tag-bandwidth",    receipt: "CNTA",   desc: "OPC-UA · Modbus TCP · DNP3 utilization — approved bandwidth ceiling per zone boundary" },
                { label: "Industrial Ethernet Calc",  href: "/kojie-tools/industrial-ethernet",    receipt: "CNTA",   desc: "EtherNet/IP · PROFINET · EtherCAT cycle time — approved east-west device pairs" },
                { label: "SIL / PFD Calculator",      href: "/kojie-tools/sil-pfd",                receipt: "CNTA",   desc: "ISA-61511 PFDavg · 1oo1/1oo2/2oo3 voting — SIS SIL 2 requires separate L2 network" },
                { label: "NIST CSF 2.0 Assessor",     href: "/kojie-tools/nist-csf-assessment",   receipt: "CNTA",   desc: "Protect/Detect function scores · Implementation Tier 1–4 → L2 segmentation posture baseline" },
              ].map(t => (
                <a key={t.href} href={t.href}
                  className="group border border-border/40 rounded-lg p-4 hover:border-primary/40 hover:bg-primary/5 transition-all block">
                  <div className="flex items-start justify-between gap-2 mb-1.5">
                    <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">{t.label}</span>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[13px] font-mono border border-primary/40 text-primary rounded px-1.5 py-0.5">{t.receipt}</span>
                      <ExternalLink className="w-3 h-3 text-muted-foreground" />
                    </div>
                  </div>
                  <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">{t.desc}</p>
                </a>
              ))}
            </div>
            <div className="mt-4 p-4 border border-border/40 rounded-lg bg-background/40">
              <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                <span className="text-foreground font-bold">Full calc → chain mapping</span> — See all engineering calculators and their PCM receipt connections in the{" "}
                <a href="/kojie-tools/pcm-evidence-connector" className="text-primary hover:underline">
                  PCM Evidence Connector →
                </a>
              </p>
            </div>
          </div>
        </section>

        {/* CTA footer */}
        <section className="border-t border-border/60 pt-8 flex flex-wrap gap-4">
          <Link href="/scada-chain"
            className="border border-primary text-primary font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:bg-primary/10 transition-colors">
            SCADA Chain Receipts →
          </Link>
          <Link href="/rtospcm"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            rtosPCM (PCM-OT) →
          </Link>
          <Link href="/zeroclaw"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            SpiderClaw Cybersecurity →
          </Link>
          <a href="/projects"
            className="border border-border text-muted-foreground font-mono uppercase tracking-widest text-xs px-5 py-2.5 rounded hover:border-primary hover:text-primary transition-colors">
            Guardian Posse QS Projects →
          </a>
        </section>
      </div>
    </div>
  );
}
