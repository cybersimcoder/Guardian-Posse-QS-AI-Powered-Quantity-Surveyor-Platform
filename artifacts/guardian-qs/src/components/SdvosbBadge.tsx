import { ShieldCheck } from "lucide-react";

export function SdvosbBadge({ className = "" }: { className?: string }) {
  return (
    <div
      className={`inline-flex items-center gap-2.5 rounded-lg border border-primary/40 bg-primary/10 px-3.5 py-2 ${className}`}
    >
      <ShieldCheck className="w-4 h-4 text-primary shrink-0" />
      <div className="leading-tight text-left normal-case">
        <div className="text-xs font-bold tracking-wider text-foreground">SDVOSB</div>
        <div className="text-[10px] text-muted-foreground tracking-wide">
          Service-Disabled Veteran-Owned Small Business
        </div>
      </div>
    </div>
  );
}
