import { useEffect, useMemo, useState } from "react";
import { useLocation } from "wouter";
import { useTranslation } from "react-i18next";
import {
  Calculator, BarChart2, BookOpen, Shield, Zap, ChevronRight,
  Radiation, FileText, Eye, Grid3x3, ScanLine, ArrowRightLeft,
  CheckCircle2, AlertTriangle, Hash, Activity, FlaskConical, Atom,
  Server, Thermometer, BatteryCharging, TrendingUp, Cable, Layers,
  Cpu, Gauge, DollarSign, Sigma, Wind, Trash2, Timer, Ruler,
  ShieldCheck, Flame, Database, Droplets, CalendarClock,
  TrendingDown, ShieldAlert, Waves, Clock, BarChart3, Building2,
  Settings, Network, Binary, Rocket, Tag, GitBranch, Code2,
  RefreshCcw, Users, Radio, Wifi, Wrench, Crosshair,
  Camera, MessageSquare, Truck, FileCheck2, Scissors,
  Award, ClipboardCheck, Lock, Package, ChevronRightCircle,
} from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import ToolRail from "@/components/ToolRail";
import FeaturedPartnerBFS from "@/components/FeaturedPartnerBFS";
import { PLATFORM_URL } from "@/lib/platform";
import LeadCaptureForm from "@/components/LeadCaptureForm";
import { BLOG_POSTS } from "@/data/blogPosts";

/* ─── Tool categories ───────────────────────────────────────────────────── */

type ToolDef = {
  slug: string;
  label: string;
  desc: string;
  icon: React.ReactElement;
  hot?: boolean;
  onlyFree?: boolean;
};

const NUCLEAR_TOOLS: ToolDef[] = [
  { slug: "rwp-builder",                   label: "RWP Builder",                  desc: "NEW · Radiation Work Permit generator: dose budget, PPE selection, ALARA briefing, signature chain — 10 CFR 835.501", icon: <FileText className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "alara-dose-budget",             label: "ALARA Dose Budget",            desc: "NEW · Per-task collective dose budgeting: estimate vs. actual, trend tracking, AL-1/AL-2 trigger alerts — NRC RG 8.29 / 10 CFR 20.1101(b)", icon: <Activity className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "contamination-mapper",          label: "Contamination Area Mapper",    desc: "NEW · Grid-based survey contamination mapping: hot-spot detection, fixed/removable isopleth, exportable CSM overlay — 10 CFR 835.603 posting", icon: <Grid3x3 className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "smear-rollup",                  label: "Smear/Swipe Rollup",           desc: "NEW · Batch HP smear analysis: gross CPM → net dpm/100cm², removable fraction, location rollup — 10 CFR 835 / NRC RP Handbook pass/fail", icon: <FlaskConical className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "nda-report",                    label: "NDA Report Builder",           desc: "NEW · Non-Destructive Assay report: AI-assisted isotope ID from gamma spectra, container categorization, waste profile — DOE/RW-0006 compliant", icon: <ScanLine className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "lead-on-pipe-calculator",       label: "Lead-on-Pipe Shielding",       desc: "NEW · Lead shielding for piping/pumps: AI-reviewed thickness for Co-60, Cs-137, Ir-192, Ra-226 — buildup factors, weight, surface dose rate", icon: <ShieldCheck className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "dcgl-calculator",               label: "DCGL Calculator",              desc: "C-14, H-3, Tc-99 residual activity clearance per 10 CFR 20.1402", icon: <Radiation className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "wrs-calculator",                label: "WRS / Sign Test",              desc: "MARSSIM Wilcoxon Rank Sum & Sign Test — pass/fail for FSS", icon: <BarChart2 className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "sample-size-calculator",        label: "Sample Size Calculator",       desc: "MARSSIM-compliant minimum sample count from survey unit area and DCGL", icon: <Hash className="w-5 h-5" />, onlyFree: true },
  { slug: "alara-calculator",              label: "ALARA Dose Estimator",         desc: "Annual dose projection per worker — 10 CFR 20 regulatory limit check", icon: <Activity className="w-5 h-5" />, onlyFree: true },
  { slug: "smear-converter",               label: "Smear Converter",              desc: "dpm → µCi, Bq, pCi and removable contamination fraction", icon: <FlaskConical className="w-5 h-5" /> },
  { slug: "radioactive-decay-calculator",  label: "Radioactive Decay Calc",       desc: "Activity at time T, half-life lookup, decay series for 40+ nuclides", icon: <Radiation className="w-5 h-5" /> },
  { slug: "mda-calculator",                label: "MDA / MDC Calculator",         desc: "Minimum detectable activity — Currie method, ANSI N13.30 compliant", icon: <Activity className="w-5 h-5" />, onlyFree: true },
  { slug: "dac-calculator",                label: "DAC Calculator",               desc: "Airborne derived air concentration & inhalation dose per 10 CFR 20 App. B", icon: <Wind className="w-5 h-5" />, onlyFree: true },
  { slug: "sum-of-fractions",              label: "Sum of Fractions",             desc: "Multi-isotope mixture release criterion for complex contamination scenarios", icon: <Sigma className="w-5 h-5" />, onlyFree: true },
  { slug: "waste-classification",          label: "Waste Classification (10 CFR 61)", desc: "LLW Class A/B/C determination by nuclide concentration", icon: <Trash2 className="w-5 h-5" />, onlyFree: true },
  { slug: "radiation-unit-converter",      label: "Radiation Unit Converter",     desc: "Sv ↔ rem ↔ R ↔ Gy · mSv/hr, µSv/hr, mrem/hr, Bq, Ci, dpm, pCi", icon: <ArrowRightLeft className="w-5 h-5" /> },
  { slug: "specific-activity-calculator",  label: "Specific Activity Calc",       desc: "µCi/g, Bq/g, dpm/g from nuclide and mass — all MARSSIM isotopes", icon: <Radiation className="w-5 h-5" /> },
  { slug: "shielding-calculator",          label: "Shielding Calculator",         desc: "Lead, concrete, steel HVL/TVL thickness for Co-60, Cs-137, I-131, Ir-192", icon: <ShieldCheck className="w-5 h-5" /> },
  { slug: "hotspot-evaluator",             label: "Hot Spot Evaluator",           desc: "MARSSIM EMC — elevated measurement comparison Z-score and remediation trigger", icon: <Flame className="w-5 h-5" />, onlyFree: true },
  { slug: "scan-planner",                  label: "Scan Grid Planner",            desc: "Survey scan spacing from scan sensitivity and required coverage fraction", icon: <Grid3x3 className="w-5 h-5" />, onlyFree: true },
  { slug: "decay-storage",                 label: "Radioactive Storage",          desc: "Decay-in-storage date for 10 half-lives — NRC exempt release tracking", icon: <Timer className="w-5 h-5" />, onlyFree: true },
  { slug: "data-normalizer",               label: "Data Normalizer",              desc: "Gross counts → net dpm, MDC-subtract, background-corrected survey values", icon: <Database className="w-5 h-5" />, onlyFree: true },
  { slug: "radiation-shielding-calculator",label: "Radiation Shielding",          desc: "Buildup factor shielding — point source, slab geometry, mixed energies", icon: <ShieldCheck className="w-5 h-5" /> },
  { slug: "air-sample-calculator",         label: "Air Sample Calculator",         desc: "HP field air sample chain: flow × time → sample volume → net CPM → activity (dpm/μCi) → DAC fraction → DAC-Hours — 10 CFR 835.209 / NRC RP Handbook", icon: <Wind className="w-5 h-5" />, onlyFree: true },
  { slug: "nudat-lookup",                  label: "NuDat Nuclear Data",            desc: "Live IAEA/NuDat2: gamma lines, intensities, half-life, decay modes, atomic mass, gamma constant — 3,300+ nuclides, 15 D&D presets, custom search", icon: <Atom className="w-5 h-5" /> },
  { slug: "smear-analysis-calculator",     label: "Smear Analysis Calculator",     desc: "HP field smear/swipe report: gross CPM → net dpm/100cm² → removable contamination fraction — 10 CFR 835 & NRC RP Handbook pass/fail", icon: <FlaskConical className="w-5 h-5" />, onlyFree: true },
  { slug: "dose-rate-stay-time",           label: "Dose Rate & Stay Time",         desc: "ISL from instrument reading · stay time to dose limit · 10 CFR 835.603 area posting threshold — RCA entry planning", icon: <Timer className="w-5 h-5" />, onlyFree: true },
  { slug: "source-geometry-calculator",   label: "Point & Line Source",           desc: "Gamma dose rate: point source Γ×A/r² and line source geometry for 30+ medical & D&D isotopes", icon: <Crosshair className="w-5 h-5" /> },
  { slug: "groundwater-dose-model",       label: "Groundwater Dose Model",        desc: "Soil contamination → leachate → well dose pathway — RESRAD & NUREG-1757 Vol. 2 screening for unrestricted release", icon: <Droplets className="w-5 h-5" /> },
  { slug: "decom-cost-estimate",          label: "Decom Cost Estimate",           desc: "10 CFR 50.75 PSDAR cost estimator — NUREG/CR-6174 WBS benchmarks for all major D&D cost elements with Guardian QS bridge", icon: <DollarSign className="w-5 h-5" />, hot: true },
  { slug: "cfr-5059-screener",            label: "50.59 Change Screener",         desc: "10 CFR 50.59 evaluation: 8-criterion LAR vs. NLAR determination for design changes at operating or decommissioning reactors", icon: <ShieldCheck className="w-5 h-5" /> },
  { slug: "nfpa72-detector-spacing",      label: "NFPA 72 Detector Spacing",      desc: "Spot heat & smoke detector spacing per NFPA 72 Table 17.6.3.5.1 — 10 CFR 50 App. R fire protection compliance", icon: <Flame className="w-5 h-5" /> },
  { slug: "confined-space-classifier",    label: "Confined Space Classifier",     desc: "OSHA 1910.146 PRCS vs. NPCS determination — atmospheric monitoring requirements and entry permit checklist", icon: <AlertTriangle className="w-5 h-5" />, onlyFree: true },
  { slug: "transport-index-calculator",  label: "RAM Transport Index Calculator", desc: "TI = H_1m via ISL · White-I / Yellow-II / Yellow-III label · A1/A2 table (29 nuclides) · Excepted / Type A / Type B package — 49 CFR 173.403, 173.416, 173.431", icon: <Truck className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "drum-atmosphere-o2-co2", label: "Drum Atmosphere O₂ / CO₂ Screen", desc: "Confined-space-entry planning for aged TRU drums. Computes α-radiolytic O₂ depletion and CO₂ build-up per DOE-STD-5506 G-values (cellulose G(-O₂)=2.0 / G(CO₂)=0.8; plastic / rubber / mixed / sludge presets). Solves drum gas balance for steady-state mole fractions (vented) or linear depletion (sealed). Screens against 29 CFR 1910.146 PRCS triggers — O₂ <19.5% deficiency, >23.5% enrichment, <16% IDLH; CO₂ ≥5000 ppm PEL, ≥30000 ppm STEL, ≥40000 ppm IDLH. Companion to TRU H₂ tool — that one says won't explode, this one says can enter safely. Standards: 29 CFR 1910.146 / .134 / .1000, NIOSH 87-113, NFPA 350, ANSI/ASSE Z117.1, DOE-STD-5506-2007, DOE-STD-1090, 10 CFR 851 / 835 / 71.43(d), WIPP CH-TRAMPAC Rev 4, ACGIH TLV, ASHRAE 62.1, IAEA SSG-26.", icon: <FlaskConical className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "fissile-mass-criticality-screen", label: "Fissile-Mass Criticality Screen", desc: "ANSI/ANS-8.1-2014 single-parameter subcritical limits + §6.4 sum-of-fractions rule for Pu-239 / Pu-241 / U-235 / U-233 in metal or aqueous-solution form. Mass, cylinder Ø, slab thickness, volume, and concentration each screened independently against water-reflected limits from ANSI/ANS-8.1 Table 1 and LA-10860-MS (Paxton & Pruvost). Applies the 0.8-SOF double-contingency design margin (ANSI/ANS-8.19) and auto-flags 10 CFR 71.59 fissile-exemption (≤15 g). Screening only — full CSE requires MCNP/KENO-V per ANSI/ANS-8.24. Standards: ANSI/ANS-8.1, 8.3, 8.7, 8.15, 8.17, 8.19, 8.22, 8.24, LA-10860-MS, LA-12808, 10 CFR 50.68, 71.55, 71.59, 72.124, NUREG/CR-6504, IAEA SSG-27.", icon: <Atom className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "tru-drum-h2-radiolysis", label: "TRU Drum Radiolytic H₂ Generation", desc: "α-radiolysis of sealed TRU containers (DOE-STD-5506-2007 G-values × matrix). Computes per-nuclide H₂ generation rate, solves drum gas balance for steady-state H₂ mole fraction, screens against WIPP CH-TRAMPAC Rev 4 5 mol% shipment ceiling and 4 vol% LFL. Includes Pu-241 → Am-241 Bateman ingrowth — H₂ correctly RISES for ~75 yr in fresh Pu inventories. Matrix presets: cellulosic G=3.4, plastic G=4.0, rubber G=1.3, mixed CH-TRU G=1.6, sludge G=0.06. Filter presets: NucFil-013DS, NucFil-007, sealed. Standards: DOE-STD-5506-2007, DOE-STD-5505-2007, WIPP CH-TRAMPAC Rev 4, 10 CFR 71.43(d), 71.55, 49 CFR 173.412, NUREG-1609, NUREG-2125 (TRUPACT-II), NFPA 69, NFPA 497, ANSI N14.5.", icon: <FlaskConical className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "cask-decay-heat-thermal", label: "Cask Decay Heat & Thermal Envelope", desc: "Per-nuclide decay-heat (W) from any Bq-vector via ICRP-107 / ORIGEN-S q values, with Pu-241 → Am-241 Bateman ingrowth so heat correctly RISES for the first ~75 yr in TRU waste. Solves the cylindrical-cask passive heat balance (Stefan-Boltzmann + McAdams natural convection) for surface T. Posts margin vs 10 CFR 71.43(g) Type B 50°C, 10 CFR 72.128 / ACI 349 concrete 65°C, 10 CFR 72.122(h) ISFSI 85°C. Standards: 10 CFR 71.43/71.71, 72.122/128, NRC RG 7.10/1.81/3.54, NUREG-1536/1567, ANSI/ANS-5.1, ASME III Div 3, IAEA SSR-6, ICRP-107.", icon: <Thermometer className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "multi-nuclide-shielding", label: "Multi-Nuclide Photon Shielding (GP Buildup)", desc: "Rigorous point-kernel γ shielding for any mixed source term: per-line attenuation (ICRP-107 lines, NIST XCOM (μ/ρ)) × ANSI/ANS-6.4.3 GP buildup factors for Pb, Fe, concrete, water. Solves the inverse problem (thickness for target μSv/h) and maps result to 10 CFR 20.1601/1602 posting. Standards: ANSI/ANS-6.4.3, NCRP 49/151, NIST XCOM, ICRP-107, IAEA SRS-47, NCRP 124, DOE-STD-1098, Trubey 1991 (ORNL/RSIC-49).", icon: <ShieldCheck className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "decay-class-demotion", label: "Decay Class Demotion Solver", desc: "Time-dependent 10 CFR 61.55 solver — input per-nuclide initial activity, get the year of demotion from GTCC → Class C → B → A. Implements Pu-241 → Am-241 Bateman ingrowth and flags long-lived controllers (Nb-94, Ni-59, Tc-99) that defeat decay storage within the 10,000-yr horizon. Maps to 10 CFR 61.55/56, 10 CFR 20.2001, IAEA SRS-44, NUREG-1640, NUREG/CR-3474, EPRI 1015168, DOE M 435.1-1, ASTM C1572.", icon: <CalendarClock className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "cutting-segmentation-selector", label: "Cutting & Segmentation Selector", desc: "Ranks 8 cutting methods for activated/contaminated metal D&D (plasma air & underwater, oxyfuel, abrasive waterjet, diamond wire, mechanical band saw, wire EDM, shear) by ALARA worker dose, airborne aerosol, secondary waste, processing time, and cost per metre. Maps to EPRI 1011230, IAEA-TECDOC-1602, NUREG/CR-6498, ANSI Z49.1, AWS C4.1, NFPA 51B, 29 CFR 1910 Q, DOE-STD-1196, 10 CFR 20.1003, 10 CFR 61.55.", icon: <Scissors className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "volumetric-activation-estimator", label: "Volumetric Activation Estimator", desc: "Neutron-activated reactor steel & bioshield concrete: per-nuclide specific activity (Fe-55, Co-60, Ni-63, Ni-59, Nb-94, Tc-99, Eu-152/154, H-3, Ca-41, Ba-133) from flux × irradiation × cooling, with 10 CFR 61.55 Class A/B/C screening. Maps to NUREG/CR-3474, NUREG/CR-4289, IAEA TRS-389, NUREG-1640, ASTM E261, ANSI/ANS-6.4.2.", icon: <Atom className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "laser-decon-feasibility", label: "Laser Decon Feasibility (Stainless Steel)", desc: "Pulsed-fiber laser ablation sizing for SS surfaces: passes required, processing time, HEPA secondary waste, ALARA dose savings vs. electropolish / bead blast / strippable / chemical gel. Maps to NUREG-1757 V2 App. N, EPRI 3002000590, IAEA NW-T-1.33 §6.4, ASTM E3081, 10 CFR 20.1402, ANSI Z136.1 (Class 4), NFPA 115.", icon: <Zap className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "plutonium-shipment-regulatory-map", label: "Plutonium Shipment Regulatory Map", desc: "Scoping tool — answer 6 questions about a proposed Pu shipment and get every regime that applies: 10 CFR 71 (Type B/fissile package), 49 CFR 173 (HMR), 10 CFR 73.20/25/26/27 (Cat-I in-transit physical protection) and §73.67 (Cat-II/III), §73.72 advance notice, IAEA SSR-6, INFCIRC/225 Rev.5, DOE O 461.1C/461.2, 10 CFR Part 110/810 (export), 10 CFR 74 / DOE O 474.2 (MC&A), ANS-8 criticality — with citations and applicability rationale.", icon: <Atom className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "respiratory-protection-advisor", label: "Respiratory Protection Advisor", desc: "Air concentration / DAC fraction → required APF → N95 / half-face / full-face / PAPR / SCBA selection — OSHA 29 CFR 1910.134 Table I / 10 CFR 20 App B / NRC RG 8.15", icon: <Wind className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "occupational-dose-ledger",      label: "Occupational Dose Ledger",       desc: "TLD/badge quarterly tracking: TEDE, lens, extremity, shallow dose — ALARA Action Level tiers (NRC RG 8.29: AL-1 = 500 mrem; AL-2 = 1,500 mrem), projected annual dose, 5-year cumulative per 10 CFR 20.2104, DAC-hours log per 10 CFR 835.209", icon: <Activity className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "neshaps-stack-screener",        label: "NESHAPs Radionuclide Stack Screener", desc: "Screening EDE from airborne radionuclide releases — FGR-12 inhalation + FGR-13 ground-shine pathways, EPA Pasquill-Gifford χ/Q at 100m–5km. Compare to 10 mrem/yr limit (40 CFR 61 Subpart H/I). Conservative screener for CAP-88 go/no-go decision.", icon: <Wind className="w-5 h-5" />, hot: true, onlyFree: true },
];

const ELECTRICAL_TOOLS: ToolDef[] = [
  { slug: "arc-flash-calculator",          label: "Arc Flash Calculator",          desc: "NFPA 70E incident energy, working distance, PPE category (cal/cm²)", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "fault-current-calculator",      label: "Fault Current Calculator",      desc: "Available short-circuit kA at transformer secondary — NEC 110.9 compliance", icon: <Cable className="w-5 h-5" />, hot: true },
  { slug: "wire-sizing-calculator",        label: "Wire Sizing (NEC 310)",          desc: "Minimum AWG/kcmil from NEC 310.15(B)(16) with temp and conduit derating", icon: <Cable className="w-5 h-5" />, hot: true },
  { slug: "voltage-drop-calculator",       label: "Voltage Drop Calc",             desc: "Branch circuit and feeder VD — NEC 3% and 5% rule check, single & 3-phase", icon: <TrendingDown className="w-5 h-5" /> },
  { slug: "conduit-fill-calculator",       label: "Conduit Fill (NEC Ch. 9)",       desc: "EMT, RMC, IMC, PVC Sch 40/80 fill % — NEC 40% rule with THHN tables", icon: <Layers className="w-5 h-5" /> },
  { slug: "loop-power-budget",             label: "4-20 mA Loop Budget",           desc: "Transmitter compliance voltage at 4 mA and 20 mA, max cable distance by AWG", icon: <Cpu className="w-5 h-5" /> },
  { slug: "rtd-calculator",                label: "RTD Calculator",                desc: "PT100/PT1000 resistance ↔ temperature conversion, Callendar–Van Dusen", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "thermocouple-calculator",       label: "Thermocouple Calculator",       desc: "mV ↔ °C ↔ °F for J, K, T, E, N, R, S, B thermocouples with CJC correction", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "loop-scaling-calculator",       label: "Loop Scaling Calculator",       desc: "4-20 mA → engineering units with LRV/URV and full span table", icon: <Activity className="w-5 h-5" /> },
  { slug: "dp-flow-calculator",            label: "DP Flow Calculator",            desc: "Differential pressure → volumetric flow, density correction, orifice sizing", icon: <Droplets className="w-5 h-5" /> },
  { slug: "decon-method-selector",         label: "Decon Method Selector",         desc: "Surface decontamination technique selection by contamination type and substrate", icon: <ShieldAlert className="w-5 h-5" /> },
  { slug: "volume-estimator",              label: "Volume Estimator",              desc: "BOQ volume from drawing dimensions — concrete, soil, structural steel", icon: <Ruler className="w-5 h-5" /> },
  { slug: "motor-circuit-calculator",     label: "Motor Circuit Calculator",      desc: "NEC 430 FLA tables, 125% conductor, 250% breaker max, NEMA starter & OL relay sizing", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "power-factor-correction",      label: "Power Factor Correction",       desc: "kVAR to reach target PF, capacitor bank μF at system voltage, demand charge savings", icon: <TrendingUp className="w-5 h-5" /> },
  { slug: "transformer-sizing",           label: "Transformer Sizing (NEC 450)",  desc: "Next standard kVA, primary/secondary OCP per NEC 450.3(B), available fault kA at LV bus", icon: <Cable className="w-5 h-5" />, hot: true },
  { slug: "compliance-checker",           label: "Code Compliance Checker",       desc: "Multi-standard pass/fail with margin and citation — NEC, OSHA, NFPA 70E, NRC, MARSSIM: enter your calculated value, get code verdict and corrective note", icon: <ShieldCheck className="w-5 h-5" /> },
  { slug: "panel-schedule-builder",       label: "Panel Schedule Builder",        desc: "Build a complete branch-circuit panel schedule — description, amperage, poles, voltage, phase assignment → per-phase kVA, demand load, main breaker sizing, neutral, phase balance check per NEC 220", icon: <Grid3x3 className="w-5 h-5" />, hot: true },
  { slug: "grounding-system-design",     label: "Grounding System Design",       desc: "IEEE 80-2013 substation grid resistance (Sverak), GPR, step/touch voltage limits, conductor sizing — any soil resistivity and crushed-rock surface layer", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "motor-starting-analysis",     label: "Motor Starting Analysis",       desc: "LRA from NEMA code letter, voltage dip during DOL start, starting kVA — compare star-delta, autotransformer (65%/80% tap), soft starter, and VFD methods", icon: <Zap className="w-5 h-5" />, hot: true },
];

