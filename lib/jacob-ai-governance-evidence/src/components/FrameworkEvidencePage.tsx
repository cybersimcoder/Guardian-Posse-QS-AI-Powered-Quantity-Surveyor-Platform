/**
 * FrameworkEvidencePage.tsx
 * Shared UI for all framework evidence pages.
 * Accepts typed framework data and renders the same
 * family-accordion / per-control-artifact view as the CMMC Registry.
 */
import { useState, useMemo, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Shield, CheckCircle2, AlertTriangle, Clock,
  ChevronDown, ChevronUp, Search, Download, ExternalLink,
  FileSpreadsheet, Printer, Loader2, FileDown,
  BookOpen, ClipboardList, AlertOctagon, AlertCircle, X as DismissIcon,
} from 'lucide-react';
import { getApiBase, apiHeaders } from '@/lib/api';
import {
  downloadEvidenceDoc,
  buildFrameworkBinderDoc,
  buildFrameworkChecklistDoc,
  triggerDownload,
  type BinderFramework,
} from '@/lib/evidenceWordDoc';

// ── Types ─────────────────────────────────────────────────────────────────────

export type ControlStatus = 'MET' | 'PARTIAL' | 'OPEN-POAM' | 'N/A';

export interface FrameworkControl {
  id: string;
  title: string;
  status: ControlStatus;
  mechanism: string;
  gpReceipt: string;
  artifact: string;
  poamId?: string;
}

export interface FrameworkFamily {
  abbrev: string;
  name: string;
  controls: FrameworkControl[];
}

export interface FrameworkMeta {
  /** Retained mappings, never a current customer compliance result. */
  referenceOnly?: boolean;
  id: string;
  name: string;
  version: string;
  description: string;
  accentColor: string;   // CSS hex
  badgeLabel: string;    // e.g. "NIST AI 100-1"
  families: FrameworkFamily[];
  /** Label shown under the posture score banner, e.g. "July 31, 2026" */
  asOfDate?: string;
  /**
   * If set, activates live download buttons (POAM xlsx, Evidence xlsx).
   * Must match the route prefix in api-server, e.g. "fedramp-hub".
   */
  hubId?: string;
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatusChip({ status, referenceOnly }: { status: ControlStatus; referenceOnly?: boolean }) {
  if (referenceOnly) return <span className="rounded border border-border px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">Recorded {status} · reference</span>;
  if (status === 'MET') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-900/40 text-emerald-400 border border-emerald-700/30 whitespace-nowrap">
      <CheckCircle2 className="w-2.5 h-2.5" /> MET
    </span>
  );
  if (status === 'OPEN-POAM') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-yellow-900/40 text-yellow-400 border border-yellow-700/30 whitespace-nowrap">
      <AlertTriangle className="w-2.5 h-2.5" /> OPEN-POAM
    </span>
  );
  if (status === 'N/A') return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-900/40 text-slate-400 border border-slate-700/30 whitespace-nowrap">
      N/A
    </span>
  );
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded bg-orange-900/40 text-orange-400 border border-orange-700/30 whitespace-nowrap">
      <Clock className="w-2.5 h-2.5" /> PARTIAL
    </span>
  );
}

// ── POA&M closure notes panel ────────────────────────────────────────────────

function PoamNotesPanel({
  controlId,
  notes,
  onAdd,
}: {
  controlId: string;
  notes: string[];
  onAdd: (id: string, text: string) => void;
}) {
  const [text, setText] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (!text.trim() || saving) return;
    setSaving(true);
    try { await onAdd(controlId, text); setText(''); }
    finally { setSaving(false); }
  }

  return (
    <div className="mt-3 pt-3 border-t border-border/40">
      {notes.length > 0 && (
        <div className="mb-2 space-y-1">
          {notes.map((n, i) => {
            const [ts, ...rest] = n.split(' — ');
            const noteText = rest.join(' — ');
            const dateStr  = ts ? new Date(ts).toLocaleString(undefined, { dateStyle: 'short', timeStyle: 'short' }) : '';
            return (
              <div key={i} className="flex items-start gap-2">
                {dateStr && (
                  <span className="shrink-0 text-[9px] font-mono text-muted-foreground/60 pt-px">{dateStr}</span>
                )}
                <span className="text-[11px] text-muted-foreground leading-snug">{noteText || n}</span>
              </div>
            );
          })}
        </div>
      )}
      <div className="flex gap-2 items-center">
        <input
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder="Add closure note… (Enter to save)"
          className="flex-1 text-[11px] bg-muted/30 border border-border/60 rounded px-2.5 py-1.5 text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/40"
        />
        <button
          disabled={saving || !text.trim()}
          onClick={submit}
          className="shrink-0 px-3 py-1.5 text-[11px] bg-primary/10 border border-primary/30 text-primary rounded hover:bg-primary/20 transition-all disabled:opacity-40"
        >
          {saving ? '…' : 'Add'}
        </button>
      </div>
    </div>
  );
}

