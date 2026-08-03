import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import { PcmCellGrid } from "@/components/branding/PcmCellGrid";
import DonateButton from "@/components/DonateButton";
import { useAuth } from "@/lib/authContext";
import { isAdminEmail } from "@workspace/admin-emails";
import LinacPsaModal from "@/components/LinacPsaModal";
import { PiGovernanceModal } from "@/components/PiGovernanceModal";
import { DroneSwarmModal } from "@/components/DroneSwarmModal";
import { DataCenterModal } from "@/components/DataCenterModal";
import { DataCenterMeshModal } from "@/components/DataCenterMeshModal";
import { PlatformPipeline } from "@/components/PlatformPipeline";
import { GovernanceFlowModal } from "@/components/GovernanceFlowModal";
import { PiEdgeAIModal } from "@/components/PiEdgeAIModal";
import { SecureLawInfraModal } from "@/components/SecureLawInfraModal";
import GpStackModal from "@/components/GpStackModal";
import {
  Atom, Calculator, Briefcase, Cog, ArrowRight, Shield,
  Sparkles, CheckCircle2, CalendarDays, Zap, Radiation, Radio, Scale, Video,
  ArrowUpRight, Lock, Bot, PenLine, Users, TrendingUp, Sigma, ChevronDown,
  ShieldCheck, FileKey2, Key, Layers, GitMerge, Cpu, Globe,
  X, KeyRound, Fingerprint, Network, CheckCheck, Activity, HardDrive, FileUp,
  GraduationCap, BookOpen, Server, ExternalLink, Database, BrainCircuit, Brain,
  Building2, WifiOff, Satellite, Navigation, Heart, Signal, TrendingDown,
  Download, Terminal, Copy, Check, ClipboardList, FileCheck2, Boxes,
  ChevronRight, ArrowLeftRight, Webhook, FileText, FlaskConical, Crosshair,
  Star, MonitorPlay, Map,
} from "lucide-react";

// ─── Animation presets ────────────────────────────────────────────────────────
const reveal = {
  initial: { opacity: 0, y: 24 },
  whileInView: { opacity: 1, y: 0 },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.55, ease: "easeOut" },
} as const;

function cardReveal(i: number) {
  return {
    initial: { opacity: 0, y: 30 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, margin: "-80px" },
    transition: { duration: 0.55, delay: (i % 3) * 0.08, ease: "easeOut" },
  } as const;
}

