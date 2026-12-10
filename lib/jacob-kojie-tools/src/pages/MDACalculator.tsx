import { useState, useEffect } from "react";
import SiteMeta from "@/components/SiteMeta";
import RegGuideCallout from "@/components/RegGuideCallout";
import NuclearAIPanel from "@/components/NuclearAIPanel";
import CrossCalcBanner from "@/components/CrossCalcBanner";
import PrintButton from "@/components/PrintButton";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { AlertTriangle, Info, Activity, FlaskConical, ScanLine, CheckCircle2 } from "lucide-react";
import { bridgeMda, bridgeScanMdc } from "@/lib/calcDataBridge";
import { findInstrument } from "@/ontology";

const BASE = import.meta.env.BASE_URL;
const canonical = `https://kojie.works${BASE}mda-calculator`;

// ── Scan probe presets ───────────────────────────────────────────────────────
//
// Wiring policy: scan-mode probe area + efficiency come from the shared
// `@/ontology` INSTRUMENTS registry (single source of truth for detector
// specs — same probes ScanPlanner and the data-normalizer see). Display
// labels are tailored per-preset to preserve the original UX strings.
// The "Custom" sentinel that lets the user enter their own values stays
// local — it isn't an instrument.
//
// Scan vs 4π: the ontology distinguishes `scanArea_cm2` / `scanEfficiency`
// from `area_cm2` / `efficiency4pi`. The former are operator-held wand
// values used here; the latter are reference geometry used by lab/spec
// calculators. Do not collapse them.
type ProbePreset = { label: string; area: number; eff: number; note: string };

const SCAN_PRESET_FMT: Record<string, (area: number) => string> = {
  "ludlum-44-9": (a) => `Ludlum 44-9 Pancake GM (${a} cm²)`,
  "lnd-489":     (a) => `LND-489 Gas-flow Proportional (${a} cm²)`,
  "nai-2x2":     (a) => `Bicron Scint. 2×2 NaI (gamma, ${a} cm²)`,
  "zns-alpha":   (a) => `ZnS(Ag) Alpha Scintillation (${a} cm²)`,
};
const SCAN_INSTRUMENT_IDS = ["ludlum-44-9", "lnd-489", "nai-2x2", "zns-alpha"] as const;

const PROBE_PRESETS: ProbePreset[] = [
  ...SCAN_INSTRUMENT_IDS.map((id): ProbePreset => {
    const i = findInstrument(id);
    if (!i || typeof i.scanArea_cm2 !== "number" || typeof i.scanEfficiency !== "number") {
      throw new Error(`MDACalculator: ontology missing scan fields for "${id}"`);
    }
    return {
      label: SCAN_PRESET_FMT[id](i.scanArea_cm2),
      area: i.scanArea_cm2,
      eff: i.scanEfficiency,
      note: i.scanNote ?? "",
    };
  }),
  { label: "Custom (enter below)", area: 0, eff: 0, note: "" },
];

