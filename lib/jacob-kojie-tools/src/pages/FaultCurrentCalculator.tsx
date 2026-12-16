import { useState, useMemo, useEffect } from "react";
import { Zap, ChevronDown, ChevronUp, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import { bridgeFaultCurrent } from "@/lib/calcDataBridge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── Available Fault Current — NEC 110.9 ──────────────────────────────────
// 3-phase: Isc = (kVA × 1000) / (√3 × V_LL × %Z/100)
// 1-phase: Isc = (kVA × 1000) / (V_LN × %Z/100)
// Cable impedance factor: M = 1 / (1 + Z_cable × Isc / (1000 × V × √3))
// Isc_panel = Isc × M

const VOLTAGES_3PH = [208, 240, 480, 600, 2400, 4160, 13800];
const VOLTAGES_1PH = [120, 208, 240];

// Cable impedance (Ω/1000 ft) — copper, PVC conduit
const CABLE_IMP: Record<string, Record<string, number>> = {
  "14 AWG": { cu: 3.14 }, "12 AWG": { cu: 1.98 }, "10 AWG": { cu: 1.24 },
  "8 AWG":  { cu: 0.778 }, "6 AWG": { cu: 0.491 }, "4 AWG": { cu: 0.308 },
  "3 AWG":  { cu: 0.245 }, "2 AWG": { cu: 0.194 }, "1 AWG": { cu: 0.154 },
  "1/0":    { cu: 0.122 }, "2/0": { cu: 0.0967 }, "3/0": { cu: 0.0766 },
  "4/0":    { cu: 0.0608 }, "250 kcmil": { cu: 0.0515 },
  "350 kcmil": { cu: 0.0368 }, "500 kcmil": { cu: 0.0258 },
};

const XFR_KVA_OPTIONS = [15,25,37.5,50,75,100,112.5,150,167,225,300,500,750,1000,1500,2000,2500];
const XFR_Z_OPTIONS = ["1.5","2.0","2.5","3.0","3.5","4.0","4.5","5.0","5.5","6.0","6.5","7.0","8.0"];

function calcIsc3ph(kVA: number, V_LL: number, pctZ: number): number {
  return (kVA * 1000) / (Math.sqrt(3) * V_LL * (pctZ / 100));
}
function calcIsc1ph(kVA: number, V: number, pctZ: number): number {
  return (kVA * 1000) / (V * (pctZ / 100));
}
function calcM(Isc: number, Z_ohm_per_1000ft: number, length_ft: number, V_LL: number, phase: "3ph" | "1ph"): number {
  const Z_total = Z_ohm_per_1000ft * length_ft / 1000 * 2; // there and back = 2× (Ω)
  const V_factor = phase === "3ph" ? Math.sqrt(3) : 1;
  // Isc in amps, Z_total in Ω, V_LL in volts → dimensionally correct (no ×1000)
  return 1 / (1 + Z_total * Isc / (V_LL * V_factor));
}

function ragColor(kA: number): string {
  if (kA >= 65) return "text-red-300";
  if (kA >= 22) return "text-red-400";
  if (kA >= 10) return "text-orange-400";
  if (kA >= 5)  return "text-yellow-400";
  return "text-green-400";
}

export default function FaultCurrentCalculator() {
  const params = useCalcParams();
  const [phase,    setPhase]   = useState<"3ph" | "1ph">(params.phase === "1ph" ? "1ph" : "3ph");
  const [voltage,  setVoltage] = useState(params.voltage ?? "480");
  const [kva,      setKva]     = useState(params.kva ?? "");
  const [pctZ,     setPctZ]    = useState(params.pctz ?? "5.75");
  const [cableAWG, setCableAWG] = useState(params.cableawg ?? "2/0");
  const [cableLen, setCableLen] = useState(params.cablelen ?? "");
  const [showRef,  setShowRef] = useState(false);

  const V = parseFloat(voltage);
  const kvaN = parseFloat(kva);
  const pctZN = parseFloat(pctZ);

  const results = useMemo(() => {
    if (!V || !kvaN || !pctZN || pctZN <= 0) return null;
    const Isc = phase === "3ph" ? calcIsc3ph(kvaN, V, pctZN) : calcIsc1ph(kvaN, V, pctZN);
    const Isc_kA = Isc / 1000;
    let Isc_panel_kA: number | null = null;
    const lenN = parseFloat(cableLen);
    if (cableAWG && lenN > 0) {
      const Z_per_1000ft = CABLE_IMP[cableAWG]?.cu ?? 0;
      if (Z_per_1000ft > 0) {
        const M = calcM(Isc, Z_per_1000ft, lenN, V, phase);
        Isc_panel_kA = Isc_kA * M;
      }
    }
    return { Isc_kA, Isc_panel_kA, V, kvaN, pctZN, phase };
  }, [phase, V, kvaN, pctZN, cableAWG, cableLen]);

  useEffect(() => {
    if (results) {
      bridgeFaultCurrent.save({
        Isc_kA: Number(results.Isc_kA),
        voltage_V: Number(results.V),
        phase: results.phase,
        Isc_panel_kA: Number(results.Isc_panel_kA),
      });
    }
  }, [results]);

  return (
    <>
      <SiteMeta
        title="Available Fault Current Calculator — NEC 110.9 | Short Circuit kA"
        description="Licensed available fault current calculator for 3-phase and single-phase systems. Enter transformer kVA and %Z to find available short circuit current (kA) at the transformer secondary and at downstream panels. NEC 110.9 compliance."
        url={`https://kojie.works${BASE_URL}/fault-current-calculator`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Available Fault Current Calculator",
          "description": "Short circuit available fault current calculator for electrical engineers. Transformer kVA + %Z to kA at secondary and downstream panels.",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Zap className="w-3.5 h-3.5" />
            Precision Tool · Free Access · Pro: Print &amp; Export
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground tracking-tight">Fault Current Calculator</h1>
          <p className="text-lg font-display text-primary">Available Short Circuit Current · NEC 110.9</p>
          <p className="text-muted-foreground mt-1 leading-relaxed text-sm max-w-2xl">
            Calculate available fault current (kA) at the transformer secondary and at any downstream panel.
            Required for NEC 110.9 fault withstand ratings on switchgear, breakers, and bus. Used for every data center switchgear specification and nuclear facility electrical design.
          </p>
        </div>

        {/* Inputs */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Transformer / Source</h2>

          {/* Phase */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">System Phase</label>
            <div className="flex gap-2">
              <button onClick={() => setPhase("3ph")} className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${phase === "3ph" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>3-Phase</button>
              <button onClick={() => setPhase("1ph")} className={`flex-1 py-2 rounded-lg text-sm font-semibold border transition-colors ${phase === "1ph" ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/40"}`}>Single-Phase</button>
            </div>
          </div>

          {/* Voltage */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Secondary Voltage (V)</label>
            <div className="flex flex-wrap gap-2">
              {(phase === "3ph" ? VOLTAGES_3PH : VOLTAGES_1PH).map(v => (
                <button key={v} onClick={() => setVoltage(String(v))}
                  className={`py-2 px-3 rounded-lg text-sm font-mono border transition-colors ${voltage === String(v) ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {v.toLocaleString()} V
                </button>
              ))}
            </div>
          </div>

          {/* kVA */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Transformer kVA</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {XFR_KVA_OPTIONS.map(k => (
                <button key={k} onClick={() => setKva(String(k))}
                  className={`py-1.5 px-3 rounded-lg text-xs font-mono border transition-colors ${kva === String(k) ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {k} kVA
                </button>
              ))}
            </div>
            <input type="number" step="1" value={kva} onChange={e => setKva(e.target.value)}
              placeholder="Or enter custom kVA"
              className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
          </div>

          {/* %Z */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Transformer Impedance (%Z) — from nameplate</label>
            <div className="flex flex-wrap gap-2 mb-3">
              {XFR_Z_OPTIONS.map(z => (
                <button key={z} onClick={() => setPctZ(z)}
                  className={`py-1.5 px-3 rounded-lg text-xs font-mono border transition-colors ${pctZ === z ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {z}%
                </button>
              ))}
            </div>
            <input type="number" step="0.01" value={pctZ} onChange={e => setPctZ(e.target.value)}
              placeholder="e.g. 5.75"
              className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            <p className="text-xs text-muted-foreground/60 mt-1">Typical: 2–5.75% for distribution transformers. Found on transformer nameplate.</p>
          </div>
        </div>

        {/* Cable to Panel (optional) */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Cable to Downstream Panel <span className="text-muted-foreground/40 normal-case font-normal">(optional)</span></h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Main Feed Cable Size (copper)</label>
              <select value={cableAWG} onChange={e => setCableAWG(e.target.value)}
                className="w-full bg-card border border-border rounded-lg px-4 py-3 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-primary/50">
                {Object.keys(CABLE_IMP).map(awg => <option key={awg} value={awg}>{awg}</option>)}
              </select>
            </div>
            <div>
              <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">One-Way Cable Length (feet)</label>
              <input type="number" step="1" value={cableLen} onChange={e => setCableLen(e.target.value)}
                placeholder="e.g. 150 ft"
                className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
          </div>
        </div>

        {/* Results */}
        {results && (
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">Available Fault Current</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="bg-background rounded-xl p-5 text-center">
                <div className="text-xs font-mono text-muted-foreground mb-2 uppercase">At Transformer Secondary</div>
                <div className={`text-4xl font-display font-black ${ragColor(results.Isc_kA)}`}>{results.Isc_kA.toFixed(2)}</div>
                <div className="text-lg text-muted-foreground font-mono">kA</div>
                <div className="text-xs text-muted-foreground/60 mt-2">{(results.Isc_kA * 1000).toFixed(0)} A</div>
              </div>
              {results.Isc_panel_kA !== null && (
                <div className="bg-background rounded-xl p-5 text-center">
                  <div className="text-xs font-mono text-muted-foreground mb-2 uppercase">At Downstream Panel</div>
                  <div className={`text-4xl font-display font-black ${ragColor(results.Isc_panel_kA)}`}>{results.Isc_panel_kA.toFixed(2)}</div>
                  <div className="text-lg text-muted-foreground font-mono">kA</div>
                  <div className="text-xs text-muted-foreground/60 mt-2">After {parseFloat(cableLen).toFixed(0)} ft {cableAWG} Cu</div>
                </div>
              )}
            </div>

            {results.Isc_kA >= 22 && (
              <div className="flex items-start gap-2 text-sm text-orange-300 bg-orange-950/30 border border-orange-800/50 rounded-lg p-3">
                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span>Fault current exceeds 22 kA — verify switchgear and breaker AIC (ampere interrupting capacity) ratings. NEC 110.9 requires all overcurrent devices have adequate interrupting capacity.</span>
              </div>
            )}

            <div className="text-xs text-muted-foreground/60 space-y-1">
              <p>Formula ({results.phase === "3ph" ? "3-phase" : "single-phase"}): Isc = {results.phase === "3ph" ? `(${results.kvaN} kVA × 1000) / (√3 × ${results.V} V × ${results.pctZN}%)` : `(${results.kvaN} kVA × 1000) / (${results.V} V × ${results.pctZN}%)`} = {results.Isc_kA.toFixed(2)} kA</p>
              <p>Assumes unlimited utility (infinite bus) at transformer primary. Consult utility for available primary fault current for precise calculation.</p>
            </div>

            <SaveToProject
              tool="fault-current-calculator"
              toolLabel="Fault Current Calculator"
              inputs={{ voltage_V: results.V, kva: results.kvaN, pctZ: results.pctZN, phase: results.phase, cableAWG, cableLen }}
              outputs={{ Isc_kA: +results.Isc_kA.toFixed(3), Isc_panel_kA: results.Isc_panel_kA !== null ? +results.Isc_panel_kA.toFixed(3) : null }}
              resultSummary={`${results.Isc_kA.toFixed(2)} kA at secondary${results.Isc_panel_kA !== null ? ` · ${results.Isc_panel_kA.toFixed(2)} kA at panel` : ""}`}
            />
          </div>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-foreground/5 transition-colors">
            <div className="flex items-center gap-2"><Zap className="w-4 h-4 text-primary" /> Typical %Z and AIC Rating Reference</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border mt-4 space-y-4">
              <div>
                <p className="text-xs text-muted-foreground mb-2 font-semibold">Typical Transformer %Z (ANSI C57.12)</p>
                <table className="w-full text-xs font-mono">
                  <thead><tr className="text-muted-foreground border-b border-border"><th className="text-left py-2 pr-4">kVA</th><th className="text-left py-2">Typical %Z</th></tr></thead>
                  <tbody className="divide-y divide-border/50 text-muted-foreground">
                    {[["≤ 225 kVA","2.0 – 3.0%"],["300 – 750 kVA","3.0 – 5.75%"],["1000 – 2500 kVA","4.0 – 6.0%"],["≥ 2500 kVA","5.5 – 8.0%"]].map(r => (
                      <tr key={r[0]}><td className="py-1.5 pr-4 text-foreground">{r[0]}</td><td className="py-1.5">{r[1]}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div>
                <p className="text-xs text-muted-foreground mb-2 font-semibold">Typical Breaker AIC Ratings</p>
                <table className="w-full text-xs font-mono">
                  <thead><tr className="text-muted-foreground border-b border-border"><th className="text-left py-2 pr-4">Type</th><th className="text-left py-2">AIC Rating</th></tr></thead>
                  <tbody className="divide-y divide-border/50 text-muted-foreground">
                    {[["Residential 120/240V","10 kA"],["Commercial panel 480V","14–22 kA"],["MCC bucket 480V","18–65 kA"],["Switchgear 480V","65–85 kA"],["Medium voltage 4.16kV","28–50 kA"]].map(r => (
                      <tr key={r[0]}><td className="py-1.5 pr-4 text-foreground">{r[0]}</td><td className="py-1.5">{r[1]}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
