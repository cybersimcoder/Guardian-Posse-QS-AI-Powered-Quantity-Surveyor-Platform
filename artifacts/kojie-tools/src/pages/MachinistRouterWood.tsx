import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── CNC Router Feeds & Speeds for Wood & Composites (Machine Shop × Carpentry)
// Chip load tables based on Onsrud / Whiteside / Amana manufacturer data
// Feed rate (IPM) = Chip Load × Number of Flutes × RPM
// Plunge rate = 30–50% of feed rate
// Depth of Cut: full slot = 0.5×D · profile = 1.0×D · adaptive = 2–3×D

interface Material {
  name:     string;
  oFlute:   [number, number];  // min/max chip load per flute (inch)
  compress: [number, number] | null;
  straight: [number, number];
  notes:    string;
}

const MATERIALS: Material[] = [
  { name: "MDF",                  oFlute: [0.008, 0.012], compress: [0.006, 0.010], straight: [0.005, 0.008], notes: "Highly abrasive. Carbide only. Compression bit for clean top/bottom faces." },
  { name: "Plywood (Baltic birch)",oFlute: [0.006, 0.010], compress: [0.008, 0.013], straight: [0.005, 0.008], notes: "Compression bit eliminates tearout on both faces." },
  { name: "Plywood (CDX/OSB)",    oFlute: [0.007, 0.012], compress: [0.007, 0.011], straight: [0.005, 0.009], notes: "OSB: very abrasive — reduce tool life expectations 30–40%." },
  { name: "Hardwood (oak, maple, cherry)", oFlute: [0.004, 0.007], compress: [0.004, 0.007], straight: [0.003, 0.006], notes: "Oak is highly abrasive. Use higher chip loads to prevent burning." },
  { name: "Softwood (pine, cedar, fir)",   oFlute: [0.008, 0.014], compress: [0.006, 0.011], straight: [0.006, 0.011], notes: "Resinous — O-flute clears chips better in pine." },
  { name: "Melamine / Laminate",  oFlute: [0.005, 0.009], compress: [0.008, 0.012], straight: [0.004, 0.007], notes: "Compression bit required for chip-free faces. Slow plunge." },
  { name: "HDPE / Acetal / Delrin",oFlute:[0.005, 0.010], compress: null,           straight: [0.004, 0.008], notes: "O-flute is best for plastics. Avoid heat — high feed rates." },
  { name: "Acrylic / Plexiglas",  oFlute: [0.003, 0.006], compress: null,           straight: [0.002, 0.005], notes: "O-flute only. High RPM, high feed. Avoid dwell — melts." },
  { name: "Foam (XPS/EPS)",       oFlute: [0.020, 0.045], compress: null,           straight: [0.015, 0.035], notes: "Very high chip load. Aggressive — limited tool wear." },
  { name: "HDU Sign Board",       oFlute: [0.015, 0.030], compress: null,           straight: [0.010, 0.020], notes: "Urethane foam. O-flute or ball-nose for detail work." },
];

type BitType = "o-flute" | "compression" | "straight";

interface RouterResult {
  chipLoad:  number; // mid-point
  feedIPM:   number;
  plungeLow: number;
  plungeHi:  number;
  docSlot:   number;  // in
  docProfile:number;
  sfm:       number;
}

function calcRouter(
  mat: Material,
  bit: BitType,
  diaIn: number,
  flutes: number,
  rpm: number,
): RouterResult {
  const range = bit === "o-flute" ? mat.oFlute
              : bit === "compression" ? (mat.compress ?? mat.oFlute)
              : mat.straight;
  const chipLoad  = (range[0] + range[1]) / 2;
  const feedIPM   = chipLoad * flutes * rpm;
  return {
    chipLoad,
    feedIPM,
    plungeLow: feedIPM * 0.30,
    plungeHi:  feedIPM * 0.50,
    docSlot:   diaIn * 0.5,
    docProfile:diaIn * 1.0,
    sfm: (Math.PI * diaIn * rpm) / 12,
  };
}

