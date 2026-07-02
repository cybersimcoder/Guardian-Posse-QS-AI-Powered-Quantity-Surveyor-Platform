---
name: Brand-token WCAG AA contrast tuning
description: How the shared Guardian Posse "neon-sign" palette handles AA contrast for light-mode text and sparing tertiary accents.
---

When a brand hue is used both as a background fill (button/badge, 3:1 UI-component threshold) and directly as text color via a semantic alias (e.g. `text-primary`, a status `fg`), the two uses need different lightness values — the raw brand hex often fails 4.5:1 text contrast even though it's fine as a fill.

**Why:** Electric Blue `#0AA6F1` and Amber Gold `#F2A900` read fine as button/badge fills on white or as fills with white text, but only hit ~2.7–3:1 against white when used AS text — well under the 4.5:1 AA text minimum. Similarly, Purple `#8b5cf6` (tertiary accent) hits only 4.23:1 as text on the Deep Shadow Blue `#06182b` brand background — borderline-failing for small badge text even though it's compliant as a border/UI accent (3:1).

**How to apply:** Keep one raw brand token for fills/borders/large-UI-element use, and darken (light backgrounds) or lighten (dark backgrounds) a *duplicate* value specifically where the hue is bound to a text-color CSS var or inline `fg`. Verified via luminance-ratio calculation (WCAG formula), not eyeballing. Example fixes: light-mode `--primary`/`--accent` darkened from L49%→L35% (200 92%) to hit 5.07:1 on white; `--secondary` darkened L38%→L30% (42 100%) to hit 4.71:1; a purple badge `fg` lightened from `#8b5cf6` to `#976ef7` (258 90% 70%) to hit 5.02:1 on the dark bg. Document the "why darkened/lightened" inline as a CSS comment so it isn't silently reverted later.
