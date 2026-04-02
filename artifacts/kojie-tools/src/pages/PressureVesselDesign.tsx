import { useState } from "react";
import { CircleDot, AlertTriangle, ChevronDown, ChevronUp } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}pressure-vessel-design`;

// ASME VIII Div 1 allowable stresses (psi) at various temps — common materials
// Source: ASME Section II Part D, Table 1A
const MATERIALS: Record<string, { label: string; S_100: number; S_300: number; S_500: number; S_700: number; Sy: number; notes: string }> = {
  "SA-516-70":  { label: "SA-516 Gr. 70 (Carbon Steel plate)",      S_100: 17500, S_300: 17500, S_500: 16600, S_700: 14400, Sy: 38000, notes: "Most common PV plate material. Good for H₂ and wet H₂S service." },
  "SA-285-C":   { label: "SA-285 Gr. C (Low-strength PV plate)",    S_100: 13750, S_300: 13750, S_500: 12900, S_700: 11200, Sy: 30000, notes: "Lower cost; limited to 650°F and thinner shells." },
  "SA-106-B":   { label: "SA-106 Gr. B (Seamless pipe/shell)",      S_100: 17500, S_300: 17500, S_500: 16600, S_700: 14400, Sy: 35000, notes: "Seamless pipe material for cylindrical shells." },
  "SA-304L":    { label: "SA-240 304L (Austenitic SS plate)",       S_100: 16700, S_300: 15900, S_500: 14500, S_700: 13400, Sy: 25000, notes: "304L SS — good corrosion resistance. Low-carbon for weld stability." },
  "SA-316L":    { label: "SA-240 316L (Austenitic SS plate)",       S_100: 16700, S_300: 15800, S_500: 14300, S_700: 13200, Sy: 25000, notes: "316L SS — Mo addition improves corrosion resistance in chloride environments." },
};

// Joint efficiency E per ASME VIII Div 1 Table UW-12
const JOINT_EFF: Record<string, { label: string; E: number }> = {
  "1.0":  { label: "Full radiography (E = 1.0)",   E: 1.0 },
  "0.85": { label: "Spot radiography (E = 0.85)",  E: 0.85 },
  "0.70": { label: "No radiography (E = 0.70)",    E: 0.70 },
};

// Head types per ASME VIII Div 1
type HeadType = "hemispherical" | "ellipsoidal" | "flanged_dished" | "conical" | "flat";

function getAllowableS(mat: keyof typeof MATERIALS, tempF: number): number {
  const m = MATERIALS[mat];
  if (tempF <= 100) return m.S_100;
  if (tempF <= 300) return m.S_100 + (m.S_300 - m.S_100) * (tempF - 100) / 200;
  if (tempF <= 500) return m.S_300 + (m.S_500 - m.S_300) * (tempF - 300) / 200;
  if (tempF <= 700) return m.S_500 + (m.S_700 - m.S_500) * (tempF - 500) / 200;
  return m.S_700 * 0.9; // rough extrapolation
}

interface Result {
  S: number;
  E: number;
  // Shell
  t_shell: number;
  t_shell_ca: number;
  MAWP: number;
  // Head
  t_head: number;
  t_head_ca: number;
  headType: HeadType;
}

export default function PressureVesselDesign() {
  const [P,     setP]     = useState("");     // design pressure, psig
  const [Di,    setDi]    = useState("");     // inside diameter, inches
  const [tempF, setTempF] = useState("100");  // design temp, °F
  const [mat,   setMat]   = useState("SA-516-70");
  const [E_key, setEKey]  = useState("1.0");
  const [CA,    setCA]    = useState("0.125"); // corrosion allowance, in
  const [headType, setHeadType] = useState<HeadType>("ellipsoidal");
  const [alpha, setAlpha] = useState("30");   // cone half-angle (deg) — only for conical
  const [showRef, setShowRef] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState("");

  function calculate() {
    setError(""); setResult(null);
    const Pn   = parseFloat(P);
    const Dn   = parseFloat(Di);
    const temp = parseFloat(tempF) || 100;
    const ca   = parseFloat(CA)   || 0;
    const E    = JOINT_EFF[E_key].E;

    if (!Pn || Pn <= 0)   { setError("Enter a positive design pressure (psig)"); return; }
    if (!Dn || Dn <= 0)   { setError("Enter a positive inside diameter (inches)"); return; }

    const S = getAllowableS(mat, temp);
    const R = Dn / 2; // inside radius

    // Shell (cylinder) — ASME VIII Div 1, UG-27(c)(1)
    // t = PR / (SE - 0.6P)
    const t_shell = (Pn * R) / (S * E - 0.6 * Pn);
    const MAWP    = (S * E * t_shell) / (R + 0.6 * t_shell); // back-calculated

    // Head thickness
    let t_head = 0;
    if (headType === "hemispherical") {
      // t = PR / (2SE - 0.2P) — UG-32(f)
      t_head = (Pn * R) / (2 * S * E - 0.2 * Pn);
    } else if (headType === "ellipsoidal") {
      // 2:1 Ellipsoidal — t = PD / (2SE - 0.2P) — UG-32(d)
      const D = Dn;
      t_head = (Pn * D) / (2 * S * E - 0.2 * Pn);
    } else if (headType === "flanged_dished") {
      // ASME F&D — t = 0.885PL / (SE - 0.1P) where L = OD (crown radius ≈ OD for standard F&D)
      const L = Dn; // standard crown radius = OD
      t_head = (0.885 * Pn * L) / (S * E - 0.1 * Pn);
    } else if (headType === "conical") {
      // t = PD / (2cosα × (SE - 0.6P)) — UG-32(g)
      const alpha_rad = (parseFloat(alpha) * Math.PI) / 180;
      t_head = (Pn * Dn) / (2 * Math.cos(alpha_rad) * (S * E - 0.6 * Pn));
    } else if (headType === "flat") {
      // t = D × sqrt(CP / SE) where C ≈ 0.33 (welded flat head) — UG-34
      const C = 0.33;
      t_head = Dn * Math.sqrt((C * Pn) / (S * E));
    }

    setResult({
      S, E,
      t_shell: Math.max(t_shell, 0),
      t_shell_ca: Math.max(t_shell + ca, 0),
      MAWP: Math.max(MAWP, 0),
      t_head: Math.max(t_head, 0),
      t_head_ca: Math.max(t_head + ca, 0),
      headType,
    });
  }

  const HEAD_LABELS: Record<HeadType, string> = {
    hemispherical: "Hemispherical",
    ellipsoidal:   "2:1 Ellipsoidal",
    flanged_dished:"ASME F&D (Flanged & Dished)",
    conical:       "Conical",
    flat:          "Flat (Welded)",
  };

  return (
    <>
      <SiteMeta
        title="ASME VIII Pressure Vessel Design Calculator — Shell & Head Thickness"
        description="Design pressure vessels per ASME Section VIII Division 1. Calculates minimum shell and head thickness, MAWP, and corrosion allowance for common materials."
        canonical={canonical}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <nav className="text-xs text-muted-foreground mb-4 flex items-center gap-1.5">
          <span>MECHANICAL</span><span className="opacity-40">/</span><span>PRESSURE EQUIPMENT</span>
        </nav>

        <div className="flex items-start gap-3 mb-6">
          <CircleDot className="text-amber-400 mt-1 shrink-0" size={22} />
          <div>
            <h1 className="text-3xl font-display font-bold tracking-tight">ASME VIII Pressure Vessel Design</h1>
            <p className="text-muted-foreground mt-1">
              ASME Section VIII Division 1 — minimum shell and head wall thickness, MAWP, and corrosion allowance for cylindrical pressure vessels.
            </p>
          </div>
        </div>

        {/* ── Inputs ── */}
        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">DESIGN CONDITIONS</h2>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Design Pressure (psig)</label>
              <input type="number" min="0" step="any" value={P} onChange={e => setP(e.target.value)}
                placeholder="150"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Inside Diameter (inches)</label>
              <input type="number" min="0" step="any" value={Di} onChange={e => setDi(e.target.value)}
                placeholder="48"
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Design Temperature (°F)</label>
              <input type="number" step="1" value={tempF} onChange={e => setTempF(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Corrosion Allowance (in)</label>
              <input type="number" min="0" step="0.0625" value={CA} onChange={e => setCA(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">Typical: 0.0625–0.125 in for carbon steel</p>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">MATERIAL &amp; JOINT</h2>
          <div>
            <label className="block text-sm font-medium mb-1">Shell Material</label>
            <select value={mat} onChange={e => setMat(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
              {Object.entries(MATERIALS).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
            {mat && <p className="text-xs text-muted-foreground mt-1">{MATERIALS[mat].notes}</p>}
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Weld Joint Efficiency (E)</label>
            <select value={E_key} onChange={e => setEKey(e.target.value)}
              className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary">
              {Object.entries(JOINT_EFF).map(([k, v]) => (
                <option key={k} value={k}>{v.label}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-6 mb-5 space-y-4">
          <h2 className="text-xs font-semibold tracking-widest text-muted-foreground">HEAD TYPE</h2>
          <div className="grid grid-cols-2 gap-2">
            {(Object.keys(HEAD_LABELS) as HeadType[]).map(ht => (
              <button key={ht} onClick={() => setHeadType(ht)}
                className={`px-3 py-2 rounded-lg text-xs font-medium border text-left transition-colors ${
                  headType === ht ? "border-primary bg-primary/10 text-primary" : "border-border text-muted-foreground hover:border-muted-foreground"
                }`}>
                {HEAD_LABELS[ht]}
              </button>
            ))}
          </div>
          {headType === "conical" && (
            <div>
              <label className="block text-sm font-medium mb-1">Half Apex Angle α (degrees)</label>
              <input type="number" min="0" max="60" step="1" value={alpha} onChange={e => setAlpha(e.target.value)}
                className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-primary" />
              <p className="text-xs text-muted-foreground mt-1">ASME VIII limits cone half-angle to ≤ 30° without reinforcement rings.</p>
            </div>
          )}
        </div>

        <button onClick={calculate}
          className="w-full bg-primary text-black font-bold py-3 rounded-xl hover:bg-primary/90 transition-colors mb-5">
          Calculate Wall Thickness &amp; MAWP
        </button>

        {error && (
          <div className="flex gap-2 text-sm text-red-400 bg-red-400/10 border border-red-400/30 rounded-xl p-4 mb-5">
            <AlertTriangle size={16} className="shrink-0 mt-0.5" />
            {error}
          </div>
        )}

        {result && (
          <div className="rounded-xl border border-primary/30 bg-primary/5 p-6 mb-5">
            <h2 className="text-xs font-semibold tracking-widest text-muted-foreground mb-4">DESIGN RESULT — ASME VIII DIV 1</h2>

            <div className="grid grid-cols-3 gap-4 mb-5">
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1">Allowable Stress S</p>
                <p className="text-xl font-mono font-bold text-primary">{result.S.toLocaleString()} psi</p>
                <p className="text-xs text-muted-foreground">{mat} @ {tempF}°F</p>
              </div>
              <div className="text-center border-x border-border">
                <p className="text-xs text-muted-foreground mb-1">Joint Efficiency E</p>
                <p className="text-xl font-mono font-bold text-primary">{result.E.toFixed(2)}</p>
              </div>
              <div className="text-center">
                <p className="text-xs text-muted-foreground mb-1">MAWP (shell)</p>
                <p className="text-xl font-mono font-bold text-foreground">{result.MAWP.toFixed(1)} psig</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="bg-black/20 rounded-lg p-4">
                <p className="text-xs text-muted-foreground mb-1 uppercase tracking-widest">Cylindrical Shell</p>
                <p className="text-xs text-muted-foreground">Min. required: <span className="text-foreground font-mono">{result.t_shell.toFixed(4)}"</span></p>
                <p className="text-xs text-muted-foreground">With CA ({CA}"): <span className="text-primary font-mono font-bold">{result.t_shell_ca.toFixed(4)}"</span></p>
                <p className="text-xs text-muted-foreground mt-2">Nominal plate: <span className="text-foreground font-mono">{nextPlateThickness(result.t_shell_ca)}"</span></p>
                <p className="text-xs text-muted-foreground">t = PR/(SE − 0.6P)</p>
              </div>
              <div className="bg-black/20 rounded-lg p-4">
                <p className="text-xs text-muted-foreground mb-1 uppercase tracking-widest">{HEAD_LABELS[result.headType]}</p>
                <p className="text-xs text-muted-foreground">Min. required: <span className="text-foreground font-mono">{result.t_head.toFixed(4)}"</span></p>
                <p className="text-xs text-muted-foreground">With CA ({CA}"): <span className="text-primary font-mono font-bold">{result.t_head_ca.toFixed(4)}"</span></p>
                <p className="text-xs text-muted-foreground mt-2">Nominal plate: <span className="text-foreground font-mono">{nextPlateThickness(result.t_head_ca)}"</span></p>
                <p className="text-xs text-muted-foreground">{headEqLabel(result.headType)}</p>
              </div>
            </div>
          </div>
        )}

        <button onClick={() => setShowRef(r => !r)}
          className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors mb-2">
          {showRef ? <ChevronUp size={14}/> : <ChevronDown size={14}/>}
          ASME VIII Div 1 equation basis
        </button>
        {showRef && (
          <div className="rounded-xl border border-border bg-card p-5 text-xs text-muted-foreground space-y-2">
            <p><strong className="text-foreground">Shell (cylinder):</strong> t = PR/(SE − 0.6P) — UG-27(c)(1). Valid when t &lt; R/2 and P ≤ 0.385SE.</p>
            <p><strong className="text-foreground">2:1 Ellipsoidal head:</strong> t = PD/(2SE − 0.2P) — UG-32(d). Standard head for most vessels.</p>
            <p><strong className="text-foreground">Hemispherical head:</strong> t = PR/(2SE − 0.2P) — UG-32(f). Thinnest head; requires full RT (E=1.0).</p>
            <p><strong className="text-foreground">ASME F&D head:</strong> t = 0.885PL/(SE − 0.1P) — UG-32(e). L = crown radius (≈ OD for standard).</p>
            <p><strong className="text-foreground">Conical head:</strong> t = PD/(2cosα(SE − 0.6P)) — UG-32(g). α must be ≤ 30° to avoid reinforcement rings.</p>
            <p><strong className="text-foreground">Flat head:</strong> t = D√(CP/SE) — UG-34. C = 0.33 for welded full-penetration attachment.</p>
            <p><strong className="text-foreground">MAWP:</strong> Back-calculated: P_max = SEt/(R + 0.6t) using nominal thickness minus CA.</p>
            <p className="text-yellow-400/80">This tool calculates minimum required thickness only. Actual vessel design requires U-stamp review by an ASME Authorized Inspector per UG-90 to UG-103.</p>
          </div>
        )}
      </div>
    </>
  );
}

function nextPlateThickness(t: number): string {
  // Standard plate/pipe nominal thicknesses (inches)
  const standards = [0.0625,0.125,0.1875,0.25,0.3125,0.375,0.4375,0.5,0.5625,0.625,0.6875,0.75,0.875,1.0,1.125,1.25,1.375,1.5,1.75,2.0,2.25,2.5,2.75,3.0];
  const next = standards.find(s => s >= t);
  return next ? next.toFixed(4) : `>${t.toFixed(3)}`;
}

function headEqLabel(ht: HeadType): string {
  const map: Record<HeadType, string> = {
    hemispherical:  "t = PR/(2SE − 0.2P) UG-32(f)",
    ellipsoidal:    "t = PD/(2SE − 0.2P) UG-32(d)",
    flanged_dished: "t = 0.885PL/(SE − 0.1P) UG-32(e)",
    conical:        "t = PD/(2cosα(SE − 0.6P)) UG-32(g)",
    flat:           "t = D√(0.33P/SE) UG-34",
  };
  return map[ht];
}
