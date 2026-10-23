import { useMemo, useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useLocation } from "wouter";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import {
  CheckCircle,
  AlertTriangle,
  ArrowRight,
  ShieldCheck,
  Activity,
  Zap,
  TrendingDown,
} from "lucide-react";

// ─────────────────────────────────────────────────────────────────────────────
// Multi-Nuclide Photon Shielding with ANSI/ANS-6.4.3 GP Buildup
//
// Physics:
//   Point-isotropic source, narrow-beam attenuation × broad-beam buildup.
//
//   Ḋ(R, x) = (A / R²) · Σ_lines  Γ_line · B_i(μ_i x) · exp(−μ_i x)
//
//   where:
//     A          : source activity (MBq)
//     R          : source-to-receptor distance (m)
//     Γ_line     : per-line air-kerma constant (μGy·m²·h⁻¹·MBq⁻¹)
//                  Γ_line = K · y · E · (μ_en/ρ)_air(E)
//                  K = 1.6022e-13 × 3600 × 1e12 / (4π) = 4.59 × 10² when (μ_en/ρ) in m²/kg
//                    = 4.59 × 10⁰ when (μ_en/ρ) in cm²/g  (chosen here)
//                  → Γ [μGy·m²·h⁻¹·MBq⁻¹] = 4.59 · y · E[MeV] · (μ_en/ρ)_air[cm²/g]
//                  Air kerma ≈ Sv (gamma weighting factor wR = 1).
//     μ_i        : linear attenuation coefficient at line energy E_i (cm⁻¹)
//                  μ_i = (μ/ρ)_mat(E_i) · ρ_mat
//     B_i(μ_i x) : ANSI/ANS-6.4.3 geometric-progression buildup factor (point isotropic)
//                  K(μx) = c · (μx)^a + d · [tanh(μx/ξ − 2) − tanh(−2)] / [1 − tanh(−2)]
//                  B(μx) = 1 + (b − 1)(K^μx − 1)/(K − 1)   K ≠ 1
//                        = 1 + (b − 1) · μx                K = 1
//                  Valid μx ≤ 40.
//
// Data sources:
//   γ lines/yields : ICRP-107 nuclide decay data
//   Γ totals       : NCRP 124, IAEA SRS-47, HPS-Γ reference tables (validated)
//   (μ/ρ), (μ_en/ρ): NIST XCOM (Hubbell & Seltzer)
//   GP coefficients: ANSI/ANS-6.4.3-1991 Table 6 (Trubey 1991, point isotropic)
//   Densities      : NIST PSTAR / ASTM material data
// ─────────────────────────────────────────────────────────────────────────────

// ───────── Pure-β / EC nuclides (no external γ hazard for screening) ────────
const PURE_BETA = ["H-3", "Ni-63", "Fe-55", "Ni-59", "Tc-99", "Pu-241", "C-14"];

// ───────── Nuclide library (γ-emitting, D&D-relevant) ────────────────────────
interface GammaLine {
  E_MeV: number;
  yield: number; // fraction per disintegration (0–1+; cascades may sum >1)
}
interface Nuclide {
  key: string;
  label: string;
  halfLife: string;
  lines: GammaLine[];
  notes?: string;
}

const NUCLIDES: Nuclide[] = [
  {
    key: "Co-60", label: "Co-60", halfLife: "5.271 yr",
    lines: [{ E_MeV: 1.173, yield: 0.9985 }, { E_MeV: 1.333, yield: 0.9998 }],
    notes: "Dominant activation-product γ source in reactor steel.",
  },
  {
    key: "Cs-137", label: "Cs-137 (+ Ba-137m)", halfLife: "30.07 yr",
    lines: [{ E_MeV: 0.6617, yield: 0.851 }],
    notes: "Ba-137m daughter (T½ 2.55 min) provides the γ line; secular equilibrium.",
  },
  {
    key: "Mn-54", label: "Mn-54", halfLife: "0.855 yr",
    lines: [{ E_MeV: 0.835, yield: 0.9998 }],
    notes: "(n,p) activation of Fe-54 in steel.",
  },
  {
    key: "Zn-65", label: "Zn-65", halfLife: "0.668 yr",
    lines: [{ E_MeV: 1.116, yield: 0.5060 }, { E_MeV: 0.511, yield: 0.0285 }],
    notes: "Activation product in brass / galvanized components.",
  },
  {
    key: "Fe-59", label: "Fe-59", halfLife: "44.5 d",
    lines: [{ E_MeV: 1.099, yield: 0.565 }, { E_MeV: 1.292, yield: 0.432 }],
    notes: "(n,γ) on Fe-58.",
  },
  {
    key: "Eu-152", label: "Eu-152", halfLife: "13.54 yr",
    lines: [
      { E_MeV: 0.1218, yield: 0.2858 }, { E_MeV: 0.3444, yield: 0.2658 },
      { E_MeV: 0.7789, yield: 0.1297 }, { E_MeV: 0.9641, yield: 0.1463 },
      { E_MeV: 1.1121, yield: 0.1354 }, { E_MeV: 1.4080, yield: 0.2085 },
    ],
    notes: "Concrete-activation marker (n,γ on Eu-151 in aggregates).",
  },
  {
    key: "Eu-154", label: "Eu-154", halfLife: "8.601 yr",
    lines: [
      { E_MeV: 0.1232, yield: 0.4040 }, { E_MeV: 0.7232, yield: 0.2010 },
      { E_MeV: 0.8730, yield: 0.1230 }, { E_MeV: 0.9962, yield: 0.1050 },
      { E_MeV: 1.2746, yield: 0.3550 },
    ],
  },
  {
    key: "Na-22", label: "Na-22", halfLife: "2.602 yr",
    lines: [{ E_MeV: 0.511, yield: 1.800 }, { E_MeV: 1.275, yield: 0.999 }],
    notes: "β⁺ emitter — 511 keV annihilation pair (2 per decay).",
  },
  {
    key: "Sb-124", label: "Sb-124", halfLife: "60.2 d",
    lines: [{ E_MeV: 0.603, yield: 0.980 }, { E_MeV: 1.691, yield: 0.476 }],
    notes: "(n,γ) on Sb-123 — neutron-source / activation reference.",
  },
  {
    key: "Am-241", label: "Am-241", halfLife: "432.2 yr",
    lines: [{ E_MeV: 0.0595, yield: 0.359 }],
    notes: "Low-energy γ — photoelectric in Pb; bulk dose driver is α (not included).",
  },
  {
    key: "Ba-133", label: "Ba-133", halfLife: "10.51 yr",
    lines: [
      { E_MeV: 0.081, yield: 0.329 }, { E_MeV: 0.276, yield: 0.0716 },
      { E_MeV: 0.303, yield: 0.1834 }, { E_MeV: 0.356, yield: 0.6205 },
      { E_MeV: 0.384, yield: 0.0894 },
    ],
    notes: "Calibration source / activation of barite concrete.",
  },
  {
    key: "Y-90", label: "Y-90 (β only, bremsstrahlung)", halfLife: "64.0 h",
    lines: [],
    notes: "Pure β (2.28 MeV E_max). For Sr-90/Y-90 sources, bremsstrahlung in high-Z shields requires separate analysis (not implemented).",
  },
  // Pure β / EC (zero γ source term for external dose)
  { key: "H-3",   label: "H-3 (no external γ)",    halfLife: "12.32 yr", lines: [] },
  { key: "Ni-63", label: "Ni-63 (no external γ)",  halfLife: "101.2 yr", lines: [] },
  { key: "Fe-55", label: "Fe-55 (Mn K-X only)",    halfLife: "2.737 yr", lines: [{ E_MeV: 0.0059, yield: 0.282 }], notes: "Auger / Mn-Kα X-ray ~5.9 keV — attenuated by mm of any material; negligible external hazard." },
  { key: "C-14",  label: "C-14 (no external γ)",   halfLife: "5730 yr",  lines: [] },
  { key: "Tc-99", label: "Tc-99 (no external γ)",  halfLife: "211000 yr",lines: [] },
  { key: "Ni-59", label: "Ni-59 (no external γ)",  halfLife: "76000 yr", lines: [] },
  { key: "Pu-241",label: "Pu-241 (β; ingrowth dominates)", halfLife: "14.4 yr", lines: [], notes: "Use the Am-241 ingrowth from the Decay Class Demotion solver." },
];

