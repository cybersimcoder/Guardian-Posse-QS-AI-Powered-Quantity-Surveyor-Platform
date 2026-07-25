/**
 * NucleusStatus — Nucleus Codec field-server liveness indicator (S-07)
 *
 * Polls GET /api/nucleus/status every 30 s via the API server proxy.
 * Shows encoder + decoder live/offline state so operators immediately know
 * whether the codec is available.
 *
 * Compliance: DE.CM-1 (continuous monitoring of security controls requires
 * visible, real-time status).
 */
import { useEffect, useState, useCallback } from "react";
import { getApiBase } from "../lib/api";

interface FieldNode {
  url:           string;
  up:            boolean;
  mode?:         string;
  nodeId?:       string;
  blocksEncoded?: number;
  seq?:          number;
}

interface NucleusStatusData {
  ok:          boolean;
  encoder:     FieldNode;
  decoder:     FieldNode;
  chainDepth:  number;
  ts:          string;
}

const POLL_INTERVAL_MS = 30_000;

function StatusDot({ up }: { up: boolean }) {
  return (
    <span
      className={
        "inline-block w-2 h-2 rounded-full mr-1.5 flex-shrink-0 " +
        (up ? "bg-emerald-400 shadow-[0_0_4px_#34d399]" : "bg-red-500")
      }
    />
  );
}

export function NucleusStatus() {
  const [status, setStatus]   = useState<NucleusStatusData | null>(null);
  const [error,  setError]    = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchStatus = useCallback(async () => {
    try {
      const base = getApiBase();
      const res  = await fetch(`${base}/api/nucleus/status`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json() as NucleusStatusData;
      setStatus(data);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    const id = setInterval(() => { void fetchStatus(); }, POLL_INTERVAL_MS);
    return () => clearInterval(id);
  }, [fetchStatus]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 border border-slate-700/60 rounded px-3 py-1.5 bg-slate-900/40">
        <span className="inline-block w-2 h-2 rounded-full bg-slate-600 mr-1.5 animate-pulse" />
        <span>Nucleus Codec — checking...</span>
      </div>
    );
  }

  if (error || !status) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-400 border border-slate-700/60 rounded px-3 py-1.5 bg-slate-900/40">
        <span className="inline-block w-2 h-2 rounded-full bg-slate-600 mr-1.5" />
        <span className="font-medium text-slate-300">Nucleus Codec</span>
        <span className="text-slate-500">— API unreachable</span>
      </div>
    );
  }

  const bothUp = status.encoder.up && status.decoder.up;

  return (
    <div
      className={
        "flex flex-wrap items-center gap-x-3 gap-y-1 text-xs border rounded px-3 py-1.5 " +
        (bothUp
          ? "border-emerald-800/60 bg-emerald-950/30 text-emerald-300"
          : "border-amber-800/60 bg-amber-950/20 text-amber-300")
      }
      title={`Last checked: ${new Date(status.ts).toLocaleTimeString()}`}
    >
      <span className="font-semibold text-slate-200 mr-1">Nucleus Codec</span>

      <span className="flex items-center">
        <StatusDot up={status.encoder.up} />
        <span className={status.encoder.up ? "text-emerald-400" : "text-red-400"}>
          Encoder
        </span>
        {status.encoder.blocksEncoded !== undefined && status.encoder.up && (
          <span className="text-slate-500 ml-1">({status.encoder.blocksEncoded} blocks)</span>
        )}
      </span>

      <span className="flex items-center">
        <StatusDot up={status.decoder.up} />
        <span className={status.decoder.up ? "text-emerald-400" : "text-red-400"}>
          Decoder
        </span>
      </span>

      {status.chainDepth >= 0 && (
        <span className="text-slate-500">
          chain: {status.chainDepth} receipts
        </span>
      )}

      {!bothUp && (
        <span className="text-amber-400/80 font-medium ml-1">
          — field servers offline · run start.sh
        </span>
      )}
    </div>
  );
}
