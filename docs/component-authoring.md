# Component Authoring Guide — Scroll-Jank Prevention

> **Read this before adding sticky/fixed elements, decorative animations, or interactive transitions.**

---

## ❌ Pattern 1 — `backdrop-blur` on sticky or fixed elements

`backdrop-blur-*` forces the browser to promote the blurred element to its own
GPU compositing layer **and** composite every element behind it on every scroll
frame. On sticky or fixed elements this fires continuously while the user
scrolls, causing dropped frames on mid-range and low-end devices.

### Rule
```
// ✅ OK — stationary container (modal backdrop, hero overlay)
<div className="fixed inset-0 bg-black/70 backdrop-blur-sm" />

// ✅ OK — sticky nav where performance is measured and acceptable
// (add a comment explaining the trade-off)
<nav className="sticky top-0 bg-background/95 backdrop-blur-md" />
//   ^ Document the decision and consider removing blur on scroll-heavy pages.

// ❌ AVOID — sticky sub-header / breadcrumb bar with backdrop-blur
// These repaint on every scroll tick.
<div className="sticky top-16 z-40 bg-background/80 backdrop-blur-sm" />
//   ^ Replace with: bg-background (opaque) — no blur needed
```

### Fix
Replace `bg-background/95 backdrop-blur-*` with a fully opaque `bg-background`
on any element that is `sticky` or `fixed` and sits inside the scroll container.
The reference fix lives in `artifacts/guardian-qs/src/components/layout/BreadcrumbBar.tsx`.

---

## ❌ Pattern 2 — `transition-all` on nav/layout buttons

`transition-all` tells the browser to watch **every** CSS property for changes.
On nav buttons this includes layout properties (width, height, margin, padding)
that require a full layout recalculation, even when only `color` or
`background-color` are changing.

### Rule
```
// ❌ AVOID
<button className="… transition-all duration-150" />

// ✅ Prefer — limits transitions to paint-only properties
<button className="… transition-colors duration-150" />

// ✅ Also fine for elements that animate opacity only
<button className="… transition-opacity duration-150" />

// ✅ Use transition-[transform,opacity] for motion-only elements
<div style={{ willChange: "transform, opacity" }} className="… transition-[transform,opacity]" />
```

### Scope
Apply `transition-colors` (not `transition-all`) by default on all interactive
nav, layout, and toolbar elements. Reserve `transition-all` for components that
demonstrably animate a non-color property (gap, width, height, transform) **and**
are not inside a scroll container.

---

## ❌ Pattern 3 — Decorative blur-orb animations without `will-change`

`blur-3xl` / `blur-2xl` decorative orbs animated by Framer Motion with `repeat: Infinity`
trigger continuous repaints. Without `will-change: transform, opacity` the browser
repaints the blur on the main thread each frame.

### Rule
```tsx
// ❌ AVOID — missing will-change causes main-thread repaint on every frame
<motion.div
  className="absolute w-[820px] h-[620px] rounded-full blur-3xl"
  animate={{ y: [0, 24, 0], opacity: [0.55, 0.85, 0.55] }}
  transition={{ duration: 11, repeat: Infinity }}
/>

// ✅ CORRECT — will-change promotes to a GPU layer; style prop is correct place
<motion.div
  className="absolute w-[820px] h-[620px] rounded-full blur-3xl"
  style={{ willChange: "transform, opacity" }}
  animate={{ y: [0, 24, 0], opacity: [0.55, 0.85, 0.55] }}
  transition={{ duration: 11, repeat: Infinity, ease: "easeInOut" }}
/>
```

Always pair `repeat: Infinity` blur animations with:
1. `style={{ willChange: "transform, opacity" }}` on the `motion.*` element.
2. `useReducedMotion()` guard — pass `animate={reduce ? undefined : {...}}`.
3. A parent with `isolate` + `overflow-hidden` to contain the stacking context.

The canonical reference implementation is
`artifacts/guardian-qs/src/components/branding/AmbientStage.tsx`.

---

## Static decorative blurs (non-animated)

Plain `<div className="… blur-3xl" />` elements that are **not** inside a
`motion.*` component and do not animate are **fine** — they are painted once
and composited statically. No `will-change` is needed.

---

## Checklist before merging a new component

- [ ] No `backdrop-blur-*` on a `sticky` or `fixed` element (or documented trade-off comment added)
- [ ] All interactive nav/layout buttons use `transition-colors` (not `transition-all`)
- [ ] Any `motion.*` element with `blur-3xl`/`blur-2xl` and `repeat: Infinity` has `style={{ willChange: "transform, opacity" }}`
- [ ] Infinity animations are guarded with `useReducedMotion()`
- [ ] Decorative blur containers use `isolate overflow-hidden`
