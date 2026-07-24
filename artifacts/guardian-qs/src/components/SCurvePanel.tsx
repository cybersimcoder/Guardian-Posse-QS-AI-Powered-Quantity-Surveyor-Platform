/**
 * SCurvePanel — Earned Value S-Curve chart
 *
 * Renders PV / EV / AC curves over logged EVM periods using Recharts.
 * Extends the chart with a dashed forecast line from the last actual
 * data point to projected completion (EAC = BAC / CPI).
 *
 * Data sources:
 *   GET /api/projects/:id/evm-snapshots  — period actuals
 *   GET /api/projects/:id/boq            — for BAC computation
 */

import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ComposedChart, Line, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, ReferenceLine, Legend, Area,
} from "recharts";
import { TrendingUp, TrendingDown, Minus, BarChart2, AlertCircle } from "lucide-react";
import { getApiBase, apiHeaders } from "@/lib/api";
import { cn } from "@/lib/utils";

const API_BASE = getApiBase();

interface Snapshot { id: number; periodLabel: string; periodDate: string; plannedPct: number; earnedPct: number; actualCost: number; }
interface BOQItem  { plannedQuantity: number; unitRate: number | null; }

// ── Formatting ────────────────────────────────────────────────────────────────

function fmtAxis(v: number) {
  if (v >= 1_000_000) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1_000)     return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v.toFixed(0)}`;
}
function fmtFull(v: number) {
  const abs = Math.abs(v);
  const sign = v < 0 ? "−" : "+";
  if (abs >= 1_000_000) return `${sign}$${(abs / 1e6).toFixed(2)}M`;
  if (abs >= 1_000)     return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(0)}`;
}

// ── Custom Tooltip ────────────────────────────────────────────────────────────

function SCurveTooltip({ active, payload, label }: any) {
  if (!active || !payload?.length) return null;
  const entries = payload.filter((p: any) => p.dataKey !== "svBand");
  return (
    <div style={{ background: "#0f172a", border: "1px solid #334155", borderRadius: 8, padding: "10px 14px", fontSize: 11, minWidth: 160 }}>
      <p style={{ color: "#D8E8F4", fontWeight: 700, marginBottom: 6, letterSpacing: "0.06em", textTransform: "uppercase" }}>{label}</p>
      {entries.map((e: any) => (
        <div key={e.dataKey} style={{ display: "flex", justifyContent: "space-between", gap: 16, marginBottom: 3 }}>
          <span style={{ color: e.color }}>{e.name}</span>
          <span style={{ fontFamily: "monospace", fontWeight: 700, color: "#f8fafc" }}>
            {e.value != null ? fmtAxis(e.value) : "—"}
          </span>
        </div>
      ))}
    </div>
  );
}

// ── Metric pill ───────────────────────────────────────────────────────────────

