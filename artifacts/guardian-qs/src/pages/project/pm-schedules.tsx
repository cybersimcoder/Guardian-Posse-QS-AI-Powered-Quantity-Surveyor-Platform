import { useState } from "react";
import { useRoute } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CalendarClock, Plus, Trash2, Play, Info, AlertTriangle, CheckCircle2, Pause } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { getApiBase, apiHeaders } from "@/lib/api";
import { useAuth } from "@/lib/authContext";

const API_BASE = getApiBase();

interface PmSchedule {
  id: number; projectId: number; code: string; title: string; assetTag: string;
  workType: string; frequencyType: string;
  intervalDays: number | null; intervalHours: number | null; intervalCycles: number | null;
  lastGeneratedDate: string | null; nextDueDate: string | null;
  leadTimeDays: number; criticality: number; active: boolean;
  taskTemplate: any[]; partsTemplate: any[];
  notes: string; createdAt: string;
}

const EMPTY = {
  code: "", title: "", assetTag: "",
  workType: "preventive", frequencyType: "calendar",
  intervalDays: "30", intervalHours: "", intervalCycles: "",
  nextDueDate: "", leadTimeDays: "7", criticality: "3",
  active: true, notes: "",
  taskTemplateText: "", // one instruction per line
};

function dueClass(nextDueDate: string | null, leadDays: number): { cls: string; label: string } {
  if (!nextDueDate) return { cls: "bg-muted text-muted-foreground border-border", label: "no due date" };
  const due = new Date(nextDueDate);
  const today = new Date(); today.setHours(0,0,0,0);
  const diffDays = Math.floor((due.getTime() - today.getTime()) / 86400000);
  if (diffDays < 0) return { cls: "bg-red-500/10 text-red-400 border-red-500/20", label: `overdue ${Math.abs(diffDays)}d` };
  if (diffDays <= leadDays) return { cls: "bg-yellow-500/10 text-yellow-400 border-yellow-500/20", label: `due in ${diffDays}d` };
  return { cls: "bg-primary/10 text-primary border-primary/20", label: `due in ${diffDays}d` };
}

