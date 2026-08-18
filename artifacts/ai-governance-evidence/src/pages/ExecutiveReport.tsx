/**
 * Compliance Executive Report (CEXR)
 *
 * Live-data executive briefing across all 8 frameworks.
 * Printable to PDF directly from the browser.
 */
import { useEffect, useState } from 'react';
import { getApiBase, apiHeaders } from '@/lib/api';
import {
  FileText, Loader2, FileSpreadsheet, Printer,
  ShieldCheck, AlertTriangle, XCircle, TrendingUp,
  TrendingDown, Minus, CheckCircle2,
} from 'lucide-react';

interface HubSnap {
  hubId: string; frameworkName: string; short: string;
  threshold: number; hexColor: string; score: number | null;
  met: number; partial: number; notMet: number; na: number;
  total: number; overdue: number; trend30d: number | null;
  status: 'AUTHORIZED' | 'AT_RISK' | 'NON_COMPLIANT' | 'NO_DATA';
}
interface CexrSummary {
  avgScore: number | null; totalControls: number; totalMet: number;
  totalPoam: number; totalOverdue: number; authorized: number;
  atRisk: number; nonCompliant: number; ecclCount: number;
}
interface CexrData {
  generatedAt: string; summary: CexrSummary; frameworks: HubSnap[];
}

const STATUS_CONFIG = {
  AUTHORIZED:    { icon: ShieldCheck,    cls: 'text-emerald-400', bg: 'bg-emerald-500/10 border-emerald-500/30', label: 'AUTHORIZED'     },
  AT_RISK:       { icon: AlertTriangle,  cls: 'text-amber-400',   bg: 'bg-amber-500/10 border-amber-500/30',   label: 'AT RISK'        },
  NON_COMPLIANT: { icon: XCircle,        cls: 'text-red-400',     bg: 'bg-red-500/10 border-red-500/30',       label: 'NON-COMPLIANT'  },
  NO_DATA:       { icon: Minus,          cls: 'text-muted-foreground', bg: 'bg-muted/20 border-border/30',     label: 'NO DATA'        },
};

function TrendBadge({ trend }: { trend: number | null }) {
  if (trend === null) return <Minus className="w-3.5 h-3.5 text-muted-foreground" />;
  if (trend > 0) return (
    <span className="flex items-center gap-0.5 text-emerald-400 font-mono text-[10px] font-bold">
      <TrendingUp className="w-3.5 h-3.5" />+{trend}%
    </span>
  );
  if (trend < 0) return (
    <span className="flex items-center gap-0.5 text-red-400 font-mono text-[10px] font-bold">
      <TrendingDown className="w-3.5 h-3.5" />{trend}%
    </span>
  );
  return <span className="text-muted-foreground font-mono text-[10px]">0%</span>;
}

