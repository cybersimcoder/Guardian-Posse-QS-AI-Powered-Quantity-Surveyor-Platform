import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { CitationExport } from "@/components/citation-export";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { CheckCircle2, AlertTriangle, ChevronDown, Info } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

interface TuningResult {
  method: string;
  Kc: number;
  Ti: number | null;
  Td: number | null;
  note: string;
}

function znOpenLoop(Kp: number, theta: number, tau: number): TuningResult[] {
  const R = theta / tau;
  return [
    {
      method: "Ziegler-Nichols (OL)",
      Kc:  1.2 / (Kp * R),
      Ti:  2.0 * theta,
      Td:  0.5 * theta,
      note: "Aggressive — 25 % overshoot typical. Good starting point; tune down Kc for quarter-decay response.",
    },
    {
      method: "Cohen-Coon",
      Kc:  (1 / Kp) * ((4/3 + R/4) / R),
      Ti:  theta * ((32 + 6*R) / (13 + 8*R)),
      Td:  theta * (4 / (11 + 2*R)),
      note: "Better for large θ/τ ratios. Provides faster set-point tracking than Z-N with less oscillation.",
    },
    {
      method: "IMC (λ = 2θ)",
      Kc:  (tau + theta / 2) / (Kp * (2 * theta + theta / 2)),
      Ti:  tau + theta / 2,
      Td:  (tau * theta) / (2 * tau + theta),
      note: "Robust and detuned. λ = 2θ gives good disturbance rejection with minimal overshoot — preferred for integrating processes.",
    },
    {
      method: "SIMC (Skogestad)",
      Kc:  (1 / Kp) * (tau / (theta + Math.min(theta, tau / 8))),
      Ti:  Math.min(tau, 4 * (theta + Math.min(theta, tau / 8))),
      Td:  theta > 0 ? theta / 2 : null as unknown as number,
      note: "Simple Internal Model Control — excellent balance between performance and robustness. Widely used in process industry.",
    },
  ];
}

function piOnly(Kp: number, theta: number, tau: number): TuningResult[] {
  const R = theta / tau;
  return [
    {
      method: "Ziegler-Nichols PI",
      Kc:  0.9 / (Kp * R),
      Ti:  3.33 * theta,
      Td:  null,
      note: "PI-only tuning from Z-N. Eliminates derivative kick on noisy signals.",
    },
    {
      method: "IMC PI (λ = 2θ)",
      Kc:  (tau) / (Kp * (2 * theta + theta)),
      Ti:  tau,
      Td:  null,
      note: "Robust PI with λ = 2θ. Preferred when derivative amplifies measurement noise.",
    },
  ];
}

function stabilityComment(Kp: number, theta: number, tau: number, Kc: number): string {
  const Ku = Math.PI / (2 * Kp * Math.sin((Math.PI / 2) * theta / tau));
  const Pu = 4 * theta;
  const Gm_dB = 20 * Math.log10(Ku / Kc);
  if (Gm_dB > 12) return `Gain margin ≈ ${Gm_dB.toFixed(1)} dB — robust, conservative tuning`;
  if (Gm_dB > 6) return `Gain margin ≈ ${Gm_dB.toFixed(1)} dB — acceptable; monitor oscillation on first live run`;
  return `Gain margin ≈ ${Gm_dB.toFixed(1)} dB — tight. Reduce Kc by 20–30 % for margin. Ku ≈ ${Ku.toFixed(2)}, Pu ≈ ${Pu.toFixed(1)} s`;
}

