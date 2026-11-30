import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── HVAC CFM & Air Changes per Hour Calculator ───────────────────────────────
// Reference: ASHRAE 62.2-2022 (residential ventilation) · ASHRAE 62.1 (commercial)
// ACH = (CFM × 60) / Volume_ft³
// ASHRAE 62.2 whole-house: Q = 0.01 × A_floor + 7.5 × (N_br + 1)

interface RoomType {
  name:  string;
  acMin: number;
  acMax: number;
  note:  string;
}

const ROOM_TYPES: RoomType[] = [
  { name: "Bedroom (residential)",           acMin: 5,   acMax: 7,   note: "ASHRAE 62.2" },
  { name: "Living / great room",             acMin: 4,   acMax: 6,   note: "General comfort" },
  { name: "Kitchen",                         acMin: 15,  acMax: 25,  note: "Exhaust cooking fumes" },
  { name: "Bathroom (exhaust fan)",          acMin: 8,   acMax: 15,  note: "HVI/ASHRAE 62.2" },
  { name: "Home office",                     acMin: 5,   acMax: 8,   note: "ASHRAE 62.1" },
  { name: "Commercial office",               acMin: 6,   acMax: 8,   note: "ASHRAE 62.1 Table 6-1" },
  { name: "Conference room",                 acMin: 10,  acMax: 15,  note: "ASHRAE 62.1 Table 6-1" },
  { name: "Retail store",                    acMin: 6,   acMax: 10,  note: "ASHRAE 62.1" },
  { name: "Restaurant (dining)",             acMin: 12,  acMax: 20,  note: "ASHRAE 62.1" },
  { name: "Gym / fitness",                   acMin: 15,  acMax: 20,  note: "ASHRAE 62.1" },
  { name: "Hospital room",                   acMin: 6,   acMax: 12,  note: "ASHRAE 170" },
  { name: "Operating room",                  acMin: 15,  acMax: 25,  note: "ASHRAE 170 — 20 ACH min" },
  { name: "Cleanroom Class 8 (ISO 5)",       acMin: 60,  acMax: 100, note: "ISO 14644 / Federal 209E" },
  { name: "Server room / data center",       acMin: 20,  acMax: 60,  note: "Varies by cooling density" },
  { name: "Warehouse (general storage)",     acMin: 2,   acMax: 6,   note: "Depends on occupancy/heat" },
  { name: "Paint booth / hazardous",         acMin: 60,  acMax: 100, note: "OSHA 29 CFR 1910.94" },
];

type Mode = "cfm-to-ach" | "ach-to-cfm" | "ashrae-62.2";

