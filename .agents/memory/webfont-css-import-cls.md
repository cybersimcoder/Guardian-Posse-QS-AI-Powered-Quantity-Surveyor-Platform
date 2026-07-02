---
name: Web font @import causes delayed nav reflow (CLS)
description: A CSS @import for Google Fonts (vs a <link> in index.html) adds a multi-hop fetch chain that can delay font-swap by several seconds, causing visible layout shift in nav bars using that font.
---

Loading a webfont via `@import url(...)` inside a CSS file (e.g. `index.css`) is much slower than a `<link rel="stylesheet">` in `index.html`: the browser must fetch+parse the CSS bundle first, discover the `@import`, then fetch the Google Fonts CSS, then fetch the font files — a 3+ round-trip chain. With `display=swap`, text renders in the fallback font first and swaps once the real font loads, which can take several seconds on this chain. If that font is used in a fixed/flex nav row (e.g. `font-mono uppercase tracking-wider`), the width change on swap visibly reflows/shifts the nav.

**Why:** Reported symptom was "5 second delay and all the menus shift down" on atombeam-grid's Header — traced to Space Mono/Outfit loaded via `@import` in `src/index.css` while Inter was already (correctly) loaded via a direct `<link>` in `index.html`.

**How to apply:** When a nav/header uses a webfont and users report delayed shifting after page load, check whether that font is loaded via CSS `@import` vs an `index.html` `<link>`. Move all font `<link>` tags into `index.html` alongside `rel="preconnect"` hints so they're discovered immediately in parallel with HTML parsing, removing the CSS-bundle round-trip.
