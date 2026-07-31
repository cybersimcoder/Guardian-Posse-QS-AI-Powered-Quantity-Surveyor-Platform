/**
 * NuclearCap.tsx — Guardian Posse for Nuclear Corrective Action Programs
 *
 * Shows how VeriGate CRTA receipts apply to CAP problem reports, cause
 * analysis, corrective actions, and closure evidence — replacing the
 * paper-audited legacy workflow (PASSPORT, SmartSolve, etc.).
 *
 * Regulatory anchors: 10 CFR 50 App B, DOE Order 414.1, NQA-1-2009, ISO 9001.
 * Patent families: FAM-CM (GP-#226–#229) + FAM-IR (GP-#230–#233).
 */

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileWarning, Search, Wrench, CheckCircle2, Archive,
  ShieldCheck, AlertCircle, ChevronDown, ChevronUp,
  ArrowRight, BookOpen, Layers, Lock, ExternalLink, Zap,
  ClipboardList, Activity, RefreshCw,
} from "lucide-react";

const T      = "#00c8a0";
const AMBER  = "#F59E0B";
const CORAL  = "#FF6B6B";
const GREEN  = "#34d399";
const BLUE   = "#60a5fa";
const NAVY   = "#06182B";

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

// ── CAP lifecycle ─────────────────────────────────────────────────────────────

const LIFECYCLE = [
  {
    step: 1, label: "Problem Identification",
    sub: "CR / Problem Report initiated",
    icon: <FileWarning className="w-5 h-5" />,
    color: CORAL,
    receipt: "INC-CR",
    detail: "A condition adverse to quality (CAQ) is identified and logged. INC-CR anchors the originator DID, timestamp, and a SHA-256 of the problem statement — making the report tamper-evident from the moment it is filed.",
    legacy: "Paper or web form with no integrity binding — can be silently edited after the fact.",
  },
  {
    step: 2, label: "Significance Evaluation",
    sub: "Significance Category (SC-1 / SC-2 / SC-3)",
    icon: <Search className="w-5 h-5" />,
    color: AMBER,
    receipt: "CTN-CR",
    detail: "The evaluator assigns a significance category. CTN-CR binds the evaluation outcome, evaluator DID, and the input CR root — any back-dated re-categorization is detectable.",
    legacy: "Significance decisions stored as free-text fields; no binding to the original problem statement.",
  },
  {
    step: 3, label: "Cause Analysis",
    sub: "RCA / ARCA / ACE",
    icon: <Activity className="w-5 h-5" />,
    color: AMBER,
    receipt: "RCA-CR",
    detail: "Root cause analysis (or apparent cause for SC-3). RCA-CR chains to CTN-CR — the analysis is cryptographically bound to the problem it is analyzing. Cause codes and contributing factors are hashed into the receipt.",
    legacy: "Cause analysis lives in a separate form; the chain to the original CR is referential (a number in a field), not cryptographic.",
  },
  {
    step: 4, label: "Corrective Action Assignment",
    sub: "CAP Actions / CAs / PAs",
    icon: <Wrench className="w-5 h-5" />,
    color: BLUE,
    receipt: "CAB-CR",
    detail: "Corrective actions are assigned to owners with due dates. CAB-CR records the action text, assignee DID, and due date — schedule slips and re-assignments are auditable without querying a separate change log.",
    legacy: "Action assignments tracked in the same CAP database with no external integrity anchor; due-date changes leave no audit trail.",
  },
  {
    step: 5, label: "Verification & Closure",
    sub: "Effectiveness Review + Closure Evidence",
    icon: <CheckCircle2 className="w-5 h-5" />,
    color: GREEN,
    receipt: "EVD-CR → COMPLIANCE-CR",
    detail: "Closure evidence (work orders, test results, reinspection) is attached. EVD-CR seals the evidence bundle; COMPLIANCE-CR maps the closed CAP to 10 CFR 50 App B criteria, DOE Order 414.1 requirements, and any applicable NQA-1 attributes. The chain is self-verifying offline.",
    legacy: "Closure documented by a supervisor clicking 'close' in the CAP tool — no verifiable link from the evidence to the regulatory requirement.",
  },
];

