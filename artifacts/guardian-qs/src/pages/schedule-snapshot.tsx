import { useState, useCallback, useEffect, useMemo, useRef } from "react";
import { useSearch, useLocation } from "wouter";
import {
  Upload, FileCode2, AlertTriangle, CheckCircle2, Clock, Activity,
  Calendar, GitBranch, ChevronDown, ChevronUp, Search, Filter,
  ArrowUpDown, Info, BarChart3, Flag, AlertCircle, X, RefreshCw,
  FileSpreadsheet, FileText, Printer, Gavel, FileWarning
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { getApiBase, apiHeaders } from "@/lib/api";
import { isDemoMode, DEMO_SCHEDULE_SNAPSHOT } from "@/lib/demo-data";
import { exportScheduleBriefing, exportScheduleLogicSweep } from "@/lib/briefing-export";
import { runScheduleLogicSweep, normalizeActivitiesForSweep, type SweepResult } from "@/lib/schedule-logic-sweep";
import { VerificationPanel } from "@/components/VerificationPanel";
import { ShieldCheck, FileSearch } from "lucide-react";
import {
  SavedSchedulesPanel,
  DiffPanel,
  ActivityDrilldown,
  SchedulesChat,
} from "@/components/schedule-intelligence";
import { mapScheduleRegCompliance, type RegComplianceResult, type RegSeverity, type RegStatus } from "@/lib/schedule-reg-mapper";
import { exportRegCompliancePDF } from "@/lib/export-reports";

const API_BASE = getApiBase();

const STATUS_META: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  TK_Complete:  { label: "Complete",     color: "text-green-400",  bg: "bg-green-400",   dot: "bg-green-400" },
  TK_Active:    { label: "In Progress",  color: "text-primary",    bg: "bg-primary",     dot: "bg-primary" },
  TK_NotStart:  { label: "Not Started",  color: "text-slate-400",  bg: "bg-slate-400",   dot: "bg-slate-500" },
  LATE:         { label: "Late",         color: "text-red-400",    bg: "bg-red-400",     dot: "bg-red-400" },
};

function parseDate(s?: string | null): Date | null {
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d.getTime()) ? null : d;
}

function dateDiffDays(a: Date, b: Date) {
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

function fmtDate(s?: string | null) {
  if (!s) return "—";
  const d = parseDate(s);
  return d ? d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" }) : s;
}

function HealthRing({ score }: { score: number }) {
  const r = 36;
  const circ = 2 * Math.PI * r;
  const color = score >= 80 ? "#00ffc8" : score >= 60 ? "#facc15" : "#f97316";
  const label = score >= 80 ? "Healthy" : score >= 60 ? "At Risk" : "Critical";
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative w-20 h-20">
        <svg viewBox="0 0 88 88" className="w-full h-full -rotate-90">
          <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="7" />
          <circle cx="44" cy="44" r={r} fill="none" stroke={color} strokeWidth="7"
            strokeLinecap="round" strokeDasharray={`${(score / 100) * circ} ${circ}`} />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <p className="text-xl font-bold font-mono" style={{ color }}>{score}</p>
        </div>
      </div>
      <p className="text-[10px] font-mono uppercase tracking-widest" style={{ color }}>{label}</p>
    </div>
  );
}

function StatBox({ icon: Icon, label, value, color = "text-primary", onClick, hint }: {
  icon: React.ElementType; label: string; value: string | number; color?: string;
  onClick?: () => void; hint?: string;
}) {
  const clickable = !!onClick;
  const cls = `bg-card border border-border rounded-xl p-4 flex flex-col gap-1 text-left w-full ${
    clickable ? "hover:border-primary/50 hover:bg-card/80 cursor-pointer transition-all group" : ""
  }`;
  const inner = (
    <>
      <div className="flex items-center gap-2 mb-1">
        <Icon className={`w-3.5 h-3.5 ${color}`} />
        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</span>
      </div>
      <p className={`text-2xl font-mono font-bold ${color}`}>{value}</p>
      {clickable && hint && (
        <p className="text-[9px] text-muted-foreground/70 font-mono mt-0.5 group-hover:text-primary/80 transition-colors">{hint} →</p>
      )}
    </>
  );
  return clickable
    ? <button type="button" onClick={onClick} className={cls}>{inner}</button>
    : <div className={cls}>{inner}</div>;
}

