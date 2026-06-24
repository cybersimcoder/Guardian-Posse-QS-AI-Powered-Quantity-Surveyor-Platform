# Patent drawing packages (USPTO 37 CFR 1.84 black-and-white line art)

Each patent packet gets one drawing PDF, generated from a declarative spec.

- **Specs:** `patent-filing/drawings/specs/NN-slug.mjs` (one per patent).
- **Renderer:** `artifacts/atombeam-grid/scripts/gen-patent-drawings.mjs`
  (pdfkit lives in that artifact; the drawing content lives here).
- **Output:** `patent-filing/applications/NN-slug-drawings.pdf`.
- **Run:** `pnpm --filter @workspace/atombeam-grid run gen:patent-drawings`

The renderer enforces the format (letter sheet, 37 CFR 1.84 margins, solid black
lines, >= 9 pt legend text, "FIG. N" labels, a docket/sheet header in the top
margin). A spec only declares *what* each figure shows.

## Honesty rules (non-negotiable)

- Figure text must come from the packet's own `Brief Description` + `Detailed
  Description`. Use the same component names, field names, and step language.
- The number of figures MUST equal the packet's PART B "Total drawing sheets".
- Never draw a claim of having "built", "tested", "certified", or "deployed"
  anything. These are conceptual line drawings of the disclosed method/system.
- Keep math/notation identical to the spec (e.g. `HMAC-SHA256`, `Φ_W`, `Ω`).

## Schema

```js
export default {
  slug: "07-lcra",                 // matches applications/07-lcra.md
  title: "TITLE IN CAPS",          // from the packet
  inventor: "Inventor: James Michael Collins",
  docket: "GP-NP-07",              // GP-NP-NN
  figures: [ /* one object per FIG. */ ],
};
```

### Figure object

```js
{
  n: 1,                            // FIG. number (consecutive from 1)
  nodes: [ /* boxes/diamonds/etc. */ ],
  edges: [ /* arrows between nodes */ ],
  draw:  [ /* freeform ops for graphs/trees/tables/notes */ ],
}
```

### Coordinates

All coordinates are **normalized 0..100**: `x` runs left→right across the sheet,
`y` runs top→bottom. `w`/`h` are also in 0..100 units (percent of the figure
area). Nodes are positioned by their **center** (`x`,`y`). The renderer maps
0..100 into the legal sight area, so you never deal with points or margins.

Rough capacity: the figure area is ~497 x ~617 pt. A line of 9 pt text holds
~10 normalized width units per ~7 characters; keep box labels short and let the
renderer wrap (`\n` forces a line break).

**Minimum text size (37 CFR 1.84(p)(3)):** all lettering must be >= 9 pt
(1/8 inch). The renderer **hard-enforces** this floor (`clampPt`) on every text
path, so any `size` below 9 is silently raised to 9. Do **not** use sub-9 sizes
to cram dense text into a small box — it will be enlarged at render time and may
overflow. Size your boxes for 9 pt text instead.

### Node

```js
{ id: "enc", x: 21, y: 42, w: 32, h: 26,
  shape: "rect",                  // rect | roundrect | diamond | ellipse | cylinder
  text: "ENCODER\n...",           // wrapped + centered; \n = hard break
  size: 9,                         // optional, >= 9 (1/8 inch) ; bold: true optional
}
```

### Edge

```js
{ from: "enc", to: "ver",
  arrow: "end",                    // end (default) | both | none
  dash: true,                      // optional dashed line
  label: "YES",                    // optional mid-line label (white-backed)
  points: [[50, 60]],              // optional normalized waypoints for routing
}
```

### Freeform draw ops (for curves, trees, pie/bar slices, tables, captions)

```js
{ op: "line",   x1, y1, x2, y2, dash }
{ op: "arrow",  x1, y1, x2, y2 }
{ op: "rect",   x, y, w, h, text, round, bold, size }   // x,y = top-left
{ op: "diamond",x, y, w, h, text }                       // x,y = center
{ op: "ellipse",cx, cy, rx, ry }
{ op: "polyline", pts: [[x,y],...], close, dash }
{ op: "curve",  pts: [[x,y],...] }                       // smooth through points
{ op: "text",   x, y, w, text, size, align, bold, ital } // x,y = top-left of block
```

See `specs/01-crta.mjs` for a complete worked example (block diagram, flowchart
with a decision diamond, a fault-mode diagram, and a chained-data diagram).
