import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { useGetConventionContact, getGetConventionContactQueryKey, useLinkConventionContact } from "@workspace/api-client-react";
import { AlertTriangle, Link2, Loader2, UserRound } from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { authScope } from "@/components/ContactJourney";
import ContactTagsEditor, { invalidateContactQueries } from "./ContactTagsEditor";

export default function ConventionContactDetails({ interactionId }: { interactionId: string }) {
  const auth = useGpAuthState();
  const scope = authScope(auth);
  const qc = useQueryClient();
  const q = useGetConventionContact(interactionId, {
    query: { queryKey: [...getGetConventionContactQueryKey(interactionId), scope], enabled: auth.status === "ready" && !!interactionId, retry: 1 },
  });
  const link = useLinkConventionContact();
  const [linkError, setLinkError] = useState("");
  const box = "rounded-lg border border-white/10 bg-white/[0.03] p-3 space-y-2";
  const head = <div className="text-[9px] font-mono uppercase tracking-widest text-white/30 flex items-center gap-1.5"><UserRound className="w-3 h-3" />CRM contact</div>;

  if (auth.status !== "ready") return <div className={box}>{head}<p className="text-xs text-white/50">Sign in to view the linked CRM contact.</p></div>;
  if (q.isLoading) return <div className={box} data-testid="status-convention-contact-loading">{head}<div className="h-4 w-1/2 bg-white/10 animate-pulse" /><div className="h-4 w-2/3 bg-white/5 animate-pulse" /></div>;
  if (q.isError || !q.data) return (
    <div className={box} role="alert" data-testid="status-convention-contact-error">{head}
      <p className="text-xs text-red-300">Unable to load the CRM contact for this interaction. Nothing has been changed. <button type="button" className="underline" onClick={() => void q.refetch()}>Retry</button></p>
    </div>
  );

  const { status, contact } = q.data;
  const doLink = async () => {
    setLinkError("");
    try {
      const r = await link.mutateAsync({ id: interactionId });
      qc.setQueryData([...getGetConventionContactQueryKey(interactionId), scope], r);
      void invalidateContactQueries(qc);
    } catch { setLinkError("Linking failed. The interaction is unchanged; retry."); }
  };

  if (status === "needs_review") return (
    <div className={box} data-testid="status-convention-contact-review">{head}
      <p className="text-xs text-amber-300 flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />More than one CRM contact could match this attendee. Linking, merging and tag edits are blocked here until the match is resolved in Contacts.</p>
    </div>
  );

  if (status === "linked" && contact) return (
    <div className={box} data-testid="convention-contact-linked">{head}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1 text-xs text-white/70">
        <div><span className="text-white/40">Name: </span><span className="text-white/90 font-semibold">{contact.firstName} {contact.lastName}</span></div>
        <div><span className="text-white/40">Company: </span>{contact.company || "—"}</div>
        <div><span className="text-white/40">Title: </span>{contact.title || "—"}</div>
        <div><span className="text-white/40">Stage: </span><span className="uppercase font-mono">{contact.stage.replaceAll("_", " ")}</span></div>
        <div><span className="text-white/40">Assigned: </span>{contact.assignedTo || "Unassigned"}</div>
        <div><span className="text-white/40">Phone: </span>{contact.phone || "—"}</div>
        <div className="sm:col-span-2 truncate"><span className="text-white/40">Email: </span>{contact.email || "—"}</div>
      </div>
      <Link href={`/contacts/${contact.id}`} className="inline-block text-xs text-cyan-300 underline" data-testid="link-convention-full-contact">Open full contact</Link>
      <div className="pt-2 border-t border-white/8">
        <ContactTagsEditor contactId={contact.id} label="Shared CRM contact tags" />
      </div>
    </div>
  );

  return (
    <div className={box} data-testid={`status-convention-contact-${status}`}>{head}
      {status === "matched" && contact ? (
        <p className="text-xs text-white/60">Possible match: <span className="text-white/90">{contact.firstName} {contact.lastName}</span>{contact.company ? ` · ${contact.company}` : ""}. Not linked yet; confirm to attach this interaction.</p>
      ) : <p className="text-xs text-white/60">No CRM contact is linked to this interaction.</p>}
      <button type="button" onClick={() => void doLink()} disabled={link.isPending} data-testid="button-link-convention-contact"
        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-cyan-500/35 bg-cyan-500/15 text-xs text-cyan-300 hover:bg-cyan-500/25 disabled:opacity-50">
        {link.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Link2 className="w-3 h-3" />}
        {status === "matched" ? "Confirm and link contact" : "Link or create CRM contact"}
      </button>
      {linkError && <p role="alert" className="text-xs text-red-300">{linkError}</p>}
    </div>
  );
}
