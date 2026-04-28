import { useState, useEffect, useCallback } from "react";
import {
  TrendingUp, TrendingDown, Minus, ExternalLink, RefreshCw, AlertCircle,
  DollarSign, Activity,
} from "lucide-react";
import { cn } from "@/lib/utils";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const KOJIE_BASE = "/kojie-tools";
const BRIDGE_KEY = "kojie_bridge_evm";
const STALE_MS   = 4 * 60 * 60 * 1000; // 4 hours

// ── Types ─────────────────────────────────────────────────────────────────────

interface EvmData {
  bac: number; pv: number; ev: number; ac: number;
  spi: number; cpi: number;
  eac: number; etc: number; vac: number; tcpi: number;
  sv:  number; cv:  number; pctComplete: number;
  _ts: number;
}

// ── Bridge reader (mirrors loadBridgeItem in program-dashboard) ───────────────

function readEvm(): EvmData | null {
  try {
    const raw = localStorage.getItem(BRIDGE_KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as EvmData;
    if (!d._ts || Date.now() - d._ts > 24 * 60 * 60 * 1000) {
      localStorage.removeItem(BRIDGE_KEY);
      return null;
    }
    // Validate we have the full metric set (not legacy bac-only format)
    if (typeof d.cpi !== "number" || typeof d.spi !== "number") return null;
    return d;
  } catch { return null; }
}

// ── Formatters ────────────────────────────────────────────────────────────────

const fmt$ = (n: number) =>
  Math.abs(n) >= 1e6
    ? `${n < 0 ? "−" : ""}$${(Math.abs(n) / 1e6).toFixed(2)}M`
    : Math.abs(n) >= 1e3
    ? `${n < 0 ? "−" : ""}$${(Math.abs(n) / 1e3).toFixed(0)}K`
    : `${n < 0 ? "−" : ""}$${Math.abs(n).toFixed(0)}`;

const fmtIdx = (n: number) => n.toFixed(2);
const fmtPct = (n: number) => `${(n * 100).toFixed(1)}%`;

// ── Health palettes ───────────────────────────────────────────────────────────

const GOOD = { border: "border-emerald-500/20", bg: "bg-emerald-500/5",  text: "text-emerald-400", dot: "bg-emerald-400" };
const WARN = { border: "border-yellow-500/20",  bg: "bg-yellow-500/5",   text: "text-yellow-400",  dot: "bg-yellow-400" };
const BAD  = { border: "border-red-500/20",     bg: "bg-red-500/5",      text: "text-red-400",     dot: "bg-red-400"    };
const NEUT = { border: "border-border",         bg: "bg-card",           text: "text-foreground",  dot: "bg-zinc-400"   };

function indexHealth(v: number, higherIsBetter = true) {
  if (higherIsBetter) return v >= 1.0 ? GOOD : v >= 0.85 ? WARN : BAD;
  return v <= 1.0 ? GOOD : v <= 1.10 ? WARN : BAD;
}

function vacHealth(vac: number, bac: number) {
  if (vac >= 0) return GOOD;
  if (bac > 0 && Math.abs(vac) / bac <= 0.05) return WARN;
  return BAD;
}

// ── KPI card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label, value, sub, palette, icon: Icon,
}: {
  label: string; value: string; sub: string;
  palette: typeof GOOD;
  icon: React.ElementType;
}) {
  return (
    <div className={cn("p-4 rounded-xl border flex flex-col gap-2", palette.border, palette.bg)}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">{label}</span>
        <Icon className={cn("w-3.5 h-3.5", palette.text)} />
      </div>
      <p className={cn("text-xl font-mono font-black", palette.text)}>{value}</p>
      <p className="text-[10px] text-muted-foreground leading-tight">{sub}</p>
    </div>
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────

interface Props {
  projectId: string;
}

export default function EVMBridgePanel({ projectId }: Props) {
  const [data, setData] = useState<EvmData | null>(() => readEvm());
  const [collapsed, setCollapsed] = useState(false);

  const refresh = useCallback(() => setData(readEvm()), []);

  // Re-read when the user switches back from Kojie Tools tab
  useEffect(() => {
    window.addEventListener("focus", refresh);
    return () => window.removeEventListener("focus", refresh);
  }, [refresh]);

  const isStale = data ? Date.now() - data._ts > STALE_MS : false;
  const ageMin  = data ? Math.round((Date.now() - data._ts) / 60000) : 0;

  const evmUrl = `${BASE_URL}${KOJIE_BASE}/evm-calculator`;

  // ── Empty state ───────────────────────────────────────────────────────────
  if (!data) {
    return (
      <div className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Earned Value Management</span>
          <div className="flex-1 h-px bg-border/40" />
          <span className="text-[10px] font-mono text-muted-foreground">No EVM data yet</span>
        </div>
        <div className="rounded-xl border border-dashed border-border/40 p-6 flex flex-col items-center gap-3 text-center">
          <Activity className="w-8 h-8 text-muted-foreground/40" />
          <div>
            <p className="text-sm font-semibold text-foreground">No EVM data bridged</p>
            <p className="text-xs text-muted-foreground mt-1 max-w-xs">
              Run the EVM Calculator in Kojie Tools with your BAC, PV, EV, and AC — results
              will populate this panel automatically.
            </p>
          </div>
          <a
            href={evmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-mono font-bold hover:bg-primary/15 transition-colors"
          >
            Open EVM Calculator <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>
    );
  }

  const { spi, cpi, eac, vac, tcpi, pctComplete, bac, sv, cv } = data;

  const kpis = [
    {
      label: "Cost Perf. Index",
      value: fmtIdx(cpi),
      sub:   cpi >= 1 ? "Under budget efficiency" : "Over budget — spending more than earned",
      palette: indexHealth(cpi),
      icon: cpi >= 1 ? TrendingUp : TrendingDown,
    },
    {
      label: "Schedule Perf. Index",
      value: fmtIdx(spi),
      sub:   spi >= 1 ? "Ahead of planned work" : "Behind — less earned than planned",
      palette: indexHealth(spi),
      icon: spi >= 1 ? TrendingUp : spi >= 0.85 ? Minus : TrendingDown,
    },
    {
      label: "Variance at Completion",
      value: fmt$(vac),
      sub:   vac >= 0 ? "Forecast under budget" : "Forecast over budget",
      palette: vacHealth(vac, bac),
      icon: vac >= 0 ? TrendingUp : TrendingDown,
    },
    {
      label: "TCPI",
      value: fmtIdx(tcpi),
      sub:   tcpi <= 1 ? "Achievable — on track to finish on budget" : "Must improve efficiency to recover",
      palette: indexHealth(tcpi, false),
      icon: tcpi <= 1 ? TrendingUp : TrendingDown,
    },
    {
      label: "Estimate at Completion",
      value: fmt$(eac),
      sub:   `BAC: ${fmt$(bac)} · EAC method: BAC ÷ CPI`,
      palette: eac <= bac ? GOOD : eac <= bac * 1.05 ? WARN : BAD,
      icon: DollarSign,
    },
    {
      label: "Work Complete",
      value: fmtPct(pctComplete),
      sub:   `SV: ${sv >= 0 ? "+" : ""}${fmt$(sv)} · CV: ${cv >= 0 ? "+" : ""}${fmt$(cv)}`,
      palette: pctComplete >= 0.8 ? GOOD : pctComplete >= 0.4 ? WARN : NEUT,
      icon: Activity,
    },
  ];

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Earned Value Management</span>
        <div className="flex-1 h-px bg-border/40" />
        <div className="flex items-center gap-2">
          {isStale && (
            <div className="flex items-center gap-1 text-[9px] font-mono text-yellow-400">
              <AlertCircle className="w-3 h-3" />
              <span>Stale ({ageMin}min)</span>
            </div>
          )}
          <button onClick={refresh} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors" title="Refresh from Kojie Tools">
            <RefreshCw className="w-3 h-3" />
          </button>
          <button onClick={() => setCollapsed(c => !c)} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors">
            {collapsed
              ? <TrendingUp className="w-3.5 h-3.5" />
              : <Minus      className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* 6-card grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {kpis.map(k => (
              <KpiCard key={k.label} {...k} />
            ))}
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between pt-1 border-t border-border/20">
            <span className="text-[10px] font-mono text-muted-foreground">
              Bridged from Kojie Tools · updated {ageMin < 1 ? "just now" : `${ageMin}min ago`}
            </span>
            <a
              href={evmUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[10px] font-mono text-primary hover:underline"
            >
              Open EVM Calculator <ExternalLink className="w-2.5 h-2.5" />
            </a>
          </div>
        </>
      )}
    </div>
  );
}
