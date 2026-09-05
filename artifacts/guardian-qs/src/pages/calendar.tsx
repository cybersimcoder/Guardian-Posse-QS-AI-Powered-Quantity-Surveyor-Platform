import { useState, useMemo, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays, ChevronLeft, ChevronRight, Plus, X, FileCode2,
  AlertTriangle, FileText, Camera, BarChart3, Milestone, Clock,
  CheckCircle2, AlertCircle, Sparkles, Loader2, Trash2, Mail, CalendarCheck2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useToast } from "@/hooks/use-toast";
import { getApiBase, apiHeaders } from "@/lib/api";

const API_BASE = getApiBase();
const KNOWLEDGE_BANK_KEY = "kojie_knowledge_bank";

// ── Types ─────────────────────────────────────────────────────────────────────
interface CalendarEvent {
  id: string;
  type: string;
  date: string;
  endDate?: string | null;
  title: string;
  projectId?: number | null;
  projectName?: string;
  notes?: string | null;
  sourceDocument?: string | null;
  status?: string;
  value?: number;
  stored: boolean;
}

interface Project {
  id: number;
  name: string;
  status: string;
}

// ── Event styling ─────────────────────────────────────────────────────────────
const TYPE_META: Record<string, { label: string; color: string; bg: string; icon: typeof FileText }> = {
  "claim":       { label: "Claim Start",  color: "#d4a843", bg: "bg-yellow-500/10 border-yellow-500/30 text-yellow-300",     icon: FileText },
  "claim-end":   { label: "Claim Due",    color: "#d4a843", bg: "bg-yellow-500/15 border-yellow-500/40 text-yellow-200",     icon: FileText },
  "ncr":         { label: "NCR Event",    color: "#FF6B00", bg: "bg-orange-500/10 border-orange-500/30 text-orange-300",     icon: AlertTriangle },
  "photo":       { label: "Photo Session",color: "#60a5fa", bg: "bg-blue-500/10 border-blue-500/30 text-blue-300",           icon: Camera },
  "survey":      { label: "Survey",       color: "#00ffc8", bg: "bg-teal-500/10 border-teal-500/30 text-teal-300",           icon: BarChart3 },
  "milestone":   { label: "Milestone",    color: "#a78bfa", bg: "bg-violet-500/10 border-violet-500/30 text-violet-300",     icon: Milestone },
  "regulatory":  { label: "Regulatory",   color: "#f87171", bg: "bg-red-500/10 border-red-500/30 text-red-300",             icon: AlertCircle },
  "document":    { label: "Document Date",color: "#94a3b8", bg: "bg-slate-500/10 border-slate-500/30 text-slate-300",        icon: FileCode2 },
  "manual":      { label: "Manual Event", color: "#00ffc8", bg: "bg-teal-500/10 border-teal-500/30 text-teal-300",           icon: CalendarDays },
};

function getMeta(type: string) {
  return TYPE_META[type] ?? TYPE_META["manual"];
}

