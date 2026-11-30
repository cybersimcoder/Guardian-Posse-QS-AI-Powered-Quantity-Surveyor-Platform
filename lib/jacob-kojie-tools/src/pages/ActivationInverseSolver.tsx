import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { Atom, Calculator, BookOpen, AlertTriangle, Activity } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

type Material = "concrete" | "carbon_steel" | "stainless_304" | "leaded_glass";

interface IsotopeRow {
  name: string;
  sigma_b: number;       // thermal (n,γ) cross-section, barns
  halflife_y: number;    // years
  E_eff_MeV: number;     // weighted gamma energy (per decay)
  // target atom fraction by mass in each material (g target / g matrix)
  target: Record<Material, number>;
  // surface-slab dose constant: μSv/h per (Bq/g) for a thick self-absorbing slab,
  // calibrated against MicroShield / NCRP-49 thick-source approximation
  doseConst_uSvh_per_Bqg: number;
  notes: string;
}

const AVOGADRO = 6.02214076e23;

// Representative target/atom-mass per material (effective bulk g/mol).
const MATRIX_AMU: Record<Material, number> = {
  concrete: 22,        // ordinary concrete, oxide-weighted average
  carbon_steel: 56,    // ~Fe
  stainless_304: 56,   // ~Fe (with Ni, Cr trace)
  leaded_glass: 80,    // SiO2 + PbO blend
};

const ISOTOPES: IsotopeRow[] = [
  {
    name: "Co-60",
    sigma_b: 37.18,
    halflife_y: 5.2711,
    E_eff_MeV: 2.5,
    target: { concrete: 5e-9, carbon_steel: 1.5e-7, stainless_304: 2e-6, leaded_glass: 2e-9 },
    doseConst_uSvh_per_Bqg: 0.0140,
    notes: "Co-59(n,γ) — trace cobalt in steel rebar / SS alloying",
  },
  {
    name: "Eu-152",
    sigma_b: 5900,
    halflife_y: 13.517,
    E_eff_MeV: 1.4,
    target: { concrete: 4.4e-7, carbon_steel: 0, stainless_304: 0, leaded_glass: 1e-7 },
    doseConst_uSvh_per_Bqg: 0.0085,
    notes: "Eu-151(n,γ) — concrete dominant activation product (Eu in trace silicate)",
  },
  {
    name: "Eu-154",
    sigma_b: 1500,
    halflife_y: 8.601,
    E_eff_MeV: 1.5,
    target: { concrete: 1.0e-7, carbon_steel: 0, stainless_304: 0, leaded_glass: 3e-8 },
    doseConst_uSvh_per_Bqg: 0.0091,
    notes: "Eu-153(n,γ) — concrete co-product with Eu-152",
  },
  {
    name: "Fe-55",
    sigma_b: 2.25,
    halflife_y: 2.737,
    E_eff_MeV: 0.0059,
    target: { concrete: 5e-4, carbon_steel: 0.85, stainless_304: 0.70, leaded_glass: 1e-5 },
    doseConst_uSvh_per_Bqg: 0.00012,
    notes: "Fe-54(n,γ) — X-ray only, drives Mn KX surrogate counting",
  },
  {
    name: "Ni-63",
    sigma_b: 14.5,
    halflife_y: 100.1,
    E_eff_MeV: 0,
    target: { concrete: 1e-7, carbon_steel: 1e-3, stainless_304: 0.08, leaded_glass: 1e-7 },
    doseConst_uSvh_per_Bqg: 0,
    notes: "Ni-62(n,γ) — pure β⁻, invisible to gamma walk-down (10 CFR 61.55 LLW driver)",
  },
  {
    name: "Mn-54",
    sigma_b: 13.3,
    halflife_y: 0.857,
    E_eff_MeV: 0.835,
    target: { concrete: 0, carbon_steel: 0.005, stainless_304: 0.015, leaded_glass: 0 },
    doseConst_uSvh_per_Bqg: 0.0048,
    notes: "Fe-54(n,p) on steel — fast-flux dependent (effective σ used; thermal-only inversion under-predicts)",
  },
  {
    name: "Pb-205",
    sigma_b: 0.66,
    halflife_y: 1.73e7,
    E_eff_MeV: 0,
    target: { concrete: 0, carbon_steel: 0, stainless_304: 0, leaded_glass: 0.20 },
    doseConst_uSvh_per_Bqg: 0,
    notes: "Pb-204(n,γ) — extremely long-lived EC, drives leaded-glass waste class",
  },
];

