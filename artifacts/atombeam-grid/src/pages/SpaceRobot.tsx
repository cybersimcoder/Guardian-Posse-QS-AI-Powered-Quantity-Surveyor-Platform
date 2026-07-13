// SpaceRobot.tsx
// PCM × Persistent Cognitive Memory for Space Robots
// No cloud sync. Radiation-induced cell degradation. Eclipse power cycles. Multi-year missions.
// FAM-SR innovations GP-#198–#205 (preparing)
// GP-DOC-SR-001 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, AlertTriangle, Radio, Zap, Shield, Brain, Thermometer } from 'lucide-react';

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

// ── Orbital animation ─────────────────────────────────────────────────────────
function OrbitalDiagram() {
  const [angle, setAngle] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setAngle(a => (a + 0.4) % 360), 30);
    return () => clearInterval(id);
  }, []);

  const rad = (d: number) => (d * Math.PI) / 180;
  const cx = 200; const cy = 160;
  const rx = 140; const ry = 55;

  // Robot position on ellipse
  const rx2 = angle * Math.PI / 180;
  const robotX = cx + rx * Math.cos(rx2);
  const robotY = cy + ry * Math.sin(rx2);

  // Eclipse zone (roughly 180deg arc)
  const inEclipse = angle > 100 && angle < 260;
  const receiptFire = angle % 30 < 3;

  return (
    <svg viewBox="0 0 400 320" className="w-full opacity-90">
      {/* Stars */}
      {[[20,30],[380,20],[10,200],[390,150],[50,280],[350,290],[200,10],[100,60],[300,50],[160,300],[240,290]].map(([x,y],i) => (
        <circle key={i} cx={x} cy={y} r="1" fill="white" opacity="0.4" />
      ))}

      {/* Planet */}
      <circle cx={cx} cy={cy} r="38" fill="none" stroke="rgb(163,230,53)" strokeWidth="0.5" opacity="0.2" />
      <circle cx={cx} cy={cy} r="35" fill="rgb(10,20,30)" stroke="rgb(163,230,53)" strokeWidth="1" opacity="0.6" />
      <text x={cx} y={cy + 4} textAnchor="middle" fill="rgb(163,230,53)" fontSize="8" opacity="0.7" fontFamily="monospace">EARTH</text>

      {/* Eclipse shadow */}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill="none" stroke="rgb(100,100,100)" strokeWidth="0.5" strokeDasharray="3 6" opacity="0.3" />

      {/* Eclipse zone */}
      <path
        d={`M ${cx + rx * Math.cos(rad(100))} ${cy + ry * Math.sin(rad(100))} 
           A ${rx} ${ry} 0 1 1 ${cx + rx * Math.cos(rad(260))} ${cy + ry * Math.sin(rad(260))}`}
        fill="rgba(30,0,0,0.15)" stroke="rgb(180,50,50)" strokeWidth="0.5" strokeDasharray="4 8" opacity="0.5"
      />
      <text x={cx + 30} y={cy + 70} fill="rgb(180,80,80)" fontSize="7" fontFamily="monospace" opacity="0.7">ECLIPSE ZONE</text>

      {/* Sun */}
      <circle cx={cx - rx - 30} cy={cy} r="18" fill="rgb(255,200,50)" opacity="0.15" />
      <circle cx={cx - rx - 30} cy={cy} r="12" fill="rgb(255,220,80)" opacity="0.3" />
      <text x={cx - rx - 30} y={cy + 4} textAnchor="middle" fill="rgb(255,200,50)" fontSize="7" opacity="0.8" fontFamily="monospace">SUN</text>

      {/* Robot (satellite) */}
      <rect
        x={robotX - 7} y={robotY - 5}
        width="14" height="10"
        rx="1"
        fill={inEclipse ? 'rgb(100,100,100)' : 'rgb(163,230,53)'}
        opacity={inEclipse ? 0.5 : 0.9}
      />
      {/* Solar panels */}
      {!inEclipse && (
        <>
          <rect x={robotX - 18} y={robotY - 2} width="10" height="4" fill="rgb(100,180,255)" opacity="0.6" />
          <rect x={robotX + 8}  y={robotY - 2} width="10" height="4" fill="rgb(100,180,255)" opacity="0.6" />
        </>
      )}

      {/* Receipt flash on tick */}
      {receiptFire && !inEclipse && (
        <circle cx={robotX} cy={robotY} r="12" fill="none" stroke="rgb(163,230,53)" strokeWidth="1" opacity="0.5">
          <animate attributeName="r" from="4" to="16" dur="0.3s" />
          <animate attributeName="opacity" from="0.8" to="0" dur="0.3s" />
        </circle>
      )}

      {/* Power-down label in eclipse */}
      {inEclipse && (
        <text x={robotX} y={robotY - 12} textAnchor="middle" fill="rgb(220,80,80)" fontSize="7" fontFamily="monospace">⚡ POWER</text>
      )}

      {/* Status */}
      <text x={10} y={310} fill={inEclipse ? 'rgb(220,80,80)' : 'rgb(163,230,53)'} fontSize="8" fontFamily="monospace">
        {inEclipse ? '[ ECLIPSE — power cycle imminent ]' : '[ SUNLIT — receipting cognitive state ]'}
      </text>
    </svg>
  );
}

