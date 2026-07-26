import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { GearPanel } from "@/components/GearPanel";
import { getCapacitorBanks } from "@/data/gear";

export default function PowerFactor() {
  useEffect(() => { trackCalcUse("power-factor"); }, []);
  const [kw, setKw] = useState<number>(500);
  const [currentPf, setCurrentPf] = useState<number>(0.75);
  const [targetPf, setTargetPf] = useState<number>(0.95);
  const [voltage, setVoltage] = useState<string>("460");
  const [hours, setHours] = useState<number>(4000);
  const [penaltyRate, setPenaltyRate] = useState<number>(1.50);

  const results = useMemo(() => {
    const v = parseFloat(voltage);
    const validCurrentPf = Math.max(0.1, Math.min(1.0, currentPf));
    const validTargetPf = Math.max(0.1, Math.min(1.0, targetPf));

    const currentKva = kw / validCurrentPf;
    const currentKvar = kw * Math.tan(Math.acos(validCurrentPf));
    
    const targetKvar = kw * Math.tan(Math.acos(validTargetPf));
    const requiredKvar = Math.max(0, currentKvar - targetKvar);
    
    const currentLineA = (currentKva * 1000) / (v * 1.732);
    const newKva = kw / validTargetPf;
    const newLineA = (newKva * 1000) / (v * 1.732);
    
    const currentReduction = currentLineA - newLineA;
    const currentReductionPct = currentLineA > 0 ? (currentReduction / currentLineA) * 100 : 0;
    
    const annualPenaltyAvoided = requiredKvar * penaltyRate * 12;
    const estimatedCost = requiredKvar * 30; // $30/kVAR approximate
    const payback = annualPenaltyAvoided > 0 ? estimatedCost / annualPenaltyAvoided : 0;

    let warning = "";
    if (validCurrentPf > 0.97) warning = "Power factor already near unity — correction benefit is minimal. Verify metered value.";
    else if (validTargetPf > 0.99) warning = "Leading PF can cause overvoltage on lightly loaded feeders. Target 0.95-0.98 for most industrial sites.";
    else if (requiredKvar > kw * 0.9) warning = "Large correction required — consider staged capacitor banks with automatic switching.";

    return {
      currentKva, currentKvar, requiredKvar, currentLineA, newLineA, currentReduction, currentReductionPct, annualPenaltyAvoided, payback, warning
    };
  }, [kw, currentPf, targetPf, voltage, hours, penaltyRate]);

  const capBankItems = useMemo(() => getCapacitorBanks(Math.max(results.requiredKvar, 5)), [results.requiredKvar]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight text-foreground uppercase">Power Factor Correction</h1>
        <p className="text-muted-foreground font-mono text-sm mt-2 border-l-2 border-primary pl-3">Size the capacitor bank. Eliminate the utility penalty.</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-mono text-sm text-primary">SYSTEM INPUTS</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Measured Load (kW)</Label>
                <Input type="number" value={kw || ""} onChange={e => setKw(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Current Power Factor (0.0-1.0)</Label>
                <Input type="number" step="0.01" value={currentPf || ""} onChange={e => setCurrentPf(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Target Power Factor (0.0-1.0)</Label>
                <Input type="number" step="0.01" value={targetPf || ""} onChange={e => setTargetPf(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>System Voltage (V)</Label>
                <Select value={voltage} onValueChange={setVoltage}>
                  <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="208">208 V</SelectItem>
                    <SelectItem value="230">230 V</SelectItem>
                    <SelectItem value="460">460 V</SelectItem>
                    <SelectItem value="575">575 V</SelectItem>
                    <SelectItem value="4160">4160 V</SelectItem>
                    <SelectItem value="13800">13800 V</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Utility Penalty Rate ($/kVAR·mo)</Label>
                <Input type="number" step="0.10" value={penaltyRate || ""} onChange={e => setPenaltyRate(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {results.warning && (
            <div className="bg-[#2e2b0f] border-l-4 border-yellow-500 p-4 text-yellow-400 font-mono text-sm">
              <span className="font-bold">WARNING:</span> {results.warning}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-primary/50 shadow-[0_0_15px_rgba(var(--primary),0.1)]">
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-primary">Required Correction</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-5xl font-mono font-bold text-foreground">{results.requiredKvar.toFixed(1)} <span className="text-xl text-muted-foreground font-normal">kVAR</span></div>
                <div className="text-xs text-muted-foreground font-mono mt-3 pt-2 border-t border-border">Size capacitor bank to this rating</div>
              </CardContent>
            </Card>
            
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-muted-foreground">Annual Penalty Avoided</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-4xl font-mono text-foreground">${results.annualPenaltyAvoided.toFixed(0)} <span className="text-xl text-muted-foreground">/yr</span></div>
                <div className="text-xs text-muted-foreground font-mono mt-3 pt-2 border-t border-border">Est. Simple Payback: <span className="text-foreground">{results.payback.toFixed(1)} years</span></div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-muted-foreground">Current State</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 mt-2">
                <div className="flex justify-between font-mono text-sm items-center border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">Apparent Power:</span>
                  <span className="text-foreground">{results.currentKva.toFixed(1)} kVA</span>
                </div>
                <div className="flex justify-between font-mono text-sm items-center border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">Reactive Power:</span>
                  <span className="text-foreground">{results.currentKvar.toFixed(1)} kVAR</span>
                </div>
                <div className="flex justify-between font-mono text-sm items-center">
                  <span className="text-muted-foreground">Line Current:</span>
                  <span className="text-foreground">{results.currentLineA.toFixed(1)} A</span>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-muted-foreground">Corrected State</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3 mt-2">
                <div className="flex justify-between font-mono text-sm items-center border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">New Line Current:</span>
                  <span className="text-green-400 font-bold">{results.newLineA.toFixed(1)} A</span>
                </div>
                <div className="flex justify-between font-mono text-sm items-center border-b border-border/50 pb-2">
                  <span className="text-muted-foreground">Current Saved:</span>
                  <span className="text-foreground">{results.currentReduction.toFixed(1)} A</span>
                </div>
                <div className="flex justify-between font-mono text-sm items-center">
                  <span className="text-muted-foreground">Reduction %:</span>
                  <span className="text-foreground">{results.currentReductionPct.toFixed(1)}%</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <Collapsible className="border border-border rounded-lg bg-card mt-8">
            <CollapsibleTrigger className="flex w-full items-center justify-between p-4 font-mono text-sm hover:bg-accent transition-colors group">
              <span>REFERENCE & FORMULAS</span>
              <span className="text-muted-foreground group-data-[state=open]:rotate-180 transition-transform">▾</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border font-mono text-xs text-muted-foreground space-y-2">
              <p>• IEEE 1409, IEEE 519.</p>
              <p>• Power factor = <span className="text-foreground">kW / kVA</span>.</p>
              <p>• Correction kVAR: <span className="text-foreground">Qc = kW × (tan φ₁ - tan φ₂)</span>.</p>
              <p>• Capacitor bank estimated cost varies. Assumed ~$30/kVAR for general ROI estimation.</p>
            </CollapsibleContent>
          </Collapsible>

          {results.requiredKvar > 0 && (
            <GearPanel
              title="CAPACITOR BANK OPTIONS"
              subtitle={`Banks sized for ${results.requiredKvar.toFixed(0)} kVAR correction — fixed and automatic switching`}
              items={capBankItems}
            />
          )}
        </div>
      </div>
    </div>
  );
}