const BIT_TYPES: { v: BitType; label: string; desc: string }[] = [
  { v: "o-flute",     label: "O-Flute Spiral (Upcut)",     desc: "1 flute. Best chip evacuation. Perfect for plastics, softwoods, foam." },
  { v: "compression", label: "Compression Spiral",         desc: "2 flutes. Up+down-cut combo. Clean faces on plywood, melamine, MDF." },
  { v: "straight",    label: "Straight / 2-Flute Upcut",   desc: "2+ flutes. General purpose. Slightly lower chip load than spiral." },
];

export default function MachinistRouterWood() {
  const [matIdx,  setMatIdx]  = useState(0);
  const [bit,     setBit]     = useState<BitType>("o-flute");
  const [diaIn,   setDiaIn]   = useState(0.25);
  const [flutes,  setFlutes]  = useState(1);
  const [rpm,     setRpm]     = useState(18000);

  const mat = MATERIALS[matIdx];
  const r   = useMemo(() => calcRouter(mat, bit, diaIn, flutes, rpm), [mat, bit, diaIn, flutes, rpm]);

  const DIA_PRESETS = [0.125, 0.1875, 0.25, 0.375, 0.5, 0.625, 0.75, 1.0];
  const RPM_PRESETS = [8000, 12000, 15000, 18000, 20000, 24000];

  return (
    <>
      <SiteMeta
        title="CNC Router Feeds & Speeds for Wood — Chip Load Calculator | Kojie Tools"
        description="CNC router feeds and speeds for wood, composites, and plastics. Chip load, feed rate, plunge rate, depth of cut by material and bit type. O-flute, compression, straight bits. Licensed woodworking CNC tool."
        slug="machinist-router-wood"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-amber-400 uppercase">Machine Shop</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpentry</span>
          </div>
          <h1 className="text-3xl font-bold font-display">CNC Router — Wood & Composite Feeds & Speeds</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Chip load · feed rate (IPM) · plunge rate · depth of cut — O-flute, compression, and straight bits
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Material</label>
              <div className="space-y-1">
                {MATERIALS.map((m, i) => (
                  <button key={i} onClick={() => setMatIdx(i)}
                    className={`w-full text-left text-xs px-3 py-1.5 rounded border transition-colors ${
                      i === matIdx
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    {m.name}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Bit Type</label>
              <div className="space-y-1">
                {BIT_TYPES.map(b => (
                  <button key={b.v} onClick={() => { setBit(b.v); setFlutes(b.v === "o-flute" ? 1 : 2); }}
                    className={`w-full text-left text-xs px-3 py-2 rounded border transition-colors ${
                      b.v === bit
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    <p className="font-semibold">{b.label}</p>
                    <p className="text-foreground/60 mt-0.5">{b.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Bit Diameter (in)</label>
                <div className="flex flex-wrap gap-1">
                  {DIA_PRESETS.map(d => (
                    <button key={d} onClick={() => setDiaIn(d)}
                      className={`text-xs px-2 py-1 rounded border font-mono ${
                        d === diaIn ? "bg-amber-500/20 border-amber-500/50 text-amber-300" : "bg-background border-border text-foreground/60"
                      }`}>{d}"</button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Flutes</label>
                <div className="flex gap-1">
                  {[1,2,3,4].map(f => (
                    <button key={f} onClick={() => setFlutes(f)}
                      className={`text-xs px-3 py-1.5 rounded border font-mono ${
                        f === flutes ? "bg-amber-500/20 border-amber-500/50 text-amber-300" : "bg-background border-border text-foreground/60"
                      }`}>{f}</button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">RPM</label>
              <div className="flex flex-wrap gap-1 mb-2">
                {RPM_PRESETS.map(r => (
                  <button key={r} onClick={() => setRpm(r)}
                    className={`text-xs px-2 py-1 rounded border font-mono ${
                      r === rpm ? "bg-amber-500/20 border-amber-500/50 text-amber-300" : "bg-background border-border text-foreground/60"
                    }`}>{(r/1000).toFixed(0)}k</button>
                ))}
              </div>
              <input type="number" min={1000} max={35000} step={500} value={rpm}
                onChange={e => setRpm(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">Results</h2>

            <div className="bg-amber-500/8 border border-amber-500/20 rounded-lg p-3">
              <p className="text-xs text-foreground/60 mb-1">{mat.notes}</p>
              {bit === "compression" && mat.compress === null && (
                <p className="text-xs text-orange-300">⚠ Compression not recommended for {mat.name}. Using O-flute values.</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <BigStat label="Chip Load"    value={`${(r.chipLoad * 1000).toFixed(1)} thou`} sub={`${r.chipLoad.toFixed(4)}" per flute`} />
              <BigStat label="Feed Rate"    value={`${r.feedIPM.toFixed(0)} IPM`}           sub={`${(r.feedIPM / 60).toFixed(1)} IPS`} highlight />
              <BigStat label="Plunge Rate"  value={`${r.plungeLow.toFixed(0)}–${r.plungeHi.toFixed(0)} IPM`} sub="30–50% of feed" />
              <BigStat label="SFM"          value={`${r.sfm.toFixed(0)} SFM`}               sub={`${(r.sfm / 60).toFixed(0)} SFS`} />
            </div>

            <div className="border border-border rounded-lg p-3 space-y-2">
              <p className="text-xs text-foreground/60 uppercase tracking-wider">Max Depth of Cut</p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <p className="text-xs text-foreground/60">Full slot</p>
                  <p className="text-sm font-mono text-foreground">{r.docSlot.toFixed(4)}" (0.5×D)</p>
                </div>
                <div>
                  <p className="text-xs text-foreground/60">Profile / periphery</p>
                  <p className="text-sm font-mono text-foreground">{r.docProfile.toFixed(4)}" (1×D)</p>
                </div>
              </div>
            </div>

            <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
              <p>Chip load: ({mat.oFlute[0].toFixed(3)}"–{mat.oFlute[1].toFixed(3)}") mid = {r.chipLoad.toFixed(4)}"</p>
              <p>Feed = {r.chipLoad.toFixed(4)}" × {flutes} fl × {rpm.toLocaleString()} RPM = {r.feedIPM.toFixed(1)} IPM</p>
            </div>
          </div>
        </div>

        {/* Material comparison table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400 mb-3">
            Chip Load Reference — {flutes}-Flute, {diaIn}" Bit, {(rpm/1000).toFixed(0)}k RPM
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-3">Material</th>
                  <th className="text-right py-1 pr-3">O-Flute Chip Load</th>
                  <th className="text-right py-1 pr-3">O-Flute Feed (IPM)</th>
                  <th className="text-right py-1">Compression Feed (IPM)</th>
                </tr>
              </thead>
              <tbody>
                {MATERIALS.map((m, i) => {
                  const oClMid = (m.oFlute[0] + m.oFlute[1]) / 2;
                  const oFeed  = oClMid * flutes * rpm;
                  const cFeed  = m.compress ? ((m.compress[0] + m.compress[1]) / 2) * flutes * rpm : null;
                  return (
                    <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === matIdx ? "bg-amber-500/8 text-amber-200" : "text-muted-foreground"}`}>
                      <td className="py-1.5 pr-3 font-semibold truncate max-w-[140px]">{m.name}</td>
                      <td className="py-1.5 pr-3 text-right">{(oClMid * 1000).toFixed(1)} thou</td>
                      <td className="py-1.5 pr-3 text-right">{oFeed.toFixed(0)}</td>
                      <td className="py-1.5 text-right text-foreground/60">{cFeed !== null ? cFeed.toFixed(0) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Formula:</strong> Feed (IPM) = Chip Load × Flutes × RPM · Plunge = 30–50% of feed rate</p>
          <p>Chip load data from Onsrud / Whiteside / Amana manufacturer recommendations. Always run a test pass and adjust ±20% based on results.</p>
          <p>DOC: Full slot = 0.5×D · Profile = 1×D · Adaptive/Trochoidal = 2–3×D at 10–15% stepover</p>
        </div>
      </div>
    </>
  );
}

function BigStat({ label, value, sub, highlight }: { label: string; value: string; sub: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2.5 border ${highlight ? "bg-amber-500/10 border-amber-500/30" : "bg-background/50 border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-base font-mono font-bold ${highlight ? "text-amber-200" : "text-foreground"}`}>{value}</p>
      <p className="text-xs text-foreground/60 mt-0.5">{sub}</p>
    </div>
  );
}
