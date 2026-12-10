/**
 * ComplianceOverview.tsx
 * Side-by-side compliance scorecard for FedRAMP, NERC CIP, NIST AI RMF, SOC 2.
 * Scores are computed from the same static control arrays used by each framework page.
 */
import { Link } from 'wouter';
import { Shield, CheckCircle2, Clock, ArrowRight, BarChart3, Printer } from 'lucide-react';
import { FrameworkMeta } from '@/components/FrameworkEvidencePage';
import { FW as FedRAMP } from './FedRampEvidence';
import { FW as NercCip } from './NercCipEvidence';
import { FW as NistAiRmf } from './NistAiRmf';
import { FW as Soc2 } from './Soc2Evidence';

const FRAMEWORK_ROUTES: Record<string, string> = {
  fedramp:    '/fedramp',
  'nerc-cip': '/nerc-cip',
  'nist-ai-rmf': '/nist-ai-rmf',
  soc2:       '/soc2',
};

function computeStats(fw: FrameworkMeta) {
  const all     = fw.families.flatMap(f => f.controls);
  const total   = all.length;
  const met     = all.filter(c => c.status === 'MET').length;
  const partial = all.filter(c => c.status === 'PARTIAL').length;
  const poam    = all.filter(c => !!c.poamId).length;
  const score   = total > 0 ? Math.round((met / total) * 100) : 0;
  return { total, met, partial, poam, score };
}

function scoreColor(score: number) {
  if (score >= 95) return { text: 'text-emerald-400', bar: 'bg-emerald-500', badge: 'bg-emerald-900/30 border-emerald-700/30 text-emerald-400' };
  if (score >= 80) return { text: 'text-yellow-400',  bar: 'bg-yellow-500',  badge: 'bg-yellow-900/30 border-yellow-700/30 text-yellow-400' };
  return               { text: 'text-red-400',        bar: 'bg-red-500',     badge: 'bg-red-900/30 border-red-700/30 text-red-400' };
}

interface FrameworkCardProps {
  fw: FrameworkMeta;
}

