import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, Download, RefreshCw, ShieldAlert } from "lucide-react";

type FindingMetadata = {
  kind: "operator-observation";
  severity: "info" | "low" | "medium" | "high" | "critical";
  summary: string;
  details: string;
  observedAt: string;
  evidenceSha256: string | null;
};

type SignedEvidence = {
  id: string;
  type: "pcap" | "finding";
  nodeId: string;
  campaignId: string;
  filename: string | null;
  sha256: string;
  sizeBytes: number;
  receiptHash: string;
  metadata: FindingMetadata | null;
  issuedAt: string;
  acceptedAt: string;
};

type EvidenceState = {
  evidence: SignedEvidence[];
  loading: boolean;
  error: { kind: "restricted" | "unknown" | "malformed"; message: string } | null;
};

const EMPTY_STATE: EvidenceState = { evidence: [], loading: true, error: null };
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const FILENAME = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,179}\.(?:pcap|pcapng)$/i;
const HASH = /^[a-f0-9]{64}$/i;
const MAX_CAPTURE_BYTES = 100 * 1024 * 1024;

function platformToken(): string | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage.getItem("gp_token");
  } catch {
    return null;
  }
}

function isoDate(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}

function parseFindingMetadata(value: unknown): FindingMetadata | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const meta = value as Record<string, unknown>;
  const allowed = new Set(["kind", "severity", "summary", "details", "observedAt", "evidenceSha256"]);
  if (Object.keys(meta).some(key => !allowed.has(key)) ||
      meta.kind !== "operator-observation" ||
      !["info", "low", "medium", "high", "critical"].includes(String(meta.severity)) ||
      typeof meta.summary !== "string" || !meta.summary.trim() || meta.summary.length > 180 ||
      typeof meta.details !== "string" || !meta.details.trim() || meta.details.length > 4000 ||
      typeof meta.observedAt !== "string" || !Number.isFinite(Date.parse(meta.observedAt)) ||
      !(meta.evidenceSha256 === null || (typeof meta.evidenceSha256 === "string" && HASH.test(meta.evidenceSha256)))) {
    return null;
  }
  return meta as FindingMetadata;
}

