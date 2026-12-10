/**
 * RadconFieldReceipts.tsx — Guardian Posse for Radiological Field Survey Documentation
 *
 * Shows how VeriGate CRTA receipts replace the paper-traveler workflow for
 * radiological survey documentation — field reading → CRTA receipt →
 * MARSSIM-aligned data package → NRC/DOE-auditable closure.
 *
 * Regulatory anchors: 10 CFR 20, DOE-STD-1086, MARSSIM, NRC RG 1.86.
 * Patent families: FAM-DA (GP-#238–#241) + FAM-IT (GP-#234–#237).
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  RadioTower, ClipboardList, FileCheck, Archive, ShieldCheck,
  AlertCircle, ChevronDown, ChevronUp, ArrowRight, BookOpen,
  Layers, Lock, ExternalLink, Zap, Activity, RefreshCw,
  Cpu, CheckCircle2, Eye, Fingerprint,
} from "lucide-react";

const T       = "#00c8a0";
const AMBER   = "#F59E0B";
const LIME    = "#84cc16";
const CORAL   = "#FF6B6B";
const BLUE    = "#60a5fa";
const NAVY    = "#06182B";

function Badge({ label, color = "border-teal-500/40 text-teal-300" }: { label: string; color?: string }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-[13px] font-mono font-bold tracking-wider border ${color}`}>
      {label}
    </span>
  );
}

function SectionTitle({ icon, title, sub }: { icon: React.ReactNode; title: string; sub?: string }) {
  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 mb-1">
        <div className="p-1.5 rounded-lg flex-shrink-0" style={{ background: `${T}15`, color: T }}>{icon}</div>
        <h2 className="text-lg font-bold text-white">{title}</h2>
      </div>
      {sub && <p className="text-sm text-slate-400 ml-12">{sub}</p>}
    </div>
  );
}

function Accordion({ title, icon, children, defaultOpen = false }: {
  title: string; icon: React.ReactNode; children: React.ReactNode; defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="rounded-xl border border-white/10 overflow-hidden">
      <button onClick={() => setOpen(!open)}
        className="w-full flex items-center justify-between px-5 py-4 text-left hover:bg-white/4 transition-colors">
        <div className="flex items-center gap-3">
          <div className="p-1.5 rounded-lg" style={{ background: `${T}15`, color: T }}>{icon}</div>
          <span className="text-sm font-semibold text-white">{title}</span>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
            className="overflow-hidden border-t border-white/10">
            <div className="px-5 py-4 space-y-3">{children}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

// ── Survey workflow ───────────────────────────────────────────────────────────

const WORKFLOW = [
  {
    step: 1, label: "Field Instrument Reading",
    sub: "Radiation survey instrument at measurement point",
    icon: <RadioTower className="w-5 h-5" />, color: AMBER,
    receipt: "—",
    detail: "Technician takes a measurement at a designated survey point — dose rate (mR/hr), smear activity (dpm/100 cm²), or air sample result. Today this is written in pencil on a paper traveler that can be lost, wet, or edited.",
    gap: "Paper traveler has no integrity binding. Readings can be transposed, lost, or changed between field and entry.",
  },
  {
    step: 2, label: "Digital Capture + Instrument ID",
    sub: "Tablet / ruggedized device captures reading + instrument serial",
    icon: <Cpu className="w-5 h-5" />, color: BLUE,
    receipt: "SIT-CR",
    detail: "SIT-CR (Site Survey Integrity) anchors: measurement value, units, instrument serial number + calibration certificate hash, GPS coordinates or location code, technician DID, and timestamp — at the moment of entry. No network required.",
    gap: "Manual entry into MARSSIM spreadsheets or legacy tools hours or days after the field reading — transcription errors undetectable.",
  },
  {
    step: 3, label: "Supervisor Review & Sign-Off",
    sub: "Technical supervisor validates reading vs. survey plan",
    icon: <Eye className="w-5 h-5" />, color: T,
    receipt: "REP-CR",
    detail: "REP-CR (Report Validation) chains to SIT-CR — the supervisor's sign-off is cryptographically bound to the exact reading they reviewed. If the reading is later changed, the REP-CR becomes invalid.",
    gap: "Supervisor signs a paper form or clicks 'approve' in a legacy system — no binding to the exact value reviewed.",
  },
  {
    step: 4, label: "MARSSIM Data Package Assembly",
    sub: "Survey unit records assembled per MARSSIM §5.5",
    icon: <Archive className="w-5 h-5" />, color: LIME,
    receipt: "SYN-CR",
    detail: "SYN-CR (Survey Synthesis) seals the full survey unit data package — all SIT-CR and REP-CR hashes, the survey plan reference, and the statistical summary (mean, max, DCGL comparison). A single root hash represents the entire survey unit.",
    gap: "MARSSIM data packages assembled manually in Excel or proprietary tools — no tamper-evident binding across the set of readings.",
  },
  {
    step: 5, label: "Final Status Survey Closure",
    sub: "NRC / DOE audit-ready closure evidence bundle",
    icon: <CheckCircle2 className="w-5 h-5" />, color: T,
    receipt: "WAN-CR → COMPLIANCE-CR",
    detail: "WAN-CR (Wide Area Network Survey seal) + COMPLIANCE-CR maps the survey closure to 10 CFR 20.1402 (unrestricted release) or 10 CFR 20.1403 (restricted release), NRC RG 1.86 Table II limits, and the site-specific RSR. The offline verifier bundle ships with the final survey report.",
    gap: "Survey closure is documented in a Word report with referenced Excel data — the regulator cannot independently verify the chain from individual readings to the release decision.",
  },
];

// ── Gaps ──────────────────────────────────────────────────────────────────────

const GAPS = [
  {
    icon: <ClipboardList className="w-5 h-5" />, color: AMBER,
    gap: "Paper travelers are the root of every survey audit failure",
    detail: "NRC inspection teams routinely cite CAP items for paper traveler discrepancies — faded ink, transposed values, missing signatures. GP's SIT-CR eliminates the paper traveler: the reading is anchored in tamper-evident form at the moment the technician enters it.",
  },
  {
    icon: <Activity className="w-5 h-5" />, color: CORAL,
    gap: "Calibration certificate traceability is manual",
    detail: "Survey instruments must be calibrated on a known schedule. Verifying that a specific reading was taken with a currently-calibrated instrument requires matching a serial number in a spreadsheet to a calibration log. SIT-CR hashes the calibration certificate into every reading — the instrument's calibration status at measurement time is a fact of the receipt.",
  },
  {
    icon: <RefreshCw className="w-5 h-5" />, color: BLUE,
    gap: "MARSSIM data packages are assemblies of spreadsheets",
    detail: "A final status survey for a single survey unit can require hundreds of individual readings assembled into an Excel workbook or a proprietary FSS software package. No integrity chain across the set — a single changed cell is undetectable without re-doing the full statistical analysis. SYN-CR seals the full survey unit dataset as a single Merkle root.",
  },
  {
    icon: <FileCheck className="w-5 h-5" />, color: LIME,
    gap: "No link from readings to the release criterion at decision time",
    detail: "The release decision compares the survey mean to the DCGL. That comparison is made in Excel, documented in a Word report, and signed. There is no cryptographic binding between the individual readings, the statistical calculation, and the regulatory limit cited. COMPLIANCE-CR closes this — the release criterion is a fact of the closure receipt.",
  },
  {
    icon: <Lock className="w-5 h-5" />, color: T,
    gap: "Offline verification is impossible with today's tools",
    detail: "An NRC inspector visiting a D&D site cannot verify a final status survey independently without internet access to the licensee's servers. GP's offline verifier bundle lets any authorized person re-derive the full reading-to-release chain with no network — on a laptop, at the site, during the inspection.",
  },
  {
    icon: <Fingerprint className="w-5 h-5" />, color: AMBER,
    gap: "Technician identity is a signature on paper",
    detail: "The chain of custody for a radiological reading — who measured, who reviewed, who approved — is a sequence of wet signatures. DID-bound receipts in the GP chain make identity unforgeable and auditable without a personnel records query.",
  },
];

// ── Mock survey reading ───────────────────────────────────────────────────────

const MOCK_SURVEY_READINGS = [
  { id: "SP-A-047", value: "0.12 mR/hr", bg: "< DCGL",  receipt: "SIT-CR", hash: "3f8a2e1c…b72d", ts: "2026-07-17 09:14:22Z", inst: "RO-20 #A-4412 (cal 2026-06-01)", color: LIME },
  { id: "SP-A-048", value: "0.09 mR/hr", bg: "< DCGL",  receipt: "SIT-CR", hash: "7c4b1d90…e53a", ts: "2026-07-17 09:21:07Z", inst: "RO-20 #A-4412 (cal 2026-06-01)", color: LIME },
  { id: "SP-A-049", value: "0.31 mR/hr", bg: "ELEVATED", receipt: "SIT-CR", hash: "a1e9f047…2c8b", ts: "2026-07-17 09:28:44Z", inst: "RO-20 #A-4412 (cal 2026-06-01)", color: AMBER },
  { id: "SP-A-050", value: "0.11 mR/hr", bg: "< DCGL",  receipt: "SIT-CR", hash: "d5c2b813…7f94", ts: "2026-07-17 09:35:19Z", inst: "RO-20 #A-4412 (cal 2026-06-01)", color: LIME },
];

const MOCK_CHAIN_TAIL = [
  { label: "REP-CR",        hash: "8b3a4c12…9e01", ts: "2026-07-17 14:02:11Z", note: "Supervisor sign-off — 4 readings reviewed, SP-A-049 flagged for re-scan", color: T },
  { label: "SYN-CR",        hash: "c0d7e834…5a22", ts: "2026-07-17 14:04:03Z", note: "Survey unit SU-A-004 sealed — mean 0.14 mR/hr, max 0.31, DCGL 0.50", color: LIME },
  { label: "COMPLIANCE-CR", hash: "f1b9a207…3c48", ts: "2026-07-17 14:04:31Z", note: "Mapped: 10 CFR 20.1402 (unrestricted release) · NRC RG 1.86 Table II ✓", color: T },
];

function MockSurveyPackage() {
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  return (
    <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
      <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between flex-wrap gap-2">
        <span className="text-xs font-mono text-slate-400">Survey Unit SU-A-004 · Building 221 East Wing · MARSSIM Class 2</span>
        <div className="flex gap-2">
          <Badge label="4 READINGS" color="border-blue-500/40 text-blue-400" />
          <Badge label="CLOSED · UNRESTRICTED" color="border-green-500/40 text-green-400" />
        </div>
      </div>

      {/* Readings */}
      <div className="divide-y divide-white/5">
        {MOCK_SURVEY_READINGS.map((r) => (
          <div key={r.id}
            className="px-5 py-2.5 cursor-pointer hover:bg-white/2 transition-colors"
            onClick={() => setExpandedRow(expandedRow === r.id ? null : r.id)}>
            <div className="flex items-center gap-3 flex-wrap">
              <span className="text-[13px] font-mono text-slate-400 w-16 flex-shrink-0">{r.id}</span>
              <span className="text-xs font-mono font-bold" style={{ color: r.color }}>{r.value}</span>
              <Badge label={r.bg} color={r.color === LIME ? "border-green-500/30 text-green-400" : "border-amber-500/30 text-amber-400"} />
              <span className="text-[13px] font-mono text-slate-600 hidden sm:block">{r.hash}</span>
              <Badge label={r.receipt} color="border-teal-500/30 text-teal-500" />
              <span className="ml-auto flex-shrink-0">
                {expandedRow === r.id ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}
              </span>
            </div>
            <AnimatePresence>
              {expandedRow === r.id && (
                <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                  className="overflow-hidden mt-2 ml-20">
                  <div className="flex flex-wrap gap-3 text-[13px] font-mono text-slate-500">
                    <span>hash: <span className="text-slate-300">{r.hash}</span></span>
                    <span>ts: <span className="text-slate-300">{r.ts}</span></span>
                    <span>instrument: <span className="text-slate-300">{r.inst}</span></span>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        ))}
      </div>

      {/* Chain tail */}
      <div className="border-t border-white/8 divide-y divide-white/5">
        {MOCK_CHAIN_TAIL.map((r) => (
          <div key={r.label} className="px-5 py-2.5 flex items-center gap-3 flex-wrap">
            <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: r.color }} />
            <span className="text-xs font-mono font-bold flex-shrink-0 w-28" style={{ color: r.color }}>{r.label}</span>
            <span className="text-[13px] font-mono text-slate-500 flex-shrink-0 hidden sm:block">{r.hash}</span>
            <span className="text-[13px] text-slate-400 truncate">{r.note}</span>
          </div>
        ))}
      </div>
      <div className="px-5 py-2 border-t border-white/5">
        <p className="text-[13px] font-mono text-slate-600">Click readings to inspect · Chain root verifiable offline via /legal-verify/verifier-hashes</p>
      </div>
    </div>
  );
}

