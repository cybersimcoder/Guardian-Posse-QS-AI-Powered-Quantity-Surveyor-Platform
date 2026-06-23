---
name: backdrop-filter traps position:fixed overlays
description: A full-screen fixed overlay rendered inside an element with backdrop-filter is sized to that element, not the viewport — looks "transparent".
---

A `position: fixed` overlay (e.g. a mobile menu with `fixed inset-0`) that lives
**inside** an ancestor with a non-`none` `backdrop-filter` is positioned relative
to that ancestor's box, NOT the viewport. CSS spec: any element with
`filter`, `transform`, `perspective`, `will-change`, or a non-`none`
`backdrop-filter` becomes the containing block for fixed descendants.

**Symptom seen:** atombeam-grid `Header.tsx` mobile menu looked like it had a
transparent background — nav items bled over the hero. The header is a
`<motion.header>` whose `style.backdropFilter` is animated via framer-motion
`useTransform`, starting at `blur(0px)`. `blur(0px)` is still non-`none`, so even
at scroll-top the header was the containing block. The menu's `inset-0` collapsed
to the ~80px header box; its opaque `bg-background` only painted that strip while
the nav overflowed below onto the page.

**Why the obvious fix failed:** changing `bg-background/95` → solid
`bg-background` did nothing, because the background WAS opaque — it just covered
the wrong (tiny) box. The bug is geometry, not color.

**Fix:** render the overlay as a SIBLING of the backdrop-filtered element (move the
`<AnimatePresence>` menu out of `<motion.header>`, wrap both in a fragment). Then
`fixed inset-0` resolves against the viewport again.

**How to apply:** any time a fixed full-screen overlay renders short/clipped or
"see-through", check every ancestor for `backdrop-filter`/`filter`/`transform`
(including framer-motion `style` transforms and `blur(0px)`). Hoist the overlay
out of that ancestor (or portal it to body).
