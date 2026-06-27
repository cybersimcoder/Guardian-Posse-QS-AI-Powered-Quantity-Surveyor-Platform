---
name: Radix shadcn Select iOS touch-scroll
description: Why shadcn Select option lists won't finger-scroll on iPhone Safari, and the single-scroll-container fix.
---

# Radix shadcn Select — iOS Safari touch-scroll

**Symptom:** On iPhone Safari, a shadcn `<Select>` dropdown opens fine but the option
list cannot be scrolled with a finger (mouse-drag/desktop works, so Playwright can't
reproduce it — its touch context also tends to fail hydration, a harness limitation).

**Root cause (nested scroll containers):** Radix's own Viewport
(`[data-radix-select-viewport]`) is already the intended scroll surface — Radix gives it
`overflow: hidden auto` + injects `-webkit-overflow-scrolling: touch`. The shadcn
`select.tsx` wrapper added a *second, competing* scroller by putting `overflow-y-auto` on
the outer `SelectContent`, and in `position="popper"` mode it clamped the Viewport to
`h-[var(--radix-select-trigger-height)]`. On iOS Safari, nested scrollers steal the touch
gesture, so neither layer scrolls.

**Fix:** Make the Viewport the SINGLE scroll container.
- `SelectContent`: `overflow-y-auto overflow-x-hidden` → `overflow-hidden` (it only clips/bounds).
- `SelectPrimitive.Viewport` popper branch: `h-[var(--radix-select-trigger-height)]` →
  `max-h-[var(--radix-select-content-available-height)] ... overscroll-contain`.
- Keep the scroll-up/down buttons; desktop wheel + buttons still work.

**Why it works:** `--radix-select-content-available-height` is set by Floating UI on the
Content and inherits to the Viewport, so the Viewport bounds itself and owns scrolling;
no outer scroller competes for the iOS touch gesture.

**Scope note:** All six artifacts ship an essentially identical `select.tsx` (only theme
color tokens differ). This was applied to **kojie-tools only** (the reported artifact).
Propagate the same two-line change to siblings only if they show the same iOS symptom.

**Verification gap:** iPhone Safari touch can't be exercised by the Playwright harness —
final confirmation requires manual QA on a physical device.
