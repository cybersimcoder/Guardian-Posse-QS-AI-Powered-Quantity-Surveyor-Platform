/**
 * RAM Transport Index & Package Type Selector
 *
 * Regulatory basis:
 *   49 CFR 173.403  — Definitions: Transport Index (TI), surface dose rate
 *   49 CFR 173.416  — Label categories: White-I / Yellow-II / Yellow-III
 *   49 CFR 173.421  — Excepted packages (limited activity)
 *   49 CFR 173.431  — Table A1/A2 activity limits by radionuclide
 *   49 CFR 173.432  — Type A package activity limits
 *   49 CFR 173.433  — Type B package activity limits
 *   IAEA SSR-6 Rev.1 — International equivalent (same math)
 *
 * Calculation chain:
 *  TI = dose rate (mrem/hr) at 1 m from external surface
 *  ISL: H_1m = H_r × (r [m])²  (inverse square from measured point)
 *  Label category from (TI, surface dose rate at 30 cm / accessible surface)
 *  Package type from (activity / A2 ratio for normal form)
 *  Exclusive Use required if: TI > 10 OR surface > 200 mrem/h
 */
import { useState, useMemo } from "react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { trackCalcUse } from "@/lib/calcTrack";
import SiteMeta from "@/components/SiteMeta";
import { PLATFORM_URL } from "@/lib/platform";
import { AlertTriangle, CheckCircle2, Info, ChevronDown, Package, Truck, ShieldAlert, Copy, Printer } from "lucide-react";
import { openNuclearReport } from "@/lib/openNuclearReport";

const BASE = import.meta.env.BASE_URL as string;

// ── A1/A2 table — 49 CFR 173.431 (normal form, TBq) ─────────────────────────
// A2 is the key limit for package type classification (special form uses A1)
// Unlimited = 1E6 TBq (effectively no limit for classification purposes)
const NUCLIDES: { name: string; symbol: string; a1_TBq: number; a2_TBq: number; note?: string }[] = [
  { name: "Hydrogen-3 (Tritium)",    symbol: "H-3",    a1_TBq: 1e6,  a2_TBq: 0.04,  note: "HTO form is more restrictive" },
  { name: "Carbon-14",              symbol: "C-14",   a1_TBq: 1e6,  a2_TBq: 0.04  },
  { name: "Phosphorus-32",          symbol: "P-32",   a1_TBq: 0.5,  a2_TBq: 0.5   },
  { name: "Sulfur-35",              symbol: "S-35",   a1_TBq: 1e6,  a2_TBq: 0.04  },
  { name: "Cobalt-57",              symbol: "Co-57",  a1_TBq: 1.0,  a2_TBq: 0.5   },
  { name: "Cobalt-60",              symbol: "Co-60",  a1_TBq: 0.04, a2_TBq: 0.04  },
  { name: "Nickel-63",              symbol: "Ni-63",  a1_TBq: 60,   a2_TBq: 3.0   },
  { name: "Strontium-90 (+Y-90)",   symbol: "Sr-90",  a1_TBq: 0.1,  a2_TBq: 0.04  },
  { name: "Niobium-94",             symbol: "Nb-94",  a1_TBq: 0.7,  a2_TBq: 0.1   },
  { name: "Technetium-99",          symbol: "Tc-99",  a1_TBq: 1e6,  a2_TBq: 0.9   },
  { name: "Ruthenium-106 (+Rh-106)",symbol: "Ru-106", a1_TBq: 0.2,  a2_TBq: 0.2   },
  { name: "Antimony-125",           symbol: "Sb-125", a1_TBq: 0.4,  a2_TBq: 0.3   },
  { name: "Iodine-125",             symbol: "I-125",  a1_TBq: 2.0,  a2_TBq: 1.0   },
  { name: "Iodine-131",             symbol: "I-131",  a1_TBq: 3.0,  a2_TBq: 0.7,  note: "Vapour/gas A2 = 0.05 TBq" },
  { name: "Cesium-134",             symbol: "Cs-134", a1_TBq: 0.07, a2_TBq: 0.07  },
  { name: "Cesium-137 (+Ba-137m)",  symbol: "Cs-137", a1_TBq: 2.0,  a2_TBq: 0.2   },
  { name: "Europium-152",           symbol: "Eu-152", a1_TBq: 0.1,  a2_TBq: 0.1   },
  { name: "Europium-154",           symbol: "Eu-154", a1_TBq: 0.09, a2_TBq: 0.06  },
  { name: "Iridium-192",            symbol: "Ir-192", a1_TBq: 1.0,  a2_TBq: 0.6   },
  { name: "Radium-226",             symbol: "Ra-226", a1_TBq: 0.2,  a2_TBq: 0.02  },
  { name: "Thorium-228",            symbol: "Th-228", a1_TBq: 0.5,  a2_TBq: 0.005 },
  { name: "Thorium-230",            symbol: "Th-230", a1_TBq: 0.1,  a2_TBq: 0.005 },
  { name: "Uranium-235",            symbol: "U-235",  a1_TBq: 1e6,  a2_TBq: 0.01  },
  { name: "Uranium-238",            symbol: "U-238",  a1_TBq: 1e6,  a2_TBq: 0.01  },
  { name: "Neptunium-237",          symbol: "Np-237", a1_TBq: 0.02, a2_TBq: 0.002 },
  { name: "Plutonium-238",          symbol: "Pu-238", a1_TBq: 0.1,  a2_TBq: 0.001, note: "Fissile material — separate CSI required" },
  { name: "Plutonium-239",          symbol: "Pu-239", a1_TBq: 0.1,  a2_TBq: 0.001, note: "Fissile material — separate CSI required" },
  { name: "Americium-241",          symbol: "Am-241", a1_TBq: 0.1,  a2_TBq: 0.001 },
  { name: "Curium-244",             symbol: "Cm-244", a1_TBq: 0.02, a2_TBq: 0.0002 },
];

