/**
 * /schedule-pattern-intelligence
 * FAM-SPI — Schedule Pattern Intelligence (GP-#1954–#1963)
 *
 * 10-receipt leading-indicator analytics engine built on the Forward Plan
 * Engine's activity register and sensor harvest data. Detects float erosion
 * velocity, productivity decay, slip probability, bottleneck predecessor
 * risk, and critical path shifts before they appear in the schedule —
 * sealing each prediction before the outcome is known so the system's
 * forecasting accuracy is independently auditable.
 * SPIH-CR feeds structured context into the FPE AI Governor (FGOV-CR).
 * Patent application: GP-NP-104 (provisional, § 119(e)).
 */
import { useState } from "react";
import { Link } from "wouter";
import { motion } from "framer-motion";
import {
  TrendingDown, Activity, Clock, GitBranch, AlertTriangle,
  Navigation, Cloud, ShieldAlert, BarChart3, Cpu, ChevronRight,
} from "lucide-react";
import { PageMeta } from "@/components/PageMeta";

const INVENTIONS = [
  {
    abbrev: "SPIF", gp: "GP-#1954", num: "SPI-I",
    icon: <TrendingDown className="w-5 h-5" />, color: "red",
    title: "Float Erosion Velocity",
    why: "A slip 'out of nowhere' after two periods of HIGH erosion velocity is a governance failure, not a surprise",
    desc: "SPIF-CR seals the rate of total float consumption per unit of schedule progress — float loss per SPI point per data date interval. It seals the velocity coefficient and the projected float exhaustion date: the date at which, if velocity continues, the activity becomes critical. This is a leading indicator sealed in advance of the outcome. When the slip eventually appears in the schedule, the SPIF-CR chain proves the system detected it first. The project that claimed surprise after two HIGH-velocity SPIF-CR entries has a sealed accountability record.",
    seal: "SPIF-n = HMAC(K, projectId ∥ dataDate ∥ activityId ∥ floatConsumed ∥ spiDelta ∥ velocityCoeff ∥ projectedExhaustionDate ∥ severity ∥ issuedAt ∥ prevSpifTag)",
    standard: "DCMA 14-Point Float · ANSI/EIA-748 § 3.6 · DOE-STD-7101",
    feeds: "→ SPIS-CR (slip predictor) · BOPR-CR (reallocation trigger)",
  },
  {
    abbrev: "SPIP", gp: "GP-#1955", num: "SPI-II",
    icon: <Activity className="w-5 h-5" />, color: "amber",
    title: "Productivity Decay Index",
    why: "Three consecutive periods of decay are sealed — a subcontractor cannot dispute their own sensor data",
    desc: "SPIP-CR seals the productivity decay curve coefficient derived from RFID labor hour harvest divided by earned value per activity, trended across consecutive data dates. A coefficient of 1.0 is stable; below 1.0 is decay; above 1.0 is recovery. The trend direction and the number of consecutive decay periods are both sealed. A subcontractor claiming 'our crew is productive' while SPIP-CR shows three periods of accelerating decay is contradicted by their own sensor harvest, not a subjective assessment.",
    seal: "SPIP-n = HMAC(K, projectId ∥ subproject ∥ dataDate ∥ laborHoursActual ∥ evActual ∥ productivityCoeff ∥ trendDirection ∥ periodsOfDecay ∥ issuedAt ∥ prevSpipTag)",
    standard: "ANSI/EIA-748 § 3.4 · DOE-STD-7101 § 4.3 · DCMA Labor Analysis",
    feeds: "→ SPIS-CR (slip probability) · BOPS-CR (subcontractor scorecard)",
  },
  {
    abbrev: "SPID", gp: "GP-#1956", num: "SPI-III",
    icon: <Clock className="w-5 h-5" />, color: "orange",
    title: "Duration Accuracy Index",
    why: "A DAI of 1.4 means the project has been systematically optimistic — and that's now sealed",
    desc: "SPID-CR seals the Duration Accuracy Index (DAI = mean actual duration / mean planned duration) across all completed activities of a given type and subproject. DAI is the single best predictor of whether the remaining schedule estimates are reliable. A project with a DAI of 1.4 has systematically underestimated by 40% — every remaining estimate should be risk-adjusted by that factor. The AI governor ingests SPID-CR as context before generating its estimate integrity flags.",
    seal: "SPID-n = HMAC(K, projectId ∥ dataDate ∥ activityType ∥ subproject ∥ completedCount ∥ meanPlanned ∥ meanActual ∥ daiCoeff ∥ issuedAt ∥ prevSpidTag)",
    standard: "ANSI/EIA-748 § 3.3 · GAO Schedule Assessment Guide § 4 · DCMA 14-Point",
    feeds: "→ SPIS-CR (slip probability) · FGOV-CR (estimate integrity flag)",
  },
  {
    abbrev: "SPIB", gp: "GP-#1957", num: "SPI-IV",
    icon: <GitBranch className="w-5 h-5" />, color: "violet",
    title: "Bottleneck Predecessor",
    why: "'What's the one activity I can't afford to slip?' now has a sealed, schedule-derived answer",
    desc: "SPIB-CR seals the bottleneck score for each predecessor activity: how many downstream critical path days are at risk from a single day of delay on this activity, ranked across the entire activity register. The ranking is derived from the FPE's topological forward pass — the same engine that computes the critical path. A project manager acting on SPIB-CR is acting on schedule math, not intuition. The bottleneck score is sealed before the decision is made.",
    seal: "SPIB-n = HMAC(K, projectId ∥ dataDate ∥ activityId ∥ successorCount ∥ downstreamCriticalDaysAtRisk ∥ bottleneckScore ∥ rank ∥ issuedAt ∥ prevSpibTag)",
    standard: "CPM Critical Path Method · GAO Schedule Guide § 5 · ANSI/EIA-748 § 3.6",
    feeds: "→ BOPW-CR (workflow dispatch) · BOPR-CR (resource reallocation)",
  },
  {
    abbrev: "SPIS", gp: "GP-#1958", num: "SPI-V",
    icon: <AlertTriangle className="w-5 h-5" />, color: "red",
    title: "Slip Predictor",
    why: "The prediction is sealed before the slip — if it materializes, the chain proves the system warned first",
    desc: "SPIS-CR is pattern-matched early warning: float erosion velocity (SPIF-CR) + productivity decay (SPIP-CR) + duration accuracy (SPID-CR) + weather delay hours from sensor harvest → a slip probability score and predicted slip days for each at-risk activity. SPIS-CR is issued when probability crosses a sealed threshold — the timestamp on the receipt predates the slip in the schedule. If the activity subsequently slips by the predicted number of days, SPIS-CR is the proof the system warned before the event, not a retrospective observation.",
    seal: "SPIS-n = HMAC(K, projectId ∥ dataDate ∥ activityId ∥ spifTag ∥ spipTag ∥ spidTag ∥ weatherDelayHours ∥ slipProbabilityPct ∥ predictedSlipDays ∥ issuedAt ∥ prevSpIsTag)",
    standard: "GAO Schedule Assessment Guide § 7 · ANSI/EIA-748 § 3.5 · DOE Risk Analysis",
    feeds: "→ BOPW-CR (review dispatch) · BOPA-CR (alert routing) · FGOV-CR context",
  },
  {
    abbrev: "SPIC", gp: "GP-#1959", num: "SPI-VI",
    icon: <Navigation className="w-5 h-5" />, color: "cyan",
    title: "Critical Path Shift",
    why: "Critical path drift is no longer discovered in a monthly review — it's sealed the moment it moves",
    desc: "SPIC-CR detects when the critical path changes between consecutive data dates: which activities moved onto the critical path, which moved off, and the causal activity whose delay triggered the shift. The new critical path hash and the prior critical path hash are both sealed — the shift is detectable without any human review of the schedule. A project where the critical path changed three times between data dates and nobody noticed has a missing SPIC-CR chain, not a scheduling problem.",
    seal: "SPIC-n = HMAC(K, projectId ∥ dataDate ∥ prevCritPathHash ∥ newCritPathHash ∥ activitiesOnPath ∥ activitiesOffPath ∥ causalActivityId ∥ issuedAt ∥ prevSpicTag)",
    standard: "CPM · ANSI/EIA-748 § 3.6 · GAO Schedule Guide § 5 · DCMA 14-Point",
    feeds: "→ BOPA-CR (critical path shift alert) · SPIH-CR head",
  },
  {
    abbrev: "SPIW", gp: "GP-#1960", num: "SPI-VII",
    icon: <Cloud className="w-5 h-5" />, color: "teal",
    title: "Weather Sensitivity Index",
    why: "Weather contingency reserve is now quantified from sealed correlation data — not estimated by feel",
    desc: "SPIW-CR seals the correlation coefficient between weather delay hours (from vibration, current clamp, and RFID sensor harvest) and schedule SPI per subproject and geographic zone. A subproject with a high weather sensitivity coefficient needs quantified weather contingency reserve — SPIW-CR provides the data-derived basis for that reserve. Disputes about whether a weather event caused a schedule impact are answered by the sealed correlation: if SPIW is high and a weather event occurred, the schedule impact was predictable.",
    seal: "SPIW-n = HMAC(K, projectId ∥ subproject ∥ dataDate ∥ weatherDelayHoursTotal ∥ spiDelta ∥ sensitivityCoeff ∥ samplePeriods ∥ issuedAt ∥ prevSpiwTag)",
    standard: "ANSI/EIA-748 § 3.3 Risk · NRC Weather Impact Analysis · DOE-STD-7101",
    feeds: "→ SPIS-CR (slip probability input) · SPIH-CR head",
  },
  {
    abbrev: "SPIR", gp: "GP-#1961", num: "SPI-VIII",
    icon: <ShieldAlert className="w-5 h-5" />, color: "orange",
    title: "Risk Realization Rate",
    why: "A 75% risk realization rate is sealed — strong risk management is a claim the chain either supports or refutes",
    desc: "SPIR-CR tracks how many HIGH-risk activities flagged in prior data dates subsequently became actual schedule slips. It seals the risk realization rate: flagged HIGH-risk count, materialized slips, and realization percentage. A project claiming strong risk management with a SPIR-CR showing 75% realization has data-contradicted governance — risks were identified but the project slipped anyway. More importantly, a low realization rate confirms the early warning system is working: risks were flagged and mitigated before they materialized.",
    seal: "SPIR-n = HMAC(K, projectId ∥ dataDate ∥ periodStart ∥ highRiskFlagged ∥ actualSlips ∥ realizationRatePct ∥ issuedAt ∥ prevSpirTag)",
    standard: "DOE-STD-7101 § 4.4 · GAO Risk Assessment Guide · ANSI/EIA-748 § 3.5",
    feeds: "→ BOPS-CR (subcontractor score) · FGOV-CR (governance flags)",
  },
  {
    abbrev: "SPIV", gp: "GP-#1962", num: "SPI-IX",
    icon: <BarChart3 className="w-5 h-5" />, color: "primary",
    title: "Variance Trend",
    why: "Three consecutive degrading SPIV-CR entries is the sealed evidence for a mandatory corrective action trigger",
    desc: "SPIV-CR seals the rate of SPI and CPI change per reporting period: is the project recovering or degrading? The trend coefficient for both indices (positive = recovering, negative = degrading, zero = stable) and the consecutive degrading period count are sealed before the period closes — they cannot be revised retroactively. Three consecutive negative SPIV-CR entries triggers BOPV-CR formal variance action. A CPITREND of -0.04 per period sealed for eight consecutive periods is not a recoverable project without a formal intervention.",
    seal: "SPIV-n = HMAC(K, projectId ∥ dataDate ∥ spiCurrent ∥ spiPrior ∥ spiTrend ∥ cpiCurrent ∥ cpiPrior ∥ cpiTrend ∥ consecutiveDegradingPeriods ∥ issuedAt ∥ prevSpivTag)",
    standard: "ANSI/EIA-748 § 3.8 · DOE-STD-7101 § 5 · OMB A-11 Appendix J",
    feeds: "→ BOPV-CR (variance action) · BOPB-CR (reforecast trigger)",
  },
  {
    abbrev: "SPIH", gp: "GP-#1963", num: "SPI-X",
    icon: <Cpu className="w-5 h-5" />, color: "violet",
    title: "Pattern Intelligence Head",
    why: "Pattern data → AI governor context: the chain from sensor harvest to governance narrative is closed",
    desc: "SPIH-CR is the terminal receipt sealing the full pattern analytics snapshot at a data date: float erosion velocities, productivity decay indices by subproject, duration accuracy indices by activity type, bottleneck predecessor rankings, slip predictions, critical path shift detection result, weather sensitivity coefficients, risk realization rate, and variance trend coefficients — all under one HMAC. SPIH-CR is the structured context payload ingested by the FPE AI Governor before it generates its FGOV-CR narrative assessment. The chain from RFID sensor harvest to AI governance receipt is now complete and sealed at every link.",
    seal: "SPIH-n = HMAC(K, projectId ∥ dataDate ∥ spifSummaryHash ∥ spipSummaryHash ∥ spidSummaryHash ∥ spibSummaryHash ∥ spisSummaryHash ∥ spicTag ∥ spiwSummaryHash ∥ spirTag ∥ spivTag ∥ issuedAt ∥ prevSpihTag)",
    standard: "ANSI/EIA-748 full standard · DOE-STD-7101 · NRC IP 88100 · GAO Schedule Guide",
    feeds: "→ FGOV-CR AI Governor (structured context input)",
  },
];

