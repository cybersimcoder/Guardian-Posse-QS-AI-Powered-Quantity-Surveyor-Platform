// PcmBot.tsx
// PCM^bot — Persistent Cognitive Machines: Family Hub
// The roof over all 9 PCM^bot vertical pages.
// /pcm-bot · GP-DOC-BOT-001 · 2026-07-13

import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowRight, Brain, Hand, Shield, Rocket, Waves, Cpu, Activity, Zap, ChevronRight } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

// ── Category thesis ───────────────────────────────────────────────────────────
// A "persistent cognitive machine" is any machine that:
//   1. Has learned cognitive state (model weights, maps, calibration, preferences)
//   2. Experiences power interruptions it cannot prevent
//   3. Operates in a context where cognitive state loss has material consequences
//   4. Must prove the integrity of its own memory to a third party

// ── Shared foundation ──────────────────────────────────────────────────────────
const FOUNDATION = [
  { code: 'PMR-CR', gp: 'GP-#162', title: 'Persistent Memory Receipt', desc: 'Seals the full cognitive state envelope before any power event — the core primitive everything else builds on.' },
  { code: 'WES',    gp: 'GP-#077', title: 'Wear-Entropy Source',        desc: 'Uses PCM cell resistance drift as a physical clock — a verifiable, unforgeable timestamp tied to hardware reality.' },
  { code: 'CBC',    gp: 'GP-#099', title: 'Cold-Boot Continuity',       desc: 'Proves byte-identical state restore on wakeup — the receipt verified on reconnect must match NVM contents exactly.' },
  { code: 'ETC-SR', gp: 'GP-#164', title: 'Embodied Task Continuity',   desc: 'Chains task provenance across power cycles — the machine\'s action history is never severed by a shutdown event.' },
];

