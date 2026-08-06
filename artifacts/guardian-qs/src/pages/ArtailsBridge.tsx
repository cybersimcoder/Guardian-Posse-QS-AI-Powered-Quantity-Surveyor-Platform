/**
 * ArtailsBridge.tsx — Guardian QS
 * Guardian Posse™ × DuckHuntingAR.com — AI Gov^rnd Command Center
 * FAM-ARTB · GP-NP-106 · GP-#1974–#1979
 *
 * Co-branded sovereign intelligence platform:
 *   ① GP brand forward — capability stack powering ARtrails
 *   ② AI Governor — every migration analysis CRTA-receipted
 *   ③ Live DMAT-CR receipt chain + FLTR-CR task feed
 *   ④ SpiderClaw scout predictions
 *   ⑤ PQ relay status + embed badge
 */

import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getApiBase } from "@/lib/api";
import {
  Shield, Lock, Send, Eye, Cpu, Loader2,
  ShieldCheck, Brain, Zap, CheckCircle2, Copy, Check,
  Activity, Radio, Sparkles, ArrowRight, Globe,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

type BridgeStatus = {
  ok: boolean; version: string; uptimeMs: number;
  capabilities: string[]; telemetryStored: number;
  receiptsSealed: number; predictionsGenerated: number;
};

type Intelligence = {
  ok: boolean;
  relay: { totalPositionsReceived: number; totalBatchesSent: number };
  gpRtos: { status: string; recentFltrRuns: number; lastFltrRun: any };
  crta: { totalSealed: number; recentReceipts: any[]; latestCrtaTag: string | null };
  spiderClaw: { predictions: any[]; speciesIntel: any[]; habitatZones: string[] };
  postQuantum: { algorithm: string; channelId: string; relayChannelSealed: boolean };
};

type BrandManifest = {
  ok: boolean;
  partner: { name: string; platform: string; url: string };
  sovereigntyProvider: { name: string; url: string; tagline: string };
  capabilities: { id: string; name: string; desc: string; patentRef: string; active: boolean }[];
  stats: { positionsSealed: number; receiptsIssued: number; aiAnalysesGoverned: number; pqChannelId: string };
  embedBadge: { html: string; markdownBadge: string };
};

type AiGovResult = {
  ok: boolean;
  receipt: {
    receiptId: string;
    inputHash: string;
    modelVersion: string;
    analysis: {
      corridorSummary: string;
      flockHealthScore: number;
      huntingZoneRecommendations: string[];
      safetyAlerts: string[];
      speciesBreakdown: { species: string; count: number; status: string }[];
    };
    crtaTag: string;
    governedAt: string;
  };
};

// ── Hooks ─────────────────────────────────────────────────────────────────────

function useBridgeStatus() {
  const [data, setData] = useState<BridgeStatus | null>(null);
  const [live, setLive] = useState(false);
  useEffect(() => {
    let mounted = true;
    const base = getApiBase();
    const poll = async () => {
      try {
        const r = await fetch(`${base}/api/artrails/status`);
        if (r.ok && mounted) { setData(await r.json()); setLive(true); }
      } catch { if (mounted) setLive(false); }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { mounted = false; clearInterval(id); };
  }, []);
  return { data, live };
}

function useIntelligence() {
  const [data, setData] = useState<Intelligence | null>(null);
  useEffect(() => {
    let mounted = true;
    const base = getApiBase();
    const poll = async () => {
      try {
        const r = await fetch(`${base}/api/artrails/intelligence`);
        if (r.ok && mounted) setData(await r.json());
      } catch { /* offline */ }
    };
    poll();
    const id = setInterval(poll, 8000);
    return () => { mounted = false; clearInterval(id); };
  }, []);
  return data;
}

function useBrandManifest() {
  const [data, setData] = useState<BrandManifest | null>(null);
  useEffect(() => {
    const base = getApiBase();
    fetch(`${base}/api/artrails/brand-manifest`)
      .then(r => r.json()).then(setData).catch(() => {});
    const id = setInterval(() => {
      fetch(`${base}/api/artrails/brand-manifest`)
        .then(r => r.json()).then(setData).catch(() => {});
    }, 15_000);
    return () => clearInterval(id);
  }, []);
  return data;
}

// ── Sub-components ─────────────────────────────────────────────────────────────

function fade(delay = 0) {
  return { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.45, delay } };
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-xl border border-border/40 bg-card/60 p-5 ${className}`}>
      {children}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">{children}</div>;
}

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text).catch(() => {}); setCopied(true); setTimeout(() => setCopied(false), 2000); }}
      className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-foreground transition-colors"
    >
      {copied ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

// ── AI Governor Panel ─────────────────────────────────────────────────────────

function AiGovPanel({ apiKey }: { apiKey: string }) {
  const [result, setResult] = useState<AiGovResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [autoLog, setAutoLog] = useState<any[]>([]);

  // Poll AI Gov log
  useEffect(() => {
    const base = getApiBase();
    const poll = () =>
      fetch(`${base}/api/artrails/ai-govern-log`)
        .then(r => r.json()).then(d => { if (d.ok) setAutoLog(d.receipts ?? []); }).catch(() => {});
    poll();
    const id = setInterval(poll, 10_000);
    return () => clearInterval(id);
  }, []);

  async function runAnalysis() {
    if (!apiKey.trim()) { setError("Enter KOJIE_API_KEY above to run AI Governor analysis"); return; }
    setError(""); setRunning(true);
    const base = getApiBase();
    try {
      const r = await fetch(`${base}/api/artrails/ai-govern`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey.trim() },
        body: JSON.stringify({}),
      });
      const d = await r.json();
      if (d.ok) { setResult(d); setAutoLog(prev => [d.receipt, ...prev].slice(0, 20)); }
      else setError(d.error ?? "AI Governor error");
    } catch (e) { setError(String(e)); }
    finally { setRunning(false); }
  }

  const latest = result?.receipt ?? autoLog[0] ?? null;

  return (
    <Panel>
      <SectionLabel>AI Gov^rnd — AI Governor · ARTB-AIGOV-CR</SectionLabel>
      <div className="flex items-center gap-2 mb-4">
        <Brain className="h-4 w-4 text-violet-400" />
        <span className="text-sm font-semibold">Migration Intelligence Analysis</span>
        <span className="ml-auto text-[9px] font-mono text-muted-foreground/50">{autoLog.length} governed</span>
        <button
          onClick={runAnalysis}
          disabled={running}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-violet-500/40 bg-violet-500/10 text-violet-300 text-[11px] font-mono font-bold hover:bg-violet-500/20 transition-colors disabled:opacity-50"
        >
          {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {running ? "Governing…" : "Run AI Gov^rnd"}
        </button>
      </div>

      {error && <div className="text-[10px] text-red-400 font-mono mb-3">{error}</div>}

      {latest ? (
        <div className="space-y-3">
          {/* CRTA receipt header */}
          <div className="rounded px-3 py-2 bg-violet-500/8 border border-violet-500/20 font-mono text-[10px]">
            <div className="flex justify-between mb-1">
              <span className="text-violet-300 font-bold">{latest.receiptId}</span>
              <span className="text-muted-foreground/50">{latest.modelVersion}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground/50">Input: {latest.inputHash}</span>
              <span className="text-violet-400/60">CRTA: {latest.crtaTag?.slice(-12)}</span>
            </div>
          </div>

          {/* Analysis output */}
          <div className="rounded px-3 py-3 bg-background/40 border border-border/30 space-y-2.5">
            <p className="text-xs text-foreground/80 leading-relaxed">{latest.analysis?.corridorSummary}</p>

            <div className="flex items-center gap-3">
              <span className="text-[10px] text-muted-foreground/60 font-mono">Flock Health</span>
              <div className="flex-1 h-1.5 rounded-full bg-border/30">
                <div
                  className="h-1.5 rounded-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all"
                  style={{ width: `${latest.analysis?.flockHealthScore ?? 0}%` }}
                />
              </div>
              <span className="text-[10px] font-mono font-bold text-emerald-400">{latest.analysis?.flockHealthScore}/100</span>
            </div>

            {(latest.analysis?.huntingZoneRecommendations ?? []).length > 0 && (
              <div>
                <div className="text-[10px] font-mono text-amber-400/70 mb-1.5">Hunting Zone Recommendations</div>
                <div className="space-y-1">
                  {(latest.analysis.huntingZoneRecommendations ?? []).map((z: string, i: number) => (
                    <div key={i} className="flex gap-2 text-[11px] text-muted-foreground/80">
                      <span className="text-amber-400 shrink-0">→</span><span>{z}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(latest.analysis?.safetyAlerts ?? []).length > 0 && (
              <div className="rounded px-2 py-1.5 bg-amber-500/8 border border-amber-500/20">
                {(latest.analysis.safetyAlerts ?? []).map((a: string, i: number) => (
                  <div key={i} className="text-[11px] text-amber-300/90">⚠ {a}</div>
                ))}
              </div>
            )}

            {(latest.analysis?.speciesBreakdown ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(latest.analysis.speciesBreakdown ?? []).map((s: any) => (
                  <span key={s.species} className="text-[9px] font-mono border border-emerald-500/20 bg-emerald-500/8 text-emerald-300/70 px-1.5 py-0.5 rounded capitalize">
                    {s.species} · {s.status}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded px-3 py-6 bg-background/40 border border-border/30 text-center">
          <Brain className="h-6 w-6 text-violet-400/30 mx-auto mb-2" />
          <p className="text-xs text-muted-foreground/50 font-mono">Send telemetry first, then run AI Gov^rnd analysis</p>
          <p className="text-[10px] text-muted-foreground/40 mt-1">Every analysis is CRTA-receipted · input hash + output sealed</p>
        </div>
      )}
    </Panel>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function ArtailsBridge() {
  const { data: status, live } = useBridgeStatus();
  const intel = useIntelligence();
  const brand = useBrandManifest();
  const [apiKey, setApiKey] = useState("");
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [sendError, setSendError] = useState("");
  const [badgeCopied, setBadgeCopied] = useState(false);

  const base = getApiBase();

  async function sendTest() {
    if (!apiKey.trim()) { setSendError("Enter KOJIE_API_KEY to send telemetry"); return; }
    setSendError(""); setSending(true); setLastResult(null);
    try {
      const r = await fetch(`${base}/api/artrails/telemetry`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey.trim() },
        body: JSON.stringify({
          sourceId: "guardian-qs",
          positions: [
            { lat: 38.512, lng: -90.234, altitude: 95,  species: "mallard",    flockSize: 12, heading: 185, speedKph: 72 },
            { lat: 38.501, lng: -90.251, altitude: 110, species: "pintail",    flockSize: 8,  heading: 188, speedKph: 68 },
            { lat: 38.523, lng: -90.219, altitude: 85,  species: "teal",       flockSize: 20, heading: 180, speedKph: 75 },
            { lat: 38.534, lng: -90.207, altitude: 130, species: "canvasback", flockSize: 6,  heading: 175, speedKph: 80 },
            { lat: 38.498, lng: -90.262, altitude: 70,  species: "wood-duck",  flockSize: 4,  heading: 190, speedKph: 55 },
          ],
        }),
      });
      setLastResult(await r.json());
    } catch (e) { setSendError(String(e)); }
    finally { setSending(false); }
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">

      {/* ── ① Co-branded hero ─────────────────────────────────────────────── */}
      <motion.div {...fade(0)} className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-card/80 via-background/60 to-card/40 p-6 overflow-hidden relative">
        {/* Background pulse */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-emerald-500/5 blur-3xl" />
          <div className="absolute bottom-0 left-0 w-48 h-48 rounded-full bg-violet-500/5 blur-3xl" />
        </div>

        <div className="relative">
          {/* Brand row */}
          <div className="flex flex-wrap items-center gap-4 mb-5">
            {/* Guardian Posse brand */}
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-500/20 to-emerald-500/5 border border-emerald-500/30 flex items-center justify-center">
                <Shield className="h-5 w-5 text-emerald-400" />
              </div>
              <div>
                <div className="text-xs font-bold text-foreground">Guardian Posse™</div>
                <div className="text-[9px] font-mono text-emerald-400/70 uppercase tracking-widest">Sovereign Intelligence</div>
              </div>
            </div>

            {/* Connector */}
            <div className="flex items-center gap-2 text-muted-foreground/30">
              <div className="h-px w-8 bg-border/50" />
              <span className="text-[10px] font-mono uppercase tracking-widest">powers</span>
              <div className="h-px w-8 bg-border/50" />
            </div>

            {/* ARtrails brand */}
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-amber-500/20 to-amber-500/5 border border-amber-500/30 flex items-center justify-center text-xl">
                🦆
              </div>
              <div>
                <div className="text-xs font-bold text-foreground">DuckHuntingAR.com</div>
                <div className="text-[9px] font-mono text-amber-400/70 uppercase tracking-widest">ARtrails Platform</div>
              </div>
            </div>

            {/* Live status */}
            <div className={`ml-auto flex items-center gap-1.5 text-[11px] font-mono px-2.5 py-1 rounded-full border ${
              live ? "border-emerald-500/30 bg-emerald-500/8 text-emerald-400" : "border-amber-500/30 bg-amber-500/8 text-amber-400"
            }`}>
              <span className={`inline-block h-1.5 w-1.5 rounded-full ${live ? "bg-emerald-400 animate-pulse" : "bg-amber-400"}`} />
              {live ? "BRIDGE LIVE" : "CONNECTING…"}
            </div>
          </div>

          <h1 className="text-2xl font-bold mb-2">ARTrails Sovereign Bridge</h1>
          <p className="text-sm text-muted-foreground max-w-2xl mb-5">
            Guardian Posse™ AI Governor is live on{" "}
            <a href="https://ARtrails.replit.app" target="_blank" rel="noopener noreferrer" className="text-amber-400 hover:underline">ARtrails.replit.app</a>.
            Every duck migration waypoint is VCG-gated, CRTA-sealed, AI-governed, and post-quantum protected.
            DuckHuntingAR.com runs on GP sovereignty.
          </p>

          {/* KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { v: intel?.relay.totalPositionsReceived ?? status?.telemetryStored ?? 0, l: "Waypoints Sealed",   c: "text-emerald-400" },
              { v: intel?.crta.totalSealed ?? status?.receiptsSealed ?? 0,              l: "DMAT-CR Receipts",  c: "text-cyan-400" },
              { v: brand?.stats?.aiAnalysesGoverned ?? 0,                               l: "AI Analyses",       c: "text-violet-400" },
              { v: intel?.postQuantum.relayChannelSealed ? "ML-KEM-768" : "—",          l: "PQ Algorithm",      c: "text-amber-400" },
            ].map(({ v, l, c }) => (
              <div key={l} className="rounded-lg border border-border/30 bg-background/40 px-3 py-2.5">
                <div className={`text-lg font-bold font-mono ${c}`}>{v}</div>
                <div className="text-[10px] text-muted-foreground/60">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ── ② AI Key + Send bar ──────────────────────────────────────────── */}
      <motion.div {...fade(0.05)} className="rounded-xl border border-border/40 bg-card/60 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest shrink-0">API Key</div>
          <input
            type="password"
            placeholder="KOJIE_API_KEY — required for telemetry + AI Governor"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            className="flex-1 min-w-48 text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-emerald-500/50"
          />
          <button
            onClick={sendTest} disabled={sending}
            className="flex items-center gap-1.5 px-4 py-2 rounded border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-mono font-bold hover:bg-emerald-500/20 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Send className="h-3 w-3" />}
            {sending ? "Sending…" : "Send 5 Duck Positions"}
          </button>
        </div>
        {sendError && <div className="text-[10px] text-red-400 font-mono mt-2">{sendError}</div>}
        {lastResult?.ok && (
          <div className="mt-2 rounded px-3 py-2 bg-emerald-500/8 border border-emerald-500/20 text-[10px] font-mono text-emerald-300/80 flex flex-wrap gap-4">
            <span>✓ Batch {lastResult.batchId?.slice(-10)}</span>
            <span>{lastResult.pointsAccepted} pts accepted</span>
            <span>DMAT: {lastResult.receipt?.receiptId?.slice(-16)}</span>
            <span>CRTA: {lastResult.receipt?.crtaTag?.slice(-12)}</span>
            <span>FLTR: {lastResult.fltrTask?.durationMs}ms</span>
          </div>
        )}
      </motion.div>

      {/* ── ③ AI Governor + DMAT-CR (main panels) ───────────────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <motion.div {...fade(0.1)}>
          <AiGovPanel apiKey={apiKey} />
        </motion.div>

        {/* DMAT-CR receipt chain */}
        <motion.div {...fade(0.12)}>
          <Panel>
            <SectionLabel>DMAT-CR Receipt Chain — GP-#1975</SectionLabel>
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="h-4 w-4 text-cyan-400" />
              <span className="text-sm font-semibold">Duck Migration Attestations</span>
              <span className="ml-auto text-[9px] font-mono text-cyan-400">{intel?.crta.totalSealed ?? 0} sealed</span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              <AnimatePresence initial={false}>
                {(intel?.crta.recentReceipts ?? []).slice(0, 6).map((r: any, i: number) => (
                  <motion.div key={r.receiptId}
                    initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1 - i * 0.12, x: 0 }}
                    className="rounded px-2 py-1.5 bg-cyan-400/5 border border-cyan-400/15 font-mono text-[10px]">
                    <div className="flex justify-between">
                      <span className="text-cyan-300/80">{r.receiptId?.slice(-16)}</span>
                      <span className="text-muted-foreground/50">{r.pointCount}pts · {r.totalFlockSize} birds</span>
                    </div>
                    <div className="flex justify-between mt-0.5">
                      <span className="text-muted-foreground/50 capitalize">{(r.speciesSeen ?? []).join(", ").slice(0, 32)}</span>
                      <span className="text-cyan-400/50">{r.crtaTag?.slice(-8)}</span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {(intel?.crta.recentReceipts ?? []).length === 0 && (
                <div className="text-muted-foreground/40 text-xs font-mono text-center py-6">
                  Send telemetry to generate DMAT-CR attestations
                </div>
              )}
            </div>
          </Panel>
        </motion.div>

        {/* SpiderClaw predictions */}
        <motion.div {...fade(0.14)}>
          <Panel>
            <SectionLabel>CLSC-CR SpiderClaw Scout — GP-#1978</SectionLabel>
            <div className="flex items-center gap-2 mb-3">
              <Eye className="h-4 w-4 text-violet-400" />
              <span className="text-sm font-semibold">Flight Path Predictions</span>
            </div>
            <div className="space-y-2">
              {(intel?.spiderClaw.predictions ?? []).slice(0, 4).map((p: any) => (
                <div key={p.id} className="rounded px-3 py-2 bg-violet-400/5 border border-violet-400/15">
                  <div className="flex justify-between mb-1">
                    <span className="text-xs font-semibold capitalize text-violet-300">{p.species}</span>
                    <span className="text-[10px] font-mono text-violet-400/70">{(p.confidence * 100).toFixed(0)}% · {p.predictedFlightPath?.length} waypoints</span>
                  </div>
                  <div className="text-[10px] text-muted-foreground/60">{(p.habitatZones ?? []).join(" · ").slice(0, 52)}</div>
                  <div className="text-[10px] font-mono text-violet-400/40 mt-0.5">{p.cdcrId?.slice(-16)}</div>
                </div>
              ))}
              {(intel?.spiderClaw.predictions ?? []).length === 0 && (
                <div className="text-muted-foreground/40 text-xs font-mono text-center py-4">Predictions auto-generate on telemetry receipt</div>
              )}
            </div>
          </Panel>
        </motion.div>

        {/* GP_RTOS + PQ */}
        <motion.div {...fade(0.16)}>
          <Panel>
            <SectionLabel>FLTR-CR GP_RTOS · PQRL-CR Post-Quantum — GP-#1976 / #1979</SectionLabel>
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <Cpu className="h-4 w-4 text-emerald-400" />
                  <span className="text-sm font-semibold">Flock Telemetry Router</span>
                  <span className={`ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                    intel?.gpRtos.status === "live" ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-border/30 text-muted-foreground/40"
                  }`}>{intel?.gpRtos.status?.toUpperCase() ?? "—"}</span>
                </div>
                <div className="space-y-1 text-[10px] font-mono text-muted-foreground/70">
                  <div className="flex justify-between"><span>Task runs</span><span className="text-emerald-400">{intel?.gpRtos.recentFltrRuns ?? 0}</span></div>
                  {intel?.gpRtos.lastFltrRun && (
                    <div className="flex justify-between"><span>Last CDCR</span><span className="text-emerald-400/70">{intel.gpRtos.lastFltrRun.cdcrId?.slice(-16)}</span></div>
                  )}
                </div>
              </div>
              <div className="border-t border-border/30 pt-3">
                <div className="flex items-center gap-2 mb-2">
                  <Lock className="h-4 w-4 text-amber-400" />
                  <span className="text-sm font-semibold">Post-Quantum Relay</span>
                  <span className={`ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                    intel?.postQuantum.relayChannelSealed ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-border/30 text-muted-foreground/40"
                  }`}>{intel?.postQuantum.relayChannelSealed ? "SEALED" : "PENDING"}</span>
                </div>
                <div className="space-y-1 text-[10px] font-mono text-muted-foreground/70">
                  <div className="flex justify-between"><span>KEM</span><span className="text-amber-300/80">ML-KEM-768 (FIPS 203)</span></div>
                  <div className="flex justify-between"><span>Channel</span><span className="text-amber-400/60 truncate max-w-[160px]">{intel?.postQuantum.channelId?.slice(-18)}</span></div>
                </div>
              </div>
            </div>
          </Panel>
        </motion.div>
      </div>

      {/* ── ④ GP Sovereignty Stack — brand forward ───────────────────────── */}
      <motion.div {...fade(0.2)}>
        <Panel>
          <SectionLabel>Guardian Posse™ Sovereignty Stack — Powering ARtrails</SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
            {(brand?.capabilities ?? [
              { id: "ARTB-CR", name: "VCG Govern Gate",        desc: "Every API call validated by VCG at the entry point", patentRef: "GP-NP-106", active: live },
              { id: "DMAT-CR", name: "Migration Attestation",  desc: "Duck positions sealed with CRTA receipt — verifiable offline", patentRef: "GP-NP-106", active: false },
              { id: "FLTR-CR", name: "GP_RTOS Governance",     desc: "Flock ingest governed by GP_RTOS with CDCR seal", patentRef: "GP-NP-105", active: false },
              { id: "CLSC-CR", name: "SpiderClaw AI Scout",    desc: "AI flight predictions — 6 waypoints per species, receipted", patentRef: "GP-NP-106", active: false },
              { id: "PQRL-CR", name: "Post-Quantum Channel",   desc: "ML-KEM-768 CNSA 2.0 quantum-resistant relay link", patentRef: "GP-NP-106", active: live },
              { id: "AIGOV",   name: "AI Governor",            desc: "Every AI call CRTA-receipted — input hash + output sealed", patentRef: "GP-NP-106", active: false },
            ]).map((cap: any) => (
              <div key={cap.id} className={`rounded-lg border p-3 ${
                cap.active ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/30 bg-card/40"
              }`}>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    cap.active ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-border/30 text-muted-foreground/40"
                  }`}>
                    {cap.active && <span className="inline-block h-1 w-1 rounded-full bg-emerald-400 animate-pulse mr-1" />}
                    {cap.id}
                  </span>
                  <span className="text-[10px] font-mono text-muted-foreground/40">{cap.patentRef}</span>
                </div>
                <div className="text-xs font-semibold text-foreground/90 mb-0.5">{cap.name}</div>
                <div className="text-[10px] text-muted-foreground/60 leading-relaxed">{cap.desc}</div>
              </div>
            ))}
          </div>

          {/* Embed badge */}
          <div className="rounded-lg border border-border/30 bg-background/40 p-4">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">Embed on ARtrails — "Powered by Guardian Posse™" Badge</span>
              <CopyButton text={brand?.embedBadge?.html ?? `<a href="https://gpcybersecurity.com">Sovereign AI by Guardian Posse™</a>`} />
            </div>
            <div className="text-[10px] font-mono text-muted-foreground/70 bg-background/60 rounded p-2 border border-border/20 overflow-x-auto break-all">
              {brand?.embedBadge?.html ?? `<a href="https://gpcybersecurity.com" ...>🛡 Sovereign AI by Guardian Posse™</a>`}
            </div>
            <div className="mt-2 flex items-center gap-2">
              <span className="text-[10px] text-muted-foreground/50">Preview:</span>
              <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-emerald-500/40 bg-emerald-500/8 font-mono text-[11px] text-emerald-400 hover:bg-emerald-500/15 transition-colors">
                🛡 Sovereign AI by Guardian Posse™
              </a>
            </div>
          </div>
        </Panel>
      </motion.div>

      {/* ── ⑤ Integration endpoints ─────────────────────────────────────── */}
      <motion.div {...fade(0.25)}>
        <Panel>
          <SectionLabel>Live Endpoints — ARtrails.replit.app Integration</SectionLabel>
          <div className="flex flex-wrap gap-2">
            {[
              { href: `${base}/api/artrails/status`,         label: "Bridge Status",      cls: "border-emerald-500/30 text-emerald-300" },
              { href: `${base}/api/artrails/intelligence`,   label: "Intelligence Feed",  cls: "border-cyan-500/30 text-cyan-300" },
              { href: `${base}/api/artrails/brand-manifest`, label: "Brand Manifest",     cls: "border-violet-500/30 text-violet-300" },
              { href: `${base}/api/artrails/receipts`,       label: "Receipt Log",        cls: "border-amber-500/30 text-amber-300" },
              { href: `${base}/api/artrails/pq-status`,      label: "PQ Status",          cls: "border-border/40 text-muted-foreground" },
              { href: `${base}/api/artrails/ai-govern-log`,  label: "AI Gov Log",         cls: "border-border/40 text-muted-foreground" },
            ].map(({ href, label, cls }) => (
              <a key={label} href={href} target="_blank" rel="noopener noreferrer"
                className={`px-3 py-1.5 rounded border text-[11px] font-mono hover:opacity-80 transition-opacity ${cls}`}>
                {label} ↗
              </a>
            ))}
          </div>
        </Panel>
      </motion.div>
    </div>
  );
}