function StatusBar({ activities }: { activities: any[] }) {
  const counts = { TK_Complete: 0, TK_Active: 0, TK_NotStart: 0, LATE: 0 };
  const today = new Date();

  for (const a of activities) {
    const end = parseDate(a.end);
    const isLate = a.status !== "TK_Complete" && end && end < today;
    if (isLate) counts.LATE++;
    else if (a.status in counts) (counts as any)[a.status]++;
    else counts.TK_NotStart++;
  }

  const total = activities.length || 1;
  const segments = [
    { key: "TK_Complete", pct: (counts.TK_Complete / total) * 100 },
    { key: "TK_Active",   pct: (counts.TK_Active / total) * 100 },
    { key: "LATE",        pct: (counts.LATE / total) * 100 },
    { key: "TK_NotStart", pct: (counts.TK_NotStart / total) * 100 },
  ];

  return (
    <div className="space-y-2">
      <div className="flex h-5 rounded-full overflow-hidden gap-0.5">
        {segments.map(seg => seg.pct > 0 && (
          <div
            key={seg.key}
            style={{ width: `${seg.pct}%` }}
            className={`${STATUS_META[seg.key].bg} opacity-80 transition-all duration-700`}
            title={`${STATUS_META[seg.key].label}: ${Math.round(seg.pct)}%`}
          />
        ))}
      </div>
      <div className="flex flex-wrap gap-4">
        {segments.map(seg => seg.pct > 0 && (
          <div key={seg.key} className="flex items-center gap-1.5">
            <div className={`w-2 h-2 rounded-full ${STATUS_META[seg.key].dot}`} />
            <span className="text-[10px] font-mono text-muted-foreground">
              {STATUS_META[seg.key].label} <span className="text-foreground font-bold">{Math.round(seg.pct)}%</span>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

function GanttSnapshot({ activities, project }: { activities: any[]; project: any }) {
  const today = new Date();

  const datedActivities = activities.filter(a => parseDate(a.start) && parseDate(a.end));
  const sorted = [...datedActivities].sort((a, b) => {
    const af = parseFloat(a.float ?? "9999");
    const bf = parseFloat(b.float ?? "9999");
    return af - bf;
  }).slice(0, 25);

  const allDates = sorted.flatMap(a => [parseDate(a.start)!, parseDate(a.end)!]).filter(Boolean);
  const minDate = allDates.reduce((m, d) => d < m ? d : m, allDates[0] ?? today);
  const maxDate = allDates.reduce((m, d) => d > m ? d : m, allDates[0] ?? today);
  const span = dateDiffDays(minDate, maxDate) || 1;

  const todayPct = Math.min(100, Math.max(0, (dateDiffDays(minDate, today) / span) * 100));

  function barStyle(a: any) {
    const s = parseDate(a.start)!;
    const e = parseDate(a.end)!;
    const left = Math.max(0, (dateDiffDays(minDate, s) / span) * 100);
    const width = Math.max(0.5, (dateDiffDays(s, e) / span) * 100);
    return { left: `${left}%`, width: `${Math.min(width, 100 - left)}%` };
  }

  function barColor(a: any) {
    const end = parseDate(a.end);
    const isLate = a.status !== "TK_Complete" && end && end < today;
    if (isLate) return "bg-red-400/70 border-red-400/50";
    if (a.status === "TK_Complete") return "bg-green-400/70 border-green-400/50";
    if (a.status === "TK_Active") return "bg-primary/70 border-primary/50";
    const float = parseFloat(a.float ?? "9999") / 8;
    if (float <= 0) return "bg-orange-400/70 border-orange-400/50";
    return "bg-slate-500/50 border-slate-500/30";
  }

  if (sorted.length === 0) {
    return (
      <div className="flex items-center justify-center py-8 text-muted-foreground text-xs font-mono">
        No dated activities to display
      </div>
    );
  }

  const labelDates = [minDate, new Date((minDate.getTime() + maxDate.getTime()) / 2), maxDate];

  return (
    <div className="space-y-1 overflow-x-auto">
      <div className="relative mb-4 min-w-[600px]">
        <div className="flex justify-between text-[9px] font-mono text-muted-foreground/50 mb-1">
          {labelDates.map((d, i) => (
            <span key={i}>{d.toLocaleDateString("en-US", { month: "short", year: "2-digit" })}</span>
          ))}
        </div>
        <div className="relative h-1 bg-border/30 rounded-full">
          {todayPct > 0 && todayPct < 100 && (
            <div
              className="absolute top-0 bottom-0 w-px bg-primary/60"
              style={{ left: `${todayPct}%` }}
              title="Today"
            />
          )}
        </div>
      </div>

      <div className="space-y-1 min-w-[600px]">
        {sorted.map((a, i) => {
          const float = parseFloat(a.float ?? "9999") / 8;
          const isCritical = float <= 0;
          return (
            <div key={i} className="flex items-center gap-2 group">
              <div className="w-32 shrink-0 text-right pr-2">
                <p className={`text-[10px] font-mono truncate ${isCritical ? "text-orange-400" : "text-muted-foreground"}`}
                   title={a.name}>{a.name}</p>
              </div>
              <div className="flex-1 relative h-5">
                <div
                  className={`absolute h-full rounded border ${barColor(a)} transition-all`}
                  style={barStyle(a)}
                  title={`${a.name}\n${fmtDate(a.start)} → ${fmtDate(a.end)}\n${parseFloat(a.pct ?? "0").toFixed(0)}% complete`}
                />
                {todayPct > 0 && todayPct < 100 && (
                  <div
                    className="absolute top-0 bottom-0 w-px bg-primary/40 pointer-events-none"
                    style={{ left: `${todayPct}%` }}
                  />
                )}
              </div>
              <div className="w-10 shrink-0 text-right">
                <span className={`text-[9px] font-mono ${isCritical ? "text-orange-400" : "text-muted-foreground/50"}`}>
                  {isFinite(float) ? `${float.toFixed(0)}d` : ""}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center gap-4 pt-3 border-t border-border/30 flex-wrap">
        {[
          { color: "bg-green-400/70", label: "Complete" },
          { color: "bg-primary/70", label: "In Progress" },
          { color: "bg-orange-400/70", label: "Critical Path (0 float)" },
          { color: "bg-red-400/70", label: "Late" },
          { color: "bg-slate-500/50", label: "Not Started" },
        ].map(l => (
          <div key={l.label} className="flex items-center gap-1.5">
            <div className={`w-3 h-2 rounded-sm ${l.color}`} />
            <span className="text-[9px] font-mono text-muted-foreground">{l.label}</span>
          </div>
        ))}
        {todayPct > 0 && todayPct < 100 && (
          <div className="flex items-center gap-1.5">
            <div className="w-px h-3 bg-primary/60" />
            <span className="text-[9px] font-mono text-primary/60">Today</span>
          </div>
        )}
      </div>
    </div>
  );
}

function MilestoneTracker({ milestones }: { milestones: any[] }) {
  const today = new Date();
  const sorted = [...milestones].sort((a, b) => {
    const da = parseDate(a.date);
    const db = parseDate(b.date);
    if (!da && !db) return 0;
    if (!da) return 1;
    if (!db) return -1;
    return da.getTime() - db.getTime();
  });

  const overdueMs   = sorted.filter(m => { const d = parseDate(m.date); return m.status !== "TK_Complete" && d && d < today; });
  const urgentMs    = sorted.filter(m => { const d = parseDate(m.date); const days = d ? dateDiffDays(today, d) : null; return m.status !== "TK_Complete" && days !== null && days >= 0 && days <= 14; });
  const upcomingMs  = sorted.filter(m => { const d = parseDate(m.date); const days = d ? dateDiffDays(today, d) : null; return m.status !== "TK_Complete" && days !== null && days > 14; });

  return (
    <div className="space-y-2">
      {(overdueMs.length > 0 || urgentMs.length > 0 || upcomingMs.length > 0) && (
        <div className="flex items-center gap-3 pb-2 mb-1 border-b border-border/40 flex-wrap text-[11px] font-mono">
          {overdueMs.length > 0  && <span className="font-bold text-red-400">{overdueMs.length} overdue</span>}
          {urgentMs.length > 0   && <span className="font-bold text-orange-400">{urgentMs.length} due ≤14d</span>}
          {upcomingMs.length > 0 && <span className="text-muted-foreground">{upcomingMs.length} upcoming</span>}
        </div>
      )}
      {sorted.map((m, i) => {
        const d = parseDate(m.date);
        const days = d ? dateDiffDays(today, d) : null;
        const isPast = days !== null && days < 0;
        const isComplete = m.status === "TK_Complete";
        const isUrgent = days !== null && days >= 0 && days <= 14;

        return (
          <div key={i} className={`flex items-center gap-3 p-3 rounded-lg border transition-all ${
            isComplete ? "border-green-500/20 bg-green-500/5" :
            isUrgent ? "border-orange-500/30 bg-orange-500/5" :
            isPast ? "border-red-500/20 bg-red-500/5" :
            "border-border/50 bg-card"
          }`}>
            <Flag className={`w-3.5 h-3.5 shrink-0 ${
              isComplete ? "text-green-400" :
              isUrgent ? "text-orange-400" :
              isPast ? "text-red-400" : "text-muted-foreground"
            }`} />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-foreground truncate">{m.name}</p>
              {m.date && <p className="text-[10px] text-muted-foreground font-mono">{fmtDate(m.date)}</p>}
            </div>
            <div className="shrink-0 text-right">
              {isComplete ? (
                <Badge className="text-[9px] bg-green-500/20 text-green-400 border-green-500/30">Complete</Badge>
              ) : days !== null ? (
                <span className={`text-[10px] font-mono font-bold ${isPast ? "text-red-400" : isUrgent ? "text-orange-400" : "text-muted-foreground"}`}>
                  {isPast ? `${Math.abs(days)}d overdue` : days === 0 ? "TODAY" : `${days}d left`}
                </span>
              ) : (
                <span className="text-[10px] text-muted-foreground font-mono">No date</span>
              )}
            </div>
          </div>
        );
      })}
      {sorted.length === 0 && (
        <p className="text-xs text-muted-foreground text-center py-4">No milestones found in schedule</p>
      )}
    </div>
  );
}

export interface ActivityPreset {
  search?:        string;
  statusFilter?:  string;
  sortKey?:       "name" | "float" | "pct" | "status";
  sortDir?:       "asc" | "desc";
  criticalOnly?:  boolean;
  resetKey?:      number;  // bump to push preset into controls (e.g. metric clicked again)
}

function ActivityTable({ activities, onRowClick, preset }: {
  activities: any[]; onRowClick?: (taskCode: string) => void; preset?: ActivityPreset | null;
}) {
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<"name" | "float" | "pct" | "status">("float");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [criticalOnly, setCriticalOnly] = useState(false);
  const [nearCritOnly, setNearCritOnly] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);
  const today = new Date();

  // Apply a preset coming from a metric-card click. We watch resetKey so the
  // same preset can be re-applied (e.g. user opens, edits filters, then clicks
  // the metric again to reset back to it).
  useEffect(() => {
    if (!preset) return;
    if (preset.search       !== undefined) setSearch(preset.search);
    if (preset.statusFilter !== undefined) setStatusFilter(preset.statusFilter);
    if (preset.sortKey      !== undefined) setSortKey(preset.sortKey);
    if (preset.sortDir      !== undefined) setSortDir(preset.sortDir);
    if (preset.criticalOnly !== undefined) setCriticalOnly(preset.criticalOnly);
    setPage(1);
  }, [preset?.resetKey]);  // eslint-disable-line

  const enriched = useMemo(() => activities.map(a => {
    const end = parseDate(a.end);
    const isLate = a.status !== "TK_Complete" && end && end < today;
    const floatDays = parseFloat(a.float ?? "9999") / 8;
    const isCrit = isFinite(floatDays) && floatDays <= 0;
    const isNearCrit = isFinite(floatDays) && floatDays > 0 && floatDays <= 10;
    return { ...a, derivedStatus: isLate ? "LATE" : (a.status ?? "TK_NotStart"), _isCrit: isCrit, _nearCrit: isNearCrit };
  }), [activities]);

  const filtered = useMemo(() => {
    let rows = enriched;
    if (criticalOnly) rows = rows.filter(a => a._isCrit);
    if (nearCritOnly) rows = rows.filter(a => a._nearCrit);
    if (statusFilter !== "all") rows = rows.filter(a => a.derivedStatus === statusFilter);
    if (search.trim()) {
      const q = search.toLowerCase();
      rows = rows.filter(a => (a.name ?? "").toLowerCase().includes(q) || (a.code ?? "").toLowerCase().includes(q));
    }
    rows = [...rows].sort((a, b) => {
      let va: any, vb: any;
      if (sortKey === "float") { va = parseFloat(a.float ?? "9999"); vb = parseFloat(b.float ?? "9999"); }
      else if (sortKey === "pct") { va = parseFloat(a.pct ?? "0"); vb = parseFloat(b.pct ?? "0"); }
      else if (sortKey === "status") { va = a.derivedStatus; vb = b.derivedStatus; }
      else { va = (a.name ?? "").toLowerCase(); vb = (b.name ?? "").toLowerCase(); }
      if (va < vb) return sortDir === "asc" ? -1 : 1;
      if (va > vb) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return rows;
  }, [enriched, search, sortKey, sortDir, statusFilter, criticalOnly, nearCritOnly]);

  // Reset to page 1 when the filtered set shrinks below our current page.
  useEffect(() => { setPage(1); }, [search, statusFilter, criticalOnly, nearCritOnly, sortKey, sortDir, pageSize]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage   = Math.min(page, totalPages);
  const visible    = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);
  const startIdx   = filtered.length === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIdx     = Math.min(safePage * pageSize, filtered.length);

  function toggleSort(key: typeof sortKey) {
    if (sortKey === key) setSortDir(d => d === "asc" ? "desc" : "asc");
    else { setSortKey(key); setSortDir("asc"); }
  }

  const SortBtn = ({ k, label }: { k: typeof sortKey; label: string }) => (
    <button onClick={() => toggleSort(k)} className="flex items-center gap-0.5 hover:text-foreground transition-colors">
      {label} <ArrowUpDown className={`w-2.5 h-2.5 ${sortKey === k ? "text-primary" : "opacity-40"}`} />
    </button>
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
          <Input value={search} onChange={e => setSearch(e.target.value)}
            placeholder="Search activities…"
            className="pl-8 h-8 text-xs bg-background/50" />
        </div>
        <select
          value={statusFilter}
          onChange={e => setStatusFilter(e.target.value)}
          className="h-8 text-xs bg-background border border-input rounded-md px-2 text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Status</option>
          <option value="TK_Complete">Complete</option>
          <option value="TK_Active">In Progress</option>
          <option value="TK_NotStart">Not Started</option>
          <option value="LATE">Late</option>
        </select>
        <button
          type="button"
          onClick={() => { setCriticalOnly(v => !v); setNearCritOnly(false); }}
          className={`h-8 px-2.5 rounded-md border text-[11px] font-mono uppercase tracking-wider transition-colors ${
            criticalOnly
              ? "bg-orange-500/15 border-orange-500/40 text-orange-400"
              : "bg-background border-input text-muted-foreground hover:text-foreground"
          }`}
          title="Show only zero-float (critical-path) activities"
        >
          Critical
        </button>
        <button
          type="button"
          onClick={() => { setNearCritOnly(v => !v); setCriticalOnly(false); }}
          className={`h-8 px-2.5 rounded-md border text-[11px] font-mono uppercase tracking-wider transition-colors ${
            nearCritOnly
              ? "bg-amber-500/15 border-amber-500/40 text-amber-400"
              : "bg-background border-input text-muted-foreground hover:text-foreground"
          }`}
          title="Show activities with 1–10 days float — the watch zone"
        >
          ≤10d float
        </button>
        <span className="text-[10px] text-muted-foreground font-mono ml-1">{filtered.length.toLocaleString()} activities</span>
        {(criticalOnly || nearCritOnly || statusFilter !== "all" || search.trim()) && (
          <button
            type="button"
            onClick={() => { setSearch(""); setStatusFilter("all"); setCriticalOnly(false); setNearCritOnly(false); }}
            className="text-[10px] text-muted-foreground hover:text-foreground underline ml-1"
          >
            clear
          </button>
        )}
      </div>

      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-xs min-w-[640px]">
          <thead>
            <tr className="border-b border-border bg-muted/30">
              <th className="text-left p-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                <SortBtn k="name" label="Activity" />
              </th>
              <th className="text-left p-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                <SortBtn k="status" label="Status" />
              </th>
              <th className="text-left p-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Start</th>
              <th className="text-left p-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">Finish</th>
              <th className="text-right p-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                <SortBtn k="pct" label="% Done" />
              </th>
              <th className="text-right p-3 font-mono text-[10px] text-muted-foreground uppercase tracking-wider">
                <SortBtn k="float" label="Float (d)" />
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {visible.map((a, i) => {
              const m = STATUS_META[a.derivedStatus] ?? STATUS_META.TK_NotStart;
              const float = parseFloat(a.float ?? "9999") / 8;
              const isCrit = isFinite(float) && float <= 0;
              const clickable = !!(onRowClick && a.code);
              return (
                <tr key={i}
                  onClick={clickable ? () => onRowClick!(a.code) : undefined}
                  className={`hover:bg-muted/20 transition-colors ${isCrit ? "bg-orange-500/3" : ""} ${clickable ? "cursor-pointer" : ""}`}>
                  <td className="p-3">
                    <div className="flex items-center gap-2">
                      {isCrit && <AlertCircle className="w-3 h-3 text-orange-400 shrink-0" />}
                      <span className="text-foreground/80">{a.name}</span>
                      {clickable && <span className="text-[9px] font-mono text-muted-foreground/60 ml-1">[{a.code}]</span>}
                    </div>
                  </td>
                  <td className="p-3">
                    <div className="flex items-center gap-1.5">
                      <div className={`w-1.5 h-1.5 rounded-full ${m.dot}`} />
                      <span className={m.color}>{m.label}</span>
                    </div>
                  </td>
                  <td className="p-3 font-mono text-muted-foreground">{fmtDate(a.start)}</td>
                  <td className="p-3 font-mono text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <span>{fmtDate(a.end)}</span>
                      {a.derivedStatus === "LATE" && (() => {
                        const endD = parseDate(a.end);
                        const od = endD ? dateDiffDays(endD, today) : 0;
                        return od > 0 ? <span className="text-[9px] font-bold text-red-400">+{od}d</span> : null;
                      })()}
                    </div>
                  </td>
                  <td className="p-3 text-right">
                    <div className="flex items-center justify-end gap-2">
                      <div className="w-12 h-1.5 bg-border/50 rounded-full overflow-hidden">
                        <div className="h-full bg-primary/60 rounded-full" style={{ width: `${parseFloat(a.pct ?? "0")}%` }} />
                      </div>
                      <span className="font-mono text-foreground/70 w-8">{parseFloat(a.pct ?? "0").toFixed(0)}%</span>
                    </div>
                  </td>
                  <td className="p-3 text-right font-mono">
                    <span className={isCrit ? "text-orange-400 font-bold" : "text-muted-foreground"}>
                      {isFinite(float) ? Math.round(float) : "∞"}
                    </span>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground text-xs">
                  No activities match your search
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination footer — always rendered so the controls live in a stable spot */}
      {filtered.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50">
          <p className="text-[10px] text-muted-foreground font-mono">
            Showing <span className="text-foreground">{startIdx.toLocaleString()}–{endIdx.toLocaleString()}</span> of <span className="text-foreground">{filtered.length.toLocaleString()}</span>
          </p>
          <div className="flex items-center gap-1">
            <select
              value={pageSize}
              onChange={e => setPageSize(parseInt(e.target.value, 10))}
              className="h-7 text-[11px] bg-background border border-input rounded px-1.5 text-foreground"
              title="Rows per page"
            >
              {[25, 50, 100, 200, 500].map(n => <option key={n} value={n}>{n}/page</option>)}
            </select>
            <button
              type="button"
              onClick={() => setPage(1)}
              disabled={safePage <= 1}
              className="h-7 px-2 rounded border border-input text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
              title="First page"
            >« First</button>
            <button
              type="button"
              onClick={() => setPage(p => Math.max(1, p - 1))}
              disabled={safePage <= 1}
              className="h-7 px-2 rounded border border-input text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
            >‹ Prev</button>
            <span className="text-[11px] text-foreground/80 font-mono px-2 min-w-[80px] text-center">
              Page {safePage} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() => setPage(p => Math.min(totalPages, p + 1))}
              disabled={safePage >= totalPages}
              className="h-7 px-2 rounded border border-input text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
            >Next ›</button>
            <button
              type="button"
              onClick={() => setPage(totalPages)}
              disabled={safePage >= totalPages}
              className="h-7 px-2 rounded border border-input text-[11px] text-muted-foreground hover:text-foreground disabled:opacity-30 disabled:cursor-not-allowed"
              title="Last page"
            >Last »</button>
          </div>
        </div>
      )}
    </div>
  );
}

function SweepBadge({ status }: { status: "pass" | "warn" | "fail" | "inconclusive" }) {
  const map = {
    pass:         { label: "PASS", cls: "bg-green-500/15 text-green-400 border-green-500/30" },
    warn:         { label: "WARN", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
    fail:         { label: "FAIL", cls: "bg-red-500/15 text-red-400 border-red-500/30" },
    inconclusive: { label: "N/A",  cls: "bg-slate-500/15 text-slate-400 border-slate-500/30" },
  } as const;
  const m = map[status];
  return <span className={`inline-block px-2 py-0.5 rounded text-[9px] font-mono font-bold border ${m.cls}`}>{m.label}</span>;
}

function RegCompliancePanel({ data }: { data: RegComplianceResult }) {
  const SEV_STYLES: Record<RegSeverity, { badge: string; row: string; dot: string }> = {
    critical: { badge: "bg-red-500/20 text-red-400 border-red-500/40",       row: "border-red-500/20",     dot: "bg-red-400"    },
    high:     { badge: "bg-orange-500/20 text-orange-400 border-orange-500/40", row: "border-orange-500/20", dot: "bg-orange-400" },
    medium:   { badge: "bg-amber-500/20 text-amber-300 border-amber-500/30",  row: "border-amber-500/20",   dot: "bg-amber-300"  },
    low:      { badge: "bg-slate-500/20 text-slate-400 border-slate-500/30",  row: "border-border",          dot: "bg-slate-500"  },
  };
  const STATUS_LABEL: Record<RegStatus, string> = {
    late: "LATE", "at-risk": "AT RISK", "on-track": "ON TRACK", complete: "COMPLETE",
  };
  const STATUS_COLOR: Record<RegStatus, string> = {
    late: "text-red-400", "at-risk": "text-amber-300", "on-track": "text-green-400", complete: "text-slate-400",
  };

  if (!data.items.length) {
    return (
      <div className="flex items-start gap-3 p-4 rounded-xl border border-border bg-muted/5 text-sm">
        <ShieldCheck className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <div>
          <p className="text-foreground font-medium mb-1">No nuclear D&D regulatory keywords detected</p>
          <p className="text-muted-foreground text-xs leading-relaxed">
            Upload a Primavera XER with activity names containing MARSSIM, FSS, ALARA, DCGL, LTP, PSDAR, ISFSI, LLRW, DSAR, or similar nuclear D&D terms to see regulatory compliance mapping.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 p-3 rounded-xl border border-orange-500/20 bg-orange-500/5">
        <Gavel className="w-4 h-4 text-orange-400 shrink-0" />
        <span className="text-xs font-mono text-orange-300 font-bold">{data.summary}</span>
        {data.criticalCount > 0 && (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-red-500/20 text-red-400 border border-red-500/40">
            {data.criticalCount} CRITICAL
          </span>
        )}
        {data.highCount > 0 && (
          <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-orange-500/20 text-orange-400 border border-orange-500/40">
            {data.highCount} HIGH
          </span>
        )}
      </div>

      <div className="space-y-2">
        {data.items.map((item, i) => {
          const s = SEV_STYLES[item.severity];
          return (
            <div key={i} className={`rounded-xl border ${s.row} bg-card/60 p-3`}>
              <div className="flex flex-wrap items-start justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <div className={`w-1.5 h-1.5 rounded-full shrink-0 mt-0.5 ${s.dot}`} />
                  <p className="text-xs font-bold text-foreground truncate">{item.activityName}</p>
                  {item.activityCode && (
                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">[{item.activityCode}]</span>
                  )}
                  {item.isCritical && (
                    <span className="text-[9px] font-mono font-bold text-orange-400 shrink-0">CP</span>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className={`text-[9px] font-mono font-bold ${STATUS_COLOR[item.status]}`}>
                    {STATUS_LABEL[item.status]}{item.daysLate > 0 ? ` +${item.daysLate}d` : ""}
                  </span>
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${s.badge}`}>
                    {item.severity.toUpperCase()}
                  </span>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 mb-1.5">
                <span className="text-[10px] font-mono text-primary font-bold">{item.cfr}</span>
                <span className="text-[10px] font-mono text-muted-foreground">{item.regulation}</span>
                <span className="text-[10px] text-muted-foreground">Completion: {item.pct}%</span>
              </div>
              <p className="text-[11px] text-muted-foreground leading-relaxed">{item.risk}</p>
            </div>
          );
        })}
      </div>

      <p className="text-[10px] font-mono text-muted-foreground">
        Mapping based on activity-name keyword analysis. Verify against the site-specific Radiological Survey Plan, NRC license conditions, and applicable NUREG guidance. Not a substitute for legal counsel.
      </p>
    </div>
  );
}

function LogicSweepPanel({ sweep }: { sweep: SweepResult }) {
  const gradeColor =
    sweep.integrityScore >= 85 ? "text-green-400" :
    sweep.integrityScore >= 65 ? "text-amber-300"  : "text-red-400";
  const ringColor =
    sweep.integrityScore >= 85 ? "#10b981" :
    sweep.integrityScore >= 65 ? "#f59e0b" : "#ef4444";

  const STATUS_ORDER: Record<string, number> = { fail: 0, warn: 1, pass: 2, inconclusive: 3 };
  const sortedChecks = [...sweep.checks].sort(
    (a, b) => (STATUS_ORDER[a.status] ?? 4) - (STATUS_ORDER[b.status] ?? 4)
  );

  const rowAccent: Record<string, string> = {
    fail:         "border-l-2 border-l-red-500  bg-red-500/[0.04]",
    warn:         "border-l-2 border-l-amber-400 bg-amber-400/[0.04]",
    pass:         "border-l-2 border-l-green-500/30",
    inconclusive: "border-l-2 border-l-border/30",
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 md:grid-cols-5 gap-3">
        <div className="md:col-span-1 flex flex-col items-center justify-center bg-background/50 border border-border rounded-xl p-4">
          <div className={`text-4xl font-mono font-extrabold ${gradeColor}`} style={{ color: ringColor }}>
            {sweep.integrityScore}
          </div>
          <div className="text-[10px] font-mono uppercase tracking-wider mt-1" style={{ color: ringColor }}>
            Grade {sweep.grade}
          </div>
          <div className="text-[9px] text-muted-foreground font-mono mt-1">DCMA Integrity</div>
        </div>
        <div className="md:col-span-4 grid grid-cols-2 sm:grid-cols-4 gap-2">
          <div className="bg-red-500/[0.06] border border-red-500/20 rounded-xl p-3">
            <div className="text-[9px] font-mono uppercase text-red-400/70">Fail</div>
            <div className="text-xl font-mono font-bold text-red-400">{sweep.counts.fail}</div>
            <div className="text-[9px] text-red-400/50 font-mono">action required</div>
          </div>
          <div className="bg-amber-400/[0.06] border border-amber-400/20 rounded-xl p-3">
            <div className="text-[9px] font-mono uppercase text-amber-300/70">Warn</div>
            <div className="text-xl font-mono font-bold text-amber-300">{sweep.counts.warn}</div>
            <div className="text-[9px] text-amber-300/50 font-mono">review recommended</div>
          </div>
          <div className="bg-background/50 border border-border rounded-xl p-3">
            <div className="text-[9px] font-mono uppercase text-muted-foreground">Pass</div>
            <div className="text-xl font-mono font-bold text-green-400">{sweep.counts.pass}</div>
            <div className="text-[9px] text-green-400/50 font-mono">no issues</div>
          </div>
          <div className="bg-background/50 border border-border rounded-xl p-3">
            <div className="text-[9px] font-mono uppercase text-muted-foreground">N/A</div>
            <div className="text-xl font-mono font-bold text-slate-400">{sweep.counts.inconclusive}</div>
            <div className="text-[9px] text-muted-foreground/40 font-mono">needs baseline</div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-xs min-w-[640px]">
          <thead className="bg-muted/30">
            <tr>
              <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Check</th>
              <th className="text-right p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Measured</th>
              <th className="text-left p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Target</th>
              <th className="text-center p-2.5 font-mono text-[10px] text-muted-foreground uppercase">Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border/50">
            {sortedChecks.map(c => (
              <tr key={c.id} className={`hover:brightness-110 align-top ${rowAccent[c.status] ?? ""}`}>
                <td className="p-2.5">
                  <div className={`font-medium ${c.status === "fail" ? "text-red-300" : c.status === "warn" ? "text-amber-200" : "text-foreground"}`}>{c.name}</div>
                  <div className="text-[10px] text-muted-foreground mt-0.5 leading-snug">{c.description}</div>
                  {c.note && <div className="text-[10px] text-muted-foreground/80 font-mono mt-1">↳ {c.note}</div>}
                  {(c.offenders?.length ?? 0) > 0 && (c.status === "fail" || c.status === "warn") && (
                    <details className="mt-1.5">
                      <summary className={`text-[10px] font-mono cursor-pointer hover:underline ${c.status === "fail" ? "text-red-400" : "text-amber-400"}`}>
                        Show {c.offenders!.length} offending activit{c.offenders!.length === 1 ? "y" : "ies"}
                      </summary>
                      <div className="mt-1 space-y-0.5 max-h-40 overflow-y-auto pl-2 border-l border-border">
                        {c.offenders!.map((o, i) => (
                          <div key={i} className="text-[10px] text-foreground/80 leading-tight">
                            <span className="font-mono text-muted-foreground">{o.code ?? "—"}</span>
                            {" · "}{o.name ?? "—"}
                            {o.detail && <span className="text-muted-foreground"> — {o.detail}</span>}
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </td>
                <td className="p-2.5 text-right font-mono text-foreground/80 whitespace-nowrap">{c.value}</td>
                <td className="p-2.5 font-mono text-[10px] text-muted-foreground">{c.target}</td>
                <td className="p-2.5 text-center"><SweepBadge status={c.status} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="text-[10px] text-muted-foreground font-mono leading-relaxed">
        Reference: DCMA 14-Point Schedule Assessment (DCMA-EA PAM 200.1) · also adopted by GAO-16-89G and DOE O 413.3B.
        Computed against data date <span className="text-foreground">{sweep.dataDate}</span>. Inconclusive checks are
        excluded from the score so a CSV upload isn't unfairly penalised for missing baseline data — upload an XER
        with a baseline to populate them.
      </p>
    </div>
  );
}

function Section({ title, icon: Icon, children, defaultOpen = true, badge, controlledOpen, onOpenChange }: {
  title: string; icon: React.ElementType; children: React.ReactNode; defaultOpen?: boolean; badge?: string;
  controlledOpen?: boolean; onOpenChange?: (open: boolean) => void;
}) {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const open = controlledOpen ?? internalOpen;
  const toggle = () => {
    const next = !open;
    if (onOpenChange) onOpenChange(next);
    if (controlledOpen === undefined) setInternalOpen(next);
  };
  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden">
      <button onClick={toggle} className="w-full flex items-center justify-between p-4 hover:bg-muted/20 transition-colors">
        <div className="flex items-center gap-2">
          <Icon className="w-4 h-4 text-primary" />
          <span className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">{title}</span>
          {badge && <Badge className="text-[9px] bg-primary/10 text-primary border-primary/20 font-mono">{badge}</Badge>}
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
      </button>
      {open && <div className="px-4 pb-4">{children}</div>}
    </div>
  );
}

const ACCEPTED = ".xer,.csv,.xlsx,.xls,.txt,.pdf,.docx,.doc";

export default function ScheduleSnapshot() {
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any | null>(null);
  const [filename, setFilename] = useState("");
  const [error, setError] = useState("");
  const [dragging, setDragging] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  // Schedule Intelligence state: snapshotId is set ONLY after a successful XER
  // upload that also persists to the schedule snapshot tables. We deliberately
  // do NOT fall back to result.id (which is the legacy analysis id) — that
  // would make drilldown/diff/chat panels call endpoints with a bogus id and
  // surface confusing 404s. CSV/PDF/legacy paths simply won't unlock the
  // intelligence panels.
  const snapshotId: string | null = result?.scheduleSnapshotId ?? null;
  const [drilldownCode, setDrilldownCode] = useState<string | null>(null);

  // Compare-picker and chat selection are persisted to the URL so leaving
  // the page and coming back (or sharing the link) reopens the same diff or
  // standalone snapshot view. URL is the single source of truth — we keep
  // `diff`/`chat` derived from it via useMemo rather than holding parallel
  // local state that could drift out of sync.
  const search = useSearch();
  const [, navigate] = useLocation();
  const urlParams = useMemo(() => new URLSearchParams(search), [search]);
  const urlFrom = urlParams.get("from");
  const urlTo   = urlParams.get("to");
  const urlAsk  = urlParams.get("ask");
  const urlWith = urlParams.get("with");
  const diff  = (urlFrom && urlTo && urlFrom !== urlTo) ? { fromId: urlFrom, toId: urlTo } : null;
  const chat  = urlAsk ? { snapshotId: urlAsk, compareWithId: urlWith || null } : null;

  // Push (not replace) so each Open/Compare/Close lands in browser history.
  // Pressing Back then closes the overlay — the natural expectation for any
  // panel-style UI that's already URL-addressable.
  const setDiff = useCallback((d: { fromId: string; toId: string } | null) => {
    const p = new URLSearchParams(search);
    p.delete("ask"); p.delete("with");
    if (d) { p.set("from", d.fromId); p.set("to", d.toId); }
    else   { p.delete("from"); p.delete("to"); }
    const qs = p.toString();
    navigate(qs ? `?${qs}` : "/schedule-snapshot");
  }, [search, navigate]);

  const setChat = useCallback((c: { snapshotId: string; compareWithId: string | null } | null) => {
    const p = new URLSearchParams(search);
    p.delete("from"); p.delete("to");
    if (c) {
      p.set("ask", c.snapshotId);
      if (c.compareWithId) p.set("with", c.compareWithId); else p.delete("with");
    } else { p.delete("ask"); p.delete("with"); }
    const qs = p.toString();
    navigate(qs ? `?${qs}` : "/schedule-snapshot");
  }, [search, navigate]);

  const [refreshKey, setRefreshKey] = useState(0);

  // ── Re-hydrate a saved snapshot back into the dashboard view ──────────────
  // The user clicked "Open" on a row in SavedSchedulesPanel (or arrived via a
  // shareable ?open=<id> URL). Pull the snapshot header + persisted activities
  // from the API and map them into the same `result` shape that fresh uploads
  // produce so every downstream component (KPIs, Gantt, status bar, activity
  // table, milestones) renders identically.
  const loadSavedSnapshot = useCallback(async (id: string) => {
    setLoading(true); setError(""); setResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/schedules/${id}`, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`Failed to load snapshot (${res.status})`);
      const { snapshot, activities } = await res.json();
      // Map DB-shape activities → UI-shape used by the rest of the page.
      const mapped = (activities ?? []).map((a: any) => ({
        name:          a.taskName,
        code:          a.taskCode,
        start:         a.startDate,
        end:           a.endDate,
        pct:           String(a.pctComplete ?? 0),
        float:         a.totalFloatHours != null ? String(a.totalFloatHours) : "9999",
        status:        a.status ?? "TK_NotStart",
        predecessors:  a.predecessors ?? 0,
        successors:    a.successors ?? 0,
        durationDays:  a.durationDays ?? 0,
        // Pass-through DCMA-relevant fields so the sweep can use them.
        baselineStartDate: a.baselineStartDate,
        baselineEndDate:   a.baselineEndDate,
        actualStartDate:   a.actualStartDate,
        actualEndDate:     a.actualEndDate,
        totalFloatHours:   a.totalFloatHours,
        isCritical:        a.isCritical,
        constraintType:    a.constraintType,
        constraintDate:    a.constraintDate,
        taskType:          a.taskType,
        wbsPath:           a.wbsPath,
      }));
      setResult({
        scheduleSnapshotId: snapshot.id,
        filename: snapshot.filename,
        fileType: "saved",
        project: {
          name:      snapshot.projectName ?? snapshot.label ?? snapshot.filename,
          planStart: snapshot.planStart,
          planEnd:   snapshot.planEnd,
        },
        uploadedAt:     snapshot.uploadedAt,
        summary:        snapshot.summary        ?? {},
        agents:         snapshot.agents         ?? [],
        consensus:      snapshot.consensus      ?? {},
        wbsSummary:     snapshot.wbsSummary     ?? [],
        resourceSummary: snapshot.resourceSummary ?? [],
        milestoneList:  snapshot.milestoneList  ?? [],
        allActivities:  mapped,
        criticalActivities: mapped.filter((a: any) => parseFloat(a.float) / 8 <= 0),
      });
      setFilename(snapshot.filename ?? "");
    } catch (e: any) {
      setError(e?.message ?? "Failed to open snapshot");
    } finally {
      setLoading(false);
    }
  }, []);

  // Auto-load on ?open=<id> so the URL is shareable / bookmarkable.
  const urlOpen = urlParams.get("open");
  useEffect(() => {
    if (urlOpen && urlOpen !== snapshotId) {
      loadSavedSnapshot(urlOpen);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [urlOpen]);

  // ── Derived activity list — declared here so sweep and regCompliance memos
  // can reference it without hitting the temporal dead zone. This is the
  // single source of truth; the later `const health` line reads from it too.
  const allActivities: any[] = result?.allActivities ?? [];

  // ── Late count — activities not complete whose end date is in the past.
  // Used by the stat box, the sticky band pill, and the alert strip.
  const lateCount = useMemo(() => {
    const today = new Date();
    return allActivities.filter(a => {
      const end = parseDate(a.end);
      return a.status !== "TK_Complete" && end && end < today;
    }).length;
  }, [allActivities]);

  // ── Near-critical count — not yet on critical path but ≤10 float days.
  // The "watch zone" every scheduler monitors. float is stored in hours
  // by Primavera (8 hr/day), so ≤10 days = float > 0 && float ≤ 80.
  const nearCriticalCount = useMemo(() => {
    return allActivities.filter(a => {
      const floatDays = parseFloat(a.float ?? "9999") / 8;
      return isFinite(floatDays) && floatDays > 0 && floatDays <= 10;
    }).length;
  }, [allActivities]);

  const lookaheadActivities = useMemo(() => {
    const t = new Date();
    const t30 = new Date(t.getTime() + 30 * 86400000);
    return allActivities
      .filter(a => {
        if (a.status === "TK_Complete") return false;
        const s = parseDate(a.start);
        return s && s > t && s <= t30;
      })
      .sort((a, b) => {
        const sa = parseDate(a.start)?.getTime() ?? Infinity;
        const sb = parseDate(b.start)?.getTime() ?? Infinity;
        return sa - sb;
      });
  }, [allActivities]);

  // ── DCMA 14-Point Logic Sweep — memoized, runs whenever activities change ─
  // Use the snapshot's own data date (XER lastRecalcDate, or the upload date
  // for saved snapshots) so reopened historical snapshots produce stable
  // results — without this, checks 9/11/13/14 drift every time the page loads.
  const sweep: SweepResult | null = useMemo(() => {
    if (!result?.allActivities || result.allActivities.length === 0) return null;
    const dataDate =
      result.project?.lastRecalcDate ??
      result.project?.dataDate ??
      result.uploadedAt ??
      null;
    return runScheduleLogicSweep(
      normalizeActivitiesForSweep(result.allActivities),
      {
        planStart: result.project?.planStart,
        planEnd:   result.project?.planEnd,
        dataDate,
      },
    );
  }, [result]);

  // ── Nuclear D&D Regulatory Compliance Mapping ─────────────────────────────
  const regCompliance = useMemo(
    () => (allActivities.length > 0 ? mapScheduleRegCompliance(allActivities) : null),
    [allActivities],
  );

  const processFiles = useCallback(async (files: File[]) => {
    const file = files[0];
    if (!file) return;
    setLoading(true);
    setError("");
    setResult(null);
    setFilename(file.name);

    try {
      const ext = file.name.split(".").pop()?.toLowerCase() ?? "";

      // ── Demo mode short-circuit ───────────────────────────────────────────
      // The /api/documents/parse-* endpoints require a valid JWT; the demo
      // session uses a synthetic "demo-bypass-token" that the server rejects
      // with 401. Instead of letting the prospect hit a "Parse failed: 401"
      // dead-end, return a realistic Elk Creek decommissioning schedule so
      // they see every panel of the UI light up — exactly what they would
      // get with a paid account.
      if (isDemoMode()) {
        await new Promise(r => setTimeout(r, 700)); // brief simulated parse
        setResult({ ...DEMO_SCHEDULE_SNAPSHOT, filename: file.name });
        return;
      }

      // Human-friendly error helper — turns bare HTTP codes into something
      // the user can actually act on instead of "Parse failed: 413".
      const explain = async (res: Response): Promise<string> => {
        const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
        if (res.status === 413) {
          return `File too large (${sizeMb} MB). The server accepts schedules up to 50 MB. Try exporting only the active WBS branch from Primavera, or compress the XER before uploading.`;
        }
        if (res.status === 401 || res.status === 403) {
          return "Your session expired. Sign in again and re-upload.";
        }
        if (res.status === 400) {
          try {
            const body = await res.json();
            return body?.message || body?.error || `Invalid file (${res.status}).`;
          } catch { return `Invalid file (${res.status}).`; }
        }
        if (res.status >= 500) {
          return `Server error while parsing the schedule (${res.status}). The file may contain an unsupported table. Try a CSV export as a fallback.`;
        }
        return `Parse failed: ${res.status}`;
      };

      if (ext === "xer") {
        const text = await file.text();
        const res = await fetch(
          `${API_BASE}/api/documents/parse-xer?filename=${encodeURIComponent(file.name)}`,
          { method: "POST", headers: { ...apiHeaders(), "Content-Type": "text/plain" }, body: text }
        );
        if (!res.ok) throw new Error(await explain(res));
        setResult(await res.json());
        setRefreshKey(k => k + 1);  // refresh the saved-schedules list
      } else if (["csv", "txt"].includes(ext)) {
        const text = await file.text();
        setResult(parseCsvSchedule(text));
      } else {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`${API_BASE}/api/documents/parse-universal`, {
          method: "POST",
          headers: apiHeaders(),
          body: fd,
        });
        if (!res.ok) throw new Error(await explain(res));
        const data = await res.json();
        setResult(data);
      }
    } catch (e: any) {
      setError(e.message ?? "Failed to parse schedule document");
    } finally {
      setLoading(false);
    }
  }, []);

  function parseCsvSchedule(text: string): any {
    const lines = text.trim().split(/\r?\n/);
    if (lines.length < 2) return null;
    const headers = lines[0].split(",").map(h => h.trim().toLowerCase().replace(/\s+/g, "_"));
    const rows = lines.slice(1).map(line => {
      const vals = line.split(",");
      return headers.reduce((obj, h, i) => ({ ...obj, [h]: vals[i]?.trim() ?? "" }), {} as Record<string, string>);
    });

    function findCol(...names: string[]) {
      return names.find(n => headers.includes(n)) ?? names[0];
    }
    const nameCol   = findCol("activity_name", "name", "task_name", "description", "activity");
    const startCol  = findCol("start", "start_date", "early_start");
    const finishCol = findCol("finish", "finish_date", "early_finish", "end", "end_date");
    const pctCol    = findCol("percent_complete", "pct_complete", "%_complete", "complete%", "done");
    const floatCol  = findCol("total_float", "float", "slack", "total_slack");
    const statusCol = findCol("status", "activity_status");

    const activities = rows.filter(r => r[nameCol]).map(r => {
      const rawStatus = (r[statusCol] ?? "").toUpperCase();
      let status = "TK_NotStart";
      if (rawStatus.includes("COMPL") || rawStatus === "C" || rawStatus === "DONE") status = "TK_Complete";
      else if (rawStatus.includes("PROGRESS") || rawStatus === "A" || rawStatus.includes("ACTIVE") || rawStatus === "WIP") status = "TK_Active";
      const pct = parseFloat(r[pctCol] ?? "0") || 0;
      if (pct >= 100) status = "TK_Complete";
      if (pct > 0 && pct < 100 && status === "TK_NotStart") status = "TK_Active";
      const floatRaw = parseFloat(r[floatCol] ?? "9999");
      return {
        name: r[nameCol],
        start: r[startCol] || null,
        end: r[finishCol] || null,
        pct: String(pct),
        float: isNaN(floatRaw) ? "9999" : String(floatRaw * 8),
        status,
        predecessors: 0,
        successors: 0,
        durationDays: 0,
      };
    });

    const complete = activities.filter(a => a.status === "TK_Complete").length;
    const active   = activities.filter(a => a.status === "TK_Active").length;
    const milestones = activities.filter(a => (a.name ?? "").toLowerCase().includes("milestone"));
    const avgCompletion = activities.length > 0
      ? Math.round(activities.reduce((s, a) => s + parseFloat(a.pct), 0) / activities.length)
      : 0;
    const health = Math.round((complete / (activities.length || 1)) * 40 + avgCompletion * 0.6);

    return {
      fileType: "csv",
      summary: {
        totalActivities: activities.length,
        criticalActivities: activities.filter(a => parseFloat(a.float) / 8 <= 0).length,
        milestones: milestones.length,
        avgCompletion,
        healthScore: Math.min(100, health),
      },
      allActivities: activities,
      criticalActivities: activities.filter(a => parseFloat(a.float) / 8 <= 0),
      milestoneList: milestones.map(m => ({ name: m.name, date: m.end, status: m.status })),
      project: { planStart: null, planEnd: null },
    };
  }

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files);
    if (files.length > 0) processFiles(files);
  }, [processFiles]);

  const health = result?.summary?.healthScore ?? 0;

  // ── Metric-card → Activity Table wiring ───────────────────────────────────
  const activityTableRef    = useRef<HTMLDivElement>(null);
  const milestoneSectionRef = useRef<HTMLDivElement>(null);
  const [activityTableOpen, setActivityTableOpen] = useState(false);
  const [activityPreset, setActivityPreset]       = useState<ActivityPreset | null>(null);

  const jumpToActivityTable = useCallback((preset: Omit<ActivityPreset, "resetKey">) => {
    setActivityPreset({ ...preset, resetKey: Date.now() });
    setActivityTableOpen(true);
    // Wait one frame for the Section to expand before scrolling.
    requestAnimationFrame(() => {
      activityTableRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    });
  }, []);

  const jumpToMilestones = useCallback(() => {
    milestoneSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, []);

  return (
    <div className="space-y-6 animate-in fade-in duration-500">
      <div>
        <h1 className="text-3xl font-display font-bold text-foreground">Schedule Snapshot</h1>
        <p className="text-muted-foreground mt-1 text-sm">
          Drop your Primavera XER or CSV — instant project health check. Late activities, critical path, DCMA 14-point logic, and NRC compliance in one view.
        </p>
      </div>

      {/* Executive band — Where we started, where we are, where we end. */}
      {result && (() => {
        const start  = parseDate(result.project?.planStart);
        const finish = parseDate(result.project?.planEnd);
        const today  = parseDate(result.project?.lastRecalcDate ?? result.project?.dataDate ?? result.uploadedAt) ?? new Date();
        const totalDays   = start && finish ? Math.max(1, dateDiffDays(start, finish)) : null;
        const elapsedDays = start ? Math.max(0, dateDiffDays(start, today)) : null;
        const remainDays  = finish ? dateDiffDays(today, finish) : null;
        const timePct = totalDays != null && elapsedDays != null
          ? Math.max(0, Math.min(100, Math.round((elapsedDays / totalDays) * 100)))
          : null;
        const workPct = Math.max(0, Math.min(100, Math.round(result.summary?.avgCompletion ?? 0)));
        const variance = timePct != null ? workPct - timePct : null; // + ahead / - behind
        const varianceColor =
          variance == null ? "text-muted-foreground"
          : variance >= 0  ? "text-green-400"
          : variance >= -10 ? "text-yellow-400"
          : "text-red-400";
        const varianceLabel =
          variance == null ? "—"
          : variance > 0  ? `${variance}pt ahead of plan`
          : variance < 0  ? `${Math.abs(variance)}pt behind plan`
          : "On plan";
        return (
          <div className="sticky top-2 z-20 rounded-2xl border border-border bg-card/95 backdrop-blur p-4 shadow-lg">
            <div className="flex items-center justify-between mb-3 gap-3 flex-wrap">
              <div className="flex items-center gap-2 min-w-0">
                <Flag className="w-4 h-4 text-primary shrink-0" />
                <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">Project Pulse</p>
                <span className="text-muted-foreground/40">·</span>
                <p className="text-xs font-bold text-foreground truncate">{result.project?.name ?? filename ?? "Project"}</p>
              </div>
              <div className="flex items-center gap-2">
                {lateCount > 0 && (
                  <span className="text-[10px] font-mono font-bold text-red-400 bg-red-400/10 border border-red-400/30 rounded-full px-2 py-0.5">
                    {lateCount} late
                  </span>
                )}
                {nearCriticalCount > 0 && (
                  <span className="text-[10px] font-mono font-bold text-amber-400 bg-amber-400/10 border border-amber-400/30 rounded-full px-2 py-0.5">
                    {nearCriticalCount} watch
                  </span>
                )}
                <span className={`text-[11px] font-mono font-bold ${varianceColor}`}>{varianceLabel}</span>
              </div>
            </div>

            {/* Start / Today / Finish stat row */}
            <div className="grid grid-cols-3 gap-3 mb-3">
              <div className="rounded-xl border border-border bg-background/60 p-3">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Where we started</p>
                <p className="text-base font-mono font-bold text-foreground mt-1">{fmtDate(result.project?.planStart)}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">Baseline start</p>
              </div>
              <div className="rounded-xl border border-primary/40 bg-primary/5 p-3">
                <p className="text-[9px] font-mono uppercase tracking-widest text-primary">Where we are</p>
                <p className="text-base font-mono font-bold text-primary mt-1">{fmtDate(today.toISOString())}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {workPct}% work complete{timePct != null ? ` · ${timePct}% time elapsed` : ""}
                </p>
              </div>
              <div className="rounded-xl border border-border bg-background/60 p-3">
                <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground">Where we end</p>
                <p className="text-base font-mono font-bold text-foreground mt-1">{fmtDate(result.project?.planEnd)}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">
                  {remainDays != null
                    ? remainDays >= 0
                      ? `${remainDays} day${remainDays === 1 ? "" : "s"} remaining`
                      : `${Math.abs(remainDays)} day${Math.abs(remainDays) === 1 ? "" : "s"} past finish`
                    : "Baseline finish"}
                </p>
              </div>
            </div>

            {/* Progress bar: work-complete vs time-elapsed */}
            {timePct != null && (
              <div className="space-y-1.5">
                <div className="relative h-2 rounded-full bg-muted/30 overflow-hidden">
                  {/* time elapsed (background marker) */}
                  <div
                    className="absolute inset-y-0 left-0 bg-muted-foreground/30"
                    style={{ width: `${timePct}%` }}
                    aria-label={`Time elapsed ${timePct}%`}
                  />
                  {/* work complete (foreground) */}
                  <div
                    className={`absolute inset-y-0 left-0 ${variance != null && variance < -5 ? "bg-red-400" : variance != null && variance < 0 ? "bg-yellow-400" : "bg-primary"}`}
                    style={{ width: `${workPct}%` }}
                    aria-label={`Work complete ${workPct}%`}
                  />
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-muted-foreground">
                  <span><span className="inline-block w-2 h-2 rounded-full bg-primary mr-1 align-middle" />Work complete</span>
                  <span><span className="inline-block w-2 h-2 rounded-full bg-muted-foreground/40 mr-1 align-middle" />Time elapsed</span>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {/* Tier 2: Saved Schedules / Baseline library + Compare picker */}
      <SavedSchedulesPanel
        currentId={snapshotId}
        refreshKey={refreshKey}
        initialFromId={urlFrom}
        initialToId={urlTo}
        onCompare={(fromId, toId) => setDiff({ fromId, toId })}
        onAsk={(sid, cid) => { if (sid) setChat({ snapshotId: sid, compareWithId: cid ?? null }); }}
        onOpen={(sid) => {
          // Just update the URL — the urlOpen effect below owns the actual
          // fetch so we have a single load path and no duplicate requests.
          const p = new URLSearchParams(search);
          p.delete("from"); p.delete("to"); p.delete("ask"); p.delete("with");
          p.set("open", sid);
          navigate(`?${p.toString()}`);
        }}
        onDeleted={(id) => { if (id === snapshotId) { setResult(null); setFilename(""); } }}
        onProjectCreated={(newProjectId) => { window.location.href = `/projects/${newProjectId}`; }}
      />

      {/* Tier 2: Diff results */}
      {diff && <DiffPanel fromId={diff.fromId} toId={diff.toId} onClose={() => setDiff(null)} />}

      {/* Tier 3: Natural-language Q&A */}
      {chat && <SchedulesChat snapshotId={chat.snapshotId} compareWithId={chat.compareWithId} onClose={() => setChat(null)} />}

      {/* Tier 1: Activity drilldown drawer */}
      {drilldownCode && snapshotId && (
        <ActivityDrilldown snapshotId={snapshotId} taskCode={drilldownCode} onClose={() => setDrilldownCode(null)} />
      )}

      {/* Pipeline context */}
      <div className="flex flex-wrap gap-2 items-center text-xs">
        <div className="flex items-center gap-1.5 bg-muted/20 border border-border rounded-full px-3 py-1.5 text-muted-foreground">
          <Info className="w-3 h-3" />
          <span>This feeds</span>
        </div>
        <span className="text-muted-foreground/50">→</span>
        <a href="/program-dashboard" className="flex items-center gap-1.5 bg-primary/10 border border-primary/30 rounded-full px-3 py-1.5 text-primary font-medium hover:bg-primary/20 transition-colors">
          <BarChart3 className="w-3 h-3" />
          Program Dashboard SPI/CPI
        </a>
        <span className="text-muted-foreground/30 text-[10px] ml-1 hidden sm:inline">
          The health score from this snapshot is used alongside EVM period entries to calculate your project's schedule performance index.
        </span>
      </div>

      {!result && (
        <label
          className={`block w-full border-2 border-dashed rounded-2xl p-12 text-center cursor-pointer transition-all duration-300 ${
            dragging ? "border-primary/80 bg-primary/10 scale-[1.01]" : "border-border hover:border-primary/40 hover:bg-primary/5"
          }`}
          onDragOver={e => { e.preventDefault(); setDragging(true); }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <input ref={fileRef} type="file" className="sr-only" accept={ACCEPTED} onChange={e => {
            const files = Array.from(e.target.files ?? []);
            if (files.length > 0) processFiles(files);
            e.target.value = "";
          }} disabled={loading} />
          <div className="flex flex-col items-center gap-4">
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center transition-all ${
              dragging ? "bg-primary/20 shadow-[0_0_24px_rgba(0,255,200,0.3)]" : "bg-muted"
            }`}>
              {loading
                ? <div className="w-7 h-7 rounded-full border-2 border-primary border-t-transparent animate-spin" />
                : <Upload className={`w-8 h-8 ${dragging ? "text-primary" : "text-muted-foreground"}`} />
              }
            </div>
            <div>
              <p className="text-base font-bold text-foreground mb-1">
                {loading ? "Parsing schedule…" : "Drop your schedule file here"}
              </p>
              <p className="text-sm text-muted-foreground mb-3">
                {loading ? "Extracting activities, milestones, and critical path…" : "Supports Primavera XER, CSV, Excel, PDF, or Word"}
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                {[
                  { icon: <FileCode2 className="w-3 h-3" />, label: "Primavera XER", color: "text-cyan-400" },
                  { icon: <FileSpreadsheet className="w-3 h-3" />, label: "CSV / Excel", color: "text-green-400" },
                  { icon: <FileText className="w-3 h-3" />, label: "PDF / Word", color: "text-blue-400" },
                ].map(ft => (
                  <span key={ft.label} className={`text-[10px] font-mono px-2 py-1 rounded-full border border-border bg-background/50 flex items-center gap-1 ${ft.color}`}>
                    {ft.icon} {ft.label}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </label>
      )}

      {error && (
        <div className="flex items-start gap-3 p-4 rounded-xl bg-destructive/10 border border-destructive/30">
          <AlertTriangle className="w-5 h-5 text-destructive shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-destructive">Parse failed</p>
            <p className="text-xs text-muted-foreground mt-0.5">{error}</p>
          </div>
          <button onClick={() => setError("")} className="ml-auto text-muted-foreground hover:text-foreground">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {result && (
        <div className="space-y-5">
          <div className="flex items-center justify-between p-4 bg-card border border-border rounded-xl">
            <div className="flex items-center gap-3">
              <FileCode2 className="w-4 h-4 text-primary" />
              <div>
                <p className="text-sm font-bold text-foreground">{filename}</p>
                <p className="text-[10px] text-muted-foreground font-mono">
                  {result.summary?.totalActivities ?? allActivities.length} activities ·{" "}
                  {result.project?.planStart ? `${fmtDate(result.project.planStart)} → ${fmtDate(result.project.planEnd)}` : "Schedule parsed"}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => exportScheduleBriefing(result, filename, sweep ?? undefined)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-primary/40 bg-primary/10 text-xs text-primary hover:bg-primary/20 hover:border-primary/60 transition-all font-medium"
                title="Open a print-ready intelligence briefing (cover sheet, KPIs, Gantt, DCMA 14-point sweep, critical path, milestones, AI findings)"
              >
                <Printer className="w-3.5 h-3.5" /> Export Briefing
              </button>
              {sweep && (
                <button
                  onClick={() => exportScheduleLogicSweep(sweep, filename, result.project?.name)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 text-xs text-amber-300 hover:bg-amber-500/20 hover:border-amber-500/60 transition-all font-medium"
                  title="Open a print-ready DCMA 14-Point Schedule Logic Sweep (scorecard + offending activities by check)"
                >
                  <FileSearch className="w-3.5 h-3.5" /> Export Logic Sweep
                </button>
              )}
              {regCompliance && regCompliance.items.length > 0 && (
                <button
                  onClick={() => exportRegCompliancePDF(result, filename, regCompliance, sweep ?? null)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-orange-500/40 bg-orange-500/10 text-xs text-orange-300 hover:bg-orange-500/20 hover:border-orange-500/60 transition-all font-medium"
                  title="Export a Nuclear D&D Regulatory Compliance Brief — maps schedule activities to 10 CFR / NUREG citations with severity ratings"
                >
                  <Gavel className="w-3.5 h-3.5" /> Compliance Brief
                </button>
              )}
              <button
                onClick={() => { setResult(null); setFilename(""); setError(""); }}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
              >
                <RefreshCw className="w-3.5 h-3.5" /> New file
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div className="md:col-span-1 flex flex-col items-center justify-center bg-card border border-border rounded-xl p-6">
              <HealthRing score={health} />
              <p className="text-[10px] text-muted-foreground font-mono mt-3 text-center">Schedule Health Score</p>
            </div>
            <div className="md:col-span-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
              <StatBox
                icon={Activity}
                label="Total Activities"
                value={result.summary?.totalActivities ?? allActivities.length}
                hint="View all"
                onClick={allActivities.length > 0
                  ? () => jumpToActivityTable({ search: "", statusFilter: "all", criticalOnly: false, sortKey: "float", sortDir: "asc" })
                  : undefined}
              />
              <StatBox
                icon={AlertTriangle}
                label="Critical Path"
                value={result.summary?.criticalActivities ?? 0}
                color="text-orange-400"
                hint="View critical"
                onClick={allActivities.length > 0
                  ? () => jumpToActivityTable({ search: "", statusFilter: "all", criticalOnly: true, sortKey: "float", sortDir: "asc" })
                  : undefined}
              />
              <StatBox
                icon={Flag}
                label="Milestones"
                value={result.summary?.milestones ?? result.milestoneList?.length ?? 0}
                color="text-cyan-400"
                hint={(result.milestoneList?.length ?? 0) > 0 ? "View tracker" : undefined}
                onClick={(result.milestoneList?.length ?? 0) > 0 ? jumpToMilestones : undefined}
              />
              <StatBox
                icon={AlertTriangle}
                label="Late Activities"
                value={lateCount}
                color={lateCount > 0 ? "text-red-400" : "text-green-400"}
                hint={lateCount > 0 ? "View late" : "All on track"}
                onClick={allActivities.length > 0
                  ? () => jumpToActivityTable({ search: "", statusFilter: lateCount > 0 ? "LATE" : "all", criticalOnly: false, sortKey: "float", sortDir: "asc" })
                  : undefined}
              />
            </div>
          </div>

          {allActivities.length > 0 && (
            <div className="bg-card border border-border rounded-xl p-5 space-y-3">
              <p className="text-xs font-mono font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
                <BarChart3 className="w-3.5 h-3.5 text-primary" /> Activity Status
              </p>
              <StatusBar activities={allActivities} />
            </div>
          )}

          {/* Critical issue alert strip — shown whenever DCMA flags failures,
               so operators see the problems without scrolling to the sweep section */}
          {sweep && sweep.counts.fail > 0 && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/[0.07] p-4">
              <div className="flex items-center gap-2 mb-2.5">
                <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
                <p className="text-xs font-mono font-bold text-red-400">
                  {sweep.counts.fail} schedule logic issue{sweep.counts.fail !== 1 ? "s" : ""} — see DCMA Health Check below for full detail
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {sweep.checks.filter(c => c.status === "fail").map(c => (
                  <span key={c.id} className="text-[10px] font-mono px-2 py-1 rounded-full border border-red-400/30 bg-red-400/10 text-red-300">
                    {c.name} · {c.value}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* 0 — 30-Day Lookahead: what starts in the next 30 days */}
          {lookaheadActivities.length > 0 && (
            <Section
              title="30-Day Lookahead"
              icon={Calendar}
              defaultOpen={true}
              badge={`${lookaheadActivities.length} starting`}
            >
              <div className="pt-2 overflow-x-auto">
                <table className="w-full text-[11px]">
                  <thead>
                    <tr className="border-b border-border/50">
                      <th className="text-left p-2 font-mono text-muted-foreground uppercase tracking-wider">Activity</th>
                      <th className="text-left p-2 font-mono text-muted-foreground uppercase tracking-wider">Starts</th>
                      <th className="text-left p-2 font-mono text-muted-foreground uppercase tracking-wider">Status</th>
                      <th className="text-right p-2 font-mono text-muted-foreground uppercase tracking-wider">Float (d)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {lookaheadActivities.slice(0, 15).map((a: any, i: number) => {
                      const floatH = parseFloat(a.float ?? "");
                      const floatDays = isFinite(floatH) ? Math.round(floatH / 8) : null;
                      const isCrit     = floatDays !== null && floatDays <= 0;
                      const isNearCrit = floatDays !== null && floatDays > 0 && floatDays <= 10;
                      const sm = STATUS_META[a.status ?? "TK_NotStart"] ?? STATUS_META.TK_NotStart;
                      const s = parseDate(a.start);
                      const daysOut = s ? dateDiffDays(new Date(), s) : null;
                      return (
                        <tr key={i} className="border-b border-border/30 hover:bg-primary/5 transition-colors">
                          <td className="p-2">
                            <div className="flex flex-col gap-0.5">
                              <span className="font-mono text-[10px] text-muted-foreground/70">{a.code}</span>
                              <span className="text-foreground/90 leading-tight">{a.name}</span>
                            </div>
                          </td>
                          <td className="p-2 font-mono text-muted-foreground whitespace-nowrap">
                            <div className="flex flex-col gap-0.5">
                              <span>{fmtDate(a.start)}</span>
                              {daysOut !== null && <span className="text-[9px] text-muted-foreground/50">in {daysOut}d</span>}
                            </div>
                          </td>
                          <td className="p-2">
                            <div className="flex items-center gap-1.5">
                              <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${sm.dot}`} />
                              <span className={sm.color}>{sm.label}</span>
                            </div>
                          </td>
                          <td className="p-2 text-right font-mono">
                            <span className={isCrit ? "text-orange-400 font-bold" : isNearCrit ? "text-amber-400" : "text-muted-foreground"}>
                              {floatDays !== null ? floatDays : "—"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {lookaheadActivities.length > 15 && (
                  <p className="text-[10px] text-muted-foreground font-mono pt-2 pl-2">
                    +{lookaheadActivities.length - 15} more — use Activity Table to view all
                  </p>
                )}
              </div>
            </Section>
          )}

          {/* 1 — Schedule timeline: visual-first for operators */}
          {allActivities.length > 0 && (
            <Section
              title="Schedule Timeline"
              icon={Calendar}
              defaultOpen={true}
              badge={`Top ${Math.min(25, allActivities.filter(a => a.start && a.end).length)} by Float`}
            >
              <div className="pt-2">
                <GanttSnapshot activities={allActivities} project={result.project} />
              </div>
            </Section>
          )}

          {/* 2 — Milestones: actionable dates, what's due next */}
          {(result.milestoneList?.length ?? 0) > 0 && (
            <div ref={milestoneSectionRef}>
              <Section title="Milestone Tracker" icon={Flag} defaultOpen={true} badge={`${result.milestoneList.length}`}>
                <div className="pt-2">
                  <MilestoneTracker milestones={result.milestoneList} />
                </div>
              </Section>
            </div>
          )}

          {/* 3 — AI analysis: conclusions before the raw compliance numbers */}
          {result.agents?.length > 0 && (() => {
            function agentRole(name: string): { label: string; color: string; border: string; bar: string } {
              const n = name.toLowerCase();
              if (n.includes("risk"))       return { label: "Risk",        color: "text-orange-300", border: "border-l-orange-400", bar: "#fb923c" };
              if (n.includes("logic"))      return { label: "Logic",       color: "text-red-300",    border: "border-l-red-400",    bar: "#f87171" };
              if (n.includes("compliance")) return { label: "Compliance",  color: "text-sky-300",    border: "border-l-sky-400",    bar: "#38bdf8" };
              if (n.includes("perf"))       return { label: "Performance", color: "text-green-300",  border: "border-l-green-400",  bar: "#4ade80" };
              return                               { label: "Analysis",    color: "text-primary",    border: "border-l-primary",    bar: "#00ffc8" };
            }
            const WARN_TERMS = /critical|late|miss|fail|risk|no finish|no start|issue|violation|gap|overdue|problem|concern/i;
            return (
              <Section title="AI Schedule Diagnosis" icon={Activity} defaultOpen={true}>
                <div className="space-y-2 pt-1">
                  {result.agents.map((agent: any, i: number) => {
                    const role = agentRole(agent.agentName ?? "");
                    const conf = Math.min(100, Math.max(0, agent.confidence ?? 0));
                    return (
                      <div key={i} className={`rounded-xl border border-border border-l-2 ${role.border} p-3 bg-background/50`}>
                        <div className="flex items-start justify-between gap-3 mb-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-xs font-bold text-foreground">{agent.agentName}</span>
                            <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full bg-black/30 border border-white/10 ${role.color}`}>{role.label}</span>
                            <span className="text-[10px] text-muted-foreground font-mono">{agent.model}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="w-20 h-1.5 bg-border/50 rounded-full overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${conf}%`, background: role.bar }} />
                            </div>
                            <span className="text-[10px] font-mono font-bold" style={{ color: role.bar }}>{conf}%</span>
                          </div>
                        </div>
                        <div className="space-y-1">
                          {(agent.findings ?? []).map((f: string, j: number) => {
                            const isWarn = WARN_TERMS.test(f);
                            return (
                              <div key={j} className="flex items-start gap-1.5">
                                {isWarn
                                  ? <AlertCircle className="w-3 h-3 text-amber-400 shrink-0 mt-0.5" />
                                  : <CheckCircle2 className="w-3 h-3 text-green-400/60 shrink-0 mt-0.5" />}
                                <p className="text-[11px] text-muted-foreground leading-relaxed">{f}</p>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </Section>
            );
          })()}

          {result.context?.keyFindings?.length > 0 && (
            <Section title="Key Findings" icon={Info} defaultOpen={true}>
              <div className="space-y-2 pt-1">
                {result.context.keyFindings.map((f: string, i: number) => (
                  <div key={i} className="flex items-start gap-2.5 p-2.5 rounded-lg bg-background/50 border border-border">
                    <CheckCircle2 className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                    <p className="text-xs text-foreground leading-relaxed">{f}</p>
                  </div>
                ))}
              </div>
            </Section>
          )}

          {/* 4 — Schedule logic sweep: technical but high-value for P6 users */}
          {sweep && (
            <Section
              title="DCMA 14-Point Health Check"
              icon={ShieldCheck}
              defaultOpen={true}
              badge={`Grade ${sweep.grade} — ${sweep.counts.fail} issue${sweep.counts.fail !== 1 ? "s" : ""}`}
            >
              <div className="pt-2"><LogicSweepPanel sweep={sweep} /></div>
            </Section>
          )}

          {/* 5 — NRC regulatory mapping: nuclear-project specific, only expands
                  when the schedule actually contains nuclear D&D activity names */}
          {regCompliance && (
            <Section
              title="NRC Regulatory Compliance Mapping"
              icon={Gavel}
              defaultOpen={regCompliance.items.length > 0}
              badge={
                regCompliance.items.length > 0
                  ? `${regCompliance.items.length} touchpoint${regCompliance.items.length !== 1 ? "s" : ""}${regCompliance.criticalCount > 0 ? ` · ${regCompliance.criticalCount} critical` : ""}`
                  : "no keywords detected"
              }
            >
              <div className="pt-2"><RegCompliancePanel data={regCompliance} /></div>
            </Section>
          )}

          {/* 6 — RDF/SHACL formal verification: parallel engine, power-user detail */}
          {allActivities.length > 0 && (
            <Section
              title="Formal Verification"
              icon={ShieldCheck}
              defaultOpen={false}
              badge="RDF / SHACL engine"
            >
              <div className="pt-2">
                <VerificationPanel
                  meta={{
                    id: result.scheduleSnapshotId ?? `local-${filename || "snapshot"}`,
                    filename: filename || null,
                    projectName: result.project?.name ?? null,
                    planStart: result.project?.planStart ?? null,
                    planEnd:   result.project?.planEnd   ?? null,
                    dataDate:  result.project?.dataDate  ?? result.uploadedAt ?? null,
                    uploadedAt: result.uploadedAt ?? null,
                  }}
                  activities={normalizeActivitiesForSweep(allActivities)}
                  sweep={sweep}
                />
              </div>
            </Section>
          )}

          {/* 7 — Activity table: full detail, collapsed by default to reduce scroll */}
          {allActivities.length > 0 && (
            <div ref={activityTableRef}>
              <Section
                title="All Activities"
                icon={Activity}
                defaultOpen={false}
                badge={`${allActivities.length.toLocaleString()}`}
                controlledOpen={activityTableOpen}
                onOpenChange={setActivityTableOpen}
              >
                <div className="pt-2">
                  <ActivityTable
                    activities={allActivities}
                    onRowClick={snapshotId ? (code) => setDrilldownCode(code) : undefined}
                    preset={activityPreset}
                  />
                  {snapshotId && (
                    <p className="text-[10px] text-muted-foreground mt-2 font-mono">
                      Tip: click any activity to see predecessors, successors, resources, and baseline variance.
                    </p>
                  )}
                </div>
              </Section>
            </div>
          )}

          {/* 8 — WBS structure: context/detail, collapsed by default */}
          {result.wbsSummary?.length > 0 && (
            <Section title={`WBS Breakdown — ${result.wbsSummary.length} packages`} icon={GitBranch} defaultOpen={false}>
              <div className="space-y-1.5 pt-1">
                {result.wbsSummary.slice(0, 30).map((w: any, i: number) => (
                  <div key={i} className="flex items-center justify-between p-2 bg-background/50 rounded-lg border border-border">
                    <p className="text-xs text-foreground">{w.name || w.shortName}</p>
                    <span className="text-[10px] font-mono text-muted-foreground">{w.activities} activit{w.activities === 1 ? "y" : "ies"}</span>
                  </div>
                ))}
              </div>
            </Section>
          )}
        </div>
      )}
    </div>
  );
}