// ── Vertical definitions ───────────────────────────────────────────────────────
const VERTICALS = [
  {
    id: 'humanoid',
    title: 'Humanoid Robots',
    tagline: 'Wakes up as it went to sleep.',
    icon: <Brain className="w-6 h-6" />,
    color: 'text-lime-400',
    border: 'border-lime-400/30',
    bg: 'bg-lime-400/5',
    innovations: 8,
    family: 'FAM-HR',
    range: 'GP-#162–#169',
    standards: 'ISO 10218 · IEC 62443 · EU AI Act',
    problem: 'Joint state, learned locomotion, and environment maps lost on every power cycle.',
    keyInvention: 'PMR-CR (GP-#162) — persistent memory receipt that seals the full cognitive state envelope.',
    href: '/pcm-humanoid',
    pages: [
      { label: 'Hero',            href: '/pcm-humanoid' },
      { label: 'Technical Spec',  href: '/pcm-humanoid-spec' },
      { label: 'Capability Bridge', href: '/pcm-humanoid-bridge' },
      { label: 'AI Governance',   href: '/pcm-humanoid-governance' },
      { label: 'RTOS Guide',      href: '/pcm-humanoid-rtos' },
      { label: 'Live Demo',       href: '/pcm-humanoid-demo' },
    ],
    seal: 'Proposed',
  },
  {
    id: 'prosthetics',
    title: 'Prosthetics',
    tagline: 'The limb that learns should never forget.',
    icon: <Hand className="w-6 h-6" />,
    color: 'text-sky-400',
    border: 'border-sky-400/30',
    bg: 'bg-sky-400/5',
    innovations: 8,
    family: 'FAM-PR',
    range: 'GP-#170–#177',
    standards: 'ISO 13485 · IEC 62304 · FDA Class III',
    problem: 'Weeks of learned motor patterns — grasp vocabulary, force calibration — erased by a battery swap.',
    keyInvention: 'LMP-CR (GP-#170) — learned motor pattern receipt that seals the full grasp codebook.',
    href: '/pcm-prosthetics',
    pages: [
      { label: 'Full Spec', href: '/pcm-prosthetics' },
    ],
    seal: 'Proposed',
  },
  {
    id: 'surgical',
    title: 'Surgical Robots',
    tagline: 'A power event mid-procedure is a patient safety event.',
    icon: <Shield className="w-6 h-6" />,
    color: 'text-purple-400',
    border: 'border-purple-400/30',
    bg: 'bg-purple-400/5',
    innovations: 6,
    family: 'FAM-SG',
    range: 'GP-#178–#183',
    standards: 'IEC 62304 Class C · ISO 14971 · FDA 510(k) · MDR Annex I',
    problem: 'Procedure memory, surgeon preferences, and instrument state lost to any intraoperative power event.',
    keyInvention: 'PMC-CR (GP-#178) — procedure memory continuity receipt for intraoperative cognitive state.',
    href: '/pcm-surgical',
    pages: [
      { label: 'Full Spec', href: '/pcm-surgical' },
    ],
    seal: 'Proposed',
  },
  {
    id: 'space',
    title: 'Space Robots',
    tagline: 'Self-sovereign. No cloud sync. Ever.',
    icon: <Rocket className="w-6 h-6" />,
    color: 'text-cyan-400',
    border: 'border-cyan-400/30',
    bg: 'bg-cyan-400/5',
    innovations: 8,
    family: 'FAM-SR',
    range: 'GP-#198–#205',
    standards: 'NASA-STD-8739.8 · ECSS-E-ST-40C · MIL-HDBK-516C',
    problem: '16 eclipse cycles per day (LEO), 14-day lunar nights, radiation-induced cell degradation, no ground control.',
    keyInvention: 'ECL-CR (GP-#198) — eclipse cycle receipt that seals cognitive state on orbital schedule.',
    href: '/pcm-space-robots',
    pages: [
      { label: 'Full Spec', href: '/pcm-space-robots' },
    ],
    seal: 'Proposed',
  },
  {
    id: 'underwater',
    title: 'Underwater ROVs',
    tagline: 'Depth eliminates every fallback.',
    icon: <Waves className="w-6 h-6" />,
    color: 'text-teal-400',
    border: 'border-teal-400/30',
    bg: 'bg-teal-400/5',
    innovations: 8,
    family: 'FAM-UW',
    range: 'GP-#206–#213',
    standards: 'DNV-ST-0111 · ISO 13628 · ABS Guidance Notes',
    problem: 'No RF connectivity at depth. Pipeline survey maps and sonar models lost to pressure-event shutdowns.',
    keyInvention: 'PDC-CR (GP-#206) — pressure-depth continuity receipt for subsea cognitive state.',
    href: '/pcm-underwater-rov',
    pages: [
      { label: 'Full Spec', href: '/pcm-underwater-rov' },
    ],
    seal: 'Proposed',
  },
];

// ── "Coming next" teaser ───────────────────────────────────────────────────────
const COMING_NEXT = [
  { title: 'Edge AI Accelerators',  desc: 'KV-cache persistence across NPU power states. Eliminates cold-start inference latency.',  icon: <Cpu className="w-4 h-4" /> },
  { title: 'PCM^bot Fleet Ledger',  desc: 'Multi-robot cognitive state federation. ETC-SR receipt coordination across a fleet.',     icon: <Activity className="w-4 h-4" /> },
  { title: 'Brain–Computer Interfaces', desc: 'Neural signal codec persistence. Motor mapping that survives implant power interruptions.', icon: <Zap className="w-4 h-4" /> },
];

