import { useState, useRef, useCallback } from "react";
import SiteMeta from "@/components/SiteMeta";
import { DownloadGate } from "@/components/DownloadGate";
import { useLocation } from "wouter";
import {
  Upload, Zap, Download, ChevronDown, ChevronRight, AlertTriangle,
  CheckCircle, XCircle, HelpCircle, RotateCcw, FileText, Info,
} from "lucide-react";

const BASE_URL  = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
const API_BASE  = import.meta.env.PROD ? "" : BASE_URL.replace("/kojie-tools", "/api-server");

// ── Column roles ──────────────────────────────────────────────────────────────
const COLUMN_ROLES = [
  "sample_id", "location", "nuclide", "result", "units",
  "mdc", "flag", "date", "analyst", "ignore",
] as const;
type ColumnRole = typeof COLUMN_ROLES[number];

const ROLE_LABELS: Record<ColumnRole, string> = {
  sample_id: "Sample ID",
  location:  "Location / Room",
  nuclide:   "Radionuclide",
  result:    "Result Value",
  units:     "Units",
  mdc:       "MDA / MDC",
  flag:      "Detection Flag",
  date:      "Date",
  analyst:   "Analyst",
  ignore:    "Ignore",
};

// ── Heuristic column detection (no API required) ──────────────────────────────
const SYNONYMS: Record<ColumnRole, string[]> = {
  sample_id: ["sample_id","sample id","sample no","sample number","sampleid","sampleno",
               "smear_id","smear id","smear no","wipe id","wipe no","swipe id","swipe no",
               "lab_id","lab id","lab_sample_id","client_sample_id","specimen_id","id","no","#"],
  location:  ["location","loc","room","area","grid","grid_point","survey_point","survey point",
               "measurement_point","position","survey_unit","su","cell","wp","work_package","location_id"],
  nuclide:   ["nuclide","isotope","radionuclide","analyte","parameter","analyte_name",
               "parameter_name","constituent","element","radio_nuclide"],
  result:    ["result","activity","count","measured","value","reading","net_dpm","net dpm",
               "gross_dpm","gross dpm","net_cpm","net cpm","gross_cpm","cpm","dpm","pci",
               "bq","count_rate","sample_activity","measured_activity","analysis_result",
               "corrected_cpm","total_dpm","c14","h3","h-3","c-14","cs-137","cs137",
               "co-60","co60","sr-90","sr90","concentration","conc"],
  units:     ["units","unit","uom","unit_of_measure","units_of_measure","reporting_units","unit_cd"],
  mdc:       ["mda","mdc","lc","ld","minimum_detectable","detection_limit","dl","lower_limit",
               "ql","quantitation_limit","minimum_detectable_activity","minimum_detectable_concentration",
               "mda_dpm","mda_value","mdl","reporting_limit","rl","rdl"],
  flag:      ["flag","qual","qualifier","result_qualifier","detected","detection","d_nd",
               "detect_flag","non_detect","detection_status","qual_code","remark"],
  date:      ["date","sample_date","survey_date","analysis_date","collection_date","sampling_date",
               "lab_date","date_sampled","date_collected","sample_datetime","analysis_datetime"],
  analyst:   ["analyst","surveyor","technician","hp","operator","sampler","collected_by",
               "analyzed_by","lab_analyst","rps","sampled_by","field_tech"],
  ignore:    [],
};

function detectRole(header: string): ColumnRole {
  const h = header.toLowerCase().replace(/[\s_\-]/g, " ").trim();
  for (const [role, syns] of Object.entries(SYNONYMS) as [ColumnRole, string[]][]) {
    if (role === "ignore") continue;
    if (syns.some(s => h === s || h.includes(s))) return role;
  }
  return "ignore";
}

function autoDetectColumns(headers: string[]): Record<string, ColumnRole> {
  const map: Record<string, ColumnRole> = {};
  const used = new Set<ColumnRole>();
  for (const h of headers) {
    let role = detectRole(h);
    if (used.has(role) && role !== "ignore") role = "ignore";
    if (role !== "ignore") used.add(role);
    map[h] = role;
  }
  return map;
}

