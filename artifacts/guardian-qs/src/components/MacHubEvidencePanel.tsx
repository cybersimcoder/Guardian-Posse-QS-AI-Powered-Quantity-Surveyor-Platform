import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";
import { macHubEvidenceSchema } from "@/lib/mac-hub-evidence";

const RECENT_MS = 60_000;

export function MacHubEvidencePanel() {
  const auth = useAuth();
  const apiBase = getApiBase();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 5000);
    return () => clearInterval(timer);
  }, []);
  const ready = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const observation = useQuery({
    queryKey: ["mac-hub-evidence", apiBase, auth.userId],
    enabled: ready,
    queryFn: async ({ signal }) => macHubEvidenceSchema.parse(
      await readHubOperatorJSON(apiBase, "/platform/hub-evidence", auth.getApiToken, signal, false, "omit"),
    ),
    staleTime: 5000, refetchInterval: 15000, retry: false,
  });
  // A response may arrive just after the last 5-second clock tick.
  useEffect(() => {
    if (observation.dataUpdatedAt) setNow(Date.now());
  }, [observation.dataUpdatedAt]);
  // A signed-out or unverified session must never see retained evidence from its query cache.
  const data = ready ? observation.data : undefined;
  const age = data ? now - Date.parse(data.capturedAt) : Infinity;
  const live = !!data && !observation.isError && observation.fetchStatus !== "paused" &&
    age >= 0 && age <= RECENT_MS && observation.dataUpdatedAt <= now &&
    now - observation.dataUpdatedAt <= RECENT_MS;
  const state = !ready ? "Verified local account required" :
    observation.isError ? "Read failed — retained values are NOT live" :
      observation.fetchStatus === "paused" ? "Paused — NOT live" :
        !data ? "Loading" : live ? "Recent API observation" : "Historical — NOT live";

  return (
    <section data-testid="mac-hub-evidence" className="space-y-3 rounded-xl border border-cyan-900/60 bg-slate-900/50 p-4 text-sm text-slate-200">
      <h2 className="font-bold uppercase tracking-widest text-cyan-300">Mac-local operational evidence</h2>
      <p className="text-xs text-slate-400">
        This is a separate, sanitized cross-owner summary of Nucleus field receipts and SpiderClaw audit activity,
        not the owner-scoped node list or local project registrations below. Only a local super-admin on the physical
        Mac Hub with the local command runtime enabled can read this endpoint. An API reply is not proof of native
        enforcement or application activation.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <span data-testid="mac-hub-evidence-state" className={`font-mono text-xs ${live ? "text-cyan-300" : "text-amber-300"}`}>{state}</span>
        <button type="button" disabled={!ready} onClick={() => void observation.refetch()}
          className="rounded border border-cyan-800 px-2 py-1 text-xs disabled:opacity-40">Refresh local evidence</button>
      </div>
      {observation.isError && <p role="alert" className="text-xs text-rose-300" data-testid="mac-hub-evidence-error">
        {(observation.error as Error)?.message ?? "Local evidence unavailable"}.
        {" "}A 403 requires local super-admin authorization; a 404 means this is not the enabled physical Mac Hub endpoint.
        Use the installed Hub UI on the Mac, not the hosted QS site. No cloud fallback is used.
      </p>}
      {data && <div className={live ? "" : "opacity-60"}>
        <p className="mb-2 font-mono text-xs">API sampled {data.capturedAt}; {data.nucleus.state === "available" ? "Nucleus source available" : "Nucleus source unavailable"};
          {" "}{data.inference.state === "available" ? "SpiderClaw audit source available" : "SpiderClaw audit source unavailable"}.</p>
        <div className="grid gap-3 md:grid-cols-2">
          <div className="rounded border border-slate-700 p-3" data-testid="mac-evidence-nucleus">
            <h3 className="font-semibold">Nucleus compression &amp; field observations</h3>
            <p>{data.nucleus.totalNodes === null ? "Node count unavailable" : `${data.nucleus.totalNodes} recorded nodes`}.
              {" "}{data.nucleus.truncated ? "Only the first 100 are displayed." : "No owner binding is implied."}</p>
            {data.nucleus.nodes.map((node, index) => <div key={index} className="mt-2 border-t border-slate-700 pt-2 text-xs text-slate-300">
              <p>
              {node.role} · {node.active ? "reported active" : "reported inactive"} · heartbeat {node.heartbeatStatus}
              {" "}· receipt {node.latestReceipt ? `${node.latestReceipt.verification} / chain ${node.latestReceipt.chainValid === null ? "unknown" : node.latestReceipt.chainValid ? "valid" : "invalid"}` : "absent"}
              </p>
              <p>Recorded sessions: {node.sessionsTotal ?? "unavailable"} · blocks: {node.blocksTotal ?? "unavailable"}.</p>
              <p>Latest receipt payload factor: {node.latestReceipt?.verification === "verified" && node.latestReceipt.compressionRatio != null && node.latestReceipt.compressionRatio > 0
                ? `${node.latestReceipt.compressionRatio.toFixed(3)}× input/output; ${(100 * (1 - 1 / node.latestReceipt.compressionRatio)).toFixed(1)}% derived payload savings`
                : "not measured in a verified receipt"}.</p>
              <p>Receipt time: {node.latestReceipt?.eventTs || "unavailable"} · failed blocks: {node.latestReceipt?.failedBlocksCount ?? "unavailable"}.</p>
            </div>)}
            <p className="mt-2 text-xs text-slate-400">Latest receipt only; negative savings indicate expansion. Codebooks, headers, framing and delivery overhead are excluded. Node activity is reported; a recent API read does not make an old receipt current.</p>
          </div>
          <div className="rounded border border-slate-700 p-3" data-testid="mac-evidence-inference">
            <h3 className="font-semibold">SpiderClaw compliance evidence</h3>
            <p>{data.inference.total === null ? "Audit count unavailable" : `${data.inference.total} stored audit entries`}.
              {" "}Stored activity does not establish standalone activation.</p>
            {data.inference.events.map((event, index) => <p key={index} className="mt-1 text-xs text-slate-300">
              {event.kind} · {event.createdAt || "time unavailable"} · {event.flagged ? "flagged" : "not flagged"}
            </p>)}
            <p className="mt-2 text-xs text-slate-400">{data.inference.events.filter(event => event.flagged).length} flagged entries in the displayed sample of {data.inference.events.length}. Flags are audit signals, not findings of noncompliance. Requirement mappings, human review, and native enforcement are not established by this feed; no compliance percentage or certification is inferred.</p>
          </div>
        </div>
        <div className="mt-3 rounded border border-slate-700 p-3" data-testid="mac-evidence-products">
          <h3 className="font-semibold">MacBook Pro Hub product payload inventory</h3>
          <p className="text-xs text-slate-400">Read-only inventory of this native Hub’s delivery root. A built payload is not activation or release acceptance. Native agents and packages outside that root are not covered; this is not a complete installed-software inventory.</p>
          {data.productInventory?.state !== "available"
            ? <p className="mt-2 text-xs text-amber-300">Inventory unavailable. Older Hub starts do not declare the delivery root; use the updated existing native start path. Do not infer installed products from the hosted catalogue.</p>
            : <>
              {data.productInventory.products.length === 0 && <p className="mt-2 text-xs">No product payload directories observed.</p>}
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {data.productInventory.products.map(product => <div key={product.id} className="text-xs">
                  <strong>{product.title}</strong> · {product.payloadState === "built-payload-present" ? "built web payload present — activation unverified" :
                    product.payloadState === "source-only" ? "source directory only — no built web payload observed" : "payload observation unavailable"}
                  {product.payloadModifiedAt && <p className="text-slate-400">Payload modified {product.payloadModifiedAt}; not a build-verification receipt.</p>}
                </div>)}
              </div>
              {data.productInventory.truncated && <p className="mt-2 text-xs text-amber-300">First 50 product directories shown; inventory is truncated.</p>}
            </>}
        </div>
      </div>}
    </section>
  );
}
