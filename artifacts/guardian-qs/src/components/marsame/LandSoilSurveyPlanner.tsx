import { useMemo, useState } from "react";
import { Info, AlertTriangle, Ruler, ClipboardList, FileCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";

// ── Soil/volumetric radionuclide reference ──────────────────────────────────
// Hand-mirrored from artifacts/kojie-tools/src/ontology/isotopes.ts
// (NUCLIDES[].volumetricScreen_pCi_g, REVISION 2026-05-23-b). Keep numbers in
// lockstep with that file — it is the single source of truth for isotope data
// platform-wide. Only isotopes with a published DOE-STD-5400.5 generic
// volumetric screening level carry a pCi/g number here; every other isotope
// is listed with no number, honestly, because a generic soil DCGL does not
// exist for it in this library — site-specific dose modeling is required.
interface SoilNuclide {
  id: string;
  label: string;
  type: "alpha" | "beta" | "gamma";
  halfLife: string;
  volumetricScreen_pCi_g?: number;
  detection: string;
}

const SOIL_NUCLIDES: SoilNuclide[] = [
  { id: "Co-60", label: "Cobalt-60 (Co-60)", type: "gamma", halfLife: "5.27 yr", detection: "In-situ gamma spectrometry (HPGe/NaI) or gamma-ray logging in borehole; lab gamma spec on soil samples." },
  { id: "Cs-137", label: "Cesium-137 (Cs-137)", type: "gamma", halfLife: "30.2 yr", detection: "In-situ or lab gamma spectrometry (661.7 keV line)." },
  { id: "Ni-63", label: "Nickel-63 (Ni-63)", type: "beta", halfLife: "101 yr", detection: "No field instrument — LSC of digested/leached soil sample only (66 keV max beta, no gamma)." },
  { id: "Sr-90", label: "Strontium-90 (Sr-90)", type: "beta", halfLife: "28.8 yr", detection: "No field instrument — radiochemical separation + gas proportional or LSC counting of soil sample." },
  { id: "Tc-99", label: "Technetium-99 (Tc-99)", type: "beta", halfLife: "211,000 yr", volumetricScreen_pCi_g: 30, detection: "Radiochemical separation + LSC or ICP-MS; mobile in groundwater, plan for leachate pathway." },
  { id: "H-3", label: "Tritium (H-3)", type: "beta", halfLife: "12.3 yr", detection: "Soil moisture extraction (distillation) + LSC. No field instrument." },
  { id: "C-14", label: "Carbon-14 (C-14)", type: "beta", halfLife: "5,730 yr", detection: "Combustion/acidification to CO₂ + LSC of soil sample." },
  { id: "U-235", label: "Uranium-235 (U-235)", type: "alpha", halfLife: "704 million yr", volumetricScreen_pCi_g: 30, detection: "Alpha spectrometry after chemical separation; gross gamma (185.7 keV) can screen but not quantify at low levels." },
  { id: "U-238", label: "Uranium-238 (U-238)", type: "alpha", halfLife: "4.47 billion yr", volumetricScreen_pCi_g: 30, detection: "Alpha spectrometry after chemical separation; progeny gamma (Th-234, Ra-226) can aid field screening." },
  { id: "Th-232", label: "Thorium-232 (Th-232)", type: "alpha", halfLife: "14 billion yr", volumetricScreen_pCi_g: 3, detection: "In-situ gamma via progeny (Tl-208 2.6 MeV) for screening; alpha spectrometry for quantification." },
  { id: "Np-237", label: "Neptunium-237 (Np-237)", type: "alpha", halfLife: "2.14 million yr", volumetricScreen_pCi_g: 30, detection: "Alpha spectrometry after chemical separation." },
  { id: "Pu-238", label: "Plutonium-238 (Pu-238)", type: "alpha", halfLife: "87.7 yr", volumetricScreen_pCi_g: 3, detection: "Alpha spectrometry after chemical separation. No field instrument for soil." },
  { id: "Pu-239", label: "Plutonium-239 (Pu-239)", type: "alpha", halfLife: "24,110 yr", detection: "Alpha spectrometry after chemical separation. No field instrument for soil." },
  { id: "Pu-240", label: "Plutonium-240 (Pu-240)", type: "alpha", halfLife: "6,563 yr", detection: "Alpha spectrometry; spectrum overlaps Pu-239, requires high-resolution separation." },
  { id: "Am-241", label: "Americium-241 (Am-241)", type: "alpha", halfLife: "432 yr", volumetricScreen_pCi_g: 3, detection: "59.5 keV gamma allows rough in-situ localization; alpha spectrometry required for quantification." },
];

const ACRE_TO_M2 = 4046.86;

type SurveyClass = "class1" | "class2" | "class3";
const CLASS_META: Record<SurveyClass, { label: string; nmin: number; color: string }> = {
  class1: { label: "Class 1 — highest potential (known/suspected release area)", nmin: 18, color: "text-red-400 border-red-500/30 bg-red-500/10" },
  class2: { label: "Class 2 — some potential (adjacent / possible migration)", nmin: 5, color: "text-orange-400 border-orange-500/30 bg-orange-500/10" },
  class3: { label: "Class 3 — low potential (judgmental confirmation)", nmin: 5, color: "text-cyan-400 border-cyan-500/30 bg-cyan-500/10" },
};

export default function LandSoilSurveyPlanner() {
  const [acres, setAcres] = useState<number | "">(1);
  const [surveyClass, setSurveyClass] = useState<SurveyClass>("class1");
  const [maxDepthIn, setMaxDepthIn] = useState<number | "">(24);
  const [intervalIn, setIntervalIn] = useState<number | "">(6);
  const [selected, setSelected] = useState<Set<string>>(new Set(["Co-60", "Cs-137", "U-235", "U-238", "Pu-239"]));

  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  const meta = CLASS_META[surveyClass];
  const areaM2 = (acres === "" ? 0 : acres) * ACRE_TO_M2;
  const nmin = meta.nmin;
  const gridSpacingM = nmin > 0 && areaM2 > 0 ? Math.sqrt(areaM2 / nmin) : 0;
  const depthIncrements = maxDepthIn === "" || intervalIn === "" || Number(intervalIn) <= 0
    ? 1
    : Math.max(1, Math.ceil(Number(maxDepthIn) / Number(intervalIn)));
  const totalCores = nmin;
  const totalSamples = totalCores * depthIncrements;

  const chosenNuclides = useMemo(() => SOIL_NUCLIDES.filter(n => selected.has(n.id)), [selected]);
  const withScreen = chosenNuclides.filter(n => n.volumetricScreen_pCi_g !== undefined);
  const withoutScreen = chosenNuclides.filter(n => n.volumetricScreen_pCi_g === undefined);

  return (
    <div className="space-y-5">
      {/* Honesty banner */}
      <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 px-4 py-3 flex items-start gap-2">
        <Info className="w-4 h-4 text-cyan-400 mt-0.5 shrink-0" />
        <p className="text-[11px] text-muted-foreground leading-relaxed">
          <span className="text-cyan-400 font-bold">Planning aid, not a certified soil release determination.</span>{" "}
          Sample counts use the same MARSSIM Class 1/2/3 statistical minimums (N_min) applied elsewhere on this
          platform, extended across acreage (grid spacing) and depth (core intervals). Soil/volumetric limits shown
          are DOE-STD-5400.5 generic screening levels where published — they are a conservative starting point, not
          a site-specific DCGL. Most gamma/beta soil contaminants (Co-60, Cs-137, Ni-63, Sr-90, H-3, C-14) have no
          generic soil screening level; their DCGL must come from site-specific dose modeling (RESRAD or NRC DandD)
          per NUREG-1757 Vol. 2 — this tool will not fabricate a number for those isotopes.
        </p>
      </div>

      {/* Site inputs */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <Ruler className="w-4 h-4 text-cyan-400" />
          <p className="text-sm font-bold text-foreground">Land Area &amp; Depth of Investigation</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Area (acres)</Label>
            <Input type="number" min={0} step="0.1" value={acres} onChange={e => setAcres(e.target.value === "" ? "" : Number(e.target.value))} className="bg-background/50 text-xs h-9 font-mono" />
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Survey Unit Classification</Label>
            <Select value={surveyClass} onValueChange={v => setSurveyClass(v as SurveyClass)}>
              <SelectTrigger className="bg-background/50 text-xs h-9"><SelectValue /></SelectTrigger>
              <SelectContent>
                {(Object.entries(CLASS_META) as [SurveyClass, typeof CLASS_META[SurveyClass]][]).map(([k, m]) => (
                  <SelectItem key={k} value={k}>{m.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Max Expected Depth (in)</Label>
            <Input type="number" min={0} value={maxDepthIn} onChange={e => setMaxDepthIn(e.target.value === "" ? "" : Number(e.target.value))} className="bg-background/50 text-xs h-9 font-mono" />
          </div>
          <div>
            <Label className="text-[10px] font-mono text-muted-foreground uppercase">Sample Interval (in)</Label>
            <Input type="number" min={1} value={intervalIn} onChange={e => setIntervalIn(e.target.value === "" ? "" : Number(e.target.value))} className="bg-background/50 text-xs h-9 font-mono" />
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mt-4">
          {[
            { label: "Area", value: `${(areaM2).toLocaleString(undefined, { maximumFractionDigits: 0 })} m²`, color: "text-foreground" },
            { label: "Min. Sample Locations (N_min)", value: nmin, color: "text-cyan-400" },
            { label: "Grid Spacing", value: gridSpacingM > 0 ? `${gridSpacingM.toFixed(1)} m` : "—", color: "text-foreground" },
            { label: "Depth Increments / Core", value: depthIncrements, color: "text-orange-400" },
            { label: "Total Soil Samples", value: totalSamples, color: "text-primary text-xl" },
          ].map(s => (
            <div key={s.label} className="bg-background/50 rounded-lg p-3 text-center">
              <p className={`font-mono font-bold ${s.color}`}>{s.value}</p>
              <p className="text-[9px] text-muted-foreground mt-0.5">{s.label}</p>
            </div>
          ))}
        </div>
        <p className="text-[10px] text-muted-foreground mt-3">
          Grid spacing = √(Area ÷ N_min) per MARSSIM systematic-grid convention. N_min follows this platform's
          Class 1 (18) / Class 2 &amp; 3 (5) formula-based minimums. Depth increments assume one core per grid
          location, sampled every {intervalIn || "—"}" down to {maxDepthIn || "—"}" — add biased/judgmental
          cores separately for any known hot spots, drains, sumps, or fill zones identified in the HSA.
        </p>
      </div>

      {/* Isotope selection */}
      <div className="bg-card border border-border rounded-xl p-4">
        <div className="flex items-center gap-2 mb-3">
          <ClipboardList className="w-4 h-4 text-cyan-400" />
          <p className="text-sm font-bold text-foreground">Isotopes of Concern</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
          {SOIL_NUCLIDES.map(n => (
            <label key={n.id} className="flex items-center gap-2 text-xs bg-background/40 rounded-lg px-2.5 py-2 border border-border/50 cursor-pointer">
              <Checkbox checked={selected.has(n.id)} onCheckedChange={() => toggle(n.id)} />
              <span className="text-foreground font-mono">{n.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Results table */}
      {chosenNuclides.length > 0 && (
        <div className="bg-card border border-border rounded-xl p-4">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <FileCheck className="w-4 h-4 text-cyan-400" />
              <p className="text-sm font-bold text-foreground">Soil Screening Limits</p>
              <Badge className="text-[9px] bg-cyan-500/10 text-cyan-400 border-cyan-500/20">DOE-STD-5400.5 / NUREG-1757 Vol. 2</Badge>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-[10px] font-mono">
              <thead>
                <tr className="border-b border-border">
                  <th className="text-left py-1.5 text-muted-foreground font-medium">Isotope</th>
                  <th className="text-left py-1.5 text-muted-foreground font-medium">Half-Life</th>
                  <th className="text-right py-1.5 text-muted-foreground font-medium">Generic Soil Screen</th>
                  <th className="text-left py-1.5 text-muted-foreground font-medium">Field Detection Method</th>
                </tr>
              </thead>
              <tbody>
                {withScreen.map(n => (
                  <tr key={n.id} className="border-b border-border/30">
                    <td className="py-2 text-foreground">{n.label}</td>
                    <td className="py-2 text-muted-foreground">{n.halfLife}</td>
                    <td className="py-2 text-right text-cyan-400">{n.volumetricScreen_pCi_g} pCi/g</td>
                    <td className="py-2 text-muted-foreground">{n.detection}</td>
                  </tr>
                ))}
                {withoutScreen.map(n => (
                  <tr key={n.id} className="border-b border-border/30">
                    <td className="py-2 text-foreground">{n.label}</td>
                    <td className="py-2 text-muted-foreground">{n.halfLife}</td>
                    <td className="py-2 text-right text-orange-400">Site-specific only</td>
                    <td className="py-2 text-muted-foreground">{n.detection}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {withoutScreen.length > 0 && (
            <div className="mt-3 pt-3 border-t border-border/50 flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 text-orange-400 mt-0.5 shrink-0" />
              <p className="text-[10px] text-orange-300/90 leading-relaxed">
                {withoutScreen.map(n => n.label).join(", ")} — no DOE-STD-5400.5 generic soil screening level exists
                in this library. NRC accepts generic soil DCGLs only in narrow cases; for most gamma/beta soil
                contamination the site must run RESRAD or NRC DandD dose modeling (NUREG-1757 Vol. 2, Vol. 3 App. A/D)
                using site-specific exposure scenario, depth, and cover assumptions before a numeric limit can be used
                for release decisions.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
