import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, ChevronDown, Plus, Trash2, ArrowRight, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Link } from "wouter";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// ISA-61511 §9 / CCPS LOPA consequence severity → tolerable mitigated event frequency
const CONSEQUENCE_LEVELS = [
  { key: "catastrophic", label: "Catastrophic — Multiple fatalities, major environmental release", tmef: 1e-5, color: "text-red-400" },
  { key: "serious",      label: "Serious — Single fatality possible, significant injury",          tmef: 1e-4, color: "text-orange-400" },
  { key: "moderate",     label: "Moderate — Serious injury (LTI), minor environmental",           tmef: 1e-3, color: "text-yellow-400" },
  { key: "minor",        label: "Minor — First aid injury, no environmental impact",              tmef: 1e-2, color: "text-blue-400" },
  { key: "negligible",   label: "Negligible — No safety significance",                            tmef: 1e-1, color: "text-muted-foreground" },
];

// ISA-61511-3 Annex C / CCPS standard IPL credit PFDs
const IPL_TEMPLATES = [
  { name: "BPCS (Basic Process Control System)",           pfd: 0.1  },
  { name: "Pressure Relief Valve (PRV/PSV) — coded",      pfd: 0.01 },
  { name: "Operator Response > 10 min (documented)",       pfd: 0.1  },
  { name: "Operator Response > 40 min (documented)",       pfd: 0.01 },
  { name: "Emergency Shutdown System (independent)",       pfd: 0.01 },
  { name: "Evacuation Procedure (documented, trained)",    pfd: 0.01 },
  { name: "Dike / Bund (passive containment)",             pfd: 0.01 },
  { name: "Flare / Scrubber (passive, normally open)",     pfd: 0.01 },
  { name: "Check Valve (engineered, credited)",            pfd: 0.1  },
  { name: "Rupture Disk (coded, maintained)",              pfd: 0.01 },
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
  if (sil.includes("4")) return "text-purple-400";
  if (sil === "SIL 3") return "text-primary";
  if (sil === "SIL 2") return "text-blue-400";
  if (sil === "SIL 1") return "text-yellow-400";
  return "text-red-400";
}

function fmtSci(n: number): string {
  if (n === 0) return "0";
  const exp = Math.floor(Math.log10(Math.abs(n)));
  const coeff = n / Math.pow(10, exp);
  return `${coeff.toFixed(2)}×10⁻${Math.abs(exp)}`;
}

interface IPLRow { id: number; name: string; pfd: number; validated: boolean; }

let nextId = 10;

const DEFAULT_IPLS: IPLRow[] = [
  { id: 1, name: "BPCS (Basic Process Control System)", pfd: 0.1,  validated: true },
  { id: 2, name: "Operator Response > 10 min (documented)", pfd: 0.1, validated: true },
];

