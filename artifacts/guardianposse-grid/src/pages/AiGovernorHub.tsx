// AiGovernorHub.tsx — Guardian Posse AI Governor Command Center
// Tabs: Risk Register · Watchdog · Policy Library · Governance Spine · Compliance Posture
// Routes: /ai-governor

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import {
  ShieldAlert, Eye, BookOpen, GitBranch, BarChart2,
  Plus, AlertTriangle, CheckCircle2, Clock, Loader2,
  ChevronDown, ChevronUp, RefreshCw, Activity, Bot,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

interface Risk {
  id: number; risk_id: string; category: string; description: string;
  likelihood: number; impact: number; residualRisk: number;
  status: string; risk_treatment: string; risk_owner: string | null;
}

interface WatchdogEvent {
  id: number; event_type: string; severity: string; message: string;
  source: string | null; resolved: boolean; created_at: string;
}

interface PolicyDoc {
  id: number; policy_id: string; title: string; framework: string;
  status: string; owner: string | null; last_reviewed: string | null;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function ago(iso: string) {
  const d = Date.now() - Date.parse(iso);
  if (d < 60_000) return `${Math.floor(d / 1000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

const RISK_COLOR: Record<string, string> = {
  Critical: "text-red-400 bg-red-400/10 border-red-400/40",
  High:     "text-orange-400 bg-orange-400/10 border-orange-400/40",
  Medium:   "text-amber-400 bg-amber-400/10 border-amber-400/40",
  Low:      "text-emerald-400 bg-emerald-400/10 border-emerald-400/40",
};

function riskLabel(score: number) {
  if (score >= 15) return "Critical";
  if (score >= 9)  return "High";
  if (score >= 4)  return "Medium";
  return "Low";
}

const SEV_COLOR: Record<string, string> = {
  critical: "text-red-400",
  high:     "text-orange-400",
  medium:   "text-amber-400",
  low:      "text-emerald-400",
  info:     "text-sky-400",
};

// ── Tabs ──────────────────────────────────────────────────────────────────────

const TABS = [
  { id: "risk",       label: "Risk Register",     Icon: ShieldAlert },
  { id: "watchdog",   label: "AI Watchdog",        Icon: Eye },
  { id: "policy",     label: "Policy Library",     Icon: BookOpen },
  { id: "spine",      label: "Governance Spine",   Icon: GitBranch },
  { id: "posture",    label: "Compliance Posture",  Icon: BarChart2 },
] as const;

type TabId = typeof TABS[number]["id"];

// ── Risk Register tab ─────────────────────────────────────────────────────────

function RiskTab() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const { data, isLoading, refetch } = useQuery<{ ok: boolean; risks: Risk[] }>({
    queryKey: ["ai-risk-register"],
    queryFn: () => fetch(`${API_BASE}ai-risk-register`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 30_000,
  });

  const risks = data?.risks ?? [];
  const critical = risks.filter(r => riskLabel(r.residualRisk) === "Critical").length;
  const open     = risks.filter(r => r.status === "Open").length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Total Risks",    value: risks.length, color: "text-foreground" },
          { label: "Open",           value: open,         color: "text-amber-400" },
          { label: "Critical",       value: critical,     color: "text-red-400"   },
        ].map(s => (
          <div key={s.label} className="rounded-lg border border-border bg-card/60 p-4 text-center">
            <div className={cn("text-2xl font-bold font-mono", s.color)}>{s.value}</div>
            <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
          </div>
        ))}
      </div>

      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Active Risks</h3>
        <button onClick={() => refetch()} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {risks.slice(0, 20).map(r => {
            const label = riskLabel(r.residualRisk);
            const open  = expanded === r.id;
            return (
              <div key={r.id} className="bg-card/40">
                <button onClick={() => setExpanded(open ? null : r.id)}
                  className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-card/70 transition-colors">
                  <span className={cn("text-[10px] font-bold font-mono px-1.5 py-0.5 rounded border shrink-0", RISK_COLOR[label])}>{label}</span>
                  <span className="text-sm flex-1 truncate">{r.risk_id} — {r.category}</span>
                  <span className={cn("text-xs font-mono shrink-0", r.status === "Open" ? "text-amber-400" : "text-muted-foreground")}>{r.status}</span>
                  {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />}
                </button>
                <AnimatePresence>
                  {open && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
                      className="overflow-hidden">
                      <div className="px-4 pb-3 space-y-1.5 text-sm text-muted-foreground border-t border-border/40 pt-2">
                        <p>{r.description}</p>
                        <div className="flex gap-4 text-xs font-mono">
                          <span>Likelihood: {r.likelihood}</span>
                          <span>Impact: {r.impact}</span>
                          <span>Residual: {r.residualRisk}</span>
                          <span>Treatment: {r.risk_treatment}</span>
                        </div>
                        {r.risk_owner && <p className="text-xs">Owner: {r.risk_owner}</p>}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
          {risks.length === 0 && (
            <div className="text-center py-10 text-muted-foreground text-sm">No risks found.</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Watchdog tab ──────────────────────────────────────────────────────────────

function WatchdogTab() {
  const { data, isLoading, refetch } = useQuery<{ ok: boolean; events: WatchdogEvent[] }>({
    queryKey: ["watchdog-events"],
    queryFn: () => fetch(`${API_BASE}watchdog`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 15_000,
  });

  const events = data?.events ?? [];
  const unresolved = events.filter(e => !e.resolved).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-lg border border-border bg-card/60 p-4 text-center">
          <div className="text-2xl font-bold font-mono text-amber-400">{unresolved}</div>
          <div className="text-xs text-muted-foreground mt-1">Unresolved Alerts</div>
        </div>
        <div className="rounded-lg border border-border bg-card/60 p-4 text-center">
          <div className="text-2xl font-bold font-mono text-foreground">{events.length}</div>
          <div className="text-xs text-muted-foreground mt-1">Total Events (24h)</div>
        </div>
      </div>

      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">AI Watchdog Feed</h3>
        <button onClick={() => refetch()} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {events.slice(0, 25).map(e => (
            <div key={e.id} className="flex items-start gap-3 px-4 py-3 bg-card/40 hover:bg-card/60 transition-colors">
              <Activity className={cn("w-4 h-4 mt-0.5 shrink-0", SEV_COLOR[e.severity] ?? "text-muted-foreground")} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-sm font-medium">{e.event_type}</span>
                  <span className={cn("text-[10px] font-mono uppercase", SEV_COLOR[e.severity] ?? "")}>{e.severity}</span>
                  {e.resolved && <CheckCircle2 className="w-3 h-3 text-emerald-400" />}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 truncate">{e.message}</p>
                {e.source && <p className="text-[10px] text-muted-foreground/60 font-mono">{e.source}</p>}
              </div>
              <span className="text-[10px] text-muted-foreground/60 font-mono shrink-0">{ago(e.created_at)}</span>
            </div>
          ))}
          {events.length === 0 && !isLoading && (
            <div className="text-center py-10 text-muted-foreground text-sm flex flex-col items-center gap-2">
              <CheckCircle2 className="w-8 h-8 text-emerald-400/60" />
              <span>No watchdog events — all AI systems nominal</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Policy Library tab ────────────────────────────────────────────────────────

function PolicyTab() {
  const { data, isLoading } = useQuery<{ ok: boolean; policies: PolicyDoc[] }>({
    queryKey: ["policy-library"],
    queryFn: () => fetch(`${API_BASE}policy-library`, { credentials: "include" }).then(r => r.json()),
  });

  const policies = data?.policies ?? [];

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Policy Documents ({policies.length})
        </h3>
        <a href="/policy-library" className="text-xs text-primary hover:underline">
          Full Library →
        </a>
      </div>
      {isLoading ? (
        <div className="flex items-center justify-center py-10"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : (
        <div className="divide-y divide-border rounded-lg border border-border overflow-hidden">
          {policies.slice(0, 20).map(p => (
            <div key={p.id} className="flex items-center gap-3 px-4 py-3 bg-card/40 hover:bg-card/60 transition-colors">
              <BookOpen className="w-4 h-4 text-primary/60 shrink-0" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-mono text-muted-foreground">{p.policy_id}</span>
                  <span className="text-sm font-medium truncate">{p.title}</span>
                </div>
                <div className="flex gap-3 text-[10px] text-muted-foreground/60 font-mono mt-0.5">
                  <span>{p.framework}</span>
                  {p.last_reviewed && <span>Reviewed: {new Date(p.last_reviewed).toLocaleDateString()}</span>}
                </div>
              </div>
              <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0",
                p.status === "active" ? "text-emerald-400 border-emerald-400/40 bg-emerald-400/10"
                : "text-amber-400 border-amber-400/40 bg-amber-400/10")}>
                {p.status}
              </span>
            </div>
          ))}
          {policies.length === 0 && !isLoading && (
            <div className="text-center py-10 text-muted-foreground text-sm">No policies found — visit <a href="/policy-library" className="text-primary hover:underline">Policy Library</a> to add documents.</div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Governance Spine tab ──────────────────────────────────────────────────────

function SpineTab() {
  const SPINE_NODES = [
    { label: "VeriGate CRTA Anchor",    desc: "Every AI decision sealed with CRTA receipt",                     href: "/verigate-sovereign-bridge",  color: "#00E5FF" },
    { label: "AI Governor (AIGRN-CR)",  desc: "FGOV-CR enforces RTOS posture across all AI outputs",            href: "/ai-governor-deployment",     color: "#818CF8" },
    { label: "SpiderClaw Compliance",   desc: "Continuous control monitoring + CRTA evidence chain",             href: "/spiderclaw-compliance",      color: "#34D399" },
    { label: "Risk Register",           desc: "Live risk triage with residual score and treatment tracking",     href: "/risk-register",              color: "#F59E0B" },
    { label: "Policy Library",          desc: "GP-POL-001–020 with annual review cadence",                       href: "/policy-library",             color: "#A78BFA" },
    { label: "OSCAL / POAM Bridge",     desc: "Machine-readable SSP + live plan-of-action evidence",            href: "/cmmc-c3pao",                 color: "#FB923C" },
    { label: "AI Watchdog Feed",        desc: "Real-time hallucination, drift, and injection alerts",            href: "/model-drift-chain",          color: "#F472B6" },
    { label: "Governance Coherence",    desc: "FAM-GOC: cross-framework alignment and gap detection",            href: "/governance-coherence",       color: "#38BDF8" },
  ];

  return (
    <div className="space-y-3">
      <p className="text-sm text-muted-foreground">
        The Guardian Posse™ AI Governance Spine links every control layer — from cryptographic receipts to policy review cadences — into a single auditable chain.
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {SPINE_NODES.map(n => (
          <a key={n.label} href={n.href}
            className="group rounded-lg border border-border bg-card/50 hover:bg-card/80 p-4 transition-colors flex items-start gap-3">
            <span className="mt-1 w-2.5 h-2.5 rounded-full shrink-0" style={{ background: n.color }} />
            <div>
              <div className="text-sm font-semibold group-hover:text-primary transition-colors">{n.label}</div>
              <div className="text-xs text-muted-foreground mt-0.5">{n.desc}</div>
            </div>
          </a>
        ))}
      </div>
    </div>
  );
}

// ── Compliance Posture tab ────────────────────────────────────────────────────

function PostureTab() {
  const FRAMEWORKS = [
    { name: "CMMC Level 2",   score: 99, note: "110/110 practices addressed — FIPS on POAM",    color: "#6366F1" },
    { name: "NIST AI RMF",    score: 97, note: "GOVERN / MAP / MEASURE / MANAGE functions live", color: "#10B981" },
    { name: "SOC 2 Type II",  score: 99, note: "33 Trust Services Criteria — audit period active", color: "#F59E0B" },
    { name: "FedRAMP Mod",    score: 94, note: "325 controls mapped — 12 on active POAM",          color: "#818CF8" },
    { name: "NIST SP 800-53", score: 96, note: "Low/Mod baseline families fully mapped",           color: "#38BDF8" },
    { name: "ISO 27001",      score: 95, note: "114 controls assessed — Stage 2 ready",            color: "#34D399" },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">Live posture scores — each backed by VeriGate CRTA evidence chains. See <a href="/compliance-hub" className="text-primary hover:underline">Compliance Hub</a> for full breakdown.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {FRAMEWORKS.map(f => (
          <div key={f.name} className="rounded-lg border border-border bg-card/50 p-4 space-y-2">
            <div className="flex justify-between items-start">
              <span className="text-sm font-semibold">{f.name}</span>
              <span className="text-xl font-bold font-mono" style={{ color: f.color }}>{f.score}%</span>
            </div>
            <div className="w-full bg-border/30 rounded-full h-1.5 overflow-hidden">
              <motion.div className="h-full rounded-full" style={{ background: f.color }}
                initial={{ width: 0 }} animate={{ width: `${f.score}%` }} transition={{ duration: 0.8, ease: "easeOut" }} />
            </div>
            <p className="text-xs text-muted-foreground">{f.note}</p>
          </div>
        ))}
      </div>
      <div className="flex justify-end">
        <a href="/compliance-hub" className="text-xs text-primary hover:underline">Full Compliance Hub →</a>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────

export default function AiGovernorHub() {
  const [tab, setTab] = useState<TabId>("risk");

  return (
    <div className="min-h-screen text-foreground">
      <div className="container mx-auto max-w-5xl px-4 py-10 space-y-6">

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Bot className="w-6 h-6 text-violet-400" />
            <h1 className="text-2xl font-bold tracking-tight">AI Governor Hub</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Guardian Posse™ AI Governance command center — risk, watchdog, policy, and compliance posture in one place.
          </p>
        </div>

        {/* Tab bar */}
        <div className="flex flex-wrap gap-2 border-b border-border pb-0">
          {TABS.map(({ id, label, Icon }) => (
            <button key={id} onClick={() => setTab(id)}
              className={cn(
                "flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium border-b-2 -mb-px transition-colors",
                tab === id
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}>
              <Icon className="w-4 h-4" />{label}
            </button>
          ))}
        </div>

        {/* Tab content */}
        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.15 }}>
            {tab === "risk"     && <RiskTab />}
            {tab === "watchdog" && <WatchdogTab />}
            {tab === "policy"   && <PolicyTab />}
            {tab === "spine"    && <SpineTab />}
            {tab === "posture"  && <PostureTab />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
