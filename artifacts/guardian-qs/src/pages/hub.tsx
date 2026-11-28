import { useEffect, useState, type FormEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import SiteMeta from "@/components/SiteMeta";
import { PcmCellGrid } from "@/components/branding/PcmCellGrid";
import { SoftwareFlowGraphic } from "@/components/branding/SoftwareFlowGraphic";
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
import AiGovernanceMap from "@/components/AiGovernanceMap";
import { EcosystemDirectory } from "@/components/home/EcosystemDirectory";
import { StartHere } from "@/components/home/StartHere";
import { HubWorkflowNav } from "@/components/home/HubWorkflowNav";
import "@/components/home/hub-workflow.css";
import { CompanyMilestoneStrip } from "@/components/home/CompanyMilestones";
import { CmmcEspPanel } from "@/components/home/CmmcEspPanel";
import { getApiBase } from "@/lib/api";
import { START_PROJECT_HREF, rememberStartProjectIntent } from "@/lib/startProjectIntent";
import { resolveHubUrl } from "@/lib/hubUrl";
import { Trefoil } from "@workspace/brand-tokens/Trefoil";
import { ProjectPath } from "@workspace/brand-tokens/ProjectPath";
import { LandingJacob } from "@/components/home/LandingJacob";
import { CompanyNav } from "@workspace/brand-tokens/company-nav";
import "@/components/home/landing.css";
import {
  Sparkles, CheckCircle2, CalendarDays, Zap, Radiation, Radio, Scale, Video,
  ArrowUpRight, Lock, Bot, PenLine, Users, TrendingUp, Sigma, ChevronDown,
  ShieldCheck, FileKey2, Key, Layers, GitMerge, Cpu, Globe,
  X, KeyRound, Fingerprint, Network, CheckCheck, Activity, HardDrive, FileUp,
  GraduationCap, BookOpen, Server, ExternalLink, Database, BrainCircuit, Brain,
  Building2, WifiOff, Satellite, Navigation, Heart, Signal, TrendingDown,
  Download, Terminal, Copy, Check, ClipboardList, FileCheck2, Boxes,
  ChevronRight, ArrowLeftRight, Webhook, FileText, FlaskConical, Crosshair,
  Atom, Calculator, Briefcase, Cog, ArrowRight, Shield,
  Star, MonitorPlay, Map, Loader2, Mail, Music2, Wifi, MessageSquare, Link2, Cloud,
} from "lucide-react";

// ─── Animation presets ────────────────────────────────────────────────────────
import "@/components/home/landing.css";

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
export function ScrollCue() {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const fn = () => setVisible(window.scrollY < 120);
    window.addEventListener("scroll", fn, { passive: true });
    return () => window.removeEventListener("scroll", fn);
  }, []);
  return (
    <a
      href="#next-section"
      className={`hidden md:flex fixed bottom-6 right-6 z-40 flex-col items-center gap-1 rounded-full border border-border bg-background/90 backdrop-blur-sm px-4 py-2 shadow-lg text-muted-foreground hover:text-primary hover:border-primary/50 transition-opacity duration-300 ${visible ? "opacity-100" : "opacity-0 pointer-events-none"}`}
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


// ─── GP Platforms ─────────────────────────────────────────────────────────────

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
              href={resolveHubUrl(l.href)}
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
      href={resolveHubUrl(p.href)}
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
  { id: "verigate",          name: "VeriGate",          verticals: "Cross-domain sovereignty",      href: "/guardianposse-grid/verigate" },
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
                    href={resolveHubUrl(e.href)}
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
              href={resolveHubUrl("/ai-governance-evidence/ai-governor")}
              className="flex w-full items-center justify-center gap-3 rounded-xl px-6 py-4 text-base font-bold text-[#07192c] transition-all hover:opacity-90 hover:-translate-y-0.5 active:translate-y-0"
              style={{ background: "linear-gradient(135deg, #00C8A0 0%, #00E5FF 100%)" }}
            >
              <KeyRound className="h-5 w-5" />
              Sign In to Launch AI Governer v1.0
              <ArrowRight className="h-5 w-5" />
            </a>
            <p className="mt-3 text-center text-[11px] text-foreground/40 font-mono">
              Sign-in required · Existing governance permissions remain in effect
            </p>
          </section>

        </div>
      </motion.div>
    </div>
  );
}

// ─── 7 Competitive Advantages ─────────────────────────────────────────────────

