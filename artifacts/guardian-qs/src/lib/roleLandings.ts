/**
 * Role Landings Catalog
 * ────────────────────────────────────────────────────────────────────────────
 * Statically-compiled, hand-curated landing pages for the five primary user
 * roles on a Guardian QS project:
 *
 *   • Radiation Protection Manager (RPM)
 *   • Project Manager (PM)
 *   • Field Engineer / Foreman
 *   • QC / Compliance Reviewer
 *   • Decommissioning Lead
 *
 * Each role lands on a curated toolkit:
 *   - `dailyCalcs`     — direct links to /calc/<path>
 *   - `projectPages`   — links to /projects/:id/<page>; require selecting a
 *                        project context (handled in the UI via picker)
 *   - `recommendedKit` — optional seeded workflow kit slug (from qs_calc_workflows)
 *   - `keyMetrics`     — text-only narrative on what the role tracks
 *
 * HONESTY rule:
 *   - Every calc path is verified to exist in the mirrored 274 calc routes.
 *   - Every projectPage path is verified to exist in guardian-qs App.tsx.
 *   - `recommendedKit` references only seeded kits (decom-survey,
 *     data-center-sizing, pqc-migration). Roles without a clear kit fit
 *     omit the field rather than recommend a poor match.
 *   - `keyMetrics` are narrative strings, not faked numbers.
 * ────────────────────────────────────────────────────────────────────────────
 */

export type RoleSlug = "rpm" | "pm" | "field-engineer" | "qc-reviewer" | "decom-lead";

interface CalcLink   { path: string; label: string }
interface PageLink   { path: string; label: string } // relative to /projects/:id
interface KitLink    { slug: string; name: string }

export interface RoleLanding {
  slug: RoleSlug;
  name: string;
  shortName: string;
  tagline: string;
  description: string;
  /** Palette color for the role's accent — must come from the brand palette. */
  color: string;
  dailyCalcs: readonly CalcLink[];
  projectPages: readonly PageLink[];
  recommendedKit?: KitLink;
  keyMetrics: readonly string[];
}

