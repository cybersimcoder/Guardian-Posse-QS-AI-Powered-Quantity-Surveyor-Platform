// Home.tsx — Guardian Posse Deployment Showcase
// Lean landing: Hero + 6 modal showcase cards + live tools strip + white-label CTA
// Every card opens DeploymentShowcaseModal with Capability + Pi Deploy tabs

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Cpu, Shield, Eye, Radio, Film, Zap,
  ArrowRight, ExternalLink, ChevronRight, Layers,
} from "lucide-react";
import { Hero } from "@/components/Hero";
import { Ecosystem } from "@/components/Ecosystem";
import { PageMeta } from "@/components/PageMeta";
import DeploymentShowcaseModal, { type ShowcaseCard } from "@/components/DeploymentShowcaseModal";
import GpStackModal from "@/components/GpStackModal";

const BASE = import.meta.env.BASE_URL ?? "/";

// ── 6 showcase cards ──────────────────────────────────────────────────────────
const CARDS: ShowcaseCard[] = [
  {
    id: "nucleus",
    title: "Nucleus PCM",
    tagline: "Compress anything. Govern everything.",
    desc: "The codec that compresses data, governs the compression, and proves both — on any hardware from a $35 Pi to a data center rack.",
    color: "#00E5FF",
    icon: "cpu",
    metrics: ["4–12× compression", "Chain-provable", "Pi-native"],
    points: [
      "Nucleus codebook turns raw data into governed, compressed streams. Every block has a receipt. Compression ratio is not a vendor claim — it is a hash.",
      "PCM^RTOS runs the encoder inside a real-time task with a hard deadline. A missed deadline is a chain event, not a silent drop.",
      "White label: ship the Nucleus stack under your brand. No third-party mention, no licensor lock-in, no cloud dependency.",
    ],
    piSteps: [
      "Flash Raspberry Pi 4/5 with GP Nucleus image",
      "Run installer — codebook builds in under 2 minutes",
      "Encode stream — receipts publish to your hub automatically",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/nucleus | bash",
    links: [
      { label: "Nucleus Testbed", href: "pcm-testbed" },
      { label: "SDK Validator", href: "rtos-sdk" },
    ],
  },
  {
    id: "verigate",
    title: "VeriGate",
    tagline: "Every action. Chain-provable.",
    desc: "A receipt chain for any event — AI inference, file access, command execution. Tamper-evident, air-gap capable, and CMMC-ready out of the box.",
    color: "#10B981",
    icon: "shield",
    metrics: ["Tamper-evident", "Offline-capable", "CMMC-ready"],
    points: [
      "Every event gets a CRTA receipt: SHA-256 hash chain, timestamp, node ID. No gaps, no retroactive edits. Any change to any past event is immediately detectable.",
      "Field nodes work air-gapped — receipts queue locally and sync to hub when connectivity returns. The chain is never broken by network outages.",
      "CMMC L2, FedRAMP, and SOC 2 audit packages are auto-generated directly from the chain. No manual evidence assembly.",
    ],
    piSteps: [
      "Install VeriGate field agent on Pi",
      "Point at your events API or OT data source",
      "Receipts flow to hub — audit packages export on demand",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/verigate | bash",
    links: [
      { label: "VeriGate Pi Testbed", href: "verigate-pi-testbed" },
      { label: "First Use Case", href: "verigate-first-use-case" },
    ],
  },
  {
    id: "aigoverner",
    title: "AI Governer",
    tagline: "Edge AI you can audit.",
    desc: "Run local AI inference on a Pi and get a CRTA receipt for every query. No cloud, no black box, no compliance gap.",
    color: "#8B5CF6",
    icon: "eye",
    metrics: ["No cloud", "POAM-ready", "CRTA per query"],
    points: [
      "Local model runs on Pi 4/5 or any x86 edge node. An inference receipt is issued before the response is returned — query, model version, confidence, and timestamp all chained.",
      "POAM integration: AI governance gaps surface as actionable items tied to specific receipts, not vague findings.",
      "C2 workflow: every AI decision in a command chain is countersigned by the governer before execution. Decisions are chain-auditable, not just logged.",
    ],
    piSteps: [
      "Deploy AI Governer on Pi (llama3.2 or mistral)",
      "Connect to your OT, enterprise, or command data source",
      "Every inference outputs a CRTA receipt automatically",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/ai-governer | bash",
    links: [
      { label: "AI Governer Platform", href: "aigoverner-rtos" },
      { label: "C2 Deploy", href: "nucleus-c2-deploy" },
    ],
  },
  {
    id: "spiderclaw",
    title: "SpiderClaw",
    tagline: "Continuous threat awareness.",
    desc: "SpiderClaw crawls your OT/IT network, identifies threats in real time, and chains every finding to a VeriGate receipt — automated, auditable, CMMC-ready.",
    color: "#EF4444",
    icon: "radio",
    metrics: ["OT + IT mesh", "Real-time", "CMMC evidence"],
    points: [
      "Topology scan → anchor receipt. Every node known, every node accountable. Shadow nodes that appear between scans are immediately detectable.",
      "Live KEV feed: CISA vulnerabilities matched against your actual asset inventory, not a generic advisory. Every match is a chained finding.",
      "Every discovery, finding, and remediation is a chain event — not a dashboard number that disappears when the ticket closes.",
    ],
    piSteps: [
      "Deploy SpiderClaw crawler on Pi field agent",
      "Configure OT/IT segment scan scope and schedule",
      "Findings stream to ZeroClaw hub with receipts attached",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/spiderclaw | bash",
    links: [
      { label: "ZeroClaw Hub", href: "zeroclaw" },
      { label: "OT Compliance", href: "ot-compliance-l2" },
    ],
  },
  {
    id: "videocodec",
    title: "Video Codec",
    tagline: "RTOS video. Any deployment.",
    desc: "Sovereign video encoding with per-frame receipts — from a home Pi to orbital laser links. Every frame attested before it leaves the encoder.",
    color: "#F59E0B",
    icon: "film",
    metrics: ["< 1 ms WCET", "≥ 80% BW saved", "Frame receipts"],
    points: [
      "RVSE-CR: the encode deadline is a hard RTOS constraint. A missed deadline is a chain event, not a silent frame drop.",
      "Nucleus compression reduces bandwidth ≥ 80% at residential bitrates. Compression ratio is a receipt, not a vendor spec sheet.",
      "Four deployment tiers from the same codec family: data center, Pi/edge, residential home network, and orbital satellite — sovereign at every tier.",
    ],
    piSteps: [
      "Flash Pi with Nucleus Video image (GHVC-CR edition)",
      "Connect camera or video source to Pi",
      "Compressed, attested stream serves locally — 80%+ BW reduction verified on-device",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/video-codec | bash",
    links: [
      { label: "Video Codec Showcase", href: "video-codec-announcement" },
      { label: "PCM Testbed", href: "pcm-testbed" },
    ],
  },
  {
    id: "relay",
    title: "GP Relay",
    tagline: "Sovereign mesh. Air-gap ready.",
    desc: "Pi-to-Pi encrypted relay with sovereignty receipts. A private mesh that works without the internet, queues during outages, and never loses chain integrity.",
    color: "#3B82F6",
    icon: "zap",
    metrics: ["Air-gap capable", "SABR receipts", "Offline-first"],
    points: [
      "Every relay hop is a signed SABR-CR receipt — no unrecorded forwarding, no silent routing changes. The full message path is chain-auditable.",
      "Offline queue: messages and receipts persist locally during network loss, then flush in order when connectivity returns. No message is ever silently dropped.",
      "Deploy as your brand. Your logo, your domain — sovereign relay infrastructure running underneath with zero third-party branding visible.",
    ],
    piSteps: [
      "Install GP Relay on two or more Pi nodes",
      "Configure mesh topology — hub-spoke or full mesh",
      "Messages route automatically — receipts available at hub",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/relay | bash",
    links: [
      { label: "GP Relay Live", href: "gp-relay-live" },
      { label: "Secure Messenger", href: "pq-messenger" },
    ],
  },
];

// ── Live tools strip data ─────────────────────────────────────────────────────
const LIVE_TOOLS = [
  { label: "Nuclear Telemetry", href: "nuclear-telemetry", badge: "LIVE" },
  { label: "VeriGate Demo", href: "verigate-first-use-case", badge: "LIVE" },
  { label: "PCM Testbed", href: "pcm-testbed", badge: "LIVE" },
  { label: "MARSSIM Survey AI", href: "nuclear-telemetry", badge: "LIVE" },
  { label: "Talent Scout", href: `${window?.location?.origin ?? ""}/talent-scout/`, badge: "LIVE", external: true },
  { label: "Legal AI", href: `${window?.location?.origin ?? ""}/verified-legal-ai/`, badge: "LIVE", external: true },
  { label: "Guardian QS", href: "/", badge: "LIVE", external: true },
  { label: "AutoSpec", href: `${window?.location?.origin ?? ""}/autospec/`, badge: "LIVE", external: true },
];

// ── Showcase card ─────────────────────────────────────────────────────────────
const ICON_MAP = { cpu: Cpu, shield: Shield, eye: Eye, radio: Radio, film: Film, zap: Zap };

function Card({ card, onClick }: { card: ShowcaseCard; onClick: () => void }) {
  const Icon = ICON_MAP[card.icon];
  return (
    <motion.button
      onClick={onClick}
      className="group relative text-left rounded-2xl border overflow-hidden transition-all hover:scale-[1.015]"
      style={{ borderColor: `${card.color}28`, background: `${card.color}05` }}
      whileHover={{ boxShadow: `0 0 36px ${card.color}18` }}
    >
      {/* Accent bar */}
      <div className="absolute top-0 left-0 right-0 h-[2px]" style={{ background: card.color, opacity: 0.6 }} />

      <div className="p-6">
        {/* Icon */}
        <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
          style={{ background: `${card.color}14`, color: card.color }}>
          <Icon className="w-5 h-5" />
        </div>

        {/* Title + tagline */}
        <div className="text-lg font-black mb-1 tracking-tight" style={{ color: card.color }}>
          {card.title}
        </div>
        <div className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground mb-3">
          {card.tagline}
        </div>

        {/* Description */}
        <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4 line-clamp-2">
          {card.desc}
        </p>

        {/* Metric pills */}
        <div className="flex flex-wrap gap-1.5 mb-4">
          {card.metrics.map(m => (
            <span key={m} className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
              style={{ color: card.color, borderColor: `${card.color}35`, background: `${card.color}08` }}>
              {m}
            </span>
          ))}
        </div>

        {/* CTA */}
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold"
          style={{ color: card.color }}>
          EXPLORE + PI DEPLOY
          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </motion.button>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Home() {
  const [activeCard, setActiveCard] = useState<ShowcaseCard | null>(null);
  const [stackOpen, setStackOpen] = useState(false);

  return (
    <>
      <PageMeta
        title="Guardian Posse™ — Sovereign Intelligence Infrastructure"
        description="Deploy chain-provable AI governance, video encoding, threat detection, and secure relay on any hardware. White label ready. Pi-native."
      />

      <div className="min-h-screen bg-background text-foreground">
        <Hero />

        {/* ── GP Stack trigger banner ──────────────────────────── */}
        <div className="border-b border-border/30 bg-card/20">
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
              <span className="hidden sm:inline">GP_RTOS · AI Governer · Gov^rnd · SpiderClaw · PQC · PCM^RTOS · Nucleus</span>
              <span className="sm:hidden">Full GP stack — 7 layers</span>
            </div>
            <button
              onClick={() => setStackOpen(true)}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-primary/30 bg-primary/5 text-primary text-xs font-mono font-bold hover:bg-primary/10 hover:border-primary/50 transition-all shrink-0"
            >
              <Layers className="w-3.5 h-3.5" />
              View Platform Map
            </button>
          </div>
        </div>

        {/* ── Showcase ─────────────────────────────────────────── */}
        <section id="markets" className="max-w-6xl mx-auto px-4 py-14">
          <div className="mb-8">
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-2">
              What We Deploy
            </div>
            <h2 className="text-3xl font-black mb-2">
              Six sovereign capabilities.<br className="hidden sm:block" />
              Every one ships on a Pi.
            </h2>
            <p className="text-sm text-muted-foreground max-w-xl">
              Click any card to see how it works and how to deploy it on a Raspberry Pi — or any edge hardware.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CARDS.map(card => (
              <Card key={card.id} card={card} onClick={() => setActiveCard(card)} />
            ))}
          </div>
        </section>

        {/* ── Live tools strip ─────────────────────────────────── */}
        <section className="border-t border-b border-border/30 bg-muted/5 py-6">
          <div className="max-w-6xl mx-auto px-4">
            <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-muted-foreground/60 mb-3">
              Live Tools — Try Now
            </div>
            <div className="flex flex-wrap gap-2">
              {LIVE_TOOLS.map(t => (
                t.external
                  ? <a key={t.label} href={t.href}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background/60 text-xs font-mono hover:border-primary/40 hover:text-primary transition-all">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {t.label}
                      <ExternalLink className="w-2.5 h-2.5 opacity-40" />
                    </a>
                  : <a key={t.label} href={`${BASE}${t.href}`}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background/60 text-xs font-mono hover:border-primary/40 hover:text-primary transition-all">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      {t.label}
                    </a>
              ))}
            </div>
          </div>
        </section>

        {/* ── White-label CTA ──────────────────────────────────── */}
        <section id="calculator" className="max-w-6xl mx-auto px-4 py-14">
          <div className="rounded-2xl border border-border/30 bg-card/30 p-8 sm:p-10">
            <div className="grid sm:grid-cols-2 gap-8 items-center">
              <div>
                <div className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-3">
                  White Label
                </div>
                <h2 className="text-2xl sm:text-3xl font-black mb-3 leading-tight">
                  Deploy under your brand.<br />In 24 hours.
                </h2>
                <p className="text-sm text-muted-foreground leading-relaxed mb-5">
                  Your logo. Your domain. Your product name. GP sovereignty infrastructure running underneath — invisible to your customers.
                </p>
                <div className="space-y-2 mb-6">
                  {[
                    "Receipt chains, AI governance, video codec, secure relay",
                    "Air-gap, OT, nuclear, maritime, residential — any deployment context",
                    "Full source access and offline installer for sensitive environments",
                  ].map((item, i) => (
                    <div key={i} className="flex items-start gap-2.5 text-sm text-foreground/80">
                      <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                      {item}
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-3">
                  <a href="https://gpcybersecurity.com" target="_blank" rel="noreferrer"
                    className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-primary-foreground rounded-lg font-bold text-sm hover:bg-primary/90 transition-all shadow-[0_0_24px_rgba(0,229,255,0.18)]">
                    Start a Conversation <ExternalLink className="w-4 h-4" />
                  </a>
                  <a href={`${BASE}on-prem-deploy`}
                    className="inline-flex items-center gap-2 px-5 py-3 border border-border bg-background/60 rounded-lg font-bold text-sm text-foreground hover:border-primary/40 transition-all">
                    Offline Installer <ChevronRight className="w-4 h-4" />
                  </a>
                </div>
              </div>

              {/* Right: deployment tier grid */}
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Data Center", sub: "Rack-scale, PUE-linked", color: "#00E5FF" },
                  { label: "Pi / Edge",   sub: "Sub-ms RTOS, field deploy", color: "#10B981" },
                  { label: "Residential", sub: "Home network, no cloud",   color: "#F59E0B" },
                  { label: "Air-Gap OT",  sub: "Nuclear, maritime, DOE",   color: "#EF4444" },
                  { label: "Orbital",     sub: "Satellite + laser FSO",    color: "#8B5CF6" },
                  { label: "White Label", sub: "Your brand, our stack",    color: "#3B82F6" },
                ].map(t => (
                  <div key={t.label} className="rounded-xl border border-border/25 bg-card/20 p-3">
                    <div className="text-sm font-bold mb-0.5" style={{ color: t.color }}>{t.label}</div>
                    <div className="text-[11px] text-muted-foreground">{t.sub}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* ── Ecosystem ────────────────────────────────────────── */}
        <Ecosystem />

        {/* ── Footer ───────────────────────────────────────────── */}
        <footer className="py-10 border-t border-border bg-background text-center text-xs font-mono text-muted-foreground flex flex-col items-center gap-4">
          <div className="flex items-center gap-3 text-sm uppercase tracking-wider">
            <span className="font-bold text-foreground">Guardian Posse&trade;</span>
          </div>
          <div className="opacity-90">
            A product in the Verified AI Systems family. &copy; {new Date().getFullYear()} Guardian Posse, LLC &middot;{" "}
            <a href="https://kojie.works" target="_blank" rel="noreferrer"
              className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors">
              kojie.works
            </a>
          </div>
          <div className="opacity-70 max-w-3xl px-6">
            All bandwidth and compression metrics are mathematical estimates from payload profiles. The PCM codec is not represented as flight-critical, deterministic, RTOS-certified, safety-certified, or certification-ready in any vertical without separate written validation per deployment. DOE / sensitive deployments require codebook generation inside approved secure enclaves or air-gapped environments.
          </div>
        </footer>
      </div>

      {/* ── Modals ─────────────────────────────────────────────── */}
      <AnimatePresence>
        {activeCard && (
          <DeploymentShowcaseModal card={activeCard} onClose={() => setActiveCard(null)} />
        )}
      </AnimatePresence>
      <AnimatePresence>
        {stackOpen && (
          <GpStackModal onClose={() => setStackOpen(false)} />
        )}
      </AnimatePresence>
    </>
  );
}
