import { useState } from "react";
import { Activity, ChevronDown, ChevronUp, AlertTriangle, Info, DollarSign } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}power-factor-correction`;

// Common PF targets by utility/standard
const PF_TARGETS = [
  { label: "0.95 — NEMA MG1 / most utility contracts", value: 0.95 },
  { label: "0.90 — common utility minimum", value: 0.90 },
  { label: "0.98 — IEC 61000-3 / green building", value: 0.98 },
  { label: "1.00 — unity (theoretical max)", value: 1.00 },
];

// Standard capacitor bank kVAR sizes (per ANSI/NEMA)
const STD_CAP_KVAR = [5,7.5,10,15,20,25,30,40,50,60,75,100,150,200,300,400,500,600];

function nextCapBank(kvar: number): number {
  return STD_CAP_KVAR.find(s => s >= kvar) ?? Math.ceil(kvar / 100) * 100;
}

interface Result {
  P_kW: number;
  S_before: number; Q_before: number;
  PF_current: number; PF_target: number;
  Q_after: number; S_after: number;
  kvar_needed: number; kvar_standard: number;
  cap_uF: number;
  monthly_savings_est: number;
  current_amps_before: number; current_amps_after: number;
  voltage: number; freq: number;
}

export default function PowerFactorCorrection() {
  const [P,          setP]          = useState("");    // real power kW
  const [PF_current, setPFcurrent]  = useState("");   // current PF
  const [PF_target,  setPFtarget]   = useState("0.95");
  const [voltage,    setVoltage]    = useState("480"); // line-to-line V
  const [freq,       setFreq]       = useState("60");  // Hz
  const [demandRate, setDemandRate] = useState("15");  // $/kVAR/month
  const [billedKW,   setBilledKW]   = useState("2");   // billing multiplier (some utilities bill at P/PF)
  const [showRef,    setShowRef]    = useState(false);
  const [result,     setResult]     = useState<Result | null>(null);
  const [error,      setError]      = useState("");

  function calculate() {
    setError(""); setResult(null);
    const P_kW   = parseFloat(P);
    const pf_c   = parseFloat(PF_current);
    const pf_t   = parseFloat(PF_target);
    const V      = parseFloat(voltage);
    const f      = parseFloat(freq) || 60;

    if (!P_kW || P_kW <= 0)           { setError("Enter a positive real power (kW)"); return; }
    if (!pf_c || pf_c <= 0 || pf_c > 1) { setError("Current PF must be between 0.01 and 1.00"); return; }
    if (!pf_t || pf_t <= pf_c)         { setError("Target PF must be higher than current PF"); return; }
    if (!V || V <= 0)                  { setError("Enter line-to-line voltage"); return; }

    const theta1 = Math.acos(pf_c);
    const theta2 = Math.acos(pf_t);

    const S_before = P_kW / pf_c;             // kVA before
    const Q_before = P_kW * Math.tan(theta1); // kVAR before
    const Q_after  = P_kW * Math.tan(theta2); // kVAR after
    const S_after  = P_kW / pf_t;

    const kvar_needed   = Q_before - Q_after;
    const kvar_standard = nextCapBank(kvar_needed);

    // Capacitance per phase (3-phase delta-connected bank):
    // C = kVAR / (2π × f × V²) × 1000 — with V in kV for delta
    const cap_uF = (kvar_needed * 1000) / (2 * Math.PI * f * V * V) * 1e6;

    // Line current before and after (3-phase: I = S/(√3 × V))
    const current_amps_before = (S_before * 1000) / (Math.sqrt(3) * V);
    const current_amps_after  = (S_after  * 1000) / (Math.sqrt(3) * V);

    // Rough monthly savings: some utilities charge $/kVAR/month for reactive demand
    // or bill at P/PF_min — estimate using demand charge rate × kVAR reduced
    const demand = parseFloat(demandRate) || 0;
    const monthly_savings_est = kvar_needed * demand;

    setResult({
      P_kW, S_before, Q_before,
      PF_current: pf_c, PF_target: pf_t,
      Q_after, S_after,
      kvar_needed: parseFloat(kvar_needed.toFixed(1)),
      kvar_standard,
      cap_uF: parseFloat(cap_uF.toFixed(2)),
      monthly_savings_est,
      current_amps_before: parseFloat(current_amps_before.toFixed(1)),
      current_amps_after:  parseFloat(current_amps_after.toFixed(1)),
      voltage: V, freq: f,
    });
  }

  return (
    <>
      <SiteMeta
        title="Power Factor Correction & Capacitor Bank Sizing Calculator"
        description="Calculate required kVAR to improve power factor from current to target. Outputs capacitor bank size, capacitance in μF, line current reduction, and estimated monthly demand charge savings."
        canonical={canonical}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>ELECTRICAL</span><span className="opacity-40">/</span><span>POWER QUALITY</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Activity className="text-yellow-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Power Factor Correction</h1>
            <p className="text-muted-foreground mt-1">
              Required kVAR to reach a target power factor, capacitor bank size, capacitance in μF, line current reduction, and estimated monthly demand charge savings.
            </p>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">LOAD PARAMETERS</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Real Power (kW)</label>
              <input type="number" min="0" step="any" value={P} onChange={e => setP(e.target.value)}
                placeholder="e.g. 500"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">From utility bill kW demand or measured watts</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Current Power Factor</label>
              <input type="number" min="0.01" max="1" step="0.01" value={PF_current} onChange={e => setPFcurrent(e.target.value)}
                placeholder="e.g. 0.72"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">From power meter or utility kVA / kW</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Target Power Factor</label>
              <select value={PF_target} onChange={e => setPFtarget(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {PF_TARGETS.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Line-to-Line Voltage (V)</label>
              <select value={voltage} onChange={e => setVoltage(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                {["208","240","277","480","600","2400","4160","6900","12470","13800"].map(v => (
                  <option key={v} value={v}>{v}V</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">SAVINGS ESTIMATE</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Utility kVAR Demand Rate ($/kVAR/mo)</label>
              <input type="number" min="0" step="0.5" value={demandRate} onChange={e => setDemandRate(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Check utility rate schedule; typically $3–$20/kVAR/month</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">System Frequency (Hz)</label>
              <select value={freq} onChange={e => setFreq(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
                <option value="60">60 Hz (US/CA/MX)</option>
                <option value="50">50 Hz (EU/Asia)</option>
              </select>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-3 mb-4">
            <AlertTriangle size={14} className="shrink-0 mt-0.5"/>{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors mb-5">
          Calculate Capacitor Bank →
        </button>

        {result && (
          <div className="space-y-4">
            {/* Power triangle */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-4">Power Triangle — Before → After</p>
              <div className="grid grid-cols-3 gap-4 text-center mb-4">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Real Power P</p>
                  <p className="text-xl font-mono font-bold text-primary">{result.P_kW.toFixed(0)} kW</p>
                  <p className="text-xs text-muted-foreground">(unchanged)</p>
                </div>
                <div className="border-x border-border">
                  <p className="text-xs text-muted-foreground mb-1">Reactive Q — before</p>
                  <p className="text-xl font-mono font-bold text-foreground">{result.Q_before.toFixed(1)} kVAR</p>
                  <p className="text-xs text-muted-foreground">PF = {result.PF_current.toFixed(3)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Reactive Q — after</p>
                  <p className="text-xl font-mono font-bold text-emerald-400">{result.Q_after.toFixed(1)} kVAR</p>
                  <p className="text-xs text-muted-foreground">PF = {result.PF_target.toFixed(2)}</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Apparent kVA — before</p>
                  <p className="font-mono font-bold text-foreground">{result.S_before.toFixed(1)} kVA</p>
                </div>
                <div className="border-x border-border">
                  <p className="text-xs text-muted-foreground mb-1">Apparent kVA — after</p>
                  <p className="font-mono font-bold text-foreground">{result.S_after.toFixed(1)} kVA</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">kVA reduction</p>
                  <p className="font-mono font-bold text-emerald-400">{(result.S_before - result.S_after).toFixed(1)} kVA saved</p>
                </div>
              </div>
            </div>

            {/* Capacitor bank */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-yellow-400/30 bg-yellow-400/5 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Required Capacitor Bank</p>
                <p className="text-2xl font-mono font-bold text-yellow-400">{result.kvar_needed} kVAR</p>
                <p className="text-xs text-muted-foreground mt-1">Next standard size: <strong className="text-foreground">{result.kvar_standard} kVAR</strong></p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Capacitance per Phase</p>
                <p className="text-2xl font-mono font-bold text-foreground">{result.cap_uF} μF</p>
                <p className="text-xs text-muted-foreground mt-1">Wye-connected per phase, {result.voltage}V L-L, {result.freq} Hz</p>
              </div>
              <div className="rounded-xl border border-border bg-card p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Line Current — Before</p>
                <p className="text-2xl font-mono font-bold text-foreground">{result.current_amps_before} A</p>
              </div>
              <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/5 p-4">
                <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Line Current — After</p>
                <p className="text-2xl font-mono font-bold text-emerald-400">{result.current_amps_after} A</p>
                <p className="text-xs text-muted-foreground mt-1">−{(result.current_amps_before - result.current_amps_after).toFixed(1)} A reduction</p>
              </div>
            </div>

            {result.monthly_savings_est > 0 && (
              <div className="rounded-xl border border-border bg-card p-4 flex items-start gap-3">
                <DollarSign className="text-primary shrink-0 mt-0.5" size={16}/>
                <div>
                  <p className="text-xs text-muted-foreground uppercase tracking-widest mb-1">Estimated Monthly Savings</p>
                  <p className="text-xl font-mono font-bold text-primary">
                    ${result.monthly_savings_est.toFixed(0)}/month
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">
                    Based on {result.kvar_needed} kVAR reduced × ${demandRate}/kVAR/mo demand rate. Verify against actual utility tariff (Schedule RF, F, or similar). Many utilities penalize below PF 0.90 or above 0.95 reactive demand. Payback on cap bank typically 1–3 years.
                  </p>
                </div>
              </div>
            )}

            <div className="flex gap-2 text-xs text-muted-foreground border border-border rounded-xl p-3">
              <Info size={12} className="shrink-0 mt-0.5"/>
              Assumes lagging (inductive) load corrected with shunt capacitors. Does not account for harmonic distortion — if VFDs or switched-mode loads exceed ~20% of total load, consider detuned filter capacitors to avoid resonance. Verify voltage rating: capacitor bank rated voltage ≥ 1.1 × system voltage.
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-5">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          Equations and standards
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2 mt-2">
            <p><strong className="text-foreground">Power triangle:</strong> S = P/PF; Q = P × tan(arccos(PF)); kVAR = P(tan θ₁ − tan θ₂)</p>
            <p><strong className="text-foreground">Capacitance (wye per phase):</strong> C = kVAR × 10³ / (2π × f × V_LL²) per phase wye-connected. For delta banks, divide by 3: C_delta = kVAR × 10³ / (3 × 2π × f × V_LL²). V in line-to-line volts.</p>
            <p><strong className="text-foreground">Line current:</strong> I = S × 10³ / (√3 × V_LL) for three-phase.</p>
            <p><strong className="text-foreground">Standards:</strong> IEEE 18-2012 (shunt power capacitors), NEMA MG1 (motor PF), ANSI C57.12 (transformer loading improvement). Utility PF penalty clauses per ANSI/NEMA C12 tariff schedules.</p>
          </div>
        )}
      </div>
    </>
  );
}
