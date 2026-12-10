import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Structural Fastener Torque (Carpentry × Machine Shop) ───────────────────
// Lag screw withdrawal per NDS 2018 Equation 11.2-1
// Withdrawal: W = 1,800 × G^(3/2) × D^(3/4) (lbs per inch of penetration)
// G = species specific gravity · D = shank diameter (in)
//
// Structural bolt torque per AISC / RCSC Specification
// T = K × F × D  where K ≈ 0.15–0.20 (nut factor), F = min bolt tension, D = dia

interface WoodSpecies {
  name:    string;
  G:       number;  // specific gravity (oven-dry)
}

const WOOD_SPECIES: WoodSpecies[] = [
  { name: "Douglas Fir-Larch",         G: 0.50 },
  { name: "Southern Pine (SYP)",        G: 0.55 },
  { name: "Spruce-Pine-Fir (SPF)",     G: 0.42 },
  { name: "Hem-Fir",                    G: 0.43 },
  { name: "Eastern White Pine",         G: 0.36 },
  { name: "Western Red Cedar",          G: 0.32 },
  { name: "Red Oak / White Oak",        G: 0.67 },
  { name: "Hard Maple",                 G: 0.63 },
  { name: "Yellow Poplar",              G: 0.43 },
  { name: "LVL / Glulam (typical)",    G: 0.50 },
];

interface LagSize {
  label:    string;
  dia:      number;   // inches
  rootDia:  number;   // root diameter for pilot hole
  tipLen:   number;   // typical length of tip (in)
  torqueEstLbIn: [number, number]; // empirical torque range (lb-in) — field guidance
}

const LAG_SIZES: LagSize[] = [
  { label: '1/4"',  dia: 0.250, rootDia: 0.173, tipLen: 0.25, torqueEstLbIn: [55,  85]  },
  { label: '5/16"', dia: 0.3125,rootDia: 0.227, tipLen: 0.30, torqueEstLbIn: [100, 150] },
  { label: '3/8"',  dia: 0.375, rootDia: 0.265, tipLen: 0.38, torqueEstLbIn: [175, 250] },
  { label: '7/16"', dia: 0.4375,rootDia: 0.307, tipLen: 0.44, torqueEstLbIn: [250, 350] },
  { label: '1/2"',  dia: 0.500, rootDia: 0.364, tipLen: 0.50, torqueEstLbIn: [400, 600] },
  { label: '5/8"',  dia: 0.625, rootDia: 0.450, tipLen: 0.63, torqueEstLbIn: [700, 1000]},
  { label: '3/4"',  dia: 0.750, rootDia: 0.540, tipLen: 0.75, torqueEstLbIn: [1100,1600]},
];

// NDS 2018 Equation 11.2-1
function withdrawalCapacity(G: number, D: number, penetIn: number): number {
  return 1800 * Math.pow(G, 3/2) * Math.pow(D, 3/4) * penetIn;
}

// Pre-drill shank hole: 100% of shank dia through side member
// Pilot hole (thread): 65–85% of root dia in main member
function shankHole(dia: number): string { return `${dia.toFixed(3)}"` }
function pilotHole(rootDia: number, G: number): string {
  const pct = G >= 0.50 ? 0.85 : G >= 0.42 ? 0.75 : 0.65;
  const size = rootDia * pct;
  return `${size.toFixed(3)}" (${(pct*100).toFixed(0)}% of root)`;
}

// Structural bolt torque (per RCSC 9th ed, simplified)
interface BoltSize {
  label: string;
  dia:   number;
  minTensionKips: number;  // ASTM F3125 Gr. A325, typical min pretension
}
const BOLT_SIZES: BoltSize[] = [
  { label: '1/2"',  dia: 0.500, minTensionKips: 12 },
  { label: '5/8"',  dia: 0.625, minTensionKips: 19 },
  { label: '3/4"',  dia: 0.750, minTensionKips: 28 },
  { label: '7/8"',  dia: 0.875, minTensionKips: 39 },
  { label: '1"',    dia: 1.000, minTensionKips: 51 },
  { label: '1-1/8"',dia: 1.125, minTensionKips: 56 },
  { label: '1-1/4"',dia: 1.250, minTensionKips: 71 },
  { label: '1-3/8"',dia: 1.375, minTensionKips: 85 },
  { label: '1-1/2"',dia: 1.500, minTensionKips: 103},
];

