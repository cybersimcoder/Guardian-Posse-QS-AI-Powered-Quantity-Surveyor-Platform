/**
 * VcgSupercharge.tsx — GP-VCG-SC2-001 Rev 2.0
 *
 * The formal 10-article capability specification for the
 * Guardian Posse × Velocity Capital Growth integration.
 *
 * Route: /vcg-supercharge
 */

import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  ShieldCheck, Zap, Cpu, Activity, Lock, GitMerge,
  TrendingUp, Server, Radio, ArrowRight, CheckCircle2,
  AlertTriangle, WifiOff, BarChart3, Scale, Layers, Hash,
  Award, FileText, Network, Key, RefreshCw, Fingerprint,
  ExternalLink,
} from "lucide-react";

// ── Palette ───────────────────────────────────────────────────────────────────
const LIME   = "#D4FF00";
const AMBER  = "#F59E0B";
const CYAN   = "#22D3EE";
const VIOLET = "#A78BFA";
const GREEN  = "#34D399";
const ROSE   = "#FB7185";
const BG     = "#030810";
const CARD   = "#060b18";
const BORDER = "#0f1a30";

// ── Seal component ────────────────────────────────────────────────────────────
type SealKind = "built" | "measured" | "proposed" | "synthetic";
const SEAL_META: Record<SealKind, { label: string; color: string }> = {
  built:     { label: "Built",     color: GREEN },
  measured:  { label: "Measured",  color: LIME },
  proposed:  { label: "Proposed",  color: CYAN },
  synthetic: { label: "Synthetic", color: AMBER },
};
function Seal({ kind }: { kind: SealKind }) {
  const { label, color } = SEAL_META[kind];
  return (
    <span
      className="inline-flex items-center text-[10px] font-mono font-bold px-2 py-0.5 rounded border ml-1.5 align-middle"
      style={{ color, borderColor: `${color}45`, background: `${color}12` }}
    >
      {label}
    </span>
  );
}

// ── Article header ────────────────────────────────────────────────────────────
function Article({ n, title, sub, children }: {
  n: string; title: string; sub: string; children: React.ReactNode
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.48 }}
      className="border-l-2 pl-6 space-y-4"
      style={{ borderColor: BORDER }}
    >
      <div>
        <span className="font-mono text-[10px] tracking-[0.22em] uppercase" style={{ color: `${CYAN}80` }}>
          Article {n}
        </span>
        <h2 className="text-xl font-bold text-white mt-0.5">{title}</h2>
        <p className="text-xs font-mono mt-1" style={{ color: `${CYAN}70` }}>{sub}</p>
      </div>
      {children}
    </motion.section>
  );
}

// ── Claim card ────────────────────────────────────────────────────────────────
function ClaimCard({ code, title, desc, gp, seal, color }: {
  code: string; title: string; desc: string; gp: string; seal: SealKind; color: string;
}) {
  return (
    <div className="rounded-xl border p-4 space-y-2"
      style={{ borderColor: `${color}30`, background: `${color}08` }}>
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <span className="font-mono text-xs font-bold" style={{ color }}>{code}</span>
          <span className="text-xs font-semibold text-white/80 ml-2">{title}</span>
          <Seal kind={seal} />
        </div>
        <span className="text-[10px] font-mono shrink-0" style={{ color: `${color}60` }}>{gp}</span>
      </div>
      <p className="text-[11px] leading-relaxed" style={{ color: "rgba(255,255,255,0.55)" }}>{desc}</p>
    </div>
  );
}

