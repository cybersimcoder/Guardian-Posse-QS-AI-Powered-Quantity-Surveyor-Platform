import { useLocation } from "wouter";
import { useState, useRef, useEffect } from "react";
import { Menu, X, Zap, ChevronDown, Calculator } from "lucide-react";
import { PLATFORM_URL } from "@/lib/platform";

const BASE = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

const TOOL_LINKS = [
  { label: "DCGL Calculator",     path: "/dcgl-calculator",      desc: "Pass/fail vs DCGL_W"              },
  { label: "WRS Calculator",      path: "/wrs-calculator",       desc: "Class 1 survey unit clearance"    },
  { label: "N_min Calculator",    path: "/sample-size-calculator",desc: "MARSSIM sample size"              },
  { label: "Sign Test",           path: "/sign-test-calculator", desc: "Exact binomial clearance test"    },
  { label: "Waste Classification",path: "/waste-classification", desc: "10 CFR 61.55 summing fractions"  },
  { label: "Radioactive Storage",  path: "/decay-storage",        desc: "Optimise disposal timing & cost" },
  { label: "Smear Converter",     path: "/smear-converter",      desc: "dpm/100cm² → Ci/m³"              },
  { label: "Volume Estimator",    path: "/volume-estimator",     desc: "D&D waste volume & containers"   },
  { label: "Shielding Calc",      path: "/shielding-calculator", desc: "Gamma shielding thickness (HVL)"  },
  { label: "ALARA Estimator",     path: "/alara-calculator",     desc: "Annual dose & 10 CFR 20 limits"   },
  { label: "Scan Grid Planner",   path: "/scan-planner",         desc: "MARSSIM scan spacing & coverage"  },
  { label: "Hot Spot Evaluator",  path: "/hotspot-evaluator",    desc: "MARSSIM §8.5 area-weighted clear" },
  { label: "Sum of Fractions",    path: "/sum-of-fractions",     desc: "Multi-isotope MARSSIM clearance"  },
  { label: "DAC Calculator",      path: "/dac-calculator",       desc: "Derived Air Concentration limits"  },
  { label: "Data Normalizer",     path: "/data-normalizer",      desc: "Any lab CSV → dpm/100cm² + DCGL" },
  { label: "Decon Method Selector", path: "/decon-method-selector", desc: "Required DF → recommended method" },
  { label: "Timeline Estimator",  path: "/timeline-estimator",   desc: "Phase-by-phase D&D schedule"      },
  { label: "PUE Calculator",      path: "/pue-calculator",        desc: "Data center power usage effectiveness" },
  { label: "Cooling Load Calc",   path: "/dc-cooling-calculator", desc: "BTU/hr + tons + CRAC sizing"      },
  { label: "UPS Runtime Calc",    path: "/ups-runtime-calculator",desc: "Battery Ah + kW → runtime (min)"  },
  { label: "Generator Sizing",    path: "/generator-sizing-calculator", desc: "kVA + surge + fuel runtime"    },
  { label: "Rack Capacity Planner", path: "/rack-capacity-planner",   desc: "U space + power + weight limits" },
  { label: "DC TCO Calculator",   path: "/data-center-tco",          desc: "5-yr cost per kW of IT load"     },
  { label: "Wire Sizing (NEC)",   path: "/wire-sizing-calculator",   desc: "AWG + derating from NEC 310"     },
  { label: "Voltage Drop",        path: "/voltage-drop-calculator",  desc: "V drop + NEC 3%/5% check"        },
  { label: "Labor Rate Burden",   path: "/labor-rate-calculator",    desc: "Base wage → burdened → billing"  },
  { label: "Radiation Shielding", path: "/radiation-shielding-calculator", desc: "HVL/TVL — Pb, concrete, steel, water" },
  { label: "MDA Calculator",      path: "/mda-calculator",           desc: "Min. Detectable Activity (Currie)" },
  { label: "4–20mA Loop Budget",  path: "/loop-power-budget",        desc: "Compliance V + max cable distance" },
  { label: "Conduit Fill (NEC)",  path: "/conduit-fill-calculator",  desc: "Chapter 9 Table 4/5 — EMT/RMC/PVC" },
  { label: "RTD Calculator",      path: "/rtd-calculator",           desc: "PT100/PT1000 Callendar-Van Dusen"   },
  { label: "Loop Scaling",        path: "/loop-scaling-calculator",  desc: "mA ↔ engineering units conversion"  },
  { label: "Decay Calculator",    path: "/radioactive-decay-calculator", desc: "A(t) = A₀·e^(−λt) · 24 isotopes" },
  { label: "Radiation Units",     path: "/radiation-unit-converter", desc: "mrem ↔ µSv ↔ R · Bq ↔ dpm ↔ pCi" },
  { label: "EVM Calculator",           path: "/evm-calculator",            desc: "SPI · CPI · EAC · ETC · VAC · TCPI" },
  { label: "Thermocouple Calculator",  path: "/thermocouple-calculator",   desc: "Type K · J · E · T · N · S · R · B — mV ↔ °C/°F/K" },
  { label: "Arc Flash Calculator",     path: "/arc-flash-calculator",      desc: "NFPA 70E · PPE Category · Incident Energy cal/cm²" },
  { label: "DP Flow Calculator",       path: "/dp-flow-calculator",        desc: "ΔP → Flow · 4-20mA → Flow · ISO 5167 Orifice" },
  { label: "Fault Current Calc",       path: "/fault-current-calculator",  desc: "Available kA · Transformer %Z · NEC 110.9" },
  { label: "Specific Activity",        path: "/specific-activity-calculator", desc: "Ci/g · Bq/g · TBq/kg — Any Radionuclide" },
  { label: "S-Curve Generator",        path: "/s-curve-generator",         desc: "Planned vs Actual · Cumulative Progress · SPI/CPI" },
];

