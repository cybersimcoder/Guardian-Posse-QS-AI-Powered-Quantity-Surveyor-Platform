import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { AlertCircle, Download, FileUp, Loader2, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { importScoutCsv, previewScoutCsv, SCOUT_CSV_TEMPLATE, type ScoutImportResult } from "@/lib/scout-workspace-api";
import { TRACKING_KEY } from "@/components/ScoutPipelineTags";

export const MAX_CSV_BYTES = 1024 * 1024;

export function validateCsvFile(f: { name: string; size: number }): string | null {
  if (!f.name.toLowerCase().endsWith(".csv")) return "Choose a .csv file.";
  if (f.size > MAX_CSV_BYTES) return "File is larger than the 1 MiB limit.";
  if (f.size === 0) return "File is empty.";
  return null;
}

export function ScoutBulkImport({ onImported }: { onImported: (firstScoutId: number | null) => void }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ScoutImportResult | null>(null);
  const [result, setResult] = useState<ScoutImportResult | null>(null);
  const [busy, setBusy] = useState<null | "preview" | "import">(null);
  const [error, setError] = useState<string | null>(null);
  const seq = useRef(0);

  function reset() {
    seq.current++;
    setFileName(""); setCsv(null); setFileError(null); setPreview(null); setResult(null); setBusy(null); setError(null);
  }
  function download() {
    const url = URL.createObjectURL(new Blob([SCOUT_CSV_TEMPLATE], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url; a.download = "scout-template.csv"; a.click();
    URL.revokeObjectURL(url);
  }
  async function onFile(file: File | undefined) {
    const my = ++seq.current;
    setPreview(null); setResult(null); setError(null); setCsv(null); setFileError(null);
    if (!file) { setFileName(""); return; }
    setFileName(file.name);
    const bad = validateCsvFile(file);
    if (bad) { setFileError(bad); return; }
    const text = await new Promise<string>((res, rej) => {
      const fr = new FileReader();
      fr.onload = () => res(String(fr.result ?? ""));
      fr.onerror = () => rej(fr.error);
      fr.readAsText(file);
    }).catch(() => null);
    if (my !== seq.current) return;
    if (text === null) { setFileError("Could not read file."); return; }
    setCsv(text);
  }
  async function runPreview() {
    if (!csv || busy) return;
    const my = ++seq.current;
    setBusy("preview"); setError(null);
    try {
      const r = await previewScoutCsv(csv);
      if (my === seq.current) setPreview(r);
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    } finally {
      if (my === seq.current) setBusy(null);
    }
  }
  const rowErrors = preview ? preview.rows.some((r) => r.errors.length > 0) : false;
  const canCommit = !!preview && !!csv && !busy && preview.invalid === 0 && !rowErrors && preview.valid > 0;
  async function commit() {
    if (!canCommit || !csv) return;
    const my = ++seq.current;
    setBusy("import"); setError(null);
    try {
      const r = await importScoutCsv(csv);
      if (my !== seq.current) return;
      setResult(r); setPreview(null);
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["scouts"] }),
        qc.invalidateQueries({ queryKey: [TRACKING_KEY] }),
      ]);
      onImported(r.sequences[0]?.id ?? null);
    } catch (e) {
      if (my === seq.current) setError((e as Error).message);
    } finally {
      if (my === seq.current) setBusy(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { if (busy) return; if (!v) reset(); setOpen(v); }}>
      <DialogTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5" data-testid="button-bulk-scouts"><Upload className="w-4 h-4" />Bulk CSV</Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display">Bulk create scouts from CSV</DialogTitle>
          <DialogDescription>
            Each row becomes a saved role brief, not a person. Import never runs a search or sends anything.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-sm">
          <p className="text-xs text-muted-foreground" data-testid="text-pause-defaults">
            Pause defaults: rows without a status are created as paused, so nothing is eligible to run until you activate it. Scouts here only store briefs; outreach still needs your approval.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" variant="ghost" className="gap-1.5" onClick={download} data-testid="button-download-template">
              <Download className="w-3.5 h-3.5" />Download template
            </Button>
            <label className="inline-flex items-center gap-1.5 text-xs">
              <span className="sr-only">CSV file (max 1 MiB)</span>
              <input data-testid="input-csv-file" type="file" accept=".csv,text/csv" disabled={!!busy}
                onChange={(e) => { const f = e.target.files?.[0]; void onFile(f); e.target.value = ""; }} />
            </label>
            <span className="text-[11px] text-muted-foreground font-mono">.csv, max 1 MiB</span>
          </div>
          {fileName && !fileError && <div className="text-xs font-mono"><FileUp className="inline w-3 h-3 mr-1" />{fileName}</div>}
          {fileError && <p role="alert" className="text-xs text-destructive" data-testid="text-file-error">{fileError}</p>}
          {error && <p role="alert" className="text-xs text-destructive flex gap-1"><AlertCircle className="w-3.5 h-3.5 shrink-0" />{error}</p>}

          {preview && (
            <div className="space-y-2" data-testid="panel-preview">
              <div className="text-xs font-mono">
                {preview.valid} valid · {preview.duplicates} duplicate · {preview.invalid} with errors
              </div>
              <ul className="max-h-60 overflow-y-auto divide-y divide-border rounded border border-border">
                {preview.rows.map((r) => (
                  <li key={r.row} className="p-2 text-xs" data-testid={`preview-row-${r.row}`}>
                    <div className="font-medium">Row {r.row}: {r.name || "(no name)"} <span className="text-muted-foreground font-normal">{r.roleTitle}</span></div>
                    <div className="text-muted-foreground">status {r.status}</div>
                    {r.duplicate && <div className="text-amber-300">Duplicate of an existing or earlier scout; will be skipped.</div>}
                    {r.errors.map((er, i) => <div key={i} className="text-destructive">{er}</div>)}
                  </li>
                ))}
              </ul>
              {!canCommit && !busy && (
                <p className="text-[11px] text-muted-foreground">
                  {preview.valid === 0 ? "No valid rows to import." : "Fix every row error in the CSV and choose the file again."}
                </p>
              )}
            </div>
          )}
          {result && (
            <div role="status" className="rounded border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs" data-testid="text-import-result">
              Created {result.imported} scout{result.imported === 1 ? "" : "s"}; {result.duplicates} duplicate{result.duplicates === 1 ? "" : "s"} skipped. Scouts are paused or as listed in your file; nothing was run.
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" size="sm" onClick={runPreview} disabled={!csv || !!busy || !!fileError} data-testid="button-preview-csv">
              {busy === "preview" && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}Preview
            </Button>
            <Button size="sm" onClick={commit} disabled={!canCommit} data-testid="button-commit-csv">
              {busy === "import" && <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />}Create scouts
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
