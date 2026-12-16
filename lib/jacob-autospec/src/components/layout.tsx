import { JacobToolNavigation, useJacobHost } from "@workspace/jacob-shell";
import { ReactNode, useEffect, useState, useRef } from "react";
import { Link, useLocation } from "wouter";
import { ShieldCheck, ChevronDown, Zap } from "lucide-react";
import { VerificationBar } from "@/components/VerificationBar";
import { PcmReceiptChip } from "@/components/PcmReceiptChip";
import SiteMeta from "@/components/SiteMeta";
import { getRouteSeo } from "@/lib/routeSeo";

type NavTool = { name: string; route: string; desc: string };
type NavCategory = {
  key: string;
  title: string;
  fullTitle: string;
  isNew?: boolean;
  twoCol?: boolean;
  tools: NavTool[];
};

const categories: NavCategory[] = [
  {
    key: "water",
    title: "WATER & DESAL",
    fullTitle: "Water & Desalination",
    isNew: true,
    tools: [
      { name: "Data-Center WUE & Compliance", route: "/wue",      desc: "ISO/IEC 30134-9 WUE · cooling-tower evaporation/blowdown balance · EU 2024/1364 reporting for DCs ≥ 500 kW" },
      { name: "RO Desalination Plant Sizer",  route: "/ro-desal", desc: "Seawater · brackish · reuse — osmotic pressure, ERD-aware specific energy (kWh/m³), LCOW per FilmTec / Voutchkov" },
    ]
  },
  {
    key: "motion",
    title: "MOTION & DRIVES",
    fullTitle: "Motion & Drive Engineering",
    tools: [
      { name: "VFD / Drive Sizer",     route: "/vfd-sizer",       desc: "Size a drive for any motor, any environment — NEMA MG-1 altitude & temp derating, adjusted kVA" },
      { name: "Soft-Starter vs. VFD",  route: "/starter-selector", desc: "Which product fits — soft starter or full VFD? Application decision matrix" },
      { name: "Accel / Decel Time",    route: "/accel-time",       desc: "NEMA WK² ramp formula · VFD Hz/s setting · kinetic energy stored in rotating mass" },
    ]
  },
  {
    key: "mechanical",
    title: "MECHANICAL LOADS",
    fullTitle: "Mechanical Load Calculations",
    tools: [
      { name: "Motor & Load Calculator",  route: "/motor-load",       desc: "Torque and power for conveyors, fans, pumps, linear loads — NEMA MG-1 service factor" },
      { name: "Inertia / Servo Match",    route: "/inertia",          desc: "Load-to-motor inertia ratio · reflected inertia · servo amplifier settling time check" },
      { name: "Braking Resistor Sizer",   route: "/braking-resistor", desc: "Stop the load without blowing the drive — ohm rating · watt capacity · duty cycle" },
    ]
  },
  {
    key: "robotics",
    title: "ROBOTICS & MOTION",
    fullTitle: "Robotics & Motion Control",
    tools: [
      { name: "Robot Joint Torque",       route: "/robot-joint",           desc: "Gravity + acceleration — static & dynamic joint torque, gear ratio, reflected inertia at motor" },
      { name: "Trapezoidal Motion Profile",route: "/motion-profile",        desc: "Peak velocity · acceleration · jerk · cycle time — trapezoidal and S-curve ready" },
      { name: "ISO 13855 Safety Distance", route: "/robot-safety-distance", desc: "Minimum safety device placement for light curtains, scanners, and mats — ISO 13855:2010" },
      { name: "Cobot PFL Checker",         route: "/cobot-pfl",             desc: "ISO/TS 15066 power & force limiting — transient and quasi-static contact vs. biomechanical limits by body region" },
    ]
  },
  {
    key: "electrical",
    title: "ELECTRICAL & POWER",
    fullTitle: "Electrical & Power Systems",
    tools: [
      { name: "Power Factor Correction",    route: "/power-factor",  desc: "Capacitor bank sizing · eliminate utility PF penalty · IEEE 1036 — kVAR to target PF" },
      { name: "Harmonic THD — IEEE 519",    route: "/harmonic-thd",  desc: "VFD drive harmonic current distortion · TDD compliance · reactor and multi-pulse mitigation" },
      { name: "Panel / Enclosure Heat",     route: "/panel-heat",    desc: "Drive heat load · NEMA 12 enclosure ΔT rise · fan or AC unit sizing — Hoffman method" },
    ]
  },
  {
    key: "process",
    title: "PROCESS & SAFETY",
    fullTitle: "Process Control & Functional Safety",
    twoCol: true,
    tools: [
      { name: "PID Loop Tuning",          route: "/pid-tuning",           desc: "FOPDT step-test → Z-N · Cohen-Coon · IMC · SIMC · DCS/PLC parameter translation" },
      { name: "Control Valve Cv",         route: "/control-valve-cv",     desc: "ANSI/ISA 75.01 liquid, gas & steam · choked flow detection · standard Cv selection" },
      { name: "SIL / PFD Calculator",     route: "/sil-pfd",              desc: "ISA-61511 PFDavg per channel · 1oo1/1oo2/2oo3 voting · RRF · architectural constraints" },
      { name: "LOPA Analysis",            route: "/lopa",                 desc: "ISA-61511 §9 initiating event frequency × IPL credits → required SIF PFD & SIL" },
      { name: "Alarm Rationalization",    route: "/alarm-rationalization", desc: "ISA-18.2 nuisance alarm review · consequence + frequency · rationalization matrix" },
      { name: "PSV / Relief Valve",       route: "/psv-sizing",           desc: "API 520/521 — required orifice area · gas, vapor & liquid · D–T designation" },
      { name: "PSM Applicability",        route: "/psm-applicability",    desc: "29 CFR 1910.119 highly hazardous chemicals — PSM threshold quantity screening" },
      { name: "Haz. Area Classification", route: "/haz-area-class",       desc: "NEC 500/505 · IEC 60079-10 — Division or Zone classification guide" },
      { name: "SFF / HFT — IEC 61508",   route: "/sff-hft",              desc: "Safe Failure Fraction · hardware fault tolerance · Route 1H / 2H determination" },
      { name: "API 521 Flare Load",       route: "/api521-flare",         desc: "Relief load scenarios · API 521 §5 fire case · total flare header flow" },
      { name: "ISA-106 Proc. Automation", route: "/isa106-proc-auto",     desc: "Procedural automation lifecycle · phases · modes · ISA-106 structure guide" },
      { name: "IEC 60079-14 Ex Install",  route: "/iec60079-14-install",  desc: "Inspection levels · Group IIA/IIB/IIC · Zone 0/1/2 Ex installation checklist" },
      { name: "EPA RMP / 40 CFR 68",     route: "/epa-rmp-screening",    desc: "Program 1/2/3 threshold screening · worst-case & alternative release scenarios" },
    ]
  },
];

