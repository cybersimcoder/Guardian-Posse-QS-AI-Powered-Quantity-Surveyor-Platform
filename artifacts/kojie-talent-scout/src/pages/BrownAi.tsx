import { useEffect, useState } from "react";
import { Link } from "wouter";
import { motion, useReducedMotion } from "framer-motion";
import SiteMeta from "@/components/SiteMeta";
import { API_BASE, recruitingHeaders as apiHeaders } from "@/lib/recruitingApi";
import {
  ExternalLink, Download, ShieldCheck, BookOpen, ArrowRight,
  CheckCircle2, Terminal, Users, Lock, Cpu, Layers, ChevronRight,
  Zap, Brain, Server, Copy, Check, MemoryStick, Activity,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
//  Types (mirrors the partner-brown-ai API shape)
// ─────────────────────────────────────────────────────────────────────────────
type BfsPartner = { companyName: string; tagline: string; description: string; website: string; careersUrl: string };
type BfsJob = { id: number; externalId: string; title: string; location?: string | null; department?: string | null; workType?: string | null; applyUrl: string };

// ─────────────────────────────────────────────────────────────────────────────
//  BFS AI Services Curriculum — phase breakdown
// ─────────────────────────────────────────────────────────────────────────────
const PHASES = [
  {
    phase: "Phase 1", title: "Foundations of AI & Automation",
    accent: "cyan",
    lessons: [
      "Introduction to AI in federal environments",
      "Machine learning fundamentals for practitioners",
      "Data pipelines and preprocessing",
      "Model evaluation and selection",
      "Ethical AI and bias mitigation",
    ],
  },
  {
    phase: "Phase 2", title: "Federal Data Engineering",
    accent: "sky",
    lessons: [
      "Secure data ingestion from federal sources",
      "Schema design for compliance-grade datasets",
      "Data lineage and auditability",
      "ETL at scale with government data constraints",
      "Classification tagging and handling protocols",
    ],
  },
  {
    phase: "Phase 3", title: "Compliance-Aware Model Deployment",
    accent: "violet",
    lessons: [
      "CMMC L1 & L2 model deployment constraints",
      "FedRAMP boundary implications for ML workloads",
      "Containerized model serving on isolated networks",
      "Model versioning and rollback controls",
      "Signed model artifacts and supply chain integrity",
    ],
  },
  {
    phase: "Phase 4", title: "On-Premises & Offline AI",
    accent: "amber",
    lessons: [
      "Air-gap deployment architecture",
      "Offline inference with quantized models",
      "Edge AI on constrained hardware (Raspberry Pi, Jetson)",
      "Local compliance monitoring agents",
      "Network-isolated model update procedures",
    ],
  },
  {
    phase: "Phase 5", title: "Governance, Evidence & Audit",
    accent: "green",
    lessons: [
      "HMAC-signed evidence chains for AI decisions",
      "Building an AI incident response plan",
      "Self-attestation and SPRS scoring for AI systems",
      "Continuous posture monitoring with local agents",
      "Audit-ready documentation for AI contracts",
    ],
  },
  {
    phase: "Phase 6", title: "Capstone & Applied Projects",
    accent: "rose",
    lessons: [
      "End-to-end federal AI pipeline build",
      "CMMC L1 self-attestation exercise",
      "SpiderClaw deployment lab",
      "Portfolio project: compliance-ready AI workload",
      "Presentation and defense review",
    ],
  },
];

const ACCENT_MAP: Record<string, string> = {
  cyan:   "border-cyan-500/30   bg-cyan-500/5   text-cyan-400",
  sky:    "border-sky-500/30    bg-sky-500/5    text-sky-400",
  violet: "border-violet-500/30 bg-violet-500/5 text-violet-400",
  amber:  "border-amber-500/30  bg-amber-500/5  text-amber-400",
  green:  "border-green-500/30  bg-green-500/5  text-green-400",
  rose:   "border-rose-500/30   bg-rose-500/5   text-rose-400",
};

const SPIDERCLAW_PROFILES = [
  { label: "CMMC L1", status: "available", count: "12 of 17 practices auto-monitored" },
  { label: "SOC 2",   status: "available", count: "20 of 35 controls auto-monitored" },
  { label: "HIPAA",   status: "coming",    count: "Safety Rule + Privacy Rule" },
  { label: "FedRAMP", status: "coming",    count: "Low baseline controls" },
];

// ─────────────────────────────────────────────────────────────────────────────
//  Local AI model data — grounded in what actually runs on Pi hardware
// ─────────────────────────────────────────────────────────────────────────────
const MODELS = [
  { id: "llama3.2:3b", label: "llama3.2:3b", size: "~2.0 GB", tier: "Pi 4 (4 GB+)", speed: "3–8 tok/sec on Pi 4",  badge: "Recommended starter", badgeColor: "green",  description: "Best balance of capability and speed for Pi 4. Handles compliance Q&A, POAM drafts, and policy summaries well." },
  { id: "gemma2:2b",   label: "gemma2:2b",   size: "~1.7 GB", tier: "Pi 4 (4 GB+)", speed: "4–10 tok/sec on Pi 4", badge: "Fastest on Pi 4",     badgeColor: "cyan",   description: "Smallest viable model. Snappiest responses on Pi 4. Good for short-form tasks: control mappings, checklists, yes/no gap flags." },
  { id: "phi3.5:mini", label: "phi3.5:mini", size: "~2.2 GB", tier: "Pi 4 (4 GB+)", speed: "3–7 tok/sec on Pi 4",  badge: "Strong reasoning",    badgeColor: "violet", description: "Microsoft Phi-3.5. Punches above its size on structured reasoning tasks — good for evidence narrative drafts." },
  { id: "mistral:7b",  label: "mistral:7b",  size: "~4.1 GB", tier: "Pi 4 8GB / Pi 5", speed: "1–3 tok/sec on Pi 4", badge: "Full power",        badgeColor: "amber",  description: "Needs 8 GB RAM. Noticeably better at long-form compliance docs, regulation cross-references, and multi-section policy drafts." },
];

const BADGE_COLORS: Record<string, string> = {
  green:  "bg-green-500/15 text-green-400 border-green-500/30",
  cyan:   "bg-cyan-500/15 text-cyan-400 border-cyan-500/30",
  violet: "bg-violet-500/15 text-violet-400 border-violet-500/30",
  amber:  "bg-amber-500/15 text-amber-400 border-amber-500/30",
};

const USE_CASES = [
  { icon: Activity,    title: "POAM entry from scan findings",        tag: "CMMC L1 / SOC 2",   prompt: `You are a compliance analyst. Convert these SpiderClaw scan findings into a Plan of Action & Milestones (POAM) entry. Include: Practice ID, finding summary, remediation steps, and estimated completion date.\n\nFindings: [paste SpiderClaw output here]` },
  { icon: ShieldCheck, title: "Control self-attestation narrative",   tag: "SPRS / CMMC",       prompt: `Draft a one-paragraph evidence narrative for CMMC L1 practice AC.L1-3.1.1 (Limit system access to authorized users). Written from the system owner's perspective, suitable for a SPRS self-attestation package.\n\nSystem description: [describe your system here]` },
  { icon: Layers,      title: "Gap analysis from policy doc",         tag: "Gap analysis",      prompt: `Review this policy and identify gaps relative to CMMC Level 1 (FAR 52.204-21). For each gap: Practice ID, what is missing, one-sentence remediation action.\n\nPolicy text: [paste here]` },
  { icon: BookOpen,    title: "Acceptable use policy clause",         tag: "Policy drafting",   prompt: `Draft a brief Acceptable Use Policy clause for a small defense contractor handling Federal Contract Information (FCI). Cover: authorized access controls, prohibition on personal use for FCI systems, user acknowledgment of CMMC L1 obligations. Under 200 words.` },
  { icon: Brain,       title: "Incident response summary",           tag: "Incident response", prompt: `Summarize this security incident for CMMC L1 IR.L1-3.6.1 and IR.L1-3.6.2. Include: timeline, affected systems, containment actions, recommended follow-up.\n\nIncident log: [paste log here]` },
  { icon: Terminal,    title: "SpiderClaw evidence chain explanation", tag: "Audit ready",       prompt: `Explain this HMAC-signed SpiderClaw evidence bundle to a non-technical auditor. Describe what each field means, why the HMAC signature matters, and what it proves about compliance posture.\n\nEvidence bundle: [paste JSON here]` },
];

// ─────────────────────────────────────────────────────────────────────────────
//  CopyButton — clipboard helper with checkmark feedback
// ─────────────────────────────────────────────────────────────────────────────
function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    });
  };
  return (
    <button onClick={copy} className="shrink-0 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground border border-border rounded px-2 py-1 transition-colors">
      {copied ? <Check className="w-3 h-3 text-green-400" /> : <Copy className="w-3 h-3" />}
      {copied ? "Copied" : label}
    </button>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
//  BrownAi — standalone partner page
// ─────────────────────────────────────────────────────────────────────────────
export default function BrownAi() {
  const reduce = useReducedMotion();
  const reveal = reduce ? {} : {
    initial: { opacity: 0, y: 24 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true },
    transition: { duration: 0.5 },
  };

  const [partner, setPartner] = useState<BfsPartner | null>(null);
  const [jobs,    setJobs]    = useState<BfsJob[]>([]);
  const [activeModel, setActiveModel] = useState("llama3.2:3b");
  const selectedModel = MODELS.find(m => m.id === activeModel) ?? MODELS[0];

  useEffect(() => {
    fetch(`${API_BASE}/api/recruiting/partner-brown-ai/featured`, { headers: apiHeaders() })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (!d) return;
        setPartner(d.partner ?? null);
        setJobs(Array.isArray(d.jobs) ? d.jobs : []);
      })
      .catch(() => {});
  }, []);

  const copyInstall = () => {
    navigator.clipboard.writeText("curl -fsSL https://kojie.works/spiderclaw/install.sh | bash");
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <SiteMeta
        title="BFS AI Services — Federal AI Deployment Partnership · Kojie Talent Scout"
        description="BFS AI Services (Brown Federal Services) deploys AI-governed solutions into DOE and NRC program offices. SpiderClaw provides the compliance monitoring layer — offline, signed, automated."
      />

      {/* ── Header breadcrumb ──────────────────────────────────────────────── */}
      <div className="border-b border-border/40 px-6 py-3 text-xs font-mono text-muted-foreground">
        <div className="max-w-5xl mx-auto flex items-center gap-1.5">
          <Link href="/" className="hover:text-foreground transition-colors">Home</Link>
          <ChevronRight className="w-3 h-3" />
          <Link href="/jobs" className="hover:text-foreground transition-colors">Jobs</Link>
          <ChevronRight className="w-3 h-3" />
          <span className="text-cyan-400">BFS AI Services — Federal AI Deployment Partner</span>
        </div>
      </div>

      {/* ── Hero ──────────────────────────────────────────────────────────── */}
      <section className="relative overflow-hidden border-b border-border">
        <div className="absolute inset-0 pointer-events-none">
          <div className="absolute top-0 left-1/4 w-[600px] h-[400px] bg-cyan-500/6 blur-[120px] rounded-full" />
          <div className="absolute bottom-0 right-1/4 w-[400px] h-[300px] bg-sky-500/5 blur-[100px] rounded-full" />
        </div>
        <div className="relative max-w-5xl mx-auto px-6 py-16 md:py-24">
          <motion.div {...reveal}>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-cyan-500/30 bg-cyan-500/5 text-cyan-400 text-[11px] font-mono uppercase tracking-widest mb-6">
              ★ Featured Partner · AI Services
            </div>
            <div className="flex flex-col md:flex-row md:items-end gap-6 mb-6">
              <div>
                <h1 className="text-4xl md:text-6xl font-display font-bold leading-tight mb-3">
                  BFS AI Services
                </h1>
                <p className="text-xl text-muted-foreground max-w-2xl">
                  {partner?.tagline ?? "Federal AI Deployment — Brown Federal Services brings DOE executive relationships and AI-governed project controls to nuclear D&D program offices."}
                </p>
              </div>
              <div className="shrink-0 flex flex-col gap-2 md:mb-1">
                <a
                  href="https://brownfederalservices.com"
                  target="_blank" rel="noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold rounded hover:bg-cyan-500/30 transition-all text-sm whitespace-nowrap"
                >
                  <BookOpen className="w-4 h-4" /> View AI Services offering
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                {partner?.website && (
                  <a href={partner.website} target="_blank" rel="noreferrer"
                    className="inline-flex items-center justify-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
                    brownfederalservices.com <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
            <p className="text-base text-muted-foreground leading-relaxed max-w-3xl">
              {partner?.description ?? "BFS AI Services (Brown Federal Services) deploys AI-governed solutions directly into DOE program offices and nuclear D&D sites — MARSSIM surveys, radiation telemetry, and project controls, all sealed by Guardian Posse's cryptographic receipt chain. Every deployment is CMMC, FedRAMP, FISMA-ready and offline-capable. SpiderClaw monitors the compliance environment automatically."}
            </p>
          </motion.div>
        </div>
      </section>

      {/* ── Partnership story ──────────────────────────────────────────────── */}
      <section className="border-b border-border py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...reveal} className="text-center mb-10">
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
              Training + Monitoring = the full compliance stack
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              BFS AI Services deploys the AI-governed solution. SpiderClaw monitors the environment. Together they close both halves of the compliance gap most federal AI projects leave open.
            </p>
          </motion.div>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                icon: BookOpen,
                title: "BFS AI Services",
                accent: "text-cyan-400 border-cyan-500/30 bg-cyan-500/5",
                items: [
                  "4-phase AI deployment delivery",
                  "DOE · NRC program office deployments",
                  "Air-gap & offline AI architecture",
                  "Compliance evidence documentation",
                  "SpiderClaw on-prem governance layer",
                ],
              },
              {
                icon: Terminal,
                title: "SpiderClaw Agent",
                accent: "text-green-400 border-green-500/30 bg-green-500/5",
                items: [
                  "Runs on your own hardware, no cloud",
                  "CMMC L1 — 12 of 17 auto-monitored",
                  "SOC 2 — 20 controls auto-monitored",
                  "HMAC-signed evidence chains",
                  "SPRS self-attestation pack generator",
                ],
              },
              {
                icon: ShieldCheck,
                title: "The combined outcome",
                accent: "text-violet-400 border-violet-500/30 bg-violet-500/5",
                items: [
                  "Engineers who understand what they're attesting to",
                  "Automated evidence that backs their attestation",
                  "Annual SPRS ready in minutes, not weeks",
                  "Gap → POAM pipeline, no manual spreadsheets",
                  "Auditor-ready posture from day one of deployment",
                ],
              },
            ].map(({ icon: Icon, title, accent, items }) => (
              <motion.div key={title} {...reveal} className={`rounded-xl border p-5 ${accent.split(" ").slice(1).join(" ")}`}>
                <div className={`flex items-center gap-2 mb-4 ${accent.split(" ")[0]}`}>
                  <Icon className="w-4 h-4" />
                  <span className="text-sm font-bold font-display">{title}</span>
                </div>
                <ul className="space-y-2">
                  {items.map(item => (
                    <li key={item} className="flex items-start gap-2 text-sm text-muted-foreground">
                      <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0 text-foreground/30" />
                      {item}
                    </li>
                  ))}
                </ul>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* ── FDE Curriculum ─────────────────────────────────────────────────── */}
      <section className="border-b border-border py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...reveal} className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-cyan-400 mb-2">AI Services Program</div>
              <h2 className="text-2xl md:text-3xl font-display font-bold">BFS AI Services — what we deploy</h2>
            </div>
            <a
              href="https://brownfederalservices.com"
              target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-sm font-medium rounded hover:bg-cyan-500/25 transition-all whitespace-nowrap"
            >
              brownfederalservices.com <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </motion.div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PHASES.map((p) => {
              const cls = ACCENT_MAP[p.accent];
              return (
                <motion.div key={p.phase} {...reveal} className={`rounded-xl border p-4 ${cls.split(" ").slice(0, 2).join(" ")} bg-card/50`}>
                  <div className={`text-[10px] font-mono uppercase tracking-widest mb-1 ${cls.split(" ")[2]}`}>{p.phase}</div>
                  <div className="font-bold text-sm mb-3 leading-tight">{p.title}</div>
                  <ol className="space-y-1.5">
                    {p.lessons.map((l, i) => (
                      <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
                        <span className={`shrink-0 font-mono tabular-nums text-[9px] mt-0.5 ${cls.split(" ")[2]}`}>{i + 1}</span>
                        {l}
                      </li>
                    ))}
                  </ol>
                </motion.div>
              );
            })}
          </div>
          <motion.div {...reveal} className="mt-8 text-center">
            <a
              href="https://brownfederalservices.com"
              target="_blank" rel="noreferrer"
              className="inline-flex items-center gap-2.5 px-8 py-4 bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold rounded-lg hover:bg-cyan-500/30 transition-all"
            >
              <BookOpen className="w-5 h-5" />
              BFS AI Services offering →
              <ExternalLink className="w-4 h-4" />
            </a>
          </motion.div>
        </div>
      </section>

      {/* ── SpiderClaw installer ───────────────────────────────────────────── */}
      <section className="border-b border-border py-14 px-6 bg-card/30">
        <div className="max-w-5xl mx-auto">
          <motion.div {...reveal} className="mb-10">
            <div className="text-[11px] font-mono uppercase tracking-widest text-green-400 mb-2">SpiderClaw™ — offline compliance agent</div>
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
              Install the compliance monitor your training teaches
            </h2>
            <p className="text-muted-foreground max-w-2xl">
              BFS AI Services Phase 4 deployments include a SpiderClaw on-prem compliance layer. Install it now so your environment is governed from day one — or add it immediately after program kickoff.
            </p>
          </motion.div>

          {/* Install command */}
          <motion.div {...reveal} className="rounded-xl border border-green-500/30 bg-green-500/5 p-6 mb-8">
            <div className="flex items-center gap-2 text-green-400 text-xs font-mono uppercase tracking-widest mb-4">
              <Terminal className="w-4 h-4" /> Linux / Raspberry Pi — available now
            </div>
            <div className="flex items-center gap-3 bg-background/60 border border-border rounded-lg px-4 py-3 font-mono text-sm text-foreground/90 mb-3 overflow-x-auto">
              <span className="text-green-400 shrink-0">$</span>
              <code className="flex-1 whitespace-nowrap">curl -fsSL https://kojie.works/spiderclaw/install.sh | bash</code>
              <button
                onClick={copyInstall}
                className="shrink-0 text-xs text-muted-foreground hover:text-foreground border border-border rounded px-2 py-1 transition-colors"
              >
                Copy
              </button>
            </div>
            <p className="text-xs text-muted-foreground">
              Installs the SpiderClaw agent on Linux/Raspberry Pi. Starts monitoring CMMC L1 and SOC 2 posture immediately.
              Generates HMAC-signed evidence to <code className="font-mono text-foreground/70">/var/spiderclaw/evidence/</code> on every scan cycle.
            </p>
          </motion.div>

          {/* Compliance profiles */}
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
            {SPIDERCLAW_PROFILES.map(p => (
              <div key={p.label} className={`rounded-lg border p-4 ${p.status === "available" ? "border-green-500/30 bg-green-500/5" : "border-border bg-card/50 opacity-60"}`}>
                <div className="flex items-center justify-between mb-2">
                  <span className="font-bold text-sm">{p.label}</span>
                  <span className={`text-[9px] font-mono uppercase tracking-widest px-1.5 py-0.5 rounded ${p.status === "available" ? "bg-green-500/20 text-green-400" : "bg-muted text-muted-foreground"}`}>
                    {p.status}
                  </span>
                </div>
                <p className="text-xs text-muted-foreground">{p.count}</p>
              </div>
            ))}
          </div>

          {/* Feature grid */}
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-3">
            {[
              { icon: Lock,       label: "No cloud dependency",     desc: "All data stays on your hardware. No telemetry, no remote writes." },
              { icon: ShieldCheck,label: "HMAC-signed evidence",    desc: "Every scan cycle produces a cryptographically signed evidence bundle." },
              { icon: Cpu,        label: "Runs on Pi 4 or better",  desc: "Modest hardware requirements — works on the same box as your workload." },
              { icon: Layers,     label: "Multiple compliance profiles", desc: "One agent, multiple frameworks — swap profiles without reinstalling." },
              { icon: Users,      label: "Team-ready reporting",    desc: "Web dashboard for posture review, shareable SPRS evidence packs." },
              { icon: Download,   label: "Free for CMMC L1",        desc: "The CMMC L1 profile is free. SOC 2 and above are subscription tiers." },
            ].map(({ icon: Icon, label, desc }) => (
              <div key={label} className="rounded-lg border border-border bg-card/60 p-4">
                <div className="flex items-center gap-2 mb-2 text-green-400">
                  <Icon className="w-4 h-4" />
                  <span className="text-sm font-medium text-foreground">{label}</span>
                </div>
                <p className="text-xs text-muted-foreground">{desc}</p>
              </div>
            ))}
          </div>

          <div className="mt-8 flex flex-col sm:flex-row gap-3">
            <Link
              href="/get-spiderclaw"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-green-500/20 border border-green-500/40 text-green-400 font-bold rounded hover:bg-green-500/30 transition-all text-sm"
            >
              <Download className="w-4 h-4" /> Full install guide & OS options
            </Link>
            <Link
              href="/cmmc-l1-readiness"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all text-sm"
            >
              CMMC L1 — 17 practices self-assessment <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Local AI Quickstart ───────────────────────────────────────────── */}
      <section className="border-b border-border py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...reveal} className="mb-10">
            <div className="text-[11px] font-mono uppercase tracking-widest text-violet-400 mb-2">Offline AI — no cloud required</div>
            <h2 className="text-2xl md:text-3xl font-display font-bold mb-3">
              Run a local AI model on the same Pi as SpiderClaw
            </h2>
            <p className="text-muted-foreground max-w-2xl">
              Phase 4 of the FDE curriculum covers air-gap deployment and offline inference. This is the hands-on version:
              install Ollama, pull a model sized for your hardware, and immediately use it for compliance work —
              all on the same Raspberry Pi running SpiderClaw, with zero cloud dependency.
            </p>
          </motion.div>

          {/* Step 1 — Install Ollama */}
          <motion.div {...reveal} className="mb-6">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              <span className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 flex items-center justify-center text-[10px] font-bold shrink-0">1</span>
              Install Ollama
            </div>
            <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-5">
              <p className="text-xs text-muted-foreground mb-3">
                One command installs Ollama on Linux/Pi. It runs as a systemd service and exposes an
                OpenAI-compatible endpoint at <code className="font-mono text-foreground/70">localhost:11434/v1</code> — the exact URL the Kojie stack expects.
              </p>
              <div className="flex items-center gap-3 bg-background/60 border border-border rounded-lg px-4 py-3 font-mono text-sm text-foreground/90 overflow-x-auto">
                <span className="text-violet-400 shrink-0">$</span>
                <code className="flex-1 whitespace-nowrap">curl -fsSL https://ollama.com/install.sh | sh</code>
                <CopyButton text="curl -fsSL https://ollama.com/install.sh | sh" />
              </div>
            </div>
          </motion.div>

          {/* Step 2 — Pick a model */}
          <motion.div {...reveal} className="mb-6">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              <span className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 flex items-center justify-center text-[10px] font-bold shrink-0">2</span>
              Pick a model for your hardware
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
              {MODELS.map(m => (
                <button
                  key={m.id}
                  onClick={() => setActiveModel(m.id)}
                  className={`text-left rounded-xl border p-4 transition-all ${
                    activeModel === m.id
                      ? "border-violet-400/50 bg-violet-500/10 ring-1 ring-violet-400/30"
                      : "border-border bg-card/60 hover:border-border/80"
                  }`}
                >
                  <div className="flex items-start justify-between gap-1 mb-2">
                    <span className="font-mono text-sm font-bold">{m.label}</span>
                    <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded border shrink-0 ${BADGE_COLORS[m.badgeColor]}`}>
                      {m.badge}
                    </span>
                  </div>
                  <div className="space-y-0.5 text-[11px] text-muted-foreground">
                    <div className="flex items-center gap-1"><MemoryStick className="w-3 h-3 shrink-0" /> {m.size}</div>
                    <div className="flex items-center gap-1"><Cpu className="w-3 h-3 shrink-0" /> {m.tier}</div>
                    <div className="flex items-center gap-1"><Zap className="w-3 h-3 shrink-0" /> {m.speed}</div>
                  </div>
                </button>
              ))}
            </div>
            {/* Pull command for selected model */}
            <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-5">
              <p className="text-xs text-muted-foreground mb-3">{selectedModel.description}</p>
              <div className="flex items-center gap-3 bg-background/60 border border-border rounded-lg px-4 py-3 font-mono text-sm text-foreground/90 overflow-x-auto mb-2">
                <span className="text-violet-400 shrink-0">$</span>
                <code className="flex-1 whitespace-nowrap">ollama pull {selectedModel.id}</code>
                <CopyButton text={`ollama pull ${selectedModel.id}`} />
              </div>
              <div className="flex items-center gap-3 bg-background/60 border border-border rounded-lg px-4 py-3 font-mono text-sm text-foreground/90 overflow-x-auto">
                <span className="text-violet-400 shrink-0">$</span>
                <code className="flex-1 whitespace-nowrap">ollama run {selectedModel.id} "List the 17 CMMC L1 practices in one line each"</code>
                <CopyButton text={`ollama run ${selectedModel.id} "List the 17 CMMC L1 practices in one line each"`} />
              </div>
            </div>
          </motion.div>

          {/* Step 3 — Connect to the Kojie stack */}
          <motion.div {...reveal} className="mb-10">
            <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-widest text-muted-foreground mb-3">
              <span className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 flex items-center justify-center text-[10px] font-bold shrink-0">3</span>
              Connect to the Kojie compliance stack
            </div>
            <div className="rounded-xl border border-violet-500/25 bg-violet-500/5 p-5">
              <p className="text-xs text-muted-foreground mb-3">
                Set three environment variables and every AI route in the platform switches from the hosted provider to your local Ollama instance —
                no code changes, no per-route branches. SpiderClaw's deploy sequence (Phase 3 "Model Pull") automates this for you.
              </p>
              <div className="space-y-2">
                {[
                  { cmd: "export AI_PROVIDER_DEFAULT=local", note: "switches all AI routes to local-model path" },
                  { cmd: `export AI_LOCAL_BASE_URL=http://localhost:11434/v1`, note: "Ollama's OpenAI-compatible endpoint" },
                  { cmd: `export AI_LOCAL_MODEL=${selectedModel.id}`, note: "the model you just pulled" },
                ].map(({ cmd, note }) => (
                  <div key={cmd} className="flex items-center gap-3 bg-background/60 border border-border rounded-lg px-4 py-3 font-mono text-sm text-foreground/90 overflow-x-auto">
                    <span className="text-violet-400 shrink-0">$</span>
                    <code className="flex-1 whitespace-nowrap">{cmd}</code>
                    <span className="text-[10px] text-muted-foreground hidden sm:block shrink-0">#{note}</span>
                    <CopyButton text={cmd} />
                  </div>
                ))}
              </div>
              <p className="text-[11px] text-muted-foreground mt-3">
                <Server className="inline w-3 h-3 mr-1" />
                Honest expectation: a 3B model on Pi 4 generates 3–8 tokens/sec. It is slow for interactive chat but perfectly adequate for batch compliance tasks — POAM drafts, policy clauses, evidence narratives — that run unattended overnight.
              </p>
            </div>
          </motion.div>

          {/* Use case prompts */}
          <motion.div {...reveal}>
            <div className="flex items-center gap-2 mb-6">
              <Brain className="w-5 h-5 text-violet-400" />
              <h3 className="text-lg font-display font-bold">6 compliance prompts to run on your Pi — right now</h3>
            </div>
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {USE_CASES.map(({ icon: Icon, title, prompt, tag }) => (
                <div key={title} className="rounded-xl border border-border bg-card/60 p-4 flex flex-col">
                  <div className="flex items-start justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded bg-violet-500/15 border border-violet-500/25 flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5 text-violet-400" />
                      </div>
                      <span className="text-sm font-semibold leading-tight">{title}</span>
                    </div>
                    <span className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-border bg-muted text-muted-foreground shrink-0 whitespace-nowrap">{tag}</span>
                  </div>
                  <pre className="flex-1 text-[10.5px] text-muted-foreground bg-background/50 border border-border rounded p-3 whitespace-pre-wrap leading-relaxed font-mono overflow-hidden" style={{ maxHeight: "9rem" }}>
                    {prompt.slice(0, 280)}{prompt.length > 280 ? "…" : ""}
                  </pre>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-[10px] text-muted-foreground font-mono">
                      ollama run {selectedModel.id}
                    </span>
                    <CopyButton text={prompt} label="Copy prompt" />
                  </div>
                </div>
              ))}
            </div>
          </motion.div>
        </div>
      </section>

      {/* ── Open roles ────────────────────────────────────────────────────── */}
      <section className="border-b border-border py-14 px-6">
        <div className="max-w-5xl mx-auto">
          <motion.div {...reveal} className="mb-8">
            <div className="text-[11px] font-mono uppercase tracking-widest text-cyan-400 mb-2">Open roles</div>
            <h2 className="text-2xl font-display font-bold">Work with BFS AI Services</h2>
            <p className="text-muted-foreground mt-2 max-w-xl">
              Brown Federal Services engages practitioners and engineers with federal AI deployment experience.
              Match your résumé below or view the full services offering to self-assess fit.
            </p>
          </motion.div>

          {jobs.length > 0 ? (
            <div className="space-y-2 mb-6">
              {jobs.map(j => (
                <div key={j.id} className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
                  <span className="shrink-0 px-2 py-0.5 rounded text-[9.5px] font-mono tracking-widest bg-cyan-500/15 text-cyan-400 border border-cyan-500/40">AI</span>
                  <div className="flex-1 min-w-0">
                    <div className="font-medium truncate">{j.title}</div>
                    <div className="text-xs text-muted-foreground truncate">
                      {[j.department, j.location, j.workType].filter(Boolean).join(" · ") || "Open role"}
                    </div>
                  </div>
                  <div className="shrink-0 flex items-center gap-2">
                    <Link
                      href="/match"
                      className="inline-flex items-center gap-1 rounded-lg bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 px-3 py-1.5 text-xs font-medium hover:bg-cyan-500/25 transition-colors"
                    >
                      Apply via Talent Scout <ArrowRight className="w-3 h-3" />
                    </Link>
                    <a href={j.applyUrl} target="_blank" rel="noreferrer"
                      title="View full listing" className="text-muted-foreground hover:text-foreground">
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-border bg-card/50 px-6 py-8 text-center text-muted-foreground mb-6">
              <Users className="w-8 h-8 mx-auto mb-3 opacity-30" />
              <p className="text-sm">No open roles at this time — check back soon or visit <a href="https://brownfederalservices.com" target="_blank" rel="noreferrer" className="text-cyan-400 hover:underline">brownfederalservices.com</a> to connect directly.</p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-3">
            <a
              href="https://brownfederalservices.com"
              target="_blank" rel="noreferrer"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-cyan-500/20 border border-cyan-500/40 text-cyan-300 font-bold rounded hover:bg-cyan-500/30 transition-all text-sm"
            >
              <BookOpen className="w-4 h-4" /> View AI Services offering
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
            <Link
              href="/match"
              className="inline-flex items-center justify-center gap-2 px-6 py-3 border border-border bg-card text-muted-foreground font-bold rounded hover:text-foreground transition-all text-sm"
            >
              Submit résumé for matching <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* ── Footer nav ────────────────────────────────────────────────────── */}
      <footer className="py-10 px-6">
        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="text-xs text-muted-foreground font-mono">
            Kojie Talent Scout · BFS AI Services Partnership
          </div>
          <div className="flex flex-wrap gap-4 text-xs font-mono">
            <Link href="/jobs" className="text-muted-foreground hover:text-primary transition-colors">Job Board</Link>
            <Link href="/match" className="text-muted-foreground hover:text-primary transition-colors">Match Résumé</Link>
            <a href="/guardianposse-grid/get-spiderclaw" className="text-muted-foreground hover:text-green-400 transition-colors">Get SpiderClaw</a>
            <a href="/guardianposse-grid/cmmc-l1-readiness" className="text-muted-foreground hover:text-primary transition-colors">CMMC L1</a>
            <Link href="/" className="text-muted-foreground hover:text-primary transition-colors">Home</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