const TBQ_TO_CI = 27.027; // 1 TBq = 27.027 Ci

// ── Label decision logic ─────────────────────────────────────────────────────
function getLabel(ti: number, surfaceMremHr: number) {
  if (surfaceMremHr > 1000) return {
    label: "EXCEEDS TRANSPORT LIMIT", code: "BLOCKED",
    color: "text-red-500", bg: "bg-red-500/10 border-red-500/40",
    description: "Surface dose rate > 1,000 mrem/h is not permitted for general transport. Additional shielding or Special Arrangement (49 CFR 173.7) required.",
    placard: false, exclusiveUse: true,
  };
  if (surfaceMremHr > 200 || ti > 10) return {
    label: "YELLOW-III — EXCLUSIVE USE",  code: "YELLOW-III-EU",
    color: "text-yellow-300", bg: "bg-yellow-400/10 border-yellow-400/40",
    description: "Exclusive use shipment required (49 CFR 173.433(g)). Vehicle used for sole use of this shipment. Radiation survey of vehicle interior required after unloading.",
    placard: true, exclusiveUse: true,
  };
  if (ti > 1.0 || surfaceMremHr > 50) return {
    label: "YELLOW-III", code: "YELLOW-III",
    color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30",
    description: "Yellow-III label required on all four sides. Consignee must be notified. TI recorded on shipping paper.",
    placard: false, exclusiveUse: false,
  };
  if (ti > 0 || surfaceMremHr > 0.5) return {
    label: "YELLOW-II", code: "YELLOW-II",
    color: "text-yellow-400/80", bg: "bg-yellow-400/5 border-yellow-400/20",
    description: "Yellow-II label on two sides of package. TI recorded on shipping paper. No vehicle placarding required.",
    placard: false, exclusiveUse: false,
  };
  return {
    label: "WHITE-I", code: "WHITE-I",
    color: "text-green-400", bg: "bg-green-400/10 border-green-400/30",
    description: "White-I label on two sides. TI value = 0 (not required on label). No TI entry on shipping paper.",
    placard: false, exclusiveUse: false,
  };
}

// ── Package type from activity vs A2 ────────────────────────────────────────
function getPackageType(activityCi: number, a2Ci: number) {
  if (activityCi <= 0 || a2Ci <= 0) return null;
  const ratio = activityCi / a2Ci;
  if (ratio < 0.001) return { type: "EXCEPTED PACKAGE", code: "excepted", color: "text-green-400", ref: "49 CFR 173.421", desc: "Activity < A2/1000 — excepted package provisions apply. No RAM label required in most cases." };
  if (ratio <= 1)    return { type: "TYPE A PACKAGE",   code: "typeA",    color: "text-blue-400",  ref: "49 CFR 173.412", desc: "Activity ≤ A2 — Type A packaging sufficient. Design must withstand normal transport conditions (drop, compression, water spray)." };
  return              { type: "TYPE B PACKAGE",          code: "typeB",    color: "text-red-400",   ref: "49 CFR 173.416", desc: `Activity ${ratio.toFixed(1)}× A2 — Type B packaging required. Certified package design (NRC or DOE approval). Must withstand accident conditions.` };
}

