import { Link } from "wouter";
import { CalendarCheck } from "lucide-react";
import { useContactMeetings } from "@/components/ContactJourney";
import { journeyHref } from "@/lib/journey";

export default function ContactMeetingHistory({ contactId }: { contactId: number }) {
  const meetings = useContactMeetings(contactId, null);

  return (
    <section aria-label="Saved meeting history" className="border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
        <h2 className="flex items-center gap-2 font-semibold">
          <CalendarCheck className="size-4 text-primary" aria-hidden="true" /> Saved Meetings
        </h2>
        <Link href={journeyHref("/meetings", { contactId })} className="text-sm text-primary hover:underline">
          Open meeting log
        </Link>
      </div>
      <div className="px-4 py-3 text-sm">
        {meetings.isError ? (
          <p role="alert" className="text-red-400">Could not load meeting history.{" "}
            <button type="button" className="underline" onClick={() => void meetings.refetch()}>Retry meeting history</button>
          </p>
        ) : meetings.isLoading ? (
          <p role="status" className="text-muted-foreground">Loading saved meetings…</p>
        ) : !meetings.data ? (
          <p className="text-muted-foreground">Meeting history is unavailable.</p>
        ) : meetings.data.length === 0 ? (
          <p className="text-muted-foreground">No saved meetings for this contact yet.</p>
        ) : (
          <ul className="max-h-72 divide-y divide-border overflow-y-auto" aria-label="Saved meeting records" tabIndex={0}>
            {meetings.data.map(meeting => (
              <li key={meeting.id} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
                <Link href={`/meetings/${meeting.id}`} className="min-w-0 break-words text-primary hover:underline">{meeting.title}</Link>
                <time dateTime={meeting.heldAt} className="text-muted-foreground">{new Date(meeting.heldAt).toLocaleString()}</time>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
