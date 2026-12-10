import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

export default function MotionProfile() {
  useEffect(() => { trackCalcUse("motion-profile"); }, []);
  const [moveType, setMoveType] = useState<string>("Rotary");
  const [distance, setDistance] = useState<number>(360);
  const [vMax, setVMax] = useState<number>(360);
  const [accel, setAcc] = useState<number>(1800);
  const [decel, setDecel] = useState<number>(1800);
  const [jerk, setJerk] = useState<string>("");

  const results = useMemo(() => {
    const d = distance || 0;
    const v = vMax || 0.1;
    const a = accel || 0.1;
    const c = decel || a;
    
    const dAcc = Math.pow(v, 2) / (2 * a);
    const dDec = Math.pow(v, 2) / (2 * c);
    
    let isTriangular = false;
    let vPeak = v;
    let tAcc = 0;
    let tDec = 0;
    let tCoast = 0;
    let dCoast = 0;
    let tTotal = 0;
    let warnings: string[] = [];

    if (dAcc + dDec > d) {
      isTriangular = true;
      vPeak = Math.sqrt((2 * a * c * d) / (a + c));
      tAcc = vPeak / a;
      tDec = vPeak / c;
      tCoast = 0;
      dCoast = 0;
      tTotal = tAcc + tDec;
      
      warnings.push(`SHORT MOVE — peak velocity never reached. triangular profile. Actual peak velocity = ${vPeak.toFixed(2)} ${moveType === "Rotary" ? "deg/s" : "unit/s"}`);
    } else {
      isTriangular = false;
      tAcc = v / a;
      tDec = v / c;
      dCoast = d - dAcc - dDec;
      tCoast = dCoast / v;
      tTotal = tAcc + tCoast + tDec;
    }

    if (jerk) {
      warnings.push("S-curve profile selected — jerk limiting reduces peak acceleration by approximately 50%. Actual move time will be longer. Consult servo drive documentation for jerk parameters.");
    }

    return {
      isTriangular,
      vPeak,
      tAcc,
      tDec,
      tCoast,
      tTotal,
      dAcc: isTriangular ? d * (tAcc/tTotal) : dAcc, // Approx distance breakdown for triangle
      dCoast,
      warnings
    };
  }, [moveType, distance, vMax, accel, decel, jerk]);

  const unit = moveType === "Rotary" ? "deg" : "mm/in";
  const velUnit = `${unit}/s`;
  const accUnit = `${unit}/s²`;

  return (
    <div className="space-y-6 max-w-6xl mx-auto">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight text-foreground uppercase">Trapezoidal Motion Profile</h1>
        <p className="text-muted-foreground font-mono text-sm mt-2 border-l-2 border-primary pl-3">How long does the move take, really?</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="font-mono text-sm text-primary">MOVE PARAMETERS</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Move Type</Label>
                <Select value={moveType} onValueChange={setMoveType}>
                  <SelectTrigger className="font-mono text-sm"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Rotary">Rotary (degrees)</SelectItem>
                    <SelectItem value="Linear">Linear (mm or inches)</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Move Distance D ({unit})</Label>
                <Input type="number" value={distance || ""} onChange={e => setDistance(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Max Velocity V_max ({velUnit})</Label>
                <Input type="number" value={vMax || ""} onChange={e => setVMax(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Acceleration A ({accUnit})</Label>
                <Input type="number" value={accel || ""} onChange={e => setAcc(parseFloat(e.target.value) || 0)} className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Deceleration Dec ({accUnit})</Label>
                <Input type="number" value={decel || ""} onChange={e => setDecel(parseFloat(e.target.value) || 0)} placeholder="Same as Acceleration" className="font-mono" />
              </div>
              <div className="space-y-2">
                <Label>Jerk J ({unit}/s³ - Optional)</Label>
                <Input type="number" value={jerk} onChange={e => setJerk(e.target.value)} placeholder="Leave blank for pure trapezoid" className="font-mono" />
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

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Card className="border-primary/50 shadow-[0_0_15px_rgba(var(--primary),0.1)] lg:col-span-3">
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-sm text-primary">Total Move Time</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex items-center justify-between">
                  <div className="text-5xl font-mono font-bold text-foreground">{results.tTotal.toFixed(3)} <span className="text-xl text-muted-foreground font-normal">s</span></div>
                  <div className={`px-3 py-1 text-xs font-mono font-bold rounded uppercase
                    ${results.isTriangular ? 'bg-orange-500/20 text-orange-400 border border-orange-500/50' : 'bg-primary/20 text-primary border border-primary/50'}`}>
                    {results.isTriangular ? 'Triangular Profile' : 'Trapezoidal Profile'}
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-xs text-muted-foreground">Acceleration Phase</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-xl font-mono text-foreground">{results.tAcc.toFixed(3)} <span className="text-xs text-muted-foreground">s</span></div>
                <div className="text-xs text-muted-foreground font-mono">Dist: {results.dAcc.toFixed(1)} {unit}</div>
              </CardContent>
            </Card>

            <Card className={results.isTriangular ? "opacity-50" : ""}>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-xs text-muted-foreground">Coast (Const. Vel) Phase</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-xl font-mono text-foreground">{results.tCoast.toFixed(3)} <span className="text-xs text-muted-foreground">s</span></div>
                <div className="text-xs text-muted-foreground font-mono">Dist: {results.dCoast.toFixed(1)} {unit}</div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="font-mono text-xs text-muted-foreground">Deceleration Phase</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1">
                <div className="text-xl font-mono text-foreground">{results.tDec.toFixed(3)} <span className="text-xs text-muted-foreground">s</span></div>
              </CardContent>
            </Card>

            <Card className="lg:col-span-3 bg-card border border-border">
              <CardContent className="pt-6 pb-6">
                <div className="w-full h-48 relative border-l border-b border-muted-foreground/30 px-4">
                  {/* SVG Chart */}
                  <svg width="100%" height="100%" viewBox="0 0 100 100" preserveAspectRatio="none" className="overflow-visible">
                    {/* Y Axis Max Velocity line */}
                    {!results.isTriangular && (
                      <line x1="0" y1="10" x2="100" y2="10" stroke="currentColor" strokeDasharray="2,4" className="text-muted-foreground/30" strokeWidth="0.5" />
                    )}
                    
                    {/* The Profile */}
                    <polyline 
                      points={`
                        0,100 
                        ${(results.tAcc / results.tTotal) * 100},${results.isTriangular ? 100 - (results.vPeak / vMax) * 90 : 10} 
                        ${((results.tAcc + results.tCoast) / results.tTotal) * 100},${results.isTriangular ? 100 - (results.vPeak / vMax) * 90 : 10} 
                        100,100
                      `}
                      fill="none" 
                      stroke="currentColor" 
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className={results.isTriangular ? "text-orange-500" : "text-primary"}
                    />
                  </svg>
                  
                  {/* Labels */}
                  <div className="absolute bottom-0 left-0 w-full flex justify-between text-[10px] font-mono text-muted-foreground translate-y-6">
                    <span>0</span>
                    <span style={{ position: 'absolute', left: `${(results.tAcc / results.tTotal) * 100}%`, transform: 'translateX(-50%)' }}>t_acc</span>
                    {!results.isTriangular && (
                      <span style={{ position: 'absolute', left: `${((results.tAcc + results.tCoast) / results.tTotal) * 100}%`, transform: 'translateX(-50%)' }}>t_coast</span>
                    )}
                    <span>{results.tTotal.toFixed(2)}s</span>
                  </div>
                  
                  <div className="absolute left-0 top-0 h-full flex flex-col justify-between text-[10px] font-mono text-muted-foreground -translate-x-12 pt-2 pb-2">
                    <span className={results.isTriangular ? "opacity-50" : ""}>V_max</span>
                    {results.isTriangular && (
                      <span style={{ position: 'absolute', bottom: `${(results.vPeak / vMax) * 90}%`, left: 0 }} className="text-orange-400">V_peak</span>
                    )}
                    <span className="mt-auto">0</span>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
          
          <div className="bg-primary/5 border border-primary/20 p-4 rounded text-sm font-mono text-foreground mt-8">
            <span className="font-bold text-primary mr-2">Insight:</span>
            Total move time is dominated by the acceleration phase for short moves. Doubling acceleration cuts total time by ~30%, not 50% — the relationship is non-linear.
          </div>

          <Collapsible className="border border-border rounded-lg bg-card mt-4">
            <CollapsibleTrigger className="flex w-full items-center justify-between p-4 font-mono text-sm hover:bg-accent transition-colors group">
              <span>REFERENCE & FORMULAS</span>
              <span className="text-muted-foreground group-data-[state=open]:rotate-180 transition-transform">▾</span>
            </CollapsibleTrigger>
            <CollapsibleContent className="p-4 border-t border-border font-mono text-xs text-muted-foreground space-y-2">
              <p>• Distance to accelerate: <span className="text-foreground">d_acc = V_max² / (2A)</span>.</p>
              <p>• Distance to decelerate: <span className="text-foreground">d_dec = V_max² / (2Dec)</span>.</p>
              <p>• If <span className="text-foreground">d_acc + d_dec &gt; D</span>, the move is triangular. V_max is never reached.</p>
              <p>• Standard trapezoidal profile: 1/3-1/3-1/3 time split at optimal acceleration (Galil Motion Control Application Notes).</p>
            </CollapsibleContent>
          </Collapsible>
        </div>
      </div>
    </div>
  );
}
