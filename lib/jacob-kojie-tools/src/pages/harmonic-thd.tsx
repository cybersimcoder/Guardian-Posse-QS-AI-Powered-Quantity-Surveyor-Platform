import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, CheckCircle2, XCircle, ChevronDown } from "lucide-react";
import { GearPanel } from "@/components/GearPanel";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";
import { LINE_REACTOR_GEAR, HARMONIC_FILTER_GEAR } from "@/data/gear";

// IEEE 519-2022 TDD limits based on Isc/IL ratio
function ieee519Limit(iscIl: number): number {
  if (iscIl < 20) return 5;
  if (iscIl < 50) return 8;
  if (iscIl < 100) return 12;
  if (iscIl < 1000) return 15;
  return 20;
}

// ITHD estimates at 100% load (%, line-to-line)
function baseIthd(pulse: number, reactor: string): number {
  if (pulse === 6) {
    if (reactor === "none") return 80;
    if (reactor === "3pct") return 40;
    if (reactor === "5pct") return 30;
    if (reactor === "afe") return 3;
  }
  if (pulse === 12) return 12;
  if (pulse === 18) return 5;
  if (pulse === 24) return 2.5;
  return 80;
}

// Dominant harmonic orders by pulse number
function dominantHarmonics(pulse: number): string {
  if (pulse === 6) return "5th, 7th, 11th, 13th";
  if (pulse === 12) return "11th, 13th, 23rd, 25th";
  if (pulse === 18) return "17th, 19th, 35th, 37th";
  if (pulse === 24) return "23rd, 25th, 47th, 49th";
  return "5th, 7th";
}

type StatusLevel = "compliant" | "marginal" | "non-compliant";

