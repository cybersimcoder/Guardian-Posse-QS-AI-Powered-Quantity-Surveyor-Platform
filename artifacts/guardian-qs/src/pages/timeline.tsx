import { useState, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarDays, AlertTriangle, FileText, Camera, BarChart3, ChevronRight, X, CheckCircle2, Clock, AlertCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { apiHeaders } from "@/lib/api";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE = BASE_URL.replace("/guardian-qs", "/api-server");

interface TimelineData {
  project: {
    id: number;
    name: string;
    status: string;
    overallCompletion: number;
    createdAt: string;
  };
  claims: {
    id: number;
    claimNumber: number;
    periodStart: string;
    periodEnd: string;
    totalValue: number;
    status: string;
  }[];
  ncr: {
    id: number;
    unitName: string;
    breachType: string;
    exceedanceFactor: number;
    status: string;
    createdAt: string;
    resolvedAt: string | null;
  }[];
  surveys: {
    id: number;
    surveyName: string;
    surveyType: string;
    status: string;
    totalSurveyUnits: number;
    passingUnits: number;
    failingUnits: number;
    createdAt: string;
    updatedAt: string;
  }[];
  units: {
    id: number;
    unitName: string;
    classification: string;
    status: string;
    createdAt: string;
  }[];
  photoSets: {
    id: number;
    captureDate: string;
    floor: string | null;
    area: string | null;
    photoCount: number;
    building: string | null;
  }[];
}

interface Project {
  id: number;
  name: string;
  status: string;
  overallCompletion: number;
}

type DetailItem =
  | { type: "claim"; data: TimelineData["claims"][0] }
  | { type: "ncr"; data: TimelineData["ncr"][0] }
  | { type: "survey"; data: TimelineData["surveys"][0] }
  | { type: "unit"; data: TimelineData["units"][0] }
  | { type: "photo"; data: TimelineData["photoSets"][0] };

const CLAIM_COLOURS: Record<string, string> = {
  approved: "#00ffc8",
  submitted: "#d4a843",
  draft: "#6b7280",
  rejected: "#ef4444",
};

const STATUS_ICONS: Record<string, typeof CheckCircle2> = {
  approved: CheckCircle2,
  submitted: Clock,
  draft: Clock,
  open: AlertCircle,
  acknowledged: Clock,
  resolved: CheckCircle2,
  waived: CheckCircle2,
};

function fmt(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}

function addMonths(date: Date, n: number) {
  const d = new Date(date);
  d.setMonth(d.getMonth() + n);
  return d;
}

function startOfMonth(date: Date) {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function monthsInRange(start: Date, end: Date): Date[] {
  const months: Date[] = [];
  let cur = startOfMonth(start);
  while (cur <= end) {
    months.push(new Date(cur));
    cur = addMonths(cur, 1);
  }
  return months;
}

function pct(date: Date | string, rangeStart: Date, totalDays: number): number {
  const d = typeof date === "string" ? new Date(date) : date;
  return Math.max(0, Math.min(100, ((d.getTime() - rangeStart.getTime()) / (totalDays * 86400000)) * 100));
}

export default function ProjectTimeline() {
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [detail, setDetail] = useState<DetailItem | null>(null);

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

  const { rangeStart, rangeEnd, totalDays, months, todayPct } = useMemo(() => {
    if (!timeline) return { rangeStart: new Date(), rangeEnd: new Date(), totalDays: 1, months: [], todayPct: 50 };

    const today = new Date();
    const projectStart = new Date(timeline.project.createdAt);

    const allDates: Date[] = [
      projectStart,
      ...timeline.claims.flatMap(c => [new Date(c.periodStart), new Date(c.periodEnd)]),
      ...timeline.ncr.map(n => new Date(n.createdAt)),
      ...timeline.surveys.map(s => new Date(s.createdAt)),
      ...timeline.units.map(u => new Date(u.createdAt)),
      ...timeline.photoSets.map(p => new Date(p.captureDate)),
    ].filter(d => !isNaN(d.getTime()));

    const earliest = allDates.length > 0 ? new Date(Math.min(...allDates.map(d => d.getTime()))) : projectStart;
    const latest = allDates.length > 0 ? new Date(Math.max(...allDates.map(d => d.getTime()))) : today;

    const rangeStart = startOfMonth(addMonths(earliest, -1));
    const rangeEnd = startOfMonth(addMonths(Math.max(today.getTime(), latest.getTime()) > latest.getTime() ? today : latest, 3));
    rangeEnd.setMonth(rangeEnd.getMonth() + 1);

    const totalDays = Math.max(1, (rangeEnd.getTime() - rangeStart.getTime()) / 86400000);
    const months = monthsInRange(rangeStart, rangeEnd);
    const todayPct = pct(today, rangeStart, totalDays);

    return { rangeStart, rangeEnd, totalDays, months, todayPct };
  }, [timeline]);

  const MONTH_LABELS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  return (
    <div className="flex flex-col h-full min-h-0 p-6 gap-6">
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground tracking-tight flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-primary" />
            Project Timeline
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Gantt view — progress claims, surveys, NCR events &amp; photo sessions
          </p>
        </div>
        {/* Project selector */}
        <select
          className="bg-card border border-border text-foreground text-sm rounded-lg px-3 py-2 focus:outline-none focus:ring-1 focus:ring-primary"
          value={activeProjectId ?? ""}
          onChange={e => { setSelectedProjectId(Number(e.target.value)); setDetail(null); }}
        >
          {projects?.map(p => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
      </div>

      {isLoading && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
          Loading timeline…
        </div>
      )}

      {!isLoading && timeline && (
        <div className="flex gap-4 flex-1 min-h-0">
          {/* Gantt area */}
          <div className="flex-1 min-w-0 overflow-x-auto rounded-xl border border-border bg-card">
            <div style={{ minWidth: 900 }}>

              {/* Project header row */}
              <div className="flex items-center gap-3 px-4 py-3 border-b border-border/60 bg-muted/30">
                <BarChart3 className="w-4 h-4 text-primary shrink-0" />
                <span className="font-semibold text-sm text-foreground truncate">{timeline.project.name}</span>
                <span className={cn(
                  "ml-auto text-xs px-2 py-0.5 rounded-full font-mono",
                  timeline.project.status === "active" ? "bg-primary/10 text-primary" : "bg-muted text-muted-foreground"
                )}>
                  {timeline.project.overallCompletion}% complete
                </span>
              </div>

              {/* Month ruler */}
              <div className="flex border-b border-border/40 bg-muted/10 relative" style={{ height: 32 }}>
                <div className="w-44 shrink-0 border-r border-border/40 flex items-center px-3">
                  <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest">Lane</span>
                </div>
                <div className="flex-1 relative overflow-hidden">
                  {months.map((m, i) => {
                    const leftPct = pct(m, rangeStart, totalDays);
                    const isJan = m.getMonth() === 0;
                    return (
                      <div
                        key={i}
                        className="absolute top-0 bottom-0 flex items-center"
                        style={{ left: `${leftPct}%` }}
                      >
                        <div className="h-full border-l border-border/30" />
                        <span className={cn(
                          "absolute top-1 left-1 text-[10px] font-mono whitespace-nowrap",
                          isJan ? "text-primary font-bold" : "text-muted-foreground"
                        )}>
                          {isJan ? `${m.getFullYear()}` : MONTH_LABELS[m.getMonth()]}
                        </span>
                      </div>
                    );
                  })}
                  {/* Today line label */}
                  <div
                    className="absolute top-0 bottom-0 flex items-end pb-1"
                    style={{ left: `${todayPct}%`, zIndex: 10 }}
                  >
                    <span className="text-[9px] font-bold text-primary ml-1 whitespace-nowrap">TODAY</span>
                  </div>
                </div>
              </div>

              {/* SWIMLANE: Progress Claims */}
              <SwimLane
                label="Progress Claims"
                icon={<FileText className="w-3.5 h-3.5 text-[#d4a843]" />}
                accent="#d4a843"
                empty={timeline.claims.length === 0}
                emptyMsg="No claims recorded"
                todayPct={todayPct}
                months={months}
                rangeStart={rangeStart}
                totalDays={totalDays}
              >
                {timeline.claims.map(c => {
                  const left = pct(c.periodStart, rangeStart, totalDays);
                  const right = pct(c.periodEnd, rangeStart, totalDays);
                  const width = Math.max(0.5, right - left);
                  const colour = CLAIM_COLOURS[c.status] ?? "#6b7280";
                  return (
                    <button
                      key={c.id}
                      className="absolute top-1/2 -translate-y-1/2 rounded cursor-pointer hover:brightness-110 transition-all group"
                      style={{ left: `${left}%`, width: `${width}%`, height: 28, backgroundColor: colour + "33", border: `1.5px solid ${colour}` }}
                      onClick={() => setDetail({ type: "claim", data: c })}
                      title={`Claim ${c.claimNumber} — ${c.status}`}
                    >
                      <span className="absolute inset-0 flex items-center justify-center text-[10px] font-mono font-bold truncate px-1" style={{ color: colour }}>
                        C{c.claimNumber}
                      </span>
                    </button>
                  );
                })}
              </SwimLane>

              {/* SWIMLANE: MARSSIM Surveys */}
              {timeline.surveys.length > 0 && (
                <SwimLane
                  label="MARSSIM Surveys"
                  icon={<BarChart3 className="w-3.5 h-3.5 text-primary" />}
                  accent="#00ffc8"
                  empty={false}
                  emptyMsg=""
                  todayPct={todayPct}
                  months={months}
                  rangeStart={rangeStart}
                  totalDays={totalDays}
                >
                  {timeline.surveys.map(s => {
                    const x = pct(s.createdAt, rangeStart, totalDays);
                    const x2 = pct(s.updatedAt, rangeStart, totalDays);
                    const w = Math.max(1, x2 - x);
                    const colour = s.status === "planning" ? "#6b7280" : s.status === "in_progress" ? "#00ffc8" : "#10b981";
                    return (
                      <button
                        key={s.id}
                        className="absolute top-1/2 -translate-y-1/2 rounded cursor-pointer hover:brightness-125 transition-all"
                        style={{ left: `${x}%`, width: `${w}%`, minWidth: 8, height: 28, backgroundColor: colour + "33", border: `1.5px solid ${colour}` }}
                        onClick={() => setDetail({ type: "survey", data: s })}
                        title={s.surveyName}
                      >
                        <span className="absolute inset-0 flex items-center justify-start px-1.5 text-[10px] font-mono truncate" style={{ color: colour }}>
                          {s.surveyName}
                        </span>
                      </button>
                    );
                  })}
                </SwimLane>
              )}

              {/* SWIMLANE: Survey Units */}
              {timeline.units.length > 0 && (
                <SwimLane
                  label={`Survey Units (${timeline.units.length})`}
                  icon={<BarChart3 className="w-3.5 h-3.5 text-primary/60" />}
                  accent="#00ffc8"
                  empty={false}
                  emptyMsg=""
                  todayPct={todayPct}
                  months={months}
                  rangeStart={rangeStart}
                  totalDays={totalDays}
                  compact
                >
                  {timeline.units.map(u => {
                    const x = pct(u.createdAt, rangeStart, totalDays);
                    const colour =
                      u.status === "passed" ? "#10b981" :
                      u.status === "failed" ? "#ef4444" :
                      u.status === "in_progress" ? "#00ffc8" : "#6b7280";
                    return (
                      <button
                        key={u.id}
                        className="absolute top-1/2 -translate-y-1/2 rounded-full cursor-pointer hover:scale-125 transition-transform border-2"
                        style={{
                          left: `${x}%`,
                          transform: "translate(-50%, -50%)",
                          width: 10,
                          height: 10,
                          backgroundColor: colour,
                          borderColor: colour + "88",
                        }}
                        onClick={() => setDetail({ type: "unit", data: u })}
                        title={`${u.unitName} — ${u.status}`}
                      />
                    );
                  })}
                </SwimLane>
              )}

              {/* SWIMLANE: NCR Events */}
              <SwimLane
                label="NCR Events"
                icon={<AlertTriangle className="w-3.5 h-3.5 text-[#FF6B00]" />}
                accent="#FF6B00"
                empty={timeline.ncr.length === 0}
                emptyMsg="No NCR events"
                todayPct={todayPct}
                months={months}
                rangeStart={rangeStart}
                totalDays={totalDays}
                compact
              >
                {timeline.ncr.map(n => {
                  const x = pct(n.createdAt, rangeStart, totalDays);
                  const colour = n.status === "resolved" || n.status === "waived" ? "#10b981" : n.status === "acknowledged" ? "#d4a843" : "#FF6B00";
                  return (
                    <button
                      key={n.id}
                      className="absolute top-1/2 cursor-pointer hover:scale-125 transition-transform"
                      style={{
                        left: `${x}%`,
                        transform: "translate(-50%, -50%)",
                      }}
                      onClick={() => setDetail({ type: "ncr", data: n })}
                      title={`NCR — ${n.unitName} (${n.status})`}
                    >
                      <div
                        style={{
                          width: 12,
                          height: 12,
                          backgroundColor: colour,
                          transform: "rotate(45deg)",
                          border: `2px solid ${colour}88`,
                        }}
                      />
                    </button>
                  );
                })}
              </SwimLane>

              {/* SWIMLANE: Photo Sessions */}
              <SwimLane
                label="Photo Sessions"
                icon={<Camera className="w-3.5 h-3.5 text-blue-400" />}
                accent="#60a5fa"
                empty={timeline.photoSets.length === 0}
                emptyMsg="No photo sessions"
                todayPct={todayPct}
                months={months}
                rangeStart={rangeStart}
                totalDays={totalDays}
                compact
                last
              >
                {timeline.photoSets.map(p => {
                  const x = pct(p.captureDate, rangeStart, totalDays);
                  return (
                    <button
                      key={p.id}
                      className="absolute top-1/2 -translate-y-1/2 rounded-full cursor-pointer hover:scale-125 transition-transform border-2 border-blue-400/50"
                      style={{
                        left: `${x}%`,
                        transform: "translate(-50%, -50%)",
                        width: 10,
                        height: 10,
                        backgroundColor: "#60a5fa",
                      }}
                      onClick={() => setDetail({ type: "photo", data: p })}
                      title={`Photo session — ${p.photoCount} photos${p.floor ? ` · Floor ${p.floor}` : ""}`}
                    />
                  );
                })}
              </SwimLane>

            </div>
          </div>

          {/* Detail Panel */}
          {detail && (
            <div className="w-72 shrink-0 rounded-xl border border-border bg-card p-4 flex flex-col gap-3 animate-in slide-in-from-right-4 duration-200">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">
                  {detail.type === "claim" ? "Progress Claim" :
                   detail.type === "ncr" ? "NCR Event" :
                   detail.type === "survey" ? "MARSSIM Survey" :
                   detail.type === "unit" ? "Survey Unit" : "Photo Session"}
                </span>
                <button onClick={() => setDetail(null)} className="text-muted-foreground hover:text-foreground transition-colors">
                  <X className="w-4 h-4" />
                </button>
              </div>

              {detail.type === "claim" && <ClaimDetail data={detail.data} />}
              {detail.type === "ncr" && <NcrDetail data={detail.data} />}
              {detail.type === "survey" && <SurveyDetail data={detail.data} />}
              {detail.type === "unit" && <UnitDetail data={detail.data} />}
              {detail.type === "photo" && <PhotoDetail data={detail.data} />}
            </div>
          )}
        </div>
      )}

      {!isLoading && !timeline && activeProjectId && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
          No timeline data available for this project.
        </div>
      )}

      {!isLoading && !activeProjectId && (
        <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm">
          No projects found. Create a project first.
        </div>
      )}

      {/* Legend */}
      {timeline && (
        <div className="flex items-center gap-6 text-xs text-muted-foreground flex-wrap">
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-3 rounded border border-[#d4a843] bg-[#d4a843]/20" />
            <span>Progress Claims</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-4 h-3 rounded border border-primary bg-primary/20" />
            <span>MARSSIM Survey</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-primary" />
            <span>Survey Unit (pass)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-red-500" />
            <span>Survey Unit (fail)</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rotate-45 bg-[#FF6B00]" />
            <span>NCR Event</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-blue-400" />
            <span>Photo Session</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-0.5 h-4 bg-primary" />
            <span>Today</span>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── SwimLane wrapper ────────────────────────────────────────────────────────

interface SwimLaneProps {
  label: string;
  icon: React.ReactNode;
  accent: string;
  empty: boolean;
  emptyMsg: string;
  todayPct: number;
  months: Date[];
  rangeStart: Date;
  totalDays: number;
  compact?: boolean;
  last?: boolean;
  children?: React.ReactNode;
}

function SwimLane({ label, icon, accent, empty, emptyMsg, todayPct, months, rangeStart, totalDays, compact, last, children }: SwimLaneProps) {
  const height = compact ? 40 : 52;
  return (
    <div className={cn("flex border-b border-border/40", last && "border-b-0")}>
      {/* Label */}
      <div className="w-44 shrink-0 border-r border-border/40 flex items-center gap-2 px-3 py-2 bg-muted/5">
        {icon}
        <span className="text-xs font-medium text-muted-foreground truncate">{label}</span>
      </div>
      {/* Track */}
      <div className="flex-1 relative overflow-hidden" style={{ height }}>
        {/* Month grid lines */}
        {months.map((m, i) => (
          <div
            key={i}
            className="absolute top-0 bottom-0 border-l border-border/20"
            style={{ left: `${((new Date(m).getTime() - rangeStart.getTime()) / (totalDays * 86400000)) * 100}%` }}
          />
        ))}
        {/* Today vertical line */}
        <div
          className="absolute top-0 bottom-0 border-l-2 border-primary/70 z-10"
          style={{ left: `${todayPct}%` }}
        />
        {/* Items */}
        {empty ? (
          <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground/40 font-mono">
            {emptyMsg}
          </div>
        ) : children}
      </div>
    </div>
  );
}

// ─── Detail panels ────────────────────────────────────────────────────────────

function ClaimDetail({ data }: { data: TimelineData["claims"][0] }) {
  const colour = CLAIM_COLOURS[data.status] ?? "#6b7280";
  const StatusIcon = STATUS_ICONS[data.status] ?? Clock;
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-lg font-display font-black text-foreground">Claim #{data.claimNumber}</span>
        <span className="flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-mono" style={{ color: colour, backgroundColor: colour + "22" }}>
          <StatusIcon className="w-3 h-3" />
          {data.status}
        </span>
      </div>
      <DetailRow label="Value" value={fmt(data.totalValue)} highlight />
      <DetailRow label="Period Start" value={new Date(data.periodStart).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      <DetailRow label="Period End" value={new Date(data.periodEnd).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      <DetailRow label="Duration" value={`${Math.round((new Date(data.periodEnd).getTime() - new Date(data.periodStart).getTime()) / 86400000)} days`} />
    </div>
  );
}

function NcrDetail({ data }: { data: TimelineData["ncr"][0] }) {
  const colour = data.status === "resolved" ? "#10b981" : data.status === "acknowledged" ? "#d4a843" : "#FF6B00";
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <AlertTriangle className="w-4 h-4 text-[#FF6B00]" />
        <span className="text-sm font-semibold text-foreground">{data.unitName}</span>
        <span className="text-xs px-2 py-0.5 rounded-full font-mono" style={{ color: colour, backgroundColor: colour + "22" }}>
          {data.status}
        </span>
      </div>
      <DetailRow label="Breach Type" value={data.breachType.toUpperCase()} />
      <DetailRow label="Exceedance Factor" value={`${data.exceedanceFactor.toFixed(2)}×`} highlight />
      <DetailRow label="Triggered" value={new Date(data.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      {data.resolvedAt && (
        <DetailRow label="Resolved" value={new Date(data.resolvedAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      )}
    </div>
  );
}

function SurveyDetail({ data }: { data: TimelineData["surveys"][0] }) {
  const passRate = data.totalSurveyUnits > 0 ? Math.round((data.passingUnits / data.totalSurveyUnits) * 100) : 0;
  return (
    <div className="space-y-3">
      <span className="text-sm font-semibold text-foreground">{data.surveyName}</span>
      <DetailRow label="Type" value={data.surveyType.replace(/_/g, " ").toUpperCase()} />
      <DetailRow label="Status" value={data.status.replace(/_/g, " ")} />
      <DetailRow label="Total Units" value={String(data.totalSurveyUnits)} />
      <DetailRow label="Passing" value={`${data.passingUnits} (${passRate}%)`} highlight />
      <DetailRow label="Failing" value={String(data.failingUnits)} />
      <DetailRow label="Created" value={new Date(data.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
    </div>
  );
}

function UnitDetail({ data }: { data: TimelineData["units"][0] }) {
  const colour = data.status === "passed" ? "#10b981" : data.status === "failed" ? "#ef4444" : "#00ffc8";
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <span className="text-sm font-semibold text-foreground">{data.unitName}</span>
        <span className="text-xs px-2 py-0.5 rounded-full font-mono" style={{ color: colour, backgroundColor: colour + "22" }}>
          {data.status}
        </span>
      </div>
      <DetailRow label="Classification" value={data.classification.replace(/_/g, " ").toUpperCase()} />
      <DetailRow label="Added" value={new Date(data.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
    </div>
  );
}

function PhotoDetail({ data }: { data: TimelineData["photoSets"][0] }) {
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Camera className="w-4 h-4 text-blue-400" />
        <span className="text-sm font-semibold text-foreground">Photo Session</span>
      </div>
      <DetailRow label="Date" value={new Date(data.captureDate).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })} />
      <DetailRow label="Photos" value={String(data.photoCount)} highlight />
      {data.building && <DetailRow label="Building" value={data.building} />}
      {data.floor && <DetailRow label="Floor" value={data.floor} />}
      {data.area && <DetailRow label="Area" value={data.area} />}
    </div>
  );
}

function DetailRow({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 text-sm border-b border-border/30 pb-2">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className={cn("font-mono text-xs text-right", highlight ? "text-primary font-bold" : "text-foreground")}>{value}</span>
    </div>
  );
}
