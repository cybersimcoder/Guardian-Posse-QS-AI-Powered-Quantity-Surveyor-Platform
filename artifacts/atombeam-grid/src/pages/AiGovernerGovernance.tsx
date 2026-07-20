// AiGovernerGovernance.tsx
// AI Governer — Governance Layer Access Console
// Live feed of evidence logs, compliance domain scores, and platform receipt chain

import { useState, useEffect, useCallback } from 'react';
import { motion } from 'framer-motion';
import { Link } from 'wouter';
import {
  Shield, Activity, CheckCircle2, AlertCircle, Clock,
  Database, FileCheck, Lock, RefreshCw, ArrowLeft,
  ChevronRight, Layers, Cpu,
} from 'lucide-react';
import { API_BASE } from '@/lib/api';

// ── Types ─────────────────────────────────────────────────────────────────────

interface EvidenceEvent {
  id:        number;
  ts:        string;
  eventType: string;
  category:  string;
  path:      string | null;
  method:    string | null;
  status:    number | null;
  alg:       string | null;
}

interface Platform {
  id: string; name: string; slug: string; status: string;
  eventCount: number; chainHead: string; lastSeen: string | null;
}

interface Receipt {
  platformId: string; receiptId: string; eventType: string;
  payloadHash: string; chainHead: string; ts: string;
}

interface VerticalScore {
  id: string; label: string; score: number; missing: Array<{ key: string; label: string }>;
}

interface GovernanceFeed {
  evidenceFeed:     EvidenceEvent[];
  platforms:        Platform[];
  receipts:         Receipt[];
  trainingCoverage: Record<string, number>;
  legalChain:       { recentRuns: Array<{ runId: string; ts: string; bundleRoot: string | null; chainedHead: string | null }> };
  chainHealth:      { platforms: number; activePlatforms: number; totalReceipts: number; trainingVerticals: number };
  ts:               string;
}

// ── Brand ─────────────────────────────────────────────────────────────────────

const VIOLET = '#8B5CF6';
const CYAN   = '#00E5FF';
const EMERALD = '#00C8A0';

// ── Category badge colors ─────────────────────────────────────────────────────

const CATEGORY_STYLE: Record<string, { bg: string; text: string; label: string }> = {
  compliance:  { bg: 'bg-amber-500/10',   text: 'text-amber-400',  label: 'COMPLIANCE' },
  legal:       { bg: 'bg-violet-500/10',  text: 'text-violet-400', label: 'LEGAL' },
  training:    { bg: 'bg-cyan-500/10',    text: 'text-cyan-400',   label: 'TRAINING' },
  seal:        { bg: 'bg-emerald-500/10', text: 'text-emerald-400',label: 'SEAL' },
  chain:       { bg: 'bg-blue-500/10',    text: 'text-blue-400',   label: 'CHAIN' },
  platform:    { bg: 'bg-pink-500/10',    text: 'text-pink-400',   label: 'PLATFORM' },
  navigation:  { bg: 'bg-white/5',        text: 'text-white/30',   label: 'NAV' },
  scheduler:   { bg: 'bg-white/5',        text: 'text-white/30',   label: 'SCHEDULER' },
  system:      { bg: 'bg-white/5',        text: 'text-white/20',   label: 'SYS' },
};