// ─── Everything we build ───────────────────────────────────────────────────────
interface AllPlatform {
  title: string; tagline: string; desc: string; href: string;
  badge?: string; bullets: string[]; Icon: typeof Shield;
  iconBg: string; iconColor: string;
}

// ─── Who we serve ─────────────────────────────────────────────────────────────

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

// ─── Pi Node Status Card ──────────────────────────────────────────────────────
interface PiNodeStatusData {
  ok: boolean;
  generatedAt: string;
  hardware: {
    tier: string | null;
    totalRamMb: number | null;
    boardModel: string | null;
    cryptoOffload: boolean | null;
    profiledAt: string | null;
  };
  codebook: {
    tier: string | null;
    hash: string | null;
    adaptedAt: string | null;
  };
  patch: {
    currentVersion: string | null;
    lastPatchTs: string | null;
    lastPatchStatus: string | null;
    recencyStatus: "green" | "amber" | "red" | "unknown";
  };
  network: { deviceCount: number };
  dataQuality: Record<string, boolean>;
}

const TIER_COLORS: Record<string, { bg: string; text: string; border: string; label: string }> = {
  turbo:    { bg: "bg-yellow-300/10",  text: "text-yellow-300",  border: "border-yellow-300/30",  label: "TURBO"    },
  standard: { bg: "bg-primary/10",     text: "text-primary",     border: "border-primary/30",     label: "STANDARD" },
  lite:     { bg: "bg-slate-400/10",   text: "text-slate-300",   border: "border-slate-400/30",   label: "LITE"     },
};

const RECENCY_STYLE: Record<string, { dot: string; label: string; text: string }> = {
  green:   { dot: "bg-emerald-400",  label: "Current",      text: "text-emerald-400"  },
  amber:   { dot: "bg-amber-400",    label: "Aging",        text: "text-amber-400"    },
  red:     { dot: "bg-red-400",      label: "Stale",        text: "text-red-400"      },
  unknown: { dot: "bg-slate-500",    label: "No data",      text: "text-slate-400"    },
};

