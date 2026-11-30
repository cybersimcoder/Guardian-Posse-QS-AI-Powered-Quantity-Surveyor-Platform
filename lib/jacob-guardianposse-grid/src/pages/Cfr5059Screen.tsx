/**
 * Cfr5059Screen.tsx — Guardian Posse 10 CFR 50.59 Change Screen Chain
 * Bridges: guardian-qs NRC compliance review + nuclear-cap CAB-CR
 * Regulations: 10 CFR 50.59, 10 CFR 50.4, 10 CFR 50.9
 * Receipts: CHG-CR → CAB-CR → EVD-CR → COMPLIANCE-CR
 * Patent family: FAM-CM (GP-#226–#229)
 *
 * 10 CFR 50.59 is THE linchpin regulation for operating reactors:
 * any change to the facility or procedures must pass a 50.59 screen before implementation.
 * Today the screen decision is a form in a paper binder — with no integrity chain to the
 * design change it evaluated.
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Settings, Search, FileText, ShieldCheck, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, CheckCircle2, ClipboardList, Wrench, AlertTriangle,
} from "lucide-react";

const T     = "#00c8a0";
const AMBER = "#F59E0B";
const CORAL = "#FF6B6B";
const BLUE  = "#60a5fa";
const GREEN = "#34d399";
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
  { step: 1, label: "Design Change Initiation", sub: "Engineering Change Request (ECR) filed", receipt: "CHG-CR", color: AMBER,
    icon: <Settings className="w-5 h-5" />,
    detail: "CHG-CR (Change Receipt) anchors the proposed change: design document revision, affected system/component DID, change description hash, and initiator identity — at the moment of filing.",
    legacy: "ECR filed in a change management system (SAP PM, Passport) with no cryptographic binding to the design documents it references." },
  { step: 2, label: "50.59 Screen", sub: "Does the change require a license amendment?", receipt: "CAB-CR", color: BLUE,
    icon: <Search className="w-5 h-5" />,
    detail: "CAB-CR (Change Authorization Board Receipt) binds the 50.59 screen decision to the exact CHG-CR it evaluated. If the design change description is later altered, the screen receipt becomes invalid — the change must be re-screened.",
    legacy: "50.59 screen documented on a form referencing the ECR number — a text pointer, not a cryptographic binding. The form can be filed and forgotten while the change continues to evolve." },
  { step: 3, label: "Evaluation (if needed)", sub: "Detailed analysis for adverse impact on UFSAR / Tech Specs", receipt: "EVD-CR", color: CORAL,
    icon: <FileText className="w-5 h-5" />,
    detail: "If the screen identifies a potential 50.59 question, a full evaluation is required. EVD-CR seals the evaluation document — the 10-criterion analysis — bound to the CHG-CR and screen. Revision history is auditable.",
    legacy: "Evaluations stored as Word documents in a DMS — no integrity chain from the analysis to the specific design change version it evaluated." },
  { step: 4, label: "Closure & NRC Reporting", sub: "Annual 50.59 Summary Report to NRC", receipt: "COMPLIANCE-CR", color: GREEN,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR seals the final disposition: screen-only or evaluation, the regulatory basis, and the annual 10 CFR 50.59(d)(2) summary report reference. Each change's receipt chain is included in the annual report's evidence bundle.",
    legacy: "Annual 50.59 summary reports compiled from change management system exports — no verifiable chain from the report back to the original screen decision." },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "The screen decision is not bound to the change it evaluated",
    detail: "A 50.59 screen form says 'ECR-2026-00412 was screened on [date] by [name].' The form is a text reference — not a hash of the change description. If ECR-00412 is revised after screening, the screen is silently stale. CAB-CR closes this." },
  { icon: <RefreshCw className="w-5 h-5" />, color: AMBER, gap: "Change revisions after screening are undetectable",
    detail: "ECRs are routinely revised to incorporate comments. Revision 0 gets screened; Revision 3 gets implemented — with no re-screen. CHG-CR binds the screen to a specific revision hash, making this pattern detectable." },
  { icon: <AlertTriangle className="w-5 h-5" />, color: BLUE, gap: "50.59 evaluations can be updated after the fact",
    detail: "Evaluations are living Word documents in a document management system. Changes to the evaluation after implementation leave no audit trail. EVD-CR makes every revision to the evaluation a separately hashed receipt." },
  { icon: <FileText className="w-5 h-5" />, color: GREEN, gap: "Annual summary reports are compiled, not derived",
    detail: "The annual 50.59 summary report to NRC is assembled by the licensing team from a change management database query. There is no cryptographic chain from the report to the individual screen/evaluation receipts. COMPLIANCE-CR makes the chain self-verifying." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: T, gap: "NRC inspection requires server access to the licensee's ECR system",
    detail: "An NRC inspector reviewing 50.59 implementation must query the licensee's change management system or accept printouts. GP's offline verifier bundle lets the inspector re-derive the full screen-to-closure chain with no network access." },
  { icon: <ClipboardList className="w-5 h-5" />, color: AMBER, gap: "Screen backlog creates unverified backpressure",
    detail: "High change volume creates pressure to complete screens quickly and move on. Without binding, screens can be 'rubber-stamped' — the actual change content is not verifiably tied to the screen outcome. CAB-CR makes every screen decision auditable." },
];

const REGS = [
  { code: "10 CFR 50.59(b)", title: "Change without prior NRC approval",  gp: "CAB-CR + COMPLIANCE-CR" },
  { code: "10 CFR 50.59(c)", title: "10-criterion evaluation requirements", gp: "EVD-CR" },
  { code: "10 CFR 50.59(d)", title: "Recordkeeping + annual report",       gp: "COMPLIANCE-CR" },
  { code: "10 CFR 50.4",     title: "Written communications to NRC",       gp: "COMPLIANCE-CR" },
  { code: "10 CFR 50.9",     title: "Accuracy of submitted information",   gp: "CHG-CR + CAB-CR" },
  { code: "10 CFR 50 App B", title: "QA for design change documentation",  gp: "CHG-CR + EVD-CR" },
];

const MOCK_CHAIN = [
  { label: "CHG-CR", hash: "3f8a2c1d…e72b", ts: "2026-06-12 11:03Z", note: "ECR-2026-00412 Rev.0 — Replace PT-2213A (Westinghouse → Emerson) · Sys: RHR · DID: ENG-4421", color: AMBER },
  { label: "CAB-CR", hash: "7c4b1e90…5d38", ts: "2026-06-15 14:22Z", note: "50.59 Screen: No adverse affect on UFSAR/Tech Specs · No evaluation required · Screener DID: J.Chen", color: BLUE },
  { label: "COMPLIANCE-CR", hash: "f2a9b701…8c14", ts: "2026-07-01 09:00Z", note: "Annual 50.59 report Q2 bundle sealed · 10 CFR 50.59(d)(2) criteria satisfied ✓", color: GREEN },
];

export default function Cfr5059Screen() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 25% 50%, ${BLUE}18, transparent 55%), radial-gradient(ellipse at 75% 30%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="10 CFR 50.59" color="border-blue-500/40 text-blue-300" />
              <Badge label="10 CFR 50.9" color="border-amber-500/40 text-amber-300" />
              <Badge label="ANNUAL NRC REPORT" color="border-teal-500/40 text-teal-300" />
              <Badge label="OFFLINE VERIFIABLE" color="border-green-500/40 text-green-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              10 CFR 50.59 Screen Chain
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                Every Change Screen Bound to the Exact Design Change It Evaluated
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              10 CFR 50.59 governs every modification to an operating nuclear facility that doesn't require a license amendment. Today the screen decision is a form that references an ECR number — not a cryptographic binding to the change it evaluated. If the change evolves after screening, the screen is silently stale. Guardian Posse binds the screen to the exact change revision it evaluated, making the 50.59 chain inspector-ready and offline-verifiable.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/nuclear-cap" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> Nuclear CAP Receipts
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
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="50.59 Change Chain — Four Receipt Types" sub="From ECR initiation to annual NRC reporting. Each receipt is bound to the previous." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${AMBER}60, ${BLUE}60, ${CORAL}60, ${GREEN}60)` }} />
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
          <SectionTitle icon={<ClipboardList className="w-5 h-5" />} title="Mock Chain — ECR-2026-00412 · RHR Pressure Transmitter" sub="A pressure transmitter replacement screened and closed. Click rows to inspect." />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono text-slate-400">ECR-2026-00412 · PT-2213A · Screen-only (no evaluation) · CLOSED</span>
              <Badge label="3 RECEIPTS · CLOSED" color="border-green-500/40 text-green-400" />
            </div>
            {MOCK_CHAIN.map((r, i) => (
              <div key={i} className="border-b border-white/5 px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
                onClick={() => setExpanded(expanded === i ? null : i)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: r.color }} />
                  <span className="text-xs font-mono font-bold w-24 flex-shrink-0" style={{ color: r.color }}>{r.label}</span>
                  <span className="text-[13px] font-mono text-slate-500 hidden sm:block flex-shrink-0">{r.hash}</span>
                  <span className="text-[13px] text-slate-400 truncate">{r.note}</span>
                  <span className="ml-auto flex-shrink-0">{expanded === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}</span>
                </div>
                <AnimatePresence>
                  {expanded === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                      className="overflow-hidden mt-2 ml-5">
                      <div className="flex flex-wrap gap-3 text-[13px] font-mono text-slate-500">
                        <span>hash: <span className="text-slate-300">{r.hash}</span></span>
                        <span>ts: <span className="text-slate-300">{r.ts}</span></span>
                        <span>prevRoot: <span className="text-slate-300">{i === 0 ? "genesis" : MOCK_CHAIN[i - 1].hash}</span></span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
          </div>
        </section>

        <section>
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six Gaps in Today's 50.59 Programs" />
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
                    <td className="px-4 py-3 font-mono text-xs text-blue-300 whitespace-nowrap">{r.code}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{r.title}</td>
                    <td className="px-4 py-3"><Badge label={r.gp} color="border-teal-500/30 text-teal-400" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <SectionTitle icon={<Zap className="w-5 h-5" />} title="Patent Family — FAM-CM" />
          <div className="p-5 rounded-xl border" style={{ borderColor: `${BLUE}30`, background: `${BLUE}08` }}>
            <div className="flex items-center justify-between gap-2 mb-3">
              <span className="text-xs font-mono font-bold" style={{ color: BLUE }}>FAM-CM</span>
              <Badge label="GP-#226–#229" color="border-slate-600 text-slate-500" />
            </div>
            <div className="text-sm font-bold text-white mb-2">Configuration Management Evidence</div>
            <p className="text-xs text-slate-400 leading-relaxed mb-3">CHG-CR and CAB-CR are the core 50.59 receipts — CHG-CR anchors the change description, CAB-CR anchors the screen decision bound to the change. DFT-CR covers design drift detection (changes implemented without a current screen). CFG-CR covers baseline configuration binding.</p>
            <div className="flex flex-wrap gap-1">{["CFG-CR","CHG-CR","DFT-CR","CAB-CR"].map(r => <span key={r} className="text-[13px] font-mono px-1.5 py-0.5 rounded border border-white/10 text-slate-500">{r}</span>)}</div>
          </div>
        </section>

        <section>
          <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border" style={{ borderColor: `${T}30`, background: `${T}08` }}>
            <div>
              <h3 className="text-xl font-bold text-white mb-2">Make every 50.59 screen binding — not just filed.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">A GP integration wraps your existing change management system — SAP PM, Passport, or any ECR tool — and issues a CAB-CR at the moment the screen decision is recorded. Annual 50.59 reporting becomes a chain export, not a database project.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/nuclear-cap" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Wrench className="w-4 h-4" /> Nuclear CAP Receipts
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
