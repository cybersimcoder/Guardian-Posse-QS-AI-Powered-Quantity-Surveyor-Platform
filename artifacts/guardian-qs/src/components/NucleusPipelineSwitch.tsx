import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/lib/authContext";
import { getApiBase } from "@/lib/api";
import { operatorAuthSource } from "@/lib/hub-operator-auth-source";
import { ReadinessGateSwitch, type ReadinessGateStep } from "@/components/ReadinessGateSwitch";

const NUCLEUS_PIPELINE_GATES: readonly ReadinessGateStep[] = [
  {
    id: "operator-control-session",
    label: "Authorized control-plane session",
    requirement: "Authenticated operator session with access to /api/nucleus/pipeline-control.",
    evidenceSource: "GET /api/nucleus/pipeline-control",
    fieldKey: "controlPlaneReachable",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "receipt-chain-valid",
    label: "Pipeline receipt chain valid",
    requirement: "Cryptographic hash chain across operator pipeline mode changes verifies intact.",
    evidenceSource: "pipelineControl.chainValid",
    fieldKey: "chainValid",
    unmetValue: false,
    metValue: true,
  },
  {
    id: "governed-compression-on",
    label: "Governed compression active",
    requirement: "Fleet mode is set to ON with Nucleus compression, Codewords, PCM governance, and RTOS dispatch active.",
    evidenceSource: "pipelineControl.fleet.mode",
    fieldKey: "fleetMode",
    unmetValue: "off",
    metValue: "on",
  },
];

export type PipelineMode = "on" | "passthrough" | "off";

interface PipelineControlState {
  targetId: string;
  mode: PipelineMode;
  nucleusCompressionEnabled: boolean;
  codewordsEnabled: boolean;
  pcmGovernanceEnabled: boolean;
  rtosDispatchEnabled: boolean;
  reason: string;
  updatedBy: string;
  updatedAt: string;
  receiptHash: string;
  prevReceiptHash: string;
}

interface PipelineHistoryEntry extends PipelineControlState {
  id: number;
  action: "set" | "reset_override";
}

interface PipelineControlResponse {
  fleet: PipelineControlState;
  overrides: PipelineControlState[];
  history: PipelineHistoryEntry[];
  chainValid: boolean;
}

const MODE_OPTIONS: Array<{
  mode: PipelineMode;
  label: string;
  shortDesc: string;
  activeClass: string;
}> = [
  {
    mode: "on",
    label: "ON · Governed Compression",
    shortDesc: "Nucleus + Codewords + PCM + RTOS active",
    activeClass: "border-emerald-500 bg-emerald-950/60 text-emerald-200 shadow-[0_0_12px_rgba(16,185,129,0.2)]",
  },
  {
    mode: "passthrough",
    label: "PASSTHROUGH · Telemetry + PCM",
    shortDesc: "Compression OFF · Raw sensor frames + PCM receipts ON",
    activeClass: "border-amber-500 bg-amber-950/60 text-amber-200 shadow-[0_0_12px_rgba(245,158,11,0.2)]",
  },
  {
    mode: "off",
    label: "OFF · Suspended",
    shortDesc: "Nucleus, Codewords, PCM & RTOS dispatch halted (fail-closed)",
    activeClass: "border-rose-500 bg-rose-950/60 text-rose-200 shadow-[0_0_12px_rgba(244,63,94,0.2)]",
  },
];