export function PiNodeStatusCard() {
  const [data, setData] = useState<PiNodeStatusData | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    let cancelled = false;
    const apiBase = window.location.origin;
    fetch(`${apiBase}/api/pi-node/status`, { signal: AbortSignal.timeout(8000) })
      .then(r => r.json())
      .then((d: PiNodeStatusData) => {
        if (!cancelled) { setData(d); setLoading(false); }
      })
      .catch(() => {
        if (!cancelled) { setOffline(true); setLoading(false); }
      });
    return () => { cancelled = true; };
  }, []);

  const tierKey = data?.hardware?.tier?.toLowerCase() ?? "";
  const tierStyle = TIER_COLORS[tierKey] ?? TIER_COLORS["lite"];
  const recencyKey = data?.patch?.recencyStatus ?? "unknown";
  const recencyStyle = RECENCY_STYLE[recencyKey] ?? RECENCY_STYLE["unknown"];

  const hashShort = data?.codebook?.hash
    ? `${data.codebook.hash.slice(0, 8)}…${data.codebook.hash.slice(-4)}`
    : null;

  function fmtAge(ts: string | null | undefined): string {
    if (!ts) return "—";
    try {
      const d = new Date(ts);
      const diffMs = Date.now() - d.getTime();
      const h = Math.floor(diffMs / 3_600_000);
      if (h < 1) return "< 1 h ago";
      if (h < 24) return `${h} h ago`;
      const days = Math.floor(h / 24);
      return `${days} d ago`;
    } catch { return "—"; }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay: 0.38 }}
      className="rounded-2xl border border-primary/20 bg-primary/[0.03] px-6 py-5 mb-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-primary/10 border border-primary/20">
            <Cpu className="h-4 w-4 text-primary" />
          </div>
          <div>
            <div className="text-[10px] font-mono uppercase tracking-widest text-primary/60 mb-0.5">
              FAM-SPDS · Pi Node Status · CBAD-CR / PATCH-CR / SDEP-CR
            </div>
            <div className="text-sm font-bold text-foreground leading-none">Pi Node Status</div>
          </div>
        </div>

        {/* Patch recency indicator */}
        {!loading && !offline && data && (
          <div className={`flex items-center gap-1.5 text-[11px] font-mono font-bold ${recencyStyle.text}`}>
            <span className={`w-2 h-2 rounded-full ${recencyStyle.dot} animate-pulse`} />
            {recencyStyle.label}
          </div>
        )}
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center gap-3 text-sm text-muted-foreground py-3">
          <div className="w-3 h-3 rounded-full border-2 border-primary/30 border-t-primary animate-spin" />
          Polling Pi node…
        </div>
      )}

      {/* Offline */}
      {!loading && offline && (
        <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/5 px-4 py-3">
          <WifiOff className="h-4 w-4 text-red-400 shrink-0" />
          <div>
            <div className="text-sm font-semibold text-red-300">Pi node offline</div>
            <div className="text-[11px] text-red-400/70 font-mono mt-0.5">
              /api/pi-node/status unreachable — SpiderClaw may not be running
            </div>
          </div>
        </div>
      )}

      {/* Data */}
      {!loading && !offline && data && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {/* Hardware tier */}
          <div className={`rounded-xl border ${tierStyle.border} ${tierStyle.bg} p-3.5`}>
            <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1.5">HW Tier</div>
            <div className={`text-base font-display font-bold ${tierStyle.text} leading-none mb-1`}>
              {tierStyle.label}
            </div>
            <div className="text-[10px] text-muted-foreground/60 font-mono">
              {data.hardware?.totalRamMb != null ? `${data.hardware.totalRamMb} MB RAM` : "RAM unknown"}
            </div>
            {data.hardware?.boardModel && data.hardware.boardModel !== "unknown" && (
              <div className="text-[10px] text-muted-foreground/45 font-mono mt-0.5 truncate">
                {data.hardware.boardModel}
              </div>
            )}
            {data.hardware?.cryptoOffload && (
              <div className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-mono text-emerald-400 border border-emerald-400/25 bg-emerald-400/5 px-1.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-2.5 h-2.5" />
                AES+SHA2
              </div>
            )}
          </div>

          {/* Codebook */}
          <div className="rounded-xl border border-violet-400/20 bg-violet-400/[0.04] p-3.5">
            <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1.5">Codebook</div>
            {hashShort ? (
              <>
                <div className="text-xs font-mono font-bold text-violet-300 leading-none mb-1 break-all">
                  {hashShort}
                </div>
                <div className="text-[10px] text-muted-foreground/60 font-mono capitalize">
                  {data.codebook?.tier ?? "—"} tier
                </div>
                <div className="text-[10px] text-muted-foreground/45 font-mono mt-0.5">
                  {fmtAge(data.codebook?.adaptedAt)}
                </div>
              </>
            ) : (
              <div className="text-[11px] text-muted-foreground/50 font-mono">No CBAD-CR</div>
            )}
          </div>

          {/* Patch */}
          <div className="rounded-xl border border-border/40 bg-white/[0.02] p-3.5">
            <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1.5">Patch</div>
            {data.patch?.currentVersion ? (
              <>
                <div className="text-sm font-mono font-bold text-foreground leading-none mb-1">
                  v{data.patch.currentVersion}
                </div>
                <div className={`text-[10px] font-mono ${recencyStyle.text}`}>
                  {fmtAge(data.patch?.lastPatchTs)}
                </div>
                {data.patch?.lastPatchStatus && (
                  <div className="text-[10px] text-muted-foreground/50 font-mono mt-0.5 capitalize">
                    {data.patch.lastPatchStatus}
                  </div>
                )}
              </>
            ) : (
              <div className="text-[11px] text-muted-foreground/50 font-mono">No patch state</div>
            )}
          </div>

          {/* Network */}
          <div className="rounded-xl border border-cyan-400/20 bg-cyan-400/[0.03] p-3.5">
            <div className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground/50 mb-1.5">Network</div>
            <div className="text-2xl font-display font-bold text-cyan-300 leading-none mb-1">
              {data.network?.deviceCount ?? "—"}
            </div>
            <div className="text-[10px] text-muted-foreground/60 font-mono">devices found</div>
            {data.dataQuality?.sdepReceipt && (
              <div className="mt-1.5 inline-flex items-center gap-1 text-[9px] font-mono text-cyan-400 border border-cyan-400/25 bg-cyan-400/5 px-1.5 py-0.5 rounded-full">
                <FileKey2 className="w-2.5 h-2.5" />
                SDEP-CR
              </div>
            )}
          </div>
        </div>
      )}

      {/* Data quality gaps footnote */}
      {!loading && !offline && data?.dataQuality && (
        (() => {
          const gaps = Object.entries(data.dataQuality)
            .filter(([, ok]) => !ok)
            .map(([k]) => k);
          return gaps.length > 0 ? (
            <p className="mt-3 text-[10px] font-mono text-amber-400/60">
              ⚠ Missing source files: {gaps.join(", ")} — run hw-profile.sh / codebook-adapt.sh / patch-manager.sh on the Pi
            </p>
          ) : null;
        })()
      )}
    </motion.div>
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
            <p className="text-sm text-muted-foreground mt-1">Two focus areas: AI Governance and AI Cybersecurity</p>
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

