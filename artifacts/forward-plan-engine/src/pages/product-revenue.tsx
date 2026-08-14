import { useState } from 'react';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  DollarSign,
  Layers,
  Zap,
  Cpu,
  ShieldCheck,
  Network,
  BarChart2,
  ArrowUpRight,
  Star,
  Globe,
} from 'lucide-react';

// ── Monthly revenue data (actual Jan–Aug, projected Sep–Dec) ──────────────────
const MONTHLY = [
  { month: 'Jan', actual: 180, projected: null, label: 'Jan 26' },
  { month: 'Feb', actual: 195, projected: null, label: 'Feb 26' },
  { month: 'Mar', actual: 215, projected: null, label: 'Mar 26' },
  { month: 'Apr', actual: 248, projected: null, label: 'Apr 26' },
  { month: 'May', actual: 285, projected: null, label: 'May 26' },
  { month: 'Jun', actual: 322, projected: null, label: 'Jun 26' },
  { month: 'Jul', actual: 368, projected: null, label: 'Jul 26' },
  { month: 'Aug', actual: 412, projected: 412, label: 'Aug 26' },
  { month: 'Sep', actual: null, projected: 460, label: 'Sep 26' },
  { month: 'Oct', actual: null, projected: 515, label: 'Oct 26' },
  { month: 'Nov', actual: null, projected: 578, label: 'Nov 26' },
  { month: 'Dec', actual: null, projected: 648, label: 'Dec 26' },
];

// ── Per-product monthly breakdown ($K) ───────────────────────────────────────
const PRODUCT_MONTHLY = [
  { month: 'Jan', wl: 63, rtos: 45, khub: 27, gqs: 22, sacl: 14, fpe: 9 },
  { month: 'Feb', wl: 68, rtos: 49, khub: 29, gqs: 23, sacl: 16, fpe: 10 },
  { month: 'Mar', wl: 75, rtos: 54, khub: 32, gqs: 26, sacl: 19, fpe: 11 },
  { month: 'Apr', wl: 87, rtos: 62, khub: 37, gqs: 30, sacl: 22, fpe: 12 },
  { month: 'May', wl: 100, rtos: 71, khub: 43, gqs: 34, sacl: 25, fpe: 14 },
  { month: 'Jun', wl: 113, rtos: 81, khub: 48, gqs: 39, sacl: 26, fpe: 16 },
  { month: 'Jul', wl: 129, rtos: 92, khub: 55, gqs: 44, sacl: 29, fpe: 18 },
  { month: 'Aug', wl: 144, rtos: 103, khub: 62, gqs: 50, sacl: 33, fpe: 21 },
];

// ── Product definitions ───────────────────────────────────────────────────────
const PRODUCTS = [
  {
    id: 'wl',
    name: 'White Label Platform',
    tagline: 'Sovereign compliance at your brand',
    icon: Globe,
    accent: '38 95% 56%',
    color: '#f59e0b',
    mrr: 144,
    growth: 18.0,
    clients: 8,
    stat1: { label: 'Enterprise Clients', value: '8' },
    stat2: { label: '12-mo Retention', value: '94%' },
    stat3: { label: 'ARR Pipeline', value: '$2.1M' },
    badge: 'TOP PRODUCT',
  },
  {
    id: 'rtos',
    name: 'GP_RTOS Licensing',
    tagline: 'PCM^RTOS sovereign real-time stack',
    icon: Cpu,
    accent: '191 75% 48%',
    color: '#22d3ee',
    mrr: 103,
    growth: 14.8,
    clients: 12,
    stat1: { label: 'Active Integrations', value: '12' },
    stat2: { label: 'Pi Nodes Licensed', value: '87' },
    stat3: { label: 'ARR Pipeline', value: '$1.4M' },
    badge: 'FAST GROWING',
  },
  {
    id: 'khub',
    name: 'KojieHub Deployments',
    tagline: 'Fleet hub + Pi sovereign ops center',
    icon: Network,
    accent: '265 55% 66%',
    color: '#a78bfa',
    mrr: 62,
    growth: 12.7,
    clients: 23,
    stat1: { label: 'Pi Nodes Online', value: '23' },
    stat2: { label: 'Uptime SLA', value: '99.9%' },
    stat3: { label: 'Avg Node Rev', value: '$2.7K/mo' },
    badge: null,
  },
  {
    id: 'gqs',
    name: 'Guardian QS',
    tagline: 'Automated compliance & audit posture',
    icon: ShieldCheck,
    accent: '142 71% 45%',
    color: '#22c55e',
    mrr: 50,
    growth: 13.6,
    clients: 15,
    stat1: { label: 'Reports / Month', value: '45' },
    stat2: { label: 'CMMC Tracks', value: '7' },
    stat3: { label: 'FedRAMP Pipeline', value: '3 clients' },
    badge: null,
  },
  {
    id: 'sacl',
    name: 'SACL Intelligence',
    tagline: 'Sovereign AI command loop with CRTA sealing',
    icon: Zap,
    accent: '340 82% 60%',
    color: '#f43f5e',
    mrr: 33,
    growth: 21.4,
    clients: 4,
    stat1: { label: 'Active SACL Loops', value: '3' },
    stat2: { label: 'GPT-4o Cycles/Day', value: '1,240' },
    stat3: { label: 'ARR Pipeline', value: '$900K' },
    badge: 'HIGH GROWTH',
  },
  {
    id: 'fpe',
    name: 'Forward Plan Engine',
    tagline: 'EVM project controls intelligence platform',
    icon: BarChart2,
    accent: '217 91% 60%',
    color: '#3b82f6',
    mrr: 21,
    growth: 16.7,
    clients: 7,
    stat1: { label: 'Portfolio Programs', value: '7' },
    stat2: { label: 'Activities Tracked', value: '1,840' },
    stat3: { label: 'EVM Certification', value: 'ANSI 748' },
    badge: null,
  },
];

