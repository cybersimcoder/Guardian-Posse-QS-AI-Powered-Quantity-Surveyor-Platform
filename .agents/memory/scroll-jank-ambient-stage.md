---
name: Scroll jank — AmbientStage + backdrop-blur + transition-all
description: Three CSS patterns that compound into scroll jank in guardian-qs; fixes applied.
---

## Rule
Avoid these three patterns on any page that scrolls:

1. **`blur-3xl` + framer-motion Infinity animations without `will-change`** — `AmbientStage.tsx` had three `motion.div` orbs with `blur-3xl` running infinite y+opacity loops. Without `will-change: transform, opacity` the browser repaints the page's compositing layer every animation frame, conflicting with scroll compositing. Fix: add `willChange: "transform, opacity"` to each orb's inline style and `isolate` class on the container.

2. **`backdrop-blur-sm` on `sticky` elements** — `BreadcrumbBar.tsx` had `backdrop-blur-sm` on its sticky bar. Every scroll tick forces a repaint of the backdrop blur layer. Fix: replace with solid `bg-background`.

3. **`transition-all` on nav buttons** — transitions every CSS property (including layout ones like `width`, `padding`, `margin`) on hover. Replace with `transition-colors` for hover-state-only transitions.

**Why:** These patterns are individually tolerable but stack. Together they cause visible frame drops on mid-range hardware while scrolling.

**How to apply:** Any new sticky/fixed UI element: no `backdrop-blur`. Any new animated background orb: always add `willChange`. Any nav button: always use `transition-colors` not `transition-all`.
