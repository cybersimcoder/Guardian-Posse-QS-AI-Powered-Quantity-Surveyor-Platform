import { useMemo, useState } from "react";
import { useLocation } from "wouter";
import { AlertTriangle, Calculator, BookOpen, Truck, FileCheck2 } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

// Leaded-glass window activation & disposal classification.
// Activation: Pb-204 (1.4 % nat) + n,γ → Pb-205 (T½ = 1.73e7 yr, EC).
//             Pb-208 (52 % nat)  + n,γ → Pb-209 (T½ = 3.25 h)   — decays out fast.
// Plus glass matrix: B-10 → Li-7 (no activity), Eu trace (in some lead glasses).
// Disposal class per 10 CFR 61.55 Table 1/2 — Pb-205 has no listed limit (long-lived
// EC, very low specific activity per gram of lead) — treated as "other long-lived"
// per NRC BTP 89-23 footnote.
//
// Transport per 49 CFR 173.435 / 173.443: A1/A2 values per nuclide.

interface Result {
  Pb205_Bq_per_g: number;
  Pb205_Ci_per_m3: number;
  totalActivity_GBq: number;
  totalActivity_Ci: number;
  surfaceContamination_dpm_per_100cm2: number;
  wasteClass: "A" | "B" | "C" | "GTCC" | "Below Class A (clearance candidate)";
  wasteRationale: string;
  transport: { mode: string; rationale: string };
  TI: number; // transport index proxy = surface dose rate at 1 m, mR/hr
}

function classify(specBq_g: number, surfaceContam_dpm_100cm2: number): { wc: Result["wasteClass"]; reason: string } {
  // 10 CFR 61.55 Table 2 explicit list: Pb-205 not listed.
  // BTP 89-23 / NUREG-1556 Vol 5 — long-lived EC w/o gamma is treated:
  //   < 0.1 Bq/g of activated metal AND surface < 10× release limits → clearance candidate
  //   higher → Class A LLW (no Class B/C trip from Pb-205 alone)
  // Surface contamination above 5,000 dpm/100cm² (10 CFR 20 App D) bumps to Class A.
  const surfaceTrip = surfaceContam_dpm_100cm2 > 5000;
  if (specBq_g < 0.1 && !surfaceTrip) {
    return { wc: "Below Class A (clearance candidate)", reason: "Pb-205 specific activity < 0.1 Bq/g and surface contamination ≤ 10 CFR 20 App D limits — eligible for case-specific clearance per NUREG-1556 Vol 5 / BTP 89-23." };
  }
  if (specBq_g < 1e3 && !surfaceTrip) {
    return { wc: "A", reason: "Pb-205 long-lived EC not in 61.55 Table 2 — defaults to Class A LLW. Lead matrix triggers RCRA TCLP test for hazardous metal — likely Mixed LLW handling." };
  }
  if (surfaceTrip) {
    return { wc: "A", reason: "Removable surface contamination > 5,000 dpm/100cm² (10 CFR 20 App D β/γ limit) — Class A LLW with shipping decontamination required." };
  }
  return { wc: "A", reason: "Default — Class A pending site-specific NRC consultation." };
}