// ── Unit conversion math ──────────────────────────────────────────────────────
const UNIT_FACTORS: Record<string, { factor: number; needsInstr: boolean; needsColl: boolean }> = {
  "dpm/100cm2":  { factor: 1,       needsInstr: false, needsColl: false },
  "dpm/100 cm2": { factor: 1,       needsInstr: false, needsColl: false },
  "dpm/100cm²":  { factor: 1,       needsInstr: false, needsColl: false },
  "dpm/cm2":     { factor: 100,     needsInstr: false, needsColl: false },
  "dpm/cm²":     { factor: 100,     needsInstr: false, needsColl: false },
  "bq/100cm2":   { factor: 60,      needsInstr: false, needsColl: false },
  "bq/100cm²":   { factor: 60,      needsInstr: false, needsColl: false },
  "bq/cm2":      { factor: 6000,    needsInstr: false, needsColl: false },
  "bq/cm²":      { factor: 6000,    needsInstr: false, needsColl: false },
  "pci/100cm2":  { factor: 2.22,    needsInstr: false, needsColl: false },
  "pci/100cm²":  { factor: 2.22,    needsInstr: false, needsColl: false },
  "pci/cm2":     { factor: 222,     needsInstr: false, needsColl: false },
  "pci/cm²":     { factor: 222,     needsInstr: false, needsColl: false },
  "nci/100cm2":  { factor: 2220,    needsInstr: false, needsColl: false },
  "uci/100cm2":  { factor: 2.22e6,  needsInstr: false, needsColl: false },
  "dpm":         { factor: 1,       needsInstr: false, needsColl: true  },
  "pci":         { factor: 2.22,    needsInstr: false, needsColl: true  },
  "bq":          { factor: 60,      needsInstr: false, needsColl: true  },
  "nci":         { factor: 2220,    needsInstr: false, needsColl: true  },
  "cpm":         { factor: 1,       needsInstr: true,  needsColl: false },
};

function normKey(u: string) {
  return u.toLowerCase().trim()
    .replace(/\s+/g, "")
    .replace(/²/g, "2")
    .replace(/μ|µ/g, "u")
    .replace(/·/g, "");
}

function convertUnit(
  val: number, unitRaw: string,
  instrEff: number, collEff: number, swabArea: number,
): { dpm: number | null; flag: "ok" | "warn" | "error"; note: string } {
  const key = normKey(unitRaw);
  const conv = UNIT_FACTORS[key];
  if (!conv) {
    const isDose = ["mr/hr","mrem/hr","usv/hr","ur/hr","msv/hr","sv/hr","r/hr"].some(d => key.includes(d));
    return { dpm: null, flag: "warn", note: isDose ? `Dose-rate (${unitRaw}) — different quantity, cannot convert to dpm/100cm²` : `Unknown unit: "${unitRaw}"` };
  }
  let result = val * conv.factor;
  if (conv.needsInstr) {
    if (instrEff <= 0) return { dpm: null, flag: "error", note: "Instrument efficiency required for CPM conversion" };
    result = result / instrEff;
  }
  if (conv.needsColl) {
    if (collEff <= 0) return { dpm: null, flag: "error", note: "Collection efficiency required" };
    result = result / (collEff * (swabArea / 100));
  }
  return { dpm: Math.round(result * 100) / 100, flag: "ok", note: "" };
}

