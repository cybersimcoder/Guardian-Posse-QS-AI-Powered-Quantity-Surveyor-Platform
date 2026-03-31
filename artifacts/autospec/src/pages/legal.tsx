import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

type RegRow = { tool: string; route: string; standard: string; clause: string; notes: string; };

const regulations: RegRow[] = [
  {
    tool: "VFD / Drive Sizer",
    route: "/vfd-sizer",
    standard: "NEMA MG-1",
    clause: "Part 30 — Large Machines; Part 31 — Definite Purpose Inverter-Fed Polyphase Motors",
    notes: "Altitude derating: 1% per 100 m above 1,000 m (3,300 ft). Temperature derating: 90% above 40°C, 80% above 50°C.",
  },
  {
    tool: "Motor & Load Calculator",
    route: "/motor-load",
    standard: "NEMA MG-1 / IEEE 399",
    clause: "NEMA MG-1 Part 12 (motor performance); IEEE 399-1997 'Brown Book' Ch. 5 (load torque)",
    notes: "Affinity laws (fan/pump cube law) per ASHRAE and Hydraulic Institute standards. Conveyor friction per CEMA Belt Book.",
  },
  {
    tool: "Moment of Inertia / Servo Matching",
    route: "/inertia",
    standard: "NEMA MG-1 / IEC 61800-5-2",
    clause: "NEMA MG-1 Part 12.48 (WK²); IEC 61800-5-2 (functional safety for servo drives)",
    notes: "Inertia ratio thresholds (3:1 and 5:1) are industry conventions from servo amplifier manufacturers. No single normative limit exists; consult amplifier application notes.",
  },
  {
    tool: "Braking Resistor Sizer",
    route: "/braking-resistor",
    standard: "IEC 60034-4 / NEMA MG-1",
    clause: "IEC 60034-4-1 (braking torque methods); drive manufacturer application notes",
    notes: "DC bus voltage and minimum ohm limit are drive-specific. Verify R_min with the specific drive manufacturer's documentation. Duty cycle watt rating per NEMA duty cycle definitions.",
  },
  {
    tool: "Soft-Starter vs. VFD Selector",
    route: "/starter-selector",
    standard: "NEMA ICS 2 / IEC 60947-4",
    clause: "NEMA ICS 2-110 (reduced-voltage starters); IEC 60947-4-2 (AC semiconductor motor controllers)",
    notes: "Energy savings estimates based on the cube law for variable torque loads. Starting current reduction per typical soft-starter application data (30–50% of DOL).",
  },
  {
    tool: "Power Factor Correction",
    route: "/power-factor",
    standard: "IEEE 1459 / IEEE 18",
    clause: "IEEE 1459-2010 (definitions of power quantities); IEEE 18-2012 (shunt power capacitors)",
    notes: "Capacitor bank kVAR formula: Q = P × (tan(θ₁) − tan(θ₂)). Utility penalty structures vary by tariff; verify with local utility rate schedule.",
  },
  {
    tool: "Harmonic THD / IEEE 519",
    route: "/harmonic-thd",
    standard: "IEEE 519-2022",
    clause: "IEEE 519-2022 Table 2 — Current distortion limits for general distribution systems (120 V–69 kV); Annex A (informative — example calculations)",
    notes: "TDD limits apply at the Point of Common Coupling (PCC). ITHD estimates are based on IEEE 519 Annex A guidance and EASA technical bulletins. Actual values require a power quality analyzer measurement. This tool is a screening tool only.",
  },
  {
    tool: "Acceleration / Deceleration Time",
    route: "/accel-time",
    standard: "NEMA MG-1",
    clause: "NEMA MG-1 Part 12.47 — Acceleration time (WK² formula)",
    notes: "Formula: t = (WK² × ΔN) / (308 × T_avg). Motor WK² estimation uses the Deshpande/EASA approximation. Actual motor WK² must be obtained from the motor manufacturer's datasheet for engineering design.",
  },
  {
    tool: "Panel / Enclosure Heat Dissipation",
    route: "/panel-heat",
    standard: "NEMA 250 / IEC 60529",
    clause: "NEMA 250-2014 (enclosure types for electrical equipment); IEC 60529 (IP degree of protection)",
    notes: "Natural convection factor K = 5.5 W/(m²·°C) for NEMA 12 is derived from Rittal Handbook and Siemens Drive Application Notes. NEMA 4X factor K = 4.5 W/(m²·°C) reflects reduced surface airflow in sealed enclosures. Verify with enclosure manufacturer thermal curves for specific designs.",
  },
  {
    tool: "Robot Joint Torque",
    route: "/robot-joint",
    standard: "ISO 9283 / ANSI/RIA R15.06",
    clause: "ISO 9283:1998 (manipulating industrial robots — performance criteria); ANSI/RIA R15.06-2012 (safety requirements for industrial robots)",
    notes: "Joint torque = gravitational load torque + inertial acceleration torque. This calculator provides kinematic/dynamic estimates. Structural safety factors and joint load ratings per robot manufacturer specifications.",
  },
  {
    tool: "Trapezoidal Motion Profile",
    route: "/motion-profile",
    standard: "Classical Kinematics",
    clause: "No specific normative standard — based on Newton's laws of motion and trapezoidal velocity profile mathematics",
    notes: "v = a × t; d = ½ × a × t² (acceleration phase). Kinematic motion profile calculations are deterministic physics; verify against servo amplifier move planning tools for servo axis design.",
  },
];