function CategoryBadge({ cat }: { cat: string }) {
  const s = CATEGORY_STYLE[cat] ?? CATEGORY_STYLE.system;
  return (
    <span className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-bold uppercase tracking-wider ${s.bg} ${s.text}`}>
      {s.label}
    </span>
  );
}

function ago(isoTs: string) {
  const d = Date.now() - new Date(isoTs).getTime();
  if (d < 60_000) return `${Math.round(d / 1000)}s ago`;
  if (d < 3600_000) return `${Math.round(d / 60_000)}m ago`;
  return `${Math.round(d / 3600_000)}h ago`;
}

function truncate(s: string, n = 16) {
  return s.length <= n ? s : s.slice(0, n) + '…';
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function AiGovernerGovernance() {
  const [feed,    setFeed]    = useState<GovernanceFeed | null>(null);
  const [scores,  setScores]  = useState<VerticalScore[]>([]);
  const [loading, setLoading] = useState(true);
  const [lastPoll, setLastPoll] = useState<Date | null>(null);
  const [ticker,  setTicker]  = useState(0);

  const fetchAll = useCallback(async () => {
    try {
      const [feedRes, scoreRes] = await Promise.all([
        fetch(`${API_BASE}ai-governer/governance-feed`).then(r => r.json()),
        fetch(`${API_BASE}zeroclaw/train/status`).then(r => r.json()),
      ]);
      if (feedRes.ok)   setFeed(feedRes);
      if (scoreRes.ok)  setScores(scoreRes.verticals ?? []);
      setLastPoll(new Date());
    } catch {
      // leave stale data in place
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetchAll(); }, [fetchAll]);

  // 30-second live refresh
  useEffect(() => {
    const id = setInterval(() => { fetchAll(); setTicker(t => t + 1); }, 30_000);
    return () => clearInterval(id);
  }, [fetchAll]);

  // relative-time re-render every 10s
  useEffect(() => {
    const id = setInterval(() => setTicker(t => t + 1), 10_000);
    return () => clearInterval(id);
  }, []);

  const health = feed?.chainHealth;

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── HEADER ─────────────────────────────────────────────────────────── */}
      <header className="border-b border-border/30 sticky top-0 z-40 backdrop-blur-md bg-background/80">
        <div className="container mx-auto max-w-7xl px-6 h-14 flex items-center gap-3">
          <Link
            href="/ai-governer"
            className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span className="text-[11px] font-mono">AI Governer</span>
          </Link>
          <ChevronRight className="w-3 h-3 text-border" />
          <span className="text-[11px] font-mono font-bold" style={{ color: VIOLET }}>
            Governance Layer
          </span>
          <div className="flex-1" />
          {lastPoll && (
            <span className="text-[10px] font-mono text-muted-foreground/50 flex items-center gap-1">
              <RefreshCw className="w-3 h-3" />
              {ago(lastPoll.toISOString())}
            </span>
          )}
          <button
            onClick={fetchAll}
            className="p-1.5 rounded text-muted-foreground hover:text-foreground hover:bg-white/5 transition-all"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* ── HERO ───────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-16 pb-10 px-6 border-b border-border/20">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[700px] h-[300px] rounded-full bg-violet-600/8 blur-[100px]" />
        </div>
        <div className="container mx-auto max-w-7xl relative z-10">
          <div className="flex items-start gap-4">
            <div className="p-3 rounded-xl border border-violet-500/30 bg-violet-500/10">
              <Shield className="w-7 h-7" style={{ color: VIOLET }} />
            </div>
            <div>
              <div className="flex items-baseline gap-2 mb-1">
                <span className="text-2xl font-black" style={{ color: VIOLET }}>AI Governer</span>
                <span className="text-[11px] font-mono font-bold text-cyan-400 border border-cyan-500/30 rounded px-1.5 py-0.5">
                  GOVERNANCE LAYER
                </span>
              </div>
              <p className="text-sm text-muted-foreground max-w-2xl">
                Live access to evidence logs, compliance domain coverage, platform receipt chains,
                and legal verify bundle heads. SHA-384 HMAC keyed throughout.
              </p>
            </div>
          </div>

          {/* Chain Health Summary */}
          {health && (
            <div className="mt-8 grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: 'Enrolled Platforms', value: health.platforms, icon: <Cpu className="w-4 h-4" />, color: VIOLET },
                { label: 'Active Platforms',   value: health.activePlatforms, icon: <Activity className="w-4 h-4" />, color: EMERALD },
                { label: 'Total Receipts',     value: health.totalReceipts.toLocaleString(), icon: <FileCheck className="w-4 h-4" />, color: CYAN },
                { label: 'Trained Verticals',  value: health.trainingVerticals, icon: <Layers className="w-4 h-4" />, color: '#F59E0B' },
              ].map(item => (
                <div key={item.label} className="rounded-xl border border-border/30 bg-white/2 px-4 py-3">
                  <div className="flex items-center gap-2 mb-1" style={{ color: item.color }}>
                    {item.icon}
                    <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{item.label}</span>
                  </div>
                  <div className="text-2xl font-black" style={{ color: item.color }}>{item.value}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* ── MAIN GRID ──────────────────────────────────────────────────────── */}
      <div className="container mx-auto max-w-7xl px-6 py-8 grid grid-cols-1 lg:grid-cols-3 gap-6">

        {/* ── COL 1: Evidence Feed ─────────────────────────────────────────── */}
        <div className="lg:col-span-1 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4" style={{ color: '#F59E0B' }} />
            <h2 className="text-[11px] font-mono uppercase tracking-widest text-amber-400">Evidence Feed</h2>
            {feed && <span className="ml-auto text-[10px] font-mono text-muted-foreground/40">{feed.evidenceFeed.length} events</span>}
          </div>

          <div className="space-y-1.5 max-h-[560px] overflow-y-auto pr-1 scrollbar-thin">
            {loading && (
              <div className="text-center py-8 text-muted-foreground/40 text-sm">loading…</div>
            )}
            {feed?.evidenceFeed.map(ev => (
              <motion.div
                key={ev.id}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                className="rounded-lg border border-border/20 bg-white/2 px-3 py-2 hover:border-border/40 transition-colors"
              >
                <div className="flex items-center gap-2 mb-0.5">
                  <CategoryBadge cat={ev.category} />
                  <span className="text-[11px] font-mono text-foreground/70 truncate flex-1">
                    {truncate(ev.eventType, 28)}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/30 shrink-0">
                    {ago(ev.ts)}
                  </span>
                </div>
                {ev.path && (
                  <div className="text-[10px] font-mono text-muted-foreground/40 truncate">
                    {ev.method && <span className="text-muted-foreground/30 mr-1">{ev.method}</span>}
                    {truncate(ev.path, 40)}
                  </div>
                )}
                {ev.alg && (
                  <div className="text-[9px] font-mono text-emerald-400/50 mt-0.5">
                    🔐 {ev.alg}
                  </div>
                )}
              </motion.div>
            ))}
            {!loading && !feed?.evidenceFeed.length && (
              <div className="text-center py-8 text-muted-foreground/30 text-sm">no events yet</div>
            )}
          </div>
        </div>

        {/* ── COL 2: Compliance Domains ────────────────────────────────────── */}
        <div className="lg:col-span-1 space-y-4">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" style={{ color: EMERALD }} />
            <h2 className="text-[11px] font-mono uppercase tracking-widest text-emerald-400">Compliance Domains</h2>
            {scores.length > 0 && (
              <span className="ml-auto text-[10px] font-mono text-muted-foreground/40">{scores.length} verticals</span>
            )}
          </div>

          <div className="space-y-2">
            {loading && <div className="text-center py-8 text-muted-foreground/40 text-sm">loading…</div>}
            {scores.map(v => {
              const pct   = v.score;
              const color = pct >= 90 ? EMERALD : pct >= 75 ? CYAN : '#F59E0B';
              return (
                <div key={v.id} className="rounded-lg border border-border/20 bg-white/2 px-3 py-2.5">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[11px] font-mono font-semibold text-foreground/80">{v.label}</span>
                    <span className="text-[11px] font-mono font-bold" style={{ color }}>{pct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-border/30 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-700"
                      style={{ width: `${pct}%`, background: color }}
                    />
                  </div>
                  {v.missing.length > 0 && (
                    <p className="mt-1 text-[9px] font-mono text-amber-400/50 truncate">
                      needs: {v.missing.slice(0, 3).map(m => m.label).join(' · ')}
                      {v.missing.length > 3 && ` +${v.missing.length - 3}`}
                    </p>
                  )}
                  {pct === 100 && (
                    <p className="mt-1 text-[9px] font-mono text-emerald-400/70">✓ fully compliant</p>
                  )}
                </div>
              );
            })}
          </div>

          {/* Training coverage summary */}
          {feed?.trainingCoverage && Object.keys(feed.trainingCoverage).length > 0 && (
            <div className="rounded-lg border border-border/20 bg-white/2 px-3 py-2.5 mt-2">
              <div className="text-[10px] font-mono text-muted-foreground/50 mb-2 uppercase tracking-wider">Training docs per vertical</div>
              <div className="grid grid-cols-2 gap-1">
                {Object.entries(feed.trainingCoverage).map(([v, cnt]) => (
                  <div key={v} className="flex justify-between text-[10px] font-mono">
                    <span className="text-muted-foreground/50">{v}</span>
                    <span className="text-cyan-400/70">{cnt}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* ── COL 3: Platforms + Receipts ──────────────────────────────────── */}
        <div className="lg:col-span-1 space-y-4">
          {/* Platforms */}
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4" style={{ color: CYAN }} />
            <h2 className="text-[11px] font-mono uppercase tracking-widest text-cyan-400">Platform Receipt Chain</h2>
          </div>

          {feed?.platforms.map(p => (
            <div key={p.id} className="rounded-lg border border-border/20 bg-white/2 px-3 py-2.5">
              <div className="flex items-center gap-2 mb-1">
                <div className={`w-2 h-2 rounded-full ${p.status === 'active' ? 'bg-emerald-400' : 'bg-amber-400'}`} />
                <span className="text-[11px] font-mono font-semibold text-foreground/80">{p.name}</span>
                <span className="ml-auto text-[10px] font-mono text-muted-foreground/40">{p.eventCount} events</span>
              </div>
              <div className="text-[10px] font-mono text-muted-foreground/40">
                chain: <span className="text-violet-400/60">{p.chainHead.slice(0, 12)}…</span>
              </div>
              {p.lastSeen && (
                <div className="text-[10px] font-mono text-muted-foreground/30 mt-0.5">
                  last seen: {ago(p.lastSeen)}
                </div>
              )}
            </div>
          ))}

          {/* Recent Receipts */}
          {(feed?.receipts ?? []).length > 0 && (
            <>
              <div className="text-[10px] font-mono text-muted-foreground/40 uppercase tracking-wider mt-2">Recent Receipts</div>
              <div className="space-y-1 max-h-[260px] overflow-y-auto scrollbar-thin">
                {feed!.receipts.map(r => (
                  <div key={r.receiptId} className="rounded border border-border/15 bg-white/2 px-2.5 py-2 text-[10px] font-mono">
                    <div className="flex items-center gap-2 mb-0.5">
                      <span className="text-cyan-400/70">{r.eventType}</span>
                      <span className="ml-auto text-muted-foreground/30">{ago(r.ts)}</span>
                    </div>
                    <div className="text-muted-foreground/30 truncate">
                      hash: {r.payloadHash.slice(0, 16)}… · chain: {r.chainHead.slice(0, 10)}…
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Legal Chain */}
          {(feed?.legalChain.recentRuns ?? []).length > 0 && (
            <div className="rounded-lg border border-violet-500/20 bg-violet-500/5 px-3 py-3 mt-2">
              <div className="flex items-center gap-2 mb-2">
                <FileCheck className="w-3.5 h-3.5 text-violet-400" />
                <span className="text-[10px] font-mono uppercase tracking-wider text-violet-400">Legal Verify Chain</span>
              </div>
              {feed!.legalChain.recentRuns.map(r => (
                <div key={r.runId} className="text-[10px] font-mono text-muted-foreground/50 mb-1">
                  <span className="text-violet-400/60">{r.runId.slice(0, 8)}…</span>
                  <span className="ml-2 text-muted-foreground/30">{ago(r.ts)}</span>
                  {r.chainedHead && (
                    <div className="text-muted-foreground/25 truncate">head: {r.chainedHead.slice(0, 16)}…</div>
                  )}
                </div>
              ))}
            </div>
          )}

          {loading && <div className="text-center py-8 text-muted-foreground/40 text-sm">loading…</div>}
        </div>
      </div>

      {/* ── FOOTER NAV ─────────────────────────────────────────────────────── */}
      <section className="border-t border-border/20 py-8 px-6">
        <div className="container mx-auto max-w-7xl flex flex-wrap gap-4 items-center justify-between">
          <div className="flex items-center gap-3">
            <Shield className="w-4 h-4" style={{ color: VIOLET }} />
            <span className="text-sm text-muted-foreground">
              AI Governer Governance Layer — evidence sealed at SHA-384. Receipts chained via ZeroClaw PCM.
            </span>
          </div>
          <div className="flex gap-3">
            <Link href="/aigoverner-rtos">
              <a className="text-[11px] font-mono text-violet-400/70 hover:text-violet-300 transition-colors flex items-center gap-1">
                <Cpu className="w-3.5 h-3.5" /> RTOS Testbed
              </a>
            </Link>
            <Link href="/ai-governance-evidence">
              <a className="text-[11px] font-mono text-cyan-400/70 hover:text-cyan-300 transition-colors flex items-center gap-1">
                <FileCheck className="w-3.5 h-3.5" /> Evidence Archive
              </a>
            </Link>
            <Link href="/ai-governer">
              <a className="text-[11px] font-mono text-muted-foreground/50 hover:text-foreground/70 transition-colors flex items-center gap-1">
                <ArrowLeft className="w-3.5 h-3.5" /> AI Governer Hub
              </a>
            </Link>
          </div>
        </div>
      </section>

    </div>
  );
}
