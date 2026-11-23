const BASE = import.meta.env.BASE_URL ?? "/";

export function TalentScoutLogo() {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <img
        src={`${BASE}guardian-posse-logo.png`}
        alt=""
        className="h-8 w-8 object-contain shrink-0"
      />
      <div className="flex flex-col gap-0.5 leading-none">
        <span className="font-brand text-lg font-semibold tracking-tight">Talent Scout</span>
        <span className="text-[11px] font-medium tracking-wide text-muted-foreground">
          Guardian Posse<span className="text-primary">™</span>
        </span>
      </div>
    </div>
  );
}
