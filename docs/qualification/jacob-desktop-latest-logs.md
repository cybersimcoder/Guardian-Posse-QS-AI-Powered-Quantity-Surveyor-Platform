# Jacob Desktop: Latest logs

## Operator flow

Select **Latest logs** in the desktop header from any workspace tab. The dialog
reads the existing native governance status and displays its latest 100 journal
records, ordered by recorded event time with unknown times explicitly separated.
Use **AI inference** for local chat and spreadsheet-question records, or
**Other actions** for the remaining governed operations.

Each entry has a fixed plain-English explanation, its original timestamp and
receipt references. Accepted, denied, failed, interrupted and completed entries
are distinct stages; an accepted request is not a completed inference. Original
journal entries are not rewritten. A completion entry alone does not establish
external effects, model quality, training activation or compliance.

The read is refreshed on opening and through **Refresh logs**. Filtering does
not change the displayed source-read time. **Check local ledger** separately
requests the existing native keyed-journal check and reports its time and event
count. It does not establish external signatures or cloud receiver acceptance.
Refreshing clears that check result because it concerns a separate read.

## Boundary and rationale

This is a deterministic presentation of authorized local metadata, not a new
AI interpretation or log-collection service. It works without a model provider
and does not send logs to a hosted explanation endpoint.

- No prompts, answers, file contents, credentials or arbitrary free-text errors
  are rendered. Only allowlisted labels and bounded receipt-reference fields
  are displayed, using text nodes.
- An unreadable or invalid journal is unavailable history, never an empty or
  clean history. Old entries are removed from the view when a new read fails.
- Missing timestamps or zones remain unknown. Sequence numbers are references,
  not evidence of event time.
- The existing native status path retains its normal expiry/retention policy;
  this button introduces no new cleanup, replay, export or device-control action.
- Cloud, Hub, Jill, SpiderClaw and Pi activity is not silently adopted into this
  local journal. The coverage notice explicitly states that limit.
- Closing the dialog or refreshing invalidates late results; a prior read or
  verification cannot overwrite a newer view.

## Verification

The desktop build passed. The full desktop suite returned **255 passed,
0 failed and 1 skipped**. Seven new JSDOM tests exercise the real HTML and
viewer script, including filters, freshness, explicit verification, failures,
late results, unsafe metadata and coverage bounds. The skipped test concerns
the existing browser-only receive/expiry/disconnect flow, not this viewer.

The installed Mac GUI was not exercised. A native installer rebuild and
installation are still required to deliver these source changes to an existing
Mac; no installed copy or release signature was changed.
