import { useCallback, useEffect, useRef, useState } from "react";
import { Network, RefreshCw, ArrowRight, AlertTriangle, X, Clock3, ShieldAlert, ExternalLink } from "lucide-react";
import { API_BASE } from "../lib/api";

export type NearbyPi = {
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
         (candidate.hostname === null || (typeof candidate.hostname === "string" && candidate.hostname.length <= 253)) &&
         (candidate.port === null || (Number.isInteger(candidate.port) && candidate.port >= 1 && candidate.port <= 65535)) &&
        (candidate.roleHint === null || candidate.roleHint === "sovereign" || candidate.roleHint === "pentest")
      )) throw new Error("Invalid discovery response");
  return value as NearbyResponse;
}

export function NearbyPisPanel({
  getToken,
  onBeginEnrollment,
  ownerSubject,
}: {
  getToken: () => Promise<string | null>;
  onBeginEnrollment: (candidate: NearbyPi, scannedAt: string) => void;
  ownerSubject: string | null;
}) {
  const [result, setResult] = useState<NearbyResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const tokenRef = useRef(getToken);
  tokenRef.current = getToken;
  const scanRef = useRef(0);
  const closeRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const selected = selectedIndex === null ? null : result?.candidates[selectedIndex] ?? null;
  const stale = !!result && (Date.now() - Date.parse(result.scannedAt) > 120_000 || now - Date.parse(result.scannedAt) > 120_000);

  const discover = useCallback(async (signal?: AbortSignal) => {
    const request = ++scanRef.current;
    setLoading(true);
    setError(null);
    try {
      const token = await tokenRef.current();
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
      if (!signal?.aborted && request === scanRef.current) {
        setResult(parsed);
        setSelectedIndex(null);
        setNow(Date.now());
      }
    } catch (cause) {
      if (!signal?.aborted && request === scanRef.current) {
        setResult(null);
        setSelectedIndex(null);
        setError(cause instanceof Error ? cause.message : "Bonjour discovery failed.");
      }
    } finally {
      if (!signal?.aborted && request === scanRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    setResult(null);
    setSelectedIndex(null);
    setError(null);
    if (!ownerSubject) return;
    const controller = new AbortController();
    void discover(controller.signal);
    return () => { controller.abort(); scanRef.current += 1; };
  }, [discover, ownerSubject]);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 10_000);
    return () => window.clearInterval(timer);
  }, []);
  useEffect(() => {
    if (!selected) return;
    closeRef.current?.focus();
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") closeDetails();
      if (event.key === "Tab" && drawerRef.current) {
        const elements = drawerRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), a[href], input:not(:disabled)");
        const first = elements[0];
        const last = elements[elements.length - 1];
        if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
        else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [selected]);
  function closeDetails() {
    setSelectedIndex(null);
    requestAnimationFrame(() => triggerRef.current?.focus());
  }

  return (
    <section aria-label="Nearby Pis" className="rounded-2xl border border-cyan-500/20 bg-cyan-500/[0.04] p-4 sm:p-6">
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
        <button data-testid="button-scan-nearby" type="button" onClick={() => { void discover(); }} disabled={loading || !ownerSubject}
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
      {loading && !result && <div role="status" className="mt-4 space-y-2" aria-label="Looking for Pi announcements on this Mac's local network"><div className="h-12 animate-pulse rounded-xl bg-cyan-400/10" /><div className="h-12 animate-pulse rounded-xl bg-cyan-400/5" /></div>}
      {!loading && !error && result?.candidates.length === 0 && (
        <p className="mt-4 text-xs text-muted-foreground">
          No Pi announcements found on this Mac's network. Check that the Pi advertises Bonjour/Avahi and local multicast is allowed. Discovery is not required to use Add a Pi.
        </p>
      )}
      {result && result.candidates.length > 0 && (
        <div className="mt-4 space-y-2">
          {stale && <p role="status" data-testid="status-nearby-stale" className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-xs text-amber-200">This scan is over two minutes old. Announcements may have changed; scan again before beginning enrollment.</p>}
          {result.candidates.map((candidate, index) => (
            <button key={`${candidate.instance}-${candidate.hostname ?? index}`} type="button"
              data-testid={`button-nearby-candidate-${index}`}
              onClick={event => { triggerRef.current = event.currentTarget; setSelectedIndex(index); }}
              className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border border-border/30 bg-background/60 p-3 text-left transition-colors hover:border-cyan-400/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300">
              <div className="min-w-0">
                <p className="break-all text-sm font-semibold">{candidate.instance} <span className="ml-1 rounded border border-amber-500/30 px-1.5 py-0.5 font-mono text-[9px] uppercase text-amber-300">Unverified</span></p>
                <p className="mt-0.5 break-all font-mono text-[11px] text-muted-foreground">
                  {candidate.hostname ?? "Address not resolved"}
                  {candidate.roleHint ? ` · advertised as ${candidate.roleHint} (unverified)` : ""}
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-cyan-300">View details <ArrowRight className="h-3.5 w-3.5" /></span>
            </button>
          ))}
          <p className="text-[11px] text-muted-foreground">
            Mac-local Bonjour scan at <time dateTime={result.scannedAt}>{new Date(result.scannedAt).toLocaleString()}</time>. These are not members of the signed fleet.
          </p>
        </div>
      )}
      {selected && result && (
        <div className="fixed inset-0 z-50 flex justify-end bg-background/75" onMouseDown={event => { if (event.target === event.currentTarget) closeDetails(); }}>
          <aside ref={drawerRef} role="dialog" aria-modal="true" aria-labelledby="nearby-detail-title" aria-describedby="nearby-detail-description"
            data-testid="drawer-nearby-pi"
            className="flex h-[100dvh] w-full max-w-lg flex-col overflow-y-auto border-l border-cyan-400/25 bg-background shadow-2xl">
            <div className="sticky top-0 flex items-start justify-between gap-4 border-b border-border/30 bg-background px-5 py-5 sm:px-7">
              <div><div className="mb-2 font-mono text-[10px] uppercase tracking-[0.18em] text-cyan-300">Local discovery / not enrolled</div><h3 id="nearby-detail-title" className="break-all text-xl font-bold">{selected.instance}</h3></div>
              <button ref={closeRef} data-testid="button-close-nearby-details" type="button" aria-label="Close nearby Pi details" onClick={closeDetails} className="rounded-lg border border-border/40 p-2 hover:bg-muted/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-cyan-300"><X className="h-4 w-4" /></button>
            </div>
            <div className="space-y-6 px-5 py-6 sm:px-7">
              <p id="nearby-detail-description" className="flex gap-2 rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm text-amber-200"><ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />All values below are unverified Bonjour advertisements. They do not identify hardware, prove reachability, or authorize enrollment.</p>
              <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 rounded-xl border border-border/30 p-4 text-xs">
                <dt className="text-muted-foreground">Instance</dt><dd className="break-all font-mono">{selected.instance}</dd>
                <dt className="text-muted-foreground">Hostname</dt><dd className="break-all font-mono">{selected.hostname ?? "Not resolved"}</dd>
                <dt className="text-muted-foreground">Port</dt><dd className="font-mono">{selected.port ?? "Not advertised"}</dd>
                <dt className="text-muted-foreground">Role hint</dt><dd className="font-mono">{selected.roleHint ?? "Not advertised"}</dd>
                <dt className="text-muted-foreground">Discovered</dt><dd><Clock3 className="mr-1 inline h-3 w-3" /><time dateTime={result.scannedAt}>{new Date(result.scannedAt).toLocaleString()}</time>{stale && <span className="ml-2 text-amber-300">Stale</span>}</dd>
              </dl>
              <div className="space-y-4 text-sm">
                <h4 className="font-semibold">Open the Pi's local GUI</h4>
                <div className="rounded-xl border border-border/30 bg-card/30 p-4"><p className="font-semibold">Full SpiderClaw Pi 1</p><p className="mt-2 text-xs leading-relaxed text-muted-foreground">On the same trusted LAN, find the Pi's actual IP from its screen, router leases, or local administrator. In your browser enter <code className="text-cyan-300">http://IP/</code> with that independently confirmed address. Do not open a link built from this advertisement.</p></div>
                <div className="rounded-xl border border-border/30 bg-card/30 p-4"><p className="font-semibold">Lightweight Pi fleet viewer</p><p className="mt-2 text-xs leading-relaxed text-muted-foreground">This viewer is bound to the Pi's localhost, not directly exposed on the LAN. SSH into the independently confirmed Pi with local port forwarding, for example <code className="break-all text-cyan-300">ssh -L 8765:127.0.0.1:8765 user@CONFIRMED_PI_IP</code>, then open <code className="text-cyan-300">http://localhost:8765/</code> on your Mac. Replace 8765 with the viewer's configured port. These are manual instructions, not a validated address or connection.</p></div>
              </div>
              <p className="flex gap-2 text-xs leading-relaxed text-muted-foreground"><ExternalLink className="h-4 w-4 shrink-0" />No URL is generated from the advertised hostname or port. This Mac-only scan is not cloud discovery, a ping identity check, or the signed fleet below.</p>
            </div>
            <div className="sticky bottom-0 mt-auto border-t border-border/30 bg-background p-5 sm:px-7">
              <button data-testid="button-begin-add-nearby" type="button" disabled={stale}
                onClick={() => { setSelectedIndex(null); onBeginEnrollment(selected, result.scannedAt); }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-bold text-slate-950 disabled:cursor-not-allowed disabled:opacity-40">Begin Add Pi <ArrowRight className="h-4 w-4" /></button>
              <p className="mt-2 text-center text-[11px] text-muted-foreground">{stale ? "Scan again to continue from this candidate." : "You will choose the role and exact on-device node ID yourself."}</p>
            </div>
          </aside>
        </div>
      )}
    </section>
  );
}