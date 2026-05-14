/**
 * GuardianContextBanner — reusable consumer of the reverse-direction bridge
 * published by Guardian QS (`guardian_bridge_project_context`).
 *
 * Each Kojie calculator that benefits from project context drops this in,
 * provides per-calc `describe`/`canApply`/`onApply` props, and gets a
 * consistently-styled banner with dismiss + "Use this …" prefill action.
 *
 * The banner self-loads from localStorage and self-dismisses; no parent
 * state needed beyond the apply callback.
 */
import { useState, type ReactNode } from "react";
import { ExternalLink, X as CloseIcon, ArrowRight } from "lucide-react";
import { bridgeGuardianContext, type GuardianContextBridgeData } from "@/lib/calcDataBridge";

type Ctx = GuardianContextBridgeData & { _ts: number };

interface Props {
  /** Body text for the banner — receives the live ctx + whether apply is enabled. */
  describe: (ctx: Ctx, canApply: boolean) => ReactNode;
  /** Predicate gating the "Use this …" button. */
  canApply: (ctx: Ctx) => boolean;
  /** Called when user clicks the apply button. */
  onApply: (ctx: Ctx) => void;
  /** Button label. Defaults to "Use this project context". */
  applyLabel?: string;
}

export default function GuardianContextBanner({
  describe, canApply, onApply, applyLabel = "Use this project context",
}: Props) {
  const [ctx, setCtx] = useState<Ctx | null>(() => bridgeGuardianContext.load());
  if (!ctx) return null;

  const enabled = canApply(ctx);
  const dismiss = () => { bridgeGuardianContext.clear(); setCtx(null); };

  return (
    <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/5 p-4 flex items-start gap-3">
      <ExternalLink className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2 mb-1">
          <h3 className="font-bold text-sm">
            Working from Guardian QS project
            {ctx.facilityName ? ` — ${ctx.facilityName}` : ""}
          </h3>
          <button onClick={dismiss}
                  className="text-muted-foreground hover:text-foreground"
                  aria-label="Dismiss">
            <CloseIcon className="w-4 h-4" />
          </button>
        </div>
        <p className="text-xs text-muted-foreground leading-relaxed mb-2">
          {describe(ctx, enabled)}
        </p>
        <div className="flex items-center gap-2 flex-wrap">
          {enabled && (
            <button onClick={() => onApply(ctx)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-emerald-500/40 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25">
              <ArrowRight className="w-3 h-3" /> {applyLabel}
            </button>
          )}
          <span className="text-[13px] font-mono text-muted-foreground">
            Bridged from Guardian QS · {Math.max(0, Math.round((Date.now() - ctx._ts) / 60000))}min ago
          </span>
        </div>
      </div>
    </div>
  );
}
