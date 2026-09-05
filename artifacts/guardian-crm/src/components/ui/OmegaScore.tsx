import { cn, getOmegaColorClass } from "@/lib/utils";

interface OmegaScoreProps {
  score: number;
  className?: string;
  showBar?: boolean;
}

export function OmegaScore({ score, className, showBar = true }: OmegaScoreProps) {
  const colorClass = getOmegaColorClass(score);
  const percentage = Math.min(Math.max(score * 100, 0), 100);

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <span className={cn("font-mono font-bold text-sm px-1.5 py-0.5 border", colorClass)}>
        Ω {(score ?? 0).toFixed(2)}
      </span>
      {showBar && (
        <div className="h-1.5 w-16 bg-muted overflow-hidden">
          <div 
            className="h-full bg-primary transition-all duration-500" 
            style={{ width: `${percentage}%` }}
          />
        </div>
      )}
    </div>
  );
}