// ── FAM-SR innovations ─────────────────────────────────────────────────────────
const FAM_SR = [
  {
    id: 'GP-#198', code: 'ECL-CR', title: 'Eclipse Cycle Receipt',
    seal: 'Proposed',
    desc: 'Seals cognitive state at the predictable moment before eclipse entry (computed from orbital mechanics). Unlike unexpected power failures, eclipse cycles are deterministic — ECL-CR triggers a PMR-CR-style cognitive seal on a calculated schedule, ensuring every eclipse-induced power cycle begins from a receipted state.',
    standards: ['NASA-STD-8739.8', 'ECSS-E-ST-40C'],
    extension: 'Extends PMR-CR (GP-#162) with orbital-mechanics-driven pre-eclipse scheduling. Designed; not yet built.',
  },
  {
    id: 'GP-#199', code: 'RAD-SR', title: 'Radiation Wear Receipt',
    seal: 'Proposed',
    desc: 'Tracks and receipts radiation-induced PCM cell degradation separately from mechanical wear. In a space environment, high-energy particle bombardment accelerates cell resistance drift in a pattern distinct from operational wear. RAD-SR provides a radiation-aware wear epoch that adjusts the WES (GP-#77) model for space conditions.',
    standards: ['MIL-HDBK-516C §7', 'ECSS-Q-ST-60-15C'],
    extension: 'Extends WES (GP-#77) with a radiation-environment wear model. Novel space-domain construction. Designed; not yet built.',
  },
  {
    id: 'GP-#200', code: 'TRS-CR', title: 'Terrain Reconnaissance State Receipt',
    seal: 'Proposed',
    desc: 'Seals the robot\'s learned terrain map (height map, rock classification, traversability scores) into a tamper-evident receipt after every reconnaissance pass. On a multi-year surface mission, this map represents months of autonomous learning — it must survive dust storms, power events, and hardware swap-outs without loss.',
    standards: ['NASA-STD-7009A', 'ECSS-E-ST-40C'],
    extension: 'Extends PMR-CR (GP-#162) with terrain-map domain envelope. Designed; not yet built.',
  },
  {
    id: 'GP-#201', code: 'AUG-SR', title: 'Autonomous Update Gate Receipt',
    seal: 'Proposed',
    desc: 'Receipts in-field autonomous software updates — including model weight patches uploaded via DSN link delay. Because ground-to-robot round-trip latency can exceed 20 minutes, the robot must autonomously verify and apply updates without ground confirmation. AUG-SR provides the cryptographic evidence that the right update was applied to the right cognitive state.',
    standards: ['NASA NPR 7150.2', 'ECSS-E-ST-40C'],
    extension: 'Extends FUA-SR (GP-#168) to the deep-space DSN link-delay context. Designed; not yet built.',
  },
  {
    id: 'GP-#202', code: 'MSC-CR', title: 'Mission State Continuity Receipt',
    seal: 'Proposed',
    desc: 'Chains the full mission state (science objectives completed, targets remaining, resource budget consumed, anomaly history) into a receipt chain that spans the mission lifetime. On long-duration missions (Mars: 2–4 years), this receipt chain IS the mission record — enabling post-mission audit of every autonomous decision.',
    standards: ['NASA-STD-7009A', 'ECSS-E-ST-40C §5.4'],
    extension: 'Extends ETC-SR (GP-#164) to the mission-lifetime scale. Designed; not yet built.',
  },
  {
    id: 'GP-#203', code: 'SOL-CR', title: 'Solar Event Receipt',
    seal: 'Proposed',
    desc: 'Receipts solar flare and coronal mass ejection (CME) events that cause anomalous wear spikes and potential bit-flip. SOL-CR binds the event timestamp, measured radiation dose, and resulting wear delta — enabling post-event assessment of whether a cognitive state anomaly was radiation-induced or adversarial.',
    standards: ['MIL-HDBK-516C', 'ECSS-Q-ST-60-15C'],
    extension: 'Novel solar-event receipt construction. Designed; not yet built.',
  },
  {
    id: 'GP-#204', code: 'OBC-SR', title: 'On-Board Compute Receipt',
    seal: 'Proposed',
    desc: 'Receipts the compute state of the space robot\'s radiation-hardened processor (typically SPARC LEON or PowerPC 750) — including instruction cache state, DMA channel state, and radiation-induced single-event upset (SEU) count. OBC-SR bridges hardware fault evidence to the cognitive state receipt chain.',
    standards: ['ECSS-Q-ST-60-15C', 'MIL-STD-1553B'],
    extension: 'Novel rad-hard processor state receipt. Designed; not yet built.',
  },
  {
    id: 'GP-#205', code: 'HRL-SR', title: 'Heritage Reliability Link Receipt',
    seal: 'Proposed',
    desc: 'Chains PCM^bot cognitive state receipts to the space robot\'s legacy heritage reliability model (fault tree analysis, FMEA history). This bridge receipt enables the mission assurance team to audit whether cognitive state anomalies correlate with predicted fault modes — closing the loop between FTA prediction and operational receipt evidence.',
    standards: ['NASA-STD-8739.8', 'MIL-HDBK-217F', 'ECSS-Q-ST-30C'],
    extension: 'Novel heritage-reliability bridge construction. Designed; not yet built.',
  },
];

