/**
 * Hot Spot Evaluator — MARSSIM §8.5
 *
 * Evaluates elevated measurements against DCGL_W and DCGL_EMC.
 * Applies area-weighted averaging to determine whether a survey unit
 * with hot spots can still be cleared or requires remediation.
 */
import { useState, useMemo, useEffect } from "react";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import { AlertTriangle, CheckCircle2, XCircle, Target, Flame } from "lucide-react";
import CalcLeadCapture from "@/components/CalcLeadCapture";
import { trackCalcUse } from "@/lib/calcTrack";
import { bridgeHotspot, bridgeGuardianContext } from "@/lib/calcDataBridge";
import { ExternalLink, X as CloseIcon, ArrowRight } from "lucide-react";
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ReferenceLine,
  ResponsiveContainer, Cell,
} from "recharts";
import SiteMeta from "@/components/SiteMeta";

// ── KUMC presets ─────────────────────────────────────────────────────────────
const KUMC_PRESETS = [
  { label: "H-3 (KUMC)", dcglW: 15000, dcglEmc: 45000, unit: "dpm/100cm²" },
  { label: "C-14 (KUMC)", dcglW: 5000,  dcglEmc: 15000, unit: "dpm/100cm²" },
  { label: "Custom",       dcglW: 0,     dcglEmc: 0,     unit: "dpm/100cm²" },
];

type Status = "CLEAR" | "HOTSPOT_OK" | "REMEDIATE_HOTSPOT" | "FAIL_AVG" | "FAIL_EMC";

interface MeasRow {
  id: number;
  value: string;
  isHotspot: boolean;
  areaSqFt: string;
}

function newRow(id: number): MeasRow {
  return { id, value: "", isHotspot: false, areaSqFt: "1" };
}

const STATUS_CONFIG: Record<Status, { label: string; color: string; bg: string; icon: any; desc: string }> = {
  CLEAR:             { label: "CLEAR",              color: "var(--clr-ok)", bg: "var(--clr-ok-bg)", icon: CheckCircle2, desc: "All measurements within limits. Area-weighted average ≤ DCGL_W. No EMC exceedances." },
  HOTSPOT_OK:        { label: "HOT SPOT — CLEAR",  color: "var(--clr-warning)", bg: "var(--clr-warning-bg)", icon: CheckCircle2, desc: "Elevated measurements present but area-weighted average ≤ DCGL_W and no EMC exceedances. May clear with documentation." },
  REMEDIATE_HOTSPOT: { label: "REMEDIATE HOT SPOT",color: "#f97316", bg: "#f9731615", icon: AlertTriangle, desc: "EMC exceeded at one or more measurement points. Those locations require remediation before clearance survey." },
  FAIL_AVG:          { label: "FAIL — AVERAGE",    color: "#ef4444", bg: "#ef444415", icon: XCircle,      desc: "Area-weighted average exceeds DCGL_W. Entire survey unit requires remediation." },
  FAIL_EMC:          { label: "FAIL — EMC",         color: "#ff4757", bg: "#ff475715", icon: XCircle,      desc: "One or more measurements exceed DCGL_EMC (Elevated Measurement Comparison). Immediate remediation required." },
};

function fmt(v: number): string {
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
  if (v >= 1000) return `${(v / 1000).toFixed(1)}K`;
  return v.toFixed(1);
}

