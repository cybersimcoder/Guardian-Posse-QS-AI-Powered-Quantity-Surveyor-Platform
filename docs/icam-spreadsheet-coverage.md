# iCAM spreadsheet-to-draft coverage

## Reference and scope

Reviewed against the supplied **iCAM Analysis Instruction Worksheet**, including
its instructions not to overwrite existing reporting files and to keep Johnston
one calendar day behind the other charts.

This check covers the browser-local `/air-monitoring-sandbox` workflow.
It does not qualify an installed Mac, the facility drive, calibration, site
placement, compliance, independent approval or email dispatch. Project intake
regressions were also checked because the XLSX parser is shared, but this change
does not move the six-step browser workflow or its new exports into saved
project reporting.

## Instruction coverage

| Instruction | Implemented and checked | Remaining distinction |
|---|---|---|
| 1. Record each day's last/first source rows, newest day first, for seven days and each monitor | Original XLSX intake; named fields; explicit monitor/location/channel assignment; inclusive original row numbers; seven-day row worksheet; multiple independent sources | CSV record numbers are not Excel worksheet numbers. Missing days remain explicit. Location and clock declarations are not instrument authentication. |
| 2. Arithmetic alpha/beta averages using recorded ranges | Independent numeric counts, zeros and negatives included; blanks/invalids/exclusions omitted; original-row drilldown; Excel formulas with cached results | E/J are the new calculation workbook's input columns. The raw vendor alpha field is explicitly selected (CT or LT), not guessed from E/J. |
| 3. Values-only data and quarterly, individual, multiyear and project-duration views | Browser draft charts and numeric values-only Excel view tables; reporting Excel exports also have reference-style chart picture pages; per-monitor/location separation; requested/available dates and history gaps | Not a historical or pixel-identical facility workbook. No historic values or near-field classification is inferred. Images are snapshots, not native Excel chart objects. |
| 4. Save a dated Chart Updates copy without changing the previous file | Unique dated HTML chart copy and optional `.xlsx` report download | A new draft, never an overwrite of the supplied Chart Update example or a facility file. |
| 5. Separate Johnston report one day behind | Actual additional prior-day source review; separate seven-day period and unique HTML/XLSX copies | The original sample dates never move. Missing prior-day source data remains a visible gap. |
| 6. Two email attachment sets | Separate human-review manifest; successfully generated Excel copies are included in their correct set | No recipient selection, email creation or dispatch. Generating Excel after the manifest invalidates it for renewed review. |

The supplied Chart Update example was inspected as a reference and left intact.
Its presence does not supply the missing intermediate calculation workbook or
prove equivalence between these new draft views and the facility's report.

## Download locations

- Step 2: **Download calculations (Excel)**.
- Step 4, after preparing the dated copy: **Download Chart Updates Excel**.
- Step 5, after reviewing the earlier day and preparing the copy:
  **Download Johnston Weekly Data Excel**.
- Download reporting Excel copies before preparing the step 6 manifest if they
  should appear in the attachment sets.

Each workbook contains a Read me sheet, source fingerprints/channel mappings,
the row worksheet, eligible calculation inputs, internal absolute `AVERAGE`
formulas with cached numeric results, counts and exclusions, and values-only
chart tables. Empty channel means stay blank, not zero. Original selected-channel
numeric values are distinguishable from values admitted to the formulas.
Configuration rows and credentials are not copied into the report.

Reporting workbooks open with **Chart Updates** (or **Johnston Charts**),
**Alpha-Beta Charts**, **Multiyear**, and individual-monitor chart tabs, followed
by their retained audit/calculation sheets. They follow the supplied reference's
picture-based organization: dark gray panels, pink heading strips, scientific
axes and dated alpha/beta traces. Incompatible unit labels stay on separate
panels. Missing dates break lines instead of implying continuous measurements.

The source reference contains embedded pictures, not native chart objects.
The new pictures are regenerated exclusively from reviewed data; none of the
reference's historical chart pictures are embedded. Its X-333/NF assignments,
Horizon data-origin label, seasonal annotations and 0.8 limit are not adopted.
Current source assignments remain visible. Chart snapshots do not update when
Excel cells are edited; regenerate the export after changing data.

Assembly is limited to 250,000 measurement rows per Excel download to bound
browser memory. Larger selections fail explicitly; they are never truncated.
This export limit is separate from the existing 50 MB original-workbook intake
limit. Use fewer assigned sources per export if needed.

## Verification

- Binary XLSX regression fixtures exercise all 13 separate monitor aliases,
  named CT/LT channels, different denominators, interior blank worksheet rows,
  missing days, negative/zero values, exclusions, invalids, selected row edits,
  year boundaries, duplicate source-day rejection and inert operator text.
- Independent XLSX readback checks formula caches and numeric chart cells.
  UI checks cover the three download buttons, separate attachment sets,
  failed generation/retry and cancellation when reviewed rows change.
- The actual supplied `0292 11-4-26` and `0118 10-28-26` workbooks parsed
  **51,203** and **51,197** measurement records respectively. The latest seven-day
  periods produced 14 daily results.
- A separate Python standard-library ZIP/XML calculation matched every one of
  those results: inclusive original row bounds, per-channel counts, contributing
  source row numbers and means. It also matched the numeric caches in both
  generated Excel workbooks. This comparison used explicit CT Alpha and CT Beta;
  it does not choose the site's approved reporting channel.
- A real browser imported the supplied 7.16 MB `0292` workbook using the worker,
  completed the six steps and downloaded all three XLSX files plus the attachment
  manifest without page errors.
- Type checking passed. Detailed execution evidence is retained locally under
  ignored `generated-artifacts/`; no raw customer workbooks were copied into new
  public fixtures.

Excel desktop rendering/recalculation, exact facility-chart equivalence and a
live authenticated saved-project session were not verified by these checks.
Numerical consistency is not a facility reporting-basis approval.
