# Non-Provisional Utility Application Packet — #20 Full-Spectrum Skip-Distance Resonance Analysis

> Source disclosure: `inventions/20-els-resonance-spectrum.md`. Honesty rules per `_TEMPLATE.md`.
> This packet is filing-preparation assistance, not legal advice.
>
> **Deliberate exclusion (trade secret).** Per the originating disclosure's §5, the specific
> significant skip-distance constants (the "Sovereign Constants" framework) are trade secrets —
> **not** part of what is claimed and **never** to be transcribed as
> concrete values here. They are referred to only as "predefined mathematically significant skip
> distances." A dependent claim recites the *use* of such predefined markers without enumerating
> their values; counsel may decide whether to keep that as a claim or rely on trade-secret
> protection alone.
>
> **Scope note.** This is a frequency-profiling instrument; nothing asserts that a resonance peak
> proves intent, authorship, or any theological/supernatural claim. ELS search itself is prior art.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `20-els-resonance-spectrum-drawings.pdf`)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date and file within 12 months.
- [ ] **Trade-secret guard:** confirm no Sovereign-Constant numeric value appears in any filed text.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD FOR CHARACTERIZING A COMPLETE EQUIDISTANT-LETTER-SEQUENCE FREQUENCY SPECTRUM OF A SEARCH TERM ACROSS ALL INTEGER SKIP DISTANCES IN A RANGE BY VECTORIZED INTEGER-ARRAY BROADCASTING, WITH OVERLAID PREDEFINED SIGNIFICANT-SKIP MARKERS AND RANKED LOCAL-MAXIMUM PEAK DETECTION

