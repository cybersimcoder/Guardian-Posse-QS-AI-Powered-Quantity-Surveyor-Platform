import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export default function RobotJoint() {
  useEffect(() => { trackCalcUse("robot-joint"); }, []);
  const [config, setConfig] = useState<string>("1-DOF Gravity");
  const [linkL, setLinkL] = useState<number>(24);
  const [linkM, setLinkM] = useState<number>(10);
  const [payloadM, setPayloadM] = useState<number>(5);
  const [maxVel, setMaxVel] = useState<number>(90);
  const [accTime, setAccTime] = useState<number>(0.5);
  const [safetyFactor, setSafetyFactor] = useState<number>(1.5);
  
  const [tableR, setTableR] = useState<number>(12);
  const [tableM, setTableM] = useState<number>(50);
  const [maxRpm, setMaxRpm] = useState<number>(60);

  const results = useMemo(() => {
    let tGravity = 0;
    let tDynamic = 0;
    let tPeak = 0;
    let inertia = 0;
    let warnings: string[] = [];

    if (config === "1-DOF Gravity") {
      const g = 386.4; // in/s^2
      
      // Gravity torque (ft-lbf): link center of mass is L/2, payload at L
      tGravity = ((linkM / 2) + payloadM) * (linkL / 12);
      
      // Inertia (lb-in-s^2)
      inertia = (linkM / g) * Math.pow(linkL, 2) / 3 + (payloadM / g) * Math.pow(linkL, 2);
      
      // Angular acc
      const omega = maxVel * (Math.PI / 180); // rad/s
      const alpha = omega / accTime; // rad/s^2
      
      tDynamic = (inertia * alpha) / 12; // ft-lbf
      tPeak = (tGravity + tDynamic) * safetyFactor;
      
      if (tDynamic > tGravity * 2) {
        warnings.push("Dynamic torque dominates — reduce angular acceleration or increase acceleration time.");
      }
    } else {
      // Rotary Table
      const g = 386.4;
      const jPayload = (payloadM / g) * Math.pow(tableR, 2);
      const jTable = (tableM / g) * Math.pow(tableR, 2) / 2;
      inertia = jPayload + jTable;
      
      const omega = maxRpm * (2 * Math.PI / 60); // rad/s
      const alpha = omega / accTime; // rad/s^2
      
      tDynamic = (inertia * alpha) / 12; // ft-lbf
      tGravity = 0;
      tPeak = tDynamic * safetyFactor;
    }

    if (safetyFactor < 1.25) {
      warnings.push("Safety factor below 1.25 — not recommended for any robot application.");
    }

    return {
      tGravity, tDynamic, tPeak, inertia, warnings
    };
  }, [config, linkL, linkM, payloadM, maxVel, accTime, safetyFactor, tableR, tableM, maxRpm]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight text-foreground uppercase">Robot Joint Torque</h1>
        <p className="text-muted-foreground font-mono text-sm mt-2 border-l-2 border-primary pl-3">Gravity plus acceleration: what does that joint actually need?</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-mono text-sm text-primary">JOINT CONFIGURATION</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Kinematic Setup</Label>
                <Select value={config} onValueChange={setConfig}>
                  <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="1-DOF Gravity">1-DOF Gravity Load (Arm)</SelectItem>
                    <SelectItem value="Rotary Table">Rotary Table (Horizontal)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {config === "1-DOF Gravity" && (
                <>
                  <div className="space-y-2">
                    <Label>Link Length L (inches)</Label>
                    <Input type="number" value={linkL || ""} onChange={e => setLinkL(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label>Link Mass (lbs)</Label>
                    <Input type="number" value={linkM || ""} onChange={e => setLinkM(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label>Payload Mass (lbs)</Label>
                    <Input type="number" value={payloadM || ""} onChange={e => setPayloadM(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label>Max Angular Velocity (deg/s)</Label>
                    <Input type="number" value={maxVel || ""} onChange={e => setMaxVel(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                </>
              )}

              {config === "Rotary Table" && (
                <>
                  <div className="space-y-2">
                    <Label>Table Plate Mass (lbs)</Label>
                    <Input type="number" value={tableM || ""} onChange={e => setTableM(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label>Table / Payload Radius (inches)</Label>
                    <Input type="number" value={tableR || ""} onChange={e => setTableR(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label>Payload Mass (lbs)</Label>
                    <Input type="number" value={payloadM || ""} onChange={e => setPayloadM(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label>Maximum Speed (RPM)</Label>
                    <Input type="number" value={maxRpm || ""} onChange={e => setMaxRpm(parseFloat(e.target.value) || 0)} className="font-mono" />
                  </div>
                </>
              )}

              <div className="space-y-2">
                <Label>Acceleration Time (s)</Label>
                <Input type="number" step="0.1" value={accTime || ""} onChange={e => setAccTime(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Safety Factor</Label>
                <Input type="number" step="0.1" value={safetyFactor || ""} onChange={e => setSafetyFactor(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8 space-y-6">
          {results.warnings.length > 0 && (
            <div className="bg-[#2e2b0f] border-l-4 border-yellow-500 p-4 text-yellow-400 font-mono text-sm space-y-2">
              {results.warnings.map((w, i) => (
                <div key={i}><span className="font-bold">WARNING:</span> {w}</div>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-primary/50 md:col-span-2 shadow-[0_0_15px_rgba(var(--primary),0.1)]">
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-primary">Required Peak Torque</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-5xl font-mono font-bold text-foreground">{results.tPeak.toFixed(2)} <span className="text-xl text-muted-foreground font-normal">ft-lbf</span></div>
                <div className="text-xs text-muted-foreground font-mono mt-3 pt-2 border-t border-border">Size servo peak rating to this value (includes {safetyFactor}x safety factor)</div>
              </CardContent>
            </Card>
            
            {config === "1-DOF Gravity" && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-sm text-muted-foreground">Gravity Torque</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-3xl font-mono text-foreground">{results.tGravity.toFixed(2)} <span className="text-base text-muted-foreground">ft-lbf</span></div>
                  <div className="text-xs text-muted-foreground font-mono mt-2">Continuous sustained load</div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-muted-foreground">Dynamic Torque</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-mono text-foreground">{results.tDynamic.toFixed(2)} <span className="text-base text-muted-foreground">ft-lbf</span></div>
                <div className="text-xs text-muted-foreground font-mono mt-2">Acceleration component</div>
              </CardContent>
            </Card>

            <Card className={config === "Rotary Table" ? "md:col-span-2" : ""}>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-muted-foreground">Moment of Inertia at Joint</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-mono text-foreground">{results.inertia.toFixed(4)} <span className="text-base text-muted-foreground">lb·in·s²</span></div>
                <div className="text-xs text-muted-foreground font-mono mt-2">Cross-check with Inertia/Servo calculator</div>
              </CardContent>
            </Card>
          </div>

          <Collapsible className="border border-border rounded-lg bg-card mt-8">
            <CollapsibleTrigger className="flex w-full items-center justify-between p-4 font-mono text-sm hover:bg-accent transition-colors group">
              <span>REFERENCE & FORMULAS</span>
              <span className="text-muted-foreground group-data-[state=open]:rotate-180 transition-transform">▾</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border font-mono text-xs text-muted-foreground space-y-2">
              <p>• Siciliano et al. "Robotics: Modelling, Planning and Control."</p>
              <p>• Robot joint sizing: <span className="text-foreground">T_total = T_gravity + T_friction + T_dynamic</span>.</p>
              <p>• Gravity Torque (ft-lbf) = <span className="text-foreground">(m_link/2 + m_payload) × (L/12)</span>.</p>
              <p>• Inertia J (lb·in·s²) calculated using g = 386.4 in/s².</p>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
