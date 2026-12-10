import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── IRC / IBC Stair Code Limits ──────────────────────────────────────────────
const IRC_MAX_RISER   = 7.75;   // inches (IRC R311.7.5.1)
const IRC_MIN_TREAD   = 10.0;   // inches (IRC R311.7.5.2)
const IRC_MIN_HEADROOM = 80.0;  // inches (IRC R311.7.2 — 6'-8")
const IRC_MAX_RISER_VARIATION = 0.375; // 3/8" between any two risers

// ─── Calculation Engine ────────────────────────────────────────────────────────

interface StairResult {
  riserCount:      number;
  riserHeight:     number;   // inches
  treadDepth:      number;   // inches
  totalRise:       number;   // inches
  totalRun:        number;   // inches
  stringerLength:  number;   // inches
  plumbCutAngle:   number;   // degrees
  seatCutAngle:    number;   // degrees
  ircRiserOk:      boolean;
  ircTreadOk:      boolean;
  headroomOk:      boolean | null;
  codeNotes:       string[];
}

function calcStairs(
  riseWholeFt: number,
  riseIn: number,
  treadIn: number,
  headroomIn: number | null,
  riserCountOverride: number | null,
): StairResult {
  const totalRise = riseWholeFt * 12 + riseIn;

  // Choose riser count: override or auto (nearest to 7")
  let riserCount = riserCountOverride ??
    Math.round(totalRise / 7.0);
  if (riserCount < 1) riserCount = 1;

  const riserHeight = totalRise / riserCount;
  // Number of treads = risers - 1 (landing accounts for last tread)
  const treadCount  = riserCount - 1;
  const totalRun    = treadCount * treadIn;

  const stringerLength = Math.sqrt(totalRise * totalRise + totalRun * totalRun);

  const pitchRad       = Math.atan2(totalRise, totalRun);
  const plumbCutAngle  = pitchRad * 180 / Math.PI;
  const seatCutAngle   = 90 - plumbCutAngle;

  const ircRiserOk = riserHeight <= IRC_MAX_RISER;
  const ircTreadOk = treadIn    >= IRC_MIN_TREAD;
  const headroomOk = headroomIn !== null ? headroomIn >= IRC_MIN_HEADROOM : null;

  const codeNotes: string[] = [];
  if (!ircRiserOk) codeNotes.push(`Riser ${riserHeight.toFixed(4)}" exceeds IRC max 7¾" — add a riser step`);
  if (!ircTreadOk) codeNotes.push(`Tread ${treadIn}" is below IRC min 10" — widen tread`);
  if (headroomOk === false) codeNotes.push(`Headroom ${headroomIn}" is below IRC min 6'-8" (80")`);
  if (codeNotes.length === 0) codeNotes.push("All entered values meet IRC 2021 R311 requirements");

  return {
    riserCount, riserHeight, treadDepth: treadIn,
    totalRise, totalRun, stringerLength,
    plumbCutAngle, seatCutAngle,
    ircRiserOk, ircTreadOk, headroomOk,
    codeNotes,
  };
}

function fmtIn(val: number, decimals = 4) {
  return `${val.toFixed(decimals)}"`;
}
function inchesToFtIn(val: number) {
  const ft = Math.floor(val / 12);
  const rem = val - ft * 12;
  return `${ft}' ${rem.toFixed(4)}"`;
}
function degToFrac(deg: number) {
  // Convert to nearest 1/8°
  return `${deg.toFixed(2)}°`;
}

// ─── Component ────────────────────────────────────────────────────────────────

