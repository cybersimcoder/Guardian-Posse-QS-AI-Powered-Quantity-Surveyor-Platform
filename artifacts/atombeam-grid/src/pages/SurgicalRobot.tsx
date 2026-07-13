// SurgicalRobot.tsx
// PCM × Persistent Cognitive Memory for Surgical Robots
// Procedure memory, OR calibration, and surgeon preference persistence
// FAM-SG innovations GP-#178–#183 (preparing)
// GP-DOC-SG-001 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, AlertTriangle } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 12 }, show: { opacity: 1, y: 0 } };

const TAG: Record<string, string> = {
  Built:    'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Proposed: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
};
function Seal({ label }: { label: string }) {
  return (
    <span className={`font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 border rounded-sm ${TAG[label] ?? 'border-border text-muted-foreground'}`}>
      {label}
    </span>
  );
}

// ── FAM-SG innovations ────────────────────────────────────────────────────────
const FAM_SG = [
  {
    id: 'GP-#178', code: 'PMC-CR', title: 'Procedure Memory Continuity Receipt',
    seal: 'Proposed',
    desc: 'Seals the full cognitive context of an in-progress surgical procedure — instrument states, tissue classification map, action sequence log, and recovery branch — into a tamper-evident receipt. If a power event occurs mid-procedure, the receipt enables byte-identical restore to the last stable state.',
    standards: ['IEC 62304 Class C', 'FDA 21 CFR 820', 'ISO 14971'],
    parentGp: 'Extends PMR-CR (GP-#162) with OR-procedure-domain envelope.',
    extension: 'PMC-CR is the surgical equivalent of PMR-CR. Designed; not yet built.',
  },
  {
    id: 'GP-#179', code: 'ORE-SR', title: 'OR Environment Receipt',
    seal: 'Proposed',
    desc: 'Receipts the full operative room configuration at procedure start: patient positioning, table tilt, arm positions, trocar placements, endoscope baseline calibration. This receipt is the "zero state" against which every subsequent instrument movement is measured and compared.',
    standards: ['IEC 60601-1', 'ISO 13485', 'IEC 62304'],
    parentGp: 'Extends SFC-CR (GP-#163) with OR-specific sensor envelope.',
    extension: 'ORE-SR is an OR-domain CRTA envelope. Designed; not yet built.',
  },
  {
    id: 'GP-#180', code: 'SPC-CR', title: 'Surgeon Preference Continuity Receipt',
    seal: 'Proposed',
    desc: 'Persists surgeon-specific motor preference profiles across device sessions: preferred instrument force range, habitual approach angles, workspace orientation, tremor-compensation parameters. These profiles accumulate over hundreds of procedures — losing them to a power event degrades robotic assistance quality.',
    standards: ['FDA 21 CFR Part 11', 'ISO 14971', 'ISO 42001 §8.3'],
    parentGp: 'Extends LMP-CR (GP-#170) to the surgical surgeon-profile domain.',
    extension: 'SPC-CR is a surgeon-profile persistence receipt. Designed; not yet built.',
  },
  {
    id: 'GP-#181', code: 'ITC-CR', title: 'Instrument Tracking Continuity Receipt',
    seal: 'Proposed',
    desc: 'Chains instrument tracking state across the full procedure lifecycle: initial count, insertion records, position receipts at each decision point, and final count before closure. Provides the tamper-evident instrument accountability record required by WHO Surgical Safety Checklist and Joint Commission standards.',
    standards: ['Joint Commission NPSG 07.03.01', 'WHO Surgical Safety Checklist', 'FDA 21 CFR 820'],
    parentGp: 'Novel surgical instrument chain construction. Designed; not yet built.',
    extension: 'ITC-CR is a new chain type for surgical instrument accountability. Designed; not yet built.',
  },
  {
    id: 'GP-#182', code: 'TSR-SR', title: 'Tissue State Receipt',
    seal: 'Proposed',
    desc: 'Receipts the tissue classification model\'s state at each decision point: which tissue type was identified, with what confidence, using what inference model version. Enables post-procedure audit of whether the classification that guided a resection was appropriate — critical for oncological surgical robots.',
    standards: ['FDA SaMD Guidance 2021', 'EU AI Act Annex III', 'ISO 42001 §8.4'],
    parentGp: 'Extends PQA (GP-#38) with surgical tissue classification domain.',
    extension: 'TSR-SR applies AI inference receipting to intraoperative tissue classification. Designed; not yet built.',
  },
  {
    id: 'GP-#183', code: 'TRB-CR', title: 'Theater Readiness Bridge Receipt',
    seal: 'Proposed',
    desc: 'A cross-domain bridge receipt that fuses ORE-SR, ITC-CR, and the ZTA-MR (GP-#159) attestation chain into a single Theater Readiness root. This receipt is the surgical robot\'s "cleared for procedure" attestation — proving that all subsystems are calibrated, all instruments accounted for, and all ZTA policies active.',
    standards: ['IEC 62304 Class C', 'FDA 21 CFR 820', 'ISO 14971'],
    parentGp: 'Extends EHR-BR (GP-#160) from medical devices to surgical robot theater operations.',
    extension: 'TRB-CR is a surgical theater cross-domain bridge. Designed; not yet built.',
  },
];

