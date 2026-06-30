# Invention Disclosure #19 — Three-Dimensional Cylindrical Display System for Equidistant Letter Sequence Visualization

> Source-of-truth disclosure. The filing packet in
> `applications/19-els-3d-cylinder.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (three-dimensional scatter rendering, cylindrical-coordinate transforms, the Plotly
> library, equidistant-letter-sequence search itself — Rips/Witztum/Rosenberg 1994 is prior art);
> never fabricate dates or numbers; do **not** assert that any visualized pattern proves intent,
> authorship, or any theological or supernatural claim — the invention is a *visualization
> instrument*, and the "vertical column" is a geometric consequence of the mapping, described as
> such.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — the same inventor of record as the rest
  of this portfolio (see `.agents/memory` / STATUS.md), not a separate party.
- Assignee: Guardian Posse, LLC (Code Witness Academy / Code Witness Research Platform).
- Conception / reduction-to-practice: TODO — corroborate from the Code Witness Academy repository
  version history before handing to counsel (do not invent).
- Status: pre-filing draft; provisional to be filed (see `../STATUS.md`). The originating
  disclosure recommended a provisional but had **not** been filed; this portfolio therefore marks
  it `preparing`, not "Patent Pending".

## Field
Interactive scientific visualization of equidistant letter sequences (ELS) in long character
strings (here, Hebrew biblical corpora), and more particularly the geometric display of an ELS on
the surface of a three-dimensional cylinder.

## The problem
Prior-art ELS display tools (e.g., Torah Soft Bible Search Pro, 2003) present text in a flat
two-dimensional grid whose width the researcher tunes by hand. A flat grid cannot convey the
cylindrical wrapping that is mathematically inherent to a fixed-skip sequence, offers no
interactive rotation/zoom, and can show only one pattern at a time.

## The construction

### Core coordinate mapping
For a character at linear index `idx` in the text and a user-selectable (or auto-assigned)
cylinder width `W`, the system computes:

```
r   = W / (2π)                 # radius from circumference = W
row = ⌊ idx / W ⌋              # vertical position (reading progression)
col = idx mod W
θ   = (col / W) · 2π           # angular position
x   = r · cos θ ,  y = r · sin θ ,  z = row
```

**Load-bearing geometric property:** when `W` equals the ELS skip distance `d`, successive ELS
letters are exactly `W` characters apart and therefore land at the *same* angular position `θ` in
the next row — i.e. at identical `(x, y)` — forming a vertical column on the cylinder surface.
The column is the visual signature of the fixed-skip structure; it is a geometric consequence of
choosing `W = d`, and is described as such (no inferential claim).

### Two-layer interactive render
- **Shell layer** — a semi-transparent cylinder surface (parametric `θ`, `z`) at low opacity so it
  conveys depth without occluding text.
- **Text scatter layer** — each character plotted at its computed `(x, y, z)`; ELS-hit characters
  highlighted in a first style/colour distinct from non-ELS characters, with hover detail (position,
  row, column, skip).
- **Perspective camera** — a default eye position chosen so cylinder depth is visible while the
  vertical column remains readable from the initial view.

### Auto width–skip alignment + indicator
`W` is automatically set to the skip distance of the highest-ranked ELS result, and a real-time
indicator confirms when `W == d` (letters aligned) or instructs the user to set `W = d` when not.

### Multi-result overlay
Up to a small fixed number of ELS results are rendered simultaneously, each distinguished by a
distinct style, so a researcher can see whether multiple terms' columns coincide on one cylinder.

### Export
The scene exports as interactive HTML (full rotate/zoom/pan), a rasterised high-resolution image,
and a structured data file for downstream processing.

## What is claimed (vs. prior art)
The specific applied combination: the `r = W/(2π)` cylinder mapping with `z` as reading
progression; the **auto-set `W = d`** that turns the fixed-skip property into a visible vertical
column; the real-time alignment indicator; multi-result overlay on one surface; and the
tri-format export. **Not** claimed: 3-D scatter rendering, cylindrical coordinates, the Plotly
library, or ELS search itself.
