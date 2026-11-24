// Home.tsx — Guardian Posse Deployment Showcase
// Lean landing: Hero + 6 modal showcase cards + live tools strip + white-label CTA
// Every card opens DeploymentShowcaseModal with Capability + Pi Deploy tabs

import { useState, FormEvent } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Cpu, Shield, Eye, Radio, Film, Zap,
  ArrowRight, ExternalLink, ChevronRight, Layers,
  Mail, CheckCircle2, Loader2, X,
} from "lucide-react";
import { Hero } from "@/components/Hero";
import { LOCAL_HUB_MODE } from "@/lib/api";
import { Ecosystem } from "@/components/Ecosystem";
import { PageMeta } from "@/components/PageMeta";
import DeploymentShowcaseModal, { type ShowcaseCard } from "@/components/DeploymentShowcaseModal";
import { PiOperationsBridge } from "@/components/PiOperationsBridge";
import GpStackModal from "@/components/GpStackModal";
import { ProjectPath } from "@workspace/brand-tokens/ProjectPath";

const BASE = import.meta.env.BASE_URL ?? "/";
const API_BASE = (import.meta.env.VITE_API_BASE as string) ?? "";

// ── Contact form modal ────────────────────────────────────────────────────────
const GP_VERTICALS = [
  "Nuclear Decommissioning / D&D",
  "Critical Infrastructure (OT/ICS)",
  "AI Governance & Compliance",
  "Sovereign Video / PCM Codec",
  "Pen Testing & Cyber",
  "White Label Deployment",
  "Federal / Government Contract",
  "Maritime / Offshore",
  "Residential / Home Network",
  "Other",
];

function ContactModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [vertical, setVertical] = useState(GP_VERTICALS[0]);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, verticals: [vertical], message: message || undefined }),
      });
      if (!res.ok) throw new Error("Submission failed — please try emailing kojie@guardianposse.com directly.");
      setDone(true);
    } catch (e: any) {
      setErr(e.message ?? "Something went wrong.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <motion.div
      className="fixed inset-0 z-[200] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <motion.div
        className="w-full max-w-md bg-card border border-border rounded-2xl shadow-2xl overflow-hidden"
        initial={{ scale: 0.96, y: 16 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96, y: 16 }}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-5 border-b border-border bg-gradient-to-r from-primary/10 via-primary/5 to-transparent">
          <div>
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-0.5">Guardian Posse™</p>
            <h2 className="text-base font-black text-foreground">Start a Conversation</h2>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-lg border border-border/40 flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all">
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="px-6 py-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-primary" />
            </div>
            <p className="text-base font-bold text-foreground">Message received.</p>
            <p className="text-sm text-muted-foreground">We'll follow up at {email} within one business day.</p>
            <button onClick={onClose} className="mt-4 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors">
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={onSubmit} className="px-6 py-6 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <label className="block col-span-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">Your Name</span>
                <input
                  type="text" required autoFocus maxLength={120}
                  value={name} onChange={e => setName(e.target.value)}
                  placeholder="James Collins"
                  className="w-full px-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground placeholder:text-muted-foreground/50 text-sm"
                />
              </label>
              <label className="block col-span-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">Work Email</span>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <input
                    type="email" required maxLength={254}
                    value={email} onChange={e => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-10 pr-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground placeholder:text-muted-foreground/50 text-sm"
                  />
                </div>
              </label>
              <label className="block col-span-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">Vertical of Interest</span>
                <select
                  value={vertical} onChange={e => setVertical(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary/60 focus:outline-none text-foreground text-sm cursor-pointer"
                >
                  {GP_VERTICALS.map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="block col-span-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">Message <span className="opacity-50">(optional)</span></span>
                <textarea
                  rows={3} maxLength={2000}
                  value={message} onChange={e => setMessage(e.target.value)}
                  placeholder="What deployment context are you evaluating for?"
                  className="w-full px-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary/60 focus:outline-none focus:ring-2 focus:ring-primary/20 text-foreground placeholder:text-muted-foreground/50 text-sm resize-none"
                />
              </label>
            </div>

            {err && (
              <div className="text-xs text-red-400 bg-red-500/10 border border-red-500/30 rounded-lg px-3 py-2">{err}</div>
            )}

            <button
              type="submit" disabled={submitting || !name.trim() || !email.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? "Sending…" : "Send Message"}
            </button>
            <p className="text-[11px] text-muted-foreground text-center">Or email directly: <a href="mailto:kojie@guardianposse.com" className="text-primary hover:underline">kojie@guardianposse.com</a></p>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}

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
      "Findings stream to SpiderClaw hub with receipts attached",
    ],
    links: [
      { label: "SpiderClaw C2", href: "spiderclaw" },
      { label: "Compliance Hub", href: "spiderclaw-compliance" },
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
    links: [
      { label: "GP Relay Live", href: "gp-relay-live" },
      { label: "Secure Messenger", href: "pq-messenger" },
    ],
  },
];

// ── Live tools strip data ─────────────────────────────────────────────────────
const LIVE_TOOLS = [
  { label: "Nuclear telemetry view", href: "nuclear-telemetry" },
  { label: "VeriGate demo", href: "verigate-first-use-case" },
  { label: "PCM testbed", href: "pcm-testbed" },
  { label: "Talent Scout workspace", href: `${window?.location?.origin ?? ""}/talent-scout/`, external: true },
  { label: "Legal AI workspace", href: `${window?.location?.origin ?? ""}/verified-legal-ai/`, external: true },
  { label: "Guardian QS workspace", href: "/", external: true },
];

// ── Showcase card — full-width horizontal ─────────────────────────────────────
const ICON_MAP = { cpu: Cpu, shield: Shield, eye: Eye, radio: Radio, film: Film, zap: Zap };

function Card({ card, onClick }: { card: ShowcaseCard; onClick: () => void }) {
  const Icon = ICON_MAP[card.icon];
  return (
    <motion.button
      onClick={onClick}
      className="gp-focus group relative w-full text-left rounded-2xl border overflow-hidden transition-colors"
      style={{ borderColor: `${card.color}28`, background: `${card.color}04` }}
      whileHover={{ borderColor: `${card.color}50` }}
    >
      {/* Left accent bar */}
      <div className="absolute top-0 left-0 bottom-0 w-[3px]" style={{ background: card.color, opacity: 0.7 }} />

      <div className="flex items-center gap-5 px-6 py-5 pl-8">
        {/* Icon block */}
        <div className="shrink-0 w-12 h-12 rounded-xl flex items-center justify-center"
          style={{ background: `${card.color}12`, color: card.color }}>
          <Icon className="w-6 h-6" />
        </div>

        {/* Title + description — grows */}
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline gap-3 mb-0.5 flex-wrap">
            <span className="text-base font-black tracking-tight" style={{ color: card.color }}>
              {card.title}
            </span>
            <span className="text-sm text-slate-300">
              {card.tagline}
            </span>
          </div>
          <p className="text-sm text-muted-foreground/75 leading-relaxed line-clamp-1">
            {card.desc}
          </p>
        </div>

        {/* Right: metric pills + CTA */}
        <div className="shrink-0 flex items-center gap-3">
          <div className="hidden sm:flex flex-wrap gap-1.5 justify-end">
            {card.metrics.map(m => (
              <span key={m} className="text-[10px] font-mono px-2 py-0.5 rounded-full border whitespace-nowrap"
                style={{ color: card.color, borderColor: `${card.color}35`, background: `${card.color}08` }}>
                {m}
              </span>
            ))}
          </div>
          <div className="flex items-center gap-1 text-[11px] font-mono font-bold shrink-0"
            style={{ color: card.color }}>
            <span className="hidden md:inline">Details</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
          </div>
        </div>
      </div>
    </motion.button>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function Home() {
  const [activeCard, setActiveCard] = useState<ShowcaseCard | null>(null);
  const [stackOpen, setStackOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);

  return (
    <>
      <PageMeta
        title="Guardian Posse™ — Sovereign Intelligence Infrastructure"
        description="Deploy chain-provable AI governance, video encoding, threat detection, and secure relay on any hardware. White label ready. Pi-native."
      />

      <div className="gp-qs-brand gp-qs-surface gp-nuclear-brand min-h-[100dvh] text-foreground">
        <Hero />

        {/* ── GP Stack trigger banner ──────────────────────────── */}
        <div className="border-b border-border/30 bg-card/20">
          <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground">
              <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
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

        <section className="gp-nuclear-brand border-b border-[color:var(--gp-nuclear-rule)] bg-[#0f172a]" data-testid="grid-project-path">
          <div className="max-w-6xl mx-auto px-4 py-12">
            {LOCAL_HUB_MODE ? (
              <p className="gp-scope-note" data-testid="text-local-project-path">
                This is a local Hub. Projects, approved inputs and review evidence are managed in Guardian QS on this Hub. <a href={`${BASE}installer-pi#pi-operations`} className="underline underline-offset-4">Open sibling workspaces through QS Hub</a>.
              </p>
            ) : (
              <ProjectPath heading="Projects first. Tools serve the project." />
            )}
          </div>
        </section>

        <PiOperationsBridge />

        {/* ── Showcase ─────────────────────────────────────────── */}
        <section id="markets" className="max-w-6xl mx-auto px-4 py-14">
          <div className="mb-10">
            <div className="text-sm font-medium text-cyan-200/90 mb-3">
              Governance evidence and tools
            </div>
            <h2 className="text-3xl font-black mb-4 leading-tight">
              Frameworks set the questions.<br className="hidden sm:block" />
              These tools help keep the evidence.
            </h2>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              Frameworks such as CMMC, NRC guidance and DOE survey practice ask teams to show their work. VeriGate, SpiderClaw, the AI Governer and Nucleus on Pi retain receipts and records for human reviewers and assessors. Using these tools does not by itself establish compliance or certification; each deployment still needs its own assessment.
            </p>
          </div>

          <div className="flex flex-col gap-3">
            {CARDS.map(card => (
              <Card key={card.id} card={card} onClick={() => setActiveCard(card)} />
            ))}
          </div>
        </section>

        {/* ── Live tools strip ─────────────────────────────────── */}
        <section className="border-t border-b border-border/30 bg-muted/5 py-6">
          <div className="max-w-6xl mx-auto px-4">
            <div className="text-sm font-medium text-slate-300 mb-3">
              Workspace tools and reference views
            </div>
            <div className="flex flex-wrap gap-2">
              {LIVE_TOOLS.filter(t => !LOCAL_HUB_MODE || !t.external).map(t => (
                t.external
                  ? <a key={t.label} href={t.href}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background/60 text-xs font-mono hover:border-primary/40 hover:text-primary transition-all">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-300/70" />
                      {t.label}
                      <ExternalLink className="w-2.5 h-2.5 opacity-40" />
                    </a>
                  : <a key={t.label} href={`${BASE}${t.href}`}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-border/40 bg-background/60 text-xs font-mono hover:border-primary/40 hover:text-primary transition-all">
                      <span className="w-1.5 h-1.5 rounded-full bg-cyan-300/70" />
                      {t.label}
                    </a>
              ))}
              {LOCAL_HUB_MODE && <a href={`${BASE}installer-pi#pi-operations`}
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/40 bg-[#111c33] px-3 py-1.5 text-xs text-cyan-200">
                Open sibling workspaces through QS Hub
              </a>}
            </div>
          </div>
        </section>

        {/* ── White-label CTA ──────────────────────────────────── */}
        <section id="calculator" className="max-w-6xl mx-auto px-4 py-14">
          <div className="rounded-2xl border border-border/30 bg-card/30 p-8 sm:p-10">
            <div className="grid sm:grid-cols-2 gap-8 items-center">
              <div>
                <div className="text-sm font-medium text-cyan-200/90 mb-3">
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
                  <button
                    onClick={() => setContactOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-primary-foreground rounded-lg font-bold text-sm hover:bg-primary/90 transition-all">
                    <Mail className="w-4 h-4" />
                    Start a Conversation
                  </button>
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
      <AnimatePresence>
        {contactOpen && (
          <ContactModal onClose={() => setContactOpen(false)} />
        )}
      </AnimatePresence>
    </>
  );
}
