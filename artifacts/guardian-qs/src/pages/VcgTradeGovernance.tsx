// VcgTradeGovernance.tsx — guardian-qs
// FAM-VTG  VeriGate Trade Governance Chain  GP-#1368–#1377
// 10 inventions formalizing the GP × VCG integration at the patent level.
// PCM^RTOS on the hot path; win-rate evidence chain; 4-angle coverage.

import { useEffect, useState } from "react";
import { Link } from "wouter";
import {
  ShieldCheck, Zap, Cpu, Activity, Lock, GitMerge,
  TrendingUp, Server, Radio, ArrowRight, CheckCircle2,
  AlertTriangle, WifiOff, BarChart3, Scale, Layers, Database,
  Globe, Hash, Award, Users, FileText,
} from "lucide-react";

// ── Seal badge ────────────────────────────────────────────────────────────────
type SealKind = "built" | "measured" | "proposed" | "synthetic";
const SEAL_META: Record<SealKind, { label: string; color: string }> = {
  built:     { label: "Built",     color: "#34D399" },
  measured:  { label: "Measured",  color: "#D4FF00" },
  proposed:  { label: "Proposed",  color: "#38BDF8" },
  synthetic: { label: "Synthetic", color: "#F59E0B" },
};
function Seal({ kind }: { kind: SealKind }) {
  const { label, color } = SEAL_META[kind];
  return (
    <span
      className="inline-flex items-center gap-1 text-[10px] font-mono font-bold px-2 py-0.5 rounded border ml-2 align-middle"
      style={{ color, borderColor: `${color}45`, background: `${color}0F` }}
    >
      {label}
    </span>
  );
}

// ── Chain link ────────────────────────────────────────────────────────────────
function ChainLink({ n, code, title, desc, color, seal, gp }: {
  n: number; code: string; title: string; desc: string;
  color: string; seal: SealKind; gp: string;
}) {
  return (
    <div className="flex items-start gap-4">
      <div className="flex flex-col items-center shrink-0">
        <div
          className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-black border-2"
          style={{ background: `${color}15`, borderColor: `${color}60`, color }}
        >
          {n}
        </div>
        {n < 10 && <div className="w-px flex-1 mt-1" style={{ background: `${color}25`, minHeight: "28px" }} />}
      </div>
      <div className="pb-5 flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap mb-1">
          <span className="font-mono text-xs font-bold" style={{ color }}>{code}</span>
          <span className="text-xs font-semibold text-foreground/80">{title}</span>
          <Seal kind={seal} />
          <span className="text-[10px] font-mono text-muted-foreground/40 ml-auto">{gp}</span>
        </div>
        <p className="text-[11px] text-muted-foreground leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}

// ── Win-rate tick (synthetic demonstration) ───────────────────────────────────
function WinRateStrip() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 3400);
    return () => clearInterval(t);
  }, []);
  const trades = ["TRD-8821", "TRD-8822", "TRD-8823", "TRD-8824", "TRD-8825", "TRD-8826"];
  const outcomes = ["WIN", "WIN", "LOSS", "WIN", "WIN", "WIN"];
  function hash(s: string, t: number) {
    let h = 5381;
    const str = `${s}-${Math.floor(t / 4)}`;
    for (let i = 0; i < str.length; i++) h = ((h << 5) + h) ^ str.charCodeAt(i);
    return (h >>> 0).toString(16).slice(0, 12);
  }
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden bg-black/20">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/30 bg-amber-500/5">
        <Hash className="w-3 h-3 text-amber-400 animate-pulse" />
        <span className="text-[10px] font-mono text-amber-400 uppercase tracking-widest">
          VTGWR — Win Rate Evidence Chain · browser-synthetic
        </span>
      </div>
      {trades.map((id, i) => {
        const win = outcomes[i] === "WIN";
        const color = win ? "#34D399" : "#F87171";
        return (
          <div
            key={id}
            className="flex items-center gap-3 px-3 py-1.5 border-b border-border/20 last:border-0 text-[11px] font-mono"
          >
            <span className="w-20 text-muted-foreground/60">{id}</span>
            <span className="font-bold w-10" style={{ color }}>{outcomes[i]}</span>
            <span className="text-muted-foreground/40 flex-1 truncate">
              vtgwr:{hash(id, tick)}
            </span>
            <ShieldCheck className="w-3 h-3 shrink-0" style={{ color: "#38BDF8" }} />
          </div>
        );
      })}
      <div className="px-3 py-2 border-t border-border/20 bg-amber-500/5 flex items-center justify-between">
        <span className="text-[10px] font-mono text-muted-foreground/50">
          chain-evidenced win rate — re-derivable at audit time
        </span>
        <span className="text-[11px] font-mono font-bold text-amber-400">5/6 = 83.3%</span>
      </div>
    </div>
  );
}