export function Layout({ children }: { children: ReactNode }) {
  const hosted = useJacobHost();
  if (!hosted) return <LegacyLayout>{children}</LegacyLayout>;
  return <div><JacobToolNavigation label="Automation"><LegacyLayout>{null}</LegacyLayout></JacobToolNavigation>
    <div className="p-4 md:p-6">{children}</div></div>;
}

function LegacyLayout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [dropdownLeft, setDropdownLeft] = useState(0);
  const [dropdownTop, setDropdownTop] = useState(104);
  const navRef = useRef<HTMLElement>(null);
  const seo = getRouteSeo(location);

  useEffect(() => {
    document.documentElement.classList.add("dark");
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setActiveCategory(null);
  }, [location]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveCategory(null);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggleCategory = (key: string, e: React.MouseEvent<HTMLButtonElement>) => {
    if (activeCategory === key) { setActiveCategory(null); return; }
    const rect = e.currentTarget.getBoundingClientRect();
    const cat = categories.find(c => c.key === key);
    const isWide = cat?.twoCol ?? false;
    const w = isWide ? 568 : 296;
    const left = Math.min(rect.left, window.innerWidth - w - 8);
    setDropdownLeft(Math.max(8, left));
    const navBottom = navRef.current?.getBoundingClientRect().bottom;
    setDropdownTop((navBottom ?? rect.bottom) + 6);
    setActiveCategory(key);
  };

  const isToolActive = (route: string) => location === route;
  const isCatActive = (cat: NavCategory) => cat.tools.some(t => t.route === location);

  return (
    <div className="min-h-[100dvh] flex flex-col w-full bg-background text-foreground font-sans">
      <SiteMeta
        title={seo.title}
        description={seo.description}
        keywords={seo.keywords}
        path={location}
        jsonLd={seo.jsonLd}
      />

      <header
        ref={navRef}
        className="border-b border-border bg-background/95 sticky top-0 z-50 backdrop-blur-md print:hidden"
      >
        {/* ── Row 1: Brand + utility ─────────────────────────────────────── */}
        <div className="w-full px-4 sm:px-6">
          <div className="flex items-center justify-between h-16">

            {/* Logo */}
            <Link
              href="/"
              className="flex items-center gap-2 shrink-0 hover:opacity-85 transition-opacity"
            >
              <div className="flex items-center gap-0.5">
                <span className="font-mono font-black text-xl tracking-tighter text-white">AUTO</span>
                <Zap className="w-4 h-4 shrink-0" style={{ color: "#00E5FF" }} />
                <span className="font-mono font-black text-xl tracking-tighter" style={{ color: "#00E5FF" }}>SPEC</span>
              </div>
              <div className="hidden lg:block text-left leading-none ml-1">
                <div className="text-[8px] font-mono font-bold uppercase tracking-[0.18em] text-white/50">
                  Automation Engineering
                </div>
                <div className="text-[8px] font-mono font-semibold uppercase tracking-[0.12em]" style={{ color: "#00E5FF", opacity: 0.7 }}>
                  Guardian Posse™
                </div>
              </div>
            </Link>

            {/* Live badge */}
            <span
              className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-mono font-bold uppercase tracking-widest ml-3 shrink-0"
              style={{ borderColor: "rgba(0,229,255,0.35)", background: "rgba(0,229,255,0.08)", color: "#00E5FF" }}
            >
              <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: "#00E5FF" }} />
              ISA · IEC · NEMA · API · OSHA
            </span>

            {/* Right-side utility */}
            <div className="flex items-center gap-1.5">
              <a
                href="https://guardianposse.com"
                className="hidden lg:flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground border border-border/40 hover:border-border rounded px-2 py-1 transition-all shrink-0 whitespace-nowrap"
                title="Guardian Posse Hub"
              >
                ↑ Guardian Posse™
              </a>
              <a
                href="/kojie-tools/"
                className="hidden lg:flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground border border-border/40 hover:border-border rounded px-2 py-1 transition-all shrink-0 whitespace-nowrap"
              >
                267+ Calculators ↗
              </a>
              <Link
                href="/pro"
                className="hidden sm:flex items-center gap-1 text-[10px] font-mono font-bold tracking-wider rounded px-2.5 py-1 transition-all shrink-0 whitespace-nowrap border"
                style={{ color: "#00E5FF", borderColor: "rgba(0,229,255,0.35)", background: "rgba(0,229,255,0.08)" }}
              >
                PRO
              </Link>
              {/* Mobile menu toggle */}
              <button
                className="md:hidden p-2 -mr-1 text-foreground z-50 shrink-0"
                onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                aria-label="Toggle menu"
              >
                <div className="w-5 flex flex-col gap-1.5">
                  <span className={`h-0.5 w-full bg-current transition-transform ${mobileMenuOpen ? "rotate-45 translate-y-2" : ""}`} />
                  <span className={`h-0.5 w-full bg-current transition-opacity ${mobileMenuOpen ? "opacity-0" : ""}`} />
                  <span className={`h-0.5 w-full bg-current transition-transform ${mobileMenuOpen ? "-rotate-45 -translate-y-2" : ""}`} />
                </div>
              </button>
            </div>
          </div>
        </div>

        {/* ── Row 2: Category tabs ───────────────────────────────────────── */}
        <div className="hidden md:flex flex-wrap items-center gap-0.5 px-4 sm:px-6 pb-2 -mt-0.5">
          {categories.map(cat => {
            const isOpen = activeCategory === cat.key;
            const active = isCatActive(cat);
            return (
              <div key={cat.key} className="relative">
                <button
                  onClick={(e) => toggleCategory(cat.key, e)}
                  className={`flex items-center gap-0.5 px-2 py-1.5 text-[10.5px] font-mono font-bold tracking-tight rounded-md transition-all duration-150 whitespace-nowrap ${
                    isOpen || active
                      ? "text-primary bg-primary/10"
                      : "text-muted-foreground/70 hover:text-foreground hover:bg-white/5"
                  }`}
                >
                  {cat.title}
                  {cat.isNew && (
                    <span
                      className="text-[7px] font-bold tracking-wide px-1 py-0.5 rounded ml-0.5"
                      style={{ color: "#00E5FF", background: "rgba(0,229,255,0.12)", border: "1px solid rgba(0,229,255,0.25)" }}
                    >
                      NEW
                    </span>
                  )}
                  <ChevronDown className={`w-2.5 h-2.5 transition-transform duration-200 shrink-0 ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {/* Dropdown panel */}
                {isOpen && (
                  <div
                    className={`fixed rounded-xl border border-border bg-card/98 backdrop-blur-xl shadow-2xl z-[200] ${
                      cat.twoCol ? "w-[560px]" : "w-[292px]"
                    }`}
                    style={{ top: `${dropdownTop}px`, left: `${dropdownLeft}px` }}
                  >
                    <div className="px-3 pt-3 pb-1">
                      {/* Panel header */}
                      <p
                        className="text-[10px] font-mono uppercase tracking-widest px-2 pb-2 border-b mb-2"
                        style={{ color: "rgba(0,229,255,0.6)", borderColor: "rgba(0,229,255,0.18)" }}
                      >
                        {cat.fullTitle} · {cat.tools.length} tools
                      </p>

                      {/* Tools grid */}
                      <div className={`${cat.twoCol ? "grid grid-cols-2 gap-x-1.5" : ""} max-h-[70vh] overflow-y-auto`}>
                        {cat.tools.map(tool => (
                          <Link
                            key={tool.route}
                            href={tool.route}
                            className={`block w-full text-left px-2 py-1.5 rounded-lg transition-all mb-0.5 border ${
                              isToolActive(tool.route)
                                ? "border-[rgba(0,229,255,0.28)] text-primary"
                                : "border-transparent hover:border-[rgba(0,229,255,0.15)]"
                            }`}
                            style={
                              isToolActive(tool.route)
                                ? { background: "rgba(0,229,255,0.08)" }
                                : undefined
                            }
                            onMouseEnter={e => {
                              if (!isToolActive(tool.route)) {
                                (e.currentTarget as HTMLElement).style.background = "rgba(0,229,255,0.05)";
                              }
                            }}
                            onMouseLeave={e => {
                              if (!isToolActive(tool.route)) {
                                (e.currentTarget as HTMLElement).style.background = "";
                              }
                            }}
                          >
                            <div
                              className="text-[11px] font-semibold leading-tight"
                              style={{ color: isToolActive(tool.route) ? "#00E5FF" : "white" }}
                            >
                              {tool.name}
                            </div>
                            <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{tool.desc}</div>
                          </Link>
                        ))}
                      </div>
                    </div>

                    {/* Panel footer */}
                    <div className="border-t border-border px-3 py-2">
                      <Link
                        href="/"
                        className="flex items-center justify-between w-full px-3 py-1.5 rounded-lg transition-all text-[11px] font-mono font-bold uppercase tracking-wider"
                        style={{ color: "#00E5FF", background: "rgba(0,229,255,0.06)", border: "1px solid rgba(0,229,255,0.18)" }}
                      >
                        <span>All AutoSpec Tools — Full Suite</span>
                        <span className="opacity-60">→</span>
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </header>

      {/* ── Mobile menu ─────────────────────────────────────────────────── */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 top-0 pt-[104px] bg-background z-40 overflow-y-auto border-t border-border p-4 md:hidden">
          <div className="flex flex-col gap-5 pb-20">
            {categories.map(cat => (
              <div key={cat.key} className="space-y-2">
                <h3
                  className="font-mono text-[10px] font-bold flex items-center justify-between border-b pb-1 uppercase tracking-widest"
                  style={{ color: "#00E5FF", borderColor: "rgba(0,229,255,0.2)" }}
                >
                  <span className="flex items-center gap-1.5">
                    {cat.title}
                    {cat.isNew && (
                      <span
                        className="text-[7px] font-bold tracking-wide px-1 py-0.5 rounded"
                        style={{ background: "rgba(0,229,255,0.12)", border: "1px solid rgba(0,229,255,0.25)" }}
                      >
                        NEW
                      </span>
                    )}
                  </span>
                  <span
                    className="text-[10px] px-1.5 rounded"
                    style={{ color: "#00E5FF", background: "rgba(0,229,255,0.1)" }}
                  >
                    {cat.tools.length}
                  </span>
                </h3>
                <div className="flex flex-col gap-0.5">
                  {cat.tools.map(tool => (
                    <Link
                      key={tool.route}
                      href={tool.route}
                      className={`block py-2 px-3 text-xs font-mono rounded border-l-2 transition-colors ${
                        location === tool.route
                          ? "text-primary bg-primary/5"
                          : "border-transparent text-muted-foreground hover:bg-white/5"
                      }`}
                      style={location === tool.route ? { borderColor: "#00E5FF" } : {}}
                    >
                      {tool.name}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <VerificationBar />

      <main className="flex-1 container mx-auto px-4 py-8">
        {children}
      </main>

      <PcmReceiptChip />

      <footer className="border-t border-border py-6 mt-12 bg-card/30">
        <div className="container mx-auto px-4 text-xs font-mono text-muted-foreground flex flex-col sm:flex-row justify-between items-center gap-3">
          <div
            className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 normal-case"
            style={{ border: "1px solid rgba(0,229,255,0.28)", background: "rgba(0,229,255,0.06)" }}
          >
            <ShieldCheck className="w-4 h-4 shrink-0" style={{ color: "#00E5FF" }} />
            <div className="leading-tight text-left">
              <div className="text-[11px] font-bold tracking-wider text-foreground">VOSB</div>
              <div className="text-[9px] tracking-wide text-muted-foreground">Veteran-Owned Small Business</div>
            </div>
          </div>
          <p>AUTO⚡SPEC v2.1.0 // NO BLACK BOXES · PHYSICS-FIRST CALCULATIONS</p>
          <div className="flex flex-wrap items-center gap-3 justify-center">
            <a href="/kojie-tools/" className="hover:text-foreground transition-colors">KOJIE.WORKS ↗</a>
            <span className="opacity-30">·</span>
            <a href="/guardian-qs/" className="hover:text-foreground transition-colors">GUARDIAN QS ↗</a>
            <span className="opacity-30">·</span>
            <Link href="/pro" className="hover:text-foreground transition-colors" style={{ color: "#00E5FF" }}>AUTOSPEC PRO</Link>
            <span className="opacity-30">·</span>
            <Link href="/legal" className="hover:text-foreground transition-colors">LEGAL / STANDARDS</Link>
            <span className="opacity-30">·</span>
            <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">GPCYBERSECURITY.COM ↗</a>
            <span className="opacity-30">·</span>
            <span>VERIFIED AI · GUARDIAN POSSE, LLC</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
