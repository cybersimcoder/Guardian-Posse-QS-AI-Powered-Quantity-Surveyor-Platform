/**
 * Project Intelligence Hub — FAM-FPI (GP-#2975–#2984)
 *
 * Upload past project schedules (P6 XER · MSP XML · Excel/CSV · PDF),
 * build a Pattern Library from historical performance data, and run
 * AI-powered recommendations to baseline the next nuclear or construction project.
 */

import { useState, useRef, useCallback, useEffect } from 'react';
import { BackupWarnings } from '@/components/fpe/backup-warnings';
import { Link } from 'wouter';
import {
  Upload, BrainCircuit, Trash2, CheckCircle, XCircle, ChevronDown,
  ChevronUp, Loader2, FileSpreadsheet, FileText, Layers,
  TrendingUp, TrendingDown, AlertTriangle, BarChart3, Target,
  BookOpen, Lightbulb, ArrowRight, DollarSign,
} from 'lucide-react';
import { PageHeader } from '@/components/fpe/shell';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

// ─── types ────────────────────────────────────────────────────────────────────

interface ProjectPattern {
  project_name:                string;
  total_activities:            number;
  total_planned_duration_days: number;
  total_actual_duration_days:  number | null;
  total_planned_cost:          number;
  total_actual_cost:           number | null;
  avg_duration_variance_pct:   number | null;
  avg_cost_variance_pct:       number | null;
  spi:                         number | null;
  cpi:                         number | null;
}

interface IntelligenceUpload {
  id:            number;
  filename:      string;
  source_format: string;
  project_type:  string;
  project_name:  string | null;
  pattern_json:  ProjectPattern;
  created_at:    string;
}

interface RiskFactor {
  risk:                 string;
  likelihood:           'Low' | 'Medium' | 'High';
  schedule_impact_days: number;
  cost_impact_pct:      number;
  mitigation:           string;
}

interface WbsPhase {
  phase:        string;
  description:  string;
  duration_pct: number;
  budget_pct:   number;
  key_risks:    string;
}

interface Recommendation {
  recommended_duration_days: { p10: number; p50: number; p80: number; p90: number };
  recommended_budget:        { p10: number; p50: number; p80: number; p90: number };
  suggested_wbs:             WbsPhase[];
  risk_factors:              RiskFactor[];
  lessons_learned:           string[];
  schedule_confidence:       number;
  cost_confidence:           number;
  analysis_notes:            string;
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function getApiBase() {
  if (typeof window === 'undefined') return '/api';
  return `${window.location.origin}/api`;
}

function getAuthHeaders(): Record<string, string> {
  try {
    const token = window.localStorage.getItem('gp_token');
    return token ? { Authorization: `Bearer ${token}` } : {};
  } catch {
    return {};
  }
}

async function readApiJson<T>(response: Response): Promise<T> {
  const contentType = response.headers.get('content-type') ?? '';
  if (!contentType.toLowerCase().includes('application/json')) {
    throw new Error(
      `Project Intelligence API returned ${response.status} instead of JSON.`,
    );
  }

  const data = await response.json() as T & { error?: string };
  if (!response.ok) {
    throw new Error(data.error ?? `Project Intelligence API request failed (${response.status}).`);
  }

  return data;
}

function fmtDays(d: number | null | undefined) {
  if (d == null) return '—';
  if (d >= 365) return `${(d / 365).toFixed(1)} yr`;
  if (d >= 30)  return `${(d / 30).toFixed(0)} mo`;
  return `${Math.round(d)} d`;
}

function fmtCurrency(n: number | null | undefined) {
  if (n == null || n === 0) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000)     return `$${(n / 1_000).toFixed(0)}K`;
  return `$${Math.round(n)}`;
}

