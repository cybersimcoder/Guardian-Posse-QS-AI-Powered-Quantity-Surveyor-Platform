# Invention Disclosure #21 — Automated Multi-Term ELS Convergence-Zone Detector

> Source-of-truth disclosure. The filing packet in
> `applications/21-els-convergence-zone.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (sliding-window scanning, interval/proximity grouping, sort-and-dedup, density ratios,
> ELS search itself); never fabricate numbers; do **not** assert that a convergence proves intent,
> authorship, or any theological/supernatural claim — this is a *proximity-detection instrument*,
> and "strongest evidence of intentional encoding" language in the source is reported as the
> researcher's interpretive convention, not asserted by the system.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the portfolio.
- Assignee: Guardian Posse, LLC (Code Witness Academy).
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; provisional to be filed (`../STATUS.md`); `preparing`, not "Patent
  Pending".

## Field
Automated detection of text regions where multiple distinct ELS search terms co-occur within a
proximity window, with ranking by term diversity and match density.

## The problem
Researchers previously ran a separate ELS search per term, visually compared result tables, and
hand-computed whether positions fell within a meaningful window. No prior system automated all
three steps end-to-end into a ranked list of convergence zones.

## The construction

### Per-term ELS hit enumeration
For each term `t₁…tₙ`, every ELS hit is enumerated (forward and reverse) as a record
`{ position, end_position = position + skip·(k−1), skip, direction, term }`.

### Anchor-based sliding window
All hits across all terms are merged and sorted by position. **Every hit serves as a window
anchor**: for an anchor at `p`, the window `[p, p + W]` (default window size `W`) collects all hits
whose positions fall inside it; the set of distinct terms present is computed; a zone is recorded
when `|distinct terms| ≥ min_terms` (default 2). Anchoring on every hit guarantees no zone is
missed regardless of which term opens the region.

### Density score
Each zone gets `density = (hits in window / W) · 1000`, a window-normalised enrichment indicator
comparable across regions.

### Centre-distance deduplication + ranking
Because consecutive anchors overlap, zones are sorted by `(−term_count, −hit_count)` and a zone is
kept only if its centre is at least `W/4` from every already-kept centre; at most a fixed number of
zones (e.g. 30) are returned — the most significant non-overlapping regions.

### Visualisation
Zones render as an interactive timeline: horizontal bars for each zone's span, styled by term
count, with hover detail (terms present, hit counts, density) and a mapping from text position to
biblical book/chapter reference.

## What is claimed (vs. prior art)
The specific applied combination: per-term bidirectional hit enumeration → single merged sorted
list → **every-hit-as-anchor** windowed multi-term co-occurrence detection → density scoring →
centre-distance (`W/4`) deduplication with diversity-then-count ranking and a returned-zone cap.
**Not** claimed: sliding-window scanning, proximity grouping, sort/dedup, density ratios, or ELS
search itself.
