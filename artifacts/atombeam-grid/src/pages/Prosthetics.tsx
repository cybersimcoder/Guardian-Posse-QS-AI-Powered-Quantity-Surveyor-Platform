// Prosthetics.tsx
// PCM × Persistent Cognitive Memory for Prosthetics
// A prosthetic limb that learns your motor patterns must remember them across every battery swap.
// FAM-PR innovations GP-#170–#177 (preparing)
// GP-DOC-PR-001 · Revision 01 · 2026-07-13 · Status: Prototype

import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Header } from '@/components/Header';
import { Link } from 'wouter';
import {
  ArrowLeft, ArrowRight, ChevronDown, ChevronUp,
  Hand, Brain, Zap, Shield, Activity, Heart,
} from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 14 }, show: { opacity: 1, y: 0 } };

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

// ── Animated EMG waveform ────────────────────────────────────────────────────
function EmgWave({ active }: { active: boolean }) {
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setPhase(p => (p + 1) % 200), 30);
    return () => clearInterval(id);
  }, [active]);

  const W = 320; const H = 60;
  const pts = Array.from({ length: W }, (_, x) => {
    const t = (x + phase * 2) / W;
    const y = H / 2
      - Math.sin(t * Math.PI * 8) * 12
      - Math.sin(t * Math.PI * 3 + 1) * 6
      - (Math.abs(Math.sin(t * Math.PI * 20)) > 0.95 ? 18 : 0);
    return `${x},${y}`;
  }).join(' ');

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" style={{ height: H }}>
      <polyline points={pts} fill="none" stroke="rgb(163,230,53)" strokeWidth="1.5" opacity={active ? 0.9 : 0.2} />
      <line x1="0" y1={H / 2} x2={W} y2={H / 2} stroke="rgb(163,230,53)" strokeWidth="0.3" opacity="0.2" />
    </svg>
  );
}

// ── Innovations ───────────────────────────────────────────────────────────────
const FAM_PR = [
  {
    id: 'GP-#170', code: 'LMP-CR', title: 'Learned Motor Pattern Receipt',
    seal: 'Proposed',
    desc: 'Seals the prosthetic\'s learned motor-pattern codebook into a tamper-evident receipt before every battery change. On reconnect, the receipt is verified against NVM contents — the limb resumes the exact movement vocabulary it had before power loss.',
    standards: ['ISO 13485', 'IEC 62304 Class C'],
    extension: 'LMP-CR extends PMR-CR (GP-#162) with an EMG-signal-domain envelope. Designed; not yet built.',
  },
  {
    id: 'GP-#171', code: 'MCA-SR', title: 'Motor Calibration Archive Receipt',
    seal: 'Proposed',
    desc: 'Archives the full calibration state (grasp force profiles, wrist rotation limits, thumb opposition mapping) into a CRTA chain. Each clinical calibration session generates an immutable receipt — enabling remote audit and regression detection.',
    standards: ['FDA 21 CFR Part 11', 'ISO 13485'],
    extension: 'Extends WEL-SR (GP-#165) with clinical-session binding. Designed; not yet built.',
  },
  {
    id: 'GP-#172', code: 'EMG-CR', title: 'EMG Signal Map Receipt',
    seal: 'Proposed',
    desc: 'Binds the user\'s EMG electrode placement geometry and signal-to-motion mapping into the receipt chain. Detects electrode drift (a common failure mode for amputees) by comparing live EMG patterns to the receipted baseline.',
    standards: ['IEC 60601-1', 'IEC 62304'],
    extension: 'Novel envelope for EMG-domain biometric binding. Designed; not yet built.',
  },
  {
    id: 'GP-#173', code: 'ADR-SR', title: 'Adaptation Delta Receipt',
    seal: 'Proposed',
    desc: 'Receipts each incremental learning update to the motor pattern codebook. Enables a prosthetist to audit exactly what changed between appointments — which grasps improved, which degraded, and whether an unexpected drift occurred.',
    standards: ['FDA SaMD Guidance 2021', 'ISO 42001 §8.3'],
    extension: 'Extends LWQP (GP-#57) to the prosthetic-adaptation domain. Designed; not yet built.',
  },
  {
    id: 'GP-#174', code: 'PSC-CR', title: 'Prosthetic Session Continuity Receipt',
    seal: 'Proposed',
    desc: 'Chains task provenance across multiple wear sessions. Enables a prosthetic to track long-horizon adaptation (e.g., "first violin practice session after limb loss → 6-month progression") without losing context across battery cycles or device swaps.',
    standards: ['IEC 62304', 'HIPAA audit requirements'],
    extension: 'Extends ETC-SR (GP-#164) to the prosthetic session domain. Designed; not yet built.',
  },
  {
    id: 'GP-#175', code: 'WPS-SR', title: 'Wear Pattern Synthesis Receipt',
    seal: 'Proposed',
    desc: 'Synthesizes wear patterns across the prosthetic\'s actuator array into a maintenance-prediction receipt. Surfaces which actuators are approaching end-of-life BEFORE failure — enabling proactive replacement scheduling rather than reactive repair.',
    standards: ['ISO 13485 §8.5', 'ISO 14971'],
    extension: 'Extends WEL-SR (GP-#165) with a multi-actuator synthesis layer. Designed; not yet built.',
  },
  {
    id: 'GP-#176', code: 'BFR-SR', title: 'Biometric Fidelity Receipt',
    seal: 'Proposed',
    desc: 'Receipts the fidelity of the prosthetic\'s motor response relative to the user\'s intended motion (as derived from EMG intent signals). A degrading fidelity receipt is a early-warning signal for both hardware wear and EMG electrode drift.',
    standards: ['IEC 60601-2-10', 'ISO 13485'],
    extension: 'Novel biometric-fidelity chain construction. Designed; not yet built.',
  },
  {
    id: 'GP-#177', code: 'FDA-CR', title: 'FDA Class III Compliance Receipt',
    seal: 'Proposed',
    desc: 'Cross-maps the full FAM-PR receipt chain to FDA Class III predicate device requirements (21 CFR 820, PMA pathway) and the 2021 SaMD AI/ML action plan predetermined change control plan (PCCP). Every in-field adaptation event is evidenced against PCCP obligations.',
    standards: ['FDA 21 CFR 820', 'FDA SaMD Guidance', 'ISO 14971'],
    extension: 'Compliance bridge extending FDA-CR (GP-#161) from medical devices to adaptive prosthetics. Designed; not yet built.',
  },
];

