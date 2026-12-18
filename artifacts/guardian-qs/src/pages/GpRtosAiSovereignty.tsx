/**
 * GpRtosAiSovereignty.tsx — FAM-GAHS Rev 1.0
 *
 * GP AI Hardware Sovereignty Stack
 * GP-#1723–#1732 · Patent GP-NP-62 · Filed 2026-08-01
 *
 * Knits GP_RTOS + Merkle Root + PCM^RTOS + Site Composer into one
 * white-label deliverable: AI Governance · AI Encryption · AI at Hardware Speed
 *
 * Route: /gp-rtos-ai
 */

import { NativeBridgeResults } from "@/components/NativeBridgeResults";
import { GpRtosLivePanel } from "@/components/GpRtosLivePanel";
import { motion } from "framer-motion";
import { Link } from "wouter";
import {
  Cpu, ShieldCheck, Lock, Hash, Layers, Zap, Server,
  Network, Package, ArrowRight, CheckCircle2, GitMerge,
  Activity, BarChart3, Radio, Key, FileText, Box,
} from "lucide-react";

// ── Palette ─────────────────────────────────────────────────────────────────
const GOLD    = "#D4FF00";
const INDIGO  = "#6366F1";
const EMERALD = "#10B981";
const CYAN    = "#22D3EE";
const ROSE    = "#FB7185";
const BG      = "#030810";
const CARD    = "#060c1a";
const BORDER  = "#0d1830";

// ── Fade-in wrapper ──────────────────────────────────────────────────────────
function FadeIn({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-50px" }}
      transition={{ duration: 0.5, delay }}
    >
      {children}
    </motion.div>
  );
}

// ── Pillar badge ─────────────────────────────────────────────────────────────
function Pillar({ icon: Icon, label, sub, color }: {
  icon: React.ElementType; label: string; sub: string; color: string;
}) {
  return (
    <div
      className="flex flex-col items-center gap-2 px-5 py-4 rounded-xl border text-center"
      style={{ background: `${color}08`, borderColor: `${color}30` }}
    >
      <Icon size={22} style={{ color }} />
      <span className="text-sm font-bold text-white">{label}</span>
      <span className="text-[10px] font-mono text-white/40 leading-tight">{sub}</span>
    </div>
  );
}

