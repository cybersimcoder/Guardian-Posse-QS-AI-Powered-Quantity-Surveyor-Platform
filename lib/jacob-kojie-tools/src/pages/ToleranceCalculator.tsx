import { useState, useMemo } from "react";
import { Ruler, AlertTriangle, Info } from "lucide-react";
import SiteMeta from "@/components/SiteMeta";

const BASE_URL = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";

// ── ASME B4.1 Fit Data ────────────────────────────────────────────────────
// Format: { nomMax (in), holeTol (thou), shaftUpper (thou), shaftLower (thou) }
// Hole (H basis): min = D, max = D + holeTol/1000"
// Shaft: max = D + shaftUpper/1000", min = D + shaftLower/1000"
// Clearance (+) / Interference (−):
//   minClearance = −shaftUpper
//   maxClearance = holeTol − shaftLower

type FitRange = { nomMax: number; holeTol: number; sU: number; sL: number };

interface FitClass {
  code: string;
  name: string;
  description: string;
  type: "clearance" | "transition" | "interference";
  ranges: FitRange[];
}

const FIT_CLASSES: FitClass[] = [
  {
    code: "RC1",
    name: "Close Sliding",
    description: "Accurate location with minimum play. Precision instruments, fine slides.",
    type: "clearance",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.20, sU: -0.10, sL: -0.25 },
      { nomMax: 0.24,  holeTol: 0.25, sU: -0.15, sL: -0.30 },
      { nomMax: 0.40,  holeTol: 0.30, sU: -0.20, sL: -0.35 },
      { nomMax: 0.71,  holeTol: 0.35, sU: -0.25, sL: -0.45 },
      { nomMax: 1.19,  holeTol: 0.40, sU: -0.30, sL: -0.55 },
      { nomMax: 1.97,  holeTol: 0.50, sU: -0.40, sL: -0.70 },
      { nomMax: 3.15,  holeTol: 0.60, sU: -0.40, sL: -0.90 },
    ],
  },
  {
    code: "RC2",
    name: "Sliding",
    description: "Accurate location with good play. Precision machine parts, sliding guides.",
    type: "clearance",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.25, sU: -0.10, sL: -0.30 },
      { nomMax: 0.24,  holeTol: 0.30, sU: -0.12, sL: -0.37 },
      { nomMax: 0.40,  holeTol: 0.40, sU: -0.15, sL: -0.50 },
      { nomMax: 0.71,  holeTol: 0.40, sU: -0.20, sL: -0.60 },
      { nomMax: 1.19,  holeTol: 0.50, sU: -0.25, sL: -0.75 },
      { nomMax: 1.97,  holeTol: 0.60, sU: -0.30, sL: -0.90 },
      { nomMax: 3.15,  holeTol: 0.70, sU: -0.30, sL: -1.00 },
    ],
  },
  {
    code: "RC3",
    name: "Precision Running",
    description: "Precision running where close accuracy required. Machine tool spindles, precision boring machines.",
    type: "clearance",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.40, sU: -0.30, sL: -0.55 },
      { nomMax: 0.24,  holeTol: 0.50, sU: -0.40, sL: -0.70 },
      { nomMax: 0.40,  holeTol: 0.60, sU: -0.50, sL: -0.90 },
      { nomMax: 0.71,  holeTol: 0.70, sU: -0.60, sL: -1.10 },
      { nomMax: 1.19,  holeTol: 0.80, sU: -0.80, sL: -1.30 },
      { nomMax: 1.97,  holeTol: 1.00, sU: -1.00, sL: -1.60 },
      { nomMax: 3.15,  holeTol: 1.20, sU: -1.20, sL: -1.80 },
    ],
  },
  {
    code: "RC5",
    name: "Medium Running",
    description: "Medium speed, moderate journal pressures. Engine bearings, centrifugal pumps.",
    type: "clearance",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.60, sU: -0.60, sL: -1.00 },
      { nomMax: 0.24,  holeTol: 0.70, sU: -0.70, sL: -1.20 },
      { nomMax: 0.40,  holeTol: 0.90, sU: -0.90, sL: -1.50 },
      { nomMax: 0.71,  holeTol: 1.00, sU: -1.00, sL: -1.80 },
      { nomMax: 1.19,  holeTol: 1.20, sU: -1.20, sL: -2.20 },
      { nomMax: 1.97,  holeTol: 1.60, sU: -1.60, sL: -2.80 },
      { nomMax: 3.15,  holeTol: 1.80, sU: -2.00, sL: -3.40 },
    ],
  },
  {
    code: "RC7",
    name: "Free Running",
    description: "High speeds, large temperature variations, or heavy journals. Large motor bearings.",
    type: "clearance",
    ranges: [
      { nomMax: 0.12,  holeTol: 1.00, sU: -1.00, sL: -1.60 },
      { nomMax: 0.24,  holeTol: 1.20, sU: -1.20, sL: -2.00 },
      { nomMax: 0.40,  holeTol: 1.40, sU: -1.40, sL: -2.40 },
      { nomMax: 0.71,  holeTol: 1.60, sU: -1.60, sL: -2.80 },
      { nomMax: 1.19,  holeTol: 2.00, sU: -2.00, sL: -3.50 },
      { nomMax: 1.97,  holeTol: 2.50, sU: -2.50, sL: -4.30 },
      { nomMax: 3.15,  holeTol: 3.00, sU: -3.00, sL: -5.00 },
    ],
  },
  {
    code: "LC1",
    name: "Close Locational Clearance",
    description: "Stationary parts that can be freely assembled and disassembled. Precision location.",
    type: "clearance",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.25, sU:  0.00, sL: -0.25 },
      { nomMax: 0.24,  holeTol: 0.30, sU:  0.00, sL: -0.30 },
      { nomMax: 0.40,  holeTol: 0.40, sU:  0.00, sL: -0.40 },
      { nomMax: 0.71,  holeTol: 0.40, sU:  0.00, sL: -0.40 },
      { nomMax: 1.19,  holeTol: 0.50, sU:  0.00, sL: -0.50 },
      { nomMax: 1.97,  holeTol: 0.60, sU:  0.00, sL: -0.60 },
      { nomMax: 3.15,  holeTol: 0.70, sU:  0.00, sL: -0.70 },
    ],
  },
  {
    code: "LN1",
    name: "Light Press",
    description: "Minimum interference. Accurate location of precision parts under light loads.",
    type: "interference",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.25, sU:  0.45, sL:  0.25 },
      { nomMax: 0.24,  holeTol: 0.30, sU:  0.50, sL:  0.30 },
      { nomMax: 0.40,  holeTol: 0.40, sU:  0.65, sL:  0.40 },
      { nomMax: 0.71,  holeTol: 0.40, sU:  0.70, sL:  0.40 },
      { nomMax: 1.19,  holeTol: 0.50, sU:  0.90, sL:  0.50 },
      { nomMax: 1.97,  holeTol: 0.60, sU:  1.00, sL:  0.60 },
      { nomMax: 3.15,  holeTol: 0.70, sU:  1.20, sL:  0.70 },
    ],
  },
  {
    code: "LN2",
    name: "Medium Press",
    description: "More interference than LN1. Hubs, bushings, gears requiring positive drive.",
    type: "interference",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.25, sU:  0.65, sL:  0.40 },
      { nomMax: 0.24,  holeTol: 0.30, sU:  0.80, sL:  0.50 },
      { nomMax: 0.40,  holeTol: 0.40, sU:  1.00, sL:  0.65 },
      { nomMax: 0.71,  holeTol: 0.40, sU:  1.10, sL:  0.70 },
      { nomMax: 1.19,  holeTol: 0.50, sU:  1.30, sL:  0.80 },
      { nomMax: 1.97,  holeTol: 0.60, sU:  1.60, sL:  1.00 },
      { nomMax: 3.15,  holeTol: 0.70, sU:  1.90, sL:  1.20 },
    ],
  },
  {
    code: "FN1",
    name: "Light Drive",
    description: "Readily assembled with press. Light drives, thin sections, long fits.",
    type: "interference",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.40, sU:  0.50, sL:  0.20 },
      { nomMax: 0.24,  holeTol: 0.50, sU:  0.60, sL:  0.20 },
      { nomMax: 0.40,  holeTol: 0.60, sU:  0.75, sL:  0.30 },
      { nomMax: 0.71,  holeTol: 0.70, sU:  0.90, sL:  0.30 },
      { nomMax: 1.19,  holeTol: 0.80, sU:  1.10, sL:  0.40 },
      { nomMax: 1.97,  holeTol: 1.00, sU:  1.40, sL:  0.50 },
      { nomMax: 3.15,  holeTol: 1.20, sU:  1.70, sL:  0.60 },
    ],
  },
  {
    code: "FN2",
    name: "Drive",
    description: "Medium press fit. Ordinary steel parts, shrink-fit on light sections.",
    type: "interference",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.40, sU:  0.85, sL:  0.50 },
      { nomMax: 0.24,  holeTol: 0.50, sU:  1.00, sL:  0.60 },
      { nomMax: 0.40,  holeTol: 0.60, sU:  1.30, sL:  0.80 },
      { nomMax: 0.71,  holeTol: 0.70, sU:  1.60, sL:  1.00 },
      { nomMax: 1.19,  holeTol: 0.80, sU:  2.10, sL:  1.30 },
      { nomMax: 1.97,  holeTol: 1.00, sU:  2.80, sL:  1.80 },
      { nomMax: 3.15,  holeTol: 1.20, sU:  3.70, sL:  2.40 },
    ],
  },
  {
    code: "FN3",
    name: "Heavy Drive",
    description: "Heavy sections or shrink fits on medium sections. Cast iron external members.",
    type: "interference",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.40, sU:  0.95, sL:  0.60 },
      { nomMax: 0.24,  holeTol: 0.50, sU:  1.20, sL:  0.80 },
      { nomMax: 0.40,  holeTol: 0.60, sU:  1.50, sL:  1.00 },
      { nomMax: 0.71,  holeTol: 0.70, sU:  1.90, sL:  1.30 },
      { nomMax: 1.19,  holeTol: 0.80, sU:  2.40, sL:  1.70 },
      { nomMax: 1.97,  holeTol: 1.00, sU:  3.20, sL:  2.20 },
      { nomMax: 3.15,  holeTol: 1.20, sU:  4.20, sL:  2.90 },
    ],
  },
  {
    code: "FN5",
    name: "Force/Shrink",
    description: "Highest interference. Designed to transmit frictional loads in ferrous assemblies. Requires heating or pressing.",
    type: "interference",
    ranges: [
      { nomMax: 0.12,  holeTol: 0.40, sU:  1.30, sL:  0.90 },
      { nomMax: 0.24,  holeTol: 0.50, sU:  1.70, sL:  1.20 },
      { nomMax: 0.40,  holeTol: 0.60, sU:  2.10, sL:  1.50 },
      { nomMax: 0.71,  holeTol: 0.70, sU:  2.80, sL:  2.10 },
      { nomMax: 1.19,  holeTol: 0.80, sU:  3.60, sL:  2.80 },
      { nomMax: 1.97,  holeTol: 1.00, sU:  5.00, sL:  3.80 },
      { nomMax: 3.15,  holeTol: 1.20, sU:  6.20, sL:  4.80 },
    ],
  },
];