// ── Comparison ────────────────────────────────────────────────────────────────

const COMPARE = [
  { label: "Field reading capture",      before: "Paper traveler, pencil",              after: "SIT-CR at point of measurement" },
  { label: "Instrument traceability",    before: "Serial number written by hand",        after: "Cal certificate hash in SIT-CR" },
  { label: "Supervisor review binding",  before: "Wet signature on paper form",          after: "REP-CR chains to exact reading reviewed" },
  { label: "Survey unit dataset",        before: "Excel workbook, no integrity chain",   after: "SYN-CR Merkle root over all readings" },
  { label: "Release decision link",      before: "Word doc reference to Excel",          after: "COMPLIANCE-CR maps to 10 CFR 20.1402" },
  { label: "Inspector verification",     before: "Requires licensee server access",      after: "Offline verifier bundle — no network" },
];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function RadconFieldReceipts() {
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 25% 60%, ${AMBER}18, transparent 55%), radial-gradient(ellipse at 80% 25%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="10 CFR 20" color="border-amber-500/40 text-amber-300" />
              <Badge label="MARSSIM" color="border-lime-500/40 text-lime-300" />
              <Badge label="DOE-STD-1086" color="border-amber-500/30 text-amber-400" />
              <Badge label="NRC RG 1.86" color="border-teal-500/40 text-teal-300" />
              <Badge label="OFFLINE VERIFIABLE" color="border-blue-500/40 text-blue-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Radiological Field Survey Receipts
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                CRTA Receipts from Instrument Reading to Release Authorization
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Every nuclear D&D final status survey today runs on paper travelers, Excel workbooks, and Word reports — with no cryptographic chain from the field instrument to the release decision. NRC inspectors audit on faith. Guardian Posse puts a tamper-evident receipt on every reading, every review, and every closure — and ships it in an offline-verifiable bundle the inspector can verify with a laptop and no network.
            </p>
            <div className="flex flex-wrap gap-3 mb-8">
              {[
                { icon: <RadioTower className="w-4 h-4" />,   text: "Field Readings" },
                { icon: <Fingerprint className="w-4 h-4" />,  text: "Instrument Traceability" },
                { icon: <ClipboardList className="w-4 h-4" />,text: "MARSSIM Packages" },
                { icon: <ShieldCheck className="w-4 h-4" />,  text: "Release Authorization" },
                { icon: <Lock className="w-4 h-4" />,         text: "NRC Inspection-Ready" },
              ].map(({ icon, text }) => (
                <div key={text}
                  className="flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-mono border"
                  style={{ background: `${T}10`, borderColor: `${T}30`, color: T }}>
                  {icon}{text}
                </div>
              ))}
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="/verigate-pi-testbed"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" />
                VeriGate Overview
              </a>
              <a href="/marssim-calculator"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                MARSSIM Calculator <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-12 pb-20">

        {/* ── Survey workflow ────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<Layers className="w-5 h-5" />}
            title="Survey Workflow — Receipt at Every Step"
            sub="Five steps from field instrument to release authorization. Each issues a CRTA receipt. No paper traveler required."
          />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${AMBER}60, ${BLUE}60, ${T}60, ${LIME}60, ${T}60)` }} />
            <div className="space-y-4">
              {WORKFLOW.map((s, i) => (
                <motion.div key={i} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.07 }}
                  className="flex gap-5 items-start">
                  <div className="w-14 h-14 rounded-xl flex items-center justify-center flex-shrink-0 border-2 relative z-10"
                    style={{ borderColor: `${s.color}50`, background: `${s.color}12`, color: s.color }}>
                    {s.icon}
                  </div>
                  <div className="flex-1 p-4 rounded-xl border border-white/8 bg-white/2 min-w-0">
                    <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
                      <div>
                        <span className="text-sm font-bold text-white">{s.step}. {s.label}</span>
                        <span className="text-xs text-slate-500 ml-2">{s.sub}</span>
                      </div>
                      <Badge label={s.receipt} color={s.receipt === "—" ? "border-slate-600 text-slate-500" : "border-teal-500/30 text-teal-400"} />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed mb-1">{s.detail}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <span className="text-slate-500">Today: </span>{s.gap}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Mock survey ─────────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<ClipboardList className="w-5 h-5" />}
            title="Live Survey Package — Building 221 East Wing"
            sub="A MARSSIM Class 2 survey rendered as a GP CRTA chain. Click readings to inspect fields."
          />
          <MockSurveyPackage />
        </section>

        {/* ── Before/After ────────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<RefreshCw className="w-5 h-5" />}
            title="Before & After — Six Points in the Survey Chain"
          />
          <div className="rounded-xl border border-white/10 overflow-hidden">
            <div className="grid grid-cols-3 border-b border-white/10" style={{ background: "#040f1c" }}>
              <div className="px-4 py-3 text-xs font-mono text-slate-500 font-bold">STEP</div>
              <div className="px-4 py-3 text-xs font-mono text-coral-400 font-bold" style={{ color: CORAL }}>TODAY (paper / legacy)</div>
              <div className="px-4 py-3 text-xs font-mono font-bold" style={{ color: T }}>WITH GP RECEIPTS</div>
            </div>
            <div className="divide-y divide-white/5">
              {COMPARE.map((row, i) => (
                <div key={i} className="grid grid-cols-3 hover:bg-white/2 transition-colors">
                  <div className="px-4 py-3 text-xs text-slate-400 font-semibold flex items-center">{row.label}</div>
                  <div className="px-4 py-3 text-xs text-slate-500 flex items-center">{row.before}</div>
                  <div className="px-4 py-3 text-xs flex items-center" style={{ color: T }}>{row.after}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Gaps ───────────────────────────────────────────────────── */}
        <section>
          <SectionTitle icon={<AlertCircle className="w-5 h-5" />} title="Six Gaps the NRC Already Cites" />
          <div className="grid md:grid-cols-2 gap-4">
            {GAPS.map((g, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.06 }}
                className="rounded-xl border overflow-hidden cursor-pointer"
                style={{ borderColor: expandedGap === i ? `${g.color}50` : "rgba(255,255,255,0.08)" }}
                onClick={() => setExpandedGap(expandedGap === i ? null : i)}>
                <div className="p-4 flex items-start gap-3">
                  <div className="p-2 rounded-lg flex-shrink-0 mt-0.5" style={{ background: `${g.color}15`, color: g.color }}>
                    {g.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-white">{g.gap}</span>
                      {expandedGap === i
                        ? <ChevronUp className="w-4 h-4 text-slate-400 flex-shrink-0" />
                        : <ChevronDown className="w-4 h-4 text-slate-400 flex-shrink-0" />}
                    </div>
                  </div>
                </div>
                <AnimatePresence>
                  {expandedGap === i && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.2 }}
                      className="overflow-hidden border-t px-4 py-3"
                      style={{ borderColor: `${g.color}25`, background: `${g.color}08` }}>
                      <p className="text-xs text-slate-300 leading-relaxed">{g.detail}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        </section>

        {/* ── Patent families ────────────────────────────────────────── */}
        <section>
          <SectionTitle icon={<Zap className="w-5 h-5" />} title="Patent Families" />
          <div className="grid sm:grid-cols-2 gap-4">
            {[
              {
                id: "FAM-DA", name: "Distributed Architecture Evidence", gp: "GP-#238–#241",
                receipts: ["WAN-CR", "SIT-CR", "REP-CR", "SYN-CR"],
                desc: "Site-level survey data chain — SIT-CR covers field readings, SYN-CR covers the survey unit data package. Directly applicable to MARSSIM final status surveys.",
                color: LIME,
              },
              {
                id: "FAM-IT", name: "IT/OT Bridge Evidence", gp: "GP-#234–#237",
                receipts: ["DMZ-CR", "IAM-CR", "DXF-CR", "RAS-CR"],
                desc: "Identity and remote-access receipts — DID-bound technician and supervisor identity for field survey custody chain.",
                color: BLUE,
              },
            ].map((f) => (
              <div key={f.id} className="p-4 rounded-xl border flex flex-col gap-3"
                style={{ borderColor: `${f.color}30`, background: `${f.color}08` }}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold" style={{ color: f.color }}>{f.id}</span>
                  <Badge label={f.gp} color="border-slate-600 text-slate-500" />
                </div>
                <div className="text-sm font-bold text-white">{f.name}</div>
                <p className="text-xs text-slate-400 leading-relaxed flex-1">{f.desc}</p>
                <div className="flex flex-wrap gap-1 mt-auto">
                  {f.receipts.map(r => (
                    <span key={r} className="text-[13px] font-mono px-1.5 py-0.5 rounded border border-white/10 text-slate-500">{r}</span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* ── FAQs ───────────────────────────────────────────────────── */}
        <section>
          <SectionTitle icon={<BookOpen className="w-5 h-5" />} title="Common Questions" />
          <div className="space-y-3">
            <Accordion title="Does the technician need a smartphone or internet access in the field?" icon={<RadioTower className="w-4 h-4" />} defaultOpen>
              <p className="text-sm text-slate-400 leading-relaxed">
                No. The GP field SDK runs on any ruggedized Android tablet or a purpose-built RadCon field device — <strong className="text-white">fully offline</strong>. Receipts are generated locally using the NUCLEUS SDK (no heap, no network call). They are queued locally and sync to the site server when the technician returns to the monitoring area. The reading timestamp in the receipt is the field timestamp, not the sync timestamp.
              </p>
            </Accordion>
            <Accordion title="How does this integrate with existing FSS software (ARCVIEW, WinCAP, etc.)?" icon={<Cpu className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                The GP receipt layer sits alongside FSS software as an <strong className="text-white">export trigger</strong> — when a reading is confirmed in the FSS tool, a SIT-CR is issued against the exact record. No modification to the FSS software is required. For legacy tools with no API, a lightweight middleware agent monitors the FSS database and issues receipts on confirmed writes.
              </p>
            </Accordion>
            <Accordion title="What does an NRC inspector actually see during an inspection?" icon={<Eye className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                The licensee provides the offline verifier bundle (a single HTML file with an embedded Wasm module) and the survey data package containing all receipt hashes. The inspector opens the bundle on their laptop, pastes in the SYN-CR root hash from the survey report cover page, and the bundle re-derives the full chain — verifying that every reading, every review, and the closure mapping to 10 CFR 20.1402 are intact. No licensee server access required.
              </p>
            </Accordion>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────────────── */}
        <section>
          <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border"
            style={{ borderColor: `${T}30`, background: `${T}08` }}>
            <div>
              <h3 className="text-xl font-bold text-white mb-2">Replace the paper traveler — permanently.</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
                GP's field SDK issues a SIT-CR at the moment the technician enters a reading. By the time the inspector arrives, the chain from every field instrument to every release decision is offline-verifiable with no network access.
              </p>
            </div>
            <div className="flex flex-col sm:flex-row gap-3 flex-shrink-0">
              <a href="/verigate-pi-testbed"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-opacity hover:opacity-90"
                style={{ background: T, color: NAVY }}>
                <ShieldCheck className="w-4 h-4" />
                VeriGate Overview
              </a>
              <a href="/contact"
                className="flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Talk to Engineering <ExternalLink className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

      </div>
    </div>
  );
}
