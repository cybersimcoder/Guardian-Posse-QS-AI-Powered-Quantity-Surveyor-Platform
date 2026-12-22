import { useState, useEffect, useCallback } from "react";
import { getApiBase } from "@/lib/api";
import { useAuth } from "@/lib/authContext";
import { hubFetch } from "@/lib/hubToken";
import { Shield, RefreshCw, AlertTriangle, CheckCircle2 } from "lucide-react";

interface Pi2ReceiptSummary {
  receiptId: string;
  sequence: number;
  kind: string;
  nodeId: string | null;
  verdict: "verified" | "caveated" | "rejected";
  ed25519Verified: boolean | null;
  latencyMicros: number;
  issuedAt: string;
}

interface Pi2PosturePayload {
  contractVersion: string;
  verifier: string;
  totalReceipts: number;
  verified: number;
  caveated: number;
  rejected: number;
  chainIntegrity: "intact" | "fractured" | "empty";
  chainBreakReason: string | null;
  recentReceipts: Pi2ReceiptSummary[];
}

interface Pi2PostureApiResponse {
  configured: boolean;
  reachable: boolean;
  pi2Url: string | null;
  posture: Pi2PosturePayload | null;
  error?: string;
}

export function Pi2VerigatePostureCard() {
  const { userId } = useAuth();
  const [data, setData] = useState<Pi2PostureApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await hubFetch(`${getApiBase()}/api/telemetry/verigate-pi2/posture`, { method: "GET" }, userId);
      if (!res.ok) {
        setFetchError(`HTTP ${res.status}`);
        return;
      }
      const json = (await res.json()) as Pi2PostureApiResponse;
      setData(json);
      setFetchError(null);
    } catch (err) {
      setFetchError(err instanceof Error ? err.message : "Request failed");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 10_000);
    return () => window.clearInterval(timer);
  }, [load]);

  if (loading && !data) {
    return (
      <section className="mx-auto max-w-6xl px-4 py-4">
        <div className="rounded-lg border border-slate-700/60 bg-slate-900/70 p-4 text-sm text-slate-300">
          Checking Pi 2 VeriGate Verifier posture…
        </div>
      </section>
    );
  }

  const posture = data?.posture;
  const chainColor =
    posture?.chainIntegrity === "intact"
      ? "bg-emerald-950/80 text-emerald-300 border-emerald-700/60"
      : posture?.chainIntegrity === "fractured"
        ? "bg-rose-950/80 text-rose-300 border-rose-700/60"
        : "bg-slate-800 text-slate-300 border-slate-600/60";

  return (
    <section className="mx-auto max-w-6xl px-4 py-4" data-testid="pi2-verigate-posture-card">
      <div className="rounded-xl border border-slate-700/70 bg-slate-900/80 p-5 text-slate-100 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2.5">
            <Shield className="h-5 w-5 text-emerald-400" />
            <div>
              <h2 className="text-base font-semibold tracking-tight text-white">
                Pi 2 Independent VeriGate Posture
              </h2>
              <p className="text-xs text-slate-400">
                Local Pi 1 (Encoder) → Mac Hub (Decoder) → Pi 2 Verifier · Pen Testing role preserved
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {posture && (
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold uppercase ${chainColor}`}>
                Chain: {posture.chainIntegrity}
              </span>
            )}
            <button
              type="button"
              onClick={() => void load()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-slate-700"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Refresh
            </button>
          </div>
        </div>

        {fetchError ? (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-700/50 bg-amber-950/40 p-3 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>Unable to query Hub VeriGate posture endpoint ({fetchError}).</span>
          </div>
        ) : !data?.configured ? (
          <div className="mt-3 rounded-md border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-300">
            Not configured. Add <code>VERIGATE_PI2_URL=http://100.118.119.65:7440</code> to your Mac Hub{" "}
            <code>.env.offline</code> and restart the Hub to view live Pi 2 verification posture here.
          </div>
        ) : !data.reachable || !posture ? (
          <div className="mt-3 flex items-center gap-2 rounded-md border border-amber-700/50 bg-amber-950/40 p-3 text-xs text-amber-200">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              Pi 2 VeriGate at <code>{data.pi2Url}</code> is currently unreachable
              {data.error ? ` (${data.error})` : ""}. Pi 1 → Hub ingest continues unaffected.
            </span>
          </div>
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Total Receipts</div>
                <div className="mt-1 text-2xl font-bold text-white">{posture.totalReceipts}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Verified</div>
                <div className="mt-1 text-2xl font-bold text-emerald-400">{posture.verified}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Caveated</div>
                <div className="mt-1 text-2xl font-bold text-amber-400">{posture.caveated}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Rejected</div>
                <div className="mt-1 text-2xl font-bold text-rose-400">{posture.rejected}</div>
              </div>
              <div className="rounded-lg border border-slate-800 bg-slate-950/60 p-3">
                <div className="text-[11px] uppercase tracking-wider text-slate-400">Contract</div>
                <div className="mt-1 text-lg font-semibold text-slate-200">v{posture.contractVersion}</div>
              </div>
            </div>

            {posture.recentReceipts.length > 0 && (
              <div className="mt-4 overflow-x-auto rounded-lg border border-slate-800">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-950/80 text-slate-400">
                    <tr>
                      <th className="px-3 py-2">#</th>
                      <th className="px-3 py-2">Node</th>
                      <th className="px-3 py-2">Verdict</th>
                      <th className="px-3 py-2">Ed25519</th>
                      <th className="px-3 py-2">Latency</th>
                      <th className="px-3 py-2">Issued</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {posture.recentReceipts.slice(0, 5).map((r) => (
                      <tr key={r.receiptId} className="bg-slate-900/40">
                        <td className="px-3 py-2 font-mono text-slate-300">{r.sequence}</td>
                        <td className="px-3 py-2 font-mono text-slate-200">{r.nodeId ?? "—"}</td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-medium ${
                              r.verdict === "verified"
                                ? "bg-emerald-950 text-emerald-300"
                                : r.verdict === "caveated"
                                  ? "bg-amber-950 text-amber-300"
                                  : "bg-rose-950 text-rose-300"
                            }`}
                          >
                            {r.verdict === "verified" && <CheckCircle2 className="h-3 w-3" />}
                            {r.verdict}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-slate-300">
                          {r.ed25519Verified === null ? "unsigned" : r.ed25519Verified ? "verified" : "failed"}
                        </td>
                        <td className="px-3 py-2 font-mono text-slate-300">{r.latencyMicros} µs</td>
                        <td className="px-3 py-2 font-mono text-slate-400">{r.issuedAt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}
