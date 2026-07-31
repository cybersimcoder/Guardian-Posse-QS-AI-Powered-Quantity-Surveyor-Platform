import { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import DataCenterPsaModal from '@/components/DataCenterPsaModal';
import { Link } from 'wouter';
import { API_BASE } from '@/lib/api';
import { PageMeta } from '@/components/PageMeta';
import { Hero } from '@/components/Hero';
import { Visualizer } from '@/components/Visualizer';
import { UseCases } from '@/components/UseCases';
import { SecurityBenefit } from '@/components/SecurityBenefit';
import { Calculator } from '@/components/Calculator';
import { Comparison } from '@/components/Comparison';
import { Architecture } from '@/components/Architecture';
import { DCPipeline } from '@/components/DCPipeline';
import { DCReadinessCalculator } from '@/components/DCReadinessCalculator';
import { Faq } from '@/components/Faq';
import { CtaBand } from '@/components/CtaBand';
import { Markets } from '@/components/Markets';
import { LiveProductCta } from '@/components/LiveProductCta';
import { DeploymentStack } from '@/components/DeploymentStack';
import { PatentPortfolio } from '@/components/PatentPortfolio';
import { MaritimeReadiness } from '@/components/MaritimeReadiness';
import { FeaturedArticle } from '@/components/FeaturedArticle';
import { VerigateSolution } from '@/components/VerigateSolution';
import { AiGovernanceSection } from '@/components/AiGovernanceSection';
import { ComplianceTerminal } from '@/components/ComplianceTerminal';
import { Ecosystem } from '@/components/Ecosystem';
import { Download, FileText, ExternalLink, ShieldCheck, Cpu, Scale, Users, TrendingUp, Lock, Zap, BookOpen, Building2, Activity, Package, ChevronRight, Shield, GraduationCap, Atom, ArrowUpRight, Radio, Satellite, Network } from 'lucide-react';
import { PiGovernanceModal } from '@/components/PiGovernanceModal';
import { PcmCellGrid } from '@/components/PcmCellGrid';
import { gateTotals, GATE_REPORT } from '@/data/rtosGateReport';
import { RTOS_TARGETS } from '@/data/rtosTargets';

const BASE = import.meta.env.BASE_URL;

function RtosGateSection() {
  const totals = gateTotals();
  return (
    <section className="py-12 border-t border-border relative overflow-hidden">
      <div className="absolute inset-0 bg-grid opacity-10" />
      <div className="container mx-auto px-6 max-w-5xl relative z-10">
        <div className="inline-flex items-center gap-2 mb-6 px-3 py-1.5 rounded-full border border-border bg-background/50 text-xs font-mono uppercase tracking-widest text-muted-foreground">
          <span className="h-1.5 w-1.5 rounded-full bg-primary" />
          Edge Gate · RTOS Portability
        </div>
        <h2 className="text-3xl md:text-4xl font-bold mb-4 max-w-3xl">
          A real harness proves the portability boundary — not an RTOS certificate.
        </h2>
        <p className="text-muted-foreground text-lg mb-5 max-w-3xl leading-relaxed">
          An OS-independent C++ reference codec compiles freestanding-strict, links no
          heap or OS symbols, runs deterministically, and respects its output bound — and
          passes a full correctness gate (round-trip, tamper detection, deterministic
          fuzz). It does not run on, or certify for, any RTOS. That boundary is the
          honest precondition for targeting one.
        </p>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-px bg-border border border-border mb-5">
          <div className="bg-background px-4 py-5 text-center">
            <div className="text-3xl font-bold text-primary">{totals.passed}/{totals.total}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Gate checks pass</div>
          </div>
          <div className="bg-background px-4 py-5 text-center">
            <div className="text-3xl font-bold text-foreground uppercase">{GATE_REPORT.overall}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">make gate</div>
          </div>
          <div className="bg-background px-4 py-5 text-center">
            <div className="text-3xl font-bold text-foreground">2</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">Correctness + portability</div>
          </div>
          <div className="bg-background px-4 py-5 text-center">
            <div className="text-3xl font-bold text-foreground">{RTOS_TARGETS.length}</div>
            <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mt-1">RTOS targets surveyed</div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-4">
          <a
            href={`${BASE}rtos-sdk`}
            className="inline-flex px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)]"
          >
            Run the SDK Validator
          </a>
          <a
            href={`${BASE}rtos`}
            className="inline-flex px-8 py-4 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            Read the RTOS Spec
          </a>
          <a
            href={`${BASE}verigate-pi-testbed`}
            className="inline-flex px-8 py-4 border border-border bg-background/50 text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
          >
            Edge Verification Gate
          </a>
        </div>
      </div>
    </section>
  );
}

function PlatformCards() {
  const platforms = [
    {
      id: 'aigoverner',
      badge: 'Platform 01 · AI Governance',
      name: 'AI Governer',
      nameSup: 'RTOS',
      tagline: 'Every AI decision. Receipted, sealed, and chained — at RTOS speed.',
      description:
        'The complete end-to-end AI governance platform for critical infrastructure. From edge inference gating to C2 deployment sovereignty, every action runs through a tamper-evident PCM receipt chain. No cloud dependency. No governance gap.',
      borderCls: 'border-violet-500/40',
      bgCls: 'from-violet-950/60 via-violet-950/30 to-transparent',
      glow: '0 0 100px -24px rgba(139,92,246,0.45)',
      accent: 'text-violet-300',
      dotCls: 'bg-violet-400',
      chipBorder: 'border-violet-500/30',
      chipBg: 'bg-violet-500/10',
      chipText: 'text-violet-300',
      badgeCls: 'border-violet-500/50 bg-violet-500/15 text-violet-300',
      ctaPrimary: 'border-violet-400 bg-violet-600 hover:bg-violet-500 text-white',
      ctaSecondary: 'border-violet-500/40 bg-violet-500/10 text-violet-300 hover:bg-violet-500/20',
      icon: <Lock className="w-9 h-9" />,
      process: [
        { step: '01', label: 'Inference Gate', desc: 'Every AI model call gated before execution — context, trust level, mission scope verified at RTOS speed.' },
        { step: '02', label: 'Action Receipt', desc: 'PCM composition seals each decision: input hash, model ID, output hash, timestamp — tamper-evident.' },
        { step: '03', label: 'CRTA Chain', desc: 'Sequential Relay Tamper Anchors link every receipt. No gap possible. Replay-proof by construction.' },
        { step: '04', label: 'Audit Export', desc: 'Self-verifiable offline pack — any auditor can verify receipts without network access, on any platform.' },
      ],
      capabilities: [
        'Quadradisic RTOS governance engine',
        'C2 deployment sovereignty + epoch seals',
        'On-prem air-gap deploy + POAM gate',
        'OT / SCADA AI command authorization (SCART)',
        'SOC 2 continuous readiness monitoring',
        'Local training governance + CRTA chain',
      ],
      standards: ['NIST AI RMF', 'EU AI Act', 'DoD C2', 'CMMC L2', 'IEC 62443', 'ATO / FedRAMP'],
      ctas: [
        { label: 'AI Governer Platform', href: `${BASE}aigoverner-rtos`, primary: true },
        { label: 'C2 Workflow', href: `${BASE}nucleus-c2-deploy`, primary: false },
      ],
    },
    {
      id: 'verigate',
      badge: 'Platform 02 · Chain-of-Custody',
      name: 'VeriGate',
      nameSup: '',
      tagline: 'Cryptographic chain-of-custody. Isabelle-proved. Every output verifiable offline.',
      description:
        'VeriGate closes the governance gaps that compliance checklists cannot. Gap A (session continuity across power-loss) and Gap B (cross-stream co-location) are formally proved in Isabelle/HOL — 0 sorry. Every output carries a CRTA receipt chain that any auditor can verify without a network connection.',
      borderCls: 'border-cyan-500/40',
      bgCls: 'from-cyan-950/60 via-cyan-950/30 to-transparent',
      glow: '0 0 100px -24px rgba(0,229,255,0.35)',
      accent: 'text-cyan-300',
      dotCls: 'bg-cyan-400',
      chipBorder: 'border-cyan-500/30',
      chipBg: 'bg-cyan-500/10',
      chipText: 'text-cyan-300',
      badgeCls: 'border-cyan-500/50 bg-cyan-500/15 text-cyan-300',
      ctaPrimary: 'border-cyan-400 bg-cyan-700 hover:bg-cyan-600 text-white',
      ctaSecondary: 'border-cyan-500/40 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20',
      icon: <ShieldCheck className="w-9 h-9" />,
      process: [
        { step: '01', label: 'Ingest & Hash', desc: 'Every input payload hashed at ingestion — SHA-384 + ML-DSA-65. Anchor is immutable from the first byte.' },
        { step: '02', label: 'Bundle Proof', desc: 'Multi-stream co-location proved cryptographically. One bundle hash, not three timestamps.' },
        { step: '03', label: 'CRTA Chain', desc: 'Consecutive Relay Tamper Anchor seals every record. Session continuity proved across reboots (Gap A).' },
        { step: '04', label: 'Offline Verify', desc: 'Self-contained verifier binary ships with every audit pack. No internet. No vendor call-home.' },
      ],
      capabilities: [
        'Gap A: Session continuity across power-loss (Isabelle/HOL, 0 sorry)',
        'Gap B: Cross-stream alignment proved cryptographically',
        'CRTA sequential receipt chain — per-frame, per-command',
        'SHA-384 + ML-DSA-65 CNSA 2.0 anchoring',
        'Video, image, telemetry, C2 command classes',
        'Self-verifiable offline audit pack — no network needed',
      ],
      standards: ['10 CFR 50', 'MARSSIM', 'NIST SP 800-53', 'FIPS 204', 'CNSA 2.0', 'NRC Ready'],
      ctas: [
        { label: 'VeriGate Platform', href: `${BASE}verigate-pi-testbed`, primary: true },
        { label: 'Isabelle Proofs', href: `${BASE}verigate-first-use-case`, primary: false },
      ],
    },
    {
      id: 'nucleus',
      badge: 'Platform 03 · Codec & Compression',
      name: 'PCM\u02C6RTOS',
      nameSup: 'NUCLEUS',
      tagline: '89% compression. RTOS-portable. Deterministic. The codec that makes governance scale.',
      description:
        'The Nucleus PCM codec runs freestanding-strict — no heap, no OS symbols — across every RTOS target. 110 Nucleus PCM^RTOS compositions. Integrates across nuclear, maritime, SCADA, financial signal, and embedded RTOS verticals. Every command class carries a tamper-evident govern gate.',
      borderCls: 'border-emerald-500/40',
      bgCls: 'from-emerald-950/60 via-emerald-950/30 to-transparent',
      glow: '0 0 100px -24px rgba(16,185,129,0.35)',
      accent: 'text-emerald-300',
      dotCls: 'bg-emerald-400',
      chipBorder: 'border-emerald-500/30',
      chipBg: 'bg-emerald-500/10',
      chipText: 'text-emerald-300',
      badgeCls: 'border-emerald-500/50 bg-emerald-500/15 text-emerald-300',
      ctaPrimary: 'border-emerald-400 bg-emerald-700 hover:bg-emerald-600 text-white',
      ctaSecondary: 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20',
      icon: <Cpu className="w-9 h-9" />,
      process: [
        { step: '01', label: 'Ingest', desc: 'Raw sensor or command data ingested at edge — zero heap allocation, RTOS-safe by construction.' },
        { step: '02', label: 'PCM Compress', desc: '89%+ reduction · Nucleus PCM^RTOS — deterministic, round-trip and tamper-detection verified.' },
        { step: '03', label: 'Govern Gate', desc: 'Every compressed output passes the govern gate — HMAC receipt, CRTA tag sealed per payload.' },
        { step: '04', label: 'Relay & Audit', desc: 'Governed payload relayed across the chain. Auditors verify receipts offline, on any platform.' },
      ],
      capabilities: [
        'Freestanding C++ codec — no heap, no OS symbols',
        '110 Nucleus PCM^RTOS compositions (110 runners)',
        'FreeRTOS / SafeRTOS / VxWorks / QNX / Zephyr ready',
        'Nuclear, maritime, SCADA, financial verticals',
        'HMAC receipt + CRTA govern gate per command class',
        'Live integration testbed running now on this server',
      ],
      standards: ['FreeRTOS', 'SafeRTOS', 'DO-178C', 'IEC 62443', 'NERC CIP', 'IMO SOLAS'],
      ctas: [
        { label: 'Nucleus Testbed', href: `${BASE}pcm-testbed`, primary: true },
        { label: 'SDK Validator', href: `${BASE}rtos-sdk`, primary: false },
      ],
    },
    {
      id: 'gp-rtos',
      badge: 'Platform 04 · Real-Time OS',
      name: 'GP\u02C6RTOS',
      nameSup: '',
      tagline: "Guardian Posse's own RTOS governance layer. Bounded. Receipted. Formally verified.",
      description:
        'GP^RTOS is Guardian Posse\'s purpose-built real-time operating system governance layer — not a port, not a wrapper. Every task dispatch is a bounded PCM epoch with a hard deadline. Inference steps, receipt chains, and sensor reads each run as governed tasks. If a task misses its window, it issues a halt receipt and fails closed. SMT (Z3) machine-checks the arithmetic core. 5/5 PASS on FreeRTOS POSIX simulator and Raspberry Pi.',
      borderCls: 'border-amber-500/40',
      bgCls: 'from-amber-950/60 via-amber-950/30 to-transparent',
      glow: '0 0 100px -24px rgba(245,158,11,0.35)',
      accent: 'text-amber-300',
      dotCls: 'bg-amber-400',
      chipBorder: 'border-amber-500/30',
      chipBg: 'bg-amber-500/10',
      chipText: 'text-amber-300',
      badgeCls: 'border-amber-500/50 bg-amber-500/15 text-amber-300',
      ctaPrimary: 'border-amber-400 bg-amber-700 hover:bg-amber-600 text-white',
      ctaSecondary: 'border-amber-500/40 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20',
      icon: <Zap className="w-9 h-9" />,
      process: [
        { step: '01', label: 'Task Dispatch', desc: 'Every inference step, receipt chain, or sensor read dispatched as a bounded RTOS task with a hard deadline.' },
        { step: '02', label: 'Epoch Seal', desc: 'PCM epoch closes within the window — deterministic receipt issued. Miss the deadline: halt receipt, fail closed.' },
        { step: '03', label: 'SMT Verify', desc: 'Arithmetic core machine-checked by Z3 SMT solver — not tested, formally verified. No vacuous proofs.' },
        { step: '04', label: 'Cross-Platform', desc: 'FreeRTOS · SafeRTOS · VxWorks · QNX · Zephyr — portability boundary proven, not certified.' },
      ],
      capabilities: [
        'Purpose-built GP governance layer — not a generic RTOS',
        'Bounded task dispatch — halt receipt on deadline miss',
        'SMT (Z3) machine-checked arithmetic core',
        '5/5 PASS: FreeRTOS POSIX simulator + Raspberry Pi',
        'Governs legal inference, sensor chains, and C2 commands',
        'FreeRTOS MIT free tier · SafeRTOS / VxWorks upgrade path',
      ],
      standards: ['FreeRTOS', 'POSIX', 'IEC 62443', 'DO-178C', 'FIPS 140-3', 'NIST SP 800-82'],
      ctas: [
        { label: 'GP^RTOS Platform', href: '/ai-governer', primary: true },
        { label: 'RTOS SDK Validator', href: `${BASE}rtos-sdk`, primary: false },
      ],
    },
    {
      id: 'verigate-squared',
      badge: 'Platform 05 · Dual-Gate Verification',
      name: 'VeriGate\u00B2',
      nameSup: '',
      tagline: 'Gate A: 7-layer structural. Gate B: 6-layer semantic. Handshake-bound. No output escapes both gates.',
      description:
        'VeriGate² extends the original VeriGate chain with a second, semantically distinct verification gate. Gate A applies seven structural integrity checks — hash continuity, frame gap, codec allowlist, GOP Merkle, and more. Gate B applies six semantic checks — meaning alignment, adversarial probing, calibration, and verdict binding. Both gates must issue a passing receipt before any output is released. The two gate receipts are handshake-bound into a single VGSD-CR sovereignty declaration. GP-#1272–#1279.',
      borderCls: 'border-sky-500/40',
      bgCls: 'from-sky-950/60 via-sky-950/30 to-transparent',
      glow: '0 0 100px -24px rgba(14,165,233,0.35)',
      accent: 'text-sky-300',
      dotCls: 'bg-sky-400',
      chipBorder: 'border-sky-500/30',
      chipBg: 'bg-sky-500/10',
      chipText: 'text-sky-300',
      badgeCls: 'border-sky-500/50 bg-sky-500/15 text-sky-300',
      ctaPrimary: 'border-sky-400 bg-sky-700 hover:bg-sky-600 text-white',
      ctaSecondary: 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20',
      icon: <Network className="w-9 h-9" />,
      process: [
        { step: '01', label: 'Gate A Structural', desc: 'Seven-layer structural check: hash continuity, frame gap, codec allowlist, GOP Merkle, sequence integrity, anchor hash, chain link.' },
        { step: '02', label: 'Gate B Semantic', desc: 'Six-layer semantic check: meaning alignment, adversarial probe, calibration verify, source attribution, temporal coherence, verdict binding.' },
        { step: '03', label: 'Handshake', desc: 'Gate A and Gate B receipts are handshake-bound — one cannot pass without the other. No partial clearance.' },
        { step: '04', label: 'VGSD-CR Root', desc: 'VeriGate² Sovereign Declaration binds both gate receipt roots. GOV^RND co-signed. GP-#1279.' },
      ],
      capabilities: [
        'Gate A: 7-layer structural integrity chain',
        'Gate B: 6-layer semantic verification chain',
        'Handshake-binding — both gates must pass before release',
        'VGSD-CR sovereignty declaration (GP-#1272–#1279)',
        'Adversarial probe gate catches hallucinated outputs',
        'Extends base VeriGate — same CRTA chain, double gate',
      ],
      standards: ['NIST AI RMF', 'EU AI Act', 'CNSA 2.0', 'FIPS 204', 'ISO 42001', 'ABA Rules'],
      ctas: [
        { label: 'VeriGate² Platform', href: '/verigate-squared', primary: true },
        { label: 'VeriGate Base', href: `${BASE}verigate-pi-testbed`, primary: false },
      ],
    },
    {
      id: 'pcm-friend',
      badge: 'Platform 06 · Family Governance',
      name: 'PCM\u02C6Friend',
      nameSup: '',
      tagline: 'AI that governs from character, not compliance. A personalized, receipt-chained demonstration of our Family.',
      description:
        "PCM^Friend is GP's values-grounded companion platform — FAM-FRIEND, eight inventions that prove an AI system can agree from character rather than agreeable compliance. It's also the live demonstration of the Family: eight receipt-chained interactions, each sealed by a mathematical gate, co-signed by GOV^RND, GPCybersecurity.com, and MINT. Experience the Character of True Friendship (FAM-CTF) chain, the GP governance backbone, and what governed AI feels like when the receipts reflect conviction, not convenience.",
      borderCls: 'border-rose-500/40',
      bgCls: 'from-rose-950/60 via-rose-950/30 to-transparent',
      glow: '0 0 100px -24px rgba(244,63,94,0.35)',
      accent: 'text-rose-300',
      dotCls: 'bg-rose-400',
      chipBorder: 'border-rose-500/30',
      chipBg: 'bg-rose-500/10',
      chipText: 'text-rose-300',
      badgeCls: 'border-rose-500/50 bg-rose-500/15 text-rose-300',
      ctaPrimary: 'border-rose-400 bg-rose-700 hover:bg-rose-600 text-white',
      ctaSecondary: 'border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20',
      icon: <Users className="w-9 h-9" />,
      process: [
        { step: '01', label: 'Character Gate', desc: 'Every response is evaluated against the Character of True Friendship chain — agreement from conviction, not compliance.' },
        { step: '02', label: 'Mathematical Gate', desc: 'Eight FAM-FRIEND receipt gates bound each interaction — values attestation, not just output logging.' },
        { step: '03', label: 'Family Demo', desc: 'Live personalized demonstration: eight governed interactions, each carrying a receipt sealed by the GP governance backbone.' },
        { step: '04', label: 'Triple Co-Sign', desc: 'GOV^RND + GPCybersecurity.com + MINT co-sign each FRSD-CR — three independent signers, one governed declaration.' },
      ],
      capabilities: [
        'FAM-FRIEND: 8 patent-pending inventions (GP-#1227–#1235)',
        'Character-first AI — agrees from conviction, not agreeableness',
        'Live Family demonstration with receipt chain',
        'FAM-CTF Constitutional Values Anchor (CTFNA-CR)',
        'GOV^RND + GPCybersecurity.com + MINT triple co-sign',
        'FRSD-CR Sovereign Declaration — celebration modal on completion',
      ],
      standards: ['ABA Rules', 'NIST AI RMF', 'EU AI Act Art. 13', 'FAM-CTF', 'FAM-GGA', 'GOV^RND'],
      ctas: [
        { label: 'PCM^Friend Chain', href: '/pcm-friend-chain', primary: true },
        { label: 'Character of True Friendship', href: '/ctf-alignment', primary: false },
      ],
    },
  ];

  return (
    <section id="platforms" className="relative border-b border-border overflow-hidden bg-background">
      <div className="absolute inset-0 pointer-events-none opacity-25">
        <PcmCellGrid />
      </div>
      <div className="absolute inset-0 bg-gradient-to-b from-background/20 via-background/70 to-background pointer-events-none" />

      <div className="relative z-10 container mx-auto px-6 max-w-7xl py-16 md:py-24">

        {/* Section header */}
        <div className="text-center mb-14">
          <div className="inline-flex items-center gap-2 mb-5 px-4 py-1.5 rounded-full border border-primary/30 bg-primary/5 text-xs font-mono uppercase tracking-widest text-primary">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            Critical Infrastructure Platforms
          </div>
          <h2 className="text-2xl md:text-3xl lg:text-4xl font-display font-bold tracking-tight mb-4 leading-tight">
            Six platforms.{' '}
            <span className="text-gradient-volt">One governed chain.</span>
          </h2>
          <p className="text-muted-foreground text-sm md:text-base max-w-3xl mx-auto leading-relaxed">
            AI Governer^RTOS gates every decision. VeriGate seals every output. Nucleus PCM carries
            every payload. GP^RTOS governs the kernel. VeriGate² adds a second semantic gate.
            PCM^Friend demonstrates governed AI from character. Together: an unbroken chain of custody
            across every critical infrastructure vertical we operate in.
          </p>
        </div>

        {/* Platform cards grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-12">
          {platforms.map((p) => (
            <div
              key={p.id}
              className={`relative rounded-2xl border ${p.borderCls} bg-gradient-to-b ${p.bgCls} flex flex-col overflow-hidden group transition-all duration-300 hover:scale-[1.01]`}
              style={{ boxShadow: p.glow }}
            >
              <div className="relative z-10 p-8 md:p-10 flex flex-col flex-1">

                {/* Badge + icon */}
                <div className="flex items-start justify-between gap-3 mb-7">
                  <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-mono font-bold uppercase tracking-widest ${p.badgeCls}`}>
                    <span className={`w-1.5 h-1.5 rounded-full animate-pulse ${p.dotCls}`} />
                    {p.badge}
                  </span>
                  <div className={`p-3 rounded-xl border ${p.chipBorder} ${p.chipBg} ${p.accent} shrink-0`}>
                    {p.icon}
                  </div>
                </div>

                {/* Platform name */}
                <div className="mb-2">
                  <h3 className={`text-2xl md:text-3xl font-display font-bold tracking-tight leading-tight ${p.accent}`}>
                    {p.name}
                    {p.nameSup && (
                      <sup className="text-sm font-mono ml-1 opacity-70">{p.nameSup}</sup>
                    )}
                  </h3>
                </div>

                <p className="text-base md:text-lg font-semibold text-foreground mb-4 leading-snug">{p.tagline}</p>
                <p className="text-sm text-muted-foreground leading-relaxed mb-8">{p.description}</p>

                {/* Process flow */}
                <div className="mb-8">
                  <div className={`text-[10px] font-mono uppercase tracking-[0.22em] mb-4 ${p.accent} opacity-60`}>
                    Platform Process Flow
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2 gap-3">
                    {p.process.map((step) => (
                      <div key={step.step} className={`rounded-xl border ${p.chipBorder} ${p.chipBg} p-4`}>
                        <div className={`text-[11px] font-mono font-bold ${p.accent} mb-1.5`}>{step.step} · {step.label}</div>
                        <p className="text-[13px] text-muted-foreground leading-relaxed">{step.desc}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Capabilities */}
                <div className="mb-7 flex-1">
                  <div className={`text-[10px] font-mono uppercase tracking-[0.22em] mb-4 ${p.accent} opacity-60`}>
                    Capabilities
                  </div>
                  <div className="space-y-2.5">
                    {p.capabilities.map((cap) => (
                      <div key={cap} className="flex items-start gap-2.5">
                        <span className={`w-1.5 h-1.5 rounded-full mt-[5px] shrink-0 ${p.dotCls}`} />
                        <span className="text-sm text-foreground/80 leading-snug">{cap}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Standards */}
                <div className="flex flex-wrap gap-1.5 mb-7">
                  {p.standards.map((s) => (
                    <span key={s} className={`text-[10px] font-mono border ${p.chipBorder} ${p.chipBg} ${p.chipText} px-2 py-0.5 rounded`}>{s}</span>
                  ))}
                </div>

                {/* CTAs */}
                <div className="flex gap-3 mt-auto">
                  {p.ctas.map((cta) => (
                    <a
                      key={cta.label}
                      href={cta.href}
                      className={`flex-1 flex items-center justify-center gap-2 py-3.5 rounded-xl border text-sm font-bold tracking-wide transition-all ${cta.primary ? p.ctaPrimary : p.ctaSecondary}`}
                    >
                      {cta.label}
                      {!cta.primary && <ChevronRight className="w-4 h-4 shrink-0" />}
                    </a>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Chain connector strip */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 sm:gap-0 py-6 px-8 rounded-2xl border border-border/40 bg-card/30 backdrop-blur-sm">
          {[
            { color: 'bg-violet-400', label: 'AI Governer^RTOS', sub: 'Gates every decision' },
            { color: 'bg-cyan-400',   label: 'VeriGate',          sub: 'Seals every output' },
            { color: 'bg-emerald-400',label: 'PCM^RTOS Nucleus',  sub: 'Carries every payload' },
            { color: 'bg-amber-400',  label: 'GP^RTOS',           sub: 'Governs the kernel' },
            { color: 'bg-sky-400',    label: 'VeriGate²',         sub: 'Dual semantic gate' },
            { color: 'bg-rose-400',   label: 'PCM^Friend',        sub: 'Governed from character' },
            { color: 'bg-primary animate-pulse', label: 'Unbroken Governed Chain', sub: 'Edge → Cloud → Audit', bold: true },
          ].map((item, i) => (
            <div key={item.label} className="flex items-center gap-0">
              <div className="flex flex-col items-center text-center px-5">
                <div className="flex items-center gap-2 mb-1">
                  <span className={`w-2 h-2 rounded-full ${item.color}`} />
                  <span className={`text-xs font-mono uppercase tracking-widest ${item.bold ? 'text-primary font-bold' : 'text-foreground/80'}`}>{item.label}</span>
                </div>
                <span className="text-[11px] text-muted-foreground">{item.sub}</span>
              </div>
              {i < 3 && (
                <div className="hidden sm:flex items-center text-border shrink-0">
                  <div className="w-4 h-px bg-border" />
                  <ChevronRight className="w-3 h-3 -ml-0.5" />
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function GpBfsBanner() {
  const chips = [
    { icon: <Shield className="w-3.5 h-3.5" />, label: 'VeriGate Chain-of-Custody' },
    { icon: <Cpu className="w-3.5 h-3.5" />, label: 'PCM^RTOS at Edge Speed' },
    { icon: <GraduationCap className="w-3.5 h-3.5" />, label: '30-Lesson FDE Curriculum' },
    { icon: <Atom className="w-3.5 h-3.5" />, label: 'Nuclear D&D Cleared' },
    { icon: <Lock className="w-3.5 h-3.5" />, label: 'CMMC L2 · FedRAMP Ready' },
    { icon: <ShieldCheck className="w-3.5 h-3.5" />, label: 'CISA KEV Monitored' },
  ];

  return (
    <section className="relative overflow-hidden border-b border-border">
      <div className="absolute inset-0 pointer-events-none"><PcmCellGrid /></div>
      <div className="absolute inset-0 bg-background/80 pointer-events-none" />

      <div className="relative z-10 container mx-auto px-6 max-w-7xl py-12 md:py-16">
        <div className="flex flex-col items-center gap-6">

          <div className="flex flex-col items-center gap-2 text-center">
            <div className="flex items-center gap-3">
              <img
                src="/guardianposse-grid/guardian-posse-logo.png"
                alt="Guardian Posse"
                className="w-10 h-10 object-contain drop-shadow-[0_0_16px_rgba(0,229,255,0.5)]"
              />
              <span className="text-xl md:text-2xl font-black uppercase tracking-[0.18em] text-foreground">
                Guardian Posse™
              </span>
            </div>

            <div className="flex items-center gap-3 my-1">
              <div className="h-px w-16 bg-gradient-to-r from-transparent via-primary/60 to-transparent" />
              <Shield className="w-5 h-5 text-primary shrink-0" strokeWidth={2.5} />
              <div className="h-px w-16 bg-gradient-to-l from-transparent via-primary/60 to-transparent" />
            </div>

            <div className="flex items-center gap-2 text-sm font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <Building2 className="w-4 h-4 text-sky-400 shrink-0" />
              <span className="text-sky-300">Brown Federal Services AI</span>
            </div>

            <p className="mt-3 text-muted-foreground text-sm md:text-base max-w-2xl leading-relaxed font-mono">
              A certified federal AI integration partnership — bringing PCM^RTOS governance,
              VeriGate chain-of-custody, and nuclear D&D compliance to regulated field operations.
            </p>
          </div>

          <div className="flex flex-wrap justify-center gap-2">
            {chips.map((c, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-primary/30 bg-primary/10 text-xs font-mono font-semibold uppercase tracking-widest text-primary"
              >
                {c.icon}
                {c.label}
              </span>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 mt-2">
            <a
              href="/"
              className="inline-flex items-center gap-2 px-6 py-3 bg-primary text-primary-foreground font-bold rounded uppercase tracking-wide text-xs shadow-[0_0_24px_rgba(0,229,255,0.25)] hover:shadow-[0_0_40px_rgba(0,229,255,0.4)] transition-all"
            >
              <Shield className="w-4 h-4" />
              Guardian QS Platform
            </a>
            <a
              href="/partners/brown-ai"
              className="inline-flex items-center gap-2 px-6 py-3 border border-sky-500/50 bg-sky-500/10 text-sky-300 font-bold rounded uppercase tracking-wide text-xs hover:bg-sky-500/20 transition-all"
            >
              <GraduationCap className="w-4 h-4" />
              FDE Curriculum
            </a>
            <a
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 border border-border text-muted-foreground font-bold rounded uppercase tracking-wide text-xs hover:text-foreground hover:border-border/80 transition-all"
            >
              BFS Site
              <ArrowUpRight className="w-3.5 h-3.5" />
            </a>
          </div>

        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const [showDcPsa, setShowDcPsa] = useState(false);
  const [showPiGov, setShowPiGov] = useState(false);
  const [psaIndex, setPsaIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setPsaIndex(i => (i + 1) % 2), 7000);
    return () => clearInterval(id);
  }, []);
  const [adminToken, setAdminToken] = useState<string | null>(() =>
    sessionStorage.getItem('rtos_sdk_admin_token'),
  );
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpStep, setOtpStep] = useState<'idle' | 'sent' | 'loading'>('idle');
  const [otpError, setOtpError] = useState('');

  async function requestOtp() {
    setOtpStep('loading');
    setOtpError('');
    try {
      const res = await fetch(`${API_BASE}auth/send-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail }),
      });
      if (!res.ok) throw new Error(await res.text());
      setOtpStep('sent');
    } catch (e) {
      setOtpError((e as Error).message);
      setOtpStep('idle');
    }
  }

  async function verifyOtp() {
    setOtpStep('loading');
    setOtpError('');
    try {
      const res = await fetch(`${API_BASE}auth/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail, code: otpCode }),
      });
      if (!res.ok) throw new Error(await res.text());
      const data: { token: string } = await res.json();
      sessionStorage.setItem('rtos_sdk_admin_token', data.token);
      setAdminToken(data.token);
      setOtpStep('idle');
    } catch (e) {
      setOtpError((e as Error).message);
      setOtpStep('idle');
    }
  }

  return (
    <div className="min-h-screen w-full flex flex-col font-sans">
      <PageMeta
        title="Guardian Posse™ — VeriGate · PCM^RTOS AI Governance"
        description="Guardian Posse™ · Nucleus PCM^RTOS: cryptographic AI governance for critical infrastructure. 890+ inventions, 38 USPTO filings. PCM^RTOS real-time AI governance, VeriGate chain-of-custody, Nucleus evidence chain, AI Governer platform, Post-Quantum Secure Messenger. DoD, OT/ICS, nuclear, satellite, maritime, and regulated industries."
        path="/"
      />
      {/* ── Rotating PSA Banner (FAM-DCE / Medical Breakthroughs) ─────────── */}
      <div className="w-full border-b border-border/50 relative overflow-hidden" style={{
        background: psaIndex === 0
          ? "linear-gradient(to right, rgb(23 37 84 / 0.4), var(--background), rgb(120 53 15 / 0.3))"
          : "linear-gradient(to right, rgb(76 5 25 / 0.45), var(--background), rgb(5 46 22 / 0.35))"
      }}>
        <div className="absolute inset-0 pointer-events-none">
          <div
            className="absolute left-0 top-0 bottom-0 w-1.5 transition-all duration-1000"
            style={{
              background: psaIndex === 0
                ? "linear-gradient(to bottom, #3b82f6, #10b981, #f59e0b)"
                : "linear-gradient(to bottom, #f43f5e, #a855f7, #10b981)",
              opacity: 0.65
            }}
          />
        </div>

        {/* dot indicators */}
        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex gap-1.5 z-10 pointer-events-none hidden sm:flex">
          {[0, 1].map(i => (
            <span
              key={i}
              className="w-1.5 h-1.5 rounded-full transition-all duration-500"
              style={{ background: i === psaIndex ? "#00E5FF" : "rgba(255,255,255,0.2)" }}
            />
          ))}
        </div>

        <div className="container mx-auto px-6 max-w-6xl py-4 pl-7 pr-14 sm:pr-20" style={{ minHeight: 58 }}>
          <AnimatePresence mode="wait">
            {psaIndex === 0 ? (
              <motion.div
                key="dce"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.35 }}
                className="flex flex-col sm:flex-row items-center gap-4"
              >
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                  <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border border-blue-500/40 bg-blue-500/10 text-blue-300 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" />PSA
                  </span>
                  <span className="text-sm font-bold text-foreground/90 shrink-0">Data Center Environmental Sovereignty</span>
                  <span className="hidden sm:block text-muted-foreground/40">·</span>
                  <span className="text-sm text-muted-foreground hidden sm:block">
                    <span className="text-blue-400 font-semibold">Water</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-emerald-400 font-semibold">Noise</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-sky-400 font-semibold">Air</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-amber-400 font-semibold">Power</span>
                    <span className="text-muted-foreground/40 ml-2">— solved by one root: PCM^RTOS</span>
                  </span>
                </div>
                <button
                  onClick={() => setShowDcPsa(true)}
                  className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all hover:opacity-90 hover:scale-105 shadow-[0_0_20px_rgba(0,229,255,0.15)]"
                  style={{ background: "linear-gradient(135deg, #1e40af 0%, #0ea5e9 50%, #00E5FF 100%)", color: "#07192c" }}
                >
                  <span>FAM-DCE · 9 Inventions</span>
                  <span className="text-xs opacity-80">→</span>
                </button>
              </motion.div>
            ) : (
              <motion.div
                key="medical"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.35 }}
                className="flex flex-col sm:flex-row items-center gap-4"
              >
                <div className="flex flex-wrap items-center gap-3 flex-1 min-w-0">
                  <span className="flex items-center gap-1.5 text-[11px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded-full border border-rose-500/40 bg-rose-500/10 text-rose-300 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-rose-400 animate-pulse" />NEW
                  </span>
                  <span className="text-sm font-bold text-foreground/90 shrink-0">Medical Breakthroughs via PCM^RTOS</span>
                  <span className="hidden sm:block text-muted-foreground/40">·</span>
                  <span className="text-sm text-muted-foreground hidden sm:block">
                    <span className="text-rose-400 font-semibold">CIED</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-emerald-400 font-semibold">CGM</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-cyan-400 font-semibold">BCI</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-violet-400 font-semibold">PSY</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-orange-400 font-semibold">SFX</span>
                    <span className="text-muted-foreground/30 mx-1.5">·</span>
                    <span className="text-teal-400 font-semibold">RX</span>
                    <span className="text-muted-foreground/40 ml-2">— 60 inventions, one governance root</span>
                  </span>
                </div>
                <a
                  href="/medical-breakthroughs"
                  className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all hover:opacity-90 hover:scale-105 shadow-[0_0_20px_rgba(244,63,94,0.2)]"
                  style={{ background: "linear-gradient(135deg, #9f1239 0%, #e11d48 50%, #fb7185 100%)", color: "#fff" }}
                >
                  <span>Medical · 60 Inventions</span>
                  <span className="text-xs opacity-80">→</span>
                </a>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <Hero />
      <PlatformCards />
      <GpBfsBanner />

      <Markets />
      <LiveProductCta />
      <VerigateSolution />

      {/* ── Capability Bundles ───────────────────────────────────────────── */}
      <section id="capability-bundles" className="py-14 border-t border-border relative overflow-hidden bg-gradient-to-b from-background to-card/40">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="container mx-auto px-6 max-w-5xl relative z-10">

          <div className="text-center mb-10 space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono uppercase tracking-widest">
              <Package className="w-3 h-3" />
              End-to-End Solutions
            </div>
            <h2 className="text-3xl md:text-4xl font-bold text-foreground">
              Sell the Capability, Not the Platform Page
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Three fully-integrated solution stacks — each covering a complete regulated lifecycle from
              ingestion through audit-ready receipt. Priced as enterprise bundles, not individual modules.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 mb-6">

            {/* Bundle 1 — AI Governance On-Prem & C2 */}
            <div className="rounded-2xl border border-violet-500/35 bg-gradient-to-b from-violet-500/8 to-transparent p-6 flex flex-col">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-violet-500/15 text-violet-400 shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-mono uppercase tracking-widest text-violet-400/70 mb-0.5">Bundle 01 · Mission Critical</div>
                    <span className="text-xs font-bold text-violet-200 bg-violet-500/20 border border-violet-500/40 px-2 py-0.5 rounded-full">$249/mo</span>
                  </div>
                  <h3 className="text-sm font-bold text-violet-200 leading-tight">End-to-End AI Governance<br/>On-Prem &amp; C2</h3>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                Full sovereign AI governance lifecycle — RTOS-embedded inference gating through C2 deployment
                sovereignty, on-prem air-gap compliance, and continuous SOC 2 readiness. Every decision sealed
                in a tamper-evident PCM receipt chain. No cloud dependency.
              </p>
              <div className="space-y-1.5 mb-5 flex-1">
                {[
                  { label: "AIGoverner^RTOS Quadradisic Engine",      path: "aigoverner-rtos" },
                  { label: "C2 Deployment Governance + Epoch Seals",  path: "nucleus-c2-deploy" },
                  { label: "On-Prem Air-Gap Deploy + POAM Gate",      path: "on-prem-deploy" },
                  { label: "RTOS-Agnostic Governance Wrapper",        path: "rtos-agnostic-wrapper" },
                  { label: "Local Training Governance + CRTA",        path: "local-training-governance" },
                  { label: "SOC 2 Continuous Readiness",              path: "soc2-readiness" },
                  { label: "OT SCADA Command Authorization Gate",     path: "ot-govern" },
                  { label: "AI Governance Proof Chain",               path: "nucleus-ai-gov-chain" },
                  { label: "GP Relay Live — gpcybersecurity.com",     path: "gp-relay-live" },
                ].map(({ label, path }) => (
                  <a key={path} href={`${BASE}${path}`} className="flex items-center gap-2 group">
                    <ChevronRight className="w-3 h-3 text-violet-400/50 shrink-0 group-hover:text-violet-300 transition-colors" />
                    <span className="text-[13px] text-muted-foreground/80 group-hover:text-foreground transition-colors leading-tight">{label}</span>
                  </a>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 mb-4">
                {["NIST AI RMF", "EU AI Act", "ATO / FedRAMP", "CMMC L2", "IEC 62443", "DoD C2"].map(t => (
                  <span key={t} className="text-[8px] font-mono border border-violet-500/25 bg-violet-500/8 text-violet-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>
              <div className="flex gap-2">
                <a href={`${BASE}aigoverner-rtos`} className="flex items-center justify-center gap-2 flex-1 py-2.5 rounded-xl border border-violet-500/40 bg-violet-500/10 text-violet-300 text-xs font-mono font-bold hover:bg-violet-500/20 transition-colors">
                  Explore <ChevronRight className="w-3.5 h-3.5" />
                </a>
                <a href="https://whop.com/checkout/plan_0FNBNpaPkLJFe" target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 flex-1 py-2.5 rounded-xl border border-violet-400/60 bg-violet-500/25 text-violet-100 text-xs font-mono font-bold hover:bg-violet-500/40 transition-colors">
                  <Zap className="w-3 h-3" /> Subscribe
                </a>
              </div>
            </div>

            {/* Bundle 2 — End-to-End Cybersecurity */}
            <div className="rounded-2xl border border-red-500/35 bg-gradient-to-b from-red-500/8 to-transparent p-6 flex flex-col">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-red-500/15 text-red-400 shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-[13px] font-mono uppercase tracking-widest text-red-400/70 mb-0.5">Bundle 02 · Defense Grade</div>
                    <span className="text-xs font-bold text-red-200 bg-red-500/20 border border-red-500/40 px-2 py-0.5 rounded-full">$199/mo</span>
                  </div>
                  <h3 className="text-sm font-bold text-red-200 leading-tight">End-to-End<br/>Cybersecurity</h3>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                Zero-trust OT/IT cybersecurity from threat ingestion through offline compliance audit pack.
                SpiderClaw gap analysis, CMMC L2 evidence spine, VeriGate receipt chain, and SCADA command
                authorization — fully verified, no vendor lock-in.
              </p>
              <div className="space-y-1.5 mb-5 flex-1">
                {[
                  { label: "SpiderClaw Continuous Threat Analysis",   path: "zeroclaw" },
                  { label: "CMMC L2 Evidence Hub (110 practices)", path: "cmmc-evidence" },
                  { label: "OT Compliance L2 — Purdue Zone Map",    path: "ot-compliance-l2" },
                  { label: "OT Network Defense Architecture",        path: "ot-network-defense" },
                  { label: "VeriGate Receipt + CRTA Chain",          path: "verigate" },
                  { label: "Offline CMMC Compliance Chain",          path: "offline-compliance-chain" },
                  { label: "OT SCADA Govern Gate (SCART)",           path: "ot-govern" },
                  { label: "SpiderClaw — Local Compliance Agent",   path: "get-spiderclaw" },
                ].map(({ label, path }) => (
                  <a key={path} href={`${BASE}${path}`} className="flex items-center gap-2 group">
                    <ChevronRight className="w-3 h-3 text-red-400/50 shrink-0 group-hover:text-red-300 transition-colors" />
                    <span className="text-[13px] text-muted-foreground/80 group-hover:text-foreground transition-colors leading-tight">{label}</span>
                  </a>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 mb-4">
                {["CMMC L2", "NERC CIP-007", "IEC 62443-3-3", "NIST 800-82", "10 CFR 73.54", "Zero Trust"].map(t => (
                  <span key={t} className="text-[8px] font-mono border border-red-500/25 bg-red-500/8 text-red-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>
              <div className="flex gap-2">
                <a href={`${BASE}zeroclaw`} className="flex items-center justify-center gap-2 flex-1 py-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-mono font-bold hover:bg-red-500/20 transition-colors">
                  Explore <ChevronRight className="w-3.5 h-3.5" />
                </a>
                <a href="https://whop.com/checkout/plan_ArChbEgBnLxN9" target="_blank" rel="noopener noreferrer" className="flex items-center justify-center gap-1.5 flex-1 py-2.5 rounded-xl border border-red-400/60 bg-red-500/25 text-red-100 text-xs font-mono font-bold hover:bg-red-500/40 transition-colors">
                  <Zap className="w-3 h-3" /> Subscribe
                </a>
              </div>
            </div>

            {/* Bundle 3 — PCM Integration for Critical Infrastructure */}
            <div className="rounded-2xl border border-cyan-500/35 bg-gradient-to-b from-cyan-500/8 to-transparent p-6 flex flex-col">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-400 shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[13px] font-mono uppercase tracking-widest text-cyan-400/70 mb-0.5">Bundle 03 · Critical Infrastructure</div>
                  <h3 className="text-sm font-bold text-cyan-200 leading-tight">End-to-End PCM Integration<br/>for Critical Infrastructure</h3>
                </div>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-4">
                The Nucleus PCM codec integrated across every critical infrastructure vertical — nuclear,
                maritime, SCADA, financial signal, and embedded RTOS. Tamper-evident govern gates for every
                command class, with self-verifiable HMAC receipts auditors can verify offline.
              </p>
              <div className="space-y-1.5 mb-5 flex-1">
                {[
                  { label: "Nucleus PCM Codec + Integration Testbed", path: "pcm-testbed" },
                  { label: "GP-RTOS FreeRTOS Governance Core",        path: "gp-rtos" },
                  { label: "Nuclear RTOS Security Suite",              path: "nuclear-rtos-security" },
                  { label: "Maritime RTOS + NMEA/VDR Governance",     path: "aigoverner-rtos-maritime" },
                  { label: "VCG Trade Govern Gate + TGR Receipts",    path: "vcg-integration" },
                  { label: "OT SCADA Govern Gate + SCART Receipts",   path: "ot-govern" },
                  { label: "SDK Quickstart — 5-step integration",     path: "vcg-sdk" },
                  { label: "Live Govern Gate Benchmark",               path: "govern-benchmark" },
                ].map(({ label, path }) => (
                  <a key={path} href={`${BASE}${path}`} className="flex items-center gap-2 group">
                    <ChevronRight className="w-3 h-3 text-cyan-400/50 shrink-0 group-hover:text-cyan-300 transition-colors" />
                    <span className="text-[13px] text-muted-foreground/80 group-hover:text-foreground transition-colors leading-tight">{label}</span>
                  </a>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5 mb-4">
                {["FreeRTOS / SafeRTOS", "NERC CIP-007", "IMO SOLAS", "NIST SP 800-82", "IEC 62443", "DO-178C"].map(t => (
                  <span key={t} className="text-[8px] font-mono border border-cyan-500/25 bg-cyan-500/8 text-cyan-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>
              <a href={`${BASE}pcm-testbed`} className="flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 text-xs font-mono font-bold hover:bg-cyan-500/20 transition-colors">
                Explore Bundle <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* ── Secure Communications Suite Featured Strip ──────────────── */}
          <div className="mb-6 rounded-2xl border border-[#00FFC8]/30 bg-gradient-to-r from-[#00FFC8]/8 via-transparent to-[#00E5FF]/8 p-6 flex flex-col gap-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
              <div className="p-3 rounded-2xl bg-[#00FFC8]/15 text-[#00FFC8] shrink-0">
                <Lock className="w-7 h-7" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <span className="text-[13px] font-mono uppercase tracking-widest text-[#00FFC8]/60">Secure Communications · GP-#769–#819 · FAM-PQM + FAM-SC + FAM-ML + FAM-MB</span>
                  <span className="text-[13px] font-mono border border-[#00FFC8]/30 bg-[#00FFC8]/10 text-[#00FFC8]/80 px-1.5 py-0.5 rounded">ML-KEM-768 · ML-DSA-65 · NIST FIPS 203/204</span>
                </div>
                <h3 className="text-base font-bold text-white leading-tight mb-1">
                  Guardian Posse™ <span className="text-[#00FFC8]">Secure Communications Suite</span> — Messenger · Video · Live Meetings
                </h3>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Post-quantum end-to-end encrypted group messaging, PQC video streaming, and live WebRTC video calls —
                  every session, background selection, join, and closure sealed with ML-KEM-768 + ML-DSA-65 CRTA receipts.
                </p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {["ML-KEM-768", "ML-DSA-65", "CNSA 2.0 Cat 3", "WebRTC P2P", "CRTA Receipts", "DoD 8523.01"].map(t => (
                    <span key={t} className="text-[8px] font-mono border border-[#00FFC8]/20 bg-[#00FFC8]/8 text-[#00FFC8]/60 px-1.5 py-0.5 rounded">{t}</span>
                  ))}
                </div>
              </div>
            </div>
            {/* Action row */}
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center sm:justify-end pt-1 border-t border-[#00FFC8]/10">
              <a href={`${BASE}pq-messenger`} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8 text-[#00FFC8] text-xs font-mono font-bold hover:bg-[#00FFC8]/15 transition-colors whitespace-nowrap">
                Secure Messenger <ChevronRight className="w-3.5 h-3.5" />
              </a>
              <a href={`${BASE}secure-comms`} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#00FFC8]/30 bg-[#00FFC8]/8 text-[#00FFC8] text-xs font-mono font-bold hover:bg-[#00FFC8]/15 transition-colors whitespace-nowrap">
                SC Capabilities <ChevronRight className="w-3.5 h-3.5" />
              </a>
              <a href={`${BASE}secure-meet`} className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#00FFC8]/60 bg-[#00FFC8]/25 text-[#00FFC8] text-xs font-mono font-bold hover:bg-[#00FFC8]/35 transition-colors whitespace-nowrap">
                <Zap className="w-3 h-3" /> 🔴 Secure Meet (Live)
              </a>
            </div>
          </div>

          {/* Consumer pricing grid */}
          <div className="mt-2">
            <p className="text-center text-xs font-mono uppercase tracking-widest text-muted-foreground/60 mb-4">Individual &amp; Consumer Plans</p>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              {[
                { label: "Kojie Talent Scout", sub: "AI recruiting platform", price: 49, link: "/talent-scout", cta: "Start Free Trial", color: "amber" },
                { label: "Verified Legal AI", sub: "Legal query engine", price: 39, link: "/verified-legal-ai", cta: "Start Free Trial", color: "cyan" },
                { label: "Scout + Legal Bundle", sub: "Both apps — save $19/mo", price: 69, link: "/talent-scout", cta: "Best Value", color: "violet" },
                { label: "Guardian Posse QS", sub: "Nuclear decommissioning QS", price: 99, whopLink: "https://whop.com/checkout/plan_gpjuNUnxjyKSF", cta: "Subscribe", color: "emerald" },
              ].map(({ label, sub, price, link, whopLink, cta, color }) => {
                const colorMap: Record<string, { border: string; bg: string; badge: string; btn: string }> = {
                  amber:   { border: "border-amber-500/30",   bg: "from-amber-500/5",   badge: "text-amber-300 bg-amber-500/15 border-amber-500/30",   btn: "border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20" },
                  cyan:    { border: "border-cyan-500/30",    bg: "from-cyan-500/5",    badge: "text-cyan-300 bg-cyan-500/15 border-cyan-500/30",    btn: "border-cyan-500/40 bg-cyan-500/10 text-cyan-200 hover:bg-cyan-500/20" },
                  violet:  { border: "border-violet-500/30",  bg: "from-violet-500/5",  badge: "text-violet-300 bg-violet-500/15 border-violet-500/30",  btn: "border-violet-500/50 bg-violet-500/20 text-violet-100 hover:bg-violet-500/30" },
                  emerald: { border: "border-emerald-500/30", bg: "from-emerald-500/5", badge: "text-emerald-300 bg-emerald-500/15 border-emerald-500/30", btn: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20" },
                };
                const c = colorMap[color];
                const href = whopLink ?? link;
                const external = !!whopLink;
                return (
                  <div key={label} className={`rounded-xl border ${c.border} bg-gradient-to-b ${c.bg} to-transparent p-4 flex flex-col gap-3`}>
                    <div>
                      <p className="text-xs font-semibold text-foreground leading-tight">{label}</p>
                      <p className="text-[13px] text-muted-foreground/60 mt-0.5">{sub}</p>
                    </div>
                    <div className="flex items-baseline gap-1">
                      <span className="text-xl font-black text-foreground">${price}</span>
                      <span className="text-[13px] text-muted-foreground/60">/mo</span>
                    </div>
                    <a
                      href={href}
                      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                      className={`w-full text-center py-1.5 rounded-lg border text-[13px] font-mono font-bold transition-colors ${c.btn}`}
                    >
                      {cta}
                    </a>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Enterprise CTA */}
          <div className="rounded-2xl border border-border/50 bg-card/60 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <p className="font-bold text-foreground text-sm mb-0.5">Enterprise Bundle Pricing</p>
              <p className="text-xs text-muted-foreground leading-relaxed max-w-xl">
                Source-auditable code, on-prem deploy option, dedicated integration support, and a compliance evidence package included. Multi-bundle discount available.
              </p>
            </div>
            <a
              href="mailto:hello@kojie.works?subject=Enterprise Bundle Inquiry"
              className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground text-xs font-bold rounded hover:bg-primary/90 transition-colors uppercase tracking-wide whitespace-nowrap"
            >
              <Zap className="w-3.5 h-3.5" /> Contact for Enterprise Pricing
            </a>
          </div>
        </div>
      </section>

      {/* ── Nuclear Decommissioning — Primary Vertical callout ───────────── */}
      <section className="py-14 border-t border-border relative overflow-hidden bg-gradient-to-br from-primary/5 to-transparent">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex flex-wrap items-center gap-3 mb-5">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/40 bg-primary/10 text-primary text-xs font-mono uppercase tracking-widest font-bold">
              Primary Vertical
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/80">
              MARSSIM · 10 CFR 50/61 · NRC · GP-PCM-UC-001
            </span>
          </div>

          <div className="grid md:grid-cols-2 gap-10 items-start mb-10">
            <div>
              <h2 className="font-serif text-3xl md:text-4xl font-bold tracking-tight mb-4 text-foreground leading-tight">
                Nuclear Decommissioning
                <br />
                <span className="text-primary">The First Production Testbed</span>
              </h2>
              <p className="text-base text-muted-foreground leading-relaxed mb-6">
                Radiation sensors degrade on a known curve, their data is legally required to
                be tamper-evident under 10 CFR Part 50, and MARSSIM Class 1 surveys demand
                simultaneous multi-sensor co-location proof. This is the vertical where
                every VeriGate property — session continuity, cross-stream alignment,
                wear-keyed evolution — is production-meaningful, not theoretical.
              </p>

              <div className="space-y-3 mb-6">
                {[
                  { label: "Gap A — Session Continuity", sub: "Reboot events don't break the audit chain. sha256 boundary records bind sessions across power-loss events.", color: "border-violet-500/40 text-violet-300" },
                  { label: "Gap B — Cross-Stream Alignment", sub: "Gamma + neutron + thermal co-location proved cryptographically. One bundle hash, not three timestamps.", color: "border-rose-500/40 text-rose-300" },
                  { label: "PCM-I–XII Wear Oracle", sub: "12 composition innovations map directly to real sensor lifecycle: dose rate, thermal stress, write-cycle count.", color: "border-primary/40 text-primary" },
                ].map((item) => (
                  <div key={item.label} className={`flex items-start gap-3 pl-3 border-l-2 ${item.color.split(' ')[0]}`}>
                    <div>
                      <p className={`text-xs font-bold ${item.color.split(' ')[1]} uppercase tracking-widest`}>{item.label}</p>
                      <p className="text-xs text-muted-foreground/88 leading-relaxed mt-0.5">{item.sub}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <a
                  href="/guardianposse-grid/nuclear-telemetry"
                  className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded font-bold text-sm hover:bg-primary/90 transition-colors uppercase tracking-widest font-mono"
                >
                  Live Telemetry →
                </a>
                <a
                  href="/guardianposse-grid/verigate-first-use-case"
                  className="inline-flex items-center gap-2 border border-primary/40 px-5 py-2.5 rounded font-bold text-sm text-primary hover:bg-primary/10 transition-colors uppercase tracking-widest font-mono"
                >
                  Gap A + Gap B
                </a>
                <a
                  href="/kojie-tools/#nuclear-vertical"
                  className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded font-bold text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors uppercase tracking-widest font-mono"
                >
                  40+ Nuclear Tools →
                </a>
              </div>
            </div>

            <div className="space-y-3">
              {[
                { stage: "01 — Survey Plan",       tools: "MARSSIM WRS · Sample Size · Scan Planner · Contamination Mapper",   color: "border-cyan-500/30 text-cyan-400" },
                { stage: "02 — Dose Assessment",   tools: "ALARA Dose Budget · MDA/MDC · Dose Rate & Stay Time · DAC Calc",   color: "border-yellow-500/30 text-yellow-400" },
                { stage: "03 — Characterization",  tools: "DCGL Calc · Waste Class · NuDat Lookup · Volumetric Activation",   color: "border-orange-500/30 text-orange-400" },
                { stage: "04 — D&D Execution",     tools: "Cutting & Segmentation · Laser Decon · Lead-on-Pipe · Cask Heat",  color: "border-rose-500/30 text-rose-400" },
                { stage: "05 — Close-out",         tools: "Transport Index · Pu Shipment Map · Decom Cost · 50.59 Screener",  color: "border-violet-500/30 text-violet-400" },
              ].map((row) => (
                <div key={row.stage} className={`rounded-lg border ${row.color.split(' ')[0]} bg-muted/5 px-4 py-3 flex gap-3 items-start`}>
                  <span className={`text-xs font-mono font-bold ${row.color.split(' ')[1]} uppercase tracking-widest shrink-0 mt-0.5 w-20`}>{row.stage}</span>
                  <span className="text-xs text-muted-foreground/88 leading-relaxed">{row.tools}</span>
                </div>
              ))}

              <div className="rounded-lg border border-border bg-muted/5 px-4 py-3 mt-1">
                <p className="text-xs font-mono uppercase tracking-widest text-primary/88 mb-1">GP-PCM-UC-001 · Honesty posture</p>
                <p className="text-xs text-muted-foreground/85 leading-relaxed">
                  Gap A &amp; Gap B are formally proved in Isabelle/HOL (0 sorry). Demo runs on
                  surrogate PCM silicon (build host, not on-target). NRC certification is a separate
                  process — these are mathematical proof claims, not regulatory approval.
                </p>
              </div>
            </div>
          </div>

          {/* ── Live Testbed Grid ───────────────────────────────────────────── */}
          <div className="border-t border-border/60 pt-8">
            <div className="flex items-center gap-3 mb-5">
              <span className="flex h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="text-xs font-mono uppercase tracking-widest text-primary">Live Testbeds — running now on this server</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {[
                {
                  href: "/guardianposse-grid/nuclear-telemetry",
                  label: "01 · Nuclear Telemetry",
                  title: "MARSSIM Radiation Sensor Stream",
                  desc: "Gamma + neutron + thermal sensors streaming live. Cross-stream bundle hash proved per tick — Gap B running in production.",
                  tags: ["Gap B · live", "10 CFR 50", "MARSSIM"],
                  accent: "border-cyan-500/40 hover:border-cyan-400/60",
                  tagColor: "text-cyan-300 border-cyan-500/30 bg-cyan-500/5",
                },
                {
                  href: "/guardianposse-grid/verigate-first-use-case",
                  label: "02 · VeriGate First Use Case",
                  title: "Gap A + Gap B Proof Demo",
                  desc: "Session boundary records close across simulated power-loss. Isabelle/HOL-proved continuity and co-location properties rendered live.",
                  tags: ["Isabelle proved", "Gap A · Gap B", "0 sorry"],
                  accent: "border-violet-500/40 hover:border-violet-400/60",
                  tagColor: "text-violet-300 border-violet-500/30 bg-violet-500/5",
                },
                {
                  href: "/guardianposse-grid/pcm-c2",
                  label: "03 · PCM C2 Pipeline",
                  title: "Command & Control Pipeline",
                  desc: "Live PCM-I–XII codec pipeline with Hamming sparkline, CRTA verification table, and cross-node swarm consensus — RoE and Leap A mission seeding active.",
                  tags: ["PCM-I–XII live", "CRTA chain", "RoE · Leap A"],
                  accent: "border-rose-500/40 hover:border-rose-400/60",
                  tagColor: "text-rose-300 border-rose-500/30 bg-rose-500/5",
                },
                {
                  href: "/guardianposse-grid/linac",
                  label: "04 · Linac Optical Lab",
                  title: "HD Radiographic Frame Custody",
                  desc: "Bit-exact HD radiographic frames gated through the 5-family VeriGate check — pHash temporal chain, GOP Merkle, codec allowlist, sequence gap, CRTA iterative tag.",
                  tags: ["5-family gate", "pHash chain", "Lossless HD"],
                  accent: "border-amber-500/40 hover:border-amber-400/60",
                  tagColor: "text-amber-300 border-amber-500/30 bg-amber-500/5",
                },
                {
                  href: "/guardianposse-grid/nuclear-telemetry",
                  label: "05 · AI Governed MARSSIM Survey",
                  title: "Guardian Posse × Brown Federal Services",
                  desc: "AI-governed MARSSIM radiation survey with live nuclear telemetry — gamma + neutron + thermal sensors sealed by VeriGate. DOE project controls powered by Brown Federal Services.",
                  tags: ["BFS Partnership", "MARSSIM Class 1", "DOE · NRC 10 CFR 50"],
                  accent: "border-blue-500/40 hover:border-blue-400/60",
                  tagColor: "text-blue-300 border-blue-500/30 bg-blue-500/5",
                },
              ].map((tb) => (
                <a
                  key={tb.label}
                  href={tb.href}
                  className={`group block rounded-xl border bg-card/60 p-5 transition-all hover:bg-card hover:shadow-[0_0_24px_-8px_rgba(0,229,255,0.25)] ${tb.accent}`}
                >
                  <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">{tb.label}</div>
                  <h3 className="font-bold text-foreground text-sm leading-snug mb-2 group-hover:text-primary transition-colors">{tb.title}</h3>
                  <p className="text-xs text-muted-foreground/85 leading-relaxed mb-3">{tb.desc}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {tb.tags.map((tag) => (
                      <span key={tag} className={`text-[13px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${tb.tagColor}`}>{tag}</span>
                    ))}
                  </div>
                </a>
              ))}
            </div>
          </div>

          {/* Pi³ × SpiderClaw™ OT/IT Governance — trigger card */}
          <div className="mt-6 border-t border-border/60 pt-6">
            <button
              onClick={() => setShowPiGov(true)}
              className="w-full text-left rounded-xl border border-primary/25 bg-primary/5 hover:bg-primary/10 hover:border-primary/40 transition-all p-5 group"
            >
              <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
                <div className="flex items-center gap-3 flex-1">
                  <div className="w-9 h-9 rounded-lg bg-primary/15 border border-primary/30 flex items-center justify-center shrink-0">
                    <Cpu className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="text-xs font-mono uppercase tracking-widest text-primary mb-0.5">OT/IT Governance · FAM-PCT · FAM-SC2</div>
                    <p className="text-sm text-foreground font-bold">Pi³ <span className="text-primary">×</span> SpiderClaw™ — Full OT/IT Governance Stack</p>
                    <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                      Raspberry Pi field agents plug into any OT/IT network. SpiderClaw™ runs on-device. Nucleus Hub aggregates the chain.
                      Submarine, sub-sea &amp; air-gap ready. Small device — super server power.
                    </p>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-2 px-4 py-2 bg-primary/15 border border-primary/30 text-primary font-bold rounded-lg font-mono text-xs uppercase tracking-widest group-hover:bg-primary/25 transition-all">
                  <Radio className="w-4 h-4" />
                  View Architecture
                  <ChevronRight className="w-3.5 h-3.5" />
                </div>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {["GP-#1264–#1271 FAM-PCT", "SpiderClaw™ V2", "Nucleus Testbed", "Air-Gap Relay", "Sub-Sea Ready", "DARPA Edge AI"].map(tag => (
                  <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-primary/8 border border-primary/15 text-primary/80">{tag}</span>
                ))}
              </div>
            </button>
          </div>

          {/* Brown Federal Services — Trusted Partner callout */}
          <div className="mt-4 border-t border-border/60 pt-6">
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4 rounded-xl border border-blue-500/25 bg-blue-500/5 p-5">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/25 flex items-center justify-center shrink-0">
                  <Building2 className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <div className="text-xs font-mono uppercase tracking-widest text-blue-400 mb-0.5">Trusted Partner · Nuclear Primary Vertical</div>
                  <p className="text-sm text-foreground font-bold">Guardian Posse × Brown Federal Services</p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                    Brown Federal Services — DOE executive relationships &amp; primary project controls — deploys the AI Governed MARSSIM Survey and Guardian QS platform directly to DOE program offices.
                  </p>
                </div>
              </div>
              <a
                href="/guardianposse-grid/nuclear-telemetry"
                className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 bg-blue-500/15 border border-blue-500/35 text-blue-300 font-bold rounded hover:bg-blue-500/25 transition-all uppercase tracking-widest font-mono text-xs whitespace-nowrap"
              >
                Live Telemetry →
              </a>
            </div>
          </div>
        </div>
      </section>

      <AiGovernanceSection />
      <MaritimeReadiness />
      <Comparison />
      <Architecture />
      <DeploymentStack />
      <Visualizer />
      <UseCases />
      <SecurityBenefit />
      <FeaturedArticle />
      <RtosGateSection />
      <ComplianceTerminal />
      <Ecosystem />
      <PatentPortfolio />

      <Calculator />
      <DCPipeline />
      <DCReadinessCalculator />
      <Faq />

      {/* Guardian Posse Investor Package */}
      <section className="py-10 border-t border-border bg-card/40 relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[56rem] h-48 bg-primary/4 blur-[120px] pointer-events-none" />

        <div className="container mx-auto px-6 max-w-5xl relative z-10">

          {/* Header */}
          <div className="mb-7">
            <div className="text-xs font-mono uppercase tracking-[0.25em] text-muted-foreground mb-3">
              Investor Package · Guardian Posse, LLC
            </div>
            <h3 className="text-3xl md:text-4xl font-bold text-foreground mb-3">
              38 Applications Filed. 5 Live Products.<br className="hidden md:block" /> One Platform.
            </h3>
            <p className="text-muted-foreground max-w-2xl leading-relaxed">
              Guardian Posse filed 38 patent applications on July 7, 2026 covering verified AI,
              attestation composition, formal methods, biometric PUF evolution, adversarial drift detection,
              geometric codebook design, Riemannian VQ-VAE, PCM wear-leveling, multimedia video attestation,
              and regulated-industry automation —
              each backed by a live, production-tested implementation.
              Five products are in active deployment today across nuclear decommissioning,
              legal AI, engineering automation, talent intelligence, and cybersecurity.
            </p>
          </div>

          {/* Stat row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
            {[
              { n: '28',   l: 'Applications filed', sub: 'Non-provisional utility · Filed 2026-07-07', icon: FileText },
              { n: '5',    l: 'Live products',          sub: 'Shipping to paying customers',     icon: Zap },
              { n: '263',  l: 'Free calculators',       sub: 'Regulated engineering tools',      icon: Cpu },
              { n: '12',   l: 'AI agents per query',    sub: 'Multi-agent verified consensus',   icon: ShieldCheck },
            ].map(({ n, l, sub, icon: Icon }) => (
              <div key={l} className="border border-border bg-background rounded-xl p-5 text-center">
                <Icon className="w-4 h-4 text-primary mx-auto mb-2" />
                <div className="font-mono text-2xl text-primary font-bold leading-none mb-1">{n}</div>
                <div className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold leading-tight mb-1">{l}</div>
                <div className="text-xs text-muted-foreground leading-tight">{sub}</div>
              </div>
            ))}
          </div>

          {/* Product lines */}
          <div className="mb-5">
            <div className="text-xs font-mono uppercase tracking-widest text-primary mb-4">Active product lines</div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                { icon: ShieldCheck,  name: 'Guardian QS',                 role: 'Nuclear D&D platform · BFS Partnership',  desc: 'MARSSIM-compliant decommissioning calculators, CMII Vault, project controls, and verified AI output — all sha256-chained. Deployed with Brown Federal Services at DOE program sites.' },
                { icon: Activity,    name: 'AI Governed MARSSIM Survey',  role: 'Guardian Posse × Brown Federal Services', desc: 'AI-governed MARSSIM radiation site characterization with live nuclear telemetry. VeriGate-sealed gamma + neutron + thermal sensor streams. NRC 10 CFR 50/61 tamper-evident evidence chain.' },
                { icon: BookOpen,    name: 'AutoSpec',                    role: 'Engineering automation',                  desc: '263 free regulated calculators spanning nuclear, power, oil & gas, civil, cybersecurity, and biomedical domains.' },
                { icon: Users,       name: 'Talent Scout',                role: 'Recruiting intelligence',                 desc: 'AI-sourced candidate pipelines with BEM-calibrated matching, multi-agent scoring, and in-app reply threading.' },
                { icon: Lock,        name: 'Kojie Tools',                 role: 'Nuclear decommissioning AI',              desc: 'AI agent orchestra for nuclear D&D: hot-cell decommissioning, ALARA, RWP builder, PQC, and formal verification.' },
              ].map((p) => (
                <div key={p.name} className="border border-border bg-background rounded-xl p-5 flex gap-4">
                  <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                    <p.icon className="w-4 h-4 text-primary" />
                  </div>
                  <div>
                    <div className="font-bold text-foreground text-sm">{p.name}</div>
                    <div className="text-xs font-mono uppercase tracking-widest text-primary mb-1.5">{p.role}</div>
                    <p className="text-muted-foreground text-xs leading-relaxed">{p.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Patent portfolio summary */}
          <div id="ip-portfolio" className="mb-5 border border-border bg-background rounded-xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <Scale className="w-4 h-4 text-primary" />
              </div>
              <div>
                <div className="font-bold text-foreground">IP Portfolio — 28 Filed Inventions</div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Filed 2026-07-07 · USPTO patent applications pending</div>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-4">
              {[
                { group: 'VeriGate & Edge Attestation',     ids: '#01 CRTA · #02 VTS Edge · #05 OPM · #06 VTS Duality · #27 Input-Bound Receipts · #28 Attestation Composition Algebra' },
                { group: 'Talent & Matching',               ids: '#03 BEM-Calibrated Matching · #10 Truth Sequence Cohort Fitness · #16 Self-Calibrating Veto Shadow Book · #18 Quorum Hysteresis' },
                { group: 'Formal Methods & Safety',         ids: '#08 Platt Calibration Bounds · #12 ARCOS Assurance Case · #13 Consensus Gate · #14 OT Safety Floor · #15 Reproducibility Harness' },
                { group: 'Outdoor & Vision Intelligence',   ids: '#23 Regulation-Aware Trail Vision · #24 Outdoor Truth Intelligence · #25 Offline Regulation Intelligence · #26 Context-Weighted Trip Planning' },
                { group: 'Sensor & Signal Processing',      ids: '#17 Guard Quality Self-Audit · #19–#21 ELS 3D Cylinder / Resonance / Convergence · #22 Hebrew Transliteration' },
              ].map((g) => (
                <div key={g.group} className="border border-border/60 rounded-lg p-3">
                  <div className="text-xs font-mono uppercase tracking-widest text-primary mb-1 font-semibold">{g.group}</div>
                  <div className="text-xs text-muted-foreground leading-relaxed font-mono">{g.ids}</div>
                </div>
              ))}
            </div>
            <p className="text-xs font-mono text-muted-foreground/88 leading-relaxed">
              38 non-provisional utility applications filed 2026-07-07 (#01–#28, #34–#43). Portfolio now spans #01–#1218 —
              890+ inventions total, 38 filed as non-provisional utility applications.
              "Patent Pending" status displayed only after USPTO filing receipt is confirmed.
              #28 Attestation Composition Algebra is the synthesis capstone — composing and generalizing #01–#27 into a single
              re-derivable trust score with a no-laundering severity floor. Arithmetic core machine-checked by SMT (Z3).
              Every filing is backed by a live, production-tested implementation.
            </p>
          </div>

          {/* Team strength */}
          <div className="mb-5 border border-border bg-background rounded-xl p-6">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center shrink-0">
                <Users className="w-4 h-4 text-primary" />
              </div>
              <div>
                <div className="font-bold text-foreground">Team Execution Depth</div>
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground">Résumé-backed · basis-verified · not self-reported</div>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {[
                { v: '$3.4B',  l: 'DOE project portfolios managed', sub: 'Nuclear D&D · ARRA · transitions' },
                { v: '28+',   l: 'Years nuclear PM experience',     sub: 'Portsmouth · LANL · $2.1B NNN-BWXT' },
                { v: '5',     l: 'Active product deployments',      sub: 'Real customers, real revenue runway' },
                { v: 'VeriGate', l: 'Verification framework',        sub: 'Guardian Posse · Kojie Collins · Isabelle/HOL' },
              ].map(({ v, l, sub }) => (
                <div key={l} className="border border-border/60 rounded-lg p-3 text-center">
                  <div className="font-mono text-lg text-primary font-bold leading-none mb-1">{v}</div>
                  <div className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold leading-tight mb-1">{l}</div>
                  <div className="text-xs text-muted-foreground leading-tight">{sub}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Valuation scenarios + download — admin-gated */}
          <div className="border border-primary/20 bg-primary/[0.03] rounded-xl p-6 space-y-5">
            <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 mb-2">
                  <TrendingUp className="w-4 h-4 text-primary" />
                  <div className="text-xs font-mono uppercase tracking-[0.25em] text-primary font-semibold">
                    Valuation Summary 2026
                  </div>
                </div>
                <p className="text-sm text-muted-foreground max-w-xl mb-3">
                  Independent methodology. Three scenarios across a 28-application runway, 5-product TAM,
                  and verified team execution record. Updated to reflect Attestation Composition (#28)
                  and expanded product line revenue.
                </p>
                <div className="flex flex-wrap gap-4 text-xs font-mono">
                  <span className="text-muted-foreground">Bear <span className="text-foreground font-bold">$8–12M</span></span>
                  <span className="text-primary">·</span>
                  <span className="text-muted-foreground">Base <span className="text-foreground font-bold">$22–30M</span></span>
                  <span className="text-primary">·</span>
                  <span className="text-muted-foreground">Bull <span className="text-foreground font-bold">$50–80M</span></span>
                </div>
              </div>

              {/* Download buttons — shown only when admin token is present */}
              {adminToken ? (
                <div className="flex flex-col sm:flex-row gap-3 shrink-0">
                  <a
                    href={`${BASE}valuation-2026.html`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 border border-border bg-background hover:bg-muted px-5 py-3 text-sm font-bold uppercase tracking-wide transition-all text-foreground rounded"
                  >
                    <ExternalLink className="w-4 h-4 text-primary" />
                    Open in Browser
                  </a>
                  <a
                    href={`${BASE}guardian-posse-valuation-2026.zip`}
                    download
                    className="inline-flex items-center gap-2 bg-foreground text-background hover:bg-foreground/90 px-5 py-3 text-sm font-bold uppercase tracking-wide transition-all rounded"
                  >
                    <Download className="w-4 h-4" />
                    Download ZIP
                  </a>
                </div>
              ) : (
                <div className="shrink-0 flex items-center gap-2 border border-amber-500/30 bg-amber-500/[0.06] rounded px-4 py-3 text-xs font-mono uppercase tracking-widest text-amber-300">
                  <Lock className="w-3.5 h-3.5" />
                  Admin access required
                </div>
              )}
            </div>

            {/* OTP gate — shown when no admin token */}
            {!adminToken && (
              <div className="border border-border bg-card/60 rounded-lg p-5">
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
                  Admin verification — investor document access
                </div>

                {otpStep === 'idle' || otpStep === 'loading' ? (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="email"
                      placeholder="Admin email address"
                      value={otpEmail}
                      onChange={(e) => setOtpEmail(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && requestOtp()}
                      className="flex-1 border border-border bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/60 rounded"
                    />
                    <button
                      type="button"
                      disabled={!otpEmail || otpStep === 'loading'}
                      onClick={requestOtp}
                      className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 text-xs font-bold uppercase tracking-wide rounded hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      {otpStep === 'loading' ? 'Sending…' : 'Send Code'}
                    </button>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <input
                      type="text"
                      placeholder="6-digit code"
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && verifyOtp()}
                      maxLength={6}
                      className="flex-1 border border-border bg-background px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary/60 rounded tracking-widest"
                    />
                    <button
                      type="button"
                      disabled={otpCode.length < 6}
                      onClick={verifyOtp}
                      className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-4 py-2 text-xs font-bold uppercase tracking-wide rounded hover:bg-primary/90 transition-colors disabled:opacity-50"
                    >
                      Verify &amp; Unlock
                    </button>
                    <button
                      type="button"
                      onClick={() => { setOtpStep('idle'); setOtpCode(''); }}
                      className="text-xs font-mono text-muted-foreground hover:text-foreground transition-colors"
                    >
                      ← Back
                    </button>
                  </div>
                )}

                {otpError && (
                  <p className="mt-2 text-xs text-red-400 font-mono">{otpError}</p>
                )}
                {otpStep === 'sent' && !otpError && (
                  <p className="mt-2 text-xs text-primary font-mono">
                    Code sent — check your inbox.
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="mt-4 flex flex-wrap gap-4 text-xs font-mono text-muted-foreground/85 uppercase tracking-widest">
            <span className="flex items-center gap-1.5"><FileText className="w-3 h-3" /> guardian-posse-valuation-2026.html</span>
            <span>·</span>
            <span>Self-prepared · Not a prospectus or audit</span>
            <span>·</span>
            <span>Admin-only download</span>
          </div>
        </div>
      </section>

      <CtaBand />

      {/* ── Family · Mission & Team ─────────────────────────────────────── */}
      <section className="py-14 border-t border-border relative overflow-hidden bg-gradient-to-br from-amber-950/20 via-background to-background">
        <div className="absolute inset-0 bg-grid opacity-10" />
        <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-48 bg-amber-500/5 blur-[100px] pointer-events-none" />
        <div className="container mx-auto px-6 max-w-5xl relative z-10">
          <div className="flex flex-col md:flex-row items-start md:items-center gap-10">
            {/* Left — mission text */}
            <div className="flex-1 min-w-0">
              <div className="inline-flex items-center gap-2 mb-4 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-xs font-mono uppercase tracking-widest text-amber-300">
                🔥 Family · Mission &amp; Team
              </div>
              <h2 className="text-2xl md:text-3xl font-bold mb-3 leading-tight">
                We Don't Just Build Tools.<br />
                <span className="text-amber-400">We Protect the People Who Use Them.</span>
              </h2>
              <p className="text-muted-foreground leading-relaxed mb-6 max-w-xl">
                Guardian Posse is a family — 4 human crew members and 24 AI agents unified around a single mission: prove that AI governance can be honest, cryptographic, and human-rooted. Every patent, every receipt chain, every proof is authored by people who care.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link
                  href="/family"
                  className="inline-flex items-center gap-2 px-6 py-3 bg-amber-500 text-black font-bold rounded hover:bg-amber-400 transition-all uppercase tracking-wide text-sm shadow-[0_0_24px_rgba(245,158,11,0.25)] hover:shadow-[0_0_36px_rgba(245,158,11,0.35)]"
                >
                  Meet the Family
                </Link>
                <Link
                  href="/team"
                  className="inline-flex items-center gap-2 px-6 py-3 border border-amber-500/30 bg-amber-500/5 text-amber-300 font-bold rounded hover:bg-amber-500/10 transition-all uppercase tracking-wide text-sm"
                >
                  Team Capability Matrix
                </Link>
              </div>
            </div>
            {/* Right — crew snapshot */}
            <div className="shrink-0 grid grid-cols-2 gap-3 md:w-64">
              {[
                { name: "Kojie Collins", role: "CEO & Founder" },
                { name: "Travis Taylor", role: "President & CIO" },
                { name: "Greg Hyatt", role: "COO · Web & App Dev" },
                { name: "Jeremy Millen", role: "Dir. Operations · EW" },
              ].map(m => (
                <div key={m.name} className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-3">
                  <div className="text-xs font-bold text-foreground leading-tight">{m.name}</div>
                  <div className="text-[10px] text-amber-400/80 font-mono mt-0.5 leading-tight">{m.role}</div>
                </div>
              ))}
              <div className="col-span-2 rounded-lg border border-border bg-muted/5 px-3 py-2 text-center">
                <span className="text-xs font-mono text-muted-foreground">+ 20 Hive Mind AI Agents</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Guardian Posse CTA Block */}
      <section className="py-12 bg-card border-t border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-20" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-3xl h-64 bg-primary/5 blur-[120px] pointer-events-none" />
        
        <div className="container mx-auto px-6 max-w-4xl text-center relative z-10">
          <div className="text-xs md:text-sm font-mono uppercase tracking-[0.35em] mb-5" style={{ color: '#D8E8F4' }}>
            Honesty · Integrity · Results
          </div>

          <h2 className="text-3xl md:text-5xl font-bold mb-6">Govern. Verify.<br />Comply.</h2>
          <p className="text-muted-foreground text-lg mb-7 max-w-2xl mx-auto leading-relaxed">
            Guardian Posse’s mission is critical infrastructure AI governance — every inference
            sealed, every model verified, every compliance framework mapped by receipt at inference time.
          </p>
          
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-7 text-sm font-mono text-muted-foreground uppercase tracking-widest border-y border-border/50 py-8">
            <div>Honesty</div>
            <div>Integrity</div>
            <div>Respect</div>
            <div>Passion</div>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <a 
              href="https://kojie.works/guardianposse-grid/#contact" 
              className="inline-flex px-8 py-4 bg-primary text-primary-foreground font-bold rounded hover:bg-primary/90 transition-all uppercase tracking-wide text-sm shadow-[0_0_30px_rgba(0,229,255,0.2)] hover:shadow-[0_0_40px_rgba(0,229,255,0.3)]"
            >
              Start Your Proof of Concept
            </a>
            <Link
              href="/verigate-pi-testbed"
              className="inline-flex px-8 py-4 border border-border bg-background/50 backdrop-blur-sm text-foreground font-bold rounded hover:bg-background transition-all uppercase tracking-wide text-sm"
            >
              See the Edge Verification Gate
            </Link>
            <Link
              href="/cmmc"
              className="inline-flex px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
            >
              CMMC Readiness Map
            </Link>
            <Link
              href="/cyber-ai-governance"
              className="inline-flex px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
            >
              AI Governance Bridge
            </Link>
            <Link
              href="/family"
              className="inline-flex px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
            >
              Family · Mission &amp; Team
            </Link>
            <Link
              href="/team"
              className="inline-flex px-8 py-4 text-muted-foreground hover:text-foreground font-bold transition-all uppercase tracking-wide text-sm underline decoration-border underline-offset-4"
            >
              Team Capability Matrix
            </Link>
          </div>
        </div>
      </section>
      
      <AnimatePresence>
        {showDcPsa && <DataCenterPsaModal onClose={() => setShowDcPsa(false)} />}
      </AnimatePresence>
      <PiGovernanceModal open={showPiGov} onClose={() => setShowPiGov(false)} />

      <footer className="py-10 border-t border-border bg-background text-center text-xs font-mono text-muted-foreground flex flex-col items-center gap-4">
        <div className="flex items-center gap-3 text-sm uppercase tracking-wider">
          <span className="font-bold text-foreground">Guardian Posse&trade;</span>
        </div>
        <div className="opacity-90">A product in the Verified AI Systems family. &copy; {new Date().getFullYear()} Guardian Posse, LLC &middot;{' '}
          <a href="https://kojie.works" target="_blank" rel="noreferrer" className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors">kojie.works</a></div>
        <div className="opacity-80 max-w-3xl px-6">All bandwidth and ROI metrics are mathematical estimates from payload profiles. The PCM codec is not represented as flight-critical, deterministic, RTOS-certified, safety-certified, or certification-ready in any vertical without separate written validation per deployment. DOE / sensitive deployments require codebook generation inside approved secure enclaves or air-gapped environments.</div>
      </footer>
    </div>
  );
}
