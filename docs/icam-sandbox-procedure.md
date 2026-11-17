# iCAM sandbox procedure

The `/air-monitoring-sandbox` route implements the six-stage instruction in
`iCAM_Analysis_Instruction_Worksheet_1794939933308.docx`. Historical 2024 dates
and `X:` paths are procedure context only, not current reporting dates or a
claim of access.

1. Assign each original XLSX by named channel, monitor alias, building/location
   and dates. Keep individual assignments in tab memory when reviewing several
   downloads. Choose a week end; review seven calendar days in reverse order,
   including explicit missing days. First/last source rows are inclusive.
2. Confirm the row worksheet, then calculate independent arithmetic alpha/beta
   means per monitor, date and location. See numeric counts, blanks, invalid
   values, excluded rows, and included numeric source rows. Zero and negative
   values count. Non-measurement records never enter a mean.
3. Prepare quarterly, individual-monitor, multiyear and project-duration
   draft chart views. Only reviewed data is included. Full historical reports
   and facility-template equivalence remain missing, not completed. Add a
   project start date only when known. Monitors and locations are not pooled.
4. Prepare and download a dated Chart Updates HTML copy with embedded SVG charts
   and row/calculation audit. Unique output identifiers distinguish successive
   copies; the app never opens or overwrites facility files.
5. Separately review the additional first day for Johnston's earlier seven-day
   window. Its week is one calendar day behind Chart Updates, including across
   month/year boundaries. Missing data remains visible. Original measurement
   dates do not change.
6. Prepare a JSON manifest with two separate attachment sets. Download each HTML
   copy separately and use the manifest for human review. No recipient list,
   email composition or transmission is implemented.

## Calculation and custody boundaries

- Procedure columns E/J refer to its calculation workbook, not vendor column
  positions. CT versus LT alpha remains an explicit operator selection; beta
  uses the named CT Beta Reading field.
- F4 makes Excel references absolute. It does not calculate or freeze a mean.
- Vendor DACh labels are retained explicitly. No physical unit conversion,
  duration, dose, calibration, regulatory acceptance or release authority is
  inferred. Raw instrument dates are Eastern as reported by the operator;
  fixed-standard versus daylight-saving convention and offsets are unverified.
- XLSX parsing preserves interior blank rows so source row numbers remain
  worksheet row numbers. Normalized CSV uses record numbers including its
  header and source timestamp dates; it is not raw instrument evidence.
- The sandbox's permissive channel-review mode distinguishes malformed values
  from blanks. Its project-mode parser remains strict. Invalid timestamps,
  units and ambiguous duplicate clock timestamps still fail explicitly.
- Overlapping files for the same monitor-day are blocked rather than pooled.
- Changing source/assignment, date window or reviewed ranges clears dependent
  states and outputs in this tab. Already downloaded copies are immutable
  historical drafts, not silently updated. Review them against the current
  inputs before use.
- Retained assignments are limited to 13 in this browser tab. They are not
  persisted on refresh or uploaded. Existing project-mode original saving,
  ownership and history are unchanged; the six-stage sandbox does not replace
  the project workspace's saved trial calculations.
- The older daily summaries and export controls remain separately identified as
  exploratory current-source diagnostics. They do not unlock procedure stages.

## Verification

Focused Vitest suites cover the procedure library and component, raw workbook
adapter, normalized calculations, sandbox input-change behavior and existing
project-save/history behavior. Signed-in project rendering and native Hub
operation require their own environments; component fixtures are not physical
installation qualification.