const COLOR_MAP: Record<string, { badge: string; border: string; bg: string; icon: string }> = {
  red:     { badge: "text-red-400",    border: "border-red-500/30",    bg: "bg-red-500/5",    icon: "bg-red-500/15 border-red-500/30 text-red-400"     },
  amber:   { badge: "text-amber-400",  border: "border-amber-500/30",  bg: "bg-amber-500/5",  icon: "bg-amber-500/15 border-amber-500/30 text-amber-400" },
  orange:  { badge: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5", icon: "bg-orange-500/15 border-orange-500/30 text-orange-400" },
  violet:  { badge: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5", icon: "bg-violet-500/15 border-violet-500/30 text-violet-400" },
  cyan:    { badge: "text-cyan-400",   border: "border-cyan-500/30",   bg: "bg-cyan-500/5",   icon: "bg-cyan-500/15 border-cyan-500/30 text-cyan-400"   },
  teal:    { badge: "text-teal-400",   border: "border-teal-500/30",   bg: "bg-teal-500/5",   icon: "bg-teal-500/15 border-teal-500/30 text-teal-400"   },
  primary: { badge: "text-indigo-400", border: "border-indigo-500/30", bg: "bg-indigo-500/5", icon: "bg-indigo-500/15 border-indigo-500/30 text-indigo-400" },
};

const INTELLIGENCE_CHAIN = [
  { label: "RFID / Sensor Harvest", color: "text-cyan-400" },
  { label: "Activity Register (EVM)", color: "text-emerald-400" },
  { label: "SPIF / SPIP / SPID / SPIB", color: "text-amber-400" },
  { label: "SPIS Slip Predictor", color: "text-red-400" },
  { label: "SPIC / SPIW / SPIR / SPIV", color: "text-violet-400" },
  { label: "SPIH-CR Head", color: "text-indigo-400" },
  { label: "FGOV-CR AI Governor", color: "text-emerald-400" },
];

export default function SchedulePatternIntelligence() {
  const [active, setActive] = useState<string | null>(null);
  const activeInv = INVENTIONS.find((i) => i.abbrev === active);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <PageMeta
        title="FAM-SPI — Schedule Pattern Intelligence — Guardian Posse"
        description="10-receipt leading-indicator analytics: float erosion velocity, productivity decay, slip prediction, bottleneck scoring, critical path shift detection — all sealed before outcomes are known. SPIH-CR feeds the AI governor."
      />

      <section className="relative overflow-hidden border-b border-border/30 pt-16 pb-14 px-6">
        <div className="absolute inset-0 bg-gradient-to-br from-violet-950/20 via-background to-background pointer-events-none" />
        <div className="relative max-w-4xl mx-auto text-center space-y-5">
          <div className="flex flex-wrap gap-2 justify-center">
            <span className="text-[12px] font-mono border border-violet-500/50 text-violet-400 rounded px-2 py-0.5">10 INVENTIONS</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-#1954–#1963</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">GP-NP-104 · § 119(e)</span>
            <span className="text-[12px] font-mono border border-border/40 text-muted-foreground/70 rounded px-2 py-0.5">LEADING INDICATORS · PREDICTIVE · SEALED</span>
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight leading-none">
            FAM-SPI<br />
            <span className="text-violet-400">Schedule Pattern<br />Intelligence</span>
          </h1>
          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            Ten receipts sealing leading indicators that detect schedule problems before they appear in
            the schedule. Float erosion velocity, productivity decay, slip probability, bottleneck predecessor
            risk, critical path shifts — each prediction is timestamped and sealed before the outcome is
            known. SPIH-CR is the structured context payload the AI Governor ingests. Pattern data to
            governance narrative: every link is sealed.
          </p>
          <div className="flex flex-wrap gap-4 justify-center">
            {[
              { val: "10", sub: "receipts", label: "SPIF → SPIH full chain" },
              { val: "Before", sub: "the slip", label: "predictions sealed in advance of outcomes" },
              { val: "FGOV-CR", sub: "governor input", label: "SPIH-CR feeds the AI governor" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 min-w-[130px] text-center">
                <p className="text-2xl font-black text-violet-400">{s.val}</p>
                <p className="text-[12px] text-muted-foreground/60 mt-0.5">{s.sub}</p>
                <p className="text-[10px] font-mono text-muted-foreground/40 mt-0.5">{s.label}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Intelligence chain */}
      <section className="max-w-5xl mx-auto px-6 pt-8">
        <div className="rounded-xl border border-border/30 bg-muted/5 p-5">
          <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-3">
            Intelligence Chain — Sensor to Governor
          </p>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
            {INTELLIGENCE_CHAIN.map((s, i) => (
              <span key={i} className="flex items-center gap-1.5">
                <span className={`rounded bg-card border border-border/30 px-2 py-0.5 font-semibold ${s.color}`}>{s.label}</span>
                {i < INTELLIGENCE_CHAIN.length - 1 && <span className="text-muted-foreground/30">→</span>}
              </span>
            ))}
          </div>
        </div>
      </section>

      <section className="max-w-5xl mx-auto px-6 py-10">
        <p className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-6">
          Select a receipt to expand →
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {INVENTIONS.map((inv, i) => {
            const c = COLOR_MAP[inv.color];
            const isActive = active === inv.abbrev;
            return (
              <motion.button
                key={inv.abbrev}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                onClick={() => setActive(isActive ? null : inv.abbrev)}
                className={`rounded-xl border p-4 text-left transition-all ${c.border} ${c.bg} ${isActive ? "ring-2 ring-current" : "hover:brightness-110"}`}
              >
                <div className={`w-8 h-8 rounded-lg border flex items-center justify-center mb-2.5 ${c.icon}`}>
                  {inv.icon}
                </div>
                <div className={`font-mono text-[9px] font-bold uppercase tracking-wider mb-0.5 ${c.badge}`}>{inv.num}</div>
                <div className="text-sm font-bold text-foreground leading-tight">{inv.abbrev}-CR</div>
                <div className="text-[11px] text-muted-foreground mt-1 leading-snug">{inv.title}</div>
              </motion.button>
            );
          })}
        </div>

        {activeInv && (() => {
          const c = COLOR_MAP[activeInv.color];
          return (
            <motion.div key={activeInv.abbrev} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
              className={`mt-6 rounded-xl border p-6 ${c.border} ${c.bg}`}>
              <div className={`font-mono text-[10px] font-bold uppercase tracking-widest mb-2 ${c.badge}`}>
                {activeInv.abbrev}-CR · {activeInv.gp} · {activeInv.num}
              </div>
              <h2 className="text-xl font-black text-foreground mb-1">{activeInv.title}</h2>
              <p className={`text-sm font-semibold mb-3 ${c.badge}`}>{activeInv.why}</p>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4">{activeInv.desc}</p>
              <div className="rounded-lg bg-black/30 border border-border/20 px-4 py-3 mb-3">
                <p className="font-mono text-[10px] text-muted-foreground/60 mb-1">RECEIPT CONSTRUCTION</p>
                <code className="font-mono text-[11px] text-emerald-400 break-all">{activeInv.seal}</code>
              </div>
              <div className="flex flex-wrap gap-4 text-[10px] font-mono">
                <p className="text-muted-foreground/60">
                  REGULATORY: <span className="text-foreground/60">{activeInv.standard}</span>
                </p>
                <p className="text-muted-foreground/60">
                  CHAIN: <span className="text-violet-400/70">{activeInv.feeds}</span>
                </p>
              </div>
            </motion.div>
          );
        })()}
      </section>

      <section className="max-w-5xl mx-auto px-6 pb-16 flex flex-wrap gap-3">
        <Link href="/business-operations-parser">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            <ChevronRight className="w-3.5 h-3.5 rotate-180" /> FAM-BOP Business Operations
          </a>
        </Link>
        <Link href="/patent-wall">
          <a className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors">
            Full IP Moat · 962 inventions <ChevronRight className="w-3.5 h-3.5" />
          </a>
        </Link>
      </section>
    </div>
  );
}
