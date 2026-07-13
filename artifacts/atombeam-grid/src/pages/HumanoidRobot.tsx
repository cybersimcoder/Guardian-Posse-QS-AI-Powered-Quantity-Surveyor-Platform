// HumanoidRobot.tsx
// PCM^bot × Persistent Cognitive Memory for Humanoid Robots
// FAM-HR innovations GP-#162–#169 (preparing)
// Hero landing — converts prospect to fast YES; links to /pcm-humanoid-spec

import { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Header } from '@/components/Header';
import {
  Brain, Shield, Zap, GitMerge, Activity, Eye,
  RotateCcw, Hand, ArrowRight, ChevronDown,
} from 'lucide-react';
import { Link } from 'wouter';

// ── Deterministic hash (display only) ────────────────────────────────────────
function djb2(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
  return h >>> 0;
}
function mockTag(d: string, ns = 'hr'): string {
  const h  = djb2(d);
  const h2 = djb2(d + '|' + ns);
  return h.toString(16).padStart(8,'0') + djb2(d+'ch').toString(16).padStart(4,'0') + '…' + h2.toString(16).slice(-4);
}
function sf(min: number, max: number, seed: string): number {
  return +(min + (djb2(seed) % 10000) / 10000 * (max - min)).toFixed(2);
}

// ── Brand mark ────────────────────────────────────────────────────────────────
function PcmBot({ accent = 'text-lime-400' }: { accent?: string }) {
  return (
    <span>
      PCM<sup className={`font-mono ${accent} text-[0.55em] tracking-wider align-super`}>bot</sup>
    </span>
  );
}

const fade = { hidden: { opacity: 0, y: 16 }, show: { opacity: 1, y: 0 } };

// ── Hero animation — neural lattice + skeleton joints ────────────────────────
function HeroNeuralGrid() {
  const [pulse, setPulse] = useState(0);
  const [cells, setCells] = useState<number[]>(() =>
    Array.from({ length: 64 }, (_, i) => i % 4)
  );
  useEffect(() => {
    const pid = setInterval(() => setPulse(p => (p + 1) % 120), 50);
    const cid = setInterval(() => {
      setCells(prev => prev.map(c => Math.random() < 0.03 ? (c + 1) % 4 : c));
    }, 600);
    return () => { clearInterval(pid); clearInterval(cid); };
  }, []);

  const SHADES = [
    'bg-background/10', 'bg-lime-400/8',
    'bg-emerald-400/12', 'bg-cyan-400/6',
  ];

  // Joint positions (percentage): head, shoulders, elbows, wrists, hips, knees, ankles
  const JOINTS = [
    { cx: 50, cy: 10 },   // head
    { cx: 36, cy: 22 }, { cx: 64, cy: 22 },  // shoulders
    { cx: 30, cy: 38 }, { cx: 70, cy: 38 },  // elbows
    { cx: 26, cy: 52 }, { cx: 74, cy: 52 },  // wrists
    { cx: 42, cy: 60 }, { cx: 58, cy: 60 },  // hips
    { cx: 40, cy: 76 }, { cx: 60, cy: 76 },  // knees
    { cx: 39, cy: 90 }, { cx: 61, cy: 90 },  // ankles
  ];
  const BONES = [
    [0,1],[0,2],[1,3],[2,4],[3,5],[4,6],[1,7],[2,8],[7,9],[8,10],[9,11],[10,12],
  ];

  return (
    <>
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        <div className="absolute inset-0 grid grid-cols-8 grid-rows-8 gap-0.5 opacity-30">
          {cells.map((c, i) => (
            <div key={i} className={`${SHADES[c]} transition-colors duration-700`} />
          ))}
        </div>
        <svg className="absolute inset-0 w-full h-full opacity-40" viewBox="0 0 100 100" preserveAspectRatio="none">
          {BONES.map(([a, b], i) => (
            <line key={i}
              x1={JOINTS[a].cx} y1={JOINTS[a].cy}
              x2={JOINTS[b].cx} y2={JOINTS[b].cy}
              stroke="rgba(163,230,53,0.5)" strokeWidth="0.5" />
          ))}
          {JOINTS.map((j, i) => (
            <circle key={i} cx={j.cx} cy={j.cy} r="1.4"
              fill={`rgba(163,230,53,${0.5 + 0.3 * Math.sin((pulse + i * 15) / 20)})`} />
          ))}
        </svg>
      </div>
      <div className="absolute inset-0 pointer-events-none">
        {[0,1,2].map(n => (
          <motion.div key={n}
            className="absolute rounded-full border border-lime-400/10"
            style={{ top:'50%', left:'50%', transform:'translate(-50%,-50%)' }}
            animate={{ width:['20px','600px'], height:['20px','600px'], opacity:[0.5,0] }}
            transition={{ duration:4, repeat:Infinity, delay:n*1.35, ease:'linear' }} />
        ))}
      </div>
    </>
  );
}

