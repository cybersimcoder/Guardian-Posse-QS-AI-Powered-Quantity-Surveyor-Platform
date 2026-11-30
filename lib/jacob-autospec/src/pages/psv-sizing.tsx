import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Info, RotateCcw } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// API 520 standard orifice designations and areas (in²)
const API_ORIFICES = [
  { letter: "D",  area: 0.110 },
  { letter: "E",  area: 0.196 },
  { letter: "F",  area: 0.307 },
  { letter: "G",  area: 0.503 },
  { letter: "H",  area: 0.785 },
  { letter: "J",  area: 1.287 },
  { letter: "K",  area: 1.838 },
  { letter: "L",  area: 2.853 },
  { letter: "M",  area: 3.600 },
  { letter: "N",  area: 4.340 },
  { letter: "P",  area: 6.380 },
  { letter: "Q",  area: 11.05 },
  { letter: "R",  area: 16.00 },
  { letter: "T",  area: 26.00 },
];

const SCENARIOS = [
  "Blocked outlet (blocked discharge)",
  "Fire exposure — wetted surface",
  "Thermal expansion — liquid-filled / heat traced",
  "Runaway reaction / heat of reaction",
  "Control valve failure (failed open)",
  "Power failure / cooling failure",
  "Other / user-defined",
];

const VALVE_TYPES = [
  { key: "conventional",       label: "Conventional (spring-loaded)"                },
  { key: "balanced_bellows",   label: "Balanced-bellows (backpressure > 10%)"       },
  { key: "pilot_operated",     label: "Pilot-operated (high backpressure tolerance)" },
];

function selectOrifice(requiredArea: number): { letter: string; area: number } | null {
  for (const o of API_ORIFICES) {
    if (o.area >= requiredArea) return o;
  }
  return null;
}

// API 520 Eq. 3 — Gas / Vapor sizing
// A = W / (C × Kd × P1 × Kb × √(M / (Z × T)))
// C = 520 × √(k × (2/(k+1))^((k+1)/(k-1)))
// Returns area in in²
function calcGasArea(
  W: number,    // relieving rate lb/hr
  P1: number,   // relieving pressure psia = set × (1+OP%) + 14.696
  M: number,    // molecular weight
  T: number,    // relieving temp °R
  k: number,    // Cp/Cv
  Z: number,    // compressibility
  Kd: number,   // effective discharge coefficient (0.975 default)
  Kb: number,   // backpressure correction
): number {
  const C = 520 * Math.sqrt(k * Math.pow(2 / (k + 1), (k + 1) / (k - 1)));
  return W / (C * Kd * P1 * Kb * Math.sqrt(M / (Z * T)));
}

// API 520 Eq. 11 — Steam sizing (saturated or superheated)
// A = W / (51.45 × Ksh × Kd × P1 × Kb × Kn)
// Ksh from superheat correction table (simplified linear interp)
// Kn = Napier factor: 1 for P1 ≤ 1500 psia, (0.1906×P1-1000)/(0.2292×P1-1061) for P1 > 1500
function calcSteamArea(
  W: number,   // lb/hr
  P1: number,  // psia
  Tsh: number, // superheat temp °F (0 = saturated)
  Kd: number,
  Kb: number,
): number {
  // Ksh: superheat correction (API 520 Table 4 — simplified)
  // Ksh = 1.0 at 0°F superheat, decreases with superheat
  const Ksh = Tsh <= 0 ? 1.0 : Math.max(0.6, 1.0 - 0.0012 * Tsh);
  const Kn = P1 <= 1500 ? 1.0 : (0.1906 * P1 - 1000) / (0.2292 * P1 - 1061);
  return W / (51.45 * Ksh * Kd * P1 * Kb * Kn);
}

