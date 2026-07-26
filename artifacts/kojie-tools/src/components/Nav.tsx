import { useLocation } from "wouter";
import { useState, useRef, useEffect } from "react";
import { Menu, X, Zap, ChevronDown, Search } from "lucide-react";
import { PLATFORM_URL } from "@/lib/platform";

export const CATEGORIES = [
  {
    key: "nuclear",
    label: "NUCLEAR",
    fullLabel: "Nuclear Decommissioning",
    twoCol: true,
    tools: [
      { label: "RP Knowledge Base",        path: "/rp",                            desc: "Searchable glossary + section reader for LANL P121 and the growing RP regulatory corpus · acronyms · dose standards · ALARA · posting rules · sourced citations" },
      { label: "Hot Cell Decommissioning", path: "/hot-cell-decommissioning",       desc: "SERVICE LINE — pure-beta C-14/H-3, Class 1 FSS, activation in shielding, PSDAR — math-receipted" },
      { label: "Lead-on-Pipe / Pump Load",  path: "/lead-on-pipe-calculator",       desc: "RadCon ↔ Engineering bridge — hanger spacing, rod size, pump nozzle check · ASME B31.1 · MSS SP-58 · API 610" },
      { label: "NDA Report Builder",         path: "/nda-report",                    desc: "Gamma-spec → isotope ID → activity → MDA → 10 CFR 61.55 class → A1/A2 transport · sha256 .md report" },
      { label: "Smear / Swipe Rollup",       path: "/smear-rollup",                  desc: "Survey-unit rollup · 30+ smears · 10 CFR 835 App D · MARSSIM coverage · sha256 .md report" },
      { label: "Contamination Area Mapper",  path: "/contamination-mapper",          desc: "2-D grid → cell-by-cell area classification · posting list · 10 CFR 20.1003 + 835.603 · sha256 .md" },
      { label: "ALARA Job Dose Budget",      path: "/alara-dose-budget",             desc: "Collective person-mrem vs goal · NRC RG 8.10 action tiers · variance · sha256 .md" },
      { label: "RWP Builder",                path: "/rwp-builder",                   desc: "Radiation Work Permit · all 8 DOE-STD-1098 §3.7 elements · auto compliance flags · sha256 .md" },
      { label: "DCGL Calculator",          path: "/dcgl-calculator",               desc: "Pass/fail vs DCGL_W · 10 CFR 20.1402" },
      { label: "WRS / Sign Test",           path: "/wrs-calculator",                desc: "MARSSIM Wilcoxon Rank Sum clearance" },
      { label: "Sample Size Calc",          path: "/sample-size-calculator",        desc: "N_min from survey unit area + DCGL" },
      { label: "MDA / MDC Calculator",      path: "/mda-calculator",                desc: "Min. Detectable Activity — Currie method" },
      { label: "ALARA Dose Estimator",      path: "/alara-calculator",              desc: "Annual dose vs 10 CFR 20 limits" },
      { label: "DAC Calculator",            path: "/dac-calculator",                desc: "Airborne conc. limits — 10 CFR 20 App. B" },
      { label: "Air Sample Report",         path: "/air-sample-calculator",         desc: "Flow → volume → CPM → activity → DAC-hrs" },
      { label: "Smear Analysis",            path: "/smear-analysis-calculator",     desc: "Swipe counts → dpm/100cm² → 10 CFR 835 pass/fail" },
      { label: "Smear → Waste Class",      path: "/smear-converter",               desc: "dpm/100cm² → Ci/m³ → 10 CFR 61 Class A/B/C · feeds from Smear Analysis" },
      { label: "Dose Rate & Stay Time",     path: "/dose-rate-stay-time",           desc: "ISL · stay time · 10 CFR 835.603 area posting" },
      { label: "Sum of Fractions",          path: "/sum-of-fractions",              desc: "Multi-isotope MARSSIM clearance" },
      { label: "Waste Classification",      path: "/waste-classification",          desc: "LLW Class A/B/C · 10 CFR 61.55" },
      { label: "Point & Line Source",         path: "/source-geometry-calculator",    desc: "Γ × A / r² · line source geometry · 30+ medical & D&D isotopes" },
      { label: "NuDat Live Database",       path: "/nudat-lookup",                  desc: "Live IAEA/ENSDF · 3,300+ nuclides · half-lives · gammas · Γ constant" },
      { label: "Radioactive Decay",         path: "/radioactive-decay-calculator",  desc: "A(t) = A₀e^(−λt) · 40+ nuclides" },
      { label: "Radiation Unit Converter",  path: "/radiation-unit-converter",      desc: "mrem ↔ µSv ↔ R ↔ Bq ↔ dpm ↔ pCi" },
      { label: "Specific Activity",         path: "/specific-activity-calculator",  desc: "Ci/g · Bq/g for any radionuclide" },
      { label: "Shielding Calculator",      path: "/shielding-calculator",          desc: "HVL/TVL — Pb, concrete, steel, water" },
      { label: "Radiation Shielding",       path: "/radiation-shielding-calculator",desc: "Buildup factor · point source, slab" },
      { label: "Hot Spot Evaluator",        path: "/hotspot-evaluator",             desc: "MARSSIM §8.5 EMC area-weighted Z-score" },
      { label: "Scan Grid Planner",         path: "/scan-planner",                  desc: "MARSSIM scan spacing + coverage fraction" },
      { label: "Radioactive Storage",       path: "/decay-storage",                 desc: "Decay-in-storage — NRC exempt release" },
      { label: "Data Normalizer",           path: "/data-normalizer",               desc: "Lab CSV → net dpm/100cm² + DCGL check" },
      { label: "Decon Method Selector",     path: "/decon-method-selector",         desc: "Required DF → recommended technique" },
      { label: "Groundwater Dose Model",   path: "/groundwater-dose-model",        desc: "Soil → leachate → well dose · RESRAD · NUREG-1757" },
      { label: "Reactor Water-Cleaning Sizer", path: "/reactor-water-sizing",      desc: "How many reactors to clean water → ZLD · seawater/brackish RO · high-salinity hot-brine thermal (MED/MVC) · hot-brine heat credit · kWh/m³ energy balance · micro/SMR/PWR" },
      { label: "Brine Mineral & Li Recovery", path: "/brine-mineral-recovery",      desc: "Byproduct value of brine/ZLD concentrate · lithium (LCE), Mg, K, B · recoverable mass + revenue · desal / geothermal / produced water" },
      { label: "Soil & GW Remediation Screener", path: "/soil-gw-remediation",       desc: "Contaminated-site cleanup scoping · TCE / chlorinated VOC · soil volume/mass · excavation+disposal cost · GW plume + pump-and-treat · remedy hint (SVE/ISCO/P&T)" },
      { label: "Geothermal Directional Drilling", path: "/geothermal-directional-drilling", desc: "Build-and-hold well geometry · MD / TVD · horizontal displacement · dogleg severity (DLS) · build radius · geothermal gradient → bottom-hole temp → thermal MWth + electrical MWe" },
      { label: "Decom Cost Estimate",      path: "/decom-cost-estimate",           desc: "10 CFR 50.75 · NUREG/CR-6174 WBS cost estimator" },
      { label: "50.59 Change Screener",    path: "/cfr-5059-screener",             desc: "10 CFR 50.59 — 8-criterion LAR vs. NLAR evaluation" },
      { label: "NFPA 72 Detector Spacing", path: "/nfpa72-detector-spacing",        desc: "Spot heat & smoke — NFPA 72 Table 17.6.3.5.1 · 10 CFR 50 App. R" },
      { label: "Confined Space Classifier", path: "/confined-space-classifier",     desc: "OSHA 1910.146 — PRCS vs. NPCS · atmospheric monitoring · permit checklist" },
      { label: "Drum Atmosphere O₂ / CO₂ Screen", path: "/drum-atmosphere-o2-co2", desc: "α-radiolytic O₂ depletion & CO₂ build-up in sealed TRU drums · DOE-STD-5506 G-values · drum gas balance steady-state / linear-depletion · 29 CFR 1910.146 PRCS (19.5% / 16% O₂; 0.5% / 4% CO₂ IDLH) · NIOSH 87-113 · NFPA 350 · confined-space entry planning" },
      { label: "Fissile-Mass Criticality Screen", path: "/fissile-mass-criticality-screen", desc: "ANSI/ANS-8.1 Table 1 single-parameter subcritical limits · mass / cyl Ø / slab t / volume / conc. SOF · Pu-239 / Pu-241 / U-235 / U-233 · 0.8 design margin (ANSI/ANS-8.19) · 10 CFR 71.55 / 71.59 / 72.124 / 50.68 · LA-10860-MS Paxton & Pruvost" },
      { label: "TRU Drum Radiolytic H₂ Generation", path: "/tru-drum-h2-radiolysis", desc: "α-radiolysis H₂ in sealed TRU drums · DOE-STD-5506 G-values (cellulosic 3.4 / plastic 4.0 / rubber 1.3 / mixed 1.6) · NucFil-013DS / -007 filter release rates · Pu-241→Am-241 ingrowth rising-H₂ regime · WIPP CH-TRAMPAC Rev 4 5 mol% · NFPA 497 LFL 4 vol% · 10 CFR 71.43(d) · NUREG-1609 / 2125" },
      { label: "Cask Decay Heat & Thermal Envelope", path: "/cask-decay-heat-thermal", desc: "Per-nuclide decay heat (ICRP-107 / ORIGEN-S q[W/Bq]) · Pu-241→Am-241 Bateman heat ingrowth · Stefan-Boltzmann + McAdams natural-convection cask surface T · 10 CFR 71.43(g) 50°C · 72.128 / ACI 349 65°C · 72.122(h) 85°C · NRC RG 7.10 · NUREG-1536 · ANSI/ANS-5.1" },
      { label: "Multi-Nuclide Photon Shielding (GP)", path: "/multi-nuclide-shielding", desc: "Point-kernel γ shielding · per-line ICRP-107 lines × NIST XCOM (μ/ρ) × ANSI/ANS-6.4.3 GP buildup · Pb/Fe/concrete/water · inverse-solves thickness for target dose · 10 CFR 20.1601/1602 posting · NCRP 49/151 · IAEA SRS-47 · Trubey 1991" },
      { label: "Decay Class Demotion Solver", path: "/decay-class-demotion", desc: "Year-of-demotion GTCC → Class C → B → A · per-nuclide decay + Pu-241→Am-241 Bateman ingrowth · long-lived controllers flagged at 10,000-yr horizon · 10 CFR 61.55 Tables 1 & 2 · IAEA SRS-44 · NUREG/CR-3474 · EPRI 1015168" },
      { label: "Cutting & Segmentation Selector", path: "/cutting-segmentation-selector", desc: "Plasma · underwater plasma · oxyfuel · AWJ · diamond wire · band saw · EDM · shear ranked by ALARA dose × aerosol × waste × cost · EPRI 1011230 · IAEA-TECDOC-1602 · NUREG/CR-6498 · ANSI Z49.1 · NFPA 51B · 10 CFR 20.1003" },
      { label: "Volumetric Activation Estimator", path: "/volumetric-activation-estimator", desc: "Neutron-activated steel/Inconel/concrete · per-nuclide Bq/g · Co-60 · Ni-63 · Nb-94 · Eu-152/154 · H-3 · 10 CFR 61.55 Class A/B/C screening · NUREG/CR-3474 · IAEA TRS-389 · ASTM E261" },
      { label: "Laser Decon Feasibility (SS)", path: "/laser-decon-feasibility", desc: "Pulsed-fiber laser ablation sizing for stainless · passes · processing time · HEPA waste · ALARA dose savings vs electropolish/bead blast/strippable/chemical · NUREG-1757 V2 · EPRI 3002000590 · IAEA NW-T-1.33 · ASTM E3081 · 10 CFR 20.1402 · ANSI Z136.1 · NFPA 115" },
      { label: "Plutonium Shipment Reg Map", path: "/plutonium-shipment-regulatory-map", desc: "6-question scoping tool · 10 CFR 71 · 49 CFR 173 · 10 CFR 73.20/25/26/27 (Cat-I) · §73.67 (Cat-II/III) · §73.72 advance notice · IAEA SSR-6 · INFCIRC/225 · DOE O 461.1C/461.2 · 10 CFR 110/810 · 10 CFR 74 · ANS-8" },
      { label: "UF₄ Metallothermic Reduction", path: "/uf4-metallothermic-reduction", desc: "Green salt → uranium metal · UF₄ + 2 Mg → U + 2 MgF₂ (Ca alt) · stoichiometric reductant & slag mass · derby yield · reaction enthalpy from ΔH°f · first-order adiabatic temp vs 1132 °C U melting point · enrichment-aware subcritical note" },
      { label: "DUF₆ Deconversion Mass Balance", path: "/duf6-deconversion-mass-balance", desc: "Depleted UF₆ → UF₄ / UO₂ / U₃O₈ + anhydrous HF byproduct · fluorine-conservation mass balance (UF₄ route 2 F → ~114 kg HF/t · oxide routes 6 F → ~341 kg HF/t) · uranium content · reagent demand" },
      { label: "HF Byproduct Hazard Screen", path: "/hf-byproduct-hazard-screen", desc: "Anhydrous HF release → idealized airborne ppm vs OSHA 3 ppm PEL (29 CFR 1910.1000) · NIOSH 6 ppm ceiling · 30 ppm IDLH · storage/material compatibility · acute-toxicity context" },
      { label: "DU Metal Properties — Shielding & Pyrophoricity", path: "/du-metal-properties", desc: "Depleted uranium 19.05 g/cm³ mass↔volume & slab thickness · density vs lead/tungsten/steel · U-238/U-235 specific activity · pyrophoricity handling screen per DOE-HDBK-1081" },
    ],
  },
  {
    key: "datacenter",
    label: "DATA CENTER",
    fullLabel: "Data Center Infrastructure",
    twoCol: true,
    tools: [
      { label: "Grid Feasibility Suite",          path: "/dc-grid-feasibility",           desc: "Can your data center connect to the grid? Capacity · voltage · fault · PF · IEEE 519" },
      { label: "BESS Sizing",                      path: "/bess-sizing",                    desc: "Battery storage MWh · LFP/NMC/NaS/VRFB · C-rate · container count · CapEx" },
      { label: "Direct Liquid Cooling (DLC)",      path: "/direct-liquid-cooling",          desc: "GPU rack kW · H100/H200/GB200 · CDU sizing · GPM · cold plate · RDHX · immersion" },
      { label: "On-Site Power Generation",         path: "/on-site-generation",             desc: "Gas turbine / CCGT / diesel sizing · MMBTU/hr · fuel cost · CO₂ · LCOE" },
      { label: "Water Consumption & TX Rights",    path: "/water-consumption-estimator",    desc: "MGD → acre-feet/yr · TCEQ threshold · Taylor County GCD · WUE metric" },
      { label: "WBGT / Heat Stress",               path: "/wbgt-heat-stress",               desc: "Construction site safety · OSHA/ACGIH work-rest · Abilene TX monthly reference" },
      { label: "Chilled Water System",            path: "/chilled-water-system",           desc: "CHW flow (GPM), pipe sizing, pump TDH & HP from IT load + PUE — hyperscale CHW design" },
      { label: "Cooling Tower Sizing",            path: "/cooling-tower-sizing",           desc: "Tower tons, condenser GPM, cell count, makeup water (GPM & MGD), water balance" },
      { label: "Economizer / Free Cooling",       path: "/economizer-analysis",            desc: "Hours/yr at free cooling, energy savings & payback — waterside, airside, indirect evap" },
      { label: "PUE Calculator",                  path: "/pue-calculator",                desc: "Power usage effectiveness + energy waste $" },
      { label: "Cooling Load Calc",               path: "/dc-cooling-calculator",         desc: "BTU/hr + tons · CRAC/CRAH sizing" },
      { label: "UPS Runtime Calc",                path: "/ups-runtime-calculator",        desc: "Battery Ah + kW → runtime in minutes" },
      { label: "Generator Sizing",                path: "/generator-sizing-calculator",   desc: "kVA + surge factor + fuel tank runtime" },
      { label: "Rack Capacity Planner",           path: "/rack-capacity-planner",         desc: "U space · power vs NEC 80% circuit limit" },
      { label: "Data Center TCO",                 path: "/data-center-tco",               desc: "5-yr total cost per kW: energy, staff, capex · live EIA rates" },
      { label: "Tier Classifier",                 path: "/dc-tier-classifier",            desc: "Uptime Institute Tier I–IV · redundancy gap analysis" },
      { label: "Generator Load Bank Sizing",      path: "/dc-load-bank-sizing",           desc: "NFPA 110 step-load plan · 25%→50%→100% · fuel per step · 72-hr test" },
      { label: "UPS Transfer & Ride-Through",     path: "/ups-transfer-time",             desc: "ITIC/CBEMA compliance · double-conversion vs static bypass · battery bridge" },
      { label: "Commissioning Load Step Planner", path: "/dc-commissioning-planner",      desc: "L3–L5 thermal τ hold times · cooling headroom · step plan · total duration" },
      { label: "Redundancy Sizing (N+1 / 2N)",    path: "/dc-redundancy-sizing",          desc: "Tier II/III/IV UPS + cooling module counts · annual overhead cost" },
      { label: "System Availability & MTBF",      path: "/dc-availability-mtbf",          desc: "MTBF/MTTR → series/parallel availability → Uptime Tier → downtime cost" },
      { label: "Wellhead Gas to Power",            path: "/wellhead-gas-to-power",          desc: "MSCFD + BTU/SCF → MW output · H₂S/CO₂ conditioning · compression · flare-offset CO₂ · gen-set sizing" },
      { label: "Containerized DC Power Balance",   path: "/containerized-dc-power-balance", desc: "Gen MW → rack count → GPU count → TFLOPS → revenue potential · H100/H200/GB200/MI300X" },
      { label: "Gas Generator Fleet Topology",     path: "/gas-generator-fleet-topology",   desc: "5-way comparison: small/mid/large recip vs turbines · lead time · CapEx · part-load efficiency · backorder alert" },
    ],
  },
  {
    key: "project-controls",
    label: "PROJECT CONTROLS",
    fullLabel: "EVM & Project Controls",
    twoCol: true,
    tools: [
      { label: "EVM Dashboard",             path: "/evm-dashboard",                 desc: "Multi-WP rollup · all 4 EAC methods · CPR report" },
      { label: "Unit Rate & Productivity",  path: "/unit-rate-calculator",          desc: "Tons/hr · sq-ft/day · PI · cost-to-complete · D&D EAC" },
      { label: "EVM Calculator",            path: "/evm-calculator",                desc: "SPI · CPI · EAC · ETC · VAC · TCPI" },
      { label: "TCPI Calculator",           path: "/tcpi-calculator",               desc: "To-Complete Performance Index" },
      { label: "EAC Method Selector",       path: "/eac-calculator",                desc: "4 EAC forecasting methods compared" },
      { label: "Float Burn Rate",           path: "/float-burn-rate",               desc: "Float consumption rate + days to zero float" },
      { label: "Schedule Compression",      path: "/schedule-compression",          desc: "Crashing vs fast-tracking trade-off" },
      { label: "S-Curve Generator",         path: "/s-curve-generator",             desc: "Planned vs actual · EVM-ready baseline" },
      { label: "Labor Rate / Burden",       path: "/labor-rate-calculator",         desc: "Fully burdened wage rate with overhead" },
      { label: "Timeline Estimator",        path: "/timeline-estimator",            desc: "Phase duration from scope + crew size" },
      { label: "Baseline Comparison",        path: "/baseline-comparison",           desc: "Compare CSV · XER · XLSX · PDF baselines · structured diff" },
      { label: "Risk Register & Monte Carlo", path: "/risk-register",               desc: "P×I matrix · EV · P50/P80/P90 contingency · ISO 31000" },
      { label: "Project Status Report",     path: "/project-status-report",         desc: "RAG by dimension · EVM roll-up by WBS · DCMA 14-pt" },
      { label: "Three-Point PERT Estimate", path: "/three-point-estimate",          desc: "PERT/Triangular · P10–P90 distribution · CLT roll-up" },
      { label: "Change Control Register",   path: "/change-control",                desc: "CCB log · revised BAC · approval authority matrix · DOE O 413.3B" },
      { label: "Config Management Register", path: "/config-management",            desc: "CI baseline tracking · ECN log · NQA-1 · 10 CFR 50 App B" },
      { label: "Calc Report Builder",       path: "/report-builder",                desc: "Multi-discipline calcs → one printable package" },
      { label: "Project Workspace",         path: "/project-workspace",             desc: "Save + organize calcs by project · exportable JSON" },
    ],
  },
  {
    key: "ogp",
    label: "OIL & GAS",
    fullLabel: "Oil, Gas, Process & Pipefitting",
    twoCol: false,
    tools: [
      { header: "OIL, GAS & PROCESS" } as any,
      { label: "HAZOP Deviation Worksheet", path: "/hazop-worksheet",               desc: "IEC 61882 guideword × parameter matrix · severity × likelihood · action tracking" },
      { label: "Bow-Tie Risk Analyzer",     path: "/bow-tie-analyzer",              desc: "Threats → prevention barriers → top event → mitigation barriers → consequences" },
      { label: "API 754 Incident Classifier",path: "/api-754-classifier",           desc: "Process safety event tier classification · Tier 1–4 thresholds · reporting timelines" },
      { label: "Pipeline Pressure Drop",    path: "/pipeline-pressure-drop",        desc: "Darcy-Weisbach ΔP · Churchill friction factor" },
      { label: "Pump BHP / Motor HP",       path: "/pump-calculator",               desc: "Centrifugal BHP, motor HP, specific speed" },
      { label: "Compressor Power",          path: "/compressor-calculator",         desc: "Adiabatic BHP, discharge temp, stage count" },
      { label: "ASME B31.3 Wall Thickness", path: "/pipe-wall-thickness",           desc: "Min wall · CA · mill tolerance · MAWP" },
      { label: "DP Flow Calculator",        path: "/dp-flow-calculator",            desc: "ΔP → volumetric flow · ISO 5167 orifice" },
      { label: "H₂S Safety Zones",         path: "/h2s-safety-calculator",         desc: "OSHA PEL · ACGIH TLV · IDLH · LEL · dilution CFM" },
      { label: "PSV Sizing — API 520",      path: "/psv-sizing",                    desc: "Required orifice area · gas, vapor & liquid · D–T designation" },
      { label: "API Gravity & Density",     path: "/api-gravity-converter",         desc: "°API ↔ SG ↔ lb/gal ↔ kg/m³ · crude classification · temp correction" },
      { label: "Gas Z-Factor (Hall-Y)",     path: "/gas-z-factor",                  desc: "Real gas compressibility · Hall-Yarborough · Wichert-Aziz H₂S/CO₂ · Bg" },
      { label: "Steam Pipe Sizing",         path: "/steam-pipe-sizing",             desc: "ASME B31.1/B31.3 · NPS from mass flow · velocity limits · Darcy-Weisbach ΔP" },
      { header: "PIPEFITTERS & PLUMBERS" } as any,
      { label: "Rolling Offset Calculator",    path: "/pipefitter-rolling-offset",   desc: "True offset · travel · run for 22½°/30°/45°/60° fittings — rise + spread to pipe cut length" },
      { label: "Pipe Slope / Grade",           path: "/pipefitter-pipe-slope",       desc: "Total drop · slope % · ratio · IPC minimum slope code check · Manning's half-full velocity" },
      { label: "Fitting Makeup & Spool Length",path: "/pipefitter-fitting-makeup",   desc: "NPT thread engagement · center-to-face dimensions · cut pipe length from C-to-C measurements" },
      { label: "Water Supply Pipe Sizing",     path: "/pipefitter-pipe-sizing",      desc: "Hunter's method: fixture units → design GPM → copper type L pipe size (velocity + head loss)" },
      { label: "Pipe Offset Calculator",       path: "/pipefitter-pipe-offset",      desc: "Standard and rolling offsets — travel & run for any fitting angle, with all-angle comparison table" },
      { label: "Drain Rough-In Dimensions",    path: "/pipefitter-drain-roughin",    desc: "Toilet/lav/sink/tub rough-in heights · trap arm limits · IPC 2021" },
      { label: "Pipe Hanger Spacing",          path: "/pipefitter-hanger-spacing",   desc: "Max span by material · IPC Table 308.5 · MSS SP-58 hanger types" },
      { label: "Pipe Expansion Loop",          path: "/pipe-expansion-loop",          desc: "ASME B31.1/B31.3 guided cantilever · ΔL thermal growth · L/U/Z-loop leg length" },
    ],
  },
  {
    key: "civil",
    label: "CIVIL & ELECTRICAL",
    fullLabel: "Civil & Electrical Engineers",
    twoCol: true,
    tools: [
      { header: "STRUCTURAL & GEOTECHNICAL" } as any,
      { label: "ASCE 7 Seismic Hazard",    path: "/seismic-hazard",                desc: "Live USGS · Ss, S1, SDS, SD1, SDC · design spectrum · any US site" },
      { label: "Soil Profile — SSURGO",    path: "/soil-profile",                  desc: "Live USDA · horizon texture, Ksat, pH, AWC · any US address" },
      { label: "Soil Bearing Capacity",     path: "/soil-bearing-capacity",         desc: "Terzaghi qu · strip, square, circular footings" },
      { label: "Concrete Mix Design",       path: "/concrete-mix-design",           desc: "ACI 211.1 · w/c → f'c + mix proportions/yd³" },
      { label: "Beam Load & Deflection",    path: "/beam-calculator",               desc: "Simple · cantilever · fixed-fixed · UDL + point" },
      { label: "Steel Section Properties",  path: "/steel-section-properties",      desc: "Ix, Sx, rx · W-shapes + HSS + custom sections" },
      { label: "Column Buckling (AISC 360)",path: "/column-buckling",               desc: "KL/r · Fcr · Pn · φcPn (LRFD) · Pn/Ωc (ASD) — 20 W-shapes + custom" },
      { label: "Retaining Wall Stability",  path: "/retaining-wall",                desc: "Rankine Ka · OT, sliding, bearing + kern check" },
      { label: "Foundation Settlement",     path: "/foundation-settlement",         desc: "Terzaghi consolidation + elastic Si · t50/t90 · NC/OC clay" },
      { label: "Earthwork Cut & Fill",      path: "/earthwork-volume",              desc: "Average-end-area · swell + shrinkage factors" },
      { header: "CIVIL, DRAINAGE & HYDROLOGY" } as any,
      { label: "Manning's Flow Equation",   path: "/mannings-equation",             desc: "Open channel + pipe flow · Q, V, slope" },
      { label: "Hazen-Williams Pipe Size",  path: "/hazen-williams",                desc: "hf, Q, or D · GPM ↔ L/s · water supply" },
      { label: "Precipitation IDF — NOAA",  path: "/precipitation-idf",             desc: "Live NOAA Atlas 14 · design rainfall intensity · Rational Method Q=CiA" },
      { label: "Construction Feasibility",  path: "/construction-feasibility",      desc: "Budget range (low/mid/high), cost/SF, soft costs, schedule — 11 project types · RSMeans" },
      { header: "HVAC" } as any,
      { label: "Duct Sizing — Equal Friction",   path: "/hvac-duct-sizing",         desc: "Round duct diameter · velocity · rect equivalent from CFM + friction rate — ASHRAE · SMACNA" },
      { label: "Sheet Metal Bend Allowance",     path: "/hvac-bend-allowance",      desc: "BA · BD · flat pattern length · K-factor by material & gauge — SMACNA" },
      { label: "CFM & Air Changes per Hour",     path: "/hvac-cfm-calculator",      desc: "ACH ↔ CFM conversion · room type targets · ASHRAE 62.2 whole-house ventilation" },
      { label: "Duct Static Pressure Loss",      path: "/hvac-duct-pressure-drop",  desc: "Friction loss · SMACNA fitting equivalent lengths · total static pressure" },
      { label: "Refrigerant Saturation Chart",   path: "/hvac-refrigerant-saturation", desc: "Sat temp ↔ pressure · superheat · subcooling · R-410A/R-22/R-32/R-134a/R-454B" },
      { label: "Cooling Load Calculator",        path: "/hvac-cooling-load",        desc: "Manual J simplified · envelope + solar + internal gains → BTU/hr · tons · SHR" },
      { header: "ELECTRICAL" } as any,
      { label: "Arc Flash Calculator",      path: "/arc-flash-calculator",          desc: "NFPA 70E incident energy · PPE category · IEEE 1584-2018" },
      { label: "Fault Current Calc",        path: "/fault-current-calculator",      desc: "Available kA · NEC 110.9 compliance" },
      { label: "Wire Sizing (NEC 310)",     path: "/wire-sizing-calculator",        desc: "AWG from NEC 310.15(B)(16) with derating" },
      { label: "Voltage Drop Calc",         path: "/voltage-drop-calculator",       desc: "Branch + feeder VD · NEC 3%/5% check" },
      { label: "Conduit Fill (NEC Ch. 9)",  path: "/conduit-fill-calculator",       desc: "EMT/RMC/PVC · 40% rule + THHN tables" },
      { label: "Motor Circuit (NEC 430)",   path: "/motor-circuit-calculator",      desc: "FLA · 125% conductor · breaker max · NEMA starter · OL setting" },
      { label: "Transformer Sizing",        path: "/transformer-sizing",            desc: "NEC 450 · kVA standard size · primary/secondary OCP · LV fault kA" },
      { label: "Power Factor Correction",   path: "/power-factor-correction",       desc: "kVAR to target PF · cap bank size · μF · demand savings" },
      { label: "Panel Schedule Builder",    path: "/panel-schedule-builder",        desc: "Branch-circuit load schedule · per-phase kVA · demand · NEC 220" },
      { label: "Grounding System Design",   path: "/grounding-system-design",       desc: "IEEE 80 · Sverak grid resistance · GPR · step/touch voltage" },
      { label: "Motor Starting Analysis",   path: "/motor-starting-analysis",       desc: "LRA · NEMA code letter · voltage dip · DOL/SD/AT/VFD comparison" },
      { label: "4-20 mA Loop Budget",       path: "/loop-power-budget",             desc: "Compliance V + max cable distance by AWG" },
      { label: "RTD Calculator",            path: "/rtd-calculator",                desc: "PT100/PT1000 · Callendar–Van Dusen" },
      { label: "Thermocouple Calculator",   path: "/thermocouple-calculator",       desc: "mV ↔ °C · J, K, T, E, N, R, S, B types" },
      { label: "Loop Scaling Calculator",   path: "/loop-scaling-calculator",       desc: "4-20mA ↔ engineering units · LRV/URV" },
      { label: "DP Flow Calculator",        path: "/dp-flow-calculator",            desc: "ΔP → flow · orifice sizing · ISO 5167" },
      { header: "CARPENTRY & CONSTRUCTION" } as any,
      { label: "Stair Calculator",          path: "/carpenter-stair-calculator",    desc: "Riser count · height · tread · stringer length · IRC 7¾\"/10\" code check" },
      { label: "Rafter Calculator",         path: "/carpenter-rafter-calculator",   desc: "Common · hip · valley · jack lengths · unit-length method · plumb & seat cut" },
      { label: "Crown Molding Angles",      path: "/carpenter-crown-molding",       desc: "Compound miter + bevel — flat-on-table & nested · 38°/45°/52° spring · any corner" },
      { label: "Board Feet Calculator",     path: "/carpenter-board-feet",          desc: "BF per piece · total BF · waste factor · cost estimate · nominal-to-actual table" },
      { label: "Post Footing Calculator",   path: "/carpenter-post-footing",        desc: "Tributary area · total load · soil bearing · tube form size · frost depth · bags" },
      { label: "Joist Notching & Boring",   path: "/carpenter-joist-boring",        desc: "Max hole dia · notch zones · pipe clearance check · IRC 2021 §R502.8" },
      { label: "Structural Fastener Torque",path: "/carpenter-fastener-torque",     desc: "Lag screw withdrawal (NDS 2018) · pre-drill · structural bolt torque (AISC)" },
      { label: "Paint & Primer Calculator", path: "/carpenter-paint-calculator",    desc: "Gallons of paint/Kilz from room measurements · wall/ceiling area · coats · waste" },
      { label: "Wall Framing Calculator",   path: "/wall-framing-calculator",       desc: "Stud count · top/bottom plates · IRC header sizes · cripple studs · corners" },
    ],
  },
  {
    key: "mechanical",
    label: "MECHANICAL & INDUSTRIAL",
    fullLabel: "Mechanical & Industrial Engineering",
    twoCol: true,
    tools: [
      { label: "Fluid Properties — NIST",   path: "/fluid-properties",              desc: "Live NIST WebBook · steam tables · saturation · 11 fluids" },
      { label: "Gear & Belt Drive",          path: "/gear-drive-calculator",         desc: "Speed ratio · output RPM · torque · AGMA efficiency" },
      { label: "Bearing Life (L10)",         path: "/bearing-life-calculator",       desc: "ISO 281 L10 hours · ball & roller · a₁ reliability" },
      { label: "Shaft Torsion & Key",        path: "/shaft-key-calculator",          desc: "Min shaft dia · ANSI B17.1 key · material/SF" },
      { label: "Hydraulic Cylinder",         path: "/hydraulic-cylinder-calculator", desc: "Extend/retract force · flow GPM · power HP" },
      { label: "Spring Design",              path: "/spring-design-calculator",      desc: "Wahl stress · k · solid height · SF — helical compression" },
      { label: "Thermal Expansion",          path: "/thermal-expansion-calculator",  desc: "ΔL · constrained stress · 10 materials · °F or °C" },
      { label: "LMTD Heat Exchanger",        path: "/heat-exchanger-lmtd",           desc: "Counter/parallel flow · LMTD · area A = Q/(U×LMTD)" },
      { label: "Bolt Torque Calculator",     path: "/fastener-torque-calculator",    desc: "SAE 2/5/8 · A325/A490 · ISO 8.8/10.9 · preload · μ" },
      { label: "ASME VIII Pressure Vessel",  path: "/pressure-vessel-design",        desc: "Shell & head thickness · MAWP · joint efficiency · CA" },
      { label: "Fan & Blower Sizing",        path: "/fan-sizing",                    desc: "BHP · NEMA motor HP · specific speed · affinity laws" },
      { label: "Psychrometric Calculator",   path: "/psychrometric-calculator",      desc: "Dry/wet bulb · dew point · humidity ratio · enthalpy · density · ASHRAE 55" },
      { label: "Tap & Drill Master",            path: "/machinist-tap-drill",          desc: "UNC/UNF/Metric chart · 75%/50% engagement · fraction↔decimal↔mm" },
      { label: "Feeds & Speeds Calculator",     path: "/machinist-feeds-speeds",       desc: "24 materials · HSS & carbide · RPM/feed/chip load gauges" },
      { label: "Taper Reference & Calc",        path: "/machinist-taper-calculator",   desc: "Morse/CAT/BT/HSK/R8/5C/Jacobs · ball gauge offset · custom angle" },
      { label: "Plain English → G-Code",        path: "/machinist-gcode-translator",   desc: "Natural language → G-code + conversational steps + Mazatrol" },
      { label: "Knurling Tracker Calculator",   path: "/machinist-knurling",           desc: "Clean-tracking diameter · eliminate drunken knurl · 6 pitch standards" },
      { label: "ALARA Machining Risk Calc",     path: "/machinist-alara",              desc: "Machine Shop × Nuclear D&D · 9 radionuclides · DAC-hours · TEDE · 10 CFR 20" },
      { label: "G-Code Security Scanner",       path: "/machinist-gcode-scanner",      desc: "Machine Shop × Cybersecurity · 17 checks · file upload · 100% in-browser" },
      { label: "Spindle Power & VFD Sizing",    path: "/machinist-spindle-power",      desc: "Machine Shop × AutoSpec · cutting HP/kW · MRR · torque · VFD frequency" },
      { label: "Moto Engine Builder",           path: "/machinist-engine-builder",     desc: "Machine Shop × Motorsport · CR · 2-stroke port timing · gearing & chain" },
      { label: "Wood Lathe Speed Calc",         path: "/machinist-wood-lathe",         desc: "Machine Shop × Carpentry · AAW RPM chart · safe max by diameter · SFPM" },
      { label: "CNC Router — Wood & Composites",path: "/machinist-router-wood",        desc: "Machine Shop × Carpentry · chip load · feed rate IPM · plunge · DOC" },
      { label: "Lathe Pipe Threading (NPT)",    path: "/machinist-pipe-threading",     desc: "Machine Shop × Pipefitters · thread depth · pass table · taper setup" },
      { label: "Thread Repair / Helicoil",      path: "/machinist-thread-repair",      desc: "Machine Shop × Pipefitters · STI tap drill · insert length 1D–3D" },
      { label: "OEE Calculator",            path: "/oee-calculator",              desc: "Availability × Performance × Quality · world-class 85% benchmark" },
      { label: "Takt Time & Cycle Time",    path: "/takt-time-calculator",        desc: "Heartbeat of lean: available time ÷ demand · line efficiency" },
      { label: "Process Capability",        path: "/process-capability",          desc: "Cp, Cpk, Ppk, Cpm · sigma level · DPMO — raw data or summary stats" },
      { label: "NIOSH Lifting Equation",    path: "/niosh-lifting-equation",      desc: "1994 NIOSH RWL · Lifting Index · all 6 multipliers (HM VM DM AM FM CM)" },
      { label: "MTBF / MTTR / Availability",path: "/mtbf-calculator",             desc: "Failure rate · system availability · exponential mission reliability" },
      { label: "EOQ / Reorder Point",       path: "/eoq-calculator",              desc: "Wilson EOQ · ROP · safety stock · annual holding + ordering cost" },
      { label: "Queuing Theory (M/M/1,c)",  path: "/queuing-calculator",          desc: "Erlang C · Lq · Wq · utilization · P(wait) · Little's Law verification" },
      { label: "Line Balancing",            path: "/line-balancing",              desc: "Station assignments · efficiency · idle time · Largest Task Rule" },
    ],
  },
  {
    key: "automation",
    label: "AUTOMATION & CONTROLS",
    fullLabel: "SCADA, Controls & Drives Engineering",
    twoCol: true,
    tools: [
      { header: "SCADA & LOOP TOOLS" } as any,
      { label: "Loop Datasheets",            path: "/loop-datasheets",        desc: "ISA 5.1 instrument loop documentation · tag number, service, range, calibration" },
      { label: "SCADA Tag Register",         path: "/scada-tag-register",     desc: "Instrument tag database · I/O address, protocol, engineering range, status" },
      { label: "Loop Performance Log",       path: "/loop-performance-log",   desc: "PID loop checks · SP vs PV · IAE · oscillation flag · tuning audit trail" },
      { label: "Motor & Drive Assets",       path: "/motor-drive-assets",     desc: "Motor asset register · nameplate, FLA, efficiency, VFD, PM schedule" },
      { label: "OEE Dashboard",              path: "/oee-dashboard",          desc: "Availability × Performance × Quality · world-class 85% · shift trend chart" },
      { label: "PLC I/O Sizing & BOM",       path: "/plc-io-sizing",          desc: "Rack count · card BOM · PS sizing · ISA-5.4 spare % · brand-agnostic" },
      { label: "4-20 mA Loop Budget",        path: "/loop-power-budget",      desc: "Compliance voltage at 4/20 mA · max cable distance by AWG" },
      { label: "RTD Calculator",             path: "/rtd-calculator",         desc: "PT100/PT1000 · Callendar–Van Dusen · resistance ↔ temperature" },
      { label: "Thermocouple Calculator",    path: "/thermocouple-calculator",desc: "mV ↔ °C ↔ °F · J, K, T, E, N, R, S, B types with CJC" },
      { label: "Loop Scaling Calculator",    path: "/loop-scaling-calculator",desc: "4-20mA ↔ engineering units · LRV/URV full-span table" },
      { label: "DP Flow Calculator",         path: "/dp-flow-calculator",     desc: "ΔP → flow rate · orifice sizing · ISO 5167 · liquids & gases" },
      { header: "CONTROL SYSTEMS & COMMS" } as any,
      { label: "PID Tuning Calculator",      path: "/pid-tuning",             desc: "Ziegler-Nichols, IMC-PID, Cohen-Coon · Kp Ki Kd from FOPDT or Ku/Pu" },
      { label: "Control Loop Step Response", path: "/control-loop-response",  desc: "Rise time · settling time · overshoot from ζ and ωn — 2nd-order system" },
      { label: "Modbus RTU Timing",          path: "/modbus-rtu-timing",      desc: "Baud · registers · stations → message time · scan cycle · max poll rate" },
      { label: "RS-485 Bus Design",          path: "/rs485-bus-design",       desc: "TIA/EIA-485 · termination resistor · max cable length vs. baud · node count" },
      { label: "SCADA Tag Bandwidth",        path: "/scada-tag-bandwidth",    desc: "OPC-UA · Modbus TCP · DNP3 · tag count × update rate → Mbps · utilization" },
      { label: "Industrial Ethernet Calc",   path: "/industrial-ethernet",    desc: "EtherNet/IP · PROFINET · EtherCAT · cycle time · node count · utilization" },
      { label: "Fiber Optic Link Budget",    path: "/fiber-link-budget",      desc: "Tx/Rx power · dB margin · max distance · SM/MM · ITU-T G.652" },
      { label: "PoE Switch Budget",          path: "/poe-budget",             desc: "IEEE 802.3af/at/bt Class 1–8 · PSU sizing · port watts · headroom" },
      { header: "DRIVES, MOTION & AUTOSPEC" } as any,
      { label: "VFD Sizer",                  path: "/vfd-sizer",         href: "/vfd-sizer",        desc: "HP/kW → VFD kVA rating · full-load amps · cable sizing · derating" },
      { label: "Motor Load Calculator",      path: "/motor-load",        href: "/motor-load",       desc: "Torque, slip, efficiency, power factor from nameplate data · NEMA MG-1" },
      { label: "Servo Inertia Ratio",        path: "/inertia",           href: "/servo-inertia",          desc: "Load-to-motor inertia ratio · reflected inertia · settling time" },
      { label: "Braking Resistor",           path: "/braking-resistor",  href: "/braking-resistor", desc: "Ohm rating · watt capacity · duty cycle · regen energy" },
      { label: "Soft Starter Selector",      path: "/starter-selector",  href: "/soft-starter-selector", desc: "Motor kW + start profile → soft starter current rating · bypass contactor" },
      { label: "Power Factor Correction",    path: "/power-factor",      href: "/power-factor-calc",     desc: "kVAR capacitor bank sizing · PF penalty estimate · IEEE 1036" },
      { label: "Robot Joint Torque",         path: "/robot-joint",       href: "/robot-joint-torque",      desc: "Static + dynamic joint torque · gear ratio · reflected inertia at motor" },
      { label: "Motion Profile Builder",     path: "/motion-profile",    href: "/motion-profile",   desc: "Trapezoidal / S-curve: peak velocity, acceleration, jerk, cycle time" },
      { label: "Harmonic THD (IEEE 519)",    path: "/harmonic-thd",      href: "/harmonic-thd",     desc: "VFD harmonic current distortion · TDD vs IEEE 519 limits" },
      { label: "Acceleration Time",          path: "/accel-time",        href: "/accel-time",       desc: "Motor run-up time from WK² · breakdown torque · load torque curve" },
      { label: "Panel Heat Dissipation",     path: "/panel-heat",        href: "/panel-heat",       desc: "NEMA 12 enclosure Qgen → ΔT rise · fan or A/C sizing (Hoffman method)" },
      { label: "PID Loop Tuning",            path: "/autospec/pid-tuning",        href: "/pid-tuning-as",       desc: "FOPDT step test → Z-N · Cohen-Coon · IMC · SIMC · DCS/PLC parameter translation" },
      { label: "Control Valve Cv Sizing",    path: "/control-valve-cv",  href: "/control-valve-cv", desc: "ANSI/ISA 75.01 liquid · gas · steam · choked flow detection · standard Cv selection" },
      { label: "SIL / PFD Calculator",       path: "/sil-pfd",           href: "/sil-pfd",          desc: "ISA-61511 PFDavg · 1oo1/1oo2/2oo3 voting · RRF · IEC 61511 architectural constraints" },
      { label: "LOPA Calculator",            path: "/lopa",              href: "/lopa-calc",             desc: "ISA-61511 §9/§10 layers of protection · IPL credits · SIL demand rate determination" },
      { label: "Alarm Rationalization",      path: "/alarm-rationalization", href: "/alarm-rationalization", desc: "ISA-18.2 alarm worksheet · priority distribution audit · PST validation · ISA-5.1 tag check" },
      { label: "PSM Applicability",          path: "/psm-applicability", href: "/psm-applicability", desc: "OSHA 29 CFR 1910.119 · Appendix A TQ check · all 14 PSM elements · EPA RMP 40 CFR 68 cross-check" },
      { label: "Haz. Area Classification",  path: "/haz-area-class",    href: "/haz-area-class",    desc: "IEC 60079-10-1 · NEC 500/505 Div/Zone · gas group · T-class from AIT · ATEX/IECEx EPL" },
      { label: "SFF / HFT (IEC 61508)",     path: "/sff-hft",           href: "/sff-hft",           desc: "IEC 61508-2 Tables 3&4 · Safe Failure Fraction · Hardware Fault Tolerance · Type A/B subsystems" },
    ],
  },
  {
    key: "cybersecurity",
    label: "CYBERSECURITY",
    fullLabel: "Cybersecurity & Network Security",
    twoCol: true,
    tools: [
      { label: "ZeroClaw Compliance — GP-#138–#143", path: "/zeroclaw-compliance",  desc: "FAM-ZC · 6 live chains: C2P / ZCR / TIA / RoE-BR / ZTA / GPC-CR · epoch-rotating HMAC tags · command provenance + threat intel + zero-trust evidence" },
      { label: "NIST CSF 2.0 Maturity Assessor",   path: "/nist-csf-assessment",    desc: "Score 22 categories across Govern/Identify/Protect/Detect/Respond/Recover → Implementation Tier 1–4 → gap heatmap · NIST CSF 2.0" },
      { label: "IEC 62443 Security Level Assessor", path: "/iec62443-sl-assessor",  desc: "Zone/conduit Target SL vs Achieved SL · 7 Foundational Requirements · weakest-link zone SL · 10 CFR 73.54 / IEC 62443-3-3" },
      { label: "PQC Inventory & Math-Map",   path: "/pqc-inventory",          desc: "OT/SCADA crypto inventory · Shor/Grover quantum risk · NIST PQC replacement (ML-KEM/ML-DSA/SLH-DSA) · HNDL score · CBOM 1.6 export" },
      { label: "PQC Migration Roadmap",      path: "/pqc-migration-roadmap",  desc: "4-wave migration plan anchored to CNSA 2.0 / OMB M-23-02 / NSM-10 / NIST IR 8547 · HNDL × difficulty priority · Markdown plan export · imports CBOM" },
      { label: "PQC Bandwidth & Latency",    path: "/pqc-bandwidth",          desc: "Wire-impact of FIPS 203/204/205 on TLS 1.3 / IKEv2 / raw OT · handshake bytes · MTU fragmentation · link % · added RTT · classical vs hybrid vs pure-PQC" },
      { label: "Crypto-Agility Scorecard",   path: "/crypto-agility-scorecard", desc: "12-dimension PQC readiness maturity model · NIST IR 8547 §3 + NCCoE SP 1800-38B + CISA QR · 5 maturity levels with concrete indicators · structural risk flags · Markdown evidence pack" },
      { label: "PQC Hybrid Suite Recommender", path: "/pqc-suite-recommender", desc: "Rank classical/hybrid/pure-PQC TLS 1.3 / IKEv2 suites against bandwidth · latency · regime (CNSA 2.0 / CSfC / FIPS-only) · hardware tier · cites draft-ietf-tls-hybrid-design + NSA CNSA 2.0 + CSfC Components List" },
      { label: "HNDL Adversary Cost Model",  path: "/hndl-adversary-cost",    desc: "Quantitative Harvest-Now-Decrypt-Later risk · Gidney-Ekerå 2021 + Roetteler-Naehrig-Svore-Lauter 2017 · physical qubits · wall-clock · USD cost · earliest CRQC lower bound" },
      { label: "FIPS 203/204/205 KAT Verifier", path: "/kat-verifier",        desc: "Structural verifier for NIST CAVP .rsp KAT files · ML-KEM / ML-DSA / SLH-DSA · field presence + exact byte lengths + dk⊇ek (FIPS 203 §7.1) + signed-message format · honest scope" },
      { label: "NIST AI RMF Governance Scorer",    path: "/nist-ai-rmf",            desc: "Govern/Map/Measure/Manage · 26 subcategories · EU AI Act risk class modifier · NIST AI RMF 1.0 / ISO 42001" },
      { label: "10 CFR 73.54 CDA Screener",        path: "/nuclear-cyber-screener", desc: "7-question NRC CDA determination → Security Level 1–4 → required controls · NRC RG 5.71 / NEI 08-09 Rev 6" },
      { label: "Spectral Proof Composition",         path: "/spectral-pcm",           desc: "FAM-SP · GP-#505–#508 · Eigenspace claim decomposition — codec compression operator eigenmodes as provably-independent patent claims · geodesic tamper metric · characteristic polynomial receipt" },
      { label: "Geodesic Tamper Metric",             path: "/geodesic-tamper-metric", desc: "FAM-SP · GP-#506 · GTM-CR · Governance receipt bound to geodesic path on the compression manifold — intrinsic tamper-evidence via curvature deviation, no external HMAC key required" },
      { label: "Causal Codec Chain",                 path: "/causal-codec-chain",     desc: "FAM-SP · GP-#507 · CCC-CR · Causal DAG baked into compression latent state — topological-sort proof IS the receipt · compress + audit in one forward pass" },
      { label: "PCM Evidence Connector",           path: "/pcm-evidence-connector", desc: "Engineering calc → PCM HMAC chain bridge · SCADA/SIL/PQC/AI RMF calculators mapped to FAM-ND/AG/AC receipts · Guardian Posse cross-link" },
      { label: "NERC CIP-002 BES Classifier",      path: "/nerc-cip-classifier",    desc: "CIP-002-5.1a Attachment 1 · High/Medium/Low impact · required CIP-003 through CIP-014 matrix · Nuclear BES cross-reference" },
      { label: "CVSS v3.1 Calculator",       path: "/cvss-calculator",        desc: "Base · temporal · environmental score → severity rating · CVSS vector string" },
      { label: "Password Entropy",           path: "/password-entropy",       desc: "Bits of entropy · crack time estimate · charset analysis · strength tier" },
      { label: "NIST 800-171 Tracker",       path: "/nist-800-171",           desc: "110 controls · compliant/partial/non-compliant status · gap report" },
      { label: "JWT Decoder",                path: "/jwt-decoder",            desc: "Header · payload · signature decode · expiry check · claim inspector" },
      { label: "Hash Generator (SHA)",       path: "/hash-generator",         desc: "SHA-1 · SHA-256 · SHA-512 · MD5 · in-browser · no upload" },
      { label: "HTTP Security Headers",      path: "/http-security-headers",  desc: "CSP · HSTS · X-Frame · CORS · Referrer-Policy · copy-ready values" },
      { label: "IP Address Classifier",      path: "/ip-classifier",          desc: "RFC 1918 · loopback · multicast · APIPA · class A/B/C/D/E detection" },
      { label: "Port Risk Reference",        path: "/port-risk",              desc: "Common port risk ratings · service name · protocol · CVE exposure" },
      { label: "G-Code Security Scanner",    path: "/machinist-gcode-scanner",desc: "Machine Shop × Cybersecurity · 17 checks · file upload · 100% in-browser" },
    ],
  },
  {
    key: "computer",
    label: "COMPUTER & SOFTWARE",
    fullLabel: "Computer & Software",
    twoCol: true,
    tools: [
      { label: "IP Subnet / CIDR",           path: "/subnet-calculator",             desc: "Network · broadcast · host range · usable count" },
      { label: "Binary / Hex / Decimal",     path: "/base-converter",                desc: "Base conversion + ASCII + bit grouping (nibble/byte)" },
      { label: "Data Transfer Time",         path: "/data-transfer-time",            desc: "File size + bandwidth → transfer time + overhead" },
      { label: "RAID Calculator",            path: "/raid-calculator",               desc: "RAID 0/1/5/6/10 usable TB · efficiency · fault tolerance" },
      { label: "Resistor Color Code",        path: "/resistor-color-code",           desc: "4 & 5-band decode → Ω + tolerance + Ohm's law" },
      { label: "RC Time Constant",           path: "/rc-time-constant",              desc: "τ = RC · 1–5τ curve · cutoff freq fc · pF to mF" },
      { label: "Op-Amp Gain",                path: "/op-amp-gain",                   desc: "Inverting · non-inverting · follower · differential Av" },
      { label: "Voltage Divider",            path: "/voltage-divider",               desc: "Vout · R2 · Vin solve · load effect · power" },
      { label: "555 Timer Calculator",       path: "/timer-555-calculator",          desc: "Astable freq + duty cycle · monostable pulse · E24 std values" },
      { label: "RLC Resonance Calculator",   path: "/rlc-resonance",                 desc: "f₀ · Q factor · bandwidth · series & parallel · impedance sweep" },
      { label: "PCB Trace Width (IPC-2221)", path: "/pcb-trace-width",              desc: "External/internal copper · current capacity · mΩ/in · voltage drop" },
      { label: "DORA Metrics Calculator",    path: "/dora-metrics",                  desc: "Elite/High/Medium/Low team tier — Google DevOps research" },
      { label: "Semantic Version Calc",      path: "/semver-calculator",             desc: "SemVer 2.0 bump · git tag · npm version commands" },
      { label: "CI/CD Pipeline Analyzer",   path: "/ci-pipeline",                   desc: "Critical path · wall time · parallelization savings" },
      { label: "Jenkins Capacity Planner",  path: "/jenkins-capacity",              desc: "Executor count · queue time · agent CPU/RAM sizing" },
      { label: "Git Command Builder",       path: "/git-command-builder",           desc: "Rebase · cherry-pick · reflog · stash · bisect · tags" },
      { label: "Jenkinsfile Generator",     path: "/jenkinsfile-generator",         desc: "Declarative pipeline DSL from guided form · copy-ready" },
      { label: "SLA & Uptime Calculator",   path: "/sla-uptime",                    desc: "Downtime budget by tier · multi-service SLA compounding" },
      { label: "Cron Expression Builder",   path: "/cron-builder",                  desc: "Human description · next 10 runs · 12 presets" },
      { label: "K8s Resource Planner",      path: "/k8s-resource-planner",          desc: "CPU/mem requests & limits · node count · OOMKill risk" },
      { label: "Load Test Calculator",      path: "/load-test-calculator",          desc: "Little's Law: RPS ↔ concurrency ↔ response time" },
      { label: "API Retry & Backoff",       path: "/api-retry-backoff",             desc: "Exponential backoff with jitter · TS & Python snippets" },
      { label: "Sprint Velocity Planner",   path: "/sprint-planner",               desc: "Velocity history · capacity · commitment · forecast" },
    ],
  },
  {
    key: "laser",
    label: "LASER & PHOTONICS",
    fullLabel: "Free-Space Optical & Laser Governance",
    twoCol: true,
    tools: [
      { label: "Free-Space Optical Governance Hub", path: "/laser-photonics",     desc: "FAM-PH · GP-#509–#515 · 7 innovations applying Guardian Posse PCM + RTOS governance to laser inter-satellite links — WDM eigenspace · constellation geodesic · photon CRTA · RTOS PAT · QKD receipt" },
      { label: "Photonic Eigenspace Governance",    path: "/laser-photonics",     desc: "PHE-CR · GP-#509 · WDM wavelength assignment as eigendecomposition receipt — characteristic polynomial of the WDM multiplexer IS the PCM governance proof" },
      { label: "Constellation Geodesic Receipt",    path: "/laser-photonics",     desc: "CGR-CR · GP-#510 · Relay attack changes orbital geodesic — tamper-evidence from orbital mechanics alone, no decryption required" },
      { label: "Photonic CRTA Chain",               path: "/laser-photonics",     desc: "PCT-CR · GP-#511 · Photon arrival jitter is the physical link fingerprint — binds to rolling CRTA hash, physically unforgeable" },
      { label: "RTOS PAT Scheduler",                path: "/laser-photonics",     desc: "PHS-CR · GP-#512 · RTOS-governed pointing/acquisition/tracking — every laser handshake receipted with timestamp, pointing vector, SNR, lock duration" },
      { label: "Causal Constellation Chain",        path: "/laser-photonics",     desc: "CCS-CR · GP-#513 · Orbital mechanics enforce causal DAG — topological sort of satellite route is an orbital-mechanics proof of data provenance" },
      { label: "QKD-Bound PCM Receipt",             path: "/laser-photonics",     desc: "QKB-CR · GP-#514 · Receipt bound to quantum random bits from QKD exchange — information-theoretically secure, not computationally secure" },
      { label: "Optical Channel Attestation",       path: "/laser-photonics",     desc: "OCA-CR · GP-#515 · SNR · BER · scintillation index folded directly into PCM receipt — codec compression ratio IS the channel health attestation" },
      { label: "OT-AI Command Provenance Hub",      path: "/ot-ai-command",        desc: "FAM-OC · GP-#516–#519 · AICP/AIBP/AIRS/AIPH · First tamper-evident chain binding AI inference → authorization → physical actuator command → consequence in critical infrastructure" },
      { label: "AI Command Provenance Receipt",     path: "/ot-ai-command",        desc: "AICP-CR · GP-#516 · Model weight hash + input hash + operator auth + RTOS task context → one sealed receipt per actuator command" },
      { label: "Safety Function Bypass Auth",       path: "/ot-ai-command",        desc: "AIBP-CR · GP-#517 · Nuclear/power safety function bypass with tamper-evident technical basis, AOT, compensatory measures, and restoration commitment" },
      { label: "Return-to-Service Receipt",         path: "/ot-ai-command",        desc: "AIRS-CR · GP-#518 · Restoration from maintenance receipted step-by-step: isolation cleared → interlock reset → mode restored · 10 CFR 50 App. B Criterion XI" },
      { label: "Physical Consequence Boundary",     path: "/ot-ai-command",        desc: "AIPH-CR · GP-#519 · Pre-action physical state sealed before AI command executes — post-action delta confirms consequence classification" },
      { label: "Watchdog Governance Oracle Hub",    path: "/watchdog-governance",  desc: "FAM-WG · GP-#520–#523 · WDGR/WDFI/WDRC/WDAG · Turns RTOS hardware watchdog from 1-bit reset mechanism into governance oracle — every tick a liveness proof, every reset a forensic artifact" },
      { label: "Watchdog Governance Receipt",       path: "/watchdog-governance",  desc: "WDGR-CR · GP-#520 · WDT tick → CRTA chain node: WDGR[n] = HMAC(WDGR[n-1] ∥ tick ∥ taskStateHash) · liveness and governance are the same property" },
      { label: "Failure Inception Receipt",         path: "/watchdog-governance",  desc: "WDFI-CR · GP-#521 · Complete task state table frozen at watchdog reset — forensic artifact for NTSB-style post-accident analysis in safety-critical OT" },
      { label: "Recovery Governance Receipt",       path: "/watchdog-governance",  desc: "WDRC-CR · GP-#522 · Boot → SelfTest → InitDrivers → SpawnTasks → Operational — every recovery milestone receipted with health check result and timestamp" },
      { label: "Watchdog Audit Genesis",            path: "/watchdog-governance",  desc: "WDAG-CR · GP-#523 · All reset events converge into one audit evidence spine — one WDAG-CR receipt satisfies all post-maintenance review requirements" },
      { label: "Physics-Informed AI Receipt Hub",   path: "/physics-informed-ai",  desc: "FAM-PI · GP-#524–#527 · PFAI/CLAW/PIAI/PDAI · Binds first-principles physics constraints to AI inference receipts — adversarial inputs violating conservation laws blocked before model runs" },
      { label: "Physics-Residual AI Receipt",       path: "/physics-informed-ai",  desc: "PFAI-CR · GP-#524 · AI output + physics model residual sealed together — large residuals flag adversarial manipulation before reaching control system" },
      { label: "Conservation Law Witness",          path: "/physics-informed-ai",  desc: "CLAW-CR · GP-#525 · Energy/mass/momentum conservation residuals bound to PCM receipt — physics IS the governance anchor, not statistical bounds" },
      { label: "Physics-Invariant AI Integrity",    path: "/physics-informed-ai",  desc: "PIAI-CR · GP-#526 · Engineering hard limits as formal predicates — violated invariant mints failure event and blocks command before actuator" },
      { label: "Physics-Drift Receipt",             path: "/physics-informed-ai",  desc: "PDAI-CR · GP-#527 · AI vs physics model divergence receipted per epoch — drift exceeding tolerance triggers governance review" },
      { label: "Nucleus Codec Deployment SDK",       path: "/nucleus-deployment-sdk", desc: "VPS² / VPS³ · Cross-platform governance architecture · PCM^rtos · VPS(IN)→VPS(pass-through)→VPS(compliance) · Nucleus Codec compress-seal-forward pipeline · otcomply.com + gpcybersecurity.com" },
      { label: "Nucleus Audit Engine",              path: "/nucleus-audit-engine",   desc: "AI-governed document audit · PCM receipt chain · CMMC L2 / NIST CSF / IEC 62443 / NIST 800-53 · Findings + gaps + control mappings + board summary · verifiable audit bundle" },
      { label: "AuthentiAAD Education Governance", path: "/authentiaad-audit",       desc: "VPS² · authentiaad.com ↔ kojie.works · Education document governance · CMMC AT / DoD 8140 / FERPA / HIPAA Training / Title IV / Section 508 · AI course material receipts · training record audit chain" },
      { label: "AuthentiAAD SDK Install Guide",    path: "/authentiaad-sdk",         desc: "Step-by-step SDK integration guide · session init · document process · chain validate · all document types + frameworks · production checklist" },
      { label: "AuthentiAAD Speed Accelerator",   path: "/authentiaad-speed",       desc: "VPS³ · ZeroClaw fingerprint cache (instant cache-hit returns) + SpiderClaw local AI (no cloud round-trip) + AIGoverner^RTOS scheduler (TSOV-CR priority gate) · primary metric: evaluation processing speed" },
      { label: "PCMrtos Monetization Deck",         path: "/pcmrtos-deck",             desc: "Investor / partner slide deck — AI Governance at RTOS Speed · SDK metering · Nucleus vertical SaaS tiers · patent moat · go-to-market" },
    ],
  },
  {
    key: "biomed",
    label: "BIOMED",
    fullLabel: "Biomedical Engineering",
    twoCol: false,
    tools: [
      { label: "LINAC Governance Hub",            path: "/linac-governance",       desc: "GP · FAM-PH + FAM-ZC · PCM receipt per pulse · ZeroClaw on control network · laser alignment PHE-CR · IQA-CR image gate · DVM-CR dose-volume monitor · IEC 60601-2-1 · AAPM TG-51 · IAEA TRS-398 · HD imagery telemetry" },
      { label: "ISO 14971 Risk Matrix",          path: "/iso-14971-risk-matrix",  desc: "Medical device risk acceptability · severity × probability · ALARP region" },
      { label: "ISO 14644-1 Cleanroom Class",    path: "/iso-14644-cleanroom",    desc: "Particle limits ISO 1–9 · sample location count · FED-209E + EU GMP equivalents" },
      { label: "FDA Pathway Selector",           path: "/fda-pathway-selector",   desc: "510(k) · De Novo · PMA · Class I Exempt · 21 CFR 807/814/860" },
      { label: "21 CFR Part 11 Self-Assessment", path: "/cfr-part-11-assessor",   desc: "16-control checklist · weighted scoring · inspection-readiness verdict" },
      { label: "ISO 10993-1 Biocompat Matrix",   path: "/iso-10993-biocompat",    desc: "Biological evaluation endpoints by contact category and duration · Annex A Table A.1" },
    ],
  },
];