// ── Problem scenarios ──────────────────────────────────────────────────────────
const SCENARIOS = [
  {
    trigger: 'Power event mid-procedure',
    without: 'OR staff must manually log current instrument states, robot position, and action history from memory. Procedure pauses for 15–30 minutes. Risk of documentation error creates liability exposure.',
    with: 'PMC-CR (GP-#178) sealed state automatically at last checkpoint. Cold-boot restore brings robot back to byte-identical cognitive state in seconds. Audit log is complete and tamper-evident.',
    severity: 'Critical',
  },
  {
    trigger: 'Instrument count discrepancy at closure',
    without: 'Physical count only. No cryptographic record of instrument insertion/removal timeline. If a count discrepancy occurs, there is no auditable record of when or where.',
    with: 'ITC-CR (GP-#181) maintains an immutable receipt chain for every instrument insertion and removal. The chain is the timestamped audit record — compliant with Joint Commission NPSG 07.03.01.',
    severity: 'High',
  },
  {
    trigger: 'Oncological resection — tissue misclassification claim',
    without: 'Post-procedure audit relies on static video review. No cryptographic record of which model version produced the tissue classification at the resection decision point.',
    with: 'TSR-SR (GP-#182) receipts model version, classification confidence, and inference epoch at every decision point. The receipt is the tamper-evident forensic record for clinical negligence review.',
    severity: 'High',
  },
  {
    trigger: 'Surgeon preference drift across device swap',
    without: 'New robot unit has no memory of the surgeon\'s calibrated profiles. Force ranges, tremor compensation, and workspace orientation must be recalibrated — often taking 30+ minutes per setup.',
    with: 'SPC-CR (GP-#180) persists surgeon profiles to a receipted NVM store. Any robot unit the surgeon connects to can restore their calibrated preferences in seconds. The restore is cryptographically verified.',
    severity: 'Medium',
  },
];

