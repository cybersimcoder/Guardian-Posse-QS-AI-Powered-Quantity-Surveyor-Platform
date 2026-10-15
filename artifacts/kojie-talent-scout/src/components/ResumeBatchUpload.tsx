import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { flagAndRedact, type DcraFlag } from "@workspace/nucleus-pcm";
import { Loader2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { uploadScoutResume, type ResumeRecord } from "@/lib/api";
import { ownerKey } from "@/lib/recruiting-forward-plan";
import { useSession } from "@/lib/auth";

export const MAX_BATCH_FILES = 20;
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPT_RE = /\.(pdf|docx|txt|md)$/i;
const PLAIN_RE = /\.(txt|md)$/i;

export type ItemStatus = "scanning" | "needs-decision" | "queued" | "uploading" | "saved" | "failed" | "skipped";
export interface BatchItem {
  id: number;
  file: File;
  status: ItemStatus;
  reason?: string;
  flags?: DcraFlag[];
}

export function validateFile(f: { name: string; size: number }): string | null {
  if (!ACCEPT_RE.test(f.name)) return "Unsupported file type. Use PDF, DOCX, TXT, or MD.";
  if (f.size === 0) return "File is empty.";
  if (f.size > MAX_FILE_BYTES) return "File exceeds the 20 MB limit.";
  return null;
}

function readText(file: File): Promise<string> {
  if (typeof file.text === "function") return file.text();
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(typeof r.result === "string" ? r.result : "");
    r.onerror = () => reject(r.error ?? new Error("read error"));
    r.readAsText(file);
  });
}

const TERMINAL: ItemStatus[] = ["saved", "failed", "skipped"];
const LABEL: Record<ItemStatus, string> = {
  scanning: "Scanning", "needs-decision": "Needs decision", queued: "Queued",
  uploading: "Uploading", saved: "Saved", failed: "Failed", skipped: "Skipped",
};