// Blog and MARSSIM Software intentionally moved to the footer (see App.tsx)
// to declutter the top bar — they're discovery surfaces, not workspace tools.
const TOP_LINKS = [
  { label: "Products", path: "/products" },
  { label: "Team", path: "/team" },
];

const PRO_TOOLS = [
  { label: "Timecard AI",               path: "/timecard-ai",               desc: "Screenshot → GPT-4 Vision extracts hours → Google Sheet updated → Paycom CSV ready. Zero manual entry." },
  { label: "Expense Report AI",         path: "/expense-ai",                desc: "Receipt screenshot or PDF → AI extracts data + writes description → Fieldglass-ready CSV. Standardized every time." },
  { label: "Idea Engineering",          path: "/idea-engineering",          desc: "Canvas → brief · DNA Profiler → archetype · AES-256 encrypted · forge your next breakthrough" },
  { label: "Meta-Prompt Builder",       path: "/meta-prompt-builder",       desc: "Plain-English idea → full AI meta-prompt · 12-agent orchestra · Claude Code handoff" },
  { label: "Tech Stack Advisor",        path: "/tech-stack-advisor",        desc: "8 questions → ranked stack recommendation with trade-off analysis" },
  { label: "Report Builder",            path: "/report-builder",            desc: "Multi-calc engineering report · print-to-PDF" },
  { label: "Compliance Checker",        path: "/compliance-checker",        desc: "PASS/FAIL vs NEC, NFPA 70E, API 520, B31.3 …" },
  { label: "Hot Cell Decommissioning",  path: "/hot-cell-decommissioning",  desc: "SERVICE LINE — pure-beta C-14/H-3, Class 1 FSS, activation in shielding, PSDAR — math-receipted" },
  { label: "Lead-on-Pipe / Pump Load",  path: "/lead-on-pipe-calculator",   desc: "RadCon ↔ Engineering bridge — hanger spacing, rod size, pump nozzle check · ASME B31.1 · MSS SP-58 · API 610" },
  { label: "NDA Report Builder",        path: "/nda-report",                desc: "Gamma-spec → isotope ID → activity → MDA → 10 CFR 61.55 class → A1/A2 transport · sha256 .md report" },
  { label: "Smear / Swipe Rollup",      path: "/smear-rollup",              desc: "Survey-unit rollup · 30+ smears · 10 CFR 835 App D · MARSSIM coverage · sha256 .md report" },
  { label: "Contamination Area Mapper", path: "/contamination-mapper",      desc: "2-D grid → cell-by-cell area classification · posting list · 10 CFR 20.1003 + 835.603 · sha256 .md" },
  { label: "ALARA Job Dose Budget",     path: "/alara-dose-budget",         desc: "Collective person-mrem vs goal · NRC RG 8.10 action tiers · variance · sha256 .md" },
  { label: "RWP Builder",               path: "/rwp-builder",               desc: "Radiation Work Permit · all 8 DOE-STD-1098 §3.7 elements · auto compliance flags · sha256 .md" },
  { label: "Activation Inverse-Solver",  path: "/activation-inverse-solver",  desc: "INNOVATION — back-solve neutron fluence from today's dose rate, recover hidden Co-60/Eu/Fe-55/Ni-63/Pb-205 inventory in shielding" },
  { label: "Bayesian Source-Term",       path: "/bayesian-source-term",       desc: "INNOVATION — Gamma–Poisson posterior over a contamination grid · expected info-gain ranks the next swipes worth taking" },
  { label: "Adaptive Survey Adequacy",   path: "/adaptive-survey-adequacy",   desc: "INNOVATION — posterior P(pass FSS) + smallest additional N to hit your stopping confidence · saves field budget" },
  { label: "Collective-Dose Sequencer",  path: "/collective-dose-sequencer",  desc: "INNOVATION — DAG-respecting ALARA scheduler that minimizes total person-mrem · with savings vs naive ordering" },
  { label: "Multi-Source Shielding",     path: "/multi-source-shielding",     desc: "INNOVATION — geometry-aware Σ Γ·A/r² × B(μx)·exp(−μx) for distributed sources · ANS-6.4.3 build-up · 10 CFR 20 posting verdict" },
  { label: "Manipulator Failure Dose",   path: "/manipulator-failure-dose",   desc: "INNOVATION — torn boot / pinhole glove-port → through-shield + leak superposition · 10 CFR 20.1201 extremity gate" },
  { label: "Leaded-Glass Disposal",      path: "/leaded-glass-disposal",      desc: "INNOVATION — Pb-204(n,γ)Pb-205 activation · 10 CFR 61.55 class · RCRA mixed-LLW flag · 49 CFR transport mode + TI" },
  { label: "PQC Migration Roadmap",      path: "/pqc-migration-roadmap",      desc: "INNOVATION — 4-wave PQC migration plan anchored to CNSA 2.0 / OMB M-23-02 / NSM-10 / NIST IR 8547 · priority = HNDL ÷ difficulty · Markdown plan export" },
  { label: "PQC Bandwidth & Latency",    path: "/pqc-bandwidth",              desc: "INNOVATION — wire impact of FIPS 203/204/205 on TLS 1.3 / IKEv2 · handshake bytes · MTU fragmentation · link % · added RTT" },
  { label: "Crypto-Agility Scorecard",   path: "/crypto-agility-scorecard",   desc: "INNOVATION — 12-dim PQC readiness maturity model · NIST IR 8547 §3 / NCCoE SP 1800-38B / CISA QR · 5 levels with concrete indicators · evidence-pack export" },
  { label: "PQC Hybrid Suite Recommender", path: "/pqc-suite-recommender",     desc: "INNOVATION — rank classical/hybrid/pure-PQC TLS 1.3 / IKEv2 suites vs bandwidth + latency + regime (CNSA 2.0 / CSfC / FIPS-only) + hw tier · hard-failed shown" },
  { label: "HNDL Adversary Cost Model",  path: "/hndl-adversary-cost",        desc: "INNOVATION — quantitative HNDL risk · Gidney-Ekerå 2021 RSA + Roetteler-Naehrig-Svore-Lauter 2017 ECDLP · USD cost + earliest CRQC year lower bound · per-paper citation" },
  { label: "FIPS 203/204/205 KAT Verifier", path: "/kat-verifier",            desc: "INNOVATION — structural KAT verifier for ML-KEM/ML-DSA/SLH-DSA implementations · field/hex/byte-length checks · dk⊇ek invariant · sm = sig‖msg · Markdown report" },
];

