import { useState, useMemo, useEffect } from "react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { AlertTriangle, ChevronDown, Info, RotateCcw } from "lucide-react";

export default function MotorLoad() {
  useEffect(() => { trackCalcUse("motor-load"); }, []);
  // Conveyor state
  const [beltSpeed, setBeltSpeed] = useState(100);
  const [loadWeight, setLoadWeight] = useState(2000);
  const [angle, setAngle] = useState(0);
  const [friction, setFriction] = useState(0.05);
  const [efficiency, setEfficiency] = useState(90);
  const [pulleyRadius, setPulleyRadius] = useState(6);

  // Pump state
  const [n1, setN1] = useState(1800);
  const [n2, setN2] = useState(1440);
  const [q1, setQ1] = useState(500);
  const [h1, setH1] = useState(100);
  const [p1, setP1] = useState(25);

  // Linear state
  const [force, setForce] = useState(500);
  const [velocity, setVelocity] = useState(120);
  const [lead, setLead] = useState(0.5);
  const [linEff, setLinEff] = useState(90);
  const [mass, setMass] = useState(200);

  const conveyorCalc = useMemo(() => {
    const angleRad = angle * (Math.PI / 180);
    const f = loadWeight * (friction * Math.cos(angleRad) + Math.sin(angleRad));
    const hp = (f * beltSpeed) / (33000 * (efficiency / 100));
    const torque = (f * pulleyRadius) / 12;
    return { f, hp, torque };
  }, [beltSpeed, loadWeight, angle, friction, efficiency, pulleyRadius]);

  const pumpCalc = useMemo(() => {
    const ratio = n2 / n1;
    const q2 = q1 * ratio;
    const h2 = h1 * Math.pow(ratio, 2);
    const p2 = p1 * Math.pow(ratio, 3);
    return { q2, h2, p2, ratio };
  }, [n1, n2, q1, h1, p1]);

  const linearCalc = useMemo(() => {
    const effDec = linEff / 100;
    const torque = (force * lead) / (2 * Math.PI * effDec);
    const speed = velocity / lead;
    const hp = (torque * speed) / (63025 * effDec);
    const jLoad = (mass / 386.4) * Math.pow(lead / (2 * Math.PI), 2);
    return { torque, speed, hp, jLoad };
  }, [force, velocity, lead, linEff, mass]);

  function handleReset() {
    setBeltSpeed(100); setLoadWeight(2000); setAngle(0); setFriction(0.05); setEfficiency(90); setPulleyRadius(6);
    setN1(1800); setN2(1440); setQ1(500); setH1(100); setP1(25);
    setForce(500); setVelocity(120); setLead(0.5); setLinEff(90); setMass(200);
  }

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-mono font-bold uppercase">Motor & Load Calc</h1>
        <button onClick={handleReset} className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground hover:text-foreground border border-border/50 rounded-lg px-2.5 py-1.5 hover:bg-card transition-colors">
          <RotateCcw className="w-3 h-3" /> Reset
        </button>
      </div>

      <Tabs defaultValue="conveyor" className="w-full">
        <TabsList className="grid w-full grid-cols-3 bg-muted h-auto p-1 font-mono">
          <TabsTrigger value="conveyor" className="py-2 data-[state=active]:bg-card data-[state=active]:text-primary">CONVEYOR</TabsTrigger>
          <TabsTrigger value="pump" className="py-2 data-[state=active]:bg-card data-[state=active]:text-primary">FAN/PUMP (AFFINITY)</TabsTrigger>
          <TabsTrigger value="linear" className="py-2 data-[state=active]:bg-card data-[state=active]:text-primary">BALL SCREW</TabsTrigger>
        </TabsList>

        <TabsContent value="conveyor" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-6">
              <Card className="border-border">
                <CardHeader className="pb-4">
                  <CardTitle className="font-mono text-lg">Conveyor Params</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Belt Speed (ft/min)</Label>
                    <Input type="number" value={beltSpeed} onChange={e => setBeltSpeed(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Load Weight (lbs)</Label>
                    <Input type="number" value={loadWeight} onChange={e => setLoadWeight(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Incline Angle (°)</Label>
                    <Input type="number" value={angle} onChange={e => setAngle(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Friction Coeff (µ)</Label>
                    <Input type="number" step="0.01" value={friction} onChange={e => setFriction(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Drive Eff (%)</Label>
                    <Input type="number" value={efficiency} onChange={e => setEfficiency(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Pulley Radius (in)</Label>
                    <Input type="number" value={pulleyRadius} onChange={e => setPulleyRadius(Number(e.target.value))} className="font-mono" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-8 space-y-6">
              {angle > 45 && (
                <Alert className="bg-warning/10 border-warning/50 text-warning-foreground">
                  <AlertTriangle className="h-4 w-4 text-warning" />
                  <AlertTitle className="font-mono font-bold text-warning">Steep Conveyor</AlertTitle>
                  <AlertDescription className="font-mono text-xs text-warning/80">Verify belt tracking and braking requirements for inclines &gt; 45°.</AlertDescription>
                </Alert>
              )}
              {conveyorCalc.hp > 100 && (
                <Alert className="bg-primary/10 border-primary/50 text-primary">
                  <AlertTriangle className="h-4 w-4 text-primary" />
                  <AlertTitle className="font-mono font-bold">Large Conveyor</AlertTitle>
                  <AlertDescription className="font-mono text-xs text-primary/80">Consider multi-drive system or verified soft-start to prevent belt stretch.</AlertDescription>
                </Alert>
              )}

              <div className="grid grid-cols-2 gap-4">
                <Card className="border-primary/50 bg-primary/5">
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-primary uppercase mb-1">Required Power</div>
                    <div className="text-4xl font-mono text-primary font-bold">{conveyorCalc.hp.toFixed(2)}<span className="text-xl text-primary/70 ml-1">HP</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border/50 pt-2">
                      HP = F × v / (33000 × η)
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Tangential Force</div>
                    <div className="text-3xl font-mono font-bold">{conveyorCalc.f.toFixed(1)}<span className="text-xl text-muted-foreground ml-1">lbs</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      F = W(µ cos θ + sin θ)
                    </div>
                  </CardContent>
                </Card>
                <Card className="col-span-2">
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Torque at Drive Pulley</div>
                    <div className="text-3xl font-mono font-bold">{conveyorCalc.torque.toFixed(1)}<span className="text-xl text-muted-foreground ml-1">ft-lbf</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      T = (F × r) / 12
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="pump" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-6">
              <Card className="border-border">
                <CardHeader className="pb-4">
                  <CardTitle className="font-mono text-lg">Current State</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Current Speed (N1 RPM)</Label>
                    <Input type="number" value={n1} onChange={e => setN1(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">New Speed (N2 RPM)</Label>
                    <Input type="number" value={n2} onChange={e => setN2(Number(e.target.value))} className="font-mono border-primary" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Current Flow (Q1)</Label>
                    <Input type="number" value={q1} onChange={e => setQ1(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Current Head/Press (H1)</Label>
                    <Input type="number" value={h1} onChange={e => setH1(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Current Power (P1 HP)</Label>
                    <Input type="number" value={p1} onChange={e => setP1(Number(e.target.value))} className="font-mono" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <Alert className="bg-muted border-border">
                <Info className="h-4 w-4 text-primary" />
                <AlertTitle className="font-mono font-bold text-foreground">Key Insight</AlertTitle>
                <AlertDescription className="font-mono text-xs text-muted-foreground mt-1">
                  Power scales with the <strong>cube</strong> of speed. Reducing speed to 80% cuts power to 51.2% — the reason VFDs pay for themselves on pumps and fans.
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-2 gap-4">
                <Card className="border-primary/50 bg-primary/5 col-span-2">
                  <CardContent className="pt-6 flex justify-between items-center">
                    <div>
                      <div className="text-xs font-mono text-primary uppercase mb-1">New Power (P2)</div>
                      <div className="text-4xl font-mono text-primary font-bold">{pumpCalc.p2.toFixed(2)}<span className="text-xl text-primary/70 ml-1">HP</span></div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-mono text-primary/70 uppercase mb-1">Change</div>
                      <div className="text-2xl font-mono text-primary font-bold">{((Math.pow(pumpCalc.ratio, 3) - 1) * 100).toFixed(1)}%</div>
                    </div>
                  </CardContent>
                  <div className="px-6 pb-6 text-[10px] font-mono text-primary/70 border-t border-primary/20 pt-2 mt-4 mx-6">
                    P2 = P1 × (N2/N1)³
                  </div>
                </Card>
                
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">New Flow (Q2)</div>
                    <div className="text-3xl font-mono font-bold">{pumpCalc.q2.toFixed(1)}</div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      Q2 = Q1 × (N2/N1)
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">New Head (H2)</div>
                    <div className="text-3xl font-mono font-bold">{pumpCalc.h2.toFixed(1)}</div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      H2 = H1 × (N2/N1)²
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="linear" className="mt-6 space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 space-y-6">
              <Card className="border-border">
                <CardHeader className="pb-4">
                  <CardTitle className="font-mono text-lg">Linear Params</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Linear Force (lbs)</Label>
                    <Input type="number" value={force} onChange={e => setForce(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Velocity (in/min)</Label>
                    <Input type="number" value={velocity} onChange={e => setVelocity(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Lead (in/rev)</Label>
                    <Input type="number" step="0.1" value={lead} onChange={e => setLead(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Efficiency (%)</Label>
                    <Input type="number" value={linEff} onChange={e => setLinEff(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Load Mass (lbs)</Label>
                    <Input type="number" value={mass} onChange={e => setMass(Number(e.target.value))} className="font-mono" />
                  </div>
                </CardContent>
              </Card>
            </div>

            <div className="lg:col-span-8 space-y-6">
              <Alert className="bg-muted border-border">
                <Info className="h-4 w-4 text-foreground" />
                <AlertTitle className="font-mono font-bold text-foreground">Reflected Inertia Insight</AlertTitle>
                <AlertDescription className="font-mono text-xs text-muted-foreground mt-1">
                  Reflected inertia is what the motor "feels" from the linear load. Use in servo sizing to compute total inertia ratio.
                </AlertDescription>
              </Alert>

              <div className="grid grid-cols-2 gap-4">
                <Card className="border-primary/50 bg-primary/5">
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-primary uppercase mb-1">Required Torque</div>
                    <div className="text-4xl font-mono text-primary font-bold">{linearCalc.torque.toFixed(2)}<span className="text-xl text-primary/70 ml-1">in-lbf</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border/50 pt-2">
                      T = (F × L) / (2π × η)
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Reflected Inertia</div>
                    <div className="text-3xl font-mono font-bold">{linearCalc.jLoad.toFixed(4)}<span className="text-base text-muted-foreground ml-1">lb·in·s²</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      J_load = (W/386.4) × (L/2π)²
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Motor Speed</div>
                    <div className="text-3xl font-mono font-bold">{linearCalc.speed.toFixed(1)}<span className="text-xl text-muted-foreground ml-1">RPM</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      N = v / L
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardContent className="pt-6">
                    <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Required Power</div>
                    <div className="text-3xl font-mono font-bold">{linearCalc.hp.toFixed(3)}<span className="text-xl text-muted-foreground ml-1">HP</span></div>
                    <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                      P = (T × N) / (63025 × η)
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        </TabsContent>
      </Tabs>

      <AutoSpecAIPanel
        calculator="motor-load"
        inputs={{ conveyor_beltSpeed_fpm: beltSpeed, conveyor_loadWeight_lb: loadWeight, conveyor_angle_deg: angle, conveyor_friction: friction, conveyor_driveEfficiency_pct: efficiency, conveyor_pulleyRadius_in: pulleyRadius, pump_speedFrom_rpm: n1, pump_speedTo_rpm: n2, pump_flowFrom_gpm: q1, pump_headFrom_ft: h1, pump_powerFrom_hp: p1 }}
        outputs={{ conveyor_force_lb: conveyorCalc.f, conveyor_power_hp: conveyorCalc.hp, conveyor_torque_lbft: conveyorCalc.torque, pump_flowTo_gpm: pumpCalc.q2, pump_headTo_ft: pumpCalc.h2, pump_powerTo_hp: pumpCalc.p2, pump_speedRatio: pumpCalc.ratio }}
      />
    </div>
  );
}