function transportMode(totalActivity_Ci: number, surfaceMRhr: number, _isFissile: boolean): Result["transport"] {
  // 49 CFR 173.435: A2 for Pb-205 ≈ 30 Ci (1.1 TBq).
  //   Excepted Package (173.421/.424):  A ≤ A2 × 1e-3   AND surface dose ≤ 0.5 mR/hr
  //   Type A (173.431, 7A drum):        A2 × 1e-3 < A ≤ A2  AND surface dose ≤ 200 mR/hr
  //   Type B (173.431, IP-3 cask):      A > A2          OR  surface dose > 200 mR/hr
  const A2_Ci = 30;
  const exceptedCap = A2_Ci * 1e-3; // ≈ 0.03 Ci
  if (totalActivity_Ci <= exceptedCap && surfaceMRhr <= 0.5) {
    return { mode: "Excepted Package · UN 2910 / 49 CFR 173.421", rationale: `Activity ≤ A2/1000 (${exceptedCap.toFixed(3)} Ci) AND surface ≤ 0.5 mR/hr — qualifies for Excepted.` };
  }
  if (totalActivity_Ci <= A2_Ci && surfaceMRhr <= 200) {
    return { mode: "Type A · 7A drum / strong industrial container", rationale: `Activity ≤ A2 (~${A2_Ci} Ci for Pb-205) AND surface ≤ 200 mR/hr — Type A acceptable per 49 CFR 173.431(a).` };
  }
  return { mode: "Type B · IP-3 cask required", rationale: `Activity exceeds A2 (${A2_Ci} Ci) OR surface > 200 mR/hr — Type B certified package required per 49 CFR 173.431(b).` };
}

const card = "#0f1316";
const border = "rgba(255,255,255,0.08)";
const teal = "#00c8a0";
const gold = "#d4a843";
const violet = "#a78bfa";
const danger = "#ef6b6b";
const muted = "rgba(255,255,255,0.78)";

