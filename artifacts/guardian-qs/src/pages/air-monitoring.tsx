import { useEffect, useMemo, useRef, useState } from "react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AlertTriangle, ArrowRight, Atom, Download, FileJson, FileUp, Image as ImageIcon, RotateCcw, Save, ShieldAlert, Trash2 } from "lucide-react";
import AirUploadHistory from "@/components/AirUploadHistory";
import { useAuth } from "@/lib/authContext";
import { saveAirDraft, sha256Hex, type AirUploadRecord } from "@/lib/air-project-api";
import {
  AIR_DEFAULT_CONFIG, AIR_HEADERS, AIR_MONITORS, exportAirCsv, parseAirCsv, periodAirSummary, summarizeAir, syntheticAirCsv, validateAirConfig,
  type AirConfig, type AirReading, type AirSummary,
} from "@/lib/air-monitoring";
import SiteMeta from "@/components/SiteMeta";
import { airChartPng, downloadAirChartBlob } from "@/lib/air-chart-download";
import IcamWorkbookIntake, { type IcamApplied } from "@/components/IcamWorkbookIntake";
import { ICAM_XLSX_LIMIT } from "@/lib/icam-workbook";
import IcamProcedure from "@/components/IcamProcedure";
import type { ProcedureSource } from "@/lib/icam-procedure";

const CONFIG_KEY = "gp-air-sandbox-config";
const ZONES = ["America/New_York", "America/Chicago", "UTC"];
const ALPHA = "#61A9BD", BETA = "#CED14E";
type Source = { name: string; provenance: "synthetic" | "imported"; sha256: string; bytes: number; file?: File } | null;
type RawContext = {
  serial: string; sheet: string; alphaField: string; betaField: string; assignment: IcamApplied["assignment"];
  clockBasis: string; parsedSamples: number; selectedSamples: number; configurationRows: number;
  events: IcamApplied["workbook"]["events"];
};

