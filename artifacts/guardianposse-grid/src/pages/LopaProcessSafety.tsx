/**
 * LopaProcessSafety.tsx — Guardian Posse LOPA & PSM Evidence Chain
 * Bridges: AutoSpec LOPA + PSM applicability + EPA RMP screening calculators
 * Regulations: IEC 61511, OSHA PSM (29 CFR 1910.119), EPA RMP (40 CFR 68)
 * Receipts: CFG-CR → EVD-CR → CAB-CR → COMPLIANCE-CR
 * Patent families: FAM-CM (GP-#226–#229) + FAM-IT (GP-#234–#237)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Layers, ShieldCheck, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, CheckCircle2, ClipboardList, AlertTriangle,
  Settings, Activity, BarChart3, FileText,
} from "lucide-react";

const T      = "#00c8a0";
const AMBER  = "#F59E0B";
const LIME   = "#84cc16";
const CORAL  = "#FF6B6B";
const BLUE   = "#60a5fa";
const ORANGE = "#fb923c";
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
  { step: 1, label: "Hazard Scenario Definition", sub: "Process hazard analysis — HAZOP / What-If", receipt: "CFG-CR", color: ORANGE,
    icon: <AlertTriangle className="w-5 h-5" />,
    detail: "CFG-CR anchors the hazard scenario: the initiating event, the consequence description, the consequence category (C1–C4), and the unmitigated frequency — at the time the scenario is confirmed by the PHA team. The scenario definition is a fact of the receipt.",
    legacy: "HAZOP scenarios documented in a study report PDF. No binding from the scenario description to the PFD/frequency values used downstream in LOPA." },
  { step: 2, label: "IPL Identification & Credit", sub: "Independent Protection Layers — AutoSpec LOPA", receipt: "EVD-CR", color: BLUE,
    icon: <BarChart3 className="w-5 h-5" />,
    detail: "EVD-CR seals the LOPA calculation from the AutoSpec LOPA calculator — each IPL's PFD credit, the IPL independence claim, the cumulative mitigated frequency, and the comparison to the tolerable risk criterion. A change to any IPL credit changes the receipt.",
    legacy: "LOPA calculations in Excel — IPL credits manually entered, IPL independence not verified against any external source. A changed PFD credit leaves no trace." },
  { step: 3, label: "SIL Target Assignment", sub: "Residual risk → SIL target for SIS layers", receipt: "CAB-CR", color: AMBER,
    icon: <Settings className="w-5 h-5" />,
    detail: "CAB-CR binds the SIL target derived from the LOPA to the specific EVD-CR calculation it came from. The SIL target for a SIF is only valid when its LOPA source receipt is present and unmodified. This chains directly to /sil-functional-safety.",
    legacy: "SIL targets transferred from LOPA worksheets to SIS design specs manually — no binding between the SIL target and the LOPA scenario that produced it." },
  { step: 4, label: "PSM / RMP Compliance Closure", sub: "OSHA PSM §(e) PHA + EPA RMP §68.67 filing", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the completed LOPA to OSHA PSM 29 CFR 1910.119(e) (process hazard analysis), EPA RMP 40 CFR 68.67 (hazard assessment), and IEC 61511 §8 (hazard and risk assessment). The offline bundle makes the chain OSHA-inspection-ready.",
    legacy: "PSM PHA compliance documented in a PHA report filed in the PSM binder — no verifiable chain from the report to the LOPA calculations that informed it." },
];

const SCENARIOS = [
  { id: "LOC-014", hazard: "High-High level → overflow to drain", ufreq: "1×10⁻¹/yr", mitigated: "8×10⁻⁵/yr", sil: "SIL 1", tolerable: "1×10⁻⁴/yr", color: LIME, status: "TOLERABLE" },
  { id: "LOC-015", hazard: "High temp → vapor release to atmosphere", ufreq: "5×10⁻²/yr", mitigated: "2×10⁻⁵/yr", sil: "SIL 2", tolerable: "1×10⁻⁵/yr", color: AMBER, status: "SIL REQUIRED" },
  { id: "LOC-016", hazard: "Pump overspeed → seal failure", ufreq: "2×10⁻²/yr", mitigated: "6×10⁻⁵/yr", sil: "SIL 1", tolerable: "1×10⁻⁴/yr", color: LIME, status: "TOLERABLE" },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "IPL credits are manually entered and unverifiable",
    detail: "A LOPA spreadsheet lists 'Basic Process Control System (BPCS): PFD 0.1'. That credit is an assumption — there is no binding to a BPCS design review, functional test record, or maintenance history. EVD-CR enforces explicit sourcing for each IPL credit." },
  { icon: <RefreshCw className="w-5 h-5" />, color: ORANGE, gap: "LOPA scenarios are disconnected from HAZOP study nodes",
    detail: "HAZOP and LOPA are typically performed by different teams at different times, with scenarios transferred by copy-paste between documents. CFG-CR binds each LOPA scenario to the specific HAZOP finding that originated it." },
  { icon: <AlertTriangle className="w-5 h-5" />, color: BLUE, gap: "SIL targets float free of the LOPA scenarios that generated them",
    detail: "A SIS design spec claims 'SIL 2 for SIF-2201.' The LOPA scenario that drove that target is in a separate document. If the LOPA is revised — consequence category downgraded, additional IPL identified — the SIL target on the design spec may not be updated." },
  { icon: <FileText className="w-5 h-5" />, color: AMBER, gap: "PSM PHA revalidations are not bound to the original study",
    detail: "OSHA PSM requires PHA revalidation every 5 years. Revalidations are filed as new documents with references to prior studies. There is no verifiable chain from the revalidation to the original findings it confirmed, modified, or closed." },
  { icon: <Activity className="w-5 h-5" />, color: LIME, gap: "EPA RMP consequence assessments are not linked to LOPA IPL credits",
    detail: "EPA RMP worst-case and alternative release scenarios use consequence models. These are parallel to LOPA but not bound to the IPL credits that LOPA relies on to claim risk reduction. A change to the process design can affect both without linking them." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: T, gap: "OSHA inspectors cannot independently verify LOPA arithmetic",
    detail: "An OSHA PSM inspector reviewing a PHA must accept the LOPA spreadsheet at face value or re-run it independently. GP's offline verifier bundle makes the full LOPA calculation chain verifiable with no calculator access — on site, during an inspection." },
];

const REGS = [
  { code: "29 CFR 1910.119(e)", title: "Process Hazard Analysis (OSHA PSM)", gp: "CFG-CR + COMPLIANCE-CR" },
  { code: "40 CFR 68.67",       title: "Hazard Assessment (EPA RMP)",         gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "IEC 61511-1 §8",     title: "Hazard & Risk Assessment",            gp: "CFG-CR + EVD-CR" },
  { code: "IEC 61511-1 §9",     title: "Safety Requirements Specification",   gp: "CAB-CR" },
  { code: "CCPS LOPA Guidelines", title: "IPL independence criteria",         gp: "EVD-CR" },
  { code: "API RP 14C",         title: "Platform safety analysis",            gp: "EVD-CR + COMPLIANCE-CR" },
];

export default function LopaProcessSafety() {
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 20% 55%, ${ORANGE}18, transparent 55%), radial-gradient(ellipse at 78% 28%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="IEC 61511" color="border-orange-500/40 text-orange-300" />
              <Badge label="OSHA PSM" color="border-amber-500/40 text-amber-300" />
              <Badge label="EPA RMP" color="border-blue-500/40 text-blue-300" />
              <Badge label="LOPA" color="border-teal-500/40 text-teal-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              LOPA Process Safety Evidence
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                HAZOP Scenarios to OSHA PSM / EPA RMP — One Verifiable Chain
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Every process facility covered by OSHA PSM or EPA RMP runs Layer of Protection Analysis to justify SIL targets and demonstrate risk reduction. Today those analyses live in Excel with IPL credits that are assumptions, not evidence. Guardian Posse binds every IPL credit to its source, every SIL target to its LOPA scenario, and every PSM/RMP filing to the calculations behind it.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/sil-functional-safety" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> SIL Functional Safety
              </a>
              <a href="/ot-compliance-l2" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                OT Compliance L2 <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-12 pb-20">

        <section>
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="LOPA Evidence Chain — Four Stages" sub="Hazard scenario to PSM/RMP compliance. Each stage is a receipt node." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${ORANGE}60, ${BLUE}60, ${AMBER}60, ${T}60)` }} />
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
          <SectionTitle icon={<ClipboardList className="w-5 h-5" />} title="LOPA Scenario Register — Receipt-Bound" sub="Three representative scenarios with mitigated frequency and SIL outcome." />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono text-slate-400">Unit 22 · LOPA Study Rev.3 · IEC 61511 §8 Compliant</span>
              <Badge label="3 SCENARIOS · EVD-CR SEALED" color="border-orange-500/40 text-orange-400" />
            </div>
            {SCENARIOS.map((r, i) => (
              <div key={i} className="border-b border-white/5 px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
                onClick={() => setExpandedRow(expandedRow === i ? null : i)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-mono font-bold w-16 flex-shrink-0" style={{ color: ORANGE }}>{r.id}</span>
                  <span className="text-xs text-slate-300 flex-shrink-0 hidden md:block w-52 truncate">{r.hazard}</span>
                  <span className="text-xs font-mono text-slate-400">Mit: <span className="text-white">{r.mitigated}</span></span>
                  <Badge label={r.sil} color="border-purple-500/30 text-purple-300" />
                  <Badge label={r.status} color={r.color === LIME ? "border-green-500/30 text-green-400" : "border-amber-500/30 text-amber-400"} />
                  <span className="ml-auto">{expandedRow === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}</span>
                </div>
                <AnimatePresence>
                  {expandedRow === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                      className="overflow-hidden mt-2 ml-5">
                      <div className="flex flex-wrap gap-3 text-[13px] font-mono">
                        <span className="text-slate-500">unmitigated: <span className="text-slate-300">{r.ufreq}</span></span>
                        <span className="text-slate-500">tolerable: <span className="text-slate-300">{r.tolerable}</span></span>
                        <span className="text-slate-500">receipts: <span className="text-teal-400">CFG-CR → EVD-CR → CAB-CR → COMPLIANCE-CR</span></span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six LOPA / PSM Gaps" />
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
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Regulation</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Requirement</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">GP Receipt</th>
              </tr></thead>
              <tbody className="divide-y divide-white/5">
                {REGS.map((r) => (
                  <tr key={r.code} className="hover:bg-white/2 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-orange-300 whitespace-nowrap">{r.code}</td>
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
              <h3 className="text-xl font-bold text-white mb-2">Make every IPL credit an evidence-backed claim.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">GP wraps the AutoSpec LOPA calculator and binds every IPL credit, SIL target, and OSHA PSM/EPA RMP filing into a single offline-verifiable chain.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/sil-functional-safety" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Zap className="w-4 h-4" /> SIL Functional Safety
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
