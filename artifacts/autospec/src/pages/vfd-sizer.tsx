import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, ChevronDown, RotateCcw } from "lucide-react";
import { GearPanel } from "@/components/GearPanel";
import { getVfds } from "@/data/gear";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

export default function VfdSizer() {
  useEffect(() => { trackCalcUse("vfd-sizer"); }, []);
  const [hp, setHp] = useState(10);
  const [loadType, setLoadType] = useState("CT");
  const [duty, setDuty] = useState("Standard");
  const [altitude, setAltitude] = useState(3300);
  const [tempF, setTempF] = useState(104);
  const [voltage, setVoltage] = useState(460);

  const calc = useMemo(() => {
    // 1. FLA
    const fla460 = hp * 1.25;
    const fla = fla460 * (460 / voltage);

    // 2. Altitude Derating
    let altDerate = 1.0;
    if (altitude > 3300 && altitude <= 6600) altDerate = 0.97;
    else if (altitude > 6600 && altitude <= 9900) altDerate = 0.94;
    else if (altitude > 9900) altDerate = 0.91;

    // 3. Temp Derating
    let tempDerate = 1.0;
    if (tempF > 104 && tempF <= 122) tempDerate = 0.90;
    else if (tempF > 122) tempDerate = 0.80;

    // 4. Combined
    const combinedDerate = altDerate * tempDerate;

    // 5. Drive Current
    const driveCurrent = fla / combinedDerate;

    // 6. Drive kVA
    const driveKva = (driveCurrent * voltage * 1.732) / 1000;

    return { fla, altDerate, tempDerate, combinedDerate, driveCurrent, driveKva };
  }, [hp, altitude, tempF, voltage]);

  const gearItems = useMemo(() => getVfds(hp, voltage), [hp, voltage]);

  function handleReset() {
    setHp(10); setLoadType("CT"); setDuty("Standard");
    setAltitude(3300); setTempF(104); setVoltage(460);
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-mono font-bold uppercase">VFD / Drive Sizer</h1>
        <button onClick={handleReset} className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground border border-border/50 rounded-lg px-2.5 py-1.5 hover:bg-card transition-colors">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          <Card className="border-border">
            <CardHeader className="pb-4">
              <CardTitle className="font-mono text-lg">Input Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Motor Power (HP)</Label>
                <Input type="number" value={hp} onChange={e => setHp(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Line Voltage (V)</Label>
                <Select value={voltage.toString()} onValueChange={v => setVoltage(Number(v))}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="208">208 V</SelectItem>
                    <SelectItem value="230">230 V</SelectItem>
                    <SelectItem value="460">460 V</SelectItem>
                    <SelectItem value="575">575 V</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Load Type</Label>
                <Select value={loadType} onValueChange={setLoadType}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CT">Constant Torque (CT)</SelectItem>
                    <SelectItem value="VT">Variable Torque (VT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Overload Duty</Label>
                <Select value={duty} onValueChange={setDuty}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Standard">Standard (110% / 60s)</SelectItem>
                    <SelectItem value="Heavy">Heavy (150% / 60s)</SelectItem>
                    <SelectItem value="VeryHeavy">Very Heavy (175% / 60s)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Altitude (ft)</Label>
                <Input type="number" value={altitude} onChange={e => setAltitude(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Ambient Temp (°F)</Label>
                <Input type="number" value={tempF} onChange={e => setTempF(Number(e.target.value))} className="font-mono" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {calc.combinedDerate < 0.91 && (
            <Alert variant="destructive" className="bg-destructive/10 border-destructive/50 text-destructive-foreground">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              <AlertTitle className="font-mono font-bold">Severe Derating</AlertTitle>
              <AlertDescription className="font-mono text-xs">Consult OEM for high-altitude/high-temp rated drive. Standard drives may fail thermally.</AlertDescription>
            </Alert>
          )}
          {hp > 200 && loadType === "VT" && (
            <Alert className="bg-warning/10 border-warning/50 text-warning-foreground">
              <AlertTriangle className="h-4 w-4 text-warning" />
              <AlertTitle className="font-mono font-bold text-warning">Large VT Load</AlertTitle>
              <AlertDescription className="font-mono text-xs text-warning/80">Verify drive has correct VT overload curve configured, not CT curve.</AlertDescription>
            </Alert>
          )}
          {duty !== "Standard" && (
            <Alert className="bg-primary/10 border-primary/50 text-primary">
              <AlertTriangle className="h-4 w-4 text-primary" />
              <AlertTitle className="font-mono font-bold">Duty Cycle Mismatch</AlertTitle>
              <AlertDescription className="font-mono text-xs text-primary/80">Confirm drive overload class matches overload duty — standard drives are CT 110%/60s only.</AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Card className="border-primary/50 bg-primary/5">
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-primary uppercase mb-1">Required Drive Current</div>
                <div className="text-4xl font-mono text-primary font-bold">{calc.driveCurrent.toFixed(1)}<span className="text-xl text-primary/70 ml-1">A</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border/50 pt-2">
                  I_drive = FLA / (k_alt * k_temp)
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Motor FLA</div>
                <div className="text-3xl font-mono font-bold">{calc.fla.toFixed(1)}<span className="text-xl text-muted-foreground ml-1">A</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  FLA ≈ HP * 1.25 * (460/V)
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Required kVA</div>
                <div className="text-3xl font-mono font-bold">{calc.driveKva.toFixed(1)}<span className="text-xl text-muted-foreground ml-1">kVA</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  kVA = I_drive * V * √3 / 1000
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Combined Derating</div>
                <div className="text-3xl font-mono font-bold">{calc.combinedDerate.toFixed(3)}<span className="text-xl text-muted-foreground ml-1"></span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2 flex justify-between">
                  <span>k_alt: {calc.altDerate.toFixed(2)}</span>
                  <span>k_temp: {calc.tempDerate.toFixed(2)}</span>
                </div>
              </CardContent>
            </Card>
          </div>

          <AutoSpecAIPanel
            calculator="vfd-sizer"
            inputs={{ hp, loadType, duty, altitude_ft: altitude, ambient_tempF: tempF, voltage_V: voltage }}
            outputs={{ fla_A: calc.fla, altitudeDerate: calc.altDerate, tempDerate: calc.tempDerate, combinedDerate: calc.combinedDerate, requiredDriveCurrent_A: calc.driveCurrent, requiredDrive_kVA: calc.driveKva }}
          />

          <Collapsible className="border border-border bg-card">
            <CollapsibleTrigger className="flex items-center justify-between w-full p-4 font-mono text-sm hover:bg-muted/50 transition-colors">
              <span>REFERENCE FORMULAS & STANDARDS</span>
              <ChevronDown className="h-4 w-4" />
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border text-xs font-mono text-muted-foreground space-y-2 bg-muted/20">
              <p>• IEEE 519: Recommended Practice and Requirements for Harmonic Control in Electric Power Systems</p>
              <p>• NEMA MG-1: Motors and Generators standard ratings</p>
              <p>• Derating curves typical for NEMA 1 enclosures. Always consult specific manufacturer technical manuals for absolute derating limits.</p>
            </CollapsibleContent>
          </Collapsible>

          <GearPanel
            title="GEAR RECOMMENDATIONS"
            subtitle={`VFDs rated for ${hp} HP at ${voltage} V — sorted budget to premium`}
            items={gearItems}
            emptyMessage="No VFDs in the database match this HP / voltage combination. Consult drive manufacturer for custom ratings."
          />
        </div>
      </div>
    </div>
  );
}
