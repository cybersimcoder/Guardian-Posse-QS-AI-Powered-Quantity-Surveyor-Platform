import { useCallback, useEffect, useState } from "react";
import { Network, RefreshCw, ArrowRight, AlertTriangle } from "lucide-react";
import { API_BASE } from "../lib/api";

type NearbyPi = {
  instance: string;
  hostname: string | null;
  port: number | null;
  roleHint: "sovereign" | "pentest" | null;
};

type NearbyResponse = {
  ok: true;
  source: "macos-bonjour";
  scannedAt: string;
  candidates: NearbyPi[];
};

function parseNearbyResponse(input: unknown): NearbyResponse {
  if (!input || typeof input !== "object") throw new Error("Invalid discovery response");
  const value = input as Partial<NearbyResponse>;
  if (value.ok !== true || value.source !== "macos-bonjour" ||
      typeof value.scannedAt !== "string" || !Number.isFinite(Date.parse(value.scannedAt)) ||
      !Array.isArray(value.candidates) || value.candidates.length > 20 ||
      !value.candidates.every(candidate =>
        candidate && typeof candidate.instance === "string" && candidate.instance.length <= 128 &&
        (candidate.hostname === null || typeof candidate.hostname === "string") &&
        (candidate.port === null || (Number.isInteger(candidate.port) && candidate.port >= 0 && candidate.port <= 65535)) &&
        (candidate.roleHint === null || candidate.roleHint === "sovereign" || candidate.roleHint === "pentest")
      )) throw new Error("Invalid discovery response");
  return value as NearbyResponse;
}

export function NearbyPisPanel({
  getToken,
  onBeginEnrollment,
}: {
  getToken: () => Promise<string | null>;
  onBeginEnrollment: () => void;
}) {
  const [result, setResult] = useState<NearbyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const discover = useCallback(async (signal?: AbortSignal) => {
    setLoading(true);
    setError(null);
    try {
      const token = await getToken();
      if (!token) throw new Error("Local Hub sign-in required.");
      const response = await fetch(`${API_BASE}telemetry/pi2/nearby`, {
        headers: { Authorization: `Bearer ${token}` },
        credentials: "include",
        cache: "no-store",
        signal,
      });
      if (!response.ok) {
        if (response.status === 409) throw new Error("Open Pi Fleet on the installed Mac Hub to scan its network.");
        if (response.status === 401 || response.status === 403) throw new Error("An admin Hub session is required to look for nearby Pis.");
        throw new Error("Bonjour discovery is unavailable on this Mac. Check local networking and try again.");
      }
      const parsed = parseNearbyResponse(await response.json());
      if (!signal?.aborted) setResult(parsed);
    } catch (cause) {
      if (!signal?.aborted) {
        setResult(null);
        setError(cause instanceof Error ? cause.message : "Bonjour discovery failed.");
      }
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    const controller = new AbortController();
    void discover(controller.signal);
    return () => controller.abort();
  }, [discover]);

  return (
    <section aria-label="Nearby Pis" className="rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.04] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <Network className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
          <div>
            <h2 className="text-base font-bold">Nearby Pis on this Mac's network</h2>
            <p className="mt-1 max-w-xl text-xs text-muted-foreground">
              Bonjour announcements are location hints, not proof of identity, enrollment, or online status.
              The signed fleet below remains the verified record.
            </p>
          </div>
        </div>
        <button type="button" onClick={() => { void discover(); }} disabled={loading}
          className="inline-flex items-center gap-2 rounded-lg border border-border/40 px-3 py-2 text-xs font-semibold hover:bg-muted/20 disabled:opacity-50">
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "Looking…" : "Scan again"}
        </button>
      </div>

      {error && (
        <p role="alert" className="mt-4 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">
          <AlertTriangle className="h-4 w-4 shrink-0" />{error}
        </p>
      )}
      {loading && !result && <p className="mt-4 text-xs text-muted-foreground">Looking for Pi announcements on this Mac's local network…</p>}
      {!loading && !error && result?.candidates.length === 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          No Pi announcements found. Install the signed fleet agent on each Pi and make sure Bonjour/Avahi traffic is allowed between the Mac and Pis. You can still use Add a Pi without discovery.
        </p>
      )}
      {result && result.candidates.length > 0 && (
        <div className="mt-4 space-y-2">
          {result.candidates.map((candidate, index) => (
            <div key={`${candidate.instance}-${candidate.hostname ?? index}`}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/30 bg-background/60 p-3">
              <div className="min-w-0">
                <p className="break-all text-sm font-semibold">{candidate.instance}</p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                  {candidate.hostname ?? "Address not resolved"}
                  {candidate.roleHint ? ` · advertised as ${candidate.roleHint} (unverified)` : ""}
                </p>
              </div>
              <button type="button" onClick={onBeginEnrollment}
                className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 px-3 py-2 text-xs font-semibold text-cyan-300 hover:bg-cyan-500/10">
                Open enrollment steps <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ))}
          <p className="text-[11px] text-muted-foreground">
            Seen via Bonjour at {new Date(result.scannedAt).toLocaleTimeString()}. Choose the role and exact on-device ID yourself in the wizard; a nearby name cannot authorize a Pi.
          </p>
        </div>
      )}
    </section>
  );
}