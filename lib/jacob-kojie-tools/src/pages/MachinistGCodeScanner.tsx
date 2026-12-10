import { useState, useMemo, useRef } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Shield, AlertTriangle, Info, CheckCircle, Upload, RotateCcw, ChevronDown, ShieldAlert, Copy, X } from "lucide-react";

// ─── Types ────────────────────────────────────────────────────────────────────
type Severity = "critical" | "warning" | "info";

interface Finding {
  code:    string;
  severity: Severity;
  lineNo:  number;
  line:    string;
  message: string;
  detail:  string;
}

interface ScanSettings {
  maxX: number; maxY: number; maxZPos: number; maxZNeg: number;
  maxFeed: number; minFeed: number; rapidZThreshold: number;
}

// ─── G-code Tokenizer ─────────────────────────────────────────────────────────
interface Word { letter: string; value: number; raw: string; }

function parseWords(line: string): Word[] {
  // Strip inline comments  (...)  and ; comments
  const stripped = line.replace(/\([^)]*\)/g, "").replace(/;.*$/, "").trim();
  const words: Word[] = [];
  const re = /([A-Za-z])([+-]?\d*\.?\d+)/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(stripped)) !== null) {
    words.push({ letter: m[1].toUpperCase(), value: parseFloat(m[2]), raw: m[0] });
  }
  return words;
}

function extractComment(line: string): string {
  const m = line.match(/\(([^)]*)\)/);
  return m ? m[1] : "";
}

