import { AlertTriangle, ArrowRight } from "lucide-react";

const PLATFORM_URL = "https://kojie.works/guardian-qs";

interface Props {
  show: boolean;
  isotope?: string;
  context?: string;
}

export default function FailCTA({ show, isotope, context }: Props) {
  if (!show) return null;

  const msg = context ?? (isotope
    ? `This ${isotope} reading exceeds the DCGL_W. Remediation and re-survey will be required before NRC licence termination.`
    : "This survey unit exceeds regulatory limits. A structured remediation and re-survey plan is required before NRC licence termination.");

  return (
    <div className="mt-4 p-4 rounded-xl bg-red-500/5 border border-red-500/20 animate-in fade-in duration-400">
      <div className="flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
        <div className="flex-1 space-y-2">
          <p className="text-sm font-bold text-red-400">Survey Unit Fails — Action Required</p>
          <p className="text-xs text-muted-foreground leading-relaxed">{msg}</p>
          <p className="text-xs text-muted-foreground leading-relaxed">
            Guardian Posse manages the full remediation and re-survey workflow — DCGL tracking, scan planning, WRS re-testing, and NRC submission — so you don't lose the thread between measurements.
          </p>
          <a
            href={PLATFORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-xs font-bold text-red-400 hover:text-red-300 transition-colors mt-1"
          >
            See how the platform handles remediation
            <ArrowRight className="w-3 h-3" />
          </a>
        </div>
      </div>
    </div>
  );
}