const DATACENTER_TOOLS: ToolDef[] = [
  { slug: "site-power-screener",           label: "Site Power Screener (Gate G1)",   desc: "MW certainty score — ISO/RTO queue (PJM/MISO/ERCOT/SPP/CAISO), FERC Order 2023, substation proximity, LGIA, behind-meter gen", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "dc-capex-per-mw",               label: "CapEx per MW (Retrofit vs New)",  desc: "Site, shell, electrical, cooling, white-space, soft costs, contingency — benchmarked to JLL $11.3M/MW new-build baseline", icon: <DollarSign className="w-5 h-5" />, hot: true },
  { slug: "ai-rack-density-cooling",       label: "AI Rack Density & Cooling Sizer", desc: "kW/rack (H100/H200/GB200/MI300X) → cooling architecture (air→immersion) per ASHRAE TC 9.9 → PUE, WUE, MGD water", icon: <Cpu className="w-5 h-5" />, hot: true },
  { slug: "dc-site-ranking-composite",     label: "Site Ranking Composite (6-fac)",  desc: "Geometric-mean composite across MW × retrofit × fiber × community × tenant × incentive. WV/KY/PA/OH presets", icon: <BarChart2 className="w-5 h-5" />, hot: true },
  { slug: "dc-noi-valuation-bridge",       label: "NOI → Valuation Bridge",          desc: "Phased CapEx + lease rate $/kW-mo → stabilized NOI → 3-point cap-rate sensitivity → YOC spread vs market cap", icon: <TrendingUp className="w-5 h-5" />, hot: true },
  { slug: "dc-incentive-stack",            label: "Incentive Stack (WV/KY/PA/OH)",   desc: "State sales-use exemption, property abatement, income-tax credit — qualification checks + NPV vs project CapEx", icon: <Award className="w-5 h-5" />, hot: true },
  { slug: "dc-diligence-gates",            label: "Diligence Gate Tracker",          desc: "15 falsifiable pass/fail gates across power, site, cooling, tenant, community, financial, technology — persisted locally", icon: <ClipboardCheck className="w-5 h-5" />, hot: true },
  { slug: "fiber-carrier-proximity",       label: "Fiber & Carrier Proximity",       desc: "Carrier count + diversity + last-mile + RTT (0.026 ms/mi) to AWS/Azure/GCP cloud anchors (Ashburn, Columbus, Iowa, Oregon, TX)", icon: <Network className="w-5 h-5" />, hot: true },
  { slug: "dc-grid-feasibility",           label: "Grid Feasibility Suite",          desc: "Can your data center connect to the grid? Capacity, voltage, fault kA, PF, and IEEE 519 harmonic compliance", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "bess-sizing",                   label: "BESS Sizing",                     desc: "Battery storage MWh, LFP/NMC/NaS/VRFB chemistry, C-rate, container count, and CapEx estimate", icon: <BatteryCharging className="w-5 h-5" />, hot: true },
  { slug: "direct-liquid-cooling",         label: "Direct Liquid Cooling (DLC)",     desc: "GPU rack kW — H100/H200/GB200 — CDU sizing, GPM, cold plate ΔT, rear-door heat exchanger, immersion options", icon: <Thermometer className="w-5 h-5" />, hot: true },
  { slug: "on-site-generation",            label: "On-Site Power Generation",        desc: "Gas turbine / CCGT / diesel gen-set sizing — MMBTU/hr, fuel cost/MWh, CO₂ intensity, LCOE", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "wellhead-gas-to-power",         label: "Wellhead Gas to Power",           desc: "MSCFD + BTU/SCF → MW output · H₂S/CO₂ conditioning · compression · flare-offset CO₂ · gen-set sizing", icon: <Flame className="w-5 h-5" />, hot: true },
  { slug: "containerized-dc-power-balance",label: "Containerized DC Power Balance",  desc: "Gen MW → rack count → GPU count → TFLOPS → revenue potential · H100/H200/GB200/MI300X", icon: <Server className="w-5 h-5" />, hot: true },
  { slug: "gas-generator-fleet-topology",  label: "Gas Generator Fleet Topology",    desc: "5-way comparison: small/mid/large recip vs turbines · lead time · CapEx · part-load efficiency · backorder alert", icon: <Network className="w-5 h-5" />, hot: true },
  { slug: "water-consumption-estimator",   label: "Water Consumption & TX Rights",   desc: "MGD → acre-feet/yr · TCEQ threshold · Taylor County GCD · WUE metric for hyperscale sites", icon: <Droplets className="w-5 h-5" /> },
  { slug: "wbgt-heat-stress",              label: "WBGT / Heat Stress",              desc: "Construction site safety — OSHA/ACGIH work-rest ratios, Abilene TX monthly reference, heat index watch", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "chilled-water-system",          label: "Chilled Water System",            desc: "CHW flow GPM, pipe sizing, pump TDH & HP from IT load + PUE — hyperscale chilled water loop design", icon: <Droplets className="w-5 h-5" /> },
  { slug: "cooling-tower-sizing",          label: "Cooling Tower Sizing",            desc: "Tower tons, condenser GPM, cell count, makeup water GPM & MGD, water balance for evaporative cooling", icon: <Wind className="w-5 h-5" /> },
  { slug: "economizer-analysis",           label: "Economizer / Free Cooling",       desc: "Hours/yr at free cooling, energy savings & payback — waterside, airside, and indirect evaporative analysis", icon: <Gauge className="w-5 h-5" /> },
  { slug: "pue-calculator",                label: "PUE Calculator",                  desc: "Power usage effectiveness, annual waste energy cost, cooling efficiency ratio", icon: <Gauge className="w-5 h-5" />, hot: true },
  { slug: "dc-cooling-calculator",         label: "Cooling Load Calculator",         desc: "BTU/hr and tons of cooling from kW IT load — CRAC/CRAH sizing with 15% margin", icon: <Thermometer className="w-5 h-5" />, hot: true },
  { slug: "ups-runtime-calculator",        label: "UPS Runtime Calculator",          desc: "Battery runtime (min) from load kW, Ah capacity, voltage string, efficiency", icon: <BatteryCharging className="w-5 h-5" />, hot: true },
  { slug: "generator-sizing-calculator",   label: "Generator Sizing Calc",           desc: "Standby kVA/kW with starting surge, power factor, fuel consumption and tank runtime", icon: <Zap className="w-5 h-5" /> },
  { slug: "rack-capacity-planner",         label: "Rack Capacity Planner",           desc: "U space utilization, power draw vs NEC 80% circuit limit, rack weight budget", icon: <Server className="w-5 h-5" /> },
  { slug: "data-center-tco",               label: "Data Center TCO Calc",            desc: "5-year total cost of ownership: energy at PUE, maintenance, staffing, depreciation", icon: <DollarSign className="w-5 h-5" /> },
  { slug: "dc-tier-classifier",            label: "Tier Classifier",                 desc: "Uptime Institute Tier I–IV compliance check — redundancy gap analysis and certification readiness", icon: <BarChart2 className="w-5 h-5" /> },
  { slug: "dc-load-bank-sizing",           label: "Generator Load Bank Sizing",      desc: "NFPA 110 step-load plan — 25%→50%→100% with kW/kVAR per step, fuel per step, and 72-hr test fuel total", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "ups-transfer-time",             label: "UPS Transfer Time & Ride-Through",desc: "ITIC/CBEMA compliance — double-conversion vs static bypass transfer time, battery bridge vs generator start window", icon: <BatteryCharging className="w-5 h-5" />, hot: true },
  { slug: "dc-commissioning-planner",      label: "Commissioning Load Step Planner", desc: "L3–L5 step-load plan — thermal τ, hold times to equilibrium, cooling headroom per step, total test duration", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "dc-redundancy-sizing",          label: "Power & Cooling Redundancy",      desc: "N, N+1, and 2N module counts for UPS and cooling — Tier II/III/IV concurrent maintenance headroom, annual overhead cost", icon: <Server className="w-5 h-5" />, hot: true },
  { slug: "dc-availability-mtbf",          label: "System Availability & MTBF",      desc: "MTBF/MTTR → series/parallel system availability → Uptime Tier mapping → annual downtime hours and cost", icon: <BarChart2 className="w-5 h-5" />, hot: true },
];

const PROJECT_CONTROLS_TOOLS: ToolDef[] = [
  { slug: "evm-dashboard",               label: "EVM Dashboard",                desc: "Multi-WP rollup — all 4 EAC methods, portfolio CPI/SPI, CPR report, and VAC% trend", icon: <BarChart3 className="w-5 h-5" />, hot: true },
  { slug: "unit-rate-calculator",        label: "Unit Rate & Productivity",     desc: "Tons/hr, sq-ft/day, PI — cost-to-complete from field productivity and D&D EAC", icon: <TrendingUp className="w-5 h-5" />, hot: true },
  { slug: "evm-calculator",              label: "EVM Calculator",               desc: "SPI, CPI, EAC, ETC, TCPI — full earned value metrics with RAG status", icon: <TrendingUp className="w-5 h-5" />, hot: true },
  { slug: "tcpi-calculator",             label: "TCPI Calculator",              desc: "To-Complete Performance Index — achievability analysis for BAC and revised EAC targets", icon: <TrendingUp className="w-5 h-5" />, hot: true },
  { slug: "eac-calculator",              label: "EAC Method Selector",          desc: "All four EAC forecasting methods compared: CPI, remaining at budget, CPI×SPI composite", icon: <BarChart3 className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "float-burn-rate",             label: "Float Burn Rate Calc",         desc: "Schedule float consumption rate, projected float at completion, days to zero float", icon: <Clock className="w-5 h-5" />, onlyFree: true },
  { slug: "schedule-compression",        label: "Schedule Compression",         desc: "Crashing cost vs fast-tracking rework trade-off — days saved, additional cost, net gain", icon: <Zap className="w-5 h-5" />, onlyFree: true },
  { slug: "s-curve-generator",           label: "S-Curve Generator",            desc: "Project spend curve from BAC and distribution — EVM-ready baseline", icon: <BarChart2 className="w-5 h-5" /> },
  { slug: "labor-rate-calculator",       label: "Labor Rate / Burden Calc",     desc: "Fully burdened rate: FICA, FUTA, SUTA, workers comp, benefits, overhead, profit", icon: <DollarSign className="w-5 h-5" /> },
  { slug: "timeline-estimator",          label: "Timeline Estimator",           desc: "Phase-based project duration from scope, crew size, and productivity factors", icon: <CalendarClock className="w-5 h-5" /> },
  { slug: "baseline-comparison",         label: "Baseline Comparison",          desc: "Compare CSV, XER, XLSX, PDF baselines — structured diff of schedule and cost plan", icon: <GitBranch className="w-5 h-5" /> },
  { slug: "report-builder",              label: "Calculation Report Builder",    desc: "Multi-discipline engineering report assembler — voltage drop, arc flash, DCGL, WRS, and any other calc assembled into one printable package with narratives and code citations", icon: <FileText className="w-5 h-5" /> },
  { slug: "project-workspace",           label: "Project Workspace",             desc: "Save and organize calculation results by project and client — localStorage-based calculation project manager, no account required, exportable JSON report", icon: <Database className="w-5 h-5" /> },
];

const OGP_TOOLS: ToolDef[] = [
  { slug: "hazop-worksheet",             label: "HAZOP Deviation Worksheet",     desc: "IEC 61882 guideword × parameter matrix · severity × likelihood risk ranking · action tracking register", icon: <ShieldAlert className="w-5 h-5" />, hot: true },
  { slug: "bow-tie-analyzer",            label: "Bow-Tie Risk Analyzer",         desc: "Threats → prevention barriers → top event → mitigation barriers → consequences with PFD/RRF scoring", icon: <GitBranch className="w-5 h-5" />, hot: true },
  { slug: "api-754-classifier",          label: "API 754 Incident Classifier",   desc: "Process safety event tier classification — Tier 1–4 thresholds, LOPC criteria, reporting timelines", icon: <Shield className="w-5 h-5" />, hot: true },
  { slug: "pipeline-pressure-drop",      label: "Pipeline Pressure Drop",        desc: "Darcy-Weisbach ΔP for liquids, gases, crude oil, natural gas, steam — Churchill friction factor", icon: <Waves className="w-5 h-5" />, hot: true },
  { slug: "pump-calculator",             label: "Pump BHP / Motor HP Calc",      desc: "Centrifugal pump brake horsepower, motor HP, shaft kW, specific speed and pump type recommendation", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "compressor-calculator",       label: "Compressor Power Calc",         desc: "Adiabatic compression BHP, shaft kW, stage count, discharge temperature for natural gas, CO₂, air", icon: <Wind className="w-5 h-5" />, hot: true },
  { slug: "pipe-wall-thickness",         label: "ASME B31.3 Wall Thickness",     desc: "Minimum pipe wall thickness per ASME B31.3 with CA, mill tolerance, weld factor, and MAWP", icon: <Layers className="w-5 h-5" />, hot: true },
  { slug: "dp-flow-calculator",          label: "DP Flow Calculator",            desc: "Differential pressure → volumetric flow, orifice sizing, ISO 5167 — liquids and gases", icon: <Droplets className="w-5 h-5" /> },
  { slug: "h2s-safety-calculator",       label: "H₂S Safety Zones",              desc: "OSHA PEL, ACGIH TLV, IDLH, LEL exposure limits — dilution ventilation CFM", icon: <Wind className="w-5 h-5" />, hot: true },
  { slug: "psv-sizing",                  label: "PSV Sizing — API 520",           desc: "Required orifice area for gas/vapor/liquid relief — D through T letter designation", icon: <Layers className="w-5 h-5" /> },
  { slug: "api-gravity-converter",       label: "API Gravity & Density",         desc: "°API ↔ SG ↔ lb/gal ↔ kg/m³ · crude classification · ASTM D1250 temp correction", icon: <Droplets className="w-5 h-5" /> },
  { slug: "gas-z-factor",               label: "Gas Z-Factor (Hall-Y)",          desc: "Real gas compressibility · Hall-Yarborough · Wichert-Aziz H₂S/CO₂ correction · Bg", icon: <Wind className="w-5 h-5" />, hot: true },
  { slug: "steam-pipe-sizing",          label: "Steam Pipe Sizing",              desc: "ASME B31.1/B31.3 steam pipe NPS selection — mass flow to velocity and pressure drop for all standard schedules, saturated steam at any pressure", icon: <Flame className="w-5 h-5" />, hot: true },
];

const CIVIL_TOOLS: ToolDef[] = [
  { slug: "concrete-mix-design",         label: "Concrete Mix Design",          desc: "ACI 211.1 mix proportions/yd³ + Abrams' law 28-day f'c from w/c ratio", icon: <Building2 className="w-5 h-5" />, hot: true },
  { slug: "beam-calculator",             label: "Beam Load & Deflection",       desc: "Reactions, M_max, V_max, δ for simple, cantilever, and fixed-fixed beams — UDL + point load", icon: <Building2 className="w-5 h-5" />, hot: true },
  { slug: "retaining-wall",              label: "Retaining Wall Stability",     desc: "Rankine Ka — overturning, sliding, bearing FS and kern check for cantilever walls", icon: <Building2 className="w-5 h-5" />, hot: true },
  { slug: "foundation-settlement",       label: "Foundation Settlement",        desc: "Terzaghi primary consolidation (Cc, e₀, Cv) + elastic immediate settlement — NC/OC clay, 2:1 stress distribution, t50/t90 time rate", icon: <Layers className="w-5 h-5" />, hot: true },
  { slug: "soil-bearing-capacity",       label: "Soil Bearing Capacity",        desc: "Terzaghi ultimate/allowable bearing capacity — strip, square, circular footings", icon: <Layers className="w-5 h-5" /> },
  { slug: "earthwork-volume",            label: "Earthwork Cut & Fill",         desc: "Average-end-area method — bank, loose, compacted volumes with swell/shrinkage factors", icon: <Layers className="w-5 h-5" /> },
  { slug: "mannings-equation",           label: "Manning's Flow Equation",      desc: "Q, V, slope for trapezoidal, rectangular, triangular channels and circular pipes", icon: <Droplets className="w-5 h-5" /> },
  { slug: "hazen-williams",              label: "Hazen-Williams Pipe Sizing",   desc: "hf, Q, or D for water distribution — AWWA, NFPA 24, velocity and pressure drop", icon: <Droplets className="w-5 h-5" /> },
  { slug: "steel-section-properties",   label: "Steel Section Properties",     desc: "Ix, Sx, rx — 19 AISC W-shapes + custom HSS and solid sections (AISC 360-22)", icon: <Activity className="w-5 h-5" /> },
  { slug: "seismic-hazard",             label: "Seismic Hazard (ASCE 7)",      desc: "Live USGS API — SDS, SD1, SDC, design spectrum for any US location · ASCE 7-22/16/10 · site class A–E · Risk Categories I–IV", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "soil-profile",               label: "Soil Profile — SSURGO",        desc: "Live USDA NRCS Web Soil Survey — horizon texture class, Ksat, AWC, drainage class, bulk density, pH for any US address", icon: <Layers className="w-5 h-5" /> },
  { slug: "precipitation-idf",          label: "Precipitation IDF & Stormwater", desc: "Live NOAA Atlas 14 IDF data — design rainfall intensity, Rational Method peak runoff Q=CiA, Kirpich/FAA time of concentration · 2–100yr return periods", icon: <Droplets className="w-5 h-5" />, hot: true },
  { slug: "column-buckling",            label: "Column Buckling (AISC 360-22)", desc: "Compressive strength for any W-shape or custom section — KL/r slenderness, Fcr critical stress, Pn, φcPn (LRFD), Pn/Ωc (ASD) · inelastic and elastic/Euler buckling · AISC 360-22 §E3", icon: <Activity className="w-5 h-5" />, hot: true },
];

const MECH_TOOLS: ToolDef[] = [
  { slug: "gear-drive-calculator",         label: "Gear & Belt Drive",              desc: "Speed ratio, output RPM, input/output torque — spur gears, chain drives, V-belt pulleys (AGMA 97%)", icon: <Settings className="w-5 h-5" />, hot: true },
  { slug: "bearing-life-calculator",       label: "Bearing Life (L10)",             desc: "ISO 281 L10 life hours for ball and roller bearings from C, P, RPM, and reliability factor a₁", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "shaft-key-calculator",          label: "Shaft Torsion & Key Sizing",     desc: "Minimum shaft diameter from torsional shear stress with ANSI B17.1 standard key lookup", icon: <Settings className="w-5 h-5" /> },
  { slug: "tolerance-calculator",          label: "Limits & Fits (ASME B4.1)",      desc: "RC, LC, LN, FN fit classes — hole and shaft limits, clearance/interference range, go/no-go gauge sizes per ASME B4.1 inch series", icon: <Ruler className="w-5 h-5" />, hot: true },
  { slug: "hydraulic-cylinder-calculator", label: "Hydraulic Cylinder",             desc: "Extension and retraction force (F=PA), flow rate (GPM/L·min), and system power (HP/kW)", icon: <Droplets className="w-5 h-5" />, hot: true },
  { slug: "spring-design-calculator",      label: "Compression Spring Design",      desc: "Spring rate k, solid height, Wahl-corrected shear stress, safety factor — music wire to SS", icon: <Activity className="w-5 h-5" /> },
  { slug: "thermal-expansion-calculator",  label: "Thermal Expansion",              desc: "Linear expansion ΔL and constrained thermal stress for 10 materials — steel, Al, copper, invar", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "heat-exchanger-lmtd",           label: "LMTD Heat Exchanger",            desc: "Log mean temperature difference, effectiveness, required area A=Q/(U×LMTD) — counter/parallel flow", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "fastener-torque-calculator",    label: "Fastener Torque & Preload",      desc: "Tightening torque and clamping force for SAE 2/5/8, A325/A490, ISO 8.8/10.9 bolts", icon: <Settings className="w-5 h-5" /> },
  { slug: "psychrometric-calculator",     label: "Psychrometric Calculator",       desc: "Moist air state: humidity ratio, enthalpy BTU/kJ, density — RH/wet bulb/dew point input, ASHRAE 55 comfort", icon: <Thermometer className="w-5 h-5" />, hot: true },
  { slug: "pressure-vessel-design",       label: "Pressure Vessel Design (ASME VIII)", desc: "ASME Section VIII Div.1 — shell wall thickness, MAWP from actual thickness, nozzle reinforcement pad area, hydrostatic test pressure. SA-516-70, SA-285-C, SA-106-B, 304L/316L SS. 3 joint efficiencies. Corrosion allowance support.", icon: <Settings className="w-5 h-5" />, hot: true },
];

const COMP_TOOLS: ToolDef[] = [
  { slug: "subnet-calculator",             label: "IP Subnet / CIDR Calculator",   desc: "Network address, broadcast, host range, usable hosts, subnet mask from IP + CIDR prefix", icon: <Network className="w-5 h-5" />, hot: true },
  { slug: "vlsm-planner",                 label: "VLSM Subnet Planner",            desc: "Variable-length subnet mask design — multi-subnet IPv4 allocation, sorted largest-first, RFC 950 boundary-aligned, waste analysis", icon: <Network className="w-5 h-5" />, hot: true },
  { slug: "tcp-throughput",               label: "TCP Throughput / BDP Calc",      desc: "Actual TCP throughput = min(link speed, window÷RTT) — bandwidth-delay product, window scaling (RFC 1323), long-fat-network bottleneck analysis", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "wifi-path-loss",               label: "Wi-Fi Path Loss Calculator",     desc: "Free space path loss (FSPL) for 2.4/5/6 GHz — received signal (dBm), link margin, signal grade (Excellent/Good/Fair/Poor), max LOS range", icon: <Network className="w-5 h-5" />, hot: true },
  { slug: "voip-bandwidth",               label: "VoIP Bandwidth Calculator",      desc: "G.711/G.729/G.722/Opus/AMR-WB — kbps per call, total Mbps, ITU-T G.114 delay notes, max calls per WAN circuit (75% voice rule)", icon: <Network className="w-5 h-5" />, hot: true },
  { slug: "network-pps",                  label: "Network PPS Calculator",         desc: "Packets per second at any Ethernet line rate — 64B worst-case to 9000B jumbo, MPPS table, mixed traffic profile, switch ASIC sizing", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "base-converter",               label: "Number Base Converter",          desc: "Binary ↔ Hex ↔ Decimal ↔ Octal + ASCII, bit grouping, bit length — PLC register reading", icon: <Binary className="w-5 h-5" />, hot: true },
  { slug: "data-transfer-time",           label: "Data Transfer Time",             desc: "Transfer time from file size and bandwidth — bits to TB, bps to Gbps, configurable overhead", icon: <Activity className="w-5 h-5" /> },
  { slug: "raid-calculator",              label: "RAID Storage Calculator",         desc: "RAID 0/1/5/6/10 usable capacity, overhead, efficiency, and fault tolerance from drive count and size", icon: <Server className="w-5 h-5" />, hot: true },
  { slug: "resistor-color-code",          label: "Resistor Color Code",            desc: "4-band and 5-band color code decoder → Ω value, tolerance, min/max, Ohm's law at any voltage", icon: <Cpu className="w-5 h-5" /> },
  { slug: "rc-time-constant",             label: "RC Time Constant",               desc: "τ = RC, 1–5τ charging curve, -3dB cutoff frequency — pF to mF, Ω to MΩ, with voltage table", icon: <Activity className="w-5 h-5" /> },
  { slug: "op-amp-gain",                  label: "Op-Amp Gain Calculator",          desc: "Gain, bandwidth, output voltage for inverting, non-inverting, voltage follower, differential configs", icon: <Cpu className="w-5 h-5" /> },
  { slug: "voltage-divider",              label: "Voltage Divider",                desc: "Solve for Vout, R2, or Vin — with load effect, current draw, and power dissipation", icon: <Zap className="w-5 h-5" /> },
  { slug: "timer-555-calculator",        label: "555 Timer Calculator",           desc: "Astable freq + duty cycle (E24 R/C), monostable pulse width — diode trick for <50% duty", icon: <Clock className="w-5 h-5" />, hot: true },
  { slug: "rlc-resonance",              label: "RLC Resonance Calculator",        desc: "Series/parallel f₀, Q, bandwidth, impedance sweep SVG — Chebyshev & Butterworth context", icon: <Activity className="w-5 h-5" /> },
  { slug: "pcb-trace-width",            label: "PCB Trace Width (IPC-2221A)",     desc: "Min trace width for DC current — external/internal layers, resistance, voltage drop, power", icon: <Cpu className="w-5 h-5" />, hot: true },
];

