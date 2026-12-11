// SpiderClawAutoReport.tsx
// SpiderClaw™ AutoReport & POAM Engine
// FAM-SW Extended (GP-#569–#572) + FAM-ZC Extended (GP-#144–#146)

import { useEffect, useState, useCallback } from 'react';
import { PageMeta } from '@/components/PageMeta';
import { SpiderClawWorkModal } from '@/components/SpiderClawWorkModal';
import { useLiveComplianceRecords } from '@/lib/useLiveComplianceRecords';
import { motion, AnimatePresence } from 'framer-motion';
import {
  FileText, Calculator, Database, ShieldAlert,
  ArrowRight, CheckCircle2, Clock, AlertTriangle,
  Download, RefreshCw, ChevronDown, ChevronRight,
  Search, Archive, Lock, Activity, XCircle, Wrench,
} from 'lucide-react';

// ── Helpers ──────────────────────────────────────────────────────────────────

function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(data: string): string {
  const h  = djb2(data);
  const h2 = djb2(data + '|rpt');
  return h.toString(16).padStart(8, '0') + djb2(data + '|chain').toString(16).padStart(4, '0') + '…' + h2.toString(16).slice(-4);
}
function shortHash(s: string, len = 12): string {
  const h = djb2(s).toString(16).padStart(8, '0') + djb2(s + '|x').toString(16).padStart(8, '0');
  return h.slice(0, len) + '…';
}
function now(): string {
  return new Date().toISOString().slice(0, 19).replace('T', ' ');
}
function futureDate(daysFromNow: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  return d.toISOString().slice(0, 10);
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Types ─────────────────────────────────────────────────────────────────────

type RiskRating = 'Critical' | 'High' | 'Medium' | 'Low';
type PoamStatus = 'Open' | 'In Progress' | 'Completed';

interface GovFinding {
  id: string;
  receiptType: string;
  control: string;
  weakness: string;
  risk: RiskRating;
  sourceTag: string;
  detectedAt: string;
  selected: boolean;
}

interface PoamItem {
  num: number;
  control: string;
  weakness: string;
  poc: string;
  resources: string;
  scheduledComplete: string;
  milestone: string;
  status: PoamStatus;
  risk: RiskRating;
  sourceReceipt: string;
  poamTag: string;
}

interface GapClosureResult {
  findingId: string;
  receiptType: string;
  control: string;
  remediationAction: string;
  closedBy: string;
  closedAt: string;
  closureReceipt: string;
}

interface ArtifactEntry {
  name: string;
  type: string;
  contentHash: string;
  epoch: string;
  receiptTag: string;
  status: 'ANCHORED' | 'UNANCHORED' | 'MODIFIED';
}

// ── Seed Data ─────────────────────────────────────────────────────────────────

const INITIAL_FINDINGS: GovFinding[] = [
  {
    id: 'F-001', receiptType: 'SCWV-CR', control: 'SI-7',
    weakness: 'Web verification thread break on 3/7 RTOS nodes — SC-WV divergence detected at epoch 2026-07-21T06:14',
    risk: 'High', sourceTag: mockTag('SCWV-break-001'), detectedAt: '2026-07-21 06:14:02', selected: true,
  },
  {
    id: 'F-002', receiptType: 'ZC-GAP-CR', control: 'SC-7',
    weakness: 'Zero trust micro-segmentation gap: 2 nodes missing ZTA-SR hop attestations in Zone B',
    risk: 'Critical', sourceTag: mockTag('ZCGAP-zone-b-002'), detectedAt: '2026-07-21 06:15:17', selected: true,
  },
  {
    id: 'F-003', receiptType: 'SCSL-CR', control: 'CM-6',
    weakness: 'Unregistered RTOS node detected — 1 node running without SCSL-CR registration receipt',
    risk: 'High', sourceTag: mockTag('SCSL-unreg-003'), detectedAt: '2026-07-21 06:16:44', selected: true,
  },
  {
    id: 'F-004', receiptType: 'SC-ART-CR', control: 'CM-3',
    weakness: 'Artifact content-hash mismatch on config export — SC-ART chain divergence detected',
    risk: 'Medium', sourceTag: mockTag('SCART-diverge-004'), detectedAt: '2026-07-21 06:17:31', selected: true,
  },
  {
    id: 'F-005', receiptType: 'ZC-AUT-CR', control: 'AU-9',
    weakness: 'Audit trail export gap: ZCR-SR session epoch 2026-07-20T22:xx missing from ZC-AUT-CR bundle',
    risk: 'Medium', sourceTag: mockTag('ZCAUT-gap-005'), detectedAt: '2026-07-21 06:18:05', selected: false,
  },
  {
    id: 'F-006', receiptType: 'SCPV-CR', control: 'IA-3',
    weakness: 'Expired node credential — SCPV-CR TTL elapsed; renewal receipt not received within window',
    risk: 'Low', sourceTag: mockTag('SCPV-expired-006'), detectedAt: '2026-07-21 06:19:22', selected: false,
  },
];

const ARTIFACT_REGISTRY: ArtifactEntry[] = [
  {
    name: 'autospec-loop-calc-v1.2.3.report',
    type: 'Calculator Report',
    contentHash: shortHash('autospec-report-calc-v1.2.3'),
    epoch: '2026-07-21 05:42:11',
    receiptTag: mockTag('SCRPT-autospec-1.2.3'),
    status: 'ANCHORED',
  },
  {
    name: 'guardian-qs-evm-snapshot-q3.json',
    type: 'Calculator Output',
    contentHash: shortHash('guardian-qs-evm-q3-snapshot'),
    epoch: '2026-07-21 05:58:03',
    receiptTag: mockTag('SCRPT-gqs-evm-q3'),
    status: 'ANCHORED',
  },
  {
    name: 'spiderclaw-ssp-section-ac.docx',
    type: 'SSP Document',
    contentHash: shortHash('ssp-section-ac-draft-v2'),
    epoch: '2026-07-21 06:01:44',
    receiptTag: mockTag('SCDOC-ssp-ac-v2'),
    status: 'ANCHORED',
  },
  {
    name: 'oscal-system-profile-2026-q3.xml',
    type: 'OSCAL Export',
    contentHash: shortHash('oscal-profile-2026-q3-export'),
    epoch: '2026-07-21 06:05:17',
    receiptTag: mockTag('SCART-oscal-q3'),
    status: 'MODIFIED',
  },
  {
    name: 'ot-node-config-zone-b.yaml',
    type: 'Config File',
    contentHash: shortHash('ot-node-config-zone-b-yaml'),
    epoch: '2026-07-21 06:09:58',
    receiptTag: mockTag('SCART-config-zone-b'),
    status: 'ANCHORED',
  },
  {
    name: 'zeroclaw-audit-trail-2026-07-20.bundle',
    type: 'Audit Bundle',
    contentHash: shortHash('zc-aut-bundle-2026-07-20'),
    epoch: '2026-07-21 06:13:00',
    receiptTag: mockTag('ZCAUT-bundle-20260720'),
    status: 'UNANCHORED',
  },
];

// ── Risk badge ────────────────────────────────────────────────────────────────

const RISK_STYLE: Record<RiskRating, string> = {
  Critical: 'bg-red-500/20 text-red-400 border-red-500/40',
  High:     'bg-orange-500/20 text-orange-400 border-orange-500/40',
  Medium:   'bg-amber-500/20 text-amber-400 border-amber-500/40',
  Low:      'bg-emerald-500/20 text-emerald-400 border-emerald-500/40',
};

const STATUS_STYLE: Record<PoamStatus, string> = {
  Open:         'bg-red-500/10 text-red-400',
  'In Progress':'bg-amber-500/10 text-amber-400',
  Completed:    'bg-emerald-500/10 text-emerald-400',
};

const ARTIFACT_STATUS_STYLE: Record<ArtifactEntry['status'], string> = {
  ANCHORED:   'text-emerald-400',
  UNANCHORED: 'text-amber-400',
  MODIFIED:   'text-red-400',
};

// ── Pipeline diagram ──────────────────────────────────────────────────────────

const PIPELINE_STEPS = [
  { icon: <Calculator className="w-4 h-4" />, label: 'Calculators', sub: 'AutoSpec · Guardian QS', color: 'text-cyan-400', border: 'border-cyan-500/40' },
  { icon: <FileText    className="w-4 h-4" />, label: 'SC-RPT-CR',  sub: 'Calculator receipt seal', color: 'text-violet-400', border: 'border-violet-500/40' },
  { icon: <Database    className="w-4 h-4" />, label: 'SC-ART-CR',  sub: 'Artifact registry',      color: 'text-sky-400',    border: 'border-sky-500/40' },
  { icon: <Search      className="w-4 h-4" />, label: 'ZC-GAP-CR',  sub: 'Zero trust gap scan',   color: 'text-amber-400',  border: 'border-amber-500/40' },
  { icon: <ShieldAlert className="w-4 h-4" />, label: 'SC-POAM-CR', sub: 'POAM auto-generator',   color: 'text-red-400',    border: 'border-red-500/40' },
  { icon: <Archive     className="w-4 h-4" />, label: 'POAM Table', sub: 'NIST SP 800-53 CA-5',   color: 'text-emerald-400',border: 'border-emerald-500/40' },
];

function PipelineFlow() {
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {PIPELINE_STEPS.map((step, i) => (
        <div key={step.label} className="flex items-center gap-2">
          <div className={`flex flex-col items-center gap-1 rounded-xl border p-3 min-w-[90px] ${step.border} bg-background/40`}>
            <div className={step.color}>{step.icon}</div>
            <span className={`text-[13px] font-mono font-bold ${step.color}`}>{step.label}</span>
            <span className="text-[13px] text-muted-foreground/60 text-center leading-tight">{step.sub}</span>
          </div>
          {i < PIPELINE_STEPS.length - 1 && (
            <ArrowRight className="w-3 h-3 text-muted-foreground/40 shrink-0" />
          )}
        </div>
      ))}
    </div>
  );
}

