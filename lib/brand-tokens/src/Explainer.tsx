import type { CSSProperties, ReactNode } from "react";
import { brand, type, space } from "./tokens";

/**
 * Explainer — a plain-English "what this does, who needs it, how to read the
 * results" block that sits at the top of any technical calculator or report.
 *
 * Designed for the 55+ professional engineering audience: short paragraphs,
 * 17px base text, 1.7 line-height, generous spacing. No jargon in the
 * `summary`; jargon belongs in the body wrapped in <JargonTip>.
 *
 * Collapsible by default on subsequent visits would require local state — for
 * now it's always-visible; users overwhelmingly read the first instance and
 * scroll past on repeat visits.
 */
export interface ExplainerProps {
  /** 1-line plain-English summary — what this tool produces. */
  summary: string;
  /** Who this tool is for — e.g. "Pipefitters, mechanical engineers, RP techs." */
  audience?: string;
  /** Bullet list of what each output number means. */
  howToRead?: ReadonlyArray<{ label: string; meaning: string }>;
  /** Code basis — e.g. "ASME B31.1 · MSS SP-58 · ASCE 7-22 §13.3.1". */
  codeBasis?: string;
  /** Free-form children for additional notes. */
  children?: ReactNode;
  /** Override the default tone color (defaults to verified-teal). */
  accent?: string;
  style?: CSSProperties;
}

export function Explainer({
  summary,
  audience,
  howToRead,
  codeBasis,
  children,
  accent = brand.primary,
  style,
}: ExplainerProps) {
  return (
    <section
      role="region"
      aria-label="How to use this tool"
      style={{
        background: brand.cardDeep,
        border: `1px solid ${brand.border}`,
        borderLeft: `3px solid ${accent}`,
        borderRadius: 10,
        padding: `${space.lg}px ${space.xl}px`,
        marginBottom: space.xl,
        color: brand.text,
        fontSize: type.base,
        lineHeight: type.lineLoose,
        ...style,
      }}
    >
      <h2
        style={{
          margin: 0,
          marginBottom: space.sm,
          fontSize: type.lg,
          fontWeight: 600,
          color: accent,
          letterSpacing: 0.3,
          textTransform: "uppercase",
          fontFamily: "'Raleway', sans-serif",
        }}
      >
        About this tool
      </h2>

      <p style={{ margin: 0, marginBottom: audience || howToRead || codeBasis ? space.md : 0 }}>
        {summary}
      </p>

      {audience && (
        <p style={{ margin: 0, marginBottom: space.md, color: brand.textSoft }}>
          <strong style={{ color: brand.text }}>Who uses this:</strong> {audience}
        </p>
      )}

      {howToRead && howToRead.length > 0 && (
        <div style={{ marginBottom: space.md }}>
          <p style={{ margin: 0, marginBottom: space.sm, color: brand.text, fontWeight: 600 }}>
            How to read the results:
          </p>
          <ul
            style={{
              margin: 0,
              paddingLeft: space.xl,
              color: brand.textSoft,
              listStyle: "disc",
            }}
          >
            {howToRead.map((row, i) => (
              <li key={i} style={{ marginBottom: space.xs }}>
                <strong style={{ color: brand.text }}>{row.label}</strong> — {row.meaning}
              </li>
            ))}
          </ul>
        </div>
      )}

      {codeBasis && (
        <p
          style={{
            margin: 0,
            marginTop: space.md,
            paddingTop: space.md,
            borderTop: `1px dashed ${brand.border}`,
            fontSize: type.sm,
            color: brand.textMuted,
            fontFamily: "'JetBrains Mono', ui-monospace, monospace",
          }}
        >
          Code basis: {codeBasis}
        </p>
      )}

      {children}
    </section>
  );
}