// API 520 Eq. 27 — Liquid sizing
// A = Q / (38 × Kd × Kw × Kc × Kv × √(ΔP/G))
// Q in GPM, ΔP in psi, G = specific gravity
function calcLiquidArea(
  Q: number,    // GPM
  dP: number,   // differential pressure psi (P1 - Pb)
  G: number,    // specific gravity (water=1)
  Kd: number,   // 0.65 for liquid (API 520)
  Kw: number,   // backpressure correction (balanced bellows; 1.0 for conventional)
  Kc: number,   // combination correction (0.9 if rupture disk upstream)
  mu: number,   // viscosity cP for Kv
): number {
  // Kv — viscosity correction: Rv = 17219 × Q / (√(dP/G)); Kv from table (simplified)
  const Rv = mu > 1 ? 17219 * Q / (Math.sqrt(dP / G) * mu) : Infinity;
  const Kv = Rv < 100 ? 0.85 : Rv < 500 ? 0.90 : Rv < 1000 ? 0.95 : 1.0;
  return Q / (38 * Kd * Kw * Kc * Kv * Math.sqrt(dP / G));
}

// Kb — backpressure correction for gas (balanced bellows, API 520 Fig. 30 simplified)
function calcKb(Pb_psia: number, P1_psia: number, valveType: string): number {
  if (valveType === "conventional") return 1.0; // conventional ignores BP for gas (critical flow assumed)
  if (valveType === "pilot_operated") return 1.0; // pilot keeps full area
  const ratio = Pb_psia / P1_psia;
  if (ratio <= 0.3) return 1.0;
  return Math.max(0.6, 1.0 - (ratio - 0.3) / 0.7 * 0.4); // linear approx of API 520 Fig. 30
}

// Kw — liquid backpressure for balanced bellows (API 520 Fig. 33)
function calcKw(Pb_psig: number, Pset_psig: number, valveType: string): number {
  if (valveType !== "balanced_bellows") return 1.0;
  const ratio = Pb_psig / Pset_psig;
  if (ratio <= 0.0) return 1.0;
  return Math.max(0.6, 1.0 - 0.41 * ratio);
}

