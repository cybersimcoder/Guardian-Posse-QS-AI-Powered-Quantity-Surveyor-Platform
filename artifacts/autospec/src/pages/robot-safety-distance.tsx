import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, CheckCircle2, Info, ShieldAlert } from "lucide-react";

// ISO 13855:2010 — Safety of Machinery: Positioning of Safeguards with Respect to Approach Speeds
// Ds = K × (Ts + Tc + Tr + Tbm) + Dpf

const DEVICE_PRESETS = [
  {
    id: "lc-14mm",
    label: "Light Curtain — 14 mm resolution",
    dpf_mm: 0,         // <14mm resolution → Dpf = 0 (ESPE type 4, no additional penetration)
    resolution_mm: 14,
    notes: "Detects finger (tip); no added penetration factor required per ISO 13855 §6.2.3",
  },
  {
    id: "lc-30mm",
    label: "Light Curtain — 30 mm resolution",
    dpf_mm: 85,
    resolution_mm: 30,
    notes: "Detects hand (palm); Dpf = 85 mm per ISO 13855 Table 1",
  },
  {
    id: "lc-40mm",
    label: "Light Curtain — 40 mm resolution",
    dpf_mm: 135,
    resolution_mm: 40,
    notes: "Detects wrist; Dpf = 135 mm per ISO 13855 Table 1",
  },
  {
    id: "lc-70mm",
    label: "Light Curtain — 70 mm resolution",
    dpf_mm: 245,
    resolution_mm: 70,
    notes: "Detects arm; Dpf = 245 mm per ISO 13855 Table 1",
  },
  {
    id: "scanner-2d",
    label: "Safety Laser Scanner (2D)",
    dpf_mm: 122,
    resolution_mm: 70,
    notes: "Typical floor-level scanner: Dpf = 122 mm (field height 0–200 mm). Verify per manufacturer datasheet.",
  },
  {
    id: "pressure-mat",
    label: "Safety Mat / Floor Switch",
    dpf_mm: 1200,
    resolution_mm: 0,
    notes: "Pressure mat: Dpf = 1200 mm per ISO 13855 §6.3 (standing / walking approach). No resolution factor.",
  },
  {
    id: "two-hand",
    label: "Two-Hand Control Device",
    dpf_mm: 0,
    resolution_mm: 0,
    notes: "Both hands captured at device — Dpf = 0 (hands known). Reaching across is eliminated by control design.",
  },
];

// K = hand/arm approach speed (mm/s)
// ISO 13855 §6.2.1: K = 2000 mm/s for whole-body approach (horizontal)
//                   K = 1600 mm/s for hands/arms (standard)
const K_OPTIONS = [
  { value: "1600", label: "1 600 mm/s — Hand/arm approach (standard)" },
  { value: "2000", label: "2 000 mm/s — Whole-body, horizontal approach" },
  { value: "1000", label: "1 000 mm/s — Reduced (documented risk assessment required)" },
];

function fmtMm(v: number) {
  return v.toFixed(0) + " mm";
}
function fmtIn(v: number) {
  return (v / 25.4).toFixed(2) + " in";
}
function fmtMs(v: number) {
  return (v * 1000).toFixed(0) + " ms";
}

