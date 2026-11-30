import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Water Supply Pipe Sizing — Hunter's Method ──────────────────────────────
// Based on ASPE Plumbing Engineering Design Handbook / IPC Table 604.3
// Hunter's curve: fixture units (WSFUs) → design flow (GPM)
// Hazen-Williams: velocity and head loss in water supply piping
//
// Fixture unit values (IPC Table 604.4):
// Lavatory faucet: 1 WSFU    Toilet flush valve: 10 WSFU
// Kitchen sink: 2 WSFU       Shower: 2 WSFU
// Bathtub: 4 WSFU            Hose bibb: 3 WSFU
// Dishwasher: 2 WSFU         Clothes washer: 4 WSFU

interface Fixture {
  name:    string;
  wsfuHot: number;
  wsfuCold: number;
  wsfuTotal: number;
}

const FIXTURES: Fixture[] = [
  { name: "Lavatory / Basin faucet",   wsfuHot: 0.75, wsfuCold: 0.75, wsfuTotal: 1.0 },
  { name: "Kitchen sink",              wsfuHot: 1.5,  wsfuCold: 1.5,  wsfuTotal: 2.0 },
  { name: "Bathtub (with or w/o OH)", wsfuHot: 2.0,  wsfuCold: 2.0,  wsfuTotal: 4.0 },
  { name: "Shower stall",              wsfuHot: 1.5,  wsfuCold: 1.5,  wsfuTotal: 2.0 },
  { name: "Toilet (tank type)",        wsfuHot: 0,    wsfuCold: 2.5,  wsfuTotal: 2.5 },
  { name: "Toilet (flush valve, public)", wsfuHot: 0, wsfuCold: 10,   wsfuTotal: 10  },
  { name: "Urinal (flush valve)",      wsfuHot: 0,    wsfuCold: 5.0,  wsfuTotal: 5.0 },
  { name: "Clothes washer",            wsfuHot: 2.0,  wsfuCold: 2.0,  wsfuTotal: 4.0 },
  { name: "Dishwasher (residential)", wsfuHot: 1.5,  wsfuCold: 0,    wsfuTotal: 1.5 },
  { name: "Hose bibb (sillcock)",      wsfuHot: 0,    wsfuCold: 3.0,  wsfuTotal: 3.0 },
  { name: "Drinking fountain",         wsfuHot: 0,    wsfuCold: 0.75, wsfuTotal: 0.75 },
  { name: "Laundry tray",             wsfuHot: 1.5,  wsfuCold: 1.5,  wsfuTotal: 3.0 },
];

// Hunter's curve approximation (piecewise linear from IPC Table 604.3)
// wsfu → design gpm (combined)
function hunterGPM(wsfu: number): number {
  if (wsfu <= 0)   return 0;
  if (wsfu <= 1)   return 1.5;
  if (wsfu <= 2)   return 2.0 + (wsfu - 1) * 0.5;
  if (wsfu <= 4)   return 2.5 + (wsfu - 2) * 1.25;
  if (wsfu <= 6)   return 5.0 + (wsfu - 4) * 0.75;
  if (wsfu <= 10)  return 6.5 + (wsfu - 6) * 0.5;
  if (wsfu <= 20)  return 8.5 + (wsfu - 10) * 0.35;
  if (wsfu <= 30)  return 12.0 + (wsfu - 20) * 0.2;
  if (wsfu <= 50)  return 14.0 + (wsfu - 30) * 0.15;
  if (wsfu <= 100) return 17.0 + (wsfu - 50) * 0.1;
  if (wsfu <= 200) return 22.0 + (wsfu - 100) * 0.08;
  if (wsfu <= 400) return 30.0 + (wsfu - 200) * 0.06;
  return 42.0 + (wsfu - 400) * 0.05;
}

// Hazen-Williams: Q(GPM) → velocity(fps) and head loss (ft/100ft)
// Q = 0.432 × C × d^2.63 × S^0.54 (English) where S = slope (ft/ft)
// For sizing: v = Q / A, Q in GPM, d = pipe ID in inches
// velocity (fps) = 0.4085 × Q / d²  (where Q=gpm, d=ID in)
// Hazen-Williams: GPM = 0.0069 × C × d^2.63 × (hf/L)^0.54
// → hf/100 ft = (Q/(0.0069 × C × d^2.63))^(1/0.54) × 100