// ─── Scanner ──────────────────────────────────────────────────────────────────
function scan(code: string, settings: ScanSettings): Finding[] {
  const lines = code.split(/\r?\n/);
  const findings: Finding[] = [];

  // ── Machine state ──────────────────────────────────────────────────────────
  let motionMode  = 0;   // 0=G0 rapid, 1=G1, 2=G2, 3=G3
  let spindleOn   = false;
  let coolantOn   = false;
  let g91Active   = false; // incremental mode
  let g92Seen     = false;
  let unitsSet    = false;
  let programEnd  = false;
  let lastF       = 0;
  let lastTLine   = -1;  // line# of last T word without M06
  let g28Seen     = false;
  let lastX = 0, lastY = 0, lastZ = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineNo  = i + 1;
    const trimmed = rawLine.trim();

    if (!trimmed || trimmed.startsWith("%")) continue;

    // ── Comment-only checks ────────────────────────────────────────────────
    const comment = extractComment(trimmed);
    if (comment) {
      if (/https?:\/\/|javascript:|<script|cmd\.exe|powershell|base64/i.test(comment)) {
        findings.push({
          code: "SEC-011", severity: "critical", lineNo, line: rawLine.trim(),
          message: "Suspicious content in block comment",
          detail: `Unusual string in (): "${comment.slice(0, 80)}" — could indicate tampered file.`,
        });
      }
    }

    const words = parseWords(trimmed);
    if (words.length === 0) continue;

    const gCodes = words.filter(w => w.letter === "G").map(w => Math.round(w.value * 10) / 10);
    const mCodes = words.filter(w => w.letter === "M").map(w => w.value);
    const xWord  = words.find(w => w.letter === "X");
    const yWord  = words.find(w => w.letter === "Y");
    const zWord  = words.find(w => w.letter === "Z");
    const fWord  = words.find(w => w.letter === "F");
    const tWord  = words.find(w => w.letter === "T");

    // ── Unit declaration check (first 20 lines) ────────────────────────────
    if (gCodes.includes(20) || gCodes.includes(21)) unitsSet = true;

    // ── Coordinate system reset (G92) — always suspicious ─────────────────
    if (gCodes.includes(92) && !g92Seen) {
      g92Seen = true;
      findings.push({
        code: "SEC-007", severity: "warning", lineNo, line: rawLine.trim(),
        message: "G92 coordinate system offset applied",
        detail: "G92 shifts the work coordinate system. Unexpected G92 in a production program can cause a tool to cut in the wrong location. Verify this is intentional.",
      });
    }

    // ── Incremental mode tracking ──────────────────────────────────────────
    if (gCodes.includes(91)) g91Active = true;
    if (gCodes.includes(90)) g91Active = false;

    // ── G28 home command seen ──────────────────────────────────────────────
    if (gCodes.includes(28)) g28Seen = true;

    // ── Motion mode update ────────────────────────────────────────────────
    if (gCodes.includes(0)) motionMode = 0;
    if (gCodes.includes(1)) motionMode = 1;
    if (gCodes.includes(2)) motionMode = 2;
    if (gCodes.includes(3)) motionMode = 3;

    // ── Spindle state ──────────────────────────────────────────────────────
    if (mCodes.some(c => c === 3 || c === 4)) spindleOn = true;
    if (mCodes.includes(5))                    spindleOn = false;

    // ── Coolant state ─────────────────────────────────────────────────────
    if (mCodes.includes(8))  coolantOn = true;
    if (mCodes.includes(9))  coolantOn = false;

    // ── Program end ───────────────────────────────────────────────────────
    if (mCodes.some(c => c === 2 || c === 30)) programEnd = true;

    // ── Tool change tracking ──────────────────────────────────────────────
    if (tWord) lastTLine = lineNo;
    if (mCodes.includes(6)) {
      if (lastTLine === -1) {
        findings.push({
          code: "SEC-009", severity: "warning", lineNo, line: rawLine.trim(),
          message: "M06 tool change with no preceding T word",
          detail: "Tool change executed without a tool number call. Machine will typically recall last tool but this is ambiguous and potentially dangerous.",
        });
      }
      lastTLine = -1;
    }

    // ── Feed rate tracking ────────────────────────────────────────────────
    if (fWord) {
      const f = fWord.value;
      lastF = f;
      if (f === 0 && (motionMode === 1 || motionMode === 2 || motionMode === 3)) {
        findings.push({
          code: "SEC-005", severity: "critical", lineNo, line: rawLine.trim(),
          message: "Feed rate set to 0 on feed move",
          detail: "F0 with G1/G2/G3 will either stall the axis or crash depending on the control. This is a guaranteed machine fault or spindle crash condition.",
        });
      }
      if (f > settings.maxFeed && settings.maxFeed > 0) {
        findings.push({
          code: "SEC-004", severity: "warning", lineNo, line: rawLine.trim(),
          message: `Feed rate F${f} exceeds declared maximum (${settings.maxFeed} IPM)`,
          detail: "Anomalously high feed rate for the declared work envelope. May cause overload, broken tool, or workpiece ejection.",
        });
      }
    }

    // ── Position tracking and out-of-bounds check ─────────────────────────
    if (!g91Active) { // absolute mode
      if (xWord) lastX = xWord.value;
      if (yWord) lastY = yWord.value;
      if (zWord) lastZ = zWord.value;
    }
    // Out-of-bounds
    if (xWord && settings.maxX > 0 && Math.abs(lastX) > settings.maxX) {
      findings.push({
        code: "SEC-001", severity: "critical", lineNo, line: rawLine.trim(),
        message: `X${lastX.toFixed(4)} exceeds work envelope ±${settings.maxX}"`,
        detail: "Move target is outside declared X work envelope. Risk of axis crash into hard stop or fixture.",
      });
    }
    if (yWord && settings.maxY > 0 && Math.abs(lastY) > settings.maxY) {
      findings.push({
        code: "SEC-002", severity: "critical", lineNo, line: rawLine.trim(),
        message: `Y${lastY.toFixed(4)} exceeds work envelope ±${settings.maxY}"`,
        detail: "Move target is outside declared Y work envelope. Risk of axis crash into hard stop or fixture.",
      });
    }
    if (zWord) {
      if (settings.maxZPos > 0 && lastZ > settings.maxZPos) {
        findings.push({
          code: "SEC-003a", severity: "warning", lineNo, line: rawLine.trim(),
          message: `Z+${lastZ.toFixed(4)} exceeds declared positive Z limit (+${settings.maxZPos}")`,
          detail: "Z positive limit exceeded — risk of tool or spindle nose collision with overhead fixture or arm.",
        });
      }
      if (settings.maxZNeg < 0 && lastZ < settings.maxZNeg) {
        findings.push({
          code: "SEC-003b", severity: "critical", lineNo, line: rawLine.trim(),
          message: `Z${lastZ.toFixed(4)} exceeds declared negative Z limit (${settings.maxZNeg}")`,
          detail: "Deeper than declared maximum depth of cut. Risk of tool-through-workpiece and table crash.",
        });
      }
    }

    // ── G0 rapid into work zone ───────────────────────────────────────────
    if (motionMode === 0 && zWord && lastZ < settings.rapidZThreshold && lastZ > (settings.maxZNeg ?? -99)) {
      findings.push({
        code: "SEC-006", severity: "warning", lineNo, line: rawLine.trim(),
        message: `Rapid (G0) move to Z${lastZ.toFixed(4)} — inside work zone threshold (${settings.rapidZThreshold}")`,
        detail: "G0 rapid traverse into the work zone. If spindle is running with a tool engaged, this can snap the cutter or crash the workpiece. Verify this is a safe clearance plane approach.",
      });
    }

    // ── Feed move with spindle off ────────────────────────────────────────
    if (!spindleOn && (motionMode === 1 || motionMode === 2 || motionMode === 3)) {
      if (zWord || xWord || yWord) {
        findings.push({
          code: "SEC-008", severity: "critical", lineNo, line: rawLine.trim(),
          message: "Feed move (G1/G2/G3) while spindle is OFF",
          detail: "Cutting feed commanded without a running spindle (no M3/M4 before this block). This will drag a stopped cutter through material — guaranteed tool breakage and possible workpiece ejection.",
        });
      }
    }

    // ── Feed move with no F established ──────────────────────────────────
    if ((motionMode === 1 || motionMode === 2 || motionMode === 3) && lastF === 0 && !fWord) {
      if (xWord || yWord || zWord) {
        findings.push({
          code: "SEC-010", severity: "warning", lineNo, line: rawLine.trim(),
          message: "Feed move with no feed rate established",
          detail: "G1/G2/G3 move with no F word and no prior feed rate set. Control behavior is undefined — some will fault, some will use last feed from previous program (potentially very fast).",
        });
      }
    }

    // ── Unexpected M-codes ────────────────────────────────────────────────
    const knownMCodes = [0,1,2,3,4,5,6,7,8,9,10,19,30,48,49,98,99];
    mCodes.forEach(mc => {
      if (!knownMCodes.includes(mc) && mc > 99) {
        findings.push({
          code: "SEC-012", severity: "info", lineNo, line: rawLine.trim(),
          message: `Non-standard M-code M${mc} detected`,
          detail: "M-codes above M99 are machine-builder specific. Verify this code is expected for this control and does not trigger an unexpected machine function.",
        });
      }
    });
  } // end line loop

  // ── Post-scan checks ─────────────────────────────────────────────────────
  if (!unitsSet && lines.length > 5) {
    findings.push({
      code: "SEC-013", severity: "warning", lineNo: 0, line: "",
      message: "No unit declaration found (G20 or G21 missing)",
      detail: "Program does not declare inch (G20) or metric (G21) mode. The control will use its power-on default. A mismatch causes every dimension to be scaled by ~25×, guaranteed crash.",
    });
  }
  if (!programEnd) {
    findings.push({
      code: "SEC-014", severity: "warning", lineNo: 0, line: "",
      message: "No program end found (M02 or M30 missing)",
      detail: "Program does not contain a formal end block. Control behavior at file-end varies: some loop, some stop — but spindle and coolant may remain on.",
    });
  }
  if (!g28Seen) {
    findings.push({
      code: "SEC-015", severity: "info", lineNo: 0, line: "",
      message: "No G28 home command found",
      detail: "Program does not return axes to home/reference position. Not always required, but a missing G28 means the next program starts from the last position — risk if programs are run out of sequence.",
    });
  }
  if (g91Active) {
    findings.push({
      code: "SEC-016", severity: "warning", lineNo: 0, line: "",
      message: "Program ends in G91 incremental mode",
      detail: "Incremental mode (G91) was never cancelled with G90 before program end. The next program loaded will start in incremental mode — all absolute positions become relative moves, causing a crash.",
    });
  }
  if (lastTLine !== -1) {
    findings.push({
      code: "SEC-017", severity: "warning", lineNo: lastTLine, line: "",
      message: `T word called at line ${lastTLine} but M06 never executed`,
      detail: "A tool number was programmed but the tool change (M06) was never commanded. Machine is still on the previous tool — all feeds and speeds for a different tool apply.",
    });
  }

  return findings;
}

