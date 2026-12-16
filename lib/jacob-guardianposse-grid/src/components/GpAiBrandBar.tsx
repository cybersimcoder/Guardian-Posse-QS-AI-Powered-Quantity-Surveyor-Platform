/**
 * GpAiBrandBar — Guardian Posse brand positioning callout for AI Governance pages.
 * Communicates that Nucleus, PCM^rtos, and VeriGate are wrapper-agnostic IP —
 * the CRTA chain primitives operate independently of any AI platform, runtime, or vendor.
 */

import { ShieldCheck, Cpu, Activity, ExternalLink } from "lucide-react";

const BASE = import.meta.env.BASE_URL ?? "/guardianposse-grid/";

function PcmRtos() {
  return (
    <span className="font-mono">
      PCM<sup className="text-violet-400 text-[0.6em] tracking-wider align-super">rtos</sup>
    </span>
  );
}

interface GpAiBrandBarProps {
  /** Optional accent for border/highlight — defaults to cyan */
  accent?: "cyan" | "violet" | "amber";
  /** Optional short context string shown in the sub-line, e.g. "LLM Governance Chain" */
  context?: string;
}

export function GpAiBrandBar({ accent = "cyan", context }: GpAiBrandBarProps) {
  const borderColor =
    accent === "violet" ? "border-violet-500/30" :
    accent === "amber"  ? "border-amber-500/30"  :
    "border-primary/25";

  const accentText =
    accent === "violet" ? "text-violet-400" :
    accent === "amber"  ? "text-amber-400"  :
    "text-primary";

  const chipBg =
    accent === "violet" ? "bg-violet-500/8 border-violet-500/25 text-violet-300" :
    accent === "amber"  ? "bg-amber-500/8 border-amber-500/25 text-amber-300"   :
    "bg-primary/8 border-primary/25 text-primary/80";

  return (
    <div className={`rounded-xl border ${borderColor} bg-card/30 px-5 py-4`}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">

        {/* Logo + wordmark */}
        <div className="flex items-center gap-3 shrink-0">
          <img
            src={`${BASE}guardian-posse-logo.png`}
            alt="Guardian Posse"
            className="w-10 h-10 object-contain shrink-0"
          />
          <div>
            <div className="text-sm font-bold text-foreground leading-tight">
              Guardian Posse<sup className="text-[0.65em] align-super">®</sup>
            </div>
            <div className={`text-[13px] font-mono uppercase tracking-widest ${accentText}`}>
              Wrapper-Agnostic IP
            </div>
          </div>
        </div>

        {/* Divider */}
        <div className="hidden sm:block w-px h-10 bg-border/50 shrink-0" />

        {/* Core positioning statement */}
        <div className="flex-1 min-w-0">
          <p className="text-xs text-foreground/80 leading-relaxed mb-2">
            <span className="font-semibold text-foreground">Nucleus · </span>
            <PcmRtos />
            <span className="font-semibold text-foreground"> · VeriGate</span>
            {" "}are Guardian Posse® wrapper-agnostic IP — the CRTA chain primitives operate
            independently of any AI platform, runtime, or vendor.
            {context && (
              <span className="text-muted-foreground"> The {context} receipt chain runs over any telemetry stream.</span>
            )}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {[
              { label: "Any AI runtime",   icon: <Activity className="w-2.5 h-2.5" /> },
              { label: "Any hardware",     icon: <Cpu className="w-2.5 h-2.5" /> },
              { label: "Any reg. regime",  icon: <ShieldCheck className="w-2.5 h-2.5" /> },
              { label: "Telemetry-native", icon: <Activity className="w-2.5 h-2.5" /> },
            ].map(chip => (
              <span key={chip.label} className={`inline-flex items-center gap-1 text-[13px] font-mono border rounded px-1.5 py-0.5 ${chipBg}`}>
                {chip.icon}
                {chip.label}
              </span>
            ))}
          </div>
        </div>

        {/* IP stack badges */}
        <div className="hidden lg:flex flex-col gap-1.5 shrink-0 text-right">
          <div className="text-[13px] font-mono text-muted-foreground/50 uppercase tracking-widest mb-0.5">IP primitives</div>
          {["CRTA-CR", "MIA-CR", "IAR-CR", "ACL-CR"].map(code => (
            <span key={code} className={`text-[13px] font-mono border rounded px-1.5 py-0.5 ${chipBg} text-right`}>
              {code}
            </span>
          ))}
        </div>
      </div>

      {/* Bottom rule */}
      <div className={`mt-3 pt-2.5 border-t border-border/25 flex flex-wrap items-center justify-between gap-2 text-[13px] font-mono text-muted-foreground/50`}>
        <span>
          Guardian Posse, LLC · gpcybersecurity.com ·{" "}
          <span className={accentText}>Telemetry data in AI Governance</span>
        </span>
        <a
          href="https://gpcybersecurity.com"
          target="_blank"
          rel="noopener noreferrer"
          className={`inline-flex items-center gap-1 ${accentText} hover:opacity-80 transition-opacity`}
        >
          <ExternalLink className="w-2.5 h-2.5" />
          gpcybersecurity.com
        </a>
      </div>
    </div>
  );
}
