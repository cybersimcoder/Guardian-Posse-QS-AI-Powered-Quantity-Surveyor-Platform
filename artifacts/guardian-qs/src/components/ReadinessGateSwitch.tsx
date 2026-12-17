import { useMemo, useState } from "react";

export interface ReadinessGateStep {
  id: string;
  label: string;
  requirement: string;
  evidenceSource: string;
  fieldKey: string;
  unmetValue: unknown;
  metValue: unknown;
}

export interface ReadinessGateSwitchProps {
  id: string;
  kind: "NOT_READY" | "NOT_VERIFIED";
  subject: string;
  gates: readonly ReadinessGateStep[];
  className?: string;
}

export function ReadinessGateSwitch({
  id,
  kind,
  subject,
  gates,
  className = "",
}: ReadinessGateSwitchProps) {
  const [mode, setMode] = useState<"live" | "walkthrough">("live");
  const [metIds, setMetIds] = useState<Record<string, boolean>>({});

  const targetState = kind === "NOT_READY" ? "READY" : "VERIFIED";
  const metCount = useMemo(
    () => gates.reduce((acc, gate) => acc + (metIds[gate.id] ? 1 : 0), 0),
    [gates, metIds],
  );
  const allMet = gates.length > 0 && metCount === gates.length;

  const toggleGate = (gateId: string) => {
    setMetIds((prev) => ({ ...prev, [gateId]: !prev[gateId] }));
  };

  const setAll = (value: boolean) => {
    const next: Record<string, boolean> = {};
    for (const gate of gates) next[gate.id] = value;
    setMetIds(next);
  };

  const simulatedPayload = useMemo(() => {
    const fields: Record<string, unknown> = {};
    for (const gate of gates) {
      fields[gate.fieldKey] = metIds[gate.id] ? gate.metValue : gate.unmetValue;
    }
    return {
      mode: "synthetic-gate-walkthrough",
      livePosture: kind,
      simulatedStatus: allMet
        ? `SIMULATED_${targetState}`
        : metCount > 0
          ? "PARTIAL"
          : kind,
      gatesSatisfied: `${metCount}/${gates.length}`,
      missingGates: gates.filter((g) => !metIds[g.id]).map((g) => g.id),
      evidence: fields,
    };
  }, [allMet, gates, kind, metCount, metIds, targetState]);

  const statusTone = allMet
    ? "border-emerald-500/60 bg-emerald-500/10 text-emerald-300"
    : metCount > 0
      ? "border-cyan-500/60 bg-cyan-500/10 text-cyan-200"
      : "border-amber-500/60 bg-amber-500/10 text-amber-200";

  const statusText = allMet
    ? `SIMULATED ${targetState} · synthetic only (live remains ${kind})`
    : metCount > 0
      ? `PARTIAL · ${metCount}/${gates.length} gates satisfied`
      : `${kind} · 0/${gates.length} gates satisfied`;

  return (
    <div
      className={`rounded-md border border-slate-700/70 bg-slate-950/60 p-3 text-xs text-slate-200 ${className}`}
      data-testid={`gate-switch-${id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-medium text-slate-300">
          Transition inspector · {subject}
        </span>
        <div
          role="group"
          aria-label={`Readiness mode for ${subject}`}
          className="inline-flex rounded border border-slate-700 bg-slate-900 p-0.5"
        >
          <button
            type="button"
            aria-pressed={mode === "live"}
            onClick={() => setMode("live")}
            data-testid={`gate-switch-${id}-live`}
            className={`rounded px-2 py-1 text-[11px] font-medium transition ${
              mode === "live"
                ? "bg-amber-500/20 text-amber-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Live posture ({kind})
          </button>
          <button
            type="button"
            aria-pressed={mode === "walkthrough"}
            onClick={() => setMode("walkthrough")}
            data-testid={`gate-switch-${id}-walkthrough`}
            className={`rounded px-2 py-1 text-[11px] font-medium transition ${
              mode === "walkthrough"
                ? "bg-cyan-500/20 text-cyan-200"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            How it turns {targetState}
          </button>
        </div>
      </div>

      {mode === "live" ? (
        <p className="mt-2 text-[11px] text-slate-400" data-testid={`gate-switch-${id}-live-note`}>
          Showing fail-closed live posture ({kind}). Switch to &ldquo;How it turns {targetState}&rdquo; to inspect the {gates.length} required gates and see the exact evidence payload that changes this state.
        </p>
      ) : (
        <div className="mt-3 space-y-3" data-testid={`gate-switch-${id}-panel`}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded border border-cyan-700/50 bg-cyan-950/30 px-2.5 py-2">
            <span className="text-[11px] text-cyan-100">
              Synthetic walkthrough only — live posture remains <strong>{kind}</strong>. No backend or host state is modified.
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAll(true)}
                data-testid={`gate-switch-${id}-satisfy-all`}
                className="rounded border border-emerald-600/60 bg-emerald-500/10 px-2 py-0.5 text-[11px] text-emerald-200 hover:bg-emerald-500/20"
              >
                Satisfy all ({gates.length})
              </button>
              <button
                type="button"
                onClick={() => setAll(false)}
                data-testid={`gate-switch-${id}-reset`}
                className="rounded border border-slate-600 px-2 py-0.5 text-[11px] text-slate-300 hover:bg-slate-800"
              >
                Reset
              </button>
            </div>
          </div>

          <div
            role="status"
            data-testid={`gate-switch-${id}-status`}
            className={`inline-block rounded border px-2 py-1 font-mono text-[11px] font-semibold ${statusTone}`}
          >
            {statusText}
          </div>

          <ul className="space-y-1.5">
            {gates.map((gate, idx) => {
              const checked = !!metIds[gate.id];
              return (
                <li
                  key={gate.id}
                  className={`rounded border p-2 transition ${
                    checked
                      ? "border-emerald-700/50 bg-emerald-950/20"
                      : "border-slate-800 bg-slate-900/50"
                  }`}
                >
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleGate(gate.id)}
                      data-testid={`gate-switch-${id}-gate-${gate.id}`}
                      className="mt-0.5 h-3.5 w-3.5 accent-emerald-500"
                    />
                    <span className="flex-1 space-y-0.5">
                      <span className="flex flex-wrap items-center gap-2 font-medium text-slate-100">
                        <span className="font-mono text-[10px] text-slate-400">
                          {String(idx + 1).padStart(2, "0")}
                        </span>
                        {gate.label}
                        <span
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] ${
                            checked
                              ? "bg-emerald-500/20 text-emerald-300"
                              : "bg-amber-500/15 text-amber-300"
                          }`}
                        >
                          {checked ? "MET (SIMULATED)" : "UNMET"}
                        </span>
                      </span>
                      <span className="block text-[11px] text-slate-400">
                        {gate.requirement}
                      </span>
                      <span className="block font-mono text-[10px] text-cyan-300/90">
                        Source: {gate.evidenceSource}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <details className="rounded border border-slate-800 bg-slate-950/80 p-2" open>
            <summary className="cursor-pointer font-mono text-[11px] text-slate-300">
              Resulting evidence payload (updates live as gates flip)
            </summary>
            <pre
              data-testid={`gate-switch-${id}-payload`}
              className="mt-2 max-h-56 overflow-auto font-mono text-[11px] text-slate-200"
            >
              {JSON.stringify(simulatedPayload, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </div>
  );
}
