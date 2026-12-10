import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";
import { Zap, AlertTriangle, Info, ChevronRight, BatteryCharging } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}bess-sizing`;

/* ─── Battery chemistry data ──────────────────────────────────────────────── */
const CHEMISTRIES = {
  lfp: {
    label: "LFP — Lithium Iron Phosphate",
    whPerKg: 140, cycleLife: 4500, rte: 92, dodMax: 90, degradPct: 2.0,
    dollarPerKwh: 280, containerMwh: 2.5,
    notes: "Preferred for data center & grid-scale. Thermally stable, no thermal runaway. Dominant chemistry 2023–2025.",
  },
  nmc: {
    label: "NMC — Nickel Manganese Cobalt",
    whPerKg: 185, cycleLife: 2000, rte: 95, dodMax: 85, degradPct: 3.0,
    dollarPerKwh: 320, containerMwh: 3.0,
    notes: "Higher energy density than LFP. Better for space-constrained sites. Higher thermal risk; requires active cooling.",
  },
  nas: {
    label: "NaS — Sodium Sulfur",
    whPerKg: 115, cycleLife: 2500, rte: 80, dodMax: 90, degradPct: 1.5,
    dollarPerKwh: 400, containerMwh: 2.0,
    notes: "Operates at 300°C. Excellent for long-duration (≥ 4 hr). Lower cycle efficiency; suits baseload shifting.",
  },
  vrfb: {
    label: "VRFB — Vanadium Redox Flow",
    whPerKg: 25,  cycleLife: 20000, rte: 78, dodMax: 100, degradPct: 0.5,
    dollarPerKwh: 550, containerMwh: 2.0,
    notes: "Near-unlimited cycle life. Full DoD with no degradation. High upfront cost; ideal for 6–12 hr long-duration backup.",
  },
  lead: {
    label: "VRLA — Valve-Regulated Lead Acid",
    whPerKg: 40,  cycleLife: 500,   rte: 82, dodMax: 50, degradPct: 8.0,
    dollarPerKwh: 180, containerMwh: 1.0,
    notes: "Lowest upfront cost. Heaviest per kWh. Short cycle life. Suitable only for short-duration UPS bridge (< 30 min).",
  },
};

type ChemKey = keyof typeof CHEMISTRIES;

/* ─── Container unit sizes (MWh nominal) ─────────────────────────────────── */
const CONTAINER_SIZES = [1.0, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0];

/* ─── Standard inverter / PCS sizes (MW) ─────────────────────────────────── */
const INVERTER_MW = [0.25, 0.5, 1.0, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0, 10.0];
function nearestInverter(mw: number) {
  return INVERTER_MW.find(s => s >= mw) ?? Math.ceil(mw);
}

/* ─── Results ─────────────────────────────────────────────────────────────── */
interface Results {
  usableMwh:       number;
  nameplateMwh:    number;
  cRate:           number;
  peakPowerMw:     number;
  inverterMw:      number;
  containerOptions: { size: number; count: number; countR: number; acres: number }[];
  weightTons:      number;
  capexM:          number;
  capexPerKw:      number;
  yr10DegradPct:   number;
  rte:             number;
  annualLoss:      number; // MWh lost to RTE
}

function calcBess(
  loadKw: number, durationHr: number,
  chem: ChemKey, customDod: number, safetyPct: number
): Results {
  const ch           = CHEMISTRIES[chem];
  const dodFrac      = Math.min(customDod, ch.dodMax) / 100;
  const safetyFrac   = 1 + safetyPct / 100;

  // Usable energy = load × duration (kWh)
  const usableKwh    = loadKw * durationHr * safetyFrac;
  const usableMwh    = usableKwh / 1000;

  // Nameplate = usable / DoD (the battery must hold more than you'll actually discharge)
  const nameplateMwh = usableMwh / dodFrac;

  // C-rate = peak power (kW) / nameplate energy (kWh)
  const peakPowerMw  = loadKw / 1000;
  const cRate        = peakPowerMw / nameplateMwh; // C (1/hr)

  // Inverter (PCS) sizing
  const inverterMw   = nearestInverter(peakPowerMw);

  // Container options
  const containerOptions = CONTAINER_SIZES.map(size => {
    const count  = Math.ceil(nameplateMwh / size);
    const countR = count + 1;                       // N+1
    // Footprint: ~40 ft × 8 ft per container + spacing → ~500 sq ft per container
    const acresN = (count * 500) / 43560;
    return { size, count, countR, acres: acresN };
  });

  // System weight: nameplate MWh / energy density → metric tons
  const weightKg   = (nameplateMwh * 1000 / ch.whPerKg) * 1000; // kg total (nameplate kWh / Wh/kg)
  const weightTons = weightKg / 1000;                            // metric tons

  // CapEx estimate: $/kWh × nameplate kWh (2024 utility-scale installed cost)
  const capexM     = (ch.dollarPerKwh * nameplateMwh * 1000) / 1_000_000;
  const capexPerKw = (capexM * 1_000_000) / (peakPowerMw * 1000);

  // 10-year capacity degradation
  const yr10DegradPct = Math.min(ch.degradPct * 10, 40);

  // Annual energy loss due to round-trip efficiency
  // Assuming 1 full cycle/day: (1 - RTE) × usable MWh × 365
  const annualLoss = (1 - ch.rte / 100) * usableMwh * 365;

  return {
    usableMwh, nameplateMwh, cRate, peakPowerMw, inverterMw,
    containerOptions, weightTons, capexM, capexPerKw,
    yr10DegradPct, rte: ch.rte, annualLoss,
  };
}

/* ─── Component ──────────────────────────────────────────────────────────── */
export default function BessSizingCalculator() {
  const [loadKw,     setLoadKw]    = useState("");
  const [durationHr, setDuration]  = useState("4");
  const [chem,       setChem]      = useState<ChemKey>("lfp");
  const [customDod,  setCustomDod] = useState("");
  const [safetyPct,  setSafety]    = useState("10");
  const [result,     setResult]    = useState<Results | null>(null);
  const [error,      setError]     = useState("");

  const ch = CHEMISTRIES[chem];

  function calculate() {
    setError(""); setResult(null);
    const lk  = parseFloat(loadKw);
    const dur = parseFloat(durationHr);
    const dod = parseFloat(customDod) || ch.dodMax;
    const sf  = parseFloat(safetyPct) || 10;

    if (isNaN(lk) || lk <= 0)        { setError("Enter a valid peak demand load (kW)."); return; }
    if (isNaN(dur) || dur <= 0)       { setError("Backup duration must be > 0 hours."); return; }
    if (dod <= 0 || dod > ch.dodMax)  { setError(`DoD for ${ch.label.split(" ")[0]} must be 1–${ch.dodMax}%.`); return; }

    setResult(calcBess(lk, dur, chem, dod, sf));
  }

  const inputs = {
    "Peak Demand (kW)":         loadKw,
    "Backup Duration (hr)":     durationHr,
    "Battery Chemistry":        ch.label,
    "Depth of Discharge (%)":   customDod || String(ch.dodMax),
    "Safety Margin (%)":        safetyPct,
  };
  const outputs = result ? {
    "Usable Energy (MWh)":        result.usableMwh.toFixed(2),
    "Nameplate Capacity (MWh)":   result.nameplateMwh.toFixed(2),
    "Peak Power Required (MW)":   result.peakPowerMw.toFixed(2),
    "Nearest PCS Size (MW)":      result.inverterMw,
    "C-Rate":                     result.cRate.toFixed(3),
    "System Weight (metric tons)":result.weightTons.toFixed(0),
    "CapEx Estimate ($M)":        result.capexM.toFixed(1),
    "CapEx per kW ($)":           result.capexPerKw.toFixed(0),
    "10-yr Capacity Degradation":  `${result.yr10DegradPct.toFixed(0)}%`,
    "Round-Trip Efficiency":       `${result.rte}%`,
  } : {};

  const fmt = (n: number, dec = 0) => n.toLocaleString(undefined, { maximumFractionDigits: dec, minimumFractionDigits: dec });

  return (
    <>
      <SiteMeta
        title="BESS Sizing Calculator — Battery Energy Storage for Data Centers | Kojie Tools"
        description="Size battery energy storage systems (BESS) for hyperscale data centers. LFP, NMC, NaS, VRFB, VRLA chemistries. Calculates usable MWh, nameplate capacity, C-rate, container count, CapEx, and 10-year degradation."
        canonical={canonical}
        keywords="BESS sizing, battery storage calculator, LFP, NMC, energy storage, data center UPS, MWh sizing, C-rate, DoD, round-trip efficiency, hyperscale"
      />
      <div className="max-w-3xl mx-auto px-4 py-10 space-y-8">
        <div className="space-y-2">
          <div className="flex items-center gap-2 text-xs font-mono text-muted-foreground uppercase tracking-widest">
            <BatteryCharging className="w-3.5 h-3.5 text-primary" />
            Data Center · Power Infrastructure
          </div>
          <h1 className="text-2xl font-bold font-display">BESS Sizing Calculator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">
            Size a Battery Energy Storage System for self-contained data center power — on-site backup,
            peak shaving, or grid-islanding. Covers LFP, NMC, NaS, Vanadium Flow, and VRLA chemistries.
            Calculates usable and nameplate energy, C-rate, container count, CapEx, and 10-year degradation.
            Built for hyperscale AI campus planning at 100 MW+ scale.
          </p>
        </div>

        {/* Section 1 — Power & Duration */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">1 · Load & Duration</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Peak Demand (kW) <span className="text-red-400">*</span></label>
              <input type="number" value={loadKw} onChange={e => setLoadKw(e.target.value)}
                placeholder="e.g. 336000 for 336 MW"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Full facility load — IT + mechanical + lighting</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Backup Duration (hours) <span className="text-red-400">*</span></label>
              <input type="number" value={durationHr} onChange={e => setDuration(e.target.value)}
                placeholder="4" step="0.5" min="0.1"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">UPS bridge: 0.17 hr · Peak shave: 1–4 hr · Grid outage: 4–8 hr</p>
            </div>
          </div>
        </div>

        {/* Section 2 — Chemistry */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">2 · Battery Chemistry</h2>
          <div className="grid grid-cols-1 gap-2">
            {(Object.entries(CHEMISTRIES) as [ChemKey, typeof ch][]).map(([k, v]) => (
              <button key={k} onClick={() => setChem(k)}
                className={`text-left px-3 py-3 rounded-xl border transition-colors ${chem === k ? "border-primary/50 bg-primary/8" : "border-border bg-card/50 hover:border-primary/20"}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1">
                    <p className={`text-xs font-bold ${chem === k ? "text-primary" : "text-foreground"}`}>{v.label}</p>
                    <p className="text-[13px] text-muted-foreground mt-0.5 leading-snug">{v.notes}</p>
                  </div>
                  <div className="flex-shrink-0 text-right">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase">Cycle life</p>
                    <p className="text-xs font-bold text-foreground font-mono">{v.cycleLife.toLocaleString()}</p>
                  </div>
                </div>
                <div className="flex gap-4 mt-2">
                  {[
                    { l: "RTE", v: `${v.rte}%` },
                    { l: "Max DoD", v: `${v.dodMax}%` },
                    { l: "Energy density", v: `${v.whPerKg} Wh/kg` },
                    { l: "Installed cost", v: `~$${v.dollarPerKwh}/kWh` },
                  ].map(t => (
                    <div key={t.l}>
                      <p className="text-[13px] font-mono text-muted-foreground uppercase">{t.l}</p>
                      <p className="text-[13px] font-bold text-foreground">{t.v}</p>
                    </div>
                  ))}
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Section 3 — Design Parameters */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-4">
          <h2 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">3 · Design Parameters</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Depth of Discharge (%)</label>
              <input type="number" value={customDod} onChange={e => setCustomDod(e.target.value)}
                placeholder={String(ch.dodMax)} step="5" min="20" max={ch.dodMax}
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Max for {chem.toUpperCase()}: {ch.dodMax}% · Leave blank to use chemistry default</p>
            </div>
            <div>
              <label className="block text-xs text-muted-foreground mb-1">Safety / Capacity Reserve (%)</label>
              <input type="number" value={safetyPct} onChange={e => setSafety(e.target.value)}
                placeholder="10" step="5" min="0" max="50"
                className="w-full bg-input border border-border rounded-lg px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:ring-2 focus:ring-primary/50" />
              <p className="text-[13px] text-muted-foreground mt-0.5">Extra capacity added for degradation margin · 10–20% typical</p>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/5 text-red-400 text-sm">
            <AlertTriangle className="w-4 h-4 flex-shrink-0" />{error}
          </div>
        )}

        <button onClick={calculate}
          className="w-full flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-primary text-background font-bold text-sm hover:bg-primary/90 transition-colors">
          <Zap className="w-4 h-4" />
          Size BESS System
        </button>

        {result && (() => {
          const recContainer = result.containerOptions.find(c => c.count <= 30) ?? result.containerOptions[result.containerOptions.length - 1];
          return (
            <div className="space-y-5">
              {/* Top metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  { label: "Usable Energy",    val: `${result.usableMwh.toFixed(1)} MWh`,   sub: "Deliverable to load" },
                  { label: "Nameplate",         val: `${result.nameplateMwh.toFixed(1)} MWh`, sub: `At ${customDod || ch.dodMax}% DoD` },
                  { label: "Peak Power",        val: `${result.peakPowerMw.toFixed(1)} MW`,  sub: `PCS: ${result.inverterMw} MW` },
                  { label: "C-Rate",            val: `${result.cRate.toFixed(3)}C`,           sub: result.cRate < 0.5 ? "Long-duration" : result.cRate < 1 ? "Standard" : "High-power" },
                ].map(c => (
                  <div key={c.label} className="rounded-xl border border-border bg-card/60 p-3 text-center">
                    <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-1">{c.label}</p>
                    <p className="text-xl font-bold text-primary font-display">{c.val}</p>
                    <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                  </div>
                ))}
              </div>

              {/* CapEx & Physical */}
              <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">CapEx & Physical Footprint</h3>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: "Estimated CapEx", val: `$${result.capexM.toFixed(1)}M`, sub: `~$${fmt(result.capexPerKw)}/kW installed` },
                    { label: "System Weight",   val: `${fmt(result.weightTons)} t`,   sub: "Metric tons (cells only)" },
                    { label: "10-yr Degradation", val: `${result.yr10DegradPct.toFixed(0)}%`, sub: `${ch.degradPct}%/yr for ${chem.toUpperCase()}` },
                    { label: "RTE Loss/Year",   val: `${fmt(result.annualLoss, 1)} MWh`, sub: "At 1 cycle/day (1-RTE)" },
                  ].map(c => (
                    <div key={c.label}>
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">{c.label}</p>
                      <p className="text-lg font-bold text-foreground font-display">{c.val}</p>
                      <p className="text-[13px] text-muted-foreground">{c.sub}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Container count table */}
              <div className="rounded-xl border border-border bg-card overflow-hidden">
                <div className="px-4 pt-3 pb-2 border-b border-border">
                  <p className="text-xs font-mono font-bold text-primary uppercase tracking-widest">
                    Container Count — {result.nameplateMwh.toFixed(1)} MWh Nameplate
                  </p>
                  <p className="text-[13px] text-muted-foreground mt-0.5">N = minimum required · N+1 = with one standby · Footprint at ~500 sq ft/container</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left px-4 py-2 font-mono text-muted-foreground">Container (MWh)</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">N (min)</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">N+1</th>
                        <th className="text-right px-4 py-2 font-mono text-muted-foreground">Footprint (acres)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.containerOptions.filter(c => c.count <= 60).map(c => {
                        const isRec = c.size === recContainer.size;
                        return (
                          <tr key={c.size} className={`border-b border-border/50 hover:bg-muted/20 transition-colors ${isRec ? "bg-primary/5" : ""}`}>
                            <td className="px-4 py-2 font-mono font-bold text-foreground">
                              {c.size} MWh {isRec && <span className="ml-1 text-[13px] font-mono font-bold text-primary bg-primary/10 border border-primary/20 rounded px-1 py-0.5">COMMON</span>}
                            </td>
                            <td className="px-4 py-2 text-right font-mono text-foreground">{c.count}</td>
                            <td className="px-4 py-2 text-right font-mono text-primary font-bold">{c.countR}</td>
                            <td className="px-4 py-2 text-right font-mono text-muted-foreground">{c.acres.toFixed(2)}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Chemistry comparison panel */}
              <div className="rounded-xl border border-border bg-card p-4 space-y-3">
                <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Chemistry Selection — {ch.label.split("—")[0].trim()}</h3>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                  {[
                    { label: "Rated Cycle Life",    val: ch.cycleLife.toLocaleString() + " cycles" },
                    { label: "Round-Trip Efficiency", val: `${ch.rte}%` },
                    { label: "Max DoD",              val: `${ch.dodMax}%` },
                    { label: "Energy Density",       val: `${ch.whPerKg} Wh/kg` },
                    { label: "Typical Container",    val: `${ch.containerMwh} MWh` },
                    { label: "2024 Installed Cost",  val: `~$${ch.dollarPerKwh}/kWh` },
                  ].map(c => (
                    <div key={c.label}>
                      <p className="text-[13px] font-mono text-muted-foreground uppercase tracking-widest mb-0.5">{c.label}</p>
                      <p className="text-sm font-bold text-foreground">{c.val}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-muted-foreground border-t border-border/50 pt-2">{ch.notes}</p>
              </div>

              {/* Connected tools */}
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
                <h3 className="text-xs font-mono font-bold text-primary uppercase tracking-widest">Continue Your Power Study</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    { label: "On-Site Gas Generation",  desc: "Size gas turbines or combined cycle for self-contained power", href: `${BASE}on-site-generation?kw=${loadKw}` },
                    { label: "Grid Feasibility Suite",  desc: "Confirm grid interconnection before specifying BESS",          href: `${BASE}dc-grid-feasibility` },
                    { label: "Generator Sizing",        desc: "Diesel/gas generator kVA + fuel runtime for backup",           href: `${BASE}generator-sizing-calculator` },
                    { label: "UPS Runtime Calculator",  desc: "Battery Ah sizing for short-duration UPS bridge",              href: `${BASE}ups-runtime-calculator` },
                  ].map(t => (
                    <a key={t.label} href={t.href}
                      className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-border bg-card hover:border-primary/40 hover:bg-primary/5 transition-colors group">
                      <div>
                        <p className="text-xs font-semibold text-foreground">{t.label}</p>
                        <p className="text-[13px] text-muted-foreground">{t.desc}</p>
                      </div>
                      <ChevronRight className="w-3.5 h-3.5 text-muted-foreground group-hover:text-primary flex-shrink-0" />
                    </a>
                  ))}
                </div>
              </div>

              <div className="flex gap-2.5 p-3 rounded-xl border border-border bg-muted/30">
                <Info className="w-3.5 h-3.5 text-muted-foreground flex-shrink-0 mt-0.5" />
                <p className="text-[13px] text-muted-foreground leading-relaxed">
                  CapEx estimates reflect 2024 utility-scale installed costs (cells + BMS + inverter + balance of system, excluding civil/foundations).
                  Container footprints assume 40 ft × 8 ft units with maintenance spacing; actual site layouts vary.
                  Degradation rates assume standard cycling at 25°C; high-temperature sites (West TX) accelerate capacity fade.
                  References: <span className="font-mono">NREL — Utility-Scale BESS Cost Projections 2024</span>,
                  <span className="font-mono"> BloombergNEF BNEF 2Q24 Energy Storage Market Outlook</span>,
                  <span className="font-mono"> IEEE Std 2686-2022 (BESS evaluation)</span>.
                </p>
              </div>

              <SaveToProject
                tool="bess-sizing"
                toolLabel="BESS Sizing Calculator"
                inputs={inputs}
                outputs={outputs}
                resultSummary={`${result.nameplateMwh.toFixed(1)} MWh nameplate · ${result.usableMwh.toFixed(1)} MWh usable · ${result.peakPowerMw.toFixed(1)} MW · $${result.capexM.toFixed(1)}M CapEx · ${chem.toUpperCase()}`}
              />
            </div>
          );
        })()}
      </div>
    </>
  );
}
