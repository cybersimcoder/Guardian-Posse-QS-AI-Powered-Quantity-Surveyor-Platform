import { useState, useMemo, useEffect } from "react";
import { trackCalcUse } from "@/lib/calcTrack";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { ChevronDown, Plus, Trash2 } from "lucide-react";
import { GearPanel } from "@/components/GearPanel";
import { getPanelCoolers } from "@/data/gear";

interface DriveRow { id: number; hp: number; qty: number; eff: number; }

const NEMA12_SIZES = [
  { label: '12"×10"×6"',   area: 0.12 },
  { label: '20"×16"×8"',   area: 0.30 },
  { label: '24"×20"×8"',   area: 0.42 },
  { label: '36"×30"×12"',  area: 0.76 },
  { label: '48"×36"×12"',  area: 1.06 },
  { label: '60"×48"×16"',  area: 1.65 },
  { label: '72"×60"×16"',  area: 2.10 },
  { label: '80"×60"×20"',  area: 2.60 },
];

// Natural convection constant for NEMA 12 (W / m² / °C)
const K_NEMA12 = 5.5;
const K_NEMA4X = 4.5;

export default function PanelHeat() {
  useEffect(() => { trackCalcUse("panel-heat"); }, []);
  const [drives, setDrives] = useState<DriveRow[]>([
    { id: 1, hp: 25,  qty: 2, eff: 97 },
    { id: 2, hp: 10,  qty: 3, eff: 97 },
  ]);
  const [miscHeat, setMiscHeat] = useState(200);
  const [ambientC, setAmbientC] = useState(40);
  const [maxInternalC, setMaxInternalC] = useState(55);
  const [encType, setEncType] = useState<"nema12"|"nema4x">("nema12");
  const [formulaOpen, setFormulaOpen] = useState(false);

  const nextId = () => Math.max(0, ...drives.map(d => d.id)) + 1;

  const addDrive = () => setDrives(d => [...d, { id: nextId(), hp: 10, qty: 1, eff: 97 }]);
  const removeDrive = (id: number) => setDrives(d => d.filter(r => r.id !== id));
  const updateDrive = (id: number, field: keyof DriveRow, val: number) =>
    setDrives(d => d.map(r => r.id === id ? { ...r, [field]: val } : r));

  const calc = useMemo(() => {
    const driveHeat = drives.reduce((sum, d) => {
      const watts = d.hp * 746 * (1 - d.eff / 100) * d.qty;
      return sum + watts;
    }, 0);
    const totalHeat = driveHeat + miscHeat;
    const btu = totalHeat * 3.412;

    const deltaT = Math.max(maxInternalC - ambientC, 1);
    const K = encType === "nema4x" ? K_NEMA4X : K_NEMA12;
    const requiredArea = totalHeat / (K * deltaT); // m²

    // Find smallest enclosure that fits
    const recommended = NEMA12_SIZES.find(s => s.area >= requiredArea) ?? NEMA12_SIZES[NEMA12_SIZES.length - 1];
    const needsAC = requiredArea > NEMA12_SIZES[NEMA12_SIZES.length - 1].area;
    const oversize = recommended.area > 0 && !needsAC;

    // AC unit sizing if needed (next standard size up from BTU/hr)
    const acSizes = [500, 1000, 1500, 2500, 5000, 10000, 15000, 20000];
    const acNeeded = acSizes.find(s => s >= btu) ?? acSizes[acSizes.length - 1];

    return { driveHeat, totalHeat, btu, requiredArea, recommended, needsAC, acNeeded, deltaT, K };
  }, [drives, miscHeat, ambientC, maxInternalC, encType]);

  const coolerItems = useMemo(() => getPanelCoolers(Math.max(calc.acNeeded, 500)), [calc.acNeeded]);

  const statCell = (label: string, value: string, sub?: string, color?: string) => (
    <div className="p-4 bg-background border border-border rounded-sm">
      <div className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1">{label}</div>
      <div className={`text-3xl font-mono font-bold tabular-nums ${color ?? "text-foreground"}`}>{value}</div>
      {sub && <div className="text-xs font-mono text-muted-foreground mt-1">{sub}</div>}
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      <div>
        <h1 className="text-3xl font-mono font-bold uppercase">Panel / Enclosure Heat Dissipation</h1>
        <p className="text-muted-foreground mt-2 font-mono text-sm border-l-2 border-primary pl-3">
          Total drive heat load · enclosure natural cooling area · AC unit sizing for NEMA 12 / 4X panels
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Inputs */}
        <div className="lg:col-span-5 space-y-4">
          {/* Drive table */}
          <Card className="border-border">
            <CardHeader className="pb-2 flex flex-row items-center justify-between">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Drive Loads</CardTitle>
              <button onClick={addDrive} disabled={drives.length >= 6}
                className="flex items-center gap-1 text-xs font-mono text-primary hover:text-primary/80 disabled:opacity-40">
                <Plus className="w-3 h-3" /> Add
              </button>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="grid grid-cols-[2fr_1fr_2fr_auto] gap-1 text-[10px] font-mono text-muted-foreground uppercase px-1">
                <span>HP</span><span>Qty</span><span>Eff %</span><span />
              </div>
              {drives.map(d => (
                <div key={d.id} className="grid grid-cols-[2fr_1fr_2fr_auto] gap-1 items-center">
                  <Input type="number" value={d.hp} min={0.5} step={0.5}
                    onChange={e => updateDrive(d.id, "hp", Number(e.target.value))}
                    className="font-mono h-8 text-sm" />
                  <Input type="number" value={d.qty} min={1}
                    onChange={e => updateDrive(d.id, "qty", Number(e.target.value))}
                    className="font-mono h-8 text-sm" />
                  <Input type="number" value={d.eff} min={85} max={99.9} step={0.5}
                    onChange={e => updateDrive(d.id, "eff", Number(e.target.value))}
                    className="font-mono h-8 text-sm" />
                  <button onClick={() => removeDrive(d.id)} className="text-muted-foreground hover:text-red-400 p-1">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              <p className="text-[10px] font-mono text-muted-foreground pt-1">Typical drive efficiency: 97–98% at full load</p>
            </CardContent>
          </Card>

          {/* Other heat + enclosure */}
          <Card className="border-border">
            <CardHeader className="pb-3">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">Other Heat Sources & Enclosure</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Misc Heat (reactors, transformers, contactors) — W</Label>
                <Input type="number" value={miscHeat} onChange={e => setMiscHeat(Number(e.target.value))} className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <Label className="font-mono text-xs text-muted-foreground uppercase">Enclosure Type</Label>
                <Select value={encType} onValueChange={v => setEncType(v as "nema12"|"nema4x")}>
                  <SelectTrigger className="font-mono"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="nema12">NEMA 12 / IP54 (indoor, dust-tight)</SelectItem>
                    <SelectItem value="nema4x">NEMA 4X / IP66 (wash-down, sealed)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">Ambient Temp (°C)</Label>
                  <Input type="number" value={ambientC} onChange={e => setAmbientC(Number(e.target.value))} className="font-mono" />
                </div>
                <div className="space-y-1.5">
                  <Label className="font-mono text-xs text-muted-foreground uppercase">Max Internal (°C)</Label>
                  <Input type="number" value={maxInternalC} onChange={e => setMaxInternalC(Number(e.target.value))} className="font-mono" />
                </div>
              </div>
              <p className="text-[10px] font-mono text-muted-foreground">ΔT = {calc.deltaT}°C · K = {calc.K} W/(m²·°C) for {encType.toUpperCase()}</p>
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            {statCell("Drive Heat",  `${calc.driveHeat.toFixed(0)} W`,  "All drives combined")}
            {statCell("Total Heat",  `${calc.totalHeat.toFixed(0)} W`,  `${calc.btu.toFixed(0)} BTU/hr`, "text-primary")}
            {statCell("Required Area", `${calc.requiredArea.toFixed(2)} m²`, "For passive NEMA 12 cooling")}
            {statCell(
              calc.needsAC ? "AC Unit Required" : "Recommended Enclosure",
              calc.needsAC ? `${calc.acNeeded.toLocaleString()} BTU/hr` : calc.recommended.label,
              calc.needsAC ? "Natural cooling insufficient" : `${calc.recommended.area.toFixed(2)} m² surface area`,
              calc.needsAC ? "text-red-400" : "text-green-400"
            )}
          </div>

          {/* Enclosure table */}
          <Card className="border-border">
            <CardHeader className="pb-2">
              <CardTitle className="font-mono text-sm uppercase tracking-wider">
                Standard NEMA 12 Enclosure Capacity at ΔT = {calc.deltaT}°C
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-1">
                {NEMA12_SIZES.map(s => {
                  const capacity = s.area * calc.K * calc.deltaT;
                  const fits = capacity >= calc.totalHeat;
                  const isRec = s.label === calc.recommended.label && !calc.needsAC;
                  return (
                    <div key={s.label} className={`grid grid-cols-[1fr_1fr_auto] items-center gap-2 px-3 py-1.5 rounded-sm text-xs font-mono transition-colors ${isRec ? "bg-primary/10 border border-primary/30 text-primary" : fits ? "bg-background" : "opacity-40"}`}>
                      <span>{s.label}</span>
                      <span className="tabular-nums">{capacity.toFixed(0)} W max</span>
                      <span>{fits ? (isRec ? "← RECOMMENDED" : "✓") : "✗"}</span>
                    </div>
                  );
                })}
              </div>
              {calc.needsAC && (
                <div className="mt-3 p-3 border border-red-500/30 bg-red-500/5 rounded-sm text-xs font-mono text-red-400">
                  Heat load exceeds largest standard enclosure passive capacity. Specify {calc.acNeeded.toLocaleString()} BTU/hr AC unit minimum, or split loads across two enclosures.
                </div>
              )}
            </CardContent>
          </Card>

          {/* Formula */}
          <Collapsible open={formulaOpen} onOpenChange={setFormulaOpen}>
            <CollapsibleTrigger className="w-full flex items-center justify-between px-4 py-2 bg-card border border-border rounded-sm text-xs font-mono text-muted-foreground hover:text-foreground transition-colors">
              <span>SHOW FORMULAS & ASSUMPTIONS</span>
              <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-1 p-4 bg-card border border-border rounded-sm space-y-2 text-xs font-mono">
              <p className="text-primary">// Drive Heat Dissipation (per drive, at rated load)</p>
              <p>P_loss = HP × 746 × (1 − η) × Qty   [watts]</p>
              <p className="text-muted-foreground">η = drive efficiency (0.97 typical at full load)</p>
              <p className="text-primary mt-2">// Enclosure Natural Convection (NEMA 12)</p>
              <p>Q_natural = K × A × ΔT   [watts]</p>
              <p className="text-muted-foreground">K = 5.5 W/(m²·°C) for NEMA 12 natural convection</p>
              <p className="text-muted-foreground">K = 4.5 W/(m²·°C) for NEMA 4X (sealed, less surface flow)</p>
              <p className="text-muted-foreground">A = enclosure outer surface area (m²)</p>
              <p className="text-muted-foreground">ΔT = T_internal_max − T_ambient (°C)</p>
              <p className="text-primary mt-2">// Required area for passive cooling</p>
              <p>A_required = Q_total / (K × ΔT)   [m²]</p>
              <p className="text-primary mt-2">// AC Unit Sizing (if passive insufficient)</p>
              <p>BTU/hr = W × 3.412</p>
              <p className="text-muted-foreground">// Source: Rittal Handbook, Siemens Drive Application Note, EASA guidelines</p>
            </CollapsibleContent>
          </Collapsible>

          <GearPanel
            title="ENCLOSURE COOLING GEAR"
            subtitle={`Panel coolers rated for ${calc.acNeeded.toLocaleString()} BTU/hr — NEMA 12 and 4X options`}
            items={coolerItems}
          />
        </div>
      </div>
    </div>
  );
}
