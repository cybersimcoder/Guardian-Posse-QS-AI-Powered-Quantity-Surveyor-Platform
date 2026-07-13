// UnderwaterRov.tsx
// PCM × Persistent Cognitive Memory for Underwater ROVs
// No RF connectivity at depth. No recovery crew. Cognitive state must be self-sovereign.
// FAM-UW innovations GP-#206–#213 (preparing)
// GP-DOC-UW-001 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import { ArrowLeft, ArrowRight, ChevronDown, ChevronUp, AlertTriangle, Waves } from 'lucide-react';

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

// ── Depth animation ────────────────────────────────────────────────────────────
function DepthColumn() {
  const [rovY, setRovY]     = useState(20);
  const [dir, setDir]       = useState(1);
  const [phase, setPhase]   = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setRovY(y => {
        const next = y + dir * 0.4;
        if (next >= 85) setDir(-1);
        if (next <= 15) setDir(1);
        return next;
      });
      setPhase(p => (p + 1) % 360);
    }, 40);
    return () => clearInterval(id);
  }, [dir]);

  const W = 200; const H = 400;
  // Depth zones
  const zones = [
    { y: 0,   h: 60,  label: 'Photic', color: 'rgba(100,180,255,0.06)' },
    { y: 60,  h: 80,  label: 'Mesopelagic', color: 'rgba(50,100,200,0.08)' },
    { y: 140, h: 100, label: 'Bathypelagic', color: 'rgba(20,50,150,0.10)' },
    { y: 240, h: 100, label: 'Abyssopelagic', color: 'rgba(10,20,80,0.14)' },
    { y: 340, h: 60,  label: 'Hadal', color: 'rgba(5,10,40,0.18)' },
  ];

  const rovPx = (rovY / 100) * H;
  const inEclipse = rovY > 55; // below RF connectivity depth

  // Small bubbles
  const bubbles = Array.from({ length: 6 }, (_, i) => ({
    x: 30 + (djb2simple(`b${i}`) % 140),
    offset: (djb2simple(`bo${i}`) % 100) / 100,
  }));

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-full">
      {/* Water fill */}
      <rect x={0} y={0} width={W} height={H} fill="rgba(5,15,40,0.8)" />

      {/* Depth zones */}
      {zones.map((z, i) => (
        <g key={i}>
          <rect x={0} y={z.y} width={W} height={z.h} fill={z.color} />
          <text x={8} y={z.y + 12} fill="rgba(100,150,220,0.4)" fontSize="8" fontFamily="monospace">{z.label}</text>
        </g>
      ))}

      {/* RF connectivity cutoff */}
      <line x1={0} y1={60} x2={W} y2={60} stroke="rgba(255,100,100,0.3)" strokeWidth="0.5" strokeDasharray="4 6" />
      <text x={W / 2} y={57} textAnchor="middle" fill="rgba(255,100,100,0.5)" fontSize="7" fontFamily="monospace">RF cutoff — 50m</text>

      {/* Pipeline on the floor */}
      <rect x={20} y={H - 18} width={W - 40} height={10} rx="5" fill="rgba(150,130,80,0.4)" stroke="rgba(200,180,100,0.3)" strokeWidth="0.5" />
      <text x={W / 2} y={H - 7} textAnchor="middle" fill="rgba(200,180,100,0.4)" fontSize="7" fontFamily="monospace">PIPELINE</text>

      {/* Bubbles rising */}
      {bubbles.map((b, i) => (
        <circle
          key={i}
          cx={b.x}
          cy={H - ((phase * 1.2 + b.offset * 360) % H)}
          r="1.5"
          fill="rgba(100,200,255,0.15)"
        />
      ))}

      {/* ROV body */}
      <rect
        x={W / 2 - 16} y={rovPx - 9}
        width="32" height="18" rx="3"
        fill={inEclipse ? 'rgba(100,100,100,0.8)' : 'rgba(163,230,53,0.8)'}
        stroke={inEclipse ? 'rgba(100,100,100,0.5)' : 'rgba(163,230,53,1)'}
        strokeWidth="1"
      />
      {/* Thrusters */}
      {[-22, 22].map((dx, i) => (
        <rect key={i} x={W / 2 + dx - 5} y={rovPx - 3} width="5" height="6" rx="1" fill="rgba(120,120,120,0.6)" />
      ))}
      {/* Lights */}
      {inEclipse ? null : (
        <>
          <circle cx={W / 2 - 8} cy={rovPx + 8} r="3" fill="rgba(255,255,200,0.7)" />
          <circle cx={W / 2 + 8} cy={rovPx + 8} r="3" fill="rgba(255,255,200,0.7)" />
        </>
      )}

      {/* Receipt pulse */}
      {!inEclipse && phase % 40 < 8 && (
        <circle cx={W / 2} cy={rovPx} r={8 + (phase % 40)} fill="none" stroke="rgba(163,230,53,0.4)" strokeWidth="1">
          <animate attributeName="opacity" from="0.5" to="0" dur="0.4s" />
        </circle>
      )}

      {/* Sonar arc */}
      {!inEclipse && (
        <path
          d={`M ${W / 2} ${rovPx + 9} 
             Q ${W / 2 - 30} ${rovPx + 50} ${W / 2 - 50} ${rovPx + 80}
             M ${W / 2} ${rovPx + 9} 
             Q ${W / 2 + 30} ${rovPx + 50} ${W / 2 + 50} ${rovPx + 80}`}
          fill="none" stroke="rgba(100,200,255,0.2)" strokeWidth="0.8"
        />
      )}

      {/* Status */}
      <text x={W / 2} y={H - 30} textAnchor="middle" fill={inEclipse ? 'rgba(220,80,80,0.7)' : 'rgba(163,230,53,0.8)'} fontSize="7" fontFamily="monospace">
        {inEclipse ? '[ DEEP — no RF · self-sovereign ]' : '[ SURVEY — receipting state ]'}
      </text>

      {/* Depth indicator */}
      <text x={W - 5} y={rovPx + 4} textAnchor="end" fill="rgba(163,230,53,0.6)" fontSize="8" fontFamily="monospace">
        {Math.round(rovY * 110)}m
      </text>
    </svg>
  );
}
function djb2simple(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}

