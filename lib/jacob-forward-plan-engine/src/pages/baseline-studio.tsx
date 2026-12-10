import { useState, useRef, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Upload, FileSpreadsheet, Trash2, ChevronRight, Zap, MessageSquare,
  AlertTriangle, RefreshCw, CheckCircle2, Clock, DollarSign, TrendingUp,
  TrendingDown, Activity, Shield, BarChart3, Lightbulb, BookOpen, X,
  Calendar, FileText, Edit2, Save, Eye, Cpu, BrainCircuit, Flag,
  MapPin, Database,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useGetBsBaselines, useBsUpload, useGetBsBaseline,
  useBsGenerate, useBsAsk, useBsGenerateRisks, useBsDeleteBaseline,
  useBsGenerateSchedule, useBsIndexCorpus,
  useGetBsDocument, useBsUpdateDocument, useBsDeleteDocument,
  useGetAiConfig,
} from '@/lib/api';

// ─── types ────────────────────────────────────────────────────────────────────

type BsBaseline = {
  id: number;
  filename: string;
  project_name: string | null;
  project_type: string;
  source_fmt: string;
  created_at: string;
  corpus_indexed: boolean;
  total_activities: number;
  total_planned_cost: string | null;
  total_actual_cost: string | null;
  spi: string | null;
  cpi: string | null;
  avg_schedule_overrun_pct: string | null;
  avg_cost_overrun_pct: string | null;
  total_planned_duration_days: string | null;
  total_actual_duration_days: string | null;
  generated_id: number | null;
  risk_id: number | null;
  document_count: string;
};

type DocStub = {
  id: number;
  doc_type: string;
  title: string;
  user_notes: string;
  created_at: string;
  updated_at: string;
};

type GeneratedActivity = {
  sequence: number;
  name: string;
  wbs: string;
  recommended_duration_days: number;
  recommended_cost: number;
  historical_planned_duration_days: number;
  historical_actual_duration_days: number | null;
  historical_planned_cost: number;
  historical_actual_cost: number | null;
  duration_adj_pct: number;
  cost_adj_pct: number;
  adjustment_reason: string;
  confidence: number;
  risk_flag: 'low' | 'medium' | 'high';
};

type ScheduleActivity = {
  id: string;
  name: string;
  wbs: string;
  phase_id: string;
  predecessors: string[];
  start_date: string;
  end_date: string;
  duration_days: number;
  resource_type: string;
  cost_budget: number;
  is_critical: boolean;
  float_days: number;
  lessons_applied: string;
};

type SchedulePhase = {
  phase_id: string;
  phase_name: string;
  start_date: string;
  end_date: string;
  duration_days: number;
  budget: number;
  activity_count: number;
};

type ScheduleMilestone = {
  name: string;
  date: string;
  description: string;
  is_critical: boolean;
};

type ScheduleResult = {
  schedule_name: string;
  project_type: string;
  project_start_date: string;
  project_end_date: string;
  total_duration_days: number;
  total_budget: number;
  critical_path_length_days: number;
  schedule_confidence: number;
  phases: SchedulePhase[];
  activities: ScheduleActivity[];
  milestones: ScheduleMilestone[];
  lessons_incorporated: string[];
  schedule_notes: string;
};

type Risk = {
  risk_id: string;
  category: string;
  title: string;
  description: string;
  probability: 'Low' | 'Medium' | 'High';
  impact_schedule_days: number;
  impact_cost_pct: number;
  early_warning_signs: string[];
  mitigation: string;
  contingency: string;
  historical_evidence: string;
};

type QaEntry = {
  id: number;
  question: string;
  answer_json: {
    answer: string;
    evidence: string[];
    confidence: number;
    recommended_actions: string[];
  };
  created_at: string;
};

// ─── helpers ─────────────────────────────────────────────────────────────────

function fmt$(n: number | string | null | undefined): string {
  if (n == null) return '—';
  const num = typeof n === 'string' ? parseFloat(n) : n;
  if (isNaN(num)) return '—';
  if (num >= 1_000_000) return `$${(num / 1_000_000).toFixed(1)}M`;
  if (num >= 1_000) return `$${(num / 1_000).toFixed(0)}K`;
  return `$${num.toFixed(0)}`;
}

function fmtPct(n: number | string | null | undefined, signed = true): string {
  if (n == null) return '—';
  const num = typeof n === 'string' ? parseFloat(n) : n;
  if (isNaN(num)) return '—';
  return `${signed && num > 0 ? '+' : ''}${num.toFixed(1)}%`;
}

function fmtDays(n: number | string | null | undefined): string {
  if (n == null) return '—';
  const num = typeof n === 'string' ? parseFloat(n) : n;
  if (isNaN(num)) return '—';
  return `${Math.round(num)}d`;
}

function spiColor(spi: string | null): string {
  if (!spi) return 'text-muted-foreground';
  const n = parseFloat(spi);
  if (n >= 0.95) return 'text-emerald-400';
  if (n >= 0.80) return 'text-amber-400';
  return 'text-red-400';
}

function probColor(p: string): string {
  if (p === 'High')   return 'bg-red-500/15 text-red-400 border-red-500/30';
  if (p === 'Medium') return 'bg-amber-500/15 text-amber-400 border-amber-500/30';
  return 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30';
}

