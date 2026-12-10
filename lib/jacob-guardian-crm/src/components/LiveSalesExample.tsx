import { AlertCircle, RefreshCw, FileText } from "lucide-react";
import { useGpAuthState } from "@/lib/gp-auth";
import { formatCurrency } from "@/lib/utils";
import { relationshipError, CONTACT_STAGE_LABEL, dealStatus } from "@/lib/journey";
import {
  useJourneyContext, useJourneyContacts, useContactDeals, useContactMeetings, authScope,
} from "@/components/ContactJourney";

const MISSING = <span className="italic text-muted-foreground/70" data-missing="true">not recorded</span>;

function fmtTime(ms: number) { return ms ? new Date(ms).toLocaleTimeString() : "not loaded"; }

interface DraftFacts {
  firstName: string;
  company: string | null;
  stageLabel: string;
  dealTitle: string | null;
  meetingCount: number | null;
  lastMeeting: { title: string; heldAt: string } | null;
}

/** Deterministic local template. No network, no AI, no persistence. */
export function buildLocalDraft(f: DraftFacts): string {
  const lines: string[] = [];
  lines.push(`Hi ${f.firstName},`);
  lines.push("");
  if (f.lastMeeting) {
    lines.push(`Following up on our logged meeting "${f.lastMeeting.title}" (${new Date(f.lastMeeting.heldAt).toLocaleDateString()}).`);
  } else {
    lines.push("I wanted to reach out with a short overview of two Guardian Posse services.");
  }
  if (f.dealTitle) lines.push(`This relates to the opportunity we have recorded as "${f.dealTitle}".`);
  lines.push("");
  lines.push("Guardian Posse Custom Application Development builds purpose-built calculators and technical tools around a team's own workflow.");
  lines.push("AI-Native & Offline Solutions are configured as customer-controlled environments after provisioning.");
  lines.push("");
  lines.push("A few questions to understand whether either is relevant:");
  lines.push(`- Are there calculations or technical checks${f.company ? ` at ${f.company}` : ""} currently handled in spreadsheets or by hand?`);
  lines.push("- Would an offline or customer-controlled environment matter for how your team works?");
  lines.push("- Who else would be involved in evaluating a tool like this?");
  lines.push("");
  lines.push("Would a short conversation be useful?");
  return lines.join("\n");
}