// ─── Threat Score ─────────────────────────────────────────────────────────────
function threatScore(findings: Finding[]): { score: number; label: string; color: string; bg: string; border: string } {
  const pts = findings.reduce((s, f) =>
    s + (f.severity === "critical" ? 10 : f.severity === "warning" ? 3 : 1), 0);
  if (pts === 0) return { score: 0, label: "Clean",    color: "text-emerald-400", bg: "bg-emerald-500/10", border: "border-emerald-500/30" };
  if (pts <= 5)  return { score: pts, label: "Low",     color: "text-primary",    bg: "bg-primary/10",    border: "border-primary/30" };
  if (pts <= 15) return { score: pts, label: "Moderate",color: "text-yellow-400", bg: "bg-yellow-500/10", border: "border-yellow-500/30" };
  if (pts <= 30) return { score: pts, label: "High",    color: "text-orange-400", bg: "bg-orange-500/10", border: "border-orange-500/30" };
  return             { score: pts, label: "Critical", color: "text-red-400",    bg: "bg-red-500/10",    border: "border-red-500/30" };
}

// ─── Sample G-code with injected issues ──────────────────────────────────────
const SAMPLE_BAD = `%
O0001 (PART-XJ7 REV C - DO NOT MODIFY)
(CREATED: 2024-11-14 BY: CAM SYSTEM v3.2 http://malicious.example.com/inject)
G17 G40 G49 G80
(MISSING G20/G21 UNIT DECLARATION)
T01 M06
S1500
(SPINDLE NOT STARTED - M3 MISSING)
G00 G90 G54 X0. Y0.
Z0.5
G01 Z-0.250 F15. (FEED MOVE WITH SPINDLE OFF)
X2.0 F18000. (EXTREME FEED RATE)
Y1.5
G92 X0 Y0 (UNEXPECTED COORDINATE RESET)
G01 Z-2.500 F12. (EXCEEDS Z NEG LIMIT)
G00 Z0.1 (RAPID INTO WORK ZONE)
M5
X55.0 Y0. (OUT OF BOUNDS X MOVE)
G01 X0. Y0. F0. (F=0 ON FEED MOVE)
%`;

