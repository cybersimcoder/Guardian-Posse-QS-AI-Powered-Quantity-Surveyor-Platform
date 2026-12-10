/**
 * AlaraDoseChain.tsx — Guardian Posse ALARA Dose Evidence Chain
 * Bridges: guardian-qs ALARA dashboard + occupational-dose calculator + MARSSIM readings
 * Regulations: 10 CFR 20.1101 (ALARA), 10 CFR 20.1201 (dose limits), 10 CFR 835, DOE Order 231.1
 * Receipts: SIT-CR → WAN-CR → REP-CR → SYN-CR → COMPLIANCE-CR
 * Patent families: FAM-IR (GP-#230–#233) + FAM-DA (GP-#238–#241)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity, ShieldCheck, ChevronDown, ChevronUp, ArrowRight,
  BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, FileCheck, Users, ClipboardList, BarChart3, CheckCircle2,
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
  { step: 1, label: "Dose Reading Capture", sub: "Field survey instrument / bioassay", receipt: "SIT-CR", color: AMBER,
    icon: <Activity className="w-5 h-5" />,
    detail: "SIT-CR anchors the dose measurement: instrument serial, calibration hash, worker DID, location, and timestamp — at capture time. Individual monitoring device reads are bound the moment they are entered.",
    legacy: "Dose entries keyed manually into HP tracking systems hours after the reading — transcription errors undetectable." },
  { step: 2, label: "Dose Calculation & Accumulation", sub: "Quarterly / annual dose accumulation", receipt: "WAN-CR", color: BLUE,
    icon: <BarChart3 className="w-5 h-5" />,
    detail: "WAN-CR (Wide-area Network accumulation receipt) chains all SIT-CR hashes for a worker-period pair into a single summary root — the accumulated dose figure is bound to the individual measurements it was derived from.",
    legacy: "Accumulated dose stored as a single field in the HP database — no binding to the individual readings that make it up." },
  { step: 3, label: "ALARA Review", sub: "HP supervisor review of dose vs. constraint", receipt: "REP-CR", color: T,
    icon: <Users className="w-5 h-5" />,
    detail: "REP-CR chains the supervisor's ALARA review to the exact WAN-CR accumulation it reviewed. If dose records are later adjusted, the review becomes cryptographically invalid.",
    legacy: "ALARA review documented as a free-text note in the HP system — no binding to the dose figure reviewed." },
  { step: 4, label: "Group Dose Summary", sub: "Work group / job task dose report", receipt: "SYN-CR", color: LIME,
    icon: <ClipboardList className="w-5 h-5" />,
    detail: "SYN-CR seals the full work-group dose summary — all WAN-CR roots for the period, the job task identifier, and the ALARA constraint applied. A single root hash represents the group's dose history for a task.",
    legacy: "Job dose summaries assembled in spreadsheets — no tamper-evident binding across the worker set." },
  { step: 5, label: "Regulatory Dose Compliance", sub: "Annual NRC / DOE dose of record", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the annual dose of record to 10 CFR 20.1201 occupational dose limits, the site-specific ALARA constraint under 10 CFR 20.1101, and DOE Order 231.1 reporting. The offline verifier bundle makes the chain inspector-ready with no network access.",
    legacy: "Annual dose reports assembled by querying the HP database and exporting to NRC Forms 4/5 — no integrity chain from individual readings to the regulatory report." },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "Accumulated dose has no binding to its component readings",
    detail: "The number in the 'dose to date' field of an HP system is a derived aggregate. No system links it back to the individual readings cryptographically. WAN-CR builds that chain." },
  { icon: <RefreshCw className="w-5 h-5" />, color: AMBER, gap: "ALARA reviews float free of the dose figures they reference",
    detail: "An ALARA review note says 'worker dose is within constraint' but there is no cryptographic pointer to the dose figure that was true when the note was written. REP-CR closes that gap." },
  { icon: <Activity className="w-5 h-5" />, color: BLUE, gap: "Instrument calibration status at measurement time is manual",
    detail: "Verifying that a specific dose reading was taken with a calibrated instrument requires matching serial numbers across two systems. SIT-CR hashes the calibration certificate at measurement time." },
  { icon: <FileCheck className="w-5 h-5" />, color: LIME, gap: "Annual NRC dose reports are assembled, not derived",
    detail: "NRC Form 5 / DOE CY dose reports are constructed by HP staff from database exports. There is no verifiable chain from the form back to the original measurements. COMPLIANCE-CR closes this." },
  { icon: <Users className="w-5 h-5" />, color: T, gap: "Worker identity on dose records is a database ID, not a DID",
    detail: "Dose records name a worker by employee ID — an internal database key. If the HR system is modified, the link to the person breaks. SIT-CR binds a DID-anchored identity claim." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: AMBER, gap: "No offline-verifiable dose audit package",
    detail: "An NRC inspector or DOE auditor must query the licensee's HP system to verify dose records. GP's offline verifier bundle lets any authorized party re-derive the full dose chain with no network access — on site, during the inspection." },
];

const REGS = [
  { code: "10 CFR 20.1101", title: "ALARA Radiation Protection Program", gp: "SYN-CR + COMPLIANCE-CR" },
  { code: "10 CFR 20.1201", title: "Occupational Dose Limits",           gp: "COMPLIANCE-CR" },
  { code: "10 CFR 20.2106", title: "Records of Individual Monitoring",   gp: "SIT-CR + WAN-CR" },
  { code: "10 CFR 835",     title: "DOE Occupational Radiation Protection", gp: "SIT-CR → COMPLIANCE-CR" },
  { code: "DOE O 231.1B",   title: "Environment, Safety & Health Reporting", gp: "COMPLIANCE-CR" },
  { code: "10 CFR 50 App B",title: "QA for Dose Records",                gp: "WAN-CR + REP-CR" },
];

const MOCK = [
  { id: "W-2026-0047", worker: "J. Torres · Maint Tech", dose: "142 mrem", limit: "5,000 mrem/yr", pct: "2.8%", receipt: "WAN-CR", hash: "4c8a2e1b…d73f", ts: "2026-07-17 08:00Z", color: LIME, flag: "WITHIN ALARA" },
  { id: "W-2026-0048", worker: "R. Singh · HP Tech",    dose: "1,204 mrem", limit: "5,000 mrem/yr", pct: "24.1%", receipt: "WAN-CR", hash: "7b41c903…2a18", ts: "2026-07-17 08:01Z", color: AMBER, flag: "ALARA REVIEW" },
  { id: "W-2026-0049", worker: "M. Chen · Operator",   dose: "88 mrem",  limit: "5,000 mrem/yr", pct: "1.8%", receipt: "WAN-CR", hash: "a1e9f047…b84c", ts: "2026-07-17 08:02Z", color: LIME, flag: "WITHIN ALARA" },
];

export default function AlaraDoseChain() {
  const [expanded, setExpanded] = useState<number | null>(null);
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 20% 55%, ${AMBER}18, transparent 50%), radial-gradient(ellipse at 75% 30%, ${LIME}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="10 CFR 20.1101" color="border-amber-500/40 text-amber-300" />
              <Badge label="10 CFR 20.1201" color="border-lime-500/40 text-lime-300" />
              <Badge label="10 CFR 835" color="border-amber-500/30 text-amber-400" />
              <Badge label="DOE O 231.1B" color="border-teal-500/40 text-teal-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              ALARA Dose Evidence Chain
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                Tamper-Evident Receipts from Field Instrument to Annual NRC Dose Report
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Every operating nuclear plant and DOE site accumulates occupational dose records in HP tracking systems where the link between an annual dose figure and the individual readings behind it is a database query, not a cryptographic chain. Guardian Posse issues a receipt at every step — making the dose record chain NRC-auditable with no network access.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/radcon-field-receipts" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" /> RadCon Field Receipts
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
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="Dose Chain — Receipt at Every Step" sub="Five steps from field instrument to annual NRC dose report. Each issues a CRTA receipt." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${AMBER}60, ${BLUE}60, ${T}60, ${LIME}60, ${T}60)` }} />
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
          <SectionTitle icon={<ClipboardList className="w-5 h-5" />} title="Mock Quarterly Dose Review — Unit 2 Outage" sub="Three workers' accumulated dose records as a GP ALARA chain." />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono text-slate-400">Q2-2026 · Unit 2 Outage · ALARA Constraint: 2,000 mrem/yr</span>
              <Badge label="3 WORKERS · WAN-CR SEALED" color="border-blue-500/40 text-blue-400" />
            </div>
            {MOCK.map((r, i) => (
              <div key={i} className="border-b border-white/5 px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
                onClick={() => setExpanded(expanded === i ? null : i)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: r.color }} />
                  <span className="text-xs font-mono text-slate-400 w-24 flex-shrink-0">{r.id}</span>
                  <span className="text-xs text-slate-300 flex-shrink-0 w-40 hidden sm:block">{r.worker}</span>
                  <span className="text-xs font-mono font-bold" style={{ color: r.color }}>{r.dose}</span>
                  <span className="text-xs text-slate-500">/ {r.limit} ({r.pct})</span>
                  <Badge label={r.flag} color={r.color === LIME ? "border-green-500/30 text-green-400" : "border-amber-500/30 text-amber-400"} />
                  <span className="ml-auto flex-shrink-0">{expanded === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}</span>
                </div>
                <AnimatePresence>
                  {expanded === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                      className="overflow-hidden mt-2 ml-5">
                      <div className="flex flex-wrap gap-3 text-[13px] font-mono text-slate-500">
                        <span>receipt: <span className="text-teal-400">{r.receipt}</span></span>
                        <span>hash: <span className="text-slate-300">{r.hash}</span></span>
                        <span>ts: <span className="text-slate-300">{r.ts}</span></span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            ))}
            <div className="px-5 py-3 border-t border-white/8 flex gap-3 flex-wrap">
              {["REP-CR · Supervisor ALARA review → signed off 2026-07-17 09:12Z", "SYN-CR · Job task sealed → Outage-2026-U2-Q2", "COMPLIANCE-CR · Mapped 10 CFR 20.1101 + 20.1201 ✓"].map((note, i) => (
                <div key={i} className="flex items-center gap-2">
                  <div className="w-1.5 h-1.5 rounded-full" style={{ background: [T, LIME, T][i] }} />
                  <span className="text-[13px] font-mono text-slate-500">{note}</span>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section>
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six Gaps in Every HP Dose System Today" />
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
          <SectionTitle icon={<Zap className="w-5 h-5" />} title="Patent Families" />
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              { id: "FAM-IR", gp: "GP-#230–#233", name: "Incident Response Evidence", color: CORAL,
                receipts: ["INC-CR","CTN-CR","EVD-CR","RCA-CR"],
                desc: "EVD-CR seals the ALARA evidence bundle for each review cycle. RCA-CR covers dose root-cause analysis when a constraint is exceeded." },
              { id: "FAM-DA", gp: "GP-#238–#241", name: "Distributed Architecture Evidence", color: LIME,
                receipts: ["WAN-CR","SIT-CR","REP-CR","SYN-CR"],
                desc: "SIT-CR captures individual readings; WAN-CR accumulates across measurement points; SYN-CR seals the group/task dose record." },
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
              <h3 className="text-xl font-bold text-white mb-2">Make every annual dose report self-verifying.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">A GP integration issues receipts at every step of the dose workflow — from field instrument to NRC Form 5 — without replacing your HP system.</p>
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
