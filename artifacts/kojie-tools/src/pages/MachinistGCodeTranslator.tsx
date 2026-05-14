import { useState, useCallback } from "react";
import SiteMeta from "@/components/SiteMeta";
import { ChevronRight, RotateCcw, Copy, CheckCircle, Zap } from "lucide-react";

// ─── Parsing ──────────────────────────────────────────────────────────────────

function parseFraction(s: string): number | null {
  const m = s.match(/^(\d+)\s*\/\s*(\d+)$/);
  if (m) return Number(m[1]) / Number(m[2]);
  const m2 = s.match(/^(\d+)-(\d+)\s*\/\s*(\d+)$/);
  if (m2) return Number(m2[1]) + Number(m2[2]) / Number(m2[3]);
  return null;
}

function extractDim(text: string, patterns: RegExp[]): number | null {
  for (const pat of patterns) {
    const m = text.match(pat);
    if (!m) continue;
    const raw = m[1] ?? m[0];
    const frac = parseFraction(raw.trim());
    if (frac !== null) return frac;
    const n = parseFloat(raw);
    if (!isNaN(n)) return n;
  }
  return null;
}

function nearestDrillLabel(d: number): string {
  const fracs = [1/64,1/32,3/64,1/16,5/64,3/32,7/64,1/8,9/64,5/32,11/64,3/16,13/64,7/32,15/64,1/4,17/64,9/32,19/64,5/16,21/64,11/32,23/64,3/8,25/64,13/32,27/64,7/16,29/64,15/32,31/64,1/2,17/32,9/16,19/32,5/8,21/32,11/16,23/32,3/4,25/32,13/16,27/32,7/8,29/32,15/16,31/32,1];
  const fracNames = ["1/64","1/32","3/64","1/16","5/64","3/32","7/64","1/8","9/64","5/32","11/64","3/16","13/64","7/32","15/64","1/4","17/64","9/32","19/64","5/16","21/64","11/32","23/64","3/8","25/64","13/32","27/64","7/16","29/64","15/32","31/64","1/2","17/32","9/16","19/32","5/8","21/32","11/16","23/32","3/4","25/32","13/16","27/32","7/8","29/32","15/16","31/32","1"];
  let best = 0; let bestDiff = Infinity;
  for (let i = 0; i < fracs.length; i++) {
    const diff = Math.abs(fracs[i] - d);
    if (diff < bestDiff) { bestDiff = diff; best = i; }
  }
  return `${fracNames[best]}" (${fracs[best].toFixed(4)}")`;
}

function feedForDrill(d: number, material: string): number {
  const chipLoad = material.includes("alum") ? 0.004 : material.includes("stain") ? 0.001 : 0.002;
  const rpm = sfmForDrill(d, material) * 12 / (Math.PI * d);
  return Math.round(rpm * 2 * chipLoad * 10) / 10;
}

function sfmForDrill(d: number, material: string): number {
  if (material.includes("alum")) return 200;
  if (material.includes("stain")) return 50;
  if (material.includes("titan") || material.includes("ti-6")) return 25;
  if (material.includes("inconel") || material.includes("super")) return 12;
  if (material.includes("cast")) return 65;
  if (material.includes("brass") || material.includes("bronze")) return 150;
  if (material.includes("plastic") || material.includes("delrin")) return 250;
  return 90; // mild steel default
}

function rpmForDrill(d: number, material: string): number {
  const sfm = sfmForDrill(d, material);
  return Math.round((sfm * 12) / (Math.PI * d));
}

// ─── G-code Generation ────────────────────────────────────────────────────────

interface ParseResult {
  gcode: string;
  conversational: string;
  mazatrol: string;
  summary: string;
  warnings: string[];
}