// ── Gaps ─────────────────────────────────────────────────────────────────────

const GAPS = [
  {
    icon: <Lock className="w-5 h-5" />, color: CORAL,
    gap: "No integrity binding on problem reports",
    detail: "A CAP entry filed at 9 AM can be edited at 3 PM with no audit trail beyond a database timestamp — which the CAP system admin can adjust. GP's INC-CR anchors every character of the original report at submission time.",
  },
  {
    icon: <RefreshCw className="w-5 h-5" />, color: AMBER,
    gap: "Significance decisions are not chained to the CR",
    detail: "The link from a Problem Report to its significance category is a foreign-key reference — not a cryptographic binding. A backdated SC-3 → SC-1 re-categorization is possible and common. CTN-CR closes this gap.",
  },
  {
    icon: <Activity className="w-5 h-5" />, color: AMBER,
    gap: "Cause analysis is not bound to the problem it analyzes",
    detail: "An RCA can be written, finalized, and later swapped for a different one — the original CR doesn't change. RCA-CR chains the analysis to the exact problem statement hash, making substitution detectable.",
  },
  {
    icon: <ClipboardList className="w-5 h-5" />, color: BLUE,
    gap: "Closure evidence is asserted, not proven",
    detail: "A supervisor clicks 'Verified Effective' with a text note. No document is bound to the closure. NRC and DOE inspectors must take the database record at face value. EVD-CR + COMPLIANCE-CR package and seal the actual evidence.",
  },
  {
    icon: <Archive className="w-5 h-5" />, color: GREEN,
    gap: "No offline-verifiable audit package",
    detail: "An NRC inspector with a laptop and no network access cannot independently verify a CAP chain. GP's offline verifier bundle (single HTML file + Wasm) lets any auditor re-derive the full chain without cloud access.",
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />, color: T,
    gap: "No regulatory mapping at the record level",
    detail: "Mapping CAP records to 10 CFR 50 App B criteria or NQA-1 attributes is done manually by the licensing team during inspection prep. COMPLIANCE-CR embeds the mapping in each closure receipt — inspection prep becomes a report, not a project.",
  },
];

// ── Patent families ───────────────────────────────────────────────────────────

const FAMILIES = [
  {
    id: "FAM-CM", name: "Configuration Management Evidence", gp: "GP-#226–#229",
    receipts: ["CFG-CR", "CHG-CR", "DFT-CR", "CAB-CR"],
    desc: "Change control and configuration baseline — CAB-CR directly covers corrective action assignments and due-date change evidence.",
    color: BLUE,
  },
  {
    id: "FAM-IR", name: "Incident Response Evidence", gp: "GP-#230–#233",
    receipts: ["INC-CR", "CTN-CR", "EVD-CR", "RCA-CR"],
    desc: "Full incident-to-closure chain — INC-CR through RCA-CR maps directly to the CAP problem report → cause analysis → closure workflow.",
    color: CORAL,
  },
  {
    id: "FAM-IT", name: "IT/OT Bridge Evidence", gp: "GP-#234–#237",
    receipts: ["DMZ-CR", "IAM-CR", "DXF-CR", "RAS-CR"],
    desc: "Identity and access management receipts — who opened, modified, or closed each CAP record, with cryptographic binding.",
    color: AMBER,
  },
];

