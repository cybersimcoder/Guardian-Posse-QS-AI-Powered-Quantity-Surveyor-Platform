import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { API_BASE } from "@/lib/api";

type OfficePi = {
  nodeId: string;
  status: "unconfirmed" | "stale" | "reporting";
  lastVerifiedAt: string | null;
  receiptHash: string | null;
  capturedAt: string;
  freshnessSeconds: number;
};

async function requestPi(homeId: string, getToken: () => Promise<string | null>, method = "GET", nodeId?: string): Promise<{ pi: OfficePi | null; candidates: string[] }> {
  const token = await getToken();
  const response = await fetch(`${API_BASE}hns/office/${encodeURIComponent(homeId)}/pi`, {
    method,
    credentials: "include",
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(nodeId ? { "Content-Type": "application/json" } : {}) },
    body: nodeId ? JSON.stringify({ nodeId }) : undefined,
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || data?.ok !== true) throw new Error(data?.error || `Office Pi request failed (${response.status})`);
  const candidates = data.candidates === undefined ? [] : data.candidates;
  if (!Array.isArray(candidates) || !candidates.every((candidate: unknown) => typeof candidate === "string" && /^[A-Za-z0-9._:-]{2,128}$/.test(candidate))) {
    throw new Error("Invalid office Pi candidates");
  }
  if (data.pi !== null && (!data.pi || typeof data.pi.nodeId !== "string" || !["unconfirmed", "stale", "reporting"].includes(data.pi.status)
    || typeof data.pi.capturedAt !== "string" || typeof data.pi.freshnessSeconds !== "number")) {
    throw new Error("Invalid office Pi response");
  }
  return { pi: data.pi as OfficePi | null, candidates };
}

export default function OfficePiLink({ homeId }: { homeId: string }) {
  const { getToken } = useAuth();
  const [pi, setPi] = useState<OfficePi | null>(null);
  const [candidates, setCandidates] = useState<string[]>([]);
  const [nodeId, setNodeId] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    let active = true;
    setPi(null); setCandidates([]); setNodeId(""); setError(""); setLoading(true);
    const poll = async () => {
      try {
        const result = await requestPi(homeId, getToken);
        if (active) {
          setNow(Date.now());
          setPi(result.pi); setCandidates(result.candidates);
          setNodeId(current => current || result.pi?.nodeId || "");
          setError("");
        }
      } catch (e) {
        if (active) { setPi(null); setCandidates([]); setError(e instanceof Error ? e.message : "Office Pi status unavailable"); }
      } finally { if (active) setLoading(false); }
    };
    void poll();
    const refresh = window.setInterval(() => { void poll(); }, 30_000);
    const clock = window.setInterval(() => setNow(Date.now()), 1_000);
    return () => { active = false; window.clearInterval(refresh); window.clearInterval(clock); };
  }, [homeId, getToken]);

  async function update(method: "PUT" | "DELETE") {
    if (busy) return;
    setBusy(true); setError("");
    try {
      const result = await requestPi(homeId, getToken, method, method === "PUT" ? nodeId.trim() : undefined);
      setNow(Date.now());
      setPi(result.pi);
      setCandidates(result.candidates);
      setNodeId(result.pi?.nodeId ?? "");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not update office Pi link");
    } finally { setBusy(false); }
  }

  const snapshotTime = pi ? Date.parse(pi.capturedAt) : NaN;
  const stillFresh = pi?.status === "reporting" && Number.isFinite(snapshotTime)
    && now >= snapshotTime && now - snapshotTime <= pi.freshnessSeconds * 1000;
  const status = pi?.status === "reporting" && !stillFresh ? "stale" : pi?.status;
  return <section aria-label="Office Sovereign Pi" className="rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-4 sm:p-5">
    <h3 className="text-sm font-semibold">Sovereign Pi · this office</h3>
    <p className="mt-1 text-xs text-muted-foreground">Link a signed Node ID from Pi Fleet. Reporting requires a verified receipt from that active Sovereign Pi key claiming this exact Home ID. Neither the link nor that signed claim independently proves physical location or Hub connectivity.</p>
    <div className="mt-3 flex flex-col gap-2 sm:flex-row">
      <input aria-label="Sovereign Pi signed Node ID" data-testid="input-office-pi-node" className="min-w-0 flex-1 rounded-lg border border-border/50 bg-background/70 px-3 py-2 text-sm" value={nodeId} onChange={event => setNodeId(event.target.value)} placeholder="Signed Node ID (not a 192.168 address)" maxLength={128} />
      <button data-testid="button-link-office-pi" type="button" disabled={busy || loading || !/^[A-Za-z0-9._:-]{2,128}$/.test(nodeId.trim())}
        onClick={() => void update("PUT")} className="rounded-lg bg-cyan-500 px-4 py-2 text-xs font-bold text-slate-950 disabled:opacity-40">Save link</button>
      {pi && <button data-testid="button-unlink-office-pi" type="button" disabled={busy} onClick={() => void update("DELETE")} className="rounded-lg border border-border/50 px-4 py-2 text-xs disabled:opacity-40">Remove link</button>}
    </div>
    {!loading && !error && candidates.length > 0 && <div className="mt-3 text-xs">
      <span className="text-muted-foreground">Signed Sovereign Pi IDs claiming this Home ID: </span>
      {candidates.map(candidate => <button key={candidate} type="button" onClick={() => setNodeId(candidate)} className="mr-2 mt-1 rounded border border-cyan-500/40 px-2 py-1 font-mono text-cyan-200 hover:bg-cyan-500/10">{candidate}</button>)}
    </div>}
    {!loading && !error && candidates.length === 0 && <p className="mt-2 text-xs text-muted-foreground">No signed Sovereign Pi ID claims this Home ID yet. Check Pi Fleet for an enrolled ID; the Pi must include this Home ID in its signed receipt before office reporting can be confirmed.</p>}
    { /^[A-Za-z0-9._:-]{2,128}$/.test(homeId) &&
      <p className="mt-3 text-xs text-muted-foreground">On the physical Sovereign Pi, after installing the signed fleet agent, set its office claim locally and restart it (no router settings change):
        <code className="mt-1 block break-all rounded bg-background/70 p-2 text-cyan-200">sudo pi-fleet-agent set-home-id {homeId} &amp;&amp; sudo systemctl restart pi-fleet-agent.service</code>
        Check the saved ID with <code>sudo pi-fleet-agent identity-status</code>. This does not automatically install the updated agent on your Pi.
      </p>}
    {loading && <p role="status" className="mt-3 text-xs">Checking signed office evidence…</p>}
    {error && <p role="alert" className="mt-3 text-xs text-amber-300">{error}. Reporting status is unknown.</p>}
    {!loading && !error && <div data-testid="status-office-pi" className="mt-3 text-xs">
      {!pi ? "No Pi linked to this office." : status === "reporting"
        ? `Signed Pi reports Home ID ${homeId} · ${pi.nodeId} · verified ${new Date(pi.lastVerifiedAt!).toLocaleString()} · receipt ${pi.receiptHash}`
        : status === "stale" ? `${pi.nodeId} · signed office receipt is stale; not currently reporting.`
          : `${pi.nodeId} · link saved, but no verified Sovereign Pi receipt carries this Home ID. Office reporting is unconfirmed.`}
    </div>}
  </section>;
}