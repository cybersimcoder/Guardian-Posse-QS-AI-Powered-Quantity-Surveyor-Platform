import { useState, useEffect, useRef } from "react";
import { useParams, Link } from "wouter";
import {
  ArrowLeft, Video, Calendar, Clock, Users, MapPin, FileText,
  Loader2, AlertCircle, Check, Edit2, Save, Upload, Download,
  ChevronDown, ChevronUp, Lock, Zap, Sparkles, ExternalLink,
} from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { crmFetch } from "@/lib/crm-api";

// ── Types ─────────────────────────────────────────────────────────────────────

interface MeetingFull {
  id: number;
  contactId?: number | null;
  dealId?: number | null;
  workOrderId?: number | null;
  title: string;
  meetingType: string;
  heldAt: string;
  durationMinutes?: number | null;
  attendees?: string | null;
  location?: string | null;
  notes?: string | null;
  transcriptText?: string | null;
  transcriptFileKey?: string | null;
  transcriptFilename?: string | null;
  outcome?: string | null;
  followUpRequired?: boolean | null;
  crtaReceiptHash?: string | null;
  contactName?: string | null;
  contactCompany?: string | null;
  dealTitle?: string | null;
  workOrderTitle?: string | null;
  createdAt: string;
  updatedAt: string;
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getApiBase() {
  const base = import.meta.env.BASE_URL ?? "/";
  const parts = base.replace(/\/$/, "").split("/");
  parts.pop();
  return parts.join("/") || "";
}

const TYPE_META: Record<string, { label: string; color: string }> = {
  discovery: { label: "Discovery",   color: "text-blue-400 border-blue-700/40 bg-blue-900/10" },
  demo:      { label: "Demo",        color: "text-purple-400 border-purple-700/40 bg-purple-900/10" },
  followup:  { label: "Follow-up",   color: "text-yellow-400 border-yellow-700/40 bg-yellow-900/10" },
  kickoff:   { label: "Kickoff",     color: "text-emerald-400 border-emerald-700/40 bg-emerald-900/10" },
  review:    { label: "Review",      color: "text-orange-400 border-orange-700/40 bg-orange-900/10" },
  checkin:   { label: "Check-in",    color: "text-teal-400 border-teal-700/40 bg-teal-900/10" },
  debrief:   { label: "Debrief",     color: "text-rose-400 border-rose-700/40 bg-rose-900/10" },
  closeout:  { label: "Close-out",   color: "text-muted-foreground border-border/40 bg-card/20" },
  onboarding:{ label: "Onboarding",  color: "text-sky-400 border-sky-700/40 bg-sky-900/10" },
  meeting:   { label: "Meeting",     color: "text-primary border-primary/40 bg-primary/5" },
};

function fmtFull(iso: string) {
  return new Date(iso).toLocaleString("en-US", {
    weekday: "long", year: "numeric", month: "long", day: "numeric",
    hour: "numeric", minute: "2-digit",
  });
}

// ── Editable Field ────────────────────────────────────────────────────────────

function EditableTextarea({ label, value, onSave }: {
  label: string; value: string; onSave: (v: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  async function save() {
    setSaving(true);
    setSaveError(null);
    try { await onSave(draft); setEditing(false); }
    catch (error) { setSaveError(error instanceof Error ? error.message : "Save failed."); }
    finally { setSaving(false); }
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground/60">{label}</span>
        {!editing && (
          <button onClick={() => { setDraft(value); setEditing(true); }}
            className="text-[10px] font-mono text-muted-foreground/40 hover:text-primary flex items-center gap-1 transition-colors">
            <Edit2 className="w-3 h-3" /> EDIT
          </button>
        )}
      </div>
      {editing ? (
        <div className="space-y-2">
          <textarea
            className="w-full bg-background border border-primary/40 px-2.5 py-2 text-sm font-mono focus:outline-none resize-none"
            rows={4}
            value={draft}
            onChange={e => setDraft(e.target.value)}
            autoFocus
          />
          <div className="flex gap-2">
            <button onClick={save} disabled={saving}
              className="flex items-center gap-1.5 px-3 py-1 bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 transition-colors disabled:opacity-50">
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} SAVE
            </button>
            <button onClick={() => setEditing(false)}
              className="px-3 py-1 border border-border/60 text-xs font-mono text-muted-foreground hover:border-border">
              CANCEL
            </button>
          </div>
          {saveError && <p className="text-xs font-mono text-red-400" role="alert">{saveError}</p>}
        </div>
      ) : (
        <div className="text-sm leading-relaxed text-muted-foreground whitespace-pre-wrap">
          {value || <span className="opacity-40 italic">None recorded</span>}
        </div>
      )}
    </div>
  );
}

// ── Transcript Section ────────────────────────────────────────────────────────

function TranscriptSection({ meeting, onRefresh }: { meeting: MeetingFull; onRefresh: () => Promise<void> }) {
  const [tab, setTab] = useState<"view"|"paste"|"upload">("view");
  const [pasteText, setPasteText] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState("");
  const [expanded, setExpanded] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const hasTranscript = !!(meeting.transcriptText || meeting.transcriptFileKey);

  async function saveTextTranscript() {
    if (!pasteText.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      const base = getApiBase();
      const res = await crmFetch(`${base}/api/crm/meetings/${meeting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcriptText: pasteText.trim() }),
      });
      if (!res.ok) {
        const e = await res.json().catch(() => ({}));
        throw new Error((e as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      await onRefresh();
      setTab("view");
      setPasteText("");
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed");
    } finally { setSaving(false); }
  }

  async function uploadFile(file: File) {
    setUploading(true);
    setUploadProgress("Requesting upload URL…");
    try {
      const base = getApiBase();

      // Step 1: Request presigned URL
      const urlRes = await crmFetch(`${base}/api/storage/uploads/request-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type || "text/plain" }),
      });
      if (!urlRes.ok) {
        const error = await urlRes.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error ?? `Failed to get upload URL (HTTP ${urlRes.status}).`);
      }
      const { uploadURL, objectPath } = await urlRes.json();

