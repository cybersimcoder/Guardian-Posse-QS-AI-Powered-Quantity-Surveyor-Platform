import React, { useState } from 'react';
import { Link } from 'wouter';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import {
  TrendingUp,
  DollarSign,
  Users,
  AlertTriangle,
  ShieldCheck,
  Globe,
  Cpu,
  Network,
  Zap,
  BarChart2,
  RefreshCw,
  ChevronRight,
  Clock,
  CheckCircle2,
  CircleDot,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Client data ───────────────────────────────────────────────────────────────

type ProductKey = 'wl' | 'rtos' | 'khub' | 'gqs' | 'sacl' | 'fpe';

const PRODUCT_LABELS: Record<ProductKey, string> = {
  wl: 'White Label',
  rtos: 'GP_RTOS',
  khub: 'KojieHub',
  gqs: 'Guardian QS',
  sacl: 'SACL Intel',
  fpe: 'Plan Engine',
};

const PRODUCT_COLORS: Record<ProductKey, string> = {
  wl: '#f59e0b',
  rtos: '#22d3ee',
  khub: '#a78bfa',
  gqs: '#22c55e',
  sacl: '#f43f5e',
  fpe: '#3b82f6',
};

const PRODUCT_ICONS: Record<ProductKey, React.ElementType> = {
  wl: Globe,
  rtos: Cpu,
  khub: Network,
  gqs: ShieldCheck,
  sacl: Zap,
  fpe: BarChart2,
};

interface Client {
  id: string;
  name: string;
  shortName: string;
  vertical: string;
  verticalCode: string;
  products: ProductKey[];
  mrr: number;
  contractStart: string;
  renewalDate: string;
  spi: number;
  cpi: number;
  activities: number;
  pm: string;
  tier: 'enterprise' | 'growth' | 'starter';
  notes: string;
}

const CLIENTS: Client[] = [
  {
    id: 'cli-001',
    name: 'Pacific Northwest Nuclear LLC',
    shortName: 'PNN LLC',
    vertical: 'Nuclear D&D',
    verticalCode: 'NUC',
    products: ['wl', 'gqs', 'rtos'],
    mrr: 42000,
    contractStart: '2025-10-01',
    renewalDate: '2026-10-01',
    spi: 1.08,
    cpi: 1.05,
    activities: 124,
    pm: 'Kojie Collins',
    tier: 'enterprise',
    notes: 'Hanford retrieval program — 3 active Pi nodes, CRTA audit trail required by NRC.',
  },
  {
    id: 'cli-002',
    name: 'ArcTech Energy Partners',
    shortName: 'ArcTech EP',
    vertical: 'Oil, Gas & Energy',
    verticalCode: 'OGE',
    products: ['wl', 'rtos', 'gqs'],
    mrr: 37000,
    contractStart: '2026-01-01',
    renewalDate: '2026-10-01',
    spi: 0.95,
    cpi: 1.07,
    activities: 98,
    pm: 'Kojie Collins',
    tier: 'enterprise',
    notes: 'Schedule slippage in Phase 2 commissioning — flagged for forward plan review.',
  },
  {
    id: 'cli-003',
    name: 'SovereignEdge Defense',
    shortName: 'SovEdge DEF',
    vertical: 'Defense / DoD',
    verticalCode: 'DEF',
    products: ['gqs', 'rtos', 'khub'],
    mrr: 35000,
    contractStart: '2026-01-15',
    renewalDate: '2027-01-15',
    spi: 0.97,
    cpi: 1.09,
    activities: 203,
    pm: 'Kojie Collins',
    tier: 'enterprise',
    notes: 'CMMC L2 ATO track — 87 Pi nodes licensed, fleet RTOS deployed.',
  },
  {
    id: 'cli-004',
    name: 'Appalachian Grid Authority',
    shortName: 'AppGrid Auth',
    vertical: 'OT / ICS Security',
    verticalCode: 'OT',
    products: ['wl', 'sacl'],
    mrr: 28000,
    contractStart: '2025-12-01',
    renewalDate: '2026-12-01',
    spi: 1.02,
    cpi: 1.04,
    activities: 87,
    pm: 'Kojie Collins',
    tier: 'growth',
    notes: 'NERC CIP compliance program — SACL loop active for anomaly reporting.',
  },
  {
    id: 'cli-005',
    name: 'MedTech Sentinel Corp',
    shortName: 'MedTech SC',
    vertical: 'Healthcare / MedTech',
    verticalCode: 'MED',
    products: ['wl', 'sacl', 'fpe'],
    mrr: 22000,
    contractStart: '2026-02-01',
    renewalDate: '2027-02-01',
    spi: 1.12,
    cpi: 1.06,
    activities: 67,
    pm: 'Kojie Collins',
    tier: 'growth',
    notes: 'FDA device lifecycle tracking via FPE — SACL generating weekly regulatory briefs.',
  },
  {
    id: 'cli-006',
    name: 'NeoCivic Analytics',
    shortName: 'NeoCivic',
    vertical: 'Government IT',
    verticalCode: 'GOV',
    products: ['gqs', 'fpe'],
    mrr: 19000,
    contractStart: '2026-03-01',
    renewalDate: '2027-03-01',
    spi: 1.04,
    cpi: 1.01,
    activities: 51,
    pm: 'Kojie Collins',
    tier: 'growth',
    notes: 'State-level FedRAMP track — 45 OSCAL control mappings automated monthly.',
  },
  {
    id: 'cli-007',
    name: 'Clearwater Municipal Utility',
    shortName: 'Clearwater MU',
    vertical: 'Utilities / Water',
    verticalCode: 'UTL',
    products: ['wl', 'khub'],
    mrr: 18000,
    contractStart: '2025-09-01',
    renewalDate: '2026-09-01',
    spi: 1.05,
    cpi: 0.98,
    activities: 43,
    pm: 'Kojie Collins',
    tier: 'starter',
    notes: 'RENEWAL IN 16 DAYS — budget CPI slightly under at 0.98. Upsell GQS.',
  },
  {
    id: 'cli-008',
    name: 'Coastal Shipyard Holdings',
    shortName: 'CoastalSY',
    vertical: 'Maritime / Shipyard',
    verticalCode: 'MAR',
    products: ['khub', 'rtos'],
    mrr: 15000,
    contractStart: '2026-04-01',
    renewalDate: '2026-11-01',
    spi: 1.00,
    cpi: 1.03,
    activities: 38,
    pm: 'Kojie Collins',
    tier: 'starter',
    notes: 'Pi fleet running on-vessel for fuel management telemetry.',
  },
];

// ── Upcoming pipeline deals ────────────────────────────────────────────────────
const PIPELINE = [
  {
    id: 'pip-001',
    name: 'Eastern Seaboard Power Grid',
    vertical: 'Utilities',
    products: ['wl', 'rtos', 'sacl'] as ProductKey[],
    mrrPotential: 65,
    probability: 75,
    closeDate: '2026-09-30',
    stage: 'Proposal Sent',
    stageColor: '#f59e0b',
  },
  {
    id: 'pip-002',
    name: 'Pacific Maritime Fleet',
    vertical: 'Maritime',
    products: ['khub', 'rtos'] as ProductKey[],
    mrrPotential: 31,
    probability: 80,
    closeDate: '2026-09-15',
    stage: 'Contract Review',
    stageColor: '#22c55e',
  },
  {
    id: 'pip-003',
    name: 'Argonne National Laboratory',
    vertical: 'National Lab',
    products: ['gqs', 'rtos'] as ProductKey[],
    mrrPotential: 42,
    probability: 60,
    closeDate: '2026-10-31',
    stage: 'Technical Eval',
    stageColor: '#22d3ee',
  },
  {
    id: 'pip-004',
    name: 'National Defense Integrators',
    vertical: 'Defense',
    products: ['wl', 'gqs', 'sacl'] as ProductKey[],
    mrrPotential: 85,
    probability: 35,
    closeDate: '2026-12-31',
    stage: 'Discovery',
    stageColor: '#a78bfa',
  },
  {
    id: 'pip-005',
    name: 'Southwest Water Authority',
    vertical: 'Utilities',
    products: ['wl', 'khub'] as ProductKey[],
    mrrPotential: 28,
    probability: 45,
    closeDate: '2026-11-15',
    stage: 'Demo Scheduled',
    stageColor: '#3b82f6',
  },
];

// ── Helpers ────────────────────────────────────────────────────────────────────

function healthScore(spi: number, cpi: number): 'green' | 'yellow' | 'red' {
  const avg = (spi + cpi) / 2;
  if (avg >= 1.0) return 'green';
  if (avg >= 0.95) return 'yellow';
  return 'red';
}

const HEALTH_STYLE = {
  green: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', dot: 'bg-emerald-500', label: 'ON TRACK' },
  yellow: { bg: 'bg-amber-500/15', text: 'text-amber-400', dot: 'bg-amber-400', label: 'WATCH' },
  red: { bg: 'bg-red-500/15', text: 'text-red-400', dot: 'bg-red-500', label: 'AT RISK' },
};

function daysUntil(dateStr: string): number {
  const now = new Date('2026-08-14');
  const target = new Date(dateStr);
  return Math.round((target.getTime() - now.getTime()) / 86400000);
}

function fmtDate(dateStr: string) {
  return new Date(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

const TIER_STYLE = {
  enterprise: { label: 'ENTERPRISE', color: '#f59e0b' },
  growth: { label: 'GROWTH', color: '#22d3ee' },
  starter: { label: 'STARTER', color: '#a78bfa' },
};

// ── Component ─────────────────────────────────────────────────────────────────

export default function ClientPortfolio() {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const totalMrr = CLIENTS.reduce((s, c) => s + c.mrr, 0);
  const renewalSoon = CLIENTS.filter((c) => daysUntil(c.renewalDate) <= 90 && daysUntil(c.renewalDate) > 0);
  const atRisk = CLIENTS.filter((c) => healthScore(c.spi, c.cpi) !== 'green');
  const avgRetention = 91;

  const totalPipelineMrr = PIPELINE.reduce((s, d) => s + d.mrrPotential, 0);
  const weightedMrr = Math.round(PIPELINE.reduce((s, d) => s + d.mrrPotential * d.probability / 100, 0));

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="Commercial Intelligence"
        title="Client Portfolio"
        description="Enterprise client delivery health, contract status, and expansion intelligence — Aug 14, 2026."
        actions={
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            {CLIENTS.length} Active Clients
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">

        {/* ── KPIs ──────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricTile
            label="Client MRR"
            value={`$${(totalMrr / 1000).toFixed(0)}K`}
            sublabel={`${CLIENTS.length} enterprise contracts`}
            icon={DollarSign}
            accent="38 95% 56%"
          />
          <MetricTile
            label="Client ARR"
            value={`$${(totalMrr * 12 / 1000000).toFixed(2)}M`}
            sublabel="annualized contract base"
            icon={TrendingUp}
            accent="142 71% 45%"
          />
          <MetricTile
            label="Renewals < 90 Days"
            value={String(renewalSoon.length)}
            sublabel={renewalSoon.map(c => c.shortName).join(', ') || 'None upcoming'}
            icon={Clock}
            accent={renewalSoon.length > 0 ? "38 95% 56%" : "142 71% 45%"}
          />
          <MetricTile
            label="Delivery Health"
            value={`${CLIENTS.filter(c => healthScore(c.spi, c.cpi) === 'green').length}/${CLIENTS.length}`}
            sublabel={atRisk.length > 0 ? `${atRisk.length} need attention` : 'All programs on track'}
            icon={atRisk.length > 0 ? AlertTriangle : CheckCircle2}
            accent={atRisk.length > 0 ? "38 95% 56%" : "142 71% 45%"}
          />
        </div>

        {/* ── Renewal Alerts ────────────────────────────────────────────────── */}
        {renewalSoon.length > 0 && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/8 px-5 py-4">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-widest text-amber-400">
              <AlertTriangle className="h-3.5 w-3.5" />
              Renewal Action Required
            </div>
            <div className="mt-2 flex flex-wrap gap-3">
              {renewalSoon.map((c) => {
                const days = daysUntil(c.renewalDate);
                return (
                  <div
                    key={c.id}
                    className="flex items-center gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
                    <div>
                      <div className="text-xs font-semibold text-foreground">{c.shortName}</div>
                      <div className="text-[10px] text-amber-400 font-mono">{days}d · {fmtDate(c.renewalDate)} · ${(c.mrr/1000).toFixed(0)}K/mo</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Client Table ──────────────────────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Active Client Roster</SectionLabel>
          <div className="overflow-hidden rounded-xl border border-card-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  <th className="px-4 py-3">Client</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">MRR</th>
                  <th className="px-4 py-3">Renewal</th>
                  <th className="px-4 py-3 text-center">SPI / CPI</th>
                  <th className="px-4 py-3 text-center">Health</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {CLIENTS.map((c) => {
                  const health = healthScore(c.spi, c.cpi);
                  const hs = HEALTH_STYLE[health];
                  const days = daysUntil(c.renewalDate);
                  const isExpanded = expandedId === c.id;
                  const tier = TIER_STYLE[c.tier];

                  return (
                    <React.Fragment key={c.id}>
                      <tr
                        className={cn(
                          'border-b border-border last:border-0 cursor-pointer transition-colors',
                          isExpanded ? 'bg-card-foreground/5' : 'hover:bg-card-foreground/3',
                        )}
                        onClick={() => setExpandedId(isExpanded ? null : c.id)}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-start gap-2.5">
                            <div
                              className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full"
                              style={{ background: tier.color, marginTop: '0.35rem' }}
                            />
                            <div>
                              <div className="font-semibold text-foreground">{c.name}</div>
                              <div className="flex items-center gap-2 mt-0.5">
                                <span
                                  className="rounded-sm px-1 py-px font-mono text-[8px] font-bold uppercase"
                                  style={{ background: `${tier.color}20`, color: tier.color }}
                                >
                                  {tier.label}
                                </span>
                                <span className="text-[10px] text-muted-foreground">{c.vertical}</span>
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="flex flex-wrap gap-1">
                            {c.products.map((pk) => {
                              const Icon = PRODUCT_ICONS[pk];
                              return (
                                <div
                                  key={pk}
                                  className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold"
                                  style={{ background: `${PRODUCT_COLORS[pk]}15`, color: PRODUCT_COLORS[pk] }}
                                  title={PRODUCT_LABELS[pk]}
                                >
                                  <Icon className="h-2.5 w-2.5" />
                                  {PRODUCT_LABELS[pk]}
                                </div>
                              );
                            })}
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-mono font-bold text-foreground">
                            ${(c.mrr / 1000).toFixed(0)}K<span className="text-muted-foreground font-normal text-xs">/mo</span>
                          </div>
                          <div className="text-[10px] text-muted-foreground">${(c.mrr * 12 / 1000).toFixed(0)}K ARR</div>
                        </td>

                        <td className="px-4 py-3">
                          <div className={cn('text-xs font-semibold', days <= 45 ? 'text-amber-400' : 'text-foreground')}>
                            {fmtDate(c.renewalDate)}
                          </div>
                          <div className={cn('text-[10px]', days <= 45 ? 'text-amber-400' : 'text-muted-foreground')}>
                            {days <= 0 ? 'EXPIRED' : `${days}d`}
                          </div>
                        </td>

                        <td className="px-4 py-3 text-center">
                          <div className="font-mono text-xs">
                            <span className={c.spi >= 1 ? 'text-emerald-400' : 'text-amber-400'}>
                              {c.spi.toFixed(2)}
                            </span>
                            {' / '}
                            <span className={c.cpi >= 1 ? 'text-emerald-400' : 'text-amber-400'}>
                              {c.cpi.toFixed(2)}
                            </span>
                          </div>
                          <div className="text-[9px] text-muted-foreground">{c.activities} acts</div>
                        </td>

                        <td className="px-4 py-3 text-center">
                          <span className={cn('inline-flex items-center gap-1 rounded-md px-2 py-1 font-mono text-[9px] font-bold uppercase', hs.bg, hs.text)}>
                            <span className={cn('h-1.5 w-1.5 rounded-full', hs.dot)} />
                            {hs.label}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <ChevronRight
                            className={cn('ml-auto h-4 w-4 text-muted-foreground transition-transform', isExpanded && 'rotate-90')}
                          />
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="border-b border-border bg-card-foreground/3">
                          <td colSpan={7} className="px-6 py-4">
                            <div className="grid gap-4 sm:grid-cols-3">
                              <div>
                                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Program Notes</div>
                                <p className="text-xs text-foreground leading-relaxed">{c.notes}</p>
                              </div>
                              <div>
                                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Delivery Metrics</div>
                                <div className="space-y-1.5">
                                  <div className="flex justify-between text-xs">
                                    <span className="text-muted-foreground">Schedule Performance</span>
                                    <span className={cn('font-mono font-semibold', c.spi >= 1 ? 'text-emerald-400' : 'text-amber-400')}>
                                      SPI {c.spi.toFixed(2)} {c.spi >= 1 ? '✓' : '↓'}
                                    </span>
                                  </div>
                                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                                    <div className="h-full rounded-full bg-emerald-500" style={{ width: `${Math.min(100, c.spi * 100)}%` }} />
                                  </div>
                                  <div className="flex justify-between text-xs">
                                    <span className="text-muted-foreground">Cost Performance</span>
                                    <span className={cn('font-mono font-semibold', c.cpi >= 1 ? 'text-emerald-400' : 'text-amber-400')}>
                                      CPI {c.cpi.toFixed(2)} {c.cpi >= 1 ? '✓' : '↓'}
                                    </span>
                                  </div>
                                  <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                                    <div className="h-full rounded-full bg-primary" style={{ width: `${Math.min(100, c.cpi * 100)}%` }} />
                                  </div>
                                </div>
                              </div>
                              <div>
                                <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Account Summary</div>
                                <div className="space-y-1 text-xs">
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">PM Lead</span>
                                    <span className="font-semibold text-foreground">{c.pm}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Contract Start</span>
                                    <span className="font-mono text-foreground">{fmtDate(c.contractStart)}</span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Renewal Date</span>
                                    <span className={cn('font-mono font-semibold', daysUntil(c.renewalDate) <= 90 ? 'text-amber-400' : 'text-foreground')}>
                                      {fmtDate(c.renewalDate)}
                                    </span>
                                  </div>
                                  <div className="flex justify-between">
                                    <span className="text-muted-foreground">Tracked Activities</span>
                                    <span className="font-mono text-foreground">{c.activities}</span>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Pipeline ──────────────────────────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Active Pipeline</SectionLabel>

          {/* Pipeline KPIs */}
          <div className="mb-4 grid grid-cols-3 gap-3">
            <div className="rounded-xl border border-card-border bg-card px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Opportunities</div>
              <div className="mt-1 font-mono text-xl font-bold text-foreground">{PIPELINE.length}</div>
            </div>
            <div className="rounded-xl border border-card-border bg-card px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Potential MRR</div>
              <div className="mt-1 font-mono text-xl font-bold text-foreground">${totalPipelineMrr}K</div>
            </div>
            <div className="rounded-xl border border-card-border bg-card px-4 py-3">
              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Weighted MRR</div>
              <div className="mt-1 font-mono text-xl font-bold text-emerald-400">${weightedMrr}K</div>
            </div>
          </div>

          {/* Pipeline table */}
          <div className="overflow-hidden rounded-xl border border-card-border bg-card">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                  <th className="px-4 py-3">Opportunity</th>
                  <th className="px-4 py-3">Products</th>
                  <th className="px-4 py-3">Potential MRR</th>
                  <th className="px-4 py-3 text-center">Probability</th>
                  <th className="px-4 py-3">Weighted</th>
                  <th className="px-4 py-3">Stage</th>
                  <th className="px-4 py-3">Est. Close</th>
                </tr>
              </thead>
              <tbody>
                {PIPELINE.sort((a, b) => b.probability - a.probability).map((deal) => (
                  <tr key={deal.id} className="border-b border-border last:border-0 hover:bg-card-foreground/3">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">{deal.name}</div>
                      <div className="text-[10px] text-muted-foreground">{deal.vertical}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1">
                        {deal.products.map((pk) => {
                          const Icon = PRODUCT_ICONS[pk];
                          return (
                            <div
                              key={pk}
                              className="flex items-center gap-0.5 rounded px-1.5 py-0.5 text-[9px] font-semibold"
                              style={{ background: `${PRODUCT_COLORS[pk]}15`, color: PRODUCT_COLORS[pk] }}
                            >
                              <Icon className="h-2.5 w-2.5" />
                              {PRODUCT_LABELS[pk]}
                            </div>
                          );
                        })}
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-bold text-foreground">${deal.mrrPotential}K/mo</td>
                    <td className="px-4 py-3">
                      <div className="flex flex-col items-center gap-1">
                        <span className={cn('font-mono text-xs font-bold', deal.probability >= 70 ? 'text-emerald-400' : deal.probability >= 50 ? 'text-amber-400' : 'text-muted-foreground')}>
                          {deal.probability}%
                        </span>
                        <div className="h-1 w-16 overflow-hidden rounded-full bg-muted">
                          <div
                            className="h-full rounded-full"
                            style={{ width: `${deal.probability}%`, background: deal.stageColor }}
                          />
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono font-semibold text-emerald-400">
                      ${Math.round(deal.mrrPotential * deal.probability / 100)}K
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="rounded-md px-2 py-1 text-[10px] font-semibold"
                        style={{ background: `${deal.stageColor}20`, color: deal.stageColor }}
                      >
                        {deal.stage}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{fmtDate(deal.closeDate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* ── Product × Client matrix ───────────────────────────────────────── */}
        <div>
          <SectionLabel className="mb-4">Product × Client Footprint</SectionLabel>
          <div className="overflow-x-auto rounded-xl border border-card-border bg-card">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-4 py-2.5 text-left font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Client</th>
                  {(Object.keys(PRODUCT_LABELS) as ProductKey[]).map((pk) => (
                    <th key={pk} className="px-3 py-2.5 text-center">
                      <div className="font-mono text-[9px] font-bold uppercase tracking-wider" style={{ color: PRODUCT_COLORS[pk] }}>
                        {PRODUCT_LABELS[pk]}
                      </div>
                    </th>
                  ))}
                  <th className="px-4 py-2.5 text-right font-mono text-[10px] uppercase tracking-wider text-muted-foreground">MRR</th>
                </tr>
              </thead>
              <tbody>
                {CLIENTS.map((c) => (
                  <tr key={c.id} className="border-b border-border last:border-0 hover:bg-card-foreground/3">
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-foreground">{c.shortName}</div>
                      <div className="text-[9px] text-muted-foreground">{c.verticalCode}</div>
                    </td>
                    {(Object.keys(PRODUCT_LABELS) as ProductKey[]).map((pk) => (
                      <td key={pk} className="px-3 py-2.5 text-center">
                        {c.products.includes(pk) ? (
                          <CheckCircle2 className="mx-auto h-3.5 w-3.5" style={{ color: PRODUCT_COLORS[pk] }} />
                        ) : (
                          <CircleDot className="mx-auto h-3 w-3 text-muted-foreground/20" />
                        )}
                      </td>
                    ))}
                    <td className="px-4 py-2.5 text-right font-mono font-bold text-foreground">
                      ${(c.mrr / 1000).toFixed(0)}K
                    </td>
                  </tr>
                ))}
                {/* Totals row */}
                <tr className="border-t border-border bg-card-foreground/5">
                  <td className="px-4 py-2.5 font-mono text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                    Adoption Count
                  </td>
                  {(Object.keys(PRODUCT_LABELS) as ProductKey[]).map((pk) => {
                    const count = CLIENTS.filter((c) => c.products.includes(pk)).length;
                    return (
                      <td key={pk} className="px-3 py-2.5 text-center font-mono font-bold" style={{ color: PRODUCT_COLORS[pk] }}>
                        {count}
                      </td>
                    );
                  })}
                  <td className="px-4 py-2.5 text-right font-mono font-bold text-amber-400">
                    ${(totalMrr / 1000).toFixed(0)}K
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

      </div>
    </div>
  );
}