const SOFTWARE_TOOLS: ToolDef[] = [
  { slug: "sla-uptime",            label: "SLA & Uptime Calculator",   desc: "Convert any SLA% to downtime per day/week/month/year · multi-service compounding · error budget", icon: <Shield className="w-5 h-5" />, hot: true },
  { slug: "cron-builder",          label: "Cron Expression Builder",   desc: "Human-readable description + next 10 runs + 12 common presets — Unix, Kubernetes, GitHub Actions", icon: <Clock className="w-5 h-5" />, hot: true },
  { slug: "k8s-resource-planner",  label: "K8s Resource Planner",      desc: "CPU/memory requests & limits → node count, OOMKill risk, namespace budget, copy-ready YAML", icon: <Server className="w-5 h-5" />, hot: true },
  { slug: "load-test-calculator",  label: "Load Test Calculator",      desc: "Little's Law (N=λW): RPS ↔ concurrent users ↔ response time + throughput scenario table", icon: <Activity className="w-5 h-5" /> },
  { slug: "api-retry-backoff",     label: "API Retry & Backoff Calc",  desc: "Exponential backoff with jitter · per-attempt delay table · TypeScript + Python code snippets", icon: <RefreshCcw className="w-5 h-5" /> },
  { slug: "sprint-planner",        label: "Sprint Velocity Planner",   desc: "Historical velocity + team capacity → sprint commitment, backlog burn rate, delivery forecast", icon: <Users className="w-5 h-5" /> },
  { slug: "dora-metrics",          label: "DORA Metrics Calculator",   desc: "Deployment frequency, lead time, MTTR, CFR → Elite/High/Medium/Low team tier per Google DevOps research", icon: <Rocket className="w-5 h-5" /> },
  { slug: "semver-calculator",     label: "Semantic Version Calc",      desc: "SemVer 2.0 bump engine — major/minor/patch/pre-release with git tag + npm version commands", icon: <Tag className="w-5 h-5" /> },
  { slug: "ci-pipeline",           label: "CI/CD Pipeline Analyzer",    desc: "Pipeline stage DAG → critical path, wall time, parallelization savings, and bottleneck detection", icon: <Layers className="w-5 h-5" /> },
  { slug: "jenkins-capacity",      label: "Jenkins Capacity Planner",   desc: "Daily builds + avg duration → executor count, queue time, agent node CPU/RAM sizing", icon: <Server className="w-5 h-5" /> },
  { slug: "git-command-builder",   label: "Git Command Builder",        desc: "Interactive builder for rebase, cherry-pick, reflog recovery, stash, bisect, tags, submodules, worktrees", icon: <GitBranch className="w-5 h-5" /> },
  { slug: "jenkinsfile-generator", label: "Jenkinsfile Generator",      desc: "Guided form → production-ready declarative Jenkins pipeline with parallel stages, env vars, and notifications", icon: <Code2 className="w-5 h-5" /> },
];

const INDUSTRIAL_ENGINEERING_TOOLS: ToolDef[] = [
  { slug: "oee-calculator",           label: "OEE Calculator",                  desc: "Overall Equipment Effectiveness = Availability × Performance × Quality — six big losses breakdown, world-class 85% benchmark, shift-level input", icon: <BarChart2 className="w-5 h-5" />, hot: true },
  { slug: "takt-time-calculator",     label: "Takt Time & Cycle Time",          desc: "Takt time = available production time ÷ customer demand — line balancing efficiency, minimum station count, demand vs cycle time gap analysis", icon: <Clock className="w-5 h-5" /> },
  { slug: "process-capability",       label: "Process Capability",              desc: "Cp, Cpk, Ppk, Cpm, sigma level and DPMO from summary stats or raw data — AIAG SPC Manual, six sigma benchmarks, one-sided and two-sided specs", icon: <Sigma className="w-5 h-5" />, hot: true },
  { slug: "niosh-lifting-equation",   label: "NIOSH Lifting Equation",          desc: "1994 NIOSH RWL and Lifting Index — all 6 multipliers (HM, VM, DM, AM, FM, CM), OSHA ergonomics compliance, LI > 1.0 = elevated MSK risk", icon: <ShieldCheck className="w-5 h-5" /> },
  { slug: "mtbf-calculator",          label: "MTBF / MTTR / Availability",      desc: "Mean time between failures, repair, system availability, failure rate λ, and exponential mission reliability R(t) — IEEE 762 / IEC 61508", icon: <Activity className="w-5 h-5" /> },
  { slug: "eoq-calculator",           label: "EOQ / Reorder Point",             desc: "Wilson EOQ formula — optimal order quantity, reorder point with lead time, safety stock, annual holding + ordering cost minimization", icon: <Database className="w-5 h-5" /> },
  { slug: "queuing-calculator",       label: "Queuing Theory (M/M/1, M/M/c)",   desc: "Erlang C queuing — Lq, L, Wq, W, server utilization, probability of waiting, Little's Law verification for workstation and service design", icon: <Users className="w-5 h-5" /> },
  { slug: "line-balancing",           label: "Line Balancing",                  desc: "Assembly line efficiency, minimum workstations, idle time per station, and task assignments using Largest Task Rule — inputs: task times + takt", icon: <Layers className="w-5 h-5" /> },
];

const SCADA_TOOLS: ToolDef[] = [
  { slug: "pid-tuning",           label: "PID Tuning Calculator",        desc: "Kp, Ki, Kd from FOPDT process model — Ziegler-Nichols open/closed loop, IMC-PID, and Cohen-Coon tuning methods side by side; parallel ISA form output", icon: <Settings className="w-5 h-5" />, hot: true },
  { slug: "modbus-rtu-timing",    label: "Modbus RTU Timing",            desc: "Baud rate + register count + station count → message time (µs), max polling frequency (Hz), total scan cycle — per Modbus App Protocol §2.5 inter-frame gap rules", icon: <Binary className="w-5 h-5" /> },
  { slug: "rs485-bus-design",     label: "RS-485 Bus Design",            desc: "TIA/EIA-485 termination resistor, max cable length vs. baud rate, 32-node standard UL limit, capacitive load check, propagation delay — Modbus RTU wiring", icon: <Cable className="w-5 h-5" /> },
  { slug: "fiber-link-budget",    label: "Fiber Optic Link Budget",      desc: "Tx power + Rx sensitivity + fiber attenuation + connector/splice losses → dB margin, received power, max distance — SM 9/125 OS2 and MM 50/125 OM3/OM4", icon: <Radio className="w-5 h-5" /> },
  { slug: "poe-budget",           label: "PoE Switch Budget",            desc: "IEEE 802.3af/at/bt Class 1–8 mix → port draw, PSU headroom, over-budget warning — IP cameras, wireless APs, VoIP, I/O gateways at industrial sites", icon: <Zap className="w-5 h-5" /> },
  { slug: "control-loop-response",label: "Control Loop Step Response",   desc: "Second-order closed-loop: rise time (10–90%), peak time, % overshoot, settling time (±2%/±5%) from damping ratio ζ and natural frequency ωn — ISA-5.9", icon: <Activity className="w-5 h-5" /> },
  { slug: "scada-tag-bandwidth",  label: "SCADA Tag Bandwidth",          desc: "OPC-UA, Modbus TCP, DNP3, EtherNet/IP: tag count × update rate × frame overhead → Mbps, link utilization, max tags at 70% — OT network planning", icon: <Wifi className="w-5 h-5" />, onlyFree: true },
  { slug: "industrial-ethernet",  label: "Industrial Ethernet Calc",     desc: "EtherNet/IP (ODVA), PROFINET RT/IRT (IEC 61158), EtherCAT, Modbus TCP, POWERLINK: cycle time, bandwidth utilization, max nodes at requested scan rate", icon: <Network className="w-5 h-5" />, onlyFree: true },
];

const INDUSTRIAL_AUTOMATION_TOOLS: ToolDef[] = [
  { slug: "plc-io-sizing",            label: "PLC I/O Sizing & BOM",        desc: "Rack count, card BOM, and 24 VDC power budget from any ISA-5.4 I/O list — brand-agnostic, configurable spare %, CPU slot accounting, hot-spare option", icon: <Cpu className="w-5 h-5" />, hot: true },
  { slug: "dp-flow-calculator",       label: "DP Flow Calculator",           desc: "Orifice plate differential pressure → volumetric flow with gas compressibility, discharge coefficient Cd correction — ISO 5167-2 liquids and gases", icon: <Droplets className="w-5 h-5" /> },
  { slug: "loop-power-budget",        label: "4-20 mA Loop Budget",          desc: "Max cable distance from PSU voltage and transmitter burden resistance at 20 mA — ISA-5.1; validates HART headroom at 4 mA; includes AWG lookup", icon: <Activity className="w-5 h-5" /> },
  { slug: "rtd-calculator",           label: "RTD Calculator",               desc: "PT100/PT1000 resistance ↔ °C ↔ °F using Callendar–Van Dusen coefficients, 3-wire lead correction, and out-of-range alarm detection", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "thermocouple-calculator",  label: "Thermocouple Calculator",      desc: "mV ↔ °C ↔ °F for IEC 60584 types J, K, T, E, N, R, S, B with cold junction compensation — NIST polynomial coefficients, no lookup table guesswork", icon: <Thermometer className="w-5 h-5" /> },
  { slug: "loop-scaling-calculator",  label: "Loop Scaling Calculator",      desc: "4-20 mA → engineering units with LRV/URV span table and PLC register scaling formula — ISA-5.1; catches zero-suppressed and elevated-zero spans", icon: <Gauge className="w-5 h-5" /> },
];

const INDUSTRIAL_MAINTENANCE_TOOLS: ToolDef[] = [
  { slug: "loop-datasheets",      label: "Loop Datasheets",      desc: "ISA 5.1 instrument loop documentation — tag number, service description, LRV/URV, calibration data, and printable loop sheets for field technicians", icon: <FileText className="w-5 h-5" />, hot: true },
  { slug: "scada-tag-register",   label: "SCADA Tag Register",   desc: "Central instrument tag database — track every I/O point with tag name, service, I/O address, protocol (HART/Modbus/OPC-UA), engineering range, and fault status", icon: <Wifi className="w-5 h-5" />, hot: true },
  { slug: "loop-performance-log", label: "Loop Performance Log", desc: "PID loop performance tracking — log setpoint vs PV, output, IAE error metric, oscillation flag, and technician tuning audit trail for every loop in the plant", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "motor-drive-assets",   label: "Motor & Drive Assets", desc: "Motor and VFD asset register — nameplate data (HP, RPM, FLA, frame), efficiency rating, VFD assignment, next PM date, and real-time operating status", icon: <Settings className="w-5 h-5" />, hot: true },
  { slug: "oee-dashboard",        label: "OEE Dashboard",        desc: "Overall Equipment Effectiveness dashboard — Availability × Performance × Quality, world-class 85% benchmark, six big losses breakdown, and 10-shift trend chart", icon: <BarChart2 className="w-5 h-5" />, hot: true },
];

const CYBERSECURITY_TOOLS: ToolDef[] = [
  { slug: "nist-csf-assessment",    label: "NIST CSF 2.0 Maturity Assessor",  desc: "Score all 22 categories across 6 functions (Govern/Identify/Protect/Detect/Respond/Recover) → Implementation Tier 1–4 → gap heatmap → prioritized remediation. Covers data centers, OT/ICS, nuclear, and AI governance (GV.SC). NIST CSF 2.0 Feb 2024.", icon: <ShieldAlert className="w-5 h-5" />, hot: true },
  { slug: "iec62443-sl-assessor",   label: "IEC 62443 Security Level Assessor", desc: "Zone/conduit Target SL vs Achieved SL across all 7 Foundational Requirements → zone SL (weakest link) → priority gap matrix → remediation index. Nuclear CDAs (10 CFR 73.54), SCADA, DCS, safety systems. IEC 62443-3-3.", icon: <Shield className="w-5 h-5" />, hot: true },
  { slug: "pqc-inventory",          label: "PQC Inventory & Math-Mapping (SCADA/OT)", desc: "Maps every cryptographic algorithm in your OT inventory (RSA, ECDSA, ECDH, AES, SHA, 3DES, MD5) to its mathematical hardness assumption, the quantum attack of record (Shor / Grover), the NIST FIPS 203/204/205 replacement (ML-KEM, ML-DSA, SLH-DSA), and the NSA CNSA 2.0 migration deadline. Computes Harvest-Now-Decrypt-Later (HNDL) risk score per asset. Exports CycloneDX 1.6 CBOM. Inventory held in browser session — nothing uploaded.", icon: <Shield className="w-5 h-5" />, hot: true },
  { slug: "pqc-migration-roadmap",  label: "PQC Migration Roadmap & Wave Planner", desc: "Sequences your OT crypto inventory into 4 migration waves anchored to NSA CNSA 2.0 milestones (2027 prefer / 2030 software exclusive / 2033 hardware exclusive), OMB M-23-02 inventory cadence, NSM-10, and NIST IR 8547 deprecate/disallow dates. Difficulty model per asset class (server vs SIS vs field device). Priority = HNDL ÷ difficulty tier. Imports CycloneDX 1.6 CBOM from /pqc-inventory. Exports audit-ready Markdown + JSON plan with per-wave citations. In-browser only.", icon: <CalendarClock className="w-5 h-5" />, hot: true },
  { slug: "pqc-bandwidth",          label: "PQC Bandwidth & Latency Impact",     desc: "Quantifies the wire-level impact of FIPS 203/204/205 on TLS 1.3, IKEv2, and raw OT protocols. Real per-byte sizes from the standards (no rounding) — ML-KEM-768 ct=1088B, ML-DSA-65 σ=3309B, SLH-DSA-128s σ=7856B. Compares classical vs hybrid (X25519+ML-KEM-768) vs pure-PQC (CNSA 2.0) suites: handshake bytes, IP fragments at given MTU, % link utilization, added round-trip latency. For SCADA, jump-server, and vendor-RMT planners. JSON export. In-browser.", icon: <Activity className="w-5 h-5" />, hot: true },
  { slug: "crypto-agility-scorecard", label: "Crypto-Agility Scorecard",         desc: "Score your organisation's PQC migration readiness across 12 dimensions drawn from NIST IR 8547 IPD §3 (crypto-agility properties), NCCoE NIST SP 1800-38B (Migration to PQC), CISA Quantum-Readiness, and ENISA 2021. Five maturity levels per dimension with concrete observable indicators — no vague 'do you do X?' questions. Structural-risk flags (e.g. 'high overall maturity but no incident-response playbook'). Markdown + JSON evidence-pack export. In-browser.", icon: <Gauge className="w-5 h-5" />, hot: true },
  { slug: "pqc-suite-recommender",  label: "PQC Hybrid Suite Recommender",       desc: "Rank classical, hybrid, and pure-PQC TLS 1.3 / IKEv2 suites against your bandwidth, latency, regulatory regime (CNSA 2.0 / CSfC / FIPS-only / general), and hardware tier (server / RMT jump-host / SCADA-PLC / RTU-serial). Uses canonical FIPS 203/204/205 byte sizes shared with /pqc-bandwidth. Composite score: 30% bandwidth headroom + 20% latency headroom + 20% maturity + 30% PQ category. Hard-failed suites are surfaced (not hidden) with the failing checks named. Cites draft-ietf-tls-hybrid-design, NSA CNSA 2.0, CSfC Components List. In-browser.", icon: <Layers className="w-5 h-5" />, hot: true },
  { slug: "hndl-adversary-cost",    label: "HNDL Adversary Cost Model",          desc: "Quantitative Harvest-Now-Decrypt-Later risk model. Given a captured ciphertext (RSA-2048/3072/4096, ECDH/ECDSA P-256/384/521), computes the adversary's compute cost in USD (qubit-years × $/qubit-year), the earliest crypto-relevant quantum computer year as a lower bound calibrated against publicly announced IBM/Google/QuEra milestones, and the HNDL exposure verdict against your data-confidentiality window. Anchored to Gidney & Ekerå 2021 (Quantum 5) for RSA factoring and Roetteler-Naehrig-Svore-Lauter 2017 (ASIACRYPT) for ECDLP. Every figure cites the source paper and surfaces its assumption stack. In-browser.", icon: <Atom className="w-5 h-5" />, hot: true },
  { slug: "kat-verifier",           label: "FIPS 203/204/205 KAT Verifier",      desc: "Paste a NIST CAVP-style .rsp Known-Answer-Test response file emitted by your ML-KEM (FIPS 203), ML-DSA (FIPS 204), or SLH-DSA (FIPS 205) implementation under test. The verifier checks structural conformance: every mandatory field present, hex well-formed, byte lengths exactly match the spec (ek/dk/ct/ss for KEM; pk/sk/sig for sig), count sequential, and the FIPS 203 §7.1 dk = (dk_PKE ‖ ek ‖ H(ek) ‖ z) embedding invariant. Honest scope: structural only — does NOT run the algorithms. For algorithmic correctness, use NIST ACVP. Browser-only; nothing uploaded.", icon: <FileCheck2 className="w-5 h-5" />, hot: true },
  { slug: "nist-ai-rmf",            label: "NIST AI RMF Governance Scorer",   desc: "Score AI governance across 4 functions (Govern/Map/Measure/Manage) and 26 subcategories. EU AI Act risk class modifier (High/Prohibited penalty). Covers data center AI, nuclear AI, enterprise AI programs. NIST AI RMF 1.0 / ISO 42001 / EO 14110.", icon: <Cpu className="w-5 h-5" />, hot: true },
  { slug: "nuclear-cyber-screener", label: "10 CFR 73.54 CDA Screener",       desc: "7-question NRC CDA determination (safety / security / EP / indirect adverse effect / connectivity) → Security Level 1–4 → required controls matrix → audit-ready citation for Cyber Security Plan. 10 CFR 73.54 / NRC RG 5.71 / NEI 08-09 Rev 6.", icon: <ShieldCheck className="w-5 h-5" />, hot: true },
  { slug: "cvss-calculator",        label: "CVSS v3.1 Score Calculator",       desc: "Full NVD base score — AV, AC, PR, UI, Scope, CIA impact → severity (None/Low/Medium/High/Critical), CVSS vector string for Tenable/Qualys/Rapid7", icon: <Shield className="w-5 h-5" />, hot: true },
  { slug: "password-entropy",       label: "Password Entropy Calculator",      desc: "Shannon entropy in bits, character set analysis, crack time at GPU hash rates (bcrypt, NTLM, MD5, SHA-256) — NIST SP 800-63B compliance check", icon: <ShieldCheck className="w-5 h-5" /> },
  { slug: "nist-800-171",           label: "NIST 800-171 Self-Assessment",     desc: "All 14 control families, 110 requirements, Met/Partial/Not Met status — compliance score, CMMC Level 2 readiness, Sovereign144 / GPCybersecurity integration", icon: <ShieldAlert className="w-5 h-5" /> },
  { slug: "jwt-decoder",            label: "JWT Decoder",                      desc: "Decode header & payload client-side — exp/iat/sub claims, expiry countdown, alg:none detection, missing expiry warning, lifetime check. Token never leaves your browser.", icon: <Code2 className="w-5 h-5" /> },
  { slug: "hash-generator",         label: "Hash Generator",                   desc: "SHA-256, SHA-512, SHA-384, SHA-1 from text or files via Web Crypto API — hex + Base64 output, file integrity compare, FIPS 140-3 compliance note", icon: <Hash className="w-5 h-5" /> },
  { slug: "http-security-headers",  label: "HTTP Security Headers Analyzer",   desc: "Paste response headers → OWASP grade (A–F), CSP analysis, HSTS check, X-Frame-Options, Referrer-Policy, Permissions-Policy — recommended value for every missing header", icon: <Eye className="w-5 h-5" /> },
  { slug: "ip-classifier",          label: "IP Address Classifier",            desc: "Any IPv4 → RFC category (private/loopback/APIPA/CGNAT/multicast/documentation/public), binary+hex, reverse PTR, firewall recommendation — incident response ready", icon: <Network className="w-5 h-5" /> },
  { slug: "port-risk",              label: "Firewall Port Risk Reference",      desc: "26 critical ports with risk level (Critical–Low), exploit history, and block/allow recommendation — RDP, SMB, Redis, MongoDB, Docker API, Elasticsearch. NIST 800-171 mapped.", icon: <Layers className="w-5 h-5" /> },
  { slug: "nerc-cip-classifier",    label: "NERC CIP-002 BES Cyber Classifier", desc: "CIP-002-5.1a Attachment 1 questionnaire: 6 High Impact + 6 Medium Impact criteria → High/Medium/Low classification → required CIP-003 through CIP-014 standards matrix → audit-ready citation. Nuclear BES cross-reference: 10 CFR 73.54 / NRC RG 5.71 dual-authority alert.", icon: <ShieldCheck className="w-5 h-5" />, hot: true },
];

const CARPENTER_TOOLS: ToolDef[] = [
  { slug: "carpenter-stair-calculator",   label: "Stair Calculator",              desc: "Riser count, riser height, tread depth, stringer length, plumb and seat cut angles — IRC 2021 7¾\" / 10\" code check, Blondel's comfort formula, step layout table", icon: <TrendingUp className="w-5 h-5" />, hot: true },
  { slug: "carpenter-rafter-calculator",  label: "Rafter Calculator",             desc: "Common, hip, valley, and jack rafter lengths from pitch and span — unit-length method (√(rise² + 12²)), ridge deduction, overhang, plumb cut and seat cut angles", icon: <Crosshair className="w-5 h-5" />, hot: true },
  { slug: "carpenter-crown-molding",      label: "Crown Molding Angles",          desc: "Compound miter and bevel angles for any corner angle and spring angle — flat-on-table and nested saw methods. 38°/45°/52° spring. Quick-reference matrix for 90°/120°/135° corners", icon: <Ruler className="w-5 h-5" />, hot: true },
  { slug: "carpenter-board-feet",         label: "Board Feet Calculator",         desc: "Board foot estimator: BF per piece, total BF, waste factor, cost estimate — nominal-to-actual size chart for 15 common sizes, 80-lb bag count for concrete", icon: <Layers className="w-5 h-5" />, hot: true },
  { slug: "carpenter-post-footing",       label: "Post Footing Calculator",       desc: "Deck and structural post footing: tributary area, total load (dead + live × safety factor), required footing area, round tube form size, frost depth, concrete volume in bags", icon: <Building2 className="w-5 h-5" />, hot: true },
  { slug: "carpenter-joist-boring",       label: "Joist Notching & Boring",       desc: "Carpentry × Pipefitters. Max hole diameter (1/3 joist depth), notch limits by zone, pipe clearance check — IRC 2021 §R502.8. Bored hole and notch rules for running pipes through wood floor framing.", icon: <Ruler className="w-5 h-5" />, hot: true },
  { slug: "carpenter-fastener-torque",    label: "Structural Fastener Torque",    desc: "Carpentry × Machine Shop. Lag screw withdrawal capacity (NDS 2018 Eq. 11.2-1): W = 1,800 × G^(3/2) × D^(3/4). Pre-drill sizing by species G. Structural bolt torque (AISC/RCSC A325/A490).", icon: <Wrench className="w-5 h-5" />, hot: true },
  { slug: "carpenter-paint-calculator",   label: "Paint & Primer Calculator",     desc: "Gallons of construction-grade paint or Kilz primer from room measurements. Wall/ceiling area, deduct doors/windows, number of coats, waste factor — Kilz Original/Premium/2/Max, Zinsser BIN, 13 products with coverage rates.", icon: <Layers className="w-5 h-5" />, hot: true },
  { slug: "construction-feasibility",     label: "Construction Feasibility Estimator", desc: "C-suite initial design tool — project type (11 categories), area, quality tier, location factor → budget range low/mid/high, cost/SF, contingency, soft costs, financing carry, construction schedule, and phase milestone plan. RSMeans-based. Board-ready.", icon: <Building2 className="w-5 h-5" />, hot: true },
  { slug: "wall-framing-calculator",     label: "Wall Framing Calculator",        desc: "Stud count at 16\" or 24\" OC, double top plate, single bottom plate, header sizes per IRC 2021 Table R602.7, cripple studs above and below openings, corner and T-intersection extras — total LF and board feet", icon: <Ruler className="w-5 h-5" />, hot: true },
];

