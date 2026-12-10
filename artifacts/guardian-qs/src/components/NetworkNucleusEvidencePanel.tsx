import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetNetworkNucleusPath, useCollectNetworkNucleusEvidence,
  getNetworkNucleusEvidence, getGetNetworkNucleusPathQueryKey,
  type NetworkNucleusRecord,
} from "@workspace/api-client-react";
import { apiHeaders, getApiBase, getStoredToken } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { NucleusSessionRecovery } from "./NucleusSessionRecovery";
import { ScopedActionDialog } from "./ScopedActionDialog";
import { NetworkJacobHandoff } from "./NetworkJacobHandoff";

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

function Row({ r, onRestart }: { r: NetworkNucleusRecord; onRestart?: (record: NetworkNucleusRecord) => void }) {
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
        {onRestart && <button className="underline" onClick={() => onRestart(r)} data-testid={`button-restart-${r.id}`}>Start a new capture from this context</button>}
      </div>
      {r.previousRecordId && <p>New capture linked to retained record {r.previousRecordId}. Its previous receipt was not reopened.</p>}
      {msg && <p role="alert" className="text-amber-400">{msg}</p>}
      {view != null && <pre className="max-h-64 overflow-auto rounded bg-muted/30 p-2 text-[10px]">{JSON.stringify(view, null, 2)}</pre>}
      <NetworkJacobHandoff recordId={r.id} />
    </li>
  );
}

export function NetworkNucleusEvidencePanel({ mode = "evidence" }: { mode?: "evidence" | "setup" }) {
  const qc = useQueryClient();
  const auth = useAuth();
  const epoch = currentEpoch();
  const ownerKey = `${auth.authSource ?? "none"}:${auth.userId ?? "none"}:${epoch}`;
  const hosted = auth.authSource === "clerk";
  const canRead = auth.isLoaded && auth.isSignedIn && auth.authSource === "platform" && auth.apiSessionStatus === "ready";
  const scopedKey = [...getGetNetworkNucleusPathQueryKey(), ownerKey] as const;
  const q = useGetNetworkNucleusPath({ request: req(), query: { queryKey: scopedKey,
    enabled: canRead, retry: false, staleTime: 10000, refetchOnWindowFocus: true } });
  const collect = useCollectNetworkNucleusEvidence({ request: req() });
  const [confirmation, setConfirmation] = useState<{ owner: string; expiresAt: number; previous?: NetworkNucleusRecord } | null>(null);
  const busy = useRef(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { setConfirmation(null); setErr(null); collect.reset(); }, [ownerKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const records = !canRead || q.isError ? [] : q.data?.records ?? [];

  const onCollect = async () => {
    if (!canRead || busy.current || !confirmation || confirmation.owner !== ownerKey ||
        confirmation.expiresAt <= Date.now()) throw Error("confirmation_changed");
    busy.current = true;
    const requestedSession = getStoredToken();
    setErr(null);
    try {
      await collect.mutateAsync({ data: { confirmReadOnly: true,
        ...(confirmation.previous ? { previousRecordId: confirmation.previous.id } : {}) } });
      if (getStoredToken() === requestedSession) await qc.invalidateQueries({ queryKey: scopedKey });
    } catch {
      if (getStoredToken() === requestedSession) {
        void qc.invalidateQueries({ queryKey: scopedKey });
        setErr("Collection did not complete. Retention was not confirmed. Saved records are being refreshed; check them before retrying.");
      }
      throw Error("capture_outcome_unconfirmed");
    } finally { busy.current = false; }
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
      <NucleusSessionRecovery onRecovered={() => { void qc.invalidateQueries({ queryKey: getGetNetworkNucleusPathQueryKey() }); }} />
      {hosted && <p role="status" className="text-sm text-amber-400">Local Mac Hub required. This hosted session cannot capture or read private local network evidence. Open the installed Hub on its own computer; signing in here will not change that requirement. <Link href="/full-hub-install" className="underline">Local Hub setup and recovery</Link></p>}

      {mode === "setup" && (
        <p className="text-xs text-foreground/60" data-testid="text-instructions">
          Open the installed local Mac Hub on this computer and use its local session; cloud or remote-LAN sessions will not work. The path is fixed to NC2 and starts only when you explicitly capture.
        </p>
      )}
      {q.isLoading && <div className="h-16 animate-pulse rounded bg-muted/30" data-testid="state-loading" />}
      {q.isError && (
        <div role="alert" className="text-xs text-amber-400" data-testid="state-error">
          Could not read retained records. Reconnect the local Hub session above; a hosted login cannot replace local identity or host eligibility.
          <button className="ml-2 underline" onClick={() => q.refetch()} data-testid="button-retry">Retry</button>
        </div>
      )}
      {!q.isError && q.data && !q.data.available && (
        <p className="text-xs text-amber-400" data-testid="state-unavailable">Network → Nucleus capture is unavailable on this Hub. An approved Hub update or configuration (collector and local key) is needed before it can run.</p>
      )}

      {canRead && mode === "setup" && !q.isError && q.data?.available && (
        <div className="space-y-2 rounded border border-border/60 p-3">
          <button
            className="rounded border border-cyan-500/40 px-3 py-1.5 text-xs disabled:opacity-40"
            disabled={collect.isPending} onClick={() => setConfirmation({ owner: ownerKey, expiresAt: Date.now() + 120000 })} data-testid="button-collect">
            {collect.isPending ? "Capturing, compressing, verifying..." : "Capture, compress, verify and save"}
          </button>
          {err && <p role="alert" className="text-xs text-amber-400" data-testid="state-collect-error">{err}</p>}
        </div>
      )}

      {canRead && !q.isError && q.data && records.length === 0 && (
        <p className="text-xs text-foreground/50" data-testid="state-empty">
          No retained records yet.{" "}
          {mode === "evidence" && <Link href="/network-nucleus" className="underline" data-testid="link-setup-empty">Open Network → Nucleus setup</Link>}
        </p>
      )}
      {records.length > 0 && <ul className="space-y-2">{records.map(r => <Row key={`${ownerKey}:${r.id}`} r={r}
        onRestart={mode === "setup" && q.data?.available ? previous => setConfirmation({ owner: ownerKey, expiresAt: Date.now() + 120000, previous }) : undefined} />)}</ul>}
      {canRead && confirmation?.owner === ownerKey && <ScopedActionDialog open onClose={() => setConfirmation(null)}
        bindingKey={`${ownerKey}:${confirmation.previous?.id ?? "new"}`}
        title="Allow one read-only Nucleus capture?"
        description="Collect fresh bounded observations from this Mac, compress and verify exact bytes, then retain encrypted evidence. This does not start a shared service or grant codebook/PCM approval."
        expiresAt={confirmation.expiresAt} onAllow={onCollect} denyLabel="Cancel capture"
        details={{ Scope: "This native Mac Hub · current verified local owner", Profile: "NC2-LZ77 v2",
          Context: confirmation.previous?.id ?? "New observation",
          "Retained artifact": confirmation.previous?.artifactSha256 ?? "A new artifact will be generated",
          "History": "A new record is created; closed evidence remains unchanged." }} />}
      {mode === "evidence" && records.length > 0 && (
        <Link href="/network-nucleus" className="text-xs underline" data-testid="link-setup">Back to Network → Nucleus setup</Link>
      )}
    </section>
  );
}