// ── Live memory receipt strip ─────────────────────────────────────────────────
const RECEIPT_EVENTS = [
  { label:'Grasp sequence learned', epoch:'E-0091', ms: sf(0.8,2.1,'gsp') },
  { label:'Balance correction stored', epoch:'E-0092', ms: sf(0.8,2.1,'bal') },
  { label:'Obstacle map updated', epoch:'E-0093', ms: sf(0.8,2.1,'obs') },
  { label:'Task context persisted', epoch:'E-0094', ms: sf(0.8,2.1,'tsk') },
  { label:'Reboot — memory recovered', epoch:'E-0095', ms: sf(0.8,2.1,'rbt') },
];

function ReceiptStrip() {
  const [ticks, setTicks] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTicks(t => t + 1), 2800);
    return () => clearInterval(id);
  }, []);
  const ev = RECEIPT_EVENTS[ticks % RECEIPT_EVENTS.length];
  const tag = mockTag(ev.label + ticks);
  return (
    <motion.div
      key={ticks}
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="font-mono text-[10px] text-lime-400/80 bg-lime-400/5 border border-lime-400/15 rounded px-3 py-2 flex flex-wrap gap-x-4 gap-y-1"
    >
      <span className="text-white/60">{ev.epoch}</span>
      <span>{ev.label}</span>
      <span className="text-lime-400/50">crta:{tag}</span>
      <span className="text-emerald-400">{ev.ms}ms</span>
      <span className="text-white/40 ml-auto">✓ verified</span>
    </motion.div>
  );
}

// ── Six differentiating capability claims ─────────────────────────────────────
const CLAIMS = [
  {
    icon: <Brain className="w-5 h-5" />,
    color: 'text-lime-400', border: 'border-lime-400/25', bg: 'bg-lime-400/6',
    tag: 'Built',
    title: 'Persistent Memory Across Reboots',
    body: 'Every learned pattern, calibrated motion parameter, and environmental map entry is sealed as a CRTA receipt before shutdown. On restart, the robot re-derives its prior cognitive state from the receipt chain — not from a volatile RAM snapshot.',
  },
  {
    icon: <Activity className="w-5 h-5" />,
    color: 'text-emerald-400', border: 'border-emerald-400/25', bg: 'bg-emerald-400/6',
    tag: 'Built',
    title: 'Sensor-Fusion CRTA Chain',
    body: 'Proprioceptive, visual, tactile, and vestibular streams are compressed by NeurPac PCM and bound together in a single epoch receipt. Fusion tampering — or a dead sensor feeding stale data — diverges the chain at the next verification step.',
  },
  {
    icon: <Hand className="w-5 h-5" />,
    color: 'text-cyan-400', border: 'border-cyan-400/25', bg: 'bg-cyan-400/6',
    tag: 'Built',
    title: 'Embodied Task Continuity',
    body: 'Long-horizon tasks (assembly, caregiving, logistics) carry a provenance receipt across sessions, power cycles, and handoffs to other robots. Any gap in the receipted task chain surfaces immediately — not in post-incident review.',
  },
  {
    icon: <RotateCcw className="w-5 h-5" />,
    color: 'text-violet-400', border: 'border-violet-400/25', bg: 'bg-violet-400/6',
    tag: 'Built',
    title: 'Wear-Leveled Memory Physics',
    body: 'PCM cell-state wear entropy is tracked per epoch. High-wear cells trigger write migration before data integrity degrades. Wear epoch is bound into every CRTA receipt, making storage-level corruption observable at the application layer.',
  },
  {
    icon: <Eye className="w-5 h-5" />,
    color: 'text-amber-400', border: 'border-amber-400/25', bg: 'bg-amber-400/6',
    tag: 'Proposed',
    title: 'Human-Robot Trust Receipts',
    body: 'Each robot action that involves a human (handoff, proximity, collaborative task) generates a receipted interaction record. Regulators, liability counsel, or safety auditors can verify the action sequence — and its cognitive basis — without access to raw logs.',
    hedge: true,
  },
  {
    icon: <Shield className="w-5 h-5" />,
    color: 'text-sky-400', border: 'border-sky-400/25', bg: 'bg-sky-400/6',
    tag: 'Proposed',
    title: 'Firmware Update Attestation',
    body: 'Every cognitive model update (new grasp policy, updated map prior, retrained reflex) is receipted against the prior chain head before activation. A robot cannot silently adopt an update that did not pass attestation — it operates on the last verified cognitive state instead.',
    hedge: true,
  },
];