function adjColor(pct: number): string {
  if (pct > 15)  return 'text-red-400';
  if (pct > 0)   return 'text-amber-400';
  if (pct < -5)  return 'text-emerald-400';
  return 'text-muted-foreground';
}

function riskFlagDot(flag: 'low' | 'medium' | 'high'): string {
  if (flag === 'high')   return 'bg-red-500';
  if (flag === 'medium') return 'bg-amber-500';
  return 'bg-emerald-500';
}

function docTypeIcon(t: string): React.ElementType {
  if (t === 'schedule')           return Calendar;
  if (t === 'risk_register')      return Shield;
  if (t === 'generated_baseline') return Activity;
  return FileText;
}

function docTypeBadge(t: string): string {
  if (t === 'schedule')           return 'bg-blue-500/15 text-blue-400';
  if (t === 'risk_register')      return 'bg-amber-500/15 text-amber-400';
  if (t === 'generated_baseline') return 'bg-violet-500/15 text-violet-400';
  return 'bg-muted/30 text-muted-foreground';
}

function docTypeLabel(t: string): string {
  if (t === 'schedule')           return 'Schedule';
  if (t === 'risk_register')      return 'Risk Register';
  if (t === 'generated_baseline') return 'Baseline';
  return t;
}

// ─── AI mode badge ────────────────────────────────────────────────────────────

function AiModeBadge() {
  const { data } = useGetAiConfig();
  if (!data) return null;
  return (
    <span className={cn(
      'inline-flex h-5 items-center gap-1 rounded-full border px-2 text-[10px] font-bold uppercase tracking-wider',
      data.isLocal
        ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
        : 'border-primary/30 bg-primary/10 text-primary',
    )}>
      {data.isLocal ? <Cpu className="h-2.5 w-2.5" /> : <BrainCircuit className="h-2.5 w-2.5" />}
      {data.isLocal ? 'Offline Model' : 'Hosted AI'}
    </span>
  );
}

// ─── upload zone ─────────────────────────────────────────────────────────────

function UploadZone({ onDone }: { onDone: () => void }) {
  const [dragging, setDragging] = useState(false);
  const [pType, setPType] = useState('building_construction');
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadMut = useBsUpload();

  const doUpload = useCallback((file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('project_type', pType);
    uploadMut.mutate(fd, { onSuccess: onDone });
  }, [uploadMut, pType, onDone]);

  const onDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault(); setDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) doUpload(file);
  }, [doUpload]);

  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Upload className="h-4 w-4 text-primary" />
          <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
            Upload Completed Project Baseline
          </span>
        </div>
        <AiModeBadge />
      </div>
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed px-6 py-8 transition-colors cursor-pointer',
          dragging ? 'border-primary/60 bg-primary/5' : 'border-border hover:border-primary/40 hover:bg-primary/[0.02]',
        )}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
        role="button" tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && fileRef.current?.click()}
      >
        <FileSpreadsheet className="h-8 w-8 text-muted-foreground/50" />
        <div className="text-center">
          <p className="text-sm font-medium text-foreground">
            {uploadMut.isPending ? 'Uploading…' : 'Drop your completed baseline here'}
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Excel (.xlsx), CSV, P6 XER, MSP XML, Cobra .bkcp/.bak · up to 50 MB
          </p>
        </div>
        {!uploadMut.isPending && (
          <button type="button"
            className="rounded-md bg-primary px-4 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90"
            onClick={e => { e.stopPropagation(); fileRef.current?.click(); }}>
            Choose file
          </button>
        )}
        {uploadMut.isPending && <RefreshCw className="h-5 w-5 animate-spin text-primary" />}
      </div>
      {uploadMut.isError && (
        <p className="mt-2 text-[11px] text-red-400">{String((uploadMut.error as Error).message)}</p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <label className="text-[11px] text-muted-foreground">Project type:</label>
        <select value={pType} onChange={e => setPType(e.target.value)}
          className="rounded border border-border bg-background px-2 py-1 text-[11px] text-foreground">
          <option value="building_construction">Building Construction</option>
          <option value="nuclear_construction">Nuclear / DOE Construction</option>
          <option value="industrial_construction">Industrial Construction</option>
          <option value="infrastructure">Infrastructure / Civil</option>
          <option value="renovation">Renovation / Fit-Out</option>
        </select>
      </div>
      <input ref={fileRef} type="file" className="hidden"
        accept=".xlsx,.xls,.csv,.xer,.xml,.mpp,.bkcp,.bak"
        onChange={e => { const f = e.target.files?.[0]; if (f) doUpload(f); e.target.value = ''; }}
      />
    </div>
  );
}

// ─── baseline card ────────────────────────────────────────────────────────────

