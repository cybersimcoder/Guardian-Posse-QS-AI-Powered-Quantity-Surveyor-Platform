---
name: Nav dropdown fixed positioning
description: How to avoid a floating nav dropdown overlapping its own wrapped nav row
---

A `fixed`-position dropdown menu anchored with a hardcoded `top: "66px"` (or similar) breaks as soon as the
trigger row wraps to two lines (e.g. category tabs wrapping under a logo row) — the dropdown renders on top
of the second row instead of below it.

**Why:** the hardcoded offset assumes a fixed single-row nav height; any responsive wrap invalidates it silently
(no error, just visual overlap) since the row that overflows is not accounted for.

**How to apply:** compute the dropdown's `top` from the real nav element's `getBoundingClientRect().bottom` at
open-time (store in state, e.g. `dropdownTop`), not a literal pixel value. Add a small explicit offset (e.g. +6px)
for visual breathing room. Applies to any similar "fixed" or "absolute" dropdown/menu anchored to a nav that can
wrap (mobile breakpoints, dynamic content, added nav items).
