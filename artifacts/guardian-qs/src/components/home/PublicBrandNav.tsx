const links = [
  ["About", "/about"],
  ["Services", "/services"],
  ["Nucleus", "/nucleus-codec-attestation"],
  ["Regulations", "/kojie-tools/regulations-library"],
  ["Trust", "/trust"],
] as const;

export function PublicBrandNav({ currentPath }: { currentPath?: string }) {
  return (
    <nav aria-label="Guardian Posse public navigation" className="relative z-10 border-b border-emerald-100/20 bg-[#101e17] text-[#f0f2eb]">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-1 px-3 sm:px-5">
        <a href="/" className="inline-flex min-h-14 items-center gap-3 rounded-sm text-lg font-bold focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-300 sm:min-h-[4.5rem] sm:text-xl">
          <img src={`${import.meta.env.BASE_URL}guardian-posse-logo.png`} alt="" className="size-9 object-contain sm:size-11" />
          <span>Guardian Posse <span className="font-normal">Software</span></span>
        </a>
        <ul className="flex flex-wrap items-center gap-x-4 pb-1 sm:gap-x-7 sm:pb-0">
          {links.map(([label, href]) => (
            <li key={href}>
              <a href={href} aria-current={currentPath === href ? "page" : undefined} className="inline-flex min-h-11 items-center rounded-sm font-semibold hover:text-yellow-300 focus-visible:outline focus-visible:outline-2 focus-visible:outline-yellow-300 aria-[current=page]:text-yellow-300">
                {label}
              </a>
            </li>
          ))}
        </ul>
      </div>
    </nav>
  );
}
