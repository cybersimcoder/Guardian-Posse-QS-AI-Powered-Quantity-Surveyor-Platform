import { useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AssignmentFields, emptyAssignment, type AssignmentForm } from "./AssignmentFields";
import {
  createEmployee, currentEmployeeScope, duplicateCandidates, employeeKeys, existingAssignmentId, sameEmployeeScope, validateAssignment,
  EmployeeStaleError, EmployeeTimeoutError, type CreateEmployeeInput, type DuplicateCandidate, type Employee,
} from "@/lib/staffedEmployeesApi";

const cls = "w-full rounded-md border border-border bg-background px-2.5 py-1.5 text-sm";

export function AddEmployeeDialog({ open, onClose, onCreated, onOpenExisting }: {
  open: boolean; onClose: () => void; onCreated: (e: Employee) => void; onOpenExisting: (id: number) => void;
}) {
  const qc = useQueryClient();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [form, setForm] = useState<AssignmentForm>(emptyAssignment);
  const [error, setError] = useState<string | null>(null);
  const [uncertain, setUncertain] = useState(false);
  const [dupes, setDupes] = useState<DuplicateCandidate[] | null>(null);
  const [existing, setExisting] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef<CreateEmployeeInput | null>(null);
  const ctl = useRef<AbortController | null>(null);

  function reset() { setName(""); setEmail(""); setForm(emptyAssignment); setError(null); setUncertain(false); setDupes(null); setExisting(null); pending.current = null; }
  function close() { ctl.current?.abort(); reset(); onClose(); }

  async function submit(contactId?: number) {
    setError(null); setExisting(null); setUncertain(false);
    let input = pending.current;
    if (!contactId || !input) {
      if (!name.trim()) { setError("Full name is required."); return; }
      const v = validateAssignment(form);
      if (v) { setError(v); return; }
      input = { fullName: name.trim(), email: email.trim() || null, clientName: form.clientName.trim(), roleTitle: form.roleTitle.trim(), location: form.location.trim(),
        startDate: form.startDate || null, endDate: form.endDate || null, status: form.status, notes: form.notes, confirmed: true };
      pending.current = input;
    }
    const body: CreateEmployeeInput = contactId ? { ...input, contactId } : input;
    const scope = currentEmployeeScope();
    ctl.current?.abort(); const c = new AbortController(); ctl.current = c;
    setBusy(true);
    try {
      const emp = await createEmployee(scope, body, c.signal);
      qc.invalidateQueries({ queryKey: employeeKeys.all });
      reset(); onCreated(emp);
    } catch (e) {
      if (e instanceof EmployeeStaleError) { if (!sameEmployeeScope(scope, currentEmployeeScope())) { reset(); onClose(); } return; }
      const d = duplicateCandidates(e);
      if (d) { setDupes(d); setError((e as Error).message); }
      else if (existingAssignmentId(e) !== null) { setExisting(existingAssignmentId(e)); setDupes(null); setError((e as Error).message); }
      else { setError((e as Error).message); if (e instanceof EmployeeTimeoutError) { setUncertain(true); qc.invalidateQueries({ queryKey: employeeKeys.all }); } }
    } finally { if (ctl.current === c) setBusy(false); }
  }

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-add-employee">
        <DialogHeader>
          <DialogTitle>Add staffed employee</DialogTitle>
          <DialogDescription>Record a person already deployed to a client. Nothing is inferred from the hiring pipeline; every field below is what you confirm.</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs text-muted-foreground space-y-1"><span>Full name *</span>
            <input data-testid="input-add-name" className={cls} value={name} onChange={(e) => setName(e.target.value)} disabled={!!dupes} /></label>
          <label className="block text-xs text-muted-foreground space-y-1"><span>Email</span>
            <input data-testid="input-add-email" type="email" className={cls} value={email} onChange={(e) => setEmail(e.target.value)} disabled={!!dupes} /></label>
        </div>
        <AssignmentFields prefix="add" value={form} onChange={setForm} />
        {error && <p role="alert" data-testid="text-add-error" className="text-sm text-destructive">{error}</p>}
        {uncertain && <p data-testid="text-add-uncertain" className="text-xs text-amber-500">This write may have been saved. The list was refreshed; check it before submitting again.</p>}
        {existing !== null && (
          <Button variant="outline" data-testid="button-open-existing" onClick={() => { const id = existing; close(); onOpenExisting(id); }}>Open existing record</Button>
        )}
        {dupes && (
          <div data-testid="duplicate-choices" className="rounded-md border border-amber-500/40 p-3 space-y-2">
            <p className="text-sm font-medium">Someone may already be on file. Choose explicitly; nothing is merged automatically.</p>
            {dupes.map((c) => (
              <div key={c.id} className="flex items-center justify-between gap-2 text-sm">
                <span>{c.fullName}{c.email ? ` (${c.email})` : " (no email)"}</span>
                <Button size="sm" variant="outline" disabled={busy} data-testid={`button-use-contact-${c.id}`} onClick={() => submit(c.id)}>Use this person</Button>
              </div>
            ))}
            <Button size="sm" variant="ghost" data-testid="button-dupes-back" onClick={() => { setDupes(null); setError(null); pending.current = null; }}>Back to edit</Button>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close} data-testid="button-add-cancel">Cancel</Button>
          {!dupes && <Button disabled={busy} onClick={() => submit()} data-testid="button-add-save">{busy && <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />}Save employee</Button>}
        </div>
      </DialogContent>
    </Dialog>
  );
}