export default function HVACCFMCalculator() {
  const [mode,    setMode]    = useState<Mode>("cfm-to-ach");
  const [length,  setLength]  = useState(12);
  const [width,   setWidth]   = useState(10);
  const [height,  setHeight]  = useState(9);
  const [cfm,     setCfm]     = useState(150);
  const [ach,     setAch]     = useState(6);
  const [roomIdx, setRoomIdx] = useState(0);
  const [floor,   setFloor]   = useState(1500); // for ASHRAE 62.2
  const [bedrooms,setBedrooms]= useState(3);

  const volume = useMemo(() => length * width * height, [length, width, height]);

  const resultCfm = useMemo(() => mode === "ach-to-cfm" ? ach * volume / 60 : cfm, [mode, ach, volume, cfm]);
  const resultAch = useMemo(() => mode === "cfm-to-ach" ? cfm * 60 / volume : ach, [mode, cfm, volume, ach]);

  // ASHRAE 62.2 whole-house
  const ashrae622Cfm = useMemo(() => 0.01 * floor + 7.5 * (bedrooms + 1), [floor, bedrooms]);

  const room = ROOM_TYPES[roomIdx];
  const achOk = resultAch >= room.acMin && resultAch <= room.acMax;
  const cfmNeeded = room.acMin * volume / 60;

  return (
    <>
      <SiteMeta
        title="HVAC CFM & Air Changes per Hour Calculator — ASHRAE 62 | Kojie Tools"
        description="HVAC CFM and air changes per hour (ACH) calculator. Convert between CFM and ACH. Room type targets per ASHRAE 62.1/62.2. Residential whole-house ventilation (ASHRAE 62.2). Licensed HVAC tool."
        slug="hvac-cfm-calculator"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <span className="text-xs font-mono tracking-widest text-orange-400 uppercase">Sheet Metal & HVAC</span>
          <h1 className="text-3xl font-bold font-display mt-2">CFM & Air Changes per Hour</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            ACH ↔ CFM conversion · room type targets · ASHRAE 62.2 whole-house ventilation
          </p>
        </div>

        {/* Mode selector */}
        <div className="flex flex-wrap gap-2">
          {([
            ["cfm-to-ach", "CFM → ACH"],
            ["ach-to-cfm", "ACH → CFM"],
            ["ashrae-62.2","ASHRAE 62.2 Whole-House"],
          ] as [Mode, string][]).map(([v, l]) => (
            <button key={v} onClick={() => setMode(v)}
              className={`text-sm px-4 py-2 rounded-lg border transition-colors ${
                mode === v
                  ? "bg-orange-500/20 border-orange-500/50 text-orange-300"
                  : "bg-background border-border text-foreground/60 hover:border-orange-500/30"
              }`}>{l}</button>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Inputs</h2>

            {mode !== "ashrae-62.2" && (
              <>
                <div className="grid grid-cols-3 gap-2">
                  {[["Length (ft)", length, setLength], ["Width (ft)", width, setWidth], ["Height (ft)", height, setHeight]].map(([l, v, fn]) => (
                    <div key={l as string}>
                      <label className="block text-xs text-muted-foreground mb-1">{l as string}</label>
                      <input type="number" min={1} step={0.5} value={v as number}
                        onChange={e => (fn as (n: number) => void)(Number(e.target.value))}
                        className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-foreground/60">
                  Volume: <span className="font-mono text-muted-foreground">{volume.toLocaleString()} ft³</span>
                </p>

                {mode === "cfm-to-ach" ? (
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Supply Air (CFM)</label>
                    <input type="number" min={1} max={99999} step={10} value={cfm}
                      onChange={e => setCfm(Number(e.target.value))}
                      className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs text-muted-foreground mb-1">Target ACH</label>
                    <input type="number" min={0.5} max={200} step={0.5} value={ach}
                      onChange={e => setAch(Number(e.target.value))}
                      className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                  </div>
                )}

                <div>
                  <label className="block text-xs text-muted-foreground mb-2">Room Type (for ACH target check)</label>
                  <select
                    value={roomIdx}
                    onChange={e => setRoomIdx(Number(e.target.value))}
                    className="w-full bg-background border border-border rounded px-2 py-1.5 text-sm"
                  >
                    {ROOM_TYPES.map((r, i) => (
                      <option key={i} value={i}>{r.name}</option>
                    ))}
                  </select>
                </div>
              </>
            )}

            {mode === "ashrae-62.2" && (
              <div className="space-y-3">
                <p className="text-xs text-foreground/60 bg-orange-500/8 border border-orange-500/20 rounded-lg p-3">
                  ASHRAE 62.2-2022: Q<sub>fan</sub> = 0.01 × A<sub>floor</sub> + 7.5 × (N<sub>br</sub> + 1)
                </p>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Floor Area (ft²)</label>
                  <input type="number" min={200} max={20000} step={50} value={floor}
                    onChange={e => setFloor(Number(e.target.value))}
                    className="w-32 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                </div>
                <div>
                  <label className="block text-xs text-muted-foreground mb-1">Number of Bedrooms</label>
                  <div className="flex gap-2">
                    {[1,2,3,4,5,6].map(n => (
                      <button key={n} onClick={() => setBedrooms(n)}
                        className={`text-sm px-3 py-1.5 rounded border font-mono transition-colors ${
                          n === bedrooms ? "bg-orange-500/20 border-orange-500/50 text-orange-300" : "bg-background border-border text-foreground/60"
                        }`}>{n}</button>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400">Results</h2>

            {mode !== "ashrae-62.2" ? (
              <>
                <div className="grid grid-cols-2 gap-3">
                  <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-4 text-center">
                    <p className="text-xs text-foreground/60 mb-1">ACH</p>
                    <p className="text-3xl font-bold font-mono text-orange-200">{resultAch.toFixed(2)}</p>
                    <p className="text-xs text-foreground/60 mt-1">air changes/hour</p>
                  </div>
                  <div className="bg-card border border-border rounded-xl p-4 text-center">
                    <p className="text-xs text-foreground/60 mb-1">CFM</p>
                    <p className="text-3xl font-bold font-mono text-foreground">{resultCfm.toFixed(0)}</p>
                    <p className="text-xs text-foreground/60 mt-1">ft³/min supply</p>
                  </div>
                </div>

                <div className={`rounded-lg p-3 border ${achOk ? "bg-green-500/10 border-green-500/30" : "bg-orange-500/10 border-orange-500/30"}`}>
                  <p className={`text-sm font-semibold ${achOk ? "text-green-300" : "text-orange-300"}`}>
                    {room.name}: Target {room.acMin}–{room.acMax} ACH ({room.note})
                  </p>
                  <p className="text-xs text-foreground/60 mt-0.5">
                    Your {resultAch.toFixed(1)} ACH is {achOk ? "within range ✓" : `${resultAch < room.acMin ? "below" : "above"} target — min CFM needed: ${cfmNeeded.toFixed(0)}`}
                  </p>
                </div>

                <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
                  <p>ACH = CFM × 60 / Volume</p>
                  <p>ACH = {mode === "cfm-to-ach" ? cfm : resultCfm.toFixed(0)} × 60 / {volume.toLocaleString()} = {resultAch.toFixed(3)}</p>
                </div>
              </>
            ) : (
              <>
                <div className="bg-orange-500/8 border border-orange-500/20 rounded-xl p-5 text-center">
                  <p className="text-xs text-foreground/60 mb-1">Required Ventilation Fan (ASHRAE 62.2)</p>
                  <p className="text-4xl font-bold font-mono text-orange-200">{ashrae622Cfm.toFixed(0)} CFM</p>
                  <p className="text-xs text-foreground/60 mt-1">continuous whole-house ventilation</p>
                </div>
                <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
                  <p>Q = 0.01 × A<sub>floor</sub> + 7.5 × (N<sub>br</sub> + 1)</p>
                  <p>Q = 0.01 × {floor} + 7.5 × ({bedrooms} + 1)</p>
                  <p>Q = {(0.01 * floor).toFixed(1)} + {(7.5 * (bedrooms + 1)).toFixed(1)}</p>
                  <p className="text-orange-300">Q = {ashrae622Cfm.toFixed(0)} CFM</p>
                </div>
                <div className="bg-zinc-800/30 border border-border rounded-lg p-3 text-xs text-foreground/60 space-y-1">
                  <p className="font-semibold text-muted-foreground">Fan Selection Notes (ASHRAE 62.2-2022)</p>
                  <p>• Continuous operation or equivalent intermittent schedule (3× CFM if 20 min/hr)</p>
                  <p>• HRV/ERV balanced ventilation preferred in heating climates</p>
                  <p>• Energy Star certification required for systems ≥ 10 CFM at rated conditions</p>
                  <p>• Supplement with local exhaust: kitchen 100 CFM, bathrooms 50 CFM each</p>
                </div>
              </>
            )}
          </div>
        </div>

        {/* ACH reference table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-orange-400 mb-3">
            ACH Design Targets by Space Type
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-6">Space</th>
                  <th className="text-right py-1 pr-4">Min ACH</th>
                  <th className="text-right py-1 pr-4">Max ACH</th>
                  <th className="text-right py-1">Reference</th>
                </tr>
              </thead>
              <tbody>
                {ROOM_TYPES.map((r, i) => (
                  <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === roomIdx && mode !== "ashrae-62.2" ? "bg-orange-500/8 text-orange-200" : "text-muted-foreground"}`}>
                    <td className="py-1.5 pr-6">{r.name}</td>
                    <td className="py-1.5 pr-4 text-right">{r.acMin}</td>
                    <td className="py-1.5 pr-4 text-right">{r.acMax}</td>
                    <td className="py-1.5 text-right text-foreground/60">{r.note}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> ASHRAE Standard 62.2-2022 (Residential) · ASHRAE Standard 62.1-2022 (Commercial) · ASHRAE Standard 170 (Healthcare)</p>
          <p>ACH includes both supply and exhaust. Infiltration/exfiltration is separate from mechanical ventilation. Energy recovery recommended where ΔT &gt; 15°F.</p>
        </div>
      </div>
    </>
  );
}
