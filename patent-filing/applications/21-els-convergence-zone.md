# Non-Provisional Utility Application Packet — #21 Multi-Term ELS Convergence-Zone Detector

> Source disclosure: `inventions/21-els-convergence-zone.md`. Honesty rules per `_TEMPLATE.md`.
> This packet is filing-preparation assistance, not legal advice.
>
> **Scope note.** This is a proximity-detection instrument; nothing here asserts that a convergence
> proves intent, authorship, or any theological/supernatural claim. The source's "strongest evidence
> of intentional encoding" language is the researcher's interpretive convention, not a system claim.
> ELS search itself is prior art.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `21-els-convergence-zone-drawings.pdf`)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date and file within 12 months.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD FOR DETECTING MULTI-TERM EQUIDISTANT-LETTER-SEQUENCE CONVERGENCE ZONES IN A CHARACTER CORPUS BY ANCHOR-BASED SLIDING-WINDOW CO-OCCURRENCE DETECTION, CENTRE-DISTANCE DEDUPLICATION, AND DIVERSITY-THEN-DENSITY RANKING

### Cross-Reference to Related Applications
Not applicable. *(May cross-reference related ELS applications #19, #20, #22; if a provisional is
filed first, add the § 119(e) benefit claim.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to automated detection of regions of a character corpus
where multiple distinct equidistant-letter-sequence (ELS) terms co-occur within a proximity window.

**The problem.** Researchers previously ran a separate ELS search per term, visually compared result
tables, and hand-computed whether positions fell within a meaningful window. No prior system
automated all three steps into a ranked list of non-overlapping convergence zones.

### Brief Summary of the Invention

For each of a plurality of search terms, all ELS hit positions are enumerated in both forward and
reverse directions, each as a record carrying start position, end position, skip distance, direction,
and term. The records are merged into one list sorted by position. Each hit position serves as a
window anchor: all hits whose positions fall within `[anchor, anchor + W]` are collected, the set of
distinct terms present is computed, and the window is recorded as a convergence zone when the number
of distinct terms meets or exceeds a minimum threshold. Each zone receives a density score equal to
its hit count divided by the window size and scaled to a common base. Overlapping zones are
deduplicated by retaining only zones whose centres are separated by at least a fraction of the window
size, after sorting by descending distinct-term count and then descending hit count, and at most a
fixed number of zones is returned. The technical effect is automatic, ranked discovery of multi-term
co-occurrence regions with no manual table comparison.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Pipeline: per-term bidirectional ELS hit enumeration → merge + sort all hits →
  anchor-based sliding window → distinct-term threshold → density scoring → centre-distance
  deduplication → ranked zones → timeline chart.
- FIG. 2 — Anchor sliding window: each hit as anchor; window `[anchor, anchor + W]`; count distinct
  terms; record a zone when distinct terms `≥ min_terms`.
- FIG. 3 — Centre-distance deduplication and ranking: keep a zone only if its centre is `≥ W/4` from
  every kept centre; rank by `(−term_count, −hit_count)`; cap returned zones.
- FIG. 4 — Zone record and density: fields (centre, span, terms_present, term_count, hit_count,
  density `= hits/W·1000`); timeline bars mapped to book/chapter.

### Detailed Description of the Invention

*Per-term hit enumeration.* For each term, every ELS hit is enumerated forward and reverse as
`{ position, end_position = position + skip·(k−1), skip, direction, term }`.

*Merge + anchor window.* All hits across all terms are merged and sorted by position. For each anchor
hit at position `p`, the window `[p, p + W]` collects all hits inside it; `terms_present` is the set
of distinct terms; a zone `{ center, window_start, window_end, terms_present, term_count, hit_count,
density }` is recorded when `term_count ≥ min_terms` (default 2). Anchoring on every hit guarantees
no zone is missed regardless of which term opens the region.

*Density.* `density = (hit_count / W)·1000`, a window-normalised enrichment indicator comparable
across regions.

*Deduplication + ranking.* Zones are sorted by `(−term_count, −hit_count)`; a zone is kept only if
its centre lies at least `W/4` from every already-kept centre; the process stops at a fixed cap
(e.g. 30 zones).

*Visualisation.* Zones render as an interactive timeline of horizontal bars styled by term count,
with hover detail (terms present, hit counts, density) and a mapping from text position to biblical
book/chapter reference.

### Claims

1. A computer-implemented method for detecting multi-term equidistant-letter-sequence (ELS)
   convergence zones in a character corpus, comprising: for each of a plurality of search terms,
   computing a set of ELS hit position records each specifying a start position and a skip distance;
   merging the records across all terms into a single position-sorted list; for each hit position
   record serving as an anchor, identifying all hit records whose start positions fall within a
   window `[anchor_position, anchor_position + window_size]`; computing a set of distinct terms
   represented within the window; recording the window as a convergence zone when the number of
   distinct terms equals or exceeds a minimum threshold; and returning a ranked list of
   non-overlapping convergence zones ordered by term diversity and hit density.
2. The method of claim 1, wherein overlapping convergence zones are deduplicated by retaining only
   zones whose centres are separated by at least a fraction of the window size.
3. The method of claim 2, wherein the fraction is one quarter of the window size.
4. The method of claim 1, further comprising computing a density score for each convergence zone as
   the ratio of its hit count to the window size scaled to a common base.
5. The method of claim 1, wherein the ELS hit position records include matches in both forward and
   reverse reading directions.
6. The method of claim 1, wherein the ranked list is ordered first by descending distinct-term count
   and then by descending hit count, and is limited to a fixed maximum number of zones.
7. The method of claim 1, wherein each ELS hit position record further specifies an end position
   computed as the start position plus the skip distance times one less than the term length.
8. The method of claim 1, further comprising mapping each convergence zone's start and end positions
   to biblical book and verse references and displaying the zones as an interactive timeline chart
   with hover-accessible term detail.
9. The method of claim 1, wherein the corpus is a Hebrew biblical text normalized to remove
   final-form variants and vowel diacritics.
10. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1, including the centre-distance deduplication of
    claim 2 and the density scoring of claim 4.
11. A non-transitory computer-readable medium storing instructions that, when executed, cause
    performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 convergence-zone pipeline; FIG. 2 anchor sliding-window co-occurrence; FIG. 3 centre-distance
deduplication and diversity-then-density ranking; FIG. 4 zone record fields and density timeline.
Total sheets: 4. Suggested publication figure: FIG. 2. *(Black-and-white line art generated to
`21-els-convergence-zone-drawings.pdf`.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-21`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. Anchor to the concrete anchor-window co-occurrence computation,
  centre-distance (`W/4`) deduplication, and diversity-then-density ranking over enumerated ELS hit
  records — a specific data-processing mechanism, not the abstract idea of "noticing nearby words."
- **§103 Graham analysis:** (1) scope/content — single-term ELS search, generic sliding-window/
  interval grouping, sort-and-dedup, density ratios; (2) differences — automated multi-term
  enumeration → every-hit-anchored windowing → centre-distance dedup → diversity-first ranking with a
  cap; (3) ordinary skill — a text-analytics software engineer; (4) secondary considerations — none
  established to date.
- **Why non-obvious (KSR-proof):** prior practice was manual table comparison; the specific automated
  pipeline (anchor-on-every-hit + `W/4` dedup + diversity-then-density rank) is a non-predictable
  combination beyond mere automation.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Rips, Witztum & Rosenberg (1994), *Statistical Science* — ELS clustering/proximity (NPL).
- Torah Soft / academic matrix software — manual multi-term comparison (prior art).
- Sliding-window / interval-overlap and density-clustering literature — NPL.
- Sort-and-deduplicate / non-maximum-suppression techniques — NPL.
- Applicant's own public disclosures of the platform (mark § 102(b) date; copy attached).
