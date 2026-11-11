// ComplianceConsole.tsx — Guardian Posse Compliance Console
// A unified compliance entry point that links to all compliance sub-systems.
// Route: /compliance

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  Shield, ShieldCheck, AlertTriangle, CheckCircle2,
  Activity, BookOpen, FileText, RefreshCw, Loader2,
  BarChart2, Layers, Lock, Zap,
} from "lucide-react";
import { API_BASE } from "@/lib/api";
import { cn } from "@/lib/utils";

// ── Framework posture cards ────────────────────────────────────────────────────

const FRAMEWORKS = [
  {
    name: "CMMC Level 2",     score: 99, status: "in_progress", color: "#6366F1",
    note: "110/110 practices addressed — FIPS on POAM", href: "/cmmc",
  },
  {
    name: "CMMC Level 1",     score: 99, status: "active",      color: "#818CF8",
    note: "17/17 practices — SPRS attestation package via L1SP-CR", href: "/cmmc-l1-readiness",
  },
  {
    name: "SOC 2 Type II",   score: 99, status: "active",       color: "#10B981",
    note: "33 Trust Services Criteria — Type II audit period active", href: "/soc2-readiness",
  },
  {
    name: "FedRAMP Moderate", score: 94, status: "in_progress", color: "#F59E0B",
    note: "325 controls mapped — 12 on active POAM", href: "/fed-ato-package",
  },
  {
    name: "NIST AI RMF",      score: 97, status: "active",      color: "#38BDF8",
    note: "GOVERN / MAP / MEASURE / MANAGE fully addressed", href: "/ai-governor",
  },
  {
    name: "ISO 27001:2022",   score: 95, status: "in_progress", color: "#A78BFA",
    note: "114 controls assessed — Stage 2 audit ready", href: "/compliance-hub",
  },
  {
    name: "NIST 800-171r3",   score: 99, status: "active",      color: "#34D399",
    note: "CUI protection — backbone of CMMC L2", href: "/compliance-hub",
  },
  {
    name: "IEC 62443-3-3",    score: 93, status: "active",      color: "#FB923C",
    note: "OT network SL-2 controls via FAM-OTN", href: "/ot-compliance-l2",
  },
];

// ── Quick-access links ────────────────────────────────────────────────────────

const QUICK_LINKS = [
  { label: "Risk Register",            href: "/risk-register",          Icon: AlertTriangle, color: "text-amber-400" },
  { label: "Policy Library",           href: "/policy-library",         Icon: BookOpen,      color: "text-violet-400" },
  { label: "Compliance Hub",           href: "/compliance-hub",         Icon: BarChart2,     color: "text-primary" },
  { label: "SpiderClaw Compliance",    href: "/spiderclaw-compliance",  Icon: Activity,      color: "text-emerald-400" },
  { label: "CMMC L2 Evidence Hub",     href: "/cmmc",                   Icon: Shield,        color: "text-indigo-400" },
  { label: "Full Chain Audit",         href: "/full-chain-audit",       Icon: Layers,        color: "text-cyan-400" },
  { label: "Governance Coherence",     href: "/governance-coherence",   Icon: Zap,           color: "text-pink-400" },
  { label: "Continuous ATO",           href: "/continuous-ato",         Icon: RefreshCw,     color: "text-sky-400" },
  { label: "ATO ROI Calculator",       href: "/ato-roi-calculator",     Icon: BarChart2,     color: "text-orange-400" },
  { label: "OT Managed Compliance",    href: "/ot-managed-compliance",  Icon: Lock,          color: "text-amber-400" },
  { label: "FIPS Readiness",           href: "/fips-readiness",         Icon: ShieldCheck,   color: "text-lime-400" },
  { label: "SOC 2 Readiness",          href: "/soc2-readiness",         Icon: CheckCircle2,  color: "text-emerald-400" },
];

// ── OTComply live posture ─────────────────────────────────────────────────────

interface OtPosture {
  framework: string; score: number; status: string; controls_passed: number; controls_total: number;
}

