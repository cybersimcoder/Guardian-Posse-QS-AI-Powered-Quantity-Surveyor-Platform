import { useState, useEffect, useRef } from "react";
import { motion, useReducedMotion, AnimatePresence, type Variants } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import {
  GraduationCap, ArrowRight, ArrowUpRight, Download, ShieldCheck,
  Terminal, Server, FileCheck2, ClipboardList, BookOpen, CheckCircle2,
  Lock, Zap, Users, Activity, HardDrive, CalendarDays,
  Cpu, GitMerge, Radio, Package, BarChart2, Clock, Layers, Database,
  ChevronRight, Wifi, WifiOff,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
//  Animation presets
// ─────────────────────────────────────────────────────────────────────────────
const EASE = [0.16, 1, 0.3, 1] as const;

const fadeUp: Variants = {
  hidden: { opacity: 0, y: 24 },
  show:   { opacity: 1, y: 0,  transition: { duration: 0.6, ease: EASE } },
};
const stagger: Variants = {
  hidden: {},
  show:   { transition: { staggerChildren: 0.09 } },
};

// ─────────────────────────────────────────────────────────────────────────────
//  Data
// ─────────────────────────────────────────────────────────────────────────────

const JOURNEY_STAGES = [
  {
    day:   "Day 0",
    label: "Partner Agreement",
    color: "border-cyan-500/40 bg-cyan-500/5",
    badge: "text-cyan-400 border-cyan-500/30 bg-cyan-500/8",
    dot:   "bg-cyan-500",
    icon:  FileCheck2,
    steps: [
      "Brown AI partner agreement signed",
      "SpiderClaw license key provisioned and delivered",
      "Curriculum link + install key sent to onboarding contact",
      "Guardian Posse account created; evidence archive initialized",
    ],
  },
  {
    day:   "Day 1",
    label: "The Download",
    color: "border-emerald-500/40 bg-emerald-500/5",
    badge: "text-emerald-400 border-emerald-500/30 bg-emerald-500/8",
    dot:   "bg-emerald-500",
    icon:  Download,
    cmd:   "curl -fsSL https://kojie.works/spiderclaw/install.sh | bash",
    steps: [
      "One command installs SpiderClaw as a systemd service",
      "Runs on Raspberry Pi 4+ or any Linux host — no cloud, no internet dependency",
      "SpiderClaw registers and runs its first CMMC L1 scan within 2 minutes of install",
      "First HMAC-signed evidence receipt written to the local archive",
    ],
  },
  {
    day:   "Week 1",
    label: "First Governed Scan",
    color: "border-violet-500/40 bg-violet-500/5",
    badge: "text-violet-400 border-violet-500/30 bg-violet-500/8",
    dot:   "bg-violet-500",
    icon:  ShieldCheck,
    steps: [
      "CMMC L1: 12 of 17 practices auto-monitored on every scheduled run",
      "SOC 2 controls: 20 auto-monitored — mapped to Trust Services Criteria",
      "Gaps flagged → POAM entries drafted automatically in machine-readable format",
      "Scan receipts are HMAC-signed, tamper-evident, human-readable JSON",
    ],
  },
  {
    day:   "Month 1",
    label: "Full Governance Posture",
    color: "border-gold/40 bg-gold/5",
    badge: "text-yellow-400 border-yellow-500/30 bg-yellow-500/8",
    dot:   "bg-yellow-500",
    icon:  Activity,
    steps: [
      "SPRS attestation pack ready to submit — score, evidence, narrative",
      "Monthly auto-reports delivered: posture trend, new gaps, resolved items",
      "Evidence archive is growing, time-stamped, and auditor-ready",
      "Annual SPRS sprint replaced with a one-click export from continuous evidence",
    ],
  },
];

const GOVERNANCE_ARTIFACTS = [
  {
    icon:  FileCheck2,
    title: "Signed Scan Receipt",
    desc:  "Every scan produces a JSON receipt, HMAC-keyed to the device identity. Human-readable. Tamper-evident. Archived automatically.",
    tag:   "HMAC-signed · JSON",
    color: "border-cyan-500/25 bg-cyan-500/5 text-cyan-400",
  },
  {
    icon:  ShieldCheck,
    title: "CMMC L1 Coverage Map",
    desc:  "12 of 17 Level 1 practices auto-monitored on every run. Each practice links to the evidence record that backs it.",
    tag:   "CMMC L1 · 12 / 17",
    color: "border-emerald-500/25 bg-emerald-500/5 text-emerald-400",
  },
  {
    icon:  ClipboardList,
    title: "Gap → POAM Pipeline",
    desc:  "Every failed practice check produces a machine-readable POAM entry: finding, root cause field, remediation path, owner field.",
    tag:   "Auto-drafted · No spreadsheets",
    color: "border-violet-500/25 bg-violet-500/5 text-violet-400",
  },
  {
    icon:  Lock,
    title: "SPRS Attestation Pack",
    desc:  "Score + evidence bundle + narrative, ready to submit. Annual compliance sprint replaced by a one-click export from continuous data.",
    tag:   "SPRS · FedRAMP-ready",
    color: "border-yellow-500/25 bg-yellow-500/5 text-yellow-400",
  },
];

const STACK_ITEMS = [
  { icon: BookOpen,  label: "30 FDE Lessons",       sub: "Brown AI trains the practitioner" },
  { icon: Terminal,  label: "SpiderClaw Agent",      sub: "Offline, signed compliance scans" },
  { icon: Server,    label: "Raspberry Pi / Linux",  sub: "No cloud — runs on any host" },
  { icon: HardDrive, label: "Evidence Archive",      sub: "Tamper-evident, time-stamped" },
  { icon: Zap,       label: "HMAC Receipt Chain",    sub: "Every scan cryptographically sealed" },
  { icon: FileCheck2,label: "SPRS Pack Generator",   sub: "One-click attestation export" },
];

const REPLICATION_STEPS = [
  {
    n:    "01",
    head: "Any organization can do this",
    body: "SpiderClaw is a single install. The onboarding path Brown AI took is identical for every partner — no custom integration work.",
  },
  {
    n:    "02",
    head: "The governance layer is shared",
    body: "CMMC, SOC 2, FedRAMP, FISMA — the scan logic and evidence schema are the same across all customers. You inherit a tested, patent-pending compliance engine.",
  },
  {
    n:    "03",
    head: "Your evidence is yours",
    body: "No data leaves your network. The evidence archive lives on your hardware. Guardian Posse never touches your scan results.",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
//  Component
// ─────────────────────────────────────────────────────────────────────────────

export default function BrownAiPartner() {
  const reduce = useReducedMotion();

  const rv = {
    initial:    reduce ? undefined : "hidden",
    whileInView: reduce ? undefined : "show",
    viewport:   { once: true, margin: "-80px" },
  } as const;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="Brown AI × Guardian Posse™ — Customer Onboarding Story"
        description="How Brown AI went from FDE training curriculum to full CMMC / FedRAMP governance in one install. Brown AI is the reference customer for the SpiderClaw onboarding path."
        canonical="https://kojie.works/partners/brown-ai"
      />

      {/* ══════════════════════════════════════════════════════════════ HERO */}
      <section className="relative overflow-hidden border-b border-border/50">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-cyan-500/10 via-transparent to-transparent" />
        <div
          aria-hidden
          className="absolute inset-0 opacity-[0.05]"
          style={{
            backgroundImage:
              "linear-gradient(to right,currentColor 1px,transparent 1px),linear-gradient(to bottom,currentColor 1px,transparent 1px)",
            backgroundSize: "44px 44px",
            color: "var(--primary)",
            maskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
            WebkitMaskImage: "radial-gradient(ellipse at top, black, transparent 70%)",
          }}
        />
        <motion.div
          variants={reduce ? undefined : stagger}
          initial={reduce ? undefined : "hidden"}
          animate={reduce ? undefined : "show"}
          className="relative mx-auto max-w-5xl px-6 py-20 sm:py-28 text-center"
        >
          <motion.div variants={fadeUp} className="inline-flex items-center gap-2 rounded-full border border-cyan-500/35 bg-cyan-500/8 px-4 py-1.5 text-sm font-mono text-cyan-400 mb-6">
            <GraduationCap className="h-3.5 w-3.5" />
            Customer Onboarding Story · AI / FDE
          </motion.div>

          <motion.h1 variants={fadeUp} className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-tight mb-6">
            <span className="text-cyan-400">Brown AI</span>{" "}
            <span className="text-border/60">×</span>{" "}
            <span className="whitespace-nowrap">Guardian Posse<span className="text-primary">™</span></span>
          </motion.h1>

          <motion.p variants={fadeUp} className="text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-3">
            From FDE graduation to governed deployment — in one install.
          </motion.p>
          <motion.p variants={fadeUp} className="text-sm text-muted-foreground/70 max-w-2xl mx-auto leading-relaxed mb-10">
            Brown AI produces the best-trained federal AI practitioners in the market.
            The gap: after graduation, where does the governance tooling come from?
            SpiderClaw closes it. This page is the reference story — and the template
            for every organization that comes after.
          </motion.p>

          <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="/talent-scout/brown-ai"
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/20 border border-cyan-500/50 px-5 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/30 transition-all"
            >
              <Download className="h-4 w-4" />
              SpiderClaw installer
            </a>
            <a
              href="http://72.62.82.129/brown-ai/fde-training/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-border bg-card/50 px-5 py-2.5 text-sm font-semibold text-foreground hover:border-cyan-500/40 hover:text-cyan-400 transition-all"
            >
              FDE curriculum
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </motion.div>
        </motion.div>
      </section>

      {/* ══════════════════════════════════════════════════════ THE GAP */}
      <section className="border-b border-border/40 bg-gradient-to-r from-background via-card/30 to-background">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <motion.div {...rv} variants={stagger} className="grid md:grid-cols-2 gap-8">

            {/* Left — what Brown AI provides */}
            <motion.div variants={fadeUp} className="rounded-2xl border border-cyan-500/25 bg-card/60 p-8">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center mb-5">
                <BookOpen className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-cyan-400 mb-2">What Brown AI provides</div>
              <h3 className="text-xl font-display font-bold mb-3">The practitioner curriculum</h3>
              <p className="text-muted-foreground text-sm leading-relaxed mb-5">
                30 lessons. 6 phases. CMMC · FedRAMP · HIPAA · FISMA. Brown AI trains
                engineers to deploy AI inside compliance-bound federal environments — from
                fundamentals through signed, auditable production deployments.
              </p>
              <ul className="space-y-2">
                {[
                  "What compliance requires at each deployment stage",
                  "How to document evidence for CMMC and FedRAMP",
                  "Air-gap and offline AI architecture patterns",
                  "Phase 6 lab: deploy SpiderClaw on Raspberry Pi",
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                    <span className="text-foreground/80">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* Right — what was missing before */}
            <motion.div variants={fadeUp} className="rounded-2xl border border-border bg-card/40 p-8">
              <div className="w-10 h-10 rounded-xl bg-muted border border-border flex items-center justify-center mb-5">
                <ClipboardList className="w-5 h-5 text-muted-foreground" />
              </div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-2">The gap before SpiderClaw</div>
              <h3 className="text-xl font-display font-bold mb-3">Training without tooling</h3>
              <p className="text-muted-foreground text-sm leading-relaxed mb-5">
                FDE graduates understood what the regulations required. What was missing:
                a continuous, automated, tamper-evident layer to prove they were doing it
                — day after day, not just at audit time.
              </p>
              <ul className="space-y-2">
                {[
                  "Manual evidence collection — spreadsheets, screenshots",
                  "Annual sprint to produce SPRS before assessor arrives",
                  "Gaps discovered at audit time, not scan time",
                  "No cryptographic chain — nothing tamper-evident",
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm">
                    <span className="w-4 h-4 shrink-0 mt-0.5 flex items-center justify-center rounded-full border border-red-500/30 bg-red-500/10 text-red-400 text-[10px] font-bold">✕</span>
                    <span className="text-muted-foreground">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════ ONBOARDING JOURNEY */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-12 text-center">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
                The Onboarding Journey · Day 0 → Month 1
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold">
                Zero to governed in{" "}
                <span className="text-primary">one install</span>
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
                This is the exact path Brown AI took. It's the same path every organization takes.
                No custom integration. No professional services engagement. One command.
              </p>
            </motion.div>
          </motion.div>

          {/* Timeline */}
          <div className="relative">
            {/* Vertical line */}
            <div className="hidden md:block absolute left-[calc(50%-1px)] top-0 bottom-0 w-px bg-gradient-to-b from-cyan-500/30 via-border/50 to-transparent" />

            <div className="space-y-8">
              {JOURNEY_STAGES.map((stage, i) => {
                const Icon = stage.icon;
                const isLeft = i % 2 === 0;
                return (
                  <motion.div
                    key={stage.day}
                    initial={{ opacity: 0, y: 30 }}
                    whileInView={{ opacity: 1, y: 0 }}
                    viewport={{ once: true, margin: "-60px" }}
                    transition={{ duration: 0.55, delay: i * 0.07 }}
                    className={`relative grid md:grid-cols-2 gap-6 ${isLeft ? "" : "md:[direction:rtl]"}`}
                  >
                    {/* Center dot */}
                    <div className={`hidden md:flex absolute left-[calc(50%-10px)] top-6 w-5 h-5 rounded-full ${stage.dot} border-4 border-background z-10`} />

                    {/* Card */}
                    <div className={`md:col-start-${isLeft ? "1" : "2"} rounded-2xl border ${stage.color} p-6 ${isLeft ? "md:mr-8" : "md:ml-8 [direction:ltr]"}`}>
                      <div className="flex items-center gap-3 mb-4">
                        <div className={`shrink-0 w-9 h-9 rounded-lg flex items-center justify-center border ${stage.badge}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div>
                          <span className={`text-[10px] font-mono uppercase tracking-widest ${stage.badge.split(" ")[0]}`}>{stage.day}</span>
                          <div className="font-display font-bold text-sm">{stage.label}</div>
                        </div>
                      </div>

                      {/* Install command pill */}
                      {stage.cmd && (
                        <div className="mb-4 flex items-center gap-2 rounded-lg bg-background/60 border border-border px-3 py-2 font-mono text-xs text-emerald-400 overflow-x-auto">
                          <Terminal className="w-3.5 h-3.5 shrink-0 text-muted-foreground" />
                          {stage.cmd}
                        </div>
                      )}

                      <ul className="space-y-2">
                        {stage.steps.map(step => (
                          <li key={step} className="flex items-start gap-2 text-xs text-muted-foreground leading-relaxed">
                            <CheckCircle2 className="w-3.5 h-3.5 text-primary/60 shrink-0 mt-0.5" />
                            {step}
                          </li>
                        ))}
                      </ul>
                    </div>

                    {/* Spacer column */}
                    <div />
                  </motion.div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════ GOVERNANCE ARTIFACTS */}
      <section className="border-b border-border/40 bg-gradient-to-br from-card/40 via-background to-background py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-12 text-center">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
                What You Own After Day 1
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold">
                Four governance artifacts.{" "}
                <span className="text-primary">Generated automatically.</span>
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
                SpiderClaw produces these on every scan. No manual collection. No spreadsheets.
                Every artifact is cryptographically sealed and auditor-ready.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {GOVERNANCE_ARTIFACTS.map((a, i) => {
                const Icon = a.icon;
                return (
                  <motion.div
                    key={a.title}
                    variants={fadeUp}
                    custom={i}
                    className="rounded-2xl border border-border bg-card/60 p-6 flex flex-col"
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border mb-4 ${a.color}`}>
                      <Icon className="w-5 h-5" />
                    </div>
                    <div className={`text-[10px] font-mono uppercase tracking-widest mb-2 px-2 py-0.5 rounded border w-fit ${a.color}`}>
                      {a.tag}
                    </div>
                    <h3 className="font-display font-bold text-sm mb-2">{a.title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed flex-1">{a.desc}</p>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════ THE FULL STACK */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-10">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
                The Complete Stack
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold max-w-2xl">
                Training + tooling = the full compliance stack
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl text-sm leading-relaxed">
                Brown AI trains the engineer. SpiderClaw proves the engineer is compliant.
                Together they close both halves of the compliance gap most federal AI programs leave open.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {STACK_ITEMS.map((item, i) => {
                const Icon = item.icon;
                return (
                  <motion.div
                    key={item.label}
                    variants={fadeUp}
                    custom={i}
                    className="flex items-center gap-4 rounded-xl border border-border bg-card/40 px-5 py-4"
                  >
                    <div className="shrink-0 w-9 h-9 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center">
                      <Icon className="w-4 h-4 text-primary" />
                    </div>
                    <div>
                      <div className="font-medium text-sm">{item.label}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">{item.sub}</div>
                    </div>
                  </motion.div>
                );
              })}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════ PROOF MECHANISMS BAND */}
      <section className="border-b border-border/40 bg-gradient-to-r from-cyan-950/20 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-14">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="flex flex-col md:flex-row md:items-center gap-8">
              <div className="flex-1">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 text-[11px] font-mono uppercase tracking-[0.18em] mb-4">
                  <Lock className="w-3 h-3" />
                  FAM-PG · GP-#605–#608 · Offline Governance Proof
                </div>
                <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
                  Four ways to prove it without a network
                </h2>
                <p className="text-muted-foreground text-sm leading-relaxed max-w-lg mb-5">
                  After SpiderClaw is installed, Brown AI customers have four patent-pending
                  proof mechanisms available immediately — no configuration, no cloud dependency.
                  Hash chain continuity proves continuous monitoring. The Air-Gap Proof Package
                  gives auditors a self-contained verifiable bundle. Physical Anchor Receipts
                  create court-admissible physical timestamps. Cross-Node Witness tokens let
                  multiple Pis prove each other's integrity over LAN only.
                </p>
                <div className="flex flex-wrap gap-2">
                  {[
                    { label: 'SCHC-CR', sub: 'Hash chain continuity', color: 'text-cyan-400 border-cyan-500/25 bg-cyan-500/8' },
                    { label: 'AGPP-CR', sub: 'Air-gap proof bundle',  color: 'text-emerald-400 border-emerald-500/25 bg-emerald-500/8' },
                    { label: 'PHAR-CR', sub: 'Physical QR anchor',    color: 'text-violet-400 border-violet-500/25 bg-violet-500/8' },
                    { label: 'XNWT-CR', sub: 'Cross-node witness',    color: 'text-yellow-400 border-yellow-500/25 bg-yellow-500/8' },
                  ].map(p => (
                    <span key={p.label} className={`inline-flex flex-col px-3 py-2 rounded-lg border text-[10px] font-mono ${p.color}`}>
                      <span className="font-bold">{p.label}</span>
                      <span className="opacity-70 mt-0.5">{p.sub}</span>
                    </span>
                  ))}
                </div>
              </div>
              <div className="shrink-0">
                <a
                  href="/atombeam-grid/offline-governance-proof"
                  className="inline-flex items-center gap-2 px-6 py-3 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 font-semibold text-sm hover:bg-cyan-500/20 transition-all"
                >
                  See all four mechanisms
                  <ArrowRight className="w-4 h-4" />
                </a>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════ REPLICATE FOR YOUR ORG */}
      <section className="border-b border-border/40 bg-gradient-to-br from-primary/3 via-transparent to-transparent py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-10 text-center">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
                This Is a Template
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold">
                Your organization gets the same path.
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
                Brown AI is the reference customer — not a unique integration. Every partner
                who deploys SpiderClaw follows the identical onboarding journey.
              </p>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-6 mb-12">
              {REPLICATION_STEPS.map((s, i) => (
                <motion.div key={s.n} variants={fadeUp} custom={i} className="rounded-2xl border border-border bg-card/50 p-6">
                  <div className="text-4xl font-display font-bold text-primary/20 mb-4 leading-none">{s.n}</div>
                  <h3 className="font-display font-bold mb-2">{s.head}</h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
                </motion.div>
              ))}
            </div>

            {/* CTA row */}
            <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-center gap-4">
              <a
                href="/#book"
                className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-semibold text-primary-foreground hover:bg-primary/90 transition-colors"
              >
                <CalendarDays className="w-4 h-4" />
                Book a call with Kojie
              </a>
              <a
                href="/talent-scout/brown-ai"
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-cyan-500/8 px-6 py-3 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/15 transition-colors"
              >
                <Download className="w-4 h-4" />
                Download SpiderClaw now
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="http://72.62.82.129/brown-ai/fde-training/"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors"
              >
                FDE curriculum
                <ArrowUpRight className="w-4 h-4" />
              </a>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════════════ FOOTER */}
      <section className="py-12 px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="flex items-center justify-center gap-3 mb-4">
            <Users className="w-4 h-4 text-muted-foreground" />
            <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">
              Guardian Posse™ · Partner Network
            </span>
          </div>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Brown AI is an independent training company. Applications to Brown AI's FDE program go directly to
            Brown AI. SpiderClaw is a Guardian Posse product. This page describes a live partner integration —
            all capability claims reflect what SpiderClaw produces today.
          </p>
        </div>
      </section>
    </div>
  );
}