const sci = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : v.toExponential(3));
const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
async function sha256(bytes: ArrayBuffer) {
  const d = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, "0")).join("");
}
function days(start: string, end: string) {
  const out: string[] = []; if (!start || !end || start > end) return out;
  if (Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`) > 365 * 86400000) return out;
  for (let t = Date.parse(`${start}T00:00:00Z`); t <= Date.parse(`${end}T00:00:00Z`); t += 86400000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}
function download(name: string, body: string | ArrayBuffer, type: string) {
  const url = URL.createObjectURL(new Blob([body], { type })); const a = document.createElement("a");
  a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 500);
}
function loadConfig(key = CONFIG_KEY, defaults: AirConfig = AIR_DEFAULT_CONFIG): AirConfig {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = sessionStorage.getItem(key);
    const candidate = { ...defaults, ...(raw ? JSON.parse(raw) : {}), ...(params.get("projectName") ? { projectName: params.get("projectName")!.slice(0, 160) } : {}) };
    validateAirConfig(candidate);
    return candidate;
  } catch { /* Invalid stored settings are not authoritative. Use documented defaults. */ }
  return defaults;
}

function buildSvg(o: { mark?: string; units?: string; dates: string[]; series: { name: string; color: string; values: (number | null)[] }[]; title: string; meta: string[]; ref: number | null }) {
  const W = 960, H = 760, L = 90, R = 30, T = 130, B = 320, pw = W - L - R, ph = H - T - B;
  const all = o.series.flatMap(s => s.values).filter((v): v is number => v !== null && Number.isFinite(v));
  if (o.ref !== null) all.push(o.ref);
  let lo = all.length ? Math.min(...all, 0) : 0, hi = all.length ? Math.max(...all, 0) : 1; if (hi === lo) hi = lo + 1;
  const pad = (hi - lo) * 0.08; lo -= pad; hi += pad;
  const x = (i: number) => L + (o.dates.length <= 1 ? pw / 2 : (i * pw) / (o.dates.length - 1));
  const y = (v: number) => T + ph - ((v - lo) / (hi - lo)) * ph;
  const parts: string[] = [];
  for (let k = 0; k <= 4; k++) { const v = lo + ((hi - lo) * k) / 4; parts.push(`<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#1e3a52"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end" font-size="11" fill="#9fb3c8">${esc(v.toExponential(2))}</text>`); }
  if (lo < 0 && hi > 0) parts.push(`<line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#5b7a96" stroke-dasharray="2 3"/>`);
  o.dates.forEach((d, i) => {
    if (i % Math.max(1, Math.ceil(o.dates.length / 12)) === 0 || i === o.dates.length - 1)
      parts.push(`<text x="${x(i)}" y="${T + ph + 18}" text-anchor="middle" font-size="11" fill="#9fb3c8">${esc(d.slice(5))}</text>`);
  });
  if (o.ref !== null) parts.push(`<line x1="${L}" x2="${W - R}" y1="${y(o.ref)}" y2="${y(o.ref)}" stroke="#ef4444" stroke-dasharray="6 4"/><text x="${W - R}" y="${y(o.ref) - 5}" text-anchor="end" font-size="11" fill="#ef4444">Unapproved reference ${esc(o.ref.toExponential(2))} (not a regulatory limit)</text>`);
  o.series.forEach((s, si) => {
    let d = ""; let pen = false;
    s.values.forEach((v, i) => { if (v === null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)} `; pen = true; parts.push(`<circle cx="${x(i)}" cy="${y(v)}" r="3" fill="${s.color}"/>`); });
    if (d) parts.push(`<path d="${d}" fill="none" stroke="${s.color}" stroke-width="2"/>`);
    parts.push(`<rect x="${L + si * 200}" y="${T - 22}" width="12" height="3" fill="${s.color}"/><text x="${L + si * 200 + 18}" y="${T - 17}" font-size="12" fill="#e2e8f0">${esc(s.name)}</text>`);
  });
  if (!all.length) parts.push(`<text x="${W / 2}" y="${T + ph / 2}" text-anchor="middle" font-size="14" fill="#9fb3c8">No reported values for this selection</text>`);
  const wrap = (s: string, n: number) => s.match(new RegExp(`.{1,${n}}`, "g")) ?? [""];
  const meta = o.meta.flatMap(m => wrap(m, 110)).map((m, i) => `<text x="${L}" y="${T + ph + 44 + i * 15}" font-size="11" fill="#9fb3c8">${esc(m)}</text>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="monospace">
<rect width="${W}" height="${H}" fill="#06111d"/>
<text x="${W / 2}" y="${H / 2}" text-anchor="middle" font-size="64" fill="#F2A900" opacity="0.07" transform="rotate(-18 ${W / 2} ${H / 2})">${o.mark ?? "SANDBOX DRAFT - UNAPPROVED"}</text>
<title>${esc(o.title)}</title>
${wrap(o.title, 100).map((line, i) => `<text x="${L}" y="${25 + i * 16}" font-size="13" fill="#f8fafc">${esc(line)}</text>`).join("")}
<text x="${L}" y="86" font-size="12" fill="#F2A900">${o.mark ?? "SANDBOX DRAFT - UNAPPROVED"} - not a compliance record or independent approval - y axis: daily mean, ${esc(o.units ?? "DAC-h")}</text>
${parts.join("\n")}
${meta}
</svg>`;
}

export default function AirMonitoringPage({ projectId }: { projectId?: number } = {}) {
  const projectMode = projectId !== undefined;
  const configKey = projectMode ? `gp-air-project-config-${projectId}` : CONFIG_KEY;
  const defaults = useMemo(() => projectMode ? { ...AIR_DEFAULT_CONFIG, projectName: `Nuclear air monitoring · project ${projectId}` } : AIR_DEFAULT_CONFIG, [projectId, projectMode]);
  const MARK = projectMode ? "PROJECT DRAFT - UNAPPROVED" : "SANDBOX DRAFT - UNAPPROVED";
  const [historyEpoch, setHistoryEpoch] = useState(0);
  const { userId, userEmail } = useAuth();
  const identity = `${userId || userEmail || "anonymous"}|${projectId ?? "sandbox"}`;
  const scope = useRef(0);
  const lastIdentity = useRef(identity);
  useEffect(() => () => { scope.current++; }, []);
  const urlLabel = useMemo(() => new URLSearchParams(window.location.search).get("projectId"), []);
  const projectLabel = projectMode ? String(projectId) : urlLabel;
  const [config, setConfig] = useState<AirConfig>(() => loadConfig(configKey, defaults));
  const [openFile, setOpenFile] = useState<File | null>(null);
  const [reopened, setReopened] = useState<AirUploadRecord | null>(null);
  const [saveState, setSaveState] = useState<{ kind: "idle" | "saving" | "error" | "saved"; text?: string; fingerprint?: string }>({ kind: "idle" });
  const [refText, setRefText] = useState(config.referenceLimit === null ? "" : String(config.referenceLimit));
  const [source, setSource] = useState<Source>(null);
  const [readings, setReadings] = useState<AirReading[]>([]);
  const [rawContext, setRawContext] = useState<RawContext | null>(null);
  const [rawEpoch, setRawEpoch] = useState(0);
  const [procedureEpoch, resetProcedure] = useState(0);
  const [weekEnd, setWeekEnd] = useState(config.endDate);
  const [retainedSources, setRetainedSources] = useState<ProcedureSource[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [chartExporting, setChartExporting] = useState(false);
  const [chartExportError, setChartExportError] = useState<string | null>(null);
  const [channels, setChannels] = useState({ alpha: true, beta: true });
  const [loc, setLoc] = useState("");
  const [monitor, setMonitor] = useState(AIR_MONITORS[0]);
  const [drill, setDrill] = useState<AirSummary | null>(null);
  const [note, setNote] = useState("");
  const [ack, setAck] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const intakeSequence = useRef(0);

  useEffect(() => { document.title = projectMode ? "Nuclear Air Monitoring Project Draft | Guardian Posse" : "Nuclear Air Monitoring Sandbox | Guardian Posse"; }, [projectMode]);
  useEffect(() => { try { sessionStorage.setItem(configKey, JSON.stringify(config)); } catch { /* ignore */ } }, [config, configKey]);

  useEffect(() => {
    if (lastIdentity.current === identity) return;
    lastIdentity.current = identity; scope.current++;
    setChartExporting(false); setChartExportError(null);
    if (!projectMode) return;
    intakeSequence.current++;
    try { sessionStorage.removeItem(configKey); } catch { /* ignore */ }
    setBusy(false); setReadings([]); setSource(null); setRawContext(null); setAck(null); setDrill(null); setError(null); setNote("");
    setOpenFile(null); setReopened(null); setSaveState({ kind: "idle" }); setConfig(defaults);
    setRefText(AIR_DEFAULT_CONFIG.referenceLimit === null ? "" : String(AIR_DEFAULT_CONFIG.referenceLimit)); setRawEpoch(v => v + 1);
    /* eslint-disable-next-line react-hooks/exhaustive-deps */
  }, [identity]);

  const ingest = async (name: string, provenance: "synthetic" | "imported", bytes: ArrayBuffer, sequence = ++intakeSequence.current) => {
    if (sequence !== intakeSequence.current) return;
    setBusy(true); setError(null); setDrill(null); setAck(null); setReadings([]); setSource(null); setRawContext(null); setRawEpoch(v => v + 1);
    try {
      if (bytes.byteLength > ICAM_XLSX_LIMIT) throw new Error("iCAM intake limit is 50 MB per file.");
      const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      const hash = await sha256(bytes);
      const rows = parseAirCsv(text);
      if (sequence !== intakeSequence.current) return;
      setReadings(rows); setSource({ name, provenance, sha256: hash, bytes: bytes.byteLength });
      setRetainedSources([]);
      if (provenance === "synthetic") setWeekEnd(AIR_DEFAULT_CONFIG.endDate);
      resetProcedure(v => v + 1);
    } catch (e) {
      if (sequence !== intakeSequence.current) return;
      setReadings([]); setSource(null); setError(e instanceof Error ? e.message : "Could not read file.");
    } finally { if (sequence === intakeSequence.current) setBusy(false); }
  };
  const loadSynthetic = () => ingest("synthetic-icam-fixture.csv", "synthetic", new TextEncoder().encode(syntheticAirCsv()).buffer as ArrayBuffer);
  useEffect(() => { if (!projectMode) void loadSynthetic(); return () => { intakeSequence.current++; }; /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (/\.xlsx$/i.test(f.name)) {
      startRawImport(); setOpenFile(f);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const sequence = ++intakeSequence.current;
    setBusy(true); setAck(null); setDrill(null); setReadings([]); setSource(null); setError(null); setRawContext(null); setRawEpoch(v => v + 1);
    try {
      if (f.size > ICAM_XLSX_LIMIT) throw new Error("iCAM intake limit is 50 MB per file.");
      if (!/\.csv$/i.test(f.name)) throw new Error("Select an original .xlsx workbook or a normalized .csv file.");
      await ingest(f.name, "imported", await f.arrayBuffer(), sequence);
    } catch (e) {
      if (sequence === intakeSequence.current) setError(e instanceof Error ? e.message : "Could not read file.");
    } finally {
      if (sequence === intakeSequence.current) setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const fingerprint = JSON.stringify([config, source?.sha256 ?? null, rawContext?.assignment ?? null]);
  const startRawImport = () => {
    intakeSequence.current++; setBusy(false); setReadings([]); setSource(null); setRawContext(null); setAck(null); setDrill(null); setError(null);
    resetProcedure(v => v + 1);
    if (saveState.kind !== "saving") setSaveState({ kind: "idle" });
  };
  const applyRaw = ({ workbook, assignment, readings: rows, file }: IcamApplied) => {
    startRawImport();
    if (!projectMode) {
      setRetainedSources(saved => saved.filter(s => s.sha256 !== workbook.sha256));
      if (!retainedSources.length) setWeekEnd(assignment.endDate);
    }
    setReadings(rows);
    setSource({ name: workbook.filename, provenance: "imported", sha256: workbook.sha256, bytes: workbook.bytes, file });
    setRawContext({
      serial: workbook.serial, sheet: workbook.sheet, alphaField: assignment.alphaField === "ctAlpha" ? "CT Alpha Reading" : "LT Alpha Reading",
      betaField: "CT Beta Reading", assignment, clockBasis: "Eastern (operator-confirmed); instrument dates as recorded; DST convention and UTC offsets unverified; no UTC conversion",
      parsedSamples: workbook.samples.length, selectedSamples: rows.length, configurationRows: workbook.configurationRows,
      events: workbook.events,
    });
    setConfig(c => ({ ...c, method: "sample", startDate: assignment.startDate, endDate: assignment.endDate }));
  };
  const updateConfig = (patch: Partial<AirConfig>) => {
    setConfig(c => ({ ...c, ...patch })); setAck(null); setDrill(null);
    if (!projectMode && ("startDate" in patch || "endDate" in patch)) {
      if (patch.endDate !== undefined) setWeekEnd(patch.endDate);
      resetProcedure(v => v + 1);
    }
  };

  const workingSource = useMemo<ProcedureSource | null>(() => source ? {
    name: source.name, sha256: source.sha256, provenance: source.provenance, rows: readings,
    alphaField: rawContext?.alphaField ?? "Normalized CSV alpha",
    betaField: rawContext?.betaField ?? "Normalized CSV beta",
    units: rawContext ? "DACh (vendor label; no conversion)" : "DAC-h (normalized CSV label)",
    clock: rawContext?.clockBasis ?? "Date written in the CSV timestamp (source offset retained)",
    building: rawContext?.assignment.building,
  } : null, [source, readings, rawContext]);
  const procedureSources = useMemo(() => [
    ...retainedSources.filter(s => s.sha256 !== workingSource?.sha256),
    ...(workingSource ? [workingSource] : []),
  ], [retainedSources, workingSource]);

  const { daily, summaryError } = useMemo(() => {
    try { return { daily: summarizeAir(readings, config), summaryError: null as string | null }; }
    catch (e) { return { daily: [] as AirSummary[], summaryError: e instanceof Error ? e.message : "Invalid configuration." }; }
  }, [readings, config]);
  const period = useMemo(() => periodAirSummary(daily), [daily]);
  const locations = useMemo(() => [...new Set(daily.map(d => d.location))].sort(), [daily]);
  const activeLoc = locations.includes(loc) ? loc : locations[0] ?? "";
  const dates = useMemo(() => days(config.startDate, config.endDate), [config.startDate, config.endDate]);
  const chartData = useMemo(() => dates.map(date => {
    const r = daily.find(d => d.date === date && d.location === activeLoc);
    return { date, alpha: r?.alpha ?? null, beta: r?.beta ?? null };
  }), [dates, daily, activeLoc]);

  const roster = useMemo(() => (projectMode ? AIR_MONITORS.filter(id => readings.some(r => r.monitorId === id)) : AIR_MONITORS).map(id => {
    const rows = readings.filter(r => r.monitorId === id).sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
    const segs: { location: string; from: string; to: string; rows: number }[] = [];
    for (const r of rows) {
      const last = segs[segs.length - 1];
      if (last && last.location === r.location) { last.to = r.timestamp; last.rows++; }
      else segs.push({ location: r.location, from: r.timestamp, to: r.timestamp, rows: 1 });
    }
    return { id, rows, segs, excluded: rows.filter(r => r.quality === "excluded").length };
  }), [readings, projectMode]);
  const activeMonitor = roster.some(r => r.id === monitor) ? monitor : roster[0]?.id ?? monitor;

  const observations = useMemo(() => {
    const o: { level: "warn" | "info"; text: string }[] = [];
    if (rawContext) {
      o.push({ level: "warn", text: `Raw iCAM serial ${rawContext.serial}: ${rawContext.alphaField} and CT Beta Reading. Instrument-clock daily sample means are trial calculations; original chart equivalence is unconfirmed.` });
      o.push({ level: "warn", text: `${rawContext.events.filter(e => e.date >= config.startDate && e.date <= config.endDate).length} operational events in report dates; quality effects need review. No alarm, fault or calibration result automatically excludes nearby measurements.` });
      o.push({ level: "info", text: "Duration and coverage are unknown for point samples. Logging cadence is not measurement duration." });
    }
    const absent = roster.filter(r => !r.rows.length).map(r => r.id);
    if (!projectMode && absent.length) o.push({ level: "warn", text: `${absent.length} of ${roster.length} monitors absent from source: ${absent.join(", ")}.` });
    for (const r of roster) if (r.segs.length > 1) o.push({ level: "warn", text: `${r.id} relocated ${r.segs.length - 1} time(s): ${r.segs.map(s => s.location).join(" to ")}. Each location is summarized separately.` });
    for (const l of locations) {
      const have = new Set(daily.filter(d => d.location === l).map(d => d.date));
      const miss = dates.filter(d => !have.has(d));
      if (miss.length && miss.length < dates.length) o.push({ level: "warn", text: `${l}: no data on ${miss.join(", ")}; period mean uses ${have.size} day(s).` });
    }
    for (const d of daily) if (d.flags.some(f => f.startsWith("Partial monitor-day"))) o.push({ level: "warn", text: `${d.date} ${d.location}: partial monitor-day; inspect gaps, exclusions or relocation. ${d.minutes.toFixed(0)} valid monitor-minutes (not unique location coverage).` });
    if (readings.length && !daily.length) o.push({ level: "warn", text: "No source intervals overlap this report period. No means can be calculated." });
    const ex = daily.reduce((s, d) => s + d.excluded, 0); if (ex) o.push({ level: "info", text: `${ex} excluded interval segment(s) omitted from means; source rows retained for inspection.` });
    const neg = daily.filter(d => d.flags.includes("Negative reported values retained")).length; if (neg) o.push({ level: "info", text: `${neg} daily group(s) contain negative reported values; retained unclipped in means.` });
    const mc = daily.filter(d => d.flags.includes("Missing channel values")).length; if (mc) o.push({ level: "warn", text: `${mc} daily group(s) have rows missing alpha or beta.` });
    const above = daily.filter(d => d.flags.some(f => f.startsWith("Above"))).length; if (above) o.push({ level: "warn", text: `${above} daily mean(s) exceed the configured unapproved reference; review required, not a compliance finding.` });
    if (!o.length && readings.length) o.push({ level: "info", text: "No rule-based observations for this selection." });
    return o;
  }, [roster, locations, daily, dates, readings.length, rawContext, config.startDate, config.endDate, projectMode]);

  const ackValid = ack !== null && ack === fingerprint;
  const reviewState = ackValid ? { status: "local-acknowledgement", note, approved: false, identityVerified: false } : { status: "none", approved: false, identityVerified: false };
  const stamp = () => new Date().toISOString().replace(/[:.]/g, "-");

  const chartSvg = () => {
    const series = [
      ...(channels.alpha ? [{ name: "Alpha daily mean", color: ALPHA, values: chartData.map(d => d.alpha) }] : []),
      ...(channels.beta ? [{ name: "Beta daily mean", color: BETA, values: chartData.map(d => d.beta) }] : []),
    ];
    return buildSvg({
      mark: MARK, dates, series, ref: config.referenceLimit, title: `${config.projectName} - ${activeLoc || "no location"}`,
      meta: [`Source: ${source?.name ?? "none"} (${source?.provenance ?? "n/a"}) SHA-256 ${source?.sha256 ?? "n/a"}`,
        `Period ${config.startDate} to ${config.endDate} ${rawContext ? "Eastern instrument clock as recorded; DST/UTC offsets unverified" : config.timeZone}; method: ${config.method}-weighted; gaps are missing days, not zero.`,
        ...(rawContext ? [`Source serial ${rawContext.serial}; ${rawContext.alphaField}; ${rawContext.betaField}; location assignment is operator-entered and unverified.`] : []),
        `Project context label: ${projectLabel ?? "none"} - Review: ${reviewState.status} (not approval) - Generated ${new Date().toISOString()}`,
        projectMode ? "Pending: original chart equivalence, approved averaging basis, instrument clock DST/UTC convention, calibration, site limits, independent review." : "Pending: original chart equivalence, approved averaging basis, clock timezone, calibration, site limits, independent review, durable storage."],
    });
  };
  const canExportChart = !!source && daily.length > 0 && !!activeLoc && (channels.alpha || channels.beta) && !summaryError && !busy;
  const exportSvg = () => {
    if (canExportChart) download(`air-chart-${stamp()}.svg`, chartSvg(), "image/svg+xml");
  };
  const exportPng = async () => {
    if (!canExportChart || chartExporting) return;
    const myScope = scope.current;
    const filename = `air-chart-${stamp()}.png`;
    setChartExportError(null);
    setChartExporting(true);
    try {
      const blob = await airChartPng(chartSvg());
      if (myScope === scope.current) downloadAirChartBlob(filename, blob);
    } catch (e) {
      if (myScope === scope.current) setChartExportError(e instanceof Error ? e.message : "Chart download failed. Try the SVG download.");
    } finally {
      if (myScope === scope.current) setChartExporting(false);
    }
  };
  const exportJson = () => download(`air-evidence-${stamp()}.json`, JSON.stringify({
    kind: projectMode ? "guardian-posse-air-monitoring-project-draft" : "guardian-posse-air-monitoring-sandbox-evidence", status: MARK, independentApproval: false, signature: null, release: null,
    generatedAt: new Date().toISOString(), projectContextLabel: projectLabel,
    source: source && { filename: source.name, provenance: source.provenance, sha256: source.sha256, bytes: source.bytes, rows: readings.length, retained: projectMode && saveState.kind === "saved" && saveState.fingerprint === fingerprint },
    config, rawImport: rawContext, daily, period, observations, review: reviewState,
    pending: ["Original chart equivalence", "Approved averaging basis", "Instrument clock DST convention and UTC offsets", "Calibration", "Site limits", "Independent review", ...(projectMode ? [] : ["Project durable storage"])],
  }, null, 2), "application/json");

  const canSave = projectMode && !!rawContext && !!source?.file && source.provenance === "imported" && !!rawContext.assignment.locationAttested
    && daily.length > 0 && !busy && !summaryError && saveState.kind !== "saving";
  const savedCurrent = saveState.kind === "saved" && saveState.fingerprint === fingerprint;
  const saveDraft = async () => {
    if (!canSave || !source?.file || !rawContext || projectId === undefined) return;
    const fp = fingerprint; const file = source.file; const declared = source.sha256; const myScope = scope.current;
    const live = () => myScope === scope.current;
    setSaveState({ kind: "saving", text: "Verifying source hash and uploading original bytes…" });
    try {
      const actual = await sha256Hex(await file.arrayBuffer());
      if (!live()) return;
      if (actual !== declared) throw new Error("Retained file no longer matches the previewed SHA-256. Re-open the workbook before saving.");
      const draftJson = JSON.stringify({
        version: 1, status: "unapproved", sourceSha256: declared, config, rawContext, daily, period,
        method: "equal-per-sample", generatedAt: new Date().toISOString(),
      });
      await saveAirDraft(projectId, file, declared, draftJson);
      if (!live()) return;
      setSaveState({ kind: "saved", fingerprint: fp, text: `Saved ${file.name} with its calculation draft. Retained as an unapproved project draft.` });
    } catch (e) {
      if (!live()) return;
      setSaveState({ kind: "error", text: `Save not confirmed. ${e instanceof Error ? e.message : "Save failed."} Check reloaded history before retrying: the server may have retained the file despite a lost response, or an interrupted transfer may have left staging bytes.` });
    } finally {
      if (live()) setHistoryEpoch(v => v + 1);
    }
  };
  const openSaved = (file: File, rec: AirUploadRecord) => {
    startRawImport(); setReopened(rec); setOpenFile(file); setRawEpoch(v => v + 1);
    document.querySelector("[data-testid=icam-workbook-intake]")?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  };
  const steps = [
    { label: "Raw file", done: !!rawContext, detail: rawContext ? `${source?.name} · serial ${rawContext.serial}` : "Open an original iCAM .xlsx" },
    { label: "Daily calculation table", done: daily.length > 0 && !!rawContext, detail: daily.length && rawContext ? `${daily.length} daily rows` : "Assign location and channel" },
    { label: "Chart", done: !!activeLoc && !!rawContext, detail: activeLoc && rawContext ? activeLoc : "Plotted from the table" },
  ];

  const card = "min-w-0 rounded-lg border border-[#16324a] bg-[#071827]/80 p-4";
  const btn = "inline-flex items-center gap-2 rounded-md border border-[#1f4a6a] bg-[#0b2236] px-3 py-2 text-sm hover:border-[#22D3EE] disabled:opacity-40";
  const inp = "w-full rounded-md border border-[#1f4a6a] bg-[#04101b] px-2 py-1.5 text-sm";

  return (
    <div className="workflow-content evidence-brand min-h-[100dvh] bg-[#040d17] text-slate-100">
      <SiteMeta title={projectMode ? "Nuclear Air Monitoring Project Draft | Guardian Posse" : "Nuclear Air Monitoring Sandbox | Guardian Posse"} description="Trial 13-iCAM weekly data intake, location-based daily averages, quality checks and traceable draft charts. Browser-only sandbox, not a compliance determination." path={projectMode ? `/projects/${projectId}/air-monitoring` : "/air-monitoring-sandbox"} />
      <div className="border-b border-[#F2A900]/40 bg-[repeating-linear-gradient(135deg,#F2A900_0_10px,#0b0b0b_10px_20px)] h-1.5" aria-hidden />
      <div className="mx-auto max-w-7xl space-y-5 px-4 py-6">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-xs uppercase tracking-[0.2em] text-[#F2A900]"><Atom className="h-4 w-4" /> Guardian Posse · Nuclear air monitoring</p>
            <h1 className="mt-1 text-2xl md:text-3xl font-semibold">iCAM daily average workspace</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-400">Weekly downloads from 13 continuous air monitors become traceable, location-based daily averages and draft charts. Screening only — never an automatic compliance determination.</p>
          </div>
          <div className="space-y-1 text-right text-xs">
            {projectMode ? <>
              <span data-testid="status-project" className="inline-block rounded border border-[#F2A900] px-2 py-1 font-mono text-[#F2A900]">PROJECT DRAFT · UNAPPROVED</span>
              <div data-testid="text-project-label" className="text-slate-400">Project <span className="font-mono">{projectId}</span> · private saved history · not independent approval</div>
            </> : <>
              <span data-testid="status-sandbox" className="inline-block rounded border border-[#F2A900] px-2 py-1 font-mono text-[#F2A900]">LOCAL SANDBOX · BROWSER MEMORY ONLY</span>
              <div data-testid="text-project-label" className="text-slate-400">Project context: {projectLabel ? <span className="font-mono">{projectLabel}</span> : "none"} (label only, not authorization or a saved record)</div>
            </>}
          </div>
        </header>

        <div className="flex gap-3 rounded-lg border border-[#F2A900]/40 bg-[#F2A900]/5 p-3 text-sm">
          <ShieldAlert className="h-5 w-5 shrink-0 text-[#F2A900]" />
          {projectMode
            ? <p data-testid="text-project-disclosure">Project workspace starts empty and never loads synthetic data. Files stay in this browser until you choose <strong>Save original + calculation draft</strong>; then the exact original bytes and an unapproved snapshot are retained privately. The daily table uses an <strong>unvalidated equal-per-sample trial method</strong>, not the original workbook formulas, which have not been supplied. Original-chart equivalence, clock timezone, calibration, site limits and independent review remain pending.</p>
            : <p>Not production custody or device integration. Raw iCAM Excel preview is available. Original-chart equivalence, approved averaging basis, clock timezone, calibration, site limits, independent review, and project durable storage remain pending. Readings and files are never uploaded or saved; only configuration persists for this browser session.</p>}
        </div>

        {projectMode && (
          <p className="rounded border border-cyan-800 bg-[#071827] p-3 text-sm text-slate-300" data-testid="text-monitor-workflow">
            Organize this project around any subset of monitors and buildings: a 3–4 monitor job, one building group, separate projects for 6 and 7 buildings, or the full fleet. Buildings and monitors are separate labels; one building may have multiple monitors. Open each monitor’s separate XLSX download (up to 50 MB per file), assign its monitor alias, building and location, then save its original + calculation draft before opening the next. The saved roster grows from this project’s files, with no required count. Charts show the currently assigned download, not a combined project report.
          </p>
        )}
        {projectMode && (
          <ol className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_auto_1fr] sm:items-stretch" data-testid="workflow-steps">
            {steps.map((st, i) => <li key={st.label} className="contents">
              <div className={`rounded-lg border p-3 ${st.done ? "border-[#22D3EE]/60 bg-[#22D3EE]/5" : "border-[#16324a] bg-[#071827]/80"}`} data-testid={`step-${i + 1}`}>
                <p className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#F2A900]">Step {i + 1}{st.done ? " · ready" : ""}</p>
                <p className="mt-0.5 text-sm font-semibold uppercase tracking-wider">{st.label}</p>
                <p className="mt-0.5 truncate text-xs text-slate-400">{st.detail}</p>
              </div>
              {i < 2 && <ArrowRight className="hidden h-4 w-4 self-center text-slate-500 sm:block" aria-hidden />}
            </li>)}
          </ol>
        )}

        {projectMode && reopened && <p className="rounded border border-[#22D3EE]/40 bg-[#22D3EE]/5 p-2 text-xs text-cyan-100" data-testid="text-reopened">Reopened saved original {reopened.filename} (SHA-256 verified against the record). Re-confirm alpha channel, location and dates below; nothing is admitted automatically.</p>}

        <IcamWorkbookIntake key={rawEpoch} onApply={applyRaw} onStart={startRawImport} fileToOpen={openFile} projectMode={projectMode}
          onAssignmentChange={projectMode ? undefined : hash => {
            if (workingSource?.sha256 === hash) startRawImport();
            if (retainedSources.some(s => s.sha256 === hash)) {
              setRetainedSources(saved => saved.filter(s => s.sha256 !== hash));
              resetProcedure(v => v + 1);
            }
          }} />

        <section className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className={card}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Source intake</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {!projectMode && <input ref={fileRef} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,.csv,text/csv" className="hidden" id="air-file" data-testid="input-file" onChange={e => onFile(e.target.files?.[0])} />}
              {!projectMode && <button className={btn} disabled={busy} onClick={() => fileRef.current?.click()} data-testid="button-upload"><FileUp className="h-4 w-4" /> Open XLSX / normalized CSV</button>}
              {!projectMode && <button className={btn} disabled={busy} onClick={loadSynthetic} data-testid="button-synthetic"><RotateCcw className="h-4 w-4" /> Reset to synthetic fixture</button>}
              <button className={btn} onClick={() => { startRawImport(); setRetainedSources([]); setOpenFile(null); setReopened(null); setRawEpoch(v => v + 1); }} data-testid="button-clear"><Trash2 className="h-4 w-4" /> Clear</button>
              {!projectMode && <button className={btn} onClick={() => download("icam-normalized-template.csv", `${AIR_HEADERS}\r\nICAM-01,Training north perimeter,2026-11-02T00:00:00-05:00,60,0.012,0.04,DAC-h,valid\r\n`, "text/csv")} data-testid="button-template"><Download className="h-4 w-4" /> CSV template</button>}
            </div>
            {projectMode ? <p className="mt-2 text-xs text-slate-400">Required: your original iCAM .xlsx workbook, up to 50 MB per monitor download, through the raw intake above. No CSV conversion or fallback data. A successful Save original + calculation draft retains the original and snapshot in project history across reloads; unsaved previews and later changes are not retained.</p> : <p className="mt-2 break-words text-xs text-slate-400">Original .xlsx or normalized .csv · max 50 MB per file. CSV header: <code className="break-all font-mono">{AIR_HEADERS}</code> · 50,000 CSV rows · unit DAC-h only. Sandbox previews are not saved; use a project workspace for persistent work.</p>}
            {error && <div role="alert" data-testid="text-error" className="mt-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-sm text-red-300">Rejected: {error} No fallback data was loaded.</div>}
            {source ? (
              <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm" data-testid="panel-source">
                <dt className="text-slate-500">File</dt><dd className="break-all">{source.name}</dd>
                <dt className="text-slate-500">Provenance</dt><dd>{source.provenance === "synthetic" ? <span className="text-[#F2A900]">SYNTHETIC fixture — not user data</span> : "Imported by operator (unverified)"}</dd>
                <dt className="text-slate-500">SHA-256</dt><dd className="break-all font-mono text-xs" data-testid="text-hash">{source.sha256}</dd>
                <dt className="text-slate-500">Size / rows</dt><dd className="font-mono text-xs">{source.bytes.toLocaleString()} bytes · {readings.length.toLocaleString()} rows</dd>
              </dl>
            ) : !error && <p className="mt-3 text-sm text-slate-400">No source loaded.</p>}
          </div>

          <div className={card}>
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Configuration</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-sm">
              <label className="col-span-2">Project name<input maxLength={160} className={inp} value={config.projectName} onChange={e => updateConfig({ projectName: e.target.value })} data-testid="input-project-name" /></label>
              <label>{rawContext ? "Raw clock: Eastern, as recorded" : "Time zone"}<select disabled={!!rawContext} className={inp} value={rawContext ? "America/New_York" : config.timeZone} onChange={e => updateConfig({ timeZone: e.target.value })} data-testid="select-timezone">{ZONES.map(z => <option key={z}>{z}</option>)}</select></label>
              <label>Averaging<select disabled={!!rawContext} className={inp} value={config.method} onChange={e => updateConfig({ method: e.target.value as AirConfig["method"] })} data-testid="select-method"><option value="duration">Duration-weighted</option><option value="sample">Equal per sample</option></select></label>
              <label>Start date<input type="date" className={inp} value={config.startDate} onChange={e => updateConfig({ startDate: e.target.value })} data-testid="input-start" /></label>
              <label>End date<input type="date" className={inp} value={config.endDate} onChange={e => updateConfig({ endDate: e.target.value })} data-testid="input-end" /></label>
              <label className="col-span-2">Unapproved reference (DAC-h, optional — not a regulatory limit)
                <input className={inp} value={refText} placeholder="blank = none" data-testid="input-reference" onChange={e => {
                  const v = e.target.value; setRefText(v);
                  const n = v.trim() === "" ? null : Number(v); updateConfig({ referenceLimit: n === null || Number.isFinite(n) ? n : NaN });
                }} /></label>
            </div>
            {summaryError && <p role="alert" className="mt-2 text-sm text-red-300" data-testid="text-config-error">{summaryError}</p>}
          </div>
        </section>

        {!projectMode && <>
          <section className={card} aria-label="Weekly source list">
            <h2 className="font-semibold">Weekly source list</h2>
            <p className="mt-1 text-sm text-slate-300">The active source is included automatically. Keep assigned XLSX sources in this tab to review several monitor downloads together. This does not save or upload the original.</p>
            {rawContext && workingSource && <button className={`${btn} mt-2`}
              disabled={retainedSources.length >= 13 || retainedSources.some(s => s.sha256 === workingSource.sha256)}
              onClick={() => setRetainedSources(saved => [...saved, workingSource])}>Keep this assignment for the next download</button>}
            {retainedSources.length >= 13 && <p className="mt-1 text-xs text-amber-200">Browser limit: 13 kept workbook assignments. Remove one before keeping another.</p>}
            {!!retainedSources.length && <ul className="mt-2 space-y-2 text-xs">{retainedSources.map(s =>
              <li className="flex flex-wrap items-center gap-2 break-all" key={s.sha256}>
                {s.rows[0]?.monitorId} · {s.name} · {s.rows[0]?.location}
                <button className={btn} aria-label={`Stop keeping ${s.name}`} onClick={() => {
                  setRetainedSources(saved => saved.filter(r => r.sha256 !== s.sha256));
                  resetProcedure(v => v + 1);
                }}>Stop keeping</button>
              </li>)}</ul>}
          </section>
          <IcamProcedure key={procedureEpoch} sources={procedureSources} end={weekEnd}
            setEnd={date => { setWeekEnd(date); resetProcedure(v => v + 1); }} busy={busy}
            renderChart={buildSvg} download={download} />
          <h2 className="border-t border-[#16324a] pt-4 text-lg font-semibold">Current-source diagnostics</h2>
          <p className="text-sm text-slate-400">The previews below are exploratory and use the configuration above, not the reviewed worksheet. They do not unlock any reporting step or attachment.</p>
        </>}
        <section className={card}>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">{projectMode ? "Monitors in the current download" : "Monitor roster (13 iCAMs)"}</h2>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {roster.map(r => (
              <button key={r.id} onClick={() => setMonitor(r.id)} data-testid={`button-monitor-${r.id}`}
                className={`rounded-md border p-2 text-left text-xs ${activeMonitor === r.id ? "border-[#22D3EE] bg-[#22D3EE]/10" : "border-[#16324a]"}`}>
                <div className="font-mono font-bold">{r.id}</div>
                <div className={r.rows.length ? "text-slate-400" : "text-red-300"}>{r.rows.length ? `${r.rows.length} rows` : "ABSENT"}</div>
                {r.segs.length > 1 && <div className="text-[#F2A900]">{r.segs.length - 1} relocation</div>}
              </button>
            ))}
          </div>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm" data-testid="table-history">
              <thead><tr><th className="p-2 text-left">{activeMonitor} location</th><th className="p-2 text-left">First interval</th><th className="p-2 text-left">Last interval</th><th className="p-2 text-right">Rows</th></tr></thead>
              <tbody>{roster.find(r => r.id === activeMonitor)?.segs.map((s, i) => <tr key={i}><td className="p-2">{s.location}</td><td className="p-2 font-mono text-xs">{s.from}</td><td className="p-2 font-mono text-xs">{s.to}</td><td className="p-2 text-right font-mono">{s.rows}</td></tr>)}
                {!roster.find(r => r.id === activeMonitor)?.segs.length && <tr><td colSpan={4} className="p-3 text-slate-500">No rows for this monitor in the current source.</td></tr>}</tbody>
            </table>
          </div>
        </section>

        <section className="grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          <div className={card}>
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Daily summaries</h2>
              <button className={btn} disabled={!daily.length || !source || busy || !!summaryError} onClick={() => download(`air-daily-${stamp()}.csv`, exportAirCsv(daily, { config, sha256: source!.sha256, provenance: source!.provenance, rawBasis: rawContext ?? undefined, draftScope: projectMode ? "project" : "sandbox" }), "text/csv")} data-testid="button-export-csv"><Download className="h-4 w-4" /> Daily CSV</button></div>
            <div className="mt-3 max-h-96 overflow-auto">
              <table className="w-full min-w-[700px] text-xs" data-testid="table-daily">
                <thead className="sticky top-0"><tr><th className="p-2 text-left">Date</th><th className="p-2 text-left">Location</th><th className="p-2 text-right">Alpha</th><th className="p-2 text-right">Beta</th><th className="p-2 text-right">Included</th><th className="p-2 text-right">Mon-min</th><th className="p-2 text-left">Flags</th></tr></thead>
                <tbody>{daily.map(d => (
                  <tr key={d.date + d.location} tabIndex={0} aria-label={`Inspect ${d.date} ${d.location}`} onKeyDown={e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setDrill(d); } }} onClick={() => setDrill(d)} className="cursor-pointer focus-visible:outline focus-visible:outline-cyan-300" data-testid={`row-daily-${d.date}-${d.location}`}>
                    <td className="p-2 font-mono">{d.date}</td><td className="p-2">{d.location}</td>
                    <td className="p-2 text-right font-mono">{sci(d.alpha)}</td><td className="p-2 text-right font-mono">{sci(d.beta)}</td>
                    <td className="p-2 text-right font-mono">{d.samples}{d.excluded ? ` (-${d.excluded})` : ""}</td><td className="p-2 text-right font-mono">{rawContext ? "Unknown" : d.minutes.toFixed(0)}</td>
                    <td className="p-2 text-[#F2A900]">{d.flags.join("; ")}</td></tr>))}
                  {!daily.length && <tr><td colSpan={7} className="p-4 text-slate-500">No summaries. Load a source and check the date range.</td></tr>}</tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-slate-400">Formula: daily mean = Σ(value × w) / Σw over included rows in the {rawContext ? "Eastern instrument-clock day as recorded (DST/UTC offsets unverified)" : `site-calendar day (${config.timeZone})`}; w = {config.method === "duration" ? "interval minutes inside the day" : "1 per present channel sample"}.
              {rawContext ? " Point-sample duration and coverage are not inferred; location and channel assignment remain trial inputs." : " Monitor-minutes show valid duration, not a coverage percentage."} Click a row to inspect source rows.</p>
          </div>
          <div className="space-y-4">
            <div className={card}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Period means (equal-day)</h2>
              <div className="overflow-x-auto"><table className="mt-2 w-full text-xs" data-testid="table-period">
                <thead><tr><th className="p-2 text-left">Location</th><th className="p-2 text-right">Days</th><th className="p-2 text-right">Alpha</th><th className="p-2 text-right">Beta</th></tr></thead>
                <tbody>{period.map(p => <tr key={p.location}><td className="p-2">{p.location}</td><td className={`p-2 text-right font-mono ${p.days < dates.length ? "text-[#F2A900]" : ""}`}>{p.days}/{dates.length}</td><td className="p-2 text-right font-mono">{sci(p.alpha)}<span className="block text-[10px] text-slate-400">{p.alphaDays} days</span></td><td className="p-2 text-right font-mono">{sci(p.beta)}<span className="block text-[10px] text-slate-400">{p.betaDays} days</span></td></tr>)}</tbody>
              </table></div>
              <p className="mt-2 text-xs text-slate-500">Arithmetic mean of available daily means; each day weighted equally regardless of minutes.</p>
            </div>
            <div className={card}>
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Rule-based review observations</h2>
              <ul className="mt-2 max-h-64 space-y-1 overflow-auto text-xs" data-testid="list-observations">
                {observations.map((o, i) => <li key={i} className="flex gap-2"><AlertTriangle className={`h-3.5 w-3.5 shrink-0 ${o.level === "warn" ? "text-[#F2A900]" : "text-[#22D3EE]"}`} />{o.text}</li>)}
              </ul>
              <p className="mt-2 text-[11px] text-slate-500">Deterministic checks, not AI judgement.</p>
            </div>
          </div>
        </section>

        <section className={card}>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Daily mean chart · DAC-h</h2>
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-1"><input type="checkbox" checked={channels.alpha} onChange={e => setChannels(c => ({ ...c, alpha: e.target.checked }))} data-testid="checkbox-alpha" /> Alpha</label>
              <label className="flex items-center gap-1"><input type="checkbox" checked={channels.beta} onChange={e => setChannels(c => ({ ...c, beta: e.target.checked }))} data-testid="checkbox-beta" /> Beta</label>
              <label className="flex items-center gap-2">Location<select className={inp} value={activeLoc} onChange={e => setLoc(e.target.value)} data-testid="select-location">{locations.map(l => <option key={l}>{l}</option>)}</select></label>
              <button className={btn} disabled={!canExportChart || chartExporting} onClick={exportPng} data-testid="button-export-png"><Download className="h-4 w-4" /> {chartExporting ? "Preparing PNG…" : "Download chart (PNG)"}</button>
              <button className={btn} disabled={!canExportChart} onClick={exportSvg} data-testid="button-export-svg"><ImageIcon className="h-4 w-4" /> Download SVG</button>
            </div>
          </div>
          {chartExportError && <p role="alert" className="mt-2 text-sm text-red-300" data-testid="text-chart-export-error">{chartExportError}</p>}
          <p className="mt-2 text-xs text-slate-400">Download the selected location and channels as a high-resolution PNG (1920 × 1520) for reports, or an SVG for scalable artwork. Includes report dates, source hash, method and draft status. Generated locally in your browser.</p>
          <div className="mt-3 overflow-x-auto">
            <div className="relative h-80 min-w-[600px]">
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center text-4xl font-bold text-[#F2A900]/10 -rotate-12">{projectMode ? "PROJECT DRAFT · UNAPPROVED" : "SANDBOX DRAFT"}</span>
              {activeLoc ? (
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={chartData} margin={{ left: 20, right: 20, top: 10, bottom: 10 }}>
                    <CartesianGrid stroke="#16324a" />
                    <XAxis dataKey="date" stroke="#9fb3c8" fontSize={11} />
                    <YAxis domain={["auto", "auto"]} stroke="#9fb3c8" fontSize={11} tickFormatter={v => Number(v).toExponential(1)} width={70} />
                    <Tooltip contentStyle={{ background: "#071827", border: "1px solid #1f4a6a" }} formatter={(v: unknown) => `${sci(v as number | null)} DAC-h`} />
                    <ReferenceLine y={0} stroke="#5b7a96" strokeDasharray="2 3" />
                    {config.referenceLimit !== null && Number.isFinite(config.referenceLimit) && <ReferenceLine y={config.referenceLimit} stroke="#ef4444" strokeDasharray="6 4" label={{ value: "Unapproved reference", fill: "#ef4444", fontSize: 11 }} />}
                    {channels.alpha && <Line dataKey="alpha" name="Alpha" stroke={ALPHA} connectNulls={false} dot isAnimationActive={false} />}
                    {channels.beta && <Line dataKey="beta" name="Beta" stroke={BETA} connectNulls={false} dot isAnimationActive={false} />}
                  </LineChart>
                </ResponsiveContainer>
              ) : <div className="flex h-full items-center justify-center text-slate-500">No daily summaries in range.</div>}
            </div>
          </div>
          <p className="mt-1 text-xs text-slate-500">Gaps are days without valid data (not zero). Negative values are plotted as reported.</p>
        </section>

        {drill && (
          <section className={card} data-testid="panel-drilldown">
            <div className="flex items-center justify-between"><h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Source rows · {drill.date} · {drill.location}</h2><button className={btn} onClick={() => setDrill(null)} data-testid="button-close-drill">Close</button></div>
            <div className="mt-2 max-h-72 overflow-auto"><table className="w-full text-xs">
              <thead><tr><th className="p-2 text-left">Row</th><th className="p-2 text-left">Monitor</th><th className="p-2 text-left">Timestamp</th><th className="p-2 text-right">Min</th><th className="p-2 text-right">Alpha</th><th className="p-2 text-right">Beta</th><th className="p-2 text-left">Quality</th></tr></thead>
              <tbody>{readings.filter(r => drill.sourceRows.includes(r.sourceRow)).map(r => <tr key={r.sourceRow}><td className="p-2 font-mono">{r.sourceRow}</td><td className="p-2 font-mono">{r.monitorId}</td><td className="p-2 font-mono">{r.timestamp}</td><td className="p-2 text-right font-mono">{r.sampleDate ? "Unknown" : r.durationMinutes}</td><td className="p-2 text-right font-mono">{sci(r.alpha)}</td><td className="p-2 text-right font-mono">{sci(r.beta)}</td><td className={`p-2 ${r.quality === "excluded" ? "text-red-300" : ""}`}>{r.quality}</td></tr>)}</tbody>
            </table></div>
          </section>
        )}

        {rawContext && <section className={card} data-testid="raw-icam-events">
          <h2 className="font-semibold text-cyan-200">Instrument event review — separate from measurement averages</h2>
          <p className="mt-2 text-sm text-slate-300">Showing up to 200 events in the report dates. These event names do not establish calibration validity or automatically classify nearby readings. The JSON package retains all timestamped event references from this workbook, including dates outside this report.</p>
          <div className="mt-3 max-h-64 overflow-auto"><table className="w-full min-w-[500px] text-xs">
            <thead><tr><th className="p-2 text-left">Worksheet row</th><th className="p-2 text-left">Instrument clock</th><th className="p-2 text-left">Event</th></tr></thead>
            <tbody>{rawContext.events.filter(e => e.date >= config.startDate && e.date <= config.endDate).slice(0, 200).map(e =>
              <tr key={e.sourceRow}><td className="p-2">{e.sourceRow}</td><td className="p-2">{e.timestamp}</td><td className="p-2">{e.type}</td></tr>)}</tbody>
          </table></div>
        </section>}

        <section className={card}>
          <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Local review note and evidence package</h2>
          <div className="mt-3 grid gap-3 md:grid-cols-[1fr_auto]">
            <label className="text-sm">Reviewer note (stays in this tab; not an approval or verified identity)
              <textarea className={inp} rows={3} value={note} onChange={e => { setNote(e.target.value); setAck(null); }} data-testid="input-review-note" /></label>
            <div className="flex flex-col gap-2">
              <button className={btn} disabled={!source || !!summaryError || !note.trim() || busy} onClick={() => setAck(fingerprint)} data-testid="button-acknowledge">Acknowledge locally</button>
              <button className={btn} disabled={!source || !!summaryError || busy} onClick={exportJson} data-testid="button-export-json"><FileJson className="h-4 w-4" /> Evidence JSON</button>
            </div>
          </div>
          <p className="mt-2 text-xs" data-testid="status-review">{ackValid ? <span className="text-[#22D3EE]">Locally acknowledged for current source and configuration. Not approved, not signed, not released.</span> : <span className="text-slate-400">No current acknowledgement. Changing configuration, source or note invalidates it.</span>}</p>
          <p className="mt-1 text-xs text-slate-500">Exports are always watermarked {projectMode ? "PROJECT DRAFT — UNAPPROVED" : "SANDBOX DRAFT — UNAPPROVED"}. JSON binds source SHA-256, config, daily and period summaries, observations, review state and timestamp, with no signature and no release.</p>
        </section>

        {projectMode && <section className="min-w-0 rounded-lg border border-[#F2A900]/50 bg-[#071827]/80 p-4" data-testid="panel-save">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-3xl">
              <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">Save original + calculation draft</h2>
              <p className="mt-1 text-xs text-slate-400">Uploads the exact workbook bytes (SHA-256 re-checked first) and a version 1 snapshot: source hash, configuration, assignment context, daily table and period means. Raw samples and workbook configuration rows are not included. Status stays unapproved.</p>
            </div>
            <button className="inline-flex items-center gap-2 rounded-md bg-[#F2A900] px-4 py-2 text-sm font-semibold text-[#04101b] disabled:opacity-40" disabled={!canSave} onClick={() => void saveDraft()} data-testid="button-save-draft"><Save className="h-4 w-4" /> {saveState.kind === "saving" ? "Saving…" : "Save original + calculation draft"}</button>
          </div>
          {!canSave && saveState.kind !== "saving" && <p className="mt-2 text-xs text-slate-500" data-testid="text-save-requirements">Requires an assigned raw workbook held in this browser, a non-empty daily table, and no configuration errors.</p>}
          {saveState.kind === "saving" && <p role="status" className="mt-2 text-xs text-cyan-200">{saveState.text}</p>}
          {saveState.kind === "error" && <div role="alert" className="mt-2 flex flex-wrap items-center gap-3 rounded border border-red-500/60 bg-red-500/10 p-2 text-sm text-red-300" data-testid="text-save-error">{saveState.text}<button className={btn} disabled={!canSave} onClick={() => void saveDraft()} data-testid="button-save-retry">Retry save</button></div>}
          {saveState.kind === "saved" && <p role="status" className="mt-2 text-sm text-[#22D3EE]" data-testid="text-save-success">{saveState.text}{!savedCurrent && " Settings changed since this save; the current table is not saved."}</p>}
        </section>}

        {projectMode && projectId !== undefined && <AirUploadHistory projectId={projectId} onOpen={openSaved} reloadToken={historyEpoch} />}
      </div>
    </div>
  );
}