const REGS = [
  { code: "10 CFR 50 Appendix B", title: "Quality Assurance Criteria",     gp: "COMPLIANCE-CR" },
  { code: "DOE Order 414.1D",      title: "Quality Assurance",              gp: "COMPLIANCE-CR" },
  { code: "NQA-1-2009",            title: "Nuclear Quality Assurance",      gp: "EVD-CR + COMPLIANCE-CR" },
  { code: "10 CFR 50.9",           title: "Accuracy of Submitted Info",     gp: "INC-CR + CTN-CR" },
  { code: "ISO 9001:2015 §10.2",   title: "Nonconformity / Corrective Action", gp: "RCA-CR + CAB-CR" },
  { code: "ASME NQA-1 §200",       title: "Corrective Action",              gp: "Full chain INC→COMPLIANCE" },
];

// ── Mock CAP receipt ──────────────────────────────────────────────────────────

const MOCK_CHAIN = [
  { label: "INC-CR",        hash: "a3f92e1b…c88d",   ts: "2026-07-17 08:14:22Z", note: "CR-2026-04817 filed — pump seal leak, Unit 2 RHR" },
  { label: "CTN-CR",        hash: "7b44d903…1a52",   ts: "2026-07-17 10:31:09Z", note: "Significance: SC-2 (significant condition adverse to quality)" },
  { label: "RCA-CR",        hash: "c91e2f48…9d7b",   ts: "2026-07-18 14:55:44Z", note: "Root cause: inadequate PM frequency per EPRI TR-112812" },
  { label: "CAB-CR",        hash: "0f3a87cd…5e21",   ts: "2026-07-18 15:02:11Z", note: "CA-1 assigned: revise PM task to 18-month interval — J. Torres" },
  { label: "EVD-CR",        hash: "8d5c4a70…b3f6",   ts: "2026-09-04 11:17:33Z", note: "WO-20264891 completed; torque records + reinspection photos sealed" },
  { label: "COMPLIANCE-CR", hash: "f2e1b9a3…4c08",   ts: "2026-09-04 11:18:01Z", note: "Mapped: 10 CFR 50 App B Criterion XVI + NQA-1 §200 ✓ CLOSED" },
];

