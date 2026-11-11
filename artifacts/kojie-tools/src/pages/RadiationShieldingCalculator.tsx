import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import RegGuideCallout from "@/components/RegGuideCallout";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, ShieldCheck } from "lucide-react";
import NuclearAIPanel from "@/components/NuclearAIPanel";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}radiation-shielding-calculator`;

type IsotopeData = { label: string; energy: string; hvlPb: number; hvlConcrete: number; hvlSteel: number; hvlWater: number };

const ISOTOPES: IsotopeData[] = [
  { label: "Co-60",   energy: "1.17/1.33 MeV",  hvlPb: 1.00, hvlConcrete: 6.70, hvlSteel: 2.00, hvlWater: 10.30 },
  { label: "Cs-137",  energy: "0.662 MeV",       hvlPb: 0.65, hvlConcrete: 4.80, hvlSteel: 1.60, hvlWater:  7.90 },
  { label: "I-131",   energy: "0.364 MeV",       hvlPb: 0.25, hvlConcrete: 3.80, hvlSteel: 1.40, hvlWater:  7.00 },
  { label: "Tc-99m",  energy: "0.140 MeV",       hvlPb: 0.03, hvlConcrete: 2.20, hvlSteel: 0.70, hvlWater:  4.10 },
  { label: "Am-241",  energy: "0.060 MeV",       hvlPb: 0.01, hvlConcrete: 1.70, hvlSteel: 0.30, hvlWater:  2.90 },
  { label: "Ra-226",  energy: "~1.2 MeV avg",    hvlPb: 1.20, hvlConcrete: 7.20, hvlSteel: 2.10, hvlWater: 11.00 },
  { label: "Ir-192",  energy: "0.317/0.468 MeV", hvlPb: 0.60, hvlConcrete: 4.20, hvlSteel: 1.50, hvlWater:  6.80 },
  { label: "Au-198",  energy: "0.412 MeV",       hvlPb: 0.33, hvlConcrete: 4.00, hvlSteel: 1.45, hvlWater:  7.20 },
  { label: "Se-75",   energy: "0.136/0.265 MeV", hvlPb: 0.15, hvlConcrete: 2.80, hvlSteel: 0.90, hvlWater:  5.50 },
  { label: "Yb-169",  energy: "0.063/0.177 MeV", hvlPb: 0.04, hvlConcrete: 2.00, hvlSteel: 0.60, hvlWater:  4.00 },
];

type Material = { key: string; label: string; hvlKey: keyof IsotopeData; density: string };

const MATERIALS: Material[] = [
  { key: "lead",     label: "Lead (Pb)",             hvlKey: "hvlPb",       density: "11.34 g/cm³" },
  { key: "concrete", label: "Concrete (ordinary)",   hvlKey: "hvlConcrete", density: "2.35 g/cm³" },
  { key: "steel",    label: "Steel",                 hvlKey: "hvlSteel",    density: "7.87 g/cm³" },
  { key: "water",    label: "Water",                 hvlKey: "hvlWater",    density: "1.00 g/cm³" },
];

const TVL_FACTOR = Math.log10(2) * Math.log2(10); // = 1/(log10(2)) = 3.3219

export default function RadiationShieldingCalculator() {
  const [isotope,   setIsotope]   = useState("Cs-137");
  const [matKey,    setMatKey]    = useState("lead");
  const [sourceRem, setSourceRem] = useState("");
  const [targetRem, setTargetRem] = useState("");

  type Result = {
    hvl: number; tvl: number; atten: number; hvlCount: number; tvlCount: number;
    thicknessCm: number; thicknessIn: number; isotope: IsotopeData; mat: Material;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error,  setError]  = useState("");

  function calculate() {
    setError(""); setResult(null);
    const src = parseFloat(sourceRem);
    const tgt = parseFloat(targetRem);
    if (!src || src <= 0)    { setError("Enter a positive source dose rate."); return; }
    if (!tgt || tgt <= 0)    { setError("Enter a positive target dose rate."); return; }
    if (tgt >= src)           { setError("Target dose rate must be less than source dose rate."); return; }

    const iso = ISOTOPES.find(i => i.label === isotope)!;
    const mat = MATERIALS.find(m => m.key === matKey)!;
    const hvl = iso[mat.hvlKey] as number;
    const tvl = hvl * (Math.log(10) / Math.log(2));

    const atten      = tgt / src;                    // transmission fraction
    const hvlCount   = Math.log2(1 / atten);         // number of HVLs needed
    const tvlCount   = Math.log10(1 / atten);        // number of TVLs needed
    const thicknessCm = hvlCount * hvl;
    const thicknessIn = thicknessCm / 2.54;

    setResult({ hvl, tvl, atten, hvlCount, tvlCount, thicknessCm, thicknessIn, isotope: iso, mat });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Radiation Shielding Calculator (HVL/TVL)",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate radiation shielding thickness using the HVL/TVL method for gamma emitters. Covers Co-60, Cs-137, I-131, Tc-99m, Am-241, Ir-192 and more — lead, concrete, steel, water shields.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Radiation Shielding Calculator", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How do you calculate radiation shielding thickness?", "acceptedAnswer": { "@type": "Answer", "text": "The HVL (half-value layer) method: determine the attenuation factor needed (source dose rate ÷ target dose rate), calculate number of HVLs = log₂(attenuation factor), multiply by HVL thickness for the shield material. Thickness = number of HVLs × HVL thickness. For example, Cs-137 through lead with 0.65 cm HVL — to reduce dose by factor of 100, you need log₂(100) = 6.64 HVLs × 0.65 cm = 4.3 cm of lead." } },
          { "@type": "Question", "name": "What is the difference between HVL and TVL?", "acceptedAnswer": { "@type": "Answer", "text": "HVL (Half-Value Layer) is the thickness of shield material that reduces radiation intensity by 50%. TVL (Tenth-Value Layer) is the thickness that reduces intensity by 90% (factor of 10). TVL = 3.322 × HVL. TVL is commonly used in industrial radiography and radiation therapy shielding design because the factor-of-10 reduction maps intuitively to log-scale attenuation calculations." } },
          { "@type": "Question", "name": "How much lead do I need to shield Cs-137?", "acceptedAnswer": { "@type": "Answer", "text": "The HVL of Cs-137 in lead is approximately 0.65 cm. To reduce Cs-137 dose rate by a factor of 10 (one TVL), you need approximately 2.2 cm (0.87 inches) of lead. To reduce by 100 (two TVLs), approximately 4.3 cm (1.7 inches). To reduce by 1,000, approximately 6.5 cm (2.6 inches) of lead." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Radiation Shielding Calculator (HVL/TVL) | Kojie"
        description="Calculate gamma shielding thickness (lead, concrete, steel, water) using HVL/TVL method for Co-60, Cs-137, I-131, Ir-192, Am-241 and more. Part of the commercially licensed calculator bundle."
        keywords="radiation shielding calculator, HVL calculator, TVL shielding, gamma shielding calculator, lead shielding thickness, nuclear shielding calculation"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <ShieldCheck className="w-3 h-3" /> LICENSED CALCULATOR BUNDLE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Radiation Shielding<br />
            <span className="text-primary">Calculator</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            HVL/TVL method for gamma shielding. Enter source and target dose rates to calculate
            required shield thickness in lead, concrete, steel, or water for common nuclear isotopes.
          </p>
        </div>

        <RegGuideCallout
          blogSlug="gamma-shielding-hvl-nuclear-dd"
          title="Gamma Shielding HVL/TVL: How NCRP 151 and 10 CFR 20 Drive Shielding Design in Nuclear D&D"
          citation="NCRP 151 / 10 CFR 20 / NUREG-6850"
        />

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Isotope</Label>
              <Select value={isotope} onValueChange={setIsotope}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {ISOTOPES.map(i => (
                    <SelectItem key={i.label} value={i.label}>{i.label} ({i.energy})</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Shield Material</Label>
              <Select value={matKey} onValueChange={setMatKey}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {MATERIALS.map(m => (
                    <SelectItem key={m.key} value={m.key}>{m.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Unshielded Dose Rate (mrem/hr)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 1000"
                value={sourceRem} onChange={e => setSourceRem(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">At the point of interest without shielding.</p>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Target Dose Rate (mrem/hr)</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 2"
                value={targetRem} onChange={e => setTargetRem(e.target.value)} />
              <p className="text-[13px] text-muted-foreground mt-1">2 mrem/hr = NRC controlled area limit · 0.05 = public area goal.</p>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Calculate Shield Thickness →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Required Shield</p>
              <div className="flex flex-wrap gap-8">
                <div>
                  <div className="text-3xl font-bold text-primary">{result.thicknessCm.toFixed(2)} cm</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">{result.mat.label}</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{result.thicknessIn.toFixed(3)} in</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">inches</div>
                </div>
                <div>
                  <div className="text-2xl font-bold text-foreground">{result.hvlCount.toFixed(2)} HVL</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">{result.tvlCount.toFixed(2)} TVL</div>
                </div>
              </div>
              <p className="text-xs text-muted-foreground mt-3">
                Reduces {sourceRem} mrem/hr to {targetRem} mrem/hr — attenuation factor × {(1 / result.atten).toFixed(0)}
              </p>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Material Properties — {result.isotope.label} in {result.mat.label}</p>
              <Row label="HVL (half-value layer)"      value={`${result.hvl.toFixed(3)} cm`} />
              <Row label="TVL (tenth-value layer)"     value={`${result.tvl.toFixed(3)} cm`} />
              <Row label="Material density"            value={result.mat.density} />
              <Row label="Required HVLs"               value={`log₂(${(1/result.atten).toFixed(1)}) = ${result.hvlCount.toFixed(3)}`} />
              <Row label="Required shield thickness"   value={`${result.hvlCount.toFixed(3)} × ${result.hvl.toFixed(3)} cm = ${result.thicknessCm.toFixed(3)} cm`} highlight />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">{result.isotope.label} HVL in All Materials</p>
              {MATERIALS.map(m => {
                const h = result.isotope[m.hvlKey] as number;
                const t = result.hvlCount * h;
                return (
                  <div key={m.key} className={`flex justify-between text-sm py-1.5 border-b border-border/30 last:border-0 ${m.key === matKey ? "text-primary font-semibold" : ""}`}>
                    <span>{m.label}</span>
                    <span>{t.toFixed(2)} cm ({(t/2.54).toFixed(2)} in)</span>
                  </div>
                );
              })}
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              HVL values from NCRP Report No. 49 and IAEA Safety Reports. Point-source approximation — does not account for buildup factor, scatter, or source geometry. For structural shielding design, consult NCRP 151 and a qualified medical/health physicist.
            </div>
            <NuclearAIPanel
              calculator="radiation-shielding"
              inputs={{ isotope, material: matKey, sourceDoseRate_mremHr: sourceRem, targetDoseRate_mremHr: targetRem }}
              outputs={{ requiredThickness_cm: result.thicknessCm.toFixed(2), thicknessIn: result.thicknessIn.toFixed(3), halfValueLayers: result.hvlCount.toFixed(2), material: result.mat.label }}
            />
          </div>
        )}
      </div>
    </>
  );
}

function Row({ label, value, highlight }: { label: string; value: string; highlight?: boolean }) {
  return (
    <div className="flex justify-between text-sm gap-4">
      <span className="text-muted-foreground shrink-0">{label}</span>
      <span className={`font-semibold text-right ${highlight ? "text-primary" : "text-foreground"}`}>{value}</span>
    </div>
  );
}
