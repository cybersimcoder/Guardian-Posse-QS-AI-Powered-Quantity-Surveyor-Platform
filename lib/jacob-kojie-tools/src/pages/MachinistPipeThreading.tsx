import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Lathe NPT Pipe Threading (Machine Shop × Pipefitters) ───────────────────
// Reference: ASME B1.20.1 — Pipe Threads, General Purpose (Inch)
// NPT taper: 3/4" per foot (1°47'24" half-angle = 1.7899°)
// Thread form: 60° included angle, truncated flat crest/root
// Lathe compound rest: 29° (off-perpendicular to provide chip relief)
// Thread depth: 0.8 × pitch = 0.8 / TPI
// Number of passes (estimate): rough = 60–70% of depth, spring pass(es) at end

interface NPTSize {
  nps:        string;   // nominal pipe size
  tpi:        number;
  od:         number;   // inches, nominal OD
  le:         number;   // engagement length (L2), inches — threading length
  pitch:      number;   // 1/TPI
  depth:      number;   // 0.8/TPI
}

const NPT_DATA: NPTSize[] = [
  { nps: '1/8"',  tpi: 27,   od: 0.405,  le: 0.180, pitch: 1/27,   depth: 0.8/27   },
  { nps: '1/4"',  tpi: 18,   od: 0.540,  le: 0.200, pitch: 1/18,   depth: 0.8/18   },
  { nps: '3/8"',  tpi: 18,   od: 0.675,  le: 0.240, pitch: 1/18,   depth: 0.8/18   },
  { nps: '1/2"',  tpi: 14,   od: 0.840,  le: 0.320, pitch: 1/14,   depth: 0.8/14   },
  { nps: '3/4"',  tpi: 14,   od: 1.050,  le: 0.339, pitch: 1/14,   depth: 0.8/14   },
  { nps: '1"',    tpi: 11.5, od: 1.315,  le: 0.400, pitch: 1/11.5, depth: 0.8/11.5 },
  { nps: '1¼"',   tpi: 11.5, od: 1.660,  le: 0.420, pitch: 1/11.5, depth: 0.8/11.5 },
  { nps: '1½"',   tpi: 11.5, od: 1.900,  le: 0.420, pitch: 1/11.5, depth: 0.8/11.5 },
  { nps: '2"',    tpi: 11.5, od: 2.375,  le: 0.436, pitch: 1/11.5, depth: 0.8/11.5 },
  { nps: '2½"',   tpi: 8,    od: 2.875,  le: 0.682, pitch: 1/8,    depth: 0.8/8    },
  { nps: '3"',    tpi: 8,    od: 3.500,  le: 0.766, pitch: 1/8,    depth: 0.8/8    },
  { nps: '4"',    tpi: 8,    od: 4.500,  le: 0.844, pitch: 1/8,    depth: 0.8/8    },
];

interface Material {
  name:      string;
  rpmFactor: number;  // relative to 60 RPM base for steel
  notes:     string;
}
const MATERIALS: Material[] = [
  { name: "Carbon steel (A53/A106)",    rpmFactor: 1.0,  notes: "Use cutting oil liberally. Multiple passes required." },
  { name: "Galvanized steel",           rpmFactor: 0.9,  notes: "Zinc coating — vent area, cutting oil, slower speed." },
  { name: "Stainless steel (304/316)",  rpmFactor: 0.5,  notes: "Work-hardens — keep tool moving. Sulfur-based cutting oil." },
  { name: "Black iron / cast iron",     rpmFactor: 1.1,  notes: "Dry cut OK. Cast iron is free-machining." },
  { name: "Copper",                     rpmFactor: 1.5,  notes: "Very free-machining. High RPM OK. Excellent thread quality." },
  { name: "Brass / bronze",             rpmFactor: 1.8,  notes: "Easiest to thread. High RPM. Nearly no tool pressure." },
  { name: "Aluminum",                   rpmFactor: 2.0,  notes: "Very easy. High RPM. Kerosene or WD-40 as cutting fluid." },
];

