import { useState, useCallback, useRef } from "react";
import {
  Upload, FileSpreadsheet, Download, CheckCircle2, AlertTriangle,
  Clock, Users, Zap, RefreshCw, Copy, ExternalLink, Info,
} from "lucide-react";

interface TimecardEntry {
  employee_name:  string;
  employee_id:    string;
  week_ending:    string;
  regular_hours:  number;
  overtime_hours: number;
  total_hours:    number;
  pay_rate?:      string;
  department?:    string;
  notes?:         string;
}

interface ProcessResult {
  entries:          TimecardEntry[];
  raw_text:         string;
  confidence:       "high" | "medium" | "low";
  warnings:         string[];
  sheet_row_start?: number;
  csv:              string;
  processed_at:     string;
}

function getApiBase() {
  const base = import.meta.env.BASE_URL?.replace(/\/$/, "") ?? "";
  return base.replace(/\/[^/]+$/, "") + "/api";
}

const CONFIDENCE_COLOR = {
  high:   "text-emerald-400 border-emerald-500/40 bg-emerald-500/10",
  medium: "text-amber-400 border-amber-500/40 bg-amber-500/10",
  low:    "text-rose-400 border-rose-500/40 bg-rose-500/10",
};

export default function TimecardAI() {
  const [dragOver, setDragOver]       = useState(false);
  const [imageFile, setImageFile]     = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [sheetId, setSheetId]         = useState("");
  const [loading, setLoading]         = useState(false);
  const [result, setResult]           = useState<ProcessResult | null>(null);
  const [error, setError]             = useState<string | null>(null);
  const [copied, setCopied]           = useState(false);
  const [status, setStatus]           = useState<{sheet_configured: boolean; openai_ready: boolean} | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check server status on mount
  useState(() => {
    fetch(`${getApiBase()}/timecard/status`)
      .then(r => r.json())
      .then(s => setStatus(s))
      .catch(() => {});
  });

  const loadFile = useCallback((file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please upload an image file (PNG, JPG, WEBP)");
      return;
    }
    setImageFile(file);
    setError(null);
    setResult(null);
    const reader = new FileReader();
    reader.onload = e => setImagePreview(e.target?.result as string);
    reader.readAsDataURL(file);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) loadFile(file);
  }, [loadFile]);

  const handleFileChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadFile(file);
  }, [loadFile]);

  const process = useCallback(async () => {
    if (!imageFile || !imagePreview) return;
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      // Convert to base64
      const base64 = imagePreview.split(",")[1];
      const mimeType = imageFile.type;

      const body: Record<string, string> = { image_base64: base64, mime_type: mimeType };
      if (sheetId.trim()) body.sheet_id = sheetId.trim();

      const res = await fetch(`${getApiBase()}/timecard/process`, {
        method:  "POST",
        headers: { "Content-Type": "application/json" },
        body:    JSON.stringify(body),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Processing failed");
      setResult(data as ProcessResult);
    } catch (err: any) {
      setError(err.message ?? "Unknown error");
    } finally {
      setLoading(false);
    }
  }, [imageFile, imagePreview, sheetId]);

  const downloadCsv = useCallback(() => {
    if (!result?.csv) return;
    const blob = new Blob([result.csv], { type: "text/csv" });
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement("a");
    a.href     = url;
    a.download = `timecard-paycom-${new Date().toISOString().slice(0,10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [result]);

  const copyCsv = useCallback(() => {
    if (!result?.csv) return;
    navigator.clipboard.writeText(result.csv).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [result]);

  const reset = useCallback(() => {
    setImageFile(null);
    setImagePreview(null);
    setResult(null);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Header */}
      <div className="border-b border-border/40 px-6 py-5">
        <div className="max-w-5xl mx-auto flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <Clock className="w-5 h-5 text-primary" />
              <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/70">
                Business Operations · Payroll Automation
              </span>
            </div>
            <h1 className="text-2xl font-black text-foreground">Timecard AI</h1>
            <p className="text-sm text-muted-foreground/80 mt-0.5">
              Screenshot in → Google Sheet updated → Paycom CSV ready. No manual entry.
            </p>
          </div>
          <div className="flex flex-col gap-1.5 text-right shrink-0">
            <div className={`inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border ${status?.openai_ready ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/8" : "text-muted-foreground/50 border-border/30"}`}>
              <Zap className="w-3 h-3" /> Vision AI {status?.openai_ready ? "ready" : "…"}
            </div>
            <div className={`inline-flex items-center gap-1.5 text-xs px-2 py-1 rounded border ${status?.sheet_configured ? "text-emerald-400 border-emerald-500/30 bg-emerald-500/8" : "text-amber-400 border-amber-500/30 bg-amber-500/8"}`}>
              <FileSpreadsheet className="w-3 h-3" />
              {status?.sheet_configured ? "Sheet connected" : "Sheet ID needed"}
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-6 py-8 space-y-6">

        {/* Pipeline explainer */}
        <div className="rounded-lg border border-border/40 bg-muted/5 px-5 py-4">
          <div className="flex items-center gap-2 mb-3">
            <Info className="w-4 h-4 text-primary/70 shrink-0" />
            <span className="text-xs font-mono uppercase tracking-widest text-muted-foreground/65">How it works</span>
          </div>
          <div className="flex flex-wrap gap-1.5 items-center text-sm">
            {["📸 Upload screenshot", "→", "🤖 GPT-4 Vision reads it", "→", "📊 Google Sheet updated", "→", "📄 Paycom CSV downloaded"].map((s, i) => (
              <span key={i} className={s === "→" ? "text-muted-foreground/40 text-xs" : "font-medium text-foreground/85"}>
                {s}
              </span>
            ))}
          </div>
          <p className="text-xs text-muted-foreground/60 mt-2">
            Supports any time-tracking app screenshot — Clockify, TSheets, QuickBooks Time, Deputy, etc.
            Employee name, hours, overtime, and department are extracted automatically.
          </p>
        </div>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Left: Upload + config */}
          <div className="space-y-4">
            {/* Drop zone */}
            <div
              onClick={() => fileInputRef.current?.click()}
              onDrop={handleDrop}
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              className={`relative rounded-lg border-2 border-dashed cursor-pointer transition-all ${
                dragOver ? "border-primary bg-primary/8" : imagePreview ? "border-emerald-500/50 bg-emerald-500/5" : "border-border/50 bg-muted/5 hover:border-primary/50 hover:bg-primary/5"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleFileChange}
              />
              {imagePreview ? (
                <div className="p-3">
                  <img
                    src={imagePreview}
                    alt="Timecard preview"
                    className="w-full rounded-md object-contain max-h-64"
                  />
                  <div className="flex items-center justify-between mt-2">
                    <span className="text-xs text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> {imageFile?.name}
                    </span>
                    <button
                      onClick={e => { e.stopPropagation(); reset(); }}
                      className="text-xs text-muted-foreground/60 hover:text-foreground transition-colors"
                    >
                      Change
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-12 px-6 text-center">
                  <Upload className="w-8 h-8 text-muted-foreground/40 mb-3" />
                  <p className="text-sm font-medium text-foreground/80">Drop timecard screenshot here</p>
                  <p className="text-xs text-muted-foreground/55 mt-1">or click to browse — PNG, JPG, WEBP</p>
                </div>
              )}
            </div>

            {/* Google Sheet ID */}
            <div className="space-y-1.5">
              <label className="text-xs font-mono uppercase tracking-widest text-muted-foreground/65">
                Google Sheet ID (optional — uses env default if blank)
              </label>
              <input
                type="text"
                value={sheetId}
                onChange={e => setSheetId(e.target.value)}
                placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgVE2upms"
                className="w-full px-3 py-2 text-sm bg-muted/20 border border-border/40 rounded text-foreground placeholder:text-muted-foreground/35 focus:outline-none focus:border-primary/50"
              />
              <p className="text-xs text-muted-foreground/50">
                Find it in your Google Sheets URL after /d/ — rows will be appended automatically.
              </p>
            </div>

            {/* Process button */}
            <button
              onClick={process}
              disabled={!imageFile || loading}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded font-bold text-sm bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {loading ? (
                <><RefreshCw className="w-4 h-4 animate-spin" /> Processing with AI Vision…</>
              ) : (
                <><Zap className="w-4 h-4" /> Extract & Process Timecard</>
              )}
            </button>

            {error && (
              <div className="flex items-start gap-2 rounded-lg border border-rose-500/30 bg-rose-500/8 px-4 py-3">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                <p className="text-sm text-rose-300">{error}</p>
              </div>
            )}
          </div>

          {/* Right: Results */}
          <div className="space-y-4">
            {!result && !loading && (
              <div className="rounded-lg border border-border/30 bg-muted/5 flex flex-col items-center justify-center py-16 px-6 text-center h-full">
                <FileSpreadsheet className="w-10 h-10 text-muted-foreground/45 mb-3" />
                <p className="text-sm text-muted-foreground/50">Results will appear here</p>
                <p className="text-xs text-muted-foreground/35 mt-1">Upload a timecard screenshot and hit Process</p>
              </div>
            )}

            {result && (
              <div className="space-y-4">
                {/* Summary bar */}
                <div className="rounded-lg border border-border/40 bg-muted/5 px-4 py-3 flex flex-wrap gap-4 items-center">
                  <div className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary/70" />
                    <span className="text-sm font-bold">{result.entries.length} employee{result.entries.length !== 1 ? "s" : ""}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Clock className="w-4 h-4 text-primary/70" />
                    <span className="text-sm font-bold">
                      {result.entries.reduce((s, e) => s + e.total_hours, 0).toFixed(1)} total hours
                    </span>
                  </div>
                  <span className={`text-xs font-mono px-2 py-0.5 rounded border ${CONFIDENCE_COLOR[result.confidence]}`}>
                    {result.confidence.toUpperCase()} confidence
                  </span>
                  {result.sheet_row_start && (
                    <span className="text-xs text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Sheet row {result.sheet_row_start}+
                    </span>
                  )}
                </div>

                {/* Warnings */}
                {result.warnings.length > 0 && (
                  <div className="rounded-lg border border-amber-500/30 bg-amber-500/8 px-4 py-3 space-y-1">
                    {result.warnings.map((w, i) => (
                      <div key={i} className="flex items-start gap-2 text-xs text-amber-300">
                        <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" /> {w}
                      </div>
                    ))}
                  </div>
                )}

                {/* Entry table */}
                <div className="rounded-lg border border-border/40 overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border/40 bg-muted/10">
                          <th className="text-left px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Name</th>
                          <th className="text-right px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Reg</th>
                          <th className="text-right px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">OT</th>
                          <th className="text-right px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Total</th>
                          <th className="text-left px-3 py-2 font-mono uppercase tracking-widest text-muted-foreground/60">Dept</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.entries.map((e, i) => (
                          <tr key={i} className={`border-b border-border/20 last:border-0 ${i % 2 === 0 ? "" : "bg-muted/5"}`}>
                            <td className="px-3 py-2 font-medium text-foreground/90">{e.employee_name || "—"}</td>
                            <td className="px-3 py-2 text-right tabular-nums">{e.regular_hours}</td>
                            <td className={`px-3 py-2 text-right tabular-nums ${e.overtime_hours > 0 ? "text-amber-400 font-bold" : "text-muted-foreground/50"}`}>
                              {e.overtime_hours > 0 ? e.overtime_hours : "—"}
                            </td>
                            <td className="px-3 py-2 text-right tabular-nums font-bold text-foreground">{e.total_hours}</td>
                            <td className="px-3 py-2 text-muted-foreground/70">{e.department || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* CSV actions */}
                <div className="flex gap-2">
                  <button
                    onClick={downloadCsv}
                    className="flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded border border-primary/50 bg-primary/10 text-primary text-sm font-bold hover:bg-primary/20 transition-colors"
                  >
                    <Download className="w-4 h-4" /> Download Paycom CSV
                  </button>
                  <button
                    onClick={copyCsv}
                    className="flex items-center gap-2 px-3 py-2.5 rounded border border-border/40 bg-muted/10 text-sm text-foreground/80 hover:bg-muted/20 transition-colors"
                  >
                    {copied ? <CheckCircle2 className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                    {copied ? "Copied!" : "Copy CSV"}
                  </button>
                </div>

                <p className="text-xs text-muted-foreground/50 flex items-center gap-1.5">
                  <ExternalLink className="w-3 h-3" />
                  Paste the CSV into Paycom's bulk import, or upload the downloaded file directly.
                </p>
              </div>
            )}
          </div>
        </div>

        {/* Setup guide */}
        <div className="rounded-lg border border-border/30 bg-muted/5 px-5 py-4 mt-4">
          <p className="text-xs font-mono uppercase tracking-[0.2em] text-muted-foreground/60 mb-3">One-time Setup</p>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              {
                step: "1",
                title: "Create a Google Sheet",
                desc: "Create a new Google Sheet for timecard records. Copy the Sheet ID from the URL (the long string after /d/).",
              },
              {
                step: "2",
                title: "Set TIMECARD_SHEET_ID",
                desc: "Add TIMECARD_SHEET_ID to your environment secrets with your Sheet ID. Headers will be written automatically on first run.",
              },
              {
                step: "3",
                title: "Forward email attachments here",
                desc: "Screenshot arrives via email → save the attachment → drag it here. The pipeline runs in seconds. Download or auto-send to Paycom.",
              },
            ].map(s => (
              <div key={s.step} className="flex gap-3">
                <div className="w-6 h-6 rounded-full border border-primary/40 bg-primary/10 flex items-center justify-center text-xs font-bold text-primary shrink-0 mt-0.5">
                  {s.step}
                </div>
                <div>
                  <p className="text-sm font-bold text-foreground/90 mb-0.5">{s.title}</p>
                  <p className="text-xs text-muted-foreground/65 leading-relaxed">{s.desc}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
