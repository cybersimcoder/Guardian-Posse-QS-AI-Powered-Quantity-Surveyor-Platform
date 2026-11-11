/**
 * DecomCostAssurance.tsx — Guardian Posse Decommissioning Financial Assurance
 * Bridges: guardian-qs BOQ + EVM snapshots + 10 CFR 50.82 certifications
 * Regulations: 10 CFR 50.75 (financial assurance), 10 CFR 50.82(a)(8) decom trust fund
 * Receipts: WAN-CR (cost estimate) → EVD-CR (evidence bundle) → COMPLIANCE-CR (NRC annual report)
 * Patent families: FAM-CM (GP-#226–#229) + FAM-IT (GP-#234–#237)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  DollarSign, BarChart3, FileText, ShieldCheck, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, CheckCircle2, TrendingUp, ClipboardList,
} from "lucide-react";

const T     = "#00c8a0";
const AMBER = "#F59E0B";
const LIME  = "#84cc16";
const CORAL = "#FF6B6B";
const BLUE  = "#60a5fa";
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
  { step: 1, label: "Cost Estimate Development", sub: "BOQ line items + labor rates + contingency", receipt: "WAN-CR", color: AMBER,
    icon: <ClipboardList className="w-5 h-5" />,
    detail: "WAN-CR seals the cost estimate dataset — BOQ line items, labor rate card snapshot, equipment cost indices, and the contingency methodology — at the time the estimate is finalized. Year-over-year comparisons are binding, not editorial.",
    legacy: "Cost estimates in Excel or commercial D&D cost estimating tools — no integrity binding between the total and the line items behind it." },
  { step: 2, label: "EVM Progress Tracking", sub: "Earned Value snapshots against the PSDAR baseline", receipt: "DFT-CR", color: BLUE,
    icon: <TrendingUp className="w-5 h-5" />,
    detail: "DFT-CR (Drift Detection Receipt) anchors EVM period snapshots — BCWP, BCWS, ACWP — bound to the PSDAR baseline WAN-CR. Schedule variances and cost variances are detectable against the committed baseline.",
    legacy: "EVM data in project management software with no binding to the regulatory baseline. Annual updates can quietly revise the baseline without audit trail." },
  { step: 3, label: "Annual Trust Fund Certification", sub: "10 CFR 50.75(f) annual certification to NRC", receipt: "EVD-CR", color: CORAL,
    icon: <FileText className="w-5 h-5" />,
    detail: "EVD-CR seals the annual certification evidence bundle — trust fund balance statements, investment portfolio receipts, and the cost estimate underlying the minimum required amount — as a single verifiable package.",
    legacy: "Annual certifications filed as letters to NRC with trust fund statements as attachments. No integrity chain from the certification to the cost estimate methodology that determined the required amount." },
  { step: 4, label: "NRC Financial Assurance Compliance", sub: "10 CFR 50.75 & 50.82(a)(8) reporting", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the certification to 10 CFR 50.75 (financial assurance methods), 10 CFR 50.82(a)(8) (decommissioning trust fund conditions), and the applicable NRC minimum amount formula. Each annual filing is a chain node.",
    legacy: "NRC compliance is asserted in a cover letter — no machine-verifiable link from the letter to the trust fund balance to the cost estimate to the underlying BOQ." },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "Cost estimates are totals with no line-item binding",
    detail: "The NRC minimum required financial assurance amount is derived from a cost estimate. That estimate is a total figure in a document. There is no binding from the total to the BOQ line items or the methodology behind it. WAN-CR seals the entire estimate dataset at finalization." },
  { icon: <BarChart3 className="w-5 h-5" />, color: BLUE, gap: "EVM progress claims are not bound to the regulatory baseline",
    detail: "The PSDAR annual update claims 'completion is 35% at cost $X.' The EVM data behind that claim is in a project management system. There is no verifiable chain from the claim to the original PSDAR baseline schedule and cost. DFT-CR binds each EVM snapshot to the committed baseline." },
  { icon: <DollarSign className="w-5 h-5" />, color: AMBER, gap: "Trust fund balance cannot be linked to the required minimum",
    detail: "The annual certification states the trust fund balance and asserts it equals or exceeds the required minimum. The required minimum is a cost estimate calculation. There is no chain from the balance statement to the calculation. EVD-CR seals both together." },
  { icon: <RefreshCw className="w-5 h-5" />, color: LIME, gap: "Year-over-year cost estimate revisions leave no audit trail",
    detail: "Decommissioning cost estimates change every year. Today there is no verifiable chain from Year 5's estimate to Year 1's — or to the reasons for the change. WAN-CR chains each annual estimate to its predecessor, making every revision explainable and auditable." },
  { icon: <TrendingUp className="w-5 h-5" />, color: T, gap: "Schedule variances are not bound to the original PSDAR milestones",
    detail: "When a decommissioning project runs 2 years late, the PSDAR annual update quietly revises the baseline. The original milestone commitments are lost. DFT-CR makes every schedule change a detectable drift event against the original PSDAR receipt." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: AMBER, gap: "NRC inspectors cannot independently verify the minimum amount calculation",
    detail: "The NRC minimum required amount formula involves cost index multipliers, contingency factors, and the latest BOQ. An inspector cannot verify the calculation without access to the licensee's cost database. GP's offline bundle makes the full calculation chain verifiable with no network access." },
];

const REGS = [
  { code: "10 CFR 50.75(b)", title: "Minimum financial assurance amount",    gp: "WAN-CR + COMPLIANCE-CR" },
  { code: "10 CFR 50.75(f)", title: "Annual financial assurance certification", gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "10 CFR 50.82(a)(8)", title: "Decommissioning trust fund conditions", gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "10 CFR 50.82(a)(7)", title: "PSDAR annual update",                  gp: "WAN-CR (chained)" },
  { code: "10 CFR 50.9",       title: "Accuracy of submitted information",     gp: "WAN-CR + DFT-CR" },
  { code: "NUREG-1307",        title: "Cost estimates for decommissioning",    gp: "WAN-CR methodology" },
];

export default function DecomCostAssurance() {
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 25% 50%, ${AMBER}18, transparent 55%), radial-gradient(ellipse at 80% 30%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="10 CFR 50.75" color="border-amber-500/40 text-amber-300" />
              <Badge label="10 CFR 50.82(a)(8)" color="border-amber-500/30 text-amber-400" />
              <Badge label="NUREG-1307" color="border-teal-500/40 text-teal-300" />
              <Badge label="ANNUAL NRC REPORT" color="border-blue-500/40 text-blue-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Decommissioning Cost Assurance
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                From BOQ Line Items to NRC Annual Financial Assurance Filing
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Every operating nuclear plant must maintain a fully-funded decommissioning trust and file an annual certification with the NRC. Today that certification is a cover letter with a trust fund statement — with no verifiable chain from the balance to the cost estimate to the BOQ that determined the required amount. Guardian Posse builds that chain and makes it offline-verifiable.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/license-termination-chain" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> License Termination Chain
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
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="Cost Assurance Chain — Four Evidence Stages" sub="From BOQ line items to annual NRC certification. Each stage is a receipt node." />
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
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six Financial Assurance Gaps" />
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
                    <td className="px-4 py-3 font-mono text-xs text-amber-300 whitespace-nowrap">{r.code}</td>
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
              <h3 className="text-xl font-bold text-white mb-2">Make every annual NRC trust fund filing self-verifying.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">GP wraps your existing cost estimating and project management tools and issues receipts at each annual certification cycle — no tool replacement required.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/license-termination-chain" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> License Termination Chain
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
