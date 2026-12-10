import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Database, FileText, Info, Printer } from "lucide-react";
import {
  NRC_SCREENING_BASIS,
  NRC_SURFACE_SOIL_SCREENING_DCGLS,
  REFERENCE_DATASETS,
  SUPPLIED_FIXED_SCREENING_DCGLS,
  SUPPLIED_SCREENING_BASIS,
  UPLOADED_SURVEY_SAMPLE,
  WRS_ROCS,
  locationsToTsv,
} from "@/data/marssimReferenceDatasets";
import {
  calculateMultiRocMarssim,
  type MarssimLocation,
  type MarssimRoc,
} from "@/lib/marssimWrs";
import { buildMarssimWrsReportHtml } from "@/lib/marssimWrsReport";

function parseSurvey(raw: string): { rows: MarssimLocation[]; error?: string } {
  const lines = raw.trim().split(/\r?\n/).filter(Boolean);
  if (lines.length < 2) return { rows: [], error: "Include a header and at least one survey row." };
  const rows: MarssimLocation[] = [];
  for (let lineIndex = 1; lineIndex < lines.length; lineIndex += 1) {
    const cells = lines[lineIndex].split(/\t|,/).map((cell) => cell.trim());
    if (cells.length !== WRS_ROCS.length + 1) {
      return { rows: [], error: `Row ${lineIndex + 1} has ${cells.length} columns; expected ${WRS_ROCS.length + 1}.` };
    }
    const values = cells.slice(1).map(Number);
    if (values.some((value) => !Number.isFinite(value))) {
      return { rows: [], error: `Row ${lineIndex + 1} contains a non-numeric measurement.` };
    }
    rows.push({
      id: cells[0] || `Survey-${lineIndex}`,
      values: Object.fromEntries(WRS_ROCS.map((roc, index) => [roc.id, values[index]])),
    });
  }
  return { rows };
}

const fmt = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(5).replace(/0+$/, "").replace(/\.$/, "");

