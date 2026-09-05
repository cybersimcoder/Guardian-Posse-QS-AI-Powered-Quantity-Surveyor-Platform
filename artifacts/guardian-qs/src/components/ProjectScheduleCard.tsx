/**
 * ProjectScheduleCard — inline Schedule Intelligence for /projects/:id.
 *
 * Purpose: let a PM drop an XER into the project page and immediately
 *   1. see this project's saved schedules (filtered by project_id),
 *   2. ask natural-language questions against the most recent snapshot,
 *   3. jump to the full /schedule-snapshot analyzer for deep work.
 *
 * The heavy lifting (parsing, persistence, diff, Q&A) all flows through the
 * existing /api/documents/parse-xer and /api/schedules/* endpoints — this
 * component only adds project-scoped framing so the user never leaves the
 * project page for the common "load it, ask about it" loop.
 *
 * Global (project_id IS NULL) snapshots stay invisible here by design; they
 * remain accessible from the standalone /schedule-snapshot page.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "wouter";
import {
  Upload, FileCode2, AlertTriangle, CheckCircle2, Loader2,
  Calendar, Activity, GitBranch, ExternalLink, Sparkles,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  SavedSchedulesPanel,
  SchedulesChat,
  DiffPanel,
  ActivityDrilldown,
} from "@/components/schedule-intelligence";

const API_BASE = getApiBase();

function fmtDate(s?: string | null) {
  if (!s) return "—";
  const d = new Date(s);
  return isNaN(d.getTime()) ? s : d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "2-digit" });
}

interface Props {
  projectId: string;        // qs_projects.id (route param, string)
  projectName?: string;
}

export default function ProjectScheduleCard({ projectId, projectName }: Props) {
  const [uploading, setUploading] = useState(false);
  const [error, setError]         = useState("");
  const [lastParse, setLastParse] = useState<any>(null);
  const [refreshKey, setRefresh]  = useState(0);
  const [activeSnapId, setActive] = useState<string | null>(null);
  const [chatOpen, setChatOpen]   = useState(false);
  const [diffPair, setDiffPair]   = useState<{ from: string; to: string } | null>(null);
  const [drillTaskCode, setDrill] = useState<string | null>(null);
  const [dragOver, setDragOver]   = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // ── Auto-pick the most recent project snapshot for chat target ─────────────
  // We refetch the scoped list ourselves (cheap — capped at 200) instead of
  // plumbing state up through SavedSchedulesPanel, so chat works the first
  // time the card renders even if no upload happened in this session.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch(
          `${API_BASE}/api/schedules?projectId=${encodeURIComponent(projectId)}`,
          { headers: apiHeaders() }
        );
        if (!r.ok) return;
        const data = await r.json();
        if (cancelled) return;
        const latest = data?.snapshots?.[0]?.id ?? null;
        setActive(prev => prev ?? latest);
      } catch { /* non-fatal */ }
    })();
    return () => { cancelled = true; };
  }, [projectId, refreshKey]);

  const onFiles = useCallback(async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const file = files[0];
    const ext  = file.name.toLowerCase().split(".").pop();
    // Accept Primavera XER and Deltek Cobra CSV exports. The backend
    // auto-detects the format from the file body; we just gate on extension
    // here to give a fast, clear error before sending megabytes over the wire.
    if (ext !== "xer" && ext !== "csv" && ext !== "txt") {
      setError("Upload a Primavera .xer or a Deltek Cobra .csv export. For .xlsx, save as CSV in Excel first.");
      return;
    }
    setError(""); setUploading(true); setLastParse(null);
    try {
      const text = await file.text();
      const res = await fetch(
        `${API_BASE}/api/documents/parse-xer`
          + `?filename=${encodeURIComponent(file.name)}`
          + `&projectId=${encodeURIComponent(projectId)}`,
        { method: "POST", headers: { ...apiHeaders(), "Content-Type": "text/plain" }, body: text }
      );
      if (!res.ok) {
        let msg = `Parse failed (${res.status})`;
        try { const b = await res.json(); msg = b?.message || b?.error || msg; } catch {}
        throw new Error(msg);
      }
      const data = await res.json();
      setLastParse(data);
      setActive(data.scheduleSnapshotId ?? null);
      setRefresh(k => k + 1);
    } catch (e: any) {
      setError(e?.message ?? "Failed to parse XER");
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }, [projectId]);

  const summary = useMemo(() => {
    const s = lastParse?.summary ?? {};
    return {
      activities: s.totalActivities ?? lastParse?.activityCount ?? null,
      critical:   s.criticalActivities ?? null,
      milestones: s.milestones ?? null,
      planStart:  lastParse?.project?.planStart ?? null,
      planEnd:    lastParse?.project?.planEnd ?? null,
    };
  }, [lastParse]);

  return (
    <section className="glass-panel rounded-2xl border border-border p-6 space-y-5" aria-labelledby="proj-sched-heading">
      <header className="flex items-baseline justify-between gap-3 flex-wrap">
        <div>
          <h2 id="proj-sched-heading" className="text-xl font-display font-bold text-foreground flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-primary" />
            Schedule Intelligence
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed max-w-2xl mt-1">
            Drop a Primavera <span className="font-mono text-foreground/80">.xer</span> or a
            Deltek Cobra <span className="font-mono text-foreground/80">.csv</span> export below to attach it to this project.
            The full schedule — activities, predecessors, resources, milestones — becomes queryable in plain English.
            Snapshots uploaded here are scoped to <span className="font-mono text-foreground/80">{projectName || `project ${projectId}`}</span>.
          </p>
        </div>
        <Link href="/schedule-snapshot">
          <a className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground hover:text-primary inline-flex items-center gap-1 shrink-0 min-h-[44px] px-2 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Full analyzer <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        </Link>
      </header>

      {/* ── Drop zone ─────────────────────────────────────────────────────── */}
      <div
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          onFiles(e.dataTransfer.files);
        }}
        onClick={() => fileRef.current?.click()}
        className={`relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-colors
          ${dragOver ? "border-primary bg-primary/10" : "border-border bg-background/30 hover:border-primary/50 hover:bg-primary/5"}
          ${uploading ? "pointer-events-none opacity-70" : ""}`}
        role="button"
        aria-label="Drop XER or Cobra CSV file to attach to project"
      >
        <input
          ref={fileRef}
          type="file"
          accept=".xer,.csv,.txt"
          className="hidden"
          onChange={(e) => onFiles(e.target.files)}
        />
        {uploading ? (
          <div className="flex flex-col items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            Parsing schedule…
          </div>
        ) : (
          <div className="flex flex-col items-center gap-2">
            <div className="p-2 rounded-lg bg-primary/10">
              <Upload className="w-5 h-5 text-primary" />
            </div>
            <p className="text-sm font-medium text-foreground">Drop XER or Cobra CSV here, or click to browse</p>
            <p className="text-[11px] text-muted-foreground font-mono">
              .xer · Primavera P6  ·  .csv · Deltek Cobra
            </p>
          </div>
        )}
      </div>

      {error && (
        <div className="flex items-start gap-2 p-3 rounded-lg border border-destructive/30 bg-destructive/10 text-xs text-destructive">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">{error}</span>
        </div>
      )}

      {/* ── Last upload summary (compact) ─────────────────────────────────── */}
      {lastParse && (
        <div className="p-4 rounded-xl border border-primary/30 bg-primary/5">
          <div className="flex items-center gap-2 mb-3">
            <CheckCircle2 className="w-4 h-4 text-primary" />
            <p className="text-sm font-semibold text-foreground">Attached to this project</p>
            <Badge className="text-[9px] font-mono bg-primary/10 text-primary border-primary/30">just now</Badge>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {summary.activities != null && (
              <Stat icon={<Activity className="w-3.5 h-3.5" />} label="Activities" value={summary.activities} />
            )}
            {summary.critical != null && (
              <Stat icon={<AlertTriangle className="w-3.5 h-3.5" />} label="Critical" value={summary.critical} />
            )}
            {summary.milestones != null && (
              <Stat icon={<GitBranch className="w-3.5 h-3.5" />} label="Milestones" value={summary.milestones} />
            )}
            {summary.planStart && (
              <Stat icon={<Calendar className="w-3.5 h-3.5" />} label="Plan start" value={fmtDate(summary.planStart)} />
            )}
            {summary.planEnd && (
              <Stat icon={<Calendar className="w-3.5 h-3.5" />} label="Plan end" value={fmtDate(summary.planEnd)} />
            )}
          </div>
        </div>
      )}

      {/* ── Saved schedules — scoped to this project ──────────────────────── */}
      <SavedSchedulesPanel
        projectId={projectId}
        refreshKey={refreshKey}
        currentId={activeSnapId}
        onCompare={(from, to) => setDiffPair({ from, to })}
        onAsk={(snapshotId) => { setActive(snapshotId); setChatOpen(true); }}
        onDeleted={(deletedId) => {
          setRefresh(k => k + 1);
          if (activeSnapId === deletedId) setActive(null);
        }}
      />

      {/* ── Diff panel (inline) ───────────────────────────────────────────── */}
      {diffPair && (
        <DiffPanel
          fromId={diffPair.from}
          toId={diffPair.to}
          onClose={() => setDiffPair(null)}
        />
      )}

      {/* ── Chat (only if we have a snapshot to talk to) ─────────────────── */}
      {activeSnapId ? (
        chatOpen ? (
          <SchedulesChat
            snapshotId={activeSnapId}
            onClose={() => setChatOpen(false)}
          />
        ) : (
          <Button
            variant="outline"
            onClick={() => setChatOpen(true)}
            className="w-full min-h-[44px] gap-2 border-primary/30 text-primary font-bold hover:bg-primary/10"
          >
            <Sparkles className="w-5 h-5" aria-hidden="true" />
            Ask the latest schedule anything
          </Button>
        )
      ) : (
        <p className="text-[11px] font-mono text-muted-foreground text-center py-2">
          Upload a schedule above to enable natural-language Q&A.
        </p>
      )}

      {/* ── Activity drilldown (modal-ish, triggered from saved list) ────── */}
      {drillTaskCode && activeSnapId && (
        <ActivityDrilldown
          snapshotId={activeSnapId}
          taskCode={drillTaskCode}
          onClose={() => setDrill(null)}
        />
      )}
    </section>
  );
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-center gap-1 text-muted-foreground text-[10px] font-mono uppercase tracking-wider">
        {icon}
        {label}
      </div>
      <div className="text-sm font-semibold text-foreground font-mono">{value}</div>
    </div>
  );
}
