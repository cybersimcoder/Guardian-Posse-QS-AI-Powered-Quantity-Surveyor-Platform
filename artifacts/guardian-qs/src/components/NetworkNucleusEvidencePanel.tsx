import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetNetworkNucleusPath, useCollectNetworkNucleusEvidence,
  getNetworkNucleusEvidence, getGetNetworkNucleusPathQueryKey,
  type NetworkNucleusRecord,
} from "@workspace/api-client-react";
import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";

const req = () => ({ credentials: "omit" as const, headers: apiHeaders() });
// Private session epoch: increments when the stored bearer changes. The token itself never enters a key.
let lastSession: string | null | undefined;
let sessionEpoch = 0;
function currentEpoch(): number {
  const t = getStoredToken();
  if (lastSession !== undefined && t !== lastSession) sessionEpoch++;
  lastSession = t;
  return sessionEpoch;
}
const pct = (n: number) => `${n < 0 ? "-" : ""}${Math.abs(n).toFixed(2)}%`;
const fmt = (n: number) => n.toLocaleString("en-US");

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Row({ r }: { r: NetworkNucleusRecord }) {
  const [msg, setMsg] = useState<string | null>(null);
  const [view, setView] = useState<unknown>(null);
  const negative = r.savedBytes < 0 || r.savingsPercent < 0;
  const run = async (kind: "view" | "export" | "payload") => {
    setMsg(null);
    const requestedSession = getStoredToken();
    try {
      if (kind === "payload") {
        const res = await fetch(`${getApiBase()}/api/platform/network-nucleus/${encodeURIComponent(r.id)}/payload`, { credentials: "omit", headers: apiHeaders() });
        if (!res.ok) throw new Error("x");
        const bytes = await res.blob();
        if (getStoredToken() !== requestedSession) throw new Error("session_changed");
        save(bytes, `network-nucleus-${r.id}.nc2`);
      } else {
        const ev = await getNetworkNucleusEvidence(r.id, req());
        if (getStoredToken() !== requestedSession) throw new Error("session_changed");
        if (kind === "view") setView(ev);
        else save(new Blob([JSON.stringify(ev, null, 2)], { type: "application/json" }), `network-nucleus-${r.id}.json`);
      }
    } catch { setMsg("Could not read this retained record. Check your local Hub session and try again."); }
  };
  return (
    <li className="rounded border border-border/60 p-3 text-xs space-y-2" data-testid={`row-network-nucleus-${r.id}`}>
      <div className="flex flex-wrap items-center gap-2 font-mono">
        <span>{new Date(r.observedAt).toLocaleString()}</span>
        <span className="text-foreground/50">{r.codecProfile}</span>
        <span className={r.exactBytesVerified ? "text-emerald-400" : "text-amber-400"}>
          {r.exactBytesVerified ? "exact bytes verified" : "not verified"}
        </span>
        <span className={negative ? "text-amber-400" : "text-cyan-400"} data-testid={`text-savings-${r.id}`}>
          {negative ? "Negative payload savings: " : "Payload savings: "}{fmt(r.savedBytes)} B ({pct(r.savingsPercent)})
        </span>
      </div>
      <div className="text-foreground/60">
        Input {fmt(r.inputBytes)} B, codec {fmt(r.codecBytes)} B, retained encrypted artifact {fmt(r.retainedBytes)} B (separate from payload savings). Source: {r.source}. Custody: {r.custody}. Source signature: {r.sourceSignature}. PCM acceptance: {r.pcmAcceptance}.
      </div>
      <div className="text-foreground/40">{r.measurementScope}</div>
      <div className="break-all font-mono text-[10px] text-foreground/40">
        input {r.inputSha256} / compressed {r.compressedSha256} / artifact {r.artifactSha256}
      </div>
      <div className="flex flex-wrap gap-2">
        <button className="underline" onClick={() => run("view")} data-testid={`button-view-${r.id}`}>View evidence</button>
        <button className="underline" onClick={() => run("export")} data-testid={`button-export-${r.id}`}>Export JSON (private host data)</button>
        <button className="underline" onClick={() => run("payload")} data-testid={`button-payload-${r.id}`}>Download .nc2</button>
      </div>
      {msg && <p role="alert" className="text-amber-400">{msg}</p>}
      {view != null && <pre className="max-h-64 overflow-auto rounded bg-muted/30 p-2 text-[10px]">{JSON.stringify(view, null, 2)}</pre>}
    </li>
  );
}