function VerticalCard({ v }: { v: typeof VERTICALS[0] }) {
  return (
    <motion.div variants={fade} className={`border ${v.border} ${v.bg} p-5 space-y-4 flex flex-col`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className={v.color}>{v.icon}</span>
          <div>
            <h3 className={`font-mono text-sm font-semibold ${v.color}`}>{v.title}</h3>
            <p className="font-mono text-[9px] text-muted-foreground">{v.family} · {v.range}</p>
          </div>
        </div>
        <span className="font-mono text-[10px] text-muted-foreground shrink-0">{v.innovations} innovations</span>
      </div>

      <p className={`font-serif italic text-sm ${v.color}`}>"{v.tagline}"</p>

      <div className="space-y-1.5">
        <p className="font-mono text-[9px] uppercase tracking-widest text-red-400/70">Problem</p>
        <p className="text-[11px] text-muted-foreground leading-relaxed">{v.problem}</p>
      </div>

      <div className="space-y-1.5">
        <p className="font-mono text-[9px] uppercase tracking-widest text-emerald-400/70">Key innovation</p>
        <p className="text-[11px] text-muted-foreground leading-relaxed">{v.keyInvention}</p>
      </div>

      <div className="flex flex-wrap gap-1.5 pt-1">
        {v.standards.split(' · ').map(s => (
          <span key={s} className="font-mono text-[8px] border border-border/50 text-muted-foreground/60 px-1.5 py-0.5">{s}</span>
        ))}
      </div>

      <div className="flex-1" />

      <div className="space-y-1 pt-2 border-t border-border/40">
        {v.pages.map(p => (
          <Link key={p.href} href={p.href}>
            <span className={`flex items-center gap-1.5 font-mono text-[10px] ${v.color} hover:opacity-80 transition-opacity cursor-pointer`}>
              <ChevronRight className="w-3 h-3 shrink-0" />
              {p.label}
            </span>
          </Link>
        ))}
      </div>
    </motion.div>
  );
}

export default function PcmBot() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* Hero */}
      <section className="relative pt-28 pb-20 px-6 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(163,230,53,0.06)_0%,transparent_55%)]" />
          {/* Subtle grid */}
          <svg className="absolute inset-0 w-full h-full opacity-[0.025]" viewBox="0 0 1280 500" preserveAspectRatio="xMidYMid slice">
            {Array.from({ length: 20 }, (_, i) => (
              <line key={`v${i}`} x1={i * 68} y1={0} x2={i * 68} y2={500} stroke="rgb(163,230,53)" strokeWidth="0.5" />
            ))}
            {Array.from({ length: 10 }, (_, i) => (
              <line key={`h${i}`} x1={0} y1={i * 55} x2={1280} y2={i * 55} stroke="rgb(163,230,53)" strokeWidth="0.5" />
            ))}
          </svg>
        </div>

        <div className="relative z-10 max-w-5xl mx-auto text-center space-y-8">
          <div>
            <span className="font-mono text-[10px] uppercase tracking-widest border border-border text-muted-foreground px-3 py-1.5 inline-block mb-6">
              Guardian Posse, LLC · Unclassified // Prototype · GP-DOC-BOT-001
            </span>
            <h1 className="text-5xl md:text-6xl font-bold leading-none tracking-tight">
              PCM<sup className="text-lime-400 font-mono text-[0.4em] tracking-wider align-super">bot</sup>
            </h1>
            <p className="text-xl text-muted-foreground mt-3 font-light italic font-serif">Persistent Cognitive Machines</p>
          </div>

          <p className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            A <strong className="text-foreground">persistent cognitive machine</strong> is any machine with learned state that must survive power loss, prove the integrity of its own memory, and resume as though the interruption never happened.
          </p>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 max-w-3xl mx-auto text-left">
            {[
              { n: '5',   label: 'Verticals',    sub: 'Humanoid · Prosthetics · Surgical · Space · Underwater' },
              { n: '38',  label: 'Innovations',  sub: 'FAM-HR through FAM-UW · GP-#162–#213' },
              { n: '4',   label: 'Foundation PCMs', sub: 'PMR-CR · WES · CBC · ETC-SR' },
              { n: '0',   label: 'Data loss events', sub: 'On every simulated power cycle' },
            ].map(({ n, label, sub }) => (
              <div key={label} className="border border-border bg-card/20 px-4 py-3">
                <p className="font-mono text-2xl text-lime-400 font-bold">{n}</p>
                <p className="font-mono text-[10px] text-foreground uppercase tracking-widest mt-0.5">{label}</p>
                <p className="font-mono text-[8px] text-muted-foreground/60 mt-0.5 leading-relaxed">{sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* The four-condition test */}
      <section className="border-t border-border py-14 px-6">
        <div className="max-w-4xl mx-auto">
          <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="text-center mb-10">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">§ The four-condition test</p>
            <h2 className="font-serif italic text-2xl">Is your machine a persistent cognitive machine?</h2>
          </motion.div>
          <motion.div
            initial="hidden" whileInView="show"
            variants={{ show: { transition: { staggerChildren: 0.08 } } }}
            viewport={{ once: true }}
            className="grid md:grid-cols-2 gap-4"
          >
            {[
              { n: '01', title: 'Has learned cognitive state', desc: 'Model weights, environment maps, motor calibration, user preferences — any state that accumulates over time and represents acquired capability.' },
              { n: '02', title: 'Experiences unavoidable power loss', desc: 'Battery depletion, eclipse cycles, pressure-event shutdown, surgical suite power interruption — power loss is guaranteed, not exceptional.' },
              { n: '03', title: 'State loss has material consequences', desc: 'Retraining cost, patient safety risk, mission failure, liability exposure — the cost of forgetting is high enough to demand a solution.' },
              { n: '04', title: 'Must prove memory integrity', desc: 'A regulator, certifier, insurer, or patient demands a tamper-evident record that the right memory was restored — not just that some memory was restored.' },
            ].map(c => (
              <motion.div key={c.n} variants={fade} className="border border-border bg-card/20 p-5 flex gap-4">
                <span className="font-mono text-3xl text-lime-400/20 font-bold shrink-0 leading-none">{c.n}</span>
                <div>
                  <h3 className="font-mono text-xs font-semibold text-foreground mb-1.5">{c.title}</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">{c.desc}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>
          <motion.p
            initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }}
            className="text-center text-xs text-muted-foreground/60 mt-6 font-mono"
          >
            If your machine satisfies all four conditions, it is a PCM<sup className="text-lime-400 text-[0.65em]">bot</sup> candidate.
          </motion.p>
        </div>
      </section>

      {/* Shared foundation */}
      <section className="border-t border-border py-14 px-6">
        <div className="max-w-4xl mx-auto">
          <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="text-center mb-8">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">§ Shared foundation</p>
            <h2 className="font-serif italic text-2xl">Four PCMs that run under every vertical</h2>
            <p className="text-sm text-muted-foreground mt-2">Every FAM-HR/PR/SG/SR/UW innovation is an extension of one or more of these four primitives.</p>
          </motion.div>
          <motion.div
            initial="hidden" whileInView="show"
            variants={{ show: { transition: { staggerChildren: 0.07 } } }}
            viewport={{ once: true }}
            className="grid md:grid-cols-2 gap-3"
          >
            {FOUNDATION.map(f => (
              <motion.div key={f.code} variants={fade} className="border border-lime-400/20 bg-lime-400/5 p-4 flex gap-3">
                <div className="flex-1">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-mono text-xs text-lime-400 font-semibold">{f.code}</span>
                    <span className="font-mono text-[9px] text-muted-foreground">{f.gp}</span>
                  </div>
                  <p className="font-mono text-[10px] text-foreground mb-1">{f.title}</p>
                  <p className="text-[10px] text-muted-foreground leading-relaxed">{f.desc}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* Vertical grid */}
      <section className="border-t border-border py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="text-center mb-10">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">§ Five verticals</p>
            <h2 className="font-serif italic text-2xl">Every domain where cognitive persistence is non-negotiable</h2>
          </motion.div>
          <motion.div
            initial="hidden" whileInView="show"
            variants={{ show: { transition: { staggerChildren: 0.1 } } }}
            viewport={{ once: true }}
            className="grid md:grid-cols-2 lg:grid-cols-3 gap-4"
          >
            {VERTICALS.map(v => <VerticalCard key={v.id} v={v} />)}
          </motion.div>
          <motion.p
            initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }}
            className="text-center text-[10px] font-mono text-muted-foreground/50 mt-6"
          >
            All innovations across all verticals are in <span className="text-sky-400 border border-sky-500/30 px-1.5 py-0.5">Proposed</span> stage — designed, not yet built. May or may not require updates relative to these specifications.
          </motion.p>
        </div>
      </section>

      {/* Innovation inventory */}
      <section className="border-t border-border py-12 px-6">
        <div className="max-w-4xl mx-auto">
          <p className="text-center font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-6">§ Innovation inventory by family</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono border-collapse">
              <thead>
                <tr className="border-b border-border">
                  {['Family', 'Domain', 'Range', 'Count', 'Foundation link', 'Status'].map(h => (
                    <th key={h} className="text-left py-2 pr-4 text-muted-foreground/60 font-normal uppercase tracking-widest text-[9px]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[
                  ['FAM-HR', 'Humanoid Robots',   'GP-#162–#169', '8', 'PMR-CR · ETC-SR · WES · CBC', 'Proposed'],
                  ['FAM-PR', 'Prosthetics',        'GP-#170–#177', '8', 'LMP-CR extends PMR-CR',       'Proposed'],
                  ['FAM-SG', 'Surgical Robots',    'GP-#178–#183', '6', 'PMC-CR extends PMR-CR',       'Proposed'],
                  ['FAM-SR', 'Space Robots',       'GP-#198–#205', '8', 'ECL-CR extends PMR-CR',       'Proposed'],
                  ['FAM-UW', 'Underwater ROVs',    'GP-#206–#213', '8', 'PDC-CR extends PMR-CR',       'Proposed'],
                ].map(([fam, domain, range, count, link, status]) => (
                  <tr key={fam} className="border-b border-border/40 hover:bg-muted/5">
                    <td className="py-2.5 pr-4 text-lime-400 font-semibold">{fam}</td>
                    <td className="py-2.5 pr-4 text-foreground/80">{domain}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground">{range}</td>
                    <td className="py-2.5 pr-4 text-lime-400">{count}</td>
                    <td className="py-2.5 pr-4 text-muted-foreground/70">{link}</td>
                    <td className="py-2.5">
                      <span className="text-sky-400 border border-sky-500/30 px-1.5 py-0.5 text-[9px]">{status}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border">
                  <td className="py-2.5 text-muted-foreground/60" colSpan={3}>Total</td>
                  <td className="py-2.5 text-lime-400 font-bold">38</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      </section>

      {/* Coming next */}
      <section className="border-t border-border py-12 px-6">
        <div className="max-w-4xl mx-auto">
          <p className="text-center font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-6">§ On the horizon</p>
          <div className="grid md:grid-cols-3 gap-4">
            {COMING_NEXT.map(c => (
              <div key={c.title} className="border border-border/40 bg-card/10 p-4 flex gap-3 opacity-60">
                <span className="text-muted-foreground shrink-0 mt-0.5">{c.icon}</span>
                <div>
                  <p className="font-mono text-xs text-foreground/60 mb-1">{c.title}</p>
                  <p className="text-[10px] text-muted-foreground/60 leading-relaxed">{c.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA row */}
      <section className="border-t border-border py-16 px-6">
        <motion.div
          initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }}
          className="max-w-2xl mx-auto text-center space-y-6"
        >
          <h2 className="text-2xl font-bold">Start with the live demo or the technical spec.</h2>
          <div className="flex flex-wrap justify-center gap-4">
            <Link href="/pcm-humanoid-demo">
              <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-7 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
                Live Demo <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
            <Link href="/pcm-humanoid-spec">
              <span className="font-mono text-xs uppercase tracking-widest border border-border text-muted-foreground px-5 py-3 hover:text-foreground transition-colors cursor-pointer inline-block">
                Technical Spec →
              </span>
            </Link>
            <Link href="/pcm-bot-roi">
              <span className="font-mono text-xs uppercase tracking-widest border border-lime-400/30 text-lime-400 px-5 py-3 hover:bg-lime-400/5 transition-colors cursor-pointer inline-block">
                ROI Calculator →
              </span>
            </Link>
          </div>
          <p className="font-mono text-[10px] text-muted-foreground/40">
            Guardian Posse, LLC · GP-DOC-BOT-001 · Prototype · 38 innovations · All Proposed · 2026
          </p>
        </motion.div>
      </section>
    </div>
  );
}
