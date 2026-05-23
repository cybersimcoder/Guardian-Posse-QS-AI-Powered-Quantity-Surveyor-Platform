// Nuclide registry — single source of truth.
//
// Values merged from the pre-ontology constants previously duplicated in:
//   - DcglCalculator.tsx           (DCGL_W, scannable, half-life, notes)
//   - DacCalculator.tsx            (DAC μCi/mL, form, type)
//   - SumOfFractionsCalculator.tsx (10 CFR 61.55 Class A/B/C, isTRU,
//                                   DOE-STD-5400.5 volumetric screen)
//   - WasteClassCalculator.tsx     (authoritative 10 CFR 61.55 table —
//                                   most comprehensive class-limit set;
//                                   waste-class fields reconciled to it
//                                   in REVISION 2026-05-23-b)
//
// Wiring policy: every numerical value here MUST match the original
// calculator constant byte-for-byte. If you change a number, update
// the calculator it was sourced from at the same time and bump the
// REVISION below. Drift between the ontology and a regulation update
// is a release-blocker.

import type { Nuclide } from "./types";

export const ISOTOPES_REVISION = "2026-05-23-b";

/**
 * Master nuclide registry. Order matches the original DCGL list so
 * existing UI selects keep the same default pick (`C-14`).
 */
export const NUCLIDES: readonly Nuclide[] = [
  // ── Activation / fission products (β, γ) ────────────────────────
  {
    id: "C-14", symbol: "C-14", label: "Carbon-14 (C-14)",
    halfLife: "5,730 years", type: "beta",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 5000, scannable: true,
    dac_uCi_mL: 9e-6, dacForm: "CO₂ gas",
    // 10 CFR 61.55 Table 1 (long-lived) — C-14 is explicitly Table 1
    // (was incorrectly marked Table 2 prior to REVISION 2026-05-23-b).
    wasteTable: 1, classA_Ci_m3: 8, classC_Ci_m3: 80,
    notes: "Direct scan or smear survey. DCGL_W per NUREG-1757 Vol. 2. Detectable with Ludlum 44-9 pancake GM probe (beta, 156 keV max).",
  },
  {
    id: "H-3", symbol: "H-3", label: "Tritium (H-3)",
    halfLife: "12.3 years", type: "beta",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 15000, scannable: false,
    dac_uCi_mL: 2e-5, dacForm: "Water vapor (HTO)",
    wasteTable: 2, classA_Ci_m3: 40,
    notes: "LSC ONLY — H-3 (18.6 keV beta) is NOT detectable by direct scanning. All H-3 measurements must use liquid scintillation counting per NUREG-1757 Vol.2 §3.4.",
  },
  {
    id: "H-3g", symbol: "H-3g", label: "Tritium (elemental gas)",
    halfLife: "12.3 years", type: "beta",
    dac_uCi_mL: 2e-3, dacForm: "Elemental gas (HT)",
    notes: "Elemental tritium gas. APRs ineffective. Use HTO value if form is uncertain.",
  },
  {
    id: "Cs-137", symbol: "Cs-137", label: "Cesium-137 (Cs-137)",
    halfLife: "30.2 years", type: "gamma",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 8300, scannable: true,
    dac_uCi_mL: 6e-8, dacForm: "Class F",
    wasteTable: 2, classA_Ci_m3: 1, classB_Ci_m3: 44, classC_Ci_m3: 4600,
    notes: "Gamma emitter (661.7 keV). Detectable by direct scan (GM or NaI). Common medical/industrial source.",
  },
  {
    id: "Cs-134", symbol: "Cs-134", label: "Cesium-134",
    halfLife: "2.06 years", type: "gamma",
    dac_uCi_mL: 4e-8, dacForm: "Class F",
    notes: "Fission product co-present with Cs-137. Class F most restrictive.",
  },
  {
    id: "Co-60", symbol: "Co-60", label: "Cobalt-60 (Co-60)",
    halfLife: "5.27 years", type: "gamma",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 3700, scannable: true,
    dac_uCi_mL: 3e-8, dacForm: "Class W",
    wasteTable: 2, classA_Ci_m3: 700,
    notes: "Gamma emitter (1.17 & 1.33 MeV). Easily detectable. Common activation product in reactor decommissioning.",
  },
  {
    id: "Co-57", symbol: "Co-57", label: "Cobalt-57",
    halfLife: "271 days", type: "gamma",
    dac_uCi_mL: 2e-7, dacForm: "Class W",
    notes: "Low-energy gamma (122 keV). Often found alongside Co-60.",
  },
  {
    id: "Co-58", symbol: "Co-58", label: "Cobalt-58",
    halfLife: "70.9 days", type: "gamma",
    wasteTable: 2, classA_Ci_m3: 1,
  },
  {
    id: "Sr-90", symbol: "Sr-90", label: "Strontium-90 (Sr-90)",
    halfLife: "28.8 years", type: "beta",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 4200, scannable: true,
    dac_uCi_mL: 3e-9, dacForm: "Class Y",
    wasteTable: 2, classA_Ci_m3: 0.04, classB_Ci_m3: 150, classC_Ci_m3: 7000,
    notes: "Beta emitter (546 keV). Use pancake probe for surface survey. Y-90 daughter provides high-energy beta.",
  },
  {
    id: "Tc-99", symbol: "Tc-99", label: "Technetium-99 (Tc-99)",
    halfLife: "211,000 years", type: "beta",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 1100, scannable: true,
    dac_uCi_mL: 3e-8, dacForm: "Class F",
    // REVISION 2026-05-23-b: added classA (was missing), corrected classC
    // from 0.3 → 3 to match WasteClassCalculator and VolumetricActivationEstimator.
    wasteTable: 1, classA_Ci_m3: 0.3, classC_Ci_m3: 3,
    volumetricScreen_pCi_g: 30,
    notes: "Beta emitter (294 keV max). Long half-life — must plan for long-term disposal. Mobile in groundwater. Use thin-window GM or proportional counter. DCGL_W is a generic estimate — verify with site-specific RESRAD modeling.",
  },
  {
    id: "I-129", symbol: "I-129", label: "Iodine-129 (I-129)",
    halfLife: "15.7 million yr", type: "beta",
    dcglW_dpm_100cm2: 30, scannable: false,
    dac_uCi_mL: 1e-10, dacForm: "Elemental vapor",
    // REVISION 2026-05-23-b: added classA, corrected classC 0.008 → 0.08.
    wasteTable: 1, classA_Ci_m3: 0.008, classC_Ci_m3: 0.08,
    notes: "Beta + very low energy gamma. Extremely long half-life means any release has perpetual environmental consequences. Requires gamma spectrometry (39.6 keV line) or mass spectrometry (AMS/ICP-MS). Mobilizes in groundwater. Site-specific DCGL critical.",
  },
  {
    id: "I-131", symbol: "I-131", label: "Iodine-131",
    halfLife: "8.02 days", type: "gamma",
    dac_uCi_mL: 9e-10, dacForm: "Elemental vapor",
    notes: "Short-lived thyroid dose. HEPA + charcoal required. Decay-in-storage often practical.",
  },
  {
    id: "Ni-63", symbol: "Ni-63", label: "Nickel-63 (Ni-63)",
    halfLife: "101 years", type: "beta",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 18000, scannable: true,
    dac_uCi_mL: 9e-8, dacForm: "Class F",
    wasteTable: 2, classA_Ci_m3: 3.5, classB_Ci_m3: 70, classC_Ci_m3: 700,
    notes: "Low-energy beta emitter (66 keV max). Common activation product in reactor steel. Detectable with thin-window GM or LSC. Higher DCGL_W due to very low beta energy — limited external dose.",
  },
  {
    id: "Ni-59", symbol: "Ni-59", label: "Nickel-59",
    halfLife: "76,000 yr", type: "beta",
    // REVISION 2026-05-23-b: added classA (was missing).
    wasteTable: 1, classA_Ci_m3: 22, classC_Ci_m3: 220,
  },
  {
    id: "Nb-94", symbol: "Nb-94", label: "Niobium-94",
    halfLife: "20,300 years", type: "gamma",
    dac_uCi_mL: 2e-9, dacForm: "Class W",
    // REVISION 2026-05-23-b: added classA, corrected classC 0.02 → 0.2.
    wasteTable: 1, classA_Ci_m3: 0.02, classC_Ci_m3: 0.2,
    notes: "Long-lived gamma emitter. Activation product in reactor components.",
  },
  {
    id: "Eu-152", symbol: "Eu-152", label: "Europium-152 (Eu-152)",
    halfLife: "13.5 years", type: "gamma",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 2000, scannable: true,
    dac_uCi_mL: 4e-8, dacForm: "Class W",
    // REVISION 2026-05-23-b: added wasteTable + classA (was missing).
    wasteTable: 2, classA_Ci_m3: 1,
    notes: "Gamma emitter. Activation product from concrete and structural steel in reactor facilities. Multiple gamma lines (122, 344, 779, 964, 1408 keV). Use NaI or HPGe for detection. Distinguish from Eu-154 with spectroscopy.",
  },
  {
    id: "Eu-154", symbol: "Eu-154", label: "Europium-154 (Eu-154)",
    halfLife: "8.59 years", type: "gamma",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 1000, scannable: true,
    dac_uCi_mL: 4e-8, dacForm: "Class W",
    // REVISION 2026-05-23-b: added wasteTable + classA (was missing).
    wasteTable: 2, classA_Ci_m3: 0.8,
    notes: "Gamma emitter (harder spectrum than Eu-152). Higher dose contribution per unit activity. Common in graphite-moderated and concrete-shielded reactors. HPGe spectrometry required for isotope-specific quantification.",
  },
  {
    id: "Eu-155", symbol: "Eu-155", label: "Europium-155",
    halfLife: "4.76 years", type: "gamma",
    dac_uCi_mL: 1e-7, dacForm: "Class W",
    notes: "Low-energy gamma. Less restrictive than Eu-152/154.",
  },
  {
    id: "Sm-151", symbol: "Sm-151", label: "Samarium-151",
    halfLife: "90 years", type: "beta",
    // REVISION 2026-05-23-b: new entry (was missing from ontology).
    wasteTable: 1, classA_Ci_m3: 170, classC_Ci_m3: 170,
    notes: "Low-energy beta. Activation product in reactor materials.",
  },
  {
    id: "Mn-54", symbol: "Mn-54", label: "Manganese-54 (Mn-54)",
    halfLife: "312 days", type: "gamma",
    surfaceGroup: "beta-gamma",
    dcglW_dpm_100cm2: 4000, scannable: true,
    dac_uCi_mL: 3e-8, dacForm: "Class W",
    // REVISION 2026-05-23-b: corrected classA 1 → 7.6 to match WasteClassCalculator.
    wasteTable: 2, classA_Ci_m3: 7.6,
    notes: "Gamma emitter (834.8 keV, ~100% intensity). Short half-life — consider decay-in-storage. Activation product in stainless steel. Easily detectable with NaI or GM detector.",
  },
  {
    id: "Fe-55", symbol: "Fe-55", label: "Iron-55 (Fe-55)",
    halfLife: "2.73 years", type: "gamma",
    dcglW_dpm_100cm2: 50000, scannable: false,
    dac_uCi_mL: 3e-6, dacForm: "Class F",
    // REVISION 2026-05-23-b: corrected classA 1000 → 960 to match WasteClassCalculator.
    wasteTable: 2, classA_Ci_m3: 960,
    notes: "Low-energy X-ray emitter (5.9 keV). Cannot be detected by standard GM probes or most portable instruments. Requires liquid scintillation counting or X-ray proportional counter. High DCGL_W due to very short range of 5.9 keV X-rays.",
  },
  {
    id: "Ba-133", symbol: "Ba-133", label: "Barium-133",
    halfLife: "10.5 years", type: "gamma",
    dac_uCi_mL: 2e-7, dacForm: "Class D",
  },

  // ── Natural-series alpha emitters ───────────────────────────────
  {
    id: "Ra-226", symbol: "Ra-226", label: "Radium-226 (Ra-226)",
    halfLife: "1,600 years", type: "alpha",
    surfaceGroup: "other-alpha",
    dcglW_dpm_100cm2: 1, scannable: false,
    dac_uCi_mL: 3e-11, dacForm: "Class W",
    // REVISION 2026-05-23-b: added classA, corrected classC 0.1 → 3.
    wasteTable: 1, classA_Ci_m3: 0.1, classC_Ci_m3: 3,
    notes: "Alpha emitter with radon gas (Rn-222) progeny. Radon hazard requires continuous air monitoring in enclosed spaces. In equilibrium: detectable by gamma spec via Pb-214 (352 keV) and Bi-214 (609 keV). Common in NORM/TENORM, hospital radiography, and radium dial facilities.",
  },
  {
    id: "Ra-228", symbol: "Ra-228", label: "Radium-228",
    halfLife: "5.75 years", type: "beta",
    // REVISION 2026-05-23-b: added classA, corrected classC 0.2 → 3
    // (same limits as Ra-226 per Th-232 decay chain).
    wasteTable: 1, classA_Ci_m3: 0.1, classC_Ci_m3: 3,
    notes: "Thorium-232 decay chain. Same limits as Ra-226.",
  },
  {
    id: "Th-228", symbol: "Th-228", label: "Thorium-228",
    halfLife: "1.91 yr", type: "alpha",
    dac_uCi_mL: 2e-13, dacForm: "Class Y",
    volumetricScreen_pCi_g: 3,
    notes: "Alpha emitter, Th-232 chain. Decay chain daughters add significant dose.",
  },
  {
    id: "Th-229", symbol: "Th-229", label: "Thorium-229",
    halfLife: "7,340 yr", type: "alpha",
    // REVISION 2026-05-23-b: new entry (was missing from ontology).
    wasteTable: 1, classA_Ci_m3: 0.001, classC_Ci_m3: 0.001,
    notes: "Alpha emitter. U-233 decay chain. Very low concentration limits.",
  },
  {
    id: "Th-230", symbol: "Th-230", label: "Thorium-230",
    halfLife: "75,400 yr", type: "alpha",
    dac_uCi_mL: 4e-13, dacForm: "Class Y",
    // REVISION 2026-05-23-b: reconciled to WasteClassCalculator (was classC: 4).
    wasteTable: 1, classA_Ci_m3: 0.001, classC_Ci_m3: 0.001,
    volumetricScreen_pCi_g: 3,
    notes: "Alpha emitter, uranium decay chain. Class Y — very slow lung clearance. Uranium mill tailings; in equilibrium with U-234.",
  },
  {
    id: "Th-232", symbol: "Th-232", label: "Thorium-232 (Th-232)",
    halfLife: "14 billion yr", type: "alpha",
    surfaceGroup: "other-alpha",
    dcglW_dpm_100cm2: 1, scannable: false,
    dac_uCi_mL: 4e-13, dacForm: "Class Y",
    // REVISION 2026-05-23-b: reconciled to WasteClassCalculator (was classC: 0.1).
    wasteTable: 1, classA_Ci_m3: 0.001, classC_Ci_m3: 0.001,
    volumetricScreen_pCi_g: 3,
    notes: "Alpha emitter in secular equilibrium with its decay chain (Ra-228, Ra-224). Total dose is much higher than Th-232 alone. Detect via progeny gamma lines (Tl-208 at 2.6 MeV, Bi-212). Smear + alpha spectrometry for surface contamination quantification.",
  },

  // ── Uranium series ──────────────────────────────────────────────
  {
    id: "U-234", symbol: "U-234", label: "Uranium-234",
    halfLife: "246,000 yr", type: "alpha",
    surfaceGroup: "u-natural",
    dac_uCi_mL: 3e-11, dacForm: "Class D (soluble)",
    // REVISION 2026-05-23-b: reconciled to WasteClassCalculator (was classC: 0.1).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01,
    notes: "Soluble uranium. Kidney toxicity and radiation both critical. In secular equilibrium with U-238 in natural U.",
  },
  {
    id: "U-235", symbol: "U-235", label: "Uranium-235 (U-235)",
    halfLife: "704 million yr", type: "alpha",
    surfaceGroup: "u-natural",
    dcglW_dpm_100cm2: 31, scannable: false,
    dac_uCi_mL: 3e-11, dacForm: "Class D (soluble)",
    // REVISION 2026-05-23-b: reconciled to WasteClassCalculator (was classC: 0.1).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01,
    volumetricScreen_pCi_g: 30,
    notes: "Alpha + 185.7 keV gamma. Enriched/depleted uranium sites must use enrichment-specific DCGL. Gross gamma (1001 keV via Pa-234m) can be used for screening. Alpha spectrometry required for quantification.",
  },
  {
    id: "U-238", symbol: "U-238", label: "Uranium-238 (U-238)",
    halfLife: "4.47 billion yr", type: "alpha",
    surfaceGroup: "u-natural",
    dcglW_dpm_100cm2: 15, scannable: false,
    dac_uCi_mL: 3e-11, dacForm: "Class D (soluble)",
    // REVISION 2026-05-23-b: reconciled to WasteClassCalculator (was classC: 0.1).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01,
    volumetricScreen_pCi_g: 30,
    notes: "Alpha emitter. Extremely low DCGL_W — alpha inhalation pathway dominates dose. Decay chain progeny (Th-234, Ra-226) add dose. Use ZnS alpha scintillation probe or alpha spectrometry. Cannot be detected by standard GM probes. DCGL_W is generic estimate; site-specific derivation required.",
  },

  // ── Transuranic alpha emitters ──────────────────────────────────
  {
    id: "Np-237", symbol: "Np-237", label: "Neptunium-237",
    halfLife: "2.14 Myr", type: "alpha",
    surfaceGroup: "tru-alpha",
    dac_uCi_mL: 4e-13, dacForm: "Class W",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.001, classC_Ci_m3: 0.001, isTRU: true,
    volumetricScreen_pCi_g: 30,
    notes: "Long-lived transuranic alpha emitter. Found with Pu in irradiated fuel environments.",
  },
  {
    id: "Pu-238", symbol: "Pu-238", label: "Plutonium-238",
    halfLife: "87.7 yr", type: "alpha",
    surfaceGroup: "tru-alpha",
    dac_uCi_mL: 2e-12, dacForm: "Class W (oxide)",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01, isTRU: true,
    volumetricScreen_pCi_g: 3,
    notes: "Extremely hazardous by inhalation. Lung dose dominates. Full-face APR minimum; SAR/SCBA at elevated conc.",
  },
  {
    id: "Pu-239", symbol: "Pu-239", label: "Plutonium-239 (Pu-239)",
    halfLife: "24,110 years", type: "alpha",
    surfaceGroup: "tru-alpha",
    dcglW_dpm_100cm2: 3, scannable: false,
    dac_uCi_mL: 2e-12, dacForm: "Class W (oxide)",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01, isTRU: true,
    notes: "Alpha emitter. Extremely low DCGL_W — any detectable surface contamination is significant. Standard beta/gamma instruments CANNOT detect Pu-239. Requires alpha track detector or smear + alpha spectrometry. MARSSIM Class 1 mandatory for all Pu-239 areas.",
  },
  {
    id: "Pu-240", symbol: "Pu-240", label: "Plutonium-240 (Pu-240)",
    halfLife: "6,563 years", type: "alpha",
    surfaceGroup: "tru-alpha",
    dcglW_dpm_100cm2: 3, scannable: false,
    dac_uCi_mL: 2e-12, dacForm: "Class W (oxide)",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01, isTRU: true,
    notes: "Alpha emitter. Co-present with Pu-239 in reactor-grade and weapons material. Alpha spectrum overlaps Pu-239 — high-resolution alpha spectrometry needed for isotopic separation. Same DCGL_W as Pu-239.",
  },
  {
    id: "Pu-241", symbol: "Pu-241", label: "Plutonium-241",
    halfLife: "14.35 yr", type: "beta",
    dac_uCi_mL: 8e-11, dacForm: "Class W",
    // REVISION 2026-05-23-b: reconciled to WasteClassCalculator (was classC: 3500
    // — that figure was from the TRU nCi/g rule, not Ci/m³; calc converts via
    // density and uses 3.5 Ci/m³ as the working Class A/C limit).
    wasteTable: 1, classA_Ci_m3: 3.5, classC_Ci_m3: 3.5, isTRU: true,
    notes: "Beta emitter decaying to Am-241. In-growth of Am-241 must be tracked. Lower activity limits reflect long-lived daughter dose.",
  },
  {
    id: "Am-241", symbol: "Am-241", label: "Americium-241 (Am-241)",
    halfLife: "432 years", type: "alpha",
    surfaceGroup: "tru-alpha",
    dcglW_dpm_100cm2: 1, scannable: false,
    dac_uCi_mL: 9e-12, dacForm: "Class W",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01, isTRU: true,
    volumetricScreen_pCi_g: 3,
    notes: "Alpha emitter (+ 59.5 keV gamma). Decay product of Pu-241. DCGL_W is extremely low. The 59.5 keV gamma allows rough localization with a NaI detector, but LSC + alpha spectrometry required for quantification. Check for in-growth from Pu-241 decay.",
  },
  {
    id: "Am-243", symbol: "Am-243", label: "Americium-243",
    halfLife: "7,370 yr", type: "alpha",
    dac_uCi_mL: 9e-12, dacForm: "Class W",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.001, classC_Ci_m3: 0.001, isTRU: true,
    notes: "Similar chemistry to Am-241. Same DAC. Long-lived TRU alpha emitter.",
  },
  {
    id: "Cm-244", symbol: "Cm-244", label: "Curium-244",
    halfLife: "18.1 yr", type: "alpha",
    dac_uCi_mL: 3e-13, dacForm: "Class W",
    // REVISION 2026-05-23-b: added classA + classC (was wasteTable + isTRU only).
    wasteTable: 1, classA_Ci_m3: 0.01, classC_Ci_m3: 0.01, isTRU: true,
    notes: "Very high specific activity. Extremely low DAC. Strict containment required.",
  },
] as const;

/** Lookup by canonical id. Returns `undefined` when not found. */
export function findNuclide(id: string): Nuclide | undefined {
  return NUCLIDES.find((n) => n.id === id);
}

/** Nuclides that have a defined DCGL_W (i.e. show up in MARSSIM clearance UIs). */
export function nuclidesWithDCGL(): Nuclide[] {
  return NUCLIDES.filter((n) => typeof n.dcglW_dpm_100cm2 === "number");
}

/** Nuclides that have a 10 CFR 835 DAC. */
export function nuclidesWithDAC(): Nuclide[] {
  return NUCLIDES.filter((n) => typeof n.dac_uCi_mL === "number");
}

/** Nuclides referenced in 10 CFR 61.55 (Table 1 or Table 2). */
export function nuclidesInWasteClassTable(table?: 1 | 2): Nuclide[] {
  return NUCLIDES.filter((n) =>
    n.wasteTable !== undefined && (table === undefined || n.wasteTable === table)
  );
}

/** Nuclides with a DOE-STD-5400.5 volumetric screening level. */
export function nuclidesWithVolumetricScreen(): Nuclide[] {
  return NUCLIDES.filter((n) => typeof n.volumetricScreen_pCi_g === "number");
}
