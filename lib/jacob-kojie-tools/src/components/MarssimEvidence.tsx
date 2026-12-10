import { useEffect, useState, type ChangeEvent } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, FileCheck2, MapPin, Table2, Upload } from "lucide-react";
import {
  buildSignEvidence,
  buildWrsEvidence,
  createEvidenceDataset,
  evidenceQualityChecks,
  formatEvidenceNumber,
  validateCoordinateCsv,
  type EvidenceQualityCheck,
  type CoordinateImportResult,
  type MarssimEvidenceDataset,
  type ValidatedCoordinate,
} from "@/lib/marssimEvidence";
import type { MarssimWrsResult } from "@/lib/marssimWrs";

const cardClass = "rounded-2xl marssim-card p-5 space-y-4";

function QualityStatus({ status }: { status: EvidenceQualityCheck["status"] }) {
  if (status === "pass") return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" aria-label="Pass" />;
  if (status === "fail") return <AlertTriangle className="h-3.5 w-3.5 text-red-400" aria-label="Fail" />;
  return <CircleHelp className="h-3.5 w-3.5 text-amber-400" aria-label="Review" />;
}

export function DataQualityTable({
  dataset,
  expectedUnit,
  compact = false,
}: {
  dataset: MarssimEvidenceDataset;
  expectedUnit?: string;
  compact?: boolean;
}) {
  const checks = evidenceQualityChecks(dataset, expectedUnit);
  return (
    <div className={`${cardClass} ${compact ? "p-4" : ""}`} data-testid="marssim-data-quality">
      <div className="flex items-start gap-2">
        <Table2 className="h-4 w-4 text-primary mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-foreground">Survey data readiness</h3>
          <p className="text-xs text-muted-foreground">Advisory checks only; apply the approved FSS/LTP procedure for disposition.</p>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border/60">
        <table className="w-full text-left text-xs">
          <thead className="bg-muted/40 text-[10px] uppercase tracking-wider text-muted-foreground">
            <tr><th className="px-3 py-2">Check</th><th className="px-3 py-2">Status</th><th className="px-3 py-2">Review note</th></tr>
          </thead>
          <tbody>
            {checks.map((check) => (
              <tr key={check.id} className="border-t border-border/50">
                <td className="px-3 py-2 text-foreground">{check.label}</td>
                <td className="px-3 py-2"><span className="inline-flex items-center gap-1.5"><QualityStatus status={check.status} /><span className="sr-only">{check.status}</span></span></td>
                <td className="px-3 py-2 text-muted-foreground">{check.detail}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-start gap-2 text-[11px] text-muted-foreground">
        <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-amber-400" />
        <span>No map is shown unless actual coordinate columns are imported. A list of measurements does not imply spatial coverage.</span>
      </div>
    </div>
  );
}

function CoordinateCoveragePreview({ rows }: { rows: ValidatedCoordinate[] }) {
  const xValues = rows.map((row) => row.x);
  const yValues = rows.map((row) => row.y);
  const minX = Math.min(...xValues);
  const maxX = Math.max(...xValues);
  const minY = Math.min(...yValues);
  const maxY = Math.max(...yValues);
  const spanX = maxX - minX || 1;
  const spanY = maxY - minY || 1;
  const coordinateSystem = rows[0]?.coordinateSystem;

  return (
    <div className="rounded-xl border border-emerald-400/30 bg-emerald-400/[0.04] p-4 space-y-3" data-testid="marssim-spatial-coverage">
      <div className="flex items-start gap-2">
        <FileCheck2 className="h-4 w-4 text-emerald-400 mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-foreground">Validated spatial coverage</h3>
          <p className="text-xs text-muted-foreground">
            {rows.length} measurement coordinates matched by sample ID · {coordinateSystem === "latitude-longitude" ? "latitude / longitude" : "planar x / y"}
          </p>
        </div>
      </div>
      <svg viewBox="0 0 640 150" className="w-full h-36 rounded-lg bg-background/40" role="img" aria-label="Validated survey measurement coordinate coverage">
        <rect x="12" y="12" width="616" height="116" fill="none" stroke="currentColor" className="text-border" strokeDasharray="3 3" />
        {rows.map((row) => {
          const cx = 20 + ((row.x - minX) / spanX) * 600;
          const cy = 120 - ((row.y - minY) / spanY) * 100;
          const survey = row.id.startsWith("S");
          return (
            <g key={row.id}>
              <circle cx={cx} cy={cy} r="5" fill={survey ? "#38bdf8" : "#34d399"} />
              <title>{`${row.id}: ${formatEvidenceNumber(row.x)}, ${formatEvidenceNumber(row.y)}`}</title>
            </g>
          );
        })}
        <text x="20" y="143" fill="currentColor" className="text-[10px]">{formatEvidenceNumber(minX)}</text>
        <text x="620" y="143" textAnchor="end" fill="currentColor" className="text-[10px]">{formatEvidenceNumber(maxX)}</text>
      </svg>
      <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-emerald-400 rounded-sm" /> reference</span>
        <span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-sky-400 rounded-sm" /> survey</span>
        <span>Coverage preview only; coordinate provenance remains part of the reviewer record.</span>
      </div>
    </div>
  );
}

export function CoordinateCoverageGate({
  expectedIds,
  result,
  onImport,
}: {
  expectedIds: string[];
  result: CoordinateImportResult;
  onImport: (result: CoordinateImportResult) => void;
}) {
  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const next = validateCoordinateCsv(await file.text(), expectedIds);
    onImport(next);
  }

  return (
    <div className={cardClass} data-testid="marssim-coordinate-gate">
      <div className="flex items-start gap-2">
        <MapPin className="h-4 w-4 text-primary mt-0.5" />
        <div>
          <h3 className="text-sm font-bold text-foreground">Spatial coverage gate</h3>
          <p className="text-xs text-muted-foreground">
            Import a validated coordinate sidecar before spatial coverage is shown. The file must match every current measurement ID.
          </p>
        </div>
      </div>
      <label className="inline-flex items-center gap-2 w-fit cursor-pointer rounded-lg border border-primary/30 bg-primary/10 px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/15">
        <Upload className="h-3.5 w-3.5" />
        Import coordinate CSV
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={handleFileChange} />
      </label>
      <p className="text-[11px] text-muted-foreground">
        Required header: <code>id,latitude,longitude</code> or <code>id,x,y</code>. Expected IDs: {expectedIds.join(", ")}.
      </p>
      {result.errors.length > 0 && (
        <div className="rounded-lg border border-amber-400/30 bg-amber-400/[0.05] p-3 text-xs text-amber-200" role="alert">
          <strong>Spatial coverage remains withheld.</strong>
          <ul className="mt-1 list-disc pl-4 space-y-0.5">{result.errors.map((error) => <li key={error}>{error}</li>)}</ul>
        </div>
      )}
      {result.valid && <CoordinateCoveragePreview rows={result.rows} />}
      {!result.valid && result.errors.length === 0 && (
        <p className="text-[11px] text-amber-300">No coordinate file imported — this review remains intentionally non-spatial.</p>
      )}
    </div>
  );
}

function DistributionPlot({
  reference,
  survey,
  label,
}: {
  reference: number[];
  survey: number[];
  label: string;
}) {
  const values = [...reference, ...survey].filter(Number.isFinite);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const x = (value: number) => 24 + ((value - min) / span) * 592;
  return (
    <div className="rounded-xl border border-border/60 bg-background/40 p-3" data-testid="wrs-distribution-plot">
      <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground mb-2">
        <span>{label}</span>
        <span className="flex items-center gap-3"><span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-emerald-400 rounded-sm" /> adjusted reference</span><span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-sky-400 rounded-sm" /> survey</span></span>
      </div>
      <svg viewBox="0 0 640 92" className="w-full h-24" role="img" aria-label="Reference and survey value distribution overlap">
        <line x1="24" x2="616" y1="48" y2="48" stroke="currentColor" className="text-border" strokeWidth="1" />
        {reference.map((value, index) => <circle key={`r-${index}`} cx={x(value)} cy={38 - (index % 3) * 7} r="4" fill="#34d399" />)}
        {survey.map((value, index) => <circle key={`s-${index}`} cx={x(value)} cy={60 + (index % 3) * 7} r="4" fill="#38bdf8" />)}
        <text x="24" y="84" fill="currentColor" className="text-[10px]">{formatEvidenceNumber(min)}</text>
        <text x="616" y="84" textAnchor="end" fill="currentColor" className="text-[10px]">{formatEvidenceNumber(max)}</text>
      </svg>
    </div>
  );
}

export function WrsEvidencePanel({
  result,
  rawReference,
  rawSurvey,
  unit = "entered measurement unit",
}: {
  result: MarssimWrsResult;
  rawReference: string;
  rawSurvey: string;
  unit?: string;
}) {
  const { ranked, ties } = buildWrsEvidence(result);
  const expectedIds = [
    ...result.reference.map((_, index) => `R${index + 1}`),
    ...result.survey.map((_, index) => `S${index + 1}`),
  ];
  const [coordinateImport, setCoordinateImport] = useState<CoordinateImportResult>({
    valid: false,
    rows: [],
    errors: [],
    coordinateSystem: null,
  });
  const expectedIdsKey = expectedIds.join("|");
  useEffect(() => {
    setCoordinateImport({ valid: false, rows: [], errors: [], coordinateSystem: null });
  }, [expectedIdsKey]);
  const coordinateById = new Map(coordinateImport.rows.map((row) => [row.id, row]));
  const attachCoordinates = (dataset: MarssimEvidenceDataset): MarssimEvidenceDataset => ({
    ...dataset,
    coordinates: coordinateImport.valid ? "provided" : "not-provided",
    measurements: dataset.measurements.map((measurement) => {
      const coordinate = coordinateById.get(measurement.id);
      return coordinate ? { ...measurement, x: coordinate.x, y: coordinate.y } : measurement;
    }),
  });
  const referenceDataset = attachCoordinates(createEvidenceDataset("reference", rawReference, unit, "R", "Pasted reference-area measurements; DCGL_W adjustment is calculated, not inferred."));
  const surveyDataset = attachCoordinates(createEvidenceDataset("survey", rawSurvey, unit, "S", "Pasted survey-unit measurements; values are ranked without spatial assumptions."));

  return (
    <section className={cardClass} data-testid="wrs-evidence-panel">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-primary">Evidence review surface</p>
        <h2 className="text-lg font-bold text-foreground">WRS transformations, ranks, and overlap</h2>
        <p className="text-sm text-muted-foreground mt-1">The chart is a visual aid. The tables below are the auditable source for the reported statistic.</p>
      </div>

      <CoordinateCoverageGate expectedIds={expectedIds} result={coordinateImport} onImport={setCoordinateImport} />

      <div className="grid lg:grid-cols-2 gap-4">
        <DataQualityTable dataset={referenceDataset} compact />
        <DataQualityTable dataset={surveyDataset} compact />
      </div>

      <DistributionPlot
        reference={result.adjustedReference}
        survey={result.survey}
        label="Sorted value comparison after R_adj = R_raw + DCGL_W"
      />

      <div className="rounded-xl border border-border/60 overflow-x-auto">
        <div className="px-3 py-2 bg-muted/30 text-xs font-bold text-foreground">Adjusted-reference transformation</div>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted/20">
            <tr><th className="px-3 py-2">ID</th><th className="px-3 py-2">Raw reference</th><th className="px-3 py-2">DCGL_W</th><th className="px-3 py-2">Ranked value</th></tr>
          </thead>
          <tbody>
            {result.reference.map((raw, index) => (
              <tr key={`transform-${index}`} className="border-t border-border/50">
                <td className="px-3 py-2 font-mono text-foreground">R{index + 1}</td>
                <td className="px-3 py-2 font-mono text-muted-foreground">{formatEvidenceNumber(raw)}</td>
                <td className="px-3 py-2 font-mono text-orange-300">+{formatEvidenceNumber(result.adjustedReference[index] - raw)}</td>
                <td className="px-3 py-2 font-mono text-emerald-300">{formatEvidenceNumber(result.adjustedReference[index])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-border/60 overflow-x-auto">
        <div className="px-3 py-2 bg-muted/30 text-xs font-bold text-foreground">Pooled ranks and ties</div>
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted/20">
            <tr><th className="px-3 py-2">ID</th><th className="px-3 py-2">Group</th><th className="px-3 py-2">Value ranked</th><th className="px-3 py-2">Midrank</th><th className="px-3 py-2">Tie size</th><th className="px-3 py-2">W_s contribution</th></tr>
          </thead>
          <tbody>
            {ranked.map((row) => (
              <tr key={row.id} className="border-t border-border/50">
                <td className="px-3 py-2 font-mono text-foreground">{row.id}</td>
                <td className="px-3 py-2 text-muted-foreground">{row.group}</td>
                <td className="px-3 py-2 font-mono">{formatEvidenceNumber(row.rankedValue)}</td>
                <td className="px-3 py-2 font-mono text-primary">{formatEvidenceNumber(row.rank)}</td>
                <td className="px-3 py-2 font-mono">{row.tieSize > 1 ? row.tieSize : "—"}</td>
                <td className="px-3 py-2 font-mono">{row.surveyRankContribution ? formatEvidenceNumber(row.surveyRankContribution) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="grid sm:grid-cols-3 gap-2 text-xs">
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">Tied groups</span><strong className="block text-foreground mt-1">{ties.length}</strong></div>
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">Tie correction</span><strong className="block text-foreground mt-1">{formatEvidenceNumber(result.sigma_W)}</strong><span className="text-[11px] text-muted-foreground">σ tie-corrected</span></div>
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">Reported method</span><strong className="block text-foreground mt-1">WRS normal approximation</strong><span className="text-[11px] text-muted-foreground">one-sided α = 0.05</span></div>
      </div>
      <p className="text-[11px] text-muted-foreground">
        {coordinateImport.valid
          ? "Coordinates were validated against every current measurement ID. Preserve the imported source file and approved survey procedure with the report."
          : "Coordinates were not provided, so this review intentionally remains non-spatial. Preserve the imported source file and approved survey procedure with the report."}
      </p>
    </section>
  );
}

export function SignEvidencePanel({
  measurements,
  dcglW,
  pValue,
  pass,
  criticalValue,
  method,
  rawInput,
  unit = "dpm/100cm²",
}: {
  measurements: number[];
  dcglW: number;
  pValue: number | null;
  pass: boolean | null;
  criticalValue: number | null;
  method: string;
  rawInput?: string;
  unit?: string;
}) {
  const rows = buildSignEvidence(measurements, dcglW);
  const below = rows.filter((row) => row.relation === "below").length;
  const ties = rows.filter((row) => row.relation === "tie").length;
  const above = rows.filter((row) => row.relation === "above").length;
  const expectedIds = rows.map((row) => row.id);
  const [coordinateImport, setCoordinateImport] = useState<CoordinateImportResult>({
    valid: false,
    rows: [],
    errors: [],
    coordinateSystem: null,
  });
  const expectedIdsKey = expectedIds.join("|");
  useEffect(() => {
    setCoordinateImport({ valid: false, rows: [], errors: [], coordinateSystem: null });
  }, [expectedIdsKey]);
  const coordinateById = new Map(coordinateImport.rows.map((row) => [row.id, row]));
  const sourceDataset = createEvidenceDataset("survey", rawInput ?? measurements.join(" "), unit, "S", "Survey-unit measurements compared directly with the entered DCGL_W.");
  const dataset: MarssimEvidenceDataset = {
    ...sourceDataset,
    coordinates: coordinateImport.valid ? "provided" : "not-provided",
    measurements: sourceDataset.measurements.map((measurement) => {
      const coordinate = coordinateById.get(measurement.id);
      return coordinate ? { ...measurement, x: coordinate.x, y: coordinate.y } : measurement;
    }),
  };
  const max = Math.max(dcglW, ...measurements, 1);
  const plotX = (value: number) => 24 + (Math.min(value, max) / max) * 592;

  return (
    <section className={cardClass} data-testid="sign-evidence-panel">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-primary">Evidence review surface</p>
        <h2 className="text-lg font-bold text-foreground">Sign Test decisions relative to DCGL_W</h2>
        <p className="text-sm text-muted-foreground mt-1">Ties are visible and excluded from n_eff. The exact decision method is stated below rather than implied by the chart.</p>
      </div>
      <DataQualityTable dataset={dataset} />
      <CoordinateCoverageGate expectedIds={expectedIds} result={coordinateImport} onImport={setCoordinateImport} />
      <div className="rounded-xl border border-border/60 bg-background/40 p-3">
        <div className="flex items-center justify-between gap-3 text-[11px] text-muted-foreground mb-2">
          <span>Each dot is one survey result; vertical line is DCGL_W</span>
          <span className="text-orange-300">DCGL_W {formatEvidenceNumber(dcglW)}</span>
        </div>
        <svg viewBox="0 0 640 150" className="w-full h-36" role="img" aria-label="Survey measurements compared with DCGL W">
          <line x1={plotX(dcglW)} x2={plotX(dcglW)} y1="12" y2="122" stroke="#f59e0b" strokeDasharray="4 3" strokeWidth="2" />
          <line x1="24" x2="616" y1="122" y2="122" stroke="currentColor" className="text-border" />
          {rows.map((row, index) => (
            <g key={row.id}>
              <circle cx={plotX(row.value)} cy={28 + (index % 5) * 18} r="5" fill={row.relation === "below" ? "#34d399" : row.relation === "above" ? "#f87171" : "#fbbf24"} />
              <title>{`${row.id}: ${formatEvidenceNumber(row.value)} — ${row.relation} DCGL_W`}</title>
            </g>
          ))}
          <text x="24" y="141" fill="currentColor" className="text-[10px]">0</text>
          <text x="616" y="141" textAnchor="end" fill="currentColor" className="text-[10px]">{formatEvidenceNumber(max)}</text>
        </svg>
        <div className="flex flex-wrap gap-3 text-[11px] text-muted-foreground mt-2">
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-emerald-400 rounded-sm" /> below: {below}</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-amber-300 rounded-sm" /> tied: {ties}</span>
          <span className="flex items-center gap-1.5"><span className="w-2 h-2 bg-red-400 rounded-sm" /> above: {above}</span>
        </div>
      </div>
      <div className="rounded-xl border border-border/60 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted/20">
            <tr><th className="px-3 py-2">ID</th><th className="px-3 py-2">Measurement</th><th className="px-3 py-2">Relation to DCGL_W</th><th className="px-3 py-2">Effective sample</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-border/50">
                <td className="px-3 py-2 font-mono">{row.id}</td>
                <td className="px-3 py-2 font-mono">{formatEvidenceNumber(row.value)}</td>
                <td className={`px-3 py-2 font-mono ${row.relation === "below" ? "text-emerald-300" : row.relation === "above" ? "text-red-300" : "text-amber-300"}`}>{row.relation}</td>
                <td className="px-3 py-2">{row.relation === "tie" ? "excluded" : "included"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="grid sm:grid-cols-4 gap-2 text-xs">
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">Below (S⁻)</span><strong className="block text-foreground mt-1">{below}</strong></div>
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">Ties</span><strong className="block text-foreground mt-1">{ties}</strong></div>
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">Effective n</span><strong className="block text-foreground mt-1">{below + above}</strong></div>
        <div className="rounded-lg bg-background/50 border border-border/50 p-3"><span className="text-muted-foreground">p-value</span><strong className={`block mt-1 ${pass === null ? "text-amber-300" : pass ? "text-emerald-300" : "text-red-300"}`}>{pValue === null ? "No decision" : pValue.toFixed(4)}</strong></div>
      </div>
      <div className="rounded-lg border border-border/50 bg-background/40 p-3 text-xs">
        <span className="text-muted-foreground">{pass === null ? "Decision status: " : "Decision method: "}</span><strong className="text-foreground">{method}</strong>
        {criticalValue !== null && <><span className="text-muted-foreground"> · critical value: </span><strong className="text-foreground">{criticalValue}</strong></>}
      </div>
      <p className="text-[11px] text-muted-foreground">
        {coordinateImport.valid
          ? "Coordinates were validated against every current Sign Test measurement ID. This coverage preview does not replace the approved survey procedure."
          : "Coordinates were not provided, so no spatial coverage or map is inferred from the ordered values."}
      </p>
    </section>
  );
}

export function ScreeningEvidencePanel({
  value,
  limit,
  unit,
  isotope,
  method,
}: {
  value: number;
  limit: number;
  unit: string;
  isotope: string;
  method: string;
}) {
  const dataset: MarssimEvidenceDataset = {
    purpose: "screening",
    unit,
    nuclide: isotope,
    measurements: [{ id: "M1", raw: String(value), value, state: "measured", unit }],
    provenance: "Single measurement entered for screening comparison; no survey-unit inference.",
    coordinates: "not-provided",
  };
  const ratio = limit > 0 ? Math.min((value / limit) * 100, 100) : 0;
  return (
    <section className={cardClass} data-testid="dcgl-evidence-panel">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-primary">Evidence review surface</p>
        <h2 className="text-lg font-bold text-foreground">Measurement-to-DCGL trace</h2>
      </div>
      <DataQualityTable dataset={dataset} />
      <div className="rounded-xl border border-border/60 bg-background/40 p-4 space-y-2">
        <div className="flex justify-between text-xs"><span className="text-muted-foreground">{isotope} · {method}</span><span className="font-mono text-foreground">{formatEvidenceNumber(value)} / {formatEvidenceNumber(limit)} {unit}</span></div>
        <div className="h-3 rounded-full bg-muted overflow-hidden"><div className={`h-full rounded-full ${value > limit ? "bg-red-500" : "bg-primary"}`} style={{ width: `${ratio}%` }} /></div>
        <p className="text-[11px] text-muted-foreground">This is a screening comparison only. It is not a survey-unit statistical decision, dose determination, or release authorization.</p>
      </div>
    </section>
  );
}

export function MultiNuclideEvidencePanel({
  rows,
  unit = "dpm/100cm²",
}: {
  rows: Array<{
    id: string;
    nuclide: string;
    raw: string;
    measured: number | null;
    limit: number;
    fraction: number;
    state: "measured" | "missing" | "invalid";
  }>;
  unit?: string;
}) {
  const dataset: MarssimEvidenceDataset = {
    purpose: "multi-nuclide",
    unit,
    measurements: rows.map((row) => ({
      id: row.id,
      raw: row.raw,
      value: row.measured,
      state: row.state,
      unit,
      nuclide: row.nuclide,
    })),
    provenance: "Each radionuclide is retained as an independent evidence row; no cross-nuclide pooling is performed.",
    coordinates: "not-provided",
  };

  return (
    <section className={cardClass} data-testid="multi-nuclide-evidence-panel">
      <div>
        <p className="text-xs font-mono uppercase tracking-widest text-primary">Evidence review surface</p>
        <h2 className="text-lg font-bold text-foreground">Radionuclide-separated MARSSIM review</h2>
        <p className="text-sm text-muted-foreground mt-1">Review each radionuclide and its entered DCGL_W independently. This table intentionally does not produce a combined clearance verdict.</p>
      </div>
      <DataQualityTable dataset={dataset} />
      <div className="overflow-x-auto rounded-xl border border-border/60">
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-wider text-muted-foreground bg-muted/20">
            <tr><th className="px-3 py-2">Radionuclide</th><th className="px-3 py-2">Input state</th><th className="px-3 py-2">Measured</th><th className="px-3 py-2">DCGL_W</th><th className="px-3 py-2">C/DCGL_W</th></tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-t border-border/50">
                <td className="px-3 py-2 font-mono text-foreground">{row.nuclide || "Unselected"}</td>
                <td className={`px-3 py-2 ${row.state === "measured" ? "text-emerald-300" : row.state === "invalid" ? "text-red-300" : "text-amber-300"}`}>{row.state}</td>
                <td className="px-3 py-2 font-mono">{row.measured == null ? "—" : formatEvidenceNumber(row.measured)}</td>
                <td className="px-3 py-2 font-mono">{row.limit > 0 ? formatEvidenceNumber(row.limit) : "—"}</td>
                <td className="px-3 py-2 font-mono">{row.state === "measured" && row.limit > 0 ? formatEvidenceNumber(row.fraction) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-muted-foreground">A site-approved mixture model and FSS procedure remain outside this calculator. Coordinates are not available in this pasted dataset, so no spatial conclusion is shown.</p>
    </section>
  );
}