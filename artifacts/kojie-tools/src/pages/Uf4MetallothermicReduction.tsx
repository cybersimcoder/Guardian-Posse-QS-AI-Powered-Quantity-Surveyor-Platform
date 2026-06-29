import { useState } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, Flame, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}uf4-metallothermic-reduction`;

/* ── Molar masses (g/mol) — natural U; enrichment shift is < 0.01 % and ignored for mass balance ── */
const M_U    = 238.0289;
const M_F    = 18.9984;
const M_Mg   = 24.305;
const M_Ca   = 40.078;
const M_UF4  = M_U + 4 * M_F;   // 314.0225
const M_MgF2 = M_Mg + 2 * M_F;  // 62.3018
const M_CaF2 = M_Ca + 2 * M_F;  // 78.0748

/* ── Standard enthalpies of formation, ΔH°f (kJ/mol, solids @ 298 K) ──
   UF4 −1914 · MgF2 −1124.2 · CaF2 −1228 · U/Mg/Ca = 0 (elements)
   Sources: CRC Handbook / NIST-JANAF condensed-phase values. */
const HF_UF4  = -1914.0;
const HF_MgF2 = -1124.2;
const HF_CaF2 = -1228.0;

/* ── Sensible-heat capacities (J/mol·K, 298 K) for a first-order adiabatic estimate ──
   U 27.665 · MgF2 61.6 · CaF2 67.03 (CRC). T-dependence & latent heats excluded. */
const CP_U    = 27.665;
const CP_MgF2 = 61.6;
const CP_CaF2 = 67.03;

const U_MP   = 1132;  // °C, uranium metal melting point
const MGF2_MP = 1263; // °C
const CAF2_MP = 1418; // °C
const NATURAL_ENRICH = 0.711; // wt% U-235 in natural uranium

type Reductant = "Mg" | "Ca";

const fmt = (n: number, d = 2): string => {
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 0.001) return n.toExponential(3);
  return n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
};

export default function Uf4MetallothermicReduction() {
  const [uf4Mass, setUf4Mass]   = useState("");
  const [massUnit, setMassUnit] = useState<"kg" | "g">("kg");
  const [reductant, setReductant] = useState<Reductant>("Mg");
  const [excess, setExcess]     = useState("10");
  const [enrich, setEnrich]     = useState("0.2");
  const [yieldPct, setYieldPct] = useState("98");
  const [preheat, setPreheat]   = useState("25");

  type Result = {
    molUF4: number;
    stoichRed: number; actualRed: number;
    slag: number; slagName: string;
    theoU: number; derbyU: number; u235: number;
    dHperMol: number; dHtotal: number; specificEnergy: number;
    chargeMass: number;
    Tad: number; slagMp: number;
    enrichVal: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error, setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const massG = parseFloat(uf4Mass) * (massUnit === "kg" ? 1000 : 1);
    const ex    = parseFloat(excess);
    const enr   = parseFloat(enrich);
    const yld   = parseFloat(yieldPct);
    const pre   = parseFloat(preheat);
    if (!massG || massG <= 0)            { setError("Enter a positive UF₄ charge mass."); return; }
    if (isNaN(ex) || ex < 0 || ex > 100) { setError("Excess reductant must be 0–100 %."); return; }
    if (isNaN(enr) || enr < 0 || enr > 100) { setError("Enrichment must be 0–100 wt% U-235."); return; }
    if (isNaN(yld) || yld <= 0 || yld > 100) { setError("Yield must be 0–100 %."); return; }
    if (isNaN(pre)) { setError("Enter a valid pre-heat temperature."); return; }

    const molUF4 = massG / M_UF4;
    const M_red  = reductant === "Mg" ? M_Mg : M_Ca;
    const M_slag = reductant === "Mg" ? M_MgF2 : M_CaF2;
    const HF_slag = reductant === "Mg" ? HF_MgF2 : HF_CaF2;
    const CP_slag = reductant === "Mg" ? CP_MgF2 : CP_CaF2;
    const slagMp  = reductant === "Mg" ? MGF2_MP : CAF2_MP;

    // Stoichiometry: UF4 + 2 M → U + 2 MF2
    const stoichRed = 2 * molUF4 * M_red;
    const actualRed = stoichRed * (1 + ex / 100);
    const slag      = 2 * molUF4 * M_slag;
    const theoU     = molUF4 * M_U;
    const derbyU    = theoU * (yld / 100);
    const u235      = derbyU * (enr / 100);

    // Reaction enthalpy from ΔH°f: ΔH = [U + 2·MF2] − [UF4 + 2·M]
    const dHperMol  = (0 + 2 * HF_slag) - (HF_UF4 + 0); // kJ/mol UF4
    const dHtotal   = dHperMol * molUF4;                // kJ
    const chargeMass = massG + stoichRed;               // g (UF4 + stoich reductant)
    const specificEnergy = Math.abs(dHtotal) / (chargeMass / 1000); // kJ/kg

    // First-order adiabatic temperature: ΔT = |ΔH| / Σ n·Cp(products), products per mol UF4 = 1 U + 2 MF2
    const sumNCp = CP_U + 2 * CP_slag;                  // J/(mol·K)
    const dT     = (Math.abs(dHperMol) * 1000) / sumNCp; // K
    const Tad    = pre + dT;                            // °C (rise added to pre-heat)

    setResult({
      molUF4, stoichRed, actualRed, slag,
      slagName: reductant === "Mg" ? "MgF₂" : "CaF₂",
      theoU, derbyU, u235,
      dHperMol, dHtotal, specificEnergy, chargeMass,
      Tad, slagMp, enrichVal: enr,
    });
  }

  const enrichClass = (enr: number) =>
    enr < NATURAL_ENRICH ? "depleted" : enr < 20 ? "leu" : "heu";

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "UF₄ Metallothermic Reduction Calculator",
        "applicationCategory": "EngineeringApplication",
        "url": canonical,
        "description": "Stoichiometry, slag mass, uranium-metal yield, reaction enthalpy and a first-order adiabatic reaction temperature for the magnesium (or calcium) reduction of uranium tetrafluoride (green salt): UF₄ + 2 Mg → U + 2 MgF₂.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "UF₄ Metallothermic Reduction", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How is uranium metal made from uranium tetrafluoride?", "acceptedAnswer": { "@type": "Answer", "text": "Uranium metal is produced by metallothermic (thermite-type) reduction of uranium tetrafluoride — UF₄, the 'green salt' — with magnesium: UF₄ + 2 Mg → U + 2 MgF₂. The reaction is exothermic (≈ −334 kJ per mol UF₄), self-sustaining once initiated in a sealed 'bomb', and yields a molten uranium 'derby' beneath a MgF₂ slag. Calcium can be used instead and releases more heat (≈ −542 kJ/mol)." } },
          { "@type": "Question", "name": "Is depleted uranium a criticality hazard during reduction?", "acceptedAnswer": { "@type": "Answer", "text": "No. Depleted uranium (below the natural 0.711 wt% U-235) is subcritical by composition, so for criticality-safety screening the ANSI/ANS-8.1 mass limits are not triggered. Criticality controls become relevant only at enriched assays; for those, run a single-parameter subcritical screen." } },
          { "@type": "Question", "name": "What is uranium tetrafluoride called?", "acceptedAnswer": { "@type": "Answer", "text": "Uranium tetrafluoride, UF₄, is widely known as 'green salt'. (There is no compound called 'tetrafluoroxide' — the fluoride essential to uranium-metal production is UF₄.)" } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="UF₄ Metallothermic Reduction Calculator — Green Salt → Uranium Metal | Kojie"
        description="Magnesium / calcium reduction of uranium tetrafluoride (UF₄ + 2 Mg → U + 2 MgF₂). Stoichiometric reductant, slag mass, derby yield, reaction enthalpy and adiabatic temperature vs the 1132 °C U melting point. Free, browser-only."
        keywords="UF4 reduction, uranium tetrafluoride, green salt, metallothermic reduction, magnesium reduction uranium, uranium metal production, derby, thermite reduction, depleted uranium metal"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Flame className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED · ENGINEERING THERMOCHEMISTRY
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            UF₄ Metallothermic<br />
            <span className="text-primary">Reduction</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            <strong className="text-foreground">UF₄ + 2 Mg → U + 2 MgF₂.</strong> The magnesium (or calcium)
            reduction of uranium tetrafluoride — "green salt" — to uranium metal. Enter the UF₄ charge to size
            the reductant, slag, and "derby" yield, and to check the reaction's heat against the
            1132 °C uranium melting point.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">UF₄ Charge Mass</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 100"
                value={uf4Mass} onChange={e => setUf4Mass(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Mass Unit</Label>
              <Select value={massUnit} onValueChange={v => setMassUnit(v as "kg" | "g")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="kg">kilograms (kg)</SelectItem>
                  <SelectItem value="g">grams (g)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Reductant</Label>
              <Select value={reductant} onValueChange={v => setReductant(v as Reductant)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Mg">Magnesium (Mg) → MgF₂ slag</SelectItem>
                  <SelectItem value="Ca">Calcium (Ca) → CaF₂ slag</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Excess Reductant (%)</Label>
              <Input type="number" min="0" max="100" step="any" placeholder="e.g. 10"
                value={excess} onChange={e => setExcess(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">U-235 Enrichment (wt%)</Label>
              <Input type="number" min="0" max="100" step="any" placeholder="e.g. 0.2"
                value={enrich} onChange={e => setEnrich(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Derby Yield (%)</Label>
              <Input type="number" min="0" max="100" step="any" placeholder="e.g. 98"
                value={yieldPct} onChange={e => setYieldPct(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Charge Pre-heat (°C)</Label>
              <Input type="number" step="any" placeholder="e.g. 25"
                value={preheat} onChange={e => setPreheat(e.target.value)} />
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Compute Reduction Mass &amp; Energy Balance →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">Uranium Metal Yield (Derby)</p>
              <div className="flex flex-wrap gap-6 mt-3">
                <div>
                  <div className="text-3xl font-bold text-primary">{fmt(result.derbyU / 1000, 3)} kg</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">U metal @ {yieldPct}% yield</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{fmt(result.theoU / 1000, 3)} kg</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Theoretical U</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Stoichiometric Mass Balance · UF₄ + 2 {reductant} → U + 2 {result.slagName}</p>
              <Row label="Moles UF₄ charged" value={`${fmt(result.molUF4, 2)} mol`} />
              <Row label={`Stoichiometric ${reductant} required`} value={`${fmt(result.stoichRed / 1000, 3)} kg`} />
              <Row label={`${reductant} with excess (${excess}%)`} value={`${fmt(result.actualRed / 1000, 3)} kg`} highlight />
              <Row label={`${result.slagName} slag produced`} value={`${fmt(result.slag / 1000, 3)} kg`} />
              <Row label="Total reaction charge (UF₄ + stoich. reductant)" value={`${fmt(result.chargeMass / 1000, 3)} kg`} />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Reaction Energy</p>
              <Row label="Reaction enthalpy ΔH (per mol UF₄)" value={`${fmt(result.dHperMol, 1)} kJ/mol`} />
              <Row label="Total heat released" value={`${fmt(Math.abs(result.dHtotal), 0)} kJ`} highlight />
              <Row label="Specific energy (per kg charge)" value={`${fmt(result.specificEnergy, 0)} kJ/kg`} />
              <Row label="Adiabatic reaction temp (est., from pre-heat)" value={`≈ ${fmt(result.Tad, 0)} °C`} highlight />
              <Row label="Uranium melting point" value={`${U_MP} °C`} />
              <Row label={`${result.slagName} melting point`} value={`${result.slagMp} °C`} />
              <div className={`rounded-xl border px-4 py-3 text-xs flex gap-2 mt-2 ${
                result.Tad > Math.max(U_MP, result.slagMp)
                  ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                  : "border-yellow-500/30 bg-yellow-500/10 text-yellow-300"}`}>
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                {result.Tad > Math.max(U_MP, result.slagMp)
                  ? `Estimated adiabatic temperature exceeds both the uranium (${U_MP} °C) and ${result.slagName} (${result.slagMp} °C) melting points — thermodynamically consistent with a fully molten melt that separates into a dense metal derby beneath a liquid slag. Real bombs lose heat to the liner/crucible, so pre-heating the charge is common practice.`
                  : `Estimated adiabatic temperature is below one or both melting points (U ${U_MP} °C, ${result.slagName} ${result.slagMp} °C). Clean metal/slag separation may not occur without additional pre-heat or a booster — this is the regime where calcium (more exothermic) or charge pre-heating is used.`}
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Fissile Content &amp; Criticality Posture</p>
              <Row label="U-235 in derby" value={`${fmt(result.u235, 3)} g  (${result.enrichVal} wt%)`} />
              {enrichClass(result.enrichVal) === "depleted" && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs text-emerald-300 flex gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span><strong>Depleted uranium ({result.enrichVal} wt% &lt; 0.711% natural).</strong> DU metal is subcritical by composition, so for criticality-safety screening the mass / geometry limits of ANSI/ANS-8.1 are not triggered by this batch. Normal radiological, pyrophoricity, and HF-byproduct controls still apply.</span>
                </div>
              )}
              {enrichClass(result.enrichVal) === "leu" && (
                <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-xs text-yellow-300 flex gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span><strong>Low-enriched uranium ({result.enrichVal} wt%).</strong> A finite critical mass exists; criticality safety depends on mass, geometry, and moderation. Screen the batch against single-parameter subcritical limits before scaling.</span>
                </div>
              )}
              {enrichClass(result.enrichVal) === "heu" && (
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-300 flex gap-2">
                  <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  <span><strong>Highly-enriched uranium ({result.enrichVal} wt% ≥ 20%).</strong> Criticality safety controls are mandatory. Do not handle batch quantities without a documented criticality safety evaluation.</span>
                </div>
              )}
              <Link href="/fissile-mass-criticality-screen" className="inline-flex items-center gap-1 text-xs text-primary hover:underline mt-1">
                <ExternalLink className="w-3 h-3" /> Run the Fissile-Mass Criticality Screen (ANSI/ANS-8.1) →
              </Link>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                <strong>Basis &amp; honest scope.</strong> Stoichiometry and slag mass are exact. Reaction enthalpy uses standard ΔH°f
                (UF₄ −1914, MgF₂ −1124.2, CaF₂ −1228 kJ/mol; CRC / NIST-JANAF condensed phase). The adiabatic temperature is a
                <em> first-order screening estimate</em> — it adds the released enthalpy to the products using their 298 K heat
                capacities (sensible heat only), excluding heat loss to the crucible/liner, temperature-dependent Cp, and latent
                heats of fusion, so the true melt temperature is lower. This is engineering thermochemistry for process scoping,
                not a substitute for a qualified metallurgical design, a HAZOP, or a criticality safety evaluation.
              </span>
            </div>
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
