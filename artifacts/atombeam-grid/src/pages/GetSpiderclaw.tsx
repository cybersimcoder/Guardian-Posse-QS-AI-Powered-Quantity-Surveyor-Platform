import { useState } from "react";
import {
  Download, Terminal, CheckCircle2, ShieldCheck, Zap,
  Server, Lock, BarChart3, ArrowUpRight, ChevronRight,
  Monitor, Apple, Settings, FileText, Bot, Activity,
} from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "wouter";
import { SpiderClawPaywallGate } from "@/components/SpiderClawPaywallGate";

const PROFILES = [
  {
    id: "cmmc-l1",
    name: "CMMC Level 1",
    badge: "17 practices",
    desc: "Every DoD contractor handling FCI. Self-attested annually to SPRS. SpiderClaw monitors 12 of 17 practices automatically — the 5 physical practices need a one-time manual walkthrough.",
    status: "available",
    href: "/cmmc-l1-readiness",
    autoCount: 12,
    total: 17,
    color: "text-primary",
    border: "border-primary/30",
    bg: "bg-primary/5",
  },
  {
    id: "soc2",
    name: "SOC 2 Type II",
    badge: "5 TSC · 35+ controls",
    desc: "SaaS and cloud service providers. SpiderClaw auto-monitors 20 of 35 Security controls. Availability, Confidentiality, PI, and Privacy TSC included.",
    status: "available",
    href: "/soc2-readiness",
    autoCount: 20,
    total: 35,
    color: "text-violet-400",
    border: "border-violet-500/30",
    bg: "bg-violet-500/5",
  },
  {
    id: "hipaa",
    name: "HIPAA Security Rule",
    badge: "45 safeguards",
    desc: "Healthcare AI, covered entities, and business associates. Administrative, physical, and technical safeguards. Integration underway — receipt chains for PHI access, audit logs, and technical safeguards are being wired to SpiderClaw's evidence engine.",
    status: "in-progress",
    href: null,
    autoCount: null,
    total: 45,
    color: "text-teal-400",
    border: "border-teal-500/30",
    bg: "bg-teal-500/5",
  },
  {
    id: "fedramp-li",
    name: "FedRAMP Low/Moderate",
    badge: "325–420 controls",
    desc: "Cloud services for federal agencies. Low and Moderate baselines from NIST SP 800-53. Integration underway — AC, AU, IA, and SC control families are being mapped to SpiderClaw's continuous monitor and PCM receipt chain.",
    status: "in-progress",
    href: null,
    autoCount: null,
    total: null,
    color: "text-amber-400",
    border: "border-amber-500/30",
    bg: "bg-amber-500/5",
  },
];

const STEPS = [
  {
    n: "1",
    title: "One curl command",
    body: "Paste the install command into any Linux or Raspberry Pi terminal. SpiderClaw pulls its dependencies and starts its first scan in under 5 minutes.",
    icon: Terminal,
  },
  {
    n: "2",
    title: "Pick your profile",
    body: "Select CMMC L1, SOC 2, or both. SpiderClaw maps your environment to the practices automatically — no manual control mapping.",
    icon: Settings,
  },
  {
    n: "3",
    title: "Evidence generates itself",
    body: "Every scan produces timestamped, HMAC-signed receipts. Gaps feed directly into SpiderClaw's POAM engine. Your self-attestation package is ready on demand.",
    icon: FileText,
  },
];

