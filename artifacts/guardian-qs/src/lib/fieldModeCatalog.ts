/**
 * Field-Mode Catalog
 * ────────────────────────────────────────────────────────────────────────────
 * A hand-curated, statically-compiled subset of the 274 mirrored calculators
 * deemed safe and useful for on-site field use:
 *
 *   • Pure client-side math — the *core* calculation runs without a network
 *     round-trip. Some entries are enhanced when online (e.g. reference data
 *     lookups) but the calc is functional offline.
 *   • ≤ ~5 simple numeric inputs, no file uploads required for the core
 *     function.
 *   • Genuinely useful at a physical site (RP/HP, trades, electrical,
 *     mechanical, safety, quick estimating).
 *
 * Why static (not API-backed)?
 *   The whole point of "field mode" is intermittent or absent connectivity.
 *   A catalog that itself requires a network call to load would be self-
 *   defeating. This file ships in the bundle and is always available.
 *
 * HONESTY rule: only calcs the author has high confidence are field-ready
 * are listed. Inclusion criteria are encoded in `whyFieldReady` so a user
 * can audit the rationale. To extend the catalog, append below and ship.
 * ────────────────────────────────────────────────────────────────────────────
 */

export type FieldCategory =
  | "Radiation Protection"
  | "Carpentry"
  | "Electrical"
  | "Mechanical / HVAC"
  | "Safety"
  | "Site Estimating";

export interface FieldCalcEntry {
  /** Mirrored path — used as /calc/<path> in guardian-qs and /<path> in kojie-tools */
  path: string;
  /** Short human label */
  label: string;
  category: FieldCategory;
  /** Auditable rationale — encodes the field-readiness contract */
  whyFieldReady: string;
  /** If true, calc *can* run offline but produces enhanced output with network */
  enhancedWithNetwork?: boolean;
}

