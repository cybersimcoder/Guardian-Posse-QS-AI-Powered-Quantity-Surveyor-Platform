# Windows Jacob attachment QA — candidate and native evidence

## Status and authority

This procedure prepares an **unsigned QA candidate**, not an approved release.
Independent candidate review and Windows-native acceptance are **pending** until
their evidence is returned. A Linux build, Windows PE header, source test, JSDOM
fixture, package hash or this checklist cannot establish native acceptance.
Never change a NOT_RUN result to PASS from those checks.

Signing, installation changes, OS-account creation, model installation/download,
publication and changes to existing user state need separate authorization.
Do not dispatch the tagged release workflow for this QA task. Do not change the
release manifest's approved hashes to accept new QA bytes.

## Prepare without replacing release media

In the Linux preparation workspace, from a checkout with the maintained
dependencies and `unzip` already available:

```sh
pnpm --filter @workspace/lsoa-agent run test
pnpm --filter @workspace/lsoa-agent run prepare:windows:attachment-qa
```

The preparation command calls the maintained `dist:win:x64` build with a fresh,
ignored output directory and disables application signing and executable editing.
It never installs or launches the app, accesses signing keys, uploads a package,
or overwrites `desktop/lsoa-agent/release`. A failed attempt remains a failed
attempt; do not reuse its output as an accepted candidate.

The output contains the new Windows x64 ZIP, `SHA256SUMS.txt`, `candidate.json`,
synthetic UTF-8/XLSX files, this procedure, and `windows-evidence.NOT_RUN.json`.
The candidate records package/executable/ASAR/runtime/source-input hashes and the source
commit (source-input hashes also capture uncommitted changes). It extracts the
actual ZIP and checks its runtime parity and real unpacked XLSX worker, not
merely the builder's staging tree. These are static checks, not Windows
worker execution. The source inventory is not a reproducible-build attestation
or a complete dependency SBOM. An interrupted output with no `candidate.json`
is incomplete, regardless of whether it contains a ZIP. Preserve it; prepare a
new attempt rather than accepting or overwriting it.

## Independent review before native execution

A reviewer other than the candidate preparer must review the candidate's exact
ZIP hash, source changes, maintained build options, runtime inventory, workbook
worker placement and this test procedure. Record the reviewed hash and review
reference in a **new copy** of the evidence record; preserve the original.
Rebuilding or re-signing changes the candidate and requires renewed byte binding
and review. Checksums supplied together are not independent trust anchors.

Do not execute until an approved Windows test host/account and the candidate
review are available. This document grants neither remote access nor installation
authority. No connected Windows session is assumed.

## Preserve the working installation and state

Use an already authorized disposable **Windows OS account or dedicated test
machine**, not just another directory under the production account. Jacob uses
the account home `.lsoa` in addition to Electron's user profile; merely changing
`--user-data-dir` does not isolate its receipts, keys or configuration.

Do not copy production `.lsoa`, enrollment, keys, connectors or customer files.
Do not run old/new Jacob against the same state. Do not use the installer,
replace shortcuts, edit registry/startup settings, stop unrelated apps/services,
clear production state, or bypass SmartScreen/security policy. If unsigned code
is blocked, record BLOCKED and seek separately authorized signing; never disable
security checks. Existing installed apps and state remain untouched.

In the approved test account, compare the ZIP hash with the independently
reviewed hash before extraction:

```powershell
Get-FileHash -LiteralPath .\GuardianPosse-LSOA-0.1.0-win-x64.zip -Algorithm SHA256
```

Only after that comparison and execution authorization, extract using Explorer
into a new empty test directory and launch its `Guardian Posse LSOA.exe` directly.
Record the extracted executable, `resources\app.asar`, and
`resources\app.asar.unpacked\dist\spreadsheet-parser-worker.cjs` SHA-256 values.
Compare the ASAR and worker hashes with `candidate.json`. Preserve the ZIP.
Do not treat a source rebuild or development Electron run as this packaged run.

Record Windows version/architecture, app version, UTC test times, package hash,
review reference, test-account isolation and the local model's loopback origin,
tag, runtime version and exact digest. Use only an already authorized local model;
do not enable a Hub, cloud fallback, file watch, training or other connectors.
Verify model identity before and after the tests. Setup changes within the
disposable account still require their applicable native approvals.