export default function Legal() {
  return (
    <div className="max-w-5xl mx-auto space-y-8">
      <div>
        <h1 className="text-3xl font-mono font-bold uppercase">Legal — Regulatory Mapping & Disclaimer</h1>
        <p className="text-muted-foreground mt-2 font-mono text-sm border-l-2 border-primary pl-3">
          Standards basis for each AutoSpec calculator · Engineering liability disclaimer · Operator information
        </p>
      </div>

      {/* Disclaimer */}
      <Card className="border-yellow-500/30 bg-yellow-500/5">
        <CardHeader className="pb-2">
          <CardTitle className="font-mono text-sm uppercase tracking-wider text-yellow-400">Engineering Disclaimer — Read Before Use</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm font-mono text-foreground leading-relaxed">
          <p>AutoSpec calculators provide <strong>preliminary engineering estimates only</strong>. Results are based on published standards and physics-first formulas; they are not a substitute for engineering judgment, full design analysis, or the review of a licensed Professional Engineer (PE).</p>
          <p>No warranty is made, express or implied, regarding the accuracy, completeness, or fitness for any particular purpose of results generated by these tools. Guardian Posse, LLC and its principals shall not be liable for any direct, indirect, incidental, or consequential damages arising from the use or misuse of these calculators.</p>
          <p><strong>Before using any result in a specification, purchase order, or installation:</strong> verify against manufacturer datasheets, applicable local codes, and the authority having jurisdiction (AHJ). Engage a licensed Professional Engineer where required by law.</p>
        </CardContent>
      </Card>

      {/* Regulatory mapping table */}
      <div>
        <h2 className="text-xl font-mono font-bold uppercase mb-4">Standards Mapped to Each Calculator</h2>
        <div className="space-y-3">
          {regulations.map(r => (
            <Card key={r.route} className="border-border">
              <CardContent className="pt-4 grid grid-cols-1 md:grid-cols-[1fr_2fr] gap-4">
                <div>
                  <p className="font-mono text-primary font-bold text-sm">{r.tool}</p>
                  <p className="text-xs font-mono text-muted-foreground mt-0.5">{r.route}</p>
                  <div className="mt-2 inline-block bg-primary/10 border border-primary/20 text-primary text-[10px] font-mono px-2 py-0.5 rounded-sm">
                    {r.standard}
                  </div>
                </div>
                <div className="space-y-1.5">
                  <p className="text-xs font-mono text-foreground"><span className="text-muted-foreground">CLAUSE: </span>{r.clause}</p>
                  <p className="text-xs font-mono text-muted-foreground leading-relaxed">{r.notes}</p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      {/* Operator info */}
      <Card className="border-border">
        <CardHeader className="pb-2">
          <CardTitle className="font-mono text-sm uppercase tracking-wider">Operator Information</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 text-sm font-mono text-muted-foreground">
          <p><span className="text-foreground">Legal entity:</span> cpwe.biz (Guardian Posse), LLC</p>
          <p><span className="text-foreground">Principal:</span> Robert A. Collins, P.E.</p>
          <p><span className="text-foreground">Location:</span> Russellville, AR 72801</p>
          <p><span className="text-foreground">Contact:</span> kojie@kojie.works</p>
          <p><span className="text-foreground">Platform:</span> Kojie.works — AutoSpec is part of the Kojie ecosystem</p>
          <p className="text-xs mt-3 text-muted-foreground">
            AutoSpec is brand-agnostic and does not recommend or endorse any specific manufacturer. All trademarks are the property of their respective owners. NEMA, IEEE, IEC, ISO, ANSI, and other standards bodies retain all rights to their published documents.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
