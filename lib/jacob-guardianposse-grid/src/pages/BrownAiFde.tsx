// BrownAiFde.tsx — Brown Federal Services × Guardian Posse hub
// Same lean showcase-card pattern as Home.tsx
// 6 capability cards (each opens DeploymentShowcaseModal) + video codec announcement card

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight, ShieldCheck, Zap, BarChart3,
  Film, Cpu, Radio, ExternalLink, ChevronRight,
} from "lucide-react";
import DeploymentShowcaseModal, { type ShowcaseCard } from "@/components/DeploymentShowcaseModal";

const BASE = import.meta.env.BASE_URL ?? "/";

// ── Showcase cards for the BFS context ────────────────────────────────────────
const CARDS: ShowcaseCard[] = [
  {
    id: "marssim",
    title: "MARSSIM AI",
    tagline: "Governed nuclear survey — every point receipted.",
    desc: "AI-assisted gamma, neutron, and thermal surveys with a CRTA chain receipt on every reading before it reaches an NRC reviewer.",
    color: "#00E5FF",
    icon: "zap",
    metrics: ["NRC-ready evidence", "CRTA per point", "Air-gap capable"],
    points: [
      "Every sensor reading is sealed with a VeriGate CRTA receipt — pHash, SHA-256, Merkle — before any output reaches a DOE program office or NRC oversight team. Audit-ready on day one.",
      "MARSSIM survey workflows (DCGL tracking, ALARA dose management, final status survey reports) run through Guardian QS project controls — receipted at every step.",
      "Works fully offline. Air-gapped DOE sites get the same evidence quality as connected deployments — receipts queue and sync when connectivity returns.",
    ],
    piSteps: [
      "Deploy MARSSIM AI agent on Pi field node",
      "Connect radiation sensors — auto-calibration runs on boot",
      "Receipted survey data streams to Guardian QS hub",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/marssim-pi | bash",
    links: [
      { label: "Nuclear Telemetry Live", href: "nuclear-telemetry" },
      { label: "Guardian QS", href: "https://kojie.works", external: true },
    ],
  },
  {
    id: "verigate-audit",
    title: "VeriGate Audit",
    tagline: "Every AI output. Chain-provable. Offline-verifiable.",
    desc: "Cryptographic receipt chains for DOE/NRC programs — tamper-evident, FIPS-reported, and verifiable with no internet access.",
    color: "#10B981",
    icon: "shield",
    metrics: ["FIPS posture", "Offline verifiable", "CMMC L2"],
    points: [
      "Hash-agile CRTA chains (SHA-256/384/512) seal every AI inference, sensor reading, and agent decision. Algorithm chosen at deploy time — CNSA 2.0 compliant from the start.",
      "FIPS posture is reported on every chain receipt — documented state for 10 CFR 73.54 and NRC oversight. No separate FIPS audit needed.",
      "Offline Verifier Bundle: auditors verify chain integrity with zero internet access. Fully self-contained — air-gap sites, classified facilities, field conditions.",
    ],
    piSteps: [
      "Install VeriGate field agent on Pi at program site",
      "All AI outputs, sensor reads, and agent actions auto-chained",
      "Export offline verifier bundle for C3PAO or NRC reviewer",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/verigate | bash",
    links: [
      { label: "VeriGate Pi Testbed", href: "verigate-pi-testbed" },
      { label: "Full Chain Audit", href: "full-chain-audit" },
    ],
  },
  {
    id: "spiderclaw",
    title: "SpiderClaw Compliance",
    tagline: "CMMC L1 auto-scan. On-premises. No cloud.",
    desc: "Autonomous CMMC L1 + SOC 2 monitoring at every DOE field site — every finding is a VeriGate receipt, not a dashboard number.",
    color: "#EF4444",
    icon: "radio",
    metrics: ["110 practices", "C2 receipted", "On-prem only"],
    points: [
      "SpiderClaw crawls your OT/IT network and matches every finding to CMMC practice evidence. Every scan result is a chained receipt — not a report that disappears when the ticket closes.",
      "C2 receipt chain: every compliance agent action is sealed before execution. DOE program offices get a tamper-evident action log from deployment day one.",
      "Live KEV feed matched to your actual asset inventory. Shadow nodes that appear between scans are immediately flagged — no silent gaps.",
    ],
    piSteps: [
      "Deploy SpiderClaw agent on Pi at program site",
      "Configure OT/IT scan scope — auto-discovers topology",
      "CMMC L2 evidence package available on-demand",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/spiderclaw | bash",
    links: [
      { label: "ZeroClaw Hub", href: "zeroclaw" },
      { label: "OT Compliance", href: "ot-compliance-l2" },
    ],
  },
  {
    id: "guardian-qs",
    title: "Guardian QS",
    tagline: "Project controls. NRC-ready records.",
    desc: "AI-governed earned value, schedule, and compliance metrics — every project control event receipted alongside the AI output that produced it.",
    color: "#8B5CF6",
    icon: "eye",
    metrics: ["EVM receipted", "OSCAL export", "NRC LTP ready"],
    points: [
      "Earned Value Management data is receipted alongside AI outputs — tamper-evident financial controls for DOE contracts. EVM fraud is detectable, not just auditable after the fact.",
      "OSCAL export: machine-readable FedRAMP and ATO packages generated from live chain receipts. One export, every required format — no manual assembly.",
      "License Termination Plan evidence: from DCGL survey point through final status survey report, all sealed in Guardian QS — NRC submission-ready on demand.",
    ],
    piSteps: [
      "Connect Guardian QS to your project data source",
      "AI project control events auto-chained at receipt time",
      "Export NRC-ready or OSCAL compliance package",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/guardian-qs | bash",
    links: [
      { label: "Guardian QS App", href: "https://kojie.works", external: true },
      { label: "SOC 2 Readiness", href: "soc2-readiness" },
    ],
  },
  {
    id: "nucleus",
    title: "Nucleus Codec",
    tagline: "Compress telemetry. Chain the compression.",
    desc: "Lossless telemetry compression for constrained DOE site links — 4–12× bandwidth reduction with a CRTA receipt that proves the compression ratio.",
    color: "#F59E0B",
    icon: "cpu",
    metrics: ["4–12× compression", "Lossless", "Receipt-proven ratio"],
    points: [
      "Nuclear telemetry streams compressed before leaving the sensor node — full fidelity over constrained field links without new infrastructure investment.",
      "The compression ratio is a receipt, not a vendor claim. SHA-256 chain proves the before/after byte counts — auditors verify the number, not trust it.",
      "PCM^RTOS runs the encoder inside a hard-deadline RTOS task. A missed deadline is a chain event — not a silent drop that corrupts downstream survey data.",
    ],
    piSteps: [
      "Install Nucleus codec on Pi at sensor node",
      "Codebook builds from site telemetry profile in < 2 min",
      "Compressed, receipted stream flows to hub over existing link",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/nucleus | bash",
    links: [
      { label: "PCM Testbed", href: "pcm-testbed" },
      { label: "RTOS SDK", href: "rtos-sdk" },
    ],
  },
  {
    id: "videocodec",
    title: "Video Codec",
    tagline: "Frame-receipted video. Any deployment tier.",
    desc: "Sovereign video encoding with per-frame CRTA receipts — field camera footage from nuclear sites delivered at 80%+ bandwidth savings, every frame attested.",
    color: "#3B82F6",
    icon: "film",
    metrics: ["≥ 80% BW saved", "Frame receipts", "RTOS deadline"],
    points: [
      "Nuclear site cameras produce high-bandwidth video over constrained OT links. GHVC-CR encodes at the Pi edge — residential-grade compression with RTOS hard deadline guarantees.",
      "Every frame has a CRTA receipt before it leaves the encoder. Any tampering with site footage is detectable from the chain — not from metadata that can be edited.",
      "Four tiers from the same codec: field Pi/edge, data center, residential hub, and orbital/laser FSO links — sovereign at every tier Brown Federal Services deploys into.",
    ],
    piSteps: [
      "Flash Pi with Nucleus Video image (GHVC-CR edition)",
      "Connect site camera — compression + receipts start immediately",
      "Attested video frames stream to hub at 80%+ BW reduction",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/video-codec | bash",
    links: [
      { label: "Video Codec Showcase", href: "video-codec-announcement" },
      { label: "PCM Testbed", href: "pcm-testbed" },
    ],
  },
];

// ── Icon map ──────────────────────────────────────────────────────────────────
const ICON_MAP = { zap: Zap, shield: ShieldCheck, radio: Radio, eye: BarChart3, cpu: Cpu, film: Film };

// ── Card ──────────────────────────────────────────────────────────────────────
function Card({ card, onClick }: { card: ShowcaseCard; onClick: () => void }) {
  const Icon = ICON_MAP[card.icon as keyof typeof ICON_MAP];
  return (
    <motion.button
      onClick={onClick}
      className="group relative text-left rounded-2xl border overflow-hidden transition-all hover:scale-[1.015] w-full"
      style={{ borderColor: `${card.color}28`, background: `${card.color}05` }}
      whileHover={{ boxShadow: `0 0 36px ${card.color}18` }}
    >
      <div className="absolute top-0 left-0 right-0 h-[2px]" style={{ background: card.color, opacity: 0.6 }} />
      <div className="p-6">
        <div className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
          style={{ background: `${card.color}14`, color: card.color }}>
          <Icon className="w-5 h-5" />
        </div>
        <div className="text-lg font-black mb-1 tracking-tight" style={{ color: card.color }}>
          {card.title}
        </div>
        <div className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground mb-3">
          {card.tagline}
        </div>
        <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4 line-clamp-2">
          {card.desc}
        </p>
        <div className="flex flex-wrap gap-1.5 mb-4">
          {card.metrics.map(m => (
            <span key={m} className="text-[10px] font-mono px-2 py-0.5 rounded-full border"
              style={{ color: card.color, borderColor: `${card.color}35`, background: `${card.color}08` }}>
              {m}
            </span>
          ))}
        </div>
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold"
          style={{ color: card.color }}>
          EXPLORE + PI DEPLOY
          <ChevronRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
        </div>
      </div>
    </motion.button>
  );
}

// ── Page ──────────────────────────────────────────────────────────────────────
export default function BrownAiFde() {
  const [activeCard, setActiveCard] = useState<ShowcaseCard | null>(null);

  return (
    <>
      <div className="min-h-screen bg-background text-foreground">

        {/* Breadcrumb */}
        <div className="border-b border-border bg-card/40 px-6 py-2.5">
          <div className="container mx-auto max-w-5xl flex items-center gap-2 text-xs font-mono text-muted-foreground">
            <a href={`${BASE}`} className="hover:text-foreground transition-colors">Home</a>
            <ChevronRight className="w-3 h-3" />
            <span className="text-foreground">Brown Federal Services × Guardian Posse</span>
          </div>
        </div>

        {/* Hero */}
        <section className="py-14 px-6 border-b border-border relative overflow-hidden">
          <motion.div aria-hidden
            className="absolute top-0 left-1/2 -translate-x-1/2 w-[44rem] h-56 bg-primary/6 blur-[140px] pointer-events-none"
            animate={{ opacity: [0.5, 1, 0.5] }}
            transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }} />

          <div className="container mx-auto max-w-5xl relative z-10">
            <div className="flex flex-wrap items-center gap-2 mb-5">
              <span className="text-xs font-mono uppercase tracking-widest text-cyan-400 border border-cyan-500/30 bg-cyan-500/10 rounded-full px-3 py-1">
                Partnership
              </span>
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
                DOE · NRC · Nuclear D&amp;D
              </span>
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground border border-border rounded-full px-3 py-1">
                AI Governer™ Certified
              </span>
            </div>

            <p className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-1">Guardian Posse™ ×</p>
            <h1 className="text-4xl md:text-5xl font-black mb-4 leading-tight">
              Brown Federal Services <span className="text-primary">AI</span>
            </h1>
            <p className="text-base text-muted-foreground max-w-2xl leading-relaxed mb-8">
              Serving Critical Infrastructure and Nuclear Customers — the verification layer that makes AI auditable in regulated industries. Every AI output receipted before it reaches a regulator.
            </p>

            <div className="flex flex-wrap gap-3">
              <a href="https://brownfederalservices.com" target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-2.5 bg-primary text-primary-foreground font-bold rounded-lg text-sm hover:bg-primary/90 transition-all uppercase tracking-wide">
                brownfederalservices.com <ExternalLink className="w-4 h-4" />
              </a>
              <a href={`${BASE}nuclear-telemetry`}
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-border bg-card text-foreground font-bold rounded-lg text-sm hover:bg-background transition-all uppercase tracking-wide">
                Live Nuclear Telemetry <ArrowUpRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>

        {/* Showcase grid */}
        <section className="max-w-5xl mx-auto px-6 py-14">
          <div className="mb-8">
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-2">
              Deployed Capabilities
            </div>
            <h2 className="text-2xl font-black mb-2">
              Six models. Every one runs on a Pi at a DOE site.
            </h2>
            <p className="text-sm text-muted-foreground max-w-xl">
              Click any card to see what it does and how to deploy it on-premises or air-gapped.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {CARDS.map(card => (
              <Card key={card.id} card={card} onClick={() => setActiveCard(card)} />
            ))}
          </div>
        </section>

        {/* CTA footer */}
        <section className="border-t border-border bg-card/30 py-12 px-6">
          <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-6">
            <div>
              <div className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-400 mb-1">Ready to deploy?</div>
              <p className="text-sm text-muted-foreground max-w-md">
                BFS brings the DOE relationships and project controls expertise. Guardian Posse brings the receipt chain. Together: every output arrives auditor-ready.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <a href="mailto:kojie@guardianposse.com?subject=BFS%20AI%20Services%20Partnership"
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-cyan-500/40 bg-cyan-500/5 text-cyan-300 font-bold rounded-lg text-sm hover:bg-cyan-500/10 transition-all">
                Discuss a partnership <ArrowUpRight className="w-4 h-4" />
              </a>
              <a href={`${BASE}on-prem-deploy`}
                className="inline-flex items-center gap-2 px-5 py-2.5 border border-border bg-background/60 rounded-lg font-bold text-sm text-foreground hover:border-primary/40 transition-all">
                Offline Installer <ChevronRight className="w-4 h-4" />
              </a>
            </div>
          </div>
        </section>
      </div>

      {/* Modal */}
      <AnimatePresence>
        {activeCard && (
          <DeploymentShowcaseModal card={activeCard} onClose={() => setActiveCard(null)} />
        )}
      </AnimatePresence>
    </>
  );
}