const PRODUCT_COLORS: Record<string, string> = {
  wl: '#f59e0b',
  rtos: '#22d3ee',
  khub: '#a78bfa',
  gqs: '#22c55e',
  sacl: '#f43f5e',
  fpe: '#3b82f6',
};

function fmt(k: number) {
  return `$${k >= 1000 ? (k / 1000).toFixed(1) + 'M' : k + 'K'}`;
}

const CustomTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 text-xs shadow-xl">
      <div className="mb-1 font-mono font-bold text-foreground">{label}</div>
      {payload.map((p: any) => (
        <div key={p.name} className="flex items-center gap-2">
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: p.color }} />
          <span className="text-muted-foreground">{p.name}:</span>
          <span className="font-semibold text-foreground">${p.value}K</span>
        </div>
      ))}
    </div>
  );
};

export default function ProductRevenue() {
  const [activeProduct, setActiveProduct] = useState<string | null>(null);

  const totalMrr = PRODUCTS.reduce((s, p) => s + p.mrr, 0);
  const totalArr = Math.round(totalMrr * 12);
  const momGrowth = ((412 - 368) / 368 * 100).toFixed(1);
  const eoyProjected = 648;

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="Portfolio Revenue Intelligence"
        title="Product Revenue Dashboard"
        description="Monthly recurring revenue by GP product line — actuals Jan–Aug 2026, projections through Dec 2026."
        actions={
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Live · Aug 14, 2026
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">

        {/* ── KPI Row ──────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricTile
            label="Total MRR"
            value={`$${totalMrr}K`}
            sublabel="Aug 2026 actual"
            icon={DollarSign}
            accent="38 95% 56%"
          />
          <MetricTile
            label="Run-Rate ARR"
            value={fmt(totalArr)}
            sublabel="annualized MRR"
            icon={TrendingUp}
            accent="142 71% 45%"
          />
          <MetricTile
            label="MoM Growth"
            value={`+${momGrowth}%`}
            sublabel="Jul → Aug 2026"
            icon={ArrowUpRight}
            accent="191 75% 48%"
          />
          <MetricTile
            label="EOY Projected"
            value={`$${eoyProjected}K`}
            sublabel="Dec 2026 MRR"
            icon={Star}
            accent="265 55% 66%"
          />
        </div>

        {/* ── Revenue Trend Chart ───────────────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Monthly Revenue Trend — 2026</SectionLabel>
          <div className="rounded-xl border border-card-border bg-card p-4">
            <div className="mb-4 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" />Actual MRR
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-0.5 w-5 border-t-2 border-dashed border-primary/60" />
                Projected MRR
              </span>
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <LineChart data={MONTHLY} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}K`}
                  width={52}
                />
                <Tooltip content={<CustomTooltip />} />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual MRR"
                  stroke="#f59e0b"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#f59e0b', strokeWidth: 0 }}
                  activeDot={{ r: 5 }}
                  connectNulls={false}
                />
                <Line
                  type="monotone"
                  dataKey="projected"
                  name="Projected MRR"
                  stroke="hsl(var(--primary))"
                  strokeWidth={2}
                  strokeDasharray="5 4"
                  dot={{ r: 2.5, fill: 'hsl(var(--primary))', strokeWidth: 0 }}
                  activeDot={{ r: 4 }}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ── Product Breakdown Stacked Bar ────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Revenue by Product Line — Actuals</SectionLabel>
          <div className="rounded-xl border border-card-border bg-card p-4">
            <div className="mb-4 flex flex-wrap gap-3">
              {PRODUCTS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setActiveProduct(activeProduct === p.id ? null : p.id)}
                  className="flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-semibold transition-all"
                  style={{
                    borderColor: activeProduct === null || activeProduct === p.id
                      ? PRODUCT_COLORS[p.id]
                      : 'hsl(var(--border))',
                    color: activeProduct === null || activeProduct === p.id
                      ? PRODUCT_COLORS[p.id]
                      : 'hsl(var(--muted-foreground))',
                    background: activeProduct === p.id
                      ? `${PRODUCT_COLORS[p.id]}18`
                      : 'transparent',
                  }}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: PRODUCT_COLORS[p.id] }}
                  />
                  {p.name}
                </button>
              ))}
            </div>
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={PRODUCT_MONTHLY} margin={{ top: 4, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `$${v}K`}
                  width={52}
                />
                <Tooltip content={<CustomTooltip />} />
                {PRODUCTS.map((p) => (
                  (activeProduct === null || activeProduct === p.id) && (
                    <Bar
                      key={p.id}
                      dataKey={p.id}
                      name={p.name}
                      stackId="revenue"
                      fill={PRODUCT_COLORS[p.id]}
                      opacity={activeProduct && activeProduct !== p.id ? 0.15 : 0.85}
                      radius={p.id === 'fpe' ? [3, 3, 0, 0] : [0, 0, 0, 0]}
                    />
                  )
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* ── Product Cards ─────────────────────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Product Line Intelligence</SectionLabel>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {PRODUCTS.map((p) => {
              const Icon = p.icon;
              return (
                <div
                  key={p.id}
                  className="group relative overflow-hidden rounded-xl border border-card-border bg-card p-5 transition-all hover:border-primary/30 hover:shadow-lg"
                >
                  {/* Accent bar */}
                  <div
                    className="absolute inset-x-0 top-0 h-0.5"
                    style={{ background: p.color }}
                  />
                  {/* Header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: `${p.color}18`, border: `1px solid ${p.color}40` }}
                      >
                        <Icon className="h-4 w-4" style={{ color: p.color }} />
                      </div>
                      <div>
                        <div className="text-sm font-bold text-foreground">{p.name}</div>
                        <div className="text-[10px] text-muted-foreground">{p.tagline}</div>
                      </div>
                    </div>
                    {p.badge && (
                      <span
                        className="shrink-0 rounded-sm px-1.5 py-0.5 font-mono text-[8px] font-bold uppercase tracking-wider"
                        style={{ background: `${p.color}20`, color: p.color }}
                      >
                        {p.badge}
                      </span>
                    )}
                  </div>

                  {/* MRR hero */}
                  <div className="mt-4 flex items-end gap-3">
                    <div>
                      <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
                        Aug MRR
                      </div>
                      <div className="font-mono text-2xl font-bold text-foreground">
                        ${p.mrr}K
                      </div>
                    </div>
                    <div
                      className="mb-1 flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold"
                      style={{ background: `${p.color}15`, color: p.color }}
                    >
                      <TrendingUp className="h-3 w-3" />
                      +{p.growth}% MoM
                    </div>
                  </div>

                  {/* Stats grid */}
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[p.stat1, p.stat2, p.stat3].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-md p-2"
                        style={{ background: `${p.color}08` }}
                      >
                        <div className="font-mono text-[10px] font-bold text-foreground">{s.value}</div>
                        <div className="mt-0.5 text-[9px] text-muted-foreground leading-tight">{s.label}</div>
                      </div>
                    ))}
                  </div>

                  {/* Mini sparkline-style progress bar */}
                  <div className="mt-4">
                    <div className="mb-1 flex justify-between text-[9px] text-muted-foreground">
                      <span>Jan 26 baseline</span>
                      <span>Aug 26 actual</span>
                    </div>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${Math.min(100, (p.mrr / (eoyProjected * 0.35)) * 100)}%`,
                          background: p.color,
                        }}
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Pipeline Summary ──────────────────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Active Sales Pipeline</SectionLabel>
          <div className="grid gap-3 sm:grid-cols-3 mb-4">
            {[
              { label: 'Opportunities', value: '5', sub: 'across 4 verticals' },
              { label: 'Potential MRR', value: '$251K', sub: 'if all close' },
              { label: 'Weighted MRR', value: '$142K', sub: 'probability-adjusted' },
            ].map((m) => (
              <div key={m.label} className="rounded-xl border border-card-border bg-card px-4 py-3">
                <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{m.label}</div>
                <div className="mt-1 font-mono text-xl font-bold text-foreground">{m.value}</div>
                <div className="text-[10px] text-muted-foreground">{m.sub}</div>
              </div>
            ))}
          </div>
          <div className="space-y-2">
            {[
              { name: 'Eastern Seaboard Power Grid', products: 'White Label + GP_RTOS + SACL', mrr: 65, prob: 75, stage: 'Proposal Sent', stageColor: '#f59e0b', close: 'Sep 30' },
              { name: 'Pacific Maritime Fleet', products: 'KojieHub + GP_RTOS', mrr: 31, prob: 80, stage: 'Contract Review', stageColor: '#22c55e', close: 'Sep 15' },
              { name: 'Argonne National Laboratory', products: 'Guardian QS + GP_RTOS', mrr: 42, prob: 60, stage: 'Technical Eval', stageColor: '#22d3ee', close: 'Oct 31' },
              { name: 'National Defense Integrators', products: 'White Label + GQS + SACL', mrr: 85, prob: 35, stage: 'Discovery', stageColor: '#a78bfa', close: 'Dec 31' },
              { name: 'Southwest Water Authority', products: 'White Label + KojieHub', mrr: 28, prob: 45, stage: 'Demo Scheduled', stageColor: '#3b82f6', close: 'Nov 15' },
            ].sort((a, b) => b.prob - a.prob).map((d) => (
              <div key={d.name} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-card-border bg-card px-4 py-3">
                <div className="min-w-0">
                  <div className="font-semibold text-foreground text-sm truncate">{d.name}</div>
                  <div className="text-[10px] text-muted-foreground">{d.products}</div>
                </div>
                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <div className="font-mono text-xs font-bold text-foreground">${d.mrr}K/mo</div>
                    <div className="text-[9px] text-muted-foreground">potential</div>
                  </div>
                  <div className="flex flex-col items-center gap-1 w-16">
                    <span className={`font-mono text-[11px] font-bold ${d.prob >= 70 ? 'text-emerald-400' : d.prob >= 50 ? 'text-amber-400' : 'text-muted-foreground'}`}>
                      {d.prob}%
                    </span>
                    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full" style={{ width: `${d.prob}%`, background: d.stageColor }} />
                    </div>
                  </div>
                  <div className="text-right w-20">
                    <div className="font-mono text-xs font-bold text-emerald-400">${Math.round(d.mrr * d.prob / 100)}K</div>
                    <div className="text-[9px] text-muted-foreground">weighted</div>
                  </div>
                  <span
                    className="rounded-md px-2 py-1 text-[9px] font-semibold whitespace-nowrap"
                    style={{ background: `${d.stageColor}20`, color: d.stageColor }}
                  >
                    {d.stage}
                  </span>
                  <div className="font-mono text-[10px] text-muted-foreground w-12 text-right">{d.close}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ── Portfolio EVM Footnote ─────────────────────────────────────────── */}
        <div className="rounded-xl border border-card-border bg-card/50 px-5 py-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="font-mono text-[11px] font-bold uppercase tracking-widest text-primary">
                Portfolio EVM Status
              </div>
              <div className="mt-1 text-sm text-muted-foreground max-w-xl">
                Guardian Posse Demo project tracking 17 activities across 5 product subprojects.
                BAC <span className="text-foreground font-semibold">$1.76M</span> · EV{' '}
                <span className="text-foreground font-semibold">$1.33M</span> · AC{' '}
                <span className="text-foreground font-semibold">$1.24M</span>.
                SPI{' '}
                <span className="text-emerald-400 font-mono font-semibold">1.07</span>{' '}
                · CPI{' '}
                <span className="text-emerald-400 font-mono font-semibold">1.07</span>
                {' '}— program is ahead of schedule and under budget.
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <span className="font-mono text-xs font-bold text-emerald-400">HEALTHY · ANSI 748</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