const FEATURES = [
  { icon: Lock,       title: "100% local — no cloud",      body: "SpiderClaw runs entirely on your hardware. No data leaves your network. Air-gap safe." },
  { icon: Bot,        title: "Continuous, not point-in-time", body: "Runs on a cron schedule. Your posture is always current — not a snapshot from 6 months ago." },
  { icon: Zap,        title: "HMAC-signed evidence",        body: "Every evidence record is cryptographically bound with HMAC-SHA256. Tamper-evident by default." },
  { icon: Activity,   title: "SpiderClaw POAM bridge",        body: "Gaps pipe directly into SpiderClaw's ZC-GAP-CR pipeline — POAM lines generated automatically." },
  { icon: ShieldCheck, title: "Multi-profile in one install", body: "CMMC L1 + SOC 2 from a single agent. Add profiles as your client base grows." },
  { icon: BarChart3,  title: "SPRS-ready export",           body: "CMMC L1 evidence formatted for the SPRS self-attestation upload. No reformatting required." },
];

type OS = "linux" | "macos" | "windows";

export default function GetSpiderclaw() {
  const [os, setOs] = useState<OS>("linux");

  const installCmds: Record<OS, { available: boolean; cmd?: string; note: string }> = {
    linux: {
      available: true,
      cmd: `curl -fsSL https://kojie.works/spiderclaw/install.sh | bash`,
      note: "Tested on Ubuntu 22.04+, Debian 11+, RHEL 8+, and Raspberry Pi OS (arm64/arm7).",
    },
    macos: {
      available: false,
      note: "macOS installer coming soon — join the early-access list below.",
    },
    windows: {
      available: false,
      note: "Windows .msi installer coming soon — join the early-access list below.",
    },
  };

  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (email.trim()) setSubmitted(true);
  }

  return (
    <div className="min-h-screen bg-background text-foreground">

      {/* Breadcrumb */}
      <div className="border-b border-border bg-card/40 px-6 py-2.5">
        <div className="container mx-auto max-w-5xl flex items-center gap-2 text-xs font-mono text-muted-foreground">
          <a href="/" className="hover:text-foreground transition-colors">Home</a>
          <ChevronRight className="w-3 h-3" />
          <span className="text-foreground">Get SpiderClaw</span>
        </div>
      </div>

      {/* Hero */}
      <section className="py-14 px-6 border-b border-border relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <motion.div
          aria-hidden
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[44rem] h-56 bg-primary/6 blur-[140px] pointer-events-none"
          animate={{ opacity: [0.5, 1, 0.5] }}
          transition={{ duration: 9, repeat: Infinity, ease: "easeInOut" }}
        />
        <div className="container mx-auto max-w-5xl relative z-10">
          <div className="flex flex-wrap items-center gap-2 mb-5">
            <span className="text-xs font-mono uppercase tracking-widest text-primary border border-primary/30 bg-primary/5 rounded-full px-3 py-1">
              SpiderClaw™ — local compliance agent
            </span>
            <span className="text-xs font-mono uppercase tracking-widest text-green-400 border border-green-500/30 rounded-full px-3 py-1">
              Linux available now
            </span>
          </div>

          <h1 className="text-4xl md:text-6xl font-bold mb-5 leading-tight">
            Install once.<br className="hidden md:block" />
            <span className="text-primary">Compliance monitors itself.</span>
          </h1>

          <p className="text-muted-foreground text-lg max-w-2xl leading-relaxed mb-4">
            SpiderClaw is a <strong className="text-foreground">local agent</strong> that runs on your own hardware.
            It continuously monitors your CMMC L1 and SOC 2 posture, generates
            cryptographically signed evidence, and feeds gaps into SpiderClaw's POAM engine —
            with zero cloud dependency.
          </p>
          <p className="text-muted-foreground max-w-2xl leading-relaxed mb-10">
            The 300,000+ defense contractors who need CMMC L1 self-attestation can't afford
            a $50K C3PAO audit. They need a tool they own, that runs on their network,
            and produces the SPRS evidence package automatically. This is that tool.
          </p>

          {/* OS tabs + install block */}
          <div className="max-w-2xl">
            <div className="flex gap-1 mb-4">
              {(["linux", "macos", "windows"] as OS[]).map((o) => (
                <button
                  key={o}
                  onClick={() => setOs(o)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded text-xs font-mono uppercase tracking-widest font-bold transition-all ${
                    os === o
                      ? "bg-primary text-primary-foreground"
                      : "border border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {o === "linux" && <Terminal className="w-3 h-3" />}
                  {o === "macos" && <Apple className="w-3 h-3" />}
                  {o === "windows" && <Monitor className="w-3 h-3" />}
                  {o === "linux" ? "Linux / Pi" : o === "macos" ? "macOS" : "Windows"}
                </button>
              ))}
            </div>

            {installCmds[os].available ? (
              <SpiderClawPaywallGate label="SpiderClaw install command" showInstallToken>
                <div className="border border-primary/30 bg-card rounded-xl p-5">
                  <div className="text-xs font-mono uppercase tracking-widest text-primary mb-3">Install command</div>
                  <code className="block bg-background border border-border rounded-lg px-4 py-3 text-sm font-mono text-primary break-all mb-3">
                    {installCmds[os].cmd}
                  </code>
                  <p className="text-xs text-muted-foreground">{installCmds[os].note}</p>
                </div>
              </SpiderClawPaywallGate>
            ) : (
              <div className="border border-border bg-card/60 rounded-xl p-5">
                <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">Coming soon</div>
                <p className="text-sm text-muted-foreground mb-4">{installCmds[os].note}</p>
                {!submitted ? (
                  <form onSubmit={handleSubmit} className="flex gap-2">
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="your@email.com"
                      className="flex-1 px-3 py-2 rounded border border-border bg-background text-foreground text-sm placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 bg-primary text-primary-foreground text-xs font-bold rounded uppercase tracking-wide hover:bg-primary/90 transition-all"
                    >
                      Notify me
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center gap-2 text-green-400 text-sm">
                    <CheckCircle2 className="w-4 h-4" />
                    Added — we'll email you when the {os === "macos" ? "macOS" : "Windows"} installer ships.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-12 px-6 border-b border-border bg-card/30">
        <div className="container mx-auto max-w-5xl">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">How it works</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {STEPS.map((s, i) => (
              <motion.div
                key={s.n}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="border border-border bg-background rounded-xl p-6"
              >
                <div className="w-10 h-10 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center mb-4">
                  <s.icon className="w-5 h-5 text-primary" />
                </div>
                <div className="text-xs font-mono uppercase tracking-widest text-primary mb-2">Step {s.n}</div>
                <h3 className="font-bold text-foreground mb-2">{s.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.body}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Compliance profiles */}
      <section className="py-12 px-6 border-b border-border">
        <div className="container mx-auto max-w-5xl">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">
            Compliance profiles
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {PROFILES.map((p) => (
              <div key={p.id} className={`border rounded-xl p-5 ${p.border} ${p.bg}`}>
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <div className={`text-xs font-mono uppercase tracking-widest mb-0.5 ${p.color}`}>{p.name}</div>
                    <div className="text-xs text-muted-foreground font-mono">{p.badge}</div>
                  </div>
                  <span className={`text-[13px] font-mono uppercase tracking-widest px-2.5 py-1 rounded-full border ${
                    p.status === "available"
                      ? "border-green-500/30 bg-green-500/8 text-green-400"
                      : p.status === "in-progress"
                      ? "border-amber-500/35 bg-amber-500/10 text-amber-400"
                      : "border-border bg-card text-muted-foreground"
                  }`}>
                    {p.status === "available" ? "Available now" : p.status === "in-progress" ? "In Progress" : "Coming soon"}
                  </span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed mb-3">{p.desc}</p>
                {p.autoCount !== null && (
                  <div className="flex items-center gap-2 mb-3">
                    <Zap className="w-3.5 h-3.5 text-green-400" />
                    <span className="text-xs text-green-400 font-mono">
                      {p.autoCount} of {p.total} auto-monitored without manual evidence
                    </span>
                  </div>
                )}
                {p.href && p.status === "available" && (
                  <Link
                    href={p.href}
                    className={`inline-flex items-center gap-1.5 text-xs font-mono uppercase tracking-widest font-bold hover:gap-2.5 transition-all ${p.color}`}
                  >
                    Open self-assessment <ArrowUpRight className="w-3 h-3" />
                  </Link>
                )}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features grid */}
      <section className="py-12 px-6 border-b border-border bg-card/30">
        <div className="container mx-auto max-w-5xl">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-8">Why local matters</div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((f, i) => (
              <motion.div
                key={f.title}
                initial={{ opacity: 0, y: 16 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.06 }}
                className="border border-border bg-background rounded-xl p-5"
              >
                <div className="w-9 h-9 rounded bg-primary/10 border border-primary/20 flex items-center justify-center mb-3">
                  <f.icon className="w-4 h-4 text-primary" />
                </div>
                <h3 className="font-bold text-foreground text-sm mb-2">{f.title}</h3>
                <p className="text-xs text-muted-foreground leading-relaxed">{f.body}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* Market context */}
      <section className="py-12 px-6 border-b border-border">
        <div className="container mx-auto max-w-5xl">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-6">The market</div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-8">
            {[
              { n: "300K+",  l: "CMMC L1 contractors",    sub: "Every DoD contractor handling FCI — self-attested annually" },
              { n: "17",     l: "Practices to document",  sub: "All from FAR 52.204-21 — the easiest compliance framework in government" },
              { n: "$0",     l: "3rd-party auditor cost", sub: "L1 is self-attested — no C3PAO, no $50K assessment fee" },
            ].map(({ n, l, sub }) => (
              <div key={l} className="border border-border bg-card rounded-xl p-5 text-center">
                <div className="font-mono text-3xl font-bold text-primary mb-1">{n}</div>
                <div className="text-xs font-mono uppercase tracking-widest text-foreground font-semibold mb-1">{l}</div>
                <div className="text-xs text-muted-foreground leading-tight">{sub}</div>
              </div>
            ))}
          </div>
          <div className="border border-border rounded-xl p-6 bg-card/60 max-w-3xl">
            <p className="text-sm text-muted-foreground leading-relaxed">
              CMMC Level 2 gets all the attention — 110 practices, C3PAO audits, big compliance budgets.
              But CMMC <strong className="text-foreground">Level 1</strong> is the actual volume play:
              four times as many contractors, a fraction of the cost, and no tool on the market
              built specifically for small defense businesses who just need their 17 practices documented
              and a signed self-attestation they can upload to SPRS before their next contract renewal.
              SpiderClaw is that tool.
            </p>
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="py-14 px-6 relative overflow-hidden">
        <div className="absolute inset-0 bg-grid opacity-10 pointer-events-none" />
        <div className="container mx-auto max-w-5xl relative z-10 text-center">
          <h2 className="text-3xl md:text-4xl font-bold mb-5">
            One command. Continuous compliance. No auditor.
          </h2>
          <p className="text-muted-foreground max-w-xl mx-auto mb-8 leading-relaxed">
            Install SpiderClaw on any Linux machine in your environment and your CMMC L1
            self-attestation evidence starts generating automatically.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <div className="text-left max-w-sm w-full sm:w-auto">
              <SpiderClawPaywallGate label="install command" showInstallToken>
                <div className="bg-card border border-primary/30 rounded-xl px-6 py-4">
                  <code className="text-sm font-mono text-primary">
                    curl -fsSL https://kojie.works/spiderclaw/install.sh | bash
                  </code>
                </div>
              </SpiderClawPaywallGate>
            </div>
            <Link
              href="/cmmc-l1-readiness"
              className="inline-flex items-center justify-center gap-2 px-7 py-4 border border-primary/40 bg-primary/5 text-foreground font-bold rounded hover:bg-primary/10 transition-all uppercase tracking-wide text-sm"
            >
              <Server className="w-4 h-4" />
              See the 17 practices
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
