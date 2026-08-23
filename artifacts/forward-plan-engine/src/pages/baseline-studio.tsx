import { useState, useRef, useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import {
  Upload, FileSpreadsheet, Trash2, ChevronRight, Zap, MessageSquare,
  AlertTriangle, RefreshCw, CheckCircle2, Clock, DollarSign, TrendingUp,
  TrendingDown, Activity, Shield, BarChart3, Lightbulb, BookOpen, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useGetBsBaselines, useBsUpload, useGetBsBaseline,
  useBsGenerate, useBsAsk, useBsGenerateRisks, useBsDeleteBaseline,
} from '@/lib/api';

// ─── types ────────────────────────────────────────────────────────────────────

type BsBaseline = {
  id: number;
  filename: string;
  project_name: string | null;
  project_type: string;
  source_fmt: string;
  created_at: string;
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

type GeneratedBaseline = {
  project_name: string;
  total_recommended_duration_days: number;
  total_recommended_cost: number;
  schedule_confidence: number;
  cost_confidence: number;
  overall_spi_applied: number;
  overall_cpi_applied: number;
  activities: GeneratedActivity[];
  key_adjustments: string[];
  cost_savings_opportunities: string[];
  analysis_notes: string;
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
      <div className="mb-3 flex items-center gap-2">
        <Upload className="h-4 w-4 text-primary" />
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          Upload Completed Project Baseline
        </span>
      </div>
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-3 rounded-md border-2 border-dashed px-6 py-8 transition-colors cursor-pointer',
          dragging
            ? 'border-primary/60 bg-primary/5'
            : 'border-border hover:border-primary/40 hover:bg-primary/[0.02]',
        )}
        onDragOver={e => { e.preventDefault(); setDragging(true); }}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
        onClick={() => fileRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={e => e.key === 'Enter' && fileRef.current?.click()}
      >
        <FileSpreadsheet className="h-8 w-8 text-muted-foreground/50" />
        <div className="text-center">
          <p className="text-sm font-medium text-foreground">
            {uploadMut.isPending ? 'Uploading…' : 'Drop your baseline file here'}
          </p>
          <p className="mt-0.5 text-[12px] text-muted-foreground">
            Excel (.xlsx), CSV, P6 XER, MSP XML — up to 50 MB
          </p>
        </div>
        {!uploadMut.isPending && (
          <button
            type="button"
            className="rounded-md bg-primary px-4 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90"
            onClick={e => { e.stopPropagation(); fileRef.current?.click(); }}
          >
            Choose file
          </button>
        )}
        {uploadMut.isPending && (
          <RefreshCw className="h-5 w-5 animate-spin text-primary" />
        )}
      </div>
      {uploadMut.isError && (
        <p className="mt-2 text-[11px] text-red-400">{String((uploadMut.error as Error).message)}</p>
      )}
      <div className="mt-3 flex items-center gap-2">
        <label className="text-[11px] text-muted-foreground">Project type:</label>
        <select
          value={pType}
          onChange={e => setPType(e.target.value)}
          className="rounded border border-border bg-background px-2 py-1 text-[11px] text-foreground"
        >
          <option value="building_construction">Building Construction</option>
          <option value="nuclear_construction">Nuclear / DOE Construction</option>
          <option value="industrial_construction">Industrial Construction</option>
          <option value="infrastructure">Infrastructure / Civil</option>
          <option value="renovation">Renovation / Fit-Out</option>
        </select>
      </div>
      <input ref={fileRef} type="file" className="hidden"
        accept=".xlsx,.xls,.csv,.xer,.xml,.mpp"
        onChange={e => { const f = e.target.files?.[0]; if (f) doUpload(f); e.target.value = ''; }}
      />
    </div>
  );
}

// ─── baseline card ────────────────────────────────────────────────────────────

