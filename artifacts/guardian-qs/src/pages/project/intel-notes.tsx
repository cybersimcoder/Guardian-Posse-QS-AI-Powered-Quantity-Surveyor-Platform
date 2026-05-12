import { useState, useEffect, useRef } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  NotebookPen, Plus, Loader2, XCircle, Pin, PinOff, Trash2,
  Sparkles, FileText, Tag, Building2, Filter, Search,
  ChevronDown, BarChart2, Camera, Truck, Network,
  CalendarDays, BookOpen, CheckCircle2, AlertTriangle,
  ClipboardList, Send, RotateCcw, Download, Layers,
  ClipboardCheck, Clock, ShieldAlert, TrendingUp,
  Bot, Cpu, ArrowRightLeft, Zap, CircleCheck, ChevronRight,
  Mail, CalendarClock, RefreshCw, Settings2,
} from "lucide-react";

const API_BASE = getApiBase();

const NOTE_TYPES = [
  { value: "observation",   label: "Observation",   color: "text-blue-400",   bg: "bg-blue-400/10 border-blue-400/30" },
  { value: "recommendation",label: "Recommendation",color: "text-green-400",  bg: "bg-green-400/10 border-green-400/30" },
  { value: "risk",          label: "Risk",          color: "text-red-400",    bg: "bg-red-400/10 border-red-400/30" },
  { value: "action",        label: "Action",        color: "text-orange-400", bg: "bg-orange-400/10 border-orange-400/30" },
  { value: "vendor-note",   label: "Vendor Note",   color: "text-purple-400", bg: "bg-purple-400/10 border-purple-400/30" },
  { value: "compliance",    label: "Compliance",    color: "text-yellow-400", bg: "bg-yellow-400/10 border-yellow-400/30" },
  { value: "report",        label: "Report",        color: "text-teal-400",   bg: "bg-teal-400/10 border-teal-400/30" },
];

const INDUSTRIES = [
  { value: "nuclear-dd",   label: "Nuclear D&D" },
  { value: "hvac",         label: "HVAC" },
  { value: "construction", label: "Construction" },
  { value: "piping",       label: "Piping / Plumbing" },
  { value: "electrical",   label: "Electrical" },
  { value: "machining",    label: "Machining / Mfg" },
  { value: "cybersecurity",label: "Cybersecurity" },
];

interface Metrics {
  noteCount: number; vendorCount: number; todoCount: number;
  photoCount: number; calendarEvents: number;
  vendorRisk: { critical: number; high: number; medium: number; low: number };
}

interface GmailStatus {
  configured: boolean;
  email: string | null;
  label: string;
  setupSteps: string[] | null;
}

interface CalendarEvent {
  id: string;
  type: string;
  date: string;
  title: string;
  projectId?: number;
}

interface IntelNote {
  id: number; title: string; body: string; noteType: string;
  industry: string; tags: string[]; linkedVendors: number[];
  linkedDocs: string[]; pinned: boolean; isPrivate: boolean;
  userEmail?: string; createdAt: string; updatedAt: string;
  // Baseline & reasoning
  baselineId?: number | null;
  rationale?: string | null;
  confidence?: string | null;
  predictedImpact?: string | null;
  dataSource?: string | null;
  // Approval
  approvalStatus?: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  rejectedReason?: string | null;
}

interface Baseline {
  id: number; code: string; name: string; status: string;
}