function boltTorque(minTensKips: number, dia: number, K = 0.17): number {
  return K * minTensKips * 1000 * dia;  // result in lb-in
}

export default function CarpenterFastenerTorque() {
  const [tab,       setTab]       = useState<"lag" | "bolt">("lag");
  const [lagIdx,    setLagIdx]    = useState(2); // 3/8"
  const [woodIdx,   setWoodIdx]   = useState(0);
  const [penetIn,   setPenetIn]   = useState(3.0);
  const [boltIdx,   setBoltIdx]   = useState(2); // 3/4"
  const [boltGrade, setBoltGrade] = useState<"A325" | "A490">("A325");

  const lag  = LAG_SIZES[lagIdx];
  const wood = WOOD_SPECIES[woodIdx];
  const bolt = BOLT_SIZES[boltIdx];

  const withdrawal    = useMemo(() => withdrawalCapacity(wood.G, lag.dia, penetIn), [wood, lag, penetIn]);
  const torqueLow     = lag.torqueEstLbIn[0];
  const torqueHi      = lag.torqueEstLbIn[1];
  const torqueLowFtLb = (torqueLow / 12).toFixed(0);
  const torqueHiFtLb  = (torqueHi  / 12).toFixed(0);

  // Bolt torque: A490 ≈ 1.33× A325
  const boltGradeFactor = boltGrade === "A490" ? 1.33 : 1.0;
  const boltTens  = bolt.minTensionKips * boltGradeFactor;
  const boltTorqLbIn  = boltTorque(boltTens, bolt.dia);
  const boltTorqFtLb  = boltTorqLbIn / 12;

  return (
    <>
      <SiteMeta
        title="Structural Fastener Torque — Lag Screw & Bolt Calculator | Kojie Tools"
        description="Lag screw withdrawal capacity (NDS 2018) and structural bolt torque (AISC/RCSC). Pre-drill sizes, pilot holes by species specific gravity. Carpentry meets machine shop."
        slug="carpenter-fastener-torque"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpentry</span>
            <span className="text-zinc-500">×</span>
            <span className="text-xs font-mono tracking-widest text-amber-400 uppercase">Machine Shop</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Structural Fastener Torque</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Lag screw withdrawal (NDS 2018) · pre-drill sizing · structural bolt torque (AISC/RCSC)
          </p>
        </div>

        {/* Tab */}
        <div className="flex gap-2">
          {([["lag", "Lag Screws"], ["bolt", "Structural Bolts"]] as [string, string][]).map(([v, l]) => (
            <button key={v} onClick={() => setTab(v as "lag" | "bolt")}
              className={`text-sm px-5 py-2 rounded-lg border transition-colors ${
                tab === v
                  ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                  : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
              }`}>{l}</button>
          ))}
        </div>

        {tab === "lag" ? (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Lag inputs */}
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Lag Screw Inputs</h2>

              <div>
                <label className="block text-xs text-muted-foreground mb-2">Lag Screw Diameter</label>
                <div className="flex flex-wrap gap-1.5">
                  {LAG_SIZES.map((l, i) => (
                    <button key={i} onClick={() => setLagIdx(i)}
                      className={`text-xs px-3 py-1.5 rounded border font-mono transition-colors ${
                        i === lagIdx ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                      }`}>{l.label}</button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-2">Wood Species (main member)</label>
                <div className="space-y-1">
                  {WOOD_SPECIES.map((w, i) => (
                    <button key={i} onClick={() => setWoodIdx(i)}
                      className={`w-full text-left text-xs px-3 py-1.5 rounded border transition-colors ${
                        i === woodIdx ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                      }`}>
                      {w.name} <span className="float-right text-foreground/60">G = {w.G}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-1">Thread Penetration (inches)</label>
                <input type="number" min={0.5} max={12} step={0.25} value={penetIn}
                  onChange={e => setPenetIn(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <p className="text-xs text-foreground/60 mt-1">Penetration = screw length minus side member thickness</p>
              </div>
            </div>

            {/* Lag results */}
            <div className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">
                Results — {lag.label} Lag into {wood.name}
              </h2>

              <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-xl p-4">
                <p className="text-xs text-foreground/60">Withdrawal Capacity (NDS 2018 Eq. 11.2-1)</p>
                <p className="text-3xl font-bold font-mono text-yellow-200">{withdrawal.toFixed(0)} lbs</p>
                <p className="text-xs text-foreground/60 mt-1">for {penetIn}" thread penetration</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <InfoCard label="Shank hole (side member)" value={shankHole(lag.dia)} />
                <InfoCard label="Pilot hole (main member)" value={pilotHole(lag.rootDia, wood.G)} />
                <InfoCard label="Empirical torque range"   value={`${torqueLow}–${torqueHi} lb-in`} highlight />
                <InfoCard label="Torque in ft-lb"          value={`${torqueLowFtLb}–${torqueHiFtLb} ft-lb`} highlight />
              </div>

              <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
                <p>W = 1,800 × G^(3/2) × D^(3/4) × L_penetration</p>
                <p>W = 1,800 × {wood.G}^(3/2) × {lag.dia}^(3/4) × {penetIn}"</p>
                <p>W = 1,800 × {Math.pow(wood.G,1.5).toFixed(4)} × {Math.pow(lag.dia,0.75).toFixed(4)} × {penetIn}"</p>
                <p className="text-yellow-300">W = {withdrawal.toFixed(1)} lbs</p>
              </div>

              <div className="bg-orange-500/8 border border-orange-500/20 rounded-lg p-3">
                <p className="text-xs text-orange-300 font-semibold">NDS Reduction Factors Apply</p>
                <p className="text-xs text-foreground/60 mt-0.5">
                  CD (load duration) × CM (wet service) × Ct (temperature) × Ceg (end grain). Values above are reference design values. Final ASD = W × all factors.
                </p>
              </div>
            </div>
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-6">
            {/* Bolt inputs */}
            <div className="bg-card border border-border rounded-xl p-5 space-y-4">
              <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Structural Bolt Inputs</h2>

              <div>
                <label className="block text-xs text-muted-foreground mb-2">Bolt Grade</label>
                <div className="flex gap-2">
                  {(["A325", "A490"] as const).map(g => (
                    <button key={g} onClick={() => setBoltGrade(g)}
                      className={`flex-1 text-sm py-2 rounded border font-mono transition-colors ${
                        boltGrade === g ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                      }`}>{g}</button>
                  ))}
                </div>
                <p className="text-xs text-foreground/60 mt-1">
                  A325: Fy=92ksi, Fu=120ksi · A490: Fy=130ksi, Fu=150ksi (ASTM F3125)
                </p>
              </div>

              <div>
                <label className="block text-xs text-muted-foreground mb-2">Bolt Diameter</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {BOLT_SIZES.map((b, i) => (
                    <button key={i} onClick={() => setBoltIdx(i)}
                      className={`text-xs px-2 py-1.5 rounded border font-mono transition-colors ${
                        i === boltIdx ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300" : "bg-background border-border text-foreground/60"
                      }`}>{b.label}</button>
                  ))}
                </div>
              </div>

              <div className="bg-zinc-800/30 border border-border rounded-lg p-3 text-xs text-foreground/60">
                <p className="font-semibold text-muted-foreground mb-1">Installation Methods (RCSC)</p>
                <p>• <strong>Turn-of-nut:</strong> snug tight + ½–¾ turn</p>
                <p>• <strong>Calibrated wrench:</strong> torque to specified value</p>
                <p>• <strong>DTI washer:</strong> direct tension indicator</p>
                <p>• <strong>Twist-off bolt (TC):</strong> spline breaks at pretension</p>
              </div>
            </div>

            {/* Bolt results */}
            <div className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">
                Results — {bolt.label} {boltGrade}
              </h2>

              <div className="bg-yellow-500/8 border border-yellow-500/20 rounded-xl p-4">
                <p className="text-xs text-foreground/60">Snug-Tight + Calibrated Wrench Torque (K=0.17)</p>
                <p className="text-3xl font-bold font-mono text-yellow-200">{boltTorqFtLb.toFixed(0)} ft-lb</p>
                <p className="text-xs text-foreground/60 mt-1">= {boltTorqLbIn.toFixed(0)} lb-in</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <InfoCard label="Min bolt pretension"   value={`${boltTens.toFixed(0)} kips`} />
                <InfoCard label="Bolt diameter"         value={`${bolt.dia}" (${(bolt.dia*25.4).toFixed(1)} mm)`} />
                <InfoCard label="Torque (K=0.15)"      value={`${(boltTorque(boltTens, bolt.dia, 0.15)/12).toFixed(0)} ft-lb`} />
                <InfoCard label="Torque (K=0.20)"      value={`${(boltTorque(boltTens, bolt.dia, 0.20)/12).toFixed(0)} ft-lb`} />
              </div>

              <div className="text-xs font-mono bg-zinc-800/30 border border-border rounded-lg p-3 text-foreground/60 space-y-0.5">
                <p>T = K × F × D (calibrated wrench method)</p>
                <p>K = 0.15–0.20 (nut factor, lubricated = lower K)</p>
                <p>F = {boltTens.toFixed(0)} kips · D = {bolt.dia}"</p>
                <p className="text-yellow-300">T = 0.17 × {boltTens.toFixed(0)} kips × {bolt.dia}" = {boltTorqLbIn.toFixed(0)} lb-in</p>
              </div>

              <div className="bg-orange-500/8 border border-orange-500/20 rounded-lg p-3">
                <p className="text-xs text-orange-300 font-semibold">⚠ Use Calibrated Torque Wrench Only</p>
                <p className="text-xs text-foreground/60 mt-0.5">Bolt torque highly sensitive to lubrication. Verify with RCSC-compliant method. Structural connections require inspection.</p>
              </div>
            </div>
          </div>
        )}

        {/* Lag withdrawal reference table */}
        {tab === "lag" && (
          <div className="bg-card border border-border rounded-xl p-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
              Withdrawal Capacity — {lag.label} Lag, All Species × 1" Penetration
            </h2>
            <div className="overflow-x-auto">
              <table className="text-xs font-mono w-full">
                <thead>
                  <tr className="border-b border-border text-foreground/60">
                    <th className="text-left py-1 pr-4">Species</th>
                    <th className="text-right py-1 pr-4">G</th>
                    <th className="text-right py-1 pr-4">W/in (lbs)</th>
                    <th className="text-right py-1">W at {penetIn}" (lbs)</th>
                  </tr>
                </thead>
                <tbody>
                  {WOOD_SPECIES.map((w, i) => {
                    const wPerIn = 1800 * Math.pow(w.G, 1.5) * Math.pow(lag.dia, 0.75);
                    return (
                      <tr key={i} className={`border-b border-border/30 hover:bg-white/2 ${i === woodIdx ? "bg-yellow-500/8 text-yellow-200" : "text-muted-foreground"}`}>
                        <td className="py-1.5 pr-4 font-semibold">{w.name}</td>
                        <td className="py-1.5 pr-4 text-right">{w.G}</td>
                        <td className="py-1.5 pr-4 text-right">{wPerIn.toFixed(0)}</td>
                        <td className="py-1.5 text-right">{(wPerIn * penetIn).toFixed(0)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Lag reference:</strong> NDS 2018 National Design Specification for Wood Construction, Table 11.2 / Eq. 11.2-1</p>
          <p><strong className="text-foreground/60">Bolt reference:</strong> AISC Steel Construction Manual 16th Ed · RCSC Specification for Structural Joints Using High-Strength Bolts, 9th Ed</p>
          <p>All values are reference design values. Apply applicable adjustment factors (CD, CM, Ct, Cg, Δ, etc.) for final design. Structural design requires licensed engineer review.</p>
        </div>
      </div>
    </>
  );
}

function InfoCard({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className={`rounded-lg px-3 py-2 border ${highlight ? "bg-yellow-500/10 border-yellow-500/30" : "bg-background/50 border-border/50"}`}>
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className={`text-sm font-mono font-semibold ${highlight ? "text-yellow-200" : "text-foreground"}`}>{value}</p>
    </div>
  );
}
