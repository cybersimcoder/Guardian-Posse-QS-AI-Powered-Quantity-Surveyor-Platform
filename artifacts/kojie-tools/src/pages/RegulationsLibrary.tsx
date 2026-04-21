import { useState, useMemo } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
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
interface Standard {
  code: string;
  title: string;
  publisher: string;
  edition: string;
  scope: string;
  keyArticles?: string;
  tools: RelatedTool[];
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
    tools: [{ name: "Decay Storage Calculator", path: "/decay-storage" }],
    tags: ["nuclear", "waste", "disposal", "NRC", "classification"],
    domain: "nuclear",
  },
  {
    code: "MARSSIM (NUREG-1575 Rev 1)",
    title: "Multi-Agency Radiation Survey and Site Investigation Manual",
    publisher: "NRC / EPA / DOE / DOD",
    edition: "Rev 1 (2000)",
    scope: "Final status survey planning, scan sensitivity, statistical tests (Sign, WRS), survey unit classification.",
    keyArticles: "Chapter 5 Survey design; Chapter 7 Scan surveys; Appendix I-J Statistical methods",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Sum of Fractions", path: "/sum-of-fractions" },
      { name: "Compliance Checker", path: "/compliance-checker" },
    ],
    tags: ["nuclear", "MARSSIM", "survey", "FSS", "NRC", "EPA", "DOE"],
    domain: "nuclear",
  },
  {
    code: "NUREG-1757 Vol 2",
    title: "Consolidated Decommissioning Guidance — Characterization, Survey, and Determination of Radiological Criteria",
    publisher: "NRC",
    edition: "Rev 1 (2006)",
    scope: "DCGL derivation, release criteria, final survey design, MARSSIM implementation for NRC licensees.",
    keyArticles: "Chapter 2 Dose criteria; Chapter 4 DCGL derivation; Chapter 6 Final survey",
    tools: [
      { name: "DCGL Calculator", path: "/dcgl-calculator" },
      { name: "Compliance Checker", path: "/compliance-checker" },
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
    tools: [{ name: "DCGL Calculator", path: "/dcgl-calculator" }],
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
    tools: [{ name: "PSV Sizing Calculator", path: "/psv-sizing" }],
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
    tools: [{ name: "Concrete Mix Design", path: "/concrete-mix-design" }],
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
    tools: [{ name: "HVAC Cooling Load", path: "/hvac-cooling-load" }],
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
    tags: ["oil & gas", "DOT", "pipeline", "hazardous liquids", "MAOP"],
    domain: "oilgas",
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
    tools: [{ name: "H2S Safety Calculator", path: "/h2s-safety-calculator" }],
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
    tools: [{ name: "H2S Safety Calculator", path: "/h2s-safety-calculator" }],
    tags: ["safety", "OSHA", "PSM", "hazardous chemicals", "PHA", "MOC"],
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
    tags: ["cybersecurity", "NERC", "CIP", "power grid", "BES", "utility"],
    domain: "cybersecurity",
  },
  {
    code: "NIST CSF 2.0",
    title: "Cybersecurity Framework",
    publisher: "NIST",
    edition: "2024",
    scope: "Govern–Identify–Protect–Detect–Respond–Recover functions for enterprise and OT cybersecurity risk management.",
    keyArticles: "GV Govern; ID Identify; PR Protect; DE Detect; RS Respond; RC Recover",
    tools: [
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "CVSS Calculator", path: "/cvss-calculator" },
    ],
    tags: ["cybersecurity", "NIST", "CSF", "risk management", "framework"],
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
    tools: [{ name: "S-Curve Generator (EVM)", path: "/s-curve-generator" }],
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
    ],
    tags: ["project controls", "AACE", "cost estimate", "Class 5", "contingency"],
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
    tools: [{ name: "DC Load Bank Sizing", path: "/dc-load-bank-sizing" }],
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
    tools: [{ name: "Control Loop Response", path: "/control-loop-response" }],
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
    tools: [{ name: "Control Loop Response", path: "/control-loop-response" }],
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
    tools: [{ name: "Tolerancing Calculator", path: "/machinist-feeds-speeds" }],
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
    tools: [{ name: "Tolerancing Calculator", path: "/machinist-feeds-speeds" }],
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
    tags: ["safety", "NFPA", "life safety", "egress", "occupant load", "exit", "emergency lighting"],
    domain: "safety",
  },

  /* ── Cybersecurity additions ── */
  {
    code: "10 CFR 73.54",
    title: "Protection of Digital Computer and Communication Systems and Networks",
    publisher: "NRC",
    edition: "2009 (amended)",
    scope: "Cybersecurity program requirements for nuclear power plants — defense-in-depth, CDAs (critical digital assets), access control.",
    keyArticles: "§73.54(a) Cybersecurity program; §73.54(b) CDAs; §73.54(d) Defense-in-depth; §73.54(e) Performance-based criteria",
    tools: [
      { name: "NIST 171 Compliance Tracker", path: "/nist-800-171" },
      { name: "CVSS Calculator", path: "/cvss-calculator" },
    ],
    tags: ["cybersecurity", "NRC", "nuclear", "CDA", "defense-in-depth", "OT", "10 CFR 73"],
    domain: "cybersecurity",
  },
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
    ],
    tags: ["project controls", "ISO", "project management", "governance", "programme", "PMO"],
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
  { key: "safety", label: "Safety / OSHA", icon: HardHat, color: "text-red-400", border: "border-red-500/30" },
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
                className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary hover:bg-primary/20 transition-colors"
              >
                <Calculator className="w-3 h-3" />
                {t.name}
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

      <div className="regulations-page min-h-screen bg-background text-foreground">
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
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by code, title, publisher, or keyword…"
                className="w-full pl-12 pr-4 py-3.5 rounded-xl bg-card border border-border text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/50 text-sm"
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
