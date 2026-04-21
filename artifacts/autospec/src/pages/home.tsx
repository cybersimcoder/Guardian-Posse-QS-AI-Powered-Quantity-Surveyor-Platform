import { Link } from "wouter";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const KOJIE_TOOLS_LINK = "/kojie-tools";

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
  const categories = [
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

  return (
    <div className="max-w-5xl mx-auto space-y-12">
      <div>
        <h1 className="text-4xl font-mono font-bold tracking-tight text-foreground mb-4 uppercase">Tool Directory</h1>
        <p className="text-muted-foreground text-lg border-l-2 border-primary pl-4 py-1 font-mono">
          Industrial automation calculators for drives, motion, process control, and functional safety. Brand-agnostic physics — no black boxes, no guesses.
        </p>
      </div>

      <div className="space-y-12">
        {categories.map(category => (
          <section key={category.title}>
            <div className="flex items-center gap-4 mb-4">
              <h2 className="text-xl font-mono font-bold tracking-tight text-foreground uppercase">{category.title}</h2>
              <span className="bg-primary/10 text-primary text-xs font-mono px-2 py-1 rounded-full">{category.tools.length} TOOLS</span>
            </div>
            <hr className="border-border mb-6" />
            
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {category.tools.map(tool => (
                <Link key={tool.id} href={tool.route} className="block group">
                  <Card className="h-full transition-all duration-200 border-border bg-card group-hover:border-primary group-hover:bg-card/80 cursor-pointer flex flex-col justify-between">
                    <CardHeader>
                      <CardTitle className="font-mono text-lg text-primary">{tool.name}</CardTitle>
                      <CardDescription className="text-muted-foreground mt-2 leading-relaxed text-sm font-mono">
                        {tool.description}
                      </CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="text-xs font-mono text-muted-foreground flex items-center">
                        <span>LAUNCH_TOOL &gt;</span>
                        <span className="ml-2 opacity-0 group-hover:opacity-100 transition-opacity translate-x-[-10px] group-hover:translate-x-0 duration-200">_</span>
                      </div>
                    </CardContent>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* ── Also on Kojie Tools ─────────────────────────────────────────────── */}
      <section className="border-t border-border pt-10">
        <div className="flex items-center gap-4 mb-2">
          <h2 className="text-xl font-mono font-bold tracking-tight text-foreground uppercase">Also on Kojie Tools</h2>
          <span className="bg-primary/10 text-primary text-xs font-mono px-2 py-1 rounded-full">200+ FREE CALCULATORS</span>
        </div>
        <p className="text-muted-foreground font-mono text-sm mb-6 border-l-2 border-primary/40 pl-4">
          AutoSpec is part of the Kojie.works engineering platform — 200+ free calculators across 22 disciplines. No login, no paywall, ever.
        </p>
        <hr className="border-border mb-6" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {ALSO_ON_KOJIE.map(item => (
            <a key={item.label} href={item.href} className="block group">
              <Card className="h-full transition-all duration-200 border-border bg-card group-hover:border-primary group-hover:bg-card/80 cursor-pointer flex flex-col justify-between">
                <CardHeader>
                  <CardTitle className="font-mono text-base text-primary">{item.label}</CardTitle>
                  <CardDescription className="text-muted-foreground mt-2 leading-relaxed text-sm font-mono">
                    {item.desc}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="text-xs font-mono text-muted-foreground flex items-center">
                    <span>OPEN_KOJIE_TOOLS &gt;</span>
                    <span className="ml-2 opacity-0 group-hover:opacity-100 transition-opacity translate-x-[-10px] group-hover:translate-x-0 duration-200">_</span>
                  </div>
                </CardContent>
              </Card>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