export default function LiveSalesExample() {
  const auth = useGpAuthState();
  const scope = authScope(auth);
  const { contactId, dealId, setCtx } = useJourneyContext();
  const contacts = useJourneyContacts();
  const deals = useContactDeals(contactId);
  const meetings = useContactMeetings(contactId, dealId);

  const list = contacts.data ?? [];
  const contact = list.find(c => c.id === contactId);
  const relErr = relationshipError(contactId, dealId, deals.data);
  const scopedDeals = (deals.data ?? []).filter(d => d.contactId === contactId);
  const deal = dealId && !relErr ? scopedDeals.find(d => d.id === dealId) ?? null : null;
  const busy = contacts.isFetching || deals.isFetching || meetings.isFetching;
  const refresh = () => { void contacts.refetch(); if (contactId) { void deals.refetch(); void meetings.refetch(); } };

  const head = (
    <div className="flex flex-wrap items-center gap-2">
      <FileText className="w-4 h-4 text-primary" />
      <h2 className="text-xs font-mono uppercase tracking-[0.18em] text-primary">Live sales example</h2>
      <span className="text-[10px] font-mono text-muted-foreground border border-border/50 px-1.5">READ-ONLY</span>
      {auth.status === "ready" && !contacts.isError && contacts.data && (
        <span className="text-[10px] font-mono text-muted-foreground" data-testid="text-example-contact-count">{list.length} real contact{list.length === 1 ? "" : "s"} in this session</span>
      )}
      <button onClick={refresh} disabled={auth.status !== "ready"} data-testid="button-example-refresh"
        className="ml-auto inline-flex items-center gap-1 px-2 py-1 border border-border/60 text-[11px] font-mono text-muted-foreground hover:text-primary disabled:opacity-40">
        <RefreshCw className={`w-3 h-3 ${busy ? "animate-spin" : ""}`} /> REFRESH
      </button>
    </div>
  );

  let body: React.ReactNode;
  if (auth.status !== "ready") {
    body = <p className="text-xs font-mono text-muted-foreground" data-testid="status-example-auth">Waiting for an authenticated CRM session. No example is shown without one.</p>;
  } else if (contacts.isLoading) {
    body = <div className="h-20 bg-muted/20 animate-pulse" data-testid="status-example-loading" />;
  } else if (contacts.isError) {
    body = <p role="alert" data-testid="status-example-error" className="text-xs font-mono text-red-400 flex items-center gap-2"><AlertCircle className="w-3.5 h-3.5" /> Could not load contacts. <button className="underline" onClick={() => void contacts.refetch()}>Retry</button></p>;
  } else if (!contactId) {
    body = list.length === 0
      ? <p className="text-xs text-muted-foreground" data-testid="status-example-empty">No contacts exist in this session yet. Add one on the Contacts page to see a live example.</p>
      : <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <span>Select a contact in the bridge above, or use the most recently updated one.</span>
          <button data-testid="button-example-use-first" onClick={() => setCtx({ contactId: list[0].id })}
            className="px-2 py-1 border border-primary/50 text-primary font-mono text-[11px] hover:bg-primary/10">
            USE {list[0].firstName} {list[0].lastName}
          </button>
        </div>;
  } else if (!contact) {
    body = <p role="alert" data-testid="status-example-missing" className="text-xs font-mono text-yellow-400">Contact #{contactId} is not available in this session. <button className="underline" onClick={() => setCtx({})}>Clear selection</button></p>;
  } else {
    const stageLabel = CONTACT_STAGE_LABEL[contact.stage] ?? contact.stage;
    const ms = meetings.data ?? [];
    const sorted = [...ms].sort((a, b) => b.heldAt.localeCompare(a.heldAt));
    const draftReady = !deals.isLoading && !meetings.isLoading &&
      !deals.isError && !meetings.isError && !relErr;
    const draft = draftReady ? buildLocalDraft({
      firstName: contact.firstName, company: contact.company ?? null, stageLabel,
      dealTitle: deal?.title ?? null,
      meetingCount: meetings.isError ? null : ms.length,
      lastMeeting: meetings.isError ? null : sorted[0] ?? null,
    }) : null;
    body = (
      <div className="grid gap-3 md:grid-cols-[minmax(0,1fr)_minmax(0,1.5fr)]">
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs" data-testid="example-facts">
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Contact</dt>
          <dd data-testid="text-example-contact">{contact.firstName} {contact.lastName}</dd>
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Company</dt>
          <dd data-testid="text-example-company">{contact.company || MISSING}</dd>
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Title</dt>
          <dd>{contact.title || MISSING}</dd>
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Stage</dt>
          <dd className="text-primary" data-testid="text-example-stage">{stageLabel}</dd>
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Opportunity</dt>
          <dd data-testid="text-example-deal">
            {deals.isLoading ? "loading" : deals.isError ? <span className="text-red-400">could not load</span>
              : relErr ? <span role="alert" className="text-red-400" data-testid="status-example-mismatch">{relErr}</span>
              : deal ? <>{deal.title} · {formatCurrency(deal.value)} · {deal.probability}% · {dealStatus(deal.stage)}{deal.closeDate ? ` · close ${new Date(deal.closeDate).toLocaleDateString()}` : ""}</>
              : scopedDeals.length ? <span className="text-muted-foreground">{scopedDeals.length} saved, none selected</span>
              : <span className="text-muted-foreground">none saved</span>}
          </dd>
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Meetings</dt>
          <dd data-testid="text-example-meetings">
            {meetings.isLoading ? "loading" : meetings.isError ? <span className="text-red-400">could not load</span>
              : ms.length ? <>{ms.length} logged{dealId ? " (this opportunity)" : ""}; latest {new Date(sorted[0].heldAt).toLocaleDateString()} · {sorted[0].title}</>
              : <span className="text-muted-foreground">none logged</span>}
          </dd>
          <dt className="font-mono text-[10px] uppercase text-muted-foreground">Fetched</dt>
          <dd className="font-mono text-[10px] text-muted-foreground" data-testid="text-example-freshness">
            contacts {fmtTime(contacts.dataUpdatedAt)} · opps {fmtTime(deals.dataUpdatedAt)} · meetings {fmtTime(meetings.dataUpdatedAt)}
          </dd>
        </dl>
        <div className="space-y-2">
          <div className="text-[10px] font-mono uppercase text-muted-foreground">Questions to confirm fit (not verified needs)</div>
          <ul className="text-xs list-disc pl-4 space-y-0.5 text-foreground/85">
            <li>Do they rely on manual calculations or spreadsheets a purpose-built tool could replace?</li>
            <li>Would a customer-controlled or offline environment matter to them?</li>
            <li>Who decides, and what timeline applies?</li>
          </ul>
          <div className="flex flex-wrap gap-1.5 text-[10px] font-mono">
            <span className="border border-amber-400/40 text-amber-300 px-1.5">LOCAL TEMPLATE · NOT AI-GENERATED</span>
            <span className="border border-border/60 text-muted-foreground px-1.5">UNSENT</span>
            <span className="border border-border/60 text-muted-foreground px-1.5">UNSAVED</span>
          </div>
          {draft ? (
            <pre key={`${scope}:${contactId}:${dealId ?? 0}`} data-testid="text-example-draft"
              className="whitespace-pre-wrap text-xs leading-relaxed bg-background/60 border border-border/50 p-3 font-sans text-foreground/90">{draft}</pre>
          ) : relErr ? (
            <p className="text-xs text-muted-foreground">Resolve the opportunity mismatch in the bridge above to see a draft.</p>
          ) : deals.isError || meetings.isError ? (
            <p role="alert" className="text-xs text-red-400">The live source could not be loaded. Refresh to verify opportunities and meetings before showing a draft.</p>
          ) : <div className="h-24 bg-muted/20 animate-pulse" />}
          <p className="text-[10px] text-muted-foreground">Draft is rebuilt from the facts at left and discarded on any selection or session change. Use the AI Brief link separately for a generated brief.</p>
        </div>
      </div>
    );
  }

  return (
    <section className="border border-border/50 bg-card/40 p-4 space-y-3" data-testid="panel-live-sales-example" aria-label="Live sales example">
      {head}
      {body}
    </section>
  );
}