export default function PmSchedulesPage() {
  const [, params] = useRoute("/projects/:id/pm-schedules");
  const projectId = params?.id;
  const { toast } = useToast();
  const { userEmail } = useAuth();
  const qc = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });

  const { data: pms = [], isLoading } = useQuery<PmSchedule[]>({
    queryKey: ["pm-schedules", projectId],
    queryFn: () => fetch(`${API_BASE}/api/projects/${projectId}/pm-schedules`, { headers: apiHeaders() }).then(r => r.json()),
    enabled: !!projectId,
  });

  const addMut = useMutation({
    mutationFn: () => {
      const tasks = form.taskTemplateText.split("\n").map(s => s.trim()).filter(Boolean)
        .map((instruction, i) => ({ seq: i + 1, instruction }));
      return fetch(`${API_BASE}/api/projects/${projectId}/pm-schedules`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({
          code: form.code, title: form.title, assetTag: form.assetTag,
          workType: form.workType, frequencyType: form.frequencyType,
          intervalDays: form.intervalDays ? Number(form.intervalDays) : null,
          intervalHours: form.intervalHours ? Number(form.intervalHours) : null,
          intervalCycles: form.intervalCycles ? Number(form.intervalCycles) : null,
          nextDueDate: form.nextDueDate || null,
          leadTimeDays: Number(form.leadTimeDays),
          criticality: Number(form.criticality),
          active: form.active,
          taskTemplate: tasks, partsTemplate: [],
          notes: form.notes,
        }),
      }).then(r => r.json());
    },
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["pm-schedules", projectId] });
        toast({ title: "PM schedule created" });
        setShowForm(false); setForm({ ...EMPTY });
      } else {
        toast({ title: "Error", description: res.error, variant: "destructive" });
      }
    },
  });

  const generateMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/pm-schedules/${id}/generate-wo`, {
        method: "POST", headers: apiHeaders(),
        body: JSON.stringify({ requestedBy: userEmail || "system" }),
      }).then(r => r.json()),
    onSuccess: (res) => {
      if (res.ok) {
        qc.invalidateQueries({ queryKey: ["pm-schedules", projectId] });
        qc.invalidateQueries({ queryKey: ["work-orders", projectId] });
        toast({ title: "Work order generated", description: `${res.wo.woNumber} · next due ${res.nextDueDate}` });
      } else {
        toast({ title: "Error", description: res.detail || res.error, variant: "destructive" });
      }
    },
  });

  const toggleActiveMut = useMutation({
    mutationFn: ({ id, active }: { id: number; active: boolean }) =>
      fetch(`${API_BASE}/api/projects/${projectId}/pm-schedules/${id}`, {
        method: "PATCH", headers: apiHeaders(), body: JSON.stringify({ active }),
      }).then(r => r.json()),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["pm-schedules", projectId] }),
  });

  const deleteMut = useMutation({
    mutationFn: (id: number) =>
      fetch(`${API_BASE}/api/projects/${projectId}/pm-schedules/${id}`, { method: "DELETE", headers: apiHeaders() }),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["pm-schedules", projectId] }); toast({ title: "Deleted" }); },
  });

  const f = (k: keyof typeof EMPTY, v: any) => setForm(p => ({ ...p, [k]: v }));

  return (
    <div className="p-6 max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-display font-black text-foreground flex items-center gap-2">
            <CalendarClock className="w-6 h-6 text-primary" /> Preventive Maintenance Schedules
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Calendar-based PM templates that generate draft work orders on schedule.
          </p>
        </div>
        <Button onClick={() => setShowForm(s => !s)} className="bg-primary text-primary-foreground hover:bg-primary/90 gap-2">
          <Plus className="w-4 h-4" /> New PM
        </Button>
      </div>

      <div className="bg-card border border-primary/15 rounded-xl p-4 flex gap-3">
        <Info className="w-4 h-4 text-primary shrink-0 mt-0.5" />
        <p className="text-sm text-foreground/90 leading-relaxed">
          Each schedule is a preventive maintenance template. When you click <span className="font-mono text-xs text-primary">Generate WO</span> a draft work order is created from the template, the next-due date is advanced by the interval, and the task list is cloned. Runtime- and condition-based triggers require external signals and will return an honest 400 — they are not yet wired to a runtime source.
        </p>
      </div>

      {showForm && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-4">
          <h2 className="font-semibold text-foreground">Create PM schedule</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <Field label="Code *"><Input value={form.code} onChange={e => f("code", e.target.value)} placeholder="PM-001" /></Field>
            <Field label="Title *"><Input value={form.title} onChange={e => f("title", e.target.value)} placeholder="Quarterly motor inspection" /></Field>
            <Field label="Asset Tag"><Input value={form.assetTag} onChange={e => f("assetTag", e.target.value)} placeholder="P-101A" /></Field>
            <Field label="Frequency Type">
              <select value={form.frequencyType} onChange={e => f("frequencyType", e.target.value)}
                className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm text-foreground">
                <option value="calendar">calendar (days)</option>
                <option value="runtime">runtime (hours) — external trigger</option>
                <option value="cycles">cycles — external trigger</option>
                <option value="condition">condition — external trigger</option>
              </select>
            </Field>
            <Field label="Interval (days)"><Input type="number" value={form.intervalDays} onChange={e => f("intervalDays", e.target.value)} /></Field>
            <Field label="Lead Time (days)"><Input type="number" value={form.leadTimeDays} onChange={e => f("leadTimeDays", e.target.value)} /></Field>
            <Field label="Next Due Date"><Input type="date" value={form.nextDueDate} onChange={e => f("nextDueDate", e.target.value)} /></Field>
            <Field label="Criticality (1=critical … 4=non-critical)"><Input type="number" min="1" max="4" value={form.criticality} onChange={e => f("criticality", e.target.value)} /></Field>
            <div className="md:col-span-2">
              <Field label="Task Template (one step per line)">
                <textarea className="w-full bg-background border border-border rounded-md px-3 py-2 text-sm font-mono" rows={5}
                  value={form.taskTemplateText} onChange={e => f("taskTemplateText", e.target.value)}
                  placeholder={"Verify LOTO applied\nMeasure motor amps\nLubricate bearings\nReplace seal if leak observed"} />
              </Field>
            </div>
            <div className="md:col-span-2">
              <Field label="Notes"><Input value={form.notes} onChange={e => f("notes", e.target.value)} /></Field>
            </div>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => addMut.mutate()} disabled={!form.code || !form.title || addMut.isPending} className="bg-primary text-primary-foreground">
              {addMut.isPending ? "Saving…" : "Create"}
            </Button>
            <Button variant="outline" onClick={() => setShowForm(false)}>Cancel</Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="text-sm text-muted-foreground">Loading…</div>
      ) : pms.length === 0 ? (
        <div className="bg-card border border-border rounded-xl p-8 text-center text-muted-foreground">
          No PM schedules yet. Click <span className="text-foreground font-medium">New PM</span> to create one.
        </div>
      ) : (
        <div className="space-y-2">
          {pms.map(pm => {
            const d = dueClass(pm.nextDueDate, pm.leadTimeDays);
            const taskCount = Array.isArray(pm.taskTemplate) ? pm.taskTemplate.length : 0;
            return (
              <div key={pm.id} className="bg-card border border-border rounded-xl p-4">
                <div className="flex items-center gap-3 flex-wrap">
                  <span className="font-mono text-sm text-foreground font-semibold">{pm.code}</span>
                  <span className="text-foreground">{pm.title}</span>
                  {pm.active
                    ? <Badge className="bg-primary/10 text-primary border-primary/20 text-xs gap-1"><CheckCircle2 className="w-3 h-3" />active</Badge>
                    : <Badge className="bg-muted text-muted-foreground border-border text-xs gap-1"><Pause className="w-3 h-3" />paused</Badge>}
                  <Badge className={`${d.cls} border text-xs`}>{d.label}</Badge>
                  <Badge variant="outline" className="text-xs">P{pm.criticality}</Badge>
                  <Badge variant="outline" className="text-xs">{taskCount} steps</Badge>
                  {pm.frequencyType !== "calendar" && (
                    <Badge className="bg-orange-500/10 text-orange-400 border-orange-500/20 text-xs gap-1">
                      <AlertTriangle className="w-3 h-3" />{pm.frequencyType} (manual)
                    </Badge>
                  )}
                  <div className="flex-1" />
                  <Button size="sm" variant="outline" onClick={() => generateMut.mutate(pm.id)} disabled={generateMut.isPending}>
                    <Play className="w-3 h-3 mr-1" />Generate WO
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => toggleActiveMut.mutate({ id: pm.id, active: !pm.active })}>
                    {pm.active ? "Pause" : "Resume"}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => deleteMut.mutate(pm.id)}>
                    <Trash2 className="w-3 h-3 text-red-400" />
                  </Button>
                </div>
                <div className="text-xs text-muted-foreground mt-2 flex gap-4 flex-wrap">
                  {pm.assetTag && <span>Asset: <span className="font-mono text-foreground">{pm.assetTag}</span></span>}
                  <span>Every <span className="font-mono text-foreground">{pm.intervalDays ?? "—"}</span> days</span>
                  <span>Last generated: <span className="font-mono">{pm.lastGeneratedDate ?? "never"}</span></span>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="space-y-1"><Label className="text-xs uppercase tracking-wider text-muted-foreground">{label}</Label>{children}</div>;
}