function Pill({ label, value, positive }: { label: string; value: string; positive: boolean | null }) {
  const Icon = positive === null ? Minus : positive ? TrendingUp : TrendingDown;
  const color = positive === null ? "text-muted-foreground" : positive ? "text-emerald-400" : "text-red-400";
  const bg    = positive === null ? "bg-border/30" : positive ? "bg-emerald-500/10 border-emerald-500/30" : "bg-red-500/10 border-red-500/30";
  return (
    <div className={cn("flex items-center gap-2 rounded-lg border px-3 py-1.5", bg)}>
      <Icon className={cn("w-3 h-3 shrink-0", color)} />
      <div>
        <p className="text-[9px] font-mono uppercase tracking-wider text-muted-foreground">{label}</p>
        <p className={cn("text-xs font-mono font-bold", color)}>{value}</p>
      </div>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────

interface Props { projectId: string; className?: string; }

export default function SCurvePanel({ projectId, className }: Props) {

  const { data: rawSnaps = [], isLoading: loadSnaps } = useQuery<Snapshot[]>({
    queryKey: ["evm-snaps", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/evm-snapshots`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!projectId,
  });

  const { data: boqItems = [], isLoading: loadBOQ } = useQuery<BOQItem[]>({
    queryKey: ["boq", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/boq`, { headers: apiHeaders() }).then(r => r.ok ? r.json() : []),
    enabled: !!projectId,
  });

  const loading = loadSnaps || loadBOQ;

  // ── Derived values ──────────────────────────────────────────────────────────

  const bac = useMemo(() =>
    boqItems.reduce((s, b) => s + b.plannedQuantity * (b.unitRate ?? 0), 0),
    [boqItems]
  );

  const sorted = useMemo(() =>
    [...rawSnaps].sort((a, b) => a.periodDate.localeCompare(b.periodDate)),
    [rawSnaps]
  );

  // Build main chart data
  const chartData = useMemo(() => {
    if (!sorted.length) return [];
    return sorted.map(s => ({
      label:   s.periodLabel,
      pv:      bac > 0 ? (s.plannedPct / 100) * bac : null,
      ev:      bac > 0 ? (s.earnedPct  / 100) * bac : null,
      ac:      s.actualCost || null,
      // invisible band between pv and ev for schedule variance fill
      svLow:   bac > 0 ? Math.min((s.plannedPct / 100) * bac, (s.earnedPct / 100) * bac) : null,
      svHigh:  bac > 0 ? Math.max((s.plannedPct / 100) * bac, (s.earnedPct / 100) * bac) : null,
      svAhead: bac > 0 ? s.earnedPct >= s.plannedPct : false,
    }));
  }, [sorted, bac]);

  // Latest snapshot for derived KPIs
  const last = sorted[sorted.length - 1] ?? null;
  const ev  = last && bac > 0 ? (last.earnedPct  / 100) * bac : null;
  const pv  = last && bac > 0 ? (last.plannedPct / 100) * bac : null;
  const ac  = last?.actualCost ?? null;
  const sv  = ev != null && pv  != null ? ev - pv  : null;   // schedule variance $
  const cv  = ev != null && ac  != null ? ev - ac  : null;   // cost variance $
  const cpi = ev != null && ac  != null && ac > 0 ? ev / ac : null;
  const eac = cpi != null && cpi > 0 ? bac / cpi : null;
  const tcpi = ev != null && ac != null && bac > 0 ? (bac - ev) / (bac - ac) : null;

  // Add forecast extension: one extra point projecting to BAC completion
  const extendedData = useMemo(() => {
    if (!chartData.length || bac <= 0 || !eac) return chartData;
    return [
      ...chartData,
      {
        label:   "Forecast →",
        pv:      bac,        // PV at completion = BAC
        ev:      bac,        // EV at completion = BAC
        ac:      null,       // AC actual stops at last period
        acFcst:  eac,        // projected AC at completion
        evFcst:  bac,        // projected EV at completion
        svLow: null, svHigh: null, svAhead: false,
      },
    ];
  }, [chartData, bac, eac]);

  // ── Render ──────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className={cn("rounded-2xl border border-border bg-card/60 p-6 flex items-center gap-3 text-muted-foreground", className)}>
        <div className="w-4 h-4 rounded-full border-2 border-primary border-t-transparent animate-spin" />
        <span className="text-sm">Loading S-curve data…</span>
      </div>
    );
  }

  if (!sorted.length || bac === 0) {
    return (
      <div className={cn("rounded-2xl border border-border bg-card/60 p-6", className)}>
        <div className="flex items-center gap-2 mb-3">
          <BarChart2 className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">EVM S-Curve</span>
        </div>
        <div className="flex items-center gap-3 rounded-lg border border-border/40 bg-background/40 p-4 text-muted-foreground">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <p className="text-xs leading-relaxed">
            {bac === 0
              ? "Configure BOQ line items with quantities and unit rates to compute Planned Value (PV). Then log EVM periods to see the S-curve."
              : "Log at least one EVM period using the button above to populate the S-curve."}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className={cn("rounded-2xl border border-border bg-card/60 p-5", className)}>

      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-2">
          <BarChart2 className="w-4 h-4 text-primary" />
          <span className="text-sm font-bold text-foreground">EVM S-Curve</span>
          <span className="text-[10px] font-mono text-muted-foreground ml-1">
            BAC: {fmtAxis(bac)} · {sorted.length} period{sorted.length !== 1 ? "s" : ""} · {last?.periodLabel}
          </span>
        </div>
        {eac && eac > bac && (
          <span className="text-[10px] font-mono text-red-400 border border-red-500/30 bg-red-500/10 rounded px-2 py-0.5">
            EAC {fmtAxis(eac)} — {((eac - bac) / bac * 100).toFixed(1)}% over budget
          </span>
        )}
        {eac && eac <= bac && (
          <span className="text-[10px] font-mono text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 rounded px-2 py-0.5">
            EAC {fmtAxis(eac)} — under budget
          </span>
        )}
      </div>

      {/* Chart */}
      <ResponsiveContainer width="100%" height={240}>
        <ComposedChart data={extendedData} margin={{ top: 8, right: 16, left: 8, bottom: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fontSize: 10, fill: "#64748b", fontFamily: "monospace" }}
            axisLine={{ stroke: "#1e293b" }}
            tickLine={false}
          />
          <YAxis
            tickFormatter={fmtAxis}
            tick={{ fontSize: 10, fill: "#64748b", fontFamily: "monospace" }}
            axisLine={false}
            tickLine={false}
            width={56}
          />
          <Tooltip content={<SCurveTooltip />} />
          <Legend
            wrapperStyle={{ fontSize: 10, fontFamily: "monospace", paddingTop: 8 }}
            iconType="line"
          />

          {/* BAC reference line */}
          {bac > 0 && (
            <ReferenceLine
              y={bac}
              stroke="#475569"
              strokeDasharray="6 3"
              label={{ value: `BAC ${fmtAxis(bac)}`, position: "insideTopRight", fill: "#64748b", fontSize: 9, fontFamily: "monospace" }}
            />
          )}

          {/* EAC reference line */}
          {eac && eac !== bac && (
            <ReferenceLine
              y={eac}
              stroke={eac > bac ? "#ef444466" : "#22c55e66"}
              strokeDasharray="4 2"
              label={{ value: `EAC ${fmtAxis(eac)}`, position: "insideBottomRight", fill: eac > bac ? "#ef4444" : "#22c55e", fontSize: 9, fontFamily: "monospace" }}
            />
          )}

          {/* Planned Value (PV) */}
          <Line
            dataKey="pv"
            name="Planned Value (PV)"
            stroke="#60a5fa"
            strokeWidth={1.5}
            strokeDasharray="5 3"
            dot={{ r: 2.5, fill: "#60a5fa", strokeWidth: 0 }}
            activeDot={{ r: 4 }}
            connectNulls
          />

          {/* Earned Value (EV) */}
          <Line
            dataKey="ev"
            name="Earned Value (EV)"
            stroke="#00ffc8"
            strokeWidth={2}
            dot={{ r: 3, fill: "#00ffc8", strokeWidth: 0 }}
            activeDot={{ r: 4.5 }}
            connectNulls
          />

          {/* Actual Cost (AC) */}
          <Line
            dataKey="ac"
            name="Actual Cost (AC)"
            stroke="#f97316"
            strokeWidth={2}
            dot={{ r: 3, fill: "#f97316", strokeWidth: 0 }}
            activeDot={{ r: 4.5 }}
            connectNulls
          />

          {/* Forecast AC (dashed from last actual → EAC) */}
          {eac && (
            <Line
              dataKey="acFcst"
              name="Forecast AC"
              stroke="#f97316"
              strokeWidth={1.5}
              strokeDasharray="4 3"
              dot={false}
              connectNulls
              legendType="none"
            />
          )}
        </ComposedChart>
      </ResponsiveContainer>

      {/* Variance pills */}
      <div className="flex flex-wrap gap-2 mt-3">
        <Pill
          label="Schedule Var (SV)"
          value={sv != null ? fmtFull(sv) : "—"}
          positive={sv != null ? sv >= 0 : null}
        />
        <Pill
          label="Cost Var (CV)"
          value={cv != null ? fmtFull(cv) : "—"}
          positive={cv != null ? cv >= 0 : null}
        />
        <Pill
          label="TCPI"
          value={tcpi != null ? tcpi.toFixed(2) : "—"}
          positive={tcpi != null ? tcpi <= 1.05 : null}
        />
        {eac && bac > 0 && (
          <Pill
            label="VAC"
            value={fmtFull(bac - eac)}
            positive={bac >= eac}
          />
        )}
      </div>
    </div>
  );
}
