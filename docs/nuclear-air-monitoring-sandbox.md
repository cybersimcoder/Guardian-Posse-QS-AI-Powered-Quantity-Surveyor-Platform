# Guardian Posse nuclear air monitoring — sandbox contract

## Purpose and current boundary

This Hub workflow is a **browser-only sandbox** for the operator's 13 continuously collecting iCAMs and weekly download/reporting process. Open `/air-monitoring-sandbox`, or launch it from a project's tools. The Hub landing and Demo Station also link to it.

A project query parameter provides context only. It neither authorizes a project nor saves results into its evidence store. Readings are not sent to the API, an AI vendor, or a device. Download draft outputs before leaving the page. There is no instrument control, trusted identity attestation, server approval, release signature, immutable custody, or production compliance determination.

The supplied chart-update workbook was inspected locally. Its nine worksheets contain embedded chart images and an annotation, not the source measurement table. The images show near-field daily alpha/beta DAC-hour reporting, location series, negative reported results, and a labeled reference. The workbook is **not** published as a public fixture and its chart pixels are not reconstructed as observations. Synthetic training data is independently generated and labeled.

## Normalized trial intake

### Raw iCAM Excel adapter

The sandbox also accepts one `.xlsx` iCAM archive at a time, up to 12 MB compressed, with declared expanded-size bounds and up to 100,000 records. Parsing runs in a cancellable browser worker. Original files are never made public fixtures.

The supported worksheet contains `Time/Date`, `Entry Type`, `Units`, `CT Alpha Reading`, `LT Alpha Reading`, `CT Beta Reading`, and their reported standard-deviation columns. Only `Measurement` records supply channel observations. Operational event names, timestamps and worksheet rows remain separate review references. Configuration payloads, contacts and sensitive settings are not copied into report data.

Instrument serial identity is read from parameter ID **120**, not a calibration-source row also labeled “Serial Number.” The archive interval is retained as a logging setting only. Neither metadata nor the file name authenticates the instrument.

Before applying the source, the operator must choose CT or LT alpha, a sandbox monitor alias, an explicit location, inclusive dates and a trial attestation that the location applies throughout those dates. Split periods at relocation boundaries. CT beta is the available beta series in the supplied examples; the LT beta columns are unpopulated.

Raw records are handled as **unreviewed point samples**, grouped by the instrument date exactly as recorded. The operator confirmed Eastern time, but the export contains no timezone offset and the instrument's DST/fixed-standard convention is unverified. The adapter does not convert it to UTC or pretend a configurable timezone has been applied. Trial daily means weight each present channel sample equally; duration weighting is disabled. Reported negative values and zeros remain unchanged. No instrument validity, exposure integration, coverage duration, or event-driven exclusions are inferred. Duplicate wall-clock timestamps stop admission pending reconciliation.

The source checksum, sheet, serial, selected channels, assignment, sample accounting and event references accompany report context. CSV duration is blank for these samples. Reproducing the original chart still requires confirmation of its reporting channel, location history, clock convention and averaging rules.

Download the CSV template from the sandbox. The exact header is:

```csv
monitor_id,location,timestamp,duration_minutes,alpha,beta,unit,quality
ICAM-01,Training north perimeter,2026-11-02T00:00:00-05:00,60,0.012,0.04,DAC-h,valid
```

- Monitor IDs: `ICAM-01` through `ICAM-13`; these are sandbox aliases, not validated instrument serials.
- `timestamp`: interval start, ISO 8601 with seconds and an explicit offset or `Z`.
- `duration_minutes`: interval length, strictly positive and no greater than 1,440.
- `location`: location applicable to **that interval**, not the instrument's current/latest location. Split a record at any relocation boundary before intake.
- `alpha` and `beta`: finite **reported DAC-h values**, either can be blank but not both. Zero is a measurement, not missing data. Negative values remain unchanged.
- `unit`: `DAC-h` only. No conversion from concentration, counts, flow, activity, cumulative register, or vendor signal is guessed.
- `quality`: `valid` or `excluded`. Excluded records remain available for traceability and are omitted from means.
- File limit: 5 MB and 50,000 data records. Duplicate monitor/instant pairs, overlapping intervals for the same instrument, invalid dates, unknown units and malformed records are rejected; a failed import must not silently substitute synthetic results.

**Do not transform a vendor export into this schema until its timestamp, interval, channel, quantity and quality semantics have been reviewed.** A cumulative DAC-hour register is not an interval mean and requires its own validated transformation.

## Calculation basis

The operator selects the site timezone and inclusive report dates. Intervals crossing local midnight are split by elapsed duration, including daylight-saving days; the same reported value is carried into each segment. That carry-forward is a sandbox assumption, not a validated reconstruction of within-interval variation.

For each location, local calendar day and channel:

- **Duration-weighted reported mean:** `sum(value × elapsed_minutes) / sum(elapsed_minutes)` over valid, present channel values.
- **Sample mean:** `sum(value) / number_of_present_valid_segments`. A cross-midnight interval contributes one segment on each affected day.
- **Period mean:** equal weighting of the available daily means for that location/channel. Missing days or channel values are not fabricated or filled with zero.

These are means of reported quantities, **not** integrated exposure, cumulative dose, a reconstruction of an instrument's internal algorithm, or an average across an assumed complete seven-day record. The correct calculation for the customer's raw export remains pending.

Location pooling can combine multiple instruments. The workflow flags that pooling rather than interpreting monitor-minutes as unique location coverage. Partial monitor-days can be caused by gaps, exclusion, or relocation and require inspection; they do not imply equipment failure. An all-excluded group has null means. A reference line is optional, blank by default, unapproved, and never a regulatory limit or a pass/fail criterion.

## Governance and deliverables

Deterministic review observations identify incomplete data, exclusions, missing channels, retained negatives and location changes. This is transparent rules-based assistance, not an asserted LLM review. Any local review note is an unauthenticated sandbox acknowledgement and must be invalidated when source data or calculation settings change.

Draft CSV and chart outputs must remain labeled **SANDBOX / UNAPPROVED**. The JSON package binds calculation configuration and derived summaries to a SHA-256 checksum of the exact source bytes. A checksum is neither a digital signature nor proof of origin, calibration, completeness, correct site basis or independent approval. Protect original raw files separately; a hash-only export cannot recreate them.

## Before customer production use

Obtain and validate:

1. Representative raw downloads, the vendor/model/version and a data dictionary (including cumulative versus interval DAC-hour semantics).
2. Real instrument-to-alias mapping, timestamp convention, timezone, clock quality, cadence, deployment/location history and calibration evidence.
3. The approved daily and weekly calculation rules, invalid-data treatment, minimum completeness, reference/action limits and their site-specific authority.
4. Expected results for a bounded historical week, including zeros, negatives, gaps, instrument moves and alarm/exclusion cases.
5. Tenant/project-owned original-file storage and retention, versioned transforms, independently authenticated review and an appropriate release workflow.

The sandbox is useful before these are available, but it must not claim they already exist.