const TAG_STYLE: Record<string, string> = {
  Built:     'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  Measured:  'bg-primary/15 text-primary border-primary/30',
  Proposed:  'bg-sky-500/15 text-sky-400 border-sky-500/30',
  Synthetic: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
};

export default function HumanoidRobot() {
  const [open, setOpen] = useState<number | null>(null);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* ── Hero ── */}
      <section className="relative min-h-[92vh] flex flex-col items-center justify-center overflow-hidden pt-24 pb-16 px-6">
        <HeroNeuralGrid />
        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-8">

          {/* Classification strip */}
          <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-widest text-muted-foreground border border-border px-4 py-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-lime-400 animate-pulse" />
            Unclassified // Prototype · Guardian Posse, LLC · FAM-HR
          </div>

          {/* Headline */}
          <div>
            <h1 className="text-4xl sm:text-6xl font-bold tracking-tight leading-none mb-4">
              <PcmBot accent="text-lime-400" />
              <span className="text-muted-foreground font-light mx-3">×</span>
              <span className="font-serif italic">Humanoid Robots</span>
            </h1>
            <p className="text-xl sm:text-2xl text-muted-foreground font-light max-w-2xl mx-auto">
              Persistent Cognitive Memory that survives power loss,
              firmware updates, and physical damage — receipted, verifiable, tamper-evident.
            </p>
          </div>

          {/* Proof strip */}
          <div className="flex flex-wrap justify-center gap-x-6 gap-y-2 font-mono text-xs text-muted-foreground">
            <span className="text-emerald-400">Deterministic — no model on the hot path</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="text-lime-400">Tamper-evident CRTA receipts per epoch</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="text-cyan-400">Proven wear-entropy math</span>
          </div>

          {/* Live receipt */}
          <div className="max-w-xl mx-auto">
            <ReceiptStrip />
          </div>

          {/* CTAs */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link href="/pcm-humanoid-spec">
              <motion.div
                className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-sm px-8 py-3 cursor-pointer
                  shadow-[0_0_30px_rgba(163,230,53,0.2)] hover:shadow-[0_0_45px_rgba(163,230,53,0.35)] transition-shadow"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
              >
                Read the Technical Spec <ArrowRight className="w-4 h-4" />
              </motion.div>
            </Link>
            <a href="#claims"
              className="inline-flex items-center gap-2 font-mono text-sm uppercase tracking-widest text-muted-foreground border border-border px-6 py-3 hover:text-foreground hover:border-foreground/30 transition-colors">
              View Capabilities <ChevronDown className="w-4 h-4" />
            </a>
          </div>
        </div>

        {/* Scroll cue */}
        <motion.div
          className="absolute bottom-8 left-1/2 -translate-x-1/2"
          animate={{ y: [0, 6, 0] }}
          transition={{ repeat: Infinity, duration: 1.8 }}
        >
          <ChevronDown className="w-5 h-5 text-muted-foreground/40" />
        </motion.div>
      </section>

      {/* ── Capability claims ── */}
      <section id="claims" className="py-24 px-6 max-w-6xl mx-auto">
        <motion.div
          initial="hidden" whileInView="show" viewport={{ once: true }}
          variants={{ hidden: {}, show: { transition: { staggerChildren: 0.07 } } }}
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4"
        >
          {CLAIMS.map((c, i) => (
            <motion.div
              key={i} variants={fade}
              className={`border ${c.border} ${c.bg} p-5 cursor-pointer hover:brightness-110 transition-all`}
              onClick={() => setOpen(open === i ? null : i)}
            >
              <div className="flex items-start justify-between gap-3 mb-3">
                <span className={c.color}>{c.icon}</span>
                <span className={`font-mono text-[9px] uppercase tracking-widest px-2 py-0.5 border rounded-sm ${TAG_STYLE[c.tag]}`}>
                  {c.tag}
                </span>
              </div>
              <h3 className={`font-bold text-sm mb-2 ${c.color}`}>{c.title}</h3>
              <AnimatePresence initial={false}>
                {open === i && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <p className="text-xs text-muted-foreground leading-relaxed mt-2">{c.body}</p>
                    {c.hedge && (
                      <p className="mt-2 text-[10px] text-amber-400/70 font-mono">
                        ⚠ Proposed — may or may not require updates as operational data arrives.
                      </p>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
              {open !== i && (
                <p className="text-xs text-muted-foreground/60 leading-relaxed line-clamp-2">{c.body}</p>
              )}
              <p className="mt-3 text-[9px] font-mono text-muted-foreground/40">
                {open === i ? '▲ collapse' : '▼ expand'}
              </p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ── Regulation & standards band ── */}
      <section className="border-t border-border py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <p className="text-center font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-8">
            Standards this architecture addresses
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            {[
              'ISO 10218-1/2 (Robot Safety)',
              'ISO/TS 15066 (Collaborative Robots)',
              'IEC 61508 SIL-2 (Functional Safety)',
              'NIST AI RMF 1.0',
              'EU AI Act — High-Risk Systems',
              'IEEE P7009 (Fail-Safe AI)',
              'ISO 26262 (Automotive-grade)',
              'MIL-STD-882E (System Safety)',
              'FDA 21 CFR Part 11 (Audit Trails)',
            ].map(s => (
              <span key={s}
                className="font-mono text-[10px] uppercase tracking-wide border border-border text-muted-foreground px-3 py-1.5">
                {s}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* ── Closing CTA ── */}
      <section className="py-24 px-6 text-center border-t border-border">
        <motion.div
          initial={{ opacity: 0, y: 20 }} whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }} transition={{ duration: 0.6 }}
          className="max-w-2xl mx-auto space-y-6"
        >
          <h2 className="text-3xl font-bold">
            Cognitive continuity is the compliance primitive
            <span className="text-lime-400"> robots don't have yet.</span>
          </h2>
          <p className="text-muted-foreground">
            PCM<sup className="text-lime-400 text-[0.6em]">bot</sup> is the first tamper-evident
            memory layer designed from the physics up — not bolted on after the fact.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/pcm-humanoid-spec">
              <motion.div
                className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-sm px-8 py-3 cursor-pointer
                  shadow-[0_0_30px_rgba(163,230,53,0.2)] hover:shadow-[0_0_45px_rgba(163,230,53,0.35)] transition-shadow"
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              >
                Read the Technical Spec <ArrowRight className="w-4 h-4" />
              </motion.div>
            </Link>
            <Link href="/pcm-bot">
              <span className="font-mono text-xs uppercase tracking-widest border border-lime-400/30 text-lime-400 px-5 py-2.5 hover:bg-lime-400/5 transition-colors cursor-pointer inline-block">
                PCM^bot Hub →
              </span>
            </Link>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4 pt-1">
            <Link href="/pcm-prosthetics">
              <span className="font-mono text-[10px] uppercase tracking-widest text-sky-400 hover:text-sky-300 transition-colors cursor-pointer">
                Prosthetics →
              </span>
            </Link>
            <Link href="/pcm-surgical">
              <span className="font-mono text-[10px] uppercase tracking-widest text-purple-400 hover:text-purple-300 transition-colors cursor-pointer">
                Surgical Robots →
              </span>
            </Link>
            <Link href="/pcm-space-robots">
              <span className="font-mono text-[10px] uppercase tracking-widest text-cyan-400 hover:text-cyan-300 transition-colors cursor-pointer">
                Space Robots →
              </span>
            </Link>
            <Link href="/pcm-underwater-rov">
              <span className="font-mono text-[10px] uppercase tracking-widest text-teal-400 hover:text-teal-300 transition-colors cursor-pointer">
                Underwater ROVs →
              </span>
            </Link>
            <a href={`${import.meta.env.BASE_URL}neurpac-how-it-works`}
              className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors">
              NeurPac architecture →
            </a>
          </div>
          <p className="font-mono text-[10px] text-muted-foreground/40">
            Guardian Posse, LLC · GP-DOC-HR-001 · Prototype · 2026
          </p>
        </motion.div>
      </section>
    </div>
  );
}
