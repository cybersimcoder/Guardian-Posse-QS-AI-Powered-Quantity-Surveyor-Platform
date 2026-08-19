---
name: Patent drawing PDF regeneration
description: Why the patent drawing renderer should normally be run with a single-spec slug filter.
---

The PDFKit patent drawing renderer writes a current creation timestamp and a newly generated
document ID into every PDF it renders, even when the drawing source is unchanged. A full
portfolio render therefore changes unrelated binary files.

**Why:** A broad render performed during a candidate-specific packet update rewrote dozens of
otherwise unchanged drawing PDFs. Their page content and file size were stable, but PDF
metadata and document IDs changed.

**How to apply:** When only selected drawing specifications changed, invoke the renderer once
per affected slug rather than running the unfiltered portfolio command. Reserve the full
render for intentional whole-portfolio regeneration.