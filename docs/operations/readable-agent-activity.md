# Readable Jacob, Jill and SpiderClaw activity

## Operator views

- `/log-agg`: session-scoped, plain-language history from this API host.
- `/log-agg?view=native`: the installed Hub computer's read-only native files, with Readable and Original modes.
- `/log-agg?view=advanced`: the existing administrator-only aggregate diagnostics.
- `/log-agg?view=aur`: the existing audit receipt verification workspace.

The ordinary history does not grant administrator, command execution, repair,
filesystem or another owner's project access. Native files retain their existing
verified-loopback operator boundary; cloud history is not substituted for them.

## What is captured and what is displayed

The history reads existing API lifecycle records for authenticated requests to
Jacob desktop/LSOA, Jacob CMMC and SpiderClaw endpoints, plus attributed
SpiderClaw inference/result records. It does not create another logging database
or rewrite historical evidence.

| Path | Evidence available in the readable history |
| --- | --- |
| Attributed desktop/LSOA API workflows | Request lifecycle only; not an assertion about desktop-only activity |
| Jill networking guidance | Existing model or deterministic-reference result records |
| SpiderClaw RAG, relay chat, daily briefing and command proposal | Existing attributed inference records and API requests |
| Read-only command execution | New tool-kind result records, including policy denial and execution error |
| Firewall model reviews | New attributed success/failure records; unusable upstream responses are not successful reviews |
| CMMC policy templates | New attributed success/failure records; no governed answer is released when result retention is unavailable |

API responses, model outputs, deterministic references and command observations
are distinct records. Related records are not an execution count. A command
policy denial does not authorize a different command. An executor's exit code
does not prove a device state or compliance outcome.

Each request read is bound to the server-derived API actor kind, source and
subject. Each result read is bound to the separately verified agent principal.
Clerk ownership never falls back to an equal contact email. System, historical
unattributed and API-key-only records are not adopted into an account.

Desktop-only work, separate local sessions, remote Hubs, Pi activity, hidden
provider reasoning and unreported downstream actions are not made observable by
this page. Their enrollment and evidence paths remain separately scoped.

## Readability and privacy

Summaries use deterministic templates. Opening the view makes no model call.
The read response excludes raw prompts, outputs, command text, network addresses
and underlying database errors. References identify retained evidence but are
not a verification result. A governance link is labeled as unverified.

The native Readable mode formats the already-authorized file excerpt inside the
browser. Original lines remain available locally and are not sent to an AI
service. An excerpt line number is not a full-file line number. Missing source
time or offset remains unknown; source time and record time are kept separate.

## Failures and limits

Source read availability is shown separately from completeness of recording.
One missing source must not hide the other. Both unavailable sources mean
unknown history, not zero activity. Filter-empty and record-empty states differ.
The selected window is bounded to 1 hour, 24 hours, 7 days or 30 days, with at
most 200 combined entries; a notice discloses additional retained records.

Recording failures produce a metadata-only local warning. Durable warning
custody depends on the existing configured warning spool; stderr alone does
not prove retention. Interrupted requests remain unconfirmed. A command may
already have run when its result write fails: its API error explicitly warns
against automatically repeating it.

No source is represented as complete merely because a query succeeded or
returned no rows. This feature neither verifies receipts nor establishes CUI
admission, assessment judgment, installed-device readiness or native signing.
The native software must still be rebuilt, installed and qualified separately.
