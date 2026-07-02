---
name: AtomBeam Guardian Posse re-theme
description: How atombeam-grid's standalone "Volt" green brand palette was converted to brand-tokens (Neon Cyan/Electric Blue), and what was deliberately left untouched.
---

atombeam-grid had a distinct dark theme built around a signature "Volt" green (#D4FF00) accent — a `text-gradient-volt` class, ~20 files with `rgba(212,255,0,...)` glow/shadow literals, and CSS vars named/commented "Volt". Re-themed to Guardian Posse neon (Neon Cyan #00E5FF primary, Electric Blue #0AA6F1 accent, Deep Shadow Blue #06182b background, Amber Gold #F2A900 secondary) while keeping AtomBeam's own Outfit/Space Mono fonts and its intentional 0rem (sharp-edge) radius.

**What was left untouched:** the Energration partner wordmark's own hardcoded colors (`#b3c2ea`, `#8fa1cc`, `#e8743b` in `EnergrationWordmark.tsx`/`Home.tsx`) — these render a sibling company's own brand mark, not AtomBeam/Guardian Posse chrome, so they're treated like a partner logo and never recolored (same precedent as not touching other companies' real brand identifiers).

**Why:** brand-tokens re-themes should unify the *product's own* chrome/accent system, not overwrite a distinct partner's visual identity embedded in a wordmark component.

**How to apply:** before bulk-replacing brand hex literals, grep for wordmark/logo components representing a *different* named company/partner and exclude their color literals from the sweep.

Also found and fixed a fully light-themed leftover page (`not-found.tsx`, `bg-gray-50`/`text-gray-900`/`text-gray-600`) that predated the dark theme entirely — swapped to `bg-background`/`text-foreground`/`text-muted-foreground` CSS-var classes so it inherits the palette going forward. `gen:oscal`/`gen:whitepaper-pdf` build-time exports regenerate with a new timestamp on every build — a timestamp-only diff in those committed generated files is expected noise, not a regression.