### Cross-Reference to Related Applications
Not applicable. *(May cross-reference related ELS applications #19, #21, #22; if a provisional is
filed first, add the § 119(e) benefit claim.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to spectral characterization of equidistant letter
sequences (ELS) — computing and displaying the match profile of a search term across skip distances.

**The problem.** Prior-art tools evaluate a term at a few hand-entered skip distances, so peaks at
untried skips are missed; no prior system characterizes the *complete* ELS signature across the
whole skip space or systematically overlays predefined significant skip distances on it.

### Brief Summary of the Invention

Both a corpus text and a search term are encoded as fixed-width integer arrays (UTF-16-LE →
`uint16`). For each integer skip distance `d` in a range, the number of forward and reverse ELS
matches is computed by constructing a two-dimensional index matrix as the outer sum of a
start-position vector and a `d`-scaled offset vector, gathering candidate characters by that matrix,
and summing exact element-wise equality against the term array — without iterating over text
positions in an interpreted loop. A spectrum data structure maps each skip distance to its total
match count and is rendered as a frequency chart, annotated with vertical markers at predefined
mathematically significant skip distances and with ranked local-maximum peaks detected by a
neighbourhood comparison. The technical effect is an efficient, exhaustive, bidirectional ELS
frequency profile that surfaces enriched skip distances a hand-entered search would miss.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — Pipeline: corpus + term → UTF-16-LE `uint16` arrays → per-skip vectorized count over
  `[d_min, d_max]` (forward + reverse) → spectrum → annotated chart.
- FIG. 2 — Vectorized single-skip count: index matrix `= starts[:,None] + (offsets)[None,:]`;
  gather candidates; `count = Σ all(candidates == term)`; no interpreted position loop.
- FIG. 3 — Spectrum chart: skip (abscissa) vs. forward+reverse count (ordinate), with detected peak
  markers and vertical markers at predefined significant skip distances *(values withheld — trade
  secret)*.
- FIG. 4 — Peak detection: local-maximum neighbourhood comparison and ranking by descending count.

### Detailed Description of the Invention

*Integer-array vectorisation.* Corpus and term are encoded UTF-16-LE to `uint16` arrays so each
Hebrew consonant is a 16-bit integer and comparison is integer equality, enabling vectorised array
operations in place of an interpreted per-character loop.

*Single-skip count.* For text length `N`, term length `k`, and skip `d`, with `max_start = N −
d·(k−1)`: the index matrix is `arange(max_start)[:,None] + (arange(k)·d)[None,:]`; candidate
characters are gathered as `text_arr[indices]`; the count is the number of rows where all `k`
candidate characters equal the term array. Both the term and its reverse are evaluated and summed.

*Full-spectrum scan.* The single-skip count is iterated across every integer `d ∈ [d_min, d_max]`,
producing a `{ skip → total }` spectrum retaining positive entries.

*Predefined significant-skip annotation.* The chart overlays vertical markers at a set of predefined
mathematically significant skip distances. **The concrete constant values are a trade secret and are
deliberately omitted from this specification;** only the overlay of such predefined markers is
disclosed.

*Peak detection.* Interior points satisfying `count[i] ≥ min_count` and exceeding both neighbours
are recorded as peaks and ranked by descending count.

*Visualisation.* An interactive line chart presents skip vs. forward+reverse count with peak
markers, the predefined significant-skip markers, and hover detail.

### Claims

1. A computer-implemented method for characterizing a complete equidistant-letter-sequence (ELS)
   frequency profile of a search term, comprising: encoding a corpus text and the search term as
   integer arrays using a fixed-width Unicode encoding; for each integer skip distance `d` in a
   range `[d_min, d_max]`, computing a number of forward and reverse ELS matches of the term in the
   corpus at skip `d` using vectorized array-broadcasting operations; constructing a spectrum data
   structure mapping each skip distance to its total match count; and presenting the spectrum as a
   frequency chart with skip distance on the abscissa and match count on the ordinate.
2. The method of claim 1, wherein computing the matches at a single skip distance comprises
   constructing a two-dimensional index matrix as an outer sum of a start-position vector and a
   skip-scaled offset vector, gathering candidate characters by the index matrix, and performing an
   element-wise equality comparison against the term array without iterating over text positions in
   an interpreted-language loop.
3. The method of claim 1, wherein both a forward orientation and a reverse orientation of the search
   term are evaluated at each skip distance and their counts summed to produce the spectrum value.
4. The method of claim 1, further comprising detecting local maxima of the spectrum by a
   neighbourhood comparison in which an interior skip distance qualifies when its count is at least a
   minimum and exceeds both adjacent counts, and ranking the detected peaks by descending count.
5. The method of claim 1, further comprising annotating the frequency chart with vertical markers at
   a plurality of predefined mathematically significant skip distances.
6. The method of claim 5, wherein the values of the predefined significant skip distances are
   maintained as confidential configuration and are not recited herein.
7. The method of claim 1, wherein the fixed-width Unicode encoding is UTF-16-LE producing 16-bit
   integers and the corpus is a Hebrew biblical text normalized to remove final-form variants and
   vowel diacritics.
8. The method of claim 1, wherein the spectrum retains only skip distances having a positive total
   match count.
9. The method of claim 1, wherein the frequency chart is interactive and exposes, per skip distance,
   hover-accessible detail comprising the exact skip and count.
10. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1, including the vectorized single-skip count of
    claim 2 and the peak detection of claim 4.
11. A non-transitory computer-readable medium storing instructions that, when executed, cause
    performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 vectorized spectrum pipeline; FIG. 2 outer-sum index-matrix single-skip count; FIG. 3
spectrum chart with peaks and *withheld* significant-skip markers; FIG. 4 ranked local-maximum peak
detection. Total sheets: 4. Suggested publication figure: FIG. 3. *(Black-and-white line art
generated to `20-els-resonance-spectrum-drawings.pdf`; no Sovereign-Constant value appears.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-20`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 3

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. Anchor to the concrete vectorized computation (outer-sum index
  matrix, gather, equality-sum) producing an exhaustive bidirectional spectrum and its annotated
  rendering — a specific computational/visualization mechanism, not the abstract idea of "counting
  matches." Keep mental-process characterizations off the independent claim.
- **§103 Graham analysis:** (1) scope/content — ELS counting at chosen skips (Torah Soft), generic
  array broadcasting, local-maxima detection, frequency charts; (2) differences — an *exhaustive*
  per-skip scan rendered as a continuous bidirectional spectrum with overlaid predefined
  significant-skip markers and ranked peaks; (3) ordinary skill — a numerical-computing/data-vis
  engineer; (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** prior tools never scanned the whole skip space or rendered a
  term's complete ELS signature; the vectorized exhaustive scan + significant-skip overlay + ranked
  peaks is a non-predictable combination, not mere automation of a manual count.
- **Trade-secret interplay:** the significant-skip *values* are withheld; claim 5/6 recite their
  *use* generically. Counsel to weigh patent disclosure vs. trade-secret retention.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Rips, Witztum & Rosenberg (1994), *Statistical Science* — ELS algorithm/statistical model (NPL).
- Haralick / International Torah Codes Society proceedings (2001–2003) — ELS methodology (NPL).
- Torah Soft Bible Search Pro (2003) — manual skip-distance search (prior art).
- Vectorized array-broadcasting / signal-spectrum and peak-detection literature — NPL.
- Applicant's own public disclosures of the platform (mark § 102(b) date; copy attached).
