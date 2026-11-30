import { useState, useMemo } from "react";
import { Layers, Info, ChevronDown, ChevronUp, Plus, Trash2, AlertTriangle } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import SaveToProject from "@/components/SaveToProject";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

function fmt2(v: number) { return v.toFixed(2); }
function fmt0(v: number) { return Math.round(v).toLocaleString(); }

interface Station {
  id: number;
  station: string;
  cutArea: string;  // ft² or m²
  fillArea: string;
}

let nextId = 3;

export default function EarthworkVolume() {
  const [units, setUnits] = useState<"us" | "si">("us");
  const [swell, setSwell] = useState("25");   // % swell for bank→loose
  const [shrink, setShrink] = useState("15"); // % shrinkage for loose→compacted
  const [stations, setStations] = useState<Station[]>([
    { id: 1, station: "0+00", cutArea: "120", fillArea: "0" },
    { id: 2, station: "1+00", cutArea: "80",  fillArea: "20" },
  ]);
  const [showRef, setShowRef] = useState(false);

  const addStation = () => {
    setStations(prev => [...prev, { id: nextId++, station: "", cutArea: "0", fillArea: "0" }]);
  };

  const removeStation = (id: number) => {
    setStations(prev => prev.filter(s => s.id !== id));
  };

  const updateStation = (id: number, field: keyof Station, val: string) => {
    setStations(prev => prev.map(s => s.id === id ? { ...s, [field]: val } : s));
  };

  const r = useMemo(() => {
    if (stations.length < 2) return null;

    const valid = stations.map(s => ({
      ...s,
      cut:  parseFloat(s.cutArea)  || 0,
      fill: parseFloat(s.fillArea) || 0,
    }));

    let totalCutBank = 0;
    let totalFillBank = 0;

    for (let i = 0; i < valid.length - 1; i++) {
      const A1c = valid[i].cut;   const A2c = valid[i + 1].cut;
      const A1f = valid[i].fill;  const A2f = valid[i + 1].fill;

      // Try to parse distance from station labels (e.g. "0+00" → 0, "1+00" → 100)
      const parseStation = (s: string): number => {
        const clean = s.replace(/\s/g, "");
        const m = clean.match(/^(\d+)\+(\d+\.?\d*)$/);
        if (m) return parseInt(m[1]) * 100 + parseFloat(m[2]);
        return parseFloat(clean) || 0;
      };
      const dist = parseStation(valid[i + 1].station) - parseStation(valid[i].station);
      if (dist <= 0) continue;

      // Average-end-area method
      totalCutBank  += ((A1c + A2c) / 2) * dist;
      totalFillBank += ((A1f + A2f) / 2) * dist;
    }

    const swellF   = 1 + (parseFloat(swell)  || 25) / 100;
    const shrinkF  = 1 - (parseFloat(shrink) || 15) / 100;

    const totalCutLoose      = totalCutBank  * swellF;
    const totalFillCompacted = totalFillBank / shrinkF;

    const div = units === "us" ? 27 : 1;   // US: ft³→yd³; SI: m³ stays m³
    const volUnit = units === "us" ? "yd³" : "m³";

    return {
      cutBank:  totalCutBank / div,
      cutLoose: totalCutLoose / div,
      fillBank: totalFillBank / div,
      fillComp: totalFillCompacted / div,
      netExcav: (totalCutBank - totalFillBank) / div,
      volUnit,
    };
  }, [stations, swell, shrink, units]);

  return (
    <>
      <SiteMeta
        title="Earthwork Cut & Fill Volume Calculator | Kojie.works"
        description="Calculate cut and fill volumes using the average-end-area method. Accounts for swell and shrinkage factors. Licensed civil earthwork estimation tool."
        canonical={`${BASE_URL}/earthwork-volume`}
      />
      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-4xl mx-auto px-4 py-8 space-y-8">

          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs text-muted-foreground uppercase tracking-wider font-mono">
              <Layers className="w-3.5 h-3.5 text-primary" />
              Civil Engineering
            </div>
            <h1 className="text-3xl font-bold">Earthwork Cut & Fill Volume</h1>
            <p className="text-muted-foreground">Uses the average-end-area method across multiple stations to estimate bank, loose, and compacted earthwork volumes with swell and shrinkage corrections.</p>
          </div>

          <div className="flex gap-2 items-center">
            <span className="text-sm text-muted-foreground">Units:</span>
            {(["us", "si"] as const).map(u => (
              <button key={u} onClick={() => setUnits(u)} className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors ${units === u ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>
                {u === "us" ? "US (ft², yd³)" : "SI (m², m³)"}
              </button>
            ))}
          </div>

          {/* Swell / Shrinkage */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Material Factors</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {[
                { label: "Swell (%)", val: swell, set: setSwell, hint: "Bank → loose volume increase. Common soil: 20–30%, rock: 30–40%." },
                { label: "Shrinkage (%)", val: shrink, set: setShrink, hint: "Loose → compacted volume decrease. Common soil: 10–20%." },
              ].map(({ label, val, set, hint }) => (
                <div key={label} className="space-y-1">
                  <label className="text-sm font-medium">{label}</label>
                  <p className="text-xs text-muted-foreground">{hint}</p>
                  <input value={val} onChange={e => set(e.target.value)} placeholder="0"
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary transition-colors" />
                </div>
              ))}
            </div>
          </div>

          {/* Stations table */}
          <div className="rounded-2xl border border-border bg-card p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">Stations & Cross-Section Areas</h2>
              <button onClick={addStation} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm bg-primary/10 text-primary border border-primary/20 hover:bg-primary/20 transition-colors">
                <Plus className="w-3.5 h-3.5" /> Add Station
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left border-b border-border">
                    <th className="pb-2 text-xs text-muted-foreground font-semibold uppercase">Station</th>
                    <th className="pb-2 text-xs text-muted-foreground font-semibold uppercase pl-3">Cut Area ({units === "us" ? "ft²" : "m²"})</th>
                    <th className="pb-2 text-xs text-muted-foreground font-semibold uppercase pl-3">Fill Area ({units === "us" ? "ft²" : "m²"})</th>
                    <th className="pb-2 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/50">
                  {stations.map(s => (
                    <tr key={s.id}>
                      {(["station", "cutArea", "fillArea"] as const).map(field => (
                        <td key={field} className="py-1.5 pl-0 pr-3">
                          <input value={s[field]} onChange={e => updateStation(s.id, field, e.target.value)}
                            placeholder={field === "station" ? "0+00" : "0"}
                            className="w-full bg-background border border-border rounded-lg px-2 py-1 text-xs font-mono focus:outline-none focus:border-primary transition-colors" />
                        </td>
                      ))}
                      <td className="py-1.5">
                        {stations.length > 2 && (
                          <button onClick={() => removeStation(s.id)} className="p-1 rounded hover:bg-red-500/20 text-muted-foreground hover:text-red-400 transition-colors">
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="text-xs text-muted-foreground">Station format: 0+00, 1+00, 2+50, etc. (chains + feet). Distances are calculated from station labels.</p>
          </div>

          {r && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                {[
                  { label: "Total Cut (Bank)",      value: `${fmt0(r.cutBank)} ${r.volUnit}`,  big: true },
                  { label: "Total Fill (Bank)",     value: `${fmt0(r.fillBank)} ${r.volUnit}`, big: true },
                  { label: "Net Excavation",        value: `${fmt0(r.netExcav)} ${r.volUnit}`, big: true },
                  { label: "Cut (Loose)",           value: `${fmt0(r.cutLoose)} ${r.volUnit}` },
                  { label: "Fill (Compacted)",      value: `${fmt0(r.fillComp)} ${r.volUnit}` },
                  { label: "Import / Export",       value: r.netExcav > 0 ? "Export (excess cut)" : r.netExcav < 0 ? "Import required" : "Balanced" },
                ].map(m => (
                  <div key={m.label} className={`rounded-xl border p-4 ${(m as any).big ? "border-primary/30 bg-primary/5" : "border-border bg-card"}`}>
                    <p className="text-[13px] uppercase tracking-wide text-muted-foreground">{m.label}</p>
                    <p className={`font-bold font-mono mt-1 ${(m as any).big ? "text-xl text-primary" : "text-base text-foreground"}`}>{m.value}</p>
                  </div>
                ))}
              </div>
              <SaveToProject
                tool="earthwork-volume"
                toolLabel="Earthwork Cut & Fill Calculator"
                inputs={{ stationCount: stations.length, swell, shrink, units }}
                outputs={{ cutBankVol: fmt2(r.cutBank), fillBankVol: fmt2(r.fillBank), netExcavation: fmt2(r.netExcav), volumeUnit: r.volUnit }}
              />
            </div>
          )}

          <div className="rounded-2xl border border-border bg-card overflow-hidden">
            <button onClick={() => setShowRef(v => !v)} className="w-full flex items-center justify-between px-6 py-4 text-sm font-semibold text-muted-foreground hover:text-foreground transition-colors">
              <span className="flex items-center gap-2"><Info className="w-4 h-4" /> Earthwork Reference</span>
              {showRef ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            {showRef && (
              <div className="px-6 pb-6 pt-4 border-t border-border text-sm text-muted-foreground space-y-3">
                <p><span className="text-foreground font-mono">V = ((A₁ + A₂) / 2) × L</span> — Average-end-area method. Overestimates volumes by up to 5% compared to prismoidal method for large cross-sections.</p>
                <p><span className="text-foreground font-mono">Loose Volume = Bank Volume × (1 + Swell/100)</span></p>
                <p><span className="text-foreground font-mono">Compacted Volume = Bank Volume × (1 – Shrinkage/100)</span></p>
                <p>Typical swell factors: clay 20–30%, sandy soil 10–15%, rock 30–50%. Typical shrinkage: clay 10–15%, granular 5–12%. Always verify with lab compaction tests (ASTM D698, D1557).</p>
                <p>Mass haul diagrams use free-haul and overhaul distances to optimise balance points and truck cycle economics. Standards: AASHTO, MIL-HDBK-1011/1.</p>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
            <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
            <div className="text-xs text-muted-foreground leading-relaxed">
              <strong className="text-foreground">Engineering Disclaimer.</strong> Results are for preliminary quantity estimating and educational reference only. Earthwork calculations for bidding and construction must be based on certified survey data and reviewed by a licensed Civil PE in the applicable jurisdiction.
            </div>
          </div>

        </div>
      </div>
    </>
  );
}