function fmtVariance(pct: number | null) {
  if (pct == null) return <span className="text-muted-foreground">—</span>;
  const over = pct > 0;
  return (
    <span className={cn('flex items-center gap-1 font-mono text-xs font-semibold', over ? 'text-red-400' : 'text-emerald-400')}>
      {over ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {over ? '+' : ''}{pct.toFixed(1)}%
    </span>
  );
}

function fmtIndex(v: number | null) {
  if (v == null) return <span className="text-muted-foreground">—</span>;
  const good = v >= 1;
  return <span className={cn('font-mono text-xs font-bold', good ? 'text-emerald-400' : 'text-red-400')}>{v.toFixed(2)}</span>;
}

function likelihoodColor(l: string) {
  if (l === 'High')   return 'bg-red-900/40 text-red-300 border-red-800/40';
  if (l === 'Medium') return 'bg-amber-900/40 text-amber-300 border-amber-800/40';
  return                     'bg-emerald-900/40 text-emerald-300 border-emerald-800/40';
}

function formatBadge(fmt: string) {
  const map: Record<string, string> = {
    p6_xer:    'P6 XER',
    cobra_backup: 'Cobra cost/EVM',
    msp_xml:   'MSP XML',
    excel_csv: 'Excel/CSV',
    pdf:       'PDF',
  };
  return map[fmt] ?? fmt.toUpperCase();
}

function FormatIcon({ fmt }: { fmt: string }) {
  if (fmt === 'p6_xer' || fmt === 'msp_xml') return <FileSpreadsheet className="h-4 w-4 text-blue-400" />;
  if (fmt === 'pdf')                          return <FileText className="h-4 w-4 text-orange-400" />;
  return <FileSpreadsheet className="h-4 w-4 text-emerald-400" />;
}

function timeAgo(iso: string) {
  const d = Date.now() - new Date(iso).getTime();
  if (d < 3_600_000)  return `${Math.round(d / 60_000)}m ago`;
  if (d < 86_400_000) return `${Math.round(d / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

// ─── DropZone ─────────────────────────────────────────────────────────────────

function DropZone({ onFiles, uploading }: { onFiles: (files: FileList) => void; uploading: boolean }) {
  const [drag, setDrag] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files); }}
      onClick={() => !uploading && ref.current?.click()}
      className={cn(
        'flex cursor-pointer flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed py-10 transition-all select-none',
        drag   ? 'border-primary bg-primary/5'
               : 'border-border hover:border-primary/50 hover:bg-muted/30',
        uploading && 'cursor-not-allowed opacity-60',
      )}
    >
      {uploading
        ? <Loader2 className="h-8 w-8 animate-spin text-primary" />
        : <Upload className={cn('h-8 w-8', drag ? 'text-primary' : 'text-muted-foreground')} />}
      <div className="text-center">
        <p className="text-sm font-medium text-foreground">
          {uploading ? 'Parsing schedule…' : 'Drop a schedule file here, or click to browse'}
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          P6 XER · MSP XML · Excel / CSV · Cobra .bkcp/.bak · PDF scans — nuclear & construction schedules
        </p>
      </div>
      <input
        ref={ref} type="file" className="hidden" multiple
        accept=".xer,.xml,.mpp,.csv,.xlsx,.xls,.bkcp,.bak,.pdf,.jpg,.jpeg,.png,.webp"
        onChange={e => { if (e.target.files?.length) onFiles(e.target.files); }}
      />
    </div>
  );
}

// ─── PatternCard ──────────────────────────────────────────────────────────────

function PatternCard({
  upload, selected, onSelect, onDelete, deleting,
}: {
  upload:   IntelligenceUpload;
  selected: boolean;
  onSelect: () => void;
  onDelete: () => void;
  deleting: boolean;
}) {
  const p = upload.pattern_json;
  return (
    <div
      onClick={onSelect}
      className={cn(
        'cursor-pointer rounded-xl border p-4 transition-all',
        selected ? 'border-primary bg-primary/5' : 'border-border bg-card hover:border-primary/40',
      )}
    >
      <BackupWarnings pattern={p} />
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <FormatIcon fmt={upload.source_format} />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground truncate">
              {p.project_name ?? upload.project_name ?? upload.filename}
            </p>
            <p className="text-xs text-muted-foreground">
              {formatBadge(upload.source_format)} · {timeAgo(upload.created_at)}
            </p>
          </div>
        </div>
        <button
          onClick={e => { e.stopPropagation(); onDelete(); }}
          disabled={deleting}
          className="shrink-0 rounded p-1 text-muted-foreground hover:text-red-400 transition-colors"
        >
          {deleting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {[
          ['Activities', p.total_activities],
          ['Planned',    fmtDays(p.total_planned_duration_days)],
          ['Budget',     fmtCurrency(p.total_planned_cost)],
          ['SPI',        null],
        ].map(([label], i) => (
          <div key={i} className="rounded-lg border border-border bg-background/40 px-2.5 py-1.5">
            <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</div>
            <div className="mt-0.5 text-sm font-semibold text-foreground">
              {i === 0 ? p.total_activities
               : i === 1 ? fmtDays(p.total_planned_duration_days)
               : i === 2 ? fmtCurrency(p.total_planned_cost)
               : fmtIndex(p.spi)}
            </div>
          </div>
        ))}
      </div>

      {(p.avg_duration_variance_pct != null || p.cpi != null) && (
        <div className="mt-2 flex items-center gap-4 text-xs text-muted-foreground">
          {p.avg_duration_variance_pct != null && (
            <span className="flex items-center gap-1">Sched var: {fmtVariance(p.avg_duration_variance_pct)}</span>
          )}
          {p.cpi != null && (
            <span className="flex items-center gap-1">CPI: {fmtIndex(p.cpi)}</span>
          )}
        </div>
      )}
    </div>
  );
}

// ─── RecommendPanel ───────────────────────────────────────────────────────────

function RecommendPanel({
  uploads, onRecommend, loading, result, basedOn,
}: {
  uploads:     IntelligenceUpload[];
  onRecommend: (desc: string, type: string, value: string, ids: number[]) => void;
  loading:     boolean;
  result:      Recommendation | null;
  basedOn:     number;
}) {
  const [desc,    setDesc]    = useState('');
  const [type,    setType]    = useState('nuclear_construction');
  const [value,   setValue]   = useState('');
  const [selIds,  setSelIds]  = useState<number[]>([]);
  const [showWbs, setShowWbs] = useState(true);
  const [showRisk, setShowRisk] = useState(true);

  const toggleId = (id: number) =>
    setSelIds(s => s.includes(id) ? s.filter(x => x !== id) : [...s, id]);

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BrainCircuit className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold text-foreground">New Project Description</span>
        </div>

        <div>
          <label className="mb-1 block text-xs text-muted-foreground">Project description *</label>
          <textarea
            value={desc} onChange={e => setDesc(e.target.value)} rows={3}
            placeholder="e.g. Nuclear facility D&D — Building 5 reactor building, approximately 120,000 sq ft, MARSSIM Class 3 release..."
            className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary resize-none"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Project type</label>
            <select
              value={type} onChange={e => setType(e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            >
              <option value="nuclear_construction">Nuclear D&D / Construction</option>
              <option value="nuclear_decommissioning">Nuclear Decommissioning Only</option>
              <option value="construction">Construction / Civil</option>
              <option value="doe_facility">DOE Facility Project</option>
              <option value="environmental_remediation">Environmental Remediation</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Estimated project value (optional)</label>
            <input
              value={value} onChange={e => setValue(e.target.value)} type="number"
              placeholder="e.g. 12000000"
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary"
            />
          </div>
        </div>

        {uploads.length > 1 && (
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Use specific patterns (leave empty = use all {uploads.length})
            </label>
            <div className="flex flex-wrap gap-2">
              {uploads.map(u => (
                <button
                  key={u.id}
                  onClick={() => toggleId(u.id)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs font-medium transition-colors',
                    selIds.includes(u.id)
                      ? 'border-primary bg-primary/10 text-primary'
                      : 'border-border text-muted-foreground hover:border-primary/50',
                  )}
                >
                  {u.pattern_json?.project_name ?? u.filename}
                </button>
              ))}
            </div>
          </div>
        )}

        <Button
          onClick={() => onRecommend(desc, type, value, selIds)}
          disabled={loading || !desc.trim() || uploads.length === 0}
          className="w-full sm:w-auto"
        >
          {loading
            ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Analysing {uploads.length} project{uploads.length !== 1 ? 's' : ''}…</>
            : <><BrainCircuit className="mr-2 h-4 w-4" /> Generate Recommendation</>}
        </Button>

        {uploads.length === 0 && (
          <p className="text-xs text-amber-400">↑ Upload at least one past project schedule above first.</p>
        )}
      </div>

      {result && (
        <div className="space-y-5">
          {/* header */}
          <div className="flex items-center gap-2">
            <CheckCircle className="h-5 w-5 text-emerald-400" />
            <span className="text-sm font-bold text-foreground">
              Recommendation — based on {basedOn} past project{basedOn !== 1 ? 's' : ''}
            </span>
          </div>

          {/* probabilistic estimates */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {/* duration */}
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2">
                <Target className="h-4 w-4 text-primary" />
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Schedule (days)</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {Math.round(result.schedule_confidence * 100)}% confidence
                </span>
              </div>
              <div className="space-y-2">
                {(['p10','p50','p80','p90'] as const).map(k => (
                  <div key={k} className="flex items-center justify-between">
                    <span className="font-mono text-xs text-muted-foreground uppercase">{k}</span>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 rounded-full bg-primary/20 w-24 sm:w-32">
                        <div
                          className="h-1.5 rounded-full bg-primary"
                          style={{ width: `${(result.recommended_duration_days[k] / result.recommended_duration_days.p90) * 100}%` }}
                        />
                      </div>
                      <span className="w-14 text-right font-mono text-sm font-bold text-foreground">
                        {fmtDays(result.recommended_duration_days[k])}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
            {/* cost */}
            <div className="rounded-xl border border-border bg-card p-4">
              <div className="mb-3 flex items-center gap-2">
                <DollarSign className="h-4 w-4 text-amber-400" />
                <span className="text-xs font-bold uppercase tracking-wide text-muted-foreground">Budget</span>
                <span className="ml-auto text-xs text-muted-foreground">
                  {Math.round(result.cost_confidence * 100)}% confidence
                </span>
              </div>
              <div className="space-y-2">
                {(['p10','p50','p80','p90'] as const).map(k => (
                  <div key={k} className="flex items-center justify-between">
                    <span className="font-mono text-xs text-muted-foreground uppercase">{k}</span>
                    <div className="flex items-center gap-3">
                      <div className="h-1.5 rounded-full bg-amber-500/20 w-24 sm:w-32">
                        <div
                          className="h-1.5 rounded-full bg-amber-500"
                          style={{ width: `${(result.recommended_budget[k] / result.recommended_budget.p90) * 100}%` }}
                        />
                      </div>
                      <span className="w-20 text-right font-mono text-sm font-bold text-foreground">
                        {fmtCurrency(result.recommended_budget[k])}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* suggested WBS */}
          {result.suggested_wbs?.length > 0 && (
            <div className="rounded-xl border border-border bg-card">
              <button
                onClick={() => setShowWbs(v => !v)}
                className="flex w-full items-center justify-between px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-blue-400" />
                  <span className="text-sm font-bold text-foreground">Suggested WBS ({result.suggested_wbs.length} phases)</span>
                </div>
                {showWbs ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
              </button>
              {showWbs && (
                <div className="border-t border-border divide-y divide-border/50">
                  {result.suggested_wbs.map((w, i) => (
                    <div key={i} className="grid grid-cols-12 gap-4 px-4 py-3">
                      <div className="col-span-5">
                        <p className="text-sm font-semibold text-foreground">{w.phase}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{w.description}</p>
                      </div>
                      <div className="col-span-2 text-center">
                        <div className="text-xs text-muted-foreground">Schedule</div>
                        <div className="font-mono text-sm font-bold text-primary">{w.duration_pct}%</div>
                      </div>
                      <div className="col-span-2 text-center">
                        <div className="text-xs text-muted-foreground">Budget</div>
                        <div className="font-mono text-sm font-bold text-amber-400">{w.budget_pct}%</div>
                      </div>
                      <div className="col-span-3 text-xs text-muted-foreground">{w.key_risks}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* risk factors */}
          {result.risk_factors?.length > 0 && (
            <div className="rounded-xl border border-border bg-card">
              <button
                onClick={() => setShowRisk(v => !v)}
                className="flex w-full items-center justify-between px-4 py-3"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-amber-400" />
                  <span className="text-sm font-bold text-foreground">Risk Factors ({result.risk_factors.length})</span>
                </div>
                {showRisk ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
              </button>
              {showRisk && (
                <div className="border-t border-border divide-y divide-border/50">
                  {result.risk_factors.map((r, i) => (
                    <div key={i} className="px-4 py-3 space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-semibold text-foreground">{r.risk}</span>
                        <span className={cn('rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase', likelihoodColor(r.likelihood))}>
                          {r.likelihood}
                        </span>
                        {r.schedule_impact_days > 0 && (
                          <span className="text-xs text-muted-foreground">+{r.schedule_impact_days}d</span>
                        )}
                        {r.cost_impact_pct > 0 && (
                          <span className="text-xs text-muted-foreground">+{r.cost_impact_pct}% cost</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">{r.mitigation}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* lessons learned */}
          {result.lessons_learned?.length > 0 && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-2">
              <div className="flex items-center gap-2">
                <BookOpen className="h-4 w-4 text-violet-400" />
                <span className="text-sm font-bold text-foreground">Lessons Learned</span>
              </div>
              <ul className="space-y-1">
                {result.lessons_learned.map((l, i) => (
                  <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                    <Lightbulb className="h-3.5 w-3.5 mt-0.5 shrink-0 text-amber-400" />
                    {l}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* analysis notes */}
          {result.analysis_notes && (
            <div className="rounded-lg border border-border bg-muted/20 px-4 py-3 text-xs text-muted-foreground italic">
              {result.analysis_notes}
            </div>
          )}

          {/* CTA to create project */}
          <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-foreground">Ready to build this into a live project?</p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Opens the project creator pre-filled with the P50 baseline ({fmtDays(result.recommended_duration_days.p50)} · {fmtCurrency(result.recommended_budget.p50)}).
              </p>
            </div>
            <Link href={`/projects?from_intel=1&p50_days=${result.recommended_duration_days.p50}&p50_budget=${result.recommended_budget.p50}&wbs_phases=${result.suggested_wbs.length}`}>
              <Button size="sm" variant="outline">
                <ArrowRight className="mr-2 h-4 w-4" /> New Project
              </Button>
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── main page ────────────────────────────────────────────────────────────────

export default function ProjectIntelligence() {
  const { toast } = useToast();
  const BASE = getApiBase();

  const [uploads,    setUploads]    = useState<IntelligenceUpload[]>([]);
  const [loadingUpl, setLoadingUpl] = useState(true);
  const [uploading,  setUploading]  = useState(false);
  const [deleting,   setDeleting]   = useState<Record<number, boolean>>({});
  const [selected,   setSelected]   = useState<IntelligenceUpload | null>(null);

  const [recommending, setRecommending] = useState(false);
  const [recommendation, setRecommendation] = useState<Recommendation | null>(null);
  const [basedOn,      setBasedOn]      = useState(0);

  const [activeTab, setActiveTab] = useState<'library' | 'recommend'>('library');

  const loadUploads = useCallback(async () => {
    setLoadingUpl(true);
    try {
      const r = await fetch(`${BASE}/fpe/intelligence/uploads`, {
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      const d = await readApiJson<{ ok: boolean; uploads?: IntelligenceUpload[] }>(r);
      if (d.ok) setUploads(d.uploads ?? []);
    } catch (err) {
      toast({
        title: 'Pattern library unavailable',
        description: err instanceof Error ? err.message : 'Unable to load project patterns.',
        variant: 'destructive',
      });
    } finally { setLoadingUpl(false); }
  }, [BASE, toast]);

  useEffect(() => { loadUploads(); }, [loadUploads]);

  async function handleFiles(files: FileList) {
    setUploading(true);
    for (const file of Array.from(files)) {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('project_type', 'nuclear_construction');
      try {
        const r = await fetch(`${BASE}/fpe/intelligence/upload`, {
          method: 'POST', credentials: 'include', headers: getAuthHeaders(), body: fd,
        });
        const d = await readApiJson<{
          ok: boolean;
          upload: IntelligenceUpload;
          pattern?: ProjectPattern;
          error?: string;
        }>(r);
        if (d.ok) {
          setUploads(u => [d.upload, ...u]);
          toast({ title: `Parsed: ${d.upload.project_name ?? file.name}`, description: `${d.pattern?.total_activities ?? '?'} activities extracted` });
        } else {
          toast({ title: 'Parse failed', description: d.error ?? 'Unknown error', variant: 'destructive' });
        }
      } catch (err) {
        toast({ title: 'Upload error', description: String(err), variant: 'destructive' });
      }
    }
    setUploading(false);
  }

  async function deleteUpload(id: number) {
    setDeleting(d => ({ ...d, [id]: true }));
    try {
      const response = await fetch(`${BASE}/fpe/intelligence/uploads/${id}`, {
        method: 'DELETE',
        credentials: 'include',
        headers: getAuthHeaders(),
      });
      await readApiJson<{ ok: boolean; error?: string }>(response);
      setUploads(u => u.filter(x => x.id !== id));
      if (selected?.id === id) setSelected(null);
    } catch (err) {
      toast({
        title: 'Delete failed',
        description: err instanceof Error ? err.message : 'Unable to delete this project pattern.',
        variant: 'destructive',
      });
    } finally { setDeleting(d => ({ ...d, [id]: false })); }
  }

  async function handleRecommend(desc: string, type: string, value: string, ids: number[]) {
    setRecommending(true); setRecommendation(null);
    try {
      const r = await fetch(`${BASE}/fpe/intelligence/recommend`, {
        method: 'POST', credentials: 'include',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          project_description: desc,
          project_type:        type,
          project_value:       value ? Number(value) : undefined,
          upload_ids:          ids.length ? ids : undefined,
        }),
      });
      const d = await readApiJson<{
        ok: boolean;
        recommendation: Recommendation;
        based_on: number;
        error?: string;
      }>(r);
      if (d.ok) {
        setRecommendation(d.recommendation as Recommendation);
        setBasedOn(d.based_on as number);
        setActiveTab('recommend');
      } else {
        toast({ title: 'Recommendation failed', description: d.error, variant: 'destructive' });
      }
    } catch (err) {
      toast({ title: 'Error', description: String(err), variant: 'destructive' });
    } finally { setRecommending(false); }
  }

  const selectedPattern = selected?.pattern_json;

  return (
    <div className="flex-1 overflow-y-auto pb-16">
      <PageHeader
        eyebrow="FPE // INTELLIGENCE"
        title="Project Intelligence Hub"
        description="Upload past project schedules to build a pattern library — AI recommends a probabilistic baseline for your next nuclear or construction project."
        actions={
          <div className="flex items-center gap-2">
            <span className="rounded-sm bg-primary/15 px-2 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-primary">
              {uploads.length} pattern{uploads.length !== 1 ? 's' : ''}
            </span>
            <Button variant="outline" size="sm" onClick={loadUploads} disabled={loadingUpl}>
              {loadingUpl ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Refresh'}
            </Button>
          </div>
        }
      />

      <div className="px-4 py-6 md:px-8 space-y-6">

        {/* upload zone */}
        <DropZone onFiles={handleFiles} uploading={uploading} />

        {/* tabs */}
        <div className="flex gap-1 border-b border-border">
          {(['library', 'recommend'] as const).map(t => (
            <button
              key={t}
              onClick={() => setActiveTab(t)}
              className={cn(
                'px-4 py-2 text-sm font-medium transition-colors border-b-2 -mb-px',
                activeTab === t
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              {t === 'library'
                ? <span className="flex items-center gap-2"><BarChart3 className="h-3.5 w-3.5" /> Pattern Library</span>
                : <span className="flex items-center gap-2"><BrainCircuit className="h-3.5 w-3.5" /> AI Recommendation{recommendation && ' ✓'}</span>}
            </button>
          ))}
        </div>

        {/* Pattern Library tab */}
        {activeTab === 'library' && (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            {/* left: upload cards */}
            <div className="space-y-3">
              {loadingUpl ? (
                <div className="flex items-center gap-2 text-sm text-muted-foreground py-4">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading patterns…
                </div>
              ) : uploads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border py-12 text-center">
                  <FileText className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">No patterns yet</p>
                  <p className="text-xs text-muted-foreground/60 mt-1">Drop a P6 XER, MSP XML, Excel/CSV, Cobra backup, or PDF above</p>
                </div>
              ) : (
                uploads.map(u => (
                  <PatternCard
                    key={u.id} upload={u}
                    selected={selected?.id === u.id}
                    onSelect={() => setSelected(u.id === selected?.id ? null : u)}
                    onDelete={() => deleteUpload(u.id)}
                    deleting={!!deleting[u.id]}
                  />
                ))
              )}
            </div>

            {/* right: detail panel */}
            <div>
              {selectedPattern ? (
                <div className="rounded-xl border border-border bg-card p-5 space-y-4 sticky top-20">
                  <h3 className="text-sm font-bold text-foreground">{selectedPattern.project_name}</h3>
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      ['Activities',     selectedPattern.total_activities],
                      ['Planned days',   fmtDays(selectedPattern.total_planned_duration_days)],
                      ['Planned cost',   fmtCurrency(selectedPattern.total_planned_cost)],
                      ['Actual days',    fmtDays(selectedPattern.total_actual_duration_days)],
                      ['Actual cost',    fmtCurrency(selectedPattern.total_actual_cost)],
                      ['SPI',            null],
                      ['CPI',            null],
                      ['Sched var',      null],
                    ].map(([label], i) => (
                      <div key={i} className="rounded-lg border border-border bg-background/40 px-3 py-2">
                        <div className="text-[10px] text-muted-foreground uppercase tracking-wide">{label}</div>
                        <div className="mt-1 text-sm font-semibold text-foreground">
                          {i === 0 ? selectedPattern.total_activities
                           : i === 1 ? fmtDays(selectedPattern.total_planned_duration_days)
                           : i === 2 ? fmtCurrency(selectedPattern.total_planned_cost)
                           : i === 3 ? fmtDays(selectedPattern.total_actual_duration_days)
                           : i === 4 ? fmtCurrency(selectedPattern.total_actual_cost)
                           : i === 5 ? fmtIndex(selectedPattern.spi)
                           : i === 6 ? fmtIndex(selectedPattern.cpi)
                           : fmtVariance(selectedPattern.avg_duration_variance_pct)}
                        </div>
                      </div>
                    ))}
                  </div>
                  <Button
                    size="sm" className="w-full"
                    onClick={() => setActiveTab('recommend')}
                  >
                    <BrainCircuit className="mr-2 h-4 w-4" /> Use in Recommendation
                  </Button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-border py-12 text-center">
                  <BarChart3 className="mx-auto mb-3 h-8 w-8 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">Select a pattern to see details</p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Recommendation tab */}
        {activeTab === 'recommend' && (
          <RecommendPanel
            uploads={uploads}
            onRecommend={handleRecommend}
            loading={recommending}
            result={recommendation}
            basedOn={basedOn}
          />
        )}

        {/* invention register */}
        <div className="rounded-xl border border-border bg-card p-5">
          <h3 className="mb-3 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            FAM-FPI — Forward Plan Intelligence Hub
          </h3>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-xs text-muted-foreground">
            {[
              ['GP-#2975', 'FPIA', 'Multi-format schedule ingest (P6 XER · MSP XML · Excel · PDF)'],
              ['GP-#2976', 'FPIB', 'P6 XER tab-delimited parser — TASK/TASKRSRC/PROJECT tables'],
              ['GP-#2977', 'FPIC', 'MSP XML parser — ISO 8601 duration + cost extraction'],
              ['GP-#2978', 'FPID', 'CSV column-detection parser with header auto-mapping'],
              ['GP-#2979', 'FPIE', 'PDF vision extraction via GPT-4o for scanned schedules'],
              ['GP-#2980', 'FPIF', 'ProjectPattern canonical model — SPI/CPI/variance normalization'],
              ['GP-#2981', 'FPIG', 'AI recommendation engine — probabilistic P10/P50/P80/P90 baseline'],
              ['GP-#2982', 'FPIH', 'WBS phase decomposition with duration + budget percentage split'],
              ['GP-#2983', 'FPII', 'Risk factor register with schedule/cost impact and mitigation'],
              ['GP-#2984', 'FPIJ', 'Pattern Library UI with detail panel and lessons-learned synthesis'],
            ].map(([gp, code, desc]) => (
              <div key={String(gp)} className="flex items-start gap-2">
                <span className="font-mono text-primary shrink-0">{code}</span>
                <span>{desc}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
