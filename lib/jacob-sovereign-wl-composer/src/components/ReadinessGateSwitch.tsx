import React, { useMemo, useState } from 'react';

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
  kind: 'NOT_READY' | 'NOT_VERIFIED';
  subject: string;
  gates: readonly ReadinessGateStep[];
  className?: string;
}

export function ReadinessGateSwitch({
  id,
  kind,
  subject,
  gates,
  className = '',
}: ReadinessGateSwitchProps) {
  const [walkthrough, setWalkthrough] = useState(false);
  const [metIds, setMetIds] = useState<Record<string, boolean>>({});

  const targetState = kind === 'NOT_READY' ? 'READY' : 'VERIFIED';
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
      mode: 'synthetic-gate-walkthrough',
      livePosture: kind,
      simulatedStatus: allMet
        ? `SIMULATED_${targetState}`
        : metCount > 0
          ? 'PARTIAL'
          : kind,
      gatesSatisfied: `${metCount}/${gates.length}`,
      missingGates: gates.filter((g) => !metIds[g.id]).map((g) => g.id),
      evidence: fields,
    };
  }, [allMet, gates, kind, metCount, metIds, targetState]);

  const statusText = allMet
    ? `SIMULATED ${targetState} · synthetic only (live remains ${kind})`
    : metCount > 0
      ? `PARTIAL · ${metCount}/${gates.length} gates satisfied`
      : `${kind} · 0/${gates.length} gates satisfied`;

  return (
    <section
      aria-label={`Transition switch for ${subject}`}
      className={`rounded-xl border border-border bg-card p-4 text-xs ${className}`}
      data-testid={`gate-switch-${id}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">Transition switch · {subject}</span>
        <label className="inline-flex cursor-pointer items-center gap-2 select-none">
          <span className="text-[11px] text-muted-foreground">
            {walkthrough
              ? `Walkthrough: how it turns ${targetState}`
              : `Live posture · switch to see how it turns ${targetState}`}
          </span>
          <input
            type="checkbox"
            role="switch"
            aria-checked={walkthrough}
            aria-label={`Switch to synthetic walkthrough showing how ${subject} turns ${targetState}`}
            checked={walkthrough}
            onChange={(e) => setWalkthrough(e.target.checked)}
            data-testid={`gate-switch-${id}-toggle`}
            className="h-4 w-4 accent-primary"
          />
        </label>
      </div>

      {!walkthrough ? (
        <p className="mt-2 text-[11px] text-muted-foreground" data-testid={`gate-switch-${id}-live-note`}>
          Showing fail-closed live posture. Flip the switch above to inspect the {gates.length} required gates and see the exact evidence payload that changes this state.
        </p>
      ) : (
        <div className="mt-3 space-y-3" data-testid={`gate-switch-${id}-panel`}>
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-secondary/40 px-3 py-2">
            <span className="text-[11px] text-muted-foreground">
              Synthetic walkthrough only — live posture remains <strong>{kind}</strong>. No workspace, deployment, or host state is modified.
            </span>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded border border-border px-2 py-0.5 text-[11px] select-none">
              <input
                type="checkbox"
                checked={allMet}
                onChange={(e) => setAll(e.target.checked)}
                data-testid={`gate-switch-${id}-satisfy-all`}
                className="h-3.5 w-3.5 accent-primary"
              />
              <span>Satisfy all ({gates.length})</span>
            </label>
          </div>

          <div
            role="status"
            data-testid={`gate-switch-${id}-status`}
            className="inline-block rounded border border-border bg-secondary/60 px-2 py-1 font-mono text-[11px] font-semibold"
          >
            {statusText}
          </div>

          <ul className="space-y-1.5">
            {gates.map((gate, idx) => {
              const checked = !!metIds[gate.id];
              return (
                <li key={gate.id} className="rounded-lg border border-border bg-background/60 p-2.5">
                  <label className="flex cursor-pointer items-start gap-2.5">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleGate(gate.id)}
                      data-testid={`gate-switch-${id}-gate-${gate.id}`}
                      className="mt-0.5 h-3.5 w-3.5 accent-primary"
                    />
                    <span className="flex-1 space-y-0.5">
                      <span className="flex flex-wrap items-center gap-2 font-medium">
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        {gate.label}
                        <span className="rounded border border-border px-1.5 py-0.5 font-mono text-[10px]">
                          {checked ? 'MET (SIMULATED)' : 'UNMET'}
                        </span>
                      </span>
                      <span className="block text-[11px] text-muted-foreground">{gate.requirement}</span>
                      <span className="block font-mono text-[10px] text-muted-foreground">
                        Source: {gate.evidenceSource}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>

          <details className="rounded-lg border border-border bg-background/80 p-2.5" open>
            <summary className="cursor-pointer font-mono text-[11px]">
              Resulting evidence payload (updates live as gates flip)
            </summary>
            <pre
              data-testid={`gate-switch-${id}-payload`}
              className="mt-2 max-h-56 overflow-auto font-mono text-[11px]"
            >
              {JSON.stringify(simulatedPayload, null, 2)}
            </pre>
          </details>
        </div>
      )}
    </section>
  );
}
