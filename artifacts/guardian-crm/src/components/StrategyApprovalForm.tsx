import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useApplyCrmLeadStrategy,
  type CrmContact, type CrmLeadStrategy, type CrmStrategyApproval, type CrmStrategyApprovalFieldsItem,
  type CrmStrategyApplication, type CrmStrategyReviewEntry,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { errMessage, errStatus, invalidateCrmContactData, isUncertain, newIdempotencyKey } from "@/lib/crm-review-helpers";
import { relLabel } from "@/components/LeadStrategy";
import { CheckCircle2, Loader2, RotateCcw, ShieldCheck } from "lucide-react";

export const STRATEGY_FIELDS: { key: CrmStrategyApprovalFieldsItem; label: string }[] = [
  { key: "priority", label: "Priority" },
  { key: "priorityRationale", label: "Priority rationale" },
  { key: "relationshipType", label: "Relationship" },
  { key: "engagementStrategy", label: "Engagement strategy" },
  { key: "followUpPlan", label: "Follow-up plan (draft guidance)" },
  { key: "companyCoordinationNotes", label: "Company coordination" },
  { key: "verificationFlags", label: "Verification flags" },
  { key: "source", label: "Source" },
];

function show(s: CrmLeadStrategy | null | undefined, k: CrmStrategyApprovalFieldsItem): string {
  if (!s) return "";
  const v = s[k];
  if (Array.isArray(v)) return v.join("; ");
  return k === "relationshipType" ? relLabel(String(v)) : String(v ?? "");
}

type Mode = "" | "existing" | "new";
type Attempt = { body: CrmStrategyApproval };

const inp = "w-full bg-background border border-border/60 px-2 py-1.5 text-sm focus:outline-none focus:border-primary rounded-none";

function splitName(n: string) {
  const parts = n.trim().split(/\s+/);
  return { firstName: parts[0] ?? "", lastName: parts.slice(1).join(" ") };
}