// ── Problem domains ───────────────────────────────────────────────────────────
const DOMAINS = [
  {
    title: 'Upper-limb amputee — learned grasp vocabulary',
    icon: <Hand className="w-4 h-4" />,
    color: 'text-lime-400',
    problem: 'A transradial amputee spends 6–8 weeks teaching their prosthetic hand 15 distinct grasps. Battery dies. All learned mappings revert to factory defaults. The patient starts over.',
    solution: 'LMP-CR (GP-#170) seals the full 15-grasp codebook before shutdown. On reconnect, the codebook is restored byte-identically. No retraining. The prosthetic wakes up knowing every grip the patient taught it.',
    seal: 'Proposed',
  },
  {
    title: 'Musician — fine motor precision memory',
    icon: <Activity className="w-4 h-4" />,
    color: 'text-sky-400',
    problem: 'A pianist with a prosthetic hand calibrates micro-force profiles for 88 key velocities. This calibration takes months to converge. A battery swap mid-performance tour resets those profiles.',
    solution: 'MCA-SR (GP-#171) archives the full 88-key force profile into a CRTA receipt chain. The receipt is verifiable by the patient\'s clinician remotely — detecting any drift between touring sessions.',
    seal: 'Proposed',
  },
  {
    title: 'Child amputee — longitudinal adaptation tracking',
    icon: <Brain className="w-4 h-4" />,
    color: 'text-purple-400',
    problem: 'A child\'s prosthetic must adapt continuously over years as they grow and develop. Without PSC-CR, each clinical appointment is an isolated snapshot. The practitioner cannot see the longitudinal adaptation arc.',
    solution: 'PSC-CR (GP-#174) + ADR-SR (GP-#173) chain every session\'s learning delta into a multi-year receipt ledger. The practitioner sees exactly what adapted, when, and at what rate — across every battery cycle and device swap over the child\'s lifetime.',
    seal: 'Proposed',
  },
  {
    title: 'Active duty veteran — field reliability',
    icon: <Shield className="w-4 h-4" />,
    color: 'text-emerald-400',
    problem: 'A combat veteran\'s prosthetic limb must function reliably in extreme environments: dust, moisture, rapid temperature swings, improvised charging. Battery failures are expected. Cognitive state loss is not acceptable.',
    solution: 'WPS-SR (GP-#175) predicts actuator wear-out before field failure. LMP-CR (GP-#170) + BFR-SR (GP-#176) verify that every power-on restores the exact motor vocabulary — and immediately flags any fidelity degradation.',
    seal: 'Proposed',
  },
];