const PIPEFITTER_TOOLS: ToolDef[] = [
  { slug: "pipefitter-rolling-offset",  label: "Rolling Offset Calculator",    desc: "True offset from rise and spread, then travel and run for 22½°, 30°, 45°, and 60° fittings — the most searched pipefitter field calculation. All-fitting comparison table.", icon: <Crosshair className="w-5 h-5" />, hot: true },
  { slug: "pipefitter-pipe-slope",      label: "Pipe Slope / Grade",           desc: "Drainage slope calculator: slope in/ft, grade %, slope ratio, total drop over any run length — IPC 2021 §708.1 minimum slope code check, Manning's half-full velocity for self-cleaning verification.", icon: <TrendingDown className="w-5 h-5" />, hot: true },
  { slug: "pipefitter-fitting-makeup",  label: "Fitting Makeup & Spool Length",desc: "NPT thread engagement (makeup) per ASME B1.20.1 for 14 pipe sizes — center-to-face dimensions for 90° elbows, 45° elbows, and tees. Cut pipe length from C-to-C measurements. Multi-leg spool calculator.", icon: <Ruler className="w-5 h-5" />, hot: true },
  { slug: "pipefitter-pipe-sizing",     label: "Water Supply Pipe Sizing",     desc: "Hunter's method: count fixtures → total WSFUs → design GPM from Hunter's curve — then Hazen-Williams velocity and head loss for every copper Type L size. Recommends smallest pipe that stays within velocity and head loss limits.", icon: <Gauge className="w-5 h-5" />, hot: true },
  { slug: "pipefitter-pipe-offset",     label: "Pipe Offset Calculator",       desc: "Standard single-plane offset and rolling offset: travel and run (advance) for any fitting angle. All-angle comparison table. Switch between standard and rolling mode — combines with Rolling Offset for complete field layout.", icon: <ArrowRightLeft className="w-5 h-5" />, hot: true },
  { slug: "pipefitter-drain-roughin",   label: "Drain Rough-In Dimensions",   desc: "Pipefitters × Carpentry. Standard plumbing rough-in heights for toilet (12\" wall), lavatory, kitchen sink, bathtub, shower, washer standpipe, and utility sink. Trap arm limits per IPC 2021 Table 906.1.", icon: <Ruler className="w-5 h-5" />, hot: true },
  { slug: "pipefitter-hanger-spacing",  label: "Pipe Hanger & Support Spacing",desc: "Max hanger spacing by pipe material — copper, galvanized steel, PVC-DWV, CPVC, PEX, cast iron, black iron, SS, CS. IPC 2021 Table 308.5 / MSS SP-58 hanger types / structural attachment guide (wood, steel, concrete).", icon: <Layers className="w-5 h-5" />, hot: true },
  { slug: "pipe-expansion-loop",        label: "Pipe Expansion Loop Sizing",     desc: "ASME B31.1/B31.3 guided cantilever method — thermal growth ΔL, required loop leg length for L-loop, U-loop, Z-loop · 7 pipe materials · 19 NPS sizes · custom allowable stress override", icon: <Sigma className="w-5 h-5" />, hot: true },
];

const MACHINE_SHOP_TOOLS: ToolDef[] = [
  { slug: "machinist-tap-drill",       label: "Tap & Drill Master",           desc: "Complete UNC/UNF/Metric tap drill chart — 75% and 50% thread engagement, number/letter drill decimal equivalents, fraction↔decimal↔mm converter. The definitive at-the-vise reference.", icon: <Grid3x3 className="w-5 h-5" />, hot: true },
  { slug: "machinist-feeds-speeds",    label: "Feeds & Speeds Calculator",    desc: "24 materials × HSS and carbide — SFM tables, RPM, feed rate, chip load with visual gauge output. Operations: end mill, slot, face mill, drill, ream, tap, OD turning, boring.", icon: <Gauge className="w-5 h-5" />, hot: true },
  { slug: "machinist-taper-calculator",label: "Taper Reference & Calculator", desc: "Morse MT0–MT6, CAT/BT 30/40/50, HSK, R8, 5C, Jacobs, Brown & Sharpe — TPI, TPF, included angle, and dimensions for every standard. Custom taper angle calculator + ball/pin gauge offset for CMM.", icon: <Crosshair className="w-5 h-5" />, hot: true },
  { slug: "machinist-gcode-translator",label: "Plain English → G-Code",       desc: "Describe your cut in plain English and get G-code, step-by-step conversational setup instructions, and Mazatrol-style output for Mazak milling centers. Drilling, tapping, milling, turning, reaming.", icon: <Code2 className="w-5 h-5" />, hot: true },
  { slug: "machinist-knurling",        label: "Knurling Tracker Calculator",  desc: "Eliminate the drunken knurl. Find the exact workpiece diameter where your knurl pitch tracks cleanly — (n × pitch) / π for integer n. 6 pitch standards, visual groove preview, clean-tracking table.", icon: <RefreshCcw className="w-5 h-5" />, hot: true },
  { slug: "machinist-alara",           label: "ALARA Machining Risk Calculator", desc: "Machine Shop meets Nuclear D&D. External dose (gamma), airborne DAC-hours, and TEDE estimate for machining radioactively contaminated components. 9 radionuclides, 7 operations, 5 control levels — 10 CFR 20 compliant.", icon: <Atom className="w-5 h-5" />, hot: true },
  { slug: "machinist-gcode-scanner",   label: "G-Code Security Scanner",         desc: "Machine Shop meets Cybersecurity. Paste or upload a CNC program and scan for integrity issues before it reaches the machine — out-of-bounds moves, spindle-off feed commands, F0 crashes, G92 coordinate hijacks, anomalous M-codes, and suspicious embedded content. Runs 100% in-browser.", icon: <Shield className="w-5 h-5" />, hot: true },
  { slug: "machinist-spindle-power",   label: "Spindle Power & VFD Sizing",       desc: "Machine Shop meets AutoSpec. Enter machining parameters (material, operation, SFM, DOC, WOC, feed) and get net cutting power (HP/kW), MRR, spindle torque, VFD output frequency, motor adequacy, and parameter-setting guidance — the two sides of the same physics.", icon: <Zap className="w-5 h-5" />, hot: true },
  { slug: "machinist-engine-builder",  label: "Moto Engine Builder",              desc: "Machine Shop meets Motorsport. Compression ratio from bore, stroke, head cc, deck height, gasket volume, and piston dome — the exact same numbers you set on the lathe and mill. 2-stroke port timing from measured port heights (exact geometric model). Gearing, top speed, and chain link calculator.", icon: <Wrench className="w-5 h-5" />, hot: true },
  { slug: "machinist-wood-lathe",      label: "Wood Lathe Speed Calculator",      desc: "Machine Shop × Carpentry. Safe RPM by workpiece diameter — AAW speed chart for roughing/shaping/finishing. Wood type adjustments (green, burl, figured). Faceplate/bowl vs between-centers. SFPM output. Safe max (6,000/D rule).", icon: <Gauge className="w-5 h-5" />, hot: true },
  { slug: "machinist-router-wood",     label: "CNC Router — Wood & Composites",   desc: "Machine Shop × Carpentry. Chip load, feed rate (IPM), plunge rate, and depth of cut for MDF, plywood, hardwood, softwood, melamine, acrylic, foam, and HDU. O-flute, compression, and straight bits. Based on Onsrud/Whiteside data.", icon: <Settings className="w-5 h-5" />, hot: true },
  { slug: "machinist-pipe-threading",  label: "Lathe Pipe Threading (NPT)",       desc: "Machine Shop × Pipefitters. Thread depth, pass schedule, taper setup (3/4\"/ft), recommended RPM, compound rest at 29° — all 12 NPT sizes from 1/8\" to 4\". ASME B1.20.1. Material-specific speed and cutting fluid guidance.", icon: <Wrench className="w-5 h-5" />, hot: true },
  { slug: "machinist-thread-repair",   label: "Thread Repair / Helicoil Insert",  desc: "Machine Shop × Pipefitters. Helicoil STI tap drill, insert length (1D–3D), and product selection (Helicoil vs TimeSert vs E-Z Lok) for stripped threads in aluminum, cast iron, steel, and wood. UNC, UNF, and metric.", icon: <Wrench className="w-5 h-5" />, hot: true },
];

const HVAC_TOOLS: ToolDef[] = [
  { slug: "hvac-duct-sizing",           label: "Duct Sizing — Equal Friction",  desc: "Round duct diameter, velocity, and rectangular equivalents from CFM and friction rate — ASHRAE Fundamentals equal friction method. Standard duct sizes, aspect ratio check, SMACNA velocity guidelines.", icon: <Gauge className="w-5 h-5" />, hot: true },
  { slug: "hvac-bend-allowance",        label: "Sheet Metal Bend Allowance",    desc: "Bend allowance, bend deduction, and flat pattern length for sheet metal HVAC duct fabrication. K-factor by material (galvanized steel, stainless, aluminum, copper). Gauge thickness tables. SMACNA.", icon: <Ruler className="w-5 h-5" />, hot: true },
  { slug: "hvac-cfm-calculator",        label: "CFM & Air Changes per Hour",    desc: "ACH ↔ CFM conversion, room type ACH targets by application type (ASHRAE 62.1/62.2/170), and ASHRAE 62.2-2022 whole-house mechanical ventilation sizing equation: Q = 0.01×Afloor + 7.5×(Nbr+1).", icon: <Wind className="w-5 h-5" />, hot: true },
  { slug: "hvac-duct-pressure-drop",    label: "Duct Static Pressure Loss",     desc: "Friction loss for straight duct runs plus SMACNA fitting equivalent lengths — 90° elbows, tees, register boots, flexible connectors, dampers. Total static pressure budget. ACCA Manual D method.", icon: <TrendingDown className="w-5 h-5" />, hot: true },
  { slug: "hvac-refrigerant-saturation",label: "Refrigerant Saturation Chart",  desc: "Saturation temperature-pressure lookup and superheat/subcooling calculator for R-410A, R-22, R-32, R-134a, and R-454B (Puron Advance). Field diagnostics tool for HVAC technicians. EPA 608 compliance reference.", icon: <Thermometer className="w-5 h-5" />, hot: true },
  { slug: "hvac-cooling-load",          label: "HVAC Cooling Load Calculator",  desc: "Simplified Manual J / ACCA methodology — sensible and latent cooling load from envelope (U-value), solar gain, occupants, lighting, equipment, and infiltration. Total BTU/hr, tons, SHR, and recommended unit size with 15% margin.", icon: <Thermometer className="w-5 h-5" />, hot: true },
];

const BIOMED_TOOLS: ToolDef[] = [
  { slug: "iso-14971-risk-matrix",  label: "ISO 14971 Risk Matrix",          desc: "Medical device risk acceptability matrix — severity × probability → broadly acceptable / ALARP / intolerable region with risk control guidance per ISO 14971:2019 §5.5 and Annex C", icon: <ShieldAlert className="w-5 h-5" />, hot: true },
  { slug: "iso-14644-cleanroom",    label: "ISO 14644-1 Cleanroom Class",    desc: "Particle concentration limits for ISO Class 1–9 cleanrooms with FED-STD-209E and EU GMP Annex 1 grade equivalents — plus minimum sample location count per Annex A.4.2", icon: <Wind className="w-5 h-5" /> },
  { slug: "fda-pathway-selector",   label: "FDA Submission Pathway",         desc: "510(k), De Novo, PMA, or Class I Exempt routing based on device class, predicate availability, and life-supporting use — with FY 2025 user fees and FDA review timelines per 21 CFR 807/814/860", icon: <FileText className="w-5 h-5" />, hot: true },
  { slug: "cfr-part-11-assessor",   label: "21 CFR Part 11 Self-Assessment", desc: "16-control compliance checklist for FDA-regulated electronic records and signatures — Met / Partial / Not Met / N/A scoring with inspection-readiness verdict per Part 11 Final Rule and 2003 Scope & Application Guidance", icon: <CheckCircle2 className="w-5 h-5" /> },
  { slug: "iso-10993-biocompat",    label: "ISO 10993-1 Biocompat Matrix",   desc: "Required biological evaluation endpoints as a function of body contact category (skin/mucosal/breached/blood/implant) and contact duration (limited / prolonged / long-term) per ISO 10993-1:2018 Annex A Table A.1", icon: <FlaskConical className="w-5 h-5" /> },
];

const INNOVATION_FORGE_TOOLS: ToolDef[] = [
  { slug: "idea-engineering",    label: "Idea Engineering",      desc: "Two-part forge tool: structure any raw engineering idea into a scoping brief (Canvas), then map your engineering mindset to one of 5 innovation archetypes (DNA Profiler) — AES-256-GCM encrypted, device-local, zero PII transmitted", icon: <Rocket className="w-5 h-5" />, hot: true },
  { slug: "meta-prompt-builder", label: "Meta-Prompt Builder",   desc: "Describe your idea → fully structured AI meta-prompt: stack, database, agent orchestra (12 roles), compliance, deploy targets — Claude Code / GPT-4 / Agent Orchestra ready", icon: <Rocket className="w-5 h-5" />, hot: true },
  { slug: "tech-stack-advisor",  label: "Tech Stack Advisor",    desc: "8 questions → ranked stack recommendation with trade-off analysis — Next.js, FastAPI, Go, Flutter, React Native, Django — deploy targets and reasoning included", icon: <Code2 className="w-5 h-5" />, hot: true },
];

const URANIUM_CONVERSION_TOOLS: ToolDef[] = [
  { slug: "uf4-metallothermic-reduction", label: "UF₄ Metallothermic Reduction", desc: "Green salt → uranium metal · UF₄ + 2 Mg → U + 2 MgF₂ (Ca alt) · stoichiometric reductant & slag mass · derby yield · reaction enthalpy from ΔH°f · first-order adiabatic temp vs 1132 °C U melting point · enrichment-aware subcritical note", icon: <Flame className="w-5 h-5" />, hot: true, onlyFree: true },
  { slug: "duf6-deconversion-mass-balance", label: "DUF₆ Deconversion Mass Balance", desc: "Depleted UF₆ → UF₄ / UO₂ / U₃O₈ + anhydrous HF byproduct · fluorine-conservation mass balance (UF₄ route 2 F → ~114 kg HF/t · oxide routes 6 F → ~341 kg HF/t) · uranium content · reagent demand", icon: <FlaskConical className="w-5 h-5" />, onlyFree: true },
  { slug: "hf-byproduct-hazard-screen", label: "HF Byproduct Hazard Screen", desc: "Anhydrous HF release → idealized airborne ppm vs OSHA 3 ppm PEL · NIOSH 6 ppm ceiling · 30 ppm IDLH · storage/material compatibility · acute-toxicity context", icon: <Droplets className="w-5 h-5" />, onlyFree: true },
  { slug: "du-metal-properties", label: "DU Metal Properties — Shielding & Pyrophoricity", desc: "Depleted uranium 19.05 g/cm³ mass↔volume & slab thickness · density vs lead/tungsten/steel · U-238/U-235 specific activity · pyrophoricity handling screen per DOE-HDBK-1081", icon: <Shield className="w-5 h-5" />, onlyFree: true },
];

export const CATEGORY_META = [
  {
    key: "nuclear",
    label: "Nuclear Decommissioning",
    color: "text-primary",
    bg: "bg-primary/10",
    border: "border-primary/20 hover:border-primary/50",
    glow: "from-primary/10 to-transparent",
    badge: "bg-primary/10 text-primary border-primary/20",
    icon: <Radiation className="w-6 h-6" />,
    headline: "DCGL · MARSSIM · ALARA · FSS · Air Sampling · NuDat Live",
    desc: "52 free tools covering the full nuclear decommissioning and fuel-cycle lifecycle — DCGL clearance, WRS/Sign Test, ALARA dose, MDA/MDC, DAC/DAC-Hours, Sum of Fractions, waste classification, shielding, smear analysis, scan planning, dose rate & stay time, point & line source geometry, groundwater dose modeling, decay storage, decom cost estimate (with Guardian QS bridge), 50.59 screener, NFPA 72 detector spacing, confined space classification, live NuDat nuclide data, HP air sample reporting, and uranium conversion & fuel-cycle thermochemistry (UF₄ metallothermic reduction, DUF₆ deconversion, HF hazard screen, DU metal properties).",
    tools: [...NUCLEAR_TOOLS, ...URANIUM_CONVERSION_TOOLS],
  },
  {
    key: "datacenter",
    label: "Data Center Infrastructure",
    color: "text-secondary",
    bg: "bg-secondary/10",
    border: "border-secondary/20 hover:border-secondary/50",
    glow: "from-secondary/10 to-transparent",
    badge: "bg-secondary/10 text-secondary border-secondary/20",
    icon: <Server className="w-6 h-6" />,
    headline: "Grid · BESS · DLC · On-Site Gen · Wellhead Gas · PUE · Cooling · UPS · TCO · Load Bank · ITIC/CBEMA · N+1/2N · MTBF",
    desc: "32 tools covering the full data center design and commissioning lifecycle — grid feasibility, BESS sizing, direct liquid cooling, on-site generation, wellhead gas-to-power, containerized DC power balance, gas generator fleet topology, water consumption & TX rights, WBGT heat stress, chilled water, cooling tower, economizer analysis, PUE, cooling load, UPS runtime, generator sizing, rack capacity, 5-year TCO, Tier classifier, NFPA 110 load bank, ITIC/CBEMA UPS transfer, commissioning load step planning, N/N+1/2N redundancy sizing, and MTBF/MTTR system availability.",
    tools: DATACENTER_TOOLS,
  },
  {
    key: "project-controls",
    label: "EVM & Project Controls",
    color: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/20 hover:border-blue-500/50",
    glow: "from-blue-500/10 to-transparent",
    badge: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    icon: <TrendingUp className="w-6 h-6" />,
    headline: "EVM Dashboard · Unit Rate · TCPI · EAC · Float · Baseline Compare · S-Curve · Report Builder · Workspace",
    desc: "13 tools for project controls professionals — multi-WP EVM Dashboard with CPR report, unit rate & field productivity, full EVM suite (SPI, CPI, EAC, TCPI), schedule float burn rate, crashing vs fast-tracking analysis, baseline comparison (CSV/XER/XLSX/PDF), S-curve generation, labor burden rates, multi-discipline calculation report builder, and project calculation workspace.",
    tools: PROJECT_CONTROLS_TOOLS,
  },
  {
    key: "ogp",
    label: "Oil, Gas, Process & Pipefitting",
    color: "text-amber-400",
    bg: "bg-amber-500/10",
    border: "border-amber-500/20 hover:border-amber-500/50",
    glow: "from-amber-500/10 to-transparent",
    badge: "bg-amber-500/10 text-amber-400 border-amber-500/20",
    icon: <Waves className="w-6 h-6" />,
    headline: "HAZOP · Bow-Tie · API 754 · Pressure Drop · Pump BHP · PSV · H₂S · Rolling Offset · Pipe Slope · Fitting Makeup",
    desc: "21 process & pipefitting tools. Process safety: HAZOP deviation worksheet, bow-tie risk analyzer, and API 754 incident classifier. O&G: Darcy-Weisbach pressure drop, pump BHP/motor sizing, gas compressor power, ASME B31.3 pipe wall thickness, steam pipe sizing, DP flow, H₂S safety zones, API 520 PSV sizing, API gravity, and gas Z-factor. Pipefitting: rolling offset, pipe slope & grade, fitting makeup & spool length, water supply sizing (Hunter's method), pipe offset, drain rough-in dimensions, pipe hanger spacing, and thermal expansion loop sizing.",
    tools: [...OGP_TOOLS, ...PIPEFITTER_TOOLS],
  },
  {
    key: "civil",
    label: "Civil & Electrical Engineers",
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20 hover:border-emerald-500/50",
    glow: "from-emerald-500/10 to-transparent",
    badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    icon: <Building2 className="w-6 h-6" />,
    headline: "Concrete · Beam · Foundation · Seismic · Arc Flash · Duct Sizing · Stair & Rafter · Construction Feasibility · NEC Wire",
    desc: "48 tools spanning civil, structural, HVAC, electrical, and construction engineering — ACI 211.1 concrete mix, beam deflection, Terzaghi soil bearing, Rankine retaining wall, AISC 360-22 column buckling, earthwork cut/fill, Manning's flow, Hazen-Williams pipe sizing, live USGS seismic hazard, NOAA IDF stormwater, ASHRAE duct sizing (equal friction), sheet metal bend allowance, CFM & ACH, duct static pressure loss, refrigerant saturation chart, Manual J cooling load, IEEE 1584-2018 arc flash, IEEE 80 grounding, motor starting analysis, NEC wire sizing, motor circuit (NEC 430), transformer sizing (NEC 450), power factor correction, voltage drop, conduit fill, panel schedule, loop signal calculations. Construction & carpentry: IRC 2021 stair riser/tread layout, rafter and hip/valley lengths, crown molding compound miter angles, board feet & lumber estimator, deck post footing (concrete bag count), wall framing stud & plate count, joist notching/boring limits, lag screw withdrawal capacity, paint & primer gallons, and C-suite construction feasibility estimator (RSMeans budget range, schedule, and phase plan).",
    tools: [...CIVIL_TOOLS, ...HVAC_TOOLS, ...ELECTRICAL_TOOLS, ...CARPENTER_TOOLS],
  },
  {
    key: "mechanical",
    label: "Mechanical & Industrial Engineering",
    color: "text-orange-400",
    bg: "bg-orange-500/10",
    border: "border-orange-500/20 hover:border-orange-500/50",
    glow: "from-orange-500/10 to-transparent",
    badge: "bg-orange-500/10 text-orange-400 border-orange-500/20",
    icon: <Settings className="w-6 h-6" />,
    headline: "Gears · Bearings · Hydraulics · OEE · Takt Time · PID Tuning · SCADA · VFD · Feeds & Speeds · G-Code",
    desc: "51 tools spanning the full mechanical and industrial engineering spectrum. Mechanical (11): gear & belt drives, L10 bearing life, shaft torsion & key sizing, limits & fits (ASME B4.1), hydraulic cylinder, spring design, thermal expansion, LMTD heat exchanger, bolt torque, ASME VIII pressure vessel, psychrometrics. Machine shop (13): tap/drill, feeds & speeds, taper reference, G-code translator, knurling, ALARA machining risk, G-code security scanner, spindle power & VFD sizing, moto engine builder, wood lathe RPM, CNC router wood/composites, lathe NPT pipe threading, thread repair/Helicoil insert. Industrial engineering (8): OEE, takt time, Cp/Cpk, NIOSH lifting, MTBF/MTTR, EOQ, queuing theory, line balancing. Maintenance & controls (13): ISA 5.1 loop docs, SCADA tag register, loop performance log, motor & drive assets, OEE dashboard, PID tuning, Modbus RTU, RS-485 bus design, fiber link budget, PoE switch budget, control loop step response, SCADA tag bandwidth, industrial Ethernet. Automation (6): PLC I/O sizing & BOM, DP flow, 4-20 mA loop budget, RTD, thermocouple, loop scaling. See the AutoSpec card below for 26 dedicated drive, servo, SIL/LOPA, and process safety calculators.",
    tools: [...MECH_TOOLS, ...MACHINE_SHOP_TOOLS, ...INDUSTRIAL_ENGINEERING_TOOLS, ...INDUSTRIAL_MAINTENANCE_TOOLS, ...SCADA_TOOLS, ...INDUSTRIAL_AUTOMATION_TOOLS],
  },
  {
    key: "computer",
    label: "Computer & Software",
    color: "text-violet-400",
    bg: "bg-violet-500/10",
    border: "border-violet-500/20 hover:border-violet-500/50",
    glow: "from-violet-500/10 to-transparent",
    badge: "bg-violet-500/10 text-violet-400 border-violet-500/20",
    icon: <Network className="w-6 h-6" />,
    headline: "Subnets · VLSM · PCB Trace · RAID · SLA · Cron · K8s · DORA · SemVer · Jenkins",
    desc: "28 tools spanning hardware and software. Electronics: resistor color code, RC time constant, op-amp gain, voltage divider, 555 timer, RLC resonance, PCB trace width. Networking: IP subnet/CIDR, VLSM, TCP throughput, Wi-Fi path loss, VoIP bandwidth, PPS sizing, RAID, base converter, data transfer time. DevOps: SLA uptime, cron builder, K8s resource planner, load test, API retry/backoff, sprint velocity, DORA metrics, SemVer, CI/CD critical path, Jenkins capacity, Git command builder, Jenkinsfile generator.",
    tools: [...COMP_TOOLS, ...SOFTWARE_TOOLS],
  },
  {
    key: "cybersecurity",
    label: "Cybersecurity Engineering",
    color: "text-emerald-400",
    bg: "bg-emerald-500/10",
    border: "border-emerald-500/20 hover:border-emerald-500/50",
    glow: "from-emerald-500/10 to-transparent",
    badge: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    icon: <Shield className="w-6 h-6" />,
    headline: "CVSS v3.1 · Password Entropy · JWT · Hash · HTTP Headers · IP Classifier · Port Risk · NIST 800-171",
    desc: "Engineering-grade cybersecurity calculators from the GPCybersecurity.com ecosystem — Sovereign144 math verified. CVSS v3.1 base score with NVD vector string (AV, AC, PR, UI, Scope, CIA), password entropy & GPU crack time (bcrypt/NTLM/SHA-256), and NIST SP 800-171 self-assessment across all 14 control families and 110 requirements. CMMC Level 2 readiness. Bridging Security Onion, Kali Purple, and BlackArch for red/blue/purple teams — mapped to NIST 800-53, 800-171, and 800-172.",
    tools: CYBERSECURITY_TOOLS,
  },
  {
    key: "biomed",
    label: "Biomedical Engineering",
    color: "text-cyan-400",
    bg: "bg-cyan-500/10",
    border: "border-cyan-500/20 hover:border-cyan-500/50",
    glow: "from-cyan-500/10 to-transparent",
    badge: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20",
    icon: <FlaskConical className="w-6 h-6" />,
    headline: "ISO 14971 · ISO 14644 · FDA Pathway · 21 CFR Part 11 · ISO 10993",
    desc: "Five engineering-grade biomedical tools for medical device development and FDA submissions. ISO 14971:2019 risk matrix with 5×5 severity × probability acceptability regions and ALARP guidance. ISO 14644-1:2015 cleanroom class lookup with full ISO 1–9 particle limits, FED-STD-209E and EU GMP Annex 1 grade equivalents, and Annex A.4.2 minimum sample location count. FDA submission pathway selector covering 510(k), De Novo, PMA, and Class I Exempt routes per 21 CFR 807/814/860 with FY 2025 user fees. 21 CFR Part 11 self-assessment across 16 controls (validation, audit trail, access, e-signature, system documentation) with weighted Met/Partial/Not Met scoring and inspection-readiness verdict. ISO 10993-1:2018 biocompatibility test matrix with required endpoints (cytotoxicity, sensitization, hemocompatibility, implantation, etc.) by device contact category × contact duration per Annex A Table A.1.",
    tools: BIOMED_TOOLS,
  },
  {
    key: "innovation-forge",
    label: "Innovation Forge",
    color: "text-indigo-400",
    bg: "bg-indigo-500/10",
    border: "border-indigo-500/20 hover:border-indigo-500/50",
    glow: "from-indigo-500/10 to-transparent",
    badge: "bg-indigo-500/10 text-indigo-400 border-indigo-500/20",
    icon: <Rocket className="w-6 h-6" />,
    headline: "Idea Engineering · DNA Profiler · Meta-Prompt Builder · Tech Stack Advisor",
    desc: "Where engineering ideas get structured, profiled, and forged into reality. Start with the Idea Engineering Canvas — transform a raw problem into a scoping brief your team can action. Then run the DNA Profiler — 8 engineering signal questions map your mindset to one of 5 innovation archetypes with a curated tool stack and 90-day challenge. All data AES-256-GCM encrypted on your device. Zero PII transmitted. Every event audit-logged without content. The Meta-Prompt Builder and Tech Stack Advisor complete the forge for software-side builds.",
    tools: INNOVATION_FORGE_TOOLS,
  },
];