// ── Mission profiles ───────────────────────────────────────────────────────────
const MISSIONS = [
  {
    name: 'Lunar Surface Rover',
    color: 'text-sky-400',
    conditions: 'Lunar night = 14 Earth days of total darkness. No solar power. Survival heaters only. Cognitive state must survive 336 continuous hours of power-down.',
    solution: 'ECL-CR (GP-#198) seals cognitive state at lunar night onset. TRS-CR (GP-#200) preserves the terrain map accumulated over the 14-day lunar day. Cold-Boot Continuity (GP-#99) restores full cognitive context at lunar sunrise.',
    seal: 'Proposed',
  },
  {
    name: 'Mars Surface Rover (multi-year)',
    color: 'text-amber-400',
    conditions: 'Dust storms can last 3 months (global storm 2018). Solar panel efficiency drops to 15%. Multiple unplanned power cycles. No real-time ground control (20-minute round-trip).',
    solution: 'MSC-CR (GP-#202) maintains the multi-year mission state chain across every power cycle. AUG-SR (GP-#201) handles model weight updates via DSN with verification that the right patch reached the right cognitive state. All autonomous decisions are receipted.',
    seal: 'Proposed',
  },
  {
    name: 'Orbital Inspection Robot (LEO)',
    color: 'text-purple-400',
    conditions: 'Low Earth Orbit: 16 sunlit/eclipse cycles per day (90 min orbital period). 5,840 eclipse cycles per year. Radiation dose: ~10 krad/year at ISS altitude.',
    solution: 'ECL-CR triggers 16 cognitive seals per day on orbital schedule. RAD-SR (GP-#199) tracks cumulative radiation wear separately from operational wear. SOL-CR (GP-#203) receipts any solar flare events that cause anomalous wear spikes.',
    seal: 'Proposed',
  },
  {
    name: 'Deep Space Probe Robot (beyond Mars)',
    color: 'text-cyan-400',
    conditions: 'Communication round-trip 40min (Jupiter) to 9+ hours (Pluto). No real-time oversight possible. Robot must be fully self-sovereign — verify, update, and recover cognitive state without ground confirmation.',
    solution: 'The full FAM-SR chain was designed for this scenario: ECL-CR for eclipse management, AUG-SR for autonomous update verification, MSC-CR for mission-lifetime state continuity, HRL-SR (GP-#205) to link cognitive anomalies to heritage fault predictions.',
    seal: 'Proposed',
  },
];

