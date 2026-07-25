import { useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Wrench, Plus, Trash2, ChevronDown, ChevronUp, CheckCircle2, AlertTriangle, Clock, Info, Play, ListChecks, Users as UsersIcon, Package } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

const API_BASE = getApiBase();

const STATUSES = ["draft", "approved", "scheduled", "in-progress", "on-hold", "completed", "cancelled"];
const WORK_TYPES = ["corrective", "preventive", "predictive", "outage", "safety"];
const PRIORITIES = ["low", "normal", "high", "urgent", "emergency"];

const STATUS_CONFIG: Record<string, { color: string; icon: React.ElementType }> = {
  draft:         { color: "bg-muted text-muted-foreground border-border", icon: Clock },
  approved:      { color: "bg-sky-500/10 text-sky-400 border-sky-500/20", icon: CheckCircle2 },
  scheduled:     { color: "bg-violet-500/10 text-violet-400 border-violet-500/20", icon: Clock },
  "in-progress": { color: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20", icon: Play },
  "on-hold":     { color: "bg-orange-500/10 text-orange-400 border-orange-500/20", icon: AlertTriangle },
  completed:     { color: "bg-primary/10 text-primary border-primary/20", icon: CheckCircle2 },
  cancelled:     { color: "bg-red-500/10 text-red-400 border-red-500/20", icon: AlertTriangle },
};

interface WorkOrder {
  id: number; projectId: number; woNumber: string; title: string; description: string;
  assetTag: string; workType: string; status: string; priority: string;
  criticality: number; safetyClass: string; lockoutRequired: boolean; twoPersonRule: boolean;
  requestedBy: string; assignedTo: string; plannedStart: string | null; plannedFinish: string | null;
  actualStart: string | null; actualFinish: string | null;
  estimatedHours: number | null; actualHours: number | null;
  parentPmScheduleId: number | null;
  notes: string; createdAt: string;
}

interface WorkOrderDetail extends WorkOrder {
  tasks: Array<{ id: number; seq: number; instruction: string; completed: boolean; completedBy: string | null; completedAt: string | null }>;
  labor: Array<{ id: number; craft: string; technician: string; hours: number; laborDate: string }>;
  parts: Array<{ id: number; partId: number; partNumber: string; description: string; qtyRequested: number; qtyIssued: number }>;
}

const EMPTY = {
  woNumber: "", title: "", description: "", assetTag: "",
  workType: "corrective", status: "draft", priority: "normal",
  criticality: "3", safetyClass: "non-safety",
  lockoutRequired: false, twoPersonRule: false,
  requestedBy: "", assignedTo: "",
  plannedStart: "", plannedFinish: "",
  estimatedHours: "", notes: "",
};

export default function WorkOrdersPage() {
  const [, params] = useRoute("/projects/:id/work-orders");
  const projectId = params?.id;
  const { toast } = useToast();
  const { userEmail } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [expanded, setExpanded] = useState<number | null>(null);
  const [form, setForm] = useState({ ...EMPTY });

  const { data: wos = [], isLoading } = useQuery<WorkOrder[]>({
    queryKey: ["work-orders", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/work-orders`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: (body: typeof EMPTY) =>
      fetch(`${API_BASE}/api/projects/${projectId}/work-orders`, {
        method: "POST", headers: apiHeaders(), body: JSON.stringify({
          ...body,
          criticality: Number(body.criticality),
          estimatedHours: body.estimatedHours ? Number(body.estimatedHours) : null,
        }),
      }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["work-orders", projectId] });
        toast({ title: "Work order created" });
        setShowForm(false); setForm({ ...EMPTY });
      } else {
        toast({ title: "Error", description: res.error || "Could not create", variant: "destructive" });
      }
    },
  });

  const completeMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/work-orders/${id}/complete`, {
        method: "POST", headers: apiHeaders(),
      }).then(r => r.json()),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["work-orders", projectId] });
      toast({ title: "Work order completed" });
    },
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/work-orders/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["work-orders", projectId] }); toast({ title: "Deleted" }); },
  });

  const f = (k: keyof typeof EMPTY, v: any) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <Wrench className="w-6 h-6 text-primary" /> Work Orders
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Corrective, preventive, outage and safety work — full lifecycle from draft through completion with task, labor, and parts traceability.
          </p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> New WO
        </Button>
      </div>

      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-sm text-foreground/90 leading-relaxed">
          Every work order is the system of record for executed work on this site. Status moves draft → approved → scheduled → in-progress → completed; the audit trail of tasks completed, labor charged, and parts issued is preserved for ASME NQA-1, INPO AP-913, and 10 CFR 50 Appendix B compliance reporting. Issuing parts decrements stock atomically — there is no path that allows a phantom or negative inventory.
        </p>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-foreground">Create work order</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="WO Number *"><Input value={form.woNumber} onChange={e => f("woNumber", e.target.value)} placeholder="WO-00001" /></Field>
            <Field label="Title *"><Input value={form.title} onChange={e => f("title", e.target.value)} /></Field>
            <Field label="Asset Tag"><Input value={form.assetTag} onChange={e => f("assetTag", e.target.value)} placeholder="e.g. P-101A" /></Field>
            <Field label="Work Type"><Select value={form.workType} onChange={v => f("workType", v)} options={WORK_TYPES} /></Field>
            <Field label="Priority"><Select value={form.priority} onChange={v => f("priority", v)} options={PRIORITIES} /></Field>
            <Field label="Criticality (1=critical … 4=non-critical)"><Input type="number" min="1" max="4" value={form.criticality} onChange={e => f("criticality", e.target.value)} /></Field>
            <Field label="Requested By"><Input value={form.requestedBy} onChange={e => f("requestedBy", e.target.value)} /></Field>
            <Field label="Assigned To"><Input value={form.assignedTo} onChange={e => f("assignedTo", e.target.value)} /></Field>
            <Field label="Planned Start"><Input type="date" value={form.plannedStart} onChange={e => f("plannedStart", e.target.value)} /></Field>
            <Field label="Planned Finish"><Input type="date" value={form.plannedFinish} onChange={e => f("plannedFinish", e.target.value)} /></Field>
            <Field label="Estimated Hours"><Input type="number" step="0.25" value={form.estimatedHours} onChange={e => f("estimatedHours", e.target.value)} /></Field>
            <div className="flex items-center gap-4 pt-6">
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input type="checkbox" checked={form.lockoutRequired} onChange={e => f("lockoutRequired", e.target.checked)} />
                LOTO required
              </label>
              <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <input type="checkbox" checked={form.twoPersonRule} onChange={e => f("twoPersonRule", e.target.checked)} />
                Two-person rule
              </label>
            </div>
            <div className="md:col-span-2">
              <Field label="Description"><textarea className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm" rows={3} value={form.description} onChange={e => f("description", e.target.value)} /></Field>
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => addMut.mutate(form)} disabled={!form.woNumber || !form.title || addMut.isPending} className="bg-primary text-primary-foreground">
              {addMut.isPending ? "Saving…" : "Create"}
            </Button>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {/* List */}
      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : wos.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground">
          No work orders yet. Click <span className="text-foreground font-medium">New WO</span> to create the first one. Auto-generated WOs from PM schedules will also appear here.
        </div>
      ) : (
        <div className="space-y-2">
          {wos.map(wo => {
            const cfg = STATUS_CONFIG[wo.status] ?? STATUS_CONFIG.draft;
            const Icon = cfg.icon;
            const isOpen = expanded === wo.id;
            return (
              <div key={wo.id} className="bg-card border border-border rounded-xl overflow-hidden">
                <div className="flex items-center gap-3 p-4">
                  <button onClick={() => setExpanded(isOpen ? null : wo.id)} className="text-muted-foreground hover:text-foreground">
                    {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-sm text-foreground font-semibold">{wo.woNumber}</span>
                      <span className="text-foreground truncate">{wo.title}</span>
                      <Badge className={`${cfg.color} border text-xs gap-1`}><Icon className="w-3 h-3" />{wo.status}</Badge>
                      <Badge variant="outline" className="text-xs">{wo.workType}</Badge>
                      <Badge variant="outline" className="text-xs">P{wo.criticality}</Badge>
                      {wo.lockoutRequired && <Badge className="bg-orange-500/10 text-orange-400 border-orange-500/20 text-xs">LOTO</Badge>}
                      {wo.parentPmScheduleId && <Badge className="bg-violet-500/10 text-violet-400 border-violet-500/20 text-xs">PM #{wo.parentPmScheduleId}</Badge>}
                    </div>
                    {wo.assetTag && <div className="text-xs text-muted-foreground mt-1">Asset: <span className="font-mono">{wo.assetTag}</span> · Assigned: {wo.assignedTo || "—"}</div>}
                  </div>
                  {wo.status !== "completed" && wo.status !== "cancelled" && (
                    <Button size="sm" variant="outline" onClick={() => completeMut.mutate(wo.id)}><CheckCircle2 className="w-3 h-3 mr-1" />Complete</Button>
                  )}
                  <Button size="sm" variant="ghost" onClick={() => deleteMut.mutate(wo.id)}>
                    <Trash2 className="w-3 h-3 text-red-400" />
                  </Button>
                </div>
                {isOpen && <WoDetailPanel projectId={projectId!} woId={wo.id} />}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>
      {children}
    </div>
  );
}

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <select value={value} onChange={e => onChange(e.target.value)}
      className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground">
      {options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

function WoDetailPanel({ projectId, woId }: { projectId: string; woId: number }) {
  const { toast } = useToast();
  const { userEmail } = useAuth();
  const qc = useQueryClient();
  const { data: detail } = useQuery<WorkOrderDetail>({
    queryKey: ["wo-detail", woId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/work-orders/${woId}`, { headers: apiHeaders() }).then(r => r.json()),
  });
  const [taskInput, setTaskInput] = useState("");
  const [laborForm, setLaborForm] = useState({ craft: "", technician: "", hours: "", laborDate: new Date().toISOString().slice(0,10) });

  const addTaskMut = useMutation({
    mutationFn: () => fetch(`${API_BASE}/api/work-orders/${woId}/tasks`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({ instruction: taskInput, seq: (detail?.tasks.length ?? 0) + 1 }),
    }).then(r => r.json()),
    onSuccess: (r) => { if (r.ok) { setTaskInput(""); qc.invalidateQueries({ queryKey: ["wo-detail", woId] }); } },
  });
  const toggleTaskMut = useMutation({
    mutationFn: ({ id, completed }: { id: number; completed: boolean }) =>
      fetch(`${API_BASE}/api/wo-tasks/${id}`, {
        method: "PATCH", headers: apiHeaders(),
        body: JSON.stringify({ completed, completedBy: userEmail }),
      }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["wo-detail", woId] }),
  });
  const addLaborMut = useMutation({
    mutationFn: () => fetch(`${API_BASE}/api/work-orders/${woId}/labor`, {
      method: "POST", headers: apiHeaders(),
      body: JSON.stringify({ ...laborForm, hours: Number(laborForm.hours) }),
    }).then(r => r.json()),
    onSuccess: (r) => {
      if (r.ok) { setLaborForm(f => ({ ...f, hours: "" })); qc.invalidateQueries({ queryKey: ["wo-detail", woId] }); }
      else toast({ title: "Error", description: r.error, variant: "destructive" });
    },
  });

  if (!detail) return <div className="px-4 pb-4 text-xs text-muted-foreground">Loading detail…</div>;

  return (
    <div className="border-t border-border bg-background/50 px-4 py-4 space-y-5">
      {detail.description && <p className="text-sm text-foreground/80">{detail.description}</p>}

      <Section title="Tasks" icon={ListChecks} count={detail.tasks.length}>
        {detail.tasks.length === 0 && <div className="text-xs text-muted-foreground">No tasks yet — add the procedure steps below.</div>}
        {detail.tasks.map(t => (
          <label key={t.id} className="flex items-start gap-2 text-sm cursor-pointer py-1">
            <input type="checkbox" className="mt-1" checked={t.completed} onChange={e => toggleTaskMut.mutate({ id: t.id, completed: e.target.checked })} />
            <div className="flex-1">
              <span className={t.completed ? "line-through text-muted-foreground" : "text-foreground"}>
                <span className="font-mono text-xs text-muted-foreground mr-2">#{t.seq}</span>{t.instruction}
              </span>
              {t.completed && t.completedBy && <div className="text-[10px] font-mono text-muted-foreground mt-0.5">✓ {t.completedBy} · {t.completedAt?.slice(0,10)}</div>}
            </div>
          </label>
        ))}
        <div className="flex gap-2 pt-2">
          <Input value={taskInput} onChange={e => setTaskInput(e.target.value)} placeholder="Add procedure step…" />
          <Button size="sm" onClick={() => taskInput && addTaskMut.mutate()}>Add</Button>
        </div>
      </Section>

      <Section title="Labor" icon={UsersIcon} count={detail.labor.length} subtitle={detail.labor.length > 0 ? `${detail.labor.reduce((s,l) => s + Number(l.hours), 0).toFixed(2)} hrs total` : ""}>
        {detail.labor.map(l => (
          <div key={l.id} className="text-sm flex items-center gap-3 py-1 border-b border-border/50 last:border-0">
            <span className="font-mono text-xs text-muted-foreground w-24">{l.laborDate}</span>
            <span className="text-foreground flex-1">{l.technician || "—"} <span className="text-muted-foreground">({l.craft || "—"})</span></span>
            <span className="font-mono text-foreground">{Number(l.hours).toFixed(2)} hr</span>
          </div>
        ))}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 pt-2">
          <Input placeholder="Craft" value={laborForm.craft} onChange={e => setLaborForm(f => ({ ...f, craft: e.target.value }))} />
          <Input placeholder="Technician" value={laborForm.technician} onChange={e => setLaborForm(f => ({ ...f, technician: e.target.value }))} />
          <Input type="number" step="0.25" placeholder="Hours" value={laborForm.hours} onChange={e => setLaborForm(f => ({ ...f, hours: e.target.value }))} />
          <Input type="date" value={laborForm.laborDate} onChange={e => setLaborForm(f => ({ ...f, laborDate: e.target.value }))} />
          <Button size="sm" onClick={() => Number(laborForm.hours) > 0 && addLaborMut.mutate()}>Log</Button>
        </div>
      </Section>

      <Section title="Parts" icon={Package} count={detail.parts.length}>
        {detail.parts.length === 0 ? (
          <div className="text-xs text-muted-foreground">No parts requested. Issue parts from the Parts Inventory page or add a request line here in a future update.</div>
        ) : (
          detail.parts.map(p => (
            <div key={p.id} className="text-sm flex items-center gap-3 py-1 border-b border-border/50 last:border-0">
              <span className="font-mono text-xs text-foreground w-32 truncate">{p.partNumber}</span>
              <span className="text-foreground flex-1 truncate">{p.description}</span>
              <span className="text-xs text-muted-foreground">requested {Number(p.qtyRequested).toFixed(2)} · issued {Number(p.qtyIssued).toFixed(2)}</span>
            </div>
          ))
        )}
      </Section>
    </div>
  );
}

function Section({ title, icon: Icon, count, subtitle, children }: { title: string; icon: React.ElementType; count: number; subtitle?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-2">
        <Icon className="w-4 h-4 text-primary" />
        <span className="text-sm font-semibold text-foreground">{title}</span>
        <Badge variant="outline" className="text-xs">{count}</Badge>
        {subtitle && <span className="text-xs text-muted-foreground ml-2">{subtitle}</span>}
      </div>
      <div className="pl-6 space-y-1">{children}</div>
    </div>
  );
}