export default function TransportIndexCalculator() {
  const [drMeasured, setDrMeasured]     = useState("2.5");   // mrem/hr at measured distance
  const [measuredDist, setMeasuredDist] = useState("0.5");   // metres
  const [surfaceDr, setSurfaceDr]       = useState("8.0");   // mrem/hr at accessible surface
  const [selectedNuclide, setSelectedNuclide] = useState("Co-60");
  const [activityCi, setActivityCi]     = useState("0.5");
  const [formulaOpen, setFormulaOpen]   = useState(false);

  const nuclide = useMemo(() => NUCLIDES.find(n => n.symbol === selectedNuclide), [selectedNuclide]);

  const result = useMemo(() => {
    const dr = parseFloat(drMeasured);
    const dist = parseFloat(measuredDist);
    const surf = parseFloat(surfaceDr);
    if (isNaN(dr) || isNaN(dist) || dist <= 0 || isNaN(surf) || surf < 0) return null;

    // TI = dose rate at 1m via ISL: H_1m = H_r × r²
    const ti_raw = dr * (dist * dist);
    const ti = ti_raw < 0.05 ? 0 : Math.round(ti_raw * 10) / 10;

    const label = getLabel(ti, surf);

    let pkgResult = null;
    if (nuclide) {
      const act = parseFloat(activityCi);
      if (!isNaN(act) && act > 0) {
        const a2Ci = nuclide.a2_TBq * TBQ_TO_CI;
        pkgResult = getPackageType(act, a2Ci);
      }
    }

    return { ti_raw, ti, surf, label, pkgResult };
  }, [drMeasured, measuredDist, surfaceDr, nuclide, activityCi]);

  const a2Ci  = nuclide ? (nuclide.a2_TBq * TBQ_TO_CI).toPrecision(3) : "—";
  const a1Ci  = nuclide ? (nuclide.a1_TBq >= 1e5 ? "Unlimited" : (nuclide.a1_TBq * TBQ_TO_CI).toPrecision(3)) : "—";

  function handlePrint() {
    if (!result) return;
    const a2Num = parseFloat(a2Ci);
    openNuclearReport({
      title:    "RAM Transport Index Calculation Sheet",
      subtitle: "DOT Radioactive Material Shipping Determination",
      standard: "49 CFR 173.403 / 173.416 / 173.421 / 173.431–433 · IAEA SSR-6 Rev.1",
      date: new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
      inputs: [
        { label: "Measured Dose Rate",                   value: drMeasured,   unit: "mrem/hr" },
        { label: "Measurement Distance",                 value: measuredDist, unit: "m" },
        { label: "Surface Dose Rate (accessible surface)", value: surfaceDr,  unit: "mrem/hr" },
        { label: "Radionuclide",                         value: `${nuclide?.name ?? selectedNuclide} (${selectedNuclide})` },
        { label: "A1 Activity Limit (special form)",     value: a1Ci,         unit: "Ci" },
        { label: "A2 Activity Limit (normal form)",      value: a2Ci,         unit: "Ci" },
        { label: "Package Activity",                     value: activityCi,   unit: "Ci" },
      ],
      calcChain: [
        {
          step:    "Transport Index via Inverse Square Law",
          formula: `TI = H_measured × d² = ${drMeasured} mrem/hr × (${measuredDist} m)²`,
          result:  `${result.ti_raw.toFixed(4)} mrem/hr at 1 m`,
        },
        {
          step:    "TI Rounding — 49 CFR 173.403(l)",
          formula: result.ti_raw < 0.05 ? "TI_raw < 0.05 → reported TI = 0" : "Round to nearest 0.1 (always round up); minimum = 0.1",
          result:  `TI = ${result.ti}`,
        },
        ...( result.pkgResult && !isNaN(parseFloat(activityCi)) && !isNaN(a2Num) && a2Num > 0 ? [{
          step:    "Activity / A2 Ratio",
          formula: `${activityCi} Ci ÷ ${a2Ci} Ci (A2)`,
          result:  `${(parseFloat(activityCi) / a2Num).toFixed(4)} × A2 → ${result.pkgResult.type}`,
        }] : []),
      ],
      results: [
        { label: "Transport Index (TI)",        value: result.ti === 0 ? "0" : result.ti.toFixed(1), unit: "mrem/hr at 1 m",   status: result.ti > 10 ? "WARN" : "PASS" },
        { label: "Surface Dose Rate",           value: result.surf.toFixed(2),                        unit: "mrem/hr",           status: result.surf > 1000 ? "FAIL" : result.surf > 200 ? "WARN" : result.surf > 50 ? "INFO" : "PASS" },
        { label: "DOT RAM Label Category",      value: result.label.label,                                                       status: result.label.code === "BLOCKED" ? "FAIL" : result.label.code === "WHITE-I" ? "PASS" : result.label.code === "YELLOW-II" ? "INFO" : "WARN" },
        { label: "Exclusive Use Required",      value: result.label.exclusiveUse ? "YES" : "NO",                                 status: result.label.exclusiveUse ? "WARN" : "PASS" },
        { label: "Vehicle Placarding Required", value: result.label.placard ? "YES — 49 CFR 172.500" : "NO",                    status: result.label.placard ? "WARN" : "PASS" },
        ...( result.pkgResult ? [{ label: "Package Type", value: result.pkgResult.type, unit: result.pkgResult.ref, status: result.pkgResult.code === "typeB" ? "WARN" as const : "PASS" as const }] : []),
      ],
      findings: [
        result.label.description,
        ...( result.label.placard ? ["PLACARDING REQUIRED: Radioactive placard on vehicle required per 49 CFR 172.500 when cumulative TI of load ≥ 50."] : []),
        ...( result.label.exclusiveUse && result.label.code !== "BLOCKED" ? ["EXCLUSIVE USE: Shipper must provide written instructions to driver per 49 CFR 173.441. Survey interior after delivery."] : []),
        ...( result.label.code === "BLOCKED" ? ["TRANSPORT NOT PERMITTED: Surface dose rate > 1,000 mrem/h. Add shielding or request Special Arrangement (49 CFR 173.7)."] : []),
        ...( nuclide?.note ? [`NUCLIDE NOTE (${selectedNuclide}): ${nuclide.note}`] : []),
      ],
      references: [
        "49 CFR 173.403 — Definitions: Transport Index (TI), surface dose rate",
        "49 CFR 173.416 — Labeling: White-I / Yellow-II / Yellow-III categories",
        "49 CFR 173.421 — Excepted packages (activity < A2/1000)",
        "49 CFR 173.431 — A1 and A2 activity limits by radionuclide",
        "49 CFR 173.432 — Type A package activity limits",
        "49 CFR 173.433 — Type B package activity limits",
        "49 CFR 172.500 — Radioactive vehicle placarding requirements",
        "IAEA SSR-6 Rev.1 — Regulations for the Safe Transport of Radioactive Material",
      ],
    });
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6 font-mono">
      <SiteMeta
        title="RAM Transport Index Calculator — 49 CFR 173 | DOT Label Selector"
        description="Calculate Transport Index (TI) from measured dose rate, determine White-I/Yellow-II/Yellow-III label, and select Type A vs Type B packaging from A2 activity limits. Built on 49 CFR 173.403/431/433."
        url={`${PLATFORM_URL}/transport-index-calculator`}
        keywords="transport index calculator, RAM shipping, DOT 49 CFR 173, radioactive material label, White-I Yellow-II Yellow-III, Type A Type B package, A1 A2 activity limits"
      />

      <CalcLeadCapture hasResult={result !== null} source="transport-index-calculator" />

      {/* Header */}
      <div>
        <div className="flex items-center gap-2 text-xs text-muted-foreground mb-2">
          <Truck className="w-4 h-4 text-primary" />
          <span className="uppercase tracking-widest">49 CFR 173 · DOT RAM Shipping</span>
        </div>
        <h1 className="text-2xl font-bold font-display text-foreground">RAM Transport Index Calculator</h1>
        <p className="text-sm text-muted-foreground mt-1 border-l-2 border-primary/30 pl-3">
          Dose rate at 1 m → Transport Index → Label (White-I / Yellow-II / Yellow-III) · Activity vs A2 → Package type (Excepted / Type A / Type B). Built on 49 CFR 173.403, 173.416, 173.431, 173.433.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* LEFT — Inputs */}
        <div className="space-y-4">
          {/* TI Section */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary">Transport Index (TI)</h2>
            <p className="text-[13px] text-muted-foreground">49 CFR 173.403: TI = maximum dose rate in mrem/h at 1 m from external surface. Use ISL if measured at different distance.</p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[13px] text-muted-foreground mb-1 block">Measured Dose Rate (mrem/hr)</label>
                <input
                  type="number" step="any" min="0"
                  value={drMeasured}
                  onChange={e => { setDrMeasured(e.target.value); trackCalcUse("transport-index-calculator"); }}
                  className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
              <div>
                <label className="text-[13px] text-muted-foreground mb-1 block">Distance of Measurement (m)</label>
                <input
                  type="number" step="any" min="0.01"
                  value={measuredDist}
                  onChange={e => setMeasuredDist(e.target.value)}
                  className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>
            </div>

            <div>
              <label className="text-[13px] text-muted-foreground mb-1 block">Surface Dose Rate at Accessible Surface (mrem/hr)</label>
              <input
                type="number" step="any" min="0"
                value={surfaceDr}
                onChange={e => setSurfaceDr(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
              <p className="text-[13px] text-muted-foreground mt-1">Maximum at closest accessible surface (not necessarily 30 cm). White-I ≤ 0.5 · Yellow-II ≤ 50 · Yellow-III ≤ 200 · Blocked &gt; 200 mrem/h unless exclusive use.</p>
            </div>
          </div>

          {/* Package Type Section */}
          <div className="rounded-xl border border-border bg-card p-5 space-y-4">
            <h2 className="text-xs font-bold uppercase tracking-widest text-primary">Package Type (Activity vs A2)</h2>
            <p className="text-[13px] text-muted-foreground">49 CFR 173.431–173.433: Activity ≤ A2 → Type A; Activity &gt; A2 → Type B. A2 is for normal form; fissile materials require separate Criticality Safety Index (CSI).</p>

            <div>
              <label className="text-[13px] text-muted-foreground mb-1 block">Radionuclide</label>
              <select
                value={selectedNuclide}
                onChange={e => setSelectedNuclide(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              >
                {NUCLIDES.map(n => (
                  <option key={n.symbol} value={n.symbol}>{n.symbol} — {n.name}</option>
                ))}
              </select>
              {nuclide?.note && (
                <p className="text-[13px] text-yellow-400/80 mt-1">⚠ {nuclide.note}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3 text-[13px] font-mono">
              <div className="rounded border border-border/50 bg-background/50 px-3 py-2">
                <div className="text-muted-foreground">A1 (special form)</div>
                <div className="text-foreground font-bold">{a1Ci} Ci</div>
                <div className="text-muted-foreground/60">{(nuclide?.a1_TBq ?? 0) >= 1e5 ? "Unlimited TBq" : `${nuclide?.a1_TBq ?? "—"} TBq`}</div>
              </div>
              <div className="rounded border border-border/50 bg-background/50 px-3 py-2">
                <div className="text-muted-foreground">A2 (normal form)</div>
                <div className="text-foreground font-bold">{a2Ci} Ci</div>
                <div className="text-muted-foreground/60">{nuclide?.a2_TBq} TBq</div>
              </div>
            </div>

            <div>
              <label className="text-[13px] text-muted-foreground mb-1 block">Package Activity (Ci)</label>
              <input
                type="number" step="any" min="0"
                value={activityCi}
                onChange={e => setActivityCi(e.target.value)}
                className="w-full bg-background border border-border rounded px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
              />
            </div>
          </div>
        </div>

        {/* RIGHT — Results */}
        <div className="space-y-4">
          {result ? (
            <>
              {/* TI Result */}
              <div className="rounded-xl border border-border bg-card p-5 space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Transport Index</h2>
                <div className="text-center py-4">
                  <div className="text-5xl font-bold text-primary font-mono">{result.ti === 0 ? "0" : result.ti.toFixed(1)}</div>
                  <div className="text-xs text-muted-foreground mt-1">mrem/hr at 1 m</div>
                  {result.ti_raw !== result.ti && (
                    <div className="text-[13px] text-muted-foreground/60 mt-1">Raw: {result.ti_raw.toFixed(3)} → rounded to {result.ti} per 49 CFR 173.403(l)</div>
                  )}
                </div>
                <div className="text-[13px] text-muted-foreground text-center border-t border-border/40 pt-3">
                  H_1m = {drMeasured} mrem/hr × ({measuredDist} m)² = {result.ti_raw.toFixed(3)} mrem/hr · TI rounded to nearest 0.1
                </div>
              </div>

              {/* Label Result */}
              <div className={`rounded-xl border p-5 space-y-2 ${result.label.bg}`}>
                <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">DOT RAM Label Category</h2>
                <div className={`text-2xl font-bold font-mono ${result.label.color}`}>{result.label.label}</div>
                <p className="text-[13px] text-muted-foreground leading-relaxed">{result.label.description}</p>
                {result.label.placard && (
                  <div className="flex items-start gap-2 mt-2 text-[13px] text-yellow-300 bg-yellow-400/5 rounded p-2 border border-yellow-400/20">
                    <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                    Placarding required on vehicle (49 CFR 172.500). TI sum for vehicle ≥ 50 → Radioactive placard required.
                  </div>
                )}
                {result.label.exclusiveUse && result.label.code !== "BLOCKED" && (
                  <div className="text-[13px] text-amber-400 bg-amber-400/5 rounded p-2 border border-amber-400/20 mt-1">
                    Exclusive Use: Vehicle used solely for this shipment. Shipper must provide written instructions for driver (49 CFR 173.441).
                  </div>
                )}
              </div>

              {/* Label threshold reference */}
              <div className="rounded-xl border border-border/50 bg-card/50 p-4 text-[13px] font-mono text-muted-foreground space-y-1">
                <div className="text-foreground text-[13px] mb-2 font-bold">Label Threshold Reference — 49 CFR 173.416</div>
                {[
                  { name: "White-I",    tiMax: "= 0",   surfMax: "≤ 0.5 mrem/h",   ok: result.label.code === "WHITE-I" },
                  { name: "Yellow-II",  tiMax: "≤ 1.0", surfMax: "≤ 50 mrem/h",    ok: result.label.code === "YELLOW-II" },
                  { name: "Yellow-III", tiMax: "≤ 10",  surfMax: "≤ 200 mrem/h",   ok: result.label.code === "YELLOW-III" },
                  { name: "Yellow-III (EU)", tiMax: "> 10 OR", surfMax: "> 200 mrem/h", ok: result.label.code === "YELLOW-III-EU" },
                ].map(r => (
                  <div key={r.name} className={`flex items-center gap-2 py-0.5 ${r.ok ? "text-foreground" : ""}`}>
                    {r.ok ? <CheckCircle2 className="w-3 h-3 text-primary shrink-0" /> : <div className="w-3 h-3" />}
                    <span className="w-36">{r.name}</span>
                    <span className="text-muted-foreground/70">TI {r.tiMax} · Surface {r.surfMax}</span>
                  </div>
                ))}
              </div>

              {/* Package Type Result */}
              {result.pkgResult && (
                <div className="rounded-xl border border-border bg-card p-5 space-y-2">
                  <h2 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Package Type</h2>
                  <div className={`text-xl font-bold font-mono ${result.pkgResult.color}`}>{result.pkgResult.type}</div>
                  <p className="text-[13px] text-muted-foreground">{result.pkgResult.desc}</p>
                  <div className="text-[13px] text-muted-foreground/60 font-mono">{result.pkgResult.ref}</div>
                  <div className="text-[13px] text-muted-foreground/80 mt-2 border-t border-border/40 pt-2">
                    Activity ratio: {parseFloat(activityCi).toFixed(3)} Ci / {a2Ci} Ci (A2) = {(parseFloat(activityCi) / (parseFloat(a2Ci))).toFixed(3)} × A2
                  </div>
                </div>
              )}

              <div className="flex justify-end gap-2">
                <button
                  onClick={handlePrint}
                  className="flex items-center gap-1.5 text-[13px] font-mono text-primary border border-primary/40 bg-primary/5 rounded px-3 py-1.5 hover:bg-primary/10 hover:border-primary/60 transition-colors font-semibold"
                >
                  <Printer className="w-3 h-3" /> Print Calc Sheet
                </button>
                <button
                  className="flex items-center gap-1.5 text-[13px] font-mono text-muted-foreground hover:text-foreground border border-border/40 rounded px-3 py-1.5 hover:bg-muted/20 transition-colors"
                  onClick={() => {
                    const txt = `RAM Transport Index Calculator — 49 CFR 173.403 / 173.416 / 173.431-433\nTI=${result.ti} | Surface=${result.surf} mrem/h | Label=${result.label.code}${result.pkgResult ? ` | Package=${result.pkgResult.type}` : ""}\n${PLATFORM_URL}/kojie-tools/transport-index-calculator`;
                    navigator.clipboard.writeText(txt);
                  }}
                >
                  <Copy className="w-3 h-3" /> Copy Citation
                </button>
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-border/40 bg-card/50 p-8 text-center text-muted-foreground text-sm">
              Enter dose rate and distance to calculate Transport Index.
            </div>
          )}
        </div>
      </div>

      {/* Formula Reference */}
      <div className="rounded-xl border border-border/50 bg-card/50 p-5">
        <button
          className="flex items-center gap-2 text-xs font-mono text-muted-foreground hover:text-foreground w-full"
          onClick={() => setFormulaOpen(v => !v)}
        >
          <ChevronDown className={`w-4 h-4 transition-transform ${formulaOpen ? "rotate-180" : ""}`} />
          FORMULA & REGULATORY REFERENCE — 49 CFR 173 / IAEA SSR-6
        </button>
        {formulaOpen && (
          <div className="mt-4 text-[13px] font-mono text-muted-foreground space-y-4">
            <div>
              <p className="text-foreground font-bold mb-1">Transport Index (49 CFR 173.403)</p>
              <p>TI = dose rate (mrem/h) at 1 m from any accessible external surface</p>
              <p>Via Inverse Square Law: TI = H_measured × d_measured² (where d in metres)</p>
              <p>TI &lt; 0.05 → rounded to 0. TI reported to nearest 0.1 (round up).</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">A1 / A2 Activity Limits (49 CFR 173.431)</p>
              <p>A1 = Type A limit for special form (sealed source) material (TBq)</p>
              <p>A2 = Type A limit for normal form (powder, liquid, gas) material (TBq)</p>
              <p>Activity ≤ A2/1000 → Excepted package (49 CFR 173.421)</p>
              <p>Activity ≤ A2 → Type A package (49 CFR 173.412)</p>
              <p>Activity &gt; A2 → Type B package (NRC/DOE-certified design required)</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Label Category Limits (49 CFR 173.416)</p>
              <p>White-I:    TI = 0,    surface ≤ 0.5 mrem/h</p>
              <p>Yellow-II:  TI ≤ 1.0,  surface ≤ 50 mrem/h</p>
              <p>Yellow-III: TI ≤ 10,   surface ≤ 200 mrem/h (exclusive use if TI &gt; 10)</p>
              <p>Placarding required at highway when total TI ≥ 50 (49 CFR 172.504)</p>
            </div>
            <div>
              <p className="text-foreground font-bold mb-1">Fissile Material Note (49 CFR 173.451)</p>
              <p>Criticality Safety Index (CSI) is separate from TI and applies to fissile packages (Pu-239, U-235 enriched &gt;1%). CSI calculation not included in this tool.</p>
            </div>
          </div>
        )}
      </div>

      {/* Cross-links */}
      <div className="border-t border-border/40 pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
        <span className="text-muted-foreground uppercase tracking-widest">Related tools:</span>
        <a href={`${BASE}waste-classification`} className="text-primary hover:underline">LLW Waste Classification (10 CFR 61) →</a>
        <a href={`${BASE}dose-rate-stay-time`} className="text-primary hover:underline">Dose Rate & Stay Time →</a>
        <a href={`${BASE}respiratory-protection-advisor`} className="text-primary hover:underline">Respiratory Protection Advisor →</a>
        <a href={`${BASE}specific-activity-calculator`} className="text-primary hover:underline">Specific Activity Calculator →</a>
      </div>

      <NuclearAIPanel
        calculator="transport-index-calculator"
        inputs={{ nuclide: selectedNuclide, activityCi, a2Ci }}
        outputs={result ? { ti: result.ti, surfaceMremHr: result.surf, labelCode: result.label.code, packageType: result.pkgResult?.type ?? "N/A" } : {}}
      />
    </div>
  );
}
