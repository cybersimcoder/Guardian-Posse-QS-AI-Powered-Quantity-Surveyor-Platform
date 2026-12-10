import { useEffect, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { apiHeaders, getApiBase } from "@/lib/api";
import { localReceiptStatus, parseLocalSignedFleet, type LocalSignedFleet } from "@/lib/localSignedFleet";
import { mergeLocalReceiptFeed, type LocalReceiptFeed } from "@/lib/localReceiptFeed";
import { LocalHubAccountPanel } from "./LocalHubAccountPanel";
import { LocalLanDiscoveryPanel } from "./LocalLanDiscoveryPanel";
import { TelemetryWaveform } from "./TelemetryWaveform";

/** Same fleet pages, local owner-scoped receipt source; no HCC command authority. */
export function LocalHubFleetView({ title = "Fleet Live", embedded = false }: { title?: string; embedded?: boolean }) {
  const { userId, isSignedIn, apiSessionStatus } = useAuth();
  const [snapshot, setSnapshot] = useState<LocalSignedFleet | null>(null);
  const [snapshotOwner, setSnapshotOwner] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [revision, setRevision] = useState(0);
  const [feed, setFeed] = useState<LocalReceiptFeed | null>(null);
  useEffect(() => {
    setSnapshot(null); setError(null);
    if (!userId || !isSignedIn || apiSessionStatus !== "ready") { setLoading(false); return; }
    let active = true;
    let reading = false;
    let current: AbortController | null = null;
    async function read() {
      if (reading || !active) return;
      reading = true;
      const controller = new AbortController();
      current = controller;
      const deadline = window.setTimeout(() => controller.abort(), 15_000);
      setLoading(true);
      try {
        const response = await fetch(`${getApiBase()}/api/telemetry/hub-local/signed-fleet/mine`, {
          headers: apiHeaders(), credentials: "include", cache: "no-store", signal: controller.signal,
        });
        if (!response.ok) throw new Error(response.status === 401 || response.status === 403
          ? `Local fleet access denied (HTTP ${response.status}). Validate your local Hub session.`
          : `Local fleet unavailable (HTTP ${response.status}). Check the installed API, local database and Hub identity.`);
        const data = parseLocalSignedFleet(await response.json());
        if (!active || controller.signal.aborted) return;
        setSnapshotOwner(userId); setSnapshot(data); setNow(Date.now()); setError(null);
        setFeed(previous => mergeLocalReceiptFeed(previous, userId!, data));
      } catch (failure) {
        if (!active) return;
        setSnapshot(null);
        setError(controller.signal.aborted ? "Local fleet read timed out after 15 seconds. Reporting is unknown; the local feed will retry."
          : failure instanceof Error ? failure.message : "Local fleet request failed.");
      } finally {
        window.clearTimeout(deadline);
        reading = false;
        if (active) setLoading(false);
      }
    }
    void read();
    const poll = window.setInterval(() => { void read(); }, 10_000);
    const clock = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => { active = false; current?.abort(); window.clearInterval(poll); window.clearInterval(clock); };
  }, [userId, isSignedIn, apiSessionStatus, revision]);
  const snapshotFresh = snapshot && now >= Date.parse(snapshot.capturedAt) &&
    now - Date.parse(snapshot.capturedAt) <= snapshot.freshnessSeconds * 1000;
  const Container = embedded ? "section" : "main";
  const Heading = embedded ? "h2" : "h1";
  return <Container className={`${embedded ? "rounded-xl border border-white/15" : "min-h-screen"} bg-[#0A0F1E] p-4 text-white sm:p-6`}>
    <div className="mx-auto max-w-7xl space-y-5">
      <header><Heading className="text-2xl font-bold">{title}</Heading>
        <p className="mt-2 text-sm text-slate-300">Local Mac Hub · owner-scoped, Hub-accepted Ed25519 receipt evidence · refreshes every 10 seconds without cloud access</p>
      </header>
      {!embedded && <LocalHubAccountPanel collapseVerifiedRecovery />}
      {!embedded && <LocalLanDiscoveryPanel />}
      <p className="text-sm text-amber-200">Fleet evidence is separate from discovery. Network reachability, cached acknowledgments and an active key alone do not prove current reporting. No subnet sweeps, containment, missions or automatic registration are authorized by this view.</p>
      {isSignedIn && <button className="rounded border border-white/30 px-3 py-2 disabled:opacity-50" type="button" disabled={loading} onClick={() => setRevision(n => n + 1)}>Refresh local fleet</button>}
      {!isSignedIn && <p role="status">Local Hub sign-in is required to read fleet evidence.</p>}
      {loading && !snapshot && <p role="status">Reading local signed receipts…</p>}
      {error && <p className="rounded border border-red-400 p-3 text-red-200" role="alert">{error}</p>}
      {isSignedIn && apiSessionStatus === "ready" && snapshotOwner === userId && snapshot && <section aria-label="Local signed Pi fleet" className="space-y-3">
        <p>Hub: {snapshot.hub.hubId} · Snapshot: {new Date(snapshot.capturedAt).toLocaleString()}</p>
        {!snapshotFresh && <p role="alert" className="text-amber-200">Snapshot stale or future-dated. Current reporting is unknown.</p>}
        {snapshot.nodes.length === 0 ? <p>No signed Pi records are visible to this local owner. This does not prove the Pis are off or unenrolled elsewhere. Do not reinstall or re-enroll to populate this view.</p>
          : <div className="overflow-x-auto"><table className="w-full text-left text-sm">
            <thead><tr>{["Node record / signed role", "Receipt status", "Issued / received", "Signed node-reported facts", "Pi 1 source compression"].map(text => <th key={text} className="p-3">{text}</th>)}</tr></thead>
            <tbody>{snapshot.nodes.map(node => <tr key={`${node.nodeId}:${node.keyId}`} className="border-t border-white/15">
              <td className="p-3 break-all">{node.nodeId}<br />{node.role ?? "role unconfirmed"}<br /><span className="text-xs text-slate-400">Active signing key: {node.keyId}</span></td>
              <td className="p-3">{localReceiptStatus(node, snapshot, now)}</td>
              <td className="p-3">{node.lastIssuedAt ?? "no issue time"}<br />{node.lastReceivedAt ?? "no receipt time"}</td>
              <td className="p-3"><pre className="max-w-sm whitespace-pre-wrap break-all">{Object.keys(node.payload).length ? JSON.stringify(node.payload.health ?? node.payload, null, 2) : "No signed health measurements"}</pre></td>
               <td className="p-3"><pre className="max-w-sm whitespace-pre-wrap break-all">{node.payload.nucleusCompression
                 ? JSON.stringify(node.payload.nucleusCompression, null, 2)
                 : "No retained Pi 1 NC2 compression observation"}</pre></td>
            </tr>)}</tbody>
          </table></div>}
      </section>}
      <p className="text-xs text-slate-400">Pi 1 NC2 restoration is recomputed from retained signed telemetry. Check receipt freshness separately. Compression overhead can exceed savings; this is not hardware attestation or VeriGate approval. Old receipts without NC2 remain readable.</p>
      {isSignedIn && apiSessionStatus === "ready" && <section aria-label="Local Pi receipt feed" className="rounded-xl border border-white/15 p-4 space-y-3">
        <h2 className="text-lg font-semibold">Local Pi receipt feed</h2>
        <p className="text-xs text-slate-400">Read-only observations of the latest accepted receipt per node, polled from this Hub every 10 seconds. At most 50 distinct receipts are kept in this browser session. Intermediate receipts between polls may be absent; this is not the complete audit journal. Historical entries do not establish current reporting.</p>
        <TelemetryWaveform key={`${userId}:${feed?.hubId ?? ""}`} sampled
          transport={!error && snapshotFresh ? "polling" : "disconnected"}
          samples={feed && feed.owner === userId ? feed.observations.map(item => ({
            id: `${item.keyId}:${item.receiptHash}`, nodeId: item.nodeId, receivedAt: item.lastReceivedAt ?? "",
          })) : []} />
        <p role="status">{error ? "Local source unavailable — reporting unknown; retained observations below are historical."
          : loading ? "Reading local receipt source…" : snapshotFresh ? "Local source refreshed. Check each node’s receipt freshness above."
          : "No current local snapshot — reporting unknown."}</p>
        <ol role="log" aria-label="Observed local Pi receipts" aria-live="polite" aria-relevant="additions" className="max-h-80 overflow-y-auto space-y-2">
          {feed && feed.owner === userId && feed.observations.map(item => <li key={`${item.nodeId}:${item.keyId}:${item.receiptHash}`} className="rounded border border-white/10 p-3 text-xs">
            <p>{item.nodeId} · {item.role ?? "role unconfirmed"} · Hub received {item.lastReceivedAt}</p>
            <p className="break-all font-mono text-slate-400">Receipt: {item.receiptHash}</p>
          </li>)}
        </ol>
        {(!feed || feed.owner !== userId || feed.observations.length === 0) && <p className="text-sm text-slate-400">No verified receipt observations in this session. Confirm the existing Pi agent and local Hub connection; do not reinstall or enroll a second identity just to populate this feed.</p>}
      </section>}
      <p className="text-xs text-slate-400">Source: this Mac Hub’s local verified-receipt database, scoped to the verified operator identity. Role comes from signed receipt data. No claim of LAN adjacency, physical location, calibrated health measurements or effective enforcement.</p>
    </div>
  </Container>;
}