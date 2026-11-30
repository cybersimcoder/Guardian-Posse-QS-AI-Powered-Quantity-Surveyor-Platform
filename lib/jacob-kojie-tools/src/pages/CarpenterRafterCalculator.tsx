import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Rafter Calculation Engine ────────────────────────────────────────────────
// Standard rafter math using unit-length method (per foot of run)

interface RafterResult {
  pitch:              number;   // rise per 12
  run:                number;   // ft (half span + overhang)
  spanFt:             number;   // full building span
  overhangFt:         number;
  commonLength:       number;   // inches
  commonUnitLen:      number;   // unit rise per foot
  hipValleyLength:    number;   // inches
  hipValleyUnitLen:   number;
  jackSpacing:        number;   // inches
  jackFirst:          number;   // first jack at spacing from corner
  ridgeWidth:         number;   // ridge board width needed (for common rafter seat)
  plumbCutAngle:      number;   // degrees
  seatCutAngle:       number;   // degrees
  ridgeHeightAboveWall: number; // inches
}

function calcRafters(
  spanFt: number,
  pitchRise: number,
  overhangIn: number,
  ridgeBoardThicknessIn: number,
  jackSpacingIn: number,
): RafterResult {
  const overhangFt  = overhangIn / 12;
  // For a gable roof the run is half the span
  // Ridge deduction: each common rafter is shortened by half the ridge board thickness
  const halfSpan    = spanFt / 2;
  const run         = halfSpan + overhangFt;   // full rafter run including overhang

  // Common rafter unit length per foot of run: √(rise² + 12²)
  const commonUnitLen = Math.sqrt(pitchRise * pitchRise + 144); // per 12" of run
  // Full common rafter length (in inches)
  const commonLengthNoDeduct = run * commonUnitLen;
  const ridgeDeductIn = (ridgeBoardThicknessIn / 2) * (commonUnitLen / 12);
  const commonLength  = commonLengthNoDeduct - ridgeDeductIn;

  // Hip/Valley rafter: unit run per foot of common run = √(12² + 12²) = 16.971"
  // Hip/Valley unit length per foot of common run: √(rise² + 12² + 12²) = √(rise² + 288)
  const hipValleyUnitLen  = Math.sqrt(pitchRise * pitchRise + 288);
  const hipValleyLength   = halfSpan * (hipValleyUnitLen / 12) * 12; // in inches (run = halfSpan ft)

  // Plumb and seat cut angles
  const pitchRad      = Math.atan2(pitchRise, 12);
  const plumbCutAngle = pitchRad * 180 / Math.PI;
  const seatCutAngle  = 90 - plumbCutAngle;

  // Ridge height above top plate
  const ridgeHeightAboveWall = (pitchRise / 12) * halfSpan * 12; // inches

  // Jack rafter: difference in length between consecutive jacks = spacing × (unitLen/12)
  const jackFirst = jackSpacingIn * (commonUnitLen / 12);

  // Ridge board thickness typically = rafter width — for layout just note the run deduction
  const ridgeWidth = ridgeBoardThicknessIn;

  return {
    pitch: pitchRise,
    run,
    spanFt,
    overhangFt,
    commonLength,
    commonUnitLen,
    hipValleyLength,
    hipValleyUnitLen,
    jackSpacing: jackSpacingIn,
    jackFirst,
    ridgeWidth,
    plumbCutAngle,
    seatCutAngle,
    ridgeHeightAboveWall,
  };
}

function fmtInFt(inches: number) {
  const ft  = Math.floor(inches / 12);
  const rem = inches - ft * 12;
  return `${ft}' ${rem.toFixed(4)}"`;
}
function fmtInch(v: number, d = 4) { return `${v.toFixed(d)}"` }

const PITCHES = [3,4,5,6,7,8,9,10,11,12];