// ── FAM-UW innovations ─────────────────────────────────────────────────────────
const FAM_UW = [
  {
    id: 'GP-#206', code: 'PDC-CR', title: 'Pressure-Depth Continuity Receipt',
    seal: 'Proposed',
    desc: 'Seals the ROV\'s full cognitive state at the moment of pressure-induced power shutdown — the subsea equivalent of PMR-CR for the humanoid domain. The receipt is sealed against NVM in a pressure-hardened store; on recovery the receipt is verified before any mission data is trusted.',
    standards: ['DNV-ST-0111', 'ISO 13628-8', 'ABS Guidance Notes for ROV Systems'],
    extension: 'Extends PMR-CR (GP-#162) with pressure-depth-domain envelope. Designed; not yet built.',
  },
  {
    id: 'GP-#207', code: 'SSM-CR', title: 'Sonar Survey Map Receipt',
    seal: 'Proposed',
    desc: 'Seals the accumulated sonar survey map (bathymetric point cloud, obstacle model, route waypoints) after every survey pass. On multi-day pipeline inspection missions, this map represents hours of autonomous sonar processing — it must survive pressure-event shutdowns without loss.',
    standards: ['ISO 13628-8', 'DNV-ST-0111 §6'],
    extension: 'Extends TRS-CR (GP-#200) from terrain (space) to sonar (subsea) domain. Designed; not yet built.',
  },
  {
    id: 'GP-#208', code: 'ACU-SR', title: 'Acoustic Communication Update Receipt',
    seal: 'Proposed',
    desc: 'At depth, RF communication is impossible. ROVs use acoustic modems (USBL, LBL) at 9.6–56 kbps. ACU-SR receipts software and model updates delivered via acoustic link — with cryptographic proof that the update reached the correct cognitive state, despite the bandwidth-limited acoustic channel.',
    standards: ['ISO 17208-1 (underwater acoustics)', 'DNV-ST-0111'],
    extension: 'Extends AUG-SR (GP-#201) from RF (space) to acoustic (subsea) update channel. Designed; not yet built.',
  },
  {
    id: 'GP-#209', code: 'PIC-CR', title: 'Pipeline Inspection Continuity Receipt',
    seal: 'Proposed',
    desc: 'Chains the full pipeline inspection session state — segments surveyed, anomalies flagged, cathodic protection readings, corrosion point coordinates — across the ROV\'s full dive cycle. A power event mid-inspection produces a receipted partial survey, not a lost one.',
    standards: ['DNV-RP-F302', 'ISO 13628-3', 'API RP 1110'],
    extension: 'Extends ETC-SR (GP-#164) to pipeline inspection session domain. Designed; not yet built.',
  },
  {
    id: 'GP-#210', code: 'PTA-SR', title: 'Pressure-Thermal Anomaly Receipt',
    seal: 'Proposed',
    desc: 'Receipts pressure and thermal anomaly readings from the ROV\'s hull sensor array. Deep-sea environments can cause sudden pressure spikes that trigger emergency shutdown — PTA-SR ensures the thermal gradient and pressure history that preceded a shutdown are part of the tamper-evident record.',
    standards: ['ISO 13628-8 §8.3', 'DNV-ST-0111'],
    extension: 'Extends SOL-CR (GP-#203) from solar events (space) to pressure-thermal events (subsea). Designed; not yet built.',
  },
  {
    id: 'GP-#211', code: 'MLM-SR', title: 'Marine Life Mapping Receipt',
    seal: 'Proposed',
    desc: 'Seals the ROV\'s accumulated marine life detection model — coral health map, protected species sighting log, benthic habitat classification — into a tamper-evident receipt chain. Environmental compliance for offshore energy operations requires proving that marine life detection data was not altered post-collection.',
    standards: ['OSPAR Convention', 'MARPOL Annex VI', 'US MMPA'],
    extension: 'Novel marine-environment compliance receipt construction. Designed; not yet built.',
  },
  {
    id: 'GP-#212', code: 'TDC-SR', title: 'Tether-Disconnect Continuity Receipt',
    seal: 'Proposed',
    desc: 'When a tether-managed ROV loses its tether (snap, entanglement, or emergency jettison), it must transition to autonomous operation immediately. TDC-SR seals the ROV\'s cognitive state at the moment of tether disconnect — enabling the autonomous mode to begin from a receipted, known-good state.',
    standards: ['DNV-ST-0111 §5', 'ISO 13628-7'],
    extension: 'Novel emergency state-transition receipt construction. Designed; not yet built.',
  },
  {
    id: 'GP-#213', code: 'MRC-SR', title: 'Mission Recovery Chain Receipt',
    seal: 'Proposed',
    desc: 'Chains the multi-dive mission state across multiple surface recovery and re-deployment cycles. A 30-day pipeline survey mission may involve 50+ individual dives. MRC-SR ensures the accumulated mission state — waypoints completed, anomalies logged, areas cleared — survives every surface recovery without loss.',
    standards: ['DNV-RP-F302 §5', 'ISO 13628-8', 'ABS Guidance Notes'],
    extension: 'Extends MSC-CR (GP-#202) from space mission to subsea mission domain. Designed; not yet built.',
  },
];

