import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, ArrowDown, Check, Clock3, FileCheck2, Link2Off, RefreshCw, ShieldAlert } from "lucide-react";
import { clearOtherGovernanceOwners, fetchGovernanceChain, filterGovernanceEvents, governanceQueryKey, hasQualifiedSignedEvidence, isHistoricalCampaignAuthorization, snapshotFreshness, type ChainIdentifier, type GovernanceChain, type GovernanceEvent } from "./governanceChain";

interface Props {
  getToken: () => Promise<string | null>;
  enabled: boolean;
  ownerSubject: string | null;
}

const steps = [
  { name: "Intent", need: "What the owner intended to achieve", state: "Not established" },
  { name: "Requirement / regulation", need: "A validated link to the applicable obligation", state: "Not established" },
  { name: "Policy", need: "The policy applied to that obligation", state: "Not established" },
  { name: "Approval", need: "An authorized human or governed approval", state: "Not established" },
  { name: "Action", need: "Proof of the action or physical outcome", state: "Not established" },
  { name: "Signed evidence", need: "A signed, traceable receipt for the relevant action", state: "Not established" },
  { name: "Hub visibility", need: "Physical/local Hub observation, distinct from this owner API projection", state: "Not established" },
] as const;

function label(value: string): string {
  return value.replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
}

function kind(event: GovernanceEvent): string {
  const source = `${event.sourceClass} ${event.stage}`.toLowerCase();
  if (/governor/.test(source)) return "Governor receipt";
  if (/campaign/.test(source) && /authoriz/.test(source)) return "Pi2 campaign authorization";
  if (/campaign/.test(source) && /(evidence|receipt|sign)/.test(source)) return "Pi2 campaign signed evidence";
  if (/(pi|device|node)/.test(source) && /(receipt|sign)/.test(source)) return "Pi signed receipt";
  return label(event.sourceClass);
}

function Proof({ name, value }: { name: string; value?: string | number | null }) {
  if (value == null || value === "") return null;
  return <div className="min-w-0 text-[11px] leading-relaxed">
    <span className="text-muted-foreground">{name} </span>
    <code className="break-all text-foreground/90">{String(value)}</code>
  </div>;
}

