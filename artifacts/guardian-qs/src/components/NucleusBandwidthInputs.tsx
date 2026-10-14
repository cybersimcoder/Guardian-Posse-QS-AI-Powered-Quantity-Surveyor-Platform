import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { bandwidthSnapshotSchema, bandwidthNumbers } from "@workspace/api-client-react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { readHubOperatorJSON } from "@/lib/hub-operator-read";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";

/** The same owner-scoped byte basis consumed by the PCM bandwidth calculator. */
export function NucleusBandwidthInputs() {
  const auth = useAuth();
  const apiBase = getApiBase();
  const enabled = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const timer = setInterval(() => setNow(Date.now()), 5000); return () => clearInterval(timer); }, []);
  const query = useQuery({
    queryKey: ["nucleus-bandwidth-inputs", apiBase, operatorAuthSource(auth), auth.userId, enabled],
    enabled, staleTime: 5000, refetchInterval: 15000, retry: false,
    queryFn: async ({ signal }) => bandwidthSnapshotSchema.parse(await readHubOperatorJSON(
      apiBase, "/nucleus/bandwidth-measurement", auth.getApiToken, signal, false,
      operatorAuthSource(auth) === "platform" ? "omit" : "include")),
  });
  const numbers = enabled && !query.isError && query.fetchStatus !== "paused"
    ? bandwidthNumbers(query.data ?? null, now, 0) : null;
  const m = numbers ? query.data?.measurement : null;
  return <section className="rounded border border-cyan-900/50 p-3 text-sm" data-testid="nucleus-bandwidth-inputs">
    <h3 className="font-semibold text-cyan-200">PCM bandwidth calculator · measured input basis</h3>
    {m && numbers ? <p>Input {m.inputBytes.toLocaleString()} B · full payload {m.applicationPayloadBytes.toLocaleString()} B ·
      {" "}{numbers.savingsPercent.toFixed(2)}% payload savings/expansion · observed {m.observedAt}</p> :
      <p>No fresh accessible native roundtrip measurement. Calculator savings remain unmeasured.</p>}
    <p className="text-xs text-slate-400">Same read-only feed and 60-second freshness limit as the PCM Nucleus
      bandwidth calculator. Native-host samples only; no wire-byte measurement, independently verified
      receipt signature, PCM acceptance, or all-application coverage is inferred. Process-memory
      observations are not the retained receipt ledger.</p>
  </section>;
}
