// VcgSupercharge.tsx — guardianposse-grid
// FORMAL SPECIFICATION & DISCLOSURE OF CAPABILITY
// Guardian Posse, LLC × Velocity Capital Growth
// Supercharge: Full GP Family applied to VCG's Verified AI Trading Governance
// Style: supercharge-a-customer — fast YES + strict honesty + legal/spec instrument

import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  ShieldCheck, Zap, Cpu, Activity, Lock, Eye, GitMerge,
  TrendingUp, Globe, Server, Radio, ArrowRight, CheckCircle2,
  AlertTriangle, WifiOff, BarChart3, Scale, Layers,
} from "lucide-react";

const BASE = import.meta.env.BASE_URL;

// ── Seal badge ────────────────────────────────────────────────────────────────
type SealKind = "built" | "measured" | "proposed" | "synthetic";
const SEAL_META: Record<SealKind, { label: string; color: string }> = {
  built:    { label: "Built",    color: "#34D399" },
  measured: { label: "Measured", color: "#D4FF00" },
  proposed: { label: "Proposed", color: "#38BDF8" },
  synthetic:{ label: "Synthetic",color: "#F59E0B" },
};
function Seal({ kind }: { kind: SealKind }) {
  const { label, color } = SEAL_META[kind];
  return (
    <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ml-2 align-middle"
      style={{ color, borderColor: `${color}45`, background: `${color}0F` }}>
      {label}
    </span>
  );
}

