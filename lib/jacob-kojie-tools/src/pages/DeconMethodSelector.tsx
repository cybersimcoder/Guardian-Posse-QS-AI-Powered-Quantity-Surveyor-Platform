import { useState } from "react";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useLocation } from "wouter";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { CheckCircle, AlertTriangle, Info, ArrowRight } from "lucide-react";

type Method = {
  name: string;
  achievableDF: [number, number];
  costPerSqft: [number, number];
  wasteType: string;
  alara: string[];
  note?: string;
};

const SUBSTRATES: Record<string, { label: string; depths: { surface: Method[]; nearSurface: Method[]; deep: Method[] } }> = {
  paintedConcrete: {
    label: "Painted concrete (wall or floor)",
    depths: {
      surface: [
        { name: "HEPA vacuum + wet wipe (repeat passes)", achievableDF: [2, 5], costPerSqft: [0.50, 2.00], wasteType: "Class A LLW wipes & PPE", alara: ["Ventilated work area", "Nitrile gloves", "Disposable coveralls"], note: "First pass achieves DF 2–3×; repeat cycles show diminishing returns." },
        { name: "Chemical decontamination foam (citric acid or surfactant)", achievableDF: [5, 20], costPerSqft: [1.50, 4.00], wasteType: "Class A LLW liquid + wipes", alara: ["Chemically resistant gloves", "Eye protection", "Ventilation — fumes possible", "Collect all liquid as LLW"] },
      ],
      nearSurface: [
        { name: "Chemical decontamination + paint stripping (chemical stripper)", achievableDF: [10, 50], costPerSqft: [3.00, 7.00], wasteType: "Class A LLW paint debris + liquid", alara: ["Half-face organic vapor respirator", "Chemical-resistant gloves", "Paint/stripper debris managed as LLW"] },
        { name: "Mechanical paint removal (orbital grinder)", achievableDF: [10, 50], costPerSqft: [2.50, 6.00], wasteType: "Class A LLW paint dust/debris", alara: ["HEPA-filtered containment required", "Respirator — airborne dust", "Air sampling during grinding"] },
      ],
      deep: [
        { name: "Paint stripping + concrete scabbling (1–3 mm depth)", achievableDF: [20, 100], costPerSqft: [8.00, 18.00], wasteType: "Class A LLW concrete rubble", alara: ["HEPA negative-pressure containment", "Supplied-air or PAPR respirator", "Air sampling during scabbling", "Bioassay if H-3 present"] },
      ],
    },
  },
  bareConcrete: {
    label: "Bare/poured concrete (floor or wall)",
    depths: {
      surface: [
        { name: "Wet wipe + chemical decontamination (repeat cycles)", achievableDF: [2, 8], costPerSqft: [1.00, 3.00], wasteType: "Class A LLW wipes + liquid", alara: ["Gloves", "Eye protection", "Ventilation", "Collect all liquid as LLW"] },
      ],
      nearSurface: [
        { name: "Scabbling — mechanical surface removal (3–5 mm per pass)", achievableDF: [10, 60], costPerSqft: [6.00, 14.00], wasteType: "Class A LLW concrete rubble + dust", alara: ["HEPA negative-pressure containment", "Supplied-air or PAPR respirator", "Air monitoring — silica dust + radionuclide airborne", "Bioassay if H-3"] },
        { name: "Hydroblasting (5,000–20,000 psi water)", achievableDF: [5, 40], costPerSqft: [8.00, 20.00], wasteType: "Class A LLW liquid (high volume)", alara: ["Collect all water as liquid LLW", "Eye/face shield from water jets", "Berms and secondary containment required"] },
      ],
      deep: [
        { name: "Scabbling — multi-pass deep removal (5–30 mm)", achievableDF: [50, 200], costPerSqft: [15.00, 35.00], wasteType: "Class A/B LLW concrete rubble", alara: ["Full negative-pressure HEPA enclosure", "Supplied-air respirator only", "Continuous air sampling", "Bioassay program for all workers"] },
        { name: "Concrete floor/section removal (saw-cut demolition)", achievableDF: [200, 9999], costPerSqft: [25.00, 60.00], wasteType: "Class A/B LLW bulk concrete — verify by sampling", alara: ["Full containment", "Structural assessment before demolition", "Debris classified before disposal"], note: "Required DF effectively unlimited for removed material; assess subfloor/slab boundary separately." },
      ],
    },
  },
  stainlessSteel: {
    label: "Stainless steel / metal equipment",
    depths: {
      surface: [
        { name: "Wet wipe + citric acid gel (repeat cycles)", achievableDF: [10, 100], costPerSqft: [1.00, 3.00], wasteType: "Class A LLW wipes + small liquid volume", alara: ["Acid-resistant gloves", "Eye protection"] },
      ],
      nearSurface: [
        { name: "Chemical decontamination gel — extended contact (4–8 h)", achievableDF: [50, 500], costPerSqft: [3.00, 8.00], wasteType: "Class A LLW gel + wipes", alara: ["Chemical-resistant gloves", "Eye protection", "Contain all gel for LLW disposal"] },
        { name: "Surface grinding or bead blasting", achievableDF: [50, 500], costPerSqft: [6.00, 15.00], wasteType: "Class A LLW metal particles/dust", alara: ["HEPA containment", "Respirator", "Eye protection"] },
      ],
      deep: [
        { name: "Electropolishing", achievableDF: [100, 10000], costPerSqft: [20.00, 60.00], wasteType: "Class A LLW spent electrolyte solution", alara: ["Acid electrolyte — chemical protection required", "Electrical safety controls", "Ventilation for hydrogen off-gassing"], note: "Best for high-value equipment release; specialist equipment and contracted service required." },
      ],
    },
  },
  vinylTile: {
    label: "Vinyl tile / sheet vinyl / epoxy floor coating",
    depths: {
      surface: [
        { name: "Wet wipe + steam clean (grout lines)", achievableDF: [2, 10], costPerSqft: [0.50, 2.00], wasteType: "Class A LLW wipes", alara: ["Steam burn protection", "Gloves", "Ventilation"] },
      ],
      nearSurface: [
        { name: "Chemical decontamination (surfactant floor treatment)", achievableDF: [5, 20], costPerSqft: [1.50, 4.00], wasteType: "Class A LLW liquid + wipes", alara: ["Gloves", "Eye protection", "Liquid waste collection"] },
      ],
      deep: [
        { name: "Tile/coating removal + concrete subfloor assessment", achievableDF: [9999, 9999], costPerSqft: [4.00, 10.00], wasteType: "Class A LLW tile + adhesive debris", alara: ["Adhesive fumes — ventilation required", "Gloves", "Confirm concrete subfloor is below DCGL_W before release"], note: "Surface layer DF is unlimited after removal — assess concrete subfloor separately per bare concrete methods." },
      ],
    },
  },
};

