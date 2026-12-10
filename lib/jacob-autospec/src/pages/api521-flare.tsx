/**
 * API 520/521 — Flare Load, Fire Relief & Emergency Depressuring
 *
 * Covers the API 521 calculations that complement (but do not duplicate) the
 * existing PSV orifice-sizing tool (api520 / psv-sizing.tsx).
 *
 * Tab A — Fire Case Relief Load (API 521 §5.15)
 *   Wetted surface area → heat input Q → vapor generation rate W
 *   Uses prompt-drainage and poor-drainage exposure factors per Table 1.
 *
 * Tab B — Flare Header Mach Sizing (API 521 §5.4)
 *   Total relief rate → pipe I.D. selection → Mach number and momentum check.
 *   API 521 limits: Ma ≤ 0.5 (header inlet segments), ρv² ≤ 22,000 lb/(ft·s²).
 *
 * Tab C — Emergency Depressuring (API 521 §5.16)
 *   Vessel inventory → required blowdown orifice area for 15-min criterion
 *   (depressure to ≤ 50% MAWP or 100 psig, whichever is lower).
 *
 * Regulatory basis:
 *   • API 521 7th ed. (2020) — Pressure-relieving and depressuring systems
 *   • API 520 Part I 10th ed. (2020) — Sizing for PRDs
 *   • ASME BPVC Section VIII — Boiler and Pressure Vessel Code
 *   • OSHA 29 CFR 1910.119 — PSM (flare as safety device)
 *   • 10 CFR 50 / NUREG-0800 §9.5.1 — Fire protection / process safety at NPPs
 */

import { useState, useMemo } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Flame, Wind, Gauge } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ─── API 520 Standard Orifice Designations ────────────────────────────────────
const API_ORIFICES = [
  { letter: "D", area: 0.110 }, { letter: "E",  area: 0.196 },
  { letter: "F", area: 0.307 }, { letter: "G",  area: 0.503 },
  { letter: "H", area: 0.785 }, { letter: "J",  area: 1.287 },
  { letter: "K", area: 1.838 }, { letter: "L",  area: 2.853 },
  { letter: "M", area: 3.600 }, { letter: "N",  area: 4.340 },
  { letter: "P", area: 6.380 }, { letter: "Q",  area: 11.05 },
  { letter: "R", area: 16.00 }, { letter: "T",  area: 26.00 },
];

// Standard pipe nominal sizes: [NPS, I.D. in inches (Schedule 40/Std wall)]
const PIPE_SIZES = [
  { nps: "2\"",   id: 2.067 },  { nps: "3\"",   id: 3.068 },
  { nps: "4\"",   id: 4.026 },  { nps: "6\"",   id: 6.065 },
  { nps: "8\"",   id: 7.981 },  { nps: "10\"",  id: 10.020 },
  { nps: "12\"",  id: 11.938 }, { nps: "14\"",  id: 13.125 },
  { nps: "16\"",  id: 15.000 }, { nps: "18\"",  id: 16.876 },
  { nps: "20\"",  id: 18.814 }, { nps: "24\"",  id: 22.624 },
];

// ─── Gas constant ─────────────────────────────────────────────────────────────
const R_u = 1545;   // ft·lbf / (lb-mol · °R)  universal gas constant
const R_psia = 10.73; // psia·ft³ / (lb-mol · °R)
const gc = 32.174;  // lbm·ft / (lbf · s²)

// ─── API 520 Eq. 3 — Gas sizing helper (shared with depressuring) ─────────────
// C = 520 √(k (2/(k+1))^((k+1)/(k-1)))
function apiC(k: number): number {
  return 520 * Math.sqrt(k * Math.pow(2 / (k + 1), (k + 1) / (k - 1)));
}

// ─── Fire Insulation Factors (API 521 Table 1) ────────────────────────────────
const F_FACTORS = [
  { label: "Uninsulated",                                     F: 1.00 },
  { label: "Insulated — 1 in mineral wool or equiv.",         F: 0.30 },
  { label: "Insulated — 2 in mineral wool or equiv.",         F: 0.15 },
  { label: "Insulated — 3 in mineral wool or equiv.",         F: 0.10 },
  { label: "Water-sprinkled vessel (design credit)",          F: 0.15 },
  { label: "Underground / buried vessel",                     F: 0.00 },
];

