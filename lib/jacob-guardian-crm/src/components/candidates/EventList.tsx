import type { CrmCandidateEvent } from "@workspace/api-client-react";

const HIDDEN = /body|content|text|file|bytes|html|token/i;
const fmt = (s: string | null) => (s && !Number.isNaN(Date.parse(s)) ? new Date(s).toLocaleString() : "unknown");

export function eventMeta(details: Record<string, unknown>): [string, string][] {
  return Object.entries(details ?? {})
    .filter(([k, v]) => k !== "notes" && (!HIDDEN.test(k) || k === "filename" || k === "resumeFilename") && (typeof v === "string" || typeof v === "number" || typeof v === "boolean") && String(v).length <= 160)
    .slice(0, 8).map(([k, v]) => [k.replace(/([A-Z_])/g, " $1").replace(/_/g, "").trim().toLowerCase(), String(v)]);
}

export function EventList({ events }: { events: CrmCandidateEvent[] }) {
  if (events.length === 0) return <p className="border border-dashed border-border p-4 text-xs font-mono text-muted-foreground" data-testid="text-no-events">No history has been recorded for this candidate yet.</p>;
  return (
    <ol className="space-y-3" data-testid="list-events">
      {events.map((e) => (
        <li key={e.id} className="border-l-2 border-primary/40 bg-card/40 p-3" data-testid={`event-${e.id}`}>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="text-sm font-medium">{e.title}</span>
            <span className="text-[10px] font-mono uppercase text-muted-foreground">{e.kind.replace(/_/g, " ")}</span>
          </div>
          {e.notes && <p className="mt-1 whitespace-pre-wrap text-sm">{e.notes}</p>}
          <dl className="mt-2 grid gap-x-4 gap-y-1 text-[11px] font-mono text-muted-foreground sm:grid-cols-2">
            <div>Source record date: {fmt(e.occurredAt)}</div>
            <div>Recorded: {fmt(e.recordedAt)}</div>
            <div>Source: {e.sourceType}{e.sourceId ? ` #${e.sourceId}` : ""}</div>
            {e.actorEmail && <div>By: {e.actorEmail}</div>}
            {eventMeta(e.details).map(([k, v]) => <div key={k}>{k}: {v}</div>)}
          </dl>
        </li>
      ))}
    </ol>
  );
}