function EventRow({ event, index }: { event: GovernanceEvent; index: number }) {
  const refs = [...(event.requirementRefs ?? []), ...(event.regulationRefs ?? [])];
  const historical = isHistoricalCampaignAuthorization(event);
  return (
    <li data-testid={`row-governance-event-${index}`} className="relative border-l border-cyan-500/30 pb-7 pl-6 last:pb-0">
      <span className="absolute -left-[5px] top-1 h-[9px] w-[9px] rounded-full border border-cyan-400 bg-background" aria-hidden="true" />
      <article className="min-w-0 rounded-xl border border-border/40 bg-background/40 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="text-sm font-semibold text-foreground">{kind(event)}</h4>
            <p className="mt-0.5 text-xs text-muted-foreground">Stage: {label(event.stage)} · Source: {label(event.sourceClass)}</p>
          </div>
          <time dateTime={event.recordedAt} className="font-mono text-[10px] text-cyan-200">
            {new Date(event.recordedAt).toLocaleString()}
          </time>
        </div>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="rounded-md border border-cyan-500/25 bg-cyan-500/10 px-2 py-1 text-[10px] font-medium text-cyan-200">
            {historical ? "Historical authorization record" : "Verification reported by source"}: {label(event.trust)}
          </span>
          {historical && <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">Campaign {label(event.stage)} · not active authorization</span>}
          {event.roleReported && <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">Claim · device-reported role: {label(event.roleReported)}</span>}
          <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">Unmapped</span>
          {refs.length > 0 && <span className="rounded-md border border-amber-500/25 bg-amber-500/10 px-2 py-1 text-[10px] text-amber-200">Claim · client-reported refs · unvalidated</span>}
        </div>
        <div className="mt-3 grid gap-x-5 gap-y-1 border-t border-border/30 pt-3 sm:grid-cols-2">
          <Proof name="Record" value={event.recordId} />
          <Proof name="API nodeId (public scope not verified)" value={event.nodeId} />
          <Proof name="Owner-scoped node ID" value={event.scopedNodeId} />
          <Proof name="Public node ID" value={event.publicNodeId} />
          <Proof name="Key" value={event.keyId} />
          <Proof name="Receipt hash" value={event.receiptHash} />
          <Proof name="Campaign" value={event.campaignId} />
          <Proof name="Project" value={event.projectId} />
          <Proof name="Proposal" value={event.proposalId} />
          <Proof name="Device reported" value={event.reportedAt ? new Date(event.reportedAt).toLocaleString() : undefined} />
          <Proof name="Requirement refs (claimed)" value={event.requirementRefs?.join(", ")} />
          <Proof name="Regulation refs (claimed)" value={event.regulationRefs?.join(", ")} />
          <Proof name="Outcome (source)" value={event.outcome ?? undefined} />
          <Proof name="Action (source)" value={event.action ?? undefined} />
          <Proof name="Agent" value={event.agentId ?? undefined} />
          <Proof name="Tool" value={event.toolId ?? undefined} />
          <Proof name="Policy digest" value={event.policyDigest ?? undefined} />
          <Proof name="Policy version" value={event.policyVersion ?? undefined} />
          <Proof name="Payload hash" value={event.payloadHash ?? undefined} />
          <Proof name="Predecessor hash" value={event.predecessorHash ?? undefined} />
        </div>
      </article>
    </li>
  );
}

function StageChecklist({ chain }: { chain?: GovernanceChain }) {
  const receiptPresent = hasQualifiedSignedEvidence(chain?.events ?? []);
  return (
    <ol className="mt-5 grid gap-2 sm:grid-cols-2" data-testid="list-governance-stages">
      {steps.map((step, index) => {
        const observed = index === 5 && receiptPresent;
        return (
          <li key={step.name} className="flex gap-3 rounded-lg border border-border/35 bg-background/35 p-3">
            <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-mono ${observed ? "border-cyan-400/50 text-cyan-200" : "border-amber-500/40 text-amber-200"}`}>
              {observed ? <Check className="h-3.5 w-3.5" /> : String(index + 1).padStart(2, "0")}
            </span>
            <div className="min-w-0">
              <h4 className="text-xs font-semibold">{step.name}</h4>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{step.need}</p>
              <p className={`mt-2 text-[11px] font-semibold ${observed ? "text-cyan-200" : "text-amber-200"}`}>
                {!chain ? "Unknown · owner API read unavailable" :
                  observed ? "Qualified signed source observed · action link not established" :
                  index === 6 ? "Owner API projection available · local Hub observation not established" : step.state}
              </p>
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function GovernanceBaselinePanel({ getToken, enabled, ownerSubject }: Props) {
  const qc = useQueryClient();
  const [now, setNow] = useState(() => Date.now());
  const [sourceClass, setSourceClass] = useState("");
  const [identifierField, setIdentifierField] = useState<ChainIdentifier>("nodeId");
  const [identifier, setIdentifier] = useState("");
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    clearOtherGovernanceOwners(qc, enabled ? ownerSubject : null);
    setSourceClass("");
    setIdentifier("");
  }, [qc, ownerSubject, enabled]);
  const { data, isLoading, error, refetch, isFetching } = useQuery({
    queryKey: governanceQueryKey(ownerSubject ?? "no-verified-owner"),
    queryFn: () => fetchGovernanceChain(getToken),
    enabled: enabled && Boolean(ownerSubject),
    retry: false,
    refetchInterval: 30_000,
  });
  const visibleData = enabled && ownerSubject && !error ? data : undefined;
  const freshness = visibleData ? snapshotFreshness(visibleData, now) : "unknown";
  const allEvents = visibleData?.events ?? [];
  const sources = [...new Set(allEvents.map(event => event.sourceClass))].sort();
  const events = filterGovernanceEvents(allEvents, sourceClass, identifierField, identifier)
    .slice().sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));
  return (
    <section aria-labelledby="governance-baseline-title" className="overflow-hidden rounded-2xl border border-cyan-500/25 bg-card/50">
      <div className="border-b border-border/40 bg-cyan-500/[0.055] p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="mb-2 font-mono text-[10px] uppercase tracking-[0.2em] text-cyan-300">Owner-scoped / Evidence baseline</p>
            <h2 id="governance-baseline-title" className="text-xl font-bold tracking-tight sm:text-2xl">From intent to proof</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Follow what is visible from Hub to Pis and Edge. A receipt is one piece of evidence, not approval, an AI decision, a physical install, a Pi1 operator assignment, or cybersecurity monitoring proof.
            </p>
          </div>
          <button data-testid="button-refresh-governance" type="button" disabled={!enabled || !ownerSubject || isFetching} onClick={() => void refetch()} className="inline-flex items-center gap-2 rounded-lg border border-cyan-500/35 px-3 py-2 text-xs font-semibold text-cyan-200 transition-colors hover:bg-cyan-500/10 disabled:opacity-50">
            <RefreshCw className="h-3.5 w-3.5" /> Refresh evidence
          </button>
        </div>
        {visibleData && <div data-testid="status-governance-freshness" className="mt-4 flex flex-wrap items-center gap-2 text-[11px]">
          <Clock3 className="h-3.5 w-3.5 text-cyan-300" />
          <span className={freshness === "current" ? "text-cyan-200" : "text-amber-200"}>
            {freshness === "current" ? "Current API snapshot" : freshness === "stale" ? "Stale API snapshot" : "Snapshot time uncertain"}
          </span>
          <span className="text-muted-foreground">Captured {new Date(visibleData.capturedAt).toLocaleString()} · freshness window {visibleData.freshnessSeconds}s</span>
        </div>}
      </div>

      <div className="p-5 sm:p-6">
        <div className="flex items-center gap-2"><FileCheck2 className="h-4 w-4 text-cyan-300" /><h3 className="text-sm font-bold">Evidence checklist</h3></div>
        <p className="mt-1 text-xs text-muted-foreground">Only qualifying Pi/Pi2 signed-source trust counts as signed evidence. Governor hash-chain receipts are not signatures. No stage below is a completed end-to-end governance chain.</p>
        <StageChecklist chain={visibleData} />

        <div className="mt-8 grid gap-3 sm:grid-cols-2">
          {["Edge AI", "gpcybersecurity monitoring"].map(name => {
            const related = visibleData?.gaps.filter(g => g.sourceClass.toLowerCase().includes(name === "Edge AI" ? "edge" : "cyber")) ?? [];
            return <div key={name} className="rounded-xl border border-amber-500/25 bg-amber-500/[0.035] p-4">
              <div className="flex items-start gap-2"><Link2Off className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" /><div>
                <h4 className="text-sm font-semibold">{name}</h4>
                <p className="mt-1 text-xs font-semibold text-amber-200">{!visibleData ? "Status unknown · owner evidence feed unavailable" : "Unavailable · not integrated into this evidence chain"}</p>
              </div></div>
              {related.map((gap, i) => <p key={`${gap.sourceClass}-${i}`} className="mt-3 break-words border-t border-amber-500/20 pt-2 text-[11px] text-muted-foreground">
                {gap.detail} <span className="block mt-1 font-mono">Transport: {label(gap.transportStatus)} · Provenance: {label(gap.provenanceStatus)}</span>
              </p>)}
            </div>;
          })}
        </div>
        {visibleData && visibleData.gaps.filter(g => !/edge|cyber/i.test(g.sourceClass)).length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-500/25 p-4">
            <h4 className="text-xs font-semibold text-amber-200">Other reported integration gaps</h4>
            {visibleData.gaps.filter(g => !/edge|cyber/i.test(g.sourceClass)).map((gap, i) => <p key={`${gap.sourceClass}-${i}`} className="mt-2 break-words text-[11px] text-muted-foreground">
              {label(gap.sourceClass)} · {gap.detail} · Transport: {label(gap.transportStatus)} · Provenance: {label(gap.provenanceStatus)}
            </p>)}
          </div>
        )}

        <div className="mt-8 border-t border-border/40 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2"><ArrowDown className="h-4 w-4 text-cyan-300" /><h3 className="text-sm font-bold">Chronological evidence feed</h3></div>
            {visibleData && <span className="font-mono text-[10px] text-muted-foreground">{events.length} of {allEvents.length} owner-scoped records · newest first</span>}
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Source trust is reported by the API; references remain client-reported and unmapped. A shared timestamp, name, or ID across sources does not establish a linked chain.</p>
          {visibleData && allEvents.length > 0 && <div className="mt-4 grid gap-2 rounded-xl border border-border/35 bg-background/30 p-3 sm:grid-cols-[1fr_1fr_1.5fr]">
            <label className="text-[11px] text-muted-foreground">Source
              <select data-testid="select-governance-source" value={sourceClass} onChange={e => { setSourceClass(e.target.value); setIdentifier(""); }} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground">
                <option value="">All sources</option>
                {sources.map(source => <option key={source} value={source}>{label(source)}</option>)}
              </select>
            </label>
            <label className="text-[11px] text-muted-foreground">Identifier field
              <select data-testid="select-governance-identifier-field" value={identifierField} onChange={e => setIdentifierField(e.target.value as ChainIdentifier)} disabled={!sourceClass} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground disabled:opacity-50">
                <option value="nodeId">API nodeId (scope not verified)</option><option value="scopedNodeId">Owner-scoped node ID</option><option value="publicNodeId">Public node ID</option><option value="campaignId">Campaign ID</option><option value="proposalId">Proposal ID</option>
              </select>
            </label>
            <label className="text-[11px] text-muted-foreground">Exact identifier within source
              <input data-testid="input-governance-identifier" value={identifier} onChange={e => setIdentifier(e.target.value)} disabled={!sourceClass} placeholder={sourceClass ? "Enter exact ID" : "Select a source first"} className="mt-1 w-full rounded-md border border-border bg-background px-2 py-2 text-xs text-foreground placeholder:text-muted-foreground/70 disabled:opacity-50" />
            </label>
          </div>}
          {!enabled || !ownerSubject || isLoading ? (
            <div role="status" data-testid="status-governance-loading" className="mt-5 space-y-3" aria-label="Loading governance evidence">
              <div className="h-20 animate-pulse rounded-xl bg-muted/40" /><div className="h-20 animate-pulse rounded-xl bg-muted/25" />
            </div>
          ) : error ? (
            <div role="alert" data-testid="status-governance-error" className="mt-5 flex gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-300" /><div><strong>Evidence feed unavailable.</strong><p className="mt-1 text-xs text-muted-foreground">No conclusion can be drawn from this read. {error instanceof Error ? error.message : "Please retry."}</p>
              <button data-testid="button-retry-governance" onClick={() => void refetch()} className="mt-2 text-xs font-semibold text-cyan-200 underline underline-offset-4">Retry read</button></div>
            </div>
          ) : !allEvents.length ? (
            <div data-testid="status-governance-empty" className="mt-5 flex gap-3 rounded-xl border border-dashed border-border/50 p-5">
              <ShieldAlert className="h-5 w-5 shrink-0 text-amber-300" /><div><p className="text-sm font-semibold">No governance events in this owner-scoped response</p><p className="mt-1 text-xs text-muted-foreground">No signed Pi, campaign, or Governor evidence is visible here. This does not establish that an action did or did not happen.</p></div>
            </div>
          ) : !events.length ? (
            <p data-testid="status-governance-filter-empty" className="mt-5 rounded-xl border border-dashed border-border/50 p-5 text-sm text-muted-foreground">No exact matches within this source. This filter does not infer links to other sources.</p>
          ) : <ol className="mt-5" data-testid="list-governance-events">{events.map((event, index) => <EventRow key={`${event.sourceClass}-${event.recordId}-${index}`} event={event} index={index} />)}</ol>}
        </div>
      </div>
    </section>
  );
}