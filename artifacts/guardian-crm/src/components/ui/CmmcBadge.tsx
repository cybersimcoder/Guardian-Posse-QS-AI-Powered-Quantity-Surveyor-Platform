import { cn } from "@/lib/utils";

export type CmmcPosture = "none" | "l1" | "l2" | "l3";

interface CmmcBadgeProps {
  posture?: CmmcPosture | null;
  className?: string;
}

export function CmmcBadge({ posture, className }: CmmcBadgeProps) {
  if (!posture || posture === "none") return null;

  const colors = {
    l1: "border-blue-500/50 text-blue-400 bg-blue-500/10",
    l2: "border-purple-500/50 text-purple-400 bg-purple-500/10",
    l3: "border-primary/50 text-primary bg-primary/10",
  };

  return (
    <span className={cn("px-2 py-0.5 text-xs font-mono border", colors[posture], className)}>
      CMMC {posture.toUpperCase()}
    </span>
  );
}