export default function HarmonicThd() {
  useEffect(() => { trackCalcUse("harmonic-thd"); }, []);
  const [pulse, setPulse] = useState(6);
  const [reactor, setReactor] = useState("none");
  const [loadPct, setLoadPct] = useState(100);
  const [iscIlKey, setIscIlKey] = useState("20-50");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const iscIlOptions = [
    { key: "lt20",     label: "< 20  (small customer, weak grid)",  value: 10 },
    { key: "20-50",    label: "20–50  (medium industrial)",         value: 35 },
    { key: "50-100",   label: "50–100  (large industrial)",         value: 75 },
    { key: "100-1000", label: "100–1000  (utility/substation)",     value: 500 },
    { key: "gt1000",   label: "> 1000  (transmission-level PCC)",   value: 1500 },
  ];

  const calc = useMemo(() => {
    const iscIl = iscIlOptions.find(o => o.key === iscIlKey)?.value ?? 35;
    const tddLimit = ieee519Limit(iscIl);

    // ITHD at full load
    const ithd100 = baseIthd(pulse, reactor);

    // At partial load, ITHD rises (harmonic current stays; fundamental drops)
    const ithdAtLoad = ithd100 * Math.sqrt(100 / Math.max(loadPct, 10));

    // TDD = demand distortion (measured against max demand current)
    // At partial load: TDD ≈ ITHD × (loadPct/100)
    const tdd = ithdAtLoad * (loadPct / 100);

    // VTHD estimate: typically ~0.08 × ITHD for typical source impedances
    const vthd = ithdAtLoad * 0.08;

    // Status
    let status: StatusLevel;
    if (tdd <= tddLimit) status = "compliant";
    else if (tdd <= tddLimit * 1.5) status = "marginal";
    else status = "non-compliant";

    // What does next step look like?
    let recommendation = "";
    if (status === "non-compliant" || status === "marginal") {
      if (pulse === 6 && reactor === "none") recommendation = "Add a 3–5% AC line reactor. Expect ~40–50% THD reduction. For tight limits, step up to 12-pulse or active front end.";
      else if (pulse === 6 && reactor === "3pct") recommendation = "Upgrade to 5% line reactor or 12-pulse transformer to achieve ~12% ITHD.";
      else if (pulse === 6 && reactor === "5pct") recommendation = "Step up to 12-pulse (≈12% ITHD) or active harmonic filter (≤5% ITHD) to meet the limit.";
      else if (pulse === 12) recommendation = "Consider an 18-pulse or active front-end drive for compliance at this ISC/IL ratio.";
      else recommendation = "An Active Harmonic Filter or Active Front End (AFE) will bring TDD below 3%.";
    } else {
      recommendation = "IEEE 519-2022 TDD limit is satisfied. Document Isc/IL ratio and mitigation measures in your specification.";
    }

    return { ithd100, ithdAtLoad, tdd, vthd, tddLimit, status, recommendation, iscIl };
  }, [pulse, reactor, loadPct, iscIlKey]);

  const gearItems = useMemo(() => {
    if (calc.status === "compliant") return [];
    if (pulse === 6 && (reactor === "none" || reactor === "3pct")) return LINE_REACTOR_GEAR;
    return HARMONIC_FILTER_GEAR;
  }, [calc.status, pulse, reactor]);

  const StatusIcon = calc.status === "compliant" ? CheckCircle2
    : calc.status === "marginal" ? AlertTriangle : XCircle;
  const statusColor = calc.status === "compliant" ? "text-green-400 border-green-500/30 bg-green-500/10"
    : calc.status === "marginal" ? "text-yellow-400 border-yellow-500/30 bg-yellow-500/10"
    : "text-red-400 border-red-500/30 bg-red-500/10";
  const statusLabel = calc.status === "compliant" ? "COMPLIANT" : calc.status === "marginal" ? "VERIFY / MARGINAL" : "NON-COMPLIANT";

  const statCell = (label: string, value: string, sub?: string, color?: string) => (
    <div className="p-4 bg-background border border-border rounded-sm">
      <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{label}</div>
      <div className={`text-3xl font-mono font-bold tabular-nums ${color ?? "text-foreground"}`}>{value}</div>
      {sub && <div className="text-xs font-mono text-muted-foreground mt-1">{sub}</div>}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-mono font-bold uppercase">Harmonic Distortion — IEEE 519</h1>
        <p className="text-muted-foreground mt-2 font-mono text-sm border-l-2 border-primary pl-3">
          Estimate VFD drive harmonics · check IEEE 519-2022 TDD compliance · specify mitigation
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inputs */}
        <div className="lg:col-span-4 space-y-4">
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Drive Configuration</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Pulse Number</Label>
                <Select value={pulse.toString()} onValueChange={v => setPulse(Number(v))}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="6">6-Pulse (standard)</SelectItem>
                    <SelectItem value="12">12-Pulse (dual bridge)</SelectItem>
                    <SelectItem value="18">18-Pulse (triple bridge)</SelectItem>
                    <SelectItem value="24">24-Pulse (quad bridge)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {pulse === 6 && (
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">AC Line Reactor / Front End</Label>
                  <Select value={reactor} onValueChange={setReactor}>
                    <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">None</SelectItem>
                      <SelectItem value="3pct">3% AC Line Reactor</SelectItem>
                      <SelectItem value="5pct">5% AC Line Reactor</SelectItem>
                      <SelectItem value="afe">Active Front End (AFE)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">
                  Applied Load — {loadPct}%
                </Label>
                <input
                  type="range" min={25} max={125} step={5}
                  value={loadPct} onChange={e => setLoadPct(Number(e.target.value))}
                  className="w-full accent-primary"
                />
                <div className="flex justify-between text-xs font-mono text-muted-foreground">
                  <span>25%</span><span>100%</span><span>125%</span>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">IEEE 519-2022 PCC</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Short Circuit Ratio I<sub>SC</sub>/I<sub>L</sub></Label>
                <Select value={iscIlKey} onValueChange={setIscIlKey}>
                  <SelectTrigger className="font-mono text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {iscIlOptions.map(o => (
                      <SelectItem key={o.key} value={o.key} className="text-xs font-mono">{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground font-mono">From utility study or transformer impedance. Higher ratio = larger site = relaxed limits.</p>
              </div>
            </CardContent>
          </Card>

          <div className="p-3 bg-card border border-border rounded-sm">
            <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">Dominant Harmonics</p>
            <p className="font-mono text-sm text-foreground">{dominantHarmonics(pulse)}</p>
            <p className="text-[10px] font-mono text-muted-foreground mt-1">Characteristic harmonics: h = kq ± 1, where q = pulse number</p>
          </div>
        </div>

        {/* Results */}
        <div className="lg:col-span-8 space-y-4">
          {/* Status banner */}
          <div className={`flex items-center gap-3 p-4 rounded-sm border ${statusColor}`}>
            <StatusIcon className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-mono font-bold text-sm">{statusLabel}</p>
              <p className="text-xs font-mono opacity-80 mt-0.5">
                TDD {calc.tdd.toFixed(1)}% vs IEEE 519-2022 limit {calc.tddLimit}% (ISC/IL ≈ {calc.iscIl})
              </p>
            </div>
          </div>

          {/* Stat grid */}
          <div className="grid grid-cols-2 gap-3">
            {statCell("ITHD at Load",   `${calc.ithdAtLoad.toFixed(1)}%`, `At ${loadPct}% load`)}
            {statCell("TDD",            `${calc.tdd.toFixed(1)}%`,        "vs max demand current")}
            {statCell("VTHD (est.)",    `${calc.vthd.toFixed(2)}%`,       "Voltage harmonic distortion")}
            {statCell("IEEE 519 Limit", `${calc.tddLimit}%`,              `TDD limit for ISC/IL ≈ ${calc.iscIl}`)}
          </div>

          {/* Recommendation */}
          <Card className="border-border">
            <CardHeader className="pb-2">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Mitigation Guidance</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="font-mono text-sm text-foreground leading-relaxed">{calc.recommendation}</p>
              <div className="mt-4 grid grid-cols-2 gap-2 text-xs font-mono">
                <div className="p-2 bg-background border border-border rounded-sm">
                  <p className="text-muted-foreground">6-pulse baseline</p>
                  <p className="text-foreground font-bold">~80% ITHD</p>
                </div>
                <div className="p-2 bg-background border border-border rounded-sm">
                  <p className="text-muted-foreground">3% reactor</p>
                  <p className="text-foreground font-bold">~40% ITHD</p>
                </div>
                <div className="p-2 bg-background border border-border rounded-sm">
                  <p className="text-muted-foreground">5% reactor</p>
                  <p className="text-foreground font-bold">~30% ITHD</p>
                </div>
                <div className="p-2 bg-background border border-border rounded-sm">
                  <p className="text-muted-foreground">12-pulse</p>
                  <p className="text-foreground font-bold">~12% ITHD</p>
                </div>
                <div className="p-2 bg-background border border-border rounded-sm">
                  <p className="text-muted-foreground">18-pulse</p>
                  <p className="text-foreground font-bold">~5% ITHD</p>
                </div>
                <div className="p-2 bg-background border border-border rounded-sm">
                  <p className="text-muted-foreground">AFE / filter</p>
                  <p className="text-foreground font-bold">~2–3% ITHD</p>
                </div>
              </div>
            </CardContent>
          </Card>

          <AutoSpecAIPanel
            calculator="harmonic-thd"
            inputs={{ pulse_number: pulse, line_reactor: reactor, load_percent: loadPct, isc_il_ratio_band: iscIlKey }}
            outputs={{ ithd_at_full_load_pct: calc.ithd100, ithd_at_load_pct: calc.ithdAtLoad, tdd_pct: calc.tdd, vthd_pct: calc.vthd, ieee519_tdd_limit_pct: calc.tddLimit, ieee519_status: calc.status, iscIl_approx: calc.iscIl }}
          />

          {/* Formulas */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-2 bg-card border border-border rounded-sm text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
              <span>SHOW FORMULAS & STANDARD BASIS</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-1 p-4 bg-card border border-border rounded-sm space-y-3 text-xs font-mono">
              <p className="text-primary">// IEEE 519-2022 — Recommended Practice for Harmonic Control</p>
              <p>ITHD = √(Σ I²ₕ) / I₁ × 100%</p>
              <p>TDD = √(Σ I²ₕ) / I_L(max) × 100%  [I_L(max) = max demand load current]</p>
              <p className="text-muted-foreground">At partial load: ITHD ≈ ITHD₁₀₀ × √(100/load%)</p>
              <p className="text-muted-foreground">TDD ≈ ITHD × (load% / 100)  [for single-drive approximation]</p>
              <p className="text-muted-foreground">Characteristic harmonics: h = kq ± 1, k = 1,2,3...  q = pulse number</p>
              <p className="text-primary">// IEEE 519-2022 Table 2 — TDD limits at PCC</p>
              <table className="w-full text-[10px] border-collapse">
                <thead>
                  <tr className="text-muted-foreground">
                    <th className="text-left border border-border px-2 py-1">ISC/IL</th>
                    <th className="text-left border border-border px-2 py-1">TDD limit (%)</th>
                  </tr>
                </thead>
                <tbody>
                  {[["<20","5"],["20–50","8"],["50–100","12"],["100–1000","15"],[">1000","20"]].map(([r,l]) => (
                    <tr key={r}>
                      <td className="border border-border px-2 py-1">{r}</td>
                      <td className="border border-border px-2 py-1">{l}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-muted-foreground">// ITHD estimates are engineering approximations per IEEE 519 Annex A and EASA data.</p>
              <p className="text-muted-foreground">// Actual values require a power quality analyser measurement at the drive terminals.</p>
            </CollapsibleContent>
          </Collapsible>

          {gearItems.length > 0 && (
            <GearPanel
              title="MITIGATION GEAR"
              subtitle={
                pulse === 6 && (reactor === "none" || reactor === "3pct")
                  ? "Line reactors to reduce 6-pulse drive harmonics"
                  : "Active harmonic filters and passive broadband filters for compliance"
              }
              items={gearItems}
            />
          )}
        </div>
      </div>
    </div>
  );
}
