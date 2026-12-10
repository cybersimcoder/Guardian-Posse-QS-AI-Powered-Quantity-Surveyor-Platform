import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useTranslation } from "react-i18next";

// FAQ — text kept verbatim in sync with the FAQPage JSON-LD in index.html.
const FAQ_ITEMS: { q: string; a: string }[] = [
  {
    q: "How do I size a VFD for a motor?",
    a: "Match the VFD current rating to the motor full-load amps (FLA), then apply derating for altitude above 3,300 ft and ambient temperature above 104°F per NEMA MG-1. AutoSpec's VFD Sizer automatically computes adjusted drive current and kVA requirements.",
  },
  {
    q: "What is IEEE 519-2022 and what are the TDD limits for VFD harmonics?",
    a: "IEEE 519-2022 limits Total Demand Distortion (TDD) at the Point of Common Coupling (PCC). Limits range from 5% (ISC/IL less than 20) to 20% (ISC/IL greater than 1000). A standard 6-pulse VFD without a line reactor produces approximately 80% ITHD. Adding a 3 to 5 percent AC line reactor reduces this to 30 to 40 percent. A 12-pulse drive achieves approximately 12 percent ITHD.",
  },
  {
    q: "How do I calculate motor acceleration time?",
    a: "Use the NEMA MG-1 formula: t equals WK-squared times delta-N, divided by 308 times T-average. WK-squared is total moment of inertia in lb-ft-squared, delta-N is the speed change in RPM, and T-average is the average accelerating torque in lb-ft. For VFD applications, T-average equals motor rated torque. The result is acceleration time in seconds.",
  },
  {
    q: "How much heat does a VFD dissipate in an enclosure?",
    a: "A typical VFD is 97 to 98 percent efficient at full load. A 25 HP drive dissipates approximately 560 watts as heat. For NEMA 12 enclosures with natural convection, the enclosure provides roughly 5.5 watts per square meter per degree Celsius temperature differential. If the required surface area exceeds the enclosure size, an AC cooling unit is required.",
  },
  {
    q: "What inertia ratio is acceptable for servo motor sizing?",
    a: "The inertia ratio is the reflected load WK-squared divided by motor WK-squared. Values below 3:1 are well matched. Ratios from 3:1 to 5:1 require engineering review of the servo amplifier response. Above 5:1, consider a larger motor, a gearbox to reduce reflected inertia, or a dedicated servo application engineer review.",
  },
  {
    q: "How do I size a braking resistor for a VFD?",
    a: "The braking resistor ohmic value is determined by the DC bus voltage squared divided by the peak braking power. The wattage rating depends on the duty cycle: braking energy in joules divided by the cycle period. AutoSpec's braking resistor calculator computes both the minimum ohm value (to avoid drive overcurrent) and the continuous watt rating based on your deceleration profile.",
  },
];

const KOJIE_TOOLS_LINK = "/kojie-tools";
const GUARDIAN_LINK = "/guardian-qs";

const ALSO_ON_GUARDIAN: { label: string; desc: string; href: string }[] = [
  { label: "Nuclear D&D Project Management", desc: "MARSSIM surveys, DCGL compliance, license termination planning — project command center for sites running AutoSpec I&C near radioactive material", href: GUARDIAN_LINK },
  { label: "ALARA Dose Tracking & Stay Time", desc: "10 CFR 20.1201 occupational dose limits, dose projections per task, stay-time calculations — pairs with LOPA and SIL decisions for radiation work planning", href: GUARDIAN_LINK },
  { label: "Risk Register & Hazard Log", desc: "Structured risk register aligned with OSHA PSM (29 CFR 1910.119) and EPA RMP — capture residual risks from your AutoSpec LOPA and SIL analyses into a living project log", href: GUARDIAN_LINK },
  { label: "Regulatory AI Assistant", desc: "Ask any 10 CFR, MARSSIM, ISA-61511, IEC 62443, or OSHA question and get cited, tool-linked answers surfacing AutoSpec + Kojie Tools that apply to your compliance scenario", href: `${GUARDIAN_LINK}/reg-assist` },
];

