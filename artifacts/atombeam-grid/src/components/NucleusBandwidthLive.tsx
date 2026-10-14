import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { customFetch, LOCAL_OPERATOR_CHANGED_EVENT, getVerifiedLocalOperatorToken } from "@workspace/api-client-react";
import { API_BASE, LOCAL_HUB_MODE } from "@/lib/api";
import { bandwidthSnapshotSchema, bandwidthNumbers, type BandwidthSnapshot } from "@/lib/nucleusBandwidthMeasurement";

const localToken = () => getVerifiedLocalOperatorToken(API_BASE);
export function NucleusBandwidthLive({ pricePerMiB }: { pricePerMiB: number }) {
  return LOCAL_HUB_MODE ? <Reader getToken={localToken} identity="local" pricePerMiB={pricePerMiB} /> :
    <HostedReader pricePerMiB={pricePerMiB} />;
}
function HostedReader({ pricePerMiB }: { pricePerMiB: number }) {
  const { getToken, userId, isLoaded, isSignedIn } = useAuth();
  return <Reader key={isLoaded && isSignedIn ? userId : "signed-out"} getToken={getToken} identity={isLoaded && isSignedIn ? userId ?? "" : ""}
    pricePerMiB={pricePerMiB} />;
}
export function Reader({ getToken, identity, pricePerMiB }: {
  getToken: () => Promise<string | null>; identity: string; pricePerMiB: number;
}) {
  const [data, setData] = useState<BandwidthSnapshot | null>(null);
  const [status, setStatus] = useState("Checking measurement feed…");
  const [now, setNow] = useState(Date.now());
  const [sessionRevision, setSessionRevision] = useState(0);
  useEffect(() => {
    const changed = () => { setData(null); setSessionRevision(v => v + 1); };
    window.addEventListener(LOCAL_OPERATOR_CHANGED_EVENT, changed);
    return () => window.removeEventListener(LOCAL_OPERATOR_CHANGED_EVENT, changed);
  }, []);
  useEffect(() => {
    setData(null);
    if (!identity) { setStatus("Sign in to read your measurement feed."); return; }
    let active = true, busy = false;
    const controller = new AbortController();
    const read = async () => {
      if (busy) return;
      busy = true;
      const request = new AbortController();
      const abort = () => request.abort();
      controller.signal.addEventListener("abort", abort, { once: true });
      const timeout = window.setTimeout(abort, 12000);
      try {
        const token = await getToken();
        if (!active) return;
        const raw = await customFetch(`${API_BASE}nucleus/bandwidth-measurement`, {
          signal: request.signal, cache: "no-store", credentials: "omit",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const value = bandwidthSnapshotSchema.parse(raw);
        if (active) { setData(value); setStatus(value.status); setNow(Date.now()); }
      } catch {
        if (active) { setData(null); setStatus("Measurement feed unavailable or access denied."); }
      } finally {
        window.clearTimeout(timeout);
        controller.signal.removeEventListener("abort", abort);
        busy = false;
      }
    };
    void read();
    const poll = window.setInterval(() => { setNow(Date.now()); void read(); }, 15_000);
    return () => { active = false; controller.abort(); window.clearInterval(poll); };
  }, [getToken, identity, sessionRevision]);
  const numbers = bandwidthNumbers(data, now, pricePerMiB);
  const m = data?.measurement;
  return <section className="space-y-4 rounded-xl border border-border/40 p-5" data-testid="nucleus-live-bandwidth">
    <h3 className="font-semibold">Live native Nucleus bandwidth inputs</h3>
    <p className="text-sm text-muted-foreground">Read-only refresh every 15 seconds. Successful existing
      native-host roundtrips supply the byte counts; this page does not start captures or agent actions.</p>
    {!numbers || !m ? <p role="status">{numbers === null && data?.status === "recent" ? "Measurement expired or source clock differs." :
      status === "unavailable" ? "No verified native roundtrip observed for this session." :
      status === "stale" ? "Measurement is stale; savings are unmeasured." : status}</p> :
      <>
        <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Metric name="Input bytes" value={`${m.inputBytes.toLocaleString()} B`} />
          <Metric name="Full serialized payload" value={`${m.applicationPayloadBytes.toLocaleString()} B`} />
          <Metric name="Payload ratio" value={`${numbers.ratio.toFixed(3)}×`} />
          <Metric name="Payload savings / expansion" value={`${numbers.savingsPercent.toFixed(2)}%`} />
          <Metric name="Modeled sample cost difference" value={`$${numbers.sampleCostDifference.toFixed(6)}`} />
          <Metric name="API-observed input rate" value={numbers.apiInputBytesPerSecond === null ? "Unmeasured" : `${numbers.apiInputBytesPerSecond.toFixed(0)} B/s`} />
        </dl>
        <p className="break-all text-xs text-muted-foreground">Source: {m.source} · observed {m.observedAt}<br />
          Encoder: {m.encoderReference} · Decoder: {m.decoderReference}</p>
      </>}
    <p className="text-xs text-muted-foreground">The byte basis includes the complete application payload,
      not just codewords. Transport overhead and wire savings are unmeasured. Cost uses the selected
      modeled price per MiB for this sample only—not an annual fleet forecast. Request timing is not
      codec-only timing, link capacity or latency reduction.</p>
    <p className="text-xs text-muted-foreground">Operational response validation is not independent receipt
      signature verification or PCM/VeriGate acceptance. Codec/book matching and all-application coverage
      remain unqualified. Observations are owner-scoped process memory, expire after 60 seconds,
      and disappear on API restart; this is not the retained evidence ledger.</p>
  </section>;
}
function Metric({ name, value }: { name: string; value: string }) {
  return <div><dt className="text-xs text-muted-foreground">{name}</dt><dd className="font-mono text-lg">{value}</dd></div>;
}