function fmt(v: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"];

// ── Main Component ────────────────────────────────────────────────────────────
export default function ProjectCalendar() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const today = new Date();

  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [selectedDate, setSelectedDate] = useState<string | null>(today.toISOString().split("T")[0]);
  const [projectFilter, setProjectFilter] = useState<number | "">("");
  const [showAddEvent, setShowAddEvent] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [newEvent, setNewEvent] = useState({ title: "", date: "", endDate: "", type: "manual", notes: "", projectId: "" });

  // Projects list
  const { data: projects } = useQuery<Project[]>({
    queryKey: ["projects-list"],
    queryFn: async () => {
      const r = await fetch(`${API_BASE}/api/projects`, { headers: apiHeaders() });
      if (!r.ok) return [];
      return r.json();
    },
  });

  // Calendar events for the month
  const eventsKey = ["calendar-events", year, month, projectFilter];
  const { data: calData, isLoading } = useQuery<{ events: CalendarEvent[] }>({
    queryKey: eventsKey,
    queryFn: async () => {
      const params = new URLSearchParams({ year: String(year), month: String(month) });
      if (projectFilter) params.set("projectId", String(projectFilter));
      const r = await fetch(`${API_BASE}/api/calendar/events?${params}`, { headers: apiHeaders() });
      if (!r.ok) throw new Error("Failed to load");
      return r.json();
    },
  });

  const events = calData?.events ?? [];

  // Group events by date
  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const e of events) {
      if (!map[e.date]) map[e.date] = [];
      map[e.date].push(e);
    }
    return map;
  }, [events]);

  // Build calendar grid
  const calGrid = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1).getDay();
    const daysInMonth = new Date(year, month, 0).getDate();
    const cells: (string | null)[] = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      cells.push(dateStr);
    }
    while (cells.length % 7 !== 0) cells.push(null);
    return cells;
  }, [year, month]);

  const navigate = (dir: -1 | 1) => {
    let m = month + dir;
    let y = year;
    if (m < 1) { m = 12; y--; }
    if (m > 12) { m = 1; y++; }
    setMonth(m);
    setYear(y);
    // Reset selection to today if navigating to today's month, else to the 1st
    const newMonthIsToday = m === today.getMonth() + 1 && y === today.getFullYear();
    if (newMonthIsToday) {
      setSelectedDate(todayStr);
    } else {
      setSelectedDate(`${y}-${String(m).padStart(2, "0")}-01`);
    }
  };

  const todayStr = today.toISOString().split("T")[0];
  const selectedEvents = selectedDate ? (eventsByDate[selectedDate] ?? []) : [];

  // Create event mutation
  const createMutation = useMutation({
    mutationFn: async () => {
      const r = await fetch(`${API_BASE}/api/calendar/events`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newEvent.title,
          date: newEvent.date,
          endDate: newEvent.endDate || null,
          type: newEvent.type,
          notes: newEvent.notes || null,
          projectId: newEvent.projectId ? parseInt(newEvent.projectId) : null,
        }),
      });
      if (!r.ok) throw new Error("Failed");
      return r.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      setShowAddEvent(false);
      setNewEvent({ title: "", date: "", endDate: "", type: "manual", notes: "", projectId: "" });
      toast({ title: "Event added", description: "Calendar event created." });
    },
    onError: () => toast({ title: "Error", description: "Could not create event.", variant: "destructive" }),
  });

  // Delete event mutation
  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      const numId = id.replace("stored-", "");
      const r = await fetch(`${API_BASE}/api/calendar/events/${numId}`, {
        method: "DELETE",
        headers: apiHeaders(),
      });
      if (!r.ok) throw new Error("Failed");
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      toast({ title: "Deleted", description: "Event removed from calendar." });
    },
  });

  // Send deadline digest email
  const [sending, setSending] = useState(false);
  const handleSendDigest = useCallback(async () => {
    setSending(true);
    try {
      const r = await fetch(`${API_BASE}/api/calendar/notify-deadlines`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ projectId: projectFilter || null }),
      });
      const result = await r.json();
      if (!r.ok) throw new Error(result.error ?? "Failed");
      toast({
        title: result.sent ? "Digest sent" : "Nothing to send",
        description: result.sent
          ? `Deadline digest emailed for ${result.count} upcoming event${result.count !== 1 ? "s" : ""}.`
          : result.message ?? "No urgent events in the next 7 days.",
      });
    } catch (err: any) {
      toast({ title: "Email failed", description: err.message, variant: "destructive" });
    } finally {
      setSending(false);
    }
  }, [projectFilter, toast]);

  // Extract from document intelligence
  const handleExtract = useCallback(async () => {
    const raw = localStorage.getItem(KNOWLEDGE_BANK_KEY);
    if (!raw) {
      toast({ title: "No documents", description: "Upload and parse documents in Document Intelligence first.", variant: "destructive" });
      return;
    }
    let entries: any[];
    try { entries = JSON.parse(raw); } catch { entries = []; }
    if (!entries.length) {
      toast({ title: "No documents", description: "Knowledge bank is empty.", variant: "destructive" });
      return;
    }

    setExtracting(true);
    try {
      const r = await fetch(`${API_BASE}/api/calendar/extract-document`, {
        method: "POST",
        headers: { ...apiHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({
          entries: entries.map((e: any) => ({
            id: e.id,
            filename: e.filename,
            fileType: e.fileType,
            extractedText: e.extractedText,
            keyFindings: e.context?.keyFindings,
            milestoneList: e.milestoneList,
          })),
          projectId: projectFilter || null,
        }),
      });
      const result = await r.json();
      queryClient.invalidateQueries({ queryKey: ["calendar-events"] });
      toast({
        title: `${result.extracted} dates extracted`,
        description: result.extracted > 0 ? "Dates from your documents are now on the calendar." : "No usable dates found in parsed documents.",
      });
    } catch {
      toast({ title: "Extract failed", description: "Could not read document dates.", variant: "destructive" });
    } finally {
      setExtracting(false);
    }
  }, [projectFilter, toast, queryClient]);

  // Stats — use noon UTC to avoid timezone-induced off-by-one on date comparisons
  const overdue = events.filter(e =>
    e.date < todayStr &&
    (e.type === "claim-end" || e.type === "regulatory") &&
    e.status !== "approved" && e.status !== "resolved"
  ).length;
  const thisWeek = events.filter(e => {
    const d = new Date(e.date + "T12:00:00"); // noon prevents TZ boundary issues
    const todayNoon = new Date(todayStr + "T12:00:00");
    const diff = (d.getTime() - todayNoon.getTime()) / 86400000;
    return diff >= 0 && diff <= 7;
  }).length;

  return (
    <div className="flex flex-col h-full min-h-0 p-6 gap-5">

      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground tracking-tight flex items-center gap-2">
            <CalendarDays className="w-6 h-6 text-primary" />
            Project Calendar
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Milestone dates from claims, surveys, NCR events &amp; documents
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <select
            aria-label="Project filter"
            className="bg-card border border-border text-foreground text-sm rounded-lg px-3 py-1.5 min-h-[44px] focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background"
            value={projectFilter}
            onChange={e => setProjectFilter(e.target.value ? parseInt(e.target.value) : "")}
          >
            <option value="">All projects</option>
            {projects?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          {/* Jump to today — only shown when not on current month */}
          {(month !== today.getMonth() + 1 || year !== today.getFullYear()) && (
            <Button
              variant="outline"
              className="gap-2 border-border text-foreground hover:bg-muted min-h-[44px] min-w-[44px]"
              onClick={() => { setMonth(today.getMonth() + 1); setYear(today.getFullYear()); setSelectedDate(todayStr); }}
            >
              <CalendarCheck2 className="w-5 h-5" aria-hidden="true" />
              Today
            </Button>
          )}
          <Button
            variant="outline"
            className="gap-2 border-primary text-primary hover:bg-primary/10 min-h-[44px] min-w-[44px]"
            onClick={handleExtract}
            disabled={extracting}
          >
            {extracting ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Sparkles className="w-5 h-5" aria-hidden="true" />}
            Extract from Docs
          </Button>
          <Button
            variant="outline"
            className="gap-2 border-primary text-primary hover:bg-primary/10 min-h-[44px] min-w-[44px]"
            onClick={handleSendDigest}
            disabled={sending}
            title="Email a deadline digest for the next 7 days"
          >
            {sending ? <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" /> : <Mail className="w-5 h-5" aria-hidden="true" />}
            Send Digest
          </Button>
          <Button
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90 font-bold min-h-[44px] min-w-[44px]"
            onClick={() => { setNewEvent(e => ({ ...e, date: selectedDate ?? todayStr })); setShowAddEvent(true); }}
          >
            <Plus className="w-5 h-5" aria-hidden="true" />
            Add Event
          </Button>
        </div>
      </div>

      {/* Stats strip */}
      <div className="grid grid-cols-3 gap-3">
        <StatCard label="This week" value={thisWeek} color="text-primary" />
        <StatCard label="Overdue" value={overdue} color={overdue > 0 ? "text-red-400" : "text-muted-foreground"} />
        <StatCard label={`Events in ${MONTHS[month - 1]}`} value={events.length} color="text-muted-foreground" />
      </div>

      {/* Main area */}
      <div className="flex gap-4 flex-1 min-h-0">

        {/* Calendar grid */}
        <div className="flex-1 flex flex-col min-w-0 rounded-xl border border-border bg-card overflow-hidden">
          {/* Month nav */}
          <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
            <button onClick={() => navigate(-1)} aria-label="Previous month" className="p-1.5 rounded-lg hover:bg-muted text-foreground transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
            </button>
            <h2 aria-live="polite" className="font-display font-black text-foreground text-lg tracking-wide">
              {MONTHS[month - 1]} <span className="text-primary">{year}</span>
            </h2>
            <button onClick={() => navigate(1)} aria-label="Next month" className="p-1.5 rounded-lg hover:bg-muted text-foreground transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <ChevronRight className="w-5 h-5" aria-hidden="true" />
            </button>
          </div>

          {/* Day labels */}
          <div className="grid grid-cols-7 border-b border-border/40">
            {DAYS.map(d => (
              <div key={d} className="py-2 text-center text-xs font-mono font-bold text-muted-foreground uppercase tracking-wider">
                {d}
              </div>
            ))}
          </div>

          {/* Grid */}
          {isLoading ? (
            <div className="flex-1 flex items-center justify-center text-muted-foreground text-sm gap-2">
              <Loader2 className="w-4 h-4 animate-spin" /> Loading…
            </div>
          ) : (
            <div className="grid grid-cols-7 flex-1 auto-rows-fr">
              {calGrid.map((dateStr, i) => {
                if (!dateStr) {
                  return <div key={`empty-${i}`} className="border-b border-r border-border/20 bg-muted/5" />;
                }
                const dayEvents = eventsByDate[dateStr] ?? [];
                const isToday = dateStr === todayStr;
                const isSelected = dateStr === selectedDate;
                const isPast = dateStr < todayStr;
                const dayNum = parseInt(dateStr.split("-")[2]);

                return (
                  <button
                    key={dateStr}
                    className={cn(
                      "border-b border-r border-border/20 p-1.5 text-left transition-colors hover:bg-muted/30 min-h-0 flex flex-col gap-0.5",
                      isSelected && "bg-primary/5 ring-1 ring-inset ring-primary/30",
                      isPast && !isToday && "opacity-60",
                    )}
                    onClick={() => setSelectedDate(dateStr)}
                  >
                    <span className={cn(
                      "text-xs font-mono w-6 h-6 flex items-center justify-center rounded-full shrink-0",
                      isToday ? "bg-primary text-background font-bold" : "text-muted-foreground",
                    )}>
                      {dayNum}
                    </span>
                    <div className="flex flex-col gap-0.5 overflow-hidden">
                      {dayEvents.slice(0, 3).map(ev => {
                        const meta = getMeta(ev.type);
                        return (
                          <div
                            key={ev.id}
                            className={cn("text-[9px] px-1 py-0.5 rounded border truncate leading-tight", meta.bg)}
                          >
                            {ev.title.split(" — ")[0].slice(0, 28)}
                          </div>
                        );
                      })}
                      {dayEvents.length > 3 && (
                        <div className="text-[9px] text-muted-foreground font-mono px-1">+{dayEvents.length - 3} more</div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right panel: selected day events */}
        <div className="w-72 shrink-0 flex flex-col gap-3">
          {/* Selected date header */}
          <div className="rounded-xl border border-border bg-card p-4">
            <h3 className="text-sm font-semibold text-foreground mb-1">
              {selectedDate
                ? new Date(selectedDate + "T12:00:00").toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" })
                : "Select a date"}
            </h3>
            {selectedDate === todayStr && <span className="text-xs text-primary font-mono">TODAY</span>}
          </div>

          {/* Events for selected day */}
          <div className="flex-1 rounded-xl border border-border bg-card overflow-y-auto">
            {selectedEvents.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full py-10 text-muted-foreground/50 gap-2">
                <CalendarDays className="w-8 h-8" />
                <span className="text-xs">No events on this day</span>
              </div>
            ) : (
              <div className="p-3 space-y-2">
                {selectedEvents.map(ev => {
                  const meta = getMeta(ev.type);
                  const Icon = meta.icon;
                  return (
                    <div key={ev.id} className={cn("rounded-lg border p-3 space-y-1.5", meta.bg)}>
                      <div className="flex items-start gap-2">
                        <Icon className="w-3.5 h-3.5 mt-0.5 shrink-0" style={{ color: meta.color }} />
                        <span className="text-xs font-medium text-foreground leading-snug flex-1">{ev.title}</span>
                        {ev.stored && (
                          <button
                            onClick={() => deleteMutation.mutate(ev.id)}
                            className="text-muted-foreground hover:text-red-400 transition-colors shrink-0"
                            title="Delete event"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded" style={{ backgroundColor: meta.color + "22", color: meta.color }}>
                          {meta.label}
                        </span>
                        {ev.projectName && <span className="text-[10px] text-muted-foreground truncate">{ev.projectName}</span>}
                        {ev.status && <span className="text-[10px] text-muted-foreground">{ev.status}</span>}
                      </div>
                      {ev.value && <span className="text-[10px] text-foreground font-mono">{fmt(ev.value)}</span>}
                      {ev.notes && <p className="text-[10px] text-muted-foreground leading-relaxed line-clamp-3">{ev.notes}</p>}
                      {ev.sourceDocument && (
                        <span className="text-[10px] text-muted-foreground flex items-center gap-1">
                          <FileCode2 className="w-2.5 h-2.5" />
                          {ev.sourceDocument}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Legend */}
          <div className="rounded-xl border border-border bg-card p-3">
            <p className="text-[10px] font-mono font-bold text-muted-foreground uppercase tracking-wider mb-2">Legend</p>
            <div className="grid grid-cols-2 gap-1">
              {Object.entries(TYPE_META).slice(0, 8).map(([type, meta]) => {
                const Icon = meta.icon;
                return (
                  <div key={type} className="flex items-center gap-1.5">
                    <Icon className="w-2.5 h-2.5 shrink-0" style={{ color: meta.color }} />
                    <span className="text-[9px] text-muted-foreground truncate">{meta.label}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Add Event Modal */}
      {showAddEvent && (
        <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowAddEvent(false)}>
          <div className="bg-card border border-border rounded-2xl w-full max-w-md p-6 space-y-4" onClick={e => e.stopPropagation()} role="dialog" aria-modal="true" aria-labelledby="add-event-title">
            <div className="flex items-center justify-between">
              <h2 id="add-event-title" className="font-display font-black text-foreground text-lg">Add Calendar Event</h2>
              <button onClick={() => setShowAddEvent(false)} aria-label="Close modal" className="text-muted-foreground hover:text-foreground min-h-[44px] min-w-[44px] flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label htmlFor="event-title" className="text-sm font-semibold text-foreground block mb-1">Title <span className="text-destructive" aria-hidden="true">*</span></label>
                <input
                  id="event-title"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 min-h-[44px] text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                  placeholder="e.g. DSAR submission deadline"
                  value={newEvent.title}
                  onChange={e => setNewEvent(n => ({ ...n, title: e.target.value }))}
                  aria-required="true"
                  aria-invalid={!newEvent.title ? "true" : "false"}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="event-start-date" className="text-sm font-semibold text-foreground block mb-1">Start Date <span className="text-destructive" aria-hidden="true">*</span></label>
                  <input
                    id="event-start-date"
                    type="date"
                    className="w-full bg-input border border-border rounded-lg px-3 py-2 min-h-[44px] text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                    value={newEvent.date}
                    onChange={e => setNewEvent(n => ({ ...n, date: e.target.value }))}
                    aria-required="true"
                    aria-invalid={!newEvent.date ? "true" : "false"}
                  />
                </div>
                <div>
                  <label htmlFor="event-end-date" className="text-sm font-semibold text-foreground block mb-1">End Date <span className="text-muted-foreground/60 font-normal">(opt.)</span></label>
                  <input
                    id="event-end-date"
                    type="date"
                    className="w-full bg-input border border-border rounded-lg px-3 py-2 min-h-[44px] text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                    value={newEvent.endDate}
                    min={newEvent.date || undefined}
                    onChange={e => setNewEvent(n => ({ ...n, endDate: e.target.value }))}
                  />
                </div>
              </div>
              <div>
                <label htmlFor="event-type" className="text-sm font-semibold text-foreground block mb-1">Type</label>
                <select
                  id="event-type"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 min-h-[44px] text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                  value={newEvent.type}
                  onChange={e => setNewEvent(n => ({ ...n, type: e.target.value }))}
                >
                  <option value="manual">Manual</option>
                  <option value="regulatory">Regulatory</option>
                  <option value="milestone">Milestone</option>
                  <option value="survey">Survey</option>
                  <option value="document">Document</option>
                </select>
              </div>
              <div>
                <label htmlFor="event-project" className="text-sm font-semibold text-foreground block mb-1">Project</label>
                <select
                  id="event-project"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 min-h-[44px] text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1"
                  value={newEvent.projectId}
                  onChange={e => setNewEvent(n => ({ ...n, projectId: e.target.value }))}
                >
                  <option value="">No specific project</option>
                  {projects?.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="event-notes" className="text-sm font-semibold text-foreground block mb-1">Notes</label>
                <textarea
                  id="event-notes"
                  className="w-full bg-input border border-border rounded-lg px-3 py-2 min-h-[44px] text-base text-foreground focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 resize-y h-24"
                  placeholder="Optional notes…"
                  value={newEvent.notes}
                  onChange={e => setNewEvent(n => ({ ...n, notes: e.target.value }))}
                />
              </div>
            </div>

            {(!newEvent.title || !newEvent.date) && (
              <p role="alert" className="text-xs font-semibold text-destructive mt-2">
                * Title and Start Date are required.
              </p>
            )}

            <div className="flex justify-end gap-3 mt-6">
              <Button variant="outline" className="min-h-[44px] border-border text-foreground hover:bg-muted" onClick={() => setShowAddEvent(false)}>Cancel</Button>
              <Button
                className="bg-primary text-primary-foreground font-bold hover:bg-primary/90 min-h-[44px]"
                onClick={() => createMutation.mutate()}
                disabled={!newEvent.title || !newEvent.date || createMutation.isPending}
              >
                {createMutation.isPending ? <Loader2 className="w-5 h-5 animate-spin mr-2" aria-hidden="true" /> : null}
                Save Event
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Stat card ─────────────────────────────────────────────────────────────────
function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-3 flex flex-col gap-1">
      <span className="text-xs font-mono text-muted-foreground uppercase tracking-wider">{label}</span>
      <span className={cn("text-2xl font-display font-black", color)}>{value}</span>
    </div>
  );
}
