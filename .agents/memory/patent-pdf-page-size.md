---
name: Patent drawing PDF page size
description: USPTO patent drawing PDFs are already Letter portrait; no A4 option needed or present anywhere in the codebase.
---

The patent drawing generator (`artifacts/atombeam-grid/scripts/gen-patent-drawings.mjs`) outputs pdfkit `size: "LETTER"` with no `layout: "landscape"` override, which renders 612×792pt (8.5×11in) portrait — verified via `pdfinfo` on committed output in `patent-filing/applications/*.pdf`.

**Why:** 37 CFR 1.84(f) accepts either Letter or A4 portrait for USPTO drawing sheets. This was already compliant when checked; no A4 references exist anywhere in the repo. Don't add an A4 mode unless a future filing specifically requires it (e.g. PCT/international via a different office) — confirm with `pdfinfo` on the actual generated file, not just the script args, since pdfkit defaults/layout flags can silently override.