export function ResumeBatchUpload({ scoutId = null, contactId, onSaved }: { scoutId?: number | null; contactId?: number | null; onSaved?: (r: ResumeRecord) => void }) {
  const qc = useQueryClient();
  const session = useSession();
  const owner = ownerKey();
  const scope = `${session?.email ?? "anon"}|${owner}|${scoutId ?? "standalone"}|${contactId ?? "new"}`;
  const [allItems, setItems] = useState<BatchItem[]>([]);
  const [batchScope, setBatchScope] = useState<string | null>(null);
  const batchScopeRef = useRef<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  // Only items captured under the current scope are ever rendered, even before cleanup runs.
  const items = batchScope === scope ? allItems : [];
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const epoch = useRef(0);
  const busyRef = useRef(false); // synchronous guard: state updates are async
  const nextId = useRef(1);
  const itemsRef = useRef<BatchItem[]>([]);
  const scopeRef = useRef({ scope, owner, scoutId, contactId });
  scopeRef.current = { scope, owner, scoutId, contactId };
  const onSavedRef = useRef(onSaved);
  onSavedRef.current = onSaved;

  const update = useCallback((ep: number, id: number, patch: Partial<BatchItem>) => {
    if (ep !== epoch.current || batchScopeRef.current !== scopeRef.current.scope) return;
    const next = itemsRef.current.map((i) => (i.id === id ? { ...i, ...patch } : i));
    itemsRef.current = next;
    setItems(next);
  }, []);

  const uploadingId = items.find(i => i.status === "uploading")?.id;
  useEffect(() => {
    setElapsedSeconds(0);
    if (uploadingId === undefined) return;
    const started = Date.now();
    const timer = setInterval(() => setElapsedSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [uploadingId]);

  // Cancel client work on scope change/unmount. Already dispatched server work
  // may still complete; cancellation is never presented as rollback.
  useEffect(() => {
    return () => {
      epoch.current++;
      abortRef.current?.abort();
      abortRef.current = null;
      batchScopeRef.current = null;
      setBatchScope(null);
      busyRef.current = false;
      itemsRef.current = [];
      setItems([]);
      setRunning(false);
      setNotice(null);
    };
  }, [scope]);

  const run = useCallback(async (ep: number, startScope: string, ids: number[]) => {
    busyRef.current = true;
    setRunning(true);
    const ctl = new AbortController();
    abortRef.current = ctl;
    const live = () => ep === epoch.current && !ctl.signal.aborted && scopeRef.current.scope === startScope && batchScopeRef.current === startScope && ownerKey() === scopeRef.current.owner;
    for (const id of ids) {
      if (!live()) break;
      const it = itemsRef.current.find((i) => i.id === id);
      if (!it || it.status !== "queued") continue;
      update(ep, id, { status: "uploading", reason: undefined });
      try {
        // 4th arg: AbortSignal pins/cancels preparation and encoding (api helper extension).
        const res = await uploadScoutResume(
          scopeRef.current.scoutId, it.file, scopeRef.current.contactId ?? undefined, { signal: ctl.signal });
        // Write already happened server-side; record and invalidate regardless of scope.
        qc.invalidateQueries({ queryKey: ["scout-resumes"] });
        qc.invalidateQueries({ queryKey: ["recruiting-contacts"] });
        qc.invalidateQueries({ queryKey: ["vault"] });
        qc.invalidateQueries({ queryKey: ["resume-vault"] });
        qc.invalidateQueries({ queryKey: ["career"] });
        if (live()) onSavedRef.current?.(res.resume);
        update(ep, id, { status: "saved", reason: res.resume.parsed?.fullName ? `Parsed ${res.resume.parsed.fullName}, fit ${res.resume.fitScore ?? 0}%` : `Fit ${res.resume.fitScore ?? 0}%` });
      } catch (e) {
        if ((e as Error & { code?: string })?.code === "duplicate_resume") {
          update(ep, id, { status: "skipped", reason: "Duplicate resume: this exact file is already saved. No new copy was uploaded." });
          continue;
        }
        if ((e as Error & { code?: string })?.code === "candidate_history_unavailable") {
          update(ep, id, { status: "failed", reason: (e as Error).message });
          if (live()) setNotice("Queue stopped: candidate history storage needs an administrator's update. Remaining files were not sent.");
          ctl.abort();
          break;
        }
        // Uncertain outcome: refresh the saved list so a request that landed is visible.
        qc.invalidateQueries({ queryKey: ["scout-resumes"] });
        qc.invalidateQueries({ queryKey: ["recruiting-contacts"] });
        qc.invalidateQueries({ queryKey: ["vault"] });
        qc.invalidateQueries({ queryKey: ["resume-vault"] });
        qc.invalidateQueries({ queryKey: ["career"] });
        const aborted = ctl.signal.aborted || (e as Error)?.name === "AbortError";
        update(ep, id, { status: "failed", reason: aborted
          ? "Stopped before a response arrived. If the request was already sent it may have been saved; check the saved list before retrying."
          : `${(e as Error)?.message || "Upload failed."} If the connection dropped, this file may already have been saved; check the saved list before retrying.` });
      }
    }
    if (ep === epoch.current) {
      const next = itemsRef.current.map((i) => i.status === "queued"
        ? { ...i, status: "skipped" as const, reason: "Not started: queue stopped. Nothing was sent for this file." } : i);
      itemsRef.current = next;
      setItems(next);
      busyRef.current = false;
      setRunning(false);
    }
  }, [qc, update]);

  const maybeStart = useCallback((ep: number) => {
    const cur = itemsRef.current;
    if (ep !== epoch.current) return;
    if (cur.some((i) => i.status === "scanning" || i.status === "needs-decision")) return;
    const ids = cur.filter((i) => i.status === "queued").map((i) => i.id);
    if (ids.length === 0) { busyRef.current = false; setRunning(false); return; }
    void run(ep, scopeRef.current.scope, ids);
  }, [run]);

  async function onPick(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (files.length === 0) return;
    if (busyRef.current) return; // never overlap batches
    busyRef.current = true;
    setRunning(true);
    const ep = epoch.current;
    const over = files.length > MAX_BATCH_FILES;
    setNotice(over ? `Selected ${files.length} files; only the first ${MAX_BATCH_FILES} were taken. The rest were not queued.` : null);
    const batch: BatchItem[] = files.slice(0, MAX_BATCH_FILES).map((file) => {
      const err = validateFile(file);
      return { id: nextId.current++, file, status: err ? "failed" : PLAIN_RE.test(file.name) ? "scanning" : "queued", reason: err ?? undefined };
    });
    batchScopeRef.current = scopeRef.current.scope;
    setBatchScope(scopeRef.current.scope);
    itemsRef.current = batch;
    setItems(batch);
    for (const b of batch.filter((x) => x.status === "scanning")) {
      try {
        const text = await readText(b.file);
        const { flags, totalFlagged } = flagAndRedact(text);
        if (totalFlagged === 0) update(ep, b.id, { status: "queued" });
        else update(ep, b.id, { status: "needs-decision", flags, reason: "Possible PII/CUI found. Choose Upload anyway or Skip." });
      } catch (err) {
        update(ep, b.id, { status: "needs-decision", flags: [], reason: `Could not read this file to scan for sensitive data (${(err as Error)?.message || "read error"}). The scan did not run.` });
      }
    }
    // update() is async via setState but itemsRef is updated synchronously inside the updater only on flush; sync here
    await Promise.resolve();
    maybeStart(ep);
  }

  // After decisions, start once nothing is pending.
  const pending = items.find((i) => i.status === "needs-decision") ?? null;
  function decide(id: number, upload: boolean) {
    const ep = epoch.current;
    update(ep, id, upload
      ? { status: "queued", reason: "Uploaded by explicit choice after sensitive-data warning." }
      : { status: "skipped", reason: "Skipped by you after sensitive-data warning. Not uploaded." });
    maybeStart(ep);
  }

  function stop() {
    abortRef.current?.abort();
    // Cancels files not yet started. A file already uploading cannot be recalled and may still be saved.
    const ep = epoch.current;
    const next = itemsRef.current.map((i) => (i.status === "queued" || i.status === "needs-decision" || i.status === "scanning")
      ? { ...i, status: "skipped" as const, reason: "Not started: queue stopped. Nothing was sent for this file." } : i);
    itemsRef.current = next;
    setItems(next);
    if (!itemsRef.current.some((i) => i.status === "uploading")) { busyRef.current = false; setRunning(false); }
    void ep;
  }

  function retry(id: number) {
    if (busyRef.current) return;
    const it = itemsRef.current.find((i) => i.id === id);
    if (!it || it.status !== "failed" || validateFile(it.file)) return; // only user-initiated, only failed
    busyRef.current = true;
    const ep = epoch.current;
    update(ep, id, { status: "queued", reason: undefined });
    itemsRef.current = itemsRef.current.map((i) => (i.id === id ? { ...i, status: "queued" } : i));
    void run(ep, scopeRef.current.scope, [id]);
  }

  const count = (s: ItemStatus) => items.filter((i) => i.status === s).length;
  const active = items.some((i) => !TERMINAL.includes(i.status));
  const busy = running || active;

  return (
    <div data-testid="resume-batch-upload" className="text-xs">
      <label className={`inline-flex items-center gap-1.5 rounded-md border bg-background px-3 py-1.5 text-xs font-medium ${busy ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:bg-accent"}`}>
        {busy ? (<><Loader2 className="w-3.5 h-3.5 animate-spin" /> Processing batch</>) : (<><Plus className="w-3.5 h-3.5" /> Upload resumes</>)}
        <input data-testid="input-resume-files" type="file" multiple accept=".pdf,.docx,.txt,.md,application/pdf" className="hidden" onChange={onPick} disabled={busy} />
      </label>
      {items.length > 0 && (
        <div data-testid="resume-batch-results" className="mt-2 w-full min-w-0 rounded-md border bg-card p-2 text-left">
          <div className="mb-1 flex items-center justify-between gap-2">
            <span data-testid="batch-counts" className="text-muted-foreground">
              {items.length} files: {count("saved")} saved, {count("failed")} failed, {count("skipped")} skipped, {count("queued") + count("uploading") + count("scanning") + count("needs-decision")} pending
            </span>
            {busy && <Button size="sm" variant="outline" data-testid="button-stop-batch" onClick={stop}>Stop queue</Button>}
          </div>
          {uploadingId !== undefined && (
            <p data-testid="batch-progress" role="status" aria-live="polite" className="mb-1 text-muted-foreground">
              Processing file {items.findIndex(i => i.id === uploadingId) + 1} of {items.length}:{" "}
              {items.find(i => i.id === uploadingId)?.file.name} ({elapsedSeconds}s).
              {" "}Files run one at a time. Each may take 30–60 seconds; the per-file limit is 2 minutes.
            </p>
          )}
          {!busy && <p data-testid="batch-finished" role="status" className="mb-1 text-muted-foreground">Batch finished. Review saved, failed and skipped results below before retrying.</p>}
          {busy && <p className="mb-1 text-muted-foreground">Stopping cancels files not yet started. A file already uploading cannot be recalled and may still be saved.</p>}
          {notice && <p data-testid="batch-notice" className="mb-1 text-amber-300">{notice}</p>}
          <ul className="space-y-1">
            {items.map((i) => (
              <li key={i.id} data-testid={`batch-item-${i.file.name}`} data-status={i.status} className="flex flex-wrap items-center gap-2">
                <span className="font-medium break-all">{i.file.name}</span>
                <span className="rounded border px-1.5">{LABEL[i.status]}</span>
                {i.reason && <span className="text-muted-foreground">{i.reason}</span>}
                {i.status === "failed" && !validateFile(i.file) && !busy && (
                  <Button size="sm" variant="ghost" data-testid={`button-retry-${i.file.name}`} onClick={() => retry(i.id)}>Retry this file</Button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      <Dialog open={!!pending} onOpenChange={(open) => { if (!open && pending) decide(pending.id, false); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Possible PII/CUI detected in this file</DialogTitle>
            <DialogDescription>
              {pending?.file.name}: a quick in-browser scan (DCRA, GP-#58) {pending?.flags?.length ? "found patterns that look like personal or sensitive data" : "could not run"} before
              this file is sent for parsing. This is an informational, regex-based first pass, not a certified DLP
              scan, and it does not change what gets uploaded; the full resume text is still needed server-side to
              extract and score the candidate.
            </DialogDescription>
          </DialogHeader>
          {pending?.reason && !pending.flags?.length && <p className="text-sm text-destructive">{pending.reason}</p>}
          <div className="flex flex-wrap gap-1.5 py-2">
            {pending?.flags?.map((f) => (
              <span key={f.category} className="text-xs px-2 py-1 rounded-full border bg-muted text-muted-foreground">
                {f.category.replace(/_/g, " ")} × {f.count}
              </span>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" data-testid="button-skip-file" onClick={() => pending && decide(pending.id, false)}>Skip this file</Button>
            <Button data-testid="button-upload-anyway" onClick={() => pending && decide(pending.id, true)}>Upload anyway</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
