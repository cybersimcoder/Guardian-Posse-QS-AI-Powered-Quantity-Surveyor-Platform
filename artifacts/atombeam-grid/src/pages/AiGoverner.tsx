import { Link } from 'wouter';
import { motion } from 'framer-motion';
import { Shield, Cpu, FileCheck, ArrowRight, ExternalLink, Lock, Zap, Globe } from 'lucide-react';

const fade = { hidden: { opacity: 0, y: 20 }, show: { opacity: 1, y: 0 } };
const stagger = { show: { transition: { staggerChildren: 0.1 } } };

// ── Brand color tokens ────────────────────────────────────────────────────────
// AIGoverner primary: violet  #8B5CF6
// VeriGate accent:   cyan    #00E5FF
// Nucleus accent:    gold    #F2A900

export default function AiGoverner() {
  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* ── HERO ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden pt-36 pb-24 px-6">
        {/* Background glow */}
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[500px] rounded-full bg-violet-600/10 blur-[120px]" />
          <div className="absolute top-20 left-1/4 w-[400px] h-[300px] rounded-full bg-cyan-500/5 blur-[80px]" />
          <div className="absolute top-20 right-1/4 w-[400px] h-[300px] rounded-full bg-amber-500/5 blur-[80px]" />
        </div>

        <div className="container mx-auto max-w-5xl relative z-10">
          <motion.div
            variants={stagger}
            initial="hidden"
            animate="show"
            className="text-center"
          >
            {/* Domain pill */}
            <motion.div variants={fade} className="inline-flex items-center gap-2 mb-8">
              <a
                href="https://aigoverner.com/atombeam-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-violet-500/40 bg-violet-500/10 text-[11px] font-mono font-bold text-violet-300 uppercase tracking-widest hover:bg-violet-500/20 transition-all"
              >
                <Globe className="w-3 h-3" />
                aigoverner.com
                <ExternalLink className="w-2.5 h-2.5 opacity-60" />
              </a>
            </motion.div>

            {/* Brand lockup */}
            <motion.div variants={fade} className="mb-6">
              <div className="inline-flex items-baseline gap-1">
                <span
                  className="text-[72px] md:text-[96px] font-black tracking-tight leading-none"
                  style={{
                    background: 'linear-gradient(135deg, #8B5CF6 0%, #A78BFA 40%, #C4B5FD 70%, #8B5CF6 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    backgroundClip: 'text',
                    filter: 'drop-shadow(0 0 40px rgba(139,92,246,0.4))',
                  }}
                >
                  AI Governer
                </span>
                <sup
                  className="text-[18px] font-black font-mono tracking-widest"
                  style={{ color: '#00E5FF', lineHeight: 1 }}
                >
                  RTOS
                </sup>
              </div>
            </motion.div>

            {/* Tagline */}
            <motion.p
              variants={fade}
              className="text-2xl md:text-3xl font-light text-white/90 mb-4 leading-snug"
            >
              The complete end-to-end AI governance platform.
            </motion.p>
            <motion.p
              variants={fade}
              className="text-base text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-10"
            >
              Every AI action. Every AI decision. Every AI output. Receipted, sealed, and chained — 
              at RTOS speed, from the edge to the cloud, across every domain we operate in today.
            </motion.p>

            {/* CTAs */}
            <motion.div variants={fade} className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="https://aigoverner.com/atombeam-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider transition-all"
                style={{ background: '#8B5CF6', color: '#fff' }}
              >
                Visit AI Governer ↗
              </a>
              <Link
                href="/ai-governer-cyber"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-red-500/40 text-red-300 hover:bg-red-500/10 transition-all"
              >
                Cyber Stack
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/ai-governance-chain"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-violet-500/40 text-violet-300 hover:bg-violet-500/10 transition-all"
              >
                See the Chain
                <ArrowRight className="w-4 h-4" />
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── ARCHITECTURE DIAGRAM ─────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.6 }}
          >
            <p className="text-[10px] font-mono uppercase tracking-[0.3em] text-violet-400/70 text-center mb-2">Architecture</p>
            <h2 className="text-3xl font-bold text-center mb-3">How AI Governer Works</h2>
            <p className="text-muted-foreground text-center max-w-2xl mx-auto mb-14">
              Three proven technologies — VeriGate, Nucleus^RTOS, and 163+ governance chains —
              operating as one unified platform. This is what end-to-end actually means.
            </p>
          </motion.div>

          {/* Diagram */}
          <div className="relative">
            {/* Layer 1: Input */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.1 }}
              className="rounded-xl border border-border/50 bg-white/3 p-5 mb-3"
            >
              <div className="text-[9px] font-mono uppercase tracking-[0.28em] text-muted-foreground/50 mb-3">Layer 1 — Any AI System or Data Source</div>
              <div className="flex flex-wrap gap-2 justify-center">
                {[
                  'Large Language Models',
                  'Computer Vision AI',
                  'Edge AI Inference',
                  'Robotics & Autonomy',
                  'Sensor Arrays',
                  'Video Telemetry',
                  'Control Systems',
                  'ISR Intelligence',
                  'Mission AI',
                ].map(item => (
                  <span key={item} className="px-2.5 py-1 rounded border border-border/50 text-[10px] font-mono text-muted-foreground/70 bg-white/2">
                    {item}
                  </span>
                ))}
              </div>
            </motion.div>

            {/* Arrow down */}
            <div className="flex justify-center my-1">
              <div className="flex flex-col items-center gap-0.5">
                <div className="w-px h-4 bg-violet-500/40" />
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-violet-500/60" />
              </div>
            </div>

            {/* Layer 2: AI Governer Engine */}
            <motion.div
              initial={{ opacity: 0, scale: 0.97 }}
              whileInView={{ opacity: 1, scale: 1 }}
              viewport={{ once: true }}
              transition={{ delay: 0.2 }}
              className="rounded-xl border-2 border-violet-500/50 bg-violet-500/5 p-6 mb-3 relative overflow-hidden"
            >
              {/* Glow effect */}
              <div className="absolute inset-0 bg-violet-500/5 rounded-xl pointer-events-none" />
              <div className="text-[9px] font-mono uppercase tracking-[0.28em] text-violet-400/80 mb-4 text-center">
                Layer 2 — AI Governer^RTOS Engine
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 relative z-10">
                {/* GCQ Codec */}
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-center">
                  <Cpu className="w-5 h-5 mx-auto mb-2" style={{ color: '#F2A900' }} />
                  <div className="text-[11px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: '#F2A900' }}>
                    GCQ Codec
                  </div>
                  <div className="text-[10px] text-muted-foreground/60 leading-snug">
                    Nucleus^RTOS compresses and encodes AI data at real-time operating system speed
                  </div>
                  <div className="mt-2 text-[9px] font-mono text-amber-500/60 uppercase tracking-widest">GP-#34 · Patent Filed</div>
                </div>

                {/* CRTA Chain */}
                <div className="rounded-lg border border-violet-500/40 bg-violet-500/8 p-4 text-center">
                  <Lock className="w-5 h-5 mx-auto mb-2 text-violet-400" />
                  <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-violet-300 mb-1">
                    CRTA Chain
                  </div>
                  <div className="text-[10px] text-muted-foreground/60 leading-snug">
                    Cryptographic Receipt Tag Accumulation — each event bound to all previous events, unbreakable
                  </div>
                  <div className="mt-2 text-[9px] font-mono text-violet-400/60 uppercase tracking-widest">GP-#01 · 110 Formal Proofs</div>
                </div>

                {/* VeriGate Seal */}
                <div className="rounded-lg border border-cyan-500/30 bg-cyan-500/5 p-4 text-center">
                  <Shield className="w-5 h-5 mx-auto mb-2" style={{ color: '#00E5FF' }} />
                  <div className="text-[11px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: '#00E5FF' }}>
                    VeriGate Seal
                  </div>
                  <div className="text-[10px] text-muted-foreground/60 leading-snug">
                    Tamper-evident governance seal — input, model version, output, and timestamp, immutable
                  </div>
                  <div className="mt-2 text-[9px] font-mono text-cyan-500/60 uppercase tracking-widest">163+ Domain Chains</div>
                </div>
              </div>

              {/* Flow arrows between boxes (desktop only) */}
              <div className="hidden md:flex absolute top-1/2 left-1/3 -translate-y-1/2 -translate-x-1/2 items-center pointer-events-none" style={{ left: 'calc(33.33% + 1px)' }}>
                <ArrowRight className="w-4 h-4 text-violet-500/50" />
              </div>
              <div className="hidden md:flex absolute top-1/2 left-2/3 -translate-y-1/2 -translate-x-1/2 items-center pointer-events-none" style={{ left: 'calc(66.66% + 1px)' }}>
                <ArrowRight className="w-4 h-4 text-violet-500/50" />
              </div>
            </motion.div>

            {/* Arrow down */}
            <div className="flex justify-center my-1">
              <div className="flex flex-col items-center gap-0.5">
                <div className="w-px h-4 bg-violet-500/40" />
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-violet-500/60" />
              </div>
            </div>

            {/* Layer 3: Receipts */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.3 }}
              className="rounded-xl border border-border/50 bg-white/3 p-5 mb-3"
            >
              <div className="text-[9px] font-mono uppercase tracking-[0.28em] text-muted-foreground/50 mb-3 text-center">Layer 3 — Governance Receipts</div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                {[
                  { icon: <FileCheck className="w-4 h-4" />, title: 'Immutable', desc: 'Every receipt is sealed at the moment of creation — retroactive edits are mathematically impossible' },
                  { icon: <Lock className="w-4 h-4" />, title: 'Chained', desc: 'Each receipt binds cryptographically to all prior receipts — a tamper breaks the entire chain' },
                  { icon: <Zap className="w-4 h-4" />, title: 'Real-Time', desc: 'Receipts are generated at RTOS speed — no latency penalty, no buffering, governance at the edge' },
                  { icon: <Shield className="w-4 h-4" />, title: 'Auditable', desc: 'Any verifier can independently confirm any receipt — no dependency on Guardian Posse infrastructure' },
                ].map(item => (
                  <div key={item.title} className="flex items-start gap-2 p-3 rounded-lg border border-border/30 bg-white/2">
                    <div className="text-violet-400 mt-0.5 shrink-0">{item.icon}</div>
                    <div>
                      <div className="text-[10px] font-mono font-bold text-white/80 uppercase tracking-widest mb-1">{item.title}</div>
                      <div className="text-[10px] text-muted-foreground/55 leading-snug">{item.desc}</div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>

            {/* Arrow down */}
            <div className="flex justify-center my-1">
              <div className="flex flex-col items-center gap-0.5">
                <div className="w-px h-4 bg-violet-500/40" />
                <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-violet-500/60" />
              </div>
            </div>

            {/* Layer 4: Compliance output */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: 0.4 }}
              className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-5"
            >
              <div className="text-[9px] font-mono uppercase tracking-[0.28em] text-violet-400/70 mb-3 text-center">Layer 4 — Compliance & Audit Output</div>
              <div className="flex flex-wrap gap-2 justify-center">
                {[
                  'CMMC Level 2', 'FedRAMP', 'NRC 10 CFR', 'DoD 5205.07', 'IEC 62443',
                  'NERC CIP', 'FIPS 140-3', 'EU AI Act', 'ISO 42001', 'NIST AI RMF', 'ABA Legal AI', 'FDA 21 CFR',
                ].map(item => (
                  <span
                    key={item}
                    className="px-2.5 py-1 rounded border border-violet-500/25 text-[10px] font-mono font-semibold bg-violet-500/8"
                    style={{ color: '#A78BFA' }}
                  >
                    {item}
                  </span>
                ))}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ── THREE TECHNOLOGIES, ONE SYSTEM ──────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-14"
          >
            <p className="text-[10px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-2">Platform Components</p>
            <h2 className="text-3xl font-bold mb-3">Three Technologies. One Platform.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              AI Governer is the commercial name for the complete Guardian Posse system.
              Each component is independently patented and operates as a standalone product —
              together they form the only end-to-end AI governance platform on the market today.
            </p>
          </motion.div>

          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6"
          >
            {/* VeriGate */}
            <motion.div variants={fade} className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-6">
              <div className="text-[9px] font-mono uppercase tracking-[0.3em] mb-3" style={{ color: '#00E5FF' }}>Component 01</div>
              <div className="text-2xl font-bold mb-1" style={{ color: '#00E5FF' }}>VeriGate</div>
              <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">The Seal Layer</div>
              <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4">
                The tamper-evident governance seal. Every AI input, model version, output, and timestamp 
                is sealed cryptographically at the exact moment it occurs. Operates across 163+ domain chains.
              </p>
              <Link href="/verigate" className="text-[10px] font-mono font-bold uppercase tracking-widest hover:text-cyan-400 transition-colors" style={{ color: '#00E5FF' }}>
                VeriGate Spec →
              </Link>
            </motion.div>

            {/* Nucleus^RTOS */}
            <motion.div variants={fade} className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-6">
              <div className="text-[9px] font-mono uppercase tracking-[0.3em] text-amber-400/70 mb-3">Component 02</div>
              <div className="inline-flex items-baseline gap-0.5 mb-1">
                <span className="text-2xl font-bold" style={{ color: '#F2A900' }}>Nucleus</span>
                <sup className="text-[10px] font-bold font-mono" style={{ color: '#00FFC8' }}>RTOS</sup>
              </div>
              <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">The Codec Layer</div>
              <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4">
                Guardian Posse's own GCQ compression codec and CRTA cryptographic chain. 
                Encodes and seals AI data at real-time operating system speed — no latency, 
                no gaps, operable at the edge and offline.
              </p>
              <Link href="/neurpac-how-it-works" className="text-[10px] font-mono font-bold uppercase tracking-widest text-amber-400 hover:text-amber-300 transition-colors">
                How Nucleus Works →
              </Link>
            </motion.div>

            {/* Governance Chains */}
            <motion.div variants={fade} className="rounded-xl border border-violet-500/30 bg-violet-500/5 p-6">
              <div className="text-[9px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-3">Component 03</div>
              <div className="text-2xl font-bold text-violet-300 mb-1">163+ Chains</div>
              <div className="text-[11px] font-mono text-muted-foreground/60 uppercase tracking-widest mb-4">The Domain Layer</div>
              <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4">
                Domain-specific governance chains across every vertical we operate in — 
                water, nuclear, maritime, drone, space, robotics, legal, ISR, and critical infrastructure.
                Each chain is independently provable.
              </p>
              <Link href="/ai-governance-chain" className="text-[10px] font-mono font-bold uppercase tracking-widest text-violet-300 hover:text-violet-200 transition-colors">
                See All Chains →
              </Link>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ── BY THE NUMBERS ───────────────────────────────────────────────── */}
      <section className="py-16 px-6 border-t border-border/30 bg-white/1">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center"
          >
            {[
              { value: '163+', label: 'Governance Chains', desc: 'Across 14 operational domains' },
              { value: '110',  label: 'Formal Proofs',     desc: 'Machine-verified properties' },
              { value: '28+',  label: 'Patent Filings',    desc: 'Filed July 2026 · Pending' },
              { value: '1',    label: 'Platform',          desc: 'End-to-end, nothing missing' },
            ].map(item => (
              <motion.div key={item.label} variants={fade} className="p-4">
                <div className="text-4xl font-black mb-1" style={{ color: '#8B5CF6' }}>{item.value}</div>
                <div className="text-sm font-semibold text-white/80 mb-1">{item.label}</div>
                <div className="text-[11px] text-muted-foreground/50">{item.desc}</div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── DOMAIN COVERAGE ──────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-5xl">
          <motion.div
            initial={{ opacity: 0 }}
            whileInView={{ opacity: 1 }}
            viewport={{ once: true }}
            className="text-center mb-12"
          >
            <p className="text-[10px] font-mono uppercase tracking-[0.3em] text-violet-400/70 mb-2">Coverage</p>
            <h2 className="text-3xl font-bold mb-3">Every Domain. Today.</h2>
            <p className="text-muted-foreground max-w-xl mx-auto">
              AI Governer is not a roadmap item. These governance chains are deployed and operational right now.
            </p>
          </motion.div>

          <motion.div
            variants={stagger}
            initial="hidden"
            whileInView="show"
            viewport={{ once: true }}
            className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3"
          >
            {[
              { domain: 'Critical Infrastructure', chains: 8,  color: 'border-cyan-500/25 text-cyan-300' },
              { domain: 'Nuclear D&D',              chains: 8,  color: 'border-yellow-500/25 text-yellow-300' },
              { domain: 'Water & Environment',      chains: 5,  color: 'border-blue-500/25 text-blue-300' },
              { domain: 'OT / Industrial Control',  chains: 4,  color: 'border-orange-500/25 text-orange-300' },
              { domain: 'Maritime & Aerospace',     chains: 6,  color: 'border-teal-500/25 text-teal-300' },
              { domain: 'Drone & UAS',              chains: 5,  color: 'border-violet-500/25 text-violet-300' },
              { domain: 'AI Governance Core',       chains: 6,  color: 'border-purple-500/25 text-purple-300' },
              { domain: 'C2 & Relay',               chains: 5,  color: 'border-rose-500/25 text-rose-300' },
              { domain: 'Robotics & Autonomy',      chains: 9,  color: 'border-emerald-500/25 text-emerald-300' },
              { domain: 'Process Safety',           chains: 4,  color: 'border-red-500/25 text-red-300' },
              { domain: 'Cyber & Compliance',       chains: 8,  color: 'border-pink-500/25 text-pink-300' },
              { domain: 'Transport & Life Sciences',chains: 5,  color: 'border-indigo-500/25 text-indigo-300' },
              { domain: 'Mission & ISR',            chains: 11, color: 'border-slate-400/25 text-slate-300' },
              { domain: 'Legal & Compliance',       chains: 9,  color: 'border-amber-500/25 text-amber-300' },
            ].map(item => (
              <motion.div
                key={item.domain}
                variants={fade}
                className={`rounded-lg border bg-white/2 p-3 ${item.color.split(' ')[0]}`}
              >
                <div className={`text-[11px] font-mono font-semibold mb-1 ${item.color.split(' ')[1]}`}>
                  {item.domain}
                </div>
                <div className="text-[10px] text-muted-foreground/50">
                  {item.chains} governance chains
                </div>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ── CTA ──────────────────────────────────────────────────────────── */}
      <section className="py-20 px-6 border-t border-border/30">
        <div className="container mx-auto max-w-3xl text-center">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
          >
            <div className="inline-flex items-baseline gap-1 mb-4">
              <span className="text-3xl font-black" style={{ color: '#8B5CF6' }}>AI Governer</span>
              <sup className="text-[12px] font-black font-mono" style={{ color: '#00E5FF' }}>RTOS</sup>
            </div>
            <p className="text-xl text-white/80 mb-2">End-to-end. Nothing missing. Live today.</p>
            <p className="text-muted-foreground mb-8 max-w-xl mx-auto">
              Guardian Posse is the only company delivering a complete, operational, 
              cryptographically-provable AI governance chain across all of these domains — right now.
            </p>
            <div className="flex flex-wrap gap-3 justify-center">
              <a
                href="https://aigoverner.com/atombeam-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider text-white transition-all hover:opacity-90"
                style={{ background: 'linear-gradient(135deg, #7C3AED, #8B5CF6)' }}
              >
                <Globe className="w-4 h-4" />
                aigoverner.com ↗
              </a>
              <Link
                href="/aigoverner-governance"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/10 transition-all"
              >
                <FileCheck className="w-4 h-4" />
                Governance Layer
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg font-mono font-bold text-sm uppercase tracking-wider border border-violet-500/40 text-violet-300 hover:bg-violet-500/10 transition-all"
              >
                Request a Briefing
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

    </div>
  );
}
