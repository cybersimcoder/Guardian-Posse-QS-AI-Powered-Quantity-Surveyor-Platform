import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, RotateCcw } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

type FluidType = "liquid" | "gas" | "steam";

const STANDARD_CV = [0.1, 0.25, 0.4, 0.63, 1, 1.6, 2.5, 4, 6.3, 10, 16, 25, 40, 63, 100, 160, 250, 400, 630, 1000];

function nextStandardCv(cvReq: number): number {
  const next = STANDARD_CV.find(c => c >= cvReq * 1.1);
  return next ?? cvReq * 1.2;
}

interface LiquidResult {
  Cv: number;
  flowVelocity: number;
  pressureDropActual: number;
  chokedWarning: boolean;
  Ff: number;
  Pvc: number;
  FL: number;
}

interface GasResult {
  Cv: number;
  choked: boolean;
  xT: number;
  Fk: number;
}

function calcLiquid(
  flowGPM: number, SG: number, dP_psi: number, Pv_psia: number, Pc_psia: number, P1_psia: number
): LiquidResult {
  const FL = 0.9;
  const Ff = 0.96 - 0.28 * Math.sqrt(Pv_psia / Math.max(Pc_psia, 0.01));
  const Pvc = Ff * Pv_psia;
  // ISA 75.01: ΔP_choked = FL² × (P1 − Ff·Pv)  where P1 is absolute inlet pressure
  const deltaP_choked = FL * FL * (Math.max(P1_psia, dP_psi + 0.1) - Pvc);
  const chokedWarning = dP_psi > deltaP_choked;
  const dPeff = chokedWarning ? deltaP_choked : dP_psi;
  const Cv = flowGPM * Math.sqrt(SG / Math.max(dPeff, 0.1));
  return { Cv, flowVelocity: 0, pressureDropActual: dP_psi, chokedWarning, Ff, Pvc, FL };
}

function calcGas(
  flowSCFH: number, T_R: number, P1_psia: number, P2_psia: number,
  SG: number, k: number
): GasResult {
  const Fk = k / 1.4;
  const xT = 0.7;
  const safeP1 = Math.max(P1_psia, 0.01);
  const x = (safeP1 - P2_psia) / safeP1;
  const choked = x >= Fk * xT;
  const xEff = Math.min(Math.max(x, 0.0001), Fk * xT);
  const Y = 1 - xEff / (3 * Fk * xT);
  const Cv = flowSCFH / (963 * safeP1 * Y * Math.sqrt(xEff / (SG * T_R)));
  return { Cv: Math.max(Cv, 0.001), choked, xT, Fk };
}

function calcSteam(flowLBH: number, P1_psia: number, P2_psia: number, superF: number): number {
  const x = (P1_psia - P2_psia) / P1_psia;
  const choked = x >= 0.5;
  const dP = choked ? 0.5 * P1_psia : (P1_psia - P2_psia);
  const Cv = flowLBH / (2.73 * Math.sqrt(dP * P1_psia) * (1 + 0.0007 * superF));
  return Math.max(Cv, 0.001);
}