const DEPTH_LABELS: Record<string, string> = {
  surface: "Surface contamination — recent spill or transfer, <6 months of use",
  nearSurface: "Near-surface bound — contamination present >6 months, no coring performed",
  deep: "Deep penetration — confirmed by coring, or long-term H-3/tritium use suspected",
};

function dfLabel(df: [number, number]): string {
  if (df[1] >= 9000) return "Unlimited (surface layer removed)";
  return `${df[0]}× – ${df[1]}×`;
}

function MethodCard({ method, requiredDf, isPrimary }: { method: Method; requiredDf: number; isPrimary: boolean }) {
  const achievable = method.achievableDF[1] >= 9000 || method.achievableDF[1] >= requiredDf * 0.9;
  return (
    <div className={`rounded-xl border p-5 space-y-4 ${isPrimary ? "border-primary/40 bg-primary/5" : "border-border bg-card"}`}>
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <span className={`text-[13px] font-mono uppercase tracking-widest ${isPrimary ? "text-primary" : "text-muted-foreground"}`}>
            {isPrimary ? "Recommended Method" : "Escalation Method"}
          </span>
          <h3 className="text-base font-semibold text-foreground mt-0.5 leading-snug">{method.name}</h3>
        </div>
        {achievable
          ? <span className="shrink-0 flex items-center gap-1 text-xs text-green-400 bg-green-400/10 border border-green-400/20 rounded-full px-2.5 py-1"><CheckCircle className="w-3 h-3" /> DF achievable</span>
          : <span className="shrink-0 flex items-center gap-1 text-xs text-yellow-400 bg-yellow-400/10 border border-yellow-400/20 rounded-full px-2.5 py-1"><AlertTriangle className="w-3 h-3" /> May be marginal</span>
        }
      </div>
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-mono">Achievable DF</p>
          <p className="text-sm font-bold text-foreground">{dfLabel(method.achievableDF)}</p>
        </div>
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-mono">Cost / sqft</p>
          <p className="text-sm font-bold text-foreground">${method.costPerSqft[0].toFixed(2)}–${method.costPerSqft[1].toFixed(2)}</p>
        </div>
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground uppercase tracking-wide font-mono">Waste</p>
          <p className="text-xs font-medium text-foreground leading-tight">{method.wasteType}</p>
        </div>
      </div>
      <div>
        <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider mb-1.5">ALARA Controls</p>
        <ul className="space-y-0.5">
          {method.alara.map((a, i) => (
            <li key={i} className="flex items-start gap-2 text-xs text-muted-foreground">
              <span className="text-primary mt-0.5">·</span> {a}
            </li>
          ))}
        </ul>
      </div>
      {method.note && (
        <p className="text-xs text-muted-foreground italic border-t border-border pt-3">{method.note}</p>
      )}
    </div>
  );
}