export default function Nav() {
  const [loc, setLoc] = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [dropdownLeft, setDropdownLeft] = useState<number>(0);
  const [dropdownTop, setDropdownTop] = useState<number>(104);
  const [expandedMobile, setExpandedMobile] = useState<string | null>(null);
  const navRef = useRef<HTMLDivElement>(null);

  const isToolActive = (path: string) => loc === path || loc.startsWith(path + "/");
  const activeCategoryKey = CATEGORIES.find(c => c.tools.some(t => isToolActive(t.path)))?.key ?? null;
  const isTopActive = (path: string) => loc === path || loc.startsWith(path + "/");

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (navRef.current && !navRef.current.contains(e.target as Node)) {
        setActiveCategory(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && activeCategory !== null) {
        setActiveCategory(null);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", handler);
      document.removeEventListener("keydown", onKey);
    };
  }, [activeCategory]);

  const navigate = (path: string) => {
    setLoc(path);
    setMobileOpen(false);
    setActiveCategory(null);
  };

  const toggleCategory = (key: string, e: React.MouseEvent<HTMLButtonElement>) => {
    if (activeCategory === key) {
      setActiveCategory(null);
    } else {
      const rect = e.currentTarget.getBoundingClientRect();
      const catDef = CATEGORIES.find(c => c.key === key);
      const isWide = key === "pro" || (catDef?.twoCol ?? false);
      const left = Math.min(rect.left, window.innerWidth - (isWide ? 908 : 324));
      setDropdownLeft(Math.max(8, left));
      // Anchor below the *entire* nav (logo row + wrapped category row),
      // not a hardcoded pixel value — otherwise the dropdown renders on
      // top of the category tabs whenever they wrap to a second line.
      const navBottom = navRef.current?.getBoundingClientRect().bottom;
      setDropdownTop((navBottom ?? rect.bottom) + 6);
      setActiveCategory(key);
    }
  };

  return (
    <nav className="sticky top-0 z-50 border-b border-border bg-background/95 backdrop-blur-md print:hidden" ref={navRef}>
      <div className="w-full px-4 sm:px-6">
        <div className="flex items-center justify-between h-16">

          {/* Logo — far left, links to Guardian Posse hub */}
          <a href="https://guardianposse.com" className="flex items-center gap-2.5 shrink-0 hover:opacity-80 transition-opacity" title="Guardian Posse Hub — PCMrtos">
            <img
              src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`}
              alt="Guardian Posse"
              className="w-8 h-8 object-contain shrink-0"
            />
            <div className="text-left leading-none">
              <div className="flex items-baseline gap-px leading-none">
                <span className="text-[13px] font-mono font-bold tracking-tight text-white">PCM</span>
                <sup className="text-[8px] font-bold font-mono" style={{ color: "#00FFC8", lineHeight: 1 }}>rtos</sup>
              </div>
              <div className="flex items-center gap-1 mt-[3px]">
                <span className="text-[8px] font-mono font-semibold uppercase tracking-[0.14em]" style={{ color: "#FF6B6B" }}>Hardware-Rooted</span>
                <span className="text-[8px] font-mono text-muted-foreground/50">·</span>
                <span className="text-[8px] font-mono font-semibold uppercase tracking-[0.14em]" style={{ color: "#00FFC8" }}>AI Governance</span>
              </div>
            </div>
          </a>

          {/* PQC governance live status pill */}
          <span className="hidden lg:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[9px] font-mono font-bold uppercase tracking-widest ml-3 shrink-0" style={{ borderColor: 'rgba(139,92,246,0.45)', background: 'rgba(139,92,246,0.10)', color: '#a78bfa' }}>
            <span className="w-1.5 h-1.5 rounded-full animate-pulse shrink-0" style={{ background: '#8B5CF6' }} />
            PQC Live · ML-DSA-65
          </span>

          {/* Pro Tools dropdown + right side + search + mobile buttons, top-right */}
          <div className="flex items-center gap-1">

          {/* Regulations — far-left pinned button with Start Here indicator */}
          <div className="hidden lg:flex items-center ml-1 shrink-0 relative">
            <div className="relative">
              <button
                onClick={() => navigate("/regulations-library")}
                className={`flex items-center gap-1.5 px-3 py-1.5 text-[10.5px] font-mono font-bold tracking-tight rounded-md transition-all duration-150 border ${
                  isToolActive("/regulations-library")
                    ? "text-primary bg-primary/10 border-primary/40"
                    : "text-primary border-primary/25 hover:bg-primary/10 hover:border-primary/50"
                }`}
              >
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse shrink-0" />
                REGULATIONS
              </button>
              <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[8px] font-mono font-bold uppercase tracking-widest text-primary/70 pointer-events-none">
                ▲ Start Here
              </span>
            </div>
          </div>

          {/* Right side — TOP_LINKS gated to xl+ so category tabs have room at lg/1280px */}
          <div className="hidden lg:flex items-center gap-1 shrink-0">
            <div className="hidden 2xl:flex items-center gap-1">
              {TOP_LINKS.map(l => (
                <button
                  key={l.path}
                  onClick={() => navigate(l.path)}
                  className={`px-2 py-1.5 text-[10.5px] font-mono font-bold tracking-tight rounded-md transition-all duration-200 whitespace-nowrap ${
                    isTopActive(l.path)
                      ? "text-primary bg-primary/10"
                      : "text-sky-400 hover:text-sky-300 hover:bg-sky-400/10"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <button
              onClick={(e) => toggleCategory("automation", e as unknown as React.MouseEvent<HTMLButtonElement>)}
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-sky-400/30 text-sky-400 hover:text-sky-300 hover:bg-sky-400/10 hover:border-sky-400/60 transition-all whitespace-nowrap"
              title="AutoSpec — Automation Engineering Calculators"
            >
              AUTOSPEC {activeCategory === "automation" ? "▲" : "▼"}
            </button>
            {/* Jobs / Lead Finder / Pipeline now live in Talent Scout —
                public Job Board stays open, Finder + Pipeline are sign-in
                gated to protect Apollo / Hunter credits. We keep the menu
                entry here so users discover the tool from Kojie Tools. */}
            <a
              href="/talent-scout"
              className="hidden md:inline-flex px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-[#FFB800]/35 text-[#FFB800] hover:text-[#FFD05A] hover:bg-[#FFB800]/12 hover:border-[#FFB800]/65 transition-all whitespace-nowrap"
              title="Talent Scout — Job Board, Lead Finder & Pipeline"
            >
              TALENT SCOUT ↗
            </a>
            <a
              href="/signin"
              className="ml-1 px-3 py-1.5 rounded-lg text-xs font-mono font-bold border border-primary/40 text-primary hover:bg-primary/10 hover:border-primary/70 transition-all whitespace-nowrap"
              title="Sign in to Guardian Posse"
            >
              Sign In →
            </a>
            <a
              href={PLATFORM_URL}
              className="ml-1 px-4 py-2 rounded-lg bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity whitespace-nowrap"
            >
              Try It →
            </a>
          </div>

          {/* Search trigger — xl+ only so categories have room at lg/1280px */}
          <button
            onClick={() => document.dispatchEvent(new CustomEvent("open-global-search"))}
            title="Search calculators (⌘K)"
            className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border/50 text-muted-foreground hover:text-foreground hover:border-border hover:bg-white/5 transition-colors ml-1 text-[13px] font-mono"
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden 2xl:inline">Search</span>
            <kbd className="hidden 2xl:inline ml-0.5 px-1 py-0 rounded border border-border/50 text-[13px]">⌘K</kbd>
          </button>

          {/* Mobile search icon */}
          <button
            onClick={() => document.dispatchEvent(new CustomEvent("open-global-search"))}
            title="Search calculators"
            className="lg:hidden p-2 text-muted-foreground hover:text-foreground"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Mobile hamburger */}
          <button
            onClick={() => setMobileOpen(o => !o)}
            className="lg:hidden p-2 text-muted-foreground hover:text-foreground"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          </div>
        </div>

        {/* Category tabs — dropped to their own row so they wrap to a second line
            instead of overflowing/scrolling off-screen when there isn't enough width. */}
        <div className="hidden lg:flex flex-wrap items-center gap-0.5 pb-2 -mt-0.5">
            {CATEGORIES.map(cat => {
              const isOpen = activeCategory === cat.key;
              const isCatActive = activeCategoryKey === cat.key;
              return (
                <div key={cat.key} className="relative">
                  <button
                    onClick={(e) => toggleCategory(cat.key, e)}
                    className={`flex items-center gap-0.5 px-1.5 py-1.5 text-[10.5px] font-mono font-bold tracking-tight rounded-md transition-all duration-150 whitespace-nowrap ${
                      isOpen || isCatActive
                        ? "text-primary bg-primary/10"
                        : "text-sky-400 hover:text-sky-300 hover:bg-sky-400/10"
                    }`}
                  >
                    {cat.label}
                    <ChevronDown className={`w-2.5 h-2.5 transition-transform duration-200 shrink-0 ${isOpen ? "rotate-180" : ""}`} />
                  </button>

                  {isOpen && (
                    <div
                      className={`fixed rounded-xl border border-border bg-card/98 backdrop-blur-xl shadow-2xl z-[200] ${
                        cat.twoCol ? "w-[900px]" : "w-80"
                      }`}
                      style={{ top: `${dropdownTop}px`, left: `${dropdownLeft}px` }}
                    >
                      <div className="px-3 pt-3 pb-1">
                        <p className="text-[11px] font-mono text-amber-400/70 uppercase tracking-widest px-2 pb-2 border-b border-amber-400/20 mb-2">
                          {cat.fullLabel} · {cat.tools.length} tools
                        </p>
                        <div className={`${cat.twoCol ? "grid grid-cols-3 gap-x-1.5" : ""} max-h-[70vh] overflow-y-auto custom-scrollbar`}>
                          {cat.tools.map((tool, i) => (
                            (tool as any).header ? (
                              <div
                                key={`header-${i}`}
                                className="col-span-3 px-2 pt-3 pb-1 text-[10px] font-mono font-bold text-amber-400 uppercase tracking-widest border-b border-amber-400/20 mb-1 mt-1 first:mt-0"
                              >
                                {(tool as any).header}
                              </div>
                            ) : tool.href ? (
                              <button
                                key={tool.path}
                                onClick={() => navigate(tool.href!)}
                                className={`w-full text-left px-2 py-1.5 rounded-lg transition-all mb-0.5 flex items-start gap-1.5 hover:bg-amber-400/10 border border-transparent hover:border-amber-400/15 ${
                                  isToolActive(tool.href!) ? "bg-amber-400/10 border-amber-400/25" : ""
                                }`}
                              >
                                <div className="flex-1 min-w-0">
                                  <div className="text-[11px] font-semibold text-white leading-tight flex items-center gap-1 flex-wrap">
                                    {tool.label}
                                    <span className="text-[9px] font-mono font-bold text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded px-1 py-0.5 shrink-0">AutoSpec</span>
                                  </div>
                                  <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{tool.desc}</div>
                                </div>
                              </button>
                            ) : (
                              <button
                                key={tool.path}
                                onClick={() => navigate(tool.path)}
                                className={`w-full text-left px-2 py-1.5 rounded-lg transition-all mb-0.5 border ${
                                  isToolActive(tool.path)
                                    ? "bg-amber-400/10 border-amber-400/25 text-amber-400"
                                    : "border-transparent hover:bg-amber-400/8 hover:border-amber-400/12"
                                }`}
                              >
                                <div className={`text-[11px] font-semibold leading-tight ${isToolActive(tool.path) ? "text-amber-400" : "text-white"}`}>{tool.label}</div>
                                <div className="text-[10px] text-zinc-400 mt-0.5 leading-tight">{tool.desc}</div>
                              </button>
                            )
                          ))}
                        </div>
                      </div>
                      <div className="border-t border-border px-3 py-2 space-y-1.5">
                        {cat.key === "automation" && (
                          <button
                            onClick={() => navigate("/vfd-sizer")}
                            className="flex items-center justify-between w-full px-3 py-1.5 rounded-lg bg-[#FFB800]/10 text-[#FFB800] hover:bg-[#FFB800]/20 transition-all text-[13px] font-mono font-bold uppercase tracking-wider border border-[#FFB800]/25 hover:border-[#FFB800]/50"
                          >
                            <span>All AutoSpec Tools — Full Drive & Motion Suite</span>
                            <span className="opacity-70">→</span>
                          </button>
                        )}
                        <a
                          href={PLATFORM_URL}
                          className="flex items-center justify-between w-full px-3 py-1.5 rounded-lg bg-white/5 text-white hover:bg-white/10 transition-all text-[13px] font-mono font-bold uppercase tracking-wider"
                        >
                          Full Platform — kojie.works
                          <span className="opacity-70">→</span>
                        </a>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
        </div>

        {/* Mobile menu */}
        {mobileOpen && (
          <div className="lg:hidden py-3 border-t border-border space-y-1">
            {CATEGORIES.map(cat => (
              <div key={cat.key}>
                <button
                  onClick={() => setExpandedMobile(prev => prev === cat.key ? null : cat.key)}
                  className={`w-full flex items-center justify-between px-3 py-2.5 text-xs font-mono font-bold rounded-lg transition-all ${
                    activeCategoryKey === cat.key
                      ? "text-primary bg-primary/10"
                      : "text-sky-400 hover:text-sky-300 hover:bg-sky-400/10"
                  }`}
                >
                  {cat.label}
                  <ChevronDown className={`w-3 h-3 transition-transform ${expandedMobile === cat.key ? "rotate-180" : ""}`} />
                </button>
                {expandedMobile === cat.key && (
                  <div className="pl-3 mt-0.5 space-y-0.5 max-h-[50vh] overflow-y-auto custom-scrollbar">
                    {cat.tools.map((tool, i) => (
                      (tool as any).header ? (
                        <div key={`mhdr-${i}`} className="px-2 pt-2 pb-0.5 text-[13px] font-mono font-bold text-sky-400 uppercase tracking-widest border-b border-sky-400/20">
                          {(tool as any).header}
                        </div>
                      ) : tool.href ? (
                        <button
                          key={tool.path}
                          onClick={() => navigate(tool.href!)}
                          className="w-full text-left px-3 py-2 text-xs rounded-lg transition-all flex items-center gap-1.5 text-white hover:text-white/70"
                        >
                          {tool.label}
                          <span className="text-[10px] font-mono text-amber-400 bg-amber-400/10 border border-amber-400/20 rounded px-1 py-0.5">AutoSpec</span>
                        </button>
                      ) : (
                        <button
                          key={tool.path}
                          onClick={() => navigate(tool.path)}
                          className={`w-full text-left px-3 py-2 text-xs rounded-lg transition-all ${
                            isToolActive(tool.path) ? "text-white bg-white/8" : "text-white hover:text-white/70"
                          }`}
                        >
                          {tool.label}
                        </button>
                      )
                    ))}
                  </div>
                )}
              </div>
            ))}
            {/* Mobile — Regulations */}
            <button
              onClick={() => { navigate("/regulations-library"); setMobileOpen(false); }}
              className="w-full flex items-center justify-between px-3 py-2.5 text-xs font-mono font-bold rounded-lg border border-primary/40 text-primary hover:bg-primary/10 transition-all mt-1"
            >
              <span className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
                REGULATIONS
              </span>
              <span className="text-[9px] text-primary/60 uppercase tracking-widest">Start Here</span>
            </button>
            <div className="border-t border-border pt-2 mt-2 space-y-0.5">
              {TOP_LINKS.map(l => (
                <button
                  key={l.path}
                  onClick={() => navigate(l.path)}
                  className={`w-full text-left px-3 py-2.5 text-sm rounded-lg transition-all ${
                    isTopActive(l.path) ? "text-white bg-white/8" : "text-white"
                  }`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => navigate("/vfd-sizer")}
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg border border-border text-white text-sm font-mono font-bold hover:bg-white/5 transition-colors"
            >
              AUTOSPEC — Automation Tools →
            </button>
            <a
              href="/signin"
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg border border-primary/40 text-primary text-sm font-mono font-bold hover:bg-primary/10 transition-colors"
            >
              Sign In →
            </a>
            <a
              href={PLATFORM_URL}
              className="block w-full text-center mt-1 px-4 py-2.5 rounded-lg bg-primary text-primary-foreground text-sm font-bold"
            >
              Try It →
            </a>
          </div>
        )}
      </div>
    </nav>
  );
}