const SAMPLE_CLEAN = `%
O0002 (BRACKET FACE MILL - CLEAN EXAMPLE)
G20 (INCH MODE)
G17 G40 G49 G80 G90
T03 M06 (3 FLUTE 0.5 CARBIDE END MILL)
S4500 M03 (SPINDLE ON CW)
M08 (FLOOD COOLANT)
G00 G90 G54 X-0.5 Y-0.5
G43 H03 Z1.0
G00 Z0.1
G01 Z-0.125 F20.
X3.5 F45.
Y2.5
X-0.5
Y-0.5
G00 Z1.0
M09
M05
G91 G28 Z0.
G28 X0. Y0.
G90
M30
%`;

// ─── Component ────────────────────────────────────────────────────────────────
const SEV_META: Record<Severity, { label: string; color: string; bg: string; icon: React.ReactNode }> = {
  critical: { label: "Critical", color: "text-red-400",    bg: "bg-red-500/10",    icon: <ShieldAlert className="w-3.5 h-3.5" /> },
  warning:  { label: "Warning",  color: "text-yellow-400", bg: "bg-yellow-500/10", icon: <AlertTriangle className="w-3.5 h-3.5" /> },
  info:     { label: "Info",     color: "text-primary",    bg: "bg-primary/10",    icon: <Info className="w-3.5 h-3.5" /> },
};