interface PipeSizingOption {
  label: string;  // nominal size
  idIn:  number;  // actual ID, inches (Sch 40 copper type L or galv steel)
  material: "copper-L" | "steel-sch40";
}

// Copper Type L IDs (most common for domestic water)
const PIPE_OPTIONS: PipeSizingOption[] = [
  { label: '3/8"',  idIn: 0.430, material: "copper-L" },
  { label: '1/2"',  idIn: 0.545, material: "copper-L" },
  { label: '3/4"',  idIn: 0.785, material: "copper-L" },
  { label: '1"',    idIn: 1.025, material: "copper-L" },
  { label: '1¼"',   idIn: 1.265, material: "copper-L" },
  { label: '1½"',   idIn: 1.505, material: "copper-L" },
  { label: '2"',    idIn: 1.985, material: "copper-L" },
  { label: '2½"',   idIn: 2.465, material: "copper-L" },
  { label: '3"',    idIn: 2.945, material: "copper-L" },
  { label: '4"',    idIn: 3.935, material: "copper-L" },
];

const C_COPPER = 140; // Hazen-Williams C factor for copper/brass

function hazenVelocity(gpm: number, idIn: number): number {
  return 0.4085 * gpm / (idIn * idIn);
}
function hazenHF(gpm: number, idIn: number, C: number): number {
  // hf per 100 ft
  const inner = gpm / (0.0069 * C * Math.pow(idIn, 2.63));
  return Math.pow(inner, 1 / 0.54) * 100;
}