// ── POAM Generator demo ───────────────────────────────────────────────────────

function generatePoamItems(findings: GovFinding[]): PoamItem[] {
  const selected = findings.filter(f => f.selected);
  return selected.map((f, i) => {
    const poamTag = mockTag(`SCPOAM-${f.id}-${f.sourceTag}`);
    const riskToDays: Record<RiskRating, number> = { Critical: 30, High: 60, Medium: 90, Low: 180 };
    const riskToPoc: Record<RiskRating, string> = {
      Critical: 'ISSO / System Owner',
      High:     'ISSO',
      Medium:   'Security Engineer',
      Low:      'Operations Team',
    };
    const riskToResources: Record<RiskRating, string> = {
      Critical: '40 hrs engineering · Nucleus receipt renewal',
      High:     '24 hrs engineering · receipt re-anchor',
      Medium:   '8 hrs engineering · config update',
      Low:      '2 hrs operations · credential refresh',
    };
    const milestones: Record<string, string> = {
      'SCWV-CR': 'Week 1: Re-anchor nodes · Week 2: Verify SCWV-CR chain · Week 4: Close',
      'ZC-GAP-CR': 'Week 1: ZTA-SR renewal · Week 2: Re-attest Zone B · Week 4: ZC-GAP-CR clearance',
      'SCSL-CR': 'Day 3: Register node · Day 7: SCSL-CR receipt confirmed · Day 10: Close',
      'SC-ART-CR': 'Day 5: Re-anchor artifact · Day 7: SC-ART-CR chain verify · Day 14: Close',
      'ZC-AUT-CR': 'Week 1: Recover epoch bundle · Week 2: ZC-AUT-CR re-export · Week 3: Close',
      'SCPV-CR': 'Day 2: Credential renewal · Day 3: SCPV-CR receipt confirmed · Close',
    };
    const status: PoamStatus = f.risk === 'Low' ? 'In Progress' : 'Open';
    return {
      num: i + 1,
      control: f.control,
      weakness: f.weakness,
      poc: riskToPoc[f.risk],
      resources: riskToResources[f.risk],
      scheduledComplete: futureDate(riskToDays[f.risk]),
      milestone: milestones[f.receiptType] ?? 'Week 1: Triage · Week 2: Remediate · Week 4: Close',
      status,
      risk: f.risk,
      sourceReceipt: f.sourceTag,
      poamTag,
    };
  });
}

// ── Gap closure receipt generator ─────────────────────────────────────────────