export function NetworkNucleusEvidencePanel({ mode = "evidence" }: { mode?: "evidence" | "setup" }) {
  const qc = useQueryClient();
  const epoch = currentEpoch();
  const scopedKey = [...getGetNetworkNucleusPathQueryKey(), epoch] as const;
  const q = useGetNetworkNucleusPath({ request: req(), query: { queryKey: scopedKey } as never });
  const collect = useCollectNetworkNucleusEvidence({ request: req() });
  const [confirmed, setConfirmed] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setConfirmed(false); setErr(null); collect.reset(); }, [epoch]); // eslint-disable-line react-hooks/exhaustive-deps
  const records = q.isError ? [] : q.data?.records ?? [];

  const onCollect = () => {
    setErr(null);
    collect.mutate({ data: { confirmReadOnly: true } }, {
      onSuccess: () => { qc.invalidateQueries({ queryKey: scopedKey }); },
      onError: () => {
        qc.invalidateQueries({ queryKey: scopedKey });
        setErr("Collection did not complete. Retention was not confirmed. Saved records are being refreshed; check them before retrying.");
      },
    });
  };

  return (
    <section className="rounded-lg border border-border/60 p-4 space-y-3" data-testid="panel-network-nucleus">
      <header>
        <h2 className="text-base font-semibold">Network to Nucleus retained evidence</h2>
        <p className="text-[10px] font-mono uppercase tracking-widest text-amber-400">Private network evidence. Exports contain private host observations.</p>
        <p className="text-xs text-foreground/50 mt-1">
          Only the retained network-observation records below are live evidence here; the static compliance mappings on this page are not.
        </p>
      </header>

      {mode === "setup" && (
        <p className="text-xs text-foreground/60" data-testid="text-instructions">
          Open the installed local Mac Hub on this computer and use its local session; cloud or remote-LAN sessions will not work. The path is fixed to NC2 and starts only when you explicitly capture.
        </p>
      )}
      {q.isLoading && <div className="h-16 animate-pulse rounded bg-muted/30" data-testid="state-loading" />}
      {q.isError && (
        <div role="alert" className="text-xs text-amber-400" data-testid="state-error">
          Could not read retained records. A verified local Hub session may be required.
          <button className="ml-2 underline" onClick={() => q.refetch()} data-testid="button-retry">Retry</button>
        </div>
      )}
      {!q.isError && q.data && !q.data.available && (
        <p className="text-xs text-amber-400" data-testid="state-unavailable">Network → Nucleus capture is unavailable on this Hub. An approved Hub update or configuration (collector and local key) is needed before it can run.</p>
      )}

      {mode === "setup" && !q.isError && q.data?.available && (
        <div className="space-y-2 rounded border border-border/60 p-3">
          <label className="flex items-start gap-2 text-xs">
            <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} data-testid="checkbox-confirm-read-only" />
            I confirm this is a read-only capture of bounded Mac Hub observations.
          </label>
          <button
            className="rounded border border-cyan-500/40 px-3 py-1.5 text-xs disabled:opacity-40"
            disabled={!confirmed || collect.isPending} onClick={onCollect} data-testid="button-collect">
            {collect.isPending ? "Capturing, compressing, verifying..." : "Capture, compress, verify and save"}
          </button>
          {err && <p role="alert" className="text-xs text-amber-400" data-testid="state-collect-error">{err}</p>}
        </div>
      )}

      {!q.isError && q.data && records.length === 0 && (
        <p className="text-xs text-foreground/50" data-testid="state-empty">
          No retained records yet.{" "}
          {mode === "evidence" && <Link href="/network-nucleus" className="underline" data-testid="link-setup-empty">Open Network → Nucleus setup</Link>}
        </p>
      )}
      {records.length > 0 && <ul className="space-y-2">{records.map(r => <Row key={r.id} r={r} />)}</ul>}
      {mode === "evidence" && records.length > 0 && (
        <Link href="/network-nucleus" className="text-xs underline" data-testid="link-setup">Back to Network → Nucleus setup</Link>
      )}
    </section>
  );
}
