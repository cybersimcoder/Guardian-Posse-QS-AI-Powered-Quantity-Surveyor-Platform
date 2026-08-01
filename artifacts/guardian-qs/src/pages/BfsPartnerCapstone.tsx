/**
 * BfsPartnerCapstone.tsx — GP × BFS Partner Capstone Brief
 *
 * A living partner communication page — the "email made tangible."
 * Route: /bfs-partner-capstone
 *
 * Audience: BFS executive leadership
 * Tone: formal partner briefing, celebrating a shared milestone,
 *        commercial framing of white-label opportunity
 */

import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  Mail, Cpu, Brain, Radio, Lock, Package, ShieldCheck,
  Zap, Network, Hash, CheckCircle2, ArrowRight, Server,
  Home, Building2, Atom, Activity, Heart, Globe, Layers,
  FileText, Star, Users, TrendingUp, GitMerge,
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
          <div className="text-[9px] font-mono uppercase tracking-widest mb-1.5" style={{ color: `${color}80` }}>One-Click Installs</div>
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
                  From: Guardian Posse, LLC — Kojie Collins, Founder &amp; CEO · cc: Chris Grauel, CTO (KAIROS)
                </div>
              </div>
              <div className="text-[9px] font-mono text-white/25">2026-08-01</div>
            </div>

            {/* Subject line */}
            <div className="px-8 py-4 border-b" style={{ borderColor: BORDER }}>
              <div className="text-[9px] font-mono uppercase tracking-[0.2em] text-white/30 mb-1">Subject</div>
              <div className="text-lg font-bold text-white leading-snug">
                Platform Production-Ready: One-Click Sovereignty from
                Grandma's Living Room to Industrial DMZs —
                and Why White-Label Changes Everything for BFS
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
                    I'll be direct: the last 24 hours changed what we are as a company.
                    We crossed from <em className="text-white not-italic font-semibold">platform builder</em> to{" "}
                    <em className="text-white not-italic font-semibold">platform operator</em> — production-ready,
                    customer-deployable, and white-label packaged for partners like BFS to carry into
                    markets we haven't even named yet.
                  </p>
                  <p>
                    This letter is your briefing. I want you to understand not just what we shipped,
                    but why it matters for every customer you serve — from the retired nurse running a
                    smart home in suburban Nashville to the nuclear facility manager overseeing a DMZ
                    that protects a spent fuel pool. The same stack. The same one-click install.
                    Your brand. Your revenue.
                  </p>
                  <p>
                    That is the promise of what we built today. Let me show you exactly how.
                  </p>
                </div>
              </FadeIn>

              {/* ── Section 1: What we shipped ── */}
              <FadeIn>
                <div className="space-y-4">
                  <SectionHeader label="I. What We Shipped in 24 Hours" />
                  <h2 className="text-base font-bold text-white">Twenty New Patent-Pending Inventions. Zero Downtime. One Vision.</h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    In a single day of engineering, we formally unified four decades of signal-processing
                    science under one coherent sovereignty architecture. We filed two new patent families —
                    GP-NP-62 and GP-NP-63 — covering 20 inventions that close every remaining gap between
                    an AI claim and a cryptographically provable fact.
                  </p>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mt-4">
                    {[
                      {
                        color: GOLD, gp: "GP-NP-62 · FAM-GAHS",
                        title: "GP_RTOS AI Sovereignty Stack",
                        sub: "10 inventions · GP-#1723–#1732",
                        desc: "Binds GP's real-time operating system, Merkle-root governance, PCM^RTOS codec encryption, and Site Composer white-label packaging into a single AI governance deliverable. Every AI inference: WCET-scheduled, PCM-encrypted, Merkle-anchored before any OS layer touches it.",
                        icon: Cpu,
                        href: "/gp-rtos-ai",
                      },
                      {
                        color: VIOLET, gp: "GP-NP-63 · FAM-PCM4",
                        title: "PCM⁴ Professional Cognitive Machine Stack",
                        sub: "10 inventions · GP-#1733–#1742",
                        desc: "The four-convergence invention: Pulse Control Memory + Phase Control Modulation + PCM^RTOS Codec + Professional Cognitive Machine, unified for the first time in history into a Pi-deployed sovereignty kernel with domain AI agents for every regulated vertical.",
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
                    These join <strong className="text-white">696 prior patent-pending inventions</strong> spanning
                    nuclear governance, post-quantum cryptography, AI transparency, OT/ICS sovereignty,
                    federal compliance automation, and clinical AI. Total: <strong className="text-white">716 inventions</strong>.
                    Total patents submitted: <strong className="text-white">63</strong>.
                  </p>
                </div>
              </FadeIn>

              {/* ── Section 2: One-click spectrum ── */}
              <FadeIn>
                <div className="space-y-5">
                  <SectionHeader label="II. One-Click Installs — The Full Spectrum" />
                  <h2 className="text-base font-bold text-white">
                    From Grandma's Living Room to a Nuclear DMZ.<br />
                    The Same Stack. The Same Install Script. One Pi.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    The most important thing we built is not a feature. It is an <em className="text-white not-italic font-semibold">installation philosophy</em>.
                    GP's sovereignty stack runs on a $35 Raspberry Pi. It installs in one command.
                    It certifies itself on first boot. And it works identically whether it is plugged into
                    a home router or mounted in a hardened server rack behind three DMZ layers.
                  </p>
                  <p className="text-sm text-white/65 leading-relaxed">
                    That is not a coincidence. It is a deliberate architectural decision rooted in our
                    PCM⁴ layering model — and it is the single most commercially powerful thing GP has
                    ever built. Here is what it means across every market BFS serves:
                  </p>

                  <div className="space-y-4 mt-2">
                    <DeployTier
                      icon={Home} color={EMERALD} tier="Tier 1 — Residential & Home Office"
                      env="Consumer WiFi · Smart Home · Home Office VPN"
                      desc="A retired nurse, a small business owner working from home, or a family that wants provable digital sovereignty. They plug in a GP Pi, run one install script, and within minutes their home network has cryptographic audit receipts on every device connection, phase-modulated anomaly detection on their router, and a VeriGate governance dashboard that logs every event — forever. No subscription. No cloud dependency. Their data never leaves the house."
                      installs={[
                        "GP Pi Home Installer (bash one-liner)",
                        "Auto-provisioned VeriGate relay",
                        "CRTA receipt on every device join",
                        "Offline-first — no internet required",
                      ]}
                      coverage={[
                        "FTC Safeguards (home office)",
                        "CCPA data residency",
                        "Basic CIS Controls",
                        "Smart home device audit trail",
                      ]}
                    />
                    <DeployTier
                      icon={Building2} color={CYAN} tier="Tier 2 — Small Business & Healthcare Clinic"
                      env="On-Premise · LAN DMZ · EMR Integration"
                      desc="A dental practice, a regional law firm, or a 50-person manufacturer. They need HIPAA or CMMC-basic compliance but cannot afford a CISO. GP installs on a Pi behind their firewall, auto-discovers their network topology, generates a baseline compliance posture, and begins receipting every data movement. SpiderClaw's post-quantum zero-trust layer hardens every endpoint. The PCM⁴ Medical Agent monitors their patient-data server for anomalous access patterns in real time."
                      installs={[
                        "GP Business Installer (one script + SD card)",
                        "SpiderClaw PQC endpoint hardening",
                        "PCM⁴ Medical or Legal Cognitive Agent",
                        "Auto-generated compliance baseline",
                      ]}
                      coverage={[
                        "HIPAA Security Rule",
                        "CMMC Level 1 baseline",
                        "NIST CSF Core",
                        "State breach notification readiness",
                      ]}
                    />
                    <DeployTier
                      icon={Activity} color={AMBER} tier="Tier 3 — Industrial OT/ICS & Critical Infrastructure"
                      env="SCADA · Purdue DMZ · Industrial Control Networks"
                      desc="An electric utility, a water treatment plant, or a manufacturing facility with programmable logic controllers behind a Purdue Model network. The PCM⁴ OT Agent reads phase-modulated 4–20 mA HART signals directly from field instruments, detects process anomalies as phase drift before SCADA software sees the value, and generates NERC CIP or IEC 62443 evidence receipts per sensor cycle. The GP_RTOS scheduler runs with hard real-time guarantees — the same timing properties required for safety-instrumented systems."
                      installs={[
                        "GP Industrial Pi (hardened enclosure)",
                        "PCM⁴ OT/ICS Cognitive Agent",
                        "Phase-modulated HART/4-20mA bridge",
                        "Air-gapped offline installer (no internet)",
                      ]}
                      coverage={[
                        "NERC CIP v7",
                        "IEC 62443 Zones & Conduits",
                        "IEC 61508 SIL rating alignment",
                        "CISA ICS-CERT posture reporting",
                      ]}
                    />
                    <DeployTier
                      icon={Atom} color={ROSE} tier="Tier 4 — Federal, Nuclear & Defense"
                      env="Air-Gapped · SCIF-Ready · FedRAMP Moderate · NRC 10 CFR"
                      desc="A nuclear decommissioning site, a DOE facility, or a defense contractor under ITAR. The GP Pi runs entirely offline — no cloud, no phone-home, no telemetry. The PCM⁴ Nuclear Agent reads radiation sensors as phase-modulated signals, runs MARSSIM dose calculations as WCET-bounded cognitive inference, and generates NRC 10 CFR 73.54 compliance receipts sealed by VeriGate Merkle root. The SACP-CR one-click export delivers an OSCAL document + CRTA receipts + WCET proofs + PCM codebook attestation as a single signed archive — accepted by NRC, DOE, CMMC C3PAO, and FedRAMP auditors."
                      installs={[
                        "Offline SD card installer (no internet ever)",
                        "PCM⁴ Nuclear D&D Cognitive Agent",
                        "ARCS self-certification on first boot",
                        "SACP-CR one-click audit export",
                      ]}
                      coverage={[
                        "FedRAMP Moderate",
                        "CMMC Level 2",
                        "NRC 10 CFR 73.54",
                        "ITAR provenance chain",
                        "DOE Order 205.1C",
                        "NIST AI RMF",
                      ]}
                    />
                  </div>

                  <div
                    className="rounded-xl border px-6 py-5 mt-2"
                    style={{ background: `${GOLD}08`, borderColor: `${GOLD}25` }}
                  >
                    <p className="text-sm text-white/80 leading-relaxed">
                      <strong className="text-white">The architectural miracle</strong> is that the install script is the same at every tier.
                      A BFS field technician runs one command. The Pi detects its environment,
                      selects the appropriate PCM⁴ cognitive agent, provisions the VeriGate relay,
                      runs ARCS self-certification, and begins issuing receipts — in under four minutes.
                      No configuration wizard. No manual policy entry. No consultant required.
                    </p>
                  </div>
                </div>
              </FadeIn>

              {/* ── Section 3: The inventions as a system ── */}
              <FadeIn>
                <div className="space-y-4">
                  <SectionHeader label="III. Why the Inventions Form a System, Not a List" />
                  <h2 className="text-base font-bold text-white">
                    716 Inventions. One Unbroken Chain from Physics to Compliance Receipt.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    BFS partners sometimes ask why we count inventions. The answer is not vanity —
                    it is architecture. Each invention is a node in a directed graph. Downstream
                    inventions build on upstream ones. The graph has exactly one output: a
                    VeriGate CRTA Merkle receipt that any auditor, anywhere in the world, can
                    independently verify without calling GP.
                  </p>
                  <p className="text-sm text-white/65 leading-relaxed">
                    The chain we formalized today — PCM¹ → PCM² → PCM³ → PCM⁴ — is the cleanest
                    expression of that architecture:
                  </p>

                  <div className="space-y-2 my-4">
                    {[
                      {
                        icon: Cpu, color: CYAN, label: "Pulse Control Memory (PCM¹)",
                        desc: "RTOS-certified memory slots eliminate timing side-channels. The hardware cannot lie about when data was accessed.",
                      },
                      {
                        icon: Radio, color: EMERALD, label: "Phase Control Modulation (PCM²)",
                        desc: "Physical sensor signals enter as phase-modulated analog. Phase drift triggers an anomaly receipt before any software sees the value. Reality is cryptographically anchored at the point of measurement.",
                      },
                      {
                        icon: Lock, color: AMBER, label: "Pulse Control Modulation / PCM^RTOS Codec (PCM³)",
                        desc: "Everything between sensor and cognition is PCM-compressed and CodeBook-encrypted. Cognitive inference never touches plaintext sensor data.",
                      },
                      {
                        icon: Brain, color: VIOLET, label: "Professional Cognitive Machine (PCM⁴)",
                        desc: "Domain AI runs as a WCET-bounded RTOS task. Deterministic latency. Certified worst-case bound. Every output sealed with a VeriGate CRTA receipt.",
                      },
                      {
                        icon: Hash, color: GOLD, label: "VeriGate Merkle Root — The Exit",
                        desc: "The receipt from PCM⁴ anchors to the VeriGate Merkle tree. Any auditor re-derives the entire chain from the receipt alone. GP does not need to be called. The math speaks.",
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
                    This is not a compliance checkbox system. It is not a dashboard that reports
                    posture. It is a <strong className="text-white">mathematical proof</strong> that every event in a customer's
                    environment happened exactly as recorded — anchored from the physical signal layer
                    all the way to a signed cryptographic receipt. No other vendor on earth offers this chain.
                  </p>
                </div>
              </FadeIn>

              {/* ── Section 4: White-label capstone ── */}
              <FadeIn>
                <div className="space-y-5">
                  <SectionHeader label="IV. The White-Label Capstone — Why This Changes BFS's Business" color={VIOLET} />
                  <h2 className="text-base font-bold text-white">
                    Your Brand. Your Customer. Our Engine. Our Risk.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    Every technology platform eventually faces the same question from partners:
                    <em className="text-white not-italic"> "How do we sell this as ours?"</em> We built the answer
                    into the architecture from day one. We call it <strong className="text-white">Site Composer</strong>.
                  </p>
                  <p className="text-sm text-white/65 leading-relaxed">
                    Site Composer is not a reseller portal. It is a formal invention — protected by
                    GP-NP-62 (SCWLAP-CR) and GP-NP-63 (PCM4WLP-CR) — that generates a complete,
                    fully-branded deployment from a partner license. Here is what BFS receives:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {[
                      {
                        step: "01", title: "BFS Signs the License",
                        desc: "Site Composer generates a workspace in BFS branding: your domain, your logo, your color palette. Every customer-facing surface shows BFS. Guardian Posse is invisible.",
                        icon: Users, color: GOLD,
                      },
                      {
                        step: "02", title: "One Pi Ships to the Customer",
                        desc: "Pre-loaded with the BFS-branded PCM⁴ agent appropriate for that customer's environment. Customer plugs it in, runs one command. Certified in four minutes. No GP technician required.",
                        icon: Package, color: EMERALD,
                      },
                      {
                        step: "03", title: "Compliance Package Delivered Day One",
                        desc: "The SACP-CR export — OSCAL document, CRTA receipts, WCET proofs, PCM codebook attestation, VeriGate seal — is automatically generated and available for download under BFS letterhead on day one.",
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
                    What does this mean commercially? BFS can today walk into any of the four
                    deployment tiers we described above — a home user, a clinic, a utility, a
                    nuclear facility — and offer a product that looks, feels, and operates as a
                    <strong className="text-white"> BFS product</strong>. The customer's compliance obligation is met on day one.
                    The audit package is ready for any inspector. And BFS earns the revenue,
                    the customer relationship, and the contract renewal.
                  </p>

                  <div
                    className="rounded-2xl border p-7 space-y-4"
                    style={{ background: `${VIOLET}08`, borderColor: `${VIOLET}30` }}
                  >
                    <div className="flex items-center gap-2">
                      <Star size={16} style={{ color: VIOLET }} />
                      <span className="text-sm font-bold text-white">Why This Is Rare</span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {[
                        {
                          title: "No Compliance Debt Transferred",
                          desc: "BFS does not inherit GP's patents, certifications, or IP. You license the output — a running system with receipts. Your customers' auditors interrogate the receipts, not GP's filings.",
                        },
                        {
                          title: "Market Expansion Without Headcount",
                          desc: "The PCM⁴ cognitive agent for nuclear compliance requires deep regulatory expertise. BFS does not need to hire that expertise — the agent has it, and it costs the same whether deployed to one facility or one thousand.",
                        },
                        {
                          title: "One SKU, Every Vertical",
                          desc: "The Pi detects its environment and auto-selects the right agent. BFS sells one product line across every vertical. Margin scales with volume, not complexity.",
                        },
                        {
                          title: "First-Mover Position",
                          desc: "GP's 716 inventions represent a patent moat that will take competitors years to circumvent. BFS partners now, before those patents are granted, at the most favorable commercial terms available.",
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
                        See it with your brand — right now
                      </div>
                      <p className="text-[11px] text-white/50 leading-relaxed">
                        Type "BFS Governance Suite," pick your color, and see the dashboard
                        render under BFS branding instantly — no signup, no demo call required.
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
                </div>
              </FadeIn>

              {/* ── Section 5: Platform readiness ── */}
              <FadeIn>
                <div className="space-y-4">
                  <SectionHeader label="V. Production Readiness — What Changed in 24 Hours" color={EMERALD} />
                  <h2 className="text-base font-bold text-white">
                    Not Just Features. Foundations.
                  </h2>
                  <p className="text-sm text-white/65 leading-relaxed">
                    Beyond the inventions, today's engineering work closed the last gaps between
                    a platform that works in a demo and one that works in production.
                    In the last 24 hours we resolved:
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {[
                      { icon: FileText, color: CYAN,    label: "Document Parsing (Contractor PDF Upload)", desc: "Edge-case PDF formats now parse reliably at any file size. Customer documents never return empty analyses." },
                      { icon: Zap,      color: GOLD,    label: "Scroll Performance (Zero Jank)",          desc: "Animation isolation, backdrop-blur removal, and transition pruning eliminate jank across all views. Grandma's tablet performs identically to a developer workstation." },
                      { icon: Globe,    color: EMERALD, label: "Brand Integrity Guard",                   desc: "Automated checks prevent partner brand names (NeurPac, ZeroClaw) from appearing in wrong contexts. White-label deployments are clean by construction." },
                      { icon: Network,  color: VIOLET,  label: "Navigation Overflow (Mobile Ready)",      desc: "The platform nav now collapses gracefully on any screen size — phones, tablets, embedded touchscreens on industrial panels." },
                      { icon: Lock,     color: AMBER,   label: "VCG Bridge Page & Route Integrity",       desc: "All internal platform links resolve correctly. No dead routes, no 404s in customer-facing deployments." },
                      { icon: Server,   color: ROSE,    label: "Disk & Memory Footprint",                 desc: "Platform footprint reduced by over 800 MB. The Pi's constrained storage is now a non-issue for full deployments." },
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
                  <SectionHeader label="VI. What We're Asking of BFS" color={GOLD} />

                  <p>
                    We are not asking for capital. We are not asking for a purchase order.
                    We are asking for one conversation with the decision-maker who controls
                    BFS's product roadmap for the next 18 months.
                  </p>
                  <p>
                    Specifically: we want to walk through the white-label deployment path for
                    the two or three verticals where BFS has the strongest existing customer
                    relationships. We will demonstrate the one-click installer live, show the
                    SACP-CR compliance export, and explain exactly how a BFS-branded Pi reaches
                    a customer's facility and begins issuing receipts — before the end of the meeting.
                  </p>
                  <p>
                    The market for provable, sovereign, white-label compliance infrastructure is
                    not a future market. The customers exist today. They are paying for solutions
                    that cannot deliver what they promise. We can. And through BFS, they can have
                    it under a brand they already trust.
                  </p>
                  <p>
                    The last 24 hours proved we can ship at this pace indefinitely. The architecture
                    is sound. The patents are filed. The Pi is ready.
                  </p>
                  <p>
                    The only variable is whether BFS is in the first deployment cohort
                    — or watching from the sidelines when a competitor is.
                  </p>
                  <p className="text-white font-semibold">
                    We'd be honored to have you in the first cohort.
                  </p>

                  <div className="pt-4 space-y-1">
                    <div className="text-white font-bold">Kojie Collins</div>
                    <div className="text-white/50 text-xs">Founder & CEO, Guardian Posse, LLC</div>
                    <div className="text-white/35 text-xs font-mono">gpcybersecurity.com · 716 patent-pending inventions · Filed 2026-08-01</div>
                  </div>
                </div>
              </FadeIn>

              {/* ── Capability summary strip ── */}
              <FadeIn>
                <div
                  className="rounded-2xl border p-6 space-y-4"
                  style={{ background: `${GOLD}06`, borderColor: `${GOLD}25` }}
                >
                  <div className="text-[9px] font-mono tracking-widest uppercase text-white/30">Platform Summary — As of 2026-08-01</div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    {[
                      { label: "716",   sub: "Patent-Pending Inventions" },
                      { label: "63",    sub: "Patents Submitted" },
                      { label: "4",     sub: "Deploy Tiers (Home → Nuclear)" },
                      { label: "1",     sub: "Command to Deploy Anywhere" },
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
                Guardian Posse, LLC · Confidential Partner Briefing · BFS · 2026-08-01 ·
                GP_RTOS · PCM⁴ · Site Composer · VeriGate · SpiderClaw · ARCS ·
                All rights reserved · Patent Pending GP-NP-01 through GP-NP-63
              </div>

            </div>
          </div>
        </FadeIn>
      </div>
    </div>
  );
}