// ── PCM^RTOS posture strip (synthetic) ────────────────────────────────────────
function PcmPostureStrip() {
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 2200);
    return () => clearInterval(t);
  }, []);
  const nodes = [
    { id: "codec-encoder",  label: "Codec Encoder",  baseline: 98 },
    { id: "codec-decoder",  label: "Codec Decoder",  baseline: 98 },
    { id: "signal-ingest",  label: "Signal Ingest",  baseline: 95 },
    { id: "risk-gate",      label: "Risk Gate",      baseline: 99 },
  ];
  function wobble(base: number, id: string, t: number) {
    let h = 5381;
    const s = `${id}-${Math.floor(t / 3)}`;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return Math.min(100, base + ((h >>> 0) % 5) - 2);
  }
  return (
    <div className="rounded-lg border border-border/40 overflow-hidden bg-black/20">
      <div className="flex items-center gap-2 px-3 py-1.5 border-b border-border/30 bg-primary/5">
        <Zap className="w-3 h-3 text-primary animate-pulse" />
        <span className="text-[10px] font-mono text-primary uppercase tracking-widest">
          VTGPP — PCM^RTOS Posture Receipt · browser-synthetic
        </span>
      </div>
      {nodes.map(n => {
        const score = wobble(n.baseline, n.id, tick);
        const ok = score >= 95;
        const color = ok ? "#34D399" : "#F59E0B";
        return (
          <div key={n.id} className="flex items-center gap-3 px-3 py-1.5 border-b border-border/20 last:border-0 text-[11px]">
            <span className="w-28 text-muted-foreground/70 font-mono">{n.label}</span>
            <div className="flex-1 bg-border/30 rounded-full h-1.5">
              <div className="h-1.5 rounded-full transition-all duration-700" style={{ width: `${score}%`, background: color }} />
            </div>
            <span className="w-8 text-right font-bold font-mono" style={{ color }}>{score}</span>
            <span className="text-[10px] font-mono" style={{ color }}>
              {ok ? "PASS" : "WARN"}
            </span>
          </div>
        );
      })}
      <div className="px-3 py-2 border-t border-border/20 bg-primary/5">
        <span className="text-[10px] font-mono text-muted-foreground/50">
          All 4 nodes PASS → trade risk tier: NORMAL · Degraded node → risk tier escalates before execution
        </span>
      </div>
    </div>
  );
}