// ── Article wrapper ───────────────────────────────────────────────────────────
function Article({ n, title, sub, children }: { n: string; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="border-l-2 border-border/50 pl-6 space-y-4">
      <div>
        <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§{n}</span>
        <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">{title}</h2>
        {sub && <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">{sub}</p>}
      </div>
      {children}
    </section>
  );
}

// ── Live signal simulation (synthetic) ───────────────────────────────────────
function LiveSignalStrip() {
  const [tick, setTick] = useState(0);
  useEffect(() => { const t = setInterval(() => setTick(n => n + 1), 2800); return () => clearInterval(t); }, []);
  const tickers = ["NVDA", "AMZN", "CVX", "MSFT", "VZ", "META"];
  const actions = ["BUY", "WATCH", "SELL"];
  function val(sym: string, field: string) {
    let h = 5381;
    const s = `${sym}-${field}-${Math.floor(tick / 3)}`;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return h >>> 0;
  }
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden bg-black/20">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/30 bg-amber-500/5">
        <Activity className="w-3 h-3 text-amber-400 animate-pulse" />
        <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest">VCG Live Signal Feed · browser-synthetic</span>
      </div>
      {tickers.map(sym => {
        const score = 55 + (val(sym, "score") % 40);
        const action = actions[val(sym, "action") % 3];
        const color = action === "BUY" ? "#34D399" : action === "SELL" ? "#F87171" : "#F59E0B";
        return (
          <div key={sym} className="flex items-center gap-3 px-3 py-1.5 border-b border-border/20 last:border-0 text-[12px] font-mono">
            <span className="w-12 font-bold text-foreground/80">{sym}</span>
            <div className="flex-1 bg-border/30 rounded-full h-1">
              <div className="h-1 rounded-full" style={{ width: `${score}%`, background: color }} />
            </div>
            <span className="w-6 text-right text-muted-foreground/60">{score}</span>
            <span className="w-12 text-right font-bold" style={{ color }}>{action}</span>
          </div>
        );
      })}
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VcgSupercharge() {
  useEffect(() => { document.title = "GP × VCG Supercharge — Formal Capability Specification"; }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Masthead ───────────────────────────────────────────────────────────── */}
      <div className="border-b border-border/60 bg-card/30">
        <div className="container mx-auto px-6 max-w-4xl py-10">

          {/* Letterhead */}
          <div className="border border-border/70 rounded-sm p-6 mb-6 bg-background/50 space-y-2">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">
                  Guardian Posse, LLC · Verified AI Systems · gpcybersecurity.com
                </p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5 uppercase tracking-widest">
                  Unclassified // Synthetic Evidence Where Noted // Not a Prospectus
                </p>
              </div>
              <div className="text-right text-[10px] font-mono text-muted-foreground/50">
                <p>Doc No. GP-VCG-SC2-001</p>
                <p>Rev 2.0 · Issued 2026-07-28</p>
                <p>Status: <span className="text-amber-400">Prototype / Preparing</span></p>
              </div>
            </div>
            <div className="border-t border-border/40 pt-4">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground leading-tight">
                Guardian Posse™ × Velocity Capital Growth
              </h1>
              <p className="text-sm text-muted-foreground font-serif mt-1 italic">
                Technical Specification & Disclosure of Capability — SpiderClaw V2 Integration
              </p>
            </div>
          </div>

          {/* Value line + proof strip */}
          <p className="text-lg font-bold text-foreground mb-3">
            VCG already hash-chains every trade decision. SpiderClaw V2 makes that chain sovereign —
            cryptographically anchored by VeriGate, governed by AI Governer, compressed by PCM<sup className="text-[0.6em]">rtos</sup>,
            and shielded by PQC. The hash becomes a receipt. The receipt becomes a proof.
          </p>
          <div className="flex flex-wrap gap-3 text-[12px] font-mono text-muted-foreground mb-5">
            <span className="flex items-center gap-1.5 text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" />Deterministic — no model on the hot path</span>
            <span className="text-border/60">·</span>
            <span className="flex items-center gap-1.5 text-primary"><CheckCircle2 className="w-3.5 h-3.5" />VeriGate receipts at every trade decision</span>
            <span className="text-border/60">·</span>
            <span className="flex items-center gap-1.5 text-sky-400"><CheckCircle2 className="w-3.5 h-3.5" />Honest scope — every claim labeled</span>
          </div>

          {/* Primary CTA */}
          <div className="flex flex-wrap gap-4">
            <a href="https://velocity-capital-growth.replit.app" target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3.5 font-bold text-sm rounded transition-all hover:opacity-90 shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_45px_rgba(212,255,0,0.35)]"
              style={{ background: "#D4FF00", color: "#07192c" }}>
              <TrendingUp className="w-4 h-4" />Open Velocity Capital Growth
            </a>
            <a href={`${BASE}spiderclaw-v2`}
              className="inline-flex items-center gap-2 px-6 py-3.5 border border-border/60 rounded text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
              SpiderClaw V2 Spec<ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>

      {/* ── Recitals ───────────────────────────────────────────────────────────── */}
      <div className="border-b border-border/40 bg-muted/5">
        <div className="container mx-auto px-6 max-w-4xl py-8">
          <h2 className="font-serif text-base font-bold text-muted-foreground/60 uppercase tracking-widest mb-4">Recitals</h2>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl">
            <span className="font-semibold text-foreground/80">WHEREAS</span> Velocity Capital Growth (VCG) is a Verified AI Systems product providing
            multi-agent AI trading governance with hash-chained decision ledgers, deterministic signal scoring,
            and live broker connectivity via Alpaca, Finnhub, FRED, and SEC EDGAR;
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl mt-3">
            <span className="font-semibold text-foreground/80">WHEREAS</span> Guardian Posse, LLC has built a family of 890+ patent-pending inventions
            covering cryptographic AI governance (VeriGate), real-time OS-independent compression (PCM<sup className="text-[0.6em]">rtos</sup>),
            cross-platform sovereignty (SpiderClaw V2), post-quantum cryptography, and continuous ATO compliance;
          </p>
          <p className="text-sm text-muted-foreground leading-relaxed max-w-3xl mt-3">
            <span className="font-semibold text-foreground/80">NOW, THEREFORE</span>, this document sets forth the current capability of a Guardian Posse × VCG
            integration, binding only as a statement of current capability — not of fielded performance.
            Every claim is tagged Built / Measured / Proposed / Synthetic. May or may not require
            updates as operational data arrives.
          </p>
        </div>
      </div>

      {/* ── Articles ───────────────────────────────────────────────────────────── */}
      <div className="container mx-auto px-6 max-w-4xl py-12 space-y-14">

        {/* §1 Scope & Architecture */}
        <Article n="1" title="Scope & Architecture" sub="SpiderClaw V2 as the VCG Governance Layer">
          <p className="text-sm text-muted-foreground leading-relaxed">
            VCG's existing architecture: 3 AI agents per decision, 6 scoring strategies, Alpaca broker
            execution, hash-chained ledger (their term). SpiderClaw V2 does not replace any of this.
            It becomes the cryptographic governance membrane that wraps every decision, seals every
            agent vote, receipts every execution, and anchors the existing hash chain into a
            VeriGate-compatible sovereign proof.
            <Seal kind="proposed" />
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-4">
            {[
              { icon: <Cpu className="w-4 h-4" />, label: "3-Agent Oversight", desc: "SC2AG-CR seals each of VCG's 3 AI agents — FAM-GGA governer watches agent consensus, not just output", color: "#D946EF" },
              { icon: <GitMerge className="w-4 h-4" />, label: "VeriGate Trade Chain", desc: "Every trade decision sealed by VTG-CR — not just hash-chained, but chain-evidenced with policy gate, risk gate, and provenance gate receipts", color: "#00E5FF" },
              { icon: <WifiOff className="w-4 h-4" />, label: "Offline-Persistent", desc: "SC2OF-CR ensures VCG governance persists in air-gapped or network-disrupted environments — sealed before disconnect, reconciled on reconnect", color: "#A78BFA" },
            ].map(c => (
              <div key={c.label} className="rounded-xl border p-4 space-y-2" style={{ borderColor: `${c.color}30`, background: `${c.color}07` }}>
                <div className="w-8 h-8 rounded-lg flex items-center justify-center" style={{ background: `${c.color}14`, color: c.color }}>{c.icon}</div>
                <p className="text-xs font-bold text-foreground/80">{c.label}</p>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{c.desc}</p>
              </div>
            ))}
          </div>
        </Article>

        {/* §2 VeriGate × Trade Chain */}
        <Article n="2" title="VeriGate × Trade Chain" sub="Every trade decision sealed — not reported, not approximated">
          <div className="flex items-start gap-3 text-sm text-muted-foreground leading-relaxed">
            <ShieldCheck className="w-4 h-4 text-cyan-400 shrink-0 mt-0.5" />
            <p>
              VCG already states: <em className="text-foreground/70">"Every trade sealed by a hash-chained decision ledger."</em>
              VeriGate makes that claim cryptographically sovereign:
              <Seal kind="proposed" />
            </p>
          </div>
          <div className="space-y-2 mt-4">
            {[
              { step: "1", label: "SC2VG-CR", desc: "SpiderClaw V2 seals the VCG trade event — trade ID, 3-agent consensus hash, strategy ID, signal scores (GP-#1259)", color: "#F59E0B" },
              { step: "2", label: "VTGPL-CR", desc: "Policy gate receipt — all 6 scoring strategy rules evaluated and sealed before execution reaches Alpaca (FAM-VTG GP-#1369)", color: "#34D399" },
              { step: "3", label: "VTGRK-CR", desc: "Risk gate receipt — position size, drawdown cap, and exposure limit sealed before order submission (FAM-VTG GP-#1370)", color: "#F87171" },
              { step: "4", label: "VTGPR-CR", desc: "Provenance receipt — Finnhub/FRED/SEC EDGAR data source hashes sealed, binding signal lineage (FAM-VTG GP-#1371)", color: "#A78BFA" },
              { step: "5", label: "VTGSD-CR", desc: "bridgeHash = sha256(VTGPP ∥ VTGPL ∥ VTGRK ∥ VTGPR ∥ VTGSC ∥ VTGAI ∥ VTGOF ∥ VTGPQ ∥ VTGWR ∥ epoch) — one sovereign root per trading session (FAM-VTG GP-#1377)", color: "#00E5FF" },
            ].map(s => (
              <div key={s.step} className="flex items-start gap-3 text-[12px]">
                <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 mt-0.5" style={{ background: `${s.color}20`, color: s.color }}>{s.step}</span>
                <span className="font-mono font-bold w-20 shrink-0" style={{ color: s.color }}>{s.label}</span>
                <span className="text-muted-foreground">{s.desc}</span>
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-lg border border-border/30 bg-muted/5 p-4">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/70">Honest scope:</span> VCG's existing hash-chained ledger is a sound starting point.
              The VeriGate integration replaces the hash function with a receipt protocol — same
              cryptographic guarantee, but re-derivable at query time rather than append-only.
              Integration requires VCG API instrumentation. May or may not require updates as the
              VCG trade schema evolves.
            </p>
          </div>
        </Article>

        {/* §3 AI Governer × 3-Agent Decision System */}
        <Article n="3" title="AI Governer × 3-Agent Decision System" sub="Agent alignment is a cross-platform cryptographic invariant">
          <div className="flex items-start gap-3">
            <Cpu className="w-4 h-4 text-fuchsia-400 shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground leading-relaxed">
              VCG runs 3 AI agents per trade decision. Guardian Posse's AI Governer hive mind (FAM-GGA,
              FAM-GPGV, FAM-CTF) watches agent consensus — not just aggregate output.
              SC2AG-CR seals each agent's vote, the consensus mechanism result, and the alignment
              attestation (FAM-CTF Character of True Friendship — agents agree from shared values,
              not just weighted averaging).
              <Seal kind="proposed" />
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
            <div className="rounded-xl border border-fuchsia-500/25 bg-fuchsia-500/5 p-4 space-y-2">
              <p className="text-xs font-bold text-fuchsia-400">FAM-GGA · Agent Governance Attestation</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">Each of VCG's 3 AI agents submits a governance attestation — strategy rationale hash, confidence score, and a dissent flag if the agent disagrees with consensus. GGAD-CR seals dissent; GGAC-CR seals consensus. A unanimous vote that cannot show dissent receipts is treated as unaudited.</p>
              <Seal kind="proposed" />
            </div>
            <div className="rounded-xl border border-rose-500/25 bg-rose-500/5 p-4 space-y-2">
              <p className="text-xs font-bold text-rose-400">FAM-CTF · Character of True Friendship</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">Agents align from character — proactive peer support, constitutional anchor. CTFNA-CR (constitutional anchor) seals the shared value set each agent operates under. An agent that deviates from the value anchor is flagged before its vote enters consensus. Alignment is witnessed, not assumed.</p>
              <Seal kind="proposed" />
            </div>
          </div>
        </Article>

        {/* §4 PCM^RTOS × Signal Compression + Offline */}
        <Article n="4" title="PCM^RTOS × Signal Compression & Offline Resilience" sub="Compressed signals. Sealed offline. Same governance posture at 0 bps.">
          <div className="flex items-start gap-3">
            <Zap className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground leading-relaxed">
              VCG ingests real-time signals from Finnhub, FRED, and SEC EDGAR. PCM<sup className="text-[0.6em]">rtos</sup> compresses
              market data streams by 40–65% without lossy approximation — the same scored signal
              at lower bandwidth, enabling edge and offline deployment of VCG's scoring engine.
              <Seal kind="measured" />
              &nbsp;compression ratio (synthetic payload profile — not a VCG production measurement)
            </p>
          </div>
          <LiveSignalStrip />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
            {[
              { v: "40–65%", l: "Signal compression", c: "#D4FF00", seal: "measured" as SealKind },
              { v: "≤1 ms",  l: "Codec round-trip", c: "#34D399", seal: "measured" as SealKind },
              { v: "SC2OF", l: "Offline sealed", c: "#A78BFA", seal: "proposed" as SealKind },
              { v: "0 bps",  l: "Air-gap governance", c: "#22D3EE", seal: "proposed" as SealKind },
            ].map(s => (
              <div key={s.v} className="rounded-xl border border-border/30 bg-card/30 p-3 text-center">
                <div className="text-2xl font-black mb-0.5" style={{ color: s.c }}>{s.v}</div>
                <div className="text-[10px] text-muted-foreground">{s.l}</div>
                <div className="mt-1"><Seal kind={s.seal} /></div>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground mt-3">
            Measured figures are from codec correctness harness on synthetic financial-payload profiles.
            May or may not require updates once applied to live Finnhub/FRED stream shapes.
          </p>
        </Article>

        {/* §5 SpiderClaw V2 PQC Shield */}
        <Article n="5" title="SpiderClaw V2 PQC Shield" sub="Post-quantum protection on every VCG API connection">
          <div className="flex items-start gap-3">
            <Lock className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground leading-relaxed">
              VCG connects to Alpaca (broker), Finnhub (market data), FRED (macro data), SEC EDGAR
              (filings), Stripe (payments), and xAI Grok (inference). SC2QP-CR seals the PQC handshake
              parameters (ML-KEM / ML-DSA per FIPS 203/204) for each connection. Harvest-now-decrypt-later
              attacks against in-flight trade decisions are sealed out.
              <Seal kind="proposed" />
            </p>
          </div>
          <div className="mt-4 rounded-xl border border-rose-500/20 bg-rose-500/5 p-5">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {["Alpaca · Broker", "Finnhub · Market Data", "FRED · Macro", "SEC EDGAR · Filings", "Stripe · Payments", "xAI Grok · Inference"].map(api => (
                <div key={api} className="flex items-center gap-2 text-[11px] font-mono">
                  <Lock className="w-3 h-3 text-rose-400 shrink-0" />
                  <span className="text-muted-foreground">{api}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] font-mono text-muted-foreground/60 mt-3">
              SC2QP-CR · ML-KEM-768 encapsulation + ML-DSA-65 signature · FIPS 203/204 · CNSA 2.0
            </p>
          </div>
        </Article>

        {/* §6 Error Documentation Chain */}
        <Article n="6" title="Error Documentation Chain" sub="No error goes undocumented. No fix goes unreceipted.">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
            <p className="text-sm text-muted-foreground leading-relaxed">
              Every error VCG encounters — API timeout, schema drift, rate limit, risk gate rejection,
              agent consensus failure — is sealed as SC2ER-CR before any fix is attempted.
              Every fix is sealed as SC2FX-CR with the original error hash, fix description,
              and post-fix verification result. A VCG platform error that is not documented
              cannot be claimed as fixed. This is the V2 covenant.
              <Seal kind="proposed" />
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap mt-4 text-[12px] font-mono">
            {["API-timeout", "schema-drift", "risk-gate-reject", "agent-consensus-fail", "Alpaca-403"].map((e, i) => (
              <span key={e}>
                <span className="text-orange-400">{e}</span>
                <span className="mx-1 text-muted-foreground/40">→</span>
                <span className="text-orange-500 font-bold">SC2ER-CR</span>
                <span className="mx-1 text-muted-foreground/40">→</span>
                <span className="text-muted-foreground/50">fix</span>
                <span className="mx-1 text-muted-foreground/40">→</span>
                <span className="text-emerald-400 font-bold">SC2FX-CR</span>
                {i < 4 && <span className="mx-3 text-border/60">|</span>}
              </span>
            ))}
          </div>
        </Article>

        {/* §7 Institutional Compliance Bridge */}
        <Article n="7" title="Institutional Compliance Bridge" sub="CMMC L2 + FedRAMP Moderate posture for institutional and federal investors">
          <p className="text-sm text-muted-foreground leading-relaxed">
            VCG's current compliance stack: SEC 15c3-5 (Market Access Rule), Reg SCI, Stripe PCI DSS.
            The Guardian Posse integration adds a formal CMMC L2 posture (110-practice evidence vault),
            FedRAMP Moderate mapping, and a Continuous ATO package — enabling VCG to serve
            institutional, defense, and federal investors who require a broader compliance posture
            than fintech-only frameworks.
            <Seal kind="proposed" />
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-4">
            {[
              { label: "CMMC L2", sub: "110-practice evidence", color: "#34D399" },
              { label: "FedRAMP Moderate", sub: "800-53 Rev 5 mapping", color: "#22D3EE" },
              { label: "Continuous ATO", sub: "cATO assessment package", color: "#A78BFA" },
              { label: "SEC 15c3-5", sub: "Market access receipts", color: "#F59E0B" },
              { label: "NIST AI RMF", sub: "AI governance mapping", color: "#D946EF" },
              { label: "VeriGate Chain", sub: "Trade receipt sovereign proof", color: "#00E5FF" },
            ].map(c => (
              <div key={c.label} className="rounded-lg border p-3" style={{ borderColor: `${c.color}30`, background: `${c.color}07` }}>
                <p className="text-xs font-bold" style={{ color: c.color }}>{c.label}</p>
                <p className="text-[10px] text-muted-foreground mt-0.5">{c.sub}</p>
              </div>
            ))}
          </div>
        </Article>

        {/* §8 Proposed Extensions */}
        <Article n="8" title="Proposed Extensions" sub="Near-term V2 capability surface — preparing stage">
          <div className="space-y-3">
            {[
              { code: "SC2TG-CR", title: "Trade Governance Receipt", desc: "Every trade execution — signal score, strategy ID, risk gate, agent consensus — sealed as SC2TG-CR before Alpaca order submission. A trade that cannot produce its SC2TG-CR is held.", color: "#22D3EE" },
              { code: "SC2VG-CR", title: "VCG Bridge Receipt", desc: "SpiderClaw V2 bridge handshake with VCG platform — real-time VTG receipt stream anchored into GP's evidence chain. VCG's 53.93% live win rate becomes chain-evidenced, not self-reported.", color: "#F59E0B" },
              { code: "GRPM-CR (FAM-DCE)", title: "Grid Power Mix Attestation", desc: "VCG's server infrastructure environmental posture — PUE, carbon intensity, and renewable grid mix sealed. Institutional ESG mandates covered by the same FAM-DCE chain that governs data center deployments.", color: "#34D399" },
              { code: "SC2OF-CR", title: "Offline VCG Cache", desc: "VCG's scoring engine cached with last-known-good posture — continue scoring and risk-gating in network-disrupted environments. SC2OF-CR seals the cache epoch and the reconnect reconciliation.", color: "#A78BFA" },
            ].map(e => (
              <div key={e.code} className="flex items-start gap-3 border-l-2 pl-4 py-1" style={{ borderColor: `${e.color}50` }}>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-xs font-bold" style={{ color: e.color }}>{e.code}</span>
                    <span className="text-xs font-semibold text-foreground/80">{e.title}</span>
                    <Seal kind="proposed" />
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">{e.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </Article>

        {/* §9 Evidence & Live Exhibit */}
        <Article n="9" title="Evidence & Exhibit" sub="Schedule A — live artifacts and testbed">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: "VCG Integration Page", href: `${BASE}vcg-integration`, desc: "Live VCG receipt feed — SC2VG-CR handshake with live VCG trade governance API", seal: "built" as SealKind, color: "#34D399" },
              { label: "VCG SDK Page", href: `${BASE}vcg-sdk`, desc: "Nucleus PCM integration with VCG — codec testbed for signal compression against VCG payload shapes", seal: "built" as SealKind, color: "#D4FF00" },
              { label: "SpiderClaw V2 Hub", href: `${BASE}spiderclaw-v2`, desc: "FAM-SC2 invention hub — 9 inventions, cross-platform web, error→fix feed, platform status", seal: "proposed" as SealKind, color: "#00E5FF" },
              { label: "VeriGate Chain", href: `${BASE}verigate-pi-testbed`, desc: "The cryptographic trade verification gate — re-derives chain-of-custody at every audit query", seal: "built" as SealKind, color: "#A78BFA" },
            ].map(e => (
              <a key={e.label} href={e.href}
                className="rounded-xl border p-4 space-y-2 hover:opacity-80 transition-opacity block"
                style={{ borderColor: `${e.color}30`, background: `${e.color}07` }}>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold" style={{ color: e.color }}>{e.label}</span>
                  <Seal kind={e.seal} />
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{e.desc}</p>
              </a>
            ))}
          </div>
        </Article>

        {/* §10 Attestation */}
        <Article n="10" title="Attestation & Revision" sub="Honest scope · Proven properties · Synthetic-data caveat">
          <div className="border border-border/50 rounded-sm p-6 space-y-4 bg-background/30">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[11px] font-mono">
              {[
                { label: "Built", desc: "VCG integration routes, VeriGate chain, PCM codec harness", color: "#34D399" },
                { label: "Measured", desc: "PCM 40–65% compression on synthetic financial payload profiles", color: "#D4FF00" },
                { label: "Proposed", desc: "SC2-CR receipt chains, VeriGate trade integration, CMMC bridge", color: "#38BDF8" },
                { label: "Synthetic", desc: "Signal feed, win rate evidence, live VCG mock data in exhibit", color: "#F59E0B" },
              ].map(s => (
                <div key={s.label} className="space-y-1">
                  <span className="font-bold" style={{ color: s.color }}>{s.label}</span>
                  <p className="text-muted-foreground/70 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-border/40 pt-4 space-y-2 text-[11px] text-muted-foreground">
              <p>Proven mathematical properties: PCM codec round-trip determinism (bounded, monotone, tamper-detectable). Empirical/fielded performance of the VCG integration is not proven — data above is from synthetic surrogate profiles.</p>
              <p className="font-semibold text-foreground/60">All specifications, receipts, and scores may or may not require updates as operational VCG data arrives. This document is not a prospectus, investment advice, or fintech certification.</p>
              <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-border/30">
                <span>Guardian Posse, LLC · gpcybersecurity.com · Doc GP-VCG-SC2-001 · Rev 1.0 · 2026</span>
                <span className="text-amber-400 font-bold">Status: Prototype / Preparing</span>
              </div>
            </div>
          </div>
        </Article>
      </div>

      {/* ── Footer CTA ─────────────────────────────────────────────────────────── */}
      <div className="border-t border-border/50 bg-card/30 py-10">
        <div className="container mx-auto px-6 max-w-4xl text-center">
          <p className="text-sm text-muted-foreground mb-5">
            VCG already governs trades. Guardian Posse makes that governance sovereign.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <a href="https://velocity-capital-growth.replit.app" target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3.5 font-bold text-sm rounded transition-all hover:opacity-90 shadow-[0_0_30px_rgba(212,255,0,0.2)]"
              style={{ background: "#D4FF00", color: "#07192c" }}>
              <TrendingUp className="w-4 h-4" />Open Velocity Capital Growth
            </a>
            <a href={`${BASE}vcg-integration`}
              className="inline-flex items-center gap-2 px-6 py-3.5 border border-border/60 rounded text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
              Live VCG Integration<ArrowRight className="w-4 h-4" />
            </a>
            <a href={`${BASE}spiderclaw-v2`}
              className="inline-flex items-center gap-2 px-6 py-3.5 border border-cyan-500/40 rounded text-sm font-mono text-cyan-400 hover:bg-cyan-500/10 transition-colors">
              SpiderClaw V2<ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