export default function CarpenterStairCalculator() {
  const [riseWholeFt, setRiseWholeFt] = useState(9);
  const [riseIn,      setRiseIn]      = useState(0);
  const [treadIn,     setTreadIn]     = useState(10.5);
  const [headroomFt,  setHeadroomFt]  = useState(6);
  const [headroomIn,  setHeadroomIn]  = useState(8);
  const [useHeadroom, setUseHeadroom] = useState(false);
  const [manualCount, setManualCount] = useState(false);
  const [riserCount,  setRiserCount]  = useState(14);

  const result = useMemo(() => {
    const hr = useHeadroom ? headroomFt * 12 + headroomIn : null;
    const rc = manualCount ? riserCount : null;
    return calcStairs(riseWholeFt, riseIn, treadIn, hr, rc);
  }, [riseWholeFt, riseIn, treadIn, headroomFt, headroomIn, useHeadroom, manualCount, riserCount]);

  const badgeClass = (ok: boolean | null) =>
    ok === null ? "bg-zinc-700/60 text-muted-foreground border-zinc-600" :
    ok ? "bg-green-500/15 text-green-400 border-green-500/30" :
         "bg-red-500/15   text-red-400   border-red-500/30";

  return (
    <>
      <SiteMeta
        title="Stair Calculator — Riser Height, Tread Depth, Stringer Length | Kojie Tools"
        description="IRC-compliant stair calculator: riser count, riser height, tread depth, stringer length, plumb cut and seat cut angles. Licensed carpentry tool."
        slug="carpenter-stair-calculator"
      />
      <div className="max-w-4xl mx-auto px-4 py-10 space-y-8">
        {/* Header */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-mono tracking-widest text-yellow-400 uppercase">Carpenters</span>
            <span className="text-zinc-500">·</span>
            <span className="text-xs text-foreground/60">IRC 2021 R311</span>
          </div>
          <h1 className="text-3xl font-bold font-display text-foreground">Stair Calculator</h1>
          <p className="text-muted-foreground mt-1 text-sm">
            Riser count · riser height · tread depth · stringer length · plumb and seat cut angles · IRC 7¾" / 10" code check
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Inputs */}
          <div className="space-y-4 bg-card border border-border rounded-xl p-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Inputs</h2>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Total Rise</label>
              <div className="flex gap-2 items-center">
                <input type="number" min={0} value={riseWholeFt}
                  onChange={e => setRiseWholeFt(Number(e.target.value))}
                  className="w-20 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <span className="text-xs text-muted-foreground">ft</span>
                <input type="number" min={0} max={11.99} step={0.125} value={riseIn}
                  onChange={e => setRiseIn(Number(e.target.value))}
                  className="w-20 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                <span className="text-xs text-muted-foreground">in</span>
              </div>
              <p className="text-xs text-foreground/60 mt-1">
                Floor surface to floor surface — {fmtIn(riseWholeFt * 12 + riseIn, 3)} total
              </p>
            </div>

            <div>
              <label className="block text-xs text-muted-foreground mb-1">Tread Depth (in)</label>
              <input type="number" min={6} max={20} step={0.125} value={treadIn}
                onChange={e => setTreadIn(Number(e.target.value))}
                className="w-28 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              <p className="text-xs text-foreground/60 mt-1">Nose to nose. IRC min 10"</p>
            </div>

            <div className="flex items-center gap-2">
              <input type="checkbox" id="manualCount" checked={manualCount}
                onChange={e => setManualCount(e.target.checked)}
                className="rounded border-border" />
              <label htmlFor="manualCount" className="text-xs text-muted-foreground cursor-pointer">
                Override riser count manually
              </label>
            </div>
            {manualCount && (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Riser Count</label>
                <input type="number" min={2} max={50} value={riserCount}
                  onChange={e => setRiserCount(Number(e.target.value))}
                  className="w-24 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
              </div>
            )}

            <div className="flex items-center gap-2">
              <input type="checkbox" id="useHeadroom" checked={useHeadroom}
                onChange={e => setUseHeadroom(e.target.checked)}
                className="rounded border-border" />
              <label htmlFor="useHeadroom" className="text-xs text-muted-foreground cursor-pointer">
                Check headroom clearance
              </label>
            </div>
            {useHeadroom && (
              <div>
                <label className="block text-xs text-muted-foreground mb-1">Available Headroom</label>
                <div className="flex gap-2 items-center">
                  <input type="number" min={0} value={headroomFt}
                    onChange={e => setHeadroomFt(Number(e.target.value))}
                    className="w-20 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                  <span className="text-xs text-muted-foreground">ft</span>
                  <input type="number" min={0} max={11} step={1} value={headroomIn}
                    onChange={e => setHeadroomIn(Number(e.target.value))}
                    className="w-20 bg-background border border-border rounded px-2 py-1.5 text-sm text-right" />
                  <span className="text-xs text-muted-foreground">in</span>
                </div>
                <p className="text-xs text-foreground/60 mt-1">IRC min 6'-8" (80")</p>
              </div>
            )}
          </div>

          {/* Results */}
          <div className="space-y-3 bg-card border border-border rounded-xl p-5">
            <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">Results</h2>

            <div className="grid grid-cols-2 gap-3">
              <Stat label="Riser Count"    value={result.riserCount.toString()} />
              <Stat label="Tread Count"    value={(result.riserCount - 1).toString()} />
              <Stat label="Riser Height"   value={fmtIn(result.riserHeight)} />
              <Stat label="Tread Depth"    value={fmtIn(result.treadDepth)} />
              <Stat label="Total Rise"     value={inchesToFtIn(result.totalRise)} />
              <Stat label="Total Run"      value={inchesToFtIn(result.totalRun)} />
              <Stat label="Stringer Length" value={inchesToFtIn(result.stringerLength)} />
              <Stat label="Stringer Feet"  value={`${(result.stringerLength / 12).toFixed(3)} ft`} />
              <Stat label="Plumb Cut"      value={degToFrac(result.plumbCutAngle)} />
              <Stat label="Seat Cut"       value={degToFrac(result.seatCutAngle)} />
            </div>

            {/* Rise:Run ratio */}
            <div className="bg-yellow-500/5 border border-yellow-500/15 rounded-lg p-3 mt-2">
              <p className="text-xs text-yellow-300 font-mono">
                Comfort Rule Check: 2R + T = {(2 * result.riserHeight + result.treadDepth).toFixed(2)}"
                &nbsp;{(2 * result.riserHeight + result.treadDepth) >= 24 && (2 * result.riserHeight + result.treadDepth) <= 25
                  ? "✓ Ideal (24–25\")" : "⚠ Outside comfort zone 24–25\""}
              </p>
              <p className="text-xs text-foreground/60 mt-1">
                Blondel's formula: 2 × riser + tread should fall between 24" and 25" for comfortable climbing
              </p>
            </div>
          </div>
        </div>

        {/* Code Compliance */}
        <div className="bg-card border border-border rounded-xl p-5 space-y-3">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400">IRC 2021 Code Compliance</h2>
          <div className="flex flex-wrap gap-2">
            <span className={`text-xs px-3 py-1 rounded-full border font-mono ${badgeClass(result.ircRiserOk)}`}>
              Riser {fmtIn(result.riserHeight, 3)} {result.ircRiserOk ? "≤" : ">"} 7¾" max
            </span>
            <span className={`text-xs px-3 py-1 rounded-full border font-mono ${badgeClass(result.ircTreadOk)}`}>
              Tread {fmtIn(result.treadDepth, 1)} {result.ircTreadOk ? "≥" : "<"} 10" min
            </span>
            {result.headroomOk !== null && (
              <span className={`text-xs px-3 py-1 rounded-full border font-mono ${badgeClass(result.headroomOk)}`}>
                Headroom {headroomFt}'{headroomIn}" {result.headroomOk ? "≥" : "<"} 6'-8" min
              </span>
            )}
          </div>
          <ul className="space-y-1">
            {result.codeNotes.map((note, i) => (
              <li key={i} className="text-xs text-muted-foreground flex items-start gap-1.5">
                <span className="text-yellow-400 mt-0.5">›</span>{note}
              </li>
            ))}
          </ul>
        </div>

        {/* Stringer layout table */}
        <div className="bg-card border border-border rounded-xl p-5">
          <h2 className="font-semibold text-sm uppercase tracking-widest text-yellow-400 mb-3">Stringer Step Layout</h2>
          <p className="text-xs text-foreground/60 mb-3">
            Cumulative rise and run measurements from the base of the stringer — for laying out with framing square
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs font-mono">
              <thead>
                <tr className="border-b border-border text-foreground/60">
                  <th className="text-left py-1 pr-4">Step #</th>
                  <th className="text-right py-1 pr-4">Cum. Rise</th>
                  <th className="text-right py-1 pr-4">Cum. Run</th>
                  <th className="text-right py-1">Hyp. (stringer)</th>
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: result.riserCount }, (_, i) => {
                  const cumRise = (i + 1) * result.riserHeight;
                  const cumRun  = i * result.treadDepth;
                  const hyp     = Math.sqrt(cumRise * cumRise + cumRun * cumRun);
                  return (
                    <tr key={i} className="border-b border-border/30 hover:bg-white/2">
                      <td className="py-1 pr-4 text-yellow-400">Step {i + 1}</td>
                      <td className="py-1 pr-4 text-right text-muted-foreground">{inchesToFtIn(cumRise)}</td>
                      <td className="py-1 pr-4 text-right text-muted-foreground">{inchesToFtIn(cumRun)}</td>
                      <td className="py-1 text-right text-foreground/60">{inchesToFtIn(hyp)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Reference */}
        <div className="text-xs text-zinc-500 space-y-1 border-t border-border pt-4">
          <p><strong className="text-foreground/60">Reference:</strong> IRC 2021 §R311.7 — Stairways</p>
          <p>R311.7.5.1: Max riser 7¾" · R311.7.5.2: Min tread 10" (nose to nose) · R311.7.2: Min headroom 6'-8"</p>
          <p>Blondel's formula: 2R + T = 24"–25" (comfort design rule, not code)</p>
        </div>
      </div>
    </>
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
