import { useState } from "react";
import {
  useListCrmFollowUpAnchors, getListCrmFollowUpAnchorsQueryKey, usePreviewCrmFollowUp,
  type CrmContact, type CrmFollowUpPlan, type CrmFollowUpPreview, type CrmFollowUpPlanAnchorType,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { errMessage, errStatus, formatInZone, fromLocalInput, toLocalInput, validTimeZone } from "@/lib/crm-review-helpers";
import { CalendarClock, Loader2 } from "lucide-react";

const inp = "w-full bg-background border border-border/60 px-2 py-1.5 text-sm focus:outline-none focus:border-primary rounded-none";
const lbl = "block space-y-1 text-[10px] font-mono uppercase tracking-wider text-muted-foreground";

export const CALENDAR_NOTE = "Business days are Monday to Friday only. No holiday calendar is applied. Times that fall in a DST gap or overlap are rejected.";

type Props = {
  contacts: CrmContact[];
  /** Fixed contact (reanchor keeps the same contact). */
  lockedContactId?: number;
  initialContactId?: number;
  initial?: CrmFollowUpPlan;
  submitLabel: string;
  pending: boolean;
  /** Called with the server-previewed plan; caller owns idempotency. */
  onSubmit: (preview: CrmFollowUpPreview) => void;
  /** Called whenever any input changes (callers drop pending attempts). */
  onChange?: () => void;
  onCancel?: () => void;
  testPrefix: string;
};

export function FollowUpPlanForm({ contacts, lockedContactId, initialContactId, initial, submitLabel, pending, onSubmit, onChange, onCancel, testPrefix: t }: Props) {
  const [contactId, setContactId] = useState(String(lockedContactId ?? initial?.contactId ?? initialContactId ?? ""));
  const [title, setTitle] = useState(initial?.title ?? "Follow up");
  const [notes, setNotes] = useState(initial?.notes ?? "");
  const [anchorType, setAnchorType] = useState<CrmFollowUpPlanAnchorType | "">("");
  const [anchorId, setAnchorId] = useState("");
  const [anchorAt, setAnchorAt] = useState("");
  const [occurred, setOccurred] = useState(false);
  const [delay, setDelay] = useState(String(initial?.delayBusinessDays ?? 3));
  const [tz, setTz] = useState(initial?.timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone ?? "UTC");
  const [localTime, setLocalTime] = useState(initial?.localTime ?? "09:00");
  const [holdOn, setHoldOn] = useState(false);
  const [leadId, setLeadId] = useState("");
  const [leadAt, setLeadAt] = useState("");
  const [holdConfirmed, setHoldConfirmed] = useState(false);
  const [preview, setPreview] = useState<CrmFollowUpPreview | null>(null);
  const [err, setErr] = useState("");
  const previewM = usePreviewCrmFollowUp();

  const cid = Number(contactId);
  const validCid = Number.isSafeInteger(cid) && cid > 0;
  const anchors = useListCrmFollowUpAnchors({ contactId: cid }, {
    query: { queryKey: getListCrmFollowUpAnchorsQueryKey({ contactId: cid }), enabled: validCid && (anchorType === "activity" || anchorType === "meeting"), staleTime: 15000 },
  });
  const contact = contacts.find(c => c.id === cid);
  const guidance = contact?.leadStrategy?.followUpPlan;

  /** Every edit invalidates the preview. */
  function edit<T>(setter: (v: T) => void) {
    return (v: T) => { setter(v); setPreview(null); setErr(""); onChange?.(); };
  }

  const anchorIso = fromLocalInput(anchorAt);
  const leadIso = fromLocalInput(leadAt);
  const now = Date.now();
  const delayN = Number(delay);
  const problems: string[] = [];
  if (!validCid) problems.push("Choose a contact.");
  if (!title.trim()) problems.push("Title is required.");
  if (!anchorType) problems.push("Choose what actually happened.");
  if ((anchorType === "activity" || anchorType === "meeting") && !anchorId) problems.push("Choose the recorded email, call or meeting.");
  if (!anchorIso) problems.push("Enter when it actually occurred.");
  else if (new Date(anchorIso).getTime() > now) problems.push("The anchor must be in the past.");
  if (!occurred) problems.push("Confirm the occurrence time.");
  if (!Number.isInteger(delayN) || delayN < 0 || delayN > 60) problems.push("Delay must be 0 to 60 business days.");
  if (!validTimeZone(tz)) problems.push("Timezone must be a valid IANA name.");
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(localTime)) problems.push("Time must be HH:mm.");
  if (holdOn) {
    if (!leadId) problems.push("Choose the lead contact for the company hold.");
    if (!leadIso) problems.push("Enter the lead contact's actual outreach date.");
    else if (new Date(leadIso).getTime() > now) problems.push("Lead outreach must be in the past.");
    if (!holdConfirmed) problems.push("Confirm the same-company relationship and outreach.");
  }

  function plan(): CrmFollowUpPlan {
    return {
      contactId: cid, title: title.trim(), notes: notes.trim(),
      anchorType: anchorType as CrmFollowUpPlanAnchorType,
      anchorId: anchorType === "confirmed_start" ? null : Number(anchorId),
      anchorAt: anchorIso as string, confirmed: true, delayBusinessDays: delayN, timezone: tz, localTime,
      companyHold: holdOn ? { leadContactId: Number(leadId), leadOutreachAt: leadIso as string, confirmed: true } : null,
    };
  }

  function runPreview() {
    if (problems.length) return;
    setErr("");
    previewM.mutate({ data: plan() }, {
      onSuccess: p => setPreview(p),
      onError: e => setErr(`${errStatus(e) === 409 ? "Source changed: " : "Preview rejected: "}${errMessage(e) || "check the anchor, time and timezone (DST gaps/overlaps are rejected)."}`),
    });
  }

  const anchorList = (anchors.data ?? []).filter(a => a.type === anchorType);

  return (
    <div className="space-y-3 text-sm" data-testid={`${t}-form`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className={lbl}>Contact
          <select className={inp} value={contactId} disabled={lockedContactId != null} onChange={e => { edit(setContactId)(e.target.value); setAnchorId(""); }} data-testid={`${t}-select-contact`}>
            <option value="">Choose a contact...</option>
            {contacts.map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}{c.company ? ` · ${c.company}` : ""}</option>)}
          </select>
        </label>
        <label className={lbl}>Reminder title
          <input className={inp} value={title} onChange={e => edit(setTitle)(e.target.value)} data-testid={`${t}-input-title`} />
        </label>
      </div>
      {guidance && (
        <div className="border-l-2 border-primary/40 pl-3 text-xs" data-testid={`${t}-guidance`}>
          <span className="font-mono uppercase text-[10px] text-muted-foreground">Saved follow-up plan (draft guidance only, not an anchor)</span>
          <p className="whitespace-pre-wrap">{guidance}</p>
        </div>
      )}

      <fieldset className="border border-border/50 p-3 space-y-2">
        <legend className="px-1 text-[10px] font-mono uppercase text-muted-foreground">Anchor: what actually happened</legend>
        {([["activity", "Recorded email or call"], ["meeting", "Past meeting"], ["confirmed_start", "Confirmed actual start date"]] as const).map(([v, l]) => (
          <label key={v} className="flex items-center gap-2 text-xs">
            <input type="radio" name={`${t}-anchor`} checked={anchorType === v} onChange={() => { edit(setAnchorType)(v); setAnchorId(""); setAnchorAt(""); setOccurred(false); }} data-testid={`${t}-radio-anchor-${v}`} /> {l}
          </label>
        ))}
        {(anchorType === "activity" || anchorType === "meeting") && (
          !validCid ? <p className="text-xs text-muted-foreground">Choose a contact first.</p>
          : anchors.isLoading ? <div className="h-8 bg-muted/40 animate-pulse" data-testid={`${t}-anchors-loading`} />
          : anchors.isError ? <p role="alert" className="text-xs text-red-400">Unable to load eligible sources. <button type="button" className="underline" onClick={() => void anchors.refetch()}>Retry</button></p>
          : anchorList.length === 0 ? <p className="text-xs text-muted-foreground" data-testid={`${t}-anchors-empty`}>No eligible recorded {anchorType === "meeting" ? "past meetings" : "emails or calls"}. Drafts, notes and bookings cannot anchor a reminder.</p>
          : (
            <select className={inp} value={anchorId} onChange={e => { const a = anchorList.find(x => String(x.id) === e.target.value); edit(setAnchorId)(e.target.value); setAnchorAt(toLocalInput(a?.recordedAt)); setOccurred(false); }} data-testid={`${t}-select-anchor`}>
              <option value="">Choose source...</option>
              {anchorList.map(a => <option key={a.id} value={a.id}>{a.label} · logged {new Date(a.recordedAt).toLocaleString()}</option>)}
            </select>
          )
        )}
        {anchorType && (
          <>
            <label className={lbl}>{anchorType === "confirmed_start" ? "Actual start (your browser time)" : "Actual occurrence (your browser time)"}
              <input type="datetime-local" className={inp} value={anchorAt} onChange={e => { edit(setAnchorAt)(e.target.value); setOccurred(false); }} data-testid={`${t}-input-anchor-at`} />
            </label>
            {anchorType !== "confirmed_start" && <p className="text-[11px] text-muted-foreground">Prefilled from the log time. Logging time is not proof the email was sent or the call happened; correct it if needed.</p>}
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={occurred} onChange={e => edit(setOccurred)(e.target.checked)} data-testid={`${t}-checkbox-occurred`} />
              <span>I confirm this actually occurred at the time shown.</span>
            </label>
          </>
        )}
      </fieldset>

      <div className="grid gap-3 grid-cols-3">
        <label className={lbl}>Business days after
          <input type="number" min={0} max={60} className={inp} value={delay} onChange={e => edit(setDelay)(e.target.value)} data-testid={`${t}-input-delay`} />
        </label>
        <label className={lbl}>Timezone (IANA)
          <input className={inp} value={tz} onChange={e => edit(setTz)(e.target.value)} data-testid={`${t}-input-timezone`} />
        </label>
        <label className={lbl}>Local time
          <input type="time" className={inp} value={localTime} onChange={e => edit(setLocalTime)(e.target.value)} data-testid={`${t}-input-time`} />
        </label>
      </div>

      <fieldset className="border border-border/50 p-3 space-y-2">
        <legend className="px-1 text-[10px] font-mono uppercase text-muted-foreground">Company hold (optional)</legend>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={holdOn} onChange={e => edit(setHoldOn)(e.target.checked)} data-testid={`${t}-checkbox-hold`} /> Hold while a colleague at the same company leads outreach
        </label>
        {holdOn && (
          <>
            <div className="grid gap-2 sm:grid-cols-2">
              <label className={lbl}>Lead contact
                <select className={inp} value={leadId} onChange={e => edit(setLeadId)(e.target.value)} data-testid={`${t}-select-lead`}>
                  <option value="">Choose...</option>
                  {contacts.filter(c => c.id !== cid).map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}{c.company ? ` · ${c.company}` : ""}</option>)}
                </select>
              </label>
              <label className={lbl}>Lead's actual outreach (browser time)
                <input type="datetime-local" className={inp} value={leadAt} onChange={e => edit(setLeadAt)(e.target.value)} data-testid={`${t}-input-lead-at`} />
              </label>
            </div>
            <label className="flex items-start gap-2 text-xs">
              <input type="checkbox" checked={holdConfirmed} onChange={e => edit(setHoldConfirmed)(e.target.checked)} data-testid={`${t}-checkbox-hold-confirm`} />
              <span>I confirm both people work at the same company (not inferred from company names) and the lead's outreach actually happened then. The hold releases after 14 elapsed days or an attested reply.</span>
            </label>
          </>
        )}
      </fieldset>

      <label className={lbl}>Notes
        <textarea className={inp + " h-16 normal-case"} value={notes} onChange={e => edit(setNotes)(e.target.value)} data-testid={`${t}-input-notes`} />
      </label>

      <p className="text-[11px] text-muted-foreground" data-testid={`${t}-calendar-note`}>{CALENDAR_NOTE} In-app reminder only: no email or background notification is sent.</p>
      {problems.length > 0 && <ul className="text-[11px] text-amber-400 list-disc pl-4" data-testid={`${t}-problems`}>{problems.map(p => <li key={p}>{p}</li>)}</ul>}
      {err && <p role="alert" className="text-xs text-red-400" data-testid={`${t}-preview-error`}>{err}</p>}

      {preview && (
        <div className="border border-primary/40 bg-primary/5 p-3 text-xs space-y-1" data-testid={`${t}-preview`}>
          <p className="font-mono uppercase text-primary flex items-center gap-1.5"><CalendarClock className="w-3.5 h-3.5" /> Review before saving</p>
          <p>Due: <b data-testid={`${t}-preview-due`}>{formatInZone(preview.dueAt, preview.plan.timezone)}</b> ({preview.plan.timezone})</p>
          {preview.holdUntil && <p>Held until: {formatInZone(preview.holdUntil, preview.plan.timezone)}</p>}
          <p className="text-muted-foreground">Calendar: Mon–Fri only ({preview.calendar}), no holidays.</p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="rounded-none font-mono h-8 gap-1" disabled={problems.length > 0 || previewM.isPending} onClick={runPreview} data-testid={`${t}-button-preview`}>
          {previewM.isPending && <Loader2 className="w-3 h-3 animate-spin" />} PREVIEW DUE DATE
        </Button>
        <Button type="button" className="rounded-none font-mono h-8 gap-1" disabled={!preview || pending} onClick={() => preview && onSubmit(preview)} data-testid={`${t}-button-save`}>
          {pending && <Loader2 className="w-3 h-3 animate-spin" />} {submitLabel}
        </Button>
        {onCancel && <Button type="button" variant="ghost" className="rounded-none font-mono h-8" onClick={onCancel} data-testid={`${t}-button-cancel`}>CLOSE</Button>}
      </div>
    </div>
  );
}