export default function HotspotEvaluator() {
  const [presetIdx, setPresetIdx] = useState(0);
  const [dcglW, setDcglW] = useState("15000");
  const [dcglEmc, setDcglEmc] = useState("45000");
  const [unitLabel, setUnitLabel] = useState("dpm/100cm²");
  const [suArea, setSuArea] = useState("800");   // survey unit total area (ft²)
  const [measurements, setMeasurements] = useState<MeasRow[]>([
    newRow(1), newRow(2), newRow(3),
  ]);
  const [nextId, setNextId] = useState(4);
  const [bulkInput, setBulkInput] = useState("");
  const [showBulk, setShowBulk] = useState(false);

  useEffect(() => { trackCalcUse("hotspot-evaluator"); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── B15 consumer (Guardian QS project context → prefill DCGL_W) ───────────
  const [guardianCtx, setGuardianCtx] = useState(() => bridgeGuardianContext.load());
  const dismissGuardianCtx = () => { bridgeGuardianContext.clear(); setGuardianCtx(null); };
  const applyGuardianCtx = () => {
    if (!guardianCtx) return;
    const iso = guardianCtx.primaryIsotope;
    const dcgl = iso ? guardianCtx.dcglValues[iso] : undefined;
    if (typeof dcgl !== "number" || !Number.isFinite(dcgl) || dcgl <= 0) return;
    setPresetIdx(2); // Custom
    setDcglW(dcgl.toString());
    // Default DCGL_EMC heuristic of 3× DCGL_W when no project-specific Area
    // Factor is supplied. This is a practical fallback only — the actual
    // Area Factor depends on hot spot size, nuclide and dose pathway per
    // MARSSIM §8.5 / NUREG-1505 — operator should override for site-specific
    // AFs (smaller hot spots can justify higher AFs; larger ones lower).
    setDcglEmc((dcgl * 3).toString());
    setUnitLabel(guardianCtx.dcglUnits || "dpm/100cm²");
  };
  const guardianHasUsableDcgl = !!guardianCtx
    && !!guardianCtx.primaryIsotope
    && typeof guardianCtx.dcglValues[guardianCtx.primaryIsotope] === "number"
    && Number.isFinite(guardianCtx.dcglValues[guardianCtx.primaryIsotope])
    && guardianCtx.dcglValues[guardianCtx.primaryIsotope] > 0;

  const applyPreset = (idx: number) => {
    setPresetIdx(idx);
    const p = KUMC_PRESETS[idx];
    if (p.dcglW > 0) {
      setDcglW(p.dcglW.toString());
      setDcglEmc(p.dcglEmc.toString());
      setUnitLabel(p.unit);
    }
  };

  const addRow = () => {
    setMeasurements(m => [...m, newRow(nextId)]);
    setNextId(n => n + 1);
  };

  const removeRow = (id: number) => setMeasurements(m => m.filter(r => r.id !== id));
  const updateRow = (id: number, field: string, value: string | boolean) =>
    setMeasurements(m => m.map(r => r.id === id ? { ...r, [field]: value } : r));

  const applyBulk = () => {
    const vals = bulkInput.split(/[\s,;]+/).map(v => parseFloat(v.trim())).filter(v => !isNaN(v) && v > 0);
    if (!vals.length) return;
    const rows: MeasRow[] = vals.map((v, i) => ({ id: nextId + i, value: v.toString(), isHotspot: false, areaSqFt: "1" }));
    setMeasurements(rows);
    setNextId(n => n + vals.length);
    setShowBulk(false);
    setBulkInput("");
  };

  const DCGL_W   = parseFloat(dcglW)   || 0;
  const DCGL_EMC = parseFloat(dcglEmc) || 0;
  const SU_AREA  = parseFloat(suArea)  || 0;

  const parsed = useMemo(() => measurements.map(r => ({
    ...r,
    numVal: parseFloat(r.value) || 0,
    areaNum: parseFloat(r.areaSqFt) || 1,
  })), [measurements]);

  const validMeas = parsed.filter(r => r.numVal > 0);

  // Area-weighted average
  const hotspotMeas  = validMeas.filter(r => r.isHotspot);
  const bgMeas       = validMeas.filter(r => !r.isHotspot);

  const hotspotArea  = hotspotMeas.reduce((s, r) => s + r.areaNum, 0);
  const bgArea       = Math.max(0, SU_AREA - hotspotArea);
  const hotspotAvg   = hotspotMeas.length ? hotspotMeas.reduce((s, r) => s + r.numVal, 0) / hotspotMeas.length : 0;
  const bgAvg        = bgMeas.length ? bgMeas.reduce((s, r) => s + r.numVal, 0) / bgMeas.length : 0;

  const weightedAvg = SU_AREA > 0 && (hotspotArea + bgArea) > 0
    ? (hotspotAvg * hotspotArea + bgAvg * bgArea) / (hotspotArea + bgArea)
    : validMeas.length ? validMeas.reduce((s, r) => s + r.numVal, 0) / validMeas.length : 0;

  const emcExceedances = validMeas.filter(r => DCGL_EMC > 0 && r.numVal > DCGL_EMC);
  const overDcglW      = validMeas.filter(r => DCGL_W > 0 && r.numVal > DCGL_W);

  const status: Status = (() => {
    if (!validMeas.length || DCGL_W === 0) return "CLEAR";
    if (emcExceedances.length > 0 && DCGL_EMC > 0) return "FAIL_EMC";
    if (weightedAvg > DCGL_W)                       return "FAIL_AVG";
    if (overDcglW.length > 0)                       return "HOTSPOT_OK";
    return "CLEAR";
  })();

  const statusCfg = STATUS_CONFIG[status];
  const StatusIcon = statusCfg.icon;

  // ── Bridge: publish hotspot context to ALARA Calculator (B4 producer) ─────
  // Surface activity (dpm/100cm²) is *not* directly convertible to mrem/hr,
  // so ALARA receives this as an informational banner, not a dose-rate entry.
  useEffect(() => {
    if (validMeas.length === 0 || DCGL_W <= 0) return;
    bridgeHotspot.save({
      surveyUnitName: KUMC_PRESETS[presetIdx].label,
      status,
      dcglW: DCGL_W,
      dcglEmc: DCGL_EMC,
      unitLabel,
      surveyUnitArea_ft2: SU_AREA,
      totalMeasurements: validMeas.length,
      hotspotMeasurements: hotspotMeas.length,
      emcExceedances: emcExceedances.length,
      weightedAvg: +weightedAvg.toFixed(2),
      fracOfDcglW: +(weightedAvg / DCGL_W).toFixed(3),
    });
  }, [validMeas.length, status, DCGL_W, DCGL_EMC, unitLabel, SU_AREA, hotspotMeas.length, emcExceedances.length, weightedAvg, presetIdx]);

  // Chart data
  const chartData = validMeas.map(r => ({
    name: `#${measurements.findIndex(m => m.id === r.id) + 1}`,
    value: r.numVal,
    isHotspot: r.isHotspot,
    overDcglW: DCGL_W > 0 && r.numVal > DCGL_W,
    overEmc:   DCGL_EMC > 0 && r.numVal > DCGL_EMC,
  }));

  // Remediation targets
  const remediationRows = overDcglW.map(r => ({
    ...r,
    excess: r.numVal - DCGL_W,
    reductionNeeded: ((r.numVal - DCGL_W) / r.numVal * 100).toFixed(1),
    deconFactor: (r.numVal / DCGL_W).toFixed(2),
  }));

  return (
    <>
      <SiteMeta
        title="MARSSIM Hot Spot Evaluator — DCGL_EMC, Area-Weighted Average | Kojie"
        description="Free MARSSIM hot spot evaluator per NUREG-1575 §8.5. Compare elevated measurements to DCGL_W and DCGL_EMC. Apply area-weighted averaging to determine whether a survey unit with hot spots can be cleared or requires remediation."
        keywords="MARSSIM hot spot evaluator, DCGL EMC calculator, elevated measurement comparison, area weighted average contamination, NUREG-1575 section 8.5, hot spot remediation decision, survey unit clearance, nuclear decommissioning hot spot"
        canonical="https://kojie.works/kojie-tools/hotspot-evaluator"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie MARSSIM Hot Spot Evaluator",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "Evaluates elevated measurements against DCGL_W and DCGL_EMC per MARSSIM §8.5. Applies area-weighted averaging to determine survey unit clearance or remediation requirement.",
            "url": "https://kojie.works/kojie-tools/hotspot-evaluator",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Hot Spot Evaluator", "item": "https://kojie.works/kojie-tools/hotspot-evaluator" }
            ]
          }
        ]}
      />
      <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-16 text-center">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-red-500/40 bg-red-500/10 text-red-400 font-mono text-xs uppercase tracking-wider mb-6">
            <Flame className="w-3.5 h-3.5" />
            MARSSIM §8.5 · NUREG-1575
          </div>
          <h1 className="text-4xl sm:text-5xl font-display font-black mb-4 leading-tight">
            Hot Spot<br />
            <span className="text-red-400">Evaluator</span>
          </h1>
          <p className="text-muted-foreground text-base max-w-2xl mx-auto leading-relaxed">
            Evaluate elevated measurements against DCGL_W and DCGL_EMC. Applies area-weighted
            averaging per MARSSIM §8.5 to determine whether hot spots allow clearance
            or require remediation before Final Status Survey.
          </p>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        {/* B15 — Guardian QS project context banner (reverse-direction bridge) */}
        {guardianCtx && (
          <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-start gap-3">
            <ExternalLink className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-2 mb-1">
                <h3 className="font-bold text-sm">
                  Working from Guardian QS project
                  {guardianCtx.facilityName ? ` — ${guardianCtx.facilityName}` : ""}
                </h3>
                <button onClick={dismissGuardianCtx} className="text-muted-foreground hover:text-foreground" aria-label="Dismiss">
                  <CloseIcon className="w-4 h-4" />
                </button>
              </div>
              <p className="text-xs text-muted-foreground leading-relaxed mb-2">
                {guardianHasUsableDcgl
                  ? <>Project Data Hub has DCGL_W for <span className="font-mono text-emerald-300">{guardianCtx.primaryIsotope}</span> = <span className="font-mono text-emerald-300">{guardianCtx.dcglValues[guardianCtx.primaryIsotope]}</span> {guardianCtx.dcglUnits}. Apply it as the Custom preset — DCGL_EMC will default to 3× DCGL_W as a practical heuristic; override with your site-specific Area Factor per MARSSIM §8.5 / NUREG-1505 before any clearance decision.</>
                  : <>This project has no DCGL_W set for its primary isotope yet. Open the Project Data Hub in Guardian QS to add one, then return here to prefill.</>}
              </p>
              <div className="flex items-center gap-2 flex-wrap">
                {guardianHasUsableDcgl && (
                  <button onClick={applyGuardianCtx}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25">
                    <ArrowRight className="w-3 h-3" /> Use this DCGL
                  </button>
                )}
                <span className="text-[10px] font-mono text-muted-foreground">
                  Bridged from Guardian QS · {Math.max(0, Math.round((Date.now() - guardianCtx._ts) / 60000))}min ago
                </span>
              </div>
            </div>
          </div>
        )}

        {/* Method explanation */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-4">
            <Target className="w-3.5 h-3.5" /> MARSSIM §8.5 Hot Spot Evaluation Logic
          </div>
          <div className="grid md:grid-cols-3 gap-3 text-xs">
            {[
              { step: "1", title: "EMC Check", desc: "If any measurement > DCGL_EMC → that point MUST be remediated. No exceptions.", color: "#ef4444" },
              { step: "2", title: "Average Check", desc: "If area-weighted average > DCGL_W → entire survey unit fails and needs remediation.", color: "#f97316" },
              { step: "3", title: "Hot Spot Rule", desc: "If individual measurements > DCGL_W but weighted average ≤ DCGL_W → may clear with documentation.", color: "var(--clr-warning)" },
            ].map(s => (
              <div key={s.step} className="rounded-xl border border-border bg-muted/10 p-3">
                <div className="font-black text-2xl mb-1" style={{ color: s.color }}>Step {s.step}</div>
                <div className="font-bold text-sm mb-1" style={{ color: s.color }}>{s.title}</div>
                <div className="text-muted-foreground leading-snug">{s.desc}</div>
              </div>
            ))}
          </div>
        </div>

        {/* Inputs: DCGLs and Survey Unit */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-5">
            <h2 className="font-display font-bold text-lg">Survey Unit Parameters</h2>
            <div className="flex gap-1.5">
              {KUMC_PRESETS.map((p, i) => (
                <button key={i} onClick={() => applyPreset(i)}
                  className={`px-3 py-1.5 rounded-lg text-[10px] font-mono border font-bold transition-all ${presetIdx === i ? "border-red-500/50 bg-red-500/15 text-red-300" : "border-border text-muted-foreground hover:border-red-500/30"}`}>
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="grid md:grid-cols-4 gap-4">
            {[
              { label: "DCGL_W", value: dcglW, set: setDcglW, hint: "Derived Concentration Guideline (survey unit limit)" },
              { label: "DCGL_EMC", value: dcglEmc, set: setDcglEmc, hint: "Elevated Measurement Comparison (single-point limit)" },
              { label: "Survey Unit Area (ft²)", value: suArea, set: setSuArea, hint: "Total floor area of the survey unit" },
              { label: "Unit Label", value: unitLabel, set: setUnitLabel, hint: "Measurement units for display" },
            ].map(f => (
              <div key={f.label}>
                <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider block mb-1.5">{f.label}</label>
                <input value={f.value} onChange={e => f.set(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-500/30" />
                <p className="text-[10px] text-muted-foreground mt-1 leading-snug">{f.hint}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Measurement input */}
        <div className="rounded-2xl border border-border bg-card p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-display font-bold text-lg">Survey Measurements</h2>
            <div className="flex gap-2">
              <button onClick={() => setShowBulk(b => !b)}
                className="px-3 py-1.5 rounded-lg text-xs border border-border text-muted-foreground hover:text-foreground transition-all">
                {showBulk ? "Manual entry" : "Bulk paste"}
              </button>
              <button onClick={addRow}
                className="px-3 py-1.5 rounded-lg text-xs font-bold border border-red-500/30 text-red-300 hover:bg-red-500/10 transition-all">
                + Add row
              </button>
            </div>
          </div>

          {showBulk ? (
            <div className="space-y-3">
              <p className="text-xs text-muted-foreground">Paste measurements separated by commas, spaces, or newlines:</p>
              <textarea
                value={bulkInput}
                onChange={e => setBulkInput(e.target.value)}
                rows={4}
                placeholder="e.g. 1200, 3400, 8200, 14500, 22000, 1800, 990"
                className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-sm font-mono focus:outline-none focus:ring-2 focus:ring-red-500/30 resize-none"
              />
              <button onClick={applyBulk}
                className="px-4 py-2 rounded-xl text-sm font-bold bg-red-500/20 text-red-300 border border-red-500/30 hover:bg-red-500/30 transition-all">
                Apply {bulkInput.split(/[\s,;]+/).filter(v => !isNaN(parseFloat(v))).length} measurements
              </button>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="grid grid-cols-12 gap-2 text-[10px] font-mono text-muted-foreground uppercase tracking-wider px-2 mb-1">
                <div className="col-span-1">#</div>
                <div className="col-span-4">Value ({unitLabel})</div>
                <div className="col-span-3">Hot spot?</div>
                <div className="col-span-3">HS Area (ft²)</div>
                <div className="col-span-1" />
              </div>
              {measurements.map((r, i) => {
                const v = parseFloat(r.value) || 0;
                const overW = DCGL_W > 0 && v > DCGL_W;
                const overE = DCGL_EMC > 0 && v > DCGL_EMC;
                return (
                  <div key={r.id} className={`grid grid-cols-12 gap-2 items-center p-2.5 rounded-xl border transition-all ${overE ? "border-red-500/50 bg-red-500/10" : overW ? "border-orange-500/50 bg-orange-500/10" : "border-border bg-muted/10"}`}>
                    <div className="col-span-1 text-xs font-mono text-muted-foreground">{i + 1}</div>
                    <div className="col-span-4 flex items-center gap-2">
                      <input type="number" min="0" step="any" value={r.value}
                        onChange={e => updateRow(r.id, "value", e.target.value)}
                        className="w-full px-2 py-1.5 rounded-lg border border-border bg-background text-xs font-mono focus:outline-none"
                        placeholder="0" />
                      {overE && <span className="text-[9px] text-red-400 font-bold shrink-0">EMC!</span>}
                      {overW && !overE && <span className="text-[9px] text-orange-400 font-bold shrink-0">&gt;W</span>}
                    </div>
                    <div className="col-span-3 flex items-center gap-2">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="checkbox" checked={r.isHotspot}
                          onChange={e => updateRow(r.id, "isHotspot", e.target.checked)}
                          className="w-3.5 h-3.5 accent-red-500 cursor-pointer" />
                        <span className="text-xs text-muted-foreground">{r.isHotspot ? "Yes" : "No"}</span>
                      </label>
                    </div>
                    <div className="col-span-3">
                      <input type="number" min="0" step="1" value={r.areaSqFt}
                        onChange={e => updateRow(r.id, "areaSqFt", e.target.value)}
                        disabled={!r.isHotspot}
                        className="w-full px-2 py-1.5 rounded-lg border border-border bg-background text-xs font-mono focus:outline-none disabled:opacity-40" />
                    </div>
                    <div className="col-span-1 flex justify-end">
                      {measurements.length > 1 && (
                        <button onClick={() => removeRow(r.id)}
                          className="w-6 h-6 rounded text-muted-foreground hover:text-red-400 transition-all flex items-center justify-center">
                          ×
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Results */}
        {validMeas.length > 0 && DCGL_W > 0 && (
          <>
            {/* Verdict */}
            <div className="rounded-2xl border p-6"
              style={{ background: statusCfg.bg, borderColor: `${statusCfg.color}40` }}>
              <div className="flex items-center gap-3 mb-3">
                <StatusIcon className="w-6 h-6" style={{ color: statusCfg.color }} />
                <div>
                  <p className="font-display font-black text-2xl" style={{ color: statusCfg.color }}>{statusCfg.label}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{statusCfg.desc}</p>
                </div>
              </div>
              <div className="grid md:grid-cols-4 gap-4 mt-4 text-xs">
                {[
                  { label: "Total Measurements", value: validMeas.length },
                  { label: "Above DCGL_W",         value: overDcglW.length, alert: overDcglW.length > 0 },
                  { label: "Above DCGL_EMC",        value: emcExceedances.length, alert: emcExceedances.length > 0 },
                  { label: "Weighted Average",       value: `${fmt(weightedAvg)} ${unitLabel}`, alert: weightedAvg > DCGL_W },
                ].map((m, i) => (
                  <div key={i} className="rounded-xl bg-black/20 p-3 text-center">
                    <p className="text-[9px] font-mono text-muted-foreground uppercase tracking-wider mb-1">{m.label}</p>
                    <p className="font-display font-black text-xl" style={{ color: m.alert ? statusCfg.color : "inherit" }}>{m.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Bar chart */}
            <div className="rounded-2xl border border-border bg-card p-6">
              <h3 className="font-display font-bold mb-1">Measurements vs. DCGL Limits</h3>
              <p className="text-xs text-muted-foreground mb-5">Red dashed = DCGL_EMC · Orange dashed = DCGL_W · Orange bars = above DCGL_W · Red bars = above DCGL_EMC</p>
              <ResponsiveContainer width="100%" height={260}>
                <BarChart data={chartData} margin={{ top: 10, right: 20, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--clr-chart-grid)" />
                  <XAxis dataKey="name" tick={{ fill: "#888", fontSize: 11 }} />
                  <YAxis tick={{ fill: "#888", fontSize: 10 }} tickFormatter={v => fmt(v)} />
                  <Tooltip contentStyle={{ background: "var(--clr-chart-bg)", border: "1px solid var(--clr-chart-border)", borderRadius: 8, fontSize: 11 }}
                    formatter={(v: number) => [`${fmt(v)} ${unitLabel}`, "Value"]} />
                  {DCGL_W > 0 && (
                    <ReferenceLine y={DCGL_W} stroke="#f97316" strokeDasharray="5 3"
                      label={{ value: `DCGL_W = ${fmt(DCGL_W)}`, fill: "#f97316", fontSize: 9, position: "insideTopRight" }} />
                  )}
                  {DCGL_EMC > 0 && (
                    <ReferenceLine y={DCGL_EMC} stroke="#ef4444" strokeDasharray="5 3"
                      label={{ value: `EMC = ${fmt(DCGL_EMC)}`, fill: "#ef4444", fontSize: 9, position: "insideTopLeft" }} />
                  )}
                  {weightedAvg > 0 && (
                    <ReferenceLine y={weightedAvg} stroke="#60a5fa" strokeDasharray="4 2"
                      label={{ value: `Avg = ${fmt(weightedAvg)}`, fill: "#60a5fa", fontSize: 9, position: "insideTopRight" }} />
                  )}
                  <Bar dataKey="value" radius={[4, 4, 0, 0]}>
                    {chartData.map((d, i) => (
                      <Cell key={i} fill={d.overEmc ? "#ef4444" : d.overDcglW ? "#f97316" : "var(--clr-ok)"} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>

            {/* Remediation table */}
            {remediationRows.length > 0 && (
              <div className="rounded-2xl border border-orange-500/30 bg-orange-500/5 p-6">
                <h3 className="font-display font-bold mb-4 text-orange-400">Remediation Required — Above DCGL_W</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider border-b border-border">
                        <th className="text-left py-2 pr-4">Measurement</th>
                        <th className="text-right pr-4">Value</th>
                        <th className="text-right pr-4">DCGL_W</th>
                        <th className="text-right pr-4">Excess</th>
                        <th className="text-right pr-4">% Reduction needed</th>
                        <th className="text-right">Decon factor (DF)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {remediationRows.map((r, i) => (
                        <tr key={i} className="border-b border-border/50">
                          <td className="py-2 pr-4 font-mono">{measurements.findIndex(m => m.id === r.id) + 1}</td>
                          <td className="text-right pr-4 font-mono text-orange-400 font-bold">{fmt(r.numVal)}</td>
                          <td className="text-right pr-4 font-mono">{fmt(DCGL_W)}</td>
                          <td className="text-right pr-4 font-mono text-orange-400">{fmt(r.excess)}</td>
                          <td className="text-right pr-4 font-mono">{r.reductionNeeded}%</td>
                          <td className="text-right font-mono">{r.deconFactor}×</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[10px] text-muted-foreground/70 mt-3">
                  Decontamination factor (DF) = initial activity / post-decon activity required.
                  Typical achievable DFs: chemical wipe = 2–10×, abrasive blasting = 10–100×, surface removal = 100–1000×.
                </p>
              </div>
            )}
          </>
        )}

        <div className="rounded-2xl border border-yellow-500/20 bg-yellow-500/5 p-5 flex gap-3">
          <AlertTriangle className="w-4 h-4 text-yellow-400 shrink-0 mt-0.5" />
          <div className="text-xs text-muted-foreground leading-relaxed">
            <strong className="text-foreground">Regulatory Note.</strong> This tool implements a simplified area-weighted averaging model.
            Formal MARSSIM clearance requires the Wilcoxon Rank Sum (WRS) test AND the Sign Test applied to the full measurement dataset.
            DCGL_EMC must be derived from the survey unit dataset variance per NUREG-1575 §8.4, not assumed. Consult your HP/RSO and
            MARSSIM FSS plan before making clearance decisions.
          </div>
        </div>

        {validMeas.length > 0 && (
          <NuclearAIPanel
            calculator="hotspot-evaluator"
            inputs={{ dcglW_dpm100cm2: DCGL_W, dcglEMC_dpm100cm2: DCGL_EMC, surveyUnit_sqFt: SU_AREA, totalMeasurements: validMeas.length, hotspotMeasurements: hotspotMeas.length }}
            outputs={{ weightedAverage_dpm100cm2: weightedAvg, passesWeightedAvg: weightedAvg <= DCGL_W, emcExceedances: emcExceedances.length, measurementsAboveDcglW: overDcglW.length, hotspotArea_sqFt: hotspotArea, backgroundArea_sqFt: bgArea, hotspotAvg_dpm100cm2: hotspotAvg, backgroundAvg_dpm100cm2: bgAvg, overallStatus: status }}
          />
        )}

        <CalcLeadCapture hasResult={measurements.length > 0} source="hotspot-evaluator" />
      </div>
    </div>
    </>
  );
}