// ── Claim cards ───────────────────────────────────────────────────────────────
function ClaimCard({ inv }: { inv: typeof FAM_PR[0] }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="border border-border bg-card/20 overflow-hidden">
      <button className="w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-muted/5 transition-colors" onClick={() => setOpen(o => !o)}>
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span className="font-mono text-xs text-lime-400 font-semibold">{inv.id}</span>
            <span className="font-mono text-[10px] text-muted-foreground">{inv.code}</span>
            <Seal label={inv.seal} />
          </div>
          <p className="font-mono text-xs text-foreground">{inv.title}</p>
        </div>
        <span className="shrink-0 text-muted-foreground mt-0.5">
          {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </span>
      </button>
      {open && (
        <div className="border-t border-border px-4 py-3 space-y-2.5 bg-card/10">
          <p className="text-xs text-muted-foreground leading-relaxed">{inv.desc}</p>
          <div className="flex flex-wrap gap-1.5">
            {inv.standards.map(s => (
              <span key={s} className="font-mono text-[9px] border border-border/60 text-muted-foreground/70 px-1.5 py-0.5">{s}</span>
            ))}
          </div>
          <p className="text-[10px] font-mono text-amber-400/70 border-l border-amber-400/30 pl-3 leading-relaxed">↳ {inv.extension}</p>
        </div>
      )}
    </div>
  );
}

