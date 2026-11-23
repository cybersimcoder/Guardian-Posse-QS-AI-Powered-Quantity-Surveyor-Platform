import { useEffect, useState } from "react";
import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";

type Observation = {
  keyId: string; receiptHash: string; issuedAt: string; receivedAt: string; verifiedAt: string; freshUntil: string;
};
type Preview = {
  id: string; expiresAt: string; workspaceScope: string;
  inventory: {
    source: string; hubId: string; capturedAt: string;
    observations: { nodeId: string; label: string; identity: string; observation: Observation | null }[];
  };
};
const control = "rounded-lg border border-cyan-800 px-3 py-2 text-sm text-cyan-100 disabled:opacity-40";

export function SpiderClawPiInventory({ token }: { token: string }) {
  const [readConsent, setReadConsent] = useState(false);
  const [transferConsent, setTransferConsent] = useState(false);
  const [key, setKey] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [code, setCode] = useState("");
  const [fingerprint, setFingerprint] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!preview) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [preview]);
  const request = async (suffix: string, onSuccess: (data: any) => void, body?: object) => {
    if (getStoredToken() !== token) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`${getApiBase()}/api/vgs/spiderclaw-v2/pi-inventory${suffix}`, {
        method: body ? "POST" : "GET", credentials: "include", redirect: "error",
        headers: apiHeaders(), ...(body ? { body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(10_000),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Pi inventory unavailable.");
      if (getStoredToken() === token) onSuccess(data);
    } catch (e) {
      if (getStoredToken() === token) setError(e instanceof Error ? e.message : "Pi inventory unavailable.");
    } finally { setBusy(false); }
  };
  const expired = !!preview && Date.parse(preview.expiresAt) <= now;
  return <section className="mt-4 space-y-3 rounded-lg border border-slate-800 p-4 text-sm">
    <h3 className="font-semibold text-cyan-200">SpiderClaw · Passive Pi inventory</h3>
    <p>Uses only already-enrolled signed telemetry retained by this local Mac Hub. No network probes, raw traffic, cloud fallback, or device commands. Physical-device results have not been witnessed.</p>
    <label className="flex items-start gap-2"><input type="checkbox" checked={readConsent} disabled={busy} onChange={e => setReadConsent(e.target.checked)} />I approve reading signed Pi inventory in this workspace.</label>
    <button className={control} disabled={busy || !readConsent} onClick={() => {
      setPreview(null); setCode(""); setFingerprint(""); setStatus(""); setReadConsent(false); setTransferConsent(false); setKey("");
      void request("/preview", data => { setNow(Date.now()); setPreview(data); }, { approved: true });
    }}>Read local Pi inventory</button>
    {preview && <>
      <p className="break-all">Source: {preview.inventory.source} · Hub: {preview.inventory.hubId} · Captured: {preview.inventory.capturedAt}<br />Workspace: {preview.workspaceScope}</p>
      <ul className="space-y-2">
        {preview.inventory.observations.map(({ nodeId, label, identity, observation }) => <li key={nodeId} className="break-words rounded border border-slate-800 p-2">
          <strong>{label}</strong> ({nodeId}) · {identity === "verified-enrolled" ? "Verified enrolled identity at capture" : identity === "enrolled-no-verified-receipt" ? "Enrolled · no verified receipt" : "Identity not verified"}
          {observation ? <div>Observation: {now < Date.parse(observation.freshUntil) ? "Fresh" : "Stale · historical only"}<br />
            Issued: {observation.issuedAt} · Received: {observation.receivedAt} · Verified: {observation.verifiedAt}<br />
            Fresh until: {observation.freshUntil} · Enrolled key: {observation.keyId}<br />
            Receipt: <span className="break-all">{observation.receiptHash}</span></div> : <div>No attributable observation in this snapshot.</div>}
        </li>)}
      </ul>
      {expired && <p>This snapshot can no longer be handed off. Read a new snapshot to share newer evidence.</p>}
      {!code && !expired && <>
        <label className="block">Intended Jacob session public key
          <textarea className="mt-1 block w-full rounded bg-slate-900 p-2" disabled={busy} value={key} onChange={e => { setKey(e.target.value); setTransferConsent(false); }} />
        </label>
        <label className="flex items-start gap-2"><input type="checkbox" disabled={busy} checked={transferConsent} onChange={e => setTransferConsent(e.target.checked)} />I approve sharing this exact snapshot with this Jacob session only.</label>
        <button className={control} disabled={busy || !key.trim() || !transferConsent} onClick={() => {
          setTransferConsent(false);
          void request(`/${preview.id}/recipient`, data => { setCode(data.handoffCode); setFingerprint(data.fingerprint); setStatus("Prepared locally · not delivered"); setKey(""); }, { approved: true, publicKey: key.trim() });
        }}>Approve Jacob handoff</button>
      </>}
      {!!code && <>
        {!expired && <label className="block">Copy this code into Jacob on the approved desktop
          <input className="mt-1 block w-full rounded bg-slate-900 p-2 font-mono" readOnly value={code} />
        </label>}
        <p className="break-all">Recipient fingerprint: {fingerprint}</p>
        <button className={control} disabled={busy} onClick={() => {
          void request(`/${preview.id}/status`, data => setStatus(data.status === "recipient-acknowledged"
            ? `Jacob acknowledged this snapshot at ${data.acknowledgedAt}`
            : data.status === "expired-not-acknowledged" ? "Expired · no acknowledgement recorded" : "Prepared locally · not delivered"));
        }}>Check acknowledgement</button>
      </>}
    </>}
    {status && <p role="status">{status}</p>}
    {error && <p role="alert" className="text-red-200">{error}</p>}
  </section>;
}
