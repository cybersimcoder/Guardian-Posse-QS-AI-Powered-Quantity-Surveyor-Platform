/**
 * Geothermal Directional Drilling Planner
 *
 * Build-and-hold directional well geometry plus a geothermal energy estimate.
 *
 *   Build radius        R (ft)      = 5729.58 / BR(°/100ft)
 *   Build section       ΔTVD        = R·sin(θ)      ΔHD = R·(1−cos θ)   MD = (θ/BR)·100
 *   Hold (tangent)      ΔTVD_hold   = TVD_target − TVD_after_build
 *                       MD_hold     = ΔTVD_hold / cos θ   ΔHD = ΔTVD_hold·tan θ
 *   Bottom-hole temp    BHT         = T_surface + gradient × TVD
 *   Thermal power       Q (kW)      = ṁ(kg/s) × Cp(kJ/kg·°C) × ΔT(°C)
 *   Electrical          MWe         = MWth × conversion efficiency
 *
 * Screening / planning estimate only — not a well plan, BHA design, torque-&-drag,
 * anti-collision, or reservoir-deliverability model. Single build-and-hold profile;
 * real geothermal wells use multi-section profiles, surveys, and a licensed
 * drilling engineer / reservoir engineer.
 */
import { useState, useMemo, useEffect } from "react";
import { Link } from "wouter";
import SiteMeta from "@/components/SiteMeta";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { trackCalcUse } from "@/lib/calcTrack";
import { Compass, Mountain, Thermometer, Zap, Gauge, Info, AlertTriangle, Route } from "lucide-react";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}geothermal-directional-drilling`;
const DEG = Math.PI / 180;
const GPM_TO_KGS = 0.0630902; // US gpm of water → kg/s (≈ L/s, ρ≈1)
const FT_TO_M = 0.3048;

function num(s: string) {
  const v = parseFloat(s);
  return isFinite(v) ? v : 0;
}

export default function GeothermalDirectionalDrilling() {
  // Directional geometry
  const [kop, setKop] = useState("2000");           // kick-off point (ft, vertical)
  const [buildRate, setBuildRate] = useState("3");  // °/100 ft
  const [targetIncl, setTargetIncl] = useState("60"); // deg
  const [targetTvd, setTargetTvd] = useState("8000"); // ft

  // Geothermal
  const [surfaceTemp, setSurfaceTemp] = useState("60"); // °F
  const [gradient, setGradient] = useState("25");        // °F per 1000 ft
  const [flowGpm, setFlowGpm] = useState("800");         // gpm
  const [reinjectTemp, setReinjectTemp] = useState("100"); // °F
  const [cp, setCp] = useState("4.186");                 // kJ/kg·°C
  const [convEff, setConvEff] = useState("12");          // % thermal→electric

  useEffect(() => { trackCalcUse("geothermal-directional-drilling"); }, []);

  const r = useMemo(() => {
    const nn = (s: string) => Math.max(num(s), 0);
    const kopFt = nn(kop);
    const BR = nn(buildRate);
    const theta = Math.min(Math.max(num(targetIncl), 0), 89.5); // deg, cap < 90 for tangent
    const tvdT = nn(targetTvd);

    const thetaRad = theta * DEG;
    const isVertical = BR <= 0 || theta <= 0;
    const radius = BR > 0 ? 5729.58 / BR : Infinity; // ft

    let buildMd = 0, holdMd = 0, totalMd = 0, totalTvd = 0, totalHd = 0;
    let finalIncl = 0, dls = 0, reachedInBuild = false;

    if (isVertical || tvdT <= kopFt) {
      // Straight vertical, or target reached before the build can start (KOP ≥ target TVD).
      finalIncl = 0;
      holdMd = tvdT;
      totalMd = tvdT;
      totalTvd = tvdT;
      totalHd = 0;
      reachedInBuild = !isVertical && tvdT <= kopFt;
    } else {
      dls = BR;
      const fullBuildTvd = radius * Math.sin(thetaRad);
      if (kopFt + fullBuildTvd >= tvdT) {
        // Target TVD reached partway through the build → solve partial build angle θ*.
        reachedInBuild = true;
        const sinStar = Math.min(Math.max((tvdT - kopFt) / radius, 0), 1);
        const thetaStar = Math.asin(sinStar);
        finalIncl = thetaStar / DEG;
        buildMd = (finalIncl / BR) * 100;
        holdMd = 0;
        totalMd = kopFt + buildMd;
        totalTvd = kopFt + radius * Math.sin(thetaStar); // = tvdT
        totalHd = radius * (1 - Math.cos(thetaStar));
      } else {
        // Full build to target inclination, then tangent (hold) to target TVD.
        finalIncl = theta;
        buildMd = (theta / BR) * 100;
        const buildHd = radius * (1 - Math.cos(thetaRad));
        const holdTvd = tvdT - (kopFt + fullBuildTvd);
        holdMd = holdTvd / Math.cos(thetaRad);
        totalMd = kopFt + buildMd + holdMd;
        totalTvd = tvdT;
        totalHd = buildHd + holdTvd * Math.tan(thetaRad);
      }
    }

    const mdTvdRatio = totalTvd > 0 ? totalMd / totalTvd : 0;

    // Geothermal
    const bht = num(surfaceTemp) + (num(gradient) * totalTvd) / 1000; // °F
    const dtF = bht - num(reinjectTemp);
    const dtC = dtF / 1.8;
    const mdotKgs = nn(flowGpm) * GPM_TO_KGS;
    const cpVal = nn(cp);
    const qKw = dtC > 0 ? mdotKgs * cpVal * dtC : 0;
    const qMwth = qKw / 1000;
    const mwe = qMwth * (Math.min(Math.max(num(convEff), 0), 100) / 100);

    return {
      kopFt, BR, theta, finalIncl, tvdT, isVertical, radius, buildMd, holdMd, totalMd,
      totalTvd, totalHd, mdTvdRatio, dls, reachedInBuild,
      bht, dtF, mdotKgs, qMwth, mwe,
    };
  }, [kop, buildRate, targetIncl, targetTvd, surfaceTemp, gradient, flowGpm, reinjectTemp, cp, convEff]);

  const valid = r.tvdT > 0 && r.totalMd > 0 && r.totalTvd > 0;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Geothermal Directional Drilling Planner",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Build-and-hold directional well planner: measured depth (MD), true vertical depth (TVD), horizontal displacement, dogleg severity (DLS), plus geothermal gradient → bottom-hole temperature → thermal (MWth) and electrical (MWe) power.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
        "provider": { "@type": "Organization", "name": "Guardian Posse, LLC" },
      },
      {
        "@type": "BreadcrumbList",
        "itemListElement": [
          { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://kojie.works/kojie-tools/" },
          { "@type": "ListItem", "position": 2, "name": "Geothermal Directional Drilling", "item": canonical },
        ],
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="Geothermal Directional Drilling Planner — MD/TVD, Build Rate, DLS, Thermal Power | Kojie"
        description="Build-and-hold directional well planner: measured depth (MD), true vertical depth (TVD), horizontal displacement, dogleg severity (DLS), plus geothermal gradient → bottom-hole temperature → thermal (MWth) and electrical (MWe) output."
        keywords="directional drilling calculator, build and hold well profile, measured depth TVD, dogleg severity DLS, build rate, kick-off point, horizontal displacement, geothermal gradient, bottom hole temperature, geothermal power MWth MWe, well trajectory planner"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <div className="max-w-3xl mx-auto px-4 py-10">
        <div className="mb-7">
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <span className="inline-block w-3 h-3 rounded-full border-2 border-primary" /> FREE TOOL · WELL PLANNING
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            Geothermal Directional<br />
            <span className="text-primary">Drilling Planner</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            Lay out a single build-and-hold directional well — measured depth (MD), true vertical depth (TVD),
            horizontal displacement, and dogleg severity (DLS) — then turn the geothermal gradient into
            bottom-hole temperature and an estimated thermal &amp; electrical output. Pairs with the{" "}
            <Link href="/brine-mineral-recovery" className="text-primary hover:underline">Brine Mineral &amp; Li Recovery</Link> tool.
          </p>
        </div>

        <Section icon={Compass} title="Directional Profile">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Kick-off point — KOP (ft)</Label>
              <Input type="number" min="0" step="any" value={kop} onChange={e => setKop(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Build rate (°/100 ft)</Label>
              <Input type="number" min="0" step="any" value={buildRate} onChange={e => setBuildRate(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Target inclination (°)</Label>
              <Input type="number" min="0" max="89.5" step="any" value={targetIncl} onChange={e => setTargetIncl(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Target TVD (ft)</Label>
              <Input type="number" min="0" step="any" value={targetTvd} onChange={e => setTargetTvd(e.target.value)} />
            </div>
          </div>
          <p className="text-[12px] text-muted-foreground mt-2">
            Vertical to KOP, build to target inclination at the stated rate, then hold (tangent) to target TVD.
            Set build rate or inclination to 0 for a straight vertical well.
          </p>
        </Section>

        <Section icon={Thermometer} title="Geothermal Resource">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Surface temp (°F)</Label>
              <Input type="number" step="any" value={surfaceTemp} onChange={e => setSurfaceTemp(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Gradient (°F / 1000 ft)</Label>
              <Input type="number" min="0" step="any" value={gradient} onChange={e => setGradient(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Production flow (gpm)</Label>
              <Input type="number" min="0" step="any" value={flowGpm} onChange={e => setFlowGpm(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Reinjection temp (°F)</Label>
              <Input type="number" step="any" value={reinjectTemp} onChange={e => setReinjectTemp(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Fluid Cp (kJ/kg·°C)</Label>
              <Input type="number" min="0" step="any" value={cp} onChange={e => setCp(e.target.value)} />
            </div>
            <div>
              <Label className="text-xs text-muted-foreground mb-1 block">Conversion eff. (%)</Label>
              <Input type="number" min="0" max="100" step="any" value={convEff} onChange={e => setConvEff(e.target.value)} />
            </div>
          </div>
          <p className="text-[12px] text-muted-foreground mt-2">
            Bottom-hole temperature uses total TVD. Power = ṁ·Cp·ΔT, ΔT = bottom-hole − reinjection. Conversion
            efficiency (binary/flash plants typically ~8–15%) gives an indicative gross MWe.
          </p>
        </Section>

        {!valid ? (
          <div className="mt-6 rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-sm text-yellow-400 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            Enter a positive target TVD (and a KOP at or above it).
          </div>
        ) : (
          <div className="mt-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-5 py-5 text-center">
                <p className="text-3xl font-display font-bold text-primary">
                  {r.totalMd.toLocaleString("en-US", { maximumFractionDigits: 0 })}
                </p>
                <p className="text-sm font-semibold text-foreground">ft measured depth</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">
                  {(r.totalMd * FT_TO_M).toLocaleString("en-US", { maximumFractionDigits: 0 })} m MD
                </p>
              </div>
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-5 py-5 text-center">
                <p className="text-3xl font-display font-bold text-primary">
                  {r.bht.toLocaleString("en-US", { maximumFractionDigits: 0 })}°F
                </p>
                <p className="text-sm font-semibold text-foreground">bottom-hole temp</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">
                  {((r.bht - 32) / 1.8).toLocaleString("en-US", { maximumFractionDigits: 0 })}°C
                </p>
              </div>
              <div className="rounded-2xl border border-primary/40 bg-primary/10 px-5 py-5 text-center">
                <p className="text-3xl font-display font-bold text-primary flex items-center justify-center gap-1">
                  <Zap className="w-6 h-6" />
                  {r.qMwth.toLocaleString("en-US", { maximumFractionDigits: 1 })}
                </p>
                <p className="text-sm font-semibold text-foreground">MW thermal</p>
                <p className="text-[13px] text-muted-foreground mt-0.5">
                  ≈ {r.mwe.toLocaleString("en-US", { maximumFractionDigits: 2 })} MWe
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5">
                <Route className="w-3.5 h-3.5" /> Well Geometry
              </p>
              <Row label="Kick-off point (KOP)" value={`${r.kopFt.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />
              {!r.isVertical && <Row label="Build radius of curvature" value={`${r.radius.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />}
              {!r.isVertical && <Row label="Build section length (MD)" value={`${r.buildMd.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />}
              <Row label="Hold (tangent) length (MD)" value={`${r.holdMd.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />
              <Row label="Total measured depth (MD)" value={`${r.totalMd.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />
              <Row label="True vertical depth (TVD)" value={`${r.totalTvd.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />
              <Row label="Horizontal displacement" value={`${r.totalHd.toLocaleString("en-US", { maximumFractionDigits: 0 })} ft`} />
              <Row label="Final inclination" value={`${r.finalIncl.toLocaleString("en-US", { maximumFractionDigits: 1 })}°`} />
              <Row label="Dogleg severity (build)" value={`${r.dls.toLocaleString("en-US", { maximumFractionDigits: 1 })} °/100 ft`} />
              <Row label="MD / TVD ratio" value={`${r.mdTvdRatio.toLocaleString("en-US", { maximumFractionDigits: 2 })}×`} strong />
            </div>

            <div className="rounded-2xl border border-border bg-card/60 p-5">
              <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest mb-3 flex items-center gap-1.5">
                <Gauge className="w-3.5 h-3.5" /> Geothermal Energy
              </p>
              <Row label="Bottom-hole temperature" value={`${r.bht.toLocaleString("en-US", { maximumFractionDigits: 0 })} °F (${((r.bht - 32) / 1.8).toLocaleString("en-US", { maximumFractionDigits: 0 })} °C)`} />
              <Row label="Usable ΔT to reinjection" value={`${r.dtF.toLocaleString("en-US", { maximumFractionDigits: 0 })} °F (${(r.dtF / 1.8).toLocaleString("en-US", { maximumFractionDigits: 0 })} °C)`} />
              <Row label="Mass flow" value={`${r.mdotKgs.toLocaleString("en-US", { maximumFractionDigits: 1 })} kg/s`} />
              <Row label="Thermal power" value={`${r.qMwth.toLocaleString("en-US", { maximumFractionDigits: 1 })} MWth`} strong />
              <Row label="Gross electrical (est.)" value={`${r.mwe.toLocaleString("en-US", { maximumFractionDigits: 2 })} MWe`} strong />
              {r.dtF <= 0 && (
                <p className="text-[12px] text-yellow-400/90 mt-2">
                  Reinjection temperature is at or above bottom-hole temperature — no usable ΔT, so thermal power is zero.
                </p>
              )}
            </div>

            {r.reachedInBuild && (
              <div className="rounded-xl border border-yellow-400/30 bg-yellow-400/10 px-4 py-3 text-xs text-yellow-400 flex items-start gap-2">
                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                Target TVD is reached within the build section, so the well never reaches the requested inclination —
                the build is truncated at {r.finalIncl.toLocaleString("en-US", { maximumFractionDigits: 1 })}° and
                there is no tangent (hold) section. Lower the KOP, increase the build rate, or deepen the target TVD
                for a full build-and-hold profile.
              </div>
            )}

            <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
              <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <span>
                Planning estimate only — an idealized single build-and-hold trajectory with a constant geothermal
                gradient. Not a survey-based well plan, BHA/torque-&amp;-drag or anti-collision analysis, or a
                reservoir-deliverability model. Real geothermal wells use multi-section profiles, measured surveys,
                temperature logs, and a licensed drilling and reservoir engineer.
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
