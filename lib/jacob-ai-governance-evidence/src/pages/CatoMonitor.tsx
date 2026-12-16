/**
 * Continuous ATO Intelligence Monitor (CATOIE)
 *
 * Reads 30-day posture trend snapshots and computes per-framework
 * Authorization to Operate status: AUTHORIZED · AT_RISK · NON_COMPLIANT.
 */
import { useEffect, useState } from 'react';
import { getApiBase, apiHeaders } from '@/lib/api';
import {
  ShieldCheck, AlertTriangle, XCircle, Loader2,
  FileSpreadsheet, TrendingUp, TrendingDown, Minus,
  CheckCircle2, Clock,
} from 'lucide-react';

// ── Types ──────────────────────────────────────────────────────────────────

interface FrameworkStatus {
  hubId:               string;
  frameworkName:       string;
  frameworkId:         string;
  threshold:           number;
  currentScore:        number | null;
  trend30d:            number | null;
  trendLabel:          string;
  status:              'AUTHORIZED' | 'AT_RISK' | 'NON_COMPLIANT';
  daysToNextAssessment:number;
  nextAssessment:      string;
  overdueCount:        number;
  snapshotCount:       number;
  lastSnapshot:        string | null;
  scoreGap:            number | null;
  authority:           string;
  history:             { date: string; score: number }[];
}

interface CatoPayload {
  generatedAt:   string;
  allAuthorized: boolean;
  countByStatus: { authorized: number; atRisk: number; nonCompliant: number };
  frameworks:    FrameworkStatus[];
}

// ── Status visual config ───────────────────────────────────────────────────

const STATUS_CONFIG = {
  AUTHORIZED:    { icon: ShieldCheck, label: 'AUTHORIZED',    ring: 'border-emerald-500/40', bg: 'bg-emerald-500/10',  text: 'text-emerald-400' },
  AT_RISK:       { icon: AlertTriangle, label: 'AT RISK',     ring: 'border-amber-500/40',  bg: 'bg-amber-500/10',    text: 'text-amber-400'   },
  NON_COMPLIANT: { icon: XCircle,     label: 'NON-COMPLIANT', ring: 'border-red-500/40',    bg: 'bg-red-500/10',      text: 'text-red-400'     },
};

// ── Micro sparkline ────────────────────────────────────────────────────────

function Sparkline({ history }: { history: { date: string; score: number }[] }) {
  if (history.length < 2) return <span className="text-[9px] text-muted-foreground font-mono">no data</span>;
  const scores = history.map(h => h.score);
  const min    = Math.max(0,   Math.min(...scores) - 5);
  const max    = Math.min(100, Math.max(...scores) + 5);
  const range  = max - min || 1;
  const W = 80, H = 28;
  const pts = scores.map((s, i) =>
    `${Math.round((i / (scores.length - 1)) * W)},${Math.round(H - ((s - min) / range) * H)}`
  ).join(' ');
  return (
    <svg width={W} height={H} className="overflow-visible">
      <polyline points={pts} fill="none" stroke="#38BDF8" strokeWidth="1.5" strokeLinejoin="round" />
      {scores.map((s, i) => (
        <circle
          key={i}
          cx={Math.round((i / (scores.length - 1)) * W)}
          cy={Math.round(H - ((s - min) / range) * H)}
          r="1.8" fill="#38BDF8"
        />
      ))}
    </svg>
  );
}

// ── Framework card ─────────────────────────────────────────────────────────

