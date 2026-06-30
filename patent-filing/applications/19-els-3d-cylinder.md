# Non-Provisional Utility Application Packet — #19 Three-Dimensional Cylindrical ELS Visualization

> Source disclosure: `inventions/19-els-3d-cylinder.md`. Honesty rules per `_TEMPLATE.md`. This
> packet is filing-preparation assistance, not legal advice.
>
> **Scope note.** The invention is a visualization instrument. The "vertical column" is a geometric
> consequence of the cylinder mapping; nothing here asserts that a visualized pattern proves intent,
> authorship, or any theological/supernatural claim. Equidistant-letter-sequence search itself
> (Rips/Witztum/Rosenberg, 1994) is prior art and is not claimed.
>
> **Filing-vehicle note.** Per the originating disclosure's cross-claim section, #19–#22 may be
> filed as four provisionals or consolidated as one integrated-pipeline specification with
> individual-method embodiments. This packet stands alone; counsel may consolidate.

---

## Filing checklist (this application)
- [ ] PART A saved as DOCX for upload
- [ ] PART B drawings drafted (descriptions provided; generated line art in `19-els-3d-cylinder-drawings.pdf`)
- [ ] PART C ADS entered (PTO/AIA/14)
- [ ] PTO/AIA/01 declaration signed (title matches PART A)
- [ ] Entity status decided (micro vs small — see filing-kit/micro-entity-and-fees.md)
- [ ] PART E references searched + filed as IDS
- [ ] Fees paid; receipt saved; STATUS.md updated
- [ ] **§102(b) note:** confirm first public-disclosure date of the platform and file within
      12 months; foreign filings may already be barred by prior public disclosure.

---

## PART A — SPECIFICATION

### Title of the Invention
COMPUTER-IMPLEMENTED METHOD AND SYSTEM FOR VISUALIZING AN EQUIDISTANT LETTER SEQUENCE BY MAPPING A CHARACTER STRING ONTO AN INTERACTIVE THREE-DIMENSIONAL CYLINDER WHOSE CIRCUMFERENCE EQUALS A SELECTED SKIP DISTANCE, CAUSING ENCODED CHARACTERS TO ALIGN INTO A VERTICAL COLUMN ON THE CYLINDER SURFACE

