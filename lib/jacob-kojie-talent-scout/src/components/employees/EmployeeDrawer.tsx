import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Download, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { ResumeBatchUpload } from "@/components/ResumeBatchUpload";
import { PocketCandidateImports } from "@/components/PocketCandidateImports";
import { downloadCareerOriginal } from "@/lib/careerApi";
import { useEmployeeDetail } from "@/hooks/use-staffed-employees";
import { AssignmentFields, type AssignmentForm } from "./AssignmentFields";
import {
  archiveEmployee, currentEmployeeScope, describeHistory, employeeKeys, fmtDate, isVersionConflict, sameEmployeeScope, STATUS_LABEL,
  updateEmployee, validateAssignment, EmployeeStaleError, EmployeeTimeoutError, type Employee, type UpdateEmployeeInput,
} from "@/lib/staffedEmployeesApi";

const toForm = (e: Employee): AssignmentForm => ({ clientName: e.clientName, roleTitle: e.roleTitle, location: e.location, startDate: e.startDate?.slice(0, 10) ?? "", endDate: e.endDate?.slice(0, 10) ?? "", status: e.status, notes: e.notes });
const toInput = (e: Employee, f: AssignmentForm, preferredResumeId: number | null): UpdateEmployeeInput => ({
  version: e.version, clientName: f.clientName.trim(), roleTitle: f.roleTitle.trim(), location: f.location.trim(), startDate: f.startDate || null, endDate: f.endDate || null,
  status: f.status, notes: f.notes, preferredResumeId, confirmed: true });

