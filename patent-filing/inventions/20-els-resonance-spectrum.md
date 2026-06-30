# Invention Disclosure #20 — Full-Spectrum Skip-Distance Resonance Analysis for Hebrew Texts

> Source-of-truth disclosure. The filing packet in
> `applications/20-els-resonance-spectrum.md` is derived from this. Honesty rules per
> `applications/_TEMPLATE.md`: claim only the specific applied combination, never the classical
> primitives (UTF-16 encoding, NumPy-style array broadcasting, local-maxima detection, frequency
> charting, ELS search itself); never fabricate numbers; do **not** assert that any resonance peak
> proves intent, authorship, or any theological/supernatural claim — this is a *frequency-profiling
> instrument*.
>
> **Deliberate exclusion (trade secret).** The disclosure's own §5 recommends trade-secret
> protection for the Sovereign-Constants framework — the specific significant skip-distance
> constants (e.g. the values otherwise written as Nexus-Bridge / Reentrance / Cubic Anchor and
> their multiples). Those concrete values are trade secrets, are **NOT** part of what is claimed
> here, and must **never** be transcribed as numbers in this portfolio. They are referred to only
> symbolically as "the Sovereign Constants" / "predefined mathematically significant skip
> distances." This matches the Sovereign-Constants exclusion already applied elsewhere in the portfolio.

## Inventor / assignee
- Inventor: James "Kojie" Collins (kojie@kojie.works) — same inventor of record as the portfolio.
- Assignee: Guardian Posse, LLC (Code Witness Academy).
- Conception / reduction-to-practice: TODO — corroborate from repository history (do not invent).
- Status: pre-filing draft; provisional to be filed (`../STATUS.md`); `preparing`, not "Patent
  Pending".

## Field
Spectral characterisation of equidistant letter sequences: computing and displaying the complete
ELS match profile of a search term across all integer skip distances in a range.

## The problem
Prior-art tools evaluate a term at a few hand-entered skip distances, so researchers miss peaks at
untried skips and no tool has ever characterised a term's *complete* ELS signature across the whole
skip space, nor systematically related peaks to predefined significant skip distances.

## The construction

### Integer-array vectorisation
The Hebrew corpus and the search term are each encoded as fixed-width integer arrays (UTF-16-LE →
`uint16`), so character comparison is integer equality and the whole scan runs as vectorised array
operations rather than an interpreted per-character loop.

### Vectorised count at one skip
For text length `N`, term length `k`, skip `d`:

```
max_start = N − d·(k−1)
indices   = arange(max_start)[:,None] + (arange(k)·d)[None,:]   # outer-sum index matrix
candidates = text_arr[indices]
count      = sum( all(candidates == term_arr, axis=1) )         # no Python position loop
```

Both forward and reverse term orientations are evaluated and summed.

### Full-spectrum scan
The single-skip count is iterated across every integer `d ∈ [d_min, d_max]`, building a
`{ skip → total_count }` spectrum (only positive entries retained).

### Significant-skip annotation (symbolic — values withheld)
The spectrum chart is annotated with vertical markers at a set of **predefined mathematically
significant skip distances ("the Sovereign Constants")**. *The concrete constant values are a
trade secret and are deliberately omitted here* — only the fact that such predefined markers are
overlaid is disclosed.

### Peak detection
Local maxima are found by a neighbourhood comparison (`count[i] ≥ min_count` and greater than both
neighbours) and ranked by descending count, surfacing the most enriched skip distances.

### Visualisation
An interactive line chart: skip on the abscissa, forward+reverse match count on the ordinate, with
peak markers, the symbolic significant-skip markers, and hover detail.

## What is claimed (vs. prior art)
The specific applied combination: integer-array vectorised **exhaustive** skip scan (outer-sum
index matrix, no interpreted loop) producing a complete bidirectional ELS frequency spectrum, with
overlaid predefined significant-skip markers and ranked local-maxima peak detection. **Not**
claimed: UTF-16 encoding, array broadcasting, local-maxima detection, frequency charting, ELS
search, **or the specific Sovereign-Constant values (trade secret)**.
