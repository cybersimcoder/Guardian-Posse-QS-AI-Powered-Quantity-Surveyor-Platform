/**
 * ArtailsBridge.tsx
 * ARTrails VCG Bridge — Live Mission Control
 * FAM-ARTB · GP-NP-106 · GP-#1974–#1979
 *
 * Real-time sovereignty dashboard connecting ARtrails.replit.app
 * (DuckHuntingAR.com migration tracking) to the GP platform.
 * Shows: DMAT-CR receipt log · FLTR-CR task status · CLSC-CR predictions
 *        · PQRL-CR channel status · live telemetry feed · VCG gate widget
 */

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Radio, ShieldCheck, Zap, Activity, Lock, Send,
  ChevronRight, RefreshCw, Loader2, MapPin, Eye,
  AlertTriangle, CheckCircle2, Cpu, Waves,
} from 'lucide-react';
import { API_BASE } from '@/lib/api';
import { AIGovAmbient } from '@/components/AIGovAmbient';

// ── Types ────────────────────────────────────────────────────────────────────

type BridgeStatus = {
  ok: boolean; relay: string; version: string;
  uptimeMs: number; capabilities: string[];
  telemetryStored: number; receiptsSealed: number; predictionsGenerated: number;
};

type Intelligence = {
  ok: boolean;
  relay: { uptimeMs: number; totalPositionsReceived: number; totalBatchesSent: number };
  gpRtos: { status: string; recentFltrRuns: number; lastFltrRun: any };
  crta: { totalSealed: number; recentReceipts: any[]; latestCrtaTag: string | null };
  spiderClaw: { predictions: any[]; speciesIntel: any[]; habitatZones: string[] };
  postQuantum: { algorithm: string; channelId: string; relayChannelSealed: boolean };
  telemetrySummary: { pointsInWindow: number; uniqueSpecies: string[]; latestPosition: any };
};

// ── Hooks ────────────────────────────────────────────────────────────────────

function useBridgeStatus(pollMs = 5000) {
  const [data, setData] = useState<BridgeStatus | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const r = await fetch(`${API_BASE}artrails/status`);
        if (r.ok) { setData(await r.json()); setLive(true); }
      } catch { if (mounted) setLive(false); }
    };
    poll();
    const id = setInterval(poll, pollMs);
    return () => { mounted = false; clearInterval(id); };
  }, [pollMs]);
  return { data, live };
}

function useIntelligence(pollMs = 8000) {
  const [data, setData] = useState<Intelligence | null>(null);
  useEffect(() => {
    let mounted = true;
    const poll = async () => {
      try {
        const r = await fetch(`${API_BASE}artrails/intelligence`);
        if (r.ok && mounted) setData(await r.json());
      } catch { /* offline */ }
    };
    poll();
    const id = setInterval(poll, pollMs);
    return () => { mounted = false; clearInterval(id); };
  }, [pollMs]);
  return data;
}

// ── Send test telemetry ───────────────────────────────────────────────────────

async function sendTestBatch(apiKey: string): Promise<any> {
  const positions = Array.from({ length: 5 }, (_, i) => ({
    lat: 38.5 + Math.sin(i * 0.9) * 0.04,
    lng: -90.2 + Math.cos(i * 0.9) * 0.04,
    altitude: 80 + i * 15,
    species: ["mallard", "pintail", "teal", "canvasback", "wood-duck"][i],
    flockSize: 3 + i * 2,
    heading: (45 + i * 40) % 360,
    speedKph: 60 + i * 8,
  }));
  const r = await fetch(`${API_BASE}artrails/telemetry`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": apiKey },
    body: JSON.stringify({ positions, sourceId: "gp-demo-client" }),
  });
  return r.json();
}

