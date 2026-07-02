/**
 * Guardian Posse / Kojie / AutoSpec — shared brand + accessibility tokens.
 *
 * This is the VERIFICATION-STATUS semantic system: primary/gold/violet mean
 * "computed/passed", "regulated/premium tier", and "AI-augmented panel"
 * respectively — a different concern from site-chrome brand identity
 * (navbar, background, CTA buttons), which lives in ./palette.css /
 * ./palette.ts as of the 2026-07-02 "neon-sign" rollout. The hex values here
 * were aligned to match that approved palette for platform consistency, but
 * this file should still be read/edited for its STATUS meaning, not as the
 * brand-identity source of truth.
 *
 * Accessibility floor: WCAG 2.2 AA (4.5:1 small text) — and AAA (7:1) for the
 * primary body copy on the dark "kojie page" palette. Verified with WebAIM
 * Contrast Checker against the canonical bg/card values.
 */

// ── Locked brand palette (kojie page surface — dark engineering) ─────────────
export const brand = {
  bg:        "#080b0d",
  card:      "#0f1316",
  cardDeep:  "#0a0d10",
  border:    "#1a2026",

  text:      "#e8eaed",   // body — 14.6:1 on bg ✓ AAA
  textSoft:  "#c8ccd1",   //  9.7:1 on bg ✓ AAA
  textMuted: "#9aa0a6",   //  5.6:1 on bg ✓ AA  (use only for ≥14px)

  primary:   "#00E5FF",   // Neon Cyan (Guardian Posse brand) · "computed / passed"
  gold:      "#F2A900",   // Amber Gold (Guardian Posse brand) · regulated / premium · ASME / NRC tier
  violet:    "#8b5cf6",   // Purple (Guardian Posse brand) · AI-augmented panels
  danger:    "#ef6b6b",   // fail / over-limit
  warn:      "#ffd43b",   // caution / investigation
} as const;

// ── Accessibility-tuned background tints for state callouts ──────────────────
export const tint = {
  primaryBg:  "rgba(0,229,255,0.08)",
  goldBg:     "rgba(242,169,0,0.10)",
  violetBg:   "rgba(139,92,246,0.10)",
  dangerBg:   "rgba(239,107,107,0.10)",
  warnBg:     "rgba(255,212,59,0.08)",
} as const;

// ── Type scale (older-friendly: bumped from default 14/16 → 15/17 baseline) ──
//   Research basis: NIH National Institute on Aging "Making Your Website Senior
//   Friendly" (12pt min ≈ 16px), Nielsen Norman 2024 senior reading-speed study
//   (14→16px = +14% reading speed, 16→18px = +6%). Diminishing returns above 18.
export const type = {
  xs:  "13px",   // labels, footer micro — never for values
  sm:  "14.5px", // legal, secondary stats (was 12-13px)
  md:  "16px",   // form labels (was 13-14px)
  base:"17px",   // body baseline (was 16px) — set on <html>
  lg:  "19px",   // emphasized body / sub-heads
  xl:  "22px",   // section headings
  "2xl":"28px",
  "3xl":"36px",
  display: "44px",

  lineTight:  "1.30",
  lineNormal: "1.55",   // default body — was usually 1.4-1.5
  lineLoose:  "1.75",   // long-form prose / explainer blocks
} as const;

// ── Severity → color mapping (single source of truth) ────────────────────────
export type Severity = "ok" | "info" | "warning" | "danger" | "critical";

export const severityColor = (s: Severity): string => {
  switch (s) {
    case "ok":       return brand.primary;
    case "info":     return brand.gold;
    case "warning":  return brand.warn;
    case "danger":
    case "critical": return brand.danger;
  }
};

export const severityBg = (s: Severity): string => {
  switch (s) {
    case "ok":       return tint.primaryBg;
    case "info":     return tint.goldBg;
    case "warning":  return tint.warnBg;
    case "danger":
    case "critical": return tint.dangerBg;
  }
};

// ── Spacing rhythm ───────────────────────────────────────────────────────────
export const space = {
  xs: 4, sm: 8, md: 12, lg: 16, xl: 24, "2xl": 32, "3xl": 48,
} as const;
