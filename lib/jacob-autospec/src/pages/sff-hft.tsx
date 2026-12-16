/**
 * Safe Failure Fraction (SFF) & Hardware Fault Tolerance (HFT) Calculator
 *
 * Implements IEC 61508-2 Tables 2, 3, and 4 architectural constraint requirements.
 * ISA-61511 Clause 11.4 references IEC 61508-2 for systematic capability and HFT.
 *
 * SFF = (λSD + λSU + λDD) / (λSD + λSU + λDD + λDU)
 *     = 1 − (λDU / λtotal)
 *
 * Hardware Fault Tolerance (HFT): The minimum number of dangerous failures
 * that can exist simultaneously in a subsystem without causing a dangerous
 * failure at the subsystem level. HFT N means N+1 failures are required for
 * subsystem dangerous failure.
 *
 * Type A Subsystem (IEC 61508-2 §7.4.3.1):
 *   - Failure modes of all constituent components are well-defined
 *   - Behavior of subsystem under fault conditions can be completely determined
 *   - Sufficient dependable failure data exists
 *   Examples: relays, contactors, spring-return solenoids, simple pressure switches
 *
 * Type B Subsystem (IEC 61508-2 §7.4.3.2):
 *   - Failure modes of some components not well-defined, OR
 *   - Behavior under fault conditions cannot be completely determined, OR
 *   - Insufficient dependable failure data
 *   Examples: microprocessors, PLCs, smart transmitters, HART devices
 */

import { useState, useMemo } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, AlertTriangle, CheckCircle2, Info } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

// IEC 61508-2 Table 3 — Type A subsystems (architectural constraint on HFT)
// Rows = SFF range, Cols = HFT 0/1/2
const TABLE_A: { range: string; minSFF: number; maxSFF: number; hft0: string; hft1: string; hft2: string }[] = [
  { range: "SFF < 60%",          minSFF: 0,    maxSFF: 0.60, hft0: "SIL 1", hft1: "SIL 2", hft2: "SIL 3" },
  { range: "60% ≤ SFF < 90%",   minSFF: 0.60, maxSFF: 0.90, hft0: "SIL 2", hft1: "SIL 3", hft2: "SIL 4" },
  { range: "90% ≤ SFF < 99%",   minSFF: 0.90, maxSFF: 0.99, hft0: "SIL 3", hft1: "SIL 4", hft2: "SIL 4" },
  { range: "SFF ≥ 99%",          minSFF: 0.99, maxSFF: 1.01, hft0: "SIL 4", hft1: "SIL 4", hft2: "SIL 4" },
];

// IEC 61508-2 Table 4 — Type B subsystems
const TABLE_B: { range: string; minSFF: number; maxSFF: number; hft0: string; hft1: string; hft2: string }[] = [
  { range: "SFF < 60%",          minSFF: 0,    maxSFF: 0.60, hft0: "Not allowed*", hft1: "SIL 1",     hft2: "SIL 2" },
  { range: "60% ≤ SFF < 90%",   minSFF: 0.60, maxSFF: 0.90, hft0: "SIL 1",        hft1: "SIL 2",     hft2: "SIL 3" },
  { range: "90% ≤ SFF < 99%",   minSFF: 0.90, maxSFF: 0.99, hft0: "SIL 2",        hft1: "SIL 3",     hft2: "SIL 4" },
  { range: "SFF ≥ 99%",          minSFF: 0.99, maxSFF: 1.01, hft0: "SIL 3",        hft1: "SIL 4",     hft2: "SIL 4" },
];

// Systematic capability (SC) — IEC 61508-3 Table A.14 / IEC 61511 Cl. 11.9
// SC must be ≥ target SIL for the subsystem
const SC_LEVELS = ["SC 1", "SC 2", "SC 3", "SC 4"];

type SubsystemType = "A" | "B";

const SIL_ORDER: Record<string, number> = {
  "Not allowed*": -1, "SIL 1": 1, "SIL 2": 2, "SIL 3": 3, "SIL 4": 4,
};

function getSilBadgeColor(sil: string) {
  if (sil === "Not allowed*") return "bg-red-900/40 text-red-300 border-red-700/40";
  if (sil === "SIL 1") return "bg-green-900/30 text-green-400 border-green-700/30";
  if (sil === "SIL 2") return "bg-blue-900/30 text-blue-400 border-blue-700/30";
  if (sil === "SIL 3") return "bg-orange-900/30 text-orange-400 border-orange-700/30";
  if (sil === "SIL 4") return "bg-purple-900/30 text-purple-400 border-purple-700/30";
  return "bg-slate-800 text-slate-400";
}