// ── Sub-components ────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, color = "text-emerald-400" }: {
  label: string; value: string | number; sub?: string; color?: string;
}) {
  return (
    <div className="rounded-lg border border-border/40 bg-card/60 p-4">
      <div className={`text-xl font-bold font-mono ${color}`}>{value}</div>
      <div className="text-xs font-semibold text-foreground/80 mt-0.5">{label}</div>
      {sub && <div className="text-[10px] text-muted-foreground/60 mt-0.5">{sub}</div>}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">{children}</div>;
}

function CapabilityBadge({ id, active }: { id: string; active: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[9px] font-mono font-bold uppercase tracking-widest ${
      active ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300' : 'border-border/30 text-muted-foreground/40'
    }`}>
      {active && <span className="inline-block h-1 w-1 rounded-full bg-emerald-400 animate-pulse" />}
      {id}
    </span>
  );
}

// ── Main page ────────────────────────────────────────────────────────────────

export default function ArtailsBridge() {
  const { data: statusData, live } = useBridgeStatus(5000);
  const intel = useIntelligence(8000);
  const [apiKey, setApiKey] = useState('');
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [sendError, setSendError] = useState('');

  async function handleSendTest() {
    if (!apiKey.trim()) { setSendError('Enter your KOJIE_API_KEY to send test telemetry'); return; }
    setSendError(''); setSending(true); setLastResult(null);
    try {
      const result = await sendTestBatch(apiKey.trim());
      setLastResult(result);
    } catch (e) {
      setSendError(String(e));
    } finally {
      setSending(false);
    }
  }

  const CAPS = ["ARTB-CR", "DMAT-CR", "FLTR-CR", "HZAR-CR", "CLSC-CR", "PQRL-CR"];
  const activeCaps = statusData?.capabilities ?? [];

  return (
    <div className="min-h-screen bg-background text-foreground">
      <AIGovAmbient />

      {/* ── Hero ─────────────────────────────────────────────────────────── */}
      <section className="relative py-16 px-6 overflow-hidden">
        <div className="max-w-5xl mx-auto">
          <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45 }}>
            {/* Header row */}
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="font-mono text-[11px] text-emerald-400 border border-emerald-400/30 rounded px-2 py-px uppercase tracking-widest">FAM-ARTB</span>
              <span className="font-mono text-[11px] text-muted-foreground/50 border border-border/30 rounded px-2 py-px">GP-#1974–#1979 · GP-NP-106</span>
              <span className="font-mono text-[11px] text-amber-400/70 border border-amber-400/20 rounded px-2 py-px">DuckHuntingAR.com</span>
              <div className={`ml-auto flex items-center gap-1.5 font-mono text-[11px] ${live ? 'text-emerald-400' : 'text-amber-400'}`}>
                <span className={`inline-block h-2 w-2 rounded-full ${live ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'}`} />
                {live ? 'BRIDGE LIVE' : 'CONNECTING…'}
              </div>
            </div>

            <h1 className="text-3xl md:text-4xl font-bold tracking-tight mb-3">
              ARTrails VCG Bridge
            </h1>
            <p className="text-base text-muted-foreground max-w-2xl mb-6">
              Bidirectional sovereign relay connecting{" "}
              <a href="https://ARtrails.replit.app" target="_blank" rel="noopener noreferrer"
                className="text-emerald-400 hover:underline">ARtrails.replit.app</a>
              {" "}to GP intelligence. Every duck migration telemetry batch sealed with a DMAT-CR
              tamper-evident receipt, governed by GP_RTOS, predicted by SpiderClaw, and protected by ML-KEM-768.
            </p>

            {/* Capability badges */}
            <div className="flex flex-wrap gap-1.5 mb-8">
              {CAPS.map(cap => (
                <CapabilityBadge key={cap} id={cap} active={activeCaps.includes(cap) || live} />
              ))}
            </div>

            {/* Status KPIs */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
              <StatCard label="Positions Received" value={intel?.relay.totalPositionsReceived ?? statusData?.telemetryStored ?? 0} sub="duck telemetry points" />
              <StatCard label="DMAT-CR Receipts" value={intel?.crta.totalSealed ?? statusData?.receiptsSealed ?? 0} sub="tamper-evident seals" color="text-cyan-400" />
              <StatCard label="SpiderClaw Predictions" value={statusData?.predictionsGenerated ?? 0} sub="flight paths computed" color="text-violet-400" />
              <StatCard
                label="PQ Channel"
                value={intel?.postQuantum.relayChannelSealed ? "SEALED" : "PENDING"}
                sub="ML-KEM-768 FIPS 203"
                color={intel?.postQuantum.relayChannelSealed ? "text-emerald-400" : "text-amber-400"}
              />
            </div>
          </motion.div>

          {/* ── 2-col grid ─────────────────────────────────────────────────── */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mb-6">

            {/* GP_RTOS status */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}
              className="rounded-xl border border-border/40 bg-card/60 p-5">
              <SectionLabel>GP_RTOS Live — GPOSRT-CR · FLTR-CR · GP-#1976</SectionLabel>
              <div className="flex items-center gap-2 mb-3">
                <Cpu className="h-4 w-4 text-emerald-400" />
                <span className="font-semibold text-sm">Flock Telemetry Router</span>
                <span className={`ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  intel?.gpRtos.status === 'live'
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-border/30 text-muted-foreground/50'
                }`}>
                  {intel?.gpRtos.status?.toUpperCase() ?? 'POLLING…'}
                </span>
              </div>
              <div className="space-y-2 text-xs font-mono">
                <div className="flex justify-between text-muted-foreground/70">
                  <span>FLTR-CR task runs</span>
                  <span className="text-emerald-400">{intel?.gpRtos.recentFltrRuns ?? 0}</span>
                </div>
                {intel?.gpRtos.lastFltrRun && (
                  <>
                    <div className="flex justify-between text-muted-foreground/70">
                      <span>Last batch</span>
                      <span>{intel.gpRtos.lastFltrRun.batchId?.slice(-8) ?? '—'}</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground/70">
                      <span>Duration</span>
                      <span>{intel.gpRtos.lastFltrRun.durationMs ?? 0}ms</span>
                    </div>
                    <div className="flex justify-between text-muted-foreground/70 border-t border-border/30 pt-2">
                      <span>CDCR receipt</span>
                      <span className="text-emerald-400/70 truncate max-w-[140px]">{intel.gpRtos.lastFltrRun.cdcrId?.slice(-16) ?? '—'}</span>
                    </div>
                  </>
                )}
                {!intel?.gpRtos.lastFltrRun && (
                  <div className="text-muted-foreground/40 text-center py-3">Send telemetry to see FLTR-CR task dispatch</div>
                )}
              </div>
            </motion.div>

            {/* DMAT-CR receipt log */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
              className="rounded-xl border border-border/40 bg-card/60 p-5">
              <SectionLabel>DMAT-CR Receipt Chain — Duck Migration Attestation · GP-#1975</SectionLabel>
              <div className="flex items-center gap-2 mb-3">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                <span className="font-semibold text-sm">Tamper-Evident Seals</span>
                <span className="ml-auto text-[10px] font-mono text-cyan-400">{intel?.crta.totalSealed ?? 0} sealed</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                <AnimatePresence initial={false}>
                  {(intel?.crta.recentReceipts ?? []).slice(0, 5).map((r: any, i: number) => (
                    <motion.div key={r.receiptId}
                      initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1 - i * 0.15, x: 0 }}
                      className="rounded px-2 py-1.5 bg-cyan-400/5 border border-cyan-400/15 font-mono text-[10px]">
                      <div className="flex justify-between">
                        <span className="text-cyan-300/80">{r.receiptId?.slice(-14) ?? '—'}</span>
                        <span className="text-muted-foreground/50">{r.pointCount ?? 0} pts</span>
                      </div>
                      <div className="flex justify-between mt-0.5">
                        <span className="text-muted-foreground/50">{(r.speciesSeen ?? []).join(', ').slice(0, 28) || '—'}</span>
                        <span className="text-cyan-400/50">{r.crtaTag?.slice(-8) ?? '—'}</span>
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
                {(intel?.crta.recentReceipts ?? []).length === 0 && (
                  <div className="text-muted-foreground/40 text-xs font-mono text-center py-4">
                    No receipts yet — send telemetry to generate DMAT-CR seals
                  </div>
                )}
              </div>
            </motion.div>

            {/* SpiderClaw scout predictions */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.2 }}
              className="rounded-xl border border-border/40 bg-card/60 p-5">
              <SectionLabel>CLSC-CR SpiderClaw Scout — Flight Path Predictions · GP-#1978</SectionLabel>
              <div className="flex items-center gap-2 mb-3">
                <Eye className="h-4 w-4 text-violet-400" />
                <span className="font-semibold text-sm">AI Migration Intelligence</span>
              </div>
              <div className="space-y-2">
                {(intel?.spiderClaw.predictions ?? []).slice(0, 4).map((p: any) => (
                  <div key={p.id} className="rounded px-3 py-2 bg-violet-400/5 border border-violet-400/15">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs font-semibold capitalize text-violet-300">{p.species}</span>
                      <span className="text-[10px] font-mono text-violet-400/70">
                        {(p.confidence * 100).toFixed(0)}% conf
                      </span>
                    </div>
                    <div className="text-[10px] text-muted-foreground/60">
                      {(p.habitatZones ?? []).join(' · ').slice(0, 50)}
                    </div>
                    <div className="text-[10px] font-mono text-violet-400/40 mt-0.5">
                      {p.cdcrId?.slice(-16) ?? '—'}
                    </div>
                  </div>
                ))}
                {(intel?.spiderClaw.predictions ?? []).length === 0 && (
                  <div className="text-muted-foreground/40 text-xs font-mono text-center py-4">
                    No predictions yet — telemetry triggers SpiderClaw automatically
                  </div>
                )}
              </div>
              {(intel?.spiderClaw.habitatZones ?? []).length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1">
                  {(intel?.spiderClaw.habitatZones ?? []).slice(0, 6).map((z: string) => (
                    <span key={z} className="text-[9px] font-mono border border-violet-500/20 bg-violet-500/8 text-violet-300/60 px-1.5 py-0.5 rounded">{z}</span>
                  ))}
                </div>
              )}
            </motion.div>

            {/* Post-quantum relay + send widget */}
            <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25 }}
              className="rounded-xl border border-border/40 bg-card/60 p-5 flex flex-col">
              <SectionLabel>PQRL-CR Post-Quantum Relay Link · GP-#1979</SectionLabel>
              <div className="flex items-center gap-2 mb-3">
                <Lock className="h-4 w-4 text-amber-400" />
                <span className="font-semibold text-sm">ML-KEM-768 Channel</span>
                <span className={`ml-auto text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                  intel?.postQuantum.relayChannelSealed
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
                    : 'border-border/30 text-muted-foreground/50'
                }`}>
                  {intel?.postQuantum.relayChannelSealed ? 'SEALED' : 'PENDING'}
                </span>
              </div>
              <div className="space-y-1.5 text-[10px] font-mono text-muted-foreground/70 mb-4">
                <div className="flex justify-between"><span>KEM</span><span className="text-amber-300/80">{intel?.postQuantum.algorithm ?? 'ML-KEM-768 (FIPS 203)'}</span></div>
                <div className="flex justify-between"><span>Channel ID</span><span className="text-amber-400/60 truncate max-w-[140px]">{intel?.postQuantum.channelId?.slice(-16) ?? '—'}</span></div>
                <div className="flex justify-between"><span>CNSA 2.0</span><span className="text-emerald-400">compliant</span></div>
              </div>

              {/* Send test telemetry widget */}
              <div className="border-t border-border/30 pt-4 mt-auto">
                <div className="text-[10px] font-mono text-muted-foreground/50 mb-2 uppercase tracking-widest">Send Test Telemetry to Bridge</div>
                <div className="flex gap-2 mb-2">
                  <input
                    type="password"
                    placeholder="KOJIE_API_KEY"
                    value={apiKey}
                    onChange={e => setApiKey(e.target.value)}
                    className="flex-1 text-xs font-mono bg-background/60 border border-border/40 rounded px-2 py-1.5 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    onClick={handleSendTest}
                    disabled={sending}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[11px] font-mono font-bold hover:bg-emerald-500/20 transition-colors disabled:opacity-50"
                  >
                    {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
                    {sending ? 'Sending…' : 'Send 5 Ducks'}
                  </button>
                </div>
                {sendError && <div className="text-[10px] text-red-400 font-mono">{sendError}</div>}
                {lastResult?.ok && (
                  <div className="rounded px-2 py-1.5 bg-emerald-500/8 border border-emerald-500/20 text-[10px] font-mono text-emerald-300/80">
                    ✓ Batch {lastResult.batchId?.slice(-8)} · {lastResult.pointsAccepted} pts · {lastResult.receipt?.receiptId?.slice(-14)}
                  </div>
                )}
              </div>
            </motion.div>
          </div>

          {/* ── Integration guide ──────────────────────────────────────────── */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}
            className="rounded-xl border border-emerald-500/20 bg-card/40 p-5">
            <SectionLabel>ARtrails Integration — Wire It Up</SectionLabel>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              <div>
                <div className="text-xs font-semibold mb-2 text-emerald-300">1 · Send telemetry from ARtrails</div>
                <pre className="text-[10px] font-mono bg-background/60 rounded p-3 overflow-x-auto text-muted-foreground/80 border border-border/30 leading-relaxed">
{`POST /api-server/api/artrails/telemetry
x-api-key: <KOJIE_API_KEY>

{
  "sourceId": "artrails-app",
  "positions": [{
    "lat": 38.512,
    "lng": -90.234,
    "altitude": 95,
    "species": "mallard",
    "flockSize": 12,
    "heading": 185,
    "speedKph": 72
  }]
}

← {
  "batchId": "BATCH-…",
  "receipt": { "receiptId": "DMAT-…",
               "crtaTag": "…" },
  "fltrTask": { "cdcrId": "GPOS-CDCR-…" }
}`}
                </pre>
              </div>
              <div>
                <div className="text-xs font-semibold mb-2 text-cyan-300">2 · Poll intelligence for AR overlays</div>
                <pre className="text-[10px] font-mono bg-background/60 rounded p-3 overflow-x-auto text-muted-foreground/80 border border-border/30 leading-relaxed">
{`GET /api-server/api/artrails/intelligence
(no auth required for read)

← {
  "spiderClaw": {
    "predictions": [{
      "species": "mallard",
      "confidence": 0.89,
      "predictedFlightPath": [
        { "lat": …, "lng": …,
          "estimatedAt": "…" }
      ],
      "habitatZones": ["wetlands"]
    }]
  },
  "crta": { "latestCrtaTag": "…" },
  "postQuantum": {
    "algorithm": "ML-KEM-768",
    "channelId": "PQRL-…"
  }
}`}
                </pre>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              <a href="https://ARtrails.replit.app" target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-border/40 bg-card/60 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
                ARtrails.replit.app ↗
              </a>
              <a href={`${API_BASE}artrails/status`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-emerald-500/30 bg-emerald-500/8 text-xs font-mono text-emerald-300 hover:bg-emerald-500/15 transition-colors">
                Bridge Status ↗
              </a>
              <a href={`${API_BASE}artrails/intelligence`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-cyan-500/30 bg-cyan-500/8 text-xs font-mono text-cyan-300 hover:bg-cyan-500/15 transition-colors">
                Intelligence Feed ↗
              </a>
              <a href={`${API_BASE}artrails/pq-status`} target="_blank" rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-amber-500/30 bg-amber-500/8 text-xs font-mono text-amber-300 hover:bg-amber-500/15 transition-colors">
                PQ Status ↗
              </a>
            </div>
          </motion.div>
        </div>
      </section>
    </div>
  );
}