## Native evidence matrix

Use the supplied synthetic files only. Keep the original hash-bound NOT_RUN
record; write results to a separate run record. Every result needs its UTC time,
package SHA-256, observed outcome and a sanitized evidence-file reference.
Use PASS, FAIL, BLOCKED or NOT_RUN honestly; missing observability is BLOCKED,
not PASS. Evidence hashes bind collected files, not the truth of a human claim.

1. **attach-text:** In the packaged GUI click **Attach file**. Witness the actual
   Windows picker (not an HTML upload or substituted dialog). Select the supplied
   `réunion 预算 notes.txt`. Capture filename, source byte count and abbreviated
   hash matching the fixture manifest. No model generation should occur merely
   from selection. Capture before/after local inference-request observations.
2. **cancel-empty:** With an empty selection, open the native picker and cancel.
   The list remains empty and no generation starts.
3. **cancel-selected:** With that file attached, reopen and cancel the picker.
   The same selection/hash remains; no duplicate, changed snapshot or inference.
4. **unicode-and-spaces:** Witness the actual Unicode and spaced filename in the
   Windows picker, composer and approved-model input. No mangled name or failed
   read. Do not substitute an ASCII rename. Preserve synthetic source hashes.
5. **remove:** Click **Remove**. The chip disappears. Ask a plain question using
   hash-only approval and independently inspect model ingress to show that the
   removed marker is absent. Select again to continue. Never claim absence from
   a model's answer alone.
6. **deny-no-inference:** Attach the text file, enter a synthetic question, Send,
   and choose **Deny** in the native governance dialog. Capture the denied local
   action, visible error/outcome and independently observed zero new model
   generation requests over that exact interval. Status/catalog requests are
   not inference. Preserve the existing question for retry.
7. **approved-model-content:** Retry with **Authorize, hashes only**. Capture
   the exact synthetic marker, filename and source hash at the approved local
   model's actual input boundary, correlated to its tag/digest, action and times.
   The unselected `never selected.txt` decoy must be absent. An answer repeating
   the marker or a consent receipt alone is insufficient proof of model input.
   Use only authorized, narrowly scoped diagnostic capture for synthetic content;
   if the real runtime cannot expose input safely, record BLOCKED. A mock server,
   proxy substitution or unreviewed instrumentation is not approved-model proof.
8. **close-reopen-clears:** Leave attachments selected, close Jacob fully, and
   reopen the same extracted executable in the same disposable account without
   deleting any state. Selection is empty. Ask a new synthetic plain question;
   capture ingress without the old marker. Witness that hash-only receipt history
   remains while raw attachment contents are not restored. This checks session
   custody, not forensic memory erasure. Reload may be checked additionally, but
   is not a substitute for closing and reopening.
9. **packaged-xlsx-worker:** From the reopened packaged app attach
   `QA résumé workbook.xlsx`. Witness its successful extraction through the
   packaged real worker, not a development dependency tree. Ask the approved
   model to identify `QA cells!A2`, B2, B3 and B4. Inspect actual model ingress for
   the synthetic marker, cell addresses, values 19/23, formula `SUM(B2:B3)` and
   cached value 42. Formula execution must not be claimed. Capture a Windows
   process/diagnostic observation that identifies the loaded worker under the
   same package's `app.asar.unpacked`, plus its hash. If worker provenance cannot
   be observed, record that gap instead of inferring it from an answer.

Retain sanitized screenshots of native picker, cancel/selection, Remove,
governance denial/approval and reopening; keep only synthetic prompt observations
and minimal action/model identifiers. Avoid full home paths, personal account
names, credentials, key material, unrelated logs and customer data. Do not
enable broad persistent prompt logging.

## Return and acceptance

Return the reviewed package SHA-256, completed per-case evidence copy and hashed
sanitized evidence files through the approved private review channel. Preserve
original records and failed cases; corrections are new records, not rewritten
history. Confirm the existing installation, state, shortcuts and services were
not changed. No uninstall or cleanup is implied.

An independent reviewer must reconcile every case against the exact package.
Any missing Windows, model-ingress, denial or worker evidence keeps qualification
incomplete. Signing, customer installation and publication remain separate gates
even if all native cases pass.