// ── CSV parser ────────────────────────────────────────────────────────────────
function parseCSV(raw: string): { headers: string[]; rows: string[][] } {
  const lines = raw.trim().split(/\r?\n/).filter(l => l.trim());
  if (lines.length < 2) return { headers: [], rows: [] };
  const first = lines[0]!;
  const tabCount   = (first.match(/\t/g) ?? []).length;
  const commaCount = (first.match(/,/g)  ?? []).length;
  const semiCount  = (first.match(/;/g)  ?? []).length;
  const delim = tabCount >= commaCount && tabCount >= semiCount ? "\t"
    : commaCount >= semiCount ? "," : ";";
  const split = (line: string) =>
    line.split(delim).map(c => c.trim().replace(/^["']|["']$/g, ""));
  return { headers: split(lines[0]!), rows: lines.slice(1).map(split) };
}

// ── DCGL presets ──────────────────────────────────────────────────────────────
const DCGL_PRESETS: Record<string, Record<string, number>> = {
  "KUMC Smith-East (C-14 / H-3)": { "C-14": 5000, "H-3": 15000 },
  "10 CFR 20 Unrestricted Release (generic)": { "Cs-137": 5000, "Co-60": 3000, "Sr-90": 1000 },
  "Custom": {},
};

// ── Example dataset ───────────────────────────────────────────────────────────
const EXAMPLE_CSV = `Sample ID,Room,Nuclide,Result (pCi),MDA (pCi),Flag,Date,Analyst
SM-001,Rm 201,C-14,45.2,2.1,D,2026-03-10,J. Collins
SM-002,Rm 201,C-14,12.8,2.1,D,2026-03-10,J. Collins
SM-003,Rm 202,C-14,3310.5,2.1,D,2026-03-10,J. Collins
SM-004,Rm 202,C-14,1.4,2.1,ND,2026-03-10,J. Collins
SM-005,Rm 203,H-3,88.7,15.0,D,2026-03-11,J. Collins
SM-006,Rm 203,H-3,22.3,15.0,D,2026-03-11,J. Collins
SM-007,Rm 204,H-3,6750.0,15.0,D,2026-03-11,J. Collins
SM-008,Rm 204,C-14,95.4,2.1,D,2026-03-11,J. Collins`;

// ── Types ─────────────────────────────────────────────────────────────────────
interface NormalizedRow {
  idx: number;
  sample_id: string;
  location: string;
  nuclide: string;
  date: string;
  raw_result: string;
  raw_units: string;
  flag: string;
  dpm_100cm2: number | null;
  mdc_dpm: number | null;
  convFlag: "ok" | "warn" | "error";
  note: string;
  dcgl_w: number | null;
  dcgl_fraction: number | null;
  dcgl_status: "pass" | "fail" | "unknown";
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function NuclearDataNormalizer() {
  const [, setLoc] = useLocation();
  const fileRef = useRef<HTMLInputElement>(null);

  // Input
  const [csv, setCsv]             = useState("");
  const [parsed, setParsed]       = useState<{ headers: string[]; rows: string[][] } | null>(null);

  // Config
  const [sampleType, setSampleType] = useState<"smear" | "direct" | "liquid" | "gamma" | "air">("smear");
  const [instrEff, setInstrEff]     = useState(4);    // percent
  const [collEff, setCollEff]       = useState(10);   // percent
  const [swabArea, setSwabArea]     = useState(100);  // cm²
  const [showConfig, setShowConfig] = useState(false);

  // Column mapping
  const [colMap, setColMap] = useState<Record<string, ColumnRole>>({});
  const [fixedUnits, setFixedUnits] = useState("dpm");

  // DCGLs
  const [dcglPreset, setDcglPreset] = useState("KUMC Smith-East (C-14 / H-3)");
  const [dcgls, setDcgls]           = useState<Record<string, number>>(DCGL_PRESETS["KUMC Smith-East (C-14 / H-3)"]!);

  // Results
  const [results, setResults]     = useState<NormalizedRow[] | null>(null);
  const [loading, setLoading]     = useState(false);
  const [aiUsed, setAiUsed]       = useState(false);
  const [showColMap, setShowColMap] = useState(false);

  // ── Parse / load ────────────────────────────────────────────────────────────
  const loadData = useCallback((raw: string) => {
    setCsv(raw);
    const p = parseCSV(raw);
    if (p.headers.length === 0) return;
    setParsed(p);
    setColMap(autoDetectColumns(p.headers));
    setResults(null);
    setAiUsed(false);
    setShowColMap(true);
  }, []);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => loadData(ev.target?.result as string);
    reader.readAsText(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => loadData(ev.target?.result as string);
    reader.readAsText(file);
  };

  // ── AI column detection ──────────────────────────────────────────────────────
  const runAI = async () => {
    if (!parsed || parsed.headers.length === 0) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/data/normalize`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv, use_ai: true, instrument_efficiency: instrEff / 100,
          collection_efficiency: collEff / 100, swab_area_cm2: swabArea }),
      });
      if (res.ok) {
        const data = await res.json();
        const detected = data.columns_detected as Record<string, string>;
        const newMap: Record<string, ColumnRole> = { ...colMap };
        for (const [col, role] of Object.entries(detected)) {
          if (COLUMN_ROLES.includes(role as ColumnRole)) newMap[col] = role as ColumnRole;
        }
        setColMap(newMap);
        setAiUsed(true);
      }
    } catch { /* fall back to heuristic */ }
    setLoading(false);
  };

  // ── Normalize ────────────────────────────────────────────────────────────────
  const normalize = () => {
    if (!parsed) return;
    const { headers, rows } = parsed;
    const idxOf = (role: ColumnRole) => {
      const col = Object.entries(colMap).find(([, r]) => r === role)?.[0];
      return col ? headers.indexOf(col) : -1;
    };

    const iSampleId = idxOf("sample_id");
    const iLocation = idxOf("location");
    const iNuclide  = idxOf("nuclide");
    const iResult   = idxOf("result");
    const iUnits    = idxOf("units");
    const iMdc      = idxOf("mdc");
    const iFlag     = idxOf("flag");
    const iDate     = idxOf("date");

    const hasUnitsCol = iUnits >= 0;
    const ie = instrEff / 100;
    const ce = collEff  / 100;

    const out: NormalizedRow[] = rows.map((row, idx) => {
      const get = (i: number) => (i >= 0 ? row[i]?.trim() ?? "" : "");
      const rawResult = get(iResult);
      const rawUnits  = hasUnitsCol ? get(iUnits) : fixedUnits;
      const nuclide   = get(iNuclide);
      const flagVal   = get(iFlag);

      const numResult = parseFloat(rawResult.replace(/^[<>]=?\s*/,"").replace(/,/g,""));
      let dpm_100cm2: number | null = null;
      let mdc_dpm: number | null = null;
      let convFlag: "ok"|"warn"|"error" = "ok";
      let note = "";

      if (!isNaN(numResult)) {
        const c = convertUnit(numResult, rawUnits, ie, ce, swabArea);
        dpm_100cm2 = c.dpm;
        convFlag   = c.flag;
        note       = c.note;
      }

      const rawMdc = get(iMdc);
      const numMdc = parseFloat(rawMdc.replace(/^[<>]=?\s*/,"").replace(/,/g,""));
      if (!isNaN(numMdc)) {
        const c = convertUnit(numMdc, rawUnits, ie, ce, swabArea);
        mdc_dpm = c.dpm;
      }

      const dcglW = nuclide ? (dcgls[nuclide] ?? null) : null;
      let dcgl_fraction: number | null = null;
      let dcgl_status: "pass"|"fail"|"unknown" = "unknown";
      if (dpm_100cm2 !== null && dcglW !== null) {
        dcgl_fraction = Math.round((dpm_100cm2 / dcglW) * 10000) / 10000;
        dcgl_status = dcgl_fraction <= 1 ? "pass" : "fail";
      }

      return {
        idx: idx + 2,
        sample_id:    get(iSampleId)  || `Row-${idx+2}`,
        location:     get(iLocation),
        nuclide,
        date:         get(iDate),
        raw_result:   rawResult,
        raw_units:    rawUnits,
        flag:         flagVal,
        dpm_100cm2,
        mdc_dpm,
        convFlag,
        note,
        dcgl_w:       dcglW,
        dcgl_fraction,
        dcgl_status,
      };
    });

    setResults(out);
  };

  // ── Download CSV ──────────────────────────────────────────────────────────────
  const downloadCSV = () => {
    if (!results) return;
    const cols = ["sample_id","location","nuclide","date","raw_result","raw_units",
                   "dpm_100cm2","mdc_dpm","dcgl_w","dcgl_fraction","dcgl_status","note"];
    const lines = [
      cols.join(","),
      ...results.map(r => cols.map(c => {
        const v = String((r as any)[c] ?? "");
        return v.includes(",") ? `"${v}"` : v;
      }).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href = url; a.download = "normalized_survey_data.csv"; a.click();
    URL.revokeObjectURL(url);
  };

  // ── Summary stats ─────────────────────────────────────────────────────────────
  const summary = results ? (() => {
    const converted   = results.filter(r => r.dpm_100cm2 !== null).length;
    const withDcgl    = results.filter(r => r.dcgl_fraction !== null);
    const passes      = withDcgl.filter(r => r.dcgl_status === "pass").length;
    const fails       = withDcgl.filter(r => r.dcgl_status === "fail").length;
    const maxFrac     = withDcgl.length ? Math.max(...withDcgl.map(r => r.dcgl_fraction!)) : null;
    const clearStatus = withDcgl.length === 0 ? "no_dcgl"
      : fails > 0 ? "fail" : "pass";
    return { converted, withDcgl: withDcgl.length, passes, fails, maxFrac, clearStatus };
  })() : null;

  // ── Render ────────────────────────────────────────────────────────────────────
  return (
    <>
      <SiteMeta
        title="Nuclear Survey Data Normalizer — Any Format to dpm/100cm² | Kojie"
        description="Licensed AI-powered nuclear survey data normalizer. Convert any lab CSV (LSC, gamma spec, GM tube) to MARSSIM-ready dpm/100cm². Handles dpm, pCi, Bq, CPM with automatic unit conversion and DCGL comparison."
        keywords="nuclear data normalizer, nuclear unit conversion, dpm 100cm2, LSC data, MARSSIM data format, smear survey data, nuclear lab CSV, radiation survey normalization"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "SoftwareApplication",
            "name": "Kojie Nuclear Survey Data Normalizer",
            "applicationCategory": "BusinessApplication",
            "applicationSubCategory": "Nuclear Engineering / Data Management",
            "operatingSystem": "Web",
            "offers": { "@type": "Offer", "price": "0", "priceCurrency": "USD" },
            "description": "AI-powered nuclear survey data normalizer that converts any lab CSV format (LSC, gamma spectrometer, GM tube) to MARSSIM-ready dpm/100cm². Handles dpm, pCi, Bq, CPM with automatic unit conversion and DCGL_W comparison.",
            "url": "https://kojie.works/kojie-tools/data-normalizer",
            "publisher": { "@type": "Organization", "name": "Guardian Posse, LLC" }
          },
          {
            "@context": "https://schema.org",
            "@type": "BreadcrumbList",
            "itemListElement": [
              { "@type": "ListItem", "position": 1, "name": "Kojie Tools", "item": "https://kojie.works/kojie-tools/" },
              { "@type": "ListItem", "position": 2, "name": "Data Normalizer", "item": "https://kojie.works/kojie-tools/data-normalizer" }
            ]
          },
          {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
              {
                "@type": "Question",
                "name": "What units does the nuclear data normalizer accept?",
                "acceptedAnswer": { "@type": "Answer", "text": "The normalizer accepts any common nuclear measurement unit: dpm, dpm/100cm², pCi, pCi/g, Bq, Bq/m², CPM, and CPS. It also processes raw LSC data (counts per minute with background subtraction) and performs conversion to dpm/100cm² using the instrument efficiency value provided." }
              },
              {
                "@type": "Question",
                "name": "How does the AI handle non-standard CSV column formats from different laboratory instruments?",
                "acceptedAnswer": { "@type": "Answer", "text": "The normalizer uses pattern recognition to identify column headers, units, and data formats from any CSV layout regardless of the originating instrument (LSC counter, gamma spectrometer, or GM tube). It applies instrument-specific unit conversion factors and produces standardized MARSSIM-ready output in dpm/100cm² with automatic DCGL_W comparison flags." }
              }
            ]
          }
        ]}
      />

      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10 space-y-8">

        {/* Header */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-xs font-mono text-primary uppercase tracking-widest">
            <Zap className="w-3.5 h-3.5" />
            Licensed Bundle #13
          </div>
          <h1 className="text-3xl sm:text-4xl font-display font-bold text-foreground">
            Nuclear Survey Data Normalizer
          </h1>
          <p className="text-muted-foreground max-w-2xl leading-relaxed">
            Paste any lab CSV — LSC smear results, gamma spec output, GM tube field readings — and
            normalize everything to <strong className="text-foreground">dpm/100cm²</strong> for
            MARSSIM DCGL comparison. Handles every common nuclear unit automatically.
          </p>
        </div>

        {/* Unit conversion reference banner */}
        <div className="p-4 rounded-2xl bg-primary/5 border border-primary/20 text-sm space-y-2">
          <p className="font-bold text-foreground text-xs font-mono uppercase tracking-wider">Quick Reference — Conversion Factors to dpm/100cm²</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-xs text-muted-foreground">
            {[
              ["1 Bq/100cm²","= 60 dpm/100cm²"],
              ["1 pCi/100cm²","= 2.22 dpm/100cm²"],
              ["1 pCi/cm²","= 222 dpm/100cm²"],
              ["CPM","÷ instr. eff. = dpm"],
              ["Smear dpm (total)","÷ coll. eff. = dpm/100cm²"],
              ["Bq/cm²","= 6,000 dpm/100cm²"],
              ["μCi/100cm²","= 2,220,000 dpm/100cm²"],
              ["NUREG-1507 coll. eff.","= 10% default"],
            ].map(([k, v]) => (
              <div key={k} className="flex flex-col">
                <span className="text-foreground/70">{k}</span>
                <span className="text-primary">{v}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Step 1: Input */}
        <div className="space-y-4">
          <h2 className="text-base font-bold text-foreground flex items-center gap-2">
            <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-mono font-bold">1</span>
            Paste or Upload Data
          </h2>

          <div
            onDrop={handleDrop}
            onDragOver={e => e.preventDefault()}
            className="relative"
          >
            <textarea
              value={csv}
              onChange={e => loadData(e.target.value)}
              placeholder={`Paste CSV or TSV data here — any column order, any units.\n\nExample:\nSample ID,Room,Nuclide,Result (pCi),MDA,Date\nSM-001,Rm 201,C-14,45.2,2.1,2026-03-10\n...\n\nOr drag-and-drop a .csv / .txt file.`}
              className="w-full h-44 font-mono text-xs bg-card border border-border rounded-2xl p-4 resize-none text-foreground placeholder:text-muted-foreground/40 focus:border-primary focus:outline-none transition-colors"
            />
            <div className="absolute top-3 right-3 flex gap-2">
              <button
                onClick={() => loadData(EXAMPLE_CSV)}
                className="px-2.5 py-1 text-[13px] font-mono rounded-lg bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground transition-colors"
              >
                Load example
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="px-2.5 py-1 text-[13px] font-mono rounded-lg bg-primary/10 text-primary hover:bg-primary/20 transition-colors flex items-center gap-1"
              >
                <Upload className="w-3 h-3" /> Upload
              </button>
            </div>
          </div>
          <input ref={fileRef} type="file" accept=".csv,.tsv,.txt" className="hidden" onChange={handleFile} />

          {parsed && (
            <p className="text-xs text-muted-foreground font-mono">
              ✓ Parsed {parsed.rows.length} rows × {parsed.headers.length} columns
            </p>
          )}
        </div>

        {/* Step 2: Config */}
        {parsed && (
          <div className="space-y-4">
            <button
              onClick={() => setShowConfig(c => !c)}
              className="text-base font-bold text-foreground flex items-center gap-2 w-full"
            >
              <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-mono font-bold">2</span>
              Survey Parameters
              {showConfig ? <ChevronDown className="w-4 h-4 ml-auto text-muted-foreground" /> : <ChevronRight className="w-4 h-4 ml-auto text-muted-foreground" />}
            </button>

            {showConfig && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 p-5 bg-card border border-border rounded-2xl">
                <div className="space-y-1.5">
                  <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Sample Type</label>
                  <select
                    value={sampleType}
                    onChange={e => setSampleType(e.target.value as any)}
                    className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                  >
                    <option value="smear">Smear / Wipe Survey (LSC)</option>
                    <option value="direct">Direct Radiation Survey (GM / GPC)</option>
                    <option value="liquid">Liquid Sample (LSC)</option>
                    <option value="gamma">Gamma Spectrometry</option>
                    <option value="air">Air Sample</option>
                  </select>
                </div>

                {!parsed?.headers.some(h => detectRole(h) === "units") && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                      Result Units <span className="text-primary">(no units column detected)</span>
                    </label>
                    <select
                      value={fixedUnits}
                      onChange={e => setFixedUnits(e.target.value)}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm text-foreground focus:border-primary focus:outline-none"
                    >
                      <option value="dpm">dpm (total from smear)</option>
                      <option value="dpm/100cm2">dpm/100cm²</option>
                      <option value="pCi">pCi (total from smear)</option>
                      <option value="pCi/100cm2">pCi/100cm²</option>
                      <option value="Bq">Bq (total from smear)</option>
                      <option value="Bq/100cm2">Bq/100cm²</option>
                      <option value="CPM">CPM</option>
                    </select>
                  </div>
                )}

                {(sampleType === "smear" || fixedUnits === "dpm" || fixedUnits === "pCi" || fixedUnits === "Bq") && (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                        Smear Collection Efficiency (%)
                        <span className="ml-1 text-muted-foreground/50">NUREG-1507 default: 10%</span>
                      </label>
                      <input
                        type="number" min={1} max={100} step={0.5}
                        value={collEff}
                        onChange={e => setCollEff(+e.target.value)}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Swab Area (cm²)</label>
                      <input
                        type="number" min={10} max={500} step={10}
                        value={swabArea}
                        onChange={e => setSwabArea(+e.target.value)}
                        className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
                      />
                    </div>
                  </>
                )}

                {(sampleType === "direct" || fixedUnits === "CPM" || fixedUnits === "cpm") && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-mono text-muted-foreground uppercase tracking-wider">
                      Instrument Detection Efficiency (%)
                      <span className="ml-1 text-muted-foreground/50">GM C-14 ≈4%, NaI ≈25%</span>
                    </label>
                    <input
                      type="number" min={0.1} max={100} step={0.1}
                      value={instrEff}
                      onChange={e => setInstrEff(+e.target.value)}
                      className="w-full bg-background border border-border rounded-lg px-3 py-2 text-sm font-mono text-foreground focus:border-primary focus:outline-none"
                    />
                  </div>
                )}
              </div>
            )}
            {!showConfig && (
              <button onClick={() => setShowConfig(true)} className="text-xs text-muted-foreground hover:text-primary transition-colors font-mono">
                ↓ Adjust collection efficiency, instrument efficiency, swab area
              </button>
            )}
          </div>
        )}

        {/* Step 3: Column Mapping */}
        {parsed && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <button
                onClick={() => setShowColMap(c => !c)}
                className="text-base font-bold text-foreground flex items-center gap-2"
              >
                <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-mono font-bold">3</span>
                Column Mapping
                {showColMap ? <ChevronDown className="w-4 h-4 ml-2 text-muted-foreground" /> : <ChevronRight className="w-4 h-4 ml-2 text-muted-foreground" />}
              </button>
              <button
                onClick={runAI}
                disabled={loading}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary/10 text-primary text-xs font-bold hover:bg-primary/20 transition-colors disabled:opacity-50"
              >
                {loading ? <span className="w-3 h-3 border border-primary border-t-transparent rounded-full animate-spin" /> : <Zap className="w-3 h-3" />}
                {loading ? "Detecting…" : aiUsed ? "Re-run AI" : "AI Detect"}
              </button>
            </div>

            {showColMap && (
              <div className="p-4 bg-card border border-border rounded-2xl space-y-2">
                <p className="text-xs text-muted-foreground font-mono mb-3">
                  Auto-detected from column headers. Override any assignment below.
                  {aiUsed && <span className="text-primary ml-2">✓ AI-enhanced</span>}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {parsed.headers.map(h => (
                    <div key={h} className="flex items-center gap-2">
                      <span className="font-mono text-xs text-foreground bg-muted/40 px-2 py-1 rounded truncate flex-1 min-w-0">{h}</span>
                      <select
                        value={colMap[h] ?? "ignore"}
                        onChange={e => setColMap(m => ({ ...m, [h]: e.target.value as ColumnRole }))}
                        className="bg-background border border-border rounded-lg px-2 py-1 text-xs text-foreground focus:border-primary focus:outline-none w-36 shrink-0"
                      >
                        {COLUMN_ROLES.map(r => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Step 4: DCGLs */}
        {parsed && (
          <div className="space-y-3">
            <h2 className="text-base font-bold text-foreground flex items-center gap-2">
              <span className="w-6 h-6 rounded-full bg-primary text-primary-foreground text-xs flex items-center justify-center font-mono font-bold">4</span>
              DCGL_W Values <span className="text-xs text-muted-foreground font-normal">(optional — needed for clearance comparison)</span>
            </h2>
            <div className="p-4 bg-card border border-border rounded-2xl space-y-3">
              <div className="flex items-center gap-2 flex-wrap">
                {Object.keys(DCGL_PRESETS).map(p => (
                  <button
                    key={p}
                    onClick={() => { setDcglPreset(p); setDcgls({ ...DCGL_PRESETS[p]! }); }}
                    className={`px-3 py-1.5 text-xs rounded-lg border transition-colors ${
                      dcglPreset === p ? "bg-primary/15 border-primary/40 text-primary" : "border-border text-muted-foreground hover:border-primary/30"
                    }`}
                  >
                    {p}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap gap-3">
                {Object.entries(dcgls).map(([nuc, val]) => (
                  <div key={nuc} className="flex items-center gap-1.5 font-mono text-xs">
                    <span className="text-foreground">{nuc}:</span>
                    <input
                      type="number" min={1}
                      value={val}
                      onChange={e => setDcgls(d => ({ ...d, [nuc]: +e.target.value }))}
                      className="w-24 bg-background border border-border rounded px-2 py-1 text-foreground focus:border-primary focus:outline-none"
                    />
                    <span className="text-muted-foreground">dpm/100cm²</span>
                  </div>
                ))}
                <button
                  onClick={() => {
                    const nuc = prompt("Nuclide name (e.g. Cs-137):");
                    if (nuc) setDcgls(d => ({ ...d, [nuc]: 5000 }));
                  }}
                  className="px-2 py-1 text-xs text-primary border border-primary/30 rounded hover:bg-primary/10 transition-colors"
                >+ Add nuclide</button>
              </div>
            </div>
          </div>
        )}

        {/* Normalize button */}
        {parsed && (
          <button
            onClick={normalize}
            className="w-full py-3.5 rounded-2xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity flex items-center justify-center gap-2"
          >
            <Zap className="w-4 h-4" />
            Normalize to dpm/100cm² — Compare to DCGL_W
          </button>
        )}

        {/* Results */}
        {results && summary && (
          <div className="space-y-6 animate-in fade-in duration-400">

            {/* Summary cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-card border border-border rounded-2xl p-4 space-y-1">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Rows Converted</p>
                <p className="text-2xl font-mono font-bold text-foreground">{summary.converted}/{results.length}</p>
              </div>
              <div className="bg-card border border-border rounded-2xl p-4 space-y-1">
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">vs DCGL</p>
                <p className="text-2xl font-mono font-bold text-foreground">{summary.withDcgl}</p>
              </div>
              <div className={`rounded-2xl p-4 space-y-1 ${summary.fails > 0 ? "bg-red-500/10 border border-red-500/30" : "bg-card border border-border"}`}>
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">DCGL Exceedances</p>
                <p className={`text-2xl font-mono font-bold ${summary.fails > 0 ? "text-red-400" : "text-foreground"}`}>{summary.fails}</p>
              </div>
              <div className={`rounded-2xl p-4 space-y-1 ${
                summary.clearStatus === "pass" ? "bg-green-500/10 border border-green-500/30"
                : summary.clearStatus === "fail" ? "bg-red-500/10 border border-red-500/30"
                : "bg-card border border-border"
              }`}>
                <p className="text-xs font-mono text-muted-foreground uppercase tracking-wider">Max DCGL Fraction</p>
                <p className={`text-2xl font-mono font-bold ${
                  summary.clearStatus === "pass" ? "text-green-400"
                  : summary.clearStatus === "fail" ? "text-red-400"
                  : "text-foreground"
                }`}>
                  {summary.maxFrac !== null ? `${(summary.maxFrac * 100).toFixed(1)}%` : "—"}
                </p>
              </div>
            </div>

            {/* Table */}
            <div className="rounded-2xl border border-border overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 bg-card border-b border-border">
                <h3 className="font-bold text-sm text-foreground">Normalized Results</h3>
                <DownloadGate
                  onProceed={downloadCSV}
                  label="Download CSV"
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-lg bg-primary text-primary-foreground hover:opacity-90 transition-opacity disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" /> Download CSV
                </DownloadGate>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-xs font-mono">
                  <thead className="bg-muted/30">
                    <tr>
                      {["Sample ID","Location","Nuclide","Raw Result","Raw Units","dpm/100cm²","MDC dpm","DCGL_W","DCGL%","Status","Notes"].map(h => (
                        <th key={h} className="px-3 py-2.5 text-left text-muted-foreground font-normal uppercase tracking-wider whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {results.map((r, i) => (
                      <tr key={i} className={`border-t border-border/50 ${r.dcgl_status === "fail" ? "bg-red-500/5" : ""}`}>
                        <td className="px-3 py-2 text-foreground">{r.sample_id}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.location || "—"}</td>
                        <td className="px-3 py-2 text-primary">{r.nuclide || "—"}</td>
                        <td className="px-3 py-2 text-foreground">{r.raw_result}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.raw_units}</td>
                        <td className="px-3 py-2 font-bold text-foreground">
                          {r.dpm_100cm2 !== null ? r.dpm_100cm2.toLocaleString() : <span className="text-yellow-500">—</span>}
                        </td>
                        <td className="px-3 py-2 text-muted-foreground">{r.mdc_dpm?.toLocaleString() ?? "—"}</td>
                        <td className="px-3 py-2 text-muted-foreground">{r.dcgl_w?.toLocaleString() ?? "—"}</td>
                        <td className="px-3 py-2">
                          {r.dcgl_fraction !== null
                            ? <span className={r.dcgl_status === "fail" ? "text-red-400" : "text-green-400"}>{(r.dcgl_fraction * 100).toFixed(1)}%</span>
                            : <span className="text-muted-foreground">—</span>}
                        </td>
                        <td className="px-3 py-2">
                          {r.dcgl_status === "pass" && <span className="flex items-center gap-1 text-green-400"><CheckCircle className="w-3 h-3" />Pass</span>}
                          {r.dcgl_status === "fail" && <span className="flex items-center gap-1 text-red-400"><XCircle className="w-3 h-3" />Fail</span>}
                          {r.dcgl_status === "unknown" && <span className="flex items-center gap-1 text-muted-foreground"><HelpCircle className="w-3 h-3" />—</span>}
                        </td>
                        <td className="px-3 py-2 text-yellow-500 max-w-xs truncate" title={r.note}>{r.note || ""}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Assumptions */}
            <div className="p-4 rounded-2xl bg-card border border-border text-xs text-muted-foreground space-y-1">
              <p className="font-bold text-foreground flex items-center gap-1.5"><Info className="w-3.5 h-3.5 text-primary" />Calculation Assumptions</p>
              <p>• Collection efficiency: <strong className="text-foreground">{collEff}%</strong> (smear-to-surface correction per NUREG-1507)</p>
              <p>• Instrument detection efficiency: <strong className="text-foreground">{instrEff}%</strong> (applied to CPM values only)</p>
              <p>• Swab area: <strong className="text-foreground">{swabArea} cm²</strong> — results normalised to per 100 cm²</p>
              <p>• DCGL comparison is for screening purposes only. Final MARSSIM status survey requires site-specific DCGLs and statistical testing (WRS/Sign Test).</p>
            </div>

            {/* Reset */}
            <button
              onClick={() => { setCsv(""); setParsed(null); setResults(null); setShowColMap(false); }}
              className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors"
            >
              <RotateCcw className="w-3 h-3" /> Start over with new data
            </button>
          </div>
        )}

        {/* CTA */}
        <div className="p-6 bg-gradient-to-br from-primary/5 via-card to-card border border-border rounded-2xl text-center space-y-3">
          <p className="font-display font-bold text-foreground">Automate This Across Your Entire Project</p>
          <p className="text-sm text-muted-foreground">The Kojie platform auto-ingests lab data in any format, normalises to MARSSIM-ready tables, runs WRS and Sign Tests, and generates compliant FSS reports — for the Smith-East Lab and any other nuclear facility.</p>
          <div className="flex items-center justify-center gap-3 flex-wrap">
            <a href="https://guardian-qs.replit.app" className="px-5 py-2.5 rounded-xl bg-primary text-primary-foreground font-bold text-sm hover:opacity-90 transition-opacity">
              Access Kojie Platform →
            </a>
            <button onClick={() => setLoc("/blog/nuclear-survey-data-normalization-unit-conversion")} className="px-5 py-2.5 rounded-xl border border-border text-sm text-muted-foreground hover:text-foreground hover:border-primary/40 transition-all">
              Read: Why Lab Data is Always a Mess →
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
