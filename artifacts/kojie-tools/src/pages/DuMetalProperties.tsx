import { useState } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Shield, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}du-metal-properties`;

const RHO_U  = 19.05;  // g/cm³, alpha-uranium at room temperature
const DENSITIES: Record<string, number> = {
  "Uranium (DU)": 19.05,
  "Tungsten":     19.25,
  "Lead":         11.34,
  "Steel":         7.85,
};

/* Specific activity (Bq/g) from SA = ln2·N_A / (t½ · A) — verifiable isotope constants */
const SA_U238 = 1.2445e4;   // Bq/g
const SA_U235 = 7.997e4;    // Bq/g
const SA_U234 = 2.302e8;    // Bq/g (trace, but dominates total DU activity)
const NATURAL_ENRICH = 0.711;

type Form = "massive" | "plate" | "chips" | "powder";
const FORM_INFO: Record<Form, { label: string; risk: "low" | "moderate" | "high"; note: string }> = {
  massive: { label: "Massive / cast billet", risk: "low",
    note: "Bulk uranium oxidizes slowly in air, forming an adherent oxide film. Pyrophoric risk is low for solid sections, but cut/abraded surfaces expose fresh metal." },
  plate:   { label: "Plate / machined part", risk: "low",
    note: "Similar to massive metal; watch freshly machined faces and edges. Store clean and dry; avoid trapping water against the surface." },
  chips:   { label: "Turnings / chips / swarf", risk: "high",
    note: "Machining turnings have high surface-area-to-volume and are pyrophoric — they can self-heat and ignite. Keep submerged under oil/coolant or inert, store in small quantities, and never let fines accumulate dry." },
  powder:  { label: "Fine powder / fines", risk: "high",
    note: "Finely divided uranium can ignite at or near room temperature on exposure to air. Handle under inert atmosphere, minimize accumulation, and treat as a fire hazard per DOE-HDBK-1081." },
};

const fmt = (n: number, d = 2): string => {
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 0.001) return n.toExponential(3);
  return n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
};

export default function DuMetalProperties() {
  const [mode, setMode]   = useState<"mass" | "volume">("mass");
  const [val, setVal]     = useState("");
  const [area, setArea]   = useState("");
  const [enrich, setEnrich] = useState("0.2");
  const [form, setForm]   = useState<Form>("massive");

  type Result = {
    massKg: number; volCm3: number; thicknessCm: number | null;
    saU238: number; saU235: number; saTotal: number; bqPerG: number;
    enrichVal: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error, setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const v = parseFloat(val);
    const enr = parseFloat(enrich);
    if (!v || v <= 0) { setError("Enter a positive value."); return; }
    if (isNaN(enr) || enr < 0 || enr > 100) { setError("Enrichment must be 0–100 wt% U-235."); return; }

    let massKg: number, volCm3: number;
    if (mode === "mass") { massKg = v; volCm3 = (massKg * 1000) / RHO_U; }
    else                 { volCm3 = v; massKg = (volCm3 * RHO_U) / 1000; }

    let thicknessCm: number | null = null;
    const a = parseFloat(area);
    if (a && a > 0) thicknessCm = volCm3 / a;

    // Mass fractions: U-235 from enrichment, remainder U-238 (U-234 trace handled separately as note)
    const wU235 = enr / 100;
    const wU238 = 1 - wU235;
    const saU238 = wU238 * SA_U238;       // Bq/g contribution
    const saU235 = wU235 * SA_U235;
    const bqPerG = saU238 + saU235;        // Bq/g (U-238 + U-235 only)
    const saTotal = bqPerG * massKg * 1000; // total Bq

    setResult({ massKg, volCm3, thicknessCm, saU238, saU235, saTotal, bqPerG, enrichVal: enr });
  }

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "DU Metal Properties — Shielding & Pyrophoricity",
        "applicationCategory": "EngineeringApplication",
        "url": canonical,
        "description": "Depleted uranium metal properties: density 19.05 g/cm³ mass↔volume and slab thickness, density comparison vs lead/tungsten/steel, U-238/U-235 specific activity, and a pyrophoricity handling screen by physical form.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "DU Metal Properties", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "What is the density of depleted uranium metal?", "acceptedAnswer": { "@type": "Answer", "text": "Alpha-uranium metal has a density of about 19.05 g/cm³ at room temperature — roughly 1.68 times denser than lead (11.34 g/cm³) and close to tungsten (19.25 g/cm³). Its high density is why DU is used as gamma shielding and counterweights." } },
          { "@type": "Question", "name": "Is depleted uranium pyrophoric?", "acceptedAnswer": { "@type": "Answer", "text": "Bulk DU oxidizes slowly and is low-risk, but finely divided uranium — machining turnings, chips and powder — is pyrophoric and can self-heat or ignite at or near room temperature. DOE-HDBK-1081 covers spontaneous heating and pyrophoricity controls for handling and storage." } },
        ],
      },
    ],
  };

  const risk = FORM_INFO[form].risk;
  const riskColor = risk === "high" ? "border-red-500/40 bg-red-500/10 text-red-300"
    : risk === "moderate" ? "border-yellow-500/40 bg-yellow-500/10 text-yellow-300"
    : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300";

  return (
    <>
      <SiteMeta
        title="DU Metal Properties — Density, Shielding & Pyrophoricity | Kojie"
        description="Depleted uranium metal: density 19.05 g/cm³ mass↔volume and slab thickness, density comparison vs lead, tungsten and steel, U-238/U-235 specific activity, and a pyrophoricity handling screen by physical form. Free, browser-only."
        keywords="depleted uranium density, DU metal properties, uranium 19.05 g/cm3, uranium shielding vs lead, uranium pyrophoric, DU specific activity, DOE-HDBK-1081"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Shield className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED · PROPERTIES REFERENCE
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            DU Metal Properties<br />
            <span className="text-primary">Shielding &amp; Pyrophoricity</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Depleted uranium metal is exceptionally dense (<strong className="text-foreground">19.05 g/cm³</strong>),
            making it an effective gamma shield and counterweight — but its fines are pyrophoric. Convert mass↔volume,
            size a slab, compare densities, estimate specific activity, and screen handling risk by physical form.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Input</Label>
              <Select value={mode} onValueChange={v => setMode(v as "mass" | "volume")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="mass">Mass (kg)</SelectItem>
                  <SelectItem value="volume">Volume (cm³)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">{mode === "mass" ? "Mass (kg)" : "Volume (cm³)"}</Label>
              <Input type="number" min="0" step="any" placeholder={mode === "mass" ? "e.g. 10" : "e.g. 525"}
                value={val} onChange={e => setVal(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Plate Area (cm²) — optional, for thickness</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 100"
                value={area} onChange={e => setArea(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">U-235 Enrichment (wt%)</Label>
              <Input type="number" min="0" max="100" step="any" placeholder="e.g. 0.2"
                value={enrich} onChange={e => setEnrich(e.target.value)} />
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Physical Form (pyrophoricity screen)</Label>
            <Select value={form} onValueChange={v => setForm(v as Form)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="massive">{FORM_INFO.massive.label}</SelectItem>
                <SelectItem value="plate">{FORM_INFO.plate.label}</SelectItem>
                <SelectItem value="chips">{FORM_INFO.chips.label}</SelectItem>
                <SelectItem value="powder">{FORM_INFO.powder.label}</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Compute Properties →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <div className="flex flex-wrap gap-6">
                <div>
                  <div className="text-3xl font-bold text-primary">{fmt(result.massKg, 3)} kg</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Mass</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{fmt(result.volCm3, 1)} cm³</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Volume @ 19.05 g/cm³</div>
                </div>
                {result.thicknessCm !== null && (
                  <div>
                    <div className="text-3xl font-bold text-foreground">{fmt(result.thicknessCm, 3)} cm</div>
                    <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Slab thickness</div>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Density Comparison — Same Mass</p>
              {Object.entries(DENSITIES).map(([name, rho]) => {
                const v = (result.massKg * 1000) / rho;
                return <Row key={name} label={`${name} (${rho} g/cm³)`} value={`${fmt(v, 1)} cm³`} highlight={name === "Uranium (DU)"} />;
              })}
              <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2 mt-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                For equal mass, DU occupies ~60% the volume of lead. For equal areal density (g/cm²) a DU slab is ~40% thinner than lead — but exact gamma attenuation depends on the photon energy and each material's mass-attenuation coefficient, so use a proper shielding tool for dose calculations.
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Specific Activity (U-238 + U-235)</p>
              <Row label="U-238 contribution" value={`${fmt(result.saU238, 0)} Bq/g`} />
              <Row label="U-235 contribution" value={`${fmt(result.saU235, 1)} Bq/g`} />
              <Row label="Specific activity (this mix)" value={`${fmt(result.bqPerG / 1000, 2)} kBq/g`} highlight />
              <Row label="Total activity" value={`${fmt(result.saTotal, 0)} Bq  (${fmt(result.saTotal / 3.7e10, 3)} Ci)`} />
              <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2 mt-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                This counts only U-238 and U-235. Real depleted uranium also contains trace U-234, which — despite its tiny mass fraction — contributes substantially to total activity, so measured DU specific activity is typically ~14–15 kBq/g (≈ 0.4 µCi/g). Add daughter ingrowth (Th-234/Pa-234m) for dose assessments.
              </div>
            </div>

            <div className={`rounded-2xl border px-5 py-4 ${riskColor}`}>
              <p className="text-xs font-mono uppercase tracking-widest mb-2 opacity-80">Pyrophoricity Screen — {FORM_INFO[form].label} · {risk.toUpperCase()} risk</p>
              <p className="text-sm leading-relaxed">{FORM_INFO[form].note}</p>
            </div>

            {result.enrichVal < NATURAL_ENRICH ? (
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 flex gap-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span><strong>Depleted ({result.enrichVal} wt% &lt; 0.711% natural):</strong> no criticality-safety concern for screening — DU is subcritical by composition. Controls are radiological, chemical-toxicity, and pyrophoricity, not criticality.</span>
              </div>
            ) : (
              <Link href="/fissile-mass-criticality-screen" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
                <ExternalLink className="w-3 h-3" /> Enrichment ≥ natural — run the Fissile-Mass Criticality Screen →
              </Link>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                <strong>Basis &amp; honest scope.</strong> Density 19.05 g/cm³ (alpha-U, room temperature). Mass/volume/thickness are
                exact. Specific activity uses SA = ln2·N_A/(t½·A) for U-238 (1.24×10⁴ Bq/g) and U-235 (8.0×10⁴ Bq/g); trace U-234 and
                decay-daughter ingrowth are noted but not summed here. The shielding comparison is a density relation, not an
                energy-specific attenuation calculation. Pyrophoricity guidance is qualitative, per DOE-HDBK-1081; it is a screen,
                not a substitute for a fire-hazard analysis or your site's handling procedures.
              </span>
            </div>

            <Link href="/multi-nuclide-shielding" className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <ExternalLink className="w-3 h-3" /> For real gamma attenuation, use the Multi-Nuclide Photon Shielding tool →
            </Link>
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
