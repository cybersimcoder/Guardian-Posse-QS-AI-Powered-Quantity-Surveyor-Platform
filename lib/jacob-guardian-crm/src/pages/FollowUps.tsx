import { useMemo, useState } from "react";
import { Link, useSearchParams } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListCrmFollowUps, getListCrmFollowUpsQueryKey, useCreateCrmFollowUp, useUpdateCrmFollowUp,
  useListCrmContacts, getListCrmContactsQueryKey,
  type CrmContact, type CrmFollowUp, type CrmFollowUpChange, type CrmFollowUpCreation, type CrmFollowUpEffectiveStatus, type CrmFollowUpPreview,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { FollowUpPlanForm } from "@/components/FollowUpPlanForm";
import { errMessage, errStatus, formatInZone, fromLocalInput, invalidateCrmContactData, isUncertain, newIdempotencyKey } from "@/lib/crm-review-helpers";
import { BellRing, Plus, RotateCcw } from "lucide-react";

const STATUS: Record<CrmFollowUpEffectiveStatus, { label: string; cls: string }> = {
  due: { label: "Due", cls: "border-primary/60 text-primary bg-primary/10" },
  scheduled: { label: "Scheduled", cls: "border-sky-500/40 text-sky-400 bg-sky-500/10" },
  held_company: { label: "Held: company lead", cls: "border-amber-500/50 text-amber-400 bg-amber-500/10" },
  blocked_source_changed: { label: "Blocked: source changed", cls: "border-red-500/50 text-red-400 bg-red-500/10" },
  completed: { label: "Completed", cls: "border-emerald-600/40 text-emerald-400" },
  cancelled: { label: "Cancelled", cls: "border-border text-muted-foreground" },
};
const ORDER: CrmFollowUpEffectiveStatus[] = ["blocked_source_changed", "due", "held_company", "scheduled"];
const inp = "w-full bg-background border border-border/60 px-2 py-1.5 text-sm focus:outline-none focus:border-primary rounded-none";

function failure(e: unknown): string {
  const s = errStatus(e);
  if (s === 409) return `This reminder or its source changed elsewhere${errMessage(e) ? `: ${errMessage(e)}` : ""}. The queue has been reloaded; review and try again.`;
  if (s === 401) return "Session expired. Sign in again.";
  return errMessage(e) || (isUncertain(e) ? "The server did not confirm the change. Reload to check before retrying." : `Rejected (HTTP ${s}).`);
}

