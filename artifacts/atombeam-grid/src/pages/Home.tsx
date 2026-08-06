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
import { Ecosystem } from "@/components/Ecosystem";
import { PageMeta } from "@/components/PageMeta";
import DeploymentShowcaseModal, { type ShowcaseCard } from "@/components/DeploymentShowcaseModal";
import GpStackModal from "@/components/GpStackModal";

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
      if (!res.ok) throw new Error("Submission failed — please try emailing kojie@kojie.works directly.");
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
            <p className="text-[11px] text-muted-foreground text-center">Or email directly: <a href="mailto:kojie@kojie.works" className="text-primary hover:underline">kojie@kojie.works</a></p>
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
      "Findings stream to SpiderClaw hub with receipts attached",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/spiderclaw | bash",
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
  // ── SovereignPi Hardware Series (GP-#1847–#1853) ──────────────────────────
  {
    id: "fpe-harvest-pi",
    title: "FPE-HARVEST-Pi",
    tagline: "Field data. Chain-attested.",
    desc: "A purpose-built OT field harvest node with 40-pin GPIO, live sensor ingestion, and FPEH-CR receipts that chain every reading from wire to hub. GP-#1847.",
    color: "#F59E0B",
    icon: "zap",
    metrics: ["40-pin GPIO", "FPEH-CR receipts", "OT-native"],
    points: [
      "FPEH-CR anchors every sensor reading: timestamp, node ID, raw value, and chain hash — before any processing. No silent data mutations between field and hub.",
      "Forward Plan Engine integration: harvested telemetry feeds directly into FPE project schedules and earned-value snapshots without manual import.",
      "Drop-in HAT compatible — stack a GNSS HAT, LoRa modem, or industrial relay shield without breaking the chain integrity of the base node.",
    ],
    piSteps: [
      "Flash SovereignPi OS image with FPE-HARVEST profile",
      "Wire OT sensors to 40-pin GPIO — harvester auto-discovers inputs",
      "Receipted telemetry streams to FPE hub — live in under 3 minutes",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/fpe-harvest-pi | bash",
    links: [
      { label: "Forward Plan Engine", href: "/forward-plan-engine/", external: true },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
    ],
  },
  {
    id: "gphub-pi",
    title: "GP-HUB-Pi Pro",
    tagline: "Command. Aggregate. Govern.",
    desc: "The fleet-hub node: runs GP Relay, receipt aggregation, and the full chain-audit dashboard — all air-gap capable. GHUB-CR per-session sovereign receipts. GP-#1848.",
    color: "#3B82F6",
    icon: "radio",
    metrics: ["Fleet hub", "GHUB-CR chain", "Air-gap capable"],
    points: [
      "Aggregates receipts from all SovereignPi field nodes into a single tamper-evident chain. Every node's contribution is verifiable at the hub without re-querying the source.",
      "Runs GP Relay hub mode: encrypted Pi-to-Pi mesh, offline queue, SABR-CR hop receipts. The hub never loses chain state during network outages.",
      "GHUB-CR command receipts: every operator action — firmware push, config change, emergency stop — is a signed chain event with actor, timestamp, and effect committed before execution.",
    ],
    piSteps: [
      "Flash SovereignPi OS with GHUB-CR hub profile",
      "Register field nodes — hub discovers fleet automatically over mesh",
      "Chain dashboard live — all receipts aggregated in real time",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/gp-hub-pi | bash",
    links: [
      { label: "GP Relay Live", href: "gp-relay-live" },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
    ],
  },
  {
    id: "mint-pi",
    title: "MINT-Pi Industrial",
    tagline: "Sovereign mesh networking.",
    desc: "Industrial-grade MINT mesh overlay on a Pi — encrypted node-to-node routing, MNTX-CR topology receipts, and sub-10 ms OT-safe latency. GP-#1849.",
    color: "#10B981",
    icon: "cpu",
    metrics: ["MNTX-CR topology", "OT-safe latency", "Encrypted mesh"],
    points: [
      "MNTX-CR receipts anchor every topology change: node join, route update, node departure — all committed to chain before traffic resumes. No silent routing mutations.",
      "Sub-10 ms hop latency at industrial duty cycle — MINT's deterministic routing keeps OT control loops inside their timing budget even across a multi-hop mesh.",
      "Air-gap mesh: nodes form a self-healing network without infrastructure. Field connectivity survives loss of any single hop; receipts queue and flush automatically.",
    ],
    piSteps: [
      "Flash SovereignPi OS with MINT-Pi Industrial profile",
      "Power on — node discovers mesh peers and negotiates encrypted routes",
      "MNTX-CR topology receipts flow to hub; OT traffic routes in < 10 ms",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/mint-pi | bash",
    links: [
      { label: "MINT Networking", href: "mint-networking" },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
    ],
  },
  {
    id: "pentest-pi",
    title: "PenTest-Pi Elite",
    tagline: "Field pen testing. Chain-receipted.",
    desc: "Air-gapped pen testing on a Pi — SpiderClaw crawler, PTEX-CR finding receipts, and automated CMMC evidence export. No internet required. GP-#1850.",
    color: "#EF4444",
    icon: "eye",
    metrics: ["Air-gap pen test", "PTEX-CR findings", "CMMC evidence"],
    points: [
      "PTEX-CR receipts chain every finding: asset, vulnerability, severity, and discovery timestamp — before the report is generated. Findings are chain-provable, not just logged.",
      "SpiderClaw field agent runs on-device: OT/IT topology scan, live KEV matching against your asset inventory, and automated remediation ticket generation — no cloud call required.",
      "CMMC L2 evidence export is automatic at test completion: findings, remediation status, and receipt hashes packaged as a signed audit bundle.",
    ],
    piSteps: [
      "Flash SovereignPi OS with PenTest-Pi Elite profile",
      "Connect to OT/IT segment — SpiderClaw begins discovery immediately",
      "PTEX-CR receipts chain every finding; CMMC evidence exports on demand",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/pentest-pi | bash",
    links: [
      { label: "ZeroClaw Hub", href: "zeroclaw" },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
    ],
  },
  {
    id: "pcm-signal-pi",
    title: "PCM-SIGNAL-Pi",
    tagline: "Nucleus compression. RTOS telemetry.",
    desc: "Real-time telemetry compression via the full FAM-PCM4 stack — Nucleus codec + PCM^RTOS scheduler + PCMS-CR signal receipts — on a single Pi. GP-#1851.",
    color: "#8B5CF6",
    icon: "film",
    metrics: ["FAM-PCM4 stack", "PCMS-CR receipts", "Hard WCET"],
    points: [
      "PCMS-CR receipt wraps every encoded telemetry block: compression ratio, codebook version, encoder deadline met/missed, and chain hash — provable at the hub without re-encoding.",
      "PCM^RTOS enforces a hard WCET on every encode task. A missed deadline is a chain event, not a silent frame drop — the Pi never silently degrades under load.",
      "Nucleus codebook builds locally in under 2 minutes from your actual signal corpus. Compression ratio is a receipt, not a vendor spec — independently verifiable.",
    ],
    piSteps: [
      "Flash SovereignPi OS with PCM-SIGNAL profile (FAM-PCM4 edition)",
      "Run codebook calibration against your telemetry source — 2 min build",
      "PCMS-CR receipted compressed stream live — ratio verified on-device",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/pcm-signal-pi | bash",
    links: [
      { label: "Nucleus Testbed", href: "pcm-testbed" },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
    ],
  },
  {
    id: "postquantum-pi",
    title: "PostQuantum-Pi",
    tagline: "ML-KEM-768. Field-deployable.",
    desc: "CNSA 2.0 post-quantum key vault on a Pi — ML-KEM-768 key encapsulation + ML-DSA-65 signatures + PQPI-CR sealed receipts. No HSM required. GP-#1852.",
    color: "#A855F7",
    icon: "shield",
    metrics: ["ML-KEM-768", "ML-DSA-65 signs", "PQPI-CR chain"],
    points: [
      "PQPI-CR seals every key operation: encapsulation, decapsulation, signature, and verification — all committed to the chain before the key material is released to the caller.",
      "Air-gap key vault: private keys never leave the Pi. Remote attestation is a chain receipt, not a network call. Works in submarine, underground, and RF-denied environments.",
      "CNSA 2.0 compliant by construction — algorithm selection, key lifetimes, and rotation events are all chain-committed. Compliance is provable, not declared.",
    ],
    piSteps: [
      "Flash SovereignPi OS with PostQuantum-Pi profile",
      "Key vault initializes on first boot — PQPI-CR genesis receipt issued",
      "All crypto operations produce chain receipts; vault never exports private keys",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/postquantum-pi | bash",
    links: [
      { label: "Post-Quantum Enclave", href: "post-quantum-enclave" },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
    ],
  },
  {
    id: "cmmc-pi",
    title: "CMMC-Pi",
    tagline: "110 practices. Field-certified.",
    desc: "CMMC L2 compliance Pi — ARCS self-certification engine, CCPI-CR evidence chain, and automated audit-package export. No assessor on-site required for readiness. GP-#1853.",
    color: "#06B6D4",
    icon: "shield",
    metrics: ["110 practices", "CCPI-CR evidence", "ARCS certified"],
    points: [
      "ARCS self-certification engine runs all 110 CMMC L2 practices against the actual device configuration — not a checklist. Every pass and fail is a CCPI-CR chain receipt.",
      "Automated audit package: findings, evidence artifacts, and chain hashes export as a signed bundle ready for the C3PAO submission queue. Evidence assembly is zero-touch.",
      "Continuous compliance: CCPI-CR re-runs on any configuration change and diffs against the prior chain state. Drift is detectable within seconds, not at the next annual assessment.",
    ],
    piSteps: [
      "Flash SovereignPi OS with CMMC-Pi profile",
      "ARCS engine runs 110-practice self-assessment on first boot",
      "CCPI-CR evidence chain ready — audit package exports in one command",
    ],
    piCommand: "curl -fsSL install.gpcybersecurity.com/cmmc-pi | bash",
    links: [
      { label: "CMMC L2 Evidence Hub", href: "cmmc-evidence" },
      { label: "SovereignPi Series", href: "/forward-plan-engine/upgrades", external: true },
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
  const [contactOpen, setContactOpen] = useState(false);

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
              Sovereign capabilities.<br className="hidden sm:block" />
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
                  <button
                    onClick={() => setContactOpen(true)}
                    className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-primary-foreground rounded-lg font-bold text-sm hover:bg-primary/90 transition-all shadow-[0_0_24px_rgba(0,229,255,0.18)]">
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
