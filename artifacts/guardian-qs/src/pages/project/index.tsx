import { useState, useMemo, useCallback } from "react";
import { useRoute, useLocation } from "wouter";
import SCurvePanel from "@/components/SCurvePanel";
import { WorkflowKitsCard } from "@/components/WorkflowKitsCard";
import { PhaseRelevantCard } from "@/components/PhaseRelevantCard";
import { FieldModeCard } from "@/components/FieldModeCard";
import ForecastPanel from "@/components/ForecastPanel";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  MapPin, Calendar, HardHat, Camera, Radiation, BarChart2,
  MessageSquare, FileText, DollarSign, Pencil, CheckCircle2,
  Activity, ChevronRight, Building2, Shield, Trash2, AlertTriangle,
  ShieldAlert, TrendingUp, TrendingDown, Minus, CalendarDays,
  Calculator, ExternalLink, FlaskConical, Zap, BookOpen, Save, Clock, Plus, X,
  ChevronDown as ChevDown, Sparkles, RefreshCw, Loader2, Info,
  Cpu, Layers, Server, Gauge, PlugZap, Wrench, Brain, ArrowRight,
} from "lucide-react";
import { DEMO_PROJECTS } from "@/lib/demo-data";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { setActiveProject, humanizeCalcSlug } from "@/lib/active-project";
import { Pin, X as XIcon } from "lucide-react";
import { useEffect as useEffectActive } from "react";
import WatchdogPanel from "@/components/WatchdogPanel";
import TriadPanel from "@/components/TriadPanel";
import LookAheadPanel from "@/components/LookAheadPanel";
import EVMBridgePanel from "@/components/EVMBridgePanel";
import ChangeLogSummaryPanel from "@/components/ChangeLogSummaryPanel";
import ProjectScheduleCard from "@/components/ProjectScheduleCard";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const STATUS_COLORS: Record<string, string> = {
  active: "bg-green-500/10 text-green-400 border-green-500/20",
  planning: "bg-blue-500/10 text-blue-400 border-blue-500/20",
  on_hold: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  completed: "bg-primary/10 text-primary border-primary/20",
};

const KOJIE_BASE = "/kojie-tools";
const API_BASE = () => getApiBase();

// ── AI Calculator Recommendation types ───────────────────────────────────────
interface CalcRecommendation {
  slug:       string;
  label:      string;
  reason:     string;
  confidence: "high" | "medium" | "low";
  preFill:    Record<string, string>;
}

// Maps slug patterns → icon + colour palette
function slugMeta(slug: string): {
  icon: React.ReactNode; color: string; border: string; iconBg: string;
} {
  if (/dcgl|alara|mda|dac|sum-of-frac|waste-class|smear|decay|scan|hotspot|rad-unit|specific-act|shielding|data-norm/.test(slug))
    return { icon: <Radiation className="w-5 h-5" />,    color: "from-green-950/40 to-card",  border: "hover:border-green-500/40",  iconBg: "bg-green-500/10 text-green-400" };
  if (/wrs|sample-size/.test(slug))
    return { icon: <FlaskConical className="w-5 h-5" />, color: "from-cyan-950/40 to-card",   border: "hover:border-cyan-500/40",   iconBg: "bg-cyan-500/10 text-cyan-400" };
  if (/evm|tcpi|eac|float|s-curve|schedule-comp|labor-rate|timeline/.test(slug))
    return { icon: <TrendingUp className="w-5 h-5" />,   color: "from-blue-950/40 to-card",   border: "hover:border-blue-500/40",   iconBg: "bg-blue-500/10 text-blue-400" };
  if (/arc-flash|fault-current|wire-sizing|voltage-drop|conduit|motor-circuit|power-factor|transformer|loop-power|loop-scal|dp-flow|rtd|thermocouple|decon-method/.test(slug))
    return { icon: <Zap className="w-5 h-5" />,          color: "from-orange-950/40 to-card", border: "hover:border-orange-500/40", iconBg: "bg-orange-500/10 text-orange-400" };
  if (/pue|dc-cool|ups-run|generator|rack-cap|data-center-tco|wellhead|containerized|gas-gen|bess|direct-liquid|dc-grid|on-site|dc-tier|dc-load|dc-avail|dc-redund|dc-commission|chilled|cooling-tower|economizer|water-con|wbgt|network-pps/.test(slug))
    return { icon: <Server className="w-5 h-5" />,       color: "from-slate-950/40 to-card",  border: "hover:border-slate-500/40",  iconBg: "bg-slate-500/10 text-slate-400" };
  if (/pipeline|pump|compress|pipe-wall|h2s|psv|api-grav|gas-z/.test(slug))
    return { icon: <Gauge className="w-5 h-5" />,        color: "from-amber-950/40 to-card",  border: "hover:border-amber-500/40",  iconBg: "bg-amber-500/10 text-amber-400" };
  if (/concrete|beam|retaining|soil|earthwork|manning|hazen|steel-sec/.test(slug))
    return { icon: <Building2 className="w-5 h-5" />,    color: "from-stone-950/40 to-card",  border: "hover:border-stone-500/40",  iconBg: "bg-stone-500/10 text-stone-400" };
  if (/gear|bearing|shaft|hydraulic|spring|thermal-exp|heat-ex|fastener|psychro/.test(slug))
    return { icon: <Wrench className="w-5 h-5" />,       color: "from-violet-950/40 to-card", border: "hover:border-violet-500/40", iconBg: "bg-violet-500/10 text-violet-400" };
  if (/pid|modbus|rs485|fiber|poe|control-loop|scada-tag|industrial-eth/.test(slug))
    return { icon: <Cpu className="w-5 h-5" />,          color: "from-sky-950/40 to-card",    border: "hover:border-sky-500/40",    iconBg: "bg-sky-500/10 text-sky-400" };
  if (/oee|takt|process-cap|niosh|mtbf|eoq|queuing|line-bal/.test(slug))
    return { icon: <Activity className="w-5 h-5" />,     color: "from-lime-950/40 to-card",   border: "hover:border-lime-500/40",   iconBg: "bg-lime-500/10 text-lime-400" };
  if (/plc-io/.test(slug))
    return { icon: <Layers className="w-5 h-5" />,       color: "from-indigo-950/40 to-card", border: "hover:border-indigo-500/40", iconBg: "bg-indigo-500/10 text-indigo-400" };
  if (/subnet|base-conv|data-transfer|raid|resistor|rc-time|op-amp|voltage-div|555|rlc|pcb/.test(slug))
    return { icon: <Cpu className="w-5 h-5" />,          color: "from-purple-950/40 to-card", border: "hover:border-purple-500/40", iconBg: "bg-purple-500/10 text-purple-400" };
  return { icon: <Calculator className="w-5 h-5" />,   color: "from-primary/5 to-card",     border: "hover:border-primary/40",    iconBg: "bg-primary/10 text-primary" };
}

const CONFIDENCE_BADGE: Record<string, string> = {
  high:   "bg-green-500/10 text-green-400 border-green-500/20",
  medium: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20",
  low:    "bg-muted/20 text-muted-foreground border-muted/20",
};

