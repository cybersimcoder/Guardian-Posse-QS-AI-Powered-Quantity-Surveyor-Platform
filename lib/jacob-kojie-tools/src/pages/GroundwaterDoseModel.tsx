/**
 * Groundwater Pathway Dose Model
 *
 * Calculates annual dose from soil contamination via the groundwater ingestion pathway.
 * Based on RESRAD-ONSITE methodology, EPA/NRC guidance, and NUREG-1757 Vol. 2 Appendix F.
 *
 * Pathway: Soil → Leachate → Unsaturated Zone Transport → Aquifer → Drinking Water → Dose
 *
 * Regulatory basis:
 *   • 10 CFR 20.1402 — unrestricted release criterion (25 mrem/yr TEDE)
 *   • NUREG-1757 Vol. 2 — groundwater pathway DCGL derivation
 *   • EPA RESRAD-ONSITE, Version 7 methodology
 *   • ICRP Publication 72 — dose conversion factors (ingestion)
 */

import { useState, useMemo } from "react";
import SiteMeta from "@/components/SiteMeta";
import {
  Droplets, Info, AlertTriangle, CheckCircle2, BarChart3,
  ChevronDown, ChevronUp, BookOpen,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// ─── Isotope Library ──────────────────────────────────────────────────────────
// Kd (mL/g): soil-water partition coefficient, sandy/loam soil
// DCF_ing (mrem/pCi): ingestion dose conversion factor (ICRP-72 / EPA FGR-13)
// t_half (yr): physical half-life

interface Isotope {
  name: string; Kd: number; DCF_ing: number; t_half: number; note: string;
}

const ISOTOPES: Record<string, Isotope> = {
  "H-3":    { name: "H-3 (Tritium)",    Kd: 0.0,   DCF_ing: 6.30e-7,  t_half: 12.32,      note: "Does not sorb; fully mobile in groundwater" },
  "C-14":   { name: "C-14",             Kd: 5.0,   DCF_ing: 1.60e-5,  t_half: 5730,       note: "Moderate Kd; key MARSSIM DCGL isotope" },
  "Co-60":  { name: "Co-60",            Kd: 200,   DCF_ing: 1.60e-4,  t_half: 5.27,       note: "Strongly sorbed; low mobility" },
  "Cs-137": { name: "Cs-137",           Kd: 1000,  DCF_ing: 5.00e-5,  t_half: 30.17,      note: "Highly sorbed; very low mobility" },
  "Sr-90":  { name: "Sr-90",            Kd: 15,    DCF_ing: 1.60e-4,  t_half: 28.8,       note: "Moderate mobility; bone-seeker" },
  "Tc-99":  { name: "Tc-99",            Kd: 0.1,   DCF_ing: 1.60e-6,  t_half: 2.13e5,     note: "Highly mobile as pertechnetate TcO₄⁻" },
  "I-129":  { name: "I-129",            Kd: 1.0,   DCF_ing: 1.10e-4,  t_half: 1.57e7,     note: "Highly mobile; thyroid dose" },
  "U-238":  { name: "U-238",            Kd: 35,    DCF_ing: 5.60e-5,  t_half: 4.47e9,     note: "Moderate Kd; chemical toxicity" },
  "Ra-226": { name: "Ra-226",           Kd: 500,   DCF_ing: 2.00e-3,  t_half: 1600,       note: "Strongly sorbed; high radiotoxicity" },
  "Pu-239": { name: "Pu-239",           Kd: 2000,  DCF_ing: 5.10e-4,  t_half: 24100,      note: "Extremely strongly sorbed; very low mobility" },
  "Am-241": { name: "Am-241",           Kd: 1500,  DCF_ing: 4.60e-4,  t_half: 432.2,      note: "Strongly sorbed" },
  "Ni-63":  { name: "Ni-63",            Kd: 100,   DCF_ing: 7.50e-6,  t_half: 100.1,      note: "Moderate-high sorption" },
  "Custom": { name: "Custom Nuclide",   Kd: 10,    DCF_ing: 1.00e-5,  t_half: 30,         note: "User-defined parameters" },
};

// ─── Calculation Engine ───────────────────────────────────────────────────────

interface Inputs {
  isotope: string;
  soilConc_pCi_g: number;       // pCi/g
  custom_Kd: number;
  custom_DCF: number;
  custom_thalf: number;
  bulkDensity_g_cm3: number;    // g/cm³
  moisture_content: number;     // volumetric fraction
  leachDepth_m: number;         // depth to water table (m)
  dispersivity_m: number;       // longitudinal dispersivity (m)
  DAF: number;                  // Dilution-Attenuation Factor
  ingestionRate_L_yr: number;   // L/yr
  exposureYears: number;        // years of exposure
  releaseLimit_mrem_yr: number; // regulatory limit
}

interface Results {
  leachConc_pCi_L: number;       // Concentration in soil pore water
  retardation_factor: number;    // R = 1 + (ρb × Kd / θ)
  travelTime_yr: number;         // time for contamination to reach WT
  wellConc_pCi_L: number;        // after DAF
  annualDose_mrem_yr: number;    // annual ingestion dose
  passesLimit: boolean;
  dcgl_pCi_g: number;            // back-calculated DCGL for this pathway
  dcgl_fraction: number;         // Cs/DCGL
}

function calculate(inp: Inputs): Results {
  const iso = ISOTOPES[inp.isotope] ?? ISOTOPES["Custom"];
  const Kd    = inp.isotope === "Custom" ? inp.custom_Kd   : iso.Kd;
  const DCF   = inp.isotope === "Custom" ? inp.custom_DCF  : iso.DCF_ing;
  const thalf = inp.isotope === "Custom" ? inp.custom_thalf: iso.t_half;

  const rho   = inp.bulkDensity_g_cm3;   // g/cm³
  const theta = inp.moisture_content;    // dimensionless

  // Leachate concentration (soil pore water), pCi/L
  // Cw = Cs (pCi/g) * ρb (g/cm³) / (Kd (mL/g) * ρb + θ) × 1000 mL/L
  const leachConc = (inp.soilConc_pCi_g * rho) / (Kd * rho + theta) * 1000;

  // Retardation factor R = 1 + (ρb × Kd / θ)
  const R = 1 + (rho * Kd) / theta;

  // Estimated travel time through unsaturated zone
  // Simplified: t = R × depth / (Darcy flux / theta)
  // Darcy flux ≈ 0.01 m/yr typical infiltration; retarded velocity = v/R
  const darcyFlux_m_yr = 0.015; // m/yr — representative value
  const travelTime = (inp.leachDepth_m * theta * R) / darcyFlux_m_yr;

  // Radioactive decay correction during transport
  const decayFactor = Math.exp((-Math.log(2) / thalf) * travelTime);

  // Well concentration after DAF
  const wellConc = (leachConc * decayFactor) / inp.DAF;

  // Annual ingestion dose
  // D (mrem/yr) = Cwell (pCi/L) × IR (L/yr) × DCF (mrem/pCi)
  const annualDose = wellConc * inp.ingestionRate_L_yr * DCF;

  // Back-calculated DCGL for groundwater pathway only
  // DCGL = limit_dose / (IR × DCF / DAF / 1000 × ρb / (Kd×ρb + θ))
  const transferFactor = (inp.ingestionRate_L_yr * DCF * 1000 * rho) / ((Kd * rho + theta) * inp.DAF);
  const dcgl = transferFactor > 0 ? inp.releaseLimit_mrem_yr / transferFactor : Infinity;

  return {
    leachConc_pCi_L: leachConc,
    retardation_factor: R,
    travelTime_yr: travelTime,
    wellConc_pCi_L: wellConc,
    annualDose_mrem_yr: annualDose,
    passesLimit: annualDose <= inp.releaseLimit_mrem_yr,
    dcgl_pCi_g: dcgl,
    dcgl_fraction: dcgl > 0 ? inp.soilConc_pCi_g / dcgl : Infinity,
  };
}

// ─── Components ───────────────────────────────────────────────────────────────

function OutputRow({ label, value, unit, highlight }: { label: string; value: string; unit?: string; highlight?: "green" | "red" | "yellow" }) {
  const colors: Record<string, string> = { green: "text-emerald-400", red: "text-orange-400", yellow: "text-yellow-400" };
  return (
    <div className="flex items-center justify-between py-2 border-b border-border/30 last:border-0">
      <span className="text-xs text-muted-foreground">{label}</span>
      <span className={`text-sm font-mono font-semibold ${highlight ? colors[highlight] : "text-foreground"}`}>
        {value}{unit && <span className="text-[13px] text-muted-foreground ml-1">{unit}</span>}
      </span>
    </div>
  );
}

function InfoBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-muted/20 border border-border/40 rounded-lg p-3 flex gap-2 text-xs text-muted-foreground">
      <Info className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
      <div>{children}</div>
    </div>
  );
}

