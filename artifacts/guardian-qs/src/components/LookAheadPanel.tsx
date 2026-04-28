import { useState, useMemo, useEffect, useCallback } from "react";
import {
  CalendarDays, ChevronDown, ChevronUp, Plus, Pencil, Trash2,
  CheckCircle2, AlertTriangle, Clock, Minus, Save, X, User,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// ── Types ─────────────────────────────────────────────────────────────────────

type ActivityStatus = "not-started" | "in-progress" | "complete" | "at-risk";

interface Activity {
  id: string;
  title: string;
  responsible: string;
  plannedStart: string; // YYYY-MM-DD
  plannedEnd: string;   // YYYY-MM-DD
  actualPct: number;    // 0–100
  status: ActivityStatus;
}

interface FormState {
  title: string;
  responsible: string;
  plannedStart: string;
  plannedEnd: string;
  actualPct: string;
  status: ActivityStatus;
}

// ── Storage ───────────────────────────────────────────────────────────────────

function storageKey(projectId: string) { return `gqs-lookahead-${projectId}`; }

function loadActivities(projectId: string): Activity[] {
  try {
    return JSON.parse(localStorage.getItem(storageKey(projectId)) ?? "[]");
  } catch { return []; }
}

function saveActivities(projectId: string, data: Activity[]) {
  try { localStorage.setItem(storageKey(projectId), JSON.stringify(data)); } catch {}
}

// ── Date Helpers ──────────────────────────────────────────────────────────────

function toDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function weekStart(ref: Date): Date {
  const d = new Date(ref);
  const day = d.getDay(); // 0=Sun
  const diff = day === 0 ? -6 : 1 - day; // Monday-anchored
  d.setDate(d.getDate() + diff);
  d.setHours(0, 0, 0, 0);
  return d;
}

function addDays(d: Date, n: number): Date {
  const r = new Date(d);
  r.setDate(r.getDate() + n);
  return r;
}

function fmtShort(iso: string): string {
  const d = toDate(iso);
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function fmtRange(start: Date, end: Date): string {
  const s = start.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  const e = end.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return `${s} – ${e}`;
}

// ── Status Helpers ────────────────────────────────────────────────────────────

const STATUS_LABELS: Record<ActivityStatus, string> = {
  "not-started": "Not Started",
  "in-progress": "In Progress",
  "complete":    "Complete",
  "at-risk":     "At Risk",
};

const STATUS_COLORS: Record<ActivityStatus, { dot: string; border: string; bg: string; text: string }> = {
  "not-started": { dot: "bg-zinc-500",    border: "border-l-zinc-500/40",    bg: "bg-zinc-500/5",    text: "text-zinc-400" },
  "in-progress": { dot: "bg-blue-400",    border: "border-l-blue-500/60",    bg: "bg-blue-500/5",    text: "text-blue-400" },
  "complete":    { dot: "bg-emerald-400", border: "border-l-emerald-500/60", bg: "bg-emerald-500/5", text: "text-emerald-400" },
  "at-risk":     { dot: "bg-red-400",     border: "border-l-red-500",        bg: "bg-red-500/8",     text: "text-red-400" },
};

const STATUS_ICON: Record<ActivityStatus, React.ReactNode> = {
  "not-started": <Minus       className="w-3 h-3" />,
  "in-progress": <Clock        className="w-3 h-3" />,
  "complete":    <CheckCircle2 className="w-3 h-3" />,
  "at-risk":     <AlertTriangle className="w-3 h-3" />,
};

// ── Blank form ────────────────────────────────────────────────────────────────

function blankForm(weekOffset = 0): FormState {
  const today = new Date();
  const ws = weekStart(today);
  const s = addDays(ws, weekOffset * 7);
  const e = addDays(s, 4);
  return {
    title: "",
    responsible: "",
    plannedStart: toIso(s),
    plannedEnd:   toIso(e),
    actualPct: "0",
    status: "not-started",
  };
}

// ── Activity Card ─────────────────────────────────────────────────────────────

function ActivityCard({
  activity, isOverdue, onEdit, onDelete,
}: {
  activity: Activity;
  isOverdue: boolean;
  onEdit: (a: Activity) => void;
  onDelete: (id: string) => void;
}) {
  const sc = STATUS_COLORS[activity.status];
  const isComplete = activity.status === "complete";
  return (
    <div className={cn(
      "rounded-lg border border-border border-l-4 p-3 transition-all",
      sc.border, sc.bg,
      isOverdue && activity.status !== "complete" && "border-l-red-500 bg-red-500/10",
    )}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0">
          <span className={cn("mt-0.5 shrink-0", sc.text)}>{STATUS_ICON[activity.status]}</span>
          <div className="min-w-0">
            <p className={cn("text-xs font-semibold leading-snug break-words", isComplete && "line-through text-muted-foreground")}>
              {activity.title}
            </p>
            {activity.responsible && (
              <div className="flex items-center gap-1 mt-0.5">
                <User className="w-2.5 h-2.5 text-muted-foreground shrink-0" />
                <span className="text-[10px] text-muted-foreground truncate">{activity.responsible}</span>
              </div>
            )}
          </div>
        </div>
        <div className="flex shrink-0 gap-0.5">
          <button onClick={() => onEdit(activity)} className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors">
            <Pencil className="w-3 h-3" />
          </button>
          <button onClick={() => onDelete(activity.id)} className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-400 transition-colors">
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {!isComplete && (
        <div className="mt-2 space-y-1">
          <div className="flex justify-between items-center">
            <span className="text-[10px] text-muted-foreground">{fmtShort(activity.plannedStart)} → {fmtShort(activity.plannedEnd)}</span>
            <span className={cn("text-[10px] font-mono font-bold", sc.text)}>{activity.actualPct}%</span>
          </div>
          <Progress value={activity.actualPct} className="h-1" />
        </div>
      )}

      {isOverdue && activity.status !== "complete" && (
        <div className="mt-1.5">
          <span className="text-[9px] font-mono uppercase tracking-wider text-red-400 bg-red-500/10 border border-red-500/20 px-1.5 py-0.5 rounded-full">
            Overdue — carry forward
          </span>
        </div>
      )}
    </div>
  );
}

// ── Week Column ───────────────────────────────────────────────────────────────

function WeekColumn({
  label, range, activities, overdue, onAdd, onEdit, onDelete,
}: {
  label: string;
  range: string;
  activities: Activity[];
  overdue?: boolean;
  onAdd: () => void;
  onEdit: (a: Activity) => void;
  onDelete: (id: string) => void;
}) {
  const atRisk = activities.filter(a => a.status === "at-risk").length;
  const complete = activities.filter(a => a.status === "complete").length;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between mb-1">
        <div>
          <p className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">{label}</p>
          <p className="text-[10px] text-muted-foreground">{range}</p>
        </div>
        <div className="flex gap-1 items-center">
          {atRisk > 0 && (
            <Badge variant="outline" className="text-[9px] px-1.5 py-0 border-red-500/30 text-red-400 bg-red-500/10">
              {atRisk} at risk
            </Badge>
          )}
          {activities.length > 0 && (
            <span className="text-[9px] font-mono text-muted-foreground">{complete}/{activities.length}</span>
          )}
        </div>
      </div>

      <div className="flex flex-col gap-2 min-h-[80px]">
        {activities.length === 0 && (
          <div className="flex-1 rounded-lg border border-dashed border-border/40 flex items-center justify-center py-6">
            <span className="text-[10px] text-muted-foreground">No activities</span>
          </div>
        )}
        {activities.map(a => (
          <ActivityCard key={a.id} activity={a} isOverdue={!!overdue} onEdit={onEdit} onDelete={onDelete} />
        ))}
      </div>

      <button
        onClick={onAdd}
        className="flex items-center gap-1.5 text-[10px] font-mono text-muted-foreground hover:text-primary transition-colors py-1"
      >
        <Plus className="w-3 h-3" /> Add activity
      </button>
    </div>
  );
}

// ── Inline Form ───────────────────────────────────────────────────────────────

function ActivityForm({
  form, onChange, onSave, onCancel, isEdit,
}: {
  form: FormState;
  onChange: (f: FormState) => void;
  onSave: () => void;
  onCancel: () => void;
  isEdit: boolean;
}) {
  const set = (k: keyof FormState) => (v: string) => onChange({ ...form, [k]: v });

  return (
    <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-3">
      <div className="flex items-center justify-between mb-1">
        <p className="text-xs font-mono font-bold text-primary uppercase tracking-wider">
          {isEdit ? "Edit Activity" : "New Activity"}
        </p>
        <button onClick={onCancel} className="text-muted-foreground hover:text-foreground transition-colors">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2 space-y-1">
          <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Activity Description</Label>
          <Input
            value={form.title}
            onChange={e => set("title")(e.target.value)}
            placeholder="e.g. Perform MARSSIM final survey — Building 3 North"
            className="h-8 text-xs bg-background/60 border-border"
            autoFocus
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Responsible / Crew</Label>
          <Input
            value={form.responsible}
            onChange={e => set("responsible")(e.target.value)}
            placeholder="e.g. J. Collins / Survey Team A"
            className="h-8 text-xs bg-background/60 border-border"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Status</Label>
          <Select value={form.status} onValueChange={v => set("status")(v as ActivityStatus)}>
            <SelectTrigger className="h-8 text-xs bg-background/60 border-border">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STATUS_LABELS) as ActivityStatus[]).map(s => (
                <SelectItem key={s} value={s} className="text-xs">{STATUS_LABELS[s]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Planned Start</Label>
          <Input
            type="date"
            value={form.plannedStart}
            onChange={e => set("plannedStart")(e.target.value)}
            className="h-8 text-xs bg-background/60 border-border"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">Planned End</Label>
          <Input
            type="date"
            value={form.plannedEnd}
            onChange={e => set("plannedEnd")(e.target.value)}
            className="h-8 text-xs bg-background/60 border-border"
          />
        </div>

        <div className="space-y-1">
          <Label className="text-[10px] font-mono uppercase text-muted-foreground tracking-wider">% Complete</Label>
          <Input
            type="number"
            min={0}
            max={100}
            value={form.actualPct}
            onChange={e => set("actualPct")(e.target.value)}
            className="h-8 text-xs bg-background/60 border-border"
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <Button size="sm" variant="ghost" onClick={onCancel} className="h-7 text-xs">Cancel</Button>
        <Button
          size="sm"
          onClick={onSave}
          disabled={!form.title.trim()}
          className="h-7 text-xs gap-1.5"
        >
          <Save className="w-3 h-3" />
          {isEdit ? "Save Changes" : "Add Activity"}
        </Button>
      </div>
    </div>
  );
}

// ── Main Panel ────────────────────────────────────────────────────────────────

interface Props {
  projectId: string;
}

export default function LookAheadPanel({ projectId }: Props) {
  const [activities, setActivities] = useState<Activity[]>(() => loadActivities(projectId));
  const [collapsed, setCollapsed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(blankForm(0));

  // Persist on every change
  useEffect(() => { saveActivities(projectId, activities); }, [projectId, activities]);

  // ── Week buckets ─────────────────────────────────────────────────────────
  const { weeks, overdueIds } = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const ws0 = weekStart(today);

    const ranges = [0, 1, 2].map(i => ({
      start: addDays(ws0, i * 7),
      end:   addDays(ws0, i * 7 + 6),
    }));

    const overdueIds = new Set<string>();
    const buckets: Activity[][] = [[], [], []];

    activities.forEach(a => {
      const aStart = toDate(a.plannedStart);
      const aEnd   = toDate(a.plannedEnd);

      // Overdue: ends before today and not complete
      if (aEnd < today && a.status !== "complete") overdueIds.add(a.id);

      // Place in first matching week bucket (by plannedStart)
      let placed = false;
      for (let i = 0; i < 3; i++) {
        if (aStart >= ranges[i].start && aStart <= ranges[i].end) {
          buckets[i].push(a);
          placed = true;
          break;
        }
      }
      // Overdue items always appear in week 1 carry-forward
      if (!placed && overdueIds.has(a.id)) {
        buckets[0].push(a);
      }
      // Activities starting after the 3-week window: append to week 3
      if (!placed && !overdueIds.has(a.id) && aStart > ranges[2].end) {
        buckets[2].push(a);
      }
    });

    const weeks = ranges.map((r, i) => ({
      label:      i === 0 ? "This Week" : i === 1 ? "Next Week" : "Week 3",
      range:      fmtRange(r.start, r.end),
      activities: buckets[i],
    }));

    return { weeks, overdueIds };
  }, [activities]);

  // ── Summary stats ─────────────────────────────────────────────────────────
  const total    = activities.length;
  const complete = activities.filter(a => a.status === "complete").length;
  const atRisk   = activities.filter(a => a.status === "at-risk").length;
  const overdue  = overdueIds.size;

  // ── Mutations ─────────────────────────────────────────────────────────────
  const openAdd = useCallback((weekOffset = 0) => {
    setEditingId(null);
    setForm(blankForm(weekOffset));
    setShowForm(true);
    setCollapsed(false);
  }, []);

  const openEdit = useCallback((a: Activity) => {
    setEditingId(a.id);
    setForm({
      title:        a.title,
      responsible:  a.responsible,
      plannedStart: a.plannedStart,
      plannedEnd:   a.plannedEnd,
      actualPct:    String(a.actualPct),
      status:       a.status,
    });
    setShowForm(true);
    setCollapsed(false);
  }, []);

  const handleSave = useCallback(() => {
    if (!form.title.trim()) return;
    const activity: Activity = {
      id:           editingId ?? crypto.randomUUID(),
      title:        form.title.trim(),
      responsible:  form.responsible.trim(),
      plannedStart: form.plannedStart,
      plannedEnd:   form.plannedEnd,
      actualPct:    Math.min(100, Math.max(0, parseInt(form.actualPct) || 0)),
      status:       form.status,
    };
    setActivities(prev =>
      editingId
        ? prev.map(a => a.id === editingId ? activity : a)
        : [...prev, activity],
    );
    setShowForm(false);
    setEditingId(null);
  }, [form, editingId]);

  const handleDelete = useCallback((id: string) => {
    setActivities(prev => prev.filter(a => a.id !== id));
    if (editingId === id) { setShowForm(false); setEditingId(null); }
  }, [editingId]);

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-2">
        <span className="text-xs font-mono text-muted-foreground uppercase tracking-widest">3-Week Look-Ahead</span>
        <div className="flex-1 h-px bg-border/40" />
        <div className="flex items-center gap-2">
          {overdue > 0 && (
            <Badge variant="outline" className="text-[9px] px-1.5 border-red-500/30 text-red-400 bg-red-500/10">
              {overdue} overdue
            </Badge>
          )}
          {atRisk > 0 && (
            <Badge variant="outline" className="text-[9px] px-1.5 border-orange-500/30 text-orange-400 bg-orange-500/10">
              {atRisk} at risk
            </Badge>
          )}
          {total > 0 && (
            <span className="text-[10px] font-mono text-muted-foreground">{complete}/{total} complete</span>
          )}
          <button
            onClick={() => setCollapsed(c => !c)}
            className="p-1 rounded hover:bg-white/5 text-muted-foreground hover:text-foreground transition-colors"
          >
            {collapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <div className="space-y-4">
          {/* 3 week columns */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {weeks.map((week, i) => (
              <WeekColumn
                key={week.label}
                label={week.label}
                range={week.range}
                activities={week.activities}
                overdue={i === 0}
                onAdd={() => openAdd(i)}
                onEdit={openEdit}
                onDelete={handleDelete}
              />
            ))}
          </div>

          {/* Inline form */}
          {showForm && (
            <ActivityForm
              form={form}
              onChange={setForm}
              onSave={handleSave}
              onCancel={() => { setShowForm(false); setEditingId(null); }}
              isEdit={!!editingId}
            />
          )}

          {/* Global add button (if no form) */}
          {!showForm && (
            <div className="flex items-center justify-between pt-1 border-t border-border/20">
              <span className="text-[10px] text-muted-foreground font-mono">
                Rolling 3-week schedule · {total} activit{total === 1 ? "y" : "ies"}
              </span>
              <Button size="sm" variant="outline" onClick={() => openAdd(0)} className="h-7 text-xs gap-1.5">
                <Plus className="w-3 h-3" /> Add Activity
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