export default function Prosthetics() {
  const [emgActive, setEmgActive] = useState(true);

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header />

      {/* Hero */}
      <section className="relative min-h-[70vh] flex items-center px-6 pt-24 pb-20 overflow-hidden">
        <div className="absolute inset-0 pointer-events-none">
          {/* Subtle limb/circuit pattern */}
          <svg className="absolute inset-0 w-full h-full opacity-5" viewBox="0 0 800 600" preserveAspectRatio="xMidYMid slice">
            {Array.from({ length: 12 }, (_, i) => (
              <line key={i}
                x1={50 + i * 65} y1={0} x2={50 + i * 65} y2={600}
                stroke="rgb(163,230,53)" strokeWidth="0.5" strokeDasharray="4 12"
              />
            ))}
            {Array.from({ length: 8 }, (_, i) => (
              <line key={i}
                x1={0} y1={40 + i * 75} x2={800} y2={40 + i * 75}
                stroke="rgb(163,230,53)" strokeWidth="0.3" strokeDasharray="3 15"
              />
            ))}
            {/* Arm silhouette nodes */}
            {[[400,120],[400,200],[360,280],[440,280],[350,370],[450,370],[345,460],[455,460]].map(([x,y],i) => (
              <circle key={i} cx={x} cy={y} r="5" fill="rgb(163,230,53)" opacity="0.4" />
            ))}
            {[[400,120],[400,200],[360,280],[440,280],[350,370],[450,370],[345,460],[455,460]].slice(0,-1).map(([x1,y1], i, arr) => {
              const [x2, y2] = arr[i+1] ?? arr[i];
              return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgb(163,230,53)" strokeWidth="1" opacity="0.2" />;
            })}
          </svg>
        </div>

        <div className="relative z-10 max-w-4xl mx-auto text-center space-y-8">
          <div className="space-y-1">
            <span className="font-mono text-[10px] uppercase tracking-widest border border-border text-muted-foreground px-3 py-1.5 inline-block">
              Unclassified // Prototype · Guardian Posse, LLC · FAM-PR
            </span>
          </div>

          <h1 className="text-5xl font-bold leading-none tracking-tight">
            PCM<sup className="text-lime-400 font-mono text-[0.45em] tracking-wider align-super">bot</sup>
            <span className="text-muted-foreground font-light italic font-serif"> × Prosthetics</span>
          </h1>

          <p className="text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed">
            A prosthetic limb that learns your motor patterns must remember them across every battery swap.
            Tamper-evident cognitive persistence for adaptive prosthetics.
          </p>

          <div className="flex flex-wrap justify-center gap-x-8 gap-y-2 font-mono text-xs text-muted-foreground">
            <span className="text-lime-400">Motor patterns survive power loss</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="text-sky-400">Byte-identical calibration restore</span>
            <span className="text-muted-foreground/30">·</span>
            <span className="text-purple-400">Longitudinal adaptation receipt chain</span>
          </div>

          {/* Live EMG strip */}
          <div className="max-w-lg mx-auto border border-border bg-card/30 px-4 pt-3 pb-2 space-y-1">
            <div className="flex items-center justify-between">
              <p className="font-mono text-[9px] uppercase tracking-widest text-muted-foreground">EMG intent signal</p>
              <button
                onClick={() => setEmgActive(a => !a)}
                className={`font-mono text-[9px] px-2 py-0.5 border rounded-sm transition-colors ${emgActive ? 'border-emerald-500/40 text-emerald-400' : 'border-border text-muted-foreground'}`}
              >
                {emgActive ? '● live' : '○ paused'}
              </button>
            </div>
            <EmgWave active={emgActive} />
            <p className="font-mono text-[8px] text-muted-foreground/40">Synthetic EMG data · LMP-CR receipting every 50ms</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4 pt-2">
            <Link href="#innovations">
              <motion.div
                className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-sm px-8 py-3 cursor-pointer"
                whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}
              >
                View Innovations <ArrowRight className="w-4 h-4" />
              </motion.div>
            </Link>
          </div>
        </div>
      </section>

      {/* Problem domains */}
      <section className="border-t border-border py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="text-center mb-10">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-2">§ Real-world problems this solves</p>
            <h2 className="font-serif italic text-2xl">The problem of forgetting</h2>
          </motion.div>
          <motion.div
            initial="hidden" whileInView="show"
            variants={{ show: { transition: { staggerChildren: 0.1 } } }}
            viewport={{ once: true }}
            className="grid md:grid-cols-2 gap-4"
          >
            {DOMAINS.map(d => (
              <motion.div key={d.title} variants={fade} className="border border-border bg-card/20 p-5 space-y-3">
                <div className="flex items-center gap-2">
                  <span className={d.color}>{d.icon}</span>
                  <h3 className="font-mono text-xs font-semibold text-foreground">{d.title}</h3>
                  <Seal label={d.seal} />
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-red-400 mb-1">Problem</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{d.problem}</p>
                </div>
                <div>
                  <p className="font-mono text-[9px] uppercase tracking-widest text-emerald-400 mb-1">PCM^bot response</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">{d.solution}</p>
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* FAM-PR innovations */}
      <section id="innovations" className="border-t border-border py-16 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="mb-6">
            <p className="font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-1">§ FAM-PR Innovation family</p>
            <h2 className="font-serif italic text-2xl">GP-#170 through GP-#177</h2>
            <p className="text-sm text-muted-foreground mt-2">All 8 innovations are in <Seal label="Proposed" /> stage — designed, not yet built. May or may not require updates relative to this specification. Patents filed 2026-07-13, pending USPTO examination.</p>
          </motion.div>
          <motion.div
            initial="hidden" whileInView="show"
            variants={{ show: { transition: { staggerChildren: 0.06 } } }}
            viewport={{ once: true }}
            className="space-y-2"
          >
            {FAM_PR.map(inv => <motion.div key={inv.id} variants={fade}><ClaimCard inv={inv} /></motion.div>)}
          </motion.div>
        </div>
      </section>

      {/* Standards */}
      <section className="border-t border-border py-12 px-6">
        <div className="max-w-5xl mx-auto">
          <p className="text-center font-mono text-[10px] uppercase tracking-widest text-muted-foreground mb-6">Standards this architecture addresses</p>
          <div className="flex flex-wrap justify-center gap-3">
            {[
              'ISO 13485 (Medical device QMS)',
              'IEC 62304 Class C (Medical software)',
              'IEC 60601-1 (Electrical medical equipment)',
              'ISO 14971 (Risk management)',
              'FDA 21 CFR 820 (QSR)',
              'FDA 21 CFR Part 11 (Audit trails)',
              'FDA SaMD AI/ML Guidance 2021',
              'ISO/IEC 42001 §8.3 (AI lifecycle)',
              'HIPAA Security Rule (audit)',
            ].map(s => (
              <span key={s} className="font-mono text-[9px] uppercase tracking-wide border border-border text-muted-foreground px-3 py-1.5">{s}</span>
            ))}
          </div>
        </div>
      </section>

      {/* Closing CTA */}
      <section className="border-t border-border py-20 px-6 text-center">
        <motion.div initial="hidden" whileInView="show" variants={fade} viewport={{ once: true }} className="max-w-2xl mx-auto space-y-6">
          <h2 className="text-3xl font-bold">
            The limb that learns should never
            <span className="text-lime-400"> forget.</span>
          </h2>
          <p className="text-muted-foreground">
            PCM<sup className="text-lime-400 text-[0.6em]">bot</sup> is the first tamper-evident memory layer designed for adaptive prosthetics — from the physics up, not bolted on after the fact.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/pcm-humanoid">
              <span className="inline-flex items-center gap-2 bg-lime-400 text-black font-bold font-mono uppercase tracking-widest text-sm px-8 py-3 cursor-pointer hover:bg-lime-300 transition-colors">
                PCM<sup className="text-[0.55em]">bot</sup> Family <ArrowRight className="w-4 h-4" />
              </span>
            </Link>
            <Link href="/pcm-surgical">
              <span className="font-mono text-xs uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors cursor-pointer">
                Surgical Robots →
              </span>
            </Link>
          </div>
          <p className="font-mono text-[10px] text-muted-foreground/40">
            Guardian Posse, LLC · GP-DOC-PR-001 · Prototype · All FAM-PR innovations: Proposed · 2026
          </p>
        </motion.div>
      </section>
    </div>
  );
}