// ───────── Materials ─────────────────────────────────────────────────────────
type MatKey = "Pb" | "Fe" | "Concrete" | "Water";
interface Material {
  key: MatKey;
  label: string;
  density_g_cm3: number;
  notes: string;
}
const MATERIALS: Material[] = [
  { key: "Pb",       label: "Lead (Pb)",             density_g_cm3: 11.35, notes: "Best for E < 1 MeV (photoelectric)." },
  { key: "Fe",       label: "Iron / Steel (Fe)",     density_g_cm3: 7.874, notes: "Structural; mid-energy. Use 7.85 for carbon steel." },
  { key: "Concrete", label: "Concrete (ordinary)",    density_g_cm3: 2.35,  notes: "NBS ordinary concrete (ρ = 2.35). Barite ρ ≈ 3.5 — scale μ proportionally." },
  { key: "Water",    label: "Water / HDPE",           density_g_cm3: 1.00,  notes: "Hydrogenous — best per-cm for high-energy γ via Compton." },
];

// ───────── NIST (μ/ρ) total mass attenuation [cm²/g] vs E[MeV] ──────────────
// Selected energies; log–log interpolation between tabulated points.
type MuRho = Record<MatKey, number>;
interface MuRhoTable { E: number; mu_rho: MuRho; mu_en_rho_air: number; }

const MU_TABLE: MuRhoTable[] = [
  { E: 0.06, mu_rho: { Pb: 5.020, Fe: 0.2076, Concrete: 0.2964, Water: 0.3047 }, mu_en_rho_air: 0.02938 },
  { E: 0.08, mu_rho: { Pb: 2.419, Fe: 0.1614, Concrete: 0.2257, Water: 0.2407 }, mu_en_rho_air: 0.02441 },
  { E: 0.10, mu_rho: { Pb: 5.549, Fe: 0.3717, Concrete: 0.1690, Water: 0.1707 }, mu_en_rho_air: 0.02325 },
  { E: 0.15, mu_rho: { Pb: 2.014, Fe: 0.1964, Concrete: 0.1356, Water: 0.1505 }, mu_en_rho_air: 0.02496 },
  { E: 0.20, mu_rho: { Pb: 0.9985,Fe: 0.1460, Concrete: 0.1238, Water: 0.1370 }, mu_en_rho_air: 0.02672 },
  { E: 0.30, mu_rho: { Pb: 0.3779,Fe: 0.1099, Concrete: 0.1067, Water: 0.1186 }, mu_en_rho_air: 0.02872 },
  { E: 0.40, mu_rho: { Pb: 0.2204,Fe: 0.0941, Concrete: 0.0954, Water: 0.1061 }, mu_en_rho_air: 0.02949 },
  { E: 0.50, mu_rho: { Pb: 0.1614,Fe: 0.0840, Concrete: 0.0871, Water: 0.0966 }, mu_en_rho_air: 0.02966 },
  { E: 0.60, mu_rho: { Pb: 0.1248,Fe: 0.0762, Concrete: 0.0805, Water: 0.0894 }, mu_en_rho_air: 0.02953 },
  { E: 0.80, mu_rho: { Pb: 0.0887,Fe: 0.0664, Concrete: 0.0707, Water: 0.0786 }, mu_en_rho_air: 0.02882 },
  { E: 1.00, mu_rho: { Pb: 0.0710,Fe: 0.0599, Concrete: 0.0636, Water: 0.0706 }, mu_en_rho_air: 0.02789 },
  { E: 1.25, mu_rho: { Pb: 0.0586,Fe: 0.0531, Concrete: 0.0566, Water: 0.0630 }, mu_en_rho_air: 0.02666 },
  { E: 1.50, mu_rho: { Pb: 0.0512,Fe: 0.0489, Concrete: 0.0518, Water: 0.0575 }, mu_en_rho_air: 0.02547 },
  { E: 2.00, mu_rho: { Pb: 0.0457,Fe: 0.0424, Concrete: 0.0445, Water: 0.0494 }, mu_en_rho_air: 0.02345 },
  { E: 3.00, mu_rho: { Pb: 0.0413,Fe: 0.0361, Concrete: 0.0367, Water: 0.0397 }, mu_en_rho_air: 0.02057 },
];

function interpLogLog(E: number, ys: number[], Es: number[]): number {
  // log–log interpolation in (E, y)
  if (E <= Es[0]) return ys[0];
  if (E >= Es[Es.length - 1]) return ys[ys.length - 1];
  for (let i = 0; i < Es.length - 1; i++) {
    if (E >= Es[i] && E <= Es[i + 1]) {
      const lE = Math.log(E), lE0 = Math.log(Es[i]), lE1 = Math.log(Es[i + 1]);
      const ly0 = Math.log(ys[i]), ly1 = Math.log(ys[i + 1]);
      return Math.exp(ly0 + (ly1 - ly0) * (lE - lE0) / (lE1 - lE0));
    }
  }
  return ys[ys.length - 1];
}

function muRho(E_MeV: number, mat: MatKey): number {
  return interpLogLog(E_MeV, MU_TABLE.map(r => r.mu_rho[mat]), MU_TABLE.map(r => r.E));
}
function muEnAir(E_MeV: number): number {
  return interpLogLog(E_MeV, MU_TABLE.map(r => r.mu_en_rho_air), MU_TABLE.map(r => r.E));
}

// ───────── ANSI/ANS-6.4.3 GP buildup coefficients (point isotropic) ─────────
// (b, c, a, ξ, d) per material per energy. Selected representative set.
interface GP { b: number; c: number; a: number; xi: number; d: number; }
type GPSet = Record<MatKey, GP>;
interface GPRow { E: number; gp: GPSet; }

