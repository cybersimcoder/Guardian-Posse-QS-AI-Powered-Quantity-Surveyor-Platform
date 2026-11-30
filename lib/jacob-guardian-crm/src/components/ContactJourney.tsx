import { useMemo } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { useQuery } from "@tanstack/react-query";
import {
  useListCrmContacts, useListCrmDeals,
  getListCrmContactsQueryKey, getListCrmDealsQueryKey,
} from "@workspace/api-client-react";
import { AlertCircle, RefreshCw, X, Route as RouteIcon, Video, Brain, Briefcase, Users, FileText, CalendarPlus } from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { crmFetch } from "@/lib/crm-api";
import { formatCurrency } from "@/lib/utils";
import {
  parseJourneyContext, journeyHref, logMeetingHref, relationshipError, CONTACT_STAGE_LABEL, dealStatus,
  type JourneyContext,
} from "@/lib/journey";

export interface JourneyMeeting { id: number; contactId?: number | null; dealId?: number | null; title: string; heldAt: string }

/** URL-backed journey context hook. */
export function useJourneyContext() {
  const search = useSearch();
  const [location, navigate] = useLocation();
  const ctx = useMemo(() => parseJourneyContext(search), [search]);
  const setCtx = (next: Partial<JourneyContext>) => {
    const p = new URLSearchParams(search);
    p.delete("contactId"); p.delete("dealId");
    if (next.contactId) {
      p.set("contactId", String(next.contactId));
      if (next.dealId) p.set("dealId", String(next.dealId));
    }
    const qs = p.toString();
    navigate(qs ? `${location}?${qs}` : location, { replace: true });
  };
  return { ...ctx, setCtx };
}

// Platform (non-Clerk) sessions have no subject; give each distinct session an
// in-memory ephemeral scope so cached data never crosses a session switch.
// The token itself never enters a query key.
let lastPlatformToken: string | null = null;
let platformEpoch = 0;
export function authScope(auth: { subject: string | null; status: string; token?: string | null }) {
  if (auth.subject) return `clerk:${auth.subject}`;
  if (auth.status !== "ready") return "signed-out";
  const token = auth.token ?? null;
  if (token !== lastPlatformToken) { lastPlatformToken = token; platformEpoch += 1; }
  return `platform-session:${platformEpoch}`;
}

/** Auth-scoped meetings for a contact (and optional deal). */
export function useContactMeetings(contactId: number | null, dealId: number | null) {
  const auth = useGpAuthState();
  const scope = authScope(auth);
  return useQuery<JourneyMeeting[]>({
    queryKey: ["/api/crm/meetings", scope, { contactId, dealId }],
    enabled: auth.status === "ready" && !!contactId,
    retry: 1,
    staleTime: 30_000,
    queryFn: async ({ signal }) => {
      const p = new URLSearchParams({ contactId: String(contactId) });
      if (dealId) p.set("dealId", String(dealId));
      const res = await crmFetch(`/api/crm/meetings?${p}`, { signal });
      if (!res.ok) throw new Error(`Meetings request failed (HTTP ${res.status}).`);
      const data: unknown = await res.json();
      if (!Array.isArray(data)) throw new Error("The meetings response was not a list.");
      // Defensive client-side filter in case the server ignores the filter.
      return (data as JourneyMeeting[]).filter(m => m.contactId === contactId && (!dealId || m.dealId === dealId));
    },
  });
}

/** Auth-scoped deals for a contact. */
export function useContactDeals(contactId: number | null) {
  const auth = useGpAuthState();
  const params = { contactId: contactId ?? 0 };
  return useListCrmDeals(params, {
    query: {
      queryKey: [...getListCrmDealsQueryKey(params), authScope(auth)],
      enabled: auth.status === "ready" && !!contactId, retry: 1,
      staleTime: 30_000, refetchOnWindowFocus: true,
    },
  });
}

export function useJourneyContacts() {
  const auth = useGpAuthState();
  return useListCrmContacts({}, {
    query: {
      queryKey: [...getListCrmContactsQueryKey({}), authScope(auth)],
      enabled: auth.status === "ready", retry: 1,
      staleTime: 30_000, refetchOnWindowFocus: true,
    },
  });
}

const DEAL_TONE = { open: "text-primary border-primary/40", won: "text-emerald-400 border-emerald-500/40", lost: "text-red-400 border-red-500/40" };