export function EmployeeDrawer({ id, onClose }: { id: number | null; onClose: () => void }) {
  const qc = useQueryClient();
  const { data, isLoading, error, refetch, scope } = useEmployeeDetail(id);
  const [form, setForm] = useState<AssignmentForm | null>(null);
  const [formFor, setFormFor] = useState<string>("");
  const [msg, setMsg] = useState<{ kind: "error" | "warn" | "ok"; text: string; conflict?: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const emp = data?.employee;
  const stamp = emp ? `${emp.id}:${emp.version}` : "";

  useEffect(() => { setForm(null); setMsg(null); setFormFor(""); }, [id, scope.owner, scope.email]);
  useEffect(() => { if (emp && formFor !== stamp) { setForm(toForm(emp)); setFormFor(stamp); } }, [emp, stamp, formFor]);

  async function run(fn: () => Promise<Employee>, ok: string) {
    if (!emp) return;
    const s = currentEmployeeScope(); setBusy(true); setMsg(null);
    try {
      const saved = await fn();
      qc.setQueryData(employeeKeys.detail(s, saved.id), (old: any) => old ? { ...old, employee: saved } : old);
      qc.invalidateQueries({ queryKey: employeeKeys.all });
      qc.invalidateQueries({ queryKey: ["resume-vault"] }); qc.invalidateQueries({ queryKey: ["vault"] }); qc.invalidateQueries({ queryKey: ["career"] });
      setForm(toForm(saved)); setFormFor(`${saved.id}:${saved.version}`); setMsg({ kind: "ok", text: ok });
    } catch (e) {
      if (e instanceof EmployeeStaleError) return;
      if (isVersionConflict(e)) setMsg({ kind: "error", conflict: true, text: `${(e as Error).message} Someone changed this record. Reload the latest data and review before saving again; your edits were not applied.` });
      else if (e instanceof EmployeeTimeoutError) { setMsg({ kind: "warn", text: (e as Error).message }); qc.invalidateQueries({ queryKey: employeeKeys.all }); }
      else setMsg({ kind: "error", text: (e as Error).message });
    } finally { setBusy(false); }
  }
  const save = () => {
    if (!emp || !form) return;
    const v = validateAssignment(form); if (v) { setMsg({ kind: "error", text: v }); return; }
    void run(() => updateEmployee(scope, emp.id, toInput(emp, form, emp.preferredResumeId), undefined), "Saved.");
  };
  const designate = (rid: number) => { if (emp) void run(() => updateEmployee(scope, emp.id, toInput(emp, toForm(emp), rid)), "Current resume designated."); };
  const archive = (archived: boolean) => { if (emp) void run(() => archiveEmployee(scope, emp.id, emp.version, archived), archived ? "Archived. Candidate and resumes are untouched." : "Restored."); };
  async function reload() { setFormFor(""); setMsg(null); await refetch(); }
  async function download(rid: number, filename: string) {
    try { await downloadCareerOriginal(`scout:${rid}`, filename); } catch (e) { setMsg({ kind: "error", text: (e as Error).message }); }
  }
  void sameEmployeeScope;

  return (
    <Dialog open={id !== null} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-3xl max-h-[92vh] overflow-y-auto" data-testid="drawer-employee">
        <DialogHeader>
          <DialogTitle>{emp?.fullName ?? "Staffed employee"}</DialogTitle>
          <DialogDescription>{emp ? `${emp.email ?? "No email on file"} · ${emp.archivedAt ? "Archived" : STATUS_LABEL[emp.status]}` : "Assignment record and resume history"}</DialogDescription>
        </DialogHeader>
        {isLoading && <div data-testid="drawer-loading" className="space-y-2"><div className="h-6 rounded bg-muted animate-pulse" /><div className="h-24 rounded bg-muted animate-pulse" /></div>}
        {error && !data && (
          <div role="alert" data-testid="drawer-error" className="text-sm text-destructive">{(error as Error).message}
            <Button size="sm" variant="outline" className="ml-2" onClick={() => refetch()} data-testid="button-drawer-retry">Retry</Button></div>
        )}
        {data && emp && form && (<>
          {msg && (
            <div role={msg.kind === "ok" ? "status" : "alert"} data-testid="drawer-message" className={`text-sm ${msg.kind === "ok" ? "text-emerald-500" : msg.kind === "warn" ? "text-amber-500" : "text-destructive"}`}>
              {msg.text}{msg.conflict && <Button size="sm" variant="outline" className="ml-2" onClick={reload} data-testid="button-reload-latest">Reload latest</Button>}
            </div>
          )}
          {emp.archivedAt && <p className="text-xs text-muted-foreground" data-testid="text-archived">Archived {fmtDate(emp.archivedAt)}. Restore to edit.</p>}
          <fieldset disabled={!!emp.archivedAt || busy} className="space-y-3">
            <AssignmentFields prefix="edit" value={form} onChange={setForm} />
            <Button onClick={save} data-testid="button-save-employee">{busy && <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />}Save assignment</Button>
          </fieldset>
          <p className="text-xs text-muted-foreground" data-testid="text-dates">Start: {fmtDate(emp.startDate)} · End: {fmtDate(emp.endDate)}</p>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">Resumes</h3>
            {data.resumes.length === 0 && <p data-testid="text-no-resumes" className="text-sm text-muted-foreground">No resume attached yet. Upload one below to start this person's resume history.</p>}
            <ul className="space-y-1.5">
              {data.resumes.map((r) => (
                <li key={r.id} data-testid={`resume-row-${r.id}`} className="flex flex-wrap items-center gap-2 rounded-md border border-border px-3 py-2 text-sm">
                  <span className="font-medium break-all">{r.filename}</span>
                  <span className="text-xs text-muted-foreground">{fmtDate(r.createdAt)}</span>
                  {emp.preferredResumeId === r.id && <span data-testid={`badge-current-${r.id}`} className="rounded border border-primary/50 px-1.5 text-xs text-primary">Current</span>}
                  <span className="ml-auto flex gap-1">
                    {emp.preferredResumeId !== r.id && <Button size="sm" variant="outline" disabled={busy || !!emp.archivedAt} data-testid={`button-designate-${r.id}`} onClick={() => designate(r.id)}>Designate current</Button>}
                    {r.originalAvailable
                      ? <Button size="sm" variant="ghost" data-testid={`button-download-${r.id}`} onClick={() => download(r.id, r.filename)}><Download className="w-3.5 h-3.5 mr-1" />Original</Button>
                      : <span className="text-xs text-muted-foreground self-center">Original not stored</span>}
                  </span>
                </li>
              ))}
            </ul>
            <ResumeBatchUpload scoutId={null} contactId={emp.contactId} onSaved={() => { qc.invalidateQueries({ queryKey: employeeKeys.all }); void refetch(); }} />
          </section>

          <PocketCandidateImports contactId={emp.contactId} candidateName={emp.fullName} />

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">History</h3>
            {data.history.length === 0 && <p className="text-sm text-muted-foreground">No history recorded.</p>}
            <ol className="space-y-2" data-testid="list-history">
              {data.history.map((h) => (
                <li key={h.id} className="text-xs border-l-2 border-border pl-3">
                  <div className="font-medium capitalize">{h.kind} <span className="font-normal text-muted-foreground">{fmtDate(h.recordedAt)}</span></div>
                  {describeHistory(h).map((l) => <div key={l} className="text-muted-foreground">{l}</div>)}
                </li>
              ))}
            </ol>
          </section>
          <div className="pt-2 border-t border-border">
            {emp.archivedAt
              ? <Button variant="outline" disabled={busy} onClick={() => archive(false)} data-testid="button-restore-employee">Restore to vault</Button>
              : <Button variant="outline" disabled={busy} onClick={() => archive(true)} data-testid="button-archive-employee">Archive assignment</Button>}
            <p className="mt-1 text-xs text-muted-foreground">Archiving hides this assignment only. The person and their resumes are never deleted.</p>
          </div>
        </>)}
      </DialogContent>
    </Dialog>
  );
}