export default function PsvSizing() {
  useEffect(() => { trackCalcUse("psv-sizing"); }, []);

  const [service,      setService]      = useState<"gas" | "steam" | "liquid">("gas");
  const [scenario,     setScenario]     = useState(SCENARIOS[0]);
  const [valveType,    setValveType]    = useState("conventional");

  // Gas / steam shared
  const [W,            setW]            = useState("5000");    // lb/hr
  const [setPressure,  setSetPressure]  = useState("150");     // psig
  const [backPressure, setBackPressure] = useState("15");      // psig (built-up)
  const [overpressure, setOverpressure] = useState("10");      // %
  const [M,            setM]            = useState("28.0");    // MW
  const [k,            setK]            = useState("1.4");     // Cp/Cv
  const [Z,            setZ]            = useState("1.0");     // compressibility
  const [T,            setT]            = useState("100");     // temp °F at relieving

  // Steam only
  const [Tsh,          setTsh]          = useState("0");       // superheat °F

  // Liquid
  const [Q,            setQ]            = useState("200");     // GPM
  const [G,            setG]            = useState("1.0");     // SG
  const [mu,           setMu]           = useState("1.0");     // viscosity cP
  const [Kc,           setKc]           = useState("1.0");     // rupture disk correction

  // Kd defaults
  const [formulaOpen, setFormulaOpen] = useState(false);

  const result = useMemo(() => {
    const Pset_psig  = parseFloat(setPressure)  || 0;
    const Pb_psig    = parseFloat(backPressure)  || 0;
    const OP_pct     = parseFloat(overpressure)  || 10;

    const P1_psia    = (Pset_psig * (1 + OP_pct / 100)) + 14.696;
    const Pb_psia    = Pb_psig + 14.696;
    const P0_psia    = Pset_psig + 14.696; // set pressure abs
    const dP_liquid  = (Pset_psig * (1 + OP_pct / 100)) - Pb_psig;

    const Kb = calcKb(Pb_psia, P1_psia, valveType);
    const Kw = calcKw(Pb_psig, Pset_psig, valveType);
    const KcNum = parseFloat(Kc) || 1.0;

    // backpressure classification
    const bpRatio = Pb_psia / P1_psia;
    const bpClass = bpRatio < 0.1 ? "Low — negligible effect on capacity" :
                    bpRatio < 0.3 ? "Moderate — Kb correction applied" :
                    "High — consider balanced-bellows or pilot-operated valve";
    const bpWarn = bpRatio > 0.3 && valveType === "conventional";

    let requiredArea = 0;
    let details: string[] = [];

    if (service === "gas") {
      const wLbs   = parseFloat(W)  || 0;
      const Mw     = parseFloat(M)  || 28;
      const kv     = parseFloat(k)  || 1.4;
      const Zv     = parseFloat(Z)  || 1.0;
      const Tv     = (parseFloat(T) || 100) + 459.67; // °R
      const Kd     = 0.975;
      const C      = 520 * Math.sqrt(kv * Math.pow(2 / (kv + 1), (kv + 1) / (kv - 1)));
      requiredArea = calcGasArea(wLbs, P1_psia, Mw, Tv, kv, Zv, Kd, Kb);
      details = [
        `C = ${C.toFixed(1)} (gas constant from k = ${kv})`,
        `P₁ = ${P1_psia.toFixed(1)} psia (set ${Pset_psig} + ${OP_pct}% overpressure + 14.696)`,
        `Kd = ${Kd} (API 520 Table 1, gas)`,
        `Kb = ${Kb.toFixed(3)} (backpressure correction)`,
        `Flowing temp = ${parseFloat(T)}°F = ${Tv.toFixed(1)}°R`,
      ];
    } else if (service === "steam") {
      const wLbs   = parseFloat(W) || 0;
      const Kd     = 0.975;
      const TshV   = parseFloat(Tsh) || 0;
      const Ksh    = TshV <= 0 ? 1.0 : Math.max(0.6, 1.0 - 0.0012 * TshV);
      const Kn     = P1_psia <= 1500 ? 1.0 : (0.1906 * P1_psia - 1000) / (0.2292 * P1_psia - 1061);
      requiredArea = calcSteamArea(wLbs, P1_psia, TshV, Kd, Kb);
      details = [
        `P₁ = ${P1_psia.toFixed(1)} psia`,
        `Ksh = ${Ksh.toFixed(3)} (superheat correction at ${TshV}°F superheat)`,
        `Kn = ${Kn.toFixed(3)} (Napier correction${P1_psia > 1500 ? ", applied — P₁ > 1500 psia" : ", not applied"})`,
        `Kd = ${Kd}, Kb = ${Kb.toFixed(3)}`,
      ];
    } else {
      // liquid
      const Qv     = parseFloat(Q)   || 0;
      const Gv     = parseFloat(G)   || 1.0;
      const muV    = parseFloat(mu)  || 1.0;
      const Kd     = 0.65;
      requiredArea = calcLiquidArea(Qv, dP_liquid, Gv, Kd, Kw, KcNum, muV);
      details = [
        `ΔP = ${dP_liquid.toFixed(1)} psi (relieving − backpressure)`,
        `Kd = ${Kd} (API 520 Table 1, liquid)`,
        `Kw = ${Kw.toFixed(3)} (backpressure/bellows correction)`,
        `Kc = ${KcNum} (rupture disk combination factor)`,
        `SG = ${Gv}, μ = ${muV} cP`,
      ];
    }

    const selected = selectOrifice(requiredArea);
    const areaRatio = selected ? requiredArea / selected.area : 0;

    const openingPct = selected ? (areaRatio * 100) : 0;
    const openingStatus = openingPct < 50 ? "OVERSIZED — consider smaller orifice" :
                          openingPct < 70 ? "OK — good control range" :
                          openingPct < 85 ? "CAUTION — limited turndown" :
                          "WARNING — near maximum capacity";
    const openingColor = openingPct < 50 ? "text-blue-400" :
                         openingPct < 70 ? "text-green-400" :
                         openingPct < 85 ? "text-yellow-400" :
                         "text-red-400";

    return { requiredArea, selected, areaRatio, openingPct, openingStatus, openingColor, details, bpClass, bpWarn, bpRatio, P1_psia, Kb, dP_liquid };
  }, [service, W, setPressure, backPressure, overpressure, M, k, Z, T, Tsh, Q, G, mu, Kc, valveType]);

  function handleReset() {
    setService("gas"); setScenario(SCENARIOS[0]); setValveType("conventional");
    setW("5000"); setSetPressure("150"); setBackPressure("15"); setOverpressure("10");
    setM("28.0"); setK("1.4"); setZ("1.0"); setT("100"); setTsh("0");
    setQ("200"); setG("1.0"); setMu("1.0"); setKc("1.0");
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl">
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold tracking-tighter uppercase">PSV / Relief Valve Sizing</h1>
          <p className="text-muted-foreground mt-1 font-mono text-sm border-l-2 border-primary pl-3">
            API 520 Part I · gas · steam · liquid · choked flow · API orifice letter selection
          </p>
        </div>
        <button onClick={handleReset} className="mt-1 flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground border border-border/50 rounded-lg px-2.5 py-1.5 hover:bg-card transition-colors shrink-0">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT — Inputs */}
        <div className="space-y-4">

          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Service & Relief Scenario</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Fluid Type</Label>
                <Select value={service} onValueChange={v => setService(v as "gas" | "steam" | "liquid")}>
                  <SelectTrigger className="font-mono mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="gas"    className="font-mono text-sm">Gas / Vapor</SelectItem>
                    <SelectItem value="steam"  className="font-mono text-sm">Steam (saturated or superheated)</SelectItem>
                    <SelectItem value="liquid" className="font-mono text-sm">Liquid</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Relief Scenario</Label>
                <Select value={scenario} onValueChange={setScenario}>
                  <SelectTrigger className="font-mono mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SCENARIOS.map(s => <SelectItem key={s} value={s} className="font-mono text-xs">{s}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Valve Type</Label>
                <Select value={valveType} onValueChange={setValveType}>
                  <SelectTrigger className="font-mono mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {VALVE_TYPES.map(v => <SelectItem key={v.key} value={v.key} className="font-mono text-xs">{v.label}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Pressure Conditions</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="font-mono text-xs uppercase text-muted-foreground">Set Pressure (psig)</Label>
                  <Input value={setPressure} onChange={e => setSetPressure(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                </div>
                <div>
                  <Label className="font-mono text-xs uppercase text-muted-foreground">Backpressure (psig)</Label>
                  <Input value={backPressure} onChange={e => setBackPressure(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                  <p className="text-xs text-muted-foreground mt-1">Built-up + superimposed</p>
                </div>
              </div>
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Allowable Overpressure (%)</Label>
                <Select value={overpressure} onValueChange={setOverpressure}>
                  <SelectTrigger className="font-mono mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10"  className="font-mono text-xs">10% — Single PRV, non-fire (ASME §UG-125)</SelectItem>
                    <SelectItem value="16"  className="font-mono text-xs">16% — Fire case or supplemental PRV (ASME §UG-125)</SelectItem>
                    <SelectItem value="21"  className="font-mono text-xs">21% — Multiple PRV, fire case combined</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className={`font-mono text-xs px-3 py-2 rounded-lg border ${result.bpWarn ? "border-yellow-400/30 bg-yellow-400/5 text-yellow-300" : "border-border bg-card/50 text-muted-foreground"}`}>
                Backpressure = {(result.bpRatio * 100).toFixed(1)}% of relieving pressure — {result.bpClass}
                {result.bpWarn && " Consider balanced-bellows or pilot valve."}
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">
              {service === "liquid" ? "Liquid Flow Properties" : "Gas / Steam Flow Properties"}
            </CardTitle></CardHeader>
            <CardContent className="space-y-3">
              {service === "liquid" ? (
                <>
                  <div>
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Required Relieving Rate (GPM)</Label>
                    <Input value={Q} onChange={e => setQ(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <Label className="font-mono text-xs uppercase text-muted-foreground">Specific Gravity (water = 1.0)</Label>
                      <Input value={G} onChange={e => setG(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                    </div>
                    <div>
                      <Label className="font-mono text-xs uppercase text-muted-foreground">Viscosity (cP)</Label>
                      <Input value={mu} onChange={e => setMu(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                      <p className="text-xs text-muted-foreground mt-1">Water = 1.0; heavy oil = 100–1000</p>
                    </div>
                  </div>
                  <div>
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Rupture Disk Correction Kc</Label>
                    <Select value={Kc} onValueChange={setKc}>
                      <SelectTrigger className="font-mono mt-1 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1.0" className="font-mono text-xs">1.0 — No rupture disk upstream</SelectItem>
                        <SelectItem value="0.9" className="font-mono text-xs">0.9 — Rupture disk upstream (API 520 §5.5.3)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <Label className="font-mono text-xs uppercase text-muted-foreground">Required Relieving Rate (lb/hr)</Label>
                    <Input value={W} onChange={e => setW(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                  </div>
                  {service === "gas" && (
                    <>
                      <div className="grid grid-cols-3 gap-3">
                        <div>
                          <Label className="font-mono text-xs uppercase text-muted-foreground">Mol. Weight M</Label>
                          <Input value={M} onChange={e => setM(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                          <p className="text-xs text-muted-foreground mt-1">Air≈29, CH₄≈16, H₂≈2</p>
                        </div>
                        <div>
                          <Label className="font-mono text-xs uppercase text-muted-foreground">k = Cp/Cv</Label>
                          <Input value={k} onChange={e => setK(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                          <p className="text-xs text-muted-foreground mt-1">Air/N₂≈1.4, CH₄≈1.3</p>
                        </div>
                        <div>
                          <Label className="font-mono text-xs uppercase text-muted-foreground">Z (compressibility)</Label>
                          <Input value={Z} onChange={e => setZ(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                          <p className="text-xs text-muted-foreground mt-1">Ideal = 1.0</p>
                        </div>
                      </div>
                      <div>
                        <Label className="font-mono text-xs uppercase text-muted-foreground">Relieving Temperature (°F)</Label>
                        <Input value={T} onChange={e => setT(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                      </div>
                    </>
                  )}
                  {service === "steam" && (
                    <div>
                      <Label className="font-mono text-xs uppercase text-muted-foreground">Superheat Temperature (°F, 0 = saturated)</Label>
                      <Input value={Tsh} onChange={e => setTsh(e.target.value)} className="font-mono mt-1" type="number" step="any" />
                      <p className="text-xs text-muted-foreground mt-1">Enter 0 for saturated steam. Ksh correction applied per API 520 Table 4.</p>
                    </div>
                  )}
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* RIGHT — Results */}
        <div className="space-y-4">
          {result.requiredArea > 0 && (
            <>
              {/* Main results */}
              <div className="grid grid-cols-2 gap-4">
                <Card className="border-primary/30 bg-primary/5">
                  <CardContent className="pt-5 pb-4 text-center">
                    <p className="font-mono text-xs uppercase text-muted-foreground mb-1">Required Orifice Area</p>
                    <p className="font-mono text-3xl font-bold text-foreground">{result.requiredArea.toFixed(3)}</p>
                    <p className="font-mono text-xs text-muted-foreground">in²</p>
                  </CardContent>
                </Card>
                <Card className="border-primary/30 bg-primary/5">
                  <CardContent className="pt-5 pb-4 text-center">
                    <p className="font-mono text-xs uppercase text-muted-foreground mb-1">Selected API Orifice</p>
                    {result.selected ? (
                      <>
                        <p className="font-mono text-3xl font-bold text-primary">{result.selected.letter}</p>
                        <p className="font-mono text-xs text-muted-foreground">{result.selected.area.toFixed(3)} in² actual</p>
                      </>
                    ) : (
                      <p className="font-mono text-2xl font-bold text-red-400">— OVERSIZE</p>
                    )}
                  </CardContent>
                </Card>
              </div>

              {!result.selected && (
                <Card className="border-red-500/30 bg-red-500/5">
                  <CardContent className="pt-4 flex items-start gap-3">
                    <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                    <p className="font-mono text-xs text-red-300">Required area ({result.requiredArea.toFixed(3)} in²) exceeds the largest standard API orifice T (26.00 in²). Use multiple PSVs in parallel or revise relieving load.</p>
                  </CardContent>
                </Card>
              )}

              {result.selected && (
                <>
                  {/* Valve opening % */}
                  <Card className="border-border">
                    <CardContent className="pt-4 space-y-3">
                      <div className="flex justify-between items-center font-mono text-sm">
                        <span className="text-muted-foreground uppercase text-xs">Capacity utilization</span>
                        <span className={`font-bold ${result.openingColor}`}>{result.openingPct.toFixed(1)}%</span>
                      </div>
                      <div className="h-3 bg-muted rounded-full overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${result.openingPct < 50 ? "bg-blue-500" : result.openingPct < 70 ? "bg-green-500" : result.openingPct < 85 ? "bg-yellow-500" : "bg-red-500"}`}
                          style={{ width: `${Math.min(100, result.openingPct)}%` }}
                        />
                      </div>
                      <p className={`font-mono text-xs ${result.openingColor}`}>{result.openingStatus}</p>
                      <p className="font-mono text-xs text-muted-foreground">Actual/Required area ratio = {result.areaRatio.toFixed(3)}. API recommends 70–85% for optimal control range and blowdown behavior.</p>
                    </CardContent>
                  </Card>

                  {/* Calculation detail */}
                  <Card className="border-border">
                    <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Calculation Detail</CardTitle></CardHeader>
                    <CardContent className="space-y-1 font-mono text-xs text-muted-foreground">
                      <p>Relieving pressure P₁ = {result.P1_psia.toFixed(1)} psia</p>
                      {result.details.map((d, i) => <p key={i}>{d}</p>)}
                      <p className="pt-2 border-t border-border/50 text-foreground">
                        Required A = {result.requiredArea.toFixed(3)} in² → API Letter {result.selected?.letter} ({result.selected?.area.toFixed(3)} in²)
                      </p>
                    </CardContent>
                  </Card>

                  {/* API orifice table */}
                  <Card className="border-border">
                    <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">API Standard Orifice Table</CardTitle></CardHeader>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full font-mono text-xs">
                          <thead>
                            <tr className="border-b border-border bg-muted/30">
                              <th className="text-left px-3 py-1.5 text-muted-foreground font-normal">Letter</th>
                              <th className="text-right px-3 py-1.5 text-muted-foreground font-normal">Area (in²)</th>
                              <th className="text-right px-3 py-1.5 text-muted-foreground font-normal">Utilization</th>
                              <th className="px-3 py-1.5"></th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-border/30">
                            {API_ORIFICES.map(o => {
                              const util = (result.requiredArea / o.area * 100);
                              const isSelected = o.letter === result.selected?.letter;
                              return (
                                <tr key={o.letter} className={isSelected ? "bg-primary/10 font-bold" : util < 100 ? "" : "text-muted-foreground/50"}>
                                  <td className="px-3 py-1.5">{o.letter} {isSelected && "✓"}</td>
                                  <td className="px-3 py-1.5 text-right">{o.area.toFixed(3)}</td>
                                  <td className={`px-3 py-1.5 text-right ${util > 100 ? "text-muted-foreground/40" : util > 85 ? "text-yellow-400" : util > 70 ? "text-green-400" : "text-blue-400"}`}>
                                    {util > 100 ? "—" : `${util.toFixed(1)}%`}
                                  </td>
                                  <td className="px-3 py-1.5">
                                    {util <= 70 && util > 0 && <span className="text-blue-400 text-[10px]">oversized</span>}
                                    {util > 70 && util <= 85 && <span className="text-green-400 text-[10px]">optimal</span>}
                                    {util > 85 && util <= 100 && <span className="text-yellow-400 text-[10px]">near-max</span>}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}
            </>
          )}

          {/* Formula reference */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors w-full py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — API 520 PART I
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border mt-2">
                <CardContent className="pt-4 font-mono text-xs space-y-3 text-muted-foreground">
                  <div>
                    <p className="text-foreground font-bold mb-1">Gas / Vapor Sizing (API 520 Eq. 3)</p>
                    <p>A = W / (C × Kd × P₁ × Kb × √(M / (Z × T)))</p>
                    <p>C = 520 × √(k × (2/(k+1))^((k+1)/(k-1)))</p>
                    <p>Kd = 0.975 (gas), P₁ in psia, T in °R</p>
                  </div>
                  <div>
                    <p className="text-foreground font-bold mb-1">Steam Sizing (API 520 Eq. 11)</p>
                    <p>A = W / (51.45 × Ksh × Kd × P₁ × Kb × Kn)</p>
                    <p>Ksh from API 520 Table 4; Kn Napier correction for P₁ &gt; 1500 psia</p>
                  </div>
                  <div>
                    <p className="text-foreground font-bold mb-1">Liquid Sizing (API 520 Eq. 27)</p>
                    <p>A = Q / (38 × Kd × Kw × Kc × Kv × √(ΔP / G))</p>
                    <p>Kd = 0.65 (liquid), Q in GPM, ΔP in psi, G = specific gravity</p>
                  </div>
                  <div>
                    <p className="text-foreground font-bold mb-1">Overpressure Allowance (ASME UG-125)</p>
                    <p>10% — single PRV, non-fire; 16% — fire or supplemental PRV</p>
                    <p>21% — multiple PRV with fire combined (API 520 §5.3.4)</p>
                  </div>
                  <p className="pt-1 border-t border-border/50">Standards: API Standard 520 Part I (9th Ed.) "Sizing, Selection, and Installation of Pressure-Relieving Devices"; API Standard 521 "Pressure-Relieving and Depressuring Systems"; ASME Section VIII Div. 1 §UG-125.</p>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>
          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="PSV / Relief Valve Sizing"
              standard="Sizing, Selection, and Installation of Pressure-Relieving Devices"
              standardCode="API 520 Part I / API 521 / ASME Sec. VIII"
              calcSummary={result.requiredArea > 0 ? `Service=${service}, Set P=${setPressure} psig, Required area=${result.requiredArea.toFixed(3)} in², Selected: ${result.selected?.letter ?? "none"} (${result.selected?.area.toFixed(3) ?? "—"} in²)` : undefined}
            />
          </div>
        </div>
      </div>

      <AutoSpecAIPanel
        toolName="PSV / Relief Valve Sizing (API 520)"
        context={`Service: ${service}. Scenario: ${scenario}. Set pressure: ${setPressure} psig. Backpressure: ${backPressure} psig. Overpressure: ${overpressure}%. Required area: ${result.requiredArea.toFixed(3)} in². Selected: ${result.selected?.letter ?? "none"} (${result.selected?.area.toFixed(3) ?? "—"} in²).`}
      />
    </div>
  );
}