function InnovCard({ inv }: { inv: typeof FAM_SR[0] }) {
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
          <p className="text-[10px] font-mono text-amber-400/70 border-l border-amber-400/30 pl-3">↳ {inv.extension}</p>
        </div>
      )}
    </div>
  );
}

export default function SpaceRobot() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* Hero */}
      <section className="relative min-h-[75vh] flex items-center px-6 pt-24 pb-20 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          {/* Star field */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_20%,rgba(163,230,53,0.04)_0%,transparent_60%)]" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest border border-border text-muted-foreground px-3 py-1.5 inline-block mb-4">
                  Unclassified // Prototype · Guardian Posse, LLC · FAM-SR
                </span>
                <h1 className="text-5xl font-bold leading-none tracking-tight mb-3">
                  PCM<sup className="text-lime-400 font-mono text-[0.45em] tracking-wider align-super">bot</sup>
                  <span className="text-muted-foreground font-light italic font-serif"> × Space Robots</span>
                </h1>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  No cloud sync. Guaranteed power cycles every 90 minutes. Radiation-induced cell degradation. Multi-year missions where cognitive state loss costs millions.
                </p>
              </div>
              <div className="space-y-2 font-mono text-xs">
                {[
                  { color: 'text-lime-400', text: 'Eclipse-scheduled cognitive seals (ECL-CR)' },
                  { color: 'text-sky-400',  text: 'Radiation-aware wear tracking (RAD-SR)' },
                  { color: 'text-amber-400',text: 'Multi-year mission state continuity (MSC-CR)' },
                  { color: 'text-purple-400',text: 'Self-sovereign autonomous update verification (AUG-SR)' },
                ].map(({ color, text }) => (
                  <div key={text} className="flex items-center gap-2">
                    <div className={`w-1.5 h-1.5 rounded-full shrink-0 ${color.replace('text-', 'bg-')}`} />
                    <span className={color}>{text}</span>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-4">
                <Link href="#innovations">
                  <motion.div
                    className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-sm px-7 py-3 cursor-pointer"
                    whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
                  >
                    View FAM-SR <ArrowRight className="w-4 h-4" />
                  </motion.div>
                </Link>
              </div>
            </div>
            <div>
              <OrbitalDiagram />
              <p className="font-mono text-[9px] text-muted-foreground/40 text-center">Orbital simulation — synthetic · eclipse zone shown in red</p>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-6 pb-24">

        {/* Why space is unique */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="border-l-2 border-lime-400/30 pl-6 mb-12 space-y-3">
          <h2 className="font-serif italic text-xl">Why space robots are the hardest cognitive persistence problem</h2>
          <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
            <p>Every other cognitive machine class has at least one fallback: a humanoid can be rebooted with human assistance, a prosthetic can be recalibrated at a clinic, a surgical robot can be reset by the OR team. A space robot operating beyond Earth orbit has none of these options.</p>
            <p>Three properties make space the hardest case: <strong className="text-foreground">(1) Physical isolation</strong> — no technician can intervene. <strong className="text-foreground">(2) Causal delay</strong> — ground control decisions take minutes to hours to reach the robot. <strong className="text-foreground">(3) Radiation</strong> — particle bombardment degrades PCM cells in a fundamentally different pattern than operational wear, requiring a separate wear model.</p>
            <p>FAM-SR extends the PCM^bot architecture with space-specific primitives: orbital-schedule-driven sealing, radiation-aware wear accounting, and self-sovereign autonomous update verification.</p>
          </div>
        </motion.div>

        {/* Mission profiles */}
        <motion.div initial="hidden" whileInView="show" variants={{ show: { transition: { staggerChildren: 0.08 } } }} viewport={{ once: true }} className="mb-12">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ Mission profiles</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {MISSIONS.map(m => (
              <motion.div key={m.name} variants={fade} className="border border-border bg-card/20 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <span className={`font-mono text-sm font-semibold ${m.color}`}>{m.name}</span>
                  <Seal label={m.seal} />
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-amber-400 mb-1">Conditions</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{m.conditions}</p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-emerald-400 mb-1">PCM^bot response</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{m.solution}</p>
                </div>
              </motion.div>
            ))}
          </div>
        </motion.div>

        {/* Radiation wear physics */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="border border-lime-400/20 bg-lime-400/5 p-5 mb-12 space-y-3">
          <p className="font-mono text-[10px] uppercase tracking-widest text-lime-400">§ Radiation-wear physics — the space-specific claim</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            On Earth, PCM cell wear follows a predictable operational fatigue model: resistance drifts upward with write cycle count. In space, high-energy particle hits cause <strong className="text-foreground/80">single-event hard errors (SEHE)</strong> — permanent resistance shifts that are indistinguishable from high-cycle mechanical wear without a radiation event log.
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            RAD-SR (GP-#199) addresses this by maintaining a <strong className="text-foreground/80">dual wear ledger</strong>: operational wear (from write cycles, tracked by WES, GP-#77) and radiation wear (from particle event timestamps and dose measurements, tracked by RAD-SR). Separating these two wear sources is essential for accurate remaining-lifetime prediction on space hardware.
          </p>
          <p className="text-[10px] font-mono text-lime-400/60">
            This is a novel design-stage claim. No physical validation on space hardware has been conducted. Radiation wear modelling requires independent review by a radiation-effects specialist.
          </p>
        </motion.div>

        {/* FAM-SR innovations */}
        <motion.div initial="hidden" whileInView="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }} viewport={{ once: true }} className="mb-12" id="innovations">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-3">§ FAM-SR innovation family — GP-#198 through GP-#205</h2>
          <p className="text-xs text-muted-foreground mb-4">All 8 innovations are <Seal label="Proposed" /> — designed, not yet built. May or may not require updates relative to this specification.</p>
          <div className="space-y-2">
            {FAM_SR.map(inv => <motion.div key={inv.id} variants={fade}><InnovCard inv={inv} /></motion.div>)}
          </div>
        </motion.div>

        {/* Standards */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="mb-10">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ Standards coverage</h2>
          <div className="flex flex-wrap gap-2">
            {[
              'NASA-STD-8739.8 (Software assurance)',
              'NASA-STD-7009A (Models & simulations)',
              'NASA NPR 7150.2 (Software engineering)',
              'ECSS-E-ST-40C (Software)',
              'ECSS-Q-ST-30C (Dependability)',
              'ECSS-Q-ST-60-15C (Radiation hardness)',
              'MIL-HDBK-516C (Airworthiness)',
              'MIL-HDBK-217F (Reliability prediction)',
              'MIL-STD-1553B (Avionics data bus)',
              'DO-178C (heritage qualification path)',
            ].map(s => (
              <span key={s} className="font-mono text-[9px] uppercase tracking-wide border border-border text-muted-foreground px-3 py-1.5">{s}</span>
            ))}
          </div>
          <p className="text-[10px] font-mono text-muted-foreground/50 mt-2">Standards coverage = innovation addresses the obligation. Coverage ≠ certification. Space hardware qualification requires independent review per applicable program-level requirements.</p>
        </motion.div>

        {/* Honest scope */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="border border-amber-500/30 bg-amber-500/5 p-5 space-y-3 mb-10">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="font-mono text-[10px] uppercase tracking-widest text-amber-400">Honest scope</p>
          </div>
          <ul className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
            {[
              'All 8 FAM-SR innovations are design-stage only. No prototypes, no space hardware testing, no radiation-environment validation.',
              'The radiation wear model (RAD-SR) is a proposed design construct. Actual radiation effects on PCM cells in a space environment require testing in a particle accelerator facility or equivalent.',
              'No NASA, ESA, JAXA, or other space agency has adopted or validated this architecture.',
              '"Self-sovereign autonomous update verification" (AUG-SR) is a design claim only. Autonomous update safety in a space context requires ground-approved qualification per applicable mission assurance standards.',
              'The orbital diagram is purely illustrative. Eclipse timing, radiation exposure, and power cycle calculations shown are synthetic.',
              'This document is general technical information, not flight heritage, not mission assurance documentation.',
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
          <Link href="/pcm-surgical">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground transition-colors cursor-pointer">
              Surgical Robots →
            </span>
          </Link>
          <Link href="/raptor-chain">
            <span className="inline-flex items-center gap-2 font-mono text-xs uppercase tracking-widest text-muted-foreground border border-border px-5 py-3 hover:text-foreground transition-colors cursor-pointer">
              Raptor Engine Chain →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-10 text-center">
          Guardian Posse, LLC · GP-DOC-SR-001 · Prototype · All FAM-SR innovations: Proposed · 2026
        </p>
      </div>
    </div>
  );
}
