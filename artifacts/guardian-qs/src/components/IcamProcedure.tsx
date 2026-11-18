import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  calculateReviewedDays, coverage, hasMean, outputName, overlappingMonitorDays, reviewDays, shiftReportDay,
  validRowRange, worksheetCsv, type ProcedureSource, type ReviewedMean, type RowRange,
} from "@/lib/icam-procedure";
import { buildIcamExcel, ICAM_EXCEL_MIME, type IcamExcelInput } from "@/lib/icam-excel";
import { airChartPng } from "@/lib/air-chart-download";

type ChartInput = { title: string; units: string; dates: string[]; series: { name: string; color: string; values: (number | null)[] }[]; meta: string[]; ref: null };
type FileDraft = { name: string; body: string; coverage: string; excelInput: IcamExcelInput; excel?: { name: string; body: ArrayBuffer } };
const btn = "rounded border border-cyan-800 bg-[#0b2236] px-3 py-2 text-sm hover:border-cyan-400 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-40 max-sm:w-full";
const input = "rounded border border-cyan-900 bg-[#04101b] px-2 py-1 text-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300";
const section = "space-y-3 rounded-lg border border-[#16324a] bg-[#071827] p-3 sm:p-4 min-w-0";
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const titles = ["Review seven days of source rows", "Calculate daily alpha and beta", "Prepare chart views", "Make dated Chart Updates copy", "Prepare Johnston Weekly Data", "Prepare both attachment sets"];

function groups(rows: ReviewedMean[]) {
  const grouped = new Map<string, ReviewedMean[]>();
  for (const row of rows) {
    const key = JSON.stringify([row.monitor, row.location, row.source.units]);
    const group = grouped.get(key) ?? [];
    group.push(row);
    grouped.set(key, group);
  }
  return [...grouped.values()].filter(group => group.some(hasMean));
}

function chartFor(group: ReviewedMean[], render: (options: ChartInput) => string, start: string, end: string) {
  const data = new Map(group.map(r => [r.date, r]));
  const sorted = [...data.keys()].sort();
  // Draw gaps inside the measured span; the report states the requested window separately.
  const dates: string[] = [];
  for (let day = sorted[0]; day && day <= sorted[sorted.length - 1]; day = shiftReportDay(day, 1)) dates.push(day);
  const [first] = group;
  return render({
    title: `${first.monitor} · ${first.location}`, units: first.source.units, dates, ref: null,
    series: [
      { name: "Alpha daily mean", color: "#61A9BD", values: dates.map(date => data.get(date)?.alpha.mean ?? null) },
      { name: "Beta daily mean", color: "#CED14E", values: dates.map(date => data.get(date)?.beta.mean ?? null) },
    ],
    meta: [`Requested ${start} to ${end}. Actual: ${coverage(group)}. Gaps are not zeros.`,
      `Source-reported units: ${first.source.units}. Equal-per-sample arithmetic means.`,
      ...[...new Map(group.map(r => [r.source.sha256, r.source])).values()].map(s =>
        `${s.provenance.toUpperCase()}: ${s.name} · ${s.alphaField} / ${s.betaField} · ${s.clock} · SHA-256 ${s.sha256}`)],
  }).replace(/^<\?xml[^>]*\?>\s*/, "");
}

