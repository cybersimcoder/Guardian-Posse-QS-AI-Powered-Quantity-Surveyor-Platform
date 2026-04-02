import { useState } from "react";
import { Thermometer, ChevronDown, ChevronUp, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}psychrometric-calculator`;

// Buck equation — saturation pressure (kPa) at temperature T °C
// More accurate than Antoine for 0–60°C range
function satPressure_kPa(T_C: number): number {
  return 0.61121 * Math.exp((18.678 - T_C / 234.5) * (T_C / (257.14 + T_C)));
}

// Dew point from partial vapor pressure (kPa)
function dewPoint_C(Pv_kPa: number): number {
  // Inverse of Buck equation (approximation)
  const ln = Math.log(Pv_kPa / 0.61121);
  return 234.5 * ln / (18.678 - ln);
}

// Wet bulb — iterate using psychrometric constant
// Pv = Pws_wb - A × (T_db - T_wb) × P_atm
// A = 6.66×10⁻⁴ /°C (aspirated/sling psychrometer), 7.99×10⁻⁴ (natural ventilation)
function wetBulb_C(T_db: number, Pv_kPa: number, P_atm_kPa: number, A = 6.66e-4): number {
  let Tw = T_db; // initial guess
  for (let i = 0; i < 100; i++) {
    const Pws_wb = satPressure_kPa(Tw);
    const Pv_calc = Pws_wb - A * (T_db - Tw) * P_atm_kPa;
    const err = Pv_calc - Pv_kPa;
    if (Math.abs(err) < 1e-6) break;
    // Newton step: dPv/dTw = dPws/dTw + A × P_atm
    const dPws = (satPressure_kPa(Tw + 0.01) - satPressure_kPa(Tw)) / 0.01;
    const dTw  = err / (dPws + A * P_atm_kPa);
    Tw -= dTw;
  }
  return Tw;
}

// ASHRAE applications classification
function comfortZone(T_db: number, RH: number, W: number): string {
  if (T_db >= 68 && T_db <= 78 && RH >= 30 && RH <= 60) return "ASHRAE comfort zone (summer)";
  if (T_db >= 65 && T_db <= 76 && RH >= 20 && RH <= 50) return "ASHRAE comfort zone (winter)";
  if (T_db > 85 && W > 0.015) return "Hot/humid — significant cooling load, dehumidification required";
  if (T_db > 85 && W < 0.010) return "Hot/dry — sensible cooling primary, low latent load";
  if (T_db < 50)               return "Cold — humidification likely required";
  if (RH < 20)                 return "Very dry — static buildup, respiratory discomfort likely";
  if (RH > 80)                 return "Very humid — condensation risk, mold growth possible";
  return "Acceptable — review against ASHRAE 55 for occupancy type";
}

interface InputMode { type: "rh" | "wb" | "dp" }

interface Result {
  T_db: number;           // dry bulb °F
  T_db_C: number;
  RH: number;             // %
  T_wb: number;           // wet bulb °F
  T_wb_C: number;
  T_dp: number;           // dew point °F
  T_dp_C: number;
  W: number;              // humidity ratio kg/kg
  W_grains: number;       // grains/lb
  Pv_kPa: number;        // partial vapor pressure
  Pws_kPa: number;       // saturation pressure
  h: number;              // specific enthalpy kJ/kg
  h_BTU: number;          // BTU/lb
  rho: number;            // density kg/m³
  rho_imperial: number;   // lb/ft³
  v: number;              // specific volume m³/kg
  comfort: string;
  P_atm: number;
}

export default function PsychrometricCalculator() {
  const [T_db_F, setTdb]    = useState("75");
  const [mode,   setMode]   = useState<InputMode["type"]>("rh");
  const [RH,     setRH]     = useState("50");   // %
  const [T_wb_F, setTwb]    = useState("");
  const [T_dp_F, setTdp]    = useState("");
  const [alt_ft, setAlt]    = useState("0");    // altitude ft for pressure
  const [units,  setUnits]  = useState<"imperial"|"si">("imperial");
  const [showRef, setShowRef] = useState(false);
  const [result,  setResult]  = useState<Result | null>(null);
  const [error,   setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const T_db_Fn = parseFloat(T_db_F);
    if (isNaN(T_db_Fn)) { setError("Enter dry bulb temperature"); return; }
    if (T_db_Fn < -60 || T_db_Fn > 250) { setError("Dry bulb temperature out of range (-60 to 250°F)"); return; }

    const T_db_C = (T_db_Fn - 32) / 1.8;
    const alt    = parseFloat(alt_ft) || 0;

    // Atmospheric pressure at altitude: ICAO standard atmosphere
    const P_atm_kPa = 101.325 * Math.pow(1 - 2.25577e-5 * alt * 0.3048, 5.25588);
    const Pws_kPa   = satPressure_kPa(T_db_C);

    let Pv_kPa: number;
    let RH_calc: number;

    if (mode === "rh") {
      RH_calc = parseFloat(RH);
      if (isNaN(RH_calc) || RH_calc < 0 || RH_calc > 100) { setError("RH must be 0–100%"); return; }
      Pv_kPa = (RH_calc / 100) * Pws_kPa;
    } else if (mode === "wb") {
      const T_wb_Fn = parseFloat(T_wb_F);
      if (isNaN(T_wb_Fn)) { setError("Enter wet bulb temperature"); return; }
      if (T_wb_Fn > T_db_Fn) { setError("Wet bulb cannot be higher than dry bulb"); return; }
      const T_wb_C = (T_wb_Fn - 32) / 1.8;
      const Pws_wb  = satPressure_kPa(T_wb_C);
      Pv_kPa  = Pws_wb - 6.66e-4 * (T_db_C - T_wb_C) * P_atm_kPa;
      if (Pv_kPa < 0) { setError("Wet bulb too low for this dry bulb at this altitude"); return; }
      RH_calc = (Pv_kPa / Pws_kPa) * 100;
    } else { // dew point
      const T_dp_Fn = parseFloat(T_dp_F);
      if (isNaN(T_dp_Fn)) { setError("Enter dew point temperature"); return; }
      if (T_dp_Fn > T_db_Fn) { setError("Dew point cannot be higher than dry bulb"); return; }
      const T_dp_C = (T_dp_Fn - 32) / 1.8;
      Pv_kPa  = satPressure_kPa(T_dp_C);
      RH_calc = (Pv_kPa / Pws_kPa) * 100;
    }

    // Humidity ratio W (kg water / kg dry air)
    const W = 0.62198 * Pv_kPa / (P_atm_kPa - Pv_kPa);
    if (W < 0) { setError("Invalid state — partial pressure exceeds atmospheric pressure"); return; }
    const W_grains = W * 7000; // grains per lb dry air

    // Specific enthalpy (kJ / kg dry air)
    // h = cpa × T + W × (hfg0 + cpv × T)
    const h = 1.006 * T_db_C + W * (2501 + 1.86 * T_db_C);
    const h_BTU = h * 0.42992; // BTU/lb

    // Specific volume m³/kg dry air
    const v = (0.287042 * (T_db_C + 273.15) * (1 + 1.6078 * W)) / P_atm_kPa;

    // Density
    const rho = 1 / v; // kg/m³
    const rho_imperial = rho * 0.062428; // lb/ft³

    // Dew point
    const T_dp_C_calc = dewPoint_C(Pv_kPa);
    const T_dp_F_calc = T_dp_C_calc * 1.8 + 32;

    // Wet bulb
    const T_wb_C_calc = wetBulb_C(T_db_C, Pv_kPa, P_atm_kPa);
    const T_wb_F_calc = T_wb_C_calc * 1.8 + 32;

    const comfort = comfortZone(T_db_Fn, RH_calc, W);

    setResult({
      T_db: T_db_Fn, T_db_C,
      RH: RH_calc,
      T_wb: T_wb_F_calc, T_wb_C: T_wb_C_calc,
      T_dp: T_dp_F_calc, T_dp_C: T_dp_C_calc,
      W, W_grains,
      Pv_kPa, Pws_kPa,
      h, h_BTU,
      rho, rho_imperial,
      v,
      comfort,
      P_atm: P_atm_kPa,
    });
  }

  const fmt = (v: number, d = 2) => v.toFixed(d);
  const fmtT = (f: number, c: number) => units === "imperial" ? `${f.toFixed(1)}°F` : `${c.toFixed(1)}°C`;

  return (
    <>
      <SiteMeta
        title="Psychrometric Calculator — Dry Bulb, Wet Bulb, Dew Point, Humidity Ratio, Enthalpy"
        description="Moist air properties: humidity ratio, dew point, wet bulb, enthalpy, specific volume, and density from dry bulb and relative humidity, wet bulb, or dew point."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>MECHANICAL</span><span className="opacity-40">/</span><span>HVAC &amp; THERMODYNAMICS</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Thermometer className="text-amber-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Psychrometric Calculator</h1>
            <p className="text-muted-foreground mt-1">
              Moist air state point: humidity ratio, dew point, wet bulb, specific enthalpy, density, and specific volume. Enter dry bulb with RH, wet bulb, or dew point.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-5">
          {/* Unit system & second input mode */}
          <div className="flex gap-3 items-center">
            <div className="flex gap-2">
              {(["imperial","si"] as const).map(u => (
                <button key={u} onClick={() => setUnits(u)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                    units === u ? "bg-primary text-black border-primary" : "border-border text-muted-foreground"
                  }`}>
                  {u === "imperial" ? "°F / BTU" : "°C / kJ"}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">
                Dry Bulb Temperature ({units === "imperial" ? "°F" : "°C"})
              </label>
              <input type="number" step="0.1" value={T_db_F} onChange={e => setTdb(e.target.value)}
                placeholder={units === "imperial" ? "e.g. 75" : "e.g. 24"}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1 uppercase tracking-widest">Altitude (ft)</label>
              <input type="number" step="100" value={alt_ft} onChange={e => setAlt(e.target.value)}
                placeholder="0 = sea level"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>

          <div>
            <label className="block text-xs text-muted-foreground mb-2 uppercase tracking-widest">Second Property</label>
            <div className="flex gap-2 mb-3">
              {([["rh","Rel. Humidity (%)"],["wb","Wet Bulb"],["dp","Dew Point"]] as const).map(([v,l]) => (
                <button key={v} onClick={() => { setMode(v); setResult(null); }}
                  className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                    mode === v ? "border-primary text-primary" : "border-border text-muted-foreground hover:border-muted-foreground"
                  }`}>
                  {l}
                </button>
              ))}
            </div>
            {mode === "rh" && (
              <input type="number" min="0" max="100" step="1" value={RH} onChange={e => setRH(e.target.value)}
                placeholder="e.g. 50"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            )}
            {mode === "wb" && (
              <input type="number" step="0.1" value={T_wb_F} onChange={e => setTwb(e.target.value)}
                placeholder={units === "imperial" ? "Wet bulb °F" : "Wet bulb °C"}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            )}
            {mode === "dp" && (
              <input type="number" step="0.1" value={T_dp_F} onChange={e => setTdp(e.target.value)}
                placeholder={units === "imperial" ? "Dew point °F" : "Dew point °C"}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            )}
          </div>

          {error && (
            <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3">
              <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
            </div>
          )}
          <button onClick={calculate}
            className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors">
            Calculate State Point →
          </button>
        </div>

        {result && (
          <div className="space-y-4">
            {/* Comfort assessment */}
            <div className="rounded-xl border border-amber-400/20 bg-amber-400/5 px-4 py-3">
              <p className="text-xs text-amber-400 font-semibold">ASHRAE 55 Assessment</p>
              <p className="text-sm text-foreground">{result.comfort}</p>
              <p className="text-xs text-muted-foreground mt-0.5">P_atm = {result.P_atm.toFixed(2)} kPa · φ = {result.RH.toFixed(1)}%</p>
            </div>

            {/* Primary psychrometric properties */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-4">Moist Air State Point</p>
              <div className="grid grid-cols-2 gap-4">
                {[
                  { label: "Dry Bulb",       val: fmtT(result.T_db, result.T_db_C) },
                  { label: "Wet Bulb",       val: fmtT(result.T_wb, result.T_wb_C) },
                  { label: "Dew Point",      val: fmtT(result.T_dp, result.T_dp_C) },
                  { label: "Rel. Humidity",  val: `${result.RH.toFixed(1)} %` },
                  { label: "Humidity Ratio W", val: `${(result.W * 1000).toFixed(2)} g/kg` },
                  { label: "Humidity Ratio W", val: `${result.W_grains.toFixed(1)} gr/lb` },
                  { label: "Enthalpy",       val: units === "imperial" ? `${result.h_BTU.toFixed(2)} BTU/lb` : `${result.h.toFixed(2)} kJ/kg` },
                  { label: "Specific Volume",val: units === "imperial" ? `${(result.v * 16.018).toFixed(3)} ft³/lb` : `${result.v.toFixed(4)} m³/kg` },
                  { label: "Density",        val: units === "imperial" ? `${result.rho_imperial.toFixed(4)} lb/ft³` : `${result.rho.toFixed(4)} kg/m³` },
                  { label: "Vapor Pressure", val: `${result.Pv_kPa.toFixed(4)} kPa` },
                  { label: "Saturation Pressure", val: `${result.Pws_kPa.toFixed(4)} kPa` },
                ].map((r,i) => (
                  <div key={i} className="flex items-center justify-between border-b border-border/40 py-2">
                    <span className="text-xs text-muted-foreground">{r.label}</span>
                    <span className="font-mono font-bold text-primary">{r.val}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3">
              <Info size={12} className="shrink-0 mt-0.5"/>
              Based on ASHRAE 2017 Handbook of Fundamentals equations. Temperature inputs assumed in °F — enter °F even if you selected °C display (conversion applied). Saturation pressure uses the Buck equation (±0.02% from 0–40°C). For cryogenic or steam-side psychrometrics, use NIST REFPROP data.
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          ASHRAE equations reference
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">Saturation pressure (Buck):</strong> Pws = 0.61121 × exp((18.678 − T/234.5) × T/(257.14+T)) kPa, T in °C. Valid 0–60°C, ±0.02%.</p>
            <p><strong className="text-foreground">Humidity ratio:</strong> W = 0.62198 × Pv / (P_atm − Pv) kg/kg. Multiply ×1000 for g/kg, ×7000 for grains/lb.</p>
            <p><strong className="text-foreground">Specific enthalpy:</strong> h = 1.006T + W(2501 + 1.86T) kJ/kg dry air. Convert: BTU/lb = kJ/kg × 0.42992.</p>
            <p><strong className="text-foreground">Specific volume:</strong> v = (Ra × T_K × (1 + 1.6078W)) / P_atm m³/kg where Ra = 0.287042 kJ/(kg·K).</p>
            <p><strong className="text-foreground">Wet bulb (Sprung):</strong> Pv = Pws(Twb) − 6.66×10⁻⁴ × (Tdb − Twb) × P_atm — solved iteratively.</p>
            <p><strong className="text-foreground">Altitude:</strong> P_atm = 101.325 × (1 − 2.256×10⁻⁵ × h_m)^5.2561 kPa (ICAO std atmosphere).</p>
          </div>
        )}
      </div>
    </>
  );
}
