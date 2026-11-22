---
name: PyMuPDF table sizing
description: Percentage cell widths inside insert_htmlbox can collapse columns and cause apparent page overflow.
---

For fixed-page PyMuPDF HTML tables, use explicit point widths on the cells and headers rather than a percentage on a first-child selector.

**Why:** The percentage width collapsed the labels to nearly one word per line even when the table itself fit the page; shrinking the page content did not fix the column layout.

**How to apply:** Size each column against the content rectangle, bound minimum scaling, and inspect both rendered pages and extracted text. Normalize typographic ligatures when checking extracted phrases.
