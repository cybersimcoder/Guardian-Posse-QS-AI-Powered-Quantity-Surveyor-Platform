/**
 * Isa62443LoopChain.tsx — Guardian Posse ISA/IEC 62443 Instrument Loop Security Chain
 * Bridges: AutoSpec loop datasheets + guardian-qs loop datasheets
 * Regulations: ISA/IEC 62443-3-3 Security Level, IEC 61511, NERC CIP
 * Receipts: CFG-CR → DFT-CR → EVD-CR → COMPLIANCE-CR
 * Patent families: FAM-IT (GP-#234–#237) + FAM-CM (GP-#226–#229)
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Network, Settings, ShieldCheck, CheckCircle2, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap, AlertCircle,
  RefreshCw, ClipboardList, Cpu, Shield, Activity,
} from "lucide-react";

const T      = "#00c8a0";
const AMBER  = "#F59E0B";
const LIME   = "#84cc16";
const CORAL  = "#FF6B6B";
const BLUE   = "#60a5fa";
const CYAN   = "#22d3ee";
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
  { step: 1, label: "Loop Datasheet & Zone Assignment", sub: "Instrument loop in conduit/zone model (ISA-62443-3-3)", receipt: "CFG-CR", color: CYAN,
    icon: <Settings className="w-5 h-5" />,
    detail: "CFG-CR anchors the loop datasheet — instrument tag, signal type, HART revision, zone/conduit membership, and Security Level (SL) target. The loop's security context is a fact of the receipt, not a column in a spreadsheet.",
    legacy: "Loop datasheets in AutoCAD or spreadsheet tools with a separate ISA-62443 zone/conduit diagram — no binding between the two." },
  { step: 2, label: "Firmware & Configuration Drift Detection", sub: "HART device configuration vs. as-commissioned baseline", receipt: "DFT-CR", color: AMBER,
    icon: <Activity className="w-5 h-5" />,
    detail: "DFT-CR (Drift Detection Receipt) anchors the HART device configuration scan — firmware version, configuration parameters, trim values — bound to the CFG-CR baseline. Any configuration drift from the commissioned state is a detectable receipt event.",
    legacy: "HART device configuration maintained by the instrument tech from memory or a paper print. Configuration drift goes undetected until a functional test or incident." },
  { step: 3, label: "Security Level Verification", sub: "SL-A (achieved) vs. SL-T (target) gap closure", receipt: "EVD-CR", color: BLUE,
    icon: <Shield className="w-5 h-5" />,
    detail: "EVD-CR seals the SL-A verification — the control system capability requirements (CR) mapped from ISA-62443-3-3 Table 1 for the achieved security level, the test evidence (functional testing, documentation review), and the gap closure for any CR shortfalls.",
    legacy: "ISA-62443 SL-A assessments in assessment reports — no binding from the achieved SL claim to the specific CR evidence that supports it." },
  { step: 4, label: "IACS Compliance Filing", sub: "ISA-62443 / NERC CIP compliance record", receipt: "COMPLIANCE-CR", color: T,
    icon: <CheckCircle2 className="w-5 h-5" />,
    detail: "COMPLIANCE-CR maps the loop to the applicable ISA-62443-3-3 security level claim, the relevant NERC CIP requirement (for electric utilities), and the IEC 61511 cybersecurity lifecycle requirement (§8.2.4). A single receipt links the instrument to its regulatory compliance state.",
    legacy: "IACS compliance documented in a system security plan — a Word document with a compliance matrix and no binding to the instrument-level evidence." },
];

const LOOPS = [
  { tag: "FT-2201", desc: "Reactor Feed Flow Transmitter",   zone: "Safety Zone 2", sl: "SL 2", fw: "3.14.2", drift: "None", receipt: "EVD-CR", color: LIME, status: "SL-A VERIFIED" },
  { tag: "PT-2213", desc: "RHR Pump Suction Pressure",       zone: "Safety Zone 2", sl: "SL 2", fw: "3.11.0", drift: "FW OUTDATED", receipt: "DFT-CR", color: CORAL, status: "DRIFT DETECTED" },
  { tag: "TT-3301", desc: "Feed Drum Temperature Element",   zone: "OT Zone 3",     sl: "SL 1", fw: "2.8.5",  drift: "None", receipt: "EVD-CR", color: LIME, status: "SL-A VERIFIED" },
  { tag: "LT-2401", desc: "Separator Level Transmitter",     zone: "OT Zone 3",     sl: "SL 1", fw: "2.8.5",  drift: "None", receipt: "EVD-CR", color: LIME, status: "SL-A VERIFIED" },
];

const GAPS = [
  { icon: <Lock className="w-5 h-5" />, color: CORAL, gap: "Loop datasheets and zone models are separate documents with no binding",
    detail: "An instrument loop is described in a loop datasheet (signal type, range, calibration) and in a zone/conduit diagram (which security zone it belongs to). These are maintained separately with no cryptographic binding. CFG-CR unifies both into a single receipt." },
  { icon: <Cpu className="w-5 h-5" />, color: AMBER, gap: "HART device firmware versions drift after commissioning",
    detail: "HART-enabled field instruments are configured during commissioning. Over the plant lifetime, firmware updates, recalibrations, and process adjustments change the device configuration — with no systematic detection against the commissioned baseline. DFT-CR makes every drift a detectable receipt event." },
  { icon: <RefreshCw className="w-5 h-5" />, color: BLUE, gap: "SL-A claims are not bound to the CR evidence that proves them",
    detail: "An ISA-62443-3-3 SL-A claim for a zone states 'SL 2 achieved.' The 50+ capability requirements that prove SL 2 are in an assessment table in a document. If the zone configuration changes, the SL-A claim may be stale — but there is no binding to detect this. EVD-CR requires explicit CR evidence for each claimed SL." },
  { icon: <Network className="w-5 h-5" />, color: CYAN, gap: "Conduit and zone boundary changes are not tracked against the SL baseline",
    detail: "Adding a new field device to a zone or changing a conduit boundary changes the zone's security properties. Today this is tracked in the zone diagram revision history — not bound to the SL-A claim that was valid for the prior zone definition." },
  { icon: <Activity className="w-5 h-5" />, color: LIME, gap: "NERC CIP asset inventory has no binding to instrument-level loop data",
    detail: "For electric utilities, NERC CIP requires an inventory of cyber assets within the Electronic Security Perimeter. That inventory references systems and subsystems — not individual instrument loops. GP's loop-level receipts make the NERC CIP inventory derivable from the instrument database." },
  { icon: <ShieldCheck className="w-5 h-5" />, color: T, gap: "ISA-62443 assessors cannot independently verify the as-built zone configuration",
    detail: "A third-party ISA-62443 assessor reviewing a facility's SL-A claim must accept the zone diagram and system security plan at face value. GP's offline bundle lets any assessor verify the full loop-to-zone-to-SL chain with no network access." },
];

const REGS = [
  { code: "ISA/IEC 62443-3-3", title: "System Security Requirements & SL",     gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "ISA/IEC 62443-3-2", title: "Security Risk Assessment (zone/conduit)", gp: "CFG-CR" },
  { code: "IEC 61511-1 §8.2.4", title: "Cybersecurity lifecycle for SIS",       gp: "CFG-CR + DFT-CR" },
  { code: "NERC CIP-005",       title: "Electronic Security Perimeters",        gp: "CFG-CR + COMPLIANCE-CR" },
  { code: "NERC CIP-007",       title: "Systems Security Management",           gp: "DFT-CR + COMPLIANCE-CR" },
  { code: "IEC 62351-8",        title: "Role-based access control (RBAC)",      gp: "CFG-CR (DMZ-CR + IAM-CR)" },
];

export default function Isa62443LoopChain() {
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 20% 55%, ${CYAN}18, transparent 55%), radial-gradient(ellipse at 77% 28%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="ISA/IEC 62443-3-3" color="border-cyan-500/40 text-cyan-300" />
              <Badge label="IEC 61511 §8.2.4" color="border-blue-500/40 text-blue-300" />
              <Badge label="NERC CIP" color="border-amber-500/40 text-amber-300" />
              <Badge label="LOOP-LEVEL RECEIPTS" color="border-teal-500/40 text-teal-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              ISA-62443 Loop Security Chain
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                Every Instrument Loop Bound to Its Security Level Claim
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              ISA/IEC 62443-3-3 defines Security Levels for zones and conduits in industrial automation and control systems. Today those SL claims are in Word documents with no binding to the instrument-level loop data, firmware versions, or capability requirement evidence that justifies them. Guardian Posse issues a receipt chain at every loop — from zone assignment through SL-A verification to NERC CIP compliance filing.
            </p>
            <div className="flex flex-wrap gap-3">
              <a href="/ot-compliance-l2" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Shield className="w-4 h-4" /> OT Compliance L2
              </a>
              <a href="/alarm-management-chain" className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Alarm Management Chain <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-12 pb-20">

        <section>
          <SectionTitle icon={<Layers className="w-5 h-5" />} title="Loop Security Chain — Four Receipt Types" sub="From loop datasheet to ISA-62443 SL-A compliance. Each receipt bound to the instrument." />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${CYAN}60, ${AMBER}60, ${BLUE}60, ${T}60)` }} />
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
          <SectionTitle icon={<ClipboardList className="w-5 h-5" />} title="Loop Register — Receipt-Bound SL Claims" sub="Four representative loops. Click to expand receipt details." />
          <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
            <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
              <span className="text-xs font-mono text-slate-400">Unit 22 · IACS Zone Assessment · ISA-62443-3-3 Rev.2</span>
              <Badge label="4 LOOPS · EVD-CR / DFT-CR" color="border-cyan-500/40 text-cyan-400" />
            </div>
            {LOOPS.map((r, i) => (
              <div key={i} className="border-b border-white/5 px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
                onClick={() => setExpandedRow(expandedRow === i ? null : i)}>
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="text-xs font-mono font-bold w-16 flex-shrink-0" style={{ color: CYAN }}>{r.tag}</span>
                  <span className="text-xs text-slate-300 hidden md:block w-44 truncate flex-shrink-0">{r.desc}</span>
                  <Badge label={r.zone} color="border-slate-600 text-slate-400" />
                  <Badge label={r.sl} color="border-blue-500/30 text-blue-300" />
                  <Badge label={r.status} color={r.color === LIME ? "border-green-500/30 text-green-400" : "border-red-500/30 text-red-400"} />
                  <span className="ml-auto">{expandedRow === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}</span>
                </div>
                <AnimatePresence>
                  {expandedRow === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                      className="overflow-hidden mt-2 ml-5">
                      <div className="flex flex-wrap gap-3 text-[13px] font-mono">
                        <span className="text-slate-500">firmware: <span className={r.drift !== "None" ? "text-red-400" : "text-slate-300"}>{r.fw}</span></span>
                        <span className="text-slate-500">drift: <span className={r.drift !== "None" ? "text-amber-400" : "text-slate-300"}>{r.drift}</span></span>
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
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six IACS Security Chain Gaps" />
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
                    <td className="px-4 py-3 font-mono text-xs text-cyan-300 whitespace-nowrap">{r.code}</td>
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
              { id: "FAM-IT", gp: "GP-#234–#237", name: "IT/OT Bridge Evidence", color: CYAN,
                receipts: ["DMZ-CR","IAM-CR","DXF-CR","RAS-CR"],
                desc: "DMZ-CR covers zone/conduit boundary receipts; IAM-CR covers role-based access to the IACS. Directly applicable to ISA-62443-3-3 zone/conduit model." },
              { id: "FAM-CM", gp: "GP-#226–#229", name: "Configuration Management Evidence", color: AMBER,
                receipts: ["CFG-CR","CHG-CR","DFT-CR","CAB-CR"],
                desc: "CFG-CR anchors the loop baseline; DFT-CR detects firmware/configuration drift; CHG-CR binds authorized configuration changes." },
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
              <h3 className="text-xl font-bold text-white mb-2">Loop-level receipts for every SL claim in your IACS.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">GP wraps the AutoSpec and guardian-qs loop datasheet workflow — every instrument is a receipt node, every firmware version is a drift detection anchor, every SL-A claim is bound to the CR evidence that proves it.</p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/ot-compliance-l2" className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90" style={{ background: T, color: NAVY }}>
                <Network className="w-4 h-4" /> OT Compliance L2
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