export function StrategyApprovalForm({ row, contacts, sourceSha256 }: { row: CrmStrategyReviewEntry; contacts: CrmContact[]; sourceSha256: string }) {
  const qc = useQueryClient();
  const apply = useApplyCrmLeadStrategy();
  const [mode, setMode] = useState<Mode>("");
  const [contactId, setContactId] = useState("");
  const [nc, setNc] = useState(() => ({ ...splitName(row.name), email: row.email ?? "", company: row.company, title: row.title }));
  const [fields, setFields] = useState<CrmStrategyApprovalFieldsItem[]>([]);
  const [confirmed, setConfirmed] = useState(false);
  const [attempt, setAttempt] = useState<Attempt | null>(null);
  const [error, setError] = useState<{ msg: string; uncertain: boolean; status?: number } | null>(null);
  const [result, setResult] = useState<CrmStrategyApplication | null>(null);
  // Frozen baselines: what the operator is actually reviewing. Refetches never silently replace them.
  const [baseline, setBaseline] = useState(() => ({ sha: sourceSha256, proposalVersion: row.proposalVersion, proposed: row.proposedStrategy }));
  const [picked, setPicked] = useState<CrmContact | null>(null);

  // Any explicit form change discards the pending attempt so a new key is minted.
  function touch() { setAttempt(null); setError(null); }

  const chosen = picked;
  const live = picked ? contacts.find(c => c.id === picked.id) : undefined;
  const sourceDrift = baseline.sha !== sourceSha256 || baseline.proposalVersion !== row.proposalVersion
    || JSON.stringify(baseline.proposed) !== JSON.stringify(row.proposedStrategy);
  const contactDrift = mode === "existing" && picked != null && (!live || live.strategyVersion !== picked.strategyVersion);
  const drift = sourceDrift || contactDrift;

  /** Explicitly adopt the latest source row and contact; requires fresh confirmation. */
  function reloadBaseline() {
    setBaseline({ sha: sourceSha256, proposalVersion: row.proposalVersion, proposed: row.proposedStrategy });
    setPicked(live ?? null);
    if (!live) setContactId("");
    setConfirmed(false); touch();
  }
  const isCandidate = chosen ? row.candidates.some(c => c.id === chosen.id) : false;
  const blockedReason =
    row.disposition === "excluded" ? "Excluded rows cannot be applied." :
    row.appliedContactId != null ? "This source row was already applied." :
    !row.proposalVersion ? "Proposal version unavailable; reload the review." : "";

  const fieldsOk = fields.length > 0;
  const identOk = mode === "existing" ? Boolean(chosen && chosen.strategyVersion) :
    mode === "new" ? Boolean(nc.firstName.trim() && nc.lastName.trim()) : false;
  const ready = !drift && !blockedReason && fieldsOk && identOk && confirmed && !apply.isPending;

  function build(): CrmStrategyApproval {
    const common = {
      idempotencyKey: newIdempotencyKey(), entryId: row.id, sourceSha256: baseline.sha,
      proposalVersion: baseline.proposalVersion as string, identityConfirmed: true as const,
      fields: STRATEGY_FIELDS.map(f => f.key).filter(k => fields.includes(k)),
    };
    if (mode === "existing" && chosen) return { ...common, contactId: chosen.id, expectedContactVersion: chosen.strategyVersion as string };
    return { ...common, newContact: {
      firstName: nc.firstName.trim(), lastName: nc.lastName.trim(),
      email: nc.email.trim() ? nc.email.trim() : null, company: nc.company.trim(), title: nc.title.trim(),
    } };
  }

  function submit(e?: React.FormEvent) {
    e?.preventDefault();
    if (!attempt && !ready) return;
    const a = attempt ?? { body: build() };
    setAttempt(a);
    setError(null);
    apply.mutate({ data: a.body }, {
      onSuccess: (res) => {
        setResult(res); setAttempt(null);
        void invalidateCrmContactData(qc);
      },
      onError: (err) => {
        const s = errStatus(err);
        const uncertain = isUncertain(err);
        const server = errMessage(err);
        const msg = s === 409 ? `Conflict: ${server || "the contact, source row or proposal changed since you reviewed it, or this row was already applied"}. Reload the review and re-confirm.`
          : s === 401 ? "Session expired. Sign in again; your approval was not recorded."
          : uncertain ? "The server response was lost or failed. The approval may or may not have been recorded; retrying sends the identical request so it cannot apply twice."
          : `Rejected: ${server || `HTTP ${s}`}`;
        if (!uncertain) setAttempt(null);
        setError({ msg, uncertain, status: s });
      },
    });
  }

  if (result) {
    return (
      <div className="border border-emerald-600/40 bg-emerald-900/10 p-3 text-xs space-y-1" data-testid={`result-apply-${row.id}`}>
        <p className="flex items-center gap-1.5 text-emerald-400 font-mono uppercase"><CheckCircle2 className="w-3.5 h-3.5" /> {result.replayed ? "Already recorded (replayed)" : "Applied"}</p>
        <p>{result.createdContact ? "Created prospect" : "Updated"} {result.contact.firstName} {result.contact.lastName}. Fields: {result.fields.join(", ") || "none"}.</p>
        <Link href={`/contacts/${result.contact.id}`} className="text-primary hover:underline" data-testid={`link-applied-contact-${row.id}`}>Open contact</Link>
      </div>
    );
  }

  if (blockedReason) {
    return <p className="text-xs font-mono text-muted-foreground border border-dashed border-border/60 p-3" data-testid={`text-apply-blocked-${row.id}`}>{blockedReason}</p>;
  }

  const current = mode === "existing" ? chosen?.leadStrategy ?? null : null;

  return (
    <form onSubmit={submit} className="border border-primary/30 bg-primary/5 p-3 space-y-3 text-xs" data-testid={`form-approve-${row.id}`}>
      <h4 className="font-mono uppercase tracking-wider text-primary flex items-center gap-1.5"><ShieldCheck className="w-3.5 h-3.5" /> Operator approval</h4>
      <fieldset className="space-y-1.5">
        <legend className="font-mono uppercase text-muted-foreground mb-1">1. Identity (nothing is inferred)</legend>
        <label className="flex items-center gap-2"><input type="radio" name={`mode-${row.id}`} checked={mode === "existing"} onChange={() => { setMode("existing"); setConfirmed(false); touch(); }} data-testid={`radio-existing-${row.id}`} /> Apply to an existing contact</label>
        <label className="flex items-center gap-2"><input type="radio" name={`mode-${row.id}`} checked={mode === "new"} onChange={() => { setMode("new"); setConfirmed(false); touch(); }} data-testid={`radio-new-${row.id}`} /> Create a new prospect</label>
        {mode === "existing" && (
          <div className="space-y-1">
            <select className={inp} value={contactId} onChange={e => { const v = e.target.value; setContactId(v); setPicked(contacts.find(c => String(c.id) === v) ?? null); setConfirmed(false); touch(); }} data-testid={`select-apply-contact-${row.id}`} aria-label="Contact to apply to">
              <option value="">Choose a contact...</option>
              {contacts.map(c => (
                <option key={c.id} value={c.id}>{c.firstName} {c.lastName}{c.email ? ` <${c.email}>` : ""}{c.company ? ` · ${c.company}` : ""}{row.candidates.some(x => x.id === c.id) ? " (candidate)" : ""}</option>
              ))}
            </select>
            {chosen && !chosen.strategyVersion && <p className="text-red-400">This contact has no strategy version; reload before applying.</p>}
            {chosen && row.matchStatus === "ambiguous" && <p className="text-red-400" data-testid={`warn-ambiguous-${row.id}`}>Ambiguous source row: confirm this is the same person by independent means.</p>}
            {chosen && !isCandidate && <p className="text-amber-400">Not a listed candidate. Confirm identity carefully.</p>}
          </div>
        )}
        {mode === "new" && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(["firstName", "lastName", "email", "company", "title"] as const).map(k => (
              <label key={k} className="space-y-0.5 font-mono uppercase text-muted-foreground">{k === "email" ? "email (blank = none)" : k}
                <input className={inp + " normal-case"} value={nc[k]} onChange={e => { const v = e.target.value; setNc(p => ({ ...p, [k]: v })); touch(); }} data-testid={`input-new-${k}-${row.id}`} />
              </label>
            ))}
            <p className="sm:col-span-2 text-muted-foreground">New contacts are always created at stage Prospect. Duplicate emails are rejected by the server.</p>
          </div>
        )}
      </fieldset>

      <fieldset>
        <legend className="font-mono uppercase text-muted-foreground mb-1">2. Fields to apply (none selected by default)</legend>
        <div className="overflow-x-auto">
          <table className="w-full text-left">
            <thead><tr className="text-muted-foreground font-mono uppercase text-[10px]"><th className="p-1 w-6"></th><th className="p-1">Field</th><th className="p-1">Current</th><th className="p-1">Proposed</th></tr></thead>
            <tbody>
              {STRATEGY_FIELDS.map(f => {
                const cur = show(current, f.key), prop = show(baseline.proposed, f.key);
                return (
                  <tr key={f.key} className="border-t border-border/40 align-top">
                    <td className="p-1"><input type="checkbox" aria-label={`Apply ${f.label}`} checked={fields.includes(f.key)} onChange={e => { const on = e.target.checked; setFields(p => on ? [...p, f.key] : p.filter(x => x !== f.key)); touch(); }} data-testid={`checkbox-field-${f.key}-${row.id}`} /></td>
                    <td className="p-1 font-mono">{f.label}</td>
                    <td className="p-1 text-muted-foreground whitespace-pre-wrap">{mode === "existing" && chosen ? (cur || "none") : "--"}</td>
                    <td className={`p-1 whitespace-pre-wrap ${cur !== prop && mode === "existing" && chosen ? "text-amber-300" : ""}`}>{prop || "none"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-muted-foreground mt-1">Only checked strategy fields change. Name, email, stage, notes and assignment are never touched on an existing contact. No reminder or task is created.</p>
      </fieldset>

      <label className="flex items-start gap-2">
        <input type="checkbox" checked={confirmed} onChange={e => { setConfirmed(e.target.checked); touch(); }} data-testid={`checkbox-identity-${row.id}`} />
        <span>I confirm this source row and the selected identity are the same person.</span>
      </label>

      {drift && (
        <div role="alert" className="border border-amber-500/50 bg-amber-500/10 p-2 space-y-1.5" data-testid={`warn-drift-${row.id}`}>
          <p>{sourceDrift ? "The source row or proposal changed since you opened this approval." : "The selected contact changed since you selected it."} Apply is blocked until you reload, review the values again and re-confirm identity.</p>
          <Button type="button" size="sm" variant="outline" className="rounded-none h-7" onClick={reloadBaseline} data-testid={`button-reload-baseline-${row.id}`}>Reload latest and re-review</Button>
        </div>
      )}
      {error && (
        <div role="alert" className="border border-red-700/40 bg-red-900/10 p-2 space-y-1.5" data-testid={`error-apply-${row.id}`}>
          <p>{error.msg}</p>
          {error.uncertain && attempt && (
            <Button type="button" size="sm" variant="outline" className="rounded-none h-7 gap-1" onClick={() => submit()} data-testid={`button-retry-apply-${row.id}`}><RotateCcw className="w-3 h-3" /> Retry identical request</Button>
          )}
          {error.status === 409 && (
            <Button type="button" size="sm" variant="outline" className="rounded-none h-7" onClick={() => void invalidateCrmContactData(qc)} data-testid={`button-reload-review-${row.id}`}>Reload review</Button>
          )}
        </div>
      )}

      <Button type="submit" className="rounded-none font-mono h-8 gap-1" disabled={!ready} data-testid={`button-apply-${row.id}`}>
        {apply.isPending && <Loader2 className="w-3 h-3 animate-spin" />} APPLY {fields.length} FIELD{fields.length === 1 ? "" : "S"}
      </Button>
    </form>
  );
}
