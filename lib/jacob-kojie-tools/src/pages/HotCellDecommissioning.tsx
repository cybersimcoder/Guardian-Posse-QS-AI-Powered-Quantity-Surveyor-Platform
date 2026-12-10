import { useLocation } from "wouter";
import { ArrowRight, Atom, Radiation, FileCheck2, ShieldCheck, AlertTriangle, Scale, Calculator, BookOpen } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

export default function HotCellDecommissioning() {
  const [, nav] = useLocation();

  const bg = "#080b0d";
  const card = "#0f1316";
  const cardDeep = "#0a0d10";
  const border = "rgba(255,255,255,0.07)";
  const muted = "rgba(255,255,255,0.88)";
  const mutedHi = "rgba(255,255,255,0.88)";
  const fg = "#eef2f6";
  const primary = "#00c8a0";
  const primaryDim = "rgba(0,200,160,0.10)";
  const primaryBorder = "rgba(0,200,160,0.25)";
  const gold = "#d4a843";
  const violet = "#a78bfa";
  const danger = "#ef6b6b";

  // The 6 problems we keep seeing on hot cell / shielded-cell projects
  const problems = [
    {
      tag: "PURE-BETA INVENTORY",
      tone: violet,
      title: "C-14, H-3 and Ni-63 don't show up on a Geiger walk-down.",
      pain: "Hot cells used for radiopharmaceutical synthesis, low-energy tracer work, or activated component handling almost always have residual pure beta emitters. Standard 2-inch NaI scans miss them entirely. Characterization stops at gamma — and the FSS gets rejected.",
      fix: "We derive the indirect-sample plan, scan MDC, and per-isotope DCGL the way the regulator wants to read it: each number receipted, each formula cited, four agents independently re-deriving before it ships.",
      cite: "MARSSIM §6.4 · NUREG-1507 · ANSI N13.30 · 10 CFR 20.1402",
      tools: [
        { label: "MDA / MDC Calculator", path: "/mda-calculator" },
        { label: "DCGL Calculator",      path: "/dcgl-calculator" },
        { label: "Smear → Waste Class", path: "/smear-converter" },
      ],
    },
    {
      tag: "CLASS 1 BY DEFAULT",
      tone: danger,
      title: "Hot cells are Class 1 survey areas. There is no shortcut.",
      pain: "Operational history of a hot cell — direct contact with un-encapsulated radioactive material — forces MARSSIM Class 1 designation. That means 100 % scan coverage and a statistically defensible Sign / WRS sample minimum. Most submittals we review under-scope by 40 – 70 %.",
      fix: "We size the survey unit, run the Sign/WRS sample-size math, and generate the scan-grid coverage plan. Every assumption is a math-receipted CI. Re-runs are free; the audit chain stays intact.",
      cite: "MARSSIM §4.4 (Classification) · §5.5.2.5 (Sample Size) · §6.7 (Scan)",
      tools: [
        { label: "Sample Size Calculator", path: "/sample-size-calculator" },
        { label: "WRS / Sign Test",        path: "/wrs-calculator" },
        { label: "Scan Grid Planner",      path: "/scan-planner" },
      ],
    },
    {
      tag: "ACTIVATION IN THE SHIELD",
      tone: gold,
      title: "The shielding wall is the contamination.",
      pain: "Steel rebar, leaded glass, depleted-uranium plugs, and cell-wall concrete picked up neutrons for every minute the cell ran hot. Co-60, Eu-152, Eu-154 and Cs-134 quietly accumulate where nobody is sampling. Demolition crews discover them with a portal monitor at the truck scale — too late.",
      fix: "We back-calculate activation inventory from documented operating history (flux × time × cross-section), cross-check with four-model AI consensus on the operational records, and flag the volumes that need pre-demolition characterization — before the dumpster shows up.",
      cite: "NUREG/CR-3474 (Activation) · IAEA TRS-389 · ASTM E1854",
      tools: [
        { label: "Radioactive Decay",   path: "/radioactive-decay-calculator" },
        { label: "Hot Spot Evaluator", path: "/hotspot-evaluator" },
        { label: "Sum of Fractions",    path: "/sum-of-fractions" },
      ],
    },
    {
      tag: "RECORDS GAP (1960–1995)",
      tone: primary,
      title: "Half the cells we touch have no usable operational log.",
      pain: "University and hospital hot cells from the 60s through the 90s often have a one-page commissioning memo and nothing else. Spill events, tracer experiments, and source changes were handwritten in lab notebooks that are now in a basement. The PSDAR can't be defended on memory.",
      fix: "Four AI agents (GPT-5, Claude Sonnet, Gemini, Grok) independently reconstruct the likely isotope inventory from whatever artifacts survive — purchase orders, dose records, decay-storage logs, anecdotal interviews — and only converge when they agree (Fleiss' κ ≥ 0.75, CV ≤ 1.0 %). Whatever ships gets a sha256 receipt.",
      cite: "10 CFR 50.75 (g) records · NUREG-1757 Vol 2 §3 · DOE-STD-1120",
      tools: [
        { label: "NuDat Live Database", path: "/nudat-lookup" },
        { label: "Decom Cost Estimate", path: "/decom-cost-estimate" },
        { label: "ALARA Dose Estimator", path: "/alara-calculator" },
      ],
    },
    {
      tag: "DCGL PER SURFACE",
      tone: violet,
      title: "Leaded glass, manipulator boots, drain traps — each needs its own DCGL.",
      pain: "Hot cells aren't a single survey unit. The leaded viewing window, the master-slave manipulator boots, the floor drain trap, the HEPA plenum and the cell-wall paint each have different geometries, different removal factors, and different DCGL_W values. A single composite number fails on review.",
      fix: "We derive surface-specific DCGLs (dpm/100 cm² for accessible surfaces, Bq/g for volumetric), roll up via Sum-of-Fractions for multi-isotope mixtures, and document the derivation chain so the reviewer can re-run our math on their own paper.",
      cite: "MARSSIM Table 4.2 · 10 CFR 20 App B · ISO 7503-1",
      tools: [
        { label: "DCGL Calculator",     path: "/dcgl-calculator" },
        { label: "Smear Analysis",      path: "/smear-analysis-calculator" },
        { label: "Sum of Fractions",    path: "/sum-of-fractions" },
      ],
    },
    {
      tag: "PSDAR / DCE UNDER-SCOPE",
      tone: danger,
      title: "The cost estimate is wrong because the characterization is wrong.",
      pain: "NUREG/CR-6174 cost estimates run 30 – 200 % over baseline when the radiological inventory is guessed instead of derived. The math is the schedule. A bad number on page 3 is a six-figure overrun on month 18.",
      fix: "Every line in the DCE traces to a math-receipted CI in the CMII Vault. PCO-driven re-baselines are atomic. Status accounting is always available — that's CMII Principle 7, not a slogan.",
      cite: "10 CFR 50.75 · NUREG/CR-6174 · NUREG-1713 · DOE O 413.3B",
      tools: [
        { label: "Decom Cost Estimate", path: "/decom-cost-estimate" },
        { label: "EVM Dashboard",        path: "/evm-dashboard" },
        { label: "Risk Register & Monte Carlo", path: "/risk-register" },
      ],
    },
  ];

  // What we actually deliver (the offering, not the philosophy)
  const deliverables = [
    {
      kind: "CHARACTERIZATION PACKAGE",
      what: "Survey unit map · Class 1/2/3 designation memo · per-surface DCGL derivation · scan MDC · indirect sample plan · isotope inventory with citation chain.",
      regs: "MARSSIM Ch. 4–6 · NUREG-1507",
      tone: primary,
    },
    {
      kind: "FSS PLAN & WORK PACKAGE",
      what: "Sample size by Sign/WRS · scan-grid layout · QC gates · data normalization spec · acceptance criteria · field-ready paperwork.",
      regs: "MARSSIM §5 · ANSI N42.49 · ASME NQA-1",
      tone: gold,
    },
    {
      kind: "PSDAR / DCE SUBMITTAL",
      what: "Decommissioning cost estimate broken down by activity · funding-assurance worksheet · schedule with float · 10 CFR 50.75 paragraph-by-paragraph cross-walk.",
      regs: "10 CFR 50.75 · 50.82 · NUREG-1713",
      tone: violet,
    },
    {
      kind: "AUDIT CHAIN ON EVERY NUMBER",
      what: "Every input, formula, and answer carried in the CMII Vault as a hash-chained CI. Re-baselines are atomic. Regulator can re-derive anything by walking the chain. No silent fallbacks.",
      regs: "EIA-649C · ASME NQA-1 Req.3 · CMII Principle 7",
      tone: primary,
    },
  ];

  const stats = [
    { v: "4×", label: "agent consensus", sub: "GPT-5 · Claude · Gemini · Grok" },
    { v: "≤ 1.0 %", label: "CV gate", sub: "Iglewicz & Hoaglin (1993)" },
    { v: "≥ 0.75", label: "Fleiss' κ", sub: "agreement floor before release" },
    { v: "sha256", label: "per CI", sub: "every revision · every baseline" },
  ];

  // Full regulatory framework — every layer that touches a hot-cell D&D job
  const regulations: Array<{ layer: string; tone: string; refs: { code: string; title: string }[] }> = [
    { layer: "NRC — DECOMMISSIONING", tone: primary, refs: [
      { code: "10 CFR 20 Subpart E",   title: "Radiological criteria for license termination — 25 mrem/yr TEDE + ALARA" },
      { code: "10 CFR 20.1402",        title: "Unrestricted use criteria" },
      { code: "10 CFR 20.1403",        title: "Restricted use + institutional controls (≤ 100 mrem/yr w/ controls)" },
      { code: "10 CFR 20.1404",        title: "Alternate criteria with NRC approval" },
      { code: "10 CFR 30.36",          title: "Materials-license termination — byproduct material licensees" },
      { code: "10 CFR 35.92",          title: "Decay-in-storage for medical-use isotopes" },
      { code: "10 CFR 50.75 / 50.82",  title: "Power-reactor financial assurance + license-termination plan" },
    ]},
    { layer: "NRC — WORKER & WASTE", tone: primary, refs: [
      { code: "10 CFR 20 Subpart C",   title: "Occupational dose limits — 5 rem/yr TEDE · 50 rem/yr extremity" },
      { code: "10 CFR 20.1003",        title: "Definitions — TEDE, CEDE, DAC, ALI, derived limits" },
      { code: "10 CFR 20 App. B",      title: "Annual Limits on Intake + DAC per radionuclide" },
      { code: "10 CFR 20.1601 / 1602", title: "Control of high & very-high radiation areas" },
      { code: "10 CFR 61.55",          title: "Waste classification — Class A / B / C concentration tables" },
      { code: "10 CFR 71",             title: "Packaging & transportation of radioactive material (Type A / B)" },
    ]},
    { layer: "GUIDANCE — NUREG / EPA-MARSSIM", tone: gold, refs: [
      { code: "NUREG-1575",        title: "MARSSIM — the survey & site-investigation manual the FSS lives in" },
      { code: "NUREG-1576",        title: "MARLAP — laboratory analytical protocols (sample chain → result)" },
      { code: "NUREG-1505",        title: "Nonparametric statistics — Sign + WRS test theory + tables" },
      { code: "NUREG-1507",        title: "Minimum Detectable Concentrations with typical field instruments" },
      { code: "NUREG-1727",        title: "NMSS Decommissioning Standard Review Plan" },
      { code: "NUREG-1757 Vol 1–3", title: "Consolidated decommissioning guidance — process · planning · financial assurance" },
      { code: "NUREG-1854",        title: "NRC staff guidance on use of dose models for decommissioning" },
      { code: "NUREG-1713",        title: "Standard format & content of License Termination Plan" },
      { code: "NUREG/CR-3474",     title: "Long-lived activation products in concrete + structural steel" },
      { code: "NUREG/CR-5849",     title: "Manual for conducting radiological surveys (MARSSIM precursor)" },
      { code: "NUREG/CR-6174",     title: "Re-evaluation of decommissioning cost estimates — unit-factor basis" },
      { code: "NUREG/CR-6364",     title: "DCGL derivation from screening dose models" },
    ]},
    { layer: "STANDARDS — ANSI / HPS / ASTM / ISO / ASME", tone: violet, refs: [
      { code: "ANSI N13.12",       title: "Surface + volume contamination — release criteria for materials & equipment" },
      { code: "ANSI/HPS N13.30",   title: "Performance criteria for radiobioassay" },
      { code: "ANSI N42.49 Pt 1",  title: "Portable handheld radiation detection instrumentation performance" },
      { code: "ANSI N42.50",       title: "Performance criteria for installed radiation portal monitors" },
      { code: "ASTM E1854",        title: "Ensuring testing consistency among multiple radiochemistry labs" },
      { code: "ASTM E1894",        title: "Selecting dosimetry systems for routine occupational use" },
      { code: "ISO 7503-1 / 2 / 3", title: "Surface contamination evaluation — α, β, low-energy β" },
      { code: "ASME NQA-1",        title: "Quality assurance for nuclear facility applications" },
    ]},
    { layer: "FEDERAL — EPA / DOT / OSHA", tone: gold, refs: [
      { code: "40 CFR 190",         title: "EPA — Environmental radiation protection standards" },
      { code: "40 CFR 192",         title: "EPA — Standards for uranium / thorium mill tailings" },
      { code: "40 CFR 61 Subpart H", title: "EPA — NESHAPS · radionuclide air emissions from DOE facilities" },
      { code: "EPA 402-R-97-016",   title: "MARSSIM joint authorship — EPA / NRC / DOE / DOD" },
      { code: "49 CFR 172",         title: "DOT — Hazardous materials table, special provisions, hazcom" },
      { code: "49 CFR 173",         title: "DOT — Shippers · general requirements for shipments & packagings (Class 7)" },
      { code: "29 CFR 1910.1096",   title: "OSHA — Ionizing radiation occupational safety standard" },
      { code: "29 CFR 1910.1450",   title: "OSHA — Lab standard for hazardous chemicals (lead, asbestos co-hazards)" },
    ]},
    { layer: "INTERNATIONAL — IAEA", tone: violet, refs: [
      { code: "IAEA GSR Part 6",   title: "Decommissioning of facilities — general safety requirements" },
      { code: "IAEA GSG-15",       title: "Storage of radioactive waste" },
      { code: "IAEA SSG-47",       title: "Decommissioning of nuclear power plants, research reactors and other nuclear fuel cycle facilities" },
      { code: "IAEA TRS-389",      title: "Cleaning + decontamination techniques for equipment & facilities" },
      { code: "IAEA SRS-2 / 19",   title: "Research-reactor decommissioning · radiological characterization" },
    ]},
    { layer: "DOE & DOE COMPLEX", tone: primary, refs: [
      { code: "10 CFR 835",      title: "DOE — Occupational radiation protection" },
      { code: "DOE O 458.1",     title: "Radiation protection of the public + the environment" },
      { code: "DOE O 413.3B",    title: "Program & project management for capital asset projects" },
      { code: "DOE O 435.1",     title: "Radioactive waste management" },
      { code: "DOE-STD-1120",    title: "Integration of ES&H into facility disposition activities" },
      { code: "DOE-STD-1153",    title: "Graded approach for evaluating doses to aquatic + terrestrial biota" },
    ]},
    { layer: "ICRP — DOSE COEFFICIENTS", tone: gold, refs: [
      { code: "ICRP 60 / 103",  title: "Recommendations of the International Commission on Radiological Protection" },
      { code: "ICRP 66",         title: "Human respiratory tract model — inhalation pathway DCFs" },
      { code: "ICRP 67 / 78",    title: "Age-dependent doses + bioassay interpretation for intakes" },
      { code: "ICRP 107",        title: "Nuclear decay data for dosimetric calculations (NuDat basis)" },
      { code: "ICRP 119",        title: "Compendium of dose coefficients based on Publication 60" },
    ]},
  ];

  // Calculation stack — every formula a hot-cell job actually needs
  const calculations: Array<{ kind: string; name: string; formula: string; what: string; cite: string; tool?: { label: string; path: string } }> = [
    { kind: "DECAY",            name: "Radioactive decay",                       formula: "A(t) = A₀ · e^(−λt)     λ = ln 2 / T½",                         what: "Source-term decay between operational shutdown and survey date.",                            cite: "ICRP 107 · NuDat 3.0",                       tool: { label: "Radioactive Decay",   path: "/radioactive-decay-calculator" } },
    { kind: "MDC (STATIC)",     name: "Currie minimum detectable concentration", formula: "MDC = (4.65√(Bt) + 3) / (T · ε · A · R)",                       what: "Demonstrates the instrument can resolve DCGL/4 in a static count.",                          cite: "NUREG-1507 §6 · Currie (1968)",              tool: { label: "MDA / MDC Calculator", path: "/mda-calculator" } },
    { kind: "MDC (SCAN)",       name: "Scan minimum detectable concentration",   formula: "MDC_scan = (d′ · √Bᵢ) / (Bᵢ · p · √(60/i)) · 1/(εᵢ · εₛ · A)", what: "Continuous-scan MDC at walking speed. p = surveyor efficiency.",                              cite: "NUREG-1507 §6.7 · MARSSIM Eq 6-10",          tool: { label: "Scan Grid Planner",   path: "/scan-planner" } },
    { kind: "DCGL_W",           name: "Derived concentration guideline level",    formula: "DCGL_W = (25 mrem yr⁻¹) / DCF_pathway      (RESRAD / DandD)",   what: "Surface or volume concentration corresponding to the 25 mrem/yr public-dose limit.",          cite: "10 CFR 20.1402 · NUREG/CR-6364",             tool: { label: "DCGL Calculator",      path: "/dcgl-calculator" } },
    { kind: "DCGL_EMC",         name: "Elevated measurement comparison",          formula: "DCGL_EMC = AF(A) · DCGL_W                   AF from MARSSIM Tab 8.4", what: "Area factor scales the limit for the size of a hotspot survey unit.",                         cite: "MARSSIM §8.5.2 · §8.5.3",                    tool: { label: "Hot Spot Evaluator",  path: "/hotspot-evaluator" } },
    { kind: "Σ FRACTIONS",      name: "Multi-isotope clearance",                  formula: "Σᵢ (Cᵢ / DCGLᵢ) ≤ 1",                                            what: "Each isotope contributes its fraction of the dose limit; gate the mixture.",                  cite: "MARSSIM §4.3.3 · 10 CFR 20.1402",            tool: { label: "Sum of Fractions",    path: "/sum-of-fractions" } },
    { kind: "N (SIGN)",         name: "Sign-test sample size",                    formula: "N = ((Z_{1−α} + Z_{1−β})²) / (Sign p − 0.5)²    (× 1.2 inflation)", what: "Class 1/2 areas without a reference area; non-radiological-concern test.",                    cite: "MARSSIM §5.5.2.4 · NUREG-1505",              tool: { label: "Sample Size Calc",    path: "/sample-size-calculator" } },
    { kind: "N (WRS)",          name: "Wilcoxon Rank Sum sample size",            formula: "N = ((Z_{1−α} + Z_{1−β})² · 1) / (3(Pr − 0.5)²)   per area",     what: "Class 1 areas with a reference background area.",                                             cite: "MARSSIM §5.5.2.5 · NUREG-1505",              tool: { label: "WRS / Sign Test",     path: "/wrs-calculator" } },
    { kind: "Δ/σ",              name: "Relative shift — drives the sample count", formula: "Δ/σ = (DCGL_W − LBGR) / σ",                                       what: "Sets Pr (the WRS power parameter). < 1 → many more samples; > 3 → few.",                       cite: "MARSSIM §5.5.2.3",                           tool: undefined },
    { kind: "ACTIVATION",       name: "Neutron-activation buildup",               formula: "N(t) = (Φ · σ · N₀ / λ) · (1 − e^(−λt))",                       what: "Inventory of Co-60, Eu-152/154, Cs-134 in shield from operating history (Φ × t × σ).",         cite: "NUREG/CR-3474 · IAEA TRS-389",               tool: undefined },
    { kind: "SHIELDING",        name: "Broad-beam attenuation w/ buildup",        formula: "I(x) = I₀ · B(μx) · e^(−μx)",                                    what: "Pb / concrete / steel / water shield design + survey-position dose check.",                   cite: "NCRP 49 · NCRP 151",                         tool: { label: "Radiation Shielding", path: "/radiation-shielding-calculator" } },
    { kind: "DOSE RATE",        name: "Point-source gamma dose rate",             formula: "Ḋ(r) = Γ · A / r²       (line/area sources by integration)",     what: "Stay-time computation against 10 CFR 835.603 area-posting limits.",                           cite: "10 CFR 835.603 · NCRP 151",                  tool: { label: "Dose Rate & Stay Time", path: "/dose-rate-stay-time" } },
    { kind: "INTERNAL",         name: "DAC-hour intake → CEDE",                   formula: "CEDE = (DAC-hours / 2000) · 5 rem        per inhalation pathway", what: "Bioassay-driven internal-dose accounting for PET / radiopharm hot-cell workers.",             cite: "10 CFR 20.1201 · 10 CFR 20 App. B · ICRP 66/78", tool: { label: "Air Sample Report",   path: "/air-sample-calculator" } },
    { kind: "TEDE",             name: "Total effective dose equivalent",          formula: "TEDE = EDE_external + CEDE_internal",                            what: "Compliance summation per worker / per public receptor.",                                       cite: "10 CFR 20.1003 · ICRP 60/103",               tool: { label: "ALARA Estimator",     path: "/alara-calculator" } },
    { kind: "SMEAR → Aₛ",       name: "Removable surface activity",               formula: "Aₛ = (CPM_net · 100) / (ε · A_smear · R)        [dpm/100 cm²]",  what: "Direct conversion from swipe count to release-criteria units.",                                cite: "ISO 7503-1 · 10 CFR 835 App. D",             tool: { label: "Smear Analysis",      path: "/smear-analysis-calculator" } },
    { kind: "WASTE CLASS",      name: "10 CFR 61.55 LLW class",                   formula: "Σ (Cᵢ / Lᵢ_Class A) ≤ 1     then re-test for B / C tables",      what: "Class A vs B vs C disposal pathway determination per radionuclide table.",                    cite: "10 CFR 61.55 · NUREG-1854",                  tool: { label: "Waste Classification", path: "/waste-classification" } },
    { kind: "TI · A1/A2",       name: "Transport Index + Type A/B threshold",     formula: "TI = Ḋ_max(1 m) [mrem h⁻¹]      A_pkg / A1 ≤ 1 → Type A package", what: "DOT Class-7 shipping classification — package contents vs A1/A2 limits.",                     cite: "10 CFR 71 · 49 CFR 173.435",                 tool: undefined },
    { kind: "PSDAR COST",       name: "Decommissioning cost estimate",            formula: "C_total = Σⱼ (UF_j · Q_j) · (1 + contingency)     per WBS",      what: "NUREG/CR-6174 unit-factor cost roll-up + Monte Carlo P50/P80 contingency.",                    cite: "NUREG/CR-6174 · NUREG-1713 · 10 CFR 50.75",  tool: { label: "Decom Cost Estimate", path: "/decom-cost-estimate" } },
  ];

  return (
    <>
      <SiteMeta
        title="Hot Cell Decommissioning — Math-Verified Characterization, FSS & PSDAR | Verified AI Systems"
        description="Hot-cell and shielded-cell decommissioning service offering: pure-beta characterization (C-14, H-3, Ni-63), MARSSIM Class 1 FSS planning, activation inventory in shielding, records reconstruction, surface-specific DCGL derivation, and 10 CFR 50.75 cost estimates — every number sha256-receipted in the CMII Vault."
        keywords="hot cell decommissioning, shielded cell decommissioning, MARSSIM Class 1 final status survey, C-14 H-3 characterization, neutron activation shielding, university research reactor decommissioning, hospital hot cell PSDAR, NUREG-1757, NUREG/CR-6174, DCGL derivation, hot cell DCGL, hot cell FSS"
        path="/hot-cell-decommissioning"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Nuclear", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 3, "name": "Hot Cell Decommissioning", "item": "https://kojie.works/kojie-tools/hot-cell-decommissioning" },
            ],
          },
          {
            "@context": "https://schema.org",
            "@type": "Service",
            "serviceType": "Hot Cell Decommissioning Characterization & FSS Planning",
            "provider": { "@type": "Organization", "name": "Verified AI Systems", "parentOrganization": { "@type": "Organization", "name": "Guardian Posse, LLC" } },
            "areaServed": "United States",
            "description": "Math-verified characterization, MARSSIM Class 1 final status survey planning, activation-inventory reconstruction, surface-specific DCGL derivation, and 10 CFR 50.75 decommissioning cost estimates for hot cells and shielded cells at research reactors, university medical centers, and hospital nuclear medicine facilities.",
          },
        ]}
      />

      <div style={{ background: bg, minHeight: "100vh", fontFamily: "'Raleway', system-ui, sans-serif", color: fg, position: "relative", overflow: "hidden" }}>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;600;700&family=Raleway:wght@400;500;600;700&family=JetBrains+Mono:wght@400;500;700&display=swap" />

        <div style={{ height: 3, background: `linear-gradient(90deg, transparent 0%, ${primary} 30%, ${gold} 70%, transparent 100%)` }} />
        <div style={{ position: "absolute", top: 60, left: -120, width: 700, height: 460, background: "radial-gradient(ellipse, rgba(167,139,250,0.08) 0%, transparent 65%)", pointerEvents: "none" }} />

        <div style={{ maxWidth: 1240, margin: "0 auto", padding: "44px 24px 64px", position: "relative" }}>

          {/* Kicker */}
          <div style={{ display: "flex", justifyContent: "center", marginBottom: 22 }}>
            <div style={{ display: "inline-flex", alignItems: "center", gap: 10, padding: "7px 18px", borderRadius: 999, background: "rgba(167,139,250,0.10)", border: `1px solid rgba(167,139,250,0.30)`, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.12em", fontWeight: 700 }}>
              <Atom style={{ width: 12, height: 12 }} /> NUCLEAR D&amp;D · HOT-CELL SERVICE LINE · v1.0
            </div>
          </div>

          {/* Hero */}
          <div style={{ textAlign: "center", marginBottom: 14 }}>
            <h1 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: "clamp(36px, 6.4vw, 58px)", fontWeight: 700, lineHeight: 1.02, margin: "0 0 12px", letterSpacing: "-0.015em" }}>
              Hot Cells. Where the Records Stop and the <span style={{ color: gold, fontStyle: "italic" }}>Math Begins.</span>
            </h1>
            <p style={{ fontSize: 15, color: mutedHi, lineHeight: 1.55, margin: "0 auto", maxWidth: 760 }}>
              Research-reactor hot cells, hospital nuclear-medicine cells, university radiochemistry boxes — all the same problem: pure-beta inventory, neutron-activated shielding, and a paper trail that ends in 1987.
              We don't tear them down. <span style={{ color: fg }}>We build the math layer that makes the tear-down defensible.</span>
            </p>
          </div>

          {/* Stat strip */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12, margin: "28px 0 36px" }}>
            {stats.map(s => (
              <div key={s.label} style={{ padding: "14px 14px", background: card, border: `1px solid ${border}`, borderRadius: 10, textAlign: "center" }}>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, color: gold, lineHeight: 1, marginBottom: 4 }}>{s.v}</div>
                <div style={{ fontSize: 12.5, color: mutedHi, fontFamily: "'JetBrains Mono', monospace", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: 4 }}>{s.label}</div>
                <div style={{ fontSize: 12.5, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.4 }}>{s.sub}</div>
              </div>
            ))}
          </div>

          {/* The six problems */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>Six problems we fix on every hot-cell job</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 420px), 1fr))", gap: 14, marginBottom: 36 }}>
            {problems.map(p => (
              <div key={p.tag} style={{ padding: "20px 22px", background: card, border: `1px solid ${border}`, borderLeft: `3px solid ${p.tone}`, borderRadius: 12, display: "flex", flexDirection: "column" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 8, flexWrap: "wrap", gap: 6 }}>
                  <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: p.tone, fontWeight: 700, letterSpacing: "0.12em" }}>§ {p.tag}</span>
                  <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.04em" }}>MATH-VERIFIED</span>
                </div>
                <div style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg, marginBottom: 10, lineHeight: 1.2 }}>{p.title}</div>
                <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: "0 0 12px" }}>{p.pain}</p>
                <p style={{ fontSize: 13, color: fg, lineHeight: 1.6, margin: "0 0 14px", paddingLeft: 12, borderLeft: `2px solid ${p.tone}` }}>
                  <span style={{ color: p.tone, fontWeight: 700, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, letterSpacing: "0.1em", display: "block", marginBottom: 4 }}>HOW WE FIX IT</span>
                  {p.fix}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 10 }}>
                  {p.tools.map(t => (
                    <button
                      key={t.path}
                      onClick={() => nav(t.path)}
                      style={{ padding: "5px 10px", borderRadius: 6, background: "rgba(255,255,255,0.04)", border: `1px solid ${border}`, color: mutedHi, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, letterSpacing: "0.02em" }}
                      data-testid={`tool-${t.path.replace(/\//g, "-")}`}
                    >
                      {t.label} →
                    </button>
                  ))}
                </div>
                <div style={{ marginTop: "auto", paddingTop: 10, borderTop: `1px dashed ${border}`, fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.04em" }}>
                  {p.cite}
                </div>
              </div>
            ))}
          </div>

          {/* Regulatory framework */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginTop: 8, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>The full regulatory framework that governs the work</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 26px", marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16 }}>
              <Scale style={{ width: 16, height: 16, color: gold }} />
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg }}>Eight regulatory layers — every line is a hard cite</span>
            </div>
            <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: "0 0 18px" }}>
              A hot cell isn't governed by a single rule. NRC sets the dose limits and the survey rigor; EPA owns the air emissions and shares MARSSIM authorship; DOT owns the truck;
              OSHA owns the worker; IAEA and DOE add their own overlays for research reactors and federal sites; ANSI/HPS/ASTM/ISO/ASME translate the rules into testable methods; ICRP supplies the dose coefficients underneath all of it.
              <span style={{ color: gold }}> Anything missing here gets a sha256-receipted CI added to the project's regulatory baseline.</span>
            </p>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 380px), 1fr))", gap: 12 }}>
              {regulations.map(g => (
                <div key={g.layer} style={{ padding: "16px 18px", background: card, border: `1px solid ${border}`, borderTop: `3px solid ${g.tone}`, borderRadius: 10 }}>
                  <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: g.tone, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 12 }}>§ {g.layer}</div>
                  <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                    {g.refs.map(r => (
                      <div key={r.code} style={{ display: "grid", gridTemplateColumns: "165px 1fr", gap: 10, alignItems: "baseline" }}>
                        <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.02em", fontWeight: 600 }}>{r.code}</span>
                        <span style={{ fontSize: 13, color: mutedHi, lineHeight: 1.45 }}>{r.title}</span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Calculation stack */}
          <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
            <div style={{ height: 1, flex: 1, background: border }} />
            <p style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: muted, textTransform: "uppercase", letterSpacing: "0.18em", margin: 0 }}>The calculation stack — every formula a hot-cell job actually needs</p>
            <div style={{ height: 1, flex: 1, background: border }} />
          </div>

          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 26px", marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <Calculator style={{ width: 16, height: 16, color: primary }} />
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg }}>18 calculations · cited · in your cart</span>
            </div>
            <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: "0 0 18px" }}>
              Every number on a hot-cell submittal can be traced back to one of the formulas below.
              We carry each one as a math-receipted CI: the inputs, the reference, the version of the constant table, and the answer — sha256-linked to its parent revision.
              <span style={{ color: gold }}> If a regulator wants to re-run our math on their own paper, they can.</span>
            </p>

            {/* desktop table-like grid */}
            <div style={{ display: "grid", gridTemplateColumns: "1fr", gap: 6 }}>
              <div style={{ display: "grid", gridTemplateColumns: "120px 1.4fr 2.2fr 1.6fr 165px", gap: 12, padding: "8px 10px", borderBottom: `1px solid ${border}` }}>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", textTransform: "uppercase" }}>Kind</span>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", textTransform: "uppercase" }}>Name</span>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", textTransform: "uppercase" }}>Formula</span>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", textTransform: "uppercase" }}>What it does</span>
                <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: muted, letterSpacing: "0.12em", textTransform: "uppercase", textAlign: "right" }}>Citation · Tool</span>
              </div>
              {calculations.map((c, i) => (
                <div key={c.kind + c.name} style={{ display: "grid", gridTemplateColumns: "120px 1.4fr 2.2fr 1.6fr 165px", gap: 12, padding: "12px 10px", background: i % 2 === 0 ? "rgba(255,255,255,0.025)" : "transparent", borderRadius: 8, alignItems: "start" }}>
                  <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: primary, fontWeight: 700, letterSpacing: "0.08em" }}>{c.kind}</span>
                  <span style={{ fontSize: 13, color: fg, fontWeight: 600, lineHeight: 1.4 }}>{c.name}</span>
                  <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: gold, lineHeight: 1.55, letterSpacing: "0.01em" }}>{c.formula}</span>
                  <span style={{ fontSize: 12.5, color: mutedHi, lineHeight: 1.5 }}>{c.what}</span>
                  <div style={{ textAlign: "right", display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
                    <span style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: violet, letterSpacing: "0.02em", lineHeight: 1.4 }}>{c.cite}</span>
                    {c.tool && (
                      <button
                        onClick={() => nav(c.tool!.path)}
                        style={{ background: "transparent", border: "none", color: primary, cursor: "pointer", fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, padding: 0, letterSpacing: "0.02em" }}
                        data-testid={`calc-tool-${c.tool.path.replace(/\//g, "-")}`}
                      >
                        {c.tool.label} →
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ marginTop: 18, padding: "12px 14px", background: card, border: `1px solid ${border}`, borderRadius: 8, display: "flex", alignItems: "center", gap: 10 }}>
              <BookOpen style={{ width: 14, height: 14, color: gold, flexShrink: 0 }} />
              <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: 0 }}>
                <span style={{ color: gold, fontFamily: "'JetBrains Mono', monospace", fontSize: 13, fontWeight: 700, letterSpacing: "0.08em" }}>READING ORDER &nbsp;·&nbsp;</span>
                For a clean derivation chain on a hot-cell project, the math runs in this order:
                <span style={{ color: fg }}> Decay → MDC (static) → MDC (scan) → DCGL_W → DCGL_EMC → Σ Fractions → N (Sign or WRS via Δ/σ) → Activation → Shielding → Dose Rate → Internal → TEDE → Smear → Waste Class → TI/A1·A2 → PSDAR Cost.</span>
                {" "}Skip a step and you'll re-do the FSS twice.
              </p>
            </div>
          </div>

          {/* What we deliver */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "26px 28px", marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <FileCheck2 style={{ width: 16, height: 16, color: primary }} />
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 22, fontWeight: 700, color: fg }}>What ships when you hire us</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 280px), 1fr))", gap: 12 }}>
              {deliverables.map(d => (
                <div key={d.kind} style={{ padding: "16px 18px", background: card, border: `1px solid ${border}`, borderTop: `3px solid ${d.tone}`, borderRadius: 10 }}>
                  <div style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: d.tone, fontWeight: 700, letterSpacing: "0.12em", marginBottom: 8 }}>{d.kind}</div>
                  <p style={{ fontSize: 13, color: mutedHi, lineHeight: 1.6, margin: "0 0 10px" }}>{d.what}</p>
                  <div style={{ fontSize: 12.5, fontFamily: "'JetBrains Mono', monospace", color: gold, letterSpacing: "0.04em" }}>{d.regs}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Who this is for */}
          <div style={{ background: card, border: `1px solid ${border}`, borderRadius: 16, padding: "22px 26px", marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 14 }}>
              <Radiation style={{ width: 16, height: 16, color: gold }} />
              <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 20, fontWeight: 700, color: fg }}>Who this is for</span>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 220px), 1fr))", gap: 12 }}>
              {[
                { who: "University research reactors",        ex: "AGN-201 · TRIGA · UTR · subcritical assemblies in TCD" },
                { who: "Hospital nuclear medicine",            ex: "Cyclotron-fed PET prep · radiopharmaceutical compounding hot cells" },
                { who: "Academic medical centers",             ex: "Smith-East class — pure beta tracer labs · KUMC · 32k sqft / 4 levels" },
                { who: "DOE legacy facilities",                ex: "Decommissioning under DOE O 458.1 with NRC-equivalent rigor" },
                { who: "Materials licensees (10 CFR 30/40)",   ex: "Sealed-source vault rooms · industrial radiography vaults" },
                { who: "Architect / engineer firms",           ex: "Subbed in for the radiological math when the prime team doesn't have it" },
              ].map(b => (
                <div key={b.who} style={{ padding: "12px 14px", background: cardDeep, border: `1px solid ${border}`, borderRadius: 8 }}>
                  <div style={{ fontSize: 13, color: fg, fontWeight: 600, marginBottom: 4 }}>{b.who}</div>
                  <div style={{ fontSize: 13, color: muted, fontFamily: "'JetBrains Mono', monospace", lineHeight: 1.5 }}>{b.ex}</div>
                </div>
              ))}
            </div>
          </div>

          {/* The position */}
          <div style={{ background: cardDeep, border: `1px solid ${border}`, borderRadius: 16, padding: "24px 28px", marginBottom: 36 }}>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 10 }}>
              <AlertTriangle style={{ width: 16, height: 16, color: danger }} />
              <span style={{ fontSize: 13, fontFamily: "'JetBrains Mono', monospace", color: danger, fontWeight: 700, letterSpacing: "0.14em" }}>WHAT WE DO NOT DO</span>
            </div>
            <p style={{ fontSize: 14, color: mutedHi, lineHeight: 1.65, margin: 0 }}>
              We do not move drums. We do not run a respirator program. We do not pour shotcrete.
              We are the <span style={{ color: gold, fontStyle: "italic" }}>math layer</span> that sits on top of the contractor doing those things — so that when the regulator asks &ldquo;where did this number come from?&rdquo; there is a sha256-receipted answer in the CMII Vault, every time.
              That is the offering. Nothing more, nothing less.
            </p>
          </div>

          {/* CTA */}
          <div style={{ background: card, border: `1px solid ${primaryBorder}`, borderRadius: 16, padding: "28px 28px", marginBottom: 28, textAlign: "center" }}>
            <div style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", width: 44, height: 44, borderRadius: 12, background: primaryDim, border: `1px solid ${primaryBorder}`, marginBottom: 14 }}>
              <ShieldCheck style={{ width: 22, height: 22, color: primary }} />
            </div>
            <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: 26, fontWeight: 700, margin: "0 0 8px", color: fg }}>
              Got a hot cell on the books?
            </h2>
            <p style={{ color: mutedHi, maxWidth: 580, margin: "0 auto 18px", fontSize: 14, lineHeight: 1.6 }}>
              Send us the building age, the licensed isotopes, and whatever operating records you still have.
              We will come back with a one-page characterization scoping memo — math-receipted, regulation-cited, free.
            </p>
            <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 10 }}>
              <a
                href="mailto:kojie@guardianposse.com?subject=Hot%20Cell%20Characterization%20Scoping"
                style={{ padding: "12px 22px", borderRadius: 12, background: primary, color: bg, fontWeight: 700, fontSize: 14, border: "none", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8, textDecoration: "none" }}
                data-testid="link-email-scoping"
              >
                <FileCheck2 style={{ width: 14, height: 14 }} /> Request Scoping Memo <ArrowRight style={{ width: 14, height: 14 }} />
              </a>
              <button
                onClick={() => nav("/trust")}
                style={{ padding: "12px 22px", borderRadius: 12, background: "rgba(212,168,67,0.12)", border: `1px solid rgba(212,168,67,0.35)`, color: gold, fontWeight: 700, fontSize: 14, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 8 }}
                data-testid="link-trust"
              >
                See How We Run Ourselves <ArrowRight style={{ width: 14, height: 14 }} />
              </button>
            </div>
          </div>

          {/* Footer authority */}
          <div style={{ paddingTop: 22, borderTop: `1px solid ${border}`, display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.06em" }}>
              VERIFIED AI SYSTEMS · Powered by Guardian Posse · Russellville, AR 72802
            </p>
            <p style={{ fontSize: 13, color: "rgba(255,255,255,0.7)", fontFamily: "'JetBrains Mono', monospace", margin: 0, letterSpacing: "0.04em" }}>
              MARSSIM · NUREG-1757 · NUREG/CR-6174 · 10 CFR 20 · 10 CFR 50.75 · 10 CFR 50.82 · ASME NQA-1 · EIA-649C
            </p>
          </div>

        </div>
      </div>
    </>
  );
}
