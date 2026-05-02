import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, ChevronDown } from "lucide-react";
import { GearPanel } from "@/components/GearPanel";
import { getBrakingResistors } from "@/data/gear";

export default function BrakingResistor() {
  useEffect(() => { trackCalcUse("braking-resistor"); }, []);
  const [pDrive, setPDrive] = useState(10);
  const [vLine, setVLine] = useState(460);
  const [rMinDS, setRMinDS] = useState(0);
  const [jTotal, setJTotal] = useState(0.5);
  const [n, setN] = useState(1800);
  const [tDecel, setTDecel] = useState(2);
  const [dutyCycle, setDutyCycle] = useState(10);

  const calc = useMemo(() => {
    const keJoules = jTotal * Math.pow(n, 2) * 0.000619;
    const pBrakeAvg = keJoules / tDecel;
    const pResistor = pBrakeAvg * (dutyCycle / 100);
    const pResistorPeak = pBrakeAvg * 2;

    const pDriveWatts = pDrive * 746;
    
    let vDcBus = 650;
    if (vLine === 230) vDcBus = 325;
    if (vLine === 575) vDcBus = 810;

    const rMinEst = Math.pow(vDcBus, 2) / pDriveWatts;
    const rRec = Math.max(rMinDS > 0 ? rMinDS : 0, rMinEst);

    return { keJoules, pBrakeAvg, pResistor, pResistorPeak, rMinEst, rRec, vDcBus, pDriveWatts };
  }, [pDrive, vLine, rMinDS, jTotal, n, tDecel, dutyCycle]);

  const gear = useMemo(() => getBrakingResistors(pDrive), [pDrive]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-mono font-bold uppercase">DBR Sizer</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          <Card className="border-border">
            <CardHeader className="pb-4">
              <CardTitle className="font-mono text-lg">System Params</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Drive Power (HP)</Label>
                <Input type="number" value={pDrive} onChange={e => setPDrive(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Line Voltage (V)</Label>
                <Select value={vLine.toString()} onValueChange={v => setVLine(Number(v))}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="230">230 V</SelectItem>
                    <SelectItem value="460">460 V</SelectItem>
                    <SelectItem value="575">575 V</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Load Inertia J (lb·in·s²)</Label>
                <Input type="number" step="0.01" value={jTotal} onChange={e => setJTotal(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Initial Speed N (RPM)</Label>
                <Input type="number" value={n} onChange={e => setN(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-primary uppercase">Decel Time (s)</Label>
                <Input type="number" step="0.1" value={tDecel} onChange={e => setTDecel(Number(e.target.value))} className="font-mono border-primary/50" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Braking Duty Cycle (%)</Label>
                <Input type="number" value={dutyCycle} onChange={e => setDutyCycle(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-2 pt-4 border-t border-border">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Drive Min Ohms (Datasheet)</Label>
                <Input type="number" value={rMinDS} onChange={e => setRMinDS(Number(e.target.value))} placeholder="Optional" className="font-mono" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {calc.pBrakeAvg > calc.pDriveWatts * 1.5 && (
            <Alert className="bg-destructive/10 border-destructive/50 text-destructive-foreground">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <AlertTitle className="font-mono font-bold text-destructive">Power Exceeds Drive Rating</AlertTitle>
              <AlertDescription className="font-mono text-xs text-destructive/80">Braking power ({calc.pBrakeAvg.toFixed(0)}W) exceeds 150% of drive rating ({calc.pDriveWatts.toFixed(0)}W). Verify chopper transistor rating and consider dedicated braking unit.</AlertDescription>
            </Alert>
          )}
          {dutyCycle > 30 && (
            <Alert className="bg-warning/10 border-warning/50 text-warning-foreground">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <AlertTitle className="font-mono font-bold text-warning">High Duty Cycle</AlertTitle>
              <AlertDescription className="font-mono text-xs text-warning/80">Use forced-air cooled resistors. Convection-cooled resistors derate to ~25% at this duty cycle.</AlertDescription>
            </Alert>
          )}
          {rMinDS > 0 && calc.rRec < rMinDS && (
            <Alert className="bg-destructive/10 border-destructive/50 text-destructive-foreground">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <AlertTitle className="font-mono font-bold text-destructive">Resistance Too Low</AlertTitle>
              <AlertDescription className="font-mono text-xs text-destructive/80">Resistance below drive minimum! Will cause overcurrent trip. Increase resistance.</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Card className="border-primary/50 bg-primary/5">
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-primary uppercase mb-1">Recommended Resistance</div>
                <div className="text-4xl font-mono text-primary font-bold">{calc.rRec.toFixed(1)}<span className="text-xl text-primary/70 ml-1">Ω</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border/50 pt-2">
                  R_rec = max(R_min_ds, V_dc² / P_drive)
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Peak Resistor Wattage</div>
                <div className="text-3xl font-mono font-bold">{calc.pResistorPeak.toFixed(0)}<span className="text-xl text-muted-foreground ml-1">W</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  P_peak = P_avg × 2
                </div>
              </CardContent>
            </Card>
            
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Continuous Resistor Wattage</div>
                <div className="text-3xl font-mono font-bold">{calc.pResistor.toFixed(0)}<span className="text-xl text-muted-foreground ml-1">W</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  P_cont = P_avg × (Duty / 100)
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Avg Braking Power</div>
                <div className="text-3xl font-mono font-bold">{calc.pBrakeAvg.toFixed(0)}<span className="text-xl text-muted-foreground ml-1">W</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  P_avg = KE / t_decel
                </div>
              </CardContent>
            </Card>
            <Card className="col-span-2 md:col-span-1">
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Stored Kinetic Energy</div>
                <div className="text-3xl font-mono font-bold">{calc.keJoules.toFixed(0)}<span className="text-xl text-muted-foreground ml-1">J</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  KE = J × N² × 0.000619  (π²/1800, J in lb·in·s²)
                </div>
              </CardContent>
            </Card>
            <Card className="col-span-2 md:col-span-1">
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Nominal DC Bus</div>
                <div className="text-3xl font-mono font-bold">{calc.vDcBus.toFixed(0)}<span className="text-xl text-muted-foreground ml-1">V</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  V_dc ≈ V_line × 1.414
                </div>
              </CardContent>
            </Card>
          </div>

          <Collapsible className="border border-border bg-card mt-8">
            <CollapsibleTrigger className="flex items-center justify-between w-full p-4 font-mono text-sm hover:bg-muted/50 transition-colors">
              <span>REFERENCE NOTE: PEAK RATING</span>
              <ChevronDown className="h-4 w-4" />
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border text-xs font-mono text-muted-foreground space-y-2 bg-muted/20">
              <p>Resistor wattage must be sized to PEAK power during braking, not average.</p>
              <p>The peak overload rating of many industrial wirewound resistors is 10× continuous for 5 seconds — verify with manufacturer before derating.</p>
            </CollapsibleContent>
          </Collapsible>

          <GearPanel
            title="Dynamic Braking Resistor Options"
            subtitle={`Resistors sized for ${pDrive} HP drive · R ≥ ${calc.rRec.toFixed(1)} Ω · Peak ${(calc.pResistorPeak / 1000).toFixed(1)} kW · Continuous ${(calc.pResistor / 1000).toFixed(2)} kW`}
            items={gear}
            emptyMessage="No pre-built DBR products match this HP range. Specify resistance and peak/continuous kW directly to a resistor manufacturer."
          />
        </div>
      </div>
    </div>
  );
}
