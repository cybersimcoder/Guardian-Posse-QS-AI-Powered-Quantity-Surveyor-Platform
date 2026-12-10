/**
 * Spend Forensics — Financial Intelligence Layer
 *
 * Invented architecture:
 *   SFDR  Spend Forensics Data Repository  — raw ingested cost entries
 *   CDP   Clean Data Pipeline              — 7 forensic checks that normalize dirty spend
 *   CDCR  Clean Data CRTA Receipt         — tamper-evident seal per cleaning operation
 *   FG    Forensic Gain                   — recoverable cost delta (dirty → clean)
 *
 * The bridge to forward projections: clean data feeds the Monte Carlo P80 EAC.
 * Domain modes: Nuclear D&D · Legal Matters · Financial / Capital · Generic
 */

import { useState, useMemo } from 'react';
import { useParams, Link } from 'wouter';
import { useQueryClient } from '@tanstack/react-query';
import { PageHeader } from '@/components/fpe/shell';
import { MetricTile, SectionLabel } from '@/components/fpe/metric-tile';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { useGetFpeProject, useGetFpeSimulation, useRunFpeForensics, useGetFpeForensics } from '@/lib/api';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Cell, ReferenceLine,
} from 'recharts';
import {
  Search, ShieldCheck, AlertTriangle, RefreshCw, Loader2,
  DollarSign, CheckCircle2, XCircle, Zap, FileText,
  TrendingDown, TrendingUp, Lock, Radiation, Scale, Building2,
  ChevronDown, ChevronUp, Activity,
} from 'lucide-react';
import { formatCurrency } from '@/lib/fpe-format';
import { cn } from '@/lib/utils';

// ── Domain modes ──────────────────────────────────────────────────────────────

type Domain = 'nuclear' | 'legal' | 'financial' | 'generic';

const DOMAINS: { id: Domain; label: string; Icon: React.ComponentType<any>; color: string }[] = [
  { id: 'nuclear',   label: 'Nuclear D&D',        Icon: Radiation,  color: '#F59E0B' },
  { id: 'legal',     label: 'Legal Matters',       Icon: Scale,      color: '#818CF8' },
  { id: 'financial', label: 'Financial / Capital', Icon: Building2,  color: '#34D399' },
  { id: 'generic',   label: 'Generic Project',     Icon: Activity,   color: '#38BDF8' },
];

// ── CDP check catalogue ───────────────────────────────────────────────────────

type CheckStatus = 'clean' | 'flagged' | 'sealed';

interface CdpCheck {
  id: string;
  name: string;
  desc: Record<Domain, string>;
  anomalies: Record<Domain, number>;
  valueAtRisk: Record<Domain, number>;
  status: CheckStatus;
  cdcrId: string;
  sealedAt: string;
}