// API 521 §5.15.1.2 Fire exposure heat input
// Prompt drainage + adequate firefighting: Q = 21,000 × F × Aw^0.82
// No drainage / no firefighting:           Q = 34,500 × F × Aw^0.82
function fireHeatInput(Aw: number, F: number, adequate: boolean): number {
  const C = adequate ? 21000 : 34500;
  return C * F * Math.pow(Aw, 0.82); // BTU/hr
}

// API 521 §5.15.1.1 — Wetted surface area for a vertical vessel (conservative: full cylinder)
// For horizontal vessels, wetted area ≈ half the shell + lower head only (below max liquid level)
function wettedAreaVertical(dFt: number, hFt: number): number {
  // Full cylinder circumferential area + one hemispherical bottom head
  const shell = Math.PI * dFt * hFt;
  const head  = Math.PI * dFt * dFt / 4; // one flat head approx
  return shell + head; // ft²
}

function wettedAreaHorizontal(dFt: number, lFt: number): number {
  // Half shell + two half-ellipsoidal heads (simplified: πD²/4 total)
  const shell = Math.PI * dFt * (lFt / 2);   // lower half of shell
  const heads = Math.PI * dFt * dFt / 4;
  return shell + heads; // ft²
}

// ─── Flare Header Mach number ─────────────────────────────────────────────────
function machNumber(W_lbhr: number, idIn: number, P_psia: number, T_degR: number, M_w: number, k: number, Z: number): {
  rho: number; v: number; vs: number; Ma: number; rhoV2: number;
} {
  const A_ft2 = Math.PI / 4 * Math.pow(idIn / 12, 2);
  // Density from ideal gas (with Z): ρ = P_psia × 144 × M_w / (Z × R_u × T)
  const rho = (P_psia * 144 * M_w) / (Z * R_u * T_degR);   // lb/ft³
  const W_lbs = W_lbhr / 3600;                               // lb/s
  const v = W_lbs / (rho * A_ft2);                          // ft/s
  const vs = Math.sqrt(k * R_u * gc * T_degR / M_w);        // ft/s
  const Ma = v / vs;
  const rhoV2 = rho * v * v;                                 // lb/(ft·s²)
  return { rho, v, vs, Ma, rhoV2 };
}

