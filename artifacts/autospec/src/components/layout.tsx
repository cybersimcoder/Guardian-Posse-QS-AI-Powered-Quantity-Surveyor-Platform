import { ReactNode, useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import { ShieldCheck } from "lucide-react";
import { VerificationBar } from "@/components/VerificationBar";
import { PcmReceiptChip } from "@/components/PcmReceiptChip";
import SiteMeta from "@/components/SiteMeta";
import { getRouteSeo } from "@/lib/routeSeo";

type NavCategory = { title: string; isNew?: boolean; tools: { name: string; route: string }[] };

const categories: NavCategory[] = [
  {
    title: "WATER & DESALINATION",
    isNew: true,
    tools: [
      { name: "Data-Center WUE & Compliance Reporter", route: "/wue" },
      { name: "RO Desalination Plant Sizer", route: "/ro-desal" }
    ]
  },
  {
    title: "MOTION & DRIVES",
    tools: [
      { name: "VFD / Drive Sizer", route: "/vfd-sizer" },
      { name: "Soft-Starter vs. VFD", route: "/starter-selector" },
      { name: "Accel / Decel Time", route: "/accel-time" }
    ]
  },
  {
    title: "MECHANICAL LOADS",
    tools: [
      { name: "Motor & Load Calc", route: "/motor-load" },
      { name: "Inertia / Servo", route: "/inertia" },
      { name: "Braking Resistor", route: "/braking-resistor" }
    ]
  },
  {
    title: "ROBOTICS & MOTION",
    tools: [
      { name: "Robot Joint Torque",     route: "/robot-joint" },
      { name: "Motion Profile",         route: "/motion-profile" },
      { name: "ISO 13855 Safety Dist.", route: "/robot-safety-distance" },
      { name: "Cobot PFL Checker",      route: "/cobot-pfl" }
    ]
  },
  {
    title: "ELECTRICAL & POWER",
    tools: [
      { name: "Power Factor", route: "/power-factor" },
      { name: "Harmonic THD / IEEE 519", route: "/harmonic-thd" },
      { name: "Panel Heat Dissipation", route: "/panel-heat" }
    ]
  },
  {
    title: "PROCESS & SAFETY",
    tools: [
      { name: "PID Loop Tuning",            route: "/pid-tuning" },
      { name: "Control Valve Cv",           route: "/control-valve-cv" },
      { name: "SIL / PFD Calculator",       route: "/sil-pfd" },
      { name: "LOPA",                       route: "/lopa" },
      { name: "Alarm Rationalization",      route: "/alarm-rationalization" },
      { name: "PSV / Relief Valve",         route: "/psv-sizing" },
      { name: "PSM Applicability",          route: "/psm-applicability" },
      { name: "Haz. Area Classification",   route: "/haz-area-class" },
      { name: "SFF / HFT (IEC 61508)",      route: "/sff-hft" },
      { name: "API 521 Flare Load",         route: "/api521-flare" },
      { name: "ISA-106 Proc. Automation",   route: "/isa106-proc-auto" },
      { name: "IEC 60079-14 Ex Install",    route: "/iec60079-14-install" },
      { name: "EPA RMP / 40 CFR 68",        route: "/epa-rmp-screening" }
    ]
  }
];

export function Layout({ children }: { children: ReactNode }) {
  const [location] = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const seo = getRouteSeo(location);

  useEffect(() => {
    document.documentElement.classList.add('dark');
  }, []);

  // Close mobile menu on route change
  useEffect(() => {
    setMobileMenuOpen(false);
  }, [location]);

  return (
    <div className="min-h-[100dvh] flex flex-col w-full bg-background text-foreground font-sans">
      <SiteMeta
        title={seo.title}
        description={seo.description}
        keywords={seo.keywords}
        path={location}
        jsonLd={seo.jsonLd}
      />
      <header className="border-b border-border bg-card/50 sticky top-0 z-50 backdrop-blur-sm">
        <div className="container mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-4 z-50 min-w-0">
            <Link href="/" className="font-mono font-bold text-xl tracking-tighter flex items-center gap-2 text-primary hover:text-primary/80 transition-colors shrink-0">
              <span className="text-foreground whitespace-nowrap">AUTO</span><span className="whitespace-nowrap">SPEC</span><span className="text-muted-foreground text-sm font-normal ml-2 tracking-normal hidden lg:inline whitespace-nowrap">// <span className="text-foreground font-semibold">Guardian Posse™</span></span>
            </Link>
            <a
              href="https://guardianposse.com"
              className="hidden lg:flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground border border-border/40 hover:border-border rounded px-2 py-1 transition-all shrink-0 whitespace-nowrap"
              title="Guardian Posse Hub"
            >
              <span>↑ Guardian Posse™</span>
            </a>
            <a
              href="/kojie-tools/blog"
              className="hidden lg:flex items-center gap-1 text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground border border-border/40 hover:border-border rounded px-2 py-1 transition-all shrink-0 whitespace-nowrap"
            >
              <span>KNOWLEDGE BASE</span>
            </a>
            <Link
              href="/pro"
              className="hidden sm:flex items-center gap-1 text-[10px] font-mono font-bold tracking-wider text-primary border border-primary/40 hover:border-primary/70 bg-primary/10 hover:bg-primary/15 rounded px-2 py-1 transition-all shrink-0 whitespace-nowrap"
            >
              <span>PRO</span>
            </Link>
          </div>

          <button 
            className="md:hidden p-2 -mr-2 text-foreground z-50 shrink-0"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-label="Toggle menu"
          >
            <div className="w-6 flex flex-col gap-1.5">
              <span className={`h-0.5 w-full bg-current transition-transform ${mobileMenuOpen ? 'rotate-45 translate-y-2' : ''}`} />
              <span className={`h-0.5 w-full bg-current transition-opacity ${mobileMenuOpen ? 'opacity-0' : ''}`} />
              <span className={`h-0.5 w-full bg-current transition-transform ${mobileMenuOpen ? '-rotate-45 -translate-y-2' : ''}`} />
            </div>
          </button>
        </div>

        {/* Category tabs — own full-width row so they wrap onto a second
            line instead of squeezing/wrapping text inside the h-14 brand
            row (that per-word wrapping was the "menus jumping around" bug). */}
        <div className="hidden md:flex flex-wrap items-center gap-x-5 gap-y-1 container mx-auto px-4 pb-2 -mt-1">
          {categories.map((cat) => {
            const isActive = cat.tools.some(t => t.route === location);
            return (
              <div key={cat.title} className="relative group shrink-0">
                <button className={`font-mono text-[11px] font-bold tracking-wider py-2 cursor-default transition-colors inline-flex items-center gap-1.5 whitespace-nowrap ${isActive ? 'text-primary' : 'text-muted-foreground/70 group-hover:text-foreground'}`}>
                  {cat.title}
                  {cat.isNew && <span className="text-[8px] font-bold tracking-wide bg-primary/15 text-primary px-1 py-0.5 rounded whitespace-nowrap">NEW</span>}
                </button>
                {isActive && <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-primary/60 rounded-full" />}
                <div className="absolute top-full left-0 w-56 pt-1.5 opacity-0 translate-y-[-6px] invisible group-hover:opacity-100 group-hover:translate-y-0 group-hover:visible transition-all duration-150 z-50">
                  <ul className="flex flex-col p-1.5 bg-card border border-border/80 shadow-xl shadow-black/30 rounded-lg overflow-hidden">
                    {cat.tools.map((tool) => (
                      <li key={tool.route}>
                        <Link
                          href={tool.route}
                          className={`block px-3 py-2 text-xs font-mono rounded-md transition-colors whitespace-nowrap ${location === tool.route ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
                        >
                          {tool.name}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            );
          })}
        </div>
      </header>

      {/* Mobile Menu Overlay */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 top-14 bg-background z-40 overflow-y-auto border-t border-border p-4 md:hidden">
          <div className="flex flex-col gap-6 pb-20">
            {categories.map((cat) => (
              <div key={cat.title} className="space-y-3">
                <h3 className="font-mono text-xs font-bold text-foreground flex items-center justify-between border-b border-border pb-1">
                  <span className="flex items-center gap-1.5">
                    {cat.title}
                    {cat.isNew && <span className="text-[8px] font-bold tracking-wide bg-primary/15 text-primary px-1 py-0.5 rounded">NEW</span>}
                  </span>
                  <span className="text-primary bg-primary/10 px-1.5 rounded">{cat.tools.length}</span>
                </h3>
                <div className="flex flex-col gap-1">
                  {cat.tools.map((tool) => (
                    <Link 
                      key={tool.route} 
                      href={tool.route} 
                      className={`block py-2 px-3 text-sm font-mono rounded border-l-2 ${location === tool.route ? 'border-primary text-primary bg-primary/5' : 'border-transparent text-muted-foreground hover:bg-accent'}`}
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
          <div className="inline-flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-1.5 normal-case">
            <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
            <div className="leading-tight text-left">
              <div className="text-[11px] font-bold tracking-wider text-foreground">SDVOSB</div>
              <div className="text-[9px] tracking-wide text-muted-foreground">Service-Disabled Veteran-Owned Small Business</div>
            </div>
          </div>
          <p>AUTOSPEC v2.0.0 // NO BLACK BOXES · PHYSICS-FIRST CALCULATIONS</p>
          <div className="flex items-center gap-3">
            <a href="/kojie-tools/" className="hover:text-foreground transition-colors">KOJIE.WORKS ↗</a>
            <span className="opacity-30">·</span>
            <a href="/guardian-qs/" className="hover:text-foreground transition-colors">GUARDIAN QS ↗</a>
            <span className="opacity-30">·</span>
            <Link href="/pro" className="text-primary hover:text-primary/80 transition-colors">AUTOSPEC PRO</Link>
            <span className="opacity-30">·</span>
            <Link href="/legal" className="hover:text-foreground transition-colors">LEGAL / STANDARDS</Link>
            <span className="opacity-30">·</span>
            <a href="https://gpcybersecurity.com" target="_blank" rel="noopener noreferrer" className="hover:text-foreground transition-colors">GPCYBERSECURITY.COM ↗</a>
            <span className="opacity-30">·</span>
            <span>VERIFIED AI SYSTEMS · GUARDIAN POSSE, LLC</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
