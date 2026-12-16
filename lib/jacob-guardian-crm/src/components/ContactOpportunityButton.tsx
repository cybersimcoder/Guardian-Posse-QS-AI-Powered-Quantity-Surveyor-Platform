import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useCreateCrmContactOpportunity, useUpdateCrmDeal, type CrmOpportunityInput, type CrmDeal } from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";

export default function ContactOpportunityButton({ contactId, contactName, contactStage, onSaved }: {
  contactId: number; contactName: string; contactStage: string; onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [savedId, setSavedId] = useState<number | null>(null);
  const eligible = ["qualified", "proposal", "negotiation", "closed_won"].includes(contactStage);
  return <div className="space-y-1">
    <div className="flex items-center gap-2">
      <Button size="sm" disabled={!eligible} onClick={() => setOpen(true)}>OPPORTUNITY</Button>
      {savedId && <Link href={`/deals/${savedId}`} className="text-xs text-primary hover:underline">Open opportunity</Link>}
    </div>
    {!eligible && <p className="text-xs text-muted-foreground">Set the contact stage to Qualified before creating an opportunity.</p>}
    {open && <OpportunityDialog contactId={contactId} contactName={contactName} onClose={() => setOpen(false)}
      onSaved={id => { setSavedId(id); onSaved(); }} />}
  </div>;
}

export function EditOpportunityButton({ deal }: { deal: CrmDeal }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  return <div className="flex items-center gap-3">
    {saved && <span role="status" className="text-sm text-emerald-400">Opportunity saved.</span>}
    <Button variant="outline" onClick={() => { setSaved(false); setOpen(true); }}>Edit opportunity</Button>
    {open && <OpportunityDialog existing={deal} contactId={deal.contactId} contactName={deal.contactName ?? "the linked contact"}
      onClose={() => setOpen(false)} onSaved={() => setSaved(true)} />}
  </div>;
}

function OpportunityDialog({ contactId, contactName, onClose, onSaved, existing }: {
  contactId: number; contactName: string; onClose: () => void; onSaved: (id: number) => void; existing?: CrmDeal;
}) {
  const queryClient = useQueryClient();
  const create = useCreateCrmContactOpportunity();
  const update = useUpdateCrmDeal();
  const pending = create.isPending || update.isPending;
  const [form, setForm] = useState({
    title: existing?.title ?? "", value: existing ? String(existing.value) : "", stage: "qualified",
    probability: existing ? String(existing.probability) : "50", closeDate: existing?.closeDate ?? "", description: existing?.description ?? "",
  });
  const [error, setError] = useState("");
  const set = (key: keyof typeof form, value: string) => setForm(previous => ({ ...previous, [key]: value }));
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (pending) return;
    const value = Number(form.value), probability = Number(form.probability);
    if (!form.title.trim() || !form.value.trim() || !form.probability.trim() ||
      !Number.isFinite(value) || value < 0 || !Number.isFinite(probability) || probability < 0 || probability > 100 || !form.closeDate) {
      setError("Enter a title, nonnegative amount, probability from 0–100%, and expected close date."); return;
    }
    setError("");
    try {
      const data = { title: form.title.trim(), value, probability, closeDate: form.closeDate, description: form.description };
      const saved = existing
        ? await update.mutateAsync({ id: existing.id, data })
        : await create.mutateAsync({ id: contactId, data: { ...data, stage: form.stage as CrmOpportunityInput["stage"] } });
      onSaved(saved.id);
      void queryClient.invalidateQueries({
        predicate: query => typeof query.queryKey[0] === "string" && query.queryKey[0].startsWith("/api/crm/"),
      });
      onClose();
    } catch {
      setError(`Could not confirm the save. Your draft is retained. Check existing opportunities before retrying. ${existing ? "Existing deal permissions apply." : "The contact must still be qualified."}`);
    }
  }
  const inputClass = "w-full border border-border bg-background px-3 py-2 text-sm";
  return <Dialog open onOpenChange={value => { if (!value && !pending) onClose(); }}>
    <DialogContent className="max-w-lg max-h-[90dvh] overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{existing ? "Edit opportunity" : "New opportunity"}</DialogTitle>
        <DialogDescription>Sales opportunity for {contactName}. Track its amount, probability and expected close date. Stage changes and closing use the existing pipeline controls.</DialogDescription>
      </DialogHeader>
      <form onSubmit={save} className="space-y-4" aria-label={existing ? "Edit opportunity" : "New opportunity"}>
        <fieldset disabled={pending} className="space-y-3">
          {([
            ["title", "Opportunity name", "text"], ["value", "Amount (USD)", "number"],
            ["probability", "Probability (%)", "number"], ["closeDate", "Expected close date", "date"],
          ] as const).map(([key, label, type]) => <div key={key} className="space-y-1">
            <label htmlFor={`opportunity-${key}`} className="text-sm">{label}</label>
            <input id={`opportunity-${key}`} className={inputClass} type={type} required value={form[key]}
              min={type === "number" ? 0 : undefined} max={key === "probability" ? 100 : key === "value" ? 1e12 : undefined}
              step={type === "number" ? "0.01" : undefined} maxLength={key === "title" ? 300 : undefined}
              onChange={e => set(key, e.target.value)} />
          </div>)}
          {!existing && <div className="space-y-1">
            <label htmlFor="opportunity-stage" className="text-sm">Opportunity stage</label>
            <select id="opportunity-stage" className={inputClass} value={form.stage} onChange={e => set("stage", e.target.value)}>
              <option value="qualified">Qualification</option><option value="proposal">Proposal</option><option value="negotiation">Negotiation</option>
            </select>
          </div>}
          <div className="space-y-1">
            <label htmlFor="opportunity-description" className="text-sm">Opportunity details</label>
            <textarea id="opportunity-description" className={inputClass} rows={4} maxLength={20000}
              value={form.description} onChange={e => set("description", e.target.value)} />
          </div>
        </fieldset>
        {error && <p role="alert" className="text-sm text-red-400">{error}</p>}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" disabled={pending} onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save opportunity"}</Button>
        </div>
      </form>
    </DialogContent>
  </Dialog>;
}