function getFitRange(cls: FitClass, nomDia: number): FitRange | null {
  return cls.ranges.find((r) => nomDia <= r.nomMax) ?? null;
}

function fmt(val: number, dec = 5): string {
  return val.toFixed(dec);
}

export default function ToleranceCalculator() {
  const [nomDia, setNomDia]       = useState("1.000");
  const [fitCode, setFitCode]     = useState("RC3");
  const [units, setUnits]         = useState<"in" | "mm">("in");
  const [showRef, setShowRef]     = useState(false);

  const diaIn = useMemo(() => {
    const raw = parseFloat(nomDia);
    if (isNaN(raw) || raw <= 0) return null;
    return units === "mm" ? raw / 25.4 : raw;
  }, [nomDia, units]);

  const fitClass = FIT_CLASSES.find((f) => f.code === fitCode)!;

  const result = useMemo(() => {
    if (!diaIn) return null;
    if (diaIn > 3.15) return { error: "Nominal size exceeds 3.15\" (80 mm) — outside B4.1 table range shown here." };

    const rng = getFitRange(fitClass, diaIn);
    if (!rng) return { error: "No data for this size range." };

    const D = diaIn; // basic size, inches
    // Hole limits (H basis)
    const holeMin = D;
    const holeMax = D + rng.holeTol / 1000;
    // Shaft limits
    const shaftMax = D + rng.sU / 1000;
    const shaftMin = D + rng.sL / 1000;
    // Clearance (+) or Interference (−)
    const maxClear = holeMax - shaftMin; // most clearance / least interference
    const minClear = holeMin - shaftMax; // least clearance / most interference

    const toOut = (v: number) => units === "mm" ? v * 25.4 : v;
    const label = units === "mm" ? "mm" : "in";
    const dec   = units === "mm" ? 4 : 5;

    return {
      holeMin: toOut(holeMin), holeMax: toOut(holeMax),
      shaftMin: toOut(shaftMin), shaftMax: toOut(shaftMax),
      holeTol: toOut(rng.holeTol / 1000), shaftTol: toOut((rng.sU - rng.sL) / 1000),
      minClear: toOut(minClear), maxClear: toOut(maxClear),
      label, dec,
      isInterference: maxClear < 0,
      isMixed: minClear < 0 && maxClear >= 0,
    };
  }, [diaIn, fitClass, units]);

  const typeColor = {
    clearance: "text-green-400",
    transition: "text-yellow-400",
    interference: "text-red-400",
  }[fitClass.type];

  const fmtR = (v: number) => fmt(v, result?.dec ?? 5);

  return (
    <>
      <SiteMeta
        title="Tolerance Calculator — ASME B4.1 Limits & Fits | Kojie AI"
        description="Calculate hole and shaft limits for ASME B4.1 fit classes — RC, LC, LN, and FN. Shows clearance/interference range, go/no-go gauge dimensions, and tolerance band."
        keywords="tolerance calculator, ASME B4.1, limits and fits, clearance fit, interference fit, press fit, RC3, FN2, shaft hole tolerance"
        canonical={`${BASE_URL}/tolerance-calculator`}
      />

      <div className="min-h-screen bg-black text-gray-100 px-4 py-8">
        <div className="max-w-4xl mx-auto space-y-6">

          {/* Header */}
          <div className="flex items-start gap-3">
            <Ruler className="w-8 h-8 text-emerald-400 mt-1 flex-shrink-0" />
            <div>
              <h1 className="text-2xl font-bold text-white">
                Limits & Fits Calculator
              </h1>
              <p className="text-gray-400 text-sm mt-0.5">
                ASME B4.1 hole-basis system — RC, LC, LN, FN classes · inch or metric
              </p>
            </div>
          </div>

          {/* Disclaimer */}
          <div className="flex gap-2 bg-yellow-900/30 border border-yellow-700/40 rounded-lg p-3 text-sm text-yellow-300">
            <AlertTriangle className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>
              Reference tool based on ASME B4.1-1967 (R2009) tabular data.
              Verify against the published standard for production or safety-critical tolerances.
            </span>
          </div>

          {/* Inputs */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Units */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <label className="block text-xs text-gray-400 mb-1 uppercase tracking-wide">Units</label>
              <div className="flex gap-2 mt-2">
                {(["in", "mm"] as const).map((u) => (
                  <button
                    key={u}
                    onClick={() => setUnits(u)}
                    className={`flex-1 py-1.5 rounded font-mono text-sm font-semibold border ${
                      units === u
                        ? "bg-emerald-600 border-emerald-500 text-white"
                        : "bg-gray-800 border-gray-700 text-gray-400 hover:border-gray-600"
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            {/* Nominal Diameter */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <label className="block text-xs text-gray-400 mb-1 uppercase tracking-wide">
                Nominal Diameter ({units})
              </label>
              <input
                type="number"
                value={nomDia}
                onChange={(e) => setNomDia(e.target.value)}
                step={units === "mm" ? "0.5" : "0.0625"}
                min="0.01"
                max={units === "mm" ? "80" : "3.15"}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white font-mono text-lg focus:border-emerald-500 focus:outline-none"
              />
              <p className="text-xs text-gray-500 mt-1">
                Max {units === "mm" ? "80 mm" : "3.15\""} (B4.1 range)
              </p>
            </div>

            {/* Fit Class */}
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
              <label className="block text-xs text-gray-400 mb-1 uppercase tracking-wide">Fit Class</label>
              <select
                value={fitCode}
                onChange={(e) => setFitCode(e.target.value)}
                className="w-full bg-gray-800 border border-gray-700 rounded px-3 py-2 text-white font-mono text-sm focus:border-emerald-500 focus:outline-none"
              >
                <optgroup label="Running & Sliding (RC)">
                  {FIT_CLASSES.filter((f) => f.code.startsWith("RC")).map((f) => (
                    <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Locational Clearance (LC)">
                  {FIT_CLASSES.filter((f) => f.code.startsWith("LC")).map((f) => (
                    <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Locational Interference (LN)">
                  {FIT_CLASSES.filter((f) => f.code.startsWith("LN")).map((f) => (
                    <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
                  ))}
                </optgroup>
                <optgroup label="Force & Shrink (FN)">
                  {FIT_CLASSES.filter((f) => f.code.startsWith("FN")).map((f) => (
                    <option key={f.code} value={f.code}>{f.code} — {f.name}</option>
                  ))}
                </optgroup>
              </select>
            </div>
          </div>

          {/* Fit Description */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 flex items-start gap-3">
            <Info className="w-4 h-4 text-emerald-400 mt-0.5 flex-shrink-0" />
            <div>
              <span className={`font-semibold ${typeColor}`}>{fitClass.code} — {fitClass.name}</span>
              <span className="text-gray-300 ml-2 text-sm">{fitClass.description}</span>
            </div>
          </div>

          {/* Results */}
          {result && !("error" in result) && (
            <div className="space-y-4">
              {/* Tolerance Band Visual */}
              <TolDiagram
                holeMin={result.holeMin}
                holeMax={result.holeMax}
                shaftMin={result.shaftMin}
                shaftMax={result.shaftMax}
                dec={result.dec}
                label={result.label}
                isInterference={result.isInterference}
                isMixed={result.isMixed}
              />

              {/* Numeric Results */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Hole */}
                <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                  <h3 className="text-xs text-gray-400 uppercase tracking-wide mb-3">
                    Hole (H-basis)
                  </h3>
                  <div className="space-y-2 font-mono text-sm">
                    <Row label="Maximum" val={fmtR(result.holeMax)} unit={result.label} color="text-emerald-400" />
                    <Row label="Minimum" val={fmtR(result.holeMin)} unit={result.label} color="text-gray-300" />
                    <Row label="Tolerance" val={fmtR(result.holeTol)} unit={result.label} color="text-blue-400" />
                    <div className="pt-1 border-t border-gray-800">
                      <Row label="Go Gauge (max shaft enters hole)" val={fmtR(result.holeMin)} unit={result.label} color="text-yellow-400" small />
                      <Row label="No-Go Gauge (should not enter)" val={fmtR(result.holeMax)} unit={result.label} color="text-red-400" small />
                    </div>
                  </div>
                </div>

                {/* Shaft */}
                <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                  <h3 className="text-xs text-gray-400 uppercase tracking-wide mb-3">
                    Shaft
                  </h3>
                  <div className="space-y-2 font-mono text-sm">
                    <Row label="Maximum" val={fmtR(result.shaftMax)} unit={result.label} color="text-emerald-400" />
                    <Row label="Minimum" val={fmtR(result.shaftMin)} unit={result.label} color="text-gray-300" />
                    <Row label="Tolerance" val={fmtR(result.shaftTol)} unit={result.label} color="text-blue-400" />
                    <div className="pt-1 border-t border-gray-800">
                      <Row label="Go Gauge (fits over shaft min)" val={fmtR(result.shaftMin)} unit={result.label} color="text-yellow-400" small />
                      <Row label="No-Go Gauge (should not slide over)" val={fmtR(result.shaftMax)} unit={result.label} color="text-red-400" small />
                    </div>
                  </div>
                </div>
              </div>

              {/* Fit Summary */}
              <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
                <h3 className="text-xs text-gray-400 uppercase tracking-wide mb-3">Fit Summary</h3>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono text-sm">
                  {result.isInterference ? (
                    <>
                      <SummaryCard
                        label="Min Interference"
                        val={fmtR(Math.abs(result.maxClear))}
                        unit={result.label}
                        note="least tight (hole max, shaft min)"
                        color="text-orange-400"
                      />
                      <SummaryCard
                        label="Max Interference"
                        val={fmtR(Math.abs(result.minClear))}
                        unit={result.label}
                        note="tightest (hole min, shaft max)"
                        color="text-red-400"
                      />
                      <SummaryCard
                        label="Interference Range"
                        val={fmtR(Math.abs(result.minClear) - Math.abs(result.maxClear))}
                        unit={result.label}
                        note="= hole tol + shaft tol"
                        color="text-purple-400"
                      />
                    </>
                  ) : result.isMixed ? (
                    <>
                      <SummaryCard
                        label="Max Clearance"
                        val={fmtR(result.maxClear)}
                        unit={result.label}
                        note="loosest possible fit"
                        color="text-green-400"
                      />
                      <SummaryCard
                        label="Max Interference"
                        val={fmtR(Math.abs(result.minClear))}
                        unit={result.label}
                        note="tightest possible fit"
                        color="text-orange-400"
                      />
                      <SummaryCard
                        label="Fit Type"
                        val="Transition"
                        unit=""
                        note="may be clearance or interference"
                        color="text-yellow-400"
                      />
                    </>
                  ) : (
                    <>
                      <SummaryCard
                        label="Min Clearance"
                        val={fmtR(result.minClear)}
                        unit={result.label}
                        note="tightest (hole min, shaft max)"
                        color="text-blue-400"
                      />
                      <SummaryCard
                        label="Max Clearance"
                        val={fmtR(result.maxClear)}
                        unit={result.label}
                        note="loosest (hole max, shaft min)"
                        color="text-green-400"
                      />
                      <SummaryCard
                        label="Clearance Range"
                        val={fmtR(result.maxClear - result.minClear)}
                        unit={result.label}
                        note="= hole tol + shaft tol"
                        color="text-purple-400"
                      />
                    </>
                  )}
                </div>
              </div>
            </div>
          )}

          {result && "error" in result && (
            <div className="bg-red-900/30 border border-red-700/40 rounded-lg p-4 text-red-300">
              {result.error}
            </div>
          )}

          {!result && (
            <div className="bg-gray-900 border border-gray-800 rounded-lg p-4 text-gray-500 text-sm">
              Enter a valid nominal diameter to calculate limits.
            </div>
          )}

          {/* Quick Reference */}
          <div className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
            <button
              onClick={() => setShowRef(!showRef)}
              className="w-full flex items-center justify-between px-4 py-3 text-sm text-gray-300 hover:text-white hover:bg-gray-800 transition-colors"
            >
              <span className="font-semibold">ASME B4.1 Fit Class Quick Reference</span>
              <span className="text-gray-500">{showRef ? "▲" : "▼"}</span>
            </button>
            {showRef && (
              <div className="px-4 pb-4 overflow-x-auto">
                <table className="w-full text-xs text-gray-300 mt-2 min-w-[560px]">
                  <thead>
                    <tr className="text-gray-500 border-b border-gray-800">
                      <th className="text-left py-2 pr-4">Class</th>
                      <th className="text-left py-2 pr-4">Name</th>
                      <th className="text-left py-2 pr-4">Type</th>
                      <th className="text-left py-2">Typical Application</th>
                    </tr>
                  </thead>
                  <tbody>
                    {FIT_CLASSES.map((f) => (
                      <tr
                        key={f.code}
                        className={`border-b border-gray-900 cursor-pointer hover:bg-gray-800 ${fitCode === f.code ? "bg-gray-800/60" : ""}`}
                        onClick={() => setFitCode(f.code)}
                      >
                        <td className="py-1.5 pr-4 font-mono font-semibold text-emerald-400">{f.code}</td>
                        <td className="py-1.5 pr-4">{f.name}</td>
                        <td className={`py-1.5 pr-4 capitalize ${
                          f.type === "clearance" ? "text-green-400" :
                          f.type === "transition" ? "text-yellow-400" : "text-red-400"
                        }`}>{f.type}</td>
                        <td className="py-1.5 text-gray-400">{f.description.split(".")[0]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="text-xs text-gray-600 mt-3">
                  Click any row to select that fit class. RC = Running/Clearance · LC = Locational Clearance · LN = Locational Interference · FN = Force/Shrink
                </p>
              </div>
            )}
          </div>

          {/* Cross-links */}
          <div className="border-t border-gray-800 pt-4 text-sm text-gray-500">
            <span>Related tools: </span>
            {[
              ["Shaft Key Calculator", "/shaft-key-calculator"],
              ["Fastener Torque", "/fastener-torque-calculator"],
              ["Machinist Tap Drill", "/machinist-tap-drill"],
              ["Machinist Taper Calculator", "/machinist-taper-calculator"],
              ["Bearing Life (ISO 281)", "/bearing-life-calculator"],
            ].map(([label, path], i) => (
              <span key={path}>
                {i > 0 && " · "}
                <a href={`${BASE_URL}${path}`} className="text-emerald-400 hover:underline">{label}</a>
              </span>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}

// ── Sub-components ────────────────────────────────────────────────────────

function Row({ label, val, unit, color, small }: {
  label: string; val: string; unit: string; color: string; small?: boolean;
}) {
  return (
    <div className={`flex justify-between items-baseline ${small ? "text-xs text-gray-500" : ""}`}>
      <span className={small ? "" : "text-gray-400"}>{label}</span>
      <span className={color}>{val} {unit}</span>
    </div>
  );
}

function SummaryCard({ label, val, unit, note, color }: {
  label: string; val: string; unit: string; note: string; color: string;
}) {
  return (
    <div className="bg-gray-800/60 rounded-lg p-3 text-center">
      <div className="text-xs text-gray-400 mb-1">{label}</div>
      <div className={`text-xl font-bold ${color}`}>{val} <span className="text-sm">{unit}</span></div>
      <div className="text-xs text-gray-600 mt-1">{note}</div>
    </div>
  );
}

function TolDiagram({
  holeMin, holeMax, shaftMin, shaftMax, dec, label, isInterference, isMixed,
}: {
  holeMin: number; holeMax: number; shaftMin: number; shaftMax: number;
  dec: number; label: string; isInterference: boolean; isMixed: boolean;
}) {
  const allVals = [holeMin, holeMax, shaftMin, shaftMax].sort((a, b) => a - b);
  const lo = allVals[0];
  const hi = allVals[3];
  const range = hi - lo || 0.001;

  const pct = (v: number) => ((v - lo) / range) * 100;

  const holeLeft = pct(holeMin);
  const holeWidth = pct(holeMax) - holeLeft;
  const shaftLeft = pct(Math.min(shaftMin, shaftMax));
  const shaftWidth = Math.abs(pct(shaftMax) - pct(shaftMin));

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-lg p-4">
      <h3 className="text-xs text-gray-400 uppercase tracking-wide mb-4">Tolerance Band Diagram</h3>
      <div className="space-y-5">
        {/* Hole bar */}
        <div>
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>Hole (H)</span>
            <span className="text-emerald-400">{fmt(holeMin, dec)} → {fmt(holeMax, dec)} {label}</span>
          </div>
          <div className="relative h-6 bg-gray-800 rounded">
            <div
              className="absolute top-0 h-full bg-emerald-600/70 rounded border border-emerald-500/50"
              style={{ left: `${holeLeft}%`, width: `${Math.max(holeWidth, 0.5)}%` }}
            />
          </div>
        </div>

        {/* Shaft bar */}
        <div>
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>Shaft</span>
            <span className={isInterference ? "text-red-400" : isMixed ? "text-yellow-400" : "text-blue-400"}>
              {fmt(shaftMin, dec)} → {fmt(shaftMax, dec)} {label}
            </span>
          </div>
          <div className="relative h-6 bg-gray-800 rounded">
            <div
              className={`absolute top-0 h-full rounded border ${
                isInterference
                  ? "bg-red-600/70 border-red-500/50"
                  : isMixed
                  ? "bg-yellow-600/70 border-yellow-500/50"
                  : "bg-blue-600/70 border-blue-500/50"
              }`}
              style={{ left: `${shaftLeft}%`, width: `${Math.max(shaftWidth, 0.5)}%` }}
            />
          </div>
        </div>

        {/* Legend */}
        <div className="flex gap-4 text-xs text-gray-500 pt-1 border-t border-gray-800">
          <span className="flex items-center gap-1.5">
            <span className="w-3 h-3 rounded bg-emerald-600/70 border border-emerald-500/50 inline-block" />
            Hole tolerance zone
          </span>
          <span className="flex items-center gap-1.5">
            <span className={`w-3 h-3 rounded inline-block border ${
              isInterference ? "bg-red-600/70 border-red-500/50" : "bg-blue-600/70 border-blue-500/50"
            }`} />
            Shaft tolerance zone ({isInterference ? "interference" : isMixed ? "transition" : "clearance"} fit)
          </span>
        </div>
      </div>
    </div>
  );
}