export function JourneyLinks({ contactId, dealId, exclude, compact }: {
  contactId: number; dealId?: number | null; exclude?: string; compact?: boolean;
}) {
  const ctx = { contactId, dealId: dealId ?? null };
  const items = [
    { path: "/leads", label: "Pipeline", icon: Users },
    { path: "/meetings", label: "Meetings", icon: Video },
    { path: "/sales-ai", label: "Sales AI", icon: Brain },
    { path: "/brief", label: "AI Brief", icon: FileText },
  ].filter(i => i.path !== exclude);
  return (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="journey-links">
      {exclude !== "/meetings" && (
        <Link href={logMeetingHref(ctx)} data-testid="link-journey-log-meeting"
          className="inline-flex min-h-11 items-center gap-1.5 bg-secondary px-3 text-sm font-medium text-secondary-foreground hover:bg-accent">
          <CalendarPlus className="size-4" aria-hidden="true" /> Log Meeting
        </Link>
      )}
      {items.map(({ path, label, icon: Icon }) => (
        <Link key={path} href={journeyHref(path, ctx)} data-testid={`link-journey-${path.slice(1)}`}
          className={`inline-flex items-center gap-1 border border-border/60 font-mono uppercase text-muted-foreground hover:text-primary hover:border-primary/50 transition-colors ${compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]"}`}>
          <Icon className="w-3 h-3" />{label}
        </Link>
      ))}
      <Link href={`/contacts/${contactId}`} data-testid="link-journey-contact"
        className={`inline-flex items-center gap-1 border border-border/60 font-mono uppercase text-muted-foreground hover:text-primary hover:border-primary/50 ${compact ? "px-1.5 py-0.5 text-[10px]" : "px-2 py-1 text-[11px]"}`}>
        <Briefcase className="w-3 h-3" />Opportunities
      </Link>
    </div>
  );
}

