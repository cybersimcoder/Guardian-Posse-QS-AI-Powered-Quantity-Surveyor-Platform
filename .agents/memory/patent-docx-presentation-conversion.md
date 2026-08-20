---
name: Patent DOCX presentation conversion
description: Rules for generating filing-style DOCX presentations safely from application Markdown.
---

Generate the DOCX as a derived presentation from the specification section only; do not overwrite the Markdown packet, filing status, or drawings. Preserve the complete invention title on the visible cover and specification even when Word core metadata must be shortened to its 255-character limit.

**Why:** Long technical titles are legitimate specification text, while an overlong Word core-property title makes document generation fail. A polished cover with an unresolved duplicate docket can also imply a filing identity that has not been established.

**How to apply:** Use the shared generator for consistent letter-page, Times New Roman, double-spaced specification formatting. Limit only the hidden metadata title. Treat duplicate docket numbers as a hard stop until reconciled or explicitly labeled as review-only; never silently pick a number. Keep drawing PDFs separate and verify their actual page size rather than relying on assumptions.