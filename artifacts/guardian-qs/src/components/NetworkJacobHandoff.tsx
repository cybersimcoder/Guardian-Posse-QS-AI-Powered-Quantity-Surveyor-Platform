import { useEffect, useRef, useState } from "react";
import { approveNetworkJacobHandoff, revokeNetworkJacobHandoff, type NetworkJacobHandoff } from "@workspace/api-client-react";
import { apiHeaders, getStoredToken } from "@/lib/api";

/** Row is remounted by the parent session epoch; requests additionally pin bearer. */
export function NetworkJacobHandoff({ recordId }: { recordId: string }) {
  const [key, setKey] = useState("");
  const [consent, setConsent] = useState(false);
  const [handoff, setHandoff] = useState<NetworkJacobHandoff | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now);
  const mounted = useRef(true);
  const generation = useRef(0);
  useEffect(() => {
    mounted.current = true;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => { mounted.current = false; clearInterval(timer); };
  }, []);
  const run = async (revoke: boolean) => {
    if (busy || !revoke && !consent) return;
    const token = getStoredToken(), epoch = generation.current;
    setBusy(true); setMessage(""); setConsent(false);
    try {
      const options = { credentials: "omit" as const, headers: apiHeaders(), redirect: "error" as const,
        signal: AbortSignal.timeout(10_000) };
      if (revoke && handoff) {
        await revokeNetworkJacobHandoff(handoff.payload.handoffId, { approved: true }, options);
        if (mounted.current && token === getStoredToken() && epoch === generation.current) {
          setHandoff(null); setMessage("Consent withdrawn. Jacob's next local status check will reject this report.");
        }
      } else {
        const result = await approveNetworkJacobHandoff(recordId, { approved: true, publicKey: key.trim() }, options);
        if (mounted.current && token === getStoredToken() && epoch === generation.current) { setHandoff(result); setKey(""); }
      }
    } catch {
      if (mounted.current && token === getStoredToken() && epoch === generation.current)
        setMessage("Handoff outcome unconfirmed. Check the local connection, record freshness and retained custody; do not assume delivery or revocation.");
    } finally { if (mounted.current) setBusy(false); }
  };
  const expired = !!handoff && Date.parse(handoff.payload.expiresAt) <= now;
  return <details className="border-t border-border/60 pt-2">
    <summary>Share a sanitized network report with Jacob</summary>
    <p>Uses the existing SpiderClaw recipient exchange on this local Hub. No new collection, Pi enrollment, packet data, IP addresses, cloud delivery or device commands. Source is unsigned; physical hardware acceptance remains unverified.</p>
    {!handoff && <>
      <label className="block">Jacob session public key<textarea className="block w-full bg-muted p-2" value={key} disabled={busy}
        onChange={e => { setKey(e.target.value); setConsent(false); generation.current++; }} /></label>
      <label className="block"><input type="checkbox" checked={consent} disabled={busy} onChange={e => setConsent(e.target.checked)} />
        I approve sharing only this record's bounded network metadata with this Jacob session.</label>
      <button className="underline disabled:opacity-40" disabled={busy || !consent || !key.trim()} onClick={() => void run(false)}>Approve network report for Jacob</button>
    </>}
    {handoff && <>
      <p>{expired ? "Expired · capture and approve new evidence to refresh." : "Prepared locally, not delivered. Copy into Jacob with network-summary mode selected."}</p>
      {!expired && <label className="block">Exact network handoff code<input className="block w-full bg-muted p-2" readOnly value={handoff.handoffCode} /></label>}
      <label className="block">Approved network workspace scope<input className="block w-full bg-muted p-2" readOnly value={handoff.payload.workspaceScope} /></label>
      <p className="break-all">Recipient: {handoff.fingerprint} · Expires: {handoff.payload.expiresAt}</p>
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all">{JSON.stringify(handoff.payload.summary, null, 2)}</pre>
      <button disabled={busy} className="underline" onClick={() => void run(true)}>Withdraw network-report consent</button>
    </>}
    {message && <p role="status">{message}</p>}
  </details>;
}