// ── Pinned Calculators card ─────────────────────────────────────────────────
// Shows calculators the user has pinned from /calc/* pages via the floating
// pin button. Lets them unpin inline. Empty state guides them to the catalog.
interface PinRowDTO {
  id: number;
  projectId: number;
  calcPath: string;
  label: string | null;
}
function PinnedCalculatorsCard({ projectId }: { projectId: string }) {
  const qc = useQueryClient();
  const auth = useAuth();
  const ready = auth.isSignedIn && auth.apiSessionStatus === "ready";
  const { data: pins = [], isLoading } = useQuery<PinRowDTO[]>({
    queryKey: ["calc-pins", Number(projectId), auth.authSource, auth.userId, auth.apiSessionEpoch ?? 0],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects/${projectId}/calc-pins`, {
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("failed");
      return r.json();
    },
    enabled: !!projectId && ready,
  });

  const unpinMut = useMutation({
    mutationFn: async (calcPath: string) => {
      if (!ready) throw new Error("Current API session required");
      const r = await fetch(
        `${getApiBase()}/api/projects/${projectId}/calc-pins?calcPath=${encodeURIComponent(calcPath)}`,
        { method: "DELETE", headers: apiHeaders() },
      );
      if (!r.ok) throw new Error("unpin failed");
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["calc-pins", Number(projectId)] }),
  });

  const base = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

  return (
    <div className="bg-card border border-border rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-emerald-500/10">
            <Pin className="w-4 h-4 text-emerald-400" />
          </div>
          <div>
            <p className="text-sm font-bold text-foreground">Pinned Calculators</p>
            <p className="text-xs text-muted-foreground">
              {isLoading
                ? "Loading…"
                : pins.length === 0
                ? "No pins yet — open any calculator and click the Pin button to save it here."
                : `${pins.length} calculator${pins.length === 1 ? "" : "s"} pinned to this project`}
            </p>
          </div>
        </div>
      </div>

      {pins.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {pins.map((pin) => (
            <div
              key={pin.id}
              className="group relative rounded-xl bg-gradient-to-br from-emerald-950/30 to-card border border-border hover:border-emerald-500/40 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg"
            >
              <a
                href={`${base}/calc${pin.calcPath}`}
                className="flex items-start gap-3 p-4 pr-10"
              >
                <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-400 shrink-0">
                  <Calculator className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {pin.label || humanizeCalcSlug(pin.calcPath)}
                  </p>
                  <p className="text-[11px] font-mono text-muted-foreground truncate">
                    /calc{pin.calcPath}
                  </p>
                </div>
              </a>
              <button
                type="button"
                onClick={() => unpinMut.mutate(pin.calcPath)}
                disabled={unpinMut.isPending}
                className="absolute top-2.5 right-2.5 p-1 rounded-md text-muted-foreground hover:text-red-400 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label={`Unpin ${pin.label || pin.calcPath}`}
                title="Unpin"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function KojieToolsPanel({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [open, setOpen]             = useState(true);
  const [expandedReason, setExpandedReason] = useState<string | null>(null);
  const qc = useQueryClient();

  const baseParams = `projectId=${encodeURIComponent(projectId)}&projectName=${encodeURIComponent(projectName)}`;

  const { data, isLoading, isFetching, error } = useQuery<{
    recommendations: CalcRecommendation[];
    source: "ai" | "fallback";
  }>({
    queryKey: ["calc-recommendations", projectId],
    queryFn: async () => {
      const r = await fetch(`${API_BASE()}/api/projects/${projectId}/recommend-calculators`, {
        method:  "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body:    JSON.stringify({}),
      });
      if (!r.ok) throw new Error("recommend failed");
      return r.json();
    },
    enabled: open,
    staleTime: 10 * 60 * 1000, // 10 min cache — only re-runs when data changes
    retry: 1,
  });

  // Dedup by slug — safety net in case API returns duplicates
  const recs = Array.from(
    new Map((data?.recommendations ?? []).map((r: CalcRecommendation) => [r.slug, r])).values()
  );
  const isAI = data?.source === "ai";

  const buildUrl = (r: CalcRecommendation) => {
    const qs = new URLSearchParams({
      projectId, projectName,
      ...Object.fromEntries(Object.entries(r.preFill ?? {}).filter(([, v]) => v != null)),
    });
    return `${KOJIE_BASE}/${r.slug}?${qs.toString()}`;
  };

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      {/* Header */}
      <div
        role="button"
        tabIndex={0}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setOpen(o => !o); } }}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-white/5 transition-colors cursor-pointer select-none"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-primary/10">
            <Calculator className="w-4 h-4 text-primary" />
          </div>
          <div className="text-left">
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-foreground">Kojie Tools — AI Recommended Calculators</p>
              {isAI && (
                <span className="flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  <Sparkles className="w-2.5 h-2.5" /> AI
                </span>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              {isLoading
                ? "Analysing your project data…"
                : `${recs.length} calculators selected for this project · pre-filled with your data`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {open && (
            <button
              onClick={e => { e.stopPropagation(); qc.invalidateQueries({ queryKey: ["calc-recommendations", projectId] }); }}
              className="p-1.5 rounded-lg hover:bg-white/10 text-muted-foreground hover:text-foreground transition-colors"
              title="Refresh recommendations"
              disabled={isFetching}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            </button>
          )}
          <ChevDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
        </div>
      </div>

      {/* Body */}
      {open && (
        <div className="border-t border-border px-6 pb-6 pt-4">

          {/* Loading skeleton */}
          {isLoading && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="animate-pulse rounded-xl bg-muted/20 border border-border h-24" />
              ))}
            </div>
          )}

          {/* Error state */}
          {error && !isLoading && (
            <div className="flex items-center gap-2 text-sm text-red-400 py-4">
              <AlertTriangle className="w-4 h-4" /> Could not load recommendations — check your connection.
            </div>
          )}

          {/* Recommendations grid */}
          {!isLoading && recs.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {recs.map(rec => {
                const meta = slugMeta(rec.slug);
                const url  = buildUrl(rec);
                const showingReason = expandedReason === rec.slug;
                return (
                  <div
                    key={rec.slug}
                    className={`group relative rounded-xl bg-gradient-to-br ${meta.color} border border-border ${meta.border} transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg`}
                  >
                    {/* Confidence badge — top right */}
                    <div className="absolute top-2.5 right-2.5">
                      <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full border ${CONFIDENCE_BADGE[rec.confidence]}`}>
                        {rec.confidence}
                      </span>
                    </div>

                    {/* Main clickable area */}
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-start gap-3 p-4 pr-12"
                    >
                      <div className={`p-2 rounded-lg flex-shrink-0 ${meta.iconBg}`}>{meta.icon}</div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold text-foreground leading-tight">{rec.label}</p>
                        {Object.keys(rec.preFill ?? {}).filter(k => !["projectId","projectName"].includes(k)).length > 0 && (
                          <p className="text-[10px] font-mono text-primary/70 mt-0.5">
                            Pre-filled: {Object.keys(rec.preFill).filter(k => !["projectId","projectName"].includes(k)).join(", ")}
                          </p>
                        )}
                        <ExternalLink className="w-3 h-3 text-muted-foreground/40 mt-1 group-hover:text-muted-foreground transition-colors" />
                      </div>
                    </a>

                    {/* Reason row — toggle */}
                    <button
                      onClick={() => setExpandedReason(showingReason ? null : rec.slug)}
                      className="w-full flex items-center gap-1.5 px-4 pb-3 text-left"
                    >
                      <Info className="w-3 h-3 text-muted-foreground/50 flex-shrink-0" />
                      <p className={`text-[11px] leading-snug transition-colors ${showingReason ? "text-foreground" : "text-muted-foreground/70 line-clamp-1 hover:text-muted-foreground"}`}>
                        {rec.reason}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Explain footer */}
          {!isLoading && recs.length > 0 && (
            <p className="text-[10px] text-muted-foreground/50 mt-3 flex items-center gap-1">
              <Sparkles className="w-3 h-3" />
              Recommendations are generated by analysing your BOQ descriptions, risk register, measurement history, and saved calculations.
              Click <RefreshCw className="w-2.5 h-2.5 inline" /> to re-run after adding new data.
            </p>
          )}
        </div>
      )}
    </div>
  );
}