export default function Lopa() {
  useEffect(() => { trackCalcUse("lopa"); }, []);

  const [scenarioName, setScenarioName]   = useState("High-pressure vessel overpressure");
  const [ieFreq, setIeFreq]               = useState("0.1");
  const [severity, setSeverity]           = useState("serious");
  const [customTmef, setCustomTmef]       = useState("");
  const [ipls, setIpls]                   = useState<IPLRow[]>(DEFAULT_IPLS);
  const [templateIdx, setTemplateIdx]     = useState<string>("");
  const [formulaOpen, setFormulaOpen]     = useState(false);

  const consequence = CONSEQUENCE_LEVELS.find(c => c.key === severity)!;
  const tmef = customTmef ? parseFloat(customTmef) : consequence.tmef;

  const addIpl = () => {
    const tpl = templateIdx !== "" ? IPL_TEMPLATES[parseInt(templateIdx)] : null;
    setIpls(prev => [...prev, {
      id: nextId++,
      name: tpl?.name ?? "Custom IPL",
      pfd:  tpl?.pfd  ?? 0.1,
      validated: false,
    }]);
    setTemplateIdx("");
  };

  const removeIpl = (id: number) => setIpls(prev => prev.filter(r => r.id !== id));
  const updateIpl = (id: number, field: keyof IPLRow, value: string | boolean) =>
    setIpls(prev => prev.map(r => r.id === id ? { ...r, [field]: typeof value === "boolean" ? value : (field === "pfd" ? parseFloat(value) || r.pfd : value) } : r));

  const result = useMemo(() => {
    const ief = parseFloat(ieFreq) || 0;
    if (ief <= 0 || tmef <= 0) return null;

    const iplCreditProduct = ipls.reduce((acc, ipl) => acc * ipl.pfd, 1);
    const intermedFreq = ief * iplCreditProduct;
    const requiredSifPfd = tmef / intermedFreq;
    const rrfRequired = 1 / requiredSifPfd;
    const sil = silLevel(requiredSifPfd);

    const unvalidatedIPLs = ipls.filter(i => !i.validated).length;

    return { ief, iplCreditProduct, intermedFreq, requiredSifPfd, rrfRequired, sil, unvalidatedIPLs, feasible: requiredSifPfd > 1e-6 };
  }, [ieFreq, tmef, ipls]);

  const alreadyMet = result && result.intermedFreq <= tmef;

  // ── Bridge: publish LOPA scenario to Guardian QS Risk Register (B10) ──────
  // Cross-app localStorage (same origin). Read by guardian-qs/risk.tsx.
  useEffect(() => {
    if (!result || !scenarioName.trim()) return;
    try {
      localStorage.setItem("autospec_bridge_lopa", JSON.stringify({
        scenarioName,
        severityKey: severity,
        severityLabel: consequence.label,
        ieFreq: result.ief,
        tmef,
        intermedFreq: result.intermedFreq,
        requiredSifPfd: result.requiredSifPfd,
        rrfRequired: result.rrfRequired,
        sil: result.sil,
        feasible: result.feasible,
        alreadyMet: !!alreadyMet,
        iplCount: ipls.length,
        ipls: ipls.map(i => ({ name: i.name, pfd: i.pfd, validated: i.validated })),
        unvalidatedIPLs: result.unvalidatedIPLs,
        _ts: Date.now(),
      }));
    } catch {}
  }, [result, scenarioName, severity, consequence.label, tmef, alreadyMet, ipls]);

  return (
    <div className="container mx-auto px-4 py-8 max-w-5xl">
      <div className="mb-6">
        <h1 className="text-3xl font-mono font-bold tracking-tighter uppercase">LOPA — Layer of Protection Analysis</h1>
        <p className="text-muted-foreground mt-1 font-mono text-sm border-l-2 border-primary pl-3">
          ISA-61511 §9 / §10 · CCPS risk tolerance · SIF requirement determination
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* LEFT — Inputs */}
        <div className="space-y-4">

          {/* Scenario */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Scenario Definition</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Scenario Description</Label>
                <Input value={scenarioName} onChange={e => setScenarioName(e.target.value)} className="font-mono mt-1" placeholder="e.g., High-pressure vessel overpressure" />
              </div>
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Initiating Event Frequency (per year)</Label>
                <Input value={ieFreq} onChange={e => setIeFreq(e.target.value)} className="font-mono mt-1" placeholder="e.g., 0.1" type="number" step="any" />
                <p className="text-xs text-muted-foreground mt-1">Demand rate before any protection. Common: instrument failure 0.1–1.0/yr; control valve failure 0.1/yr; human error 0.01–1.0/yr</p>
              </div>
            </CardContent>
          </Card>

          {/* Consequence */}
          <Card className="border-border">
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Consequence Severity</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Select value={severity} onValueChange={setSeverity}>
                <SelectTrigger className="font-mono">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {CONSEQUENCE_LEVELS.map(c => (
                    <SelectItem key={c.key} value={c.key} className="font-mono text-xs">{c.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <div className={`font-mono text-xs px-3 py-2 rounded-lg bg-card border border-border ${consequence.color}`}>
                TOLERABLE MITIGATED FREQUENCY (TMEF) = {consequence.tmef.toExponential(0)} /yr
              </div>
              <div>
                <Label className="font-mono text-xs uppercase text-muted-foreground">Override TMEF (optional)</Label>
                <Input value={customTmef} onChange={e => setCustomTmef(e.target.value)} className="font-mono mt-1 text-xs" placeholder={`${consequence.tmef.toExponential(0)} (from severity)`} type="number" step="any" />
              </div>
            </CardContent>
          </Card>

          {/* IPL Table */}
          <Card className="border-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Independent Protection Layers (IPLs)</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {ipls.length === 0 && (
                <p className="text-xs text-muted-foreground font-mono">No IPLs added. Add non-SIF layers below.</p>
              )}
              {ipls.map(ipl => (
                <div key={ipl.id} className="border border-border rounded-lg p-3 space-y-2 font-mono text-xs">
                  <div className="flex items-center gap-2">
                    <Input value={ipl.name} onChange={e => updateIpl(ipl.id, "name", e.target.value)} className="font-mono text-xs h-7 flex-1" />
                    <button onClick={() => removeIpl(ipl.id)} className="text-muted-foreground hover:text-red-400 transition-colors shrink-0"><Trash2 className="w-3.5 h-3.5" /></button>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2">
                      <Label className="text-muted-foreground whitespace-nowrap">PFD (credit)</Label>
                      <Input value={ipl.pfd} onChange={e => updateIpl(ipl.id, "pfd", e.target.value)} className="font-mono text-xs h-7 w-28" type="number" step="any" />
                    </div>
                    <label className="flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                      <input type="checkbox" checked={ipl.validated} onChange={e => updateIpl(ipl.id, "validated", e.target.checked)} className="w-3.5 h-3.5" />
                      ISA-61511 validated
                    </label>
                  </div>
                </div>
              ))}

              <div className="flex gap-2 pt-1">
                <Select value={templateIdx} onValueChange={setTemplateIdx}>
                  <SelectTrigger className="font-mono text-xs h-8 flex-1">
                    <SelectValue placeholder="Add from IPL library..." />
                  </SelectTrigger>
                  <SelectContent>
                    {IPL_TEMPLATES.map((t, i) => (
                      <SelectItem key={i} value={String(i)} className="font-mono text-xs">{t.name} — PFD {t.pfd}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={addIpl} className="h-8 font-mono text-xs shrink-0">
                  <Plus className="w-3.5 h-3.5 mr-1" />ADD
                </Button>
              </div>
              <p className="text-xs text-muted-foreground font-mono">ISA-61511 §9.3: Each IPL must be independent, auditable, and capable of preventing the consequence without any other IPL. Max 1 credit per IPL type in most interpretations.</p>
            </CardContent>
          </Card>
        </div>

        {/* RIGHT — Results */}
        <div className="space-y-4">
          {result && (
            <>
              {/* Frequency chain */}
              <Card className="border-border">
                <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Event Frequency Chain</CardTitle></CardHeader>
                <CardContent className="space-y-3 font-mono text-sm">
                  <div className="flex justify-between items-center py-2 border-b border-border/50">
                    <span className="text-muted-foreground text-xs uppercase">Initiating Event Frequency</span>
                    <span className="font-bold text-foreground">{result.ief.toExponential(2)} /yr</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border/50">
                    <span className="text-muted-foreground text-xs uppercase">Combined non-SIF IPL credit</span>
                    <span className="font-bold text-yellow-400">{result.iplCreditProduct.toExponential(2)}</span>
                  </div>
                  <div className="flex justify-between items-center py-2 border-b border-border/50">
                    <span className="text-muted-foreground text-xs uppercase">Intermediate event freq (after IPLs)</span>
                    <span className={`font-bold ${result.intermedFreq <= tmef ? "text-green-400" : "text-orange-400"}`}>
                      {result.intermedFreq.toExponential(2)} /yr
                    </span>
                  </div>
                  <div className="flex justify-between items-center py-2">
                    <span className="text-muted-foreground text-xs uppercase">Target (TMEF)</span>
                    <span className="font-bold text-primary">{tmef.toExponential(0)} /yr</span>
                  </div>
                </CardContent>
              </Card>

              {/* SIF requirement */}
              {alreadyMet ? (
                <Card className="border-green-500/30 bg-green-500/5">
                  <CardContent className="pt-5">
                    <div className="flex items-start gap-3">
                      <CheckCircle2 className="w-5 h-5 text-green-400 mt-0.5 shrink-0" />
                      <div className="font-mono text-sm">
                        <p className="text-green-400 font-bold">SIF NOT REQUIRED</p>
                        <p className="text-muted-foreground text-xs mt-1">The existing IPL credits reduce the event frequency below the TMEF. No additional Safety Instrumented Function is needed for this scenario per ISA-61511 §9.4.</p>
                        <p className="text-muted-foreground text-xs mt-1">Intermediate freq {result.intermedFreq.toExponential(2)} /yr ≤ TMEF {tmef.toExponential(0)} /yr.</p>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ) : (
                <>
                  <Card className="border-primary/30 bg-primary/5">
                    <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider text-primary">Required SIF Performance</CardTitle></CardHeader>
                    <CardContent className="grid grid-cols-3 gap-4">
                      <div className="text-center">
                        <p className="font-mono text-xs uppercase text-muted-foreground mb-1">Required PFDavg</p>
                        <p className="font-mono text-2xl font-bold text-foreground">{result.requiredSifPfd.toExponential(2)}</p>
                        <p className="font-mono text-xs text-muted-foreground">probability / demand</p>
                      </div>
                      <div className="text-center">
                        <p className="font-mono text-xs uppercase text-muted-foreground mb-1">Required RRF</p>
                        <p className="font-mono text-2xl font-bold text-foreground">
                          {result.rrfRequired >= 1000 ? `${(result.rrfRequired/1000).toFixed(1)}k` : result.rrfRequired.toFixed(0)}
                        </p>
                        <p className="font-mono text-xs text-muted-foreground">risk reduction factor</p>
                      </div>
                      <div className="text-center">
                        <p className="font-mono text-xs uppercase text-muted-foreground mb-1">Required SIL</p>
                        <p className={`font-mono text-2xl font-bold ${silColor(result.sil)}`}>{result.sil}</p>
                        <p className="font-mono text-xs text-muted-foreground">IEC 61511 Table 5</p>
                      </div>
                    </CardContent>
                  </Card>

                  {!result.feasible && (
                    <Card className="border-red-500/30 bg-red-500/5">
                      <CardContent className="pt-4 flex items-start gap-3">
                        <AlertTriangle className="w-4 h-4 text-red-400 mt-0.5 shrink-0" />
                        <p className="font-mono text-xs text-red-300">Required PFD &lt; 1×10⁻⁶ is beyond the practical SIL 4 capability of most SIS hardware. Consider reducing the initiating event frequency, adding passive IPLs, or reducing consequence severity through inherently safer design.</p>
                      </CardContent>
                    </Card>
                  )}

                  {result.unvalidatedIPLs > 0 && (
                    <Card className="border-yellow-500/30 bg-yellow-500/5">
                      <CardContent className="pt-4 flex items-start gap-3">
                        <AlertTriangle className="w-4 h-4 text-yellow-400 mt-0.5 shrink-0" />
                        <p className="font-mono text-xs text-yellow-300">{result.unvalidatedIPLs} IPL(s) not marked as ISA-61511 validated. Unvalidated IPLs may not qualify for credit under HAZOP/LOPA review. Document independence, auditability, and functional testing intervals per ISA-61511-3 Annex C.</p>
                      </CardContent>
                    </Card>
                  )}

                  {/* Next step CTA */}
                  <Card className="border-border bg-card/60">
                    <CardContent className="pt-4">
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="font-mono text-xs uppercase text-muted-foreground">Next Step — Verify Achievability</p>
                          <p className="font-mono text-sm text-foreground mt-1">Use the SIL / PFD Calculator to verify your proposed SIF architecture achieves <span className={`font-bold ${silColor(result.sil)}`}>{result.sil}</span>.</p>
                          <p className="font-mono text-xs text-muted-foreground mt-1">Enter component λDU, proof test interval, and voting architecture → confirm PFDavg ≤ {result.requiredSifPfd.toExponential(2)}.</p>
                        </div>
                        <Link href="/sil-pfd">
                          <Button variant="outline" size="sm" className="font-mono text-xs shrink-0 ml-3">
                            SIL PFD TOOL <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                          </Button>
                        </Link>
                      </div>
                    </CardContent>
                  </Card>
                </>
              )}

              {/* Scenario origin callout */}
              <Card className="border-blue-500/20 bg-blue-500/5">
                <CardContent className="pt-4 space-y-3">
                  <p className="font-mono text-xs uppercase text-muted-foreground tracking-wider">Scenario Origin — HAZOP / PHA Source</p>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    ISA-61511 §9.3.1 requires that each LOPA scenario be traceable to a process hazard identified through HAZOP or equivalent PHA. Document the source node, guideword, and deviation reference before finalising SIL claims.
                  </p>
                  <div className="flex items-center gap-2 flex-wrap">
                    <a href="/kojie-tools/hazop-worksheet" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/10 border border-blue-500/30 text-xs font-semibold text-blue-400 hover:bg-blue-500/20 transition-colors">
                      HAZOP Deviation Worksheet →
                    </a>
                    <a href="/kojie-tools/bow-tie-analyzer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:bg-muted/10 transition-colors">
                      Bow-Tie Analyzer →
                    </a>
                  </div>
                </CardContent>
              </Card>

              {/* ISA-61511 compliance note */}
              <Card className="border-border">
                <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">ISA-61511 §9 Compliance Checklist</CardTitle></CardHeader>
                <CardContent className="space-y-2 font-mono text-xs">
                  {[
                    { label: "Scenario identified via HAZOP or equivalent PHA method — see HAZOP worksheet above", ok: true },
                    { label: "Initiating event frequency sourced from validated data (OREDA, exida)",  ok: !!ieFreq },
                    { label: "Consequence severity assessed (people, environment, assets)",  ok: !!severity },
                    { label: "All IPLs verified independent of the IE and each other",       ok: ipls.every(i => i.validated) },
                    { label: "TMEF consistent with site risk tolerance criteria (§9.2.1)",   ok: !customTmef },
                    { label: "SIF required PFD determined; verification via PFD calc pending", ok: result.requiredSifPfd < 1 },
                  ].map((item, i) => (
                    <div key={i} className={`flex items-start gap-2 ${item.ok ? "text-foreground" : "text-yellow-400"}`}>
                      {item.ok
                        ? <CheckCircle2 className="w-3.5 h-3.5 text-green-400 shrink-0 mt-0.5" />
                        : <AlertTriangle className="w-3.5 h-3.5 text-yellow-400 shrink-0 mt-0.5" />
                      }
                      <span>{item.label}</span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}

          {/* Regulatory obligations card — always visible */}
          <Card className="border-border/60">
            <CardContent className="pt-4 space-y-2">
              <p className="font-mono text-xs uppercase text-muted-foreground tracking-wider">Regulatory Obligations Check</p>
              <p className="text-xs text-muted-foreground leading-relaxed">
                If the hazardous scenario involves a highly hazardous chemical at or above OSHA threshold quantities, PSM (29 CFR 1910.119) and EPA RMP (40 CFR Part 68) may apply — both mandate a formal PHA/HAZOP and SIS verification program.
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                <Link href="/psm-applicability">
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1">
                    PSM Applicability Check <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
                <Link href="/epa-rmp-screening">
                  <Button variant="outline" size="sm" className="font-mono text-xs gap-1">
                    EPA RMP Screening <ArrowRight className="w-3.5 h-3.5" />
                  </Button>
                </Link>
              </div>
            </CardContent>
          </Card>

          {!result && (
            <Card className="border-border">
              <CardContent className="pt-6 text-center font-mono text-sm text-muted-foreground">
                Enter initiating event frequency and at least one IPL to see results.
              </CardContent>
            </Card>
          )}

          {/* Formula reference */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 font-mono text-xs text-muted-foreground hover:text-foreground transition-colors w-full py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — ISA-61511 §9 / CCPS LOPA
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border mt-2">
                <CardContent className="pt-4 font-mono text-xs space-y-3 text-muted-foreground">
                  <div>
                    <p className="text-foreground font-bold mb-1">LOPA Risk Equation</p>
                    <p>MEF = IEF × PFD_IPL1 × PFD_IPL2 × ... × PFD_SIF ≤ TMEF</p>
                    <p className="mt-1">⟹  PFD_SIF_required = TMEF / (IEF × ∏ PFD_IPLi)</p>
                  </div>
                  <div>
                    <p className="text-foreground font-bold mb-1">Typical TMEF Targets (ALARP)</p>
                    <p>Catastrophic (multiple fatalities): 1×10⁻⁵ /yr</p>
                    <p>Serious (single fatality): 1×10⁻⁴ /yr</p>
                    <p>Moderate (serious injury): 1×10⁻³ /yr</p>
                    <p>Minor (first aid): 1×10⁻² /yr</p>
                  </div>
                  <div>
                    <p className="text-foreground font-bold mb-1">Standard IPL Credit PFDs (ISA-61511-3 Annex C)</p>
                    <p>BPCS (independent of IE cause): 0.1</p>
                    <p>Pressure relief valve (coded, maintained): 0.01</p>
                    <p>Operator response &gt; 10 min: 0.1 | &gt; 40 min: 0.01</p>
                    <p>Dike/Bund, Flare, Evacuation (passive/active): 0.01</p>
                    <p>Max 1 credit per IPL type unless independently justified.</p>
                  </div>
                  <p className="pt-1 border-t border-border/50">Standard: ISA-61511-1:2016 §9 "Hazard and Risk Assessment"; ISA-61511-3:2016 Annex C "Independent Protection Layers"; CCPS "Layer of Protection Analysis" (2001).</p>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>
          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="LOPA — Layer of Protection Analysis"
              standard="Functional Safety of Safety Instrumented Systems — Application of IEC 61511 — LOPA"
              standardCode="ISA-61511 §9 / IEC 61511-3 / CCPS LOPA"
              calcSummary={result ? `Scenario: ${scenarioName}, TMEF: ${tmef.toExponential(0)}/yr, Required SIF PFD: ${result.requiredSifPfd.toExponential(2)}, Required SIL: ${result.sil}` : undefined}
            />
          </div>
        </div>
      </div>

      {/* Cross-platform bridge links */}
      <div className="border-t border-border/40 pt-4 mt-2 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Pair with:</span>
        <Link href="/sil-pfd" className="text-amber-400 hover:underline flex items-center gap-1">SIL / PFD Calculator <ArrowRight className="w-3 h-3" /></Link>
        <Link href="/haz-area-class" className="text-amber-400 hover:underline flex items-center gap-1">Hazardous Area Class <ArrowRight className="w-3 h-3" /></Link>
        <Link href="/psm-applicability" className="text-amber-400 hover:underline flex items-center gap-1">PSM Applicability <ArrowRight className="w-3 h-3" /></Link>
        <a href="/kojie-tools/hazop-worksheet" target="_blank" rel="noopener noreferrer" className="text-orange-400 hover:underline flex items-center gap-1">HAZOP Worksheet (Kojie Tools) <ArrowRight className="w-3 h-3" /></a>
        <a href="/guardian-qs" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline flex items-center gap-1">Guardian QS Risk Register <ArrowRight className="w-3 h-3" /></a>
        <a href="/guardian-qs/reg-assist" target="_blank" rel="noopener noreferrer" className="text-blue-400 hover:underline flex items-center gap-1">Regulatory AI (ISA-61511 / OSHA PSM) <ArrowRight className="w-3 h-3" /></a>
      </div>

      <AutoSpecAIPanel
        toolName="Layer of Protection Analysis (LOPA)"
        context={result ? `Scenario: ${scenarioName}. IEF: ${ieFreq}/yr. Severity: ${severity}. TMEF: ${tmef.toExponential(0)}/yr. IPLs: ${ipls.map(i => i.name + " PFD=" + i.pfd).join("; ")}. Required SIF PFD: ${result.requiredSifPfd.toExponential(2)}. Required SIL: ${result.sil}.` : ""}
      />
    </div>
  );
}