function BaselineCard({ b, selected, onClick }: { b: BsBaseline; selected: boolean; onClick: () => void }) {
  const deleteMut   = useBsDeleteBaseline();
  const corpusMut   = useBsIndexCorpus();
  const qc          = useQueryClient();
  const spi = b.spi ? parseFloat(b.spi) : null;
  const cpi = b.cpi ? parseFloat(b.cpi) : null;

  return (
    <div
      className={cn(
        'group relative rounded-lg border p-4 cursor-pointer transition-all',
        selected ? 'border-primary/60 bg-primary/5' : 'border-border bg-card hover:border-primary/30',
      )}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-3.5 w-3.5 shrink-0 text-primary" />
            <span className="truncate text-[12px] font-semibold text-foreground">
              {b.project_name || b.filename}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] text-muted-foreground">{b.filename}</div>
          {b.source_fmt === 'cobra_backup' && <p className="mt-2 text-[10px] text-amber-400">Cobra cost/EVM snapshot — parent accounts only; not an approved linked schedule.</p>}
        </div>
        <button
          className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-muted-foreground hover:text-red-400 transition-opacity"
          onClick={e => {
            e.stopPropagation();
            deleteMut.mutate(b.id, { onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baselines'] }) });
          }}>
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
        <Metric label="Activities" value={String(b.total_activities ?? '—')} />
        <Metric label="Planned Cost" value={fmt$(b.total_planned_cost)} />
        <Metric label="Planned Days" value={fmtDays(b.total_planned_duration_days)} />
        <Metric label="Actual Days"  value={fmtDays(b.total_actual_duration_days)} />
        {spi != null && <Metric label="SPI" value={spi.toFixed(2)} valueClass={spiColor(b.spi)} />}
        {cpi != null && <Metric label="CPI" value={cpi.toFixed(2)} valueClass={spiColor(b.cpi)} />}
      </div>

      {(b.avg_schedule_overrun_pct || b.avg_cost_overrun_pct) && (
        <div className="mt-2 flex gap-2 text-[10px]">
          {b.avg_schedule_overrun_pct && <span className="text-amber-400">Sched: {fmtPct(b.avg_schedule_overrun_pct)}</span>}
          {b.avg_cost_overrun_pct    && <span className="text-red-400">Cost: {fmtPct(b.avg_cost_overrun_pct)}</span>}
        </div>
      )}

      <div className="mt-2 flex flex-wrap gap-1.5">
        {b.generated_id && <Badge color="violet">Baseline</Badge>}
        {b.risk_id      && <Badge color="amber">Risks</Badge>}
        {parseInt(b.document_count) > 0 && <Badge color="blue">{b.document_count} docs</Badge>}
        {b.corpus_indexed && (
          <span className="inline-flex h-4 items-center gap-0.5 rounded-sm bg-emerald-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-emerald-400">
            <Cpu className="h-2 w-2" /> Indexed
          </span>
        )}
      </div>

      {/* Train offline model button */}
      <button
        className={cn(
          'mt-2 flex w-full items-center justify-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-semibold transition-colors',
          b.corpus_indexed
            ? 'border-emerald-500/30 text-emerald-400 hover:bg-emerald-500/10'
            : 'border-primary/30 text-primary hover:bg-primary/10',
        )}
        onClick={e => {
          e.stopPropagation();
          corpusMut.mutate(b.id, {
            onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baselines'] }),
          });
        }}
        disabled={corpusMut.isPending}
      >
        {corpusMut.isPending
          ? <><RefreshCw className="h-3 w-3 animate-spin" /> Indexing…</>
          : <><Database className="h-3 w-3" /> {b.corpus_indexed ? 'Re-index Offline Model' : 'Train Offline Model'}</>}
      </button>

      <div className="mt-2 text-[10px] text-muted-foreground/60">{new Date(b.created_at).toLocaleDateString()}</div>
      {selected && <div className="absolute right-2 top-1/2 -translate-y-1/2"><ChevronRight className="h-4 w-4 text-primary" /></div>}
    </div>
  );
}

function Metric({ label, value, valueClass }: { label: string; value: string; valueClass?: string }) {
  return (
    <div>
      <div className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground/60">{label}</div>
      <div className={cn('text-[12px] font-semibold', valueClass ?? 'text-foreground')}>{value}</div>
    </div>
  );
}

function Badge({ color, children }: { color: 'violet' | 'amber' | 'blue' | 'emerald'; children: React.ReactNode }) {
  const cls = {
    violet: 'bg-violet-500/15 text-violet-400',
    amber:  'bg-amber-500/15 text-amber-400',
    blue:   'bg-blue-500/15 text-blue-400',
    emerald:'bg-emerald-500/15 text-emerald-400',
  }[color];
  return (
    <span className={cn('inline-flex h-4 items-center rounded-sm px-1 font-mono text-[8px] font-bold uppercase tracking-wider', cls)}>
      {children}
    </span>
  );
}

// ─── schedule tab ─────────────────────────────────────────────────────────────

function ScheduleTab({ baselineId, projectType }: { baselineId: number; projectType: string }) {
  const { data, isLoading } = useGetBsBaseline(baselineId);
  const scheduleMut = useBsGenerateSchedule();
  const qc = useQueryClient();
  const [startDate, setStartDate] = useState(() => {
    const d = new Date(); d.setMonth(d.getMonth() + 1); d.setDate(1);
    return d.toISOString().split('T')[0];
  });

  // Find the most recent schedule document
  const scheduleDoc = (data?.documents as DocStub[] ?? []).find(d => d.doc_type === 'schedule');

  const doGenerate = () => {
    scheduleMut.mutate(
      { baselineId, project_start_date: startDate, project_type: projectType },
      { onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }) },
    );
  };

  if (isLoading) return <Spinner />;

  // Pull the latest schedule from doc detail — we show a preview from the list stub
  // and load full content from the document endpoint when user clicks view
  return (
    <div className="space-y-4">
      <p className="text-[12px] text-muted-foreground">
        AI reads your historical actuals and lessons learned to produce a fully date-sequenced schedule with phases, activities, predecessors, critical path, and milestones.
      </p>

      {/* config + generate */}
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-1">
            Project Start Date
          </label>
          <input
            type="date"
            value={startDate}
            onChange={e => setStartDate(e.target.value)}
            className="rounded-md border border-border bg-background px-3 py-1.5 text-[12px] text-foreground"
          />
        </div>
        <button
          onClick={doGenerate}
          disabled={scheduleMut.isPending}
          className="flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {scheduleMut.isPending
            ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Generating…</>
            : <><Calendar className="h-3.5 w-3.5" /> Generate Future Schedule</>}
        </button>
      </div>
      {scheduleMut.isError && <p className="text-[11px] text-red-400">{String((scheduleMut.error as Error).message)}</p>}

      {/* generated schedules from document store */}
      {scheduleDoc ? (
        <ScheduleDocumentList baselineId={baselineId} />
      ) : (
        !scheduleMut.isPending && (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-10 text-center">
            <Calendar className="mb-3 h-8 w-8 text-muted-foreground/30" />
            <p className="text-[12px] text-muted-foreground">No schedule generated yet</p>
            <p className="mt-1 text-[11px] text-muted-foreground/60">Set a start date above and click Generate</p>
          </div>
        )
      )}
    </div>
  );
}