// ── Mission profiles ───────────────────────────────────────────────────────────
const MISSIONS = [
  {
    name: 'Pipeline Inspection (Offshore Oil & Gas)',
    depth: '200–3,000m',
    color: 'text-amber-400',
    conditions: 'Multi-day inspection missions. RF blackout below 50m. Pressure events from seabed current variations. Survey data loss costs $50K+ per re-dive.',
    solution: 'PIC-CR (GP-#209) chains inspection state across power events. SSM-CR (GP-#207) preserves the sonar survey map. A receipted partial survey is always preferred to a lost one.',
  },
  {
    name: 'Subsea Cable Survey (Telecom/Power)',
    depth: '50–8,000m',
    color: 'text-sky-400',
    conditions: 'Weeks-long survey missions across thousands of km. Acoustic modem bandwidth 9.6kbps limits real-time updates. Any cognitive state loss means re-surveying that cable segment.',
    solution: 'MRC-SR (GP-#213) chains the multi-dive mission state across all surface recovery cycles. ACU-SR (GP-#208) verifies model updates delivered via acoustic link.',
  },
  {
    name: 'Deep-Sea Scientific Survey (Research)',
    depth: '3,000–11,000m (Hadal)',
    color: 'text-purple-400',
    conditions: 'Extreme pressures (1,100 bar at 11,000m). Corrosion and seal failure risk. Marine life detection data is legally protected. No real-time monitoring possible.',
    solution: 'MLM-SR (GP-#211) seals marine life detection data into a tamper-evident receipt chain — required for OSPAR/MMPA compliance. PDC-CR (GP-#206) ensures cognitive state survives pressure-event shutdown.',
  },
  {
    name: 'Tethered Work-Class ROV (Emergency Intervention)',
    depth: 'Up to 6,000m',
    color: 'text-teal-400',
    conditions: 'Tether jettison is an emergency protocol. The ROV must transition to autonomous mode in milliseconds. State at jettison is the last known-good cognitive context.',
    solution: 'TDC-SR (GP-#212) seals cognitive state at the tether-disconnect trigger. PTA-SR (GP-#210) receipts the pressure/thermal conditions that caused the emergency. MRC-SR chains the recovery back to mission state.',
  },
];

