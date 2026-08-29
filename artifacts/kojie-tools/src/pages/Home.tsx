// Home.tsx — Kojie.works Hub
// Clean front door: hero → 6 platform hubs → popular tools strip → BFS partner → CTA
// Nav.tsx (category dropdowns) handles all tool discovery — this page is the orientation layer.

import { useLocation } from "wouter";
import {
  Zap, Radiation, BookOpen, Users, Shield, Cpu,
  BarChart2, Activity, Hash, FlaskConical, ScanLine,
  FileText, Grid3x3, ArrowRight, ExternalLink, ChevronRight,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import FeaturedPartnerBFS from "@/components/FeaturedPartnerBFS";
import { PLATFORM_URL } from "@/lib/platform";

const BASE = import.meta.env.BASE_URL ?? "/";

// ── Popular tools strip ───────────────────────────────────────────────────────

const POPULAR_TOOLS = [
  { slug: "wrs-calculator",         label: "WRS / Sign Test",        badge: "MARSSIM", icon: <BarChart2 className="w-4 h-4" /> },
  { slug: "dcgl-calculator",        label: "DCGL Calculator",        badge: "Nuclear",  icon: <Radiation className="w-4 h-4" /> },
  { slug: "arc-flash-calculator",   label: "Arc Flash",              badge: "NFPA 70E", icon: <Zap className="w-4 h-4" /> },
  { slug: "alara-dose-budget",      label: "ALARA Dose Budget",      badge: "NEW",      icon: <Activity className="w-4 h-4" /> },
  { slug: "sample-size-calculator", label: "Sample Size",            badge: "MARSSIM",  icon: <Hash className="w-4 h-4" /> },
  { slug: "contamination-mapper",   label: "Contamination Mapper",   badge: "NEW",      icon: <Grid3x3 className="w-4 h-4" /> },
  { slug: "nda-report",             label: "NDA Report Builder",     badge: "NEW",      icon: <ScanLine className="w-4 h-4" /> },
  { slug: "rwp-builder",            label: "RWP Builder",            badge: "NEW",      icon: <FileText className="w-4 h-4" /> },
  { slug: "smear-rollup",           label: "Smear/Swipe Rollup",     badge: "NEW",      icon: <FlaskConical className="w-4 h-4" /> },
  { slug: "evm-calculator",         label: "EVM Calculator",         badge: "Projects", icon: <BarChart2 className="w-4 h-4" /> },
];

// ── Platform hubs ─────────────────────────────────────────────────────────────

type Hub = {
  id: string;
  label: string;
  tagline: string;
  desc: string;
  color: string;
  icon: React.ReactElement;
  href: string;
  external?: boolean;
  badge?: string;
};

const HUBS: Hub[] = [
  {
    id: "tools",
    label: "Nuclear Tools",
    tagline: "263 free calculators.",
    desc: "HP dose budgets, MARSSIM surveys, arc flash, NEC wire sizing, EVM, NDA reporting — every calc cites its regulation.",
    color: "#00E5FF",
    icon: <Radiation className="w-5 h-5" />,
    href: `${BASE}dcgl-calculator`,
  },
  {
    id: "marssim",
    label: "MARSSIM Platform",
    tagline: "Final status surveys, done right.",
    desc: "WRS/Sign Test, sample-size planning, survey-unit classification, and DCGL workflows — all aligned to NRC RG 1.179 and MARSSIM Rev. 2.",
    color: "#10B981",
    icon: <BarChart2 className="w-5 h-5" />,
    href: `${BASE}marssim-software`,
  },
  {
    id: "regulations",
    label: "Regulations Library",
    tagline: "Find the right reg in seconds.",
    desc: "10 CFR, DOE Orders, NRC RGs, NFPA 70E, OSHA, ANSI — searchable, cross-linked, and tied directly to the tools that implement them.",
    color: "#F59E0B",
    icon: <BookOpen className="w-5 h-5" />,
    href: `${BASE}regulations-library`,
  },
  {
    id: "talent-scout",
    label: "Talent Scout",
    tagline: "Find nuclear engineering talent.",
    desc: "AI-matched recruiting for HP techs, D&D engineers, RP supervisors, and critical infrastructure specialists. Active federal and DOE roles.",
    color: "#8B5CF6",
    icon: <Users className="w-5 h-5" />,
    href: `${PLATFORM_URL}talent-scout/`,
    external: true,
  },
  {
    id: "guardian-qs",
    label: "Guardian QS",
    tagline: "Compliance posture — live.",
    desc: "Real-time CMMC, FedRAMP, and NERC CIP compliance dashboards. Audit evidence assembled automatically from chain receipts. No manual work.",
    color: "#EF4444",
    icon: <Shield className="w-5 h-5" />,
    href: `${PLATFORM_URL}guardian-qs/?demo=1`,
    external: true,
    badge: "LIVE DEMO",
  },
  {
    id: "gp-grid",
    label: "GP Grid",
    tagline: "Sovereign infrastructure.",
    desc: "Guardian Posse™ AI governance, VeriGate chain receipts, and Pi-native deployment for nuclear, OT, and critical infrastructure operators.",
    color: "#3B82F6",
    icon: <Cpu className="w-5 h-5" />,
    href: `${PLATFORM_URL}guardianposse-grid/`,
    external: true,
  },
];

// ── Page ──────────────────────────────────────────────────────────────────────

export default function Home() {
  const [, setLoc] = useLocation();

  function nav(slug: string) {
    setLoc("/" + slug);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <>
      <SiteMeta
        title="Kojie.works — Nuclear & Critical Infrastructure Tools"
        description="263 free professional calculators for nuclear decommissioning, HP dose assessment, MARSSIM surveys, arc flash, NEC compliance, and more. Every result cites its regulation."
        canonical="https://kojie.works"
        type="website"
      />

      <div className="min-h-screen bg-background text-foreground">

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <section className="relative border-b border-border overflow-hidden">
          {/* Ambient glows */}
          <div aria-hidden className="absolute inset-0 pointer-events-none">
            <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[640px] h-[480px] rounded-full bg-primary/[0.09] blur-[120px]" />
            <div className="absolute left-[10%] top-32 w-64 h-64 rounded-full blur-[90px]" style={{ background: "rgba(255,184,0,0.07)" }} />
            <div className="absolute right-[10%] top-32 w-64 h-64 rounded-full bg-secondary/[0.06] blur-[90px]" />
          </div>

          <div className="relative max-w-4xl mx-auto px-6 py-16 sm:py-22 text-center">
            <div
              className="mx-auto mb-8 flex items-center justify-center gap-4 sm:gap-8"
              data-testid="ai-governor-brand-alliance"
              aria-label="Guardian Posse, AI Governer, and Brown Federal Services"
            >
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl border border-primary/20 bg-background/70 p-2 shadow-[0_0_28px_rgba(0,229,255,0.12)]">
                <img src="/kojie-tools/guardian-posse-logo.png" alt="Guardian Posse" className="w-full h-full object-contain" />
              </div>
              <div className="relative w-24 h-24 sm:w-32 sm:h-32 rounded-[28px] border border-primary/40 bg-primary/10 flex flex-col items-center justify-center shadow-[0_0_45px_rgba(0,229,255,0.2)]">
                <Shield className="w-11 h-11 sm:w-14 sm:h-14 text-primary" aria-hidden />
                <span className="mt-1 text-[9px] sm:text-[10px] font-mono font-black uppercase tracking-[0.18em] text-primary">AI Governer</span>
              </div>
              <div className="w-20 h-20 sm:w-28 sm:h-28 rounded-2xl border border-blue-400/20 bg-background/70 p-2 shadow-[0_0_28px_rgba(38,128,232,0.12)]">
                <img src="/kojie-tools/brown-federal-mark.svg" alt="Brown Federal Services" className="w-full h-full object-contain" />
              </div>
            </div>
            {/* Eyebrow */}
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/25 text-primary text-[11px] font-mono uppercase tracking-widest mb-6">
              <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
              kojie.works · Professional Engineering Tools
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-display font-bold leading-tight tracking-tight mb-5">
              Every tool a nuclear<br />
              <span className="text-primary">engineer actually needs.</span>
            </h1>

            <p className="text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed mb-4">
              263 free calculators for HP, D&D, MARSSIM, arc flash, NEC, and project controls — all free, all citing the reg they implement.
            </p>

            {/* Status chips */}
            <div className="flex flex-wrap justify-center items-center gap-2 mb-8">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/35 bg-primary/8 text-primary text-[11px] font-mono font-bold uppercase tracking-widest">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
                263 Tools — Free
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-emerald-500/35 bg-emerald-500/8 text-emerald-400 text-[11px] font-mono font-bold uppercase tracking-widest">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 shrink-0" />
                Every Result Cites Its Reg
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-amber-500/35 bg-amber-500/8 text-amber-400 text-[11px] font-mono font-bold uppercase tracking-widest">
                Nuclear · OT · Federal
              </span>
            </div>

            {/* CTAs */}
            <div className="flex flex-wrap justify-center gap-3">
              <button
                onClick={() => nav("regulations-library")}
                className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:bg-primary/90 transition-all text-sm shadow-[0_0_24px_rgba(0,229,255,0.18)] flex items-center gap-2"
              >
                <BookOpen className="w-4 h-4" />
                Start with Regulations
              </button>
              <a
                href={`${PLATFORM_URL}guardian-qs/?demo=1`}
                className="px-6 py-3 rounded-xl border border-border bg-background/60 text-foreground font-bold hover:border-primary/40 transition-all text-sm flex items-center gap-2"
              >
                <Shield className="w-4 h-4" />
                Live Compliance Demo
                <ChevronRight className="w-4 h-4 opacity-50" />
              </a>
            </div>
          </div>
        </section>

        {/* ── Platform hubs ────────────────────────────────────────────────── */}
        <section className="max-w-6xl mx-auto px-6 py-14">
          <div className="mb-8">
            <div className="text-xs font-mono font-bold uppercase tracking-widest text-primary/60 mb-2">
              Where To Go
            </div>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight mb-2">
              Six platforms. One login.
            </h2>
            <p className="text-sm text-muted-foreground max-w-lg">
              Start anywhere — every platform shares your account, your saved work, and your compliance evidence.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {HUBS.map(hub => (
              hub.external ? (
                <a
                  key={hub.id}
                  href={hub.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group relative rounded-2xl border overflow-hidden transition-all hover:scale-[1.015]"
                  style={{ borderColor: `${hub.color}28`, background: `${hub.color}05` }}
                >
                  <HubCardInner hub={hub} />
                </a>
              ) : (
                <button
                  key={hub.id}
                  onClick={() => nav(hub.href.replace(BASE, "").replace(/^\//, ""))}
                  className="group relative text-left rounded-2xl border overflow-hidden transition-all hover:scale-[1.015]"
                  style={{ borderColor: `${hub.color}28`, background: `${hub.color}05` }}
                >
                  <HubCardInner hub={hub} />
                </button>
              )
            ))}
          </div>
        </section>

        {/* ── Popular tools strip ───────────────────────────────────────────── */}
        <section className="border-t border-b border-border/30 bg-muted/5 py-8">
          <div className="max-w-6xl mx-auto px-6">
            <div className="text-[11px] font-mono font-bold uppercase tracking-widest text-muted-foreground/60 mb-4">
              Popular Right Now
            </div>
            <div className="flex flex-wrap gap-2">
              {POPULAR_TOOLS.map(t => (
                <button
                  key={t.slug}
                  onClick={() => nav(t.slug)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border/40 bg-background/60 text-xs font-mono hover:border-primary/40 hover:text-primary transition-all"
                >
                  <span className="text-primary/70">{t.icon}</span>
                  {t.label}
                  {t.badge && (
                    <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border border-primary/30 bg-primary/8 text-primary">
                      {t.badge}
                    </span>
                  )}
                </button>
              ))}
              <button
                onClick={() => nav("dcgl-calculator")}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-primary/30 bg-primary/5 text-xs font-mono text-primary hover:bg-primary/10 transition-all"
              >
                All 263 tools
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* ── BFS Featured Partner ──────────────────────────────────────────── */}
        <div className="max-w-6xl mx-auto px-6 py-12">
          <FeaturedPartnerBFS />
        </div>

        {/* ── Footer CTA ───────────────────────────────────────────────────── */}
        <section className="border-t border-border/30 bg-card/20 py-12">
          <div className="max-w-6xl mx-auto px-6">
            <div className="rounded-2xl border border-border/30 bg-card/30 p-8 sm:p-10 flex flex-col sm:flex-row items-start sm:items-center gap-6 justify-between">
              <div>
                <h3 className="text-xl font-black mb-2">Deploy under your brand.</h3>
                <p className="text-sm text-muted-foreground max-w-md leading-relaxed">
                  Every tool, every compliance dashboard, every Pi deployment — white-labeled under your name in 24 hours. Nuclear, OT, federal — any vertical.
                </p>
              </div>
              <div className="flex flex-wrap gap-3 shrink-0">
                <a
                  href="mailto:kojie@kojie.works"
                  className="px-5 py-3 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:bg-primary/90 transition-all shadow-[0_0_20px_rgba(0,229,255,0.15)] flex items-center gap-2"
                >
                  Start a Conversation
                </a>
                <a
                  href={`${PLATFORM_URL}guardianposse-grid/`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-5 py-3 rounded-xl border border-border bg-background/60 text-foreground font-bold text-sm hover:border-primary/40 transition-all flex items-center gap-2"
                >
                  GP Grid <ExternalLink className="w-4 h-4 opacity-50" />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ── Footer ───────────────────────────────────────────────────────── */}
        <footer className="py-8 border-t border-border text-center text-xs font-mono text-muted-foreground">
          <div className="flex items-center justify-center gap-3 text-sm uppercase tracking-wider mb-2">
            <span className="font-bold text-foreground">Kojie.works</span>
          </div>
          <div className="opacity-70">
            Professional tools for nuclear and critical infrastructure engineers. &copy; {new Date().getFullYear()} Kojie Collins &middot;{" "}
            <a href="mailto:kojie@kojie.works" className="hover:text-foreground underline decoration-muted-foreground/30 underline-offset-4 transition-colors">
              kojie@kojie.works
            </a>
          </div>
        </footer>
      </div>
    </>
  );
}

// ── Hub card inner (shared between <a> and <button>) ─────────────────────────

function HubCardInner({ hub }: { hub: Hub }) {
  return (
    <>
      {/* Accent bar */}
      <div className="absolute top-0 left-0 right-0 h-[2px]" style={{ background: hub.color, opacity: 0.6 }} />

      <div className="p-6">
        {/* Icon */}
        <div
          className="w-11 h-11 rounded-xl flex items-center justify-center mb-4"
          style={{ background: `${hub.color}14`, color: hub.color }}
        >
          {hub.icon}
        </div>

        {/* Badge */}
        {hub.badge && (
          <div className="inline-flex items-center gap-1.5 mb-2">
            <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: hub.color }} />
            <span className="text-[10px] font-mono font-bold uppercase tracking-widest" style={{ color: hub.color }}>
              {hub.badge}
            </span>
          </div>
        )}

        {/* Title + tagline */}
        <div className="text-lg font-black mb-0.5 tracking-tight" style={{ color: hub.color }}>
          {hub.label}
        </div>
        <div className="text-xs font-mono font-bold uppercase tracking-widest text-muted-foreground mb-3">
          {hub.tagline}
        </div>

        {/* Description */}
        <p className="text-sm text-muted-foreground/80 leading-relaxed mb-4 line-clamp-2">
          {hub.desc}
        </p>

        {/* CTA */}
        <div className="flex items-center gap-1.5 text-[11px] font-mono font-bold" style={{ color: hub.color }}>
          {hub.external ? "Open →" : "Go there →"}
          {hub.external && <ExternalLink className="w-3 h-3 opacity-60" />}
        </div>
      </div>
    </>
  );
}
