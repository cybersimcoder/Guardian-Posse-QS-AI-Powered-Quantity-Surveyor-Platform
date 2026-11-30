import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";

// ─── Knurl Pitch Standards ─────────────────────────────────────────────────────

const KNURL_PITCHES = [
  { label:"Very Fine — 160 DP",  dp:160, tpi_equiv:160,  pitch_in:0.006250, desc:"Precision instruments, thin handles" },
  { label:"Fine — 128 DP",       dp:128, tpi_equiv:128,  pitch_in:0.007813, desc:"Medical devices, electronics" },
  { label:"Standard Fine — 96 DP", dp:96,tpi_equiv:96,   pitch_in:0.010417, desc:"Light-duty handles, small diameter" },
  { label:"Medium — 64 DP",      dp:64,  tpi_equiv:64,   pitch_in:0.015625, desc:"Most common — general purpose" },
  { label:"Coarse — 48 DP",      dp:48,  tpi_equiv:48,   pitch_in:0.020833, desc:"Heavy handles, high-torque grip" },
  { label:"Extra Coarse — 32 DP",dp:32,  tpi_equiv:32,   pitch_in:0.031250, desc:"Maximum grip, large diameter parts" },
  { label:"Custom",              dp:0,   tpi_equiv:0,    pitch_in:0,        desc:"Enter pitch manually below" },
];

const KNURL_TYPES = [
  { key:"straight", label:"Straight Knurl",  angle:0,  desc:"Grooves parallel to axis — good grip, easy to cut" },
  { key:"diamond",  label:"Diamond Knurl",   angle:30, desc:"Crossed pattern — best grip, two passes required" },
  { key:"left",     label:"Left-Hand Helix", angle:30, desc:"Single helix — decorative or left-hand engagement" },
];

// ─── Calculation Engine ────────────────────────────────────────────────────────

interface KnurlResult {
  targetDia: number;
  pitch: number;
  dp: number;
  actualGrooves: number;
  goodDiameters: { dia: number; grooves: number; variance: number }[];
  nearestBelow: { dia: number; grooves: number; variance: number };
  nearestAbove: { dia: number; grooves: number; variance: number };
  latheError: number; // % circumference error if running target dia
  advice: string;
}

function calculateKnurl(targetDia: number, pitch: number, dp: number): KnurlResult {
  const circ = Math.PI * targetDia;
  const floatGrooves = circ / pitch;
  const roundedGrooves = Math.round(floatGrooves);
  const error = Math.abs(floatGrooves - roundedGrooves) / roundedGrooves * 100;

  // Generate 20 good diameters above and below target
  const results: { dia: number; grooves: number; variance: number }[] = [];
  const nStart = Math.max(4, Math.round(floatGrooves) - 15);
  for (let n = nStart; n <= nStart + 30; n++) {
    const goodDia = (n * pitch) / Math.PI;
    const variance = goodDia - targetDia;
    results.push({ dia: goodDia, grooves: n, variance });
  }

  const below = results.filter(r => r.variance <= 0).sort((a, b) => b.dia - a.dia)[0] ?? results[0];
  const above = results.filter(r => r.variance >= 0).sort((a, b) => a.dia - b.dia)[0] ?? results[results.length - 1];

  let advice = "";
  if (error < 0.5) {
    advice = "Your target diameter is nearly perfect for clean knurl tracking. Machine to nominal diameter.";
  } else if (error < 2.0) {
    advice = `Small tracking error (${error.toFixed(2)}%). Acceptable for most applications — adjust to nearest good diameter for precision work.`;
  } else {
    advice = `Tracking error ${error.toFixed(2)}% — expect a "drunken" or double-tracking knurl at nominal diameter. Turn to ${below.dia.toFixed(4)}" or ${above.dia.toFixed(4)}" before knurling.`;
  }

  return {
    targetDia, pitch, dp,
    actualGrooves: roundedGrooves,
    goodDiameters: results.slice(0, 15),
    nearestBelow: below,
    nearestAbove: above,
    latheError: error,
    advice,
  };
}

// ─── Visual Knurl Preview ──────────────────────────────────────────────────────