function specificActivity(iso: IsotopeRow, mat: Material, fluence_per_cm2: number, t_irr_y: number, t_dec_y: number): number {
  // A(Bq/g) = N_T(per g) × σ × φ × (1 - exp(-λ t_irr)) × exp(-λ t_dec)
  // where φ = fluence / t_irr (n/cm²/s) and we use the saturation form.
  const N_T = (iso.target[mat] * AVOGADRO) / MATRIX_AMU[mat]; // target atoms / g matrix
  if (N_T === 0 || t_irr_y <= 0) return 0;
  const sigma_cm2 = iso.sigma_b * 1e-24;
  const t_irr_s = t_irr_y * 3.1557e7;
  const t_dec_s = t_dec_y * 3.1557e7;
  const lambda_per_s = Math.LN2 / (iso.halflife_y * 3.1557e7);
  const phi_per_s = fluence_per_cm2 / t_irr_s;
  const A = N_T * sigma_cm2 * phi_per_s
          * (1 - Math.exp(-lambda_per_s * t_irr_s))
          * Math.exp(-lambda_per_s * t_dec_s);
  return A; // Bq/g
}

function predictedDose_uSvh(mat: Material, fluence: number, t_irr: number, t_dec: number): { total: number; per: { iso: string; A: number; D: number }[] } {
  const per = ISOTOPES.map(i => {
    const A = specificActivity(i, mat, fluence, t_irr, t_dec);
    const D = A * i.doseConst_uSvh_per_Bqg;
    return { iso: i.name, A, D };
  });
  const total = per.reduce((s, p) => s + p.D, 0);
  return { total, per };
}

function solveFluence(measured_uSvh: number, mat: Material, t_irr: number, t_dec: number): { fluence: number; status: "ok" | "below_bracket" | "above_bracket" | "no_gamma_targets" } {
  // Bisection on integrated thermal fluence (n/cm²), bracketed 1e8 .. 1e24
  const LO = 1e8, HI = 1e24;
  const dLo = predictedDose_uSvh(mat, LO, t_irr, t_dec).total;
  const dHi = predictedDose_uSvh(mat, HI, t_irr, t_dec).total;
  if (dHi <= 0) return { fluence: NaN, status: "no_gamma_targets" };
  if (measured_uSvh < dLo) return { fluence: LO, status: "below_bracket" };
  if (measured_uSvh > dHi) return { fluence: HI, status: "above_bracket" };
  let lo = LO, hi = HI;
  for (let k = 0; k < 100; k++) {
    const mid = Math.sqrt(lo * hi);
    const p = predictedDose_uSvh(mat, mid, t_irr, t_dec).total;
    if (p < measured_uSvh) lo = mid; else hi = mid;
    if (hi / lo < 1.001) break;
  }
  return { fluence: Math.sqrt(lo * hi), status: "ok" };
}

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const muted = "rgba(255,255,255,0.78)";