export default function PipefitterPipeSizing() {
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [pressureAvail, setPressureAvail] = useState(60);  // psi
  const [runLengthFt, setRunLengthFt] = useState(100);

  function updateCount(name: string, delta: number) {
    setCounts(prev => ({
      ...prev,
      [name]: Math.max(0, (prev[name] ?? 0) + delta),
    }));
  }

  const { totalWSFU, designGPM } = useMemo(() => {
    let wsfu = 0;
    for (const f of FIXTURES) {
      wsfu += (counts[f.name] ?? 0) * f.wsfuTotal;
    }
    return { totalWSFU: wsfu, designGPM: hunterGPM(wsfu) };
  }, [counts]);

  // Velocity and head loss for each pipe size at design GPM
  const pipeResults = useMemo(() =>
    PIPE_OPTIONS.map(p => {
      const vel = hazenVelocity(designGPM, p.idIn);
      const hf  = hazenHF(designGPM, p.idIn, C_COPPER);
      const velOk = vel >= 0.5 && vel <= 8.0;
      const hfOk  = hf <= 10;
      return { ...p, vel, hf, velOk, hfOk, recommended: velOk && hfOk };
    }),
    [designGPM]);

  const recommended = pipeResults.find(p => p.recommended);

  function totalFixtures() {
    return Object.values(counts).reduce((a, b) => a + b, 0);
  }

  return (
    <>
      <SiteMeta
        title="Pipe Sizing Calculator — Hunter's Method Water Supply | Kojie Tools"
        description="Water supply pipe sizing using Hunter's method. Fixture unit count to design GPM, Hazen-Williams velocity and head loss, recommended pipe size. Licensed plumbing tool."
        slug="pipefitter-pipe-sizing"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-blue-400 uppercase">Pipefitters & Plumbers</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">IPC Table 604.3 · Hunter's Method</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Water Supply Pipe Sizing</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Fixture units → design GPM (Hunter's curve) → pipe size from velocity and head loss
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Fixture counter */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">Fixture Count</h2>
            <p className="text-xs text-foreground/60">Click +/− to count fixtures. WSFUs per IPC Table 604.4.</p>

            <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
              {FIXTURES.map(f => (
                <div key={f.name} className="flex items-center justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-xs text-muted-foreground truncate">{f.name}</p>
                    <p className="text-xs text-zinc-500">{f.wsfuTotal} WSFU each</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => updateCount(f.name, -1)}
                      className="w-6 h-6 rounded border border-border text-foreground/60 hover:border-blue-500/40 hover:text-blue-400 text-xs">−</button>
                    <span className="text-sm font-mono w-6 text-center text-foreground">
                      {counts[f.name] ?? 0}
                    </span>
                    <button onClick={() => updateCount(f.name, 1)}
                      className="w-6 h-6 rounded border border-border text-foreground/60 hover:border-blue-500/40 hover:text-blue-400 text-xs">+</button>
                  </div>
                </div>
              ))}
            </div>

            <div className="border-t border-border pt-3 grid grid-cols-2 gap-3">
              <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Total Fixtures</p>
                <p className="text-base font-mono font-bold text-foreground">{totalFixtures()}</p>
              </div>
              <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg px-3 py-2">
                <p className="text-xs text-foreground/60">Total WSFUs</p>
                <p className="text-base font-mono font-bold text-blue-200">{totalWSFU.toFixed(2)}</p>
              </div>
            </div>

            <div className="bg-blue-500/8 border border-blue-500/20 rounded-lg px-4 py-3 text-center">
              <p className="text-xs text-foreground/60 mb-1">Design Flow (Hunter's Curve)</p>
              <p className="text-3xl font-bold font-mono text-blue-200">{designGPM.toFixed(1)} GPM</p>
            </div>
          </div>

          {/* Sizing results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-blue-400">
              Pipe Sizing — Copper Type L
            </h2>
            <p className="text-xs text-foreground/60">Velocity 0.5–8.0 ft/s · Head loss ≤ 10 ft/100ft (H-W C=140)</p>

            {totalWSFU === 0 ? (
              <p className="text-sm text-foreground/60 italic">Add fixtures above to calculate pipe sizing</p>
            ) : (
              <>
                {recommended && (
                  <div className="bg-green-500/10 border border-green-500/30 rounded-lg px-4 py-3">
                    <p className="text-xs text-green-400 uppercase tracking-wider font-semibold mb-1">Recommended Size</p>
                    <p className="text-2xl font-bold font-mono text-green-300">{recommended.label} Copper Type L</p>
                    <p className="text-xs text-foreground/60 mt-1">
                      Vel: {recommended.vel.toFixed(2)} ft/s · Head loss: {recommended.hf.toFixed(2)} ft/100ft
                    </p>
                  </div>
                )}

                <div className="overflow-x-auto">
                  <table className="text-xs font-mono w-full">
                    <thead>
                      <tr className="border-b border-border text-foreground/60">
                        <th className="text-left py-1 pr-3">Size</th>
                        <th className="text-right py-1 pr-3">Vel (ft/s)</th>
                        <th className="text-right py-1 pr-3">hf/100ft</th>
                        <th className="text-right py-1">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pipeResults.map(p => (
                        <tr key={p.label}
                          className={`border-b border-border/30 ${
                            p.recommended
                              ? "bg-green-500/8 text-green-200"
                              : "text-foreground/60"
                          }`}>
                          <td className="py-1.5 pr-3 font-semibold">{p.label}</td>
                          <td className={`py-1.5 pr-3 text-right ${!p.velOk ? "text-red-400" : ""}`}>
                            {p.vel.toFixed(2)}
                          </td>
                          <td className={`py-1.5 pr-3 text-right ${!p.hfOk ? "text-red-400" : ""}`}>
                            {p.hf.toFixed(2)}
                          </td>
                          <td className="py-1.5 text-right">
                            {p.recommended
                              ? <span className="text-green-400">✓ OK</span>
                              : !p.velOk && p.vel > 8
                                ? <span className="text-red-400">Too fast</span>
                                : !p.velOk && p.vel < 0.5
                                  ? <span className="text-foreground/60">Too slow</span>
                                  : !p.hfOk
                                    ? <span className="text-orange-400">High hf</span>
                                    : "—"
                            }
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Method:</strong> Hunter's method per IPC 2021 Table 604.3 / ASPE PEDH Vol. 1</p>
          <p>Hazen-Williams: C = 140 (copper/brass). Velocity limits: min 0.5 ft/s (sedimentation), max 8.0 ft/s (erosion, noise — IPC §604.3).</p>
          <p>For long runs, account for pressure losses — available static pressure and equivalent length of fittings must be verified separately.</p>
        </div>
      </div>
    </>
  );
}