async function triggerDownload(url: string, filename: string) {
  const res = await fetch(url, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const link = Object.assign(document.createElement('a'), {
    href: URL.createObjectURL(blob), download: filename,
  });
  document.body.appendChild(link); link.click(); document.body.removeChild(link);
}

export default function ExecutiveReport() {
  const [data,    setData]    = useState<CexrData | null>(null);
  const [loading, setLoading] = useState(true);
  const [xlsxBusy, setXlsxBusy] = useState(false);
  const [printBusy, setPrintBusy] = useState(false);

  useEffect(() => {
    fetch(`${getApiBase()}/api/evidence-hub/cexr/data`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((d: CexrData | null) => { if (d) setData(d); })
      .catch(() => null)
      .finally(() => setLoading(false));
  }, []);

  async function openPrint() {
    setPrintBusy(true);
    try {
      const url = `${getApiBase()}/api/evidence-hub/cexr/print`;
      const res = await fetch(url, { headers: apiHeaders() });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const html = await res.text();
      const win  = window.open('', '_blank');
      if (win) { win.document.write(html); win.document.close(); }
    } catch { /* */ } finally { setPrintBusy(false); }
  }

  async function dlXlsx() {
    setXlsxBusy(true);
    try {
      await triggerDownload(
        `${getApiBase()}/api/evidence-hub/cexr/export.xlsx`,
        `gp-compliance-executive-report-${new Date().toISOString().slice(0,10)}.xlsx`,
      );
    } catch { /* */ } finally { setXlsxBusy(false); }
  }

  const s = data?.summary;

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <FileText className="w-4 h-4 text-primary" />
            <span className="text-[10px] font-mono font-bold text-primary uppercase tracking-widest">
              GP Invention · CEXR
            </span>
          </div>
          <h1 className="text-3xl font-bold text-foreground mb-2">Compliance Executive Report</h1>
          <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
            Live multi-framework compliance posture report — suitable for CIO briefings, ATO packages,
            and audit preparation. Open the printable version to save as PDF.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              onClick={openPrint} disabled={printBusy || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-50"
            >
              {printBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
              Open Printable Report
            </button>
            <button
              onClick={dlXlsx} disabled={xlsxBusy || loading}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/60 bg-card text-sm font-semibold hover:border-border hover:bg-muted/30 transition-all disabled:opacity-50"
            >
              {xlsxBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />}
              Download Excel Report
            </button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-20 justify-center">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-sm">Aggregating compliance data across all 8 frameworks…</span>
          </div>
        ) : !data ? (
          <div className="py-20 text-center text-muted-foreground text-sm italic">
            Sign in to load the compliance executive report.
          </div>
        ) : (
          <>
            {/* KPI strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 mb-8">
              {[
                { label: 'Avg Score',    value: s?.avgScore !== null && s?.avgScore !== undefined ? `${s.avgScore}%` : '—', color: (s?.avgScore ?? 0) >= 85 ? 'text-emerald-400' : 'text-amber-400' },
                { label: 'Controls',     value: s?.totalControls.toLocaleString() ?? '—',   color: 'text-sky-400'     },
                { label: 'Met',          value: s?.totalMet.toLocaleString() ?? '—',         color: 'text-emerald-400' },
                { label: 'Open POA&M',  value: s?.totalPoam.toLocaleString() ?? '—',        color: (s?.totalPoam ?? 0) > 0 ? 'text-amber-400' : 'text-emerald-400' },
                { label: 'Overdue',     value: s?.totalOverdue.toLocaleString() ?? '—',     color: (s?.totalOverdue ?? 0) > 0 ? 'text-red-400' : 'text-emerald-400' },
                { label: 'ECCL Events', value: s?.ecclCount.toLocaleString() ?? '—',        color: 'text-violet-400'  },
              ].map(k => (
                <div key={k.label} className="bg-card border border-border/60 rounded-xl p-4 text-center">
                  <div className={`text-2xl font-bold font-mono ${k.color}`}>{k.value}</div>
                  <div className="text-[9px] text-muted-foreground uppercase tracking-wider mt-1">{k.label}</div>
                </div>
              ))}
            </div>

            {/* Overall ATO banner */}
            {s && (
              <div className={`mb-6 flex items-center gap-4 p-4 rounded-xl border-2 ${
                s.authorized === 8
                  ? 'border-emerald-500/40 bg-emerald-500/8'
                  : s.nonCompliant > 0
                  ? 'border-red-500/40 bg-red-500/8'
                  : 'border-amber-500/40 bg-amber-500/8'
              }`}>
                {s.authorized === 8
                  ? <CheckCircle2 className="w-6 h-6 text-emerald-400 flex-shrink-0" />
                  : <AlertTriangle className="w-6 h-6 text-amber-400 flex-shrink-0" />
                }
                <div>
                  <div className={`font-bold text-sm ${s.authorized === 8 ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {s.authorized === 8
                      ? 'All 8 frameworks authorized — continuous ATO maintained.'
                      : `${s.authorized}/8 authorized · ${s.atRisk} at risk · ${s.nonCompliant} non-compliant`}
                  </div>
                  <div className="text-[10px] text-muted-foreground font-mono mt-0.5">
                    Generated: {new Date(data.generatedAt).toLocaleString()} · Data from compliance_posture_snapshots
                  </div>
                </div>
              </div>
            )}

            {/* Framework table */}
            <div className="rounded-xl border border-border/60 overflow-hidden mb-8">
              <div className="bg-muted/20 px-4 py-3 border-b border-border/60">
                <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-widest">
                  Framework Posture — All 8 Frameworks
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-border/60">
                      {['Framework','Score','vs Threshold','ATO Status','Controls','Met','POA&M','Overdue','30d Trend'].map(h => (
                        <th key={h} className="px-3 py-2.5 text-left text-[9px] font-mono font-bold text-muted-foreground uppercase tracking-wider bg-muted/10 whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.frameworks.map((fw, idx) => {
                      const cfg = STATUS_CONFIG[fw.status];
                      const Icon = cfg.icon;
                      const gap = fw.score !== null ? fw.score - fw.threshold : null;
                      return (
                        <tr key={fw.hubId} className={`border-b border-border/30 hover:bg-muted/5 transition-colors ${idx % 2 === 0 ? '' : 'bg-muted/5'}`}>
                          <td className="px-3 py-3">
                            <div className="flex items-center gap-2">
                              <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ backgroundColor: fw.hexColor }} />
                              <span className="font-medium text-foreground whitespace-nowrap">{fw.frameworkName}</span>
                            </div>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`font-mono font-bold text-sm ${
                              fw.score !== null && fw.score >= fw.threshold ? 'text-emerald-400' :
                              fw.score !== null ? 'text-red-400' : 'text-muted-foreground'
                            }`}>{fw.score !== null ? `${fw.score}%` : '—'}</span>
                          </td>
                          <td className="px-3 py-3">
                            <span className={`font-mono text-[10px] font-bold ${gap === null ? 'text-muted-foreground' : gap >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                              {gap === null ? '—' : (gap >= 0 ? '+' : '') + gap + '%'}
                            </span>
                          </td>
                          <td className="px-3 py-3">
                            <div className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded border text-[9px] font-mono font-bold ${cfg.bg} ${cfg.cls}`}>
                              <Icon className="w-3 h-3" />
                              {cfg.label}
                            </div>
                          </td>
                          <td className="px-3 py-3 text-center font-mono text-muted-foreground">{fw.total}</td>
                          <td className="px-3 py-3 text-center font-mono text-emerald-400 font-bold">{fw.met}</td>
                          <td className="px-3 py-3 text-center">
                            <span className={`font-mono font-bold ${fw.partial + fw.notMet > 0 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                              {fw.partial + fw.notMet}
                            </span>
                          </td>
                          <td className="px-3 py-3 text-center">
                            <span className={`font-mono font-bold ${fw.overdue > 0 ? 'text-red-400' : 'text-muted-foreground'}`}>{fw.overdue}</span>
                          </td>
                          <td className="px-3 py-3"><TrendBadge trend={fw.trend30d} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Evidence infrastructure */}
            <div className="rounded-xl border border-border/60 overflow-hidden">
              <div className="bg-muted/20 px-4 py-3 border-b border-border/60">
                <span className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-widest">
                  Evidence Infrastructure Active
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px bg-border/30">
                {[
                  { name: 'Evidence Chain Custody Ledger', detail: `${s?.ecclCount ?? 0} events · SHA-256 chain · CRTA-CR` },
                  { name: 'Posture Trend Snapshots',       detail: 'Daily · 30-day window · Postgres-persisted' },
                  { name: 'POA&M Schedule Persistence',    detail: 'First-write date lock · Overdue detection' },
                  { name: 'Cross-Framework Crosswalk',     detail: '10 GP artifacts × 8 frameworks' },
                  { name: 'Priority Remediation Engine',   detail: 'Risk-scored · Family criticality × cross-FW' },
                  { name: 'OSCAL SSP Generator',           detail: 'NIST OSCAL 1.1.2 · Machine-readable JSON' },
                ].map(item => (
                  <div key={item.name} className="bg-card px-5 py-4 flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="text-xs font-semibold text-foreground">{item.name}</div>
                      <div className="text-[10px] text-muted-foreground font-mono mt-0.5">{item.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
