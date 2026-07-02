---
name: kojie-tools nav two-row layout
description: Desktop top nav in kojie-tools was refactored to wrap category tabs to a second row instead of horizontal-scrolling on one line.
---

`artifacts/kojie-tools/src/components/Nav.tsx` desktop nav used to keep the category
tabs (NUCLEAR, DATA CENTER, PROJECT CONTROLS, ...) inline in the same `h-16` row as
the logo and right-side links, using `overflow-x-auto` + a right-edge fade to hint at
hidden/clipped tabs when they didn't fit.

That was changed to a two-row layout: the `h-16` row now holds only the logo (left)
and a `flex items-center gap-1` wrapper with Pro Tools dropdown / right-side links /
search / mobile buttons (right). The category tabs live in a separate row directly
below using `flex flex-wrap`, so they drop to a second (or third) line on narrower
viewports instead of overflowing or scrolling. The `lg:hidden` mobile hamburger menu
is untouched.

**Why:** user explicitly asked to "drop the main nuclear menu down to the next line"
because tabs were being clipped/scrolled at common desktop widths — flex-wrap on its
own row is simpler and more discoverable than horizontal scroll.

**How to apply:** if the user says "guardian posse" or "nuclear menu" while looking at
a canvas iframe or screenshot that's actually showing the kojie-tools artifact (titled
"Nuclear Decommissioning Tools", branded "Guardian Posse™ × Energration" in the nav
logo), they most likely mean this Nav.tsx — not the separate `guardian-qs` artifact,
which has a completely different UI/nav (VerificationBar, Sidebar). Confirm which
artifact is on screen before editing.