function FrameworkCard({ fw }: FrameworkCardProps) {
  const stats = computeStats(fw);
  const colors = scoreColor(stats.score);
  const route  = FRAMEWORK_ROUTES[fw.id] ?? '/';

  return (
    <div className="bg-card border border-border rounded-xl overflow-hidden flex flex-col hover:border-primary/30 transition-colors group">

      {/* Accent bar */}
      <div className="h-1" style={{ backgroundColor: fw.accentColor }} />

      {/* Header */}
      <div className="px-5 pt-5 pb-3 flex items-start gap-3">
        <div className="p-2 rounded-lg shrink-0" style={{ backgroundColor: `${fw.accentColor}18` }}>
          <Shield className="w-5 h-5" style={{ color: fw.accentColor }} />
        </div>
        <div className="flex-1 min-w-0">
          <div
            className="inline-block text-[10px] font-mono font-bold px-2 py-0.5 rounded border mb-1"
            style={{ color: fw.accentColor, borderColor: `${fw.accentColor}40`, backgroundColor: `${fw.accentColor}12` }}
          >
            {fw.badgeLabel}
          </div>
          <h2 className="text-sm font-semibold text-foreground leading-tight">{fw.name}</h2>
          <p className="text-[11px] text-muted-foreground mt-0.5">{fw.version}</p>
        </div>
      </div>

      {/* Score */}
      <div className="px-5 pb-4">
        <div className="flex items-end gap-3 mb-2">
          <span className={`text-4xl font-bold font-mono ${colors.text}`}>{stats.score}%</span>
          <span className="text-xs text-muted-foreground pb-1.5 font-mono">posture score</span>
        </div>
        <div className="h-2 bg-muted rounded-full overflow-hidden mb-1">
          <div
            className={`h-full ${colors.bar} rounded-full transition-all`}
            style={{ width: `${stats.score}%` }}
          />
        </div>
        <p className="text-[10px] text-muted-foreground font-mono">as of {fw.asOfDate ?? 'current build'}</p>
      </div>

      {/* Stats row */}
      <div className="px-5 pb-4 grid grid-cols-3 gap-2">
        {/* MET */}
        <div className="bg-muted/20 rounded-lg px-2.5 py-2 text-center border border-border/40">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            <span className="text-sm font-bold font-mono text-emerald-400">{stats.met}</span>
          </div>
          <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-wide">MET</div>
        </div>

        {/* Total */}
        <div className="bg-muted/20 rounded-lg px-2.5 py-2 text-center border border-border/40">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <BarChart3 className="w-3 h-3 text-muted-foreground" />
            <span className="text-sm font-bold font-mono text-foreground">{stats.total}</span>
          </div>
          <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-wide">Controls</div>
        </div>

        {/* Open POAMs */}
        <div className="bg-muted/20 rounded-lg px-2.5 py-2 text-center border border-border/40">
          <div className="flex items-center justify-center gap-1 mb-0.5">
            <Clock className="w-3 h-3 text-yellow-400" />
            <span className={`text-sm font-bold font-mono ${stats.poam > 0 ? 'text-yellow-400' : 'text-muted-foreground'}`}>
              {stats.poam}
            </span>
          </div>
          <div className="text-[9px] text-muted-foreground font-mono uppercase tracking-wide">Open POAM</div>
        </div>
      </div>

      {/* Footer link */}
      <div className="mt-auto px-5 pb-5">
        <Link
          href={route}
          className="flex items-center justify-between w-full px-3 py-2 rounded-lg border border-border/60 text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all group-hover:border-primary/30"
        >
          <span>View full evidence</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}

// ── Aggregate summary bar ──────────────────────────────────────────────────────

function AggregateBar({ frameworks }: { frameworks: FrameworkMeta[] }) {
  const allStats = frameworks.map(computeStats);
  const totalControls = allStats.reduce((s, x) => s + x.total, 0);
  const totalMet      = allStats.reduce((s, x) => s + x.met, 0);
  const totalPoam     = allStats.reduce((s, x) => s + x.poam, 0);
  const avgScore      = Math.round((totalMet / totalControls) * 100);
  const colors        = scoreColor(avgScore);

  return (
    <div className="bg-card border border-border rounded-xl p-5 mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-widest mb-1">
            Aggregate Posture — {frameworks.length} Frameworks
          </p>
          <div className="flex items-baseline gap-3">
            <span className={`text-3xl font-bold font-mono ${colors.text}`}>{avgScore}%</span>
            <span className="text-sm text-muted-foreground">
              {totalMet} / {totalControls} controls MET
            </span>
          </div>
        </div>
        <div className="flex gap-4 text-center">
          <div>
            <div className="text-xl font-bold font-mono text-foreground">{totalControls}</div>
            <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wide">Total Controls</div>
          </div>
          <div>
            <div className="text-xl font-bold font-mono text-emerald-400">{totalMet}</div>
            <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wide">MET</div>
          </div>
          <div>
            <div className={`text-xl font-bold font-mono ${totalPoam > 0 ? 'text-yellow-400' : 'text-muted-foreground'}`}>{totalPoam}</div>
            <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wide">Open POAMs</div>
          </div>
        </div>
      </div>

      {/* Aggregate bar */}
      <div className="mt-4 h-2 bg-muted rounded-full overflow-hidden">
        <div className={`h-full ${colors.bar} rounded-full transition-all`} style={{ width: `${avgScore}%` }} />
      </div>

      {/* Per-framework mini bars */}
      <div className="mt-3 grid grid-cols-2 sm:grid-cols-4 gap-2">
        {frameworks.map((fw, i) => {
          const s = allStats[i];
          const c = scoreColor(s.score);
          return (
            <div key={fw.id} className="flex items-center gap-2">
              <div className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: fw.accentColor }} />
              <div className="flex-1 min-w-0">
                <div className="text-[10px] font-mono text-muted-foreground truncate">{fw.badgeLabel}</div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <div className="flex-1 h-1 bg-muted rounded-full overflow-hidden">
                    <div className={`h-full ${c.bar} rounded-full`} style={{ width: `${s.score}%` }} />
                  </div>
                  <span className={`text-[10px] font-mono font-bold ${c.text} shrink-0`}>{s.score}%</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ── Page ───────────────────────────────────────────────────────────────────────

const FRAMEWORKS = [FedRAMP, NercCip, NistAiRmf, Soc2];

function printScorecard() {
  const allStats = FRAMEWORKS.map(fw => {
    const all     = fw.families.flatMap(f => f.controls);
    const total   = all.length;
    const met     = all.filter(c => c.status === 'MET').length;
    const partial = all.filter(c => c.status === 'PARTIAL').length;
    const poam    = all.filter(c => !!c.poamId).length;
    const score   = total > 0 ? Math.round((met / total) * 100) : 0;
    return { fw, total, met, partial, poam, score };
  });
  const totalControls = allStats.reduce((s, x) => s + x.total, 0);
  const totalMet      = allStats.reduce((s, x) => s + x.met, 0);
  const totalPoam     = allStats.reduce((s, x) => s + x.poam, 0);
  const avgScore      = Math.round((totalMet / totalControls) * 100);

  const rows = allStats.map(({ fw, total, met, partial, poam, score }) => `
    <tr>
      <td><strong>${fw.badgeLabel}</strong><br><span style="font-size:11px;color:#666">${fw.name}</span></td>
      <td style="text-align:center">${score}%</td>
      <td style="text-align:center">${met} / ${total}</td>
      <td style="text-align:center">${partial}</td>
      <td style="text-align:center">${poam}</td>
    </tr>`).join('');

  const html = `<!DOCTYPE html><html><head><title>Compliance Scorecard — ${new Date().toLocaleDateString()}</title>
  <style>
    body { font-family: Arial, sans-serif; margin: 40px; color: #111; font-size: 13px; }
    h1 { font-size: 20px; margin-bottom: 4px; }
    .sub { color: #555; font-size: 12px; margin-bottom: 24px; }
    .aggregate { background: #f5f5f5; border: 1px solid #ddd; border-radius: 8px; padding: 16px; margin-bottom: 24px; display: flex; gap: 32px; align-items: center; }
    .big { font-size: 36px; font-weight: 700; font-family: monospace; }
    .stat { text-align: center; }
    .stat-val { font-size: 22px; font-weight: 700; font-family: monospace; }
    .stat-label { font-size: 10px; color: #555; text-transform: uppercase; letter-spacing: .05em; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; }
    th { background: #222; color: #fff; padding: 8px 10px; text-align: left; font-size: 11px; text-transform: uppercase; letter-spacing: .05em; }
    td { padding: 8px 10px; border-bottom: 1px solid #eee; vertical-align: top; }
    tr:last-child td { border-bottom: none; }
    .footer { margin-top: 32px; font-size: 10px; color: #888; border-top: 1px solid #ddd; padding-top: 12px; }
    @media print { body { margin: 20px; } }
  </style></head><body>
  <h1>Compliance Scorecard</h1>
  <div class="sub">Generated ${new Date().toLocaleString()} · CONFIDENTIAL</div>
  <div class="aggregate">
    <div><div class="big">${avgScore}%</div><div style="font-size:12px;color:#555">Aggregate Posture · 4 Frameworks</div></div>
    <div class="stat"><div class="stat-val">${totalControls}</div><div class="stat-label">Total Controls</div></div>
    <div class="stat"><div class="stat-val">${totalMet}</div><div class="stat-label">MET</div></div>
    <div class="stat"><div class="stat-val">${totalPoam}</div><div class="stat-label">Open POAMs</div></div>
  </div>
  <table>
    <thead><tr>
      <th>Framework</th><th style="text-align:center">Score</th>
      <th style="text-align:center">MET / Total</th>
      <th style="text-align:center">Partial</th>
      <th style="text-align:center">POAMs</th>
    </tr></thead>
    <tbody>${rows}</tbody>
  </table>
  <div class="footer">Score = MET ÷ Total controls. PARTIAL controls count against the score. Data as of July 31, 2026.</div>
  </body></html>`;

  const w = window.open('', '_blank', 'width=860,height=700');
  if (!w) return;
  w.document.write(html);
  w.document.close();
  w.focus();
  w.print();
}

export default function ComplianceOverview() {
  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Page header */}
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border border-primary/30 bg-primary/10 text-primary">
              COMPLIANCE OVERVIEW
            </span>
            <span className="text-[10px] font-mono text-muted-foreground">4 frameworks · static control arrays</span>
          </div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-foreground mb-2">Compliance Scorecard</h1>
              <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
                Side-by-side posture snapshot across FedRAMP Moderate, NERC CIP, NIST AI RMF, and SOC 2 Type II.
                Scores are computed directly from the per-control evidence arrays — no approximation.
              </p>
            </div>
            <button
              onClick={printScorecard}
              className="shrink-0 flex items-center gap-2 px-3 py-2 rounded-lg border border-border/60 bg-card text-xs text-muted-foreground hover:text-foreground hover:border-border transition-all"
            >
              <Printer className="w-3.5 h-3.5" />
              Print / Export PDF
            </button>
          </div>
        </div>

        {/* Aggregate summary */}
        <AggregateBar frameworks={FRAMEWORKS} />

        {/* Framework cards grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {FRAMEWORKS.map(fw => (
            <FrameworkCard key={fw.id} fw={fw} />
          ))}
        </div>

        {/* Provenance note */}
        <div className="mt-8 rounded-lg border border-border/40 bg-muted/10 p-4 text-[11px] text-muted-foreground leading-relaxed">
          <strong className="text-foreground">Score methodology</strong> — Posture score = MET controls ÷ total controls.
          A control is MET only when all evidence is present and the GP receipt primitive has been issued.
          PARTIAL controls (open POAMs) count against the score. All data as of{' '}
          <span className="font-mono">July 31, 2026</span>.
        </div>
      </div>
    </div>
  );
}
