/**
 * TriadPanel — Kojie's Triad Intelligence Engine
 *
 * Three sources watch each other's backs:
 *   A: Document Intelligence (what specs say should be true)
 *   B: Photo Intelligence   (what the AI agents see on site)
 *   C: Live Project Data    (what the 9 modules reveal about the gap)
 *
 * Compound insights only emerge when all three talk.
 * Pro users only.
 */

import { useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  FileText, Camera, Layers, Triangle, ChevronDown, ChevronUp,
  AlertTriangle, Info, Zap, Lock, RefreshCw, Sparkles,
} from "lucide-react";

// ── Types ────────────────────────────────────────────────────────────────────
interface TriadSource { id: "document" | "photo" | "module"; label: string }
interface TriadFinding {
  id:       string;
  title:    string;
  insight:  string;
  action:   string;
  severity: "critical" | "high" | "medium" | "info";
  sources:  TriadSource[];
  tags:     string[];
}
interface TriadReport {
  trilogyScore:  number;
  scoreSummary:  string;
  opening:       string;
  findings:      TriadFinding[];
  sourcesActive: { documents: number; photos: number; modules: number };
  timestamp:     string;
}

// ── Helpers ──────────────────────────────────────────────────────────────────
const SEVERITY_CONFIG = {
  critical: { label: "Critical", color: "text-red-400",    bg: "bg-red-500/10 border-red-500/20",    dot: "bg-red-400" },
  high:     { label: "High",     color: "text-orange-400", bg: "bg-orange-500/10 border-orange-500/20", dot: "bg-orange-400" },
  medium:   { label: "Medium",   color: "text-yellow-400", bg: "bg-yellow-500/10 border-yellow-500/20", dot: "bg-yellow-400" },
  info:     { label: "Info",     color: "text-blue-400",   bg: "bg-blue-500/10 border-blue-500/20",    dot: "bg-blue-400" },
};

const SOURCE_CONFIG = {
  document: { icon: FileText, label: "Document",  color: "text-violet-400 bg-violet-500/10 border-violet-500/20" },
  photo:    { icon: Camera,   label: "Photo",     color: "text-cyan-400   bg-cyan-500/10   border-cyan-500/20"   },
  module:   { icon: Layers,   label: "Module",    color: "text-primary    bg-primary/10    border-primary/20"    },
};

function scoreColor(n: number) {
  if (n >= 80) return "text-primary";
  if (n >= 60) return "text-yellow-400";
  if (n >= 40) return "text-orange-400";
  return "text-red-400";
}
function scoreRing(n: number) {
  if (n >= 80) return "border-primary/40 shadow-primary/20";
  if (n >= 60) return "border-yellow-400/40 shadow-yellow-400/20";
  if (n >= 40) return "border-orange-400/40 shadow-orange-400/20";
  return "border-red-400/40 shadow-red-400/20";
}