      // Step 2: Upload directly to GCS
      setUploadProgress("Uploading to secure storage…");
      const putRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type || "text/plain" },
        body: file,
      });
      if (!putRes.ok) throw new Error(`Transcript upload failed (HTTP ${putRes.status}).`);

      // Step 3: Confirm on meeting record
      setUploadProgress("Confirming record…");
      const confirmRes = await crmFetch(`${base}/api/crm/meetings/${meeting.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcriptFileKey: objectPath, transcriptFilename: file.name }),
      });
      if (!confirmRes.ok) {
        const error = await confirmRes.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error ?? `Failed to confirm transcript upload (HTTP ${confirmRes.status}).`);
      }

      setUploadProgress("Upload complete");
      await onRefresh();
      setTab("view");
    } catch (e) {
      setUploadProgress(`Upload error: ${e instanceof Error ? e.message : "Unknown error"}`);
      setSaveError(e instanceof Error ? e.message : "Transcript upload failed.");
    } finally { setUploading(false); }
  }

  async function downloadTranscript() {
    const base = getApiBase();
    setSaveError(null);
    try {
      const response = await crmFetch(`${base}/api/crm/meetings/${meeting.id}/transcript-file`);
      if (!response.ok) throw new Error(`Transcript download failed (HTTP ${response.status}).`);
      const blob = await response.blob();
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = meeting.transcriptFilename ?? "meeting-transcript";
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(href), 1000);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : "Transcript download failed.");
    }
  }

  return (
    <div className="border border-border/40 bg-card/10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 border-b border-border/30 gap-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Meeting Transcript</span>
          {hasTranscript && <span className="text-emerald-400 flex items-center gap-1 shrink-0"><Check className="w-3 h-3" /> ON RECORD</span>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {meeting.transcriptFileKey && (
            <button onClick={downloadTranscript}
              className="flex items-center gap-1.5 px-2.5 py-1 border border-border/60 text-[10px] font-mono text-muted-foreground hover:border-primary/40 hover:text-primary transition-colors">
              <Download className="w-3 h-3" /> DOWNLOAD {meeting.transcriptFilename ? `"${meeting.transcriptFilename}"` : "FILE"}
            </button>
          )}
          {!uploading && (
            <>
              <button onClick={() => setTab("paste")}
                className={`px-2.5 py-1 border text-[10px] font-mono transition-colors ${tab === "paste" ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:border-primary/40"}`}>
                PASTE TEXT
              </button>
              <button onClick={() => setTab("upload")}
                className={`px-2.5 py-1 border text-[10px] font-mono transition-colors ${tab === "upload" ? "border-primary bg-primary/10 text-primary" : "border-border/60 text-muted-foreground hover:border-primary/40"}`}>
                UPLOAD FILE
              </button>
            </>
          )}
        </div>
      </div>

      <div className="p-4 space-y-3">
        {saveError && <p className="flex items-center gap-1.5 text-xs font-mono text-red-400" role="alert"><AlertCircle className="w-3 h-3" />{saveError}</p>}
        {/* Paste text tab */}
        {tab === "paste" && (
          <div className="space-y-2">
            <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">
              Paste transcript text — replaces any existing text transcript
            </div>
            <textarea
              className="w-full bg-background border border-border/60 px-3 py-2 text-sm font-mono focus:outline-none focus:border-primary resize-none"
              rows={8}
              value={pasteText}
              onChange={e => setPasteText(e.target.value)}
              placeholder="Paste meeting transcript here…"
              autoFocus
            />
            <div className="flex gap-2">
              <button onClick={saveTextTranscript} disabled={saving || !pasteText.trim()}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-primary text-primary-foreground text-xs font-mono hover:bg-primary/90 transition-colors disabled:opacity-50">
                {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />} SAVE TRANSCRIPT
              </button>
              <button onClick={() => { setTab("view"); setPasteText(""); setSaveError(null); }}
                className="px-3 py-1.5 border border-border/60 text-xs font-mono text-muted-foreground">
                CANCEL
              </button>
            </div>
            {saveError && (
              <div className="flex items-center gap-1.5 text-[10px] font-mono text-red-400 mt-1">
                <AlertCircle className="w-3 h-3 shrink-0" /> {saveError}
              </div>
            )}
          </div>
        )}

        {/* Upload file tab */}
        {tab === "upload" && (
          <div className="space-y-3">
            <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">
              Upload transcript file (.txt, .pdf, .docx) — stored securely in object storage
            </div>
            {uploading ? (
              <div className="flex items-center gap-2 text-sm font-mono text-primary animate-pulse">
                <Loader2 className="w-4 h-4 animate-spin" /> {uploadProgress}
              </div>
            ) : (
              <div
                className="border-2 border-dashed border-border/40 p-8 text-center cursor-pointer hover:border-primary/40 transition-colors"
                onClick={() => fileRef.current?.click()}
                onDragOver={e => e.preventDefault()}
                onDrop={e => {
                  e.preventDefault();
                  const f = e.dataTransfer.files[0];
                  if (f) uploadFile(f);
                }}
              >
                <Upload className="w-8 h-8 mx-auto mb-2 text-muted-foreground/30" />
                <div className="text-sm font-mono text-muted-foreground">Click or drag to upload transcript</div>
                <div className="text-[10px] font-mono text-muted-foreground/50 mt-1">
                  .txt, .pdf, .docx, .md accepted — stored in encrypted object storage
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept=".txt,.pdf,.docx,.md,.rtf"
                  className="hidden"
                  onChange={e => { const f = e.target.files?.[0]; if (f) uploadFile(f); }}
                />
              </div>
            )}
            {!uploading && (
              <button onClick={() => setTab("view")} className="text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground">
                Cancel
              </button>
            )}
          </div>
        )}

        {/* View tab — existing transcript */}
        {tab === "view" && (
          <>
            {meeting.transcriptText ? (
              <div>
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[10px] font-mono text-muted-foreground/60">TEXT TRANSCRIPT ON RECORD</span>
                  <button onClick={() => setExpanded(e => !e)}
                    className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/40 hover:text-muted-foreground transition-colors">
                    {expanded ? <><ChevronUp className="w-3 h-3" /> COLLAPSE</> : <><ChevronDown className="w-3 h-3" /> EXPAND</>}
                  </button>
                </div>
                {expanded ? (
                  <div className="bg-background/50 border border-border/30 p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap text-foreground/80 max-h-96 overflow-y-auto">
                    {meeting.transcriptText}
                  </div>
                ) : (
                  <div className="text-xs text-muted-foreground line-clamp-3 leading-relaxed">
                    {meeting.transcriptText}
                  </div>
                )}
              </div>
            ) : meeting.transcriptFileKey ? (
              <div className="flex items-center gap-3 border border-emerald-700/30 bg-emerald-900/10 p-3">
                <FileText className="w-5 h-5 text-emerald-400 shrink-0" />
                <div>
                  <div className="text-sm text-emerald-400 font-mono">{meeting.transcriptFilename ?? "Transcript file"}</div>
                  <div className="text-[10px] font-mono text-muted-foreground/60 mt-0.5">
                    Stored in secure object storage · Use the Download button above to retrieve
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-xs font-mono text-muted-foreground/40 text-center py-4 border border-dashed border-border/20">
                NO TRANSCRIPT ON RECORD — USE "PASTE TEXT" OR "UPLOAD FILE" TO ADD ONE
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

export function MeetingMinutesSection({ meeting }: { meeting: MeetingFull }) {
  const auth = useGpAuthState();
  const [status, setStatus] = useState<"idle" | "generating" | "done" | "error">("idle");
  const [result, setResult] = useState<{ id: number; referenceNumber: string; subject: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  // Existing minutes state — loaded on mount
  const [existing, setExisting] = useState<{ id: number; referenceNumber: string; subject: string; body?: string | null } | null>(null);
  const [existingLoaded, setExistingLoaded] = useState(false);
  const [existingError, setExistingError] = useState<string | null>(null);
  const [existingReload, setExistingReload] = useState(0);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [minutesExpanded, setMinutesExpanded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setExisting(null);
    setExistingLoaded(false);
    setExistingError(null);
    if (auth.status !== "ready") {
      if (auth.status === "error") setExistingError(auth.error ?? "Could not establish an authenticated CRM session.");
      if (auth.status === "signed-out") setExistingError("Sign in to check for existing meeting minutes.");
      return () => { cancelled = true; };
    }
    async function checkExisting() {
      try {
        const base = getApiBase();
        const res = await crmFetch(`${base}/api/crm/meetings/${meeting.id}/minutes-status`);
        if (!res.ok) {
          const error = await res.json().catch(() => ({})) as { error?: string };
          throw new Error(error.error ?? `Could not check meeting minutes (HTTP ${res.status}).`);
        }
        const data = await res.json() as { exists: boolean; comm?: { id: number; referenceNumber: string; subject: string; body?: string | null } };
        if (!cancelled) {
          setExisting(data.exists && data.comm ? data.comm : null);
          setExistingLoaded(true);
        }
      } catch (error) {
        if (!cancelled) setExistingError(error instanceof Error ? error.message : "Could not check existing meeting minutes.");
      }
    }
    void checkExisting();
    return () => { cancelled = true; };
  }, [meeting.id, auth.status, auth.subject, auth.error, existingReload]);

  async function generate(force = false) {
    if (!meeting.workOrderId) {
      setErrorMsg("This meeting is not linked to a Work Order. Link it first to generate formal minutes.");
      setStatus("error");
      return;
    }
    setStatus("generating");
    setConfirmRegenerate(false);
    setErrorMsg("");
    try {
      const base = getApiBase();
      const url = `${base}/api/crm/meetings/${meeting.id}/generate-minutes${force ? "?force=true" : ""}`;
      const res = await crmFetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error((json as { error?: string }).error ?? `HTTP ${res.status}`);
      }
      const data = await res.json() as { id: number; referenceNumber: string; subject: string };
      setResult(data);
      setExisting({ id: data.id, referenceNumber: data.referenceNumber, subject: data.subject });
      setStatus("done");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Unknown error");
      setStatus("error");
    }
  }

  const hasExisting = existingLoaded && !!existing;

  return (
    <div className="border border-border/40 bg-card/10">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-3 border-b border-border/30 gap-3">
        <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-muted-foreground">
          <Sparkles className="w-3.5 h-3.5 text-teal-400 shrink-0" />
          <span className="truncate">Formal Meeting Minutes</span>
          {hasExisting && (
            <span className="flex items-center gap-1 text-teal-400 ml-1 shrink-0">
              <Check className="w-3 h-3" /> ON RECORD
            </span>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
        {hasExisting && (
          <a
            href={`${getApiBase()}/../communication-hub`}
            className="flex items-center gap-1.5 text-[10px] font-mono text-teal-400 hover:text-teal-300 transition-colors"
          >
            <ExternalLink className="w-3 h-3 shrink-0" /> VIEW IN REGISTER
          </a>
        )}
        {status === "done" && result && !hasExisting && (
          <a
            href={`${getApiBase()}/../communication-hub`}
            className="flex items-center gap-1.5 text-[10px] font-mono text-teal-400 hover:text-teal-300 transition-colors"
          >
            <ExternalLink className="w-3 h-3 shrink-0" /> VIEW IN REGISTER
          </a>
        )}
        </div>
      </div>

      <div className="p-4 space-y-3">
        {status === "idle" && (
          <div className="space-y-3">
            {existingError && (
              <div className="flex items-center gap-2 text-xs font-mono text-red-400" role="alert">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" /> {existingError}
                <button onClick={() => setExistingReload(value => value + 1)} className="underline">RETRY</button>
              </div>
            )}

            {/* Existing-minutes badge + inline preview */}
            {hasExisting && existing && (
              <div className="border border-teal-700/30 bg-teal-900/10">
                <div className="px-4 py-3 space-y-1">
                  <div className="text-[10px] font-mono text-teal-400 uppercase tracking-wide flex items-center gap-1.5">
                    <FileText className="w-3 h-3" /> Minutes already on record
                  </div>
                  <div className="text-sm font-mono text-foreground/80 leading-snug">{existing.subject}</div>
                  <div className="text-[10px] font-mono text-muted-foreground/60">
                    Ref: {existing.referenceNumber} · Comm ID: {existing.id}
                  </div>
                </div>
                {existing.body && (
                  <div className="border-t border-teal-700/20">
                    <button
                      onClick={() => setMinutesExpanded(e => !e)}
                      className="flex items-center gap-1.5 w-full px-4 py-2 text-[10px] font-mono text-teal-400/70 hover:text-teal-300 transition-colors"
                    >
                      {minutesExpanded
                        ? <><ChevronUp className="w-3 h-3" /> COLLAPSE MINUTES</>
                        : <><ChevronDown className="w-3 h-3" /> VIEW MINUTES</>}
                    </button>
                    {minutesExpanded && (
                      <div className="px-4 pb-4">
                        <div className="bg-background/50 border border-teal-700/20 p-4 text-xs font-mono leading-relaxed whitespace-pre-wrap text-foreground/80 max-h-96 overflow-y-auto">
                          {existing.body}
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {!hasExisting && (
              <p className="text-xs text-muted-foreground leading-relaxed">
                Generate an AI-drafted formal minutes document from the meeting notes, outcome, and transcript.
                The document will be saved to the Communication Register with a CRTA receipt.
              </p>
            )}

            {!meeting.workOrderId && (
              <div className="flex items-center gap-2 text-[10px] font-mono text-yellow-400 border border-yellow-700/30 bg-yellow-900/10 px-3 py-2">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                Meeting must be linked to a Work Order before minutes can be filed.
              </div>
            )}

            {/* Confirm-regenerate warning */}
            {confirmRegenerate && hasExisting && (
              <div className="border border-yellow-700/40 bg-yellow-900/10 px-4 py-3 space-y-2">
                <div className="flex items-center gap-2 text-xs font-mono text-yellow-400">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  This will permanently replace the existing minutes record. Continue?
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => generate(true)}
                    className="flex items-center gap-1.5 px-3 py-1.5 bg-yellow-900/40 border border-yellow-700/50 text-yellow-300 text-[10px] font-mono hover:bg-yellow-900/60 transition-colors"
                  >
                    <Sparkles className="w-3 h-3" /> YES, REGENERATE
                  </button>
                  <button
                    onClick={() => setConfirmRegenerate(false)}
                    className="px-3 py-1.5 border border-border/60 text-[10px] font-mono text-muted-foreground hover:border-border transition-colors"
                  >
                    CANCEL
                  </button>
                </div>
              </div>
            )}

            {!confirmRegenerate && (
              <button
                onClick={() => hasExisting ? setConfirmRegenerate(true) : generate(false)}
                disabled={!meeting.workOrderId || !existingLoaded || !!existingError}
                className="flex items-center gap-2 px-4 py-2 bg-teal-900/40 border border-teal-700/50 text-teal-300 text-xs font-mono hover:bg-teal-900/60 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {hasExisting ? "REGENERATE MEETING MINUTES" : "GENERATE MEETING MINUTES"}
              </button>
            )}
          </div>
        )}

        {status === "generating" && (
          <div className="flex items-center gap-3 text-sm font-mono text-teal-400 animate-pulse py-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            AI is drafting formal minutes… this may take up to 30 seconds
          </div>
        )}

        {status === "done" && result && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-mono text-teal-400">
              <Check className="w-4 h-4" /> Minutes generated and filed in the Communication Register
            </div>
            <div className="border border-teal-700/30 bg-teal-900/10 px-4 py-3 space-y-1">
              <div className="text-[10px] font-mono text-muted-foreground uppercase tracking-wide">Document Filed</div>
              <div className="text-sm font-mono text-foreground/90">{result.subject}</div>
              <div className="text-[10px] font-mono text-muted-foreground/60">
                Ref: {result.referenceNumber} · Comm ID: {result.id}
              </div>
            </div>
            <button
              onClick={() => setStatus("idle")}
              className="text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground transition-colors"
            >
              Back
            </button>
          </div>
        )}

        {status === "error" && (
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-sm font-mono text-red-400">
              <AlertCircle className="w-4 h-4" /> {errorMsg}
            </div>
            <button
              onClick={() => setStatus("idle")}
              className="text-[10px] font-mono text-muted-foreground/50 hover:text-muted-foreground transition-colors"
            >
              Try again
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
export default function MeetingDetail() {
  const params = useParams<{ id: string }>();
  const id = parseInt(params.id ?? "0");
  const auth = useGpAuthState();
  const [meeting, setMeeting] = useState<MeetingFull | null>(null);
  const [meetingSubject, setMeetingSubject] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const loadSequence = useRef(0);
  const authRef = useRef({ status: auth.status, subject: auth.subject });
  authRef.current = { status: auth.status, subject: auth.subject };

  async function load(showLoading = true) {
    if (auth.status !== "ready") return;
    const subject = auth.subject ?? "platform";
    const sequence = ++loadSequence.current;
    if (showLoading) setLoading(true);
    setLoadError(null);
    try {
      const base = getApiBase();
      const res = await crmFetch(`${base}/api/crm/meetings/${id}`);
      if (!res.ok) {
        const error = await res.json().catch(() => ({})) as { error?: string };
        throw new Error(error.error ?? `Could not load meeting (HTTP ${res.status}).`);
      }
      const data = await res.json() as MeetingFull;
      if (sequence === loadSequence.current && authRef.current.status === "ready" && (authRef.current.subject ?? "platform") === subject) {
        setMeeting(data);
        setMeetingSubject(subject);
      }
    } catch (error) {
      if (sequence === loadSequence.current && authRef.current.status === "ready" && (authRef.current.subject ?? "platform") === subject) {
        setLoadError(error instanceof Error ? error.message : "Could not load meeting.");
        if (!meeting || meeting.id !== id || meetingSubject !== subject) {
          setMeeting(null);
          setMeetingSubject(null);
        }
      }
    } finally {
      if (sequence === loadSequence.current && authRef.current.status === "ready" && (authRef.current.subject ?? "platform") === subject) setLoading(false);
    }
  }

  useEffect(() => {
    const subject = auth.subject ?? "platform";
    const sameMeeting = meetingSubject === subject && meeting?.id === id;
    loadSequence.current += 1;
    if ((auth.status === "loading" || auth.status === "error") && sameMeeting) {
      setLoading(false);
      return () => { loadSequence.current += 1; };
    }
    if (!sameMeeting) {
      setMeeting(null);
      setMeetingSubject(null);
      setActionError(null);
    }
    setLoadError(null);
    if (auth.status === "ready") {
      void load(sameMeeting ? false : true);
    } else {
      setLoading(auth.status === "loading");
      if (auth.status === "signed-out") setLoadError("Sign in to view this meeting.");
      if (auth.status === "error") setLoadError(auth.error ?? "Could not establish an authenticated CRM session.");
    }
    return () => { loadSequence.current += 1; };
  }, [id, auth.status, auth.subject, auth.error]);

  async function patch(data: Record<string, unknown>) {
    const base = getApiBase();
    setActionError(null);
    const response = await crmFetch(`${base}/api/crm/meetings/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => ({})) as { error?: string };
      const message = error.error ?? `Could not save meeting (HTTP ${response.status}).`;
      setActionError(message);
      throw new Error(message);
    }
    await load();
  }

  const currentSubject = auth.subject ?? "platform";
  const matchingMeeting = meetingSubject === currentSubject && meeting?.id === id ? meeting : null;
  if (loading && !matchingMeeting) return (
    <div className="flex items-center justify-center h-64 gap-2 text-primary font-mono text-sm animate-pulse">
      <Loader2 className="w-4 h-4 animate-spin" /> LOADING MEETING…
    </div>
  );

  const visibleMeeting = auth.status !== "signed-out" ? matchingMeeting : null;
  if (!visibleMeeting) return (
    <div className="flex flex-col items-center justify-center h-64 gap-2 text-muted-foreground font-mono">
      {loadError ? <AlertCircle className="w-8 h-8 opacity-50 text-red-400" /> : <Video className="w-8 h-8 opacity-30" />}
      {loadError ? <span role="alert" data-testid="status-meeting-detail-error">{loadError}</span> : "MEETING NOT FOUND"}
      {auth.status === "ready" && loadError && (
        <button onClick={() => void load()} className="text-primary text-sm mt-1" data-testid="button-retry-meeting-detail">RETRY</button>
      )}
      <Link href="/meetings" className="text-primary text-sm mt-2">← Back to Meeting Log</Link>
    </div>
  );

  const meetingRecord = visibleMeeting;
  const tm = TYPE_META[meetingRecord.meetingType] ?? TYPE_META.meeting;
  const meetingLogHref = meetingRecord.contactId
    ? `/meetings?contactId=${meetingRecord.contactId}${meetingRecord.dealId ? `&dealId=${meetingRecord.dealId}` : ""}`
    : "/meetings";

  return (
    <div className="space-y-6 h-full flex flex-col overflow-y-auto pb-6">
      {/* Back */}
      <div className="flex-shrink-0">
        <Link href={meetingLogHref} className="inline-flex min-h-11 items-center gap-1.5 text-sm text-primary hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Saved Meetings
        </Link>
      </div>

      {/* Header */}
      <div className="flex-shrink-0 space-y-2 border border-border bg-card p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 flex-wrap">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold tracking-tight">{meetingRecord.title}</h1>
            <p className="text-sm text-muted-foreground">Saved CRM meeting</p>
            <div className="flex items-center gap-3 flex-wrap">
              <span className={`px-2 py-0.5 border text-[10px] font-mono ${tm.color}`}>{tm.label}</span>
              <span className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                <Calendar className="w-3.5 h-3.5" />{fmtFull(meetingRecord.heldAt)}
              </span>
              {meetingRecord.durationMinutes && (
                <span className="flex items-center gap-1.5 text-xs font-mono text-muted-foreground">
                  <Clock className="w-3.5 h-3.5" />{meetingRecord.durationMinutes} min
                </span>
              )}
              {meetingRecord.followUpRequired && (
                <span className="flex items-center gap-1.5 text-xs font-mono text-yellow-400">
                  <AlertCircle className="w-3.5 h-3.5" /> Follow-up Required
                </span>
              )}
            </div>
          </div>
          <button
            onClick={() => void patch({ followUpRequired: !meetingRecord.followUpRequired }).catch(error => setActionError(error instanceof Error ? error.message : "Save failed."))}
            className={`flex items-center gap-1.5 px-3 py-1.5 border text-xs font-mono transition-colors ${
              meetingRecord.followUpRequired
                ? "border-yellow-700/40 bg-yellow-900/20 text-yellow-400 hover:bg-yellow-900/10"
                : "border-border/60 text-muted-foreground hover:border-yellow-700/40 hover:text-yellow-400"
            }`}
          >
            <AlertCircle className="w-3.5 h-3.5" />
            {meetingRecord.followUpRequired ? "CLEAR FOLLOW-UP" : "FLAG FOLLOW-UP"}
          </button>
        </div>
        {loadError && <p className="text-xs font-mono text-red-400" role="alert" data-testid="status-meeting-detail-reload-error">{loadError}</p>}
        {actionError && <p className="text-xs font-mono text-red-400" role="alert" data-testid="status-meeting-save-error">{actionError}</p>}
      </div>

      {/* Context cards */}
      <div className="flex-shrink-0 grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { icon: Users,   label: "Contact",    value: meetingRecord.contactName ?? "—",    sub: meetingRecord.contactCompany },
          { icon: MapPin,  label: "Location",   value: meetingRecord.location ?? "—",       sub: null },
          { icon: Users,   label: "Attendees",  value: meetingRecord.attendees ?? "—",      sub: null },
          { icon: Video,   label: "Work Order", value: meetingRecord.workOrderTitle ?? (meetingRecord.dealTitle ?? "—"), sub: null },
        ].map(({ icon: Icon, label, value, sub }) => (
          <div key={label} className="border border-border/40 bg-card/20 px-3 py-2">
            <div className="text-[10px] font-mono uppercase text-muted-foreground/60 flex items-center gap-1.5 mb-1">
              <Icon className="w-3 h-3" />{label}
            </div>
            <div className="text-sm font-mono truncate">{value}</div>
            {sub && <div className="text-[10px] text-muted-foreground/50 truncate">{sub}</div>}
          </div>
        ))}
      </div>

      {/* Links */}
      <div className="flex-shrink-0 flex flex-wrap gap-2">
        {meetingRecord.contactId && (
          <Link href={`/contacts/${meetingRecord.contactId}`}
            className="text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors border border-border/30 px-2.5 py-1">
            → Contact Record
          </Link>
        )}
        {meetingRecord.contactId && (
          <Link href={`/brief?contactId=${meetingRecord.contactId}`}
            className="flex items-center gap-1 text-[10px] font-mono text-primary border border-primary/40 bg-primary/5 hover:bg-primary/15 transition-colors px-2.5 py-1">
            <Zap className="w-3 h-3" /> Prepare Brief
          </Link>
        )}
        <Link href="/secure-comms"
          className="flex items-center gap-1 text-[10px] font-mono text-violet-400 border border-violet-400/40 bg-violet-400/5 hover:bg-violet-400/15 transition-colors px-2.5 py-1">
          <Lock className="w-3 h-3" /> Secure Channel
        </Link>
        {meetingRecord.dealId && (
          <Link href={`/deals/${meetingRecord.dealId}`}
            className="text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors border border-border/30 px-2.5 py-1">
            → Deal Record
          </Link>
        )}
        {meetingRecord.workOrderId && (
          <Link href={`/work-orders/${meetingRecord.workOrderId}`}
            className="text-[10px] font-mono text-muted-foreground/50 hover:text-primary transition-colors border border-border/30 px-2.5 py-1">
            → Work Order
          </Link>
        )}
      </div>

      {/* Notes */}
      <div className="flex-shrink-0 border border-border/40 bg-card/10 p-4">
        <EditableTextarea
          label="Meeting Notes"
          value={meetingRecord.notes ?? ""}
          onSave={v => patch({ notes: v })}
        />
      </div>

      {/* Outcome */}
      <div className="flex-shrink-0 border border-border/40 bg-card/10 p-4">
        <EditableTextarea
          label="Outcome & Next Steps"
          value={meetingRecord.outcome ?? ""}
          onSave={v => patch({ outcome: v })}
        />
      </div>

      {/* Transcript */}
      <div className="flex-shrink-0">
        <TranscriptSection meeting={meetingRecord} onRefresh={load} />
      </div>

      {/* Generate Meeting Minutes */}
      <div className="flex-shrink-0">
        <MeetingMinutesSection meeting={meetingRecord} />
      </div>

      {/* CRTA Footer */}
      <div className="flex-shrink-0 border border-border/30 bg-card/10 p-3 flex items-center gap-2 text-[10px] font-mono text-muted-foreground/50">
        <Lock className="w-3 h-3" />
        CRTA-CR: {meetingRecord.crtaReceiptHash?.slice(0, 32) ?? "—"} · Created: {new Date(meetingRecord.createdAt).toLocaleDateString()} · Updated: {new Date(meetingRecord.updatedAt).toLocaleDateString()}
      </div>
    </div>
  );
}
