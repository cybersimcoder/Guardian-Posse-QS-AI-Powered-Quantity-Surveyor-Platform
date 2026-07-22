import { useState, useEffect, useRef } from "react";
import { motion, useReducedMotion, AnimatePresence, type Variants } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import {
  GraduationCap, ArrowRight, ArrowUpRight, Download, ShieldCheck,
  Terminal, Server, FileCheck2, ClipboardList, BookOpen, CheckCircle2,
  Lock, Zap, Users, Activity, HardDrive, CalendarDays,
  Cpu, GitMerge, Radio, Package, Layers, Database,
  WifiOff, X, Radiation, Building2, ExternalLink, Star,
  ChevronRight, Sparkles, Scale, ShieldAlert,
  Globe, PlugZap, Fingerprint, RefreshCw, Loader2, Wifi, Signal,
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
//  Nuclear × NRC compliance data
// ─────────────────────────────────────────────────────────────────────────────

const NRC_PRACTICES = [
  {
    code: "10 CFR 73.54(b)(1)",
    title: "Defense-in-depth",
    desc: "Multi-layer protection against cyber attacks on safety/security systems.",
    gp: "ZeroClaw 6-chain PQC posture + CMMC L2 evidence",
    receipt: "ZTA-SR / GPC-CR",
    color: "border-amber-500/30 bg-amber-500/5 text-amber-400",
  },
  {
    code: "10 CFR 73.54(c)(1)",
    title: "Access controls",
    desc: "Protect and control access to CDAs — Critical Digital Assets.",
    gp: "SpiderClaw IAM scans, FAM-IT access pattern monitoring",
    receipt: "IAM-CR / DMZ-CR",
    color: "border-cyan-500/30 bg-cyan-500/5 text-cyan-400",
  },
  {
    code: "10 CFR 73.54(c)(2)",
    title: "Cyber event detection",
    desc: "Detect and respond to cyber attacks on CDAs without delay.",
    gp: "SpiderClaw continuous scans + AIGoverner^RTOS <1ms receipts",
    receipt: "CRTA-CR / NDR-CR",
    color: "border-primary/30 bg-primary/5 text-primary",
  },
  {
    code: "10 CFR 73.54(c)(3)",
    title: "Incident response",
    desc: "Recover CDAs, restore capability, and report to NRC within required windows.",
    gp: "FAM-IR incident chain: INC-CR / CTN-CR / EVD-CR / RCA-CR",
    receipt: "INC-CR / RCA-CR",
    color: "border-violet-500/30 bg-violet-500/5 text-violet-400",
  },
  {
    code: "10 CFR 73.54(d)",
    title: "Configuration management",
    desc: "Maintain secure configurations; document and control changes to CDAs.",
    gp: "FAM-CM: CFG-CR / CHG-CR / DFT-CR / CAB-CR continuous chain",
    receipt: "CFG-CR / CHG-CR",
    color: "border-emerald-500/30 bg-emerald-500/5 text-emerald-400",
  },
];

const WHITELABEL_FEATURES = [
  { icon: Building2,   title: "Your brand, your domain",       body: "Brown Federal Services Compliance Platform — powered silently by Guardian Posse. Your logo, your domain, your evidence archive name." },
  { icon: HardDrive,   title: "Offline-first by default",      body: "Nuclear facilities are air-gapped. The white-label stack runs entirely on-site — no cloud dependency, no data egress, no exceptions." },
  { icon: ShieldCheck, title: "NRC + CMMC unified evidence",    body: "One tamper-evident archive covers both NRC 73.54 and CMMC L1 requirements. Auditors from either regulator get the same sealed bundle." },
  { icon: Star,        title: "IP moat for your clients",       body: "600 filed inventions behind the receipt chain. Your clients get the protection of that IP without needing to build or maintain it." },
  { icon: Layers,      title: "Nucleus compression included",   body: "Telemetry compressed >90% before it moves. Ideal for bandwidth-limited nuclear facility networks and classified site constraints." },
  { icon: Sparkles,    title: "SpiderClaw Phase 6 lab ready",   body: "Brown AI's FDE curriculum already includes the SpiderClaw lab in Phase 6. Every graduate leaves ready to deploy the white-label stack." },
];

const OFFLINE_DEPLOY_STEPS = [
  { n: "01", head: "Hardware provisioned on-site", body: "Raspberry Pi 4+ or Linux host placed inside the nuclear facility. No internet connection ever required or configured." },
  { n: "02", head: "SpiderClaw installs in 2 minutes", body: "Single curl command. Registers as a systemd service. Runs first CMMC + NRC CDA scan automatically within 2 minutes of install." },
  { n: "03", head: "AIGoverner^RTOS stamps every event", body: "Every scan event receives a CRTA receipt at hardware speed — <1ms overhead. Chain runs entirely on local hardware." },
  { n: "04", head: "Evidence archive grows on-device", body: "All receipts, POAM entries, and compliance scores live on the local drive. Zero bytes leave the facility network." },
  { n: "05", head: "AGPP bundle exported to USB", body: "On-demand: SpiderClaw generates an Air-Gap Proof Package to USB. Handed to NRC or CMMC auditor with no network ever required." },
];

// ─────────────────────────────────────────────────────────────────────────────
//  Modal components
// ─────────────────────────────────────────────────────────────────────────────

type ModalId = "nrc" | "whitelabel" | "offline" | "otcomply" | null;

function ModalShell({
  title, badge, badgeColor, children, onClose,
}: {
  title: string;
  badge: string;
  badgeColor: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-4 sm:p-6 bg-black/70 backdrop-blur-sm overflow-y-auto"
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
            <span className={`text-[10px] font-mono uppercase tracking-widest px-2.5 py-1 rounded border mb-2 inline-block ${badgeColor}`}>{badge}</span>
            <h2 className="text-xl font-display font-bold">{title}</h2>
          </div>
          <button
            onClick={onClose}
            className="shrink-0 w-8 h-8 rounded-full border border-border flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-primary/40 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        {/* Body */}
        <div className="p-6 max-h-[70vh] overflow-y-auto">
          {children}
        </div>
      </motion.div>
    </motion.div>
  );
}

function NrcModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="NRC 10 CFR 73.54 — Cybersecurity Compliance Map" badge="Nuclear · NRC Cybersecurity" badgeColor="border-amber-500/30 bg-amber-500/8 text-amber-400" onClose={onClose}>
      <p className="text-sm text-muted-foreground leading-relaxed mb-6">
        10 CFR 73.54 requires nuclear licensees to provide high assurance that digital computer and communication systems
        and networks associated with safety functions are protected from cyber attacks. The following maps each
        capability-based requirement to specific Guardian Posse evidence receipts.
      </p>
      <div className="space-y-3 mb-6">
        {NRC_PRACTICES.map(p => (
          <div key={p.code} className={`rounded-xl border ${p.color} p-4`}>
            <div className="flex items-start justify-between gap-2 mb-1">
              <span className={`text-[10px] font-mono uppercase tracking-widest ${p.color.split(" ")[2]}`}>{p.code}</span>
              <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${p.color}`}>{p.receipt}</span>
            </div>
            <div className="font-bold text-sm mb-1">{p.title}</div>
            <p className="text-xs text-muted-foreground mb-2">{p.desc}</p>
            <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground/70">
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              {p.gp}
            </div>
          </div>
        ))}
      </div>
      <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-xs text-muted-foreground">
        <strong className="text-foreground">Honesty note:</strong> Guardian Posse produces tamper-evident evidence receipts that <em>map to</em> NRC 73.54 requirements.
        NRC cybersecurity compliance requires a full Cyber Security Plan (CSP) review by the NRC. These receipts are evidence artifacts
        for that review — not a substitute for the CSP or NRC inspector assessment.
      </div>
    </ModalShell>
  );
}

function WhitelabelModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="White-Label Program — Brown Federal Services Edition" badge="Partner · White-Label" badgeColor="border-violet-500/30 bg-violet-500/8 text-violet-400" onClose={onClose}>
      <p className="text-sm text-muted-foreground leading-relaxed mb-6">
        Brown Federal Services can offer their nuclear clients a fully-branded compliance platform — powered by the
        Guardian Posse / SpiderClaw stack — under the Brown Federal Services name. No Guardian Posse branding visible
        to end clients unless you choose to show it.
      </p>
      <div className="grid sm:grid-cols-2 gap-3 mb-6">
        {WHITELABEL_FEATURES.map(f => {
          const Icon = f.icon;
          return (
            <div key={f.title} className="rounded-xl border border-border bg-card/50 p-4">
              <div className="flex items-center gap-2 mb-2">
                <div className="w-8 h-8 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-violet-400" />
                </div>
                <span className="font-semibold text-sm">{f.title}</span>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed">{f.body}</p>
            </div>
          );
        })}
      </div>
      <div className="rounded-xl border border-violet-500/20 bg-violet-500/5 p-4 flex items-start gap-3">
        <Sparkles className="w-4 h-4 text-violet-400 shrink-0 mt-0.5" />
        <div className="text-xs text-muted-foreground">
          <strong className="text-foreground">Ready to explore the white-label program?</strong>{" "}
          Book a call with Kojie — we'll walk through the brand configuration, evidence archive setup, and
          deployment timeline for your first nuclear facility client.
        </div>
      </div>
      <div className="mt-4 flex gap-3 flex-wrap">
        <a
          href="/#book"
          onClick={onClose}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-violet-500/20 border border-violet-500/40 text-violet-300 text-sm font-semibold hover:bg-violet-500/30 transition-colors"
        >
          <CalendarDays className="w-4 h-4" /> Book a call
        </a>
        <a
          href="/whitelabel-policy"
          onClick={onClose}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-primary/30 bg-primary/8 text-primary text-sm font-semibold hover:bg-primary/15 transition-colors"
        >
          <Scale className="w-3.5 h-3.5" /> Full policy
        </a>
        <a
          href="/atombeam-grid/on-prem-deploy"
          onClick={onClose}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border text-muted-foreground text-sm font-semibold hover:text-foreground transition-colors"
        >
          On-prem docs <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </ModalShell>
  );
}

function OfflineDeployModal({ onClose }: { onClose: () => void }) {
  return (
    <ModalShell title="Offline Nuclear Facility Deployment Guide" badge="Nuclear · Air-Gap Deploy" badgeColor="border-primary/30 bg-primary/8 text-primary" onClose={onClose}>
      <p className="text-sm text-muted-foreground leading-relaxed mb-6">
        Nuclear facilities are air-gapped by design. SpiderClaw is built for exactly this environment —
        no internet dependency at any step. Here is the complete deployment architecture.
      </p>
      {/* Architecture visual */}
      <div className="rounded-xl border border-border bg-card/50 p-4 mb-6 overflow-x-auto">
        <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/40 mb-3">Facility topology · zero internet required</div>
        <div className="flex items-center gap-2 min-w-[400px]">
          {[
            { label: "Nuclear\nFacility LAN", color: "border-amber-500/40 bg-amber-500/8 text-amber-400" },
            { label: "Raspberry\nPi 4+", color: "border-primary/40 bg-primary/8 text-primary" },
            { label: "SpiderClaw\nAgent", color: "border-primary/40 bg-primary/8 text-primary" },
            { label: "Local\nArchive", color: "border-cyan-500/40 bg-cyan-500/8 text-cyan-400" },
            { label: "USB →\nAuditor", color: "border-violet-500/40 bg-violet-500/8 text-violet-400" },
          ].map((n, i, arr) => (
            <div key={n.label} className="flex items-center flex-1 min-w-0">
              <div className={`flex-1 rounded-lg border ${n.color} px-2 py-2.5 text-center text-[10px] font-mono font-bold leading-tight whitespace-pre-line`}>
                {n.label}
              </div>
              {i < arr.length - 1 && <ChevronRight className="w-3.5 h-3.5 text-border/60 shrink-0 mx-0.5" />}
            </div>
          ))}
        </div>
        <div className="mt-2 text-center text-[9px] font-mono text-amber-400/50">
          ⚠ Air-gap boundary · no internet crosses this line
        </div>
      </div>
      {/* Steps */}
      <div className="space-y-3 mb-6">
        {OFFLINE_DEPLOY_STEPS.map(s => (
          <div key={s.n} className="flex items-start gap-3 rounded-xl border border-border bg-card/40 p-4">
            <span className="text-2xl font-display font-bold text-primary/20 leading-none shrink-0">{s.n}</span>
            <div>
              <div className="font-semibold text-sm mb-1">{s.head}</div>
              <p className="text-xs text-muted-foreground">{s.body}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="flex gap-3">
        <a
          href="/atombeam-grid/offline-governance-proof"
          onClick={onClose}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-primary/10 border border-primary/30 text-primary text-sm font-semibold hover:bg-primary/20 transition-colors"
        >
          <HardDrive className="w-4 h-4" /> Offline Governance Proof
        </a>
        <a
          href="/atombeam-grid/on-prem-deploy"
          onClick={onClose}
          className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border text-muted-foreground text-sm font-semibold hover:text-foreground transition-colors"
        >
          On-prem deploy docs <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </ModalShell>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Five-layer governance stack data
// ─────────────────────────────────────────────────────────────────────────────

const FIVE_LAYERS = [
  {
    n: "L1",
    icon: Cpu,
    title: "FDE Agent — Inference",
    tag: "Brown AI trained",
    body: "The Brown AI FDE builds and deploys the agent. Every LLM call goes through a thin shim that captures input hash, model id, and response hash before returning to the caller.",
    receipts: ["input-hash", "model-id", "response-hash", "timestamp-ns"],
    latency: "0 ms",
    latencyLabel: "zero added latency",
    accent: "text-blue-400",
    border: "border-blue-500/25",
    bg: "bg-blue-500/5",
  },
  {
    n: "L2",
    icon: Lock,
    title: "CRTA Receipt — Cryptographic Stamp",
    tag: "VeriGate · sub-1ms",
    body: "HMAC-SHA-256 over the inference envelope. The prevHash from the last receipt is mixed in, closing the chain. The receipt is written to the local archive before the caller gets control back.",
    receipts: ["CRTA-CR", "prevHash-binding", "HMAC-SHA-256", "< 1ms overhead"],
    latency: "< 1ms",
    latencyLabel: "HMAC stamp overhead",
    accent: "text-primary",
    border: "border-primary/25",
    bg: "bg-primary/5",
  },
  {
    n: "L3",
    icon: Package,
    title: "Nucleus Compression — Payload Shrink",
    tag: "AtomBeam Nucleus · >90%",
    body: "Before any telemetry or receipt leaves the device, Nucleus compresses it. The chain receipt is intact and verifiable after decompression — compression is applied to the wire format, never the cryptographic content.",
    receipts: ["Nucleus-codec", ">90% reduction", "lossless", "in-line with transmission"],
    latency: "in-band",
    latencyLabel: "zero extra round-trips",
    accent: "text-cyan-400",
    border: "border-cyan-500/25",
    bg: "bg-cyan-500/5",
  },
  {
    n: "L4",
    icon: Radio,
    title: "SpiderClaw — Continuous Compliance Monitor",
    tag: "CMMC · SOC 2 · FedRAMP",
    body: "SpiderClaw runs independently on the host, scanning CMMC L1/L2, SOC 2 controls, and FedRAMP baselines on its own schedule. Every scan receipt joins the same chain — inference evidence and compliance evidence share one tamper-evident archive.",
    receipts: ["SCHC-CR", "CMMC-L1/L2", "SOC-2-TSC", "AGPP-CR"],
    latency: "async",
    latencyLabel: "never blocks inference",
    accent: "text-emerald-400",
    border: "border-emerald-500/25",
    bg: "bg-emerald-500/5",
  },
  {
    n: "L5",
    icon: Database,
    title: "AGPP Bundle — Auditor Export",
    tag: "Air-gap proof · offline-ready",
    body: "On demand — or on a schedule — SpiderClaw packages the full evidence archive into an Air-Gap Proof Package: a self-contained, verifiable bundle with every receipt, every POAM entry, and the SPRS attestation score. No internet required to generate or verify.",
    receipts: ["AGPP-CR", "SPRS-pack", "PHAR-CR", "XNWT-CR", "< 5s generation"],
    latency: "< 5s",
    latencyLabel: "full audit bundle",
    accent: "text-violet-400",
    border: "border-violet-500/25",
    bg: "bg-violet-500/5",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
//  Animated end-to-end pipeline demo
// ─────────────────────────────────────────────────────────────────────────────

const PIPELINE_STEPS = [
  {
    id: "inference",
    icon: Cpu,
    label: "FDE Agent",
    sub: "LLM inference called",
    t: "t = 0",
    color: "text-blue-400",
    border: "border-blue-500/30",
    bg: "bg-blue-500/8",
    dot: "bg-blue-500",
  },
  {
    id: "shim",
    icon: GitMerge,
    label: "Envelope capture",
    sub: "input + response hashed",
    t: "t + ~10μs",
    color: "text-blue-300",
    border: "border-blue-500/20",
    bg: "bg-blue-500/5",
    dot: "bg-blue-400",
  },
  {
    id: "crta",
    icon: Lock,
    label: "CRTA stamp",
    sub: "HMAC + prevHash bound",
    t: "t + < 1ms",
    color: "text-primary",
    border: "border-primary/30",
    bg: "bg-primary/8",
    dot: "bg-primary",
  },
  {
    id: "archive",
    icon: HardDrive,
    label: "Archive write",
    sub: "Receipt committed locally",
    t: "t + < 2ms",
    color: "text-primary",
    border: "border-primary/20",
    bg: "bg-primary/5",
    dot: "bg-primary/70",
  },
  {
    id: "nucleus",
    icon: Package,
    label: "Nucleus compress",
    sub: "Wire payload shrunk >90%",
    t: "on transmit",
    color: "text-cyan-400",
    border: "border-cyan-500/30",
    bg: "bg-cyan-500/8",
    dot: "bg-cyan-500",
  },
  {
    id: "spiderclaw",
    icon: Radio,
    label: "SpiderClaw scan",
    sub: "CMMC / SOC 2 check",
    t: "async, hourly",
    color: "text-emerald-400",
    border: "border-emerald-500/30",
    bg: "bg-emerald-500/8",
    dot: "bg-emerald-500",
  },
  {
    id: "agpp",
    icon: FileCheck2,
    label: "AGPP bundle",
    sub: "Auditor-ready export",
    t: "on-demand < 5s",
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/8",
    dot: "bg-violet-500",
  },
];

function PipelineDemo() {
  const [active, setActive] = useState(0);
  const [running, setRunning] = useState(true);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!running || reduce) return;
    timerRef.current = setInterval(() => {
      setActive(a => (a + 1) % PIPELINE_STEPS.length);
    }, 900);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [running, reduce]);

  const step = PIPELINE_STEPS[active];

  return (
    <div className="flex flex-col gap-6">
      {/* Step rail */}
      <div className="flex items-center gap-0 overflow-x-auto pb-2">
        {PIPELINE_STEPS.map((s, i) => {
          const Icon = s.icon;
          const isActive = i === active;
          const isPast   = i < active;
          return (
            <button
              key={s.id}
              onClick={() => { setRunning(false); setActive(i); }}
              className="flex-1 min-w-[80px] flex flex-col items-center gap-1.5 py-3 px-2 relative group"
            >
              {/* connector line */}
              {i < PIPELINE_STEPS.length - 1 && (
                <span
                  className="absolute right-0 top-[22px] w-1/2 h-px z-0 transition-colors duration-300"
                  style={{ background: isPast || isActive ? "var(--primary)" : "var(--border)" }}
                />
              )}
              {i > 0 && (
                <span
                  className="absolute left-0 top-[22px] w-1/2 h-px z-0 transition-colors duration-300"
                  style={{ background: i <= active ? "var(--primary)" : "var(--border)" }}
                />
              )}
              {/* dot */}
              <motion.div
                animate={isActive ? { scale: [1, 1.25, 1] } : { scale: 1 }}
                transition={{ duration: 0.4, repeat: isActive ? Infinity : 0, repeatDelay: 0.6 }}
                className={`relative z-10 w-9 h-9 rounded-full flex items-center justify-center border-2 transition-all duration-300
                  ${isActive ? `${s.border} ${s.bg}` : isPast ? "border-primary/40 bg-primary/5" : "border-border bg-card/40"}
                `}
              >
                <Icon className={`w-4 h-4 transition-colors duration-300 ${isActive ? s.color : isPast ? "text-primary/50" : "text-muted-foreground/40"}`} />
              </motion.div>
              <span className={`text-[9px] font-mono text-center leading-tight transition-colors duration-300 ${isActive ? s.color : "text-muted-foreground/50"}`}>
                {s.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Active step detail card */}
      <AnimatePresence mode="wait">
        <motion.div
          key={step.id}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.25 }}
          className={`rounded-2xl border ${step.border} ${step.bg} p-6 md:p-8 flex flex-col sm:flex-row sm:items-center gap-6`}
        >
          <div className={`shrink-0 w-14 h-14 rounded-2xl flex items-center justify-center border-2 ${step.border}`}>
            <step.icon className={`w-7 h-7 ${step.color}`} />
          </div>
          <div className="flex-1">
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <span className="font-display font-bold text-lg">{step.label}</span>
              <span className={`text-[11px] font-mono px-2.5 py-1 rounded-full border ${step.border} ${step.color}`}>
                {step.t}
              </span>
              <span className="text-[10px] font-mono text-muted-foreground/60">
                step {active + 1} / {PIPELINE_STEPS.length}
              </span>
            </div>
            <p className="text-sm text-muted-foreground">{step.sub}</p>
          </div>
          <button
            onClick={() => setRunning(r => !r)}
            className={`shrink-0 px-4 py-2 rounded-lg border text-xs font-mono uppercase tracking-wide transition-all
              ${running ? "border-primary/30 text-primary hover:bg-primary/10" : "border-border text-muted-foreground hover:text-foreground"}
            `}
          >
            {running ? "⏸ pause" : "▶ play"}
          </button>
        </motion.div>
      </AnimatePresence>

      {/* Offline note */}
      <div className="flex items-center gap-3 rounded-xl border border-border bg-card/40 px-5 py-3 text-xs text-muted-foreground">
        <WifiOff className="w-4 h-4 shrink-0 text-muted-foreground/60" />
        <span>
          Steps L1–L4 run entirely offline. Nucleus compression fires when a connection is available.
          The AGPP bundle can be exported to USB and handed to an auditor with no network ever required.
        </span>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  Component
// ─────────────────────────────────────────────────────────────────────────────

// ──────────────────────────────────── OTCOMPLY BRIDGE DATA + MODAL ──────────

const OTCOMPLY_NODES = [
  { id: "facility",   label: "Brown Federal\nFacility",    sub: "Air-gap environment",    color: "text-amber-400",   border: "border-amber-500/40",   bg: "bg-amber-500/10",   icon: Building2  },
  { id: "spider",     label: "SpiderClaw\nScanner",         sub: "Continuous CMMC scan",   color: "text-primary",     border: "border-primary/40",     bg: "bg-primary/10",     icon: ShieldCheck },
  { id: "pcm",        label: "PCM RTOS\nGate",              sub: "TSOV·ISRI·MSOV·TPRF",   color: "text-cyan-400",    border: "border-cyan-500/40",    bg: "bg-cyan-500/10",    icon: Cpu         },
  { id: "nucleus",    label: "Nucleus™\nCodec",             sub: ">90% compression",        color: "text-violet-400",  border: "border-violet-500/40",  bg: "bg-violet-500/10",  icon: Package     },
  { id: "sdk",        label: "GP SDK\nRelay",               sub: "HMAC-sealed channel",    color: "text-emerald-400", border: "border-emerald-500/40", bg: "bg-emerald-500/10", icon: PlugZap     },
  { id: "otcomply",   label: "OTComply\nPlatform",          sub: "Receipt ingested",        color: "text-orange-400",  border: "border-orange-500/40",  bg: "bg-orange-500/10",  icon: Globe       },
] as const;

const OTCOMPLY_INVENTIONS = [
  { id: "OTSC-CR",  gp: "GP-#613", pcm: "PCM-D",    title: "OTComply SDK Channel Receipt",               desc: "Tamper-evident receipt at GP SDK handshake — proves channel opened under governed, chain-connected conditions.",          color: "text-amber-400",   border: "border-amber-500/30",   bg: "bg-amber-500/6"   },
  { id: "OTNC-CR",  gp: "GP-#614", pcm: "PCM-DI",   title: "Nucleus Compressed OTComply Relay",          desc: "Nucleus >90% compression applied to OTComply stream — hash chain covers compressed payload, key bound to OTSC-CR.",      color: "text-violet-400",  border: "border-violet-500/30",  bg: "bg-violet-500/6"  },
  { id: "OTPC-CR",  gp: "GP-#615", pcm: "PCM-DII",  title: "PCM RTOS Gate for OTComply Bridge",          desc: "All four AIGoverner™ RTOS gates applied to every relay packet — kill-before-transit if any gate fails.",                  color: "text-cyan-400",    border: "border-cyan-500/30",    bg: "bg-cyan-500/6"    },
  { id: "OTBD-CR",  gp: "GP-#616", pcm: "PCM-DIII", title: "Brown Federal Offsite Deployment Channel",   desc: "End-to-end nested receipt (OTSC+OTNC+OTPC+OTComply ack) — auditor-verifiable with public keys only, no facility access.", color: "text-emerald-400", border: "border-emerald-500/30", bg: "bg-emerald-500/6" },
];

const PCM_GATES = [
  { key: "TSOV", full: "Task Sovereignty Verification",   desc: "Packet scope declared == packet content type" },
  { key: "ISRI", full: "Input Signature Range Integrity", desc: "Input data within declared type and range bounds" },
  { key: "MSOV", full: "Memory Sovereignty",              desc: "No cross-boundary memory access during encode" },
  { key: "TPRF", full: "Temporal Proof",                  desc: "Timestamp committed to chain before transit permitted" },
];

function OTComplyModal({ onClose }: { onClose: () => void }) {
  const [phase, setPhase] = useState(0);

  useEffect(() => {
    const t1 = setTimeout(() => setPhase(1), 500);
    const t2 = setTimeout(() => setPhase(2), 1400);
    const t3 = setTimeout(() => setPhase(3), 2400);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, []);

  const statusLabel = ["Initializing SDK channel…", "Establishing PCM RTOS gates…", "Compressing stream via Nucleus…", "Connected · Protected · Receipted ✓"];
  const statusColor = ["text-muted-foreground", "text-cyan-400", "text-violet-400", "text-emerald-400"];
  const nodeActive = [0, 2, 4, 6]; // phase i → first nodeActive[i] nodes lit

  return (
    <ModalShell
      title="OTComply SDK Bridge — Offsite Deployment Connection"
      badge="FAM-OB · GP SDK · PCM RTOS · Nucleus"
      badgeColor="border-orange-500/30 bg-orange-500/8 text-orange-400"
      onClose={onClose}
    >
      {/* Live status bar */}
      <div className={`flex items-center gap-2 rounded-lg border border-border bg-card/60 px-3 py-2 mb-5 text-xs font-mono transition-colors duration-500 ${statusColor[phase]}`}>
        {phase < 3
          ? <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          : <Signal className="w-3.5 h-3.5 shrink-0" />
        }
        <span>{statusLabel[phase]}</span>
        {phase === 3 && (
          <span className="ml-auto text-muted-foreground/40 text-[9px]">
            OTBD-CR · {new Date().toISOString().slice(0, 19)}Z
          </span>
        )}
      </div>

      {/* Topology — 6 nodes */}
      <div className="flex items-center gap-1 mb-5 overflow-x-auto pb-1">
        {OTCOMPLY_NODES.map((node, i) => {
          const Icon = node.icon;
          const lit = i < nodeActive[phase];
          return (
            <div key={node.id} className="flex items-center gap-1 shrink-0">
              <div className={`flex flex-col items-center gap-1 rounded-xl border px-2.5 py-2 min-w-[72px] transition-all duration-500
                ${lit ? `${node.border} ${node.bg}` : "border-border/30 bg-background/20 opacity-40"}`}>
                <Icon className={`w-4 h-4 transition-colors duration-500 ${lit ? node.color : "text-muted-foreground/30"}`} />
                <div className="text-center">
                  {node.label.split("\n").map((l, j) => (
                    <div key={j} className={`text-[9px] font-mono leading-tight transition-colors duration-500 ${j === 0 ? `font-bold ${lit ? node.color : "text-muted-foreground/30"}` : "text-muted-foreground/50"}`}>{l}</div>
                  ))}
                </div>
                <div className={`w-1.5 h-1.5 rounded-full transition-all duration-500 ${lit ? `${node.color.replace("text-", "bg-")} animate-pulse` : "bg-muted/30"}`} />
              </div>
              {i < OTCOMPLY_NODES.length - 1 && (
                <ArrowRight className={`w-3 h-3 shrink-0 transition-colors duration-500 ${i < nodeActive[phase] - 1 ? "text-border" : "text-border/20"}`} />
              )}
            </div>
          );
        })}
      </div>

      {/* PCM RTOS gates */}
      <div className="rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4 mb-5">
        <div className="text-[10px] font-mono uppercase tracking-widest text-cyan-400 mb-3">PCM RTOS — 4 governance gates · &lt;1ms per packet</div>
        <div className="grid grid-cols-2 gap-2">
          {PCM_GATES.map((g, i) => {
            const gatePhase = i < 2 ? 1 : 2;
            const passed = phase >= gatePhase;
            return (
              <div key={g.key} className={`rounded-lg border px-3 py-2 transition-all duration-500 ${passed ? "border-cyan-500/30 bg-cyan-500/8" : "border-border/30 bg-background/20 opacity-40"}`}>
                <div className="flex items-center gap-1.5 mb-0.5">
                  {passed
                    ? <CheckCircle2 className="w-3 h-3 text-cyan-400 shrink-0" />
                    : <div className="w-3 h-3 rounded-full border border-border/40 shrink-0" />
                  }
                  <span className={`text-[10px] font-mono font-bold ${passed ? "text-cyan-400" : "text-muted-foreground/30"}`}>{g.key}</span>
                </div>
                <div className="text-[9px] text-muted-foreground/60 leading-tight">{g.desc}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Chain receipt strip */}
      <div className={`rounded-xl border bg-background/40 p-3 mb-5 font-mono text-[9px] leading-relaxed transition-all duration-700 ${phase >= 3 ? "border-emerald-500/30 bg-emerald-500/5" : "border-border/20 opacity-40"}`}>
        <div className="text-[9px] font-mono uppercase tracking-widest text-emerald-400 mb-2">OTBD-CR — End-to-End Chain Receipt</div>
        <div className="space-y-0.5 text-muted-foreground/60">
          <div><span className="text-emerald-400/70">facility:</span>  brown-federal-services · NRC-site-047</div>
          <div><span className="text-emerald-400/70">otsc_root:</span> {phase >= 3 ? "0xa3f9…c81d" : "—"}</div>
          <div><span className="text-emerald-400/70">nucleus_ratio:</span> {phase >= 2 ? "91.4%" : "—"}</div>
          <div><span className="text-emerald-400/70">pcm_gates:</span> {phase >= 2 ? "TSOV✓ ISRI✓ MSOV✓ TPRF✓" : "—"}</div>
          <div><span className="text-emerald-400/70">otcomply_ack:</span> {phase >= 3 ? "receipt-ingested · counter-signed" : "—"}</div>
          <div><span className="text-emerald-400/70">otbd_hash:</span>  {phase >= 3 ? "sha256:b7e2…4f09" : "—"}</div>
        </div>
      </div>

      {/* Invention badges */}
      <div className="grid grid-cols-2 gap-2 mb-4">
        {OTCOMPLY_INVENTIONS.map(inv => (
          <div key={inv.id} className={`rounded-lg border ${inv.border} ${inv.bg} p-3`}>
            <div className="flex items-center gap-1.5 mb-1">
              <span className={`text-[9px] font-mono font-bold ${inv.color}`}>{inv.id}</span>
              <span className="text-[8px] text-muted-foreground/40">{inv.gp} · {inv.pcm}</span>
            </div>
            <div className={`text-[10px] font-semibold ${inv.color} mb-0.5`}>{inv.title}</div>
            <p className="text-[9px] text-muted-foreground/60 leading-tight">{inv.desc}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-3">
        <a href="/#book" onClick={onClose} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500/15 border border-orange-500/35 text-orange-300 text-sm font-semibold hover:bg-orange-500/25 transition-colors">
          <CalendarDays className="w-4 h-4" /> Book SDK onboarding
        </a>
        <a href="/atombeam-grid/on-prem-deploy" onClick={onClose} className="flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-border text-muted-foreground text-sm font-semibold hover:text-foreground transition-colors">
          Deploy docs <ExternalLink className="w-3.5 h-3.5" />
        </a>
      </div>
    </ModalShell>
  );
}

// ─────────────────────────────────────────────── ONBOARDING CHECKLIST ──────
const CHECKLIST_STEPS: { id: string; label: string; group: string; when: string }[] = [
  { id: "agreement",  label: "Partner agreement executed",                    group: "Setup",       when: "Day 0"   },
  { id: "install",    label: "SpiderClaw installed (one curl command)",        group: "Setup",       when: "Day 1"   },
  { id: "first-scan", label: "First CMMC L1 scan completed",                  group: "Posture",     when: "Day 1"   },
  { id: "receipt",    label: "First HMAC-signed chain receipt verified",       group: "Posture",     when: "Day 1"   },
  { id: "ai-agent",   label: "First AI agent deployed with AIGoverner™ RTOS", group: "Agentic AI",  when: "Week 1"  },
  { id: "nrc-map",    label: "NRC 73.54 evidence map reviewed",               group: "Compliance",  when: "Week 1"  },
  { id: "agpp",       label: "AGPP bundle exported (auditor-ready)",          group: "Compliance",  when: "Month 1" },
  { id: "whitelabel", label: "White-label branding configured",               group: "White-Label", when: "Month 1" },
  { id: "end-client", label: "First End Client facility deployed",            group: "White-Label", when: "Month 1+" },
];

const STORAGE_KEY = "brown-ai-onboarding-checklist";
const GROUP_COLORS: Record<string, { text: string; border: string; bg: string }> = {
  "Setup":       { text: "text-cyan-400",    border: "border-cyan-500/25",    bg: "bg-cyan-500/8"    },
  "Posture":     { text: "text-primary",     border: "border-primary/25",     bg: "bg-primary/8"     },
  "Agentic AI":  { text: "text-amber-400",   border: "border-amber-500/25",   bg: "bg-amber-500/8"   },
  "Compliance":  { text: "text-emerald-400", border: "border-emerald-500/25", bg: "bg-emerald-500/8" },
  "White-Label": { text: "text-violet-400",  border: "border-violet-500/25",  bg: "bg-violet-500/8"  },
};

function InteractiveChecklist() {
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setChecked(JSON.parse(raw));
    } catch {}
  }, []);

  function toggle(id: string) {
    setChecked(prev => {
      const next = { ...prev, [id]: !prev[id] };
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch {}
      return next;
    });
  }

  function reset() {
    setChecked({});
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
  }

  const completed = CHECKLIST_STEPS.filter(s => checked[s.id]).length;
  const pct = Math.round((completed / CHECKLIST_STEPS.length) * 100);

  const groups = Array.from(new Set(CHECKLIST_STEPS.map(s => s.group)));

  return (
    <div className="rounded-2xl border border-border bg-card/50 p-6 md:p-8">
      {/* Header + progress */}
      <div className="flex items-start justify-between gap-4 mb-6">
        <div>
          <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-1">Partner Onboarding · Progress Tracker</div>
          <h3 className="text-xl font-display font-bold">Your onboarding checklist</h3>
          <p className="text-sm text-muted-foreground mt-1">
            Track your progress from partner agreement to first End Client deployment.
            Saved automatically in your browser.
          </p>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-3xl font-display font-bold text-primary">{pct}%</div>
          <div className="text-[10px] text-muted-foreground">{completed}/{CHECKLIST_STEPS.length} complete</div>
        </div>
      </div>

      {/* Progress bar */}
      <div className="w-full h-2 rounded-full bg-muted mb-8 overflow-hidden">
        <motion.div
          className="h-full rounded-full bg-gradient-to-r from-cyan-500 via-primary to-violet-500"
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.5, ease: "easeOut" }}
        />
      </div>

      {/* Steps by group */}
      <div className="space-y-6">
        {groups.map(group => {
          const steps = CHECKLIST_STEPS.filter(s => s.group === group);
          const gc = GROUP_COLORS[group] ?? GROUP_COLORS["Setup"];
          const groupDone = steps.filter(s => checked[s.id]).length;
          return (
            <div key={group}>
              <div className={`flex items-center gap-2 mb-3`}>
                <span className={`text-[10px] font-mono uppercase tracking-widest font-semibold ${gc.text}`}>{group}</span>
                <span className={`text-[10px] px-1.5 py-0.5 rounded border ${gc.border} ${gc.bg} ${gc.text} font-mono`}>
                  {groupDone}/{steps.length}
                </span>
              </div>
              <div className="space-y-2">
                {steps.map(step => {
                  const done = !!checked[step.id];
                  return (
                    <button
                      key={step.id}
                      onClick={() => toggle(step.id)}
                      className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left transition-all duration-200 group
                        ${done
                          ? `${gc.border} ${gc.bg} opacity-80`
                          : "border-border/50 bg-background/40 hover:border-border hover:bg-card/60"
                        }`}
                    >
                      <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all
                        ${done ? `${gc.border} ${gc.bg}` : "border-muted-foreground/30"}`}>
                        {done && <CheckCircle2 className={`w-3.5 h-3.5 ${gc.text}`} />}
                      </div>
                      <span className={`flex-1 text-sm font-medium transition-colors ${done ? "line-through text-muted-foreground/60" : "text-foreground"}`}>
                        {step.label}
                      </span>
                      <span className={`text-[10px] font-mono shrink-0 ${done ? gc.text : "text-muted-foreground/40"}`}>
                        {step.when}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Footer */}
      <div className="mt-6 pt-4 border-t border-border/40 flex items-center justify-between gap-4">
        <p className="text-[11px] text-muted-foreground/50">Progress saved to browser localStorage · no account needed</p>
        {completed > 0 && (
          <button
            onClick={reset}
            className="text-[11px] text-muted-foreground/40 hover:text-muted-foreground transition-colors underline"
          >
            Reset
          </button>
        )}
      </div>
    </div>
  );
}

export default function BrownAiPartner() {
  const reduce = useReducedMotion();
  const [modal, setModal] = useState<ModalId>(null);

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
          {/* Badge row */}
          <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-center gap-2 mb-6">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-500/35 bg-cyan-500/8 px-4 py-1.5 text-sm font-mono text-cyan-400">
              <GraduationCap className="h-3.5 w-3.5" />
              Customer Onboarding Story · AI / FDE
            </div>
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/8 px-4 py-1.5 text-sm font-mono text-amber-400">
              <Radiation className="h-3.5 w-3.5" />
              Brown Federal Services · Nuclear Community
            </div>
          </motion.div>

          <motion.h1 variants={fadeUp} className="text-4xl sm:text-5xl md:text-6xl font-display font-bold tracking-tight mb-6">
            <span className="text-cyan-400">Brown AI</span>{" "}
            <span className="text-border/60">×</span>{" "}
            <span className="whitespace-nowrap">Guardian Posse<span className="text-primary">™</span></span>
          </motion.h1>

          <motion.p variants={fadeUp} className="text-lg sm:text-xl text-muted-foreground max-w-3xl mx-auto leading-relaxed mb-3">
            From FDE graduation to governed nuclear deployment — in one install.
          </motion.p>
          <motion.p variants={fadeUp} className="text-sm text-muted-foreground/70 max-w-2xl mx-auto leading-relaxed mb-10">
            Brown Federal Services trains the nuclear community's AI practitioners. Nuclear facilities are
            air-gapped by design — which makes them the perfect home for SpiderClaw's offline-first,
            chain-receipted compliance stack. This page is the reference onboarding story and the
            white-label template for nuclear clients.
          </motion.p>

          <motion.div variants={fadeUp} className="flex flex-wrap items-center justify-center gap-3">
            <a
              href="/talent-scout/brown-ai"
              className="inline-flex items-center gap-2 rounded-lg bg-cyan-500/20 border border-cyan-500/50 px-5 py-2.5 text-sm font-semibold text-cyan-300 hover:bg-cyan-500/30 transition-all"
            >
              <Download className="h-4 w-4" />
              SpiderClaw installer
            </a>
            <button
              onClick={() => setModal("offline")}
              className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/8 px-5 py-2.5 text-sm font-semibold text-amber-300 hover:bg-amber-500/15 transition-all"
            >
              <WifiOff className="h-4 w-4" />
              Nuclear facility deploy
            </button>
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

      {/* ══════════════ NUCLEAR COMMUNITY SECTION ══════════════ */}
      <section className="border-b border-amber-500/20 bg-gradient-to-br from-amber-500/5 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <motion.div {...rv} variants={stagger}>

            <motion.div variants={fadeUp} className="mb-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-amber-500/35 bg-amber-500/8 px-4 py-1.5 text-sm font-mono text-amber-400 mb-4">
                <Radiation className="h-3.5 w-3.5" />
                Brown Federal Services · Nuclear Community
              </div>
              <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
                Nuclear facilities are air-gapped by design.<br />
                <span className="text-amber-400">That makes them the ideal SpiderClaw customer.</span>
              </h2>
              <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
                Brown Federal Services serves the nuclear community — power plants, DOE facilities, and research
                reactors that already operate in offline, hardened environments. SpiderClaw's offline-first,
                chain-receipted compliance stack was built for exactly this world.
              </p>
            </motion.div>

            <div className="grid md:grid-cols-3 gap-5 mb-10">
              {([
                {
                  icon: WifiOff,
                  title: "Air-gap native",
                  body: "Nuclear control systems are intentionally isolated from the internet. SpiderClaw runs entirely on-site — no cloud dependency, no data egress. The evidence archive never leaves the facility.",
                  badge: "Zero internet required",
                  bdr: "border-amber-500/30",
                  bg: "bg-amber-500/6",
                  tc: "text-amber-400",
                },
                {
                  icon: Radiation,
                  title: "NRC 10 CFR 73.54 mapping",
                  body: "Every SpiderClaw receipt maps to a capability in the NRC nuclear cybersecurity rule. Defense-in-depth, access controls, event detection, incident response — all chain-sealed.",
                  badge: "NRC cyber rule",
                  bdr: "border-primary/30",
                  bg: "bg-primary/6",
                  tc: "text-primary",
                },
                {
                  icon: HardDrive,
                  title: "CMMC + NRC unified archive",
                  body: "DOE/DoD contractors in the nuclear space carry CMMC requirements alongside NRC cybersecurity. SpiderClaw generates evidence for both regulators from the same scan run.",
                  badge: "Dual-regulator evidence",
                  bdr: "border-emerald-500/30",
                  bg: "bg-emerald-500/6",
                  tc: "text-emerald-400",
                },
              ] as const).map(c => {
                const Icon = c.icon;
                return (
                  <motion.div key={c.title} variants={fadeUp} className={`rounded-2xl border ${c.bdr} ${c.bg} p-6 flex flex-col gap-4`}>
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center border ${c.bdr} ${c.bg}`}>
                      <Icon className={`w-5 h-5 ${c.tc}`} />
                    </div>
                    <div>
                      <div className={`text-[10px] font-mono uppercase tracking-widest mb-1 ${c.tc}`}>{c.badge}</div>
                      <h3 className="font-display font-bold text-lg mb-2">{c.title}</h3>
                      <p className="text-sm text-muted-foreground leading-relaxed">{c.body}</p>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            <motion.div variants={fadeUp} className="flex flex-wrap gap-3">
              <button
                onClick={() => setModal("nrc")}
                className="inline-flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-5 py-2.5 text-sm font-semibold text-amber-300 hover:bg-amber-500/20 transition-all"
              >
                <Radiation className="w-4 h-4" />
                NRC 73.54 compliance map
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setModal("offline")}
                className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/8 px-5 py-2.5 text-sm font-semibold text-primary hover:bg-primary/15 transition-all"
              >
                <WifiOff className="w-4 h-4" />
                Offline facility deploy guide
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setModal("whitelabel")}
                className="inline-flex items-center gap-2 rounded-lg border border-violet-500/40 bg-violet-500/8 px-5 py-2.5 text-sm font-semibold text-violet-300 hover:bg-violet-500/20 transition-all"
              >
                <Building2 className="w-4 h-4" />
                White-label program
                <ChevronRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setModal("otcomply")}
                className="inline-flex items-center gap-2 rounded-lg border border-orange-500/40 bg-orange-500/8 px-5 py-2.5 text-sm font-semibold text-orange-300 hover:bg-orange-500/20 transition-all"
              >
                <Globe className="w-4 h-4" />
                OTComply SDK bridge
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>

          </motion.div>
        </div>
      </section>

      {/* ══════════════ FIRST AGENTIC AI DEPLOYMENT ══════════════ */}
      <section className="border-b border-primary/20 bg-gradient-to-br from-primary/5 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <motion.div {...rv} variants={stagger}>

            <motion.div variants={fadeUp} className="mb-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/35 bg-primary/8 px-4 py-1.5 text-sm font-mono text-primary mb-4">
                <Cpu className="h-3.5 w-3.5" />
                First Agentic AI Deployment · Nuclear Operations
              </div>
              <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
                Every AI agent decision inside a nuclear facility<br />
                <span className="text-primary">must be provably within bounds — before it acts.</span>
              </h2>
              <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
                Brown Federal Services isn't just posturing for compliance. They are deploying AI agents
                into nuclear operations. AIGoverner™ RTOS intercepts every inference, runs four policy
                gates, and stamps a chain receipt — in under 1ms — before any output reaches an actuator.
              </p>
            </motion.div>

            {/* Three nuclear AI agent use cases */}
            <div className="grid md:grid-cols-3 gap-5 mb-8">
              {([
                {
                  icon: Radio,
                  title: "Anomaly Detection Agent",
                  scenario: "Monitors reactor sensor telemetry. Flags deviations from safe operating parameters.",
                  gates: ["TSOV: task sovereignty verified", "ISRI: sensor input range checked", "MSOV: no memory boundary cross", "TPRF: temporal proof sealed"],
                  receipt: "CRTA-CR · NDR-CR",
                  tc: "text-amber-400", bdr: "border-amber-500/30", bg: "bg-amber-500/6",
                },
                {
                  icon: Activity,
                  title: "Predictive Maintenance Agent",
                  scenario: "Analyzes equipment degradation curves. Schedules maintenance before failure.",
                  gates: ["TSOV: agent scope bounded", "ISRI: degradation data validated", "MSOV: no write outside sandbox", "TPRF: inference timestamp bound"],
                  receipt: "CRTA-CR · CFG-CR",
                  tc: "text-primary", bdr: "border-primary/30", bg: "bg-primary/6",
                },
                {
                  icon: ShieldCheck,
                  title: "Safety Compliance Monitor",
                  scenario: "Continuously verifies safety system states against 10 CFR 50.55(a) criteria.",
                  gates: ["TSOV: compliance scope only", "ISRI: safety data integrity check", "MSOV: read-only assertion", "TPRF: audit timestamp committed"],
                  receipt: "CRTA-CR · INC-CR",
                  tc: "text-emerald-400", bdr: "border-emerald-500/30", bg: "bg-emerald-500/6",
                },
              ] as const).map(c => {
                const Icon = c.icon;
                return (
                  <motion.div key={c.title} variants={fadeUp} className={`rounded-2xl border ${c.bdr} ${c.bg} p-5 flex flex-col gap-4`}>
                    <div className="flex items-center gap-2">
                      <div className={`w-9 h-9 rounded-lg flex items-center justify-center border ${c.bdr} ${c.bg} shrink-0`}>
                        <Icon className={`w-4 h-4 ${c.tc}`} />
                      </div>
                      <div>
                        <div className={`text-[10px] font-mono uppercase tracking-widest ${c.tc}`}>AI Agent · Nuclear Ops</div>
                        <div className="font-bold text-sm">{c.title}</div>
                      </div>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{c.scenario}</p>

                    {/* AIGoverner^RTOS gate flow */}
                    <div className={`rounded-xl border ${c.bdr} bg-background/40 p-3`}>
                      <div className={`text-[9px] font-mono uppercase tracking-widest ${c.tc} mb-2`}>
                        AIGoverner™ RTOS · 4 policy gates · &lt;1ms
                      </div>
                      <div className="space-y-1">
                        {c.gates.map((g, i) => (
                          <div key={g} className="flex items-center gap-2">
                            <span className={`w-4 h-4 rounded text-[8px] font-mono font-bold flex items-center justify-center border ${c.bdr} ${c.bg} ${c.tc} shrink-0`}>
                              {["T", "I", "M", "P"][i]}
                            </span>
                            <span className="text-[10px] text-muted-foreground/70">{g}</span>
                          </div>
                        ))}
                      </div>
                      <div className={`mt-2 pt-2 border-t ${c.bdr} flex items-center gap-1.5`}>
                        <span className={`w-1.5 h-1.5 rounded-full ${c.tc.replace("text-", "bg-")} animate-pulse`} />
                        <span className={`text-[9px] font-mono font-semibold ${c.tc}`}>→ {c.receipt}</span>
                        <span className="text-[9px] text-muted-foreground/40 ml-1">chain receipt sealed</span>
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Governance receipt chain visual */}
            <motion.div variants={fadeUp} className="rounded-xl border border-border bg-card/30 px-5 py-4 flex flex-wrap items-center gap-3 text-[11px] font-mono">
              <span className="text-muted-foreground/40 uppercase tracking-widest text-[9px]">Governance chain:</span>
              {[
                { label: "AI Agent decides", color: "text-amber-400", bg: "bg-amber-500/10", border: "border-amber-500/30" },
                { label: "→ AIGoverner^RTOS gates", color: "text-primary", bg: "bg-primary/10", border: "border-primary/30" },
                { label: "→ CRTA receipt stamped", color: "text-cyan-400", bg: "bg-cyan-500/10", border: "border-cyan-500/30" },
                { label: "→ Chain sealed to archive", color: "text-violet-400", bg: "bg-violet-500/10", border: "border-violet-500/30" },
                { label: "→ AGPP bundle ready", color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30" },
              ].map(s => (
                <span key={s.label} className={`px-2 py-1 rounded-lg border ${s.border} ${s.bg} ${s.color}`}>{s.label}</span>
              ))}
              <span className="ml-auto text-muted-foreground/30 text-[9px]">NRC auditor reads the same archive · no reconstruction</span>
            </motion.div>

          </motion.div>
        </div>
      </section>

      {/* ══════════════════════════════════════════════════════ THE GAP */}
      <section className="border-b border-border/40 bg-gradient-to-r from-background via-card/30 to-background">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <motion.div {...rv} variants={stagger} className="grid md:grid-cols-2 gap-8">

            {/* Left — what Brown Federal needs */}
            <motion.div variants={fadeUp} className="rounded-2xl border border-cyan-500/25 bg-card/60 p-8">
              <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/25 flex items-center justify-center mb-5">
                <Cpu className="w-5 h-5 text-cyan-400" />
              </div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-cyan-400 mb-2">What Brown Federal Services needs</div>
              <h3 className="text-xl font-display font-bold mb-3">Governed agentic AI deployment</h3>
              <p className="text-muted-foreground text-sm leading-relaxed mb-5">
                Brown Federal Services is deploying their <strong className="text-foreground">first AI agent</strong> into
                nuclear facility operations. The challenge isn't training — it's governance.
                Every AI decision inside a nuclear facility must be provably within bounds,
                receipted, and auditable on demand.
              </p>
              <ul className="space-y-2">
                {[
                  "AI agent decisions governed at hardware speed — not after the fact",
                  "Every inference produces a tamper-evident chain receipt",
                  "NRC 73.54 + CMMC evidence from the same run — no double-work",
                  "Fully offline — no internet dependency inside the facility",
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-cyan-500 shrink-0 mt-0.5" />
                    <span className="text-foreground/80">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            {/* Right — what Guardian Posse delivers */}
            <motion.div variants={fadeUp} className="rounded-2xl border border-primary/25 bg-primary/5 p-8">
              <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/25 flex items-center justify-center mb-5">
                <Layers className="w-5 h-5 text-primary" />
              </div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-primary mb-2">What Guardian Posse delivers</div>
              <h3 className="text-xl font-display font-bold mb-3">The complete governed stack</h3>
              <p className="text-muted-foreground text-sm leading-relaxed mb-5">
                SpiderClaw + AIGoverner™ RTOS + Nucleus is the governed AI agent infrastructure
                Brown Federal needs. One install. Runs entirely inside the facility.
                Every AI agent action sealed to a chain receipt before it reaches an actuator.
              </p>
              <ul className="space-y-2">
                {[
                  "SpiderClaw: CMMC + NRC continuous compliance monitor",
                  "AIGoverner™ RTOS: runtime governance gate on every AI inference",
                  "Nucleus codec: >90% payload compression, air-gap ready",
                  "AGPP export: auditor package on demand, USB deliverable",
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                    <span className="text-foreground/80">{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

          </motion.div>
        </div>
      </section>

      {/* ══════════════ OTCOMPLY SDK BRIDGE SECTION ══════════════ */}
      <section className="border-b border-orange-500/20 bg-gradient-to-br from-orange-500/5 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <motion.div {...rv} variants={stagger}>

            <motion.div variants={fadeUp} className="mb-10 flex flex-col md:flex-row md:items-end gap-6 justify-between">
              <div>
                <div className="inline-flex items-center gap-2 rounded-full border border-orange-500/35 bg-orange-500/8 px-4 py-1.5 text-sm font-mono text-orange-400 mb-4">
                  <Globe className="h-3.5 w-3.5" />
                  FAM-OB · OTComply SDK Bridge · Nucleus Offsite · PCM RTOS
                </div>
                <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
                  OTComply receives. Nucleus compresses.<br />
                  <span className="text-orange-400">PCM RTOS governs every packet.</span>
                </h2>
                <p className="text-muted-foreground text-sm max-w-2xl leading-relaxed">
                  Brown Federal Services connects their air-gapped nuclear facility to the OTComply compliance platform
                  via the Guardian Posse SDK. Every data packet is gated by PCM RTOS, compressed {">"}90% by Nucleus
                  for the offsite relay, and sealed end-to-end in an OTBD-CR chain receipt.
                </p>
              </div>
              <button
                onClick={() => setModal("otcomply")}
                className="shrink-0 inline-flex items-center gap-2 rounded-xl border border-orange-500/40 bg-orange-500/10 px-6 py-3 text-sm font-semibold text-orange-300 hover:bg-orange-500/20 transition-all"
              >
                <Wifi className="w-4 h-4" />
                View live SDK connection
                <ChevronRight className="w-4 h-4" />
              </button>
            </motion.div>

            {/* Topology pipeline */}
            <motion.div variants={fadeUp} className="rounded-2xl border border-border bg-card/30 p-6 mb-8">
              <div className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mb-4">
                Offsite deployment topology · Brown Federal → OTComply
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {OTCOMPLY_NODES.map((node, i) => {
                  const Icon = node.icon;
                  return (
                    <div key={node.id} className="flex items-center gap-2">
                      <div className={`rounded-xl border ${node.border} ${node.bg} px-3 py-2.5 flex items-center gap-2`}>
                        <Icon className={`w-4 h-4 ${node.color} shrink-0`} />
                        <div>
                          <div className={`text-[10px] font-mono font-bold ${node.color}`}>{node.label.split("\n")[0]}</div>
                          <div className="text-[9px] text-muted-foreground/50">{node.sub}</div>
                        </div>
                        <div className={`w-1.5 h-1.5 rounded-full ${node.color.replace("text-", "bg-")} animate-pulse shrink-0`} />
                      </div>
                      {i < OTCOMPLY_NODES.length - 1 && (
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground/30 shrink-0" />
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-6 text-[11px] font-mono text-muted-foreground/60">
                <span><span className="text-emerald-400 font-bold">✓</span> OTSC-CR — channel receipt at handshake</span>
                <span><span className="text-violet-400 font-bold">✓</span> OTNC-CR — Nucleus compression proof</span>
                <span><span className="text-cyan-400 font-bold">✓</span> OTPC-CR — PCM RTOS gate log per packet</span>
                <span><span className="text-orange-400 font-bold">✓</span> OTBD-CR — end-to-end deployment receipt</span>
              </div>
            </motion.div>

            {/* 4-stat strip */}
            <motion.div variants={fadeUp} className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
              {[
                { stat: ">90%",   label: "Nucleus compression",       sub: "offsite relay bandwidth", color: "text-violet-400" },
                { stat: "<1ms",   label: "PCM RTOS gate latency",     sub: "per packet, all 4 gates", color: "text-cyan-400" },
                { stat: "4",      label: "Invention chain receipts",  sub: "GP-#613 through #616",    color: "text-orange-400" },
                { stat: "0",      label: "Facility internet required", sub: "fully air-gap compatible", color: "text-emerald-400" },
              ].map(s => (
                <div key={s.label} className="rounded-xl border border-border bg-card/30 p-4 text-center">
                  <div className={`text-2xl font-display font-bold ${s.color}`}>{s.stat}</div>
                  <div className="text-[11px] font-semibold text-foreground/80 mt-1">{s.label}</div>
                  <div className="text-[10px] text-muted-foreground/50">{s.sub}</div>
                </div>
              ))}
            </motion.div>

            {/* 4 invention cards */}
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-4">
              {OTCOMPLY_INVENTIONS.map(inv => (
                <motion.div key={inv.id} variants={fadeUp} className={`rounded-xl border ${inv.border} ${inv.bg} p-4`}>
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-[10px] font-mono font-bold ${inv.color}`}>{inv.id}</span>
                    <span className="text-[9px] font-mono text-muted-foreground/40">{inv.pcm}</span>
                  </div>
                  <div className={`text-xs font-bold ${inv.color} mb-1`}>{inv.gp}</div>
                  <div className="text-[11px] font-semibold text-foreground/80 mb-2 leading-tight">{inv.title}</div>
                  <p className="text-[10px] text-muted-foreground/60 leading-relaxed">{inv.desc}</p>
                </motion.div>
              ))}
            </div>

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

      {/* ════════════════════════════════════ SUB-1MS STAT BAND */}
      <section className="border-b border-border/40 bg-[#06100a]">
        <div className="mx-auto max-w-7xl px-6 py-14">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="text-center mb-10">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-primary/30 bg-primary/5 text-primary text-[11px] font-mono uppercase tracking-[0.18em] mb-4">
                <Zap className="w-3 h-3" />
                End-to-end governance · performance story
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold mb-3">
                Governance that doesn't slow your agents.{" "}
                <span className="text-primary">At all.</span>
              </h2>
              <p className="text-muted-foreground text-sm max-w-2xl mx-auto leading-relaxed">
                Every Brown AI FDE deployment runs the Nucleus receipt chain alongside inference — not between
                calls, not in a batch, not post-hoc. The cryptographic stamp happens in the same
                microsecond window as the model response. The agent never waits for governance.
              </p>
            </motion.div>

            <motion.div variants={stagger} className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {[
                { n: "< 1ms",   label: "Receipt overhead",      sub: "CRTA stamp per inference",          color: "text-primary",      border: "border-primary/25",    bg: "bg-primary/5"   },
                { n: ">90%",    label: "Nucleus compression",   sub: "Telemetry payload reduction",       color: "text-cyan-400",     border: "border-cyan-500/25",   bg: "bg-cyan-500/5"  },
                { n: "< 2min",  label: "First receipt",         sub: "Install → first signed scan",       color: "text-emerald-400",  border: "border-emerald-500/25",bg: "bg-emerald-500/5"},
                { n: "< 5s",    label: "AGPP bundle",           sub: "Full offline audit pack on-demand", color: "text-violet-400",   border: "border-violet-500/25", bg: "bg-violet-500/5"},
              ].map((s, i) => (
                <motion.div
                  key={s.label}
                  variants={fadeUp}
                  custom={i}
                  className={`rounded-2xl border ${s.border} ${s.bg} p-6 text-center`}
                >
                  <div className={`text-4xl font-display font-bold leading-none mb-2 ${s.color}`}>{s.n}</div>
                  <div className="text-sm font-semibold text-foreground mb-1">{s.label}</div>
                  <div className="text-[11px] text-muted-foreground/70 font-mono">{s.sub}</div>
                </motion.div>
              ))}
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ════════════════════════════════ END-TO-END PIPELINE */}
      <section className="border-b border-border/40 py-20 bg-gradient-to-br from-background via-card/20 to-background">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-12 text-center">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
                The Governance Pipeline · Inference to Auditor
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold">
                From model call to auditor-ready evidence.{" "}
                <span className="text-primary">Seven steps.</span>
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl mx-auto text-sm leading-relaxed">
                This is exactly what happens on every inference a Brown AI FDE deployment makes —
                automatically, with no manual intervention.
              </p>
            </motion.div>
          </motion.div>

          <PipelineDemo />
        </div>
      </section>

      {/* ════════════════════════════════ FIVE-LAYER STACK */}
      <section className="border-b border-border/40 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-12">
              <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-primary mb-3">
                Five layers · every FDE deployment
              </div>
              <h2 className="text-3xl md:text-4xl font-display font-bold max-w-2xl">
                Every layer governed.{" "}
                <span className="text-primary">Nothing uncovered.</span>
              </h2>
              <p className="mt-3 text-muted-foreground max-w-2xl text-sm leading-relaxed">
                A Brown AI graduate's production deployment runs all five layers simultaneously.
                Each layer feeds the next. The auditor sees a single unbroken chain from
                the first inference to the current hour.
              </p>
            </motion.div>

            <div className="space-y-3">
              {FIVE_LAYERS.map((layer, i) => {
                const Icon = layer.icon;
                return (
                  <motion.div
                    key={layer.n}
                    variants={fadeUp}
                    custom={i}
                    className={`flex items-start gap-5 rounded-2xl border ${layer.border} ${layer.bg} p-5 md:p-6`}
                  >
                    {/* Layer number */}
                    <div className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center font-display font-bold text-sm border ${layer.border} ${layer.bg}`}>
                      <span className={layer.accent}>{layer.n}</span>
                    </div>
                    {/* Icon */}
                    <div className={`shrink-0 w-10 h-10 rounded-xl flex items-center justify-center border ${layer.border}`}>
                      <Icon className={`w-5 h-5 ${layer.accent}`} />
                    </div>
                    {/* Content */}
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-display font-bold text-base">{layer.title}</span>
                        <span className={`text-[10px] font-mono px-2 py-0.5 rounded border ${layer.border} ${layer.accent} opacity-80`}>
                          {layer.tag}
                        </span>
                      </div>
                      <p className="text-sm text-muted-foreground leading-relaxed mb-2">{layer.body}</p>
                      <div className="flex flex-wrap gap-x-4 gap-y-1">
                        {layer.receipts.map(r => (
                          <span key={r} className={`text-[10px] font-mono ${layer.accent} opacity-70`}>{r}</span>
                        ))}
                      </div>
                    </div>
                    {/* Latency badge */}
                    <div className="shrink-0 hidden sm:flex flex-col items-end gap-1">
                      <span className={`text-xs font-mono font-bold ${layer.accent}`}>{layer.latency}</span>
                      <span className="text-[10px] text-muted-foreground/50">{layer.latencyLabel}</span>
                    </div>
                  </motion.div>
                );
              })}
            </div>

            {/* Connecting arrow / chain message */}
            <motion.div variants={fadeUp} className="mt-8 rounded-xl border border-primary/20 bg-primary/5 p-5 flex items-center gap-4">
              <Layers className="w-5 h-5 text-primary shrink-0" />
              <p className="text-sm text-muted-foreground leading-relaxed">
                <strong className="text-foreground">One unbroken chain.</strong>{" "}
                Every receipt at every layer links to the one before it via <code className="text-primary text-xs font-mono">prevHash</code>.
                An auditor can start at any AGPP bundle and trace backward through every inference,
                every compliance scan, every offline period — to the install moment.
                No gaps. No claims without evidence.
              </p>
            </motion.div>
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

      {/* ══════════════ ONBOARDING PROGRESS TRACKER ══════════════ */}
      <section className="border-b border-border/40 py-16">
        <div className="mx-auto max-w-4xl px-6">
          <motion.div {...rv} variants={stagger}>
            <motion.div variants={fadeUp} className="mb-8 text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-primary/30 bg-primary/8 px-4 py-1.5 text-sm font-mono text-primary mb-3">
                <ClipboardList className="h-3.5 w-3.5" />
                Interactive · Onboarding Progress
              </div>
              <h2 className="text-2xl md:text-3xl font-display font-bold">
                From partner agreement to<br />
                <span className="text-primary">first governed deployment</span>
              </h2>
              <p className="mt-2 text-muted-foreground text-sm max-w-xl mx-auto">
                9 steps. Browser-saved. Check them off as you go — no login required.
              </p>
            </motion.div>
            <motion.div variants={fadeUp}>
              <InteractiveChecklist />
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* ══════════════ WHITE-LABEL PROGRAM BAND ══════════════ */}
      <section className="border-b border-violet-500/20 bg-gradient-to-br from-violet-500/5 via-background to-background">
        <div className="mx-auto max-w-7xl px-6 py-16">
          <motion.div {...rv} variants={stagger}>

            <motion.div variants={fadeUp} className="mb-10">
              <div className="inline-flex items-center gap-2 rounded-full border border-violet-500/35 bg-violet-500/8 px-4 py-1.5 text-sm font-mono text-violet-400 mb-4">
                <Building2 className="h-3.5 w-3.5" />
                White-Label Program · Nuclear Deployment
              </div>
              <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
                Brown Federal Services can offer their own compliance platform<br />
                <span className="text-violet-400">to every nuclear client — powered by Guardian Posse.</span>
              </h2>
              <p className="text-muted-foreground text-sm max-w-3xl leading-relaxed">
                No Guardian Posse branding visible to end clients unless you choose it. Your brand, your domain,
                your evidence archive. The chain receipts and 600 filed inventions behind them stay intact.
              </p>
            </motion.div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
              {WHITELABEL_FEATURES.map(f => {
                const Icon = f.icon;
                return (
                  <motion.div key={f.title} variants={fadeUp} className="rounded-xl border border-border bg-card/50 p-5">
                    <div className="flex items-center gap-2 mb-3">
                      <div className="w-9 h-9 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4 text-violet-400" />
                      </div>
                      <span className="font-semibold text-sm">{f.title}</span>
                    </div>
                    <p className="text-xs text-muted-foreground leading-relaxed">{f.body}</p>
                  </motion.div>
                );
              })}
            </div>

            <motion.div variants={fadeUp} className="flex flex-wrap gap-3">
              <button
                onClick={() => setModal("whitelabel")}
                className="inline-flex items-center gap-2 rounded-lg bg-violet-500/20 border border-violet-500/50 px-6 py-3 text-sm font-semibold text-violet-300 hover:bg-violet-500/30 transition-all"
              >
                <Building2 className="w-4 h-4" />
                Explore the white-label program
                <ChevronRight className="w-4 h-4" />
              </button>
              <a
                href="/atombeam-grid/on-prem-deploy"
                className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-semibold text-muted-foreground hover:text-foreground transition-all"
              >
                On-prem deploy docs
                <ExternalLink className="w-4 h-4" />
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

      {/* ══════════════ MODALS ══════════════ */}
      <AnimatePresence>
        {modal === "nrc"        && <NrcModal        onClose={() => setModal(null)} />}
        {modal === "whitelabel" && <WhitelabelModal  onClose={() => setModal(null)} />}
        {modal === "offline"    && <OfflineDeployModal onClose={() => setModal(null)} />}
        {modal === "otcomply"  && <OTComplyModal      onClose={() => setModal(null)} />}
      </AnimatePresence>
    </div>
  );
}
