/** Guardian Posse radiation trefoil — a BRAND mark, not a hazard warning or certification. */
export function Trefoil({ size = 28, className = "", title }: { size?: number; className?: string; title?: string }) {
  const blade = "M50 50 L50 8 A42 42 0 0 1 86.37 29 Z";
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} className={`gp-trefoil ${className}`}
      role={title ? "img" : undefined} aria-hidden={title ? undefined : true} aria-label={title}
      data-testid="gp-trefoil" focusable="false">
      <g fill="currentColor">
        {[0, 120, 240].map((r) => (
          <path key={r} d={blade} transform={`rotate(${r + 0} 50 50)`} />
        ))}
      </g>
      <circle cx="50" cy="50" r="17" fill="var(--gp-nuclear-navy, #0f172a)" />
      <circle cx="50" cy="50" r="11" fill="currentColor" />
    </svg>
  );
}