// ─── Emergency Depressuring Orifice Area ─────────────────────────────────────
// Simplified API 521 §5.16 — assumes isothermal, average conditions
// A (in²) = mass_to_remove / (C × Kd × P_avg × t_s × √(M/(Z×T)))
function depressuringArea(
  V_ft3: number, MAWP_psia: number,
  M_w: number, T_degR: number, Z: number, k: number, Kd: number,
): {
  m_initial: number; m_final: number; m_remove: number;
  P_final: number; P_avg: number; t_s: number;
  A_in2: number; orifice: { letter: string; area: number } | null;
} {
  // Final pressure: lower of 50% MAWP or 100 psig + 14.696
  const P1_psia = MAWP_psia;
  const P_final_gauge = Math.min(MAWP_psia * 0.50 - 14.696, 100); // psig
  const P_final = Math.max(P_final_gauge + 14.696, 14.696);        // psia (min atmospheric)

  // Mass using ideal gas PV=nZRT → m = PV M_w / (Z R_psia T)
  const m_initial = (P1_psia * V_ft3 * M_w) / (Z * R_psia * T_degR);
  const m_final   = (P_final  * V_ft3 * M_w) / (Z * R_psia * T_degR);
  const m_remove  = m_initial - m_final;

  const t_s = 15 * 60; // 15 minutes in seconds
  const P_avg = (P1_psia + P_final) / 2;
  const C = apiC(k);
  // A (in²): rearrange W = C × Kd × P1 × A × √(M/(Z×T)) [lb/hr]
  // → A = W / (C × Kd × P_avg × √(M/(Z×T)))
  // W_avg = m_remove / t_s [lb/s] → W_avg_hr = W_avg × 3600
  const W_avg_hr = (m_remove / t_s) * 3600;
  const A_in2 = W_avg_hr / (C * Kd * P_avg * Math.sqrt(M_w / (Z * T_degR)));

  const orifice = (() => {
    for (const o of API_ORIFICES) if (o.area >= A_in2) return o;
    return null;
  })();

  return { m_initial, m_final, m_remove, P_final, P_avg, t_s, A_in2, orifice };
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function fmt2(n: number): string { return isNaN(n) || !isFinite(n) ? "—" : n.toFixed(2); }
function fmtE(n: number): string { return isNaN(n) || !isFinite(n) ? "—" : n.toExponential(3); }
function fmtN(n: number, d = 0): string { return isNaN(n) || !isFinite(n) ? "—" : n.toLocaleString(undefined, { maximumFractionDigits: d }); }

const ResultRow = ({ label, value, unit, warn }: { label: string; value: string; unit?: string; warn?: boolean }) => (
  <div className={`flex justify-between items-center py-1.5 border-b border-border last:border-0 ${warn ? "text-yellow-400" : ""}`}>
    <span className="text-sm text-muted-foreground">{label}</span>
    <span className="text-sm font-mono font-bold text-foreground">{value}{unit ? <span className="text-muted-foreground font-normal ml-1 text-xs">{unit}</span> : null}</span>
  </div>
);

type Tab = "fire" | "flare" | "depress";

// ─── Component ────────────────────────────────────────────────────────────────

export default function Api521Flare() {
  const [tab, setTab] = useState<Tab>("fire");

  // ── Tab A: Fire Case ───────────────────────────────────────────────────────
  const [fireVesselType, setFireVesselType] = useState("vertical");
  const [fireDiam, setFireDiam] = useState("");
  const [fireH, setFireH] = useState("");
  const [fireAwCustom, setFireAwCustom] = useState("");
  const [fireUseCustom, setFireUseCustom] = useState(false);
  const [fireFidx, setFireFidx] = useState("0");        // F_FACTORS index
  const [fireAdequate, setFireAdequate] = useState(true);
  const [fireLambda, setFireLambda] = useState("");      // latent heat BTU/lb
  const [fireMw, setFireMw] = useState("");
  const [fireT, setFireT] = useState("");                // relieving temp °F
  const [fireK, setFireK] = useState("1.2");
  const [fireZ, setFireZ] = useState("1.0");

  const fireResult = useMemo(() => {
    const D = parseFloat(fireDiam);
    const H = parseFloat(fireH);
    const Aw_calc = fireUseCustom
      ? parseFloat(fireAwCustom)
      : fireVesselType === "vertical"
        ? (!isNaN(D) && !isNaN(H) ? wettedAreaVertical(D, H) : NaN)
        : (!isNaN(D) && !isNaN(H) ? wettedAreaHorizontal(D, H) : NaN);
    const F = F_FACTORS[parseInt(fireFidx)].F;
    const Q = fireHeatInput(Aw_calc, F, fireAdequate);  // BTU/hr
    const lambda = parseFloat(fireLambda);
    const W = lambda > 0 ? Q / lambda : NaN;
    const T_R = parseFloat(fireT) + 459.67;
    const Mw = parseFloat(fireMw);
    const k = parseFloat(fireK);
    const Z = parseFloat(fireZ);
    const C = apiC(k);
    const Kd = 0.975;
    // Set pressure for fire case: MAWP × 1.21 (121% MAWP per ASME UG-125(c)(2))
    // We compute orifice area from W if user provides the gas properties
    let A_req = NaN;
    if (W && !isNaN(Mw) && !isNaN(T_R) && !isNaN(k) && !isNaN(Z)) {
      // Need a relieving pressure — prompt user to use psv-sizing for full calc
      // Provide W as the output; note only
    }
    const orifice = A_req ? API_ORIFICES.find(o => o.area >= A_req) ?? null : null;
    return { Aw: Aw_calc, F, Q, W, A_req, orifice };
  }, [fireDiam, fireH, fireAwCustom, fireUseCustom, fireFidx, fireAdequate, fireLambda, fireMw, fireT, fireK, fireZ, fireVesselType]);

  // ── Tab B: Flare Header ────────────────────────────────────────────────────
  const [flareW, setFlareW] = useState("");
  const [flarePipe, setFlarePipe] = useState("4\"");
  const [flareP, setFlareP] = useState("");
  const [flareT, setFlareT] = useState("");
  const [flareMw, setFlareMw] = useState("29");
  const [flareK, setFlareK] = useState("1.3");
  const [flareZ, setFlareZ] = useState("1.0");

  const flareResult = useMemo(() => {
    const W = parseFloat(flareW);
    const pipe = PIPE_SIZES.find(p => p.nps === flarePipe);
    const P = parseFloat(flareP);
    const T = parseFloat(flareT) + 459.67;
    const Mw = parseFloat(flareMw);
    const k = parseFloat(flareK);
    const Z = parseFloat(flareZ);
    if (!W || !pipe || !P || isNaN(T) || isNaN(Mw) || isNaN(k) || isNaN(Z)) return null;
    return machNumber(W, pipe.id, P, T, Mw, k, Z);
  }, [flareW, flarePipe, flareP, flareT, flareMw, flareK, flareZ]);

  // ── Tab C: Emergency Depressuring ─────────────────────────────────────────
  const [depV, setDepV] = useState("");
  const [depMAWP, setDepMAWP] = useState("");
  const [depMw, setDepMw] = useState("28");
  const [depT, setDepT] = useState("600");
  const [depZ, setDepZ] = useState("0.9");
  const [depK, setDepK] = useState("1.3");
  const [depKd, setDepKd] = useState("0.975");

  const depResult = useMemo(() => {
    const V = parseFloat(depV);
    const MAWP = parseFloat(depMAWP) + 14.696; // convert gauge to psia
    const Mw = parseFloat(depMw);
    const T = parseFloat(depT) + 459.67;
    const Z = parseFloat(depZ);
    const k = parseFloat(depK);
    const Kd = parseFloat(depKd);
    if (!V || !MAWP || !Mw || isNaN(T) || isNaN(Z) || isNaN(k) || isNaN(Kd)) return null;
    return depressuringArea(V, MAWP, Mw, T, Z, k, Kd);
  }, [depV, depMAWP, depMw, depT, depZ, depK, depKd]);

  const citationData = {
    toolName: "API 521 Flare Load & Emergency Depressuring",
    inputs: { tab, flareW, flareP, flareT, flareMw, depV, depMAWP, fireDiam, fireH },
    outputs: {
      fireHeatBTUhr: fireResult.Q?.toFixed(0),
      fireVaporLbhr: fireResult.W?.toFixed(0),
      flareMach: flareResult ? fmt2(flareResult.Ma) : "—",
      depressuringAreaIn2: depResult ? fmt2(depResult.A_in2) : "—",
    },
    standards: ["API 521 7th ed. (2020)", "API 520 Part I 10th ed.", "ASME BPVC Sec. VIII", "OSHA 29 CFR 1910.119"],
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="font-mono flex items-center gap-2 text-foreground">
            <Flame className="w-5 h-5 text-orange-500" />
            API 520/521 — Flare Load, Fire Relief & Emergency Depressuring
          </CardTitle>
          <p className="text-xs text-muted-foreground font-mono leading-relaxed">
            API 521 §5.15 · §5.4 · §5.16 | API 520 Part I | OSHA 29 CFR 1910.119 | ASME BPVC Sec. VIII
          </p>
          <p className="text-xs text-muted-foreground leading-relaxed mt-1">
            Complements the PSV Sizing tool (which handles orifice selection). This tool covers the three upstream API 521 calculations:
            fire-case heat input, flare header Mach number sizing, and emergency blowdown orifice area for the 15-minute criterion.
          </p>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Tab bar */}
          <div className="flex gap-1 bg-muted rounded-xl p-1">
            {([
              { id: "fire",    icon: <Flame className="w-3.5 h-3.5" />,  label: "A · Fire Case" },
              { id: "flare",   icon: <Wind className="w-3.5 h-3.5" />,   label: "B · Flare Header" },
              { id: "depress", icon: <Gauge className="w-3.5 h-3.5" />,  label: "C · Emergency Depressuring" },
            ] as const).map(t => (
              <button key={t.id} onClick={() => setTab(t.id)}
                className={`flex-1 flex items-center justify-center gap-1.5 text-xs font-bold py-2 rounded-lg transition-colors ${tab === t.id ? "bg-card text-foreground border border-border shadow-sm" : "text-muted-foreground hover:text-foreground"}`}>
                {t.icon}{t.label}
              </button>
            ))}
          </div>

          {/* ── TAB A: Fire Case ────────────────────────────────────────── */}
          {tab === "fire" && (
            <div className="space-y-5">
              <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                <p className="text-orange-300 leading-relaxed">
                  <strong>API 521 §5.15.1.2</strong> — Fire exposure heat input: <em>Q = 21,000 × F × A<sub>w</sub><sup>0.82</sup></em> (adequate fire-fighting &amp; drainage) or
                  <em> 34,500 × F × A<sub>w</sub><sup>0.82</sup></em> (no fire-fighting / poor drainage). Q in BTU/hr, A<sub>w</sub> in ft².
                  Vapor rate W = Q / λ (lb/hr) feeds into PSV Sizing for orifice selection.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Insulation / Protection Factor (F)</Label>
                  <Select value={fireFidx} onValueChange={setFireFidx}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {F_FACTORS.map((f, i) => (
                        <SelectItem key={i} value={String(i)}>{f.label} (F = {f.F.toFixed(2)})</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Fire-Fighting / Drainage Conditions</Label>
                  <Select value={fireAdequate ? "adequate" : "poor"} onValueChange={v => setFireAdequate(v === "adequate")}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="adequate">Adequate drainage + fire-fighting (21,000)</SelectItem>
                      <SelectItem value="poor">No drainage or no fire-fighting (34,500)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Wetted area */}
              <div className="border border-border rounded-lg p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <input type="checkbox" id="custom-aw" checked={fireUseCustom}
                    onChange={e => setFireUseCustom(e.target.checked)} />
                  <label htmlFor="custom-aw" className="text-sm font-semibold cursor-pointer">Enter wetted area directly (ft²)</label>
                </div>
                {fireUseCustom ? (
                  <div className="space-y-1.5">
                    <Label>Wetted Surface Area A<sub>w</sub> (ft²)</Label>
                    <Input className="font-mono" placeholder="e.g. 450" value={fireAwCustom} onChange={e => setFireAwCustom(e.target.value)} />
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <Label>Vessel Orientation</Label>
                      <Select value={fireVesselType} onValueChange={setFireVesselType}>
                        <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="vertical">Vertical vessel (cylinder + flat bottom head)</SelectItem>
                          <SelectItem value="horizontal">Horizontal vessel (lower half shell + 2 heads)</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <Label>Vessel O.D. (ft)</Label>
                        <Input className="font-mono" placeholder="e.g. 6.0" value={fireDiam} onChange={e => setFireDiam(e.target.value)} />
                      </div>
                      <div className="space-y-1.5">
                        <Label>{fireVesselType === "vertical" ? "Liquid Level Height" : "Shell Length"} (ft)</Label>
                        <Input className="font-mono" placeholder="e.g. 12.0" value={fireH} onChange={e => setFireH(e.target.value)} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Latent Heat of Vaporization λ (BTU/lb)</Label>
                  <Input className="font-mono" placeholder="e.g. 150" value={fireLambda} onChange={e => setFireLambda(e.target.value)} />
                  <p className="text-[10px] text-muted-foreground">At relieving conditions · required for vapor rate</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Molecular Weight M</Label>
                  <Input className="font-mono" placeholder="e.g. 28" value={fireMw} onChange={e => setFireMw(e.target.value)} />
                </div>
              </div>

              {!isNaN(fireResult.Aw) && (
                <Card className="bg-muted border-border">
                  <CardContent className="pt-4 space-y-0">
                    <ResultRow label="Wetted Surface Area Aₜ" value={fmtN(fireResult.Aw, 1)} unit="ft²" />
                    <ResultRow label="Insulation Factor F" value={String(fireResult.F.toFixed(2))} />
                    <ResultRow label="Exposure Factor" value={fireAdequate ? "21,000 (adequate)" : "34,500 (poor)"} />
                    <ResultRow label="Heat Input Q" value={fmtN(fireResult.Q, 0)} unit="BTU/hr" />
                    <ResultRow label="Heat Input Q" value={fmtN(fireResult.Q / 1000, 1)} unit="MBTU/hr" />
                    {!isNaN(fireResult.W) && <ResultRow label="Vapor Generation W" value={fmtN(fireResult.W, 0)} unit="lb/hr" />}
                  </CardContent>
                </Card>
              )}

              <div className="bg-blue-500/10 border border-blue-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-blue-400 shrink-0 mt-0.5" />
                <p className="text-blue-300 leading-relaxed">
                  Use the vapor rate W (lb/hr) with the relieving pressure (121% MAWP for fire case per ASME UG-125(c)(2))
                  in the <strong>PSV Sizing</strong> tool to determine the required orifice designation.
                </p>
              </div>
            </div>
          )}

          {/* ── TAB B: Flare Header ─────────────────────────────────────── */}
          {tab === "flare" && (
            <div className="space-y-5">
              <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                <p className="text-orange-300 leading-relaxed">
                  <strong>API 521 §5.4.4</strong> — Vapor Mach number should not exceed <strong>Ma = 0.5</strong> in initial header segments.
                  Momentum criterion: <strong>ρv² ≤ 22,000 lb/(ft·s²)</strong>. At sonic approach (Ma → 1) backpressure rises sharply,
                  reducing PRV capacity and risking unacceptable backpressure on conventional valves.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Total Relief Rate W (lb/hr)</Label>
                  <Input className="font-mono" placeholder="e.g. 50000" value={flareW} onChange={e => setFlareW(e.target.value)} />
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Pipe Size (NPS, Sch. 40 I.D.)</Label>
                  <Select value={flarePipe} onValueChange={setFlarePipe}>
                    <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PIPE_SIZES.map(p => (
                        <SelectItem key={p.nps} value={p.nps}>{p.nps} — I.D. {p.id.toFixed(3)}"</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Header Pressure P (psia)</Label>
                  <Input className="font-mono" placeholder="e.g. 15" value={flareP} onChange={e => setFlareP(e.target.value)} />
                  <p className="text-[10px] text-muted-foreground">Flare header operating pressure (back pressure)</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Gas Temperature T (°F)</Label>
                  <Input className="font-mono" placeholder="e.g. 100" value={flareT} onChange={e => setFlareT(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Molecular Weight M</Label>
                  <Input className="font-mono" placeholder="29 (air)" value={flareMw} onChange={e => setFlareMw(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Cp/Cv (k)</Label>
                  <Input className="font-mono" placeholder="1.3" value={flareK} onChange={e => setFlareK(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Compressibility Z</Label>
                  <Input className="font-mono" placeholder="1.0" value={flareZ} onChange={e => setFlareZ(e.target.value)} />
                </div>
              </div>

              {flareResult && (() => {
                const maBad = flareResult.Ma > 0.7;
                const maWarn = flareResult.Ma > 0.5;
                const momBad = flareResult.rhoV2 > 22000;
                return (
                  <div className="space-y-3">
                    <Card className="bg-muted border-border">
                      <CardContent className="pt-4 space-y-0">
                        <ResultRow label="Gas Density ρ" value={fmt2(flareResult.rho)} unit="lb/ft³" />
                        <ResultRow label="Gas Velocity v" value={fmtN(flareResult.v, 1)} unit="ft/s" />
                        <ResultRow label="Sonic Velocity v_s" value={fmtN(flareResult.vs, 1)} unit="ft/s" />
                        <ResultRow label="Mach Number Ma" value={fmt2(flareResult.Ma)}
                          warn={maWarn} />
                        <ResultRow label="Momentum ρv²" value={fmtN(flareResult.rhoV2, 0)} unit="lb/(ft·s²)"
                          warn={momBad} />
                      </CardContent>
                    </Card>
                    <div className={`rounded-lg p-3 flex gap-2 text-xs border ${
                      maBad ? "bg-red-500/10 border-red-500/30"
                      : maWarn ? "bg-yellow-500/10 border-yellow-500/20"
                      : "bg-green-500/10 border-green-500/20"
                    }`}>
                      {maBad ? <AlertTriangle className="w-3.5 h-3.5 text-red-400 shrink-0 mt-0.5" />
                       : maWarn ? <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                       : <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />}
                      <p className={`leading-relaxed ${maBad ? "text-red-300" : maWarn ? "text-yellow-300" : "text-green-300"}`}>
                        {maBad
                          ? `Ma = ${fmt2(flareResult.Ma)} — EXCEEDS API 521 §5.4.4 limit of 0.7. Upsize header or reduce load on this segment.`
                          : maWarn
                          ? `Ma = ${fmt2(flareResult.Ma)} — Exceeds 0.5 initial-segment guideline. Acceptable only in final header segments. Consider upsizing.`
                          : `Ma = ${fmt2(flareResult.Ma)} — Within API 521 §5.4.4 limit (≤ 0.5). Header sizing is acceptable.`}
                        {momBad && ` Momentum ρv² = ${fmtN(flareResult.rhoV2, 0)} lb/(ft·s²) — exceeds 22,000 lb/(ft·s²) limit; risk of header vibration and liquid droplet carryover.`}
                      </p>
                    </div>

                    {/* Find minimum acceptable pipe size */}
                    {maWarn && (() => {
                      const nextPipe = PIPE_SIZES.find(p => {
                        const r = machNumber(parseFloat(flareW), p.id, parseFloat(flareP), parseFloat(flareT) + 459.67, parseFloat(flareMw), parseFloat(flareK), parseFloat(flareZ));
                        return r.Ma <= 0.5;
                      });
                      return nextPipe ? (
                        <div className="bg-muted rounded-lg p-3 text-xs flex gap-2">
                          <Info className="w-3.5 h-3.5 text-muted-foreground shrink-0 mt-0.5" />
                          <p className="text-muted-foreground">Minimum pipe size for Ma ≤ 0.5: <strong className="text-foreground">{nextPipe.nps} (I.D. {nextPipe.id.toFixed(3)}")</strong></p>
                        </div>
                      ) : null;
                    })()}
                  </div>
                );
              })()}
            </div>
          )}

          {/* ── TAB C: Emergency Depressuring ──────────────────────────── */}
          {tab === "depress" && (
            <div className="space-y-5">
              <div className="bg-orange-500/10 border border-orange-500/20 rounded-lg p-3 flex gap-2 text-xs">
                <Info className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
                <p className="text-orange-300 leading-relaxed">
                  <strong>API 521 §5.16.1</strong> — Vessels containing flammable materials must be depressured to <strong>≤ 50% MAWP or 100 psig</strong> (whichever is lower)
                  within <strong>15 minutes</strong> of a fire emergency. This tab calculates the required blowdown orifice area using
                  an isothermal average-flow approximation. Use the result with the API 520 orifice designation table.
                </p>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>Vessel Volume V (ft³)</Label>
                  <Input className="font-mono" placeholder="e.g. 500" value={depV} onChange={e => setDepV(e.target.value)} />
                </div>
                <div className="space-y-1.5 col-span-2 sm:col-span-1">
                  <Label>MAWP (psig)</Label>
                  <Input className="font-mono" placeholder="e.g. 600" value={depMAWP} onChange={e => setDepMAWP(e.target.value)} />
                  <p className="text-[10px] text-muted-foreground">Maximum Allowable Working Pressure in psig</p>
                </div>
                <div className="space-y-1.5">
                  <Label>Molecular Weight M</Label>
                  <Input className="font-mono" placeholder="28" value={depMw} onChange={e => setDepMw(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Relieving Temp T (°F)</Label>
                  <Input className="font-mono" placeholder="600" value={depT} onChange={e => setDepT(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Compressibility Z</Label>
                  <Input className="font-mono" placeholder="0.9" value={depZ} onChange={e => setDepZ(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Cp/Cv (k)</Label>
                  <Input className="font-mono" placeholder="1.3" value={depK} onChange={e => setDepK(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label>Discharge Coeff. K_d</Label>
                  <Input className="font-mono" placeholder="0.975" value={depKd} onChange={e => setDepKd(e.target.value)} />
                </div>
              </div>

              {depResult && (
                <div className="space-y-3">
                  <Card className="bg-muted border-border">
                    <CardContent className="pt-4 space-y-0">
                      <ResultRow label="MAWP" value={fmt2(parseFloat(depMAWP))} unit="psig" />
                      <ResultRow label="Final Target Pressure" value={fmt2(depResult.P_final - 14.696)} unit="psig (≤ min(50% MAWP, 100 psig))" />
                      <ResultRow label="Initial Inventory" value={fmtN(depResult.m_initial, 1)} unit="lb" />
                      <ResultRow label="Final Inventory" value={fmtN(depResult.m_final, 1)} unit="lb" />
                      <ResultRow label="Mass to Remove" value={fmtN(depResult.m_remove, 1)} unit="lb in 15 min" />
                      <ResultRow label="Average Relief Rate" value={fmtN((depResult.m_remove / 900) * 3600, 0)} unit="lb/hr" />
                      <ResultRow label="Required Orifice Area" value={fmt2(depResult.A_in2)} unit="in²" />
                      {depResult.orifice ? (
                        <ResultRow label="Nearest Standard Orifice"
                          value={`Size ${depResult.orifice.letter} (${depResult.orifice.area.toFixed(3)} in²)`} />
                      ) : (
                        <ResultRow label="Nearest Standard Orifice" value="Larger than T — custom required" warn />
                      )}
                    </CardContent>
                  </Card>

                  {depResult.orifice && (
                    <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-3 flex gap-2 text-xs">
                      <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                      <p className="text-green-300 leading-relaxed">
                        Minimum blowdown orifice: API Size <strong>{depResult.orifice.letter}</strong> ({depResult.orifice.area.toFixed(3)} in²).
                        This will depressure the vessel from {(parseFloat(depMAWP)).toFixed(0)} psig to ≤ {(depResult.P_final - 14.696).toFixed(0)} psig in ≤ 15 minutes.
                        Confirm with full dynamic simulation for rigorous design per API 521 §5.16.4.
                      </p>
                    </div>
                  )}

                  <div className="bg-muted rounded-lg p-3 text-xs text-muted-foreground leading-relaxed">
                    <strong className="text-foreground">Limitation:</strong> This calculation uses an isothermal average-flow approximation (conservative for most gases).
                    For rigorous design, use a time-step simulation that accounts for isentropic temperature drop, changing Z, and real fluid properties per API 521 §5.16.4.
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Regulatory Reference */}
          <Collapsible>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-bold text-muted-foreground hover:text-foreground transition-colors w-full mt-2">
              <ChevronDown className="w-3 h-3" /> Regulatory Reference
            </CollapsibleTrigger>
            <CollapsibleContent>
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                {[
                  { r: "API 521 §5.15", d: "Fire exposure — heat input equations, insulation factors, wetted area methods" },
                  { r: "API 521 §5.4.4", d: "Flare header sizing — Ma ≤ 0.5 guideline, ρv² ≤ 22,000 momentum criterion" },
                  { r: "API 521 §5.16", d: "Emergency depressuring — 15-min criterion, 50% MAWP or 100 psig target" },
                  { r: "API 520 Part I §5.6", d: "Gas/vapor PRV sizing equation — feeds into orifice designation (PSV Sizing tool)" },
                  { r: "ASME UG-125(c)(2)", d: "Fire case PRV set pressure — 121% MAWP (vs. 110% for process case)" },
                  { r: "OSHA 29 CFR 1910.119", d: "PSM — flare systems as integral part of process hazard control" },
                  { r: "API 521 Table 1", d: "F-factors for vessel insulation and water spray credit" },
                  { r: "10 CFR 50 / NUREG-0800 §9.5.1", d: "Fire protection at nuclear power plants — flare/pressure relief as credited system" },
                ].map(({ r, d }) => (
                  <div key={r} className="bg-muted rounded-lg p-2.5">
                    <p className="font-mono font-bold text-primary mb-0.5">{r}</p>
                    <p className="text-muted-foreground">{d}</p>
                  </div>
                ))}
              </div>
            </CollapsibleContent>
          </Collapsible>

          <CitationExport data={citationData} />
        </CardContent>
      </Card>

      <AutoSpecAIPanel context="API 521 flare load, fire case relief sizing, flare header Mach number, emergency depressuring" />
    </div>
  );
}
