const BASE = import.meta.env.BASE_URL ?? "/";

type Size = "sm" | "md" | "lg";

const sizes: Record<Size, { img: string; brand: string; word: string; tagline: string }> = {
  sm: { img: "w-9 h-9",   brand: "text-[9px]",  word: "text-[8px]",  tagline: "text-[7px]" },
  md: { img: "w-11 h-11", brand: "text-[10px]", word: "text-[9px]",  tagline: "text-[8px]" },
  lg: { img: "w-14 h-14", brand: "text-xs",     word: "text-[10px]", tagline: "text-[9px]" },
};

export function KojieLogo({ size = "md", showTagline = true }: { size?: Size; showTagline?: boolean }) {
  const s = sizes[size];
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <img
        src={`${BASE}guardian-posse-logo.png`}
        alt="Guardian Posse"
        className={`${s.img} object-contain shrink-0`}
      />
      <div className="text-center leading-none">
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
