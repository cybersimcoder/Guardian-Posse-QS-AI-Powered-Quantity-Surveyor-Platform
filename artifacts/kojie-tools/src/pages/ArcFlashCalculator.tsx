import { useState, useMemo } from "react";
import { Zap, AlertTriangle, Shield, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { useCalcParams } from "@/lib/useCalcParams";
import SaveToProject from "@/components/SaveToProject";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import { bridgeFaultCurrent } from "@/lib/calcDataBridge";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ─── IEEE 1584-2002 + Lee Method (Simplified) ─────────────────────────────
// Primary: Lee method for high-level estimates (NFPA 70E field use)
// E (cal/cm²) = 2.142×10⁶ × V² × Ibf × t / D²
// V in kV, Ibf in kA, t in seconds, D in mm

function calcIncidentEnergy(vLL_kV: number, ibf_kA: number, t_sec: number, D_mm: number): number {
  return (2.142e6 * vLL_kV * vLL_kV * ibf_kA * t_sec) / (D_mm * D_mm);
}
function calcAFB_mm(vLL_kV: number, ibf_kA: number, t_sec: number, ppe0_cal = 1.2): number {
  return Math.sqrt((2.142e6 * vLL_kV * vLL_kV * ibf_kA * t_sec) / ppe0_cal);
}

function ppeCategory(cal: number): { cat: string; label: string; minCal: string; maxCal: string; ppe: string[]; color: string; bg: string; border: string } {
  if (cal < 1.2)  return { cat:"0", label:"PPE Category 0", minCal:"0",   maxCal:"<1.2",  ppe:["Arc-rated clothing 4+ cal/cm² ATPV","Arc-rated face shield"],                                          color:"text-green-400",  bg:"bg-green-950/30",  border:"border-green-800/50" };
  if (cal < 4)    return { cat:"1", label:"PPE Category 1", minCal:"1.2",  maxCal:"<4",    ppe:["Arc-rated shirt & pants (4 cal/cm² min)","Arc-rated face shield","Hard hat","Safety glasses","Gloves"], color:"text-yellow-300", bg:"bg-yellow-950/30", border:"border-yellow-700/50" };
  if (cal < 8)    return { cat:"2", label:"PPE Category 2", minCal:"4",    maxCal:"<8",    ppe:["Arc-rated shirt & pants (8 cal/cm² min)","Arc-rated face shield (8 cal/cm²)","Hard hat","Hearing protection","Leather gloves"], color:"text-orange-400", bg:"bg-orange-950/30", border:"border-orange-700/50" };
  if (cal < 25)   return { cat:"3", label:"PPE Category 3", minCal:"8",    maxCal:"<25",   ppe:["Arc-rated jacket, pants, hood (25 cal/cm² min)","Hard hat","Hearing protection","Leather gloves","Leather work shoes"], color:"text-red-400",    bg:"bg-red-950/30",    border:"border-red-800/50" };
  if (cal < 40)   return { cat:"4", label:"PPE Category 4", minCal:"25",   maxCal:"<40",   ppe:["Arc-rated suit (40 cal/cm² min)","Arc-rated balaclava","Hard hat with arc-rated inserts","Hearing protection","Heavy leather gloves"], color:"text-red-300",    bg:"bg-red-950/40",    border:"border-red-700/60" };
  return             { cat:"DG", label:"DANGER — Do Not Work Energized", minCal:"≥40", maxCal:"—", ppe:["Incident energy exceeds 40 cal/cm²","De-energize the equipment — no PPE rating sufficient","Requires engineering re-evaluation per NFPA 70E 130.5"], color:"text-red-200",    bg:"bg-red-950/60",    border:"border-red-600" };
}

const VOLTAGES = [
  { v: 0.208, label: "208 V (3φ)" }, { v: 0.240, label: "240 V (1φ/3φ)" },
  { v: 0.277, label: "277 V (1φ)" }, { v: 0.480, label: "480 V (3φ)" },
  { v: 0.600, label: "600 V" },      { v: 2.4,   label: "2,400 V" },
  { v: 4.16,  label: "4,160 V" },   { v: 13.8,  label: "13,800 V" },
];

const WORK_DISTANCES: Record<string, number> = {
  'MCC bucket (460mm / 18")': 460,
  'Switchboard (610mm / 24")': 610,
  'Panelboard (455mm / 18")': 455,
  'Open switchgear (910mm / 36")': 910,
  'Cable box (455mm / 18")': 455,
  'Custom': 0,
};

const CLEARING_TIMES: Record<string, number> = {
  "Main breaker — 0.083s (5 cy)": 0.083,
  "Feeder breaker — 0.1s (6 cy)": 0.1,
  "Current-limiting fuse — 0.008s": 0.008,
  "Bus differential relay — 0.05s": 0.05,
  "OCPD 30-cycle — 0.5s": 0.5,
  "Custom (enter seconds)": 0,
};

export default function ArcFlashCalculator() {
  const params = useCalcParams();
  const [voltKey, setVoltKey]   = useState(() => {
    const v = params.voltage;
    return v && VOLTAGES.some(x => String(x.v) === v) ? v : "0.480";
  });
  const [customV, setCustomV]   = useState(() => {
    const v = params.voltage;
    return v && !VOLTAGES.some(x => String(x.v) === v) ? v : "";
  });
  const [ibf,     setIbf]       = useState(params.ibf ?? "");
  const [distKey, setDistKey]   = useState('MCC bucket (460mm / 18")');
  const [customD, setCustomD]   = useState("");
  const [timeKey, setTimeKey]   = useState('Main breaker — 0.083s (5 cy)');
  const [customT, setCustomT]   = useState("");
  const [showRef, setShowRef]   = useState(false);

  const faultBridge = bridgeFaultCurrent.load();

  const vLL = parseFloat(voltKey) || parseFloat(customV) || 0;
  const ibfN = parseFloat(ibf) || 0;
  const D_mm = distKey === "Custom" ? (parseFloat(customD) || 0) : WORK_DISTANCES[distKey];
  const t_sec = timeKey === "Custom (enter seconds)" ? (parseFloat(customT) || 0) : CLEARING_TIMES[timeKey];

  const ready = vLL > 0 && ibfN > 0 && D_mm > 0 && t_sec > 0;

  const results = useMemo(() => {
    if (!ready) return null;
    const E = calcIncidentEnergy(vLL, ibfN, t_sec, D_mm);
    const afb_mm = calcAFB_mm(vLL, ibfN, t_sec);
    const ppe = ppeCategory(E);
    const limitedApproach_mm  = vLL < 0.5 ? 914 : vLL < 1.0 ? 914 : vLL < 5.0 ? 1830 : vLL < 15 ? 2440 : 3050;
    const restrictedApproach_mm = vLL < 0.5 ? 38 : vLL < 1.0 ? 304 : vLL < 5.0 ? 610 : vLL < 15 ? 763 : 1070;
    return { E, afb_mm, ppe, limitedApproach_mm, restrictedApproach_mm };
  }, [ready, vLL, ibfN, D_mm, t_sec]);

  return (
    <>
      <SiteMeta
        title="Arc Flash Calculator — NFPA 70E PPE Category | Incident Energy"
        description="Free arc flash incident energy calculator using the IEEE 1584 / NFPA 70E Lee method. Calculate cal/cm² incident energy, PPE category (0–4), arc flash boundary, and approach limits. Used at ANO, data centers, and nuclear facilities."
        url={`https://kojie.works${BASE_URL}/arc-flash-calculator`}
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Arc Flash Calculator (NFPA 70E)",
          "description": "Free arc flash incident energy and PPE category calculator for electrical engineers. Covers 208V to 13.8kV systems.",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web Browser",
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />

      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div>
          <p className="text-xs font-mono tracking-widest text-primary/70 uppercase mb-1">FREE TOOL · NO LOGIN REQUIRED</p>
          <h1 className="text-4xl font-display font-black text-foreground tracking-tight">Arc Flash Calculator</h1>
          <p className="text-lg font-display text-primary mt-1">NFPA 70E · PPE Category · Incident Energy</p>
          <p className="text-muted-foreground mt-3 leading-relaxed">
            Calculate incident energy (cal/cm²), PPE category, arc flash boundary, and approach distances for any electrical system.
            Uses the IEEE 1584 Lee method — the standard field calculation for NFPA 70E compliance at nuclear facilities, data centers, and industrial plants including ANO.
          </p>
        </div>

        {/* Fault Current → Arc Flash bridge */}
        {faultBridge && !ibfN && (
          <CrossCalcBanner
            tool="Fault Current Calculator"
            detail={`Isc = ${faultBridge.Isc_kA.toFixed(2)} kA at ${faultBridge.voltage_V} V — click Load to pre-fill`}
            storageKey="kojie_bridge_fault_arcflash_dismissed"
            onLoad={() => {
              setIbf(String(faultBridge.Isc_kA.toFixed(3)));
              const kV = faultBridge.voltage_V / 1000;
              const matched = VOLTAGES.find(v => Math.abs(v.v - kV) < 0.001);
              if (matched) setVoltKey(String(matched.v));
              else setCustomV(String(kV));
            }}
          />
        )}

        {/* Inputs */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-5">
          <h2 className="text-xs font-mono tracking-widest text-muted-foreground uppercase">System Parameters</h2>

          {/* Voltage */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">System Voltage</label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {VOLTAGES.map(v => (
                <button key={String(v.v)} onClick={() => setVoltKey(String(v.v))}
                  className={`py-2 px-3 rounded-lg text-xs font-mono border transition-colors ${voltKey === String(v.v) ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {v.label}
                </button>
              ))}
            </div>
          </div>

          {/* Fault Current */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">3-Phase Bolted Fault Current (kA)</label>
            <input type="number" step="0.1" value={ibf} onChange={e => setIbf(e.target.value)}
              placeholder="e.g. 20 kA"
              className="w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            <p className="text-xs text-muted-foreground/60 mt-1">Available from transformer kVA + %Z. Use the Fault Current Calculator to compute this.</p>
          </div>

          {/* Working Distance */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Working Distance</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.keys(WORK_DISTANCES).map(k => (
                <button key={k} onClick={() => setDistKey(k)}
                  className={`py-2 px-3 rounded-lg text-xs text-left border transition-colors ${distKey === k ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {k}
                </button>
              ))}
            </div>
            {distKey === "Custom" && (
              <input type="number" value={customD} onChange={e => setCustomD(e.target.value)}
                placeholder="Distance in mm"
                className="mt-2 w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            )}
          </div>

          {/* Clearing Time */}
          <div>
            <label className="block text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Arcing Time / OCPD Clearing Time</label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {Object.keys(CLEARING_TIMES).map(k => (
                <button key={k} onClick={() => setTimeKey(k)}
                  className={`py-2 px-3 rounded-lg text-xs text-left border transition-colors ${timeKey === k ? "bg-primary text-primary-foreground border-primary" : "border-border text-muted-foreground hover:border-primary/50"}`}>
                  {k}
                </button>
              ))}
            </div>
            {timeKey === "Custom (enter seconds)" && (
              <input type="number" step="0.001" value={customT} onChange={e => setCustomT(e.target.value)}
                placeholder="Time in seconds"
                className="mt-2 w-full bg-input border border-border rounded-lg px-4 py-3 text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            )}
          </div>
        </div>

        {/* Results */}
        {results && (
          <div className={`rounded-xl border p-5 space-y-5 ${results.ppe.bg} ${results.ppe.border}`}>
            <div className="flex items-center gap-3">
              {results.ppe.cat === "DG" ? <AlertTriangle className="w-6 h-6 text-red-300" /> : <Shield className={`w-6 h-6 ${results.ppe.color}`} />}
              <div>
                <div className={`text-2xl font-display font-black ${results.ppe.color}`}>{results.ppe.label}</div>
                <div className="text-xs text-muted-foreground font-mono">{results.ppe.minCal} – {results.ppe.maxCal} cal/cm² range</div>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="bg-background/60 rounded-lg p-4 text-center">
                <div className={`text-3xl font-display font-black ${results.ppe.color}`}>{results.E.toFixed(2)}</div>
                <div className="text-xs text-muted-foreground mt-1 font-mono">cal/cm² Incident Energy</div>
              </div>
              <div className="bg-background/60 rounded-lg p-4 text-center">
                <div className="text-3xl font-display font-black text-foreground">{(results.afb_mm / 1000).toFixed(2)} <span className="text-sm font-normal">m</span></div>
                <div className="text-xs text-muted-foreground mt-1 font-mono">Arc Flash Boundary</div>
              </div>
              <div className="bg-background/60 rounded-lg p-4 text-center col-span-2 sm:col-span-1">
                <div className="text-3xl font-display font-black text-foreground">{(results.limitedApproach_mm / 1000).toFixed(2)} <span className="text-sm font-normal">m</span></div>
                <div className="text-xs text-muted-foreground mt-1 font-mono">Limited Approach Boundary</div>
              </div>
            </div>

            <div>
              <div className="text-xs font-mono tracking-widest text-muted-foreground uppercase mb-2">Required PPE</div>
              <ul className="space-y-1">
                {results.ppe.ppe.map((p, i) => (
                  <li key={i} className={`text-sm flex items-start gap-2 ${results.ppe.color}`}>
                    <Zap className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />{p}
                  </li>
                ))}
              </ul>
            </div>

            <p className="text-xs text-muted-foreground/60">
              Calculated using IEEE 1584 Lee method: E = 2.142×10⁶ × V² × I × t / D² — conservative field estimate.
              For full arc flash study, use IEEE 1584-2018 with software analysis. This tool is for planning and awareness only; do not substitute for a formal arc flash hazard analysis.
            </p>

            <SaveToProject
              tool="arc-flash-calculator"
              toolLabel="Arc Flash Calculator"
              inputs={{ voltage_kV: vLL, fault_kA: ibfN, distance_mm: D_mm, clearTime_s: t_sec }}
              outputs={{ incidentEnergy_cal: results.E, ppeCat: results.ppe.cat, afb_m: +(results.afb_mm / 1000).toFixed(2) }}
              resultSummary={`${results.ppe.label} — ${results.E.toFixed(2)} cal/cm²`}
            />
          </div>
        )}

        {/* Reference */}
        <div className="bg-card border border-border rounded-xl overflow-hidden">
          <button onClick={() => setShowRef(!showRef)} className="w-full flex items-center justify-between px-5 py-4 text-sm font-semibold text-foreground hover:bg-white/5 transition-colors">
            <div className="flex items-center gap-2"><Shield className="w-4 h-4 text-primary" /> NFPA 70E PPE Category Reference</div>
            {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          {showRef && (
            <div className="px-5 pb-5 border-t border-border space-y-4 mt-4">
              <table className="w-full text-xs font-mono">
                <thead><tr className="text-muted-foreground border-b border-border">
                  <th className="text-left py-2 pr-3">Cat</th><th className="text-left py-2 pr-3">cal/cm²</th><th className="text-left py-2">Minimum PPE</th>
                </tr></thead>
                <tbody className="divide-y divide-border/50 text-muted-foreground">
                  <tr><td className="py-2 pr-3 text-green-400 font-bold">0</td><td className="py-2 pr-3">&lt;1.2</td><td className="py-2">Arc-rated FR clothing, face shield</td></tr>
                  <tr><td className="py-2 pr-3 text-yellow-300 font-bold">1</td><td className="py-2 pr-3">1.2–4</td><td className="py-2">4 cal/cm² rated shirt + pants, face shield</td></tr>
                  <tr><td className="py-2 pr-3 text-orange-400 font-bold">2</td><td className="py-2 pr-3">4–8</td><td className="py-2">8 cal/cm² arc suit, hearing protection</td></tr>
                  <tr><td className="py-2 pr-3 text-red-400 font-bold">3</td><td className="py-2 pr-3">8–25</td><td className="py-2">25 cal/cm² jacket + pants + hood</td></tr>
                  <tr><td className="py-2 pr-3 text-red-300 font-bold">4</td><td className="py-2 pr-3">25–40</td><td className="py-2">40 cal/cm² arc suit, heavy leather gloves</td></tr>
                  <tr><td className="py-2 pr-3 text-red-200 font-bold">—</td><td className="py-2 pr-3">&gt;40</td><td className="py-2 text-red-300">DANGER — De-energize before approach</td></tr>
                </tbody>
              </table>
              <p className="text-xs text-muted-foreground">Source: NFPA 70E-2021 Table 130.7(C)(15)(c). Consult a licensed electrical engineer for site-specific arc flash studies per IEEE 1584-2018.</p>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
