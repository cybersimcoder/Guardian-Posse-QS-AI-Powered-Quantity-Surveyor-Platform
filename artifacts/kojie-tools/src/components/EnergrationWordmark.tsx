interface EnergrationWordmarkProps {
  /** Sizing/utility classes — control font-size here (e.g. "text-[11px]", "text-lg"). */
  className?: string;
  /** Show the registered-trademark mark. Defaults to true. */
  showTM?: boolean;
}

/**
 * Energration brand wordmark.
 *
 * Faithful to the energration.com identity — an italic, bold, two-tone blue
 * wordmark with a registered mark — re-tinted for legibility on this artifact's
 * dark theme: a bright periwinkle "E", a steel-blue body, and the brand's orange
 * accent on the ®. Kept identical to the AtomBeam × Energration site so the
 * Energration partner brand reads the same across Kojie.Works properties instead
 * of borrowing the host site's accent color.
 */
export function EnergrationWordmark({
  className = "",
  showTM = true,
}: EnergrationWordmarkProps) {
  return (
    <span
      role="img"
      aria-label="Energration"
      className={`inline-flex items-baseline font-bold italic tracking-tight leading-none select-none ${className}`}
    >
      <span aria-hidden="true" style={{ color: "#b3c2ea" }}>E</span>
      <span aria-hidden="true" style={{ color: "#8fa1cc" }}>nergration</span>
      {showTM && (
        <span
          aria-hidden="true"
          className="not-italic font-semibold align-super ml-[0.08em]"
          style={{ color: "#e8743b", fontSize: "0.5em" }}
        >
          ®
        </span>
      )}
    </span>
  );
}
