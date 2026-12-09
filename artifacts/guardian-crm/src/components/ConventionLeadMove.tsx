/**
 * One-click move of Convention Tracker entries into the Lead Pipeline and
 * Contacts (the list the Meetings and Opportunities forms choose from).
 *
 * Shown only while convention entries exist that are not yet leads or
 * contacts. The
 * server copies each entry with an email into Leads (source "convention");
 * existing leads with the same email are left unchanged and the convention
 * history itself is kept. Running it again adds nothing new.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { MapPin, Loader2 } from "lucide-react";

type Summary = {
  total: number; added: number; alreadyInLeads: number; missingEmail: number;
  contactsToAdd?: number; contactsToLink?: number; contactsNeedReview?: number;
};

export default function ConventionLeadMove({ apiBase, token, leadsQueryKey }: {
  apiBase: string;
  token: string | null;
  leadsQueryKey: readonly unknown[];
}) {
  const qc = useQueryClient();
  const previewKey = ["/api/leads/convention-import", token ? "auth" : "none"] as const;
  const headers = token ? { Authorization: `Bearer ${token}` } : undefined;

  const preview = useQuery<Summary>({
    queryKey: previewKey,
    enabled: Boolean(token),
    queryFn: async () => {
      const res = await fetch(`${apiBase}/api/leads/convention-import`, { headers });
      if (!res.ok) throw new Error(`Could not check Convention Tracker entries (${res.status})`);
      return res.json();
    },
  });

  const move = useMutation<Summary>({
    mutationFn: async () => {
      const res = await fetch(`${apiBase}/api/leads/convention-import`, { method: "POST", headers });
      const body = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(body.error ?? `Move failed (${res.status})`);
      return body;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: leadsQueryKey });
      void qc.invalidateQueries({ queryKey: previewKey });
      void qc.invalidateQueries({ predicate: q => String(q.queryKey[0] ?? "").includes("contacts") });
    },
  });

  if (move.data) {
    const r = move.data;
    return (
      <div role="status" data-testid="status-convention-moved" className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-200">
        Moved {r.added} convention {r.added === 1 ? "lead" : "leads"} into the pipeline.
        {r.alreadyInLeads > 0 && ` ${r.alreadyInLeads} already had a lead and were left unchanged.`}
        {r.missingEmail > 0 && ` ${r.missingEmail} had no email and were not moved.`}
        {` Contacts: ${r.contactsToAdd ?? 0} added, ${r.contactsToLink ?? 0} linked to an existing contact.`}
        {(r.contactsNeedReview ?? 0) > 0 && ` ${r.contactsNeedReview} matched more than one contact and need review.`}
      </div>
    );
  }

  const d = preview.data;
  const pending = d?.added ?? 0;
  const contactWork = (d?.contactsToAdd ?? 0) + (d?.contactsToLink ?? 0);
  if (!d || (pending === 0 && contactWork === 0)) return null;

  return (
    <div data-testid="banner-convention-move" className="flex items-center justify-between gap-4 flex-wrap rounded-lg border border-primary/30 bg-primary/5 px-4 py-3">
      <div className="flex items-center gap-2 text-sm text-foreground">
        <MapPin className="w-4 h-4 text-primary" />
        <span>
          Convention Tracker people to bring over: {pending} new {pending === 1 ? "lead" : "leads"},{" "}
          {d.contactsToAdd ?? 0} new {(d.contactsToAdd ?? 0) === 1 ? "contact" : "contacts"}
          {(d.contactsToLink ?? 0) > 0 && `, ${d.contactsToLink} to link to existing contacts`}.
          They will then appear in the Meetings and Opportunities contact lists. Convention history is kept.
        </span>
      </div>
      <div className="flex items-center gap-3">
        {move.isError && <span role="alert" className="text-xs text-red-300">{(move.error as Error).message}</span>}
        <button
          type="button"
          onClick={() => move.mutate()}
          disabled={move.isPending}
          data-testid="button-move-convention-leads"
          className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground disabled:opacity-60"
        >
          {move.isPending && <Loader2 className="w-3 h-3 animate-spin" />}
          Move to Leads &amp; Contacts
        </button>
      </div>
    </div>
  );
}