interface CalcSession {
  id: number;
  tool: string;
  toolLabel: string;
  sessionLabel: string;
  userEmail: string;
  resultSummary?: string;
  createdAt: string;
  inputs: Record<string, any>;
  outputs: Record<string, any>;
}

function buildReopenUrl(s: CalcSession, projectId: string, projectName: string): string {
  const base = `${KOJIE_BASE}/${s.tool}`;
  const qs = new URLSearchParams({
    projectId,
    projectName,
    ...Object.fromEntries(
      Object.entries(s.inputs)
        .filter(([, v]) => v !== null && v !== undefined && typeof v !== "object")
        .map(([k, v]) => [k.toLowerCase(), String(v)])
    ),
  });
  return `${base}?${qs.toString()}`;
}

function SavedCalculations({ projectId, projectName }: { projectId: string; projectName: string }) {
  const [open, setOpen] = useState(true);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: sessions = [], isLoading } = useQuery<CalcSession[]>({
    queryKey: [`/api/calc-sessions/${projectId}`],
    queryFn: async () => {
      try {
        const res = await fetch(`${API_BASE()}/api/calc-sessions?projectId=${projectId}`, { headers: apiHeaders() });
        if (!res.ok) return [];
        return res.json();
      } catch { return []; }
    },
    enabled: !!projectId,
    refetchInterval: 30000,
  });

  const deleteMut = useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`${API_BASE()}/api/calc-sessions/${id}?projectId=${projectId}`, { method: "DELETE", headers: apiHeaders() });
      if (!res.ok) throw new Error();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/calc-sessions/${projectId}`] });
      toast({ title: "Calculation removed" });
    },
    onError: () => toast({ title: "Delete failed", variant: "destructive" }),
  });

  return (
    <div className="bg-card border border-border rounded-2xl overflow-hidden">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center justify-between px-6 py-4 hover:bg-white/5 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className="p-2 rounded-xl bg-secondary/10">
            <Save className="w-4 h-4 text-secondary" />
          </div>
          <div className="text-left">
            <p className="text-sm font-bold text-foreground">Saved Calculations</p>
            <p className="text-xs text-muted-foreground">{sessions.length > 0 ? `${sessions.length} saved${sessions.length === 1 ? "" : "s"}` : "None yet — run a calculator and save results here"}</p>
          </div>
        </div>
        <ChevDown className={`w-4 h-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="border-t border-border">
          {isLoading ? (
            <div className="px-6 py-8 text-center text-xs text-muted-foreground">Loading...</div>
          ) : sessions.length === 0 ? (
            <div className="px-6 py-8 text-center space-y-2">
              <BookOpen className="w-8 h-8 text-muted-foreground/30 mx-auto" />
              <p className="text-sm text-muted-foreground">No calculations saved yet.</p>
              <p className="text-xs text-muted-foreground/60">Launch a calculator above and use "Save to Project" to link results here.</p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {sessions.map(s => (
                <div key={s.id} className="px-6 py-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-mono font-bold text-primary bg-primary/10 border border-primary/20 rounded px-1.5 py-0.5">{s.toolLabel}</span>
                        {s.sessionLabel && <span className="text-sm font-medium text-foreground">{s.sessionLabel}</span>}
                      </div>
                      <div className="flex items-center gap-2 mt-2">
                        <Clock className="w-3 h-3 text-muted-foreground/40" />
                        <span className="text-[10px] text-muted-foreground/50">{new Date(s.createdAt).toLocaleString()}</span>
                        {s.userEmail && <span className="text-[10px] text-muted-foreground/40">· {s.userEmail}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 flex-shrink-0">
                      <a
                        href={buildReopenUrl(s, projectId, projectName)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center gap-1 text-xs text-primary/70 hover:text-primary px-2 py-1 rounded border border-primary/20 hover:border-primary/40 hover:bg-primary/5 transition-colors"
                        title="Re-open in Kojie Tools"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Re-open
                      </a>
                      <button
                        onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
                        className="text-xs text-muted-foreground hover:text-foreground px-2 py-1 rounded border border-border/60 hover:border-border transition-colors"
                      >
                        {expandedId === s.id ? "Hide" : "Details"}
                      </button>
                      <button
                        onClick={() => deleteMut.mutate(s.id)}
                        disabled={deleteMut.isPending}
                        className="p-1.5 text-muted-foreground/40 hover:text-red-400 hover:bg-red-950/20 rounded transition-colors"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {expandedId === s.id && (
                    <div className="mt-3 grid grid-cols-2 gap-3">
                      <div className="bg-background/60 rounded-lg p-3">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1.5">Inputs</p>
                        <pre className="text-[10px] text-foreground/70 overflow-auto max-h-32 font-mono whitespace-pre-wrap">{JSON.stringify(s.inputs, null, 2)}</pre>
                      </div>
                      <div className="bg-background/60 rounded-lg p-3">
                        <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-1.5">Outputs</p>
                        <pre className="text-[10px] text-foreground/70 overflow-auto max-h-32 font-mono whitespace-pre-wrap">{JSON.stringify(s.outputs, null, 2)}</pre>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}


export default function ProjectDetail() {
  const [match, params] = useRoute("/projects/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const id = params?.id ?? "";

  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const [editForm, setEditForm] = useState({ name: "", address: "", clientName: "", status: "active", overallCompletion: 0 });

  const { data: riskData = [] } = useQuery<{ probability: number; impact: number }[]>({
    queryKey: ["risks", id],
    queryFn: () =>
      fetch(`${getApiBase()}/api/projects/${id}/risks`, { headers: apiHeaders() })
        .then(r => r.ok ? r.json() : []),
    enabled: !!id,
  });
  const riskSummary = useMemo(() => {
    const scores = riskData.map(r => r.probability * r.impact);
    return {
      total: riskData.length,
      high: scores.filter(s => s >= 15).length,
      medium: scores.filter(s => s >= 5 && s < 15).length,
      worstScore: scores.length > 0 ? Math.max(...scores) : 0,
    };
  }, [riskData]);

  // ── EVM Snapshot queries ───────────────────────────────────────────────────
  type Snapshot = { id: number; periodLabel: string; periodDate: string; plannedPct: number; earnedPct: number; actualCost: number; notes: string };
  type BOQItem  = { plannedQuantity: number; unitRate: number | null };

  const { data: snaps = [] } = useQuery<Snapshot[]>({
    queryKey: ["evm-snaps", id],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects/${id}/evm-snapshots`, { headers: apiHeaders() });
      return r.ok ? r.json() : [];
    },
    enabled: !!id,
    staleTime: 30_000,
  });

  const { data: boqItems = [] } = useQuery<BOQItem[]>({
    queryKey: ["boq", id],
    queryFn: async () => {
      const r = await fetch(`${getApiBase()}/api/projects/${id}/boq`, { headers: apiHeaders() });
      return r.ok ? r.json() : [];
    },
    enabled: !!id,
    staleTime: 60_000,
  });

  const bac = useMemo(() => boqItems.reduce((s, b) => s + b.plannedQuantity * (b.unitRate ?? 0), 0), [boqItems]);
  const latestSnap = snaps.length > 0 ? snaps[snaps.length - 1] : null;
  const realSPI = latestSnap && latestSnap.plannedPct > 0 ? latestSnap.earnedPct / latestSnap.plannedPct : null;
  const realCPI = latestSnap && latestSnap.actualCost > 0 && bac > 0
    ? (latestSnap.earnedPct / 100 * bac) / latestSnap.actualCost : null;

  const [showSnapForm, setShowSnapForm] = useState(false);
  const [snapForm, setSnapForm] = useState({
    periodLabel: "", periodDate: new Date().toISOString().slice(0, 10),
    plannedPct: "", earnedPct: "", actualCost: "", notes: "",
  });

  const addSnapMut = useMutation({
    mutationFn: async (body: object) => {
      const r = await fetch(`${getApiBase()}/api/projects/${id}/evm-snapshots`, {
        method: "POST", headers: apiHeaders(), body: JSON.stringify(body),
      });
      if (!r.ok) throw new Error(await r.text());
      return r.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["evm-snaps", id] });
      setShowSnapForm(false);
      setSnapForm({ periodLabel: "", periodDate: new Date().toISOString().slice(0, 10), plannedPct: "", earnedPct: "", actualCost: "", notes: "" });
      toast({ title: "EVM period logged" });
    },
    onError: () => toast({ title: "Error saving snapshot", variant: "destructive" }),
  });

  const submitSnap = useCallback(() => {
    if (!snapForm.periodLabel || !snapForm.periodDate || snapForm.plannedPct === "" || snapForm.earnedPct === "" || snapForm.actualCost === "") return;
    addSnapMut.mutate({
      periodLabel: snapForm.periodLabel,
      periodDate: snapForm.periodDate,
      plannedPct: Number(snapForm.plannedPct),
      earnedPct: Number(snapForm.earnedPct),
      actualCost: Number(snapForm.actualCost),
      notes: snapForm.notes,
    });
  }, [snapForm, addSnapMut]);

  const { data: project, isLoading } = useQuery({
    queryKey: [`/api/projects/${id}`],
    queryFn: async () => {
      try {
        const res = await fetch(`${API_BASE()}/api/projects/${id}`, { headers: apiHeaders() });
        if (!res.ok) throw new Error();
        const data = await res.json();
        // Tag live server data so downstream code (e.g. setActiveProject) can
        // distinguish it from the demo fallback below.
        return { ...data, __isDemo: false };
      } catch {
        const demo = DEMO_PROJECTS.find(p => String(p.id) === String(id)) || DEMO_PROJECTS[0];
        return { ...demo, __isDemo: true };
      }
    },
    enabled: !!id,
  });

  // Persist "active project" so the floating CalcPinButton on /calc/* pages
  // knows where to pin. Only set from LIVE server data — never from demo
  // fallback, or we'd silently pin to a fake project context.
  useEffectActive(() => {
    if (project?.id != null && project?.name && !project.__isDemo) {
      setActiveProject({ id: Number(project.id), name: String(project.name) });
    }
  }, [project?.id, project?.name, project?.__isDemo]);

  const { data: stats } = useQuery({
    queryKey: [`/api/projects/${id}/stats`],
    queryFn: async () => {
      try {
        const res = await fetch(`${API_BASE()}/api/projects/${id}/stats`);
        if (!res.ok) throw new Error();
        return await res.json();
      } catch {
        return null;
      }
    },
    enabled: !!id,
  });

  const updateMutation = useMutation({
    mutationFn: async (data: { name: string; address: string; clientName: string; status: string; overallCompletion: number }) => {
      const res = await fetch(`${API_BASE()}/api/projects/${id}`, {
        method: "PUT",
        headers: apiHeaders(),
        body: JSON.stringify(data),
      });
      if (!res.ok) throw new Error("Failed to update project");
      return res.json();
    },
    onSuccess: (updated) => {
      queryClient.setQueryData([`/api/projects/${id}`], updated);
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      setShowEdit(false);
      toast({ title: "Project updated", description: "Changes saved successfully." });
    },
    onError: () => {
      toast({ title: "Update failed", description: "Could not save changes.", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`${API_BASE()}/api/projects/${id}`, { method: "DELETE", headers: apiHeaders() });
      if (!res.ok) throw new Error("Delete failed");
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/projects"] });
      toast({ title: "Project deleted", description: "The project has been permanently removed." });
      setLocation("/dashboard");
    },
    onError: () => {
      toast({ title: "Delete failed", description: "Could not delete project.", variant: "destructive" });
    },
  });

  const openEdit = () => {
    if (!project) return;
    setEditForm({
      name: project.name ?? "",
      address: project.address ?? "",
      clientName: project.clientName ?? "",
      status: project.status ?? "active",
      overallCompletion: project.overallCompletion ?? 0,
    });
    setShowEdit(true);
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-40 bg-card rounded-2xl animate-pulse" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {[1, 2, 3].map(i => <div key={i} className="h-36 bg-card rounded-2xl animate-pulse" />)}
        </div>
      </div>
    );
  }

  if (!project) return null;

  const lastUpdate = project.lastUpdateDate ? new Date(project.lastUpdateDate).toLocaleDateString("en-AU", { day: "numeric", month: "long", year: "numeric" }) : "—";
  const isNuclear = /nuclear|radiation|marssim|decommission|nrc|doe|hot.?cell|smith.?east/i.test(`${project.name} ${project.address} ${project.clientName}`);

  const navCards = [
    {
      title: "Photo Library",
      desc: "360° panoramas, survey photos, and annotated site imagery.",
      path: `/projects/${id}/photos`,
      icon: <Camera className="w-6 h-6" />,
      color: "from-cyan-500/20 to-transparent",
      border: "hover:border-cyan-500/50",
      iconBg: "bg-cyan-500/10 text-cyan-400",
      stat: stats ? `${stats.totalPhotos.toLocaleString()} photos` : null,
    },
    {
      title: "Ask a Question",
      desc: "4-agent consensus on quantities, measurements, and site intelligence.",
      path: `/projects/${id}/ask`,
      icon: <MessageSquare className="w-6 h-6" />,
      color: "from-primary/20 to-transparent",
      border: "hover:border-primary/50",
      iconBg: "bg-primary/10 text-primary",
      stat: stats ? `${stats.answeredQuestions} answered` : null,
    },
    {
      title: "Measurements & BOQ",
      desc: "Progress tracking, Bill of Quantities comparison, and quantity variances.",
      path: `/projects/${id}/measurements`,
      icon: <BarChart2 className="w-6 h-6" />,
      color: "from-yellow-500/20 to-transparent",
      border: "hover:border-yellow-500/50",
      iconBg: "bg-yellow-500/10 text-yellow-400",
      stat: stats ? `${stats.totalMeasurements} measurements` : null,
    },
    {
      title: "Progress Claims",
      desc: "AI-assisted progress claim valuation with Sovereign 144 verification.",
      path: `/projects/${id}/claims`,
      icon: <DollarSign className="w-6 h-6" />,
      color: "from-violet-500/20 to-transparent",
      border: "hover:border-violet-500/50",
      iconBg: "bg-violet-500/10 text-violet-400",
      stat: null,
    },
    ...(isNuclear ? [{
      title: "MARSSIM Survey",
      desc: "Radiation survey sheets, smear logs, hot zone tracking, and FSS compliance.",
      path: `/projects/${id}/marssim`,
      icon: <Radiation className="w-6 h-6" />,
      color: "from-orange-500/20 to-transparent",
      border: "hover:border-orange-500/50",
      iconBg: "bg-orange-500/10 text-orange-400",
      stat: "C-14 · H-3",
    }] : []),
    {
      title: "Nuclear Air Monitoring",
      desc: "Raw iCAM workbook to daily calculation table to chart. Save exact originals with unapproved calculation drafts to private project history.",
      path: `/projects/${id}/air-monitoring?${new URLSearchParams({ projectName: project.name }).toString()}`,
      icon: <Activity className="w-6 h-6" />,
      color: "from-cyan-500/20 to-transparent",
      border: "hover:border-cyan-500/50",
      iconBg: "bg-cyan-500/10 text-cyan-300",
      stat: "Project draft · Unapproved",
    },
    {
      title: "Project Controls",
      desc: "EVM snapshots, Bill of Quantities, S-curve, and full change order log with DOE 413.3B materiality testing.",
      path: `/projects/${id}/controls`,
      icon: <TrendingUp className="w-6 h-6" />,
      color: "from-blue-500/20 to-transparent",
      border: "hover:border-blue-500/50",
      iconBg: "bg-blue-500/10 text-blue-400",
      stat: "EVM · BOQ · PCO Log",
    },
    {
      title: "Risk Register",
      desc: "Probability × impact matrix, RAG status, mitigation tracking, and trend indicators for upper management.",
      path: `/projects/${id}/risk`,
      icon: <ShieldAlert className="w-6 h-6" />,
      color: riskSummary.high > 0 ? "from-red-500/20 to-transparent" : riskSummary.medium > 0 ? "from-yellow-500/20 to-transparent" : "from-green-500/20 to-transparent",
      border: riskSummary.high > 0 ? "hover:border-red-500/50" : riskSummary.medium > 0 ? "hover:border-yellow-500/50" : "hover:border-green-500/50",
      iconBg: riskSummary.high > 0 ? "bg-red-500/10 text-red-400" : riskSummary.medium > 0 ? "bg-yellow-500/10 text-yellow-400" : "bg-green-500/10 text-green-400",
      stat: riskSummary.total > 0 ? `${riskSummary.high} HIGH · ${riskSummary.medium} MED` : "0 risks",
    },
    {
      title: "Project Timeline",
      desc: "Gantt swimlane view — progress claims, MARSSIM surveys, NCR events, and photo sessions on a time axis.",
      path: `/projects/${id}/timeline`,
      icon: <CalendarDays className="w-6 h-6" />,
      color: "from-teal-500/20 to-transparent",
      border: "hover:border-teal-500/50",
      iconBg: "bg-teal-500/10 text-teal-400",
      stat: null,
    },
    {
      title: "Calculation Report",
      desc: "Print-ready summary of all saved calculator sessions — DCGL, EVM, ALARA, Arc Flash, and more.",
      path: `/projects/${id}/report`,
      icon: <FileText className="w-6 h-6" />,
      color: "from-primary/10 to-transparent",
      border: "hover:border-primary/50",
      iconBg: "bg-primary/10 text-primary",
      stat: null,
    },
    {
      title: "Monthly PM Report",
      desc: "Full period package — EVM performance, PCO log, 3-week look-ahead, risk summary, and certification block. Print or export to PDF.",
      path: `/projects/${id}/monthly-report`,
      icon: <BarChart2 className="w-6 h-6" />,
      color: "from-emerald-500/20 to-transparent",
      border: "hover:border-emerald-500/50",
      iconBg: "bg-emerald-500/10 text-emerald-400",
      stat: "EVM · PCO · Risk · Look-Ahead",
    },
    {
      title: "Submittal Register",
      desc: "Track NRC packages, KDHE reports, engineering drawings, safety procedures, and QA records. Monitor approval status and overdue items.",
      path: `/projects/${id}/submittals`,
      icon: <FileText className="w-6 h-6" />,
      color: "from-violet-500/20 to-transparent",
      border: "hover:border-violet-500/50",
      iconBg: "bg-violet-500/10 text-violet-400",
      stat: "ISO 9001 · Appendix B",
    },
    {
      title: "RFI Log",
      desc: "Request for Information register — track questions to designers, NRC, KDHE, and other parties with response due dates and PCO linkage.",
      path: `/projects/${id}/rfi-log`,
      icon: <MessageSquare className="w-6 h-6" />,
      color: "from-sky-500/20 to-transparent",
      border: "hover:border-sky-500/50",
      iconBg: "bg-sky-500/10 text-sky-400",
      stat: "RFI · PCO Link · Response Tracking",
    },
    {
      title: "PQC Enclave",
      desc: "ML-KEM-768 + ML-DSA-65 key vault. Seal project IP, anchor photo chains, dispatch C2 commands, and push PQC-signed events to your active SIEM.",
      path: `/projects/${id}/enclave`,
      icon: <Shield className="w-6 h-6" />,
      color: "from-violet-500/20 to-transparent",
      border: "hover:border-violet-500/50",
      iconBg: "bg-violet-500/10 text-violet-400",
      stat: "FIPS 203 · 204 · CNSA 2.0",
    },
  ];

  const isDemo = project.clientName === "DEMO_PROJECT";

  return (
    <div className="space-y-8 animate-in fade-in duration-500">
      {/* ── Demo Mode Banner ────────────────────────────────────────── */}
      {isDemo && (
        <div className="flex items-center justify-between gap-4 px-5 py-3 rounded-xl bg-primary/5 border border-primary/20 text-sm">
          <div className="flex items-center gap-2.5 text-primary">
            <Brain className="w-4 h-4 shrink-0" />
            <span>
              <span className="font-semibold">You're exploring the Elk Creek demo.</span>
              <span className="text-muted-foreground ml-1.5">All 9 intelligence modules are live — this is exactly what your own project looks like.</span>
            </span>
          </div>
          <button
            onClick={() => setLocation("/dashboard")}
            className="shrink-0 text-xs font-semibold text-primary hover:text-primary/80 flex items-center gap-1 transition-colors"
          >
            Start my project
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── Hero Header ─────────────────────────────────────────────── */}
      <div className="glass-panel p-8 rounded-2xl border border-border relative overflow-hidden">
        <div className="absolute -right-20 -top-20 w-64 h-64 bg-primary/10 rounded-full blur-[80px]" />
        {isNuclear && <div className="absolute -left-10 -bottom-10 w-48 h-48 bg-orange-500/10 rounded-full blur-[60px]" />}

        <div className="flex flex-col md:flex-row md:items-start justify-between gap-6 relative z-10">
          <div className="flex-1 min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-3">
              <Badge className={`font-mono tracking-widest text-xs border ${STATUS_COLORS[project.status] || STATUS_COLORS.active}`}>
                {(project.status || "active").toUpperCase().replace("_", " ")}
              </Badge>
              {isNuclear && (
                <Badge className="bg-orange-500/10 text-orange-400 border-orange-500/20 font-mono text-xs">
                  <Radiation className="w-3 h-3 mr-1" /> NUCLEAR
                </Badge>
              )}
              <span className="text-xs text-muted-foreground font-mono">ID: {project.id}</span>
            </div>
            <h1 className="text-3xl md:text-4xl font-display font-bold text-foreground mb-3 truncate">{project.name}</h1>
            <div className="flex flex-wrap items-center gap-4 text-sm text-muted-foreground">
              {project.address && (
                <span className="flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-primary shrink-0" />
                  {project.address}
                </span>
              )}
              {project.clientName && project.clientName !== "DEMO_PROJECT" && (
                <span className="flex items-center gap-1.5">
                  <HardHat className="w-4 h-4 text-secondary shrink-0" />
                  {project.clientName}
                </span>
              )}
              <span className="flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-cyan-500 shrink-0" />
                Created {lastUpdate}
              </span>
            </div>
          </div>

          <div className="flex items-start gap-3 shrink-0">
            <div className="flex gap-3">
              <div className="p-4 bg-background/80 rounded-xl border border-border text-center min-w-[90px]">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Photos</p>
                <p className="text-2xl font-mono text-foreground font-bold">{(project.photoCount ?? 0).toLocaleString()}</p>
              </div>
              <div className="p-4 bg-background/80 rounded-xl border border-border text-center min-w-[90px]">
                <p className="text-xs text-muted-foreground uppercase tracking-wider mb-1">Complete</p>
                <p className="text-2xl font-mono text-primary font-bold">{project.overallCompletion ?? 0}%</p>
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <Button variant="outline" size="sm" onClick={openEdit} className="border-border hover:border-primary/50 hover:text-primary text-xs">
                <Pencil className="w-3.5 h-3.5 mr-1.5" /> Edit
              </Button>
              <Button variant="outline" size="sm" onClick={() => setShowDelete(true)} className="border-destructive/30 text-destructive hover:bg-destructive hover:text-white text-xs">
                <Trash2 className="w-3.5 h-3.5 mr-1.5" /> Delete
              </Button>
            </div>
          </div>
        </div>

        {/* Progress bar */}
        <div className="mt-6 relative z-10">
          <div className="flex justify-between text-xs text-muted-foreground mb-1.5">
            <span>Overall Completion</span>
            <span className="font-mono text-primary">{project.overallCompletion ?? 0}%</span>
          </div>
          <Progress value={project.overallCompletion ?? 0} className="h-1.5" />
        </div>
      </div>

      {/* ── Stats Row ───────────────────────────────────────────────── */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          {[
            { label: "Total Photos", value: stats.totalPhotos.toLocaleString(), icon: <Camera className="w-4 h-4 text-cyan-400" />, color: "text-cyan-400" },
            { label: "Measurements", value: stats.totalMeasurements.toLocaleString(), icon: <Activity className="w-4 h-4 text-primary" />, color: "text-primary" },
            { label: "Answered Q&A", value: stats.answeredQuestions.toLocaleString(), icon: <CheckCircle2 className="w-4 h-4 text-green-400" />, color: "text-green-400" },
            { label: "BOQ Items", value: stats.boqItems.toLocaleString(), icon: <FileText className="w-4 h-4 text-secondary" />, color: "text-secondary" },
          ].map(s => (
            <div key={s.label} className="p-4 bg-card border border-border rounded-xl flex items-center gap-3">
              <div className="p-2 bg-background/80 rounded-lg">{s.icon}</div>
              <div>
                <p className="text-xs text-muted-foreground">{s.label}</p>
                <p className={`text-xl font-mono font-bold ${s.color}`}>{s.value}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* ── Executive KPI Panel ──────────────────────────────────────── */}
      {(() => {
        const completion = project.overallCompletion ?? 0;
        const created = project.lastUpdateDate ? new Date(project.lastUpdateDate) : new Date(project.createdAt ?? Date.now());
        const now = new Date();
        const elapsed = Math.max(0, now.getTime() - created.getTime());
        const totalDays = 1095;
        const elapsedPct = Math.min(100, (elapsed / (totalDays * 86400000)) * 100);
        const spiProxy = elapsedPct > 0 ? (completion / elapsedPct) : 1;
        // Use real EVM snapshot SPI when available; fall back to time-elapsed proxy
        const spi = realSPI ?? spiProxy;
        const spiIsProxy = realSPI == null;
        const scheduleHealth = spi >= 1.05 ? "good" : spi >= 0.90 ? "warn" : "bad";
        const cpiHealth: "good"|"warn"|"bad" = realCPI == null ? "warn" : realCPI >= 1.05 ? "good" : realCPI >= 0.90 ? "warn" : "bad";
        const riskHealth = riskSummary.high > 0 ? "bad" : riskSummary.medium > 0 ? "warn" : "good";
        const kpis = [
          {
            label: "Schedule Index",
            value: spi.toFixed(2),
            sub: (scheduleHealth === "good" ? "Ahead of plan" : scheduleHealth === "warn" ? "On track" : "Behind plan")
              + (spiIsProxy ? " · est. 3-yr proxy" : ` · ${latestSnap?.periodLabel ?? ""}`),
            health: scheduleHealth,
            icon: scheduleHealth === "good" ? TrendingUp : scheduleHealth === "warn" ? Minus : TrendingDown,
          },
          {
            label: "Cost Index",
            value: realCPI != null ? realCPI.toFixed(2) : "—",
            sub: realCPI != null
              ? (realCPI >= 1.05 ? "Under budget" : realCPI >= 0.90 ? "Near target" : "Over budget") + ` · ${latestSnap?.periodLabel ?? ""}`
              : "Log a snapshot to enable",
            health: cpiHealth,
            icon: realCPI == null ? Minus : realCPI >= 1.0 ? TrendingUp : TrendingDown,
          },
          {
            label: "Risk Level",
            value: riskSummary.worstScore > 0 ? (riskSummary.worstScore >= 15 ? "HIGH" : riskSummary.worstScore >= 5 ? "MEDIUM" : "LOW") : "—",
            sub: riskSummary.total > 0 ? `${riskSummary.high} high · ${riskSummary.medium} medium · ${riskSummary.total} total` : "No risks logged",
            health: riskHealth,
            icon: ShieldAlert,
          },
          {
            label: "Completion",
            value: `${completion}%`,
            sub: "Overall work complete",
            health: completion >= 80 ? "good" : completion >= 40 ? "warn" : "bad" as "good"|"warn"|"bad",
            icon: completion >= 80 ? CheckCircle2 : Activity,
          },
          {
            label: "Project Status",
            value: (project.status ?? "active").replace("_"," ").toUpperCase(),
            sub: "Current phase",
            health: project.status === "active" ? "good" : project.status === "on_hold" ? "bad" : "warn" as "good"|"warn"|"bad",
            icon: Building2,
          },
        ];
        const healthCls: Record<string, { border: string; bg: string; text: string; dot: string }> = {
          good: { border: "border-green-500/20", bg: "bg-green-500/5", text: "text-green-400", dot: "bg-green-400" },
          warn: { border: "border-yellow-500/20", bg: "bg-yellow-500/5", text: "text-yellow-400", dot: "bg-yellow-400" },
          bad:  { border: "border-red-500/20",   bg: "bg-red-500/5",   text: "text-red-400",   dot: "bg-red-400"   },
        };
        return (
          <div>
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Executive KPIs</span>
              <div className="flex-1 h-px bg-border/40" />
              {spiIsProxy && (
                <span className="text-[9px] font-mono text-yellow-500/70 bg-yellow-500/10 border border-yellow-500/20 px-1.5 py-0.5 rounded">
                  SPI proxy · log data for real CPI/SPI
                </span>
              )}
              <button
                onClick={() => setShowSnapForm(s => !s)}
                className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-primary transition-colors px-2 py-1 rounded hover:bg-primary/5 border border-transparent hover:border-primary/20"
              >
                <Plus className="w-3 h-3" /> Log EVM Period
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              {kpis.map(kpi => {
                const c = healthCls[kpi.health];
                const KIcon = kpi.icon;
                return (
                  <div key={kpi.label} className={`p-4 rounded-xl border ${c.border} ${c.bg} flex flex-col gap-2`}>
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{kpi.label}</span>
                      <KIcon className={`w-3.5 h-3.5 ${c.text}`} />
                    </div>
                    <p className={`text-xl font-mono font-black ${c.text}`}>{kpi.value}</p>
                    <p className="text-[10px] text-muted-foreground leading-tight">{kpi.sub}</p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* ── Log EVM Period Form ───────────────────────────────────────── */}
      {showSnapForm && (
        <div className="glass-panel rounded-2xl border border-primary/20 bg-primary/5 p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm font-mono font-bold text-primary uppercase tracking-wider">Log EVM Period</p>
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Earned value data for this period — drives real SPI &amp; CPI on the KPI strip
              </p>
            </div>
            <button onClick={() => setShowSnapForm(false)} className="text-muted-foreground hover:text-foreground transition-colors p-1">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Period Label</Label>
              <Input value={snapForm.periodLabel} onChange={e => setSnapForm(f => ({ ...f, periodLabel: e.target.value }))}
                placeholder="e.g. Week 18 / Q2-2026" className="h-8 text-xs bg-background/60 border-border" autoFocus />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Period Date</Label>
              <Input type="date" value={snapForm.periodDate} onChange={e => setSnapForm(f => ({ ...f, periodDate: e.target.value }))}
                className="h-8 text-xs bg-background/60 border-border" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Planned % (BCWS)</Label>
              <Input type="number" min={0} max={100} value={snapForm.plannedPct} onChange={e => setSnapForm(f => ({ ...f, plannedPct: e.target.value }))}
                placeholder="0 – 100" className="h-8 text-xs bg-background/60 border-border" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Earned % (BCWP)</Label>
              <Input type="number" min={0} max={100} value={snapForm.earnedPct} onChange={e => setSnapForm(f => ({ ...f, earnedPct: e.target.value }))}
                placeholder="0 – 100" className="h-8 text-xs bg-background/60 border-border" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Actual Cost (ACWP, $)</Label>
              <Input type="number" min={0} value={snapForm.actualCost} onChange={e => setSnapForm(f => ({ ...f, actualCost: e.target.value }))}
                placeholder="e.g. 125000" className="h-8 text-xs bg-background/60 border-border" />
            </div>
            <div className="space-y-1">
              <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Notes (optional)</Label>
              <Input value={snapForm.notes} onChange={e => setSnapForm(f => ({ ...f, notes: e.target.value }))}
                placeholder="e.g. Partial ROB included" className="h-8 text-xs bg-background/60 border-border" />
            </div>
          </div>
          <div className="flex items-center justify-between pt-1 border-t border-border/20">
            <p className="text-[10px] text-muted-foreground">
              {snaps.length > 0 ? `${snaps.length} period${snaps.length !== 1 ? "s" : ""} logged · Full S-curve in Project Controls` : "First snapshot — KPI strip will show real SPI & CPI immediately"}
            </p>
            <div className="flex gap-2">
              <Button size="sm" variant="ghost" onClick={() => setShowSnapForm(false)} className="h-7 text-xs">Cancel</Button>
              <Button size="sm" onClick={submitSnap}
                disabled={!snapForm.periodLabel || !snapForm.periodDate || snapForm.plannedPct === "" || snapForm.earnedPct === "" || snapForm.actualCost === "" || addSnapMut.isPending}
                className="h-7 text-xs gap-1.5">
                <Save className="w-3 h-3" />
                {addSnapMut.isPending ? "Saving…" : "Log Period"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ── EVM S-Curve + Completion Forecast ───────────────────────── */}
      <SCurvePanel projectId={id} />
      <ForecastPanel projectId={id} />

      {/* ── Per-project Schedule Intelligence — drop XER, ask questions ── */}
      <ProjectScheduleCard projectId={id!} projectName={project?.name ?? ""} />

      {/* ── Navigation Cards ─────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-muted-foreground/70">Project Modules</h2>
            <p className="text-[10px] text-muted-foreground/50 font-mono mt-0.5">{navCards.length} intelligence surfaces — click any module to open</p>
          </div>
          <span className="text-[9px] font-mono uppercase tracking-widest border border-primary/30 bg-primary/8 text-primary px-2 py-1 rounded-full">
            GUARDIAN POSSE™
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {navCards.map(card => {
            // Extract accent color from iconBg (e.g. "bg-cyan-500/10 text-cyan-400" → accent class)
            const accentText = card.iconBg.split(" ").find(c => c.startsWith("text-")) ?? "text-primary";
            const accentBorder = card.border.replace("hover:border-", "border-").replace("/50", "/25");
            return (
              <button
                key={card.title}
                type="button"
                onClick={() => setLocation(card.path)}
                className={`group text-left w-full cursor-pointer rounded-xl border ${accentBorder} bg-card/60 backdrop-blur-sm hover:bg-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-lg relative overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/40`}
              >
                {/* Top accent stripe */}
                <div className={`absolute top-0 left-0 right-0 h-[2px] bg-gradient-to-r ${card.color.replace("from-", "from-").replace("to-transparent", "to-transparent")} opacity-60 group-hover:opacity-100 transition-opacity`} />

                <div className="p-5">
                  {/* Icon row */}
                  <div className="flex items-start justify-between mb-3">
                    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${card.iconBg} border border-current/10`}>
                      <span className="scale-[0.8]">{card.icon}</span>
                    </div>
                    {card.stat && (
                      <span className={`text-[9px] font-mono font-bold px-2 py-0.5 rounded-full border border-current/20 ${accentText} bg-current/5 uppercase tracking-wider`}>
                        {card.stat}
                      </span>
                    )}
                  </div>

                  {/* Title + desc */}
                  <div className="mb-3">
                    <div className={`text-[10px] font-mono uppercase tracking-[0.15em] mb-1 ${accentText} opacity-80 group-hover:opacity-100 transition-opacity`}>
                      {card.title}
                    </div>
                    <p className="text-xs text-muted-foreground/70 leading-relaxed line-clamp-2">
                      {card.desc}
                    </p>
                  </div>

                  {/* Footer row */}
                  <div className="flex items-center justify-between pt-2 border-t border-border/30">
                    <span className={`text-[9px] font-mono ${accentText} opacity-40 group-hover:opacity-80 transition-opacity`}>
                      OPEN MODULE
                    </span>
                    <ArrowRight className={`w-3.5 h-3.5 ${accentText} opacity-40 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all duration-200`} />
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ── Change Log · PCO Summary ─────────────────────────────────── */}
      <div className="glass-panel rounded-2xl border border-border p-6">
        <ChangeLogSummaryPanel projectId={id!} />
      </div>

      {/* ── EVM Bridge — live from Kojie Tools EVM Calculator ────────── */}
      <EVMBridgePanel projectId={id!} />

      {/* ── 3-Week Look-Ahead ─────────────────────────────────────────── */}
      <LookAheadPanel projectId={id!} />

      {/* ── Domain Ontology — typed knowledge layer over the 274 calcs ── */}
      <section className="space-y-3" aria-labelledby="domain-ontology-heading">
        <header className="flex items-baseline justify-between gap-3 flex-wrap pt-2">
          <div>
            <h2
              id="domain-ontology-heading"
              className="text-xl font-display font-bold text-foreground"
            >
              Domain Ontology
            </h2>
            <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl mt-1">
              The typed knowledge layer over the 274 mirrored calculators —
              pins, lifecycle phases, workflow kits, and field-readiness all
              resolve against the same project ontology.
            </p>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70 shrink-0">
            Pins · Phases · Kits · Field
          </span>
        </header>
        <PinnedCalculatorsCard projectId={id!} />
        <PhaseRelevantCard projectId={id!} />
        <WorkflowKitsCard projectId={id!} />
        <FieldModeCard />
      </section>

      <KojieToolsPanel projectId={id!} projectName={project?.name ?? ""} />

      {/* ── Saved Calculations ────────────────────────────────────────── */}
      <SavedCalculations projectId={id!} projectName={project?.name ?? ""} />

      {/* ── Guardian AI Watchdog ──────────────────────────────────────── */}
      <WatchdogPanel projectId={id!} />

      {/* ── Kojie Triad Intelligence (Pro) ───────────────────────────── */}
      <TriadPanel projectId={parseInt(id!)} />

      {/* ── Edit Modal ───────────────────────────────────────────────── */}
      <Dialog open={showEdit} onOpenChange={v => { if (!v) setShowEdit(false); }}>
        <DialogContent className="bg-card border-border max-w-md">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">Edit Project</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Project Name</Label>
              <Input value={editForm.name} onChange={e => setEditForm(p => ({ ...p, name: e.target.value }))} placeholder="e.g. Elk Creek Generating Station Decommission" className="bg-background/50" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Site Address</Label>
              <Input value={editForm.address} onChange={e => setEditForm(p => ({ ...p, address: e.target.value }))} placeholder="e.g. 1 Elk Creek Plant Road, Burlington, KS 66839" className="bg-background/50" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Client / Organization</Label>
              <Input value={editForm.clientName} onChange={e => setEditForm(p => ({ ...p, clientName: e.target.value }))} placeholder="e.g. Wolf Creek Operating Corporation" className="bg-background/50" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Status</Label>
              <Select value={editForm.status} onValueChange={v => setEditForm(p => ({ ...p, status: v }))}>
                <SelectTrigger className="bg-background/50"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="planning">Planning</SelectItem>
                  <SelectItem value="on_hold">On Hold</SelectItem>
                  <SelectItem value="completed">Completed</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Overall Completion</Label>
                <span className="text-sm font-mono font-bold text-primary">{editForm.overallCompletion}%</span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={1}
                  value={editForm.overallCompletion}
                  onChange={e => setEditForm(p => ({ ...p, overallCompletion: Number(e.target.value) }))}
                  className="flex-1 h-2 rounded-full appearance-none cursor-pointer bg-background/80 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:cursor-pointer"
                  style={{ accentColor: "#00ffc8" }}
                />
                <Input
                  type="number"
                  min={0}
                  max={100}
                  value={editForm.overallCompletion}
                  onChange={e => setEditForm(p => ({ ...p, overallCompletion: Math.max(0, Math.min(100, Number(e.target.value))) }))}
                  className="w-16 text-center text-xs bg-background/50 font-mono"
                />
              </div>
              <p className="text-[10px] text-muted-foreground">Manual override. Auto-computed from BOQ line items if set to 0%.</p>
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowEdit(false)} className="border-border text-xs">Cancel</Button>
            <Button onClick={() => updateMutation.mutate(editForm)} disabled={updateMutation.isPending || !editForm.name.trim()} className="bg-primary text-primary-foreground text-xs">
              {updateMutation.isPending ? "Saving…" : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Delete Confirm Modal ─────────────────────────────────────── */}
      <Dialog open={showDelete} onOpenChange={v => { if (!v) setShowDelete(false); }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 font-display text-xl text-destructive">
              <AlertTriangle className="w-5 h-5" /> Delete Project
            </DialogTitle>
          </DialogHeader>
          <div className="py-3">
            <p className="text-sm text-muted-foreground leading-relaxed">
              Permanently delete <span className="font-bold text-foreground">"{project.name}"</span>? All project data, photos, measurements, MARSSIM survey records, and progress claims will be removed. This cannot be undone.
            </p>
            {isNuclear && (
              <div className="mt-3 flex items-start gap-2 p-3 rounded-lg bg-orange-500/5 border border-orange-500/20">
                <Radiation className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                <p className="text-xs text-orange-400">This is a nuclear/radiation project. Ensure all regulatory records are archived before deletion.</p>
              </div>
            )}
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowDelete(false)} className="border-border text-xs">Cancel</Button>
            <Button onClick={() => deleteMutation.mutate()} disabled={deleteMutation.isPending} className="bg-destructive text-destructive-foreground text-xs">
              {deleteMutation.isPending ? "Deleting…" : "Yes, Delete Permanently"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