function MockReceipt() {
  const [expanded, setExpanded] = useState<number | null>(null);
  return (
    <div className="rounded-2xl border border-white/10 overflow-hidden" style={{ background: "#040f1c" }}>
      <div className="px-5 py-3 border-b border-white/8 flex items-center justify-between">
        <span className="text-xs font-mono text-slate-400">CR-2026-04817 · Unit 2 RHR Pump Seal · CRTA Chain</span>
        <Badge label="6 RECEIPTS · CLOSED" color="border-green-500/40 text-green-400" />
      </div>
      <div className="divide-y divide-white/5">
        {MOCK_CHAIN.map((r, i) => {
          const colors = [CORAL, AMBER, AMBER, BLUE, GREEN, T];
          const c = colors[i];
          return (
            <div key={i}
              className="px-5 py-3 cursor-pointer hover:bg-white/2 transition-colors"
              onClick={() => setExpanded(expanded === i ? null : i)}>
              <div className="flex items-center gap-3">
                <div className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: c }} />
                <span className="text-xs font-mono font-bold flex-shrink-0 w-28" style={{ color: c }}>{r.label}</span>
                <span className="text-[13px] font-mono text-slate-500 flex-shrink-0 hidden sm:block">{r.hash}</span>
                <span className="text-[13px] text-slate-400 truncate">{r.note}</span>
                <span className="ml-auto flex-shrink-0">
                  {expanded === i ? <ChevronUp className="w-3 h-3 text-slate-600" /> : <ChevronDown className="w-3 h-3 text-slate-600" />}
                </span>
              </div>
              <AnimatePresence>
                {expanded === i && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.15 }}
                    className="overflow-hidden mt-2 ml-5">
                    <div className="flex flex-wrap gap-3 text-[13px] font-mono">
                      <span className="text-slate-500">hash: <span className="text-slate-300">{r.hash}</span></span>
                      <span className="text-slate-500">ts: <span className="text-slate-300">{r.ts}</span></span>
                      <span className="text-slate-500">prevRoot: <span className="text-slate-300">{i === 0 ? "genesis" : MOCK_CHAIN[i-1].hash}</span></span>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </div>
      <div className="px-5 py-2 border-t border-white/5">
        <p className="text-[13px] font-mono text-slate-600">Click any row to inspect receipt fields · Air-gap verifiable via offline bundle</p>
      </div>
    </div>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────

export default function NuclearCap() {
  const [expandedGap, setExpandedGap] = useState<number | null>(null);

  return (
    <div className="min-h-screen text-white" style={{ background: NAVY }}>

      {/* ── Hero ──────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 opacity-20"
          style={{ backgroundImage: `radial-gradient(ellipse at 20% 50%, ${AMBER}18, transparent 55%), radial-gradient(ellipse at 75% 30%, ${T}15, transparent 50%)` }} />
        <div className="container mx-auto px-6 pt-32 pb-16">
          <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
            <div className="flex items-center gap-3 mb-4 flex-wrap">
              <Badge label="10 CFR 50 APP B" color="border-amber-500/40 text-amber-300" />
              <Badge label="DOE ORDER 414.1D" color="border-amber-500/30 text-amber-400" />
              <Badge label="NQA-1-2009" color="border-teal-500/40 text-teal-300" />
              <Badge label="OFFLINE VERIFIABLE" color="border-blue-500/40 text-blue-300" />
            </div>
            <h1 className="text-4xl md:text-5xl font-bold tracking-tight mb-4">
              Nuclear Corrective Action
              <span className="block text-xl md:text-2xl text-slate-400 font-normal mt-2">
                Tamper-Evident CRTA Receipts for Every CAP Record
              </span>
            </h1>
            <p className="text-slate-300 max-w-2xl text-base leading-relaxed mb-8">
              Every operating nuclear plant and DOE site runs a corrective action program generating tens of thousands of records per year. Today those records live in PASSPORT, SmartSolve, or spreadsheets — with no cryptographic integrity binding. An NRC inspector takes the database at face value. Guardian Posse closes that gap with a tamper-evident receipt chain that travels with every CR from initiation to closure.
            </p>
            <div className="flex flex-wrap gap-3 mb-8">
              {[
                { icon: <FileWarning className="w-4 h-4" />, text: "Problem Reports" },
                { icon: <Activity className="w-4 h-4" />,    text: "Root Cause Analysis" },
                { icon: <Wrench className="w-4 h-4" />,      text: "Corrective Actions" },
                { icon: <Archive className="w-4 h-4" />,     text: "Closure Evidence" },
                { icon: <ShieldCheck className="w-4 h-4" />, text: "NRC Inspection-Ready" },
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
              <a href="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold border border-white/20 text-white hover:bg-white/5 transition-colors">
                Talk to Engineering <ArrowRight className="w-4 h-4" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      <div className="container mx-auto px-6 space-y-12 pb-20">

        {/* ── CAP lifecycle ──────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<Layers className="w-5 h-5" />}
            title="CAP Lifecycle — Receipt Chain"
            sub="Five stages. Five receipt types. One unbroken cryptographic chain from problem identification to NRC-auditable closure."
          />
          <div className="relative">
            <div className="absolute left-7 top-8 bottom-8 w-0.5 hidden md:block"
              style={{ background: `linear-gradient(to bottom, ${CORAL}60, ${AMBER}60, ${AMBER}60, ${BLUE}60, ${GREEN}60)` }} />
            <div className="space-y-4">
              {LIFECYCLE.map((s, i) => (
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
                      <Badge label={s.receipt} color={`border-current text-current`} />
                    </div>
                    <p className="text-xs text-slate-400 leading-relaxed mb-1">{s.detail}</p>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <span className="text-slate-500">Legacy: </span>{s.legacy}
                    </p>
                  </div>
                </motion.div>
              ))}
            </div>
          </div>
        </section>

        {/* ── Mock receipt chain ──────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<ClipboardList className="w-5 h-5" />}
            title="Live Receipt Chain — Unit 2 RHR Pump Seal"
            sub="A real CAP workflow rendered as a GP CRTA chain. Click any receipt to inspect its fields."
          />
          <MockReceipt />
        </section>

        {/* ── Gaps ───────────────────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<AlertCircle className="w-5 h-5" />}
            title="Six Gaps in Every CAP System in Operation Today"
          />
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

        {/* ── Regulatory mapping ─────────────────────────────────────── */}
        <section>
          <SectionTitle
            icon={<BookOpen className="w-5 h-5" />}
            title="Regulatory Mapping — Receipt to Requirement"
            sub="Each COMPLIANCE-CR embeds this mapping — inspection prep becomes a report, not a project."
          />
          <div className="rounded-xl border border-white/10 overflow-hidden">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-white/10" style={{ background: `${T}08` }}>
                  <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Regulation</th>
                  <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">Title</th>
                  <th className="text-left px-4 py-3 text-xs font-mono text-teal-400 font-bold">GP Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {REGS.map((r) => (
                  <tr key={r.code} className="hover:bg-white/2 transition-colors">
                    <td className="px-4 py-3 font-mono text-xs text-amber-300 whitespace-nowrap">{r.code}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">{r.title}</td>
                    <td className="px-4 py-3">
                      <Badge label={r.gp} color="border-teal-500/30 text-teal-400" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* ── Patent families ────────────────────────────────────────── */}
        <section>
          <SectionTitle icon={<Zap className="w-5 h-5" />} title="Patent Families" />
          <div className="grid sm:grid-cols-3 gap-4">
            {FAMILIES.map((f) => (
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
          <SectionTitle icon={<Activity className="w-5 h-5" />} title="Common Questions" />
          <div className="space-y-3">
            <Accordion title="Does this replace the CAP software (PASSPORT, SmartSolve, etc.)?" icon={<Wrench className="w-4 h-4" />} defaultOpen>
              <p className="text-sm text-slate-400 leading-relaxed">
                No — GP runs alongside the existing CAP tool as an <strong className="text-white">integrity layer</strong>. The CAP software still manages workflow, notifications, and reporting. GP issues a CRTA receipt at each lifecycle transition and can publish an offline-verifiable evidence bundle for NRC inspection without modifying the CAP tool at all. Integration is via API or a lightweight export trigger.
              </p>
            </Accordion>
            <Accordion title="How does an NRC inspector verify the chain during an inspection?" icon={<ShieldCheck className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                The inspector downloads the offline verifier bundle from <code className="text-teal-300 text-xs font-mono">/legal-verify/verifier-hashes</code> before the inspection. On-site, with no network, they open the bundle HTML file in any browser. It re-derives the full CRTA chain for any CR, verifying that every receipt from INC-CR to COMPLIANCE-CR is intact and unmodified since issuance.
              </p>
            </Accordion>
            <Accordion title="What clearance / classification level does this require?" icon={<Lock className="w-4 h-4" />}>
              <p className="text-sm text-slate-400 leading-relaxed">
                None — CAP records for operating reactors are not classified. The GP receipt infrastructure runs in the facility's unclassified network zone. For DOE sites with classified programs, a separate air-gap deployment of the NUCLEUS SDK handles the classified CAP layer, generating receipts that never leave the enclave.
              </p>
            </Accordion>
          </div>
        </section>

        {/* ── CTA ────────────────────────────────────────────────────── */}
        <section>
          <div className="rounded-2xl p-8 flex flex-col md:flex-row items-center justify-between gap-6 border"
            style={{ borderColor: `${T}30`, background: `${T}08` }}>
            <div>
              <h3 className="text-xl font-bold text-white mb-2">Ready to make your next NRC inspection a report, not a project?</h3>
              <p className="text-sm text-slate-400 max-w-lg leading-relaxed">
                A GP integration issues CRTA receipts at every CAP lifecycle transition — no CAP tool replacement required. An NRC inspector with your offline bundle can verify the full chain with no network access.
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
