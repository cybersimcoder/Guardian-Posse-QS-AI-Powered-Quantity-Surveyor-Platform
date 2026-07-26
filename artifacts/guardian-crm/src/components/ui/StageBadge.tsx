import { cn } from "@/lib/utils";

interface StageBadgeProps {
  stage: string;
  className?: string;
}

export function StageBadge({ stage, className }: StageBadgeProps) {
  const colors: Record<string, string> = {
    prospect: "border-muted-foreground/30 text-muted-foreground",
    qualified: "border-blue-500/40 text-blue-400 bg-blue-500/5",
    proposal: "border-purple-500/40 text-purple-400 bg-purple-500/5",
    negotiation: "border-orange-500/40 text-orange-400 bg-orange-500/5",
    closed_won: "border-primary/60 text-primary bg-primary/10",
    closed_lost: "border-destructive/40 text-destructive bg-destructive/10",
  };

  return (
    <span className={cn("px-2 py-0.5 text-xs font-mono uppercase tracking-wider border", colors[stage] || colors.prospect, className)}>
      {stage.replace("_", " ")}
    </span>
  );
}
