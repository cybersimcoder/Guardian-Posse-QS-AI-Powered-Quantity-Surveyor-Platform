const STAGES = [
  { k: "policy", label: "Policy", note: "Rules defined", x: 0 },
  { k: "decision", label: "Decision", note: "Governed choice", x: 1 },
  { k: "receipt", label: "Receipt", note: "Evidence record", x: 2 },
] as const;

/** Static, decorative schematic: policy -> decision -> receipt, inside a bounded RTOS envelope. */
export function PcmGovernanceSchematic() {
  return (
    <div
      data-testid="pcm-governance-schematic"
      className="pointer-events-none absolute inset-x-0 bottom-3 hidden sm:flex justify-center px-6"
      aria-hidden="true"
    >
      <div className="w-full max-w-3xl rounded-lg border border-dashed border-cyan-400/25 bg-[#010c10]/60 px-4 py-2">
        <div className="flex items-center justify-between text-[9px] font-mono uppercase tracking-widest text-cyan-200/60 mb-2">
          <span>PCM governance</span>
          <span>Bounded RTOS execution envelope</span>
        </div>
        <div className="flex items-center gap-2">
          {STAGES.map((s, i) => (
            <div key={s.k} className="flex items-center gap-2 flex-1">
              <div className="flex items-center gap-2">
                <span className="h-4 w-4 rounded-[3px] border border-cyan-300/60 bg-cyan-400/20" />
                <span className="text-[10px] font-mono text-foreground/70">
                  {s.label}
                  <span className="text-foreground/45"> · {s.note}</span>
                </span>
              </div>
              {i < STAGES.length - 1 && <span className="h-px flex-1 bg-cyan-300/30" />}
            </div>
          ))}
        </div>
        <p className="mt-2 text-[9px] font-mono text-foreground/45">
          Illustrative schematic only. Not live telemetry, not hard real-time qualification, not automatic compliance.
        </p>
      </div>
    </div>
  );
}