export default function CarpenterRafterCalculator() {
  const [spanFt,       setSpanFt]       = useState(28);
  const [pitchRise,    setPitchRise]    = useState(6);
  const [overhangIn,   setOverhangIn]   = useState(18);
  const [ridgeTkIn,    setRidgeTkIn]    = useState(1.5);
  const [jackSpacIn,   setJackSpacIn]   = useState(16);

  const r = useMemo(() =>
    calcRafters(spanFt, pitchRise, overhangIn, ridgeTkIn, jackSpacIn),
    [spanFt, pitchRise, overhangIn, ridgeTkIn, jackSpacIn]);

  return (
    <>
      <SiteMeta
        title="Rafter Calculator — Common, Hip, Valley, Jack Rafters | Kojie Tools"
        description="Rafter length calculator for common, hip, valley, and jack rafters. Pitch-based unit-length method. Plumb cut and seat cut angles. Licensed carpentry tool."
        slug="carpenter-rafter-calculator"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpenters</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">Unit-Length Method</span>
          </div>
          <h1 className="text-3xl font-bold font-display">Rafter Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Common · hip · valley · jack rafter lengths from span and pitch — plumb cut · seat cut angles
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Inputs</h2>

            <Inp label="Building Width (span, ft)" note="Outside of plate to outside of plate">
              <input type="number" min={4} max={200} step={0.5} value={spanFt}
                onChange={e => setSpanFt(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </Inp>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">
                Roof Pitch — {pitchRise} / 12
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {PITCHES.map(p => (
                  <button key={p} onClick={() => setPitchRise(p)}
                    className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                      p === pitchRise
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {p}/12
                  </button>
                ))}
              </div>
              <input type="range" min={1} max={24} step={0.5} value={pitchRise}
                onChange={e => setPitchRise(Number(e.target.value))}
                className="w-full accent-yellow-400" />
              <p className="text-xs text-foreground/60 mt-1">Pitch: {pitchRise}/12 = {(pitchRise/12*100).toFixed(1)}%  grade</p>
            </div>

            <Inp label="Overhang (in)" note="Horizontal projection beyond top plate">
              <input type="number" min={0} max={72} step={0.5} value={overhangIn}
                onChange={e => setOverhangIn(Number(e.target.value))}
                className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </Inp>

            <Inp label="Ridge Board Thickness (in)" note={'1\u00bd" for 2x lumber; 3\u00bd" for 4x lumber'}>
              <input type="number" min={0.5} max={6} step={0.25} value={ridgeTkIn}
                onChange={e => setRidgeTkIn(Number(e.target.value))}
                className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
            </Inp>

            <Inp label="Jack Rafter Spacing (in)" note={'Typically 12", 16", or 24" o.c.'}>
              <div className="flex gap-2">
                {[12,16,24].map(s => (
                  <button key={s} onClick={() => setJackSpacIn(s)}
                    className={`text-xs px-2.5 py-1 rounded border font-mono transition-colors ${
                      s === jackSpacIn
                        ? "bg-yellow-500/20 border-yellow-500/50 text-yellow-300"
                        : "bg-background border-border text-foreground/60 hover:border-yellow-500/30"
                    }`}>
                    {s}"
                  </button>
                ))}
              </div>
            </Inp>
          </div>

          {/* Results */}
          <div className="bg-card border border-border rounded-xl p-5 space-y-3">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Results</h2>

            <Section title="Common Rafter">
              <Stat label="Unit Length / ft"    value={fmtInch(r.commonUnitLen)} />
              <Stat label="Length (with overhang)" value={fmtInFt(r.commonLength)} />
              <Stat label="Plumb Cut Angle"     value={`${r.plumbCutAngle.toFixed(2)}°`} />
              <Stat label="Seat Cut Angle"      value={`${r.seatCutAngle.toFixed(2)}°`} />
            </Section>

            <Section title="Hip / Valley Rafter">
              <Stat label="Unit Length / ft"    value={fmtInch(r.hipValleyUnitLen)} />
              <Stat label="Length (to plate)"   value={fmtInFt(r.hipValleyLength)} />
              <Stat label="Hip plumb angle"     value={`${(Math.atan2(r.pitch, 16.971) * 180 / Math.PI).toFixed(2)}°`} />
            </Section>

            <Section title="Jack Rafters">
              <Stat label="Spacing"             value={`${jackSpacIn}" o.c.`} />
              <Stat label="Difference / jack"   value={fmtInch(r.jackFirst)} />
            </Section>

            <Section title="Ridge & Geometry">
              <Stat label="Ridge Height above Plate" value={fmtInFt(r.ridgeHeightAboveWall)} />
              <Stat label="Rafter Run (half span + OH)" value={`${r.run.toFixed(3)} ft`} />
            </Section>
          </div>
        </div>

        {/* Unit-length reference table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">
            Unit Rafter Lengths — All Pitches (inches per foot of run)
          </h2>
          <div className="overflow-x-auto">
            <table className="text-xs font-mono w-full">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Pitch</th>
                  <th className="text-right py-1 pr-4">Common Unit</th>
                  <th className="text-right py-1 pr-4">Hip/Valley Unit</th>
                  <th className="text-right py-1">Plumb Cut</th>
                </tr>
              </thead>
              <tbody>
                {PITCHES.map(p => {
                  const cu  = Math.sqrt(p * p + 144);
                  const hvu = Math.sqrt(p * p + 288);
                  const ang = Math.atan2(p, 12) * 180 / Math.PI;
                  return (
                    <tr key={p}
                      className={`border-b border-border/30 hover:bg-white/2 transition-colors ${p === pitchRise ? "bg-yellow-500/8 text-yellow-200" : "text-muted-foreground"}`}>
                      <td className="py-1 pr-4 font-semibold">{p}/12</td>
                      <td className="py-1 pr-4 text-right">{fmtInch(cu, 4)}</td>
                      <td className="py-1 pr-4 text-right">{fmtInch(hvu, 4)}</td>
                      <td className="py-1 text-right">{ang.toFixed(2)}°</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="text-xs text-zinc-500 border-t border-border pt-4 space-y-1">
          <p><strong className="text-foreground/60">Method:</strong> Unit-length method per Carpentry & Building Construction (Feirer/Hutchings)</p>
          <p>Common unit length = √(rise² + 12²) | Hip/valley unit length = √(rise² + 288) | Ridge deduction = ½ ridge thickness × (unit length / 12)</p>
        </div>
      </div>
    </>
  );
}

function Inp({ label, note, children }: { label: string; note?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-xs text-muted-foreground mb-1">{label}</label>
      {children}
      {note && <p className="text-xs text-foreground/60 mt-1">{note}</p>}
    </div>
  );
}
function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-foreground/60 uppercase tracking-wider mb-1.5">{title}</p>
      <div className="grid grid-cols-2 gap-2">{children}</div>
    </div>
  );
}
function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-background/50 border border-border/50 rounded-lg px-3 py-2">
      <p className="text-xs text-foreground/60 mb-0.5">{label}</p>
      <p className="text-sm font-mono font-semibold text-foreground">{value}</p>
    </div>
  );
}
