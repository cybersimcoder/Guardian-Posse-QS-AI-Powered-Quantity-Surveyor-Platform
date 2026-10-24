import { useEffect, useState } from "react";
import { Link } from "wouter";
import { useAuth } from "@/lib/authContext";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { useNucleusOperatorTelemetry } from "@/hooks/use-nucleus-operator-telemetry";
import { compressionFreshness, receiptMetrics } from "@/lib/nucleus-operator-telemetry";
import { HubOperatorReadError } from "@/lib/hub-operator-read";
import { MacPublisherEnrollment } from "./MacPublisherEnrollment";
import { NucleusBandwidthInputs } from "./NucleusBandwidthInputs";

const LIVE_MS = 60_000;
const NA = "unavailable";

type Q = { isError: boolean; error: unknown; isPending: boolean; isFetching: boolean; fetchStatus?: string; dataUpdatedAt: number; data?: unknown };

const identityDenied = (q: { error: unknown }) =>
  q.error instanceof HubOperatorReadError && q.error.origin === "identity";

function readState(q: Q, now: number): { label: string; tone: "ok" | "warn" | "bad" | "idle" } {
  if (identityDenied(q)) return { label: "not authorized, cached data hidden", tone: "bad" };
  if (q.isError) return { label: q.data ? "failed, retained data NOT live" : "failed", tone: "bad" };
  if (q.fetchStatus === "paused") return { label: "paused, NOT live", tone: "warn" };
  if (q.isPending) return { label: "loading", tone: "idle" };
  if (!q.dataUpdatedAt) return { label: "no read", tone: "idle" };
  const age = now - q.dataUpdatedAt;
  if (age < 0) return { label: "clock gap, NOT live", tone: "warn" };
  if (age > LIVE_MS) return { label: "stale, NOT live", tone: "warn" };
  return { label: q.isFetching ? "refreshing" : "recent read", tone: "ok" };
}

const toneCls = {
  ok: "text-cyan-300 border-cyan-700/60 bg-cyan-950/40",
  warn: "text-amber-300 border-amber-700/60 bg-amber-950/30",
  bad: "text-rose-300 border-rose-700/60 bg-rose-950/30",
  idle: "text-slate-400 border-slate-700 bg-slate-900/60",
};

function Chip({ tone, children, id }: { tone: keyof typeof toneCls; children: React.ReactNode; id?: string }) {
  return <span data-testid={id} className={`inline-block rounded border px-1.5 py-0.5 font-mono text-[10px] uppercase tracking-wide transition-colors duration-200 ${toneCls[tone]}`}>{children}</span>;
}

const fmtBytes = (n: number | null | undefined) => (typeof n === "number" ? `${n.toLocaleString()} B` : NA);
const fmtFactor = (n: number | null | undefined) => (typeof n === "number" ? `${n.toFixed(2)}x` : NA);
const fmtSave = (n: number | null | undefined) => (typeof n === "number" ? `${n > 0 ? "+" : ""}${n.toFixed(1)}%` : NA);
const fmtTime = (s: string | null | undefined) => {
  if (!s) return NA;
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? NA : d.toLocaleString();
};
const upTone = (up?: boolean) => (up === true ? "ok" : up === false ? "bad" : "idle") as keyof typeof toneCls;

function Cell({ k, v, id }: { k: string; v: React.ReactNode; id?: string }) {
  return (
    <div className="min-w-0 rounded border border-slate-800 bg-[#081426] px-2.5 py-1.5">
      <div className="text-[10px] uppercase tracking-wider text-slate-500">{k}</div>
      <div className="truncate font-mono text-sm text-slate-100" data-testid={id}>{v}</div>
    </div>
  );
}