export const FIELD_MODE_CATALOG: readonly FieldCalcEntry[] = [
  // ── Radiation Protection ───────────────────────────────────────────────────
  { path: "/alara-calculator",            label: "ALARA (Time / Distance / Shielding)", category: "Radiation Protection", whyFieldReady: "Classic 3-input field calc; pure math; no network." },
  { path: "/hotspot-evaluator",           label: "Hotspot Evaluator",                   category: "Radiation Protection", whyFieldReady: "Single CPM reading → dose rate; no API needed." },
  { path: "/air-sample-calculator",       label: "Air Sample → DAC Fraction",           category: "Radiation Protection", whyFieldReady: "Volume × activity → DAC; standalone math." },
  { path: "/dac-calculator",              label: "DAC-hours",                            category: "Radiation Protection", whyFieldReady: "Concentration × time; pure arithmetic." },
  { path: "/dose-rate-stay-time",         label: "Dose Rate → Stay Time",                category: "Radiation Protection", whyFieldReady: "Field-critical: budget ÷ rate; offline." },
  { path: "/shielding-calculator",        label: "Shielding Thickness",                  category: "Radiation Protection", whyFieldReady: "Half-value layer math from built-in coefficients." },
  { path: "/smear-analysis-calculator",   label: "Smear / Swipe Analysis",               category: "Radiation Protection", whyFieldReady: "Single swipe CPM → removable activity." },
  { path: "/smear-converter",             label: "Smear Unit Converter",                 category: "Radiation Protection", whyFieldReady: "Unit conversion only; deterministic." },
  { path: "/transport-index-calculator",  label: "Transport Index (Package)",            category: "Radiation Protection", whyFieldReady: "Max dose rate @ 1 m × 100 — pure math." },
  { path: "/specific-activity-calculator",label: "Specific Activity",                    category: "Radiation Protection", whyFieldReady: "Built-in isotope half-life table." },
  { path: "/sum-of-fractions",            label: "Sum-of-Fractions (Mixed Isotopes)",    category: "Radiation Protection", whyFieldReady: "Compliance check against DAC/MPC; offline." },
  { path: "/scan-planner",                label: "Scan Planner (Area × MDA)",            category: "Radiation Protection", whyFieldReady: "Planning math; no server dependency." },

  // ── Carpentry / Site Trades ───────────────────────────────────────────────
  { path: "/carpenter-board-feet",        label: "Board Feet",                            category: "Carpentry", whyFieldReady: "Length × width × thickness ÷ 144." },
  { path: "/carpenter-rafter-calculator", label: "Rafter Length & Cut",                   category: "Carpentry", whyFieldReady: "Trigonometric; offline." },
  { path: "/carpenter-stair-calculator",  label: "Stair Stringer Layout",                 category: "Carpentry", whyFieldReady: "Rise/run/treads; pure geometry." },
  { path: "/carpenter-post-footing",      label: "Post Footing Size",                     category: "Carpentry", whyFieldReady: "Load × bearing factor; deterministic." },
  { path: "/carpenter-paint-calculator",  label: "Paint Coverage",                        category: "Carpentry", whyFieldReady: "Area ÷ coverage rate; no network." },
  { path: "/carpenter-fastener-torque",   label: "Fastener Torque",                       category: "Carpentry", whyFieldReady: "Lookup table built-in." },
  { path: "/carpenter-crown-molding",     label: "Crown Molding Miter",                   category: "Carpentry", whyFieldReady: "Trig; no external data." },
  { path: "/carpenter-joist-boring",      label: "Joist Boring Limits",                   category: "Carpentry", whyFieldReady: "IRC/IBC rules encoded; offline." },
  { path: "/wall-framing-calculator",     label: "Wall Framing Material",                 category: "Carpentry", whyFieldReady: "Linear-feet math; standalone." },

  // ── Electrical Field ──────────────────────────────────────────────────────
  { path: "/conduit-fill-calculator",     label: "Conduit Fill (NEC Ch. 9)",              category: "Electrical", whyFieldReady: "NEC fill tables shipped client-side." },
  { path: "/voltage-drop-calculator",     label: "Voltage Drop",                           category: "Electrical", whyFieldReady: "Resistance × length × current; pure math." },
  { path: "/wire-sizing-calculator",      label: "Wire / Conductor Sizing",                category: "Electrical", whyFieldReady: "NEC ampacity tables built-in." },
  { path: "/fault-current-calculator",    label: "Available Fault Current",                category: "Electrical", whyFieldReady: "Point-to-point method; offline." },
  { path: "/voltage-divider",             label: "Voltage Divider",                        category: "Electrical", whyFieldReady: "Ohm's law; trivial offline." },

  // ── Mechanical / HVAC ─────────────────────────────────────────────────────
  { path: "/hazen-williams",              label: "Hazen-Williams Pipe Flow",               category: "Mechanical / HVAC", whyFieldReady: "Empirical formula; pure math." },
  { path: "/dp-flow-calculator",          label: "Orifice ΔP → Flow",                      category: "Mechanical / HVAC", whyFieldReady: "Bernoulli-based; offline." },
  { path: "/hvac-cfm-calculator",         label: "HVAC CFM Sizing",                        category: "Mechanical / HVAC", whyFieldReady: "Room volume × ACH; no network." },
  { path: "/fluid-properties",            label: "Fluid Properties Lookup",                category: "Mechanical / HVAC", whyFieldReady: "Local property tables." },
  { path: "/fastener-torque-calculator",  label: "Fastener Torque (Metric/SAE)",           category: "Mechanical / HVAC", whyFieldReady: "Bolt grade tables built-in." },
  { path: "/thermal-expansion-calculator",label: "Thermal Expansion",                      category: "Mechanical / HVAC", whyFieldReady: "α × L × ΔT; offline." },

  // ── Safety ────────────────────────────────────────────────────────────────
  { path: "/confined-space-classifier",   label: "Confined Space Classifier",              category: "Safety", whyFieldReady: "29 CFR 1910.146 decision tree; offline." },
  { path: "/h2s-safety-calculator",       label: "H₂S Exposure / Stay Time",               category: "Safety", whyFieldReady: "Concentration × time vs PEL; pure math." },
  { path: "/wbgt-heat-stress",            label: "WBGT Heat Stress Index",                 category: "Safety", whyFieldReady: "Dry/wet/globe → WBGT; standalone." },
  { path: "/api-754-classifier",          label: "API 754 Tier-1/2 Classifier",            category: "Safety", whyFieldReady: "Release threshold decision tree; offline." },
  { path: "/lead-on-pipe-calculator",     label: "Lead-on-Pipe Dose Rate",                 category: "Safety", whyFieldReady: "Shielding × activity; D&D field utility." },

  // ── Site Estimating ──────────────────────────────────────────────────────
  { path: "/earthwork-volume",            label: "Earthwork Volume (Cut/Fill)",            category: "Site Estimating", whyFieldReady: "Grid/section method; offline." },
  { path: "/volume-estimator",            label: "Volume Estimator",                       category: "Site Estimating", whyFieldReady: "Geometry only." },
  { path: "/soil-bearing-capacity",       label: "Soil Bearing Capacity (Terzaghi)",       category: "Site Estimating", whyFieldReady: "Bearing factor tables built-in." },
];

export const FIELD_MODE_CATEGORIES: readonly FieldCategory[] = [
  "Radiation Protection",
  "Carpentry",
  "Electrical",
  "Mechanical / HVAC",
  "Safety",
  "Site Estimating",
];

/** Total count exposed so callers/UI can label things honestly. */
export const FIELD_MODE_COUNT = FIELD_MODE_CATALOG.length;
