import { useState } from "react";
import { Download } from "lucide-react";
import { getApiBase } from "@/lib/api";
import { hubFetch } from "@/lib/hubToken";
import { PRIMARY_REPORTING_ORIGIN } from "@workspace/brand-tokens/cloud-reporting";

// Verified attached production domain. /api is the direct published API mount;
// the helper appends it itself. This changes new setups, not retained configs.
const HOSTED_HUB = PRIMARY_REPORTING_ORIGIN;

export function HostedEdgeCompanionSetup({ ready }: { ready: boolean }) {
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  async function download() {
    if (!ready || pending) return;
    setPending(true); setMessage("");
    try {
      const response = await hubFetch(`${getApiBase()}/api/telemetry/edge/hosted-presence/installer`,
        { cache: "no-store" });
      if (!response.ok) throw new Error(`Helper download HTTP ${response.status}`);
      const url = URL.createObjectURL(await response.blob());
      const anchor = document.createElement("a");
      anchor.href = url; anchor.download = "gp-edge-hosted-presence.cjs";
      document.body.appendChild(anchor); anchor.click(); anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
      setMessage("Helper downloaded. No Mac service has been installed or started by this page.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Helper download unavailable");
    } finally { setPending(false); }
  }
  return <section aria-label="Separate hosted Edge presence setup"
    className="mt-4 rounded-lg border border-sky-700/40 bg-sky-950/20 p-4">
    <h3 className="text-sm font-semibold text-sky-100">Keep the local relay; add hosted presence separately</h3>
    <p className="mt-2 text-xs text-sky-200">Use a signed-in account on the{" "}
      <a href={`${HOSTED_HUB}/fleet-live`} className="underline">published hosted dashboard</a>
      {" "}for these steps, not your local Hub’s pairing form. The two Hubs have separate owners and credentials.</p>
    <p className="mt-2 text-xs text-slate-400">This companion has its own key, state directory and LaunchAgent.
      It does not change nginx, the existing local Edge heartbeat, or Pi roles. It sends only signed node ID,
      sequence, timestamp and nonce metadata. It does not upload documents, execute commands or prove component health.</p>
    <button type="button" onClick={() => void download()} disabled={!ready || pending}
      className="mt-3 inline-flex items-center gap-2 rounded-lg border border-sky-600 px-3 py-2 text-xs text-sky-100 disabled:opacity-50">
      <Download className="h-4 w-4" />{pending ? "Downloading companion…" : "Download hosted presence helper"}
    </button>
    {message && <p role="status" className="mt-2 text-xs text-amber-200">{message}</p>}
    <ol className="mt-3 space-y-2 text-xs text-slate-400">
      <li>1. On the Mac mini, use Node.js 20+ without sudo. Prepare the separate identity:
        <code className="mt-1 block break-all rounded bg-slate-950 p-2 text-slate-200">
          node ~/Downloads/gp-edge-hosted-presence.cjs prepare --hub {HOSTED_HUB}
        </code></li>
      <li>2. Copy the printed Node ID into the pairing form below on the hosted Hub.
        Create the five-minute credential, then paste it only into the helper’s hidden terminal prompt:
        <code className="mt-1 block rounded bg-slate-950 p-2 text-slate-200">node ~/Downloads/gp-edge-hosted-presence.cjs pair</code></li>
      <li>3. After a signed heartbeat is accepted, register the separate per-user service.
        It starts after login, not at headless system boot:
        <code className="mt-1 block rounded bg-slate-950 p-2 text-slate-200">node ~/Downloads/gp-edge-hosted-presence.cjs install</code></li>
      <li>4. Verify fresh reporting here. To stop only this companion while retaining its keys and history:
        <code className="mt-1 block rounded bg-slate-950 p-2 text-slate-200">node ~/Downloads/gp-edge-hosted-presence.cjs stop</code></li>
    </ol>
    <p className="mt-3 text-[11px] text-amber-300">Unsigned operator helper, not a production-qualified appliance release.
      Publish these changes before downloading from the live site. Never paste a credential into chat, argv,
      or a configuration file. Do not delete state after a failed attempt: rerun pair with the retained key
      to recover a lost enrollment acknowledgement. An interrupted sequence lock requires review, not counter reset.</p>
  </section>;
}