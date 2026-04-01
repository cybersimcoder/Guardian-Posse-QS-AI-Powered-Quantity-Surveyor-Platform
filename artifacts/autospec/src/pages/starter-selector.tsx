import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { GearPanel } from "@/components/GearPanel";
import { getVfds, getSoftStarters } from "@/data/gear";

export default function SoftStarterSelector() {
  useEffect(() => { trackCalcUse("starter-selector"); }, []);
  const [hp, setHp] = useState<number>(50);
  const [appType, setAppType] = useState<string>("Centrifugal Pump/Fan");
  const [startsPerHour, setStartsPerHour] = useState<number>(4);
  const [variableSpeed, setVariableSpeed] = useState<boolean>(false);
  const [energySavings, setEnergySavings] = useState<boolean>(true);
  const [startingTorque, setStartingTorque] = useState<string>("Normal");
  const [customFla, setCustomFla] = useState<string>("");

  const results = useMemo(() => {
    const fla = customFla ? parseFloat(customFla) : hp * 1.25;
    const motorKw = hp * 0.746;
    
    const iStart = fla * 3.5;
    const iAtl = fla * 6.5;
    const currentReduction = (1 - (3.5 / 6.5)) * 100;
    
    const kwhSavings = hp > 0 ? (fla * 460 * 1.732 * 0.85 * (1 - Math.pow(0.75, 3)) * 4000 / 1000) : 0;
    const moneySavings = kwhSavings * 0.12;
    
    const vfdCost = hp * 120;
    const payback = moneySavings > 0 ? vfdCost / moneySavings : 0;

    let recommend = "";
    let reason = "";
    let type = "yellow";

    const isCentrifugal = appType === "Centrifugal Pump/Fan";

    if (variableSpeed) {
      recommend = "VFD";
      reason = "Variable speed required";
      type = "green";
    } else if (isCentrifugal && energySavings) {
      recommend = "VFD";
      reason = "Significant energy savings on centrifugal load";
      type = "green";
    } else if (startsPerHour > 6) {
      recommend = "VFD";
      reason = "Frequent starting (>6/hr) will overheat soft starter";
      type = "green";
    } else if (startingTorque === "High") {
      recommend = "VFD";
      reason = "High starting torque required (soft starter reduces torque)";
      type = "green";
    } else if (!variableSpeed && startsPerHour <= 6 && (!isCentrifugal || !energySavings) && (startingTorque === "Low" || startingTorque === "Normal")) {
      recommend = "Soft Starter";
      reason = "Cost-effective starting current reduction for standard duty";
      type = "blue";
    } else {
      recommend = "EITHER WORKS";
      reason = "Evaluate upfront cost vs. future energy savings";
      type = "yellow";
    }

    return {
      fla, iStart, iAtl, currentReduction, kwhSavings, moneySavings, vfdCost, payback, recommend, reason, type, isCentrifugal
    };
  }, [hp, appType, startsPerHour, variableSpeed, energySavings, startingTorque, customFla]);

  const gearItems = useMemo(() => {
    if (results.recommend === "VFD") return getVfds(hp, 460);
    if (results.recommend === "Soft Starter") return getSoftStarters(hp);
    return [...getVfds(hp, 460), ...getSoftStarters(hp)];
  }, [hp, results.recommend]);

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight text-foreground uppercase">Soft-Starter vs. VFD</h1>
        <p className="text-muted-foreground font-mono text-sm mt-2 border-l-2 border-primary pl-3">Which product fits: soft starter or full drive?</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-mono text-sm text-primary">APPLICATION INPUTS</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Motor HP</Label>
                <Input type="number" value={hp || ""} onChange={e => setHp(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Motor FLA (Optional)</Label>
                <Input type="number" value={customFla} onChange={e => setCustomFla(e.target.value)} placeholder={(hp * 1.25).toFixed(1)} className="font-mono" />
                <p className="text-[10px] font-mono text-muted-foreground">Blank = auto-calculate at 460V</p>
              </div>
              <div className="space-y-2">
                <Label>Application Type</Label>
                <Select value={appType} onValueChange={setAppType}>
                  <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Centrifugal Pump/Fan">Centrifugal Pump/Fan</SelectItem>
                    <SelectItem value="Conveyor/Compressor">Conveyor/Compressor</SelectItem>
                    <SelectItem value="Extruder/Mixer">Extruder/Mixer</SelectItem>
                    <SelectItem value="Crane/Hoist">Crane/Hoist</SelectItem>
                    <SelectItem value="Frequent Start/Stop">Frequent Start/Stop</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Starts per Hour</Label>
                <Input type="number" value={startsPerHour || ""} onChange={e => setStartsPerHour(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Starting Torque Requirement</Label>
                <Select value={startingTorque} onValueChange={setStartingTorque}>
                  <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Low">Low (&lt;50% FLT)</SelectItem>
                    <SelectItem value="Normal">Normal (50-100% FLT)</SelectItem>
                    <SelectItem value="High">High (&gt;100% FLT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between border border-border p-3 rounded">
                <Label className="cursor-pointer text-sm">Variable Speed Required?</Label>
                <Switch checked={variableSpeed} onCheckedChange={setVariableSpeed} />
              </div>
              <div className="flex items-center justify-between border border-border p-3 rounded">
                <Label className="cursor-pointer text-sm">Energy Savings Priority?</Label>
                <Switch checked={energySavings} onCheckedChange={setEnergySavings} />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <div className={`p-6 rounded-lg border-2 font-mono flex items-start gap-4 transition-colors
            ${results.type === 'green' ? 'bg-[#0f2e1a] border-green-500 text-green-400' : 
              results.type === 'blue' ? 'bg-[#0f1b2e] border-blue-500 text-blue-400' : 
              'bg-[#2e2b0f] border-yellow-500 text-yellow-400'}`}>
            <div className="flex-1">
              <h2 className="text-xl font-bold mb-2">RECOMMEND: {results.recommend}</h2>
              <p className="opacity-90">{results.reason}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-muted-foreground">Soft-Starter Current</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-4xl font-mono text-foreground">{results.iStart.toFixed(1)} <span className="text-xl text-muted-foreground">A</span></div>
                <div className="text-xs text-muted-foreground font-mono mt-2 pt-2 border-t border-border">vs {results.iAtl.toFixed(1)}A ATL ({results.currentReduction.toFixed(1)}% drop)</div>
              </CardContent>
            </Card>

            {results.isCentrifugal && results.energySavings && (
              <Card className="border-primary/50 shadow-[0_0_15px_rgba(var(--primary),0.1)]">
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-sm text-primary">Est. VFD Energy Savings</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-4xl font-mono text-foreground">${results.moneySavings.toFixed(0)} <span className="text-xl text-muted-foreground">/yr</span></div>
                  <div className="text-xs text-muted-foreground font-mono mt-2 pt-2 border-t border-border">{results.kwhSavings.toFixed(0)} kWh/yr @ $0.12/kWh<br/>(4000hrs @ 75% speed)</div>
                </CardContent>
              </Card>
            )}

            {results.isCentrifugal && results.energySavings && results.payback > 0 && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="font-mono text-sm text-muted-foreground">VFD Simple Payback</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="text-4xl font-mono text-foreground">{results.payback.toFixed(1)} <span className="text-xl text-muted-foreground">yrs</span></div>
                  <div className="text-xs text-muted-foreground font-mono mt-2 pt-2 border-t border-border">Est VFD Cost: ${results.vfdCost.toFixed(0)}</div>
                </CardContent>
              </Card>
            )}
          </div>
          
          <Collapsible className="border border-border rounded-lg bg-card mt-8">
            <CollapsibleTrigger className="flex w-full items-center justify-between p-4 font-mono text-sm hover:bg-accent transition-colors group">
              <span>REFERENCE & FORMULAS</span>
              <span className="text-muted-foreground group-data-[state=open]:rotate-180 transition-transform">▾</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border font-mono text-xs text-muted-foreground space-y-2">
              <p>• NEMA ICS 2, NEMA MG-1, IEC 60947-4-2.</p>
              <p>• Soft starter limits current to typically 3.5x FLA, delivering ~29% Locked Rotor Torque: <span className="text-foreground">T = (V_applied / V_rated)²</span>.</p>
              <p>• VFD energy savings based on Affinity Laws (Cube Law) for centrifugal loads: <span className="text-foreground">P ∝ N³</span>. At 75% speed, power drops to ~42%.</p>
            </CollapsibleContent>
          </Collapsible>

          <GearPanel
            title="GEAR RECOMMENDATIONS"
            subtitle={
              results.recommend === "Soft Starter"
                ? `Soft starters for ${hp} HP — sorted budget to premium`
                : results.recommend === "VFD"
                ? `VFDs for ${hp} HP at 460 V — sorted budget to premium`
                : `VFDs and soft starters for ${hp} HP — evaluate cost vs. energy savings`
            }
            items={gearItems}
          />
        </div>
      </div>
    </div>
  );
}
