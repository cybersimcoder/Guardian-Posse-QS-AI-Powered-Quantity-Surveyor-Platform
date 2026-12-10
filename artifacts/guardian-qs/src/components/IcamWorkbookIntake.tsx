import { useEffect, useRef, useState } from "react";
import { AIR_MONITORS, type AirReading } from "@/lib/air-monitoring";
import { assignIcamSamples, ICAM_XLSX_LIMIT, type IcamAssignment, type IcamWorkbook } from "@/lib/icam-workbook";

export type IcamApplied = { workbook: IcamWorkbook; assignment: IcamAssignment; readings: AirReading[]; file?: File };

export default function IcamWorkbookIntake({ onApply, onStart, fileToOpen, projectMode = false, onAssignmentChange }: {
  onApply: (value: IcamApplied) => void; onStart: () => void; fileToOpen?: File | null; projectMode?: boolean;
  onAssignmentChange?: (sha256: string) => void;
}) {
  const [workbook, setWorkbook] = useState<IcamWorkbook | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [alphaField, setAlphaField] = useState<"" | "ctAlpha" | "ltAlpha">("");
  const [monitorId, setMonitorId] = useState(AIR_MONITORS[0]);
  const [location, setLocation] = useState("");
  const [building, setBuilding] = useState("");
  const [startDate, setStartDate] = useState(""), [endDate, setEndDate] = useState("");
  const [attested, setAttested] = useState(false);
  const worker = useRef<Worker | null>(null), generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sourceFile = useRef<File | null>(null), openedExternal = useRef<File | null>(null);
  const reset = () => {
    if (timer.current) clearTimeout(timer.current);
    generation.current++; worker.current?.terminate(); worker.current = null;
    setBusy(false); setWorkbook(null); setError(""); setAttested(false); setAlphaField(""); setLocation(""); setBuilding("");
  };
  useEffect(() => () => { generation.current++; worker.current?.terminate(); if (timer.current) clearTimeout(timer.current); }, []);
  const load = async (file: File | undefined) => {
    if (!file) return;
    reset(); sourceFile.current = null; onStart(); setBusy(true);
    const sequence = generation.current;
    try {
      if (!/\.xlsx$/i.test(file.name)) throw new Error("Select an .xlsx iCAM export.");
      if (file.size > ICAM_XLSX_LIMIT) throw new Error("iCAM XLSX intake limit is 50 MB per monitor download. No fallback data was loaded.");
      const bytes = await file.arrayBuffer();
      const digest = await crypto.subtle.digest("SHA-256", bytes);
      if (sequence !== generation.current) return;
      const sha256 = [...new Uint8Array(digest)].map(v => v.toString(16).padStart(2, "0")).join("");
      const w = new Worker(new URL("../lib/icam-workbook.worker.ts", import.meta.url), { type: "module" });
      worker.current = w;
      const timeout = setTimeout(() => {
        if (worker.current !== w) return;
        w.terminate(); worker.current = null; setBusy(false); setError("Workbook parsing timed out. No readings were admitted.");
      }, 120000);
      timer.current = timeout;
      w.onmessage = (event: MessageEvent<{ ok: boolean; workbook?: Omit<IcamWorkbook, "sha256" | "filename" | "bytes">; error?: string }>) => {
        clearTimeout(timeout); w.terminate();
        if (sequence !== generation.current || worker.current !== w) return;
        worker.current = null; setBusy(false);
        if (!event.data.ok || !event.data.workbook) { setError(event.data.error ?? "Workbook rejected."); return; }
        const parsed = { ...event.data.workbook, sha256, filename: file.name, bytes: file.size };
        sourceFile.current = file; setWorkbook(parsed); setStartDate(parsed.firstDate); setEndDate(parsed.lastDate);
      };
      w.onerror = () => {
        clearTimeout(timeout); w.terminate();
        if (sequence !== generation.current) return;
        worker.current = null; setBusy(false); setError("Workbook worker failed. No readings were admitted.");
      };
      w.postMessage({ bytes, reviewInvalidChannels: !projectMode }, [bytes]);
    } catch (e) {
      if (sequence === generation.current) { setBusy(false); setError(e instanceof Error ? e.message : "Workbook rejected."); }
    }
  };
  const loadRef = useRef(load); loadRef.current = load;
  useEffect(() => {
    if (!fileToOpen || openedExternal.current === fileToOpen) return;
    openedExternal.current = fileToOpen; void loadRef.current(fileToOpen);
  }, [fileToOpen]);
  const apply = () => {
    try {
      if (!workbook || !alphaField) throw new Error("Select the alpha reporting channel explicitly.");
      const assignment: IcamAssignment = { monitorId, ...(building.trim() ? { building: building.trim() } : {}), location, startDate, endDate, alphaField, locationAttested: attested };
      const readings = assignIcamSamples(workbook, assignment, { reviewMissingChannels: !projectMode });
      onApply({ workbook, assignment, readings, file: sourceFile.current ?? undefined }); setError("");
    } catch (e) { setError(e instanceof Error ? e.message : "Assignment rejected."); }
  };
  const edit = () => { setAttested(false); if (workbook) onAssignmentChange?.(workbook.sha256); };
  const input = "mt-1 block w-full min-w-0 rounded border border-cyan-800 bg-slate-950 px-3 py-2 text-sm text-slate-100";
  return (
    <section className="min-w-0 rounded-lg border border-cyan-700/60 bg-[#071827] p-4" data-testid="icam-workbook-intake">
      <h2 className="font-semibold text-cyan-200">Raw iCAM Excel intake</h2>
      <p className="mt-2 text-sm text-slate-300">Open one original export at a time. Preview all records, then assign the selected dates to a location and sandbox alias.
        {projectMode ? "Raw bytes stay in this browser until you explicitly save the original with its calculation draft. Reopened saved files must be re-assigned." : "Raw bytes stay in this browser; no instrument connection or project storage is created."}</p>
      <div className="mt-3 flex flex-wrap gap-3 items-center">
        <label className="text-sm">Individual iCAM .xlsx download (up to 50 MB each)
          <input data-testid="icam-xlsx-file" className={input} type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => { void load(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        <button type="button" className="rounded border border-cyan-800 px-3 py-2 text-sm" onClick={() => { if (workbook) onAssignmentChange?.(workbook.sha256); reset(); }}>Discard preview / cancel</button>
        {busy && <span role="status" className="text-sm text-cyan-200">Parsing workbook locally…</span>}
      </div>
      {error && <p role="alert" className="mt-3 text-sm text-amber-200">{error}</p>}
      {workbook && <>
        <p className="mt-4 break-words text-sm" data-testid="icam-workbook-preview">
          <strong>{workbook.filename}</strong> · worksheet {workbook.sheet} · instrument serial {workbook.serial} (source-reported, not authenticated) · {workbook.samples.length.toLocaleString()} measurement records · {workbook.firstDate} through {workbook.lastDate}.
        </p>
        <p className="mt-2 text-xs text-slate-300">{workbook.events.length} timestamped operational events retained separately; {workbook.configurationRows} configuration/other rows excluded from means and report payloads.
          Archive setting: {workbook.archiveIntervalSeconds ?? "unknown"} seconds (not an exposure duration). Duplicate wall-clock timestamps: {workbook.duplicateTimestamps}.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label className="text-sm">Alpha reporting field<select className={input} value={alphaField} onChange={e => { setAlphaField(e.target.value as typeof alphaField); edit(); }} data-testid="icam-alpha-field">
            <option value="">Choose explicitly</option><option value="ctAlpha">CT Alpha Reading</option><option value="ltAlpha">LT Alpha Reading</option>
          </select></label>
          <label className="text-sm">{projectMode ? "Project monitor alias" : "Sandbox monitor alias"}<select data-testid="icam-monitor" className={input} value={monitorId} onChange={e => { setMonitorId(e.target.value); edit(); }}>{AIR_MONITORS.map(id => <option key={id}>{id}</option>)}</select></label>
          <label className="text-sm">Building (optional)<input data-testid="icam-building" maxLength={120} className={input} value={building} onChange={e => { setBuilding(e.target.value); edit(); }} placeholder="Enter building; never inferred from monitor number" /></label>
          <label className="text-sm">Location for these dates<input data-testid="icam-location" maxLength={120} className={input} value={location} onChange={e => { setLocation(e.target.value); edit(); }} placeholder="Enter location; never inferred from serial" /></label>
          <label className="text-sm">First date<input data-testid="icam-start" className={input} type="date" value={startDate} onChange={e => { setStartDate(e.target.value); edit(); }} /></label>
          <label className="text-sm">Last date<input data-testid="icam-end" className={input} type="date" value={endDate} onChange={e => { setEndDate(e.target.value); edit(); }} /></label>
          <p className="self-center text-xs text-slate-300">Beta: CT Beta Reading. LT Beta is not populated in the supplied examples. Clock: Eastern (operator-confirmed). Dates stay exactly as recorded; fixed-standard versus daylight-saving convention and UTC offsets remain unverified.</p>
        </div>
        <label className="mt-4 flex gap-2 text-sm">
          <input data-testid="icam-attestation" type="checkbox" checked={attested} onChange={e => { if (!e.target.checked) edit(); else setAttested(true); }} />
          This location applies throughout the selected dates. I will split the reporting period at any location change. This is my trial assignment, not independent approval.
        </label>
        <p className="mt-2 text-xs text-amber-200">Trial calculation: equal-per-sample daily mean of the selected reported DACh fields—not summed exposure, UTC-converted data, or a validated reproduction of the original chart.
          Alarm/fault/calibration events are retained for review; their effects on measurement quality are not automatically inferred.</p>
        <button type="button" data-testid="icam-apply" className="mt-4 rounded bg-cyan-300 px-4 py-2 font-semibold text-slate-950 disabled:opacity-40"
           disabled={!alphaField || !location.trim() || !attested || !!workbook.duplicateTimestamps} onClick={apply}>{projectMode ? "Use assigned samples in draft chart" : "Use assigned samples in row worksheet"}</button>
      </>}
    </section>
  );
}