const GP_TABLE: GPRow[] = [
  { E: 0.5, gp: {
      Pb:       { b: 1.677, c: 0.5266, a: 0.1404, xi: 14.09, d: -0.0807 },
      Fe:       { b: 2.179, c: 0.5806, a: 0.1149, xi: 13.74, d: -0.0517 },
      Concrete: { b: 2.236, c: 0.5639, a: 0.1218, xi: 13.06, d: -0.0571 },
      Water:    { b: 2.269, c: 0.5719, a: 0.1115, xi: 14.07, d: -0.0529 },
  }},
  { E: 1.0, gp: {
      Pb:       { b: 2.984, c: 0.3742, a: 0.1971, xi: 13.66, d: -0.0205 },
      Fe:       { b: 2.395, c: 0.5036, a: 0.1273, xi: 14.42, d: -0.0410 },
      Concrete: { b: 2.244, c: 0.5283, a: 0.1395, xi: 13.97, d: -0.0432 },
      Water:    { b: 2.247, c: 0.5302, a: 0.1309, xi: 13.74, d: -0.0444 },
  }},
  { E: 1.5, gp: {
      Pb:       { b: 2.881, c: 0.3552, a: 0.2017, xi: 12.66, d: -0.0301 },
      Fe:       { b: 2.366, c: 0.4738, a: 0.1379, xi: 14.20, d: -0.0359 },
      Concrete: { b: 2.224, c: 0.4969, a: 0.1503, xi: 14.36, d: -0.0349 },
      Water:    { b: 2.205, c: 0.4995, a: 0.1437, xi: 13.16, d: -0.0364 },
  }},
  { E: 2.0, gp: {
      Pb:       { b: 2.625, c: 0.3658, a: 0.1925, xi: 12.34, d: -0.0334 },
      Fe:       { b: 2.293, c: 0.4582, a: 0.1466, xi: 13.71, d: -0.0314 },
      Concrete: { b: 2.181, c: 0.4778, a: 0.1572, xi: 14.32, d: -0.0286 },
      Water:    { b: 2.152, c: 0.4791, a: 0.1530, xi: 12.65, d: -0.0287 },
  }},
  { E: 3.0, gp: {
      Pb:       { b: 2.310, c: 0.3939, a: 0.1771, xi: 11.39, d: -0.0440 },
      Fe:       { b: 2.150, c: 0.4503, a: 0.1518, xi: 13.12, d: -0.0271 },
      Concrete: { b: 2.084, c: 0.4581, a: 0.1645, xi: 14.05, d: -0.0205 },
      Water:    { b: 2.069, c: 0.4565, a: 0.1631, xi: 12.06, d: -0.0186 },
  }},
];

function gpCoeffs(E_MeV: number, mat: MatKey): GP {
  // log-E interpolation of each parameter; clamp to table ends
  const Es = GP_TABLE.map(r => r.E);
  if (E_MeV <= Es[0]) return GP_TABLE[0].gp[mat];
  if (E_MeV >= Es[Es.length - 1]) return GP_TABLE[Es.length - 1].gp[mat];
  for (let i = 0; i < Es.length - 1; i++) {
    if (E_MeV >= Es[i] && E_MeV <= Es[i + 1]) {
      const f = (Math.log(E_MeV) - Math.log(Es[i])) / (Math.log(Es[i + 1]) - Math.log(Es[i]));
      const g0 = GP_TABLE[i].gp[mat], g1 = GP_TABLE[i + 1].gp[mat];
      return {
        b:  g0.b  + (g1.b  - g0.b)  * f,
        c:  g0.c  + (g1.c  - g0.c)  * f,
        a:  g0.a  + (g1.a  - g0.a)  * f,
        xi: g0.xi + (g1.xi - g0.xi) * f,
        d:  g0.d  + (g1.d  - g0.d)  * f,
      };
    }
  }
  return GP_TABLE[Es.length - 1].gp[mat];
}

const TANH_NEG2 = Math.tanh(-2);

function gpBuildup(mu_x: number, E_MeV: number, mat: MatKey): number {
  if (mu_x <= 0) return 1;
  if (mu_x > 40) mu_x = 40; // validity cap
  const { b, c, a, xi, d } = gpCoeffs(E_MeV, mat);
  const K = c * Math.pow(mu_x, a) + d * (Math.tanh(mu_x / xi - 2) - TANH_NEG2) / (1 - TANH_NEG2);
  if (Math.abs(K - 1) < 1e-6) return 1 + (b - 1) * mu_x;
  return 1 + (b - 1) * (Math.pow(K, mu_x) - 1) / (K - 1);
}

// ───────── Per-line air-kerma rate constant [μGy·m²·h⁻¹·MBq⁻¹] ──────────────
// Γ_line = 4.59 · y · E[MeV] · (μ_en/ρ)_air(E)[cm²/g]
function gammaLine(E_MeV: number, y: number): number {
  return 4.59 * y * E_MeV * muEnAir(E_MeV);
}

// ───────── Shielded dose-rate calculation ───────────────────────────────────
interface LineResult {
  E_MeV: number;
  yield: number;
  gamma_per_MBq: number;     // μSv·m²·h⁻¹·MBq⁻¹  (= μGy for γ)
  mu_cm_inv: number;
  mu_x: number;
  buildup: number;
  attenuation: number;        // exp(-μx)
  unshielded_uSvh: number;    // at R
  shielded_uSvh: number;
}
interface NuclideResult {
  nuclide: string;
  activity_MBq: number;
  totalGamma: number;
  unshielded_uSvh: number;
  shielded_uSvh: number;
  attenuationFactor: number;  // shielded/unshielded
  lines: LineResult[];
  pureBeta: boolean;
}

function computeNuclide(
  nuclide: Nuclide,
  activity_MBq: number,
  distance_m: number,
  mat: MatKey,
  thickness_cm: number,
  density_g_cm3: number,
): NuclideResult {
  const isPureBeta = PURE_BETA.includes(nuclide.key) || nuclide.lines.length === 0;
  if (isPureBeta || activity_MBq <= 0) {
    return {
      nuclide: nuclide.key, activity_MBq, totalGamma: 0,
      unshielded_uSvh: 0, shielded_uSvh: 0, attenuationFactor: 1, lines: [],
      pureBeta: isPureBeta,
    };
  }
  const R2 = distance_m * distance_m;
  let unshielded = 0, shielded = 0, totalGamma = 0;
  const lines: LineResult[] = [];
  for (const ln of nuclide.lines) {
    const gamma = gammaLine(ln.E_MeV, ln.yield);  // per-line Γ
    const mu = muRho(ln.E_MeV, mat) * density_g_cm3;
    const mu_x = mu * thickness_cm;
    const att = Math.exp(-mu_x);
    const B = gpBuildup(mu_x, ln.E_MeV, mat);
    const un = gamma * activity_MBq / R2;       // μSv/h unshielded
    const sh = un * att * B;
    lines.push({
      E_MeV: ln.E_MeV, yield: ln.yield, gamma_per_MBq: gamma,
      mu_cm_inv: mu, mu_x, buildup: B, attenuation: att,
      unshielded_uSvh: un, shielded_uSvh: sh,
    });
    unshielded += un;
    shielded += sh;
    totalGamma += gamma;
  }
  return {
    nuclide: nuclide.key, activity_MBq, totalGamma,
    unshielded_uSvh: unshielded, shielded_uSvh: shielded,
    attenuationFactor: unshielded > 0 ? shielded / unshielded : 1,
    lines, pureBeta: false,
  };
}

