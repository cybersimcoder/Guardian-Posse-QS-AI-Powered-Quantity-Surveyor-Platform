import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpdateCrmContact, getGetCrmContactQueryKey,
  type CrmContact, type CrmContactUpdate,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import ContactAssigneeSelect from "@/components/ContactAssigneeSelect";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const stages = ["prospect", "qualified", "proposal", "negotiation", "closed_won", "closed_lost"];
const postures = ["none", "l1", "l2", "l3"];
function initialForm(contact: CrmContact) {
  return {
    firstName: contact.firstName, lastName: contact.lastName,
    email: contact.email ?? "", phone: contact.phone ?? "",
    company: contact.company ?? "", title: contact.title ?? "",
    assignedTo: contact.assignedTo ?? "",
    stage: contact.stage ?? "prospect", cmmcPosture: contact.cmmcPosture ?? "none",
    tags: (contact.tags ?? []).join("\n"), notes: contact.notes ?? "",
  };
}

function EditDialog({ contact, onClose, onSaved }: {
  contact: CrmContact; onClose: () => void; onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const update = useUpdateCrmContact();
  const [initial] = useState(() => initialForm(contact));
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const field = (key: keyof typeof form, value: string) => setForm(previous => ({ ...previous, [key]: value }));
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (update.isPending) return;
    setError("");
    if (!form.firstName.trim()) { setError("First name is required."); return; }
    const changes: Record<string, unknown> = {};
    for (const key of Object.keys(form) as Array<keyof typeof form>) {
      if (form[key] !== initial[key]) {
        changes[key] = key === "assignedTo" ? form.assignedTo || null : key === "tags"
          ? [...new Set(form.tags.split("\n").map(tag => tag.trim()).filter(Boolean))]
          : key === "notes" ? form[key] : form[key].trim();
      }
    }
    if (!Object.keys(changes).length) { onClose(); return; }
    try {
      const saved = await update.mutateAsync({ id: contact.id, data: changes as CrmContactUpdate });
      queryClient.setQueryData(getGetCrmContactQueryKey(contact.id), saved);
      // Names and company are also projected by deal/work-order/dashboard views.
      void queryClient.invalidateQueries({
        predicate: query => typeof query.queryKey[0] === "string" && query.queryKey[0].startsWith("/api/crm/"),
      });
      onSaved();
      onClose();
    } catch {
      setError("Unable to save contact. Your changes are still here; check the fields and retry.");
    }
  }
  const inputClass = "w-full rounded-none border border-border bg-background px-3 py-2 text-sm";
  return (
    <Dialog open onOpenChange={open => { if (!open && !update.isPending) onClose(); }}>
      <DialogContent className="max-w-xl max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit contact</DialogTitle>
          <DialogDescription>Update contact details. Existing history and relationships are retained. Blank optional fields clear their saved values.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4" aria-label="Edit contact">
          <fieldset disabled={update.isPending} className="space-y-4">
            <ContactAssigneeSelect id="edit-assigned-to" value={form.assignedTo} onChange={value => field("assignedTo", value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {([
                ["firstName", "First name", "text", 200], ["lastName", "Last name", "text", 200],
                ["email", "Email", "email", 320], ["phone", "Phone", "tel", 200],
                ["company", "Company", "text", 1000], ["title", "Job title", "text", 1000],
              ] as const).map(([key, label, type, maxLength]) => (
                <div key={key} className="space-y-1">
                  <label htmlFor={`edit-${key}`} className="text-sm">{label}</label>
                  <input id={`edit-${key}`} className={inputClass} type={type} maxLength={maxLength}
                    required={key === "firstName"} value={form[key]} onChange={e => field(key, e.target.value)} />
                </div>
              ))}
              <div className="space-y-1">
                <label htmlFor="edit-stage" className="text-sm">Stage</label>
                <select id="edit-stage" className={inputClass} value={form.stage} onChange={e => field("stage", e.target.value)}>
                  {stages.map(stage => <option key={stage} value={stage}>{stage.replaceAll("_", " ")}</option>)}
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="edit-cmmc" className="text-sm">CMMC posture</label>
                <select id="edit-cmmc" className={inputClass} value={form.cmmcPosture} onChange={e => field("cmmcPosture", e.target.value)}>
                  {postures.map(posture => <option key={posture} value={posture}>{posture.toUpperCase()}</option>)}
                </select>
              </div>
            </div>
            <div className="space-y-1">
              <label htmlFor="edit-tags" className="text-sm">Tags (one per line)</label>
              <textarea id="edit-tags" className={inputClass} rows={3} value={form.tags} onChange={e => field("tags", e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="edit-notes" className="text-sm">Notes</label>
              <textarea id="edit-notes" className={inputClass} rows={5} maxLength={100000} value={form.notes} onChange={e => field("notes", e.target.value)} />
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" disabled={update.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={update.isPending}>{update.isPending ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function EditContactButton({ contact }: { contact: CrmContact }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return (
    <div className="flex items-center gap-3">
      {saved && <span role="status" className="text-sm text-emerald-400">Contact saved.</span>}
      <Button onClick={() => { setSaved(false); setOpen(true); }}>Edit contact</Button>
      {open && <EditDialog contact={contact} onClose={() => setOpen(false)} onSaved={() => setSaved(true)} />}
    </div>
  );
}