const ALSO_ON_KOJIE = [
  { label: "Nuclear Decommissioning",    desc: "DCGL, WRS, ALARA, MDA, DAC, shielding, decay, survey unit design — full MARSSIM suite",     href: `${KOJIE_TOOLS_LINK}/dcgl-calculator` },
  { label: "Electrical & Power Systems", desc: "Arc flash (NFPA 70E / IEEE 1584), fault current, NEC wire & conduit, motor circuit (430), transformer sizing, power factor", href: `${KOJIE_TOOLS_LINK}/arc-flash-calculator` },
  { label: "Mechanical Engineering",     desc: "Gear ratios, bearing L10 life, hydraulic cylinder force, spring design, LMTD heat exchangers, fastener torque, flex coupling", href: `${KOJIE_TOOLS_LINK}/gear-drive-calculator` },
  { label: "Computer & Electronics",     desc: "IP subnetting, binary/hex/decimal, RAID capacity, RC time constant, op-amp gain, voltage divider, BJT bias", href: `${KOJIE_TOOLS_LINK}/subnet-calculator` },
  { label: "Civil & Structural",         desc: "Beam deflection, concrete mix (ACI 211), soil bearing, retaining wall, AISC steel section",  href: `${KOJIE_TOOLS_LINK}/beam-calculator` },
  { label: "Stranded Gas & Data Center", desc: "Wellhead MSCFD→MW, containerized GPU rack revenue, 5-topology gas generator fleet — Permian Basin and TX Mission Critical", href: `${KOJIE_TOOLS_LINK}/wellhead-gas-to-power` },
  { label: "EVM & Project Controls",     desc: "SPI, CPI, EAC, TCPI, float burn rate, S-curve, labor burden rate, schedule compression",    href: `${KOJIE_TOOLS_LINK}/evm-calculator` },
  { label: "Oil, Gas & Process",         desc: "Darcy-Weisbach ΔP, pump BHP, compressor power, ASME B31.3 pipe wall, gas expansion",        href: `${KOJIE_TOOLS_LINK}/pipeline-pressure-drop` },
];