export function parsePi2Evidence(value: unknown): SignedEvidence[] {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_evidence_response");
  const response = value as Record<string, unknown>;
  if (response.ok !== true || !Array.isArray(response.evidence)) throw new Error("invalid_evidence_response");

  return response.evidence.map((value): SignedEvidence => {
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("invalid_evidence_record");
    const item = value as Record<string, unknown>;
    if (typeof item.id !== "string" || !UUID.test(item.id) ||
        (item.type !== "pcap" && item.type !== "finding") ||
        typeof item.nodeId !== "string" || !/^[A-Za-z0-9._:-]{2,128}$/.test(item.nodeId) ||
        typeof item.campaignId !== "string" || !item.campaignId.trim() ||
        typeof item.sha256 !== "string" || !HASH.test(item.sha256) ||
        typeof item.sizeBytes !== "number" || !Number.isSafeInteger(item.sizeBytes) ||
        item.sizeBytes <= 0 || item.sizeBytes > MAX_CAPTURE_BYTES ||
        typeof item.receiptHash !== "string" || !HASH.test(item.receiptHash) ||
        !isoDate(item.issuedAt) || !isoDate(item.acceptedAt) ||
        item.origin !== "pi2-key-signed-handoff" ||
        item.authorization !== "passive-campaign" ||
        item.physicalCaptureOriginVerified !== false ||
        item.analysis !== "not_performed") {
      throw new Error("invalid_evidence_record");
    }

    const metadata = item.type === "finding" ? parseFindingMetadata(item.metadata) : null;
    if (item.type === "finding" && !metadata) throw new Error("invalid_finding_metadata");
    if (item.type === "pcap" &&
        (typeof item.filename !== "string" || !FILENAME.test(item.filename) || item.filename.includes("..") ||
         item.metadata !== null)) {
      throw new Error("invalid_pcap_metadata");
    }

    return {
      id: item.id,
      type: item.type,
      nodeId: item.nodeId,
      campaignId: item.campaignId,
      filename: item.type === "pcap" ? item.filename as string : null,
      sha256: item.sha256,
      sizeBytes: item.sizeBytes,
      receiptHash: item.receiptHash,
      metadata,
      issuedAt: item.issuedAt,
      acceptedAt: item.acceptedAt,
    };
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 }).format(value)} ${units[unit]}`;
}

function authHeaders(token: string | null): Record<string, string> {
  return {
    Accept: "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function verifySha256(bytes: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}

export default function Pi2SignedEvidencePanel({ apiBase }: { apiBase: string }) {
  const [state, setState] = useState<EvidenceState>(EMPTY_STATE);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);
  const listRequest = useRef<AbortController | null>(null);
  const downloadRequest = useRef<AbortController | null>(null);
  const blobUrls = useRef(new Set<string>());
  const ownerToken = useRef<string | null>(null);

  const refresh = useCallback(async () => {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    setState(previous => ({ ...previous, evidence: [], loading: true, error: null }));
    setDownloadError(null);
    try {
      const response = await fetch(`${apiBase}/api/telemetry/pi2/evidence/mine`, {
        method: "GET",
        credentials: "include",
        cache: "no-store",
        headers: authHeaders(platformToken()),
        signal: controller.signal,
      });
      if (!response.ok) {
        setState({
          evidence: [],
          loading: false,
          error: response.status === 401 || response.status === 403
            ? { kind: "restricted", message: "Sign in to your enrolled Pi2 fleet account to view its signed evidence." }
            : { kind: "unknown", message: `Signed Pi2 evidence is unavailable (HTTP ${response.status}); evidence state is unknown.` },
        });
        return;
      }
      try {
        const evidence = parsePi2Evidence(await response.json() as unknown);
        setState({ evidence, loading: false, error: null });
      } catch {
        setState({
          evidence: [],
          loading: false,
          error: { kind: "malformed", message: "Signed Pi2 evidence response is malformed; evidence state is unknown." },
        });
      }
    } catch {
      if (controller.signal.aborted) return;
      setState({
        evidence: [],
        loading: false,
        error: { kind: "unknown", message: "Signed Pi2 evidence could not be reached; evidence state is unknown." },
      });
    } finally {
      if (listRequest.current === controller) listRequest.current = null;
    }
  }, [apiBase]);

  const download = useCallback(async (record: SignedEvidence) => {
    if (record.type !== "pcap" || !record.filename) return;
    downloadRequest.current?.abort();
    const controller = new AbortController();
    downloadRequest.current = controller;
    setDownloadingId(record.id);
    setDownloadError(null);
    try {
      const response = await fetch(
        `${apiBase}/api/telemetry/pi2/evidence/${encodeURIComponent(record.id)}/download`,
        {
          method: "GET",
          credentials: "include",
          cache: "no-store",
          headers: authHeaders(platformToken()),
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        throw new Error(response.status === 401 || response.status === 403
          ? "Your account cannot access this capture."
          : `Capture download failed (HTTP ${response.status}).`);
      }
      const declaredHash = response.headers.get("X-Content-SHA256");
      const bytes = await response.arrayBuffer();
      if (bytes.byteLength !== record.sizeBytes ||
          declaredHash?.toLowerCase() !== record.sha256.toLowerCase() ||
          (await verifySha256(bytes)) !== record.sha256.toLowerCase()) {
        throw new Error("Downloaded bytes do not match the signed size and SHA-256; file was not saved.");
      }

      const objectUrl = URL.createObjectURL(new Blob([bytes], { type: "application/vnd.tcpdump.pcap" }));
      blobUrls.current.add(objectUrl);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = record.filename;
      anchor.click();
      window.setTimeout(() => {
        URL.revokeObjectURL(objectUrl);
        blobUrls.current.delete(objectUrl);
      }, 60_000);
    } catch (error) {
      if (controller.signal.aborted) return;
      setDownloadError(error instanceof Error ? error.message : "Capture download could not be verified.");
    } finally {
      if (downloadRequest.current === controller) downloadRequest.current = null;
      if (!controller.signal.aborted) setDownloadingId(null);
    }
  }, [apiBase]);

  useEffect(() => {
    ownerToken.current = platformToken();
    void refresh();
    const poll = window.setInterval(() => void refresh(), 60_000);
    const watchOwner = window.setInterval(() => {
      const currentToken = platformToken();
      if (currentToken === ownerToken.current) return;
      ownerToken.current = currentToken;
      downloadRequest.current?.abort();
      setState(EMPTY_STATE);
      setDownloadError(null);
      void refresh();
    }, 5_000);
    const clearOnAuthChange = () => {
      ownerToken.current = platformToken();
      downloadRequest.current?.abort();
      setState(EMPTY_STATE);
      setDownloadError(null);
      void refresh();
    };
    window.addEventListener("storage", clearOnAuthChange);
    return () => {
      listRequest.current?.abort();
      downloadRequest.current?.abort();
      window.clearInterval(poll);
      window.clearInterval(watchOwner);
      window.removeEventListener("storage", clearOnAuthChange);
      for (const url of blobUrls.current) URL.revokeObjectURL(url);
      blobUrls.current.clear();
    };
  }, [refresh]);

  return (
    <section
      className="rounded-xl border border-border bg-card/40 p-4"
      data-testid="pi2-signed-evidence"
      aria-live="polite"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-bold tracking-wide">Your signed Pi2 evidence</h2>
            <span className="rounded border border-green-500/30 bg-green-500/10 px-2 py-0.5 text-[10px] font-mono uppercase tracking-wider text-green-400">
              Owner-scoped
            </span>
          </div>
          <p className="mt-1 max-w-3xl text-xs text-muted-foreground">
            Signed Pi2 handoff under a passive campaign. A valid signature identifies the enrolled key, not physical Packet Squirrel capture origin.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void refresh()}
          disabled={state.loading}
          aria-label="Refresh signed Pi2 evidence"
          className="inline-flex items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-mono text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${state.loading ? "animate-spin" : ""}`} /> Refresh
        </button>
      </div>

      {state.loading && <p className="mt-3 text-xs text-muted-foreground">Loading your signed evidence…</p>}
      {!state.loading && state.error && (
        <div
          className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-xs text-amber-300"
          role="status"
          data-testid={`pi2-evidence-${state.error.kind}`}
        >
          {state.error.kind === "restricted" ? <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span>{state.error.message}</span>
        </div>
      )}
      {!state.loading && !state.error && state.evidence.length === 0 && (
        <p className="mt-3 rounded-lg border border-border/50 bg-background/40 p-3 text-xs text-muted-foreground" data-testid="pi2-evidence-empty">
          No signed Pi2 evidence is registered for this fleet account.
        </p>
      )}
      {downloadError && (
        <p className="mt-3 rounded-lg border border-red-500/20 bg-red-500/5 p-3 text-xs text-red-300" role="alert">
          {downloadError}
        </p>
      )}

      {!state.loading && !state.error && state.evidence.length > 0 && (
        <ul className="mt-3 space-y-3" data-testid="pi2-evidence-records">
          {state.evidence.map(record => (
            <li key={record.id} className="rounded-lg border border-border/50 bg-background/30 p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-bold text-foreground">
                      {record.type === "pcap" ? record.filename : "Operator observation"}
                    </span>
                    <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 text-[10px] font-mono uppercase text-primary">
                      {record.type === "pcap" ? "Signed PCAP" : "Signed finding"}
                    </span>
                    {record.metadata && (
                      <span className="rounded border border-border/60 px-2 py-0.5 text-[10px] font-mono uppercase text-muted-foreground">
                        {record.metadata.severity}
                      </span>
                    )}
                  </div>
                  {record.metadata && (
                    <div className="mt-2 space-y-1 text-xs">
                      <p className="font-medium">{record.metadata.summary}</p>
                      <p className="whitespace-pre-wrap text-muted-foreground">{record.metadata.details}</p>
                      <p className="text-[10px] text-muted-foreground">
                        Observed {new Date(record.metadata.observedAt).toLocaleString()}
                      </p>
                    </div>
                  )}
                  <div className="mt-2 grid gap-1 text-[10px] text-muted-foreground sm:grid-cols-2">
                    <span>Node: <code>{record.nodeId}</code></span>
                    <span>Passive campaign: <code>{record.campaignId}</code></span>
                    <span>Accepted: {new Date(record.acceptedAt).toLocaleString()}</span>
                    <span>Size: {formatBytes(record.sizeBytes)}</span>
                  </div>
                  <p className="mt-1 break-all text-[10px] font-mono text-muted-foreground">SHA-256: {record.sha256}</p>
                  <p className="break-all text-[10px] font-mono text-muted-foreground">Receipt: {record.receiptHash}</p>
                </div>
                {record.type === "pcap" && (
                  <button
                    type="button"
                    onClick={() => void download(record)}
                    disabled={downloadingId !== null}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-border/60 px-3 py-1.5 text-xs font-mono hover:bg-muted/40 disabled:opacity-50"
                    data-testid={`download-pi2-evidence-${record.id}`}
                  >
                    <Download className="h-3 w-3" />
                    {downloadingId === record.id ? "Verifying…" : "Download"}
                  </button>
                )}
              </div>
              <p className="mt-2 border-t border-border/30 pt-2 text-[10px] text-amber-300">
                {record.type === "finding"
                  ? "Signed operator observation only; no AI or compliance conclusion has been made."
                  : "Pi2 key-signed file handoff; physical Packet Squirrel capture origin is not verified."}
              </p>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-[10px] text-muted-foreground">
        Owner account only · passive campaign · no active capture or scan is initiated by this panel.
      </p>
    </section>
  );
}