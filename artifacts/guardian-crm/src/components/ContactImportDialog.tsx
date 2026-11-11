import { useRef, useState, type RefObject } from "react";
import { customFetch, type CrmContactImportResult } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Loader2, FileUp, RotateCcw } from "lucide-react";

export type ImportResult = CrmContactImportResult;
export type ImportRowStatus = ImportResult["rows"][number]["status"];

export const MAX_IMPORT_BYTES = 1024 * 1024;
export const MAX_IMPORT_ROWS = 500;

function errMsg(e: unknown): string {
  const data = (e as { data?: unknown })?.data;
  if (data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string") return (data as { error: string }).error;
  return e instanceof Error ? e.message : "Request failed.";
}

function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result ?? ""));
    r.onerror = () => rej(r.error);
    r.readAsText(file);
  });
}

const STATUS_CLS: Record<ImportRowStatus, string> = {
  ready: "text-primary border-primary/40",
  imported: "text-emerald-400 border-emerald-400/40",
  duplicate: "text-amber-400 border-amber-400/40",
  invalid: "text-red-400 border-red-400/40",
};

export default function ContactImportDialog({ open, onOpenChange, returnFocusRef }: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  returnFocusRef?: RefObject<HTMLButtonElement | null>;
}) {
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const fileReadVersion = useRef(0);
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<null | "preview" | "import">(null);

  function reset() {
    fileReadVersion.current++;
    setFileName(""); setCsv(""); setResult(null); setError("");
    if (inputRef.current) inputRef.current.value = "";
  }

  function handleOpenChange(next: boolean) {
    if (pending) return;
    if (!next) reset();
    onOpenChange(next);
  }

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    if (pending) return;
    const file = e.target.files?.[0];
    const version = ++fileReadVersion.current;
    setResult(null); setError(""); setCsv(""); setFileName("");
    if (!file) return;
    if (!/\.csv$/i.test(file.name)) { setError("CSV files only. Save the workbook as CSV first."); return; }
    if (file.size > MAX_IMPORT_BYTES) { setError("File exceeds 1 MiB limit."); return; }
    try {
      const text = await readText(file);
      if (fileReadVersion.current !== version) return;
      // Only the server's CSV parser can count records: quoted notes may span many lines.
      setFileName(file.name); setCsv(text);
    } catch {
      if (fileReadVersion.current === version) setError("Could not read this file. Select it again.");
    }
  }

  async function run(mode: "preview" | "import") {
    if (!csv || pending) return;
    setPending(mode); setError("");
    try {
      const res = await customFetch<ImportResult>("/api/crm/contacts/import", {
        method: "POST", responseType: "json", body: JSON.stringify({ csv, mode }),
      });
      setResult(res);
      if (mode === "import") await qc.invalidateQueries();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setPending(null);
    }
  }

  const s = result?.summary;
  const committed = result?.mode === "import";
  const canImport = !!result && !committed && !!s && s.invalid === 0 && s.ready > 0 && !pending;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl p-0 gap-0 border-border rounded-none max-h-[100dvh] flex flex-col" data-testid="dialog-contact-import"
        onCloseAutoFocus={event => {
          if (returnFocusRef?.current) {
            event.preventDefault();
            returnFocusRef.current.focus();
          }
        }}>
        <DialogHeader className="pl-5 pr-12 py-3 border-b border-border flex-shrink-0 text-left">
          <DialogTitle className="text-sm font-bold font-mono tracking-wider">IMPORT CONTACTS</DialogTitle>
          <DialogDescription className="text-[10px] font-mono text-muted-foreground">
            CSV only, max 1 MiB / {MAX_IMPORT_ROWS} contacts. Save spreadsheets as CSV first. Business-card photos are not included. No outreach is sent and existing records are never changed.
          </DialogDescription>
        </DialogHeader>

        <div className="overflow-y-auto flex-1 p-4 sm:p-5 space-y-4">
          <div className="text-[10px] font-mono text-muted-foreground">
            Columns: firstName, lastName, email, phone, company, title, stage, tags (JSON array), notes. Original spreadsheet exports are also accepted.
          </div>
          <label className={`flex items-center gap-3 border border-dashed border-border/60 px-3 py-3 font-mono text-xs ${pending ? "opacity-50 cursor-not-allowed" : "cursor-pointer hover:border-primary"}`}>
            <FileUp className="w-4 h-4 text-primary" aria-hidden="true" />
            <span data-testid="text-import-filename">{fileName || "SELECT CSV FILE"}</span>
            <input ref={inputRef} type="file" accept=".csv,text/csv" className="sr-only" disabled={!!pending} onChange={onFile} data-testid="input-import-file" aria-label="CSV file" />
          </label>

          {error && <p className="text-xs text-red-400 font-mono" role="alert" data-testid="text-import-error">{error}</p>}

          {s && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-px bg-border/50 border border-border/50 font-mono" data-testid="summary-import">
              {([["TOTAL", s.total], ["READY", s.ready], ["IMPORTED", s.imported], ["DUPLICATE", s.duplicates], ["INVALID", s.invalid]] as const).map(([k, v]) => (
                <div key={k} className="bg-card/60 px-3 py-2">
                  <div className="text-[10px] text-muted-foreground tracking-wider">{k}</div>
                  <div className="text-lg font-bold" data-testid={`text-summary-${k.toLowerCase()}`}>{v}</div>
                </div>
              ))}
            </div>
          )}

          {committed && <p className="text-xs font-mono text-emerald-400" data-testid="text-import-complete">IMPORT COMMITTED. {s?.imported} contacts added; duplicates skipped. No outreach sent.</p>}
          {s && !committed && s.invalid > 0 && <p className="text-xs font-mono text-red-400">Fix {s.invalid} invalid row(s) in the CSV and preview again.</p>}

          {result && (
            <div className="border border-border/50 bg-card/30 max-h-72 overflow-auto">
              <Table>
                <TableHeader className="bg-sidebar sticky top-0">
                  <TableRow className="border-border/50 hover:bg-transparent">
                    {["Row", "Name", "Company", "Email", "Status", "Reason"].map(h => <TableHead key={h} className="font-mono text-xs text-muted-foreground uppercase">{h}</TableHead>)}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {result.rows.map(r => (
                    <TableRow key={r.row} className="border-border/50" data-testid={`row-import-${r.row}`}>
                      <TableCell className="font-mono text-xs">{r.row}</TableCell>
                      <TableCell className="text-sm">{r.name || "-"}</TableCell>
                      <TableCell className="text-sm">{r.company || "-"}</TableCell>
                      <TableCell className="font-mono text-xs">{r.email || "-"}</TableCell>
                      <TableCell><span className={`border px-1.5 py-0.5 text-[10px] font-mono uppercase ${STATUS_CLS[r.status]}`} data-testid={`status-import-${r.row}`}>{r.status}</span></TableCell>
                      <TableCell className="text-xs text-muted-foreground">{r.reason || ""}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2 px-4 sm:px-5 py-3 border-t border-border flex-shrink-0">
          {!committed && (
            <Button type="button" variant="outline" disabled={!csv || !!pending} onClick={() => run("preview")} className="font-mono rounded-none gap-2 h-11 sm:h-9" data-testid="button-import-preview">
              {pending === "preview" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {result ? "RE-PREVIEW" : "PREVIEW"}
            </Button>
          )}
          {!committed && (
            <Button type="button" disabled={!canImport} onClick={() => run("import")} className="font-mono rounded-none gap-2 flex-1 h-11 sm:h-9" data-testid="button-import-confirm">
              {pending === "import" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              {pending === "import" ? "IMPORTING..." : `CONFIRM IMPORT${s ? ` (${s.ready})` : ""}`}
            </Button>
          )}
          {(committed || error) && (
            <Button type="button" variant="outline" disabled={!!pending} onClick={reset} className="font-mono rounded-none gap-2 h-11 sm:h-9" data-testid="button-import-reset">
              <RotateCcw className="w-3.5 h-3.5" /> NEW FILE
            </Button>
          )}
          <Button type="button" variant="outline" disabled={!!pending} onClick={() => handleOpenChange(false)} className="font-mono rounded-none h-11 sm:h-9 ml-auto" data-testid="button-import-close">
            {committed ? "DONE" : "CANCEL"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
