import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { AurVerification } from "@workspace/api-client-react";
import { apiHeaders, getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { resolveHubUrl } from "@/lib/hubUrl";
import { AurCustodyMonitorPanel } from "./AurCustodyMonitorPanel";

export function AurVerificationPanel() {
  const { userId, userEmail, authSource, apiSessionStatus } = useAuth();
  const identity = `${authSource}:${userId}:${userEmail}:${apiSessionStatus}`;
  const identityRef = useRef(identity);
  identityRef.current = identity;
  const downloadController = useRef<AbortController | null>(null);
  const [draftPin, setDraftPin] = useState("");
  const [pin, setPin] = useState("");
  const [exportDigest, setExportDigest] = useState("");
  const [exportError, setExportError] = useState("");
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    setDraftPin(""); setPin(""); setExportDigest(""); setExportError(""); setExporting(false);
    return () => { downloadController.current?.abort(); };
  }, [identity]);
  const verification = useQuery({
    queryKey: ["aur-verification", identity, pin], enabled: apiSessionStatus === "ready",
    staleTime: 0, gcTime: 0, retry: false,
    queryFn: async ({ signal }): Promise<AurVerification> => {
      const query = pin ? `?${new URLSearchParams({ expectedSnapshotDigest: pin })}` : "";
      const response = await fetch(`${getApiBase()}/api/audittrail/verify${query}`, { headers: apiHeaders(), cache: "no-store", signal });
      if (!response.ok) throw new Error(response.status === 401 || response.status === 403
        ? "Administrator access is required. A Hub installation-operator session does not grant global receipt access."
        : "A complete consistent snapshot or valid key configuration is unavailable. No partial chain was reported as verified.");
      return response.json();
    },
  });
  async function download() {
    const requestIdentity = identity;
    const controller = new AbortController();
    downloadController.current = controller;
    setExporting(true); setExportError(""); setExportDigest("");
    try {
      const response = await fetch(`${getApiBase()}/api/audittrail/verification-bundle`, { headers: apiHeaders(), cache: "no-store", signal: controller.signal });
      if (!response.ok) throw new Error();
      const text = await response.text();
      const bundle = JSON.parse(text);
      if (controller.signal.aborted || identityRef.current !== requestIdentity) return;
      if (bundle.schema !== "gp.aur.verification-bundle.v1" || !/^[a-f0-9]{64}$/.test(bundle.snapshotDigest) || !bundle.capture?.complete)
        throw new Error();
      const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
      const link = document.createElement("a"); link.href = url; link.download = "gp-aur-verification-bundle.json";
      link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
      setExportDigest(bundle.snapshotDigest);
    } catch {
      if (!controller.signal.aborted && identityRef.current === requestIdentity)
        setExportError("The complete private bundle could not be downloaded. No partial export was accepted.");
    }
    finally { if (identityRef.current === requestIdentity) setExporting(false); }
  }
  const result = verification.data;
  return <main className="mx-auto max-w-6xl space-y-5 px-5 py-10 text-slate-200">
    <a href={resolveHubUrl("/log-agg?view=native")} className="text-sky-300 underline">Back to Hub Logs</a>
    <h1 className="text-3xl font-bold">AUR receipt verification</h1>
    <p className="text-sm text-slate-400">Installation-wide, administrator-only. Checks original records, historical signing keys, serial continuity, signed history boundaries and API-source bindings. This is not a CMMC determination.</p>
    <section className="space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-5">
      <label className="block text-sm" htmlFor="aur-pin">Independently retained snapshot digest (optional)</label>
      <input id="aur-pin" value={draftPin} onChange={event => setDraftPin(event.target.value.trim())}
        className="w-full rounded border border-slate-600 bg-slate-950 p-2 font-mono text-xs" placeholder="64 lowercase hexadecimal characters; never enter a signing key" />
      <p className="text-xs text-slate-400">A pin matches one exact snapshot. Legitimate newer receipts can change the live digest. Use the exported bundle for repeatable offline verification against its independently retained digest.</p>
      <div className="flex flex-wrap gap-3">
        <button type="button" disabled={apiSessionStatus !== "ready" || verification.isFetching || (!!draftPin && !/^[a-f0-9]{64}$/.test(draftPin))}
          onClick={() => { if (pin === draftPin) void verification.refetch(); else setPin(draftPin); }}
          className="rounded border border-sky-700 px-3 py-2 text-sm disabled:opacity-50">Verify complete snapshot</button>
        <button type="button" disabled={apiSessionStatus !== "ready" || exporting} onClick={() => void download()}
          className="rounded border border-slate-600 px-3 py-2 text-sm disabled:opacity-50">Download private verification bundle</button>
      </div>
      <p className="text-xs text-amber-200">Exports include account identities and source preimages. Keep them in approved private custody, not a public folder or chat. Signing keys are never exported.</p>
      {verification.isFetching && <p role="status">Reading a consistent full snapshot…</p>}
      {(verification.isError || exportError) && <p role="alert" className="text-amber-300">{exportError || verification.error?.message}</p>}
      {exportDigest && <p role="status" className="break-all text-xs">Bundle digest to retain separately: <code>{exportDigest}</code>. The download and this checksum alone do not prove independent custody.</p>}
    </section>
    {result && !verification.isError && <section aria-label="Receipt verification results" className="space-y-3 rounded-xl border border-slate-700 bg-slate-900 p-5">
      <h2 className="text-xl font-semibold">{result.verdict}</h2>
      <p>Whole snapshot authenticated and pin matched: <strong>{result.completeForPinnedSnapshot ? "Yes" : "No"}</strong></p>
      <p>Authenticated suffix and pin matched: <strong>{result.authenticatedSuffixForPinnedSnapshot ? "Yes, suffix only" : "No"}</strong></p>
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-3">
        <div><dt>Receipts examined</dt><dd>{result.count}</dd></div><div><dt>MACs verified</dt><dd>{result.verifiedCount}</dd></div>
        <div><dt>Unsigned history</dt><dd>{result.unsignedCount}</dd></div><div><dt>Missing historical keys</dt><dd>{result.missingKeyCount}</dd></div>
        <div><dt>API sources checked</dt><dd>{result.apiBindingsChecked}</dd></div><div><dt>Missing API sources</dt><dd>{result.missingSourceCount}</dd></div>
        <div><dt>Declaration-only action hashes</dt><dd>{result.declarationOnlyCount}</dd></div>
        <div><dt>Signed suffix starts</dt><dd>{result.authenticatedSuffixFromSerial ?? "none"}</dd></div>
        <div><dt>Pin result</dt><dd>{result.pinStatus}</dd></div>
      </dl>
      <p className="break-all text-xs">Current snapshot digest: <code>{result.snapshotDigest ?? "unavailable"}</code></p>
      {result.errors.length > 0 && <ul role="alert" className="list-inside list-disc text-sm text-amber-300">
        {result.errors.map((error, index) => <li key={index}>{error.code}{error.serial !== null ? ` — receipt ${error.serial}` : ""}</li>)}
      </ul>}
      <ul className="list-inside list-disc space-y-2 text-xs text-slate-400">{result.limitations.map(item => <li key={item}>{item}</li>)}</ul>
    </section>}
    <AurCustodyMonitorPanel />
  </main>;
}
