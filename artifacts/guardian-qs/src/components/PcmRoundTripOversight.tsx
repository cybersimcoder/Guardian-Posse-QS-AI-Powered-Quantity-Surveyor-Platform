import { useEffect, useRef, useState } from "react";
import { apiHeaders, getApiBase } from "@/lib/api";

type Review = { id: string; digest: string } | null;
type View = {
  job: {
    id: string; actor: string; target: string; operation: string; inputDigest: string; inputBytes: number;
    identity: { sourceDigest: string; codecDigest: string; toolchainDigest: string };
    policyVersion: string; expiresAt: number; parameters: { profile: string };
    limits: { inputBytes: number; dispatches: number };
  };
  digest: string; state: string; localIntegrity: boolean; productionReady: false;
  timeline: { sequence: number; state: string; evidenceReference: string }[];
  blockers: string[];
};
const inputBase64 = btoa("GuardianPosse PCM public host-check fixture\n".repeat(16));
const button = "rounded border border-slate-600 px-3 py-2 text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed";

export function PcmRoundTripOversight({ review, chainIntact, onChanged }: {
  review: Review; chainIntact: boolean; onChanged: () => void;
}) {
  const [view, setView] = useState<View | null>(null);
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const epoch = useRef(0), locked = useRef(false);
  const expected = useRef<Review>(null);

  async function request(path: string, body?: object) {
    const response = await fetch(`${getApiBase()}/api/${path}`, {
      headers: apiHeaders(), ...(body ? { method: "POST", body: JSON.stringify(body) } : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Error("The operation was not confirmed. Refresh evidence before another action; never retry execution of UNKNOWN.");
    return data;
  }
  function accept(value: View, binding: Review) {
    if (!binding || value?.job?.id !== binding.id || value.digest !== binding.digest ||
        !/^[a-f0-9]{64}$/.test(value.digest) || !Number.isFinite(value.job.expiresAt) ||
        !value.job.identity || !value.job.parameters || !value.job.limits ||
        !Array.isArray(value.timeline) || !Array.isArray(value.blockers) || value.productionReady !== false)
      throw Error("Job identity does not match the selected canonical request.");
    setView(value); setReviewed(false);
  }
  async function action(work: (version: number) => Promise<void>) {
    if (locked.current) return;
    locked.current = true; setBusy(true); setError(null); setNotice(null);
    const version = epoch.current;
    try { await work(version); }
    catch (cause) { if (version === epoch.current) setError(cause instanceof Error ? cause.message : "Operation unconfirmed."); }
    finally { locked.current = false; setBusy(false); }
  }
  useEffect(() => {
    const version = ++epoch.current;
    setView(null); setReviewed(false); setError(null); setNotice(null);
    expected.current = review;
    if (!review) return;
    void request(`pcm-roundtrip-sandbox/jobs/${review.id}`).then(value => {
      if (version === epoch.current) accept(value, review);
    }).catch(cause => { if (version === epoch.current) setError(cause.message); });
    return () => { epoch.current++; };
  }, [review?.id, review?.digest]);

  async function reload(version: number, binding: Review) {
    if (!binding) return;
    const value = await request(`pcm-roundtrip-sandbox/jobs/${binding.id}`);
    if (version === epoch.current) accept(value, binding);
  }
  const usable = Boolean(view && view.localIntegrity && view.productionReady === false);
  const expired = Boolean(view && view.job.expiresAt <= Date.now());

  return <section aria-label="PCM host round-trip oversight" className="mt-5 rounded-xl border border-sky-800 bg-slate-950 p-5 text-slate-200">
    <h2 className="text-lg font-bold">PCM host round-trip oversight</h2>
    <p className="mt-2 text-xs text-amber-200">
      Sandbox host software only. No native RTOS, Isabelle proofs, generated-codebook CRTA, device commands or hub restarts.
      Backend stays disabled by default; these buttons do not activate it.
    </p>
    <div className="mt-3 flex flex-wrap gap-2">
      <button className={button} disabled={busy} onClick={() => void action(async version => {
        const value = await request("pcm-roundtrip-sandbox/jobs", { inputBase64 });
        if (version !== epoch.current) return;
        const binding = { id: value.job?.id, digest: value.digest };
        expected.current = binding; accept(value, binding); onChanged();
      })}>Create public-fixture request</button>
      <button className={button} disabled={busy || !view} onClick={() => void action(version => reload(version, expected.current))}>Refresh exact job</button>
    </div>
    {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
    {notice && <p role="status" className="mt-3 break-all text-xs text-sky-200">{notice}</p>}
    {view && <>
      <p className="mt-4 font-semibold">State: {view.state} · {view.localIntegrity ? "Local integrity intact" : "Integrity UNKNOWN"}</p>
      <p className="text-xs text-amber-200">Not production qualified. Canonical-chain authentication is not independent receipt authentication.</p>
      <dl className="mt-3 grid gap-1 text-xs">
        {Object.entries({
          "Job ID": view.job.id, "Exact job digest": view.digest, Actor: view.job.actor, Target: view.job.target,
          Operation: view.job.operation, Profile: view.job.parameters.profile, Policy: view.job.policyVersion,
          "Input bytes / digest": `${view.job.inputBytes} / ${view.job.inputDigest}`,
          "Source digest": view.job.identity.sourceDigest, "Codec digest": view.job.identity.codecDigest,
          "Toolchain digest": view.job.identity.toolchainDigest,
          Limits: `${view.job.limits.inputBytes} input bytes; ${view.job.limits.dispatches} dispatch`,
          Expires: new Date(view.job.expiresAt).toISOString(),
        }).map(([label, value]) => <div key={label}><dt className="text-slate-400">{label}</dt><dd className="break-all font-mono">{value}</dd></div>)}
      </dl>
      {view.state === "REQUESTED" && <label className="mt-4 flex items-start gap-2 text-xs">
        <input type="checkbox" checked={reviewed} onChange={event => setReviewed(event.target.checked)} />
        I reviewed this exact job, digests, expiry and limits. This acknowledgement alone grants no authority.
      </label>}
      <div className="mt-3 flex flex-wrap gap-2">
        <button className={button} disabled={busy || !usable || !reviewed || !chainIntact || expired || view.state !== "REQUESTED"}
          onClick={() => void action(async version => {
            const binding = expected.current; if (!binding) return;
            const approved = await request("governance-actions/approve", { actionId: binding.id });
            if (version !== epoch.current) return; // Never authorize another selection.
            if (!approved.ok || typeof approved.approvalReference !== "string") throw Error("Approval reference unavailable.");
            await request(`pcm-roundtrip-sandbox/jobs/${binding.id}/authorize`, { approvalReference: approved.approvalReference });
            await reload(version, binding); onChanged();
            if (version === epoch.current) setNotice("Canonical approval bound. Nothing has executed; run is a separate decision.");
          })}>Approve exact host job</button>
        <button className={button} disabled={busy || !usable || !chainIntact || expired || view.state !== "APPROVED"}
          onClick={() => void action(async version => {
            const binding = expected.current; if (!binding) return;
            // A lost response must never leave a stale APPROVED retry button.
            setView(current => current ? { ...current, state: "UNKNOWN" } : current);
            await request(`pcm-roundtrip-sandbox/jobs/${binding.id}/run`, {});
            await reload(version, binding); onChanged();
          })}>Run approved host check</button>
        <button className={button} disabled={busy || !usable || !["REQUESTED", "APPROVED"].includes(view.state)}
          onClick={() => void action(async version => {
            const binding = expected.current; if (!binding) return;
            await request(`pcm-roundtrip-sandbox/jobs/${binding.id}/revoke`, {});
            await reload(version, binding); onChanged();
          })}>Revoke local request</button>
        <button className={button} disabled={busy || !usable || !chainIntact || view.state !== "VERIFIED"}
          onClick={() => void action(async version => {
            const binding = expected.current; if (!binding) return;
            const result = await request(`pcm-roundtrip-sandbox/jobs/${binding.id}/publish-evidence`, {});
            if (version === epoch.current) setNotice(`Canonical evidence receipt #${result.canonicalReceiptId}: ${result.reference}. No execution repeated.`);
            onChanged();
          })}>Record verified digest</button>
      </div>
      {["SPENT", "UNKNOWN"].includes(view.state) && <p className="mt-3 text-sm text-rose-300">Outcome uncertain. Execution retry is forbidden. Inspect evidence; a new job needs fresh approval.</p>}
      <ol aria-label="Job evidence timeline" className="mt-4 space-y-2 text-xs">
        {view.timeline.map(event => <li key={event.sequence} className="break-all font-mono">{event.sequence}. {event.state} — {event.evidenceReference}</li>)}
      </ol>
      <p className="mt-4 text-xs font-semibold">Remaining qualification blockers</p>
      <ul className="mt-1 space-y-1 break-words text-xs text-amber-200">{view.blockers.map(value => <li key={value}>{value}</li>)}</ul>
    </>}
  </section>;
}
