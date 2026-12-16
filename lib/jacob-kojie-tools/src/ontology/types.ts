// Kojie Tools — Nuclear Decommissioning Ontology
//
// Single source of truth for the typed domain model that the nuclear
// calculators share. Every nuclide property, instrument preset, and
// regulation reference referenced by more than one calculator lives
// here. Calculators import from this module; they do NOT redeclare
// these constants locally.
//
// Conventions
// -----------
// - Nuclide `id` is the canonical "El-MassNumber" form (e.g. "Cs-137",
//   "H-3"). It matches what the user picks in the UI and what the
//   calcDataBridge serializes between tools — never change an id.
// - Every numerical property is OPTIONAL on the master record. Not
//   every nuclide has a 10 CFR 61.55 Class A limit, a DCGL_W, or a
//   gamma constant. Lookup helpers return `undefined` when missing
//   and callers must handle that explicitly — no silent fallbacks.
// - Units are encoded in the property name where possible
//   (`dcglW_dpm_100cm2`, `dac_uCi_mL`, `class*_Ci_m3`) so a mis-import
//   would be obvious at the call site.

/** Primary radiation type. Determines instrument selection and respirator class. */
export type RadiationType = "alpha" | "beta" | "gamma";

/** Surface-contamination groups from 10 CFR 835 Appendix D. */
export type SurfaceGroup = "tru-alpha" | "other-alpha" | "beta-gamma" | "u-natural";

/** 10 CFR 61.55 waste table — Table 1 = long-lived, Table 2 = short-lived. */
export type WasteClassTable = 1 | 2;

/** Detector technology family. */
export type DetectorKind = "gm-pancake" | "nai" | "zns-alpha" | "lsc" | "hpge" | "proportional";

export interface Nuclide {
  /** Canonical id, e.g. "Cs-137". DO NOT RENAME — used as a bridge key. */
  id: string;
  /** Long human label, e.g. "Cesium-137 (Cs-137)". */
  label: string;
  /** Element symbol + mass, e.g. "Cs-137". Equal to `id` for normal entries. */
  symbol: string;
  /** Display string for half-life — preserves the source unit (yr/days/etc.). */
  halfLife: string;
  /** Dominant emission for instrument-selection purposes. */
  type: RadiationType;
  /** 10 CFR 835 Appendix D surface group for swipe/smear limits. */
  surfaceGroup?: SurfaceGroup;

  // ── Surface-release / MARSSIM ─────────────────────────────────────
  /** DCGL_W (Weighted) per NUREG-1757 Vol. 2. */
  dcglW_dpm_100cm2?: number;
  /** True if the nuclide can be detected by direct surface scanning. */
  scannable?: boolean;

  // ── 10 CFR 835 App A airborne limits ──────────────────────────────
  /** Derived Air Concentration, occupational, μCi/mL. */
  dac_uCi_mL?: number;
  /** Lung-clearance class / chemical form descriptor used in DAC tables. */
  dacForm?: string;

  // ── 10 CFR 61.55 waste classification ─────────────────────────────
  wasteTable?: WasteClassTable;
  classA_Ci_m3?: number;
  classB_Ci_m3?: number;
  classC_Ci_m3?: number;
  /** Transuranic alpha emitter, t½ > 5 yr, > 100 nCi/g. */
  isTRU?: boolean;

  // ── DOE-STD-5400.5 volumetric release screening ───────────────────
  volumetricScreen_pCi_g?: number;

  /** Long-form engineering note shown in calculator UI. */
  notes?: string;
}

export interface Instrument {
  id: string;
  label: string;
  kind: DetectorKind;
  /** Detector window/footprint, cm². Used for MDC and scan-spacing calcs. */
  area_cm2?: number;
  /** 4π efficiency (count rate / surface emission rate). Dimensionless. */
  efficiency4pi?: number;
  /**
   * Scan-mode active probe area (cm²) for MDA / scan-MDC calculators.
   * Often equal to `area_cm2`, but operator-held scan wands sometimes
   * quote a smaller "effective" footprint than the 4π reference area
   * (e.g. ZnS α: 100 cm² 4π reference vs 50 cm² typical scan wand).
   */
  scanArea_cm2?: number;
  /**
   * Scan-mode efficiency (count rate / surface emission rate, operator
   * passing the probe over a surface). DIFFERENT from `efficiency4pi`
   * — typically lower for gammas (worse geometry) and higher for
   * alphas (close contact). Used by MdaCalculator scan-MDC defaults.
   */
  scanEfficiency?: number;
  /** Operator-facing note for MDA / scan calculators (background tips, geometry caveats). */
  scanNote?: string;
  /**
   * Effective scan-pattern WIDTH (cm) — the swath an operator covers in a
   * single pass when walking the probe over a surface. Used by
   * ScanPlanner to compute MARSSIM grid line spacing. This is the
   * operator-facing scan footprint and is usually LARGER than the
   * detector area's linear dimension because the operator overlaps
   * passes (e.g. NaI 2×2 has ~20 cm² area but a 30 cm effective scan
   * width). NOT a substitute for `area_cm2` (which is for MDC math).
   */
  scanWidth_cm?: number;
  /** Suitable nuclide radiation types. */
  suitableFor: RadiationType[];
  notes?: string;
}

export interface RegRef {
  id: string;
  label: string;
  /** Where the regulation lives — used for grouping in the UI. */
  authority: "NRC" | "DOE" | "EPA" | "OSHA" | "DOT" | "ANSI" | "IAEA";
  /** What this reg governs in a single sentence. */
  scope: string;
  /** Optional deep link into the in-app RegulationsLibrary. */
  libraryAnchor?: string;
}
