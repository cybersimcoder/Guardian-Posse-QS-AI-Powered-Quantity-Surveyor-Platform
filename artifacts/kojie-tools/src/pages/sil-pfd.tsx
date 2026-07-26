import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeSilPfd } from "@/lib/calcDataBridge";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, ShieldCheck, ShieldAlert, ArrowRight } from "lucide-react";
import { Link } from "wouter";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

type Architecture = "1oo1" | "1oo2" | "2oo2" | "2oo3" | "1oo3";

const ARCH_LABELS: Record<Architecture, string> = {
  "1oo1": "1oo1 — Single channel",
  "1oo2": "1oo2 — Dual redundant (high availability)",
  "2oo2": "2oo2 — Dual channel, both required",
  "2oo3": "2oo3 — Voted triple redundant",
  "1oo3": "1oo3 — Triple redundant (highest availability)",
};

const SIL_BANDS = [
  { sil: "≥ SIL 4", min: 0,    max: 1e-5, rrf: "> 100,000" },
  { sil: "SIL 4",   min: 1e-5, max: 1e-4, rrf: "10,000–100,000" },
  { sil: "SIL 3",   min: 1e-4, max: 1e-3, rrf: "1,000–10,000" },
  { sil: "SIL 2",   min: 1e-3, max: 1e-2, rrf: "100–1,000" },
  { sil: "SIL 1",   min: 1e-2, max: 1e-1, rrf: "10–100" },
  { sil: "< SIL 1", min: 1e-1, max: 1,    rrf: "< 10" },
];

function silLevel(pfd: number): string {
  if (pfd < 1e-5) return "≥ SIL 4";
  if (pfd < 1e-4) return "SIL 4";
  if (pfd < 1e-3) return "SIL 3";
  if (pfd < 1e-2) return "SIL 2";
  if (pfd < 1e-1) return "SIL 1";
  return "< SIL 1";
}

function silColor(sil: string): string {
  if (sil === "≥ SIL 4" || sil === "SIL 4") return "text-purple-400";
  if (sil === "SIL 3") return "text-primary";
  if (sil === "SIL 2") return "text-blue-400";
  if (sil === "SIL 1") return "text-yellow-400";
  return "text-red-400";
}

interface ComponentRow {
  id: number;
  name: string;
  lambdaDU: number;
  tProof: number;
}

function calcPFD(lambda: number, tProof_h: number, arch: Architecture, dc: number): number {
  const tP = tProof_h;
  const lambdaU = lambda * (1 - dc);
  const pfd1 = lambdaU * tP / 2;

  switch (arch) {
    case "1oo1": return pfd1;
    case "1oo2": return pfd1 * pfd1;
    case "2oo2": return 2 * pfd1 - pfd1 * pfd1;
    case "2oo3": {
      const p = pfd1;
      return 3 * p * p - 2 * p * p * p;
    }
    case "1oo3": return pfd1 * pfd1 * pfd1;
    default:     return pfd1;
  }
}

const DEFAULT_COMPONENTS: ComponentRow[] = [
  { id: 1, name: "Pressure Transmitter",  lambdaDU: 1.0e-7, tProof: 8760 },
  { id: 2, name: "Logic Solver (SIL-rated)", lambdaDU: 5.0e-9, tProof: 8760 },
  { id: 3, name: "Solenoid Valve",         lambdaDU: 2.0e-7, tProof: 8760 },
];

