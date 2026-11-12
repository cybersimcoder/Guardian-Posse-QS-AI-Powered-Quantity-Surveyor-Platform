# Guardian Posse nuclear air monitoring — sandbox contract

## Purpose and current boundary

There are now two distinct surfaces:

- **Project workspace:** `/projects/:id/air-monitoring` (also accepts `/project/:id/air-monitoring`), reached through the project's **Nuclear Air Monitoring** tool. Authenticated project access is checked server-side for every history, upload, completion, original-download and calculation-download operation. This starts empty, never loads the synthetic fixture, and supports explicitly saved originals and **unapproved** calculation snapshots.
- **Public sandbox:** `/air-monitoring-sandbox`, described below. This remains browser-only and makes no private archive calls, even with a project context query parameter.

### Saved project workflow

Open one raw XLSX at a time, assign its alpha channel and location/dates, inspect the daily calculation table, then inspect charts derived from that same table. Select **Save original + calculation draft** to retain the exact workbook plus the calculation version used at that moment. Original formulas from the intermediate customer workbook have **not** been supplied. Calculations therefore remain explicitly **equal-per-sample trial means**, not approved reporting formulas, integrated exposure, dose, or compliance determinations.

Saved history survives browser reloads, supports older pages, and provides exact-original and calculation-snapshot readback. SHA-256 is checked before opening or downloading an original. Reopened originals go back through the parser and require channel/location/date confirmation; stored calculations do not confer approval. The server verifies retained source bytes and their source binding; it does **not** independently recompute the browser's derived calculation table. Snapshots are immutable after completion; changed calculations are saved as a new record.

Storage is selected by the installation's server configuration:

- **Hosted project:** dedicated private App Storage objects; metadata and calculation JSON in PostgreSQL. Browser bytes go directly to a private staging URL. Completion checks size/SHA-256, copies exact bytes to a separate create-only retained object, reads them back, and pins its generation before marking the save complete. Reusing a staging URL cannot overwrite that retained original. Neither staging nor originals can use generic storage serving routes.
- **Local Hub:** existing `GP_AUTH_MODE=local` selects native filesystem storage, defaulting to `~/.guardian-posse/air-monitoring` (`GP_AIR_MONITORING_DIR` can explicitly select another persistent directory). Files are create-only, permission `0600`, and read without following source-file symlinks. Metadata/calculation JSON use the Hub's PostgreSQL. Local mode is rejected on a hosted Replit deployment; missing cloud storage never silently falls back to ephemeral hosted disk.

Each installation retains its own uploads. **There is no automatic copying, identity joining, project mapping, or synchronization between local and hosted installations.** Existing installed Macs need the updated source/release; source and Linux-based local-storage qualification do not prove installation or acceptance on the physical Mac.

The retained original is the **entire private workbook**, which may contain sensitive instrument configuration. Those settings are not copied into the calculation report payload. Do not treat original downloads as sanitized reports.

Pending reservations expire after one hour and are not shown as completed history. An interrupted upload may leave staging bytes or a pending local file; a failed completion response does not establish that nothing reached storage.

**Manual interrupted-upload cleanup:** privileged installation maintenance is available through `pnpm --filter @workspace/api-server run air-monitoring:cleanup -- --project-id=N`. It is a dry-run unless `--apply` is explicitly supplied, requires a single project, and defaults to reservations at least 24 hours old (the age cannot be reduced below 24 hours). Batches are bounded to 50 by default, at most 100; `truncated` means more candidates remain. It selects only `pending`/`cleanup-pending` rows in the installation's current storage mode. It never deletes retained rows, calculation reports, database history or final hosted originals, including unindexed final objects left by a rolled-back completion. There is no directory/bucket sweep, cross-installation copying or automatic scheduler.

Apply commits a `cleanup-pending` intent and file identity/object generation before deletion, then rechecks under a row lock. Local writes and completion share the same upload row lock; in-flight locks are skipped. Changed sources, symlinks, shared staging references, suspicious retained metadata and storage failures remain explicit failures with retryable metadata. Successful deletion retains an `expired-cleaned` tombstone and completion time. A retry can reconcile a file already deleted before a lost database commit. These are operational lifecycle records, **not signed receipts or independent approval**. No real operator uploads are cleaned merely by deploying this code.

**Restart readback:** `air-monitoring:restart-check` provides a private, create-only baseline for an existing retained native upload and a separate verification command that checks original SHA-256, canonical calculation SHA-256, storage-root scope, platform and architecture. It never restarts services, reboots, deletes uploads or changes calculation approval. Follow **WI-HUB-03** in the [single operator manual](offline-edition/GUARDIAN_POSSE_OPERATIONS_MANUAL.md#wi-hub-03--qualify-saved-air-monitoring-readback-and-review-interrupted-uploads). A fresh-process test on Linux proves readback on that host, not an installed Mac Hub restart or reboot. The target acceptance record requires a separately authorized and witnessed restart/reboot plus successful before/after checks.

Project deletion is blocked while upload records reference it, rather than silently orphaning or deleting retained originals. A deletion/retention-resolution workflow is separate future scope.

Opt-in development storage qualification exercises real PostgreSQL, a temporary native filesystem directory, and real private App Storage using disposable projects and a synthetic storage-only byte fixture. It deletes its own records/objects afterward and never uploads a customer workbook. These checks are not instrument, formula, production-database or physical-Mac qualification.

The original **browser-only sandbox** serves the operator's 13 continuously collecting iCAMs and weekly download/reporting process. Open `/air-monitoring-sandbox`; the public Hub landing and Demo Station also link to it. A project's tool now opens the separate saved workspace above.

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