export default function MarssimMultiRocWrs() {
  const [datasetId, setDatasetId] = useState(REFERENCE_DATASETS[0].id);
  const [surveyRaw, setSurveyRaw] = useState(() => locationsToTsv(UPLOADED_SURVEY_SAMPLE));
  const [dcgls, setDcgls] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(SUPPLIED_FIXED_SCREENING_DCGLS).map(([id, value]) => [id, String(value)])),
  );
  const [dcglBasis, setDcglBasis] = useState<string>(SUPPLIED_SCREENING_BASIS.label);
  const [screeningConfirmation, setScreeningConfirmation] = useState(false);
  const [showRanks, setShowRanks] = useState(false);
  const [showReportMeta, setShowReportMeta] = useState(false);
  const [reportMeta, setReportMeta] = useState({
    facility: "",
    surveyUnit: "",
    preparedBy: "",
    reviewedBy: "",
    reportDate: new Date().toISOString().slice(0, 10),
  });
  const dataset = REFERENCE_DATASETS.find((item) => item.id === datasetId) ?? REFERENCE_DATASETS[0];
  const parsedSurvey = useMemo(() => parseSurvey(surveyRaw), [surveyRaw]);
  const radionuclides: MarssimRoc[] = WRS_ROCS.map((roc) => ({
    ...roc,
    dcgl: Number(dcgls[roc.id]),
  }));
  const missingDcgls = radionuclides.filter((roc) => !Number.isFinite(roc.dcgl) || roc.dcgl <= 0);
  const screeningNeedsConfirmation = dcglBasis === NRC_SCREENING_BASIS.label && !screeningConfirmation;
  const result = missingDcgls.length === 0 && !parsedSurvey.error && !screeningNeedsConfirmation
    ? calculateMultiRocMarssim({
        radionuclides,
        reference: dataset.locations,
        survey: parsedSurvey.rows,
        alpha: 0.05,
      })
    : null;
  const loadNrcScreeningBasis = () => {
    setDcgls(Object.fromEntries(Object.entries(NRC_SURFACE_SOIL_SCREENING_DCGLS).map(([id, value]) => [id, String(value)])));
    setDcglBasis(NRC_SCREENING_BASIS.label);
    setScreeningConfirmation(false);
  };
  const loadSuppliedScreeningBasis = () => {
    setDcgls(Object.fromEntries(Object.entries(SUPPLIED_FIXED_SCREENING_DCGLS).map(([id, value]) => [id, String(value)])));
    setDcglBasis(SUPPLIED_SCREENING_BASIS.label);
    setScreeningConfirmation(false);
  };
  const changeDcgl = (id: string, value: string) => {
    setDcgls((current) => ({ ...current, [id]: value }));
    setDcglBasis("User-entered approved site DCGLs");
    setScreeningConfirmation(false);
  };
  const printAuditReport = () => {
    if (!result) return;
    const reportWindow = window.open("", "_blank");
    if (!reportWindow) return;
    reportWindow.document.write(buildMarssimWrsReportHtml({
      metadata: reportMeta,
      datasetLabel: dataset.label,
      datasetProvenance: dataset.provenance,
      dcglBasis,
      dcglQualification: dcglBasis === NRC_SCREENING_BASIS.label
        ? `${NRC_SCREENING_BASIS.qualification} ${NRC_SCREENING_BASIS.combinedChannelRule}`
        : dcglBasis === SUPPLIED_SCREENING_BASIS.label
          ? `${SUPPLIED_SCREENING_BASIS.qualification} ${SUPPLIED_SCREENING_BASIS.combinedChannelRule}`
        : "The user entered these values as approved site DCGLs. The calculator does not independently verify their approval status.",
      units: "pCi/g",
      radionuclides,
      reference: dataset.locations,
      survey: parsedSurvey.rows,
      result,
    }));
    reportWindow.document.close();
  };

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5 space-y-2">
        <p className="text-xs font-mono uppercase tracking-wider text-primary">MARSSIM multi-RoC unity-rule WRS</p>
        <h2 className="text-xl font-bold text-foreground">Location T values, then one WRS decision</h2>
        <p className="text-sm text-muted-foreground leading-relaxed">
          For each reference and survey location, the calculator preserves every reported result, including zero and negative values,
          and calculates T = Σ(C<sub>i</sub>/DCGL<sub>i</sub>). It then adds 1.0 to each reference T value, assigns combined
          midranks, and rejects H₀ only when W<sub>r</sub> &gt; W<sub>crit</sub>.
        </p>
      </div>

      <div className="grid lg:grid-cols-[1fr_1.4fr] gap-5">
        <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <h3 className="font-bold">1. Fixed reference dataset</h3>
          </div>
          <select
            aria-label="Fixed reference dataset"
            value={datasetId}
            onChange={(event) => setDatasetId(event.target.value)}
            className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
          >
            {REFERENCE_DATASETS.map((item) => (
              <option key={item.id} value={item.id} disabled={!item.available}>{item.label}</option>
            ))}
          </select>
          <p className="text-xs text-muted-foreground">
            {dataset.locations.length} immutable reference locations. Six additional fixed dataset slots are reserved but disabled
            until their reviewed source files and labels are supplied.
          </p>
        </section>

        <section className="rounded-2xl border border-border bg-card p-5 space-y-4">
          <div>
            <h3 className="font-bold">2. Approved DCGL values</h3>
            <p className="text-xs text-muted-foreground mt-1">Enter approved site values, or load NRC surface-soil screening values when their assumptions apply.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={loadSuppliedScreeningBasis}
              className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-bold text-primary"
            >
              Restore supplied fixed values
            </button>
            <button
              type="button"
              onClick={loadNrcScreeningBasis}
              className="rounded-lg border border-border bg-background px-3 py-2 text-xs font-bold text-foreground"
            >
              Load NRC surface-soil screening basis
            </button>
          </div>
          <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {WRS_ROCS.map((roc) => (
              <label key={roc.id} className="space-y-1">
                <span className="text-xs font-mono text-muted-foreground">{roc.label} DCGL</span>
                <input
                  aria-label={`${roc.label} DCGL`}
                  type="number"
                  min="0"
                  step="any"
                  value={dcgls[roc.id] ?? ""}
                  onChange={(event) => changeDcgl(roc.id, event.target.value)}
                  className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm font-mono"
                  placeholder="Required"
                />
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground"><strong>Current basis:</strong> {dcglBasis}</p>
          {dcglBasis === SUPPLIED_SCREENING_BASIS.label && (
            <div className="rounded-lg border border-orange-500/25 bg-orange-500/5 p-3 text-xs text-muted-foreground space-y-1">
              <p>{SUPPLIED_SCREENING_BASIS.source}</p>
              <p>{SUPPLIED_SCREENING_BASIS.qualification}</p>
              <p>{SUPPLIED_SCREENING_BASIS.combinedChannelRule}</p>
            </div>
          )}
          {dcglBasis === NRC_SCREENING_BASIS.label && (
            <div className="rounded-lg border border-orange-500/25 bg-orange-500/5 p-3 text-xs text-muted-foreground space-y-2">
              <p>{NRC_SCREENING_BASIS.source}</p>
              <p>{NRC_SCREENING_BASIS.combinedChannelRule}</p>
              <label className="flex items-start gap-2 text-foreground">
                <input
                  aria-label="Confirm NRC screening assumptions"
                  type="checkbox"
                  checked={screeningConfirmation}
                  onChange={(event) => setScreeningConfirmation(event.target.checked)}
                  className="mt-0.5"
                />
                <span>I confirm the evaluated unit is surface soil and the NRC screening scenario assumptions apply. I understand this does not establish site or regulator approval.</span>
              </label>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-border bg-card p-5 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-bold">3. Unique survey data</h3>
            <p className="text-xs text-muted-foreground mt-1">Paste tab-separated Excel cells or comma-separated rows. Column order must match the supplied workbook.</p>
          </div>
          <button
            type="button"
            onClick={() => setSurveyRaw(locationsToTsv(UPLOADED_SURVEY_SAMPLE))}
            className="rounded-lg border border-primary/25 bg-primary/10 px-3 py-2 text-xs font-bold text-primary"
          >
            Restore uploaded sample
          </button>
        </div>
        <textarea
          aria-label="Survey data"
          value={surveyRaw}
          onChange={(event) => setSurveyRaw(event.target.value)}
          rows={12}
          spellCheck={false}
          className="w-full rounded-xl border border-border bg-background/70 p-3 text-xs font-mono leading-relaxed resize-y"
        />
        {parsedSurvey.error
          ? <p className="text-xs text-red-400">{parsedSurvey.error}</p>
          : <p className="text-xs text-muted-foreground">{parsedSurvey.rows.length} survey rows parsed. Negative and zero results are retained.</p>}
      </section>

      {!result ? (
        <div className="rounded-2xl border border-orange-500/25 bg-orange-500/5 p-5 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-orange-400 shrink-0" />
          <div>
            <p className="font-bold text-orange-300">Calculation incomplete</p>
            <p className="text-sm text-muted-foreground mt-1">
              {parsedSurvey.error ??
                (screeningNeedsConfirmation
                  ? "Confirm that the NRC surface-soil screening assumptions apply before calculating."
                  : `Enter positive approved DCGL values for all ${missingDcgls.length} remaining radionuclide${missingDcgls.length === 1 ? "" : "s"}.`)}
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <section className={`rounded-2xl border p-6 ${result.wrs.rejectNull ? "border-primary/30 bg-primary/5" : "border-red-500/30 bg-red-500/5"}`}>
            <div className="flex items-start gap-3">
              {result.wrs.rejectNull
                ? <CheckCircle2 className="w-6 h-6 text-primary shrink-0" />
                : <AlertTriangle className="w-6 h-6 text-red-400 shrink-0" />}
              <div className="space-y-3 flex-1">
                <div>
                  <p className={`text-xl font-bold ${result.wrs.rejectNull ? "text-primary" : "text-red-400"}`}>
                    {result.wrs.rejectNull ? "Reject H₀ — WRS criterion met" : "Do not reject H₀ — WRS criterion not met"}
                  </p>
                  <p className="text-xs text-muted-foreground mt-1">Statistical result only; it is not an independent release authorization.</p>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    ["W_r", fmt(result.wrs.W_r)],
                    ["W_s", fmt(result.wrs.W_s)],
                    ["W_crit", fmt(result.wrs.W_critical)],
                    ["Decision", `W_r ${result.wrs.W_r > result.wrs.W_critical ? ">" : "≤"} W_crit`],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-border/60 bg-background/50 p-3">
                      <p className="text-[11px] font-mono text-muted-foreground">{label}</p>
                      <p className="font-mono font-bold mt-1">{value}</p>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">
                  Critical source: {result.wrs.criticalSource.replaceAll("-", " ")}. Rank-sum check:
                  {" "}{fmt(result.wrs.W_r)} + {fmt(result.wrs.W_s)} = {fmt(result.wrs.rankSumCheck)}
                  {" "}(expected {fmt(result.wrs.expectedRankSum)}).
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5 overflow-x-auto">
            <h3 className="font-bold mb-3">Location T values</h3>
            <table className="w-full min-w-[620px] text-xs">
              <thead className="text-left text-muted-foreground border-b border-border">
                <tr><th className="py-2">Source</th><th>Location</th><th>Raw T</th><th>Ranked value</th></tr>
              </thead>
              <tbody>
                {result.referenceT.map((row) => (
                  <tr key={`r-${row.id}`} className="border-b border-border/40">
                    <td className="py-2">Reference</td><td>{row.id}</td><td className="font-mono">{fmt(row.value)}</td><td className="font-mono">{fmt(row.value + 1)}</td>
                  </tr>
                ))}
                {result.surveyT.map((row, index) => (
                  <tr key={`s-${index}-${row.id}`} className="border-b border-border/40">
                    <td className="py-2">Survey</td><td>{row.id}</td><td className="font-mono">{fmt(row.value)}</td><td className="font-mono">{fmt(row.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="rounded-2xl border border-border bg-card p-5">
            <button type="button" onClick={() => setShowRanks((value) => !value)} className="w-full text-left flex justify-between font-bold">
              <span>Combined midrank audit table</span><span>{showRanks ? "Hide" : "Show"}</span>
            </button>
            {showRanks && (
              <div className="overflow-x-auto mt-4">
                <table className="w-full min-w-[540px] text-xs">
                  <thead className="text-left text-muted-foreground border-b border-border"><tr><th className="py-2">Rank</th><th>Source</th><th>Location</th><th>Value</th></tr></thead>
                  <tbody>
                    {result.wrs.ranked.map((row, index) => (
                      <tr key={`${row.type}-${row.id}-${index}`} className="border-b border-border/40">
                        <td className="py-2 font-mono">{fmt(row.rank)}</td><td>{row.type === "R" ? "Adjusted reference" : "Survey"}</td><td>{row.id}</td><td className="font-mono">{fmt(row.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rounded-2xl border border-border bg-card overflow-hidden">
            <button
              type="button"
              onClick={() => setShowReportMeta((value) => !value)}
              className="w-full flex items-center justify-between p-5 text-left"
            >
              <span className="font-bold flex items-center gap-2"><FileText className="w-4 h-4 text-primary" />Audit report header</span>
              <span className="text-xs text-muted-foreground">{showReportMeta ? "Hide" : "Edit"}</span>
            </button>
            {showReportMeta && (
              <div className="border-t border-border p-5 grid sm:grid-cols-2 gap-3">
                {([
                  ["facility", "Facility / site"],
                  ["surveyUnit", "Survey unit"],
                  ["preparedBy", "Prepared by"],
                  ["reviewedBy", "Reviewed by"],
                  ["reportDate", "Report date"],
                ] as const).map(([key, label]) => (
                  <label key={key} className="space-y-1">
                    <span className="text-xs text-muted-foreground">{label}</span>
                    <input
                      aria-label={label}
                      type={key === "reportDate" ? "date" : "text"}
                      value={reportMeta[key]}
                      onChange={(event) => setReportMeta((current) => ({ ...current, [key]: event.target.value }))}
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm"
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="border-t border-border p-5">
              <button
                type="button"
                onClick={printAuditReport}
                className="w-full rounded-xl bg-primary px-4 py-3 text-sm font-bold text-black flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" /> Print complete multi-RoC audit report
              </button>
            </div>
          </section>
        </div>
      )}

      <div className="rounded-xl border border-border bg-card/60 p-4 flex gap-3 text-xs text-muted-foreground leading-relaxed">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p>
          MARSSIM’s displayed large-sample equation labels the calculated boundary W<sub>r</sub>. This calculator calls that value
          W<sub>crit</sub> and reserves W<sub>r</sub> for the observed adjusted-reference rank sum. For a sample size beyond the
          Appendix table, it uses Equation I-2 without ties or Equation I-3 with tie correction.
        </p>
      </div>
    </div>
  );
}