import { useLocation } from "wouter";
import { JacobToolNavigation, useJacobHost } from "@workspace/jacob-shell";
import { useState, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { Menu, X, Zap, ChevronDown, Search } from "lucide-react";
import { PLATFORM_URL } from "@/lib/platform";
import { KOJIE_NAV_CATEGORIES as CATEGORIES } from "@/lib/navCategories";
import { NAV_PANEL, NAV_TRIGGER_ACTIVE, NAV_TRIGGER_IDLE, navTriggerClass } from "@workspace/brand-tokens/nav-theme";


// Blog and MARSSIM Software intentionally moved to the footer (see App.tsx)
// to declutter the top bar — they're discovery surfaces, not workspace tools.
// Products is intentionally one catalogue entry; the catalogue exposes the
// full commercial portfolio without crowding this utility bar with duplicates.
const TOP_LINKS = [
  { label: "About", path: "/about" },
  { label: "Products", path: "/products" },
  { label: "SpiderClaw", path: "/guardianposse-grid/spiderclaw-standalone" },
  { label: "Team", path: "/team" },
];

const PRO_TOOLS = [
  { label: "Timecard AI",               path: "/timecard-ai",               desc: "Screenshot → GPT-4 Vision extracts hours → Google Sheet updated → Paycom CSV ready. Zero manual entry." },
  { label: "Expense Report AI",         path: "/expense-ai",                desc: "Receipt screenshot or PDF → AI extracts data + writes description → Fieldglass-ready CSV. Standardized every time." },
  { label: "Idea Engineering",          path: "/idea-engineering",          desc: "Canvas → brief · DNA Profiler → archetype · AES-256 encrypted · forge your next breakthrough" },
  { label: "Meta-Prompt Builder",       path: "/meta-prompt-builder",       desc: "Plain-English idea → full AI meta-prompt · 12-agent orchestra · Claude Code handoff" },
  { label: "Tech Stack Advisor",        path: "/tech-stack-advisor",        desc: "8 questions → ranked stack recommendation with trade-off analysis" },
  { label: "Report Builder",            path: "/report-builder",            desc: "Multi-calc engineering report · print-to-PDF" },
  { label: "Compliance Checker",        path: "/compliance-checker",        desc: "PASS/FAIL vs NEC, NFPA 70E, API 520, B31.3 …" },
  { label: "Hot Cell Decommissioning",  path: "/hot-cell-decommissioning",  desc: "SERVICE LINE — pure-beta C-14/H-3, Class 1 FSS, activation in shielding, PSDAR — math-receipted" },
  { label: "Lead-on-Pipe / Pump Load",  path: "/lead-on-pipe-calculator",   desc: "RadCon ↔ Engineering bridge — hanger spacing, rod size, pump nozzle check · ASME B31.1 · MSS SP-58 · API 610" },
  { label: "NDA Report Builder",        path: "/nda-report",                desc: "Gamma-spec → isotope ID → activity → MDA → 10 CFR 61.55 class → A1/A2 transport · sha256 .md report" },
  { label: "Smear / Swipe Rollup",      path: "/smear-rollup",              desc: "Survey-unit rollup · 30+ smears · 10 CFR 835 App D · MARSSIM coverage · sha256 .md report" },
  { label: "Contamination Area Mapper", path: "/contamination-mapper",      desc: "2-D grid → cell-by-cell area classification · posting list · 10 CFR 20.1003 + 835.603 · sha256 .md" },
  { label: "ALARA Job Dose Budget",     path: "/alara-dose-budget",         desc: "Collective person-mrem vs goal · NRC RG 8.10 action tiers · variance · sha256 .md" },
  { label: "RWP Builder",               path: "/rwp-builder",               desc: "Radiation Work Permit · all 8 DOE-STD-1098 §3.7 elements · auto compliance flags · sha256 .md" },
  { label: "Activation Inverse-Solver",  path: "/activation-inverse-solver",  desc: "INNOVATION — back-solve neutron fluence from today's dose rate, recover hidden Co-60/Eu/Fe-55/Ni-63/Pb-205 inventory in shielding" },
  { label: "Bayesian Source-Term",       path: "/bayesian-source-term",       desc: "INNOVATION — Gamma–Poisson posterior over a contamination grid · expected info-gain ranks the next swipes worth taking" },
  { label: "Adaptive Survey Adequacy",   path: "/adaptive-survey-adequacy",   desc: "INNOVATION — posterior P(pass FSS) + smallest additional N to hit your stopping confidence · saves field budget" },
  { label: "Collective-Dose Sequencer",  path: "/collective-dose-sequencer",  desc: "INNOVATION — DAG-respecting ALARA scheduler that minimizes total person-mrem · with savings vs naive ordering" },
  { label: "Multi-Source Shielding",     path: "/multi-source-shielding",     desc: "INNOVATION — geometry-aware Σ Γ·A/r² × B(μx)·exp(−μx) for distributed sources · ANS-6.4.3 build-up · 10 CFR 20 posting verdict" },
  { label: "Manipulator Failure Dose",   path: "/manipulator-failure-dose",   desc: "INNOVATION — torn boot / pinhole glove-port → through-shield + leak superposition · 10 CFR 20.1201 extremity gate" },
  { label: "Leaded-Glass Disposal",      path: "/leaded-glass-disposal",      desc: "INNOVATION — Pb-204(n,γ)Pb-205 activation · 10 CFR 61.55 class · RCRA mixed-LLW flag · 49 CFR transport mode + TI" },
  { label: "PQC Migration Roadmap",      path: "/pqc-migration-roadmap",      desc: "INNOVATION — 4-wave PQC migration plan anchored to CNSA 2.0 / OMB M-23-02 / NSM-10 / NIST IR 8547 · priority = HNDL ÷ difficulty · Markdown plan export" },
  { label: "PQC Bandwidth & Latency",    path: "/pqc-bandwidth",              desc: "INNOVATION — wire impact of FIPS 203/204/205 on TLS 1.3 / IKEv2 · handshake bytes · MTU fragmentation · link % · added RTT" },
  { label: "Crypto-Agility Scorecard",   path: "/crypto-agility-scorecard",   desc: "INNOVATION — 12-dim PQC readiness maturity model · NIST IR 8547 §3 / NCCoE SP 1800-38B / CISA QR · 5 levels with concrete indicators · evidence-pack export" },
  { label: "PQC Hybrid Suite Recommender", path: "/pqc-suite-recommender",     desc: "INNOVATION — rank classical/hybrid/pure-PQC TLS 1.3 / IKEv2 suites vs bandwidth + latency + regime (CNSA 2.0 / CSfC / FIPS-only) + hw tier · hard-failed shown" },
  { label: "HNDL Adversary Cost Model",  path: "/hndl-adversary-cost",        desc: "INNOVATION — quantitative HNDL risk · Gidney-Ekerå 2021 RSA + Roetteler-Naehrig-Svore-Lauter 2017 ECDLP · USD cost + earliest CRQC year lower bound · per-paper citation" },
  { label: "FIPS 203/204/205 KAT Verifier", path: "/kat-verifier",            desc: "INNOVATION — structural KAT verifier for ML-KEM/ML-DSA/SLH-DSA implementations · field/hex/byte-length checks · dk⊇ek invariant · sm = sig‖msg · Markdown report" },
];

export default function Nav() {
  return <JacobToolNavigation label="Engineering"><LegacyNav /></JacobToolNavigation>;
}

function LegacyNav() {
  const hosted = useJacobHost();
  const [loc, setLoc] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [dropdownLeft, setDropdownLeft] = useState<number>(0);
  const [dropdownTop, setDropdownTop] = useState<number>(104);
  const [expandedMobile, setExpandedMobile] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setActiveCategory(null);
    setMobileOpen(false);
  }, [loc]);

  const isToolActive = (path: string) => loc === path || loc.startsWith(path + "/");
  const activeCategoryKey = CATEGORIES.find(c => c.tools.some(t => isToolActive(t.path)))?.key ?? null;
  const isTopActive = (path: string) => loc === path || loc.startsWith(path + "/");

  useEffect(() => {
    const handler = (e: PointerEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node) &&
          !dropdownRef.current?.contains(e.target as Node)) {
        setActiveCategory(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeCategory !== null) {
        setActiveCategory(null);
      }
    };
    document.addEventListener("pointerdown", handler);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", handler);
      document.removeEventListener("keydown", onKey);
    };
  }, [activeCategory]);

  useEffect(() => {
    if (!activeCategory) return;
    const dismiss = () => setActiveCategory(null);
    const onScroll = (event: Event) => {
      // Capture nested workspace scrolling, but keep a long menu scrollable.
      if (event.target instanceof Node && dropdownRef.current?.contains(event.target)) return;
      dismiss();
    };
    const onToggle = (event: Event) => {
      if (event.target instanceof HTMLDetailsElement && !event.target.open &&
          navRef.current && event.target.contains(navRef.current)) dismiss();
    };
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", dismiss);
    document.addEventListener("toggle", onToggle, true);
    return () => {
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", dismiss);
      document.removeEventListener("toggle", onToggle, true);
    };
  }, [activeCategory]);

  // Escape the scroll/contain boundary while retaining Jacob/Jill theme tokens.
  const renderDropdown = (panel: React.ReactNode) => hosted
    ? createPortal(panel, navRef.current?.closest(".jws") ?? document.body) : panel;

  const navigate = (path: string) => {
    if (path === "/products" || path === "/sovereign-pi-demo" || path.startsWith("/guardian-qs/") || path.startsWith("/guardianposse-grid/")) {
      window.location.assign(path);
      return;
    }
    setLoc(path);
    setMobileOpen(false);
    setActiveCategory(null);
  };

  const toggleCategory = (key: string, e: React.MouseEvent<HTMLButtonElement>) => {
    if (activeCategory === key) {
      setActiveCategory(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      const catDef = CATEGORIES.find(c => c.key === key);
      const isWide = key === "pro" || (catDef?.twoCol ?? false);
      const left = Math.min(rect.left, window.innerWidth - (isWide ? 908 : 324));
      setDropdownLeft(Math.max(8, left));
      // Anchor below the *entire* nav (logo row + wrapped category row),
      // not a hardcoded pixel value — otherwise the dropdown renders on
      // top of the category tabs whenever they wrap to a second line.
      const navBottom = navRef.current?.getBoundingClientRect().bottom;
      setDropdownTop((navBottom ?? rect.bottom) + 6);
      setActiveCategory(key);
    }
  };

  return (
    // SCROLL-JANK NOTE: backdrop-blur-md on a sticky element can cause
    // GPU compositing layer promotion issues on low-end hardware. If jank
    // is observed, replace `backdrop-blur-md` with a solid `bg-background`
    // and remove the bg-background/95 transparency (see docs/component-authoring.md).
    <nav className={`gp-navigation ${hosted ? "relative" : "sticky top-0"} z-50 border-b border-border bg-background print:hidden`} ref={navRef}>
      <div className="w-full px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">

          <a href={import.meta.env.BASE_URL} className="flex items-center gap-2.5 shrink-0 hover:opacity-80 transition-opacity" aria-label="Kojie Tools — back to start">
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt=""
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="text-left leading-tight">
              <span className="block text-sm font-semibold text-foreground">Guardian Posse</span>
              <span className="block text-xs text-muted-foreground">Kojie Tools</span>
            </div>
          </a>

          {/* PQC governance live status pill */}
          <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-mono font-bold uppercase tracking-widest ml-3 shrink-0" style={{ borderColor: 'rgba(139,92,246,0.45)', background: 'rgba(139,92,246,0.10)', color: '#a78bfa' }}>
            <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: '#8B5CF6' }} />
            PQC Live · ML-DSA-65
          </span>

          {/* Pro Tools dropdown + right side + search + mobile buttons, top-right */}
          <div className="flex items-center gap-1">

          {/* Regulations — far-left pinned button with Start Here indicator */}
          <div className="hidden lg:flex items-center ml-1 shrink-0 relative">
            <div className="relative">
              <button
                onClick={() => navigate("/regulations-library")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-[10.5px] font-mono font-normal tracking-tight rounded-md transition-colors duration-150 border ${
                  isToolActive("/regulations-library")
                    ? "text-primary bg-primary/10 border-primary/40"
                    : "text-primary border-primary/25 hover:bg-primary/10 hover:border-primary/50"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
                REGULATIONS
              </button>
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] font-mono font-bold uppercase tracking-widest text-primary/70 pointer-events-none">
                ▲ Start Here
              </span>
            </div>
          </div>

          {/* Right side — TOP_LINKS gated to xl+ so category tabs have room at lg/1280px */}
          <div className="hidden lg:flex items-center gap-1 shrink-0">
            <div className="flex items-center gap-1">
              {TOP_LINKS.map(l => (
                <button
                  key={l.path}
                  onClick={() => navigate(l.path)}
                  aria-current={isTopActive(l.path) ? "page" : undefined}
                  className={`${l.path === "/about" ? "" : "hidden 2xl:inline-flex"} px-2 py-1.5 text-[10.5px] font-mono font-normal tracking-tight rounded-md transition-colors duration-200 whitespace-nowrap ${
                    isTopActive(l.path)
                      ? NAV_TRIGGER_ACTIVE
                      : NAV_TRIGGER_IDLE
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <button
              onClick={(e) => toggleCategory("automation", e as unknown as React.MouseEvent<HTMLButtonElement>)}
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-mono font-normal border border-sky-400/30 text-sky-400 hover:text-sky-300 hover:bg-sky-400/10 hover:border-sky-400/60 transition-colors whitespace-nowrap"
              title="AutoSpec — Automation Engineering Calculators"
            >
              AUTOSPEC {activeCategory === "automation" ? "▲" : "▼"}
            </button>
            {/* Jobs / Lead Finder / Pipeline now live in Talent Scout —
                public Job Board stays open, Finder + Pipeline are sign-in
                gated to protect Apollo / Hunter credits. We keep the menu
                entry here so users discover the tool from Kojie Tools. */}
            <a
              href="/talent-scout"
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-[#FFB800]/35 text-[#FFB800] hover:text-[#FFD05A] hover:bg-[#FFB800]/12 hover:border-[#FFB800]/65 transition-colors whitespace-nowrap"
              title="Talent Scout — Job Board, Lead Finder & Pipeline"
            >
              TALENT SCOUT ↗
            </a>
            <button
              onClick={() => navigate("/nuclear-suite")}
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-[#00E5FF]/35 text-[#00E5FF] hover:text-white hover:bg-[#00E5FF]/12 hover:border-[#00E5FF]/65 transition-colors whitespace-nowrap ml-1"
              title="Kojie Nuclear Calculator Suite"
            >
              NUCLEAR SUITE
            </button>
            <a
              href="/signin"
              className="ml-1 px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-primary/40 text-primary hover:bg-primary/10 hover:border-primary/70 transition-colors whitespace-nowrap"
              title="Sign in to Guardian Posse"
            >
              Sign In →
            </a>
            <a
              href={PLATFORM_URL}
              className="ml-1 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Try It →
            </a>
          </div>

          {/* Search trigger — xl+ only so categories have room at lg/1280px */}
          <button
            onClick={() => document.dispatchEvent(new CustomEvent("open-global-search"))}
            title="Search calculators (⌘K)"
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/50 text-muted-foreground hover:text-foreground hover:border-border hover:bg-white/5 transition-colors ml-1 text-[13px] font-mono"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Search</span>
            <kbd className="hidden 2xl:inline ml-0.5 px-1 py-0 rounded border border-border/50 text-[13px]">⌘K</kbd>
          </button>

          {/* Mobile search icon */}
          <button
            onClick={() => document.dispatchEvent(new CustomEvent("open-global-search"))}
            title="Search calculators"
            className="lg:hidden p-2 text-muted-foreground hover:text-foreground"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileOpen(o => !o)}
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            className="lg:hidden p-2 text-muted-foreground hover:text-foreground"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          </div>
        </div>

        {/* Category tabs — dropped to their own row so they wrap to a second line
            instead of overflowing/scrolling off-screen when there isn't enough width. */}
        <div className="hidden lg:flex flex-wrap items-center gap-0.5 pb-2 -mt-0.5">
            {CATEGORIES.map(cat => {
              const isOpen = activeCategory === cat.key;
              const isCatActive = activeCategoryKey === cat.key;
              return (
                <div key={cat.key} className="relative">
                  <button
                    onClick={(e) => toggleCategory(cat.key, e)}
                    aria-expanded={isOpen}
                    aria-controls={`engineering-menu-${cat.key}`}
                    className={navTriggerClass(isOpen || isCatActive)}
                  >
                    {cat.label}
                    <ChevronDown className={`w-2.5 h-2.5 transition-transform duration-200 shrink-0 ${isOpen ? "rotate-180" : ""}`} />
                  </button>

                  {isOpen && renderDropdown(
                    <div
                      ref={dropdownRef}
                      data-testid="kojie-category-dropdown"
                      id={`engineering-menu-${cat.key}`}
                      role="region"
                      aria-label={`${cat.label} tools`}
                      className={`gp-navigation fixed ${NAV_PANEL} overflow-y-auto overscroll-contain custom-scrollbar z-[200] ${
                        cat.twoCol ? "w-[900px]" : "w-80"
                      }`}
                      style={{
                        top: `${dropdownTop}px`, left: `${dropdownLeft}px`,
                        maxWidth: "calc(100vw - 16px)",
                        maxHeight: `max(0px, calc(100dvh - ${dropdownTop + 8}px))`,
                      }}
                    >
                      <div className="px-3 pt-3 pb-1">
                        <p className="text-[11px] font-mono text-amber-400/70 uppercase tracking-widest px-2 pb-2 border-b border-amber-400/20 mb-2">
                          {cat.fullLabel} · {cat.tools.length} tools
                        </p>
                        <div className={cat.twoCol ? "grid grid-cols-3 gap-x-1.5" : ""}>
                          {cat.tools.map((tool, i) => (
                            (tool as any).header ? (
                              <div
                                key={`header-${i}`}
                                className="col-span-3 px-2 pt-3 pb-1 text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest border-b border-amber-400/20 mb-1 mt-1 first:mt-0"
                              >
                                {(tool as any).header}
                              </div>
                            ) : tool.href ? (
                              <button
                                key={tool.path}
                                onClick={() => navigate(tool.href!)}
                                className={`w-full text-left px-2 py-1.5 rounded-lg transition-colors mb-0.5 flex items-start gap-1.5 hover:bg-amber-400/10 border border-transparent hover:border-amber-400/15 ${
                                  isToolActive(tool.href!) ? "bg-amber-400/10 border-amber-400/25" : ""
                                }`}
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="text-[11px] font-semibold text-white leading-tight flex items-center gap-1 flex-wrap">
                                    {tool.label}
                                    <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded px-1 py-0.5 shrink-0">AutoSpec</span>
                                  </div>
                                  <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{tool.desc}</div>
                                </div>
                              </button>
                            ) : (
                              <button
                                key={tool.path}
                                onClick={() => navigate(tool.path)}
                                className={`w-full text-left px-2 py-1.5 rounded-lg transition-colors mb-0.5 border ${
                                  isToolActive(tool.path)
                                    ? "bg-amber-400/10 border-amber-400/25 text-amber-400"
                                    : "border-transparent hover:bg-amber-400/8 hover:border-amber-400/12"
                                }`}
                              >
                                <div className={`text-[11px] font-semibold leading-tight ${isToolActive(tool.path) ? "text-amber-400" : "text-white"}`}>{tool.label}</div>
                                <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{tool.desc}</div>
                              </button>
                            )
                          ))}
                        </div>
                      </div>
                      <div className="border-t border-border px-3 py-2 space-y-1.5">
                        {cat.key === "automation" && (
                          <button
                            onClick={() => navigate("/vfd-sizer")}
                            className="flex items-center justify-between w-full px-3 py-1.5 rounded-lg bg-[#FFB800]/10 text-[#FFB800] hover:bg-[#FFB800]/20 transition-colors text-[13px] font-mono font-bold uppercase tracking-wider border border-[#FFB800]/25 hover:border-[#FFB800]/50"
                          >
                            <span>All AutoSpec Tools — Full Drive & Motion Suite</span>
                            <span className="opacity-70">→</span>
                          </button>
                        )}
                        {cat.key === "project-controls" && (
                          <button
                            onClick={() => navigate("/construction-management")}
                            className="w-full text-left px-3 py-2.5 rounded-lg border border-emerald-500/30 bg-emerald-500/8 hover:bg-emerald-500/15 hover:border-emerald-500/50 transition-colors group"
                          >
                            <div className="flex items-start justify-between gap-2 mb-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/12 border border-emerald-500/25 rounded px-1.5 py-0.5">Guardian Posse</span>
                                <span className="text-[9px] font-mono text-emerald-500/50">×</span>
                                <span className="text-[9px] font-mono font-bold uppercase tracking-widest text-emerald-400 bg-emerald-500/12 border border-emerald-500/25 rounded px-1.5 py-0.5">Brown Federal Services</span>
                              </div>
                              <span className="text-emerald-400/60 text-[11px] group-hover:text-emerald-300 transition-colors shrink-0">→</span>
                            </div>
                            <p className="text-[11px] font-semibold text-white leading-snug mb-0.5">
                              AI-Governed Project Controls — Built for Every Vertical
                            </p>
                            <p className="text-[10px] text-zinc-400 leading-snug">
                              Nuclear D&D · Federal · Construction · Environmental · Data Centers · Defense
                            </p>
                          </button>
                        )}
                        <a
                          href={PLATFORM_URL}
                          className="flex items-center justify-between w-full px-3 py-1.5 rounded-lg bg-white/5 text-white hover:bg-white/10 transition-colors text-[13px] font-mono font-bold uppercase tracking-wider"
                        >
                          Full Platform — kojie.works
                          <span className="opacity-70">→</span>
                        </a>
                      </div>
                    </div>,
                  )}
                </div>
              );
            })}
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="lg:hidden py-3 border-t border-border space-y-1">
            {CATEGORIES.map(cat => (
              <div key={cat.key}>
                <button
                  onClick={() => setExpandedMobile(prev => prev === cat.key ? null : cat.key)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-mono font-bold rounded-lg transition-colors ${
                    activeCategoryKey === cat.key
                      ? NAV_TRIGGER_ACTIVE
                      : NAV_TRIGGER_IDLE
                  }`}
                >
                  {cat.label}
                  <ChevronDown className={`w-3 h-3 transition-transform ${expandedMobile === cat.key ? "rotate-180" : ""}`} />
                </button>
                {expandedMobile === cat.key && (
                  <div className="pl-3 mt-0.5 space-y-0.5 max-h-[50vh] overflow-y-auto custom-scrollbar">
                    {cat.tools.map((tool, i) => (
                      (tool as any).header ? (
                        <div key={`mhdr-${i}`} className="px-2 pt-2 pb-0.5 text-[13px] font-mono font-bold text-sky-400 uppercase tracking-widest border-b border-sky-400/20">
                          {(tool as any).header}
                        </div>
                      ) : tool.href ? (
                        <button
                          key={tool.path}
                          onClick={() => navigate(tool.href!)}
                          className="w-full text-left px-3 py-2 text-xs rounded-lg transition-colors flex items-center gap-1.5 text-white hover:text-white/70"
                        >
                          {tool.label}
                          <span className="text-[10px] font-mono text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded px-1 py-0.5">AutoSpec</span>
                        </button>
                      ) : (
                        <button
                          key={tool.path}
                          onClick={() => navigate(tool.path)}
                          className={`w-full text-left px-3 py-2 text-xs rounded-lg transition-colors ${
                            isToolActive(tool.path) ? "text-white bg-white/8" : "text-white hover:text-white/70"
                          }`}
                        >
                          {tool.label}
                        </button>
                      )
                    ))}
                  </div>
                )}
              </div>
            ))}
            {/* Mobile — Regulations */}
            <button
              onClick={() => { navigate("/regulations-library"); setMobileOpen(false); }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-mono font-bold rounded-lg border border-primary/40 text-primary hover:bg-primary/10 transition-colors mt-1"
            >
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                REGULATIONS
              </span>
              <span className="text-[9px] text-primary/60 uppercase tracking-widest">Start Here</span>
            </button>
            <div className="border-t border-border pt-2 mt-2 space-y-0.5">
              {TOP_LINKS.map(l => (
                <button
                  key={l.path}
                  onClick={() => navigate(l.path)}
                  aria-current={isTopActive(l.path) ? "page" : undefined}
                  className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-colors ${
                    isTopActive(l.path) ? "text-white bg-white/8" : "text-white"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => navigate("/vfd-sizer")}
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg border border-border text-white text-sm font-mono font-bold hover:bg-white/5 transition-colors"
            >
              AUTOSPEC — Automation Tools →
            </button>
            <button
              onClick={() => navigate("/nuclear-suite")}
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg border border-[#00E5FF]/40 text-[#00E5FF] text-sm font-mono font-bold hover:bg-[#00E5FF]/10 transition-colors"
            >
              NUCLEAR SUITE →
            </button>
            <a
              href="/signin"
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg border border-primary/40 text-primary text-sm font-mono font-bold hover:bg-primary/10 transition-colors"
            >
              Sign In →
            </a>
            <a
              href={PLATFORM_URL}
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
            >
              Try It →
            </a>
          </div>
        )}
      </div>
    </nav>
  );
}