export const ROLE_LANDINGS: readonly RoleLanding[] = [
  // ── Radiation Protection Manager ─────────────────────────────────────────
  {
    slug: "rpm",
    name: "Radiation Protection Manager",
    shortName: "RPM",
    tagline: "ALARA stewardship, dose accounting, MARSSIM oversight.",
    description:
      "You own dose budgets, ALARA planning, hotspot tracking, and the MARSSIM survey program. " +
      "Your toolkit prioritizes rapid dose-rate math, DAC-hour bookkeeping, and survey adequacy.",
    color: "#00c8a0",
    dailyCalcs: [
      { path: "/alara-calculator",       label: "ALARA (Time / Distance / Shielding)" },
      { path: "/hotspot-evaluator",      label: "Hotspot Evaluator" },
      { path: "/dac-calculator",         label: "DAC-hours" },
      { path: "/air-sample-calculator",  label: "Air Sample → DAC" },
      { path: "/dose-rate-stay-time",    label: "Dose Rate → Stay Time" },
      { path: "/scan-planner",           label: "Scan Planner (Area × MDA)" },
    ],
    projectPages: [
      { path: "/alara",   label: "ALARA Dashboard" },
      { path: "/marssim", label: "MARSSIM Survey" },
      { path: "/rwp",     label: "Radiation Work Permits" },
    ],
    recommendedKit: { slug: "decom-survey", name: "Decommissioning Survey" },
    keyMetrics: [
      "Cumulative dose vs. ALARA budget (mrem)",
      "Active RWPs and dose budget remaining",
      "Hotspot count by survey unit",
      "DAC-hour utilization for inhalation pathway",
    ],
  },

  // ── Project Manager ──────────────────────────────────────────────────────
  {
    slug: "pm",
    name: "Project Manager",
    shortName: "PM",
    tagline: "EVM, schedule integrity, risk, claims.",
    description:
      "You own the financial and schedule baseline — earned value, forecast at completion, " +
      "schedule compression, float burn, and the risk register.",
    color: "#d4a843",
    dailyCalcs: [
      { path: "/evm-calculator",        label: "EVM (PV / EV / AC)" },
      { path: "/eac-calculator",        label: "EAC / ETC" },
      { path: "/tcpi-calculator",       label: "TCPI (To-Complete Performance Index)" },
      { path: "/three-point-estimate",  label: "Three-Point Estimate (PERT)" },
      { path: "/schedule-compression",  label: "Schedule Compression" },
      { path: "/float-burn-rate",       label: "Float Burn Rate" },
    ],
    projectPages: [
      { path: "/claims",    label: "Progress Claims" },
      { path: "/risk",      label: "Risk Register" },
      { path: "/timeline",  label: "Timeline & Phases" },
      { path: "/baselines", label: "Baselines" },
      { path: "/report",    label: "Project Report" },
    ],
    // No workflow kit recommended — PM domain isn't well-represented in the
    // current seeded library (decom-survey / data-center-sizing / pqc-migration).
    keyMetrics: [
      "SPI / CPI trend vs. baseline",
      "EAC variance from BAC",
      "Critical-path float burn rate",
      "Open risks by exposure × probability",
    ],
  },

  // ── Field Engineer / Foreman ─────────────────────────────────────────────
  {
    slug: "field-engineer",
    name: "Field Engineer / Foreman",
    shortName: "Field",
    tagline: "On-site math, RWPs, daily measurements.",
    description:
      "You work where the rebar meets the dirt — your toolkit is the offline-ready Field Mode " +
      "subset plus your project's measurement and RWP surfaces.",
    color: "#a78bfa",
    dailyCalcs: [
      { path: "/alara-calculator",          label: "ALARA Quick Calc" },
      { path: "/hotspot-evaluator",         label: "Hotspot Reading" },
      { path: "/smear-analysis-calculator", label: "Smear Analysis" },
      { path: "/conduit-fill-calculator",   label: "NEC Conduit Fill" },
      { path: "/wbgt-heat-stress",          label: "WBGT Heat Stress" },
      { path: "/confined-space-classifier", label: "Confined Space" },
    ],
    projectPages: [
      { path: "/measurements", label: "Measurements Dashboard" },
      { path: "/rwp",          label: "Radiation Work Permits" },
      { path: "/photos",       label: "Field Photos" },
    ],
    keyMetrics: [
      "Open RWPs requiring sign-in",
      "Scan-survey adequacy by survey unit",
      "Open work orders assigned to crew",
      "Today's heat stress index trend",
    ],
  },

  // ── QC / Compliance Reviewer ─────────────────────────────────────────────
  {
    slug: "qc-reviewer",
    name: "QC / Compliance Reviewer",
    shortName: "QC",
    tagline: "Regulatory screening, baselines, audit trail.",
    description:
      "You verify regulatory posture before submittal — CFR screening, Part 11 assessment, " +
      "compliance checks, baseline drift, and change control sit at the top of your stack.",
    color: "#f97316",
    dailyCalcs: [
      { path: "/cfr-5059-screener",     label: "10 CFR 50.59 Screener" },
      { path: "/cfr-part-11-assessor",  label: "21 CFR Part 11 Assessor" },
      { path: "/compliance-checker",    label: "Compliance Checker" },
      { path: "/change-control",        label: "Change Control" },
      { path: "/audit-trail",           label: "Audit Trail" },
      { path: "/baseline-comparison",   label: "Baseline Comparison" },
    ],
    projectPages: [
      { path: "/compliance-trail",   label: "Compliance Trail" },
      { path: "/baselines",          label: "Baselines" },
      { path: "/baseline-compare",   label: "Baseline Compare" },
    ],
    keyMetrics: [
      "Open compliance findings by severity",
      "Control coverage vs. applicable regulations",
      "Baseline drift count since last lock",
      "Change requests pending review",
    ],
  },

  // ── Decommissioning Lead ─────────────────────────────────────────────────
  {
    slug: "decom-lead",
    name: "Decommissioning Lead",
    shortName: "Decom",
    tagline: "DCGL, waste class, FSS planning, license termination.",
    description:
      "You drive the end-state — DCGL development, waste classification, decontamination " +
      "method selection, and the path to license termination.",
    color: "#ef4444",
    dailyCalcs: [
      { path: "/dcgl-calculator",            label: "DCGL Calculator" },
      { path: "/waste-classification",       label: "Waste Classification" },
      { path: "/decon-method-selector",      label: "Decon Method Selector" },
      { path: "/decom-cost-estimate",        label: "Decom Cost Estimate" },
      { path: "/hot-cell-decommissioning",   label: "Hot Cell Decommissioning" },
      { path: "/transport-index-calculator", label: "Transport Index" },
      { path: "/plutonium-shipment-regulatory-map", label: "Pu Shipment Reg Map" },
    ],
    projectPages: [
      { path: "/fssr",      label: "Final Status Survey Report" },
      { path: "/marssim",   label: "MARSSIM Survey" },
      { path: "/baselines", label: "Baselines" },
    ],
    recommendedKit: { slug: "decom-survey", name: "Decommissioning Survey" },
    keyMetrics: [
      "DCGL compliance percentage by survey unit",
      "Waste classification A/B/C distribution",
      "FSS completion vs. planned",
      "Days to license termination milestone",
    ],
  },
];

export function getRoleBySlug(slug: string): RoleLanding | undefined {
  return ROLE_LANDINGS.find((r) => r.slug === slug);
}

export const ROLE_COUNT = ROLE_LANDINGS.length;
