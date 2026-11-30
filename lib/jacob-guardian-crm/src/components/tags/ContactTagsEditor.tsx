import { useEffect, useRef, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useGetCrmContact, useUpdateCrmContact, getGetCrmContactQueryKey } from "@workspace/api-client-react";
import { Loader2, Save, Undo2 } from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { authScope } from "@/components/ContactJourney";
import CrmTagInput from "./CrmTagInput";

export function invalidateContactQueries(qc: QueryClient) {
  return qc.invalidateQueries({
    predicate: q => typeof q.queryKey[0] === "string"
      && (q.queryKey[0].startsWith("/api/crm/") || q.queryKey[0].startsWith("/api/convention/")),
  });
}

const same = (a: string[], b: string[]) => a.length === b.length && a.every((t, i) => t === b[i]);

function Editor({ contactId, scope, label }: { contactId: number; scope: string; label: string }) {
  const qc = useQueryClient();
  const auth = useGpAuthState();
  const contact = useGetCrmContact(contactId, {
    query: { queryKey: [...getGetCrmContactQueryKey(contactId), scope], enabled: auth.status === "ready" && contactId > 0 },
  });
  const update = useUpdateCrmContact();
  const [draft, setDraft] = useState<string[] | null>(null);
  const baseline = useRef<string[]>([]);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);

  const serverTags = contact.data?.tags;
  const dirty = draft !== null && !same(draft, baseline.current);
  const conflict = dirty && serverTags !== undefined && !same(serverTags, baseline.current);
  useEffect(() => {
    // Adopt background refreshes only when the operator has no edits in progress.
    if (!serverTags) return;
    if (draft === null || !dirty) { baseline.current = serverTags; setDraft(serverTags); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverTags]);

  if (auth.status !== "ready") return <p className="text-xs font-mono text-muted-foreground">Sign in to view tags.</p>;
  if (contact.isLoading || (draft === null && !contact.isError))
    return <div className="space-y-2" data-testid="status-tags-loading"><div className="h-5 w-2/3 bg-muted/30 animate-pulse" /><div className="h-8 bg-muted/20 animate-pulse" /></div>;
  if (contact.isError || draft === null)
    return <div role="alert" className="text-xs text-red-400 font-mono" data-testid="status-tags-error">Unable to load contact tags. <button type="button" className="underline" onClick={() => void contact.refetch()}>Retry</button></div>;

  const save = async () => {
    if (conflict || update.isPending) return;
    setError(""); setSaved(false);
    try {
      const result = await update.mutateAsync({ id: contactId, data: { tags: draft } });
      baseline.current = result.tags; setDraft(result.tags);
      qc.setQueryData([...getGetCrmContactQueryKey(contactId), scope], result);
      void invalidateContactQueries(qc);
      setSaved(true);
    } catch {
      setError("Tags were not saved. Your edits are still here; retry.");
    }
  };

  return (
    <div className="space-y-2" data-testid={`contact-tags-editor-${contactId}`}>
      <CrmTagInput id={`contact-tags-${contactId}`} label={label} value={draft} disabled={update.isPending}
        onChange={next => { setDraft(next); setSaved(false); }} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => void save()} disabled={!dirty || conflict || update.isPending} data-testid="button-save-tags"
          className="inline-flex items-center gap-1 bg-primary text-primary-foreground px-2.5 py-1 text-xs font-mono uppercase disabled:opacity-40">
          {update.isPending ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}Save tags
        </button>
        {dirty && !update.isPending && (
          <button type="button" onClick={() => {
            const latest = contact.data?.tags ?? baseline.current;
            baseline.current = latest; setDraft(latest); setError("");
          }} data-testid="button-discard-tags"
            className="inline-flex items-center gap-1 border border-border/60 px-2.5 py-1 text-xs font-mono uppercase text-muted-foreground hover:text-foreground">
            <Undo2 className="w-3 h-3" />Discard
          </button>
        )}
        {dirty && <span className="text-[10px] font-mono text-amber-300">Unsaved changes</span>}
        {saved && !dirty && <span role="status" className="text-[10px] font-mono text-emerald-400">Tags saved.</span>}
      </div>
      {error && <p role="alert" className="text-xs font-mono text-red-400" data-testid="text-tags-save-error">{error}</p>}
      {conflict && <p role="alert" className="text-xs text-amber-300">Tags changed in another view or session. Discard to load the latest saved tags before editing again.</p>}
    </div>
  );
}

/** Inline tag editor for one shared CRM contact. Saves only `{ tags }`. */
export default function ContactTagsEditor({ contactId, label = "Contact tags" }: { contactId: number; label?: string }) {
  const scope = authScope(useGpAuthState());
  // Remount on account/contact switch so no previous data or draft leaks.
  return <Editor key={`${scope}:${contactId}`} contactId={contactId} scope={scope} label={label} />;
}
