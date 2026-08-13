/**
 * BfsPartnerCapstone.tsx — GP × BFS Partner Capstone Brief
 *
 * A living partner communication page — the "email made tangible."
 * Route: /bfs-partner-capstone
 *
 * Audience: BFS executive leadership
 * Tone: formal partner briefing, shared commercial model,
 *        BFS as consulting/sales engine + GP as software platform
 */

import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  Mail, Cpu, Brain, Radio, Lock, Package, ShieldCheck,
  Zap, Network, Hash, CheckCircle2, ArrowRight, Server,
  Home, Building2, Atom, Activity, Heart, Globe, Layers,
  FileText, Star, Users, TrendingUp, GitMerge, Briefcase,
  UserCheck, BarChart3, Radiation,
} from "lucide-react";

const GOLD    = "#D4FF00";
const INDIGO  = "#818CF8";
const EMERALD = "#10B981";
const CYAN    = "#22D3EE";
const VIOLET  = "#A78BFA";
const ROSE    = "#FB7185";
const AMBER   = "#F59E0B";
const BG      = "#030810";
const CARD    = "#060c1a";
const BORDER  = "#0d1830";
const PAPER   = "#08111f";

function FadeIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.45, delay }}
    >
      {children}
    </motion.div>
  );
}

function SectionHeader({ label, color = GOLD }: { label: string; color?: string }) {
  return (
    <div
      className="text-[9px] font-mono tracking-[0.28em] uppercase mb-2"
      style={{ color }}
    >
      {label}
    </div>
  );
}