function FrameworkCard({ fw }: { fw: FrameworkStatus }) {
  const cfg      = STATUS_CONFIG[fw.status];
  const Icon     = cfg.icon;
  const score    = fw.currentScore ?? 0;
  const barColor = score >= fw.threshold + 5 ? '#10B981' : score >= fw.threshold ? '#EAB308' : '#EF4444';
  const TrendIcon= fw.trend30d === null ? Minus : fw.trend30d >= 0 ? TrendingUp : TrendingDown;
  const trendColor= fw.trend30d === null ? 'text-muted-foreground' : fw.trend30d >= 0 ? 'text-emerald-400' : 'text-red-400';

  return (
    <div className={`flex flex-col bg-card border-2 ${cfg.ring} rounded-xl overflow-hidden`}>
      {/* Status strip */}
      <div className={`${cfg.bg} px-4 py-2.5 flex items-center justify-between`}>
        <div className="flex items-center gap-2">
          <Icon className={`w-4 h-4 ${cfg.text}`} />
          <span className={`text-[10px] font-mono font-bold ${cfg.text}`}>{cfg.label}</span>
        </div>
        <span className={`text-xs font-mono font-bold ${cfg.text}`}>
          {fw.currentScore !== null ? `${fw.currentScore}%` : '—'}
        </span>
      </div>

      <div className="p-4 flex flex-col gap-3 flex-1">
        {/* Framework name */}
        <div>
          <div className="text-sm font-bold text-foreground leading-tight">{fw.frameworkName}</div>
          <div className="text-[10px] font-mono text-muted-foreground mt-0.5">{fw.frameworkId}</div>
        </div>

        {/* Score bar */}
        <div>
          <div className="flex justify-between items-center mb-1">
            <span className="text-[10px] text-muted-foreground">Score vs Threshold ({fw.threshold}%)</span>
            {fw.scoreGap !== null && (
              <span className={`text-[10px] font-mono font-bold ${fw.scoreGap >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                {fw.scoreGap >= 0 ? '+' : ''}{fw.scoreGap}%
              </span>
            )}
          </div>
          <div className="relative h-2 bg-muted rounded-full overflow-visible">
            {/* Threshold tick */}
            <div
              className="absolute top-0 h-full w-0.5 bg-white/40 z-10"
              style={{ left: `${fw.threshold}%` }}
            />
            <div className="h-full rounded-full transition-all" style={{ width: `${score}%`, backgroundColor: barColor }} />
          </div>
        </div>

        {/* Trend + sparkline */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5">
            <TrendIcon className={`w-3.5 h-3.5 ${trendColor}`} />
            <span className={`text-[10px] font-mono font-bold ${trendColor}`}>{fw.trendLabel} (30d)</span>
          </div>
          <Sparkline history={fw.history} />
        </div>

        {/* Metadata row */}
        <div className="grid grid-cols-2 gap-2 text-center text-[9px] mt-auto">
          <div className="bg-muted/20 rounded-lg py-1.5 px-2 border border-border/30">
            <div className="font-mono font-bold text-foreground">{fw.daysToNextAssessment > 0 ? `${fw.daysToNextAssessment}d` : 'PAST DUE'}</div>
            <div className="text-muted-foreground uppercase tracking-wide">To Assessment</div>
          </div>
          <div className={`rounded-lg py-1.5 px-2 border ${fw.overdueCount > 0 ? 'bg-red-500/10 border-red-500/30' : 'bg-muted/20 border-border/30'}`}>
            <div className={`font-mono font-bold ${fw.overdueCount > 0 ? 'text-red-400' : 'text-foreground'}`}>{fw.overdueCount}</div>
            <div className="text-muted-foreground uppercase tracking-wide">Overdue POAM</div>
          </div>
        </div>

        {/* Authority */}
        <div className="text-[9px] text-muted-foreground font-mono leading-relaxed border-t border-border/30 pt-2">
          {fw.authority}
        </div>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────────

export default function CatoMonitor() {
  const [data,    setData]    = useState<CatoPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [dlBusy,  setDlBusy]  = useState(false);

  useEffect(() => {
    fetch(`${getApiBase()}/api/evidence-hub/catoie/status`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((d: CatoPayload | null) => { if (d) setData(d); })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  async function dl() {
    setDlBusy(true);
    try {
      const res = await fetch(`${getApiBase()}/api/evidence-hub/catoie/export.xlsx`, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = Object.assign(document.createElement('a'), {
        href: url, download: `gp-cato-executive-report-${new Date().toISOString().slice(0,10)}.xlsx`,
      });
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch { /* */ } finally { setDlBusy(false); }
  }

  const counts = data?.countByStatus;

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <ShieldCheck className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              GP Invention · CATOIE
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">
            Continuous ATO Intelligence Monitor
          </h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Live authorization-to-operate status computed from 30-day posture trend snapshots.
            Each framework is evaluated against its authoritative threshold — AUTHORIZED, AT_RISK,
            or NON_COMPLIANT — with trend trajectory and days to next formal assessment.
          </p>
          <div className="mt-4">
            <button
              onClick={dl} disabled={dlBusy || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-sm font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {dlBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              Download Executive cATO Report (.xlsx)
            </button>
          </div>
        </div>

        {/* Overall status banner */}
        {data && (
          <div className={`mb-7 flex items-center gap-4 p-4 rounded-xl border-2 ${
            data.allAuthorized
              ? 'border-emerald-500/40 bg-emerald-500/10'
              : counts && counts.nonCompliant > 0
              ? 'border-red-500/40 bg-red-500/10'
              : 'border-amber-500/40 bg-amber-500/10'
          }`}>
            {data.allAuthorized
              ? <CheckCircle2 className="w-6 h-6 text-emerald-400 flex-shrink-0" />
              : <AlertTriangle className="w-6 h-6 text-amber-400 flex-shrink-0" />
            }
            <div className="flex-1">
              <div className={`font-bold text-sm ${data.allAuthorized ? 'text-emerald-400' : 'text-amber-400'}`}>
                {data.allAuthorized
                  ? 'ALL 8 FRAMEWORKS AUTHORIZED — Continuous ATO maintained across full compliance portfolio.'
                  : `Portfolio Status: ${counts?.authorized ?? 0} Authorized · ${counts?.atRisk ?? 0} At Risk · ${counts?.nonCompliant ?? 0} Non-Compliant`
                }
              </div>
              <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                Generated: {data.generatedAt} · Data sourced from compliance_posture_snapshots (30-day window)
              </div>
            </div>
          </div>
        )}

        {/* Aggregate stats */}
        {counts && (
          <div className="grid grid-cols-3 gap-4 mb-7">
            {[
              { label: 'Authorized',    value: counts.authorized,    color: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30' },
              { label: 'At Risk',       value: counts.atRisk,        color: 'text-amber-400',   bg: 'bg-amber-500/10',   border: 'border-amber-500/30'   },
              { label: 'Non-Compliant', value: counts.nonCompliant,  color: 'text-red-400',     bg: 'bg-red-500/10',     border: 'border-red-500/30'     },
            ].map(s => (
              <div key={s.label} className={`${s.bg} border ${s.border} rounded-xl p-5 text-center`}>
                <div className={`text-3xl font-bold font-mono ${s.color}`}>{s.value}</div>
                <div className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">{s.label}</div>
              </div>
            ))}
          </div>
        )}

        {/* Framework cards */}
        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-16 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Loading cATO status from trend snapshots…</span>
          </div>
        ) : !data ? (
          <div className="py-16 text-center text-muted-foreground text-sm italic">
            Sign in to view cATO intelligence data. Trend data populates automatically as
            each framework hub's /status endpoint is called.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
            {data.frameworks.map(fw => (
              <FrameworkCard key={fw.hubId} fw={fw} />
            ))}
          </div>
        )}

        {/* Threshold reference */}
        {!loading && data && (
          <div className="mt-8 rounded-xl border border-border/40 bg-muted/10 p-5 text-[10px] text-muted-foreground leading-relaxed font-mono">
            <span className="text-foreground font-bold">ATO Thresholds by Framework:</span>{' '}
            CMMC L2 ≥95% · NERC CIP ≥90% · PCI DSS ≥90% · NIST 800-171 ≥90% · FedRAMP ≥85% · HIPAA ≥85% · ISO 27001 ≥80% · SOC 2 ≥80%.
            {' '}<span className="text-foreground">AT_RISK</span> = within 5–8% of threshold OR degrading more than 3 points in 30 days.
            {' '}Trend snapshots written automatically by each hub's{' '}
            <code className="text-foreground bg-muted/40 px-1 rounded">/status</code> endpoint
            and queryable via <code className="text-foreground bg-muted/40 px-1 rounded">GET /api/evidence-hub/trend</code>.
          </div>
        )}
      </div>
    </div>
  );
}
