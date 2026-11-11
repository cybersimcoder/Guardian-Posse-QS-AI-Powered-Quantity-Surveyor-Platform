/**
 * SilFunctionalSafety.tsx — Guardian Posse SIL Verification Evidence Chain
 * Bridges: AutoSpec SIL/PFD + SFF/HFT calculators
 * Regulations: IEC 61508, IEC 61511, IEC 62061, OSHA PSM
 * Receipts: CFG-CR → EVD-CR → CAB-CR → COMPLIANCE-CR
 * Patent families: FAM-IT (GP-#234–#237) + FAM-CM (GP-#226–#229)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield, Calculator, ClipboardCheck, CheckCircle2, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, AlertTriangle, Settings, FileText,
} from "lucide-react";

const T     = "#00c8a0";
const AMBER = "#F59E0B";
const LIME  = "#84cc16";
const CORAL = "#FF6B6B";
const BLUE  = "#60a5fa";
const PURPLE = "#a78bfa";
const NAVY  = "#06182B";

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
  { step: 1, label: "SIL Target Definition", sub: "SIL determination via LOPA or risk graph", receipt: "CFG-CR", color: AMBER,
    icon: <Settings className="w-5 h-5" />,
    detail: "CFG-CR anchors the SIL target — the SIL level, the safety function description, the tolerable risk frequency, and the determination method (LOPA or risk graph). The target is a fact of the receipt, not an assertion in a Word document.",
    legacy: "SIL targets documented in a HAZOP/SIL study report — a PDF with no binding to the specific risk calculation behind the target." },
  { step: 2, label: "PFD Calculation", sub: "Probability of Failure on Demand — AutoSpec SIL/PFD", receipt: "EVD-CR", color: BLUE,
    icon: <Calculator className="w-5 h-5" />,
    detail: "EVD-CR seals the PFD calculation output from the AutoSpec SIL/PFD calculator — every subsystem PFD value, the architecture (1oo1, 1oo2, 2oo3), the proof test interval, and the resulting system PFD. A change to any input changes the receipt hash.",
    legacy: "PFD calculations in Excel or commercial SIL tools. No binding from the final PFD figure to the input assumptions. A changed proof test interval leaves no trace." },
  { step: 3, label: "SFF/HFT Verification", sub: "Safe Failure Fraction + Hardware Fault Tolerance — AutoSpec", receipt: "CAB-CR", color: CORAL,
    icon: <Shield className="w-5 h-5" />,
    detail: "CAB-CR (Change Authorization Board Receipt) seals the SFF/HFT assessment — the type B subsystem classification, the SFF percentage, and the architectural constraint compliance per IEC 61511 Table 6. The SIL claim is only valid when both PFD and SFF/HFT receipts are present.",
    legacy: "SFF/HFT assessments in a separate document from the PFD calculation — cross-referencing is manual and error-prone." },
  { step: 4, label: "SIL Verification Claim", sub: "IEC 61511 §12 SIL verification documentation", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the verified SIL claim to IEC 61511 §12.1 (SIL verification), the specific SIS loop tag, and the functional test record. An authority having jurisdiction (AHJ), insurer, or PSM auditor can verify the full chain with no network access.",
    legacy: "SIL verification documented in a SIS design specification — a document that can be revised without re-verification. No binding from the claimed SIL to the calculations that proved it." },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "SIL claims are not bound to the calculations that justify them",
    detail: "A P&ID says 'SIL 2' next to a safety instrumented function. The path from that label to the PFD calculation is a document reference. If the calculation changes — proof test interval revised, subsystem replaced — the SIL label on the P&ID may remain unchanged. EVD-CR binds the SIL claim to the exact calculation that justifies it." },
  { icon: <RefreshCw className="w-5 h-5" />, color: AMBER, gap: "Proof test interval changes silently invalidate SIL claims",
    detail: "Proof test intervals are set at design and often extended in practice as maintenance resources are stretched. Every extension changes the PFD — and may drop the system below its SIL target. Without receipt binding, this goes undetected until a PSM audit or incident." },
  { icon: <AlertTriangle className="w-5 h-5" />, color: BLUE, gap: "PFD and SFF/HFT assessments are separate documents with no cross-binding",
    detail: "IEC 61511 requires both a PFD within the SIL band AND sufficient SFF/HFT for the subsystem type. These are typically in separate sections of a SIS design spec — not bound to each other. A change to the PFD calculation does not automatically flag the SFF/HFT assessment for review." },
  { icon: <FileText className="w-5 h-5" />, color: PURPLE, gap: "SIL studies are point-in-time snapshots with no lifecycle chain",
    detail: "A SIL study is performed at design and filed. Plant modifications, proof test result changes, and demand rate updates over the plant lifetime change the SIL picture — but the original study remains the reference document. GP receipts chain each reassessment to the original CFG-CR, making the lifecycle visible." },
  { icon: <ClipboardCheck className="w-5 h-5" />, color: LIME, gap: "PSM auditors cannot verify SIL claims without calculator access",
    detail: "An OSHA PSM auditor or third-party insurer reviewing SIL compliance must either accept the SIS design spec at face value or re-run the calculations themselves. GP's offline verifier bundle makes every SIL verification chain auditable with no tool access." },
  { icon: <Shield className="w-5 h-5" />, color: T, gap: "No binding between the SIS as-built and the SIL verification",
    detail: "SIL verification is done at design. Between design and commissioning, subsystem selections change. The as-built SIS may differ from the verified design with no re-verification required under current practice. CFG-CR + EVD-CR bind the SIL claim to a specific BOM, not just a design intent." },
];

const REGS = [
  { code: "IEC 61511-1 §12", title: "SIL Verification",                  gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "IEC 61511-1 §11", title: "SIS Design & Engineering",          gp: "CFG-CR + CAB-CR" },
  { code: "IEC 61508-2 §7.4.3", title: "Architectural constraints (SFF/HFT)", gp: "CAB-CR" },
  { code: "OSHA 29 CFR 1910.119", title: "PSM Mechanical Integrity",     gp: "COMPLIANCE-CR" },
  { code: "IEC 62061 §9",   title: "SIL claim + verification report",    gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "ANSI/ISA 84.00.01", title: "SIS lifecycle documentation",     gp: "CFG-CR → COMPLIANCE-CR" },
];

const MOCK = [
  { tag: "SIF-2201", func: "High-High Pressure Shutdown · Reactor Feed", sil: "SIL 2", pfd: "8.4×10⁻³", arch: "1oo2D", sff: "92%", color: LIME, status: "VERIFIED" },
  { tag: "SIF-2202", func: "High Level Emergency Isolation · Feed Drum",  sil: "SIL 1", pfd: "6.1×10⁻²", arch: "1oo1",  sff: "87%", color: LIME, status: "VERIFIED" },
  { tag: "SIF-2203", func: "High Temperature Trip · Fired Heater",         sil: "SIL 2", pfd: "3.2×10⁻³", arch: "2oo3",  sff: "96%", color: AMBER, status: "REVIEW DUE" },
];

export default function SilFunctionalSafety() {
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 20% 50%, ${PURPLE}18, transparent 55%), radial-gradient(ellipse at 75% 30%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="IEC 61511" color="border-purple-500/40 text-purple-300" />
              <Badge label="IEC 61508" color="border-purple-500/30 text-purple-400" />
              <Badge label="OSHA PSM" color="border-amber-500/40 text-amber-300" />
              <Badge label="SIL VERIFICATION" color="border-teal-500/40 text-teal-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              SIL Functional Safety Chain
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                Every SIL Claim Bound to the Calculation That Proves It
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Every Safety Instrumented Function in a process plant carries a SIL label. That label is justified by a PFD calculation and an SFF/HFT assessment — today stored in separate Excel files or SIL tool exports with no cryptographic binding to each other or to the safety function they claim to verify. Guardian Posse seals each SIL claim to the exact calculation that proves it, making every SIF loop auditable offline by PSM inspectors and insurers.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/lopa-process-safety" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Shield className="w-4 h-4" /> LOPA Process Safety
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
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="SIL Verification Chain — Four Receipt Types" sub="From SIL target to verified SIL claim. Each receipt is bound to the calculation it certifies." />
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
          <SectionTitle icon={<ClipboardCheck className="w-5 h-5" />} title="SIF Loop Register — Receipt-Bound SIL Claims" sub="Three representative SIFs. Click to inspect receipt fields." />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono text-slate-400">Unit 22 · Process Safety SIS · IEC 61511 Lifecycle Phase: Verification</span>
              <Badge label="3 SIFs · COMPLIANCE-CR SEALED" color="border-purple-500/40 text-purple-400" />
            </div>
            {MOCK.map((r, i) => (
              <div key={i} className="border-b border-white/5 px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
                onClick={() => setExpandedRow(expandedRow === i ? null : i)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-mono font-bold w-20 flex-shrink-0" style={{ color: PURPLE }}>{r.tag}</span>
                  <span className="text-xs text-slate-300 flex-shrink-0 hidden md:block w-56">{r.func}</span>
                  <Badge label={r.sil} color="border-purple-500/30 text-purple-300" />
                  <span className="text-xs font-mono text-slate-400">PFD: <span className="text-white">{r.pfd}</span></span>
                  <span className="text-xs font-mono text-slate-400">SFF: <span className="text-white">{r.sff}</span></span>
                  <Badge label={r.status} color={r.color === LIME ? "border-green-500/30 text-green-400" : "border-amber-500/30 text-amber-400"} />
                  <span className="ml-auto flex-shrink-0">{expandedRow === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}</span>
                </div>
                <AnimatePresence>
                  {expandedRow === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                      className="overflow-hidden mt-2 ml-5">
                      <div className="flex flex-wrap gap-3 text-[13px] font-mono">
                        <span className="text-slate-500">arch: <span className="text-slate-300">{r.arch}</span></span>
                        <span className="text-slate-500">sil-target: <span className="text-purple-300">{r.sil}</span></span>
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
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six SIL Documentation Gaps Cited by Auditors" />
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
                    <td className="px-4 py-3 font-mono text-xs text-purple-300 whitespace-nowrap">{r.code}</td>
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
              <h3 className="text-xl font-bold text-white mb-2">Make every SIL label on every P&ID self-verifying.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">GP wraps the AutoSpec SIL/PFD and SFF/HFT calculators and issues receipts at every verification event. PSM auditors and insurers get an offline-verifiable chain — no calculator access required.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/lopa-process-safety" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Shield className="w-4 h-4" /> LOPA Process Safety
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
