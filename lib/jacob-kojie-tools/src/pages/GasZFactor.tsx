import { useState } from "react";
import { FlameKindling, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}gas-z-factor`;

// ── Pseudo-critical properties from gas gravity (Standing, 1977) ──
// Natural gas (dry, hydrocarbon-only):
function pseudoCritical_Standing(sg: number): { Tpc: number; Ppc: number } {
  // Sutton (1985) correlations — more accurate for high gravity gases
  const Tpc = 169.2 + 349.5 * sg - 74.0 * sg * sg;  // °R
  const Ppc = 756.8 - 131.0 * sg - 3.6 * sg * sg;    // psia
  return { Tpc, Ppc };
}

// Wichert & Aziz correction for H₂S and CO₂
function wichertAziz(Tpc: number, Ppc: number, H2S_pct: number, CO2_pct: number): { Tpc_c: number; Ppc_c: number } {
  const A = CO2_pct / 100 + H2S_pct / 100;
  const B = H2S_pct / 100;
  const eps = 120 * (Math.pow(A, 0.9) - Math.pow(A, 1.6)) + 15 * (Math.pow(B, 0.5) - Math.pow(B, 4));
  const Tpc_c = Tpc - eps;
  const Ppc_c = (Ppc * Tpc_c) / (Tpc + B * (1 - B) * eps);
  return { Tpc_c, Ppc_c };
}

// ── Z-factor correlations ──

// 1. Papay (1985) — simple, less accurate at high Ppr
function zPapay(Ppr: number, Tpr: number): number {
  return 1 - (3.52 * Ppr) / Math.pow(10, 0.9813 * Tpr) + (0.274 * Ppr * Ppr) / Math.pow(10, 0.8157 * Tpr);
}

// 2. Hall-Yarborough (1974) — iterative, industry standard
function zHallYarborough(Ppr: number, Tpr: number): number {
  const t = 1 / Tpr;
  const A = -0.06125 * t * Math.exp(-1.2 * (1 - t) * (1 - t));
  const B = 14.76 * t - 9.76 * t * t + 4.58 * t * t * t;
  const C = 90.7 * t - 242.2 * t * t + 42.4 * t * t * t;
  const D = 2.18 + 2.82 * t;

  // Solve F(y) = 0 by Newton-Raphson where y = reduced density
  let y = 0.001;
  for (let i = 0; i < 200; i++) {
    const F = A * Ppr + (y + y * y + y * y * y - y * y * y * y) / Math.pow(1 - y, 3)
              - B * y * y + C * Math.pow(y, D);
    const dF = (1 + 4 * y + 4 * y * y - 4 * y * y * y + y * y * y * y) / Math.pow(1 - y, 4)
               - 2 * B * y + C * D * Math.pow(y, D - 1);
    const delta = F / dF;
    y -= delta;
    if (Math.abs(delta) < 1e-10) break;
  }
  const Z = A * Ppr / y;
  return Z;
}

// 3. Brill & Beggs (1974) — simple explicit
function zBrillBeggs(Ppr: number, Tpr: number): number {
  const A = 1.39 * Math.sqrt(Tpr - 0.92) - 0.36 * Tpr - 0.101;
  const E = 9 * (Tpr - 1);
  const B = (0.62 - 0.23 * Tpr) * Ppr
          + (0.066 / (Tpr - 0.86) - 0.037) * Ppr * Ppr
          + 0.32 * Math.pow(Ppr, 6) / Math.pow(10, E);
  const C = 0.132 - 0.32 * Math.log10(Tpr);
  const D = Math.pow(10, 0.3106 - 0.49 * Tpr + 0.1824 * Tpr * Tpr);
  return A + (1 - A) / Math.exp(B) + C * Math.pow(Ppr, D);
}

// Gas density from Z-factor
function gasDensity_lbft3(P_psia: number, T_R: number, MW: number, Z: number): number {
  // ρ = P × MW / (Z × R × T) — ideal gas law corrected for Z
  // R = 10.7316 psia·ft³/(lb·mol·°R)
  return (P_psia * MW) / (Z * 10.7316 * T_R);
}

// Gas formation volume factor Bg (res bbl/scf)
function Bg_resbbl_scf(P_psia: number, T_R: number, Z: number): number {
  // Bg = (P_sc / T_sc) × (Z × T / P) × (1 day/1 day) in bbl/scf
  // Standard conditions: 14.7 psia, 520°R
  return 0.00504 * Z * T_R / P_psia; // res bbl/scf (common industry formula)
}

interface Result {
  sg: number; MW: number;
  Tpc: number; Ppc: number; Tpc_c: number; Ppc_c: number;
  Tpr: number; Ppr: number;
  Z_HY: number; Z_BB: number; Z_Papay: number;
  Z_best: number;
  density_lbft3: number;
  Bg: number;
  T_F: number; T_R: number; P_psia: number;
  H2S_pct: number; CO2_pct: number;
}

export default function GasZFactor() {
  const [sg,      setSg]    = useState("0.65");  // gas specific gravity (air=1)
  const [T_F,     setTF]    = useState("150");   // °F
  const [P_psia,  setP]     = useState("2000");  // psia
  const [H2S,     setH2S]   = useState("0");     // mol%
  const [CO2,     setCO2]   = useState("0");     // mol%
  const [N2,      setN2]    = useState("0");     // mol% (N2 correction — simple)
  const [method,  setMethod] = useState("hy");   // preferred method
  const [showRef, setShowRef] = useState(false);
  const [result,  setResult] = useState<Result | null>(null);
  const [error,   setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const sg_n    = parseFloat(sg);
    const T_Fn    = parseFloat(T_F);
    const P_n     = parseFloat(P_psia);
    const h2s_n   = parseFloat(H2S) || 0;
    const co2_n   = parseFloat(CO2) || 0;
    const n2_n    = parseFloat(N2)  || 0;

    if (!sg_n || sg_n < 0.55 || sg_n > 1.75) { setError("Gas gravity must be 0.55–1.75 (air=1.0)"); return; }
    if (isNaN(T_Fn))   { setError("Enter reservoir temperature"); return; }
    if (!P_n || P_n <= 0) { setError("Enter a positive pressure"); return; }
    if (h2s_n + co2_n + n2_n > 60) { setError("Non-hydrocarbon content >60% — outside correlation range"); return; }

    const T_R = T_Fn + 459.67;
    const MW  = sg_n * 28.966; // molecular weight (air MW = 28.966)

    // Pseudo-critical from Sutton/Standing
    const { Tpc, Ppc } = pseudoCritical_Standing(sg_n);

    // Wichert-Aziz correction for acid gas
    const { Tpc_c, Ppc_c } = (h2s_n > 0 || co2_n > 0)
      ? wichertAziz(Tpc, Ppc, h2s_n, co2_n)
      : { Tpc_c: Tpc, Ppc_c: Ppc };

    const Tpr = T_R / Tpc_c;
    const Ppr = P_n / Ppc_c;

    if (Tpr < 1.05 || Tpr > 3.0) { setError(`Tpr = ${Tpr.toFixed(2)} — outside correlation range (1.05–3.0). Tpc = ${Tpc_c.toFixed(0)}°R`); return; }
    if (Ppr < 0.2  || Ppr > 15)  { setError(`Ppr = ${Ppr.toFixed(2)} — outside correlation range (0.2–15). Ppc = ${Ppc_c.toFixed(0)} psia`); return; }

    const Z_HY     = Math.max(0.05, zHallYarborough(Ppr, Tpr));
    const Z_BB     = Math.max(0.05, zBrillBeggs(Ppr, Tpr));
    const Z_Papay  = Math.max(0.05, zPapay(Ppr, Tpr));

    const Z_best = method === "hy" ? Z_HY : method === "bb" ? Z_BB : Z_Papay;

    const density    = gasDensity_lbft3(P_n, T_R, MW, Z_best);
    const Bg         = Bg_resbbl_scf(P_n, T_R, Z_best);

    setResult({
      sg: sg_n, MW,
      Tpc, Ppc, Tpc_c, Ppc_c,
      Tpr, Ppr,
      Z_HY, Z_BB, Z_Papay, Z_best,
      density_lbft3: density,
      Bg,
      T_F: T_Fn, T_R, P_psia: P_n,
      H2S_pct: h2s_n, CO2_pct: co2_n,
    });
  }

  return (
    <>
      <SiteMeta
        title="Gas Compressibility Z-Factor Calculator — Hall-Yarborough, Brill & Beggs"
        description="Natural gas Z-factor (compressibility factor) using Hall-Yarborough and Brill & Beggs correlations. Pseudo-critical properties from gas gravity, Wichert-Aziz H₂S/CO₂ correction, gas density, and Bg."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>OIL &amp; GAS</span><span className="opacity-40">/</span><span>GAS ENGINEERING</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <FlameKindling className="text-amber-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Gas Compressibility Z-Factor</h1>
            <p className="text-muted-foreground mt-1">
              Z = PV/nRT correction factor for real gas behavior. Hall-Yarborough and Brill &amp; Beggs correlations, Wichert-Aziz H₂S/CO₂ correction, gas density, and formation volume factor Bg.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-5">
          <div className="grid grid-cols-3 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Gas Gravity (γg, air=1)</label>
              <input type="number" min="0.55" max="1.75" step="0.01" value={sg} onChange={e => setSg(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Dry gas: 0.55–0.75; wet gas: 0.75–1.0</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Temperature (°F)</label>
              <input type="number" step="1" value={T_F} onChange={e => setTF(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Pressure (psia)</label>
              <input type="number" min="0" step="50" value={P_psia} onChange={e => setP(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>

          <div>
            <p className="text-xs text-muted-foreground mb-2 uppercase tracking-widest">Non-Hydrocarbon Content (mol%)</p>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">H₂S (%)</label>
                <input type="number" min="0" max="80" step="0.1" value={H2S} onChange={e => setH2S(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">CO₂ (%)</label>
                <input type="number" min="0" max="80" step="0.1" value={CO2} onChange={e => setCO2(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">N₂ (%)</label>
                <input type="number" min="0" max="20" step="0.1" value={N2} onChange={e => setN2(e.target.value)}
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              </div>
            </div>
            {(parseFloat(H2S) > 0 || parseFloat(CO2) > 0) && (
              <p className="text-xs text-amber-400 mt-1">Wichert-Aziz correction will be applied for acid gas.</p>
            )}
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-2 uppercase tracking-widest">Primary Correlation</label>
            <div className="flex gap-2">
              {([["hy","Hall-Yarborough (1974)"],["bb","Brill & Beggs (1974)"],["papay","Papay (simple)"]] as const).map(([v,l]) => (
                <button key={v} onClick={() => setMethod(v)}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    method === v ? "border-primary text-primary bg-primary/10" : "border-border text-muted-foreground hover:border-muted-foreground"
                  }`}>
                  {l}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}

          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors">
            Calculate Z-Factor →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* Z-Factor comparison */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-4">
                Z-Factor at {result.T_F}°F · {result.P_psia} psia · γg={result.sg}
              </p>
              <div className="grid grid-cols-3 gap-3 mb-4">
                {[
                  { label: "Hall-Yarborough", Z: result.Z_HY, active: method === "hy" },
                  { label: "Brill & Beggs",   Z: result.Z_BB, active: method === "bb" },
                  { label: "Papay",           Z: result.Z_Papay, active: method === "papay" },
                ].map(({ label, Z, active }) => (
                  <div key={label} className={`rounded-lg p-4 text-center ${active ? "border border-primary bg-primary/10" : "bg-black/20"}`}>
                    <p className="text-xs text-muted-foreground mb-1">{label}</p>
                    <p className={`text-2xl font-mono font-bold ${active ? "text-primary" : "text-foreground"}`}>{Z.toFixed(4)}</p>
                    {active && <p className="text-xs text-primary">selected</p>}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-black/20 rounded-lg p-3 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Gas Density</p>
                  <p className="font-mono font-bold text-foreground">{result.density_lbft3.toFixed(4)} lb/ft³</p>
                  <p className="text-xs text-muted-foreground">{(result.density_lbft3 * 16.0185).toFixed(2)} kg/m³</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Formation Volume Factor Bg</p>
                  <p className="font-mono font-bold text-foreground">{result.Bg.toFixed(6)}</p>
                  <p className="text-xs text-muted-foreground">res bbl/scf</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Molecular Weight</p>
                  <p className="font-mono font-bold text-foreground">{result.MW.toFixed(2)} g/mol</p>
                  <p className="text-xs text-muted-foreground">γg × 28.966</p>
                </div>
              </div>
            </div>

            {/* Pseudo-critical properties */}
            <div className="rounded-xl border border-border bg-card p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">
                Pseudo-Critical Properties (Sutton 1985)
              </p>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground">Tpc (uncorrected)</p>
                  <p className="font-mono font-bold text-foreground">{result.Tpc.toFixed(1)} °R</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Ppc (uncorrected)</p>
                  <p className="font-mono font-bold text-foreground">{result.Ppc.toFixed(1)} psia</p>
                </div>
                {(result.H2S_pct > 0 || result.CO2_pct > 0) && (
                  <>
                    <div>
                      <p className="text-xs text-muted-foreground">Tpc' (Wichert-Aziz)</p>
                      <p className="font-mono font-bold text-primary">{result.Tpc_c.toFixed(1)} °R</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Ppc' (Wichert-Aziz)</p>
                      <p className="font-mono font-bold text-primary">{result.Ppc_c.toFixed(1)} psia</p>
                    </div>
                  </>
                )}
                <div>
                  <p className="text-xs text-muted-foreground">Tpr (reduced temp)</p>
                  <p className="font-mono font-bold text-foreground">{result.Tpr.toFixed(4)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Ppr (reduced pressure)</p>
                  <p className="font-mono font-bold text-foreground">{result.Ppr.toFixed(4)}</p>
                </div>
              </div>
            </div>

            <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3">
              <Info size={12} className="shrink-0 mt-0.5"/>
              Hall-Yarborough is generally the most accurate for 1.05 &lt; Tpr &lt; 3.0 and Ppr &lt; 15 (±1-2%). Wichert-Aziz correction is applied when H₂S or CO₂ are present. N₂ corrections are not included — for high-N₂ streams, use compositional analysis with Kay's mixing rules.
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          Equations and correlations reference
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">Real gas law:</strong> PV = ZnRT. Z = 1 for ideal gas. Z &lt; 1 at moderate pressures (molecular attraction); Z &gt; 1 at high pressures (repulsion dominates).</p>
            <p><strong className="text-foreground">Pseudo-critical (Sutton 1985):</strong> Tpc = 169.2 + 349.5γg − 74γg²  °R; Ppc = 756.8 − 131γg − 3.6γg² psia. Better than Standing for high-gravity (wet) gases.</p>
            <p><strong className="text-foreground">Wichert-Aziz:</strong> ε = 120(A^0.9 − A^1.6) + 15(B^0.5 − B^4); Tpc' = Tpc − ε; Ppc' = Ppc×Tpc'/(Tpc + B(1−B)ε). A = y_H2S + y_CO2, B = y_H2S.</p>
            <p><strong className="text-foreground">Hall-Yarborough (1974):</strong> Implicit equation in reduced density y solved by Newton-Raphson. Most accurate for industry use, ±1-2% vs NIST REFPROP.</p>
            <p><strong className="text-foreground">Gas density:</strong> ρ = P × MW / (Z × R × T) where R = 10.7316 psia·ft³/(lb·mol·°R).</p>
            <p><strong className="text-foreground">Bg:</strong> Formation volume factor = 0.00504 × Z × T(°R) / P(psia) in res bbl/scf at 14.7 psia, 60°F standard conditions.</p>
          </div>
        )}
      </div>
    </>
  );
}
