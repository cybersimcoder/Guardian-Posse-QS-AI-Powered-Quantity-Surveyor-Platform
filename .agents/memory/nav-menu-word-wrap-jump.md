---
name: Nav menu word-wrap jump bug
description: A distinct nav-instability bug class from nav-dropdown-fixed-positioning.md — per-word text wrap inside a fixed-height header row, not dropdown mispositioning.
---

Symptom: user reports "main menus jumping around" on a page. There are (at least) two unrelated root causes that produce this symptom across the Guardian Posse family of artifacts:

1. **Fixed-position dropdown, hardcoded offset** — see `nav-dropdown-fixed-positioning.md`. Already fixed in kojie-tools' Nav.tsx.
2. **Per-word text wrap inside a fixed-height flex row** (this file) — found and fixed in AutoSpec's `layout.tsx`. The header packed a brand strip + 6 multi-word category tabs into one `h-14` flex row with `justify-between` and no `whitespace-nowrap`/`shrink-0` on the labels. At normal desktop widths there wasn't enough room, so individual words wrapped inside each tab/label (e.g. "WATER & DESALINATION" broke onto two lines) inside a box too short to contain it — visually reads as items jumping/overlapping as available width changes.

**Why:** Tailwind flex rows don't reflow to a new line by default; without `flex-wrap` the items just compress, and without `whitespace-nowrap` a compressed item's *text* wraps rather than the item itself, which is much more visually broken (multi-line labels inside a single-line-height container).

**How to apply:** When a report of "menu/nav jumping" comes in, don't assume it's the dropdown-positioning bug — screenshot the actual page at normal desktop width (1280px) first. If category/nav labels show broken mid-word line wraps, the fix is the same shape as the kojie-tools two-row pattern: split the header into an identity row (fixed height) and a separate `flex flex-wrap` row for the category tabs below it, with `whitespace-nowrap` + `shrink-0` on every label so wrapping happens at the item level, not mid-word.