/** Live contact journey strip: contact stage, opportunities, held meetings, handoffs. */
export default function ContactJourney({ here, title = "Contact journey" }: { here: string; title?: string }) {
  const auth = useGpAuthState();
  const { contactId, dealId, setCtx } = useJourneyContext();
  const contacts = useJourneyContacts();
  const deals = useContactDeals(contactId);
  const meetings = useContactMeetings(contactId, dealId);

  const contact = contacts.data?.find(c => c.id === contactId);
  const relErr = relationshipError(contactId, dealId, deals.data);
  const refresh = () => { void contacts.refetch(); if (contactId) { void deals.refetch(); void meetings.refetch(); } };

  return (
    <section className="border border-primary/30 bg-primary/[0.03] p-4 space-y-3" data-testid="panel-contact-journey" aria-label={title}>
      <div className="flex flex-wrap items-center gap-3">
        <RouteIcon className="w-4 h-4 text-primary" />
        <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-primary">{title}</h2>
        <span className="text-[10px] font-mono text-muted-foreground border border-border/50 px-1.5">LIVE CRM DATA</span>
        <div className="ml-auto flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <select aria-label="Select contact" data-testid="select-journey-contact"
            className="bg-background border border-border/60 px-2 py-1 text-xs font-mono min-w-0 max-w-full sm:max-w-[240px]"
            value={contactId ?? ""} disabled={auth.status !== "ready" || contacts.isLoading}
            onChange={e => setCtx({ contactId: e.target.value ? Number(e.target.value) : null })}>
            <option value="">No contact selected</option>
            {contactId && !contact && <option value={contactId}>Contact #{contactId}</option>}
            {contacts.data?.map(c => <option key={c.id} value={c.id}>{c.firstName} {c.lastName}{c.company ? ` · ${c.company}` : ""}</option>)}
          </select>
          <button onClick={refresh} title="Refresh" data-testid="button-journey-refresh" className="p-1.5 border border-border/60 text-muted-foreground hover:text-primary">
            <RefreshCw className={`w-3.5 h-3.5 ${contacts.isFetching || deals.isFetching || meetings.isFetching ? "animate-spin" : ""}`} />
          </button>
          {contactId && (
            <button onClick={() => setCtx({})} data-testid="button-journey-clear" className="inline-flex items-center gap-1 px-2 py-1 border border-border/60 text-[11px] font-mono text-muted-foreground hover:text-foreground">
              <X className="w-3 h-3" /> CLEAR
            </button>
          )}
        </div>
      </div>

      {auth.status !== "ready" ? (
        <p className="text-xs font-mono text-muted-foreground">Waiting for an authenticated CRM session.</p>
      ) : contacts.isError ? (
        <p role="alert" className="text-xs font-mono text-red-400 flex items-center gap-2"><AlertCircle className="w-3.5 h-3.5" /> Could not load contacts{contacts.error && typeof contacts.error === "object" && "status" in contacts.error ? ` (HTTP ${contacts.error.status})` : ""}. <button className="underline" onClick={() => void contacts.refetch()}>Retry</button></p>
      ) : contacts.isLoading ? (
        <p className="text-xs font-mono text-muted-foreground">Loading live CRM contacts…</p>
      ) : !contacts.data?.length ? (
        <p className="text-xs text-muted-foreground">No contacts are saved in this CRM environment. <Link className="text-primary underline" href="/contacts">Open Contacts</Link> to add or import them.</p>
      ) : !contactId ? (
        <p className="text-xs text-muted-foreground">Pick a contact to follow them from lead to finalized opportunity. The selection is kept in the page link.</p>
      ) : contacts.isLoading ? (
        <div className="h-16 bg-muted/20 animate-pulse" />
      ) : !contact ? (
        <p role="alert" className="text-xs font-mono text-yellow-400">Contact #{contactId} is not available in this session. <button className="underline" onClick={() => setCtx({})}>Clear context</button></p>
      ) : (
        <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="space-y-1" data-testid="journey-contact">
            <div className="text-sm font-semibold">{contact.firstName} {contact.lastName}</div>
            {contact.company && <div className="text-xs text-muted-foreground">{contact.company}</div>}
            <div className="text-[11px] font-mono">Contact stage: <span className="text-primary" data-testid="text-journey-contact-stage">{CONTACT_STAGE_LABEL[contact.stage] ?? contact.stage}</span></div>
          </div>
          <div className="space-y-1.5" data-testid="journey-deals">
            <div className="text-[10px] font-mono uppercase text-muted-foreground">Opportunities</div>
            {deals.isLoading ? <div className="h-8 bg-muted/20 animate-pulse" />
              : deals.isError ? <p role="alert" className="text-xs text-red-400">Could not load opportunities.</p>
              : !deals.data?.length ? <p className="text-xs text-muted-foreground">No opportunities yet. <Link className="text-primary underline" href={`/contacts/${contact.id}`}>Create one on the contact</Link></p>
              : deals.data.map(d => {
                const st = dealStatus(d.stage);
                const active = d.id === dealId;
                return (
                  <button key={d.id} data-testid={`button-journey-deal-${d.id}`} onClick={() => setCtx({ contactId, dealId: active ? null : d.id })}
                    className={`w-full flex items-center justify-between gap-2 border px-2 py-1 text-left text-xs ${active ? "border-primary bg-primary/10" : "border-border/40 hover:border-primary/40"}`}>
                    <span className="truncate">{d.title}</span>
                    <span className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                      {formatCurrency(d.value)} · {d.probability}%
                      {d.closeDate && <span className="text-muted-foreground">{new Date(d.closeDate).toLocaleDateString()}</span>}
                      <span className={`border px-1 uppercase ${DEAL_TONE[st]}`}>{st === "open" ? (CONTACT_STAGE_LABEL[d.stage] ?? d.stage) : st}</span>
                    </span>
                  </button>
                );
              })}
            {dealId && !relErr && deals.data?.some(d => d.id === dealId) && (
              <Link href={`/deals/${dealId}?contactId=${contactId}&dealId=${dealId}`} data-testid="link-journey-open-deal" className="inline-block text-[11px] font-mono text-primary underline">Open opportunity</Link>
            )}
            {relErr && <p role="alert" data-testid="status-journey-mismatch" className="text-xs text-red-400">{relErr} <button className="underline" onClick={() => setCtx({ contactId })}>Drop opportunity</button></p>}
          </div>
          <div className="space-y-1" data-testid="journey-meetings">
            <div className="text-[10px] font-mono uppercase text-muted-foreground">Held meetings{dealId ? " (this opportunity)" : ""}</div>
            {meetings.isLoading ? <div className="h-8 bg-muted/20 animate-pulse" />
              : meetings.isError ? <p role="alert" className="text-xs text-red-400">Could not load meetings.</p>
              : !meetings.data?.length ? <p className="text-xs text-muted-foreground">None logged.</p>
              : meetings.data.slice(0, 3).map(m => (
                <Link key={m.id} href={`/meetings/${m.id}`} className="block text-xs truncate hover:text-primary">{new Date(m.heldAt).toLocaleDateString()} · {m.title}</Link>
              ))}
            {(meetings.data?.length ?? 0) > 3 && <div className="text-[10px] text-muted-foreground">+{meetings.data!.length - 3} more</div>}
          </div>
        </div>
      )}
      {contactId && contact && !relErr && <JourneyLinks contactId={contactId} dealId={dealId} exclude={here} />}
    </section>
  );
}
