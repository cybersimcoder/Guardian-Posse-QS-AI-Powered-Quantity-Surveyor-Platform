/**
 * TimesheetVisionSection — FAM-HTV (GP-#2965–#2974)
 *
 * Drop-zone + AI vision extraction for timesheet documents.
 * Accepts JPG / PNG / WEBP / PDF — handles photos of paper timesheets,
 * spreadsheet screenshots, scanned PDFs, and digital forms.
 * Extracted data is displayed in a structured table and can be
 * pushed to any registered Zapier `timesheet_upload` webhook.
 */

import React, { useRef, useState, useCallback, useEffect } from "react";
import {
  FileText, Upload, Cpu, Send, Trash2, CheckCircle,
  XCircle, ChevronDown, ChevronUp, AlertTriangle,
} from "lucide-react";
import { apiHeaders } from "@/lib/api";
import { HUB_AUTOMATIONS_BASE, hubAutomationFetch as apiFetch } from "@/lib/hubAutomationsApi";

// ─── types ────────────────────────────────────────────────────────────────────

export interface TimesheetEntry {
  date:           string | null;
  day:            string | null;
  project:        string | null;
  task:           string | null;
  regular_hours:  number;
  overtime_hours: number;
  notes:          string;
}

export interface TimesheetData {
  employee_name:       string | null;
  period_start:        string | null;
  period_end:          string | null;
  entries:             TimesheetEntry[];
  total_regular_hours: number;
  total_overtime_hours: number;
  total_hours:         number;
  status:              string | null;
  approver:            string | null;
  format_detected:     string;
  confidence:          number;
  extraction_notes:    string;
}

export interface TimesheetUpload {
  id:             number;
  filename:       string;
  mimetype:       string;
  extracted_json: TimesheetData;
  created_at:     string;
}

// ─── helpers ──────────────────────────────────────────────────────────────────

function fmtDate(iso: string | null) {
  if (!iso) return "—";
  const d = new Date(iso);
  return isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

function fmtHours(n: number) {
  return n === 0 ? "—" : `${n % 1 === 0 ? n : n.toFixed(1)}h`;
}

function timeAgo(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000)     return `${Math.round(diff / 1000)}s ago`;
  if (diff < 3_600_000)  return `${Math.round(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.round(diff / 3_600_000)}h ago`;
  return new Date(iso).toLocaleDateString();
}

function confidenceBadge(conf: number) {
  const pct = Math.round(conf * 100);
  const color = pct >= 85 ? "text-emerald-400" : pct >= 65 ? "text-yellow-400" : "text-red-400";
  return <span className={`font-semibold ${color}`}>{pct}%</span>;
}

const FORMAT_LABELS: Record<string, string> = {
  handwritten:              "Handwritten",
  printed_form:             "Printed Form",
  spreadsheet_screenshot:   "Spreadsheet",
  digital_form:             "Digital Form",
  unknown:                  "Unknown",
};

// ─── ExtractedTable ───────────────────────────────────────────────────────────