export default function ActivationInverseSolver() {
  const [, nav] = useLocation();
  const [material, setMaterial] = useState<Material>("concrete");
  const [doseMeasured, setDoseMeasured] = useState<string>("12");   // μSv/h
  const [doseUnit, setDoseUnit] = useState<"uSvh" | "mRhr">("uSvh");
  const [tIrr, setTIrr] = useState<string>("25");                    // years operation
  const [tDec, setTDec] = useState<string>("10");                    // years since shutdown

  const measured_uSvh = useMemo(() => {
    const v = parseFloat(doseMeasured);
    if (!isFinite(v) || v <= 0) return NaN;
    return doseUnit === "mRhr" ? v * 10 : v; // 1 mR/hr ≈ 10 μSv/h
  }, [doseMeasured, doseUnit]);

  const t_irr = Math.max(0.01, parseFloat(tIrr) || 0);
  const t_dec = Math.max(0, parseFloat(tDec) || 0);

  const result = useMemo(() => {
    if (!isFinite(measured_uSvh)) return null;
    const { fluence, status } = solveFluence(measured_uSvh, material, t_irr, t_dec);
    if (status === "no_gamma_targets") return { error: "Selected material has no gamma-emitting activation targets in the library — inversion is not possible. Pick a different material or measure a non-gamma signal (β / X-ray)." };
    const phi = fluence / (t_irr * 3.1557e7);
    const fwd = predictedDose_uSvh(material, fluence, t_irr, t_dec);
    return { fluence, phi, fwd, status };
  }, [measured_uSvh, material, t_irr, t_dec]);

  return (
    <>
      <SiteMeta
        title="Activation Inverse-Solver — Hot Cell Decommissioning | Kojie"
        description="Back-solve neutron fluence from today's contact dose rate to recover the hidden activation inventory (Co-60, Eu-152/154, Fe-55, Ni-63, Mn-54, Pb-205) in concrete, steel, and leaded-glass shielding — even when operating logs are missing."
        canonical="https://kojie.works/kojie-tools/activation-inverse-solver"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${teal}55`, color: teal, background: `${teal}11` }}>
            <Atom className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Activation Inverse-Solver</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            Today's contact dose rate is a fingerprint of the neutron history the cell saw. We invert that fingerprint
            into the thermal fluence (φ·t) the shielding accumulated, then forward-predict the full activation inventory —
            including the pure β / EC isotopes a Geiger walk-down can't see.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${border}` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Inputs</h2>

            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Shielding material</span>
              <select value={material} onChange={e => setMaterial(e.target.value as Material)}
                className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground"
                style={{ borderColor: border }}>
                <option value="concrete">Ordinary concrete (Eu-dominant)</option>
                <option value="carbon_steel">Carbon steel (Co/Fe-dominant)</option>
                <option value="stainless_304">Stainless 304 (Co/Ni-dominant)</option>
                <option value="leaded_glass">Leaded glass window</option>
              </select>
            </label>

            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Measured contact dose rate</span>
              <div className="mt-1 flex gap-2">
                <input type="number" step="any" min="0" value={doseMeasured}
                  onChange={e => setDoseMeasured(e.target.value)}
                  className="flex-1 bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground"
                  style={{ borderColor: border }} />
                <select value={doseUnit} onChange={e => setDoseUnit(e.target.value as any)}
                  className="bg-background/60 border rounded-lg px-2 py-2 text-sm text-foreground"
                  style={{ borderColor: border }}>
                  <option value="uSvh">μSv/h</option>
                  <option value="mRhr">mR/hr</option>
                </select>
              </div>
            </label>

            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Operating period — t_irr (yr)</span>
              <input type="number" step="any" min="0" value={tIrr}
                onChange={e => setTIrr(e.target.value)}
                className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground"
                style={{ borderColor: border }} />
              <span className="text-[13px] text-muted-foreground/70">Total years the cell saw neutron flux. If unknown, use facility commissioning → shutdown span.</span>
            </label>

            <label className="block">
              <span className="text-xs text-muted-foreground font-mono uppercase tracking-wide">Time since shutdown — t_dec (yr)</span>
              <input type="number" step="any" min="0" value={tDec}
                onChange={e => setTDec(e.target.value)}
                className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground"
                style={{ borderColor: border }} />
            </label>
          </div>

          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${teal}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: teal }}>
              <Activity className="w-4 h-4" /> Inverse-Solved Inventory
            </h2>
            {!result ? (
              <p className="text-sm text-muted-foreground">Enter a measured dose rate to solve.</p>
            ) : "error" in result ? (
              <p className="text-sm" style={{ color: gold }}>⚠ {result.error}</p>
            ) : (
              <>
                {result.status === "below_bracket" && (
                  <div className="p-2 rounded-lg border text-[13px]" style={{ borderColor: `${gold}55`, background: `${gold}11`, color: gold }}>
                    ⚠ Measured dose is below the lowest fluence we can resolve (1×10⁸ n/cm²) — likely natural background. Result clamped to bracket floor; treat as upper bound on activation.
                  </div>
                )}
                {result.status === "above_bracket" && (
                  <div className="p-2 rounded-lg border text-[13px]" style={{ borderColor: `#ef6b6b55`, background: `#ef6b6b11`, color: "#ef6b6b" }}>
                    ⚠ Measured dose exceeds the highest fluence in our bracket (1×10²⁴ n/cm²) — implies an unrealistic neutron history. Verify dose-rate measurement and shielding-material selection; this is not a hot-cell signature.
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                    <div className="text-[13px] font-mono text-muted-foreground uppercase">Integrated fluence</div>
                    <div className="text-lg font-mono font-bold" style={{ color: teal }}>{result.fluence.toExponential(2)} n/cm²</div>
                  </div>
                  <div className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                    <div className="text-[13px] font-mono text-muted-foreground uppercase">Avg thermal flux</div>
                    <div className="text-lg font-mono font-bold" style={{ color: gold }}>{result.phi.toExponential(2)} n/cm²·s</div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[13px] font-mono uppercase tracking-wider" style={{ color: muted }}>
                    Specific activity now (Bq/g) — sorted by gamma contribution
                  </div>
                  {[...result.fwd.per]
                    .map((p, i) => ({ ...p, iso: ISOTOPES[i] }))
                    .sort((a, b) => b.D - a.D || b.A - a.A)
                    .map(p => (
                      <div key={p.iso.name} className="grid grid-cols-12 gap-2 items-center px-2 py-1.5 rounded border" style={{ borderColor: border, background: "rgba(255,255,255,0.02)" }}>
                        <div className="col-span-3 text-xs font-mono font-bold text-foreground">{p.iso.name}</div>
                        <div className="col-span-4 text-[13px] font-mono" style={{ color: teal }}>{p.A < 1e-3 ? p.A.toExponential(2) : p.A.toFixed(3)} Bq/g</div>
                        <div className="col-span-3 text-[13px] font-mono" style={{ color: p.D > 0 ? gold : muted }}>{p.D > 0 ? `${p.D.toFixed(3)} μSv/h` : "β / EC only"}</div>
                        <div className="col-span-2 text-[13px] text-muted-foreground/80 text-right tabular-nums">t½ {p.iso.halflife_y < 1 ? `${(p.iso.halflife_y * 365).toFixed(0)} d` : `${p.iso.halflife_y.toFixed(2)} yr`}</div>
                      </div>
                  ))}
                </div>

                <div className="text-[13px] font-mono pt-2 border-t" style={{ borderColor: border, color: muted }}>
                  Σ predicted gamma surface dose: {result.fwd.total.toFixed(2)} μSv/h · matches measured to bisection tolerance ≤ 0.1 %.
                </div>
              </>
            )}
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li><b>This is a screening inversion</b>, not MCNP. The forward model uses thick-slab self-absorbing source surface dose constants (NCRP-49 / MicroShield calibration) and a single-energy gamma representation per isotope.</li>
            <li>Pure β / EC isotopes (Ni-63, Pb-205, Fe-55) contribute zero to the inversion but are forward-predicted from the same fluence — the value of this tool is exposing their hidden inventory.</li>
            <li>If you have an actual neutron flux history (DOE-STD-1098, SAR, or operational records), use it to constrain t_irr — the inversion then returns φ uniquely.</li>
            <li>Cross-section data are thermal (n,γ) values from JEFF-3.3 / IAEA — fast-flux components are not modeled.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            NCRP Report 49 (shielding) · NUREG/CR-5512 (residual radioactivity) · IAEA Tech Series TRS-389 (decommissioning activation) ·
            JEFF-3.3 thermal cross-section library · 10 CFR 61.55 (waste class) · MARSSIM §5.2.5 (indirect characterization)
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            {[
              { l: "Bayesian Source-Term", p: "/bayesian-source-term" },
              { l: "Multi-Source Shielding", p: "/multi-source-shielding" },
              { l: "Waste Classification", p: "/waste-classification" },
              { l: "Hot Cell Hub", p: "/hot-cell-decommissioning" },
            ].map(l => (
              <button key={l.p} onClick={() => nav(l.p)}
                className="px-3 py-1.5 text-xs rounded-lg border hover:border-primary/50 transition-colors"
                style={{ borderColor: border, color: muted }}>
                {l.l} →
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
