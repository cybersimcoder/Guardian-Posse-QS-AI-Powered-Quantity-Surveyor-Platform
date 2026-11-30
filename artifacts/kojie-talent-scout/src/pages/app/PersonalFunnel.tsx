import { useEffect, useState } from "react";
import { Link } from "wouter";
import { getGetMyRecruitingFunnelRecordsUrl, type RecruitingPersonalFunnelRecords } from "@workspace/api-client-react";
import { AppLayout } from "@/components/layout/AppLayout";
import { useSession } from "@/lib/auth";
import { personalFunnelViews, personalFunnelPath, isPersonalFunnelView } from "@/lib/personalFunnelViews";

type Snapshot = { owner: string; token: string; view: string; data: RecruitingPersonalFunnelRecords };

/** Read-only drilldown. Neither opening a row nor refreshing grants approval/send authority. */
export default function PersonalFunnel({ view }: { view: string }) {
  const session = useSession();
  const owner = session?.email.toLowerCase() ?? "";
  const token = session?.token ?? "";
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [failed, setFailed] = useState("");
  const [retry, setRetry] = useState(0);
  const valid = isPersonalFunnelView(view);
  const config = valid ? personalFunnelViews[view] : null;
  const key = JSON.stringify([owner, token, view]);
  const data = snapshot?.owner === owner && snapshot.token === token && snapshot.view === view ? snapshot.data : null;

  useEffect(() => {
    document.title = `${config?.label ?? "Personal recruiting records"} | Jacob Talent Scout`;
  }, [config]);

  useEffect(() => {
    if (!token || !valid) return;
    let cancelled = false;
    let poll: ReturnType<typeof setTimeout>;
    let active: AbortController | undefined;
    const load = async () => {
      const controller = new AbortController();
      active = controller;
      const timeout = setTimeout(() => controller.abort(), 10_000);
      try {
        const response = await fetch(getGetMyRecruitingFunnelRecordsUrl(view), {
          headers: { Authorization: `Bearer ${token}` }, cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw Error("Records unavailable");
        const body: RecruitingPersonalFunnelRecords = await response.json();
        if (body.scope !== "personal" || body.view !== view || !Array.isArray(body.records)
          || !Number.isSafeInteger(body.total) || body.total !== body.records.length
          || !Number.isFinite(Date.parse(body.capturedAt))
          || Date.parse(body.capturedAt) < Date.now() - 60_000 || Date.parse(body.capturedAt) > Date.now() + 10_000
          || !body.records.every(row => Number.isSafeInteger(row.id) && typeof row.title === "string" && typeof row.status === "string"
            && ["job", "scout", "message"].includes(row.kind))) throw Error("Invalid record snapshot");
        if (!cancelled) { setSnapshot({ owner, token, view, data: body }); setFailed(""); }
      } catch {
        // Do not retain private rows on denied/failed refreshes or pretend they are zero.
        if (!cancelled) { setSnapshot(null); setFailed(key); }
      } finally {
        clearTimeout(timeout);
        if (!cancelled) poll = setTimeout(load, 30_000);
      }
    };
    void load();
    return () => { cancelled = true; clearTimeout(poll); active?.abort(); };
  }, [owner, token, view, valid, key, retry]);

  return <AppLayout>
    <h1 className="text-3xl font-display font-bold mb-3">{config?.label ?? "Unknown personal view"}</h1>
    <nav className="flex gap-3 flex-wrap mb-4" aria-label="Personal record views">
      {Object.entries(personalFunnelViews).map(([name, item]) => isPersonalFunnelView(name) &&
        <Link key={name} href={personalFunnelPath(name)} aria-current={view === name ? "page" : undefined} className="text-sm underline">{item.label}</Link>)}
    </nav>
    {config && <p className="text-sm text-muted-foreground mb-3">{config.definition} All retained history, no date cutoff; boot demos excluded.
      Message rows require both scout and contact ownership, including retained messages under paused or archived scouts.
      Read-only: approvals, sending and history are unchanged. These counts must not be added together.</p>}
    {!valid ? <p role="alert">Choose a personal record view above.</p> : !token ? <p role="alert">Sign in to view your personal records.</p>
      : failed === key ? <p role="alert">Personal records unavailable. <button className="underline" onClick={() => setRetry(n => n + 1)}>Retry records</button></p>
      : !data ? <p role="status">Loading personal records…</p>
      : <>
        <p role="status" className="mb-4">{data.total} records · captured {new Date(data.capturedAt).toLocaleTimeString()} · refresh every 30s.
          Counts can change after navigation.</p>
        {data.total === 0 ? <p>No records match this personal count.</p>
          : <ul aria-label="Matching personal records" className="space-y-3">
            {data.records.map(row => <li key={`${row.kind}:${row.id}`} className="rounded-lg border border-border p-4">
              <h2 className="font-semibold">{row.title}</h2>
              <p className="text-sm text-muted-foreground">{row.kind} #{row.id} · status: {row.status}
                {row.moderationStatus && ` · moderation: ${row.moderationStatus}`}
                {row.scoutId != null && ` · scout #${row.scoutId}`}
                {row.contactId != null && ` · contact #${row.contactId}`}</p>
              {row.sentAt && <p className="text-sm">Recorded send time: {row.sentAt}</p>}
              {row.approvedBy && <p className="text-sm">Approved by: {row.approvedBy}</p>}
              <details className="mt-2"><summary>Open record content</summary>
                <p className="whitespace-pre-wrap break-words mt-2">{row.body ?? "No content recorded."}</p>
              </details>
              {row.scoutId != null && <Link className="text-sm underline" href={`/app/scouts/${row.scoutId}`}>Open scout workspace</Link>}
            </li>)}
          </ul>}
      </>}
  </AppLayout>;
}