export default function SilPfd() {
  useEffect(() => { trackCalcUse("sil-pfd"); }, []);

  const [components, setComponents] = useState<ComponentRow[]>(DEFAULT_COMPONENTS);
  const [arch, setArch] = useState<Architecture>("1oo2");
  const [dc, setDc] = useState(60);
  const [formulaOpen, setFormulaOpen] = useState(false);

  const nextId = () => Math.max(0, ...components.map(c => c.id)) + 1;

  const addRow = () => setComponents(prev => [
    ...prev,
    { id: nextId(), name: "New Component", lambdaDU: 1e-7, tProof: 8760 }
  ]);
  const removeRow = (id: number) => setComponents(prev => prev.filter(c => c.id !== id));
  const updateRow = (id: number, field: keyof ComponentRow, val: string | number) =>
    setComponents(prev => prev.map(r => r.id === id ? { ...r, [field]: val } : r));

  const result = useMemo(() => {
    if (components.length === 0) return null;
    const dcFrac = dc / 100;

    const componentPFDs = components.map(c => ({
      ...c,
      pfd: calcPFD(c.lambdaDU, c.tProof, arch, dcFrac),
    }));

    const pfdTotal = componentPFDs.reduce((sum, c) => sum + c.pfd, 0);
    const rrf = pfdTotal > 0 ? 1 / pfdTotal : Infinity;
    const sil = silLevel(pfdTotal);
    const mttfD = 1 / (components.reduce((s, c) => s + c.lambdaDU, 0) * 8760);

    return { componentPFDs, pfdTotal, rrf, sil, mttfD };
  }, [components, arch, dc]);

  const achieved = result?.sil ?? "—";
  const color     = silColor(achieved);

  // ── Guardian Risk bridge ──────────────────────────────────────────────────
  // Surface the SIF result so Guardian QS Risk Register can quantify
  // functional-safety failure probability for the relevant tag.
  // Only writes when the result is well-defined (pfdTotal > 0). Infinity RRF
  // is normalised to `null` for stable JSON round-tripping (see bridge spec).
  useEffect(() => {
    if (!result) return;
    if (!Number.isFinite(result.pfdTotal) || result.pfdTotal <= 0) return;
    if (!Number.isFinite(result.mttfD) || result.mttfD <= 0) return;
    bridgeSilPfd.save({
      pfdTotal:       result.pfdTotal,
      silAchieved:    String(result.sil),
      rrf:            Number.isFinite(result.rrf) ? result.rrf : null,
      mttfD_yr:       result.mttfD,
      arch:           arch,
      dc_pct:         dc,
      componentCount: components.length,
    });
  }, [result, arch, dc, components.length]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-mono font-bold uppercase">SIL PFD Calculator</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1 border-l-2 border-primary pl-3">
          ISA-61511 / IEC 61511 · PFDavg · RRF · architectural constraints · SIL verification
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* ── Architecture config ── */}
        <div className="lg:col-span-4 space-y-5">
          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">SIF Architecture</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1">
                <Label className="font-mono text-xs">Voting Architecture</Label>
                <Select value={arch} onValueChange={v => setArch(v as Architecture)}>
                  <SelectTrigger className="font-mono text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(ARCH_LABELS) as Architecture[]).map(a => (
                      <SelectItem key={a} value={a} className="font-mono text-xs">{ARCH_LABELS[a]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground font-mono mt-1">
                  {arch === "1oo1" && "Simplest — one failure defeats the function. Low cost, lowest availability."}
                  {arch === "1oo2" && "Either channel alone can initiate action. Maximizes safety availability; increases spurious trip risk."}
                  {arch === "2oo2" && "Both channels must agree. Reduces spurious trips; single failure defeats the SIF."}
                  {arch === "2oo3" && "Voted triple — best balance of safety and reliability. Industry standard for SIL 2/3."}
                  {arch === "1oo3" && "Any of three channels acts. Highest availability; highest spurious trip rate."}
                </p>
              </div>

              <div className="space-y-1">
                <Label className="font-mono text-xs">Diagnostic Coverage  DC  (%)</Label>
                <Input
                  type="number" min={0} max={99} step={1}
                  value={dc}
                  onChange={e => setDc(+e.target.value)}
                  className="font-mono"
                />
                <p className="text-[10px] text-muted-foreground font-mono">
                  {dc < 60 ? "Low DC: < 60 % — typically no DC credit (IEC 61511)" :
                   dc < 90 ? "Medium DC: 60–89 % — partial credit" :
                   "High DC: ≥ 90 % — full credit, requires proof by analysis"}
                </p>
              </div>

              {/* Quick-reference λDU values */}
              <Card className="border-border/50 bg-card/50">
                <CardContent className="pt-4">
                  <p className="text-[10px] font-mono text-muted-foreground uppercase mb-2">Typical λDU Reference (failures/hr)</p>
                  <div className="space-y-0.5 text-[10px] font-mono text-muted-foreground">
                    <p>Pressure transmitter: 1×10⁻⁷</p>
                    <p>Level switch (guided radar): 5×10⁻⁸</p>
                    <p>SIL-rated logic solver: 5×10⁻⁹</p>
                    <p>Solenoid valve: 2×10⁻⁷</p>
                    <p>Ball valve (spring-return): 3×10⁻⁷</p>
                    <p>Gate valve + actuator: 5×10⁻⁷</p>
                  </div>
                </CardContent>
              </Card>
            </CardContent>
          </Card>
        </div>

        {/* ── Component table + results ── */}
        <div className="lg:col-span-8 space-y-5">

          {/* Component table */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">SIF Components</CardTitle>
              <button
                onClick={addRow}
                className="text-xs font-mono text-primary border border-primary/30 hover:bg-primary/10 px-3 py-1 rounded transition-colors"
              >
                + ADD COMPONENT
              </button>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead>
                    <tr className="border-b border-border text-muted-foreground">
                      <th className="text-left py-2 pr-2 min-w-[120px]">Component</th>
                      <th className="text-right py-2 px-2">λDU (fail/hr)</th>
                      <th className="text-right py-2 px-2">Proof Test (hr)</th>
                      <th className="text-right py-2 px-2">PFDavg</th>
                      <th className="text-right py-2"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {components.map((c) => {
                      const pfd = result?.componentPFDs.find(r => r.id === c.id)?.pfd ?? 0;
                      return (
                        <tr key={c.id} className="border-b border-border/40">
                          <td className="py-2 pr-2">
                            <input
                              value={c.name}
                              onChange={e => updateRow(c.id, "name", e.target.value)}
                              className="bg-transparent font-mono text-xs text-foreground w-full focus:outline-none focus:text-primary"
                            />
                          </td>
                          <td className="text-right py-2 px-2">
                            <input
                              type="number" step="any"
                              value={c.lambdaDU}
                              onChange={e => updateRow(c.id, "lambdaDU", parseFloat(e.target.value) || 0)}
                              className="bg-transparent font-mono text-xs text-right text-foreground w-28 focus:outline-none focus:text-primary"
                            />
                          </td>
                          <td className="text-right py-2 px-2">
                            <input
                              type="number" min={1} step={100}
                              value={c.tProof}
                              onChange={e => updateRow(c.id, "tProof", parseInt(e.target.value) || 0)}
                              className="bg-transparent font-mono text-xs text-right text-foreground w-20 focus:outline-none focus:text-primary"
                            />
                          </td>
                          <td className="text-right py-2 px-2 text-muted-foreground">
                            {pfd.toExponential(2)}
                          </td>
                          <td className="text-right py-2">
                            <button
                              onClick={() => removeRow(c.id)}
                              className="text-muted-foreground hover:text-red-400 transition-colors ml-2"
                            >✕</button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>

          {/* Key results */}
          {result && (
            <>
              <div className="grid grid-cols-3 gap-4">
                <Card className="border-primary/30 bg-primary/5">
                  <CardContent className="pt-5 text-center">
                    <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">PFDavg (System)</p>
                    <p className="text-2xl font-mono font-bold text-primary">{result.pfdTotal.toExponential(2)}</p>
                    <p className="text-[9px] font-mono text-muted-foreground mt-1">probability on demand</p>
                  </CardContent>
                </Card>

                <Card className="border-border bg-card">
                  <CardContent className="pt-5 text-center">
                    <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">RRF</p>
                    <p className="text-2xl font-mono font-bold text-foreground">
                      {result.rrf === Infinity ? "∞" : result.rrf >= 1000 ? `${(result.rrf / 1000).toFixed(1)}k` : result.rrf.toFixed(0)}
                    </p>
                    <p className="text-[9px] font-mono text-muted-foreground mt-1">risk reduction factor</p>
                  </CardContent>
                </Card>

                <Card className={`border-primary/20`}>
                  <CardContent className="pt-5 text-center">
                    <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Achieved SIL</p>
                    <p className={`text-2xl font-mono font-bold ${color}`}>{achieved}</p>
                    <p className="text-[9px] font-mono text-muted-foreground mt-1">IEC 61511 Table 5</p>
                  </CardContent>
                </Card>
              </div>

              {/* SIL band visualization */}
              <Card className="border-border">
                <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">SIL Band — PFDavg</CardTitle></CardHeader>
                <CardContent className="space-y-2">
                  {SIL_BANDS.map(b => {
                    const isHere = result.pfdTotal >= b.min && result.pfdTotal < b.max;
                    const bandColor = silColor(b.sil);
                    return (
                      <div key={b.sil} className={`flex items-center gap-3 px-3 py-2 rounded-lg font-mono text-xs transition-all ${isHere ? "bg-primary/15 border border-primary/30" : "border border-transparent"}`}>
                        <div className={`w-2 h-2 rounded-full shrink-0 ${isHere ? "bg-primary" : "bg-border"}`} />
                        <span className={`w-20 font-bold ${isHere ? bandColor : "text-muted-foreground"}`}>{b.sil}</span>
                        <span className="text-muted-foreground">
                          {b.min === 0 ? `PFD < ${b.max.toExponential(0)}` : `${b.min.toExponential(0)} ≤ PFD < ${b.max.toExponential(0)}`}
                        </span>
                        <span className="ml-auto text-muted-foreground">RRF: {b.rrf}</span>
                        {isHere && (
                          <div className={`flex items-center gap-1 ${bandColor}`}>
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span className="font-bold">ACHIEVED</span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </CardContent>
              </Card>

              {/* Architectural constraint note */}
              <Card className="border-border/50 bg-card/50">
                <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-2">
                  <p className="text-foreground">IEC 61511 Architectural Constraints (Table 6)</p>
                  <div className="grid grid-cols-2 gap-x-6 gap-y-1">
                    <p>HFT = 0 (1oo1, 2oo2): max SIL 2 (sensors/logic), SIL 1 (final elements)</p>
                    <p>HFT = 1 (1oo2, 2oo3): max SIL 3</p>
                    <p>HFT = 2 (1oo3): max SIL 4</p>
                    <p>HFT = hardware fault tolerance (number of failures that can be tolerated)</p>
                  </div>
                  <p className="mt-2 border-l-2 border-yellow-500/40 pl-2 text-yellow-400/80">
                    SIL claim must satisfy both PFDavg (quantitative) AND architectural constraint (qualitative). A SIL 2 PFD with HFT=0 final element fails the IEC 61511 architectural claim.
                  </p>
                </CardContent>
              </Card>
            </>
          )}

          {/* Formula ref */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — ISA-61511 / IEC 61511
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border/50 bg-card/50 mt-2">
                <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
                  <div><p className="text-foreground mb-1">Simplified PFDavg (1oo1)</p><p>PFD = λDU · tP / 2 where λDU = λ(1−DC), tP = proof test interval</p></div>
                  <div><p className="text-foreground mb-1">1oo2 Architecture</p><p>PFD = PFD₁²</p></div>
                  <div><p className="text-foreground mb-1">2oo3 Architecture</p><p>PFD = 3·PFD₁² − 2·PFD₁³</p></div>
                  <div><p className="text-foreground mb-1">Risk Reduction Factor</p><p>RRF = 1 / PFDavg</p></div>
                  <div><p className="text-foreground mb-1">SIL Level (IEC 61511 Table 5)</p>
                    <p>SIL 4: 10⁻⁵ ≤ PFD &lt; 10⁻⁴ (RRF 10,000–100,000)</p>
                    <p>SIL 3: 10⁻⁴ ≤ PFD &lt; 10⁻³ (RRF 1,000–10,000)</p>
                    <p>SIL 2: 10⁻³ ≤ PFD &lt; 10⁻² (RRF 100–1,000)</p>
                    <p>SIL 1: 10⁻² ≤ PFD &lt; 10⁻¹ (RRF 10–100)</p>
                  </div>
                  <div><p className="text-foreground mb-1">Standards</p><p>ISA-61511-1 · IEC 61511 · IEC 61508 · IEC 62061 (machinery SIL)</p></div>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>
          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="SIL / PFD Calculator"
              standard="Functional Safety — Safety Instrumented Systems for the Process Industry Sector"
              standardCode="ISA-61511 / IEC 61511"
              calcSummary={result ? `Architecture ${arch}, PFDavg=${result.pfdTotal.toExponential(2)}, RRF=${result.rrf.toFixed(0)}, SIL ${result.sil} achieved` : undefined}
            />
          </div>
        </div>
      </div>

      {/* Nucleus Governance bridge note */}
      <div className="border border-violet-500/20 bg-violet-500/5 rounded-md p-3 mt-2 space-y-1.5">
        <p className="text-[9px] font-mono uppercase tracking-[0.2em] text-violet-400/80">
          SIL receipt feeds Nucleus bridge families (GP patent-pending)
        </p>
        <div className="flex flex-wrap gap-2">
          {[
            { code: "FAM-FC", receipt: "FCGR-CR", cls: "border-cyan-500/40 text-cyan-300", tip: "Full Chain Audit — SIL/PFD calc result + CitationExport hash are AU-domain CMMC L2 evidence inputs to FCGR-CR" },
            { code: "FAM-IM", receipt: "IMGR-CR", cls: "border-orange-500/40 text-orange-300", tip: "Incident Response — SIL-inadequate results (PFD above tolerable risk threshold) are an IEC 61511 non-conformance; IMGR-CR seals the incident record" },
            { code: "FAM-CC2", receipt: "CCGR-CR", cls: "border-blue-500/40 text-blue-300", tip: "Change Control — recalculation after a component change is a CM event; CCGR-CR seals the before/after SIL change record" },
          ].map(f => (
            <span key={f.code}
              className={`inline-flex items-center gap-1 border rounded px-1.5 py-0.5 text-[9px] font-mono ${f.cls}`}
              title={f.tip}>
              {f.code} → {f.receipt}
            </span>
          ))}
        </div>
        <a href="/guardianposse-grid/governance-spine" className="text-[9px] font-mono text-violet-400/60 hover:text-violet-300 transition-colors">
          Governance Spine (FAM-XD · XDSD-CR root, GP-#504) →
        </a>
      </div>

      {/* Cross-platform bridge links */}
      <div className="border-t border-border/40 pt-4 mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Pair with:</span>
        <Link href="/lopa" className="text-amber-400 hover:underline flex items-center gap-1">LOPA Calculator <ArrowRight className="w-3 h-3" /></Link>
        <Link href="/sff-hft" className="text-amber-400 hover:underline flex items-center gap-1">SFF / HFT (IEC 61508) <ArrowRight className="w-3 h-3" /></Link>
        <Link href="/haz-area-class" className="text-amber-400 hover:underline flex items-center gap-1">Hazardous Area Classification <ArrowRight className="w-3 h-3" /></Link>
        <a href="/kojie-tools/hazop-worksheet" target="_blank" rel="noopener noreferrer" className="text-orange-400 hover:underline flex items-center gap-1">HAZOP Worksheet (Kojie Tools) <ArrowRight className="w-3 h-3" /></a>
        <a href="/guardian-qs" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline flex items-center gap-1">Guardian QS Risk Register <ArrowRight className="w-3 h-3" /></a>
        <a href="/guardian-qs/reg-assist" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline flex items-center gap-1">Regulatory AI (ISA-61511 / IEC 61511) <ArrowRight className="w-3 h-3" /></a>
      </div>

      <AutoSpecAIPanel
        toolId="sil-pfd"
        context={result ? `SIL PFD system: arch=${arch}, DC=${dc}%, components=${components.length}, PFDavg=${result.pfdTotal.toExponential(2)}, RRF=${result.rrf.toFixed(0)}, Achieved=${result.sil}.` : "No components entered."}
      />
    </div>
  );
}
