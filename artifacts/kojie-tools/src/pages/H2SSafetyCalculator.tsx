import { useState } from "react";
import { AlertTriangle, ShieldAlert, Wind, Info, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}h2s-safety-calculator`;

// OSHA 29 CFR 1910.1000 Table Z-2; ACGIH 2024 TLVs; NIOSH Pocket Guide
const THRESHOLDS = [
  { ppm: 0.02,  label: "Odor detection threshold",    note: "Rotten egg odor detectable by most people." },
  { ppm: 1,     label: "ACGIH TLV-TWA",               note: "8-hr time-weighted average ceiling. Hearing damage possible above this with long-term exposure." },
  { ppm: 5,     label: "ACGIH TLV-STEL",              note: "15-min short-term exposure limit. Not to be exceeded." },
  { ppm: 10,    label: "NIOSH REL (10-min ceiling)",  note: "NIOSH ceiling. Nasal/eye irritation. Half-mask APF 10 minimum." },
  { ppm: 20,    label: "OSHA PEL (ceiling)",          note: "OSHA 29 CFR 1910.1000 Table Z-2 ceiling. Full-face SCBA required above this." },
  { ppm: 50,    label: "OSHA 1910.119 action level",  note: "PSM covered process action. Corrosive to mucous membranes. Evacuation plan must be active." },
  { ppm: 100,   label: "IDLH (NIOSH)",                note: "Immediately Dangerous to Life or Health. Olfactory fatigue — you lose smell. Evacuate immediately. Full SCBA required." },
  { ppm: 300,   label: "Rapid unconsciousness",       note: "Loss of consciousness within minutes. Fatal if not removed immediately." },
  { ppm: 1000,  label: "Instant death",               note: "Single breath can be fatal. No PPE provides adequate protection." },
];

// API 505 / H2S zones — PPE matrix
function getZone(ppm: number) {
  if (ppm <= 0)   return null;
  if (ppm < 1)    return { tier: "Zone 0", color: "text-emerald-400", bg: "bg-emerald-400/10 border-emerald-400/30", ppe: "Normal work. Monitor continuously.", action: "Monitor" };
  if (ppm < 10)   return { tier: "Zone 1", color: "text-yellow-400",  bg: "bg-yellow-400/10 border-yellow-400/30",  ppe: "Half-mask air-purifying respirator (APF 10). Buddy system. Continuous monitoring.", action: "APR Required" };
  if (ppm < 50)   return { tier: "Zone 2", color: "text-orange-400",  bg: "bg-orange-400/10 border-orange-400/30",  ppe: "Full-face APR or SCBA. APF 50+. Buddy system. Emergency egress route confirmed.", action: "Full-Face APR / SCBA" };
  if (ppm < 100)  return { tier: "Zone 3", color: "text-red-400",     bg: "bg-red-400/10 border-red-400/30",        ppe: "SCBA (pressure-demand). APF 10,000+. No entry without two-person team + standby rescue.", action: "SCBA Only" };
  return            { tier: "IDLH Zone", color: "text-red-500",       bg: "bg-red-500/15 border-red-500/40",        ppe: "EVACUATE IMMEDIATELY. SCBA pressure-demand. Entry only for rescue — minimum 2 trained responders with backup.", action: "EVACUATE" };
}

// Dilution ventilation: Q = (q × K × 1e6) / TLV
// q = lb/min source rate, K = safety factor (3-10), TLV in ppm
function dilutionCFM(lbPerMin: number, targetPpm: number, K: number): number {
  // Molar mass H2S = 34.08 g/mol; density at STP ≈ 1.521 g/L = 1.521 lb/ft³ ×... 
  // Convert lb/min → ft³/min: 34.08 g/mol / (29 g/mol_air) × 1 → easier: use ppm math
  // Q (CFM) = (source_ft3_per_min × 1e6 × K) / target_ppm
  // 1 lb H2S = 453.6g / 34.08g/mol × 22.4 L/mol = 298.1 L = 10.53 ft³ (at 70°F, 1 atm ~10.82)
  const sourceRateCFM = lbPerMin * 10.82;
  return (sourceRateCFM * 1e6 * K) / targetPpm;
}

// ppm → mg/m³: MW/24.45 × ppm
function ppmToMgM3(ppm: number): number { return (34.08 / 24.45) * ppm; }
// LEL% → ppm
function lelPctToPpm(pct: number): number { return pct * 10000; } // 1% = 10,000 ppm; LEL=4%=40,000ppm

export default function H2SSafetyCalculator() {
  const [ppm, setPpm]         = useState("");
  const [lbMin, setLbMin]     = useState("");
  const [targetPpm, setTargetPpm] = useState("1");
  const [kFactor, setKFactor] = useState("5");
  const [showRef, setShowRef] = useState(false);
  const [units, setUnits]     = useState<"ppm" | "mgm3">("ppm");

  const ppmNum     = parseFloat(ppm)       || 0;
  const lbMinNum   = parseFloat(lbMin)     || 0;
  const targetNum  = parseFloat(targetPpm) || 1;
  const K          = parseFloat(kFactor)   || 5;

  const zone    = getZone(ppmNum);
  const mgM3    = ppmToMgM3(ppmNum);
  const lelPct  = ppmNum / 10000;
  const cfm     = lbMinNum > 0 ? dilutionCFM(lbMinNum, targetNum, K) : 0;

  return (
    <>
      <SiteMeta
        title="H2S Safety Zone Calculator — OSHA / ACGIH / NIOSH Exposure Limits"
        description="Calculate H2S exposure zones (OSHA PEL, ACGIH TLV, IDLH), required PPE level, LEL%, and dilution ventilation CFM for oil & gas operations."
        canonical={canonical}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        {/* Breadcrumb */}
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>OIL &amp; GAS</span>
          <span className="opacity-40">/</span>
          <span>SAFETY</span>
        </nav>

        {/* Header */}
        <div className="flex items-start gap-3 mb-2">
          <ShieldAlert className="text-orange-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">H₂S Safety Zone Calculator</h1>
            <p className="text-muted-foreground mt-1">
              OSHA 29 CFR 1910.1000 · ACGIH TLV-TWA &amp; STEL · NIOSH IDLH · API RP 505 — PPE zone, LEL%, and dilution ventilation sizing.
            </p>
          </div>
        </div>

        {/* Units toggle */}
        <div className="flex gap-2 mt-5 mb-6">
          {(["ppm","mgm3"] as const).map(u => (
            <button
              key={u}
              onClick={() => setUnits(u)}
              className={`px-4 py-1.5 rounded-full text-sm font-medium border transition-colors ${
                units === u ? "bg-primary text-black border-primary" : "border-border text-muted-foreground hover:border-primary/50"
              }`}
            >
              {u === "ppm" ? "ppm (parts per million)" : "mg/m³ (mass concentration)"}
            </button>
          ))}
        </div>

        {/* ── Concentration Input ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">MEASURED CONCENTRATION</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">H₂S Concentration</label>
              <div className="flex gap-2 items-center">
                <input
                  type="number" min="0" step="any"
                  value={ppm}
                  onChange={e => setPpm(e.target.value)}
                  placeholder="0"
                  className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
                />
                <span className="text-sm text-muted-foreground shrink-0">ppm</span>
              </div>
              {ppmNum > 0 && (
                <p className="text-xs text-muted-foreground mt-1">{mgM3.toFixed(2)} mg/m³ · {lelPct.toFixed(3)}% LEL</p>
              )}
            </div>
            <div className="flex flex-col justify-center text-xs text-muted-foreground space-y-1 pl-3 border-l border-border">
              <p>LEL: 4% (40,000 ppm)</p>
              <p>UEL: 44% (440,000 ppm)</p>
              <p>MW: 34.08 g/mol</p>
              <p>SG: 1.19 (heavier than air)</p>
            </div>
          </div>
        </div>

        {/* ── Zone Result ── */}
        {zone && (
          <div className={`rounded-xl border ${zone.bg} p-5 mb-5`}>
            <div className="flex items-center justify-between mb-2">
              <span className={`text-xl font-display font-bold ${zone.color}`}>{zone.tier}</span>
              <span className={`text-xs font-bold tracking-widest px-2 py-1 rounded ${zone.color} bg-black/20`}>{zone.action}</span>
            </div>
            <p className="text-sm">{zone.ppe}</p>
            <div className="mt-3 grid grid-cols-3 gap-3 text-center">
              <div className="bg-black/20 rounded-lg p-2">
                <p className="text-xs text-muted-foreground">Concentration</p>
                <p className={`font-mono font-bold ${zone.color}`}>{ppmNum.toFixed(1)} ppm</p>
              </div>
              <div className="bg-black/20 rounded-lg p-2">
                <p className="text-xs text-muted-foreground">mg/m³</p>
                <p className={`font-mono font-bold ${zone.color}`}>{mgM3.toFixed(2)}</p>
              </div>
              <div className="bg-black/20 rounded-lg p-2">
                <p className="text-xs text-muted-foreground">% of LEL</p>
                <p className={`font-mono font-bold ${zone.color}`}>{lelPct.toFixed(3)}%</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Threshold ladder ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">EXPOSURE THRESHOLD REFERENCE</h2>
          <div className="space-y-2">
            {THRESHOLDS.map(t => {
              const active = ppmNum > 0 && ppmNum >= t.ppm;
              return (
                <div key={t.ppm} className={`flex items-start gap-3 rounded-lg px-3 py-2 transition-colors ${
                  active ? "bg-red-400/10 border border-red-400/30" : "hover:bg-muted/30"
                }`}>
                  <span className={`font-mono text-sm font-bold shrink-0 w-20 ${
                    active ? "text-red-400" : "text-muted-foreground"
                  }`}>{t.ppm >= 1000 ? `${t.ppm/1000}k` : t.ppm} ppm</span>
                  <div>
                    <p className={`text-sm font-medium ${active ? "text-foreground" : "text-muted-foreground"}`}>{t.label}</p>
                    <p className="text-xs text-muted-foreground">{t.note}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Dilution Ventilation ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">DILUTION VENTILATION SIZING</h2>
          <p className="text-xs text-muted-foreground mb-4">
            Q = (source rate × 10⁶ × K) ÷ target ppm — Industrial Ventilation (ACGIH 31st Ed.)
          </p>
          <div className="grid grid-cols-3 gap-4 mb-4">
            <div>
              <label className="block text-xs font-medium mb-1">H₂S Emission Rate (lb/min)</label>
              <input
                type="number" min="0" step="any"
                value={lbMin}
                onChange={e => setLbMin(e.target.value)}
                placeholder="0"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target Concentration (ppm)</label>
              <input
                type="number" min="0.1" step="any"
                value={targetPpm}
                onChange={e => setTargetPpm(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Safety Factor K</label>
              <select
                value={kFactor}
                onChange={e => setKFactor(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary"
              >
                <option value="3">K=3 (predictable release)</option>
                <option value="5">K=5 (typical O&G)</option>
                <option value="7">K=7 (variable conditions)</option>
                <option value="10">K=10 (poor mixing)</option>
              </select>
            </div>
          </div>
          {cfm > 0 && (
            <div className="grid grid-cols-2 gap-4">
              <div className="bg-muted/30 rounded-lg p-4 text-center">
                <p className="text-xs text-muted-foreground mb-1">Required Air Flow</p>
                <p className="text-2xl font-mono font-bold text-primary">{cfm >= 1000 ? `${(cfm/1000).toFixed(2)}k` : cfm.toFixed(0)} CFM</p>
                <p className="text-xs text-muted-foreground">{(cfm * 0.4719).toFixed(0)} L/s</p>
              </div>
              <div className="bg-muted/30 rounded-lg p-4 text-center">
                <p className="text-xs text-muted-foreground mb-1">At K={kFactor} to reach {targetPpm} ppm</p>
                <p className="text-sm text-muted-foreground mt-1">
                  {cfm < 5000 ? "Single HVAC unit may suffice" : cfm < 20000 ? "Multiple HVAC units or forced-draft system" : "Forced-draft dilution system required"}
                </p>
              </div>
            </div>
          )}
        </div>

        {/* ── Reference toggle ── */}
        <button
          onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2"
        >
          {showRef ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          Standards &amp; regulatory basis
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2">
            <p><strong className="text-foreground">OSHA 29 CFR 1910.1000 Table Z-2</strong> — 20 ppm ceiling (general industry).</p>
            <p><strong className="text-foreground">ACGIH TLV-TWA (2024)</strong> — 1 ppm 8-hr TWA; 5 ppm STEL (15 min).</p>
            <p><strong className="text-foreground">NIOSH REL</strong> — 1 ppm (10-min ceiling); IDLH 100 ppm.</p>
            <p><strong className="text-foreground">API RP 505</strong> — H2S contingency planning for petroleum facilities.</p>
            <p><strong className="text-foreground">OSHA 29 CFR 1910.119</strong> — PSM covered processes include H2S ≥ 10,000 lbs on-site.</p>
            <p><strong className="text-foreground">LEL/UEL</strong> — 4% / 44% in air at 68°F. SG = 1.19 (sinks to low areas). Monitor at grade and in confined spaces.</p>
          </div>
        )}

        {/* Warning banner */}
        <div className="mt-6 flex gap-3 text-xs text-yellow-400 bg-yellow-400/5 border border-yellow-400/20 rounded-xl p-4">
          <AlertTriangle size={14} className="shrink-0 mt-0.5" />
          <p>This tool is for planning and reference only. Actual atmospheric monitoring must be performed with calibrated CGI/H2S detector equipment by qualified personnel. Never rely on odor alone — olfactory fatigue causes loss of H₂S odor detection at dangerous concentrations.</p>
        </div>
      </div>
    </>
  );
}
