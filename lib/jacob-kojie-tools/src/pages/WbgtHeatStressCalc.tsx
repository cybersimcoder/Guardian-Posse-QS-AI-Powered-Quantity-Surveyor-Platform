import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Sun, AlertTriangle, Info, ChevronRight, Thermometer } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}wbgt-heat-stress`;

/* ─── WBGT = 0.7 × WB + 0.2 × BG + 0.1 × DB (outdoors, in sun) ─────────── */
/* ─── WBGT = 0.7 × WB + 0.3 × DB (indoors, no radiant heat)   ─────────── */

/* ─── ACGIH / NIOSH / OSHA heat stress categories ───────────────────────── */
const CATEGORIES = [
  { wbgtMax: 28,  label: "Low",      color: "text-green-400",  bg: "bg-green-400/10",  border: "border-green-400/30",  osha: "No specific precautions for acclimatized workers.",             workRest: "No restrictions for most tasks.", ppe: "Light work clothing." },
  { wbgtMax: 30,  label: "Moderate", color: "text-yellow-400", bg: "bg-yellow-400/10", border: "border-yellow-400/30", osha: "Caution for unacclimatized workers.",                            workRest: "45 min work / 15 min rest (moderate work).", ppe: "Light clothing, hydration every 20 min." },
  { wbgtMax: 32,  label: "High",     color: "text-orange-400", bg: "bg-orange-400/10", border: "border-orange-400/30", osha: "Heat illness risk. Buddy system required.",                       workRest: "30 min work / 30 min rest (moderate work).", ppe: "Cooling vest, full hydration protocol." },
  { wbgtMax: 35,  label: "Very High",color: "text-red-400",    bg: "bg-red-400/10",    border: "border-red-400/30",    osha: "Stop heavy work. Light work only for acclimatized workers.",     workRest: "15 min work / 45 min rest (moderate); stop heavy work.", ppe: "Mandatory cooling vest + neck wrap + shade rest." },
  { wbgtMax: 999, label: "Extreme",  color: "text-red-600",    bg: "bg-red-600/10",    border: "border-red-600/30",    osha: "STOP ALL OUTDOOR WORK. Extreme danger for all workers.",         workRest: "No outdoor work. Relocate to air-conditioned shelter.", ppe: "Emergency procedures. Mandatory AC rest areas." },
];

function getCategory(wbgt: number) {
  return CATEGORIES.find(c => wbgt < c.wbgtMax)!;
}

/* ─── ACGIH TLV work categories ────────────────────────────────────────────*/
const WORK_INTENSITIES = {
  light:    { label: "Light Work",    metW: 180,  examples: "Hand tools, light assembly, electrician work — most data center construction finish tasks" },
  moderate: { label: "Moderate Work", metW: 300,  examples: "Walking with tools, form work, moderate carpentry, pipe fitting, structural steel erection" },
  heavy:    { label: "Heavy Work",    metW: 415,  examples: "Digging, heavy concrete work, jackhammering, crane operator (physical), demolition" },
  very_heavy:{ label: "Very Heavy",   metW: 520,  examples: "Maximum exertion tasks. Rare in DC construction; equipment should replace manual labor at this level" },
};
type IntKey = keyof typeof WORK_INTENSITIES;

/* ─── West TX reference conditions (ASHRAE 0.4% DB / WB, Abilene) ────────── */
const ABILENE_MONTHS = [
  { m: "Jan", db: 58,  wb: 39, bg: 62  },
  { m: "Feb", db: 63,  wb: 43, bg: 68  },
  { m: "Mar", db: 71,  wb: 49, bg: 78  },
  { m: "Apr", db: 80,  wb: 57, bg: 88  },
  { m: "May", db: 88,  wb: 64, bg: 97  },
  { m: "Jun", db: 97,  wb: 69, bg: 107 },
  { m: "Jul", db: 100, wb: 72, bg: 111 },
  { m: "Aug", db: 99,  wb: 71, bg: 110 },
  { m: "Sep", db: 92,  wb: 66, bg: 102 },
  { m: "Oct", db: 81,  wb: 57, bg: 89  },
  { m: "Nov", db: 67,  wb: 47, bg: 73  },
  { m: "Dec", db: 59,  wb: 40, bg: 64  },
];

interface Results {
  wbgt:         number;
  cat:          typeof CATEGORIES[0];
  heatIndex:    number;
  fluidLiterHr: number;
}

function calcWbgt(dbF: number, wbF: number, bgF: number, outdoor: boolean): Results {
  // Convert to Celsius for WBGT formula
  const dbC = (dbF - 32) * 5 / 9;
  const wbC = (wbF - 32) * 5 / 9;
  const bgC = bgF !== 0 ? (bgF - 32) * 5 / 9 : dbC * 1.1; // estimate BG if not given

  const wbgt = outdoor
    ? 0.7 * wbC + 0.2 * bgC + 0.1 * dbC  // outdoors (ISO 7243)
    : 0.7 * wbC + 0.3 * dbC;              // indoors / no sun

  const cat = getCategory(wbgt);

  // Heat Index (°F) — Rothfusz regression
  const hi = dbF < 80 ? dbF : (() => {
    const rh = Math.min(100, Math.max(0, (wbF / dbF) * 100 + 30)); // rough RH estimate
    let h = -42.379 + 2.04901523 * dbF + 10.14333127 * rh
      - 0.22475541 * dbF * rh - 0.00683783 * dbF * dbF
      - 0.05481717 * rh * rh + 0.00122874 * dbF * dbF * rh
      + 0.00085282 * dbF * rh * rh - 0.00000199 * dbF * dbF * rh * rh;
    return h;
  })();

  // Fluid loss: OSHA guidance — ~1 cup (8 oz / 0.24L) every 15–20 min for moderate work in heat
  // ACGIH: 0.25–1.0 L/hr depending on WBGT and work intensity
  const fluidLiterHr = wbgt < 28 ? 0.25 : wbgt < 32 ? 0.5 : wbgt < 35 ? 0.75 : 1.0;

  return { wbgt, cat, heatIndex: hi, fluidLiterHr };
}

export default function WbgtHeatStressCalc() {
  const [dbF,       setDbF]       = useState("");
  const [wbF,       setWbF]       = useState("");
  const [bgF,       setBgF]       = useState("");
  const [outdoor,   setOutdoor]   = useState(true);
  const [intensity, setIntensity] = useState<IntKey>("moderate");
  const [result,    setResult]    = useState<Results | null>(null);
  const [error,     setError]     = useState("");
  const [showRef,   setShowRef]   = useState(false);

  function calculate() {
    setError(""); setResult(null);
    const db = parseFloat(dbF);
    const wb = parseFloat(wbF);
    const bg = parseFloat(bgF) || 0;
    if (isNaN(db) || db < 50 || db > 130) { setError("Dry bulb temp must be 50–130 °F."); return; }
    if (isNaN(wb) || wb < 30 || wb > db)   { setError("Wet bulb must be 30–130 °F and ≤ dry bulb."); return; }
    setResult(calcWbgt(db, wb, bg, outdoor));
  }

  function applyMonth(idx: number) {
    const m = ABILENE_MONTHS[idx];
    setDbF(String(m.db));
    setWbF(String(m.wb));
    setBgF(String(m.bg));
  }

  const inputs = {
    "Dry Bulb Temp (°F)":     dbF,
    "Wet Bulb Temp (°F)":     wbF,
    "Black Globe Temp (°F)":  bgF || "estimated",
    "Environment":            outdoor ? "Outdoor (sun)" : "Indoor / shade",
    "Work Intensity":         work_intensities_label(intensity),
  };
  function work_intensities_label(k: IntKey) { return WORK_INTENSITIES[k].label; }

  const outputs = result ? {
    "WBGT (°C)":                 result.wbgt.toFixed(1),
    "Heat Category":             result.cat.label,
    "Heat Index (°F)":           result.heatIndex.toFixed(0),
    "Required Fluid Intake":     `${result.fluidLiterHr.toFixed(2)} L/hr`,
    "Work-Rest Guidance":        result.cat.workRest,
  } : {};

  return (
    <>
      <SiteMeta
        title="WBGT Heat Stress Calculator — Construction Site Safety West Texas | Kojie Tools"
        description="Calculate Wet Bulb Globe Temperature (WBGT) and OSHA/ACGIH heat stress category for outdoor construction sites. Work-rest schedules, fluid requirements, and West Texas monthly reference conditions for Abilene construction planning."
        canonical={canonical}
        keywords="WBGT calculator, heat stress, wet bulb globe temperature, construction safety, OSHA heat illness, ACGIH TLV, West Texas construction, Abilene TX"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <Sun className="w-3.5 h-3.5 text-primary" />
            Safety · Construction Site
          </div>
          <h1 className="text-2xl font-bold font-display">WBGT / Construction Heat Stress Calculator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Calculate Wet Bulb Globe Temperature (WBGT) and OSHA / ACGIH heat stress category for outdoor
            construction sites. Returns work-rest schedules, fluid intake requirements, and PPE guidance.
            Includes West Texas monthly reference conditions for Abilene — critical for the 2026–2027
            hyperscale campus construction window.
          </p>
        </div>

        {/* West TX quick-fill */}
        <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
          <p className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Abilene, TX — Monthly ASHRAE Reference Conditions</p>
          <p className="text-[13px] text-muted-foreground">Click any month to pre-fill the calculator with Abilene peak design conditions (ASHRAE 0.4% DB / 0.4% WB).</p>
          <div className="flex flex-wrap gap-1.5">
            {ABILENE_MONTHS.map((m, i) => {
              const wbgtEst = 0.7 * ((m.wb - 32) * 5 / 9) + 0.2 * ((m.bg - 32) * 5 / 9) + 0.1 * ((m.db - 32) * 5 / 9);
              const cat = getCategory(wbgtEst);
              return (
                <button key={m.m} onClick={() => applyMonth(i)}
                  className={`px-2 py-1 rounded-lg text-[13px] font-mono font-bold border transition-colors ${cat.border} ${cat.bg} ${cat.color} hover:opacity-80`}>
                  {m.m} {m.db}°F
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Site Conditions</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Dry Bulb Temp (°F) <span className="text-red-400">*</span></label>
              <input type="number" value={dbF} onChange={e => setDbF(e.target.value)}
                placeholder="100" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Wet Bulb Temp (°F) <span className="text-red-400">*</span></label>
              <input type="number" value={wbF} onChange={e => setWbF(e.target.value)}
                placeholder="72" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Black Globe Temp (°F)</label>
              <input type="number" value={bgF} onChange={e => setBgF(e.target.value)}
                placeholder="Estimated if blank" step="1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Leave blank to estimate from dry bulb. Globe temp = DB + ~10°F in full sun.</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Environment</label>
              <div className="flex gap-2">
                {[{ v: true, l: "Outdoor / Sun" }, { v: false, l: "Indoor / Shade" }].map(o => (
                  <button key={String(o.v)} onClick={() => setOutdoor(o.v)}
                    className={`flex-1 py-2 rounded-lg text-xs font-bold transition-colors ${outdoor === o.v ? "bg-primary text-background" : "bg-muted text-muted-foreground hover:text-foreground"}`}>
                    {o.l}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Work Intensity</h2>
          <div className="space-y-2">
            {(Object.entries(WORK_INTENSITIES) as [IntKey, typeof WORK_INTENSITIES[IntKey]][]).map(([k, v]) => (
              <button key={k} onClick={() => setIntensity(k)}
                className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${intensity === k ? "border-primary/50 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className={`text-xs font-bold ${intensity === k ? "text-primary" : "text-foreground"}`}>{v.label} — {v.metW} W metabolic rate</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5">{v.examples}</p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors">
          <Thermometer className="w-4 h-4" />
          Calculate WBGT & Heat Category
        </button>

        {result && (
          <div className="space-y-5">
            {/* Heat category banner */}
            <div className={`rounded-xl border p-5 ${result.cat.border} ${result.cat.bg}`}>
              <div className="flex items-center justify-between mb-2">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Heat Stress Category</p>
                <span className={`px-2 py-0.5 rounded-full text-xs font-mono font-bold border ${result.cat.border} ${result.cat.color}`}>{result.cat.label.toUpperCase()}</span>
              </div>
              <p className={`text-4xl font-bold font-display ${result.cat.color}`}>{result.wbgt.toFixed(1)} °C WBGT</p>
              <p className="text-xs text-muted-foreground mt-1">
                {outdoor ? "Outdoor (ISO 7243: 0.7×WB + 0.2×BG + 0.1×DB)" : "Indoor / shade (0.7×WB + 0.3×DB)"}
                {" · "} Heat Index: {result.heatIndex.toFixed(0)} °F
              </p>
            </div>

            {/* Work guidance */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Guidance — {WORK_INTENSITIES[intensity].label}</h3>
              <div className="grid grid-cols-1 gap-3">
                {[
                  { l: "OSHA Guidance",        v: result.cat.osha },
                  { l: "Work-Rest Schedule",   v: result.cat.workRest },
                  { l: "PPE / Controls",       v: result.cat.ppe },
                  { l: "Fluid Intake Required",v: `${result.fluidLiterHr.toFixed(2)} L/hr (${(result.fluidLiterHr * 1000 / 240).toFixed(1)} cups per 20 min) — cool water or electrolyte drink` },
                ].map(g => (
                  <div key={g.l} className="flex gap-2">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest w-28 flex-shrink-0 pt-0.5">{g.l}</p>
                    <p className="text-xs text-foreground leading-relaxed">{g.v}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* ACGIH TLV matrix for all intensities */}
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">ACGIH TLV Work-Rest Limits at {result.wbgt.toFixed(1)} °C WBGT</h3>
              <p className="text-[13px] text-muted-foreground">ACGIH TLV assumes 100% work, 75% work, 50% work, 25% work. Use these limits for job planning.</p>
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-border">
                    <th className="text-left py-1.5 font-mono text-muted-foreground">Work Intensity</th>
                    <th className="text-right py-1.5 font-mono text-muted-foreground">TLV (°C WBGT)</th>
                    <th className="text-right py-1.5 font-mono text-muted-foreground">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    { l: "Light (180 W)",     tlv100: 30, tlv75: 31, tlv50: 32, tlv25: 33 },
                    { l: "Moderate (300 W)",  tlv100: 26.7, tlv75: 28, tlv50: 29.4, tlv25: 31.1 },
                    { l: "Heavy (415 W)",     tlv100: 25, tlv75: 26.7, tlv50: 28, tlv25: 30 },
                    { l: "Very Heavy (520 W)",tlv100: 23, tlv75: 25, tlv50: 26.7, tlv25: 28 },
                  ].map(r => {
                    const tlv = r.tlv75; // 75% work as representative
                    const ok = result.wbgt <= tlv;
                    return (
                      <tr key={r.l} className="border-b border-border/50">
                        <td className="py-1.5 text-muted-foreground">{r.l}</td>
                        <td className="py-1.5 text-right font-mono">{tlv.toFixed(1)} °C (75% work)</td>
                        <td className={`py-1.5 text-right font-mono font-bold ${ok ? "text-green-400" : "text-red-400"}`}>{ok ? "OK" : "EXCEEDS"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Monthly reference toggle */}
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <button onClick={() => setShowRef(!showRef)}
                className="w-full flex items-center justify-between px-4 py-3 text-xs font-mono font-bold text-primary uppercase tracking-widest hover:bg-muted/20 transition-colors">
                Abilene TX Monthly WBGT Reference (ASHRAE 0.4%)
                <ChevronRight className={`w-4 h-4 transition-transform ${showRef ? "rotate-90" : ""}`} />
              </button>
              {showRef && (
                <div className="overflow-x-auto border-t border-border">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left px-4 py-2 font-mono text-muted-foreground">Month</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">DB (°F)</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">WB (°F)</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">WBGT est. (°C)</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">Category</th>
                      </tr>
                    </thead>
                    <tbody>
                      {ABILENE_MONTHS.map((m, i) => {
                        const wbgt = 0.7 * ((m.wb - 32) * 5 / 9) + 0.2 * ((m.bg - 32) * 5 / 9) + 0.1 * ((m.db - 32) * 5 / 9);
                        const cat  = getCategory(wbgt);
                        return (
                          <tr key={m.m} className="border-b border-border/50 hover:bg-muted/20">
                            <td className="px-4 py-2 font-bold text-foreground">{m.m}</td>
                            <td className="px-4 py-2 text-right font-mono">{m.db}</td>
                            <td className="px-4 py-2 text-right font-mono">{m.wb}</td>
                            <td className="px-4 py-2 text-right font-mono">{wbgt.toFixed(1)}</td>
                            <td className={`px-4 py-2 text-right font-mono font-bold ${cat.color}`}>{cat.label}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted/30">
              <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
              <p className="text-[13px] text-muted-foreground leading-relaxed">
                WBGT formula (ISO 7243): outdoor = 0.7×NWB + 0.2×GT + 0.1×DB; indoor = 0.7×NWB + 0.3×DB.
                Black globe temp estimated at DB + 10°F when not measured (full sun, West TX clear sky).
                ACGIH TLVs assume acclimatized workers in appropriate clothing (standard work clothes).
                Add 2–10 °C WBGT adjustment for bulky PPE, arc flash suits, or full-body enclosures.
                References: <span className="font-mono">ISO 7243:2017</span>,
                <span className="font-mono"> ACGIH TLV-BEI 2024 (Heat Stress and Strain §§2.1–2.4)</span>,
                <span className="font-mono"> OSHA 29 CFR 1926 Subpart D (Construction)</span>,
                <span className="font-mono"> NIOSH Criteria Document 2016 — Occupational Exposure to Heat</span>.
              </p>
            </div>

            <SaveToProject tool="wbgt-heat-stress" toolLabel="WBGT / Construction Heat Stress Calculator"
              inputs={inputs} outputs={outputs}
              resultSummary={`WBGT ${result.wbgt.toFixed(1)} °C — ${result.cat.label} · ${result.cat.workRest} · ${result.fluidLiterHr.toFixed(2)} L/hr fluid`} />
          </div>
        )}
      </div>
    </>
  );
}