const TOP_LINKS = [
  { label: "Blog",             path: "/blog"             },
  { label: "MARSSIM Software", path: "/marssim-software" },
];

export default function Nav() {
  const [loc, setLoc] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [toolsOpen,  setToolsOpen]  = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const isToolActive = TOOL_LINKS.some(l => loc === l.path);
  const isActive = (path: string) => loc === path || loc.startsWith(path + "/");

  // Close dropdown on outside click
  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setToolsOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const navigate = (path: string) => {
    setLoc(path);
    setMobileOpen(false);
    setToolsOpen(false);
  };

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md">
      <div className="max-w-6xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">

          {/* Logo */}
          <button onClick={() => navigate("/")} className="flex items-center gap-2.5 group shrink-0">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center">
              <Zap className="w-4 h-4 text-primary" />
            </div>
            <div className="text-left">
              <span className="text-sm font-bold text-primary font-display tracking-wider">
                KOJIE<span className="text-foreground">.WORKS</span>
              </span>
              <div className="text-[9px] gold-text font-bold tracking-widest uppercase leading-none">Nuclear Tools</div>
            </div>
          </button>

          {/* Desktop links */}
          <div className="hidden md:flex items-center gap-1">

            {/* Free Tools dropdown */}
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setToolsOpen(o => !o)}
                className={`flex items-center gap-1.5 px-3 py-2 text-sm rounded-lg transition-all duration-200 ${
                  isToolActive || toolsOpen
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-card"
                }`}
              >
                <Calculator className="w-3.5 h-3.5" />
                Free Tools
                <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${toolsOpen ? "rotate-180" : ""}`} />
              </button>

              {toolsOpen && (
                <div className="absolute left-0 top-full mt-1.5 w-72 rounded-2xl border border-border bg-card/98 backdrop-blur-xl shadow-2xl overflow-hidden z-50">
                  <div className="px-3 pt-3 pb-1 max-h-[70vh] overflow-y-auto">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest px-2 mb-2">
                      {TOOL_LINKS.length} Free Tools
                    </p>
                    {TOOL_LINKS.map(l => (
                      <button
                        key={l.path}
                        onClick={() => navigate(l.path)}
                        className={`w-full text-left px-3 py-2.5 rounded-xl transition-all mb-0.5 group/item ${
                          isActive(l.path)
                            ? "bg-primary/15 text-primary"
                            : "text-foreground hover:bg-muted/60"
                        }`}
                      >
                        <div className="text-sm font-medium leading-tight">{l.label}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5">{l.desc}</div>
                      </button>
                    ))}
                  </div>
                  <div className="border-t border-border px-3 py-2.5">
                    <a href={PLATFORM_URL}
                      className="flex items-center justify-between w-full px-3 py-2 rounded-xl bg-primary/10 text-primary hover:bg-primary/20 transition-all text-xs font-bold">
                      Full Kojie.works Platform
                      <span className="text-[10px] opacity-70">→ guardian-qs</span>
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Blog & MARSSIM */}
            {TOP_LINKS.map(l => (
              <button
                key={l.path}
                onClick={() => navigate(l.path)}
                className={`px-3 py-2 text-sm rounded-lg transition-all duration-200 ${
                  isActive(l.path)
                    ? "text-primary bg-primary/10"
                    : "text-muted-foreground hover:text-foreground hover:bg-card"
                }`}
              >
                {l.label}
              </button>
            ))}

            <a
              href={PLATFORM_URL}
              className="ml-2 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity"
            >
              Try Kojie →
            </a>
          </div>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileOpen(o => !o)}
            className="md:hidden p-2 text-muted-foreground hover:text-foreground"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="md:hidden py-3 border-t border-border space-y-0.5">
            <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-widest px-3 pt-1 pb-2">Free Tools</p>
            {TOOL_LINKS.map(l => (
              <button
                key={l.path}
                onClick={() => navigate(l.path)}
                className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-all ${
                  isActive(l.path) ? "text-primary bg-primary/10" : "text-muted-foreground"
                }`}
              >
                {l.label}
              </button>
            ))}
            <div className="border-t border-border pt-2 mt-2 space-y-0.5">
              {TOP_LINKS.map(l => (
                <button
                  key={l.path}
                  onClick={() => navigate(l.path)}
                  className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-all ${
                    isActive(l.path) ? "text-primary bg-primary/10" : "text-muted-foreground"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <a
              href={PLATFORM_URL}
              className="block w-full text-center mt-2 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
            >
              Try Kojie →
            </a>
          </div>
        )}
      </div>
    </nav>
  );
}
