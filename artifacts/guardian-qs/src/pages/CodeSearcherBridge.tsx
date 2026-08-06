/**
 * CodeSearcherBridge.tsx — Guardian QS
 * Guardian Posse™ × CodeSearcher — AI Security Gov^rnd Command Center
 * FAM-CSB · GP-NP-108 · GP-#1986–#1991
 *
 * Co-branded sovereign intelligence platform:
 *   ① GP brand forward — capability stack powering CodeSearcher
 *   ② AI Security Governor — every search batch CRTA-receipted
 *   ③ Live SRCH-CR receipt chain + VULN-CR pattern feed
 *   ④ SpiderClaw code pattern scout (CVE/OWASP signatures)
 *   ⑤ PQ relay status + embed badge
 */

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { getApiBase } from "@/lib/api";
import {
  Shield, Lock, Send, Eye, Cpu, Loader2,
  ShieldCheck, Brain, Zap, CheckCircle2, Copy, Check,
  Activity, Radio, Sparkles, ArrowRight, Code2,
  AlertTriangle, Search, Terminal,
} from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

type BridgeStatus = {
  ok: boolean; version: string; uptimeMs: number;
  capabilities: string[]; queriesStored: number;
  receiptsSealed: number; vulnScansRun: number;
};

type Intel = {
  ok: boolean;
  relay: { totalQueriesReceived: number; totalBatchesSealed: number };
  security: { latestRiskScore: number; totalScans: number; recentVulnReceipts: any[]; topPatterns: any[] };
  srch: { totalSealed: number; recentReceipts: any[]; latestCrtaTag: string | null };
  spiderClaw: { patternScans: any[]; totalScans: number };
  postQuantum: { algorithm: string; channelId: string; channelSealed: boolean };
};

type BrandManifest = {
  ok: boolean;
  partner: { name: string; platform: string; url: string };
  sovereigntyProvider: { name: string; url: string; tagline: string };
  capabilities: { id: string; name: string; desc: string; patentRef: string; active: boolean }[];
  stats: { queriesSealed: number; receiptsIssued: number; vulnScansRun: number; aiGovernanceRuns: number; pqChannelId: string };
  embedBadge: { html: string; markdownBadge: string };
};

type AiSgResult = {
  ok: boolean;
  receipt: {
    receiptId: string;
    inputHash: string;
    modelVersion: string;
    analysis: {
      executiveSummary: string;
      overallRiskLevel: string;
      overallRiskScore: number;
      criticalFindings: string[];
      recommendations: string[];
      owaspCoverage: { ref: string; finding: string; status: string }[];
      complianceImpact: { framework: string; impact: string }[];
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
        const r = await fetch(`${base}/api/codesearcher/status`);
        if (r.ok && mounted) { setData(await r.json()); setLive(true); }
      } catch { if (mounted) setLive(false); }
    };
    poll();
    const id = setInterval(poll, 5000);
    return () => { mounted = false; clearInterval(id); };
  }, []);
  return { data, live };
}

