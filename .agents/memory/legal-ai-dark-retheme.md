---
name: Verified Legal AI dark re-theme
description: How verified-legal-ai was converted from a standalone light theme to the shared Guardian Posse dark neon-sign palette.
---

verified-legal-ai previously had its own standalone light HSL theme in `index.css` (no brand-tokens usage). Converted to full dark Guardian Posse branding by importing `@workspace/brand-tokens/{a11y,palette}.css` and replacing the `:root` color vars with the dark palette (same values as guardian-qs), while KEEPING the app's own fonts (Fraunces serif/Inter sans) and sharper `--radius`.

**Why:** user explicitly chose "full re-theme to match the dark neon-sign look" over a lighter accent-only swap, to match the rest of the Guardian Posse portfolio (guardian-qs, kojie-tools, autospec).

**How to apply:**
- Most components already used semantic Tailwind token classes (bg-primary, text-muted-foreground, etc.), so the CSS var swap cascaded automatically — very little component-level editing was needed.
- Two literal glow-blob colors (`bg-[hsl(199_89%_45%/0.10)]` in Hero.tsx/Legal.tsx) had to be hand-converted to `bg-accent/10`.
- Clerk's `appearance.variables`/`.elements` in App.tsx are NOT theme-token-driven — they use hardcoded HSL strings and must be manually swapped to dark equivalents (background, foreground, borders, inputs, formButtonPrimary) whenever an artifact using Clerk is re-themed.
- `not-found.tsx` (404 page) used raw `bg-gray-50`/`text-gray-900` instead of tokens — a common miss since it's rarely visited; converted to `bg-background`/`text-foreground`/`text-muted-foreground`/`text-destructive`.
- Categorical/semantic status colors (amber/emerald/sky/purple badges for patent stages, verification confidence, stability caveats) are intentionally left unchanged — they are not brand identity chrome (see patent-marker-honesty.md).
- Building this artifact locally requires `PORT` and `BASE_PATH` env vars set (e.g. `PORT=5999 BASE_PATH=/verified-legal-ai pnpm --filter @workspace/verified-legal-ai run build`) — the vite config throws otherwise; deploy sets these automatically.
