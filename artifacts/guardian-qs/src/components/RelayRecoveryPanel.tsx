import { useEffect, useRef, useState } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";

type Status = { connected: boolean; persistence: { status: string; reason: string }; heartbeat: { state: string; lastAcknowledgedAt: string | null; reason: string }; delivery?: { available: boolean; states?: Record<string, number> } };
export function RelayRecoveryPanel({ token }: { token: string | null }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [approved, setApproved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => {
    const abort = new AbortController(); controller.current = abort;
    setStatus(null); setApproved(false); setBusy(false); setError("");
    if (!token) return () => abort.abort();
    let reading = false;
    const read = async () => {
      if (reading) return; reading = true;
      try {
        const response = await fetch(`${getApiBase()}/api/vgs/spiderclaw-v2/relay`, { headers: apiHeaders(), credentials: "include", signal: abort.signal });
        const data = await response.json();
        if (!response.ok || typeof data.connected !== "boolean" || !data.persistence || !data.heartbeat) throw new Error("Relay status requires administrator access and an available backend.");
        if (!abort.signal.aborted) { setStatus(data); setError(""); }
      } catch (e) { if (!abort.signal.aborted) { setStatus(null); setError(e instanceof Error ? e.message : "Relay status unavailable."); } }
      finally { reading = false; }
    };
    void read(); const timer = setInterval(() => void read(), 15_000);
    return () => { abort.abort(); clearInterval(timer); };
  }, [token]);
  const recover = async () => {
    const abort = controller.current;
    if (!approved || busy || !abort || abort.signal.aborted) return;
    setBusy(true); setError("");
    try {
      const response = await fetch(`${getApiBase()}/api/vgs/spiderclaw-v2/relay/recover`, {
        method: "POST", credentials: "include", headers: apiHeaders(), signal: abort.signal, body: JSON.stringify({ approved: true }),
      });
      const data = await response.json();
      if (abort.signal.aborted) return;
      if (typeof data.connected === "boolean" && data.persistence && data.heartbeat) setStatus(data);
      if (!response.ok) setError(data.error ?? "Recovery did not establish an acknowledged heartbeat. Existing identity was preserved.");
    } catch { if (!abort.signal.aborted) setError("Recovery request interrupted; refresh status before retrying."); }
    finally { if (!abort.signal.aborted) { setBusy(false); setApproved(false); } }
  };
  if (!token) return null;
  return <section aria-label="Relay connection recovery" className="mt-4 rounded-lg border border-slate-700 p-4 text-sm text-slate-300">
    <h3 className="font-semibold text-slate-100">Relay connection recovery</h3>
    {status && <div className="mt-2 space-y-1">
      <p>Connection: <strong>{status.connected ? "Recent acknowledged heartbeat" : "Not currently verified"}</strong></p>
      <p>Encrypted persistence: {status.persistence.status}</p>
      <p>{status.persistence.reason}</p><p>{status.heartbeat.reason}</p>
      {status.delivery && <p>Recorded delivery states: {status.delivery.available
        ? ["accepted", "pending", "uncertain", "rejected"].map(state => `${state}: ${status.delivery?.states?.[state] ?? 0}`).join(" · ")
        : "Custody readback unavailable; no counts inferred."}</p>}
      {status.heartbeat.lastAcknowledgedAt && <p>Last acknowledgement: {status.heartbeat.lastAcknowledgedAt}</p>}
    </div>}
    {error && <p className="mt-2 text-amber-200">{error}</p>}
    <label className="mt-3 flex gap-2"><input type="checkbox" checked={approved} disabled={busy || !status} onChange={e => setApproved(e.target.checked)} />
      I authorize reconnecting the existing relay and refreshing its existing credential. No new identity or remote commands.</label>
    <button className="mt-3 rounded border border-cyan-800 px-3 py-2 text-cyan-100 disabled:opacity-40" disabled={!approved || busy || !status} onClick={() => void recover()}>
      {busy ? "Checking recovery…" : "Recover existing connection"}
    </button>
    <p className="mt-2 text-xs text-slate-400">Heartbeat acknowledgement is not evidence-delivery acceptance or certification.</p>
  </section>;
}
