import React, { useState, useRef, useCallback } from 'react';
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
  Upload,
  FileText,
  FileUp,
  Loader2,
  CheckCheck,
  XCircle,
  ExternalLink,
  Sparkles,
  Send,
  ChevronDown,
  Lock,
} from 'lucide-react';
import { cn } from '@/lib/utils';

// ── Document Intake types ─────────────────────────────────────────────────────

type UploadStatus = 'queued' | 'uploading' | 'parsing' | 'ready' | 'syncing' | 'synced' | 'error';

interface ParsedContact {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  company: string;
  title: string;
  stage: string;
  cmmcPosture: string;
  tags: string[];
  notes: string;
  contractValue: number | null;
  products: string[];
  complianceFrameworks: string[];
  cuiCategories: string[];
  confidence: number;
}

interface UploadEntry {
  id: string;
  file: File;
  fileName: string;
  fileSize: number;
  status: UploadStatus;
  error?: string;
  parsed?: ParsedContact;
  edits: Partial<ParsedContact>;
  crmContactId?: number;
  expanded: boolean;
}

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
  const [activeTab, setActiveTab] = useState<'roster' | 'intake'>('roster');
  const [uploads, setUploads] = useState<UploadEntry[]>([]);
  const [dragging, setDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const totalMrr = CLIENTS.reduce((s, c) => s + c.mrr, 0);
  const renewalSoon = CLIENTS.filter((c) => daysUntil(c.renewalDate) <= 90 && daysUntil(c.renewalDate) > 0);
  const atRisk = CLIENTS.filter((c) => healthScore(c.spi, c.cpi) !== 'green');

  const totalPipelineMrr = PIPELINE.reduce((s, d) => s + d.mrrPotential, 0);
  const weightedMrr = Math.round(PIPELINE.reduce((s, d) => s + d.mrrPotential * d.probability / 100, 0));

  // ── Upload logic ──────────────────────────────────────────────────────────

  function setEntry(id: string, patch: Partial<UploadEntry>) {
    setUploads((prev) => prev.map((e) => (e.id === id ? { ...e, ...patch } : e)));
  }

  async function processFile(entry: UploadEntry) {
    setEntry(entry.id, { status: 'uploading' });
    try {
      const formData = new FormData();
      formData.append('file', entry.file);
      setEntry(entry.id, { status: 'parsing' });
      const res = await fetch(`${window.location.origin}/api/fpe/parse-client-docs`, {
        method: 'POST',
        body: formData,
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error ?? `HTTP ${res.status}`);
      }
      const data = await res.json() as { ok: boolean; parsed: ParsedContact };
      setEntry(entry.id, {
        status: 'ready',
        parsed: data.parsed,
        edits: { ...data.parsed },
        expanded: true,
      });
    } catch (err: unknown) {
      setEntry(entry.id, { status: 'error', error: String(err) });
    }
  }

  function addFiles(files: File[]) {
    const newEntries: UploadEntry[] = files.map((f) => ({
      id: crypto.randomUUID(),
      file: f,
      fileName: f.name,
      fileSize: f.size,
      status: 'queued',
      edits: {},
      expanded: false,
    }));
    setUploads((prev) => [...prev, ...newEntries]);
    newEntries.forEach((e) => processFile(e));
  }

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragging(false);
    const files = Array.from(e.dataTransfer.files).filter((f) =>
      ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain', 'text/csv'].includes(f.type) ||
      f.name.match(/\.(pdf|docx|txt|csv)$/i)
    );
    if (files.length) addFiles(files);
  }, []);

  async function syncToCrm(entryId: string) {
    const entry = uploads.find((e) => e.id === entryId);
    if (!entry) return;
    const data = { ...entry.parsed, ...entry.edits };
    setEntry(entryId, { status: 'syncing' });
    try {
      const res = await fetch(`${window.location.origin}/api/crm/contacts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          firstName: data.firstName || 'Unknown',
          lastName: data.lastName || 'Contact',
          email: data.email || undefined,
          phone: data.phone || undefined,
          company: data.company || undefined,
          title: data.title || undefined,
          stage: data.stage || 'prospect',
          cmmcPosture: data.cmmcPosture || 'none',
          tags: data.tags || [],
          notes: [
            data.notes,
            data.complianceFrameworks?.length ? `Frameworks: ${data.complianceFrameworks.join(', ')}` : '',
            data.cuiCategories?.length ? `CUI: ${data.cuiCategories.join(', ')}` : '',
            data.products?.length ? `Products: ${data.products.join(', ')}` : '',
            data.contractValue ? `Contract Value: $${data.contractValue.toLocaleString()}` : '',
          ].filter(Boolean).join('\n\n'),
        }),
      });
      if (!res.ok) throw new Error(`CRM sync failed: HTTP ${res.status}`);
      const contact = await res.json() as { id: number };
      setEntry(entryId, { status: 'synced', crmContactId: contact.id });
    } catch (err: unknown) {
      setEntry(entryId, { status: 'error', error: String(err) });
    }
  }

  function fmtBytes(n: number) {
    if (n < 1024) return `${n} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / 1024 / 1024).toFixed(1)} MB`;
  }

  const STATUS_ICON: Record<UploadStatus, React.ReactNode> = {
    queued: <Clock className="h-3.5 w-3.5 text-muted-foreground" />,
    uploading: <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />,
    parsing: <Sparkles className="h-3.5 w-3.5 animate-pulse text-amber-400" />,
    ready: <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />,
    syncing: <Loader2 className="h-3.5 w-3.5 animate-spin text-cyan-400" />,
    synced: <CheckCheck className="h-3.5 w-3.5 text-emerald-400" />,
    error: <XCircle className="h-3.5 w-3.5 text-red-400" />,
  };

  const STATUS_LABEL: Record<UploadStatus, string> = {
    queued: 'Queued',
    uploading: 'Uploading…',
    parsing: 'AI Parsing…',
    ready: 'Ready to sync',
    syncing: 'Syncing to CRM…',
    synced: 'Synced ✓',
    error: 'Error',
  };

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="Commercial Intelligence"
        title="Client Portfolio"
        description="Enterprise client delivery health, contract status, and document intake pipeline."
        actions={
          <div className="flex items-center gap-2 font-mono text-xs text-muted-foreground">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            {CLIENTS.length} Active Clients
          </div>
        }
      />

      {/* ── Tabs ──────────────────────────────────────────────────────────── */}
      <div className="flex gap-1 border-b border-border px-4 md:px-8">
        {(['roster', 'intake'] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
              'flex items-center gap-1.5 border-b-2 px-4 py-2.5 font-mono text-[11px] font-bold uppercase tracking-widest transition-colors',
              activeTab === tab
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground',
            )}
          >
            {tab === 'roster' ? <Users className="h-3.5 w-3.5" /> : <FileUp className="h-3.5 w-3.5" />}
            {tab === 'roster' ? 'Client Roster' : 'Document Intake'}
            {tab === 'intake' && uploads.length > 0 && (
              <span className="ml-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary/20 px-1 text-[9px] font-bold text-primary">
                {uploads.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* ── Document Intake Tab ────────────────────────────────────────────── */}
      {activeTab === 'intake' && (
        <div className="space-y-6 px-4 py-6 md:px-8">

          {/* Drop zone */}
          <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            onClick={() => fileInputRef.current?.click()}
            className={cn(
              'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed px-8 py-14 transition-all',
              dragging
                ? 'border-primary bg-primary/8 scale-[1.01]'
                : 'border-border bg-card hover:border-primary/50 hover:bg-card-foreground/3',
            )}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10">
              <Upload className="h-7 w-7 text-primary" />
            </div>
            <div className="text-center">
              <div className="font-semibold text-foreground">Drop paperwork here or click to browse</div>
              <div className="mt-1 text-sm text-muted-foreground">
                Contracts · SOWs · NDAs · Compliance assessments · CUI docs
              </div>
              <div className="mt-1 font-mono text-[10px] text-muted-foreground/60">
                PDF · DOCX · TXT · CSV — up to 50 MB each
              </div>
            </div>
            <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/8 px-3 py-1.5">
              <Lock className="h-3 w-3 text-emerald-400" />
              <span className="font-mono text-[10px] text-emerald-400">
                Parsed on your Pi · CUI-safe · CRTA-sealed extraction
              </span>
            </div>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".pdf,.docx,.txt,.csv"
            className="hidden"
            onChange={(e) => {
              const files = Array.from(e.target.files ?? []);
              if (files.length) addFiles(files);
              e.target.value = '';
            }}
          />

          {/* Upload queue */}
          {uploads.length > 0 && (
            <div className="space-y-3">
              <SectionLabel>Processing Queue — {uploads.length} file{uploads.length !== 1 ? 's' : ''}</SectionLabel>
              {uploads.map((entry) => (
                <div key={entry.id} className="overflow-hidden rounded-xl border border-card-border bg-card">
                  {/* Row header */}
                  <div className="flex items-center gap-3 px-4 py-3">
                    <FileText className="h-5 w-5 shrink-0 text-primary/60" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-semibold text-sm text-foreground">{entry.fileName}</span>
                        <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{fmtBytes(entry.fileSize)}</span>
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        {STATUS_ICON[entry.status]}
                        <span className={cn(
                          'font-mono text-[10px]',
                          entry.status === 'error' ? 'text-red-400' :
                          entry.status === 'synced' ? 'text-emerald-400' :
                          entry.status === 'parsing' ? 'text-amber-400' :
                          'text-muted-foreground',
                        )}>
                          {entry.status === 'error' ? entry.error : STATUS_LABEL[entry.status]}
                        </span>
                        {entry.status === 'ready' && entry.parsed && (
                          <span className="ml-1 rounded-sm bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[9px] text-emerald-400">
                            {Math.round((entry.parsed.confidence ?? 0) * 100)}% confidence
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {entry.status === 'ready' && (
                        <button
                          onClick={() => syncToCrm(entry.id)}
                          className="flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 font-mono text-[11px] font-bold text-primary-foreground hover:bg-primary/90"
                        >
                          <Send className="h-3 w-3" />
                          Sync to CRM
                        </button>
                      )}
                      {entry.status === 'synced' && entry.crmContactId && (
                        <a
                          href={`/guardian-crm/contacts/${entry.crmContactId}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-1.5 font-mono text-[11px] font-bold text-emerald-400 hover:bg-emerald-500/20"
                        >
                          <ExternalLink className="h-3 w-3" />
                          View in CRM
                        </a>
                      )}
                      {(entry.status === 'ready' || entry.status === 'synced') && (
                        <button
                          onClick={() => setEntry(entry.id, { expanded: !entry.expanded })}
                          className="rounded-lg border border-border px-2 py-1.5 text-muted-foreground hover:text-foreground"
                        >
                          <ChevronDown className={cn('h-4 w-4 transition-transform', entry.expanded && 'rotate-180')} />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Expanded parsed data */}
                  {entry.expanded && entry.parsed && (
                    <div className="border-t border-border bg-card-foreground/3 px-4 py-4">
                      <div className="mb-3 flex items-center gap-2">
                        <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-amber-400">
                          AI Extracted — Review before syncing
                        </span>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        {([
                          { key: 'firstName', label: 'First Name' },
                          { key: 'lastName', label: 'Last Name' },
                          { key: 'company', label: 'Company' },
                          { key: 'title', label: 'Title' },
                          { key: 'email', label: 'Email' },
                          { key: 'phone', label: 'Phone' },
                        ] as { key: keyof ParsedContact; label: string }[]).map(({ key, label }) => (
                          <div key={key}>
                            <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{label}</label>
                            <input
                              type="text"
                              value={String((entry.edits[key] ?? entry.parsed![key]) || '')}
                              onChange={(e) => setEntry(entry.id, { edits: { ...entry.edits, [key]: e.target.value } })}
                              className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                            />
                          </div>
                        ))}
                        <div>
                          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Stage</label>
                          <select
                            value={String(entry.edits.stage ?? entry.parsed.stage ?? 'prospect')}
                            onChange={(e) => setEntry(entry.id, { edits: { ...entry.edits, stage: e.target.value } })}
                            className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                          >
                            {['prospect', 'qualified', 'proposal', 'negotiation', 'closed_won', 'closed_lost'].map((s) => (
                              <option key={s} value={s}>{s.replace('_', ' ')}</option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">CMMC Posture</label>
                          <select
                            value={String(entry.edits.cmmcPosture ?? entry.parsed.cmmcPosture ?? 'none')}
                            onChange={(e) => setEntry(entry.id, { edits: { ...entry.edits, cmmcPosture: e.target.value } })}
                            className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                          >
                            {['none', 'l1', 'l2', 'l3'].map((p) => (
                              <option key={p} value={p}>{p === 'none' ? 'None' : `CMMC ${p.toUpperCase()}`}</option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* Notes */}
                      <div className="mt-3">
                        <label className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">Notes (sent to CRM)</label>
                        <textarea
                          rows={3}
                          value={String(entry.edits.notes ?? entry.parsed.notes ?? '')}
                          onChange={(e) => setEntry(entry.id, { edits: { ...entry.edits, notes: e.target.value } })}
                          className="mt-1 w-full rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-foreground focus:border-primary focus:outline-none"
                        />
                      </div>

                      {/* Detected extras */}
                      {(entry.parsed.complianceFrameworks?.length || entry.parsed.cuiCategories?.length || entry.parsed.products?.length) ? (
                        <div className="mt-3 grid gap-2 sm:grid-cols-3">
                          {entry.parsed.complianceFrameworks?.length ? (
                            <div>
                              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mb-1">Frameworks</div>
                              <div className="flex flex-wrap gap-1">
                                {entry.parsed.complianceFrameworks.map((f) => (
                                  <span key={f} className="rounded bg-cyan-500/15 px-1.5 py-0.5 font-mono text-[9px] text-cyan-400">{f}</span>
                                ))}
                              </div>
                            </div>
                          ) : null}
                          {entry.parsed.cuiCategories?.length ? (
                            <div>
                              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mb-1">CUI Categories</div>
                              <div className="flex flex-wrap gap-1">
                                {entry.parsed.cuiCategories.map((c) => (
                                  <span key={c} className="rounded bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] text-amber-400">{c}</span>
                                ))}
                              </div>
                            </div>
                          ) : null}
                          {entry.parsed.products?.length ? (
                            <div>
                              <div className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground mb-1">GP Products</div>
                              <div className="flex flex-wrap gap-1">
                                {entry.parsed.products.map((p) => (
                                  <span key={p} className="rounded bg-primary/15 px-1.5 py-0.5 font-mono text-[9px] text-primary">{p}</span>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      {/* Sync button (repeated in expanded) */}
                      {entry.status === 'ready' && (
                        <div className="mt-4 flex justify-end">
                          <button
                            onClick={() => syncToCrm(entry.id)}
                            className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-mono text-xs font-bold text-primary-foreground hover:bg-primary/90"
                          >
                            <Send className="h-3.5 w-3.5" />
                            Sync to Guardian CRM
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Empty state */}
          {uploads.length === 0 && (
            <div className="rounded-xl border border-card-border bg-card px-8 py-10 text-center">
              <FileText className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
              <div className="font-semibold text-muted-foreground">No documents in queue</div>
              <div className="mt-1 text-sm text-muted-foreground/60">
                Drop files above — each document is AI-parsed to extract a complete CRM contact record.
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Roster Tab ────────────────────────────────────────────────────────── */}
      {activeTab === 'roster' && (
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
      )}

    </div>
  );
}
