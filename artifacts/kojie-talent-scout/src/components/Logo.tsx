import { Atom } from "lucide-react";

type Size = "sm" | "md" | "lg";

const sizes: Record<Size, { box: string; icon: string; brand: string; word: string; tagline: string }> = {
  sm: { box: "w-7 h-7", icon: "w-3.5 h-3.5", brand: "text-[9px]", word: "text-[8px]", tagline: "text-[7px]" },
  md: { box: "w-8 h-8", icon: "w-4 h-4",     brand: "text-[10px]", word: "text-[9px]", tagline: "text-[8px]" },
  lg: { box: "w-10 h-10", icon: "w-5 h-5",   brand: "text-xs", word: "text-[10px]", tagline: "text-[9px]" },
};

export function KojieLogo({ size = "md", showTagline = true }: { size?: Size; showTagline?: boolean }) {
  const s = sizes[size];
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div className={`${s.box} rounded-lg bg-primary/10 border border-primary/30 flex items-center justify-center`}>
        <Atom className={`${s.icon} text-primary`} />
      </div>
      <div className="text-left leading-none">
        <div className={`${s.brand} font-bold text-foreground font-display tracking-wider leading-none`}>
          Guardian<span className="text-primary"> Posse</span><sup className="text-primary text-[7px]">™</sup>
        </div>
        <div className={`${s.word} font-bold text-muted-foreground tracking-wider uppercase leading-none mt-0.5`}>
          Kojie Talent Scout
        </div>
        {showTagline && (
          <>
            <div className={`${s.tagline} gold-text font-bold tracking-widest uppercase leading-none mt-1`}>
              Verified AI Systems
            </div>
            <div className={`${s.tagline} font-mono font-bold tracking-widest uppercase leading-none mt-0.5`}>
              <span className="text-muted-foreground/50">×</span> <span className="text-sky-400">Ark-Tos Cybersecurity</span>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
