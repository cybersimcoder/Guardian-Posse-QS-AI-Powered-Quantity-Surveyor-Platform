import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Clock3, RefreshCw, ShieldAlert } from "lucide-react";

type HubPcap = {
  filename: string;
  sizeBytes: number;
  sha256: string;
  capturedAt: string;
};

type ManifestResponse = {
  ok: true;
  count: number;
  storageMode: "hub-local-filesystem";
  pcaps: HubPcap[];
};

function getPlatformToken(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem("gp_token");
  } catch {
    return null;
  }
}

function parseManifest(value: unknown): HubPcap[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("invalid_manifest");
  }
  const response = value as Partial<ManifestResponse>;
  if (response.ok !== true ||
      response.storageMode !== "hub-local-filesystem" ||
      !Number.isInteger(response.count) ||
      response.count! < 0 ||
      !Array.isArray(response.pcaps) ||
      response.count !== response.pcaps.length) {
    throw new Error("invalid_manifest");
  }

  const validFilename = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.(?:pcap|pcapng)$/i;
  return response.pcaps.map((entry) => {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
      throw new Error("invalid_manifest");
    }
    const pcap = entry as Record<string, unknown>;
    if (typeof pcap.filename !== "string" ||
        !validFilename.test(pcap.filename) ||
        pcap.filename.includes("..") ||
        typeof pcap.sizeBytes !== "number" ||
        !Number.isFinite(pcap.sizeBytes) ||
        pcap.sizeBytes <= 0 ||
        typeof pcap.sha256 !== "string" ||
        !/^[a-f0-9]{64}$/i.test(pcap.sha256) ||
        typeof pcap.capturedAt !== "string") {
      throw new Error("invalid_manifest");
    }
    const capturedAtMs = Date.parse(pcap.capturedAt);
    if (!Number.isFinite(capturedAtMs) ||
        new Date(capturedAtMs).toISOString() !== pcap.capturedAt) {
      throw new Error("invalid_manifest");
    }
    return {
      filename: pcap.filename,
      sizeBytes: pcap.sizeBytes,
      sha256: pcap.sha256,
      capturedAt: pcap.capturedAt,
    };
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)} ${units[unit]}`;
}

export default function HubPcapManifestPanel({ apiBase }: { apiBase: string }) {
  const [pcaps, setPcaps] = useState<HubPcap[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<{ kind: "restricted" | "unknown" | "malformed"; message: string } | null>(null);
  const [lastChecked, setLastChecked] = useState<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const refresh = useCallback(async () => {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setPcaps(null);
    setError(null);
    try {
      const platformToken = getPlatformToken();
      const response = await fetch(`${apiBase}/api/loot/pcap/list`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: {
          Accept: "application/json",
          ...(platformToken ? { Authorization: `Bearer ${platformToken}` } : {}),
        },
        signal: controller.signal,
      });
      if (!response.ok) {
        setError(response.status === 401 || response.status === 403
          ? { kind: "restricted", message: "A GP platform superadmin sign-in is required to view the global Hub PCAP manifest." }
          : { kind: "unknown", message: `Hub PCAP manifest is unavailable (HTTP ${response.status}); file state is unknown.` });
        return;
      }
      try {
        const manifest = parseManifest(await response.json() as unknown);
        setPcaps(manifest);
        setLastChecked(new Date().toISOString());
      } catch {
        setError({ kind: "malformed", message: "Hub PCAP manifest is malformed. Stored-file state is unknown." });
      }
    } catch {
      if (controller.signal.aborted) return;
      setError({ kind: "unknown", message: "Hub PCAP manifest could not be reached. Stored-file state is unknown." });
    } finally {
      if (requestRef.current === controller) requestRef.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }, [apiBase]);

  useEffect(() => {
    void refresh();
    const interval = window.setInterval(() => void refresh(), 60_000);
    return () => {
      requestRef.current?.abort();
      window.clearInterval(interval);
    };
  }, [refresh]);

  return (
    <section
      className="rounded-xl border border-border bg-card/40 p-4"
      data-testid="hub-pcap-manifest"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold tracking-wide">Hub-local PCAP manifest</h2>
            <span className="inline-flex items-center rounded border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-amber-400">
              Unverified source
            </span>
            {pcaps && (
              <span className="inline-flex items-center rounded border border-border/60 px-2 py-0.5 text-[10px] font-mono text-muted-foreground">
                {pcaps.length} file{pcaps.length === 1 ? "" : "s"}
              </span>
            )}
          </div>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            GP global-superadmin-only metadata for files in this Hub&apos;s local filesystem. The full SHA-256 identifies the stored bytes; it does not verify who captured or uploaded them.
          </p>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refresh()}
            disabled={loading}
            aria-label="Refresh Hub PCAP manifest"
            className="inline-flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} /> Refresh
          </button>
          <a
            href="/pcap-analyzer"
            className="rounded-lg border border-border/60 px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground"
          >
            PCAP Analyzer (local file)
          </a>
        </div>
      </div>

      {loading && (
        <p className="mt-3 text-xs text-muted-foreground" data-testid="hub-pcap-loading">
          Checking Hub-local file metadata…
        </p>
      )}
      {!loading && error && (
        <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300" role="status" data-testid="hub-pcap-error">
          {error.kind === "restricted" ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{error.message}</span>
        </div>
      )}
      {!loading && !error && pcaps?.length === 0 && (
        <p className="mt-3 rounded-lg border border-border/50 bg-background/40 p-3 text-xs text-muted-foreground" data-testid="hub-pcap-empty">
          No Hub-local PCAP files were returned by the manifest.
        </p>
      )}
      {!loading && !error && pcaps && pcaps.length > 0 && (
        <ul className="mt-3 divide-y divide-border/40" data-testid="hub-pcap-files">
          {pcaps.map((pcap) => (
            <li key={`${pcap.filename}:${pcap.sha256}`} className="py-3 first:pt-0 last:pb-0">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="break-all text-xs font-mono text-foreground">{pcap.filename}</span>
                <span className="text-[10px] text-muted-foreground">{formatBytes(pcap.sizeBytes)}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-1 text-[10px] text-muted-foreground">
                <Clock3 className="h-3 w-3" />
                <time dateTime={pcap.capturedAt}>{new Date(pcap.capturedAt).toLocaleString()}</time>
              </div>
              <div className="mt-1 break-all text-[10px] font-mono text-muted-foreground">
                SHA-256: {pcap.sha256}
              </div>
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[10px] text-muted-foreground">
        Hub-local filesystem only; not durable cloud storage. The manifest does not establish Pi2 ownership, Packet Squirrel v1 origin, or an active capture. It is independent of the signed Pi2 heartbeat and triggers no capture/upload action.
      </p>
      {lastChecked && !loading && !error && (
        <p className="mt-1 text-[10px] text-muted-foreground" data-testid="hub-pcap-last-checked">
          Last checked: {new Date(lastChecked).toLocaleString()}
        </p>
      )}
    </section>
  );
}