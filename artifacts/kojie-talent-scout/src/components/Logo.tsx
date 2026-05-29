import { Atom } from "lucide-react";

type Size = "sm" | "md" | "lg";

const sizes: Record<Size, { box: string; icon: string; word: string; tagline: string }> = {
  sm: { box: "w-7 h-7", icon: "w-3.5 h-3.5", word: "text-xs", tagline: "text-[8px]" },
  md: { box: "w-8 h-8", icon: "w-4 h-4",     word: "text-sm", tagline: "text-[9px]" },
  lg: { box: "w-10 h-10", icon: "w-5 h-5",   word: "text-base", tagline: "text-[10px]" },
};

export function KojieLogo({ size = "md", showTagline = true }: { size?: Size; showTagline?: boolean }) {
  const s = sizes[size];
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div className={`${s.box} rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center`}>
        <Atom className={`${s.icon} text-primary`} />
      </div>
      <div className="text-left leading-none">
        <span className={`${s.word} font-bold text-primary font-display tracking-wider`}>
          KOJIE<span className="text-foreground"> TALENT SCOUT</span>
        </span>
        {showTagline && (
          <>
            <div className={`${s.tagline} gold-text font-bold tracking-widest uppercase leading-none mt-1`}>
              A Verified AI Systems Product
            </div>
            <div className={`${s.tagline} font-mono font-bold tracking-widest uppercase leading-none mt-0.5`}>
              <span className="text-muted-foreground/50">×</span> <span className="text-primary">Energration</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
