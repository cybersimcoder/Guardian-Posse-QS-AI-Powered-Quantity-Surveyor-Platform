import { useState, useEffect, useRef } from "react";
import { useParams } from "wouter";
import { getApiBase, apiHeaders } from "@/lib/api";
import {
  NotebookPen, Plus, Loader2, XCircle, Pin, PinOff, Trash2,
  Sparkles, FileText, Tag, Building2, Filter, Search,
  ChevronDown, BarChart2, Camera, Truck, Network,
  CalendarDays, BookOpen, CheckCircle2, AlertTriangle,
  ClipboardList, Send, RotateCcw, Download,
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

interface IntelNote {
  id: number; title: string; body: string; noteType: string;
  industry: string; tags: string[]; linkedVendors: number[];
  linkedDocs: string[]; pinned: boolean; isPrivate: boolean;
  userEmail?: string; createdAt: string; updatedAt: string;
}

function getNoteTypeConfig(type: string) {
  return NOTE_TYPES.find(t => t.value === type) ?? NOTE_TYPES[0];
}

export default function IntelNotesPage() {
  const { id: projectId } = useParams<{ id: string }>();

  const [metrics, setMetrics]         = useState<Metrics | null>(null);
  const [notes, setNotes]             = useState<IntelNote[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [search, setSearch]           = useState("");
  const [typeFilter, setTypeFilter]   = useState("all");
  const [showEditor, setShowEditor]   = useState(false);
  const [saving, setSaving]           = useState(false);

  // Editor state
  const [noteTitle, setNoteTitle]     = useState("");
  const [noteBody, setNoteBody]       = useState("");
  const [noteType, setNoteType]       = useState("observation");
  const [noteIndustry, setNoteIndustry] = useState("nuclear-dd");
  const [noteTags, setNoteTags]       = useState("");
  const [editingNote, setEditingNote] = useState<IntelNote | null>(null);

  // Report builder
  const [showReport, setShowReport]   = useState(false);
  const [reportLoading, setReportLoading] = useState(false);
  const [report, setReport]           = useState<string | null>(null);
  const [reportFocus, setReportFocus] = useState("");
  const [selectedNoteIds, setSelectedNoteIds] = useState<number[]>([]);

  const bodyRef = useRef<HTMLTextAreaElement>(null);

  async function load() {
    setLoading(true); setError(null);
    try {
      const [notesRes, metricsRes] = await Promise.all([
        fetch(`${API_BASE}/api/projects/${projectId}/intel-notes`, { headers: apiHeaders() }),
        fetch(`${API_BASE}/api/projects/${projectId}/intel-notes/metrics`, { headers: apiHeaders() }),
      ]);
      if (notesRes.ok) setNotes(await notesRes.json());
      if (metricsRes.ok) setMetrics(await metricsRes.json());
    } catch (e: any) { setError(e.message); }
    finally { setLoading(false); }
  }

  useEffect(() => { load(); }, [projectId]);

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
  }

  function startEdit(note: IntelNote) {
    setEditingNote(note);
    setNoteTitle(note.title);
    setNoteBody(note.body);
    setNoteType(note.noteType);
    setNoteIndustry(note.industry ?? "nuclear-dd");
    setNoteTags((note.tags ?? []).join(", "));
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
    const matchType = typeFilter === "all" || n.noteType === typeFilter;
    const matchSearch = !search || n.title.toLowerCase().includes(search.toLowerCase()) || n.body.toLowerCase().includes(search.toLowerCase()) || (n.tags ?? []).some(t => t.toLowerCase().includes(search.toLowerCase()));
    return matchType && matchSearch;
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
              <p className="text-xs text-muted-foreground">Observations · recommendations · risks · report builder</p>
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
          <div className="flex gap-2">
            <div className="relative flex-1">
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

                    <p className="text-xs text-muted-foreground leading-relaxed whitespace-pre-wrap line-clamp-4">{note.body}</p>

                    <div className="flex items-center gap-3 mt-3 flex-wrap">
                      {note.industry && (
                        <span className="flex items-center gap-1 text-[10px] text-muted-foreground/60">
                          <BookOpen className="w-3 h-3" />
                          {INDUSTRIES.find(i => i.value === note.industry)?.label ?? note.industry}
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