// ───────── Inverse: shield thickness for target dose rate (Newton) ──────────
function solveThicknessForTarget(
  inv: (x: number) => number,
  target: number,
  bracketMax_cm: number,
): number | null {
  // Monotone decreasing in x — bisection in log-thickness, with floor at 0.
  const f = (x: number) => inv(x) - target;
  if (f(0) <= 0) return 0;
  let lo = 0, hi = 0.01;
  let fHi = f(hi);
  while (fHi > 0 && hi < bracketMax_cm) {
    hi *= 2;
    fHi = f(hi);
  }
  if (fHi > 0) return null;  // beyond bracket
  for (let iter = 0; iter < 80; iter++) {
    const mid = 0.5 * (lo + hi);
    const fm = f(mid);
    if (Math.abs(fm) < 1e-6 || (hi - lo) < 1e-4) return mid;
    if (fm > 0) lo = mid; else hi = mid;
  }
  return 0.5 * (lo + hi);
}

// ───────── Utilities ─────────────────────────────────────────────────────────
function sci(x: number, sig = 3): string {
  if (!isFinite(x) || x === 0) return "0";
  const ax = Math.abs(x);
  if (ax >= 1e-2 && ax < 1e4) return Number(x.toPrecision(sig)).toString();
  return x.toExponential(sig - 1);
}
function fmtDose(uSvh: number): string {
  if (uSvh === 0) return "0";
  const ax = Math.abs(uSvh);
  if (ax >= 1e6) return `${(uSvh / 1e6).toPrecision(3)} Sv/h`;
  if (ax >= 1e3) return `${(uSvh / 1e3).toPrecision(3)} mSv/h`;
  if (ax >= 1)   return `${uSvh.toPrecision(3)} μSv/h`;
  if (ax >= 1e-3) return `${(uSvh * 1e3).toPrecision(3)} nSv/h`;
  return `${uSvh.toExponential(2)} μSv/h`;
}

// ───────── Standards map ─────────────────────────────────────────────────────
const STANDARDS = [
  { code: "ANSI/ANS-6.4.3-1991", title: "Gamma-Ray Attenuation Coefficients and Buildup Factors for Engineering Materials", relevance: "Authoritative source for the GP buildup coefficients (b, c, a, ξ, d) used here — Pb, Fe, concrete, water at point-isotropic geometry. This is THE standard for engineering shielding." },
  { code: "NCRP Report 49",       title: "Structural Shielding Design and Evaluation for Medical Use of X-Rays and Gamma Rays", relevance: "Workload/use-factor framework and broad-beam transmission methodology — applied here via the attenuation × buildup product." },
  { code: "NCRP Report 151",      title: "Structural Shielding Design and Evaluation for Megavoltage X- and Gamma-Ray Radiotherapy", relevance: "Modern primary/secondary barrier method; same TVL/buildup physics; design dose limits 1/0.02 mSv/wk." },
  { code: "NIST XCOM",            title: "Photon Cross Sections Database (Hubbell & Seltzer)", relevance: "Source for the (μ/ρ) and (μ_en/ρ) mass attenuation tables used here (0.06–3 MeV)." },
  { code: "ICRP Publication 107", title: "Nuclear Decay Data for Dosimetric Calculations", relevance: "Source for the γ-line energies and yields per nuclide." },
  { code: "IAEA SRS-47",          title: "Radiation Protection and Safety in Industrial Radiography", relevance: "Reference for specific gamma-ray constants (Γ) and shield-design conventions for fixed sources." },
  { code: "NCRP Report 124",      title: "Sources and Magnitude of Occupational and Public Exposures from Nuclear Medicine Procedures", relevance: "Validated Γ values for the principal D&D γ emitters cross-checked here." },
  { code: "10 CFR 20.1201",       title: "Occupational dose limits for adults", relevance: "5 rem (50 mSv) TEDE/yr limit. The 'target dose rate × stay-time' output of this tool plugs straight into ALARA budgeting." },
  { code: "10 CFR 20.1601",       title: "Control of access to high radiation areas", relevance: "≥1 mSv/h (>5 mSv/h = very high) at 30 cm — this tool's verdict drives posting/locking requirements." },
  { code: "10 CFR 20.1602",       title: "Control of access to very high radiation areas", relevance: "≥5 Gy/h at 1 m. The shielded-output flag at this threshold appears in the verdict block." },
  { code: "DOE-STD-1098",         title: "Radiological Control Standard (RadCon)", relevance: "DOE-complex posting and shield-adequacy criteria; same broad-beam buildup methodology." },
  { code: "Trubey 1991 (ORNL/RSIC-49)", title: "New Gamma-Ray Buildup Factor Data for Point Kernel Calculations", relevance: "Original derivation of the GP formula and the coefficient set tabulated in ANSI/ANS-6.4.3." },
];

