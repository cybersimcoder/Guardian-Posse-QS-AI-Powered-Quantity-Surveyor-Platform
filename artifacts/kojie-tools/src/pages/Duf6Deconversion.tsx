import { useState } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { AlertTriangle, Info, FlaskConical, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}duf6-deconversion-mass-balance`;

/* ── Molar masses (g/mol) ── */
const M_U    = 238.0289;
const M_F    = 18.9984;
const M_O    = 15.999;
const M_H    = 1.008;
const M_UF6  = M_U + 6 * M_F;        // 352.0193
const M_UF4  = M_U + 4 * M_F;        // 314.0225
const M_UO2  = M_U + 2 * M_O;        // 270.0269
const M_U3O8 = 3 * M_U + 8 * M_O;    // 842.0787  (per-U = 280.6929)
const M_HF   = M_H + M_F;            // 20.0064
const M_H2   = 2 * M_H;              // 2.016
const M_H2O  = 2 * M_H + M_O;        // 18.015
const M_O2   = 2 * M_O;              // 31.998

type Route = "UF4" | "UO2" | "U3O8";

/* Per mol UF₆ (= per mol U). Fluorine is conserved: every F not retained in the
   product leaves as HF. UF₄ keeps 4 F (→ 2 HF); full oxide defluorination → 6 HF. */
const ROUTES: Record<Route, {
  label: string; eqn: string; productName: string; productMolMass: number;
  hf: number; h2: number; h2o: number; o2: number;
}> = {
  UF4:  { label: "Reduction to UF₄ (green salt — metal feed)", eqn: "UF₆ + H₂ → UF₄ + 2 HF",
          productName: "UF₄", productMolMass: M_UF4,  hf: 2, h2: 1, h2o: 0, o2: 0 },
  UO2:  { label: "Conversion to UO₂ (ceramic / fuel oxide)",   eqn: "UF₆ + 2 H₂O + H₂ → UO₂ + 6 HF",
          productName: "UO₂", productMolMass: M_UO2,  hf: 6, h2: 1, h2o: 2, o2: 0 },
  U3O8: { label: "Conversion to U₃O₈ (stable disposal oxide)", eqn: "UF₆ + 2 H₂O + H₂ + ⅓ O₂ → ⅓ U₃O₈ + 6 HF",
          productName: "U₃O₈", productMolMass: M_U3O8 / 3, hf: 6, h2: 1, h2o: 2, o2: 1 / 3 },
};

const fmt = (n: number, d = 1): string => {
  if (!isFinite(n)) return "—";
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e6 || abs < 0.001) return n.toExponential(3);
  return n.toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: 0 });
};

export default function Duf6Deconversion() {
  const [mass, setMass]     = useState("");
  const [unit, setUnit]     = useState<"t" | "kg">("t");
  const [route, setRoute]   = useState<Route>("U3O8");

  type Result = {
    molUF6: number; massKg: number;
    uContent: number; product: number; productName: string; eqn: string;
    hf: number; h2: number; h2o: number; o2: number;
  };
  const [result, setResult] = useState<null | Result>(null);
  const [error, setError]   = useState("");

  function calculate() {
    setError(""); setResult(null);
    const massKg = parseFloat(mass) * (unit === "t" ? 1000 : 1);
    if (!massKg || massKg <= 0) { setError("Enter a positive DUF₆ feed mass."); return; }

    const r = ROUTES[route];
    const molUF6 = (massKg * 1000) / M_UF6;          // mol
    const uContent = molUF6 * M_U / 1e6;             // tonnes U
    const product  = molUF6 * r.productMolMass / 1e6; // tonnes product
    const hf  = molUF6 * r.hf  * M_HF  / 1e6;          // tonnes HF
    const h2  = molUF6 * r.h2  * M_H2  / 1e6;          // tonnes H₂
    const h2o = molUF6 * r.h2o * M_H2O / 1e6;          // tonnes H₂O
    const o2  = molUF6 * r.o2  * M_O2  / 1e6;          // tonnes O₂

    setResult({ molUF6, massKg, uContent, product, productName: r.productName, eqn: r.eqn, hf, h2, h2o, o2 });
  }

  const U = (v: number) => unit === "t" ? `${fmt(v, 3)} t` : `${fmt(v * 1000, 1)} kg`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "DUF₆ Deconversion Mass Balance",
        "applicationCategory": "EngineeringApplication",
        "url": canonical,
        "description": "Mass balance for deconverting depleted uranium hexafluoride (DUF₆) to UF₄, UO₂ or U₃O₈, with anhydrous HF byproduct and reagent demand. Fluorine-conservation based.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "DUF₆ Deconversion Mass Balance", "item": canonical },
        ],
      },
      {
        "@type": "FAQPage",
        "mainEntity": [
          { "@type": "Question", "name": "How much HF is produced when DUF₆ is deconverted?", "acceptedAnswer": { "@type": "Answer", "text": "It depends on the route. Reduction to UF₄ (UF₆ + H₂ → UF₄ + 2 HF) liberates only 2 of the 6 fluorines, ≈ 114 kg anhydrous HF per tonne of DUF₆. Full defluorination to an oxide (UO₂ or U₃O₈) liberates all 6 fluorines, ≈ 341 kg HF per tonne. Fluorine is conserved, so the HF mass follows directly from how many fluorines leave the uranium." } },
          { "@type": "Question", "name": "How much uranium is in a tonne of DUF₆?", "acceptedAnswer": { "@type": "Answer", "text": "Uranium is 238.03 / 352.02 = 67.6% of UF₆ by mass, so one tonne of DUF₆ contains about 676 kg of uranium." } },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="DUF₆ Deconversion Mass Balance — Depleted UF₆ → UF₄ / U₃O₈ + HF | Kojie"
        description="Mass balance for deconverting depleted uranium hexafluoride. Choose UF₄, UO₂ or U₃O₈ and get uranium content, product mass, anhydrous HF byproduct and reagent demand per tonne — fluorine-conservation based. Free, browser-only."
        keywords="DUF6 deconversion, depleted uranium hexafluoride, UF6 to UF4, UF6 to U3O8, anhydrous HF byproduct, uranium deconversion mass balance, depleted uranium oxide"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-2xl mx-auto px-4 py-10">
        <div className="mb-6">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <FlaskConical className="w-3 h-3" /> FREE TOOL · NO LOGIN REQUIRED · ENGINEERING THERMOCHEMISTRY
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            DUF₆ Deconversion<br />
            <span className="text-primary">Mass Balance</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Depleted uranium hexafluoride (DUF₆) is deconverted to a stable oxide for disposal, or to UF₄ as
            feed for metal production — recovering valuable anhydrous <strong className="text-foreground">HF</strong> in
            the process. Enter the feed mass and route to get uranium content, product mass, HF byproduct, and reagent demand.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">DUF₆ Feed Mass</Label>
              <Input type="number" min="0" step="any" placeholder="e.g. 1"
                value={mass} onChange={e => setMass(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Mass Unit</Label>
              <Select value={unit} onValueChange={v => setUnit(v as "t" | "kg")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="t">tonnes (t)</SelectItem>
                  <SelectItem value="kg">kilograms (kg)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div>
            <Label className="text-xs text-muted-foreground mb-1 block">Deconversion Route</Label>
            <Select value={route} onValueChange={v => setRoute(v as Route)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="UF4">{ROUTES.UF4.label}</SelectItem>
                <SelectItem value="UO2">{ROUTES.UO2.label}</SelectItem>
                <SelectItem value="U3O8">{ROUTES.U3O8.label}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-2 font-mono">{ROUTES[route].eqn}</p>
          </div>

          {error && (
            <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
              {error}
            </div>
          )}

          <Button onClick={calculate} className="w-full font-semibold">
            Compute Deconversion Mass Balance →
          </Button>
        </div>

        {result && (
          <div className="mt-6 space-y-4">
            <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
              <p className="text-xs font-mono text-primary uppercase tracking-widest mb-1">{result.productName} Product · Anhydrous HF Byproduct</p>
              <div className="flex flex-wrap gap-6 mt-3">
                <div>
                  <div className="text-3xl font-bold text-primary">{U(result.product)}</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">{result.productName}</div>
                </div>
                <div>
                  <div className="text-3xl font-bold text-foreground">{U(result.hf)}</div>
                  <div className="text-[13px] text-muted-foreground uppercase tracking-wider">Anhydrous HF</div>
                </div>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Mass Balance · {result.eqn}</p>
              <Row label="Uranium content" value={U(result.uContent)} highlight />
              <Row label={`${result.productName} product`} value={U(result.product)} />
              <Row label="Anhydrous HF byproduct" value={U(result.hf)} highlight />
              <Row label="Moles UF₆" value={`${fmt(result.molUF6, 0)} mol`} />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Reagent Demand (representative stoichiometry)</p>
              <Row label="Hydrogen (H₂)" value={U(result.h2)} />
              {result.h2o > 0 && <Row label="Water / steam (H₂O)" value={U(result.h2o)} />}
              {result.o2 > 0 && <Row label="Oxygen (O₂, oxidation step)" value={U(result.o2)} />}
            </div>

            <div className="rounded-xl border border-yellow-500/30 bg-yellow-500/10 px-4 py-3 text-xs text-yellow-300 flex gap-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>The HF byproduct is anhydrous hydrogen fluoride — acutely toxic and corrosive. Screen the recovered HF for storage and exposure with the{" "}
                <Link href="/hf-byproduct-hazard-screen" className="underline inline-flex items-center gap-1">HF Byproduct Hazard Screen <ExternalLink className="w-3 h-3" /></Link>.
              </span>
            </div>

            {result.productName === "UF₄" && (
              <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
                <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                <span>UF₄ ("green salt") is the feed for metal production. Size the magnesium/calcium reduction with the{" "}
                  <Link href="/uf4-metallothermic-reduction" className="underline text-primary">UF₄ Metallothermic Reduction calculator</Link>.
                </span>
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                <strong>Basis &amp; honest scope.</strong> Uranium content, product mass and HF byproduct are exact from
                fluorine and mass conservation (U is 67.6% of UF₆; oxide routes liberate all 6 F → ≈ 341 kg HF/t, the UF₄ route
                only 2 F → ≈ 114 kg HF/t). Reagent figures are the canonical balanced-equation stoichiometry; real plants (e.g.
                DOE's Portsmouth and Paducah deconversion facilities) run staged hydrolysis/reduction with excess reagent and
                recover HF as an aqueous or anhydrous product. This is a scoping mass balance, not a process design.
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