function KnurlPreview({ type, grooves }: { type: string; grooves: number }) {
  const r = 55; const cx = 65; const cy = 65;
  const visGrooves = Math.min(grooves, 48);
  const angleStep = (2 * Math.PI) / visGrooves;

  const grooveLines = Array.from({ length: visGrooves }, (_, i) => {
    const a = i * angleStep;
    const x1 = cx + (r - 4) * Math.cos(a);
    const y1 = cy + (r - 4) * Math.sin(a);
    const x2 = cx + (r + 2) * Math.cos(a);
    const y2 = cy + (r + 2) * Math.sin(a);
    return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="rgba(0,204,160,0.5)" strokeWidth="1" />;
  });

  const diamondLines = type === "diamond" ? Array.from({ length: visGrooves }, (_, i) => {
    const a = i * angleStep + 0.5;
    const x1 = cx + (r - 4) * Math.cos(a);
    const y1 = cy + (r - 4) * Math.sin(a);
    const x2 = cx + (r + 2) * Math.cos(a);
    const y2 = cy + (r + 2) * Math.sin(a);
    return <line key={`d${i}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--clr-gold)" strokeWidth="1" />;
  }) : [];

  return (
    <svg viewBox="0 0 130 130" className="w-32 h-32">
      <circle cx={cx} cy={cy} r={r} fill="rgba(0,204,160,0.05)" stroke="rgba(0,204,160,0.3)" strokeWidth="1.5" />
      {grooveLines}
      {diamondLines}
      <circle cx={cx} cy={cy} r={3} fill="rgba(0,204,160,0.3)" />
      <text x={cx} y={130} textAnchor="middle" fontSize="8" fill="rgba(255,255,255,0.65)" fontFamily="monospace">{grooves} grooves</text>
    </svg>
  );
}

// ─── Main ─────────────────────────────────────────────────────────────────────

export default function MachinistKnurling() {
  const [targetDia, setTargetDia] = useState("");
  const [pitchIdx, setPitchIdx] = useState(3); // 64 DP default
  const [customPitch, setCustomPitch] = useState("");
  const [knurlType, setKnurlType] = useState("diamond");
  const [unit, setUnit] = useState<"inch" | "mm">("inch");

  const pitch = useMemo(() => {
    const std = KNURL_PITCHES[pitchIdx];
    if (std.dp === 0) return parseFloat(customPitch) || 0;
    return std.pitch_in;
  }, [pitchIdx, customPitch]);

  const dp = KNURL_PITCHES[pitchIdx].dp;

  const result = useMemo((): KnurlResult | null => {
    const d = unit === "mm" ? parseFloat(targetDia) / 25.4 : parseFloat(targetDia);
    if (!d || !pitch || d <= 0 || pitch <= 0) return null;
    return calculateKnurl(d, pitch, dp);
  }, [targetDia, pitch, dp, unit]);

  const errColor = result ? (result.latheError < 0.5 ? "var(--clr-ok)" : result.latheError < 2.0 ? "var(--clr-gold)" : "#f97316") : "var(--clr-ok)";

  return (
    <>
      <SiteMeta title="Knurling Calculator — Clean Track Diameter | Kojie.works" description="Calculate the exact workpiece diameter for clean-tracking knurl patterns. Eliminates drunken knurl by finding diameters where the knurl pitch divides evenly into the circumference." keywords="knurling calculator, knurl tracker, drunken knurl fix, knurl pitch diameter, machinist knurling, lathe knurling" path="/machinist-knurling" />

      <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
        <div>
          <p className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: "var(--clr-gold)" }}>Machine Shop · Precision Knurling</p>
          <h1 className="text-3xl font-display font-black text-foreground mb-1">Knurling Tracker Calculator</h1>
          <p className="text-sm text-muted-foreground leading-relaxed">Fix the drunken knurl — find the exact diameter where your knurl pitch tracks cleanly. The knurl wheel must return to the same groove it started in, or it double-tracks.</p>
        </div>

        <div className="rounded-xl border p-4 space-y-1" style={{ borderColor: "var(--clr-gold-border)", background: "var(--clr-gold-bg)" }}>
          <p className="text-xs font-mono font-bold" style={{ color: "var(--clr-gold)" }}>The Problem Most Machinists Solve By Trial and Error</p>
          <p className="text-[13px] text-muted-foreground leading-relaxed">For a knurl pattern to track cleanly, the circumference of the workpiece must be an exact integer multiple of the knurl pitch. If it's not, the wheel wanders — creating a "drunken" or double-pattern knurl. The formula: <span className="text-foreground font-mono">Good Diameter = (n × pitch) / π</span> for any integer n. This calculator finds the nearest clean diameters above and below your target.</p>
        </div>

        <div className="grid sm:grid-cols-2 gap-6">
          <div className="space-y-4">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground">Target Diameter</label>
                <div className="flex gap-1">
                  <button onClick={() => setUnit("inch")} className={`px-2.5 py-0.5 text-[13px] font-mono rounded transition-all ${unit === "inch" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>inch</button>
                  <button onClick={() => setUnit("mm")} className={`px-2.5 py-0.5 text-[13px] font-mono rounded transition-all ${unit === "mm" ? "bg-primary text-primary-foreground" : "bg-card border border-border text-muted-foreground"}`}>mm</button>
                </div>
              </div>
              <input type="number" step={unit === "mm" ? "0.1" : "0.001"} value={targetDia} onChange={e => setTargetDia(e.target.value)} placeholder={unit === "mm" ? "25.4" : "1.0000"}
                className="w-full px-3 py-2.5 rounded-xl bg-card border border-border text-sm font-mono text-foreground focus:outline-none focus:border-primary/60" />
              <div className="flex flex-wrap gap-1 mt-1.5">
                {(unit === "mm" ? ["10","12","16","20","25","32","38","50"] : ["0.375","0.500","0.625","0.750","1.000","1.250","1.500","2.000"]).map(v => (
                  <button key={v} onClick={() => setTargetDia(v)} className="px-2 py-0.5 text-[13px] font-mono rounded bg-primary/10 text-primary hover:bg-primary/20">{v}</button>
                ))}
              </div>
            </div>

            <div>
              <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Knurl Pitch / Diametral Pitch</label>
              <div className="space-y-1">
                {KNURL_PITCHES.map((p, i) => (
                  <button key={i} onClick={() => setPitchIdx(i)}
                    className={`w-full text-left px-3 py-2 rounded-lg border transition-all ${pitchIdx === i ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/30"}`}>
                    <div className={`text-xs font-semibold ${pitchIdx === i ? "text-primary" : "text-foreground"}`}>{p.label}</div>
                    <div className="text-[13px] text-muted-foreground">{p.dp > 0 ? `Pitch: ${p.pitch_in.toFixed(6)}" (${(p.pitch_in * 25.4).toFixed(4)} mm)` : "Enter custom pitch below"} · {p.desc}</div>
                  </button>
                ))}
              </div>
              {KNURL_PITCHES[pitchIdx].dp === 0 && (
                <input type="number" step="0.001" value={customPitch} onChange={e => setCustomPitch(e.target.value)} placeholder="Pitch in inches (e.g. 0.01562)"
                  className="mt-2 w-full px-3 py-2 rounded-xl bg-card border border-border text-sm font-mono text-foreground focus:outline-none focus:border-primary/60" />
              )}
            </div>

            <div>
              <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground mb-1.5 block">Knurl Type</label>
              <div className="grid grid-cols-3 gap-2">
                {KNURL_TYPES.map(t => (
                  <button key={t.key} onClick={() => setKnurlType(t.key)}
                    className={`p-2 rounded-lg border text-center transition-all ${knurlType === t.key ? "border-primary bg-primary/10" : "border-border bg-card hover:border-primary/30"}`}>
                    <div className={`text-[13px] font-mono font-bold ${knurlType === t.key ? "text-primary" : "text-foreground"}`}>{t.label}</div>
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {result ? (
              <>
                <div className="rounded-xl border border-border p-4 bg-card space-y-4">
                  <div className="flex items-center justify-center">
                    <KnurlPreview type={knurlType} grooves={result.actualGrooves} />
                  </div>

                  <div className="rounded-xl p-3 border" style={{ borderColor: errColor + "40", background: errColor + "10" }}>
                    <p className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: errColor }}>Tracking Error at Target Diameter</p>
                    <p className="text-3xl font-black font-mono" style={{ color: errColor }}>{result.latheError.toFixed(2)}%</p>
                    <p className="text-[13px] text-muted-foreground mt-1 leading-relaxed">{result.advice}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl p-3 border border-border text-center">
                      <p className="text-[13px] font-mono text-muted-foreground mb-1">Turn DOWN to</p>
                      <p className="text-xl font-black font-mono" style={{ color: "var(--clr-ok)" }}>{result.nearestBelow.dia.toFixed(4)}"</p>
                      <p className="text-[13px] font-mono text-muted-foreground">{(result.nearestBelow.dia * 25.4).toFixed(3)} mm</p>
                      <p className="text-[13px] font-mono mt-1" style={{ color: "var(--clr-ok)" }}>{result.nearestBelow.grooves} grooves</p>
                      <p className="text-[13px] text-muted-foreground">{Math.abs(result.nearestBelow.variance * 1000).toFixed(1)} thou from target</p>
                    </div>
                    <div className="rounded-xl p-3 border border-border text-center">
                      <p className="text-[13px] font-mono text-muted-foreground mb-1">Turn UP to</p>
                      <p className="text-xl font-black font-mono" style={{ color: "#818cf8" }}>{result.nearestAbove.dia.toFixed(4)}"</p>
                      <p className="text-[13px] font-mono text-muted-foreground">{(result.nearestAbove.dia * 25.4).toFixed(3)} mm</p>
                      <p className="text-[13px] font-mono mt-1" style={{ color: "#818cf8" }}>{result.nearestAbove.grooves} grooves</p>
                      <p className="text-[13px] text-muted-foreground">{Math.abs(result.nearestAbove.variance * 1000).toFixed(1)} thou from target</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border overflow-hidden">
                  <div className="px-3 py-2 bg-card border-b border-border">
                    <p className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground">All Clean-Tracking Diameters Near {parseFloat(targetDia).toFixed(unit === "mm" ? 1 : 4)}{unit === "mm" ? " mm" : "\""}</p>
                  </div>
                  <div className="max-h-60 overflow-y-auto">
                    <table className="w-full">
                      <thead className="bg-card sticky top-0">
                        <tr>
                          <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Grooves</th>
                          <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Diameter (in)</th>
                          <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Diameter (mm)</th>
                          <th className="px-3 py-2 text-left text-[13px] font-mono font-bold uppercase text-muted-foreground">Δ from Target</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.goodDiameters.map((r, i) => {
                          const isTarget = Math.abs(r.variance) < 0.0001;
                          const isNearest = r.grooves === result.nearestBelow.grooves || r.grooves === result.nearestAbove.grooves;
                          return (
                            <tr key={i} className={isNearest ? "bg-primary/10" : "hover:bg-primary/5"}>
                              <td className="px-3 py-2 text-xs font-mono border-t border-border/50" style={{ color: "var(--clr-gold)" }}>{r.grooves}</td>
                              <td className="px-3 py-2 text-xs font-mono border-t border-border/50 text-foreground">{r.dia.toFixed(4)}"</td>
                              <td className="px-3 py-2 text-xs font-mono border-t border-border/50 text-muted-foreground">{(r.dia * 25.4).toFixed(3)}</td>
                              <td className="px-3 py-2 text-xs font-mono border-t border-border/50" style={{ color: isTarget ? "var(--clr-ok)" : r.variance > 0 ? "#818cf8" : "#f97316" }}>
                                {r.variance >= 0 ? "+" : ""}{(r.variance * 1000).toFixed(2)} thou
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="rounded-2xl border border-dashed border-border p-10 text-center">
                <p className="text-muted-foreground text-sm">Enter a target diameter and select a knurl pitch to find clean-tracking diameters</p>
              </div>
            )}
          </div>
        </div>

        <div className="rounded-xl border border-border p-4 space-y-2 bg-card text-[13px] font-mono text-muted-foreground leading-relaxed">
          <p className="font-bold text-foreground text-xs">Shop Notes</p>
          <p>• <span className="text-foreground">Diamond knurl</span> requires two passes — left-hand and right-hand wheels. Each must be aligned before engaging. Cross-slide pressure must be consistent.</p>
          <p>• <span className="text-foreground">Feed rate</span>: 0.015–0.020 IPR for most knurls. Slow feed = more pressure = deeper groove. Increase RPM to reduce pressure on the part.</p>
          <p>• <span className="text-foreground">Knurl before turning to final OD</span>: the knurl raises the surface by 0.003–0.008". Knurl first, then turn to finish diameter if tolerance matters.</p>
          <p>• <span className="text-foreground">Lubrication</span>: cutting oil improves groove quality in steel. Dry in aluminum — oil can load the knurl wheel.</p>
        </div>
      </div>
    </>
  );
}
