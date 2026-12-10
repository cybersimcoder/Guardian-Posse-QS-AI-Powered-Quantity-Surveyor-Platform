import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useUpdateCrmContact, getGetCrmContactQueryKey, getListCrmContactsQueryKey, getGetCrmStrategyImportReviewQueryKey,
  type CrmContact, type CrmLeadStrategy, type CrmLeadStrategyPriority, type CrmLeadStrategyRelationshipType,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Crosshair, Loader2, Pencil, Trash2 } from "lucide-react";

export const PRIORITIES: CrmLeadStrategyPriority[] = ["A", "B", "C", "unrated"];
export const RELATIONSHIPS: CrmLeadStrategyRelationshipType[] = ["unclassified", "buyer", "channel_partner", "technical_champion", "adviser", "guidance_contact", "other"];
export const relLabel = (r: string) => r.replaceAll("_", " ");

/** Priority used for display/filter: missing strategy counts as unrated. */
export function priorityOf(c: Pick<CrmContact, "leadStrategy">): CrmLeadStrategyPriority {
  return c.leadStrategy?.priority ?? "unrated";
}

const TONE: Record<CrmLeadStrategyPriority, string> = {
  A: "border-primary/60 bg-primary/15 text-primary",
  B: "border-amber-500/50 bg-amber-500/10 text-amber-400",
  C: "border-sky-500/40 bg-sky-500/10 text-sky-400",
  unrated: "border-border bg-muted/40 text-muted-foreground",
};

export function PriorityBadge({ priority, testId }: { priority: CrmLeadStrategyPriority; testId?: string }) {
  return (
    <span data-testid={testId} className={`inline-flex items-center justify-center min-w-7 px-1.5 py-0.5 border text-[10px] font-mono font-bold uppercase tracking-wider ${TONE[priority]}`}>
      {priority === "unrated" ? "Unrated" : `Tier ${priority}`}
    </span>
  );
}

const EMPTY: CrmLeadStrategy = {
  priority: "unrated", priorityRationale: "", relationshipType: "unclassified", engagementStrategy: "",
  followUpPlan: "", companyCoordinationNotes: "", verificationFlags: [], source: "manual",
};

const inp = "w-full bg-background border border-border/60 px-2.5 py-1.5 text-sm focus:outline-none focus:border-primary rounded-none";

const FIELDS: (keyof CrmLeadStrategy)[] = ["priority", "priorityRationale", "relationshipType", "engagementStrategy", "followUpPlan", "companyCoordinationNotes", "verificationFlags", "source"];
/** Names of strategy fields that differ (all eight compared; flags order-sensitive). */
export function strategyDiff(a: CrmLeadStrategy, b: CrmLeadStrategy): string[] {
  return FIELDS.filter(k => JSON.stringify(a[k]) !== JSON.stringify(b[k]));
}

export function StrategyFields({ s }: { s: CrmLeadStrategy }) {
  const rows: [string, string][] = [
    ["Rationale", s.priorityRationale], ["Engagement", s.engagementStrategy],
    ["Follow-up plan (draft, not scheduled)", s.followUpPlan], ["Company coordination", s.companyCoordinationNotes],
  ];
  return (
    <dl className="space-y-2 text-sm">
      <div className="flex flex-wrap gap-2 items-center">
        <PriorityBadge priority={s.priority} />
        <span className="text-[10px] font-mono uppercase border border-border/60 px-1.5 py-0.5 text-muted-foreground">{relLabel(s.relationshipType)}</span>
        <span className="text-[10px] font-mono text-muted-foreground/70">source: {s.source || "unspecified"}</span>
      </div>
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">{k}</dt>
          <dd className="whitespace-pre-wrap">{v || <span className="text-muted-foreground/60">None recorded</span>}</dd>
        </div>
      ))}
      {s.verificationFlags.length > 0 && (
        <div>
          <dt className="text-[10px] font-mono uppercase tracking-wider text-muted-foreground">Verify before use</dt>
          <dd className="flex flex-wrap gap-1 mt-1">
            {s.verificationFlags.map(f => <span key={f} className="text-[10px] font-mono border border-amber-500/40 text-amber-400 px-1.5 py-0.5">{f}</span>)}
          </dd>
        </div>
      )}
    </dl>
  );
}

