/**
 * Soil & Groundwater Remediation Screener
 *
 * Screening-level assessment for a contaminated site (e.g. TCE / chlorinated VOC,
 * soils to ~30 ft). Estimates impacted soil volume & mass, contaminant mass in
 * soil and groundwater, excavation/disposal cost, and an idealized pump-and-treat
 * flush duration — plus a remedy hint for volatile chlorinated solvents.
 *
 *   soil volume ft³  = area(ft²) × depth(ft)
 *   soil mass t      = volume(m³) × bulk density(t/m³)
 *   soil contaminant kg = mass(t) × conc(mg/kg) ÷ 1000
 *   GW pore vol m³   = plume area(ft²) × sat. thickness(ft) × porosity   (→ m³)
 *   GW contaminant kg = conc(µg/L) × pore vol(m³) ÷ 1e6
 *
 * Screening only — not a remedial design, site characterization, or substitute
 * for a licensed geologist / PE and the applicable regulatory cleanup levels.
 */
import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { trackCalcUse } from "@/lib/calcTrack";
import { Mountain, Droplets, FlaskConical, DollarSign, Info, AlertTriangle, Beaker } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}soil-gw-remediation`;
const FT3_TO_M3 = 0.0283168;
const FT3_TO_YD3 = 1 / 27;
const M3_TO_GAL = 264.172;

function num(s: string) {
  const v = parseFloat(s);
  return isFinite(v) ? v : 0;
}

export default function SoilGwRemediation() {
  const [contaminant, setContaminant] = useState("TCE (trichloroethylene)");

  // Soil
  const [area, setArea] = useState("10000");
  const [areaUnit, setAreaUnit] = useState<"ft2" | "acre">("ft2");
  const [depth, setDepth] = useState("30");
  const [bulkDensity, setBulkDensity] = useState("1.6");
  const [soilConc, setSoilConc] = useState("50");
  const [disposalRate, setDisposalRate] = useState("150");

  // Groundwater
  const [gwOn, setGwOn] = useState(true);
  const [satThick, setSatThick] = useState("15");
  const [porosity, setPorosity] = useState("0.25");
  const [gwConc, setGwConc] = useState("1000");
  const [pumpGpm, setPumpGpm] = useState("50");
  const [poreVols, setPoreVols] = useState("5");

  useEffect(() => { trackCalcUse("soil-gw-remediation"); }, []);

  const r = useMemo(() => {
    const nn = (s: string) => Math.max(num(s), 0); // non-negative
    const areaFt2 = areaUnit === "acre" ? nn(area) * 43560 : nn(area);
    const depthFt = nn(depth);
    const bd = nn(bulkDensity);
    const por = Math.min(Math.max(num(porosity), 0), 1);

    // Soil
    const volFt3 = areaFt2 * depthFt;
    const volYd3 = volFt3 * FT3_TO_YD3;
    const volM3 = volFt3 * FT3_TO_M3;
    const soilMassT = volM3 * bd;
    const soilContamKg = (soilMassT * nn(soilConc)) / 1000;
    const disposalCost = soilMassT * nn(disposalRate);

    // Groundwater
    const satFt = nn(satThick);
    const poreM3 = areaFt2 * satFt * FT3_TO_M3 * por;
    const poreGal = poreM3 * M3_TO_GAL;
    const gwContamKg = (nn(gwConc) * poreM3) / 1e6;

    const gpm = nn(pumpGpm);
    const pv = nn(poreVols);
    const flushGal = poreGal * pv;
    const ptDays = gpm > 0 ? flushGal / (gpm * 1440) : 0;
    const ptYears = ptDays / 365;

    const totalContamKg = soilContamKg + (gwOn ? gwContamKg : 0);

    return {
      areaFt2, depthFt, volYd3, volM3, soilMassT, soilContamKg, disposalCost,
      poreM3, poreGal, gwContamKg, ptDays, ptYears, totalContamKg, por,
    };
  }, [area, areaUnit, depth, bulkDensity, soilConc, disposalRate, satThick, porosity, gwConc, pumpGpm, poreVols, gwOn]);

  const valid = r.areaFt2 > 0 && r.depthFt > 0 && r.soilMassT > 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Soil & Groundwater Remediation Screener",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Screening estimator for contaminated-site cleanup: impacted soil volume & mass, contaminant mass in soil and groundwater (e.g. TCE), excavation/disposal cost, and pump-and-treat flush duration with a remedy hint for chlorinated VOCs.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Soil & Groundwater Remediation", "item": canonical },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Soil & Groundwater Remediation Screener — TCE / Chlorinated VOC Cleanup | Kojie"
        description="Screening estimator for contaminated-site cleanup: impacted soil volume & mass, contaminant mass in soil and groundwater (TCE example), excavation/disposal cost, and pump-and-treat flush duration with a remedy hint for chlorinated VOCs. Soils to ~30 ft."
        keywords="soil remediation calculator, groundwater cleanup, TCE remediation, chlorinated VOC, excavation disposal cost, pump and treat duration, plume mass estimate, contaminated site assessment, geologist assessment, SVE air sparging ISCO"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-7">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> FREE TOOL · CLEANUP SCREENING
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Soil &amp; Groundwater<br />
            <span className="text-primary">Remediation Screener</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Scope a contaminated-site cleanup at a glance — impacted soil volume &amp; mass, contaminant mass in soil and
            groundwater, excavation/disposal cost, and an idealized pump-and-treat flush time. Defaults model a TCE
            (chlorinated VOC) site with soils to 30&nbsp;ft. Pairs with the{" "}
            <Link href="/groundwater-dose-model" className="text-primary hover:underline">Groundwater Dose Model</Link>.
          </p>
        </div>

        <Section icon={FlaskConical} title="Contaminant">
          <Label className="text-xs text-muted-foreground mb-1 block">Contaminant of concern</Label>
          <Input value={contaminant} onChange={e => setContaminant(e.target.value)} />
        </Section>

        <Section icon={Mountain} title="Impacted Soil">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Contaminated area</Label>
              <Input type="number" min="0" step="any" value={area} onChange={e => setArea(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Area units</Label>
              <select value={areaUnit} onChange={e => setAreaUnit(e.target.value as "ft2" | "acre")}
                className="w-full rounded-lg border border-border bg-background/50 px-3 py-2 text-sm text-foreground focus:outline-none focus:border-primary/60">
                <option value="ft2">square feet (ft²)</option>
                <option value="acre">acres</option>
              </select>
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Avg. impact depth (ft)</Label>
              <Input type="number" min="0" step="any" value={depth} onChange={e => setDepth(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Soil bulk density (t/m³)</Label>
              <Input type="number" min="0" step="any" value={bulkDensity} onChange={e => setBulkDensity(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Soil conc. (mg/kg)</Label>
              <Input type="number" min="0" step="any" value={soilConc} onChange={e => setSoilConc(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Excav.+disposal ($/tonne)</Label>
              <Input type="number" min="0" step="any" value={disposalRate} onChange={e => setDisposalRate(e.target.value)} />
            </div>
          </div>
        </Section>

        <Section icon={Droplets} title="Groundwater Plume">
          <label className="flex items-center gap-2 mb-3 text-sm text-foreground cursor-pointer">
            <input type="checkbox" checked={gwOn} onChange={e => setGwOn(e.target.checked)} className="w-4 h-4 accent-[var(--primary)]" />
            Include dissolved groundwater plume
          </label>
          {gwOn && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Sat. plume thickness (ft)</Label>
                <Input type="number" min="0" step="any" value={satThick} onChange={e => setSatThick(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Effective porosity (0–1)</Label>
                <Input type="number" min="0" max="1" step="any" value={porosity} onChange={e => setPorosity(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">GW conc. (µg/L)</Label>
                <Input type="number" min="0" step="any" value={gwConc} onChange={e => setGwConc(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Pump rate (gpm)</Label>
                <Input type="number" min="0" step="any" value={pumpGpm} onChange={e => setPumpGpm(e.target.value)} />
              </div>
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Pore volumes to flush</Label>
                <Input type="number" min="0" step="any" value={poreVols} onChange={e => setPoreVols(e.target.value)} />
              </div>
            </div>
          )}
          <p className="text-[12px] text-muted-foreground mt-2">
            Plume footprint assumed equal to the impacted area above. Pore volume = area × saturated thickness × porosity.
          </p>
        </Section>

        {!valid ? (
          <div className="mt-6 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            Enter a positive area, depth, and bulk density.
          </div>
        ) : (
          <div className="mt-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-6 py-5 text-center">
                <p className="text-4xl font-display font-bold text-primary">
                  {r.volYd3.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </p>
                <p className="text-sm font-semibold text-foreground">yd³ impacted soil</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">
                  {r.soilMassT.toLocaleString("en-US", { maximumFractionDigits: 0 })} tonnes
                </p>
              </div>
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-6 py-5 text-center">
                <p className="text-4xl font-display font-bold text-primary flex items-center justify-center gap-1">
                  <DollarSign className="w-7 h-7" />
                  {r.disposalCost.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </p>
                <p className="text-sm font-semibold text-foreground">excavate + dispose</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">dig & haul not incl.</p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Contaminant Mass — {contaminant}</p>
              <Row label="In soil" value={`${r.soilContamKg.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg`} />
              {gwOn && <Row label="Dissolved in groundwater" value={`${r.gwContamKg.toLocaleString("en-US", { maximumFractionDigits: 2 })} kg`} />}
              <Row label="Total estimated mass" value={`${r.totalContamKg.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg`} strong />
            </div>

            {gwOn && (
              <div className="rounded-2xl border border-border bg-card/60 p-5">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3">Groundwater / Pump-and-Treat</p>
                <Row label="Pore (water) volume" value={`${r.poreGal.toLocaleString("en-US", { maximumFractionDigits: 0 })} gal (${r.poreM3.toLocaleString("en-US", { maximumFractionDigits: 0 })} m³)`} />
                <Row label="Flush time (idealized)" value={r.ptYears >= 1 ? `${r.ptYears.toLocaleString("en-US", { maximumFractionDigits: 1 })} yr` : `${r.ptDays.toLocaleString("en-US", { maximumFractionDigits: 0 })} days`} strong />
                <p className="text-[12px] text-muted-foreground mt-2">
                  Idealized plug-flow flush of the stated pore volumes. Real pump-and-treat runs far longer (often
                  years–decades) due to rate-limited desorption, back-diffusion, and concentration tailing.
                </p>
              </div>
            )}

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5">
                <Beaker className="w-3.5 h-3.5" /> Remedy Screen — Volatile Chlorinated Solvent (e.g. TCE)
              </p>
              <ul className="text-[13px] text-muted-foreground space-y-1.5 list-disc pl-5">
                <li><span className="text-foreground font-medium">Vadose-zone soil:</span> soil vapor extraction (SVE) — TCE is volatile; effective above the water table.</li>
                <li><span className="text-foreground font-medium">Source / saturated zone:</span> in-situ chemical oxidation (ISCO — permanganate/persulfate) or air sparging.</li>
                <li><span className="text-foreground font-medium">Dissolved plume:</span> pump-and-treat, permeable reactive barrier (ZVI), or enhanced reductive dechlorination (bioremediation).</li>
                <li><span className="text-foreground font-medium">Shallow source (≤30 ft):</span> excavation + offsite disposal is often fastest where access allows — see cost above.</li>
              </ul>
            </div>

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                Screening estimate only — order-of-magnitude scoping, not a remedial design or site characterization.
                Assumes uniform contamination over the stated footprint and depth. Actual remedy selection, cleanup
                levels, and waste classification require site-specific geology, fate &amp; transport, a licensed
                geologist/PE, and the governing regulatory program (CERCLA/RCRA or state cleanup).
              </span>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function Section({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card/60 p-6 mb-5">
      <h2 className="font-display font-bold text-base text-foreground mb-4 flex items-center gap-2">
        <Icon className="w-4 h-4 text-primary" /> {title}
      </h2>
      {children}
    </div>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between py-1.5 border-b border-border/30 last:border-0 text-sm ${strong ? "font-semibold" : ""}`}>
      <span className="text-muted-foreground">{label}</span>
      <span className={strong ? "text-primary" : "text-foreground"}>{value}</span>
    </div>
  );
}