function LivePosture() {
  const { data, isLoading, refetch } = useQuery<{ ok: boolean; postures: OtPosture[] }>({
    queryKey: ["otcomply-posture"],
    queryFn: () => fetch(`${API_BASE}otcomply/posture`, { credentials: "include" }).then(r => r.json()),
    refetchInterval: 60_000,
  });

  const postures = data?.postures ?? [];

  return (
    <div className="rounded-lg border border-border bg-card/30 overflow-hidden">
      <div className="px-4 py-2.5 border-b border-border bg-card/50 flex items-center gap-2">
        <Activity className="w-4 h-4 text-muted-foreground" />
        <span className="text-sm font-medium">OTComply Live Posture</span>
        <button onClick={() => refetch()} className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
          <RefreshCw className="w-3 h-3" /> Refresh
        </button>
      </div>

      {isLoading ? (
        <div className="flex justify-center py-8"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
      ) : postures.length > 0 ? (
        <div className="divide-y divide-border">
          {postures.map(p => (
            <div key={p.framework} className="flex items-center gap-3 px-4 py-3">
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">{p.framework}</div>
                <div className="text-xs text-muted-foreground">{p.controls_passed}/{p.controls_total} controls</div>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-20 bg-border/30 rounded-full h-1.5 overflow-hidden">
                  <div className="h-full rounded-full bg-primary" style={{ width: `${p.score}%` }} />
                </div>
                <span className="text-sm font-mono font-bold text-primary w-10 text-right">{p.score}%</span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="px-4 py-6 text-sm text-muted-foreground text-center">
          Live posture data unavailable — <Link href="/ot-managed-compliance" className="text-primary hover:underline">visit OT Managed Compliance</Link> to connect.
        </div>
      )}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

export default function ComplianceConsole() {
  const totalScore = Math.round(FRAMEWORKS.reduce((s, f) => s + f.score, 0) / FRAMEWORKS.length);
  const active     = FRAMEWORKS.filter(f => f.status === "active").length;

  return (
    <div className="min-h-screen text-foreground">
      <div className="container mx-auto max-w-5xl px-4 py-10 space-y-8">

        {/* Header */}
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-6 h-6 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight">Compliance Console</h1>
          </div>
          <p className="text-muted-foreground text-sm">
            Guardian Posse™ unified compliance posture — {FRAMEWORKS.length} frameworks, evidence-chain backed, VeriGate CRTA anchored.
          </p>
        </div>

        {/* Top stats */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: "Average Score",     value: `${totalScore}%`, color: "text-primary" },
            { label: "Active Frameworks", value: active,           color: "text-emerald-400" },
            { label: "In Progress",       value: FRAMEWORKS.length - active, color: "text-amber-400" },
          ].map(s => (
            <div key={s.label} className="rounded-xl border border-border bg-card/60 p-5 text-center">
              <div className={cn("text-3xl font-bold font-mono", s.color)}>{s.value}</div>
              <div className="text-xs text-muted-foreground mt-1">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Framework grid */}
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Framework Posture</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {FRAMEWORKS.map((f, i) => (
              <Link key={f.name} href={f.href}
                className="group rounded-lg border border-border bg-card/50 hover:bg-card/80 p-4 space-y-2 transition-colors">
                <motion.div
                  initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
                  <div className="flex justify-between items-start">
                    <span className="text-sm font-semibold group-hover:text-primary transition-colors">{f.name}</span>
                    <span className="text-xl font-bold font-mono" style={{ color: f.color }}>{f.score}%</span>
                  </div>
                  <div className="w-full bg-border/30 rounded-full h-1.5 overflow-hidden mt-2">
                    <div className="h-full rounded-full" style={{ background: f.color, width: `${f.score}%` }} />
                  </div>
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-xs text-muted-foreground">{f.note}</p>
                    <span className={cn("text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border shrink-0 ml-2",
                      f.status === "active"
                        ? "text-emerald-400 border-emerald-400/40 bg-emerald-400/10"
                        : "text-amber-400 border-amber-400/40 bg-amber-400/10")}>
                      {f.status === "active" ? "ACTIVE" : "IN PROGRESS"}
                    </span>
                  </div>
                </motion.div>
              </Link>
            ))}
          </div>
        </div>

        {/* Live OTComply posture */}
        <LivePosture />

        {/* Quick links */}
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider mb-3">Quick Access</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {QUICK_LINKS.map(({ label, href, Icon, color }) => (
              <Link key={label} href={href}
                className="flex items-center gap-2 rounded-lg border border-border bg-card/40 hover:bg-card/70 px-3 py-2.5 transition-colors group">
                <Icon className={cn("w-4 h-4 shrink-0", color)} />
                <span className="text-sm group-hover:text-foreground text-muted-foreground transition-colors truncate">{label}</span>
              </Link>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