// ── Main page ─────────────────────────────────────────────────────────────────
export default function VcgSupercharge() {
  return (
    <div className="min-h-screen" style={{ background: BG, color: "#e2e8f0" }}>

      {/* ── Document header ── */}
      <div className="border-b" style={{ borderColor: BORDER, background: CARD }}>
        <div className="container mx-auto px-6 max-w-4xl py-8">
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
            {/* Doc ID bar */}
            <div className="flex flex-wrap items-center gap-3 mb-5 text-[10px] font-mono">
              <span className="px-2.5 py-1 rounded border" style={{ borderColor: `${GREEN}40`, color: GREEN }}>
                GP-VCG-SC2-001
              </span>
              <span className="px-2.5 py-1 rounded border" style={{ borderColor: `${CYAN}30`, color: CYAN }}>
                Rev 2.0
              </span>
              <span className="px-2.5 py-1 rounded border" style={{ borderColor: `${AMBER}30`, color: AMBER }}>
                FAM-VTG · GP-#1368–#1377
              </span>
              <span className="ml-auto" style={{ color: "rgba(255,255,255,0.3)" }}>
                Guardian Posse, LLC · 2026
              </span>
            </div>

            <h1 className="text-3xl sm:text-4xl font-bold leading-tight mb-3 text-white">
              VCG Supercharge Specification
            </h1>
            <p className="text-base mb-4" style={{ color: "rgba(255,255,255,0.6)" }}>
              Formal capability specification for the Guardian Posse × Velocity Capital Growth
              sovereign integration — 10 patent-pending inventions making trade execution,
              AI governance, and compliance fully verifiable.
            </p>

            {/* Status row */}
            <div className="flex flex-wrap gap-2 text-[10px] font-mono">
              {[
                { label: "10 Inventions",            color: GREEN },
                { label: "PCM^RTOS on hot path",     color: LIME },
                { label: "CMMC L2 bridge",            color: CYAN },
                { label: "FedRAMP Moderate pathway", color: VIOLET },
                { label: "Patent-pending",            color: AMBER },
              ].map(b => (
                <span key={b.label} className="px-2.5 py-1 rounded border"
                  style={{ borderColor: `${b.color}35`, color: b.color, background: `${b.color}0C` }}>
                  {b.label}
                </span>
              ))}
            </div>
          </motion.div>
        </div>
      </div>

      {/* ── Scope block ── */}
      <div className="border-b" style={{ borderColor: BORDER }}>
        <div className="container mx-auto px-6 max-w-4xl py-6">
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.1 }}>
            <p className="text-xs font-mono uppercase tracking-widest mb-3" style={{ color: `${CYAN}70` }}>
              Scope
            </p>
            <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
              This specification defines the architecture, receipt schema, and compliance mapping for
              integrating Guardian Posse's verifiable-AI infrastructure with Velocity Capital Growth's
              algorithmic trading platform. Every capability claim herein is backed by a named GP receipt
              (CRTA-chained) and a patent-pending invention. Claims marked{" "}
              <Seal kind="proposed" /> require VCG API instrumentation before production deployment.
              Claims marked <Seal kind="built" /> are live in GP infrastructure today. Claims marked{" "}
              <Seal kind="measured" /> are benchmarked against synthetic financial-payload profiles.
            </p>
          </motion.div>
        </div>
      </div>

      {/* ── Articles ── */}
      <div className="container mx-auto px-6 max-w-4xl py-12 space-y-12">

        {/* Article 1 — Platform Posture Gate */}
        <Article n="1" title="Platform Posture Gate"
          sub="VTGPP-CR (GP-#1368) — PCM^RTOS chain integrity as a precondition of trade execution">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Before each trade batch is processed, PCM^RTOS codec health is evaluated across four
            dimensions: encoder liveness, decoder liveness, signal-ingest integrity, and risk-gate
            posture. If any dimension falls below threshold, the trade-risk tier escalates automatically.
            PCM^RTOS governance is a precondition of trade execution — not a background audit process.
          </p>
          <ClaimCard
            code="VTGPP-CR" title="Platform Posture Receipt"
            desc="Seals codec encoder status, decoder status, signal-ingest integrity, and risk-gate posture into a single CRTA-chained receipt. VTGPP-CR is input 1 of 9 to the VTGSD-CR session root."
            gp="GP-#1368" seal="proposed" color={LIME}
          />
        </Article>

        {/* Article 2 — Policy Gate */}
        <Article n="2" title="Policy Gate"
          sub="VTGPL-CR (GP-#1369) — cryptographic enforcement of trading policy at every batch boundary">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Trading strategy parameters (position limits, drawdown thresholds, sector exposure caps)
            are hashed into a policy record. Before each batch, the live strategy configuration is
            re-evaluated against this hash. Deviation from declared policy produces a VTGPL-CR
            VIOLATION event — not a silent override.
          </p>
          <ClaimCard
            code="VTGPL-CR" title="Policy Gate Receipt"
            desc="SHA-256 binding of strategy parameters + evaluation timestamp + compliance verdict. Any live deviation from the declared policy produces a chain event — it cannot be silently suppressed."
            gp="GP-#1369" seal="proposed" color={GREEN}
          />
        </Article>

        {/* Article 3 — Risk Gate */}
        <Article n="3" title="Risk Gate"
          sub="VTGRK-CR (GP-#1370) — per-batch risk evaluation sealed into the compliance chain">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Risk scores (drawdown exposure, volatility regime, correlation spike) are computed
            per-batch and sealed into VTGRK-CR before any trade order is submitted. A risk-gate
            BREACH suspends the batch and emits a chain event — giving auditors a tamper-evident
            record of every risk decision.
          </p>
          <ClaimCard
            code="VTGRK-CR" title="Risk Gate Receipt"
            desc="Seals per-batch risk score, breach/clear verdict, volatility regime flag, and drawdown exposure into a CRTA-chained receipt. Batch suspension events are first-class chain entries."
            gp="GP-#1370" seal="proposed" color={ROSE}
          />
        </Article>

        {/* Article 4 — PCM^RTOS Signal Compression */}
        <Article n="4" title="PCM^RTOS Signal Compression"
          sub="VTGSC-CR (GP-#1372) — the compressed signal is provably identical to the source">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Finnhub and FRED data streams are compressed by the PCM^RTOS GCQ codec before entering
            the strategy scoring engine. VTGSC-CR seals compression ratio, round-trip latency, and
            a payload integrity hash. The strategy engine is proven to operate on a bit-for-bit
            faithful decompression of the original feed — no lossy approximation can enter silently.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <ClaimCard
              code="VTGSC-CR" title="Signal Compression Receipt"
              desc="Seals: input_hash, compressed_hash, compression_ratio, round_trip_latency_ms. Proves signal fidelity before scoring."
              gp="GP-#1372" seal="measured" color={LIME}
            />
            <div className="rounded-xl border p-4" style={{ borderColor: `${LIME}20`, background: `${LIME}07` }}>
              <p className="text-[10px] font-mono mb-2" style={{ color: LIME }}>Measured Benchmarks</p>
              {[
                ["Compression ratio",    "40–65% on synthetic fin-payload profiles"],
                ["Round-trip latency",   "< 1 ms on PCM^RTOS encoder+decoder pipeline"],
                ["Fidelity guarantee",   "LOSSLESS — input_hash = decompress(compress(input))_hash"],
              ].map(([k, v]) => (
                <div key={k} className="flex gap-2 text-[10px] mb-1">
                  <span className="font-mono shrink-0" style={{ color: LIME }}>{k}:</span>
                  <span style={{ color: "rgba(255,255,255,0.5)" }}>{v}</span>
                </div>
              ))}
              <p className="text-[9px] mt-2" style={{ color: "rgba(255,255,255,0.3)" }}>
                Benchmarks are synthetic. Live VCG stream measurements may differ.
              </p>
            </div>
          </div>
        </Article>

        {/* Article 5 — Provenance */}
        <Article n="5" title="Data Provenance"
          sub="VTGPR-CR (GP-#1371) — every signal source sealed before scoring">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Each market-data feed (Finnhub tick, FRED macro, sentiment) is source-hashed and
            timestamped before entering the scoring pipeline. VTGPR-CR makes data provenance a
            cryptographic claim — an auditor can verify that the strategy scored the declared
            feed and not a substitute.
          </p>
          <ClaimCard
            code="VTGPR-CR" title="Data Provenance Receipt"
            desc="SHA-256 of source_url + fetch_timestamp + payload_hash per feed. Chain-verifiable proof that the declared data source entered the strategy engine unmodified."
            gp="GP-#1371" seal="proposed" color={VIOLET}
          />
        </Article>

        {/* Article 6 — AI Consensus */}
        <Article n="6" title="AI Consensus Attestation"
          sub="VTGAI-CR (GP-#1373) — 3-agent vote sealed per trade decision">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Trade decisions are evaluated by a 3-agent consensus: Momentum Agent, Mean-Reversion
            Agent, and Risk Arbiter. Each agent's score and direction are sealed into the receipt.
            A dissent event (agents disagree above threshold) is a first-class chain entry — giving
            regulators an auditable AI decision trail satisfying NIST AI RMF Govern 1.1 + Manage 1.3.
          </p>
          <ClaimCard
            code="VTGAI-CR" title="AI Consensus Attestation"
            desc="Seals per-agent scores, consensus direction (LONG/SHORT/HOLD), dissent flag, and dissent_magnitude. DISSENT events cannot be suppressed — they propagate to VTGSD-CR."
            gp="GP-#1373" seal="proposed" color="#e879f9"
          />
        </Article>

        {/* Article 7 — CMMC + FedRAMP Bridge */}
        <Article n="7" title="CMMC L2 + FedRAMP Compliance Bridge"
          sub="Institutional pathway — qualifies VCG for defense and federal fund programs">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            The GP receipt chain maps directly to CMMC Level 2 practices and FedRAMP Moderate
            controls through the Guardian Posse compliance infrastructure. This bridge qualifies
            the VCG + GP integrated platform for defense-sector trading programs, federal fund
            custody, and institutional allocator due-diligence requirements that mandate
            FedRAMP-aligned AI governance.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            {[
              {
                label: "CMMC Level 2",
                items: ["AC.1.001 — Access control via VTGPL policy gate", "AU.2.041 — Audit trail: VTGSD-CR chain", "SI.1.210 — System integrity: receipt CRTA chain", "CM.2.061 — Baseline config: VTGPP posture receipt"],
                color: CYAN,
              },
              {
                label: "FedRAMP Moderate",
                items: ["AU-9 — Audit protection: HMAC-signed receipts", "SC-8 — Transmission integrity: VTGSC-CR hash", "SI-7 — Software integrity: CRTA chain verification", "CA-7 — Continuous monitoring: live chain events"],
                color: VIOLET,
              },
            ].map(({ label, items, color }) => (
              <div key={label} className="rounded-xl border p-4 space-y-2"
                style={{ borderColor: `${color}30`, background: `${color}07` }}>
                <p className="text-xs font-bold font-mono" style={{ color }}>{label}</p>
                <ul className="space-y-1">
                  {items.map(item => (
                    <li key={item} className="flex items-start gap-2 text-[10px]" style={{ color: "rgba(255,255,255,0.55)" }}>
                      <CheckCircle2 className="h-3 w-3 shrink-0 mt-0.5" style={{ color }} />
                      {item}
                    </li>
                  ))}
                </ul>
                <Seal kind="proposed" />
              </div>
            ))}
          </div>
          <div className="rounded-lg border p-4 text-[11px]"
            style={{ borderColor: `${AMBER}25`, background: `${AMBER}08`, color: "rgba(255,255,255,0.5)" }}>
            <span className="font-semibold" style={{ color: AMBER }}>Honest scope: </span>
            CMMC C3PAO certification and FedRAMP ATO require formal assessment by an authorized
            third party. The mapping above documents how GP receipts satisfy individual practice
            requirements — it is not a certification or authorization.
          </div>
        </Article>

        {/* Article 8 — Offline Trade Resilience */}
        <Article n="8" title="Offline Trade Resilience"
          sub="VTGOF-CR (GP-#1374) — Merkle-anchored offline queue; no trade record lost during disconnection">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            When VCG's API connection is unavailable, trade receipts accumulate in a
            Merkle-anchored offline queue. On reconnect, the queue root is verified before
            replay — any tamper during disconnection is detectable. This closes the offline
            receipt-loss gap that affects all non-sovereignty-aware trading platforms.
          </p>
          <ClaimCard
            code="VTGOF-CR" title="Offline Trade Cache Receipt"
            desc="queue_root = Merkle({offline trade receipts}). Relay completion is itself a chain event. Any queue tampering during disconnection is provable from the root mismatch."
            gp="GP-#1374" seal="proposed" color={VIOLET}
          />
        </Article>

        {/* Article 9 — Post-Quantum Readiness */}
        <Article n="9" title="Post-Quantum Readiness"
          sub="VTGPQ-CR (GP-#1375) — CNSA 2.0 algorithm pathway; institutional RFP-ready">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            The GP receipt chain is designed for algorithm agility: hash functions and signing
            primitives are parameterized, not hardcoded. VTGPQ-CR seals the active algorithm
            suite per session, enabling institutional clients to cite PQC readiness in RFPs
            that require CNSA 2.0 compliance — specifically SHA-384/512 and ML-KEM pathway.
          </p>
          <ClaimCard
            code="VTGPQ-CR" title="Post-Quantum Algorithm Receipt"
            desc="Seals: active_hash_alg, active_sig_alg, cnsa2_compliant (bool), session_epoch. Auditors can verify algorithm posture at the time of every trade session."
            gp="GP-#1375" seal="proposed" color={ROSE}
          />
        </Article>

        {/* Article 10 — Win Rate Evidence + Sovereign Declaration */}
        <Article n="10" title="Win Rate Evidence Chain + Sovereign Declaration"
          sub="VTGWR-CR (GP-#1376) + VTGSD-CR (GP-#1377) — the win rate becomes a cryptographic claim">
          <p className="text-sm leading-relaxed" style={{ color: "rgba(255,255,255,0.6)" }}>
            Every trade outcome is sealed into VTGWR-CR. The aggregate win rate is mathematically
            re-derivable from the receipts by any auditor — not from a dashboard screenshot.
            VTGSD-CR is the sovereign declaration: a SHA-256 binding of all nine preceding
            receipts plus the session epoch, producing a single verifiable root for each
            trading session.
          </p>
          <div className="grid sm:grid-cols-2 gap-3">
            <ClaimCard
              code="VTGWR-CR" title="Win Rate Evidence Receipt"
              desc="SHA-256(trade_id ∥ outcome ∥ entry_price ∥ exit_price ∥ strategy_hash ∥ timestamp). Win rate re-derivable from the chain — not from self-reporting."
              gp="GP-#1376" seal="proposed" color={AMBER}
            />
            <ClaimCard
              code="VTGSD-CR" title="Sovereign Declaration"
              desc="VTGSD-CR = SHA-256(VTGPP ∥ VTGPL ∥ VTGRK ∥ VTGPR ∥ VTGSC ∥ VTGAI ∥ VTGOF ∥ VTGPQ ∥ VTGWR ∥ epoch). Terminal receipt — one root per trading session."
              gp="GP-#1377" seal="proposed" color={GREEN}
            />
          </div>
        </Article>

        {/* Attestation block */}
        <motion.section
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: "-60px" }}
          className="border rounded-sm p-6 space-y-4"
          style={{ borderColor: BORDER, background: CARD }}
        >
          <p className="text-xs font-mono uppercase tracking-widest" style={{ color: `${CYAN}70` }}>
            Attestation &amp; Revision History
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-[10px] font-mono">
            {[
              { label: "Built",     desc: "VeriGate chain, PCM^RTOS codec, SpiderClaw V2 bridge receipt SC2VG-CR", color: GREEN },
              { label: "Measured",  desc: "PCM^RTOS 40–65% compression ratio on synthetic financial-payload profiles", color: LIME },
              { label: "Proposed",  desc: "All 10 VTGXX-CR receipts require VCG API instrumentation before production", color: CYAN },
              { label: "Synthetic", desc: "Browser-deterministic demos only — not live VCG operational data", color: AMBER },
            ].map(s => (
              <div key={s.label} className="space-y-1">
                <span className="font-bold" style={{ color: s.color }}>{s.label}</span>
                <p className="leading-relaxed" style={{ color: "rgba(255,255,255,0.45)" }}>{s.desc}</p>
              </div>
            ))}
          </div>
          <div className="border-t pt-4 text-[10px] font-mono space-y-1" style={{ borderColor: BORDER, color: "rgba(255,255,255,0.35)" }}>
            <p>10 inventions patent-pending — GP-#1368–#1377 (FAM-VTG). FAM-VTG nests inside FAM-SC2 (GP-#1255–#1263).</p>
            <p className="font-semibold" style={{ color: "rgba(255,255,255,0.5)" }}>
              All receipts and performance claims shown here are synthetic unless explicitly labeled Measured.
              This document is not a prospectus, investment advice, or fintech certification.
            </p>
            <div className="flex items-center justify-between flex-wrap gap-2 pt-2" style={{ borderTop: `1px solid ${BORDER}` }}>
              <span>Guardian Posse, LLC · gpcybersecurity.com · Doc GP-VCG-SC2-001 · Rev 2.0</span>
              <span style={{ color: AMBER }}>Status: Preparing / Filing</span>
            </div>
          </div>
        </motion.section>

      </div>

      {/* ── Footer CTA ── */}
      <div className="border-t py-10" style={{ borderColor: BORDER, background: CARD }}>
        <div className="container mx-auto px-6 max-w-4xl">
          <p className="text-sm text-center mb-6" style={{ color: "rgba(255,255,255,0.5)" }}>
            SC2VG-CR bridged the connection. FAM-VTG makes it sovereign. 10 patent-pending inventions.
          </p>
          <div className="flex flex-wrap gap-3 justify-center">
            <a
              href="https://velocity-capital-growth.replit.app"
              target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 font-bold text-sm rounded transition-all hover:opacity-90"
              style={{ background: LIME, color: "#07192c" }}
            >
              <TrendingUp className="w-4 h-4" />
              Open VCG
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <Link
              href="/vcg-trade-governance"
              className="inline-flex items-center gap-2 px-6 py-3 border rounded text-sm font-mono transition-colors hover:opacity-80"
              style={{ borderColor: `${AMBER}40`, color: AMBER }}
            >
              FAM-VTG Full Chain <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/vcg-bridge"
              className="inline-flex items-center gap-2 px-6 py-3 border rounded text-sm font-mono transition-colors"
              style={{ borderColor: `${CYAN}40`, color: CYAN }}
            >
              VeriGate Sovereign Bridge <ArrowRight className="w-4 h-4" />
            </Link>
            <Link
              href="/spiderclaw-v2"
              className="inline-flex items-center gap-2 px-6 py-3 border border-border/50 rounded text-sm font-mono text-muted-foreground hover:text-foreground transition-colors"
            >
              SpiderClaw V2 <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