type Problem = {
  num: string;
  tag: string;
  category: "Nuclear" | "Electrical" | "Cybersecurity" | "Data Center" | "PM & Controls" | "Mechanical" | "Civil & Structural" | "Software";
  color: string;
  tagColor: string;
  search: string;
  problem: string;
  solution: string;
  slug: string;
  cta: string;
  isExternal?: boolean;
};

const PROBLEMS: Problem[] = [
  {
    num: "01", tag: "Arc Flash", category: "Electrical",
    color: "border-l-orange-500", tagColor: "text-orange-400",
    search: "\"arc flash calculator NFPA 70E incident energy PPE category\"",
    problem: "Arc flash PPE selection — no free NFPA 70E calculator existed for small shops",
    solution: "Selecting the wrong PPE for an arc flash boundary is a life-safety failure. NFPA 70E incident energy needs bolted fault current, working distance, and arcing time. Kojie's Arc Flash Calculator returns incident energy in cal/cm², PPE category, AFB in feet, and NEC compliance verdict — free, no login.",
    slug: "arc-flash-calculator", cta: "Open Arc Flash Calculator",
  },
  {
    num: "02", tag: "Fault Current", category: "Electrical",
    color: "border-l-red-400", tagColor: "text-red-400",
    search: "\"available fault current calculator NEC 110.9 transformer secondary\"",
    problem: "NEC 110.9 fault withstand rating — short-circuit kA without specialized software",
    solution: "Every breaker, switch, and bus must be rated for the available fault current at its location. Takes transformer kVA, %Z, and secondary voltage — outputs Isc at the secondary and at any downstream panel after cable impedance, 3-phase and single-phase.",
    slug: "fault-current-calculator", cta: "Open Fault Current Calculator",
  },
  {
    num: "03", tag: "DCGL / FSS", category: "Nuclear",
    color: "border-l-primary", tagColor: "text-primary",
    search: "\"DCGL calculator C-14 H-3 nuclear decommissioning MARSSIM\"",
    problem: "DCGL for C-14 and H-3 — no free public calculator aligned to NUREG-1757 / 10 CFR 20.1402",
    solution: "Lab decommissioning almost always involves C-14 and H-3. DCGL_W (TEDE) needs dose conversion factors, pathway fractions, and area factors from NUREG-1757 Vol. 2. Handles multiple isotopes, TEDE and MEI scenarios, and produces measured/DCGL_W ratio for MARSSIM WRS.",
    slug: "dcgl-calculator", cta: "Open DCGL Calculator",
  },
  {
    num: "04", tag: "EVM", category: "PM & Controls",
    color: "border-l-blue-400", tagColor: "text-blue-400",
    search: "\"EVM calculator SPI CPI EAC earned value management online free\"",
    problem: "EVM metrics on the spot — SPI, CPI, EAC without opening a PM platform",
    solution: "Takes BAC, PV, EV, and AC — returns all six ANSI/EIA-748 performance metrics with color-coded RAG health and a one-click bridge to the S-Curve Generator.",
    slug: "evm-calculator", cta: "Open EVM Calculator",
  },
  {
    num: "05", tag: "Wire Sizing", category: "Electrical",
    color: "border-l-yellow-400", tagColor: "text-yellow-400",
    search: "\"wire sizing calculator NEC 310 ampacity table free AWG kcmil\"",
    problem: "NEC 310 wire sizing with derating — temperature correction + conduit fill in one step",
    solution: "Applies NEC 310.15(B)(16) ampacity tables, ambient derating above 30°C, and >3 CCC conduit-fill derating simultaneously. Flags NEC compliance.",
    slug: "wire-sizing-calculator", cta: "Open Wire Sizing Calculator",
  },
  {
    num: "06", tag: "PUE / Cooling", category: "Data Center",
    color: "border-l-secondary", tagColor: "text-secondary",
    search: "\"PUE calculator data center power usage effectiveness cooling load BTU\"",
    problem: "Data center PUE and cooling load — quick sizing without ASHRAE-level simulation",
    solution: "Handles IT load, cooling overhead, lighting, and UPS losses — produces PUE, annual kWh cost at a given utility rate, and tons of cooling required with a 15% safety margin.",
    slug: "pue-calculator", cta: "Open PUE Calculator",
  },
  {
    num: "07", tag: "MARSSIM FSS", category: "Nuclear",
    color: "border-l-cyan-400", tagColor: "text-cyan-400",
    search: "\"FSS report template NRC format NUREG-1575 final status survey\"",
    problem: "FSS report template — NUREG-1575 Appendix H format that passes NRC review",
    solution: "An NRC RAI on an FSS report halts license termination 6–18 months at $50–200k in staff time. The 11 most common RAI triggers are checkable before submission. Compliance review runs every check against NUREG-1575 criteria automatically.",
    slug: "/blog/nrc-fss-report-rai-prevention", cta: "Read the RAI Prevention Guide", isExternal: true,
  },
  {
    num: "08", tag: "ALARA / 10 CFR 20", category: "Nuclear",
    color: "border-l-yellow-600", tagColor: "text-yellow-500",
    search: "\"ALARA dose calculator worker annual dose 10 CFR 20 limit\"",
    problem: "Annual worker dose vs 10 CFR 20 limit — quick ALARA check without an HP software license",
    solution: "Calculates projected annual effective dose from dose rate, time on-task, shielding factor, and entry count against the 5 rem/year occupational limit — with ALARA status and margin display.",
    slug: "alara-calculator", cta: "Open ALARA Estimator",
  },
  {
    num: "09", tag: "PQC Migration", category: "Cybersecurity",
    color: "border-l-violet-400", tagColor: "text-violet-400",
    search: "\"PQC migration roadmap CNSA 2.0 OMB M-23-02 NSM-10 deadline\"",
    problem: "Wave-sequenced PQC migration plan — defensible against CNSA 2.0 / OMB M-23-02 / NSM-10",
    solution: "Most teams have a CBOM but no roadmap. Ingests a CycloneDX 1.6 CBOM, ranks assets by HNDL ÷ difficulty, sequences four waves to the CNSA 2.0 2025/2027/2030/2033 milestones, and exports an audit-ready Markdown plan with per-wave citations.",
    slug: "pqc-migration-roadmap", cta: "Open PQC Migration Roadmap",
  },
  {
    num: "10", tag: "PQC Bandwidth", category: "Cybersecurity",
    color: "border-l-violet-400", tagColor: "text-violet-400",
    search: "\"ML-KEM-768 ML-DSA-65 TLS handshake bytes MTU fragmentation\"",
    problem: "Wire-impact of FIPS 203/204/205 on TLS 1.3 / IKEv2 — fragment count and added RTTs",
    solution: "Uses canonical FIPS 203/204/205 byte sizes (no rounding). Computes handshake bytes, IP fragments at your MTU, link utilisation %, and added handshake latency (rtts × RTT + tx_time). Per RFC 8446 §4.4 + draft-ietf-tls-cert-abridge.",
    slug: "pqc-bandwidth", cta: "Open PQC Bandwidth Tool",
  },
  {
    num: "11", tag: "Crypto-Agility", category: "Cybersecurity",
    color: "border-l-violet-400", tagColor: "text-violet-400",
    search: "\"crypto agility maturity model NIST IR 8547 NCCoE 1800-38B\"",
    problem: "Crypto-agility maturity — score the org, not just the algorithms",
    solution: "12-dimension × 5-level scorecard from NIST IR 8547 §3, NCCoE SP 1800-38B, CISA/NSA/NIST Quantum-Readiness (Aug 2023), and ENISA. Honest about NOT-RATED dimensions. Exports a Markdown evidence pack suitable for OMB M-23-02 submission.",
    slug: "crypto-agility-scorecard", cta: "Open Crypto-Agility Scorecard",
  },
  {
    num: "12", tag: "PQC Suite", category: "Cybersecurity",
    color: "border-l-violet-400", tagColor: "text-violet-400",
    search: "\"PQC hybrid suite recommender CNSA 2.0 CSfC TLS 1.3\"",
    problem: "Which TLS 1.3 / IKEv2 PQC suite — by regime, MTU, RTT, and hardware tier",
    solution: "Ranks 10 curated suites (classical, hybrid, pure-PQC, CSfC, CNSA 2.0). Weighted score is 30% bandwidth headroom + 20% latency headroom + 20% maturity + 30% PQ category. Regime, FIPS membership, hardware tier, and bytes/latency budgets are hard-pass checks — hard-failed suites are SHOWN with the failing checks named, not hidden.",
    slug: "pqc-suite-recommender", cta: "Open PQC Suite Recommender",
  },
  {
    num: "13", tag: "HNDL Cost", category: "Cybersecurity",
    color: "border-l-violet-400", tagColor: "text-violet-400",
    search: "\"Harvest Now Decrypt Later cost Gidney Ekera 20 million qubits\"",
    problem: "HNDL adversary cost — anchor migration urgency to real quantum resource estimates",
    solution: "Gidney-Ekerå 2021 (RSA-2048: ≈4098 logical / ≈20M physical qubits / 8 h) + Roetteler-Naehrig-Svore-Lauter 2017 (ECDLP). Earliest-CRQC year is a LOWER BOUND from delivered milestones — IBM roadmap targets are excluded.",
    slug: "hndl-adversary-cost", cta: "Open HNDL Cost Model",
  },
  {
    num: "14", tag: "KAT Verifier", category: "Cybersecurity",
    color: "border-l-violet-400", tagColor: "text-violet-400",
    search: "\"FIPS 203 204 205 KAT verifier ML-KEM ML-DSA SLH-DSA structural\"",
    problem: "FIPS 203/204/205 implementation conformance — catch draft-era byte-size drift in 30 seconds",
    solution: "Parses a CAVP-style .rsp file and structurally verifies field presence, hex well-formedness, exact byte lengths against FIPS 203 §8 / 204 §4 / 205 §11, dk⊇ek invariant (FIPS 203 §7.1), and sm = sig‖msg. Honest scope: structural only — does NOT run KeyGen/Sign/Verify.",
    slug: "kat-verifier", cta: "Open KAT Verifier",
  },
  {
    num: "15", tag: "Criticality", category: "Nuclear",
    color: "border-l-rose-400", tagColor: "text-rose-400",
    search: "\"ANSI ANS-8.1 single parameter limits criticality safety U-235 Pu-239\"",
    problem: "Subcritical mass / volume / concentration limits — ANSI/ANS-8.1 single-parameter check",
    solution: "ANSI/ANS-8.1-2014 single-parameter subcritical limits for U-235, U-233, and Pu-239 with reflector and moderation assumptions surfaced. The right reference to scope a fissile-material handling plan before a full MCNP run.",
    slug: "/blog/ansi-ans-8-1-nuclear-criticality-safety-single-parameter-limits", cta: "Read the ANSI/ANS-8.1 Guide", isExternal: true,
  },
  {
    num: "16", tag: "Smear/Swipe", category: "Nuclear",
    color: "border-l-cyan-400", tagColor: "text-cyan-400",
    search: "\"smear swipe survey calculator dpm 100 cm2 removable contamination\"",
    problem: "Smear/swipe batch rollup — gross CPM → net dpm/100cm² with pass/fail to 10 CFR 835 Appendix D",
    solution: "Batch HP-smear analysis with efficiency correction, background subtraction, removable-fraction rollup by location, and pass/fail against 10 CFR 835 Appendix D + NRC RP Handbook surface-contamination limits.",
    slug: "smear-rollup", cta: "Open Smear/Swipe Rollup",
  },
  {
    num: "17", tag: "Contamination Map", category: "Nuclear",
    color: "border-l-cyan-400", tagColor: "text-cyan-400",
    search: "\"contamination area mapper grid radiological survey 10 CFR 835.603 posting\"",
    problem: "Contamination-area mapping — grid survey to 10 CFR 835.603 posting determination",
    solution: "Grid-based survey contamination map with hot-spot detection, fixed/removable isopleth, and the area-posting determination the RWP has to reference. Exportable CSM overlay for the FSS data package.",
    slug: "contamination-mapper", cta: "Open Contamination Mapper",
  },
  {
    num: "18", tag: "RWP Builder", category: "Nuclear",
    color: "border-l-yellow-500", tagColor: "text-yellow-400",
    search: "\"radiation work permit builder 10 CFR 835.501 DOE-STD-1098 ALARA\"",
    problem: "Radiation Work Permit — 10 CFR 835.501 + DOE-STD-1098 with dose budget and signature chain",
    solution: "Generates an RWP with section-by-section §1–§6 inputs, ALARA briefing, dosimetry / bioassay selection, PPE selection, and a signed authorization chain. Produces a sha256-receipted Markdown deliverable.",
    slug: "rwp-builder", cta: "Open RWP Builder",
  },
  {
    num: "19", tag: "Lead Shielding", category: "Nuclear",
    color: "border-l-zinc-400", tagColor: "text-zinc-300",
    search: "\"lead shielding thickness pipe pump Co-60 Cs-137 Ir-192 buildup factor\"",
    problem: "Lead shielding for pipe/pump source geometries — buildup factors for Co-60 / Cs-137 / Ir-192 / Ra-226",
    solution: "Computes lead thickness for a target surface dose-rate from Co-60, Cs-137, Ir-192, and Ra-226 with Berger-form buildup factors. Returns thickness in mm, lead weight in kg, and unshielded vs shielded dose rate.",
    slug: "lead-on-pipe-calculator", cta: "Open Lead Shielding Calculator",
  },
  {
    num: "20", tag: "NDA Report", category: "Nuclear",
    color: "border-l-emerald-400", tagColor: "text-emerald-400",
    search: "\"non-destructive assay report gamma spectrum waste profile DOE/RW-0006\"",
    problem: "NDA report — AI-assisted isotope ID from gamma spectra to a DOE/RW-0006 waste profile",
    solution: "Builds an NDA report with isotope ID from gamma spectra, container categorisation, and a DOE/RW-0006-compliant waste profile. Suitable for low-level and TRU-level waste characterisation packages.",
    slug: "nda-report", cta: "Open NDA Report Builder",
  },
  {
    num: "21", tag: "Psychrometrics", category: "Mechanical",
    color: "border-l-sky-400", tagColor: "text-sky-400",
    search: "\"psychrometric calculator HVAC humidity enthalpy ASHRAE wet bulb dew point\"",
    problem: "ASHRAE-grade psychrometrics — dry-bulb / wet-bulb / RH / enthalpy / dew point in one step",
    solution: "Computes the full psychrometric state of moist air per the ASHRAE Handbook of Fundamentals: dry-bulb, wet-bulb, relative humidity, humidity ratio, enthalpy, dew point, and specific volume. The tool every HVAC sizing calc needs and most free online tools round off.",
    slug: "psychrometric-calculator", cta: "Open Psychrometric Calculator",
  },
  {
    num: "22", tag: "Generator Sizing", category: "Electrical",
    color: "border-l-amber-500", tagColor: "text-amber-400",
    search: "\"NFPA 110 EPSS generator sizing emergency power system\"",
    problem: "NFPA 110 EPSS generator sizing — Level 1 emergency power for life-safety loads",
    solution: "Sizes a Level 1 NFPA 110 EPSS generator from connected load, motor starting kVA, harmonic content, and ambient derating — outputs prime/standby kW with the Class / Type / Level classification required by the AHJ.",
    slug: "/blog/nfpa-110-emergency-power-supply-systems-epss-generator-guide", cta: "Read the NFPA 110 Guide", isExternal: true,
  },
  {
    num: "23", tag: "TIA-942 Tier", category: "Data Center",
    color: "border-l-teal-400", tagColor: "text-teal-400",
    search: "\"TIA-942 data center tier 1 2 3 4 classification calculator\"",
    problem: "TIA-942-B data center tier classification — across power, cooling, telecom, architecture",
    solution: "Scores a facility design against TIA-942-B Tier I-IV across all four subsystems and returns the binding tier (the lowest-scoring subsystem sets the overall tier). The audit answer that most owners can't get from their MEP package.",
    slug: "/blog/tia-942-b-data-center-tier-1-2-3-4-classification-guide", cta: "Read the TIA-942 Tier Guide", isExternal: true,
  },
  {
    num: "24", tag: "Motor Efficiency", category: "Electrical",
    color: "border-l-lime-400", tagColor: "text-lime-400",
    search: "\"NEMA MG-1 IE3 IE4 motor efficiency premium calculator\"",
    problem: "NEMA MG-1 motor efficiency selection — IE3 vs IE4 lifecycle cost",
    solution: "Compares NEMA Design A/B/C/D motors at IE3 Premium and IE4 Super-Premium efficiency over the motor's duty cycle and returns lifecycle electricity cost, payback period, and the right Design Type for the load (constant torque, fan/pump, high inertia, high-slip).",
    slug: "/blog/nema-mg1-motor-efficiency-nema-design-types-ie3-selection", cta: "Read the NEMA MG-1 Guide", isExternal: true,
  },
];

const PROBLEM_CATEGORIES = [
  "All", "Nuclear", "Electrical", "Cybersecurity", "Data Center", "PM & Controls", "Mechanical", "Civil & Structural", "Software",
] as const;

/* ─── Live counts (auto-update as tools/posts are added) ────────────────── */
const TOOL_COUNT = new Set(CATEGORY_META.flatMap(c => c.tools.map(t => t.slug))).size;
const BLOG_COUNT = BLOG_POSTS.length;

const STATS = [
  { value: String(TOOL_COUNT), label: "Engineering calculators" },
  { value: String(BLOG_COUNT), label: "Expert technical articles" },
  { value: String(CATEGORY_META.length), label: "Disciplines covered" },
  { value: "20+",              label: "Cross-calculator intelligence bridges" },
];