const APPROVAL_BADGE: Record<string, { color: string; icon: any }> = {
  pending:  { color: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10", icon: Clock },
  approved: { color: "text-green-400 border-green-400/30 bg-green-400/10",   icon: CheckCircle2 },
  rejected: { color: "text-red-400 border-red-400/30 bg-red-400/10",         icon: XCircle },
};

const CONFIDENCE_COLORS: Record<string, string> = {
  high:   "text-green-400 border-green-400/30 bg-green-400/10",
  medium: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10",
  low:    "text-red-400 border-red-400/30 bg-red-400/10",
};

function getNoteTypeConfig(type: string) {
  return NOTE_TYPES.find(t => t.value === type) ?? NOTE_TYPES[0];
}

// Derive note source from tags — this is how we know if an agent or tool created it
function getSource(tags: string[]): { label: string; color: string; icon: typeof Bot } {
  if (tags.includes("openclaw"))          return { label: "OpenClaw Agent",  color: "text-blue-400 border-blue-400/30 bg-blue-400/10",    icon: Bot };
  if (tags.includes("cyber-finding"))     return { label: "Cyber Scan",      color: "text-red-400 border-red-400/30 bg-red-400/10",        icon: ShieldAlert };
  if (tags.includes("baseline-comparison")) return { label: "Baseline Tool", color: "text-orange-400 border-orange-400/30 bg-orange-400/10", icon: ArrowRightLeft };
  if (tags.includes("email"))             return { label: "Email Feed",      color: "text-sky-400 border-sky-400/30 bg-sky-400/10",        icon: Mail };
  if (tags.includes("auto-generated"))    return { label: "Auto",            color: "text-yellow-400 border-yellow-400/30 bg-yellow-400/10", icon: Zap };
  return                                         { label: "Manual",          color: "text-zinc-500 border-zinc-500/30 bg-zinc-500/10",      icon: NotebookPen };
}

export default function IntelNotesPage() {
  const { id: projectId } = useParams<{ id: string }>();

  const [metrics, setMetrics]         = useState<Metrics | null>(null);
  const [notes, setNotes]             = useState<IntelNote[]>([]);
  const [baselines, setBaselines]     = useState<Baseline[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [search, setSearch]           = useState("");
  const [typeFilter, setTypeFilter]   = useState("all");
  const [sourceFilter, setSourceFilter] = useState("all");
  const [baselineFilter, setBaselineFilter] = useState<string>("all");
  const [showEditor, setShowEditor]   = useState(false);
  const [saving, setSaving]           = useState(false);

  // Editor state
  const [noteTitle, setNoteTitle]     = useState("");
  const [noteBody, setNoteBody]       = useState("");
  const [noteType, setNoteType]       = useState("observation");
  const [noteIndustry, setNoteIndustry] = useState("nuclear-dd");
  const [noteTags, setNoteTags]       = useState("");
  const [noteRationale, setNoteRationale]   = useState("");
  const [noteConfidence, setNoteConfidence] = useState("medium");
  const [notePredictedImpact, setNotePredictedImpact] = useState("");
  const [noteDataSource, setNoteDataSource]   = useState("");
  const [noteBaselineId, setNoteBaselineId]   = useState<string>("");
  const [editingNote, setEditingNote] = useState<IntelNote | null>(null);

  // Approval request state
  const [requestingApprovalFor, setRequestingApprovalFor] = useState<number | null>(null);
  const [approvalRequesting, setApprovalRequesting]       = useState(false);

  // Report builder
  const [showReport, setShowReport]   = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [report, setReport]           = useState<string | null>(null);
  const [reportFocus, setReportFocus] = useState("");
  const [selectedNoteIds, setSelectedNoteIds] = useState<number[]>([]);

  // Gmail feed
  const [gmailStatus, setGmailStatus]         = useState<GmailStatus | null>(null);
  const [gmailSyncing, setGmailSyncing]       = useState(false);
  const [gmailSyncResult, setGmailSyncResult] = useState<{ created: number; skipped: number; total: number; folder: string } | null>(null);
  const [showGmailSetup, setShowGmailSetup]   = useState(false);

  // Calendar upcoming
  const [upcomingEvents, setUpcomingEvents] = useState<CalendarEvent[]>([]);

  const bodyRef = useRef<HTMLTextAreaElement>(null);

  async function load() {
    setLoading(true); setError(null);
    try {
      const [notesRes, metricsRes, blRes] = await Promise.all([
        fetch(`${API_BASE}/api/projects/${projectId}/intel-notes`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/intel-notes/metrics`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/baselines`, { headers: apiHeaders() }),
      ]);
      if (notesRes.ok) setNotes(await notesRes.json());
      if (metricsRes.ok) setMetrics(await metricsRes.json());
      if (blRes.ok) setBaselines(await blRes.json());
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  async function loadGmailStatus() {
    try {
      const res = await fetch(`${API_BASE}/api/gmail/status`, { headers: apiHeaders() });
      if (res.ok) setGmailStatus(await res.json());
    } catch { /* non-critical */ }
  }

  async function loadUpcomingEvents() {
    try {
      const res = await fetch(`${API_BASE}/api/calendar/upcoming?projectId=${projectId}`, { headers: apiHeaders() });
      if (res.ok) {
        const data = await res.json();
        setUpcomingEvents(data.upcoming ?? []);
      }
    } catch { /* non-critical */ }
  }

  async function syncGmail() {
    setGmailSyncing(true);
    setGmailSyncResult(null);
    try {
      const res = await fetch(`${API_BASE}/api/gmail/sync`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ projectId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Gmail sync failed");
      setGmailSyncResult(data);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setGmailSyncing(false); }
  }

  async function requestApproval(note: IntelNote) {
    setApprovalRequesting(true);
    try {
      await fetch(`${API_BASE}/api/projects/${projectId}/approvals`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          entityType:        "intel-note",
          entityId:          note.id,
          baselineId:        note.baselineId ?? undefined,
          title:             `Approve: ${note.title}`,
          summary:           note.body.slice(0, 300),
          rationale:         note.rationale ?? "This intelligence note contains a finding that requires human review before proceeding.",
          riskIfNotApproved: note.predictedImpact ?? "Decision may proceed without required sign-off.",
          requestedBy:       note.userEmail ?? "project-team",
        }),
      });
      setRequestingApprovalFor(null);
      await load();
    } catch (e: any) { setError(e.message); }
    finally { setApprovalRequesting(false); }
  }

  useEffect(() => { load(); loadGmailStatus(); loadUpcomingEvents(); }, [projectId]);

  // Auto-resize textarea
  useEffect(() => {
    const ta = bodyRef.current;
    if (!ta) return;
    ta.style.height = "auto";
    ta.style.height = Math.min(ta.scrollHeight, 400) + "px";
  }, [noteBody]);

  function resetEditor() {
    setNoteTitle(""); setNoteBody(""); setNoteType("observation");
    setNoteIndustry("nuclear-dd"); setNoteTags(""); setEditingNote(null);
    setNoteRationale(""); setNoteConfidence("medium");
    setNotePredictedImpact(""); setNoteDataSource(""); setNoteBaselineId("");
  }

  function startEdit(note: IntelNote) {
    setEditingNote(note);
    setNoteTitle(note.title);
    setNoteBody(note.body);
    setNoteType(note.noteType);
    setNoteIndustry(note.industry ?? "nuclear-dd");
    setNoteTags((note.tags ?? []).join(", "));
    setNoteRationale(note.rationale ?? "");
    setNoteConfidence(note.confidence ?? "medium");
    setNotePredictedImpact(note.predictedImpact ?? "");
    setNoteDataSource(note.dataSource ?? "");
    setNoteBaselineId(note.baselineId ? String(note.baselineId) : "");
    setShowEditor(true);
    setTimeout(() => bodyRef.current?.focus(), 100);
  }

  async function saveNote() {
    if (!noteTitle.trim() || !noteBody.trim()) return;
    setSaving(true);
    try {
      const tags = noteTags.split(",").map(t => t.trim()).filter(Boolean);
      const payload = {
        title: noteTitle.trim(), body: noteBody.trim(),
        noteType, industry: noteIndustry, tags,
        rationale:       noteRationale.trim() || null,
        confidence:      noteConfidence,
        predictedImpact: notePredictedImpact.trim() || null,
        dataSource:      noteDataSource.trim() || null,
        baselineId:      noteBaselineId ? Number(noteBaselineId) : null,
      };

      let res;
      if (editingNote) {
        res = await fetch(`${API_BASE}/api/projects/${projectId}/intel-notes/${editingNote.id}`, {
          method: "PATCH", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(payload),
        });
      } else {
        res = await fetch(`${API_BASE}/api/projects/${projectId}/intel-notes`, {
          method: "POST", headers: { ...apiHeaders(), "Content-Type": "application/json" }, body: JSON.stringify(payload),
        });
      }

      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      resetEditor(); setShowEditor(false); await load();
    } catch (e: any) { setError(e.message); }
    finally { setSaving(false); }
  }

  async function togglePin(note: IntelNote) {
    await fetch(`${API_BASE}/api/projects/${projectId}/intel-notes/${note.id}/pin`, {
      method: "POST", headers: apiHeaders(),
    });
    await load();
  }

  async function deleteNote(id: number) {
    await fetch(`${API_BASE}/api/projects/${projectId}/intel-notes/${id}`, { method: "DELETE", headers: apiHeaders() });
    await load();
  }

  async function generateReport() {
    setReportLoading(true); setReport(null);
    try {
      const res = await fetch(`${API_BASE}/api/projects/${projectId}/intel-notes/report`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          noteIds: selectedNoteIds.length > 0 ? selectedNoteIds : undefined,
          industry: noteIndustry,
          focus: reportFocus || "general project intelligence",
        }),
      });
      if (!res.ok) { const e = await res.json(); throw new Error(e.error); }
      const data = await res.json();
      setReport(data.report ?? "");
    } catch (e: any) { setError(e.message); }
    finally { setReportLoading(false); }
  }

  function toggleSelectNote(id: number) {
    setSelectedNoteIds(prev => prev.includes(id) ? prev.filter(n => n !== id) : [...prev, id]);
  }

  const filteredNotes = notes.filter(n => {
    const tags = n.tags ?? [];
    const matchType     = typeFilter === "all" || n.noteType === typeFilter;
    const matchBaseline = baselineFilter === "all" || String(n.baselineId ?? "") === baselineFilter || (baselineFilter === "none" && !n.baselineId);
    const matchSearch   = !search || n.title.toLowerCase().includes(search.toLowerCase()) || n.body.toLowerCase().includes(search.toLowerCase()) || tags.some(t => t.toLowerCase().includes(search.toLowerCase()));
    const matchSource   = sourceFilter === "all"
      || (sourceFilter === "openclaw"   && tags.includes("openclaw"))
      || (sourceFilter === "cyber"      && tags.includes("cyber-finding"))
      || (sourceFilter === "baseline"   && tags.includes("baseline-comparison"))
      || (sourceFilter === "email"      && tags.includes("email"))
      || (sourceFilter === "agent"      && tags.includes("auto-generated"))
      || (sourceFilter === "manual"     && !tags.includes("auto-generated") && !tags.includes("email"));
    return matchType && matchSearch && matchBaseline && matchSource;
  });

  // Agent tasks: open auto-generated risk/action notes that need human action
  const agentTasks = notes.filter(n =>
    (n.tags ?? []).includes("auto-generated") &&
    (n.noteType === "risk" || n.noteType === "action")
  );

  // Upcoming calendar deadlines (within 7 days = urgent)
  // Use noon UTC to avoid off-by-one across time zones when comparing dates
  const today = new Date();
  const todayNoon = new Date(today.toISOString().split("T")[0] + "T12:00:00");
  const urgentDeadlines = upcomingEvents.filter(e => {
    const d = new Date(e.date + "T12:00:00");
    const days = Math.floor((d.getTime() - todayNoon.getTime()) / (1000 * 60 * 60 * 24));
    return days >= 0 && days <= 7 && (e.type === "regulatory" || e.type === "milestone" || e.type === "document" || e.type === "claim-end");
  });
  const soonDeadlines = upcomingEvents.filter(e => {
    const d = new Date(e.date + "T12:00:00");
    const days = Math.floor((d.getTime() - todayNoon.getTime()) / (1000 * 60 * 60 * 24));
    return days > 7 && days <= 14;
  });

  if (loading) return (
    <div className="flex items-center justify-center h-64">
      <Loader2 className="w-6 h-6 animate-spin text-primary" />
    </div>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">

        {/* Header */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/30 flex items-center justify-center">
              <NotebookPen className="w-5 h-5 text-primary" />
            </div>
            <div>
              <h1 className="text-xl font-display font-bold text-foreground">Intelligence Notebook</h1>
              <p className="text-xs text-muted-foreground">Central hub for all findings — OpenClaw agent results, cybersecurity scans, and baseline comparisons auto-feed here</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={() => { setShowReport(v => !v); setReport(null); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-primary/30 bg-primary/10 text-primary text-xs font-semibold hover:bg-primary/20 transition-colors">
              <Sparkles className="w-3.5 h-3.5" /> Report Builder
            </button>
            <button onClick={() => { setShowEditor(v => !v); if (showEditor) resetEditor(); }}
              className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity">
              <Plus className="w-3.5 h-3.5" /> New Note
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 p-4 rounded-xl border border-red-500/30 bg-red-500/10 text-sm text-red-400">
            <XCircle className="w-4 h-4 flex-shrink-0" /> {error}
            <button onClick={() => setError(null)} className="ml-auto"><XCircle className="w-3.5 h-3.5" /></button>
          </div>
        )}

        {/* Metrics Dashboard */}
        {metrics && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              {[
                { label: "Notes",           value: metrics.noteCount,      icon: NotebookPen, color: "text-primary" },
                { label: "Vendors",         value: metrics.vendorCount,    icon: Truck,       color: "text-blue-400" },
                { label: "Action Items",    value: metrics.todoCount,      icon: ClipboardList,color: "text-yellow-400" },
                { label: "Photos",          value: metrics.photoCount,     icon: Camera,      color: "text-purple-400" },
                { label: "Calendar Events", value: metrics.calendarEvents, icon: CalendarDays,color: "text-teal-400" },
              ].map(m => {
                const Icon = m.icon;
                return (
                  <div key={m.label} className="p-3 rounded-xl bg-card border border-border/50 flex items-center gap-2.5">
                    <div className={`w-7 h-7 rounded-lg bg-card border border-border/50 flex items-center justify-center flex-shrink-0 ${m.color}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <p className={`text-lg font-black leading-none ${m.color}`}>{m.value}</p>
                      <p className="text-[10px] text-muted-foreground">{m.label}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Vendor risk bar */}
            {metrics.vendorCount > 0 && (
              <div className="p-3 rounded-xl bg-card border border-border/50">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider mb-2 flex items-center gap-1.5">
                  <Network className="w-3 h-3" /> Vendor Risk Distribution
                </p>
                <div className="flex gap-3 flex-wrap">
                  {[
                    { label: "Critical", count: metrics.vendorRisk.critical, color: "bg-red-500" },
                    { label: "High",     count: metrics.vendorRisk.high,     color: "bg-orange-500" },
                    { label: "Medium",   count: metrics.vendorRisk.medium,   color: "bg-yellow-500" },
                    { label: "Low",      count: metrics.vendorRisk.low,      color: "bg-green-500" },
                  ].map(r => (
                    <div key={r.label} className="flex items-center gap-1.5">
                      <span className={`w-2 h-2 rounded-full ${r.color}`} />
                      <span className="text-xs text-muted-foreground">{r.label}: <span className="text-foreground font-semibold">{r.count}</span></span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ── Agent Task Queue ───────────────────────────────────────────── */}
        {agentTasks.length > 0 && (
          <div className="bg-card border border-yellow-400/30 rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-yellow-400/20 bg-yellow-400/5">
              <Cpu className="w-4 h-4 text-yellow-400" />
              <span className="text-sm font-bold text-yellow-300">Agent Task Queue</span>
              <span className="ml-1 px-1.5 py-0.5 rounded bg-yellow-400/20 text-yellow-300 text-[10px] font-bold">{agentTasks.length}</span>
              <span className="text-[10px] text-muted-foreground ml-1">— open findings from automated agents that need your review</span>
            </div>
            <div className="divide-y divide-border/30">
              {agentTasks.slice(0, 5).map(task => {
                const src = getSource(task.tags ?? []);
                const SrcIcon = src.icon;
                const typeConf = getNoteTypeConfig(task.noteType);
                const isLowConf = (task.tags ?? []).includes("low-confidence");
                return (
                  <div key={task.id} className="flex items-start gap-3 px-4 py-3 hover:bg-white/3 transition-colors">
                    <div className={`w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 border ${src.color}`}>
                      <SrcIcon className="w-3.5 h-3.5" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs font-semibold truncate">{task.title}</span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${typeConf.bg} ${typeConf.color} flex-shrink-0`}>{typeConf.label}</span>
                        {isLowConf && <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-red-400/30 bg-red-400/10 text-red-400">Low Confidence</span>}
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{task.rationale ?? task.body.slice(0, 120)}</p>
                      {/* What to do line — extracted from note body */}
                      {task.body.includes("What to do:") && (
                        <p className="text-[11px] text-yellow-300/80 mt-1 font-medium">
                          → {task.body.split("What to do:")[1]?.trim().slice(0, 140)}
                        </p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setSourceFilter("agent");
                        document.querySelector(`[data-note-id="${task.id}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
                      }}
                      className="flex-shrink-0 flex items-center gap-1 text-[10px] text-primary hover:text-primary/80 font-semibold"
                    >
                      View <ChevronRight className="w-3 h-3" />
                    </button>
                  </div>
                );
              })}
              {agentTasks.length > 5 && (
                <div className="px-4 py-2.5 text-center">
                  <button onClick={() => setSourceFilter("agent")} className="text-xs text-primary hover:underline">
                    + {agentTasks.length - 5} more agent tasks — click to filter
                  </button>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Upcoming Deadlines (Calendar) ─────────────────────────────── */}
        {(urgentDeadlines.length > 0 || soonDeadlines.length > 0) && (
          <div className="bg-card border border-orange-400/30 rounded-xl overflow-hidden">
            <div className="flex items-center gap-2 px-4 py-2.5 border-b border-orange-400/20 bg-orange-400/5">
              <CalendarClock className="w-4 h-4 text-orange-400" />
              <span className="text-sm font-bold text-orange-300">Upcoming Deadlines</span>
              <span className="ml-1 px-1.5 py-0.5 rounded bg-orange-400/20 text-orange-300 text-[10px] font-bold">{urgentDeadlines.length + soonDeadlines.length}</span>
              <span className="text-[10px] text-muted-foreground ml-1">— from your project calendar</span>
            </div>
            <div className="divide-y divide-border/30">
              {urgentDeadlines.map(ev => {
                const daysLeft = Math.floor((new Date(ev.date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                return (
                  <div key={ev.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/3 transition-colors">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 border border-red-400/30 bg-red-400/10">
                      <CalendarClock className="w-3.5 h-3.5 text-red-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate">{ev.title}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(ev.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-red-400/30 bg-red-400/10 text-red-400 flex-shrink-0">
                      {daysLeft === 0 ? "Today" : `${daysLeft}d`}
                    </span>
                  </div>
                );
              })}
              {soonDeadlines.map(ev => {
                const daysLeft = Math.floor((new Date(ev.date).getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
                return (
                  <div key={ev.id} className="flex items-center gap-3 px-4 py-3 hover:bg-white/3 transition-colors opacity-80">
                    <div className="w-7 h-7 rounded-lg flex items-center justify-center flex-shrink-0 border border-orange-400/30 bg-orange-400/10">
                      <CalendarDays className="w-3.5 h-3.5 text-orange-400" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-semibold truncate">{ev.title}</p>
                      <p className="text-[11px] text-muted-foreground">{new Date(ev.date).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })}</p>
                    </div>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-bold border border-orange-400/30 bg-orange-400/10 text-orange-400 flex-shrink-0">
                      {daysLeft}d
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ── Gmail Email Feed ───────────────────────────────────────────── */}
        <div className="bg-card border border-sky-400/20 rounded-xl overflow-hidden">
          <div className="flex items-center gap-2 px-4 py-2.5 border-b border-sky-400/15 bg-sky-400/5">
            <Mail className="w-4 h-4 text-sky-400" />
            <span className="text-sm font-bold text-sky-300">Gmail Email Feed</span>
            {gmailStatus?.configured && (
              <span className="ml-1 px-1.5 py-0.5 rounded bg-sky-400/20 text-sky-300 text-[10px] font-bold">{gmailStatus.email}</span>
            )}
            <span className="text-[10px] text-muted-foreground ml-1">
              {gmailStatus?.configured
                ? `— syncing from "${gmailStatus.label}" label`
                : "— add credentials to start pulling emails into notes"}
            </span>
            <button
              onClick={() => setShowGmailSetup(v => !v)}
              className="ml-auto flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground transition-colors">
              <Settings2 className="w-3 h-3" /> Setup
            </button>
          </div>

          {/* Setup guide — shown when not configured or user opens it */}
          {showGmailSetup && gmailStatus?.setupSteps && (
            <div className="px-4 py-3 border-b border-sky-400/10 bg-sky-400/3">
              <p className="text-[10px] font-mono text-sky-300 uppercase tracking-wider mb-2">Setup: Gmail App Password</p>
              <ol className="space-y-1">
                {gmailStatus.setupSteps.map((step, i) => (
                  <li key={i} className="flex items-start gap-2 text-[11px] text-muted-foreground">
                    <span className="w-4 h-4 rounded-full bg-sky-400/15 text-sky-400 text-[9px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">{i + 1}</span>
                    {step}
                  </li>
                ))}
              </ol>
              <p className="text-[10px] text-muted-foreground/60 mt-2">
                Works with Google Workspace accounts (andrew@guardian-qs.local) — App Passwords bypass the need for full OAuth setup.
              </p>
            </div>
          )}

          <div className="px-4 py-3 flex items-center gap-3 flex-wrap">
            {gmailStatus?.configured ? (
              <>
                <button
                  onClick={syncGmail}
                  disabled={gmailSyncing}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-400/30 text-sky-300 text-xs font-semibold hover:bg-sky-500/25 transition-colors disabled:opacity-50">
                  {gmailSyncing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                  {gmailSyncing ? "Syncing…" : "Sync from Gmail"}
                </button>
                {gmailSyncResult && (
                  <span className="text-[11px] text-muted-foreground">
                    {gmailSyncResult.created > 0
                      ? <span className="text-sky-400 font-semibold">{gmailSyncResult.created} new note{gmailSyncResult.created !== 1 ? "s" : ""} created</span>
                      : "All emails already synced"}
                    {" "}({gmailSyncResult.total} emails checked in <span className="italic">{gmailSyncResult.folder}</span>)
                  </span>
                )}
                <button
                  onClick={() => setSourceFilter("email")}
                  className="ml-auto text-[10px] text-sky-400/70 hover:text-sky-400 transition-colors flex items-center gap-1">
                  <Mail className="w-3 h-3" /> View email notes
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2 text-[11px] text-muted-foreground/70">
                <Mail className="w-3.5 h-3.5 text-sky-400/50" />
                Add <code className="px-1 py-0.5 rounded bg-muted text-[10px]">GMAIL_EMAIL</code> and <code className="px-1 py-0.5 rounded bg-muted text-[10px]">GMAIL_APP_PASSWORD</code> as Replit secrets, then click Setup above for instructions.
              </div>
            )}
          </div>
        </div>

        {/* ── Report Builder ─────────────────────────────────────────────── */}
        {showReport && (
          <div className="p-5 rounded-xl border border-primary/20 bg-primary/5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-primary" />
                <p className="text-sm font-bold text-foreground">AI Report Builder</p>
              </div>
              <p className="text-[10px] text-muted-foreground">
                {selectedNoteIds.length > 0 ? `${selectedNoteIds.length} notes selected` : "Using all notes"}
              </p>
            </div>

            <div className="space-y-2">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Report Focus</label>
              <input
                value={reportFocus}
                onChange={e => setReportFocus(e.target.value)}
                placeholder="e.g. vendor qualifications, site safety observations, NRC compliance readiness…"
                className="w-full px-3 py-2 rounded-lg bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50"
              />
            </div>

            {notes.length > 0 && (
              <div className="space-y-1">
                <p className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Select Notes (optional — leave blank for all)</p>
                <div className="flex flex-wrap gap-1.5">
                  {notes.map(n => (
                    <button key={n.id}
                      onClick={() => toggleSelectNote(n.id)}
                      className={`px-2 py-1 rounded-lg text-[11px] border transition-colors ${selectedNoteIds.includes(n.id) ? "bg-primary/20 text-primary border-primary/40" : "bg-card text-muted-foreground border-border/40 hover:border-primary/30"}`}>
                      {n.title.slice(0, 30)}{n.title.length > 30 ? "…" : ""}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <button onClick={generateReport} disabled={reportLoading}
              className="flex items-center gap-2 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-sm font-bold hover:opacity-90 transition-opacity disabled:opacity-50">
              {reportLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {reportLoading ? "Generating…" : "Generate Report"}
            </button>

            {report && (
              <div className="space-y-2">
                <div className="p-4 rounded-xl bg-card border border-border/50">
                  <pre className="text-xs text-foreground whitespace-pre-wrap leading-relaxed font-sans">{report}</pre>
                </div>
                <button
                  onClick={() => {
                    const blob = new Blob([report], { type: "text/plain" });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a"); a.href = url; a.download = "intel-report.txt"; a.click();
                  }}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border/50 text-xs text-muted-foreground hover:text-foreground hover:border-primary/30 transition-colors">
                  <Download className="w-3.5 h-3.5" /> Download Report
                </button>
              </div>
            )}
          </div>
        )}

        {/* ── Note Editor ────────────────────────────────────────────────── */}
        {showEditor && (
          <div className="p-5 rounded-xl border border-primary/20 bg-card space-y-4">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-foreground flex items-center gap-2">
                <NotebookPen className="w-4 h-4 text-primary" />
                {editingNote ? "Edit Note" : "New Note"}
              </p>
              <button onClick={() => { setShowEditor(false); resetEditor(); }} className="text-muted-foreground hover:text-foreground transition-colors">
                <XCircle className="w-4 h-4" />
              </button>
            </div>

            {/* Title */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Title *</label>
              <input value={noteTitle} onChange={e => setNoteTitle(e.target.value)}
                placeholder="Note title…"
                className="w-full px-3 py-2.5 rounded-lg bg-background border border-border/60 text-sm font-semibold text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
            </div>

            {/* Type + Industry row */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Type</label>
                <select value={noteType} onChange={e => setNoteType(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground focus:outline-none focus:border-primary/50">
                  {NOTE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Industry</label>
                <select value={noteIndustry} onChange={e => setNoteIndustry(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground focus:outline-none focus:border-primary/50">
                  {INDUSTRIES.map(i => <option key={i.value} value={i.value}>{i.label}</option>)}
                </select>
              </div>
            </div>

            {/* Body */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Note *</label>
              <textarea
                ref={bodyRef}
                value={noteBody}
                onChange={e => setNoteBody(e.target.value)}
                placeholder="Write your observation, recommendation, or finding here…"
                rows={4}
                className="w-full px-3 py-2.5 rounded-lg bg-background border border-border/60 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none"
              />
              <p className="text-[10px] text-muted-foreground/50 text-right">{noteBody.length.toLocaleString()} chars</p>
            </div>

            {/* Rationale — the WHY */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3 h-3 text-primary" /> Why This Note Matters (Rationale)
              </label>
              <textarea value={noteRationale} onChange={e => setNoteRationale(e.target.value)} rows={2}
                placeholder="Explain WHY — what data or observation supports this finding, and why it is significant to the project…"
                className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50 resize-none" />
            </div>

            {/* Confidence + Predicted Impact row */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Confidence Level</label>
                <select value={noteConfidence} onChange={e => setNoteConfidence(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground focus:outline-none focus:border-primary/50">
                  <option value="high">High — Well-evidenced</option>
                  <option value="medium">Medium — Likely but uncertain</option>
                  <option value="low">Low — Preliminary / speculative</option>
                </select>
              </div>
              {baselines.length > 0 && (
                <div className="space-y-1">
                  <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1"><Layers className="w-3 h-3" /> Baseline</label>
                  <select value={noteBaselineId} onChange={e => setNoteBaselineId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground focus:outline-none focus:border-primary/50">
                    <option value="">No baseline</option>
                    {baselines.map(b => <option key={b.id} value={b.id}>{b.code} — {b.name}</option>)}
                  </select>
                </div>
              )}
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                <ShieldAlert className="w-3 h-3 text-orange-400" /> Predicted Impact / Future Risk
              </label>
              <input value={notePredictedImpact} onChange={e => setNotePredictedImpact(e.target.value)}
                placeholder="What happens if this is not addressed? What are the downstream consequences?"
                className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Data Source</label>
              <input value={noteDataSource} onChange={e => setNoteDataSource(e.target.value)}
                placeholder="e.g. Site survey photos, MARSSIM FSS report, vendor proposal dated 2025-11-03…"
                className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
            </div>

            {/* Tags */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono text-muted-foreground uppercase tracking-wider">Tags (comma-separated)</label>
              <input value={noteTags} onChange={e => setNoteTags(e.target.value)}
                placeholder="e.g. MARSSIM, H-3, vendor, NRC, ALARA"
                className="w-full px-3 py-2 rounded-lg bg-background border border-border/60 text-xs text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
            </div>

            <div className="flex gap-2">
              <button onClick={saveNote} disabled={saving || !noteTitle.trim() || !noteBody.trim()}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-primary text-primary-foreground text-xs font-bold hover:opacity-90 transition-opacity disabled:opacity-50">
                {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                {editingNote ? "Save Changes" : "Save Note"}
              </button>
              <button onClick={() => { setShowEditor(false); resetEditor(); }}
                className="px-3 py-2 rounded-xl border border-border/50 text-xs text-muted-foreground hover:text-foreground transition-colors">
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* ── Notes List ─────────────────────────────────────────────────── */}
        <div className="space-y-3">
          {/* Search + filter */}
          <div className="flex gap-2 flex-wrap">
            <div className="relative flex-1 min-w-40">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
              <input value={search} onChange={e => setSearch(e.target.value)}
                placeholder="Search notes, tags…"
                className="w-full pl-9 pr-4 py-2 rounded-xl bg-card border border-border/50 text-sm text-foreground placeholder:text-muted-foreground/60 focus:outline-none focus:border-primary/50" />
            </div>
            <select value={typeFilter} onChange={e => setTypeFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-card border border-border/50 text-xs text-foreground focus:outline-none">
              <option value="all">All Types</option>
              {NOTE_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
            </select>
            <select value={sourceFilter} onChange={e => setSourceFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-card border border-border/50 text-xs text-foreground focus:outline-none">
              <option value="all">All Sources</option>
              <option value="agent">Agent (auto)</option>
              <option value="openclaw">OpenClaw</option>
              <option value="cyber">Cyber Scan</option>
              <option value="baseline">Baseline Tool</option>
              <option value="email">Email Feed</option>
              <option value="manual">Manual Entry</option>
            </select>
            {baselines.length > 0 && (
              <select value={baselineFilter} onChange={e => setBaselineFilter(e.target.value)}
                className="px-3 py-2 rounded-xl bg-card border border-border/50 text-xs text-foreground focus:outline-none flex items-center gap-1">
                <option value="all">All Baselines</option>
                <option value="none">No Baseline</option>
                {baselines.map(b => <option key={b.id} value={String(b.id)}>{b.code} — {b.name}</option>)}
              </select>
            )}
          </div>

          {filteredNotes.length === 0 ? (
            <div className="text-center py-16 text-muted-foreground">
              <NotebookPen className="w-12 h-12 mx-auto mb-4 opacity-20" />
              <p className="text-sm">No notes yet. Click "New Note" to capture your first observation, recommendation, or risk.</p>
              <p className="text-xs mt-2 opacity-60">Notes are secure, sanitized, and linked to your project's intelligence stream.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredNotes.map(note => {
                const typeConf = getNoteTypeConfig(note.noteType);
                const isSelected = selectedNoteIds.includes(note.id);
                return (
                  <div
                    key={note.id}
                    data-note-id={note.id}
                    className={`p-4 rounded-xl border bg-card transition-all ${
                      isSelected ? "border-primary/50 bg-primary/5" :
                      note.pinned ? "border-primary/30 bg-primary/5" : "border-border/50"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 mb-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {showReport && (
                          <input type="checkbox" checked={isSelected} onChange={() => toggleSelectNote(note.id)}
                            className="w-3.5 h-3.5 accent-primary flex-shrink-0" />
                        )}
                        {note.pinned && <Pin className="w-3 h-3 text-primary flex-shrink-0" />}
                        <p className="text-sm font-bold text-foreground truncate">{note.title}</p>
                      </div>
                      <div className="flex items-center gap-1.5 flex-shrink-0">
                        {/* Source badge — where did this note come from? */}
                        {(() => {
                          const src = getSource(note.tags ?? []);
                          const SrcIcon = src.icon;
                          return (
                            <span className={`hidden sm:flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold border ${src.color}`}>
                              <SrcIcon className="w-2.5 h-2.5" /> {src.label}
                            </span>
                          );
                        })()}
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border capitalize ${typeConf.bg} ${typeConf.color}`}>
                          {typeConf.label}
                        </span>
                        <button onClick={() => togglePin(note)} className="p-1 rounded text-muted-foreground hover:text-primary transition-colors" title={note.pinned ? "Unpin" : "Pin"}>
                          {note.pinned ? <PinOff className="w-3.5 h-3.5" /> : <Pin className="w-3.5 h-3.5" />}
                        </button>
                        <button onClick={() => startEdit(note)} className="p-1 rounded text-muted-foreground hover:text-foreground transition-colors">
                          <NotebookPen className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => deleteNote(note.id)} className="p-1 rounded text-muted-foreground hover:text-red-400 transition-colors">
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap line-clamp-3">{note.body}</p>

                    {/* "What to do" callout — prominent for agent-generated notes */}
                    {(note.tags ?? []).includes("auto-generated") && note.body.includes("What to do:") && (
                      <div className="flex items-start gap-2 mt-2 px-3 py-2 rounded-lg border border-yellow-400/25 bg-yellow-400/5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-yellow-400 flex-shrink-0 mt-0.5" />
                        <p className="text-[11px] text-yellow-200/80 leading-relaxed font-medium">
                          <span className="text-yellow-400 font-bold">What to do: </span>
                          {note.body.split("What to do:")[1]?.trim().slice(0, 200)}
                        </p>
                      </div>
                    )}

                    {/* Rationale — WHY */}
                    {note.rationale && (
                      <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-primary/5 border border-primary/15">
                        <TrendingUp className="w-3 h-3 text-primary mt-0.5 flex-shrink-0" />
                        <p className="text-[11px] text-primary/80 leading-relaxed italic">{note.rationale}</p>
                      </div>
                    )}

                    {/* Predicted impact */}
                    {note.predictedImpact && (
                      <div className="flex items-start gap-1.5 px-2 py-1.5 rounded-lg bg-orange-500/5 border border-orange-500/15">
                        <ShieldAlert className="w-3 h-3 text-orange-400 mt-0.5 flex-shrink-0" />
                        <p className="text-[11px] text-orange-300/80 leading-relaxed">{note.predictedImpact}</p>
                      </div>
                    )}

                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      {/* Confidence */}
                      {note.confidence && (
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold border capitalize ${CONFIDENCE_COLORS[note.confidence] ?? ""}`}>
                          {note.confidence} confidence
                        </span>
                      )}
                      {/* Baseline tag */}
                      {note.baselineId && (
                        <span className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border text-primary/80 border-primary/20 bg-primary/5">
                          <Layers className="w-3 h-3" />
                          {baselines.find(b => b.id === note.baselineId)?.code ?? `B${note.baselineId}`}
                        </span>
                      )}
                      {/* Approval status */}
                      {note.approvalStatus && note.approvalStatus !== "none" && (() => {
                        const apvCfg = APPROVAL_BADGE[note.approvalStatus];
                        if (!apvCfg) return null;
                        const ApvIcon = apvCfg.icon;
                        return (
                          <span className={`flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold border capitalize ${apvCfg.color}`}>
                            <ApvIcon className="w-3 h-3" /> {note.approvalStatus}
                          </span>
                        );
                      })()}
                      {/* Request approval button for risk/compliance/action notes */}
                      {(!note.approvalStatus || note.approvalStatus === "none") && ["risk", "compliance", "action"].includes(note.noteType) && (
                        <button onClick={() => requestApproval(note)} disabled={approvalRequesting}
                          className="flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] border border-yellow-400/30 text-yellow-400/80 hover:bg-yellow-400/10 transition-colors">
                          {approvalRequesting && requestingApprovalFor === note.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <ClipboardCheck className="w-3 h-3" />}
                          Request Approval
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-3 mt-1 flex-wrap">
                      {note.industry && (
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground/50">
                          <BookOpen className="w-3 h-3" />
                          {INDUSTRIES.find(i => i.value === note.industry)?.label ?? note.industry}
                        </span>
                      )}
                      {note.dataSource && (
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground/40 truncate max-w-48">
                          <FileText className="w-3 h-3 flex-shrink-0" /> {note.dataSource}
                        </span>
                      )}
                      {Array.isArray(note.tags) && note.tags.length > 0 && (
                        <div className="flex items-center gap-1 flex-wrap">
                          <Tag className="w-3 h-3 text-muted-foreground/50" />
                          {note.tags.map((t, i) => (
                            <span key={i} className="px-1.5 py-0.5 rounded bg-card border border-border/40 text-[10px] text-muted-foreground">
                              {t}
                            </span>
                          ))}
                        </div>
                      )}
                      <span className="ml-auto text-[10px] text-muted-foreground/40">
                        {new Date(note.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <p className="text-[10px] text-muted-foreground/40 text-center pt-2">
          All notes are sanitized and stored securely &middot; Kojie.works Intelligence Notebook
        </p>

      </div>
    </div>
  );
}