// ── Invention card ───────────────────────────────────────────────────────────
function InventionCard({ gp, code, title, desc, icon: Icon, color, tags }: {
  gp: string; code: string; title: string; desc: string;
  icon: React.ElementType; color: string; tags: string[];
}) {
  return (
    <FadeIn>
      <div
        className="rounded-xl border p-5 space-y-3"
        style={{ background: CARD, borderColor: BORDER }}
      >
        <div className="flex items-start gap-3">
          <div
            className="mt-0.5 flex-shrink-0 w-8 h-8 rounded-lg flex items-center justify-center"
            style={{ background: `${color}18`, border: `1px solid ${color}35` }}
          >
            <Icon size={15} style={{ color }} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 mb-0.5 flex-wrap">
              <span className="font-mono text-[9px] tracking-[0.2em] uppercase text-white/35">{gp}</span>
              <span
                className="font-mono text-[9px] tracking-[0.12em] px-1.5 py-0.5 rounded border"
                style={{ color, borderColor: `${color}40`, background: `${color}10` }}
              >
                {code}
              </span>
            </div>
            <h3 className="text-sm font-bold text-white leading-snug">{title}</h3>
          </div>
        </div>
        <p className="text-xs text-white/55 leading-relaxed">{desc}</p>
        <div className="flex flex-wrap gap-1.5">
          {tags.map(t => (
            <span
              key={t}
              className="text-[9px] font-mono px-2 py-0.5 rounded-full border text-white/45"
              style={{ borderColor: BORDER, background: "#ffffff08" }}
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    </FadeIn>
  );
}

// ── Stack diagram node ───────────────────────────────────────────────────────
function StackNode({ label, sub, color, Icon }: {
  label: string; sub: string; color: string; Icon: React.ElementType;
}) {
  return (
    <div
      className="flex items-center gap-3 px-4 py-3 rounded-lg border"
      style={{ background: `${color}06`, borderColor: `${color}28` }}
    >
      <Icon size={16} style={{ color }} className="flex-shrink-0" />
      <div>
        <div className="text-xs font-bold text-white">{label}</div>
        <div className="text-[9px] font-mono text-white/35 mt-0.5">{sub}</div>
      </div>
    </div>
  );
}

// ── Main ─────────────────────────────────────────────────────────────────────
export default function GpRtosAiSovereignty() {
  return (
    <div className="min-h-screen" style={{ background: BG, color: "#fff" }}>
      <div className="max-w-5xl mx-auto px-6 pt-4 space-y-4">
        <NativeBridgeResults />
        <GpRtosLivePanel />
      </div>

      {/* ── Hero ── */}
      <div className="relative overflow-hidden border-b" style={{ borderColor: BORDER }}>
        {/* bg glow */}
        <div className="absolute inset-0 pointer-events-none">
          <div
            className="absolute -top-32 left-1/2 -translate-x-1/2 w-[700px] h-[400px] rounded-full opacity-[0.07] blur-[120px]"
            style={{ background: `radial-gradient(ellipse, ${GOLD} 0%, ${INDIGO} 60%, transparent 100%)` }}
          />
        </div>

        <div className="relative max-w-5xl mx-auto px-6 py-16 md:py-24 space-y-6">
          <FadeIn>
            <div className="flex items-center gap-2 mb-4">
              <span
                className="text-[10px] font-mono tracking-[0.22em] uppercase px-3 py-1 rounded-full border"
                style={{ color: GOLD, borderColor: `${GOLD}40`, background: `${GOLD}0d` }}
              >
                FAM-GAHS · GP-#1723–#1732 · Patent GP-NP-62
              </span>
            </div>

            <h1 className="text-3xl md:text-5xl font-black leading-tight tracking-tight">
              <span style={{ color: GOLD }}>GP_RTOS</span>{" "}
              <span className="text-white">AI Sovereignty</span>
              <br />
              <span className="text-white/50 text-2xl md:text-3xl font-bold">
                AI Governance · AI Encryption · AI at Hardware Speed
              </span>
            </h1>

            <p className="text-sm md:text-base text-white/60 max-w-2xl leading-relaxed mt-4">
              Guardian Posse's real-time operating system becomes the trust substrate for AI.
              Every inference is scheduled at WCET-bounded RTOS priority, encrypted end-to-end
              by PCM codeword codec, and Merkle-anchored to a VeriGate CRTA — before any software
              layer can alter the result. White-label packaged by Site Composer for any partner in
              one deployment.
            </p>
          </FadeIn>

          {/* 3 pillars */}
          <FadeIn delay={0.1}>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
              <Pillar icon={Cpu}        label="GP_RTOS"         sub="Hard real-time substrate"  color={GOLD}    />
              <Pillar icon={Hash}       label="Merkle Root"     sub="VeriGate CRTA anchor"      color={CYAN}    />
              <Pillar icon={Lock}       label="PCM^RTOS"        sub="Codec-encrypted inference" color={EMERALD} />
              <Pillar icon={Package}    label="Site Composer"   sub="White-label delivery"      color={INDIGO}  />
            </div>
          </FadeIn>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-14 space-y-16">

        {/* ── What you get: stack diagram ── */}
        <section className="space-y-5">
          <FadeIn>
            <h2 className="text-lg font-bold text-white">The Unified Stack</h2>
            <p className="text-xs text-white/45 mt-1">
              Four GP layers compose into a single sovereign AI runtime. Each layer is independently
              patented and verifiable; together they close every attack surface from chip to cloud.
            </p>
          </FadeIn>

          <FadeIn delay={0.05}>
            <div className="grid grid-cols-1 gap-2">
              {[
                { label: "Site Composer — White-Label Delivery",   sub: "SCWLAP-CR · Partner-branded dashboard + audit pack in one deploy", color: INDIGO,  Icon: Package   },
                { label: "Sovereign AI Attestation Chain",          sub: "SAAC-CR · Model load → inference → output → Merkle → CRTA receipt", color: CYAN,    Icon: GitMerge  },
                { label: "White-Label AI Governance Dashboard",     sub: "WLAGD-CR · Real-time audit trail, ARCS scores, customer branding",  color: INDIGO,  Icon: BarChart3 },
                { label: "GP_RTOS Governance Anchor",               sub: "GRTOSGA-CR · Merkle root bound at RTOS interrupt priority",         color: GOLD,    Icon: Hash      },
                { label: "GP_RTOS Encrypted Inference Engine",      sub: "GRTOSEI-CR · PCM codebook encrypts weights + activations at speed", color: EMERALD, Icon: Lock      },
                { label: "GP_RTOS WCET-Bounded AI Scheduler",       sub: "GRTOSWB-CR · Deterministic inference latency under hard-RT rules",  color: GOLD,    Icon: Zap       },
                { label: "PCM^RTOS Model Codec",                    sub: "PCMRMC-CR · Weights compressed + encrypted; codebook-only decrypt", color: EMERALD, Icon: Cpu       },
                { label: "GP_RTOS Tenant Isolation Enclave",        sub: "GRTOSIE-CR · Cryptographic wall between AI tenants per task",       color: ROSE,    Icon: ShieldCheck },
                { label: "GP_RTOS Federated Inference Grid",        sub: "GRTOSFIG-CR · Multi-Pi nodes, each CRTA-receipted, composite tree", color: CYAN,    Icon: Network   },
                { label: "Sovereign AI Compliance Package",         sub: "SACP-CR · OSCAL + CRTA + WCET proofs + codebook attestation PDF",   color: INDIGO,  Icon: FileText  },
              ].map((n, i) => (
                <motion.div
                  key={n.label}
                  initial={{ opacity: 0, x: -10 }}
                  whileInView={{ opacity: 1, x: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.35, delay: i * 0.04 }}
                >
                  <StackNode {...n} />
                </motion.div>
              ))}
            </div>
          </FadeIn>
        </section>

        {/* ── 10 Inventions ── */}
        <section className="space-y-6">
          <FadeIn>
            <div className="flex items-center gap-3">
              <div
                className="text-[10px] font-mono tracking-[0.18em] uppercase px-2.5 py-1 rounded border"
                style={{ color: GOLD, borderColor: `${GOLD}40`, background: `${GOLD}0a` }}
              >
                10 Patent-Pending Inventions
              </div>
              <span className="text-xs text-white/30 font-mono">GP-#1723–#1732 · GP-NP-62</span>
            </div>
            <h2 className="text-lg font-bold text-white mt-2">Invention Detail</h2>
          </FadeIn>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <InventionCard
              gp="GP-#1723" code="GRTOSGA-CR"
              title="GP_RTOS Governance Anchor"
              desc="Binds every AI inference call to a VeriGate CRTA Merkle root at RTOS interrupt priority — governance sealed before any OS layer or network stack can alter the result. Chains to the broader VeriGate CRTA tree."
              icon={Hash} color={GOLD}
              tags={["GP_RTOS", "Merkle Root", "VeriGate CRTA", "Interrupt Priority"]}
            />
            <InventionCard
              gp="GP-#1724" code="GRTOSEI-CR"
              title="GP_RTOS Encrypted Inference Engine"
              desc="Applies PCM codeword encryption to AI model weights and activations as they run under GP_RTOS. Model extraction is impossible without the CodeBook; inference throughput unaffected by codec overhead."
              icon={Lock} color={EMERALD}
              tags={["GP_RTOS", "PCM Codec", "Weight Encryption", "CodeBook"]}
            />
            <InventionCard
              gp="GP-#1725" code="GRTOSWB-CR"
              title="GP_RTOS WCET-Bounded AI Scheduler"
              desc="WCET-proven task scheduling guarantees deterministic AI inference latency under hard real-time constraints. Every inference slot has a certified worst-case bound — auditable by any RTOS safety certification body."
              icon={Zap} color={GOLD}
              tags={["WCET", "Hard Real-Time", "GP_RTOS Scheduler", "Safety Cert"]}
            />
            <InventionCard
              gp="GP-#1726" code="SCWLAP-CR"
              title="Site Composer White-Label AI Pack"
              desc="Site Composer bundles inventions GRTOSGA + GRTOSEI + GRTOSWB together with ARCS certification and VeriGate relay into a one-click white-label AI governance product — fully partner-branded, zero GP UI exposed."
              icon={Package} color={INDIGO}
              tags={["Site Composer", "White Label", "ARCS", "VeriGate Relay"]}
            />
            <InventionCard
              gp="GP-#1727" code="SAAC-CR"
              title="Sovereign AI Attestation Chain"
              desc="End-to-end provenance spanning model load → inference → output → Merkle anchor → VeriGate seal → CRTA receipt → exportable audit pack. Any auditor can re-derive the entire chain from the receipt alone."
              icon={GitMerge} color={CYAN}
              tags={["Attestation Chain", "Model Provenance", "CRTA Receipt", "Audit Pack"]}
            />
            <InventionCard
              gp="GP-#1728" code="GRTOSIE-CR"
              title="GP_RTOS Tenant Isolation Enclave"
              desc="Memory-isolated RTOS task per AI tenant with cryptographic walls between inference contexts. In multi-tenant deployments, no model, weight, or activation leaks across tenant boundaries — proven at RTOS task level."
              icon={ShieldCheck} color={ROSE}
              tags={["Tenant Isolation", "RTOS Tasks", "Multi-Tenant AI", "Memory Safety"]}
            />
            <InventionCard
              gp="GP-#1729" code="PCMRMC-CR"
              title="PCM^RTOS Model Codec"
              desc="PCM compressor applied to AI model weights before storage and transmission. CodeBook-anchored decryption occurs at inference time only — weights never exist at-rest unencrypted. Integrates directly with PCM^RTOS receipt chain."
              icon={Cpu} color={EMERALD}
              tags={["PCM^RTOS", "Model Codec", "Weight Compression", "CodeBook Decrypt"]}
            />
            <InventionCard
              gp="GP-#1730" code="WLAGD-CR"
              title="White-Label AI Governance Dashboard"
              desc="Site Composer-rendered real-time AI decision audit trail displaying the Merkle root chain, ARCS compliance scores, and per-inference CRTA receipts — fully customer-branded with configurable domain, logo, and color palette."
              icon={BarChart3} color={INDIGO}
              tags={["Dashboard", "White Label", "Merkle Chain Display", "ARCS Scores"]}
            />
            <InventionCard
              gp="GP-#1731" code="GRTOSFIG-CR"
              title="GP_RTOS Federated Inference Grid"
              desc="Multiple Pi nodes running GP_RTOS cooperate on distributed AI inference, each contributing CRTA receipts to a composite Merkle tree. Federated governance: no single node holds the full model; receipts prove collective integrity."
              icon={Network} color={CYAN}
              tags={["Federated AI", "Pi Fleet", "Composite Merkle", "Distributed Inference"]}
            />
            <InventionCard
              gp="GP-#1732" code="SACP-CR"
              title="Sovereign AI Compliance Package"
              desc="Bundled audit deliverable: OSCAL document + CRTA receipts + WCET timing proofs + PCM codebook attestation + VeriGate seal — exported as a single signed archive. One download satisfies CMMC L2, FedRAMP, NIST AI RMF, and EU AI Act auditors."
              icon={FileText} color={INDIGO}
              tags={["OSCAL", "CMMC L2", "FedRAMP", "NIST AI RMF", "EU AI Act", "One-Click Export"]}
            />
          </div>
        </section>

        {/* ── White-label deployment ── */}
        <section className="space-y-5">
          <FadeIn>
            <h2 className="text-lg font-bold text-white">White-Label Deployment Path</h2>
            <p className="text-xs text-white/45 leading-relaxed max-w-2xl">
              A partner signs the Site Composer license. Site Composer generates a branded deployment
              containing all ten inventions pre-configured. The partner's logo, domain, and color
              palette replace every GP surface. The underlying sovereignty — GP_RTOS, Merkle root,
              PCM codec — is invisible to end users but fully re-derivable by any auditor.
            </p>
          </FadeIn>

          <FadeIn delay={0.05}>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {[
                {
                  step: "01", title: "Partner Onboards",
                  desc: "Site Composer generates branded workspace: domain, logo, palette. No GP UI surface remains.",
                  icon: Box, color: GOLD,
                },
                {
                  step: "02", title: "GP_RTOS Deploys",
                  desc: "Pi fleet or cloud node boots GP_RTOS. WCET bounds certified. PCM codebook provisioned. VeriGate relay activated.",
                  icon: Cpu, color: EMERALD,
                },
                {
                  step: "03", title: "Compliance Package Ships",
                  desc: "SACP-CR export: OSCAL + CRTA + WCET proofs + codebook attestation + VeriGate seal — one download, all frameworks.",
                  icon: FileText, color: INDIGO,
                },
              ].map(({ step, title, desc, icon: Icon, color }) => (
                <div
                  key={step}
                  className="rounded-xl border p-5 space-y-2"
                  style={{ background: CARD, borderColor: BORDER }}
                >
                  <div className="font-mono text-[10px] tracking-[0.2em] uppercase" style={{ color }}>
                    Step {step}
                  </div>
                  <div className="flex items-center gap-2">
                    <Icon size={14} style={{ color }} />
                    <span className="text-sm font-bold text-white">{title}</span>
                  </div>
                  <p className="text-xs text-white/45 leading-relaxed">{desc}</p>
                </div>
              ))}
            </div>
          </FadeIn>
        </section>

        {/* ── Compliance coverage ── */}
        <FadeIn>
          <div
            className="rounded-xl border p-6 space-y-4"
            style={{ background: `${GOLD}06`, borderColor: `${GOLD}25` }}
          >
            <div className="flex items-center gap-2">
              <ShieldCheck size={18} style={{ color: GOLD }} />
              <span className="text-sm font-bold text-white">Compliance Frameworks Covered</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {[
                "CMMC L2", "FedRAMP Moderate", "NIST AI RMF", "EU AI Act",
                "NIST SP 800-53", "NIST SP 800-207 (ZTA)", "IEC 61508 (Safety)",
                "DO-178C (Avionics)", "ISO/IEC 42001 (AI Mgmt)", "NERC CIP",
                "NRC 10 CFR 73.54", "ITAR Provenance",
              ].map(f => (
                <span
                  key={f}
                  className="text-[10px] font-mono px-2.5 py-1 rounded-full border flex items-center gap-1"
                  style={{ color: GOLD, borderColor: `${GOLD}35`, background: `${GOLD}0a` }}
                >
                  <CheckCircle2 size={9} />
                  {f}
                </span>
              ))}
            </div>
          </div>
        </FadeIn>

        {/* ── CTA strip ── */}
        <FadeIn>
          <div
            className="rounded-2xl border p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6"
            style={{ background: CARD, borderColor: BORDER }}
          >
            <div className="space-y-1">
              <div className="text-base font-bold text-white">
                Ready to license the GP_RTOS AI Sovereignty Stack?
              </div>
              <div className="text-xs text-white/40">
                White-label deployment · All 10 inventions included · One compliance package ships day one
              </div>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/sovereign-site-composer">
                <a
                  className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-lg transition-colors"
                  style={{ background: GOLD, color: "#030810" }}
                >
                  Site Composer <ArrowRight size={13} />
                </a>
              </Link>
              <Link href="/dashboard">
                <a
                  className="inline-flex items-center gap-2 text-xs font-bold px-4 py-2.5 rounded-lg border transition-colors"
                  style={{ borderColor: BORDER, color: "rgba(255,255,255,0.6)" }}
                >
                  Full Platform Hub <ArrowRight size={13} />
                </a>
              </Link>
            </div>
          </div>
        </FadeIn>

        {/* ── Footer mark ── */}
        <div className="text-[9px] font-mono text-white/20 tracking-widest uppercase pt-4 border-t" style={{ borderColor: BORDER }}>
          Guardian Posse, LLC · FAM-GAHS · GP-#1723–#1732 · Patent Pending GP-NP-62 · Filed 2026-08-01 ·
          GP_RTOS + Merkle Root + PCM^RTOS + Site Composer · All rights reserved
        </div>

      </div>
    </div>
  );
}
