/**
 * AlarmManagementChain.tsx — Guardian Posse Alarm Rationalization Evidence Chain
 * Bridges: AutoSpec alarm rationalization calculator
 * Regulations: IEC 62682, EEMUA 191, ISA-18.2, NAMUR NE 102
 * Receipts: CFG-CR → CAB-CR → DFT-CR → COMPLIANCE-CR
 * Patent family: FAM-CM (GP-#226–#229)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Bell, Settings, ShieldCheck, CheckCircle2, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, Activity, ClipboardList, TrendingDown, FileCheck,
} from "lucide-react";

const T      = "#00c8a0";
const AMBER  = "#F59E0B";
const LIME   = "#84cc16";
const CORAL  = "#FF6B6B";
const BLUE   = "#60a5fa";
const YELLOW = "#fbbf24";
const NAVY   = "#06182B";

const Badge = ({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) => (
  <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider border ${color}`}>{label}</span>
);
const SectionTitle = ({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) => (
  <div className="mb-6">
    <div className="flex items-center gap-3 mb-1">
      <div className="p-1.5 rounded-lg flex-shrink-0" style={{ background: `${T}15`, color: T }}>{icon}</div>
      <h2 className="text-lg font-bold text-white">{title}</h2>
    </div>
    {sub && <p className="text-sm text-slate-400 ml-12">{sub}</p>}
  </div>
);

const STEPS = [
  { step: 1, label: "Alarm Baseline Configuration", sub: "Master Alarm Database — as-found snapshot", receipt: "CFG-CR", color: AMBER,
    icon: <Settings className="w-5 h-5" />,
    detail: "CFG-CR anchors the alarm database snapshot — every alarm tag, setpoint, priority, and suppression state at the time the rationalization begins. The baseline is a fact of the receipt; a post-rationalization 'as-found' claim can be verified against it.",
    legacy: "Alarm databases in DCS historian exports or spreadsheets — the 'as-found' state is whatever the team remembers from the pre-rationalization walkthrough." },
  { step: 2, label: "Rationalization Review", sub: "Per-alarm justification: consequence / response / setpoint", receipt: "CAB-CR", color: BLUE,
    icon: <Activity className="w-5 h-5" />,
    detail: "CAB-CR (Change Authorization Board Receipt) binds the rationalization outcome for each alarm to the baseline CFG-CR snapshot. Priority changes, setpoint adjustments, and suppressions are each a receipt event — not a cell edit in a spreadsheet.",
    legacy: "Rationalization in spreadsheet tools (ALARM MASTER, PHD Alarm) — changes tracked by row-level comments with no audit chain to the rationale." },
  { step: 3, label: "Nuisance & Suppression Drift", sub: "Suppressed / out-of-service alarm register", receipt: "DFT-CR", color: CORAL,
    icon: <TrendingDown className="w-5 h-5" />,
    detail: "DFT-CR (Drift Detection Receipt) anchors each suppression event — the alarm tag, the suppression justification, the authorized duration, and the expiry. A suppression that outlives its authorized window becomes a detectable drift event against the CFG-CR baseline.",
    legacy: "Alarm suppressions tracked in a paper log or DCS shelved-alarms list — no systematic detection of long-running suppressions that drift into permanent bypass." },
  { step: 4, label: "IEC 62682 Compliance Closure", sub: "Alarm Management KPIs vs. benchmark", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the rationalized alarm database to IEC 62682 §6 (alarm rationalization), the EEMUA 191 KPI benchmarks (acceptable alarm rate, chattering alarm threshold), and ISA-18.2 §5.4 (alarm priority distribution). The offline bundle makes the compliance state inspector-ready.",
    legacy: "IEC 62682 compliance claimed in an alarm management report — no binding from the report to the current alarm database state or the rationalization receipts." },
];

const ALARMS = [
  { tag: "P-2201-HH", desc: "Reactor Vessel High-High Pressure", priority: "Critical", before: "High", after: "Critical", setpoint: "185 psig → 182 psig", receipt: "CAB-CR", color: CORAL, status: "RATIONALIZED" },
  { tag: "T-2314-H",  desc: "Feed Drum High Temperature",       priority: "High",     before: "High", after: "High",     setpoint: "unchanged",         receipt: "CAB-CR", color: LIME,  status: "CONFIRMED" },
  { tag: "F-2108-L",  desc: "Recycle Gas Flow Low",             priority: "Low",      before: "Medium", after: "Low",   setpoint: "reduced 15%",       receipt: "CAB-CR", color: AMBER, status: "DOWNGRADED" },
  { tag: "L-2201-HH", desc: "High-High Level Safety Trip",      priority: "Critical", before: "SUPPRESSED", after: "ACTIVE", setpoint: "restored",    receipt: "DFT-CR", color: CORAL, status: "SUPPRESSION CLEARED" },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "Alarm databases have no integrity baseline",
    detail: "The 'as-found' state of an alarm database at the start of a rationalization is whatever the team captures — typically a DCS export at a point in time. There is no verifiable record of what the database contained before the rationalization began. CFG-CR establishes an unalterable baseline." },
  { icon: <TrendingDown className="w-5 h-5" />, color: AMBER, gap: "Long-running suppressions are invisible without active monitoring",
    detail: "Alarms suppressed 'temporarily' during maintenance routinely remain suppressed for months or years. The DCS shelved-alarms list shows suppressions but has no enforcement mechanism for authorized durations. DFT-CR makes every suppression a dated, expiring receipt." },
  { icon: <RefreshCw className="w-5 h-5" />, color: BLUE, gap: "Alarm priority changes have no rationalization binding",
    detail: "An alarm priority is changed from High to Critical after an incident. The DCS change log records the change, but not the rationale, the consequence assessment, or the review that authorized it. CAB-CR requires explicit rationale binding for every priority change." },
  { icon: <Bell className="w-5 h-5" />, color: YELLOW, gap: "IEC 62682 KPI benchmarks are spot-checks, not continuous evidence",
    detail: "IEC 62682 §8 requires ongoing monitoring of alarm KPIs. Compliance is typically demonstrated by a single report at a point in time — not a continuous chain. COMPLIANCE-CR snapshots the KPI state at each review cycle, creating a historical chain of compliance." },
  { icon: <FileCheck className="w-5 h-5" />, color: LIME, gap: "Rationalization scope creep is undetectable",
    detail: "Multi-year rationalization projects often scope-creep — alarms added to scope or removed without documentation. The final rationalized count differs from the originally scoped count with no audit trail. CFG-CR baseline + CAB-CR per-alarm receipts make every scope change detectable." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: T, gap: "Post-rationalization alarm state cannot be independently verified",
    detail: "An operator training audit or PSM inspection asks 'has the alarm rationalization been completed per IEC 62682?' The answer is a report. GP's offline bundle lets any auditor verify the full rationalization chain against the baseline — no DCS access required." },
];

const REGS = [
  { code: "IEC 62682 §6",   title: "Alarm Rationalization",            gp: "CFG-CR + CAB-CR" },
  { code: "IEC 62682 §8",   title: "Alarm System Monitoring",         gp: "DFT-CR + COMPLIANCE-CR" },
  { code: "EEMUA 191 §3",   title: "KPI benchmarks (rate, chattering)", gp: "COMPLIANCE-CR" },
  { code: "ISA-18.2 §5.4",  title: "Alarm priority distribution",     gp: "CAB-CR + COMPLIANCE-CR" },
  { code: "ISA-18.2 §10",   title: "Alarm suppression management",    gp: "DFT-CR" },
  { code: "NAMUR NE 102",   title: "Alarm Management Assessment",     gp: "CFG-CR → COMPLIANCE-CR" },
];

export default function AlarmManagementChain() {
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 22% 55%, ${YELLOW}18, transparent 55%), radial-gradient(ellipse at 77% 28%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="IEC 62682" color="border-yellow-500/40 text-yellow-300" />
              <Badge label="EEMUA 191" color="border-amber-500/40 text-amber-300" />
              <Badge label="ISA-18.2" color="border-blue-500/40 text-blue-300" />
              <Badge label="NAMUR NE 102" color="border-teal-500/40 text-teal-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Alarm Management Evidence Chain
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                Alarm Baseline to IEC 62682 Compliance — Every Change Receipt-Bound
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Alarm rationalization projects cost millions and take years — then the database drifts back toward flood-alarm conditions within 18 months because there is no integrity baseline and no suppression expiry enforcement. Guardian Posse establishes a tamper-evident alarm baseline, binds every rationalization decision to its rationale, and makes every suppression a dated, expiring receipt.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/sil-functional-safety" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> SIL Functional Safety
              </a>
              <a href="/contact" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Talk to Engineering <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-12 pb-20">

        <section>
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="Alarm Chain — Four Receipt Types" sub="Baseline to compliance. Every alarm change is a receipt event." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${AMBER}60, ${BLUE}60, ${CORAL}60, ${T}60)` }} />
            <div className="space-y-4">
              {STEPS.map((s, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: i * 0.07 }}
                  className="flex gap-5 items-start">
                  <div className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 border-2 relative z-10"
                    style={{ borderColor: `${s.color}50`, background: `${s.color}12`, color: s.color }}>{s.icon}</div>
                  <div className="flex-1 p-4 rounded-xl border border-white/8 bg-white/2 min-w-0">
                    <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
                      <div><span className="text-sm font-bold text-white">{s.step}. {s.label}</span><span className="text-xs text-slate-500 ml-2">{s.sub}</span></div>
                      <Badge label={s.receipt} color="border-teal-500/30 text-teal-400" />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed mb-1">{s.detail}</p>
                    <p className="text-xs text-slate-600"><span className="text-slate-500">Legacy: </span>{s.legacy}</p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        <section>
          <SectionTitle icon={<ClipboardList className="w-5 h-5" />} title="Rationalization Register — Receipt-Bound Changes" />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono text-slate-400">Unit 22 · Alarm Rationalization Rev.2 · IEC 62682 Phase 4</span>
              <Badge label="4 ALARMS · CAB-CR SEALED" color="border-yellow-500/40 text-yellow-400" />
            </div>
            {ALARMS.map((r, i) => (
              <div key={i} className="border-b border-white/5 px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
                onClick={() => setExpandedRow(expandedRow === i ? null : i)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-mono font-bold w-20 flex-shrink-0" style={{ color: YELLOW }}>{r.tag}</span>
                  <span className="text-xs text-slate-300 hidden md:block w-44 truncate flex-shrink-0">{r.desc}</span>
                  <Badge label={r.priority} color={r.color === CORAL ? "border-red-500/30 text-red-400" : r.color === LIME ? "border-green-500/30 text-green-400" : "border-amber-500/30 text-amber-400"} />
                  <Badge label={r.status} color="border-teal-500/30 text-teal-400" />
                  <Badge label={r.receipt} color="border-slate-600 text-slate-500" />
                  <span className="ml-auto">{expandedRow === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}</span>
                </div>
                <AnimatePresence>
                  {expandedRow === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                      className="overflow-hidden mt-2 ml-5">
                      <div className="flex flex-wrap gap-3 text-[13px] font-mono">
                        <span className="text-slate-500">priority before: <span className="text-slate-300">{r.before}</span></span>
                        <span className="text-slate-500">setpoint: <span className="text-slate-300">{r.setpoint}</span></span>
                        <span className="text-slate-500">chain: <span className="text-teal-400">CFG-CR → {r.receipt} → COMPLIANCE-CR</span></span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six Alarm Management Gaps" />
          <div className="grid md:grid-cols-2 gap-4">
            {GAPS.map((g, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }}
                className="rounded-xl border overflow-hidden cursor-pointer"
                style={{ borderColor: expandedGap === i ? `${g.color}50` : "rgba(255,255,255,0.08)" }}
                onClick={() => setExpandedGap(expandedGap === i ? null : i)}>
                <div className="p-4 flex items-start gap-3">
                  <div className="p-2 rounded-lg flex-shrink-0" style={{ background: `${g.color}15`, color: g.color }}>{g.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{g.gap}</span>
                      {expandedGap === i ? <ChevronUp className="w-4 h-4 text-slate-400 flex-shrink-0" /> : <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />}
                    </div>
                  </div>
                </div>
                <AnimatePresence>
                  {expandedGap === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t px-4 py-3" style={{ borderColor: `${g.color}25`, background: `${g.color}08` }}>
                      <p className="text-xs text-slate-300 leading-relaxed">{g.detail}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle icon={<BookOpen className="w-5 h-5" />} title="Regulatory Mapping" />
          <div className="rounded-xl border border-white/10 overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-white/10" style={{ background: `${T}08` }}>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Standard</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Requirement</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">GP Receipt</th>
              </tr></thead>
              <tbody className="divide-y divide-white/5">
                {REGS.map((r) => (
                  <tr key={r.code} className="hover:bg-white/2 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-yellow-300 whitespace-nowrap">{r.code}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{r.title}</td>
                    <td className="px-4 py-3"><Badge label={r.gp} color="border-teal-500/30 text-teal-400" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border" style={{ borderColor: `${T}30`, background: `${T}08` }}>
            <div>
              <h3 className="text-xl font-bold text-white mb-2">Stop alarm database drift before it restarts.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">GP wraps the AutoSpec alarm rationalization workflow — every priority change is a CAB-CR, every suppression is a DFT-CR with an expiry. IEC 62682 KPI compliance is a chain export, not an annual project.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/ot-compliance-l2" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Bell className="w-4 h-4" /> OT Compliance L2
              </a>
              <a href="/contact" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Talk to Engineering <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