// ── Family accordion block ────────────────────────────────────────────────────

function FamilyBlock({
  family, filter, searchQ, accent, hubId, poamNotes, addNote, fwMeta,
}: {
  family: FrameworkFamily;
  filter: string;
  searchQ: string;
  accent: string;
  hubId?: string;
  poamNotes: Record<string, string[]>;
  addNote: (id: string, text: string) => void;
  fwMeta: { id: string; name: string; version: string; badgeLabel: string; referenceOnly?: boolean };
}) {
  const [open, setOpen] = useState(false);
  const [docxBusy, setDocxBusy] = useState<Record<string, boolean>>({});
  const [docxError, setDocxError] = useState<string | null>(null);

  async function handleDocxDownload(ctrl: FrameworkControl) {
    setDocxBusy(s => ({ ...s, [ctrl.id]: true }));
    setDocxError(null);
    try {
      const safe = ctrl.id.replace(/[^A-Za-z0-9_-]/g, '-');
      const date = new Date().toISOString().slice(0, 10);
      await downloadEvidenceDoc(
        {
          kind: 'framework',
          framework: fwMeta,
          family: { abbrev: family.abbrev, name: family.name },
          control: ctrl,
          poamNotes: poamNotes[ctrl.id] ?? [],
        },
        `gp-evidence-${fwMeta.id}-${safe}-${date}.docx`,
      );
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setDocxError(`Evidence .docx failed: ${msg}`);
    } finally {
      setDocxBusy(s => ({ ...s, [ctrl.id]: false }));
    }
  }

  const total  = family.controls.length;
  const met    = family.controls.filter(c => c.status === 'MET').length;
  const score  = total > 0 ? Math.round((met / total) * 100) : 0;
  const poamCount = family.controls.filter(c => c.status === 'OPEN-POAM').length;

  const filteredControls = useMemo(() => {
    let list = family.controls;
    if (filter !== 'ALL') list = list.filter(c => c.status === filter);
    if (searchQ) {
      const q = searchQ.toLowerCase();
      list = list.filter(c =>
        c.id.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.mechanism.toLowerCase().includes(q) ||
        c.gpReceipt.toLowerCase().includes(q)
      );
    }
    return list;
  }, [family.controls, filter, searchQ]);

  if ((filter !== 'ALL' || searchQ) && filteredControls.length === 0) return null;

  const scoreColor = score >= 95 ? 'text-emerald-400' : score >= 80 ? 'text-yellow-400' : 'text-red-400';
  const barColor   = score >= 95 ? 'bg-emerald-500' : score >= 80 ? 'bg-yellow-500' : 'bg-red-500';

  return (
    <div className="bg-card border border-border rounded-lg overflow-hidden hover:border-primary/30 transition-colors">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-4 p-5 text-left group"
      >
        <div className="p-2 bg-primary/10 rounded shrink-0">
          <Shield className="w-4 h-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            <span className="font-mono text-sm font-bold text-primary">{family.abbrev}</span>
            <span className="text-sm font-semibold text-foreground">{family.name}</span>
            {poamCount > 0 && (
              <span className="text-[10px] font-mono text-yellow-400 bg-yellow-900/20 border border-yellow-700/30 px-1.5 py-0.5 rounded">
                {poamCount} POAM
              </span>
            )}
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1 h-1.5 bg-muted rounded-full overflow-hidden">
              <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${score}%` }} />
            </div>
            <span className={`text-xs font-mono font-bold ${scoreColor} shrink-0`}>{score}%</span>
            <span className="text-xs text-muted-foreground shrink-0">{met}/{total} controls</span>
          </div>
        </div>
        <div className="shrink-0 text-muted-foreground">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </div>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="overflow-hidden"
          >
            <div className="border-t border-border divide-y divide-border">
              {filteredControls.map(ctrl => (
                <div key={ctrl.id} className="p-4 hover:bg-muted/20 transition-colors">
                  <div className="flex items-start gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1 flex-wrap">
                        <code className="text-[11px] font-mono font-bold text-primary">{ctrl.id}</code>
                        <span className="text-sm font-medium text-foreground">{ctrl.title}</span>
                        <StatusChip status={ctrl.status} referenceOnly={fwMeta.referenceOnly} />
                        {ctrl.poamId && (
                          <span className="text-[10px] font-mono text-yellow-400/70">{ctrl.poamId}</span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed mb-2">{ctrl.mechanism}</p>
                      <div className="flex items-center gap-3 flex-wrap">
                        <span
                          className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                          style={{ color: accent, borderColor: `${accent}40`, backgroundColor: `${accent}10` }}
                        >
                          {ctrl.gpReceipt}
                        </span>
                        <span className="text-[10px] text-muted-foreground/70 font-mono">{ctrl.artifact}</span>
                        <button
                          onClick={() => handleDocxDownload(ctrl)}
                          disabled={!!docxBusy[ctrl.id]}
                          title="Download evidence package as Word (.docx) — print-ready binder report"
                          className="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded border border-primary/30 bg-primary/5 text-primary hover:bg-primary/15 hover:border-primary/60 transition-all disabled:opacity-40 disabled:cursor-wait"
                        >
                          {docxBusy[ctrl.id]
                            ? <Loader2 className="w-2.5 h-2.5 animate-spin" />
                            : <FileDown className="w-2.5 h-2.5" />
                          }
                          {docxBusy[ctrl.id] ? 'Building…' : 'Evidence .docx'}
                        </button>
                      </div>
                      {hubId && (ctrl.status === 'PARTIAL' || ctrl.status === 'OPEN-POAM') && (
                        <PoamNotesPanel
                          controlId={ctrl.id}
                          notes={poamNotes[ctrl.id] ?? []}
                          onAdd={addNote}
                        />
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {filteredControls.length === 0 && (
                <div className="p-4 text-center text-sm text-muted-foreground">No controls match the current filter.</div>
              )}
              {/* Visible DOCX failure feedback */}
              {docxError && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="m-4 flex items-start gap-2 text-xs bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-300"
                >
                  <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                  <span className="flex-1">{docxError}</span>
                  <button
                    onClick={() => setDocxError(null)}
                    className="shrink-0 text-red-400 hover:text-red-200"
                    aria-label="Dismiss error"
                  >
                    <DismissIcon className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Main reusable page component ──────────────────────────────────────────────

async function downloadExcel(hubId: string, type: 'poam' | 'evidence', fwId: string) {
  const endpoint = `${getApiBase()}/api/${hubId}/export/${type}.xlsx`;
  const res = await fetch(endpoint, { headers: apiHeaders() });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const blob = await res.blob();
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = `gp-${fwId}-${type}-${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function FrameworkEvidencePage({ fw }: { fw: FrameworkMeta }) {
  const [filter, setFilter]             = useState('ALL');
  const [searchQ, setSearchQ]           = useState('');
  const [dlState, setDlState]           = useState<Record<string, boolean>>({});
  const [poamNotes, setPoamNotes]       = useState<Record<string, string[]>>({});
  const [binderBusy, setBinderBusy]     = useState(false);
  const [checklistBusy, setChecklistBusy] = useState(false);
  const [focusBusy, setFocusBusy]       = useState(false);
  const [binderError, setBinderError]   = useState<string | null>(null);

  // Fetch existing POAM notes from the backend hub when a hubId is wired
  useEffect(() => {
    if (!fw.hubId) return;
    fetch(`${getApiBase()}/api/${fw.hubId}/poam`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then((data: { items: Array<{ controlId: string; notes: string[] }> } | null) => {
        if (!data?.items) return;
        const map: Record<string, string[]> = {};
        data.items.forEach(i => { map[i.controlId] = i.notes; });
        setPoamNotes(map);
      })
      .catch(() => {}); // silent — notes are optional; unauthenticated users see static view
  }, [fw.hubId]);

  function addNote(controlId: string, text: string) {
    if (!fw.hubId || !text.trim()) return;
    fetch(
      `${getApiBase()}/api/${fw.hubId}/poam/${encodeURIComponent(controlId)}/note`,
      {
        method: 'POST',
        headers: { ...apiHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      },
    )
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d) return;
        const ts = new Date().toISOString();
        setPoamNotes(prev => ({
          ...prev,
          [controlId]: [...(prev[controlId] ?? []), `${ts} — ${text}`],
        }));
      })
      .catch(() => {});
  }

  const allControls = fw.families.flatMap(f => f.controls);
  const total   = allControls.length;
  const met     = allControls.filter(c => c.status === 'MET').length;
  const partial = allControls.filter(c => c.status === 'PARTIAL').length;
  const poam    = allControls.filter(c => c.status === 'OPEN-POAM').length;
  const score   = total > 0 ? Math.round((met / total) * 100) : 0;
  const hasOpenItems = partial > 0 || poam > 0;

  // Binder-compatible fw shape (matches BinderFramework)
  const fwBinder: BinderFramework = {
    referenceOnly: fw.referenceOnly,
    id: fw.id, name: fw.name, version: fw.version,
    badgeLabel: fw.badgeLabel, accentColor: fw.accentColor,
    asOfDate: fw.asOfDate,
    families: fw.families,
  };

  async function handleBinderDownload(filterMode: 'ALL' | 'PARTIAL' | 'OPEN-POAM' = 'ALL') {
    const setBusy = filterMode !== 'ALL' ? setFocusBusy : setBinderBusy;
    setBusy(true);
    setBinderError(null);
    try {
      const blob = await buildFrameworkBinderDoc(fwBinder, poamNotes, filterMode);
      const suffix = filterMode !== 'ALL' ? `-${filterMode.toLowerCase().replace('-','_')}` : '';
      await triggerDownload(blob, `gp-binder-${fw.id}${suffix}-${new Date().toISOString().slice(0, 10)}.docx`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBinderError(`Binder generation failed: ${msg}`);
    }
    finally { setBusy(false); }
  }

  async function handleChecklistDownload() {
    setChecklistBusy(true);
    setBinderError(null);
    try {
      const blob = await buildFrameworkChecklistDoc(fwBinder);
      await triggerDownload(blob, `gp-checklist-${fw.id}-${new Date().toISOString().slice(0, 10)}.docx`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      setBinderError(`Checklist generation failed: ${msg}`);
    }
    finally { setChecklistBusy(false); }
  }

  const scoreColor = score >= 95 ? 'text-emerald-400' : score >= 80 ? 'text-yellow-400' : 'text-red-400';
  const barColor   = score >= 95 ? 'bg-emerald-500' : score >= 80 ? 'bg-yellow-500' : 'bg-red-500';

  return (
    <div className="min-h-screen bg-background pt-20 pb-16">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8">

        {/* Header */}
        <div className="mb-8">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div>
              <div className="flex items-center gap-2 mb-2 flex-wrap">
                <span
                  className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                  style={{ color: fw.accentColor, borderColor: `${fw.accentColor}40`, backgroundColor: `${fw.accentColor}12` }}
                >
                  {fw.badgeLabel}
                </span>
                <span className="text-[10px] font-mono text-muted-foreground">{fw.version}</span>
              </div>
              <h1 className="text-2xl font-bold text-foreground mb-1">{fw.name}</h1>
              <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">{fw.description}</p>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              {fw.hubId && (
                <>
                  {(['poam', 'evidence'] as const).map(type => {
                    const key = `${type}`;
                    const busy = dlState[key];
                    return (
                      <button
                        key={type}
                        disabled={busy}
                        onClick={async () => {
                          setDlState(s => ({ ...s, [key]: true }));
                          try { await downloadExcel(fw.hubId!, type, fw.id); }
                          catch (e) { console.error('Download failed', e); }
                          finally { setDlState(s => ({ ...s, [key]: false })); }
                        }}
                        className="flex items-center gap-1.5 px-3 py-2 text-xs border border-border/60 rounded-lg text-muted-foreground hover:text-foreground hover:border-border transition-all disabled:opacity-50"
                        title={type === 'poam' ? 'Download POA&M Excel register' : 'Download Evidence Collection Excel'}
                      >
                        {busy
                          ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          : <FileSpreadsheet className="w-3.5 h-3.5" />
                        }
                        {type === 'poam' ? 'POA&M .xlsx' : 'Evidence .xlsx'}
                      </button>
                    );
                  })}
                </>
              )}
              <button
                onClick={() => window.print()}
                className="flex items-center gap-1.5 px-3 py-2 text-xs border border-border/60 rounded-lg text-muted-foreground hover:text-foreground hover:border-border transition-all"
                title="Print this page"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
          </div>

          {/* Score summary */}
          <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: 'Total Controls', value: String(total), color: 'text-foreground', filterKey: 'ALL' as string | null },
              { label: fw.referenceOnly ? 'Recorded MET' : 'MET', value: String(met), color: fw.referenceOnly ? 'text-muted-foreground' : 'text-emerald-400', filterKey: 'MET' as string | null },
              { label: 'PARTIAL', value: String(partial), color: 'text-orange-400', filterKey: 'PARTIAL' as string | null },
              { label: fw.referenceOnly ? 'Reference mapping ratio' : 'Posture Score', value: `${score}%`, color: fw.referenceOnly ? 'text-muted-foreground' : scoreColor, filterKey: null },
              { label: 'Open POAMs', value: String(poam), color: 'text-yellow-400', filterKey: 'OPEN-POAM' as string | null },
            ].map(s => {
              const isActive = s.filterKey !== null && filter === s.filterKey;
              const isClickable = s.filterKey !== null;
              return isClickable ? (
                <button
                  key={s.label}
                  onClick={() => setFilter(s.filterKey!)}
                  className={`bg-card border rounded-lg p-4 text-center transition-all hover:border-primary/40 hover:bg-primary/5 ${
                    isActive ? 'border-primary/60 bg-primary/10 ring-1 ring-primary/30' : 'border-border'
                  }`}
                  title={`Filter to ${s.label}`}
                >
                  <div className={`text-2xl font-bold font-mono ${s.color} mb-1`}>{s.value}</div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">{s.label}</div>
                </button>
              ) : (
                <div key={s.label} className="bg-card border border-border rounded-lg p-4 text-center">
                  <div className={`text-2xl font-bold font-mono ${s.color} mb-1`}>{s.value}</div>
                  <div className="text-[10px] text-muted-foreground font-mono uppercase tracking-wider">{s.label}</div>
                </div>
              );
            })}
          </div>

          {/* Overall progress bar */}
          <div className="mt-4 h-2 bg-muted rounded-full overflow-hidden">
            <div className={`h-full ${barColor} rounded-full transition-all`} style={{ width: `${score}%` }} />
          </div>

          {/* Static-data provenance label */}
          <p className="mt-2 text-[11px] text-muted-foreground font-mono">
            {fw.referenceOnly ? 'Retained reference only — not a customer assessment. ' : ''}Per evidence mapping as of {fw.asOfDate ?? 'current build'} · Ratios computed from static control arrays in this file
          </p>
        </div>

        {/* ── Binder Tools ──────────────────────────────────────────────── */}
        <div className="mb-6 rounded-xl border border-border/50 bg-card/50 p-4">
          <div className="flex items-center gap-2 mb-3">
            <BookOpen className="w-3.5 h-3.5 text-primary/70" />
            <span className="text-xs font-semibold text-foreground/80 uppercase tracking-wider">Binder Tools</span>
            <span className="text-[10px] text-muted-foreground">— generate print-ready Word documents for your compliance binder</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {/* Complete Binder */}
            <button
              onClick={() => handleBinderDownload('ALL')}
              disabled={binderBusy}
              title="Complete Evidence Binder — one Word document with cover page, evidence index, per-family dividers, all controls, POA&M register, and attestation. Ready to print."
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-primary/40 bg-primary/5 text-primary hover:bg-primary/15 hover:border-primary/70 rounded-lg transition-all disabled:opacity-40 disabled:cursor-wait"
            >
              {binderBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <BookOpen className="w-3.5 h-3.5" />}
              {binderBusy ? 'Building Binder…' : 'Complete Binder .docx'}
            </button>

            {/* Evidence Checklist */}
            <button
              onClick={handleChecklistDownload}
              disabled={checklistBusy}
              title="Evidence Collection Checklist — landscape Word document with one checkbox row per control. Use to track artifact collection as you assemble the binder."
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border/60 bg-card text-muted-foreground hover:text-foreground hover:border-border rounded-lg transition-all disabled:opacity-40 disabled:cursor-wait"
            >
              {checklistBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ClipboardList className="w-3.5 h-3.5" />}
              {checklistBusy ? 'Building Checklist…' : 'Evidence Checklist .docx'}
            </button>

            {/* Open Items Focus Package — only visible if there are open items */}
            {hasOpenItems && (
              <button
                onClick={() => handleBinderDownload('OPEN-POAM')}
                disabled={focusBusy}
                title={`Open Items Focus Package — isolated binder document for the ${poam} open POA&M and ${partial} partial control(s). Designed for the remediation team.`}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-amber-500/40 bg-amber-500/5 text-amber-400 hover:bg-amber-500/15 hover:border-amber-500/70 rounded-lg transition-all disabled:opacity-40 disabled:cursor-wait"
              >
                {focusBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <AlertOctagon className="w-3.5 h-3.5" />}
                {focusBusy
                  ? 'Building Package…'
                  : `Open Items Package .docx (${partial + poam})`}
              </button>
            )}
          </div>
          <p className="mt-2.5 text-[10px] text-muted-foreground">
            <strong>Complete Binder</strong> — cover · index · family dividers · per-control pages · POA&amp;M register · attestation · signature block&nbsp;&nbsp;·&nbsp;&nbsp;
            <strong>Checklist</strong> — landscape, checkbox per control, reviewer initials + date columns&nbsp;&nbsp;·&nbsp;&nbsp;
            <strong>Open Items</strong> — remediation-focused sub-binder for PARTIAL &amp; POA&amp;M controls only
          </p>
          {/* Visible DOCX error feedback */}
          {binderError && (
            <div
              role="alert"
              aria-live="assertive"
              className="mt-3 flex items-start gap-2 text-xs bg-red-500/10 border border-red-500/30 rounded-lg p-3 text-red-300"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span className="flex-1">{binderError}</span>
              <button
                onClick={() => setBinderError(null)}
                className="shrink-0 text-red-400 hover:text-red-200"
                aria-label="Dismiss binder error"
              >
                <DismissIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 mb-6">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search controls, mechanisms, receipts…"
              value={searchQ}
              onChange={e => setSearchQ(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-muted/30 border border-border/60 rounded-lg text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary/40"
            />
          </div>
          <div className="flex gap-1.5">
            {['ALL', 'MET', 'PARTIAL', 'OPEN-POAM'].map(f => (
              <button
                key={f}
                onClick={() => setFilter(f)}
                className={`px-3 py-2 text-[11px] font-mono rounded-lg border transition-all ${
                  filter === f
                    ? 'border-primary/50 bg-primary/10 text-primary'
                    : 'border-border/60 text-muted-foreground hover:text-foreground hover:border-border'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {/* Family blocks */}
        <div className="space-y-3">
          {fw.families.map(fam => (
            <FamilyBlock
              key={fam.abbrev}
              family={fam}
              filter={filter}
              searchQ={searchQ}
              accent={fw.accentColor}
              hubId={fw.hubId}
              poamNotes={poamNotes}
              addNote={addNote}
              fwMeta={{ id: fw.id, name: fw.name, version: fw.version, badgeLabel: fw.badgeLabel, referenceOnly: fw.referenceOnly }}
            />
          ))}
        </div>

        {/* Footer note */}
        <div className="mt-8 rounded-lg border border-border/40 bg-muted/10 p-4 text-[11px] text-muted-foreground leading-relaxed">
          <strong className="text-foreground">GP Receipt Primitives</strong> — Each control row
          lists the Guardian Posse cryptographic receipt code that closes the evidence chain
          for that requirement. Receipts are CRTA-anchored, HMAC-keyed, and tamper-evident.
          Contact your C3PAO or assessor to receive the full artifact package.
        </div>
      </div>
    </div>
  );
}