function BaselineCard({
  b, selected, onClick,
}: { b: BsBaseline; selected: boolean; onClick: () => void }) {
  const deleteMut = useBsDeleteBaseline();
  const qc = useQueryClient();
  const spi = b.spi ? parseFloat(b.spi) : null;
  const cpi = b.cpi ? parseFloat(b.cpi) : null;

  return (
    <div
      className={cn(
        'group relative rounded-lg border p-4 cursor-pointer transition-all',
        selected
          ? 'border-primary/60 bg-primary/5'
          : 'border-border bg-card hover:border-primary/30',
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
        </div>
        <button
          className="opacity-0 group-hover:opacity-100 rounded p-0.5 text-muted-foreground hover:text-red-400 transition-opacity"
          onClick={e => {
            e.stopPropagation();
            deleteMut.mutate(b.id, { onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baselines'] }) });
          }}
        >
          <Trash2 className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5">
        <Metric label="Activities" value={String(b.total_activities ?? '—')} />
        <Metric label="Planned Cost" value={fmt$(b.total_planned_cost)} />
        <Metric label="Planned Days" value={fmtDays(b.total_planned_duration_days)} />
        <Metric label="Actual Days" value={fmtDays(b.total_actual_duration_days)} />
        {spi != null && (
          <Metric label="SPI" value={spi.toFixed(2)} valueClass={spiColor(b.spi)} />
        )}
        {cpi != null && (
          <Metric label="CPI" value={cpi.toFixed(2)} valueClass={spiColor(b.cpi)} />
        )}
      </div>

      {(b.avg_schedule_overrun_pct || b.avg_cost_overrun_pct) && (
        <div className="mt-2 flex gap-2 text-[10px]">
          {b.avg_schedule_overrun_pct && (
            <span className="text-amber-400">
              Sched overrun: {fmtPct(b.avg_schedule_overrun_pct)}
            </span>
          )}
          {b.avg_cost_overrun_pct && (
            <span className="text-red-400">
              Cost overrun: {fmtPct(b.avg_cost_overrun_pct)}
            </span>
          )}
        </div>
      )}

      <div className="mt-2 flex gap-1.5">
        {b.generated_id && (
          <span className="inline-flex h-4 items-center rounded-sm bg-violet-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-violet-400">
            Generated
          </span>
        )}
        {b.risk_id && (
          <span className="inline-flex h-4 items-center rounded-sm bg-amber-500/15 px-1 font-mono text-[8px] font-bold uppercase tracking-wider text-amber-400">
            Risks
          </span>
        )}
      </div>

      <div className="mt-2 text-[10px] text-muted-foreground/60">
        {new Date(b.created_at).toLocaleDateString()}
      </div>

      {selected && (
        <div className="absolute right-2 top-1/2 -translate-y-1/2">
          <ChevronRight className="h-4 w-4 text-primary" />
        </div>
      )}
    </div>
  );
}

function Metric({
  label, value, valueClass,
}: { label: string; value: string; valueClass?: string }) {
  return (
    <div>
      <div className="text-[9px] font-bold uppercase tracking-wider text-muted-foreground/60">{label}</div>
      <div className={cn('text-[12px] font-semibold', valueClass ?? 'text-foreground')}>{value}</div>
    </div>
  );
}

// ─── generated baseline tab ───────────────────────────────────────────────────

function GeneratedTab({ baselineId }: { baselineId: number }) {
  const { data, isLoading } = useGetBsBaseline(baselineId);
  const generateMut = useBsGenerate();
  const qc = useQueryClient();
  const gen: GeneratedBaseline | null = data?.generated?.result_json ?? null;

  const doGenerate = () => {
    generateMut.mutate(baselineId, {
      onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }),
    });
  };

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-4">
      {/* action bar */}
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted-foreground">
          AI analyses your historical actuals and produces a calibrated draft baseline for the next similar project.
        </p>
        <button
          onClick={doGenerate}
          disabled={generateMut.isPending}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {generateMut.isPending
            ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Generating…</>
            : <><Zap className="h-3.5 w-3.5" /> {gen ? 'Regenerate' : 'Generate Baseline'}</>}
        </button>
      </div>
      {generateMut.isError && (
        <p className="text-[11px] text-red-400">{String((generateMut.error as Error).message)}</p>
      )}

      {gen && (
        <>
          {/* summary stats */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Rec. Duration" value={fmtDays(gen.total_recommended_duration_days)} icon={Clock} />
            <StatCard label="Rec. Budget" value={fmt$(gen.total_recommended_cost)} icon={DollarSign} />
            <StatCard label="Schedule Conf." value={`${Math.round(gen.schedule_confidence * 100)}%`} icon={TrendingUp} />
            <StatCard label="Cost Conf." value={`${Math.round(gen.cost_confidence * 100)}%`} icon={BarChart3} />
          </div>

          {/* key adjustments + savings */}
          {(gen.key_adjustments?.length > 0 || gen.cost_savings_opportunities?.length > 0) && (
            <div className="grid gap-3 md:grid-cols-2">
              {gen.key_adjustments?.length > 0 && (
                <div className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-amber-400">
                    <AlertTriangle className="h-3 w-3" /> Key Adjustments
                  </div>
                  <ul className="space-y-1">
                    {gen.key_adjustments.map((a, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                        <span className="mt-0.5 shrink-0 text-amber-400">→</span>{a}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              {gen.cost_savings_opportunities?.length > 0 && (
                <div className="rounded-lg border border-border bg-card p-3">
                  <div className="mb-2 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-emerald-400">
                    <Lightbulb className="h-3 w-3" /> Cost Savings
                  </div>
                  <ul className="space-y-1">
                    {gen.cost_savings_opportunities.map((s, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                        <span className="mt-0.5 shrink-0 text-emerald-400">→</span>{s}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {/* activity table */}
          {gen.activities?.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="w-full text-[11px]">
                <thead>
                  <tr className="border-b border-border bg-muted/30">
                    <th className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">#</th>
                    <th className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">Activity</th>
                    <th className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">WBS</th>
                    <th className="px-3 py-2 text-right font-bold uppercase tracking-wider text-muted-foreground">Hist. Plan</th>
                    <th className="px-3 py-2 text-right font-bold uppercase tracking-wider text-muted-foreground">Hist. Actual</th>
                    <th className="px-3 py-2 text-right font-bold uppercase tracking-wider text-primary">Rec. Duration</th>
                    <th className="px-3 py-2 text-right font-bold uppercase tracking-wider text-muted-foreground">Dur Adj</th>
                    <th className="px-3 py-2 text-right font-bold uppercase tracking-wider text-primary">Rec. Cost</th>
                    <th className="px-3 py-2 text-right font-bold uppercase tracking-wider text-muted-foreground">Cost Adj</th>
                    <th className="px-3 py-2 text-left font-bold uppercase tracking-wider text-muted-foreground">Reason</th>
                    <th className="px-3 py-2 text-center font-bold uppercase tracking-wider text-muted-foreground">Risk</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {gen.activities.map((a) => (
                    <tr key={a.sequence} className="hover:bg-muted/20">
                      <td className="px-3 py-2 text-muted-foreground">{a.sequence}</td>
                      <td className="max-w-[200px] px-3 py-2 font-medium text-foreground">
                        <span className="block truncate">{a.name}</span>
                      </td>
                      <td className="px-3 py-2 font-mono text-muted-foreground">{a.wbs || '—'}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{fmtDays(a.historical_planned_duration_days)}</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">{fmtDays(a.historical_actual_duration_days)}</td>
                      <td className="px-3 py-2 text-right font-semibold text-primary">{fmtDays(a.recommended_duration_days)}</td>
                      <td className={cn('px-3 py-2 text-right font-mono', adjColor(a.duration_adj_pct))}>
                        {fmtPct(a.duration_adj_pct)}
                      </td>
                      <td className="px-3 py-2 text-right font-semibold text-primary">{fmt$(a.recommended_cost)}</td>
                      <td className={cn('px-3 py-2 text-right font-mono', adjColor(a.cost_adj_pct))}>
                        {fmtPct(a.cost_adj_pct)}
                      </td>
                      <td className="max-w-[220px] px-3 py-2 text-muted-foreground">
                        <span className="block truncate" title={a.adjustment_reason}>{a.adjustment_reason}</span>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <span className={cn('inline-block h-2 w-2 rounded-full', riskFlagDot(a.risk_flag))} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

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
  const qaHistory: QaEntry[] = data?.qa_history ?? [];

  const doAsk = () => {
    if (!q.trim()) return;
    askMut.mutate(
      { baselineId, question: q.trim() },
      {
        onSuccess: () => {
          setQ('');
          qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] });
        },
      },
    );
  };

  const SAMPLE_QUESTIONS = [
    'Which activities had the highest schedule overrun?',
    'Where did we lose the most money on this project?',
    'What were the main causes of delay on critical path activities?',
    'Which cost codes consistently overran budget?',
    'How accurate was our original cost estimate for concrete work?',
  ];

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-4">
      <p className="text-[12px] text-muted-foreground">
        Ask any question about this completed project. The AI answers using the actual activity data — durations, costs, variances, and dates.
      </p>

      {/* question input */}
      <div className="rounded-lg border border-border bg-card p-3">
        <textarea
          value={q}
          onChange={e => setQ(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); doAsk(); } }}
          placeholder="Ask a question about the project… (Enter to send)"
          rows={2}
          className="w-full resize-none bg-transparent text-[12px] text-foreground placeholder:text-muted-foreground/50 focus:outline-none"
        />
        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_QUESTIONS.map(sq => (
              <button
                key={sq}
                onClick={() => setQ(sq)}
                className="rounded-full border border-border px-2 py-0.5 text-[10px] text-muted-foreground hover:border-primary/40 hover:text-foreground"
              >
                {sq.slice(0, 45)}{sq.length > 45 ? '…' : ''}
              </button>
            ))}
          </div>
          <button
            onClick={doAsk}
            disabled={!q.trim() || askMut.isPending}
            className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
          >
            {askMut.isPending
              ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Asking…</>
              : <><MessageSquare className="h-3.5 w-3.5" /> Ask</>}
          </button>
        </div>
      </div>

      {/* Q&A history */}
      {qaHistory.length > 0 && (
        <div className="space-y-3">
          {qaHistory.map(entry => (
            <div key={entry.id} className="rounded-lg border border-border bg-card overflow-hidden">
              {/* question */}
              <div className="border-b border-border bg-muted/20 px-4 py-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-primary">Q: </span>
                <span className="text-[12px] font-medium text-foreground">{entry.question}</span>
              </div>
              {/* answer */}
              <div className="px-4 py-3 space-y-2">
                <p className="text-[12px] text-foreground leading-relaxed">{entry.answer_json.answer}</p>
                {entry.answer_json.evidence?.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Evidence</div>
                    <ul className="space-y-0.5">
                      {entry.answer_json.evidence.map((ev, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                          <CheckCircle2 className="mt-0.5 h-3 w-3 shrink-0 text-primary/60" />{ev}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {entry.answer_json.recommended_actions?.length > 0 && (
                  <div>
                    <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">Recommended Actions</div>
                    <ul className="space-y-0.5">
                      {entry.answer_json.recommended_actions.map((a, i) => (
                        <li key={i} className="flex items-start gap-1.5 text-[11px] text-emerald-400">
                          <span className="mt-0.5 shrink-0">→</span>{a}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <div className="text-[10px] text-muted-foreground/60">
                  Confidence: {Math.round((entry.answer_json.confidence ?? 0) * 100)}%
                  {' · '}{new Date(entry.created_at).toLocaleTimeString()}
                </div>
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
  const riskData = data?.risks?.result_json;
  const risks: Risk[] = riskData?.risks ?? [];

  const doGenerate = () => {
    riskMut.mutate(baselineId, {
      onSuccess: () => qc.invalidateQueries({ queryKey: ['bs-baseline', baselineId] }),
    });
  };

  if (isLoading) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted-foreground">
          AI identifies risks for the next project based on where this one overran — activities that slipped, cost codes that blew out, zero-float activities that delayed completion.
        </p>
        <button
          onClick={doGenerate}
          disabled={riskMut.isPending}
          className="flex shrink-0 items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
        >
          {riskMut.isPending
            ? <><RefreshCw className="h-3.5 w-3.5 animate-spin" /> Generating…</>
            : <><Shield className="h-3.5 w-3.5" /> {risks.length > 0 ? 'Regenerate' : 'Generate Risk Register'}</>}
        </button>
      </div>
      {riskMut.isError && (
        <p className="text-[11px] text-red-400">{String((riskMut.error as Error).message)}</p>
      )}

      {riskData?.top_schedule_drivers && (
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-amber-400">Top Schedule Drivers</div>
            <ul className="space-y-1">
              {(riskData.top_schedule_drivers as string[]).map((d, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                  <Clock className="mt-0.5 h-3 w-3 shrink-0 text-amber-400" />{d}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-border bg-card p-3">
            <div className="mb-2 text-[10px] font-bold uppercase tracking-wider text-red-400">Top Cost Drivers</div>
            <ul className="space-y-1">
              {(riskData.top_cost_drivers as string[]).map((d, i) => (
                <li key={i} className="flex items-start gap-1.5 text-[11px] text-muted-foreground">
                  <DollarSign className="mt-0.5 h-3 w-3 shrink-0 text-red-400" />{d}
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {risks.length > 0 && (
        <div className="space-y-3">
          {risks.map(risk => (
            <div key={risk.risk_id} className="rounded-lg border border-border bg-card overflow-hidden">
              <div className="flex items-center gap-3 border-b border-border bg-muted/20 px-4 py-2.5">
                <span className={cn('rounded-full border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider', probColor(risk.probability))}>
                  {risk.probability}
                </span>
                <span className="font-mono text-[10px] text-muted-foreground">{risk.risk_id}</span>
                <span className="text-[12px] font-semibold text-foreground">{risk.title}</span>
                <span className="ml-auto text-[10px] text-muted-foreground">{risk.category}</span>
              </div>
              <div className="px-4 py-3 space-y-2">
                <p className="text-[12px] text-muted-foreground">{risk.description}</p>
                <div className="flex gap-4 text-[11px]">
                  <span className="text-amber-400">
                    <Clock className="inline h-3 w-3 mr-0.5" />
                    {risk.impact_schedule_days}d schedule impact
                  </span>
                  <span className="text-red-400">
                    <TrendingDown className="inline h-3 w-3 mr-0.5" />
                    {risk.impact_cost_pct}% cost impact
                  </span>
                </div>
                {risk.early_warning_signs?.length > 0 && (
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground mb-0.5">Early Warning Signs</div>
                    <ul className="space-y-0.5">
                      {risk.early_warning_signs.map((w, i) => (
                        <li key={i} className="text-[11px] text-muted-foreground flex items-start gap-1.5">
                          <span className="mt-0.5 shrink-0 text-amber-500">⚠</span>{w}
                        </li>
                      ))}
                    </ul>
                  </div>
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
                  <span className="font-semibold text-foreground/60">Historical evidence: </span>{risk.historical_evidence}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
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

// ─── spinner ──────────────────────────────────────────────────────────────────

function Spinner() {
  return (
    <div className="flex justify-center py-8">
      <RefreshCw className="h-5 w-5 animate-spin text-primary/50" />
    </div>
  );
}

// ─── detail panel ─────────────────────────────────────────────────────────────

type Tab = 'generated' | 'lessons' | 'risks';

function DetailPanel({ baselineId, onClose }: { baselineId: number; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>('generated');

  const TABS: { id: Tab; label: string; icon: React.ElementType }[] = [
    { id: 'generated', label: 'Generated Baseline', icon: Activity },
    { id: 'lessons',   label: 'Lessons Learned',    icon: BookOpen },
    { id: 'risks',     label: 'Risk Register',       icon: Shield },
  ];

  return (
    <div className="rounded-lg border border-border bg-card">
      {/* tab bar */}
      <div className="flex items-center justify-between border-b border-border px-4">
        <div className="flex gap-0">
          {TABS.map(t => (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={cn(
                'flex items-center gap-1.5 border-b-2 px-3 py-3 text-[12px] font-medium transition-colors',
                tab === t.id
                  ? 'border-primary text-primary'
                  : 'border-transparent text-muted-foreground hover:text-foreground',
              )}
            >
              <t.icon className="h-3.5 w-3.5" />{t.label}
            </button>
          ))}
        </div>
        <button onClick={onClose} className="rounded p-1 text-muted-foreground hover:text-foreground">
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* tab content */}
      <div className="p-4">
        {tab === 'generated' && <GeneratedTab baselineId={baselineId} />}
        {tab === 'lessons'   && <LessonsTab   baselineId={baselineId} />}
        {tab === 'risks'     && <RisksTab     baselineId={baselineId} />}
      </div>
    </div>
  );
}

// ─── page ─────────────────────────────────────────────────────────────────────

export default function BaselineStudio() {
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const { data, isLoading, refetch } = useGetBsBaselines();
  const baselines: BsBaseline[] = data?.baselines ?? [];

  return (
    <div className="min-h-[100dvh] w-full overflow-y-auto p-4 md:p-6">
      {/* header */}
      <div className="mb-1 flex items-center gap-2">
        <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
          SOVEREIGNPI
        </span>
      </div>
      <h1 className="text-2xl font-bold text-foreground">Baseline Studio</h1>
      <p className="mb-6 text-sm text-muted-foreground">
        Upload a completed building baseline — AI generates your next baseline, surfaces lessons learned, and builds a risk register from your actual project data.
      </p>

      <div className="space-y-6">
        {/* upload zone */}
        <UploadZone onDone={() => { refetch(); setSelectedId(null); }} />

        {/* baseline list */}
        {isLoading && <Spinner />}
        {!isLoading && baselines.length === 0 && (
          <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border py-12 text-center">
            <FileSpreadsheet className="mb-3 h-10 w-10 text-muted-foreground/30" />
            <p className="text-sm font-medium text-muted-foreground">No baselines uploaded yet</p>
            <p className="mt-1 text-[12px] text-muted-foreground/60">
              Upload a completed project baseline above to get started
            </p>
          </div>
        )}
        {baselines.length > 0 && (
          <div>
            <div className="mb-2 flex items-center gap-2">
              <span className="font-mono text-[10px] font-bold uppercase tracking-widest text-muted-foreground">
                Project Baselines — {baselines.length} uploaded
              </span>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {baselines.map(b => (
                <BaselineCard
                  key={b.id}
                  b={b}
                  selected={selectedId === b.id}
                  onClick={() => setSelectedId(selectedId === b.id ? null : b.id)}
                />
              ))}
            </div>
          </div>
        )}

        {/* detail panel */}
        {selectedId != null && (
          <DetailPanel
            baselineId={selectedId}
            onClose={() => setSelectedId(null)}
          />
        )}
      </div>
    </div>
  );
}