// ── Source pill ───────────────────────────────────────────────────────────────
function SourcePill({ source }: { source: TriadSource }) {
  const cfg = SOURCE_CONFIG[source.id];
  const Icon = cfg.icon;
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-xs font-mono ${cfg.color}`}>
      <Icon className="w-3 h-3" />
      {source.label}
    </span>
  );
}

// ── Finding card ─────────────────────────────────────────────────────────────
function FindingCard({ finding, index }: { finding: TriadFinding; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);
  const sev = SEVERITY_CONFIG[finding.severity];

  return (
    <div className={`rounded-xl border ${sev.bg} transition-all`}>
      <button
        className="w-full text-left px-5 py-4 flex items-start gap-3"
        onClick={() => setExpanded(e => !e)}
      >
        <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${sev.dot}`} />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-2">
            <span className="font-semibold text-sm text-foreground leading-snug">{finding.title}</span>
            <div className="flex items-center gap-1.5 shrink-0">
              <Badge variant="outline" className={`text-xs font-mono border-0 px-1.5 ${sev.color}`}>
                {sev.label}
              </Badge>
              {expanded
                ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground" />
                : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
              }
            </div>
          </div>
          {/* Source pills always visible */}
          <div className="flex flex-wrap gap-1.5 mt-2">
            {finding.sources.map(s => <SourcePill key={s.id} source={s} />)}
          </div>
        </div>
      </button>

      {expanded && (
        <div className="px-5 pb-4 space-y-3 border-t border-white/5 pt-3">
          <p className="text-sm text-muted-foreground leading-relaxed">{finding.insight}</p>
          <div className="flex items-start gap-2 bg-background/40 rounded-lg px-3 py-2.5">
            <Zap className="w-3.5 h-3.5 text-primary mt-0.5 shrink-0" />
            <p className="text-xs text-foreground font-medium leading-relaxed">{finding.action}</p>
          </div>
          {finding.tags?.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {finding.tags.map(t => (
                <span key={t} className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-card border border-border text-muted-foreground">{t}</span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Locked / upsell state ────────────────────────────────────────────────────
function LockedState() {
  return (
    <div className="relative rounded-2xl border border-dashed border-primary/30 bg-primary/3 p-8 text-center overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-b from-transparent to-background/60 pointer-events-none" />
      <div className="relative z-10 space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h3 className="text-lg font-bold text-foreground">Triad Intelligence — Pro Feature</h3>
          <p className="text-sm text-muted-foreground mt-1.5 max-w-sm mx-auto">
            The Triad engine cross-correlates your documents, site photos, and all 9 project modules
            to surface compound insights that no single module can see alone.
          </p>
        </div>
        <div className="flex flex-wrap justify-center gap-3 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/20 text-violet-400">
            <FileText className="w-3 h-3" /> Document Intelligence
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-400">
            <Camera className="w-3 h-3" /> Photo Intelligence
          </span>
          <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary">
            <Layers className="w-3 h-3" /> 9 Live Modules
          </span>
        </div>
        <a
          href="#upgrade"
          className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:bg-primary/90 transition-colors shadow-lg shadow-primary/20"
        >
          <Sparkles className="w-4 h-4" />
          Upgrade to Pro
        </a>
      </div>
    </div>
  );
}

// ── Main component ────────────────────────────────────────────────────────────
export default function TriadPanel({ projectId }: { projectId: number }) {
  const API_BASE = getApiBase();
  const [open, setOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);

  // Subscription check
  const { data: subData } = useQuery<{ active: boolean; plan?: string }>({
    queryKey: ["subscription-status"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/stripe/subscription-status`, { headers: apiHeaders() });
      if (!r.ok) return { active: false };
      return r.json();
    },
    staleTime: 5 * 60 * 1000,
    retry: false,
  });

  const isPro = subData?.active === true;

  // Triad synthesis (only when open and pro)
  const { data, isLoading, isFetching, refetch } = useQuery<TriadReport>({
    queryKey: ["triad", projectId, refreshKey],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects/${projectId}/triad`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
      });
      if (!r.ok) throw new Error("triad_failed");
      return r.json();
    },
    enabled: open && isPro,
    staleTime: 15 * 60 * 1000,
    retry: 1,
  });

  const alertCount = data?.findings?.filter(f => f.severity === "critical" || f.severity === "high").length ?? 0;

  return (
    <div className="rounded-2xl border border-border bg-card overflow-hidden">
      {/* ── Header ──────────────────────────────────────────────────────── */}
      <button
        className="w-full text-left px-6 py-5 flex items-center justify-between hover:bg-card/80 transition-colors"
        onClick={() => setOpen(o => !o)}
      >
        <div className="flex items-center gap-3">
          {/* Triad triangle icon */}
          <div className="relative w-10 h-10 rounded-xl bg-gradient-to-br from-primary/20 to-violet-500/20 border border-primary/20 flex items-center justify-center">
            <Triangle className="w-5 h-5 text-primary fill-primary/20" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-base text-foreground">Kojie Triad</span>
              <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-mono tracking-widest px-1.5">PRO</Badge>
              {!isPro && <Badge variant="outline" className="text-[10px] text-muted-foreground font-mono">LOCKED</Badge>}
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Documents · Photos · Live Data — three sources, one truth
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {/* Alert badge */}
          {alertCount > 0 && open && (
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-red-500/10 border border-red-500/20">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400" />
              <span className="text-xs font-mono text-red-400 font-bold">{alertCount} cross-source alert{alertCount > 1 ? "s" : ""}</span>
            </div>
          )}
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </div>
      </button>

      {/* ── Body ────────────────────────────────────────────────────────── */}
      {open && (
        <div className="px-6 pb-6 space-y-5 border-t border-border">
          {!isPro ? (
            <div className="pt-4"><LockedState /></div>
          ) : isLoading || isFetching ? (
            <div className="pt-6 space-y-4">
              {/* Source pills skeleton */}
              <div className="flex gap-2">
                {["Document", "Photo", "Module"].map(s => (
                  <div key={s} className="h-7 w-28 rounded-lg bg-card animate-pulse" />
                ))}
              </div>
              {/* Score skeleton */}
              <div className="flex items-center gap-4">
                <div className="w-20 h-20 rounded-2xl bg-card animate-pulse" />
                <div className="flex-1 space-y-2">
                  <div className="h-4 bg-card rounded animate-pulse w-3/4" />
                  <div className="h-3 bg-card rounded animate-pulse w-1/2" />
                </div>
              </div>
              {/* Finding skeletons */}
              {[1,2,3].map(i => <div key={i} className="h-16 rounded-xl bg-card animate-pulse" />)}
              <p className="text-center text-xs text-muted-foreground/60 animate-pulse">
                Kojie is cross-correlating your documents, photos, and project data…
              </p>
            </div>
          ) : !data ? (
            <div className="pt-6 text-center text-muted-foreground text-sm">
              Could not load Triad synthesis. <button onClick={() => refetch()} className="text-primary underline">Try again</button>
            </div>
          ) : (
            <div className="pt-4 space-y-5">
              {/* ── Source pills ──────────────────────────────────────── */}
              <div className="flex flex-wrap gap-2">
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-violet-500/10 border border-violet-500/20 text-xs font-mono text-violet-400">
                  <FileText className="w-3 h-3" />
                  {data.sourcesActive.documents > 0 ? `${data.sourcesActive.documents} document${data.sourcesActive.documents > 1 ? "s" : ""}` : "No documents"}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-xs font-mono text-cyan-400">
                  <Camera className="w-3 h-3" />
                  {data.sourcesActive.photos > 0 ? `${data.sourcesActive.photos} photo${data.sourcesActive.photos > 1 ? "s" : ""}` : "No photos"}
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-primary/10 border border-primary/20 text-xs font-mono text-primary">
                  <Layers className="w-3 h-3" />
                  {data.sourcesActive.modules} modules active
                </span>
              </div>

              {/* ── Triad Score ───────────────────────────────────────── */}
              <div className="flex items-center gap-5 p-4 rounded-xl bg-background/60 border border-border">
                <div className={`w-20 h-20 rounded-2xl border-2 flex flex-col items-center justify-center shadow-lg ${scoreRing(data.trilogyScore)}`}>
                  <span className={`text-3xl font-black font-mono ${scoreColor(data.trilogyScore)}`}>
                    {data.trilogyScore}
                  </span>
                  <span className="text-[10px] text-muted-foreground font-mono uppercase tracking-widest">Score</span>
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-semibold text-foreground leading-snug">{data.scoreSummary}</p>
                  <p className="text-xs text-muted-foreground mt-1.5 leading-relaxed">{data.opening}</p>
                </div>
              </div>

              {/* ── Findings ──────────────────────────────────────────── */}
              <div className="space-y-3">
                {data.findings.map((f, i) => (
                  <FindingCard key={f.id} finding={f} index={i} />
                ))}
              </div>

              {/* ── Footer ────────────────────────────────────────────── */}
              <div className="flex items-center justify-between pt-1 text-xs text-muted-foreground/50">
                <span className="font-mono">
                  Synthesized {new Date(data.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  {" · "}cached 15 min
                </span>
                <button
                  onClick={() => setRefreshKey(k => k + 1)}
                  className="flex items-center gap-1 hover:text-primary transition-colors"
                >
                  <RefreshCw className="w-3 h-3" />
                  Re-synthesize
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