function ScenarioCard({ s }: { s: typeof SCENARIOS[0] }) {
  const [open, setOpen] = useState(false);
  const sevColor = { Critical: 'text-red-400 border-red-500/30', High: 'text-amber-400 border-amber-500/30', Medium: 'text-sky-400 border-sky-500/30' }[s.severity];
  return (
    <div className="border border-border bg-card/20 overflow-hidden">
      <button className="w-full text-left px-5 py-4 flex items-start gap-3 hover:bg-muted/5 transition-colors" onClick={() => setOpen(o => !o)}>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className="font-mono text-sm text-foreground">{s.trigger}</span>
            <span className={`font-mono text-[9px] border px-1.5 py-0.5 ${sevColor}`}>{s.severity}</span>
          </div>
        </div>
        {open ? <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0 mt-0.5" />}
      </button>
      {open && (
        <div className="border-t border-border px-5 py-4 grid md:grid-cols-2 gap-5">
          <div>
            <p className="font-mono text-[9px] uppercase tracking-widest text-red-400 mb-2">Without PCM^bot</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{s.without}</p>
          </div>
          <div>
            <p className="font-mono text-[9px] uppercase tracking-widest text-emerald-400 mb-2">With PCM^bot</p>
            <p className="text-xs text-muted-foreground leading-relaxed">{s.with}</p>
          </div>
        </div>
      )}
    </div>
  );
}

function InnovCard({ inv }: { inv: typeof FAM_SG[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border bg-card/20 overflow-hidden">
      <button className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-muted/5" onClick={() => setOpen(o => !o)}>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className="font-mono text-xs text-lime-400">{inv.id}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{inv.code}</span>
            <Seal label={inv.seal} />
          </div>
          <p className="font-mono text-xs text-foreground">{inv.title}</p>
        </div>
        {open ? <ChevronUp className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" /> : <ChevronDown className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />}
      </button>
      {open && (
        <div className="border-t border-border px-4 py-3 space-y-2.5 bg-card/10">
          <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
          <div className="flex flex-wrap gap-1.5">
            {inv.standards.map(s => <span key={s} className="font-mono text-[9px] border border-border/60 text-muted-foreground/70 px-1.5 py-0.5">{s}</span>)}
          </div>
          <p className="text-[10px] font-mono text-lime-400/60 border-l border-lime-400/20 pl-3">{inv.parentGp}</p>
          <p className="text-[10px] font-mono text-amber-400/70 border-l border-amber-400/30 pl-3">↳ {inv.extension}</p>
        </div>
      )}
    </div>
  );
}

export default function SurgicalRobot() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      <div className="max-w-5xl mx-auto px-6 pt-28 pb-24">

        {/* Back */}
        <Link href="/pcm-humanoid">
          <span className="inline-flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors mb-10 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /> Back to PCM<sup className="text-lime-400 text-[0.55em]">bot</sup> family
          </span>
        </Link>

        {/* Masthead */}
        <motion.div initial="hidden" animate="show" variants={fade} className="border border-border bg-card/20 p-6 mb-12 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground">Guardian Posse, LLC · Verified AI Systems</p>
              <h1 className="font-serif italic text-3xl text-foreground mt-2 leading-tight">
                Persistent Cognitive Memory for Surgical Robots
              </h1>
              <p className="font-mono text-xs uppercase tracking-widest text-lime-400 mt-1">
                Procedure memory · OR calibration · Surgeon preference persistence · FAM-SG
              </p>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-amber-500/40 text-amber-400 bg-amber-500/10 px-3 py-1.5">
              Unclassified // Prototype
            </span>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-2 border-t border-border">
            {[['Document No.','GP-DOC-SG-001'],['Revision','01'],['Issued','2026-07-13'],['Status','Prototype']].map(([l,v]) => (
              <div key={l}>
                <p className="font-mono text-[10px] text-muted-foreground uppercase tracking-widest">{l}</p>
                <p className={`font-mono text-sm mt-0.5 ${v === 'Prototype' ? 'text-amber-400' : 'text-foreground'}`}>{v}</p>
              </div>
            ))}
          </div>

          <div className="border-t border-border pt-4 space-y-2 text-xs text-muted-foreground leading-relaxed">
            <p>
              This specification describes the PCM<sup className="text-lime-400 text-[0.7em]">bot</sup> cognitive persistence architecture for surgical robotic systems. It extends the humanoid family (FAM-HR, GP-#162–#169) and the medical device chain (FAM-MD, GP-#156–#161) with a procedure-memory envelope specific to intraoperative surgical robots.
            </p>
            <p className="font-mono text-[10px] text-amber-400/80">
              All 6 FAM-SG innovations (GP-#178–#183) are in <Seal label="Proposed" /> stage — designed, not yet built. This document is general technical information, not a regulatory strategy. Compliance with IEC 62304, FDA 510(k)/PMA, or MDR Annex I requires an independent conformance assessment.
            </p>
          </div>
        </motion.div>

        {/* Why surgical robots are a unique problem */}
        <motion.div initial="hidden" animate="show" variants={fade} transition={{ delay: 0.1 }} className="border-l-2 border-lime-400/30 pl-6 mb-12 space-y-3">
          <h2 className="font-serif italic text-xl">Why surgical robots are a unique cognitive persistence problem</h2>
          <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
            <p>
              Standard robotics can tolerate a power-cycle cognitive reset. A warehouse robot that forgets its last position re-homes and resumes. A surgical robot mid-procedure that forgets its last cognitive state is a <strong className="text-foreground">patient safety event</strong>.
            </p>
            <p>
              The surgical context adds three constraints that no other robot domain shares: <strong className="text-foreground">(1) irreversibility</strong> — a resection cannot be undone; <strong className="text-foreground">(2) patient-specific learning</strong> — tissue classification models and surgeon profiles accumulate over the procedure; <strong className="text-foreground">(3) regulatory accountability</strong> — FDA and MDR require an audit trail for every AI-assisted clinical decision.
            </p>
            <p>
              FAM-SG closes this gap by extending the FAM-HR persistent memory architecture with an OR-procedure envelope — stamping every decision point with a tamper-evident receipt before any irreversible action.
            </p>
          </div>
        </motion.div>

        {/* Scenarios */}
        <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.07 } } }} className="mb-12">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ Clinical failure scenarios</h2>
          <div className="space-y-2">
            {SCENARIOS.map(s => <motion.div key={s.trigger} variants={fade}><ScenarioCard s={s} /></motion.div>)}
          </div>
        </motion.div>

        {/* FAM-SG table */}
        <motion.div initial="hidden" animate="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }} className="mb-12">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ FAM-SG innovation family — GP-#178 through GP-#183</h2>
          <p className="text-xs text-muted-foreground mb-4">All 6 innovations are <Seal label="Proposed" /> — designed, not yet built. May or may not require updates relative to this specification. Patents filed 2026-07-13, pending examination.</p>
          <div className="space-y-2">
            {FAM_SG.map(inv => <motion.div key={inv.id} variants={fade}><InnovCard inv={inv} /></motion.div>)}
          </div>
        </motion.div>

        {/* Standards */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="mb-10">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ Standards coverage</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {['Standard','Scope','FAM-SG coverage'].map(h => <th key={h} className="text-left py-2 pr-4 text-muted-foreground font-normal uppercase tracking-widest">{h}</th>)}
                </tr>
              </thead>
              <tbody>
                {[
                  ['IEC 62304 Class C', 'Medical software lifecycle', 'PMC-CR + TRB-CR lifecycle chain'],
                  ['IEC 60601-1', 'Electrical medical equipment', 'ORE-SR environment receipt'],
                  ['ISO 14971', 'Risk management', 'PMC-CR + ITC-CR + TSR-SR risk evidence'],
                  ['FDA 21 CFR 820', 'QSR / design controls', 'TRB-CR theater readiness + SPC-CR'],
                  ['FDA 21 CFR Part 11', 'Electronic records / audit trails', 'Full FAM-SG receipt chain'],
                  ['FDA SaMD AI/ML 2021', 'PCCP for adaptive AI', 'TSR-SR + SPC-CR change control'],
                  ['EU MDR Annex I', 'Essential requirements', 'PMC-CR + ITC-CR accountability'],
                  ['EU AI Act Annex III', 'High-risk AI in medical', 'TSR-SR Art.13 transparency'],
                  ['Joint Commission NPSG', 'Instrument count accountability', 'ITC-CR instrument chain'],
                ].map(([std, scope, cov]) => (
                  <tr key={std} className="border-b border-border/40 hover:bg-muted/5">
                    <td className="py-2.5 pr-4 text-lime-400">{std}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{scope}</td>
                    <td className="py-2.5 text-foreground/70">{cov}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/50 mt-2">Coverage = named FAM-SG innovation addresses the obligation. Coverage ≠ certification or conformance assessment.</p>
        </motion.div>

        {/* Honest scope */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="border border-amber-500/30 bg-amber-500/5 p-5 space-y-3 mb-10">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="font-mono text-[10px] uppercase tracking-widest text-amber-400">Honest scope</p>
          </div>
          <ul className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
            {[
              'All 6 FAM-SG innovations are in design stage only. No prototypes exist. No clinical trials have been conducted.',
              'This document is general technical information, not regulatory strategy or legal advice.',
              'FDA 510(k) clearance or PMA approval for any surgical robot requires clinical evidence and independent review not provided here.',
              'No surgical robot manufacturer has adopted or validated this architecture. Claims are prospective design capabilities only.',
              '"Byte-identical restore" and "tamper-evident" are architectural properties of the receipt chain — not claims that have been independently verified on surgical hardware.',
            ].map((item, i) => (
              <li key={i} className="flex gap-2"><span className="text-amber-400/60 shrink-0">§</span><span>{item}</span></li>
            ))}
          </ul>
        </motion.div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4">
          <Link href="/pcm-humanoid">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              PCM<sup className="text-[0.55em]">bot</sup> Family <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <Link href="/pcm-prosthetics">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground transition-colors cursor-pointer">
              Prosthetics →
            </span>
          </Link>
          <Link href="/pcm-space-robots">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground transition-colors cursor-pointer">
              Space Robots →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-10 text-center">
          Guardian Posse, LLC · GP-DOC-SG-001 · Prototype · All FAM-SG innovations: Proposed · 2026
        </p>
      </div>
    </div>
  );
}