export default function MDACalculator() {
  const [activeTab, setActiveTab] = useState<"lab" | "scan">("lab");

  // ── Lab MDA state ──────────────────────────────────────────────────────────
  const [background, setBackground] = useState("");
  const [countTime,  setCountTime]  = useState("");
  const [efficiency, setEfficiency] = useState("");
  const [yield_,     setYield_]     = useState("1.0");
  const [blanks,     setBlanks]     = useState("1");

  type LabResult = {
    Nb: number; Ld: number; Lc: number; MDA_cpm: number;
    MDA_dpm: number; MDA_Bq: number; MDA_pCi: number;
    decisCpm: number; decisDpm: number;
  };
  const [labResult, setLabResult] = useState<null | LabResult>(null);
  const [labError,  setLabError]  = useState("");

  // ── Scan MDC state ─────────────────────────────────────────────────────────
  const [scanBgCpm,     setScanBgCpm]     = useState("40");
  const [scanTimeMin,   setScanTimeMin]   = useState("1");
  const [scanEffPct,    setScanEffPct]    = useState("25");
  const [scanProbeArea, setScanProbeArea] = useState("15.5");
  const [scanPreset,    setScanPreset]    = useState(0);
  const [scanDcglW,     setScanDcglW]     = useState("5000");

  type ScanResult = {
    Nb: number; Ld: number; Lc: number;
    MDC_dpm100: number; Lc_dpm100: number;
    Af: number; dcglW: number;
    surveyAdequate: boolean; ratio: number;
  };
  const [scanResult, setScanResult] = useState<null | ScanResult>(null);
  const [scanError,  setScanError]  = useState("");

  const [dcglBridge, setDcglBridge] = useState<null | { isotope: string; dcglW: number; unit: string }>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem("kojie_bridge_dcgl");
      if (raw) {
        const parsed = JSON.parse(raw);
        setDcglBridge(parsed);
        if (parsed.dcglW) setScanDcglW(String(parsed.dcglW));
      }
    } catch {}
  }, []);

  // ── Preset handler ─────────────────────────────────────────────────────────
  function applyPreset(idx: number) {
    setScanPreset(idx);
    const p = PROBE_PRESETS[idx];
    if (p.area > 0) setScanProbeArea(String(p.area));
    if (p.eff > 0) setScanEffPct(String(p.eff * 100));
  }

  // ── Lab MDA calculation ────────────────────────────────────────────────────
  function calcLab() {
    setLabError(""); setLabResult(null);
    const Rb  = parseFloat(background);
    const t   = parseFloat(countTime);
    const E   = parseFloat(efficiency) / 100;
    const Y   = parseFloat(yield_);
    const n   = parseInt(blanks) || 1;

    if (isNaN(Rb) || Rb < 0)      { setLabError("Enter a non-negative background count rate."); return; }
    if (isNaN(t)  || t <= 0)      { setLabError("Enter a positive counting time."); return; }
    if (isNaN(E) || E <= 0 || E > 1) { setLabError("Detector efficiency must be 0.1–100%."); return; }
    if (isNaN(Y) || Y <= 0 || Y > 1) { setLabError("Radiation yield must be between 0.01 and 1.0."); return; }

    const Nb = Rb * t;
    const Lc = 2.33 * Math.sqrt(Nb * (1 + 1/n));
    const Ld = 4.65 * Math.sqrt(Nb * (1 + 1/n)) + 2.71;
    const MDA_cpm = Ld / t;
    const MDA_dpm = MDA_cpm / (E * Y);
    const MDA_Bq  = MDA_dpm / 60;
    const MDA_pCi = MDA_dpm / 2.22;
    const decisCpm = Lc / t;
    const decisDpm = decisCpm / (E * Y);

    setLabResult({ Nb, Ld, Lc, MDA_cpm, MDA_dpm, MDA_Bq, MDA_pCi, decisCpm, decisDpm });
    bridgeMda.save({ mdaDpm: MDA_dpm, lcDpm: decisDpm, efficiency: E, yieldFraction: Y });
  }

  // ── Scan MDC calculation ───────────────────────────────────────────────────
  // Formula per NUREG-1757 §6.6 / MARSSIM §6.3.3 (Currie method, static frisk):
  //   L_D = 2.71 + 4.65 × √(R_B × t)       [counts — detection limit]
  //   L_c = 2.33 × √(R_B × t)               [counts — decision threshold]
  //   MDC (dpm/100cm²) = L_D / (E × t × A_f)
  //   Survey adequate if MDC ≤ DCGL_W / 2   [NUREG-1575 §6.3.3 — 50% of DCGL_W]
  function calcScan() {
    setScanError(""); setScanResult(null);
    const Rb    = parseFloat(scanBgCpm);
    const t     = parseFloat(scanTimeMin);
    const E     = parseFloat(scanEffPct) / 100;
    const Araw  = parseFloat(scanProbeArea);
    const dcgl  = parseFloat(scanDcglW);

    if (isNaN(Rb) || Rb < 0)        { setScanError("Enter a non-negative background count rate (cpm)."); return; }
    if (isNaN(t)  || t <= 0)        { setScanError("Enter a positive static count time (minutes)."); return; }
    if (isNaN(E)  || E <= 0 || E > 1) { setScanError("Detector efficiency must be between 0.1 and 100%."); return; }
    if (isNaN(Araw) || Araw <= 0)   { setScanError("Probe active area must be greater than 0 cm²."); return; }
    if (isNaN(dcgl) || dcgl <= 0)   { setScanError("Enter a positive DCGL_W for the survey adequacy check."); return; }

    const Af     = Araw / 100;          // area factor (normalizes to 100 cm² standard)
    const Nb     = Rb * t;              // background counts
    const Ld     = 2.71 + 4.65 * Math.sqrt(Nb);
    const Lc     = 2.33 * Math.sqrt(Nb);
    const MDC_dpm100 = Ld / (E * t * Af);
    const Lc_dpm100  = Lc / (E * t * Af);
    const ratio  = MDC_dpm100 / (dcgl / 2);
    const surveyAdequate = MDC_dpm100 <= dcgl / 2;

    setScanResult({ Nb, Ld, Lc, MDC_dpm100, Lc_dpm100, Af, dcglW: dcgl, surveyAdequate, ratio });

    bridgeScanMdc.save({
      mdc_dpm100: MDC_dpm100,
      lc_dpm100: Lc_dpm100,
      dcglW: dcgl,
      surveyAdequate,
      probeLabel: PROBE_PRESETS[scanPreset].label,
      ratio,
    });
  }

  const tabCls = (t: "lab" | "scan") =>
    `flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold transition-all border ${
      activeTab === t
        ? "bg-primary/10 border-primary/30 text-primary"
        : "bg-card border-border text-muted-foreground hover:text-foreground hover:border-primary/20"
    }`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        "name": "Radiation Detector MDA & Scan MDC Calculator",
        "applicationCategory": "UtilitiesApplication",
        "operatingSystem": "Any",
        "url": canonical,
        "description": "Calculate MDA (Minimum Detectable Activity) for lab detectors and Scan MDC for MARSSIM field surveys using Currie/ANSI N13.30 method. Survey adequacy check per NUREG-1575 §6.6.",
        "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
      },
    ],
  };

  return (
    <>
      <SiteMeta
        title="MDA & Scan MDC Calculator — MARSSIM Survey Adequacy | Kojie"
        description="Calculate Minimum Detectable Activity (MDA) for lab detectors and scan MDC for MARSSIM field surveys. Survey adequacy check (MDC ≤ DCGL_W/2) per NUREG-1575 §6.3.3. Part of the commercially licensed calculator bundle."
        keywords="MDA calculator, scan MDC calculator, MARSSIM survey adequacy, NUREG-1575 MDC, minimum detectable concentration, radiation detector sensitivity, Currie MDA, ANSI N13.30"
        canonical={canonical}
        jsonLd={jsonLd}
      />

      <NuclearAIPanel
        calculator="mda-calculator"
        inputs={{ activeTab, background_cpm: background, countTime_min: countTime, efficiency_pct: efficiency }}
        outputs={labResult ? { MDA_dpm: labResult.MDA_dpm, MDA_Bq: labResult.MDA_Bq } : {}}
      />

      <div className="max-w-2xl mx-auto px-4 py-10 space-y-6">

        {/* Header */}
        <div>
          <p className="text-xs font-mono text-primary uppercase tracking-widest mb-2 flex items-center gap-1.5">
            <Activity className="w-3 h-3" /> Precision Tool · Free Access · Pro: Print &amp; Export
          </p>
          <h1 className="text-4xl md:text-5xl font-display font-bold text-foreground leading-tight">
            MDA &amp; Scan MDC<br />
            <span className="text-primary">Detection Limit Calculators</span>
          </h1>
          <p className="mt-3 text-muted-foreground text-sm leading-relaxed">
            <strong className="text-foreground">Lab MDA</strong> — Currie (1968) / ANSI N13.30 / MARLAP for counting systems.{" "}
            <strong className="text-foreground">Scan MDC</strong> — MARSSIM NUREG-1575 §6.3.3 for field survey instruments, with survey adequacy check (MDC ≤ DCGL_W / 2).
          </p>
        </div>

        <RegGuideCallout
          blogSlug="minimum-detectable-concentration-nuclear"
          title="MDA & Scan MDC in Nuclear D&D: NUREG-1757 Scan Sensitivity and the DCGL_W / 2 Criterion"
          citation="NUREG-1757 Vol. 2 / NUREG-1575 §6.6"
        />

        {/* Tab selector */}
        <div className="flex gap-2 flex-wrap">
          <button className={tabCls("lab")} onClick={() => setActiveTab("lab")}>
            <FlaskConical className="w-4 h-4" />
            Lab MDA
          </button>
          <button className={tabCls("scan")} onClick={() => setActiveTab("scan")}>
            <ScanLine className="w-4 h-4" />
            Scan MDC
          </button>
        </div>

        {dcglBridge && (
          <CrossCalcBanner
            tool="DCGL Calculator"
            detail={`${dcglBridge.isotope} DCGL_W = ${dcglBridge.dcglW.toLocaleString()} ${dcglBridge.unit} — scan MDC pre-filled`}
            storageKey="mda_dcgl_banner"
            onLoad={() => {}}
          />
        )}

        {/* ── LAB MDA TAB ─────────────────────────────────────────────────── */}
        {activeTab === "lab" && (
          <>
            <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Background Count Rate (cpm)</Label>
                  <Input type="number" min="0" step="any" placeholder="e.g. 40"
                    value={background} onChange={e => setBackground(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Gross count rate with no sample present.</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Count Time (minutes)</Label>
                  <Input type="number" min="0" step="any" placeholder="e.g. 1"
                    value={countTime} onChange={e => setCountTime(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Sample counting time in minutes.</p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Detector Efficiency (%)</Label>
                  <Input type="number" min="0.1" max="100" step="any" placeholder="e.g. 25"
                    value={efficiency} onChange={e => setEfficiency(e.target.value)} />
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Radiation Yield (fraction)</Label>
                  <Input type="number" min="0.001" max="1" step="0.001" placeholder="1.0"
                    value={yield_} onChange={e => setYield_(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Emissions per disintegration.</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Background Blanks (n)</Label>
                  <Input type="number" min="1" step="1" placeholder="1"
                    value={blanks} onChange={e => setBlanks(e.target.value)} />
                </div>
              </div>
              {labError && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />{labError}
                </div>
              )}
              <Button onClick={calcLab} className="w-full font-semibold">Calculate Lab MDA →</Button>
            </div>

            {labResult && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-primary/30 bg-primary/10 px-6 py-5">
                  <p className="text-xs font-mono text-primary uppercase tracking-widest mb-3">Minimum Detectable Activity (MDA)</p>
                  <div className="flex flex-wrap gap-6">
                    <Stat label="MDA (dpm)"  value={labResult.MDA_dpm.toFixed(1)} />
                    <Stat label="MDA (Bq)"   value={labResult.MDA_Bq.toFixed(3)} />
                    <Stat label="MDA (pCi)"  value={labResult.MDA_pCi.toFixed(3)} />
                  </div>
                </div>
                <div className="rounded-2xl border border-orange-400/30 bg-orange-400/10 px-6 py-4">
                  <p className="text-xs font-mono text-orange-400 uppercase tracking-widest mb-3">Decision Threshold (Lc)</p>
                  <div className="flex flex-wrap gap-6">
                    <Stat label="Lc (dpm)"     value={labResult.decisDpm.toFixed(1)} color="text-orange-400" />
                    <Stat label="Lc (cpm net)" value={labResult.decisCpm.toFixed(2)} color="text-orange-400" />
                  </div>
                  <p className="text-xs text-muted-foreground mt-2">Any net count rate above Lc triggers a positive detection declaration (α = 5%).</p>
                </div>
                <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Currie Formula Steps</p>
                  <Row label="Background counts (Nb)"  value={`${background} cpm × ${countTime} min = ${labResult.Nb.toFixed(1)} counts`} />
                  <Row label="Decision threshold (Lc)" value={`2.33 × √(${labResult.Nb.toFixed(1)}) = ${labResult.Lc.toFixed(2)} counts`} />
                  <Row label="MDA count signal (Ld)"   value={`4.65 × √(${labResult.Nb.toFixed(1)}) + 2.71 = ${labResult.Ld.toFixed(2)} counts`} />
                  <Row label="MDA net count rate"      value={`${labResult.Ld.toFixed(2)} ÷ ${countTime} min = ${labResult.MDA_cpm.toFixed(3)} cpm`} />
                  <Row label="MDA activity"            value={`${labResult.MDA_cpm.toFixed(3)} ÷ (E=${parseFloat(efficiency)/100} × Y=${yield_}) = ${labResult.MDA_dpm.toFixed(2)} dpm`} highlight />
                </div>
                <div className="flex items-center justify-between gap-4">
                  <a href={`${BASE}dcgl-calculator`}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/20 text-secondary text-xs font-bold hover:bg-secondary/20 transition-colors whitespace-nowrap">
                    DCGL Calculator →
                  </a>
                  <PrintButton />
                </div>
                <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  Currie (1968) equal count time model. Reference: MARLAP (EPA 402-B-04-001C) Ch.20, ANSI N13.30.
                </div>
              </div>
            )}
          </>
        )}

        {/* ── SCAN MDC TAB ─────────────────────────────────────────────────── */}
        {activeTab === "scan" && (
          <>
            <div className="rounded-2xl border border-border bg-card/60 p-6 space-y-5">

              {/* Probe presets */}
              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">Survey Instrument Preset</Label>
                <select
                  value={scanPreset}
                  onChange={e => applyPreset(Number(e.target.value))}
                  className="w-full rounded-lg border border-border bg-background/60 px-3 py-2 text-sm text-foreground"
                >
                  {PROBE_PRESETS.map((p, i) => (
                    <option key={i} value={i}>{p.label}</option>
                  ))}
                </select>
                {PROBE_PRESETS[scanPreset].note && (
                  <p className="text-[13px] text-muted-foreground mt-1">{PROBE_PRESETS[scanPreset].note}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Background Count Rate (cpm)</Label>
                  <Input type="number" min="0" step="any" placeholder="e.g. 40"
                    value={scanBgCpm} onChange={e => setScanBgCpm(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Gross CPM in the reference/uncontaminated area.</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Static Count Time (minutes)</Label>
                  <Input type="number" min="0.1" step="any" placeholder="e.g. 1"
                    value={scanTimeMin} onChange={e => setScanTimeMin(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Dwell time per grid center. Class 1: ≥1 min per NUREG-1575 §5.5.</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Detector Efficiency (%)</Label>
                  <Input type="number" min="0.1" max="100" step="any" placeholder="e.g. 25"
                    value={scanEffPct} onChange={e => setScanEffPct(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Absolute efficiency for the specific geometry (source-to-detector distance).</p>
                </div>
                <div>
                  <Label className="text-xs text-muted-foreground mb-1 block">Probe Active Area (cm²)</Label>
                  <Input type="number" min="1" step="any" placeholder="e.g. 15.5"
                    value={scanProbeArea} onChange={e => setScanProbeArea(e.target.value)} />
                  <p className="text-[13px] text-muted-foreground mt-1">Active window area. Result normalised to 100 cm² standard (MARSSIM).</p>
                </div>
              </div>

              <div>
                <Label className="text-xs text-muted-foreground mb-1 block">DCGL_W (dpm/100cm²)</Label>
                <Input type="number" min="0.1" step="any" placeholder="e.g. 5000"
                  value={scanDcglW} onChange={e => setScanDcglW(e.target.value)} />
                <p className="text-[13px] text-muted-foreground mt-1">Site-specific DCGL_W. Survey is adequate if MDC ≤ DCGL_W / 2 per NUREG-1575 §6.3.3.</p>
              </div>

              {scanError && (
                <div className="rounded-xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-sm text-red-400 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />{scanError}
                </div>
              )}
              <Button onClick={calcScan} className="w-full font-semibold">Calculate Scan MDC →</Button>
            </div>

            {scanResult && (
              <div className="space-y-4">

                {/* Survey adequacy verdict */}
                <div className={`rounded-2xl border px-6 py-5 ${scanResult.surveyAdequate ? "border-primary/30 bg-primary/10" : "border-red-500/30 bg-red-500/10"}`}>
                  <div className="flex items-center gap-3 mb-3">
                    {scanResult.surveyAdequate
                      ? <CheckCircle2 className="w-8 h-8 text-primary shrink-0" />
                      : <AlertTriangle className="w-8 h-8 text-red-400 shrink-0" />}
                    <div>
                      <p className={`text-2xl font-display font-bold ${scanResult.surveyAdequate ? "text-primary" : "text-red-400"}`}>
                        {scanResult.surveyAdequate ? "SURVEY ADEQUATE" : "SURVEY NOT ADEQUATE"}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        MDC = {scanResult.MDC_dpm100.toFixed(1)} dpm/100cm² vs. DCGL_W / 2 = {(scanResult.dcglW / 2).toFixed(1)} dpm/100cm²
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {scanResult.surveyAdequate
                      ? `MDC (${scanResult.MDC_dpm100.toFixed(1)}) ≤ DCGL_W/2 (${(scanResult.dcglW/2).toFixed(1)}) — instrument configuration is adequate for MARSSIM Class 1 survey per NUREG-1575 §6.3.3.`
                      : `MDC (${scanResult.MDC_dpm100.toFixed(1)}) > DCGL_W/2 (${(scanResult.dcglW/2).toFixed(1)}) — instrument sensitivity is insufficient. Increase count time, choose a higher-efficiency probe, or use a larger-area detector.`}
                  </p>
                </div>

                {/* MDC results */}
                <div className="rounded-2xl border border-border bg-card/60 p-5 space-y-3">
                  <p className="text-xs font-mono text-muted-foreground uppercase tracking-widest">Scan MDC Results</p>
                  <div className="flex flex-wrap gap-6 mb-2">
                    <Stat label="Scan MDC (dpm/100cm²)" value={scanResult.MDC_dpm100.toFixed(1)} />
                    <Stat label="Decision Threshold Lc (dpm/100cm²)" value={scanResult.Lc_dpm100.toFixed(1)} color="text-orange-400" />
                    <Stat label="MDC / (DCGL_W/2)" value={`${(scanResult.ratio * 100).toFixed(0)}%`} color={scanResult.surveyAdequate ? "text-primary" : "text-red-400"} />
                  </div>
                  <div className="space-y-2 pt-3 border-t border-border/40">
                    <Row label="Background counts (Nb)"   value={`${scanBgCpm} cpm × ${scanTimeMin} min = ${scanResult.Nb.toFixed(2)} counts`} />
                    <Row label="Detection limit Ld"       value={`2.71 + 4.65 × √(${scanResult.Nb.toFixed(2)}) = ${scanResult.Ld.toFixed(3)} counts`} />
                    <Row label="Decision threshold Lc"    value={`2.33 × √(${scanResult.Nb.toFixed(2)}) = ${scanResult.Lc.toFixed(3)} counts`} />
                    <Row label="Area factor A_f"          value={`${scanProbeArea} cm² ÷ 100 = ${scanResult.Af.toFixed(4)}`} />
                    <Row label="MDC (dpm/100cm²)"         value={`${scanResult.Ld.toFixed(3)} ÷ (E=${parseFloat(scanEffPct)/100} × ${scanTimeMin} min × ${scanResult.Af.toFixed(4)}) = ${scanResult.MDC_dpm100.toFixed(1)}`} highlight />
                    <Row label="Survey adequacy criterion" value={`MDC ≤ DCGL_W / 2 = ${(scanResult.dcglW / 2).toFixed(1)} dpm/100cm²`} highlight={scanResult.surveyAdequate} />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <a href={`${BASE}dcgl-calculator`}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-secondary/10 border border-secondary/20 text-secondary text-xs font-bold hover:bg-secondary/20 transition-colors whitespace-nowrap">
                    DCGL Calculator →
                  </a>
                  <PrintButton />
                </div>

                <div className="rounded-xl border border-border/50 bg-muted/20 px-4 py-3 text-xs text-muted-foreground flex gap-2">
                  <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  Formula: MDC (dpm/100cm²) = (2.71 + 4.65√(R_B × t)) / (E × t × A_f) where A_f = probe area / 100 cm². Per NUREG-1757 Vol.2 §6.6 and MARSSIM NUREG-1575 Rev.1 §6.3.2. Static-frisk model — for scanning surveys, calculate dwell time from scan speed and probe width.
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}

function Stat({ label, value, color }: { label: string; value: string; color?: string }) {
  return (
    <div>
      <div className={`text-2xl font-bold ${color ?? "text-primary"}`}>{value}</div>
      <div className="text-[13px] text-muted-foreground uppercase tracking-wider">{label}</div>
    </div>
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
