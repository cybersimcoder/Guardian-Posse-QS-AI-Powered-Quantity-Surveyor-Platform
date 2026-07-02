/**
 * Guardian Posse "neon-sign" brand palette — approved 2026-07-02.
 *
 * Brand-IDENTITY colors (navbar, background, CTA buttons, text accents),
 * distinct from the VERIFICATION-STATUS semantic system in tokens.ts.
 * The canonical CSS custom properties live in ./palette.css — this file
 * mirrors the same values for use in inline styles / non-CSS contexts.
 */
export const guardianPosseBrand = {
  neonCyan: "#00E5FF",
  electricBlue: "#0AA6F1",
  deepShadowBlue: "#06182b",
  amberGold: "#F2A900",
  purple: "#8b5cf6",
  ctaGradient: "linear-gradient(135deg, #00E5FF, #0AA6F1)",
  ctaText: "#06182b",
} as const;
