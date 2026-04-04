import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays, AlertTriangle, FileText, Camera, BarChart3,
  X, CheckCircle2, Clock, AlertCircle, Plus, Edit2, Trash2,
  Layers, ChevronRight, Loader2,
  Activity, Flag, Target,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { getApiBase, apiHeaders } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";

const API_BASE = getApiBase();

interface TimelineData {
  project: { id: number; name: string; status: string; overallCompletion: number; createdAt: string; };
  claims: { id: number; claimNumber: number; periodStart: string; periodEnd: string; totalValue: number; status: string; }[];
  ncr: { id: number; unitName: string; breachType: string; exceedanceFactor: number; status: string; createdAt: string; resolvedAt: string | null; }[];
  surveys: { id: number; surveyName: string; surveyType: string; status: string; totalSurveyUnits: number; passingUnits: number; failingUnits: number; createdAt: string; updatedAt: string; }[];
  units: { id: number; unitName: string; classification: string; status: string; createdAt: string; }[];
  photoSets: { id: number; captureDate: string; floor: string | null; area: string | null; photoCount: number; building: string | null; }[];
}

interface Phase {
  id: string;
  projectId: number;
  phaseName: string;
  phaseType: string;
  color: string;
  plannedStart: string;
  plannedEnd: string;
  actualStart?: string | null;
  actualEnd?: string | null;
  completionPct: number;
  owner: string;
  description: string;
  sortOrder: number;
}

interface Project { id: number; name: string; status: string; overallCompletion: number; }

type DetailItem =
  | { type: "claim"; data: TimelineData["claims"][0] }
  | { type: "ncr"; data: TimelineData["ncr"][0] }
  | { type: "survey"; data: TimelineData["surveys"][0] }
  | { type: "unit"; data: TimelineData["units"][0] }
  | { type: "photo"; data: TimelineData["photoSets"][0] }
  | { type: "phase"; data: Phase };

const CLAIM_COLOURS: Record<string, string> = {
  approved: "#00ffc8", submitted: "#d4a843", draft: "#6b7280", rejected: "#ef4444",
};

const PHASE_TYPE_LABELS: Record<string, string> = {
  characterization: "Characterization",
  regulatory: "Regulatory",
  decontamination: "Decontamination",
  fss: "Final Status Survey",
  license_termination: "License Termination",
  custom: "Custom",
};
const PHASE_COLORS = ["#8b5cf6", "#f59e0b", "#ef4444", "#00ffc8", "#f97316", "#10b981", "#60a5fa", "#e879f9"];

const EMPTY_PHASE: Omit<Phase, "id" | "projectId"> = {
  phaseName: "", phaseType: "custom", color: "#f97316",
  plannedStart: "", plannedEnd: "", actualStart: null, actualEnd: null,
  completionPct: 0, owner: "", description: "", sortOrder: 0,
};

function fmt(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}
function addMonths(date: Date, n: number) {
  const d = new Date(date); d.setMonth(d.getMonth() + n); return d;
}
function startOfMonth(date: Date) { return new Date(date.getFullYear(), date.getMonth(), 1); }
function monthsInRange(start: Date, end: Date): Date[] {
  const months: Date[] = []; let cur = startOfMonth(start);
  while (cur <= end) { months.push(new Date(cur)); cur = addMonths(cur, 1); }
  return months;
}
function pct(date: Date | string, rangeStart: Date, totalDays: number): number {
  const d = typeof date === "string" ? new Date(date) : date;
  return Math.max(0, Math.min(100, ((d.getTime() - rangeStart.getTime()) / (totalDays * 86400000)) * 100));
}
function daysBetween(a: string | Date, b: string | Date) {
  const da = typeof a === "string" ? new Date(a) : a;
  const db = typeof b === "string" ? new Date(b) : b;
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}
function fmtDur(days: number) {
  if (days >= 365) return `${(days / 365).toFixed(1)}y`;
  if (days >= 30) return `${Math.round(days / 30)}mo`;
  return `${days}d`;
}