function FlagPill({ label, active }: { label: string; active: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[11px] ${
        active
          ? "border-emerald-700/70 bg-emerald-950/40 text-emerald-300"
          : "border-slate-700 bg-slate-900/70 text-slate-400"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-emerald-400" : "bg-slate-600"}`} />
      {label}: {active ? "ON" : "OFF"}
    </span>
  );
}

export function NucleusPipelineSwitch({
  onModeChange,
}: {
  onModeChange?: (mode: PipelineMode) => void;
}) {
  const auth = useAuth();
  const apiBase = getApiBase();
  const ready = auth.isLoaded && auth.isSignedIn && !!auth.userId && auth.apiSessionStatus === "ready";
  const credentials: RequestCredentials = operatorAuthSource(auth) === "platform" ? "omit" : "include";

  const [data, setData] = useState<PipelineControlResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [overrideNodeId, setOverrideNodeId] = useState("");
  const [overrideMode, setOverrideMode] = useState<PipelineMode>("passthrough");
  const [showHistory, setShowHistory] = useState(false);

  const authHeaders = useCallback(async (): Promise<Record<string, string>> => {
    const token = await auth.getApiToken?.();
    return token ? { Authorization: `Bearer ${token}` } : {};
  }, [auth]);

  const fetchControl = useCallback(async () => {
    if (!ready) return;
    setLoading(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${apiBase}/api/nucleus/pipeline-control`, {
        method: "GET",
        credentials,
        cache: "no-store",
        headers,
      });
      if (!res.ok) {
        setError(`Control plane unavailable (HTTP ${res.status})`);
        return;
      }
      const parsed = (await res.json()) as PipelineControlResponse;
      setData(parsed);
      onModeChange?.(parsed.fleet.mode);
    } catch {
      setError("Failed to read Nucleus pipeline control state.");
    } finally {
      setLoading(false);
    }
  }, [apiBase, authHeaders, credentials, onModeChange, ready]);

  useEffect(() => {
    void fetchControl();
  }, [fetchControl]);

  const applyMode = async (targetId: string, mode: PipelineMode) => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${apiBase}/api/nucleus/pipeline-control`, {
        method: "PUT",
        credentials,
        cache: "no-store",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          targetId,
          mode,
          ...(reason.trim() ? { reason: reason.trim() } : {}),
        }),
      });
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setError(body?.error ? `Rejected: ${body.error}` : `Update failed (HTTP ${res.status})`);
        return;
      }
      setReason("");
      if (targetId !== "fleet") setOverrideNodeId("");
      await fetchControl();
    } catch {
      setError("Network error while updating pipeline mode.");
    } finally {
      setSaving(false);
    }
  };

  const clearOverride = async (nodeId: string) => {
    if (!ready || saving) return;
    setSaving(true);
    setError(null);
    try {
      const headers = await authHeaders();
      const res = await fetch(`${apiBase}/api/nucleus/pipeline-control/${encodeURIComponent(nodeId)}`, {
        method: "DELETE",
        credentials,
        cache: "no-store",
        headers,
      });
      if (!res.ok) {
        setError(`Could not clear override (HTTP ${res.status})`);
        return;
      }
      await fetchControl();
    } catch {
      setError("Network error while clearing node override.");
    } finally {
      setSaving(false);
    }
  };

  const fleet = data?.fleet;

  return (
    <section
      data-testid="nucleus-pipeline-switch"
      className="rounded-xl border border-cyan-800/60 bg-[#071426] p-4 md:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-mono uppercase tracking-widest text-cyan-300">
            Master Pipeline Control · Nucleus + Codewords + PCM + RTOS
          </p>
          <h3 className="mt-1 text-base font-semibold text-slate-100">
            Governed Compression Master Switch
          </h3>
          <p className="mt-0.5 text-xs text-slate-400">
            Turn round-trip Nucleus codeword compression, PCM receipts, and RTOS dispatch ON, PASSTHROUGH, or OFF from one auditable control. Every toggle writes a SHA-256 chained operator receipt.
          </p>
        </div>
        {fleet && (
          <div className="flex items-center gap-2 text-xs font-mono">
            <span
              data-testid="pipeline-chain-badge"
              className={`rounded border px-2 py-1 ${
                data?.chainValid
                  ? "border-cyan-700/60 bg-cyan-950/40 text-cyan-300"
                  : "border-rose-700 bg-rose-950/50 text-rose-300"
              }`}
            >
              {data?.chainValid ? "Receipt Chain Valid" : "Chain Gap Detected"}
            </span>
          </div>
        )}
      </div>

      {!ready ? (
        <p className="rounded border border-amber-800/50 bg-amber-950/20 p-3 text-xs text-amber-200">
          Sign in with an authorized operator account to view or toggle the Nucleus / PCM / RTOS master switch.
        </p>
      ) : (
        <>
          <div className="grid gap-2.5 sm:grid-cols-3" role="radiogroup" aria-label="Fleet Nucleus pipeline mode">
            {MODE_OPTIONS.map((opt) => {
              const selected = fleet?.mode === opt.mode;
              return (
                <button
                  key={opt.mode}
                  type="button"
                  data-testid={`pipeline-mode-${opt.mode}`}
                  disabled={saving || loading}
                  onClick={() => void applyMode("fleet", opt.mode)}
                  aria-pressed={selected}
                  className={`rounded-lg border p-3 text-left transition ${
                    selected
                      ? opt.activeClass
                      : "border-slate-800 bg-slate-950/50 text-slate-300 hover:border-slate-600"
                  } disabled:opacity-60`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold">{opt.label}</span>
                    {selected && (
                      <span className="rounded bg-black/30 px-1.5 py-0.5 font-mono text-[10px] uppercase">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] opacity-85">{opt.shortDesc}</p>
                </button>
              );
            })}
          </div>

          {fleet && (
            <div className="flex flex-wrap items-center gap-2">
              <FlagPill label="Nucleus Codec" active={fleet.nucleusCompressionEnabled} />
              <FlagPill label="Codewords" active={fleet.codewordsEnabled} />
              <FlagPill label="PCM / CRTA" active={fleet.pcmGovernanceEnabled} />
              <FlagPill label="RTOS Dispatch" active={fleet.rtosDispatchEnabled} />
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 space-y-2">
              <label htmlFor="pipeline-toggle-reason" className="block text-[11px] font-mono uppercase text-slate-400">
                Operator Note (Optional · Sealed Into Toggle Receipt)
              </label>
              <input
                id="pipeline-toggle-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Isolating Pi-1 sensor noise in passthrough"
                maxLength={240}
                className="w-full rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
              />
            </div>

            <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 space-y-2">
              <span className="block text-[11px] font-mono uppercase text-slate-400">
                Per-Node Override (e.g. sovereign-pi-1)
              </span>
              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={overrideNodeId}
                  onChange={(e) => setOverrideNodeId(e.target.value)}
                  placeholder="node-id"
                  className="min-w-[120px] flex-1 rounded border border-slate-700 bg-slate-900 px-2.5 py-1.5 font-mono text-xs text-slate-100 placeholder:text-slate-500 focus:border-cyan-500 focus:outline-none"
                />
                <select
                  aria-label="Override mode"
                  value={overrideMode}
                  onChange={(e) => setOverrideMode(e.target.value as PipelineMode)}
                  className="rounded border border-slate-700 bg-slate-900 px-2 py-1.5 font-mono text-xs text-slate-100"
                >
                  <option value="on">ON</option>
                  <option value="passthrough">PASSTHROUGH</option>
                  <option value="off">OFF</option>
                </select>
                <button
                  type="button"
                  disabled={saving || !overrideNodeId.trim()}
                  onClick={() => void applyMode(overrideNodeId.trim(), overrideMode)}
                  className="rounded border border-cyan-600 bg-cyan-950/50 px-3 py-1.5 font-mono text-xs text-cyan-200 hover:bg-cyan-900/50 disabled:opacity-50"
                >
                  Apply
                </button>
              </div>
            </div>
          </div>

          {data && data.overrides.length > 0 && (
            <div className="rounded-lg border border-slate-800 bg-slate-950/40 p-3 space-y-2">
              <div className="text-[11px] font-mono uppercase text-slate-400">Active Per-Node Overrides</div>
              <div className="flex flex-wrap gap-2">
                {data.overrides.map((ov) => (
                  <div
                    key={ov.targetId}
                    className="flex items-center gap-2 rounded border border-slate-700 bg-slate-900 px-2.5 py-1 font-mono text-xs"
                  >
                    <span className="text-cyan-300">{ov.targetId}</span>
                    <span className="uppercase text-amber-300">{ov.mode}</span>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void clearOverride(ov.targetId)}
                      className="text-slate-400 hover:text-rose-300"
                      title="Clear override and inherit fleet mode"
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {error && (
            <p role="alert" className="rounded border border-rose-800 bg-rose-950/40 p-2.5 text-xs text-rose-200">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-3 text-[11px] text-slate-400">
            <span>
              {fleet && fleet.receiptHash !== "default"
                ? `Last updated by ${fleet.updatedBy} · receipt ${fleet.receiptHash.slice(0, 12)}…`
                : "Running default governed posture (no operator override recorded yet)."}
            </span>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="font-mono text-cyan-300 hover:underline"
            >
              {showHistory ? "Hide" : "Show"} audit history ({data?.history.length ?? 0})
            </button>
          </div>

          {showHistory && data && (
            <div className="max-h-48 overflow-y-auto rounded border border-slate-800 bg-slate-950/70 p-2.5 space-y-1.5 font-mono text-[11px]">
              {data.history.length === 0 ? (
                <p className="text-slate-500">No operator state changes recorded yet.</p>
              ) : (
                data.history.map((h) => (
                  <div key={h.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800/60 pb-1 last:border-0">
                    <span className="text-slate-200">
                      <strong className="text-cyan-300">{h.targetId}</strong> →{" "}
                      <span className="uppercase">{h.mode}</span> ({h.action}) · {h.reason}
                    </span>
                    <span className="text-slate-500">
                      {h.updatedBy} · {h.receiptHash.slice(0, 10)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}

      <ReadinessGateSwitch
        id="nucleus-pipeline-control"
        kind="NOT_VERIFIED"
        subject="Nucleus Pipeline Control"
        gates={NUCLEUS_PIPELINE_GATES}
      />
    </section>
  );
}