function ExtractedTable({ data }: { data: TimesheetData }) {
  return (
    <div className="space-y-4">
      {/* summary row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[
          ["Employee",    data.employee_name ?? "—"],
          ["Period",      data.period_start && data.period_end
                            ? `${fmtDate(data.period_start)} – ${fmtDate(data.period_end)}`
                            : data.period_start ? fmtDate(data.period_start) : "—"],
          ["Format",      FORMAT_LABELS[data.format_detected] ?? data.format_detected],
          ["Confidence",  null],
        ].map(([label, value]) => (
          <div key={String(label)} className="bg-gray-900/60 border border-gray-800 rounded-lg px-3 py-2">
            <div className="text-xs text-gray-500 mb-0.5">{label}</div>
            <div className="text-sm font-medium text-white">
              {label === "Confidence" ? confidenceBadge(data.confidence) : value}
            </div>
          </div>
        ))}
      </div>

      {/* entries table */}
      {data.entries.length > 0 ? (
        <div className="overflow-x-auto rounded-xl border border-gray-800">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-xs text-gray-500 uppercase tracking-wide bg-gray-900/40">
                <th className="px-3 py-2.5 text-left">Date</th>
                <th className="px-3 py-2.5 text-left">Day</th>
                <th className="px-3 py-2.5 text-left">Project</th>
                <th className="px-3 py-2.5 text-left">Task</th>
                <th className="px-3 py-2.5 text-right">Reg</th>
                <th className="px-3 py-2.5 text-right">OT</th>
                <th className="px-3 py-2.5 text-left hidden sm:table-cell">Notes</th>
              </tr>
            </thead>
            <tbody>
              {data.entries.map((e, i) => (
                <tr key={i} className={`border-b border-gray-800/50 ${i % 2 === 0 ? "bg-gray-900/20" : ""}`}>
                  <td className="px-3 py-2 text-gray-300 whitespace-nowrap text-xs">{fmtDate(e.date)}</td>
                  <td className="px-3 py-2 text-gray-400 text-xs">{e.day ?? "—"}</td>
                  <td className="px-3 py-2 text-white font-medium text-xs max-w-[120px] truncate">{e.project ?? "—"}</td>
                  <td className="px-3 py-2 text-gray-300 text-xs max-w-[100px] truncate">{e.task ?? "—"}</td>
                  <td className="px-3 py-2 text-right font-mono text-xs text-emerald-400">{fmtHours(e.regular_hours)}</td>
                  <td className="px-3 py-2 text-right font-mono text-xs text-orange-400">{fmtHours(e.overtime_hours)}</td>
                  <td className="px-3 py-2 text-gray-500 text-xs hidden sm:table-cell max-w-[160px] truncate">{e.notes || "—"}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-gray-700 bg-gray-900/40">
                <td colSpan={4} className="px-3 py-2 text-xs text-gray-400 font-semibold text-right">
                  Totals
                </td>
                <td className="px-3 py-2 text-right font-mono text-xs font-bold text-emerald-400">
                  {fmtHours(data.total_regular_hours)}
                </td>
                <td className="px-3 py-2 text-right font-mono text-xs font-bold text-orange-400">
                  {fmtHours(data.total_overtime_hours)}
                </td>
                <td className="px-3 py-2 hidden sm:table-cell">
                  <span className="text-xs text-gray-400">
                    Total: <span className="font-bold text-white">{fmtHours(data.total_hours)}</span>
                  </span>
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      ) : (
        <div className="text-center py-6 text-gray-500 text-sm border border-dashed border-gray-800 rounded-xl">
          No time entries found in document
        </div>
      )}

      {data.extraction_notes && (
        <p className="text-xs text-gray-500 italic">{data.extraction_notes}</p>
      )}
    </div>
  );
}

// ─── DropZone ─────────────────────────────────────────────────────────────────

interface DropZoneProps { onFile: (f: File) => void; }
function DropZone({ onFile }: DropZoneProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag]   = useState(false);

  function handleFiles(files: FileList | null) {
    const f = files?.[0];
    if (f) onFile(f);
  }

  return (
    <div
      onDragOver={e => { e.preventDefault(); setDrag(true);  }}
      onDragLeave={() => setDrag(false)}
      onDrop={e  => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}
      onClick={() => inputRef.current?.click()}
      className={`cursor-pointer flex flex-col items-center justify-center gap-3 border-2 border-dashed rounded-xl py-10 transition-colors select-none ${
        drag
          ? "border-violet-500 bg-violet-950/20"
          : "border-gray-700 hover:border-gray-600 bg-gray-900/30 hover:bg-gray-900/50"
      }`}
    >
      <Upload className={`w-8 h-8 ${drag ? "text-violet-400" : "text-gray-500"}`} />
      <div className="text-center">
        <p className="text-sm font-medium text-gray-300">Drop a timesheet here, or click to browse</p>
        <p className="text-xs text-gray-500 mt-1">JPG · PNG · WEBP · PDF — photos, scans, screenshots all work</p>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
        className="hidden"
        onChange={e => handleFiles(e.target.files)}
      />
    </div>
  );
}

// ─── main section component ───────────────────────────────────────────────────

export default function TimesheetVisionSection() {
  const [file,        setFile]        = useState<File | null>(null);
  const [extracting,  setExtracting]  = useState(false);
  const [extractErr,  setExtractErr]  = useState("");
  const [current,     setCurrent]     = useState<{ upload: TimesheetUpload; data: TimesheetData } | null>(null);

  const [uploads,     setUploads]     = useState<TimesheetUpload[]>([]);
  const [loadingUpl,  setLoadingUpl]  = useState(true);
  const [uploadsError, setUploadsError] = useState("");
  const [showHistory, setShowHistory] = useState(false);

  const [sending,     setSending]     = useState<Record<number, boolean>>({});
  const [deleting,    setDeleting]    = useState<Record<number, boolean>>({});
  const [sendMsg,     setSendMsg]     = useState("");

  const toast = (msg: string) => { setSendMsg(msg); setTimeout(() => setSendMsg(""), 4000); };

  const loadUploads = useCallback(async () => {
    setLoadingUpl(true);
    setUploadsError("");
    try {
      const d = await apiFetch("/timesheet/uploads");
      if (d.ok) setUploads(d.uploads ?? []);
      else setUploadsError(d.error ?? "Could not load recent timesheets.");
    } finally { setLoadingUpl(false); }
  }, []);

  useEffect(() => { loadUploads(); }, [loadUploads]);

  async function extract() {
    if (!file) return;
    setExtracting(true); setExtractErr(""); setCurrent(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const uploadHeaders = apiHeaders();
      delete uploadHeaders["Content-Type"]; // Let the browser set the multipart boundary.
      const res = await fetch(`${HUB_AUTOMATIONS_BASE}/timesheet/extract`, {
        method: "POST",
        headers: uploadHeaders,
        body: fd,
      });
      if (!res.headers.get("content-type")?.includes("application/json")) {
        throw new Error(`Timesheet API returned a non-JSON response (HTTP ${res.status}).`);
      }
      const d = await res.json();
      if (!d.ok) { setExtractErr(d.error ?? "Extraction failed"); return; }
      setCurrent({ upload: d.upload, data: d.extracted });
      setUploads(u => [d.upload, ...u]);
    } catch (err: unknown) {
      setExtractErr(String(err instanceof Error ? err.message : err));
    } finally { setExtracting(false); }
  }

  async function sendToZapier(uploadId: number, filename: string) {
    setSending(s => ({ ...s, [uploadId]: true }));
    try {
      const d = await apiFetch(`/timesheet/send/${uploadId}`, { method: "POST" });
      toast(d.ok
        ? `✓ Sent "${filename}" to ${d.hooks_fired} Zapier webhook(s)`
        : `✗ ${d.error}`);
    } finally { setSending(s => ({ ...s, [uploadId]: false })); }
  }

  async function deleteUpload(id: number) {
    setDeleting(d => ({ ...d, [id]: true }));
    try {
      const d = await apiFetch(`/timesheet/uploads/${id}`, { method: "DELETE" });
      if (!d.ok) { toast(`✗ ${d.error}`); return; }
      setUploads(u => u.filter(x => x.id !== id));
      if (current?.upload.id === id) setCurrent(null);
    } finally { setDeleting(d => ({ ...d, [id]: false })); }
  }

  return (
    <section className="space-y-5">
      {uploadsError && <p role="alert" className="text-sm text-red-400">{uploadsError}</p>}
      {/* section header */}
      <div className="flex items-center gap-3">
        <div className="p-1.5 bg-violet-600/20 rounded-lg border border-violet-700/30">
          <Cpu className="w-4 h-4 text-violet-400" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-white">Timesheet Vision</h2>
          <p className="text-xs text-gray-500">
            Upload any timesheet format — AI extracts structured data, you push it to Zapier.
          </p>
        </div>
      </div>

      {/* toast */}
      {sendMsg && (
        <div className="bg-violet-900/40 border border-violet-700/40 text-violet-300 text-sm px-4 py-3 rounded-lg flex items-center gap-2">
          {sendMsg.startsWith("✓") ? <CheckCircle className="w-4 h-4 shrink-0" /> : <XCircle className="w-4 h-4 shrink-0" />}
          {sendMsg}
        </div>
      )}

      {/* drop zone */}
      {!file && !current && (
        <DropZone onFile={f => { setFile(f); setExtractErr(""); setCurrent(null); }} />
      )}

      {/* file selected, not yet extracted */}
      {file && !current && (
        <div className="flex items-center gap-4 bg-gray-900/50 border border-gray-700 rounded-xl px-4 py-3">
          <FileText className="w-5 h-5 text-violet-400 shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-sm font-medium text-white truncate">{file.name}</p>
            <p className="text-xs text-gray-500">{(file.size / 1024).toFixed(0)} KB · {file.type || "document"}</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={extract} disabled={extracting}
              className="flex items-center gap-2 px-4 py-2 bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold rounded-lg transition-colors"
            >
              <Cpu className={`w-4 h-4 ${extracting ? "animate-pulse" : ""}`} />
              {extracting ? "Extracting…" : "Extract Data"}
            </button>
            <button
              onClick={() => { setFile(null); setExtractErr(""); }}
              className="p-2 bg-gray-800 hover:bg-gray-700 text-gray-400 rounded-lg transition-colors"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* extraction error */}
      {extractErr && (
        <div className="flex items-start gap-2 bg-red-950/40 border border-red-800/40 rounded-lg px-4 py-3 text-sm text-red-300">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{extractErr}</span>
        </div>
      )}

      {/* extraction result */}
      {current && (
        <div className="bg-gray-900/40 border border-violet-800/30 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-emerald-400" />
              <span className="text-sm font-semibold text-white">
                Extracted — {current.upload.filename}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => sendToZapier(current.upload.id, current.upload.filename)}
                disabled={!!sending[current.upload.id]}
                className="flex items-center gap-2 px-3 py-1.5 bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white text-xs font-semibold rounded-lg transition-colors"
              >
                <Send className="w-3.5 h-3.5" />
                {sending[current.upload.id] ? "Sending…" : "Push to Zapier"}
              </button>
              <button
                onClick={() => { deleteUpload(current.upload.id); setFile(null); }}
                disabled={!!deleting[current.upload.id]}
                className="flex items-center gap-2 px-3 py-1.5 bg-gray-700 hover:bg-red-900/40 text-gray-400 hover:text-red-400 text-xs rounded-lg transition-colors"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Discard
              </button>
            </div>
          </div>

          <ExtractedTable data={current.data} />

          <button
            onClick={() => { setCurrent(null); setFile(null); }}
            className="text-xs text-gray-500 hover:text-gray-300 transition-colors"
          >
            ← Upload another
          </button>
        </div>
      )}

      {/* recent uploads history */}
      {!loadingUpl && uploads.length > 0 && (
        <div className="space-y-2">
          <button
            onClick={() => setShowHistory(h => !h)}
            className="flex items-center gap-2 text-xs text-gray-400 hover:text-gray-200 transition-colors"
          >
            {showHistory ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            {showHistory ? "Hide" : "Show"} recent extractions ({uploads.length})
          </button>

          {showHistory && (
            <div className="space-y-2">
              {uploads.map(u => {
                const d = u.extracted_json;
                return (
                  <div
                    key={u.id}
                    className={`flex items-center gap-3 bg-gray-900/40 border rounded-lg px-4 py-3 transition-colors ${
                      current?.upload.id === u.id ? "border-violet-700/50" : "border-gray-800"
                    }`}
                  >
                    <FileText className="w-4 h-4 text-gray-500 shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-medium text-white truncate">{u.filename}</p>
                      <p className="text-xs text-gray-500">
                        {d?.employee_name ?? "Unknown employee"} · {d ? fmtHours(d.total_hours) : "?"} · {timeAgo(u.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={() => setCurrent({ upload: u, data: u.extracted_json })}
                        className="px-2 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 text-xs rounded transition-colors"
                      >
                        View
                      </button>
                      <button
                        onClick={() => sendToZapier(u.id, u.filename)}
                        disabled={!!sending[u.id]}
                        className="px-2 py-1 bg-emerald-900/40 hover:bg-emerald-800/60 disabled:opacity-50 text-emerald-400 text-xs rounded transition-colors"
                      >
                        <Send className="w-3 h-3" />
                      </button>
                      <button
                        onClick={() => deleteUpload(u.id)}
                        disabled={!!deleting[u.id]}
                        className="px-2 py-1 bg-gray-800 hover:bg-red-900/40 text-gray-500 hover:text-red-400 text-xs rounded transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* tips */}
      <div className="bg-gray-900/20 border border-gray-800/50 rounded-xl p-4 space-y-2">
        <p className="text-xs font-semibold text-gray-400">Tips for best results</p>
        <ul className="text-xs text-gray-500 space-y-1 list-disc list-inside">
          <li>Photos of handwritten sheets — good lighting, keep the page flat</li>
          <li>Screenshots of Harvest, Toggl, ADP, or any HR system work directly</li>
          <li>Multi-employee PDFs — each upload is treated as one document</li>
          <li>Add a <strong className="text-gray-400">timesheet_upload</strong> webhook in Manual Triggers to route extracted data to Zapier → Google Sheets, Slack, or your payroll system</li>
        </ul>
      </div>

      {/* invention register */}
      <div className="bg-gray-900/40 border border-gray-800 rounded-xl p-5">
        <h3 className="text-xs font-bold text-gray-500 uppercase tracking-widest mb-3">
          FAM-HTV — Hub Timesheet Vision
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-gray-400">
          {[
            ["GP-#2965", "HTVA", "Multiformat timesheet document ingest (JPG/PNG/WEBP/PDF)"],
            ["GP-#2966", "HTVB", "GPT-4o vision extraction with structured JSON schema"],
            ["GP-#2967", "HTVC", "PDF text-path fallback via pdf-parse for digital PDFs"],
            ["GP-#2968", "HTVD", "Confidence scoring and format-type detection"],
            ["GP-#2969", "HTVE", "Per-extraction audit record in hub_timesheet_uploads"],
            ["GP-#2970", "HTVF", "Timesheet Zapier push via timesheet_upload event type"],
            ["GP-#2971", "HTVG", "Operator drop-zone with drag-and-drop and file-browse"],
            ["GP-#2972", "HTVH", "Structured entry table with regular/OT hour breakout"],
            ["GP-#2973", "HTVI", "Extraction history with view/send/delete controls"],
            ["GP-#2974", "HTVJ", "Hub Timesheet Vision section embedded in Hub Automations"],
          ].map(([gp, code, desc]) => (
            <div key={gp} className="flex items-start gap-2">
              <span className="font-mono text-violet-500 shrink-0">{code}</span>
              <span>{desc}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