export default function DeconMethodSelector() {
  const [substrate, setSubstrate] = useState<string>("");
  const [requiredDfStr, setRequiredDfStr] = useState<string>("");
  const [depth, setDepth] = useState<"surface" | "nearSurface" | "deep">("surface");
  const [result, setResult] = useState<{ primary: Method; fallback?: Method } | null>(null);
  const [, navigate] = useLocation();

  function calculate() {
    const df = parseFloat(requiredDfStr);
    if (!substrate || isNaN(df) || df < 1) return;
    const methods = SUBSTRATES[substrate].depths[depth];
    const suitable = methods.filter(m => m.achievableDF[1] >= df * 0.9 || m.achievableDF[1] >= 9000);
    if (suitable.length === 0) {
      setResult({ primary: methods[methods.length - 1] });
    } else {
      setResult({ primary: suitable[0], fallback: suitable.length > 1 ? suitable[1] : undefined });
    }
  }

  const requiredDf = parseFloat(requiredDfStr);
  const canCalculate = !!substrate && !isNaN(requiredDf) && requiredDf >= 1;

  return (
    <>
      <SiteMeta
        title="Decontamination Method Selector — Required DF by Substrate | Kojie"
        description="Licensed nuclear decontamination method selector. Enter your substrate and required decontamination factor (DF) from the Hot Spot Evaluator to get the recommended technique with achievable DF range, cost per sqft, waste type, and ALARA controls."
        keywords="nuclear decontamination method, decontamination factor DF, concrete scabbling nuclear, HEPA decontamination nuclear, nuclear decon method selector, DF calculator nuclear, MARSSIM remediation"
        canonical="https://kojie.works/kojie-tools/decon-method-selector"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Decontamination Method Selector",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering / Radiation Protection",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Free nuclear decontamination method selector that recommends the appropriate technique based on substrate type and required decontamination factor (DF). Covers painted concrete, bare concrete, stainless steel, and vinyl tile with achievable DF ranges and cost estimates.",
            "url": "https://kojie.works/kojie-tools/decon-method-selector",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Decon Method Selector", "item": "https://kojie.works/kojie-tools/decon-method-selector" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "How is the required decontamination factor calculated?",
                "acceptedAnswer": { "@type": "Answer", "text": "The required decontamination factor (DF) = C_measured / DCGL_W. A measurement of 22,000 dpm/100cm² against a C-14 DCGL_W of 5,000 dpm/100cm² requires DF = 4.4. The Hot Spot Evaluator calculates this automatically from your survey data." }
              },
              {
                "@type": "Question",
                "name": "What decontamination method works best for C-14 contaminated concrete?",
                "acceptedAnswer": { "@type": "Answer", "text": "For surface contamination on bare concrete, wet wiping with chemical agents achieves DF 2–8×. For near-surface penetration, scabbling (3–5 mm removal) achieves DF 10–60×. For deep penetration confirmed by coring, multi-pass scabbling or hydroblasting achieves DF 50–200×. Complete concrete removal is used when required DF exceeds 200× or penetration depth exceeds practical scabbling range." }
              },
              {
                "@type": "Question",
                "name": "Why is H-3 decontamination different from C-14?",
                "acceptedAnswer": { "@type": "Answer", "text": "Tritium (H-3) migrates as tritiated water vapor into concrete, creating deep contamination that surface wiping cannot access. Wet decontamination of H-3 areas also generates HTO vapor — an internal dose hazard — requiring respiratory protection and post-activity bioassay for all workers. If H-3 has been present for years, deep concrete penetration must be assumed until coring confirms otherwise." }
              }
            ]
          }
        ]}
      />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12 space-y-10">
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <CheckCircle className="w-3.5 h-3.5" /> Licensed Calculator Bundle
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Decontamination<br />
            <span className="text-primary">Method Selector</span>
          </h1>
          <p className="text-muted-foreground leading-relaxed max-w-2xl text-sm">
            Enter your substrate and required DF from the{" "}
            <button onClick={() => navigate("/hotspot-evaluator")} className="text-primary underline underline-offset-2 hover:no-underline">
              Hot Spot Evaluator
            </button>{" "}
            to get the recommended decontamination method with achievable DF range, cost per sqft, and ALARA controls.
          </p>
        </div>

        <div className="space-y-6 p-6 rounded-xl border border-border bg-card">
          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">Surface Substrate</Label>
            <Select value={substrate} onValueChange={setSubstrate}>
              <SelectTrigger className="bg-background border-border">
                <SelectValue placeholder="Select substrate type…" />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(SUBSTRATES).map(([key, val]) => (
                  <SelectItem key={key} value={key}>{val.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold text-foreground">
              Required DF
              <span className="ml-2 text-xs font-normal text-muted-foreground">(C_measured ÷ DCGL_W)</span>
            </Label>
            <Input
              type="number"
              min="1"
              step="0.1"
              placeholder="e.g. 4.4"
              value={requiredDfStr}
              onChange={e => setRequiredDfStr(e.target.value)}
              className="bg-background border-border max-w-xs"
            />
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-semibold text-foreground">Estimated Contamination Depth</Label>
            <RadioGroup value={depth} onValueChange={v => setDepth(v as "surface" | "nearSurface" | "deep")} className="space-y-2">
              {Object.entries(DEPTH_LABELS).map(([key, label]) => (
                <div key={key} className="flex items-start gap-3">
                  <RadioGroupItem value={key} id={`depth-${key}`} className="mt-0.5" />
                  <Label htmlFor={`depth-${key}`} className="text-sm text-muted-foreground leading-snug cursor-pointer font-normal">{label}</Label>
                </div>
              ))}
            </RadioGroup>
          </div>

          <Button onClick={calculate} disabled={!canCalculate} className="w-full sm:w-auto bg-primary hover:bg-primary/90 text-primary-foreground">
            Recommend Method <ArrowRight className="ml-2 w-4 h-4" />
          </Button>
        </div>

        {result && (
          <div className="space-y-4">
            <MethodCard method={result.primary} requiredDf={requiredDf} isPrimary />
            {result.fallback && (
              <>
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider px-1">
                  If primary method is insufficient after confirmatory measurement:
                </p>
                <MethodCard method={result.fallback} requiredDf={requiredDf} isPrimary={false} />
              </>
            )}

            <div className="flex gap-2 text-xs text-muted-foreground bg-muted/30 border border-border rounded-lg p-3">
              <Info className="w-4 h-4 shrink-0 mt-0.5 text-primary" />
              <span>DF ranges are typical values from published NRC data and industry practice. Site-specific results vary with contamination age, substrate porosity, and technique. All decon activities must be documented per NUREG-1757 Vol. 1 §4.3 with pre- and post-measurement data.</span>
            </div>

            <div className="bg-primary/5 border border-primary/20 rounded-xl p-5 space-y-2">
              <p className="text-sm font-semibold text-foreground">Read the full decontamination methods guide</p>
              <p className="text-xs text-muted-foreground">Substrate-by-substrate DF reference, concrete coring decision criteria, hydroblasting vs. scabbling trade-off, and FSS report documentation requirements.</p>
              <button
                onClick={() => navigate("/blog/nuclear-decontamination-methods-df-guide")}
                className="text-sm text-primary font-medium hover:underline"
              >
                Decontamination Methods Guide →
              </button>
            </div>
            <NuclearAIPanel
              calculator="decon-method-selector"
              inputs={{ substrate, requiredDF: requiredDf, contaminationDepth: depth }}
              outputs={{ recommendedMethod: result.primary.name, achievableDF_range: result.primary.achievableDF, costPerSqft_range: result.primary.costPerSqft, wasteType: result.primary.wasteType }}
            />
          </div>
        )}
      </div>
    </>
  );
}