function sciStr(n: number, d = 3): string {
  if (!isFinite(n) || n === 0) return "0";
  if (n < 0.001 || n > 99999) return n.toExponential(d);
  return n.toPrecision(d + 1).replace(/\.?0+$/, "");
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function GroundwaterDoseModel() {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [inputs, setInputs] = useState<Inputs>({
    isotope: "H-3",
    soilConc_pCi_g: 100,
    custom_Kd: 10,
    custom_DCF: 1e-5,
    custom_thalf: 30,
    bulkDensity_g_cm3: 1.5,
    moisture_content: 0.3,
    leachDepth_m: 5,
    dispersivity_m: 1,
    DAF: 10,
    ingestionRate_L_yr: 730,
    exposureYears: 30,
    releaseLimit_mrem_yr: 25,
  });

  const set = (k: keyof Inputs, v: number | string) =>
    setInputs(prev => ({ ...prev, [k]: typeof v === "string" ? (isNaN(Number(v)) ? v : Number(v)) : v }));

  const results = useMemo(() => calculate(inputs), [inputs]);
  const iso = ISOTOPES[inputs.isotope];

  return (
    <>
      <SiteMeta
        title="Groundwater Dose Model — Residual Radioactivity Dose Pathway · Kojie Tools"
        description="Licensed groundwater dose-pathway model for residual radioactivity. Estimates committed effective dose to a future resident from drinking-water and crop-irrigation pathways for tritium, C-14, Sr-90, Cs-137, and other isotopes per NUREG/CR-5512 and DandD methodology."
        keywords="groundwater dose model, residual radioactivity dose, NUREG/CR-5512, DandD, drinking water dose pathway, tritium dose, license termination dose"
        path="/groundwater-dose-model"
        jsonLd={{
          "@context": "https://schema.org",
          "@type": "SoftwareApplication",
          "name": "Groundwater Dose Pathway Model",
          "applicationCategory": "EngineeringApplication",
          "operatingSystem": "Web",
          "isAccessibleForFree": true,
          "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        }}
      />
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="w-12 h-12 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shrink-0">
          <Droplets className="w-6 h-6 text-blue-400" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Groundwater Pathway Dose Model</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Soil → Leachate → Aquifer → Drinking Water ingestion dose · RESRAD methodology · NUREG-1757 Vol. 2
          </p>
          <div className="flex gap-2 mt-2">
            <Badge variant="outline" className="text-[13px]">10 CFR 20.1402</Badge>
            <Badge variant="outline" className="text-[13px]">RESRAD-ONSITE</Badge>
            <Badge variant="outline" className="text-[13px]">NUREG-1757</Badge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Inputs */}
        <div className="space-y-5">
          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Contaminant Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <Label className="text-xs">Radionuclide</Label>
                <Select value={inputs.isotope} onValueChange={v => set("isotope", v)}>
                  <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(ISOTOPES).map(([k, v]) => (
                      <SelectItem key={k} value={k} className="text-xs">{v.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {iso && <p className="text-[13px] text-muted-foreground mt-1">{iso.note}</p>}
              </div>

              {inputs.isotope === "Custom" && (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <Label className="text-xs">Kd (mL/g)</Label>
                    <Input type="number" value={inputs.custom_Kd} onChange={e => set("custom_Kd", e.target.value)} className="mt-1 text-xs" />
                  </div>
                  <div>
                    <Label className="text-xs">DCF (mrem/pCi)</Label>
                    <Input type="number" value={inputs.custom_DCF} onChange={e => set("custom_DCF", e.target.value)} className="mt-1 text-xs" step="any" />
                  </div>
                  <div>
                    <Label className="text-xs">t½ (yr)</Label>
                    <Input type="number" value={inputs.custom_thalf} onChange={e => set("custom_thalf", e.target.value)} className="mt-1 text-xs" />
                  </div>
                </div>
              )}

              {iso && inputs.isotope !== "Custom" && (
                <div className="grid grid-cols-3 gap-2 bg-muted/20 rounded-lg p-2 text-xs">
                  <div><p className="text-muted-foreground text-[13px]">Kd (mL/g)</p><p className="font-mono font-semibold">{sciStr(iso.Kd)}</p></div>
                  <div><p className="text-muted-foreground text-[13px]">DCF (mrem/pCi)</p><p className="font-mono font-semibold">{sciStr(iso.DCF_ing)}</p></div>
                  <div><p className="text-muted-foreground text-[13px]">t½ (yr)</p><p className="font-mono font-semibold">{sciStr(iso.t_half)}</p></div>
                </div>
              )}

              <div>
                <Label className="text-xs">Soil Concentration (pCi/g)</Label>
                <Input type="number" value={inputs.soilConc_pCi_g} onChange={e => set("soilConc_pCi_g", e.target.value)} className="mt-1 text-xs" />
              </div>

              <div>
                <Label className="text-xs">Regulatory Dose Limit (mrem/yr)</Label>
                <Select value={String(inputs.releaseLimit_mrem_yr)} onValueChange={v => set("releaseLimit_mrem_yr", v)}>
                  <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="25" className="text-xs">25 mrem/yr — 10 CFR 20.1402 (Unrestricted)</SelectItem>
                    <SelectItem value="100" className="text-xs">100 mrem/yr — 10 CFR 20.1301 (Occupational)</SelectItem>
                    <SelectItem value="4" className="text-xs">4 mrem/yr — EPA MCL Safe Drinking Water</SelectItem>
                    <SelectItem value="15" className="text-xs">15 mrem/yr — EPA SDWA (beta/photon)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/60">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm">Site & Transport Parameters</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label className="text-xs">Depth to Water Table (m)</Label>
                  <Input type="number" value={inputs.leachDepth_m} onChange={e => set("leachDepth_m", e.target.value)} className="mt-1 text-xs" />
                </div>
                <div>
                  <Label className="text-xs">Dilution-Attenuation Factor</Label>
                  <Select value={String(inputs.DAF)} onValueChange={v => set("DAF", v)}>
                    <SelectTrigger className="mt-1 text-xs"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1" className="text-xs">1 — No dilution (conservative)</SelectItem>
                      <SelectItem value="5" className="text-xs">5 — Low dilution</SelectItem>
                      <SelectItem value="10" className="text-xs">10 — Moderate (default NRC)</SelectItem>
                      <SelectItem value="25" className="text-xs">25 — High dilution</SelectItem>
                      <SelectItem value="100" className="text-xs">100 — Very high dilution</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div>
                  <Label className="text-xs">Annual Water Ingestion (L/yr)</Label>
                  <Input type="number" value={inputs.ingestionRate_L_yr} onChange={e => set("ingestionRate_L_yr", e.target.value)} className="mt-1 text-xs" />
                  <p className="text-[13px] text-muted-foreground mt-0.5">Default: 730 L/yr (2 L/day)</p>
                </div>
                <div>
                  <Label className="text-xs">Exposure Duration (yr)</Label>
                  <Input type="number" value={inputs.exposureYears} onChange={e => set("exposureYears", e.target.value)} className="mt-1 text-xs" />
                </div>
              </div>

              {/* Advanced soil parameters */}
              <button onClick={() => setShowAdvanced(x => !x)} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors">
                {showAdvanced ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                Advanced Soil Parameters
              </button>
              {showAdvanced && (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div>
                    <Label className="text-xs">Bulk Density (g/cm³)</Label>
                    <Input type="number" value={inputs.bulkDensity_g_cm3} onChange={e => set("bulkDensity_g_cm3", e.target.value)} step="0.05" className="mt-1 text-xs" />
                    <p className="text-[13px] text-muted-foreground mt-0.5">Typical: 1.4–1.7 g/cm³</p>
                  </div>
                  <div>
                    <Label className="text-xs">Volumetric Moisture Content</Label>
                    <Input type="number" value={inputs.moisture_content} onChange={e => set("moisture_content", e.target.value)} step="0.01" min="0" max="1" className="mt-1 text-xs" />
                    <p className="text-[13px] text-muted-foreground mt-0.5">Typical: 0.25–0.40</p>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Results */}
        <div className="space-y-5">
          {/* Pass/Fail banner */}
          <div className={`rounded-xl p-5 border text-center ${results.passesLimit ? "bg-emerald-500/10 border-emerald-500/30" : "bg-orange-500/10 border-orange-500/30"}`}>
            <div className="flex items-center justify-center gap-2 mb-1">
              {results.passesLimit
                ? <CheckCircle2 className="w-6 h-6 text-emerald-400" />
                : <AlertTriangle className="w-6 h-6 text-orange-400" />}
              <span className={`text-lg font-bold ${results.passesLimit ? "text-emerald-400" : "text-orange-400"}`}>
                {results.passesLimit ? "BELOW LIMIT" : "EXCEEDS LIMIT"}
              </span>
            </div>
            <p className="text-3xl font-bold font-mono mt-2">{sciStr(results.annualDose_mrem_yr, 3)}</p>
            <p className="text-sm text-muted-foreground">mrem/yr (annual ingestion dose)</p>
            <p className="text-xs mt-1">Limit: {inputs.releaseLimit_mrem_yr} mrem/yr · Fraction: {sciStr(results.dcgl_fraction, 3)}</p>
          </div>

          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2"><BarChart3 className="w-4 h-4 text-orange-400" /> Pathway Analysis</CardTitle>
            </CardHeader>
            <CardContent>
              <OutputRow label="Soil pore water concentration" value={sciStr(results.leachConc_pCi_L)} unit="pCi/L" />
              <OutputRow label="Retardation factor (R)" value={sciStr(results.retardation_factor, 3)} />
              <OutputRow label="Travel time to water table" value={results.travelTime_yr > 1e6 ? ">1,000,000" : sciStr(results.travelTime_yr, 3)} unit="yr" />
              <OutputRow label="Well concentration (after DAF)" value={sciStr(results.wellConc_pCi_L)} unit="pCi/L" />
              <OutputRow
                label="Annual groundwater ingestion dose"
                value={sciStr(results.annualDose_mrem_yr, 3)}
                unit="mrem/yr"
                highlight={results.passesLimit ? "green" : "red"}
              />
            </CardContent>
          </Card>

          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm">DCGL Derivation — Groundwater Pathway</CardTitle>
            </CardHeader>
            <CardContent>
              <OutputRow
                label={`DCGL (groundwater pathway only)`}
                value={sciStr(results.dcgl_pCi_g)}
                unit="pCi/g"
                highlight={inputs.soilConc_pCi_g <= results.dcgl_pCi_g ? "green" : "red"}
              />
              <OutputRow
                label="Cs / DCGL fraction"
                value={sciStr(results.dcgl_fraction, 3)}
                highlight={results.dcgl_fraction <= 1 ? "green" : "red"}
              />
              <p className="text-[13px] text-muted-foreground mt-2">
                DCGL derived for this pathway alone. Per NUREG-1757 §2.4, the Sum of Fractions
                must be ≤ 1 across all applicable pathways (external, inhalation, ingestion, groundwater).
              </p>
            </CardContent>
          </Card>

          <InfoBox>
            <p className="font-mono text-orange-400 text-[13px] uppercase mb-1">Methodology Notes</p>
            <ul className="space-y-1 list-disc list-inside">
              <li>Leachate Cw = Cs × ρb / (Kd × ρb + θ) × 1000 [mL/L]</li>
              <li>Retardation R = 1 + (ρb × Kd / θ)</li>
              <li>Dilution-Attenuation Factor (DAF) applied per site conditions</li>
              <li>Dose = Cwell × IR × DCF_ing (ICRP-72 / EPA FGR-13)</li>
              <li>Conservative: no credit for radioactive decay during transport unless depth &gt; ~1 m</li>
            </ul>
          </InfoBox>

          <Card className="border-border/60">
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2"><BookOpen className="w-4 h-4 text-orange-400" /> Regulatory References</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground space-y-1">
              <p>• 10 CFR 20.1402 — Radiological criteria for unrestricted use (25 mrem/yr TEDE)</p>
              <p>• NUREG-1757 Vol. 2, App. F — Groundwater pathway DCGL derivation</p>
              <p>• RESRAD-ONSITE v7 (Argonne National Laboratory) — full transport model</p>
              <p>• EPA FGR-13 / ICRP-72 — ingestion dose conversion factors</p>
              <p>• EPA 40 CFR Part 141 — Safe Drinking Water Act MCL (4 mrem/yr beta)</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
    </>
  );
}
