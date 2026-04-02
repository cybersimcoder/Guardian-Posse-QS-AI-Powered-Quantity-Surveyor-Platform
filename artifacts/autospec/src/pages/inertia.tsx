import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import AutoSpecAIPanel from "@/components/AutoSpecAIPanel";

export default function Inertia() {
  useEffect(() => { trackCalcUse("inertia"); }, []);
  const [geo, setGeo] = useState("solid");
  const [mass, setMass] = useState(100);
  const [r, setR] = useState(5);
  const [rInner, setRInner] = useState(3);
  const [w, setW] = useState(10);
  const [d, setD] = useState(10);
  const [lead, setLead] = useState(0.5);

  const [jMotor, setJMotor] = useState(0.01);
  const [gearRatio, setGearRatio] = useState(1);

  const calc = useMemo(() => {
    let jLoad = 0;
    const mSlug = mass / 386.4;

    switch (geo) {
      case "solid":
      case "disk":
        jLoad = 0.5 * mSlug * Math.pow(r, 2);
        break;
      case "hollow":
        jLoad = 0.5 * mSlug * (Math.pow(r, 2) + Math.pow(rInner, 2));
        break;
      case "rect":
        jLoad = mSlug * (Math.pow(w, 2) + Math.pow(d, 2)) / 12;
        break;
      case "linear":
        jLoad = mSlug * Math.pow(lead / (2 * Math.PI), 2);
        break;
    }

    const jReflected = jLoad / Math.pow(gearRatio, 2);
    const jTotal = jReflected + jMotor;
    const ratio = jReflected / jMotor;

    return { jLoad, jReflected, jTotal, ratio };
  }, [geo, mass, r, rInner, w, d, lead, jMotor, gearRatio]);

  const ratioStatus = useMemo(() => {
    if (calc.ratio <= 1) return { color: "text-green-500", bg: "bg-green-500/10", border: "border-green-500/50", text: "Excellent — ideal servo match" };
    if (calc.ratio <= 3) return { color: "text-green-400", bg: "bg-green-400/10", border: "border-green-400/50", text: "Good — standard servo selection" };
    if (calc.ratio <= 5) return { color: "text-warning", bg: "bg-warning/10", border: "border-warning/50", text: "Caution — servo may have difficulty with dynamic response. Consider gearbox." };
    if (calc.ratio <= 10) return { color: "text-orange-500", bg: "bg-orange-500/10", border: "border-orange-500/50", text: "Poor match — significant tuning difficulty expected. Gearbox recommended." };
    return { color: "text-destructive", bg: "bg-destructive/10", border: "border-destructive/50", text: "Unacceptable — servo will be unable to track properly. Must add gearbox or resize." };
  }, [calc.ratio]);

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-3xl font-mono font-bold uppercase">Moment of Inertia</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 space-y-6">
          <Card className="border-border">
            <CardHeader className="pb-4">
              <CardTitle className="font-mono text-lg">Load Geometry</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Shape</Label>
                <Select value={geo} onValueChange={setGeo}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="solid">Solid Cylinder</SelectItem>
                    <SelectItem value="hollow">Hollow Cylinder (Tube)</SelectItem>
                    <SelectItem value="disk">Disk (Thin)</SelectItem>
                    <SelectItem value="rect">Rectangular Mass</SelectItem>
                    <SelectItem value="linear">Linear Mass (Lead Screw)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Mass (lbs)</Label>
                <Input type="number" value={mass} onChange={e => setMass(Number(e.target.value))} className="font-mono" />
              </div>

              {(geo === "solid" || geo === "disk" || geo === "hollow") && (
                <div className="space-y-2">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">Outer Radius (in)</Label>
                  <Input type="number" value={r} onChange={e => setR(Number(e.target.value))} className="font-mono" />
                </div>
              )}

              {geo === "hollow" && (
                <div className="space-y-2">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">Inner Radius (in)</Label>
                  <Input type="number" value={rInner} onChange={e => setRInner(Number(e.target.value))} className="font-mono" />
                </div>
              )}

              {geo === "rect" && (
                <>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Width W (in)</Label>
                    <Input type="number" value={w} onChange={e => setW(Number(e.target.value))} className="font-mono" />
                  </div>
                  <div className="space-y-2">
                    <Label className="font-mono text-xs text-muted-foreground uppercase">Depth D (in)</Label>
                    <Input type="number" value={d} onChange={e => setD(Number(e.target.value))} className="font-mono" />
                  </div>
                </>
              )}

              {geo === "linear" && (
                <div className="space-y-2">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">Lead (in/rev)</Label>
                  <Input type="number" value={lead} onChange={e => setLead(Number(e.target.value))} className="font-mono" />
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="border-primary/30">
            <CardHeader className="pb-4 bg-primary/5">
              <CardTitle className="font-mono text-lg text-primary">Servo Sizing</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 pt-4">
              <div className="space-y-2">
                <Label className="font-mono text-xs text-primary/80 uppercase">Motor Rotor Inertia (lb·in·s²)</Label>
                <Input type="number" step="0.001" value={jMotor} onChange={e => setJMotor(Number(e.target.value))} className="font-mono border-primary/50 focus-visible:ring-primary" />
              </div>
              <div className="space-y-2">
                <Label className="font-mono text-xs text-primary/80 uppercase">Gear Ratio (N:1)</Label>
                <Input type="number" value={gearRatio} onChange={e => setGearRatio(Number(e.target.value))} className="font-mono border-primary/50 focus-visible:ring-primary" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-8 space-y-6">
          <Card className={`border ${ratioStatus.border} ${ratioStatus.bg}`}>
            <CardContent className="p-6">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className={`text-xs font-mono uppercase mb-1 ${ratioStatus.color}`}>Inertia Ratio</div>
                  <div className={`text-5xl font-mono font-bold tracking-tight ${ratioStatus.color}`}>{calc.ratio.toFixed(2)}<span className="text-2xl opacity-70 ml-2">:1</span></div>
                </div>
                <div className={`text-sm font-mono border-l-2 pl-4 py-2 ${ratioStatus.border} ${ratioStatus.color} max-w-sm`}>
                  {ratioStatus.text}
                </div>
              </div>
            </CardContent>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Load Inertia (J_load)</div>
                <div className="text-3xl font-mono font-bold">{calc.jLoad.toFixed(4)}<span className="text-sm text-muted-foreground ml-1">lb·in·s²</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  Geometric inertia before gearing
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Reflected Inertia</div>
                <div className="text-3xl font-mono font-bold">{calc.jReflected.toFixed(4)}<span className="text-sm text-muted-foreground ml-1">lb·in·s²</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  J_reflected = J_load / G²
                </div>
              </CardContent>
            </Card>
            <Card className="col-span-2">
              <CardContent className="pt-6">
                <div className="text-xs font-mono text-muted-foreground uppercase mb-1">Total System Inertia</div>
                <div className="text-3xl font-mono font-bold">{calc.jTotal.toFixed(4)}<span className="text-sm text-muted-foreground ml-1">lb·in·s²</span></div>
                <div className="text-[10px] font-mono text-muted-foreground mt-4 border-t border-border pt-2">
                  J_total = J_motor + J_reflected
                </div>
              </CardContent>
            </Card>
          </div>

          <AutoSpecAIPanel
            calculator="inertia"
            inputs={{ geometry: geo, mass_lb: mass, outerRadius_in: r, innerRadius_in: rInner, width_in: w, depth_in: d, leadScrew_inPerRev: lead, motorInertia_lbInS2: jMotor, gearRatio }}
            outputs={{ loadInertia_lbInS2: calc.jLoad, reflectedInertia_lbInS2: calc.jReflected, totalInertia_lbInS2: calc.jTotal, inertiaRatio: calc.ratio }}
          />

          <Collapsible className="border border-border bg-card mt-8">
            <CollapsibleTrigger className="flex items-center justify-between w-full p-4 font-mono text-sm hover:bg-muted/50 transition-colors">
              <span>REFERENCE NOTE: TUNING GUIDELINES</span>
              <ChevronDown className="h-4 w-4" />
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border text-xs font-mono text-muted-foreground space-y-2 bg-muted/20">
              <p>Most servo manufacturers recommend ≤5:1 inertia ratio.</p>
              <p>Rockwell and Siemens both specify ≤10:1 as absolute maximum for standard applications.</p>
              <p>Yaskawa allows ≤30:1 for specific advanced auto-tuning drives, but requires extremely stiff mechanical couplings.</p>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