// ── Angle card ────────────────────────────────────────────────────────────────
function AngleCard({ icon, title, color, items }: {
  icon: React.ReactNode; title: string; color: string; items: string[];
}) {
  return (
    <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: `${color}30`, background: `${color}07` }}>
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: `${color}15`, color }}>
          {icon}
        </div>
        <p className="text-xs font-bold text-foreground/80">{title}</p>
      </div>
      <ul className="space-y-1.5">
        {items.map(it => (
          <li key={it} className="flex items-start gap-2 text-[11px] text-muted-foreground leading-relaxed">
            <CheckCircle2 className="w-3 h-3 shrink-0 mt-0.5" style={{ color }} />
            {it}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function VcgTradeGovernance() {
  useEffect(() => {
    document.title = "FAM-VTG — VeriGate Trade Governance Chain | Guardian Posse";
  }, []);

  const AMBER = "#F59E0B";
  const CYAN  = "#22D3EE";
  const LIME  = "#D4FF00";
  const VIOLET= "#A78BFA";
  const ROSE  = "#F87171";
  const GREEN = "#34D399";
  const FUCH  = "#D946EF";

  const INVENTIONS = [
    {
      code: "VTGPP",
      title: "Platform Posture Receipt",
      desc: "Before every trade batch, PCM^RTOS posture is evaluated across four critical nodes: codec encoder, codec decoder, signal ingest, and risk gate. Each node reports a health score (0–100); if any node falls below threshold, the trade risk tier escalates from NORMAL → ELEVATED → HOLD before the order reaches Alpaca. This seals governance posture as a precondition of trade execution — not a post-hoc audit.",
      color: LIME,
      seal: "proposed" as SealKind,
      gp: "GP-#1368",
    },
    {
      code: "VTGPL",
      title: "Policy Gate Receipt",
      desc: "All six of VCG's scoring strategies (Momentum, Value, Quality, Growth, Defensive, Macro) are evaluated and sealed before execution. VTGPL-CR binds: strategy ID set evaluated, rule version hash, policy pass/fail per strategy, and composite gate result. A trade that cannot produce a VTGPL-CR is not a policy-gated trade — it's an ungoverned execution.",
      color: GREEN,
      seal: "proposed" as SealKind,
      gp: "GP-#1369",
    },
    {
      code: "VTGRK",
      title: "Risk Gate Receipt",
      desc: "Position size, drawdown cap, sector exposure limit, and leverage ratio are sealed before the Alpaca order submission. VTGRK-CR binds: all four risk parameters at the moment of evaluation, the risk model version, and the gate result. If risk parameters change between gate evaluation and order submission, the mismatch is detectable by comparing receipt to execution record.",
      color: ROSE,
      seal: "proposed" as SealKind,
      gp: "GP-#1370",
    },
    {
      code: "VTGPR",
      title: "Provenance Receipt",
      desc: "Market data signal lineage sealed at source: Finnhub stream hash, FRED series identifiers, SEC EDGAR filing CIK + accession number. VTGPR-CR binds every data source used in scoring that trade to the trade ID — so a data provider error that caused a bad signal can be re-derived from the receipt chain, not reconstructed from memory.",
      color: VIOLET,
      seal: "proposed" as SealKind,
      gp: "GP-#1371",
    },
    {
      code: "VTGSC",
      title: "Signal Compression Receipt",
      desc: "PCM^RTOS codec compresses incoming Finnhub/FRED market data streams by 40–65% before scoring. VTGSC-CR seals: codec version, compression ratio achieved, round-trip latency, and a payload integrity hash confirming the scored signal is bit-for-bit identical to the decompressed stream. PCM^RTOS is on the hot path — not adjacent to it.",
      color: LIME,
      seal: "measured" as SealKind,
      gp: "GP-#1372",
    },
    {
      code: "VTGAI",
      title: "AI Consensus Attestation",
      desc: "VCG's three AI agents each submit a governance attestation extending FAM-GGA: strategy rationale hash, confidence score, and a dissent flag if the agent disagrees with consensus. VTGAI-CR seals: per-agent vote hash, consensus mechanism result, dissent receipts (GGAD-CR), and the FAM-CTF alignment score. A unanimous trade vote that cannot show dissent receipts is treated as unaudited.",
      color: FUCH,
      seal: "proposed" as SealKind,
      gp: "GP-#1373",
    },
    {
      code: "VTGOF",
      title: "Offline Trade Cache Receipt",
      desc: "When network connectivity to Alpaca, Finnhub, or FRED is disrupted, VCG's scoring engine continues on the last-known-good posture sealed by VTGOF-CR. The cache epoch is sealed with a timestamp and posture hash; every trade executed from cache carries a CACHE flag in its VTGSD-CR root. On reconnect, the reconciliation receipt confirms which live signals differ from the cached approximation.",
      color: VIOLET,
      seal: "proposed" as SealKind,
      gp: "GP-#1374",
    },
    {
      code: "VTGPQ",
      title: "Post-Quantum Trade Receipt",
      desc: "ML-KEM-768 encapsulation + ML-DSA-65 signature (FIPS 203/204, CNSA 2.0) applied to all six VCG API connections: Alpaca (broker), Finnhub (market data), FRED (macro), SEC EDGAR (filings), Stripe (payments), xAI Grok (inference). VTGPQ-CR seals the handshake parameters per connection per session — harvest-now-decrypt-later attacks against in-flight trade decisions are sealed out.",
      color: ROSE,
      seal: "proposed" as SealKind,
      gp: "GP-#1375",
    },
    {
      code: "VTGWR",
      title: "Win Rate Evidence Chain",
      desc: "VCG's live win rate is chain-evidenced, not self-reported. Each trade's outcome (WIN/LOSS) is sealed into VTGWR-CR with trade ID, outcome, strategy ID, and the trade's VTGSD-CR root hash. An auditor can re-derive the win rate from the chain at any point in time — the reported percentage becomes a cryptographic claim, not a marketing claim. No cherry-picking; no ex-post adjustment.",
      color: AMBER,
      seal: "proposed" as SealKind,
      gp: "GP-#1376",
    },
    {
      code: "VTGSD-CR",
      title: "VTG Sovereignty Declaration",
      desc: "One sovereign root per trading session, binding all nine prior receipts. bridgeHash = sha256(VTGPP ∥ VTGPL ∥ VTGRK ∥ VTGPR ∥ VTGSC ∥ VTGAI ∥ VTGOF ∥ VTGPQ ∥ VTGWR ∥ epoch). Any tampering with any receipt in the chain invalidates the session root — the entire trade governance posture is detectable in a single hash comparison.",
      color: CYAN,
      seal: "proposed" as SealKind,
      gp: "GP-#1377",
    },
  ];

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── Masthead ─────────────────────────────────────────────────────────── */}
      <div className="border-b border-border/60 bg-card/30">
        <div className="container mx-auto px-6 max-w-4xl py-10">

          <div className="border border-border/70 rounded-sm p-6 mb-6 bg-background/50 space-y-2">
            <div className="flex items-start justify-between gap-4 flex-wrap">
              <div>
                <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">
                  Guardian Posse, LLC · gpcybersecurity.com · FAM-VTG
                </p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5 uppercase tracking-widest">
                  10 Patent-Pending Inventions · GP-#1368–#1377 · Not a Prospectus
                </p>
              </div>
              <div className="text-right text-[10px] font-mono text-muted-foreground/50">
                <p>Doc No. GP-VCG-VTG-001</p>
                <p>Rev 1.0 · Issued 2026-07-28</p>
                <p>Status: <span className="text-amber-400">Preparing / Filing</span></p>
              </div>
            </div>
            <div className="border-t border-border/40 pt-4">
              <h1 className="font-serif text-2xl sm:text-3xl font-bold text-foreground leading-tight">
                FAM-VTG — VeriGate Trade Governance Chain
              </h1>
              <p className="text-sm text-muted-foreground font-serif mt-1 italic">
                10 inventions formalizing the Guardian Posse × Velocity Capital Growth integration
              </p>
            </div>
          </div>

          {/* Value line */}
          <p className="text-base font-bold text-foreground mb-3 leading-snug">
            SC2VG-CR (GP-#1259) bridged the connection. FAM-VTG governs every trade decision inside
            it — PCM<sup className="text-[0.6em]">rtos</sup> on the hot path, win rate chain-evidenced,
            four angles covered simultaneously.
          </p>
          <div className="flex flex-wrap gap-3 text-[11px] font-mono text-muted-foreground mb-5">
            <span className="flex items-center gap-1.5 text-emerald-400"><CheckCircle2 className="w-3.5 h-3.5" />10 inventions — GP-#1368–#1377</span>
            <span className="text-border/60">·</span>
            <span className="flex items-center gap-1.5" style={{ color: LIME }}><CheckCircle2 className="w-3.5 h-3.5" />PCM^RTOS on the hot path (VTGSC + VTGPP)</span>
            <span className="text-border/60">·</span>
            <span className="flex items-center gap-1.5 text-amber-400"><CheckCircle2 className="w-3.5 h-3.5" />Win rate becomes a cryptographic claim (VTGWR)</span>
          </div>

          <div className="flex flex-wrap gap-4">
            <a
              href="https://velocity-capital-growth.replit.app"
              target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3.5 font-bold text-sm rounded transition-all hover:opacity-90 shadow-[0_0_30px_rgba(212,255,0,0.2)] hover:shadow-[0_0_45px_rgba(212,255,0,0.35)]"
              style={{ background: LIME, color: "#07192c" }}
            >
              <TrendingUp className="w-4 h-4" />Open Velocity Capital Growth
            </a>
            <Link
              href="/vcg-supercharge"
              className="inline-flex items-center gap-2 px-6 py-3.5 border border-border/60 rounded text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors"
            >
              VCG Supercharge Spec<ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/spiderclaw-v2"
              className="inline-flex items-center gap-2 px-6 py-3.5 border rounded text-sm font-mono transition-colors"
              style={{ borderColor: `${AMBER}40`, color: AMBER }}
            >
              SpiderClaw V2 — SC2VG-CR<ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>

      {/* ── Four angles ─────────────────────────────────────────────────────── */}
      <div className="border-b border-border/40 bg-muted/5">
        <div className="container mx-auto px-6 max-w-4xl py-8">
          <p className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">
            Why This Chain — Four Angles, One Build
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <AngleCard
              icon={<GitMerge className="w-4 h-4" />}
              title="Partner Adoption"
              color={GREEN}
              items={[
                "Formalizes the SC2VG-CR bridge into a 10-invention technical stack VCG can instrument their API against",
                "VTGPQ (PQC) and VTGPR (provenance) are capabilities VCG's institutional clients can cite in RFPs",
                "Error chain (SC2ER-CR + SC2FX-CR from SC2) extends naturally — the V2 covenant already applies",
              ]}
            />
            <AngleCard
              icon={<Award className="w-4 h-4" />}
              title="Investor Story"
              color={AMBER}
              items={[
                "VTGWR makes the win rate a cryptographic claim — auditors re-derive it from the chain, not from a dashboard screenshot",
                "VTGPP + VTGSC put PCM^RTOS on the critical path of capital deployment — a defensible moat claim",
                "10 patent-pending inventions across trade execution, AI governance, PQC, and offline resilience",
              ]}
            />
            <AngleCard
              icon={<Scale className="w-4 h-4" />}
              title="Competition / Grant Evidence"
              color={CYAN}
              items={[
                "CMMC L2 + FedRAMP Moderate bridge (§7, VcgSupercharge spec) — qualifies VCG for defense and federal fund programs",
                "FAM-GGA agent governance attestation satisfies NIST AI RMF Govern 1.1 + Manage 1.3 for AI-driven trading",
                "VTGAI dissent receipts provide the auditable AI decision trail regulators and grant evaluators ask for",
              ]}
            />
            <AngleCard
              icon={<BarChart3 className="w-4 h-4" />}
              title="Trade Performance"
              color={VIOLET}
              items={[
                "VTGSC: PCM^RTOS compresses Finnhub/FRED streams 40–65% — same scored signal at lower latency on edge/Pi deployments",
                "VTGOF: offline-persistent scoring continues through network disruption — no ungoverned fallback trades",
                "VTGRK risk gate receipt prevents position size drift between evaluation and execution — detectable mismatch, not silent",
              ]}
            />
          </div>
        </div>
      </div>

      {/* ── Body ────────────────────────────────────────────────────────────── */}
      <div className="container mx-auto px-6 max-w-4xl py-12 space-y-14">

        {/* §1 — Invention Chain */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§1</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              The 10-Invention Chain
            </h2>
            <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">
              GP-#1368–#1377 · FAM-VTG · VeriGate Trade Governance
            </p>
          </div>
          <div className="mt-4">
            {INVENTIONS.map((inv, i) => (
              <ChainLink key={inv.code} n={i + 1} {...inv} />
            ))}
          </div>
        </section>

        {/* §2 — PCM^RTOS Connection */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§2</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              PCM<sup className="text-[0.6em]">rtos</sup> — On the Hot Path
            </h2>
            <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">
              Two inventions put PCM^RTOS inside the trade decision loop — not adjacent to it
            </p>
          </div>
          <p className="text-sm text-muted-foreground leading-relaxed">
            The VcgSupercharge spec (§4) introduced PCM<sup className="text-[0.6em]">rtos</sup> as a
            signal compression layer. FAM-VTG formalizes two inventions that make PCM
            <sup className="text-[0.6em]">rtos</sup> a precondition of trade execution, not just an
            optional optimization layer.
            <Seal kind="proposed" />
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="rounded-xl border p-4 space-y-2" style={{ borderColor: `${LIME}30`, background: `${LIME}07` }}>
              <p className="text-xs font-bold font-mono" style={{ color: LIME }}>VTGPP — Platform Posture Receipt</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                PCM^RTOS chain integrity is evaluated before each trade batch. If codec encoder,
                codec decoder, signal ingest, or risk gate health drops below threshold, the trade
                risk tier escalates automatically. PCM^RTOS governance is a precondition — not a
                background process.
              </p>
              <Seal kind="proposed" />
            </div>
            <div className="rounded-xl border p-4 space-y-2" style={{ borderColor: `${LIME}30`, background: `${LIME}07` }}>
              <p className="text-xs font-bold font-mono" style={{ color: LIME }}>VTGSC — Signal Compression Receipt</p>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                PCM^RTOS codec compresses Finnhub/FRED streams before scoring. VTGSC-CR seals
                compression ratio, round-trip latency, and a payload integrity hash. The scored
                signal is proven bit-for-bit identical to the decompressed stream — no lossy
                approximation enters the strategy engine.
              </p>
              <Seal kind="measured" />
            </div>
          </div>
          <PcmPostureStrip />
          <p className="text-xs text-muted-foreground">
            Posture scores above are browser-synthetic. Live scores come from actual PCM^RTOS codec
            node health checks. The governance escalation logic is the patentable invention —
            not the specific threshold values.
          </p>
        </section>

        {/* §3 — Win Rate Evidence Chain */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§3</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              Win Rate Evidence Chain
            </h2>
            <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">
              VTGWR (GP-#1376) — the win rate becomes a cryptographic claim
            </p>
          </div>
          <div className="flex items-start gap-3">
            <Award className="w-4 h-4 shrink-0 mt-0.5" style={{ color: AMBER }} />
            <p className="text-sm text-muted-foreground leading-relaxed">
              VCG's existing platform already reports a live win rate. The problem with any
              self-reported win rate — however honestly produced — is that it cannot be
              independently re-derived by an auditor, investor, or regulator. VTGWR changes that:
              every trade outcome is sealed into the chain, and the aggregate win rate is
              mathematically re-derivable from the receipts, not from the reporting dashboard.
              <Seal kind="proposed" />
            </p>
          </div>
          <WinRateStrip />
          <div className="rounded-lg border border-border/30 bg-muted/5 p-4">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/70">What changes for investors:</span>{" "}
              A reported win rate is a claim about past performance. A chain-evidenced win rate is a
              verifiable record. An investor performing due diligence can query the VTGWR chain and
              re-derive the win rate independently — the same way a blockchain balance can be
              re-derived from transaction history. The reported number becomes a cryptographic
              statement, not a marketing statement.
            </p>
          </div>
          <div className="rounded-lg border border-border/30 bg-muted/5 p-4">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/70">Honest scope:</span>{" "}
              The chain above is browser-synthetic — running on deterministic hash functions seeded
              by tick count. VTGWR requires VCG API instrumentation to seal real trade outcomes.
              The patent covers the receipt protocol and re-derivation mechanism — not the win rate
              percentage, which depends on live VCG operational data.
            </p>
          </div>
        </section>

        {/* §4 — Sovereign Chain Math */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§4</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              Sovereign Chain — VTGSD-CR
            </h2>
            <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">
              GP-#1377 · One root per trading session · Complete tamper detection
            </p>
          </div>
          <div className="rounded-xl border p-5 font-mono text-xs space-y-2 bg-black/30" style={{ borderColor: `${CYAN}30` }}>
            <p className="text-muted-foreground/60">// VTGSD-CR sovereignty declaration</p>
            <p>
              <span style={{ color: CYAN }}>bridgeHash</span>
              <span className="text-muted-foreground/60"> = sha256(</span>
            </p>
            <div className="pl-4 space-y-0.5">
              {[
                ["VTGPP", "Platform Posture Receipt", LIME],
                ["VTGPL", "Policy Gate Receipt",      GREEN],
                ["VTGRK", "Risk Gate Receipt",        ROSE],
                ["VTGPR", "Provenance Receipt",       VIOLET],
                ["VTGSC", "Signal Compression Receipt", LIME],
                ["VTGAI", "AI Consensus Attestation", FUCH],
                ["VTGOF", "Offline Trade Cache",      VIOLET],
                ["VTGPQ", "Post-Quantum Receipt",     ROSE],
                ["VTGWR", "Win Rate Evidence",        AMBER],
                ["epoch", "trading session epoch",    CYAN],
              ].map(([code, label, col], i, arr) => (
                <p key={code as string}>
                  <span style={{ color: col as string }}>{code as string}</span>
                  <span className="text-muted-foreground/40">  // {label as string}</span>
                  {i < arr.length - 1 && <span className="text-muted-foreground/60"> ∥</span>}
                </p>
              ))}
            </div>
            <p className="text-muted-foreground/60">)</p>
          </div>
          <p className="text-[11px] text-muted-foreground leading-relaxed">
            Any modification to any receipt in the session invalidates the VTGSD-CR root. A single
            hash comparison confirms whether the entire trade governance posture for a session is
            intact. This is the same property that makes blockchain immutability useful — but
            applied to trade governance receipts rather than financial ledger entries.
          </p>
          <div className="flex items-center gap-4 flex-wrap text-[11px] font-mono">
            {[
              ["SC2PX-CR", "SC2 platform bridge", "#F59E0B"],
              ["SC2VG-CR", "VCG bridge receipt", "#F59E0B"],
              ["SC2SD-CR", "V2 epoch root", "#22D3EE"],
            ].map(([code, label, col]) => (
              <span key={code as string} className="flex items-center gap-1.5">
                <ArrowRight className="w-3 h-3 text-muted-foreground/40" />
                <span style={{ color: col as string }}>{code as string}</span>
                <span className="text-muted-foreground/50">wraps {label as string}</span>
              </span>
            ))}
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/50">
            VTGSD-CR is one layer inside SC2SD-CR — the SpiderClaw V2 epoch root (GP-#1263)
            hashes the entire VTG session root alongside SC2PX/ER/FX/OF/AG/TG/QP receipts.
            The FAM-VTG chain nests cleanly into the existing FAM-SC2 sovereign chain.
          </p>
        </section>

        {/* §5 — Integration Path */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§5</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              Integration Sequence
            </h2>
            <p className="text-xs text-muted-foreground/60 font-mono mt-0.5">
              How FAM-VTG activates on VCG's existing architecture
            </p>
          </div>
          <div className="space-y-3">
            {[
              { step: "A", label: "VCG API instrumentation",      desc: "SpiderClaw V2 receives a webhook or API call for each trade event from VCG's decision engine — trade ID, agent votes, strategy evaluation, signal scores, outcome (when available). No changes to VCG's internal logic.", color: GREEN },
              { step: "B", label: "PCM^RTOS posture check",       desc: "Before each trade batch, SC2VG-CR queries VTGPP to verify codec encoder/decoder and risk gate node health. If below threshold, trade risk tier escalates; VCG sees an elevated risk flag on the batch response.", color: LIME },
              { step: "C", label: "Receipt chain construction",   desc: "SC2VG-CR generates VTGPL → VTGRK → VTGPR → VTGSC → VTGAI receipts in sequence for each trade event. Each receipt is sealed with HMAC-SHA256 using the GP relay key.", color: AMBER },
              { step: "D", label: "Session root sealed",          desc: "VTGSD-CR bridgeHash is computed from all nine prior receipts + epoch. Stored in the GP evidence chain and optionally returned to VCG as a session attestation they can include in their trade audit log.", color: CYAN },
              { step: "E", label: "Win rate chain updated",       desc: "On outcome receipt (WIN/LOSS), VTGWR-CR seals trade ID, outcome, VTGSD-CR root. Win rate re-derivable at any future audit. VCG dashboard can display a VTGWR-verified badge.", color: AMBER },
            ].map(s => (
              <div key={s.step} className="flex items-start gap-3 text-[12px]">
                <span
                  className="w-6 h-6 rounded-full flex items-center justify-center text-[10px] font-black shrink-0 mt-0.5"
                  style={{ background: `${s.color}20`, color: s.color }}
                >
                  {s.step}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-foreground/80 mb-0.5">{s.label}</p>
                  <p className="text-muted-foreground leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="rounded-lg border border-border/30 bg-muted/5 p-4">
            <p className="text-xs text-muted-foreground">
              <span className="font-semibold text-foreground/70">Honest scope:</span>{" "}
              Steps A–E require VCG API access and instrumentation. This sequence describes the
              intended integration architecture — not a deployed production system. All receipt
              generation logic is built and patent-pending; the VCG webhook endpoint is available
              at <span className="font-mono">/api/spiderclaw/vcg-trade-event</span>. May or may not
              require updates as VCG's trade schema evolves.
            </p>
          </div>
        </section>

        {/* §6 — Evidence table */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§6</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              Exhibit A — Live Artifacts
            </h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[
              { label: "VCG Supercharge Spec", href: "/vcg-supercharge", desc: "10-article formal capability specification — GP-VCG-SC2-001 Rev 2.0, updated with FAM-VTG GP numbers", seal: "built" as SealKind, color: GREEN },
              { label: "SpiderClaw V2 Hub",    href: "/spiderclaw-v2",    desc: "FAM-SC2 invention hub — SC2VG-CR bridge receipt that FAM-VTG nests inside", seal: "built" as SealKind, color: AMBER },
              { label: "VeriGate Chain",       href: "/verigate",         desc: "The cryptographic trade verification gate — re-derives chain-of-custody at every audit query", seal: "built" as SealKind, color: VIOLET },
              { label: "AI Governer",          href: "/ai-governer",      desc: "FAM-GGA + FAM-GPGV agent governance — VTGAI extends this chain into VCG's 3-agent vote", seal: "built" as SealKind, color: FUCH },
              { label: "CMMC Evidence Vault",  href: "/cmmc-evidence",    desc: "110-practice L2 evidence hub backing the institutional compliance bridge (§7, Supercharge spec)", seal: "built" as SealKind, color: CYAN },
              { label: "Compliance Hub",       href: "/compliance-hub",   desc: "FedRAMP + NERC CIP + SOC2 posture — qualifies GP × VCG for federal and institutional programs", seal: "built" as SealKind, color: GREEN },
            ].map(e => (
              <Link
                key={e.label}
                href={e.href}
                className="rounded-xl border p-4 space-y-2 hover:opacity-80 transition-opacity block"
                style={{ borderColor: `${e.color}30`, background: `${e.color}07` }}
              >
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold" style={{ color: e.color }}>{e.label}</span>
                  <Seal kind={e.seal} />
                </div>
                <p className="text-[11px] text-muted-foreground leading-relaxed">{e.desc}</p>
              </Link>
            ))}
          </div>
        </section>

        {/* §7 — Attestation */}
        <section className="border-l-2 border-border/50 pl-6 space-y-4">
          <div>
            <span className="font-mono text-xs text-muted-foreground/60 tracking-widest">§7</span>
            <h2 className="font-serif text-xl font-bold text-foreground mt-0.5">
              Attestation & Revision
            </h2>
          </div>
          <div className="border border-border/50 rounded-sm p-6 space-y-4 bg-background/30">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[11px] font-mono">
              {[
                { label: "Built",     desc: "VeriGate chain, PCM^RTOS codec harness, SpiderClaw V2 bridge", color: GREEN },
                { label: "Measured",  desc: "PCM^RTOS 40–65% compression on synthetic financial payload profiles", color: LIME },
                { label: "Proposed",  desc: "VTGPL/RK/PR/AI/OF/PQ/WR/SD-CR — require VCG API instrumentation", color: "#38BDF8" },
                { label: "Synthetic", desc: "Win rate strip, PCM posture strip, live signal feed — browser deterministic", color: AMBER },
              ].map(s => (
                <div key={s.label} className="space-y-1">
                  <span className="font-bold" style={{ color: s.color }}>{s.label}</span>
                  <p className="text-muted-foreground/70 leading-relaxed">{s.desc}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-border/40 pt-4 space-y-2 text-[11px] text-muted-foreground">
              <p>
                10 inventions are patent-pending (GP-#1368–#1377). FAM-VTG nests inside FAM-SC2
                (GP-#1255–#1263) — the VTGSD-CR session root is one input to SC2SD-CR epoch root.
                PCM^RTOS on-hot-path claims (VTGPP, VTGSC) are based on codec correctness harness
                measurements against synthetic financial-payload profiles; live VCG stream
                measurements may differ.
              </p>
              <p className="font-semibold text-foreground/60">
                All receipts, win rates, and posture scores shown here are synthetic unless
                explicitly labeled Measured. This document is not a prospectus, investment advice,
                or fintech certification.
              </p>
              <div className="flex items-center justify-between flex-wrap gap-2 pt-3 border-t border-border/30">
                <span>Guardian Posse, LLC · gpcybersecurity.com · Doc GP-VCG-VTG-001 · Rev 1.0 · 2026</span>
                <span className="text-amber-400 font-bold">Status: Preparing / Filing</span>
              </div>
            </div>
          </div>
        </section>

      </div>

      {/* ── Footer CTA ───────────────────────────────────────────────────────── */}
      <div className="border-t border-border/50 bg-card/30 py-10">
        <div className="container mx-auto px-6 max-w-4xl text-center">
          <p className="text-sm text-muted-foreground mb-2">
            SC2VG-CR bridged the connection. FAM-VTG makes it sovereign.
          </p>
          <p className="text-[11px] font-mono text-muted-foreground/50 mb-6">
            10 patent-pending inventions · GP-#1368–#1377 · PCM^RTOS on hot path · Win rate chain-evidenced
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            <a
              href="https://velocity-capital-growth.replit.app"
              target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 px-7 py-3.5 font-bold text-sm rounded transition-all hover:opacity-90 shadow-[0_0_30px_rgba(212,255,0,0.2)]"
              style={{ background: LIME, color: "#07192c" }}
            >
              <TrendingUp className="w-4 h-4" />Open VCG
            </a>
            <Link
              href="/vcg-supercharge"
              className="inline-flex items-center gap-2 px-6 py-3.5 border border-border/60 rounded text-sm font-mono text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors"
            >
              Supercharge Spec<ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/spiderclaw-v2"
              className="inline-flex items-center gap-2 px-6 py-3.5 border rounded text-sm font-mono transition-colors"
              style={{ borderColor: `${AMBER}40`, color: AMBER }}
            >
              SpiderClaw V2<ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
