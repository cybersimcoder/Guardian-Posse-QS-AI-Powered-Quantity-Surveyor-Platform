/**
 * Compliance Priority Remediation Engine (CPRE)
 *
 * Ranks every open POAM item across all 8 frameworks by a composite
 * risk score (family criticality × cross-framework leverage × severity).
 */
import { useEffect, useState } from 'react';
import { getApiBase, apiHeaders } from '@/lib/api';
import {
  AlertTriangle, Loader2, Download, FileSpreadsheet,
  TrendingUp, Target, Shield, ChevronUp,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

interface CpreItem {
  rank:                number;
  id:                  string;
  frameworkName:       string;
  frameworkId:         string;
  family:              string;
  title:               string;
  status:              string;
  riskScore:           number;
  effortEstimate:      'LOW' | 'MEDIUM' | 'HIGH';
  crossFrameworkCount: number;
  priorityLabel:       'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW';
  mechanism:           string;
}

interface CpreSummary {
  totalOpen: number;
  critical:  number;
  high:      number;
  medium:    number;
  low:       number;
  highEffort:number;
  medEffort: number;
  lowEffort: number;
  maxRiskScore: number;
}

// ── Colour maps ────────────────────────────────────────────────────────────

const PRIORITY_BADGE: Record<string, string> = {
  CRITICAL: 'bg-red-500/15 text-red-400 border-red-500/30',
  HIGH:     'bg-amber-500/15 text-amber-400 border-amber-500/30',
  MEDIUM:   'bg-yellow-500/15 text-yellow-400 border-yellow-500/30',
  LOW:      'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
};
const EFFORT_BADGE: Record<string, string> = {
  HIGH:   'bg-red-500/10 text-red-400',
  MEDIUM: 'bg-amber-500/10 text-amber-400',
  LOW:    'bg-emerald-500/10 text-emerald-400',
};
const STATUS_BADGE: Record<string, string> = {
  NOT_MET: 'text-red-400',
  PARTIAL: 'text-yellow-400',
};

// ── Download helper ────────────────────────────────────────────────────────

async function dlXlsx() {
  const res = await fetch(`${getApiBase()}/api/evidence-hub/cpre/export.xlsx`, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), {
    href: url, download: `gp-cpre-remediation-${new Date().toISOString().slice(0,10)}.xlsx`,
  });
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ── Component ──────────────────────────────────────────────────────────────

export default function GapAnalysis() {
  const [items,   setItems]   = useState<CpreItem[]>([]);
  const [summary, setSummary] = useState<CpreSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [dlBusy,  setDlBusy]  = useState(false);
  const [sortCol, setSortCol] = useState<'rank' | 'riskScore' | 'effort' | 'cf'>('rank');
  const [filter,  setFilter]  = useState<'ALL' | 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW'>('ALL');

  useEffect(() => {
    fetch(`${getApiBase()}/api/evidence-hub/cpre/items`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((d: { items: CpreItem[]; summary: CpreSummary } | null) => {
        if (d) { setItems(d.items); setSummary(d.summary); }
      })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  const visible = items
    .filter(i => filter === 'ALL' || i.priorityLabel === filter)
    .sort((a, b) => {
      if (sortCol === 'riskScore') return b.riskScore - a.riskScore;
      if (sortCol === 'effort') {
        const ord = { HIGH: 3, MEDIUM: 2, LOW: 1 };
        return (ord[b.effortEstimate] ?? 0) - (ord[a.effortEstimate] ?? 0);
      }
      if (sortCol === 'cf') return b.crossFrameworkCount - a.crossFrameworkCount;
      return a.rank - b.rank;
    });

  async function dl() {
    setDlBusy(true);
    try { await dlXlsx(); } catch { /* */ } finally { setDlBusy(false); }
  }

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <Target className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              GP Invention · CPRE
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Compliance Priority Remediation Engine
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Every open POAM item across all 8 frameworks ranked by a composite risk score —
            control-family criticality × cross-framework leverage × status severity.
            Highest-leverage remediations surface first.
          </p>
          <div className="mt-4">
            <button
              onClick={dl} disabled={dlBusy || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-sm font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {dlBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              Download Prioritized Remediation Workbook (.xlsx)
            </button>
          </div>
        </div>

        {/* Summary chips */}
        {summary && (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3 mb-7">
            {[
              { label: 'Total Open',   value: summary.totalOpen,   color: 'text-foreground',      bg: 'bg-muted/20' },
              { label: 'Critical',     value: summary.critical,    color: 'text-red-400',         bg: 'bg-red-500/10' },
              { label: 'High',         value: summary.high,        color: 'text-amber-400',       bg: 'bg-amber-500/10' },
              { label: 'Medium',       value: summary.medium,      color: 'text-yellow-400',      bg: 'bg-yellow-500/10' },
              { label: 'Low',          value: summary.low,         color: 'text-emerald-400',     bg: 'bg-emerald-500/10' },
              { label: 'High Effort',  value: summary.highEffort,  color: 'text-red-300',         bg: 'bg-muted/20' },
              { label: 'Low Effort',   value: summary.lowEffort,   color: 'text-emerald-400',     bg: 'bg-muted/20' },
            ].map(s => (
              <div key={s.label} className={`${s.bg} rounded-xl p-3 text-center border border-border/30`}>
                <div className={`text-2xl font-bold font-mono ${s.color}`}>{s.value}</div>
                <div className="text-[9px] text-muted-foreground uppercase tracking-wider mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Filters + sort */}
        <div className="flex flex-wrap gap-3 items-center mb-4">
          <span className="text-[11px] text-muted-foreground font-mono">Filter:</span>
          {(['ALL','CRITICAL','HIGH','MEDIUM','LOW'] as const).map(f => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-2.5 py-1 text-[10px] font-mono font-bold rounded border transition-all ${
                filter === f
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'border-border/40 text-muted-foreground hover:border-border'
              }`}
            >
              {f}
            </button>
          ))}
          <span className="ml-4 text-[11px] text-muted-foreground font-mono">Sort by:</span>
          {([['rank','Rank'],['riskScore','Risk Score'],['effort','Effort'],['cf','Cross-FW']] as const).map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setSortCol(k as typeof sortCol)}
              className={`flex items-center gap-1 px-2.5 py-1 text-[10px] font-mono rounded border transition-all ${
                sortCol === k
                  ? 'bg-muted text-foreground border-border'
                  : 'border-border/40 text-muted-foreground hover:border-border'
              }`}
            >
              {lbl} {sortCol === k && <ChevronUp className="w-3 h-3" />}
            </button>
          ))}
          <span className="ml-auto text-[11px] text-muted-foreground font-mono">{visible.length} items</span>
        </div>

        {/* Table */}
        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-16 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Fetching controls across all 8 frameworks…</span>
          </div>
        ) : visible.length === 0 ? (
          <div className="py-16 text-center text-muted-foreground text-sm italic">
            {items.length === 0
              ? 'Sign in to load live POAM data across all frameworks.'
              : 'No items match the current filter.'}
          </div>
        ) : (
          <div className="rounded-xl border border-border/60 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/30 border-b border-border/60">
                    {['#','Priority','Risk','Framework','Control','Family','Title','Status','Effort','FW Coverage'].map(h => (
                      <th key={h} className="px-3 py-2.5 text-left text-[9px] font-mono font-bold text-muted-foreground uppercase tracking-wider whitespace-nowrap">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {visible.map((item, idx) => (
                    <tr
                      key={`${item.frameworkId}-${item.id}`}
                      className={`border-b border-border/30 hover:bg-muted/10 transition-colors ${idx % 2 === 0 ? '' : 'bg-muted/5'}`}
                    >
                      <td className="px-3 py-2.5 font-mono text-muted-foreground">{item.rank}</td>
                      <td className="px-3 py-2.5">
                        <span className={`px-1.5 py-0.5 rounded border text-[9px] font-mono font-bold ${PRIORITY_BADGE[item.priorityLabel] ?? ''}`}>
                          {item.priorityLabel}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`font-mono font-bold text-sm ${
                          item.riskScore >= 90 ? 'text-red-400' :
                          item.riskScore >= 65 ? 'text-amber-400' : 'text-foreground'
                        }`}>{item.riskScore}</span>
                      </td>
                      <td className="px-3 py-2.5 text-[10px] font-mono text-muted-foreground whitespace-nowrap">{item.frameworkId}</td>
                      <td className="px-3 py-2.5 font-mono font-bold text-foreground">{item.id}</td>
                      <td className="px-3 py-2.5 font-mono text-muted-foreground">{item.family}</td>
                      <td className="px-3 py-2.5 max-w-[240px] leading-relaxed text-foreground">{item.title}</td>
                      <td className="px-3 py-2.5">
                        <span className={`font-mono text-[10px] font-bold ${STATUS_BADGE[item.status] ?? 'text-muted-foreground'}`}>
                          {item.status}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-semibold ${EFFORT_BADGE[item.effortEstimate] ?? ''}`}>
                          {item.effortEstimate}
                        </span>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="flex items-center gap-1">
                          <Shield className="w-3 h-3 text-sky-400 flex-shrink-0" />
                          <span className="font-mono text-sky-400 font-bold">{item.crossFrameworkCount}</span>
                          <span className="text-[9px] text-muted-foreground">/8</span>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Legend */}
        {!loading && items.length > 0 && (
          <div className="mt-6 p-4 rounded-xl border border-border/40 bg-muted/10 text-[10px] text-muted-foreground leading-relaxed font-mono">
            <span className="text-foreground font-bold">Risk Score formula:</span>{' '}
            base (NOT_MET=65, PARTIAL=32) × family-criticality-weight × cross-framework-factor (1 + (n−1)×0.12) + aging-bonus (capped 20).{' '}
            <span className="text-foreground">Cross-FW Coverage</span> = how many of the 8 frameworks share concern for this control family.{' '}
            Higher cross-framework count = remediating this item satisfies more frameworks simultaneously.
          </div>
        )}
      </div>
    </div>
  );
}