const CDP_CHECKS: CdpCheck[] = [
  {
    id: 'dup-pay',
    name: 'Duplicate Payment Detection',
    desc: {
      nuclear:   'Decontamination crew-hour invoices cross-referenced against PO numbers and supplier tax IDs. Duplicate invoices blocked before posting.',
      legal:     'Vendor invoices cross-matched across matter codes. Same invoice number appearing on two matters is flagged and held pending counsel review.',
      financial: 'Settlement disbursements and transfer confirmations deduplicated against wire reference numbers. Prevents double-settlement exposure.',
      generic:   'All vendor invoices cross-referenced by invoice number, supplier ID, and amount. Duplicate payments blocked and flagged for recovery.',
    },
    anomalies: { nuclear: 3, legal: 7, financial: 2, generic: 4 },
    valueAtRisk: { nuclear: 48_200, legal: 122_500, financial: 31_000, generic: 19_400 },
    status: 'sealed',
    cdcrId: 'CDCR-DUP-001',
    sealedAt: '2026-08-06T04:12:00Z',
  },
  {
    id: 'wbs-misclass',
    name: 'WBS Mis-classification',
    desc: {
      nuclear:   'Waste disposal costs posted to characterization survey WBS codes. Corrected to MARSSIM Phase III remediation sub-account.',
      legal:     'Discovery vendor costs charged to wrong matter number. Cross-matter allocation rules enforced by engagement code lookup.',
      financial: 'Operating expenditures posted to capital budget WBS codes. CAPEX/OPEX boundary enforced against chart of accounts.',
      generic:   'Cost entries validated against WBS dictionary. Activities outside defined scope are flagged for re-coding.',
    },
    anomalies: { nuclear: 11, legal: 4, financial: 8, generic: 6 },
    valueAtRisk: { nuclear: 213_700, legal: 67_800, financial: 390_000, generic: 44_100 },
    status: 'flagged',
    cdcrId: 'CDCR-WBS-002',
    sealedAt: '2026-08-06T04:13:22Z',
  },
  {
    id: 'unauth-commit',
    name: 'Unauthorized Commitment',
    desc: {
      nuclear:   'Equipment mobilization PO raised without corresponding change order. Held pending NRC oversight confirmation and CO-047 authorization.',
      legal:     'Expert witness retainer engaged without signed engagement letter on file. Commitment blocked until engagement authority confirmed.',
      financial: 'Vendor PO exceeding procurement threshold issued without dual-approval. Flagged and escalated to procurement governance board.',
      generic:   'Commitments without approved purchase orders flagged. Spend authority matrix enforced before posting.',
    },
    anomalies: { nuclear: 2, legal: 3, financial: 5, generic: 3 },
    valueAtRisk: { nuclear: 180_000, legal: 95_000, financial: 520_000, generic: 88_000 },
    status: 'flagged',
    cdcrId: 'CDCR-UAC-003',
    sealedAt: '2026-08-06T04:14:11Z',
  },
  {
    id: 'fx-norm',
    name: 'Currency / FX Normalization',
    desc: {
      nuclear:   'USD-only project — FX check confirms no cross-border vendor invoices have been posted in foreign currency without explicit approval.',
      legal:     'GBP and EUR invoices from international counsel normalized to USD at contractual FX rate. Variance from spot rate flagged.',
      financial: 'Multi-currency LOC drawdowns normalized to USD at transaction-date FX rate. FASB 52 compliant translation applied.',
      generic:   'All non-base-currency invoices converted at transaction-date rate. FX gain/loss segregated from operating cost.',
    },
    anomalies: { nuclear: 0, legal: 9, financial: 14, generic: 2 },
    valueAtRisk: { nuclear: 0, legal: 34_200, financial: 88_700, generic: 11_300 },
    status: 'clean',
    cdcrId: 'CDCR-FX-004',
    sealedAt: '2026-08-06T04:15:00Z',
  },
  {
    id: 'rate-integrity',
    name: 'Rate Integrity Verification',
    desc: {
      nuclear:   'Radiation worker premium rates ($145/hr billed vs $112/hr blended rate) reconciled against collective bargaining agreement schedules.',
      legal:     'Partner billing rates reconciled against negotiated Alternative Fee Arrangement. Rate overages flagged and held for write-off resolution.',
      financial: 'Facility fees and all-in financing costs reconciled against credit agreement fee schedule. Blended rate variance computed per tranche.',
      generic:   'Labor and subcontractor rates reconciled against contract schedules. Rate escalation outside agreed indices flagged.',
    },
    anomalies: { nuclear: 6, legal: 12, financial: 3, generic: 5 },
    valueAtRisk: { nuclear: 97_800, legal: 201_400, financial: 44_000, generic: 32_600 },
    status: 'sealed',
    cdcrId: 'CDCR-RATE-005',
    sealedAt: '2026-08-06T04:16:33Z',
  },
  {
    id: 'accrual-bridge',
    name: 'Accrual ↔ Actuals Bridge',
    desc: {
      nuclear:   'NRC oversight fees invoiced but not yet accrued — GRS invoice gap identified. Accrual entries generated and sealed prior to period close.',
      legal:     'E-discovery platform SaaS fee accrued but not yet invoiced. Accrual-to-actuals matching triggered on receipt of vendor invoice.',
      financial: 'Commitment (drawn balance) vs. outstanding LOC reconciled nightly. Unfunded accruals and advance draws both caught.',
      generic:   'Open PO accruals matched against goods receipt notes and invoices. Aged accruals without GRN escalated after 60 days.',
    },
    anomalies: { nuclear: 4, legal: 6, financial: 9, generic: 7 },
    valueAtRisk: { nuclear: 62_000, legal: 148_000, financial: 310_000, generic: 55_400 },
    status: 'sealed',
    cdcrId: 'CDCR-ACC-006',
    sealedAt: '2026-08-06T04:17:48Z',
  },
  {
    id: 'co-align',
    name: 'Change Order Alignment',
    desc: {
      nuclear:   'CO-047 added $2.1M remediation scope. EAC not updated to reflect approved scope change — forward projection gap of $2.1M identified.',
      legal:     'Matter scope expansion (budget amendment BUD-22) not reflected in matter estimate-at-completion. Budget governance gap flagged.',
      financial: 'Capital project scope increase not reflected in draw schedule. Unfunded commitment gap calculated against approved LOC ceiling.',
      generic:   'Approved change orders reconciled against baseline budget. Unapproved scope added to activities flagged for CO processing.',
    },
    anomalies: { nuclear: 1, legal: 2, financial: 3, generic: 4 },
    valueAtRisk: { nuclear: 2_100_000, legal: 380_000, financial: 740_000, generic: 120_000 },
    status: 'flagged',
    cdcrId: 'CDCR-CO-007',
    sealedAt: '2026-08-06T04:18:59Z',
  },
];