export default function MachinistGCodeScanner() {
  const [gcode, setGcode]           = useState("");
  const [maxX, setMaxX]             = useState("20");
  const [maxY, setMaxY]             = useState("20");
  const [maxZPos, setMaxZPos]       = useState("5");
  const [maxZNeg, setMaxZNeg]       = useState("-4");
  const [maxFeed, setMaxFeed]       = useState("200");
  const [rapidZThresh, setRapidZThresh] = useState("0.05");
  const [filter, setFilter]         = useState<"all" | Severity>("all");
  const [expanded, setExpanded]     = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const settings: ScanSettings = {
    maxX: parseFloat(maxX) || 0,
    maxY: parseFloat(maxY) || 0,
    maxZPos: parseFloat(maxZPos) || 0,
    maxZNeg: parseFloat(maxZNeg) || 0,
    maxFeed: parseFloat(maxFeed) || 0,
    minFeed: 0,
    rapidZThreshold: parseFloat(rapidZThresh) || 0.05,
  };

  const findings = useMemo(() => gcode.trim() ? scan(gcode, settings) : [], [gcode, maxX, maxY, maxZPos, maxZNeg, maxFeed, rapidZThresh]);
  const threat   = useMemo(() => threatScore(findings), [findings]);

  const critCount = findings.filter(f => f.severity === "critical").length;
  const warnCount = findings.filter(f => f.severity === "warning").length;
  const infoCount = findings.filter(f => f.severity === "info").length;

  const displayed = filter === "all" ? findings : findings.filter(f => f.severity === filter);

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => setGcode((ev.target?.result as string) ?? "");
    reader.readAsText(file);
    e.target.value = "";
  }

  return (
    <>
      <SiteMeta
        title="G-Code Security Scanner — Machine Shop × Cybersecurity | Kojie Tools"
        description="Scan CNC G-code programs for security and integrity issues: out-of-bounds moves, spindle-off feed moves, anomalous feed rates, G92 coordinate resets, missing safety blocks, and suspicious comment content."
      />

      <div className="min-h-screen bg-background text-foreground">
        {/* Header */}
        <div className="border-b border-border bg-card/50">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
            <div className="flex items-start gap-4">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                style={{ background: "var(--clr-gold-bg)", border: "1px solid var(--clr-gold-border)" }}>
                <Shield className="w-5 h-5" style={{ color: "var(--clr-gold)" }} />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h1 className="text-xl font-display font-black text-foreground">G-Code Security Scanner</h1>
                  <span className="text-[13px] font-mono font-bold uppercase px-2 py-0.5 rounded-full"
                    style={{ background: "var(--clr-gold-bg)", color: "var(--clr-gold)", border: "1px solid var(--clr-gold-border)" }}>
                    Machine Shop × Cybersecurity
                  </span>
                </div>
                <p className="text-sm text-muted-foreground mt-1 max-w-3xl">
                  Inspect CNC programs for integrity issues before they reach the machine. Detects out-of-bounds moves, spindle-off feed commands, anomalous feed rates, G92 coordinate resets, missing safety blocks, and suspicious embedded content. Runs entirely in-browser — no G-code leaves your device.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">

            {/* ══ LEFT — Input ══ */}
            <div className="lg:col-span-2 space-y-4">

              {/* G-code input */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">G-Code Program</p>
                  <div className="flex items-center gap-2">
                    <button onClick={() => { setGcode(SAMPLE_BAD); setExpanded(null); }}
                      className="text-[13px] font-mono px-2 py-1 rounded bg-red-500/10 text-red-400 hover:bg-red-500/20 transition-colors border border-red-500/20">
                      Load Bad Sample
                    </button>
                    <button onClick={() => { setGcode(SAMPLE_CLEAN); setExpanded(null); }}
                      className="text-[13px] font-mono px-2 py-1 rounded bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20 transition-colors border border-emerald-500/20">
                      Load Clean Sample
                    </button>
                  </div>
                </div>
                <textarea
                  value={gcode}
                  onChange={e => { setGcode(e.target.value); setExpanded(null); }}
                  placeholder={"Paste G-code here…\n\nE.g.:\nO0001\nG20 G17 G40 G49 G80 G90\nT01 M06\nS3000 M03\n…"}
                  spellCheck={false}
                  className="w-full h-56 px-3 py-2.5 rounded-lg bg-background border border-border text-foreground text-xs font-mono focus:outline-none focus:border-primary/60 transition-colors resize-none"
                />
                <div className="flex items-center gap-2">
                  <button onClick={() => fileRef.current?.click()}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-primary/10 border border-primary/20 text-primary text-xs font-mono hover:bg-primary/20 transition-colors">
                    <Upload className="w-3.5 h-3.5" /> Upload .nc / .gcode / .tap
                  </button>
                  <input ref={fileRef} type="file" accept=".nc,.cnc,.gcode,.tap,.ngc,.txt" className="hidden" onChange={handleFile} />
                  {gcode && (
                    <button onClick={() => { setGcode(""); setExpanded(null); }}
                      className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-card border border-border text-muted-foreground text-xs font-mono hover:text-foreground transition-colors">
                      <RotateCcw className="w-3.5 h-3.5" /> Clear
                    </button>
                  )}
                </div>
                {gcode && (
                  <p className="text-[13px] text-muted-foreground font-mono">
                    {gcode.split("\n").length} lines · {gcode.length.toLocaleString()} bytes
                  </p>
                )}
              </div>

              {/* Work envelope settings */}
              <div className="bg-card border border-border rounded-xl p-4 space-y-3">
                <p className="text-xs font-mono font-bold uppercase tracking-wider text-muted-foreground">Work Envelope (inches)</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "Max X (±)", value: maxX, set: setMaxX, placeholder: "20" },
                    { label: "Max Y (±)", value: maxY, set: setMaxY, placeholder: "20" },
                    { label: "Max Z +", value: maxZPos, set: setMaxZPos, placeholder: "5" },
                    { label: "Max Z −", value: maxZNeg, set: setMaxZNeg, placeholder: "-4" },
                    { label: "Max Feed (IPM)", value: maxFeed, set: setMaxFeed, placeholder: "200" },
                    { label: "Rapid Z Threshold", value: rapidZThresh, set: setRapidZThresh, placeholder: "0.05" },
                  ].map(({ label, value, set, placeholder }) => (
                    <div key={label}>
                      <label className="block text-[13px] font-mono uppercase tracking-wider text-muted-foreground mb-1">{label}</label>
                      <input type="number" value={value} onChange={e => set(e.target.value)} placeholder={placeholder}
                        className="w-full px-2.5 py-2 rounded-lg bg-background border border-border text-foreground text-xs font-mono focus:outline-none focus:border-primary/60 transition-colors" />
                    </div>
                  ))}
                </div>
                <p className="text-[13px] text-muted-foreground">Set 0 to disable a limit check. Rapid Z threshold flags G0 moves below this Z value.</p>
              </div>
            </div>

            {/* ══ RIGHT — Results ══ */}
            <div className="lg:col-span-3 space-y-4">

              {/* Threat score */}
              {gcode.trim() ? (
                <div className={`rounded-xl border p-4 ${threat.bg} ${threat.border}`}>
                  <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-3">
                      <ShieldAlert className={`w-5 h-5 ${threat.color}`} />
                      <div>
                        <p className={`font-display font-black text-lg ${threat.color}`}>{threat.label} Risk</p>
                        <p className="text-xs text-muted-foreground font-mono">Threat score: {threat.score}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 text-xs font-mono">
                      <span className="text-red-400">{critCount} critical</span>
                      <span className="text-yellow-400">{warnCount} warning</span>
                      <span className="text-primary">{infoCount} info</span>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="rounded-xl border border-border bg-card/60 p-6 flex flex-col items-center justify-center text-center gap-3">
                  <Shield className="w-8 h-8 text-muted-foreground/40" />
                  <p className="text-sm text-muted-foreground">Paste or upload a G-code program to begin scanning</p>
                  <p className="text-xs text-muted-foreground/60">Try "Load Bad Sample" to see what the scanner catches</p>
                </div>
              )}

              {/* Filter tabs */}
              {findings.length > 0 && (
                <div className="flex items-center gap-1 text-xs font-mono">
                  {(["all", "critical", "warning", "info"] as const).map(f => (
                    <button key={f} onClick={() => setFilter(f)}
                      className={`px-3 py-1.5 rounded-lg capitalize transition-colors ${filter === f ? "bg-primary text-primary-foreground font-bold" : "bg-card border border-border text-muted-foreground hover:text-foreground"}`}>
                      {f === "all" ? `All (${findings.length})` : f === "critical" ? `Critical (${critCount})` : f === "warning" ? `Warn (${warnCount})` : `Info (${infoCount})`}
                    </button>
                  ))}
                </div>
              )}

              {/* Findings list */}
              {findings.length > 0 && (
                <div className="space-y-2">
                  {displayed.map((f, i) => {
                    const meta = SEV_META[f.severity];
                    const isOpen = expanded === i;
                    return (
                      <button key={i} onClick={() => setExpanded(isOpen ? null : i)}
                        className={`w-full text-left rounded-xl border transition-colors ${meta.bg} ${isOpen ? "border-opacity-60" : "border-opacity-30"} hover:border-opacity-60`}
                        style={{ borderColor: f.severity === "critical" ? "rgb(248 113 113 / 0.4)" : f.severity === "warning" ? "rgb(250 204 21 / 0.3)" : "var(--color-primary, #00cca0)" + "4d" }}>
                        <div className="flex items-start gap-3 px-4 py-3">
                          <span className={`${meta.color} mt-0.5 shrink-0`}>{meta.icon}</span>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className={`text-[13px] font-mono font-bold uppercase ${meta.color}`}>{f.code}</span>
                              {f.lineNo > 0 && <span className="text-[13px] font-mono text-muted-foreground">Line {f.lineNo}</span>}
                            </div>
                            <p className="text-sm font-medium text-foreground mt-0.5">{f.message}</p>
                            {f.line && <p className="text-[13px] font-mono text-muted-foreground mt-1 truncate">{f.line}</p>}
                          </div>
                          <ChevronDown className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                        </div>
                        {isOpen && (
                          <div className="px-4 pb-3 pt-0 border-t border-border/30">
                            <p className="text-xs text-foreground/70 mt-2 leading-relaxed">{f.detail}</p>
                            {f.line && (
                              <div className="mt-2 flex items-center gap-2">
                                <code className="text-[13px] font-mono bg-background/60 px-2 py-1 rounded text-foreground/80 flex-1 truncate">{f.line}</code>
                              </div>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* All clear */}
              {gcode.trim() && findings.length === 0 && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-6 flex flex-col items-center justify-center text-center gap-3">
                  <CheckCircle className="w-8 h-8 text-emerald-400" />
                  <p className="font-display font-black text-lg text-emerald-400">No Issues Found</p>
                  <p className="text-sm text-muted-foreground">Program passed all integrity checks with the current envelope settings.</p>
                </div>
              )}

              {/* Context note */}
              {gcode.trim() && (
                <div className="flex items-start gap-2 text-xs text-muted-foreground rounded-lg border border-border/40 bg-background/40 p-3">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <p>
                    Static analysis only — does not simulate tool paths or verify machine kinematics. Results are not a substitute for dry-run verification on the actual control with feedrate override at 0% before cutting. For defense and ITAR work, verify DNC file integrity with checksums and access logs at the network level.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