function ScheduleDocumentList({ baselineId }: { baselineId: number }) {
  const { data } = useGetBsBaseline(baselineId);
  const scheduleDocs = ((data?.documents as DocStub[] ?? [])).filter(d => d.doc_type === 'schedule');
  const [expandedId, setExpandedId] = useState<number | null>(null);

  return (
    <div className="space-y-2">
      <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        Saved Schedules ({scheduleDocs.length})
      </div>
      {scheduleDocs.map(doc => (
        <div key={doc.id} className="rounded-lg border border-border bg-card overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2.5 border-b border-border bg-muted/20">
            <Calendar className="h-3.5 w-3.5 text-blue-400" />
            <span className="flex-1 text-[12px] font-semibold text-foreground">{doc.title}</span>
            <span className="text-[10px] text-muted-foreground">{new Date(doc.created_at).toLocaleDateString()}</span>
            <button
              onClick={() => setExpandedId(expandedId === doc.id ? null : doc.id)}
              className="rounded p-1 text-muted-foreground hover:text-foreground"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          </div>
          {expandedId === doc.id && <ScheduleDocumentDetail docId={doc.id} />}
        </div>
      ))}
    </div>
  );
}

function ScheduleDocumentDetail({ docId }: { docId: number }) {
  const { data, isLoading } = useGetBsDocument(docId);
  if (isLoading) return <Spinner />;
  const sched = data?.document?.content_json as ScheduleResult | null;
  if (!sched) return null;

  return (
    <div className="p-4 space-y-4">
      {/* summary */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard label="Start Date"    value={sched.project_start_date} icon={Calendar} />
        <StatCard label="End Date"      value={sched.project_end_date}   icon={Flag} />
        <StatCard label="Total Budget"  value={fmt$(sched.total_budget)}  icon={DollarSign} />
        <StatCard label="Confidence"    value={`${Math.round((sched.schedule_confidence ?? 0) * 100)}%`} icon={TrendingUp} />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Total Duration"      value={fmtDays(sched.total_duration_days)}         icon={Clock} />
        <StatCard label="Critical Path"       value={fmtDays(sched.critical_path_length_days)}   icon={AlertTriangle} />
        <StatCard label="Phases"              value={String(sched.phases?.length ?? 0)}            icon={BarChart3} />
      </div>

      {/* phases */}
      {sched.phases?.length > 0 && (
        <div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Construction Phases</div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {['Phase','Start','End','Duration','Budget','Activities'].map(h => (
                    <th key={h} className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sched.phases.map(ph => (
                  <tr key={ph.phase_id} className="hover:bg-muted/20">
                    <td className="px-3 py-2 font-medium text-foreground">{ph.phase_name}</td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{ph.start_date}</td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{ph.end_date}</td>
                    <td className="px-3 py-2 text-foreground">{fmtDays(ph.duration_days)}</td>
                    <td className="px-3 py-2 text-primary font-semibold">{fmt$(ph.budget)}</td>
                    <td className="px-3 py-2 text-muted-foreground">{ph.activity_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* activities */}
      {sched.activities?.length > 0 && (
        <div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Scheduled Activities</div>
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="border-b border-border bg-muted/30">
                  {['WBS','Activity','Start','End','Dur','Budget','Float','Crit','Lessons'].map(h => (
                    <th key={h} className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {sched.activities.map(a => (
                  <tr key={a.id} className={cn('hover:bg-muted/20', a.is_critical && 'bg-red-500/5')}>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{a.wbs}</td>
                    <td className="max-w-[160px] px-3 py-2 font-medium text-foreground">
                      <span className="block truncate">{a.name}</span>
                    </td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{a.start_date}</td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">{a.end_date}</td>
                    <td className="px-3 py-2 text-foreground">{fmtDays(a.duration_days)}</td>
                    <td className="px-3 py-2 font-semibold text-primary">{fmt$(a.cost_budget)}</td>
                    <td className="px-3 py-2 text-muted-foreground">{a.float_days}d</td>
                    <td className="px-3 py-2 text-center">
                      {a.is_critical && <span className="text-red-400 font-bold">●</span>}
                    </td>
                    <td className="max-w-[200px] px-3 py-2 text-muted-foreground">
                      <span className="block truncate" title={a.lessons_applied}>{a.lessons_applied}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* milestones */}
      {sched.milestones?.length > 0 && (
        <div>
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Key Milestones</div>
          <div className="space-y-1.5">
            {sched.milestones.map((m, i) => (
              <div key={i} className={cn('flex items-center gap-3 rounded-md border px-3 py-2', m.is_critical ? 'border-red-500/30 bg-red-500/5' : 'border-border bg-card')}>
                <MapPin className={cn('h-3.5 w-3.5 shrink-0', m.is_critical ? 'text-red-400' : 'text-primary')} />
                <div className="flex-1">
                  <span className="text-[12px] font-semibold text-foreground">{m.name}</span>
                  {m.description && <span className="ml-2 text-[11px] text-muted-foreground">{m.description}</span>}
                </div>
                <span className="font-mono text-[11px] text-muted-foreground">{m.date}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* lessons incorporated */}
      {sched.lessons_incorporated?.length > 0 && (
        <div className="rounded-lg border border-border bg-card p-3">
          <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-emerald-400">Lessons Incorporated</div>
          <ul className="space-y-1">
            {sched.lessons_incorporated.map((l, i) => (
              <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-emerald-400" />{l}
              </li>
            ))}
          </ul>
        </div>
      )}

      {sched.schedule_notes && (
        <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
          <strong className="text-foreground/70">Notes: </strong>{sched.schedule_notes}
        </div>
      )}
    </div>
  );
}

// ─── generated baseline tab ───────────────────────────────────────────────────

function GeneratedTab({ baselineId }: { baselineId: number }) {
  const { data, isLoading } = useGetBsBaseline(baselineId);
  const generateMut = useBsGenerate();
  const qc = useQueryClient();
  const gen = data?.generated?.result_json as { activities?: GeneratedActivity[]; key_adjustments?: string[]; cost_savings_opportunities?: string[]; total_recommended_duration_days?: number; total_recommended_cost?: number; schedule_confidence?: number; cost_confidence?: number; analysis_notes?: string } | null;

  if (isLoading) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted-foreground">
          AI analyses historical actuals and produces a calibrated draft baseline for the next similar project.
        </p>
        <button onClick={() => generateMut.mutate(baselineId, { onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }) })}
          disabled={generateMut.isPending}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
          {generateMut.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Generating…</> : <><Zap className="h-3.5 w-3.5" /> {gen ? 'Regenerate' : 'Generate Baseline'}</>}
        </button>
      </div>
      {generateMut.isError && <p className="text-[11px] text-red-400">{String((generateMut.error as Error).message)}</p>}

      {gen && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Rec. Duration" value={fmtDays(gen.total_recommended_duration_days)} icon={Clock} />
            <StatCard label="Rec. Budget"   value={fmt$(gen.total_recommended_cost)}             icon={DollarSign} />
            <StatCard label="Schedule Conf." value={`${Math.round((gen.schedule_confidence ?? 0) * 100)}%`} icon={TrendingUp} />
            <StatCard label="Cost Conf."    value={`${Math.round((gen.cost_confidence ?? 0) * 100)}%`}     icon={BarChart3} />
          </div>

          {(gen.key_adjustments?.length || gen.cost_savings_opportunities?.length) ? (
            <div className="grid gap-3 md:grid-cols-2">
              {gen.key_adjustments?.length ? (
                <div className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-400"><AlertTriangle className="h-3 w-3" /> Key Adjustments</div>
                  <ul className="space-y-1">{gen.key_adjustments.map((a, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground"><span className="mt-0.5 shrink-0 text-amber-400">→</span>{a}</li>
                  ))}</ul>
                </div>
              ) : null}
              {gen.cost_savings_opportunities?.length ? (
                <div className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400"><Lightbulb className="h-3 w-3" /> Cost Savings</div>
                  <ul className="space-y-1">{gen.cost_savings_opportunities.map((s, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground"><span className="mt-0.5 shrink-0 text-emerald-400">→</span>{s}</li>
                  ))}</ul>
                </div>
              ) : null}
            </div>
          ) : null}

          {gen.activities?.length ? (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-[11px]">
                <thead><tr className="border-b border-border bg-muted/30">
                  {['#','Activity','WBS','Hist.Plan','Hist.Act','Rec.Dur','Dur Adj','Rec.Cost','Cost Adj','Reason','Risk'].map(h => (
                    <th key={h} className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">{h}</th>
                  ))}
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {gen.activities.map(a => (
                    <tr key={a.sequence} className="hover:bg-muted/20">
                      <td className="px-3 py-2 text-muted-foreground">{a.sequence}</td>
                      <td className="max-w-[180px] px-3 py-2 font-medium text-foreground"><span className="block truncate">{a.name}</span></td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">{a.wbs || '—'}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{fmtDays(a.historical_planned_duration_days)}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{fmtDays(a.historical_actual_duration_days)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-primary">{fmtDays(a.recommended_duration_days)}</td>
                      <td className={cn('px-3 py-2 text-right font-mono', adjColor(a.duration_adj_pct))}>{fmtPct(a.duration_adj_pct)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-primary">{fmt$(a.recommended_cost)}</td>
                      <td className={cn('px-3 py-2 text-right font-mono', adjColor(a.cost_adj_pct))}>{fmtPct(a.cost_adj_pct)}</td>
                      <td className="max-w-[200px] px-3 py-2 text-muted-foreground"><span className="block truncate" title={a.adjustment_reason}>{a.adjustment_reason}</span></td>
                      <td className="px-3 py-2 text-center"><span className={cn('inline-block h-2 w-2 rounded-full', riskFlagDot(a.risk_flag))} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {gen.analysis_notes && (
            <div className="rounded-lg border border-border bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
              <strong className="text-foreground/70">Analysis notes: </strong>{gen.analysis_notes}
            </div>
          )}
        </>
      )}
    </div>
  );
}

// ─── lessons learned tab ──────────────────────────────────────────────────────

function LessonsTab({ baselineId }: { baselineId: number }) {
  const { data, isLoading } = useGetBsBaseline(baselineId);
  const askMut = useBsAsk();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const qaHistory: QaEntry[] = (data?.qa_history ?? []) as QaEntry[];

  const SAMPLE_QUESTIONS = [
    'Which activities had the highest schedule overrun?',
    'Where did we lose the most money?',
    'What caused delays on critical path activities?',
    'Which cost codes consistently overran?',
    'How accurate was our original cost estimate?',
  ];

  if (isLoading) return <Spinner />;
  return (
    <div className="space-y-4">
      <p className="text-[12px] text-muted-foreground">
        Ask any question about this completed project. Answers cite specific activity data — durations, costs, variances.
      </p>
      <div className="rounded-lg border border-border bg-card p-3">
        <textarea value={q} onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (q.trim()) askMut.mutate({ baselineId, question: q.trim() }, { onSuccess: () => { setQ(''); qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }); } }); } }}
          placeholder="Ask about the project… (Enter to send)" rows={2}
          className="w-full resize-none bg-transparent text-[12px] text-foreground placeholder:text-muted-foreground/50 focus:outline-none" />
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUESTIONS.map(sq => (
              <button key={sq} onClick={() => setQ(sq)}
                className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:border-primary/40 hover:text-foreground">
                {sq.slice(0, 40)}{sq.length > 40 ? '…' : ''}
              </button>
            ))}
          </div>
          <button onClick={() => { if (q.trim()) askMut.mutate({ baselineId, question: q.trim() }, { onSuccess: () => { setQ(''); qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }); } }); }}
            disabled={!q.trim() || askMut.isPending}
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {askMut.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Asking…</> : <><MessageSquare className="h-3.5 w-3.5" /> Ask</>}
          </button>
        </div>
      </div>
      {qaHistory.length > 0 && (
        <div className="space-y-3">
          {qaHistory.map(entry => (
            <div key={entry.id} className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="border-b border-border bg-muted/20 px-4 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Q: </span>
                <span className="text-[12px] font-medium text-foreground">{entry.question}</span>
              </div>
              <div className="px-4 py-3 space-y-2">
                <p className="text-[12px] text-foreground leading-relaxed">{entry.answer_json.answer}</p>
                {entry.answer_json.evidence?.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Evidence</div>
                    <ul className="space-y-0.5">{entry.answer_json.evidence.map((ev, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                        <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-primary/60" />{ev}
                      </li>
                    ))}</ul>
                  </div>
                )}
                {entry.answer_json.recommended_actions?.length > 0 && (
                  <ul className="space-y-0.5">{entry.answer_json.recommended_actions.map((a, i) => (
                    <li key={i} className="flex items-start gap-1.5 text-[11px] text-emerald-400">
                      <span className="mt-0.5 shrink-0">→</span>{a}
                    </li>
                  ))}</ul>
                )}
                <div className="text-[10px] text-muted-foreground/60">Confidence: {Math.round((entry.answer_json.confidence ?? 0) * 100)}% · {new Date(entry.created_at).toLocaleTimeString()}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ─── risk register tab ────────────────────────────────────────────────────────

function RisksTab({ baselineId }: { baselineId: number }) {
  const { data, isLoading } = useGetBsBaseline(baselineId);
  const riskMut = useBsGenerateRisks();
  const qc = useQueryClient();
  const riskData = data?.risks?.result_json as { risks?: Risk[]; top_cost_drivers?: string[]; top_schedule_drivers?: string[]; register_notes?: string } | null;
  const risks: Risk[] = riskData?.risks ?? [];

  if (isLoading) return <Spinner />;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted-foreground">
          AI identifies risks for the next project from patterns in this completed project's data.
        </p>
        <button onClick={() => riskMut.mutate(baselineId, { onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }) })}
          disabled={riskMut.isPending}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
          {riskMut.isPending ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Generating…</> : <><Shield className="h-3.5 w-3.5" /> {risks.length ? 'Regenerate' : 'Generate Risk Register'}</>}
        </button>
      </div>

      {riskData?.top_schedule_drivers && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-400">Top Schedule Drivers</div>
            <ul className="space-y-1">{(riskData.top_schedule_drivers as string[]).map((d, i) => (
              <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground"><Clock className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />{d}</li>
            ))}</ul>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-red-400">Top Cost Drivers</div>
            <ul className="space-y-1">{(riskData.top_cost_drivers as string[] ?? []).map((d, i) => (
              <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground"><DollarSign className="mt-0.5 h-3 w-3 shrink-0 text-red-400" />{d}</li>
            ))}</ul>
          </div>
        </div>
      )}

      {risks.map(risk => (
        <div key={risk.risk_id} className="rounded-lg border border-border bg-card overflow-hidden">
          <div className="flex items-center gap-3 border-b border-border bg-muted/20 px-4 py-2.5">
            <span className={cn('rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider', probColor(risk.probability))}>{risk.probability}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{risk.risk_id}</span>
            <span className="text-[12px] font-semibold text-foreground">{risk.title}</span>
            <span className="ml-auto text-[10px] text-muted-foreground">{risk.category}</span>
          </div>
          <div className="px-4 py-3 space-y-2">
            <p className="text-[12px] text-muted-foreground">{risk.description}</p>
            <div className="flex gap-4 text-[11px]">
              <span className="text-amber-400"><Clock className="inline h-3 w-3 mr-0.5" />{risk.impact_schedule_days}d impact</span>
              <span className="text-red-400"><TrendingDown className="inline h-3 w-3 mr-0.5" />{risk.impact_cost_pct}% cost</span>
            </div>
            {risk.early_warning_signs?.length > 0 && (
              <ul className="space-y-0.5">{risk.early_warning_signs.map((w, i) => (
                <li key={i} className="text-[11px] text-muted-foreground flex items-start gap-1.5"><span className="mt-0.5 shrink-0 text-amber-500">⚠</span>{w}</li>
              ))}</ul>
            )}
            <div className="grid gap-2 md:grid-cols-2">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400 mb-0.5">Mitigation</div>
                <p className="text-[11px] text-muted-foreground">{risk.mitigation}</p>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-wider text-primary/70 mb-0.5">Contingency</div>
                <p className="text-[11px] text-muted-foreground">{risk.contingency}</p>
              </div>
            </div>
            <div className="rounded bg-muted/30 px-2 py-1.5 text-[10px] text-muted-foreground">
              <span className="font-semibold text-foreground/60">Evidence: </span>{risk.historical_evidence}
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// ─── document library tab ─────────────────────────────────────────────────────

function DocumentsTab({ baselineId }: { baselineId: number }) {
  const { data, isLoading } = useGetBsBaseline(baselineId);
  const updateMut = useBsUpdateDocument();
  const deleteMut = useBsDeleteDocument();
  const qc = useQueryClient();
  const docs: DocStub[] = (data?.documents as DocStub[] ?? []);
  const [expandedId, setExpandedId] = useState<number | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');

  if (isLoading) return <Spinner />;

  const startEdit = (doc: DocStub) => {
    setEditingId(doc.id); setEditTitle(doc.title); setEditNotes(doc.user_notes ?? '');
  };

  const saveEdit = (id: number) => {
    updateMut.mutate(
      { id, title: editTitle, user_notes: editNotes },
      { onSuccess: () => { setEditingId(null); qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }); } },
    );
  };

  if (docs.length === 0) {
    return (
      <div className="space-y-3">
        <p className="text-[12px] text-muted-foreground">Generated outputs (baselines, schedules, risk registers) are automatically saved here as editable documents.</p>
        <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-10 text-center">
          <FileText className="mb-3 h-8 w-8 text-muted-foreground/30" />
          <p className="text-[12px] text-muted-foreground">No documents yet</p>
          <p className="mt-1 text-[11px] text-muted-foreground/60">Generate a baseline, schedule, or risk register to create a document</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[12px] text-muted-foreground">{docs.length} saved document{docs.length !== 1 ? 's' : ''} — click to view, edit title and notes, or delete.</p>
      <div className="space-y-2">
        {docs.map(doc => {
          const Icon = docTypeIcon(doc.doc_type);
          const isEditing   = editingId === doc.id;
          const isExpanded  = expandedId === doc.id;
          return (
            <div key={doc.id} className="rounded-lg border border-border bg-card overflow-hidden">
              {/* header row */}
              <div className="flex items-center gap-2 px-3 py-2.5">
                <Icon className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                {isEditing ? (
                  <input value={editTitle} onChange={e => setEditTitle(e.target.value)}
                    className="flex-1 rounded border border-border bg-background px-2 py-0.5 text-[12px] text-foreground focus:outline-none" />
                ) : (
                  <span className="flex-1 text-[12px] font-semibold text-foreground">{doc.title}</span>
                )}
                <span className={cn('shrink-0 rounded-sm px-1 py-0.5 font-mono text-[9px] font-bold uppercase tracking-wider', docTypeBadge(doc.doc_type))}>
                  {docTypeLabel(doc.doc_type)}
                </span>
                <span className="shrink-0 text-[10px] text-muted-foreground">{new Date(doc.created_at).toLocaleDateString()}</span>
                {/* actions */}
                {isEditing ? (
                  <>
                    <button onClick={() => saveEdit(doc.id)} className="rounded p-1 text-emerald-400 hover:text-emerald-300" title="Save"><Save className="h-3.5 w-3.5" /></button>
                    <button onClick={() => setEditingId(null)} className="rounded p-1 text-muted-foreground hover:text-foreground" title="Cancel"><X className="h-3.5 w-3.5" /></button>
                  </>
                ) : (
                  <>
                    <button onClick={() => setExpandedId(isExpanded ? null : doc.id)} className="rounded p-1 text-muted-foreground hover:text-foreground" title="View"><Eye className="h-3.5 w-3.5" /></button>
                    <button onClick={() => startEdit(doc)} className="rounded p-1 text-muted-foreground hover:text-foreground" title="Edit"><Edit2 className="h-3.5 w-3.5" /></button>
                    <button
                      onClick={() => deleteMut.mutate(doc.id, { onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }) })}
                      className="rounded p-1 text-muted-foreground hover:text-red-400" title="Delete">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </>
                )}
              </div>

              {/* inline notes editor */}
              {isEditing && (
                <div className="border-t border-border px-3 py-2">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Notes</div>
                  <textarea value={editNotes} onChange={e => setEditNotes(e.target.value)} rows={3}
                    placeholder="Add notes, comments, or approvals…"
                    className="w-full resize-none rounded border border-border bg-background px-2 py-1.5 text-[12px] text-foreground focus:outline-none" />
                </div>
              )}

              {/* existing notes display */}
              {!isEditing && doc.user_notes && (
                <div className="border-t border-border bg-muted/20 px-3 py-2 text-[11px] text-muted-foreground">
                  <span className="font-semibold text-foreground/60">Notes: </span>{doc.user_notes}
                </div>
              )}

              {/* expanded content */}
              {isExpanded && !isEditing && (
                <div className="border-t border-border">
                  <DocumentContentView docId={doc.id} docType={doc.doc_type} />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DocumentContentView({ docId, docType }: { docId: number; docType: string }) {
  const { data, isLoading } = useGetBsDocument(docId);
  if (isLoading) return <Spinner />;
  const content = data?.document?.content_json;
  if (!content) return null;

  if (docType === 'schedule') return <div className="p-0"><ScheduleDocumentDetail docId={docId} /></div>;

  // For other types, show a JSON viewer / summary
  return (
    <div className="max-h-80 overflow-y-auto p-4">
      <pre className="text-[10px] text-muted-foreground whitespace-pre-wrap break-words">
        {JSON.stringify(content, null, 2)}
      </pre>
    </div>
  );
}

// ─── stat card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, icon: Icon }: { label: string; value: string; icon: React.ElementType }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
        <Icon className="h-3 w-3" />{label}
      </div>
      <div className="mt-1 text-lg font-bold text-foreground">{value}</div>
    </div>
  );
}

function Spinner() {
  return <div className="flex justify-center py-8"><RefreshCw className="h-5 w-5 animate-spin text-primary/50" /></div>;
}

// ─── detail panel ─────────────────────────────────────────────────────────────

type Tab = 'schedule' | 'generated' | 'lessons' | 'risks' | 'documents';

function DetailPanel({ baseline, onClose }: { baseline: BsBaseline; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('schedule');

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'schedule',  label: 'Future Schedule', icon: Calendar },
    { id: 'generated', label: 'Next Baseline',   icon: Activity },
    { id: 'lessons',   label: 'Lessons Learned', icon: BookOpen },
    { id: 'risks',     label: 'Risk Register',   icon: Shield },
    { id: 'documents', label: 'Documents',        icon: FileText },
  ];

  return (
    <div className="rounded-lg border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border px-4 overflow-x-auto">
        <div className="flex gap-0">
          {TABS.map(t => (
            <button key={t.id} onClick={() => setTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 border-b-2 px-3 py-3 text-[12px] font-medium whitespace-nowrap transition-colors',
                tab === t.id ? 'border-primary text-primary' : 'border-transparent text-muted-foreground hover:text-foreground',
              )}>
              <t.icon className="h-3.5 w-3.5" />{t.label}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="ml-2 shrink-0 rounded p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>
      <div className="p-4">
        {tab === 'schedule'  && <ScheduleTab  baselineId={baseline.id} projectType={baseline.project_type} />}
        {tab === 'generated' && <GeneratedTab baselineId={baseline.id} />}
        {tab === 'lessons'   && <LessonsTab   baselineId={baseline.id} />}
        {tab === 'risks'     && <RisksTab     baselineId={baseline.id} />}
        {tab === 'documents' && <DocumentsTab baselineId={baseline.id} />}
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function BaselineStudio() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const { data, isLoading, refetch } = useGetBsBaselines();
  const baselines: BsBaseline[] = (data?.baselines ?? []) as BsBaseline[];
  const selectedBaseline = baselines.find(b => b.id === selectedId) ?? null;

  return (
    <div className="min-h-[100dvh] w-full overflow-y-auto p-4 md:p-6">
      <div className="mb-1 flex items-center gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">SOVEREIGNPI</span>
      </div>
      <h1 className="text-2xl font-bold text-foreground">Baseline Studio</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Upload completed project baselines → train the offline model → generate a future schedule, next baseline, and risk register from your historical data.
      </p>

      <div className="space-y-6">
        <UploadZone onDone={() => { refetch(); setSelectedId(null); }} />

        {isLoading && <Spinner />}
        {!isLoading && baselines.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-12 text-center">
            <FileSpreadsheet className="mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm font-medium text-muted-foreground">No baselines uploaded yet</p>
            <p className="mt-1 text-[12px] text-muted-foreground/60">Upload a completed project baseline above to get started</p>
          </div>
        )}

        {baselines.length > 0 && (
          <div>
            <div className="mb-2 font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
              Project Baselines — {baselines.length} uploaded
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {baselines.map(b => (
                <BaselineCard key={b.id} b={b} selected={selectedId === b.id}
                  onClick={() => setSelectedId(selectedId === b.id ? null : b.id)} />
              ))}
            </div>
          </div>
        )}

        {selectedBaseline && (
          <DetailPanel baseline={selectedBaseline} onClose={() => setSelectedId(null)} />
        )}
      </div>
    </div>
  );
}
