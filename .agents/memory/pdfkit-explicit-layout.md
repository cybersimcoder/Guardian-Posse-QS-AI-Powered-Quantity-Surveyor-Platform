---
name: PDFKit explicit layout
description: Explicitly positioned PDFKit content can create unexpected overflow pages when configured margins exclude footer coordinates.
---

PDFKit may auto-add pages when explicit footer text is positioned below the configured bottom margin, even when the visual coordinates appear inside the page. For fixed-layout handouts, use zero document margins and keep every explicit coordinate within the page bounds.

**Why:** The renderer treats the configured margin as the printable boundary for automatic flow and can create blank-looking overflow pages when a footer is placed near the physical page edge.

**How to apply:** Use explicit coordinates for fixed layouts, set margins to zero when appropriate, and verify the final page count with `pdfinfo` plus rendered page images before delivery.