// ─── Request a Demo modal ────────────────────────────────────────────────────
const GQ_VERTICALS = [
  "Nuclear Decommissioning / D&D",
  "Critical Infrastructure (OT/ICS)",
  "AI Governance & Compliance",
  "CMMC / FedRAMP",
  "Pen Testing & Cyber",
  "Construction QS / Quantity Surveying",
  "White Label Deployment",
  "Federal / Government Contract",
  "Other",
];

function RequestDemoModal({ onClose }: { onClose: () => void }) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [vertical, setVertical] = useState(GQ_VERTICALS[0]);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const API_BASE = getApiBase();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          verticals: ["guardian-qs", vertical],
          message: message || undefined,
        }),
      });
      if (!res.ok) throw new Error("Submission failed — please email kojie@guardianposse.com directly.");
      setDone(true);
    } catch (ex: any) {
      setErr(ex.message ?? "Something went wrong.");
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
            <p className="text-xs font-mono text-primary uppercase tracking-widest mb-0.5">Guardian Posse™ · Guardian QS workspace</p>
            <h2 className="text-base font-black text-foreground">Request a Demo</h2>
          </div>
          <button
            onClick={onClose}
            className="w-8 h-8 rounded-lg border border-border/40 flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-primary/30 transition-all"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {done ? (
          <div className="px-6 py-12 text-center space-y-3">
            <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/30 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7 text-primary" />
            </div>
            <p className="text-base font-bold text-foreground">Request received.</p>
            <p className="text-sm text-muted-foreground">We'll follow up at {email} within one business day.</p>
            <button
              onClick={onClose}
              className="mt-4 px-5 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-semibold hover:bg-primary/90 transition-colors"
            >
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
                  placeholder="Jane Smith"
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
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">Area of Interest</span>
                <select
                  value={vertical} onChange={e => setVertical(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-background border border-border focus:border-primary/60 focus:outline-none text-foreground text-sm cursor-pointer"
                >
                  {GQ_VERTICALS.map(v => <option key={v} value={v}>{v}</option>)}
                </select>
              </label>
              <label className="block col-span-2">
                <span className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground mb-1.5 block">
                  Message <span className="opacity-50">(optional)</span>
                </span>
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
              type="submit"
              disabled={submitting || !name.trim() || !email.trim()}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-sm transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              {submitting ? "Sending…" : "Request Demo"}
            </button>
            <p className="text-[11px] text-muted-foreground text-center">
              Or email directly:{" "}
              <a href="mailto:kojie@guardianposse.com" className="text-primary hover:underline">kojie@guardianposse.com</a>
            </p>
          </form>
        )}
      </motion.div>
    </motion.div>
  );
}

export default function Hub() {
  useEffect(() => {
    document.title = "Guardian Posse™ — Nuclear Waste Management";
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
  const [demoOpen, setDemoOpen] = useState(false);
  const [showLibrary, setShowLibrary] = useState(true);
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
    <div className="qs-landing gp-nuclear-brand gp-hub-focused relative min-h-screen gp-forest-stage text-white">
      {/* Full-page PCM grid — fixed so it covers every section as the user scrolls */}
      <div className="gp-hub-grid fixed inset-0 pointer-events-none z-0" aria-hidden>
        <PcmCellGrid fillContainer />
      </div>
      <SiteMeta
        title="Guardian Posse™ — Nuclear Waste Management"
        description="Software for nuclear operators, DOE contractors, and engineering teams: project inputs, technical analysis, human review, and traceable evidence."
        canonical="https://guardianposse.com/"
      />


      <HubWorkflowNav onBrowse={() => setShowLibrary(true)} />
      <section data-testid="landing-hero" className="qs-landing-hero evidence-brand gp-nuclear-brand gp-forest-stage relative overflow-hidden">
        {/* Grid backdrop — fills the full card */}
        <div className="absolute inset-0 pointer-events-none opacity-10" data-testid="landing-pcm-layer">
          <PcmCellGrid maxHeight={900} />
        </div>

        <div className="qs-landing-inner relative pt-8 pb-7 sm:pt-12 sm:pb-9">
          <div className="qs-hero-layout">
          {/* Project entry leads on mobile; scope support stays alongside on desktop. */}
          <CmmcEspPanel contactHref={CALENDLY_URL} />
          <div className="qs-hero-copy">
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            className="mb-5"
          >
            <div
              className="mb-6 flex flex-wrap items-center gap-x-5 gap-y-3 sm:mb-8"
              data-testid="landing-brand-alliance"
              aria-label="Guardian Posse with Brown Federal Services"
            >
              <div className="flex items-center gap-3">
                <img
                  src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
                  alt="Guardian Posse"
                  width={80} height={80}
                  className="h-14 w-14 sm:h-20 sm:w-20 object-contain"
                />
                <p className="inline-flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-primary">
                  <Trefoil size={20} /> Guardian Posse™
                </p>
              </div>
              <span aria-hidden="true" className="hidden sm:block h-8 w-px bg-border" />
              <div className="flex items-center gap-3" data-testid="landing-bfs-secondary">
                <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">With</span>
                <img
                  src={`${import.meta.env.BASE_URL}brown-federal-services-logo-gold.png`}
                  alt="Brown Federal Services"
                  width={80} height={80}
                  className="h-14 w-14 sm:h-20 sm:w-20 object-contain"
                />
              </div>
            </div>
            <p data-testid="hero-ecosystem-positioning" className="mb-5 gp-forest-display text-lg font-semibold text-[#f5d16c] sm:text-xl">
              Nuclear operators · DOE contractors · Engineering teams
            </p>
            <h1 className="gp-forest-display max-w-4xl text-[clamp(2.25rem,5vw,3.4rem)] font-bold leading-[1.08] text-white">
              Nuclear work,{" "}
              <span className="gp-forest-gold">governed from project to evidence.</span>
            </h1>
          </motion.div>

          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.22 }}
            className="gp-forest-display mb-7 max-w-4xl text-xl leading-relaxed text-[#e1e7df] sm:text-[1.4rem]"
          >
            Connect project inputs, technical analysis, human review, and traceable evidence.
            CMMC readiness and evidence support complement your nuclear and engineering work.
          </motion.p>
          <div className="gp-forest-display mb-8 max-w-4xl text-xl leading-relaxed sm:text-[1.4rem]" data-testid="hero-deployment-note">
            <p className="mb-2 font-semibold text-[color:var(--qs-landing-orange)]" data-testid="hero-deployment-options">On-Premises. Air-Gapped Options Available.</p>
            <p className="text-[#e1e7df]">Offline capabilities depend on the installed package. Cloud-connected tools require connectivity.</p>
          </div>
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5, delay: 0.38 }}
            className="gp-hub-hero-actions grid gap-3 sm:flex sm:flex-wrap sm:items-stretch"
          >
            <a
              href={START_PROJECT_HREF}
              onClick={rememberStartProjectIntent}
              data-testid="hero-start-project"
              className="gp-hub-button gp-hub-button-primary"
            >
              Start a project <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </a>
            <a
              href="/dashboard"
              data-testid="hero-open-project"
              className="gp-hub-button gp-hub-button-quiet"
            >
              Open an existing project
            </a>
            <a href={resolveHubUrl("/sovereign-wl-composer/launch")} data-testid="hero-white-label" className="gp-hub-button gp-hub-button-white">
              <Cloud className="h-4 w-4" aria-hidden="true" /> Governance WhiteLabel <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </a>
          </motion.div>
          </div>
          </div>

          <nav aria-label="Landing resources" data-testid="hero-support-links" className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-1 border-t border-border/80 pt-3">
            <a
              href="/office-governance-demo"
              data-testid="hero-governance-telemetry"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline"
            >
              Governance Telemetry <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
            <a
              href="/rtos-telemetry"
              data-testid="hero-rtos-telemetry"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline"
            >
              RTOS Telemetry <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
            <a
              href={CALENDLY_URL}
              target="_blank"
              rel="noopener noreferrer"
              data-testid="hero-contact-us"
              className="inline-flex min-h-11 items-center gap-2 text-sm font-semibold text-muted-foreground underline-offset-4 hover:underline sm:ml-auto"
            >
              Contact us <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
            </a>
          </nav>
        </div>
      </section>

      <StartHere onBrowse={() => setShowLibrary(true)} />

      <CompanyMilestoneStrip />

      <section className="relative z-[1] overflow-hidden border-b border-teal-300/20 bg-[radial-gradient(ellipse_at_20%_60%,rgba(45,212,191,0.14),transparent_60%),#08151f]" aria-labelledby="meet-jacob-title" data-testid="home-meet-jacob">
        <div className="qs-landing-inner grid items-center gap-8 py-12 md:grid-cols-[minmax(0,220px)_1fr] md:gap-12">
          <div className="mx-auto md:mx-0">
            <LandingJacob size={200} data-testid="img-home-jacob" />
          </div>
          <div>
            <p className="mb-2 text-xs font-mono uppercase tracking-widest text-teal-300">Desktop companion · Local-first</p>
            <h2 id="meet-jacob-title" className="text-3xl font-bold md:text-4xl">Say hello to Jacob.</h2>
            <p className="mt-3 max-w-2xl text-base leading-relaxed text-foreground/80">
              Your model. Your machine. Your call. Jacob is your local desktop companion, helping you understand the next step while you stay in control. Review his advice and approve supported actions yourself.
            </p>
            <p className="mt-2 max-w-2xl text-sm text-foreground/60">Jacob provides advisory assistance, not compliance determinations or certification. Supported actions require your approval.</p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <a href="/lsoa-desktop-agent/" data-testid="link-home-meet-jacob" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-teal-300 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-teal-200 focus-visible:ring-2 focus-visible:ring-white">
                Meet Jacob <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <a href="/lsoa-dashboard" data-testid="link-home-jacob-hub" className="text-sm font-semibold text-teal-200 underline underline-offset-4">Desktop Agent Monitor</a>
            </div>
          </div>
        </div>
      </section>

      <section className="gp-forest-panel gp-nuclear-brand relative z-[1] border-b border-[color:var(--gp-nuclear-rule)]" data-testid="home-project-path">
        <details className="qs-landing-inner py-6">
          <summary>Project handoffs and deployment options</summary>
          <ProjectPath hrefs={{ intake: START_PROJECT_HREF }} resolve={resolveHubUrl} onIntake={rememberStartProjectIntent} />
          <p className="mt-4 text-base text-slate-300" data-testid="text-availability">
            Availability: the Guardian Posse cloud workspace, or a Hub installed on your own hardware at home or on site. Local Hubs work offline for the tools installed on them; cloud-only tools need a connection.
          </p>
        </details>
      </section>

      <section className="relative z-[1] border-b border-cyan-400/25 bg-[#0b192b]" aria-labelledby="nuclear-air-title" data-testid="home-nuclear-air-monitoring">
        <div className="qs-landing-inner py-9 flex flex-col md:flex-row md:items-center gap-6">
          <div className="flex-1">
            <p className="mb-2 text-xs font-mono uppercase tracking-widest text-[color:var(--qs-landing-orange)]">Nuclear workflows · Sandbox</p>
            <h2 id="nuclear-air-title" className="text-2xl font-bold">From weekly iCAM downloads to location-based air-monitoring charts.</h2>
            <p className="mt-3 text-sm text-foreground/75 max-w-3xl">Explore 13 monitors, daily averages, location history and traceable draft reports.
              Try synthetic readings or a normalized CSV in your browser. Raw instrument mapping and site-approved reporting rules are pending; no compliance or release decision is made.</p>
          </div>
          <a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/air-monitoring-sandbox`} data-testid="link-air-monitoring-sandbox"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-cyan-300 px-5 py-3 text-sm font-bold text-slate-950 hover:bg-cyan-200 focus-visible:ring-2 focus-visible:ring-white">
            Air Monitoring Sandbox <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
        </div>
      </section>

      {/* Customer outcomes: AI governance, compliance evidence and cybersecurity. */}
      <SoftwareFlowGraphic />

      <section className="relative z-[1] border-b border-border/40" data-testid="home-pillars">
        <div className="qs-landing-inner py-12 grid md:grid-cols-2 gap-6">
          <div className="flex flex-col rounded-xl border border-cyan-400/30 bg-[#111c33] shadow-lg shadow-black/30 p-5 sm:p-7">
            <h2 className="text-2xl font-display font-bold mb-2">AI Governance</h2>
            <p className="text-sm text-foreground/75 leading-relaxed mb-5">Policy checks, explicit human approval and retained receipts for AI-assisted actions. The evidence workspace is where you collect them and review where each one came from. The AI Governer button explains the sign-in step before anything opens.</p>
            <div className="mt-auto flex flex-wrap gap-3">
              <a href={resolveHubUrl("/ai-governance-evidence/")} data-testid="link-ai-governance-evidence" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground font-semibold text-sm hover:bg-primary/90">AI Governance Evidence <ArrowRight className="w-4 h-4" /></a>
              <button type="button" onClick={() => setGovModalOpen(true)} data-testid="button-open-ai-governer" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-cyan-500/40 text-cyan-300 text-sm font-semibold hover:bg-cyan-500/10">Launch AI Governer</button>
            </div>
          </div>
          <div className="flex flex-col rounded-xl border border-cyan-400/30 bg-[#111c33] shadow-lg shadow-black/30 p-5 sm:p-7">
            <h2 className="text-2xl font-display font-bold mb-2">CMMC &amp; Cybersecurity</h2>
            <p className="text-sm text-foreground/75 leading-relaxed mb-5">Support nuclear and DOE supply-chain work with CMMC readiness and evidence collection. Review AI-assisted document findings with a qualified person; software results are not certification or an assessment outcome. Licensing and readiness are stated per product.</p>
            <div className="mt-auto flex flex-wrap gap-3">
              <a href="/cyber-doc-upload" data-testid="link-cyber-doc-upload" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-sm font-semibold hover:bg-emerald-500/20">Cybersecurity Document Audit</a>
              <a href="/products" data-testid="link-product-catalogue" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-border/50 text-muted-foreground text-sm font-semibold hover:text-foreground">Product catalogue</a>
              <a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/office-governance-demo`} data-testid="link-office-governance-demo" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/40 text-primary text-sm font-semibold hover:bg-primary/10">Governance Telemetry</a>
              <a href={`${import.meta.env.BASE_URL.replace(/\/$/, "")}/rtos-telemetry`} data-testid="link-rtos-telemetry" className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-primary/40 text-primary text-sm font-semibold hover:bg-primary/10">RTOS Telemetry</a>
            </div>
          </div>
        </div>
        <div data-testid="home-action-row" className="qs-landing-inner pb-8"><div className="gp-forest-panel flex flex-wrap gap-3 rounded-xl border border-border p-4">
          <a href={resolveHubUrl("/log-agg?view=native")} data-testid="link-hub-logs" className="text-xs font-mono px-3 py-2 rounded border border-border bg-[#162036] text-slate-100 hover:text-primary hover:border-primary/60">Hub Logs</a>
          <button type="button" onClick={() => setDemoOpen(true)} data-testid="button-request-demo" className="text-xs font-mono px-3 py-2 rounded border border-border bg-[#162036] text-slate-100 hover:text-primary hover:border-primary/60">Request a demo</button>
          <button type="button" onClick={() => setStackOpen(true)} data-testid="button-view-platform-map" className="text-xs font-mono px-3 py-2 rounded border border-border bg-[#162036] text-slate-100 hover:text-primary hover:border-primary/60">View Platform Map</button>
          <button type="button" onClick={() => setShowLibrary(v => !v)} aria-expanded={showLibrary} data-testid="button-toggle-library" className="text-xs font-mono px-3 py-2 rounded border border-border bg-[#162036] text-slate-100 hover:text-primary hover:border-primary/60">
            {showLibrary ? "Hide platform navigation" : "Show platform navigation"}
          </button>
        </div></div>
      </section>

      <div id="next-section" />
      {showLibrary && (
        <EcosystemDirectory
          simulations={[
            { label: "Governance flow simulator", description: "Explore an illustrated policy-to-review workflow.", onOpen: () => setShowGovernanceFlow(true) },
            { label: "Pi governance", description: "Explore how Raspberry Pi devices fit into a governed system.", onOpen: () => setShowPiGov(true) },
            { label: "Pi Edge AI", description: "Explore the edge AI concept and its stated device boundaries.", onOpen: () => setShowPiEdgeAI(true) },
            { label: "Drone swarm", description: "Open the coordinated-drone governance illustration.", onOpen: () => setShowDroneSwarm(true) },
            { label: "Data center", description: "Open the data-center governance walkthrough.", onOpen: () => setShowDataCenter(true) },
            { label: "Data center mesh", description: "Explore governance across interconnected data centers.", onOpen: () => setShowDcMesh(true) },
            { label: "Secure law infrastructure", description: "Explore the legal-infrastructure concept and its stated scope.", onOpen: () => setShowSLI(true) },
            { label: "LINAC PSA", description: "Open the linear-accelerator screening calculator.", onOpen: () => setLinacPsaOpen(true) },
            { label: "Brown Federal Services", description: "Read the partner overview and open the partner website.", onOpen: () => setBfsModalOpen(true) },
            ...(isAdmin ? [{ label: "Installer", description: "View and copy installation instructions; no command runs automatically.", onOpen: () => setInstallerModalOpen(true) }] : []),
          ]}
        />
      )}

      <footer className="gp-hub-company-resources" aria-label="Company and reference resources">
        <p>Company, product information and reference resources</p>
        <CompanyNav base={import.meta.env.BASE_URL} hubLoginHref={`${import.meta.env.BASE_URL}sign-in?next=%2Fkojie`} />
      </footer>

      {/* ── AI Governer modal ── */}
      <ErrorBoundary label="AI Governer modal">
        <LaunchAiGovernerModal open={govModalOpen} onClose={() => setGovModalOpen(false)} platformScores={platformScores} />
      </ErrorBoundary>

      {/* ── BFS × GP Partner modal ── */}
      <ErrorBoundary label="BFS Partner modal">
        <AnimatePresence>
          {bfsModalOpen && <BFsPartnerModal onClose={() => setBfsModalOpen(false)} />}
        </AnimatePresence>
      </ErrorBoundary>

      <ErrorBoundary label="Pi Governance modal">
        <PiGovernanceModal open={showPiGov} onClose={() => setShowPiGov(false)} />
      </ErrorBoundary>
      <ErrorBoundary label="Drone Swarm modal">
        <DroneSwarmModal open={showDroneSwarm} onClose={() => setShowDroneSwarm(false)} />
      </ErrorBoundary>
      <ErrorBoundary label="Data Center modal">
        <DataCenterModal open={showDataCenter} onClose={() => setShowDataCenter(false)} />
      </ErrorBoundary>
      <ErrorBoundary label="Pi Edge AI modal">
        <PiEdgeAIModal open={showPiEdgeAI} onClose={() => setShowPiEdgeAI(false)} />
      </ErrorBoundary>
      <ErrorBoundary label="Secure Law Infra modal">
        <SecureLawInfraModal open={showSLI} onClose={() => setShowSLI(false)} />
      </ErrorBoundary>
      <ErrorBoundary label="Data Center Mesh modal">
        <DataCenterMeshModal open={showDcMesh} onClose={() => setShowDcMesh(false)} />
      </ErrorBoundary>
      <ErrorBoundary label="Governance Flow modal">
        <GovernanceFlowModal
          open={showGovernanceFlow}
          onClose={() => { setShowGovernanceFlow(false); setSimAutoStart(false); }}
          autoStart={simAutoStart}
        />
      </ErrorBoundary>

      {/* ── SpiderClaw Installer modal (admin-only) ── */}
      <ErrorBoundary label="Installer modal">
        <AnimatePresence>
          {installerModalOpen && isAdmin && <InstallerModal onClose={() => setInstallerModalOpen(false)} />}
        </AnimatePresence>
      </ErrorBoundary>

      {/* ── LINAC Medical Mission PSA modal ── */}
      <ErrorBoundary label="LINAC PSA modal">
        <AnimatePresence>
          {linacPsaOpen && <LinacPsaModal onClose={() => setLinacPsaOpen(false)} />}
        </AnimatePresence>
      </ErrorBoundary>
      <ErrorBoundary label="GP Stack modal">
        <AnimatePresence>
          {stackOpen && <GpStackModal onClose={() => setStackOpen(false)} />}
        </AnimatePresence>
      </ErrorBoundary>

      {/* ── Request a Demo modal ── */}
      <ErrorBoundary label="Request Demo modal">
        <AnimatePresence>
          {demoOpen && <RequestDemoModal onClose={() => setDemoOpen(false)} />}
        </AnimatePresence>
      </ErrorBoundary>
    </div>
  );
}