export default function RobotSafetyDistance() {
  useEffect(() => { trackCalcUse("robot-safety-distance"); }, []);

  const [deviceId,  setDeviceId]  = useState("lc-14mm");
  const [k,         setK]         = useState("1600");
  const [ts,        setTs]        = useState<number>(0.15);   // machine stopping time (s)
  const [tc,        setTc]        = useState<number>(0.02);   // control system response (s)
  const [tr,        setTr]        = useState<number>(0.008);  // safety device response (s)
  const [tbm,       setTbm]       = useState<number>(0.0);    // brake monitoring addition (s)
  const [dpfManual, setDpfManual] = useState<number | null>(null); // override Dpf

  const device = DEVICE_PRESETS.find(d => d.id === deviceId)!;
  const dpf = dpfManual !== null ? dpfManual : device.dpf_mm;
  const K_val = parseFloat(k);

  const results = useMemo(() => {
    const T_total = ts + tc + tr + tbm;
    const Ds = K_val * T_total + dpf;
    const Ds_in = Ds / 25.4;
    const warnings: string[] = [];
    const infos: string[] = [];

    if (Ds < 100) {
      warnings.push("Calculated Ds < 100 mm — ISO 13855 §6.2 requires a minimum of 100 mm for electro-sensitive devices. Use Ds = 100 mm.");
    }
    if (ts > 0.5) {
      warnings.push("Stopping time Ts > 500 ms — unusually long. Verify brake / drive stopping performance test data.");
    }
    if (T_total > 0.7) {
      warnings.push("Total response time (Ts+Tc+Tr+Tbm) > 700 ms — safety distance may be impractically large. Review stopping system.");
    }
    if (tbm > 0) {
      infos.push("Brake monitoring time (Tbm) applies when brake monitoring cannot confirm stop within Ts. Confirm with drive/robot manufacturer.");
    }
    if (deviceId === "pressure-mat") {
      infos.push("Safety mat Dpf = 1 200 mm assumes operator walks toward hazard. If mat detects presence at hazard edge, Dpf may be reduced per §6.3.");
    }
    infos.push(`K = ${K_val} mm/s — Change if risk assessment justifies a different approach speed.`);

    const inertiaDistance = K_val * (ts + tc + tr + tbm);

    return { T_total, Ds, Ds_in, inertiaDistance, warnings, infos };
  }, [deviceId, K_val, ts, tc, tr, tbm, dpf]);

  const inp = (val: number, set: (n: number) => void, min = 0, step = 0.001) => (
    <Input
      type="number"
      value={val}
      min={min}
      step={step}
      onChange={e => set(parseFloat(e.target.value) || 0)}
      className="bg-muted/40 border-border/60 font-mono text-sm h-9"
    />
  );

  return (
    <div className="space-y-8 max-w-5xl mx-auto">
      <div>
        <h1 className="text-3xl font-mono font-bold tracking-tight text-foreground uppercase">
          ISO 13855 Safety Distance
        </h1>
        <p className="text-muted-foreground text-sm mt-2 border-l-2 border-primary pl-3 leading-relaxed">
          Minimum distance from safety device to hazard zone. Light curtains, safety scanners, pressure mats —
          per ISO 13855:2010.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Inputs */}
        <div className="lg:col-span-5 space-y-6">
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">Safety Device</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">Device Type</Label>
                <Select value={deviceId} onValueChange={v => { setDeviceId(v); setDpfManual(null); }}>
                  <SelectTrigger className="bg-muted/40 border-border/60 font-mono text-sm h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {DEVICE_PRESETS.map(d => (
                      <SelectItem key={d.id} value={d.id} className="font-mono text-xs">{d.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground/70 leading-relaxed mt-1">{device.notes}</p>
              </div>

              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">
                  Approach Speed K
                </Label>
                <Select value={k} onValueChange={setK}>
                  <SelectTrigger className="bg-muted/40 border-border/60 font-mono text-sm h-9">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {K_OPTIONS.map(o => (
                      <SelectItem key={o.value} value={o.value} className="font-mono text-xs">{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">
                  Penetration Factor Dpf (mm)
                </Label>
                <Input
                  type="number"
                  value={dpfManual !== null ? dpfManual : device.dpf_mm}
                  min={0}
                  step={1}
                  onChange={e => setDpfManual(parseFloat(e.target.value) || 0)}
                  className="bg-muted/40 border-border/60 font-mono text-sm h-9"
                />
                <p className="text-xs text-muted-foreground/60">Pre-filled from device preset. Override if manufacturer datasheet differs.</p>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">Timing Inputs</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {[
                { label: "Ts — Machine stopping time (s)", val: ts, set: setTs, note: "Measured stop time of robot/machine from full speed to rest (worst case). Include brake delay." },
                { label: "Tc — Control system response (s)", val: tc, set: setTc, note: "PLC/safety relay scan cycle + output switching time. Typically 10–30 ms." },
                { label: "Tr — Safety device response (s)", val: tr, set: setTr, note: "From intrusion detection to output de-energization. From manufacturer datasheet." },
                { label: "Tbm — Brake monitoring addition (s)", val: tbm, set: setTbm, note: "Additional time if brake monitor cannot confirm stop within Ts. Usually 0 if monitoring is real-time." },
              ].map(({ label, val, set, note }) => (
                <div key={label} className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase tracking-wider">{label}</Label>
                  {inp(val, set)}
                  <p className="text-xs text-muted-foreground/60 leading-relaxed">{note}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-7 space-y-6">
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground">Results — ISO 13855:2010</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Primary result */}
              <div className="bg-primary/8 border border-primary/20 rounded-lg p-5">
                <div className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-1">
                  Minimum Safety Distance Ds
                </div>
                <div className="text-5xl font-mono font-bold text-primary leading-none">
                  {results.Ds < 100 ? "100" : results.Ds.toFixed(0)}
                  <span className="text-xl font-normal text-muted-foreground ml-2">mm</span>
                </div>
                <div className="text-sm font-mono text-muted-foreground mt-1">
                  {((results.Ds < 100 ? 100 : results.Ds) / 25.4).toFixed(2)} in
                </div>
                {results.Ds < 100 && (
                  <div className="text-xs font-mono text-amber-400 mt-2">Applied 100 mm minimum per ISO 13855 §6.2</div>
                )}
              </div>

              {/* Formula breakdown */}
              <div className="space-y-2">
                <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-3">Formula: Ds = K × (Ts + Tc + Tr + Tbm) + Dpf</div>
                <div className="grid grid-cols-2 gap-3">
                  {[
                    { label: "K (approach speed)", value: `${parseFloat(k).toLocaleString()} mm/s` },
                    { label: "Ts + Tc + Tr + Tbm", value: `${(results.T_total * 1000).toFixed(0)} ms total` },
                    { label: "K × T_total (inertia zone)", value: fmtMm(results.inertiaDistance) },
                    { label: "Dpf (penetration factor)", value: fmtMm(dpf) },
                  ].map(({ label, value }) => (
                    <div key={label} className="bg-muted/30 rounded p-3 border border-border/40">
                      <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</div>
                      <div className="text-sm font-mono font-semibold text-foreground mt-1">{value}</div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Time breakdown */}
              <div className="border border-border/40 rounded-lg overflow-hidden">
                <div className="grid grid-cols-4 text-xs font-mono text-muted-foreground uppercase tracking-wider bg-muted/20 px-3 py-2">
                  <span>Ts</span><span>Tc</span><span>Tr</span><span>Tbm</span>
                </div>
                <div className="grid grid-cols-4 text-sm font-mono font-semibold px-3 py-2.5 border-t border-border/30">
                  <span>{fmtMs(ts)}</span>
                  <span>{fmtMs(tc)}</span>
                  <span>{fmtMs(tr)}</span>
                  <span>{fmtMs(tbm)}</span>
                </div>
              </div>

              {/* Warnings */}
              {results.warnings.map((w, i) => (
                <div key={i} className="flex gap-2.5 bg-amber-950/30 border border-amber-800/40 rounded-lg p-3">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-amber-200 leading-relaxed">{w}</p>
                </div>
              ))}

              {results.warnings.length === 0 && (
                <div className="flex gap-2.5 bg-emerald-950/30 border border-emerald-800/40 rounded-lg p-3">
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-emerald-200 leading-relaxed">No anomalies detected. Verify this result with a certified safety engineer before installation.</p>
                </div>
              )}

              {results.infos.map((info, i) => (
                <div key={i} className="flex gap-2.5 bg-muted/20 border border-border/30 rounded-lg p-3">
                  <Info className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                  <p className="text-xs text-muted-foreground leading-relaxed">{info}</p>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Reference */}
          <Card className="bg-card border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-primary" /> Standard Reference
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3 text-xs font-mono">
                <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-muted-foreground">
                  <span className="text-foreground font-semibold">ISO 13855:2010</span>
                  <span>Safety of machinery — Positioning of safeguards with respect to the approach speeds of parts of the human body</span>
                  <span className="text-foreground font-semibold">§6.2.1</span>
                  <span>Approach speed K — 2000 mm/s whole body / 1600 mm/s hand-arm</span>
                  <span className="text-foreground font-semibold">§6.2.3</span>
                  <span>Electro-sensitive protective equipment — Dpf from resolution (Table 1)</span>
                  <span className="text-foreground font-semibold">§6.3</span>
                  <span>Pressure-sensitive protective equipment — mats & floors</span>
                  <span className="text-foreground font-semibold">Ds minimum</span>
                  <span>100 mm — electro-sensitive devices; 0 mm for two-hand controls (both hands occupied)</span>
                </div>
                <div className="border-t border-border/30 pt-3 text-muted-foreground/60 leading-relaxed">
                  This tool is for pre-engineering estimation. Final safety distances must be validated by a certified functional safety engineer (TÜV FS Engineer or equivalent) and documented in the machine risk assessment per ISO 12100.
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
