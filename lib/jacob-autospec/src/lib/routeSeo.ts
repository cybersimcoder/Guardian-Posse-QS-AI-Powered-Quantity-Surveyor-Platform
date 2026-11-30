/**
 * Per-route SEO configuration for AutoSpec.
 * Layout reads the current wouter location and looks up the entry below.
 * Each entry produces title, meta description, keywords, canonical, and
 * (for calculator pages) a JSON-LD SoftwareApplication schema.
 */

const BASE = "https://kojie.works/autospec";
const BRAND_TAIL = "AutoSpec · Verified AI Systems";

export interface RouteSeo {
  title: string;
  description: string;
  keywords?: string;
  jsonLd?: object;
}

function calcSchema(name: string, path: string, description: string, category: string): object {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name,
    url: `${BASE}${path}`,
    applicationCategory: category,
    operatingSystem: "Web",
    description,
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    publisher: {
      "@type": "Organization",
      name: "Guardian Posse, LLC",
      url: "https://kojie.works",
    },
  };
}

export const ROUTE_SEO: Record<string, RouteSeo> = {
  "/": {
    title: `AutoSpec — Industrial Automation Engineering Calculators · ${BRAND_TAIL}`,
    description:
      "Free, brand-agnostic industrial automation calculators: VFD/drive sizing, motor load, servo inertia matching, harmonic THD per IEEE 519-2022, NEMA WK² accel time, panel heat dissipation, SIL/PFD, LOPA, and more. Multi-agent verified physics. No account required.",
    keywords:
      "VFD sizing calculator, motor load calculator, servo inertia calculator, IEEE 519 harmonic THD, NEMA WK² acceleration time, panel heat dissipation, SIL PFD calculator, LOPA, PSV sizing, control valve Cv, PID tuning, robot joint torque, ISO 13855 safety distance, cobot PFL, IEC 60079-14, EPA RMP, brand-agnostic automation calculators",
  },

  "/wue": {
    title: `Data-Center WUE & Compliance Reporter — ISO/IEC 30134-9 · ${BRAND_TAIL}`,
    description:
      "Free data-center Water Usage Effectiveness (WUE) calculator: site & source WUE per ISO/IEC 30134-9 and The Green Grid, cooling-tower evaporation/blowdown water balance, EWIF, and EU Delegated Regulation (EU) 2024/1364 reporting fields for facilities ≥ 500 kW. Multi-agent verified physics.",
    keywords:
      "WUE calculator, water usage effectiveness, ISO/IEC 30134-9, data center water, The Green Grid WUE, source WUE EWIF, cooling tower water balance, cycles of concentration, blowdown, EU 2024/1364 data centre reporting, PUE, data center water conservation",
    jsonLd: calcSchema("AutoSpec Data-Center WUE & Compliance Reporter", "/wue",
      "Calculator for data-center site and source Water Usage Effectiveness (WUE) per ISO/IEC 30134-9, with cooling-tower water balance and EU 2024/1364 reporting fields.",
      "EngineeringApplication"),
  },

  "/vfd-sizer": {
    title: `VFD / Drive Sizer — Altitude & Temperature Derating · ${BRAND_TAIL}`,
    description:
      "Size a variable frequency drive for any motor and any environment. Applies altitude derating, ambient temperature derating, voltage adjustment, and CT/VT load profile per NEMA MG-1 and drive manufacturer derating curves.",
    keywords: "VFD sizing calculator, variable frequency drive sizer, altitude derating, NEMA MG-1, motor drive selection",
    jsonLd: calcSchema("AutoSpec VFD / Drive Sizer", "/vfd-sizer",
      "Calculator for sizing variable frequency drives with altitude and temperature derating per NEMA MG-1.",
      "EngineeringApplication"),
  },

  "/motor-load": {
    title: `Motor & Load Calculator — FLA, Service Factor, Efficiency · ${BRAND_TAIL}`,
    description:
      "Calculate motor full-load amps (FLA), service factor margin, locked-rotor current, and operating efficiency for three-phase induction motors per NEC 430 and NEMA MG-1.",
    keywords: "motor FLA calculator, NEC 430, NEMA MG-1, locked rotor current, service factor",
    jsonLd: calcSchema("AutoSpec Motor & Load Calculator", "/motor-load",
      "Three-phase motor full-load amperage and service-factor calculator per NEC 430 and NEMA MG-1.",
      "EngineeringApplication"),
  },

  "/inertia": {
    title: `Servo Inertia Matching Calculator — Reflected Load Inertia · ${BRAND_TAIL}`,
    description:
      "Calculate reflected load inertia and inertia ratio for servo and stepper motor sizing. Includes gearbox, belt-pulley, ball screw, and rack-and-pinion reflection formulas.",
    keywords: "servo inertia calculator, reflected inertia, inertia matching, ball screw inertia, gear ratio inertia",
    jsonLd: calcSchema("AutoSpec Servo Inertia Calculator", "/inertia",
      "Reflected load inertia and inertia ratio calculator for servo and stepper sizing.",
      "EngineeringApplication"),
  },

  "/braking-resistor": {
    title: `Braking Resistor Sizing Calculator — Regen Energy · ${BRAND_TAIL}`,
    description:
      "Size a dynamic braking resistor by regenerative energy, peak power, and duty cycle. Applies to VFDs and servo drives during deceleration of high-inertia loads.",
    keywords: "braking resistor sizing, dynamic braking, regenerative energy calculator, VFD braking resistor",
    jsonLd: calcSchema("AutoSpec Braking Resistor Calculator", "/braking-resistor",
      "Dynamic braking resistor sizing by regenerative energy and duty cycle.",
      "EngineeringApplication"),
  },

  "/starter-selector": {
    title: `Soft-Starter vs. VFD Selector — Starting Method Decision Tool · ${BRAND_TAIL}`,
    description:
      "Decide between soft-starter and VFD for any motor application. Compares starting torque, current limiting, energy savings, and harmonic impact for pumps, fans, conveyors, and compressors.",
    keywords: "soft starter vs VFD, motor starting method, reduced voltage starter, across-the-line starter",
    jsonLd: calcSchema("AutoSpec Starter Selector", "/starter-selector",
      "Decision tool comparing soft-starter and VFD for motor starting applications.",
      "EngineeringApplication"),
  },

  "/power-factor": {
    title: `Power Factor Correction Calculator — Capacitor kVAR Sizing · ${BRAND_TAIL}`,
    description:
      "Size power factor correction capacitor banks. Calculate required kVAR to improve from existing PF to target PF, and estimate utility demand-charge savings.",
    keywords: "power factor correction calculator, capacitor kVAR sizing, PF improvement, utility demand charges",
    jsonLd: calcSchema("AutoSpec Power Factor Calculator", "/power-factor",
      "Capacitor kVAR sizing for power factor correction with utility savings estimate.",
      "EngineeringApplication"),
  },

  "/robot-joint": {
    title: `Robot Joint Torque Calculator — Payload, Speed & Reach · ${BRAND_TAIL}`,
    description:
      "Calculate required joint torque for industrial robots given payload, reach, acceleration, and joint orientation. Helps size servo motors and gearboxes for robotic arms.",
    keywords: "robot joint torque calculator, industrial robot sizing, servo motor torque, robot arm dynamics",
    jsonLd: calcSchema("AutoSpec Robot Joint Torque Calculator", "/robot-joint",
      "Joint torque calculation for industrial robot servo and gearbox sizing.",
      "EngineeringApplication"),
  },

  "/motion-profile": {
    title: `Motion Profile Calculator — Trapezoidal / S-Curve · ${BRAND_TAIL}`,
    description:
      "Generate trapezoidal and S-curve motion profiles. Compute peak velocity, acceleration time, jerk, and total move time for servo, stepper, and pneumatic positioning systems.",
    keywords: "motion profile calculator, trapezoidal velocity, S-curve motion, servo move time, jerk limited motion",
    jsonLd: calcSchema("AutoSpec Motion Profile Calculator", "/motion-profile",
      "Trapezoidal and S-curve motion profile generator for servo positioning.",
      "EngineeringApplication"),
  },

  "/robot-safety-distance": {
    title: `ISO 13855 Robot Safety Distance Calculator — Light Curtain & Mat · ${BRAND_TAIL}`,
    description:
      "Calculate minimum safety distance for light curtains, safety mats, and presence-sensing devices per ISO 13855. Includes approach speed K, intrusion distance C, and stopping time T.",
    keywords: "ISO 13855 safety distance calculator, light curtain distance, safety mat, machine guarding, robot safety",
    jsonLd: calcSchema("AutoSpec ISO 13855 Safety Distance Calculator", "/robot-safety-distance",
      "Minimum safety distance for presence-sensing devices per ISO 13855.",
      "EngineeringApplication"),
  },

  "/cobot-pfl": {
    title: `Cobot PFL Checker — ISO/TS 15066 Power & Force Limiting · ${BRAND_TAIL}`,
    description:
      "Verify collaborative robot operations against ISO/TS 15066 power and force limiting (PFL) thresholds. Checks transient and quasi-static contact forces by body region.",
    keywords: "ISO TS 15066, cobot power force limiting, collaborative robot safety, PFL threshold, biomechanical limits",
    jsonLd: calcSchema("AutoSpec Cobot PFL Checker", "/cobot-pfl",
      "Collaborative robot PFL verification against ISO/TS 15066 biomechanical limits.",
      "EngineeringApplication"),
  },

  "/harmonic-thd": {
    title: `Harmonic THD Calculator — IEEE 519-2022 Compliance · ${BRAND_TAIL}`,
    description:
      "Estimate voltage and current Total Harmonic Distortion (THD) at the point of common coupling. Compares against IEEE 519-2022 limits by Isc/IL ratio for utility compliance.",
    keywords: "IEEE 519 harmonic THD calculator, total harmonic distortion, point of common coupling, VFD harmonics, power quality",
    jsonLd: calcSchema("AutoSpec Harmonic THD Calculator", "/harmonic-thd",
      "Harmonic distortion calculator and IEEE 519-2022 compliance check.",
      "EngineeringApplication"),
  },

  "/accel-time": {
    title: `NEMA WK² Acceleration Time Calculator — Motor Start Time · ${BRAND_TAIL}`,
    description:
      "Calculate motor acceleration time using the NEMA WK² method. Considers motor average torque, load torque, total inertia, and starting voltage to predict start-time and thermal stress.",
    keywords: "NEMA WK² calculator, motor acceleration time, starting time calculation, motor inertia, torque speed curve",
    jsonLd: calcSchema("AutoSpec NEMA WK² Acceleration Time Calculator", "/accel-time",
      "Motor acceleration time calculator using the NEMA WK² method.",
      "EngineeringApplication"),
  },

  "/panel-heat": {
    title: `Control Panel Heat Dissipation Calculator — Enclosure Cooling · ${BRAND_TAIL}`,
    description:
      "Calculate heat load inside control panels and enclosures. Sums device heat dissipation, sizes natural convection, fans, vortex coolers, or air conditioners per NEMA / IEC standards.",
    keywords: "control panel heat calculator, enclosure cooling, NEMA enclosure, electrical panel temperature, vortex cooler sizing",
    jsonLd: calcSchema("AutoSpec Panel Heat Dissipation Calculator", "/panel-heat",
      "Control panel heat load and enclosure cooling sizing calculator.",
      "EngineeringApplication"),
  },

  "/pid-tuning": {
    title: `PID Loop Tuning Calculator — Ziegler-Nichols & Lambda · ${BRAND_TAIL}`,
    description:
      "Tune PID controller parameters using Ziegler-Nichols, Cohen-Coon, and Lambda tuning methods. Generates Kp/Ki/Kd from measured process gain, dead time, and time constant.",
    keywords: "PID tuning calculator, Ziegler Nichols, Cohen Coon, Lambda tuning, PID controller, process control",
    jsonLd: calcSchema("AutoSpec PID Tuning Calculator", "/pid-tuning",
      "PID loop tuning calculator with Ziegler-Nichols, Cohen-Coon, and Lambda methods.",
      "EngineeringApplication"),
  },

  "/control-valve-cv": {
    title: `Control Valve Cv Sizing Calculator — ISA 75.01.01 · ${BRAND_TAIL}`,
    description:
      "Size control valves by Cv coefficient per ISA 75.01.01 / IEC 60534. Handles liquid, gas, and steam service with cavitation, flashing, and choked-flow checks.",
    keywords: "control valve Cv calculator, ISA 75.01.01, IEC 60534, valve sizing, cavitation, choked flow",
    jsonLd: calcSchema("AutoSpec Control Valve Cv Calculator", "/control-valve-cv",
      "Control valve sizing per ISA 75.01.01 / IEC 60534 with cavitation checks.",
      "EngineeringApplication"),
  },

  "/sil-pfd": {
    title: `SIL / PFD Calculator — IEC 61508 / IEC 61511 SIF Verification · ${BRAND_TAIL}`,
    description:
      "Calculate Probability of Failure on Demand (PFDavg) for Safety Instrumented Functions per IEC 61508 / IEC 61511. Verifies achieved SIL by sensor, logic solver, and final element architecture.",
    keywords: "SIL calculator, PFD calculator, IEC 61508, IEC 61511, safety instrumented function, SIF verification, functional safety",
    jsonLd: calcSchema("AutoSpec SIL / PFD Calculator", "/sil-pfd",
      "Safety Instrumented Function PFDavg and SIL verification calculator per IEC 61508 / 61511.",
      "EngineeringApplication"),
  },

  "/lopa": {
    title: `LOPA Calculator — Layer of Protection Analysis · ${BRAND_TAIL}`,
    description:
      "Layer of Protection Analysis (LOPA) calculator per CCPS guidelines. Computes mitigated event frequency from initiating cause, IPLs, and consequence to determine required SIL.",
    keywords: "LOPA calculator, layer of protection analysis, CCPS, IPL, initiating cause, mitigated event frequency",
    jsonLd: calcSchema("AutoSpec LOPA Calculator", "/lopa",
      "Layer of Protection Analysis calculator per CCPS guidelines.",
      "EngineeringApplication"),
  },

  "/alarm-rationalization": {
    title: `Alarm Rationalization Tool — ISA 18.2 / IEC 62682 · ${BRAND_TAIL}`,
    description:
      "Rationalize plant alarms per ISA 18.2 / IEC 62682. Document alarm priority, consequence, response time, operator action, and EEMUA 191 performance metrics.",
    keywords: "alarm rationalization, ISA 18.2, IEC 62682, EEMUA 191, alarm management, alarm priority",
    jsonLd: calcSchema("AutoSpec Alarm Rationalization Tool", "/alarm-rationalization",
      "Alarm rationalization workflow per ISA 18.2 / IEC 62682.",
      "EngineeringApplication"),
  },

  "/psv-sizing": {
    title: `PSV / Relief Valve Sizing Calculator — API 520 / ASME Section VIII · ${BRAND_TAIL}`,
    description:
      "Size pressure relief valves per API 520 Part I and ASME Section VIII. Handles vapor, liquid, two-phase, and supercritical fluid services.",
    keywords: "PSV sizing calculator, API 520, ASME Section VIII, pressure relief valve, two phase relief",
    jsonLd: calcSchema("AutoSpec PSV Sizing Calculator", "/psv-sizing",
      "Pressure relief valve sizing calculator per API 520 / ASME Section VIII.",
      "EngineeringApplication"),
  },

  "/psm-applicability": {
    title: `OSHA PSM Applicability Screener — 29 CFR 1910.119 · ${BRAND_TAIL}`,
    description:
      "Screen processes against OSHA Process Safety Management (29 CFR 1910.119) and EPA Risk Management Program (40 CFR 68) thresholds. Identifies covered chemicals and threshold quantities.",
    keywords: "OSHA PSM, 29 CFR 1910.119, EPA RMP, 40 CFR 68, process safety management, threshold quantity",
    jsonLd: calcSchema("AutoSpec PSM Applicability Screener", "/psm-applicability",
      "OSHA PSM and EPA RMP applicability screening tool.",
      "EngineeringApplication"),
  },

  "/haz-area-class": {
    title: `Hazardous Area Classification Calculator — NEC 500 / IEC 60079 · ${BRAND_TAIL}`,
    description:
      "Classify hazardous (classified) locations per NEC Articles 500-506 and IEC 60079-10-1. Determines Class/Division/Group or Zone classification based on release source and ventilation.",
    keywords: "hazardous area classification, NEC 500, IEC 60079-10-1, Class Division Group, ATEX zones, area classification",
    jsonLd: calcSchema("AutoSpec Hazardous Area Classification Calculator", "/haz-area-class",
      "Hazardous area classification per NEC 500 / IEC 60079-10-1.",
      "EngineeringApplication"),
  },

  "/sff-hft": {
    title: `SFF / HFT Calculator — IEC 61508 Hardware Architectural Constraints · ${BRAND_TAIL}`,
    description:
      "Calculate Safe Failure Fraction (SFF) and Hardware Fault Tolerance (HFT) per IEC 61508 Part 2. Determines architectural SIL ceiling for Type A and Type B subsystems.",
    keywords: "SFF calculator, HFT calculator, IEC 61508 Part 2, safe failure fraction, hardware fault tolerance, architectural constraints",
    jsonLd: calcSchema("AutoSpec SFF / HFT Calculator", "/sff-hft",
      "Safe Failure Fraction and Hardware Fault Tolerance calculator per IEC 61508 Part 2.",
      "EngineeringApplication"),
  },

  "/api521-flare": {
    title: `API 521 Flare Load Calculator — Relief & Flare System Sizing · ${BRAND_TAIL}`,
    description:
      "Calculate flare system relief loads per API 521. Handles fire case, blocked discharge, control valve failure, and power failure scenarios with proper contingency stacking.",
    keywords: "API 521 flare load, flare sizing, relief system, fire case, blocked discharge, contingency analysis",
    jsonLd: calcSchema("AutoSpec API 521 Flare Load Calculator", "/api521-flare",
      "Flare system relief load calculator per API 521.",
      "EngineeringApplication"),
  },

  "/isa106-proc-auto": {
    title: `ISA-106 Procedural Automation Designer · ${BRAND_TAIL}`,
    description:
      "Design procedural automation for continuous processes per ISA-106. Captures operating modes, state transitions, exception handling, and operator interaction for startup, shutdown, and abnormal operation.",
    keywords: "ISA-106, procedural automation, continuous process, state transition diagram, operating modes",
    jsonLd: calcSchema("AutoSpec ISA-106 Procedural Automation Designer", "/isa106-proc-auto",
      "Procedural automation design tool per ISA-106.",
      "EngineeringApplication"),
  },

  "/iec60079-14-install": {
    title: `IEC 60079-14 Ex Installation Checker — Hazardous Area Wiring · ${BRAND_TAIL}`,
    description:
      "Verify electrical installations in hazardous areas per IEC 60079-14. Checks cable entry, gland selection, equipment marking, and protection technique compatibility with zone classification.",
    keywords: "IEC 60079-14, Ex installation, hazardous area wiring, ATEX installation, cable gland selection",
    jsonLd: calcSchema("AutoSpec IEC 60079-14 Ex Installation Checker", "/iec60079-14-install",
      "Electrical installation compliance check for hazardous areas per IEC 60079-14.",
      "EngineeringApplication"),
  },

  "/epa-rmp-screening": {
    title: `EPA RMP Screening Tool — 40 CFR 68 Risk Management Program · ${BRAND_TAIL}`,
    description:
      "Screen facility chemical inventories against EPA Risk Management Program (40 CFR Part 68) thresholds. Identifies regulated substances, threshold quantities, and Program 1/2/3 classification.",
    keywords: "EPA RMP, 40 CFR 68, risk management program, threshold quantity, regulated substances, Program 1 2 3",
    jsonLd: calcSchema("AutoSpec EPA RMP Screening Tool", "/epa-rmp-screening",
      "EPA Risk Management Program applicability screening per 40 CFR 68.",
      "EngineeringApplication"),
  },

  "/about": {
    title: `About AutoSpec — Multi-Agent Verified Automation Engineering · ${BRAND_TAIL}`,
    description:
      "AutoSpec is built by Guardian Posse, LLC and forms part of the Verified AI Systems platform. Brand-agnostic physics, multi-agent verification that catches hallucinations.",
    keywords: "about AutoSpec, Verified AI Systems, Guardian Posse, multi-agent verification, brand-agnostic engineering",
  },

  "/legal": {
    title: `Legal & Standards — AutoSpec Engineering Reference · ${BRAND_TAIL}`,
    description:
      "Standards and regulations referenced by AutoSpec calculators: IEEE 519, NEMA MG-1, IEC 61508/61511, ISO 13855, ISO/TS 15066, API 520/521, NEC 500, IEC 60079, OSHA 29 CFR 1910.119, EPA 40 CFR 68.",
    keywords: "engineering standards, IEEE 519, NEMA MG-1, IEC 61508, ISO 13855, API 520, NEC 500, OSHA PSM, EPA RMP",
  },
};

export function getRouteSeo(path: string): RouteSeo {
  return ROUTE_SEO[path] ?? ROUTE_SEO["/"];
}