export default function IcamProcedure({ sources, end, setEnd, busy, renderChart, download }: {
  sources: ProcedureSource[]; end: string; setEnd: (end: string) => void; busy: boolean;
  renderChart: (options: ChartInput) => string; download: (name: string, body: string | ArrayBuffer, mime: string) => void;
}) {
  const [selections, setSelections] = useState<Record<string, RowRange>>({});
  const [rowsReviewed, setRowsReviewed] = useState(false);
  const [means, setMeans] = useState<ReviewedMean[] | null>(null);
  const [charts, setCharts] = useState(false);
  const [chartCopy, setChartCopy] = useState<FileDraft | null>(null);
  const [johnston, setJohnston] = useState<FileDraft | null>(null);
  const [manifest, setManifest] = useState<{ name: string; body: string } | null>(null);
  const [projectStart, setProjectStart] = useState("");
  const [view, setView] = useState(0);
  const [trace, setTrace] = useState(0);
  const [lagReviewed, setLagReviewed] = useState(false);
  const [excelBusy, setExcelBusy] = useState(false);
  const [excelError, setExcelError] = useState("");
  const exportGeneration = useRef(0);
  useEffect(() => {
    setSelections({}); setRowsReviewed(false); setMeans(null); setCharts(false);
    setChartCopy(null); setJohnston(null); setManifest(null); setLagReviewed(false);
    setExcelError(""); setExcelBusy(false); exportGeneration.current++;
    return () => { exportGeneration.current++; };
  }, [sources, end]);

  const allDays = useMemo(() => reviewDays(sources, end), [sources, end]);
  const start = shiftReportDay(end, -6);
  const lagStart = shiftReportDay(end, -7), lagEnd = shiftReportDay(end, -1);
  const days = allDays.filter(d => d.date >= start);
  const priorDays = allDays.filter(d => d.date === lagStart);
  const range = (d: typeof allDays[number]) => selections[d.id] ?? d.bounds;
  const overlaps = overlappingMonitorDays(days);
  const lagOverlaps = overlappingMonitorDays(priorDays);
  const canReview = !busy && Boolean(start) && days.some(d => d.bounds) && !overlaps.length && days.every(d => validRowRange(d, range(d)));
  const numericMeans = means?.some(hasMean) ?? false;
  const qMonth = start ? Math.floor((Number(end.slice(5, 7)) - 1) / 3) * 3 + 1 : 1;
  const quarterStart = `${end.slice(0, 4)}-${String(qMonth).padStart(2, "0")}-01`;
  const validProject = !!shiftReportDay(projectStart, 0) && projectStart <= end;
  const views = [
    { label: "Quarterly", start: quarterStart, rows: (means ?? []).filter(r => r.date >= quarterStart), gap: "Quarter history and facility chart template not supplied." },
    { label: "Individual monitor", start, rows: means ?? [], gap: "Facility individual-monitor template not supplied." },
    { label: "Multiyear", start, rows: means ?? [], gap: "Multiyear history and facility template not supplied. Showing only the reviewed week." },
    { label: "Project duration", start: validProject ? projectStart : start, rows: (means ?? []).filter(r => !validProject || r.date >= projectStart),
      gap: validProject ? "Only reviewed weekly data is included; full project history and facility template not supplied." : "Project start date and full history not supplied. Showing only the reviewed week." },
  ];
  const currentView = views[view];
  const traces = charts ? groups(currentView.rows) : [];
  const displayedTrace = traces[trace] ?? traces[0];
  const lagRows = lagReviewed && means ? [...means.filter(r => r.date <= lagEnd), ...calculateReviewedDays(priorDays, selections)] : [];

  const cancelExcel = () => { exportGeneration.current++; setExcelBusy(false); setExcelError(""); };
  const invalidateCopies = () => { cancelExcel(); setCharts(false); setChartCopy(null); setJohnston(null); setManifest(null); setLagReviewed(false); };
  const edit = (id: string, next: RowRange, lag: boolean) => {
    setSelections(s => ({ ...s, [id]: next }));
    if (lag) { cancelExcel(); setLagReviewed(false); setJohnston(null); setManifest(null); }
    else { setRowsReviewed(false); setMeans(null); invalidateCopies(); }
  };
  const renderRanges = (review: typeof days, lag = false) => (
    <div className="max-h-80 overflow-auto rounded border border-[#16324a]">
      <table className="w-full min-w-[620px] text-left text-xs">
        <thead className="sticky top-0 bg-[#102638]"><tr>{["Date", "Monitor / source", "First row", "Last row", "Measurements"].map(h => <th scope="col" className="p-2" key={h}>{h}</th>)}</tr></thead>
        <tbody>{review.map(day => {
          const selected = range(day);
          return <tr key={day.id} className="border-t border-[#16324a]">
            <td className="p-2 tabular-nums">{day.date}</td>
            <td className="max-w-64 break-all p-2">{day.monitor} · {day.source.name}</td>
            {selected ? (["first", "last"] as const).map(edge => <td className="p-2" key={edge}>
              <input className={`${input} w-24`} type="number" min={1} step={1}
                aria-label={`${day.date} ${day.monitor} ${day.source.name} ${edge} source row`}
                value={Number.isNaN(selected[edge]) ? "" : selected[edge]}
                onChange={e => edit(day.id, { ...selected, [edge]: e.target.valueAsNumber }, lag)} />
            </td>) : <td className="p-2 text-amber-200" colSpan={2}>No data in assigned source</td>}
            <td className="p-2">{day.rows.length}{selected && !validRowRange(day, selected) && <span className="block text-amber-200">Use actual row endpoints for this day.</span>}</td>
          </tr>;
        })}</tbody>
      </table>
    </div>
  );
  const step = (i: number, done: boolean, unlocked: boolean, children: ReactNode) =>
    <li className={section} data-testid={`icam-procedure-step-${i + 1}`}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="min-w-0 break-words font-semibold text-cyan-100">{i + 1}. {titles[i]}</h3>
        <span className="text-xs font-medium text-amber-200" role="status">{done ? "Draft step complete" : unlocked ? "Ready for input" : "Waiting for previous step"}</span>
      </div>
      {children}
    </li>;

  const makeCopy = (kind: "Chart-Updates" | "Johnston-Weekly-Data", from: string, to: string,
    entries: typeof views, rows: ReviewedMean[]) => {
    const name = outputName(kind, from, to, crypto.randomUUID(), "html");
    const actual = coverage(rows);
    const body = `<!doctype html><html lang="en"><meta charset="utf-8"><title>${kind}</title>
<style>body{margin:2rem auto;padding:0 1rem;max-width:70rem;font:16px system-ui,sans-serif;color:#13283c}svg{display:block;max-width:100%;height:auto;margin:1rem 0}li{overflow-wrap:anywhere}</style>
<h1>${kind.replaceAll("-", " ")}</h1><p><strong>SANDBOX DRAFT — UNAPPROVED.</strong> Not a facility template, compliance record, calibration evidence or release authorization.</p>
<p>Requested dates: ${from} to ${to}. Actual numeric coverage: ${esc(actual)}.${kind === "Johnston-Weekly-Data" ? " One calendar day behind Chart Updates. Original measurement dates are unchanged." : ""}</p>
${entries.map(entry => `<section><h2>${entry.label}</h2><p>${entry.start} to ${to}. ${esc(coverage(entry.rows))}. ${esc(entry.gap)}</p>
${groups(entry.rows).map(group => chartFor(group, renderChart, entry.start, to)).join("")}</section>`).join("")}
<h2>Source and channel mapping</h2><ul>${[...new Map(rows.map(r => [r.source.sha256, r.source])).values()].map(s => `<li>${esc(`${s.name} · ${s.provenance} · ${s.sha256} · ${s.alphaField} / ${s.betaField} · ${s.units} · ${s.clock}`)}</li>`).join("")}</ul>
<details><summary>Reviewed arithmetic and source-row audit</summary><p>Each mean is the sum of included numeric samples divided by its channel count. Procedure workbook references E/J do not imply vendor column positions.</p><pre style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(JSON.stringify(rows, null, 2))}</pre></details></html>`;
    const excelInput: IcamExcelInput = {
      kind: kind === "Chart-Updates" ? "Chart Updates" : "Johnston Weekly Data",
      start: from, end: to, sources, selections,
      views: entries.map(({ label, start, gap }) => ({ label, start, gap })),
    };
    return { name, body, coverage: actual, excelInput };
  };
  const exportExcel = async (draft?: FileDraft) => {
    const token = ++exportGeneration.current;
    setExcelBusy(true); setExcelError("");
    try {
      const input: IcamExcelInput = draft?.excelInput ?? { kind: "Calculations", start, end, sources, selections };
      const name = draft ? draft.name.replace(/\.html$/, ".xlsx") : `iCAM-Calculations_${start}_through_${end}_${crypto.randomUUID()}.xlsx`;
      const body = draft?.excel?.body ?? await buildIcamExcel(input, {
        renderPng: async svg => (await airChartPng(svg)).arrayBuffer(),
        isCancelled: () => token !== exportGeneration.current,
      });
      if (token !== exportGeneration.current) return;
      if (draft && !draft.excel) {
        const withExcel = { ...draft, excel: { name, body } };
        if (draft.excelInput.kind === "Chart Updates") setChartCopy(c => c === draft ? withExcel : c);
        else setJohnston(c => c === draft ? withExcel : c);
        setManifest(null);
      }
      download(name, body, ICAM_EXCEL_MIME);
    } catch (error) {
      if (token === exportGeneration.current) setExcelError(error instanceof Error ? error.message : "Excel export failed. Try again.");
    } finally {
      if (token === exportGeneration.current) setExcelBusy(false);
    }
  };
  const showCopy = (draft: FileDraft | null) => draft && <div className="space-y-2">
    <p className="break-all text-xs">{draft.name}</p>
    <button className={btn} onClick={() => download(draft.name, draft.body, "text/html")}>Download prepared copy</button>
    <button className={`${btn} sm:ml-2`} disabled={busy || excelBusy} onClick={() => void exportExcel(draft)}>
      Download {draft.excelInput.kind} Excel
    </button>
  </div>;

  return <section className="space-y-3" aria-labelledby="icam-procedure-heading">
    <h2 id="icam-procedure-heading" className="text-lg font-semibold">iCAM reporting procedure</h2>
    <p className="text-sm text-slate-300">Follow the worksheet in order. This makes browser-local drafts, never writes to the facility drive, and does not send email. Changes clear dependent work; downloaded copies are not changed.</p>
    <p className="text-sm text-slate-300">Reporting Excel downloads now follow the supplied Chart Update layout: gray chart panels, pink headings, overview, quarterly, multiyear and individual-monitor pages, plus all calculation and source-row audit sheets. Charts are fresh embedded pictures, not editable Excel charts; regenerate the download after data changes. Existing monitor labels are retained; no NF identity, old history or site limit is assumed. Download each reporting Excel copy before preparing the attachment manifest to include it in that set.</p>
    {excelBusy && <p role="status" className="text-sm">Preparing Excel workbook…</p>}
    {excelError && <p role="alert" className="text-sm text-red-300">{excelError}</p>}
    <ol className="space-y-3">
      {step(0, rowsReviewed, true, <>
        <label className="flex flex-wrap items-center gap-2 text-sm">Reporting week ends <input className={input} type="date" value={end} onChange={e => setEnd(e.target.value)} /></label>
        <p className="text-sm text-slate-300">{start ? `${start} through ${end}, newest day first.` : "Choose a valid reporting week end."} Boundaries are inclusive and use source-clock dates. CSV uses the date written in each timestamp and record numbers including the header, not worksheet rows.</p>
        {!sources.length && <p className="text-sm text-amber-200">Open and assign a monitor file above, or load the labeled synthetic fixture.</p>}
        {overlaps.length > 0 && <p className="text-sm text-amber-200">Resolve overlapping monitor-days by removing a source: {overlaps.join(", ")}.</p>}
        {days.length > 0 && renderRanges(days)}
        {days.length > 0 && !days.some(d => d.bounds) && <p className="text-sm text-amber-200">No measurements overlap these dates. Check the workbook assignment and week end.</p>}
        <div className="flex flex-wrap gap-2">
          <button className={btn} disabled={!canReview || rowsReviewed} onClick={() => setRowsReviewed(true)}>Confirm seven-day row worksheet</button>
          {rowsReviewed && <button className={btn} onClick={() => download(`iCAM-Row-Worksheet_${start}_through_${end}_${crypto.randomUUID()}.csv`, worksheetCsv(days, selections), "text/csv")}>Download row worksheet</button>}
        </div>
      </>)}
      {step(1, !!means && numericMeans, rowsReviewed, <>
        <p className="text-sm text-slate-300">Mean = sum of finite numeric values ÷ numeric count, independently per channel and per monitor/location. Zeros and negatives count. Blanks, invalid values, excluded records and rows outside the reviewed range do not. Non-measurement rows are not sampled. F4 makes an Excel reference absolute; it does not calculate a mean.</p>
        <p className="text-sm text-slate-300">Procedure calculation workbook: alpha <code>$E</code>, beta <code>$J</code>. These are not vendor-export positions.</p>
        {sources.map(s => <p key={s.sha256} className="break-words text-xs text-slate-300">{s.name} ({s.provenance}) · Alpha: {s.alphaField} · Beta: {s.betaField} · Units: {s.units} · Clock: {s.clock}</p>)}
        <button className={btn} disabled={!rowsReviewed || !!means} onClick={() => setMeans(calculateReviewedDays(days, selections))}>Calculate reviewed daily means</button>
        <button className={`${btn} sm:ml-2`} disabled={!numericMeans || busy || excelBusy} onClick={() => void exportExcel()}>Download calculations (Excel)</button>
        {means && !numericMeans && <p className="text-sm text-amber-200">No usable numeric values in the reviewed ranges. Change the input or row ranges.</p>}
        {means && <div className="max-h-80 overflow-auto rounded border border-[#16324a]"><table className="w-full min-w-[720px] text-left text-xs">
          <thead className="sticky top-0 bg-[#102638]"><tr>{["Date / monitor / location", "Alpha mean / sample counts", "Beta mean / sample counts", "Row audit"].map(h => <th scope="col" className="p-2" key={h}>{h}</th>)}</tr></thead>
          <tbody>{means.map(r => <tr key={JSON.stringify([r.date, r.monitor, r.location, r.source.sha256])} className="border-t border-[#16324a]">
            <td className="p-2">{r.date} · {r.monitor} · {r.location}</td>
            {[r.alpha, r.beta].map((a, i) => <td key={i} className="p-2">{a.mean?.toPrecision(7) ?? "No mean"} · {a.count} numeric · {a.blanks} blank · {a.invalid} invalid</td>)}
            <td className="p-2"><details><summary>{r.range.first}–{r.range.last} inclusive · {r.selectedRows.length} selected · {r.excludedRows.length} excluded · {r.outsideRange} outside</summary>
              <p className="max-w-sm break-words">Alpha included: {r.alpha.sourceRows.join(", ") || "none"}<br/>Beta included: {r.beta.sourceRows.join(", ") || "none"}<br/>Excluded: {r.excludedRows.join(", ") || "none"}</p>
            </details></td>
          </tr>)}</tbody>
        </table></div>}
      </>)}
      {step(2, charts, numericMeans, <>
        <label className="flex flex-wrap items-center gap-2 text-sm">Project start date (optional) <input className={input} type="date" value={projectStart} onChange={e => { setProjectStart(e.target.value); invalidateCopies(); }} /></label>
        {projectStart && !validProject && <p className="text-sm text-amber-200">Project start must be a valid date on or before the week end.</p>}
        <button className={btn} disabled={!numericMeans || charts || (!!projectStart && !validProject)} onClick={() => setCharts(true)}>Prepare available draft chart views</button>
        {charts && <>
          <div className="flex flex-wrap gap-2">{views.map((v, index) => <button className={btn} aria-pressed={index === view} key={v.label} onClick={() => { setView(index); setTrace(0); }}>{v.label}</button>)}</div>
          <p className="text-sm">{currentView.label}: {currentView.start} through {end}. Actual: {coverage(currentView.rows)}.</p>
          <p className="text-sm text-amber-200">{currentView.gap} Draft preview only.</p>
          {!!traces.length && <label className="flex flex-wrap items-center gap-2 text-sm">Monitor and location <select className={`${input} max-w-full`} value={trace < traces.length ? trace : 0} onChange={e => setTrace(Number(e.target.value))}>
            {traces.map(([r], i) => <option value={i} key={i}>{r.monitor} · {r.location} · {r.source.units}</option>)}
          </select></label>}
          {displayedTrace && <div className="max-w-3xl overflow-x-auto [&_svg]:h-auto [&_svg]:w-full" dangerouslySetInnerHTML={{ __html: chartFor(displayedTrace, renderChart, currentView.start, end) }} />}
        </>}
      </>)}
      {step(3, !!chartCopy, charts, <>
        <p className="text-sm text-slate-300">Make a separate dated HTML copy of the available draft chart views. A new copy gets a unique suffix; existing files are never opened or overwritten by this action.</p>
        <button className={btn} disabled={!charts || !!chartCopy} onClick={() => setChartCopy(makeCopy("Chart-Updates", start, end, views, means ?? []))}>Prepare dated Chart Updates copy</button>
        {showCopy(chartCopy)}
      </>)}
      {step(4, !!johnston, !!chartCopy, <>
        <p className="text-sm text-slate-300">One calendar day behind Chart Updates: {lagStart && lagEnd ? `${lagStart} through ${lagEnd} instead of ${start} through ${end}` : "choose a reporting week first"}. No timestamps are shifted or DST rules assumed.</p>
        {chartCopy && <>
          <p className="text-sm text-slate-300">Review the additional first day for this earlier window. Missing source data stays missing; this is not the facility's Johnston template.</p>
          {renderRanges(priorDays, true)}
          {lagOverlaps.length > 0 && <p className="text-sm text-amber-200">Remove overlapping sources for {lagOverlaps.join(", ")}.</p>}
          {priorDays.some(d => !d.bounds) && <p className="text-sm text-amber-200">Some monitor sources lack the additional day. Assign a broader date range or leave the gap visible in this draft.</p>}
          <button className={btn} disabled={lagReviewed || !!lagOverlaps.length || !priorDays.every(d => validRowRange(d, range(d)))} onClick={() => setLagReviewed(true)}>Confirm lagged source rows and gaps</button>
          {lagReviewed && <p className="text-sm">Actual lagged coverage: {coverage(lagRows)}.</p>}
          {lagReviewed && !lagRows.some(hasMean) && <p className="text-sm text-amber-200">No numeric means in the lagged window. Add source data before preparing this copy.</p>}
        </>}
        <button className={btn} disabled={!chartCopy || !lagReviewed || !lagRows.some(hasMean) || !!johnston}
          onClick={() => setJohnston(makeCopy("Johnston-Weekly-Data", lagStart, lagEnd, [{ label: "Lagged weekly charts", start: lagStart, rows: lagRows, gap: "Available reviewed data only. Facility template not supplied." }], lagRows))}>Prepare Johnston Weekly Data copy</button>
        {showCopy(johnston)}
      </>)}
      {step(5, !!manifest, !!johnston, <>
        <p className="text-sm text-slate-300">Both prepared files are required. The manifest separates the two attachment sets for human review; no recipient list, email draft or dispatch is created.</p>
        <button className={btn} disabled={!chartCopy || !johnston || !!manifest} onClick={() => {
          if (!chartCopy || !johnston) return;
          setManifest({
            name: outputName("Attachment-Review", start, end, crypto.randomUUID(), "json"),
            body: JSON.stringify({ status: "SANDBOX DRAFT — human review required", approved: false, dispatched: false,
              sets: [
                { name: "Chart Updates", attachments: [chartCopy.name, ...(chartCopy.excel ? [chartCopy.excel.name] : [])], period: [start, end], coverage: chartCopy.coverage },
                { name: "Johnston Weekly Data", attachments: [johnston.name, ...(johnston.excel ? [johnston.excel.name] : [])], period: [lagStart, lagEnd], coverage: johnston.coverage, lagDays: 1 },
              ], sourceProvenance: [...new Set(sources.map(s => s.provenance))], pending: ["Facility templates", "Independent review"] }, null, 2),
          });
        }}>Prepare two attachment sets for review</button>
        {manifest && <div className="space-y-2">
          <ul className="space-y-1 break-all text-xs"><li>Set 1 · Chart Updates: {chartCopy?.name}{chartCopy?.excel && ` + ${chartCopy.excel.name}`}</li><li>Set 2 · Johnston Weekly Data: {johnston?.name}{johnston?.excel && ` + ${johnston.excel.name}`}</li></ul>
          <button className={btn} onClick={() => download(manifest.name, manifest.body, "application/json")}>Download attachment review manifest</button>
        </div>}
      </>)}
    </ol>
  </section>;
}