export default function PidTuning() {
  useEffect(() => { trackCalcUse("pid-tuning"); }, []);

  const [Kp, setKp] = useState(1.5);
  const [theta, setTheta] = useState(8);
  const [tau, setTau] = useState(60);
  const [mode, setMode] = useState<"pid" | "pi">("pid");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const valid = Kp > 0 && theta > 0 && tau > 0 && theta < tau * 5;

  const results = useMemo<TuningResult[]>(() => {
    if (!valid) return [];
    return mode === "pid" ? znOpenLoop(Kp, theta, tau) : piOnly(Kp, theta, tau);
  }, [Kp, theta, tau, mode, valid]);

  const stability = useMemo(() => {
    if (!valid || results.length === 0) return "";
    const znKc = results[0].Kc;
    try { return stabilityComment(Kp, theta, tau, znKc); } catch { return ""; }
  }, [Kp, theta, tau, results, valid]);

  const tauOverTheta = tau / Math.max(theta, 0.001);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-mono font-bold uppercase">PID Loop Tuning</h1>
        <p className="text-muted-foreground font-mono text-sm mt-1 border-l-2 border-primary pl-3">
          Process reaction curve method · Ziegler-Nichols · Cohen-Coon · IMC · SIMC
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">

        {/* ── Inputs ── */}
        <div className="lg:col-span-4 space-y-5">
          <Card>
            <CardHeader><CardTitle className="font-mono text-sm uppercase tracking-wider">Process Model (FOPDT)</CardTitle></CardHeader>
            <CardContent className="space-y-4">
              <p className="text-xs font-mono text-muted-foreground leading-relaxed">
                Run a step test: apply a step change to the output, record the process variable response. Fit to first-order-plus-dead-time model.
              </p>

              <div className="space-y-1">
                <Label className="font-mono text-xs">Process Gain  Kp = ΔPV / ΔCO  (EU/EU)</Label>
                <Input
                  type="number" min={0.01} step={0.1}
                  value={Kp}
                  onChange={e => setKp(parseFloat(e.target.value) || 0)}
                  className="font-mono"
                />
                <p className="text-[10px] text-muted-foreground font-mono">e.g. 0.8 °C/% output, or 2.1 GPM/% valve</p>
              </div>

              <div className="space-y-1">
                <Label className="font-mono text-xs">Dead Time  θ  (seconds)</Label>
                <Input
                  type="number" min={0.1} step={0.5}
                  value={theta}
                  onChange={e => setTheta(parseFloat(e.target.value) || 0)}
                  className="font-mono"
                />
                <p className="text-[10px] text-muted-foreground font-mono">Time from step change to first measurable PV response</p>
              </div>

              <div className="space-y-1">
                <Label className="font-mono text-xs">Time Constant  τ  (seconds)</Label>
                <Input
                  type="number" min={0.1} step={1}
                  value={tau}
                  onChange={e => setTau(parseFloat(e.target.value) || 0)}
                  className="font-mono"
                />
                <p className="text-[10px] text-muted-foreground font-mono">Time for PV to reach 63.2 % of its final value after θ</p>
              </div>

              <div className="space-y-1">
                <Label className="font-mono text-xs">Controller Type</Label>
                <Select value={mode} onValueChange={v => setMode(v as "pid" | "pi")}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pid" className="font-mono">PID (all three rules)</SelectItem>
                    <SelectItem value="pi"  className="font-mono">PI only (noise-sensitive loops)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Ratio indicator */}
              <div className="rounded-lg border border-border p-3 space-y-1">
                <p className="text-[10px] font-mono uppercase text-muted-foreground">τ / θ Ratio</p>
                <p className={`font-mono text-lg font-bold ${tauOverTheta >= 5 ? "text-primary" : tauOverTheta >= 2 ? "text-yellow-400" : "text-red-400"}`}>
                  {tauOverTheta.toFixed(1)}
                </p>
                <p className="text-[10px] font-mono text-muted-foreground">
                  {tauOverTheta >= 5 ? "Well-behaved — all tuning rules reliable" :
                   tauOverTheta >= 2 ? "Moderate lag — Z-N may over-tune; prefer SIMC or IMC" :
                   "Dominant dead time — consider Smith Predictor or reduce loop sample rate"}
                </p>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* ── Results ── */}
        <div className="lg:col-span-8 space-y-5">
          {!valid && (
            <Card className="border-yellow-500/40 bg-yellow-500/5">
              <CardContent className="pt-5">
                <div className="flex items-center gap-2 text-yellow-400 font-mono text-sm">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Enter valid Kp, θ, and τ values (θ &lt; 5τ for FOPDT model).
                </div>
              </CardContent>
            </Card>
          )}

          {valid && (
            <>
              {stability && (
                <div className="flex items-start gap-2 text-xs font-mono text-muted-foreground border border-border/50 rounded-lg p-3">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-primary" />
                  {stability}
                </div>
              )}

              <div className="space-y-3">
                {results.map((r) => (
                  <Card key={r.method} className="border-border bg-card">
                    <CardHeader className="pb-2">
                      <CardTitle className="font-mono text-base text-primary">{r.method}</CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <div className="grid grid-cols-3 gap-3">
                        <div className="rounded-lg bg-primary/5 border border-primary/15 p-3 text-center">
                          <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Gain  Kc</p>
                          <p className="font-mono text-lg font-bold text-foreground">{r.Kc.toFixed(3)}</p>
                          <p className="text-[9px] font-mono text-muted-foreground">EU / EU</p>
                        </div>
                        <div className="rounded-lg bg-primary/5 border border-primary/15 p-3 text-center">
                          <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Reset  Ti</p>
                          <p className="font-mono text-lg font-bold text-foreground">
                            {r.Ti !== null ? r.Ti.toFixed(1) : "—"}
                          </p>
                          <p className="text-[9px] font-mono text-muted-foreground">seconds</p>
                        </div>
                        <div className="rounded-lg bg-primary/5 border border-primary/15 p-3 text-center">
                          <p className="text-[10px] font-mono text-muted-foreground uppercase mb-1">Rate  Td</p>
                          <p className="font-mono text-lg font-bold text-foreground">
                            {r.Td !== null ? r.Td.toFixed(1) : "—"}
                          </p>
                          <p className="text-[9px] font-mono text-muted-foreground">seconds</p>
                        </div>
                      </div>
                      <p className="text-xs font-mono text-muted-foreground leading-relaxed border-l-2 border-primary/30 pl-2">{r.note}</p>
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* DCS/PLC conversion note */}
              <Card className="border-border">
                <CardContent className="pt-5">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">DCS / PLC Parameter Translation</p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
                    <div>
                      <p className="text-primary mb-1">ISA Standard</p>
                      <p>Gain = Kc</p>
                      <p>Reset = Ti (s/repeat)</p>
                      <p>Rate = Td (s)</p>
                    </div>
                    <div>
                      <p className="text-primary mb-1">Repeats/Minute (Foxboro)</p>
                      <p>Gain = Kc</p>
                      <p>Reset = 60 / Ti</p>
                      <p>Rate = Td (min) = Td / 60</p>
                    </div>
                    <div>
                      <p className="text-primary mb-1">Proportional Band (%)</p>
                      <p>PB = 100 / Kc</p>
                      <p>Reset = Ti (s)</p>
                      <p>Rate = Td (s)</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </>
          )}

          {/* ── Formula Reference ── */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground transition-colors py-2">
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
              FORMULA REFERENCE — FOPDT &amp; TUNING RULES
            </CollapsibleTrigger>
            <CollapsibleContent>
              <Card className="border-border/50 bg-card/50 mt-2">
                <CardContent className="pt-5 text-xs font-mono text-muted-foreground space-y-4">
                  <div>
                    <p className="text-foreground mb-1">FOPDT Model</p>
                    <p>G(s) = Kp · e^(−θs) / (τs + 1)</p>
                    <p className="mt-1">Kp = process gain (ΔPV / ΔCO), θ = dead time, τ = time constant</p>
                  </div>
                  <div>
                    <p className="text-foreground mb-1">Ziegler-Nichols (Open-Loop, PID)</p>
                    <p>Kc = 1.2 / (Kp · R) where R = θ/τ</p>
                    <p>Ti = 2θ · 1/Ki = Ti  |  Td = 0.5θ</p>
                  </div>
                  <div>
                    <p className="text-foreground mb-1">Cohen-Coon (PID)</p>
                    <p>Kc = (1/Kp) · [(4/3 + R/4) / R]</p>
                    <p>Ti = θ · [(32 + 6R)/(13 + 8R)]  |  Td = θ · [4/(11 + 2R)]</p>
                  </div>
                  <div>
                    <p className="text-foreground mb-1">IMC (λ = 2θ)</p>
                    <p>Kc = (τ + θ/2) / (Kp · (λ + θ/2))  |  λ = 2θ</p>
                    <p>Ti = τ + θ/2  |  Td = τθ / (2τ + θ)</p>
                  </div>
                  <div>
                    <p className="text-foreground mb-1">Standards</p>
                    <p>ISA-5.1 · ISA-88 · ISA-106 · IEEE 1012 (V&amp;V)</p>
                  </div>
                </CardContent>
              </Card>
            </CollapsibleContent>
          </Collapsible>
          <div className="flex justify-end pt-1">
            <CitationExport
              toolName="PID Loop Tuning Calculator"
              standard="Instrumentation, Systems, and Automation — PID Tuning Methodologies"
              standardCode="ISA-5.1 / Ziegler-Nichols / IMC / SIMC"
              calcSummary={valid && results.length > 0 ? `FOPDT Kp=${Kp}, θ=${theta}s, τ=${tau}s; ${results[0].method}: Kc=${results[0].Kc.toFixed(3)}` : undefined}
            />
          </div>
        </div>
      </div>

      <AutoSpecAIPanel
        toolId="pid-tuning"
        context={valid ? `FOPDT: Kp=${Kp}, θ=${theta}s, τ=${tau}s. Mode: ${mode.toUpperCase()}. τ/θ=${tauOverTheta.toFixed(1)}. Top result: ${results[0]?.method} → Kc=${results[0]?.Kc.toFixed(3)}, Ti=${results[0]?.Ti?.toFixed(1)}s, Td=${results[0]?.Td?.toFixed(1)}s.` : "Waiting for process model inputs."}
      />
    </div>
  );
}
