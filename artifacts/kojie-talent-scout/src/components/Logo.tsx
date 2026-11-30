export function TalentScoutLogo() {
  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <span aria-hidden="true" className="brand-monogram inline-grid h-9 w-9 place-items-center rounded-xl bg-teal-800 font-brand text-xl text-white">J</span>
      <div className="flex flex-col gap-0.5 leading-none">
        <b className="font-brand text-lg font-semibold tracking-tight">Jacob</b>
        <small className="text-[11px] font-medium tracking-wide text-muted-foreground">TALENT SCOUT</small>
      </div>
    </div>
  );
}