// ─────────────────────────────────────────────────────────────────────────────
// Component
// ─────────────────────────────────────────────────────────────────────────────
export default function MultiNuclidePhotonShielding() {
  const [, navigate] = useLocation();

  // ── Inputs
  const defaultVals: Record<string, string> = Object.fromEntries(NUCLIDES.map(n => [n.key, "0"]));
  // Preset: 10 GBq Co-60 source — canonical industrial example
  defaultVals["Co-60"] = "10000";

  const [vals, setVals] = useState<Record<string, string>>(defaultVals);
  const [unit, setUnit] = useState<"MBq" | "GBq" | "Ci" | "mCi">("MBq");
  const [distanceStr, setDistanceStr] = useState("1.0");
  const [material, setMaterial] = useState<MatKey>("Pb");
  const [densityStr, setDensityStr] = useState(String(MATERIALS[0].density_g_cm3));
  const [thicknessStr, setThicknessStr] = useState("5.0");
  const [targetStr, setTargetStr] = useState("20");  // μSv/h — typical radiation-area limit posting
  const [shown, setShown] = useState(true);

  // Unit conversion → MBq
  const toMBq = (v: number) => {
    switch (unit) {
      case "MBq": return v;
      case "GBq": return v * 1000;
      case "Ci":  return v * 37000;
      case "mCi": return v * 37;
    }
  };

  const distance_m = Math.max(0.01, parseFloat(distanceStr) || 1);
  const thickness_cm = Math.max(0, parseFloat(thicknessStr) || 0);
  const density = Math.max(0.1, parseFloat(densityStr) || MATERIALS.find(m => m.key === material)!.density_g_cm3);
  const target_uSvh = Math.max(1e-6, parseFloat(targetStr) || 20);

  // ── Calculation
  const result = useMemo(() => {
    if (!shown) return null;
    const perNuclide: NuclideResult[] = [];
    for (const n of NUCLIDES) {
      const raw = parseFloat(vals[n.key] || "0");
      if (!isFinite(raw) || raw <= 0) continue;
      const MBq = toMBq(raw);
      perNuclide.push(computeNuclide(n, MBq, distance_m, material, thickness_cm, density));
    }
    const totalUnshielded = perNuclide.reduce((s, r) => s + r.unshielded_uSvh, 0);
    const totalShielded   = perNuclide.reduce((s, r) => s + r.shielded_uSvh, 0);
    const anyGamma = perNuclide.some(r => r.unshielded_uSvh > 0);

    // Inverse: required thickness for target — solve over combined source
    const totalAtThickness = (x_cm: number): number => {
      let sum = 0;
      for (const r of perNuclide) {
        if (r.pureBeta || r.activity_MBq <= 0) continue;
        const nuc = NUCLIDES.find(n => n.key === r.nuclide)!;
        for (const ln of nuc.lines) {
          const gamma = gammaLine(ln.E_MeV, ln.yield);
          const mu = muRho(ln.E_MeV, material) * density;
          const mu_x = mu * x_cm;
          const att = Math.exp(-mu_x);
          const B = gpBuildup(mu_x, ln.E_MeV, material);
          sum += gamma * r.activity_MBq / (distance_m * distance_m) * att * B;
        }
      }
      return sum;
    };
    const requiredThickness_cm = anyGamma
      ? solveThicknessForTarget(totalAtThickness, target_uSvh, 200)
      : 0;

    // Profile for chart: 0..max(thickness, required×1.2, 10) cm
    const xMax = Math.max(thickness_cm * 1.5, (requiredThickness_cm || 0) * 1.3, 10);
    const samples = 60;
    const profile: { x: number; d: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const x = (i / samples) * xMax;
      profile.push({ x, d: totalAtThickness(x) });
    }

    // Per-nuclide TVL-effective (rigorous, includes buildup) at present thickness
    const summaryNuclides = perNuclide.map(r => {
      const tvl_eff_cm = r.attenuationFactor > 0 && r.attenuationFactor < 1
        ? thickness_cm / Math.log10(1 / r.attenuationFactor)
        : null;
      return { ...r, tvl_eff_cm };
    });

    return {
      perNuclide: summaryNuclides,
      totalUnshielded, totalShielded,
      overallAtten: totalUnshielded > 0 ? totalShielded / totalUnshielded : 1,
      anyGamma, requiredThickness_cm, profile, xMax,
    };
  }, [vals, unit, distance_m, material, density, thickness_cm, target_uSvh, shown]);

  // ── Verdict thresholds (10 CFR 20.1003, 20.1601, 20.1602)
  // Area-posting verdict MUST be evaluated at the regulatory measurement
  // distance, not at the user's chosen field-evaluation distance:
  //   · Radiation Area / High Radiation Area: dose rate measured at 30 cm
  //     from the source or any surface that radiation penetrates
  //     (10 CFR 20.1003).
  //   · Very High Radiation Area: 500 rad/h at 1 m (10 CFR 20.1602).
  // We rescale the shielded dose by 1/r² (point-source far-field
  // approximation, valid here because the shield attenuation already includes
  // GP buildup) from the user-distance to 30 cm and to 1 m, then post the
  // controlling regulatory area.
  const verdict = useMemo(() => {
    if (!result || !result.anyGamma) return null;
    if (distance_m <= 0) return null;
    // Inverse-square scale shielded dose from the user-distance to the
    // regulatory measurement distances. Cap the 30 cm rescale at distance_m
    // (don't extrapolate INTO the shield) — if the user is closer than 30 cm
    // already, use the user value directly.
    const sh_user = result.totalShielded;  // μSv/h at user distance
    const sh_30cm = sh_user * Math.pow(distance_m / Math.min(distance_m, 0.30), 2);
    const sh_1m   = sh_user * Math.pow(distance_m / Math.min(distance_m, 1.00), 2);
    // Convert thresholds (all in μSv/h) and pick controlling area:
    //   VHRA: ≥ 5,000,000 μSv/h (= 500 rad/h ≈ 5 Gy/h) at 1 m  → 10 CFR 20.1602
    //   HRA:  ≥ 1,000      μSv/h (= 100 mrem/h) at 30 cm        → 10 CFR 20.1003
    //   RA:   ≥ 50         μSv/h (=   5 mrem/h) at 30 cm        → 10 CFR 20.1003
    if (sh_1m   >= 5_000_000) return { tag: `VERY HIGH RAD AREA — ${sh_1m.toExponential(2)} μSv/h @ 1 m (≥ 5 Gy/h, 10 CFR 20.1602)`, cls: "text-red-400 bg-red-400/10 border-red-400/30" };
    if (sh_30cm >= 1000)      return { tag: `HIGH RADIATION AREA — ${sh_30cm.toFixed(0)} μSv/h @ 30 cm (≥ 1 mSv/h, 10 CFR 20.1003)`, cls: "text-orange-400 bg-orange-400/10 border-orange-400/30" };
    if (sh_30cm >= 50)        return { tag: `RADIATION AREA — ${sh_30cm.toFixed(1)} μSv/h @ 30 cm (≥ 50 μSv/h, 10 CFR 20.1003)`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30" };
    if (sh_user >= 20)        return { tag: `Above 2 mrem/h controlled-area boundary at user distance`, cls: "text-yellow-400 bg-yellow-400/10 border-yellow-400/30" };
    if (sh_user >= 0.5)       return { tag: `Above public dose-rate guidance (0.5 μSv/h) at user distance`, cls: "text-primary bg-primary/10 border-primary/30" };
    return { tag: "Within public area limits at all regulatory measurement distances (30 cm & 1 m)", cls: "text-green-400 bg-green-400/10 border-green-400/30" };
  }, [result, distance_m]);

  // SVG chart sizing
  const chartW = 640, chartH = 220, padL = 56, padR = 12, padT = 12, padB = 36;
  const plotW = chartW - padL - padR, plotH = chartH - padT - padB;

  return (
    <>
      <SiteMeta
        title="Multi-Nuclide Photon Shielding (GP Buildup) | Kojie"
        description="Licensed rigorous gamma shielding calculator: enter per-nuclide activity, distance, shield material and thickness — get the shielded dose rate using point-kernel attenuation × ANSI/ANS-6.4.3 geometric-progression buildup. Per-γ-line treatment from ICRP-107 decay data, NIST (μ/ρ) mass attenuation, Pb/Fe/concrete/water shield materials. Solves the inverse problem (required thickness for target μSv/h) and posts the resulting area per 10 CFR 20.1601/1602."
        keywords="gamma shielding calculator, ANSI ANS 6.4.3 buildup factor, GP buildup geometric progression, point kernel shielding, multi-nuclide source term, ICRP 107 decay data, NIST XCOM mass attenuation, NCRP 151, 10 CFR 20.1601 high radiation area"
        canonical="https://kojie.works/kojie-tools/multi-nuclide-shielding"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Multi-Nuclide Photon Shielding Calculator (GP Buildup)",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Health Physics / Shielding Design",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Rigorous multi-nuclide gamma shielding calculator using point-kernel attenuation × ANSI/ANS-6.4.3 geometric-progression buildup with per-γ-line treatment from ICRP-107 decay data and NIST XCOM mass attenuation. Materials: lead, iron, concrete, water. Inverse-solves shield thickness for a target dose rate and posts the area per 10 CFR 20.1601/1602.",
            "url": "https://kojie.works/kojie-tools/multi-nuclide-shielding",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          }
        ]}
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <CheckCircle className="w-3.5 h-3.5" /> Licensed Calculator Bundle
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Multi-Nuclide Photon Shielding<br />
            <span className="text-primary">with GP Buildup</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            Rigorous point-kernel gamma shielding for any mixed-nuclide source term.
            Per-γ-line treatment from <span className="text-foreground">ICRP-107</span> decay data,
            <span className="text-foreground"> NIST XCOM</span> (μ/ρ) mass attenuation, and
            <span className="text-foreground"> ANSI/ANS-6.4.3</span> geometric-progression buildup factors
            (Pb · Fe · concrete · water). Solves the inverse problem — shield thickness for a target dose rate —
            and maps the result onto 10 CFR 20.1601 / 20.1602 posting thresholds.
          </p>
        </div>

        {/* Inputs */}
        <div className="space-y-5 bg-card border border-border rounded-2xl p-5 sm:p-6">

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Activity unit</Label>
              <Select value={unit} onValueChange={v => setUnit(v as typeof unit)}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="MBq">MBq</SelectItem>
                  <SelectItem value="GBq">GBq</SelectItem>
                  <SelectItem value="mCi">mCi</SelectItem>
                  <SelectItem value="Ci">Ci</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Distance R <span className="text-xs font-normal text-muted-foreground">(m)</span></Label>
              <Input type="number" min="0.01" step="any" value={distanceStr} onChange={e => setDistanceStr(e.target.value)} className="bg-background border-border" />
              <p className="text-[10px] text-muted-foreground">Source-to-receptor distance. 1 m standard; 0.3 m for 20.1601 high-rad-area test.</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Shield thickness <span className="text-xs font-normal text-muted-foreground">(cm)</span></Label>
              <Input type="number" min="0" step="any" value={thicknessStr} onChange={e => setThicknessStr(e.target.value)} className="bg-background border-border" />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-2 sm:col-span-2">
              <Label className="text-sm font-semibold text-foreground">Shield material</Label>
              <Select value={material} onValueChange={v => { setMaterial(v as MatKey); setDensityStr(String(MATERIALS.find(m => m.key === v)!.density_g_cm3)); }}>
                <SelectTrigger className="bg-background border-border"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MATERIALS.map(m => <SelectItem key={m.key} value={m.key}>{m.label} — ρ {m.density_g_cm3} g/cm³</SelectItem>)}
                </SelectContent>
              </Select>
              <p className="text-[10px] text-muted-foreground">{MATERIALS.find(m => m.key === material)?.notes}</p>
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Density override <span className="text-xs font-normal text-muted-foreground">(g/cm³)</span></Label>
              <Input type="number" min="0.1" step="any" value={densityStr} onChange={e => setDensityStr(e.target.value)} className="bg-background border-border" />
              <p className="text-[10px] text-muted-foreground">Barite concrete ≈ 3.5; high-density Pb glass ≈ 6.2.</p>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Per-nuclide activity ({unit}) — leave 0 to exclude</Label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {NUCLIDES.map(n => {
                const pure = PURE_BETA.includes(n.key) || n.lines.length === 0;
                return (
                  <div key={n.key} className={`flex items-center gap-2 border rounded px-2 py-1.5 ${pure ? "border-border/40 bg-muted/20 opacity-70" : "border-border bg-background/50"}`}>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-mono font-bold text-foreground truncate">{n.label}</p>
                      <p className="text-[10px] text-muted-foreground truncate">T½ {n.halfLife}{pure ? "" : ` · ${n.lines.length} γ line${n.lines.length > 1 ? "s" : ""} · Σy·E = ${n.lines.reduce((s, l) => s + l.E_MeV * l.yield, 0).toFixed(3)} MeV/dis`}</p>
                    </div>
                    <Input
                      type="text"
                      value={vals[n.key] ?? "0"}
                      onChange={e => setVals(v => ({ ...v, [n.key]: e.target.value }))}
                      disabled={pure}
                      className="bg-background border-border w-24 h-7 text-xs font-mono"
                    />
                  </div>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-sm font-semibold text-foreground">Target shielded dose rate <span className="text-xs font-normal text-muted-foreground">(μSv/h)</span></Label>
              <Input type="number" min="0.0001" step="any" value={targetStr} onChange={e => setTargetStr(e.target.value)} className="bg-background border-border" />
              <p className="text-[10px] text-muted-foreground">Solves inverse problem: required thickness to drop the combined shielded dose to this value. Defaults: 20 μSv/h (≈2 mrem/h boundary).</p>
            </div>
            <div className="flex items-end">
              <Button onClick={() => setShown(true)} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
                Compute Shielding <ArrowRight className="ml-2 w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        {/* Results */}
        {result && result.anyGamma && (
          <div className="space-y-6">

            {/* Verdict */}
            {verdict && (
              <div className={`rounded-xl border-2 p-5 ${verdict.cls}`}>
                <div className="flex items-start gap-3">
                  <ShieldCheck className="w-6 h-6 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="text-xs font-mono uppercase tracking-widest opacity-80">10 CFR 20 posting at R = {distance_m} m</p>
                    <p className="text-xl font-bold mt-0.5">{verdict.tag}</p>
                    <p className="text-xs opacity-80 mt-2">Shielded: <span className="font-mono font-bold">{fmtDose(result.totalShielded)}</span> · Unshielded: <span className="font-mono">{fmtDose(result.totalUnshielded)}</span> · Attenuation factor: <span className="font-mono">{sci(result.overallAtten)}</span></p>
                    <div className="mt-3 pt-3 border-t border-current/20 grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="opacity-70 font-mono uppercase tracking-wider text-[10px]">@ 0.3 m (20.1601 test)</p>
                        <p className="font-mono font-bold">{fmtDose(result.totalShielded * (distance_m / 0.3) ** 2)}</p>
                      </div>
                      <div>
                        <p className="opacity-70 font-mono uppercase tracking-wider text-[10px]">@ 1 m (general)</p>
                        <p className="font-mono font-bold">{fmtDose(result.totalShielded * (distance_m / 1.0) ** 2)}</p>
                      </div>
                      <div>
                        <p className="opacity-70 font-mono uppercase tracking-wider text-[10px]">@ user R = {distance_m} m</p>
                        <p className="font-mono font-bold">{fmtDose(result.totalShielded)}</p>
                      </div>
                    </div>
                    <p className="text-[10px] opacity-60 mt-2">Distance-extrapolated rates assume the same shield (μx fixed); only the 1/R² factor changes. Posting class is the worst of the three.</p>
                  </div>
                </div>
              </div>
            )}

            {/* Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Unshielded</p>
                <p className="text-lg font-bold text-foreground mt-1">{fmtDose(result.totalUnshielded)}</p>
                <p className="text-[10px] text-muted-foreground">at {distance_m} m</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Shielded</p>
                <p className="text-lg font-bold text-primary mt-1">{fmtDose(result.totalShielded)}</p>
                <p className="text-[10px] text-muted-foreground">{thickness_cm} cm {material}</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Attenuation</p>
                <p className="text-lg font-bold text-foreground mt-1">{sci(result.overallAtten)}</p>
                <p className="text-[10px] text-muted-foreground">shielded ÷ unshielded</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-3">
                <p className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Thickness for {fmtDose(target_uSvh)}</p>
                <p className="text-lg font-bold text-primary mt-1">{result.requiredThickness_cm == null ? "> 200 cm" : `${result.requiredThickness_cm.toFixed(2)} cm`}</p>
                <p className="text-[10px] text-muted-foreground">{material} (ρ {density})</p>
              </div>
            </div>

            {/* Dose-rate vs thickness chart */}
            <div className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider mb-2">Dose rate vs shield thickness · log y</p>
              <svg viewBox={`0 0 ${chartW} ${chartH}`} className="w-full h-auto">
                {(() => {
                  const ys = result.profile.map(p => Math.max(p.d, 1e-9));
                  const yMax = Math.max(...ys);
                  const yMin = Math.max(Math.min(...ys), yMax * 1e-9);
                  const logMax = Math.log10(yMax), logMin = Math.log10(yMin);
                  const xOf = (x: number) => padL + (x / result.xMax) * plotW;
                  const yOf = (y: number) => padT + plotH - ((Math.log10(Math.max(y, yMin)) - logMin) / (logMax - logMin || 1)) * plotH;
                  const path = result.profile.map((p, i) => `${i === 0 ? "M" : "L"} ${xOf(p.x).toFixed(1)} ${yOf(p.d).toFixed(1)}`).join(" ");
                  const ticks = [0, result.xMax * 0.25, result.xMax * 0.5, result.xMax * 0.75, result.xMax];
                  const yTicks = [yMax, yMax * 0.01, yMax * 1e-4, Math.max(yMin, yMax * 1e-6)];
                  return (
                    <>
                      {ticks.map((t, i) => (
                        <g key={i}>
                          <line x1={xOf(t)} y1={padT + plotH} x2={xOf(t)} y2={padT + plotH + 4} stroke="currentColor" className="text-muted-foreground" />
                          <text x={xOf(t)} y={padT + plotH + 16} textAnchor="middle" fontSize="10" className="fill-muted-foreground">{t.toFixed(1)}</text>
                        </g>
                      ))}
                      {yTicks.map((t, i) => (
                        <g key={i}>
                          <line x1={padL - 4} y1={yOf(t)} x2={padL} y2={yOf(t)} stroke="currentColor" className="text-muted-foreground" />
                          <text x={padL - 6} y={yOf(t) + 3} textAnchor="end" fontSize="10" className="fill-muted-foreground">{fmtDose(t)}</text>
                        </g>
                      ))}
                      <line x1={padL} y1={padT + plotH} x2={padL + plotW} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="currentColor" className="text-muted-foreground/40" />
                      <line x1={padL} y1={yOf(target_uSvh)} x2={padL + plotW} y2={yOf(target_uSvh)} strokeDasharray="3,3" stroke="currentColor" className="text-yellow-400/70" />
                      <text x={padL + plotW - 4} y={yOf(target_uSvh) - 4} textAnchor="end" fontSize="10" className="fill-yellow-400">target {fmtDose(target_uSvh)}</text>
                      <line x1={xOf(thickness_cm)} y1={padT} x2={xOf(thickness_cm)} y2={padT + plotH} strokeDasharray="3,3" stroke="currentColor" className="text-primary/70" />
                      <text x={xOf(thickness_cm) + 4} y={padT + 12} fontSize="10" className="fill-primary">current {thickness_cm} cm</text>
                      <path d={path} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
                      <text x={padL + plotW / 2} y={chartH - 6} textAnchor="middle" fontSize="10" className="fill-muted-foreground">{material} thickness (cm)</text>
                    </>
                  );
                })()}
              </svg>
            </div>

            {/* Per-nuclide breakdown */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Per-nuclide contribution at {thickness_cm} cm {material}</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Nuclide</th>
                      <th className="text-right px-3 py-2">A ({unit})</th>
                      <th className="text-right px-3 py-2">Γ (μSv·m²/h·MBq)</th>
                      <th className="text-right px-3 py-2">Unshielded</th>
                      <th className="text-right px-3 py-2">Shielded</th>
                      <th className="text-right px-3 py-2">TVL_eff (cm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.perNuclide.map(r => (
                      <tr key={r.nuclide} className="border-t border-border/40">
                        <td className="px-3 py-2 font-mono font-bold text-foreground">{r.nuclide}</td>
                        <td className="px-3 py-2 text-right font-mono">{sci(parseFloat(vals[r.nuclide]))}</td>
                        <td className="px-3 py-2 text-right font-mono">{sci(r.totalGamma)}</td>
                        <td className="px-3 py-2 text-right font-mono">{fmtDose(r.unshielded_uSvh)}</td>
                        <td className="px-3 py-2 text-right font-mono text-primary">{fmtDose(r.shielded_uSvh)}</td>
                        <td className="px-3 py-2 text-right font-mono">{r.tvl_eff_cm == null ? "—" : r.tvl_eff_cm.toFixed(2)}</td>
                      </tr>
                    ))}
                    <tr className="border-t-2 border-border bg-muted/20 font-bold">
                      <td className="px-3 py-2">TOTAL</td>
                      <td colSpan={2} />
                      <td className="px-3 py-2 text-right font-mono">{fmtDose(result.totalUnshielded)}</td>
                      <td className="px-3 py-2 text-right font-mono text-primary">{fmtDose(result.totalShielded)}</td>
                      <td className="px-3 py-2 text-right font-mono">{result.overallAtten > 0 && result.overallAtten < 1 ? (thickness_cm / Math.log10(1 / result.overallAtten)).toFixed(2) : "—"}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <div className="p-3 border-t border-border text-[10px] text-muted-foreground">
                TVL<sub>eff</sub> = thickness ÷ log₁₀(1/transmission) — empirical broad-beam TVL including buildup at the operating thickness. It will exceed the narrow-beam TVL by 5–30% depending on (E, material).
              </div>
            </div>

            {/* Per-line trace for the dominant nuclide */}
            {result.perNuclide[0] && result.perNuclide[0].lines.length > 0 && (
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="p-3 border-b border-border">
                  <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Per-γ-line trace · {result.perNuclide[0].nuclide}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/30 text-muted-foreground">
                      <tr>
                        <th className="text-right px-3 py-2">E (MeV)</th>
                        <th className="text-right px-3 py-2">yield</th>
                        <th className="text-right px-3 py-2">μ (cm⁻¹)</th>
                        <th className="text-right px-3 py-2">μx</th>
                        <th className="text-right px-3 py-2">B(μx)</th>
                        <th className="text-right px-3 py-2">e^(−μx)</th>
                        <th className="text-right px-3 py-2">Shielded</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.perNuclide[0].lines.map((l, i) => (
                        <tr key={i} className="border-t border-border/40">
                          <td className="px-3 py-2 text-right font-mono">{l.E_MeV.toFixed(4)}</td>
                          <td className="px-3 py-2 text-right font-mono">{(l.yield * 100).toFixed(2)}%</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(l.mu_cm_inv)}</td>
                          <td className="px-3 py-2 text-right font-mono">{l.mu_x.toFixed(3)}</td>
                          <td className="px-3 py-2 text-right font-mono">{l.buildup.toFixed(3)}</td>
                          <td className="px-3 py-2 text-right font-mono">{sci(l.attenuation)}</td>
                          <td className="px-3 py-2 text-right font-mono text-primary">{fmtDose(l.shielded_uSvh)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Cross-tool bridges */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
              <div className="flex items-center gap-2 mb-3">
                <ArrowRight className="w-4 h-4 text-primary" />
                <p className="text-xs font-mono uppercase tracking-widest text-primary">Cross-tool bridges</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button onClick={() => navigate("/volumetric-activation-estimator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Upstream source</p>
                  <p className="text-sm font-bold text-foreground">Activation Estimator →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Per-nuclide Bq/g for activated steel/concrete — multiply by part mass to feed activity here.</p>
                </button>
                <button onClick={() => navigate("/alara-dose-budget")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Worker dose</p>
                  <p className="text-sm font-bold text-foreground">ALARA Dose Budget →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Shielded mSv/h × stay-time → collective person·mSv budget vs trigger levels.</p>
                </button>
                <button onClick={() => navigate("/transport-index-calculator")} className="rounded-xl border border-border bg-card p-4 text-left hover:border-primary/40 hover:bg-primary/5 transition-all">
                  <p className="text-xs font-mono text-primary uppercase tracking-wider mb-1">Package</p>
                  <p className="text-sm font-bold text-foreground">Transport Index →</p>
                  <p className="text-xs text-muted-foreground mt-0.5">Use the shielded surface/1 m dose rate to set TI and category (White-I / Yellow-II / III).</p>
                </button>
              </div>
            </div>

            {/* Engineering notes */}
            <div className="rounded-xl border border-border bg-muted/20 p-4 text-xs text-muted-foreground space-y-1.5">
              <p className="text-foreground font-semibold mb-1">Engineering notes</p>
              <p>· Point-isotropic geometry: Ḋ(R,x) = (A/R²)·Σ<sub>i</sub> Γ<sub>i</sub>·B<sub>i</sub>(μ<sub>i</sub>x)·e<sup>−μ<sub>i</sub>x</sup>, summed over γ lines i. Conservative for distributed sources up to a few source-dimensions; for slabs/disks/cylinders use a geometry factor or upgrade to MicroShield / MCNP.</p>
              <p>· Buildup B is the ANSI/ANS-6.4.3 geometric-progression (GP) form with K(μx) = c·(μx)<sup>a</sup> + d·[tanh(μx/ξ−2)−tanh(−2)]/[1−tanh(−2)]. Coefficients tabulated per material at 0.5/1.0/1.5/2.0/3.0 MeV from Trubey 1991; log-E interpolation between. Valid for μx ≤ 40.</p>
              <p>· (μ/ρ) and (μ_en/ρ) interpolated log-log from NIST XCOM at 15 energies, 0.06 → 3.0 MeV. Outside that range the table clamps — for &lt;60 keV (Am-241, Fe-55) the photoelectric dominates and Pb wins by orders of magnitude over Fe/concrete.</p>
              <p>· Γ_line [μSv·m²·h⁻¹·MBq⁻¹] = 4.59 × yield × E[MeV] × (μ_en/ρ)_air[cm²/g]. The 4.59 constant rolls up 1.6022 × 10⁻¹³ J/MeV × 3600 s/h × 10¹² (MBq → Bq, Sv → μSv) ÷ (4π · 10⁴ cm²/m²).</p>
              <p>· Pure-β / EC nuclides (H-3, Ni-63, Fe-55, C-14, Tc-99, Ni-59, Pu-241) contribute negligible external γ — flagged and excluded from the source term. For Y-90 bremsstrahlung in high-Z shields, use a dedicated brem calc (not implemented; Sr-90/Y-90 dose at the shield surface is often <em>increased</em> by added Pb).</p>
              <p>· Verdict thresholds: 10 CFR 20.1003 Radiation Area ≥ 0.05 mSv/h at 30 cm; 20.1601 High RA ≥ 1 mSv/h at 30 cm; 20.1602 Very High RA ≥ 5 Gy/h at 1 m. Tool evaluates at user R, so check posting distance independently.</p>
              <p>· <strong>Energy-range clamping</strong>: the (μ/ρ), (μ_en/ρ)_air, and GP-coefficient tables span 0.06–3.0 MeV. γ lines outside this band are clamped to the nearest endpoint. Below 60 keV (Am-241 59.5 keV) the photoelectric edge structure in Pb introduces ~10% error and the tool is biased conservative (slightly over-shielded). Above 3 MeV (rare in D&D) pair-production rises — for high-energy work use MicroShield or MCNP.</p>
              <p>· <strong>Validation</strong>: 1 GBq Co-60 unshielded at 1 m → this tool returns ≈ 308 μSv/h, matching the ICRP-107-derived air-kerma constant Γ ≈ 305 nGy·m²·h⁻¹·MBq⁻¹ (Unger-Trubey 1981 = 0.351 mSv·m²·h⁻¹·GBq⁻¹ uses the older exposure-rate basis with X→D conversion; both bracket the true value within ~12%). 1 GBq Cs-137 unshielded at 1 m → ≈ 80 μSv/h vs. Γ ≈ 78 nGy·m²·h⁻¹·MBq⁻¹.</p>
              <p>· Limitations: no skyshine, no sky-/sidescatter, no streaming through penetrations, no laminated shields (single material). For laminated shields, model layer-by-layer with the upstream B as input scattered fraction or use a Monte Carlo code.</p>
            </div>

            {/* Standards */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="p-3 border-b border-border">
                <p className="text-xs font-mono uppercase text-muted-foreground tracking-wider">Standards & references</p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead className="bg-muted/30 text-muted-foreground">
                    <tr>
                      <th className="text-left px-3 py-2">Code</th>
                      <th className="text-left px-3 py-2">Title</th>
                      <th className="text-left px-3 py-2">Relevance</th>
                    </tr>
                  </thead>
                  <tbody>
                    {STANDARDS.map(s => (
                      <tr key={s.code} className="border-t border-border/40">
                        <td className="px-3 py-2 font-mono font-bold text-foreground whitespace-nowrap">{s.code}</td>
                        <td className="px-3 py-2 text-muted-foreground">{s.title}</td>
                        <td className="px-3 py-2 text-muted-foreground">{s.relevance}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* AI panel */}
            <NuclearAIPanel
              calculator="multi-nuclide-shielding"
              inputs={{
                activityUnit: unit,
                distance_m,
                material,
                density_g_per_cm3: density,
                thickness_cm,
                target_uSvh,
                activity: Object.fromEntries(Object.entries(vals).filter(([, v]) => parseFloat(v) > 0)),
              }}
              outputs={{
                unshielded_uSvh: result.totalUnshielded,
                shielded_uSvh: result.totalShielded,
                attenuationFactor: result.overallAtten,
                requiredThickness_cm_for_target: result.requiredThickness_cm,
                posting: verdict?.tag,
                per_nuclide: result.perNuclide.map(r => ({
                  nuclide: r.nuclide,
                  unshielded_uSvh: r.unshielded_uSvh,
                  shielded_uSvh: r.shielded_uSvh,
                  tvl_effective_cm: r.tvl_eff_cm,
                })),
              }}
            />
          </div>
        )}

        {result && !result.anyGamma && (
          <div className="rounded-xl border-2 border-green-400/40 bg-green-400/10 p-5 text-green-400 text-xs flex gap-2">
            <CheckCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">No external γ source term.</p>
              <p className="opacity-80 mt-0.5">All entered nuclides are pure β / EC (H-3, Ni-63, Fe-55, C-14, Tc-99, Ni-59, Pu-241) with no penetrating γ. External shielding is not the controlling concern — surface contamination control, respiratory protection, and Y-90 / Sr-90 bremsstrahlung (if present) are. Switch to the air-sample / contamination tools.</p>
            </div>
          </div>
        )}

        {!result && (
          <div className="rounded-xl border border-border bg-muted/20 p-5 text-xs text-muted-foreground flex gap-2">
            <Activity className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
            <span>Default: 10 GBq Co-60 point source at 1 m behind 5 cm of Pb — a canonical industrial shield-design example.</span>
          </div>
        )}

      </div>
    </>
  );
}