function ProblemsSection({ nav }: { nav: (slug: string) => void }) {
  const [filter, setFilter] = useState<typeof PROBLEM_CATEGORIES[number]>("All");
  const [showAll, setShowAll] = useState(false);

  const counts = useMemo(() => {
    const m: Record<string, number> = { All: PROBLEMS.length };
    PROBLEMS.forEach(p => { m[p.category] = (m[p.category] || 0) + 1; });
    return m;
  }, []);

  const filtered = useMemo(
    () => filter === "All" ? PROBLEMS : PROBLEMS.filter(p => p.category === filter),
    [filter]
  );

  const COLLAPSED = 8;
  const visible = (filter === "All" && !showAll) ? filtered.slice(0, COLLAPSED) : filtered;
  const hiddenCount = filter === "All" && !showAll ? PROBLEMS.length - COLLAPSED : 0;

  return (
    <section className="space-y-6">
      <div className="text-center space-y-3">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-secondary/10 border border-secondary/20 text-secondary text-xs font-mono uppercase tracking-widest">
          <Shield className="w-3 h-3" />
          Real Problems We Solve
        </div>
        <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
          <span className="tabular-nums">{PROBLEMS.length}</span> Gaps Professionals Hit Daily —<br className="hidden sm:block" />{" "}
          <span className="text-secondary">Each One Fixed Here</span>
        </h2>
        <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
          These are the calculations engineers search for and can't find a free, reliable tool to run.
          New problems get added every week as users tell us where the gaps are. Filter by discipline below.
        </p>
      </div>

      {/* Filter chips */}
      <div className="flex flex-wrap justify-center gap-2">
        {PROBLEM_CATEGORIES.map(cat => {
          const active = filter === cat;
          const n = counts[cat] ?? 0;
          if (n === 0 && cat !== "All") return null;
          return (
            <button
              key={cat}
              onClick={() => { setFilter(cat); setShowAll(cat !== "All"); }}
              aria-pressed={active}
              className={
                "inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-mono uppercase tracking-wider border transition-colors " +
                (active
                  ? "bg-secondary text-secondary-foreground border-secondary"
                  : "bg-card text-muted-foreground border-border hover:text-foreground hover:border-secondary/40")
              }
            >
              {cat}
              <span className={"tabular-nums " + (active ? "opacity-80" : "opacity-50")}>{n}</span>
            </button>
          );
        })}
      </div>

      {/* 2-col dense grid */}
      <div className="grid gap-3 lg:grid-cols-2">
        {visible.map(item => (
          <div
            key={item.num}
            className={`group flex gap-3 p-4 bg-card border border-border border-l-4 ${item.color} rounded-xl hover:border-secondary/40 transition-colors`}
          >
            <div className="shrink-0 text-[13px] font-mono text-muted-foreground/70 pt-0.5 w-6">{item.num}</div>
            <div className="flex-1 space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="font-bold text-foreground text-sm leading-snug">{item.problem}</p>
                <span className={`text-[11px] font-mono border rounded-full px-2 py-0.5 shrink-0 ${item.tagColor} border-current/20 bg-current/5 uppercase tracking-wide`}>{item.tag}</span>
              </div>
              <p className="text-[12px] font-mono text-muted-foreground/50 italic hidden sm:block truncate">{item.search}</p>
              <p className="text-sm text-muted-foreground leading-relaxed">{item.solution}</p>
              <button
                onClick={() => nav(item.slug)}
                className={`text-xs font-semibold hover:underline underline-offset-2 mt-0.5 text-left ${item.tagColor}`}
              >
                {item.isExternal ? item.cta : `${item.cta} →`}
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Show-more affordance */}
      {hiddenCount > 0 && (
        <div className="flex justify-center">
          <button
            onClick={() => setShowAll(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-card border border-border text-foreground text-sm font-semibold hover:border-secondary/40 transition-colors"
          >
            Show {hiddenCount} more gaps
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      )}

      {filter !== "All" && (
        <div className="flex justify-center">
          <button
            onClick={() => { setFilter("All"); setShowAll(false); }}
            className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-2"
          >
            Reset filter
          </button>
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const [, setLoc] = useLocation();
  const { t } = useTranslation();

  function nav(slug: string) {
    if (slug.startsWith("/")) setLoc(slug);
    else setLoc(`/${slug}`);
  }

  useEffect(() => {
    const hash = window.location.hash?.replace("#", "");
    if (!hash) return;
    const tryScroll = (attempts = 0) => {
      const el = document.getElementById(hash);
      if (el) {
        el.scrollIntoView({ behavior: "smooth", block: "start" });
        el.classList.add("ring-2", "ring-primary/60", "ring-offset-2", "ring-offset-background");
        setTimeout(() => el.classList.remove("ring-2", "ring-primary/60", "ring-offset-2", "ring-offset-background"), 2500);
      } else if (attempts < 8) {
        setTimeout(() => tryScroll(attempts + 1), 150);
      }
    };
    setTimeout(() => tryScroll(), 300);
  }, []);

  return (
    <>
      <SiteMeta
        title={`Guardian Posse — ${TOOL_COUNT} Free Engineering Calculators, Verified by Multi-Agent AI | Nuclear, Electrical, Mechanical, Computer, Civil, Data Center, O&G, Project Controls`}
        description={`${TOOL_COUNT} free engineering calculators — nuclear decommissioning (DCGL, WRS, ALARA, MDA), electrical (arc flash, NEC wire sizing), construction management (C-suite feasibility estimator, budget range, construction schedule), data center commissioning (NFPA 110 load bank, UPS transfer, N+1/2N redundancy, MTBF), civil & structural (concrete mix, beam deflection, retaining wall), project controls (EVM, TCPI, Monte Carlo), O&G process engineering. No login required.`}
        keywords="construction management tools executives, construction project feasibility calculator, building cost estimator C suite, commercial construction budget estimator, DCGL calculator, arc flash calculator NFPA 70E, fault current calculator NEC 110.9, wire sizing calculator NEC 310, PUE calculator data center, NFPA 110 load bank sizing, UPS transfer time calculator, data center commissioning tools, MARSSIM WRS calculator, ALARA dose calculator 10 CFR 20, UPS runtime calculator, EVM calculator SPI CPI, nuclear decommissioning tools, construction feasibility estimator, initial design construction budget, construction schedule estimator executive"
        canonical="https://kojie.works/kojie-tools/"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "name": "Guardian Posse — Free Engineering Calculators",
          "description": `${TOOL_COUNT} free calculators for nuclear decommissioning, electrical engineering, mechanical engineering, computer & electronics engineering, civil & structural engineering, data center infrastructure, project controls (EVM/TCPI), and oil & gas process engineering.`,
          "url": "https://kojie.works/kojie-tools/",
          "publisher": {
            "@type": "Organization",
            "name": "Guardian Posse, LLC",
            "url": "https://kojie.works",
            "logo": { "@type": "ImageObject", "url": "https://kojie.works/kojie-tools/kojie-logo.jpg" }
          },
          "hasPart": [
            { "@type": "SoftwareApplication", "name": "Arc Flash Calculator", "url": "https://kojie.works/kojie-tools/arc-flash-calculator" },
            { "@type": "SoftwareApplication", "name": "Fault Current Calculator", "url": "https://kojie.works/kojie-tools/fault-current-calculator" },
            { "@type": "SoftwareApplication", "name": "DCGL Calculator", "url": "https://kojie.works/kojie-tools/dcgl-calculator" },
            { "@type": "SoftwareApplication", "name": "EVM Calculator", "url": "https://kojie.works/kojie-tools/evm-calculator" },
            { "@type": "SoftwareApplication", "name": "PUE Calculator", "url": "https://kojie.works/kojie-tools/pue-calculator" },
            { "@type": "SoftwareApplication", "name": "Wire Sizing Calculator", "url": "https://kojie.works/kojie-tools/wire-sizing-calculator" },
            { "@type": "SoftwareApplication", "name": "MARSSIM WRS Test", "url": "https://kojie.works/kojie-tools/wrs-calculator" },
            { "@type": "SoftwareApplication", "name": "UPS Runtime Calculator", "url": "https://kojie.works/kojie-tools/ups-runtime-calculator" }
          ]
        }}
      />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-16 space-y-20 sm:space-y-28">

        {/* ── Hero ─────────────────────────────────────────────────────────── */}
        <section className="text-center space-y-6 relative">
          {/* Ambient brand orbs — match the Guardian QS / platform motion language */}
          <div aria-hidden className="absolute inset-0 -top-32 pointer-events-none overflow-hidden">
            <div className="absolute left-1/2 -translate-x-1/2 top-0 w-[640px] h-[640px] rounded-full bg-primary/[0.10] blur-[120px] animate-pulse" />
            <div className="absolute left-[15%] top-20 w-72 h-72 rounded-full blur-[100px]" style={{ background: "rgba(255,184,0,0.10)" }} />
            <div className="absolute right-[15%] top-20 w-72 h-72 rounded-full bg-secondary/[0.08] blur-[100px]" />
          </div>

          <div className="relative">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest mb-6">
              <Zap className="w-3 h-3" />
              {t("hero.badge")}
            </div>
            <h1 className="text-4xl sm:text-6xl font-display font-bold text-foreground leading-tight">
              {t("hero.headline1")}<br />
              <span className="text-primary">{t("hero.headline2")}</span>
            </h1>
            <p className="mt-5 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              {t("hero.subtext")}
            </p>
            <p className="mt-4 text-xs font-mono uppercase tracking-[0.18em] text-muted-foreground/80 max-w-2xl mx-auto">
              A working <span className="text-primary">nuclear-decommissioning ontology</span> — isotopes, instruments, regs, and survey units all resolve through one typed model so every calculator speaks the same language.
            </p>

            {/* CTA row — wraps to 2×2 on small phones */}
            <div className="flex flex-wrap justify-center gap-3 mt-8">
              <button
                onClick={() => nav("arc-flash-calculator")}
                className="px-5 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity flex items-center gap-2 text-sm sm:text-base"
              >
                <Zap className="w-4 h-4" /> Arc Flash Calc
              </button>
              <button
                onClick={() => nav("dcgl-calculator")}
                className="px-5 py-3 rounded-xl bg-primary/10 border border-primary/30 text-primary font-bold hover:bg-primary/20 transition-colors flex items-center gap-2 text-sm sm:text-base"
              >
                <Radiation className="w-4 h-4" /> DCGL Calc
              </button>
              <button
                onClick={() => nav("pue-calculator")}
                className="px-5 py-3 rounded-xl border border-border text-foreground hover:border-secondary/50 transition-colors flex items-center gap-2 text-sm sm:text-base"
              >
                <Gauge className="w-4 h-4" /> PUE Calc
              </button>
              <button
                onClick={() => nav("evm-calculator")}
                className="px-5 py-3 rounded-xl border border-border text-foreground hover:border-blue-500/50 transition-colors flex items-center gap-2 text-sm sm:text-base"
              >
                <TrendingUp className="w-4 h-4" /> EVM Calc
              </button>
              <button
                onClick={() => nav("regulations-library")}
                className="px-5 py-3 rounded-xl border border-orange-500/30 bg-orange-500/10 text-orange-300 hover:bg-orange-500/20 transition-colors flex items-center gap-2 text-sm sm:text-base"
              >
                <BookOpen className="w-4 h-4" /> Regulations
              </button>
            </div>

            {/* ── Platform ecosystem — engine · fuel · speedometer + grid artifact.
                Three external platforms + one sibling artifact. 2-col on md,
                expanded to show all four on lg.                              */}
            <div className="mt-10 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-2 gap-4 max-w-5xl mx-auto text-left">
              {/* Guardian Posse Nuclear Cybersecurity — external sibling */}
              <a
                href="https://gpcybersecurity.com"
                target="_blank" rel="noopener noreferrer"
                className="group rounded-2xl border border-red-500/30 bg-gradient-to-br from-red-500/10 to-transparent p-5 hover:border-red-500/60 hover:bg-red-500/15 transition-all"
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="p-2.5 rounded-xl bg-red-500/15 text-red-400 shrink-0">
                    <Radiation className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-red-400/80 mb-0.5">VPS (compliance) · Speedometer</div>
                    <h3 className="text-base font-bold text-red-300 group-hover:text-red-200 transition-colors">
                      Guardian Posse Nuclear Cybersecurity
                    </h3>
                  </div>
                  <span className="text-red-400 text-sm shrink-0">↗</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed mb-2">
                  Plant digital asset protection for operators, EPCs, and DOE contractors — aligned to 10 CFR 73.54 and the full NRC critical-digital-asset regime. All compliance documents flow here.
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70">
                  10 CFR 73.54 · NEI 08-09 · NRC RG 5.71 · DCS / SIS / PPS · CDA INVENTORY
                </p>
              </a>

              {/* OTComply.com — document repository & pass-through VPS */}
              <a
                href="https://otcomply.com"
                target="_blank" rel="noopener noreferrer"
                className="group rounded-2xl border border-orange-500/30 bg-gradient-to-br from-orange-500/10 to-transparent p-5 hover:border-orange-500/60 hover:bg-orange-500/15 transition-all"
              >
                <div className="flex items-start gap-3 mb-3">
                  <div className="p-2.5 rounded-xl bg-orange-500/15 text-orange-400 shrink-0">
                    <Database className="w-5 h-5" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[10px] font-mono uppercase tracking-widest text-orange-400/80 mb-0.5">VPS (pass-through) · Fuel</div>
                    <h3 className="text-base font-bold text-orange-300 group-hover:text-orange-200 transition-colors">
                      OTComply — Document Repository
                    </h3>
                  </div>
                  <span className="text-orange-400 text-sm shrink-0">↗</span>
                </div>
                <p className="text-sm text-muted-foreground leading-relaxed mb-2">
                  OT compliance document repository with governance and automation. Documents are compressed with the Nucleus Codec, sealed with PCM receipts, and forwarded to gpcybersecurity.com for audit posture generation.
                </p>
                <p className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/70">
                  NUCLEUS CODEC · PCM RECEIPTS · OT COMPLIANCE · DOCUMENT GOVERNANCE
                </p>
              </a>


            </div>

            {/* ── Featured partner employer — Brown Federal Services. Live,
                read-only mirror of the BFS card on Kojie Talent Scout. Pulls
                operator-curated open roles from the shared API so visitors here
                can apply directly. Curation/admin stays on Talent Scout.     */}
            <FeaturedPartnerBFS />

            {/* ── Live demo CTA — drops upcoming users straight into Guardian QS
               in demo mode (no signup, no email, full UI) via the ?demo=1
               session bypass in PaywallGate. Absolute URL works in dev
               (path-routed) and prod (kojie.works/guardian-qs/?demo=1).      */}
            <div className="mt-6 flex justify-center">
              <a
                href={`${PLATFORM_URL}guardian-qs/?demo=1`}
                className="group inline-flex items-center gap-2.5 px-5 py-2.5 rounded-full border border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors text-sm"
                data-testid="hero-live-demo-link"
              >
                <span className="relative inline-flex w-2 h-2">
                  <span className="absolute inset-0 rounded-full bg-primary animate-ping opacity-60" />
                  <span className="relative w-2 h-2 rounded-full bg-primary" />
                </span>
                <span className="font-mono text-[13px] uppercase tracking-widest text-primary font-bold">Live Demo</span>
                <span className="text-foreground/85">Tour Guardian QS — no signup</span>
                <span className="text-primary group-hover:translate-x-0.5 transition-transform font-bold">→</span>
              </a>
            </div>
          </div>
        </section>

        {/* ── Platform Announcement ────────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-3xl border border-primary/25 bg-gradient-to-br from-primary/[0.07] via-background to-emerald-500/[0.05] p-7 sm:p-10">
          {/* ambient glow */}
          <div aria-hidden className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-primary/[0.12] blur-[90px] pointer-events-none" />
          <div aria-hidden className="absolute -bottom-16 -left-16 w-64 h-64 rounded-full bg-emerald-500/[0.10] blur-[80px] pointer-events-none" />

          <div className="relative">
            {/* badge row */}
            <div className="flex flex-wrap items-center gap-3 mb-5">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/15 border border-primary/30 text-primary text-[10px] font-mono uppercase tracking-widest">
                <span className="relative inline-flex w-1.5 h-1.5">
                  <span className="absolute inset-0 rounded-full bg-primary animate-ping opacity-70" />
                  <span className="relative w-1.5 h-1.5 rounded-full bg-primary" />
                </span>
                Platform Announcement · July 2026
              </div>
              <div className="px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-[10px] font-mono uppercase tracking-widest">
                Pi1 Operational
              </div>
              <div className="px-2.5 py-1 rounded-full bg-sky-500/10 border border-sky-500/25 text-sky-400 text-[10px] font-mono uppercase tracking-widest">
                Evidence Collection Live
              </div>
            </div>

            {/* headline */}
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground leading-snug mb-3 max-w-3xl">
              The Platform Is Sovereign,{" "}
              <span className="text-primary">Verifiable, and Ready to Scale</span>
            </h2>
            <p className="text-sm sm:text-base text-muted-foreground leading-relaxed max-w-3xl mb-8">
              Guardian Posse has reached a milestone we've been building toward for two years.
              Pi1 is live — a full-stack AI governance platform running entirely offline on a
              Raspberry Pi, no cloud dependency, no compromise. The Evidence Collection Suite
              is now in production, turning every compliance action into a cryptographically
              sealed, relay-verified, OSCAL-ready proof. The work speaks for itself.
            </p>

            {/* four pillar cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">

              {/* Pi1 */}
              <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.07] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-emerald-500/15 text-emerald-400 shrink-0">
                    <Cpu className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-emerald-400/80">Pi1 · Sovereign Node</span>
                </div>
                <p className="text-sm font-bold text-emerald-200 leading-snug">
                  Full platform. Offline. Air-gapped.
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  SpiderClaw + Ollama AI governance models running on a $35 board. UDP mesh
                  discovery, TCP P2P sync, offline evidence queue. Pi1 is production — not a demo.
                </p>
                <p className="text-[9px] font-mono uppercase tracking-wider text-emerald-500/60 mt-auto pt-1">
                  FAM-PMN · FAM-PCT · FAM-NDP · FAM-DCSA
                </p>
              </div>

              {/* Evidence Collection */}
              <div className="rounded-2xl border border-sky-500/25 bg-sky-500/[0.07] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-sky-500/15 text-sky-400 shrink-0">
                    <ShieldCheck className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-sky-400/80">Evidence Suite · GP-#1448+</span>
                </div>
                <p className="text-sm font-bold text-sky-200 leading-snug">
                  Every action becomes proof.
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Capture, seal, relay, and deliver compliance evidence across all 110 CMMC L2
                  controls. OSCAL output. Relay co-signatures. Offline verifier embedded in
                  every downloadable pack.
                </p>
                <p className="text-[9px] font-mono uppercase tracking-wider text-sky-500/60 mt-auto pt-1">
                  FAM-EVC · FAM-ERB · FAM-EPK · FAM-EPS
                </p>
              </div>

              {/* Inbound Bridges */}
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.07] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-amber-500/15 text-amber-400 shrink-0">
                    <GitBranch className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-amber-400/80">Live Bridges · Always On</span>
                </div>
                <p className="text-sm font-bold text-amber-200 leading-snug">
                  Evidence flows in from everywhere.
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  SpiderClaw CMMC Coach, CISA KEV Catalog reviews, VeriGate verifications,
                  and pen test results all bridge automatically — fire-and-forget with
                  offline queue so nothing is ever lost.
                </p>
                <p className="text-[9px] font-mono uppercase tracking-wider text-amber-500/60 mt-auto pt-1">
                  SI.L2-3.11.1 · EVBR-CR · EVBS-CR · EVBM-CR
                </p>
              </div>

              {/* White-label scale */}
              <div className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.07] p-4 flex flex-col gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-2 rounded-lg bg-violet-500/15 text-violet-400 shrink-0">
                    <Layers className="w-4 h-4" />
                  </div>
                  <span className="text-[10px] font-mono uppercase tracking-widest text-violet-400/80">White-Label · Any Scale</span>
                </div>
                <p className="text-sm font-bold text-violet-200 leading-snug">
                  Swiss Army knife. Deploys anywhere.
                </p>
                <p className="text-xs text-muted-foreground leading-relaxed">
                  Pi to data center. SaaS to air-gap. CMMC to FedRAMP to NERC CIP.
                  Every receipt chain traces to the GP patent portfolio regardless of
                  how or where it's deployed.
                </p>
                <p className="text-[9px] font-mono uppercase tracking-wider text-violet-500/60 mt-auto pt-1">
                  GP-#1–#1492 FILED · PCM^RTOS · VERIGATE · NUCLEUS
                </p>
              </div>
            </div>

            {/* bottom CTA strip */}
            <div className="flex flex-wrap items-center gap-4 pt-4 border-t border-border/40">
              <p className="text-xs text-muted-foreground font-mono uppercase tracking-wider">
                1,492 GP inventions filed · CMMC L2 · FedRAMP · NERC CIP · NIST AI RMF · Nuclear D&D
              </p>
              <div className="flex flex-wrap gap-2 ml-auto">
                <a
                  href={`${PLATFORM_URL}guardian-qs/`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/30 text-primary text-xs font-mono hover:bg-primary/20 transition-colors"
                >
                  <Radio className="w-3 h-3" /> Guardian QS
                </a>
                <a
                  href={`${PLATFORM_URL}ai-governance-evidence/`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-sky-500/10 border border-sky-500/30 text-sky-400 text-xs font-mono hover:bg-sky-500/20 transition-colors"
                >
                  <ShieldCheck className="w-3 h-3" /> Evidence Hub
                </a>
                <a
                  href="https://gpcybersecurity.com"
                  target="_blank" rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono hover:bg-emerald-500/20 transition-colors"
                >
                  <Cpu className="w-3 h-3" /> GPCyber ↗
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ── Stats ────────────────────────────────────────────────────────── */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
          {STATS.map(s => (
            <div key={s.label} className="p-4 sm:p-5 bg-card border border-border rounded-2xl text-center">
              <p className="text-2xl sm:text-3xl font-mono font-bold text-primary">{s.value}</p>
              <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{s.label}</p>
            </div>
          ))}
        </section>

        {/* ── Capability Bundles ───────────────────────────────────────────── */}
        <section id="capability-bundles" className="space-y-8 scroll-mt-20">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest">
              <Package className="w-3 h-3" />
              End-to-End Solutions
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
              Sell the Capability, Not the Calculator
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed text-sm">
              Three fully-integrated solution stacks — each covering an entire regulated lifecycle from
              ingestion through audit-ready receipt. Priced as enterprise capability bundles, not per-tool.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">

            {/* ── Bundle 1: AI Governance On-Prem & C2 ───────────────────── */}
            <div className="rounded-2xl border border-violet-500/35 bg-gradient-to-b from-violet-500/8 to-transparent p-6 flex flex-col">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-violet-500/15 text-violet-400 shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-widest text-violet-400/70 mb-0.5">Bundle 01 · Mission Critical</div>
                  <h3 className="text-base font-bold text-violet-200 leading-tight">End-to-End AI Governance<br/>On-Prem &amp; C2</h3>
                </div>
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                Full sovereign AI governance lifecycle — from RTOS-embedded inference gating through
                C2 deployment sovereignty, on-prem air-gap compliance, and continuous SOC 2 readiness.
                Every decision sealed in a tamper-evident PCM receipt chain. No cloud dependency required.
              </p>

              <div className="space-y-1.5 mb-5 flex-1">
                {[
                  { label: "AIGoverner^RTOS Quadradisic Engine",   href: "/guardianposse-grid/aigoverner-rtos" },
                  { label: "C2 Deployment Governance + Epoch Seals", href: "/guardianposse-grid/nucleus-c2-deploy" },
                  { label: "On-Prem Air-Gap Deploy + POAM Gate",   href: "/guardianposse-grid/on-prem-deploy" },
                  { label: "RTOS-Agnostic Governance Wrapper",     href: "/guardianposse-grid/rtos-agnostic-wrapper" },
                  { label: "Local Training Governance + CRTA",     href: "/guardianposse-grid/local-training-governance" },
                  { label: "SOC 2 Continuous Readiness",           href: "/guardianposse-grid/soc2-readiness" },
                  { label: "OT SCADA Command Authorization Gate",  href: "/guardianposse-grid/ot-govern" },
                  { label: "AI Governance Proof Chain",            href: "/guardianposse-grid/nucleus-ai-gov-chain" },
                ].map(({ label, href }) => (
                  <a key={label} href={href} className="flex items-center gap-2 group">
                    <ChevronRight className="w-3 h-3 text-violet-400/50 shrink-0 group-hover:text-violet-300 transition-colors" />
                    <span className="text-[11px] text-muted-foreground/80 group-hover:text-foreground transition-colors leading-tight">{label}</span>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {["NIST AI RMF", "EU AI Act", "ATO / FedRAMP", "CMMC L2", "IEC 62443", "DoD C2"].map(t => (
                  <span key={t} className="text-[8px] font-mono border border-violet-500/25 bg-violet-500/8 text-violet-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>

              <a
                href="/guardianposse-grid/aigoverner-rtos"
                className="mt-auto flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-violet-500/40 bg-violet-500/10 text-violet-300 text-xs font-mono font-bold hover:bg-violet-500/20 transition-colors"
              >
                Explore Bundle <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* ── Bundle 2: End-to-End Cybersecurity ─────────────────────── */}
            <div className="rounded-2xl border border-red-500/35 bg-gradient-to-b from-red-500/8 to-transparent p-6 flex flex-col">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-red-500/15 text-red-400 shrink-0">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-widest text-red-400/70 mb-0.5">Bundle 02 · Defense Grade</div>
                  <h3 className="text-base font-bold text-red-200 leading-tight">End-to-End<br/>Cybersecurity</h3>
                </div>
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                Zero-trust OT/IT cybersecurity from threat ingestion through offline compliance audit pack.
                SpiderClaw continuous gap analysis, CMMC L2 evidence spine, VeriGate receipt chain, and
                SCADA command authorization — fully verified, no vendor lock-in.
              </p>

              <div className="space-y-1.5 mb-5 flex-1">
                {[
                  { label: "SpiderClaw Continuous Threat Analysis",  href: "/guardianposse-grid/zeroclaw" },
                  { label: "CMMC L2 Evidence Hub (110 practices)", href: "/guardianposse-grid/cmmc-evidence" },
                  { label: "OT Compliance L2 — Purdue Zone Map",   href: "/guardianposse-grid/ot-compliance-l2" },
                  { label: "OT Network Defense Architecture",       href: "/guardianposse-grid/ot-network-defense" },
                  { label: "VeriGate Receipt + CRTA Chain",         href: "/guardianposse-grid/verigate" },
                  { label: "Offline CMMC Compliance Chain",         href: "/guardianposse-grid/offline-compliance-chain" },
                  { label: "OT SCADA Govern Gate (SCART)",          href: "/guardianposse-grid/ot-govern" },
                  { label: "GP Cybersecurity — Nuclear CDA",        href: "https://gpcybersecurity.com" },
                ].map(({ label, href }) => (
                  <a key={label} href={href} className="flex items-center gap-2 group" target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noopener noreferrer" : undefined}>
                    <ChevronRight className="w-3 h-3 text-red-400/50 shrink-0 group-hover:text-red-300 transition-colors" />
                    <span className="text-[11px] text-muted-foreground/80 group-hover:text-foreground transition-colors leading-tight">{label}</span>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {["CMMC L2", "NERC CIP-007", "IEC 62443-3-3", "NIST 800-82", "10 CFR 73.54", "Zero Trust"].map(t => (
                  <span key={t} className="text-[8px] font-mono border border-red-500/25 bg-red-500/8 text-red-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>

              <a
                href="/guardianposse-grid/zeroclaw"
                className="mt-auto flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-red-500/40 bg-red-500/10 text-red-300 text-xs font-mono font-bold hover:bg-red-500/20 transition-colors"
              >
                Explore Bundle <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* ── Bundle 3: PCM Integration for Critical Infrastructure ───── */}
            <div className="rounded-2xl border border-cyan-500/35 bg-gradient-to-b from-cyan-500/8 to-transparent p-6 flex flex-col">
              <div className="flex items-start gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-cyan-500/15 text-cyan-400 shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[9px] font-mono uppercase tracking-widest text-cyan-400/70 mb-0.5">Bundle 03 · Critical Infrastructure</div>
                  <h3 className="text-base font-bold text-cyan-200 leading-tight">End-to-End PCM Integration<br/>for Critical Infrastructure</h3>
                </div>
              </div>

              <p className="text-sm text-muted-foreground leading-relaxed mb-4">
                The Nucleus PCM codec integrated across every critical infrastructure vertical — nuclear,
                maritime, SCADA, financial signal, and embedded RTOS. Tamper-evident govern gates for
                every command class, with self-verifiable HMAC receipts auditors can verify offline.
              </p>

              <div className="space-y-1.5 mb-5 flex-1">
                {[
                  { label: "Nucleus PCM Codec + Integration Testbed", href: "/guardianposse-grid/pcm-testbed" },
                  { label: "GP-RTOS FreeRTOS Governance Core",        href: "/guardianposse-grid/gp-rtos" },
                  { label: "Nuclear RTOS Security Suite",              href: "/guardianposse-grid/nuclear-rtos-security" },
                  { label: "Maritime RTOS + NMEA/VDR Governance",     href: "/guardianposse-grid/aigoverner-rtos-maritime" },
                  { label: "VCG Trade Govern Gate + TGR Receipts",    href: "/guardianposse-grid/vcg-integration" },
                  { label: "OT SCADA Govern Gate + SCART Receipts",   href: "/guardianposse-grid/ot-govern" },
                  { label: "SDK Quickstart — 5-step integration",     href: "/guardianposse-grid/vcg-sdk" },
                  { label: "Live Govern Gate Benchmark",               href: "/guardianposse-grid/govern-benchmark" },
                ].map(({ label, href }) => (
                  <a key={label} href={href} className="flex items-center gap-2 group">
                    <ChevronRight className="w-3 h-3 text-cyan-400/50 shrink-0 group-hover:text-cyan-300 transition-colors" />
                    <span className="text-[11px] text-muted-foreground/80 group-hover:text-foreground transition-colors leading-tight">{label}</span>
                  </a>
                ))}
              </div>

              <div className="flex flex-wrap gap-1.5 mb-4">
                {["FreeRTOS / SafeRTOS", "NERC CIP-007", "IMO SOLAS", "NIST SP 800-82", "IEC 62443", "DO-178C"].map(t => (
                  <span key={t} className="text-[8px] font-mono border border-cyan-500/25 bg-cyan-500/8 text-cyan-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>

              <a
                href="/guardianposse-grid/pcm-testbed"
                className="mt-auto flex items-center justify-center gap-2 w-full py-2.5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 text-cyan-300 text-xs font-mono font-bold hover:bg-cyan-500/20 transition-colors"
              >
                Explore Bundle <ChevronRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* ── GP OS Pi — Live Sovereign Node OS ───────────────────────── */}
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-6 flex flex-col sm:flex-row items-start gap-6">
            <div className="flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2 mb-2">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-[10px] font-mono uppercase tracking-widest font-bold">
                  <span className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" /> GP_RTOS LIVE
                </span>
                <span className="text-[10px] font-mono text-muted-foreground/50 border border-border/30 rounded px-1.5 py-0.5">GP-NP-105 · FAM-GPOS · GP-#1964–#1973</span>
              </div>
              <h3 className="text-base font-bold mb-1.5">GP OS Pi — Sovereign Edge Operating System</h3>
              <p className="text-sm text-muted-foreground leading-relaxed mb-4 max-w-lg">
                A complete 16-phase installer that turns any Raspberry Pi into a sovereign intelligence node. Every GP tool installs in dependency order — GP_RTOS API, Nucleus KISS codec, PCM^RTOS, VeriGate evidence chain, SpiderClaw AI agent, post-quantum layer (ML-KEM-768 + ML-DSA-65), CMMC compliance mesh, FPE harvest node, Guardian QS, Guardian Posse Grid, ARCS self-certification. Generates a CDCR install receipt on completion.
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4">
                {[
                  { label: "16 phases", sub: "end-to-end" },
                  { label: "12 GP tools", sub: "all installed" },
                  { label: "ML-KEM-768", sub: "post-quantum" },
                  { label: "CDCR receipt", sub: "on completion" },
                ].map(({ label, sub }) => (
                  <div key={label} className="rounded-lg border border-emerald-500/20 bg-emerald-500/8 px-3 py-2">
                    <div className="text-xs font-bold text-emerald-300">{label}</div>
                    <div className="text-[10px] text-muted-foreground/60">{sub}</div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {["GP_RTOS API", "Nucleus KISS", "PCM^RTOS", "VeriGate CRTA", "SpiderClaw", "PQ Layer", "CMMC L2", "STIG", "FPE Harvest", "ARCS Cert"].map(t => (
                  <span key={t} className="text-[9px] font-mono border border-emerald-500/20 bg-emerald-500/8 text-emerald-300/70 px-1.5 py-0.5 rounded">{t}</span>
                ))}
              </div>
            </div>
            <div className="shrink-0 flex flex-col gap-2 w-full sm:w-auto">
              <a
                href="/api-server/api/gp-rtos/manifest"
                target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 text-emerald-300 text-xs font-mono font-bold hover:bg-emerald-500/20 transition-colors whitespace-nowrap"
              >
                GP_RTOS Manifest ↗
              </a>
              <a
                href="/api-server/api/gp-rtos/status"
                target="_blank" rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-border/40 bg-card/60 text-muted-foreground text-xs font-mono hover:text-foreground transition-colors whitespace-nowrap"
              >
                Live Status ↗
              </a>
            </div>
          </div>

          {/* Bottom CTA — contact for enterprise pricing */}
          <div className="rounded-2xl border border-border/40 bg-card/60 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <div className="flex items-center gap-2 mb-1">
                <p className="font-bold text-foreground">Enterprise Bundle Pricing</p>
                <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase tracking-widest bg-amber-500/15 border border-amber-500/35 text-amber-400">
                  Beta
                </span>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed max-w-xl">
                Pricing is currently in beta — final tiers and terms are being finalized. Each bundle will be sold as
                an annual enterprise license with source-auditable code, on-prem deploy option, dedicated integration
                support, and a compliance evidence package. Reach out to discuss your use case and be among the first to lock in beta pricing.
              </p>
            </div>
            <a
              href="mailto:hello@kojie.works?subject=Enterprise Bundle Inquiry"
              className="shrink-0 flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              <Zap className="w-4 h-4" /> Request Beta Pricing
            </a>
          </div>
        </section>

        {/* ── Nuclear Decommissioning — Primary Vertical ───────────────────── */}
        <section id="nuclear-vertical" className="space-y-6 scroll-mt-20">
          <div className="flex flex-wrap items-center gap-3 mb-1">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-primary/40 bg-primary/10 text-primary text-[10px] font-mono uppercase tracking-widest font-bold">
              <Atom className="w-3 h-3" /> Primary Vertical
            </span>
            <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground/50">
              MARSSIM · 10 CFR 50/61 · NRC · DOE O 461.1C · GP-PCM-UC-001
            </span>
          </div>

          <div className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/5 to-transparent p-6 sm:p-8">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground mb-2">
              Nuclear Decommissioning — The Complete Compliance Stack
            </h2>
            <p className="text-muted-foreground leading-relaxed max-w-3xl mb-8">
              Forty-plus tools built on a single nuclear ontology — isotopes, instruments, regulations, and survey
              units all resolve through one typed model. From first MARSSIM survey plan to final cost estimate,
              every calculation is regulation-grounded and auditable. This is the vertical where verified AI
              is not optional: tamper-evident audit chains and cryptographic co-location proofs are built in.
            </p>

            {/* Workflow stages */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 mb-8">
              {[
                {
                  stage: "01", label: "Survey Plan", color: "text-cyan-400", border: "border-cyan-500/30", bg: "bg-cyan-500/5",
                  tools: [
                    { label: "MARSSIM WRS / Sign Test", slug: "wrs-calculator" },
                    { label: "Sample Size Calculator", slug: "sample-size-calculator" },
                    { label: "Scan Grid Planner",       slug: "scan-planner" },
                    { label: "Contamination Mapper",    slug: "contamination-mapper" },
                    { label: "Hot Spot Evaluator",      slug: "hotspot-evaluator" },
                  ],
                },
                {
                  stage: "02", label: "Dose Assessment", color: "text-yellow-400", border: "border-yellow-500/30", bg: "bg-yellow-500/5",
                  tools: [
                    { label: "ALARA Dose Budget",       slug: "alara-dose-budget" },
                    { label: "MDA / MDC Calculator",    slug: "mda-calculator" },
                    { label: "Dose Rate & Stay Time",   slug: "dose-rate-stay-time" },
                    { label: "Air Sample Calculator",   slug: "air-sample-calculator" },
                    { label: "DAC Calculator",          slug: "dac-calculator" },
                  ],
                },
                {
                  stage: "03", label: "Characterization", color: "text-orange-400", border: "border-orange-500/30", bg: "bg-orange-500/5",
                  tools: [
                    { label: "DCGL Calculator",          slug: "dcgl-calculator" },
                    { label: "Waste Classification",     slug: "waste-classification" },
                    { label: "NuDat Nuclear Data",       slug: "nudat-lookup" },
                    { label: "Volumetric Activation",    slug: "volumetric-activation-estimator" },
                    { label: "Decay Class Demotion",     slug: "decay-class-demotion" },
                  ],
                },
                {
                  stage: "04", label: "D&D Execution", color: "text-rose-400", border: "border-rose-500/30", bg: "bg-rose-500/5",
                  tools: [
                    { label: "Cutting & Segmentation",   slug: "cutting-segmentation-selector" },
                    { label: "Laser Decon Feasibility",  slug: "laser-decon-feasibility" },
                    { label: "Lead-on-Pipe Shielding",   slug: "lead-on-pipe-calculator" },
                    { label: "TRU Drum H₂ Radiolysis",   slug: "tru-drum-h2-radiolysis" },
                    { label: "Cask Decay Heat",          slug: "cask-decay-heat-thermal" },
                  ],
                },
                {
                  stage: "05", label: "Transport & Close-out", color: "text-violet-400", border: "border-violet-500/30", bg: "bg-violet-500/5",
                  tools: [
                    { label: "Transport Index Calc",     slug: "transport-index-calculator" },
                    { label: "Pu Shipment Reg Map",      slug: "plutonium-shipment-regulatory-map" },
                    { label: "Decom Cost Estimate",      slug: "decom-cost-estimate" },
                    { label: "50.59 Change Screener",    slug: "cfr-5059-screener" },
                    { label: "Groundwater Dose Model",   slug: "groundwater-dose-model" },
                  ],
                },
              ].map((stage) => (
                <div key={stage.stage} className={`rounded-xl border ${stage.border} ${stage.bg} p-4 flex flex-col gap-2`}>
                  <div className="flex items-center gap-2 mb-1">
                    <span className={`text-[9px] font-mono font-bold ${stage.color} border border-current/30 rounded px-1.5 py-0.5`}>
                      {stage.stage}
                    </span>
                    <span className={`text-[10px] font-bold ${stage.color} uppercase tracking-widest`}>{stage.label}</span>
                  </div>
                  <div className="space-y-1.5 flex-1">
                    {stage.tools.map((t) => (
                      <button
                        key={t.slug}
                        onClick={() => nav(t.slug)}
                        className="w-full text-left text-[10px] text-muted-foreground/70 hover:text-foreground transition-colors flex items-center gap-1.5 group"
                      >
                        <span className={`${stage.color} opacity-40 group-hover:opacity-100 transition-opacity text-[8px]`}>›</span>
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Cross-platform CTA row */}
            <div className="flex flex-wrap gap-3 pt-4 border-t border-border/30">
              <a
                href="https://aigoverner.com/guardianposse-grid/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-primary text-primary-foreground px-5 py-2.5 rounded-xl font-bold text-sm hover:bg-primary/90 transition-colors"
              >
                <Radiation className="w-4 h-4" />
                VeriGate Nuclear Testbed — Gap A &amp; Gap B
                <ChevronRight className="w-3.5 h-3.5" />
              </a>
              <a
                href="/guardian-qs/"
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded-xl font-bold text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                Guardian QS — PSDAR &amp; Project Controls
                <ChevronRight className="w-3.5 h-3.5" />
              </a>
              <button
                onClick={() => nav("regulations-library")}
                className="inline-flex items-center gap-2 border border-border px-5 py-2.5 rounded-xl font-bold text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              >
                <BookOpen className="w-4 h-4" />
                NRC Regulations Library
              </button>
            </div>
          </div>
        </section>

        {/* ── 3-Domain Category Showcase ───────────────────────────────────── */}
        <section className="space-y-8">
          <div className="text-center space-y-3">
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground">Tools by Domain</h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              Built for the problems that come up daily on nuclear facilities, electrical project sites, data center builds, industrial automation panels, and civil & structural engineering projects.
            </p>
          </div>

          <div className="space-y-6">
            {CATEGORY_META.map(cat => (
              <div id={cat.key} key={cat.key} className={`rounded-2xl border bg-card bg-gradient-to-br ${cat.glow} ${cat.border} overflow-hidden transition-all duration-300`}>
                {/* Category header — compact, no overwhelming wall of text */}
                <div className="px-5 sm:px-7 pt-6 pb-4 border-b border-border flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className={`p-2.5 rounded-xl ${cat.bg} ${cat.color} w-fit`}>{cat.icon}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className={`text-base sm:text-lg font-bold ${cat.color}`}>{cat.label}</h3>
                      <span className="text-[13px] font-mono text-muted-foreground border border-border rounded-full px-2 py-0.5">{cat.tools.length} tools</span>
                    </div>
                    <p className="text-xs text-muted-foreground font-mono mt-0.5 truncate">{cat.headline}</p>
                  </div>
                </div>

                {/* Long description — collapsed by default; native <details> = accessible + zero JS */}
                <details className="group/desc px-5 sm:px-7 py-2 border-b border-border/40">
                  <summary className={`text-xs font-mono cursor-pointer ${cat.color} hover:underline list-none flex items-center gap-1.5 select-none`}>
                    <span className="inline-block transition-transform group-open/desc:rotate-90">▸</span>
                    <span>What's in here?</span>
                  </summary>
                  <p className="text-sm text-muted-foreground mt-2 leading-relaxed">{cat.desc}</p>
                </details>

                {/* Tool tiles — horizontal scroll-snap rail (Netflix-style) */}
                <div className="px-4 sm:px-6 py-4">
                  <ToolRail ariaLabel={`${cat.label} tools`}>
                    {cat.tools.map(tool => (
                      <button
                        key={tool.slug}
                        onClick={() => nav(tool.slug)}
                        className="w-full h-full flex items-start gap-3 p-3 rounded-xl text-left bg-background/40 hover:bg-foreground/5 border border-border/40 hover:border-border transition-colors group"
                      >
                        <div className={`p-1.5 rounded-lg ${cat.bg} ${cat.color} shrink-0 mt-0.5`}>{tool.icon}</div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors leading-tight">{tool.label}</span>
                            {tool.hot && (
                              <span className={`text-[13px] font-mono uppercase tracking-wide border rounded-full px-1.5 py-0.5 ${cat.badge}`}>popular</span>
                            )}
                            {tool.onlyFree && (
                              <span className="text-[13px] font-mono uppercase tracking-wide border rounded-full px-1.5 py-0.5 text-amber-400 bg-amber-400/10 border-amber-400/30">only free</span>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-1 leading-relaxed line-clamp-3">{tool.desc}</p>
                        </div>
                      </button>
                    ))}
                  </ToolRail>
                </div>

                {/* Automation → AutoSpec crosslink */}
                {cat.key === "mechanical" && (
                  <div className="mx-4 sm:mx-6 mb-5 px-4 py-3 rounded-xl border border-amber-400/25 bg-amber-400/5 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-mono font-bold text-amber-400 uppercase tracking-widest">VFD · SERVO · HARMONICS · BRAKING · MOTION PROFILE → AutoSpec</p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        11 drive & servo calculators built for the same audience — VFD sizing (NEMA MG-1 derating), soft-starter vs VFD selector, inertia ratio / servo match, braking resistor Ω & watt rating, acceleration time, harmonic THD (IEEE 519-2022), panel heat (IEC 60890), robot joint torque (ISO 9283), and trapezoidal motion profile.
                      </p>
                    </div>
                    <a
                      href="/autospec/"
                      className="shrink-0 px-4 py-2 rounded-xl border border-amber-400/30 text-amber-400 text-xs font-mono font-bold hover:bg-amber-400/10 transition-colors whitespace-nowrap self-start sm:self-center"
                    >
                      Open AutoSpec ↗
                    </a>
                  </div>
                )}

                {/* Cybersecurity → GPCybersecurity.com crosslink */}
                {cat.key === "cybersecurity" && (
                  <div className="mx-4 sm:mx-6 mb-5 px-4 py-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-mono font-bold text-emerald-400 uppercase tracking-widest">THREAT INTEL · RED TEAM · PURPLE TEAM · SIEM · CMMC → GPCybersecurity.com</p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        The full GPCybersecurity.com platform — advanced threat intelligence, red/blue/purple team operations, Security Onion + Kali Purple + BlackArch integration, CMMC Level 2 readiness, Sovereign144 math verification, and the complete NIST 800-171 / 800-53 / 800-172 compliance ecosystem.
                      </p>
                    </div>
                    <a
                      href="https://gpcybersecurity.com"
                      target="_blank" rel="noopener noreferrer"
                      className="shrink-0 px-4 py-2 rounded-xl border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold hover:bg-emerald-500/10 transition-colors whitespace-nowrap self-start sm:self-center"
                    >
                      GPCybersecurity.com ↗
                    </a>
                  </div>
                )}

                {/* Innovation Forge → GPCybersecurity.com crosslink */}
                {cat.key === "innovation-forge" && (
                  <div className="mx-4 sm:mx-6 mb-5 px-4 py-3 rounded-xl border border-indigo-400/25 bg-indigo-400/5 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="text-[13px] font-mono font-bold text-indigo-400 uppercase tracking-widest">AI AGENT ORCHESTRA · SOVEREIGN MATH · INNOVATION LAB → GPCybersecurity.com</p>
                      <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                        The full Innovation Forge lives on GPCybersecurity.com — AI agent orchestration, Sovereign144 verified mathematics, full-stack architecture advisory, and the engineering-grade AI toolchain powering Kojie.works. Meta-prompts here are the entry point; the forge is the destination.
                      </p>
                    </div>
                    <a
                      href="https://gpcybersecurity.com"
                      target="_blank" rel="noopener noreferrer"
                      className="shrink-0 px-4 py-2 rounded-xl border border-indigo-400/30 text-indigo-400 text-xs font-mono font-bold hover:bg-indigo-400/10 transition-colors whitespace-nowrap self-start sm:self-center"
                    >
                      Innovation Forge ↗
                    </a>
                  </div>
                )}
              </div>
            ))}

            {/* AutoSpec — sits with the calculator domains since it IS calculators */}
            <div className="rounded-2xl border border-blue-500/20 bg-card bg-gradient-to-br from-blue-500/10 to-transparent overflow-hidden transition-all duration-300">
              <div className="px-5 sm:px-7 pt-6 pb-4 border-b border-blue-500/10 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-400 w-fit">
                  <Cpu className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h3 className="text-base sm:text-lg font-bold text-blue-400">AutoSpec — Industrial Automation & Process Safety</h3>
                  <p className="text-xs text-muted-foreground font-mono mt-0.5">VFD · SERVO · SIL/PFD · LOPA · HAZOP · IEC 60079 · API 521 · PSM · CONTROL VALVE · PID · MOTION</p>
                </div>
                <p className="text-sm text-muted-foreground max-w-sm sm:text-right hidden sm:block">
                  26 physics-first calculators — drives, robotics, harmonic compliance, process safety (ISA-61511, IEC 61508, API 520/521), and hazardous area classification.
                </p>
                <a
                  href="/autospec/"
                  className="shrink-0 px-4 py-2 rounded-xl bg-blue-500/10 border border-blue-500/30 text-blue-400 text-sm font-bold hover:bg-blue-500/20 transition-colors whitespace-nowrap"
                >
                  Launch AutoSpec ↗
                </a>
              </div>
              <p className="text-sm text-muted-foreground px-5 pt-4 pb-1 sm:hidden leading-relaxed">
                26 physics-first calculators — drives, robotics, harmonic compliance, process safety (ISA-61511, IEC 61508, API 520/521), and hazardous area classification.
              </p>

              {/* Motion & Drives */}
              <div className="px-4 sm:px-6 pt-4 pb-1">
                <p className="text-[13px] font-mono font-bold text-blue-400/60 uppercase tracking-widest mb-2">Motion & Drives</p>
                <ToolRail ariaLabel="AutoSpec Motion & Drives tools">
                  {[
                    { href: "/autospec/vfd-sizer",        label: "VFD / Drive Sizer",              desc: "NEMA MG-1 current & kVA with altitude/temp derating",              icon: <Zap className="w-4 h-4" /> },
                    { href: "/autospec/starter-selector",  label: "Soft-Starter vs VFD Selector",   desc: "Application-based recommendation with cost–benefit scoring",       icon: <Layers className="w-4 h-4" /> },
                    { href: "/autospec/accel-time",        label: "Acceleration / Decel Time",       desc: "NEMA MG-1 WK² ramp formula, VFD Hz/s setting, speed profile SVG", icon: <Activity className="w-4 h-4" /> },
                    { href: "/autospec/motor-load",        label: "Motor & Load Calculator",         desc: "Torque, current, efficiency, power factor from nameplate data",    icon: <Activity className="w-4 h-4" /> },
                    { href: "/autospec/inertia",           label: "Inertia / Servo Match",           desc: "Load-to-motor inertia ratio — NEMA & IEC servo sizing",            icon: <Cpu className="w-4 h-4" /> },
                    { href: "/autospec/braking-resistor",  label: "Braking Resistor Sizer",          desc: "Minimum Ω and continuous watt rating from DC bus & duty cycle",    icon: <Flame className="w-4 h-4" /> },
                    { href: "/autospec/harmonic-thd",      label: "Harmonic THD / IEEE 519-2022",    desc: "TDD compliance check, line reactor & multipulse mitigation guide", icon: <Zap className="w-4 h-4" /> },
                    { href: "/autospec/power-factor",      label: "Power Factor Correction",         desc: "Capacitor bank sizing for target PF — IEEE 1459 reactive kVAR",    icon: <TrendingUp className="w-4 h-4" /> },
                    { href: "/autospec/panel-heat",        label: "Panel / Enclosure Heat",          desc: "NEMA 12/4X passive sizing, AC unit BTU/hr — IEC 60890 method",    icon: <Thermometer className="w-4 h-4" /> },
                  ].map(tool => (
                    <a key={tool.href} href={tool.href} className="w-full h-full flex items-start gap-3 p-3 rounded-xl text-left bg-background/40 hover:bg-foreground/5 border border-border/40 hover:border-border transition-colors group">
                      <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">{tool.icon}</div>
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-foreground group-hover:text-blue-400 transition-colors leading-tight block">{tool.label}</span>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-3">{tool.desc}</p>
                      </div>
                    </a>
                  ))}
                </ToolRail>
              </div>

              {/* Robotics & Motion */}
              <div className="px-4 sm:px-6 pt-3 pb-1">
                <p className="text-[13px] font-mono font-bold text-blue-400/60 uppercase tracking-widest mb-2">Robotics & Motion</p>
                <ToolRail ariaLabel="AutoSpec Robotics & Motion tools">
                  {[
                    { href: "/autospec/robot-joint",          label: "Robot Joint Torque",              desc: "Gravity + inertial torque demand per axis — ISO 9283 method",                                                    icon: <Cpu className="w-4 h-4" /> },
                    { href: "/autospec/motion-profile",        label: "Trapezoidal Motion Profile",      desc: "Move time, peak velocity, acceleration distance, torque RMS",                                                     icon: <TrendingUp className="w-4 h-4" /> },
                    { href: "/autospec/robot-safety-distance", label: "ISO 13855 Safety Distance",       desc: "Min safety device placement for light curtains, scanners, and mats — ISO 13855:2010",                             icon: <ShieldCheck className="w-4 h-4" /> },
                    { href: "/autospec/cobot-pfl",             label: "Cobot PFL Checker",               desc: "ISO/TS 15066 power & force limiting — transient and quasi-static contact force vs. biomechanical limits by body region", icon: <Shield className="w-4 h-4" /> },
                  ].map(tool => (
                    <a key={tool.href} href={tool.href} className="w-full h-full flex items-start gap-3 p-3 rounded-xl text-left bg-background/40 hover:bg-foreground/5 border border-border/40 hover:border-border transition-colors group">
                      <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">{tool.icon}</div>
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-foreground group-hover:text-blue-400 transition-colors leading-tight block">{tool.label}</span>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-3">{tool.desc}</p>
                      </div>
                    </a>
                  ))}
                </ToolRail>
              </div>

              {/* Process Control & Safety */}
              <div className="px-4 sm:px-6 pt-3 pb-4">
                <p className="text-[13px] font-mono font-bold text-blue-400/60 uppercase tracking-widest mb-2">Process Control & Functional Safety</p>
                <ToolRail ariaLabel="AutoSpec Process Control & Functional Safety tools">
                  {[
                    { href: "/autospec/pid-tuning",          label: "PID Loop Tuning",                     desc: "FOPDT step-test → Z-N, Cohen-Coon, IMC, SIMC — DCS/PLC parameter translation",                                   icon: <Settings className="w-4 h-4" /> },
                    { href: "/autospec/control-valve-cv",    label: "Control Valve Cv Sizing",             desc: "ANSI/ISA 75.01 liquid, gas & steam sizing · choked flow detection · standard Cv selection",                       icon: <Gauge className="w-4 h-4" /> },
                    { href: "/autospec/sil-pfd",             label: "SIL / PFD Calculator",                desc: "ISA-61511 PFDavg per channel · 1oo1/1oo2/2oo3 voting · RRF · architectural constraints",                         icon: <ShieldCheck className="w-4 h-4" /> },
                    { href: "/autospec/lopa",                label: "LOPA — Layer of Protection Analysis", desc: "ISA-61511 §9 initiating event frequency × IPL credits → required SIF PFD & SIL determination",                    icon: <Layers className="w-4 h-4" /> },
                    { href: "/autospec/alarm-rationalization",label: "Alarm Rationalization",              desc: "ISA-18.2 alarm priority · process safety time · corrective action · priority distribution audit",                  icon: <Activity className="w-4 h-4" /> },
                    { href: "/autospec/psv-sizing",          label: "PSV / Relief Valve Sizing",           desc: "API 520 Part I gas, steam & liquid sizing · backpressure correction · API orifice letter selection",               icon: <Layers className="w-4 h-4" /> },
                    { href: "/autospec/psm-applicability",   label: "PSM Applicability Checker",           desc: "OSHA 29 CFR 1910.119 · 57-chemical TQ table · 14 mandatory program elements · EPA RMP cross-check",               icon: <ShieldAlert className="w-4 h-4" /> },
                    { href: "/autospec/haz-area-class",      label: "Hazardous Area Classification",       desc: "IEC 60079-10-1 · NEC Art. 500 Division / 505 Zone · gas group · T-class from AIT · ATEX/IECEx EPL",               icon: <Flame className="w-4 h-4" /> },
                    { href: "/autospec/sff-hft",             label: "SFF / HFT Architectural Constraints", desc: "IEC 61508-2 Tables 3 & 4 · Safe Failure Fraction · Hardware Fault Tolerance · max achievable SIL",                icon: <Shield className="w-4 h-4" /> },
                    { href: "/autospec/api521-flare",        label: "API 521 Flare Load & Depressuring",   desc: "API 521 §5.15 fire case Q & vapor rate · §5.4 flare header Mach/momentum check · §5.16 blowdown orifice area",    icon: <Flame className="w-4 h-4" /> },
                    { href: "/autospec/isa106-proc-auto",    label: "ISA-106 Procedural Automation",       desc: "ISA-106.00.01 §5.4 automation mode scoring · process state model validation · ISA-18.2 exception handling matrix", icon: <Settings className="w-4 h-4" /> },
                    { href: "/autospec/iec60079-14-install", label: "IEC 60079-14 Ex Installation",        desc: "IEC 60079-14 Ed. 5 · Ex marking EPL/zone/T-class/gas group · cable gland selection · 55-item inspection checklist",icon: <ShieldCheck className="w-4 h-4" /> },
                    { href: "/autospec/epa-rmp-screening",   label: "EPA RMP / 40 CFR Part 68 Screening",  desc: "40 CFR §68.130 TQ screening · Program 1/2/3 classification · worst-case release qty · ERPG-2 toxic endpoints",      icon: <ShieldAlert className="w-4 h-4" /> },
                  ].map(tool => (
                    <a key={tool.href} href={tool.href} className="w-full h-full flex items-start gap-3 p-3 rounded-xl text-left bg-background/40 hover:bg-foreground/5 border border-border/40 hover:border-border transition-colors group">
                      <div className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 shrink-0 mt-0.5">{tool.icon}</div>
                      <div className="min-w-0">
                        <span className="text-sm font-semibold text-foreground group-hover:text-blue-400 transition-colors leading-tight block">{tool.label}</span>
                        <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed line-clamp-3">{tool.desc}</p>
                      </div>
                    </a>
                  ))}
                </ToolRail>
              </div>
            </div>

          </div>
        </section>

        {/* ── Real Problems We Solve ───────────────────────────────────────── */}
        <ProblemsSection nav={nav} />


        {/* ── AI Vision Intelligence ───────────────────────────────────────── */}
        <section className="space-y-8">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-500/10 border border-orange-500/20 text-orange-400 text-xs font-mono uppercase tracking-widest">
              <Eye className="w-3 h-3" />
              AI Vision Intelligence
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
              95%+ Item Detection from <span className="text-primary">Any Site Photo</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed">
              Single-pass vision misses 15–20% of items. Kojie's tiled grid engine splits every image into overlapping zones,
              assigns each zone to an independent AI agent, then applies precision deduplication — the same approach used in satellite
              imagery analysis, now applied to nuclear facility photography.
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[
              { icon: <Grid3x3 className="w-5 h-5" />, step: "01", label: "Tile Grid", desc: "Image split into N×M overlapping zones (25% overlap)" },
              { icon: <Eye className="w-5 h-5" />, step: "02", label: "4-Agent Scan", desc: "Each tile analyzed independently by GPT-5 & Grok Vision" },
              { icon: <Hash className="w-5 h-5" />, step: "03", label: "Dedup Math", desc: "Edge items counted 0.5× — no double-counting across tile boundaries" },
              { icon: <CheckCircle2 className="w-5 h-5" />, step: "04", label: "Calibrated Output", desc: "Reference objects convert pixel counts to real-world m² / linear m" },
            ].map(s => (
              <div key={s.step} className="p-4 bg-card border border-border rounded-xl space-y-2">
                <div className="flex items-center gap-2">
                  <span className="text-[13px] font-mono text-muted-foreground">{s.step}</span>
                  <div className="p-1.5 rounded-lg bg-primary/10 text-primary">{s.icon}</div>
                </div>
                <p className="text-sm font-bold text-foreground">{s.label}</p>
                <p className="text-xs text-muted-foreground leading-relaxed">{s.desc}</p>
              </div>
            ))}
          </div>

          {/* Worked examples — collapsed on mobile to save space */}
          <div className="grid sm:grid-cols-3 gap-4">
            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-orange-500/10 to-transparent px-5 pt-5 pb-3 border-b border-border">
                <div className="flex items-center gap-2 mb-1">
                  <ScanLine className="w-4 h-4 text-orange-400" />
                  <span className="text-xs font-mono text-orange-400 uppercase tracking-wider">Panoramic OCR</span>
                </div>
                <p className="text-sm font-bold text-foreground">Room 2013 — Hot Cell 360° Survey</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">2×6 tile grid · 12 zones · 28 sec</p>
              </div>
              <div className="p-5 flex-1 space-y-3 font-mono text-xs">
                <div className="space-y-1.5">
                  <p className="text-muted-foreground uppercase tracking-wider text-[13px]">Extracted fields</p>
                  {[
                    { label: "Room numbers",     value: "Rm 2013, Rm 2013-A",      ok: true },
                    { label: "Rad postings",     value: "HIGH RADIATION × 3",      ok: true },
                    { label: "DCGL reading",     value: "4,820 dpm/100cm² (C-14)", ok: true },
                    { label: "Survey date",      value: "2026-03-18",              ok: true },
                    { label: "RPS signature",    value: "R. Collins / CFS",        ok: true },
                    { label: "Hazard label",     value: "CONTAMINATION — NE corner",warn: true },
                  ].map(row => (
                    <div key={row.label} className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">{row.label}</span>
                      <span className={`text-right ${row.warn ? "text-orange-400" : "text-primary"}`}>{row.value}</span>
                    </div>
                  ))}
                </div>
                <div className="pt-2 border-t border-border flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-green-400" />
                  <span className="text-green-400">Sovereign 144 hash signed</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-primary/10 to-transparent px-5 pt-5 pb-3 border-b border-border">
                <div className="flex items-center gap-2 mb-1">
                  <Grid3x3 className="w-4 h-4 text-primary" />
                  <span className="text-xs font-mono text-primary uppercase tracking-wider">Tiled Quantity Takeoff</span>
                </div>
                <p className="text-sm font-bold text-foreground">Level 2 — Survey Sample Points</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">2×3 grid · 6 tiles · 4 agents per tile</p>
              </div>
              <div className="p-5 flex-1 space-y-3 font-mono text-xs">
                <div className="space-y-1.5">
                  <p className="text-muted-foreground uppercase tracking-wider text-[13px]">Agent results</p>
                  {[
                    { agent: "SecuritySentinel", count: 47, conf: "91%" },
                    { agent: "AiOracle",         count: 49, conf: "94%" },
                    { agent: "DataWizard",       count: 46, conf: "88%" },
                    { agent: "ComplianceChief",  count: 48, conf: "90%" },
                  ].map(a => (
                    <div key={a.agent} className="flex items-center justify-between">
                      <span className="text-muted-foreground">{a.agent}</span>
                      <span className="text-foreground">{a.count} pts · {a.conf}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-primary/10 border border-primary/20 px-3 py-2 space-y-0.5">
                  <div className="flex justify-between"><span className="text-muted-foreground">Consensus</span><span className="text-primary font-bold">47.5 pts</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">Agreement</span><span className="text-green-400">STRONG · σ=1.3</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">vs single-pass</span><span className="text-orange-400">+11 found</span></div>
                </div>
                <div className="flex items-center gap-1.5">
                  <AlertTriangle className="w-3 h-3 text-orange-400" />
                  <span className="text-orange-400">2 uncovered zones — NCR flagged</span>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card overflow-hidden flex flex-col">
              <div className="bg-gradient-to-r from-secondary/10 to-transparent px-5 pt-5 pb-3 border-b border-border">
                <div className="flex items-center gap-2 mb-1">
                  <ArrowRightLeft className="w-4 h-4 text-secondary" />
                  <span className="text-xs font-mono text-secondary uppercase tracking-wider">Before / After Delta</span>
                </div>
                <p className="text-sm font-bold text-foreground">Phase 1→2 Decon Progress</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">Parallel tiled analysis · 56 sec total</p>
              </div>
              <div className="p-5 flex-1 space-y-3 font-mono text-xs">
                <div className="space-y-1.5">
                  <p className="text-muted-foreground uppercase tracking-wider text-[13px]">Quantity delta</p>
                  {[
                    { label: "Before (Phase 1)", value: "241 decon items",  neutral: true },
                    { label: "After (Phase 2)",  value: "147 items removed", ok: true },
                    { label: "Δ Progress",        value: "+61.0% complete",  ok: true },
                    { label: "Tile agreement",    value: "HIGH · σ²=1.8",   ok: true },
                  ].map(row => (
                    <div key={row.label} className="flex items-start justify-between gap-2">
                      <span className="text-muted-foreground shrink-0">{row.label}</span>
                      <span className={row.ok ? "text-green-400" : "text-foreground"}>{row.value}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-orange-500/10 border border-orange-500/20 px-3 py-2">
                  <div className="flex items-start gap-1.5">
                    <AlertTriangle className="w-3 h-3 text-orange-400 mt-0.5 shrink-0" />
                    <span className="text-orange-400">ComplianceChief: missing radiation area sign — NCR auto-triggered</span>
                  </div>
                </div>
                <div className="pt-1 border-t border-border flex items-center gap-1.5">
                  <CheckCircle2 className="w-3 h-3 text-primary" />
                  <span className="text-primary">Claim evidence: S144-TILE-A3F8…</span>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5 sm:p-6 flex flex-col sm:flex-row items-center gap-5 sm:gap-6 text-center sm:text-left">
            <div className="shrink-0 w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center">
              <span className="text-xl sm:text-2xl font-display font-bold text-primary">95%</span>
            </div>
            <div className="flex-1">
              <p className="font-bold text-foreground text-base sm:text-lg">Recall accuracy with tiled analysis</p>
              <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                Standard single-pass vision achieves ~75–80% recall on complex site photography.
                Kojie's tiled grid engine matches purpose-trained YOLO models on general imagery — without needing a labeled training dataset.
                Each result is Sovereign 144 verified and admissible as NRC progress claim evidence.
              </p>
            </div>
            <a href={PLATFORM_URL} className="shrink-0 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity whitespace-nowrap">
              Try It Free →
            </a>
          </div>
        </section>

        {/* ── Free Account Benefits ────────────────────────────────────────── */}
        <section className="space-y-8">
          <div className="text-center space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-primary text-xs font-mono uppercase tracking-widest">
              <Zap className="w-3 h-3" />
              Free Account — Unlock Everything
            </div>
            <h2 className="text-2xl sm:text-3xl font-display font-bold text-foreground">
              {TOOL_COUNT} Calculators Are <span className="text-primary">Just the Start</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto leading-relaxed text-sm sm:text-base">
              No credit card. No paywall. Just your email — and you unlock the full Guardian Posse nuclear
              D&D project management platform on top of every free calculator you already use.
            </p>
          </div>

          <div className="grid sm:grid-cols-2 gap-5">
            {/* No account column */}
            <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-2 h-2 rounded-full bg-muted-foreground/60" />
                <span className="text-xs font-bold text-muted-foreground uppercase tracking-widest">No Account Needed</span>
              </div>
              <ul className="space-y-2.5">
                {[
                  `${TOOL_COUNT} free engineering calculators`,
                  "19 engineering domains — Nuclear, Electrical, SCADA, Mechanical, Civil, Construction, Data Center, Software & more",
                  "Live API data — USGS, IAEA NuDat, EIA, NIST",
                  "Peer-reviewed formulas built by licensed engineers",
                  "Zero login · Zero paywall · Zero credit card",
                ].map(item => (
                  <li key={item} className="flex items-start gap-2.5 text-sm text-muted-foreground">
                    <CheckCircle2 className="w-4 h-4 text-muted-foreground/40 shrink-0 mt-0.5" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            {/* Free account column */}
            <div className="rounded-2xl border border-primary/30 bg-gradient-to-br from-primary/10 to-primary/5 p-5 sm:p-6 space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="w-2 h-2 rounded-full bg-primary" />
                <span className="text-xs font-bold text-primary uppercase tracking-widest">Free Account — Everything Above, Plus:</span>
              </div>
              <ul className="space-y-2.5">
                {[
                  { icon: <Camera className="w-4 h-4" />, text: "AI photo analysis — tiled 4-agent vision, 95%+ item recall from any site photo" },
                  { icon: <TrendingUp className="w-4 h-4" />, text: "Advanced project management — D&D phases, timelines, milestones & baselines" },
                  { icon: <Shield className="w-4 h-4" />, text: "MARSSIM survey management — FSS field records formatted for NRC submission" },
                  { icon: <Zap className="w-4 h-4" />, text: "ALARA dose tracking — worker exposure records per 10 CFR 20" },
                  { icon: <Activity className="w-4 h-4" />, text: "Measurement & Bill of Quantities — field takeoffs directly linked to progress claims" },
                  { icon: <ShieldAlert className="w-4 h-4" />, text: "Risk Register & Monte Carlo — cost & schedule exposure with residual heat map" },
                  { icon: <Network className="w-4 h-4" />, text: "Supply Chain Intelligence — vendor tracking & procurement visibility" },
                  { icon: <FileText className="w-4 h-4" />, text: "Progress Claims — NRC-admissible, Sovereign 144 crypto-signed at every step" },
                  { icon: <MessageSquare className="w-4 h-4" />, text: "Ask Agent Focus Group — 4-AI consensus answers scoped to your project data" },
                ].map(item => (
                  <li key={item.text} className="flex items-start gap-2.5 text-sm text-foreground">
                    <span className="text-primary shrink-0 mt-0.5">{item.icon}</span>
                    {item.text}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="text-center space-y-2">
            <a
              href={PLATFORM_URL}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity text-sm sm:text-base"
            >
              Create Your Free Account →
            </a>
            <p className="text-xs text-muted-foreground">Takes 60 seconds · No credit card · Cancel anytime</p>
          </div>
        </section>

        {/* ── Featured Blog ────────────────────────────────────────────────── */}
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground">Latest Articles</h2>
            <button onClick={() => nav("/blog")} className="text-primary text-sm hover:underline flex items-center gap-1">
              View all 57 <ChevronRight className="w-3 h-3" />
            </button>
          </div>
          <div className="grid sm:grid-cols-3 gap-4">
            {[
              { slug: "nrc-fss-report-rai-prevention",      title: "5 Reasons the NRC Sends RAIs on FSS Reports — and How to Prevent Each One", cat: "Regulatory Guidance" },
              { slug: "minimum-detectable-concentration-nuclear", title: "MDC Calculator for MARSSIM: Field Instrument Detection Limits Explained", cat: "Technical Guide" },
              { slug: "marssim-survey-unit-classification",  title: "Survey Unit Classification: How to Get Class 1, 2, and 3 Right",           cat: "Technical Guide" },
            ].map(post => (
              <button
                key={post.slug}
                onClick={() => nav(`/blog/${post.slug}`)}
                className="text-left p-4 sm:p-5 bg-card border border-border rounded-xl hover:border-primary/30 transition-colors group"
              >
                <span className="text-[13px] font-mono text-primary uppercase tracking-wider">{post.cat}</span>
                <h3 className="text-sm font-bold text-foreground mt-2 leading-snug group-hover:text-primary transition-colors">{post.title}</h3>
                <div className="flex items-center gap-1 mt-3 text-xs text-muted-foreground">
                  <FileText className="w-3 h-3" />
                  <span>Read article →</span>
                </div>
              </button>
            ))}
          </div>
        </section>

        {/* ── MARSSIM Platform CTA ─────────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-2xl border border-primary/20 bg-card p-8 sm:p-10 text-center">
          <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-secondary/5" />
          <div className="relative space-y-4">
            <div className="flex justify-center">
              <div className="w-12 h-12 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center">
                <Shield className="w-6 h-6 text-primary" />
              </div>
            </div>
            <h2 className="text-xl sm:text-2xl font-display font-bold text-foreground">Ready for the Full Platform?</h2>
            <p className="text-muted-foreground max-w-xl mx-auto leading-relaxed text-sm sm:text-base">
              Guardian Posse is the world's first AI-powered MARSSIM survey management and quantity surveying platform for nuclear decommissioning.
              4-agent consensus, Sovereign 144 verification, and full regulatory reporting for NRC and KDHE.
            </p>
            <div className="flex flex-col sm:flex-row justify-center gap-3 pt-2">
              <a
                href={PLATFORM_URL}
                className="px-6 py-3 rounded-xl bg-primary text-primary-foreground font-bold hover:opacity-90 transition-opacity text-sm sm:text-base"
              >
                Access Guardian Posse →
              </a>
              <button
                onClick={() => nav("/math-verification")}
                className="px-6 py-3 rounded-xl border border-primary/40 text-primary hover:bg-primary/10 transition-colors text-sm sm:text-base font-semibold"
              >
                See the Verification Math →
              </button>
              <button
                onClick={() => nav("/audit-trail")}
                className="px-6 py-3 rounded-xl border border-amber-400/40 text-amber-400 hover:bg-amber-400/10 transition-colors text-sm sm:text-base font-semibold"
              >
                See the Audit Chain →
              </button>
              <button
                onClick={() => nav("/marssim-software")}
                className="px-6 py-3 rounded-xl border border-border text-foreground hover:border-primary/50 transition-colors text-sm sm:text-base"
              >
                Learn More About the Platform
              </button>
            </div>
          </div>
        </section>

        {/* ── Family · Mission & Team ──────────────────────────────────────── */}
        <section className="relative overflow-hidden rounded-2xl border border-amber-500/20 bg-gradient-to-br from-amber-950/20 via-card to-card p-8 sm:p-10">
          <div className="absolute top-0 right-0 w-64 h-48 bg-amber-500/5 blur-[80px] pointer-events-none" />
          <div className="relative z-10 flex flex-col md:flex-row items-start md:items-center gap-8">
            {/* Left — mission text */}
            <div className="flex-1 min-w-0">
              <div className="inline-flex items-center gap-2 mb-3 px-3 py-1 rounded-full border border-amber-500/30 bg-amber-500/10 text-xs font-mono uppercase tracking-widest text-amber-300">
                🔥 Family · Mission &amp; Team
              </div>
              <h2 className="text-xl sm:text-2xl font-bold mb-2 leading-tight">
                We Don't Just Build Tools.{" "}
                <span className="text-amber-400">We Protect the People Who Use Them.</span>
              </h2>
              <p className="text-muted-foreground text-sm leading-relaxed mb-5 max-w-xl">
                Guardian Posse is a family — 4 human crew members and 24 AI agents unified around a single mission: prove that AI governance can be honest, cryptographic, and human-rooted. Every patent, every receipt chain, every proof is authored by people who care.
              </p>
              <div className="flex flex-wrap gap-3">
                <a
                  href="/family"
                  className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-500 text-black font-bold rounded-xl hover:bg-amber-400 transition-all uppercase tracking-wide text-sm shadow-[0_0_20px_rgba(245,158,11,0.2)]"
                >
                  Meet the Family
                </a>
                <a
                  href="/team"
                  className="inline-flex items-center gap-2 px-5 py-2.5 border border-amber-500/30 bg-amber-500/5 text-amber-300 font-bold rounded-xl hover:bg-amber-500/10 transition-all uppercase tracking-wide text-sm"
                >
                  Team Capability Matrix
                </a>
              </div>
            </div>
            {/* Right — crew snapshot */}
            <div className="shrink-0 grid grid-cols-2 gap-2 w-full md:w-56">
              {[
                { name: "Kojie Collins", role: "CEO & Founder" },
                { name: "Travis Taylor", role: "President & CIO" },
                { name: "Greg Hyatt", role: "COO · Web & App Dev" },
                { name: "Jeremy Millen", role: "Dir. Operations · EW" },
              ].map(m => (
                <div key={m.name} className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2.5">
                  <div className="text-xs font-bold text-foreground leading-tight">{m.name}</div>
                  <div className="text-[10px] text-amber-400/80 font-mono mt-0.5 leading-tight">{m.role}</div>
                </div>
              ))}
              <div className="col-span-2 rounded-lg border border-border bg-muted/5 px-3 py-2 text-center">
                <span className="text-xs font-mono text-muted-foreground">+ 20 Hive Mind AI Agents</span>
              </div>
            </div>
          </div>
        </section>

        {/* ── Lead Capture ─────────────────────────────────────────────────── */}
        <section>
          <LeadCaptureForm source="home" />
        </section>

      </div>
    </>
  );
}