const REMEDIATION_MAP: Record<string, string> = {
  'SCWV-CR':  'Re-anchored all 3/3 RTOS web verification threads — SC-WV chain continuity verified and re-sealed across all nodes',
  'ZC-GAP-CR':'Issued ZTA-SR hop attestations for 2 Zone B nodes — micro-segmentation gap closed and re-attested under ZTA policy',
  'SCSL-CR':  'Registered unregistered RTOS node — SCSL-CR registration receipt generated, sealed, and confirmed in node registry',
  'SC-ART-CR':'Re-hashed config export artifact and re-anchored to SC-ART chain — content-hash divergence cleared, chain integrity verified',
  'ZC-AUT-CR':'Recovered ZCR-SR session epoch bundle for 2026-07-20T22:xx — ZC-AUT-CR re-exported and audit trail gap closed',
  'SCPV-CR':  'Renewed expired node credential — SCPV-CR TTL reset, new receipt confirmed and chained',
};

function generateClosureResults(findings: GovFinding[]): GapClosureResult[] {
  const riskToPoc: Record<RiskRating, string> = {
    Critical: 'ISSO / System Owner',
    High:     'ISSO',
    Medium:   'Security Engineer',
    Low:      'Operations Team',
  };
  return findings
    .filter(f => f.selected)
    .map(f => ({
      findingId:        f.id,
      receiptType:      f.receiptType,
      control:          f.control,
      remediationAction: REMEDIATION_MAP[f.receiptType] ?? 'Gap reviewed and remediated — closure receipt sealed',
      closedBy:         riskToPoc[f.risk],
      closedAt:         now(),
      closureReceipt:   mockTag(`SCCLR-${f.id}-${f.sourceTag}`),
    }));
}