export function LeadStrategyPanel({ contact }: { contact: CrmContact }) {
  const qc = useQueryClient();
  const update = useUpdateCrmContact();
  const current = contact.leadStrategy ?? null;
  // Editor state is owned by a specific contact id; a different contact never inherits it.
  const [editingFor, setEditingFor] = useState<number | null>(null);
  const editing = editingFor === contact.id;
  const setEditing = (on: boolean) => setEditingFor(on ? contact.id : null);
  const [confirmFor, setConfirmFor] = useState<number | null>(null);
  const confirmClear = confirmFor === contact.id;
  const setConfirmClear = (on: boolean) => setConfirmFor(on ? contact.id : null);
  const [form, setForm] = useState<CrmLeadStrategy>(EMPTY);
  const [flags, setFlags] = useState("");
  const [err, setErr] = useState("");

  function open() {
    const base = current ?? EMPTY;
    setForm({ ...base }); setFlags(base.verificationFlags.join("\n")); setErr(""); setEditing(true);
  }
  function set<K extends keyof CrmLeadStrategy>(k: K, v: CrmLeadStrategy[K]) { setForm(f => ({ ...f, [k]: v })); }

  function send(leadStrategy: CrmLeadStrategy | null) {
    setErr("");
    update.mutate({ id: contact.id, data: { leadStrategy } }, {
      onSuccess: (saved) => {
        if (saved.id !== contact.id) return;
        qc.setQueryData(getGetCrmContactQueryKey(contact.id), saved);
        void qc.invalidateQueries({ queryKey: getGetCrmContactQueryKey(contact.id) });
        void qc.invalidateQueries({ queryKey: getListCrmContactsQueryKey() });
        void qc.invalidateQueries({ queryKey: getGetCrmStrategyImportReviewQueryKey() });
        setEditing(false); setConfirmClear(false);
      },
      onError: () => setErr(leadStrategy ? "Strategy was not saved. Your edits are kept; retry." : "Strategy was not cleared. Retry."),
    });
  }

  function save(e: React.FormEvent) {
    e.preventDefault();
    send({
      ...form,
      priorityRationale: form.priorityRationale.trim(), engagementStrategy: form.engagementStrategy.trim(),
      followUpPlan: form.followUpPlan.trim(), companyCoordinationNotes: form.companyCoordinationNotes.trim(),
      source: form.source.trim() || "manual",
      verificationFlags: flags.split("\n").map(f => f.trim()).filter(Boolean),
    });
  }

  return (
    <Card className="bg-card/30 border-border/50 rounded-none" data-testid="panel-lead-strategy">
      <CardHeader className="py-3 px-4 flex flex-row items-center justify-between border-b border-border/50">
        <CardTitle className="text-xs font-mono text-muted-foreground uppercase tracking-wider flex items-center gap-2">
          <Crosshair className="w-3 h-3 text-primary" /> Contact Strategy
        </CardTitle>
        {!editing && (
          <div className="flex gap-1">
            <Button size="sm" variant="outline" className="h-6 text-xs font-mono rounded-none gap-1" onClick={open} data-testid="button-edit-strategy">
              <Pencil className="w-3 h-3" /> {current ? "EDIT" : "ADD"}
            </Button>
            {current && (
              <Button size="sm" variant="outline" className="h-6 text-xs font-mono rounded-none gap-1" onClick={() => setConfirmClear(true)} data-testid="button-clear-strategy">
                <Trash2 className="w-3 h-3" /> CLEAR
              </Button>
            )}
          </div>
        )}
      </CardHeader>
      <CardContent className="px-4 py-3 space-y-3">
        {err && <p role="alert" className="text-xs text-red-400 font-mono" data-testid="error-strategy">{err}</p>}
        {confirmClear && !editing && (
          <div className="border border-red-700/40 bg-red-900/10 p-3 text-xs space-y-2" data-testid="confirm-clear-strategy">
            <p>Remove the saved strategy? Stage, notes and assignment stay unchanged.</p>
            <div className="flex gap-2">
              <Button size="sm" variant="destructive" className="rounded-none h-7 font-mono" disabled={update.isPending} onClick={() => send(null)} data-testid="button-confirm-clear-strategy">
                {update.isPending && <Loader2 className="w-3 h-3 animate-spin" />} Clear strategy
              </Button>
              <Button size="sm" variant="outline" className="rounded-none h-7 font-mono" onClick={() => setConfirmClear(false)}>Keep</Button>
            </div>
          </div>
        )}
        {editing ? (
          <form onSubmit={save} className="space-y-3" data-testid="form-strategy">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1 text-[10px] font-mono uppercase text-muted-foreground">Priority
                <select className={inp} value={form.priority} onChange={e => set("priority", e.target.value as CrmLeadStrategyPriority)} data-testid="select-strategy-priority">
                  {PRIORITIES.map(p => <option key={p} value={p}>{p === "unrated" ? "Unrated" : p}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-[10px] font-mono uppercase text-muted-foreground">Relationship
                <select className={inp} value={form.relationshipType} onChange={e => set("relationshipType", e.target.value as CrmLeadStrategyRelationshipType)} data-testid="select-strategy-relationship">
                  {RELATIONSHIPS.map(r => <option key={r} value={r}>{relLabel(r)}</option>)}
                </select>
              </label>
            </div>
            {([
              ["priorityRationale", "Priority rationale"], ["engagementStrategy", "Engagement strategy"],
              ["followUpPlan", "Follow-up plan (no task is created)"], ["companyCoordinationNotes", "Company coordination notes"],
            ] as const).map(([k, l]) => (
              <label key={k} className="block space-y-1 text-[10px] font-mono uppercase text-muted-foreground">{l}
                <textarea className={inp + " h-16 resize-y normal-case"} value={form[k]} onChange={e => set(k, e.target.value)} data-testid={`input-strategy-${k}`} />
              </label>
            ))}
            <label className="block space-y-1 text-[10px] font-mono uppercase text-muted-foreground">Verification flags (one per line)
              <textarea className={inp + " h-14 resize-y normal-case"} value={flags} onChange={e => setFlags(e.target.value)} data-testid="input-strategy-flags" />
            </label>
            <label className="block space-y-1 text-[10px] font-mono uppercase text-muted-foreground">Source
              <input className={inp + " normal-case"} value={form.source} onChange={e => set("source", e.target.value)} data-testid="input-strategy-source" />
            </label>
            <div className="flex gap-2">
              <Button type="submit" className="rounded-none font-mono h-8 gap-1" disabled={update.isPending} data-testid="button-save-strategy">
                {update.isPending && <Loader2 className="w-3 h-3 animate-spin" />} SAVE STRATEGY
              </Button>
              <Button type="button" variant="outline" className="rounded-none font-mono h-8" onClick={() => setEditing(false)} data-testid="button-cancel-strategy">CANCEL</Button>
            </div>
          </form>
        ) : current ? (
          <div data-testid="text-strategy-saved"><StrategyFields s={current} /></div>
        ) : (
          <p className="text-xs font-mono text-muted-foreground" data-testid="text-strategy-empty">
            No strategy recorded. This contact is treated as Unrated.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
