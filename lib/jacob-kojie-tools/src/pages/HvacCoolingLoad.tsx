import { useState, useMemo } from "react";
import { Thermometer, Printer, Info, ChevronDown } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}hvac-cooling-load`;

// Simplified Manual J / ACCA Method 5 cooling load
// Sensible: envelope conduction + solar + internal gains
// Latent:   occupant latent + infiltration latent

const WALL_TYPES = [
  { label: "2×4 Stud, R-13 batt, no continuous insulation", U: 0.064 },
  { label: "2×6 Stud, R-19 batt, no continuous insulation", U: 0.048 },
  { label: "2×4 Stud, R-13 + R-5 continuous foam",          U: 0.044 },
  { label: "Masonry, 8\" CMU, uninsulated",                  U: 0.500 },
  { label: "Masonry, 8\" CMU + R-10 interior furring",       U: 0.065 },
  { label: "ICF (6\" core) — insulated concrete form",       U: 0.080 },
  { label: "Metal building wall, R-19 blanket",              U: 0.065 },
  { label: "Custom U-value",                                 U: 0 },
];

const ROOF_TYPES = [
  { label: "Attic, R-38 blown insulation (residential)",     U: 0.026 },
  { label: "Attic, R-49 blown insulation",                   U: 0.020 },
  { label: "Flat roof, R-20 rigid insulation",               U: 0.048 },
  { label: "Flat roof, R-30 rigid insulation",               U: 0.033 },
  { label: "Metal building roof, R-19 blanket",              U: 0.048 },
  { label: "Custom U-value",                                 U: 0 },
];

const GLASS_TYPES = [
  { label: "Single pane, clear (SHGC 0.86, U=1.04)",         U: 1.04, SHGC: 0.86 },
  { label: "Double pane, clear (SHGC 0.76, U=0.48)",         U: 0.48, SHGC: 0.76 },
  { label: "Double pane, low-e (SHGC 0.40, U=0.30)",         U: 0.30, SHGC: 0.40 },
  { label: "Triple pane, low-e (SHGC 0.27, U=0.20)",         U: 0.20, SHGC: 0.27 },
  { label: "Commercial curtain wall, low-e (SHGC 0.25)",     U: 0.45, SHGC: 0.25 },
];

// ASHRAE peak solar heat gain by orientation (BTU/hr·ft²) — mid-latitude summer
const SOLAR_PEAK: Record<string, number> = {
  North: 31, NE: 74, East: 145, SE: 124, South: 74, SW: 124, West: 145, NW: 74, Horizontal: 224
};

function roundTon(btu: number): number {
  const tons = btu / 12000;
  return Math.ceil(tons * 2) / 2; // next half-ton
}

export default function HvacCoolingLoad() {
  // Envelope
  const [floorArea,  setFloorArea]  = useState("1200");
  const [ceilHt,     setCeilHt]     = useState("9");
  const [wallIdx,    setWallIdx]    = useState(1);
  const [roofIdx,    setRoofIdx]    = useState(0);
  const [customWall, setCustomWall] = useState("0.064");
  const [customRoof, setCustomRoof] = useState("0.026");
  const [glassIdx,   setGlassIdx]   = useState(2);
  const [winArea,    setWinArea]    = useState("200");
  const [winOrient,  setWinOrient]  = useState("South");

  // Internal gains
  const [occupants,  setOccupants]  = useState("10");
  const [lightWpSF,  setLightWpSF]  = useState("1.5");
  const [equipW,     setEquipW]     = useState("2000");

  // Climate
  const [oaTemp,     setOaTemp]     = useState("95");
  const [indTemp,    setIndTemp]    = useState("75");
  const [humidity,   setHumidity]   = useState("50");

  const [showDetail, setShowDetail] = useState(false);

  const res = useMemo(() => {
    const A      = parseFloat(floorArea) || 0;
    const H      = parseFloat(ceilHt) || 9;
    const Uw     = wallIdx < WALL_TYPES.length - 1 ? WALL_TYPES[wallIdx].U : parseFloat(customWall) || 0;
    const Ur     = roofIdx < ROOF_TYPES.length - 1 ? ROOF_TYPES[roofIdx].U : parseFloat(customRoof) || 0;
    const glass  = GLASS_TYPES[glassIdx];
    const Aw     = parseFloat(winArea) || 0;
    const occ    = parseFloat(occupants) || 0;
    const lpW    = parseFloat(lightWpSF) || 0;
    const eqW    = parseFloat(equipW) || 0;
    const dT     = (parseFloat(oaTemp) || 95) - (parseFloat(indTemp) || 75);
    const rh     = parseFloat(humidity) || 50;

    if (A <= 0) return null;

    // Perimeter wall area estimate (assume square floor plan)
    const side   = Math.sqrt(A);
    const wallA  = 4 * side * H - Aw;

    // Sensible gains (BTU/hr)
    const qWall   = Uw * wallA * dT;
    const qRoof   = Ur * A * dT * 1.15; // 15% sol-air bump for roof
    const qGlass  = glass.U * Aw * dT;
    const qSolar  = glass.SHGC * Aw * (SOLAR_PEAK[winOrient] ?? 145) * 0.7; // 0.7 IAC
    const qPeople = occ * 250; // 250 BTU/hr sensible per person (ASHRAE)
    const qLight  = lpW * A * 3.412; // W→BTU/hr
    const qEquip  = eqW * 3.412;
    const qInfSen = 0.018 * (0.35 * A * H) * dT; // 0.35 ACH infiltration sensible

    const sensible = qWall + qRoof + qGlass + qSolar + qPeople + qLight + qEquip + qInfSen;

    // Latent gains (BTU/hr)
    const qPeopleLat = occ * 200; // 200 BTU/hr latent per person
    // Infiltration latent: Q=0.68×CFM×ΔW, ΔW≈grains, simplified by RH
    const qInfLat = 0.68 * (0.35 * A * H / 60) * (rh - 30) * 0.5; // rough latent penalty above 30% RH
    const latent = Math.max(0, qPeopleLat + qInfLat);

    const total  = sensible + latent;
    const tons   = total / 12000;
    const SHR    = sensible / total;
    const recTon = roundTon(total * 1.15); // 15% safety margin

    return {
      qWall, qRoof, qGlass, qSolar, qPeople, qLight, qEquip, qInfSen,
      sensible, latent, total, tons, SHR, recTon,
      wallA,
    };
  }, [floorArea, ceilHt, wallIdx, roofIdx, customWall, customRoof, glassIdx, winArea, winOrient, occupants, lightWpSF, equipW, oaTemp, indTemp, humidity]);

  const isCustomWall = wallIdx === WALL_TYPES.length - 1;
  const isCustomRoof = roofIdx === ROOF_TYPES.length - 1;

  return (
    <>
      <SiteMeta
        title="HVAC Cooling Load Calculator — Simplified Manual J | Kojie Tools"
        description="Calculate building cooling load with simplified ACCA Manual J methodology. Envelope conduction, solar gain, occupant sensible/latent, lighting, equipment, and infiltration loads. Get total BTU/hr, tonnage, and recommended unit size."
        keywords="HVAC cooling load calculator, Manual J calculator, BTU calculator, cooling load calculation, tonnage calculator, sensible heat ratio, ACCA Manual J simplified, building cooling load"
        canonical={canonical}
        jsonLd={[{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Kojie Tools", item: "https://kojie.works/kojie-tools/" },
            { "@type": "ListItem", position: 2, name: "HVAC Cooling Load", item: canonical },
          ],
        }]}
      />

      <div className="min-h-screen bg-background text-foreground">
        <div className="max-w-3xl mx-auto px-4 py-10">

          <div className="mb-8">
            <div className="flex items-center gap-3 mb-2">
              <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/20">
                <Thermometer className="w-5 h-5 text-sky-400" />
              </div>
              <div>
                <p className="text-xs text-muted-foreground font-mono uppercase tracking-widest">Sheet Metal & HVAC</p>
                <h1 className="text-2xl font-bold text-foreground">HVAC Cooling Load Calculator</h1>
              </div>
            </div>
            <p className="text-muted-foreground text-sm mt-1">
              Simplified ACCA Manual J methodology — sensible and latent gains from envelope, solar, occupants, lighting, and equipment. Use for preliminary system sizing and load comparison.
            </p>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 mb-5 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Envelope</h2>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Conditioned Floor Area (ft²)</label>
                <input type="number" min="100" step="50" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={floorArea} onChange={e => setFloorArea(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Ceiling Height (ft)</label>
                <input type="number" min="7" max="40" step="0.5" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={ceilHt} onChange={e => setCeilHt(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Wall Assembly</label>
              <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={wallIdx} onChange={e => setWallIdx(Number(e.target.value))}>
                {WALL_TYPES.map((w, i) => <option key={i} value={i}>{w.label}{i < WALL_TYPES.length - 1 ? ` — U=${w.U}` : ""}</option>)}
              </select>
              {isCustomWall && (
                <div className="mt-2">
                  <label className="block text-xs text-muted-foreground mb-1">Custom Wall U-value (BTU/hr·ft²·°F)</label>
                  <input type="number" step="0.001" min="0.01" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={customWall} onChange={e => setCustomWall(e.target.value)} />
                </div>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Roof / Ceiling Assembly</label>
              <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={roofIdx} onChange={e => setRoofIdx(Number(e.target.value))}>
                {ROOF_TYPES.map((r, i) => <option key={i} value={i}>{r.label}{i < ROOF_TYPES.length - 1 ? ` — U=${r.U}` : ""}</option>)}
              </select>
              {isCustomRoof && (
                <div className="mt-2">
                  <label className="block text-xs text-muted-foreground mb-1">Custom Roof U-value (BTU/hr·ft²·°F)</label>
                  <input type="number" step="0.001" min="0.005" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={customRoof} onChange={e => setCustomRoof(e.target.value)} />
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Window / Glazing Assembly</label>
                <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={glassIdx} onChange={e => setGlassIdx(Number(e.target.value))}>
                  {GLASS_TYPES.map((g, i) => <option key={i} value={i}>{g.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Total Window Area (ft²)</label>
                <input type="number" min="0" step="10" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={winArea} onChange={e => setWinArea(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-foreground mb-1">Primary Window Orientation</label>
              <select className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={winOrient} onChange={e => setWinOrient(e.target.value)}>
                {Object.keys(SOLAR_PEAK).map(o => <option key={o}>{o} — peak {SOLAR_PEAK[o]} BTU/hr·ft²</option>)}
              </select>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 mb-5 space-y-5">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Internal Gains</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Occupants</label>
                <input type="number" min="0" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={occupants} onChange={e => setOccupants(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">250 BTU/hr sensible + 200 BTU/hr latent each</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Lighting Density (W/ft²)</label>
                <input type="number" min="0" step="0.1" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={lightWpSF} onChange={e => setLightWpSF(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">Office ~1.0, Retail ~1.5, Warehouse ~0.6</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Equipment Heat (W total)</label>
                <input type="number" min="0" step="100" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={equipW} onChange={e => setEquipW(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">Computers, servers, appliances</p>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-6 mb-5 space-y-4">
            <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest">Climate Design Conditions</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Outdoor Design Temp (°F)</label>
                <input type="number" min="60" max="130" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={oaTemp} onChange={e => setOaTemp(e.target.value)} />
                <p className="text-xs text-muted-foreground mt-1">ASHRAE 99.6% cooling design dry-bulb</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Indoor Setpoint (°F)</label>
                <input type="number" min="65" max="85" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={indTemp} onChange={e => setIndTemp(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm font-medium text-foreground mb-1">Indoor RH Target (%)</label>
                <input type="number" min="30" max="70" className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm" value={humidity} onChange={e => setHumidity(e.target.value)} />
              </div>
            </div>
          </div>

          {res && (
            <div className="bg-card border border-border rounded-xl p-6 mb-5">
              <h2 className="text-sm font-semibold text-muted-foreground uppercase tracking-widest mb-4">Cooling Load Results</h2>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-5">
                <div className="bg-sky-500/10 border border-sky-500/30 rounded-lg p-4">
                  <div className="text-xs text-sky-400 uppercase tracking-widest mb-1">Total Cooling Load</div>
                  <div className="text-3xl font-bold text-sky-400">{(res.total / 1000).toFixed(1)}</div>
                  <div className="text-sm text-muted-foreground">MBH ({res.total.toFixed(0)} BTU/hr)</div>
                </div>
                <div className="bg-primary/10 border border-primary/30 rounded-lg p-4">
                  <div className="text-xs text-primary uppercase tracking-widest mb-1">Cooling Tons Required</div>
                  <div className="text-3xl font-bold text-primary">{res.tons.toFixed(2)}</div>
                  <div className="text-sm text-muted-foreground">tons of refrigeration</div>
                </div>
                <div className="bg-secondary/10 border border-secondary/20 rounded-lg p-4">
                  <div className="text-xs text-secondary uppercase tracking-widest mb-1">Recommended Unit Size</div>
                  <div className="text-3xl font-bold text-secondary">{res.recTon}</div>
                  <div className="text-sm text-muted-foreground">tons (next ½-ton w/ 15% margin)</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Sensible Load</div>
                  <div className="text-lg font-bold text-foreground">{(res.sensible / 1000).toFixed(1)} <span className="text-sm font-normal text-muted-foreground">MBH</span></div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Latent Load</div>
                  <div className="text-lg font-bold text-foreground">{(res.latent / 1000).toFixed(1)} <span className="text-sm font-normal text-muted-foreground">MBH</span></div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Sensible Heat Ratio (SHR)</div>
                  <div className="text-lg font-bold text-foreground">{res.SHR.toFixed(2)}</div>
                  <div className="text-xs text-muted-foreground">({(res.SHR * 100).toFixed(0)}% sensible) — typical range 0.70–0.85</div>
                </div>
                <div className="bg-muted/20 rounded-lg p-3">
                  <div className="text-xs text-muted-foreground mb-1">Load per ft² (EUI proxy)</div>
                  <div className="text-lg font-bold text-foreground">{(res.total / (parseFloat(floorArea) || 1)).toFixed(0)} <span className="text-sm font-normal text-muted-foreground">BTU/hr·ft²</span></div>
                </div>
              </div>

              {/* Load Breakdown */}
              <div className="bg-card border border-border rounded-xl overflow-hidden">
                <button className="w-full flex items-center justify-between px-5 py-3 text-sm font-medium text-foreground"
                  onClick={() => setShowDetail(d => !d)}>
                  <span>Load Component Breakdown</span>
                  <ChevronDown className={`w-4 h-4 transition-transform ${showDetail ? "rotate-180" : ""}`} />
                </button>
                {showDetail && (
                  <div className="px-5 pb-4 overflow-x-auto">
                    <table className="w-full text-xs text-left">
                      <thead>
                        <tr className="border-b border-border text-muted-foreground">
                          <th className="pb-2 pr-4 font-medium">Component</th>
                          <th className="pb-2 pr-4 text-right font-medium">BTU/hr</th>
                          <th className="pb-2 text-right font-medium">% of Total</th>
                        </tr>
                      </thead>
                      <tbody className="text-foreground/80">
                        {[
                          ["Walls (conduction)", res.qWall],
                          ["Roof (conduction + sol-air)", res.qRoof],
                          ["Windows (conduction)", res.qGlass],
                          ["Solar gain through glass", res.qSolar],
                          ["Occupant sensible", res.qPeople],
                          ["Lighting", res.qLight],
                          ["Equipment / plug loads", res.qEquip],
                          ["Infiltration (sensible)", res.qInfSen],
                          ["Occupant latent", res.latent],
                        ].map(([label, val]) => (
                          <tr key={label as string} className="border-b border-border/50 last:border-0">
                            <td className="py-1.5 pr-4">{label}</td>
                            <td className="py-1.5 pr-4 text-right font-mono">{Math.round(val as number).toLocaleString()}</td>
                            <td className="py-1.5 text-right font-mono">{((val as number) / res.total * 100).toFixed(1)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="flex items-start gap-2 bg-muted/20 rounded-lg p-3 mb-5 text-xs text-muted-foreground">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Simplified ACCA Manual J methodology — suitable for preliminary sizing and design checks. For permit-level design, a full block-load Manual J calculation is required using ACCA-approved software (e.g., Wrightsoft, Elite RHVAC). Infiltration assumes 0.35 ACH natural infiltration per ASHRAE 62.2.
            </span>
          </div>

          <DownloadGate toolName="hvac-cooling-load">
            <button className="w-full flex items-center justify-center gap-2 py-3 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-colors"
              onClick={() => window.print()}>
              <Printer className="w-4 h-4" /> Print Cooling Load Summary
            </button>
          </DownloadGate>
        </div>
      </div>
    </>
  );
}