function PoamGenerator() {
  const [findings, setFindings] = useState<GovFinding[]>(INITIAL_FINDINGS);
  const [poamItems, setPoamItems] = useState<PoamItem[]>([]);
  const [generating, setGenerating] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [chainRoot, setChainRoot] = useState('');

  // Gap closure state
  const [closing, setClosing] = useState(false);
  const [closureDone, setClosureDone] = useState(false);
  const [closureResults, setClosureResults] = useState<GapClosureResult[]>([]);
  const [closureChainRoot, setClosureChainRoot] = useState('');
  const [closedIds, setClosedIds] = useState<Set<string>>(new Set());

  const toggleFinding = (id: string) => {
    if (closedIds.has(id)) return;
    setFindings(prev => prev.map(f => f.id === id ? { ...f, selected: !f.selected } : f));
    setGenerated(false);
    setPoamItems([]);
  };

  const handleGenerate = useCallback(async () => {
    setGenerating(true);
    setGenerated(false);
    setPoamItems([]);
    setExpandedRow(null);
    await new Promise(r => setTimeout(r, 900));
    const items = generatePoamItems(findings);
    setPoamItems(items);
    setChainRoot(mockTag(`SCPOAM-root-${now()}`));
    setGenerating(false);
    setGenerated(true);
  }, [findings]);

  const handleCloseGaps = useCallback(async () => {
    const selected = findings.filter(f => f.selected && !closedIds.has(f.id));
    if (selected.length === 0) return;
    setClosing(true);
    setClosureDone(false);
    setClosureResults([]);
    await new Promise(r => setTimeout(r, 1100));
    const results = generateClosureResults(findings.filter(f => !closedIds.has(f.id)));
    const newClosedIds = new Set([...closedIds, ...results.map(r => r.findingId)]);
    setClosureResults(results);
    setClosureChainRoot(mockTag(`SCCLR-root-${now()}`));
    setClosedIds(newClosedIds);
    setFindings(prev => prev.map(f => newClosedIds.has(f.id) ? { ...f, selected: false } : f));
    setGenerated(false);
    setPoamItems([]);
    setClosing(false);
    setClosureDone(true);
  }, [findings, closedIds]);

  const selectedCount = findings.filter(f => f.selected && !closedIds.has(f.id)).length;
  const openCount = findings.filter(f => !closedIds.has(f.id)).length;

  return (
    <div className="space-y-6">
      {/* Findings selection */}
      <div>
        <div className="flex items-center justify-between mb-3">
          <span className="text-xs font-mono text-muted-foreground/70 uppercase tracking-widest">
            Governance Findings  ·  {selectedCount} selected
            {closedIds.size > 0 && (
              <span className="ml-2 text-emerald-400/70">· {closedIds.size} closed</span>
            )}
          </span>
          <span className="text-[13px] font-mono text-muted-foreground/40">SC-POAM-CR ingestion queue</span>
        </div>
        <div className="space-y-2">
          {findings.map(f => {
            const isClosed = closedIds.has(f.id);
            return (
              <button
                key={f.id}
                onClick={() => toggleFinding(f.id)}
                disabled={isClosed}
                className={`w-full text-left rounded-xl border p-3 transition-all ${
                  isClosed
                    ? 'border-emerald-500/30 bg-emerald-500/5 opacity-60 cursor-default'
                    : f.selected
                      ? 'border-orange-500/40 bg-orange-500/5'
                      : 'border-border/30 bg-background/20 opacity-50'
                }`}
              >
                <div className="flex items-start gap-3">
                  <div className={`mt-0.5 w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                    isClosed
                      ? 'border-emerald-400 bg-emerald-400'
                      : f.selected
                        ? 'border-orange-400 bg-orange-400'
                        : 'border-muted-foreground/30 bg-transparent'
                  }`}>
                    {isClosed && <CheckCircle2 className="w-3 h-3 text-black" />}
                    {!isClosed && f.selected && <CheckCircle2 className="w-3 h-3 text-black" />}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[13px] font-mono text-orange-400/80">{f.id}</span>
                      <span className="text-[13px] font-mono text-muted-foreground/50">{f.receiptType}</span>
                      <span className={`text-[13px] font-mono border rounded px-1 py-px ${RISK_STYLE[f.risk]}`}>{f.risk}</span>
                      <span className="text-[13px] font-mono text-muted-foreground/40">{f.control}</span>
                      {isClosed && (
                        <span className="text-[13px] font-mono border border-emerald-500/40 rounded px-1 py-px bg-emerald-500/10 text-emerald-400">
                          CLOSED · SC-CLR-CR
                        </span>
                      )}
                    </div>
                    <p className={`text-[13px] mt-1 leading-relaxed ${isClosed ? 'line-through text-muted-foreground/30' : 'text-muted-foreground'}`}>
                      {f.weakness}
                    </p>
                    <p className="text-[13px] font-mono text-muted-foreground/30 mt-1">{f.sourceTag}</p>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Action buttons */}
      <div className="flex items-center gap-3 flex-wrap">
        <button
          onClick={handleGenerate}
          disabled={generating || closing || selectedCount === 0}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-semibold hover:bg-orange-600 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {generating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ShieldAlert className="w-4 h-4" />}
          {generating ? 'Generating POAM…' : `Generate POAM (${selectedCount})`}
        </button>
        <button
          onClick={handleCloseGaps}
          disabled={closing || generating || selectedCount === 0}
          className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {closing ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wrench className="w-4 h-4" />}
          {closing ? 'Closing gaps…' : `Close Selected Gaps (${selectedCount})`}
        </button>
        {generated && !closureDone && (
          <span className="text-[13px] font-mono text-emerald-400">SC-POAM-CR · {chainRoot}</span>
        )}
      </div>

      {/* Gap Closure Results */}
      <AnimatePresence>
        {closureDone && closureResults.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground/70 uppercase tracking-widest">
                Gap Closure Report  ·  SC-CLR-CR
              </span>
              <button className="flex items-center gap-1.5 text-[13px] font-mono text-muted-foreground/50 hover:text-foreground transition-colors">
                <Download className="w-3 h-3" /> Export
              </button>
            </div>
            {/* Closure chain root banner */}
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-3 flex items-center gap-3">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div>
                <span className="text-[13px] font-mono text-emerald-400">
                  SC-CLR-CR chain root sealed · {now()} · {closureResults.length} gap{closureResults.length > 1 ? 's' : ''} closed
                </span>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{closureChainRoot}</p>
              </div>
            </div>
            {/* Per-finding closure cards */}
            <div className="space-y-2">
              {closureResults.map((r, idx) => (
                <motion.div
                  key={r.findingId}
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.09 }}
                  className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4"
                >
                  <div className="flex items-start gap-3">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <div className="flex-1 min-w-0 space-y-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-mono text-orange-400/80">{r.findingId}</span>
                        <span className="text-[13px] font-mono text-muted-foreground/50">{r.receiptType}</span>
                        <span className="text-[13px] font-mono text-muted-foreground/40">{r.control}</span>
                        <span className="text-[13px] font-mono border border-emerald-500/40 rounded px-1 py-px bg-emerald-500/10 text-emerald-400">CLOSED</span>
                      </div>
                      <p className="text-[13px] text-foreground/80 leading-relaxed">{r.remediationAction}</p>
                      <div className="flex items-center gap-4 flex-wrap pt-1">
                        <div>
                          <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Closed by</p>
                          <p className="text-[13px] font-mono text-foreground/60">{r.closedBy}</p>
                        </div>
                        <div>
                          <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Timestamp</p>
                          <p className="text-[13px] font-mono text-foreground/60">{r.closedAt}</p>
                        </div>
                        <div>
                          <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">SC-CLR-CR Receipt</p>
                          <p className="text-[13px] font-mono text-emerald-400/70">{r.closureReceipt}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
            {openCount > 0 && (
              <p className="text-[13px] font-mono text-muted-foreground/40">
                {openCount} finding{openCount > 1 ? 's' : ''} remaining open · select and close when remediated
              </p>
            )}
            {openCount === 0 && (
              <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 p-3 text-center">
                <p className="text-xs font-mono text-emerald-400">All governance findings closed · POAM cleared · SC-CLR-CR chain complete</p>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* POAM Table */}
      <AnimatePresence>
        {generated && poamItems.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-muted-foreground/70 uppercase tracking-widest">
                Generated POAM  ·  NIST SP 800-53 CA-5
              </span>
              <button className="flex items-center gap-1.5 text-[13px] font-mono text-muted-foreground/50 hover:text-foreground transition-colors">
                <Download className="w-3 h-3" /> Export
              </button>
            </div>
            {/* Chain root banner */}
            <div className="rounded-lg border border-emerald-500/20 bg-emerald-500/5 p-3 flex items-center gap-3">
              <Lock className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <div>
                <span className="text-[13px] font-mono text-emerald-400">SC-POAM-CR chain root sealed · {now()}</span>
                <p className="text-[13px] font-mono text-muted-foreground/40 mt-0.5">{chainRoot}</p>
              </div>
            </div>
            {/* Table rows */}
            <div className="rounded-xl border border-border/30 overflow-hidden">
              <div className="grid grid-cols-[28px_80px_1fr_90px_80px] gap-0 text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest bg-muted/20 px-3 py-2 border-b border-border/20">
                <span>#</span>
                <span>Control</span>
                <span>Weakness</span>
                <span>Risk</span>
                <span>Due</span>
              </div>
              {poamItems.map((item, idx) => (
                <motion.div
                  key={item.num}
                  initial={{ opacity: 0, x: -10 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: idx * 0.07 }}
                  className="border-b border-border/10 last:border-0"
                >
                  <button
                    onClick={() => setExpandedRow(expandedRow === item.num ? null : item.num)}
                    className="w-full grid grid-cols-[28px_80px_1fr_90px_80px] gap-0 px-3 py-2.5 hover:bg-muted/10 transition-colors text-left"
                  >
                    <span className="text-[13px] font-mono text-muted-foreground/50">{item.num}</span>
                    <span className="text-[13px] font-mono text-cyan-400">{item.control}</span>
                    <span className="text-[13px] text-foreground/70 pr-2 leading-snug truncate">{item.weakness.slice(0, 55)}…</span>
                    <span className={`text-[13px] font-mono border rounded px-1.5 py-px self-start ${RISK_STYLE[item.risk]}`}>{item.risk}</span>
                    <div className="flex items-center gap-1">
                      <span className="text-[13px] font-mono text-muted-foreground/50">{item.scheduledComplete}</span>
                      {expandedRow === item.num
                        ? <ChevronDown className="w-3 h-3 text-muted-foreground/30 ml-1" />
                        : <ChevronRight className="w-3 h-3 text-muted-foreground/30 ml-1" />
                      }
                    </div>
                  </button>
                  <AnimatePresence>
                    {expandedRow === item.num && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="overflow-hidden"
                      >
                        <div className="px-4 pb-4 pt-1 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-muted/5">
                          <div>
                            <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Full Weakness</p>
                            <p className="text-xs text-foreground/70 leading-relaxed">{item.weakness}</p>
                          </div>
                          <div className="space-y-2">
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">POC</p>
                              <p className="text-[13px] text-foreground/70">{item.poc}</p>
                            </div>
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Resources</p>
                              <p className="text-[13px] text-foreground/70">{item.resources}</p>
                            </div>
                          </div>
                          <div className="sm:col-span-2">
                            <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest mb-1">Milestones</p>
                            <p className="text-[13px] text-foreground/70">{item.milestone}</p>
                          </div>
                          <div className="sm:col-span-2 flex items-center gap-3 flex-wrap">
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Status</p>
                              <span className={`text-[13px] font-mono px-2 py-px rounded ${STATUS_STYLE[item.status]}`}>{item.status}</span>
                            </div>
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">Source Receipt</p>
                              <p className="text-[13px] font-mono text-orange-400/70">{item.sourceReceipt}</p>
                            </div>
                            <div>
                              <p className="text-[13px] font-mono text-muted-foreground/40 uppercase tracking-widest">SC-POAM-CR Tag</p>
                              <p className="text-[13px] font-mono text-emerald-400/70">{item.poamTag}</p>
                            </div>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Artifact Registry ─────────────────────────────────────────────────────────

function ArtifactRegistry() {
  return (
    <div className="rounded-xl border border-border/30 overflow-hidden">
      <div className="px-4 py-3 border-b border-border/20 bg-muted/10 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Database className="w-4 h-4 text-sky-400" />
          <span className="text-xs font-mono text-sky-400 font-semibold">SC-ART-CR Artifact Registry</span>
        </div>
        <span className="text-[13px] font-mono text-muted-foreground/40">{ARTIFACT_REGISTRY.length} entries · content-addressed</span>
      </div>
      <div className="divide-y divide-border/10">
        {ARTIFACT_REGISTRY.map((a) => (
          <div key={a.name} className="px-4 py-3 flex items-start gap-3 hover:bg-muted/5 transition-colors">
            <div className="flex flex-col min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[13px] font-mono text-foreground/80">{a.name}</span>
                <span className="text-[13px] font-mono border border-border/30 rounded px-1 py-px text-muted-foreground/50">{a.type}</span>
                <span className={`text-[13px] font-mono font-semibold ${ARTIFACT_STATUS_STYLE[a.status]}`}>{a.status}</span>
              </div>
              <div className="flex items-center gap-4 mt-1 flex-wrap">
                <span className="text-[13px] font-mono text-muted-foreground/40">sha256:{a.contentHash}</span>
                <span className="text-[13px] font-mono text-muted-foreground/40">{a.epoch}</span>
                <span className="text-[13px] font-mono text-sky-400/60">{a.receiptTag}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Inventions ────────────────────────────────────────────────────────────────

const SW_REPORT_INVENTIONS = [
  {
    gp: 'GP-#569', code: 'SC-DOC-CR', pcm: 'PCM-CCCCLVI',
    title: 'Governance Documentation Auto-Generator',
    standard: 'NIST SP 800-18 · NIST SP 800-53 PL-2 · CMMC L2 CA.L2-3.12.4',
    desc: 'SpiderClaw introspects the live governance web and auto-generates SSPs, deployment attestations, and configuration baselines. Every document is a sealed receipt derivative — no manual documentation step, no stale docs.',
    color: 'text-orange-400', border: 'border-orange-500/30', bg: 'bg-orange-500/5',
    hex: '#fb923c',
    icon: <FileText className="w-4 h-4" />,
  },
  {
    gp: 'GP-#570', code: 'SC-RPT-CR', pcm: 'PCM-CCCCLVII',
    title: 'Calculator-to-Report Pipeline',
    standard: 'NIST SP 800-53 AU-2 · IEC 62443-4-2 · CMMC L2 AU.L2-3.3.1',
    desc: 'Calculator outputs (AutoSpec, Guardian QS) are captured and sealed as SC-RPT-CR receipts binding calculator version + input hash + output hash. Reports are generated from the receipt chain — reproducibility is a chain property, not a convention.',
    color: 'text-violet-400', border: 'border-violet-500/30', bg: 'bg-violet-500/5',
    hex: '#a78bfa',
    icon: <Calculator className="w-4 h-4" />,
  },
  {
    gp: 'GP-#571', code: 'SC-ART-CR', pcm: 'PCM-CCCCLVIII',
    title: 'Artifact Content-Hash Governance',
    standard: 'NIST SP 800-53 CM-3 · NIST SP 800-53 SA-10 · CMMC L2 CM.L2-3.4.3',
    desc: 'Every artifact is registered content-addressed (SHA-256). SC-ART-CR receipts form a chain — any modification breaks the link and is detected automatically. No artifact leaves the governance boundary without a receipt.',
    color: 'text-sky-400', border: 'border-sky-500/30', bg: 'bg-sky-500/5',
    hex: '#38bdf8',
    icon: <Database className="w-4 h-4" />,
  },
  {
    gp: 'GP-#572', code: 'SC-POAM-CR', pcm: 'PCM-CCCCLIX',
    title: 'Automated POAM Generator',
    standard: 'NIST SP 800-53 CA-5 · FISMA § 3554 · CMMC L2 CA.L2-3.12.2',
    desc: 'Broken-thread receipts, unanchored assets, and gap findings auto-generate NIST CA-5 POAM items. Every POAM item is bound to a source receipt — no finding without a receipt, no receipt without a finding. Milestones are themselves receipts.',
    color: 'text-red-400', border: 'border-red-500/30', bg: 'bg-red-500/5',
    hex: '#f87171',
    icon: <ShieldAlert className="w-4 h-4" />,
  },
];

const ZC_REPORT_INVENTIONS = [
  {
    gp: 'GP-#144', code: 'ZC-GAP-CR', pcm: 'PCM-CLIV',
    title: 'Zero Trust Gap Analysis Report',
    standard: 'NIST SP 800-207 §6 · NIST SP 800-53 CA-7 · CMMC L2 CA.L2-3.12.3',
    desc: 'SpiderClaw continuously scans ZTA-SR receipts and auto-generates gap findings — unanchored assets, stale micro-segmentation, missing hop attestations. Each gap is a sealed ZC-GAP-CR receipt feeding directly into SC-POAM-CR.',
    color: 'text-amber-400', border: 'border-amber-500/30', bg: 'bg-amber-500/5',
    hex: '#fbbf24',
    icon: <Search className="w-4 h-4" />,
  },
  {
    gp: 'GP-#145', code: 'ZC-PLAN-CR', pcm: 'PCM-CLV',
    title: 'Zero Trust POAM Planning',
    standard: 'NIST SP 800-53 CA-5 · NIST SP 800-30 · CMMC L2 CA.L2-3.12.2',
    desc: 'Maps each ZC-GAP-CR finding to a structured POAM line item with risk rating (derived from receipt metadata, not manual triage), responsible office, remediation timeline, and milestone definitions. Milestones are specific receipt types.',
    color: 'text-emerald-400', border: 'border-emerald-500/30', bg: 'bg-emerald-500/5',
    hex: '#34d399',
    icon: <Activity className="w-4 h-4" />,
  },
  {
    gp: 'GP-#146', code: 'ZC-AUT-CR', pcm: 'PCM-CLVI',
    title: 'Zero Trust Audit Trail Export',
    standard: 'NIST SP 800-53 AU-9 · FISMA § 3544 · CMMC L2 AU.L2-3.3.2',
    desc: 'Packages the complete SpiderClaw audit trail (C2P/ZCR/TIA/RoE/ZTA/GPC epochs) into a signed audit bundle. Human-readable report + machine-verifiable receipt chain. No Nucleus access required for auditor verification.',
    color: 'text-cyan-400', border: 'border-cyan-500/30', bg: 'bg-cyan-500/5',
    hex: '#22d3ee',
    icon: <Archive className="w-4 h-4" />,
  },
];

export function LiveRecordsPanel() {
  const [selection, setSelection] = useState<{ projectId?: number; pilotId?: number }>({});
  const { spiderclaw, otcomply, refresh } = useLiveComplianceRecords(selection.projectId, selection.pilotId);
  const scoped = otcomply.posture?.selection?.selectionRequired === false;
  const sourceLabel = (state: string) => state === "connected" ? "Connected" : state === "loading" ? "Loading…" : state === "unavailable" ? "Unavailable" : "Not connected";
  const activePlatforms = spiderclaw.platforms.filter(p => p.status === 'active').length;
  const totalPlatformEvents = spiderclaw.platforms.reduce((sum, p) => sum + (p.eventCount ?? 0), 0);

  return (
    <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30" data-testid="panel-live-autoreport-records">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-6">
        <div>
          <p className="text-[13px] font-mono text-emerald-400 uppercase tracking-widest mb-1">Your Data · Stored Records</p>
          <h2 className="text-xl font-bold">Stored SpiderClaw Receipts &amp; OTComply Posture</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Live records read directly from SpiderClaw platform storage and OTComply. Missing sources are shown as Not connected.
          </p>
        </div>
        <button
          type="button"
          onClick={refresh}
          className="inline-flex items-center gap-1.5 rounded-lg border border-border/40 px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground hover:bg-muted/20 transition-colors"
          data-testid="button-autoreport-refresh"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Source status cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* SpiderClaw source */}
        <div className="rounded-xl border border-border/30 bg-card/20 p-4 space-y-3" data-testid="source-autoreport-spiderclaw">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">SpiderClaw Platform Receipts</span>
            <span
              data-testid="badge-autoreport-spiderclaw"
              className={`text-[11px] font-mono rounded-full border px-2 py-0.5 ${
                spiderclaw.state === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : spiderclaw.state === 'loading'
                    ? 'border-border/40 bg-muted/20 text-muted-foreground'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              {sourceLabel(spiderclaw.state)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{spiderclaw.detail}</p>
          {spiderclaw.state === 'connected' && (
            <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-center">
              <div className="rounded-lg border border-border/20 bg-background/40 p-2">
                <div className="text-lg font-bold text-foreground" data-testid="stat-autoreport-platforms">{spiderclaw.platforms.length}</div>
                <div className="text-[10px] uppercase text-muted-foreground">Platforms</div>
              </div>
              <div className="rounded-lg border border-border/20 bg-background/40 p-2">
                <div className="text-lg font-bold text-emerald-400">{activePlatforms}</div>
                <div className="text-[10px] uppercase text-muted-foreground">Stored active status</div>
              </div>
              <div className="rounded-lg border border-border/20 bg-background/40 p-2">
                <div className="text-lg font-bold text-cyan-400" data-testid="stat-autoreport-receipts">{totalPlatformEvents}</div>
                <div className="text-[10px] uppercase text-muted-foreground">Total Events</div>
              </div>
            </div>
          )}
        </div>

        {/* OTComply source */}
        <div className="rounded-xl border border-border/30 bg-card/20 p-4 space-y-3" data-testid="source-autoreport-otcomply">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-mono font-bold uppercase tracking-wider text-foreground">OTComply Posture</span>
            <span
              data-testid="badge-autoreport-otcomply"
              className={`text-[11px] font-mono rounded-full border px-2 py-0.5 ${
                otcomply.state === 'connected'
                  ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-400'
                  : otcomply.state === 'loading'
                    ? 'border-border/40 bg-muted/20 text-muted-foreground'
                    : 'border-amber-500/40 bg-amber-500/10 text-amber-300'
              }`}
            >
              {sourceLabel(otcomply.state)}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">{otcomply.detail}</p>
          {otcomply.posture?.available && (
            <label className="block text-xs text-muted-foreground">
              Project and pilot
              <select aria-label="Project and pilot" className="block mt-2 w-full rounded border border-border bg-background p-2"
                value={selection.pilotId ? `${selection.projectId}:${selection.pilotId}` : ""}
                onChange={e => {
                  const [projectId, pilotId] = e.target.value.split(":").map(Number);
                  setSelection(projectId && pilotId ? { projectId, pilotId } : {});
                }}>
                <option value="">Select an authorized project and pilot</option>
                {otcomply.posture.available.pilots.map(p => (
                  <option key={p.id} value={`${p.projectId}:${p.id}`}>
                    {otcomply.posture?.available?.projects.find(pr => pr.id === p.projectId)?.name ?? `Project ${p.projectId}`} — {p.systemName}
                  </option>
                ))}
              </select>
            </label>
          )}
          {otcomply.posture && !scoped && <p className="text-xs text-amber-300">Select a project and pilot. No project score or POA&amp;M totals are shown without a selected boundary.</p>}
          {otcomply.posture?.catalog?.sourceAuthority?.reason && <p className="text-xs text-amber-300">{otcomply.posture.catalog.sourceAuthority.reason}</p>}
          {otcomply.state === 'connected' && otcomply.posture && (
            <div className="grid grid-cols-3 gap-2 pt-1 font-mono text-center">
              <div className="rounded-lg border border-border/20 bg-background/40 p-2">
                <div className="text-lg font-bold text-foreground">
                  {scoped && otcomply.posture.score ? `${otcomply.posture.score.percent}%` : '—'}
                </div>
                <div className="text-[10px] uppercase text-muted-foreground">Score</div>
              </div>
              <div className="rounded-lg border border-border/20 bg-background/40 p-2">
                <div className="text-lg font-bold text-amber-400">{scoped ? otcomply.posture.poams?.active ?? "—" : "—"}</div>
                <div className="text-[10px] uppercase text-muted-foreground">Active POAMs</div>
              </div>
              <div className="rounded-lg border border-border/20 bg-background/40 p-2">
                <div className="text-lg font-bold text-cyan-400">{otcomply.posture.available?.projects.length ?? 0}</div>
                <div className="text-[10px] uppercase text-muted-foreground">Projects</div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Stored SpiderClaw receipts table */}
      {spiderclaw.state === 'connected' && (
        <div className="rounded-xl border border-border/30 overflow-hidden" data-testid="table-autoreport-receipts">
          <div className="px-4 py-2.5 border-b border-border/20 bg-muted/10 flex items-center justify-between">
            <span className="text-xs font-mono font-semibold text-foreground">Recent Stored SpiderClaw Receipts</span>
            <span className="text-xs font-mono text-muted-foreground">{spiderclaw.receipts.length} shown</span>
          </div>
          {spiderclaw.receipts.length === 0 ? (
            <p className="px-4 py-6 text-xs text-muted-foreground text-center" data-testid="empty-autoreport-receipts">
              Connected — no SpiderClaw receipts have been recorded yet.
            </p>
          ) : (
            <div className="divide-y divide-border/10">
              {spiderclaw.receipts.slice(0, 10).map(r => (
                <div key={r.receiptId} className="px-4 py-2.5 flex flex-wrap items-center gap-3 text-xs font-mono">
                  <span className="text-cyan-400 font-semibold">{r.platformId}</span>
                  <span className="rounded border border-border/30 px-1.5 py-0.5 text-[11px] text-foreground/80">{r.eventType}</span>
                  <span className="text-muted-foreground truncate flex-1 min-w-[10rem]">{r.receiptId}</span>
                  <span className="text-emerald-400/80">{r.chainHead}</span>
                  <span className="text-muted-foreground/70">{new Date(r.ts).toLocaleString()}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
      <p className="mt-4 text-xs text-muted-foreground">Read-only source records, not a certification or a receipt-verification result. Stored active status does not establish current health. Displayed receipts are the most recent 20; platform lists are limited to 200. OTComply scores require a selected project and pilot.</p>
    </section>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function SpiderClawAutoReport() {
  const [modalCode, setModalCode] = useState<string | null>(null);
  const allInv = [...SW_REPORT_INVENTIONS, ...ZC_REPORT_INVENTIONS];
  useEffect(() => {
    if (!window.location.hash) return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelector(window.location.hash)?.scrollIntoView({ block: 'start' });
    });
    return () => window.cancelAnimationFrame(frame);
  }, []);
  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="SpiderClaw™ AutoReport — Self-Verifying POAM Engine | Guardian Posse™"
        description="SpiderClaw™ AutoReport: local deployment agent that generates self-verifying compliance artifacts, POAM reports, and audit chains without cloud dependency. FAM-SW GP-#569–#572, FAM-ZC GP-#144–#146."
        path="/spiderclaw-autoreport"
      />
      {/* Hero */}
      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-12 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-orange-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-6">
          {/* Badges */}
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[13px] font-mono border border-orange-500/50 text-orange-400 rounded px-2 py-1">FAM-SW+ZC · GP-#569–#572 / #144–#146</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">PCM-CCCCLVI–CCCCLIX / CLIV–CLVI</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">7 INVENTIONS</span>
            <span className="text-[13px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-1">ZERO THIRD-PARTY IP</span>
          </div>
          {/* Title */}
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            <span className="text-foreground">SpiderClaw</span>
            <span className="text-orange-500">™</span>
            <br />
            <span className="text-2xl sm:text-3xl font-bold text-muted-foreground">AutoReport & POAM Engine</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Governance receipts drive the full automation pipeline — calculators seal their outputs,
            artifacts are content-addressed, SpiderClaw scans for gaps, and broken threads
            auto-generate NIST CA-5 POAMs. No manual documentation step.
          </p>
          {/* Receipt codes */}
          <div className="flex flex-wrap justify-center gap-x-3 gap-y-1">
            {['SC-DOC-CR', 'SC-RPT-CR', 'SC-ART-CR', 'SC-POAM-CR', 'ZC-GAP-CR', 'ZC-PLAN-CR', 'ZC-AUT-CR'].map(c => (
              <span key={c} className="text-[13px] font-mono text-muted-foreground/40">· {c}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Stored Live Records */}
      <LiveRecordsPanel />

      {/* Pipeline diagram */}
      <section id="poam-engine" className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30 scroll-mt-28">
        <div className="text-center mb-6">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">Automation Pipeline</p>
          <h2 className="text-xl font-bold">Calculators → Receipts → Reports → POAMs</h2>
          <p className="text-sm text-muted-foreground mt-1 max-w-xl mx-auto">
            Every step in the pipeline is a sealed receipt. Reports are derivatives of the chain, not of raw state.
          </p>
        </div>
        <PipelineFlow />
      </section>

      {/* Illustrative POAM Generator */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <p className="text-[13px] font-mono text-amber-400/80 uppercase tracking-widest mb-1">Illustrative Walkthrough · Sample Data</p>
          <h2 className="text-xl font-bold">SC-POAM-CR · Automated POAM Generator</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Interactive sample walkthrough showing how governance findings map to a NIST SP 800-53 CA-5 POAM.
            Nothing in this walkthrough modifies stored records.
          </p>
        </div>
        <PoamGenerator />
      </section>

      {/* Illustrative Artifact Registry */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="mb-6">
          <p className="text-[13px] font-mono text-amber-400/80 uppercase tracking-widest mb-1">Illustrative Walkthrough · Sample Data</p>
          <h2 className="text-xl font-bold">SC-ART-CR · Artifact Registry</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Sample artifact registry layout illustrating content-addressed status states. MODIFIED = chain divergence detected.
          </p>
        </div>
        <ArtifactRegistry />
        <div className="mt-4 flex items-center gap-4 text-[13px] font-mono flex-wrap">
          <span className="text-emerald-400">● ANCHORED — content-hash matches receipt chain</span>
          <span className="text-red-400">● MODIFIED — hash diverges; tamper detected</span>
          <span className="text-amber-400">● UNANCHORED — no SC-ART-CR receipt yet</span>
        </div>
      </section>

      {/* SpiderClaw Reporting Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-SW Extended</p>
          <h2 className="text-2xl font-bold">SpiderClaw Reporting Inventions</h2>
          <p className="text-sm text-muted-foreground mt-1">GP-#569–#572 · PCM-CCCCLVI–CCCCLIX</p>
        </div>
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-2 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
        >
          {SW_REPORT_INVENTIONS.map(inv => (
            <motion.div key={inv.gp} variants={fade}
              className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>
                  {inv.icon}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.gp}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <button
                onClick={() => setModalCode(inv.code)}
                className="w-full text-left text-[13px] font-mono px-2.5 py-1.5 rounded-lg border transition-all hover:opacity-70 active:scale-[0.98] mt-2"
                style={{ color: inv.hex, borderColor: `${inv.hex}30` }}
              >
                Show Work →
              </button>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* SpiderClaw Reporting Inventions */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <p className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-2">FAM-ZC Extended</p>
          <h2 className="text-2xl font-bold">SpiderClaw Gap & Audit Inventions</h2>
          <p className="text-sm text-muted-foreground mt-1">GP-#144–#146 · PCM-CLIV–CLVI</p>
        </div>
        <motion.div
          className="grid grid-cols-1 sm:grid-cols-3 gap-5"
          variants={{ show: { transition: { staggerChildren: 0.07 } } }}
          initial="hidden" whileInView="show" viewport={{ once: true, margin: '-60px' }}
        >
          {ZC_REPORT_INVENTIONS.map(inv => (
            <motion.div key={inv.gp} variants={fade}
              className={`rounded-2xl border p-5 space-y-3 ${inv.border} ${inv.bg}`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className={`inline-flex items-center justify-center w-9 h-9 rounded-lg bg-background/50 ${inv.color}`}>
                  {inv.icon}
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className={`text-[13px] font-mono border rounded px-1.5 py-px ${inv.color} ${inv.border}`}>{inv.gp}</span>
                  <span className="text-[13px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                </div>
              </div>
              <div>
                <span className={`text-[13px] font-bold font-mono ${inv.color}`}>{inv.code}</span>
                <h3 className="text-sm font-semibold text-foreground mt-0.5 leading-snug">{inv.title}</h3>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-1">{inv.standard}</p>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
              <button
                onClick={() => setModalCode(inv.code)}
                className="w-full text-left text-[13px] font-mono px-2.5 py-1.5 rounded-lg border transition-all hover:opacity-70 active:scale-[0.98] mt-2"
                style={{ color: inv.hex, borderColor: `${inv.hex}30` }}
              >
                Show Work →
              </button>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* How the pipeline connects */}
      <section className="max-w-5xl mx-auto px-6 py-10 border-b border-border/30">
        <div className="text-center mb-8">
          <h2 className="text-xl font-bold">How It Connects</h2>
          <p className="text-sm text-muted-foreground mt-1">Receipt chain from calculator run to POAM item</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {[
            {
              from: 'AutoSpec / Guardian QS',
              to: 'SC-RPT-CR',
              color: 'border-violet-500/30 bg-violet-500/5',
              desc: 'Every calculator run output is captured and sealed. The SC-RPT-CR receipt binds the calculator version hash, input hash, and output hash. Same inputs must produce the same receipt — reproducibility is enforced by the chain.',
            },
            {
              from: 'SC-RPT-CR + SC-ART-CR',
              to: 'SC-DOC-CR',
              color: 'border-orange-500/30 bg-orange-500/5',
              desc: 'SpiderClaw reads the receipt state (topology, anchors, health, artifact registry) and generates SSP sections, baselines, and attestations. Each generated document is hash-sealed to the receipt chain that produced it.',
            },
            {
              from: 'ZTA-SR epochs',
              to: 'ZC-GAP-CR',
              color: 'border-amber-500/30 bg-amber-500/5',
              desc: 'SpiderClaw scans every micro-segmentation attestation per epoch. Missing or stale ZTA-SR receipts produce ZC-GAP-CR findings. Gap findings are sealed and chain-linked — no finding is undated or unsigned.',
            },
            {
              from: 'ZC-GAP-CR + SCWV-CR + SC-ART-CR',
              to: 'SC-POAM-CR',
              color: 'border-red-500/30 bg-red-500/5',
              desc: 'All governance findings (broken threads, artifact tampering, zero-trust gaps) are ingested by SC-POAM-CR. Each POAM item is receipt-derived — no finding without a receipt, no POAM without a finding. The POAM generation event is itself sealed.',
            },
          ].map(b => (
            <div key={b.to} className={`rounded-xl border p-5 ${b.color}`}>
              <div className="flex items-center gap-2 mb-2">
                <span className="text-[13px] font-mono text-muted-foreground/50">{b.from}</span>
                <ArrowRight className="w-3 h-3 text-muted-foreground/30 shrink-0" />
                <span className="text-[13px] font-mono font-bold text-foreground/70">{b.to}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{b.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Bridge bar */}
      <section className="max-w-5xl mx-auto px-6 py-10">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[
            { label: 'SpiderClaw™', href: '/spiderclaw', sub: 'FAM-SW core · 9 inventions', color: 'text-orange-400' },
            { label: 'SpiderClaw™',   href: '/zeroclaw',   sub: 'FAM-ZC core · 9 inventions', color: 'text-cyan-400' },
            { label: 'Field Topology', href: '/nucleus-field-topology', sub: 'Live VPS deployment map', color: 'text-violet-400' },
          ].map(b => (
            <a key={b.label} href={b.href}
              className="flex items-center justify-between rounded-xl border border-border/30 p-4 hover:bg-muted/10 transition-colors group"
            >
              <div>
                <p className={`text-sm font-semibold ${b.color}`}>{b.label}</p>
                <p className="text-[13px] font-mono text-muted-foreground/50 mt-0.5">{b.sub}</p>
              </div>
              <ArrowRight className="w-4 h-4 text-muted-foreground/30 group-hover:text-muted-foreground/60 transition-colors" />
            </a>
          ))}
        </div>
      </section>

      <SpiderClawWorkModal
        open={!!modalCode}
        onClose={() => setModalCode(null)}
        code={modalCode}
        config={(() => {
          const f = allInv.find(i => i.code === modalCode);
          return f ? { code: f.code, gp: f.gp, pcm: f.pcm, title: f.title, color: f.hex, summary: f.desc, claims: [], standards: f.standard } : null;
        })()}
      />
    </div>
  );
}
