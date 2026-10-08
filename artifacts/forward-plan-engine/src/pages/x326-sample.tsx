import { useEffect, useMemo, useState } from 'react';
import { Link } from 'wouter';
import { ChevronRight, Download, FileText, Archive, FileCode, Search, AlertTriangle } from 'lucide-react';
import { PageHeader } from '@/components/fpe/shell';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import sample from '@/data/x326-sample.json';

const d = sample;
const money = (v: number | string) =>
  Number(v).toLocaleString('en-US', { maximumFractionDigits: 0 });
const base = () => `${window.location.origin}/api/fpe/samples/x326/downloads`;
const PAGE = 50;

export default function X326Sample() {
  const [q, setQ] = useState('');
  const [page, setPage] = useState(0);
  useEffect(() => {
    const prev = document.title;
    document.title = 'X-326 Historical Sample | Forward Plan Engine';
    return () => { document.title = prev; };
  }, []);

  const wps = d.work_packages;
  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return wps;
    return wps.filter((w) =>
      [w.activity_id, w.name, w.wbs, w.clin, w.charge_number].some((x) => String(x ?? '').toLowerCase().includes(s)));
  }, [q, wps]);
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE));
  const cur = Math.min(page, pages - 1);
  const rows = filtered.slice(cur * PAGE, cur * PAGE + PAGE);
  const m = d.metrics;
  const fc = d.timing.finish_comparisons;

  const downloads = [
    { k: 'report', label: 'Report (HTML)', icon: FileText, file: 'x326-report.html' },
    { k: 'plan', label: 'Plan (Markdown)', icon: FileCode, file: 'x326-plan.md' },
    { k: 'evidence', label: 'Evidence (ZIP)', icon: Archive, file: 'x326-evidence.zip' },
  ];

  const kpis = [
    ['BAC', money(m.BAC)], ['EV', money(m.EV)], ['Recorded AC', money(m.AC)],
    ['Recorded CV', money(m.CV)], ['CPI', Number(m.CPI).toFixed(3)], ['SPI', Number(m.SPI).toFixed(3)],
  ];

  return (
    <div className="flex-1 overflow-y-auto pb-16" data-testid="page-x326-sample">
      <PageHeader
        eyebrow="Historical Sample - Read Only"
        title={d.name}
        description="Published historical case materials. Not a live tenant project; no simulation or editing."
        actions={downloads.map((x) => (
          <Button key={x.k} variant="outline" asChild>
            <a href={`${base()}/${x.k}`} download={x.file} data-testid={`link-download-${x.k}`}>
              <Download className="h-4 w-4" />{x.label}
            </a>
          </Button>
        ))}
      />
      <div className="space-y-8 px-4 py-6 md:px-8">
        <nav className="flex items-center gap-1 text-xs text-muted-foreground" data-testid="breadcrumb-sample">
          <Link href="/projects" className="hover:text-primary" data-testid="link-breadcrumb-projects">Projects</Link>
          <ChevronRight className="h-3 w-3" /><span>Samples</span>
          <ChevronRight className="h-3 w-3" /><span className="text-foreground">X-326</span>
        </nav>

        <section className="grid grid-cols-2 gap-3 md:grid-cols-6">
          {kpis.map(([l, v]) => (
            <div key={l} className="rounded-lg border border-card-border bg-card p-3" data-testid={`kpi-${l}`}>
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{l}</div>
              <div className="mt-1 font-mono text-lg font-bold tabular-nums">{v}</div>
            </div>
          ))}
          <div className="col-span-2 text-[11px] text-muted-foreground md:col-span-6">
            {d.units}. Status date {d.status_date}. {d.counts.control_accounts} control accounts, {d.counts.work_packages} work packages.
          </div>
        </section>

        <section className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4" data-testid="callout-cv">
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-400">
              <AlertTriangle className="h-4 w-4" />Favorable CV is not verified savings
            </div>
            <p className="text-sm text-muted-foreground">
              Recorded cost variance of {money(m.CV)} (CPI {Number(m.CPI).toFixed(3)}) is what the source recorded. It has not been
              verified as realized savings, and no activity-level actual cost is shown because actuals exist only at control-account grain.
            </p>
          </div>
          <div className="rounded-lg border border-amber-500/40 bg-amber-500/5 p-4" data-testid="callout-dates">
            <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-amber-400">
              <AlertTriangle className="h-4 w-4" />Source date and finish discrepancy
            </div>
            <p className="text-sm text-muted-foreground">
              Program actual finish is {d.program_actual_finish}; scheduled finish {d.program_scheduled_finish}; status date {d.status_date}.
              {' '}{d.timing.leaf_finishes_after_program_finish} work package ({d.timing.affected_activity_ids.join(', ')}) finishes after the
              program actual finish; latest leaf finish {d.timing.latest_leaf_actual_finish}. Versus planned: {fc.Later} later, {fc.Earlier} earlier, {fc['Same day']} same day.
            </p>
            <p className="mt-1 text-xs text-muted-foreground">{d.timing.comparison_note}</p>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider">Control account breakdown</h2>
          <div className="overflow-x-auto rounded-lg border border-card-border bg-card">
            <table className="w-full text-sm" data-testid="table-accounts">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2">Account</th><th className="px-3 py-2">CLIN</th>
                  <th className="px-3 py-2 text-right">WPs</th><th className="px-3 py-2 text-right">BAC</th>
                  <th className="px-3 py-2 text-right">EV</th><th className="px-3 py-2 text-right">AC</th>
                  <th className="px-3 py-2 text-right">Recorded CV</th><th className="px-3 py-2 text-right">CPI</th>
                </tr>
              </thead>
              <tbody>
                {d.control_accounts.map((a) => (
                  <tr key={a.id} className="border-b border-border last:border-0" data-testid={`row-account-${a.id}`}>
                    <td className="px-3 py-2"><div className="font-medium">{a.name}</div>
                      <div className="font-mono text-[11px] text-muted-foreground">{a.wbs} / {a.charge_number}</div></td>
                    <td className="px-3 py-2 font-mono text-xs">{a.clin}</td>
                    <td className="px-3 py-2 text-right font-mono">{a.work_packages}</td>
                    <td className="px-3 py-2 text-right font-mono">{money(a.BAC)}</td>
                    <td className="px-3 py-2 text-right font-mono">{money(a.EV)}</td>
                    <td className="px-3 py-2 text-right font-mono">{money(a.AC)}</td>
                    <td className="px-3 py-2 text-right font-mono">{money(a.CV)}</td>
                    <td className="px-3 py-2 text-right font-mono">{Number(a.CPI).toFixed(3)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">Work-package rows are leaf records; summing hierarchy rows would double-count BAC.</p>
        </section>

        <section>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider">Work-package register ({filtered.length} of {wps.length})</h2>
            <div className="relative w-full max-w-xs">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input value={q} onChange={(e) => { setQ(e.target.value); setPage(0); }} placeholder="Search ID, name, WBS, CLIN..."
                className="pl-9" data-testid="input-search-wps" />
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-card-border bg-card">
            <table className="w-full text-sm" data-testid="table-wps">
              <thead>
                <tr className="border-b border-border text-left text-[11px] uppercase tracking-wider text-muted-foreground">
                  <th className="px-3 py-2">Activity</th><th className="px-3 py-2">WBS</th>
                  <th className="px-3 py-2 text-right">BAC</th><th className="px-3 py-2">Planned finish</th>
                  <th className="px-3 py-2">Actual finish</th><th className="px-3 py-2 text-right">Delta days</th>
                  <th className="px-3 py-2">%</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((w) => (
                  <tr key={w.id} className="border-b border-border last:border-0" data-testid={`row-wp-${w.activity_id}`}>
                    <td className="px-3 py-2"><div className="font-mono text-xs">{w.activity_id}</div>
                      <div className="max-w-md truncate text-xs text-muted-foreground">{w.name}</div></td>
                    <td className="px-3 py-2 font-mono text-[11px]">{w.wbs}</td>
                    <td className="px-3 py-2 text-right font-mono">{money(w.BAC)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{w.planned_finish}</td>
                    <td className="px-3 py-2 font-mono text-xs">{w.actual_finish}</td>
                    <td className="px-3 py-2 text-right font-mono text-xs">{w.finish_delta_calendar_days} <span className="text-muted-foreground">{w.finish_comparison}</span></td>
                    <td className="px-3 py-2"><Badge variant="outline" className="font-mono text-[10px]">{w.percent_complete}</Badge></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={7} className="px-3 py-8 text-center text-muted-foreground">No matching work packages.</td></tr>}
              </tbody>
            </table>
          </div>
          <div className="mt-2 flex items-center justify-end gap-2 text-xs">
            <Button size="sm" variant="outline" disabled={cur === 0} onClick={() => setPage(cur - 1)} data-testid="button-prev">Prev</Button>
            <span className="font-mono">{cur + 1} / {pages}</span>
            <Button size="sm" variant="outline" disabled={cur >= pages - 1} onClick={() => setPage(cur + 1)} data-testid="button-next">Next</Button>
          </div>
        </section>

        <section>
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wider">Findings and limits</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {d.findings.map((f) => (
              <div key={f.topic} className="rounded-lg border border-card-border bg-card p-3" data-testid="finding">
                <div className="flex items-center gap-2 text-sm font-semibold">{f.topic}
                  <Badge variant="outline" className="font-mono text-[10px] uppercase">{f.severity}</Badge></div>
                <p className="mt-1 text-xs text-muted-foreground">{f.fact}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="text-xs text-muted-foreground" data-testid="source-info">
          Source SHA-256 <span className="break-all font-mono">{d.source.sha256}</span>; project {d.project}.
        </section>
      </div>
    </div>
  );
}