export default function ControlValveCv() {
  useEffect(() => { trackCalcUse("control-valve-cv"); }, []);

  const [fluid, setFluid] = useState<FluidType>("liquid");
  const [formulaOpen, setFormulaOpen] = useState(false);

  // Liquid
  const [flowGPM, setFlowGPM]   = useState(120);
  const [SG, setSG]             = useState(1.0);
  const [P1liq, setP1liq]       = useState(100);
  const [dP, setDP]             = useState(20);
  const [Pv, setPv]             = useState(0.5);
  const [Pc, setPc]             = useState(3208);

  // Gas
  const [flowSCFH, setFlowSCFH] = useState(50000);
  const [P1g, setP1g]           = useState(150);
  const [P2g, setP2g]           = useState(100);
  const [TdegF, setTdegF]       = useState(80);
  const [SGgas, setSGgas]       = useState(0.65);
  const [kRatio, setKRatio]     = useState(1.4);

  // Steam
  const [flowLBH, setFlowLBH]   = useState(5000);
  const [P1s, setP1s]           = useState(150);
  const [P2s, setP2s]           = useState(50);
  const [superF, setSuperF]     = useState(0);

  const result = useMemo(() => {
    if (fluid === "liquid") {
      return calcLiquid(flowGPM, SG, dP, Pv, Pc, P1liq + 14.7);
    }
    if (fluid === "gas") {
      const T_R = TdegF + 459.67;
      return calcGas(flowSCFH, T_R, P1g + 14.7, P2g + 14.7, SGgas, kRatio);
    }
    return { Cv: calcSteam(flowLBH, P1s + 14.7, P2s + 14.7, superF) };
  }, [fluid, flowGPM, SG, dP, Pv, Pc, flowSCFH, P1g, P2g, TdegF, SGgas, kRatio, flowLBH, P1s, P2s, superF]);

  const requiredCv = (result as any).Cv as number;
  const selectedCv = nextStandardCv(requiredCv);
  const openingPct = Math.min(100, (Math.sqrt(requiredCv / selectedCv)) * 100);
  const openingOk  = openingPct >= 20 && openingPct <= 80;

  const liqRes = fluid === "liquid" ? result as LiquidResult : null;
  const gasRes = fluid === "gas"    ? result as GasResult    : null;

  function handleReset() {
    setFluid("liquid");
    setFlowGPM(120); setSG(1.0); setP1liq(100); setDP(20); setPv(0.5); setPc(3208);
    setFlowSCFH(50000); setP1g(150); setP2g(100); setTdegF(80); setSGgas(0.65); setKRatio(1.4);
    setFlowLBH(5000); setP1s(150); setP2s(50); setSuperF(0);
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-mono font-bold uppercase">Control Valve Cv Sizing</h1>
          <p className="text-muted-foreground font-mono text-sm mt-1 border-l-2 border-primary pl-3">
            ANSI/ISA 75.01 · liquid · gas · steam · choked flow detection
          </p>
        </div>
        <button onClick={handleReset} className="mt-1 flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground border border-border/50 rounded-lg px-2.5 py-1.5 hover:bg-card transition-colors shrink-0">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* ── Inputs ── */}
        <div className="lg:col-span-4 space-y-5">
          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Fluid &amp; Conditions</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Fluid Type</Label>
                <Select value={fluid} onValueChange={v => setFluid(v as FluidType)}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="liquid" className="font-mono">Liquid</SelectItem>
                    <SelectItem value="gas"    className="font-mono">Gas (ISA 75.01)</SelectItem>
                    <SelectItem value="steam"  className="font-mono">Steam</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {fluid === "liquid" && (
                <>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Flow Rate (GPM)</Label>
                    <Input type="number" min={0.01} step={1} value={flowGPM} onChange={e => setFlowGPM(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Specific Gravity (water = 1.0)</Label>
                    <Input type="number" min={0.1} step={0.01} value={SG} onChange={e => setSG(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Inlet Pressure  P1  (psig)</Label>
                    <Input type="number" min={0} step={5} value={P1liq} onChange={e => setP1liq(+e.target.value)} className="font-mono" />
                    <p className="text-[10px] text-muted-foreground font-mono">Required for ISA 75.01 choked-flow check</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Pressure Drop  ΔP  (psi)</Label>
                    <Input type="number" min={0.1} step={1} value={dP} onChange={e => setDP(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Vapor Pressure  Pv  (psia)</Label>
                    <Input type="number" min={0} step={0.1} value={Pv} onChange={e => setPv(+e.target.value)} className="font-mono" />
                    <p className="text-[10px] text-muted-foreground font-mono">Water at 60 °F ≈ 0.26 psia; at 200 °F ≈ 11.5 psia</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Critical Pressure  Pc  (psia)</Label>
                    <Input type="number" min={100} step={10} value={Pc} onChange={e => setPc(+e.target.value)} className="font-mono" />
                    <p className="text-[10px] text-muted-foreground font-mono">Water: 3208 · Propane: 616 · Ammonia: 1636 psia</p>
                  </div>
                </>
              )}

              {fluid === "gas" && (
                <>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Flow Rate (SCFH @ 14.7 psia, 60 °F)</Label>
                    <Input type="number" min={1} step={100} value={flowSCFH} onChange={e => setFlowSCFH(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Inlet Pressure P1 (psig)</Label>
                    <Input type="number" min={0} step={5} value={P1g} onChange={e => setP1g(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Outlet Pressure P2 (psig)</Label>
                    <Input type="number" min={0} step={5} value={P2g} onChange={e => setP2g(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Gas Temperature (°F)</Label>
                    <Input type="number" step={5} value={TdegF} onChange={e => setTdegF(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Gas Specific Gravity (air = 1.0)</Label>
                    <Input type="number" min={0.1} step={0.01} value={SGgas} onChange={e => setSGgas(+e.target.value)} className="font-mono" />
                    <p className="text-[10px] text-muted-foreground font-mono">NG ≈ 0.65 · Air = 1.0 · CO₂ ≈ 1.52</p>
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Specific Heat Ratio  k  (Cp/Cv)</Label>
                    <Input type="number" min={1} step={0.01} value={kRatio} onChange={e => setKRatio(+e.target.value)} className="font-mono" />
                    <p className="text-[10px] text-muted-foreground font-mono">Air / NG: 1.40 · Steam: 1.135 · Propane: 1.14</p>
                  </div>
                </>
              )}

              {fluid === "steam" && (
                <>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Flow Rate (lb/hr)</Label>
                    <Input type="number" min={1} step={100} value={flowLBH} onChange={e => setFlowLBH(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Inlet Pressure P1 (psig)</Label>
                    <Input type="number" min={0} step={5} value={P1s} onChange={e => setP1s(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Outlet Pressure P2 (psig)</Label>
                    <Input type="number" min={0} step={5} value={P2s} onChange={e => setP2s(+e.target.value)} className="font-mono" />
                  </div>
                  <div className="space-y-1">
                    <Label className="font-mono text-xs">Superheat (°F above saturation)</Label>
                    <Input type="number" min={0} step={10} value={superF} onChange={e => setSuperF(+e.target.value)} className="font-mono" />
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </div>

        {/* ── Results ── */}
        <div className="lg:col-span-8 space-y-5">

          {/* Choked flow warning */}
          {liqRes?.chokedWarning && (
            <Card className="border-yellow-500/40 bg-yellow-500/5">
              <CardContent className="pt-5">
                <div className="flex items-start gap-2 text-yellow-400 font-mono text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Choked Flow Detected</p>
                    <p className="text-xs mt-1">ΔP exceeds FL²(P₁ − Ff·Pv). Cv calculated at choked condition. Consider increasing valve size or splitting into two valves. Check for flashing/cavitation risk.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {gasRes?.choked && (
            <Card className="border-yellow-500/40 bg-yellow-500/5">
              <CardContent className="pt-5">
                <div className="flex items-start gap-2 text-yellow-400 font-mono text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Choked (Sonic) Flow</p>
                    <p className="text-xs mt-1">x = ΔP/P₁ ≥ Fk·xT. Flow is sonic at vena contracta — pressure drop cannot increase flow further. Cv calculated at xT limit.</p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Main result cards */}
          <div className="grid grid-cols-2 gap-4">
            <Card className="border-primary/30 bg-primary/5">
              <CardContent className="pt-5 text-center">
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Required Cv</p>
                <p className="text-4xl font-mono font-bold text-primary">{requiredCv.toFixed(2)}</p>
                <p className="text-xs font-mono text-muted-foreground mt-1">
                  at {fluid === "liquid" ? `${flowGPM} GPM` : fluid === "gas" ? `${flowSCFH.toLocaleString()} SCFH` : `${flowLBH.toLocaleString()} lb/hr`}
                </p>
              </CardContent>
            </Card>

            <Card className="border-border bg-card">
              <CardContent className="pt-5 text-center">
                <p className="text-xs font-mono text-muted-foreground uppercase mb-1">Selected Cv</p>
                <p className="text-4xl font-mono font-bold text-foreground">{selectedCv}</p>
                <p className="text-xs font-mono text-muted-foreground mt-1">Next standard trim size</p>
              </CardContent>
            </Card>
          </div>

          {/* Valve opening % */}
          <Card className="border-border">
            <CardContent className="pt-5 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-mono text-muted-foreground uppercase">Valve Opening at Design Flow</p>
                <div className={`flex items-center gap-1.5 text-xs font-mono font-bold ${openingOk ? "text-green-400" : "text-yellow-400"}`}>
                  {openingOk ? <CheckCircle2 className="w-3.5 h-3.5" /> : <AlertTriangle className="w-3.5 h-3.5" />}
                  {openingPct.toFixed(0)}%
                </div>
              </div>
              <div className="h-2 bg-card border border-border rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all ${openingOk ? "bg-primary" : "bg-yellow-500"}`}
                  style={{ width: `${openingPct}%` }}
                />
              </div>
              <p className="text-[10px] font-mono text-muted-foreground">
                {openingOk
                  ? `Good — ${openingPct.toFixed(0)} % is in the 20–80 % control range. Selected Cv = ${selectedCv} is appropriately sized.`
                  : openingPct < 20
                    ? `Too large — valve opens below 20 %. Oversized trim causes poor control resolution. Consider Cv = ${(selectedCv * 0.4).toFixed(1)}.`
                    : `Opening > 80 % — valve is near wide-open. Insufficient control range for upsets. Size to Cv = ${(selectedCv * 1.6).toFixed(0)}.`
                }
              </p>
            </CardContent>
          </Card>

          {/* Sizing table */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Standard Cv Selection Table</CardTitle></CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left py-2">Std Cv</th>
                      <th className="text-right py-2">Opening %</th>
                      <th className="text-right py-2">Rangeability</th>
                      <th className="text-right py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {STANDARD_CV.filter(c => c >= requiredCv * 0.7 && c <= requiredCv * 3).map(c => {
                      const pct = Math.min(100, Math.sqrt(requiredCv / c) * 100);
                      const ok = pct >= 20 && pct <= 80;
                      return (
                        <tr key={c} className={`border-b border-border/40 ${c === selectedCv ? "bg-primary/10" : ""}`}>
                          <td className="py-1.5 text-foreground font-bold">{c}{c === selectedCv ? " ✓" : ""}</td>
                          <td className="text-right text-muted-foreground">{pct.toFixed(0)} %</td>
                          <td className="text-right text-muted-foreground">{(c / (c * 0.03)).toFixed(0)}:1</td>
                          <td className={`text-right font-bold ${ok ? "text-green-400" : "text-yellow-500"}`}>{ok ? "OK" : pct < 20 ? "OVR" : "NEAR-MAX"}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Liq details */}
          {liqRes && (
            <Card className="border-border/50 bg-card/50">
              <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-1">
                <p className="text-foreground mb-2">Liquid Sizing Details</p>
                <p>Liquid pressure recovery factor  FL = {liqRes.FL}</p>
                <p>Liquid critical pressure ratio  Ff = {liqRes.Ff.toFixed(4)}</p>
                <p>Apparent vena contracta pressure  Pvc = {liqRes.Pvc.toFixed(2)} psia</p>
                <p>Choked ΔP limit = FL² · (P₁ − Pvc) = {(liqRes.FL ** 2 * (P1liq + 14.7 - liqRes.Pvc)).toFixed(1)} psi</p>
              </CardContent>
            </Card>
          )}

          {/* Formula ref */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — ANSI/ISA 75.01
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border/50 bg-card/50 mt-2">
                <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
                  <div><p className="text-foreground mb-1">Liquid (non-choked)</p><p>Cv = Q · √(Gf / ΔP) where Q in GPM, ΔP in psi</p></div>
                  <div><p className="text-foreground mb-1">Liquid (choked)</p><p>ΔPchoked = FL² · (P₁ − Ff · Pv)  |  Ff = 0.96 − 0.28√(Pv/Pc)</p></div>
                  <div><p className="text-foreground mb-1">Gas (ISA 75.01)</p><p>Cv = Q / (963 · P₁ · Y · √(x / (Gg · T)))  |  Y = 1 − x/(3·Fk·xT)</p><p>Fk = k/1.4  |  xT = 0.7 (globe assumed)  |  choked at x ≥ Fk·xT</p></div>
                  <div><p className="text-foreground mb-1">Steam (simplified)</p><p>Cv = W / (2.73 · √(ΔP · P₁))  |  choked at P₂ ≤ 0.5 P₁</p></div>
                  <div><p className="text-foreground mb-1">Standards</p><p>ANSI/ISA 75.01.01 · IEC 60534-2-1 · ISA-S75.03</p></div>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>
          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="Control Valve Cv Sizing"
              standard="Flow Equations for Sizing Control Valves"
              standardCode="ANSI/ISA 75.01.01 / IEC 60534-2-1"
              calcSummary={requiredCv > 0 ? `Fluid=${fluid}, required Cv=${requiredCv.toFixed(2)}, selected Cv=${selectedCv}, opening=${openingPct.toFixed(0)}%` : undefined}
            />
          </div>
        </div>
      </div>

      <AutoSpecAIPanel
        toolId="control-valve-cv"
        context={`Control valve sizing: fluid=${fluid}, required Cv=${requiredCv.toFixed(2)}, selected Cv=${selectedCv}, opening=${openingPct.toFixed(0)}%, choked=${liqRes?.chokedWarning ?? gasRes?.choked ?? false}.`}
      />
    </div>
  );
}