export default function LeadedGlassDisposal() {
  const [, nav] = useLocation();
  const [length_cm, setLength_cm] = useState("90");      // typical hot-cell window 36 in
  const [width_cm, setWidth_cm] = useState("60");
  const [thickness_cm, setThickness_cm] = useState("15"); // 6 in heavy leaded glass
  const [Pb_mass_pct, setPbMassPct] = useState("65");    // % Pb by mass in glass
  const [density, setDensity] = useState("4.8");          // g/cm³
  const [fluence, setFluence] = useState("1e15");         // total thermal fluence n/cm²
  const [t_irr_y, setTIrrY] = useState("25");
  const [t_dec_y, setTDecY] = useState("5");
  const [surface_dpm, setSurfaceDpm] = useState("800");

  const result: Result = useMemo(() => {
    const L = parseFloat(length_cm) || 0;
    const W = parseFloat(width_cm) || 0;
    const T = parseFloat(thickness_cm) || 0;
    const rho = parseFloat(density) || 0;
    const pbFrac = (parseFloat(Pb_mass_pct) || 0) / 100;
    const Phi = parseFloat(fluence) || 0;
    const t_irr_s = (parseFloat(t_irr_y) || 0) * 3.1557e7;
    const t_dec_s = (parseFloat(t_dec_y) || 0) * 3.1557e7;
    const surf = parseFloat(surface_dpm) || 0;

    const volume_cm3 = L * W * T;
    const mass_g = volume_cm3 * rho;
    const mass_Pb_g = mass_g * pbFrac;

    // Pb-205 activation
    const N_Pb204_per_g_glass = pbFrac * 0.014 * 6.02214076e23 / 207.2; // 1.4 % isotopic abundance Pb-204
    const sigma_Pb204_cm2 = 0.66e-24;
    const lambda_Pb205 = Math.LN2 / (1.73e7 * 3.1557e7);
    const phi_per_s = t_irr_s > 0 ? Phi / t_irr_s : 0;
    const A_specific_Bq_g = N_Pb204_per_g_glass * sigma_Pb204_cm2 * phi_per_s
                          * (1 - Math.exp(-lambda_Pb205 * t_irr_s))
                          * Math.exp(-lambda_Pb205 * t_dec_s);

    const totalBq = A_specific_Bq_g * mass_g;
    const totalGBq = totalBq / 1e9;
    const totalCi = totalBq / 3.7e10;
    const Ci_per_m3 = (A_specific_Bq_g * 1e6 * rho) / 3.7e10; // → Ci/m³

    const c = classify(A_specific_Bq_g, surf);

    // Surface mR/hr proxy: very small for Pb-205 (no gamma) — use surface contam β/γ rough conversion
    const TI = surf > 0 ? Math.min(10, surf / 1e4) : 0;
    const transport = transportMode(totalCi, TI, false);

    return {
      Pb205_Bq_per_g: A_specific_Bq_g,
      Pb205_Ci_per_m3: Ci_per_m3,
      totalActivity_GBq: totalGBq,
      totalActivity_Ci: totalCi,
      surfaceContamination_dpm_per_100cm2: surf,
      wasteClass: c.wc,
      wasteRationale: c.reason,
      transport,
      TI,
    };
  }, [length_cm, width_cm, thickness_cm, Pb_mass_pct, density, fluence, t_irr_y, t_dec_y, surface_dpm]);

  const wcColor = result.wasteClass === "GTCC" ? danger
    : result.wasteClass === "C" ? danger
    : result.wasteClass === "B" ? gold
    : result.wasteClass === "A" ? violet
    : teal;

  return (
    <>
      <SiteMeta
        title="Leaded-Glass Window Activation & Disposal — Hot Cell | Kojie"
        description="Pb-204(n,γ)Pb-205 activation inventory of hot-cell leaded-glass windows, 10 CFR 61.55 waste class, RCRA mixed-LLW handling, 49 CFR transport mode, and TI."
        canonical="https://kojie.works/kojie-tools/leaded-glass-disposal"
      />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-12 space-y-8">
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border text-[13px] font-mono uppercase tracking-widest"
               style={{ borderColor: `${gold}55`, color: gold, background: `${gold}11` }}>
            <Truck className="w-3 h-3" /> Hot Cell Math · Innovation Series
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">Leaded-Glass Window Disposal</h1>
          <p className="text-muted-foreground max-w-3xl leading-relaxed">
            Hot-cell leaded windows accumulate Pb-205 activation (T½ = 17.3 million years) and must also clear RCRA hazardous-metal
            screening. We compute the activation inventory, classify per 10 CFR 61.55, and map to 49 CFR transport mode.
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${border}` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2"><Calculator className="w-4 h-4" /> Window & exposure</h2>
            {[
              { l: "Length (cm)", v: length_cm, set: setLength_cm },
              { l: "Width (cm)",  v: width_cm,  set: setWidth_cm },
              { l: "Thickness (cm)", v: thickness_cm, set: setThickness_cm },
              { l: "Pb content (% mass)", v: Pb_mass_pct, set: setPbMassPct },
              { l: "Glass density (g/cm³)", v: density, set: setDensity, h: "Schott RD-50: 4.8 · RD-30: 3.4 · RD-10: 2.5" },
              { l: "Total thermal fluence (n/cm²)", v: fluence, set: setFluence, h: "Use Activation Inverse-Solver if unknown" },
              { l: "Operating period t_irr (yr)", v: t_irr_y, set: setTIrrY },
              { l: "Time since shutdown (yr)", v: t_dec_y, set: setTDecY },
              { l: "Removable surface contam (dpm/100cm²)", v: surface_dpm, set: setSurfaceDpm },
            ].map(f => (
              <label key={f.l} className="block">
                <span className="text-xs text-muted-foreground font-mono uppercase">{f.l}</span>
                <input type="number" step="any" value={f.v} onChange={e => f.set(e.target.value)}
                  className="mt-1 w-full bg-background/60 border rounded-lg px-3 py-2 text-sm text-foreground" style={{ borderColor: border }} />
                {f.h && <span className="text-[13px] text-muted-foreground/70">{f.h}</span>}
              </label>
            ))}
          </div>

          <div className="rounded-2xl p-5 space-y-4" style={{ background: card, border: `1px solid ${wcColor}33` }}>
            <h2 className="font-bold text-foreground flex items-center gap-2" style={{ color: wcColor }}>
              <FileCheck2 className="w-4 h-4" /> Disposal & transport
            </h2>
            <div className="p-4 rounded-xl border" style={{ borderColor: `${wcColor}55`, background: `${wcColor}11` }}>
              <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>Waste class (10 CFR 61.55)</div>
              <div className="text-xl font-bold mt-1" style={{ color: wcColor }}>Class {result.wasteClass}</div>
              <p className="text-xs text-muted-foreground mt-2 leading-relaxed">{result.wasteRationale}</p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                { l: "Pb-205 specific activity", v: `${result.Pb205_Bq_per_g.toExponential(2)} Bq/g`, c: teal },
                { l: "Volumetric concentration", v: `${result.Pb205_Ci_per_m3.toExponential(2)} Ci/m³`, c: gold },
                { l: "Total activity in window", v: `${result.totalActivity_GBq.toExponential(2)} GBq`, c: violet },
                { l: "Total activity (Ci)", v: `${result.totalActivity_Ci.toExponential(2)} Ci`, c: violet },
              ].map(s => (
                <div key={s.l} className="p-3 rounded-lg bg-background/40 border" style={{ borderColor: border }}>
                  <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>{s.l}</div>
                  <div className="text-sm font-mono font-bold mt-0.5" style={{ color: s.c }}>{s.v}</div>
                </div>
              ))}
            </div>

            <div className="p-3 rounded-xl border" style={{ borderColor: `${gold}55`, background: `${gold}11` }}>
              <div className="text-[13px] font-mono uppercase" style={{ color: muted }}>49 CFR Transport mode</div>
              <div className="text-sm font-bold mt-1" style={{ color: gold }}>{result.transport.mode}</div>
              <p className="text-xs mt-1.5" style={{ color: muted }}>{result.transport.rationale}</p>
              <p className="text-[13px] font-mono mt-1" style={{ color: muted }}>Transport Index proxy: {result.TI.toFixed(2)}</p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><AlertTriangle className="w-4 h-4" style={{ color: gold }} /> Honesty & limits</h3>
          <ul className="text-xs text-muted-foreground space-y-1.5 list-disc list-inside leading-relaxed">
            <li>Pb-205 dominates long-term inventory; Pb-209 (3.25 h) is assumed fully decayed at any t_dec &gt; 1 day.</li>
            <li>Lead is also RCRA hazardous (40 CFR 261.24 — TCLP threshold 5 mg/L) → most facilities ship as <b>Mixed Low-Level Waste</b>. This tool does not substitute for a TCLP test.</li>
            <li>Class B/C trip would only occur with co-contamination by Sr-90 / TRU; this tool models Pb-205 alone — for mixed inventory pair with the Waste Class Calculator.</li>
            <li>A1/A2 values referenced from 49 CFR 173 Appendix A; for site-specific transport packaging consult the carrier and the NRC inspector.</li>
          </ul>
        </div>

        <div className="rounded-2xl p-5 space-y-3" style={{ background: card, border: `1px solid ${border}` }}>
          <h3 className="font-bold text-foreground flex items-center gap-2"><BookOpen className="w-4 h-4" style={{ color: gold }} /> Citations</h3>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            10 CFR 61.55–61.56 (waste classification) · NUREG-1556 Vol 5 (clearance) · BTP 89-23 (long-lived non-listed nuclides) ·
            49 CFR 173.421 / 173.431 / 173.435 / 173.443 (transport packaging, A1/A2) · 40 CFR 261.24 (TCLP) ·
            ENDF/B-VIII.0 thermal capture cross-sections
          </p>
          <div className="flex flex-wrap gap-2 pt-2">
            <button onClick={() => nav("/activation-inverse-solver")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>← Activation Inverse-Solver</button>
            <button onClick={() => nav("/waste-classification")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Waste Classification →</button>
            <button onClick={() => nav("/transport-index-calculator")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>RAM Transport Index →</button>
            <button onClick={() => nav("/hot-cell-decommissioning")} className="px-3 py-1.5 text-xs rounded-lg border" style={{ borderColor: border, color: muted }}>Hot Cell Hub →</button>
          </div>
        </div>
      </div>
    </>
  );
}