const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export default function ProjectTimeline() {
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [detail, setDetail] = useState<DetailItem | null>(null);
  const [showPhaseModal, setShowPhaseModal] = useState(false);
  const [editingPhaseId, setEditingPhaseId] = useState<string | null>(null);
  const [phaseForm, setPhaseForm] = useState<Omit<Phase, "id" | "projectId">>(EMPTY_PHASE);
  const [showDeletePhaseId, setShowDeletePhaseId] = useState<string | null>(null);
  const { toast } = useToast();
  const qc = useQueryClient();

  const { data: projects } = useQuery<Project[]>({
    queryKey: ["projects-list"],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to load projects");
      return res.json();
    },
  });

  const activeProjectId = selectedProjectId ?? projects?.[0]?.id ?? null;

  const { data: timeline, isLoading } = useQuery<TimelineData>({
    queryKey: ["timeline", activeProjectId],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects/${activeProjectId}/timeline`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to load timeline");
      return res.json();
    },
    enabled: !!activeProjectId,
  });

  const { data: phases = [] } = useQuery<Phase[]>({
    queryKey: ["phases", activeProjectId],
    queryFn: async () => {
      const res = await fetch(`${API_BASE}/api/projects/${activeProjectId}/phases`, { headers: apiHeaders() });
      if (!res.ok) throw new Error("Failed to load phases");
      return res.json();
    },
    enabled: !!activeProjectId,
  });

  const createPhase = useMutation({
    mutationFn: (body: object) =>
      fetch(`${API_BASE}/api/projects/${activeProjectId}/phases`, {
        method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() }, body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["phases", activeProjectId] }); toast({ title: "Phase added" }); setShowPhaseModal(false); },
  });

  const updatePhase = useMutation({
    mutationFn: ({ id, body }: { id: string; body: object }) =>
      fetch(`${API_BASE}/api/projects/${activeProjectId}/phases/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", ...apiHeaders() }, body: JSON.stringify(body),
      }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["phases", activeProjectId] }); toast({ title: "Phase updated" }); setShowPhaseModal(false); },
  });

  const deletePhase = useMutation({
    mutationFn: (id: string) =>
      fetch(`${API_BASE}/api/projects/${activeProjectId}/phases/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["phases", activeProjectId] }); setShowDeletePhaseId(null); toast({ title: "Phase removed" }); },
  });

  const loadTemplate = useMutation({
    mutationFn: () =>
      fetch(`${API_BASE}/api/projects/${activeProjectId}/phases/load-template`, {
        method: "POST", headers: { "Content-Type": "application/json", ...apiHeaders() },
        body: JSON.stringify({ startDate: timeline?.project.createdAt ?? new Date().toISOString() }),
      }).then(r => r.json()),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["phases", activeProjectId] }); toast({ title: "NRC D&D template phases loaded" }); },
  });

  const openAddPhase = () => { setPhaseForm(EMPTY_PHASE); setEditingPhaseId(null); setShowPhaseModal(true); };
  const openEditPhase = (p: Phase) => {
    setPhaseForm({ phaseName: p.phaseName, phaseType: p.phaseType, color: p.color,
      plannedStart: p.plannedStart, plannedEnd: p.plannedEnd,
      actualStart: p.actualStart ?? null, actualEnd: p.actualEnd ?? null,
      completionPct: p.completionPct, owner: p.owner, description: p.description, sortOrder: p.sortOrder });
    setEditingPhaseId(p.id); setShowPhaseModal(true);
  };
  const savePhase = () => {
    if (!phaseForm.phaseName.trim() || !phaseForm.plannedStart || !phaseForm.plannedEnd) return;
    if (editingPhaseId) updatePhase.mutate({ id: editingPhaseId, body: phaseForm });
    else createPhase.mutate(phaseForm);
  };

  const { rangeStart, rangeEnd, totalDays, months, todayPct } = useMemo(() => {
    if (!timeline && phases.length === 0) return { rangeStart: new Date(), rangeEnd: new Date(), totalDays: 1, months: [], todayPct: 50 };

    const today = new Date();
    const projectStart = timeline ? new Date(timeline.project.createdAt) : today;

    const allDates: Date[] = [projectStart, today];
    if (timeline) {
      allDates.push(
        ...timeline.claims.flatMap(c => [new Date(c.periodStart), new Date(c.periodEnd)]),
        ...timeline.ncr.map(n => new Date(n.createdAt)),
        ...timeline.surveys.map(s => new Date(s.createdAt)),
        ...timeline.units.map(u => new Date(u.createdAt)),
        ...timeline.photoSets.map(p => new Date(p.captureDate)),
      );
    }
    phases.forEach(p => {
      allDates.push(new Date(p.plannedStart), new Date(p.plannedEnd));
      if (p.actualStart) allDates.push(new Date(p.actualStart));
      if (p.actualEnd) allDates.push(new Date(p.actualEnd));
    });

    const valid = allDates.filter(d => !isNaN(d.getTime()));
    const earliest = valid.length > 0 ? new Date(Math.min(...valid.map(d => d.getTime()))) : projectStart;
    const latest = valid.length > 0 ? new Date(Math.max(...valid.map(d => d.getTime()))) : today;

    const rangeStart = startOfMonth(addMonths(earliest, -1));
    const rangeEnd = startOfMonth(addMonths(latest, 4));
    rangeEnd.setMonth(rangeEnd.getMonth() + 1);

    const totalDays = Math.max(1, (rangeEnd.getTime() - rangeStart.getTime()) / 86400000);
    const months = monthsInRange(rangeStart, rangeEnd);
    const todayPct = pct(today, rangeStart, totalDays);

    return { rangeStart, rangeEnd, totalDays, months, todayPct };
  }, [timeline, phases]);

  // Summary metrics
  const metrics = useMemo(() => {
    if (!timeline) return null;
    const today = new Date();
    const start = new Date(timeline.project.createdAt);
    const elapsed = daysBetween(start, today);

    const lastPhase = phases.length > 0 ? phases.reduce((a, b) =>
      new Date(a.plannedEnd) > new Date(b.plannedEnd) ? a : b) : null;
    const remaining = lastPhase ? daysBetween(today, lastPhase.plannedEnd) : null;
    const avgCompletion = phases.length > 0 ? Math.round(phases.reduce((s, p) => s + p.completionPct, 0) / phases.length) : timeline.project.overallCompletion;
    const openNcr = timeline.ncr.filter(n => n.status === "open" || n.status === "acknowledged").length;
    const totalClaimValue = timeline.claims.reduce((s, c) => s + c.totalValue, 0);

    return { elapsed, remaining, avgCompletion, openNcr, totalClaimValue, phaseCount: phases.length };
  }, [timeline, phases]);

  return (
    <div className="flex flex-col h-full min-h-0 p-5 gap-4">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground tracking-tight flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-primary" />
            Project Timeline
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            D&amp;D phase Gantt · progress claims · surveys · NCR events · photo sessions
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {activeProjectId && (
            <>
              <Button variant="outline" size="sm" onClick={() => loadTemplate.mutate()} disabled={loadTemplate.isPending}
                className="text-xs border-border text-muted-foreground hover:text-foreground gap-1.5">
                {loadTemplate.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Flag className="w-3 h-3" />}
                NRC Template
              </Button>
              <Button size="sm" onClick={openAddPhase} className="bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 text-xs">
                <Plus className="w-3.5 h-3.5" /> Add Phase
              </Button>
            </>
          )}
          <select
            className="bg-card border border-border text-foreground text-sm rounded-lg px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-primary"
            value={activeProjectId ?? ""}
            onChange={e => { setSelectedProjectId(Number(e.target.value)); setDetail(null); }}
          >
            {projects?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>
      </div>

      {/* Summary strip */}
      {metrics && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 shrink-0">
          {[
            { icon: <Activity className="w-3.5 h-3.5 text-primary" />, label: "Elapsed", value: fmtDur(metrics.elapsed), cls: "text-foreground" },
            { icon: <Target className="w-3.5 h-3.5 text-teal-400" />, label: "Remaining", value: metrics.remaining !== null ? (metrics.remaining < 0 ? "PAST DUE" : fmtDur(metrics.remaining)) : "—", cls: metrics.remaining !== null && metrics.remaining < 0 ? "text-red-400" : "text-teal-400" },
            { icon: <BarChart3 className="w-3.5 h-3.5 text-primary" />, label: "Phase Progress", value: `${metrics.avgCompletion}%`, cls: "text-primary" },
            { icon: <AlertTriangle className="w-3.5 h-3.5 text-orange-400" />, label: "Open NCR", value: metrics.openNcr, cls: metrics.openNcr > 0 ? "text-orange-400" : "text-muted-foreground" },
            { icon: <FileText className="w-3.5 h-3.5 text-[#d4a843]" />, label: "Claimed Value", value: metrics.totalClaimValue > 0 ? fmt(metrics.totalClaimValue) : "—", cls: "text-[#d4a843]" },
          ].map(tile => (
            <div key={tile.label} className="bg-card border border-border rounded-xl px-3 py-2.5 flex items-center gap-2.5">
              {tile.icon}
              <div>
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{tile.label}</p>
                <p className={`text-sm font-mono font-bold leading-tight ${tile.cls}`}>{tile.value}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      {isLoading && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm gap-2">
          <Loader2 className="w-4 h-4 animate-spin" /> Loading timeline…
        </div>
      )}

      {!isLoading && (timeline || phases.length > 0) && (
        <div className="flex gap-4 flex-1 min-h-0">
          {/* Gantt area */}
          <div className="flex-1 min-w-0 overflow-x-auto rounded-xl border border-border bg-card">
            <div style={{ minWidth: 960 }}>

              {/* Project header row */}
              {timeline && (
                <div className="flex items-center gap-3 px-4 py-2.5 border-b border-border/60 bg-muted/30">
                  <BarChart3 className="w-4 h-4 text-primary shrink-0" />
                  <span className="font-semibold text-sm text-foreground truncate">{timeline.project.name}</span>
                  <div className="ml-auto flex items-center gap-3">
                    {/* Overall progress bar */}
                    <div className="flex items-center gap-2 w-32">
                      <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
                        <div className="h-full bg-primary/70 rounded-full transition-all" style={{ width: `${timeline.project.overallCompletion}%` }} />
                      </div>
                    </div>
                    <span className={cn("text-xs px-2 py-0.5 rounded-full font-mono",
                      timeline.project.status === "active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground")}>
                      {timeline.project.overallCompletion}% complete
                    </span>
                  </div>
                </div>
              )}

              {/* Month ruler */}
              <div className="flex border-b border-border/40 bg-muted/10 relative" style={{ height: 30 }}>
                <div className="w-48 shrink-0 border-r border-border/40 flex items-center px-3">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Lane</span>
                </div>
                <div className="flex-1 relative overflow-hidden">
                  {months.map((m, i) => {
                    const leftPct = pct(m, rangeStart, totalDays);
                    const isJan = m.getMonth() === 0;
                    return (
                      <div key={i} className="absolute top-0 bottom-0 flex items-center" style={{ left: `${leftPct}%` }}>
                        <div className="h-full border-l border-border/30" />
                        <span className={cn("absolute top-1 left-1 text-[10px] font-mono whitespace-nowrap",
                          isJan ? "text-primary font-bold" : "text-muted-foreground")}>
                          {isJan ? `${m.getFullYear()}` : MONTH_LABELS[m.getMonth()]}
                        </span>
                      </div>
                    );
                  })}
                  <div className="absolute top-0 bottom-0 flex items-end pb-1" style={{ left: `${todayPct}%`, zIndex: 10 }}>
                    <span className="text-[9px] font-bold text-primary ml-1 whitespace-nowrap">TODAY</span>
                  </div>
                </div>
              </div>

              {/* SWIMLANE: D&D Phases */}
              {phases.length > 0 && (
                <SwimLane
                  label={`D&D Phases (${phases.length})`}
                  icon={<Layers className="w-3.5 h-3.5 text-primary" />}
                  accent="#f97316"
                  empty={false} emptyMsg="" todayPct={todayPct} months={months}
                  rangeStart={rangeStart} totalDays={totalDays}
                  height={72}
                >
                  {phases.map((ph, idx) => {
                    const planLeft = pct(ph.plannedStart, rangeStart, totalDays);
                    const planRight = pct(ph.plannedEnd, rangeStart, totalDays);
                    const planW = Math.max(0.5, planRight - planLeft);
                    const hasActual = !!ph.actualStart;
                    const actLeft = hasActual ? pct(ph.actualStart!, rangeStart, totalDays) : planLeft;
                    const actRight = hasActual && ph.actualEnd ? pct(ph.actualEnd, rangeStart, totalDays) : hasActual ? todayPct : null;
                    const actW = actRight !== null ? Math.max(0.5, actRight - actLeft) : null;
                    const plannedDays = daysBetween(ph.plannedStart, ph.plannedEnd);
                    const yTop = idx % 2 === 0 ? 6 : 36;
                    return (
                      <g key={ph.id}>
                        {/* Planned bar */}
                        <button
                          className="absolute rounded cursor-pointer hover:brightness-110 transition-all group/ph"
                          style={{
                            left: `${planLeft}%`, width: `${planW}%`, height: 24, top: yTop,
                            backgroundColor: ph.color + "22", border: `1.5px dashed ${ph.color}80`,
                          }}
                          onClick={() => setDetail({ type: "phase", data: ph })}
                          title={`${ph.phaseName} — Planned: ${ph.plannedStart} → ${ph.plannedEnd} (${fmtDur(plannedDays)})`}
                        >
                          <div className="absolute inset-0 flex items-center px-2 overflow-hidden">
                            <span className="text-[10px] font-mono truncate" style={{ color: ph.color }}>{ph.phaseName}</span>
                          </div>
                          {/* Completion fill */}
                          {ph.completionPct > 0 && (
                            <div className="absolute left-0 top-0 bottom-0 rounded" style={{
                              width: `${ph.completionPct}%`, backgroundColor: ph.color + "44",
                            }} />
                          )}
                        </button>
                        {/* Actual bar */}
                        {actW !== null && (
                          <button
                            className="absolute rounded cursor-pointer hover:brightness-110 transition-all"
                            style={{
                              left: `${actLeft}%`, width: `${actW}%`, height: 8, top: yTop + 26,
                              backgroundColor: ph.color, borderRadius: 2,
                            }}
                            onClick={() => setDetail({ type: "phase", data: ph })}
                            title={`Actual: ${ph.actualStart}${ph.actualEnd ? ` → ${ph.actualEnd}` : " → ongoing"}`}
                          />
                        )}
                        {/* Completion % badge */}
                        {ph.completionPct > 0 && ph.completionPct < 100 && (
                          <div className="absolute text-[9px] font-mono font-bold"
                            style={{ left: `${planLeft + planW * (ph.completionPct / 100)}%`, top: yTop - 2, color: ph.color, transform: "translateX(-50%)" }}>
                            {ph.completionPct}%
                          </div>
                        )}
                        {ph.completionPct === 100 && (
                          <div className="absolute" style={{ left: `${planLeft + planW - 1}%`, top: yTop, color: "#10b981" }}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </div>
                        )}
                      </g>
                    );
                  })}
                </SwimLane>
              )}

              {!phases.length && (
                <SwimLane
                  label="D&D Phases"
                  icon={<Layers className="w-3.5 h-3.5 text-primary/50" />}
                  accent="#f97316" empty emptyMsg="No phases — Add Phase or load NRC Template"
                  todayPct={todayPct} months={months} rangeStart={rangeStart} totalDays={totalDays}
                />
              )}

              {/* SWIMLANE: Progress Claims */}
              {timeline && (
                <SwimLane
                  label="Progress Claims"
                  icon={<FileText className="w-3.5 h-3.5 text-[#d4a843]" />}
                  accent="#d4a843"
                  empty={timeline.claims.length === 0} emptyMsg="No claims recorded"
                  todayPct={todayPct} months={months} rangeStart={rangeStart} totalDays={totalDays}
                >
                  {timeline.claims.map(c => {
                    const left = pct(c.periodStart, rangeStart, totalDays);
                    const right = pct(c.periodEnd, rangeStart, totalDays);
                    const width = Math.max(0.5, right - left);
                    const colour = CLAIM_COLOURS[c.status] ?? "#6b7280";
                    const dur = daysBetween(c.periodStart, c.periodEnd);
                    return (
                      <button
                        key={c.id}
                        className="absolute top-1/2 -translate-y-1/2 rounded cursor-pointer hover:brightness-110 transition-all"
                        style={{ left: `${left}%`, width: `${width}%`, height: 28, backgroundColor: colour + "33", border: `1.5px solid ${colour}` }}
                        onClick={() => setDetail({ type: "claim", data: c })}
                        title={`Claim ${c.claimNumber} — ${c.status} · ${fmtDur(dur)}`}
                      >
                        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold truncate px-1" style={{ color: colour }}>
                          C{c.claimNumber}
                        </span>
                      </button>
                    );
                  })}
                </SwimLane>
              )}

              {/* SWIMLANE: MARSSIM Surveys */}
              {timeline && timeline.surveys.length > 0 && (
                <SwimLane
                  label="MARSSIM Surveys"
                  icon={<BarChart3 className="w-3.5 h-3.5 text-primary" />}
                  accent="#00ffc8" empty={false} emptyMsg=""
                  todayPct={todayPct} months={months} rangeStart={rangeStart} totalDays={totalDays}
                >
                  {timeline.surveys.map(s => {
                    const x = pct(s.createdAt, rangeStart, totalDays);
                    const x2 = pct(s.updatedAt, rangeStart, totalDays);
                    const w = Math.max(1, x2 - x);
                    const colour = s.status === "planning" ? "#6b7280" : s.status === "in_progress" ? "#00ffc8" : "#10b981";
                    const passPct = s.totalSurveyUnits > 0 ? Math.round((s.passingUnits / s.totalSurveyUnits) * 100) : 0;
                    return (
                      <button key={s.id}
                        className="absolute top-1/2 -translate-y-1/2 rounded cursor-pointer hover:brightness-125 transition-all"
                        style={{ left: `${x}%`, width: `${w}%`, minWidth: 8, height: 28, backgroundColor: colour + "33", border: `1.5px solid ${colour}` }}
                        onClick={() => setDetail({ type: "survey", data: s })}
                        title={`${s.surveyName} · ${passPct}% pass`}>
                        <div className="absolute inset-0 overflow-hidden rounded">
                          {passPct > 0 && <div className="absolute left-0 top-0 bottom-0 bg-green-500/20" style={{ width: `${passPct}%` }} />}
                        </div>
                        <span className="absolute inset-0 flex items-center justify-start px-1.5 text-[10px] font-mono truncate" style={{ color: colour }}>
                          {s.surveyName}
                        </span>
                      </button>
                    );
                  })}
                </SwimLane>
              )}

              {/* SWIMLANE: Survey Units */}
              {timeline && timeline.units.length > 0 && (
                <SwimLane
                  label={`Survey Units (${timeline.units.length})`}
                  icon={<BarChart3 className="w-3.5 h-3.5 text-primary/60" />}
                  accent="#00ffc8" empty={false} emptyMsg=""
                  todayPct={todayPct} months={months} rangeStart={rangeStart} totalDays={totalDays} compact
                >
                  {timeline.units.map(u => {
                    const x = pct(u.createdAt, rangeStart, totalDays);
                    const colour = u.status === "passed" ? "#10b981" : u.status === "failed" ? "#ef4444" : u.status === "in_progress" ? "#00ffc8" : "#6b7280";
                    return (
                      <button key={u.id}
                        className="absolute top-1/2 rounded-full cursor-pointer hover:scale-125 transition-transform border-2"
                        style={{ left: `${x}%`, transform: "translate(-50%, -50%)", width: 10, height: 10, backgroundColor: colour, borderColor: colour + "88" }}
                        onClick={() => setDetail({ type: "unit", data: u })}
                        title={`${u.unitName} — ${u.status}`} />
                    );
                  })}
                </SwimLane>
              )}

              {/* SWIMLANE: NCR Events */}
              {timeline && (
                <SwimLane
                  label="NCR Events"
                  icon={<AlertTriangle className="w-3.5 h-3.5 text-[#FF6B00]" />}
                  accent="#FF6B00"
                  empty={timeline.ncr.length === 0} emptyMsg="No NCR events"
                  todayPct={todayPct} months={months} rangeStart={rangeStart} totalDays={totalDays} compact
                >
                  {timeline.ncr.map(n => {
                    const x = pct(n.createdAt, rangeStart, totalDays);
                    const colour = n.status === "resolved" || n.status === "waived" ? "#10b981" : n.status === "acknowledged" ? "#d4a843" : "#FF6B00";
                    const hasResolved = !!n.resolvedAt;
                    const resolveX = hasResolved ? pct(n.resolvedAt!, rangeStart, totalDays) : null;
                    return (
                      <button key={n.id}
                        className="absolute top-1/2 cursor-pointer hover:scale-125 transition-transform"
                        style={{ left: `${x}%`, transform: "translate(-50%, -50%)" }}
                        onClick={() => setDetail({ type: "ncr", data: n })}
                        title={`NCR — ${n.unitName} (${n.status})`}>
                        <div style={{ width: 12, height: 12, backgroundColor: colour, transform: "rotate(45deg)", border: `2px solid ${colour}88` }} />
                      </button>
                    );
                  })}
                </SwimLane>
              )}

              {/* SWIMLANE: Photo Sessions */}
              {timeline && (
                <SwimLane
                  label="Photo Sessions"
                  icon={<Camera className="w-3.5 h-3.5 text-blue-400" />}
                  accent="#60a5fa"
                  empty={timeline.photoSets.length === 0} emptyMsg="No photo sessions"
                  todayPct={todayPct} months={months} rangeStart={rangeStart} totalDays={totalDays} compact last
                >
                  {timeline.photoSets.map(p => {
                    const x = pct(p.captureDate, rangeStart, totalDays);
                    return (
                      <button key={p.id}
                        className="absolute top-1/2 rounded-full cursor-pointer hover:scale-125 transition-transform border-2 border-blue-400/50"
                        style={{ left: `${x}%`, transform: "translate(-50%, -50%)", width: 10, height: 10, backgroundColor: "#60a5fa" }}
                        onClick={() => setDetail({ type: "photo", data: p })}
                        title={`Photo session — ${p.photoCount} photos${p.floor ? ` · Floor ${p.floor}` : ""}`} />
                    );
                  })}
                </SwimLane>
              )}

            </div>
          </div>

          {/* Detail Panel */}
          {detail && (
            <div className="w-72 shrink-0 rounded-xl border border-border bg-card p-4 flex flex-col gap-3 animate-in slide-in-from-right-4 duration-200 overflow-y-auto">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">
                  {detail.type === "claim" ? "Progress Claim" : detail.type === "ncr" ? "NCR Event" :
                   detail.type === "survey" ? "MARSSIM Survey" : detail.type === "unit" ? "Survey Unit" :
                   detail.type === "phase" ? "D&D Phase" : "Photo Session"}
                </span>
                <div className="flex items-center gap-1">
                  {detail.type === "phase" && (
                    <button onClick={() => { openEditPhase(detail.data as Phase); setDetail(null); }}
                      className="p-1 rounded hover:bg-primary/10 text-muted-foreground hover:text-primary transition-colors">
                      <Edit2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button onClick={() => setDetail(null)} className="text-muted-foreground hover:text-foreground transition-colors">
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {detail.type === "claim" && <ClaimDetail data={detail.data} />}
              {detail.type === "ncr" && <NcrDetail data={detail.data} />}
              {detail.type === "survey" && <SurveyDetail data={detail.data} />}
              {detail.type === "unit" && <UnitDetail data={detail.data} />}
              {detail.type === "photo" && <PhotoDetail data={detail.data} />}
              {detail.type === "phase" && <PhaseDetail data={detail.data as Phase} onDelete={() => { setShowDeletePhaseId((detail.data as Phase).id); setDetail(null); }} />}
            </div>
          )}
        </div>
      )}

      {!isLoading && !timeline && !phases.length && activeProjectId && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">No timeline data available.</div>
      )}
      {!isLoading && !activeProjectId && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">No projects found. Create a project first.</div>
      )}

      {/* Legend */}
      {(timeline || phases.length > 0) && (
        <div className="flex items-center gap-5 text-xs text-muted-foreground flex-wrap shrink-0">
          {phases.length > 0 && <div className="flex items-center gap-1.5"><div className="w-4 h-3 rounded border border-dashed border-primary/60 bg-primary/10" /><span>Phase (planned)</span></div>}
          {phases.length > 0 && <div className="flex items-center gap-1.5"><div className="w-4 h-2 rounded bg-primary/60" /><span>Phase (actual)</span></div>}
          <div className="flex items-center gap-1.5"><div className="w-4 h-3 rounded border border-[#d4a843] bg-[#d4a843]/20" /><span>Progress Claims</span></div>
          <div className="flex items-center gap-1.5"><div className="w-4 h-3 rounded border border-primary bg-primary/20" /><span>MARSSIM Survey</span></div>
          <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rotate-45 bg-[#FF6B00]" /><span>NCR Event</span></div>
          <div className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-blue-400" /><span>Photo Session</span></div>
          <div className="flex items-center gap-1.5"><div className="w-0.5 h-4 bg-primary" /><span>Today</span></div>
        </div>
      )}

      {/* Phase Add/Edit Modal */}
      <Dialog open={showPhaseModal} onOpenChange={v => { if (!v) setShowPhaseModal(false); }}>
        <DialogContent className="bg-card border-border max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-xl flex items-center gap-2">
              <Layers className="w-5 h-5 text-primary" />
              {editingPhaseId ? "Edit Phase" : "Add D&D Phase"}
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            {/* Phase name */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Phase Name *</Label>
              <Input value={phaseForm.phaseName} onChange={e => setPhaseForm(p => ({ ...p, phaseName: e.target.value }))}
                placeholder="e.g. Site Characterization" className="bg-background/50" />
            </div>

            {/* Phase type */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Phase Type</Label>
              <div className="flex flex-wrap gap-2">
                {Object.entries(PHASE_TYPE_LABELS).map(([k, v]) => (
                  <button key={k} onClick={() => setPhaseForm(p => ({ ...p, phaseType: k }))}
                    className={cn("text-xs px-2.5 py-1 rounded-lg border transition-all",
                      phaseForm.phaseType === k ? "bg-primary/20 border-primary text-primary" : "border-border text-muted-foreground hover:border-primary/50")}>
                    {v}
                  </button>
                ))}
              </div>
            </div>

            {/* Color */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Phase Color</Label>
              <div className="flex gap-2 flex-wrap">
                {PHASE_COLORS.map(c => (
                  <button key={c} onClick={() => setPhaseForm(p => ({ ...p, color: c }))}
                    className={cn("w-8 h-8 rounded-lg border-2 transition-all", phaseForm.color === c ? "border-white scale-110" : "border-transparent opacity-70")}
                    style={{ backgroundColor: c }} />
                ))}
              </div>
            </div>

            {/* Planned dates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Planned Start *</Label>
                <Input type="date" value={phaseForm.plannedStart}
                  onChange={e => setPhaseForm(p => ({ ...p, plannedStart: e.target.value }))} className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Planned End *</Label>
                <Input type="date" value={phaseForm.plannedEnd}
                  onChange={e => setPhaseForm(p => ({ ...p, plannedEnd: e.target.value }))} className="bg-background/50" />
              </div>
            </div>

            {/* Planned duration preview */}
            {phaseForm.plannedStart && phaseForm.plannedEnd && new Date(phaseForm.plannedEnd) > new Date(phaseForm.plannedStart) && (
              <p className="text-xs text-muted-foreground -mt-2">
                Duration: <span className="text-foreground font-mono">{fmtDur(daysBetween(phaseForm.plannedStart, phaseForm.plannedEnd))}</span>
              </p>
            )}

            {/* Actual dates */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Actual Start</Label>
                <Input type="date" value={phaseForm.actualStart ?? ""}
                  onChange={e => setPhaseForm(p => ({ ...p, actualStart: e.target.value || null }))} className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Actual End</Label>
                <Input type="date" value={phaseForm.actualEnd ?? ""}
                  onChange={e => setPhaseForm(p => ({ ...p, actualEnd: e.target.value || null }))} className="bg-background/50" />
              </div>
            </div>

            {/* Completion % */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Completion — {phaseForm.completionPct}%</Label>
              <input type="range" min={0} max={100} step={5} value={phaseForm.completionPct}
                onChange={e => setPhaseForm(p => ({ ...p, completionPct: Number(e.target.value) }))}
                className="w-full accent-primary" />
              <div className="w-full h-2 bg-muted rounded-full overflow-hidden">
                <div className="h-full rounded-full transition-all" style={{ width: `${phaseForm.completionPct}%`, backgroundColor: phaseForm.color }} />
              </div>
            </div>

            {/* Owner + Sort */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Phase Owner</Label>
                <Input value={phaseForm.owner} onChange={e => setPhaseForm(p => ({ ...p, owner: e.target.value }))}
                  placeholder="e.g. Project Manager" className="bg-background/50" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Sort Order</Label>
                <Input type="number" value={phaseForm.sortOrder}
                  onChange={e => setPhaseForm(p => ({ ...p, sortOrder: Number(e.target.value) }))} className="bg-background/50" />
              </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
              <Label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Description</Label>
              <textarea value={phaseForm.description} onChange={e => setPhaseForm(p => ({ ...p, description: e.target.value }))}
                rows={2} placeholder="Phase scope and key deliverables…"
                className="w-full bg-background/50 border border-input rounded-md px-3 py-2 text-sm resize-none focus:outline-none focus:ring-1 focus:ring-primary" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowPhaseModal(false)}>Cancel</Button>
            <Button onClick={savePhase}
              disabled={!phaseForm.phaseName.trim() || !phaseForm.plannedStart || !phaseForm.plannedEnd || createPhase.isPending || updatePhase.isPending}
              className="bg-primary text-primary-foreground hover:bg-primary/90">
              {(createPhase.isPending || updatePhase.isPending) ? <Loader2 className="w-4 h-4 animate-spin" /> : (editingPhaseId ? "Save Changes" : "Add Phase")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Phase Confirm */}
      <Dialog open={!!showDeletePhaseId} onOpenChange={v => { if (!v) setShowDeletePhaseId(null); }}>
        <DialogContent className="bg-card border-border max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-400"><Trash2 className="w-4 h-4" /> Remove Phase</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">This phase will be permanently removed from the timeline.</p>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setShowDeletePhaseId(null)}>Cancel</Button>
            <Button variant="destructive" onClick={() => showDeletePhaseId && deletePhase.mutate(showDeletePhaseId)} disabled={deletePhase.isPending}>
              {deletePhase.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : "Remove Phase"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ─── SwimLane wrapper ────────────────────────────────────────────────────────

interface SwimLaneProps {
  label: string; icon: React.ReactNode; accent: string;
  empty: boolean; emptyMsg: string; todayPct: number;
  months: Date[]; rangeStart: Date; totalDays: number;
  compact?: boolean; last?: boolean; height?: number; children?: React.ReactNode;
}

function SwimLane({ label, icon, accent, empty, emptyMsg, todayPct, months, rangeStart, totalDays, compact, last, height, children }: SwimLaneProps) {
  const h = height ?? (compact ? 40 : 52);
  return (
    <div className={cn("flex border-b border-border/40", last && "border-b-0")}>
      <div className="w-48 shrink-0 border-r border-border/40 flex items-center gap-2 px-3 py-2 bg-muted/5">
        {icon}
        <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
      </div>
      <div className="flex-1 relative overflow-hidden" style={{ height: h }}>
        {months.map((m, i) => (
          <div key={i} className="absolute top-0 bottom-0 border-l border-border/20"
            style={{ left: `${((new Date(m).getTime() - rangeStart.getTime()) / (totalDays * 86400000)) * 100}%` }} />
        ))}
        <div className="absolute top-0 bottom-0 border-l-2 border-primary/70 z-10" style={{ left: `${todayPct}%` }} />
        {empty ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground/40 font-mono">
            {emptyMsg}
          </div>
        ) : children}
      </div>
    </div>
  );
}

// ─── Detail panels ──────────────────────────────────────────────────────────

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider shrink-0">{label}</span>
      <span className="text-xs text-right text-foreground">{value}</span>
    </div>
  );
}

function ClaimDetail({ data }: { data: TimelineData["claims"][0] }) {
  const colour = { approved: "#00ffc8", submitted: "#d4a843", draft: "#6b7280", rejected: "#ef4444" }[data.status] ?? "#6b7280";
  const dur = daysBetween(data.periodStart, data.periodEnd);
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <span className="text-lg font-mono font-black" style={{ color: colour }}>Claim #{data.claimNumber}</span>
        <span className="text-xs px-2 py-0.5 rounded-full font-mono capitalize" style={{ backgroundColor: colour + "22", color: colour }}>{data.status}</span>
      </div>
      <Row label="Period" value={`${data.periodStart} → ${data.periodEnd}`} />
      <Row label="Duration" value={fmtDur(dur)} />
      <Row label="Value" value={<span className="font-mono text-[#d4a843]">{new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(data.totalValue)}</span>} />
    </div>
  );
}

function NcrDetail({ data }: { data: TimelineData["ncr"][0] }) {
  const colour = data.status === "resolved" || data.status === "waived" ? "#10b981" : data.status === "acknowledged" ? "#d4a843" : "#FF6B00";
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <AlertTriangle className="w-4 h-4" style={{ color: colour }} />
        <span className="text-sm font-semibold">{data.unitName}</span>
      </div>
      <Row label="Breach Type" value={data.breachType} />
      <Row label="Exceedance" value={<span className="font-mono text-red-400">{data.exceedanceFactor}×</span>} />
      <Row label="Status" value={<span className="capitalize" style={{ color: colour }}>{data.status}</span>} />
      <Row label="Opened" value={new Date(data.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      {data.resolvedAt && <Row label="Resolved" value={new Date(data.resolvedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />}
    </div>
  );
}

function SurveyDetail({ data }: { data: TimelineData["surveys"][0] }) {
  const passPct = data.totalSurveyUnits > 0 ? Math.round((data.passingUnits / data.totalSurveyUnits) * 100) : 0;
  return (
    <div className="space-y-2.5">
      <div className="text-sm font-semibold text-foreground">{data.surveyName}</div>
      <div className="text-xs text-muted-foreground">{data.surveyType}</div>
      <Row label="Units" value={`${data.totalSurveyUnits} total`} />
      <Row label="Passing" value={<span className="text-green-400 font-mono">{data.passingUnits}</span>} />
      <Row label="Failing" value={<span className="text-red-400 font-mono">{data.failingUnits}</span>} />
      <div className="space-y-1">
        <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
          <span>Pass rate</span><span>{passPct}%</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div className="h-full bg-green-500/70 rounded-full" style={{ width: `${passPct}%` }} />
        </div>
      </div>
    </div>
  );
}

function UnitDetail({ data }: { data: TimelineData["units"][0] }) {
  const colour = data.status === "passed" ? "#10b981" : data.status === "failed" ? "#ef4444" : data.status === "in_progress" ? "#00ffc8" : "#6b7280";
  return (
    <div className="space-y-2.5">
      <div className="text-sm font-semibold text-foreground">{data.unitName}</div>
      <Row label="Classification" value={data.classification} />
      <Row label="Status" value={<span className="font-mono capitalize" style={{ color: colour }}>{data.status}</span>} />
      <Row label="Created" value={new Date(data.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
    </div>
  );
}

function PhotoDetail({ data }: { data: TimelineData["photoSets"][0] }) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <Camera className="w-4 h-4 text-blue-400" />
        <span className="text-sm font-semibold text-foreground">{data.photoCount} photos</span>
      </div>
      <Row label="Date" value={new Date(data.captureDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      {data.building && <Row label="Building" value={data.building} />}
      {data.floor && <Row label="Floor" value={data.floor} />}
      {data.area && <Row label="Area" value={data.area} />}
    </div>
  );
}

function PhaseDetail({ data, onDelete }: { data: Phase; onDelete: () => void }) {
  const dur = daysBetween(data.plannedStart, data.plannedEnd);
  const today = new Date();
  const isActive = data.actualStart && (!data.actualEnd || new Date(data.actualEnd) >= today);
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <div className="w-3 h-3 rounded-sm" style={{ backgroundColor: data.color }} />
        <span className="text-sm font-semibold text-foreground">{data.phaseName}</span>
      </div>
      {isActive && <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary">ACTIVE</span>}
      <div className="space-y-1.5 text-[10px] font-mono text-muted-foreground uppercase tracking-wider">
        <span>{PHASE_TYPE_LABELS[data.phaseType] ?? data.phaseType}</span>
      </div>
      <Row label="Planned" value={`${data.plannedStart} → ${data.plannedEnd}`} />
      <Row label="Duration" value={fmtDur(dur)} />
      {data.actualStart && <Row label="Actual Start" value={data.actualStart} />}
      {data.actualEnd && <Row label="Actual End" value={data.actualEnd} />}
      {data.owner && <Row label="Owner" value={data.owner} />}

      {/* Completion */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-[10px] font-mono text-muted-foreground">
          <span>Completion</span><span className="text-foreground">{data.completionPct}%</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden">
          <div className="h-full rounded-full transition-all" style={{ width: `${data.completionPct}%`, backgroundColor: data.color }} />
        </div>
      </div>

      {data.description && (
        <p className="text-xs text-muted-foreground leading-relaxed">{data.description}</p>
      )}

      <button onClick={onDelete} className="flex items-center gap-1.5 text-xs text-red-400/70 hover:text-red-400 transition-colors mt-2">
        <Trash2 className="w-3 h-3" /> Remove phase
      </button>
    </div>
  );
}
