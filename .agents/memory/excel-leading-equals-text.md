---
name: Excel leading-equals text
description: Prevents explanatory spreadsheet labels from being serialized as invalid formulas.
---

Any cell containing explanatory prose that begins with an equals sign must be explicitly stored as text. Assigning the value normally through OpenPyXL auto-classifies it as a formula, even when the remainder is prose rather than valid formula syntax.

**Why:** Invalid prose formulas can pass ZIP-integrity and OpenPyXL round-trip checks but still trigger Microsoft Excel's “problem with some content” recovery dialog. LibreOffice reports these as garbage behind a formula.

**How to apply:** Set the cell value and then set its data type to string, or use another explicit text-writing mechanism. Validate edited workbooks with a second spreadsheet engine and confirm that only intended cells retain formula type.

When extending an existing Excel table, update the table's embedded AutoFilter range to exactly match the table range. Do not add an overlapping worksheet-level AutoFilter to a sheet that already contains the table.