import { useState, useMemo } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import "@workspace/brand-tokens/forest-chrome.css";
import {
  Search,
  BookOpen,
  ExternalLink,
  ChevronDown,
  ChevronUp,
  Calculator,
  Shield,
  Zap,
  Wrench,
  Building2,
  Waves,
  Cpu,
  Radio,
  HardDrive,
  FlaskConical,
  HardHat,
  BarChart2,
  Lock,
  Hammer,
} from "lucide-react";

/* ─── Types ──────────────────────────────────────────────────── */
interface RelatedTool {
  name: string;
  path: string;
}
interface Guide {
  title: string;
  slug: string;
}
interface Standard {
  code: string;
  title: string;
  publisher: string;
  edition: string;
  scope: string;
  keyArticles?: string;
  tools: RelatedTool[];
  guides?: Guide[];
  tags: string[];
  domain: string;
}

/* ─── Standards Database ─────────────────────────────────────── */
const STANDARDS: Standard[] = [
  /* ── Nuclear D&D ── */
  {
    code: "10 CFR 20",
    title: "Standards for Protection Against Radiation",
    publisher: "NRC",
    edition: "2024 (amended)",
    scope: "DAC values, ALI limits, dose rates, ALARA, radiation protection programs for all NRC-licensed activities.",
    keyArticles: "§20.1001 Purpose; §20.1201 Occupational dose limits; §20.1301 Public dose; Appendix B DAC/ALI table",
    tools: [
      { name: "DAC Calculator", path: "/dac-calculator" },
      { name: "Air Sample Calculator", path: "/air-sample-calculator" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
      { name: "Machinist ALARA Risk", path: "/machinist-alara" },
      { name: "Smear Analysis Calculator", path: "/smear-analysis-calculator" },
      { name: "Smear Converter", path: "/smear-converter" },
      { name: "Radiation Unit Converter", path: "/radiation-unit-converter" },
      { name: "Specific Activity Calculator", path: "/specific-activity-calculator" },
      { name: "Radioactive Decay Calculator", path: "/radioactive-decay-calculator" },
      { name: "Radiation Shielding Calculator", path: "/radiation-shielding-calculator" },
      { name: "MDA / MDC Calculator", path: "/mda-calculator" },
    ],
    guides: [
      { title: "ALARA Principles & 10 CFR 20.1101", slug: "alara-nuclear-decommissioning" },
      { title: "ALARA Dose Assessment Field Guide", slug: "alara-dose-assessment-nuclear-dd" },
      { title: "MDA & Scan MDC: NUREG-1757 Detection Limits", slug: "minimum-detectable-concentration-nuclear" },
      { title: "Gamma Shielding HVL/TVL: NCRP 151 Explained", slug: "gamma-shielding-hvl-nuclear-dd" },
      { title: "NRC License Termination: The 14-Step Checklist", slug: "nrc-license-termination-checklist" },
      { title: "Radioactive Decay & Half-Life for D&D Professionals", slug: "radioactive-decay-half-life-calculations" },
      { title: "Specific Activity Calculator: Ci/g for Any Radionuclide", slug: "specific-activity-radionuclide-calculator-guide" },
      { title: "Tritium (H-3) Decommissioning: The Complete Guide", slug: "tritium-h3-decommissioning-guide" },
    ],
    tags: ["nuclear", "radiation", "NRC", "occupational", "ALARA"],
    domain: "nuclear",
  },
  {
    code: "10 CFR 61",
    title: "Licensing Requirements for Land Disposal of Radioactive Waste",
    publisher: "NRC",
    edition: "2024",
    scope: "Waste classification (Class A/B/C/GTCC), concentration limits, land disposal licensing.",
    keyArticles: "§61.55 Waste classification; §61.56 Waste characteristics; Appendix A & B concentration limits",
    tools: [
      { name: "Decay Storage Calculator", path: "/decay-storage" },
      { name: "Waste Classification Calculator", path: "/waste-classification" },
      { name: "Volume Estimator", path: "/volume-estimator" },
      { name: "Specific Activity Calculator", path: "/specific-activity-calculator" },
    ],
    guides: [
      { title: "10 CFR 61 Waste Classification: Class A, B, C, GTCC Explained", slug: "10-cfr-61-waste-classification-nuclear-dd" },
      { title: "Decay-in-Storage: Cost Strategy Under 10 CFR 61.56", slug: "decay-in-storage-nuclear-dd-cost-strategy" },
      { title: "Smear Survey to 10 CFR 61 Waste Class Conversion", slug: "smear-surface-activity-to-waste-classification" },
      { title: "Estimating Waste Volumes for Nuclear Laboratory D&D", slug: "estimating-waste-volumes-nuclear-laboratory-dd" },
      { title: "Radioactive Decay & Half-Life for D&D Professionals", slug: "radioactive-decay-half-life-calculations" },
    ],
    tags: ["nuclear", "waste", "disposal", "NRC", "classification"],
    domain: "nuclear",
  },
  {
    code: "MARSSIM (NUREG-1575 Rev 1; Rev 2 draft)",
    title: "Multi-Agency Radiation Survey and Site Investigation Manual",
    publisher: "NRC / EPA / DOE / DOD",
    edition: "Rev 1 (2000) — current published manual; Rev 2 is an NRC draft for public comment",
    scope: "Final status survey planning, scan sensitivity, adjusted-reference-background WRS and Sign tests, survey unit classification. Confirm site procedures before application.",
    keyArticles: "Chapter 5 Survey design; Chapter 7 Scan surveys; Appendix I-J Statistical methods",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Sum of Fractions", path: "/sum-of-fractions" },
      { name: "Compliance Checker", path: "/compliance-checker" },
      { name: "WRS Calculator", path: "/wrs-calculator" },
      { name: "Sample Size Calculator", path: "/sample-size-calculator" },
      { name: "Sign Test Calculator", path: "/sign-test-calculator" },
      { name: "Scan Planner", path: "/scan-planner" },
      { name: "Hotspot Evaluator", path: "/hotspot-evaluator" },
      { name: "MDA / MDC Calculator", path: "/mda-calculator" },
      { name: "Smear Analysis Calculator", path: "/smear-analysis-calculator" },
      { name: "Nuclear Data Normalizer", path: "/data-normalizer" },
      { name: "NuDat Nuclide Lookup", path: "/nudat-lookup" },
    ],
    guides: [
      { title: "WRS Test: Class 1 Survey Unit Clearance Under NUREG-1575 §9.3.3", slug: "marssim-wilcoxon-rank-sum-test" },
      { title: "N_min Sample Size: NUREG-1575 Appendix B Statistical Power", slug: "marssim-sample-size-nmin-calculator" },
      { title: "Sign Test vs WRS: When to Use Each MARSSIM Statistical Test", slug: "marssim-sign-test-vs-wrs" },
      { title: "MARSSIM Scan Grid Planning: §6.6 Survey Design", slug: "marssim-scan-survey-grid-planning" },
      { title: "Survey Unit Classification: Class 1, 2, 3 Under NUREG-1575", slug: "marssim-survey-unit-classification" },
      { title: "FSS Report Structure: NRC NUREG-1575 Format Guide", slug: "fss-report-structure-nureg-1575-nrc-format" },
      { title: "Hot Spot Evaluation in MARSSIM: When Elevated Readings Don't Mean Failure", slug: "hot-spot-evaluation-marssim-clearance" },
      { title: "MARSSIM Background Reference Area: The Four NRC Criteria", slug: "marssim-background-reference-area-selection" },
      { title: "Elevated Measurement Comparison (EMC) in MARSSIM", slug: "elevated-measurement-comparison-marssim-emc" },
      { title: "MARSSIM Historical Site Assessment: What It Requires", slug: "marssim-historical-site-assessment-hsa" },
      { title: "Photographic Evidence in Nuclear D&D: What NRC Expects", slug: "photographic-evidence-nuclear-decommissioning" },
      { title: "Radiation Instrument Calibration & Chain of Custody for MARSSIM FSS", slug: "instrument-calibration-chain-of-custody-marssim" },
      { title: "Nuclear Survey Data Normalization & Unit Conversion", slug: "nuclear-survey-data-normalization-unit-conversion" },
      { title: "5 Reasons NRC Sends RAIs on FSS Reports — and How to Prevent Each", slug: "nrc-fss-report-rai-prevention" },
    ],
    tags: ["nuclear", "MARSSIM", "survey", "FSS", "NRC", "EPA", "DOE"],
    domain: "nuclear",
  },
  {
    code: "NUREG-1757 Vol 2 Rev 2",
    title: "Consolidated Decommissioning Guidance — Characterization, Survey, and Determination of Radiological Criteria",
    publisher: "NRC",
    edition: "Rev 2 (July 2022)",
    scope: "Current consolidated NRC guidance for DCGL derivation, release criteria, final survey design, and MARSSIM implementation for NRC licensees.",
    keyArticles: "Chapter 2 Dose criteria; Chapter 4 DCGL derivation; Chapter 6 Final survey",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Compliance Checker", path: "/compliance-checker" },
      { name: "Source Geometry Calculator", path: "/source-geometry-calculator" },
      { name: "MDA / MDC Calculator", path: "/mda-calculator" },
      { name: "Smear Analysis Calculator", path: "/smear-analysis-calculator" },
      { name: "Decon Method Selector", path: "/decon-method-selector" },
      { name: "Volume Estimator", path: "/volume-estimator" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
    ],
    guides: [
      { title: "DCGL_W Calculator: How the NRC Derives the 25 mrem/yr Limit", slug: "dcgl-calculator-guide" },
      { title: "MDA & Scan MDC: Scan Sensitivity and DCGL_W / 3 Criterion", slug: "minimum-detectable-concentration-nuclear" },
      { title: "Restricted vs Unrestricted Release: 10 CFR 20.1402 Decision Tree", slug: "restricted-vs-unrestricted-nuclear-license-termination" },
      { title: "Radiation Instrument Calibration & Chain of Custody for MARSSIM FSS", slug: "instrument-calibration-chain-of-custody-marssim" },
      { title: "5 Reasons NRC Sends RAIs on FSS Reports — and How to Prevent Each", slug: "nrc-fss-report-rai-prevention" },
      { title: "Tritium (H-3) Decommissioning: Complete H-3 Survey & Cleanup Guide", slug: "tritium-h3-decommissioning-guide" },
      { title: "Nuclear Decontamination Methods: Decontamination Factors Explained", slug: "nuclear-decontamination-methods-df-guide" },
    ],
    tags: ["nuclear", "NUREG", "decommissioning", "NRC", "DCGL"],
    domain: "nuclear",
  },
  {
    code: "DOE-STD-5400.5",
    title: "Radiation Protection of the Public and the Environment",
    publisher: "DOE",
    edition: "1993 (Change 2, 2011)",
    scope: "DOE site dose limits (100 mrem/yr), derived concentration guides (DCGs), ALARA for DOE operations.",
    keyArticles: "Chapter II Derived concentration guides; Chapter V Dose calculation methods",
    tools: [
      { name: "DAC Calculator", path: "/dac-calculator" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
      { name: "Groundwater Dose Model", path: "/groundwater-dose-model" },
      { name: "Dose Rate & Stay Time", path: "/dose-rate-stay-time" },
    ],
    guides: [
      { title: "ALARA Principles & 10 CFR 20.1101 for Nuclear D&D", slug: "alara-nuclear-decommissioning" },
      { title: "ALARA Dose Assessment: Occupational Dose & 10 CFR 20 Limits", slug: "alara-dose-assessment-nuclear-dd" },
    ],
    tags: ["nuclear", "DOE", "DCG", "dose", "public", "environment"],
    domain: "nuclear",
  },
  {
    code: "IAEA TRS-346",
    title: "Radiological Characterization of Shut Down Nuclear Reactors",
    publisher: "IAEA",
    edition: "1998",
    scope: "Activation/contamination inventory estimation, scaling factor methodology, D&D planning for reactors.",
    keyArticles: "Chapter 3 Characterization methods; Chapter 4 Scaling factors",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "NuDat Nuclide Lookup", path: "/nudat-lookup" },
      { name: "Specific Activity Calculator", path: "/specific-activity-calculator" },
    ],
    guides: [
      { title: "MARSSIM Historical Site Assessment: What It Requires and How It Shapes Your Survey", slug: "marssim-historical-site-assessment-hsa" },
      { title: "Nuclear Decommissioning Timeline: Phases, Milestones & Schedule Drivers", slug: "nuclear-decommissioning-timeline-phases" },
      { title: "Specific Activity Calculator: Ci/g for Any Radionuclide", slug: "specific-activity-radionuclide-calculator-guide" },
    ],
    tags: ["nuclear", "IAEA", "decommissioning", "characterization", "reactor"],
    domain: "nuclear",
  },

  /* ── Electrical ── */
  {
    code: "NFPA 70 (NEC 2023)",
    title: "National Electrical Code",
    publisher: "NFPA",
    edition: "2023",
    scope: "Wiring design, protection, grounding, motors, switchboards, overcurrent protection — governing electrical installations in the US.",
    keyArticles: "Art 210 Branch circuits; Art 220 Branch/feeder calcs; Art 240 Overcurrent; Art 310 Conductors; Art 430 Motors; Art 250 Grounding",
    tools: [
      { name: "Motor Circuit Calculator", path: "/motor-circuit-calculator" },
      { name: "Wire Size Calculator", path: "/wire-sizing-calculator" },
      { name: "Conduit Fill Calculator", path: "/conduit-fill-calculator" },
      { name: "Panel Schedule Builder", path: "/panel-schedule-builder" },
      { name: "Grounding System Design", path: "/grounding-system-design" },
      { name: "Motor Starting Analysis", path: "/motor-starting-analysis" },
      { name: "Voltage Drop Calculator", path: "/voltage-drop-calculator" },
      { name: "Transformer Sizing", path: "/transformer-sizing" },
    ],
    guides: [
      { title: "NEC Wire Sizing & Ampacity: Article 310 Field Guide", slug: "nec-wire-sizing-ampacity-guide" },
      { title: "Available Fault Current: NEC 110.9 Short-Circuit kA for Data Centers & Nuclear", slug: "available-fault-current-short-circuit-nec-110-9-guide" },
      { title: "NEC 430 Motor Circuit Calculator: OCPD Sizing & Conductor Selection", slug: "nec-430-motor-circuit-calculator-guide" },
      { title: "NEC 450 Transformer Sizing, OCP & Fault Current", slug: "nec-450-transformer-sizing-ocp-fault-current" },
    ],
    tags: ["electrical", "NEC", "NFPA", "wiring", "grounding", "motors"],
    domain: "electrical",
  },
  {
    code: "NFPA 70E (2024)",
    title: "Standard for Electrical Safety in the Workplace",
    publisher: "NFPA",
    edition: "2024",
    scope: "Arc flash PPE categories, shock protection boundaries (limited/restricted), EEWP, LOTO procedures for live electrical work.",
    keyArticles: "Art 130 Work on energized equipment; Table 130.5(C) Arc flash PPE; Art 120 Energized electrical work permit",
    tools: [
      { name: "Arc Flash Calculator", path: "/arc-flash-calculator" },
      { name: "Motor Starting Analysis", path: "/motor-starting-analysis" },
    ],
    guides: [
      { title: "Arc Flash Incident Energy & PPE Category: IEEE 1584-2018 / NFPA 70E Field Guide", slug: "arc-flash-incident-energy-ppe-category-calculator-guide" },
    ],
    tags: ["electrical", "NFPA", "arc flash", "PPE", "safety", "LOTO"],
    domain: "electrical",
  },
  {
    code: "IEEE 80-2013",
    title: "Guide for Safety in AC Substation Grounding",
    publisher: "IEEE",
    edition: "2013",
    scope: "Ground grid design, touch/step voltage limits, soil resistivity, conductor sizing for AC substations.",
    keyArticles: "§16 Conductor sizing (Table 1); §17 Grid resistance (Sverak); §8 Permissible body current; §15 Soil resistivity models",
    tools: [{ name: "Grounding System Design", path: "/grounding-system-design" }],
    guides: [
      { title: "IEEE 80-2013: Substation Ground Grid — Touch Voltage, Step Voltage, and GPR Calculations", slug: "ieee-80-2013-substation-ground-grid-touch-step-voltage" },
    ],
    tags: ["electrical", "IEEE", "grounding", "substation", "step voltage", "touch voltage"],
    domain: "electrical",
  },
  {
    code: "IEEE 1584-2018",
    title: "Guide for Performing Arc-Flash Hazard Calculations",
    publisher: "IEEE",
    edition: "2018",
    scope: "Empirical arc-flash incident energy model for 5 electrode configurations (VCB/VCBB/HCB/VOA/HOA), 208–15,000 V.",
    keyArticles: "§4 Electrode configurations; §5 Arcing current (Ia); §6 Incident energy E; §7 Cf correction factor",
    tools: [{ name: "Arc Flash Calculator", path: "/arc-flash-calculator" }],
    guides: [
      { title: "Arc Flash Incident Energy & PPE Category: IEEE 1584-2018 Field Guide", slug: "arc-flash-incident-energy-ppe-category-calculator-guide" },
      { title: "Arc Flash in Data Centers: NFPA 70E-2024 Compliance", slug: "arc-flash-nfpa-70e-data-center-guide" },
    ],
    tags: ["electrical", "IEEE", "arc flash", "incident energy", "electrode"],
    domain: "electrical",
  },
  {
    code: "IEEE 141-1993 (Red Book)",
    title: "Recommended Practice for Electric Power Distribution for Industrial Plants",
    publisher: "IEEE",
    edition: "1993",
    scope: "Fault current analysis, motor starting voltage dip, power factor correction, load flow for industrial plants.",
    keyArticles: "Ch 4 Short-circuit analysis; Ch 7 Motor starting; Ch 8 Power factor",
    tools: [
      { name: "Motor Starting Analysis", path: "/motor-starting-analysis" },
      { name: "Fault Current Calculator", path: "/fault-current-calculator" },
    ],
    guides: [
      { title: "Available Fault Current: NEC 110.9 Short-Circuit kA for Data Centers & Nuclear", slug: "available-fault-current-short-circuit-nec-110-9-guide" },
    ],
    tags: ["electrical", "IEEE", "fault current", "motor starting", "industrial", "voltage dip"],
    domain: "electrical",
  },
  {
    code: "IEEE 142-2007 (Green Book)",
    title: "Recommended Practice for Grounding of Industrial and Commercial Power Systems",
    publisher: "IEEE",
    edition: "2007",
    scope: "System grounding methods (solid, resistance, reactance, ungrounded), equipment grounding, safety grounding.",
    keyArticles: "Ch 1 System grounding; Ch 2 Equipment grounding; Ch 4 Static/lightning protection",
    tools: [{ name: "Grounding System Design", path: "/grounding-system-design" }],
    guides: [
      { title: "IEEE 142 Green Book: Solidly Grounded vs HRG — System and Equipment Grounding", slug: "ieee-142-2007-grounding-electrical-systems-guide" },
    ],
    tags: ["electrical", "IEEE", "grounding", "industrial", "system grounding"],
    domain: "electrical",
  },
  {
    code: "IEEE 551-2006 (Violet Book)",
    title: "Recommended Practice for Calculating Short-Circuit Currents in Industrial and Commercial Power Systems",
    publisher: "IEEE",
    edition: "2006",
    scope: "Short-circuit current calculation methods: ANSI/IEC, per-unit system, X/R ratios, asymmetrical fault currents.",
    keyArticles: "Ch 4 ANSI calculation method; Ch 5 Computer methods; Appendix A Worked examples",
    tools: [{ name: "Fault Current Calculator", path: "/fault-current-calculator" }],
    guides: [
      { title: "Available Fault Current Calculator: NEC 110.9 Short-Circuit kA", slug: "available-fault-current-short-circuit-nec-110-9-guide" },
    ],
    tags: ["electrical", "IEEE", "fault current", "short circuit", "ANSI"],
    domain: "electrical",
  },
  {
    code: "OSHA 29 CFR 1910.333",
    title: "Selection and Use of Work Practices — Electrical Safety",
    publisher: "OSHA",
    edition: "Current",
    scope: "Safe approach distances, lockout/tagout for electrical work, working near exposed energized parts, insulated tools.",
    keyArticles: "§1910.333(a) General; §1910.333(b) Energized parts; §1910.333(c) Live circuit work",
    tools: [
      { name: "Arc Flash Calculator", path: "/arc-flash-calculator" },
      { name: "Motor Starting Analysis", path: "/motor-starting-analysis" },
    ],
    guides: [
      { title: "Arc Flash Incident Energy & PPE: IEEE 1584-2018 / NFPA 70E Field Guide", slug: "arc-flash-incident-energy-ppe-category-calculator-guide" },
      { title: "Arc Flash in Data Centers: NFPA 70E-2024 Compliance Guide", slug: "arc-flash-nfpa-70e-data-center-guide" },
    ],
    tags: ["electrical", "OSHA", "safety", "lockout", "energized", "approach distances"],
    domain: "electrical",
  },
  {
    code: "NEMA MG1-2021",
    title: "Motors and Generators",
    publisher: "NEMA",
    edition: "2021",
    scope: "Motor standards: locked-rotor code letters, full-load current, efficiency classes (IE1–IE4), insulation class, NEMA design types.",
    keyArticles: "Part 12 Code letters (LRA); Part 20 Performance efficiency; Part 30 AC motor types",
    tools: [
      { name: "Motor Circuit Calculator", path: "/motor-circuit-calculator" },
      { name: "Motor Starting Analysis", path: "/motor-starting-analysis" },
    ],
    guides: [
      { title: "NEMA MG1 Motor Standards: Efficiency Classes, Design Types A/B/C/D, and Frame Size Explained", slug: "nema-mg1-motor-efficiency-nema-design-types-ie3-selection" },
    ],
    tags: ["electrical", "NEMA", "motors", "LRA", "code letter", "efficiency"],
    domain: "electrical",
  },

  /* ── Mechanical / Pressure ── */
  {
    code: "ASME B31.1-2022",
    title: "Power Piping",
    publisher: "ASME",
    edition: "2022",
    scope: "Steam, feedwater, boiler external piping — wall thickness, allowable stress, velocity limits, supports, expansion loops.",
    keyArticles: "§104.1 Wall thickness; §120 Flexibility/stress analysis; §121 Expansion loops; §122 Pipe supports; Appendix C Steam properties",
    tools: [
      { name: "Steam Pipe Sizing", path: "/steam-pipe-sizing" },
      { name: "Pipe Expansion Loop", path: "/pipe-expansion-loop" },
      { name: "Thermal Expansion Calculator", path: "/thermal-expansion-calculator" },
      { name: "Pipe Hanger Spacing", path: "/pipefitter-hanger-spacing" },
      { name: "Pipefitter Rolling Offset", path: "/pipefitter-rolling-offset" },
      { name: "Pipefitter Pipe Offset", path: "/pipefitter-pipe-offset" },
    ],
    guides: [
      { title: "Thermal Expansion in Steel Piping: How to Calculate ΔL and Size Expansion Joints", slug: "thermal-expansion-steel-pipe-calculator" },
      { title: "Hazen-Williams vs Darcy-Weisbach: Which Pipe Flow Formula to Use", slug: "hazen-williams-vs-darcy-weisbach" },
    ],
    tags: ["mechanical", "ASME", "steam", "piping", "power", "wall thickness"],
    domain: "mechanical",
  },
  {
    code: "ASME B31.3-2022",
    title: "Process Piping",
    publisher: "ASME",
    edition: "2022",
    scope: "Chemical plant, petroleum refinery piping — pressure design, fluid service categories, testing, inspection requirements.",
    keyArticles: "§304.1 Pressure design thickness; §302.3 Allowable stresses; §345 Testing; App A Allowable stresses",
    tools: [
      { name: "Steam Pipe Sizing", path: "/steam-pipe-sizing" },
      { name: "Pipe Wall Thickness", path: "/pipe-wall-thickness" },
      { name: "Thermal Expansion Calculator", path: "/thermal-expansion-calculator" },
    ],
    guides: [
      { title: "Thermal Expansion in Steel Piping: How to Calculate ΔL and Size Expansion Joints", slug: "thermal-expansion-steel-pipe-calculator" },
      { title: "Hazen-Williams vs Darcy-Weisbach: Which Pipe Flow Formula to Use", slug: "hazen-williams-vs-darcy-weisbach" },
    ],
    tags: ["mechanical", "ASME", "process", "piping", "chemical", "refinery"],
    domain: "mechanical",
  },
  {
    code: "ASME B31.9-2017",
    title: "Building Services Piping",
    publisher: "ASME",
    edition: "2017",
    scope: "HVAC steam, water, condensate, and compressed air piping in buildings — simplified design rules for low-pressure systems.",
    keyArticles: "§904 Pressure design; §906 Flexibility; Appendix B Allowable stresses",
    tools: [
      { name: "Steam Pipe Sizing", path: "/steam-pipe-sizing" },
      { name: "Pipe Expansion Loop", path: "/pipe-expansion-loop" },
    ],
    guides: [
      { title: "ASME B31.9: Building Services Piping — Pressure Limits & When to Use B31.1", slug: "asme-b31-9-building-services-piping-guide" },
    ],
    tags: ["mechanical", "ASME", "building", "HVAC", "steam", "piping"],
    domain: "mechanical",
  },
  {
    code: "ASME BPVC Section VIII Div 1",
    title: "Boiler and Pressure Vessel Code — Pressure Vessels",
    publisher: "ASME",
    edition: "2023",
    scope: "Design, fabrication, inspection, and certification of unfired pressure vessels — shell thickness, nozzle reinforcement, MAWP.",
    keyArticles: "UG-27 Shell thickness; UG-37 Nozzle reinforcement; UG-125 Pressure relief devices",
    tools: [
      { name: "PSV Sizing Calculator", path: "/psv-sizing" },
      { name: "Pressure Vessel Design", path: "/pressure-vessel-design" },
    ],
    guides: [
      { title: "ASME BPVC Section VIII Div 1: Shell Thickness, MAWP & PSV Connection", slug: "asme-bpvc-section-viii-div1-pressure-vessel-design" },
    ],
    tags: ["mechanical", "ASME", "pressure vessel", "BPVC", "MAWP", "relief valve"],
    domain: "mechanical",
  },
  {
    code: "API 520 Part I (2020)",
    title: "Sizing, Selection, and Installation of Pressure-Relieving Devices — Sizing and Selection",
    publisher: "API",
    edition: "2020 (10th ed)",
    scope: "PSV orifice area sizing for gas, vapor, steam, and two-phase flow. Backpressure correction, ASME orifice designations.",
    keyArticles: "§5.3 Gas/vapor sizing; §5.5 Steam sizing; §5.6 Two-phase; Appendix B Discharge coefficient",
    tools: [{ name: "PSV Sizing Calculator", path: "/psv-sizing" }],
    guides: [
      { title: "API 520 Part I: PSV Orifice Area Calculations for Vapor, Liquid & Steam", slug: "api-520-part-1-relief-valve-sizing-orifice-area" },
    ],
    tags: ["mechanical", "API", "PSV", "relief valve", "safety valve", "sizing"],
    domain: "mechanical",
  },
  {
    code: "API 617 (2014)",
    title: "Axial and Centrifugal Compressors and Expander-compressors",
    publisher: "API",
    edition: "8th ed (2014)",
    scope: "Centrifugal compressor design, performance testing, surge margin, polytropic head, rotordynamic requirements.",
    keyArticles: "§4.3 Surge control; §4.9 Performance; §5 Mechanical design",
    tools: [{ name: "Gas Compressor Power", path: "/compressor-calculator" }],
    guides: [
      { title: "API 617: Centrifugal Compressor Rotor Dynamics, Surge Control & Vendor Data", slug: "api-617-2014-centrifugal-compressor-guide" },
    ],
    tags: ["mechanical", "API", "compressor", "centrifugal", "surge", "polytropic"],
    domain: "mechanical",
  },
  {
    code: "ASME MFC-3M-2004",
    title: "Measurement of Fluid Flow in Pipes Using Orifice, Nozzle, and Venturi",
    publisher: "ASME",
    edition: "2004",
    scope: "Differential pressure flow measurement — discharge coefficient (Cd), beta ratio, Reynolds number corrections for orifice plates.",
    keyArticles: "§5 Orifice plates; §6 Flow nozzles; §7 Venturi tubes; §A4 Discharge coefficient tables",
    tools: [{ name: "DP Flow / Orifice Sizing", path: "/dp-flow-calculator" }],
    guides: [
      { title: "Differential Pressure Flow Calculator: DP Transmitter 4–20mA to Flow Rate", slug: "differential-pressure-flow-transmitter-calculation-guide" },
    ],
    tags: ["mechanical", "ASME", "flow", "orifice", "measurement", "differential pressure"],
    domain: "mechanical",
  },

  /* ── Civil / Structural ── */
  {
    code: "IBC 2021",
    title: "International Building Code",
    publisher: "ICC",
    edition: "2021",
    scope: "Governing US building code — structural loads, occupancy classification, construction types, adopts ASCE 7/ACI 318/AISC 360 by reference.",
    keyArticles: "Ch 16 Structural design loads; Ch 18 Soils/foundations; §1806 Allowable bearing pressures; §1810 Deep foundations",
    tools: [
      { name: "Post Footing Calculator", path: "/carpenter-post-footing" },
      { name: "Wall Framing Calculator", path: "/wall-framing-calculator" },
      { name: "Foundation Settlement", path: "/foundation-settlement" },
      { name: "Beam Calculator", path: "/beam-calculator" },
      { name: "Earthwork Volume", path: "/earthwork-volume" },
    ],
    guides: [
      { title: "Simply Supported Beam Calculator: Deflection, Shear & Moment Without FEA", slug: "simply-supported-beam-calculator" },
      { title: "ACI 211.1 Concrete Mix Design: Water-Cement Ratio & 28-Day Strength", slug: "aci-211-concrete-mix-design" },
      { title: "Terzaghi Bearing Capacity: Strip, Square & Circular Footing Formulas", slug: "terzaghi-bearing-capacity-calculator" },
      { title: "Retaining Wall Stability: Overturning, Sliding & Bearing Checks Explained", slug: "retaining-wall-stability-calculator" },
    ],
    tags: ["civil", "structural", "IBC", "building code", "ICC", "loads"],
    domain: "civil",
  },
  {
    code: "ASCE 7-22",
    title: "Minimum Design Loads and Associated Criteria for Buildings and Other Structures",
    publisher: "ASCE",
    edition: "2022",
    scope: "Dead, live, wind, snow, seismic, and flood loads. Seismic design categories, MCE spectral accelerations, load combinations.",
    keyArticles: "Ch 11–12 Seismic; Ch 26–27 Wind; Ch 7 Snow; §2.3 LRFD combinations; §2.4 ASD combinations",
    tools: [
      { name: "Seismic Hazard Calculator", path: "/seismic-hazard" },
      { name: "Foundation Settlement", path: "/foundation-settlement" },
      { name: "Retaining Wall Design", path: "/retaining-wall" },
      { name: "Earthwork Volume", path: "/earthwork-volume" },
      { name: "Precipitation IDF", path: "/precipitation-idf" },
    ],
    guides: [
      { title: "Simply Supported Beam Calculator: Deflection, Shear & Moment Without FEA", slug: "simply-supported-beam-calculator" },
      { title: "Retaining Wall Stability: Overturning, Sliding & Bearing Checks Explained", slug: "retaining-wall-stability-calculator" },
      { title: "Manning's Equation for Stormwater Engineers: Flow, Velocity & Channel Slope", slug: "mannings-equation-stormwater-calculator" },
    ],
    tags: ["civil", "structural", "ASCE", "seismic", "wind", "snow", "loads"],
    domain: "civil",
  },
  {
    code: "ACI 318-19",
    title: "Building Code Requirements for Structural Concrete",
    publisher: "ACI",
    edition: "2019",
    scope: "Reinforced concrete design — beam/column flexure, shear, axial, footings, slabs, development lengths, seismic detailing.",
    keyArticles: "Ch 22 Sectional strength; Ch 26 Construction docs; Ch 18 Seismic; §25 Reinforcement limits",
    tools: [
      { name: "Concrete Mix Design", path: "/concrete-mix-design" },
      { name: "Beam Calculator", path: "/beam-calculator" },
      { name: "Retaining Wall Design", path: "/retaining-wall" },
    ],
    guides: [
      { title: "ACI 211.1 Concrete Mix Design: Water-Cement Ratio & 28-Day Strength", slug: "aci-211-concrete-mix-design" },
      { title: "Retaining Wall Stability: Overturning, Sliding & Bearing Checks Explained", slug: "retaining-wall-stability-calculator" },
      { title: "Simply Supported Beam Calculator: Deflection, Shear & Moment Without FEA", slug: "simply-supported-beam-calculator" },
    ],
    tags: ["civil", "structural", "ACI", "concrete", "reinforced", "design"],
    domain: "civil",
  },
  {
    code: "AISC 360-22",
    title: "Specification for Structural Steel Buildings",
    publisher: "AISC",
    edition: "2022",
    scope: "LRFD/ASD steel design — compression, tension, flexure, shear, combined loading, connections, stability.",
    keyArticles: "Ch E Column compression (KL/r); Ch F Flexure; Ch C Stability; App 7 Direct analysis",
    tools: [
      { name: "Column Buckling Calculator", path: "/column-buckling" },
      { name: "AISC Steel Properties", path: "/steel-section-properties" },
      { name: "Beam Calculator", path: "/beam-calculator" },
    ],
    guides: [
      { title: "Simply Supported Beam Calculator: Deflection, Shear & Moment Without FEA", slug: "simply-supported-beam-calculator" },
    ],
    tags: ["civil", "structural", "AISC", "steel", "column", "buckling", "LRFD"],
    domain: "civil",
  },
  {
    code: "IRC 2021",
    title: "International Residential Code",
    publisher: "ICC",
    edition: "2021",
    scope: "One- and two-family dwellings — framing, foundations, stairs, rafters, joist spans, header sizing, egress requirements.",
    keyArticles: "§R311.7 Stairs; §R802 Roof framing; §R502 Floor framing; §R602 Wall framing; §R403 Footings",
    tools: [
      { name: "Stair Calculator", path: "/carpenter-stair-calculator" },
      { name: "Rafter Calculator", path: "/carpenter-rafter-calculator" },
      { name: "Wall Framing Calculator", path: "/wall-framing-calculator" },
      { name: "Joist Notching & Boring", path: "/carpenter-joist-boring" },
      { name: "Board Feet Calculator", path: "/carpenter-board-feet" },
      { name: "Paint Coverage Calculator", path: "/carpenter-paint-calculator" },
    ],
    guides: [
      { title: "IRC 2021: Foundation Requirements, Wall Framing Span Tables & IECC Energy Code", slug: "irc-2021-residential-building-code-guide" },
    ],
    tags: ["civil", "residential", "IRC", "framing", "stairs", "rafters"],
    domain: "civil",
  },
  {
    code: "AWC NDS 2018",
    title: "National Design Specification for Wood Construction",
    publisher: "AWC",
    edition: "2018",
    scope: "Allowable stress design of wood members — sawn lumber, glulam, LVL, connections, fastener withdrawal and lateral loads.",
    keyArticles: "Ch 3 Design provisions; Ch 8 Bolts; Ch 9 Lag screws (withdrawal W'); §G2 Specific gravity",
    tools: [
      { name: "Structural Fastener Torque", path: "/carpenter-fastener-torque" },
      { name: "Post Footing Calculator", path: "/carpenter-post-footing" },
      { name: "Board Feet Calculator", path: "/carpenter-board-feet" },
    ],
    guides: [
      { title: "AWC NDS 2018: Adjustment Factors, Sawn Lumber Values & Lag Screw Connections", slug: "awc-nds-2018-wood-construction-standard" },
    ],
    tags: ["civil", "structural", "wood", "NDS", "fastener", "lag screw"],
    domain: "civil",
  },

  /* ── HVAC ── */
  {
    code: "ASHRAE 62.1-2022",
    title: "Ventilation and Acceptable Indoor Air Quality in Residential Buildings",
    publisher: "ASHRAE",
    edition: "2022",
    scope: "Minimum outdoor air rates, ventilation zone equations, IAQ procedure, system design for commercial buildings.",
    keyArticles: "§6.2 Ventilation rate procedure; Table 6-1 Breathing zone OA rates; §5.6 Recirculation",
    tools: [
      { name: "CFM & ACH Calculator", path: "/hvac-cfm-calculator" },
      { name: "HVAC Cooling Load", path: "/hvac-cooling-load" },
    ],
    guides: [
      { title: "Psychrometric Calculator: HVAC Humidity, Enthalpy & Dew Point (ASHRAE)", slug: "psychrometric-calculator-hvac-humidity-enthalpy-ashrae" },
    ],
    tags: ["HVAC", "ASHRAE", "ventilation", "IAQ", "CFM", "outdoor air"],
    domain: "hvac",
  },
  {
    code: "ASHRAE 62.2-2022",
    title: "Ventilation and Acceptable Indoor Air Quality in Residential Buildings",
    publisher: "ASHRAE",
    edition: "2022",
    scope: "Whole-building ventilation rates for single-family and low-rise multifamily residences — fan airflow sizing.",
    keyArticles: "§4.1 Whole-building ventilation; §4.4 Airflow rate formula (7.5 × Nbr + 0.03 × Afl)",
    tools: [{ name: "CFM & ACH Calculator", path: "/hvac-cfm-calculator" }],
    guides: [
      { title: "ASHRAE 62.2-2022: Whole-House Ventilation CFM Formula and Local Exhaust", slug: "ashrae-62-2-2022-residential-ventilation-guide" },
    ],
    tags: ["HVAC", "ASHRAE", "residential", "ventilation", "whole-building"],
    domain: "hvac",
  },
  {
    code: "ASHRAE 90.1-2022",
    title: "Energy Standard for Sites and Buildings Except Low-Rise Residential Buildings",
    publisher: "ASHRAE",
    edition: "2022",
    scope: "Energy efficiency requirements — HVAC system selection, equipment efficiency minimums (SEER/EER/COP), lighting power density.",
    keyArticles: "§6.4 HVAC equipment efficiency; §6.5 System controls; Appendix G Performance rating method",
    tools: [
      { name: "HVAC Cooling Load", path: "/hvac-cooling-load" },
      { name: "Economizer Analysis", path: "/economizer-analysis" },
      { name: "Cooling Tower Sizing", path: "/cooling-tower-sizing" },
      { name: "Chilled Water System", path: "/chilled-water-system" },
    ],
    guides: [
      { title: "ASHRAE Thermal Data Center Guidelines: A-class Envelopes Explained", slug: "ashrae-data-center-thermal-guidelines" },
      { title: "Psychrometric Calculator: HVAC Humidity, Enthalpy & Dew Point (ASHRAE)", slug: "psychrometric-calculator-hvac-humidity-enthalpy-ashrae" },
    ],
    tags: ["HVAC", "ASHRAE", "energy", "efficiency", "EER", "SEER"],
    domain: "hvac",
  },
  {
    code: "SMACNA HVAC Duct Design Manual (2006)",
    title: "HVAC Duct Construction Standards — Metal and Flexible (4th ed)",
    publisher: "SMACNA",
    edition: "2006",
    scope: "Duct pressure classifications, gauge selection, reinforcement, fitting pressure loss coefficients, joint construction.",
    keyArticles: "Ch 2 Equal friction method; Table 2-1 Fitting EL values; Ch 5 Gauge tables",
    tools: [
      { name: "Duct Sizing Calculator", path: "/hvac-duct-sizing" },
      { name: "Duct Static Pressure Drop", path: "/hvac-duct-pressure-drop" },
      { name: "Fan Sizing Calculator", path: "/fan-sizing" },
    ],
    guides: [
      { title: "SMACNA Duct Design Manual: Velocity Limits, Equal Friction & Pressure Class", slug: "smacna-hvac-duct-design-manual-duct-sizing-guide" },
    ],
    tags: ["HVAC", "SMACNA", "duct", "air distribution", "sheet metal"],
    domain: "hvac",
  },
  {
    code: "ACCA Manual J (8th ed)",
    title: "Residential Load Calculation",
    publisher: "ACCA",
    edition: "8th ed",
    scope: "Room-by-room residential cooling/heating load calculation — design temperatures, CLF, wall/glass heat gain factors.",
    keyArticles: "Ch 7 Cooling load; Ch 8 Heating load; Table 4A Design temperatures; Table 3A CLF values",
    tools: [{ name: "HVAC Cooling Load", path: "/hvac-cooling-load" }],
    guides: [
      { title: "ACCA Manual J: Cooling and Heating Load Calculations — Why Oversizing Fails", slug: "acca-manual-j-residential-cooling-load-calculation" },
    ],
    tags: ["HVAC", "ACCA", "cooling load", "residential", "Manual J"],
    domain: "hvac",
  },
  {
    code: "SMACNA Sheet Metal and Air Conditioning Manual",
    title: "Sheet Metal Fabrication Standards",
    publisher: "SMACNA",
    edition: "1st ed",
    scope: "Bend allowance, K-factors, gauge tables for galvanized steel, stainless steel, aluminum, copper fabrication.",
    keyArticles: "Ch 3 Bend allowance formulae; Table 5 Gauge thickness; Table 6 Material K-factors",
    tools: [{ name: "Sheet Metal Bend Allowance", path: "/hvac-bend-allowance" }],
    guides: [
      { title: "SMACNA Duct Construction Standards: Gauge, Seam Types & Reinforcement", slug: "smacna-sheet-metal-fabrication-guide" },
    ],
    tags: ["HVAC", "SMACNA", "sheet metal", "bend allowance", "fabrication"],
    domain: "hvac",
  },
  {
    code: "EPA 608",
    title: "Certification Requirements for Technicians Who Service, Maintain, Repair, or Dispose of Appliances",
    publisher: "EPA",
    edition: "Current (40 CFR §82)",
    scope: "Refrigerant handling rules, recovery requirements, approved refrigerants, phase-down schedule (AIM Act).",
    keyArticles: "§82.32 Refrigerant certification; §82.154 Prohibited purchases; Appendix A Refrigerant list",
    tools: [{ name: "Refrigerant Saturation Chart", path: "/hvac-refrigerant-saturation" }],
    guides: [
      { title: "EPA 608: Refrigerant Certification Types and the Venting Prohibition Explained", slug: "epa-608-refrigerant-certification-handling" },
    ],
    tags: ["HVAC", "EPA", "refrigerant", "608 certification", "R-410A", "R-454B"],
    domain: "hvac",
  },

  /* ── Oil & Gas / Process ── */
  {
    code: "API RP 14E (1991)",
    title: "Recommended Practice for Design and Installation of Offshore Production Platform Piping Systems",
    publisher: "API",
    edition: "5th ed (1991)",
    scope: "Erosional velocity limit: Ve = C / √ρm. C = 100 (continuous), 125 (intermittent). Still widely used for sizing.",
    keyArticles: "§2.4 Erosional velocity (Ve = C/√ρ); §2.3 Pressure loss; §2.5 Liquid slugging",
    tools: [
      { name: "Darcy-Weisbach Pressure Drop", path: "/pipeline-pressure-drop" },
      { name: "Water Supply Pipe Sizing", path: "/pipefitter-pipe-sizing" },
      { name: "Pump Calculator", path: "/pump-calculator" },
      { name: "Wellhead Gas-to-Power", path: "/wellhead-gas-to-power" },
    ],
    guides: [
      { title: "Hazen-Williams vs Darcy-Weisbach: Which Pipe Flow Formula to Use", slug: "hazen-williams-vs-darcy-weisbach" },
      { title: "API Gravity: Crude Oil Density & Classification Guide", slug: "api-gravity-crude-oil-density-classification-guide" },
    ],
    tags: ["oil & gas", "API", "erosional velocity", "pipeline", "offshore", "sizing"],
    domain: "oilgas",
  },
  {
    code: "API 2000 (7th ed, 2014)",
    title: "Venting Atmospheric and Low-Pressure Storage Tanks",
    publisher: "API",
    edition: "7th ed (2014)",
    scope: "Normal and emergency venting requirements for atmospheric storage tanks — thermal breathing, liquid movement, fire exposure.",
    keyArticles: "§4.3 Normal venting; §4.4 Emergency venting; §5.3 Fire case; Annex A Worked examples",
    tools: [{ name: "PSV Sizing Calculator", path: "/psv-sizing" }],
    guides: [
      { title: "API 2000: Storage Tank Venting — Inbreathing, Outbreathing & Emergency Venting", slug: "api-2000-storage-tank-venting-conservation-vents" },
    ],
    tags: ["oil & gas", "API", "tank", "venting", "storage", "atmospheric"],
    domain: "oilgas",
  },
  {
    code: "DOT 49 CFR 192",
    title: "Transportation of Natural and Other Gas by Pipeline: Minimum Federal Safety Standards",
    publisher: "PHMSA",
    edition: "2024",
    scope: "Natural gas pipeline design pressure (Barlow's formula), location classes, MAOP, cathodic protection, leak detection.",
    keyArticles: "§192.105 Design pressure (Barlow's); §192.111 Location class; §192.455 Cathodic protection",
    tools: [
      { name: "Pipe Wall Thickness", path: "/pipe-wall-thickness" },
      { name: "Darcy-Weisbach Pressure Drop", path: "/pipeline-pressure-drop" },
    ],
    guides: [
      { title: "Hazen-Williams vs Darcy-Weisbach: Which Pipe Flow Formula to Use", slug: "hazen-williams-vs-darcy-weisbach" },
      { title: "Gas Compressibility Z-Factor: Hall-Yarborough Method Explained", slug: "gas-compressibility-z-factor-hall-yarborough-guide" },
    ],
    tags: ["oil & gas", "DOT", "pipeline", "natural gas", "MAOP", "Barlow"],
    domain: "oilgas",
  },
  {
    code: "DOT 49 CFR 195",
    title: "Transportation of Hazardous Liquids by Pipeline",
    publisher: "PHMSA",
    edition: "2024",
    scope: "Liquid pipeline design, pressure testing (1.25× MAOP), cathodic protection, leak detection, integrity management.",
    keyArticles: "§195.106 Maximum operating pressure; §195.304 Test pressure; §195.571 Cathodic protection",
    tools: [
      { name: "Pipe Wall Thickness", path: "/pipe-wall-thickness" },
      { name: "API Gravity Converter", path: "/api-gravity-converter" },
    ],
    guides: [
      { title: "API Gravity: Crude Oil Density & Classification Guide", slug: "api-gravity-crude-oil-density-classification-guide" },
    ],
    tags: ["oil & gas", "DOT", "pipeline", "hazardous liquids", "MAOP"],
    domain: "oilgas",
  },
  {
    code: "DOT 49 CFR 172",
    title: "Hazardous Materials Table — RAM Classification, Labeling, and Placarding",
    publisher: "PHMSA / DOT",
    edition: "Current",
    scope: "Radioactive material (RAM) labeling and placarding for transport: White-I (TI=0, surface ≤0.5 mrem/h), Yellow-II (TI≤1.0, surface ≤50 mrem/h), Yellow-III (TI≤10, surface ≤200 mrem/h). Exclusive use shipment requirements when TI>10. Placarding required when total TI on vehicle ≥50.",
    keyArticles: "§172.403 Radioactive materials; §172.436–172.440 Labeling (White-I/Yellow-II/Yellow-III); §172.500–172.556 Placarding requirements",
    tools: [
      { name: "RAM Transport Index Calculator", path: "/transport-index-calculator" },
      { name: "Waste Classification (10 CFR 61)", path: "/waste-classification" },
    ],
    guides: [
      { title: "DOT RAM Transport Index Calculator: White-I vs Yellow-II vs Yellow-III Label Selection", slug: "dot-49-cfr-172-ram-transport-index-label-category" },
    ],
    tags: ["nuclear D&D", "DOT", "transport", "RAM", "Transport Index", "radioactive material", "shipping", "labeling"],
    domain: "nuclear",
  },
  {
    code: "DOT 49 CFR 173.403–173.469",
    title: "RAM Packages: A1/A2 Activity Limits, Type A/B, Excepted and Fissile",
    publisher: "PHMSA / DOT",
    edition: "Current",
    scope: "Radioactive material package type selection from activity and A1/A2 limits: Excepted (activity < A2/1000), Type A (activity ≤ A2 normal form or ≤ A1 special form), Type B (activity > A2). A1/A2 table for 300+ radionuclides in §173.431. Fissile material Criticality Safety Index (CSI) requirements.",
    keyArticles: "§173.403 Definitions (TI, A1, A2, special form, normal form); §173.421 Excepted packages; §173.431 Table A1/A2 values; §173.432 Type A quantity; §173.433 Type B quantity; §173.451 Fissile material",
    tools: [
      { name: "RAM Transport Index Calculator", path: "/transport-index-calculator" },
      { name: "Specific Activity Calculator", path: "/specific-activity-calculator" },
    ],
    guides: [
      { title: "A1 vs A2 Activity Limits: Choosing Type A vs Type B RAM Packaging for D&D Waste Shipments", slug: "dot-49-cfr-173-a1-a2-activity-limits-type-a-type-b-packages" },
    ],
    tags: ["nuclear D&D", "DOT", "RAM", "A1 A2", "Type A", "Type B", "Excepted", "fissile", "package type"],
    domain: "nuclear",
  },
  {
    code: "Crane TP-410 (2009)",
    title: "Flow of Fluids Through Valves, Fittings, and Pipe",
    publisher: "Crane Co.",
    edition: "2009",
    scope: "K-factor method for fitting pressure losses, compressible flow, steam tables, two-phase flow — the industry standard handbook.",
    keyArticles: "Section 2 Darcy-Weisbach; Section 3 K-factors for fittings; Section 4 Compressible flow; Appendix Steam properties",
    tools: [
      { name: "Darcy-Weisbach Pressure Drop", path: "/pipeline-pressure-drop" },
      { name: "Steam Pipe Sizing", path: "/steam-pipe-sizing" },
      { name: "Pump Calculator", path: "/pump-calculator" },
    ],
    guides: [
      { title: "Hazen-Williams vs Darcy-Weisbach: Which Pipe Flow Formula to Use", slug: "hazen-williams-vs-darcy-weisbach" },
      { title: "Differential Pressure Flow Calculator: DP Transmitter 4–20mA to Flow Rate", slug: "differential-pressure-flow-transmitter-calculation-guide" },
    ],
    tags: ["oil & gas", "flow", "pressure drop", "Crane", "K-factor", "steam"],
    domain: "oilgas",
  },

  /* ── Safety ── */
  {
    code: "OSHA 29 CFR 1910.1000",
    title: "Air Contaminants — Table Z-1 Permissible Exposure Limits",
    publisher: "OSHA",
    edition: "Current",
    scope: "PEL table for 500+ substances including H2S (20 ppm TWA, 50 ppm ceiling), dusts, fumes, mists.",
    keyArticles: "Table Z-1 PEL by substance; §1910.1000(b) PEL definitions; §1910.1000(d) Determination of exposures",
    tools: [
      { name: "H2S Safety Calculator", path: "/h2s-safety-calculator" },
      { name: "WBGT Heat Stress", path: "/wbgt-heat-stress" },
    ],
    guides: [
      { title: "OSHA Table Z-1 PELs: H2S, Dusts, and 500+ Substances — PEL vs TLV vs REL", slug: "osha-pel-table-z1-air-contaminants-1910-1000" },
    ],
    tags: ["safety", "OSHA", "H2S", "PEL", "exposure limits", "air contaminants"],
    domain: "safety",
  },
  {
    code: "OSHA 29 CFR 1910.119",
    title: "Process Safety Management of Highly Hazardous Chemicals",
    publisher: "OSHA",
    edition: "Current",
    scope: "PSM elements: PHA, P&ID review, operating procedures, MOC, incident investigation — for processes with >10,000 lb listed chemicals.",
    keyArticles: "§1910.119(e) PHA; §1910.119(f) Operating procedures; §1910.119(l) MOC; Appendix A Threshold quantities",
    tools: [
      { name: "H2S Safety Calculator", path: "/h2s-safety-calculator" },
      { name: "HAZOP Worksheet", path: "/hazop-worksheet" },
      { name: "Bow-Tie Risk Analyzer", path: "/bow-tie-analyzer" },
      { name: "API 754 Process Classifier", path: "/api-754-classifier" },
    ],
    guides: [
      { title: "OSHA PSM (29 CFR 1910.119): What Each of the 14 Elements Requires", slug: "osha-psm-1910-119-process-safety-management-guide" },
    ],
    tags: ["safety", "OSHA", "PSM", "hazardous chemicals", "PHA", "MOC"],
    domain: "safety",
  },
  {
    code: "OSHA 29 CFR 1910.134",
    title: "Respiratory Protection",
    publisher: "OSHA",
    edition: "Current",
    scope: "Respiratory protection program requirements for general industry: APF table (N95 APF=10, full-face APF=50, PAPR hood APF=1000, SCBA APF=10000), fit testing (qualitative/quantitative), medical evaluation, cartridge change schedules, IDLH atmosphere requirements.",
    keyArticles: "§1910.134(c) Written program; §1910.134(d) Selection — APF and MUC; §1910.134(e) Medical evaluation; §1910.134(f) Fit testing; §1910.134(h) Maintenance; Table I — APF by respirator type",
    tools: [
      { name: "Respiratory Protection Advisor", path: "/respiratory-protection-advisor" },
      { name: "Air Sample Calculator", path: "/air-sample-calculator" },
      { name: "DAC Calculator", path: "/dac-calculator" },
    ],
    guides: [
      { title: "DAC Fraction → Required APF: Respiratory Protection Selection for Radiological Work Sites", slug: "respiratory-protection-radiological-work-osha-1910-134" },
    ],
    tags: ["safety", "OSHA", "respiratory protection", "APF", "PAPR", "SCBA", "nuclear D&D", "air monitoring"],
    domain: "safety",
  },
  {
    code: "OSHA 29 CFR 1910.147",
    title: "The Control of Hazardous Energy (Lockout/Tagout)",
    publisher: "OSHA",
    edition: "Current",
    scope: "LOTO procedures for servicing and maintenance of machines and equipment — energy isolation, verification, group lockout.",
    keyArticles: "§1910.147(c) Written program; §1910.147(d) Energy control procedure; §1910.147(f) Group lockout",
    tools: [
      { name: "Arc Flash Calculator", path: "/arc-flash-calculator" },
      { name: "Motor Starting Analysis", path: "/motor-starting-analysis" },
    ],
    guides: [
      { title: "OSHA Lockout/Tagout (29 CFR 1910.147): Writing an Energy Control Procedure That Passes Inspection", slug: "osha-loto-1910-147-lockout-tagout-energy-control" },
    ],
    tags: ["safety", "OSHA", "LOTO", "lockout", "tagout", "hazardous energy"],
    domain: "safety",
  },
  {
    code: "OSHA 29 CFR 1926",
    title: "Safety and Health Regulations for Construction",
    publisher: "OSHA",
    edition: "Current",
    scope: "Construction site safety — excavation/trenching, scaffolding, fall protection, electrical, PPE requirements.",
    keyArticles: "§1926 Subpart P Excavations; §1926 Subpart M Fall protection; §1926 Subpart K Electrical",
    tools: [
      { name: "Foundation Settlement", path: "/foundation-settlement" },
      { name: "Retaining Wall Stability", path: "/soil-bearing-capacity" },
    ],
    guides: [
      { title: "OSHA 1926: Fall Protection, Excavation, Scaffolding & OSHA 300 Log", slug: "osha-1926-construction-safety-standards-guide" },
    ],
    tags: ["safety", "OSHA", "construction", "excavation", "fall protection"],
    domain: "safety",
  },
  {
    code: "ANSI/ASSP Z10.0-2019",
    title: "Occupational Health and Safety Management Systems",
    publisher: "ANSI/ASSP",
    edition: "2019",
    scope: "OHS management system framework — risk assessment, hierarchy of controls, management review, continual improvement.",
    keyArticles: "§5.1 Hazard identification; §5.2 Risk assessment; §5.3 Hierarchy of controls; §6 Implementation",
    tools: [{ name: "ALARA Calculator", path: "/alara-calculator" }],
    guides: [
      { title: "ANSI/ASSP Z10.0: OHSMS PDCA Framework, VPP Alignment & ISO 45001 Comparison", slug: "ansi-assp-z10-occupational-health-safety-management" },
    ],
    tags: ["safety", "ANSI", "OSHA", "management system", "risk", "hierarchy of controls"],
    domain: "safety",
  },
  {
    code: "API RP 505 (1997)",
    title: "Recommended Practice for Classification of Locations for Electrical Installations at Petroleum Facilities Classified as Class I, Division 1 and Division 2",
    publisher: "API",
    edition: "1st ed (1997)",
    scope: "Hazardous area classification for petroleum facilities — H2S release scenarios, zone definitions, equipment selection.",
    keyArticles: "Ch 3 Area classification; Ch 4 H2S release scenarios; Ch 5 Zone boundaries",
    tools: [{ name: "H2S Safety Calculator", path: "/h2s-safety-calculator" }],
    guides: [
      { title: "API RP 505: Area Classification, Class I Division 1/2 & Gas Detection at Petroleum Facilities", slug: "api-rp-505-h2s-detection-gas-detection-guide" },
    ],
    tags: ["safety", "API", "H2S", "hazardous area", "classification", "petroleum"],
    domain: "safety",
  },

  /* ── Cybersecurity / ICS ── */
  {
    code: "NIST SP 800-171 Rev 3",
    title: "Protecting Controlled Unclassified Information in Nonfederal Systems",
    publisher: "NIST",
    edition: "Rev 3 (2024)",
    scope: "110 security requirements in 14 families for CUI protection — basis for CMMC Level 2 assessment.",
    keyArticles: "3.1 Access control; 3.3 Audit; 3.13 System/comm protection; 3.14 System integrity",
    tools: [{ name: "NIST 171 Compliance Tracker", path: "/nist-800-171" }],
    guides: [
      { title: "NIST 800-171 Self-Assessment Guide: Scoring All 110 Requirements", slug: "nist-800-171-self-assessment-guide" },
    ],
    tags: ["cybersecurity", "NIST", "CUI", "CMMC", "800-171", "FedRAMP"],
    domain: "cybersecurity",
  },
  {
    code: "NIST SP 800-82 Rev 3",
    title: "Guide to Operational Technology Security",
    publisher: "NIST",
    edition: "Rev 3 (2023)",
    scope: "OT/ICS/SCADA security — threat landscape, network segmentation, patching, OT incident response.",
    keyArticles: "Ch 5 ICS threats; Ch 6 ICS risk management; Ch 6.2 Network architecture; Appendix C Security controls",
    tools: [
      { name: "G-Code Security Scanner", path: "/machinist-gcode-scanner" },
      { name: "CI Pipeline Analyzer", path: "/ci-pipeline" },
      { name: "Port Risk Reference", path: "/port-risk" },
      { name: "Modbus RTU Timing", path: "/modbus-rtu-timing" },
    ],
    guides: [
      { title: "NIST 800-82 Rev 3: Securing ICS, SCADA, and OT Networks", slug: "nist-sp-800-82-ics-scada-cybersecurity-guide" },
    ],
    tags: ["cybersecurity", "NIST", "OT", "ICS", "SCADA", "industrial"],
    domain: "cybersecurity",
  },
  {
    code: "IEC 62443-3-3 (2013)",
    title: "Industrial Automation and Control Systems Security — System Security Requirements and Security Levels",
    publisher: "IEC",
    edition: "2013",
    scope: "SL 1–4 security levels, 7 foundational requirements (FR), countermeasures for ICS/SCADA network zones.",
    keyArticles: "§6 Foundational requirements; §7 System requirements (SR 1.x–7.x); Appendix A SL mapping",
    tools: [
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "CVSS Calculator", path: "/cvss-calculator" },
    ],
    guides: [
      { title: "IEC 62443-3-3: Security Levels, Zone and Conduit Model for OT Networks", slug: "iec-62443-3-3-industrial-automation-security-guide" },
    ],
    tags: ["cybersecurity", "IEC", "ICS", "security level", "SCADA", "foundational requirements"],
    domain: "cybersecurity",
  },
  {
    code: "NERC CIP v6",
    title: "Critical Infrastructure Protection Standards",
    publisher: "NERC",
    edition: "v6",
    scope: "Cybersecurity for bulk electric system — asset identification (CIP-002), system security management (CIP-007), incident reporting (CIP-008).",
    keyArticles: "CIP-002 BES asset ID; CIP-005 ESP/EAP; CIP-007 System security; CIP-010 Config management",
    tools: [{ name: "NIST 171 Compliance Tracker", path: "/nist-800-171" }],
    guides: [
      { title: "NERC CIP v6: BES Cyber Assets, ESP Requirements & Compliance Obligations", slug: "nerc-cip-v6-critical-infrastructure-protection" },
    ],
    tags: ["cybersecurity", "NERC", "CIP", "power grid", "BES", "utility"],
    domain: "cybersecurity",
  },
  {
    code: "NIST CSF 2.0",
    title: "Cybersecurity Framework 2.0",
    publisher: "NIST",
    edition: "Feb 2024",
    scope: "6-function framework for enterprise, OT, and AI cybersecurity governance. NEW in 2.0: GOVERN function (organizational context, risk strategy, supply chain, AI/third-party risk). Tiers 1–4: Partial → Risk Informed → Repeatable → Adaptive. Mandatory baseline for federal systems (EO 14028). CISA target: Tier 4 for critical infrastructure.",
    keyArticles: "GV Govern (NEW — AI governance, supply chain, policy); ID Identify; PR Protect; DE Detect; RS Respond; RC Recover. GV.SC covers AI vendor/model supply chain risk.",
    tools: [
      { name: "NIST CSF 2.0 Maturity Assessor", path: "/nist-csf-assessment" },
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "IEC 62443 SL Assessor", path: "/iec62443-sl-assessor" },
      { name: "NIST AI RMF Scorer", path: "/nist-ai-rmf" },
      { name: "CVSS Calculator", path: "/cvss-calculator" },
      { name: "HTTP Security Headers", path: "/http-security-headers" },
    ],
    guides: [
      { title: "CVSS v3 Score Calculator: Vulnerability Scoring Explained", slug: "cvss-v3-score-calculator-guide" },
      { title: "Password Entropy & Crack Time: What '99.9% Secure' Actually Means", slug: "password-entropy-crack-time-guide" },
    ],
    tags: ["cybersecurity", "NIST", "CSF", "risk management", "framework", "AI governance", "data center", "OT"],
    domain: "cybersecurity",
  },
  {
    code: "10 CFR 73.54",
    title: "Protection of Digital Computer and Communication Systems and Networks",
    publisher: "NRC",
    edition: "Current",
    scope: "NRC cyber security requirement for nuclear power plant licensees. Requires high assurance that all Critical Digital Assets (CDAs) are protected against cyber attacks up to and including the Design Basis Threat. CDAs include any digital system that performs safety, security, or emergency preparedness functions — or could adversely affect them if compromised.",
    keyArticles: "§73.54(a)(1) CDA definition — 5-criteria test; §73.54(c) Cyber Security Plan change notification (30-day advance); §73.54(e) Annual testing; RG 5.71 §C.1 CDA determination; RG 5.71 §C.3 Security Levels 1–4; RG 5.71 §C.4 Required controls",
    tools: [
      { name: "10 CFR 73.54 CDA Screener", path: "/nuclear-cyber-screener" },
      { name: "IEC 62443 SL Assessor", path: "/iec62443-sl-assessor" },
      { name: "NIST CSF 2.0 Maturity Assessor", path: "/nist-csf-assessment" },
    ],
    guides: [
      { title: "10 CFR 73.54 CDA Determination: Nuclear Facility Cyber Security Level Assignment", slug: "10-cfr-73-54-cda-determination-nuclear-cyber-security" },
    ],
    tags: ["nuclear D&D", "NRC", "cybersecurity", "CDA", "nuclear cyber", "10 CFR 73.54", "critical digital asset"],
    domain: "cybersecurity",
  },
  {
    code: "NIST AI RMF 1.0",
    title: "AI Risk Management Framework",
    publisher: "NIST",
    edition: "Jan 2023",
    scope: "Voluntary framework for managing AI risks across the AI system lifecycle. 4 functions: GOVERN (policies, roles, risk tolerance), MAP (context, use cases, risk identification), MEASURE (testing, bias detection, AI security testing per SP 800-218A), MANAGE (response plans, decommissioning, continuous improvement). Used by federal agencies per EO 14110 (Oct 2023) and OMB M-24-10.",
    keyArticles: "GOVERN: GV-1.1 Policy, GV-4.1 Supply Chain, GV-6.1 Regulatory compliance; MAP: MP-4.1 EU AI Act classification; MEASURE: MS-2.6 AI security testing (prompt injection, model evasion, data poisoning); MANAGE: MG-2.2 AI incident response",
    tools: [
      { name: "NIST AI RMF Governance Scorer", path: "/nist-ai-rmf" },
      { name: "NIST CSF 2.0 Maturity Assessor", path: "/nist-csf-assessment" },
    ],
    guides: [
      { title: "NIST AI RMF 1.0: AI Governance for Data Centers and Nuclear Facilities", slug: "nist-ai-rmf-governance-data-center-nuclear" },
    ],
    tags: ["cybersecurity", "AI governance", "NIST", "AI RMF", "data center AI", "nuclear AI", "EU AI Act", "ISO 42001"],
    domain: "cybersecurity",
  },
  {
    code: "ISO/IEC 42001:2023",
    title: "AI Management Systems (AIMS)",
    publisher: "ISO/IEC",
    edition: "2023",
    scope: "International standard for establishing, implementing, maintaining, and continually improving an AI Management System. Clause structure maps to NIST AI RMF: Clause 4 (Context) → GOVERN, Clause 6 (Risk/Opportunity) → MAP, Clause 9 (Performance Evaluation) → MEASURE, Clause 10 (Improvement) → MANAGE. Required for AI governance certification.",
    keyArticles: "Clause 4 Org context; Clause 5 Leadership AI policy; Clause 6 Planning (AI risk); Clause 7 Support (resources, competence); Clause 8 Operation; Clause 9 Performance evaluation; Annex A AI use case controls; Annex B Sector-specific guidance",
    tools: [
      { name: "NIST AI RMF Governance Scorer", path: "/nist-ai-rmf" },
    ],
    guides: [
      { title: "ISO 42001 vs NIST AI RMF: AI Governance Certification Pathway", slug: "iso-42001-nist-ai-rmf-ai-governance-certification" },
    ],
    tags: ["cybersecurity", "AI governance", "ISO", "AIMS", "AI management system", "certification"],
    domain: "cybersecurity",
  },
  {
    code: "NIST FIPS 180-4",
    title: "Secure Hash Standard (SHS)",
    publisher: "NIST",
    edition: "2015",
    scope: "SHA-1, SHA-224/256, SHA-384/512 algorithm specifications for data integrity and digital signatures.",
    keyArticles: "§4 SHA-1; §5 SHA-256; §6 SHA-512; Appendix B Example hashes",
    tools: [{ name: "Hash Generator", path: "/hash-generator" }],
    guides: [
      { title: "NIST FIPS 180-4: SHA-256 vs SHA-512 and Why MD5/SHA-1 Are No Longer Acceptable", slug: "nist-fips-180-4-hash-functions-sha-guide" },
    ],
    tags: ["cybersecurity", "NIST", "FIPS", "SHA", "hash", "cryptography"],
    domain: "cybersecurity",
  },

  /* ── Project Controls ── */
  {
    code: "ANSI/EIA-748 (2019)",
    title: "Earned Value Management Systems (EVMS)",
    publisher: "ANSI/EIA",
    edition: "3rd ed (2019)",
    scope: "32 EVM guidelines — BCWS/PV, BCWP/EV, ACWP/AC baselines. Required for US government contracts {'>'} $20M.",
    keyArticles: "Guideline 1–5 Organization; 6–11 Planning/scheduling; 12–15 Accounting; 16–22 Analysis; 27–32 Reporting",
    tools: [
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "EVM Dashboard", path: "/evm-dashboard" },
      { name: "TCPI Calculator", path: "/tcpi-calculator" },
      { name: "EAC Calculator", path: "/eac-calculator" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
    ],
    guides: [
      { title: "ANSI/EIA-748 Earned Value Management: The 32 Guidelines Explained for Nuclear D&D and Capital Projects", slug: "ansi-eia-748-earned-value-management-evms-guide" },
    ],
    tags: ["project controls", "EVM", "EVMS", "earned value", "ANSI", "EIA-748"],
    domain: "projectcontrols",
  },
  {
    code: "PMI PMBOK 7th ed",
    title: "A Guide to the Project Management Body of Knowledge",
    publisher: "PMI",
    edition: "7th ed (2021)",
    scope: "12 principles of project management, 8 performance domains, EVM integration, adaptive/predictive tailoring.",
    keyArticles: "Section 4 EVM metrics; Section 5 Tailoring; Appendix X1 PMBOK evolution",
    tools: [
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
      { name: "Construction Management", path: "/construction-management" },
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "EVM Dashboard", path: "/evm-dashboard" },
      { name: "TCPI Calculator", path: "/tcpi-calculator" },
      { name: "EAC Calculator", path: "/eac-calculator" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
    ],
    guides: [
      { title: "PMBOK 7th Edition: 8 Performance Domains, 12 Principles & the Agile Shift", slug: "pmi-pmbok-7th-edition-performance-domains" },
    ],
    tags: ["project controls", "PMI", "PMBOK", "project management", "EVM"],
    domain: "projectcontrols",
  },
  {
    code: "AACE International RP 18R-97",
    title: "Cost Estimate Classification System",
    publisher: "AACE International",
    edition: "Rev 2016",
    scope: "Class 1–5 cost estimate accuracy (-3%/+3% to -50%/+100%), maturity levels, basis of estimate requirements.",
    keyArticles: "Table 1 Estimate class matrix; §3.2 Accuracy ranges; §4 Preparation effort",
    tools: [
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "Construction Management", path: "/construction-management" },
    ],
    guides: [
      { title: "AACE RP 18R-97: Class 1–5 Cost Estimate Classification System Explained", slug: "aace-rp-18r-97-cost-estimate-classification-system" },
    ],
    tags: ["project controls", "AACE", "cost estimate", "Class 5", "contingency", "Class 1", "Class 2", "basis of estimate"],
    domain: "projectcontrols",
  },

  /* ── Data Center ── */
  {
    code: "TIA-942-B (2017)",
    title: "Telecommunications Infrastructure Standard for Data Centers",
    publisher: "TIA",
    edition: "2017",
    scope: "Tier 1–4 data center infrastructure — concurrently maintainable, fault tolerant, redundancy levels, power/cooling paths.",
    keyArticles: "§7.1 Tier classification; §8 Power systems; §9 Cooling systems; Annex H Tier compliance checklist",
    tools: [
      { name: "Data Center Tier Classifier", path: "/dc-tier-classifier" },
      { name: "DC Redundancy Sizing", path: "/dc-redundancy-sizing" },
      { name: "Rack Capacity Planner", path: "/rack-capacity-planner" },
      { name: "DC Commissioning Planner", path: "/dc-commissioning-planner" },
      { name: "Data Center TCO", path: "/data-center-tco" },
      { name: "DC Grid Feasibility", path: "/dc-grid-feasibility" },
      { name: "Containerized DC Power Balance", path: "/containerized-dc-power-balance" },
      { name: "SLA Uptime Calculator", path: "/sla-uptime" },
    ],
    guides: [
      { title: "TIA-942-B Data Center Tiers 1–4: What Each Classification Actually Requires", slug: "tia-942-b-data-center-tier-1-2-3-4-classification-guide" },
    ],
    tags: ["data center", "TIA", "tier", "redundancy", "fault tolerant"],
    domain: "datacenter",
  },
  {
    code: "ASHRAE TC 9.9 (2021)",
    title: "Thermal Guidelines for Data Processing Environments",
    publisher: "ASHRAE",
    edition: "5th ed (2021)",
    scope: "A1–A4 and W1–W4 thermal envelopes, airside/waterside economizer thresholds, containment strategies.",
    keyArticles: "Ch 4 Thermal envelopes (Table 1); Ch 5 Economizer limits; Ch 6 Psychrometric chart allowables",
    tools: [
      { name: "DC Cooling Calculator", path: "/dc-cooling-calculator" },
      { name: "Data Center PUE", path: "/pue-calculator" },
      { name: "Direct Liquid Cooling", path: "/direct-liquid-cooling" },
      { name: "Chilled Water System", path: "/chilled-water-system" },
      { name: "Cooling Tower Sizing", path: "/cooling-tower-sizing" },
      { name: "Water Consumption Estimator", path: "/water-consumption-estimator" },
      { name: "Economizer Analysis", path: "/economizer-analysis" },
      { name: "Containerized DC Power Balance", path: "/containerized-dc-power-balance" },
    ],
    guides: [
      { title: "ASHRAE TC 9.9: A1–A4 Equipment Classes, Allowable Envelopes, and Free Cooling Implications", slug: "ashrae-tc-9-9-data-center-a1-a4-thermal-envelope-guide" },
    ],
    tags: ["data center", "ASHRAE", "thermal", "cooling", "PUE", "economizer"],
    domain: "datacenter",
  },
  {
    code: "NFPA 110 (2022)",
    title: "Standard for Emergency and Standby Power Systems",
    publisher: "NFPA",
    edition: "2022",
    scope: "Generator sizing, load shed levels (Type 10/60/120), transfer switch requirements, fuel storage for critical facilities.",
    keyArticles: "§5.3 Level of service; §7 Installation requirements; §8.4 Fuel systems; §8.6 Transfer switches",
    tools: [
      { name: "DC Load Bank Sizing", path: "/dc-load-bank-sizing" },
      { name: "Generator Sizing Calculator", path: "/generator-sizing-calculator" },
      { name: "UPS Transfer Time", path: "/ups-transfer-time" },
      { name: "On-Site Generation Sizing", path: "/on-site-generation" },
      { name: "Gas Generator Fleet Topology", path: "/gas-generator-fleet-topology" },
    ],
    guides: [
      { title: "NFPA 110 Emergency Power Supply Systems: Type, Class, Level — Generator Sizing and Load Bank Testing", slug: "nfpa-110-emergency-power-supply-systems-epss-generator-guide" },
    ],
    tags: ["data center", "NFPA", "generator", "emergency power", "UPS", "transfer switch"],
    domain: "datacenter",
  },
  {
    code: "IEEE 1100-2005 (Emerald Book)",
    title: "Recommended Practice for Powering and Grounding Electronic Equipment",
    publisher: "IEEE",
    edition: "2005",
    scope: "Power quality, grounding for IT equipment, harmonic mitigation, UPS bypass, transient suppression in data centers.",
    keyArticles: "Ch 5 Grounding; Ch 6 Power quality; Ch 9 UPS systems; Appendix A Harmonic limits",
    tools: [
      { name: "DC Redundancy Sizing", path: "/dc-redundancy-sizing" },
      { name: "DC Availability MTBF", path: "/dc-availability-mtbf" },
      { name: "UPS Transfer Time", path: "/ups-transfer-time" },
      { name: "Generator Sizing Calculator", path: "/generator-sizing-calculator" },
    ],
    guides: [
      { title: "IEEE 1100 Emerald Book: Power Quality, UPS Sizing & Data Center Grounding", slug: "ieee-1100-2005-emerald-book-power-quality" },
    ],
    tags: ["data center", "IEEE", "power quality", "grounding", "harmonics", "UPS"],
    domain: "datacenter",
  },

  /* ── Industrial / Automation ── */
  {
    code: "IEC 61508 (2010)",
    title: "Functional Safety of Electrical/Electronic/Programmable Electronic Safety-Related Systems",
    publisher: "IEC",
    edition: "2nd ed (2010)",
    scope: "SIL 1–4 determination, safety lifecycle, PFD/PFH calculation, diagnostic coverage, systematic capability.",
    keyArticles: "Part 1 General requirements; Part 2 Software requirements; Part 3 Hardware architecture; Part 5 Examples",
    tools: [
      { name: "Control Loop Response", path: "/control-loop-response" },
      { name: "MTBF Calculator", path: "/mtbf-calculator" },
      { name: "PLC I/O Sizing", path: "/plc-io-sizing" },
    ],
    guides: [
      { title: "IEC 61508: SIL Determination, Architectural Constraints & Safety Lifecycle", slug: "iec-61508-functional-safety-sil-determination-guide" },
    ],
    tags: ["industrial", "IEC", "SIL", "functional safety", "PLC", "safety lifecycle"],
    domain: "industrial",
  },
  {
    code: "IEC 61511 (2016)",
    title: "Functional Safety — Safety Instrumented Systems for the Process Industry Sector",
    publisher: "IEC",
    edition: "2016 (Ed 2)",
    scope: "SIS design for process industry — SIL verification, SIF design, PFD avg calculation, proof test intervals.",
    keyArticles: "Part 1 Framework/definitions; Part 2 Application guidelines; Part 3 Guidance for SIL 3 and 4",
    tools: [
      { name: "Control Loop Response", path: "/control-loop-response" },
      { name: "PID Tuning Calculator", path: "/pid-tuning" },
      { name: "PLC I/O Sizing", path: "/plc-io-sizing" },
    ],
    guides: [
      { title: "IEC 61511: LOPA, SIF Architecture & Proof Testing for Process Plants", slug: "iec-61511-safety-instrumented-systems-process-industry" },
    ],
    tags: ["industrial", "IEC", "SIL", "SIS", "process safety", "PFD"],
    domain: "industrial",
  },
  {
    code: "IEC 60034-12 (2016)",
    title: "Rotating Electrical Machines — Starting Performance of Single-Speed Three-Phase Cage Induction Motors",
    publisher: "IEC",
    edition: "2016",
    scope: "Motor starting classes (N, NY, H, HY) — torque requirements at 60%/100% voltage, starting current limits.",
    keyArticles: "§5 Starting classes; Table 1 Torque requirements; Table 2 Starting current limits",
    tools: [{ name: "Motor Starting Analysis", path: "/motor-starting-analysis" }],
    guides: [
      { title: "IEC 60034-12: Class N vs Class H Motor Starting — Inrush Current & VFD vs Soft Starter", slug: "iec-60034-12-motor-starting-characteristics" },
    ],
    tags: ["industrial", "IEC", "motor", "starting", "torque", "induction"],
    domain: "industrial",
  },

  /* ── Machine Shop ── */
  {
    code: "ASME B18.2.1-2012",
    title: "Square, Hex, Heavy Hex and Askew Head Bolts and Hex, Heavy Hex, Hex Flange, Lobed Head and Lag Screws (Inch Series)",
    publisher: "ASME",
    edition: "2012",
    scope: "Dimensional standards for hex bolts, lag screws, thread lengths — reference for fastener specification.",
    keyArticles: "Table 1 Hex bolt dimensions; Table 7 Lag screw dimensions; §5 Thread requirements",
    tools: [
      { name: "Fastener Torque Calculator", path: "/fastener-torque-calculator" },
      { name: "Structural Fastener Torque", path: "/carpenter-fastener-torque" },
    ],
    guides: [
      { title: "ASME B18.2.1: Hex Bolt Dimensions, Grade Markings & Heavy Hex Explained", slug: "asme-b18-2-1-hex-bolt-dimensions-grade-guide" },
    ],
    tags: ["machine shop", "ASME", "fastener", "bolt", "lag screw", "hex"],
    domain: "machineshop",
  },
  {
    code: "ISO 286-1 (2010)",
    title: "Geometrical Product Specifications — ISO Code System for Tolerances on Linear Sizes",
    publisher: "ISO",
    edition: "2010",
    scope: "Tolerance grades (IT1–IT16), deviations (H, h, f, js, etc.), fundamental deviations for fits (clearance/transition/interference).",
    keyArticles: "§7 Fundamental deviations; Tables 3–5 Deviation values; Annex B Preferred fits",
    tools: [{ name: "Limits & Fits Calculator", path: "/tolerance-calculator" }],
    guides: [
      { title: "ISO 286-1: Limits & Fits — H7/g6, IT Grades, and Clearance vs Interference", slug: "iso-286-1-tolerance-fits-clearance-interference" },
    ],
    tags: ["machine shop", "ISO", "tolerances", "fits", "GD&T", "geometric"],
    domain: "machineshop",
  },
  {
    code: "ASME B4.1-1967 (R2009)",
    title: "Preferred Limits and Fits for Cylindrical Parts (Inch Series)",
    publisher: "ASME",
    edition: "R2009",
    scope: "Running/sliding fits (RC), locational fits (LC/LT/LN), force fits (FN) — standard inch tolerances.",
    keyArticles: "Table 1 Running/sliding fits; Table 2 Clearance locational; Table 5 Force/shrink fits",
    tools: [{ name: "Limits & Fits Calculator (ASME B4.1)", path: "/tolerance-calculator" }],
    guides: [
      { title: "ASME B4.1: RC, LC, LN, FN Fit Classes — American Limits and Fits for Inch Dimensions", slug: "asme-b4-1-preferred-limits-fits-inch-guide" },
    ],
    tags: ["machine shop", "ASME", "fits", "tolerances", "RC", "FN", "inch"],
    domain: "machineshop",
  },
  {
    code: "ASME B1.20.1-2013",
    title: "Pipe Threads, General Purpose (Inch) — NPT",
    publisher: "ASME",
    edition: "2013",
    scope: "NPT taper thread dimensions (3/4\"/ft taper), thread engagement, pipe thread forms for all 14 standard pipe sizes.",
    keyArticles: "§5 NPT thread form; Table 1 Thread dimensions (TPI, pitch, diameter, engagement); §6 Gauging",
    tools: [
      { name: "Lathe NPT Pipe Threading", path: "/machinist-pipe-threading" },
      { name: "Fitting Makeup & Spool Length", path: "/pipefitter-fitting-makeup" },
    ],
    guides: [
      { title: "ASME B1.20.1: NPT Pipe Thread Taper, Engagement Length & Why Sealant Is Required", slug: "asme-b1-20-1-npt-pipe-threads-guide" },
    ],
    tags: ["machine shop", "ASME", "NPT", "pipe thread", "threading", "taper"],
    domain: "machineshop",
  },

  /* ── Nuclear additions ── */
  {
    code: "NCRP Report 147",
    title: "Structural Shielding Design for Medical X-Ray Imaging Facilities",
    publisher: "NCRP",
    edition: "2004",
    scope: "Primary and secondary barrier thickness calculations for medical X-ray rooms — design goals, workloads, occupancy factors.",
    keyArticles: "Ch 4 Primary barriers; Ch 5 Secondary barriers; §B.2 Workload distributions; Table B.2 Occupancy T factors",
    tools: [
      { name: "Gamma Shielding Calculator", path: "/shielding-calculator" },
    ],
    guides: [
      { title: "Gamma Shielding for Nuclear D&D: The HVL Method Explained", slug: "gamma-shielding-hvl-nuclear-dd" },
      { title: "Radiation Shielding HVL/TVL: Primary & Secondary Barrier Design", slug: "radiation-shielding-hvl-tvl-guide" },
    ],
    tags: ["nuclear", "NCRP", "shielding", "X-ray", "medical", "radiation", "barrier"],
    domain: "nuclear",
  },
  {
    code: "NCRP Report 160",
    title: "Ionizing Radiation Exposure of the Population of the United States",
    publisher: "NCRP",
    edition: "2009",
    scope: "US average background dose (3.1 mSv/yr natural, 6.2 mSv/yr total), radon contribution, medical imaging dose trends.",
    keyArticles: "Ch 3 Natural background (radon, terrestrial, cosmic); Ch 4 Medical exposure; Table 1 Average effective dose",
    tools: [
      { name: "Dose Rate Calculator", path: "/dose-rate-stay-time" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
    ],
    guides: [
      { title: "ALARA Principles & 10 CFR 20.1101 for Nuclear D&D", slug: "alara-nuclear-decommissioning" },
      { title: "Minimum Detectable Concentration (MDC) in Nuclear D&D", slug: "minimum-detectable-concentration-nuclear" },
    ],
    tags: ["nuclear", "NCRP", "background", "dose", "radon", "radiation", "public"],
    domain: "nuclear",
  },
  {
    code: "ANSI/ANS-8.1-2014",
    title: "Nuclear Criticality Safety in Operations with Fissionable Materials Outside Reactors",
    publisher: "ANS",
    edition: "2014",
    scope: "Single-parameter subcriticality limits: 700g U-235 mass limit, 250g fissile mass, nuclear criticality safety controls.",
    keyArticles: "§4.1 Single-parameter limits; §4.2 Double contingency; Table 1 Subcritical limits for U-235; Table 3 Pu-239",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
    ],
    guides: [
      { title: "ANSI/ANS-8.1-2014 Nuclear Criticality Safety: Single-Parameter Subcritical Limits for U-235 and Pu-239", slug: "ansi-ans-8-1-nuclear-criticality-safety-single-parameter-limits" },
    ],
    tags: ["nuclear", "ANS", "criticality", "fissile", "U-235", "Pu-239", "subcritical"],
    domain: "nuclear",
  },

  /* ── Electrical additions ── */
  {
    code: "IEEE 519-2022",
    title: "Recommended Practices and Requirements for Harmonic Control in Electric Power Systems",
    publisher: "IEEE",
    edition: "2022",
    scope: "Voltage and current harmonic distortion limits at PCC — THD limits by bus voltage, individual harmonic orders (3rd through 35th).",
    keyArticles: "§5 Current distortion limits (Table 2); §6 Voltage distortion limits (Table 1); §4 System short-circuit ratio",
    tools: [
      { name: "Motor Circuit Calculator", path: "/motor-circuit-calculator" },
      { name: "Power Factor Correction", path: "/power-factor-correction" },
    ],
    guides: [
      { title: "Power Factor Correction: Capacitor Bank Sizing Guide", slug: "power-factor-correction-capacitor-bank-sizing" },
    ],
    tags: ["electrical", "IEEE", "harmonics", "THD", "power quality", "PCC"],
    domain: "electrical",
  },
  {
    code: "IEEE 485-2010",
    title: "Recommended Practice for Sizing Lead-Acid Batteries for Stationary Applications",
    publisher: "IEEE",
    edition: "2010",
    scope: "Lead-acid battery sizing methodology — discharge rate, cell voltage, temperature correction, aging factor, capacity margin.",
    keyArticles: "§5 Load profile; §6 Cell selection; §7 Number of cells; §8 Electrolyte specific gravity vs. state of charge",
    tools: [
      { name: "DC Load Bank Sizing", path: "/dc-load-bank-sizing" },
      { name: "UPS & Battery Runtime", path: "/ups-runtime-calculator" },
      { name: "BESS Sizing Calculator", path: "/bess-sizing" },
    ],
    guides: [
      { title: "Data Center UPS Battery Runtime: IEEE 485 Lead-Acid Sizing Guide", slug: "data-center-ups-battery-runtime" },
    ],
    tags: ["electrical", "IEEE", "battery", "UPS", "lead-acid", "stationary", "sizing"],
    domain: "electrical",
  },

  /* ── HVAC additions ── */
  {
    code: "NFPA 90A-2021",
    title: "Standard for the Installation of Air-Conditioning and Ventilating Systems",
    publisher: "NFPA",
    edition: "2021",
    scope: "Fire-resistance requirements for HVAC systems — duct construction, fire dampers, smoke dampers, plenums, penetrations.",
    keyArticles: "§4.3 Duct construction; §5.3 Fire dampers; §5.4 Smoke dampers; §6 Plenums (use restrictions)",
    tools: [
      { name: "Duct Sizing Calculator", path: "/hvac-duct-sizing" },
      { name: "HVAC Cooling Load", path: "/hvac-cooling-load" },
    ],
    guides: [
      { title: "NFPA 90A-2021: Fire Dampers, Smoke Dampers & Duct Material Requirements", slug: "nfpa-90a-2021-duct-fire-protection-guide" },
    ],
    tags: ["HVAC", "NFPA", "duct", "fire damper", "smoke damper", "plenum", "fire resistance"],
    domain: "hvac",
  },
  {
    code: "ASHRAE 15-2022",
    title: "Safety Standard for Refrigeration Systems",
    publisher: "ASHRAE",
    edition: "2022",
    scope: "Refrigerant quantity limits by occupancy, machinery room requirements, detector placement, relief valve discharge, A2L refrigerants.",
    keyArticles: "§7 System application requirements; §8 Machinery rooms; §9 Refrigerant detection; §11 Relief devices",
    tools: [
      { name: "Refrigerant Saturation Chart", path: "/hvac-refrigerant-saturation" },
    ],
    guides: [
      { title: "ASHRAE 15-2022: Machinery Room Requirements, Concentration Limits & Leak Detection", slug: "ashrae-15-2022-refrigerant-safety-mechanical-rooms" },
    ],
    tags: ["HVAC", "ASHRAE", "refrigeration", "safety", "refrigerant", "machinery room", "A2L"],
    domain: "hvac",
  },
  {
    code: "IMC 2021",
    title: "International Mechanical Code",
    publisher: "ICC",
    edition: "2021",
    scope: "Mechanical system installation — HVAC equipment, ducts, combustion air, chimneys, exhaust, kitchen hoods, fuel gas piping.",
    keyArticles: "Ch 3 General regulations; Ch 6 Duct systems; Ch 7 Combustion air; Ch 5 Exhaust systems",
    tools: [
      { name: "Duct Sizing Calculator", path: "/hvac-duct-sizing" },
      { name: "CFM & ACH Calculator", path: "/hvac-cfm-calculator" },
    ],
    guides: [
      { title: "IMC 2021: Ventilation Rates, Exhaust Systems & Refrigerant Machinery Rooms", slug: "imc-2021-international-mechanical-code-guide" },
    ],
    tags: ["HVAC", "IMC", "ICC", "mechanical code", "duct", "combustion", "exhaust"],
    domain: "hvac",
  },

  /* ── Oil & Gas additions ── */
  {
    code: "API 521 (2020)",
    title: "Pressure-Relieving and Depressuring Systems",
    publisher: "API",
    edition: "7th ed (2020)",
    scope: "Fire sizing cases, blocked outlets, thermal relief, flare system back-pressure, disposal and containment of relieved fluids.",
    keyArticles: "§5.2 Fire case; §5.3 Blocked outlet; §5.15 Thermal relief; §6 Flare systems; §7 Disposal",
    tools: [
      { name: "PSV Sizing Calculator", path: "/psv-sizing" },
    ],
    guides: [
      { title: "API 521: Relief Scenarios, Flare Header Sizing & Emergency Depressurization", slug: "api-521-pressure-relieving-systems-depressurization" },
    ],
    tags: ["oil & gas", "API", "PSV", "relief valve", "flare", "fire case", "safety"],
    domain: "oilgas",
  },
  {
    code: "ASME B31.8-2020",
    title: "Gas Transmission and Distribution Piping Systems",
    publisher: "ASME",
    edition: "2020",
    scope: "Natural gas pipeline pressure design (Barlow), hoop stress, location classes, corrosion allowance, inspection requirements.",
    keyArticles: "§841.11 Barlow's formula; §841.1 Location class; §842.3 Hoop stress; §863 Cathodic protection",
    tools: [
      { name: "Pipe Wall Thickness", path: "/pipe-wall-thickness" },
      { name: "Darcy-Weisbach Pressure Drop", path: "/pipeline-pressure-drop" },
    ],
    guides: [
      { title: "ASME B31.8: Location Class, Wall Thickness & MAOP for Gas Pipelines", slug: "asme-b31-8-gas-transmission-pipeline-design" },
    ],
    tags: ["oil & gas", "ASME", "gas", "pipeline", "Barlow", "hoop stress", "transmission"],
    domain: "oilgas",
  },

  /* ── Safety additions ── */
  {
    code: "OSHA 29 CFR 1910.212",
    title: "General Machine Guarding",
    publisher: "OSHA",
    edition: "Current",
    scope: "Point-of-operation guarding, ingoing nip-point protection, rotating parts, pulleys, belts, and flywheel guarding requirements.",
    keyArticles: "§1910.212(a)(1) Machine guarding general; §1910.212(a)(3)(ii) Point-of-operation guarding; §1910.212(b) Anchoring",
    tools: [
      { name: "Bearing Life Calculator", path: "/bearing-life-calculator" },
      { name: "Gear Drive Calculator", path: "/gear-drive-calculator" },
    ],
    guides: [
      { title: "OSHA 1910.212: Machine Guarding — Point of Operation & Four Guard Types", slug: "osha-1910-212-machine-guarding-safety-guide" },
    ],
    tags: ["safety", "OSHA", "machine guarding", "point-of-operation", "nip point", "industrial"],
    domain: "safety",
  },
  {
    code: "NFPA 72-2022",
    title: "National Fire Alarm and Signaling Code",
    publisher: "NFPA",
    edition: "2022",
    scope: "Fire alarm system design — initiating device placement, occupant notification, audibility/visibility requirements, inspection intervals.",
    keyArticles: "Ch 10 Fundamentals; Ch 17 Initiating devices; Ch 18 Notification appliances (sound/visual); Ch 14 Inspection",
    tools: [
      { name: "CFM & ACH Calculator", path: "/hvac-cfm-calculator" },
    ],
    guides: [
      { title: "NFPA 72-2022: Detector Spacing, Notification Appliance dB & Acceptance Testing", slug: "nfpa-72-2022-fire-alarm-systems-guide" },
    ],
    tags: ["safety", "NFPA", "fire alarm", "notification", "detection", "smoke", "suppression"],
    domain: "safety",
  },
  {
    code: "NFPA 101-2021",
    title: "Life Safety Code",
    publisher: "NFPA",
    edition: "2021",
    scope: "Means of egress — occupant load, exit width, travel distance, exit signage, emergency lighting for all occupancy types.",
    keyArticles: "Ch 7 Means of egress; §7.3 Egress components; §7.4 Occupant load; Ch 18–19 New/existing business occupancies",
    tools: [
      { name: "Foundation Settlement", path: "/foundation-settlement" },
    ],
    guides: [
      { title: "NFPA 101-2021: Life Safety Code — Means of Egress, Occupancy Classification & High-Rise Requirements", slug: "nfpa-101-2021-life-safety-code-egress-guide" },
    ],
    tags: ["safety", "NFPA", "life safety", "egress", "occupant load", "exit", "emergency lighting"],
    domain: "safety",
  },

  /* ── Cybersecurity additions ── */
  {
    code: "ISO/IEC 27001:2022",
    title: "Information Security Management Systems — Requirements",
    publisher: "ISO/IEC",
    edition: "2022",
    scope: "ISMS requirements — risk assessment, Statement of Applicability, Annex A controls (93 controls, 4 domains), audit and certification.",
    keyArticles: "§6 Planning (risk assessment); §8 Operation; §9 Performance evaluation; Annex A Security controls",
    tools: [
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "CVSS Calculator", path: "/cvss-calculator" },
    ],
    guides: [
      { title: "ISO/IEC 27001:2022: ISMS Scope, Annex A Controls & Certification", slug: "iso-iec-27001-2022-information-security-management-guide" },
    ],
    tags: ["cybersecurity", "ISO", "IEC", "ISMS", "information security", "risk", "Annex A"],
    domain: "cybersecurity",
  },

  /* ── Industrial / Automation additions ── */
  {
    code: "ISA 5.1-2009",
    title: "Instrumentation Symbols and Identification",
    publisher: "ISA",
    edition: "2009",
    scope: "P&ID notation standard — tag numbering (FT-101, PIC-201), symbol shapes, instrument function letters, line types.",
    keyArticles: "Table 1 First letter codes (F=Flow, P=Pressure, T=Temperature); Table 3 Succeeding letters; §6 Tag numbers",
    tools: [
      { name: "DP Flow / Orifice Sizing", path: "/dp-flow-calculator" },
      { name: "Control Loop Response", path: "/control-loop-response" },
    ],
    guides: [
      { title: "ISA 5.1-2009: Reading P&IDs — Tag Letters, Balloon Shapes & Signal Lines", slug: "isa-5-1-2009-instrumentation-symbols-p-id-guide" },
    ],
    tags: ["industrial", "ISA", "P&ID", "instrumentation", "symbols", "tag", "SCADA"],
    domain: "industrial",
  },
  {
    code: "ISO 9001:2015",
    title: "Quality Management Systems — Requirements",
    publisher: "ISO",
    edition: "2015",
    scope: "QMS requirements — context, risk-based thinking, documented information, customer focus, process approach, improvement.",
    keyArticles: "§4 Context; §6 Planning (risk/opportunity); §7 Support; §8 Operation; §9 Performance; §10 Improvement",
    tools: [
      { name: "Control Loop Response", path: "/control-loop-response" },
    ],
    guides: [
      { title: "ISO 9001:2015: Context, Risk-Based Thinking & Certification Audit Preparation", slug: "iso-9001-2015-quality-management-system-guide" },
    ],
    tags: ["industrial", "ISO", "quality", "QMS", "management system", "risk", "continual improvement"],
    domain: "industrial",
  },

  /* ── Machine Shop additions ── */
  {
    code: "ASME B1.1-2003",
    title: "Unified Inch Screw Threads (UN and UNR Thread Form)",
    publisher: "ASME",
    edition: "2003",
    scope: "UNC/UNF/UNEF/UNS thread forms — pitch diameter, root radius, classes of fit (1A/2A/3A — 1B/2B/3B), tolerance tables.",
    keyArticles: "Table 2 Coarse pitch (UNC); Table 3 Fine pitch (UNF); §5 Classes of fit; §7 Gaging",
    tools: [
      { name: "Tap Drill Size Calculator", path: "/machinist-tap-drill" },
      { name: "Fastener Torque Calculator", path: "/fastener-torque-calculator" },
    ],
    guides: [
      { title: "ASME B1.1: UNC vs UNF vs UNEF and Thread Class 1A/2A/3A Explained", slug: "asme-b1-1-unified-screw-threads-guide" },
    ],
    tags: ["machine shop", "ASME", "screw threads", "UNC", "UNF", "pitch diameter", "tap"],
    domain: "machineshop",
  },
  {
    code: "ASME B94.11M-1993",
    title: "Twist Drills",
    publisher: "ASME",
    edition: "1993",
    scope: "Twist drill geometry — point angles (118°/135°), helix angles, web thickness, drill tolerances, shank types (straight/taper).",
    keyArticles: "§5 Point angles; Table 1 Drill tolerances; §7 Shank dimensions; §8 Marking requirements",
    tools: [
      { name: "Tap Drill Size Calculator", path: "/machinist-tap-drill" },
      { name: "CNC Feeds & Speeds", path: "/machinist-feeds-speeds" },
    ],
    guides: [
      { title: "ASME B94.11M: Twist Drill Sizes, Point Angles & Tap Drill Chart for All Common Threads", slug: "asme-b94-11m-twist-drill-sizes-guide" },
    ],
    tags: ["machine shop", "ASME", "twist drill", "drill geometry", "point angle", "helix", "CNC"],
    domain: "machineshop",
  },

  /* ── Project Controls addition ── */
  {
    code: "ISO 21502:2020",
    title: "Project, Programme and Portfolio Management — Guidance on Project Management",
    publisher: "ISO",
    edition: "2020",
    scope: "International PM guidance — pre-project phase, project initiation, delivery, closure, governance, stakeholder engagement.",
    keyArticles: "§6 Pre-project activities; §7 Oversight; §8 Project management practices; §9 Integration management",
    tools: [
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
      { name: "Construction Management", path: "/construction-management" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
    ],
    guides: [
      { title: "S-Curve Generator: Planned vs Actual EVM Reporting for Nuclear D&D & Data Center Builds", slug: "project-s-curve-earned-value-management-reporting-guide" },
      { title: "Nuclear Decommissioning Timeline: Phases, Milestones & Schedule Drivers", slug: "nuclear-decommissioning-timeline-phases" },
    ],
    tags: ["project controls", "ISO", "project management", "governance", "programme", "PMO"],
    domain: "projectcontrols",
  },

  /* ── Nuclear additions (new) ── */
  {
    code: "10 CFR 50.59",
    title: "Changes, Tests, and Experiments",
    publisher: "NRC",
    edition: "Current (2024)",
    scope: "Process for nuclear facilities to evaluate whether proposed changes, tests, or experiments require prior NRC approval — 8-criteria screening evaluation.",
    keyArticles: "§50.59(c)(1) 8-criteria evaluation; §50.59(c)(2) License amendment required; §50.59(d) Documentation requirements",
    tools: [{ name: "10 CFR 50.59 Screener", path: "/cfr-5059-screener" }],
    guides: [
      { title: "Non-Conformance Reports & the Remediation Loop in Nuclear D&D QA", slug: "ncr-remediation-workflow-nuclear-decommissioning" },
      { title: "Nuclear Decommissioning Contracts: Payment Milestones, Scope & Disputes", slug: "nuclear-decommissioning-contract-structure" },
    ],
    tags: ["nuclear", "NRC", "10 CFR 50.59", "license amendment", "change control", "facility changes"],
    domain: "nuclear",
  },
  {
    code: "IAEA Safety Reports Series No. 65",
    title: "Release of Sites from Regulatory Control on Termination of Nuclear Activities",
    publisher: "IAEA",
    edition: "2006",
    scope: "Framework for authorizing site release from regulatory control — radiological criteria, survey strategy, dose assessment, public exposure.",
    keyArticles: "§4.2 Radiological criteria; §5 Site characterization; §6 Decommissioning survey; §7 Dose assessment",
    tools: [
      { name: "Groundwater Dose Model", path: "/groundwater-dose-model" },
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Volume Estimator", path: "/volume-estimator" },
    ],
    guides: [
      { title: "Restricted vs Unrestricted Release: 10 CFR 20.1402 Decision Tree", slug: "restricted-vs-unrestricted-nuclear-license-termination" },
      { title: "MARSSIM Background Reference Area: The Four Criteria NRC Reviewers Check First", slug: "marssim-background-reference-area-selection" },
    ],
    tags: ["nuclear", "IAEA", "decommissioning", "site release", "dose assessment", "regulatory control"],
    domain: "nuclear",
  },

  /* ── Safety additions (new) ── */
  {
    code: "OSHA 29 CFR 1910.146",
    title: "Permit-Required Confined Spaces",
    publisher: "OSHA",
    edition: "Current",
    scope: "Permit-required confined space identification, entry procedures, atmospheric monitoring, rescue requirements for general industry.",
    keyArticles: "§1910.146(c) General requirements; §1910.146(d) Permit system; §1910.146(k) Rescue and emergency services; Appendix A Decision flowchart",
    tools: [{ name: "Confined Space Classifier", path: "/confined-space-classifier" }],
    guides: [
      { title: "OSHA Confined Space (29 CFR 1910.146): Permit-Required vs Non-Permit — Entry Permit Checklist", slug: "osha-confined-space-1910-146-permit-required-guide" },
    ],
    tags: ["safety", "OSHA", "confined space", "permit", "atmospheric monitoring", "entry"],
    domain: "safety",
  },
  {
    code: "NFPA 72 (2022)",
    title: "National Fire Alarm and Signaling Code",
    publisher: "NFPA",
    edition: "2022",
    scope: "Fire alarm system design — detector spacing (heat/smoke), notification appliance placement, mass notification, pathway survivability.",
    keyArticles: "Ch 17 Initiating devices; §17.6 Smoke detectors; §17.6.3.1 Spacing (0.7× listed spacing for 10 ft ceiling); Ch 18 Notification appliances",
    tools: [{ name: "NFPA 72 Detector Spacing", path: "/nfpa72-detector-spacing" }],
    guides: [
      { title: "NFPA 72-2022: Smoke/Heat Detectors, Notification Appliances & Mass Notification Systems", slug: "nfpa-72-2022-fire-alarm-system-design-guide" },
    ],
    tags: ["safety", "NFPA", "fire alarm", "smoke detector", "heat detector", "notification"],
    domain: "safety",
  },
  {
    code: "NIOSH Lifting Equation (1994)",
    title: "Applications Manual for the Revised NIOSH Lifting Equation",
    publisher: "NIOSH / DHHS",
    edition: "1994 (DHHS Pub 94-110)",
    scope: "Recommended weight limit (RWL) and lifting index (LI) for two-handed manual lifting tasks — horizontal, vertical, and asymmetric factors.",
    keyArticles: "Ch 4 Revised equation; Table 1 RWL = LC × HM × VM × DM × AM × FM × CM; LI = L/RWL; App A Task variable measurement",
    tools: [{ name: "NIOSH Lifting Equation", path: "/niosh-lifting-equation" }],
    guides: [
      { title: "NIOSH Lifting Equation: RWL, Lifting Index & All Six Multiplier Factors", slug: "niosh-lifting-equation-ergonomics-guide" },
    ],
    tags: ["safety", "NIOSH", "lifting", "ergonomics", "manual handling", "RWL", "LI"],
    domain: "safety",
  },
  {
    code: "OSHA / ACGIH Heat Stress Guidelines",
    title: "Occupational Exposure to Heat and Hot Environments (OSHA 3435)",
    publisher: "OSHA / ACGIH",
    edition: "2017",
    scope: "WBGT-based heat stress exposure limits, acclimatization schedules, rest-work ratios, heat illness prevention program requirements.",
    keyArticles: "ACGIH TLV Table: WBGT vs work rate; §II WBGT measurement; §III Work-rest ratios; Appendix A Heat index action levels",
    tools: [{ name: "WBGT Heat Stress", path: "/wbgt-heat-stress" }],
    guides: [
      { title: "WBGT Heat Stress: ACGIH TLV Table, Work-Rest Ratios, and OSHA Heat Index Action Levels", slug: "wbgt-heat-stress-acgih-tlv-osha-work-rest-ratios" },
    ],
    tags: ["safety", "OSHA", "ACGIH", "heat stress", "WBGT", "heat illness", "thermal exposure"],
    domain: "safety",
  },
  {
    code: "API 754 (3rd ed, 2021)",
    title: "Process Safety Performance Indicators for the Refining and Petrochemical Industries",
    publisher: "API",
    edition: "3rd ed (2021)",
    scope: "Tier 1–4 process safety events (PSE) — LOPC thresholds, classification criteria, metrics for benchmarking industry process safety performance.",
    keyArticles: "§4.2 Tier 1 PSE definition; Table 1 Threshold quantities; §4.4 Tier 3 challenges; §5 Reporting and aggregation",
    tools: [
      { name: "API 754 Process Classifier", path: "/api-754-classifier" },
      { name: "Bow-Tie Risk Analyzer", path: "/bow-tie-analyzer" },
    ],
    guides: [
      { title: "API 754 Process Safety Events: Tier 1, 2, 3, and 4 Classification with Examples", slug: "api-754-process-safety-events-tier-1-classification" },
    ],
    tags: ["safety", "API", "process safety", "PSE", "LOPC", "refining", "petrochemical"],
    domain: "safety",
  },
  {
    code: "IEC 61882:2016",
    title: "Hazard and Operability Studies (HAZOP Studies) — Application Guide",
    publisher: "IEC",
    edition: "2016",
    scope: "HAZOP methodology — guide words (No, More, Less, As Well As, Part Of, Reverse, Other Than), node selection, deviation analysis, action tracking.",
    keyArticles: "§5.2 Preparation; §5.3 HAZOP examination; Annex A Guide words; Annex B Worked examples",
    tools: [
      { name: "HAZOP Worksheet", path: "/hazop-worksheet" },
      { name: "Bow-Tie Risk Analyzer", path: "/bow-tie-analyzer" },
    ],
    guides: [
      { title: "IEC 61882 HAZOP: How to Run a Hazard and Operability Study Step by Step", slug: "iec-61882-hazop-guide-words-deviation-analysis-guide" },
    ],
    tags: ["safety", "IEC", "HAZOP", "process safety", "PHA", "guide words", "risk analysis"],
    domain: "safety",
  },

  /* ── Industrial / Automation additions (new) ── */
  {
    code: "ISA-5.1-2009",
    title: "Instrumentation Symbols and Identification",
    publisher: "ISA",
    edition: "2009",
    scope: "P&ID symbology for instruments, control functions, signal lines, and loop numbering — the universal language of process automation.",
    keyArticles: "§5.2 Instrument identification; §6 Functional diagramming; Table 1 Letter designations; Table 4 Line types",
    tools: [
      { name: "Loop Power Budget", path: "/loop-power-budget" },
      { name: "Loop Scaling Calculator", path: "/loop-scaling-calculator" },
      { name: "Loop Datasheets", path: "/loop-datasheets" },
      { name: "SCADA Tag Register", path: "/scada-tag-register" },
      { name: "PID Tuning Calculator", path: "/pid-tuning" },
    ],
    guides: [
      { title: "4–20mA Loop Instrumentation for Nuclear Facilities", slug: "4-20ma-loop-instrumentation-nuclear" },
      { title: "Differential Pressure Flow Calculator: DP Transmitter 4–20mA to Flow Rate", slug: "differential-pressure-flow-transmitter-calculation-guide" },
    ],
    tags: ["industrial", "ISA", "P&ID", "instrumentation", "symbols", "loop", "automation"],
    domain: "industrial",
  },
  {
    code: "IEC 60751:2022",
    title: "Industrial Platinum Resistance Thermometers and Platinum Temperature Sensors",
    publisher: "IEC",
    edition: "2022",
    scope: "PT100/PT1000 resistance-temperature relationship (Callendar-Van Dusen), tolerance classes (AA/A/B/C), lead configurations.",
    keyArticles: "§5 R-T relationship; Table 1 R₀ & α values; §6 Tolerance classes; Table 4 Tolerance limits",
    tools: [{ name: "RTD Temperature Calculator", path: "/rtd-calculator" }],
    guides: [
      { title: "RTD vs Thermocouple: Temperature Sensing for Nuclear & Industrial Instrumentation", slug: "rtd-thermocouple-nuclear-instrumentation" },
    ],
    tags: ["industrial", "IEC", "RTD", "PT100", "temperature", "resistance", "instrumentation"],
    domain: "industrial",
  },
  {
    code: "IEC 60584-1:2013",
    title: "Thermocouples — Part 1: EMF Specifications and Tolerances",
    publisher: "IEC",
    edition: "2013",
    scope: "EMF-temperature tables and tolerances for thermocouple types K, J, T, E, N, R, S, B — basis for thermocouple transmitter calibration.",
    keyArticles: "§5 EMF tables; Table 1 K-type coefficients; §6 Tolerances (Class 1/2/3); Annex A Polynomial coefficients",
    tools: [{ name: "Thermocouple Calculator", path: "/thermocouple-calculator" }],
    guides: [
      { title: "RTD vs Thermocouple: Temperature Sensing for Nuclear & Industrial Instrumentation", slug: "rtd-thermocouple-nuclear-instrumentation" },
      { title: "Thermocouple mV to Temperature Conversion: Types K, J, E, T, N, S, R, B", slug: "thermocouple-millivolt-temperature-calculator-guide" },
    ],
    tags: ["industrial", "IEC", "thermocouple", "EMF", "temperature", "K-type", "J-type", "calibration"],
    domain: "industrial",
  },
  {
    code: "IEC 61131-3:2013",
    title: "Programmable Controllers — Programming Languages",
    publisher: "IEC",
    edition: "3rd ed (2013)",
    scope: "Five PLC programming languages (LD, FBD, ST, IL, SFC), data types, I/O variable declarations, programming model for industrial controllers.",
    keyArticles: "§6 Common elements; §7 Ladder diagram (LD); §8 Function block diagram (FBD); §9 Structured text (ST); §11 Sequential function chart (SFC)",
    tools: [{ name: "PLC I/O Sizing", path: "/plc-io-sizing" }],
    guides: [
      { title: "IEC 61131-3: Ladder Logic, Structured Text, FBD & SFC — When to Use Each", slug: "iec-61131-3-2013-plc-programming-guide" },
    ],
    tags: ["industrial", "IEC", "PLC", "ladder logic", "structured text", "FBD", "SFC", "programming"],
    domain: "industrial",
  },
  {
    code: "ISO 22400-2:2014",
    title: "Automation Systems and Integration — KPIs for Manufacturing Operations Management",
    publisher: "ISO",
    edition: "2014",
    scope: "Defines OEE, availability, performance rate, quality rate, takt time, throughput, and 34 KPI formulas for manufacturing operations.",
    keyArticles: "§4.2 OEE = A × P × Q; §4.3 Takt time = Net time / Customer demand; §5 KPI hierarchy; Table 1 KPI definitions",
    tools: [
      { name: "OEE Calculator", path: "/oee-calculator" },
      { name: "OEE Dashboard", path: "/oee-dashboard" },
      { name: "Takt Time Calculator", path: "/takt-time-calculator" },
    ],
    guides: [
      { title: "APICS CPIM: MRP, CRP & Inventory Management for Nuclear and Industrial Programs", slug: "apics-cpim-supply-chain-guide" },
    ],
    tags: ["industrial", "ISO", "OEE", "KPI", "manufacturing", "takt time", "performance", "quality"],
    domain: "industrial",
  },
  {
    code: "TIA/EIA-485-A",
    title: "Electrical Characteristics of Generators and Receivers for Use in Balanced Digital Multipoint Systems",
    publisher: "TIA",
    edition: "Current",
    scope: "RS-485 electrical specifications — common-mode voltage range (±7 V), differential threshold (±200 mV), termination, max 32 unit loads at 100 kbps.",
    keyArticles: "§4 Driver requirements; §5 Receiver requirements; §6 Multipoint loading; Appendix A Termination calculations",
    tools: [{ name: "RS-485 Bus Design", path: "/rs485-bus-design" }],
    guides: [
      { title: "TIA/EIA-485-A RS-485: Differential Signaling, Bus Length & Multi-Drop Termination Design", slug: "tia-eia-485-a-rs-485-serial-guide" },
    ],
    tags: ["industrial", "TIA", "RS-485", "serial", "bus design", "termination", "multipoint"],
    domain: "industrial",
  },
  {
    code: "IEEE 802.3bt-2018",
    title: "Power over Ethernet Plus (PoE++ / 4PPoE)",
    publisher: "IEEE",
    edition: "2018",
    scope: "Type 1–4 PoE power levels (15.4/30/60/100 W), PSE/PD classification, cable power loss, maximum cable length constraints.",
    keyArticles: "§33 Data terminal equipment; §145 PoE++ (Type 3/4); Table 145-1 PD power classes; §33.2.8 Cable power dissipation",
    tools: [{ name: "PoE Power Budget", path: "/poe-budget" }],
    guides: [
      { title: "IEEE 802.3bt PoE++: 90W Power Delivery, Switch Port Budget & Industrial Applications", slug: "ieee-802-3-2022-ethernet-standard-guide" },
    ],
    tags: ["industrial", "IEEE", "PoE", "power over ethernet", "PSE", "PD", "networking"],
    domain: "industrial",
  },
  {
    code: "TIA-568.2-D (2018)",
    title: "Balanced Twisted-Pair Telecommunications Cabling and Components Standard",
    publisher: "TIA",
    edition: "2018",
    scope: "Cat 5e/6/6A/8 performance specifications, insertion loss, return loss, NEXT, channel models, fiber optical budget for structured cabling.",
    keyArticles: "§6.3 Channel attenuation; Table 4 Insertion loss limits; §8.3 Optical loss budget; Appendix B Fiber types",
    tools: [{ name: "Fiber Link Budget", path: "/fiber-link-budget" }],
    guides: [
      { title: "TIA-568.2-D: Cat 6A vs Cat 8, Connector Types & Channel Performance Testing", slug: "tia-568-2-d-structured-cabling-standards-guide" },
    ],
    tags: ["industrial", "TIA", "fiber", "structured cabling", "Cat6", "optical loss", "link budget"],
    domain: "industrial",
  },

  /* ── Mechanical additions (new) ── */
  {
    code: "HI 9.6.1-2017",
    title: "Rotodynamic Pumps — Guideline for NPSH Margin",
    publisher: "Hydraulic Institute",
    edition: "2017",
    scope: "Pump NPSH available vs required, suction specific speed, affinity laws, pump curve intersection (system curve), cavitation avoidance.",
    keyArticles: "§4 NPSH definitions; §5 NPSH margin ratios; §6 Suction specific speed Nss; Appendix A System curve construction",
    tools: [{ name: "Pump Power & Head Calculator", path: "/pump-calculator" }],
    guides: [
      { title: "HI 9.6.1: Pump Vibration Severity Zones, Measurement Methods & Root Cause by Frequency", slug: "hi-9-6-1-pump-vibration-limits-guide" },
    ],
    tags: ["mechanical", "HI", "pump", "NPSH", "cavitation", "affinity laws", "system curve"],
    domain: "mechanical",
  },
  {
    code: "AMCA 210-16",
    title: "Laboratory Methods of Testing Fans for Certified Aerodynamic Performance Rating",
    publisher: "AMCA",
    edition: "2016",
    scope: "Fan test setups (A, B, C, D), fan laws, specific speed, specific diameter, performance curve testing — referenced by ASHRAE and SMACNA.",
    keyArticles: "§6 Test setups; §8 Fan laws (CFM, SP, HP vs speed); §9 Uncertainty analysis; Annex B Specific speed charts",
    tools: [{ name: "Fan Sizing Calculator", path: "/fan-sizing" }],
    guides: [
      { title: "AMCA 210-16: Fan Performance Testing, Fan Curves & Air Density Correction", slug: "amca-210-16-fan-performance-testing-guide" },
    ],
    tags: ["mechanical", "AMCA", "fan", "testing", "airflow", "static pressure", "fan laws"],
    domain: "mechanical",
  },
  {
    code: "TEMA (9th ed, 2007)",
    title: "Standards of the Tubular Exchanger Manufacturers Association",
    publisher: "TEMA",
    edition: "9th ed (2007)",
    scope: "Shell-and-tube heat exchanger design — shell types (E/F/G/H/J/K/X), tube bundle configurations, LMTD correction factor (Ft), fouling factors.",
    keyArticles: "§RCB-1 Heat exchanger types; §RCB-4 Shell side (baffle spacing); §RGP-T-2.4 LMTD correction; Appendix E Fouling resistance",
    tools: [{ name: "Heat Exchanger LMTD", path: "/heat-exchanger-lmtd" }],
    guides: [
      { title: "TEMA 9th Ed: Class R/C/B, TEMA Type Letters & Tube Vibration Analysis", slug: "tema-9th-edition-heat-exchanger-design-guide" },
    ],
    tags: ["mechanical", "TEMA", "heat exchanger", "LMTD", "shell and tube", "fouling", "Ft factor"],
    domain: "mechanical",
  },
  {
    code: "AGMA 2001-D04",
    title: "Fundamental Rating Factors and Calculation Methods for Involute Spur and Helical Gear Teeth",
    publisher: "AGMA",
    edition: "2004",
    scope: "Gear tooth bending and contact stress — diametral pitch, face width, load distribution factor (Km), service factor (SF), Lewis form factor.",
    keyArticles: "§5 Gear geometry; §7 Bending stress (Wt × Ko / (F × m × J)); §8 Contact stress (Cp factor); §9 Service life",
    tools: [{ name: "Gear Drive Calculator", path: "/gear-drive-calculator" }],
    guides: [
      { title: "AGMA 2001-D04: Gear Pitting Resistance, Bending Strength & Service Factor Selection", slug: "agma-2001-d04-gear-tooth-load-rating-guide" },
    ],
    tags: ["mechanical", "AGMA", "gear", "bending stress", "contact stress", "spur gear", "helical"],
    domain: "mechanical",
  },
  {
    code: "ISO 281:2007",
    title: "Rolling Bearings — Dynamic Load Ratings and Rating Life",
    publisher: "ISO",
    edition: "2007",
    scope: "Basic rating life L10 = (C/P)^p × 10^6 rev, dynamic load rating C, equivalent dynamic load P, life modification factor aISO.",
    keyArticles: "§5 Basic rating life; Eq 1 L10h = (16667/n) × (C/P)^p; §6 Modified rating life (aISO); §7 Static load rating",
    tools: [{ name: "Bearing Life Calculator", path: "/bearing-life-calculator" }],
    guides: [
      { title: "ISO 281:2007: Bearing L10h Calculation, Life Modification Factor & Lubrication Conditions", slug: "iso-281-2007-bearing-life-rating-guide" },
    ],
    tags: ["mechanical", "ISO", "bearing", "L10 life", "dynamic load", "fatigue", "rolling element"],
    domain: "mechanical",
  },
  {
    code: "ASME B17.1-1967 (R2013)",
    title: "Keys and Keyseats",
    publisher: "ASME",
    edition: "R2013",
    scope: "Parallel and tapered key dimensions, keyway tolerances, key fit (close/free/normal) for shaft diameters 3/16\" to 6.5\".",
    keyArticles: "Table 1 Key and keyway dimensions; Table 2 Keyway tolerances; §4 Key fits; §5 Key design",
    tools: [{ name: "Shaft & Key Calculator", path: "/shaft-key-calculator" }],
    guides: [
      { title: "ASME B17.1: Key and Keyway Dimensions, Tolerances & Shear/Bearing Stress Calculation", slug: "asme-b17-1-key-keyway-standards-guide" },
    ],
    tags: ["mechanical", "ASME", "key", "keyway", "shaft", "tolerance", "fit"],
    domain: "mechanical",
  },
  {
    code: "AGA Report No. 8 (3rd ed, 2017)",
    title: "Compressibility Factors of Natural Gas and Other Related Hydrocarbon Gases",
    publisher: "AGA",
    edition: "3rd ed (2017)",
    scope: "DETAIL characterization method for natural gas Z-factor — composition-based compressibility from -260°F to 400°F, up to 40,000 psia.",
    keyArticles: "§6 DETAIL method; §7 GROSS method; Table 1 Pure component constants; §5 Mixture properties (Bm, Cm)",
    tools: [
      { name: "Gas Z-Factor Calculator", path: "/gas-z-factor" },
      { name: "Gas Compressor Power", path: "/compressor-calculator" },
    ],
    guides: [
      { title: "AGA Report No. 8: Z-Factor Calculation — Gross vs Detail Method for Gas Measurement", slug: "aga-report-8-natural-gas-compressibility-guide" },
    ],
    tags: ["oil & gas", "AGA", "Z-factor", "natural gas", "compressibility", "composition", "EOS"],
    domain: "oilgas",
  },

  /* ── Civil / Plumbing additions (new) ── */
  {
    code: "IPC 2021",
    title: "International Plumbing Code",
    publisher: "ICC",
    edition: "2021",
    scope: "Drain pipe slope (1/4\" per foot minimum), DFU ratings, trap sizing, fixture unit method, pipe materials, water heater installation.",
    keyArticles: "§704.1 Drain slope; Table 703.2 Horizontal branch DFU; §P2603.6 Pipe slope; §606 Water distribution",
    tools: [
      { name: "Drain & Rough-In Calculator", path: "/pipefitter-drain-roughin" },
      { name: "Pipe Slope Calculator", path: "/pipefitter-pipe-slope" },
    ],
    guides: [
      { title: "IPC 2021: DFU Drain Sizing, Trap Requirements & Vent System Design", slug: "ipc-2021-plumbing-code-guide" },
    ],
    tags: ["civil", "IPC", "ICC", "plumbing", "drain", "slope", "DFU", "rough-in"],
    domain: "civil",
  },
  {
    code: "MSS SP-58",
    title: "Pipe Hangers and Supports — Materials, Design, Manufacture, Selection, Application, and Installation",
    publisher: "MSS",
    edition: "2018",
    scope: "Pipe support type classification (Types 1–59), hanger rod sizing, spacing tables for various pipe materials, thermal movements.",
    keyArticles: "§5 Type definitions; Tables B1–B4 Hanger spacing; §6 Load calculations; Appendix B Maximum span tables",
    tools: [{ name: "Pipe Hanger Spacing", path: "/pipefitter-hanger-spacing" }],
    guides: [
      { title: "MSS SP-58: Pipe Hanger Types, Spring Hangers & Support Spacing for Piping Systems", slug: "mss-sp-58-pipe-hanger-design-guide" },
    ],
    tags: ["mechanical", "MSS", "pipe hanger", "support", "spacing", "rod sizing", "piping"],
    domain: "mechanical",
  },
  {
    code: "NFPA 13 (2022)",
    title: "Standard for the Installation of Sprinkler Systems",
    publisher: "NFPA",
    edition: "2022",
    scope: "Sprinkler system hydraulic design — pipe sizing by Hazen-Williams (C=120), density/area method, remote area, water demand calculations.",
    keyArticles: "§23.4.1 Hazen-Williams formula; §11.2 Pipe sizing; Table 23.2 C-factors; §19 Pipe schedule method",
    tools: [
      { name: "Hazen-Williams Flow", path: "/hazen-williams" },
      { name: "Water Supply Pipe Sizing", path: "/pipefitter-pipe-sizing" },
    ],
    guides: [
      { title: "NFPA 13-2022: Occupancy Hazard Classification, Density/Area & Hydraulic Calcs", slug: "nfpa-13-2022-fire-sprinkler-system-design" },
    ],
    tags: ["civil", "NFPA", "sprinkler", "fire protection", "Hazen-Williams", "hydraulic", "water supply"],
    domain: "civil",
  },
  {
    code: "ASCE 7-22 Hydrology (Ch 4)",
    title: "ASCE 7 — Rain Load and Flood Design (Chapter 4 & Appendix C)",
    publisher: "ASCE",
    edition: "2022",
    scope: "Design rainfall intensity, IDF curve application, rain load on roofs, ponding instability, flood design (ASCE 24) cross-reference.",
    keyArticles: "§4.3 Rain loads (R = 0.00108i(ds + dh)); NOAA Atlas 14 IDF; §C26.6 Design precipitation; Appendix C Flood provisions",
    tools: [{ name: "Precipitation IDF Calculator", path: "/precipitation-idf" }],
    guides: [
      { title: "ASCE 7-22 Hydrology: Rational Method, IDF Curves & Return Period Selection", slug: "asce-7-22-hydrology-stormwater-design-guide" },
    ],
    tags: ["civil", "ASCE", "hydrology", "IDF", "rainfall", "rain load", "stormwater", "flood"],
    domain: "civil",
  },

  /* ── Cybersecurity additions (new) ── */
  {
    code: "NIST SP 800-63B (2017)",
    title: "Digital Identity Guidelines — Authentication and Lifecycle Management",
    publisher: "NIST",
    edition: "2017",
    scope: "Password strength rules — minimum 8 chars, no complexity rules, check against breach lists, 64-char maximum, guessing attack resistance.",
    keyArticles: "§5.1.1 Memorized secrets (passwords); §5.1.1.2 Verifier requirements; §5.2 Brute-force resistance; §10 Usability",
    tools: [{ name: "Password Entropy Calculator", path: "/password-entropy" }],
    guides: [
      { title: "NIST 800-63B: AAL Levels, Password Storage Requirements & What Not to Do", slug: "nist-sp-800-63b-authentication-password-guide" },
    ],
    tags: ["cybersecurity", "NIST", "password", "authentication", "identity", "entropy", "800-63B"],
    domain: "cybersecurity",
  },
  {
    code: "OWASP Application Security Verification Standard (ASVS) v4.0",
    title: "OWASP ASVS — Web Application Security Verification",
    publisher: "OWASP",
    edition: "v4.0.3",
    scope: "Security requirements for web apps — HTTP security headers (CSP, HSTS, X-Frame-Options, X-Content-Type-Options), session management, input validation.",
    keyArticles: "§14.4 HTTP Security Headers; §14.4.3 CSP; §14.4.4 Referrer-Policy; §3.4 Cookie-based session management; §5.1 Input validation",
    tools: [
      { name: "HTTP Security Headers", path: "/http-security-headers" },
      { name: "JWT Decoder / Verifier", path: "/jwt-decoder" },
    ],
    guides: [
      { title: "OWASP ASVS v4.0: Three Verification Levels for Web Application Security Requirements", slug: "owasp-asvs-v4-application-security-verification" },
    ],
    tags: ["cybersecurity", "OWASP", "ASVS", "HTTP headers", "CSP", "HSTS", "JWT", "security", "web"],
    domain: "cybersecurity",
  },

  /* ── Machine Shop additions (new) ── */
  {
    code: "ASME B5.10-1994 (R2008)",
    title: "Machine Tapers — Self Holding and Steep Taper Series",
    publisher: "ASME",
    edition: "R2008",
    scope: "Morse (MT0–MT7) and Brown & Sharpe tapers — taper-per-foot, small end diameter, gauge length, key dimensions for self-holding tapers.",
    keyArticles: "Table 1 Morse taper dimensions; Table 2 B&S taper dimensions; §5 Taper-per-foot (TPF) calculation; §6 Gauge tolerances",
    tools: [{ name: "Machinist Taper Calculator", path: "/machinist-taper-calculator" }],
    guides: [
      { title: "ASME B5.10: Morse, Brown & Sharpe, R8 & CAT Machine Taper Specifications", slug: "asme-b5-10-machine-tapers-tool-shanks-guide" },
    ],
    tags: ["machine shop", "ASME", "taper", "Morse taper", "B&S taper", "CNC", "lathe"],
    domain: "machineshop",
  },
  {
    code: "ASME B1.1-2019",
    title: "Unified Inch Screw Threads (UN and UNR Thread Form)",
    publisher: "ASME",
    edition: "2019",
    scope: "UNC/UNF/UNEF thread series — pitch, thread depth, pitch diameter tolerances (2A/2B/3A/3B classes), thread repair limits.",
    keyArticles: "Table 1 UNC thread data; Table 2 UNF thread data; §8 Tolerance classes; §9 Thread gauging; §10 Thread repair (Heli-Coil, insert)",
    tools: [
      { name: "Thread Repair Calculator", path: "/machinist-thread-repair" },
      { name: "Tap Drill Size Calculator", path: "/machinist-tap-drill" },
    ],
    guides: [
      { title: "ASME B1.1-2019: Unified Screw Threads — Thread Class, Engagement Length & B4.1 Fits", slug: "asme-b1-1-unified-screw-threads-guide" },
    ],
    tags: ["machine shop", "ASME", "thread", "UNC", "UNF", "thread repair", "tolerance", "tap drill"],
    domain: "machineshop",
  },

  /* ── HVAC / Thermodynamics (new) ── */
  {
    code: "ASHRAE Fundamentals Handbook 2021",
    title: "ASHRAE Handbook — Fundamentals",
    publisher: "ASHRAE",
    edition: "2021",
    scope: "Psychrometric equations, moist air properties, dry-bulb/wet-bulb/dew point relationships, refrigerant thermodynamic properties, fluid dynamics.",
    keyArticles: "Ch 1 Psychrometrics (ASHRAE eq 2–35); Ch 2 Thermodynamics & refrigeration; Ch 3 Fluid flow; Ch 33 Physical properties of refrigerants",
    tools: [
      { name: "Psychrometric Calculator", path: "/psychrometric-calculator" },
      { name: "Fluid Properties Lookup", path: "/fluid-properties" },
      { name: "Refrigerant Saturation Chart", path: "/hvac-refrigerant-saturation" },
    ],
    guides: [
      { title: "ASHRAE Fundamentals 2021: Psychrometric Chart, Design Weather Data & Heat Transfer", slug: "ashrae-fundamentals-2021-psychrometrics-guide" },
    ],
    tags: ["HVAC", "ASHRAE", "psychrometrics", "thermodynamics", "fluid properties", "refrigerant", "moist air"],
    domain: "hvac",
  },

  /* ── Power Generation / Oil & Gas (new) ── */
  {
    code: "NFPA 37 (2021)",
    title: "Standard for the Installation and Use of Stationary Combustion Engines and Gas Turbines",
    publisher: "NFPA",
    edition: "2021",
    scope: "Installation, ventilation, fuel systems, exhaust, and clearances for stationary engines and turbines used in prime-mover / standby power applications.",
    keyArticles: "§7 Installation; §8.2 Fuel supply; §9 Ventilation requirements; §10 Exhaust systems; §12 Electrical installation",
    tools: [
      { name: "On-Site Generation Sizing", path: "/on-site-generation" },
      { name: "Gas Generator Fleet Topology", path: "/gas-generator-fleet-topology" },
      { name: "Generator Sizing Calculator", path: "/generator-sizing-calculator" },
    ],
    guides: [
      { title: "NFPA 37-2021: Engine Room Requirements, Fuel Safety & Emergency Shutdown Systems", slug: "nfpa-37-2021-stationary-combustion-engines" },
    ],
    tags: ["power generation", "NFPA", "combustion engine", "gas turbine", "standby power", "installation"],
    domain: "oilgas",
  },
  {
    code: "IEEE 1547-2018",
    title: "Standard for Interconnection and Interoperability of Distributed Energy Resources",
    publisher: "IEEE",
    edition: "2018",
    scope: "Voltage/frequency ride-through, islanding detection, reactive power capability, and interconnection requirements for DER ≤ 10 MVA.",
    keyArticles: "§7.3 Voltage ride-through; §7.4 Frequency ride-through; §7.7 Islanding; §8 Power quality; Table 1 Voltage ranges",
    tools: [
      { name: "On-Site Generation Sizing", path: "/on-site-generation" },
      { name: "BESS Sizing Calculator", path: "/bess-sizing" },
    ],
    guides: [
      { title: "IEEE 1547-2018: DER Voltage Ride-Through, Reactive Power & Anti-Islanding", slug: "ieee-1547-2018-distributed-energy-interconnection" },
    ],
    tags: ["electrical", "IEEE", "DER", "distributed energy", "interconnection", "islanding", "grid"],
    domain: "electrical",
  },
  {
    code: "API 11ER-2019",
    title: "Recommended Practice for Wellhead Surface Safety Valves and Underwater Safety Valves for Offshore Service",
    publisher: "API",
    edition: "2019",
    scope: "Wellhead completion equipment design, wellhead gas-to-power systems, production rates, gas composition specification, separator sizing.",
    keyArticles: "§5 Design requirements; §6 Testing; §8 Documentation; Appendix A Pressure rating calculations",
    tools: [{ name: "Wellhead Gas-to-Power", path: "/wellhead-gas-to-power" }],
    guides: [
      { title: "API 11ER-2019: Electric Rod Pump Systems — Components, Design & Artificial Lift Selection", slug: "api-11er-2019-oil-well-pump-guide" },
    ],
    tags: ["oil & gas", "API", "wellhead", "gas-to-power", "completion", "offshore", "production"],
    domain: "oilgas",
  },

  /* ── Civil / Hydraulics (new) ── */
  {
    code: "Manning's Open Channel Hydraulics (ASCE MOP 36)",
    title: "Design and Construction of Sanitary and Storm Sewers (ASCE Manual of Engineering Practice No. 36)",
    publisher: "ASCE / WEF",
    edition: "1970 (adopted)",
    scope: "Manning's equation Q = (1/n) × A × R^(2/3) × S^(1/2) for open channel and pipe-full flow — roughness coefficients for all pipe/channel materials.",
    keyArticles: "Manning's eq: V = (1.486/n)R^(2/3)S^(1/2); Table 1 n-values (concrete n=0.013, HDPE n=0.009); §4 Hydraulic radius; §5 Grade determination",
    tools: [{ name: "Manning's Equation Calculator", path: "/mannings-equation" }],
    guides: [
      { title: "Manning's Open Channel Hydraulics: Uniform Flow, n Values & Trapezoidal Channel Design", slug: "manning-open-channel-hydraulics-guide" },
    ],
    tags: ["civil", "hydraulics", "Manning's equation", "open channel", "storm sewer", "pipe flow", "roughness"],
    domain: "civil",
  },
  {
    code: "ASTM D 2487-17",
    title: "Standard Practice for Classification of Soils for Engineering Purposes (USCS)",
    publisher: "ASTM",
    edition: "2017",
    scope: "Unified Soil Classification System (USCS) — soil group symbols (GW/GP/GM/GC/SW/SP/SM/SC/ML/CL/OL/MH/CH/OH/Pt) based on sieve and Atterberg limits.",
    keyArticles: "§9 Classification procedure; Table 1 Soil classification; §10 Atterberg limits (LL/PL/PI); Appendix X1 USCS flowchart",
    tools: [{ name: "Soil Profile Classifier", path: "/soil-profile" }],
    guides: [
      { title: "ASTM D 2487: Unified Soil Classification System — Classify Any Soil Sample", slug: "astm-d-2487-unified-soil-classification-guide" },
    ],
    tags: ["civil", "ASTM", "soil", "USCS", "classification", "geotechnical", "Atterberg limits"],
    domain: "civil",
  },

  /* ── Mechanical (new) ── */
  {
    code: "ISO 3320:2013",
    title: "Fluid Power Systems and Components — Cylinders — Bore Diameters and Piston Rod Diameters",
    publisher: "ISO",
    edition: "2013",
    scope: "Preferred bore and rod diameters for hydraulic/pneumatic cylinders, cylinder force outputs (F = P × A), stroke end-loading, and buckling check.",
    keyArticles: "Table 1 Preferred bore sizes (25–1000 mm); Table 2 Rod diameters; §5 Force calculation (F = P × π × D²/4); §7 Column buckling (Euler)",
    tools: [{ name: "Hydraulic Cylinder Calculator", path: "/hydraulic-cylinder-calculator" }],
    guides: [
      { title: "ISO 3320: Hydraulic Cylinder Bore Sizes, Force Calculation & Flow Rate for Fluid Power", slug: "iso-3320-hydraulic-cylinder-bore-guide" },
    ],
    tags: ["mechanical", "ISO", "hydraulic cylinder", "pneumatic", "bore", "force", "fluid power"],
    domain: "mechanical",
  },
  {
    code: "SAE HS-795 Spring Design Manual (1996)",
    title: "Spring Design Manual — AE-11",
    publisher: "SAE International",
    edition: "1996",
    scope: "Helical compression, extension, and torsion spring design — spring rate k = Gd⁴/(8D³n), stress correction (Wahl factor), free length, solid height.",
    keyArticles: "§2.1 Compression spring rate; §2.3 Wahl stress factor; §2.5 Natural frequency; §3 Extension spring; §4 Torsion spring",
    tools: [{ name: "Spring Design Calculator", path: "/spring-design-calculator" }],
    guides: [
      { title: "SAE HS-795: Helical Spring Rate, Wahl Stress Factor & Material Selection by Temperature", slug: "sae-hs-795-spring-design-manual-guide" },
    ],
    tags: ["mechanical", "SAE", "spring", "helical", "spring rate", "Wahl factor", "compression spring"],
    domain: "mechanical",
  },
  {
    code: "ISO 6983-1:2009",
    title: "Automation Systems and Integration — Numerical Control of Machines — Program Format and Definitions of Address Words (G-code / M-code)",
    publisher: "ISO",
    edition: "2009",
    scope: "Standard G-code and M-code definitions for CNC machining — preparatory functions (G00–G99), miscellaneous functions (M00–M99), modal groups.",
    keyArticles: "§5 G-code preparatory functions; Table 1 G-function codes; §6 M-code miscellaneous functions; §7 Program format; §8 Address words",
    tools: [{ name: "G-Code Translator / Optimizer", path: "/machinist-gcode-translator" }],
    guides: [
      { title: "ISO 6983-1: G-Code and M-Code Reference for CNC Programming", slug: "iso-6983-1-g-code-cnc-programming-reference" },
    ],
    tags: ["machine shop", "ISO", "G-code", "M-code", "CNC", "NC programming", "machining"],
    domain: "machineshop",
  },
  {
    code: "Machinery's Handbook (31st ed, 2020)",
    title: "Machinery's Handbook",
    publisher: "Industrial Press",
    edition: "31st ed (2020)",
    scope: "The universal machinist reference — speeds/feeds, spindle power (HPc = (MRR × Kp) / E), knurling geometry, thread geometry, surface finish, tolerances.",
    keyArticles: "p 1054 Cutting speed/feed; p 1073 Spindle power (HPc); p 1330 Knurling; p 1878 Thread data; p 2600 Surface finish; p 661 Tolerances/fits",
    tools: [
      { name: "CNC Feeds & Speeds", path: "/machinist-feeds-speeds" },
      { name: "Spindle Power Calculator", path: "/machinist-spindle-power" },
      { name: "Knurling Calculator", path: "/machinist-knurling" },
      { name: "Tap Drill Size Calculator", path: "/machinist-tap-drill" },
      { name: "Engine Builder Calculator", path: "/machinist-engine-builder" },
      { name: "Wood Lathe Calculator", path: "/machinist-wood-lathe" },
      { name: "Router / Wood Speed Calculator", path: "/machinist-router-wood" },
    ],
    guides: [
      { title: "Machinery's Handbook: Section Map and How to Find Any Machining Answer Fast", slug: "machinerys-handbook-reference-guide" },
    ],
    tags: ["machine shop", "machining", "speeds", "feeds", "spindle power", "knurling", "thread", "CNC"],
    domain: "machineshop",
  },

  /* ── Networking / IT (new) ── */
  {
    code: "RFC 1918 / RFC 4632 (CIDR)",
    title: "Address Allocation for Private Internets / Classless Inter-Domain Routing",
    publisher: "IETF",
    edition: "RFC 1918 (1996) / RFC 4632 (2006)",
    scope: "Private IPv4 address ranges (10/8, 172.16/12, 192.168/16), CIDR subnet notation, subnet mask calculation, host/network address derivation.",
    keyArticles: "RFC 1918 §3 Private address space; RFC 4632 §3 CIDR notation (prefix/length); §4 Aggregation rules; Appendix Subnetting examples",
    tools: [
      { name: "Subnet Calculator", path: "/subnet-calculator" },
      { name: "VLSM Planner", path: "/vlsm-planner" },
      { name: "IP Address Classifier", path: "/ip-classifier" },
    ],
    guides: [
      { title: "RFC 1918 / CIDR: Private IP Ranges, Subnetting & OT Network Segmentation", slug: "rfc-1918-private-ip-addressing-cidr-guide" },
    ],
    tags: ["networking", "IETF", "RFC 1918", "CIDR", "subnetting", "IPv4", "IP addressing"],
    domain: "cybersecurity",
  },
  {
    code: "IEEE 802.3-2022",
    title: "IEEE Standard for Ethernet",
    publisher: "IEEE",
    edition: "2022",
    scope: "Ethernet frame structure, 10/100/1G/10G/25G/100G physical layer specs, maximum frame rate (PPS = line rate / frame size), CSMA/CD, full-duplex operation.",
    keyArticles: "§3 CSMA/CD; §35 Gigabit media; §4.4 Frame format; §36 1000BASE-T; Appendix Theoretical max PPS = wire_rate / (frame_size + IFG)",
    tools: [
      { name: "Network PPS Calculator", path: "/network-pps" },
      { name: "Data Transfer Time", path: "/data-transfer-time" },
    ],
    guides: [
      { title: "IEEE 802.3-2022: Ethernet Speed Variants, Physical Layers & PoE for Industrial Devices", slug: "ieee-802-3-2022-ethernet-standard-guide" },
    ],
    tags: ["networking", "IEEE", "Ethernet", "PPS", "frame rate", "bandwidth", "throughput"],
    domain: "cybersecurity",
  },
  {
    code: "IEEE 802.11-2020",
    title: "IEEE Standard for Information Technology — Wireless LAN Medium Access Control and Physical Layer Specifications",
    publisher: "IEEE",
    edition: "2020",
    scope: "Wi-Fi path loss models (Friis equation, log-distance), RSSI limits, 2.4/5/6 GHz channel plans, SNR requirements for MCS index, link budget.",
    keyArticles: "§17 OFDM PHY (802.11a/g/n/ac/ax); Friis: Pr = Pt + Gt + Gr - PL; §20 802.11n MCS table; Appendix E Path loss exponents",
    tools: [{ name: "Wi-Fi Path Loss Calculator", path: "/wifi-path-loss" }],
    guides: [
      { title: "IEEE 802.11-2020: Wi-Fi 6 vs Wi-Fi 5, WPA3 Security & Industrial Wireless Considerations", slug: "ieee-802-11-2020-wifi-standard-guide" },
    ],
    tags: ["networking", "IEEE", "Wi-Fi", "path loss", "Friis", "RSSI", "link budget", "wireless"],
    domain: "cybersecurity",
  },
  {
    code: "ITU-T G.711 / G.729",
    title: "Pulse Code Modulation (PCM) of Voice Frequencies / Coding of Speech at 8 kbit/s",
    publisher: "ITU-T",
    edition: "G.711 (1988) / G.729 (1996)",
    scope: "VoIP codec bandwidth: G.711 = 64 kbps (or ~87 kbps with overhead), G.729 = 8 kbps. Packet overhead, jitter buffer, MOS score, simultaneous call capacity.",
    keyArticles: "G.711 §4 PCM encoding (A-law/μ-law); G.729 §3 CS-ACELP; RTP overhead = 40 bytes/packet; BW = (codec_kbps + overhead) × PPS / 1000",
    tools: [{ name: "VoIP Bandwidth Calculator", path: "/voip-bandwidth" }],
    guides: [
      { title: "ITU-T G.711 / G.729: PCM vs CS-ACELP — Voice Quality, Bandwidth & VoIP Planning", slug: "itu-t-g711-g729-voice-codec-guide" },
    ],
    tags: ["networking", "ITU-T", "VoIP", "G.711", "G.729", "codec", "bandwidth", "call capacity"],
    domain: "cybersecurity",
  },
  {
    code: "IEC 61784-2:2019",
    title: "Industrial Networks — Profiles — Part 2: Additional Fieldbus Profiles for Real-Time Networks Based on ISO/IEC 8802-3",
    publisher: "IEC",
    edition: "2019",
    scope: "Real-time industrial Ethernet profiles — PROFINET, EtherNet/IP, EtherCAT, POWERLINK cycle time constraints, jitter budget, switch latency.",
    keyArticles: "§5 Communication profile families; CPF 2 PROFINET (10 µs cycle); CPF 2/3 EtherNet/IP; CPF 12 EtherCAT; §6 Timing requirements",
    tools: [
      { name: "Industrial Ethernet Timing", path: "/industrial-ethernet" },
      { name: "SCADA Tag Bandwidth", path: "/scada-tag-bandwidth" },
    ],
    guides: [
      { title: "IEC 61784-2: PROFINET vs EtherNet/IP vs EtherCAT — Real-Time Performance Comparison", slug: "iec-61784-2-fieldbus-profinet-guide" },
    ],
    tags: ["industrial", "IEC", "PROFINET", "EtherNet/IP", "EtherCAT", "industrial Ethernet", "real-time", "fieldbus"],
    domain: "industrial",
  },
  {
    code: "ITIL 4 (2019)",
    title: "Information Technology Infrastructure Library — Service Value System",
    publisher: "AXELOS",
    edition: "2019",
    scope: "IT service management — SLA availability targets (99.9%/99.99%/99.999%), MTTR, MTBF, change advisory board, incident/problem management.",
    keyArticles: "§5.2 Service value chain; §5.6.2 SLA metrics; Availability = MTBF / (MTBF + MTTR); Four practices: Incident, Problem, Change, Service Desk",
    tools: [
      { name: "SLA Uptime Calculator", path: "/sla-uptime" },
      { name: "DC Availability MTBF", path: "/dc-availability-mtbf" },
      { name: "DORA Metrics", path: "/dora-metrics" },
    ],
    guides: [
      { title: "ITIL 4: Service Value System, Incident Management & Configuration Management for IT", slug: "itil-4-service-management-guide" },
    ],
    tags: ["IT", "ITIL", "SLA", "availability", "MTTR", "MTBF", "service management", "uptime"],
    domain: "cybersecurity",
  },

  /* ── Manufacturing / Quality (new) ── */
  {
    code: "AIAG SPC 2nd Edition (2005)",
    title: "Statistical Process Control Reference Manual",
    publisher: "AIAG",
    edition: "2nd ed (2005)",
    scope: "X̄-R charts, Cpk/Cp/Pp/Ppk indices, control limits (UCL = X̄ + 3σ), measurement system analysis, process capability for automotive supply chain.",
    keyArticles: "§3 Control charts; §4 Process capability; Cp = (USL–LSL)/6σ; Cpk = min[(USL–μ)/3σ, (μ–LSL)/3σ]; Appendix D Constants (A2, D3, D4)",
    tools: [{ name: "Process Capability (Cpk)", path: "/process-capability" }],
    guides: [
      { title: "AIAG SPC Manual: X-bar/R Charts, Cp vs Cpk & Process Capability Explained", slug: "aiag-spc-statistical-process-control-guide" },
    ],
    tags: ["manufacturing", "AIAG", "SPC", "Cpk", "control chart", "process capability", "quality"],
    domain: "industrial",
  },
  {
    code: "APICS CPIM / ASCM Body of Knowledge",
    title: "APICS Certified in Production and Inventory Management — Body of Knowledge",
    publisher: "ASCM / APICS",
    edition: "2022",
    scope: "Operations management principles — Economic Order Quantity (EOQ = √(2DS/H)), queuing theory (M/M/1), line balancing, takt time, inventory models.",
    keyArticles: "Module 2 Master planning; Module 4 MRP/ERP; EOQ = √(2DS/H); Little's Law: L = λW; Line balance efficiency = ΣTask times / (n × cycle time)",
    tools: [
      { name: "EOQ Calculator", path: "/eoq-calculator" },
      { name: "Queuing Theory Calculator", path: "/queuing-calculator" },
      { name: "Line Balancing Calculator", path: "/line-balancing" },
    ],
    guides: [
      { title: "APICS CPIM: MRP, Capacity Planning & Inventory Management for Industrial Programs", slug: "apics-cpim-supply-chain-guide" },
    ],
    tags: ["manufacturing", "APICS", "EOQ", "queuing", "line balancing", "inventory", "operations management"],
    domain: "industrial",
  },

  /* ── Agile / DevOps (new) ── */
  {
    code: "Scrum Guide 2020",
    title: "The Scrum Guide — The Definitive Guide to Scrum: The Rules of the Game",
    publisher: "Scrum.org",
    edition: "November 2020",
    scope: "Sprint planning, capacity, velocity, sprint backlog sizing — empirical process control for complex product development.",
    keyArticles: "§ Sprint Planning: capacity × velocity; § Daily Scrum; § Sprint Review/Retrospective; Definition of Done; Product Backlog refinement",
    tools: [{ name: "Sprint Planner / Capacity", path: "/sprint-planner" }],
    guides: [
      { title: "Scrum Guide 2020: Sprints, Ceremonies, Roles & Applying Scrum to Engineering Projects", slug: "scrum-guide-2020-agile-project-management" },
    ],
    tags: ["agile", "Scrum", "sprint", "velocity", "capacity", "backlog", "DevOps"],
    domain: "projectcontrols",
  },
  {
    code: "DORA / Accelerate (2018)",
    title: "Accelerate: The Science of Lean Software and DevOps — DORA Four Key Metrics",
    publisher: "DORA / Google Cloud",
    edition: "2018 (annual State of DevOps Reports)",
    scope: "Deployment Frequency, Lead Time for Changes, Change Failure Rate, Time to Restore Service — the four metrics that predict organizational software delivery performance.",
    keyArticles: "Ch 2 Deployment frequency (Elite: on demand); Ch 3 Lead time (Elite: <1 hr); Change failure rate (Elite: 0–15%); MTTR (Elite: <1 hr)",
    tools: [
      { name: "DORA Metrics Calculator", path: "/dora-metrics" },
      { name: "CI Pipeline Analyzer", path: "/ci-pipeline" },
      { name: "Jenkins Capacity Planner", path: "/jenkins-capacity" },
      { name: "Jenkinsfile Generator", path: "/jenkinsfile-generator" },
    ],
    guides: [
      { title: "DORA / Accelerate: Deployment Frequency, Lead Time, MTTR & Change Failure Rate", slug: "dora-accelerate-devops-metrics-guide" },
    ],
    tags: ["DevOps", "DORA", "deployment frequency", "lead time", "change failure", "MTTR", "CI/CD"],
    domain: "cybersecurity",
  },

  /* ── Electronics (new) ── */
  {
    code: "IPC-2221B (2012)",
    title: "Generic Standard on Printed Board Design",
    publisher: "IPC",
    edition: "2012",
    scope: "PCB copper trace width for current capacity — IPC-2221 formula: W = I / (k × ΔT^0.44 × A^0.725), internal vs external traces, temperature rise, via sizing.",
    keyArticles: "§6.2 Conductor spacing; §6.2.1 Minimum conductor width; Table 6-1 Conductor spacing vs voltage; §8 Thermal considerations",
    tools: [{ name: "PCB Trace Width Calculator", path: "/pcb-trace-width" }],
    guides: [
      { title: "IPC-2221B: PCB Trace Width, Conductor Clearance & Layer Stack-Up for Electronics Design", slug: "ipc-2221b-pcb-design-standard-guide" },
    ],
    tags: ["electronics", "IPC", "PCB", "trace width", "current capacity", "temperature rise", "copper"],
    domain: "electrical",
  },
  {
    code: "IEC 60062:2016",
    title: "Marking Codes for Resistors and Capacitors",
    publisher: "IEC",
    edition: "2016",
    scope: "Color-band code for resistors (4/5/6 band), capacitor marking, E-series preferred values (E6/E12/E24/E48/E96/E192), tolerance codes.",
    keyArticles: "§4 Resistor color code; Table 1 Color multipliers; §5 Capacitor code; §6 E-series values; Table 3 Tolerance abbreviations",
    tools: [
      { name: "Resistor Color Code", path: "/resistor-color-code" },
      { name: "Voltage Divider Calculator", path: "/voltage-divider" },
      { name: "RC Time Constant", path: "/rc-time-constant" },
      { name: "RLC Resonance Calculator", path: "/rlc-resonance" },
      { name: "Op-Amp Gain Calculator", path: "/op-amp-gain" },
    ],
    guides: [
      { title: "IEC 60062: Resistor Color Bands, Capacitor Marking Codes & Component Reading Reference", slug: "iec-60062-resistor-capacitor-color-codes-guide" },
    ],
    tags: ["electronics", "IEC", "resistor", "color code", "E-series", "capacitor", "RC circuit", "op-amp"],
    domain: "electrical",
  },

  /* ── Storage / Data (new) ── */
  {
    code: "SNIA Dictionary / RAID Advisory Board",
    title: "SNIA Shared Storage Model — RAID Level Definitions",
    publisher: "Storage Networking Industry Association (SNIA)",
    edition: "Current (2022)",
    scope: "RAID 0/1/5/6/10/50/60 — usable capacity, fault tolerance, write penalty, minimum drives, rebuild time estimation.",
    keyArticles: "RAID 5: usable = (n-1) × disk; RAID 6: usable = (n-2) × disk; RAID 10: usable = n/2 × disk; Write penalty: RAID 5 = 4 I/Os per write",
    tools: [{ name: "RAID Capacity Calculator", path: "/raid-calculator" }],
    guides: [
      { title: "SNIA / RAID Advisory Board: RAID 0/1/5/6/10 — Protection, Capacity & When to Use Each", slug: "snia-dictionary-raid-storage-guide" },
    ],
    tags: ["IT", "SNIA", "RAID", "storage", "fault tolerance", "capacity", "redundancy"],
    domain: "datacenter",
  },

  /* ── Networking / Protocols (final) ── */
  {
    code: "RFC 793 / RFC 5681 (TCP)",
    title: "Transmission Control Protocol / TCP Congestion Control",
    publisher: "IETF",
    edition: "RFC 793 (1981) / RFC 5681 (2009)",
    scope: "TCP throughput (Mathis formula: BW ≤ MSS / (RTT × √p)), slow start, congestion avoidance, retransmission timeouts, exponential backoff (RFC 6298).",
    keyArticles: "RFC 793 §3.4 Sequence numbers; RFC 5681 §3.1 Slow start; RFC 6298 §2 RTO = SRTT + 4×RTTVAR; Mathis formula: BW = MSS/(RTT×√loss)",
    tools: [
      { name: "TCP Throughput Calculator", path: "/tcp-throughput" },
      { name: "API Retry Backoff Calculator", path: "/api-retry-backoff" },
    ],
    guides: [
      { title: "RFC 793 TCP: Three-Way Handshake, Flow Control & Industrial Protocol Implications", slug: "rfc-793-tcp-protocol-networking-guide" },
    ],
    tags: ["networking", "IETF", "TCP", "throughput", "congestion", "backoff", "RTT", "MSS"],
    domain: "cybersecurity",
  },

  /* ── Software Engineering (final) ── */
  {
    code: "POSIX.1-2017 (IEEE Std 1003.1-2017)",
    title: "IEEE Standard for Information Technology — Portable Operating System Interface (POSIX)",
    publisher: "IEEE / The Open Group",
    edition: "2017",
    scope: "Shell and utilities specification — crontab syntax (minute/hour/day/month/weekday fields), git command interface, file system hierarchy, process control.",
    keyArticles: "§2.14 Crontab syntax; §1.4 Shell grammar; Appendix B POSIX utilities; cron field: m h dom mon dow; §12.2 Utility conventions",
    tools: [
      { name: "Cron Expression Builder", path: "/cron-builder" },
      { name: "Git Command Builder", path: "/git-command-builder" },
    ],
    guides: [
      { title: "POSIX.1-2017: POSIX APIs, Real-Time Extensions & Why It Matters for Safety Software", slug: "posix-1-2017-unix-standard-guide" },
    ],
    tags: ["software", "POSIX", "IEEE", "cron", "shell", "git", "Unix", "utilities"],
    domain: "cybersecurity",
  },
  {
    code: "ISO/IEC 25010:2011",
    title: "Systems and Software Quality Requirements and Evaluation (SQuaRE) — Quality Model",
    publisher: "ISO/IEC",
    edition: "2011",
    scope: "Software quality characteristics — performance efficiency (time behaviour, resource utilisation), reliability, maintainability, scalability, deployability.",
    keyArticles: "§4.2 Performance efficiency; §4.2.2 Time behaviour (response time, throughput); §4.2.3 Resource utilisation; §4.4 Reliability; §4.7 Maintainability",
    tools: [
      { name: "Load Test Planner", path: "/load-test-calculator" },
      { name: "K8s Resource Planner", path: "/k8s-resource-planner" },
    ],
    guides: [
      { title: "ISO/IEC 25010: Eight Software Quality Characteristics & How to Specify Them Measurably", slug: "iso-iec-25010-software-quality-model-guide" },
    ],
    tags: ["software", "ISO", "quality", "performance", "reliability", "load testing", "resource utilization"],
    domain: "cybersecurity",
  },
  {
    code: "Semantic Versioning 2.0.0",
    title: "Semantic Versioning Specification (SemVer)",
    publisher: "semver.org",
    edition: "2.0.0",
    scope: "MAJOR.MINOR.PATCH versioning — MAJOR for breaking changes, MINOR for new backward-compatible features, PATCH for bug fixes. Pre-release labels, build metadata.",
    keyArticles: "§2 MAJOR.MINOR.PATCH; §4 MAJOR > 0 = stable; §8 Pre-release (alpha/beta/rc); §10 Build metadata (+001); §11 Precedence rules",
    tools: [{ name: "SemVer Calculator", path: "/semver-calculator" }],
    guides: [
      { title: "Semantic Versioning 2.0.0: MAJOR.MINOR.PATCH Rules & Package Range Specifiers", slug: "semantic-versioning-2-0-0-software-versioning" },
    ],
    tags: ["software", "SemVer", "versioning", "release", "MAJOR", "MINOR", "PATCH", "API"],
    domain: "cybersecurity",
  },

  /* ── AI Governance & Federal Cyber Policy ── */
  {
    code: "EU AI Act (Reg. 2024/1689)",
    title: "Regulation (EU) 2024/1689 — Artificial Intelligence Act",
    publisher: "European Parliament & Council",
    edition: "In force Aug 2024; phased applicability 2025–2027",
    scope: "Risk-based classification for AI systems deployed in or affecting EU persons. High-risk AI (Annex III: biometrics, critical infrastructure, education, employment, essential services, law enforcement, migration, justice) requires conformity assessments, technical documentation, human oversight, and registration in the EU AI database before market placement. GPAI models (≥ 10²⁵ FLOPs systemic threshold) carry additional obligations. Art. 13 mandates transparency to deployers; Art. 14 mandates meaningful human oversight; Art. 22 permits automation only where EU law expressly allows.",
    keyArticles: "Art. 6–7 High-risk classification; Art. 9 Risk management system; Art. 10 Data governance; Art. 13 Transparency & info provision; Art. 14 Human oversight — 'stop' button; Art. 22 AI decision-making — automation boundary; Art. 51–53 GPAI models; Art. 71 Penalties (€30M or 6% global turnover)",
    tools: [
      { name: "NIST AI RMF Governance Scorer", path: "/nist-ai-rmf" },
      { name: "NIST CSF 2.0 Maturity Assessor", path: "/nist-csf-assessment" },
    ],
    guides: [
      { title: "EU AI Act: High-Risk AI Classification & Art. 13/14/22 Compliance Checklist", slug: "eu-ai-act-high-risk-classification-compliance-checklist" },
    ],
    tags: ["cybersecurity", "AI governance", "EU", "EU AI Act", "high-risk AI", "GPAI", "human oversight", "Art. 14", "Art. 22"],
    domain: "cybersecurity",
  },
  {
    code: "EO 14028 (May 2021)",
    title: "Executive Order on Improving the Nation's Cybersecurity",
    publisher: "White House / CISA / NIST / OMB",
    edition: "May 12, 2021",
    scope: "Baseline cybersecurity mandate for all federal contractors and suppliers. Requires software bill of materials (SBOM), zero trust architecture migration, EDR deployment, MFA, encryption at rest and in transit, cloud security standards, incident reporting to CISA within 72 hours, and adoption of NIST SP 800-218 secure software development framework. Basis for OMB M-22-09 (Zero Trust Strategy) and OMB M-21-31 (logging requirements).",
    keyArticles: "§4 Security of the Software Supply Chain (SBOM); §3 Modernizing Federal Cybersecurity (zero trust, MFA); §6 Standardizing Federal Cybersecurity Playbooks; §7 Improving Detection (EDR, log retention); §9 National Security Systems",
    tools: [
      { name: "NIST CSF 2.0 Maturity Assessor", path: "/nist-csf-assessment" },
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "HTTP Security Headers", path: "/http-security-headers" },
    ],
    guides: [
      { title: "NIST 800-82 Rev 3: Securing ICS, SCADA, and OT Networks", slug: "nist-sp-800-82-ics-scada-cybersecurity-guide" },
    ],
    tags: ["cybersecurity", "EO 14028", "federal", "SBOM", "zero trust", "MFA", "CISA", "supply chain", "incident reporting"],
    domain: "cybersecurity",
  },
  {
    code: "CMMC 2.0 (32 CFR Part 170)",
    title: "Cybersecurity Maturity Model Certification — Level 2",
    publisher: "U.S. Department of Defense",
    edition: "Final Rule, Dec 2024 (effective Jan 2025)",
    scope: "DoD contractor cybersecurity certification program. Level 1 (15 practices, annual self-assessment) covers all DoD contractors handling FCI. Level 2 (110 practices — maps 1:1 to NIST SP 800-171 Rev 2) covers contractors handling CUI; requires triennial third-party C3PAO assessment or annual self-assessment for non-critical programs. Level 3 (DFARS 252.204-7012 + NIST SP 800-172) applies to critical CUI. CMMC must appear in all applicable DoD solicitations post-rulemaking. Failure to achieve required CMMC Level = contract ineligibility.",
    keyArticles: "§170.3 Definitions (FCI, CUI, CMMC Level); §170.14 Level 2 requirements — all 110 NIST 800-171 Rev 2 practices; §170.17 Level 3 — 24 enhanced practices; §170.21 C3PAO requirements; §170.22 OSC obligations; Appendix A CMMC practice/process alignment table",
    tools: [
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "NIST CSF 2.0 Maturity Assessor", path: "/nist-csf-assessment" },
    ],
    guides: [
      { title: "NIST 800-171 Self-Assessment Guide: Scoring All 110 Requirements", slug: "nist-800-171-self-assessment-guide" },
    ],
    tags: ["cybersecurity", "CMMC", "DoD", "CUI", "FCI", "Level 2", "C3PAO", "DFARS", "contractor", "800-171"],
    domain: "cybersecurity",
  },

  /* ── Project Controls — new deep coverage ── */
  {
    code: "DOE Order 413.3B",
    title: "Program and Project Management for the Acquisition of Capital Assets",
    publisher: "U.S. Department of Energy",
    edition: "Change 5 (2023)",
    scope: "The governing framework for all DOE capital projects — Critical Decision (CD-0 through CD-4) gate reviews, Total Project Cost (TPC) baseline, EVMS compliance thresholds, Earned Value trigger (CD-2 ≥ $100M), and annual Independent Project Reviews (IPR).",
    keyArticles: "CD-0 Approve mission need; CD-1 Approve alternative selection & cost range; CD-2 Approve performance baseline (TPC, schedule, scope); CD-3 Approve start of construction; CD-4 Approve project completion; §11 EVMS requirements; Attachment E Independent project reviews",
    tools: [
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "EVM Dashboard", path: "/evm-dashboard" },
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "EAC Calculator", path: "/eac-calculator" },
      { name: "TCPI Calculator", path: "/tcpi-calculator" },
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
      { name: "Risk Register & Monte Carlo", path: "/risk-register" },
    ],
    guides: [
      { title: "DOE Order 413.3B: CD-0 to CD-4 Capital Project Gate Framework", slug: "doe-order-413-3b-capital-project-management-federal" },
    ],
    tags: ["project controls", "DOE", "federal", "capital project", "CD gate", "TPC", "EVMS", "nuclear", "decommissioning"],
    domain: "projectcontrols",
  },
  {
    code: "DCMA 14-Point Schedule Assessment",
    title: "Defense Contract Management Agency — 14-Point Schedule Assessment",
    publisher: "DCMA",
    edition: "2018",
    scope: "The standard government schedule health check — 14 metrics covering Logic (missing predecessors/successors), Leads (no negative lags), Lags (limited), Relationship types, Hard constraints, High float (>44 WD), Negative float, High duration (>44 WD), Invalid dates, Resource loading, Baseline execution index (BEI), Missing actual dates, Invalid remaining duration, and Critical path test.",
    keyArticles: "Metric 1 Logic (0% missing); Metric 6 High float <5%; Metric 7 Negative float 0%; Metric 10 BEI ≥ 0.95; Metric 11 Critical path length index (CPLI) ≥ 0.95; Metric 14 Critical path test",
    tools: [
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
    ],
    guides: [
      { title: "DCMA 14-Point: All 14 Schedule Health Checks and Acceptable Thresholds", slug: "dcma-14-point-schedule-assessment-guide" },
    ],
    tags: ["project controls", "DCMA", "schedule health", "14-point", "logic", "float", "BEI", "CPLI", "government"],
    domain: "projectcontrols",
  },
  {
    code: "GAO Schedule Assessment Guide (2015)",
    title: "Schedule Assessment Guide: Best Practices for Project Schedules",
    publisher: "U.S. Government Accountability Office",
    edition: "2015 (GAO-16-89G)",
    scope: "10 best practices for federal project schedules: capturing all work (WBS), sequencing all activities, assigning resources, establishing a critical path, confirming the schedule is risk-adjusted, checking that total float is reasonable (≤ 44 WD), and ensuring the horizontal traceability of cost and schedule.",
    keyArticles: "BP-1 Capture all work; BP-3 Sequence activities; BP-5 Assign resources; BP-7 Establish critical path; BP-8 Risk-adjust schedule (Monte Carlo); BP-9 Baseline; BP-10 Update using EVM",
    tools: [
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
      { name: "EVM Dashboard", path: "/evm-dashboard" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
    ],
    guides: [
      { title: "GAO Schedule Assessment Guide: 10 Best Practices for a Reliable IMS", slug: "gao-schedule-assessment-guide-2015" },
    ],
    tags: ["project controls", "GAO", "schedule", "best practices", "critical path", "federal", "WBS", "government"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 29R-03 (Rev 2011)",
    title: "Forensic Schedule Analysis",
    publisher: "AACE International",
    edition: "Rev 2011",
    scope: "Methods for quantifying construction delay — As-Planned vs As-Built (APAB), Windows Analysis, Time Impact Analysis (TIA), Collapsed As-Built (CAB). Used for claims, change orders, and delay dispute resolution.",
    keyArticles: "§3.4 As-Planned vs As-Built comparison; §3.5 Impacted As-Planned (IAP); §3.6 Time Impact Analysis (TIA — prospective/retrospective); §3.8 Collapsed As-Built (But-For); §4 Presentation of results",
    tools: [
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "EVM Calculator", path: "/evm-calculator" },
    ],
    guides: [
      { title: "AACE RP 29R-03: Forensic Schedule Analysis — Delay Claims & TIA Explained", slug: "aace-rp-29r-03-forensic-schedule-analysis-guide" },
    ],
    tags: ["project controls", "AACE", "forensic schedule", "delay analysis", "TIA", "claims", "As-Built", "As-Planned"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 40R-08 (Rev 2017)",
    title: "Contingency Estimating — General Principles",
    publisher: "AACE International",
    edition: "Rev 2017",
    scope: "Methodology for quantifying contingency — Expected Value (EV = Σ Pᵢ × Cᵢ), Monte Carlo simulation, decision tree analysis, and the relationship between estimate class and appropriate contingency range (Class 5: 20–100%, Class 1: 3–10%).",
    keyArticles: "§3.2 Expected value method; §3.3 Monte Carlo simulation; §4 Contingency vs management reserve; Table 2 Contingency by estimate class; §5 Documentation (basis of estimate)",
    tools: [
      { name: "Risk Register & Monte Carlo", path: "/risk-register" },
      { name: "Three-Point PERT Estimate", path: "/three-point-estimate" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
    ],
    guides: [
      { title: "AACE RP 40R-08: Expected Value Method & Monte Carlo for Cost Contingency", slug: "aace-rp-40r-08-contingency-risk-determination" },
    ],
    tags: ["project controls", "AACE", "contingency", "risk reserve", "Monte Carlo", "expected value", "cost risk"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 52R-06 (Rev 2012)",
    title: "Time Impact Analysis — As Applied in Construction",
    publisher: "AACE International",
    edition: "Rev 2012",
    scope: "Step-by-step Time Impact Analysis (TIA) procedure — identify fragnets, insert into contemporaneous schedule, measure impact to completion date. The industry standard for proving schedule delay entitlement.",
    keyArticles: "Step 1 Identify impacting event; Step 2 Identify contemporaneous schedule; Step 3 Build fragnet; Step 4 Insert fragnet; Step 5 Measure delay (pre/post critical path); §4 Concurrent delay principles",
    tools: [
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
    ],
    guides: [
      { title: "AACE RP 52R-06: Integrated Cost-Schedule Risk — Joint Monte Carlo Simulation", slug: "aace-rp-52r-06-schedule-risk-analysis-guide" },
    ],
    tags: ["project controls", "AACE", "TIA", "time impact", "fragnet", "schedule delay", "claims", "construction"],
    domain: "projectcontrols",
  },
  {
    code: "PMI Practice Standard for Scheduling (3rd ed)",
    title: "Practice Standard for Scheduling",
    publisher: "PMI",
    edition: "3rd ed (2019)",
    scope: "Schedule development from WBS through baseline — activity definition, duration estimating (3-point PERT: tE = (O + 4M + P)/6), network diagramming, critical path method (CPM), schedule compression (crashing vs fast-tracking), and schedule control.",
    keyArticles: "§5 Activity list; §6 Duration estimation (PERT 3-point); §7 Network diagram (PDM); §8 CPM (Critical Path Method); §9 Schedule compression: crashing (cost ↑) vs fast-tracking (risk ↑); §11 Schedule baseline",
    tools: [
      { name: "Three-Point PERT Estimate", path: "/three-point-estimate" },
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "S-Curve Generator (EVM)", path: "/s-curve-generator" },
    ],
    guides: [
      { title: "PMI Practice Standard for Scheduling: Schedule Quality, CPLI & SPI Metrics", slug: "pmi-practice-standard-scheduling-3rd-ed" },
    ],
    tags: ["project controls", "PMI", "schedule", "CPM", "PERT", "critical path", "crashing", "fast-tracking"],
    domain: "projectcontrols",
  },
  {
    code: "ISO 31000:2018",
    title: "Risk Management — Guidelines",
    publisher: "ISO",
    edition: "2018",
    scope: "Risk management framework and process — risk identification, qualitative/quantitative assessment (likelihood × consequence matrix), risk treatment (avoid/reduce/transfer/accept), risk register, and residual risk. The international standard referenced in all major project frameworks.",
    keyArticles: "§6.3 Scope, context, criteria; §6.4 Risk assessment (identification, analysis, evaluation); §6.5 Risk treatment (4Ts: Tolerate/Treat/Transfer/Terminate); §6.6 Recording and reporting; Annex A Risk matrix",
    tools: [
      { name: "Risk Register & Monte Carlo", path: "/risk-register" },
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
      { name: "Three-Point PERT Estimate", path: "/three-point-estimate" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "EAC Calculator", path: "/eac-calculator" },
    ],
    guides: [
      { title: "ISO 31000:2018: Risk Management Principles, Framework, and Process", slug: "iso-31000-2018-risk-management-framework-guide" },
    ],
    tags: ["project controls", "ISO", "risk management", "risk register", "risk matrix", "likelihood", "consequence", "treatment"],
    domain: "projectcontrols",
  },
  {
    code: "CSI MasterFormat 2020",
    title: "Master List of Numbers and Titles for the Construction Industry",
    publisher: "Construction Specifications Institute (CSI)",
    edition: "2020",
    scope: "50-division cost breakdown structure (Division 00–49) — the universal WBS/CBS for construction estimating. Organizes scope into bid divisions (01 General Requirements, 03 Concrete, 22 Plumbing, 26 Electrical, 28 Electronic Safety & Security). Used in every US construction BOQ.",
    keyArticles: "Div 00 Procurement; Div 01 General requirements (overhead/profit/temp facilities); Div 03 Concrete; Div 05 Metals; Div 26 Electrical; Div 40 Process interconnections; Div 48 Electrical power generation",
    tools: [
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "Construction Management", path: "/construction-management" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
    ],
    guides: [
      { title: "CSI MasterFormat 2020: Division Structure, Section Numbering & Spec Format", slug: "csi-masterformat-2020-construction-specifications" },
    ],
    tags: ["project controls", "CSI", "MasterFormat", "WBS", "CBS", "division", "estimating", "BOQ", "construction"],
    domain: "projectcontrols",
  },
  {
    code: "NEC4 (2017)",
    title: "New Engineering Contract — 4th Edition",
    publisher: "ICE Publishing",
    edition: "2017",
    scope: "Modern collaborative contract framework — Engineering and Construction Contract (ECC), option clauses (A Fixed Price, B Remeasured, C Target, D Cost-Reimbursable, E Alliances), compensation events (CEs), early warning notices, programme requirements (Clause 31–32).",
    keyArticles: "Clause 31 Programme (8-week logic network, float, critical path); Clause 32 Revised programme on CE acceptance; Clause 60–65 Compensation events; Clause 11.2(27) Defined cost; Z clauses KPI regime",
    tools: [
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "Construction Management", path: "/construction-management" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
    ],
    guides: [
      { title: "NEC4 2017: Activity Schedule Payment, Compensation Events & Early Warning System", slug: "nec4-2017-engineering-contract-guide" },
    ],
    tags: ["project controls", "NEC4", "contract", "compensation event", "programme", "collaborative", "ECC", "UK"],
    domain: "projectcontrols",
  },
  {
    code: "FIDIC Yellow Book (2017)",
    title: "Conditions of Contract for Plant and Design-Build (Yellow Book)",
    publisher: "FIDIC",
    edition: "2nd ed (2017)",
    scope: "EPC/design-build contract framework — Employer's Requirements, Contractor's design, Sub-Clause 8 (programme, extension of time), Sub-Clause 20 (claims procedure), Variation Orders (Sub-Clause 13), and Delay Damages.",
    keyArticles: "Sub-Clause 8.3 Programme (6-week detailed programme); Sub-Clause 8.5 Extension of time (EOT); Sub-Clause 13 Variations; Sub-Clause 20.1 Claims (28-day notice); Sub-Clause 15.2 Termination",
    tools: [
      { name: "Schedule Compression", path: "/schedule-compression" },
      { name: "Construction Management", path: "/construction-management" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "EVM Calculator", path: "/evm-calculator" },
    ],
    guides: [
      { title: "FIDIC Yellow Book 2017: Risk Allocation, Notice Requirements & DAAB Process", slug: "fidic-yellow-book-2017-engineering-contracts" },
    ],
    tags: ["project controls", "FIDIC", "EPC", "design-build", "EOT", "claim", "variation", "international", "contract"],
    domain: "projectcontrols",
  },
  {
    code: "RICS NRM2 (2nd ed, 2012)",
    title: "New Rules of Measurement: Detailed Measurement for Building Works",
    publisher: "RICS",
    edition: "2nd ed (2012)",
    scope: "Quantity surveying measurement rules for bills of quantities (BOQ) — work section structure, SMM coding, provisional sums, prime cost sums, dayworks, preliminaries, and overheads & profit. The UK/international benchmark for QS practice.",
    keyArticles: "§1.4 Hierarchy: Preliminaries → Measured work → Provisional sums; §2 BOQ structure; §4 Specification/description; Appendix A Work section structure; Appendix B Provisional sum allowances",
    tools: [
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "Construction Management", path: "/construction-management" },
    ],
    guides: [
      { title: "RICS NRM2: Quantity Surveying, Bill of Quantities & Elemental Cost Plans", slug: "rics-nrm2-construction-cost-planning-guide" },
    ],
    tags: ["project controls", "RICS", "NRM2", "quantity surveying", "BOQ", "bill of quantities", "SMM", "measurement", "QS"],
    domain: "projectcontrols",
  },
  {
    code: "FAR / DFARS (Title 48 CFR)",
    title: "Federal Acquisition Regulation / Defense Federal Acquisition Regulation Supplement",
    publisher: "GSA / DoD",
    edition: "Current (2024)",
    scope: "Mandatory clauses for US government contracts — Cost Accounting Standards (CAS), EVMS applicability thresholds (DFARS 252.234-7002 for contracts ≥ $20M), contract pricing (FAR Part 15), cost reimbursement rules, and termination for convenience settlement.",
    keyArticles: "FAR 52.234-2 Notice of EVM System; DFARS 252.234-7001 Notice (≥$20M/$50M); FAR Part 31 Cost principles; FAR 52.232-20 Limitation of cost; FAR 49 Termination; CAS 401–420 Cost accounting",
    tools: [
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "TCPI Calculator", path: "/tcpi-calculator" },
      { name: "EAC Calculator", path: "/eac-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
    ],
    guides: [
      { title: "FAR / DFARS: EVMS, CAS & Quality Requirements for DOE Nuclear Contracts", slug: "far-dfars-government-contracting-nuclear-guide" },
    ],
    tags: ["project controls", "FAR", "DFARS", "federal contract", "CAS", "EVMS", "government", "acquisition", "cost accounting"],
    domain: "projectcontrols",
  },

  /* ── Nuclear D&D — deep coverage ── */
  {
    code: "10 CFR 50.82",
    title: "Termination of License — Decommissioning",
    publisher: "NRC",
    edition: "Current (2024)",
    scope: "The NRC's procedural pathway from reactor shutdown to license termination — Post-Shutdown Decommissioning Activities Report (PSDAR), site-specific Decommissioning Cost Estimate (DCE), ALARA review, and completion milestones. Governs DECON, SAFSTOR, and ENTOMB strategies.",
    keyArticles: "§50.82(a)(1) Certify permanent cessation ≤ 30 days; §50.82(a)(3) Submit PSDAR within 2 yrs; §50.82(a)(4) DCE requirements (major cost elements, contingency); §50.82(a)(8) Complete D&D within 60 yrs; §50.82(a)(9) Final Radiation Survey Plan",
    tools: [
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Decay Storage Calculator", path: "/decay-storage" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
      { name: "Timeline Estimator", path: "/timeline-estimator" },
      { name: "Decon Method Selector", path: "/decon-method-selector" },
    ],
    guides: [
      { title: "10 CFR 50.82: PSDAR, License Termination Plan & NRC Release", slug: "10-cfr-50-82-nuclear-decommissioning-notification-certifications" },
    ],
    tags: ["nuclear", "NRC", "decommissioning", "license termination", "PSDAR", "DCE", "DECON", "SAFSTOR", "10 CFR 50"],
    domain: "nuclear",
  },
  {
    code: "10 CFR 50.75",
    title: "Reporting and Recordkeeping for Decommissioning Planning — Financial Assurance",
    publisher: "NRC",
    edition: "Current (2024)",
    scope: "Financial assurance (FA) required amount formula: FA ≥ $[base amount] × Lf × (escalation factor). Acceptable mechanisms: external sinking fund, prepayment, surety bond, letter of credit, self-guarantee. Reporting trigger: annual certification when fund value drops below required amount.",
    keyArticles: "§50.75(b) Minimum required amount formula; §50.75(c) Acceptable financial assurance methods; §50.75(f) Annual reporting; Table 50.75-1 Escalation indices (labor, energy, waste disposal); Appendix A PWR/BWR cost formulas",
    tools: [
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
    ],
    guides: [
      { title: "10 CFR 50.75: Decommissioning Funding Trust Fund & Certification", slug: "10-cfr-50-75-decommissioning-funding-trust-fund" },
    ],
    tags: ["nuclear", "NRC", "financial assurance", "decommissioning fund", "trust fund", "10 CFR 50.75", "escalation"],
    domain: "nuclear",
  },
  {
    code: "NUREG-1854 (2007)",
    title: "NRC Staff Guidance for Activities Related to U.S. Department of Energy Waste Determinations",
    publisher: "NRC",
    edition: "2007",
    scope: "Reactor decommissioning guidance for NRC licensees — decommissioning plan content, radiological survey requirements, residual radioactivity characterization, unrestricted/restricted release criteria, and the decommissioning project workflow from PSDAR through final status survey.",
    keyArticles: "§3 Decommissioning milestones; §4 FSS planning (MARSSIM integration); §5 Radiological criteria (25 mrem/yr unrestricted); §6 Site characterization methods; §7 Waste characterization and disposal",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Scan Planner", path: "/scan-planner" },
      { name: "Sample Size Calculator", path: "/sample-size-calculator" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Volume Estimator", path: "/volume-estimator" },
      { name: "Decon Method Selector", path: "/decon-method-selector" },
    ],
    guides: [
      { title: "NUREG-1854: Stakeholder Involvement, SAFSTOR Monitoring & Alt Decom Tech", slug: "nureg-1854-stakeholder-involvement-nuclear-decommissioning" },
    ],
    tags: ["nuclear", "NRC", "NUREG", "decommissioning", "reactor", "FSS", "radiological criteria", "PSDAR"],
    domain: "nuclear",
  },
  {
    code: "NRC Regulatory Guide 1.179 (Rev 1, 2011)",
    title: "Standard Format and Content for License Termination Plans for Nuclear Power Plants",
    publisher: "NRC",
    edition: "Rev 1 (2011)",
    scope: "Required structure of a License Termination Plan (LTP) — current contamination status, site characterization summary, facilities and equipment affected, plans for decontamination, final survey plan (MARSSIM-based), waste management plan, and projected end-state dose.",
    keyArticles: "§C.1 Site characterization; §C.2 Remaining radioactivity inventory; §C.3 Decontamination activities; §C.4 Final radiation survey plan; §C.5 Waste management; §C.6 Projected dose assessment (25 mrem/yr)",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Compliance Checker", path: "/compliance-checker" },
      { name: "Scan Planner", path: "/scan-planner" },
      { name: "Waste Classification Calculator", path: "/waste-classification" },
      { name: "Groundwater Dose Model", path: "/groundwater-dose-model" },
    ],
    guides: [
      { title: "NRC Reg Guide 1.179: Final Status Survey WRS Test & MARSSIM Integration", slug: "nrc-reg-guide-1-179-radiation-surveys-decommissioning" },
    ],
    tags: ["nuclear", "NRC", "regulatory guide", "license termination", "LTP", "decommissioning", "final survey", "25 mrem/yr"],
    domain: "nuclear",
  },
  {
    code: "DOE Order 458.1 (Change 3, 2020)",
    title: "Radiation Protection of the Public and the Environment",
    publisher: "DOE",
    edition: "Change 3 (2020)",
    scope: "DOE dose limits for public and environment — 100 mrem/yr (1 mSv/yr) effective dose equivalent (EDE) for all DOE operations, all-pathways dose, drinking water 4 mrem/yr, air pathway 10 mrem/yr. DCG tables for site release decisions.",
    keyArticles: "§5.a(1) 100 mrem/yr all-pathways EDE limit; §5.a(3) 10 mrem/yr air pathway; §5.a(4) 4 mrem/yr drinking water; Table II DCG values by radionuclide; §8.b ALARA analysis required",
    tools: [
      { name: "DAC Calculator", path: "/dac-calculator" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
      { name: "Dose Rate & Stay Time", path: "/dose-rate-stay-time" },
      { name: "Groundwater Dose Model", path: "/groundwater-dose-model" },
      { name: "Specific Activity Calculator", path: "/specific-activity-calculator" },
    ],
    guides: [
      { title: "DOE Order 458.1: EDE Limits, DCGs, and Environmental Monitoring Requirements", slug: "doe-order-458-1-radiation-protection-doe-sites" },
    ],
    tags: ["nuclear", "DOE", "dose limit", "public", "environment", "DCG", "100 mrem", "ALARA", "all-pathways"],
    domain: "nuclear",
  },
  {
    code: "DOE-STD-1098-2008",
    title: "Radiological Control",
    publisher: "DOE",
    edition: "2008 (Change 1, 2014)",
    scope: "Comprehensive DOE workplace radiological control standard — radiological work permits (RWP), contamination surveys (β ≥ 200 dpm/100 cm² = contamination area), postings, dosimetry, ALARA planning, radiological hazard classification (RCA, HRA, VHRA, EAA), and airborne monitoring.",
    keyArticles: "Article 201 Radiological areas; Article 211 Survey requirements; Table 2-1 Area posting thresholds; Article 521 RWP requirements; Article 541 ALARA process; Article 631 Air monitoring thresholds; Article 642 DAC fractions",
    tools: [
      { name: "Air Sample Calculator", path: "/air-sample-calculator" },
      { name: "DAC Calculator", path: "/dac-calculator" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
      { name: "Dose Rate & Stay Time", path: "/dose-rate-stay-time" },
      { name: "Smear Analysis Calculator", path: "/smear-analysis-calculator" },
      { name: "MDA / MDC Calculator", path: "/mda-calculator" },
    ],
    guides: [
      { title: "DOE-STD-1098: Radiation Work Permits, ALARA Checkpoints & Bioassay", slug: "doe-std-1098-2008-radiological-control-doe-facilities" },
    ],
    tags: ["nuclear", "DOE", "radiological control", "RWP", "contamination", "dosimetry", "ALARA", "HRA", "VHRA"],
    domain: "nuclear",
  },
  {
    code: "IAEA GSR Part 6 (2014)",
    title: "Decommissioning of Facilities",
    publisher: "IAEA",
    edition: "2014",
    scope: "International framework for decommissioning nuclear and radiological facilities — clearance levels (unconditional vs conditional), decommissioning strategy, waste management integration, radiological survey for clearance, and end-state objectives. Referenced by 172 IAEA Member States.",
    keyArticles: "Req. 1 Safety during D&D; Req. 5 Decommissioning plan; Req. 8 Clearance from regulatory control; §4.9 Contamination characterization; §4.14 Radiological survey for clearance; Appendix I Clearance levels by material",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Compliance Checker", path: "/compliance-checker" },
      { name: "Volume Estimator", path: "/volume-estimator" },
      { name: "Groundwater Dose Model", path: "/groundwater-dose-model" },
      { name: "Decon Method Selector", path: "/decon-method-selector" },
      { name: "Waste Classification Calculator", path: "/waste-classification" },
    ],
    guides: [
      { title: "IAEA GSR Part 6: Derived Consideration Levels & Site Clearance Framework", slug: "iaea-gsr-part-6-nuclear-decommissioning-remediation" },
    ],
    tags: ["nuclear", "IAEA", "decommissioning", "clearance", "GSR", "international", "facility", "waste"],
    domain: "nuclear",
  },
  {
    code: "ANSI N13.1-2011",
    title: "Guide to Sampling Airborne Radioactive Materials in Nuclear Facilities and in the Environment",
    publisher: "ANSI / HPS",
    edition: "2011",
    scope: "Air sampling protocols for nuclear workplaces — representative sampling criteria (isokinetic sampling at ≥ 2× air velocity), minimum sampling volume, filter efficiency (≥ 99.97% for HEPA), count statistics, MDA calculation for air samples, and alarm setpoint derivation (fraction of DAC).",
    keyArticles: "§4.2 Representative air sampling; §5.3 Isokinetic sampling conditions; §6 Filter media selection; §7 Sample volume requirements; §8 MDA for air samples; Table 1 Sampler placement criteria; Appendix A Count statistics",
    tools: [
      { name: "Air Sample Calculator", path: "/air-sample-calculator" },
      { name: "DAC Calculator", path: "/dac-calculator" },
      { name: "MDA / MDC Calculator", path: "/mda-calculator" },
    ],
    guides: [
      { title: "ANSI N13.1: Workplace Air Sampling for Radioactivity — MDC & Isokinetic", slug: "ansi-n13-1-2011-air-sampling-radioactivity-workplace" },
    ],
    tags: ["nuclear", "ANSI", "air sampling", "DAC", "airborne", "HEPA", "isokinetic", "MDA", "workplace"],
    domain: "nuclear",
  },
  {
    code: "EPA Federal Guidance Report 13 (1999)",
    title: "Cancer Risk Coefficients for Environmental Exposure to Radionuclides",
    publisher: "EPA / DOE / NRC",
    edition: "1999 (EPA 402-R-99-001)",
    scope: "Morbidity and mortality risk coefficients (risk per Bq or per pCi ingested/inhaled) for 520 radionuclides — used to convert dose estimates to cancer risk for NEPA analyses, dose assessments, and waste characterization documents.",
    keyArticles: "Table 2.1 Inhalation unit risk (risk/Bq); Table 2.2 Ingestion unit risk; Table 3.1 External risk by organ; Appendix A Dosimetric methods; §2.3 Effective dose equivalent to risk conversion",
    tools: [
      { name: "Specific Activity Calculator", path: "/specific-activity-calculator" },
      { name: "Groundwater Dose Model", path: "/groundwater-dose-model" },
      { name: "ALARA Calculator", path: "/alara-calculator" },
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
    ],
    guides: [
      { title: "EPA FGR 13: Cancer Risk Coefficients for Radionuclide DCGL Calculations", slug: "epa-federal-guidance-report-13-dose-coefficients" },
    ],
    tags: ["nuclear", "EPA", "cancer risk", "dose coefficient", "FGR 13", "NEPA", "inhalation", "ingestion", "risk assessment"],
    domain: "nuclear",
  },

  /* ── AACE Cost Engineering — deep coverage ── */
  {
    code: "AACE RP 10S-90 (Rev 2021)",
    title: "Cost Engineering Terminology",
    publisher: "AACE International",
    edition: "Rev 2021",
    scope: "The authoritative glossary for all cost engineering and project controls — 1,700+ defined terms covering EVM metrics (AC, EV, PV, CPI, SPI, TCPI, EAC, ETC, VAC, BAC), estimate types, scheduling terminology, and risk analysis vocabulary. The Rosetta Stone every project controller needs.",
    keyArticles: "CPI = EV/AC (>1 = under budget); SPI = EV/PV (>1 = ahead of schedule); TCPI = (BAC–EV)/(BAC–AC); EAC = BAC/CPI; ETC = EAC–AC; VAC = BAC–EAC; BAC = Budget At Completion; BCWP = EV; BCWS = PV; ACWP = AC",
    tools: [
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "EVM Dashboard", path: "/evm-dashboard" },
      { name: "TCPI Calculator", path: "/tcpi-calculator" },
      { name: "EAC Calculator", path: "/eac-calculator" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Risk Register & Monte Carlo", path: "/risk-register" },
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
      { name: "Three-Point PERT Estimate", path: "/three-point-estimate" },
    ],
    guides: [
      { title: "AACE RP 10S-90: EVMS Terminology — PMB, EAC, CBB & Work Package Defined", slug: "aace-rp-10s-90-cost-estimating-terminology" },
    ],
    tags: ["project controls", "AACE", "EVM", "terminology", "CPI", "SPI", "EAC", "TCPI", "VAC", "BAC", "glossary"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 58R-10 (Rev 2020)",
    title: "Escalation Estimating Using Indices and Rates",
    publisher: "AACE International",
    edition: "Rev 2020",
    scope: "Methodology for escalating cost estimates to future-year dollars — composite cost indices (ENR Construction Cost Index, Chemical Engineering Plant Cost Index/CEPCI), historical trend analysis, escalation rate derivation, and escalation applied to mid-point of construction.",
    keyArticles: "§3.2 Index selection; §4 Escalation calculation: Cₙ = C₀ × (Iₙ/I₀); §5 Mid-point escalation for multi-year projects; ENR CCI = labor + material index blend; CEPCI for chemical/process plant equipment; §6 Uncertainty treatment",
    tools: [
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
    ],
    guides: [
      { title: "AACE RP 58R-10: Integrated Baseline Review — PMB Validation Before Work Begins", slug: "aace-rp-58r-10-integrated-cost-schedule-risk" },
    ],
    tags: ["project controls", "AACE", "escalation", "ENR", "CEPCI", "cost index", "inflation", "future cost", "estimating"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 66R-11 (Rev 2016)",
    title: "Basis of Estimate",
    publisher: "AACE International",
    edition: "Rev 2016",
    scope: "The standard document structure for a Basis of Estimate (BOE) — project description, estimate scope, estimating methodology, pricing basis, exclusions, inclusions, contingency rationale, escalation assumptions, and confidence level. Required for Class 1–3 estimates and all EVMS performance baselines.",
    keyArticles: "§3.1 Estimate scope (WBS alignment); §3.2 Estimating methodology by work type; §3.3 Pricing basis (labor rates, equipment quotes, crew compositions); §3.4 Exclusions list; §3.5 Inclusions list; §3.6 Contingency basis (AACE 40R-08 method); §3.7 Escalation basis",
    tools: [
      { name: "Three-Point PERT Estimate", path: "/three-point-estimate" },
      { name: "Risk Register & Monte Carlo", path: "/risk-register" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
    ],
    guides: [
      { title: "AACE RP 66R-11: Estimate Basis Documentation — Assumptions, Methodology & Accuracy Range", slug: "aace-rp-66r-11-estimate-basis-documentation" },
    ],
    tags: ["project controls", "AACE", "basis of estimate", "BOE", "scope", "exclusions", "contingency", "pricing basis"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 25R-03 (Rev 2011)",
    title: "Estimating Lost Labor Productivity in Construction Claims",
    publisher: "AACE International",
    edition: "Rev 2011",
    scope: "Methods for quantifying labor productivity impact on claims — Measured Mile, Baseline Productivity comparison, earned hour analysis, industry studies (MCAA, NECA, CII). Productivity factors: stacking of trades, overtime fatigue, weather, learning curve, rework.",
    keyArticles: "§3.1 Measured Mile method (most defensible); §3.2 Baseline period productivity comparison; §3.4 Industry studies (overtime: >10 hr/day week 4 = 15% loss); §4 Supporting documentation requirements; §5 Application to delay claims",
    tools: [
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Float Burn Rate", path: "/float-burn-rate" },
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
    ],
    guides: [
      { title: "AACE RP 25R-03: Contingency Drawdown Tracking & Management Reserve in EVMS Reports", slug: "aace-rp-25r-03-applied-contingency-practice" },
    ],
    tags: ["project controls", "AACE", "labor productivity", "measured mile", "claims", "overtime", "stacking", "delay"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 17R-97 (Rev 2011)",
    title: "Cost Estimate Classification System — As Applied in Engineering, Procurement, and Construction for the Process Industries",
    publisher: "AACE International",
    edition: "Rev 2011",
    scope: "Class 1–5 estimate classification specifically for process/chemical/nuclear/power plant EPC projects — maps estimate class to project maturity (% design complete), typical accuracy (Class 5: -20%–+50% to Class 1: -3%–+10%), and expected preparation hours.",
    keyArticles: "Table 1 Process industry estimate classification; Class 5 (0–2% design): AOFM order of magnitude; Class 3 (30–60% design): authorization estimate; Class 1 (65–100%): control estimate; Preparation hours: Class 5 = 0.005–0.05% TPC",
    tools: [
      { name: "Three-Point PERT Estimate", path: "/three-point-estimate" },
      { name: "Construction Feasibility", path: "/construction-feasibility" },
      { name: "Decom Cost Estimate", path: "/decom-cost-estimate" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
      { name: "Labor Rate Calculator", path: "/labor-rate-calculator" },
    ],
    guides: [
      { title: "AACE RP 17R-97: Class 1 Through Class 5 Cost Estimate Classification System", slug: "aace-rp-17r-97-cost-estimate-classification-guide" },
    ],
    tags: ["project controls", "AACE", "process industry", "EPC", "estimate class", "nuclear", "cost estimate", "design maturity"],
    domain: "projectcontrols",
  },
  {
    code: "AACE RP 96R-21",
    title: "Cost Estimate Reconciliation",
    publisher: "AACE International",
    edition: "2021",
    scope: "Structured method for comparing and reconciling two estimates — waterfall bridge format showing scope changes, quantity changes, unit rate changes, escalation differences, and contingency adjustments between a current estimate and a prior estimate or budget.",
    keyArticles: "§3.1 Reconciliation waterfall structure; §3.2 Scope delta identification; §3.3 Quantity change analysis; §3.4 Unit rate variance (market conditions, productivity); §3.5 Escalation delta; §3.6 Contingency delta; §4 Documentation trail",
    tools: [
      { name: "Baseline Comparison Tool", path: "/baseline-comparison" },
      { name: "EAC Calculator", path: "/eac-calculator" },
      { name: "EVM Calculator", path: "/evm-calculator" },
      { name: "Unit Rate Calculator", path: "/unit-rate-calculator" },
    ],
    guides: [
      { title: "AACE RP 96R-21: Risk Analysis & Contingency — Updated 2021 WBS-Level Allocation Method", slug: "aace-rp-96r-21-risk-analysis-guide" },
    ],
    tags: ["project controls", "AACE", "estimate reconciliation", "waterfall", "variance", "scope change", "unit rate", "delta"],
    domain: "projectcontrols",
  },
  {
    code: "MIL-HDBK-61B",
    title: "Configuration Management Guidance",
    publisher: "U.S. Department of Defense (DoD)",
    edition: "2001 (latest)",
    scope: "The DoD handbook defining all five CM functions: Configuration Identification (CI selection, baseline establishment), Configuration Change Control (CCB, engineering change proposals), Configuration Status Accounting (CI revision tracking, change status), Configuration Verification & Audit (Functional Configuration Audit/FCA, Physical Configuration Audit/PCA), and CM Planning. Applicable to defense, nuclear D&D, aerospace, and complex capital systems.",
    keyArticles: "§4.1 Configuration Identification — selecting CIs; §4.2 Three baselines: FB (system requirements, SDR/SRR output), AB (allocated design, PDR/CDR output), PB (as-built, TRR/IOT&E output); §4.3 Change control — Class I (baseline-impacting, requires CCB) vs Class II (no baseline impact); §4.4 Engineering Change Proposal (ECP) process; §4.5 Status Accounting — traceability of CI revisions",
    tools: [
      { name: "Config Management Register", path: "/config-management" },
      { name: "Change Control Register", path: "/change-control" },
    ],
    guides: [
      { title: "MIL-HDBK-61B: Configuration Management Baselines, CIs & CCB Process", slug: "mil-hdbk-61b-configuration-management-guide" },
    ],
    tags: ["configuration management", "CM", "DoD", "MIL-HDBK", "CCB", "baseline", "CI", "engineering change", "ECP", "FCA", "PCA"],
    domain: "projectcontrols",
  },
  {
    code: "ANSI/EIA-649-2011",
    title: "Configuration Management Standard",
    publisher: "ANSI / EIA (Electronic Industries Alliance)",
    edition: "2011 (current)",
    scope: "The commercial configuration management standard — aligned with MIL-HDBK-61B but written for commercial/industrial use including nuclear, data centers, and software. Covers all five CM functions. Widely applied in nuclear D&D because it bridges the gap between military CM rigor and commercial project practice. Equivalent standard to ISO 10007 for CM.",
    keyArticles: "§5.1 CM Planning; §5.2 Configuration Identification (CI selection, naming, baseline types); §5.3 Configuration Change Management (change request → ECN/ECP → CCB → implementation → verification); §5.4 Configuration Status Accounting (change log, CI revision history, open change tracking); §5.5 Configuration Verification & Audit (design vs. as-built comparison)",
    tools: [
      { name: "Config Management Register", path: "/config-management" },
      { name: "Change Control Register", path: "/change-control" },
    ],
    guides: [
      { title: "ANSI/EIA-649: Five CM Functions — Identification, Change Control & Configuration Audit", slug: "ansi-eia-649-2011-configuration-management" },
    ],
    tags: ["configuration management", "CM", "ANSI", "EIA-649", "commercial CM", "CCB", "CI", "ECN", "status accounting", "audit"],
    domain: "projectcontrols",
  },
  {
    code: "NQA-1-2008 / 2009a Addenda",
    title: "Quality Assurance Requirements for Nuclear Facility Applications",
    publisher: "American Society of Mechanical Engineers (ASME)",
    edition: "2008 / 2009a Addenda",
    scope: "The premier nuclear quality assurance standard — 18 requirements covering organization, QA program, design control, procurement, instructions/procedures, document control (Req 6), control of purchased items, identification and control, control of special processes, inspection, testing, control of measuring & test equipment, handling/storage/packaging, nonconformance control (Req 15), corrective action, QA records (Req 17), and audits. Required for all DOE Office of Nuclear Energy projects and referenced in 10 CFR 50.54(a).",
    keyArticles: "Req 2 Quality Assurance Program; Req 3 Design Control — all design changes require same review as original; Req 6 Document Control — superseded docs must be removed from use, all changes reviewed and approved; Req 15 Nonconforming Material/Parts/Components (nonconformance report / NCR); Req 17 QA Records retention for life of facility; Part II Subpart 2.7 Graded Approach to QA",
    tools: [
      { name: "Config Management Register", path: "/config-management" },
      { name: "Change Control Register", path: "/change-control" },
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
    ],
    guides: [
      { title: "NQA-1-2008: The 18 Nuclear QA Requirements Every D&D Program Must Implement", slug: "nqa-1-2008-nuclear-quality-assurance-criteria" },
    ],
    tags: ["nuclear quality assurance", "NQA-1", "ASME", "document control", "design control", "nonconformance", "NCR", "QA records", "nuclear", "DOE"],
    domain: "projectcontrols",
  },
  {
    code: "10 CFR 50 Appendix B",
    title: "Quality Assurance Criteria for Nuclear Power Plants and Fuel Reprocessing Plants",
    publisher: "U.S. Nuclear Regulatory Commission (NRC)",
    edition: "10 CFR 50 Appendix B (current CFR)",
    scope: "Legally binding NRC regulation — 18 criteria defining quality assurance requirements for nuclear power plants and nuclear facilities. The foundational legal authority for nuclear QA in the US. Each criterion is a mandatory requirement; violations constitute a 10 CFR 50 compliance failure and may result in NRC enforcement action, civil penalties, or license action. Configuration Management relates directly to Criteria VI (Document Control), XVI (Corrective Action), and XVII (QA Records).",
    keyArticles: "Criterion I QA Program establishment; Criterion III Design Control — changes subject to same design control as original design; Criterion VI Document Control — changes to documents reviewed and approved by same organizations; Criterion XV Nonconformance control; Criterion XVI Corrective Action — conditions adverse to quality identified, documented, and corrected; Criterion XVII QA Records — sufficient records to furnish evidence of quality",
    tools: [
      { name: "Config Management Register", path: "/config-management" },
      { name: "Change Control Register", path: "/change-control" },
    ],
    guides: [
      { title: "10 CFR 50 Appendix B: All 18 QA Criteria Explained", slug: "10-cfr-50-appendix-b-quality-assurance-nuclear-power" },
    ],
    tags: ["nuclear", "NRC", "10 CFR 50", "Appendix B", "quality assurance", "document control", "design control", "nonconformance", "QA records", "regulatory compliance"],
    domain: "projectcontrols",
  },
  {
    code: "DOE O 414.1D",
    title: "Quality Assurance",
    publisher: "U.S. Department of Energy",
    edition: "Change 1 (2011)",
    scope: "DOE Order requiring a quality assurance program for all DOE activities and operations, using a graded approach — QA requirements scaled to the significance, complexity, and hazard of each activity. The 10 quality requirements mirror NQA-1: Program, Personnel Training, Quality Improvement, Documents & Records, Work Processes, Design, Procurement, Inspection & Acceptance Testing, Management Assessment, and Independent Assessment.",
    keyArticles: "§4.2 Requirements: (1) Program — written QA program; (2) Personnel — training and qualification; (3) Quality Improvement — identify and correct conditions adverse to quality; (4) Documents & Records — CM of controlled documents; (5) Work Processes — documented procedures; (7) Procurement — QA requirements in procurement documents; (10) Independent Assessment — QA audits; Attachment 2 Graded Approach guidelines",
    tools: [
      { name: "Config Management Register", path: "/config-management" },
      { name: "Change Control Register", path: "/change-control" },
      { name: "Project Status Report (RAG)", path: "/project-status-report" },
    ],
    guides: [
      { title: "DOE O 414.1D: 10 QA Criteria and How They Map to NQA-1", slug: "doe-o-414-1d-quality-assurance-nuclear-programs" },
    ],
    tags: ["DOE", "quality assurance", "graded approach", "document control", "QA program", "nuclear", "federal", "configuration management", "DOE O 414.1D"],
    domain: "projectcontrols",
  },
  {
    code: "IEEE 828-2012",
    title: "Standard for Configuration Management in Systems and Software Engineering",
    publisher: "IEEE",
    edition: "2012",
    scope: "Defines the minimum required information in a Configuration Management Plan (CMP) and all five CM activities for systems and software: CM Planning (scope, resources, tool selection), Configuration Identification (CI selection, naming, versioning), Configuration Change Management (change request, impact assessment, CCB, implementation, verification), Configuration Status Accounting (revision history, open ECN tracking), and Configuration Audits (FCA vs. PCA). Widely applied in nuclear I&C (instrumentation & control), SCADA, data center infrastructure (DCIM), and software-defined systems.",
    keyArticles: "§5.1 CM Planning requirements (8 minimum elements); §5.2 Configuration Identification — CI granularity, version numbering scheme; §5.3 Change Management — change request form, impact analysis, CCB charter and authority levels; §5.4 Status Accounting — configuration records, change history, open item list; §5.5 Configuration Audits — FCA (does CI meet functional baseline?) vs PCA (does CI match product baseline?)",
    tools: [
      { name: "Config Management Register", path: "/config-management" },
      { name: "Change Control Register", path: "/change-control" },
    ],
    guides: [
      { title: "IEEE 828-2012: Software CM Plan — Baselines, Change Control & Audit for Safety Software", slug: "ieee-828-2012-software-configuration-management" },
    ],
    tags: ["configuration management", "IEEE", "software CM", "systems engineering", "CCB", "change control", "status accounting", "audit", "DCIM", "nuclear I&C"],
    domain: "projectcontrols",
  },
];

/* ─── Domain Config ─────────────────────────────────────────── */
const DOMAINS = [
  { key: "all", label: "All Standards", icon: BookOpen, color: "text-orange-400", border: "border-orange-500/40" },
  { key: "nuclear", label: "Nuclear D&D", icon: Radio, color: "text-yellow-400", border: "border-yellow-500/30" },
  { key: "electrical", label: "Electrical", icon: Zap, color: "text-blue-400", border: "border-blue-500/30" },
  { key: "mechanical", label: "Mechanical", icon: Wrench, color: "text-cyan-400", border: "border-cyan-500/30" },
  { key: "civil", label: "Civil / Structural", icon: Building2, color: "text-emerald-400", border: "border-emerald-500/30" },
  { key: "hvac", label: "HVAC", icon: Waves, color: "text-sky-400", border: "border-sky-500/30" },
  { key: "oilgas", label: "Oil & Gas", icon: FlaskConical, color: "text-amber-400", border: "border-amber-500/30" },
  { key: "safety", label: "Safety / OSHA", icon: HardHat, color: "text-green-400", border: "border-green-500/30" },
  { key: "cybersecurity", label: "Cybersecurity", icon: Lock, color: "text-violet-400", border: "border-violet-500/30" },
  { key: "projectcontrols", label: "Project Controls", icon: BarChart2, color: "text-pink-400", border: "border-pink-500/30" },
  { key: "datacenter", label: "Data Center", icon: HardDrive, color: "text-indigo-400", border: "border-indigo-500/30" },
  { key: "industrial", label: "Industrial", icon: Cpu, color: "text-teal-400", border: "border-teal-500/30" },
  { key: "machineshop", label: "Machine Shop", icon: Hammer, color: "text-stone-400", border: "border-stone-500/30" },
];

const DOMAIN_MAP = Object.fromEntries(DOMAINS.map((d) => [d.key, d]));

/* ─── Card ───────────────────────────────────────────────────── */
function StandardCard({ std }: { std: Standard }) {
  const [open, setOpen] = useState(false);
  const d = DOMAIN_MAP[std.domain] ?? DOMAIN_MAP["all"];
  const Icon = d.icon;

  return (
    <div className={`rounded-xl border ${d.border} bg-card hover:bg-card/80 transition-all duration-200`}>
      <div className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className={`mt-0.5 p-2 rounded-lg bg-muted/50 shrink-0 ${d.color}`}>
              <Icon className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className={`font-mono text-sm font-bold ${d.color}`}>{std.code}</span>
                <span className="text-xs text-muted-foreground bg-muted border border-border rounded px-2 py-0.5">{std.edition}</span>
                <span className="text-xs text-muted-foreground/70 bg-muted rounded px-2 py-0.5">{std.publisher}</span>
              </div>
              <h3 className="text-foreground text-sm font-semibold leading-snug">{std.title}</h3>
            </div>
          </div>
          <button
            onClick={() => setOpen(!open)}
            className="text-muted-foreground hover:text-foreground transition-colors shrink-0 mt-1"
            aria-label="Toggle details"
          >
            {open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
        </div>

        <p className="mt-3 text-sm text-muted-foreground leading-relaxed">{std.scope}</p>

        {/* Related Tools */}
        {std.tools.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {std.tools.map((t) => (
              <Link
                key={t.path}
                to={t.path}
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-green-500/10 border border-green-500/20 text-green-400 hover:bg-green-500/20 transition-colors"
              >
                <Calculator className="w-3 h-3" />
                {t.name}
              </Link>
            ))}
          </div>
        )}

        {/* Field Guides */}
        {std.guides && std.guides.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-2">
            {std.guides.map((g) => (
              <Link
                key={g.slug}
                to={`/blog/${g.slug}`}
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-amber-500/10 border border-amber-500/20 text-amber-400 hover:bg-amber-500/20 transition-colors"
              >
                <BookOpen className="w-3 h-3" />
                {g.title}
              </Link>
            ))}
          </div>
        )}

        {/* Expanded details */}
        {open && (
          <div className="mt-4 pt-4 border-t border-border space-y-3">
            {std.keyArticles && (
              <div>
                <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Key Articles / Sections</p>
                <p className="text-sm text-muted-foreground leading-relaxed font-mono">{std.keyArticles}</p>
              </div>
            )}
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider font-semibold mb-1.5">Tags</p>
              <div className="flex flex-wrap gap-1.5">
                {std.tags.map((tag) => (
                  <span key={tag} className="text-xs px-2 py-0.5 rounded-full bg-muted border border-border text-muted-foreground">
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ─── Page ───────────────────────────────────────────────────── */
export default function RegulationsLibrary() {
  const [query, setQuery] = useState("");
  const [activeDomain, setActiveDomain] = useState("all");

  const filtered = useMemo(() => {
    const q = query.toLowerCase().trim();
    return STANDARDS.filter((s) => {
      const domainMatch = activeDomain === "all" || s.domain === activeDomain;
      if (!domainMatch) return false;
      if (!q) return true;
      return (
        s.code.toLowerCase().includes(q) ||
        s.title.toLowerCase().includes(q) ||
        s.publisher.toLowerCase().includes(q) ||
        s.scope.toLowerCase().includes(q) ||
        s.tags.some((t) => t.includes(q)) ||
        s.tools.some((t) => t.name.toLowerCase().includes(q)) ||
        (s.keyArticles ?? "").toLowerCase().includes(q)
      );
    });
  }, [query, activeDomain]);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: STANDARDS.length };
    for (const s of STANDARDS) {
      map[s.domain] = (map[s.domain] ?? 0) + 1;
    }
    return map;
  }, []);

  return (
    <>
      <SiteMeta
        title="Engineering Standards & Regulations Library | Kojie.works"
        description={`Cross-referenced library of ${STANDARDS.length}+ engineering standards — NEC, ASME, IEEE, OSHA, API, ASCE, NIST, IEC and more — each linked to the relevant free Kojie.works calculator.`}
        canonical="/regulations-library"
      />

      <div className="regulations-page gp-forest-stage min-h-screen text-foreground">
        {/* Hero */}
        <div className="bg-gradient-to-b from-primary/5 to-transparent border-b border-border">
          <div className="max-w-6xl mx-auto px-4 py-14 text-center">
            <div className="inline-flex items-center gap-2 bg-primary/10 border border-primary/20 rounded-full px-4 py-1.5 mb-5">
              <BookOpen className="w-4 h-4 text-primary" />
              <span className="text-primary text-sm font-medium">{STANDARDS.length} Standards Indexed</span>
            </div>
            <h1 className="text-4xl md:text-5xl font-extrabold tracking-tight mb-4 text-foreground">
              Engineering Standards &<br />
              <span className="text-primary">Regulations Library</span>
            </h1>
            <p className="text-muted-foreground text-lg max-w-2xl mx-auto leading-relaxed">
              Every major code, standard, and regulation cited in Kojie.works calculators — cross-referenced, searchable, and linked to the tools that implement them. From NEC 2023 to 10 CFR 20 to ASME B31.1.
            </p>

            {/* Search */}
            <div className="mt-8 max-w-xl mx-auto relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-muted-foreground" />
              <input
                type="text"
                aria-label="Search regulations"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by code, title, publisher, or keyword…"
                className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary focus:border-primary text-sm"
              />
            </div>
          </div>
        </div>

        <div className="max-w-6xl mx-auto px-4 py-10">
          {/* Domain Tabs */}
          <div className="flex flex-wrap gap-2 mb-8">
            {DOMAINS.map((d) => {
              const Icon = d.icon;
              const active = activeDomain === d.key;
              return (
                <button
                  key={d.key}
                  onClick={() => setActiveDomain(d.key)}
                  aria-pressed={active}
                  className={`inline-flex items-center gap-1.5 text-xs font-semibold px-3.5 py-1.5 rounded-full border transition-all ${
                    active
                      ? "bg-primary text-primary-foreground border-primary shadow-md shadow-primary/25"
                      : "text-muted-foreground border-border hover:border-primary/50 hover:text-primary"
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {d.label}
                  <span className={`ml-0.5 ${active ? "opacity-100" : "opacity-50"}`}>
                    ({counts[d.key] ?? 0})
                  </span>
                </button>
              );
            })}
          </div>

          {/* Results Summary */}
          <div className="flex items-center justify-between mb-5">
            <p className="text-sm text-muted-foreground">
              {filtered.length} of {STANDARDS.length} standards
              {query && <span className="ml-1">matching {'"'}{query}{'"'}</span>}
            </p>
            {query && (
              <button
                onClick={() => setQuery("")}
                className="text-xs text-primary hover:text-primary/80 transition-colors"
              >
                Clear search
              </button>
            )}
          </div>

          {/* Grid */}
          {filtered.length === 0 ? (
            <div className="text-center py-24 text-muted-foreground">
              <Search className="w-10 h-10 mx-auto mb-4 opacity-40" />
              <p className="text-lg">No standards match your search.</p>
              <p className="text-sm mt-1">Try a code (NEC, API, IEEE), publisher, or keyword.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {filtered.map((s) => (
                <StandardCard key={`${s.code}-${s.domain}`} std={s} />
              ))}
            </div>
          )}

          {/* Footer note */}
          <div className="mt-14 p-5 rounded-xl border border-border bg-muted/30 text-sm text-muted-foreground text-center leading-relaxed">
            <Shield className="w-5 h-5 mx-auto mb-2 text-orange-400/50" />
            All standards summaries are for informational reference only. Always consult the current published edition of the standard and a licensed professional engineer for design decisions. Standards are revised periodically — verify editions with the issuing organization before use.
          </div>
        </div>
      </div>
    </>
  );
}