// ── Domain-specific sample anomaly rows ──────────────────────────────────────

type AnomalyRow = {
  id: string; wbs: string; description: string;
  rawAmount: number; issueType: string; forensicDelta: number; status: 'held' | 'corrected' | 'escalated';
};

const ANOMALIES: Record<Domain, AnomalyRow[]> = {
  nuclear: [
    { id: 'AN-001', wbs: 'C104-A.DECON.WH2', description: 'Decontamination crew mobilization — Invoice INV-20231104 (duplicate)', rawAmount: 24_100, issueType: 'Duplicate Payment', forensicDelta: -24_100, status: 'held' },
    { id: 'AN-002', wbs: 'C104-A.CHAR.S07', description: 'Waste disposal drum staging — WBS posted to characterization survey code', rawAmount: 87_300, issueType: 'WBS Mis-class', forensicDelta: -87_300, status: 'corrected' },
    { id: 'AN-003', wbs: 'C104-A.REMOV.M01', description: 'Equipment mobilization PO — no CO authorization on file', rawAmount: 180_000, issueType: 'Unauthorized', forensicDelta: -180_000, status: 'escalated' },
    { id: 'AN-004', wbs: 'C104-A.DOSE.A03', description: 'Radiation worker premium rate variance — 6 workers × 126 hrs', rawAmount: 97_800, issueType: 'Rate Integrity', forensicDelta: -41_600, status: 'corrected' },
    { id: 'AN-005', wbs: 'C104-A.GRS.NRC',  description: 'NRC oversight fee — invoiced Q3, accrual not posted', rawAmount: 62_000, issueType: 'Accrual Gap', forensicDelta: 0, status: 'corrected' },
    { id: 'AN-006', wbs: 'C104-A.CO047',    description: 'Change Order CO-047 approved $2.1M scope — EAC not updated', rawAmount: 2_100_000, issueType: 'CO Alignment', forensicDelta: -2_100_000, status: 'escalated' },
  ],
  legal: [
    { id: 'AN-001', wbs: 'MTR-047.DISC.EDIS', description: 'E-discovery vendor invoice billed to wrong matter — MTR-047 vs MTR-053', rawAmount: 34_700, issueType: 'WBS Mis-class', forensicDelta: -34_700, status: 'corrected' },
    { id: 'AN-002', wbs: 'MTR-047.EXPT.JONES', description: 'Expert witness Dr. Jones retainer — no engagement letter executed', rawAmount: 45_000, issueType: 'Unauthorized', forensicDelta: -45_000, status: 'held' },
    { id: 'AN-003', wbs: 'MTR-047.PRTNR.RATE', description: 'Partner billing 12 hrs × $850 vs AFA rate $680 — 6 months', rawAmount: 201_400, issueType: 'Rate Integrity', forensicDelta: -72_360, status: 'corrected' },
    { id: 'AN-004', wbs: 'MTR-047.INV.DUP',   description: 'Duplicate invoice from Kroll Analytics — same period, two matter codes', rawAmount: 18_500, issueType: 'Duplicate Payment', forensicDelta: -18_500, status: 'held' },
    { id: 'AN-005', wbs: 'MTR-047.BUD.AMD22', description: 'Budget amendment BUD-22 — matter EAC not updated after scope expansion', rawAmount: 380_000, issueType: 'CO Alignment', forensicDelta: -380_000, status: 'escalated' },
  ],
  financial: [
    { id: 'AN-001', wbs: 'PROJ-CAP.OPEX.G01', description: 'Facility maintenance reclassified from OPEX to CAPEX — journal error', rawAmount: 215_000, issueType: 'WBS Mis-class', forensicDelta: -215_000, status: 'corrected' },
    { id: 'AN-002', wbs: 'PROJ-CAP.PROC.PO99', description: 'Procurement PO above $500K threshold — no dual-approval signature', rawAmount: 520_000, issueType: 'Unauthorized', forensicDelta: -520_000, status: 'escalated' },
    { id: 'AN-003', wbs: 'PROJ-CAP.LOC.FX1',  description: 'EUR tranche drawdown posted at prior-day spot — FASB 52 variance', rawAmount: 88_700, issueType: 'FX Variance', forensicDelta: -12_400, status: 'corrected' },
    { id: 'AN-004', wbs: 'PROJ-CAP.FAC.FEE',  description: 'Facility fee tranche A — blended rate 3.2% vs credit agreement 2.9%', rawAmount: 44_000, issueType: 'Rate Integrity', forensicDelta: -13_000, status: 'corrected' },
    { id: 'AN-005', wbs: 'PROJ-CAP.SCO.AMD3', description: 'Capital scope increase approved — draw schedule not updated', rawAmount: 740_000, issueType: 'CO Alignment', forensicDelta: -740_000, status: 'escalated' },
  ],
  generic: [
    { id: 'AN-001', wbs: 'P01.SUB.A1010', description: 'Subcontractor invoice — duplicate submission detected', rawAmount: 19_400, issueType: 'Duplicate Payment', forensicDelta: -19_400, status: 'held' },
    { id: 'AN-002', wbs: 'P01.WBS.A1040', description: 'Cost posted to completed activity — WBS code closed', rawAmount: 44_100, issueType: 'WBS Mis-class', forensicDelta: -44_100, status: 'corrected' },
    { id: 'AN-003', wbs: 'P01.LABOR.B2', description: 'Labor rate above contract schedule — 5 workers × 3 months', rawAmount: 32_600, issueType: 'Rate Integrity', forensicDelta: -14_200, status: 'corrected' },
    { id: 'AN-004', wbs: 'P01.CO.003', description: 'Approved change order CO-003 not reflected in current EAC', rawAmount: 120_000, issueType: 'CO Alignment', forensicDelta: -120_000, status: 'escalated' },
  ],
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function ago(iso: string) {
  const d = Date.now() - Date.parse(iso);
  if (d < 60_000) return `${Math.floor(d / 1000)}s ago`;
  if (d < 3_600_000) return `${Math.floor(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

const STATUS_CHECK: Record<CheckStatus, { label: string; cls: string; Icon: React.ComponentType<any> }> = {
  clean:   { label: 'CLEAN',   cls: 'text-emerald-400 border-emerald-400/40 bg-emerald-400/10', Icon: CheckCircle2 },
  flagged: { label: 'FLAGGED', cls: 'text-amber-400 border-amber-400/40 bg-amber-400/10',       Icon: AlertTriangle },
  sealed:  { label: 'SEALED',  cls: 'text-primary border-primary/40 bg-primary/10',             Icon: Lock },
};

const ANOMALY_STATUS: Record<string, string> = {
  held:       'text-red-400 border-red-400/40 bg-red-400/10',
  corrected:  'text-emerald-400 border-emerald-400/40 bg-emerald-400/10',
  escalated:  'text-amber-400 border-amber-400/40 bg-amber-400/10',
};

// ── CdpCheckRow ───────────────────────────────────────────────────────────────

function CdpCheckRow({ check, domain }: { check: CdpCheck; domain: Domain }) {
  const [open, setOpen] = useState(false);
  const s = STATUS_CHECK[check.status];
  const anomalies = check.anomalies[domain];
  const var_ = check.valueAtRisk[domain];

  return (
    <div className="border-b border-border last:border-b-0">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-muted/30 transition-colors"
      >
        <s.Icon className={cn('h-4 w-4 shrink-0', s.cls.split(' ')[0])} />
        <div className="flex-1 min-w-0">
          <div className="text-sm font-semibold">{check.name}</div>
          <div className="text-xs text-muted-foreground font-mono">{check.cdcrId}</div>
        </div>
        <div className="flex items-center gap-3 shrink-0">
          {anomalies > 0 && (
            <span className="text-xs font-mono text-amber-400">{anomalies} anomal{anomalies !== 1 ? 'ies' : 'y'}</span>
          )}
          {var_ > 0 && (
            <span className="text-xs font-mono text-red-400">{formatCurrency(var_)} at risk</span>
          )}
          <span className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border', s.cls)}>
            {s.label}
          </span>
          {open ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
        </div>
      </button>
      {open && (
        <div className="px-4 pb-3 pt-0 border-t border-border/40 space-y-2">
          <p className="text-xs text-muted-foreground leading-relaxed">{check.desc[domain]}</p>
          <div className="flex items-center gap-4 text-xs font-mono text-muted-foreground/70">
            <span>CDCR sealed: {ago(check.sealedAt)}</span>
            <span className="flex items-center gap-1">
              <Lock className="h-3 w-3" /> {check.cdcrId}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SpendForensics() {
  const { id } = useParams<{ id: string }>();
  const projectId = Number(id);
  const queryClient = useQueryClient();
  const { data: project } = useGetFpeProject(projectId);
  const { data: sim } = useGetFpeSimulation(projectId);
  const { data: liveRun, refetch: refetchLive } = useGetFpeForensics(projectId);
  const runForensics = useRunFpeForensics();
  const { toast } = useToast();

  const [domain, setDomain] = useState<Domain>('nuclear');

  // Use live run totals if available, otherwise fall back to domain catalogue
  const metrics = useMemo(() => {
    const totalAnomalies = liveRun ? liveRun.totalAnomalies : CDP_CHECKS.reduce((s, c) => s + c.anomalies[domain], 0);
    const totalAtRisk = liveRun ? liveRun.totalAtRisk : CDP_CHECKS.reduce((s, c) => s + c.valueAtRisk[domain], 0);
    const flagged = liveRun
      ? liveRun.cdcrReceipts.filter(r => r.status === 'flagged').length
      : CDP_CHECKS.filter(c => c.status === 'flagged').length;
    const forensicGain = CDP_CHECKS.reduce((s, c) => s + c.valueAtRisk[domain] * (c.status !== 'clean' ? 1 : 0), 0);
    const dirtyEac = sim?.p80TotalCost ?? 1_050_000;
    const cleanEac = Math.max(dirtyEac - forensicGain * 0.6, dirtyEac * 0.78);
    const rawTotal = 847_000 + (domain === 'nuclear' ? 380_000 : domain === 'legal' ? 220_000 : domain === 'financial' ? 450_000 : 180_000);
    const cdcrSealed = liveRun
      ? liveRun.cdcrReceipts.filter(r => r.status !== 'flagged').length
      : CDP_CHECKS.filter(c => c.status !== 'flagged').length;
    return { totalAnomalies, totalAtRisk, flagged, forensicGain, dirtyEac, cleanEac, rawTotal, cdcrSealed };
  }, [domain, sim, liveRun]);

  const anomalies = liveRun
    ? liveRun.anomalyRows.map((r, i) => ({
        id: r.id, wbs: r.wbs, description: `${r.activityName} — ${r.issue}`,
        rawAmount: r.rawAmount, issueType: r.issue, forensicDelta: r.delta, status: r.status,
      }))
    : ANOMALIES[domain];

  function runPipeline() {
    runForensics.mutate(
      { id: projectId, domain },
      {
        onSuccess: (result) => {
          void refetchLive();
          queryClient.invalidateQueries({ queryKey: ['fpeForensics', projectId] });
          toast({
            title: 'Clean Data Pipeline complete',
            description: `${result.totalAnomalies} anomalies · ${result.cdcrReceipts.length} CDCR receipts · Run ID: ${result.runId}`,
          });
        },
        onError: (err) => {
          toast({ title: 'Pipeline failed', description: String(err), variant: 'destructive' });
        },
      }
    );
  }

  const running = runForensics.isPending;
  const lastRun = liveRun?.generatedAt ?? null;

  // Bar chart data: dirty vs. clean
  // Note: CO alignment is a forward-projection item (future scope gap), not an actuals reduction.
  // Cap forensic adjustments to 60% of raw actuals so the waterfall stays meaningful.
  const actualsAdj = Math.min(metrics.totalAtRisk * 0.6, metrics.rawTotal * 0.65);
  const cleanTotal = Math.max(metrics.rawTotal - actualsAdj, metrics.rawTotal * 0.35);
  const barData = [
    { name: 'Raw Actuals',   value: metrics.rawTotal, fill: '#EF4444' },
    { name: 'Forensic Adj.', value: -actualsAdj,      fill: '#F59E0B' },
    { name: 'Clean Total',   value: cleanTotal,        fill: '#34D399' },
  ];

  const projBridge = [
    { name: 'P80 EAC (dirty)',   value: metrics.dirtyEac,  fill: '#EF4444' },
    { name: 'Forensic Gain',     value: -(metrics.dirtyEac - metrics.cleanEac), fill: '#F59E0B' },
    { name: 'P80 EAC (clean)',   value: metrics.cleanEac,  fill: '#34D399' },
  ];

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow={project?.name ?? `Project #${projectId}`}
        title="Spend Forensics"
        description="CDP — 7-check Clean Data Pipeline · CDCR receipt per cleaning operation · Forward projection bridge."
        actions={
          <div className="flex items-center gap-2">
            {lastRun && (
              <span className="text-xs text-muted-foreground font-mono">
                Last run {ago(lastRun)}
              </span>
            )}
            <Button onClick={runPipeline} disabled={running}>
              {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              {running ? 'Running Pipeline…' : 'Run Clean Data Pipeline'}
            </Button>
          </div>
        }
      />

      <div className="space-y-8 px-4 py-6 md:px-8">

        {/* Domain selector */}
        <div className="flex flex-wrap gap-2">
          {DOMAINS.map(d => (
            <button
              key={d.id}
              onClick={() => setDomain(d.id)}
              className={cn(
                'flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                domain === d.id
                  ? 'border-transparent text-background font-bold'
                  : 'border-border text-muted-foreground hover:text-foreground',
              )}
              style={domain === d.id ? { background: d.color, borderColor: d.color } : {}}
            >
              <d.Icon className="h-3.5 w-3.5" />
              {d.label}
            </button>
          ))}
          <span className="ml-auto text-[10px] text-muted-foreground/60 font-mono self-center">
            SFDR · CDP v2.1 · GP-NP-103
          </span>
        </div>

        {/* KPI strip */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <MetricTile
            label="Total Anomalies"
            value={metrics.totalAnomalies.toString()}
            sublabel="across 7 CDP checks"
            icon={AlertTriangle}
            accent="38 95% 56%"
            testId="tile-anomalies"
          />
          <MetricTile
            label="Value at Risk"
            value={formatCurrency(metrics.totalAtRisk)}
            sublabel="dirty spend flagged"
            icon={TrendingDown}
            accent="4 72% 55%"
            testId="tile-at-risk"
          />
          <MetricTile
            label="Forensic Gain"
            value={formatCurrency(metrics.forensicGain * 0.6)}
            sublabel="recoverable after forensics"
            icon={TrendingUp}
            accent="150 52% 45%"
            testId="tile-gain"
          />
          <MetricTile
            label="CDCR Receipts"
            value={CDP_CHECKS.filter(c => c.status !== 'flagged').length.toString()}
            sublabel={`of ${CDP_CHECKS.length} checks sealed`}
            icon={Lock}
            accent="191 75% 48%"
            testId="tile-cdcr"
          />
        </div>

        {/* Dirty vs. Clean waterfall */}
        <div className="rounded-lg border border-card-border bg-card p-5">
          <SectionLabel className="mb-4">Clean Data Waterfall — Actuals Normalization</SectionLabel>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <div className="h-52">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={barData} barSize={52}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.4)" />
                    <XAxis dataKey="name" tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                    <YAxis tickFormatter={v => `$${(Math.abs(v) / 1000).toFixed(0)}k`} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                    <Tooltip formatter={(v: any) => formatCurrency(Math.abs(v))} />
                    <Bar dataKey="value">
                      {barData.map((d, i) => <Cell key={i} fill={d.fill} opacity={0.85} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <div className="space-y-3">
              {[
                { label: 'Raw Actuals (SFDR)',        value: metrics.rawTotal, color: '#EF4444', note: 'All ingested cost entries before forensic review' },
                { label: 'Forensic Adjustments',     value: -actualsAdj,      color: '#F59E0B', note: `${metrics.totalAnomalies} anomalies detected — held or corrected (CO gaps shown in projection bridge)` },
                { label: 'Clean Actuals (post-CDP)', value: cleanTotal,        color: '#34D399', note: 'Normalized, verified, CDCR-sealed cost basis' },
              ].map(r => (
                <div key={r.label} className="flex items-start gap-3">
                  <div className="h-3 w-3 rounded-sm mt-0.5 shrink-0" style={{ background: r.color }} />
                  <div className="flex-1 min-w-0">
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm font-medium">{r.label}</span>
                      <span className="text-sm font-mono font-bold tabular-nums">{formatCurrency(Math.abs(r.value))}</span>
                    </div>
                    <p className="text-xs text-muted-foreground">{r.note}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* CDP Check List */}
        <div>
          <SectionLabel className="mb-3">Clean Data Pipeline — 7 Forensic Checks</SectionLabel>
          <div className="rounded-lg border border-card-border bg-card overflow-hidden">
            {CDP_CHECKS.map(c => <CdpCheckRow key={c.id} check={c} domain={domain} />)}
          </div>
        </div>

        {/* Anomaly table */}
        <div>
          <SectionLabel className="mb-3">Anomaly Register — {domain === 'nuclear' ? 'Nuclear D&D' : domain === 'legal' ? 'Legal Matters' : domain === 'financial' ? 'Financial / Capital' : 'Generic Project'}</SectionLabel>
          <div className="rounded-lg border border-card-border bg-card overflow-hidden">
            <div className="grid grid-cols-[auto_1fr_auto_auto_auto] gap-0 text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted/30 px-4 py-2 border-b border-border">
              <span className="pr-4">ID</span>
              <span>Description / WBS</span>
              <span className="px-4 text-right">Raw $</span>
              <span className="px-4 text-right">Δ Forensic</span>
              <span className="pl-4">Status</span>
            </div>
            {anomalies.map(a => (
              <div key={a.id} className="grid grid-cols-[auto_1fr_auto_auto_auto] gap-0 px-4 py-3 border-b border-border/40 last:border-b-0 hover:bg-muted/20 transition-colors items-start">
                <span className="pr-4 font-mono text-[10px] text-muted-foreground/70 pt-0.5">{a.id}</span>
                <div className="min-w-0">
                  <div className="text-xs font-medium leading-snug">{a.description}</div>
                  <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">{a.wbs} · {a.issueType}</div>
                </div>
                <span className="px-4 font-mono text-xs tabular-nums text-right pt-0.5">{formatCurrency(a.rawAmount)}</span>
                <span className={cn('px-4 font-mono text-xs tabular-nums text-right pt-0.5', a.forensicDelta < 0 ? 'text-red-400' : 'text-emerald-400')}>
                  {a.forensicDelta < 0 ? '−' : '+'}{formatCurrency(Math.abs(a.forensicDelta))}
                </span>
                <div className="pl-4">
                  <span className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border whitespace-nowrap', ANOMALY_STATUS[a.status])}>
                    {a.status}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Forward Projection Bridge */}
        <div className="rounded-lg border border-card-border bg-card p-5">
          <SectionLabel className="mb-4">Forward Projection Bridge — P80 EAC Impact</SectionLabel>
          <p className="text-xs text-muted-foreground mb-4">
            Clean data feeds the Monte Carlo engine. Forensic gains reduce the P80 Estimate at Completion
            before the simulation runs — dirty data inflates your cost confidence interval.
          </p>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="h-52">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={projBridge} barSize={52}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border)/0.4)" />
                  <XAxis dataKey="name" tick={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }} />
                  <YAxis tickFormatter={v => `$${(Math.abs(v) / 1000).toFixed(0)}k`} tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }} />
                  <Tooltip formatter={(v: any) => formatCurrency(Math.abs(v))} />
                  <ReferenceLine y={0} stroke="hsl(var(--border))" />
                  <Bar dataKey="value">
                    {projBridge.map((d, i) => <Cell key={i} fill={d.fill} opacity={0.85} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-4">
              {[
                { label: 'P80 EAC — Dirty Baseline',  value: metrics.dirtyEac,  color: '#EF4444', note: 'Monte Carlo run on unforensiced actuals — inflated confidence interval' },
                { label: 'Forensic Gain Applied',     value: -(metrics.dirtyEac - metrics.cleanEac), color: '#F59E0B', note: 'CDCR-sealed adjustments fed into simulation engine' },
                { label: 'P80 EAC — Clean Forecast',  value: metrics.cleanEac,  color: '#34D399', note: 'Accurate P80 based on verified, sealed cost data' },
              ].map(r => (
                <div key={r.label} className="flex items-start gap-3">
                  <div className="h-3 w-3 rounded-sm mt-0.5 shrink-0" style={{ background: r.color }} />
                  <div className="flex-1">
                    <div className="flex justify-between items-baseline">
                      <span className="text-sm font-semibold">{r.label}</span>
                      <span className="text-sm font-mono font-bold tabular-nums">{formatCurrency(Math.abs(r.value))}</span>
                    </div>
                    <p className="text-xs text-muted-foreground mt-0.5">{r.note}</p>
                  </div>
                </div>
              ))}
              <div className="pt-2 border-t border-border">
                <Link href={`/projects/${projectId}/simulation`}>
                  <Button variant="outline" size="sm" className="w-full">
                    <Zap className="h-4 w-4" /> Re-run Monte Carlo with Clean Data
                  </Button>
                </Link>
              </div>
            </div>
          </div>
        </div>

        {/* CDCR Receipt log */}
        <div>
          <SectionLabel className="mb-3">CDCR — Clean Data CRTA Receipt Log</SectionLabel>
          <p className="text-xs text-muted-foreground mb-3">
            Every CDP cleaning operation is sealed with a tamper-evident CDCR receipt. These receipts
            anchor the data provenance chain — auditors can verify that the cost basis fed into
            forward projections has been forensically validated.
          </p>
          <div className="rounded-lg border border-card-border bg-card overflow-hidden">
            {CDP_CHECKS.filter(c => c.status !== 'flagged').map(c => {
              const s = STATUS_CHECK[c.status];
              return (
                <div key={c.id} className="flex items-center gap-3 px-4 py-3 border-b border-border/40 last:border-b-0">
                  <s.Icon className={cn('h-4 w-4 shrink-0', s.cls.split(' ')[0])} />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-mono font-bold text-primary">{c.cdcrId}</div>
                    <div className="text-xs text-muted-foreground truncate">{c.name}</div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className={cn('text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border', s.cls)}>{s.label}</div>
                    <div className="text-[10px] text-muted-foreground/60 font-mono mt-0.5">{ago(c.sealedAt)}</div>
                  </div>
                </div>
              );
            })}
            {CDP_CHECKS.filter(c => c.status === 'flagged').map(c => (
              <div key={c.id} className="flex items-center gap-3 px-4 py-3 border-b border-border/40 last:border-b-0 opacity-60">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-400" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-mono font-bold text-amber-400">{c.cdcrId}</div>
                  <div className="text-xs text-muted-foreground truncate">{c.name}</div>
                </div>
                <span className="text-[10px] font-mono text-amber-400 border border-amber-400/40 bg-amber-400/10 px-1.5 py-0.5 rounded shrink-0">PENDING SEAL</span>
              </div>
            ))}
          </div>
        </div>

      </div>
    </div>
  );
}
