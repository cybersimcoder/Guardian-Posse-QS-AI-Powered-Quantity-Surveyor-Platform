const STAGES = [
  { k: "policy", label: "Policy", note: "Rules defined", x: 0 },
  { k: "decision", label: "Decision", note: "Governed choice", x: 1 },
  { k: "receipt", label: "Receipt", note: "Evidence record", x: 2 },
] as const;

/** Static illustrative schematic, kept above decorative backdrop fading for legibility. */
export function PcmGovernanceSchematic() {
  return (
    <div
      data-testid="pcm-governance-schematic"
      className="relative"
      role="figure"
      aria-label="Illustrative PCM governance: policy, decision, receipt"
    >
      <div className="w-full rounded-xl border border-cyan-400/50 bg-[#071b2d]/95 px-4 py-4 sm:px-5 shadow-[0_0_28px_rgba(34,211,238,0.1)]">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between text-[11px] font-mono uppercase tracking-wider text-cyan-200 mb-4">
          <span>PCM governance</span>
          <span>Bounded RTOS execution envelope</span>
        </div>
        <div className="flex items-center gap-2">
          {STAGES.map((s, i) => (
            <div key={s.k} className="flex min-w-0 items-center gap-2 flex-1">
              <div className="flex min-w-0 flex-col sm:flex-row sm:items-center gap-2">
                <span aria-hidden="true" className="h-4 w-4 shrink-0 rounded-[3px] border border-cyan-200 bg-cyan-400/30 shadow-[0_0_10px_rgba(34,211,238,0.2)]" />
                <span className="text-xs font-mono font-semibold text-slate-100 leading-relaxed">
                  {s.label}
                  <span className="block text-[11px] font-normal text-slate-300">{s.note}</span>
                </span>
              </div>
              {i < STAGES.length - 1 && <span aria-hidden="true" className="hidden sm:block h-px flex-1 bg-cyan-300/60" />}
            </div>
          ))}
        </div>
        <p className="mt-4 border-t border-cyan-300/20 pt-3 text-[11px] leading-relaxed text-slate-300">
          Illustrative schematic only. Not live telemetry, not hard real-time qualification, not automatic compliance.
        </p>
      </div>
    </div>
  );
}