### Cross-Reference to Related Applications
Not applicable. *(If a provisional is filed for this invention before the non-provisional, replace
with the § 119(e) benefit claim per the template. May cross-reference the related ELS applications
#20–#22.)*

### Statement Regarding Federally Sponsored Research or Development
Not applicable.

### Background

**Field.** The present disclosure relates to interactive scientific visualization of equidistant
letter sequences (ELS) in long character strings, and more particularly to displaying an ELS on the
surface of a three-dimensional cylinder.

**The problem.** Prior-art ELS display systems present text in a flat two-dimensional grid of a
hand-tuned width. A flat grid cannot convey the cylindrical wrapping inherent to a fixed-skip
sequence, provides no interactive rotation or zoom, and can display only one ELS pattern at a time.

### Brief Summary of the Invention

A system receives a character string and at least one ELS result record specifying a start
position, a skip distance, and a term. For each character at linear index `idx` it computes
cylinder coordinates from a radius `r = W/(2π)`, where `W` is a user-selected or automatically
assigned cylinder width: `x = r·cos((idx mod W / W)·2π)`, `y = r·sin(same)`, `z = ⌊idx/W⌋`. The
characters are rendered as a three-dimensional scatter within a semi-transparent cylinder shell,
with ELS-hit characters highlighted distinctly and a perspective camera that reveals depth while
keeping any vertical alignment readable. When `W` is set equal to the ELS skip distance `d`,
successive ELS characters land at identical angular position and therefore identical `(x, y)`,
forming a vertical column on the cylinder surface; a real-time indicator confirms this alignment or
instructs the user to set `W = d`. A plurality of ELS results may be overlaid on one cylinder, each
in a distinct style, and the scene exports as interactive markup, a rasterised image, and a
structured data file. The technical effect is a depth-true, interactive, multi-result rendering in
which the fixed-skip structure becomes a directly visible geometric feature.

### Brief Description of the Several Views of the Drawing
- FIG. 1 — System overview: ELS result record → coordinate mapper (`r = W/2π`) → two-layer render
  (cylinder shell + character scatter) → interactive 3-D viewport and HTML/image/data export.
- FIG. 2 — Coordinate mapping: a character at index `idx` → `(x, y, z)`; when `W = d`, successive
  ELS characters share `(x, y)` across rows and form a vertical column.
- FIG. 3 — Width–skip alignment states: `W < d` (dispersed), `W = d` (aligned column),
  `W > d` (backward wrap), with the real-time alignment indicator.
- FIG. 4 — Multi-result overlay: a plurality of ELS results rendered on one cylinder, each in a
  distinct style, for visual comparison of column coincidence.

### Detailed Description of the Invention

*Coordinate mapping.* The radius is `r = W/(2π)` so that the cylinder circumference equals `W`. The
row index `⌊idx/W⌋` becomes the vertical axis `z` (reading progression); the column `idx mod W`
maps to angle `θ = (col/W)·2π`, and `(x, y) = (r·cos θ, r·sin θ)`.

*Column-formation property.* Because consecutive ELS characters are exactly `W` apart when `W = d`,
each successive ELS character occupies the same `θ` one row higher, yielding identical `(x, y)` and
a vertical column. This is a deterministic geometric consequence of the mapping, presented as a
visualization aid — not as evidence of intent.

*Render layers.* A semi-transparent parametric cylinder surface (sampled over `θ` and `z`) is drawn
at low opacity; a scatter layer plots each character at its `(x, y, z)` with ELS-hit characters in a
first style distinct from non-hit characters and hover detail (position, row, column, skip). A
perspective camera eye is chosen to expose depth while preserving column readability.

*Auto width–skip alignment.* `W` defaults to the skip distance of the highest-ranked ELS result; a
real-time indicator reports aligned vs. not-aligned and instructs adjustment.

*Multi-result overlay.* Up to a small fixed number of ELS results render simultaneously, each
styled distinctly, so coincident columns are visible on one surface.

*Export.* The scene exports as interactive markup (rotate/zoom/pan), a rasterised high-resolution
image, and a structured data file for downstream processing.

### Claims

1. A computer-implemented method for visualizing an equidistant letter sequence (ELS) in a character
   string, comprising: receiving the character string and at least one ELS result record comprising
   a start position, a skip distance, and a term; computing a cylinder radius `r = W/(2π)` for a
   cylinder width `W`; computing, for each character at linear index `idx`, coordinates
   `x = r·cos((idx mod W / W)·2π)`, `y = r·sin((idx mod W / W)·2π)`, and `z = ⌊idx/W⌋`; rendering the
   characters as a three-dimensional scatter at the computed coordinates; highlighting characters of
   the ELS pattern in a first visual style distinct from non-ELS characters; and presenting the
   rendering in an interactive three-dimensional viewport permitting rotation about plural axes.
2. The method of claim 1, wherein `W` is automatically set equal to the skip distance `d` of a
   selected ELS result, whereby successive ELS characters occupy an identical angular position in
   successive rows and align into a vertical column on the cylinder surface.
3. The method of claim 2, further comprising displaying a real-time alignment indicator that
   confirms when `W` equals the skip distance and instructs adjustment of `W` otherwise.
4. The method of claim 1, further comprising rendering a semi-transparent cylinder shell, sampled
   parametrically over angle and height, concentric with and behind the character scatter.
5. The method of claim 1, further comprising setting an interactive perspective camera position that
   reveals cylinder depth while preserving readability of an aligned vertical column from a default
   view.
6. The method of claim 1, wherein each highlighted ELS character carries hover-accessible detail
   comprising its linear position, row, column, and skip distance.
7. The method of claim 1, wherein a plurality of ELS results are rendered simultaneously on one
   cylinder, each result's characters distinguished by a distinct visual style, enabling visual
   identification of column coincidence across results.
8. The method of claim 1, further comprising exporting the rendering as at least one of: an
   interactive markup document containing the full three-dimensional scene, a rasterised image, and
   a structured data file.
9. The method of claim 1, wherein the character string is a Hebrew biblical corpus normalized to
   remove final-form variants and vowel diacritics.
10. A system comprising one or more processors and memory storing instructions that, when executed,
    cause the system to perform the method of claim 1.
11. The system of claim 10, configured to perform the automatic width-equals-skip assignment of
    claim 2 and the alignment indicator of claim 3.
12. A non-transitory computer-readable medium storing instructions that, when executed by one or
    more processors, cause performance of the method of claim 1.

---

## PART B — DRAWINGS (descriptions; generated line art accompanies this packet)
FIG. 1 system/render architecture; FIG. 2 coordinate mapping and column-formation at `W = d`;
FIG. 3 width–skip alignment states with indicator; FIG. 4 multi-result overlay on one cylinder.
Total sheets: 4. Suggested publication figure: FIG. 2. *(Black-and-white line art generated to
`19-els-3d-cylinder-drawings.pdf` via `gen:patent-drawings`.)*

---

## PART C — APPLICATION DATA SHEET (PTO/AIA/14) DATA
- Title: *(= PART A title)*
- Inventor: James Michael Collins ("Kojie"), residence/mailing TODO
- Applicant: inventor (or Guardian Posse, LLC if assignment executed — see filing-kit)
- Attorney docket no.: `GP-NP-19`
- Domestic benefit: none unless a provisional is filed first (then 63/XXX,XXX, date)
- Drawing sheets: 4 · Suggested figure for publication: FIG. 2

---

## PART D — NON-OBVIOUSNESS & ELIGIBILITY RECORD  *(prosecution support — DO NOT file in the spec)*
- **§101 eligibility:** moderate. Anchor the claims to the concrete `r = W/(2π)` mapping, the
  automatic `W = d` assignment that turns a fixed-skip property into a rendered vertical column, the
  shell/scatter render layers, and the interactive viewport — a specific machine visualization, not
  the abstract idea of "looking for patterns in text."
- **§103 Graham analysis:** (1) scope/content — 2-D ELS grids (Torah Soft), generic 3-D scatter
  rendering, cylindrical-coordinate plotting; (2) differences — mapping text to a cylinder whose
  circumference equals the skip so the encoded sequence becomes a visible column, plus auto-alignment
  and multi-result overlay; (3) ordinary skill — a scientific-visualization software engineer;
  (4) secondary considerations — none established to date.
- **Why non-obvious (KSR-proof):** prior tools picked grid *width*; none ties the rendering
  geometry's circumference to the ELS skip so the structure self-reveals as a column, nor auto-sets
  it and overlays multiple results on one interactive surface.

---

## PART E — IDS REFERENCES (file as PTO/SB/08; expand with your own search)
- Rips, Witztum & Rosenberg, "Equidistant Letter Sequences in the Book of Genesis," *Statistical
  Science* (1994) — ELS algorithm/statistical model (NPL).
- Torah Soft Bible Search Pro (2003) — 2-D ELS grid viewer (prior art).
- Three-dimensional scatter / scientific-visualization library art (Plotly and similar) — NPL.
- Cylindrical-coordinate text-layout / data-visualization patents — patents + NPL.
- Applicant's own public disclosures of the platform (mark § 102(b) date; copy attached).