function translate(input: string): ParseResult {
  const t = input.toLowerCase();
  const warnings: string[] = [];
  const lines: string[] = [];
  const conv: string[] = [];
  const maz: string[] = [];
  let summary = "";

  // Extract dimensions
  const x = extractDim(t, [/x[-\s]?([\d\s\/\-\.]+)\s*(?:inch|in|")?/i, /x\s*([\d\/\.]+)/i]);
  const y = extractDim(t, [/y[-\s]?([\d\s\/\-\.]+)\s*(?:inch|in|")?/i, /y\s*([\d\/\.]+)/i]);
  const z = extractDim(t, [/(?:deep|depth|z)[-\s]?([\d\s\/\-\.]+)\s*(?:inch|in|")?/i]);
  const dia = extractDim(t, [/([\d\s\/\-\.]+)\s*(?:inch|in|")?\s*(?:diameter|dia|hole|drill|bore|tap|end mill|cutter)/i, /drill\s+(?:a\s+)?([\d\/\.]+)/i, /([\d\/\.]+)\s*(?:diameter|dia)/i]);
  const peck = extractDim(t, [/(?:peck|q)[-\s]?([\d\s\/\-\.]+)\s*(?:inch|in|")?/i]);
  const width = extractDim(t, [/(?:wide?|width)[-\s]?([\d\s\/\-\.]+)\s*(?:inch|in|")?/i]);
  const feed = extractDim(t, [/(?:feed|ipm)\s*(?:of\s+|at\s+)?([\d\.]+)/i]);

  // Material hint
  const matHint = t.includes("alum") ? "aluminum" : t.includes("stainless") ? "stainless" : t.includes("titan") ? "titanium" : t.includes("brass") ? "brass" : "mild steel";

  // Detect operation
  const isDrill   = /drill|drilling|bore\s+hole|spot\s*drill|center\s*drill/.test(t);
  const isTap     = /tap|tapping|thread|threaded\s*hole/.test(t);
  const isMill    = /mill|pocket|slot|profile|contour|face\s*mill|end\s*mill|cut/.test(t) && !isDrill && !isTap;
  const isTurn    = /turn|turning|od\s*turn|lathe/.test(t);
  const isReam    = /ream|reaming/.test(t);
  const isChamfer = /chamfer|deburr|45\s*deg/.test(t);
  const isSpot    = /spot|center\s*drill/.test(t);
  const isPeck    = !!peck || /peck/.test(t);

  const xStr  = x !== null ? x.toFixed(4) : "0.0000";
  const yStr  = y !== null ? y.toFixed(4) : "0.0000";
  const zStr  = z !== null ? (-Math.abs(z)).toFixed(4) : "-1.0000";
  const diaStr = dia !== null ? dia.toFixed(4) : "?";
  const peckStr = peck !== null ? peck.toFixed(4) : dia !== null ? (dia * 0.5).toFixed(4) : "0.2500";

  if (isDrill || isSpot) {
    const dLabel = dia ? nearestDrillLabel(dia) : "specified size";
    const rpm = dia ? rpmForDrill(dia, matHint) : 1000;
    const fr = dia ? feedForDrill(dia, matHint) : 5.0;
    const cycle = isPeck ? "G83" : "G81";
    const cycleDesc = isPeck ? "Peck drilling cycle" : "Standard drilling cycle";
    summary = `Drilling: ø${diaStr}" × ${Math.abs(parseFloat(zStr)).toFixed(4)}" deep at X${xStr} Y${yStr}`;
    lines.push(
      `( ─── DRILLING · ø${diaStr}" × ${Math.abs(parseFloat(zStr)).toFixed(4)}" DEEP ─── )`,
      `( Nearest standard drill: ${dLabel} )`,
      `( Material estimate: ${matHint} )`,
      ``,
      `T1 M6                    ( Load drill ø${diaStr}" )`,
      `G54 G17 G21 G90          ( Work offset, XY plane, mm, absolute )`,
      `M8                       ( Coolant on )`,
      `S${rpm} M3                ( ${sfmForDrill(dia ?? 0.5, matHint)} SFM / ${rpm} RPM, CW )`,
      `G0 X${xStr} Y${yStr}`,
      `G43 H1 Z0.1000           ( Apply tool length offset )`,
      cycle === "G83"
        ? `G83 Z${zStr} R0.1000 Q${peckStr} F${fr.toFixed(1)}  ( ${cycleDesc} — Q=peck depth )` 
        : `G81 Z${zStr} R0.1000 F${fr.toFixed(1)}          ( ${cycleDesc} )`,
      `G80                      ( Cancel canned cycle )`,
      `G0 Z2.0000               ( Retract )`,
      `M9 M5                    ( Coolant & spindle off )`,
      `M30                      ( End program )`,
    );
    conv.push(
      `STEP 1 — Load your ø${diaStr}" drill. Nearest standard: ${dLabel}.`,
      `STEP 2 — Set spindle to ${rpm} RPM (${sfmForDrill(dia ?? 0.5, matHint)} SFM in ${matHint}). Adjust for your actual material.`,
      `STEP 3 — Set work zero (G54) at your part origin.`,
      `STEP 4 — Rapid to X${xStr} Y${yStr}, apply tool length offset.`,
      isPeck
        ? `STEP 5 — Peck drill to Z${zStr} with ${peckStr}" pecks at ${fr.toFixed(1)} IPM. G83 clears chips automatically.`
        : `STEP 5 — Drill straight through to Z${zStr} at ${fr.toFixed(1)} IPM.`,
      `STEP 6 — Cancel cycle (G80), retract, shut down.`,
    );
    maz.push(
      `( MAZATROL CONVERSATIONAL )`,
      `UNIT: DRILL`,
      `  TOOL NO.: 1    DIA: ${diaStr}`,
      `  SPINDLE:  ${rpm} RPM   FEED: ${fr.toFixed(1)} IPM`,
      `  X: ${xStr}   Y: ${yStr}   DEPTH: ${Math.abs(parseFloat(zStr)).toFixed(4)}`,
      `  PECK: ${isPeck ? peckStr : "NONE"}    COOLANT: ON`,
    );
    if (!dia) warnings.push("Drill diameter not clearly specified — verify tool size before running.");
  }

  else if (isTap) {
    const tpiGuess = dia ? (dia < 0.25 ? 32 : dia < 0.375 ? 20 : dia < 0.5 ? 16 : dia < 0.75 ? 13 : 10) : 20;
    const tapRpm = 200;
    const tapFeed = (1 / tpiGuess) * tapRpm;
    summary = `Tapping: ø${diaStr}" × ${tpiGuess} TPI at X${xStr} Y${yStr}`;
    lines.push(
      `( ─── TAPPING · ø${diaStr}" × ${tpiGuess} TPI ─── )`,
      `( *** VERIFY TPI from tap before running *** )`,
      ``,
      `T2 M6                    ( Load ø${diaStr}" × ${tpiGuess} TPI tap )`,
      `M8`,
      `S${tapRpm} M3`,
      `G0 X${xStr} Y${yStr}`,
      `G43 H2 Z0.5000`,
      `G84 Z${zStr} R0.5000 F${tapFeed.toFixed(3)}  ( Rigid tapping: F = (1/TPI) × RPM = ${tapFeed.toFixed(3)} IPM )`,
      `G80`,
      `G0 Z2.0000`,
      `M9 M5`,
      `M30`,
    );
    conv.push(
      `STEP 1 — Load your ø${diaStr}" × ${tpiGuess} TPI tap. VERIFY TPI from the actual tap.`,
      `STEP 2 — Confirm rigid tapping is enabled on your machine (M29 or control setting).`,
      `STEP 3 — Feed rate = 1/TPI × RPM = ${tapFeed.toFixed(3)} IPM. The machine synchronizes spindle and Z automatically.`,
      `STEP 4 — G84 rigid tap to Z${zStr}, R-plane 0.5" above surface.`,
      `STEP 5 — Spindle reverses automatically to retract. Do NOT manually jog.`,
    );
    maz.push(
      `( MAZATROL CONVERSATIONAL )`,
      `UNIT: TAP`,
      `  TOOL NO.: 2    DIA: ${diaStr}    TPI: ${tpiGuess}`,
      `  SPINDLE: ${tapRpm} RPM    FEED: ${tapFeed.toFixed(3)} IPM`,
      `  X: ${xStr}   Y: ${yStr}   DEPTH: ${Math.abs(parseFloat(zStr)).toFixed(4)}`,
      `  RIGID TAP: YES    COOLANT: ON`,
    );
    warnings.push(`Verify actual TPI from tap — ${tpiGuess} TPI estimated from ø${diaStr}" nominal.`);
  }

  else if (isMill) {
    const isSlot = /slot/.test(t);
    const isPocket = /pocket/.test(t);
    const wocPct = isSlot ? 1.0 : isPocket ? 0.75 : 0.5;
    const toolDia = dia ?? 0.5;
    const sfm = matHint.includes("alum") ? 600 : matHint.includes("stain") ? 120 : 200;
    const rpm = Math.round(sfm * 12 / (Math.PI * toolDia));
    const cl = matHint.includes("alum") ? 0.003 : matHint.includes("stain") ? 0.001 : 0.002;
    const fr = feed ?? Math.round(rpm * 4 * cl * 10) / 10;
    const doc = toolDia * (isSlot ? 0.25 : 0.5);
    summary = `${isSlot ? "Slot" : isPocket ? "Pocket" : "End"} milling: ø${diaStr}" at ${rpm} RPM`;
    lines.push(
      `( ─── ${isSlot ? "SLOT" : isPocket ? "POCKET" : "PROFILE"} MILLING · ø${diaStr}" END MILL ─── )`,
      `( WOC: ${(wocPct * 100).toFixed(0)}% · DOC: ${doc.toFixed(4)}" · Material: ${matHint} )`,
      ``,
      `T3 M6                    ( Load ø${diaStr}" end mill )`,
      `G54 G17 G90`,
      `M8`,
      `S${rpm} M3               ( ${sfm} SFM / ${rpm} RPM )`,
      `G0 X${xStr} Y${yStr}`,
      `G43 H3 Z0.1000`,
      `G1 Z-${doc.toFixed(4)} F${(fr * 0.3).toFixed(1)}     ( Ramp down at 30% feed )`,
      width ? `G1 X${(parseFloat(xStr) + (width ?? 1)).toFixed(4)} F${fr.toFixed(1)}` : `( ... define toolpath coordinates ... )`,
      `G0 Z2.0000`,
      `M9 M5`,
      `M30`,
    );
    conv.push(
      `STEP 1 — Load ø${diaStr}" end mill, 4 flutes recommended for ${matHint}.`,
      `STEP 2 — Spindle: ${rpm} RPM (${sfm} SFM). Feed: ${fr.toFixed(1)} IPM.`,
      `STEP 3 — Depth of cut: ${doc.toFixed(4)}" (${isSlot ? "conservative — slot" : "0.5× diameter"}). Width of cut: ${(wocPct * 100).toFixed(0)}% (${(toolDia * wocPct).toFixed(4)}").`,
      `STEP 4 — Ramp in at 30% feed, full feed once at depth.`,
      `STEP 5 — ${isSlot ? "Take multiple passes if deep slot." : "Climb mill where possible for better finish."}`,
    );
    maz.push(
      `( MAZATROL CONVERSATIONAL )`,
      `UNIT: MILL`,
      `  TOOL NO.: 3    DIA: ${diaStr}`,
      `  SPINDLE: ${rpm} RPM    FEED: ${fr.toFixed(1)} IPM`,
      `  DOC: ${doc.toFixed(4)}    WOC: ${(toolDia * wocPct).toFixed(4)}`,
      `  COOLANT: ON`,
    );
  }

  else if (isTurn) {
    const sfm = matHint.includes("alum") ? 500 : matHint.includes("stain") ? 100 : 180;
    const toolDia = dia ?? 1.0;
    const rpm = Math.round(sfm * 12 / (Math.PI * toolDia));
    const fr = 0.008;
    summary = `OD Turning: ø${diaStr}" stock at ${rpm} RPM`;
    lines.push(
      `( ─── OD TURNING · ø${diaStr}" STOCK ─── )`,
      ``,
      `T0101                    ( Load OD turning insert )`,
      `G96 S${sfm} M3           ( Constant Surface Speed: ${sfm} SFM )`,
      `G50 S3000                ( Max RPM clamp )`,
      `M8`,
      `G0 X${(toolDia + 0.1).toFixed(4)} Z0.1`,
      `G1 X${(toolDia - 0.04).toFixed(4)} F0.005     ( Face pass )`,
      `G0 Z0.1`,
      `G1 Z${zStr} F${fr}       ( OD turning pass )`,
      `G0 X${(toolDia + 0.5).toFixed(4)}`,
      `M9 M5`,
      `M30`,
    );
    conv.push(
      `STEP 1 — Load OD turning insert. Face the part first.`,
      `STEP 2 — G96 Constant Surface Speed: ${sfm} SFM in ${matHint}. The machine adjusts RPM as diameter changes.`,
      `STEP 3 — Rough: 0.050–0.100" DOC at 0.008–0.012 IPR. Finish: 0.005–0.010" DOC at 0.004 IPR.`,
      `STEP 4 — Turn to Z${zStr} (check sign convention for your machine).`,
      `STEP 5 — Deburr and verify dimensions before parting.`,
    );
    maz.push(
      `( MAZATROL CONVERSATIONAL )`,
      `UNIT: TURN`,
      `  TOOL NO.: 1    TYPE: OD`,
      `  SFM: ${sfm}    MAX RPM: 3000    FEED: ${fr} IPR`,
      `  STOCK DIA: ${diaStr}    FINISH DIA: (define)`,
      `  Z LENGTH: ${Math.abs(parseFloat(zStr)).toFixed(4)}    COOLANT: ON`,
    );
  }

  else if (isReam) {
    const reamer = dia ?? 0.5;
    const sfm = 65;
    const rpm = Math.round(sfm * 12 / (Math.PI * reamer));
    const fr = rpm * 6 * 0.0015;
    summary = `Reaming: ø${diaStr}" at ${rpm} RPM`;
    lines.push(
      `( ─── REAMING · ø${diaStr}" REAMER ─── )`,
      `( Pre-drill: ø${(reamer - 0.010).toFixed(4)}" — leave 0.010–0.015" stock for reamer )`,
      ``,
      `T4 M6                    ( Load ø${diaStr}" reamer )`,
      `M8`,
      `S${rpm} M3               ( 65 SFM — reaming runs slow, feeds fast )`,
      `G0 X${xStr} Y${yStr}`,
      `G43 H4 Z0.1000`,
      `G85 Z${zStr} R0.1000 F${fr.toFixed(1)}  ( Boring/reaming cycle — retracts at feed rate )`,
      `G80`,
      `G0 Z2.0000`,
      `M9 M5`,
      `M30`,
    );
    conv.push(
      `STEP 1 — Pre-drill ø${(reamer - 0.010).toFixed(4)}" — leave exactly 0.010" stock.`,
      `STEP 2 — Load ø${diaStr}" reamer. Never resharpen a reamer without specialized equipment.`,
      `STEP 3 — Slow speed, fast feed: ${rpm} RPM / ${fr.toFixed(1)} IPM.`,
      `STEP 4 — G85 retracts at feed rate — never rapid out of a reamed hole.`,
      `STEP 5 — Flood coolant. Verify bore with plug gage after.`,
    );
    maz.push(
      `( MAZATROL CONVERSATIONAL )`,
      `UNIT: REAM`,
      `  TOOL NO.: 4    DIA: ${diaStr}`,
      `  SPINDLE: ${rpm} RPM    FEED: ${fr.toFixed(1)} IPM`,
      `  X: ${xStr}   Y: ${yStr}   DEPTH: ${Math.abs(parseFloat(zStr)).toFixed(4)}`,
      `  RETRACT: FEED    COOLANT: FLOOD`,
    );
    warnings.push("G85 used — verify retract at feed speed is correct for your control. Some controls use G86 for boring/retract.");
  }

  else {
    summary = "No machining operation recognized";
    lines.push("( Operation not recognized — try keywords: drill, tap, mill, turn, ream, slot, pocket )");
    conv.push("Type a machining operation in plain English. Examples:",
      "  • \"Drill a 3/8 hole 2 inches deep at X1.5 Y0.75 with 1/4 peck depth\"",
      "  • \"Tap 1/4-20 holes 0.75 deep at X0.5 Y0.5 in aluminum\"",
      "  • \"Mill a 0.5 inch slot 1/4 deep, 2 inches long, in 1018 steel\"",
      "  • \"Ream a 0.500 hole to 1.5 deep at X2 Y1\"",
    );
  }

  return {
    gcode: lines.join("\n"),
    conversational: conv.join("\n"),
    mazatrol: maz.join("\n"),
    summary,
    warnings,
  };
}

// ─── Examples ─────────────────────────────────────────────────────────────────

const EXAMPLES = [
  { label:"Peck Drill", text:'Drill a 3/8 inch hole 2 inches deep at X1.5 Y0.75 with 1/4 inch peck depth in mild steel' },
  { label:"Tap",        text:'Tap a 1/4-20 thread 0.75 inches deep at X0.5 Y0.5 in aluminum' },
  { label:"Slot Mill",  text:'Mill a 1/2 inch wide slot 0.25 deep, 3 inches long at X0 Y0 in 6061 aluminum' },
  { label:"OD Turn",    text:'Turn OD of 1.5 inch diameter stock to 3 inches long in 4140 steel' },
  { label:"Ream",       text:'Ream a 0.500 inch hole 1.5 deep at X2 Y1 in stainless steel' },
  { label:"Through Drill", text:'Drill a 1/2 hole through 1.25 inches of brass at X3 Y1.5' },
];

// ─── Main ─────────────────────────────────────────────────────────────────────

type OutputTab = "gcode" | "conversational" | "mazatrol";

export default function MachinistGCodeTranslator() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<ParseResult | null>(null);
  const [outTab, setOutTab] = useState<OutputTab>("gcode");
  const [copied, setCopied] = useState(false);

  const run = useCallback(() => {
    if (!input.trim()) return;
    setResult(translate(input));
  }, [input]);

  const copyOut = () => {
    if (!result) return;
    const text = outTab === "gcode" ? result.gcode : outTab === "mazatrol" ? result.mazatrol : result.conversational;
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };

  const outText = result ? (outTab === "gcode" ? result.gcode : outTab === "mazatrol" ? result.mazatrol : result.conversational) : "";

  return (
    <>
      <SiteMeta title="Plain English to G-Code — CNC Program Generator | Kojie.works" description="Describe what you want to machine in plain English and get G-code, conversational NC, and Mazatrol-style output. Supports drilling, tapping, milling, turning, reaming. Mazak milling center compatible." keywords="G-code generator, CNC programming, conversational NC, Mazatrol, plain English G-code, CNC translator, Mazak programming" path="/machinist-gcode-translator" />

      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
        <div>
          <p className="text-[13px] font-mono font-bold uppercase tracking-widest mb-1" style={{ color: "var(--clr-gold)" }}>Machine Shop · Plain English → G-Code</p>
          <h1 className="text-3xl font-display font-black text-foreground mb-1">Plain English → G-Code</h1>
          <p className="text-sm text-muted-foreground">Describe the cut in plain English — get G-code, conversational setup steps, and Mazatrol output</p>
        </div>

        <div className="rounded-xl border p-4 space-y-3" style={{ borderColor: "var(--clr-gold-border)", background: "var(--clr-gold-bg)" }}>
          <p className="text-[13px] font-mono font-bold uppercase tracking-widest" style={{ color: "var(--clr-gold)" }}>Quick Examples — Click to Load</p>
          <div className="flex flex-wrap gap-2">
            {EXAMPLES.map(e => (
              <button key={e.label} onClick={() => { setInput(e.text); setResult(null); }}
                className="px-3 py-1.5 rounded-lg text-xs font-mono transition-all hover:opacity-80"
                style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid rgba(212,168,67,0.25)" }}>
                {e.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <label className="text-[13px] font-mono font-bold uppercase tracking-wider text-muted-foreground block">Describe Your Machining Operation</label>
          <textarea rows={4} value={input} onChange={e => { setInput(e.target.value); setResult(null); }}
            placeholder='Examples: "Drill a 3/8 hole 2 inches deep at X1.5 Y0.75 with 1/4 peck depth"  ·  "Tap 1/4-20 holes 0.75 deep in aluminum"  ·  "Mill a slot 0.5 wide, 0.25 deep"  ·  "Turn OD 1.5 diameter stock, 3 inches long"'
            className="w-full px-4 py-3 rounded-xl bg-card border border-border text-sm text-foreground placeholder:text-muted-foreground/40 focus:outline-none focus:border-primary/60 transition-colors resize-none leading-relaxed font-mono" />
          <div className="flex gap-3">
            <button onClick={run} disabled={!input.trim()}
              className="flex-1 py-3 rounded-xl font-black text-sm flex items-center justify-center gap-2 transition-all disabled:opacity-40"
              style={{ background: input.trim() ? "var(--clr-gold)" : undefined, color: input.trim() ? "#0d0d0d" : undefined, border: input.trim() ? "none" : "1px solid rgba(255,255,255,0.15)" }}>
              <Zap className="w-4 h-4" /> Translate to G-Code <ChevronRight className="w-4 h-4" />
            </button>
            <button onClick={() => { setInput(""); setResult(null); }} className="px-4 py-3 rounded-xl border border-border text-muted-foreground hover:text-foreground">
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {result && (
          <div className="space-y-4">
            {result.summary && (
              <div className="rounded-xl px-4 py-3 flex items-center gap-3" style={{ background: "rgba(0,204,160,0.08)", border: "1px solid rgba(0,204,160,0.25)" }}>
                <CheckCircle className="w-4 h-4 shrink-0" style={{ color: "var(--clr-ok)" }} />
                <p className="text-sm font-mono font-semibold text-foreground">{result.summary}</p>
              </div>
            )}

            {result.warnings.map((w, i) => (
              <div key={i} className="rounded-xl px-4 py-3 flex items-start gap-3" style={{ background: "var(--clr-gold-bg)", border: "1px solid rgba(212,168,67,0.3)" }}>
                <span className="text-[13px] font-mono font-bold uppercase tracking-wider shrink-0 mt-0.5" style={{ color: "var(--clr-gold)" }}>⚠ Verify</span>
                <p className="text-xs font-mono" style={{ color: "var(--clr-gold)" }}>{w}</p>
              </div>
            ))}

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex gap-1 p-1 rounded-xl bg-card border border-border">
                  {([["gcode","G-Code"],["conversational","Setup Steps"],["mazatrol","Mazatrol"]] as [OutputTab, string][]).map(([key, label]) => (
                    <button key={key} onClick={() => setOutTab(key)} className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold transition-all ${outTab === key ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>{label}</button>
                  ))}
                </div>
                <button onClick={copyOut} className="flex items-center gap-1.5 text-xs font-mono text-primary hover:underline">
                  {copied ? <><CheckCircle className="w-3 h-3" /> Copied</> : <><Copy className="w-3 h-3" /> Copy</>}
                </button>
              </div>

              <pre className="w-full rounded-xl p-4 text-[13px] leading-relaxed whitespace-pre font-mono overflow-x-auto border border-border bg-card"
                style={{ color: outTab === "gcode" ? "var(--clr-ok)" : outTab === "mazatrol" ? "var(--clr-gold)" : "#e2e8f0", minHeight: "200px" }}>
                {outText}
              </pre>

              <div className="rounded-xl p-3 border border-dashed border-border">
                <p className="text-[13px] font-mono text-muted-foreground leading-relaxed">
                  <span className="font-bold text-foreground">Always dry-run (single-block) first.</span> Verify all coordinates against your part setup before cutting. Tool numbers, work offsets (G54), and speeds are starting points — adjust for your machine, toolholder, and material condition. G83 peck drill; G81 straight drill; G84 rigid tap; G85 bore/ream; G96 CSS turning.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
