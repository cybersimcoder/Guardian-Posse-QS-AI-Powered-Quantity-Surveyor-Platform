---
name: Growing live-frame list shifts page layout
description: An interval-driven list capped by array.slice(0,N) still causes page-wide layout shift for the first N ticks if its container uses min-h instead of a fixed h.
---

A `setInterval`-driven list (e.g. live telemetry frames) that unshifts new items and caps size via `arr.slice(0, N)` looks height-bounded once full, but if its container CSS is `min-h-[...]` rather than a fixed `h-[...]`, the box still grows taller on every tick until the cap is reached (N × tick_interval seconds). Everything below that container on the page shifts down during that window — read by users as "jumping," "blinking text," or a timed "N-second delay then things shift."

**Why:** atombeam-grid's Home page Visualizer defaults to the "Reactor Protection Sensor" device and appends a frame every 1.1s up to 6 — `min-h-[340px]` let the box grow for the first ~5.5s, shifting every section below it (through Patents/Legal/ROI Calculator) down the page during that window.

**How to apply:** For any interval/streaming list rendered inline in a page (not a fixed-viewport widget), give its container a fixed `h-[...]` (not `min-h-[...]`) sized for the eventual capped item count, with `overflow-hidden` and internal flex layout, so the box occupies its final size from the very first render — never grows/shrinks as items stream in.
