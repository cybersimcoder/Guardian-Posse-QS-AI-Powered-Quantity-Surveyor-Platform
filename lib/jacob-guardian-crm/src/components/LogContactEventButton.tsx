import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateCrmActivity, getListCrmActivitiesQueryKey, type CrmActivityInput } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

const types = [
  ["note", "Note"], ["call", "Call"], ["email", "Email"], ["meeting", "Meeting"],
  ["demo", "Demo"], ["proposal", "Proposal"], ["follow_up", "Follow-up"],
] as const;

export default function LogContactEventButton({ contactId, contactName, onSaved }: {
  contactId: number; contactName: string; onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return <>
    <div className="flex flex-wrap items-center gap-2">
      {saved && <span role="status" className="text-xs text-emerald-400">Event saved.</span>}
      <Button variant="outline" size="sm" className="text-xs font-mono rounded-none"
        onClick={() => { setSaved(false); setOpen(true); }}>LOG EVENT</Button>
    </div>
    {open && <LogDialog contactId={contactId} contactName={contactName} onClose={() => setOpen(false)}
      onSaved={() => { setSaved(true); onSaved(); }} />}
  </>;
}

function LogDialog({ contactId, contactName, onClose, onSaved }: {
  contactId: number; contactName: string; onClose: () => void; onSaved: () => void;
}) {
  const queryClient = useQueryClient();
  const create = useCreateCrmActivity();
  const [form, setForm] = useState({ type: "note", subject: "", body: "", outcome: "" });
  const [error, setError] = useState("");
  const set = (key: keyof typeof form, value: string) => setForm(previous => ({ ...previous, [key]: value }));
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (create.isPending) return;
    if (!form.subject.trim()) { setError("Enter an event subject."); return; }
    setError("");
    try {
      await create.mutateAsync({ data: { contactId, type: form.type as CrmActivityInput["type"],
        subject: form.subject.trim(), body: form.body, outcome: form.outcome.trim() } });
      onSaved();
      void queryClient.invalidateQueries({ queryKey: getListCrmActivitiesQueryKey() });
      onClose();
    } catch {
      setError("Could not confirm the save. Your draft is retained. Check the event history before retrying to avoid logging the same event twice.");
    }
  }
  const inputClass = "w-full border border-border bg-background px-3 py-2 text-sm";
  return (
    <Dialog open onOpenChange={value => { if (!value && !create.isPending) onClose(); }}>
      <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Log contact event</DialogTitle>
          <DialogDescription>Save an event for {contactName}. It is timestamped when saved and retained in this contact’s history. Logging does not send messages or schedule a meeting.</DialogDescription>
        </DialogHeader>
        <form onSubmit={save} className="space-y-4" aria-label="Log contact event">
          <fieldset disabled={create.isPending} className="space-y-3">
            <div className="space-y-1">
              <label htmlFor="event-type" className="text-sm">Event type</label>
              <select id="event-type" className={inputClass} value={form.type} onChange={e => set("type", e.target.value)}>
                {types.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <label htmlFor="event-subject" className="text-sm">Subject</label>
              <input id="event-subject" className={inputClass} required maxLength={300} value={form.subject} onChange={e => set("subject", e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="event-details" className="text-sm">Details</label>
              <textarea id="event-details" className={inputClass} rows={5} maxLength={20000} value={form.body} onChange={e => set("body", e.target.value)} />
            </div>
            <div className="space-y-1">
              <label htmlFor="event-outcome" className="text-sm">Outcome / next steps</label>
              <textarea id="event-outcome" className={inputClass} rows={2} maxLength={2000} value={form.outcome} onChange={e => set("outcome", e.target.value)} />
            </div>
          </fieldset>
          {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" disabled={create.isPending} onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={create.isPending}>{create.isPending ? "Saving…" : "Save event"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