function InnovCard({ inv }: { inv: typeof FAM_UW[0] }) {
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

export default function UnderwaterRov() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* Hero */}
      <section className="relative min-h-[75vh] flex items-center px-6 pt-24 pb-20 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_30%_50%,rgba(20,80,160,0.12)_0%,transparent_60%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_70%_50%,rgba(0,150,150,0.06)_0%,transparent_60%)]" />
        </div>

        <div className="relative z-10 max-w-5xl mx-auto">
          <div className="grid lg:grid-cols-2 gap-12 items-center">
            <div className="space-y-8">
              <div>
                <span className="font-mono text-[10px] uppercase tracking-widest border border-border text-muted-foreground px-3 py-1.5 inline-block mb-4">
                  Unclassified // Prototype · Guardian Posse, LLC · FAM-UW
                </span>
                <h1 className="text-5xl font-bold leading-none tracking-tight mb-3">
                  PCM<sup className="text-lime-400 font-mono text-[0.45em] tracking-wider align-super">bot</sup>
                  <span className="text-muted-foreground font-light italic font-serif"> × Underwater ROVs</span>
                </h1>
                <p className="text-lg text-muted-foreground leading-relaxed">
                  No RF connectivity at depth. No recovery crew on standby. Every cognitive state loss means a full re-dive. Depth eliminates every fallback.
                </p>
              </div>
              <div className="space-y-2 font-mono text-xs">
                {[
                  { color: 'text-lime-400', text: 'Pressure-depth cognitive seal (PDC-CR)' },
                  { color: 'text-sky-400',  text: 'Sonar survey map persistence (SSM-CR)' },
                  { color: 'text-teal-400', text: 'Acoustic update verification (ACU-SR)' },
                  { color: 'text-purple-400', text: 'Multi-dive mission chain (MRC-SR)' },
                  { color: 'text-amber-400', text: 'Tether-disconnect continuity (TDC-SR)' },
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
                    View FAM-UW <ArrowRight className="w-4 h-4" />
                  </motion.div>
                </Link>
              </div>
            </div>

            {/* Depth column animation */}
            <div className="h-96 border border-border/30 overflow-hidden">
              <DepthColumn />
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-5xl mx-auto px-6 pb-24">

        {/* Why underwater is unique */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="border-l-2 border-teal-400/30 pl-6 mb-12 space-y-3">
          <h2 className="font-serif italic text-xl">Why underwater ROVs are a distinct cognitive persistence problem</h2>
          <div className="space-y-3 text-sm text-muted-foreground leading-relaxed">
            <p>
              Space robots and underwater ROVs share the same core constraint — physical isolation from any recovery crew — but differ in the <em className="not-italic text-foreground/80">mechanism of isolation</em>. Space uses radiation and vacuum; the ocean uses pressure, salinity corrosion, and electromagnetic absorption. Below approximately 50 metres, radio waves are completely absorbed by seawater.
            </p>
            <p>
              This creates a unique problem for cognitive persistence: the ROV cannot acknowledge a state restore to any ground station until it surfaces. It must be self-verifying — carry its own receipt-verification logic and prove to itself that the restored cognitive state matches the sealed receipt, without any external authority.
            </p>
            <p>
              FAM-UW extends the PCM^bot architecture with underwater-specific primitives: pressure-event-driven sealing (PDC-CR), acoustic-channel update verification (ACU-SR), and tether-disconnect emergency continuity (TDC-SR).
            </p>
          </div>
        </motion.div>

        {/* Missions */}
        <motion.div initial="hidden" whileInView="show" variants={{ show: { transition: { staggerChildren: 0.08 } } }} viewport={{ once: true }} className="mb-12">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ Mission profiles</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {MISSIONS.map(m => (
              <motion.div key={m.name} variants={fade} className="border border-border bg-card/20 p-5 space-y-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`font-mono text-xs font-semibold ${m.color}`}>{m.name}</span>
                    <Seal label="Proposed" />
                  </div>
                  <p className="font-mono text-[9px] text-muted-foreground mt-0.5">Operating depth: {m.depth}</p>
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

        {/* FAM-UW innovations */}
        <motion.div initial="hidden" whileInView="show" variants={{ show: { transition: { staggerChildren: 0.06 } } }} viewport={{ once: true }} className="mb-12" id="innovations">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-3">§ FAM-UW innovation family — GP-#206 through GP-#213</h2>
          <p className="text-xs text-muted-foreground mb-4">All 8 innovations are <Seal label="Proposed" /> — designed, not yet built. May or may not require updates relative to this specification.</p>
          <div className="space-y-2">
            {FAM_UW.map(inv => <motion.div key={inv.id} variants={fade}><InnovCard inv={inv} /></motion.div>)}
          </div>
        </motion.div>

        {/* Standards */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="mb-10">
          <h2 className="font-mono text-xs uppercase tracking-widest text-muted-foreground mb-4">§ Standards coverage</h2>
          <div className="flex flex-wrap gap-2">
            {[
              'DNV-ST-0111 (Underwater intervention drones)',
              'ISO 13628-8 (Subsea equipment ROVs)',
              'ISO 13628-3 (Umbilical systems)',
              'ABS Guidance Notes for ROV Systems',
              'DNV-RP-F302 (Offshore pipeline inspection)',
              'API RP 1110 (Pipeline testing)',
              'ISO 17208-1 (Underwater acoustics)',
              'OSPAR Convention (Marine environment)',
              'MARPOL Annex VI (Marine pollution)',
              'US Marine Mammal Protection Act (MMPA)',
            ].map(s => (
              <span key={s} className="font-mono text-[9px] uppercase tracking-wide border border-border text-muted-foreground px-3 py-1.5">{s}</span>
            ))}
          </div>
        </motion.div>

        {/* Honest scope */}
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="border border-amber-500/30 bg-amber-500/5 p-5 space-y-3 mb-10">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
            <p className="font-mono text-[10px] uppercase tracking-widest text-amber-400">Honest scope</p>
          </div>
          <ul className="space-y-1.5 text-xs text-muted-foreground leading-relaxed">
            {[
              'All 8 FAM-UW innovations are design-stage only. No underwater hardware prototypes exist.',
              'PCM cell behavior under high hydrostatic pressure (> 100 bar) has not been characterized. The pressure-hardened NVM store (PDC-CR) is an architectural design claim only.',
              'Acoustic update verification (ACU-SR) assumes an acoustic modem with sufficient bandwidth. Real-world acoustic channel noise and multipath effects require independent testing.',
              'No ROV manufacturer, offshore energy operator, or marine research institution has adopted or validated this architecture.',
              'The depth animation is synthetic illustration only. Depth figures, pressure values, and operating conditions shown are representative, not measured.',
            ].map((item, i) => (
              <li key={i} className="flex gap-2"><span className="text-amber-400/60 shrink-0">§</span><span>{item}</span></li>
            ))}
          </ul>
        </motion.div>

        {/* CTAs */}
        <div className="flex flex-wrap gap-4">
          <Link href="/pcm-bot">
            <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-xs px-6 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
              PCM<sup className="text-[0.55em]">bot</sup> Hub <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
          <Link href="/pcm-space-robots">
            <span className="font-mono text-xs uppercase tracking-widest border border-border text-muted-foreground px-5 py-3 hover:text-foreground transition-colors cursor-pointer inline-block">
              Space Robots →
            </span>
          </Link>
          <Link href="/pcm-surgical">
            <span className="font-mono text-xs uppercase tracking-widest border border-border text-muted-foreground px-5 py-3 hover:text-foreground transition-colors cursor-pointer inline-block">
              Surgical Robots →
            </span>
          </Link>
        </div>

        <p className="font-mono text-[10px] text-muted-foreground/40 mt-10 text-center">
          Guardian Posse, LLC · GP-DOC-UW-001 · Prototype · All FAM-UW innovations: Proposed · 2026
        </p>
      </div>
    </div>
  );
}
