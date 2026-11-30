import { useState } from "react";
import { Wind, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}fan-sizing`;

// Standard motor horsepower ratings (NEMA)
const NEMA_HP = [0.25,0.33,0.5,0.75,1,1.5,2,3,5,7.5,10,15,20,25,30,40,50,60,75,100,125,150,200,250,300,400,500];

function nextNemaHP(bhp: number): number {
  return NEMA_HP.find(h => h >= bhp) ?? bhp * 1.25;
}

// Fan application types with typical efficiency ranges
const FAN_TYPES: Record<string, { label: string; eff_min: number; eff_max: number; desc: string }> = {
  centrifugal_backward: { label: "Centrifugal — Backward-Curved",    eff_min: 0.75, eff_max: 0.88, desc: "Most efficient; non-overloading power curve. HVAC and industrial exhaust." },
  centrifugal_forward:  { label: "Centrifugal — Forward-Curved",     eff_min: 0.55, eff_max: 0.75, desc: "Lower efficiency, compact. Residential/light commercial HVAC." },
  centrifugal_radial:   { label: "Centrifugal — Radial Blade",       eff_min: 0.60, eff_max: 0.75, desc: "Rugged; handles dirty/abrasive air. Industrial process." },
  axial_tube:           { label: "Axial — Tube-Axial",               eff_min: 0.55, eff_max: 0.75, desc: "High flow, low pressure. Ventilation, general air movement." },
  axial_vane:           { label: "Axial — Vane-Axial",               eff_min: 0.65, eff_max: 0.85, desc: "Higher pressure than tube-axial. Ducted HVAC systems." },
  mixed_flow:           { label: "Mixed Flow",                       eff_min: 0.70, eff_max: 0.85, desc: "Between centrifugal and axial. Good for medium pressure/flow." },
  custom:               { label: "Custom (enter efficiency)",        eff_min: 0.40, eff_max: 0.95, desc: "Use if you have manufacturer fan curve efficiency data." },
};

const MOTOR_EFF_TABLE: Record<number, number> = {
  0.25:0.69, 0.33:0.72, 0.5:0.75, 0.75:0.78, 1:0.80, 1.5:0.82, 2:0.84, 3:0.86,
  5:0.875, 7.5:0.895, 10:0.905, 15:0.91, 20:0.915, 25:0.92, 30:0.924, 40:0.93,
  50:0.935, 75:0.941, 100:0.945, 125:0.948, 150:0.95, 200:0.95,
};

interface Result {
  bhp: number;
  motorHP: number;
  mecaHP: number; // NEC 125% service factor for motor selection
  nemaHP: number;
  Ns: number;
  eta_fan: number;
  eta_motor: number;
  // Affinity at speed change
  aff?: { Q2: number; SP2: number; HP2: number; N2: number };
}

export default function FanSizingCalculator() {
  const [CFM, setCFM]       = useState("");
  const [SP,  setSP]        = useState("");       // static pressure, in WG
  const [RPM, setRPM]       = useState("1750");
  const [fanType, setFanType] = useState("centrifugal_backward");
  const [etaFan, setEtaFan] = useState("");      // overrides fan type default
  const [etaMotor, setEtaMotor] = useState("");  // overrides motor table
  const [altRPM, setAltRPM] = useState("");      // affinity law speed
  const [showRef, setShowRef] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const Q   = parseFloat(CFM);
    const sp  = parseFloat(SP);
    const N1  = parseFloat(RPM) || 1750;
    if (!Q || Q <= 0)  { setError("Enter a positive airflow (CFM)"); return; }
    if (!sp || sp <= 0) { setError("Enter a positive static pressure (in WG)"); return; }

    const ft = FAN_TYPES[fanType];
    const eta_f = parseFloat(etaFan) ? parseFloat(etaFan) / 100 : (ft.eff_min + ft.eff_max) / 2;
    if (eta_f <= 0 || eta_f > 1) { setError("Fan efficiency must be between 1–100%"); return; }

    // BHP = CFM × SP(in WG) / (6356 × η_fan) — air horsepower formula
    const bhp      = (Q * sp) / (6356 * eta_f);
    const motorHP  = bhp; // shaft HP needed from motor
    const mecaHP   = motorHP * 1.25; // NEC 125% for continuous duty motor selection

    // Find NEMA motor HP
    const nemaHP   = nextNemaHP(mecaHP);

    // Motor efficiency from table or override
    const eta_m    = parseFloat(etaMotor) ? parseFloat(etaMotor) / 100
      : (MOTOR_EFF_TABLE[nemaHP] ?? 0.91);

    // Specific speed — Ns = N×√Q / SP^0.75 (using SP in in-WG, Q in CFM)
    const Ns = N1 * Math.sqrt(Q) / Math.pow(sp, 0.75);

    // Affinity laws at alt RPM
    let aff: Result["aff"];
    const N2 = parseFloat(altRPM);
    if (N2 > 0 && N1 > 0) {
      const ratio = N2 / N1;
      aff = {
        N2,
        Q2:  parseFloat((Q * ratio).toFixed(0)),
        SP2: parseFloat((sp * ratio * ratio).toFixed(3)),
        HP2: parseFloat((bhp * ratio * ratio * ratio).toFixed(2)),
      };
    }

    setResult({ bhp, motorHP, mecaHP, nemaHP, Ns, eta_fan: eta_f, eta_motor: eta_m, aff });
  }

  return (
    <>
      <SiteMeta
        title="Fan & Blower Sizing Calculator — BHP, Motor HP, Specific Speed, Affinity Laws"
        description="Size fans and blowers: calculate brake horsepower, required motor HP (NEC 125%), specific speed, and affinity law predictions for speed changes."
        canonical={canonical}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>MECHANICAL</span><span className="opacity-40">/</span><span>FLUID &amp; AIR SYSTEMS</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <Wind className="text-amber-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">Fan &amp; Blower Sizing</h1>
            <p className="text-muted-foreground mt-1">
              Brake horsepower, required motor HP (NEC 125% continuous duty), specific speed, motor efficiency, and affinity law predictions for speed changes.
            </p>
          </div>
        </div>

        {/* ── Inputs ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">SYSTEM OPERATING POINT</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Airflow (CFM)</label>
              <input type="number" min="0" step="any" value={CFM} onChange={e => setCFM(e.target.value)}
                placeholder="10000"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Static Pressure (in WG)</label>
              <input type="number" min="0" step="0.1" value={SP} onChange={e => setSP(e.target.value)}
                placeholder="2.5"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Inches water gauge — from duct pressure drop calc</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Fan Speed (RPM)</label>
              <input type="number" min="0" step="1" value={RPM} onChange={e => setRPM(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">FAN TYPE &amp; EFFICIENCY</h2>
          <div>
            <label className="block text-sm font-medium mb-1">Fan Type</label>
            <select value={fanType} onChange={e => setFanType(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
              {Object.entries(FAN_TYPES).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            {fanType && <p className="text-xs text-muted-foreground mt-1">{FAN_TYPES[fanType].desc} Typical efficiency: {Math.round(FAN_TYPES[fanType].eff_min*100)}–{Math.round(FAN_TYPES[fanType].eff_max*100)}%.</p>}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Fan Efficiency Override (%)</label>
              <input type="number" min="1" max="98" step="1" value={etaFan} onChange={e => setEtaFan(e.target.value)}
                placeholder={`${Math.round((FAN_TYPES[fanType].eff_min + FAN_TYPES[fanType].eff_max)/2*100)} (type avg)`}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Leave blank to use fan type average</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Motor Efficiency Override (%)</label>
              <input type="number" min="1" max="99" step="0.1" value={etaMotor} onChange={e => setEtaMotor(e.target.value)}
                placeholder="Auto from NEMA HP"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Leave blank to use NEMA nominal efficiency</p>
            </div>
          </div>
        </div>

        {/* ── Affinity Laws ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-3">AFFINITY LAW — SPEED CHANGE</h2>
          <p className="text-xs text-muted-foreground mb-3">Enter alternate RPM to predict new flow, pressure, and HP at that speed.</p>
          <input type="number" min="0" step="1" value={altRPM} onChange={e => setAltRPM(e.target.value)}
            placeholder="e.g. 1450 RPM"
            className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
        </div>

        <button onClick={calculate}
          className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors mb-5">
          Calculate BHP &amp; Motor Sizing
        </button>

        {error && (
          <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-4 mb-5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {/* Primary results */}
            <div className="rounded-xl border border-primary/30 bg-primary/5 p-6">
              <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">SIZING RESULT</h2>
              <div className="grid grid-cols-2 gap-4 mb-4">
                <div className="bg-black/20 rounded-lg p-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Brake Horsepower</p>
                  <p className="text-3xl font-mono font-bold text-primary">{result.bhp.toFixed(2)}</p>
                  <p className="text-xs text-muted-foreground">BHP at fan shaft</p>
                </div>
                <div className="bg-black/20 rounded-lg p-4 text-center">
                  <p className="text-xs text-muted-foreground mb-1">Required Motor</p>
                  <p className="text-3xl font-mono font-bold text-primary">{result.nemaHP} HP</p>
                  <p className="text-xs text-muted-foreground">NEMA standard (NEC 125% = {result.mecaHP.toFixed(2)} HP min)</p>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-black/20 rounded-lg p-3 text-center">
                  <p className="text-xs text-muted-foreground">Fan η</p>
                  <p className="font-mono font-bold text-foreground">{(result.eta_fan*100).toFixed(1)}%</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3 text-center">
                  <p className="text-xs text-muted-foreground">Motor η</p>
                  <p className="font-mono font-bold text-foreground">{(result.eta_motor*100).toFixed(1)}%</p>
                </div>
                <div className="bg-black/20 rounded-lg p-3 text-center">
                  <p className="text-xs text-muted-foreground">Specific Speed Ns</p>
                  <p className="font-mono font-bold text-foreground">{result.Ns.toFixed(0)}</p>
                </div>
              </div>
              {result.Ns < 1000 && (
                <p className="text-xs text-muted-foreground mt-2">Ns &lt; 1,000 — high-pressure centrifugal application.</p>
              )}
              {result.Ns >= 1000 && result.Ns < 4000 && (
                <p className="text-xs text-muted-foreground mt-2">Ns 1,000–4,000 — mixed-flow or centrifugal range.</p>
              )}
              {result.Ns >= 4000 && (
                <p className="text-xs text-muted-foreground mt-2">Ns &gt; 4,000 — axial fan range. Consider axial design if not already selected.</p>
              )}
            </div>

            {/* Affinity Laws result */}
            {result.aff && (
              <div className="rounded-xl border border-border bg-card p-5">
                <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-3">AFFINITY LAWS — AT {result.aff.N2} RPM</h2>
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Airflow</p>
                    <p className="font-mono font-bold text-primary">{result.aff.Q2.toLocaleString()} CFM</p>
                    <p className="text-xs text-muted-foreground">Q₂ = Q₁ × (N₂/N₁)</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Static Pressure</p>
                    <p className="font-mono font-bold text-primary">{result.aff.SP2.toFixed(3)}" WG</p>
                    <p className="text-xs text-muted-foreground">SP₂ = SP₁ × (N₂/N₁)²</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Brake HP</p>
                    <p className="font-mono font-bold text-primary">{result.aff.HP2} BHP</p>
                    <p className="text-xs text-muted-foreground">HP₂ = HP₁ × (N₂/N₁)³</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mt-4 mb-2">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          Equations &amp; standards reference
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2">
            <p><strong className="text-foreground">BHP:</strong> P = Q × SP / (6356 × η_fan) — Q in CFM, SP in inches WG. 6356 converts to HP.</p>
            <p><strong className="text-foreground">Motor sizing:</strong> NEC 430.22 requires motor to be rated ≥ 125% of BHP/η_motor for continuous duty. Select next larger NEMA standard size.</p>
            <p><strong className="text-foreground">Specific speed:</strong> Ns = N√Q / SP^0.75 — dimensionless parameter describing fan geometry. Axial &gt; 4,000; centrifugal &lt; 4,000.</p>
            <p><strong className="text-foreground">Affinity laws (Fan Laws):</strong> Q₂/Q₁ = N₂/N₁; SP₂/SP₁ = (N₂/N₁)²; HP₂/HP₁ = (N₂/N₁)³. Assumes same fan diameter and air density.</p>
            <p><strong className="text-foreground">Air density:</strong> Assumes standard air at 70°F, 0.075 lb/ft³. Correct BHP for altitude: BHP_alt = BHP × (ρ_alt/0.075).</p>
          </div>
        )}
      </div>
    </>
  );
}