export default function Home() {
  const categories: { title: string; isNew?: boolean; tools: { id: string; name: string; description: string; route: string }[] }[] = [
    {
      title: "WATER & DESALINATION",
      isNew: true,
      tools: [
        {
          id: "wue",
          name: "Data-Center WUE & Compliance Reporter",
          description: "Water Usage Effectiveness per ISO/IEC 30134-9 — site & source WUE, cooling-tower evaporation/blowdown balance, EU 2024/1364 reporting fields for data centers ≥ 500 kW",
          route: "/wue"
        },
        {
          id: "ro-desal",
          name: "RO Desalination Plant Sizer",
          description: "Seawater · brackish · reuse — osmotic pressure, ERD-aware specific energy (kWh/m³), 8040 element count & LCOW ($/m³) per FilmTec / Voutchkov",
          route: "/ro-desal"
        }
      ]
    },
    {
      title: "MOTION & DRIVES",
      tools: [
        {
          id: "vfd-sizer",
          name: "VFD / Drive Sizer",
          description: "Size a drive for any motor, any environment",
          route: "/vfd-sizer"
        },
        {
          id: "starter-selector",
          name: "Soft-Starter vs. VFD",
          description: "Which product fits: soft starter or full drive?",
          route: "/starter-selector"
        },
        {
          id: "accel-time",
          name: "Acceleration / Deceleration Time",
          description: "NEMA WK² ramp formula · VFD Hz/s setting · kinetic energy stored",
          route: "/accel-time"
        }
      ]
    },
    {
      title: "MECHANICAL LOADS",
      tools: [
        {
          id: "motor-load",
          name: "Motor & Load Calculator",
          description: "Torque and power for conveyors, fans, pumps, linear",
          route: "/motor-load"
        },
        {
          id: "inertia",
          name: "Moment of Inertia / Servo",
          description: "Check your servo match before you spec the motor",
          route: "/inertia"
        },
        {
          id: "braking-resistor",
          name: "Braking Resistor Sizer",
          description: "Stop the load fast — without blowing the drive",
          route: "/braking-resistor"
        }
      ]
    },
    {
      title: "ROBOTICS & MOTION",
      tools: [
        {
          id: "robot-joint",
          name: "Robot Joint Torque",
          description: "Gravity plus acceleration: what does that joint actually need?",
          route: "/robot-joint"
        },
        {
          id: "motion-profile",
          name: "Trapezoidal Motion Profile",
          description: "How long does the move take, really?",
          route: "/motion-profile"
        },
        {
          id: "robot-safety-distance",
          name: "ISO 13855 Safety Distance",
          description: "Minimum safety device placement for light curtains, scanners, and mats — per ISO 13855:2010.",
          route: "/robot-safety-distance"
        },
        {
          id: "cobot-pfl",
          name: "Cobot PFL Checker",
          description: "ISO/TS 15066 power & force limiting — transient and quasi-static contact force vs. biomechanical limits by body region.",
          route: "/cobot-pfl"
        }
      ]
    },
    {
      title: "ELECTRICAL & POWER",
      tools: [
        {
          id: "power-factor",
          name: "Power Factor Correction",
          description: "Size the capacitor bank. Eliminate the utility penalty.",
          route: "/power-factor"
        },
        {
          id: "harmonic-thd",
          name: "Harmonic Distortion — IEEE 519",
          description: "VFD drive harmonics · TDD compliance check · reactor and multi-pulse mitigation",
          route: "/harmonic-thd"
        },
        {
          id: "panel-heat",
          name: "Panel / Enclosure Heat Dissipation",
          description: "Drive heat load · NEMA 12 enclosure sizing · AC unit BTU/hr spec",
          route: "/panel-heat"
        }
      ]
    },
    {
      title: "PROCESS & SAFETY",
      tools: [
        {
          id: "pid-tuning",
          name: "PID Loop Tuning",
          description: "FOPDT step-test → Z-N · Cohen-Coon · IMC · SIMC · DCS/PLC parameter translation",
          route: "/pid-tuning"
        },
        {
          id: "control-valve-cv",
          name: "Control Valve Cv Sizing",
          description: "ANSI/ISA 75.01 liquid, gas & steam sizing · choked flow detection · standard Cv selection",
          route: "/control-valve-cv"
        },
        {
          id: "sil-pfd",
          name: "SIL / PFD Calculator",
          description: "ISA-61511 PFDavg per channel · 1oo1/1oo2/2oo3 voting · RRF · architectural constraints",
          route: "/sil-pfd"
        },
        {
          id: "lopa",
          name: "LOPA — Layer of Protection Analysis",
          description: "ISA-61511 §9 initiating event frequency × IPL credits → required SIF PFD & SIL determination",
          route: "/lopa"
        },
        {
          id: "alarm-rationalization",
          name: "Alarm Rationalization",
          description: "ISA-18.2 alarm priority · process safety time · corrective action · priority distribution audit",
          route: "/alarm-rationalization"
        },
        {
          id: "psv-sizing",
          name: "PSV / Relief Valve Sizing",
          description: "API 520 Part I gas · steam · liquid sizing · backpressure correction · API orifice letter selection",
          route: "/psv-sizing"
        },
        {
          id: "psm-applicability",
          name: "PSM Applicability Checker",
          description: "OSHA 29 CFR 1910.119 · 57-chemical Appendix A TQ table · 14 mandatory program elements · EPA RMP (40 CFR Part 68) cross-check",
          route: "/psm-applicability"
        },
        {
          id: "haz-area-class",
          name: "Hazardous Area Classification",
          description: "IEC 60079-10-1 · NEC Article 500 Division · NEC 505 / IEC Zone · gas group · T-class from AIT · ATEX / IECEx EPL",
          route: "/haz-area-class"
        },
        {
          id: "sff-hft",
          name: "SFF / HFT Architectural Constraints",
          description: "IEC 61508-2 Tables 3 & 4 · Safe Failure Fraction · Hardware Fault Tolerance · Type A/B subsystems · max achievable SIL",
          route: "/sff-hft"
        },
        {
          id: "api521-flare",
          name: "API 521 Flare Load & Emergency Depressuring",
          description: "API 521 §5.15 fire case Q & vapor rate · §5.4 flare header Mach/momentum check · §5.16 15-min blowdown orifice area",
          route: "/api521-flare"
        },
        {
          id: "isa106-proc-auto",
          name: "ISA-106 Procedural Automation Assessment",
          description: "ISA-106.00.01 §5.4 automation mode scoring · process state model validation · ISA-18.2 exception handling matrix",
          route: "/isa106-proc-auto"
        },
        {
          id: "iec60079-14-install",
          name: "IEC 60079-14 Ex Installation Verification",
          description: "IEC 60079-14 Ed. 5 · Ex marking EPL/zone/T-class/gas group verification · cable gland selection · 55-item initial inspection checklist",
          route: "/iec60079-14-install"
        },
        {
          id: "epa-rmp-screening",
          name: "EPA RMP / 40 CFR Part 68 Threshold Screening",
          description: "40 CFR §68.130 TQ screening · Program 1/2/3 classification · worst-case release qty · ERPG-2 toxic endpoints · VCE flammable radius reference",
          route: "/epa-rmp-screening"
        }
      ]
    }
  ];

  const totalTools = categories.reduce((s, c) => s + c.tools.length, 0);
  const { t } = useTranslation();

  return (
    <div className="max-w-5xl mx-auto space-y-14">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tight text-foreground mb-3 uppercase">{t("autospec.title")}</h1>
        <p className="text-muted-foreground text-base border-l-2 border-primary pl-4 py-1 leading-relaxed">
          {t("autospec.tagline")}
        </p>
        <p className="mt-3 text-xs font-mono uppercase tracking-[0.18em] text-muted-foreground/80 border-l-2 border-primary/40 pl-4 py-1">
          Built on a typed <span className="text-primary">automation-engineering ontology</span> — every tool resolves drive, load, code, and standard through the same model.
        </p>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {[
          { label: t("autospec.stats.tools"), value: totalTools.toString(), sub: t("autospec.stats.toolsSub") },
          { label: t("autospec.stats.disciplines"), value: categories.length.toString(), sub: t("autospec.stats.disciplinesSub") },
          { label: t("autospec.stats.standards"), value: "30+", sub: t("autospec.stats.standardsSub") },
          { label: t("autospec.stats.vendorBias"), value: "Zero", sub: t("autospec.stats.vendorBiasSub") },
        ].map(s => (
          <div key={s.label} className="border border-border/60 rounded-xl p-4 bg-card/50">
            <p className="text-2xl font-mono font-bold text-primary">{s.value}</p>
            <p className="text-xs font-semibold text-foreground mt-0.5">{s.label}</p>
            <p className="text-[10px] text-muted-foreground mt-0.5">{s.sub}</p>
          </div>
        ))}
      </div>

      <div className="space-y-14">
        {categories.map(category => (
          <section key={category.title}>
            <div className="flex items-center gap-3 mb-5">
              <h2 className={`text-xs font-mono font-bold tracking-[0.2em] uppercase ${category.isNew ? "text-primary" : "text-muted-foreground"}`}>{category.title}</h2>
              {category.isNew && <span className="bg-primary text-primary-foreground text-[10px] font-mono px-2 py-0.5 rounded tracking-wider font-bold">NEW</span>}
              <span className="bg-primary/10 text-primary text-[10px] font-mono px-2 py-0.5 rounded tracking-wider">{category.tools.length} TOOLS</span>
              <div className={`flex-1 h-px ${category.isNew ? "bg-primary/40" : "bg-border/60"}`} />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {category.tools.map(tool => (
                <Link key={tool.id} href={tool.route} className="block group">
                  <Card className="h-full transition-all duration-200 border-border/60 bg-card hover:bg-card hover:border-primary/50 hover:shadow-[0_0_0_1px_hsl(var(--primary)/0.15)] cursor-pointer flex flex-col justify-between">
                    <CardHeader className="pb-3">
                      <CardTitle className="font-mono text-base font-semibold text-primary group-hover:text-primary/90 leading-snug">{tool.name}</CardTitle>
                      <CardDescription className="text-muted-foreground mt-1.5 leading-relaxed text-sm">
                        {tool.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="pt-0">
                      <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground/50 group-hover:text-primary/60 transition-colors">
                        <span className="tracking-wider">OPEN</span>
                        <span className="translate-x-0 group-hover:translate-x-1 transition-transform duration-150">→</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* ── AutoSpec Pro upsell band ─────────────────────────────────────────── */}
      <section className="border border-primary/30 bg-primary/[0.04] rounded-xl p-6 md:p-8 flex flex-col md:flex-row md:items-center gap-6">
        <div className="flex-1">
          <div className="inline-flex items-center gap-2 mb-3 border border-primary/40 bg-primary/10 text-primary text-[10px] font-mono px-2.5 py-1 rounded tracking-[0.2em] uppercase">
            AutoSpec Pro
          </div>
          <h2 className="font-mono font-bold text-xl text-foreground mb-2 tracking-tight">The math is free. The workspace is Pro.</h2>
          <p className="text-muted-foreground text-sm leading-relaxed max-w-2xl">
            Every calculator stays free, forever. Pro adds the layer on top — saved projects, cross-tool sessions on one
            shared model, stamped PE-ready spec sheets, a full revision/audit trail, and a direct handoff into Guardian QS.
          </p>
        </div>
        <Link
          href="/pro"
          className="shrink-0 inline-flex items-center justify-center gap-1.5 font-mono text-xs font-bold tracking-wider uppercase bg-primary text-primary-foreground rounded px-5 py-3.5 hover:bg-primary/90 transition-colors"
        >
          See what's in Pro →
        </Link>
      </section>

      {/* ── Also on Kojie Tools ─────────────────────────────────────────────── */}
      <section className="border-t border-border/50 pt-12">
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-xs font-mono font-bold tracking-[0.2em] text-muted-foreground uppercase">Also on Kojie Tools</h2>
          <span className="bg-primary/10 text-primary text-[10px] font-mono px-2 py-0.5 rounded tracking-wider">263 FREE</span>
          <div className="flex-1 h-px bg-border/60" />
        </div>
        <p className="text-muted-foreground text-sm mb-6 border-l-2 border-primary/30 pl-4 leading-relaxed">
          AutoSpec is part of the Kojie.works engineering platform — 263 free calculators across 22 disciplines. No login, no paywall, ever.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {ALSO_ON_KOJIE.map(item => (
            <a key={item.label} href={item.href} className="block group">
              <Card className="h-full transition-all duration-200 border-border/60 bg-card hover:border-primary/50 hover:shadow-[0_0_0_1px_hsl(var(--primary)/0.15)] cursor-pointer flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-base font-semibold text-primary group-hover:text-primary/90 leading-snug">{item.label}</CardTitle>
                  <CardDescription className="text-muted-foreground mt-1.5 leading-relaxed text-sm">
                    {item.desc}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground/50 group-hover:text-primary/60 transition-colors">
                    <span className="tracking-wider">OPEN KOJIE.WORKS</span>
                    <span className="translate-x-0 group-hover:translate-x-1 transition-transform duration-150">→</span>
                  </div>
                </CardContent>
              </Card>
            </a>
          ))}
        </div>
      </section>

      {/* ── Also on Guardian QS ──────────────────────────────────────────────── */}
      <section className="border-t border-border/50 pt-12">
        <div className="flex items-center gap-3 mb-4">
          <h2 className="text-xs font-mono font-bold tracking-[0.2em] text-muted-foreground uppercase">Also on Guardian QS</h2>
          <span className="bg-blue-500/10 text-blue-400 text-[10px] font-mono px-2 py-0.5 rounded tracking-wider">NUCLEAR D&D</span>
          <div className="flex-1 h-px bg-border/60" />
        </div>
        <p className="text-muted-foreground text-sm mb-6 border-l-2 border-blue-500/30 pl-4 leading-relaxed">
          AutoSpec pairs with Guardian QS — the nuclear decommissioning project management platform. Wire your process safety analyses directly into NRC compliance workflows, ALARA tracking, and a live risk register.
        </p>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
          {ALSO_ON_GUARDIAN.map(item => (
            <a key={item.label} href={item.href} target="_blank" rel="noopener noreferrer" className="block group">
              <Card className="h-full transition-all duration-200 border-border/60 bg-card hover:border-blue-500/50 hover:shadow-[0_0_0_1px_hsl(217_91%_60%/0.15)] cursor-pointer flex flex-col justify-between">
                <CardHeader className="pb-3">
                  <CardTitle className="font-mono text-base font-semibold text-blue-400 group-hover:text-blue-300 leading-snug">{item.label}</CardTitle>
                  <CardDescription className="text-muted-foreground mt-1.5 leading-relaxed text-sm">
                    {item.desc}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-0">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono text-muted-foreground/50 group-hover:text-blue-400/60 transition-colors">
                    <span className="tracking-wider">OPEN GUARDIAN QS</span>
                    <span className="translate-x-0 group-hover:translate-x-1 transition-transform duration-150">→</span>
                  </div>
                </CardContent>
              </Card>
            </a>
          ))}
        </div>
      </section>

      {/* ── FAQ ──────────────────────────────────────────────────────────────── */}
      <section className="border-t border-border/50 pt-12">
        <div className="flex items-center gap-3 mb-6">
          <h2 className="text-xs font-mono font-bold tracking-[0.2em] text-muted-foreground uppercase">Frequently Asked Questions</h2>
          <div className="flex-1 h-px bg-border/60" />
        </div>
        <Accordion type="single" collapsible className="max-w-3xl">
          {FAQ_ITEMS.map((item, i) => (
            <AccordionItem key={i} value={`faq-${i}`} className="border-border/60">
              <AccordionTrigger className="font-mono text-sm text-foreground">{item.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-sm leading-relaxed">{item.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>
    </div>
  );
}
