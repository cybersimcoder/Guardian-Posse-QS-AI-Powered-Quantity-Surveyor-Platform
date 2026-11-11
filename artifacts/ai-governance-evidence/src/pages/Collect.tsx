/**
 * FAM-EVC — Evidence Collection Chain  (GP-#1448–#1457)
 *
 * Evidence Collector — the fastest path from control gap to captured proof.
 *
 * Three panels:
 *   Left  — Evidence Feed (EVFD-CR, GP-#1449): last 50 captures, newest first
 *   Middle — Quick Capture (EVCC-CR, GP-#1448): 4 fields, instant submit
 *   Right  — Gap Patrol (EVGP-CR, GP-#1451): controls needing evidence, click-to-fill
 *
 * Top bar: health ring (EVHL-CR), Snapshot button (EVSS-CR), Export Pack (EVPK-CR)
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Shield, Zap, AlertTriangle, CheckCircle2, Clock, Search,
  Download, Camera, ChevronRight, RefreshCw, Filter, X,
  Package, Activity, Layers, FileText, Terminal, Settings,
  TestTube2, ScrollText, Info,
} from 'lucide-react';
import { getApiBase } from '@/lib/api';
import { getToken } from '@/lib/auth';
import { downloadEvidencePack, evidencePackFailureMessage } from '@/lib/evidencePackDownload';
import EvidenceChainStatus from '@/components/EvidenceChainStatus';

// ─── Types ────────────────────────────────────────────────────────────────────

type ArtifactType = 'note' | 'screenshot' | 'log' | 'config' | 'procedure' | 'test-result' | 'policy';

interface EvidenceCapture {
  id:           string;
  controlId:    string;
  controlTitle: string;
  family:       string;
  artifact:     string;
  artifactType: ArtifactType;
  author:       string;
  note:         string;
  ts:           string;
  hash:         string;
  evccTag:      string;
  source?:      string;
  sourcePage?:  string;
}

interface GapItem {
  controlId:    string;
  controlTitle: string;
  family:       string;
  status:       string;
  daysSince:    number | null;
}

interface HealthData {
  controlsCovered: number;
  total:           number;
  percent:         number;
  familyHealth:    { abbrev: string; covered: number; total: number }[];
}

// ─── Constants ────────────────────────────────────────────────────────────────

const FAMILY_COLORS: Record<string, string> = {
  AC:'#6366f1', AU:'#8b5cf6', AT:'#a78bfa', CM:'#3b82f6', CA:'#0ea5e9',
  IA:'#14b8a6', IR:'#22c55e', MA:'#84cc16', MP:'#eab308', PE:'#f97316',
  PS:'#ef4444', RA:'#ec4899', SC:'#f43f5e', SI:'#06b6d4',
};

const ARTIFACT_ICONS: Record<ArtifactType, React.ElementType> = {
  note:         FileText,
  screenshot:   Camera,
  log:          Terminal,
  config:       Settings,
  procedure:    ScrollText,
  'test-result':TestTube2,
  policy:       Layers,
};

const ARTIFACT_TYPE_LABELS: Record<ArtifactType, string> = {
  note:         'Note',
  screenshot:   'Screenshot',
  log:          'Log',
  config:       'Config',
  procedure:    'Procedure',
  'test-result':'Test Result',
  policy:       'Policy',
};

const ALL_ARTIFACT_TYPES: ArtifactType[] = [
  'note','screenshot','log','config','procedure','test-result','policy',
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function timeAgo(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60)  return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60)  return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24)  return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
}

function familyColor(abbrev: string): string {
  return FAMILY_COLORS[abbrev] ?? '#6b7280';
}

function healthColor(pct: number): string {
  if (pct >= 70) return '#22c55e';
  if (pct >= 30) return '#f59e0b';
  return '#ef4444';
}

function authHeaders(): Record<string, string> {
  const t = getToken();
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (t) h['Authorization'] = `Bearer ${t}`;
  return h;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function HealthRing({ pct, size = 56 }: { pct: number; size?: number }) {
  const r   = (size - 8) / 2;
  const circ = 2 * Math.PI * r;
  const dash = (pct / 100) * circ;
  const col  = healthColor(pct);

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={5}
          stroke="rgba(255,255,255,0.08)" />
        <circle cx={size/2} cy={size/2} r={r} fill="none" strokeWidth={5}
          stroke={col} strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          style={{ transition: 'stroke-dasharray 0.6s ease' }} />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="text-[11px] font-bold font-mono" style={{ color: col }}>{pct}%</span>
      </div>
    </div>
  );
}

function FamilyBadge({ abbrev }: { abbrev: string }) {
  return (
    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold font-mono"
      style={{ background: familyColor(abbrev) + '22', color: familyColor(abbrev), border: `1px solid ${familyColor(abbrev)}44` }}>
      {abbrev}
    </span>
  );
}

function TypeChip({ type }: { type: ArtifactType }) {
  const Icon = ARTIFACT_ICONS[type] ?? FileText;
  return (
    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-mono bg-white/5 text-white/50 border border-white/10">
      <Icon className="w-2.5 h-2.5" />
      {ARTIFACT_TYPE_LABELS[type]}
    </span>
  );
}

function SourceBadge({ source, sourcePage }: { source?: string; sourcePage?: string }) {
  if (!source || source === 'manual') return null;
  const label = source === 'spiderclaw'
    ? `SC${sourcePage ? ` · ${sourcePage.replace('cmmc-', '').replace('-coach', '')}` : ''}`
    : source;
  return (
    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[9px] font-mono bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
      ↗ {label}
    </span>
  );
}

function FeedItem({ cap, flash }: { cap: EvidenceCapture; flash: boolean }) {
  return (
    <div className={`group px-3 py-2.5 border-b border-white/5 hover:bg-white/[0.03] transition-all ${
      flash ? 'bg-green-500/10 animate-pulse' : ''
    }`}>
      <div className="flex items-start gap-2">
        <FamilyBadge abbrev={cap.family} />
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-mono text-white/70 truncate">{cap.controlId}</span>
            <TypeChip type={cap.artifactType} />
            <SourceBadge source={cap.source} sourcePage={cap.sourcePage} />
          </div>
          <p className="text-xs text-white/50 truncate mt-0.5">{cap.artifact}</p>
          <div className="flex items-center gap-2 mt-1">
            <span className="text-[10px] text-white/30 font-mono">{cap.author}</span>
            <span className="text-[10px] text-white/20">·</span>
            <span className="text-[10px] text-white/30">{timeAgo(cap.ts)}</span>
            <span className="text-[10px] text-white/20">·</span>
            <span className="text-[10px] text-primary/50 font-mono">{cap.evccTag.slice(0, 8)}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Collect() {
  const base = getApiBase();

  // ── Data state ──
  const [feed,   setFeed]   = useState<EvidenceCapture[]>([]);
  const [gaps,   setGaps]   = useState<GapItem[]>([]);
  const [health, setHealth] = useState<HealthData | null>(null);
  const [loading, setLoading] = useState(true);

  // ── Flash set for newly captured IDs ──
  const [flashIds, setFlashIds] = useState<Set<string>>(new Set());

  // ── Capture form ──
  const [controlInput, setControlInput] = useState('');
  const [controlSuggestions, setControlSuggestions] = useState<{id:string;title:string;family:string}[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [artifactType, setArtifactType] = useState<ArtifactType>('note');
  const [artifact,  setArtifact]  = useState('');
  const [author,    setAuthor]    = useState(() => localStorage.getItem('evc-author') ?? '');
  const [noteText,  setNoteText]  = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitMsg,  setSubmitMsg]  = useState<{ ok: boolean; text: string } | null>(null);

  // ── Search/filter ──
  const [searchQ,   setSearchQ]   = useState('');
  const [filterFam, setFilterFam] = useState('');

  // ── Snapshot / pack ──
  const [snapshotting, setSnapshotting] = useState(false);
  const [snapshotMsg,  setSnapshotMsg]  = useState('');
  const [exporting, setExporting] = useState(false);
  const [packFeedback, setPackFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const packInFlight = useRef(false);

  // ── All controls for autocomplete ──
  const [allControls, setAllControls] = useState<{id:string;title:string;family:string}[]>([]);
  const controlInputRef = useRef<HTMLInputElement>(null);

  // ── Load data ──
  const loadAll = useCallback(async () => {
    try {
      const [feedR, healthR, gapsR] = await Promise.all([
        fetch(`${base}/api/otcomply/intelligence/evidence/feed`),
        fetch(`${base}/api/otcomply/intelligence/evidence/health`),
        fetch(`${base}/api/otcomply/intelligence/evidence/gaps`),
      ]);
      if (feedR.ok)   { const d = await feedR.json();   setFeed(d.feed ?? []); }
      if (healthR.ok) { const d = await healthR.json(); setHealth(d); }
      if (gapsR.ok)   { const d = await gapsR.json();   setGaps(d.gaps ?? []); }
    } catch { /* silent */ }
    finally { setLoading(false); }
  }, [base]);

  // ── Load control registry for autocomplete ──
  useEffect(() => {
    fetch(`${base}/api/otcomply/intelligence/control-registry`)
      .then(r => r.json())
      .then((d: { families?: { abbrev: string; controls: { id: string; title: string }[] }[] }) => {
        const all: { id: string; title: string; family: string }[] = [];
        for (const f of d.families ?? [])
          for (const c of f.controls) all.push({ id: c.id, title: c.title, family: f.abbrev });
        setAllControls(all);
      })
      .catch(() => {});
  }, [base]);

  useEffect(() => { loadAll(); }, [loadAll]);
  // Auto-refresh feed every 20s
  useEffect(() => {
    const t = setInterval(loadAll, 20_000);
    return () => clearInterval(t);
  }, [loadAll]);

  // ── Control autocomplete ──
  useEffect(() => {
    if (!controlInput.trim()) { setControlSuggestions([]); return; }
    const q = controlInput.toLowerCase();
    const matches = allControls
      .filter(c => c.id.toLowerCase().includes(q) || c.title.toLowerCase().includes(q))
      .slice(0, 8);
    setControlSuggestions(matches);
  }, [controlInput, allControls]);

  // ── Capture submit ──
  async function handleCapture(e: React.FormEvent) {
    e.preventDefault();
    if (!controlInput.trim() || !artifact.trim() || !author.trim()) {
      setSubmitMsg({ ok: false, text: 'Control ID, artifact, and author are required.' });
      return;
    }
    setSubmitting(true);
    setSubmitMsg(null);
    try {
      localStorage.setItem('evc-author', author);
      const r = await fetch(`${base}/api/otcomply/intelligence/evidence/capture`, {
        method:  'POST',
        headers: authHeaders(),
        body:    JSON.stringify({ controlId: controlInput.trim(), artifact, artifactType, author, note: noteText }),
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        const bridgeMessage = d.evidenceLinkState === 'accepted'
          ? 'Linked to the CMMC evidence registry; reviewer completion remains unchanged.'
          : 'Capture sealed; no registry link was returned.';
        setSubmitMsg({ ok: true, text: `Captured · EVCC ${d.receipt?.tag?.slice(0, 8)}… · ${bridgeMessage}` });
        // Flash the new item
        const newId = d.capture?.id;
        if (newId) {
          setFlashIds(s => new Set(s).add(newId));
          setTimeout(() => setFlashIds(s => { const n = new Set(s); n.delete(newId); return n; }), 2500);
        }
        // Reset form (keep author + type)
        setControlInput('');
        setArtifact('');
        setNoteText('');
        setControlSuggestions([]);
        await loadAll();
      } else {
        setSubmitMsg({ ok: false, text: d.error ?? 'Capture failed.' });
      }
    } catch {
      setSubmitMsg({ ok: false, text: 'Network error.' });
    } finally {
      setSubmitting(false);
    }
  }

  // ── Snapshot ──
  async function handleSnapshot() {
    setSnapshotting(true);
    setSnapshotMsg('');
    try {
      const r = await fetch(`${base}/api/otcomply/intelligence/evidence/snapshot`, {
        method: 'POST', headers: authHeaders(), body: '{}',
      });
      const d = await r.json();
      if (r.ok && d.ok) {
        setSnapshotMsg(`Snapshot saved — EVSS-CR ${d.snapshot?.evssTag?.slice(0, 8)}…`);
      } else {
        setSnapshotMsg(d.error ?? 'Snapshot failed.');
      }
    } catch {
      setSnapshotMsg('Network error.');
    } finally {
      setSnapshotting(false);
      setTimeout(() => setSnapshotMsg(''), 4000);
    }
  }

  // ── Pack download ──
  async function handlePack() {
    if (packInFlight.current) return;
    packInFlight.current = true;
    setExporting(true);
    setPackFeedback(null);
    try {
      await downloadEvidencePack(`${base}/api/otcomply/intelligence/evidence/pack`, authHeaders());
      setPackFeedback({ ok: true, text: "Download requested. Check your browser's downloads." });
    } catch (error) {
      setPackFeedback({ ok: false, text: evidencePackFailureMessage(error) });
    } finally {
      packInFlight.current = false;
      setExporting(false);
    }
  }

  // ── Filtered feed ──
  const displayFeed = feed.filter(c => {
    if (filterFam && c.family !== filterFam) return false;
    if (searchQ) {
      const q = searchQ.toLowerCase();
      return c.controlId.toLowerCase().includes(q) ||
             c.controlTitle.toLowerCase().includes(q) ||
             c.artifact.toLowerCase().includes(q) ||
             c.author.toLowerCase().includes(q);
    }
    return true;
  });

  // ── Gap count for header badge ──
  const gapCount = gaps.length;

  // ─── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-background text-foreground pt-16">

      {/* ── Top bar ──────────────────────────────────────────────────────── */}
      <div className="sticky top-16 z-30 border-b border-border/40 bg-background/90 backdrop-blur-xl">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-3 flex items-center gap-4 flex-wrap">

          {/* Title + receipt badge */}
          <div className="flex items-center gap-3 shrink-0">
            <Shield className="w-5 h-5 text-primary" />
            <div>
              <h1 className="text-sm font-semibold text-foreground leading-none">Evidence Collector</h1>
              <p className="text-[10px] text-muted-foreground font-mono mt-0.5">FAM-EVC · GP-#1448–#1457</p>
            </div>
            <span className="hidden sm:inline px-1.5 py-0.5 rounded text-[9px] font-mono bg-primary/10 text-primary border border-primary/20">
              EVCC-CR
            </span>
          </div>

          {/* Health ring */}
          {health && (
            <div className="flex items-center gap-2.5">
              <HealthRing pct={health.percent} size={44} />
              <div>
                <p className="text-[11px] font-semibold text-foreground leading-none">
                  {health.controlsCovered}/{health.total} controls
                </p>
                <p className="text-[10px] text-muted-foreground mt-0.5">evidence coverage</p>
              </div>
            </div>
          )}

          {/* Gap badge */}
          {gapCount > 0 && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-red-500/10 border border-red-500/20">
              <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0" />
              <span className="text-xs font-semibold text-red-400">{gapCount} gaps</span>
            </div>
          )}

          <div className="flex-1" />

          {/* Snapshot + Pack buttons */}
          <div className="flex items-center gap-2">
            {snapshotMsg && (
              <span className="text-[10px] text-green-400 font-mono hidden sm:inline">{snapshotMsg}</span>
            )}
            <button onClick={handleSnapshot} disabled={snapshotting}
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs border border-border/50 rounded hover:bg-muted/40 transition-all disabled:opacity-50">
              <Camera className={`w-3.5 h-3.5 ${snapshotting ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Snapshot</span>
            </button>
            <button onClick={handlePack} disabled={exporting} aria-busy={exporting} aria-label="Export Pack"
              className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-primary text-primary-foreground rounded hover:bg-primary/90 transition-all disabled:opacity-50">
              {exporting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Download className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{exporting ? 'Exporting…' : 'Export Pack'}</span>
            </button>
            <button onClick={loadAll}
              title="Refresh"
              className="p-1.5 text-muted-foreground border border-border/50 rounded hover:bg-muted/40 transition-all">
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 pt-6">
        {packFeedback && (
          <div role={packFeedback.ok ? 'status' : 'alert'}
            className={`mb-4 rounded border px-4 py-3 text-sm ${packFeedback.ok ? 'border-primary/40 text-primary' : 'border-red-500/40 text-red-400'}`}>
            {packFeedback.text}
          </div>
        )}
        <EvidenceChainStatus />
      </div>

      {/* ── Main three-column layout ─────────────────────────────────────── */}
      <div className="max-w-[1400px] mx-auto px-4 sm:px-6 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px_300px] gap-6">

          {/* ── LEFT: Evidence Feed ──────────────────────────────────────── */}
          <div className="flex flex-col min-h-[600px] rounded-xl border border-border/40 bg-card/30 overflow-hidden">
            {/* Feed header */}
            <div className="px-4 py-3 border-b border-border/30 flex items-center gap-3">
              <Activity className="w-4 h-4 text-primary shrink-0" />
              <span className="text-sm font-semibold">Evidence Feed</span>
              <span className="text-[10px] font-mono text-muted-foreground">EVFD-CR GP-#1449</span>
              <span className="ml-auto text-[11px] text-muted-foreground font-mono">{feed.length} total</span>
            </div>

            {/* Search + filter bar */}
            <div className="px-3 py-2 border-b border-border/20 flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/50" />
                <input
                  value={searchQ} onChange={e => setSearchQ(e.target.value)}
                  placeholder="Search captures…"
                  className="w-full pl-8 pr-3 py-1.5 text-xs bg-white/5 border border-border/30 rounded focus:outline-none focus:border-primary/40 placeholder:text-muted-foreground/40"
                />
                {searchQ && (
                  <button onClick={() => setSearchQ('')} className="absolute right-2.5 top-1/2 -translate-y-1/2">
                    <X className="w-3 h-3 text-muted-foreground/50" />
                  </button>
                )}
              </div>
              <select value={filterFam} onChange={e => setFilterFam(e.target.value)}
                className="px-2 py-1.5 text-xs bg-white/5 border border-border/30 rounded focus:outline-none">
                <option value="">All families</option>
                {Object.keys(FAMILY_COLORS).map(f => (
                  <option key={f} value={f}>{f}</option>
                ))}
              </select>
            </div>

            {/* Feed list */}
            <div className="flex-1 overflow-y-auto">
              {loading && (
                <div className="flex items-center justify-center h-32 text-muted-foreground/40 text-sm gap-2">
                  <RefreshCw className="w-4 h-4 animate-spin" /> Loading…
                </div>
              )}
              {!loading && displayFeed.length === 0 && (
                <div className="flex flex-col items-center justify-center h-40 text-center px-6 gap-3">
                  <Shield className="w-8 h-8 text-muted-foreground/20" />
                  <p className="text-sm text-muted-foreground">No captures yet.</p>
                  <p className="text-xs text-muted-foreground/60">Use the Quick Capture form to log your first evidence artifact.</p>
                </div>
              )}
              {displayFeed.map(cap => (
                <FeedItem key={cap.id} cap={cap} flash={flashIds.has(cap.id)} />
              ))}
            </div>

            {/* Family health mini-grid */}
            {health && (
              <div className="px-3 py-2 border-t border-border/20 bg-white/[0.02]">
                <p className="text-[9px] text-muted-foreground/50 font-mono mb-1.5 uppercase tracking-wider">Family Coverage (90d)</p>
                <div className="grid grid-cols-7 gap-1">
                  {health.familyHealth.map(fh => {
                    const pct = Math.round((fh.covered / fh.total) * 100);
                    return (
                      <div key={fh.abbrev} className="flex flex-col items-center gap-0.5 cursor-pointer"
                        onClick={() => setFilterFam(filterFam === fh.abbrev ? '' : fh.abbrev)}
                        title={`${fh.abbrev}: ${fh.covered}/${fh.total}`}>
                        <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
                          <div className="h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, background: familyColor(fh.abbrev) }} />
                        </div>
                        <span className="text-[9px] font-mono" style={{ color: familyColor(fh.abbrev) }}>{fh.abbrev}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ── MIDDLE: Quick Capture ────────────────────────────────────── */}
          <div className="flex flex-col rounded-xl border border-border/40 bg-card/30 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/30 flex items-center gap-3">
              <Zap className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="text-sm font-semibold">Quick Capture</span>
              <span className="text-[10px] font-mono text-muted-foreground">EVCC-CR GP-#1448</span>
            </div>

            <form onSubmit={handleCapture} className="flex-1 p-4 flex flex-col gap-4">

              {/* Control search */}
              <div className="relative">
                <label className="block text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                  Control ID
                </label>
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground/40 pointer-events-none" />
                  <input
                    ref={controlInputRef}
                    value={controlInput}
                    onChange={e => { setControlInput(e.target.value); setShowSuggestions(true); }}
                    onFocus={() => setShowSuggestions(true)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
                    placeholder="AC.L2-3.1.1 or 'access'…"
                    autoComplete="off"
                    className="w-full pl-8 pr-3 py-2 text-sm bg-white/5 border border-border/40 rounded-lg focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/40"
                  />
                  {controlInput && (
                    <button type="button" onClick={() => { setControlInput(''); setControlSuggestions([]); }}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2">
                      <X className="w-3.5 h-3.5 text-muted-foreground/50" />
                    </button>
                  )}
                </div>

                {/* Suggestions dropdown */}
                {showSuggestions && controlSuggestions.length > 0 && (
                  <div className="absolute top-full left-0 right-0 z-50 mt-1 rounded-lg border border-border/40 bg-background shadow-2xl overflow-hidden">
                    {controlSuggestions.map(s => (
                      <button key={s.id} type="button"
                        onMouseDown={() => { setControlInput(s.id); setShowSuggestions(false); setControlSuggestions([]); }}
                        className="w-full flex items-center gap-2 px-3 py-2 text-left hover:bg-white/5 transition-colors border-b border-border/20 last:border-0">
                        <FamilyBadge abbrev={s.family} />
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-foreground">{s.id}</p>
                          <p className="text-[10px] text-muted-foreground truncate">{s.title}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Artifact type */}
              <div>
                <label className="block text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                  Artifact Type
                </label>
                <div className="grid grid-cols-4 gap-1">
                  {ALL_ARTIFACT_TYPES.map(t => {
                    const Icon = ARTIFACT_ICONS[t];
                    const active = artifactType === t;
                    return (
                      <button key={t} type="button" onClick={() => setArtifactType(t)}
                        className={`flex flex-col items-center gap-1 p-2 rounded-lg text-[9px] font-mono border transition-all ${
                          active
                            ? 'bg-primary/15 border-primary/40 text-primary'
                            : 'bg-white/3 border-border/30 text-muted-foreground hover:bg-white/5 hover:text-foreground'
                        }`}>
                        <Icon className="w-3.5 h-3.5" />
                        {ARTIFACT_TYPE_LABELS[t].replace(' ', '\n')}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Artifact description */}
              <div>
                <label className="block text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                  Artifact Description <span className="text-red-400">*</span>
                </label>
                <input value={artifact} onChange={e => setArtifact(e.target.value)}
                  placeholder="e.g. Quarterly access review log exported from Clerk"
                  className="w-full px-3 py-2 text-sm bg-white/5 border border-border/40 rounded-lg focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/40"
                />
              </div>

              {/* Author */}
              <div>
                <label className="block text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                  Author <span className="text-red-400">*</span>
                </label>
                <input value={author} onChange={e => setAuthor(e.target.value)}
                  placeholder="engineer@company.com"
                  className="w-full px-3 py-2 text-sm bg-white/5 border border-border/40 rounded-lg focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/40"
                />
              </div>

              {/* Optional note */}
              <div>
                <label className="block text-[10px] font-medium text-muted-foreground uppercase tracking-wider mb-1.5">
                  Note <span className="text-muted-foreground/40">(optional)</span>
                </label>
                <textarea value={noteText} onChange={e => setNoteText(e.target.value)}
                  rows={3}
                  placeholder="Additional context, limitations, or reviewer instructions…"
                  className="w-full px-3 py-2 text-sm bg-white/5 border border-border/40 rounded-lg focus:outline-none focus:border-primary/50 placeholder:text-muted-foreground/40 resize-none"
                />
              </div>

              {/* Submit */}
              <div className="mt-auto pt-2">
                {submitMsg && (
                  <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-xs mb-3 ${
                    submitMsg.ok
                      ? 'bg-green-500/10 border border-green-500/20 text-green-400'
                      : 'bg-red-500/10 border border-red-500/20 text-red-400'
                  }`}>
                    {submitMsg.ok
                      ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      : <AlertTriangle className="w-3.5 h-3.5 shrink-0" />}
                    {submitMsg.text}
                  </div>
                )}
                <button type="submit" disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-all disabled:opacity-50">
                  {submitting
                    ? <><RefreshCw className="w-4 h-4 animate-spin" /> Capturing…</>
                    : <><Zap className="w-4 h-4" /> Capture Evidence</>
                  }
                </button>
              </div>

              {/* Invention footer */}
              <div className="flex items-start gap-2 px-3 py-2 rounded-lg bg-white/3 border border-border/20 mt-1">
                <Info className="w-3.5 h-3.5 text-muted-foreground/40 shrink-0 mt-0.5" />
                <p className="text-[10px] text-muted-foreground/50 font-mono leading-relaxed">
                  Every capture is CRTA-chained. Hash + EVCC-CR tag stored per GP-#1448.
                  Author is persisted locally for convenience.
                </p>
              </div>
            </form>
          </div>

          {/* ── RIGHT: Gap Patrol ────────────────────────────────────────── */}
          <div className="flex flex-col rounded-xl border border-border/40 bg-card/30 overflow-hidden">
            <div className="px-4 py-3 border-b border-border/30 flex items-center gap-3">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" />
              <span className="text-sm font-semibold">Gap Patrol</span>
              <span className="text-[10px] font-mono text-muted-foreground">EVGP-CR GP-#1451</span>
              {gapCount > 0 && (
                <span className="ml-auto inline-flex items-center justify-center w-5 h-5 rounded-full bg-red-500/20 text-red-400 text-[10px] font-bold">
                  {gapCount > 99 ? '99+' : gapCount}
                </span>
              )}
            </div>

            {/* Gap filter by family */}
            <div className="px-3 py-2 border-b border-border/20 flex items-center gap-2">
              <Filter className="w-3 h-3 text-muted-foreground/40 shrink-0" />
              <select className="flex-1 text-xs bg-white/5 border border-border/30 rounded px-2 py-1 focus:outline-none"
                onChange={e => {
                  const fam = e.target.value;
                  setFilterFam(fam);
                }}>
                <option value="">All families</option>
                {Object.keys(FAMILY_COLORS).map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </div>

            <div className="flex-1 overflow-y-auto">
              {gaps.length === 0 && !loading && (
                <div className="flex flex-col items-center justify-center h-40 gap-3 px-6 text-center">
                  <CheckCircle2 className="w-8 h-8 text-green-500/40" />
                  <p className="text-sm text-muted-foreground">All controls have recent evidence!</p>
                  <p className="text-xs text-muted-foreground/60">No gaps within 30 days.</p>
                </div>
              )}
              {gaps.map(gap => (
                <button key={gap.controlId} type="button"
                  onClick={() => {
                    setControlInput(gap.controlId);
                    setShowSuggestions(false);
                    controlInputRef.current?.focus();
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className="w-full flex items-start gap-2.5 px-3 py-2.5 border-b border-white/5 hover:bg-white/[0.04] transition-colors text-left group">
                  <FamilyBadge abbrev={gap.family} />
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-mono text-white/70">{gap.controlId}</p>
                    <p className="text-[10px] text-white/40 truncate mt-0.5">{gap.controlTitle}</p>
                    <div className="flex items-center gap-1.5 mt-1">
                      {gap.daysSince === null ? (
                        <span className="text-[9px] font-mono text-red-400/80">Never captured</span>
                      ) : (
                        <>
                          <Clock className="w-2.5 h-2.5 text-amber-400/60 shrink-0" />
                          <span className="text-[9px] font-mono text-amber-400/80">{gap.daysSince}d ago</span>
                        </>
                      )}
                      {gap.status === 'OPEN-POAM' && (
                        <span className="text-[9px] font-mono text-red-400/60 border border-red-500/20 px-1 rounded">POAM</span>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-3.5 h-3.5 text-white/20 group-hover:text-primary/60 shrink-0 mt-1 transition-colors" />
                </button>
              ))}
            </div>

            {/* Gap Patrol receipt footer */}
            <div className="px-3 py-2 border-t border-border/20 bg-white/[0.02]">
              <p className="text-[9px] text-muted-foreground/40 font-mono">
                Patrol threshold: 30 days · Click any gap to pre-fill Quick Capture
              </p>
            </div>
          </div>

        </div>

        {/* ── Invention strip ──────────────────────────────────────────────── */}
        <div className="mt-6 grid grid-cols-2 sm:grid-cols-5 gap-2">
          {[
            { id:'EVCC-CR', gp:'#1448', label:'Capture Confirm' },
            { id:'EVFD-CR', gp:'#1449', label:'Evidence Feed' },
            { id:'EVHL-CR', gp:'#1450', label:'Health Ledger' },
            { id:'EVGP-CR', gp:'#1451', label:'Gap Patrol' },
            { id:'EVSS-CR', gp:'#1452', label:'Snapshot' },
            { id:'EVPK-CR', gp:'#1453', label:'Evidence Pack' },
            { id:'EVSF-CR', gp:'#1454', label:'Search & Filter' },
            { id:'EVTL-CR', gp:'#1455', label:'Timeline' },
            { id:'EVDS-CR', gp:'#1456', label:'Display Standard' },
            { id:'EVCR-SD', gp:'#1457', label:'Chain Declaration' },
          ].map(inv => (
            <div key={inv.id}
              className="flex flex-col gap-1 px-3 py-2 rounded-lg border border-border/30 bg-white/[0.02]">
              <span className="text-[10px] font-bold font-mono text-primary">{inv.id}</span>
              <span className="text-[10px] text-muted-foreground/70 font-mono">GP-{inv.gp}</span>
              <span className="text-[10px] text-muted-foreground/50">{inv.label}</span>
            </div>
          ))}
        </div>

      </div>
    </div>
  );
}