// ─── Scroll cue ───────────────────────────────────────────────────────────────
function ScrollCue() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const fn = () => setVisible(window.scrollY < 120);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);
  return (
    <a
      href="#next-section"
      className={`hidden md:flex fixed bottom-6 left-1/2 -translate-x-1/2 z-40 flex-col items-center gap-1 rounded-full border border-border bg-background/90 backdrop-blur-sm px-4 py-2 shadow-lg text-muted-foreground hover:text-primary hover:border-primary/50 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
    >
      <span className="text-[10px] font-mono uppercase tracking-widest">Scroll for platforms</span>
      <ChevronDown className="w-4 h-4 animate-bounce motion-reduce:animate-none" />
    </a>
  );
}

// ─── Calendly ─────────────────────────────────────────────────────────────────
const CALENDLY_URL = "https://calendly.com/guardianposse/30min";
function CalendlyInline() {
  useEffect(() => {
    const id = "calendly-widget-script";
    if (document.getElementById(id)) return;
    const s = document.createElement("script");
    s.id = id;
    s.src = "https://assets.calendly.com/assets/external/widget.js";
    s.async = true;
    document.body.appendChild(s);
  }, []);
  return (
    <div
      className="calendly-inline-widget w-full rounded-xl overflow-hidden border border-border/50 bg-background"
      data-url={`${CALENDLY_URL}?hide_gdpr_banner=1&background_color=0b0f14&text_color=e6edf3&primary_color=00c896`}
      style={{ minWidth: "320px", height: "700px" }}
    />
  );
}

// ─── AI Governance posture pillars ────────────────────────────────────────────
type Tone = "primary" | "gold" | "violet" | "emerald";
const TONE: Record<Tone, { ring: string; text: string; border: string }> = {
  primary: { ring: "bg-primary/10",          text: "text-primary",       border: "border-primary/30"       },
  gold:    { ring: "bg-[#FFB800]/10",          text: "text-[#FFB800]",     border: "border-[#FFB800]/35"     },
  violet:  { ring: "bg-violet-400/10",        text: "text-violet-300",    border: "border-violet-300/40"    },
  emerald: { ring: "bg-emerald-400/10",       text: "text-emerald-400",   border: "border-emerald-400/30"   },
};

type Pillar = {
  n: string;
  title: string;
  body: string;
  tone: Tone;
  icon: typeof Shield;
  tags: string[];
};

const PILLARS: Pillar[] = [
  {
    n: "01",
    title: "Every claim re-derived",
    body: "No single-model answer ever leaves the system unverified. Every AI inference is submitted to 4+ independent models across different vendors, training corpora, and hardware. Numerical gates — coefficient of variation (CV ≤ 1.0%), Modified Z-score (|Mᵢ| > 3.5), and Fleiss' κ (≥ 0.75) — must all pass before an answer is emitted.",
    tone: "primary",
    icon: GitMerge,
    tags: ["4× agent consensus", "CV · Z-score · Fleiss κ", "No silent fallback"],
  },
  {
    n: "02",
    title: "Chain of custody on every run",
    body: "Every verified output carries a sha256-chained cryptographic receipt — from sanitized prompt construction through agent votes through verified output. Tamper-evident, persisted to durable storage, surfaced as a live audit chain. The receipt is the proof, not a claim about the proof.",
    tone: "gold",
    icon: FileKey2,
    tags: ["sha256 receipt chain", "FAM-AG governance", "Audit trail"],
  },
  {
    n: "03",
    title: "Compliance-native, not compliance-bolted",
    body: "Every gate maps to a named regulatory citation: NIST AI RMF MEASURE 2.5, EU AI Act Article 9, CMMC L2, 10 CFR 73.54. The governance layer is the architecture — not a checkbox report added at the end. 900+ patent-pending inventions (GP-#1–#894) cover the full governance stack from codec to cross-domain sovereignty — the largest IP position in critical infrastructure AI governance.",
    tone: "violet",
    icon: Layers,
    tags: ["NIST AI RMF", "EU AI Act · CMMC L2", "900+ patents pending"],
  },
  {
    n: "04",
    title: "Operational domain sovereignty",
    body: "The VeriGate governance root extends across four critical operational domains — Drone/UAS, Maritime, VR/Synthetic, and ISR Intelligence — unified under a single cross-domain sovereignty certificate (FAM-XD). One annual GCERT-CR aggregates all four domain compliance receipts into a single auditable artifact.",
    tone: "primary",
    icon: ShieldCheck,
    tags: ["FAM-XD cross-domain root", "Drone · Maritime · ISR · VR", "GCERT-CR annual cert"],
  },
];

// ─── Core products ────────────────────────────────────────────────────────────
type Product = {
  title: string;
  tagline: string;
  description: string;
  href: string;
  links?: Array<{ label: string; href: string }>;
  icon: typeof Atom;
  tone: Tone;
  badge?: string;
  bullets: string[];
};

const CORE_PRODUCTS: Product[] = [
  {
    title: "Cybersecurity Document Audit",
    tagline: "AI threat detection · Nucleus receipt · gpcybersecurity.com relay",
    description:
      "Upload any cybersecurity document — policy, audit finding, incident report, or baseline config. Local AI classifies threats, maps compliance gaps (IEC 62443 · NIST 800-82 · 10 CFR 73.54), flags AI-authored content, and seals a tamper-evident Nucleus chain receipt before forwarding to gpcybersecurity.com.",
    href: "/cyber-doc-upload",
    icon: ShieldCheck,
    tone: "emerald",
    badge: "New",
    bullets: ["IEC 62443 / NIST 800-82", "AI authorship detection", "Nucleus CDOC-CR receipt"],
  },
  {
    title: "Guardian QS",
    tagline: "MARSSIM Final Status Survey platform",
    description:
      "Purpose-built nuclear decommissioning project management — 4-agent AI consensus, DCGL tracking, photo documentation, EVM, Monte Carlo risk, and NRC-ready FSS reports. Every calculation sealed with a cryptographic receipt.",
    href: "/dashboard",
    icon: Atom,
    tone: "primary",
    bullets: ["4-agent consensus", "Crypto-signed audit", "NRC-ready FSS"],
  },
  {
    title: "Kojie Tools",
    tagline: "263 free engineering calculators",
    description:
      "Nuclear D&D (DCGL, MARSSIM WRS, ALARA), electrical (arc flash IEEE 1584, NEC), piping (ASME B31.3), structural, HVAC, project controls (EVM), and ICS cybersecurity. No account required.",
    href: "/kojie-tools/",
    icon: Calculator,
    tone: "primary",
    badge: "Free",
    bullets: ["263 calculators", "178 standards indexed", "No sign-up"],
  },
  {
    title: "AutoSpec",
    tagline: "Automation engineering calculators",
    description:
      "SIL/PFD, LOPA, hazardous area classification, PSM/RMP, VFD sizing, alarm rationalization (ISA-18.2), robot safety distance, and PID tuning — for process and discrete automation engineers.",
    href: "/kojie-tools/",
    icon: Cog,
    tone: "gold",
    badge: "Free",
    bullets: ["ISA-61511 SIL", "IEC 62443", "NEC 505 / IEC 60079"],
  },
  {
    title: "Verified Legal AI",
    tagline: "Chain of custody for legal reasoning",
    description:
      "Every citation independently re-derived. A multi-agent verification gate catches hallucinated cites, flags overruled law, and red-teams the reasoning — the same receipt-chained discipline applied to legal work.",
    href: "/verified-legal-ai/",
    icon: Scale,
    tone: "emerald",
    badge: "New",
    bullets: ["Citation verification", "Good-law check", "Provenance & confidence"],
  },
  {
    title: "GP Nuclear Cybersecurity",
    tagline: "Plant digital asset protection",
    description:
      "Nuclear-sector cybersecurity for operators, EPCs, and DOE contractors — critical-digital-asset inventories, supply-chain assurance, and program documentation aligned to 10 CFR 73.54, NEI 08-09, and NRC RG 5.71.",
    href: "https://gpcybersecurity.com",
    icon: Radiation,
    tone: "gold",
    badge: "Sibling",
    bullets: ["10 CFR 73.54", "NEI 08-09", "NRC RG 5.71"],
  },
  {
    title: "GPNuclear^RTOS",
    tagline: "Kernel-speed receipts for nuclear sensor infrastructure",
    description:
      "Extends PCM^RTOS governance into nuclear sensor and safety-system infrastructure. Five receipt chains (NRAD/NDOSE/NFSS/NALR/NSCM) stamp every radiation reading, dose event, MARSSIM measurement, and SIS alert with a cryptographic receipt at RTOS interrupt priority — before any software can alter it. Feeds directly into Guardian QS ALARA, FSSR, and 10 CFR 73.54 workflows.",
    href: "/guardianposse-grid/gpnuclear-rtos",
    icon: Cpu,
    tone: "primary",
    badge: "New",
    bullets: ["5 nuclear receipt chains", "MARSSIM + ALARA + FSSR", "NRC re-derivable"],
  },
  {
    title: "Guardian Posse VeriGate",
    tagline: "Nucleus Codec · 900+ patents · Operational domain governance",
    description:
      "Nucleus governance layer — 900+ patent-pending inventions spanning AI governance, 12-agent hive mind, full chain audit, and four operational domains: Drone/UAS, Maritime, VR/Synthetic, and ISR Intelligence. Cross-domain sovereignty root (FAM-XD) aggregates all four. PCM-I–XII live SHA-384 governance chains.",
    href: "/guardianposse-grid/",
    icon: Radio,
    tone: "primary",
    badge: "Sibling",
    bullets: ["900+ patents pending", "4-domain sovereignty", "PCM-I–XII + VeriGate"],
  },
  {
    title: "LINAC · Video · VR Governance",
    tagline: "Receipted beam pulses, video frames, and synthetic environments",
    description:
      "The only governance framework that cryptographically chains every LINAC beam pulse before it reaches a patient, every compressed video frame before it leaves the codec, and every VR synthetic event before an operator acts on it. BPG-CR, FAM-VC, and FAM-VRD — three chains no other platform has.",
    href: "/kojie-tools/linac-governance",
    links: [
      { label: "LINAC Governance Hub", href: "/kojie-tools/linac-governance" },
      { label: "Video Codec Governance", href: "/guardianposse-grid/nucleus-video-codec" },
    ],
    icon: Video,
    tone: "gold",
    badge: "Exclusive",
    bullets: ["BPG-CR beam receipts", "FAM-VC video codec", "FAM-VRD VR domain"],
  },
];

// ─── GP Platforms ─────────────────────────────────────────────────────────────
const GP_PLATFORMS: Product[] = [
  {
    title: "GPWriter",
    tagline: "AI writing assistant",
    description:
      "AI writing assistant for drafting, editing, and refining copy — from long-form documents to short marketing and outreach text. Built on the same verified-AI backbone.",
    href: "https://gpwriter.com",
    icon: PenLine,
    tone: "violet",
    badge: "Platform",
    bullets: ["Drafting & editing", "Tone control", "Long-form support"],
  },
  {
    title: "AuthentiAAD",
    tagline: "Identity & access assurance",
    description:
      "Identity and access management with a governance-first posture — authentication, authorization, and audit trails built for regulated-industry compliance requirements.",
    href: "https://authentiaad.com",
    icon: Lock,
    tone: "primary",
    badge: "Platform",
    bullets: ["Identity governance", "Access assurance", "Audit-native"],
  },
  {
    title: "Kojie Talent Scout",
    tagline: "AI sourcing for engineering recruiting",
    description:
      "Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus a feedback-driven AI scout for nuclear, engineering, and ICS-cybersecurity hiring.",
    href: "/talent-scout/",
    icon: Briefcase,
    tone: "primary",
    badge: "Platform",
    bullets: ["5 board APIs", "Apollo + Hunter", "AI scout agents"],
  },
  {
    title: "Discover New Leads",
    tagline: "CRM & lead generation",
    description:
      "CRM and lead-generation for finding, organizing, and tracking prospects through the sales pipeline. A Guardian Posse™ platform product.",
    href: "https://discovernewleads.com",
    icon: Users,
    tone: "gold",
    badge: "Platform",
    bullets: ["Lead sourcing", "Pipeline tracking", "Contact management"],
  },
  {
    title: "Velocity Capital Growth",
    tagline: "Stock & crypto trading tools",
    description:
      "Trading tools for stocks and crypto — market tracking and trade workflows for active investors.",
    href: "https://velocitycapitalgrowth.com",
    icon: TrendingUp,
    tone: "gold",
    badge: "Platform",
    bullets: ["Stocks & crypto", "Market tracking", "Trade workflows"],
  },
  {
    title: "sovereign144",
    tagline: "The verification math engine",
    description:
      "The math layer behind every Guardian Posse™ verified-AI product. CV · Modified Z · Fleiss κ · sha256-chained receipts — the Truth Algorithm that produces each run's verification hash.",
    href: "https://sovereign144.com",
    icon: Sigma,
    tone: "violet",
    badge: "Engine",
    bullets: ["CV · Z-score · Fleiss κ", "sha256-chained receipts", "Multi-agent consensus"],
  },
  {
    title: "BartrBarn",
    tagline: "Governed peer-to-peer trade-up marketplace",
    description:
      "Trade what you have for what you need — a receipt-governed barter marketplace where every offer is sealed and every completed trade is provably fair. Built and owned by Guardian Posse, LLC. Canonical domain: bartrbarn.com.",
    href: "https://bartrbarn.com",
    icon: ArrowLeftRight,
    tone: "emerald",
    badge: "Platform",
    bullets: ["Peer trade-up chain", "Receipt-governed offers", "bartrbarn.com"],
  },
];

// ─── Product card ─────────────────────────────────────────────────────────────
function ProductCard({ p, i }: { p: Product; i: number }) {
  const t = TONE[p.tone];
  const Icon = p.icon;

  const body = (
    <>
      {p.badge && (
        <span className="absolute top-4 right-4 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-foreground/5 border border-border">
          {p.badge}
        </span>
      )}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div className={`rounded-2xl ${t.ring} ${t.text} p-4`}>
          <Icon className="h-9 w-9" />
        </div>
        <span className="font-display text-5xl font-bold text-muted-foreground/45 leading-none">
          {String(i + 1).padStart(2, "0")}
        </span>
      </div>
      <h3 className="text-2xl font-display font-bold text-foreground mb-1">{p.title}</h3>
      <p className={`text-sm font-medium ${t.text} mb-4`}>{p.tagline}</p>
      <p className="text-base text-foreground/75 leading-relaxed flex-1">{p.description}</p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {p.bullets.map((b) => (
          <li key={b} className="text-xs px-2.5 py-1.5 rounded-md bg-foreground/5 text-foreground/65 border border-border/50">
            {b}
          </li>
        ))}
      </ul>
    </>
  );

  if (p.links) {
    return (
      <motion.div
        {...cardReveal(i)}
        className="glass-panel relative rounded-xl border border-border p-9 flex flex-col transition-shadow hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)]"
        data-testid={`hub-product-${p.title.toLowerCase().replace(/\s+/g, "-")}`}
      >
        {body}
        <div className="mt-6 flex flex-wrap gap-3">
          {p.links.map(l => (
            <a
              key={l.href}
              href={l.href}
              className={`inline-flex items-center gap-1.5 text-sm font-medium ${t.text} hover:opacity-80 transition-opacity`}
            >
              {l.label}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </a>
          ))}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.a
      {...cardReveal(i)}
      href={p.href}
      className="glass-panel group relative rounded-xl border border-border p-9 flex flex-col transition-shadow hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)] hover:-translate-y-0.5"
      data-testid={`hub-product-${p.title.toLowerCase().replace(/\s+/g, "-")}`}
    >
      {body}
      <div className={`mt-6 inline-flex items-center gap-1.5 text-sm font-medium ${t.text} group-hover:opacity-80 transition-opacity`}>
        Open
        <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
      </div>
    </motion.a>
  );
}

// ─── Governance pillar card ───────────────────────────────────────────────────
function PillarCard({ p, i }: { p: Pillar; i: number }) {
  const t = TONE[p.tone];
  const Icon = p.icon;
  return (
    <motion.div
      {...cardReveal(i)}
      className="glass-panel rounded-xl border border-border p-7 flex flex-col hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)] transition-shadow"
    >
      <div className="flex items-start justify-between gap-4 mb-5">
        <div className={`rounded-2xl ${t.ring} ${t.text} p-3`}>
          <Icon className="h-7 w-7" />
        </div>
        <span className="font-display text-5xl font-bold text-muted-foreground/45 leading-none">
          {p.n}
        </span>
      </div>
      <h3 className="text-xl font-display font-bold text-foreground mb-3">{p.title}</h3>
      <p className="text-sm text-foreground/75 leading-relaxed flex-1">{p.body}</p>
      <ul className="mt-5 flex flex-wrap gap-2">
        {p.tags.map((tag) => (
          <li key={tag} className={`text-xs px-2 py-1 rounded-md border ${t.border} ${t.text} bg-foreground/5`}>
            {tag}
          </li>
        ))}
      </ul>
    </motion.div>
  );
}

// ─── SpiderClaw PQC chain data ──────────────────────────────────────────────────
const ZC_CHAINS = [
  { id: "C2P-CR", name: "Command & Control Provenance", gp: "#138", color: "#00E5FF" },
  { id: "ZCR-SR", name: "SpiderClaw Receipt",             gp: "#139", color: "#00E5FF" },
  { id: "TIA-CR", name: "Threat Intelligence Attestation", gp: "#140", color: "#F2A900" },
  { id: "RoE-BR", name: "Rules of Engagement Binding",  gp: "#141", color: "#F2A900" },
  { id: "ZTA-SR", name: "Zero Trust Architecture",      gp: "#142", color: "#00C8A0" },
  { id: "GPC-CR", name: "Guardian Posse Compliance",    gp: "#143", color: "#00C8A0" },
];

const ECOSYSTEM_COVERAGE_STATIC = [
  { id: "guardian-qs",       name: "Guardian QS",       verticals: "Nuclear · Defense · Grid",      href: "/dashboard" },
  { id: "kojie-tools",       name: "Kojie Tools",       verticals: "Nuclear · Defense · Drone",     href: "/kojie-tools/" },
  { id: "verified-legal-ai", name: "Verified Legal AI", verticals: "Legal · Talent Scout",          href: "/verified-legal-ai/" },
  { id: "verigate",          name: "VeriGate",          verticals: "Cross-domain sovereignty",      href: "/guardianposse-grid/" },
  { id: "bartrbarn",         name: "BartrBarn",         verticals: "Consumer · Trade · Commerce",   href: "https://bartrbarn.com" },
];

interface PlatformScore {
  id: string; label: string; href: string; score: number;
  missing: { key: string; label: string; vertical: string }[];
}

const PQC_INDICATORS = [
  { label: "CRYSTALS-Kyber",     desc: "Key encapsulation · NIST PQC finalist",  status: "ready" },
  { label: "CRYSTALS-Dilithium", desc: "Digital signatures · FIPS 204 draft",    status: "ready" },
  { label: "HACR SHA-384",       desc: "Hash-agile CRTA · PCM-XL · CNSA 2.0",    status: "active" },
];

// ─── Launch AI Governer Modal ─────────────────────────────────────────────────
function LaunchAiGovernerModal({ open, onClose, platformScores }: { open: boolean; onClose: () => void; platformScores: PlatformScore[] }) {
  useEffect(() => {
    if (!open) return;
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Launch AI Governer"
    >
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-background/80 backdrop-blur-md"
        onClick={onClose}
      />

      {/* Panel */}
      <motion.div
        initial={{ opacity: 0, y: 24, scale: 0.97 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.98 }}
        transition={{ duration: 0.28, ease: "easeOut" }}
        className="relative z-10 w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-emerald-400/20 bg-[#03101e] shadow-[0_40px_120px_-20px_rgba(0,200,160,0.25)]"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 px-7 pt-7 pb-5 border-b border-border/40">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
              <span className="text-[10px] font-mono uppercase tracking-[0.25em] text-emerald-400">
                AI Governer™ · v1.0 · SpiderClaw-Verified
              </span>
            </div>
            <h2 className="text-2xl font-display font-bold text-foreground leading-tight">
              Launch AI Governer
            </h2>
            <p className="text-sm text-foreground/65 mt-1">
              Compliance gate · Post-quantum ready · Guardian Posse™ ecosystem
            </p>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 rounded-lg border border-border/50 p-2 text-foreground/50 hover:text-foreground hover:border-border transition-all"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="px-7 py-6 space-y-7">

          {/* SpiderClaw chain status */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Activity className="h-4 w-4 text-emerald-400" />
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-emerald-400">
                SpiderClaw™ Compliance Gate · 6 Active Chains
              </span>
            </div>
            <div className="rounded-xl border border-border/40 bg-white/2 divide-y divide-border/30 overflow-hidden">
              {ZC_CHAINS.map((c) => (
                <div key={c.id} className="flex items-center gap-3 px-4 py-3">
                  <span
                    className="h-2 w-2 shrink-0 rounded-full"
                    style={{ background: c.color, boxShadow: `0 0 6px ${c.color}` }}
                  />
                  <code className="text-[11px] font-mono font-bold w-16 shrink-0" style={{ color: c.color }}>
                    {c.id}
                  </code>
                  <span className="text-sm text-foreground/80 flex-1">{c.name}</span>
                  <span className="text-[10px] font-mono text-foreground/40">GP-{c.gp}</span>
                  <span className="text-[10px] font-mono font-bold text-emerald-400 border border-emerald-400/30 bg-emerald-400/5 px-2 py-0.5 rounded-full">
                    ACTIVE
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* PQC status */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Fingerprint className="h-4 w-4 text-yellow-300" />
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-yellow-300">
                Post-Quantum Cryptography Status
              </span>
            </div>
            <div className="grid grid-cols-3 gap-3">
              {PQC_INDICATORS.map((q) => (
                <div
                  key={q.label}
                  className="rounded-xl border border-yellow-400/20 bg-yellow-400/5 p-4 text-center"
                >
                  <div className="text-xs font-mono font-bold text-yellow-300 mb-1">{q.label}</div>
                  <div className="text-[10px] text-foreground/60 leading-snug">{q.desc}</div>
                  <div className="mt-2 inline-flex items-center gap-1 text-[9px] font-mono font-bold text-yellow-300 border border-yellow-400/30 bg-yellow-400/8 px-2 py-0.5 rounded-full uppercase">
                    <CheckCheck className="h-2.5 w-2.5" />
                    {q.status}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Ecosystem coverage */}
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Network className="h-4 w-4 text-primary" />
              <span className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary">
                Ecosystem Coverage · Train toward 100%
              </span>
            </div>
            <div className="space-y-3">
              {ECOSYSTEM_COVERAGE_STATIC.map((e) => {
                const live = platformScores.find(p => p.id === e.id);
                const pct  = live?.score ?? 0;
                const missing = live?.missing ?? [];
                return (
                  <a
                    key={e.name}
                    href={e.href}
                    className="group flex items-center gap-4 rounded-xl border border-border/40 bg-white/2 px-4 py-3 hover:border-primary/30 hover:bg-primary/5 transition-all"
                  >
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 mb-1">
                        <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                          {e.name}
                        </span>
                        <span className="text-[10px] font-mono text-foreground/40">{e.verticals}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-1.5 rounded-full bg-border/50 overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{
                              width: `${pct}%`,
                              background: pct >= 90 ? "#00C8A0" : pct >= 75 ? "#00E5FF" : "#F2A900",
                            }}
                          />
                        </div>
                        <span className="text-xs font-mono font-bold text-foreground/60 w-9 text-right">
                          {pct > 0 ? `${pct}%` : "—"}
                        </span>
                      </div>
                      {missing.length > 0 && (
                        <p className="mt-1 text-[10px] font-mono text-amber-400/70 leading-snug truncate">
                          needs: {missing.map(m => m.label).join(" · ")}
                        </p>
                      )}
                      {pct === 100 && (
                        <p className="mt-1 text-[10px] font-mono text-emerald-400/80">
                          ✓ fully trained
                        </p>
                      )}
                    </div>
                    <ArrowRight className="h-4 w-4 text-foreground/30 group-hover:text-primary group-hover:translate-x-0.5 transition-all" />
                  </a>
                );
              })}
            </div>
          </section>

          {/* Launch CTA */}
          <section className="pt-2">
            <a
              href="/zeroclaw-compliance"
              className="flex w-full items-center justify-center gap-3 rounded-xl px-6 py-4 text-base font-bold text-[#07192c] transition-all hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0"
              style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
            >
              <KeyRound className="h-5 w-5" />
              Sign In to Launch AI Governer v1.0
              <ArrowRight className="h-5 w-5" />
            </a>
            <p className="mt-3 text-center text-[11px] text-foreground/40 font-mono">
              Clerk-authenticated · SpiderClaw receipt issued on login · PQC-bound session
            </p>
          </section>

        </div>
      </motion.div>
    </div>
  );
}

// ─── 7 Competitive Advantages ─────────────────────────────────────────────────
const COMPETITIVE_ADVANTAGES = [
  {
    n: "01", fam: "FAM-CA", title: "Continuous ATO",
    sub: "Authorization that never expires",
    desc: "Replace point-in-time ATO windows with a continuously-receipted posture. Every control re-derives evidence on each run — no annual recertification sprint.",
    href: "/guardianposse-grid/continuous-ato",
    tag: "text-emerald-400 border-emerald-400/30 bg-emerald-400/5",
    textColor: "text-emerald-400",
  },
  {
    n: "02", fam: "FAM-FP", title: "Federal ATO Package",
    sub: "502 documents → 4 hashes",
    desc: "Generate a complete FedRAMP/DoD ATO evidence package from chain receipts. 502 pages of documentation compressed into a verifiable hash bundle.",
    href: "/guardianposse-grid/fed-ato-package",
    tag: "text-violet-400 border-violet-400/30 bg-violet-400/5",
    textColor: "text-violet-400",
  },
  {
    n: "03", fam: "FAM-RI", title: "ATO ROI Calculator",
    sub: "Model your compliance cost",
    desc: "Live calculator: model your manual compliance burden vs chain-native evidence. Typical federal programs estimate $435K+ in annual savings.",
    href: "/guardianposse-grid/ato-roi-calculator",
    tag: "text-primary border-primary/30 bg-primary/5",
    textColor: "text-primary",
  },
  {
    n: "04", fam: "FAM-CI", title: "Cyber Insurance Evidence",
    sub: "ACORD 800 → chain receipts",
    desc: "Map every ACORD 800 coverage question to a cryptographic chain receipt. Demonstrate continuous posture to underwriters — not self-attestation.",
    href: "/guardianposse-grid/cyber-insurance",
    tag: "text-rose-400 border-rose-400/30 bg-rose-400/5",
    textColor: "text-rose-400",
  },
  {
    n: "05", fam: "FAM-C3", title: "CMMC C3PAO Ready",
    sub: "110 practices pre-packaged",
    desc: "All 110 CMMC L2 practices mapped to receipt evidence before the assessor arrives. Cut assessment prep from 14–21 weeks to under 1 week.",
    href: "/guardianposse-grid/cmmc-c3pao",
    tag: "text-violet-400 border-violet-400/30 bg-violet-400/5",
    textColor: "text-violet-400",
  },
  {
    n: "06", fam: "FAM-IP", title: "ITAR Provenance",
    sub: "DDTC-auditable custody chain",
    desc: "Cryptographic chain of custody from design to export for every ITAR-controlled technical data artifact. IP-XF-CR receipts generated on demand.",
    href: "/guardianposse-grid/itar-provenance",
    tag: "text-yellow-400 border-yellow-400/30 bg-yellow-400/5",
    textColor: "text-yellow-400",
  },
  {
    n: "07", fam: "100+ FAM", title: "The IP Moat",
    sub: "900+ inventions · 100+ families",
    desc: "900+ patent-pending inventions across 100+ governance families. Twelve AI agents operating as a synchronized hive mind — the broadest IP position in critical infrastructure AI governance. Impossible to build around.",
    href: "/guardianposse-grid/patent-wall",
    tag: "text-indigo-400 border-indigo-400/30 bg-indigo-400/5",
    textColor: "text-indigo-400",
  },
  {
    n: "08", fam: "CDOC-CR", title: "CyberDoc Upload",
    sub: "AI threat detection · Nucleus receipt",
    desc: "Upload any cybersecurity document — policy, audit finding, incident report, or baseline config. Local AI maps compliance gaps (IEC 62443 · NIST 800-82), flags AI authorship, and seals a tamper-evident Nucleus chain receipt.",
    href: "/cyber-doc-upload",
    tag: "text-emerald-400 border-emerald-400/30 bg-emerald-400/5",
    textColor: "text-emerald-400",
  },
] as const;

// ─── Everything we build ───────────────────────────────────────────────────────
interface AllPlatform {
  title: string; tagline: string; desc: string; href: string;
  badge?: string; bullets: string[]; Icon: typeof Shield;
  iconBg: string; iconColor: string;
}
const ALL_PLATFORMS: AllPlatform[] = [
  {
    title: "Nucleus RTOS Platform",
    tagline: "VeriGate · Nucleus Codec · PCM^RTOS",
    desc: "The core governance platform. VeriGate cryptographic verification, Nucleus codec ultra-compact compression, and PCM^RTOS real-time receipt stamping — unified under a single cross-domain root.",
    href: "/guardianposse-grid/",
    badge: "Core",
    bullets: ["900+ inventions", "100+ FAM families", "Cross-domain sovereignty"],
    Icon: Cpu,
    iconBg: "bg-primary/10",
    iconColor: "text-primary",
  },
  {
    title: "PCM⁴ Professional Cognitive Machine Stack",
    tagline: "Pulse Control Memory · Phase Control Modulation · PCM Codec · Cognitive AI",
    desc: "Four engineering disciplines share the acronym PCM across a century of science. GP unifies them into a single Pi-deployed sovereignty kernel: RTOS-timed memory, phase-modulated sensor bridge, PCM^RTOS codec encryption, and WCET-bounded domain AI — receipted end-to-end. FAM-PCM4 GP-#1733–#1742.",
    href: "/pcm4-stack",
    badge: "PCM⁴ · Pi",
    bullets: ["Four-convergence sovereignty kernel", "All-vertical cognitive agents", "PCM⁴ white-label Pi pack"],
    Icon: Brain,
    iconBg: "bg-violet-400/10",
    iconColor: "text-violet-400",
  },
  {
    title: "GP_RTOS AI Sovereignty Stack",
    tagline: "AI Governance · AI Encryption · AI at Hardware Speed",
    desc: "Knits GP_RTOS + Merkle Root + PCM^RTOS + Site Composer into one white-label deliverable. Every AI inference is WCET-bounded, PCM-encrypted, and Merkle-anchored to a VeriGate CRTA — before any OS layer can alter the result. FAM-GAHS GP-#1723–#1732.",
    href: "/gp-rtos-ai",
    badge: "AI · RTOS",
    bullets: ["GP_RTOS WCET-bounded inference", "PCM codec weight encryption", "White-label SACP-CR export"],
    Icon: Zap,
    iconBg: "bg-yellow-300/10",
    iconColor: "text-yellow-300",
  },
  {
    title: "Guardian QS",
    tagline: "Compliance & governance operations",
    desc: "The operations layer. CMMC evidence tracking, SpiderClaw posture, incident response, LINAC beam governance, audit chain, and 40+ admin tools for regulated-industry operators.",
    href: "/dashboard",
    badge: "Ops",
    bullets: ["CMMC L2 evidence", "SpiderClaw PQC", "LINAC beam receipts"],
    Icon: Shield,
    iconBg: "bg-emerald-400/10",
    iconColor: "text-emerald-400",
  },
  {
    title: "SpiderClaw™",
    tagline: "Post-quantum zero trust cybersecurity",
    desc: "6-chain PQC cybersecurity governance: command provenance, threat intelligence attestation, rules of engagement binding, zero-trust architecture receipts. GP-#138–#143.",
    href: "/guardianposse-grid/zeroclaw",
    badge: "Security",
    bullets: ["ML-DSA-65 (FIPS 204)", "6 chain receipts", "Rules of Engagement"],
    Icon: Lock,
    iconBg: "bg-red-400/10",
    iconColor: "text-red-400",
  },
  {
    title: "SpiderClaw™ Agent",
    tagline: "Automated deployment governance agent",
    desc: "Local agent governing software rollout, access watching, web vitals, and code generation — all chain-receipted. FAM-SW GP-#560–#563.",
    href: "/guardianposse-grid/spiderclaw",
    badge: "Agent",
    bullets: ["Deploy governance", "Access watchers", "Code gen receipts"],
    Icon: Bot,
    iconBg: "bg-orange-400/10",
    iconColor: "text-orange-400",
  },
  {
    title: "AIGoverner™ RTOS",
    tagline: "Safety-critical AI at hardware speed",
    desc: "QuadRadisic Governer stamps cryptographic receipts on every AI decision at hardware speed inside the real-time OS. Maritime, FIPS Boundary, and Safety extensions. FAM-QD/QS/QM/FB.",
    href: "/guardianposse-grid/aigoverner-rtos",
    badge: "Safety",
    bullets: ["FIPS 140-3 boundary", "Maritime NMEA/VDR", "FAM-QD quadradisic"],
    Icon: Activity,
    iconBg: "bg-cyan-400/10",
    iconColor: "text-cyan-400",
  },
  {
    title: "Verified Legal AI",
    tagline: "Chain-native legal analysis with receipts",
    desc: "Every legal output verified by 4+ independent models, sealed by a sha256 receipt chain, mapped to ABA and EU AI Act citations. Offline verifier bundle included.",
    href: "/verified-legal-ai/",
    badge: "Legal",
    bullets: ["4-model consensus", "ABA compliance", "Offline verifier"],
    Icon: Scale,
    iconBg: "bg-violet-400/10",
    iconColor: "text-violet-400",
  },
  {
    title: "AutoSpec Calculators",
    tagline: "Free automation engineering calculators",
    desc: "Loop tuning, ISA-5 tag validation, wire sizing, 4-20 mA scaling, alarm management, and more. Calculators for automation and control engineers.",
    href: "/kojie-tools/",
    badge: "Free",
    bullets: ["ISA-5 · ISA-18.2", "Loop tuning", "Wire sizing"],
    Icon: Calculator,
    iconBg: "bg-yellow-400/10",
    iconColor: "text-yellow-400",
  },
  {
    title: "Kojie Nuclear Tools",
    tagline: "263 free engineering calculators",
    desc: "The largest free library of nuclear decommissioning, ICS-cybersecurity, and defense engineering calculators — from radiation dose to drone GPS coverage to LINAC beam pulses.",
    href: "/kojie-tools/",
    badge: "Free",
    bullets: ["263 calculators", "Nuclear · Drone · ICS", "LINAC governance"],
    Icon: Radiation,
    iconBg: "bg-green-400/10",
    iconColor: "text-green-400",
  },
  {
    title: "Talent Scout",
    tagline: "AI engineering recruiting",
    desc: "Job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus AI scout agents for nuclear, ICS-cybersecurity, and engineering disciplines.",
    href: "/talent-scout/",
    badge: "Platform",
    bullets: ["5 board APIs", "AI scout agents", "Compliance disciplines"],
    Icon: Briefcase,
    iconBg: "bg-blue-400/10",
    iconColor: "text-blue-400",
  },
  {
    title: "Laser / Photonics Chain",
    tagline: "Free-space optical governance",
    desc: "Cryptographic governance for free-space optical communications: photon event receipts, constellation tracking, QKD binding, and channel integrity verification. FAM-PH GP-#509–#515.",
    href: "/guardianposse-grid/laser-photonics",
    badge: "New",
    bullets: ["QKD binding", "Photon event receipts", "FAM-PH · 7 inventions"],
    Icon: Radio,
    iconBg: "bg-indigo-400/10",
    iconColor: "text-indigo-400",
  },
  {
    title: "Watchdog Governance Oracle",
    tagline: "Real-time policy enforcement",
    desc: "Continuous governance oracle: real-time rule evaluation, fault injection testing, remediation receipts, and AI alignment monitoring — all chain-bound. FAM-WG GP-#520–#523.",
    href: "/guardianposse-grid/watchdog-governance",
    badge: "New",
    bullets: ["Rule evaluation", "Fault injection", "AI alignment receipts"],
    Icon: ShieldCheck,
    iconBg: "bg-amber-400/10",
    iconColor: "text-amber-400",
  },
  {
    title: "Physics-Informed AI",
    tagline: "Physics-grounded AI receipts",
    desc: "Governance for AI systems that must respect physics: conservation laws, classical mechanics, physical constraint receipts. The only chain that binds digital AI to physical law. FAM-PI.",
    href: "/guardianposse-grid/physics-informed-ai",
    badge: "Research",
    bullets: ["Physics constraint receipts", "Conservation law binding", "FAM-PI · 4 inventions"],
    Icon: Atom,
    iconBg: "bg-pink-400/10",
    iconColor: "text-pink-400",
  },
  {
    title: "On-Prem + Offline Deploy",
    tagline: "Air-gapped governance with local AI models",
    desc: "SpiderClaw and SpiderClaw running fully offline — on Linux, macOS, or Windows — with local AI models. Same receipt chain as the cloud stack. CMMC L2 evidence bundle generated on-device. FAM-OG GP-#597–#600.",
    href: "/guardianposse-grid/on-prem-deploy",
    badge: "New",
    bullets: ["Air-gap capable", "Ollama / llama.cpp / vLLM", "OPLS/OPMC/OPAG/OPCE receipts"],
    Icon: HardDrive,
    iconBg: "bg-amber-400/10",
    iconColor: "text-amber-400",
  },
  {
    title: "OTComply SDK Bridge",
    tagline: "Governed offsite relay for nuclear compliance",
    desc: "Tamper-evident channel receipts for the Guardian Posse → OTComply relay. Every byte gated through PCM RTOS, Nucleus-compressed, and bundled into one auditor-portable OTBD-CR proof. FAM-OB GP-#613–#616.",
    href: "/guardianposse-grid/nucleus-otcomply-bridge",
    badge: "New",
    bullets: ["OTSC-CR SDK channel receipt", "OTPC-CR packet governance gate", "NRC 73.54 · CMMC L2 · IEC 62443"],
    Icon: Network,
    iconBg: "bg-orange-400/10",
    iconColor: "text-orange-400",
  },
  {
    title: "BFS AI Services",
    tagline: "Brown Federal Services · Federal AI Deployment Partner",
    desc: "Brown Federal Services is positioned to deploy AI-governed nuclear D&D solutions into DOE program offices — MARSSIM surveys, radiation telemetry, project controls, and VeriGate-sealed compliance evidence. Contract in process.",
    href: "/partners/brown-ai",
    badge: "Partner",
    bullets: ["4-phase AI services delivery", "CMMC L1+L2 · FedRAMP · FISMA", "On-prem & air-gap ready"],
    Icon: GraduationCap,
    iconBg: "bg-cyan-400/10",
    iconColor: "text-cyan-400",
  },
  {
    title: "Offline Governance Proof",
    tagline: "Prove compliance when the network is dark",
    desc: "Four patent-pending mechanisms so customers can hand an auditor irrefutable proof without any network or cloud access. Hash chain continuity · Air-Gap Proof Package · Physical Anchor Receipt · Cross-Node Witness. FAM-PG GP-#605–#608.",
    href: "/guardianposse-grid/offline-governance-proof",
    badge: "New",
    bullets: ["SCHC hash chain continuity", "AGPP offline evidence bundle", "PHAR physical QR anchor", "XNWT cross-node witness"],
    Icon: Lock,
    iconBg: "bg-cyan-400/10",
    iconColor: "text-cyan-400",
  },
  {
    title: "Offline Business Ops",
    tagline: "Operations continuity when the network is dark",
    desc: "Four patent-pending mechanisms keeping business operations chain-receipted during an air-gap: change log receipts, offline report proofs, safe-reconnect sync tokens, and business continuity evidence. FAM-BO GP-#609–#612.",
    href: "/guardianposse-grid/offline-business-ops",
    badge: "New",
    bullets: ["BLOC change log receipts", "BSYN safe reconnect proof", "BCTR continuity evidence"],
    Icon: Server,
    iconBg: "bg-emerald-400/10",
    iconColor: "text-emerald-400",
  },
  {
    title: "BartrBarn",
    tagline: "Governed peer-to-peer trade-up marketplace",
    desc: "Trade what you have for what you need — a receipt-governed barter marketplace. Every offer sealed with a CRTA receipt, every trade provably fair. A Guardian Posse™ platform. bartrbarn.com",
    href: "https://bartrbarn.com",
    badge: "Platform",
    bullets: ["Peer trade-up chain", "Receipt-governed offers", "bartrbarn.com"],
    Icon: ArrowLeftRight,
    iconBg: "bg-emerald-400/10",
    iconColor: "text-emerald-400",
  },
];

// ─── Who we serve ─────────────────────────────────────────────────────────────
const PERSONAS = [
  {
    sector: "DoD Contractor",
    role: "CMMC L2 & ITAR compliance",
    desc: "Win contracts with pre-packaged CMMC C3PAO evidence and ITAR provenance chains — the receipt evidence is already generated before the assessor arrives.",
    tag: "text-emerald-400 border-emerald-400/30 bg-emerald-400/5",
    capabilities: [
      "110 CMMC L2 practices pre-packaged",
      "ITAR IP-XF-CR receipts on demand",
      "Continuous ATO — no expiration window",
      "SpiderClaw PQC zero-trust posture",
    ],
  },
  {
    sector: "Federal Program Manager",
    role: "FedRAMP & ATO acceleration",
    desc: "Replace the 6-month ATO documentation sprint with a chain-native evidence package. Model your cost displacement before you sign.",
    tag: "text-violet-400 border-violet-400/30 bg-violet-400/5",
    capabilities: [
      "Federal ATO Package (502 docs → 4 hashes)",
      "ATO ROI calculator — model your savings",
      "NIST AI RMF MEASURE 2.5 receipts",
      "OSCAL-native evidence export",
    ],
  },
  {
    sector: "Critical Infrastructure",
    role: "OT / ICS security & RTOS governance",
    desc: "The only stack that governs AI decisions at hardware speed, inside the real-time OS, with chain receipts for every event — across every operational domain.",
    tag: "text-primary border-primary/30 bg-primary/5",
    capabilities: [
      "SpiderClaw PQC zero-trust 6-chain",
      "SpiderClaw + AIGoverner RTOS receipts",
      "On-prem + air-gap deploy — no cloud dependency",
      "263 free ICS engineering calculators",
    ],
  },
  {
    sector: "Cyber Insurance",
    role: "Underwriting evidence",
    desc: "Give underwriters continuous chain evidence instead of annual questionnaire responses — demonstrable posture, not self-attestation.",
    tag: "text-rose-400 border-rose-400/30 bg-rose-400/5",
    capabilities: [
      "ACORD 800 → chain receipt mapping",
      "Continuous drift detection receipts",
      "Watchdog Oracle for real-time posture",
      "Estimated 23–40% premium reduction model",
    ],
  },
  {
    sector: "Defense Prime",
    role: "IP position & cross-domain operations",
    desc: "900+ patent-pending inventions covering the full governance stack. Twelve AI agents operating as a synchronized hive mind produce a GPGV-CR master receipt chaining every agent verdict. One annual GCERT-CR aggregates drone, maritime, VR, and ISR compliance into a single auditable artifact.",
    tag: "text-indigo-400 border-indigo-400/30 bg-indigo-400/5",
    capabilities: [
      "900+ inventions · 100+ FAM families",
      "FAM-XD cross-domain sovereignty cert",
      "Laser / photonics chain (FAM-PH)",
      "ITAR provenance + export receipts",
    ],
  },
  {
    sector: "Legal & Compliance",
    role: "AI-assisted legal analysis",
    desc: "Verified Legal AI seals every output with a 4-model consensus receipt, ABA compliance chain, and EU AI Act MEASURE mapping. Offline verifier bundle for audit.",
    tag: "text-yellow-400 border-yellow-400/30 bg-yellow-400/5",
    capabilities: [
      "4-model verified consensus",
      "ABA + EU AI Act compliance chain",
      "Offline verifier bundle (audit-ready)",
      "CRTA chain on every legal run",
    ],
  },
];

// ─── Hub page ─────────────────────────────────────────────────────────────────
// ─── DOE PSA: Pipeline nodes ──────────────────────────────────────────────────
const DOE_PIPELINE_NODES = [
  { id: "pcm",     label: "PCM\u02B3\u1D1CRTOS",   sub: "Nuclear Governance",    color: "#00C8A0", status: "ACTIVE",    Icon: Atom       },
  { id: "nucleus", label: "Nucleus Codec",  sub: "PQ Compression",       color: "#818CF8", status: "LIVE",      Icon: Cpu        },
  { id: "comms",   label: "Sovereign Comms",sub: "Air-Gap · VeriGate",   color: "#60A5FA", status: "LIVE",      Icon: Radio      },
  { id: "drone",   label: "Drone Command",  sub: "FAM-DAC · 8 Receipts", color: "#22d3ee", status: "ACTIVE",    Icon: Navigation },
  { id: "evidence", label: "Evidence Collect", sub: "FAM-EVC · Verified", color: "#34D399", status: "LIVE",     Icon: Zap        },
  { id: "doe",     label: "DOE Facility",   sub: "10 CFR 73.54",         color: "#f59e0b", status: "READY TO DEPLOY", Icon: Radiation  },
] as const;

const DOE_TICKER_ITEMS = [
  "PCM\u02B3\u1D1CRTOS · Nuclear Governance Chain",
  "ML-KEM-768 + ML-DSA-65 · Post-Quantum Encryption",
  "FAM-DAC · Drone Autonomous Comms Chain · GP-#1203\u2013#1210",
  "Character of True Friendship \u00B7 Not Agreeable. Aligned.",
  "VeriGate Thread Seal · Every Message is Evidence",
  "FAM-CTF · Values Attestation · Consensus from Character · GP-#1211\u2013#1218",
  "Nucleus Encoder/Decoder · Real-Time PQ Compression",
  "Gov\u02B3\u02B3\u1D48 Agent Chain · FAM-GGA · Agents Watching Agents · GP-#1195\u2013#1202",
  "GP Zero-Knowledge Relay · Air-Gap Bridge",
  "Drone Command Hub · Family-Driven Decision Modal · Full Decision Visibility",
  "CMMC L2 · FedRAMP Moderate · NERC CIP-005",
  "NRC 10 CFR 73.54 · Nuclear Comms Compliance",
  "SpiderClaw · Offline CMMC Monitor",
  "OTComply SDK Bridge · DOE Program Controls",
  "FAM-CTF CTFNA-CR · Constitutional Values Anchor · Rule of Law · Democratic Accountability",
  "890 Guardian Posse\u2122 Patents · GP-#1\u2013#1218 · Preparing + Submitted",
  "Brown Federal Services · Federal Delivery Vehicle",
  "BartrBarn\u2122 · Governed Peer-to-Peer Trade-Up · bartrbarn.com · GP-built",
  "FAM-ZAP · Zapier Webhook Governance Chain · GP-#1348\u2013#1357 · ZAPWH-CR · ZAPSD-CR",
  "FAM-MCP · GP MCP Server Chain · GP-#1358\u2013#1367 · MCPTOOL-CR · gpcybersecurity.com",
  "Platform Automation Network · Zapier + GP MCP · All 18 Platforms Connected \u00B7 Every Action Receipted",
];

function DoeDeploymentPipeline() {
  return (
    <div className="mb-6">
      <div className="flex items-end justify-center flex-wrap gap-y-4">
        {DOE_PIPELINE_NODES.map((node, i) => {
          const Icon = node.Icon;
          return (
            <div key={node.id} className="flex items-center">
              {/* Node */}
              <motion.div
                initial={{ opacity: 0, scale: 0.75 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.45, delay: 0.35 + i * 0.1 }}
                className="flex flex-col items-center text-center w-[100px] sm:w-[112px]"
              >
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center mb-2 relative"
                  style={{ background: `${node.color}18`, border: `1.5px solid ${node.color}45` }}
                >
                  <Icon className="w-6 h-6" style={{ color: node.color }} />
                  <span
                    className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 rounded-full"
                    style={{
                      background: node.color,
                      boxShadow: `0 0 8px ${node.color}`,
                      animation: "pulse 2s cubic-bezier(0.4,0,0.6,1) infinite",
                    }}
                  />
                </div>
                <div className="text-[11px] font-bold mb-0.5 font-mono" style={{ color: node.color }}>
                  {node.label}
                </div>
                <div className="text-[10px] text-muted-foreground leading-snug mb-1">{node.sub}</div>
                <span
                  className="text-[9px] font-mono font-bold px-1.5 py-0.5 rounded-full"
                  style={{ color: node.color, background: `${node.color}15`, border: `1px solid ${node.color}30` }}
                >
                  {node.status}
                </span>
              </motion.div>

              {/* Animated connector arrow */}
              {i < DOE_PIPELINE_NODES.length - 1 && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ duration: 0.3, delay: 0.5 + i * 0.1 }}
                  className="hidden sm:flex items-center mx-1 shrink-0"
                >
                  <div className="h-px w-5 bg-gradient-to-r from-transparent to-primary/30" />
                  <motion.div
                    animate={{ x: [0, 5, 0] }}
                    transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut", delay: i * 0.25 }}
                  >
                    <ArrowRight className="h-4 w-4 text-primary/45" />
                  </motion.div>
                  <div className="h-px w-5 bg-gradient-to-r from-primary/30 to-transparent" />
                </motion.div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function DoeTicker() {
  const doubled = [...DOE_TICKER_ITEMS, ...DOE_TICKER_ITEMS];
  return (
    <div className="relative overflow-hidden my-5">
      <div className="pointer-events-none absolute left-0 top-0 bottom-0 w-16 z-10 bg-gradient-to-r from-[#020d08] to-transparent" />
      <div className="pointer-events-none absolute right-0 top-0 bottom-0 w-16 z-10 bg-gradient-to-l from-[#020d08] to-transparent" />
      <motion.div
        animate={{ x: ["0%", "-50%"] }}
        transition={{ duration: 38, repeat: Infinity, ease: "linear" }}
        className="flex gap-8 whitespace-nowrap py-2"
      >
        {doubled.map((item, i) => (
          <span key={i} className="inline-flex items-center gap-2 text-[11px] font-mono text-muted-foreground/65">
            <span className="w-1.5 h-1.5 rounded-full bg-primary/50 shrink-0 animate-pulse" />
            {item}
          </span>
        ))}
      </motion.div>
    </div>
  );
}

// ─── BFS × GP — Installer Modal (admin-only) ─────────────────────────────────
function InstallerModal({ onClose }: { onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  const CMD = "curl -fsSL https://kojie.works/spiderclaw/install.sh | bash";
  function copy() {
    navigator.clipboard.writeText(CMD).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2500); });
  }
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [onClose]);
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 18 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 340, damping: 28 } }}
        exit={{ opacity: 0, scale: 0.96, y: 10 }}
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-lg bg-background border border-primary/30 rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-between gap-4 p-5 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center">
              <Terminal className="w-4 h-4 text-primary" />
            </div>
            <div>
              <div className="text-[10px] font-mono uppercase tracking-widest text-primary/70 mb-0.5">Admin · SpiderClaw Installer</div>
              <div className="text-sm font-bold text-foreground">One-command install</div>
            </div>
          </div>
          <button onClick={onClose} className="w-8 h-8 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <p className="text-sm text-muted-foreground leading-relaxed">
            Installs SpiderClaw as a <strong className="text-foreground">systemd service</strong> on any Linux host or Raspberry Pi 4+.
            No cloud required — runs fully offline. First CMMC L1 scan within 2 minutes.
          </p>
          <div className="rounded-xl border border-primary/20 bg-primary/5 overflow-hidden">
            <div className="flex items-center justify-between px-3 py-2 border-b border-primary/10">
              <span className="text-[10px] font-mono uppercase tracking-widest text-primary/60">bash · linux · rpi4+</span>
              <button
                onClick={copy}
                className="flex items-center gap-1.5 text-[11px] font-mono text-primary/70 hover:text-primary transition-colors"
              >
                {copied ? <><Check className="w-3 h-3 text-emerald-400" /> Copied!</> : <><Copy className="w-3 h-3" /> Copy</>}
              </button>
            </div>
            <code className="block px-4 py-3 text-[12px] font-mono text-primary/90 break-all select-all leading-relaxed">
              {CMD}
            </code>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px]">
            {[
              { icon: CheckCircle2, label: "CMMC L1 scan in 2 min",  color: "text-emerald-400" },
              { icon: ShieldCheck,  label: "HMAC-signed receipts",    color: "text-primary" },
              { icon: WifiOff,      label: "Zero internet required",  color: "text-amber-400" },
              { icon: HardDrive,    label: "Evidence archive local",  color: "text-violet-400" },
            ].map(({ icon: Icon, label, color }) => (
              <div key={label} className="flex items-center gap-2 rounded-lg border border-border/50 bg-card/40 px-2.5 py-2">
                <Icon className={`w-3.5 h-3.5 shrink-0 ${color}`} />
                <span className="text-muted-foreground">{label}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2 pt-1">
            <a
              href="/partners/brown-ai"
              onClick={onClose}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary/10 border border-primary/30 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors"
            >
              Full onboarding story <ArrowRight className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

// ─── BFS × GP — Partnership Modal ────────────────────────────────────────────
const BFS_JOURNEY = [
  { day: "Day 0",   label: "Partner Agreement", color: "border-cyan-500/40 bg-cyan-500/5",    dot: "bg-cyan-500",    text: "text-cyan-400",
    steps: ["Brown Federal Services partner agreement signed", "SpiderClaw license key provisioned", "Guardian Posse account created; evidence archive initialized"] },
  { day: "Day 1",   label: "The Download",      color: "border-emerald-500/40 bg-emerald-500/5", dot: "bg-emerald-500", text: "text-emerald-400",
    steps: ["One curl command — installs SpiderClaw as a systemd service", "Runs on Raspberry Pi 4+ or any Linux host — no cloud required", "First HMAC-signed evidence receipt in 2 minutes"] },
  { day: "Week 1",  label: "First Governed Scan", color: "border-violet-500/40 bg-violet-500/5", dot: "bg-violet-500", text: "text-violet-400",
    steps: ["CMMC L1: 12 of 17 practices auto-monitored on every run", "SOC 2 controls: 20 auto-monitored — mapped to Trust Services Criteria", "Gaps → POAM entries drafted automatically in machine-readable format"] },
  { day: "Month 1", label: "Full Governance Posture", color: "border-yellow-500/40 bg-yellow-500/5", dot: "bg-yellow-500", text: "text-yellow-400",
    steps: ["SPRS attestation pack ready to submit — score, evidence, narrative", "Monthly auto-reports: posture trend, new gaps, resolved items", "Evidence archive growing, time-stamped, and auditor-ready"] },
];
const BFS_ARTIFACTS = [
  { icon: FileCheck2,   title: "Signed Scan Receipt",     desc: "Every scan: JSON receipt, HMAC-keyed to device identity. Tamper-evident. Archived automatically.", tag: "HMAC-signed · JSON",       color: "border-cyan-500/25 bg-cyan-500/5 text-cyan-400" },
  { icon: ShieldCheck,  title: "CMMC L1 Coverage Map",    desc: "12 of 17 Level 1 practices auto-monitored. Each practice links to the evidence record that backs it.", tag: "CMMC L1 · 12/17",        color: "border-emerald-500/25 bg-emerald-500/5 text-emerald-400" },
  { icon: ClipboardList,title: "Gap → POAM Pipeline",     desc: "Every failed check produces a machine-readable POAM entry: finding, root cause, remediation path.", tag: "Auto-drafted",            color: "border-violet-500/25 bg-violet-500/5 text-violet-400" },
  { icon: Lock,          title: "SPRS Attestation Pack",   desc: "Score + evidence + narrative — ready to submit. Annual sprint replaced by one-click export.", tag: "SPRS · FedRAMP-ready",  color: "border-yellow-500/25 bg-yellow-500/5 text-yellow-400" },
];

function BFsPartnerModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const fn = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", fn);
    return () => document.removeEventListener("keydown", fn);
  }, [onClose]);
  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 sm:p-6 bg-black/75 backdrop-blur-sm overflow-y-auto"
      onClick={onClose}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 24 }}
        animate={{ opacity: 1, scale: 1, y: 0, transition: { type: "spring", stiffness: 340, damping: 28 } }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        onClick={e => e.stopPropagation()}
        className="relative w-full max-w-2xl bg-background border border-border rounded-2xl shadow-2xl my-auto"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 p-6 border-b border-border">
          <div>
            <span className="text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 mb-2 inline-block">
              Customer Onboarding Story · Nuclear Community
            </span>
            <h2 className="text-xl font-display font-bold text-foreground">
              Guardian Posse™ × Brown Federal Services AI
            </h2>
            <p className="text-sm text-muted-foreground mt-1">Serving Critical Infrastructure and Nuclear Customers</p>
            <p className="text-xs text-muted-foreground/70 mt-1 leading-relaxed">We're the verification layer that makes AI auditable in regulated industries — the receipt that proves what the AI did, so you can actually defend it in an audit.</p>
          </div>
          <button onClick={onClose} className="shrink-0 w-8 h-8 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>
        {/* Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto space-y-6">
          {/* Journey timeline */}
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">Deployment journey</div>
            <div className="space-y-2.5">
              {BFS_JOURNEY.map(j => (
                <div key={j.day} className={`rounded-xl border ${j.color} p-4`}>
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`w-2 h-2 rounded-full ${j.dot} shrink-0`} />
                    <span className={`text-[10px] font-mono font-bold uppercase tracking-widest ${j.text}`}>{j.day} — {j.label}</span>
                  </div>
                  <ul className="space-y-1">
                    {j.steps.map(s => (
                      <li key={s} className="flex items-start gap-2 text-xs text-muted-foreground">
                        <CheckCircle2 className="w-3 h-3 text-emerald-400 shrink-0 mt-0.5" />
                        {s}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
          {/* Governance artifacts */}
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-3">Governance artifacts produced</div>
            <div className="grid sm:grid-cols-2 gap-2.5">
              {BFS_ARTIFACTS.map(a => {
                const Icon = a.icon;
                return (
                  <div key={a.title} className={`rounded-xl border ${a.color} p-3.5`}>
                    <div className="flex items-center gap-2 mb-1.5">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${a.color.split(" ")[2]}`} />
                      <span className="text-xs font-semibold text-foreground">{a.title}</span>
                    </div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed mb-1.5">{a.desc}</p>
                    <span className={`text-[9px] font-mono px-2 py-0.5 rounded border ${a.color}`}>{a.tag}</span>
                  </div>
                );
              })}
            </div>
          </div>
          {/* CTA */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <a
              href="/partners/brown-ai"
              onClick={onClose}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-cyan-500/12 border border-cyan-500/35 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/20 transition-colors"
            >
              <GraduationCap className="w-4 h-4" /> Full partnership story
            </a>
            <a
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noreferrer"
              onClick={onClose}
              className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border text-muted-foreground text-sm font-semibold hover:text-foreground transition-colors"
            >
              brownfederalservices.com <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function Hub() {
  useEffect(() => {
    document.title = "Guardian Posse™ — Critical Infrastructure AI Governance";
  }, []);
  const { userEmail } = useAuth();
  const isAdmin = isAdminEmail(userEmail ?? "");
  const [govModalOpen, setGovModalOpen] = useState(false);
  const [bfsModalOpen, setBfsModalOpen] = useState(false);
  const [showPiGov, setShowPiGov] = useState(false);
  const [showDroneSwarm, setShowDroneSwarm] = useState(false);
  const [showDataCenter, setShowDataCenter] = useState(false);
  const [showDcMesh, setShowDcMesh] = useState(false);
  const [showGovernanceFlow, setShowGovernanceFlow] = useState(false);
  const [simAutoStart, setSimAutoStart] = useState(false);
  const [showPiEdgeAI, setShowPiEdgeAI] = useState(false);
  const [showSLI, setShowSLI] = useState(false);
  const [installerModalOpen, setInstallerModalOpen] = useState(false);
  const [linacPsaOpen, setLinacPsaOpen] = useState(false);
  const [stackOpen, setStackOpen] = useState(false);
  const [platformScores, setPlatformScores] = useState<PlatformScore[]>([]);

  // Auto-open the Governance Flow simulator when ?sim=1 is in the URL
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("sim") === "1") {
      setSimAutoStart(true);
      setShowGovernanceFlow(true);
    }
  }, []);

  useEffect(() => {
    fetch("/api/zeroclaw/train/platform-scores")
      .then(r => r.json())
      .then(d => { if (d.ok) setPlatformScores(d.platforms); })
      .catch(() => {});
  }, []);

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-background via-background to-background/95 text-foreground">
      {/* Full-page PCM grid — scrolls with hub content, never blocks clicks */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden>
        <PcmCellGrid />
      </div>
      <SiteMeta
        title="Guardian Posse™ — Critical Infrastructure AI Governance"
        description="Guardian Posse, LLC — 900+ patent-pending inventions, 12-agent AI hive mind, 16 platforms, 6 buyer verticals. Continuous ATO, CMMC C3PAO evidence, ITAR provenance, cyber insurance underwriting, AIGoverner RTOS, SpiderClaw PQC, On-Prem air-gap deployment, Verified Legal AI, and 263 free engineering calculators. Every compliance claim independently re-derived — not reported."
        canonical="https://kojie.works/"
      />
      <ScrollCue />

      {/* ════════════════════════════════════════════════════════════════════
          GUARDIAN POSSE™ × BROWN FEDERAL SERVICES AI — Hero Banner
          "From FDE graduation to governed nuclear deployment — in one install."
      ════════════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden border-b border-cyan-500/25 bg-[#010c10] cursor-default">
        {/* Grid backdrop */}
        <div className="absolute inset-0 pointer-events-none">
          <PcmCellGrid />
        </div>
        {/* Ambient glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[800px] h-[320px] rounded-full bg-cyan-500/8 blur-3xl" />
          <div className="absolute bottom-0 right-0 w-[400px] h-[220px] rounded-full bg-primary/6 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-5xl px-5 sm:px-8 pt-8 sm:pt-12 pb-9 sm:pb-13">
          {/* ── Badge row ── */}
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="flex flex-wrap items-center justify-center gap-2 mb-6"
          >
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/12 border border-cyan-500/35 text-cyan-300 text-[11px] font-mono uppercase tracking-widest">
              <GraduationCap className="w-3 h-3" />
              Customer Onboarding Story · AI / FDE
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-300 text-[11px] font-mono uppercase tracking-widest">
              <Building2 className="w-3 h-3" />
              Brown Federal Services · Nuclear Community
            </span>
          </motion.div>

          {/* ── Main stack: GP on top / BFS AI on bottom ── */}
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="text-center mb-6"
          >
            {/* Top brand: Guardian Posse */}
            <div className="text-[13px] sm:text-base font-mono uppercase tracking-[0.28em] text-foreground/50 mb-1.5">
              Partnership
            </div>
            <h1 className="text-4xl sm:text-6xl font-display font-extrabold tracking-tight text-foreground leading-none">
              Guardian Posse™
            </h1>

            {/* AI Governer™ certified badge — center anchor */}
            <div className="flex flex-col items-center gap-2 my-5">
              <div className="flex items-center gap-4">
                <div className="h-px flex-1 max-w-[100px] bg-gradient-to-r from-transparent to-cyan-500/40" />
                {/* Shield SVG — real Guardian Posse cyberstack badge */}
                <div className="relative flex flex-col items-center">
                  <div className="relative w-20 h-20 sm:w-24 sm:h-24 flex items-center justify-center">
                    {/* outer glow ring */}
                    <div className="absolute inset-0 rounded-full bg-cyan-500/10 blur-xl" />
                    {/* shield body */}
                    <svg viewBox="0 0 64 72" className="w-full h-full drop-shadow-[0_0_18px_rgba(0,229,255,0.55)]" fill="none" xmlns="http://www.w3.org/2000/svg">
                      <path d="M32 2 L60 14 L60 38 C60 54 46 66 32 70 C18 66 4 54 4 38 L4 14 Z" fill="rgba(0,229,255,0.08)" stroke="rgba(0,229,255,0.7)" strokeWidth="1.5"/>
                      {/* inner shield */}
                      <path d="M32 10 L52 19 L52 38 C52 50 42 59 32 63 C22 59 12 50 12 38 L12 19 Z" fill="rgba(0,229,255,0.05)" stroke="rgba(0,229,255,0.3)" strokeWidth="1"/>
                      {/* check / AI mark */}
                      <path d="M22 36 L28 42 L42 28" stroke="rgba(0,229,255,1)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
                      {/* Gov^rnd dot accent */}
                      <circle cx="32" cy="22" r="3" fill="rgba(0,229,255,0.6)"/>
                      <circle cx="32" cy="22" r="5" fill="none" stroke="rgba(0,229,255,0.3)" strokeWidth="1"/>
                    </svg>
                  </div>
                  {/* AI Governer™ certified label */}
                  <div className="mt-1 flex flex-col items-center gap-0.5">
                    <span className="text-[11px] font-mono uppercase tracking-[0.22em] text-cyan-300 font-bold">AI Governer™ Certified</span>
                    <span className="text-[9px] font-mono uppercase tracking-[0.18em] text-cyan-400/60">Gov<sup>rnd</sup> · PCM^RTOS Cyberstack</span>
                  </div>
                </div>
                <div className="h-px flex-1 max-w-[100px] bg-gradient-to-l from-transparent to-cyan-500/40" />
              </div>
            </div>

            {/* Bottom brand: × Brown Federal Services AI */}
            <h2 className="text-2xl sm:text-4xl font-display font-bold tracking-tight leading-none">
              <span className="text-cyan-400">× Brown Federal Services AI</span>
            </h2>
          </motion.div>

          {/* ── Subtitle ── */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.22 }}
            className="text-center text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto mb-7 leading-relaxed"
          >
            Serving Critical Infrastructure and Nuclear Customers
          </motion.p>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.28 }}
            className="text-center text-sm text-muted-foreground/80 max-w-2xl mx-auto -mt-4 mb-7 leading-relaxed italic"
          >
            We're the verification layer that makes AI auditable in regulated industries — the receipt that proves what the AI did, so you can actually defend it in an audit.
          </motion.p>

          {/* ── Capability chips ── */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="flex flex-wrap items-center justify-center gap-2 mb-8 text-[11px] font-mono"
          >
            {[
              { label: "SpiderClaw · CMMC L1 auto-scan",    color: "text-primary border-primary/35 bg-primary/10 font-semibold" },
              { label: "HMAC-signed evidence receipts",       color: "text-cyan-300 border-cyan-500/35 bg-cyan-500/10 font-semibold" },
              { label: "Offline / air-gap ready",             color: "text-amber-200 border-amber-500/35 bg-amber-500/10 font-semibold" },
              { label: "MARSSIM · NRC 10 CFR mapping",       color: "text-violet-300 border-violet-500/35 bg-violet-500/10 font-semibold" },
              { label: "DOE D&D program offices",             color: "text-emerald-300 border-emerald-500/35 bg-emerald-500/10 font-semibold" },
            ].map(c => (
              <span key={c.label} className={`px-2.5 py-1 rounded border ${c.color}`}>{c.label}</span>
            ))}
          </motion.div>

          {/* ── CTA buttons ── */}
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.38 }}
            className="flex flex-wrap items-center justify-center gap-3"
          >
            {/* MARSSIM platform */}
            <a
              href="/dashboard"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border/50 text-muted-foreground font-semibold text-sm hover:border-primary/40 hover:text-foreground transition-colors"
            >
              <Radiation className="w-4 h-4" />
              MARSSIM Platform
            </a>

            {/* Talent Scout */}
            <a
              href="/talent-scout/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border/50 text-muted-foreground font-semibold text-sm hover:border-primary/40 hover:text-foreground transition-colors"
            >
              <Users className="w-4 h-4" />
              Talent Scout
            </a>

            {/* Nuclear QS — PRIMARY CTA */}
            <a
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-cyan-500 text-background font-bold text-sm hover:bg-cyan-400 transition-colors shadow-[0_4px_24px_-4px_rgba(0,229,255,0.55)]"
            >
              <Atom className="w-4 h-4" />
              Nuclear QS
            </a>

            {/* GP Grid */}
            <a
              href="/guardianposse-grid/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 font-semibold text-sm hover:bg-cyan-500/18 hover:border-cyan-400/60 transition-colors"
            >
              <Network className="w-4 h-4" />
              GP Grid
            </a>

            {/* Pi Deployments — offline */}
            <a
              href="/spiderclaw-pi-deploy"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-border/50 text-muted-foreground font-semibold text-sm hover:border-primary/40 hover:text-foreground transition-colors"
            >
              <Server className="w-4 h-4" />
              Pi Deployments
              <span className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 ml-0.5">offline</span>
            </a>
          </motion.div>

          {/* ── "See the full story" micro-link ── */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="text-center mt-5"
          >
            <button
              onClick={() => setBfsModalOpen(true)}
              className="text-[11px] font-mono text-muted-foreground/50 hover:text-cyan-400/80 transition-colors underline underline-offset-2"
            >
              See the full partnership story →
            </button>
          </motion.div>
        </div>
      </section>

      {/* ── GP Full Stack trigger banner ──────────────────────────────── */}
      <div className="border-b border-cyan-500/20 bg-[#010c10]">
        <div className="mx-auto max-w-5xl px-5 sm:px-8 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-xs font-mono text-muted-foreground/60">
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse shrink-0" />
            <span className="hidden sm:inline">GP_RTOS · AI Governer · Gov^rnd · SpiderClaw · PQC · PCM^RTOS · Nucleus</span>
            <span className="sm:hidden">Full GP stack — 7 layers</span>
          </div>
          <button
            onClick={() => setStackOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/5 text-cyan-400 text-xs font-mono font-bold hover:bg-cyan-500/10 hover:border-cyan-500/50 transition-all shrink-0"
          >
            <Layers className="w-3.5 h-3.5" />
            View Platform Map
          </button>
        </div>
      </div>

      {/* ═══════════════════════════════════════════════════════════════════
          NUCLEAR FIELD COMMAND — HP Tools quick-launch strip
          Optimized for health physicists and field workers
      ═══════════════════════════════════════════════════════════════════ */}
      <section id="next-section" className="relative border-b border-amber-500/20 bg-gradient-to-b from-[#05100a] to-[#010c10] overflow-hidden">
        {/* Subtle amber/green nuclear glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/4 w-[500px] h-[160px] rounded-full bg-amber-500/5 blur-3xl" />
          <div className="absolute bottom-0 right-1/4 w-[400px] h-[120px] rounded-full bg-emerald-500/5 blur-3xl" />
        </div>
        <div className="relative mx-auto max-w-6xl px-5 sm:px-8 py-10">
          {/* Header */}
          <motion.div {...reveal} className="flex flex-wrap items-center justify-between gap-4 mb-8">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25">
                <Radiation className="h-5 w-5 text-amber-400" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.22em] text-amber-400/70 mb-0.5">
                  10 CFR 20 · 10 CFR 835 · MARSSIM · DOE-HDBK-1084-95
                </div>
                <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground leading-tight">
                  Nuclear Field Command
                </h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Optimized for health physicists and field workers · 50+ calculators in the full library
                </p>
              </div>
            </div>
            <a
              href="/kojie-tools/"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-amber-500/30 bg-amber-500/8 text-amber-300 text-xs font-mono font-semibold hover:bg-amber-500/15 hover:border-amber-400/50 transition-all shrink-0"
            >
              <Calculator className="h-3.5 w-3.5" />
              Full Library — 50+ Tools
              <ArrowUpRight className="h-3 w-3" />
            </a>
          </motion.div>

          {/* Critical field tools grid — big, finger-friendly for mobile */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 mb-6">
            {[
              {
                name: "DAC Calculator",
                desc: "10 CFR 20 Appendix B · inhalation dose",
                path: "/calc/dac-calculator",
                icon: Radiation,
                color: "amber",
                border: "border-amber-500/30",
                bg: "bg-amber-500/8 hover:bg-amber-500/15",
                text: "text-amber-300",
                iconBg: "bg-amber-500/12",
              },
              {
                name: "Air Sample Calculator",
                desc: "Flow × time → DAC fraction · DAC-hours",
                path: "/calc/air-sample-calculator",
                icon: Activity,
                color: "cyan",
                border: "border-cyan-500/30",
                bg: "bg-cyan-500/8 hover:bg-cyan-500/15",
                text: "text-cyan-300",
                iconBg: "bg-cyan-500/12",
              },
              {
                name: "Dose Rate & Stay Time",
                desc: "ISL · dose-limit exposure · posting",
                path: "/calc/dose-rate-stay-time",
                icon: Zap,
                color: "yellow",
                border: "border-yellow-500/30",
                bg: "bg-yellow-500/8 hover:bg-yellow-500/15",
                text: "text-yellow-300",
                iconBg: "bg-yellow-500/12",
              },
              {
                name: "Smear Analysis",
                desc: "Gross CPM → dpm/100 cm² · pass/fail",
                path: "/calc/smear-analysis-calculator",
                icon: FlaskConical,
                color: "violet",
                border: "border-violet-500/30",
                bg: "bg-violet-500/8 hover:bg-violet-500/15",
                text: "text-violet-300",
                iconBg: "bg-violet-500/12",
              },
              {
                name: "RWP Builder",
                desc: "Issue/close RWPs · dose-rate limits · print",
                path: "/calc/rwp-builder",
                icon: ClipboardList,
                color: "emerald",
                border: "border-emerald-500/30",
                bg: "bg-emerald-500/8 hover:bg-emerald-500/15",
                text: "text-emerald-300",
                iconBg: "bg-emerald-500/12",
              },
              {
                name: "ALARA Calculator",
                desc: "Dose budget · optimization · ALARA review",
                path: "/calc/alara-calculator",
                icon: Heart,
                color: "rose",
                border: "border-rose-500/30",
                bg: "bg-rose-500/8 hover:bg-rose-500/15",
                text: "text-rose-300",
                iconBg: "bg-rose-500/12",
              },
              {
                name: "Contamination Mapper",
                desc: "2-D field readings · hot spots · postings",
                path: "/calc/contamination-mapper",
                icon: Globe,
                color: "sky",
                border: "border-sky-500/30",
                bg: "bg-sky-500/8 hover:bg-sky-500/15",
                text: "text-sky-300",
                iconBg: "bg-sky-500/12",
              },
              {
                name: "Respiratory Protection",
                desc: "DAC fraction → APF → respirator selection",
                path: "/calc/respiratory-protection-advisor",
                icon: Shield,
                color: "indigo",
                border: "border-indigo-500/30",
                bg: "bg-indigo-500/8 hover:bg-indigo-500/15",
                text: "text-indigo-300",
                iconBg: "bg-indigo-500/12",
              },
              {
                name: "Scan Planner",
                desc: "MARSSIM · grid spacing · scan speed · MDC",
                path: "/calc/scan-planner",
                icon: Crosshair,
                color: "teal",
                border: "border-teal-500/30",
                bg: "bg-teal-500/8 hover:bg-teal-500/15",
                text: "text-teal-300",
                iconBg: "bg-teal-500/12",
              },
              {
                name: "Occupational Dose Ledger",
                desc: "TLD/badge · TEDE tracking · 5-year projection",
                path: "/calc/occupational-dose-ledger",
                icon: BookOpen,
                color: "orange",
                border: "border-orange-500/30",
                bg: "bg-orange-500/8 hover:bg-orange-500/15",
                text: "text-orange-300",
                iconBg: "bg-orange-500/12",
              },
            ].map((tool, i) => (
              <motion.a
                key={tool.path}
                href={tool.path}
                {...cardReveal(i)}
                className={`flex flex-col gap-2.5 p-4 rounded-xl border ${tool.border} ${tool.bg} transition-all group cursor-pointer`}
              >
                <div className={`w-9 h-9 rounded-lg ${tool.iconBg} flex items-center justify-center shrink-0`}>
                  <tool.icon className={`h-4.5 w-4.5 ${tool.text}`} />
                </div>
                <div>
                  <div className={`text-xs font-bold ${tool.text} leading-tight mb-1`}>{tool.name}</div>
                  <div className="text-[10px] text-muted-foreground/70 leading-tight">{tool.desc}</div>
                </div>
              </motion.a>
            ))}
          </div>

          {/* Secondary row — more tools */}
          <motion.div {...reveal} className="flex flex-wrap gap-2 items-center">
            <span className="text-[10px] font-mono text-muted-foreground/50 uppercase tracking-widest mr-1">More:</span>
            {[
              { name: "Sum of Fractions",       path: "/calc/sum-of-fractions" },
              { name: "MDA Calculator",          path: "/calc/mda-calculator" },
              { name: "Hotspot Evaluator",       path: "/calc/hotspot-evaluator" },
              { name: "Smear / Swipe Rollup",    path: "/calc/smear-rollup" },
              { name: "Shielding Calculator",    path: "/calc/shielding-calculator" },
              { name: "Radioactive Decay",       path: "/calc/radioactive-decay-calculator" },
              { name: "Decom Cost Estimate",     path: "/calc/decom-cost-estimate" },
              { name: "Waste Classification",    path: "/calc/waste-classification" },
            ].map(t => (
              <a
                key={t.path}
                href={t.path}
                className="px-2.5 py-1 rounded border border-border/40 bg-background/50 text-[11px] text-muted-foreground hover:text-foreground hover:border-amber-500/40 transition-colors font-mono"
              >
                {t.name}
              </a>
            ))}
            <a
              href="/kojie-tools/"
              className="ml-auto text-[11px] font-mono text-amber-400/70 hover:text-amber-300 transition-colors underline underline-offset-2"
            >
              All 50+ nuclear tools →
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── AI Intelligence Router callout — woven between AI Gov and VSF ── */}
      <section className="border-b border-border/40 px-6 py-10">
        <div className="mx-auto max-w-5xl">
          <div className="rounded-2xl border border-white/8 overflow-hidden">
            <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-white/8">
              <a href="/sovereign-ai-router"
                className="flex items-start gap-4 p-5 hover:bg-white/3 transition-colors group">
                <div className="p-2.5 rounded-xl shrink-0" style={{ background: "#818cf810", border: "1px solid #818cf825" }}>
                  <BrainCircuit className="h-5 w-5" style={{ color: "#818cf8" }} />
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "#818cf860" }}>
                    FAM-AIR · GP-#1643–#1652 · AIRSD-CR
                  </p>
                  <p className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors mb-1">
                    AI Intelligence Router
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Every inference routed through the sovereign mesh with 10 receipts:
                    routing decision → semantic match → quality gate → dispatch → governance → SLA.
                    <span className="text-violet-400"> AIRSD-CR embeds SPNSD-CR ∥ CRTA-CR.</span>
                  </p>
                </div>
              </a>
              <a href="/sovereign-platform-network"
                className="flex items-start gap-4 p-5 hover:bg-white/3 transition-colors group">
                <div className="p-2.5 rounded-xl shrink-0" style={{ background: "#10b98110", border: "1px solid #10b98125" }}>
                  <Network className="h-5 w-5" style={{ color: "#10b981" }} />
                </div>
                <div>
                  <p className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "#10b98160" }}>
                    FAM-SPN · GP-#1633–#1642 · SPNSD-CR
                  </p>
                  <p className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors mb-1">
                    Sovereign Platform Network
                  </p>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    The mesh routing layer. Every node registration, heartbeat, and route entry is a
                    GP receipt. <span className="text-emerald-400">SPNSD-CR embeds VGSSD-CR → Ω₁–Ω₄.</span>
                  </p>
                </div>
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          SOVEREIGN SITE COMPOSER™ — FULL PAGE INFO SUPERMODEL
          FAM-VSF · GP-#1563–#1572 · 10 Inventions · 6 Verticals
          One declaration. Every vertical. Every chip. Every site.
      ════════════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden border-b border-violet-500/25 bg-[#030812]">
        {/* PCM grid backdrop */}
        <div className="absolute inset-0 opacity-[0.08] pointer-events-none">
          <PcmCellGrid />
        </div>
        {/* Multi-glow field */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[1400px] h-[600px] rounded-full bg-violet-500/9 blur-3xl" />
          <div className="absolute top-1/4 right-0 w-[700px] h-[500px] rounded-full bg-cyan-500/7 blur-3xl" />
          <div className="absolute top-1/3 left-0 w-[500px] h-[400px] rounded-full bg-amber-500/5 blur-3xl" />
          <div className="absolute bottom-0 left-1/3 w-[600px] h-[350px] rounded-full bg-rose-500/5 blur-3xl" />
          <div className="absolute bottom-1/4 right-1/4 w-[400px] h-[300px] rounded-full bg-violet-500/6 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-14 sm:pt-22 pb-18 sm:pb-28">

          {/* ── LIVE badge row ── */}
          <motion.div {...reveal} className="flex flex-wrap items-center justify-center gap-2 mb-10">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-violet-500/18 border border-violet-500/50 text-violet-300 text-[11px] font-mono font-bold uppercase tracking-widest">
              <span className="w-2 h-2 rounded-full bg-violet-400 animate-pulse shrink-0" />
              NEW · Sovereign Site Composer
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-violet-500/10 border border-violet-500/30 text-violet-400 text-[11px] font-mono uppercase tracking-widest">
              FAM-VSF · GP-#1563–#1572
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/30 text-cyan-400 text-[11px] font-mono uppercase tracking-widest">
              10 Inventions
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/30 text-amber-400 text-[11px] font-mono uppercase tracking-widest">
              6 Verticals · 4 Frameworks
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/10 border border-rose-500/30 text-rose-400 text-[11px] font-mono uppercase tracking-widest">
              White-Label Sovereign
            </span>
          </motion.div>

          {/* ── HERO HEADLINE ── */}
          <motion.div
            initial={{ opacity: 0, y: 30 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: "-60px" }}
            transition={{ duration: 0.65, ease: "easeOut" }}
            className="text-center mb-6"
          >
            <h2 className="text-5xl sm:text-7xl lg:text-8xl font-display font-black leading-none tracking-tight mb-4">
              <span className="text-foreground">Sovereign</span>
              <br />
              <span style={{
                background: "linear-gradient(135deg, #8b5cf6 0%, #06b6d4 45%, #f43f5e 100%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
                backgroundClip: "text",
              }}>
                Site Composer
              </span>
            </h2>
            <p className="text-xl sm:text-2xl font-semibold text-slate-300 italic font-display">
              "One declaration. Every vertical. Every chip. Every site."
            </p>
          </motion.div>

          {/* ── Sub headline ── */}
          <motion.p
            {...reveal}
            className="text-center text-base sm:text-lg text-muted-foreground max-w-4xl mx-auto mb-4 leading-relaxed"
          >
            The Sovereign Site Composer fuses cross-vertical receipt chains — Nuclear D&D, Grid OT,
            Federal CMMC, Healthcare AI, Maritime, and Defense — into a single{" "}
            <span className="text-violet-300 font-semibold">VSFSD-CR sovereign declaration</span>.
            White-labeled to your brand. Air-gapped to your hardware. Multi-site orchestrated across
            every facility you operate. The Quadradisic Governor (FAM-QGX) supplies the per-chip
            receipt — Pi NEON or H100 tensor core — and VSFGF-CR fuses it all into one auditable anchor.
          </motion.p>

          <motion.p {...reveal} className="text-center text-[11px] font-mono text-violet-400/60 mb-8">
            VSFSM · VSFCR · VSFWL · VSFRM · VSFBP · VSFMV · VSFUL · VSFOC · VSFGF · VSFSD-CR
          </motion.p>

          {/* ── VGS + SPN chain progression callout ── */}
          <motion.div {...reveal} className="max-w-4xl mx-auto mb-16">
            <div className="rounded-2xl border border-white/8 overflow-hidden">
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-px bg-white/8 rounded-xl overflow-hidden">
                <a href="/verigate-sovereign-bridge"
                  className="flex items-start gap-4 p-5 bg-background hover:bg-white/5 transition-colors group">
                  <div className="p-2.5 rounded-xl shrink-0" style={{ background: "#22c55e10", border: "1px solid #22c55e25" }}>
                    <GitMerge className="h-5 w-5" style={{ color: "#22c55e" }} />
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "#22c55e60" }}>
                      FAM-VGS · VGSSD-CR
                    </p>
                    <p className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors mb-1">
                      VeriGate Sovereign Bridge
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Four chains. One codeword lattice. Ω₁–Ω₄ bind VTG × VG2 × VSF × SCO into a
                      blockchain-on-blockchain meta-chain — the bridge every sovereign site runs.
                    </p>
                  </div>
                </a>
                <a href="/sovereign-platform-network"
                  className="flex items-start gap-4 p-5 bg-background hover:bg-white/5 transition-colors group">
                  <div className="p-2.5 rounded-xl shrink-0" style={{ background: "#10b98110", border: "1px solid #10b98125" }}>
                    <Network className="h-5 w-5" style={{ color: "#10b981" }} />
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "#10b98160" }}>
                      FAM-SPN · SPNSD-CR
                    </p>
                    <p className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors mb-1">
                      Sovereign Platform Network
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      The mesh layer above VGS. Sites discover, route receipts, and federate across orgs —
                      every routing edge is a GP receipt. SPNSD-CR embeds VGSSD-CR.
                    </p>
                  </div>
                </a>
                <a href="/codebook-sovereignty"
                  className="flex items-start gap-4 p-5 bg-background hover:bg-white/5 transition-colors group">
                  <div className="p-2.5 rounded-xl shrink-0" style={{ background: "#f59e0b10", border: "1px solid #f59e0b25" }}>
                    <BookOpen className="h-5 w-5" style={{ color: "#f59e0b" }} />
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "#f59e0b60" }}>
                      FAM-CBS · CBSSD-CR
                    </p>
                    <p className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors mb-1">
                      Codebook Sovereignty Suite
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Before codewords exist, a codebook must be sifted. CBS makes every sifting step
                      a receipt — from raw corpus to CBSSD-CR genesis anchor for all Ω codewords.
                    </p>
                  </div>
                </a>
                <a href="/codeword-encryption"
                  className="flex items-start gap-4 p-5 bg-background hover:bg-white/5 transition-colors group">
                  <div className="p-2.5 rounded-xl shrink-0" style={{ background: "#7c3aed10", border: "1px solid #7c3aed25" }}>
                    <Key className="h-5 w-5" style={{ color: "#7c3aed" }} />
                  </div>
                  <div>
                    <p className="text-[10px] font-mono uppercase tracking-widest mb-1" style={{ color: "#7c3aed60" }}>
                      FAM-CWE · CWESD-CR
                    </p>
                    <p className="text-sm font-bold text-slate-200 group-hover:text-white transition-colors mb-1">
                      Codeword Encryption Suite
                    </p>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Every 4–10 bit codeword encrypted, position-bound, and chained. CWESD-CR
                      seals the stream — no injection, no substitution, no silent replacement.
                    </p>
                  </div>
                </a>
              </div>
            </div>
          </motion.div>

          {/* ══ Codec Sovereignty Pipeline Model ══ */}
          <motion.div {...reveal} className="max-w-5xl mx-auto mb-16 px-2">
            <div className="text-center mb-6">
              <p className="text-[10px] font-mono uppercase tracking-widest text-amber-400/50 mb-1">GP Codec Sovereignty Stack — complete</p>
              <h3 className="text-lg font-bold text-slate-300">Raw corpus → codebook (CBS) → encrypted codewords (CWE) → attested session (NCA) → VeriGate edge → Sovereign Stream</h3>
              <p className="text-xs text-slate-600 mt-1">Every arrow is a GP receipt. NCASD-CR is verified by VeriGate edge as a <code className="font-mono text-cyan-400/70">codec_sovereignty</code> check before the stream is trusted. Zero external dependency.</p>
            </div>
            <div className="overflow-x-auto pb-2">
              <div className="flex items-center gap-1 min-w-max mx-auto text-[10px] font-mono">
                {[
                  { label: "Raw\nCorpus",    color: "#64748b", gp: "" },
                  { label: "CBSDI",         color: "#f59e0b", gp: "#1653" },
                  { label: "CBSFT",         color: "#f97316", gp: "#1654" },
                  { label: "CBSCS",         color: "#ef4444", gp: "#1655" },
                  { label: "CBSEC",         color: "#dc2626", gp: "#1656" },
                  { label: "CBSVA",         color: "#b91c1c", gp: "#1657" },
                  { label: "CBSCP",         color: "#9f1239", gp: "#1658" },
                  { label: "CBSSD\n◀ genesis", color: "#4c1d95", gp: "#1662", bold: true },
                  { label: "4-10 bit\nΩ codewords", color: "#7c3aed", gp: "", bold: true },
                  { label: "CWEGK",         color: "#7c3aed", gp: "#1663" },
                  { label: "CWESC",         color: "#6d28d9", gp: "#1664" },
                  { label: "CWESP",         color: "#5b21b6", gp: "#1665" },
                  { label: "CWECV",         color: "#4c1d95", gp: "#1666" },
                  { label: "CWERT",         color: "#3b0764", gp: "#1667" },
                  { label: "CWECC",         color: "#312e81", gp: "#1668" },
                  { label: "CWEVL",         color: "#312e81", gp: "#1669" },
                  { label: "CWESD\n◀ seal",  color: "#6366f1", gp: "#1672", bold: true },
                  { label: "NCAEI",         color: "#06b6d4", gp: "#1673" },
                  { label: "NCADR",         color: "#0891b2", gp: "#1676" },
                  { label: "NCAVR",         color: "#0e7490", gp: "#1677" },
                  { label: "NCAEO",         color: "#155e75", gp: "#1674" },
                  { label: "NCASD\n◀ stack", color: "#67e8f9", gp: "#1682", bold: true },
                  { label: "VeriGate\nedge #7", color: "#00e5ff", gp: "codec_sov", bold: true },
                  { label: "Sovereign\nStream", color: "#22c55e", gp: "", bold: true },
                ].map((step, i, arr) => (
                  <div key={step.label} className="flex items-center gap-1">
                    <div className="flex flex-col items-center gap-0.5 px-2 py-2 rounded-lg"
                      style={{ background: `${step.color}10`, border: `1px solid ${step.color}30`, minWidth: "54px" }}>
                      <span className="font-bold text-center leading-tight whitespace-pre-wrap text-[9px]"
                        style={{ color: step.color }}>{step.label}</span>
                      {step.gp && <span className="text-[8px] text-slate-600">{step.gp}</span>}
                    </div>
                    {i < arr.length - 1 && (
                      <span className="text-slate-700 text-[10px]">→</span>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex items-center justify-center gap-6 mt-4 flex-wrap">
              <a href="/codebook-sovereignty" className="text-[10px] font-mono text-amber-400/70 hover:text-amber-400 transition-colors">→ FAM-CBS (CBSDI–CBSSD)</a>
              <a href="/codeword-encryption" className="text-[10px] font-mono text-violet-400/70 hover:text-violet-400 transition-colors">→ FAM-CWE (CWEGK–CWESD)</a>
              <a href="/nucleus-codec-attestation" className="text-[10px] font-mono text-cyan-400/70 hover:text-cyan-400 transition-colors">→ FAM-NCA (NCAEI–NCASD)</a>
              <a href="/guardianposse-grid/" className="text-[10px] font-mono text-[#00e5ff]/70 hover:text-[#00e5ff] transition-colors">→ VeriGate edge (codec_sovereignty check #7)</a>
            </div>
          </motion.div>

          {/* ══ 6 SITE PROFILE CARDS ══ */}
          <motion.div {...reveal} className="mb-4">
            <div className="flex items-center gap-3 justify-center mb-8">
              <div className="h-px flex-1 max-w-32" style={{ background: "linear-gradient(to right, transparent, #8b5cf650)" }} />
              <span className="text-xs font-mono font-bold text-violet-400 uppercase tracking-widest">01 · Site Profiles</span>
              <div className="h-px flex-1 max-w-32" style={{ background: "linear-gradient(to left, transparent, #8b5cf650)" }} />
            </div>
          </motion.div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 mb-16">
            {([
              {
                name: "Nuclear D&D",
                icon: Atom,
                color: "#f59e0b",
                regs: ["NRC 10 CFR 73.54", "DOE O 471.3", "NUREG-1757"],
                receipt: "VSFSM-CR",
                score: 94,
                desc: "MARSSIM dose-rate attestation, ALARA PCM receipts, waste classification proof chain, FSSR submission bundle. Every radiation event stamped before any software can alter it.",
                inventions: ["ALARA PCM", "Dose-Rate CRTA", "FSSR Bundle"],
              },
              {
                name: "Grid / OT Security",
                icon: Zap,
                color: "#06b6d4",
                regs: ["NERC CIP v7", "IEC 62443-3-3", "FERC Orders"],
                receipt: "VSFCR-CR",
                score: 91,
                desc: "Substation sensor attestation, SCADA anomaly governance, V2G charge-cycle receipts, DER sovereignty chain. PCM^RTOS stamps every grid event at interrupt priority.",
                inventions: ["Substation CRTA", "SCADA Governance", "DER Chain"],
              },
              {
                name: "Federal / CMMC",
                icon: Shield,
                color: "#8b5cf6",
                regs: ["CMMC 2.0 L2/L3", "FedRAMP High", "NIST 800-171"],
                receipt: "VSFWL-CR",
                score: 95,
                desc: "110-practice CMMC L2 evidence chain, continuous ATO evidence package, FedRAMP body-of-evidence bundle. Every practice re-derived — not self-reported.",
                inventions: ["110-Practice Map", "cATO Package", "FedRAMP BoE"],
              },
              {
                name: "Healthcare AI",
                icon: Activity,
                color: "#f43f5e",
                regs: ["HIPAA §164", "FDA 21 CFR 11", "SOC2 Type II"],
                receipt: "VSFRM-CR",
                score: 89,
                desc: "AI medical decision receipts, EHR integrity chain, closed-loop glucose governance, BCI hardware interlock. FAM-SFX sensor fusion composes CIED+CGM+PSY receipts.",
                inventions: ["FAM-SFX Fusion", "EHR Chain", "AI Medical Rx"],
              },
              {
                name: "Maritime / AIS",
                icon: Signal,
                color: "#2dd4bf",
                regs: ["MTSA 33 CFR 105", "IMO ISPS Code", "AIS ITU-R M.1371"],
                receipt: "VSFBP-CR",
                score: 87,
                desc: "Vessel identity-transition attestation, port access governance, AIS tamper detection, voyage data recorder integrity. Maritime chain anchored to SecureCommsHub.",
                inventions: ["AIS CRTA", "VDR Integrity", "Port Governance"],
              },
              {
                name: "Defense / ITAR",
                icon: Lock,
                color: "#f97316",
                regs: ["ITAR 22 CFR 120", "EAR 15 CFR 730", "DFARS 252.204-7012"],
                receipt: "VSFMV-CR",
                score: 92,
                desc: "ITAR provenance chain, EAR compliance receipts, SpiderClaw air-gap enforcement, multi-site facility orchestration. Every controlled technical data event receipted.",
                inventions: ["ITAR Provenance", "EAR Chain", "SpiderClaw Gate"],
              },
            ] as const).map((profile, i) => (
              <motion.div
                key={profile.name}
                {...cardReveal(i)}
                className="rounded-2xl border overflow-hidden group hover:scale-[1.015] transition-transform duration-300"
                style={{ background: "#0a0f1e", borderColor: `${profile.color}35` }}
              >
                {/* Card header */}
                <div className="px-6 py-5 border-b" style={{ borderColor: `${profile.color}20`, background: `${profile.color}08` }}>
                  <div className="flex items-center gap-3 mb-3">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center border"
                      style={{ background: `${profile.color}15`, borderColor: `${profile.color}40` }}>
                      <profile.icon className="w-5 h-5" style={{ color: profile.color }} />
                    </div>
                    <div>
                      <div className="font-bold text-white text-base">{profile.name}</div>
                      <div className="text-xs font-mono" style={{ color: `${profile.color}cc` }}>{profile.receipt}</div>
                    </div>
                    {/* Coverage score */}
                    <div className="ml-auto text-right">
                      <div className="text-xl font-black" style={{ color: profile.color }}>{profile.score}%</div>
                      <div className="text-[10px] text-muted-foreground/60">coverage</div>
                    </div>
                  </div>
                  {/* Coverage bar */}
                  <div className="h-1.5 rounded-full bg-white/8 overflow-hidden">
                    <div className="h-full rounded-full transition-all duration-1000"
                      style={{ width: `${profile.score}%`, background: `linear-gradient(to right, ${profile.color}80, ${profile.color})` }} />
                  </div>
                </div>

                {/* Card body */}
                <div className="px-6 py-5">
                  <p className="text-xs text-muted-foreground leading-relaxed mb-4">{profile.desc}</p>
                  {/* Reg tags */}
                  <div className="flex flex-wrap gap-1.5 mb-4">
                    {profile.regs.map(r => (
                      <span key={r} className="text-[10px] font-mono px-2 py-0.5 rounded"
                        style={{ background: `${profile.color}12`, color: `${profile.color}cc`, border: `1px solid ${profile.color}25` }}>
                        {r}
                      </span>
                    ))}
                  </div>
                  {/* Inventions */}
                  <div className="flex flex-wrap gap-1.5">
                    {profile.inventions.map(inv => (
                      <span key={inv} className="text-[10px] font-mono px-2 py-0.5 rounded border border-white/8 text-muted-foreground/70">
                        {inv}
                      </span>
                    ))}
                  </div>
                </div>
              </motion.div>
            ))}
          </div>

          {/* ══ VSFGF-CR FUSION DIAGRAM ══ */}
          <motion.div {...reveal} className="mb-6">
            <div className="flex items-center gap-3 justify-center mb-8">
              <div className="h-px flex-1 max-w-32" style={{ background: "linear-gradient(to right, transparent, #8b5cf650)" }} />
              <span className="text-xs font-mono font-bold text-violet-400 uppercase tracking-widest">02 · VSFGF-CR Governance Fusion</span>
              <div className="h-px flex-1 max-w-32" style={{ background: "linear-gradient(to left, transparent, #8b5cf650)" }} />
            </div>
          </motion.div>

          <motion.div {...reveal} className="rounded-2xl border mb-16 overflow-hidden" style={{ borderColor: "#8b5cf635", background: "#080d1a" }}>
            <div className="px-6 py-5 border-b" style={{ borderColor: "#8b5cf620" }}>
              <p className="text-sm text-muted-foreground max-w-3xl">
                Every vertical site receipt is independent — each optimised for its regulatory framework.
                <span className="text-white font-semibold"> VSFGF-CR</span> binds all active vertical τ_n
                heads into one fusion anchor. <span className="text-white font-semibold">VSFSD-CR</span> is
                the terminal sovereign declaration — one auditor call proves every site, every vertical,
                every chip. VSFGF-CR also accepts QGXGF-CR (Quadradisic Compute) as a sub-receipt —
                Pi sensors and GPU clusters are included in the same declaration.
              </p>
            </div>

            {/* Fusion flow */}
            <div className="px-6 py-10">
              {/* Vertical receipts row */}
              <div className="flex flex-wrap gap-3 justify-center mb-8">
                {[
                  { label: "Nuclear D&D",    receipt: "VSFSM-CR", color: "#f59e0b" },
                  { label: "Grid / OT",      receipt: "VSFCR-CR", color: "#06b6d4" },
                  { label: "Federal CMMC",   receipt: "VSFWL-CR", color: "#8b5cf6" },
                  { label: "Healthcare AI",  receipt: "VSFRM-CR", color: "#f43f5e" },
                  { label: "Maritime",       receipt: "VSFBP-CR", color: "#2dd4bf" },
                  { label: "Defense / ITAR", receipt: "VSFMV-CR", color: "#f97316" },
                  { label: "Pi + HPC",       receipt: "QGXGF-CR", color: "#a855f7" },
                ].map(v => (
                  <div key={v.label} className="flex flex-col items-center gap-2">
                    <div className="text-[10px] font-mono text-muted-foreground/50">{v.label}</div>
                    <div className="px-3 py-1.5 rounded-lg text-xs font-mono font-bold"
                      style={{ background: `${v.color}18`, color: v.color, border: `1px solid ${v.color}40` }}>
                      {v.receipt}
                    </div>
                    <div className="w-px h-6" style={{ background: `${v.color}50` }} />
                    <div className="text-[10px] font-mono text-muted-foreground/40">τₙ</div>
                  </div>
                ))}
              </div>

              {/* Connector */}
              <div className="flex justify-center mb-3">
                <div className="text-[10px] font-mono text-muted-foreground/40 px-4 py-1 rounded border border-white/8">
                  VSFOC-CR · Offline Continuity &nbsp;|&nbsp; VSFUL-CR · Update Liveness
                </div>
              </div>

              {/* VSFGF-CR */}
              <div className="flex justify-center mb-4">
                <div className="flex items-center gap-3">
                  <div className="h-px w-24" style={{ background: "linear-gradient(to right, transparent, #8b5cf650)" }} />
                  <div className="px-6 py-3 rounded-2xl font-bold text-sm font-mono"
                    style={{ background: "#8b5cf620", color: "#a78bfa", border: "1px solid #8b5cf660", boxShadow: "0 0 32px #8b5cf620" }}>
                    VSFGF-CR · Governance Fusion
                  </div>
                  <div className="h-px w-24" style={{ background: "linear-gradient(to left, transparent, #8b5cf650)" }} />
                </div>
              </div>

              {/* Arrow down */}
              <div className="flex justify-center mb-4">
                <div className="flex flex-col items-center gap-1">
                  <div className="w-px h-6" style={{ background: "#8b5cf660" }} />
                  <ChevronRight className="w-4 h-4 rotate-90" style={{ color: "#8b5cf6" }} />
                </div>
              </div>

              {/* VSFSD-CR */}
              <div className="flex justify-center">
                <div className="px-8 py-4 rounded-2xl text-center"
                  style={{ background: "linear-gradient(135deg, #8b5cf615, #06b6d415)", border: "1px solid #8b5cf6", boxShadow: "0 0 60px #8b5cf615" }}>
                  <div className="text-base font-mono font-bold text-violet-300 mb-1">VSFSD-CR</div>
                  <div className="text-sm text-white font-semibold">Sovereign Declaration</div>
                  <div className="text-[10px] font-mono text-muted-foreground/60 mt-1">
                    H(VSFGF) = HMAC(site-key, canon({"{ all vertical τ_n, QGXGF, VSFUL, VSFOC }"}))
                  </div>
                </div>
              </div>
            </div>

            {/* Three-capability footer */}
            <div className="border-t grid grid-cols-1 sm:grid-cols-3 gap-px" style={{ borderColor: "#8b5cf620", background: "#8b5cf620" }}>
              {[
                { icon: Globe, color: "#f43f5e", title: "White-Label (VSFWL-CR)", body: "Friend's brand anchored on chain. No GP marks visible. Your domain, your archive name, your logo — cryptographically yours." },
                { icon: WifiOff, color: "#06b6d4", title: "Air-Gap Bundle (VSFBP-CR + VSFUL-CR)", body: "VSFBP-CR seals the bundle provenance. VSFUL-CR proves the update pipeline is live. Auditors verify offline — no GP infrastructure." },
                { icon: GitMerge, color: "#8b5cf6", title: "Multi-Site (VSFMV-CR)", body: "N facilities orchestrated from one VSFMV-CR head. Add a site; it joins the declaration. Remove one; the chain narrows. No re-architecture." },
              ].map(c => (
                <div key={c.title} className="px-6 py-5" style={{ background: "#080d1a" }}>
                  <div className="flex items-center gap-2 mb-2">
                    <c.icon className="w-4 h-4" style={{ color: c.color }} />
                    <span className="text-xs font-bold text-white">{c.title}</span>
                  </div>
                  <p className="text-xs text-muted-foreground leading-relaxed">{c.body}</p>
                </div>
              ))}
            </div>
          </motion.div>

          {/* ══ 10 INVENTION STRIP ══ */}
          <motion.div {...reveal} className="mb-6">
            <div className="flex items-center gap-3 justify-center mb-8">
              <div className="h-px flex-1 max-w-32" style={{ background: "linear-gradient(to right, transparent, #8b5cf650)" }} />
              <span className="text-xs font-mono font-bold text-violet-400 uppercase tracking-widest">03 · FAM-VSF Patent Chain — 10 Inventions</span>
              <div className="h-px flex-1 max-w-32" style={{ background: "linear-gradient(to left, transparent, #8b5cf650)" }} />
            </div>
          </motion.div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-10">
            {[
              { code: "VSFSM-CR", gp: "GP-#1563", color: "#f59e0b", title: "Site Mesh Receipt" },
              { code: "VSFCR-CR", gp: "GP-#1564", color: "#06b6d4", title: "Cross-Vertical Receipt" },
              { code: "VSFWL-CR", gp: "GP-#1565", color: "#f43f5e", title: "White-Label Receipt" },
              { code: "VSFRM-CR", gp: "GP-#1566", color: "#8b5cf6", title: "Regulatory Map Receipt" },
              { code: "VSFBP-CR", gp: "GP-#1567", color: "#2dd4bf", title: "Bundle Provenance" },
              { code: "VSFMV-CR", gp: "GP-#1568", color: "#f97316", title: "Multi-Site Verification" },
              { code: "VSFUL-CR", gp: "GP-#1569", color: "#4ade80", title: "Update Liveness" },
              { code: "VSFOC-CR", gp: "GP-#1570", color: "#818cf8", title: "Offline Continuity" },
              { code: "VSFGF-CR", gp: "GP-#1571", color: "#a855f7", title: "Governance Fusion" },
              { code: "VSFSD-CR", gp: "GP-#1572", color: "#8b5cf6", title: "Sovereign Declaration" },
            ].map((inv, i) => (
              <motion.div key={inv.code} {...cardReveal(i)}
                className="rounded-xl p-3 border" style={{ background: "#060b18", borderColor: `${inv.color}40` }}>
                <div className="text-[11px] font-mono font-bold mb-1" style={{ color: inv.color }}>{inv.code}</div>
                <div className="text-[10px] text-muted-foreground/80 leading-snug mb-1">{inv.title}</div>
                <div className="text-[10px] font-mono text-muted-foreground/40">{inv.gp}</div>
                <div className="flex items-center gap-1 mt-2">
                  <div className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                  <span className="text-[10px] font-mono text-emerald-400">submitted</span>
                </div>
              </motion.div>
            ))}
          </div>

          {/* ══ FULL SPEC CTA ══ */}
          <motion.div
            {...reveal}
            className="text-center pt-4"
          >
            <div className="inline-flex flex-col items-center gap-4">
              <p className="text-sm text-muted-foreground max-w-xl">
                The full interactive specification — site profile selector, chain activation grid,
                regulatory coverage bars, VSFGF-CR fusion diagram, white-label config panel,
                and compute tier bridge — lives at the Sovereign Site Composer.
              </p>
              <div className="flex flex-wrap gap-3 justify-center">
                <a
                  href="/sovereign-site-composer"
                  className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-base transition-all hover:scale-105"
                  style={{
                    background: "linear-gradient(135deg, #8b5cf6, #06b6d4)",
                    color: "white",
                    boxShadow: "0 0 40px #8b5cf630",
                  }}
                >
                  <Layers className="w-5 h-5" />
                  Open Sovereign Site Composer →
                </a>
                <a
                  href="/site-composer-preview"
                  className="inline-flex items-center gap-2 px-6 py-4 rounded-xl font-bold text-sm border transition-all hover:scale-105"
                  style={{ borderColor: "#8b5cf660", color: "#c4b5fd", background: "#8b5cf610" }}
                  data-testid="hub-site-composer-preview-link"
                >
                  <MonitorPlay className="w-4 h-4" />
                  Preview your white-label deployment
                </a>
                <a
                  href="/gp-friends"
                  className="inline-flex items-center gap-2 px-6 py-4 rounded-xl font-bold text-sm border transition-all hover:scale-105"
                  style={{ borderColor: "#f43f5e60", color: "#f43f5e", background: "#f43f5e10" }}
                >
                  <Heart className="w-4 h-4" />
                  Become a GP Friend
                </a>
              </div>
              <p className="text-[11px] font-mono text-muted-foreground/40">
                FAM-VSF · GP-#1563–#1572 · PCM-DCCCCLIII–DCCCCLXII · All submissions 2026-07-31
              </p>
            </div>
          </motion.div>

        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          HOME NETWORK SOVEREIGNTY — FAM-HNS
          FAM-HNS · GP-#1613–#1622 · VSF × MNT bridge · Grandma Mode
          Full OSI stack + IDMZ for home network cybersecurity
      ════════════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden border-b" style={{ borderColor: "#0f2323", background: "#030d0d" }}>
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/3 w-[700px] h-[300px] rounded-full opacity-[0.10] blur-3xl"
               style={{ background: "radial-gradient(ellipse, #14b8a6, transparent)" }} />
          <div className="absolute bottom-0 right-1/4 w-[400px] h-[240px] rounded-full opacity-[0.07] blur-3xl"
               style={{ background: "radial-gradient(ellipse, #8b5cf6, transparent)" }} />
        </div>
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 pt-14 sm:pt-18 pb-14 sm:pb-20">
          <motion.div {...reveal} className="flex flex-wrap items-center justify-center gap-2 mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: "#14b8a618", border: "1px solid #14b8a650", color: "#14b8a6" }}>
              <span className="w-1.5 h-1.5 rounded-full animate-pulse" style={{ background: "#14b8a6" }} />
              NEW · Home Network Sovereignty
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: "#8b5cf615", border: "1px solid #8b5cf640", color: "#8b5cf6" }}>
              FAM-HNS · GP-#1613–#1622
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: "#06b6d415", border: "1px solid #06b6d440", color: "#06b6d4" }}>
              VSF × MNT Bridge
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: "#ec489915", border: "1px solid #ec489940", color: "#ec4899" }}>
              Grandma Mode · HNSGM-CR
            </span>
          </motion.div>

          <motion.div {...reveal} className="max-w-4xl mx-auto text-center mb-10">
            <h2 className="text-3xl sm:text-4xl font-display font-bold mb-4">
              Home Network{" "}
              <span style={{ color: "#14b8a6" }}>Sovereignty</span>
            </h2>
            <p className="text-base text-slate-400 leading-relaxed mb-2">
              Bridges <span style={{ color: "#8b5cf6" }}>Sovereign Site Composer (FAM-VSF)</span> and{" "}
              <span style={{ color: "#14b8a6" }}>MINT Networking (FAM-MNT)</span> across the full OSI
              stack — Layer 1 physical wire through Layer 7 application protocol — with an Industrial DMZ
              for home network cybersecurity. Every layer carries its own GP receipt. Grandma Mode
              translates every cryptographic event into plain English and provides a one-button
              emergency lockdown that immediately notifies the family guardian.
            </p>
            <p className="text-sm font-mono" style={{ color: "#14b8a6bb" }}>
              HNSVB-CR · HNSL1-CR · HNSL2-CR · HNSZN-CR · HNSL47-CR · HNSIOT-CR · HNSGM-CR · HNSTL-CR · HNSGF-CR · HNSSD-CR
            </p>
          </motion.div>

          {/* Key capabilities grid */}
          <motion.div {...reveal} className="grid sm:grid-cols-3 gap-4 mb-10 max-w-5xl mx-auto">
            {[
              { color: "#14b8a6", title: "OSI L1–L7 + IDMZ", receipt: "HNSZN-CR",
                body: "Two-firewall true Industrial DMZ at L3. Each layer (physical → application) carries its own receipt hash. No rogue device can cross the IDMZ without a GP-signed policy." },
              { color: "#ec4899", title: "Grandma Mode", receipt: "HNSGM-CR",
                body: "Traffic-light posture indicator. Plain-language alert translations. One-button emergency lockdown with immediate family guardian notification." },
              { color: "#f59e0b", title: "Three-VLAN IoT Isolation", receipt: "HNSL2-CR",
                body: "IoT VLAN (100) / Personal VLAN (1) / Trusted VLAN (10). A compromised smart TV cannot reach Grandma's laptop. MAC allowlist enforces device registration." },
            ].map((card, i) => (
              <div key={i} className="rounded-xl border p-5" style={{ background: "#061212", borderColor: `${card.color}25` }}>
                <div className="text-xs font-mono mb-2" style={{ color: card.color }}>{card.receipt}</div>
                <div className="font-bold text-sm mb-2">{card.title}</div>
                <p className="text-xs text-slate-500 leading-relaxed">{card.body}</p>
              </div>
            ))}
          </motion.div>

          <motion.div {...reveal} className="text-center">
            <a href="/home-network-sovereignty"
               className="inline-flex items-center gap-2.5 px-7 py-3 rounded-xl font-bold text-sm transition-all hover:scale-105"
               style={{
                 background: "linear-gradient(135deg, #14b8a6, #06b6d4)",
                 color: "#030d0d",
                 boxShadow: "0 0 28px #14b8a630",
               }}>
              <span>Explore Home Network Sovereignty →</span>
            </a>
            <p className="text-[11px] font-mono text-slate-700 mt-4">
              FAM-HNS · GP-#1613–#1622 · VSF × MNT · Grandma Mode · IDMZ · All submissions 2026-08-01
            </p>
          </motion.div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          Sovereign Composer — FAM-SCO Change Order Process & Software Agreement
          Brand change process · Non-TM orchestrating authority for white-label
      ════════════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden border-b" style={{ borderColor: "#1a1c38", background: "#06060f" }}>
        {/* Ambient glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/3 w-[600px] h-[300px] rounded-full opacity-[0.10] blur-3xl"
               style={{ background: "radial-gradient(ellipse, #6366f1, transparent)" }} />
          <div className="absolute bottom-0 right-1/4 w-[400px] h-[240px] rounded-full opacity-[0.07] blur-3xl"
               style={{ background: "radial-gradient(ellipse, #8b5cf6, transparent)" }} />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-10 sm:pt-14 pb-12 sm:pb-16">

          {/* ── Badge row ── */}
          <motion.div {...reveal} className="flex flex-wrap items-center justify-center gap-2 mb-8">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono font-bold uppercase tracking-widest"
                  style={{ background: "#6366f118", border: "1px solid #6366f150", color: "#6366f1" }}>
              <Layers className="h-3.5 w-3.5" />
              Sovereign Composer
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: "#8b5cf615", border: "1px solid #8b5cf640", color: "#8b5cf6" }}>
              FAM-SCO · GP-#1603–#1612
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-mono uppercase tracking-widest"
                  style={{ background: "#22c55e15", border: "1px solid #22c55e40", color: "#22c55e" }}>
              <CheckCircle2 className="h-3 w-3" />
              10 inventions · submitted
            </span>
          </motion.div>

          {/* ── Headline ── */}
          <motion.div {...reveal} className="text-center mb-4">
            <h2 className="text-3xl sm:text-5xl font-display font-bold leading-tight">
              The Brand <span style={{ color: "#6366f1" }}>Change Process</span>
            </h2>
            <p className="mt-3 text-base sm:text-lg text-slate-300/80 max-w-3xl mx-auto leading-relaxed">
              The Sovereign Composer is the orchestrating authority for every white-label Change Order
              and Software Agreement. No patch applies. No config changes. No rollbacks — without
              a GP-approved cryptographic receipt.
            </p>
          </motion.div>

          {/* ── 7-step CO pipeline (horizontal flow) ── */}
          <motion.div {...reveal} className="mt-10 mb-10">
            <div className="hidden sm:flex items-center justify-center gap-0">
              {[
                { step: "01", label: "Draft",      color: "#6366f1" },
                { step: "02", label: "Submitted",  color: "#8b5cf6" },
                { step: "03", label: "Review",     color: "#06b6d4" },
                { step: "04", label: "Approved",   color: "#22c55e" },
                { step: "05", label: "Patch",      color: "#f59e0b" },
                { step: "06", label: "Verified",   color: "#22c55e" },
                { step: "07", label: "Archived",   color: "#60a5fa" },
              ].map((s, i, arr) => (
                <div key={i} className="flex items-center">
                  <div className="flex flex-col items-center gap-1.5">
                    <div className="w-10 h-10 rounded-full flex items-center justify-center font-mono text-xs font-bold border-2"
                         style={{ borderColor: s.color, color: s.color, background: `${s.color}15` }}>
                      {s.step}
                    </div>
                    <span className="text-[11px] font-semibold" style={{ color: s.color }}>{s.label}</span>
                  </div>
                  {i < arr.length - 1 && (
                    <ChevronRight className="w-5 h-5 mx-1 text-slate-600 shrink-0" />
                  )}
                </div>
              ))}
            </div>
            {/* Mobile: condensed list */}
            <div className="sm:hidden grid grid-cols-4 gap-2">
              {[
                { step: "01", label: "Draft",    color: "#6366f1" },
                { step: "02", label: "Submit",   color: "#8b5cf6" },
                { step: "03", label: "Review",   color: "#06b6d4" },
                { step: "04", label: "Approve",  color: "#22c55e" },
                { step: "05", label: "Patch",    color: "#f59e0b" },
                { step: "06", label: "Verify",   color: "#22c55e" },
                { step: "07", label: "Archive",  color: "#60a5fa" },
              ].map((s, i) => (
                <div key={i} className="rounded-lg border p-2.5 text-center"
                     style={{ borderColor: `${s.color}40`, background: `${s.color}10` }}>
                  <div className="font-mono text-[10px] font-bold" style={{ color: s.color }}>{s.step}</div>
                  <div className="text-[11px] font-semibold" style={{ color: s.color }}>{s.label}</div>
                </div>
              ))}
            </div>
          </motion.div>

          {/* ── Receipt chain strip ── */}
          <motion.div {...reveal} className="flex flex-wrap justify-center gap-2 mb-8">
            {["SCOID-CR", "SCOAG-CR", "SCOCO-CR", "SCOSK-CR", "SCOPS-CR", "SCOVF-CR", "SCOST-CR", "SCOAR-CR", "→", "SCOGF-CR"].map((t, i) => (
              <span key={i}
                    className={`text-[11px] font-mono px-2.5 py-1 rounded-md ${t === "→" ? "text-slate-600" : ""}`}
                    style={t !== "→" ? { background: "#6366f118", color: "#6366f1", border: "1px solid #6366f140" } : {}}>
                {t}
              </span>
            ))}
          </motion.div>

          {/* ── Key capability cards ── */}
          <div className="grid sm:grid-cols-3 gap-4 mb-10">
            {[
              {
                icon: FileText,
                color: "#8b5cf6",
                title: "Software Agreement Gate",
                body: "Every Partner signs a hash-anchored Software Agreement (SCOAG-CR) at onboarding. Every CO embeds that hash. Scope creep or unauthorized changes are structurally impossible — the Composer rejects any CO referencing an outdated agreement.",
              },
              {
                icon: GitMerge,
                color: "#6366f1",
                title: "Change Order Orchestration",
                body: "7-stage lifecycle: Draft → Submitted → Review → Approved → Patch Issued → Verified → Archived. Every stage issues a distinct receipt. No stage can be skipped. Rollbacks also require a CO — partners cannot silently revert.",
              },
              {
                icon: Shield,
                color: "#06b6d4",
                title: "Governance Fusion",
                body: "SCOGF-CR fuses all 10 receipts into one partner-specific posture hash, keyed to the deployment identity. This is what gets embedded into ATO packages, audit reports, and third-party verifications.",
              },
            ].map(({ icon: Icon, color, title, body }, i) => (
              <motion.div
                key={i}
                {...reveal}
                transition={{ delay: i * 0.07 }}
                className="rounded-xl border p-5"
                style={{ background: "#0b0c1e", borderColor: "#1a1c38" }}
              >
                <div className="w-8 h-8 rounded-lg flex items-center justify-center mb-3"
                     style={{ background: `${color}18`, border: `1px solid ${color}40` }}>
                  <Icon className="w-4 h-4" style={{ color }} />
                </div>
                <div className="font-semibold text-sm mb-2">{title}</div>
                <div className="text-xs text-slate-400/80 leading-relaxed">{body}</div>
              </motion.div>
            ))}
          </div>

          {/* ── CTA ── */}
          <motion.div {...reveal} className="flex flex-wrap gap-3 justify-center">
            <a
              href="/sovereign-composer"
              className="inline-flex items-center gap-2 px-8 py-4 rounded-xl font-bold text-base transition-all hover:scale-105"
              style={{
                background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                color: "white",
                boxShadow: "0 0 36px #6366f130",
              }}
            >
              <Layers className="w-5 h-5" />
              Open Sovereign Composer →
            </a>
            <a
              href="/white-label-governance"
              className="inline-flex items-center gap-2 px-6 py-4 rounded-xl font-bold text-sm border transition-all hover:scale-105"
              style={{ borderColor: "#8b5cf660", color: "#8b5cf6", background: "#8b5cf610" }}
            >
              <GitMerge className="w-4 h-4" />
              WL Governance Inbox
            </a>
          </motion.div>

          <p className="text-center text-[11px] font-mono mt-4" style={{ color: "#6366f160" }}>
            FAM-SCO · GP-#1603–#1612 · SCOID-CR through SCOSD-CR · Patent applications submitted 2026-08-01
          </p>

        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          DOE × BFS × GP — Public Showcase / Service Announcement
          "PCM^RTOS Nuclear Governance Arrives at the Department of Energy"
          Process in motion — pipeline animation — capability ticker
      ════════════════════════════════════════════════════════════════════ */}
      <section className="relative overflow-hidden border-b border-primary/20 bg-[#020d08]">
        {/* Grid backdrop */}
        <div className="absolute inset-0 opacity-[0.06] pointer-events-none">
          <PcmCellGrid />
        </div>
        {/* Ambient glow */}
        <div className="pointer-events-none absolute inset-0">
          <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[900px] h-[380px] rounded-full bg-primary/8 blur-3xl" />
          <div className="absolute bottom-0 right-0 w-[480px] h-[280px] rounded-full bg-[#818CF8]/6 blur-3xl" />
          <div className="absolute bottom-0 left-0 w-[360px] h-[200px] rounded-full bg-[#EF4444]/5 blur-3xl" />
        </div>

        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-7 sm:pt-11 pb-10 sm:pb-14">

          {/* ── Broadcast badge row ── */}
          <motion.div
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="flex flex-wrap items-center justify-center gap-2 mb-7"
          >
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-500/15 border border-amber-500/40 text-amber-400 text-[11px] font-mono font-bold uppercase tracking-widest">
              <span className="w-2 h-2 rounded-full bg-amber-500 animate-pulse shrink-0" />
              Contract Pending · DOE Deployment Ready
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/12 border border-cyan-500/35 text-cyan-400 text-[11px] font-mono uppercase tracking-widest">
              <Navigation className="h-3.5 w-3.5" />
              Autonomous Drones · FAM-DAC
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-rose-500/12 border border-rose-500/35 text-rose-400 text-[11px] font-mono uppercase tracking-widest">
              <Heart className="h-3 w-3" />
              Character · FAM-CTF
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-primary text-[11px] font-mono uppercase tracking-widest">
              <Building2 className="h-3.5 w-3.5" />
              Brown Federal Services
            </span>
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#818CF8]/12 border border-[#818CF8]/35 text-[#818CF8] text-[11px] font-mono uppercase tracking-widest">
              Guardian Posse™
            </span>
          </motion.div>

          {/* ── Main headline ── */}
          <motion.div
            initial={{ opacity: 0, y: 22 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.58, delay: 0.08 }}
            className="text-center mb-3"
          >
            <h2 className="text-3xl sm:text-5xl font-display font-bold leading-tight text-foreground">
              PCM<sup className="text-xl align-super">RTOS</sup> Nuclear Governance<br />
              <span className="text-primary">+ Autonomous Drone Command</span>
            </h2>
            <p className="mt-3 text-base sm:text-lg font-semibold text-rose-400/90 italic font-display">
              "Not Agreeable. <span className="text-white not-italic">Aligned.</span>"
              <span className="ml-2 text-slate-500 text-sm not-italic font-normal font-sans">— Character of True Friendship</span>
            </p>
          </motion.div>

          {/* ── Sub ── */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.55, delay: 0.2 }}
            className="text-center text-base sm:text-lg text-muted-foreground max-w-3xl mx-auto mb-8 leading-relaxed"
          >
            The complete Guardian Posse capability stack — VeriGate-sealed receipts, offline air-gap sovereign relay,
            Nucleus post-quantum compression, autonomous drone communications governance (FAM-DAC), and the first
            cryptographic values-alignment chain in AI governance (FAM-CTF) — ready for deployment into DOE program
            offices by Brown Federal Services. Contract in process.
            <span className="block mt-2 text-xs font-mono text-primary/75">
              PCM^RTOS · FAM-DAC · FAM-CTF · FAM-GGA · NRC 10 CFR 73.54 · CMMC L2 · FedRAMP Moderate · 890 patents · GP-#1–#1218
            </span>
          </motion.p>

          {/* ── Deployment pipeline (process in motion) ── */}
          <DoeDeploymentPipeline />

          {/* ── LINAC Medical Mission PSA ── */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.42 }}
            className="rounded-2xl border border-fuchsia-500/25 bg-fuchsia-500/4 px-6 py-5 mb-6 flex flex-col sm:flex-row items-start sm:items-center gap-4"
          >
            <div className="p-3 rounded-xl bg-fuchsia-500/12 border border-fuchsia-500/25 shrink-0">
              <Radiation className="h-5 w-5 text-fuchsia-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-widest text-fuchsia-500/70 mb-1">
                FAM-LCC · Medical Mission PSA · GP-#1171–#1178
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                The first governance chain that seals every LINAC beam pulse before it reaches a patient.
                BPG-CR, LCBC-CR, LCIL-CR — <em className="text-fuchsia-300">every photon cryptographically witnessed</em>.
                PCM<sup className="text-[0.55em]">rtos</sup> at the isocenter.
              </p>
            </div>
            <button
              onClick={() => setLinacPsaOpen(true)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-fuchsia-500/35 text-fuchsia-300 text-xs font-bold hover:bg-fuchsia-500/12 transition-colors whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(217,70,239,0.15)]"
            >
              <Radiation className="h-3.5 w-3.5 animate-pulse" />
              Medical Mission PSA — Every Photon Sealed · BROADCAST
            </button>
          </motion.div>

          {/* ── FAM-VGS VeriGate Sovereign Bridge ── */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.44 }}
            className="rounded-2xl border px-6 py-5 mb-4 flex flex-col sm:flex-row items-start sm:items-center gap-4"
            style={{ borderColor: "#22c55e30", background: "#22c55e04" }}
          >
            <div className="p-3 rounded-xl shrink-0" style={{ background: "#22c55e15", border: "1px solid #22c55e30" }}>
              <GitMerge className="h-5 w-5" style={{ color: "#22c55e" }} />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-widest mb-1" style={{ color: "#22c55e70" }}>
                FAM-VGS · GP-#1623–#1632 · VSF × VTG × VG2 × SCO
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                <em className="text-emerald-300">Blockchain on blockchain with codewords.</em>{" "}
                Each chain's terminal declaration becomes a codeword (Ω₁–Ω₄).{" "}
                VeriGate² Gate A (7-layer structural) + Gate B (6-layer semantic) re-run on the
                Sovereign Site Composer output. <span className="font-semibold text-emerald-300">10 inventions. 4 chains. One meta-chain root.</span>
              </p>
            </div>
            <a
              href="/verigate-sovereign-bridge"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border text-xs font-bold hover:opacity-90 transition-colors whitespace-nowrap shrink-0"
              style={{ borderColor: "#22c55e40", color: "#22c55e", background: "#22c55e08",
                       boxShadow: "0 0 16px rgba(34,197,94,0.15)" }}
            >
              <GitMerge className="h-3.5 w-3.5" />
              VeriGate Sovereign Bridge · VGSSD-CR
            </a>
          </motion.div>

          {/* ── VeriGate² Dual Gate ── */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.46 }}
            className="rounded-2xl border border-violet-500/30 bg-violet-500/5 px-6 py-5 mb-6 flex flex-col sm:flex-row items-start sm:items-center gap-4"
          >
            <div className="p-3 rounded-xl bg-violet-500/15 border border-violet-500/30 shrink-0">
              <ShieldCheck className="h-5 w-5 text-violet-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-widest text-violet-400/70 mb-1">
                FAM-VG2 · VeriGate² Dual Gate · GP-#1272–#1279
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Two independent mathematical gates — <em className="text-violet-300">Gate A: 7-layer structural integrity</em> and{" "}
                <em className="text-violet-300">Gate B: 6-layer semantic coherence</em> — bound by a cryptographic handshake.
                Five verdict states. Any data format. <span className="text-violet-300 font-semibold">No ambiguity.</span>
              </p>
            </div>
            <a
              href="/guardianposse-grid/verigate-squared"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-violet-500/40 text-violet-300 text-xs font-bold hover:bg-violet-500/15 transition-colors whitespace-nowrap shrink-0 shadow-[0_0_16px_rgba(139,92,246,0.18)]"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              VeriGate² — Dual Gate Active · VERIFIED²
            </a>
          </motion.div>

          {/* ── Capability ticker ── */}
          <DoeTicker />

          {/* ── Capability pillars strip ── */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.45 }}
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 mb-6"
          >
            {[
              { icon: Atom,       color: "#00C8A0", label: "Nuclear Governance",  sub: "PCM^RTOS chain" },
              { icon: Navigation, color: "#22d3ee", label: "Drone Command",       sub: "FAM-DAC · 8 receipts" },
              { icon: Zap,        color: "#34D399", label: "Evidence Collection",  sub: "FAM-EVC · Verified" },
              { icon: Network,    color: "#a78bfa", label: "Agent Chain",         sub: "FAM-GGA · Gov^rnd" },
              { icon: Radio,      color: "#60A5FA", label: "Sovereign Comms",     sub: "Air-gap · relay" },
              { icon: ShieldCheck,color: "#34D399", label: "DOE Readiness",       sub: "10 CFR compliance" },
            ].map(({ icon: Icon, color, label, sub }) => (
              <div
                key={label}
                className="flex flex-col items-center text-center p-3 rounded-xl border border-white/8 bg-white/[0.03] hover:border-white/15 transition-colors"
              >
                <div className="p-2 rounded-lg mb-2" style={{ background: `${color}15` }}>
                  <Icon className="h-4 w-4" style={{ color }} />
                </div>
                <div className="text-[11px] font-bold text-foreground mb-0.5">{label}</div>
                <div className="text-[10px] text-muted-foreground">{sub}</div>
              </div>
            ))}
          </motion.div>

          {/* ── Evidence Collection brand callout ── */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.5 }}
            className="rounded-2xl border border-emerald-500/20 bg-emerald-500/4 px-6 py-5 mb-6 flex flex-col sm:flex-row items-start sm:items-center gap-4"
          >
            <div className="p-3 rounded-xl bg-emerald-500/12 border border-emerald-500/25 shrink-0">
              <Zap className="h-5 w-5 text-emerald-400" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-mono text-[10px] uppercase tracking-widest text-emerald-500/70 mb-1">
                FAM-EVC · Evidence Collection Chain · GP-#1448–#1462
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Capture control evidence instantly — no secrets, no confidential data, only{" "}
                <em>re-derivable proof</em>. Every artifact is hash-sealed, receipted via
                SpiderClaw, and verifiable offline. Evidence speaks.{" "}
                <em className="text-emerald-300">Surveillance stays out.</em>
              </p>
            </div>
            <a
              href="/ai-governance-evidence/collect"
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/30 text-emerald-300 text-xs font-semibold hover:bg-emerald-500/10 transition-colors whitespace-nowrap shrink-0"
            >
              Evidence Collection
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          </motion.div>

          {/* ── CTA row ── */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.6 }}
            className="flex flex-wrap gap-3 justify-center"
          >
            <a
              href="/services"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg bg-primary text-background font-bold text-sm hover:opacity-90 transition-opacity"
            >
              <Server className="h-4 w-4" />
              Full Capability · 15 Services
            </a>
            <a
              href="/kojie-tools/products"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-primary/40 text-primary font-bold text-sm hover:bg-primary/10 hover:border-primary/70 transition-all"
            >
              <Boxes className="h-4 w-4" />
              GP Products
            </a>
            <a
              href="/drone-command"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-cyan-500/40 text-cyan-400 font-semibold text-sm hover:border-cyan-500/70 hover:bg-cyan-500/8 transition-colors"
            >
              <Navigation className="h-4 w-4" />
              Drone Command Hub
            </a>
            <a
              href="https://brownfederalservices.com"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-[#818CF8]/40 text-[#818CF8] font-semibold text-sm hover:border-[#818CF8]/70 transition-colors"
            >
              <Building2 className="h-4 w-4" />
              Brown Federal Services
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
            <a
              href="/guardian-posse-grid/secure-comms"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-lg border border-border/50 text-muted-foreground font-semibold text-sm hover:border-primary/40 hover:text-foreground transition-colors"
            >
              Secure Comms Hub
              <ArrowUpRight className="h-4 w-4" />
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── Hero ── */}
      <section className="relative overflow-hidden border-b border-border/50">
        <PcmCellGrid />
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-primary/10 via-transparent to-transparent" />
        <div className="relative mx-auto max-w-6xl px-6 py-20 sm:py-28 text-center">
          <motion.div {...reveal}>
            <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/5 px-4 py-1.5 text-sm text-primary mb-6">
              <Sparkles className="h-3.5 w-3.5" />
              Critical Infrastructure · AI Governance · Cybersecurity
            </div>
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              className="mx-auto mb-6 h-28 w-28 sm:h-36 sm:w-36 object-contain drop-shadow-[0_0_32px_rgba(56,189,248,0.30)]"
            />
            <h1 className="text-4xl sm:text-6xl font-display font-bold tracking-tight text-foreground">
              Guardian Posse<span className="text-primary">™</span>
            </h1>
            <p className="mt-3 text-sm sm:text-base font-semibold text-foreground/80 tracking-wide font-mono uppercase">
              Critical Infrastructure AI Governance
            </p>
            <p className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed">
              Every AI inference sealed by a cryptographic receipt chain. Every
              cybersecurity posture independently verified. Every compliance claim
              independently re-derived — not reported, not approximated.{" "}
              <span className="text-foreground font-medium">Guardian Posse, LLC.</span>
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
              {[
                "FAM-AG receipt chain",
                "CMMC · NIST AI RMF · EU AI Act",
                "900+ inventions filed",
                "12-agent AI hive mind",
              ].map((s) => (
                <span key={s} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-primary" />
                  {s}
                </span>
              ))}
            </div>

            {/* ── AIGoverner^RTOS mission strip ── */}
            <div className="mt-10 mx-auto max-w-3xl text-left space-y-4">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Shield className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-cyan-400 border border-cyan-500/30 bg-cyan-500/10 px-2.5 py-1 rounded-full">
                  AIGoverner<sup>RTOS</sup>
                </span>
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-violet-400 border border-violet-500/30 bg-violet-500/10 px-2.5 py-1 rounded-full">
                  QuadRadisic Governer
                </span>
                <span className="text-xs font-mono font-bold uppercase tracking-widest text-emerald-400 border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 rounded-full">
                  12-Agent Hive Mind
                </span>
                <span className="text-xs font-mono text-muted-foreground/60 uppercase tracking-widest">
                  FAM-GPGV/QD/QS/QM · GP-#544–#894 · 900+ inventions total
                </span>
              </div>
              <p className="text-sm text-foreground/85 leading-relaxed">
                Inside a data center, nuclear facility, or critical infrastructure control system, AI makes
                thousands of decisions per second — too fast for human review.{" "}
                <strong className="text-foreground">AIGoverner</strong> fields{" "}
                <strong className="text-foreground">twelve specialized agents operating as a synchronized hive mind</strong>{" "}
                — each expert in a distinct compliance domain — and routes every AI output through four policy slots
                before it reaches the controlled system:{" "}
                <span className="text-cyan-400 font-semibold">TSOV</span> (Task Sovereignty),{" "}
                <span className="text-cyan-400 font-semibold">ISRI</span> (ISR Integrity),{" "}
                <span className="text-cyan-400 font-semibold">MSOV</span> (Memory Sovereignty), and{" "}
                <span className="text-cyan-400 font-semibold">TPRF</span> (Temporal Proof).{" "}
                GP Governer councils all twelve agents and produces a{" "}
                <span className="text-violet-400 font-semibold">GPGV-CR master receipt</span>{" "}
                that chains every agent verdict. If any slot fails,{" "}
                <strong className="text-foreground">AIGoverner kills the output</strong>. Not logs it.
                Kills it. Then stamps a cryptographic receipt. That is governance at hardware speed — not after the fact.
              </p>
              <div className="grid grid-cols-2 gap-y-1.5 gap-x-4 text-[11px] font-mono">
                <div className="flex items-center gap-1.5 text-foreground/65">
                  <span className="h-1.5 w-1.5 rounded-full bg-cyan-400 shrink-0" />
                  Maritime: NMEA 0183/2000 · VDR · Bridge auth
                </div>
                <div className="flex items-center gap-1.5 text-foreground/65">
                  <span className="h-1.5 w-1.5 rounded-full bg-violet-400 shrink-0" />
                  FIPS 140-3 boundary · Key isolation (FAM-FB)
                </div>
                <div className="flex items-center gap-1.5 text-foreground/65">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" />
                  Safety: Stack kill · Fault lockout · Process isolation
                </div>
                <div className="flex items-center gap-1.5 text-foreground/65">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                  VxWorks · QNX · FreeRTOS · SafeRTOS targets
                </div>
              </div>
              <div className="flex flex-wrap gap-3 pt-1">
                <a
                  href="/guardianposse-grid/aigoverner-rtos"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-400 hover:text-cyan-300 transition-colors"
                >
                  <Cpu className="w-3.5 h-3.5" />
                  AIGoverner RTOS Platform
                  <ArrowUpRight className="w-3 h-3" />
                </a>
                <a
                  href="/guardianposse-grid/on-prem-deploy"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-violet-400 hover:text-violet-300 transition-colors"
                >
                  <Network className="w-3.5 h-3.5" />
                  On-Prem + Offline Models
                  <ArrowUpRight className="w-3 h-3" />
                </a>
                <a
                  href="/guardianposse-grid/pcm-testbed"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                >
                  <Globe className="w-3.5 h-3.5" />
                  PCM^RTOS · 110 live proofs
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              </div>
            </div>

            {/* ── CTAs ── */}
            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <div className="flex flex-col rounded-xl border border-primary/30 bg-primary/5 overflow-hidden min-w-[190px]">
                <a
                  href="/family"
                  className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/12 transition-colors border-b border-primary/20"
                >
                  <Heart className="w-3.5 h-3.5 shrink-0" />
                  Our Mission
                  <ArrowRight className="w-3.5 h-3.5 ml-auto" />
                </a>
                <a
                  href="/team"
                  className="flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/12 transition-colors"
                >
                  <Users className="w-3.5 h-3.5 shrink-0" />
                  Meet the Team
                  <ArrowRight className="w-3.5 h-3.5 ml-auto" />
                </a>
              </div>
              <a
                href="#products"
                className="inline-flex items-center gap-2 rounded-lg border border-border bg-muted/10 px-6 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all"
              >
                Guardian QS{" "}
                <span className="font-mono text-[10px] tracking-widest leading-none">
                  PCM<sup className="text-[8px] tracking-widest">RTOS</sup>
                </span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <DonateButton />
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Pi³ × SpiderClaw™ OT/IT Governance ── */}
      <section className="border-b border-primary/15 bg-gradient-to-r from-primary/5 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-6">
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
                  <div className="text-[10px] font-mono uppercase tracking-widest text-primary mb-0.5">OT/IT Governance · FAM-PCT GP-#1264–#1271 · FAM-SC2</div>
                  <p className="text-sm text-foreground font-bold">
                    Pi³ <span className="text-primary">×</span> SpiderClaw™ — Full End-to-End OT/IT Governance Stack
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                    Raspberry Pi field agents plug into any OT/IT network. SpiderClaw™ runs on-device as the local AI governance agent.
                    Nucleus Hub aggregates the signed chain. Submarine, sub-sea &amp; air-gap ready — small device, super server power.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-primary/15 border border-primary/30 text-primary font-bold rounded-lg font-mono text-xs uppercase tracking-widest group-hover:bg-primary/25 transition-all whitespace-nowrap">
                <Radio className="w-4 h-4" />
                View Architecture
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["GP-#1264–#1271 FAM-PCT", "SpiderClaw™ V2", "Nucleus Testbed", "Air-Gap Relay", "Sub-Sea / Sub Ready", "DARPA Edge AI"].map(tag => (
                <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-primary/8 border border-primary/15 text-primary/80">{tag}</span>
              ))}
            </div>
          </button>
        </div>
      </section>

      {/* ── Data Center Mesh Network · 82% Compression · Cost Savings ── */}
      <section className="border-b border-emerald-500/15 bg-gradient-to-r from-emerald-950/20 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <button
            onClick={() => setShowDcMesh(true)}
            className="w-full text-left rounded-xl border border-emerald-500/25 bg-emerald-500/5 hover:bg-emerald-500/10 hover:border-emerald-500/40 transition-all p-5 group"
          >
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                  <Network className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 mb-0.5">Cost Savings · Nucleus PCM · AI Governer · Up to 16 Pi Nodes</div>
                  <p className="text-sm text-foreground font-bold">
                    Data Center Mesh Network —{" "}
                    <span className="text-emerald-400">82% Compression</span>
                    {" "}<span className="text-cyan-400">×</span>{" "}
                    <span className="text-violet-400">AI Governer E2E Governance</span>
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                    One edge device compresses 82% before data enters the mesh. Up to 16 Pi nodes governed
                    end-to-end by AI Governer — receipted, auditable, tamper-evident. The math on savings is in the modal.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 font-bold rounded-lg font-mono text-xs uppercase tracking-widest group-hover:bg-emerald-500/25 transition-all whitespace-nowrap">
                <TrendingDown className="w-4 h-4" />
                View Savings
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["82% Compression · Locked In", "Up to 16 Pi Nodes", "AI Governer · E2E", "Nucleus PCM Edge", "SpiderClaw™ On-Device", "Air-Gap Ready"].map(tag => (
                <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-emerald-500/8 border border-emerald-500/15 text-emerald-400/80">{tag}</span>
              ))}
            </div>
          </button>
        </div>
      </section>

      {/* ── Our Innovation Pipeline — every non-medical family, one root ── */}
      <PlatformPipeline />

      {/* ── Governance Flow Simulator trigger ── */}
      <section className="border-b border-primary/20 bg-gradient-to-br from-primary/6 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-10">
          <div className="rounded-2xl border border-primary/25 bg-primary/5 p-8 flex flex-col md:flex-row items-center gap-6 md:gap-10">
            {/* Icon cluster */}
            <div className="shrink-0 relative w-20 h-20 hidden sm:block">
              <div className="absolute inset-0 rounded-2xl border border-primary/30 bg-primary/10 flex items-center justify-center">
                <svg width="40" height="40" viewBox="0 0 40 40" fill="none">
                  {/* Simplified flow: 3 nodes + arrows */}
                  <circle cx="7" cy="20" r="5" fill="none" stroke="#00E5FF" strokeWidth="1.5" />
                  <circle cx="20" cy="20" r="5" fill="none" stroke="#818CF8" strokeWidth="1.5" />
                  <circle cx="33" cy="20" r="5" fill="none" stroke="#10B981" strokeWidth="1.5" />
                  <path d="M12.5 20h3M24.5 20h3" stroke="#ffffff" strokeWidth="1" strokeOpacity="0.3" strokeDasharray="1.5 1" />
                  <circle cx="7" cy="20" r="2" fill="#00E5FF" fillOpacity="0.5" />
                  <circle cx="20" cy="20" r="2" fill="#818CF8" fillOpacity="0.5" />
                  <circle cx="33" cy="20" r="2" fill="#10B981" fillOpacity="0.5" />
                </svg>
              </div>
            </div>
            {/* Text */}
            <div className="flex-1 text-center md:text-left">
              <div className="text-[10px] font-mono uppercase tracking-widest text-primary mb-1">
                Live · 11 stages · CRTA-anchored
              </div>
              <h3 className="text-xl font-bold text-foreground mb-2">
                Governance Flow Simulator
              </h3>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-lg">
                Watch a real AI decision flow through every capability —
                PCM^RTOS compression, VeriGate dual gate, AI Governer attestation,
                SpiderClaw relay, Evidence Vault, Compliance Posture, Secure Law,
                and the final CRTA root seal — live, stage by stage, with every
                cryptographic receipt issued in sequence.
              </p>
              <div className="mt-4 flex flex-wrap gap-2 justify-center md:justify-start text-[10px] font-mono">
                {["INPUT-CR","NFSC-CR","VGA-CR","VGB-CR","GGAV-CR","SC2VG-CR","EVCC-CR","OICDB-CR","CRTA-CR"].map(code => (
                  <span key={code} className="px-2 py-0.5 rounded border border-primary/20 text-primary/60">
                    {code}
                  </span>
                ))}
                <span className="px-2 py-0.5 rounded border border-white/10 text-muted-foreground/40">+2 more</span>
              </div>
            </div>
            {/* CTA */}
            <div className="shrink-0 w-full md:w-auto">
              <button
                onClick={() => setShowGovernanceFlow(true)}
                className="w-full md:w-auto flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold transition-all hover:scale-105"
                style={{ background: "linear-gradient(135deg,#0ea5e9,#00E5FF)", color: "#071929" }}
              >
                <svg className="w-4 h-4" viewBox="0 0 16 16" fill="currentColor">
                  <path d="M3 3l10 5-10 5V3z" />
                </svg>
                Run Simulation
              </button>
              <p className="text-[9px] text-muted-foreground/40 text-center mt-2">No login needed</p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Why This Matters — Mission Statement ── */}
      <section className="border-b border-primary/20 bg-gradient-to-br from-primary/8 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-10">
          <div className="max-w-3xl mx-auto">
            {/* Label */}
            <div className="flex items-center gap-2 mb-6">
              <Heart className="w-4 h-4 text-primary shrink-0" />
              <span className="text-[10px] font-mono uppercase tracking-widest text-primary font-bold">Why This Matters — What We're Building Toward</span>
            </div>

            {/* Opening vision */}
            <p className="text-base sm:text-lg text-foreground leading-relaxed mb-5">
              A future where operating AI in a nuclear facility, a DoD contractor environment, or a power grid{" "}
              <span className="text-primary font-semibold">isn't an act of institutional faith.</span>
            </p>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-2">
              Where an AI-assisted engineering decision is as auditable as an engineer's signature on a drawing.
            </p>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed mb-7">
              Where the question{" "}
              <span className="text-foreground font-medium italic">"can you prove what your AI did?"</span>{" "}
              has a factual, cryptographic answer instead of a shrug.
            </p>

            {/* Divider */}
            <div className="h-px w-full bg-gradient-to-r from-transparent via-primary/30 to-transparent mb-7" />

            {/* The stakes */}
            <p className="text-sm text-muted-foreground leading-relaxed mb-4">
              That matters because the alternative isn't that AI doesn't get used in these contexts —
              it's that AI gets deployed on faith, and when something goes wrong,{" "}
              <span className="text-foreground font-medium">there is nothing to examine.</span>
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed mb-6">
              That is not a business risk.{" "}
              <span className="text-foreground font-semibold">That is a systemic risk to infrastructure that millions of people depend on.</span>
            </p>

            {/* Closing declaration */}
            <div className="rounded-xl border border-primary/25 bg-primary/5 px-6 py-4">
              <p className="text-sm sm:text-base text-foreground font-medium leading-relaxed">
                We are building the audit trail that makes AI accountable in the places where accountability isn't optional.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ── Critical Infrastructure Data Center × GP-RTOS ── */}
      <section className="border-b border-blue-400/15 bg-gradient-to-r from-blue-950/20 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <button
            onClick={() => setShowDataCenter(true)}
            className="w-full text-left rounded-xl border border-blue-400/25 bg-blue-400/5 hover:bg-blue-400/10 hover:border-blue-400/40 transition-all p-5 group"
          >
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-blue-400/15 border border-blue-400/30 flex items-center justify-center shrink-0">
                  <Server className="w-4 h-4 text-blue-400" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-blue-400 mb-0.5">Critical Infrastructure · FAM-DCE GP-#1246–#1254 · GP-RTOS Edge Node</div>
                  <p className="text-sm text-foreground font-bold">
                    Data Center <span className="text-blue-400">Environmental Chain</span> <span className="text-cyan-400">×</span> <span className="text-indigo-400">GP-RTOS</span>
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                    PCM^RTOS reduces active server count 40–65% — solving water, noise, air, and power at the same root. GP-RTOS edge nodes govern every receipt chain with hard real-time task bounds. Live on Guardian Posse Grid.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-blue-400/15 border border-blue-400/30 text-blue-400 font-bold rounded-lg font-mono text-xs uppercase tracking-widest group-hover:bg-blue-400/25 transition-all whitespace-nowrap">
                <Database className="w-4 h-4" />
                View Chain
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["FAM-DCE · 9 Receipts", "GP-RTOS edge node", "Water · DCWC-CR", "Noise · FANR-CR", "Carbon · CARB-CR", "PUE · PUEC-CR", "DCESD-CR bridge"].map(tag => (
                <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-blue-400/8 border border-blue-400/15 text-blue-400/80">{tag}</span>
              ))}
            </div>
          </button>
        </div>
      </section>

      {/* ── Pi Sovereign Edge AI × GP-RTOS ── */}
      <section className="border-b border-violet-500/15 bg-gradient-to-r from-violet-950/20 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <button
            onClick={() => setShowPiEdgeAI(true)}
            className="w-full text-left rounded-xl border border-violet-500/25 bg-violet-500/5 hover:bg-violet-500/10 hover:border-violet-500/40 transition-all p-5 group"
          >
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0">
                  <BrainCircuit className="w-4 h-4 text-violet-400" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-violet-400 mb-0.5">Pi Edge AI · FAM-GOA GP-#1085–#1124 · SpiderClaw Local AI · GP-RTOS</div>
                  <p className="text-sm text-foreground font-bold">
                    Pi Sovereign <span className="text-violet-400">Edge AI</span> × GP-RTOS — Field Intelligence Without the Cloud
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                    Pi 5 clusters run quantized models (Phi-3 mini, Llama 3.1, Mistral 7B) offline. GP-RTOS schedules every inference as a bounded task. SpiderClaw governs quality on-device. CRTA receipt seals every output. Zero cloud dependency — submarine, air-gap, and Faraday-cage ready.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-violet-500/15 border border-violet-500/30 text-violet-400 font-bold rounded-lg font-mono text-xs uppercase tracking-widest group-hover:bg-violet-500/25 transition-all whitespace-nowrap">
                <BrainCircuit className="w-4 h-4" />
                View Architecture
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["FAM-GOA · 40 Inventions", "Phi-3 mini on Pi 5", "GP-RTOS inference task", "CRTA-attested output", "SpiderClaw quality gate", "Submarine · Air-gap · Faraday"].map(tag => (
                <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-violet-500/8 border border-violet-500/15 text-violet-400/80">{tag}</span>
              ))}
            </div>
          </button>
        </div>
      </section>

      {/* ── Secure Law Infrastructure × Nucleus + PCM^RTOS ── */}
      <section className="border-b border-emerald-400/15 bg-gradient-to-r from-emerald-950/20 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-6">
          <button
            onClick={() => setShowSLI(true)}
            className="w-full text-left rounded-xl border border-emerald-400/25 bg-emerald-400/5 hover:bg-emerald-400/10 hover:border-emerald-400/40 transition-all p-5 group"
          >
            <div className="flex flex-col md:flex-row items-start md:items-center gap-4">
              <div className="flex items-center gap-3 flex-1">
                <div className="w-9 h-9 rounded-lg bg-emerald-400/15 border border-emerald-400/30 flex items-center justify-center shrink-0">
                  <Scale className="w-4 h-4 text-emerald-400" />
                </div>
                <div>
                  <div className="text-[10px] font-mono uppercase tracking-widest text-emerald-400 mb-0.5">Verified Legal AI · FAM-SLI GP-#1280–#1287 · Nucleus + PCM^RTOS · Filed 2026-07-27</div>
                  <p className="text-sm text-foreground font-bold">
                    Secure Law <span className="text-emerald-400">Infrastructure</span> — Law Secured at the{" "}
                    <span className="text-cyan-400">Codec</span> and{" "}
                    <span className="text-violet-400">Kernel</span> Level
                  </p>
                  <p className="text-xs text-muted-foreground leading-relaxed mt-0.5 max-w-2xl">
                    8 new inventions. Nucleus codec gates every legal document at ingestion before AI contact.
                    PCM^RTOS schedules every inference step as a bounded task with a receipt. ML-KEM-768 seals
                    attorney-client channels against quantum adversaries. Law is secure not because the app asserts it —
                    because the infrastructure proves it.
                  </p>
                </div>
              </div>
              <div className="shrink-0 flex items-center gap-2 px-4 py-2.5 bg-emerald-400/15 border border-emerald-400/30 text-emerald-400 font-bold rounded-lg font-mono text-xs uppercase tracking-widest group-hover:bg-emerald-400/25 transition-all whitespace-nowrap">
                <Scale className="w-4 h-4" />
                View Chain
                <ChevronRight className="w-3.5 h-3.5" />
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {["FAM-SLI · 8 Inventions", "SLNB-CR corpus gate", "SLRK-CR RTOS kernel", "SLSI-CR session isolation", "SLAR-CR audit chain", "SLPQ-CR ML-KEM-768", "SLCC-CR custody codec", "SLISD-CR sovereign root"].map(tag => (
                <span key={tag} className="text-[10px] font-mono px-2 py-1 rounded bg-emerald-400/8 border border-emerald-400/15 text-emerald-400/80">{tag}</span>
              ))}
            </div>
          </button>
        </div>
      </section>

      {/* ── BFS AI Services — Featured Platform Partner ── */}
      <section className="border-b border-cyan-500/15 bg-gradient-to-r from-cyan-950/30 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-8">
          <motion.div {...reveal} className="flex flex-col md:flex-row items-center gap-6 md:gap-10">

            {/* Left: brand block */}
            <div className="flex items-start gap-4 shrink-0">
              <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/8 p-3.5">
                <span className="block text-[22px] leading-none font-bold font-mono text-cyan-400">BFS</span>
              </div>
              <div>
                <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-cyan-400/80 mb-0.5">
                  ★ Featured Platform Partner · AI Services
                </div>
                <h2 className="text-lg font-display font-bold text-foreground leading-tight">
                  BFS AI Services
                  <span className="ml-2 text-sm font-normal text-muted-foreground font-sans">— Brown Federal Services</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Federal AI deployment · DOE · NRC · CMMC · FedRAMP · Air-gap ready
                </p>
              </div>
            </div>

            {/* Middle: pillar chips */}
            <div className="flex-1 flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground/70">
              {["4-Phase AI Delivery", "DOE · NRC Missions", "CMMC L1 + L2", "FedRAMP · FISMA", "On-prem & Air-gap", "VeriGate-Sealed Evidence"].map((chip, i, arr) => (
                <span key={chip} className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded bg-cyan-500/6 border border-cyan-500/18 text-cyan-300/75">
                    {chip}
                  </span>
                  {i < arr.length - 1 && <span className="text-muted-foreground/50">·</span>}
                </span>
              ))}
            </div>

            {/* Right: CTAs */}
            <div className="shrink-0 flex flex-col sm:flex-row gap-2">
              <a
                href="/services"
                className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/35 bg-cyan-500/10 px-5 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/18 hover:border-cyan-400/55 transition-all whitespace-nowrap"
              >
                <Layers className="w-4 h-4" />
                Services &amp; Beta Pricing
              </a>
              <a
                href="/kojie-tools/products"
                className="inline-flex items-center gap-2 rounded-lg border border-primary/35 bg-primary/8 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/15 hover:border-primary/55 transition-all whitespace-nowrap"
              >
                <Boxes className="w-4 h-4" />
                GP Products
              </a>
              <a
                href="https://www.paycomonline.net/v4/ats/web.php/portal/1FCC9359B4C558ADF97421330EB67CF5/career-page"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-lg border border-emerald-500/35 bg-emerald-500/8 px-5 py-2.5 text-sm font-semibold text-emerald-400 hover:bg-emerald-500/15 transition-all whitespace-nowrap"
              >
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
                </span>
                Now Hiring
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

          </motion.div>
        </div>
      </section>

      {/* ── Secure Comms / PQ Messenger CTA ── */}
      <section className="border-b border-border/40 bg-gradient-to-r from-violet-950/40 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-10">
          <motion.div {...reveal} className="flex flex-col md:flex-row items-center gap-6 md:gap-10">
            {/* Left: brand block */}
            <div className="flex items-start gap-4 shrink-0">
              <div className="rounded-2xl border border-violet-500/30 bg-violet-500/10 p-3.5">
                <KeyRound className="w-7 h-7 text-violet-400" />
              </div>
              <div>
                <div className="text-[9.5px] font-mono uppercase tracking-[0.22em] text-violet-400/80 mb-0.5">
                  ★ Live Platform · Post-Quantum Secure Comms
                </div>
                <h2 className="text-lg font-display font-bold text-foreground leading-tight">
                  Guardian Posse™ Secure Messenger
                  <span className="ml-2 text-sm font-normal text-muted-foreground font-sans">— PQ-native, receipt-chained</span>
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  ML-KEM-768 · ML-DSA-65 · 30 inventions · CRTA receipt chain per message
                </p>
              </div>
            </div>

            {/* Middle: capability chips */}
            <div className="flex-1 flex flex-wrap items-center gap-2 text-[11px] font-mono text-muted-foreground/70">
              {["ML-KEM-768 Encryption", "ML-DSA-65 Signing", "FAM-SC · 20 Inventions", "FAM-VC · 10 Inventions", "PGMS-CR Chain", "NIST FIPS 203/204"].map((chip, i, arr) => (
                <span key={chip} className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded bg-violet-500/8 border border-violet-500/20 text-violet-300/80">{chip}</span>
                  {i < arr.length - 1 && <span className="text-muted-foreground/50">·</span>}
                </span>
              ))}
            </div>

            {/* Right: CTAs */}
            <div className="shrink-0 flex flex-col sm:flex-row gap-2">
              <a
                href="/guardianposse-grid/secure-comms"
                className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/12 px-5 py-2.5 text-sm font-semibold text-violet-300 hover:bg-violet-500/20 hover:border-violet-400/60 transition-all whitespace-nowrap"
              >
                <Shield className="w-4 h-4" />
                Secure Comms Hub
              </a>
              <a
                href="/guardianposse-grid/secure-meet"
                className="inline-flex items-center gap-2 rounded-lg border border-[#00FFC8]/50 bg-[#00FFC8]/15 px-5 py-2.5 text-sm font-semibold text-[#00FFC8] hover:bg-[#00FFC8]/25 hover:border-[#00FFC8]/70 transition-all whitespace-nowrap"
              >
                <span className="w-2 h-2 rounded-full bg-[#00FFC8] animate-pulse inline-block" />
                Secure Meet (Live)
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── CyberDoc Upload CTA ── */}
      <section className="border-b border-border/40 bg-gradient-to-r from-emerald-950/40 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-10">
          <motion.div {...reveal} className="flex flex-col md:flex-row items-center gap-8">
            {/* Left: icon + label */}
            <div className="flex items-center gap-4 shrink-0">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
                <FileUp className="h-8 w-8 text-emerald-400" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-[0.2em] text-emerald-400 mb-0.5">
                  Cybersecurity Document Audit · New
                </div>
                <h2 className="text-lg font-display font-bold text-foreground leading-tight">
                  Upload a Cybersecurity Document
                </h2>
                <p className="text-sm text-muted-foreground mt-0.5">
                  Policy · Audit finding · Incident report · Baseline config
                </p>
              </div>
            </div>

            {/* Middle: pipeline steps */}
            <div className="flex-1 flex flex-wrap items-center gap-2 text-xs font-mono text-muted-foreground/70">
              {["Upload", "AI Detection", "Chain Seal", "Nucleus Codec Compress", "gpcybersecurity.com"].map((step, i, arr) => (
                <span key={step} className="flex items-center gap-2">
                  <span className="px-2.5 py-1 rounded bg-emerald-500/8 border border-emerald-500/20 text-emerald-300/80">{step}</span>
                  {i < arr.length - 1 && <span className="text-muted-foreground/30">→</span>}
                </span>
              ))}
            </div>

            {/* Right: CTA */}
            <a
              href="/cyber-doc-upload"
              className="shrink-0 inline-flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/10 px-6 py-3 text-sm font-semibold text-emerald-300 hover:bg-emerald-500/20 hover:border-emerald-400/70 transition-all"
            >
              <FileUp className="w-4 h-4" />
              Upload Now
              <ArrowRight className="w-4 h-4" />
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── 7 Competitive Advantages ── */}
      <section id="advantages" className="border-b border-border/30 py-20 bg-gradient-to-br from-primary/3 via-transparent to-transparent">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...reveal} className="mb-12 text-center">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              7 Strategic Advantages · What the receipt chain unlocks
            </div>
            <h2 className="text-2xl md:text-4xl font-display font-bold">
              The governance receipt chain is a new category.
              <br />
              <span className="text-primary">Here's what it wins for your program.</span>
            </h2>
            <p className="mt-4 text-muted-foreground max-w-2xl mx-auto text-base leading-relaxed">
              Defense contractors, federal programs, and critical infrastructure operators
              use chain-native governance to win competitions, cut compliance costs, and reduce
              cyber insurance premiums. Each advantage is backed by patent-pending inventions.
            </p>
          </motion.div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {COMPETITIVE_ADVANTAGES.map((a, i) => (
              <motion.a
                key={a.fam}
                {...cardReveal(i)}
                href={a.href}
                className="glass-panel group relative rounded-xl border border-border p-5 flex flex-col hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)] hover:-translate-y-0.5 transition-all"
              >
                <div className="flex items-start justify-between mb-3">
                  <span className={`text-[10px] font-mono border rounded px-1.5 py-0.5 ${a.tag}`}>{a.fam}</span>
                  <span className="font-display text-3xl font-bold text-muted-foreground/40">{a.n}</span>
                </div>
                <h3 className="text-sm font-bold text-foreground mb-1">{a.title}</h3>
                <p className={`text-xs font-medium mb-2 ${a.textColor}`}>{a.sub}</p>
                <p className="text-xs text-foreground/60 leading-relaxed flex-1">{a.desc}</p>
                <div className={`mt-3 inline-flex items-center gap-1 text-xs font-medium ${a.textColor} opacity-70 group-hover:opacity-100 transition-opacity`}>
                  Explore <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </motion.a>
            ))}
          </div>
        </div>
      </section>

      {/* ── Everything we build ── */}
      <section className="border-b border-border/30 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...reveal} className="mb-12 text-center">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              The full platform · Everything we build
            </div>
            <h2 className="text-2xl md:text-4xl font-display font-bold">
              One company. Eighteen platforms.
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              All governed by the same receipt chain — from safety-critical RTOS to legal AI to barter marketplaces.
            </p>
          </motion.div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {ALL_PLATFORMS.map((p, i) => {
              const PIcon = p.Icon;
              return (
                <motion.a
                  key={p.title}
                  {...cardReveal(i)}
                  href={p.href}
                  className="glass-panel group relative rounded-xl border border-border p-6 flex flex-col hover:shadow-[0_20px_60px_-20px_rgba(0,229,255,0.20)] hover:-translate-y-0.5 transition-all"
                >
                  <div className="flex items-start gap-3 mb-3">
                    <div className={`rounded-xl p-2.5 ${p.iconBg} shrink-0`}>
                      <PIcon className={`h-5 w-5 ${p.iconColor}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="text-sm font-bold text-foreground leading-tight">{p.title}</h3>
                      <p className={`text-xs font-medium mt-0.5 ${p.iconColor}`}>{p.tagline}</p>
                    </div>
                    {p.badge && (
                      <span className="text-[9px] font-mono uppercase tracking-wider px-2 py-0.5 rounded-full bg-foreground/5 border border-border shrink-0">
                        {p.badge}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-foreground/65 leading-relaxed flex-1">{p.desc}</p>
                  <ul className="mt-3 flex flex-wrap gap-1.5">
                    {p.bullets.map(b => (
                      <li key={b} className="text-[10px] px-2 py-0.5 rounded bg-foreground/5 border border-border/50 text-foreground/55">
                        {b}
                      </li>
                    ))}
                  </ul>
                  <div className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground group-hover:text-primary transition-colors">
                    Open <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </motion.a>
              );
            })}
          </div>
        </div>
      </section>

      {/* ════════════════════════════════════════════════════════════════════
          PLATFORM AUTOMATION NETWORK
          FAM-ZAP · Zapier Webhook Governance Chain · GP-#1348–#1357
          FAM-MCP · GP MCP Server Chain · GP-#1358–#1367
          "Every automation receipted. Every platform connected."
      ════════════════════════════════════════════════════════════════════ */}
      <section className="border-b border-[#F97316]/20 bg-gradient-to-br from-[#F97316]/4 via-background to-background py-20">
        <div className="mx-auto max-w-7xl px-6">

          {/* ── Header ── */}
          <motion.div {...reveal} className="mb-12">
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-[#F97316]/35 bg-[#F97316]/10 text-[#F97316] text-[11px] font-mono uppercase tracking-widest">
                <Zap className="w-3 h-3" />
                FAM-ZAP · GP-#1348–#1357
              </div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-violet-500/35 bg-violet-500/10 text-violet-300 text-[11px] font-mono uppercase tracking-widest">
                <Webhook className="w-3 h-3" />
                FAM-MCP · GP-#1358–#1367
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/8 text-emerald-400 text-[11px] font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                20 Inventions Filed · All Platforms Connected
              </div>
            </div>
            <h2 className="text-2xl md:text-4xl font-display font-bold mb-2">
              Platform Automation Network
            </h2>
            <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
              PCM^RTOS connects, protects, and optimizes every Guardian Posse platform through two
              governed automation channels — <span className="text-[#F97316] font-semibold">Zapier webhook governance</span> (FAM-ZAP)
              and the <span className="text-violet-300 font-semibold">GP MCP Server at gpcybersecurity.com</span> (FAM-MCP).
              Every automation trigger, every cross-platform action, and every AI tool call is sealed
              with a PCM^RTOS receipt before it executes. Automation without accountability ends here.
            </p>
          </motion.div>

          {/* ── Automation topology diagram ── */}
          <motion.div {...reveal} className="glass-panel rounded-2xl border border-border p-5 mb-8 overflow-x-auto">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-5">
              Platform Automation Topology · All 18 Platforms · PCM^RTOS receipts on every hop
            </div>

            {/* Top row: platforms feeding in */}
            <div className="flex flex-wrap gap-2 justify-center mb-4">
              {[
                { label: "Guardian QS",      color: "#00C8A0" },
                { label: "Verified Legal AI", color: "#818CF8" },
                { label: "BartrBarn",         color: "#34D399" },
                { label: "kojie.works",       color: "#60A5FA" },
                { label: "gpcybersecurity.com", color: "#F59E0B" },
                { label: "otcomply.com",      color: "#F97316" },
              ].map(({ label, color }) => (
                <div key={label} className="flex flex-col items-center gap-1">
                  <div
                    className="px-2.5 py-1.5 rounded-lg text-[10px] font-mono font-bold border"
                    style={{ color, borderColor: `${color}40`, background: `${color}12` }}
                  >
                    {label}
                  </div>
                  <motion.div
                    animate={{ opacity: [0.3, 1, 0.3] }}
                    transition={{ duration: 1.8, repeat: Infinity, delay: Math.random() * 1.5, ease: "easeInOut" }}
                    className="w-px h-4"
                    style={{ background: `linear-gradient(to bottom, ${color}80, transparent)` }}
                  />
                </div>
              ))}
            </div>

            {/* Two gateway nodes */}
            <div className="flex items-stretch gap-4 min-w-[640px]">

              {/* Zapier Gateway */}
              <div className="flex-1 rounded-xl border border-[#F97316]/40 bg-[#F97316]/8 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-[#F97316]/20 border border-[#F97316]/35 flex items-center justify-center">
                    <Zap className="w-3.5 h-3.5 text-[#F97316]" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#F97316]">Zapier Webhook Gateway</div>
                    <div className="text-[9px] font-mono text-[#F97316]/60">hooks.zapier.com · HMAC-verified</div>
                  </div>
                  <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border border-[#F97316]/30 text-[#F97316]/70">FAM-ZAP</span>
                </div>
                <div className="space-y-1">
                  {[
                    { code: "ZAPWH-CR",   label: "Webhook Integrity Receipt",      gp: "#1348" },
                    { code: "ZAPTRIG-CR", label: "Trigger Attestation",            gp: "#1349" },
                    { code: "ZAPACT-CR",  label: "Action Governance Receipt",      gp: "#1350" },
                    { code: "ZAPAI-CR",   label: "AI Automation Receipt",          gp: "#1351" },
                    { code: "ZAPXP-CR",   label: "Cross-Platform Propagation",     gp: "#1352" },
                    { code: "ZAPRP-CR",   label: "Relay Push Receipt",             gp: "#1353" },
                    { code: "ZAPKV-CR",   label: "Key-Value Sanitization",         gp: "#1354" },
                    { code: "ZAPERR-CR",  label: "Error Recovery Receipt",         gp: "#1355" },
                    { code: "ZAPAU-CR",   label: "Audit Chain Receipt",            gp: "#1356" },
                    { code: "ZAPSD-CR",   label: "Zapier Sovereignty Declaration", gp: "#1357" },
                  ].map(({ code, label, gp }) => (
                    <div key={code} className="flex items-center gap-2 rounded px-2 py-1 bg-background/30 border border-[#F97316]/10">
                      <span className="text-[9px] font-mono font-bold text-[#F97316]/80 w-[76px] shrink-0">{code}</span>
                      <span className="text-[9px] text-muted-foreground/70 flex-1 truncate">{label}</span>
                      <span className="text-[9px] font-mono text-muted-foreground/35 shrink-0">GP-{gp}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Center — PCM^RTOS receipt engine */}
              <div className="flex flex-col items-center justify-center gap-2 px-2 shrink-0">
                <motion.div
                  animate={{ rotate: [0, 360] }}
                  transition={{ duration: 12, repeat: Infinity, ease: "linear" }}
                  className="w-10 h-10 rounded-full border-2 border-dashed border-primary/40 flex items-center justify-center"
                >
                  <Cpu className="w-4 h-4 text-primary" />
                </motion.div>
                <span className="text-[9px] font-mono text-primary/60 text-center leading-tight">PCM^RTOS<br/>Receipt Engine</span>
                <div className="flex flex-col gap-1">
                  {["CRTA-CR", "HMAC-256", "Chain-bind"].map(t => (
                    <span key={t} className="text-[8px] font-mono text-muted-foreground/30 text-center">{t}</span>
                  ))}
                </div>
              </div>

              {/* MCP Server Gateway */}
              <div className="flex-1 rounded-xl border border-violet-500/40 bg-violet-500/8 p-4">
                <div className="flex items-center gap-2 mb-2">
                  <div className="w-7 h-7 rounded-lg bg-violet-500/20 border border-violet-500/35 flex items-center justify-center">
                    <Webhook className="w-3.5 h-3.5 text-violet-400" />
                  </div>
                  <div>
                    <div className="text-xs font-bold text-violet-400">GP MCP Server</div>
                    <div className="text-[9px] font-mono text-violet-400/60">gpcybersecurity.com · mTLS</div>
                  </div>
                  <span className="ml-auto text-[9px] font-mono px-1.5 py-0.5 rounded border border-violet-500/30 text-violet-400/70">FAM-MCP</span>
                </div>
                <div className="space-y-1">
                  {[
                    { code: "MCPTOOL-CR",  label: "Tool Call Receipt",             gp: "#1358" },
                    { code: "MCPAUTH-CR",  label: "Authentication Attestation",    gp: "#1359" },
                    { code: "MCPRES-CR",   label: "Resource Access Receipt",       gp: "#1360" },
                    { code: "MCPPROM-CR",  label: "Prompt Injection Guard",        gp: "#1361" },
                    { code: "MCPCHAIN-CR", label: "Cross-Platform Chain Receipt",  gp: "#1362" },
                    { code: "MCPMON-CR",   label: "Monitoring Telemetry Receipt",  gp: "#1363" },
                    { code: "MCPRATE-CR",  label: "Rate & Policy Limit Receipt",   gp: "#1364" },
                    { code: "MCPUPD-CR",   label: "Platform Update Propagation",   gp: "#1365" },
                    { code: "MCPEMRG-CR",  label: "Emergency Kill Receipt",        gp: "#1366" },
                    { code: "MCPSD-CR",    label: "MCP Sovereignty Declaration",   gp: "#1367" },
                  ].map(({ code, label, gp }) => (
                    <div key={code} className="flex items-center gap-2 rounded px-2 py-1 bg-background/30 border border-violet-500/10">
                      <span className="text-[9px] font-mono font-bold text-violet-400/80 w-[80px] shrink-0">{code}</span>
                      <span className="text-[9px] text-muted-foreground/70 flex-1 truncate">{label}</span>
                      <span className="text-[9px] font-mono text-muted-foreground/35 shrink-0">GP-{gp}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Protocol legend */}
            <div className="flex items-center gap-5 mt-5 pt-4 border-t border-border/30 flex-wrap">
              {[
                { label: "HMAC-SHA256 webhook verify",   color: "text-[#F97316]" },
                { label: "mTLS on all MCP tool calls",   color: "text-violet-400" },
                { label: "CRTA chain receipt per action", color: "text-primary" },
                { label: "PCM^RTOS receipt before exec", color: "text-emerald-400" },
                { label: "ZAPSD-CR / MCPSD-CR sovereignty", color: "text-muted-foreground/50" },
              ].map(({ label, color }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${color.replace("text-", "bg-").replace("[", "[").replace("/50","")}`} />
                  <span className={`text-[9px] font-mono ${color}`}>{label}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* ── FAM-ZAP + FAM-MCP side-by-side detail cards ── */}
          <div className="grid md:grid-cols-2 gap-6 mb-8">

            {/* FAM-ZAP */}
            <motion.div {...reveal} className="rounded-2xl border border-[#F97316]/30 bg-[#F97316]/5 p-6">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-[#F97316]/15 border border-[#F97316]/30 flex items-center justify-center shrink-0">
                  <Zap className="w-5 h-5 text-[#F97316]" />
                </div>
                <div className="flex-1">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-[#F97316]/70 mb-0.5">FAM-ZAP · GP-#1348–#1357 · 10 Inventions</div>
                  <h3 className="text-base font-display font-bold">Zapier Webhook Governance Chain</h3>
                  <p className="text-xs text-muted-foreground/70 mt-1 leading-relaxed">
                    Every Zapier webhook arriving at any Guardian Posse platform is HMAC-verified (ZAPWH-CR)
                    before it triggers any action. Each downstream automation step — trigger, action, relay push,
                    AI suggestion — is sealed with its own PCM^RTOS receipt before execution.
                    No unreceipted automation exits the governance boundary.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] mb-4">
                {[
                  { k: "Webhook auth",    v: "HMAC-SHA256 · X-GP-Sig" },
                  { k: "Trigger gate",    v: "ZAPTRIG-CR pre-fire" },
                  { k: "AI zap actions",  v: "ZAPAI-CR governed" },
                  { k: "Relay push",      v: "ZAPRP-CR · GP relay" },
                  { k: "Error recovery",  v: "ZAPERR-CR intent-sealed" },
                  { k: "Sovereignty",     v: "ZAPSD-CR system level" },
                ].map(({ k, v }) => (
                  <div key={k} className="rounded bg-background/40 border border-[#F97316]/10 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">{k}</div>
                    <div className="font-medium text-muted-foreground/80">{v}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["BartrBarn trades", "Legal AI outputs", "CRM lead events", "Guardian QS alerts", "Relay credentials", "Cross-platform sync"].map(tag => (
                  <span key={tag} className="text-[9px] font-mono px-2 py-0.5 rounded border border-[#F97316]/20 text-[#F97316]/70 bg-[#F97316]/5">
                    {tag}
                  </span>
                ))}
              </div>
            </motion.div>

            {/* FAM-MCP */}
            <motion.div {...reveal} className="rounded-2xl border border-violet-500/30 bg-violet-500/5 p-6">
              <div className="flex items-start gap-3 mb-4">
                <div className="w-10 h-10 rounded-xl bg-violet-500/15 border border-violet-500/30 flex items-center justify-center shrink-0">
                  <Webhook className="w-5 h-5 text-violet-400" />
                </div>
                <div className="flex-1">
                  <div className="text-[10px] font-mono uppercase tracking-widest text-violet-400/70 mb-0.5">FAM-MCP · GP-#1358–#1367 · 10 Inventions</div>
                  <h3 className="text-base font-display font-bold">GP MCP Server Governance Chain</h3>
                  <p className="text-xs text-muted-foreground/70 mt-1 leading-relaxed">
                    The Guardian Posse MCP server at <span className="text-violet-300 font-mono">gpcybersecurity.com</span> exposes
                    governed tool calls to any MCP-compatible client (Claude, Cursor, Windsurf, custom agents).
                    Every tool invocation is receipted (MCPTOOL-CR), every resource access gated (MCPRES-CR),
                    and adversarial prompt injection is blocked before execution (MCPPROM-CR).
                    One MCPEMRG-CR can hard-stop the entire server and seal the chain.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 text-[10px] mb-4">
                {[
                  { k: "Tool auth",        v: "MCPAUTH-CR · mTLS" },
                  { k: "Prompt guard",     v: "MCPPROM-CR · pre-exec" },
                  { k: "Resource gate",    v: "MCPRES-CR per access" },
                  { k: "Cross-platform",   v: "MCPCHAIN-CR chain" },
                  { k: "Rate gov",         v: "MCPRATE-CR enforced" },
                  { k: "Emergency kill",   v: "MCPEMRG-CR chain-sealed" },
                ].map(({ k, v }) => (
                  <div key={k} className="rounded bg-background/40 border border-violet-500/10 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">{k}</div>
                    <div className="font-medium text-muted-foreground/80">{v}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["Claude · Cursor · Windsurf", "Guardian QS tool calls", "CMMC evidence gen", "Legal AI queries", "BartrBarn trade ops", "Nucleus codec calls"].map(tag => (
                  <span key={tag} className="text-[9px] font-mono px-2 py-0.5 rounded border border-violet-500/20 text-violet-400/70 bg-violet-500/5">
                    {tag}
                  </span>
                ))}
              </div>
            </motion.div>
          </div>

          {/* ── What each platform gets ── */}
          <motion.div {...reveal} className="glass-panel rounded-xl border border-border p-6">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-4">
              How FAM-ZAP + FAM-MCP protect every platform · Per-platform automation governance
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {[
                {
                  platform: "BartrBarn",
                  domain: "bartrbarn.com",
                  color: "text-emerald-400 border-emerald-400/25 bg-emerald-400/5",
                  dot: "bg-emerald-400",
                  zap: "Trade-completed webhook → ZAPACT-CR",
                  mcp: "Offer valuation tool → MCPTOOL-CR",
                },
                {
                  platform: "Guardian QS",
                  domain: "kojie.works",
                  color: "text-primary border-primary/25 bg-primary/5",
                  dot: "bg-primary",
                  zap: "Compliance alert push → ZAPTRIG-CR",
                  mcp: "CMMC evidence gen → MCPCHAIN-CR",
                },
                {
                  platform: "Verified Legal AI",
                  domain: "verified-legal-ai",
                  color: "text-violet-400 border-violet-400/25 bg-violet-400/5",
                  dot: "bg-violet-400",
                  zap: "Legal run → ZAPAI-CR AI receipt",
                  mcp: "Statute lookup tool → MCPRES-CR",
                },
                {
                  platform: "GPCybersecurity",
                  domain: "gpcybersecurity.com",
                  color: "text-amber-400 border-amber-400/25 bg-amber-400/5",
                  dot: "bg-amber-400",
                  zap: "Pentest result push → ZAPRP-CR",
                  mcp: "MCP server host · MCPSD-CR root",
                },
                {
                  platform: "Guardian CRM",
                  domain: "guardian-crm",
                  color: "text-rose-400 border-rose-400/25 bg-rose-400/5",
                  dot: "bg-rose-400",
                  zap: "Lead event → ZAPXP-CR cross-platform",
                  mcp: "Contact enrich tool → MCPTOOL-CR",
                },
                {
                  platform: "OTComply SDK",
                  domain: "otcomply.com",
                  color: "text-orange-400 border-orange-400/25 bg-orange-400/5",
                  dot: "bg-orange-400",
                  zap: "Doc ingest → ZAPWH-CR verify",
                  mcp: "DOC-COMP-CR tool → MCPCHAIN-CR",
                },
              ].map(({ platform, domain, color, dot, zap, mcp }) => (
                <div key={platform} className={`rounded-xl border ${color} p-3.5`}>
                  <div className="flex items-center gap-2 mb-2">
                    <span className={`w-1.5 h-1.5 rounded-full ${dot} shrink-0`} />
                    <span className={`text-[11px] font-bold ${color.split(" ")[0]}`}>{platform}</span>
                    <span className="text-[9px] font-mono text-muted-foreground/40 ml-auto">{domain}</span>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-start gap-1.5">
                      <Zap className="w-2.5 h-2.5 text-[#F97316]/60 shrink-0 mt-0.5" />
                      <span className="text-[9px] text-muted-foreground/65 leading-relaxed">{zap}</span>
                    </div>
                    <div className="flex items-start gap-1.5">
                      <Webhook className="w-2.5 h-2.5 text-violet-400/60 shrink-0 mt-0.5" />
                      <span className="text-[9px] text-muted-foreground/65 leading-relaxed">{mcp}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </motion.div>

        </div>
      </section>

      {/* ── BFS AI Services SDK Connection ── */}
      <section className="border-b border-border/30 py-20 bg-[#020508]">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...reveal} className="mb-10">
            <div className="flex flex-wrap items-center gap-3 mb-4">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/8 text-cyan-400 text-[11px] font-mono uppercase tracking-[0.18em]">
                <GraduationCap className="w-3 h-3" />
                BFS AI Services × Nucleus + AIGoverner™ RTOS
              </div>
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/30 bg-emerald-500/8 text-emerald-400 text-[11px] font-mono">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                SDK Connection · Live Topology
              </div>
            </div>
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-2">
              BFS AI Services deployments run on Nucleus + AIGoverner™ RTOS.
            </h2>
            <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
              Every BFS AI Services deployment that runs SpiderClaw gets Nucleus compression and AIGoverner^RTOS
              receipt stamping by default — no extra configuration. Primary goal: CMMC Level 1.
              Full security audit posture follows the same chain.
            </p>
          </motion.div>

          {/* ── Flow topology ── */}
          <motion.div {...reveal} className="glass-panel rounded-2xl border border-border p-5 mb-6 overflow-x-auto">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-5">
              VPS³ Verified Pipeline Stack — BFS AI Services Edition · Live Topology
            </div>
            <div className="flex items-stretch gap-2 min-w-[640px]">

              {/* Node: BFS AI Services */}
              <div className="flex-1 rounded-lg border border-cyan-500/30 bg-cyan-500/8 p-3 text-center flex flex-col items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-cyan-500/30 bg-cyan-500/15 text-[9px] font-mono uppercase tracking-widest text-cyan-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  BFS-DEPLOY
                </div>
                <GraduationCap className="w-5 h-5 text-cyan-400" />
                <div className="text-xs font-bold">BFS AI Services</div>
                <div className="text-[10px] text-muted-foreground/60">Federal AI deployment</div>
                <div className="mt-1 text-[9px] font-mono text-cyan-400/60">SpiderClaw on-prem</div>
              </div>

              {/* Arrow 1 */}
              <div className="flex flex-col items-center justify-center gap-1 px-1 shrink-0">
                <motion.div animate={{ x: [0, 4, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
                  <ArrowRight className="w-5 h-5 text-cyan-400/50" />
                </motion.div>
                <span className="text-[8px] font-mono uppercase text-muted-foreground/30">Deploy</span>
              </div>

              {/* Node: SpiderClaw */}
              <div className="flex-1 rounded-lg border border-primary/30 bg-primary/8 p-3 text-center flex flex-col items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-primary/30 bg-primary/15 text-[9px] font-mono uppercase tracking-widest text-primary">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                  VPS-IN
                </div>
                <Bot className="w-5 h-5 text-primary" />
                <div className="text-xs font-bold">SpiderClaw™</div>
                <div className="text-[10px] text-muted-foreground/60">Edge governance agent</div>
                <div className="mt-1 text-[9px] font-mono text-primary/60">SCAW · HMAC · Scan</div>
              </div>

              {/* Arrow 2 */}
              <div className="flex flex-col items-center justify-center gap-1 px-1 shrink-0">
                <motion.div animate={{ x: [0, 4, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.3 }}>
                  <ArrowRight className="w-5 h-5 text-amber-400/50" />
                </motion.div>
                <span className="text-[8px] font-mono uppercase text-muted-foreground/30">&gt;90%</span>
              </div>

              {/* Node: Nucleus */}
              <div className="flex-1 rounded-lg border border-amber-500/30 bg-amber-500/8 p-3 text-center flex flex-col items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-amber-500/30 bg-amber-500/15 text-[9px] font-mono uppercase tracking-widest text-amber-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
                  NUC-COMP
                </div>
                <Layers className="w-5 h-5 text-amber-400" />
                <div className="text-xs font-bold">Nucleus Codec</div>
                <div className="text-[10px] text-muted-foreground/60">Payload compression</div>
                <div className="mt-1 text-[9px] font-mono text-amber-400/60">&gt;90% · lossless</div>
              </div>

              {/* Arrow 3 */}
              <div className="flex flex-col items-center justify-center gap-1 px-1 shrink-0">
                <motion.div animate={{ x: [0, 4, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.6 }}>
                  <ArrowRight className="w-5 h-5 text-cyan-400/50" />
                </motion.div>
                <span className="text-[8px] font-mono uppercase text-muted-foreground/30">&lt;1ms</span>
              </div>

              {/* Node: AIGoverner^RTOS */}
              <div className="flex-1 rounded-lg border border-cyan-500/30 bg-cyan-500/8 p-3 text-center flex flex-col items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-cyan-500/30 bg-cyan-500/15 text-[9px] font-mono uppercase tracking-widest text-cyan-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                  AG-RTOS
                </div>
                <Cpu className="w-5 h-5 text-cyan-400" />
                <div className="text-xs font-bold">AIGoverner™ RTOS</div>
                <div className="text-[10px] text-muted-foreground/60">Receipt stamp engine</div>
                <div className="mt-1 text-[9px] font-mono text-cyan-400/60">CRTA-CR · &lt;1ms</div>
              </div>

              {/* Arrow 4 */}
              <div className="flex flex-col items-center justify-center gap-1 px-1 shrink-0">
                <motion.div animate={{ x: [0, 4, 0] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: 0.9 }}>
                  <ArrowRight className="w-5 h-5 text-emerald-400/50" />
                </motion.div>
                <span className="text-[8px] font-mono uppercase text-muted-foreground/30">Proves</span>
              </div>

              {/* Node: CMMC L1 */}
              <div className="flex-1 rounded-lg border border-emerald-500/30 bg-emerald-500/8 p-3 text-center flex flex-col items-center justify-center gap-1.5">
                <div className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full border border-emerald-500/30 bg-emerald-500/15 text-[9px] font-mono uppercase tracking-widest text-emerald-300">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  TARGET
                </div>
                <Shield className="w-5 h-5 text-emerald-400" />
                <div className="text-xs font-bold">CMMC Level 1</div>
                <div className="text-[10px] text-muted-foreground/60">Primary audit goal</div>
                <div className="mt-1 text-[9px] font-mono text-emerald-400/60">12 / 17 auto-monitored</div>
              </div>

            </div>

            {/* Protocol legend */}
            <div className="flex items-center gap-5 mt-5 pt-4 border-t border-border/30 flex-wrap">
              {[
                { label: "TLS 1.2+ encrypted",           color: "text-emerald-400" },
                { label: "HMAC-SHA256 relay auth",        color: "text-primary" },
                { label: "CRTA chain receipt per event",  color: "text-cyan-400" },
                { label: "Nucleus lossless compression",  color: "text-amber-400" },
                { label: "Receipt logged to local archive", color: "text-muted-foreground/50" },
              ].map(({ label, color }) => (
                <div key={label} className="flex items-center gap-1.5">
                  <span className={`w-1.5 h-1.5 rounded-full ${color.replace("text-", "bg-")}`} />
                  <span className={`text-[9px] font-mono ${color}`}>{label}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* ── Three SDK connection cards ── */}
          <div className="grid md:grid-cols-3 gap-4 mb-6">

            {/* Card 1: Nucleus Codec */}
            <motion.div {...reveal} className="rounded-xl border border-amber-500/30 bg-amber-500/8 overflow-hidden">
              <div className="px-4 pt-4 pb-3">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-widest bg-amber-500/15 text-amber-300 border-amber-500/30">
                      SDK · Compression
                    </div>
                    <div className="px-2 py-0.5 rounded border text-[10px] font-mono border-emerald-500/30 text-emerald-400 bg-emerald-500/5">
                      Active
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span className="text-[10px] font-mono font-semibold text-emerald-400">in-band</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <Layers className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-sm font-bold">Nucleus Codec</span>
                </div>
                <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-3">
                  SpiderClaw scan telemetry compressed &gt;90% before any byte leaves the device. Lossless — chain receipts verify identically after decompression.
                </p>
                <div className="flex items-center gap-1.5 bg-background/50 border border-border/40 rounded px-2.5 py-1.5 mb-3">
                  <Lock className="w-3 h-3 text-emerald-400/60 shrink-0" />
                  <code className="flex-1 text-[10px] font-mono text-muted-foreground/70 truncate">nucleus://codec.local/compress</code>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Method</div>
                    <div className="font-medium text-muted-foreground/80">Lossless block codec</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Ratio</div>
                    <div className="font-medium text-amber-400/80">&gt;90% reduction</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Direction</div>
                    <div className="font-medium text-muted-foreground/80">Outbound · inline</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Chain safe</div>
                    <div className="font-medium text-emerald-400/80">Yes — post-HMAC</div>
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 pt-2 border-t border-border/30">
                <a href="/guardianposse-grid/" className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20 text-xs font-medium transition-colors">
                  <Layers className="w-3.5 h-3.5" /> View Nucleus Platform
                </a>
              </div>
            </motion.div>

            {/* Card 2: AIGoverner^RTOS */}
            <motion.div {...reveal} className="rounded-xl border border-cyan-500/30 bg-cyan-500/8 overflow-hidden">
              <div className="px-4 pt-4 pb-3">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-widest bg-cyan-500/15 text-cyan-300 border-cyan-500/30">
                      SDK · Receipt Stamp
                    </div>
                    <div className="px-2 py-0.5 rounded border text-[10px] font-mono border-emerald-500/30 text-emerald-400 bg-emerald-500/5">
                      Active
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span className="text-[10px] font-mono font-semibold text-emerald-400">&lt;1ms</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                  <span className="text-sm font-bold">AIGoverner™ RTOS</span>
                </div>
                <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-3">
                  Every SpiderClaw scan event stamped with a CRTA receipt at hardware speed inside the real-time OS. The receipt binds prevHash, sealing the chain before the scan call returns.
                </p>
                <div className="flex items-center gap-1.5 bg-background/50 border border-border/40 rounded px-2.5 py-1.5 mb-3">
                  <Lock className="w-3 h-3 text-emerald-400/60 shrink-0" />
                  <code className="flex-1 text-[10px] font-mono text-muted-foreground/70 truncate">rtos://aigoverner.local/crta-stamp</code>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Protocol</div>
                    <div className="font-medium text-muted-foreground/80">CRTA-CR chain</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Overhead</div>
                    <div className="font-medium text-cyan-400/80">&lt;1ms per event</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Auth</div>
                    <div className="font-medium text-muted-foreground/80">HMAC-SHA256 + prevHash</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">TLS</div>
                    <div className="font-medium text-emerald-400/80">1.2+ encrypted</div>
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 pt-2 border-t border-border/30">
                <a href="/guardianposse-grid/aigoverner-rtos" className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-300 hover:bg-cyan-500/20 text-xs font-medium transition-colors">
                  <Cpu className="w-3.5 h-3.5" /> View AIGoverner™ RTOS
                </a>
              </div>
            </motion.div>

            {/* Card 3: CMMC L1 Target */}
            <motion.div {...reveal} className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 overflow-hidden">
              <div className="px-4 pt-4 pb-3">
                <div className="flex items-start justify-between gap-2 mb-3">
                  <div className="flex items-center gap-2">
                    <div className="px-2 py-0.5 rounded border text-[10px] font-mono uppercase tracking-widest bg-emerald-500/15 text-emerald-300 border-emerald-500/30">
                      Compliance Target
                    </div>
                    <div className="px-2 py-0.5 rounded border text-[10px] font-mono border-emerald-500/30 text-emerald-400 bg-emerald-500/5">
                      Primary Goal
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                    <span className="text-[10px] font-mono font-semibold text-emerald-400">12/17</span>
                  </div>
                </div>
                <div className="flex items-center gap-2 mb-1">
                  <Shield className="w-4 h-4 text-emerald-400 shrink-0" />
                  <span className="text-sm font-bold">CMMC Level 1</span>
                </div>
                <p className="text-[11px] text-muted-foreground/70 leading-relaxed mb-3">
                  BFS AI Services federal deployments posturing for full security audit — CMMC L1 first. 17 practices total, 12 auto-monitored on every SpiderClaw scan. Evidence generated continuously, not at audit time.
                </p>
                <div className="flex items-center gap-1.5 bg-background/50 border border-border/40 rounded px-2.5 py-1.5 mb-3">
                  <Lock className="w-3 h-3 text-emerald-400/60 shrink-0" />
                  <code className="flex-1 text-[10px] font-mono text-muted-foreground/70 truncate">NIST SP 800-171 · 17 practices</code>
                </div>
                <div className="grid grid-cols-2 gap-2 text-[10px]">
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Auto-monitored</div>
                    <div className="font-medium text-emerald-400/80">12 of 17 practices</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Evidence</div>
                    <div className="font-medium text-muted-foreground/80">Continuous · chain-sealed</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">Trajectory</div>
                    <div className="font-medium text-muted-foreground/80">L1 → L2 → Full audit</div>
                  </div>
                  <div className="rounded bg-background/40 border border-border/30 px-2 py-1.5">
                    <div className="font-mono uppercase tracking-widest text-muted-foreground/40 mb-0.5">SPRS Pack</div>
                    <div className="font-medium text-emerald-400/80">Auto-generated</div>
                  </div>
                </div>
              </div>
              <div className="px-4 pb-3 pt-2 border-t border-border/30">
                <a href="/partners/brown-ai" className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20 text-xs font-medium transition-colors">
                  <GraduationCap className="w-3.5 h-3.5" /> BFS AI Services partner story
                </a>
              </div>
            </motion.div>

          </div>

          {/* ── Posture trajectory bar ── */}
          <motion.div {...reveal} className="glass-panel rounded-xl border border-border p-5">
            <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-4">
              Audit posture trajectory · BFS AI Services partner deployments
            </div>
            <div className="flex items-center gap-0 flex-wrap sm:flex-nowrap">
              {[
                { stage: "CMMC L1",      sub: "17 practices · 12 auto",  color: "bg-emerald-500",    text: "text-emerald-400",   active: true  },
                { stage: "SOC 2 Type I", sub: "20 controls auto-scanned", color: "bg-cyan-500",      text: "text-cyan-400",     active: false },
                { stage: "CMMC L2",      sub: "110 practices mapped",    color: "bg-violet-500",    text: "text-violet-400",   active: false },
                { stage: "FedRAMP Tail. LI-SaaS", sub: "ATO acceleration", color: "bg-amber-500",   text: "text-amber-400",    active: false },
                { stage: "Full Audit",   sub: "Complete security posture", color: "bg-primary",     text: "text-primary",      active: false },
              ].map((s, i, arr) => (
                <div key={s.stage} className="flex items-center flex-1 min-w-0">
                  <div className={`flex-1 min-w-0 flex flex-col items-center gap-1 px-2 py-3 rounded-xl ${s.active ? "border border-emerald-500/30 bg-emerald-500/8" : "border border-border/40 bg-card/30"}`}>
                    <div className={`w-2.5 h-2.5 rounded-full ${s.active ? s.color + " ring-2 ring-emerald-500/30" : s.color + "/30"}`} />
                    <div className={`text-[11px] font-bold text-center leading-tight ${s.active ? s.text : "text-muted-foreground/40"}`}>{s.stage}</div>
                    <div className="text-[9px] font-mono text-muted-foreground/30 text-center leading-tight">{s.sub}</div>
                    {s.active && <div className="text-[8px] font-mono uppercase tracking-widest text-emerald-400 mt-0.5">Active</div>}
                  </div>
                  {i < arr.length - 1 && (
                    <ArrowRight className="w-3.5 h-3.5 text-border/50 shrink-0 mx-1" />
                  )}
                </div>
              ))}
            </div>
          </motion.div>

        </div>
      </section>

      {/* ── Who we serve ── */}
      <section className="border-b border-border/30 py-20 bg-gradient-to-br from-violet-500/3 via-transparent to-transparent">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...reveal} className="mb-12 text-center">
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
              Who we serve · Built for regulated industries
            </div>
            <h2 className="text-2xl md:text-4xl font-display font-bold">
              We speak your compliance language —{" "}
              <span className="text-primary">before you ask.</span>
            </h2>
            <p className="mt-3 text-muted-foreground max-w-2xl mx-auto">
              Six buyer verticals, each with pre-built receipt evidence and chain-native tooling already in production.
            </p>
          </motion.div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {PERSONAS.map((p, i) => (
              <motion.div
                key={p.role}
                {...cardReveal(i)}
                className="glass-panel rounded-xl border border-border p-6"
              >
                <div className={`text-[10px] font-mono uppercase tracking-widest border rounded px-2 py-0.5 inline-flex mb-4 ${p.tag}`}>
                  {p.sector}
                </div>
                <h3 className="text-base font-display font-bold text-foreground mb-1">{p.role}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed mb-4">{p.desc}</p>
                <ul className="space-y-1.5">
                  {p.capabilities.map(c => (
                    <li key={c} className="flex items-center gap-2 text-xs text-foreground/75">
                      <CheckCheck className="w-3.5 h-3.5 text-primary shrink-0" />
                      {c}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── BFS AI Services — Featured Partner ── */}
      <section className="border-t border-cyan-500/20 bg-gradient-to-r from-cyan-950/30 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-14">
          <motion.div {...reveal}>
            <div className="rounded-2xl border border-cyan-500/25 bg-card/50 backdrop-blur p-8 md:p-10 relative overflow-hidden">
              <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-cyan-500/8 blur-[100px] pointer-events-none" />
              <div className="grid lg:grid-cols-[1.1fr_0.9fr] gap-10 relative z-10">

                {/* Left */}
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/40 bg-cyan-500/10 text-cyan-400 text-[11px] font-mono uppercase tracking-[0.18em] mb-5">
                    <GraduationCap className="w-3.5 h-3.5" />
                    Featured Partner · AI Services
                  </div>
                  <h2 className="text-2xl md:text-3xl font-display font-bold mb-3 leading-tight">
                    <span className="text-cyan-400">BFS AI Services</span> — Federal AI Deployment
                  </h2>
                  <p className="text-muted-foreground text-sm leading-relaxed mb-5 max-w-lg">
                    Brown Federal Services deploys AI-governed solutions directly into DOE program offices
                    and nuclear D&amp;D sites — MARSSIM surveys, radiation telemetry, and project controls,
                    all sealed by Guardian Posse's cryptographic receipt chain. CMMC, FedRAMP, HIPAA, FISMA.
                    Every deployment offline-capable and auditor-ready.
                  </p>
                  {/* Stat strip */}
                  <div className="flex flex-wrap gap-2 mb-6">
                    {[
                      { n: "4",        label: "Phases" },
                      { n: "DOE",      label: "· NRC" },
                      { n: "CMMC",     label: "L1 + L2" },
                      { n: "FedRAMP",  label: "+ FISMA" },
                    ].map(s => (
                      <div key={s.label} className="flex flex-col items-center px-3 py-2 rounded-lg border border-cyan-500/20 bg-cyan-500/5 min-w-[60px]">
                        <span className="text-sm font-bold text-cyan-300 leading-none">{s.n}</span>
                        <span className="text-[10px] font-mono text-cyan-500/70 mt-0.5">{s.label}</span>
                      </div>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-3">
                    <a
                      href="/partners/brown-ai"
                      className="inline-flex items-center gap-2 px-5 py-2.5 bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 font-semibold rounded-lg hover:bg-cyan-500/25 transition-all text-sm"
                    >
                      Partner deployment story
                      <ArrowRight className="w-4 h-4" />
                    </a>
                    <a
                      href="https://brownfederalservices.com"
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 border border-border text-muted-foreground font-semibold rounded-lg hover:text-foreground transition-all text-sm"
                    >
                      brownfederalservices.com
                      <ArrowUpRight className="w-4 h-4" />
                    </a>
                  </div>
                </div>

                {/* Right — three pillars */}
                <div className="space-y-3">
                  {[
                    {
                      icon: BookOpen,
                      title: "AI-Governed Federal Deployment",
                      body: "4-phase service delivery — Deploy · Harden · Measure · Expand — purpose-built for compliance-bound DOE and NRC program offices.",
                    },
                    {
                      icon: ShieldCheck,
                      title: "CMMC · FedRAMP · FISMA",
                      body: "Every deployment maps to an evidence requirement. Program offices receive documentation and cryptographic receipts — not just reports.",
                    },
                    {
                      icon: Server,
                      title: "On-Prem & Air-Gap Ready",
                      body: "SpiderClaw + Guardian Posse deployed locally — no cloud dependency, no data egress, fully offline compliance monitoring.",
                    },
                  ].map(p => (
                    <div key={p.title} className="flex items-start gap-3 rounded-xl border border-cyan-500/12 bg-background/40 p-3.5">
                      <div className="shrink-0 w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                        <p.icon className="w-4 h-4 text-cyan-400" />
                      </div>
                      <div>
                        <div className="font-medium text-sm mb-0.5">{p.title}</div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{p.body}</p>
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── AI Governance posture ── */}
      <section id="posture" className="mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="mb-12">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
            Governance posture · How we think
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold">
            AI governance is architecture,{" "}
            <span className="text-primary italic">not a checkbox</span>
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            Guardian Posse builds the verification and governance layer first —
            then builds the product on top of it. Four non-negotiable postures
            apply to every product in the ecosystem.
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 gap-7">
          {PILLARS.map((p, i) => <PillarCard key={p.n} p={p} i={i} />)}
        </div>
      </section>

      {/* ── PCMrtos feature ── */}
      <section className="border-t border-border/50 bg-background/60">
        <div className="mx-auto max-w-6xl px-6 py-20">
          <motion.div {...reveal}>
            {/* Badge */}
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-rose-500/30 bg-rose-500/5 text-rose-300 text-xs font-mono mb-8">
              <Zap className="h-3.5 w-3.5" />
              PCM<sup className="text-[9px] font-bold text-rose-400">rtos</sup>
              &nbsp;· Guardian Posse · GP-#89–#125 (preparing/submitted)
            </div>

            {/* Headline */}
            <h2 className="text-4xl sm:text-5xl md:text-6xl font-display font-bold leading-[1.05] mb-8">
              PCM<sup className="text-2xl sm:text-3xl font-bold text-rose-400 align-super">rtos</sup>
              <br />
              <span className="text-rose-400">Hardware-Rooted</span>{" "}
              <span className="text-foreground">Compliance</span>
              <br />
              <span className="text-foreground">at </span>
              <span className="text-emerald-400">RTOS Speed</span>
            </h2>

            {/* Body */}
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-3xl mb-8">
              Guardian Posse's PCM-hardware-native codec and compliance layer.
              Twenty-eight interlocking innovations (GP-#89–#116, preparing) in seven
              families —{" "}
              <span className="text-foreground/80">FAM-S Codec Core</span>,{" "}
              <span className="text-foreground/80">FAM-T CRTA Chains</span>,{" "}
              <span className="text-foreground/80">FAM-U VeriGate</span>,{" "}
              <span className="text-foreground/80">FAM-V Production Bridge</span>,{" "}
              <span className="text-foreground/80">FAM-W Lifecycle & Compliance</span>,{" "}
              <span className="text-foreground/80">FAM-X Power-Adaptive Encoding</span>,{" "}
              <span className="text-foreground/80">FAM-Y Production SDK Integrity</span>{" "}
              — rooted in PCM multi-level cell physics: wear counters, MLC resistance
              states, and read-disturb thresholds are physical facts, not software
              assertions.
            </p>

            {/* Tags */}
            <div className="flex flex-wrap gap-3">
              {[
                { label: "28 innovations",         color: "border-emerald-400/30 text-emerald-300 bg-emerald-400/5" },
                { label: "7 families (S/T/U/V/W/X/Y)", color: "border-rose-400/30 text-rose-300 bg-rose-400/5" },
                { label: "GP-#89–#116",            color: "border-rose-400/30 text-rose-300 bg-rose-400/5" },
                { label: "IEC 61508 · DO-178C · IEC 62443", color: "border-sky-400/30 text-sky-300 bg-sky-400/5" },
              ].map(({ label, color }) => (
                <span key={label} className={`text-xs font-mono px-3 py-1.5 rounded-full border ${color}`}>
                  {label}
                </span>
              ))}
            </div>

            {/* CTA */}
            <div className="mt-8">
              <a
                href="/guardianposse-grid/"
                className="inline-flex items-center gap-2 text-sm font-medium text-rose-400 hover:opacity-80 transition-opacity group"
              >
                Explore the PCM<sup className="text-[9px] font-bold align-super">rtos</sup> codec →
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
              </a>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Launch AI Governer featured banner ── */}
      <section className="border-t border-border/50 mx-auto max-w-7xl px-6 py-14">
        <motion.div {...reveal}>
          <div
            className="relative rounded-2xl overflow-hidden border border-emerald-400/25 p-8 md:p-10"
            style={{ background: "linear-gradient(135deg, #020a14 0%, #031018 50%, #021008 100%)" }}
          >
            {/* Ambient glows */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute top-0 right-0 w-[500px] h-[300px] rounded-full bg-emerald-500/8 blur-[80px]" />
              <div className="absolute bottom-0 left-0 w-[400px] h-[200px] rounded-full bg-cyan-500/6 blur-[60px]" />
            </div>

            <div className="relative z-10 flex flex-col lg:flex-row lg:items-center gap-8">
              {/* Left: identity */}
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  <span className="flex items-center gap-1.5 text-[10px] font-mono font-bold uppercase tracking-[0.25em] text-emerald-400 border border-emerald-400/30 bg-emerald-400/8 px-2.5 py-1 rounded-full">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    AI Governer™ · v1.0
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-yellow-300 border border-yellow-400/30 bg-yellow-400/8 px-2.5 py-1 rounded-full">
                    PQC-Ready
                  </span>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/8 px-2.5 py-1 rounded-full">
                    SpiderClaw-Verified
                  </span>
                </div>

                <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground leading-tight mb-3">
                  Launch{" "}
                  <span style={{ background: "linear-gradient(90deg, #00C8A0 0%, #00E5FF 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
                    AI Governer
                  </span>
                </h2>
                <p className="text-base text-foreground/75 leading-relaxed max-w-xl mb-5">
                  The unified compliance operating system across every Guardian Posse product.
                  Six SpiderClaw chains active — post-quantum bound — versioned and in compliance
                  before your session starts.
                </p>

                {/* Chain status strip */}
                <div className="flex flex-wrap gap-2 mb-6">
                  {ZC_CHAINS.map((c) => (
                    <span
                      key={c.id}
                      className="inline-flex items-center gap-1.5 text-[10px] font-mono px-2.5 py-1 rounded-full border"
                      style={{ color: c.color, borderColor: `${c.color}40`, background: `${c.color}0f` }}
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ background: c.color }} />
                      {c.id}
                    </span>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <button
                    onClick={() => setGovModalOpen(true)}
                    className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-bold text-[#04111f] transition-all hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0 shadow-[0_8px_24px_-4px_rgba(0,200,160,0.35)]"
                    style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
                  >
                    <KeyRound className="h-4 w-4" />
                    Launch AI Governer
                    <ArrowRight className="h-4 w-4" />
                  </button>
                  <a
                    href="/zeroclaw-compliance"
                    className="inline-flex items-center gap-2 rounded-xl border border-emerald-400/30 px-5 py-3 text-sm font-semibold text-emerald-400 hover:bg-emerald-400/8 transition-all"
                  >
                    <Activity className="h-4 w-4" />
                    SpiderClaw Compliance
                  </a>
                </div>
              </div>

              {/* Right: PQC stat cards */}
              <div className="shrink-0 grid grid-cols-1 gap-3 w-full lg:w-64">
                {PQC_INDICATORS.map((q) => (
                  <div
                    key={q.label}
                    className="rounded-xl border border-yellow-400/15 bg-yellow-400/5 px-4 py-3"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[11px] font-mono font-bold text-yellow-300">{q.label}</span>
                      <span className="text-[9px] font-mono font-bold text-yellow-300 border border-yellow-400/30 bg-yellow-400/10 px-1.5 py-0.5 rounded-full uppercase">{q.status}</span>
                    </div>
                    <p className="text-[10px] text-foreground/55 leading-snug">{q.desc}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </motion.div>
      </section>

      {/* ── Core products ── */}
      <section id="products" className="border-t border-border/50 mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="mb-12">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
            Core products · AI governance infrastructure
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold">
            Purpose-built for critical infrastructure
          </h2>
          <p className="text-foreground/70 mt-3 max-w-2xl leading-relaxed">
            Nuclear decommissioning, engineering compliance, legal AI, and domain sovereignty —
            every product runs the same receipt-chained verification discipline.
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 gap-8">
          {CORE_PRODUCTS.map((p, i) => <ProductCard key={p.title} p={p} i={i} />)}
        </div>
      </section>

      {/* ── GP Workspace Apps ── */}
      <section className="border-t border-border/50 mx-auto max-w-7xl px-6 py-16">
        <motion.div {...reveal} className="mb-10">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-cyan-300 mb-3">
            GP Application Suite · All built &amp; owned by Guardian Posse, LLC
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold mb-3">
            The full GP platform — one sovereign stack
          </h2>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
            From bare-metal RTOS compliance to verified legal AI to nuclear field calculators —
            every app shares the same VeriGate receipt chain and GP verification standard.
          </p>
        </motion.div>

        {/* Compliance Stack rail */}
        <motion.div {...reveal} className="mb-10 p-4 rounded-2xl border border-border/40 bg-background/40 overflow-x-auto">
          <div className="flex items-center gap-0 min-w-[640px]">
            {[
              { label: "Bare Metal",   sub: "PCM^RTOS · HAL",         color: "#f59e0b", icon: Cpu },
              { label: "Network",      sub: "SPN · VeriGate relay",   color: "#38bdf8", icon: Network },
              { label: "AI Layer",     sub: "SpiderClaw · AI Gov™",    color: "#818cf8", icon: BrainCircuit },
              { label: "Compliance",   sub: "CMMC · NRC · MARSSIM",   color: "#34d399", icon: ShieldCheck },
              { label: "Evidence",     sub: "CRTA chain · receipts",  color: "#f97316", icon: FileCheck2 },
              { label: "Customer",     sub: "Guardian QS · Legal AI", color: "#e879f9", icon: Users },
            ].map((step, i, arr) => {
              const Icon = step.icon;
              return (
                <div key={step.label} className="flex items-center">
                  <div className="flex flex-col items-center gap-1.5 px-4">
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center" style={{ background: step.color + "18", border: `1px solid ${step.color}40` }}>
                      <Icon className="h-4.5 w-4.5" style={{ color: step.color }} />
                    </div>
                    <div className="text-[11px] font-bold text-center" style={{ color: step.color }}>{step.label}</div>
                    <div className="text-[9px] font-mono text-muted-foreground/60 text-center leading-tight">{step.sub}</div>
                  </div>
                  {i < arr.length - 1 && (
                    <div className="flex items-center shrink-0">
                      <div className="h-px w-6 bg-gradient-to-r from-border/60 to-border/20" />
                      <ChevronRight className="h-3.5 w-3.5 text-border/50" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>

        {/* App cards grid */}
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {[
            {
              title: "PCM^RTOS Grid",
              tagline: "Guardian Posse PCM^RTOS · AtomBeam codec", // atombeam-brand-ok
              desc: "Hardware-rooted compliance at RTOS speed. 28 innovations spanning 7 patent families — VeriGate, PCM codec, KISS install, ARCS certification, and Nucleus codec harness.",
              href: "/atombeam-grid/",
              icon: Cpu,
              color: "#38bdf8",
              badge: "Core Platform",
              bullets: ["PCM^RTOS · KISS bundle", "ARCS certification", "Nucleus harness"],
            },
            {
              title: "Guardian CRM",
              tagline: "Provable business development",
              desc: "CRM with CRTA-anchored activity receipts — every outreach, every meeting, every outcome chain-signed. Pipeline intelligence for regulated-industry sales.",
              href: "/guardian-crm/",
              icon: Users,
              color: "#818cf8",
              badge: "Platform",
              bullets: ["CRTA receipt chain", "Pipeline intelligence", "Regulated-industry BD"],
            },
            {
              title: "Verified Legal AI",
              tagline: "AI legal analysis with re-derived evidence",
              desc: "Legal AI where every case summary, citation, and regulatory mapping is independently re-derived per run — not reported. ABA + NIST + EU AI Act bundle on every output.",
              href: "/verified-legal-ai/",
              icon: Scale,
              color: "#34d399",
              badge: "Platform",
              bullets: ["Re-derived per run", "ABA + NIST + EU AI Act", "VeriGate signed outputs"],
            },
            {
              title: "AI Governance Evidence",
              tagline: "Standalone evidence artifact",
              desc: "Point-in-time AI governance evidence package — CRTA-CR, MIA-CR, IAR-CR, ACL-CR primitives. Export-ready for auditors, inspectors, and ATO packages.",
              href: "/ai-governance-evidence/",
              icon: ShieldCheck,
              color: "#f97316",
              badge: "Evidence",
              bullets: ["CRTA/MIA/IAR/ACL receipts", "Auditor-ready export", "ATO package support"],
            },
            {
              title: "Kojie AI — Nuclear Tools",
              tagline: "263 engineering calculators · Nuclear D&D",
              desc: "The full nuclear health-physics and decommissioning calculator suite. DAC, air sampling, MARSSIM, ALARA, dose tracking, contamination mapping, and 240+ more.",
              href: "/kojie-tools/",
              icon: Calculator,
              color: "#f59e0b",
              badge: "Tools",
              bullets: ["DAC · Air sampling · ALARA", "MARSSIM · NRC 10 CFR", "263 calculators total"],
            },
            {
              title: "Talent Scout",
              tagline: "AI sourcing · Nuclear &amp; ICS-cyber hiring",
              desc: "Public job board aggregating Greenhouse, Lever, Workable, SmartRecruiters, and Ashby — plus a feedback-driven AI scout for nuclear, engineering, and ICS-cybersecurity hiring.",
              href: "/kojie-talent-scout/",
              icon: Briefcase,
              color: "#e879f9",
              badge: "Platform",
              bullets: ["5 board APIs", "Apollo + Hunter", "ICS-cyber · nuclear roles"],
            },
          ].map((app, i) => (
            <motion.a
              key={app.title}
              href={app.href}
              {...cardReveal(i)}
              className="group flex flex-col rounded-2xl border border-border/50 bg-card/50 hover:border-border hover:bg-card/80 transition-all overflow-hidden"
            >
              <div className="p-6 flex-1">
                <div className="flex items-start gap-4 mb-4">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105"
                    style={{ background: app.color + "18", border: `1px solid ${app.color}35` }}>
                    <app.icon className="h-5 w-5" style={{ color: app.color }} />
                  </div>
                  <div>
                    <div className="text-[9px] font-mono uppercase tracking-widest mb-0.5" style={{ color: app.color + "99" }}>{app.badge}</div>
                    <h3 className="text-sm font-bold text-foreground group-hover:text-white transition-colors">{app.title}</h3>
                    <p className="text-[11px] text-muted-foreground">{app.tagline}</p>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground/80 leading-relaxed mb-4">{app.desc}</p>
                <ul className="space-y-1">
                  {app.bullets.map(b => (
                    <li key={b} className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <CheckCheck className="h-3 w-3 shrink-0" style={{ color: app.color }} />
                      {b}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="px-6 py-3 border-t border-border/30 flex items-center justify-between">
                <span className="text-[11px] font-mono" style={{ color: app.color + "80" }}>Open app</span>
                <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" style={{ color: app.color }} />
              </div>
            </motion.a>
          ))}
        </div>
      </section>

      {/* ── GP Platforms ── */}
      <section id="platforms" className="border-t border-border/50 mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="mb-12">
          <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-yellow-300 mb-3">
            Guardian Posse platforms · Sibling products
          </div>
          <h2 className="text-2xl md:text-4xl font-display font-bold">
            The broader GP network
          </h2>
          <p className="text-muted-foreground mt-3 max-w-2xl leading-relaxed">
            Writing, identity, recruiting, growth, and the math engine — all built
            and owned by Guardian Posse, LLC under one verification standard.
          </p>
        </motion.div>
        <div className="grid md:grid-cols-2 gap-8">
          {GP_PLATFORMS.map((p, i) => <ProductCard key={p.title} p={p} i={i} />)}
        </div>
      </section>

      {/* ── Sovereign Platform Network — backbone section ── */}
      <section className="border-t border-border/50 mx-auto max-w-7xl px-6 py-20">
        <motion.div {...reveal} className="grid md:grid-cols-2 gap-12 items-center">
          <div>
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] mb-3" style={{ color: "#10b98160" }}>
              FAM-SPN · GP-#1633–#1642 · Network backbone
            </div>
            <h2 className="text-2xl md:text-4xl font-display font-bold mb-4">
              Every site on one{" "}
              <span style={{ background: "linear-gradient(135deg, #22c55e, #10b981)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", backgroundClip: "text" }}>
                sovereign mesh.
              </span>
            </h2>
            <p className="text-slate-400 leading-relaxed mb-6">
              The Sovereign Platform Network is the routing layer that connects every GP-governed site.
              Discovery, liveness, peer routing, cross-org federation — each event is a GP receipt.
              <strong className="text-slate-200"> SPNSD-CR embeds VGSSD-CR</strong>: the platform network
              cannot be declared without the codeword bridge, transitively binding Ω₁–Ω₄ into every
              mesh declaration.
            </p>
            <div className="flex flex-wrap gap-2 mb-6">
              {["SPNDI-CR", "SPNMR-CR", "SPNPR-CR", "SPNCW-CR", "SPNHB-CR", "SPNRC-CR", "SPNFC-CR", "SPNRL-CR"].map(r => (
                <span key={r} className="text-[10px] font-mono px-2 py-0.5 rounded border" style={{ borderColor: "#10b98130", color: "#10b98180" }}>{r}</span>
              ))}
            </div>
            <a href="/sovereign-platform-network"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border text-sm font-semibold transition-all hover:opacity-90"
              style={{ borderColor: "#10b98140", color: "#10b981", background: "#10b98108", boxShadow: "0 0 16px rgba(16,185,129,0.12)" }}>
              <Network className="h-4 w-4" />
              Explore FAM-SPN · SPNSD-CR
            </a>
          </div>
          <div className="space-y-3">
            {[
              { label: "Discovery", receipt: "SPNDI-CR", desc: "Sites register domain + mesh public key" },
              { label: "Routing", receipt: "SPNPR-CR", desc: "Authenticated per-edge routing table entries" },
              { label: "Codeword index", receipt: "SPNCW-CR", desc: "VGS Ω-codewords mapped to mesh nodes" },
              { label: "Federation", receipt: "SPNFC-CR", desc: "Cross-org mesh without topology disclosure" },
              { label: "Declaration", receipt: "SPNSD-CR", desc: "Terminal: embeds VGSSD-CR transitively" },
            ].map((row, i) => (
              <div key={row.receipt} className="flex items-center gap-3 p-3 rounded-lg border border-white/5 bg-white/2">
                <div className="w-5 h-5 rounded-full flex items-center justify-center shrink-0" style={{ background: "#10b98115" }}>
                  <span className="text-[9px] font-bold" style={{ color: "#10b981" }}>{i + 1}</span>
                </div>
                <span className="text-[10px] font-mono w-24 shrink-0" style={{ color: "#10b981" }}>{row.receipt}</span>
                <span className="text-xs text-slate-400 flex-1">{row.desc}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* ── Book a call — branded ── */}
      <section id="book" className="border-t border-border/50 relative overflow-hidden">
        {/* Branded background gradient */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_center,_var(--tw-gradient-stops))] from-primary/8 via-background to-background pointer-events-none" />

        <div className="relative mx-auto max-w-6xl px-6 py-20">
          <motion.div {...reveal}>
            {/* GP identity block */}
            <div className="flex flex-col items-center text-center mb-12">
              <img
                src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                alt="Guardian Posse"
                className="h-20 w-20 object-contain mb-5 drop-shadow-[0_0_20px_rgba(56,189,248,0.30)]"
              />

              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-xs font-mono mb-5">
                <CalendarDays className="h-3.5 w-3.5" />
                30-minute intro call · no pitch deck required
              </div>

              <h2 className="text-3xl sm:text-5xl font-display font-bold text-foreground mb-4">
                Book time with <span className="text-primary">Kojie</span>
              </h2>
              <p className="text-muted-foreground max-w-xl leading-relaxed mb-6">
                Critical infrastructure, AI governance, CMMC compliance, or just a
                question — bring it. Thirty minutes, direct conversation.
              </p>

              {/* Trust badges */}
              <div className="flex flex-wrap items-center justify-center gap-3 mb-10">
                {[
                  { icon: ShieldCheck, label: "SDVOSB verified" },
                  { icon: Lock,        label: "Verified AI systems" },
                  { icon: Zap,         label: "900+ patents pending" },
                ].map(({ icon: Icon, label }) => (
                  <span key={label} className="inline-flex items-center gap-1.5 text-xs font-mono px-3 py-1.5 rounded-full border border-border bg-foreground/5 text-muted-foreground">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            {/* Booking CTA */}
            <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
              <a
                href="https://calendly.com/guardianposse/30min"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2.5 px-8 py-4 rounded-xl font-semibold text-base bg-primary text-primary-foreground hover:bg-primary/90 transition-colors shadow-[0_0_32px_-8px_rgba(56,189,248,0.45)]"
              >
                <CalendarDays className="h-5 w-5" />
                Book a 30-minute call
                <ArrowRight className="h-4 w-4" />
              </a>
              <span className="text-xs text-muted-foreground font-mono">Opens in a new tab · No account required</span>
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── AI Governer modal ── */}
      <LaunchAiGovernerModal open={govModalOpen} onClose={() => setGovModalOpen(false)} platformScores={platformScores} />

      {/* ── BFS × GP Partner modal ── */}
      <AnimatePresence>
        {bfsModalOpen && <BFsPartnerModal onClose={() => setBfsModalOpen(false)} />}
      </AnimatePresence>
      <PiGovernanceModal open={showPiGov} onClose={() => setShowPiGov(false)} />
      <DroneSwarmModal open={showDroneSwarm} onClose={() => setShowDroneSwarm(false)} />
      <DataCenterModal open={showDataCenter} onClose={() => setShowDataCenter(false)} />
      <PiEdgeAIModal open={showPiEdgeAI} onClose={() => setShowPiEdgeAI(false)} />
      <SecureLawInfraModal open={showSLI} onClose={() => setShowSLI(false)} />
      <DataCenterMeshModal open={showDcMesh} onClose={() => setShowDcMesh(false)} />
      <GovernanceFlowModal
        open={showGovernanceFlow}
        onClose={() => { setShowGovernanceFlow(false); setSimAutoStart(false); }}
        autoStart={simAutoStart}
      />

      {/* ── SpiderClaw Installer modal (admin-only) ── */}
      <AnimatePresence>
        {installerModalOpen && isAdmin && <InstallerModal onClose={() => setInstallerModalOpen(false)} />}
      </AnimatePresence>

      {/* ── LINAC Medical Mission PSA modal ── */}
      <AnimatePresence>
        {linacPsaOpen && <LinacPsaModal onClose={() => setLinacPsaOpen(false)} />}
      </AnimatePresence>
      <AnimatePresence>
        {stackOpen && <GpStackModal onClose={() => setStackOpen(false)} />}
      </AnimatePresence>
    </div>
  );
}
