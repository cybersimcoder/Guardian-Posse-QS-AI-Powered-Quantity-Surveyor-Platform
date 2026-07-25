/**
 * NucleusStatus — Nucleus Codec field-server liveness indicator (S-07)
 *
 * GP-#1135 (NFSC — Nucleus Field Server Control)
 * GP-#1136 (NCLA — Nucleus Codec Live Animation)
 *
 * Polls GET /api/nucleus/status every 30 s via the API server proxy.
 * Admin users get Start/Stop buttons that activate the embedded in-process
 * codec (GP-#1137 NECB) so the dashboard can go green without an external
 * VPS. Super admins (GP-#1139 NSAD) additionally see chain-depth stats.
 *
 * Compliance: DE.CM-1 (continuous monitoring of security controls requires
 * visible, real-time status).
 */
import { useEffect, useState, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Play, Square, Loader2 } from "lucide-react";
import { getApiBase, apiHeaders } from "../lib/api";
import { useAuth } from "../lib/authContext";
import { isAdminEmail, isSuperAdminEmail } from "@workspace/admin-emails";

const BASE = getApiBase();
const POLL_MS = 30_000;

interface FieldNode {
  url:            string;
  up:             boolean;
  mode?:          string;
  nodeId?:        string;
  blocksEncoded?: number;
  seq?:           number;
}

interface NucleusStatusData {
  ok:         boolean;
  encoder:    FieldNode;
  decoder:    FieldNode;
  chainDepth: number;
  ts:         string;
}

function PulseDot({ up }: { up: boolean }) {
  return (
    <span className="relative inline-flex items-center justify-center w-2.5 h-2.5 mr-1.5 flex-shrink-0">
      {up && (
        <motion.span
          className="absolute inline-flex rounded-full bg-emerald-400 opacity-60"
          style={{ width: "100%", height: "100%" }}
          animate={{ scale: [1, 1.9, 1], opacity: [0.6, 0, 0.6] }}
          transition={{ duration: 2, repeat: Infinity, ease: "easeOut" }}
        />
      )}
      <span
        className={
          "relative inline-flex rounded-full w-2 h-2 " +
          (up ? "bg-emerald-400 shadow-[0_0_5px_#34d399]" : "bg-red-500")
        }
      />
    </span>
  );
}

export function NucleusStatus() {
  const { userEmail } = useAuth();
  const isAdmin      = isAdminEmail(userEmail);
  const isSuperAdmin = isSuperAdminEmail(userEmail);

  const [status,   setStatus]   = useState<NucleusStatusData | null>(null);
  const [error,    setError]    = useState(false);
  const [loading,  setLoading]  = useState(true);
  const [starting, setStarting] = useState(false);
  const [stopping, setStopping] = useState(false);

  const fetchStatus = useCallback(async () => {
    try {
      const res = await fetch(`${BASE}/api/nucleus/status`, {
        signal: AbortSignal.timeout(5_000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus(await res.json() as NucleusStatusData);
      setError(false);
    } catch {
      setError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStatus();
    const id = setInterval(() => void fetchStatus(), POLL_MS);
    return () => clearInterval(id);
  }, [fetchStatus]);

  const handleStart = async () => {
    setStarting(true);
    try {
      await fetch(`${BASE}/api/nucleus/field-server/start`, {
        method:  "POST",
        headers: apiHeaders(),
        signal:  AbortSignal.timeout(8_000),
      });
      await fetchStatus();
    } finally {
      setStarting(false);
    }
  };

  const handleStop = async () => {
    setStopping(true);
    try {
      await fetch(`${BASE}/api/nucleus/field-server/stop`, {
        method:  "POST",
        headers: apiHeaders(),
        signal:  AbortSignal.timeout(8_000),
      });
      await fetchStatus();
    } finally {
      setStopping(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center gap-2 text-xs text-slate-500 border border-slate-700/60 rounded-lg px-3 py-2 bg-slate-900/40">
        <Loader2 className="w-3.5 h-3.5 animate-spin text-slate-600" />
        <span>Nucleus Codec — checking…</span>
      </div>
    );
  }

  if (error || !status) {
    return (
      <div className="flex items-center gap-2 text-xs border border-slate-700/60 rounded-lg px-3 py-2 bg-slate-900/40">
        <PulseDot up={false} />
        <span className="font-medium text-slate-300">Nucleus Codec</span>
        <span className="text-slate-500">— API unreachable</span>
      </div>
    );
  }

  const bothUp = status.encoder.up && status.decoder.up;

  return (
    <AnimatePresence mode="wait">
      <motion.div
        key={bothUp ? "up" : "down"}
        initial={{ opacity: 0, y: -4 }}
        animate={{ opacity: 1, y: 0 }}
        className={
          "flex flex-wrap items-center gap-x-3 gap-y-2 text-xs border rounded-lg px-3 py-2 " +
          (bothUp
            ? "border-emerald-800/60 bg-emerald-950/25"
            : "border-amber-800/40 bg-amber-950/15")
        }
        title={`Last checked: ${new Date(status.ts).toLocaleTimeString()}`}
      >
        {/* Label */}
        <span className="font-semibold text-slate-200">Nucleus Codec</span>

        {/* Encoder node */}
        <span className="flex items-center">
          <PulseDot up={status.encoder.up} />
          <span className={status.encoder.up ? "text-emerald-400" : "text-red-400"}>
            Encoder
          </span>
          {status.encoder.blocksEncoded !== undefined && status.encoder.up && (
            <span className="text-slate-500 ml-1">({status.encoder.blocksEncoded} blocks)</span>
          )}
        </span>

        {/* Decoder node */}
        <span className="flex items-center">
          <PulseDot up={status.decoder.up} />
          <span className={status.decoder.up ? "text-emerald-400" : "text-red-400"}>
            Decoder
          </span>
        </span>

        {/* Chain depth — super admin only */}
        {isSuperAdmin && status.chainDepth >= 0 && (
          <span className="text-slate-500 font-mono text-[10px]">
            chain: {status.chainDepth}
          </span>
        )}

        {/* Node ID (super admin) */}
        {isSuperAdmin && status.encoder.nodeId && (
          <span className="text-slate-600 font-mono text-[9px]">
            {status.encoder.nodeId}
          </span>
        )}

        {/* Spacer */}
        <span className="flex-1" />

        {/* Admin controls */}
        {isAdmin && (
          <div className="flex items-center gap-2 ml-auto">
            {!bothUp ? (
              <button
                onClick={handleStart}
                disabled={starting}
                className="flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-bold bg-emerald-700 hover:bg-emerald-600 disabled:opacity-50 text-white transition-colors"
              >
                {starting
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <Play className="w-3 h-3" />}
                {starting ? "Starting…" : "Start"}
              </button>
            ) : (
              <button
                onClick={handleStop}
                disabled={stopping}
                className="flex items-center gap-1.5 px-3 py-1 rounded-md text-[11px] font-bold bg-red-800/80 hover:bg-red-700 disabled:opacity-50 text-white transition-colors"
              >
                {stopping
                  ? <Loader2 className="w-3 h-3 animate-spin" />
                  : <Square className="w-3 h-3" />}
                {stopping ? "Stopping…" : "Stop"}
              </button>
            )}
          </div>
        )}

        {/* Non-admin offline hint */}
        {!isAdmin && !bothUp && (
          <span className="text-amber-400/80 font-medium">
            — field servers offline
          </span>
        )}
      </motion.div>
    </AnimatePresence>
  );
}