function passCount(depth: number, matFactor: number): { roughPasses: number; passes: { depth: number; type: string }[] } {
  // Rough passes: each removes ~0.008" to 0.015" depending on material
  const roughCut = 0.010 * matFactor;
  const roughPasses = Math.ceil(depth * 0.75 / roughCut);
  const passes: { depth: number; type: string }[] = [];
  let cumDepth = 0;
  for (let i = 0; i < roughPasses; i++) {
    cumDepth = Math.min(cumDepth + roughCut, depth * 0.75);
    passes.push({ depth: cumDepth, type: "Rough" });
  }
  passes.push({ depth: depth * 0.90, type: "Semi-finish" });
  passes.push({ depth: depth,        type: "Finish" });
  passes.push({ depth: depth,        type: "Spring pass" });
  return { roughPasses, passes };
}

export default function MachinistPipeThreading() {
  const [sizeIdx, setSizeIdx]  = useState(5); // 1" default
  const [matIdx,  setMatIdx]   = useState(0);

  const size = NPT_DATA[sizeIdx];
  const mat  = MATERIALS[matIdx];

  const baseRPM     = 60;
  const recRPM      = Math.round(baseRPM * mat.rpmFactor / 5) * 5;
  const { passes }  = useMemo(() => passCount(size.depth, mat.rpmFactor), [size, mat]);

  const threadLength = size.le;
  const taperDrop    = threadLength * (3/4/12); // 3/4" per foot taper

  return (
    <>
      <SiteMeta
        title="Lathe Pipe Threading Calculator — NPT on the Lathe | Kojie Tools"
        description="NPT pipe threading on a lathe. Thread depth, pass table, recommended RPM, compound rest angle, taper setup, and thread length. ASME B1.20.1. Machine shop meets pipefitters."
        slug="machinist-pipe-threading"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-amber-400 uppercase">Machine Shop</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Lathe Pipe Threading — NPT</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            NPT thread depth · pass table · taper setup · RPM · compound angle — ASME B1.20.1
          </p>
        </div>

        {/* Setup cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {[
            { label: "Thread angle",     value: "60°",         sub: "included, 30° half" },
            { label: "Taper",            value: "3/4\"/ft",    sub: "0.0625 in/in (1:16)" },
            { label: "Compound rest",    value: "29°",         sub: "off cross-slide axis" },
            { label: "Feed direction",   value: "→ headstock", sub: "right-hand thread" },
          ].map(c => (
            <div key={c.label} className="bg-card border border-border rounded-xl p-3 text-center">
              <p className="text-xs text-foreground/60">{c.label}</p>
              <p className="text-base font-mono font-bold text-amber-200">{c.value}</p>
              <p className="text-xs text-foreground/60 mt-0.5">{c.sub}</p>
            </div>
          ))}
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">Pipe Size & Material</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">NPT Pipe Size</label>
              <div className="grid grid-cols-3 gap-1.5">
                {NPT_DATA.map((s, i) => (
                  <button key={i} onClick={() => setSizeIdx(i)}
                    className={`text-xs px-2 py-1.5 rounded border font-mono transition-colors ${
                      i === sizeIdx
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-300"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    {s.nps}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-2">Pipe Material</label>
              <div className="space-y-1">
                {MATERIALS.map((m, i) => (
                  <button key={i} onClick={() => setMatIdx(i)}
                    className={`w-full text-left text-xs px-3 py-2 rounded border transition-colors ${
                      i === matIdx
                        ? "bg-amber-500/20 border-amber-500/50 text-amber-200"
                        : "bg-background border-border text-foreground/60 hover:border-amber-500/30"
                    }`}>
                    <p className="font-semibold">{m.name}</p>
                    <p className="text-foreground/60 mt-0.5">{m.notes}</p>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400">
              Results — {size.nps} NPT · {mat.name.split(" (")[0]}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <InfoCard label="OD (check with mic)"    value={`${size.od.toFixed(3)}"`} />
              <InfoCard label="TPI"                    value={`${size.tpi} TPI`} />
              <InfoCard label="Pitch"                  value={`${(size.pitch * 1000).toFixed(1)} thou`} />
              <InfoCard label="Thread depth"           value={`${(size.depth * 1000).toFixed(1)} thou`} highlight />
              <InfoCard label="Thread length (L₂)"    value={`${size.le.toFixed(3)}"`} />
              <InfoCard label="Taper drop over L₂"    value={`${(taperDrop * 1000).toFixed(1)} thou`} />
              <InfoCard label="Recommended RPM"        value={`${recRPM} RPM`} />
              <InfoCard label="Thread gauge"           value="NPT ring gauge" />
            </div>

            <div className="bg-amber-500/8 border border-amber-500/20 rounded-lg p-3">
              <p className="text-xs text-amber-300 font-semibold uppercase tracking-wider mb-1">Taper Setup</p>
              <p className="text-xs text-foreground/60">
                Offset tailstock {(taperDrop / 2).toFixed(3)}" (each side) OR set taper attachment to 1°47′ (0.0625 in/in).
                Verify with thread gauge and test fitting — taper makes NPT self-sealing.
              </p>
            </div>
          </div>
        </div>

        {/* Pass table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400 mb-3">
            Threading Pass Schedule — {size.nps} NPT on {mat.name.split(" (")[0]}
          </h2>
          <p className="text-xs text-foreground/60 mb-3">
            Total thread depth: {(size.depth * 1000).toFixed(1)} thou · Compound rest at 29° — use infeed per compound, not cross-slide
          </p>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Pass</th>
                  <th className="text-right py-1 pr-4">Compound Infeed (thou)</th>
                  <th className="text-right py-1 pr-4">Cumulative Depth (thou)</th>
                  <th className="text-right py-1">Type</th>
                </tr>
              </thead>
              <tbody>
                {passes.map((p, i) => (
                  <tr key={i}
                    className={`border-b border-border/30 ${
                      p.type === "Spring pass" ? "bg-green-500/8 text-green-300"
                        : p.type === "Finish" ? "bg-amber-500/8 text-amber-200"
                        : "text-muted-foreground hover:bg-white/2"
                    }`}>
                    <td className="py-1.5 pr-4 font-semibold">Pass {i + 1}</td>
                    <td className="py-1.5 pr-4 text-right">
                      {i === 0 ? (p.depth * 1000).toFixed(1) : ((p.depth - passes[i-1].depth) * 1000).toFixed(1)}
                    </td>
                    <td className="py-1.5 pr-4 text-right">{(p.depth * 1000).toFixed(1)}</td>
                    <td className="py-1.5 text-right">{p.type}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-foreground/60 mt-2">
            Spring pass: do not advance compound — take another pass at same setting. This removes tool spring and spring deflection.
          </p>
        </div>

        {/* Full NPT reference */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-amber-400 mb-3">NPT Reference — ASME B1.20.1</h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-3">NPS</th>
                  <th className="text-right py-1 pr-3">TPI</th>
                  <th className="text-right py-1 pr-3">OD</th>
                  <th className="text-right py-1 pr-3">Pitch (thou)</th>
                  <th className="text-right py-1 pr-3">Thread Depth (thou)</th>
                  <th className="text-right py-1">L₂ Engage.</th>
                </tr>
              </thead>
              <tbody>
                {NPT_DATA.map((s, i) => (
                  <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === sizeIdx ? "bg-amber-500/8 text-amber-200" : "text-muted-foreground"}`}>
                    <td className="py-1.5 pr-3 font-semibold">{s.nps}</td>
                    <td className="py-1.5 pr-3 text-right">{s.tpi}</td>
                    <td className="py-1.5 pr-3 text-right">{s.od.toFixed(3)}"</td>
                    <td className="py-1.5 pr-3 text-right">{(s.pitch * 1000).toFixed(1)}</td>
                    <td className="py-1.5 pr-3 text-right">{(s.depth * 1000).toFixed(1)}</td>
                    <td className="py-1.5 text-right">{s.le.toFixed(3)}"</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Reference:</strong> ASME B1.20.1 Pipe Threads, General Purpose (Inch)</p>
          <p>Thread depth = 0.8/TPI · NPT taper = 3/4" per foot (1°47′24″) · Compound rest at 29° off perpendicular</p>
          <p>Always verify with NPT ring gauge. Taper creates self-sealing — do not bottom out against fitting shoulder.</p>
        </div>
      </div>
    </>
  );
}

function InfoCard({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 border ${highlight ? "bg-amber-500/10 border-amber-500/30" : "bg-background/50 border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-sm font-mono font-semibold ${highlight ? "text-amber-200" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