function ReminderCard({ f, contacts }: { f: CrmFollowUp; contacts: CrmContact[] }) {
  const qc = useQueryClient();
  const update = useUpdateCrmFollowUp();
  const [panel, setPanelRaw] = useState<"" | "cancel" | "reanchor" | "release">("");
  // Version captured when a panel opens; a queue poll never silently updates it.
  const [panelVersion, setPanelVersion] = useState(f.version);
  const setPanel = (p: "" | "cancel" | "reanchor" | "release") => { setPanelRaw(p); setPanelVersion(f.version); setErr(""); };
  const stale = panel !== "" && panelVersion !== f.version;
  const [err, setErr] = useState("");
  const [replyAt, setReplyAt] = useState("");
  const [replyNote, setReplyNote] = useState("");
  const [replyConfirmed, setReplyConfirmed] = useState(false);
  const st = f.effectiveStatus;
  const terminal = st === "completed" || st === "cancelled";
  const contact = contacts.find(c => c.id === f.contactId);
  const lead = f.plan.companyHold ? contacts.find(c => c.id === f.plan.companyHold?.leadContactId) : undefined;

  function send(data: CrmFollowUpChange) {
    setErr("");
    update.mutate({ id: f.id, data }, {
      onSuccess: () => { setPanel(""); void invalidateCrmContactData(qc); },
      onError: e => { setErr(failure(e)); if (errStatus(e) === 409) void invalidateCrmContactData(qc); },
    });
  }

  const replyIso = fromLocalInput(replyAt);
  const replyOk = Boolean(replyIso && new Date(replyIso).getTime() <= Date.now() && replyNote.trim() && replyConfirmed);

  return (
    <li className={`border border-border/50 bg-card/30 p-3 space-y-2 ${terminal ? "opacity-70" : ""}`} data-testid={`card-followup-${f.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className={`text-[10px] font-mono uppercase border px-1.5 py-0.5 ${STATUS[st].cls}`} data-testid={`status-followup-${f.id}`}>{STATUS[st].label}</span>
        <span className="font-medium">{f.plan.title}</span>
        <Link href={`/contacts/${f.contactId}`} className="text-xs text-primary hover:underline" data-testid={`link-followup-contact-${f.id}`}>
          {contact ? `${contact.firstName} ${contact.lastName}` : `Contact #${f.contactId}`}
        </Link>
      </div>
      <div className="text-xs text-muted-foreground grid gap-0.5 sm:grid-cols-2">
        <span>Due {formatInZone(f.dueAt, f.plan.timezone)}</span>
        <span>Anchor: {f.plan.anchorType.replace("_", " ")}{f.plan.anchorId ? ` #${f.plan.anchorId}` : ""} at {new Date(f.plan.anchorAt).toLocaleString()}</span>
        <span>{f.plan.delayBusinessDays} business days (Mon–Fri) at {f.plan.localTime} {f.plan.timezone}</span>
        {f.holdUntil && <span>Company hold until {formatInZone(f.holdUntil, f.plan.timezone)}{lead ? ` (lead: ${lead.firstName} ${lead.lastName})` : ""}</span>}
        {f.replyAt && <span>Reply attested {new Date(f.replyAt).toLocaleString()}: {f.replyNote}</span>}
      </div>
      {f.plan.notes && <p className="text-xs whitespace-pre-wrap border-l-2 border-border pl-2">{f.plan.notes}</p>}
      {st === "blocked_source_changed" && <p className="text-xs text-red-400" data-testid={`text-blocked-${f.id}`}>The anchoring record was changed or deleted. Re-anchor to an actual occurrence or cancel.</p>}
      {err && <p role="alert" className="text-xs text-red-400" data-testid={`error-followup-${f.id}`}>{err}</p>}

      {!terminal && (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" className="rounded-none h-7 font-mono" disabled={update.isPending || (st !== "due" && st !== "scheduled")}
            title={st === "held_company" || st === "blocked_source_changed" ? "Resolve the hold or block first" : undefined}
            onClick={() => send({ action: "complete", expectedVersion: f.version })} data-testid={`button-complete-${f.id}`}>Mark done</Button>
          {st === "held_company" && <Button size="sm" variant="outline" className="rounded-none h-7 font-mono" onClick={() => setPanel(panel === "release" ? "" : "release")} data-testid={`button-open-release-${f.id}`}>Company replied</Button>}
          <Button size="sm" variant="outline" className="rounded-none h-7 font-mono" onClick={() => setPanel(panel === "reanchor" ? "" : "reanchor")} data-testid={`button-open-reanchor-${f.id}`}>Re-anchor</Button>
          <Button size="sm" variant="outline" className="rounded-none h-7 font-mono" onClick={() => setPanel(panel === "cancel" ? "" : "cancel")} data-testid={`button-open-cancel-${f.id}`}>Cancel</Button>
        </div>
      )}
      {!terminal && <p className="text-[10px] text-muted-foreground">Marking done only closes this in-app reminder. It does not record outreach, a meeting or deal evidence.</p>}

      {stale && (
        <div role="alert" className="border border-amber-500/50 bg-amber-500/10 p-2 text-xs space-y-1" data-testid={`warn-stale-${f.id}`}>
          <p>This reminder changed since you opened this panel. Submitting will use the version you reviewed and the server will reject it. Review the latest details first.</p>
          <Button size="sm" variant="outline" className="rounded-none h-7" onClick={() => setPanel(panel)} data-testid={`button-review-latest-${f.id}`}>Review latest</Button>
        </div>
      )}
      {panel === "cancel" && (
        <div className="border border-red-700/40 bg-red-900/10 p-2 text-xs space-y-2" data-testid={`confirm-cancel-${f.id}`}>
          <p>Cancel this reminder? It stays in history and cannot be reopened.</p>
          <Button size="sm" variant="destructive" className="rounded-none h-7" disabled={update.isPending} onClick={() => send({ action: "cancel", expectedVersion: panelVersion })} data-testid={`button-confirm-cancel-${f.id}`}>Cancel reminder</Button>
        </div>
      )}
      {panel === "release" && (
        <div className="border border-amber-500/40 p-2 text-xs space-y-2" data-testid={`form-release-${f.id}`}>
          <label className="block space-y-1">When the company replied (browser time)
            <input type="datetime-local" className={inp} value={replyAt} onChange={e => setReplyAt(e.target.value)} data-testid={`input-reply-at-${f.id}`} />
          </label>
          <label className="block space-y-1">What the reply said
            <textarea className={inp + " h-14"} value={replyNote} onChange={e => setReplyNote(e.target.value)} data-testid={`input-reply-note-${f.id}`} />
          </label>
          <label className="flex items-start gap-2"><input type="checkbox" checked={replyConfirmed} onChange={e => setReplyConfirmed(e.target.checked)} data-testid={`checkbox-reply-confirmed-${f.id}`} /> I attest this reply was actually received.</label>
          <Button size="sm" className="rounded-none h-7" disabled={!replyOk || update.isPending}
            onClick={() => send({ action: "release_hold", expectedVersion: panelVersion, replyAt: replyIso as string, replyNote: replyNote.trim(), replyConfirmed: true })} data-testid={`button-release-${f.id}`}>Release hold</Button>
        </div>
      )}
      {panel === "reanchor" && (
        <div className="border border-border/60 p-3">
          <FollowUpPlanForm key={panelVersion} contacts={contacts} lockedContactId={f.contactId} initial={f.plan} submitLabel="SAVE NEW ANCHOR" pending={update.isPending}
            testPrefix={`reanchor-${f.id}`} onCancel={() => setPanel("")}
            onSubmit={(p: CrmFollowUpPreview) => send({ action: "reanchor", expectedVersion: panelVersion, plan: p.plan, previewVersion: p.previewVersion })} />
        </div>
      )}
    </li>
  );
}

function CreatePanel({ contacts, initialContactId, onDone }: { contacts: CrmContact[]; initialContactId?: number; onDone: () => void }) {
  const qc = useQueryClient();
  const create = useCreateCrmFollowUp();
  const [attempt, setAttempt] = useState<CrmFollowUpCreation | null>(null);
  const [err, setErr] = useState<{ msg: string; uncertain: boolean } | null>(null);

  function submit(body: CrmFollowUpCreation) {
    setAttempt(body); setErr(null);
    create.mutate({ data: body }, {
      onSuccess: () => { setAttempt(null); void invalidateCrmContactData(qc); onDone(); },
      onError: e => {
        const uncertain = isUncertain(e);
        if (!uncertain) setAttempt(null);
        setErr({ msg: uncertain ? "The server did not confirm the reminder. Retrying sends the identical request, so it cannot be created twice." : failure(e), uncertain });
      },
    });
  }

  return (
    <section className="border border-primary/30 bg-card/40 p-4 space-y-3" data-testid="panel-create-followup">
      <h2 className="text-xs font-mono uppercase tracking-wider text-primary">New reminder from an actual occurrence</h2>
      <FollowUpPlanForm contacts={contacts} initialContactId={initialContactId} submitLabel="SAVE REMINDER" pending={create.isPending} testPrefix="create"
        onChange={() => { setAttempt(null); setErr(null); }} onCancel={onDone}
        onSubmit={p => submit(attempt ?? { ...p.plan, idempotencyKey: newIdempotencyKey(), previewVersion: p.previewVersion })} />
      {err && (
        <div role="alert" className="text-xs text-red-400 space-y-1" data-testid="error-create-followup">
          <p>{err.msg}</p>
          {err.uncertain && attempt && <Button size="sm" variant="outline" className="rounded-none h-7 gap-1" onClick={() => submit(attempt)} data-testid="button-retry-create"><RotateCcw className="w-3 h-3" /> Retry identical request</Button>}
        </div>
      )}
    </section>
  );
}

export default function FollowUps() {
  const [params, setParams] = useSearchParams();
  const raw = Number(params.get("contactId"));
  const contactId = Number.isSafeInteger(raw) && raw > 0 ? raw : undefined;
  const qParams = contactId ? { contactId } : undefined;
  const { data, isLoading, isError, error, refetch, isFetching } = useListCrmFollowUps(qParams, {
    query: { queryKey: getListCrmFollowUpsQueryKey(qParams), refetchOnWindowFocus: true, refetchOnMount: "always", staleTime: 30000, refetchInterval: 60000 },
  });
  const contactsQ = useListCrmContacts({}, { query: { queryKey: getListCrmContactsQueryKey({}) } });
  const contacts = contactsQ.data ?? [];
  const [creating, setCreating] = useState(false);

  const { active, history } = useMemo(() => {
    const all = data ?? [];
    const act = all.filter(f => ORDER.includes(f.effectiveStatus)).sort((a, b) => ORDER.indexOf(a.effectiveStatus) - ORDER.indexOf(b.effectiveStatus) || a.dueAt.localeCompare(b.dueAt));
    return { active: act, history: all.filter(f => !ORDER.includes(f.effectiveStatus)) };
  }, [data]);
  const filtered = contacts.find(c => c.id === contactId);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2"><BellRing className="w-5 h-5 text-primary" /> Follow-ups</h1>
          <p className="text-sm text-muted-foreground font-mono">IN-APP REMINDERS ANCHORED TO CONFIRMED OUTREACH · NOTHING IS SENT</p>
        </div>
        <Button className="rounded-none font-mono gap-1" onClick={() => setCreating(true)} disabled={creating} data-testid="button-new-followup"><Plus className="w-4 h-4" /> NEW REMINDER</Button>
      </div>
      <p className="text-xs text-muted-foreground border border-border/50 p-2">Reminders are never created automatically from saved strategy or imports. Only a recorded email/call, a past meeting, or a confirmed start date can anchor one. The queue shows the newest 500.</p>
      {contactId && (
        <div className="flex items-center gap-3 text-sm" data-testid="text-followup-filter">
          Showing reminders for {filtered ? `${filtered.firstName} ${filtered.lastName}` : `contact #${contactId}`}.
          <button className="text-primary underline" onClick={() => setParams(new URLSearchParams(), { replace: true })} data-testid="button-clear-followup-filter">Show all</button>
        </div>
      )}
      {creating && <CreatePanel contacts={contacts} initialContactId={contactId} onDone={() => setCreating(false)} />}

      {isLoading ? (
        <div className="space-y-2" data-testid="status-followups-loading" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-20 border border-border/40 bg-card/30 animate-pulse" />)}</div>
      ) : isError ? (
        <div role="alert" className="border border-red-700/40 bg-red-900/10 p-4 text-sm space-y-2" data-testid="error-followups">
          <p>{errStatus(error) === 401 ? "Your session is not authorized. Sign in again, then retry." : "Unable to load reminders."}</p>
          <Button variant="outline" onClick={() => void refetch()} disabled={isFetching} data-testid="button-retry-followups">Retry</Button>
        </div>
      ) : (
        <>
          <section className="space-y-2">
            <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">Open ({active.length})</h2>
            {active.length === 0 ? (
              <div className="border border-dashed border-border/60 p-6 text-center text-sm text-muted-foreground font-mono" data-testid="text-followups-empty">No open reminders. Create one from an actual email, call, meeting or confirmed start.</div>
            ) : <ul className="space-y-2">{active.map(f => <ReminderCard key={f.id} f={f} contacts={contacts} />)}</ul>}
          </section>
          {history.length > 0 && (
            <section className="space-y-2">
              <h2 className="text-xs font-mono uppercase tracking-wider text-muted-foreground">History ({history.length})</h2>
              <ul className="space-y-2">{history.map(f => <ReminderCard key={f.id} f={f} contacts={contacts} />)}</ul>
            </section>
          )}
        </>
      )}
    </div>
  );
}