function useIntel() {
  const [data, setData] = useState<Intel | null>(null);
  useEffect(() => {
    let mounted = true;
    const base = getApiBase();
    const poll = async () => {
      try {
        const r = await fetch(`${base}/api/codesearcher/intel`);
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
    const fetch_ = () =>
      fetch(`${base}/api/codesearcher/brand-manifest`)
        .then(r => r.json()).then(setData).catch(() => {});
    fetch_();
    const id = setInterval(fetch_, 15_000);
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
      {copied ? <Check className="h-3 w-3 text-blue-400" /> : <Copy className="h-3 w-3" />}
      {copied ? "Copied" : "Copy"}
    </button>
  );
}

const RISK_COLOR: Record<string, string> = {
  critical: "text-red-400",
  high:     "text-orange-400",
  medium:   "text-amber-400",
  low:      "text-emerald-400",
  clean:    "text-emerald-400",
};

const RISK_BORDER: Record<string, string> = {
  critical: "border-red-500/40 bg-red-500/8",
  high:     "border-orange-500/40 bg-orange-500/8",
  medium:   "border-amber-500/40 bg-amber-500/8",
  low:      "border-emerald-500/40 bg-emerald-500/8",
  clean:    "border-emerald-500/40 bg-emerald-500/8",
};

// ── AI Security Governor Panel ────────────────────────────────────────────────

function AiSgPanel({ apiKey }: { apiKey: string }) {
  const [result, setResult] = useState<AiSgResult | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [autoLog, setAutoLog] = useState<any[]>([]);

  useEffect(() => {
    const base = getApiBase();
    const poll = () =>
      fetch(`${base}/api/codesearcher/ai-govern-log`)
        .then(r => r.json()).then(d => { if (d.ok) setAutoLog(d.receipts ?? []); }).catch(() => {});
    poll();
    const id = setInterval(poll, 10_000);
    return () => clearInterval(id);
  }, []);

  async function runAnalysis() {
    if (!apiKey.trim()) { setError("Enter KOJIE_API_KEY above to run AI Security Governor"); return; }
    setError(""); setRunning(true);
    const base = getApiBase();
    try {
      const r = await fetch(`${base}/api/codesearcher/ai-govern`, {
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
  const level = latest?.analysis?.overallRiskLevel ?? "clean";

  return (
    <Panel>
      <SectionLabel>AI Gov^rnd — AI Security Governor · AISG-CR</SectionLabel>
      <div className="flex items-center gap-2 mb-4">
        <Brain className="h-4 w-4 text-blue-400" />
        <span className="text-sm font-semibold">Code Security Analysis</span>
        <span className="ml-auto text-[9px] font-mono text-muted-foreground/50">{autoLog.length} governed</span>
        <button
          onClick={runAnalysis}
          disabled={running}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded border border-blue-500/40 bg-blue-500/10 text-blue-300 text-[11px] font-mono font-bold hover:bg-blue-500/20 transition-colors disabled:opacity-50"
        >
          {running ? <Loader2 className="h-3 w-3 animate-spin" /> : <Sparkles className="h-3 w-3" />}
          {running ? "Governing…" : "Run AI Gov^rnd"}
        </button>
      </div>

      {error && <div className="text-[10px] text-red-400 font-mono mb-3">{error}</div>}

      {latest ? (
        <div className="space-y-3">
          {/* CRTA receipt header */}
          <div className="rounded px-3 py-2 bg-blue-500/8 border border-blue-500/20 font-mono text-[10px]">
            <div className="flex justify-between mb-1">
              <span className="text-blue-300 font-bold">{latest.receiptId}</span>
              <span className="text-muted-foreground/50">{latest.modelVersion}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground/50">Input: {latest.inputHash}</span>
              <span className="text-blue-400/60">CRTA: {latest.crtaTag?.slice(-12)}</span>
            </div>
          </div>

          {/* Analysis output */}
          <div className={`rounded px-3 py-2.5 border text-[10px] font-mono font-bold ${RISK_BORDER[level] ?? "border-border/30"}`}>
            <span className={RISK_COLOR[level] ?? "text-foreground"}>
              {(level ?? "clean").toUpperCase()} RISK
            </span>
            <span className="text-muted-foreground/50 ml-2 font-normal">Score: {latest.analysis?.overallRiskScore}/100</span>
          </div>

          <div className="rounded px-3 py-3 bg-background/40 border border-border/30 space-y-2.5">
            <p className="text-xs text-foreground/80 leading-relaxed">{latest.analysis?.executiveSummary}</p>

            {(latest.analysis?.criticalFindings ?? []).length > 0 && (
              <div>
                <div className="text-[10px] font-mono text-red-400/70 mb-1.5">Critical Findings</div>
                <div className="space-y-1">
                  {(latest.analysis.criticalFindings ?? []).map((f: string, i: number) => (
                    <div key={i} className="flex gap-2 text-[11px] text-muted-foreground/80">
                      <AlertTriangle className="h-3 w-3 text-red-400 shrink-0 mt-0.5" />
                      <span>{f}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(latest.analysis?.recommendations ?? []).length > 0 && (
              <div>
                <div className="text-[10px] font-mono text-blue-400/70 mb-1.5">Recommendations</div>
                <div className="space-y-1">
                  {(latest.analysis.recommendations ?? []).map((r: string, i: number) => (
                    <div key={i} className="flex gap-2 text-[11px] text-muted-foreground/80">
                      <span className="text-blue-400 shrink-0">→</span><span>{r}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {(latest.analysis?.complianceImpact ?? []).length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {(latest.analysis.complianceImpact ?? []).map((c: any) => (
                  <span key={c.framework} className="text-[9px] font-mono border border-blue-500/20 bg-blue-500/8 text-blue-300/70 px-1.5 py-0.5 rounded">
                    {c.framework}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded px-3 py-6 bg-background/40 border border-border/30 text-center">
          <Brain className="h-6 w-6 text-blue-400/30 mx-auto mb-2" />
          <p className="text-xs text-muted-foreground/50 font-mono">Send queries first, then run AI Gov^rnd analysis</p>
          <p className="text-[10px] text-muted-foreground/40 mt-1">Every analysis is CRTA-receipted · input hash + output sealed</p>
        </div>
      )}
    </Panel>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────

export default function CodeSearcherBridge() {
  const { data: status, live } = useBridgeStatus();
  const intel = useIntel();
  const brand = useBrandManifest();
  const [apiKey, setApiKey] = useState("");
  const [sending, setSending] = useState(false);
  const [lastResult, setLastResult] = useState<any>(null);
  const [sendError, setSendError] = useState("");
  const [badgeCopied, setBadgeCopied] = useState(false);

  const base = getApiBase();

  async function sendTestQueries() {
    if (!apiKey.trim()) { setSendError("Enter KOJIE_API_KEY to send queries"); return; }
    setSendError(""); setSending(true); setLastResult(null);
    try {
      const r = await fetch(`${base}/api/codesearcher/query`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-api-key": apiKey.trim() },
        body: JSON.stringify({
          sourceId: "guardian-qs",
          queries: [
            { query: "password = 'secret123'",              language: "python",     resultCount: 12 },
            { query: "apiKey: process.env.API_KEY",         language: "javascript", resultCount: 8  },
            { query: "SELECT * FROM users WHERE id = ' + id", language: "java",    resultCount: 5  },
            { query: "eval(request.body.code)",             language: "javascript", resultCount: 3  },
            { query: "md5(password)",                       language: "php",        resultCount: 19 },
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
      <motion.div {...fade(0)} className="rounded-2xl border border-blue-500/20 bg-gradient-to-br from-card/80 via-background/60 to-card/40 p-6 overflow-hidden relative">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 right-0 w-64 h-64 rounded-full bg-blue-500/5 blur-3xl" />
          <div className="absolute bottom-0 left-0 w-48 h-48 rounded-full bg-emerald-500/5 blur-3xl" />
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
              <span className="text-[10px] font-mono uppercase tracking-widest">governs</span>
              <div className="h-px w-8 bg-border/50" />
            </div>

            {/* CodeSearcher brand */}
            <div className="flex items-center gap-2">
              <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-blue-500/20 to-blue-500/5 border border-blue-500/30 flex items-center justify-center">
                <Code2 className="h-5 w-5 text-blue-400" />
              </div>
              <div>
                <div className="text-xs font-bold text-foreground">CodeSearcher</div>
                <div className="text-[9px] font-mono text-blue-400/70 uppercase tracking-widest">codesearcher.replit.app</div>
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

          <h1 className="text-2xl font-bold mb-2">CodeSearcher Sovereign Bridge</h1>
          <p className="text-sm text-muted-foreground max-w-2xl mb-5">
            Guardian Posse™ AI Governor is live on{" "}
            <a href="https://codesearcher.replit.app" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline">codesearcher.replit.app</a>.
            Every code search query is VCG-gated, CRTA-sealed, AI-governed for security risk, and post-quantum protected.
            CodeSearcher runs on GP sovereignty.
          </p>

          {/* KPI strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[
              { v: intel?.srch.totalSealed ?? status?.receiptsSealed ?? 0,      l: "Queries Sealed",    c: "text-blue-400"    },
              { v: intel?.security.totalScans ?? status?.vulnScansRun ?? 0,     l: "Vuln Scans Run",    c: "text-red-400"     },
              { v: intel?.security.latestRiskScore ?? 0,                         l: "Latest Risk Score", c: "text-orange-400"  },
              { v: intel?.postQuantum.channelSealed ? "ML-KEM-768" : "—",       l: "PQ Algorithm",      c: "text-emerald-400" },
            ].map(({ v, l, c }) => (
              <div key={l} className="rounded-lg border border-border/30 bg-background/40 px-3 py-2.5">
                <div className={`text-lg font-bold font-mono ${c}`}>{v}</div>
                <div className="text-[10px] text-muted-foreground/60">{l}</div>
              </div>
            ))}
          </div>
        </div>
      </motion.div>

      {/* ── ② API Key + Send bar ──────────────────────────────────────────── */}
      <motion.div {...fade(0.05)} className="rounded-xl border border-border/40 bg-card/60 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest shrink-0">API Key</div>
          <input
            type="password"
            placeholder="KOJIE_API_KEY — required for query submission + AI Governor"
            value={apiKey}
            onChange={e => setApiKey(e.target.value)}
            className="flex-1 min-w-48 text-xs font-mono bg-background/60 border border-border/40 rounded px-3 py-2 text-foreground/80 placeholder:text-muted-foreground/30 focus:outline-none focus:border-blue-500/50"
          />
          <button
            onClick={sendTestQueries} disabled={sending}
            className="flex items-center gap-1.5 px-4 py-2 rounded border border-blue-500/40 bg-blue-500/10 text-blue-300 text-xs font-mono font-bold hover:bg-blue-500/20 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {sending ? <Loader2 className="h-3 w-3 animate-spin" /> : <Search className="h-3 w-3" />}
            {sending ? "Sending…" : "Send 5 Test Queries"}
          </button>
        </div>
        {sendError && <div className="text-[10px] text-red-400 font-mono mt-2">{sendError}</div>}
        {lastResult?.ok && (
          <div className="mt-2 rounded px-3 py-2 bg-blue-500/8 border border-blue-500/20 text-[10px] font-mono text-blue-300/80 flex flex-wrap gap-4">
            <span>✓ Batch {lastResult.batchId?.slice(-10)}</span>
            <span>{lastResult.queriesAccepted} queries sealed</span>
            <span>SRCH: {lastResult.srchReceipt?.receiptId?.slice(-16)}</span>
            <span>VULN Risk: {lastResult.vulnReceipt?.riskScore}/100</span>
            <span>CRTA: {lastResult.srchReceipt?.crtaTag?.slice(-12)}</span>
          </div>
        )}
      </motion.div>

      {/* ── ③ AI Security Governor + SRCH-CR receipt chain ───────────────── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <motion.div {...fade(0.1)}>
          <AiSgPanel apiKey={apiKey} />
        </motion.div>

        {/* SRCH-CR receipt chain */}
        <motion.div {...fade(0.12)}>
          <Panel>
            <SectionLabel>SRCH-CR Receipt Chain — GP-#1987</SectionLabel>
            <div className="flex items-center gap-2 mb-3">
              <ShieldCheck className="h-4 w-4 text-blue-400" />
              <span className="text-sm font-semibold">Search Query Attestations</span>
              <span className="ml-auto text-[9px] font-mono text-blue-400">{intel?.srch.totalSealed ?? 0} sealed</span>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              <AnimatePresence initial={false}>
                {(intel?.srch.recentReceipts ?? []).slice(0, 6).map((r: any, i: number) => (
                  <motion.div key={r.receiptId}
                    initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1 - i * 0.12, x: 0 }}
                    className="rounded px-2 py-1.5 bg-blue-400/5 border border-blue-400/15 font-mono text-[10px]">
                    <div className="flex justify-between">
                      <span className="text-blue-300/80">{r.receiptId?.slice(-16)}</span>
                      <span className="text-muted-foreground/50">{r.queryCount} queries</span>
                    </div>
                    <div className="flex justify-between mt-0.5">
                      <span className="text-muted-foreground/50 capitalize">{(r.languagesSeen ?? []).join(", ").slice(0, 32) || "all languages"}</span>
                      <span className="text-blue-400/50">{r.crtaTag?.slice(-8)}</span>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
              {(intel?.srch.recentReceipts ?? []).length === 0 && (
                <div className="text-muted-foreground/40 text-xs font-mono text-center py-6">
                  Send queries to generate SRCH-CR attestations
                </div>
              )}
            </div>
          </Panel>
        </motion.div>

        {/* SpiderClaw pattern scan */}
        <motion.div {...fade(0.14)}>
          <Panel>
            <SectionLabel>SPCS-CR SpiderClaw Pattern Scout — GP-#1989</SectionLabel>
            <div className="flex items-center gap-2 mb-3">
              <Eye className="h-4 w-4 text-orange-400" />
              <span className="text-sm font-semibold">CVE / OWASP Signatures</span>
            </div>
            <div className="space-y-2">
              {(intel?.spiderClaw.patternScans ?? []).slice(0, 4).map((p: any) => (
                <div key={p.id} className={`rounded px-3 py-2 border ${
                  p.severity === "critical" ? "bg-red-500/5 border-red-500/20" :
                  p.severity === "high"     ? "bg-orange-500/5 border-orange-500/20" :
                  p.severity === "medium"   ? "bg-amber-500/5 border-amber-500/20" :
                                              "bg-border/10 border-border/20"
                }`}>
                  <div className="flex justify-between mb-0.5">
                    <span className={`text-xs font-semibold capitalize ${RISK_COLOR[p.severity] ?? "text-foreground"}`}>{p.pattern}</span>
                    <span className={`text-[9px] font-mono uppercase px-1.5 py-0.5 rounded border ${
                      p.severity === "critical" ? "border-red-500/40 text-red-400" :
                      p.severity === "high"     ? "border-orange-500/40 text-orange-400" :
                      p.severity === "medium"   ? "border-amber-500/40 text-amber-400" :
                                                  "border-border/30 text-muted-foreground/60"
                    }`}>{p.severity}</span>
                  </div>
                  <div className="flex justify-between text-[10px] text-muted-foreground/60">
                    <span>{p.owaspRef ?? "—"} · {p.matchCount} matches</span>
                    <span className="font-mono">{(p.confidence * 100).toFixed(0)}% conf</span>
                  </div>
                  <div className="text-[10px] font-mono text-orange-400/40 mt-0.5">{p.cdcrId?.slice(-16)}</div>
                </div>
              ))}
              {(intel?.spiderClaw.patternScans ?? []).length === 0 && (
                <div className="text-muted-foreground/40 text-xs font-mono text-center py-4">Pattern scans auto-generate on query receipt</div>
              )}
            </div>
          </Panel>
        </motion.div>

        {/* VULN-CR + PQ status */}
        <motion.div {...fade(0.16)}>
          <Panel>
            <SectionLabel>VULN-CR Pattern Receipt · PQCS-CR Post-Quantum — GP-#1988 / #1991</SectionLabel>
            <div className="space-y-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <AlertTriangle className="h-4 w-4 text-orange-400" />
                  <span className="text-sm font-semibold">Latest Vulnerability Receipt</span>
                  <span className={`ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                    (intel?.security.latestRiskScore ?? 0) > 50
                      ? "border-orange-500/40 bg-orange-500/10 text-orange-300"
                      : "border-emerald-500/40 bg-emerald-500/10 text-emerald-300"
                  }`}>
                    Risk {intel?.security.latestRiskScore ?? 0}/100
                  </span>
                </div>
                <div className="space-y-1 text-[10px] font-mono text-muted-foreground/70">
                  {(intel?.security.topPatterns ?? []).slice(0, 3).map((p: any, i: number) => (
                    <div key={i} className="flex justify-between">
                      <span className={RISK_COLOR[p.severity] ?? "text-foreground"}>{p.pattern}</span>
                      <span className="text-muted-foreground/50">{p.count} hits</span>
                    </div>
                  ))}
                  {(intel?.security.topPatterns ?? []).length === 0 && (
                    <div className="text-muted-foreground/40">No patterns yet — send queries to scan</div>
                  )}
                </div>
              </div>
              <div className="border-t border-border/30 pt-3">
                <div className="flex items-center gap-2 mb-2">
                  <Lock className="h-4 w-4 text-emerald-400" />
                  <span className="text-sm font-semibold">Post-Quantum Relay</span>
                  <span className={`ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                    intel?.postQuantum.channelSealed ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-300" : "border-border/30 text-muted-foreground/40"
                  }`}>{intel?.postQuantum.channelSealed ? "SEALED" : "PENDING"}</span>
                </div>
                <div className="space-y-1 text-[10px] font-mono text-muted-foreground/70">
                  <div className="flex justify-between"><span>KEM</span><span className="text-emerald-300/80">ML-KEM-768 (FIPS 203)</span></div>
                  <div className="flex justify-between"><span>Channel</span><span className="text-emerald-400/60 truncate max-w-[160px]">{intel?.postQuantum.channelId?.slice(-18)}</span></div>
                </div>
              </div>
            </div>
          </Panel>
        </motion.div>
      </div>

      {/* ── ④ GP Sovereignty Stack — brand forward ───────────────────────── */}
      <motion.div {...fade(0.2)}>
        <Panel>
          <SectionLabel>Guardian Posse™ Sovereignty Stack — Powering CodeSearcher</SectionLabel>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
            {(brand?.capabilities ?? [
              { id: "CSBA-CR", name: "VCG Govern Gate",       desc: "Every API call validated by VCG — tamper-evident at the entry point", patentRef: "GP-NP-108", active: live },
              { id: "SRCH-CR", name: "Search Attestation",    desc: "Query batches sealed with CRTA receipt — verifiable offline",          patentRef: "GP-NP-108", active: false },
              { id: "VULN-CR", name: "Vulnerability Receipt", desc: "OWASP Top-10 pattern scan on every batch — receipted",                  patentRef: "GP-NP-108", active: false },
              { id: "SPCS-CR", name: "SpiderClaw Scout",      desc: "CVE/OWASP pattern reconnaissance — CDCR-sealed per scan",              patentRef: "GP-NP-108", active: false },
              { id: "PQCS-CR", name: "Post-Quantum Channel",  desc: "ML-KEM-768 (FIPS 203) relay link — CNSA 2.0 compliant",               patentRef: "GP-NP-108", active: live },
              { id: "AISG-CR", name: "AI Security Governor",  desc: "Every AI call CRTA-receipted — input hash + output sealed",            patentRef: "GP-NP-108", active: false },
            ]).map((cap: any) => (
              <div key={cap.id} className={`rounded-lg border p-3 ${
                cap.active ? "border-blue-500/30 bg-blue-500/5" : "border-border/30 bg-card/40"
              }`}>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                    cap.active ? "border-blue-500/40 bg-blue-500/10 text-blue-300" : "border-border/30 text-muted-foreground/40"
                  }`}>
                    {cap.active && <span className="inline-block h-1 w-1 rounded-full bg-blue-400 animate-pulse mr-1" />}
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
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">Embed on CodeSearcher — "AI Governed by Guardian Posse™" Badge</span>
              <CopyButton text={brand?.embedBadge?.html ?? `<a href="https://gpcybersecurity.com">AI Governed by Guardian Posse™</a>`} />
            </div>
            <div className="rounded bg-background/60 border border-border/20 px-3 py-2 font-mono text-[10px] text-muted-foreground/70 overflow-x-auto whitespace-nowrap">
              {brand?.embedBadge?.html ?? `<a href="https://gpcybersecurity.com" ...>🛡 AI Governed by Guardian Posse™</a>`}
            </div>
            <div className="mt-3 flex justify-center">
              <a
                href="https://gpcybersecurity.com"
                target="_blank"
                rel="noopener noreferrer"
                style={{ display: "inline-flex", alignItems: "center", gap: "6px", padding: "4px 10px", border: "1px solid rgba(0,180,255,0.4)", borderRadius: "6px", background: "rgba(0,180,255,0.06)", fontFamily: "monospace", fontSize: "11px", color: "#00b4ff", textDecoration: "none" }}
              >
                🛡 AI Governed by Guardian Posse™
              </a>
            </div>
          </div>
        </Panel>
      </motion.div>

      {/* ── ⑤ Integration guide for CodeSearcher devs ────────────────────── */}
      <motion.div {...fade(0.24)}>
        <Panel>
          <SectionLabel>Integration Guide — Connect codesearcher.replit.app</SectionLabel>
          <div className="space-y-4">
            <p className="text-xs text-muted-foreground/70 leading-relaxed">
              Add these calls to your CodeSearcher Streamlit app to bring GP AI governance to every search session.
              Each query batch gets a SRCH-CR tamper-evident receipt and an immediate VULN-CR security scan.
            </p>

            {[
              {
                label: "1. Submit a query batch (seal + scan)",
                method: "POST", endpoint: "/api/codesearcher/query",
                note: "Returns SRCH-CR receipt + VULN-CR risk score immediately",
                body: JSON.stringify({
                  sourceId: "codesearcher",
                  queries: [
                    { query: "hardcoded_secret", language: "python", resultCount: 7 },
                    { query: "eval(user_input)", language: "javascript", resultCount: 3 },
                  ],
                }, null, 2),
              },
              {
                label: "2. Pull security intelligence overlays",
                method: "GET", endpoint: "/api/codesearcher/intel",
                note: "Returns VULN-CR history, SpiderClaw patterns, PQ relay status",
              },
              {
                label: "3. Run AI Security Governor",
                method: "POST", endpoint: "/api/codesearcher/ai-govern",
                note: "AI analysis of recent query corpus — AISG-CR receipt issued",
              },
            ].map(({ label, method, endpoint, note, body }) => (
              <div key={endpoint} className="rounded-lg border border-border/30 bg-background/40">
                <div className="flex items-center justify-between px-3 py-2 border-b border-border/20">
                  <span className="text-[11px] font-semibold text-foreground/80">{label}</span>
                  <CopyButton text={`${method} ${endpoint}`} />
                </div>
                <div className="px-3 py-2">
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      method === "POST" ? "bg-blue-500/15 text-blue-300" : "bg-emerald-500/15 text-emerald-300"
                    }`}>{method}</span>
                    <span className="text-[11px] font-mono text-foreground/70">{endpoint}</span>
                  </div>
                  <p className="text-[10px] text-muted-foreground/60 mb-2">{note}</p>
                  {body && (
                    <pre className="text-[9px] font-mono text-muted-foreground/50 bg-background/40 rounded p-2 overflow-x-auto">{body}</pre>
                  )}
                  <div className="mt-1 text-[9px] font-mono text-muted-foreground/40">
                    Header: <span className="text-blue-400/60">x-api-key: KOJIE_API_KEY</span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Sibling links */}
          <div className="mt-5 pt-4 border-t border-border/20 flex flex-wrap gap-3">
            <a href="/artrails-bridge" className="flex items-center gap-1.5 text-[11px] font-mono text-amber-400/70 hover:text-amber-400 transition-colors">
              <ArrowRight className="h-3 w-3" />ARTrails Bridge — DuckHuntingAR.com
            </a>
            <a href="/safety-beacon" className="flex items-center gap-1.5 text-[11px] font-mono text-orange-400/70 hover:text-orange-400 transition-colors">
              <ArrowRight className="h-3 w-3" />Safety Beacon — Hunter Emergency SOS
            </a>
            <a href="/emergency-management" className="flex items-center gap-1.5 text-[11px] font-mono text-red-400/70 hover:text-red-400 transition-colors">
              <ArrowRight className="h-3 w-3" />Emergency Management — FEMA ICS
            </a>
          </div>
        </Panel>
      </motion.div>

    </div>
  );
}