function DeployTier({
  icon: Icon, tier, env, color, installs, coverage, desc,
}: {
  icon: React.ElementType; tier: string; env: string; color: string;
  installs: string[]; coverage: string[]; desc: string;
}) {
  return (
    <div
      className="rounded-xl border p-5 space-y-3"
      style={{ background: `${color}06`, borderColor: `${color}28` }}
    >
      <div className="flex items-center gap-3">
        <div
          className="w-9 h-9 rounded-lg flex items-center justify-center flex-shrink-0"
          style={{ background: `${color}20`, border: `1px solid ${color}40` }}
        >
          <Icon size={17} style={{ color }} />
        </div>
        <div>
          <div className="text-sm font-bold text-white">{tier}</div>
          <div className="text-[9px] font-mono text-white/35 mt-0.5 tracking-wide">{env}</div>
        </div>
      </div>
      <p className="text-xs text-white/55 leading-relaxed">{desc}</p>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <div className="text-[9px] font-mono uppercase tracking-widest mb-1.5" style={{ color: `${color}80` }}>GP Platform Delivers</div>
          {installs.map(i => (
            <div key={i} className="flex items-start gap-1.5 mb-1">
              <CheckCircle2 size={9} className="mt-0.5 flex-shrink-0" style={{ color }} />
              <span className="text-[10px] text-white/50">{i}</span>
            </div>
          ))}
        </div>
        <div>
          <div className="text-[9px] font-mono uppercase tracking-widest mb-1.5" style={{ color: `${color}80` }}>Compliance Coverage</div>
          {coverage.map(c => (
            <div key={c} className="flex items-start gap-1.5 mb-1">
              <CheckCircle2 size={9} className="mt-0.5 flex-shrink-0" style={{ color }} />
              <span className="text-[10px] text-white/50">{c}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default function BfsPartnerCapstone() {
  return (
    <div className="min-h-screen" style={{ background: BG }}>

      {/* ── Email chrome ── */}
      <div className="max-w-4xl mx-auto px-4 py-10">
        <FadeIn>
          <div
            className="rounded-2xl border overflow-hidden"
            style={{ background: PAPER, borderColor: BORDER }}
          >
            {/* Email header strip */}
            <div
              className="px-8 py-5 border-b flex items-center gap-3"
              style={{ background: `${GOLD}08`, borderColor: `${GOLD}25` }}
            >
              <div
                className="w-9 h-9 rounded-full flex items-center justify-center flex-shrink-0"
                style={{ background: `${GOLD}20`, border: `1px solid ${GOLD}40` }}
              >
                <Mail size={16} style={{ color: GOLD }} />
              </div>
              <div className="flex-1">
                <div className="text-xs font-bold text-white">
                  To: BFS Executive Leadership Team
                </div>
                <div className="text-[10px] text-white/40 font-mono mt-0.5">
                  From: Guardian Posse, LLC — Kojie Collins, Founder &amp; CEO · GP Tech Lead
                </div>
              </div>
              <div className="text-[9px] font-mono text-white/25">2026-08-13</div>
            </div>

            {/* Subject line */}
            <div className="px-8 py-4 border-b" style={{ borderColor: BORDER }}>
              <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-white/30 mb-1">Subject</div>
              <div className="text-lg font-bold text-white leading-snug">
                The GP × BFS Commercial Model is Ready —
                Guardian Posse Software, BFS Expertise, One Deployment.
              </div>
            </div>

            {/* Body */}
            <div className="px-8 py-10 space-y-12">

              {/* ── Opening ── */}
              <FadeIn>
                <div className="space-y-4 text-sm text-white/70 leading-relaxed">
                  <p>
                    Dear BFS Leadership,
                  </p>
                  <p>
                    I want to be precise about what we have built together — and what makes
                    this partnership structurally different from a typical software resale arrangement.
                  </p>
                  <p>
                    Guardian Posse is the software platform. That brand stays. BFS is not a
                    white-label wrapper — BFS is the{" "}
                    <em className="text-white not-italic font-semibold">consulting and sales engine</em>{" "}
                    with the subject-matter experts, the customer relationships, and the domain
                    credibility that GP cannot replicate. When BFS walks into a nuclear D&amp;D project,
                    a capital construction program, or a recruiting engagement, you bring decades of
                    trust. Guardian Posse brings the automation, the compliance receipts, and the
                    cryptographic audit trail.
                  </p>
                  <p>
                    Together: BFS SMEs lead the engagement. GP software does the technical heavy lifting
                    invisibly behind every deliverable. The customer gets a consulting firm they already
                    trust, backed by a platform that no competitor can match. That is the model.
                  </p>
                  <p>
                    This letter is your briefing on exactly what the platform now delivers — and why
                    it maps directly onto the work BFS already does every day.
                  </p>
                </div>
              </FadeIn>

              {/* ── Section 1: What we shipped ── */}
              <FadeIn>
                <div className="space-y-4">
                  <SectionHeader label="I. The Platform — What GP Brings to Every BFS Engagement" />
                  <h2 className="text-base font-bold text-white">A Sovereignty Stack Designed Around the Work BFS Already Does.</h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    GP's platform is not a generic compliance dashboard. It was purpose-built
                    around the regulated environments BFS serves: nuclear decommissioning, capital
                    project controls, workforce compliance, and federal audit requirements. The
                    architecture is protected by two patent families — GP-NP-62 and GP-NP-63 —
                    covering 20 inventions that close every gap between an AI claim and a
                    cryptographically provable fact.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    {[
                      {
                        color: GOLD, gp: "GP-NP-62 · FAM-GAHS",
                        title: "GP_RTOS AI Sovereignty Stack",
                        sub: "10 inventions · GP-#1723–#1732",
                        desc: "Binds GP's real-time operating system, Merkle-root governance, PCM^RTOS codec encryption, and Site Composer packaging into a single AI governance deliverable. Every AI inference — from a project schedule risk model to a MARSSIM dose calculation — is WCET-scheduled, PCM-encrypted, and Merkle-anchored before any OS layer touches it.",
                        icon: Cpu,
                        href: "/gp-rtos-ai",
                      },
                      {
                        color: VIOLET, gp: "GP-NP-63 · FAM-PCM4",
                        title: "PCM⁴ Professional Cognitive Machine Stack",
                        sub: "10 inventions · GP-#1733–#1742",
                        desc: "The four-convergence invention: Pulse Control Memory + Phase Control Modulation + PCM^RTOS Codec + Professional Cognitive Machine, unified into a Pi-deployed sovereignty kernel with domain AI agents for every BFS vertical — nuclear, project controls, recruiting, and federal compliance.",
                        icon: Brain,
                        href: "/pcm4-stack",
                      },
                    ].map(({ color, gp, title, sub, desc, icon: Icon, href }) => (
                      <div
                        key={title}
                        className="rounded-xl border p-5 space-y-2"
                        style={{ background: `${color}07`, borderColor: `${color}28` }}
                      >
                        <div className="text-[9px] font-mono tracking-widest uppercase" style={{ color: `${color}80` }}>{gp}</div>
                        <div className="flex items-center gap-2">
                          <Icon size={14} style={{ color }} />
                          <span className="text-sm font-bold text-white">{title}</span>
                        </div>
                        <div className="text-[9px] font-mono text-white/30">{sub}</div>
                        <p className="text-xs text-white/55 leading-relaxed">{desc}</p>
                        <a
                          href={href}
                          className="inline-flex items-center gap-1 text-[10px] font-mono mt-1"
                          style={{ color }}
                        >
                          View invention page →
                        </a>
                      </div>
                    ))}
                  </div>

                  <p className="text-sm text-white/65 leading-relaxed">
                    These join <strong className="text-white">prior patent-pending inventions</strong> spanning
                    nuclear governance, post-quantum cryptography, AI transparency, OT/ICS sovereignty,
                    federal compliance automation, project controls intelligence, and workforce analytics.
                    Total patents submitted: <strong className="text-white">63</strong>.
                  </p>
                </div>
              </FadeIn>

              {/* ── Section 2: BFS vertical deployments ── */}
              <FadeIn>
                <div className="space-y-5">
                  <SectionHeader label="II. BFS Engagement Verticals — GP Platform in Action" />
                  <h2 className="text-base font-bold text-white">
                    From Recruiting Pipelines to MARSSIM Surveys.<br />
                    BFS SMEs Lead. GP Automates the Compliance Behind Every Deliverable.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    The most commercially important thing about GP's platform is that it disappears
                    into BFS's existing service delivery. BFS does not sell "GP software." BFS
                    delivers recruiting, project controls, and nuclear compliance engagements —
                    powered by GP's automation stack running underneath every report, every audit
                    package, and every schedule update.
                  </p>
                  <p className="text-sm text-white/65 leading-relaxed">
                    Here is what that looks like across the three verticals where BFS has the
                    strongest existing customer relationships:
                  </p>

                  <div className="space-y-4 mt-2">
                    <DeployTier
                      icon={UserCheck} color={EMERALD} tier="Vertical 1 — Recruiting & Workforce Compliance"
                      env="Kojie Talent Scout · Nuclear Staffing · Cleared Workforce · ITAR/DOE Vetting"
                      desc="BFS recruits cleared professionals, nuclear operators, project controls engineers, and D&D specialists. GP's Kojie Talent Scout adds a compliance receipt layer to every hire: background attestation, clearance chain-of-custody, workforce credential verification, and ITAR provenance — all cryptographically anchored. BFS delivers the candidate; GP delivers the audit trail that satisfies DOE, NRC, and CMMC workforce requirements automatically."
                      installs={[
                        "Kojie Talent Scout — credential attestation",
                        "Clearance chain-of-custody receipts",
                        "ITAR workforce provenance chain",
                        "Credential expiry monitoring + alerts",
                      ]}
                      coverage={[
                        "10 CFR 73.56 (nuclear access auth)",
                        "ITAR 22 CFR Part 120 personnel",
                        "CMMC L2 HR practice (PS domain)",
                        "DOE workforce vetting O 472.2",
                      ]}
                    />
                    <DeployTier
                      icon={Briefcase} color={CYAN} tier="Vertical 2 — Project Management & Controls"
                      env="Forward Plan Engine · EVM · Monte Carlo · P6 / Cobra / MS Project"
                      desc="BFS project controls engineers run EVM, schedule health analysis, and cost performance reporting for nuclear D&D, capital construction, and DOE facility projects. GP's Forward Plan Engine automates the analytics layer: earned value computation, Monte Carlo variance simulation, DCMA 14-Point schedule health, and regulatory-citation mapping against NRC and DOE guidance — with every output sealed by a VeriGate CRTA receipt. BFS delivers the insight; GP delivers the provable audit trail behind every schedule update and cost forecast."
                      installs={[
                        "Forward Plan Engine — EVM + schedule analysis",
                        "Monte Carlo variance simulation",
                        "DCMA 14-Point schedule health sweep",
                        "P6 / Cobra / MS Project import bridge",
                      ]}
                      coverage={[
                        "EVMS ANSI 748-D compliance",
                        "DOE Order 413.3B cost/schedule",
                        "NRC Regulatory Guide 5.71 (PM)",
                        "DCAA cost accounting readiness",
                      ]}
                    />
                    <DeployTier
                      icon={Atom} color={AMBER} tier="Vertical 3 — MARSSIM & Nuclear Survey Compliance"
                      env="Radiation Surveys · Final Status Survey · NRC License Termination · MARSSIM Protocol"
                      desc="BFS nuclear SMEs design and execute MARSSIM-protocol radiation surveys for D&D sites, spent fuel pools, and license termination campaigns. GP's platform automates the data chain: survey unit classification, dose rate computation as WCET-bounded cognitive inference, scan coverage verification against the Final Survey Design, and NRC 10 CFR 20 Subpart E compliance receipt generation — all anchored in a VeriGate Merkle root. Every survey result is cryptographically provable without calling GP or BFS. The SACP-CR export delivers the complete OSCAL + CRTA audit package, accepted by NRC, DOE, and ORISE reviewers."
                      installs={[
                        "MARSSIM survey unit classifier",
                        "Dose rate WCET-bounded inference engine",
                        "Scan coverage + FSD gap detector",
                        "SACP-CR OSCAL export — NRC-ready",
                      ]}
                      coverage={[
                        "NRC 10 CFR 20 Subpart E",
                        "NUREG-1575 MARSSIM protocol",
                        "DOE Order 458.1 (radiation protection)",
                        "ORISE-ready survey package",
                      ]}
                    />
                    <DeployTier
                      icon={ShieldCheck} color={ROSE} tier="Vertical 4 — Federal & Defense Compliance Delivery"
                      env="Air-Gapped · SCIF-Ready · FedRAMP Moderate · CMMC L2/L3 · ITAR"
                      desc="BFS delivers compliance consulting to DOE facilities, defense contractors, and federal program offices. GP's platform automates the evidence collection layer: continuous CMMC L2 control monitoring, FedRAMP evidence package generation, ITAR provenance chain management, and post-quantum key rotation across all classified endpoints. The Pi runs entirely offline — no cloud, no phone-home — and generates audit packages accepted by CMMC C3PAOs and FedRAMP 3PAOs directly. BFS SMEs provide the advisory layer; GP provides the cryptographic evidence that makes the advisory defensible."
                      installs={[
                        "Offline air-gap installer (no internet ever)",
                        "CMMC L2 110-practice evidence chain",
                        "FedRAMP continuous ATO package",
                        "Post-quantum key rotation (ML-KEM-768)",
                      ]}
                      coverage={[
                        "CMMC 2.0 Level 2 / Level 3",
                        "FedRAMP Moderate / High",
                        "NRC 10 CFR 73.54",
                        "DFARS 252.204-7012",
                        "DOE Order 205.1C",
                        "NIST AI RMF 2.0",
                      ]}
                    />
                  </div>

                  <div
                    className="rounded-xl border px-6 py-5 mt-2"
                    style={{ background: `${GOLD}08`, borderColor: `${GOLD}25` }}
                  >
                    <p className="text-sm text-white/80 leading-relaxed">
                      <strong className="text-white">The operational model</strong> is consistent across every vertical.
                      A BFS SME leads the engagement and owns the customer relationship.
                      The GP Pi installs in one command, auto-configures for the engagement context,
                      and begins generating compliance receipts before the kickoff meeting ends.
                      BFS delivers the expertise. GP delivers the proof that the expertise was applied correctly.
                      The customer gets both — from one trusted consulting firm.
                    </p>
                  </div>
                </div>
              </FadeIn>

              {/* ── Section 3: The inventions as a system ── */}
              <FadeIn>
                <div className="space-y-4">
                  <SectionHeader label="III. Why the Inventions Form a System, Not a List" />
                  <h2 className="text-base font-bold text-white">
                    One Unbroken Chain from Physics to Compliance Receipt.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    BFS partners sometimes ask why GP counts inventions. The answer is not vanity —
                    it is architecture. Each invention is a node in a directed graph. Downstream
                    inventions build on upstream ones. The graph has exactly one output: a
                    VeriGate CRTA Merkle receipt that any auditor, anywhere in the world, can
                    independently verify without calling GP or BFS.
                  </p>
                  <p className="text-sm text-white/65 leading-relaxed">
                    The chain — PCM¹ → PCM² → PCM³ → PCM⁴ — is the cleanest expression of
                    that architecture. It runs identically whether it is computing a MARSSIM dose
                    estimate, a Monte Carlo schedule variance, or a candidate credential attestation:
                  </p>

                  <div className="space-y-2 my-4">
                    {[
                      {
                        icon: Cpu, color: CYAN, label: "Pulse Control Memory (PCM¹)",
                        desc: "RTOS-certified memory slots eliminate timing side-channels. A MARSSIM scan reading, a P6 schedule activity, or a candidate clearance record — the hardware cannot lie about when data was accessed.",
                      },
                      {
                        icon: Radio, color: EMERALD, label: "Phase Control Modulation (PCM²)",
                        desc: "Physical sensor signals enter as phase-modulated analog. For nuclear surveys, phase drift in a radiation detector triggers an anomaly receipt before MARSSIM software sees the value. Reality is cryptographically anchored at the point of measurement.",
                      },
                      {
                        icon: Lock, color: AMBER, label: "Pulse Control Modulation / PCM^RTOS Codec (PCM³)",
                        desc: "Everything between sensor and cognition is PCM-compressed and CodeBook-encrypted. A MARSSIM dose inference, a project schedule risk model, or a workforce vetting computation never touches plaintext data.",
                      },
                      {
                        icon: Brain, color: VIOLET, label: "Professional Cognitive Machine (PCM⁴)",
                        desc: "Domain AI runs as a WCET-bounded RTOS task. Deterministic latency. Certified worst-case bound. Every output — whether a schedule health grade, a dose calculation, or a credential match — sealed with a VeriGate CRTA receipt.",
                      },
                      {
                        icon: Hash, color: GOLD, label: "VeriGate Merkle Root — The Exit",
                        desc: "The receipt from PCM⁴ anchors to the VeriGate Merkle tree. The NRC inspector, the C3PAO, or the ORISE reviewer re-derives the entire chain from the receipt alone. GP does not need to be called. BFS does not need to be called. The math speaks.",
                      },
                    ].map(({ icon: Icon, color, label, desc }, i) => (
                      <motion.div
                        key={label}
                        initial={{ opacity: 0, x: -8 }}
                        whileInView={{ opacity: 1, x: 0 }}
                        viewport={{ once: true }}
                        transition={{ duration: 0.3, delay: i * 0.06 }}
                        className="flex gap-4 px-4 py-3 rounded-lg border"
                        style={{ background: `${color}06`, borderColor: `${color}20` }}
                      >
                        <div className="flex-shrink-0 mt-0.5">
                          <Icon size={15} style={{ color }} />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-white">{label}</div>
                          <div className="text-[11px] text-white/50 leading-relaxed mt-0.5">{desc}</div>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  <p className="text-sm text-white/65 leading-relaxed">
                    This is not a compliance checkbox system. It is a{" "}
                    <strong className="text-white">mathematical proof</strong> that every event in a
                    customer's environment happened exactly as recorded — anchored from the physical
                    signal layer all the way to a signed cryptographic receipt. BFS SMEs interpret
                    what it means. GP proves it happened. No other combination of consulting firm
                    and software platform on earth can offer this chain.
                  </p>
                </div>
              </FadeIn>

              {/* ── Section 4: The partnership model ── */}
              <FadeIn>
                <div className="space-y-5">
                  <SectionHeader label="IV. The GP × BFS Partnership Model" color={VIOLET} />
                  <h2 className="text-base font-bold text-white">
                    Guardian Posse Software. BFS Expertise. One Engagement.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    The commercial structure is straightforward. GP provides the platform —
                    the software, the patents, the cryptographic receipts, and the compliance
                    automation. BFS provides the distribution — the SMEs, the customer
                    relationships, the domain credibility, and the consulting delivery capacity
                    that turns the platform into a billable engagement.
                  </p>
                  <p className="text-sm text-white/65 leading-relaxed">
                    Guardian Posse is visible as the software brand powering BFS's engagements.
                    BFS is visible as the trusted consulting partner delivering the outcome.
                    Neither replaces the other. Both are essential.
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      {
                        step: "01", title: "BFS Brings the Customer & Context",
                        desc: "BFS identifies the engagement, scopes the work, and owns the customer relationship. The SME who knows the D&D site, the project controls lead who knows the P6 baseline, the recruiter who knows the clearance pipeline — that knowledge is irreplaceable and it lives at BFS.",
                        icon: Users, color: GOLD,
                      },
                      {
                        step: "02", title: "GP Deploys the Platform",
                        desc: "The Guardian Posse Pi installs in one command and auto-configures for the engagement: MARSSIM survey chain, Forward Plan Engine EVM analytics, or Kojie Talent Scout credential tracking. Compliance receipts begin generating before the kickoff meeting ends. No GP technician on-site required.",
                        icon: Package, color: EMERALD,
                      },
                      {
                        step: "03", title: "BFS Delivers the Outcome",
                        desc: "BFS SMEs lead the deliverable — the survey report, the schedule update, the candidate placement. Behind every deliverable, a complete Guardian Posse compliance package: OSCAL document, CRTA receipts, and VeriGate seal — ready for NRC, DOE, C3PAO, or ORISE review on day one.",
                        icon: FileText, color: INDIGO,
                      },
                    ].map(({ step, title, desc, icon: Icon, color }) => (
                      <div
                        key={step}
                        className="rounded-xl border p-5 space-y-2"
                        style={{ background: CARD, borderColor: BORDER }}
                      >
                        <div className="font-mono text-[10px] tracking-[0.2em] uppercase" style={{ color }}>Step {step}</div>
                        <div className="flex items-center gap-2">
                          <Icon size={14} style={{ color }} />
                          <span className="text-xs font-bold text-white">{title}</span>
                        </div>
                        <p className="text-xs text-white/45 leading-relaxed">{desc}</p>
                      </div>
                    ))}
                  </div>

                  <p className="text-sm text-white/65 leading-relaxed mt-2">
                    What does this mean commercially? BFS can walk into any recruiting engagement,
                    project controls assignment, MARSSIM survey campaign, or federal compliance
                    program — and deliver a Guardian Posse-powered compliance package alongside
                    the core consulting work. The customer's audit obligation is met on day one.
                    BFS earns both the consulting revenue and the platform delivery margin.
                    The relationship and the renewal belong to BFS.
                  </p>

                  <div
                    className="rounded-2xl border p-7 space-y-4"
                    style={{ background: `${VIOLET}08`, borderColor: `${VIOLET}30` }}
                  >
                    <div className="flex items-center gap-2">
                      <Star size={16} style={{ color: VIOLET }} />
                      <span className="text-sm font-bold text-white">Why This Partnership Is Structurally Rare</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[
                        {
                          title: "BFS SMEs Are the Differentiator",
                          desc: "The GP platform automates the compliance evidence. But the SME who interprets a MARSSIM survey result or challenges a schedule baseline is not replaceable by software. BFS's domain expertise becomes more valuable when it no longer has to manually produce the audit trail — GP does that.",
                        },
                        {
                          title: "Market Expansion Without Headcount",
                          desc: "The PCM⁴ cognitive agent for nuclear compliance carries deep regulatory logic. BFS does not need to hire that engineering capacity — it is embedded in the platform and costs the same whether deployed to one facility or one hundred.",
                        },
                        {
                          title: "One Platform, Every BFS Vertical",
                          desc: "The same Pi runs Kojie Talent Scout, Forward Plan Engine, and MARSSIM compliance in the same nuclear site. BFS delivers one engagement; GP covers three compliance domains simultaneously.",
                        },
                        {
                          title: "First-Mover Distribution Position",
                          desc: "GP's patent portfolio represents a moat that will take competitors years to circumvent. BFS distributes now, before those patents are granted, at the most favorable commercial terms available to any partner.",
                        },
                      ].map(({ title, desc }) => (
                        <div key={title} className="space-y-1.5">
                          <div className="text-xs font-bold text-white flex items-center gap-1.5">
                            <CheckCircle2 size={11} style={{ color: VIOLET }} />
                            {title}
                          </div>
                          <p className="text-xs text-white/50 leading-relaxed pl-5">{desc}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* ── Live brand preview CTA ── */}
                  <div
                    className="rounded-xl border px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                    style={{ background: `${VIOLET}0a`, borderColor: `${VIOLET}35` }}
                  >
                    <div className="flex-1">
                      <div className="text-xs font-bold text-white mb-1">
                        See how GP looks inside a BFS engagement — right now
                      </div>
                      <p className="text-[11px] text-white/50 leading-relaxed">
                        The Site Composer lets you type "BFS Nuclear Services," pick your color, and
                        see the Guardian Posse compliance dashboard styled for a BFS customer delivery
                        — no signup, no demo call required.
                      </p>
                    </div>
                    <Link href="/site-composer-preview">
                      <a
                        className="flex-shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all hover:opacity-90"
                        style={{ background: VIOLET, color: "#ffffff" }}
                      >
                        <ArrowRight size={14} />
                        Try the live preview
                      </a>
                    </Link>
                  </div>

                  {/* ── Forward Plan Engine CTA ── */}
                  <div
                    className="rounded-xl border px-6 py-5 flex flex-col sm:flex-row items-start sm:items-center gap-4"
                    style={{ background: `${EMERALD}0a`, borderColor: `${EMERALD}35` }}
                  >
                    <div className="flex-1">
                      <div className="text-xs font-bold text-white mb-1">
                        See the Forward Plan Engine on a real D&D schedule
                      </div>
                      <p className="text-[11px] text-white/50 leading-relaxed">
                        The Forward Plan Engine runs EVM, Monte Carlo, DCMA 14-point health,
                        and MARSSIM scan coverage on a live nuclear decommissioning schedule.
                        BFS SMEs see exactly how a field project controller works in GP — no
                        demo call, no credentials required.
                      </p>
                    </div>
                    <a
                      href="/forward-plan-engine/"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all hover:opacity-90"
                      style={{ background: EMERALD, color: "#ffffff" }}
                    >
                      <BarChart3 size={14} />
                      Open Forward Plan Engine
                    </a>
                  </div>
                </div>
              </FadeIn>

              {/* ── Section 5: Platform readiness ── */}
              <FadeIn>
                <div className="space-y-4">
                  <SectionHeader label="V. Production Readiness — What the Platform Delivers Today" color={EMERALD} />
                  <h2 className="text-base font-bold text-white">
                    Not a Demo Environment. A Production Platform.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    Every capability described in this letter is live and deployable today.
                    The platform has been hardened across six dimensions that matter in the
                    field environments BFS operates in:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { icon: FileText, color: CYAN,    label: "Document Intelligence (Contractor PDF + Drawing Sets)", desc: "Edge-case PDF formats — including NRC submittals, DOE drawing packages, and MARSSIM survey reports — parse reliably at any file size. GP extracts structured data and generates compliance mapping automatically." },
                      { icon: Zap,      color: GOLD,    label: "Real-Time Analytics (Zero Lag on Tablet)",             desc: "Forward Plan Engine EVM dashboards, Monte Carlo simulation outputs, and MARSSIM scan coverage maps render without delay on field tablets and industrial panel displays. BFS SMEs get live data in the field." },
                      { icon: Globe,    color: EMERALD, label: "Brand Integrity Guard",                                 desc: "Automated checks ensure Guardian Posse and BFS brand names appear correctly in every customer-facing surface. Engagement deliverables are clean by construction." },
                      { icon: Network,  color: VIOLET,  label: "Mobile-First Field Interface",                          desc: "The platform nav collapses and adapts on phones, tablets, and touchscreens mounted in site trailers and industrial control rooms. BFS field personnel work from any device." },
                      { icon: Lock,     color: AMBER,   label: "Offline Operation (Air-Gap Ready)",                    desc: "All BFS verticals support fully offline deployment. MARSSIM surveys run in radiological exclusion zones with no network. Project controls updates sync when connectivity restores. Recruiting data never leaves the facility." },
                      { icon: Server,   color: ROSE,    label: "Lightweight Pi Deployment",                             desc: "The full platform stack — including Forward Plan Engine, Kojie Talent Scout, and MARSSIM compliance — runs on a $35 Raspberry Pi. Platform footprint was reduced by over 800 MB. No rack infrastructure required for initial deployments." },
                    ].map(({ icon: Icon, color, label, desc }) => (
                      <div
                        key={label}
                        className="flex gap-3 px-4 py-3 rounded-lg border"
                        style={{ background: CARD, borderColor: BORDER }}
                      >
                        <Icon size={14} className="flex-shrink-0 mt-0.5" style={{ color }} />
                        <div>
                          <div className="text-xs font-bold text-white">{label}</div>
                          <div className="text-[10px] text-white/45 leading-relaxed mt-0.5">{desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </FadeIn>

              {/* ── Section 6: Closing ── */}
              <FadeIn>
                <div className="space-y-4 text-sm text-white/70 leading-relaxed">
                  <SectionHeader label="VI. The Next Step" color={GOLD} />

                  <p>
                    We are not asking for capital. We are not asking for a purchase order.
                    We are asking for one conversation with the BFS decision-maker who controls
                    the verticals where this partnership makes the most immediate sense —
                    recruiting, project controls, and MARSSIM survey compliance.
                  </p>
                  <p>
                    In that conversation, we will walk through a live Forward Plan Engine
                    EVM session against a real nuclear D&amp;D schedule, demonstrate the MARSSIM
                    survey receipt chain end to end, and show the Kojie Talent Scout credential
                    attestation workflow for a cleared-workforce placement. We will do all three
                    in under 45 minutes — on a Raspberry Pi running offline.
                  </p>
                  <p>
                    The customers for this exist today. They are BFS's existing customers,
                    paying for manual compliance work that the GP platform automates in the
                    background. The opportunity is to deliver the same BFS expertise they already
                    trust — with a compliance certainty they cannot get anywhere else.
                  </p>
                  <p>
                    The platform is ready. The patents are filed. The Pi is deployable today.
                  </p>
                  <p>
                    The only question is which BFS engagement we run it in first.
                  </p>
                  <p className="text-white font-semibold">
                    We'd be honored to make that call with you.
                  </p>

                  <div className="pt-4 space-y-1">
                    <div className="text-white font-bold">Kojie Collins</div>
                    <div className="text-white/50 text-xs">Founder & CEO, Guardian Posse, LLC</div>
                    <div className="text-white/35 text-xs font-mono">gpcybersecurity.com · Patent-pending platform · Filed 2026</div>
                  </div>
                </div>
              </FadeIn>

              {/* ── Capability summary strip ── */}
              <FadeIn>
                <div
                  className="rounded-2xl border p-6 space-y-4"
                  style={{ background: `${GOLD}06`, borderColor: `${GOLD}25` }}
                >
                  <div className="text-[9px] font-mono tracking-widest uppercase text-white/30">GP Platform — BFS Engagement Summary</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: "3",   sub: "Core BFS Verticals (Recruiting · Project Controls · MARSSIM)" },
                      { label: "63",  sub: "Patents Submitted" },
                      { label: "1",   sub: "Pi — Runs All Three Verticals Simultaneously" },
                      { label: "1",   sub: "Command to Deploy — Field-Ready in Under 4 Minutes" },
                    ].map(({ label, sub }) => (
                      <div key={sub} className="text-center">
                        <div className="text-2xl font-black" style={{ color: GOLD }}>{label}</div>
                        <div className="text-[9px] font-mono text-white/35 mt-0.5 leading-tight">{sub}</div>
                      </div>
                    ))}
                  </div>
                </div>
              </FadeIn>

              {/* footer */}
              <div
                className="text-[9px] font-mono text-white/20 tracking-widest uppercase pt-4 border-t leading-relaxed"
                style={{ borderColor: BORDER }}
              >
                Guardian Posse, LLC · Confidential Partner Briefing · BFS · 2026-08-13 ·
                GP_RTOS · PCM⁴ · Forward Plan Engine · Kojie Talent Scout · VeriGate · SpiderClaw · ARCS ·
                All rights reserved · Patent Pending GP-NP-01 through GP-NP-63
              </div>

            </div>
          </div>
        </FadeIn>
      </div>
    </div>
  );
}
