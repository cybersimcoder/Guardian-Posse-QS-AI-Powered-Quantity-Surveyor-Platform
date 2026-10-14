import { useEffect, useState } from "react";
import { useGpRelayTelemetry } from "@/hooks/use-gp-relay-telemetry";
import { gpPcmRegistryIssues, gpReadDisplayable, gpReadFresh } from "@/lib/gp-relay-telemetry";

const unknown = "Not reported";
const flag = (value: boolean | undefined) => value === undefined ? unknown : value ? "Yes" : "No";
const number = (value: number | undefined) => value === undefined ? unknown : value.toLocaleString();

export function GpRelayTelemetry() {
  const t = useGpRelayTelemetry();
  const [, setTick] = useState(0);
  // Read the clock on every render: a successful poll can arrive between ticks.
  // Using a stored tick timestamp makes its newer dataUpdatedAt look future-dated.
  const now = Date.now();
  useEffect(() => {
    const timer = setInterval(() => setTick(tick => tick + 1), 5000);
    return () => clearInterval(timer);
  }, []);
  const pcmFresh = t.enabled && gpReadFresh(t.telemetry, t.telemetry.data?.relay_generated_at, now);
  const chainFresh = t.enabled && gpReadFresh(t.governance, t.governance.data?.generated_at, now);
  const data = gpReadDisplayable(t.telemetry, t.telemetry.data?.relay_generated_at, now, t.enabled)
    ? t.telemetry.data : undefined;
  const chain = gpReadDisplayable(t.governance, t.governance.data?.generated_at, now, t.enabled)
    ? t.governance.data : undefined;
  const state = (query: { isError: boolean; isPending: boolean; error?: unknown; fetchStatus?: string },
    fresh: boolean, retained: boolean) =>
    !t.enabled ? "Sign in with an authorized session" : query.isError
      ? `${query.error instanceof Error ? query.error.message : "Read failed — connection or schema requires review"}${retained ? " — last-known snapshot only, not current" : ""}`
      : query.isPending ? "Loading" : fresh ? "Recent receiver snapshot"
        : query.fetchStatus === "paused" ? "Polling paused — not current"
          : "Snapshot stale — not current";
  const registryIssues = data ? gpPcmRegistryIssues(data.pcm) : [];
  const metrics = [
    ["GP overall boot complete", flag(data?.boot_complete)],
    ["PCM registry boot complete", flag(data?.pcm?.boot_complete)],
    ["PCM registered / loaded", data?.pcm
      ? `${number(data.pcm.total_registered)} / ${number(data.pcm.total_loaded)}` : unknown],
    ["PCM load failures", number(data?.pcm?.total_failed)],
    ["GP Governor enabled", flag(data?.governor?.enabled)],
    ["Receiver telemetry raw / compressed bytes", data?.telemetry
      ? `${number(data.telemetry.raw_bytes)} / ${number(data.telemetry.compressed_bytes)}` : unknown],
  ];
  return <section id="gp-relay-telemetry" aria-labelledby="gp-relay-title"
    className="space-y-3 rounded-xl border border-cyan-900 bg-[#081426] p-4" data-testid="gp-relay-telemetry">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 id="gp-relay-title" className="font-semibold text-cyan-200">GP Relay · PCM receiver telemetry</h2>
      <button type="button" onClick={t.refresh} disabled={!t.enabled}
        className="rounded border border-cyan-800 px-3 py-1 text-xs disabled:opacity-40">Refresh GP reads</button>
    </div>
    <p className="text-xs text-slate-400">
      Source: gpcybersecurity.com via this configured API. Authenticated admin reads poll every 15 seconds.
      This is GP receiver data, not proof of Mac/Pi execution or Nucleus NC2 roundtrip.
    </p>
    <p role="status" className="text-xs text-slate-300">PCM feed: {state(t.telemetry, pcmFresh, !!data)}</p>
    {data && !pcmFresh && <p className="rounded border border-amber-800 p-2 text-xs text-amber-200" data-testid="pcm-historical-snapshot">
      Displaying last-known receiver values, not current telemetry. Last successful read: {new Date(t.telemetry.dataUpdatedAt).toISOString()}.
    </p>}
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      {metrics.map(([label, value]) => <div key={label} className="rounded border border-slate-800 p-2">
        <div className="text-xs text-slate-400">{label}</div><div className="font-mono text-sm">{value}</div>
      </div>)}
    </div>
    {registryIssues.length > 0 &&
      <p className="rounded border border-amber-800 bg-amber-950/30 p-2 text-xs text-amber-200">
        PCM registry requires review{!pcmFresh ? " in the last-known snapshot" : ""}: {registryIssues.join("; ")}.
        {" "}Overall boot and Governor enabled do not prove all-action PCM coverage.
      </p>}
    {data && registryIssues.length === 0 && <p className="text-xs text-slate-400">
      Reported registry counts reconcile. This does not prove all-action PCM coverage.
    </p>}
    <p className="text-xs">Governance feed: {state(t.governance, chainFresh, !!chain)}.
      {" "}Receiver-reported chain status: {chain?.govround_chain?.integrity_status ?? unknown}.</p>
    {chain && !chainFresh && <p className="text-xs text-amber-200" data-testid="governance-historical-snapshot">
      Governance chain status is last-known, not current. Snapshot generated: {chain.generated_at}.
    </p>}
    <p className="text-xs text-slate-400">
      Snapshot generated: {data?.relay_generated_at ?? unknown}. Counters are receiver-reported cumulative values,
      not measured throughput or your platform's compression savings.
    </p>
    <p className="rounded border border-amber-900/60 p-2 text-xs text-amber-100">
      Legacy HMAC authenticates the request; this feed does not independently verify response signatures.
      End-to-end CRTA acceptance remains unverified: separate evidence binding, receipt acknowledgement and retained receiver readback are required.
    </p>
  </section>;
}