function Inner({ compact }: { compact: boolean }) {
  const t = useNucleusOperatorTelemetry();
  const [, setTick] = useState(0);
  // A poll may finish between timer ticks; assess it against this render's clock.
  const now = Date.now();
  const [selectedNodeId, setSelectedNodeId] = useState("");
  useEffect(() => {
    const id = setInterval(() => setTick(tick => tick + 1), 5000);
    return () => clearInterval(id);
  }, []);

  if (t.authState !== "ready") {
    return (
      <section data-testid="state-nucleus-auth" className="rounded-lg border border-amber-700/50 bg-amber-950/20 p-3 text-xs text-amber-200">
        {t.authState === "loading" ? "Checking session. No Nucleus telemetry is shown until the session is ready."
          : t.authState === "signed-out" ? "Signed out. Sign in to read Nucleus telemetry. No cached data is displayed."
            : "Session error. Nucleus telemetry is hidden until the API session is restored."}
      </section>
    );
  }

  const { field, nucleus, local, health } = t;
  const fd = identityDenied(field) ? undefined : field.data;
  const cloudRuntime = t.runtimeScope === "api-host";
  const nd = cloudRuntime || identityDenied(nucleus) ? undefined : nucleus.data;
  const ld = cloudRuntime || identityDenied(local) ? undefined : local.data;
  const hd = identityDenied(health) ? undefined : health.data;
  const runtimeNA = cloudRuntime ? "Native Hub only" : NA;
  const nodes = fd?.nodes ?? [];
  const fieldState = readState(field as Q, now);
  const nucState = readState(nucleus as Q, now);
  const locState = readState(local as Q, now);
  const hlState = readState(health as Q, now);
  const capturedMs = fd?.capturedAt ? Date.parse(fd.capturedAt) : NaN;
  const capAge = Number.isNaN(capturedMs) ? null : now - capturedMs;
  const fieldOld = fieldState.tone !== "ok" || capAge === null || capAge < 0 || capAge > LIVE_MS;
  const fieldOldReason = fieldState.tone !== "ok" ? fieldState.label
    : capAge === null ? "capture time unavailable"
      : capAge < 0 ? "capture time ahead of browser clock" : "snapshot aged out";
  const manifest = ld?.runtime?.manifest;
  const integ = ld?.runtime?.eventIntegrity;
  const selectedNode = nodes.find((n) => n.nodeId === selectedNodeId) ??
    nodes.find((n) => (n.latestReceipt?.compressionRatio ?? 0) > 0) ?? nodes[0];
  const selectedReceipt = selectedNode?.latestReceipt ?? null;
  const selectedMetrics = receiptMetrics(selectedReceipt);
  const selectedFreshness = compressionFreshness(fd, selectedReceipt, now, field.dataUpdatedAt,
    field.isError, field.fetchStatus === "paused");

  const states = [
    ["field", fieldState],
    ["nucleus", cloudRuntime ? { tone: "warn" as const, label: "native source required" } : nucState],
    ["local", cloudRuntime ? { tone: "warn" as const, label: "not queried from cloud" } : locState], ["host", hlState],
  ] as const;

  const strip = (
    <div className="flex flex-wrap items-center gap-1.5" data-testid="strip-nucleus-status">
      <Chip tone={!cloudRuntime && nucState.tone === "ok" && nd ? upTone(nd.encoder.up) : "warn"}>{cloudRuntime ? "encoder: native source required" : `encoder reported ${nd ? (nd.encoder.up ? "up" : "down") : NA}`}</Chip>
      <Chip tone={!cloudRuntime && nucState.tone === "ok" && nd ? upTone(nd.decoder.up) : "warn"}>{cloudRuntime ? "decoder: native source required" : `decoder reported ${nd ? (nd.decoder.up ? "up" : "down") : NA}`}</Chip>
      <Chip tone={locState.tone === "ok" && ld?.runtime.ready ? "ok" : "warn"}>LSOA runtime {ld ? (ld.runtime.ready ? "ready" : "not ready") : NA}</Chip>
      <Chip tone={fieldOld || !nodes.length ? "warn" : "ok"}>{!fd ? "field unavailable"
        : !nodes.length ? fieldOld ? "field: last-known empty result" : "field: no owned node records"
          : `field ${nodes.length} node${nodes.length === 1 ? "" : "s"}`}</Chip>
      {states.map(([n, s]) => <Chip key={n} tone={s.tone} id={`status-nucleus-${n}`}>{n}: {s.label}</Chip>)}
      <button type="button" onClick={t.refresh} data-testid="button-nucleus-refresh"
        className="ml-auto rounded border border-cyan-800 px-2 py-0.5 font-mono text-[10px] uppercase tracking-wide text-cyan-300 transition-colors hover:bg-cyan-950/60">Refresh</button>
    </div>
  );

  const head = (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h2 className="font-mono text-xs font-bold uppercase tracking-[0.2em] text-cyan-300">Nucleus operator readout</h2>
      <span className="text-[10px] text-slate-500">Read-only. Latest receipt per node, not an aggregate.</span>
    </div>
  );
  const compressionReadout = (
    <div className="space-y-2" data-testid="compression-readout">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <label className="text-slate-400">Compression source
          <select aria-label="Compression source" data-testid="select-compression-node"
            value={selectedNode?.nodeId ?? ""} onChange={(event) => setSelectedNodeId(event.target.value)}
            className="ml-2 w-60 max-w-full rounded border border-slate-700 bg-[#081426] px-2 py-1 text-slate-200">
            {!nodes.length && <option value="">No owned field node available</option>}
            {nodes.map((n) => <option key={n.nodeId} value={n.nodeId}>{n.nodeLabel} · {n.nodeId}</option>)}
          </select>
        </label>
        <Chip id="status-compression-receipt" tone={selectedFreshness === "recent" ? "ok" : "warn"}>{selectedFreshness}</Chip>
        <span className="text-slate-400">Receipt {selectedReceipt?.receiptId ?? NA} · {selectedReceipt?.verification ?? "unverified"}</span>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Cell k="Nodes in owner snapshot" id="metric-field-node-count" v={fd && !field.isError ? nodes.length : NA} />
        <Cell k="Input · latest receipt" id="metric-compression-input" v={fmtBytes(selectedMetrics.inputBytes)} />
        <Cell k="Reported payload factor" id="metric-compression-factor" v={fmtFactor(selectedMetrics.reportedFactor)} />
        <Cell k="Derived payload savings" id="metric-compression-savings" v={fmtSave(selectedMetrics.payloadSavingsPercent)} />
        <Cell k="Delivered / wire bytes" id="metric-compression-delivered" v="unavailable" />
      </div>
      {compact && fieldOld && fd && <p className="text-xs text-amber-300">
        Field snapshot is not current ({fieldOldReason}). Last-known values only.
      </p>}
      {fd && !fieldOld && nodes.length === 0 && (
        <p data-testid="state-nucleus-no-publisher" className="rounded border border-amber-800/60 p-2 text-xs text-amber-200">
          No owner-bound Nucleus field nodes or compression receipts are available for this identity.
          The authenticated read succeeded; this is not an admin-permission error.
          An enrolled Mac/Pi publisher must send signed telemetry before compression readings appear.
          A healthy API endpoint alone does not supply those readings.
        </p>
      )}
      <p className="text-[10px] text-slate-400">
        Latest receipt only, not total savings. Factor is input/output as reported; derived savings
        exclude unreported transport overhead. Processing time and byte-exact round trip: not reported.
      </p>
      {field.isError && <p className="text-xs text-amber-300">{(field.error as Error)?.message ?? "Compression source unavailable"}</p>}
      {fd?.truncated && <p className="text-xs text-amber-300">Node list is truncated. No fleet totals are inferred.</p>}
    </div>
  );
  const mirrorReadout = !cloudRuntime && (
    <div data-testid="dual-delivery-readout" className="space-y-2 rounded border border-slate-700 bg-slate-900/40 p-3 text-xs">
      <h3 className="font-mono text-cyan-300">Hosted telemetry delivery · Mac publisher report</h3>
      {(["encoder", "decoder"] as const).map(mode => {
        const mirror = nd?.[mode].telemetryMirror;
        const retained = nucState.tone !== "ok";
        const acknowledgement = mirror?.lastAcknowledgedAt ? Date.parse(mirror.lastAcknowledgedAt) : NaN;
        const recent = Number.isFinite(acknowledgement) && acknowledgement <= now && now - acknowledgement <= LIVE_MS;
        const state = retained ? "unavailable / retained, NOT live" : !mirror ? "unavailable, not configured or unsupported" :
          mirror.state === "accepted" && !recent ? "historical acknowledgement, NOT live" : mirror.state;
        return <div key={mode} data-testid={`mirror-${mode}`} className="break-words text-slate-300">
          <strong>{mode}</strong>: {state}
          {mirror && !retained && <span> · {mirror.queuedEvents} queued · receiver {mirror.destination}
            {" · "}accepted heartbeat #{mirror.accepted.heartbeat}, receipt #{mirror.accepted.receipt}
            {" · "}last acknowledgement {fmtTime(mirror.lastAcknowledgedAt)}
            {mirror.errorCode && ` · ${mirror.errorCode}`}
          </span>}
        </div>;
      })}
      <p className="text-[10px] text-slate-400">A publisher acknowledgement is not hosted dashboard readback, independent Mac identity, command execution or production acceptance. Raw source data and session keys are not mirrored.</p>
    </div>
  );

  if (compact) {
    return (
      <section data-testid="nucleus-operator-telemetry-compact" className="space-y-2 rounded-xl border border-cyan-900/50 bg-[#06101c] px-4 py-3 md:px-6">
        <details className="mx-auto max-w-6xl space-y-2" data-testid="nucleus-compact-details">
          <summary className="cursor-pointer py-2 text-sm font-semibold text-cyan-300">
            Nucleus compression receipts · {fieldOld ? "read not current" : nodes.length ? `${nodes.length} owned node records` : "no owner-bound publisher"}
          </summary>
          {head}
          {cloudRuntime ? <div className="space-y-2 text-xs text-slate-300" data-testid="cloud-nucleus-scope">
            <p>Cloud view: receipt delivery only. Native encoder, decoder and LSOA process checks run on the installed Hub, not this cloud API host.</p>
            <button type="button" onClick={t.refresh} className="min-h-10 rounded border border-cyan-800 px-3 text-cyan-300">Refresh receipt view</button>
          </div> : strip}
          {cloudRuntime && !nodes.length ? <p className="rounded border border-slate-700 p-3 text-xs text-slate-300">
            {field.isError ? "The owner-bound receipt read failed. No cached compression values are displayed."
              : field.isPending ? "Loading owner-bound Nucleus receipts."
              : fieldOld ? "The receipt view is stale or paused. Refresh before using it."
              : "The read succeeded, but this account has no owner-bound Nucleus publishers or signed compression receipts. Fleet heartbeats above do not supply compression measurements."}
          </p> : compressionReadout}
          {!cloudRuntime && mirrorReadout}
          <p className="text-[10px] text-slate-400">API host: {hd?.runtime ? `${hd.runtime.platform}/${hd.runtime.arch}` : NA}. API scope only, not independent Mac identity.</p>
          <div className="flex flex-wrap gap-3 text-[11px]">
            <Link href="/hub-governance" data-testid="link-operator-view" className="text-cyan-300 underline">Mac Hub Operator View</Link>
          </div>
        </details>
      </section>
    );
  }

  return (
    <section data-testid="nucleus-operator-telemetry" className="space-y-4 rounded-xl border border-cyan-900/60 bg-[#06101c] p-4 text-slate-200">
      <NucleusBandwidthInputs />
      {head}
      {strip}
      {mirrorReadout}
      <p className="rounded border border-slate-700 bg-slate-900/40 p-3 text-xs text-slate-300" data-testid="native-source-scope">
        Local LSOA compression status is restricted to a loopback Hub. Cloud/path-routed requests
        are deliberately denied; HTTP 403 here is not evidence that the server is offline.
        Use the authorized native Hub for that runtime. Field compression metrics need actual
        receipts from nodes owned by this account; missing receipts are not zero savings or a service outage.
        A recent read of zero owned nodes does not mean there are zero nodes on the Mac.
        {" "}Live cloud metrics require enrolled, owner-bound nodes sending signed heartbeats and receipts to this production API.
        A successful API read is not a successful data handoff. Cloud reads do not probe native codec ports.
        The Mac-local operational evidence above is a separate, privileged source; it never imports
        other owners' node identities into this list.
      </p>
      <MacPublisherEnrollment onEnrolled={t.refresh} />
      {compressionReadout}

      <div className="grid gap-2 rounded-lg border border-slate-800 bg-[#081426] p-3 text-xs leading-relaxed text-slate-300 md:grid-cols-2">
        <p><strong className="text-cyan-300">NC2 baseline.</strong> Retain the lossless baseline. A field receipt's factor alone does not identify its codec profile.</p>
        <p><strong className="text-amber-300">PCM/GCQ codebook comparison.</strong> Compare an approved workload-specific candidate with NC2; evaluation and activation remain separate approved actions.</p>
        <p><strong className="text-slate-100">Overhead and corrections.</strong> Count codebook delivery, corrections, headers and framing before claiming net savings. Expansion shows as negative savings, unclamped.</p>
        <p><strong className="text-slate-100">Byte-exact verification required.</strong> Verification and hash chain below are separate checks and neither is a byte-exact decode claim.</p>
        <p className="md:col-span-2">PCM governance controls approval and evidence; those receipts are not additional compression. Measure the codec and full delivered artifact on identical inputs.</p>
      </div>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Cell k="Encoder" v={nd ? `${nd.encoder?.up ? "up" : "down"} / ${nd.encoder?.mode ?? NA}` : runtimeNA} />
        <Cell k="Decoder" v={nd ? `${nd.decoder?.up ? "up" : "down"} / ${nd.decoder?.mode ?? NA}` : runtimeNA} />
        <Cell k="Reported encoder blocks" v={typeof nd?.encoder?.blocksEncoded === "number" ? nd.encoder.blocksEncoded.toLocaleString() : runtimeNA} />
        <Cell k="Reported chain depth" v={typeof nd?.chainDepth === "number" && nd.chainDepth >= 0 ? nd.chainDepth.toLocaleString() : runtimeNA} />
        <Cell k="Codec" v={manifest ? `${manifest.codec.id} ${manifest.codec.version}` : runtimeNA} />
        <Cell k="Codebook" v={manifest ? `${manifest.codebook.status}${manifest.codebook.governanceOnly ? " (governance only)" : ""}` : runtimeNA} />
        <Cell k="RTOS validation" v={manifest ? `${manifest.rtosValidation.status} / ${manifest.rtosValidation.mode}${manifest.rtosValidation.onTarget ? "" : " / off-target"}` : runtimeNA} />
        <Cell k="Local events" v={integ ? `${integ.count} ${integ.valid ? "chain valid" : "chain INVALID"}` : runtimeNA} />
      </div>
      <p className="text-[10px] text-slate-400">Codec status source: {cloudRuntime ? "not queried on this cloud API; native Hub required" : nd?.mode ?? NA}. Runtime counters are not an owner-workload savings total. Local LSOA runtime readiness does not prove the desktop GUI is open.</p>
      {ld?.runtime?.error && <p className="text-xs text-rose-300">Local runtime: {String(ld.runtime.error)}</p>}
      {manifest?.codec?.fingerprint && <p className="break-all font-mono text-[10px] text-slate-500">codec fingerprint {manifest.codec.fingerprint}{manifest.codebook.sha256 ? ` / codebook sha256 ${manifest.codebook.sha256}` : ""}</p>}

      <div>
        <h3 className="mb-1 font-mono text-[11px] uppercase tracking-widest text-slate-400">Field nodes (latest receipt each)</h3>
        {fieldOld && fd && <p className="mb-1 text-xs text-amber-300" data-testid="text-field-stale">
          Field snapshot is not current ({fieldOldReason}). {nodes.length ? "Rows are retained, not live." : "Last-known empty result only."}
        </p>}
        {fd?.truncated && <p className="mb-1 text-xs text-amber-300">Node list truncated by the server.</p>}
        {!fd ? <p className="text-sm text-slate-400" data-testid="state-field-empty">{identityDenied(field)
          ? "Field read not authorized. Cached field data is hidden."
          : field.fetchStatus === "paused" ? "Field read paused. No snapshot available."
            : field.isError ? "Field data unavailable. Latest read failed."
              : field.isPending ? "Loading field nodes" : "Field data unavailable."}</p>
          : nodes.length === 0 ? <p className="text-sm text-slate-300" data-testid="state-field-none">{fieldOld
            ? "The last-known snapshot contained no visible field nodes. A current read is required."
            : "Read succeeded. No field nodes are visible to this verified identity."}</p> : (
            <div className={`overflow-x-auto rounded border border-slate-800 transition-opacity duration-300 ${fieldOld ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[860px] text-left font-mono text-[11px]" data-testid="table-nucleus-nodes">
                <thead className="bg-[#081426] text-[10px] uppercase tracking-wider text-slate-500">
                   <tr>{["Node", "Heartbeat", "Receipt", "Input", "Reported factor", "Payload savings (derived)", "Receipt verification", "Hash chain"].map((h) => <th key={h} className="px-2 py-1.5 font-medium">{h}</th>)}</tr>
                </thead>
                <tbody>
                  {nodes.map((n) => {
                    const r = n.latestReceipt;
                    const m = r ? receiptMetrics(r) : null;
                     const freshness = compressionFreshness(fd, r, now, field.dataUpdatedAt,
                       field.isError, field.fetchStatus === "paused");
                     const heartbeatAge = now - Date.parse(n.lastHeartbeatAt ?? "");
                     const heartbeatRecent = n.active && !fieldOld && heartbeatAge >= 0 &&
                       heartbeatAge <= (fd?.freshnessSeconds ?? 150) * 1000;
                    return (
                      <tr key={n.nodeId} className="border-t border-slate-800 align-top" data-testid={`row-nucleus-node-${n.nodeId}`}>
                        <td className="px-2 py-1.5"><div className="text-slate-100">{n.nodeLabel}</div><div className="text-[10px] text-slate-500">{n.mode}{n.active ? "" : " / inactive"}</div></td>
                         <td className="px-2 py-1.5"><Chip tone={heartbeatRecent ? "ok" : "warn"}>{heartbeatRecent ? "recent" : n.lastHeartbeatAt ? "historical" : "never"}</Chip><div className="mt-0.5 text-[10px] text-slate-500">{fmtTime(n.lastHeartbeatAt)}</div></td>
                         <td className="px-2 py-1.5">{r ? <>{r.type} #{r.sequence}<div className="text-[10px] text-slate-500">{fmtTime(r.eventTs)}</div><Chip tone={freshness === "recent" ? "ok" : "warn"}>{freshness}</Chip></> : NA}</td>
                        <td className="px-2 py-1.5">{fmtBytes(m?.inputBytes)}</td>
                        <td className="px-2 py-1.5">{fmtFactor(m?.reportedFactor)}</td>
                        <td className={`px-2 py-1.5 ${typeof m?.payloadSavingsPercent === "number" && m.payloadSavingsPercent < 0 ? "text-rose-300" : ""}`}>{fmtSave(m?.payloadSavingsPercent)}</td>
                        <td className="px-2 py-1.5">{r ? <Chip tone={r.verification === "verified" ? "ok" : r.verification === "failed" ? "bad" : "idle"}>{r.verification}{r.failedBlocksCount ? ` / ${r.failedBlocksCount} failed` : ""}</Chip> : NA}</td>
                        <td className="px-2 py-1.5">{r ? <Chip tone={r.chainValid === true ? "ok" : r.chainValid === false ? "bad" : "idle"}>{r.chainValid === null ? "unknown" : r.chainValid ? "valid" : "broken"}</Chip> : NA}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>)}
        <p className="mt-1 text-[10px] text-slate-500">Delivered bytes, wire bytes, processing time and round trip: not reported. A recent heartbeat does not make an old compression receipt current.</p>
      </div>

      <p className="font-mono text-[11px] text-slate-400" data-testid="text-nucleus-host">
        API host: {hd?.runtime ? `${hd.runtime.platform}/${hd.runtime.arch} (scope ${hd.runtime.scope ?? "api-host"}, not a verified Mac)` : "runtime not reported"}
        {fd?.capturedAt ? ` / field captured ${fmtTime(fd.capturedAt)}` : ""}
      </p>

      <nav className="flex flex-wrap gap-2 text-xs" aria-label="Related read-only views">
        {hd?.deployment?.profile === "all-in-one" && (
          <p className="basis-full text-xs text-slate-400" data-testid="text-hub-all-in-one">
            Configured all-in-one Hub · Pis optional · GP intelligence: {hd.deployment.intelligenceMode}.
            {" "}Always-on requested; native power verification required. Corrective changes require exact-target approval.
            {" "}This profile is not production or mission acceptance.
          </p>
        )}
        <Link href="/pcm4-stack" data-testid="link-pcm4-stack" className="rounded border border-amber-800/70 px-2 py-1 text-amber-300 transition-colors hover:bg-amber-950/40">Codebook evaluation (separate approval required)</Link>
        <Link href="/nucleus-kiss-suite" data-testid="link-nucleus-kiss-suite" className="rounded border border-cyan-800/70 px-2 py-1 text-cyan-300 transition-colors hover:bg-cyan-950/40">Evaluation testbed</Link>
        <Link href="/lsoa-dashboard" data-testid="link-lsoa-dashboard" className="rounded border border-slate-700 px-2 py-1 text-slate-300 transition-colors hover:bg-slate-800">LSOA dashboard</Link>
      </nav>
    </section>
  );
}

export function NucleusOperatorTelemetry({ compact = false }: { compact?: boolean }) {
  const auth = useAuth();
  const key = `${operatorAuthSource(auth)}:${auth.userId ?? ""}:${auth.isSignedIn}`;
  return <Inner key={key} compact={compact} />;
}
export default NucleusOperatorTelemetry;