export default function SffHft() {
  const [lambdaSD, setLambdaSD] = useState("1e-8"); // safe detected (failures/hr)
  const [lambdaSU, setLambdaSU] = useState("5e-9"); // safe undetected
  const [lambdaDD, setLambdaDD] = useState("3e-8"); // dangerous detected
  const [lambdaDU, setLambdaDU] = useState("1e-8"); // dangerous undetected
  const [subsysType, setSubsysType] = useState<SubsystemType>("B");
  const [hft, setHft] = useState("1");
  const [targetSil, setTargetSil] = useState("2");
  const [formulaOpen, setFormulaOpen] = useState(false);
  const [subsysDesc, setSubsysDesc] = useState("");

  const p = useMemo(() => {
    const sd = parseFloat(lambdaSD) || 0;
    const su = parseFloat(lambdaSU) || 0;
    const dd = parseFloat(lambdaDD) || 0;
    const du = parseFloat(lambdaDU) || 0;
    const total = sd + su + dd + du;
    if (total <= 0) return null;
    const sff = (sd + su + dd) / total;
    const dc = total > 0 ? (dd / (dd + du)) : 0; // diagnostic coverage of dangerous failures
    const table = subsysType === "A" ? TABLE_A : TABLE_B;
    const row = table.find(r => sff >= r.minSFF && sff < r.maxSFF) ?? table[0];
    const hftCols: Record<number, string> = { 0: row.hft0, 1: row.hft1, 2: row.hft2 };
    const achievableSil = hftCols[Number(hft)] ?? "Unknown";
    const required = Number(targetSil);
    const achieved = SIL_ORDER[achievableSil] ?? 0;
    return { sd, su, dd, du, total, sff, dc, row, achievableSil, required, achieved, meetsTarget: achieved >= required };
  }, [lambdaSD, lambdaSU, lambdaDD, lambdaDU, subsysType, hft, targetSil]);

  useMemo(() => { trackCalcUse("sff-hft"); }, []);

  const sffPct = p ? (p.sff * 100).toFixed(1) : "—";

  return (
    <div className="max-w-5xl mx-auto p-6 space-y-6">
      <div className="border-l-2 border-purple-500 pl-4">
        <h1 className="text-2xl font-bold font-mono tracking-tight uppercase">SFF / HFT Architectural Constraints</h1>
        <p className="text-muted-foreground text-sm mt-1">
          IEC 61508-2 Tables 3 &amp; 4 · Safe Failure Fraction · Hardware Fault Tolerance · Type A &amp; B subsystems
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs font-mono">
        {[
          { label: "Standard",        value: "IEC 61508-2:2010" },
          { label: "Referenced By",   value: "ISA-61511 Cl. 11.4" },
          { label: "Purpose",         value: "Max SIL from hardware architecture" },
        ].map(b => (
          <div key={b.label} className="border border-border/50 rounded p-3 bg-card/50">
            <p className="text-muted-foreground uppercase text-[10px] mb-1">{b.label}</p>
            <p className="font-semibold text-foreground">{b.value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Inputs */}
        <Card className="border-border/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-mono uppercase tracking-widest">Failure Rate Inputs (failures/hr)</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <Label className="text-xs text-muted-foreground">Subsystem Description</Label>
              <Input value={subsysDesc} onChange={e => setSubsysDesc(e.target.value)} placeholder="e.g., SIL-rated pressure transmitter (Endress+Hauser PMC71)" className="bg-background border-border mt-1 text-sm" />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground">Subsystem Type (IEC 61508-2 §7.4.3)</Label>
              <Select value={subsysType} onValueChange={v => setSubsysType(v as SubsystemType)}>
                <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="A">Type A — Simple, well-defined failure modes (relays, solenoid valves, switches)</SelectItem>
                  <SelectItem value="B">Type B — Complex, microprocessor-based (PLCs, smart transmitters, safety controllers)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">λ<sub>SD</sub> — Safe Detected</Label>
                <Input value={lambdaSD} onChange={e => setLambdaSD(e.target.value)} placeholder="1e-8" className="bg-background border-border mt-1 font-mono text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">λ<sub>SU</sub> — Safe Undetected</Label>
                <Input value={lambdaSU} onChange={e => setLambdaSU(e.target.value)} placeholder="5e-9" className="bg-background border-border mt-1 font-mono text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">λ<sub>DD</sub> — Dangerous Detected</Label>
                <Input value={lambdaDD} onChange={e => setLambdaDD(e.target.value)} placeholder="3e-8" className="bg-background border-border mt-1 font-mono text-sm" />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">λ<sub>DU</sub> — Dangerous Undetected</Label>
                <Input value={lambdaDU} onChange={e => setLambdaDU(e.target.value)} placeholder="1e-8" className="bg-background border-border mt-1 font-mono text-sm" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label className="text-xs text-muted-foreground">Hardware Fault Tolerance (HFT)</Label>
                <Select value={hft} onValueChange={setHft}>
                  <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">HFT 0 — No redundancy (1oo1)</SelectItem>
                    <SelectItem value="1">HFT 1 — 1 redundant (1oo2 or 2oo3)</SelectItem>
                    <SelectItem value="2">HFT 2 — 2 redundant (1oo3)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Target SIL</Label>
                <Select value={targetSil} onValueChange={setTargetSil}>
                  <SelectTrigger className="bg-background border-border mt-1"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1">SIL 1</SelectItem>
                    <SelectItem value="2">SIL 2</SelectItem>
                    <SelectItem value="3">SIL 3</SelectItem>
                    <SelectItem value="4">SIL 4</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Results */}
        <div className="space-y-4">
          {p && (
            <>
              <Card className="border-border/50 bg-card/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-mono uppercase tracking-widest">Calculated Metrics</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="text-center border border-border/50 rounded p-3">
                      <p className="text-xs text-muted-foreground uppercase">Safe Failure Fraction</p>
                      <p className="text-3xl font-bold font-mono text-foreground">{sffPct}%</p>
                      <p className="text-xs text-muted-foreground">{p.row.range}</p>
                    </div>
                    <div className="text-center border border-border/50 rounded p-3">
                      <p className="text-xs text-muted-foreground uppercase">Diagnostic Coverage</p>
                      <p className="text-3xl font-bold font-mono text-foreground">{(p.dc * 100).toFixed(1)}%</p>
                      <p className="text-xs text-muted-foreground">of dangerous failures detected</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3 text-xs font-mono">
                    <div className="border border-border/40 rounded p-2">
                      <p className="text-muted-foreground">λ_total</p>
                      <p className="text-foreground">{p.total.toExponential(2)} /hr</p>
                    </div>
                    <div className="border border-border/40 rounded p-2">
                      <p className="text-muted-foreground">λ_DU (undetected dangerous)</p>
                      <p className="text-foreground">{p.du.toExponential(2)} /hr</p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className={`border ${p.meetsTarget ? "border-green-700/60 bg-green-950/20" : "border-red-700/60 bg-red-950/20"}`}>
                <CardContent className="pt-4 space-y-3">
                  <div className="flex items-center gap-3">
                    {p.meetsTarget
                      ? <CheckCircle2 className="h-5 w-5 text-green-400 shrink-0" />
                      : <AlertTriangle className="h-5 w-5 text-red-400 shrink-0" />
                    }
                    <div>
                      <p className={`font-bold ${p.meetsTarget ? "text-green-300" : "text-red-300"}`}>
                        {p.meetsTarget
                          ? `Architecture supports SIL ${targetSil} target`
                          : `Architecture insufficient for SIL ${targetSil} target`
                        }
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Type {subsysType}, HFT {hft}, SFF {sffPct}% → max achievable: {p.achievableSil}
                      </p>
                    </div>
                  </div>
                  {!p.meetsTarget && (
                    <div className="text-xs text-muted-foreground space-y-1">
                      <p className="font-semibold text-foreground">To meet SIL {targetSil}, consider:</p>
                      <ul className="list-disc list-inside space-y-0.5">
                        {Number(hft) < 2 && <li>Increase HFT to {Number(hft) + 1} (add redundancy)</li>}
                        {p.sff < 0.90 && <li>Improve SFF by increasing diagnostic coverage (λ_DD / λ_D ratio)</li>}
                        {subsysType === "B" && <li>Verify Type A classification applicability — Type A has less restrictive constraints</li>}
                        <li>Consider pre-certified SIL-rated devices with vendor-provided SFF data (IEC 61508 certified)</li>
                      </ul>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* IEC 61508-2 Tables */}
              <Card className="border-border/50 bg-card/50">
                <CardHeader className="pb-2">
                  <CardTitle className="text-xs font-mono uppercase tracking-widest">IEC 61508-2 Table {subsysType === "A" ? "3" : "4"} — Type {subsysType} Architectural Constraints</CardTitle>
                </CardHeader>
                <CardContent>
                  <table className="w-full text-xs font-mono">
                    <thead>
                      <tr className="border-b border-border/50">
                        <th className="text-left text-muted-foreground pb-2">SFF Range</th>
                        <th className="text-center text-muted-foreground pb-2">HFT 0</th>
                        <th className="text-center text-muted-foreground pb-2">HFT 1</th>
                        <th className="text-center text-muted-foreground pb-2">HFT 2</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(subsysType === "A" ? TABLE_A : TABLE_B).map((row, i) => (
                        <tr key={i} className={`border-b border-border/30 ${p.row.range === row.range ? "bg-primary/10" : ""}`}>
                          <td className={`py-1.5 ${p.row.range === row.range ? "text-foreground font-bold" : "text-muted-foreground"}`}>{row.range}</td>
                          {[row.hft0, row.hft1, row.hft2].map((val, j) => (
                            <td key={j} className="text-center py-1.5">
                              <Badge className={`text-[10px] ${getSilBadgeColor(val)} ${p.row.range === row.range && j === Number(hft) ? "ring-1 ring-white/30" : ""}`}>{val}</Badge>
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <p className="text-[10px] text-muted-foreground mt-2">*"Not allowed" for SIL 2 and SIL 3 targets with Type B, SFF &lt; 60%. May be used for SIL 1 if special justification provided per Annex C.</p>
                </CardContent>
              </Card>
            </>
          )}
        </div>
      </div>

      <div className="p-3 bg-blue-950/20 border border-blue-700/30 rounded text-xs text-blue-300">
        <Info className="h-3.5 w-3.5 inline mr-1.5" />
        <strong>ISA-61511 Clause 11.4 Note:</strong> For process sector applications, ISA-61511 allows a risk-based approach instead of strict IEC 61508-2 architectural constraints for devices that have been "prior use" qualified (Cl. 11.5.3) or certified by a Notified Body. Architectural constraints still apply for devices claiming SIL certification per IEC 61508.
      </div>

      <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
        <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2 w-full">
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          FORMULA REFERENCE — IEC 61508-2 / ISA-TR84.00.02
        </CollapsibleTrigger>
        <CollapsibleContent>
          <Card className="border-border/50 bg-card/50 mt-2">
            <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-3">
              <div><p className="text-foreground mb-1">Safe Failure Fraction (SFF)</p><p>SFF = (λSD + λSU + λDD) / (λSD + λSU + λDD + λDU) = 1 − λDU/λtotal</p><p>Where: SD=safe detected, SU=safe undetected, DD=dangerous detected, DU=dangerous undetected</p></div>
              <div><p className="text-foreground mb-1">Diagnostic Coverage (DC) of Dangerous Failures</p><p>DC = λDD / (λDD + λDU) — fraction of dangerous failures revealed by diagnostics</p><p>IEC 61511 Cl. 11.4.4: DC is used in PFDavg; typical values — Low DC: 60–90%, Med: 90–99%, High: &gt;99%</p></div>
              <div><p className="text-foreground mb-1">HFT Relationship to Architecture (IEC 61511)</p><p>HFT 0 → 1oo1 (single channel). HFT 1 → 1oo2 or 2oo3 (dual/triple redundancy). HFT 2 → 1oo3 or 2oo4.</p></div>
              <div><p className="text-foreground mb-1">Systematic Capability (SC) — IEC 61508-3</p><p>SC must be ≥ target SIL. SC demonstrates control of systematic failures through design/development rigor, testing, and management of functional safety. Cannot be derived from failure rate data alone.</p></div>
              <div><p className="text-foreground mb-1">Standards Referenced</p><p>IEC 61508-2:2010 §7.4.3 (subsystem classification) · IEC 61508-2:2010 Tables 2/3/4 (architectural constraints) · ISA-61511-1:2016 Cl. 11.4 · ISA-TR84.00.02-2002 Part 4 (SFF/SIL verification)</p></div>
            </CardContent>
          </Card>
        </CollapsibleContent>
      </Collapsible>
      <div className="flex justify-end pt-1">
        <CitationExport
          toolName="SFF / HFT Architectural Constraints Calculator"
          standard="Functional Safety of E/E/PE Safety-related Systems — Part 2: Requirements for E/E/PE Safety-related Systems"
          standardCode="IEC 61508-2:2010 Tables 3&4 / ISA-TR84.00.02"
          calcSummary={p ? `Type ${subsysType}, HFT ${hft}, SFF=${sffPct}%, DC=${(p.dc*100).toFixed(1)}%, max achievable ${p.achievableSil}` : undefined}
        />
      </div>

      <AutoSpecAIPanel
        toolId="sff-hft"
        context={p ? `Subsystem: "${subsysDesc || "unnamed"}". Type ${subsysType}. λSD=${lambdaSD}, λSU=${lambdaSU}, λDD=${lambdaDD}, λDU=${lambdaDU} /hr. SFF=${sffPct}%, DC=${(p.dc*100).toFixed(1)}%. HFT=${hft}. Target SIL ${targetSil}. Achievable: ${p.achievableSil}. Meets target: ${p.meetsTarget}.` : "Waiting for failure rate inputs."}
      />
    </div>
  );
}
