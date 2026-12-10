/**
 * LicenseTerminationChain.tsx — Guardian Posse License Termination Evidence Chain
 * Bridges: guardian-qs LTP builder + PSDAR builder + radcon surveys + lifecycle spine
 * Regulations: 10 CFR 50.82 / NUREG-1700 / 10 CFR 20.1402/1403
 * Receipts: SIT-CR → SYN-CR → EVD-CR → COMPLIANCE-CR (full D&D evidence package)
 * Patent families: FAM-DA (GP-#238–#241) + FAM-IR (GP-#230–#233)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Archive, FileCheck, ShieldCheck, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, CheckCircle2, ClipboardList, MapPin, FileText, Calendar,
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
  { step: 1, label: "PSDAR & Site Characterization", sub: "Post-Shutdown Decommissioning Activities Report filed", receipt: "WAN-CR", color: BLUE,
    icon: <FileText className="w-5 h-5" />,
    detail: "WAN-CR anchors the PSDAR submission — site characterization data, cost estimate, and the schedule baseline — bound at the moment of NRC filing. Annual updates each receive a new receipt chained to the original.",
    legacy: "PSDAR filed as a PDF submission to NRC ADAMS. No cryptographic binding between the filed document and the underlying cost/schedule data it summarizes." },
  { step: 2, label: "Final Status Surveys", sub: "MARSSIM-aligned survey data packages per survey unit", receipt: "SIT-CR → SYN-CR", color: AMBER,
    icon: <MapPin className="w-5 h-5" />,
    detail: "Each field reading receives a SIT-CR at measurement time. The survey unit dataset is sealed by SYN-CR — a single root hash over all readings for the unit. Thousands of survey units across a site each have a verifiable chain.",
    legacy: "Survey data in FSS software (ARCVIEW, WinCAP). No binding across the set of readings; the survey unit 'result' is a computed aggregate with no integrity chain to the individual measurements." },
  { step: 3, label: "License Termination Plan (LTP)", sub: "NUREG-1700 compliant LTP submitted", receipt: "EVD-CR", color: CORAL,
    icon: <Archive className="w-5 h-5" />,
    detail: "EVD-CR seals the LTP evidence bundle — all survey unit SYN-CR roots, the decommissioning criteria basis, and the demonstrable compliance argument. The NRC reviewer can verify the full chain without access to the licensee's systems.",
    legacy: "LTP is a written document referencing survey reports by title and number. No evidence chain from the LTP to the individual readings that support its release claim." },
  { step: 4, label: "Site Release Authorization", sub: "NRC approval of unrestricted / restricted release", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the release decision to 10 CFR 20.1402 (unrestricted) or 10 CFR 20.1403 (restricted), the site-specific RSR, and the ALARA argument. A single receipt links the license termination to the readings that justify it.",
    legacy: "License termination is a regulatory decision documented in NRC correspondence. No machine-verifiable link from the decision to the survey data that supported it." },
];

const PHASES = [
  { phase: "PSDAR", doc: "Post-Shutdown Report", reg: "10 CFR 50.82(a)(4)", receipt: "WAN-CR", color: BLUE },
  { phase: "Annual Update", doc: "PSDAR Annual Update", reg: "10 CFR 50.82(a)(7)", receipt: "WAN-CR (chained)", color: BLUE },
  { phase: "LTP Submission", doc: "License Termination Plan", reg: "10 CFR 50.82(a)(9) / NUREG-1700", receipt: "EVD-CR", color: CORAL },
  { phase: "Final Survey", doc: "Final Status Survey Package", reg: "10 CFR 20.1402/1403 / MARSSIM", receipt: "SIT-CR + SYN-CR", color: AMBER },
  { phase: "Site Release", doc: "License Termination", reg: "10 CFR 50.82 / 10 CFR 20.1402", receipt: "COMPLIANCE-CR", color: T },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "PSDAR cost estimates are assertions, not evidence chains",
    detail: "The PSDAR cost estimate is a number in a document. It is not bound to the BOQ line items, EVM schedule data, or assumptions behind it. An annual update can lower or raise the estimate without any audit trail to the original basis. WAN-CR binds the estimate to its underlying data at submission time." },
  { icon: <RefreshCw className="w-5 h-5" />, color: AMBER, gap: "Survey unit results are aggregates with no reading-level integrity",
    detail: "A final status survey for a survey unit produces a mean, maximum, and DCGL comparison. The path from those numbers back to the individual field readings goes through Excel or FSS software — with no tamper-evident chain. SYN-CR seals the full reading set as a Merkle root." },
  { icon: <MapPin className="w-5 h-5" />, color: BLUE, gap: "The LTP's release claim is not linked to the surveys that support it",
    detail: "The LTP states 'Survey Unit SU-B-012 meets the DCGL for unrestricted release.' The path from that claim to the actual readings is a reference to a survey report PDF. EVD-CR binds the LTP claim to the exact SYN-CR roots of the surveys it cites." },
  { icon: <FileCheck className="w-5 h-5" />, color: LIME, gap: "Annual PSDAR updates have no chain to the original filing",
    detail: "Year 3 of a 10-year decommissioning project produces a PSDAR annual update that revises the cost estimate and schedule. Today there is no verifiable chain from Year 3's update to Year 1's original filing — or to the survey data collected in between." },
  { icon: <Calendar className="w-5 h-5" />, color: T, gap: "Milestone schedule evidence is disconnected from progress claims",
    detail: "The PSDAR annual update claims '40% completion of building characterization.' The EVM data behind that claim is in a project management system with no binding to the regulatory filing. COMPLIANCE-CR chains the EVM snapshot to the milestone claim." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: AMBER, gap: "License termination decision is not linked to the survey data that justified it",
    detail: "When NRC approves license termination, it is responding to an LTP and a set of survey reports. There is no machine-verifiable chain from the approval to the readings that support the release claim. GP's offline bundle makes the chain inspector-ready permanently." },
];

export default function LicenseTerminationChain() {
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 20% 50%, ${T}18, transparent 55%), radial-gradient(ellipse at 75% 30%, ${CORAL}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="10 CFR 50.82" color="border-teal-500/40 text-teal-300" />
              <Badge label="NUREG-1700" color="border-coral-500/40 text-red-300" />
              <Badge label="10 CFR 20.1402" color="border-amber-500/40 text-amber-300" />
              <Badge label="MARSSIM" color="border-lime-500/40 text-lime-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              License Termination Evidence Chain
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                From Field Reading to NRC License Release — One Verifiable Chain
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              A nuclear license termination involves tens of thousands of survey readings, a multi-year PSDAR schedule, a License Termination Plan, and a final NRC release decision — each documented in separate systems with no cryptographic chain between them. Guardian Posse connects every reading, every annual update, and every regulatory filing into a single offline-verifiable evidence chain.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/radcon-field-receipts" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> RadCon Field Receipts
              </a>
              <a href="/lifecycle-evidence-spine" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Lifecycle Evidence Spine <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-12 pb-20">

        <section>
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="License Termination Chain — Four Evidence Stages" sub="PSDAR to site release. Each stage issues a receipt bound to the previous." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${BLUE}60, ${AMBER}60, ${CORAL}60, ${T}60)` }} />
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
          <SectionTitle icon={<ClipboardList className="w-5 h-5" />} title="Regulatory Milestones → Receipt Map" />
          <div className="rounded-xl border border-white/10 overflow-hidden">
            <table className="w-full text-sm">
              <thead><tr className="border-b border-white/10" style={{ background: `${T}08` }}>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Phase</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Document</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Regulation</th>
                <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">GP Receipt</th>
              </tr></thead>
              <tbody className="divide-y divide-white/5">
                {PHASES.map((p) => (
                  <tr key={p.phase} className="hover:bg-white/2 transition-colors">
                    <td className="px-4 py-3 font-bold text-xs" style={{ color: p.color }}>{p.phase}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{p.doc}</td>
                    <td className="px-4 py-3 font-mono text-xs text-amber-300 whitespace-nowrap">{p.reg}</td>
                    <td className="px-4 py-3"><Badge label={p.receipt} color="border-teal-500/30 text-teal-400" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section>
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six Evidence Gaps in Every License Termination Program" />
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
          <SectionTitle icon={<Zap className="w-5 h-5" />} title="Patent Families" />
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { id: "FAM-DA", gp: "GP-#238–#241", name: "Distributed Architecture Evidence", color: LIME,
                receipts: ["WAN-CR","SIT-CR","REP-CR","SYN-CR"],
                desc: "SIT-CR anchors field readings; SYN-CR seals survey unit datasets; WAN-CR chains PSDAR submissions and annual updates." },
              { id: "FAM-IR", gp: "GP-#230–#233", name: "Incident Response & Closure Evidence", color: CORAL,
                receipts: ["INC-CR","CTN-CR","EVD-CR","RCA-CR"],
                desc: "EVD-CR seals the LTP evidence bundle. RCA-CR covers any decommissioning incident affecting the release timeline." },
            ].map((f) => (
              <div key={f.id} className="p-4 rounded-xl border flex flex-col gap-3" style={{ borderColor: `${f.color}30`, background: `${f.color}08` }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold" style={{ color: f.color }}>{f.id}</span>
                  <Badge label={f.gp} color="border-slate-600 text-slate-500" />
                </div>
                <div className="text-sm font-bold text-white">{f.name}</div>
                <p className="text-xs text-slate-400 leading-relaxed flex-1">{f.desc}</p>
                <div className="flex flex-wrap gap-1">{f.receipts.map(r => <span key={r} className="text-[13px] font-mono px-1.5 py-0.5 rounded border border-white/10 text-slate-500">{r}</span>)}</div>
              </div>
            ))}
          </div>
        </section>

        <section>
          <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border" style={{ borderColor: `${T}30`, background: `${T}08` }}>
            <div>
              <h3 className="text-xl font-bold text-white mb-2">The capstone of the D&D compliance story.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">GP connects every field reading through PSDAR annual updates to the final NRC release decision — a single offline-verifiable chain that travels with the decommissioning record permanently.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/radcon-field-receipts" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> RadCon Field Receipts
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
